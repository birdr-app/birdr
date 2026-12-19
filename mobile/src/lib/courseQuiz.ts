import type { CourseLesson, CourseMedia, MediaPlumage, PracticeBird } from '../api/course';
import { srsKey } from './courseSrs';

/** How a question is asked: show the bird, play it, or both. */
export type QuizMode = 'photo' | 'sound' | 'photo_sound';

export type CourseQuizQuestion = {
  answer: string;
  /** The spaced repetition key of the bird ("8861|adult female"). */
  key: string;
  plumage: string;
  mode: QuizMode;
  image: CourseMedia | null;
  sound: CourseMedia | null;
  options: string[];
  /** From an earlier lesson, or a bird to repeat. */
  review: boolean;
};

export type QuizOptions = {
  /** Birds the learner has to repeat (spaced repetition); they take the review slots first. */
  dueBirds?: PracticeBird[];
  /** Offer only these species as wrong answers (the practice screen: birds the learner has met). */
  knownOnly?: number[] | null;
};

type PoolBird = {
  speciesId: number;
  key: string;
  name: string;
  plumage: string;
  images: CourseMedia[];
  sounds: CourseMedia[];
  review: boolean;
};

function shuffle<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** { photo: 4, photo_sound: 3, sound: 1 } becomes one mode per question, in random order. */
export function modeList(modes: Record<string, number>, total: number, random: () => number = Math.random): QuizMode[] {
  let list: string[] = [];
  for (const [mode, count] of Object.entries(modes)) for (let i = 0; i < count; i++) list.push(mode);
  if (!list.length) list = ['photo'];
  let out: string[] = [];
  while (out.length < total) out = out.concat(shuffle(list, random));
  return shuffle(out.slice(0, total), random) as QuizMode[];
}

/** "female, adult, non-breeding": what a photo shows, in the course's words when it has them. */
export function plumageLabel(plumage: MediaPlumage | null | undefined, words?: Record<string, string>): string {
  if (!plumage) return '';
  return [plumage.sex, plumage.stage, plumage.season ? plumage.season.replace('_', '-') : '']
    .filter(Boolean)
    .map((part) => words?.[part] ?? part)
    .join(', ');
}

/**
 * The end-of-lesson quiz: every new bird at least once (when there are enough questions), the
 * rest spread over the lesson's birds, and `review_questions` from earlier lessons, taking the
 * birds the learner has to repeat first. A review lesson asks only about earlier birds. Answers
 * are the four names; a sound lesson plays the bird instead of showing it, and lessons with
 * `quiz.modes` ask each bird by photo, by sound or by both.
 *
 * Wrong answers: look-alikes of the bird first (gulls with gulls, Coot with Moorhen), then other
 * birds of this lesson, then anything taught before. Only birds already taught are offered.
 * The same rules as the website (`_course_quiz_js.html`).
 */
