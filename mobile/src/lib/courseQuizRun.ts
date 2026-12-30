import { fetchPracticeBirds, syncSrs, type CourseLesson } from '../api/course';
import { buildCourseQuiz, type CourseQuizQuestion } from './courseQuiz';
import { dueKeys, srsKey } from './courseSrs';

/** What the practice screen asks: ten questions with the birds that are due, in all three ways. */
export function practiceLesson(course: string): CourseLesson {
  return {
    course,
    week: 0,
    slug: 'practice',
    kind: 'review',
    season: 'any',
    minutes: 10,
    title: '',
    subtitle: '',
    intro: '',
    words: [],
    birds: [],
    compare: null,
    quiz: { questions: 10, kind: 'photo', review_questions: 10, modes: { photo: 5, photo_sound: 3, sound: 2 } },
    review_birds: [],
    known_species: [],
    lookalikes: [],
    outside: '',
    next: '',
  };
}

/**
 * The questions of a lesson quiz or of the practice screen. Courses with spaced repetition first
 * sync the learner's state and mix in the birds that are due; practice asks only those (null when
 * none is due). Without spaced repetition the quiz is built from the lesson alone.
 */
export async function prepareCourseQuiz(
  lesson: CourseLesson,
  options: { srs: boolean; practice?: boolean }
): Promise<CourseQuizQuestion[] | null> {
  if (!options.srs) return buildCourseQuiz(lesson);
  const store = await syncSrs(lesson.course);
  const lessonKeys = lesson.birds.map((b) => srsKey(b.species_id, b.plumage || ''));
  const wanted = lesson.kind === 'review' ? lesson.quiz.questions : lesson.quiz.review_questions || 0;
  const keys = dueKeys(store, Date.now(), wanted, lessonKeys);
  let material = lesson;
  let dueBirds: Awaited<ReturnType<typeof fetchPracticeBirds>>['birds'] = [];
  if (keys.length) {
    try {
      const found = await fetchPracticeBirds(lesson.course, keys);
      const byKey = new Map(found.birds.map((b) => [b.key, b]));
      dueBirds = keys.map((k) => byKey.get(k)).filter((b): b is NonNullable<typeof b> => !!b);
      material = {
        ...lesson,
        known_species: lesson.known_species?.length ? lesson.known_species : found.known_species,
        lookalikes: lesson.lookalikes?.length ? lesson.lookalikes : found.lookalikes,
      };
    } catch {
      // Offline: the quiz still works from the lesson's own birds.
    }
  }
  let knownOnly: number[] | null = null;
  if (options.practice) {
    if (!dueBirds.length) return null;
    material = { ...material, quiz: { ...material.quiz, questions: Math.min(material.quiz.questions, dueBirds.length) } };
    const met = Object.keys(store).map((k) => parseInt(k, 10));
    knownOnly = met.length >= 4 ? met : null;
  }
  return buildCourseQuiz(material, Math.random, { dueBirds, knownOnly });
}