export function buildCourseQuiz(
  lesson: CourseLesson,
  random: () => number = Math.random,
  options: QuizOptions = {}
): CourseQuizQuestion[] {
  const modes = lesson.quiz.modes ?? null;
  const bySound = !modes && lesson.quiz.kind === 'sound';
  const usable = (b: PoolBird) => (modes ? b.images.length > 0 || b.sounds.length > 0 : bySound ? b.sounds.length > 0 : b.images.length > 0);
  const toBird = (
    b: { species_id: number; name: string; plumage: string; quiz_images?: CourseMedia[]; images?: CourseMedia[]; sounds: CourseMedia[] },
    review: boolean
  ): PoolBird => ({
    speciesId: b.species_id,
    key: srsKey(b.species_id, b.plumage || ''),
    name: b.name,
    plumage: b.plumage || '',
    images: b.quiz_images?.length ? b.quiz_images : b.images ?? [],
    sounds: b.sounds ?? [],
    review,
  });

  const lessonBirds = lesson.birds.map((b) => toBird(b, false)).filter(usable);
  const fixed = lesson.review_birds.map((b) => toBird(b, true)).filter(usable);
  const due = (options.dueBirds ?? []).map((b) => toBird(b, true)).filter(usable);
  const reviewPool = [...due, ...fixed.filter((b) => !due.some((d) => d.key === b.key))];

  const total = lesson.quiz.questions;
  const reviewCount =
    lesson.kind === 'review' || lessonBirds.length === 0
      ? Math.min(total, reviewPool.length * 3)
      : Math.min(lesson.quiz.review_questions || 0, reviewPool.length);
  const lessonCount = lessonBirds.length ? total - reviewCount : 0;

  let picks: PoolBird[] = [];
  // Every bird once, then a fresh shuffle for the rest, so no bird is skipped.
  while (picks.length < lessonCount) {
    picks = picks.concat(shuffle(lessonBirds, random).slice(0, lessonCount - picks.length));
  }
  let reviews = due.slice(0, reviewCount);
  const rest = shuffle(
    fixed.filter((b) => !reviews.some((r) => r.key === b.key)),
    random
  );
  while (reviews.length < reviewCount && rest.length) reviews.push(rest.shift() as PoolBird);
  while (reviews.length < reviewCount && reviewPool.length) {
    reviews = reviews.concat(shuffle(reviewPool, random).slice(0, reviewCount - reviews.length));
  }
  picks = picks.concat(reviews);

  // Names of every bird the learner knows, by species.
  const nameOf = new Map<number, string>();
  const only = options.knownOnly ?? null;
  for (const k of lesson.known_species ?? []) if (!only || only.includes(k.species_id)) nameOf.set(k.species_id, k.name);
  for (const b of [...lessonBirds, ...reviewPool]) if (!nameOf.has(b.speciesId)) nameOf.set(b.speciesId, b.name);
  const lessonSpecies = Array.from(new Set(lessonBirds.map((b) => b.speciesId)));
  const groups = lesson.lookalikes ?? [];
  const lookalikesOf = (sid: number) =>
    Array.from(new Set(groups.filter((g) => g.includes(sid)).flat())).filter((x) => x !== sid && nameOf.has(x));
  const modeFor = modes ? modeList(modes, picks.length, random) : null;
  const used = new Map<string, number>();

  const questions = picks.map((bird, i): CourseQuizQuestion => {
    let mode: QuizMode = modeFor ? modeFor[i] : bySound ? 'sound' : 'photo';
    const hasImage = bird.images.length > 0;
    const hasSound = bird.sounds.length > 0;
    if (mode === 'photo_sound' && !(hasImage && hasSound)) mode = hasImage ? 'photo' : 'sound';
    if (mode === 'photo' && !hasImage) mode = 'sound';
    if (mode === 'sound' && !hasSound) mode = 'photo';
    const n = used.get(bird.name) ?? 0;
    used.set(bird.name, n + 1);
    const pick = (list: CourseMedia[]) => list[(n + Math.floor(random() * list.length)) % list.length];
    const candidates = [
      ...shuffle(lookalikesOf(bird.speciesId), random),
      ...shuffle(lessonSpecies, random),
      ...shuffle(Array.from(nameOf.keys()), random),
    ];
    const wrong: string[] = [];
    for (const sid of candidates) {
      const name = nameOf.get(sid);
      if (sid === bird.speciesId || !name || name === bird.name || wrong.includes(name)) continue;
      wrong.push(name);
      if (wrong.length === 3) break;
    }
    return {
      answer: bird.name,
      key: bird.key,
      plumage: bird.plumage,
      mode,
      image: mode === 'sound' ? null : pick(bird.images),
      sound: mode === 'photo' ? null : pick(bird.sounds),
      options: shuffle([bird.name, ...wrong], random),
      review: bird.review,
    };
  });
  return shuffle(questions, random);
}

/** Split "**word**" markers into plain and bold parts. */
export function boldParts(text: string): { text: string; bold: boolean }[] {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((part) =>
      part.startsWith('**') && part.endsWith('**')
        ? { text: part.slice(2, -2), bold: true }
        : { text: part, bold: false }
    );
}
