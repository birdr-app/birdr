import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiUrl } from './config';
import { getAuthHeaders } from './auth';
import { fromApi, mergeStores, recordAnswer, toApi, type SrsStore } from '../lib/courseSrs';

/** The Dutch beginners course: the first course, and the one the home screen offers. */
export const COURSE_SLUG = 'nl-beginners';
export const COURSE_LOCALES = ['nl'];
/** The home-screen button is off for now: courses are in the left menu (Courses). */
export const COURSE_ON_HOME = false;

/** What is known about the plumage a photo shows (set by people, or guessed). */
export type MediaPlumage = { sex: string; stage: string; season: string; source: string };

export type CourseMedia = {
  id: number;
  url: string;
  contributor: string;
  license: string;
  source: string;
  plumage?: MediaPlumage | null;
};

export type CourseBird = {
  species_id: number;
  name: string;
  latin: string;
  plumage: string;
  look_for: string[];
  where_when: string;
  note: string;
  dont_confuse: string;
  sound: { type: string; describe: string };
  images: CourseMedia[];
  quiz_images: CourseMedia[];
  sounds: CourseMedia[];
};

export type ReviewBird = {
  species_id: number;
  name: string;
  plumage: string;
  from_week: number;
  quiz_images: CourseMedia[];
  sounds: CourseMedia[];
};

/** A bird to repeat (spaced repetition), with the key it is tracked under ("8861|adult female"). */
export type PracticeBird = ReviewBird & { key: string };

export type CourseLesson = {
  course: string;
  week: number;
  slug: string;
  kind: 'species' | 'sound' | 'review';
  season: string;
  minutes: number;
  title: string;
  subtitle: string;
  intro: string;
  words: { term: string; explain: string }[];
  birds: CourseBird[];
  compare: { after_species_id: number; species_ids: number[]; title: string; text: string } | null;
  quiz: {
    questions: number;
    kind: 'photo' | 'sound';
    review_questions: number;
    /** Questions per way of asking: { photo: 5, photo_sound: 3, sound: 2 }. Null: ask as `kind` says. */
    modes?: Record<string, number> | null;
  };
  review_birds: ReviewBird[];
  /** Every bird taught up to this lesson; wrong answers come from these. */
  known_species?: { species_id: number; name: string }[];
  /** Groups of known birds that look alike; offered as wrong answers for each other first. */
  lookalikes?: number[][];
  outside: string;
  next: string;
};

export type CourseLessonSummary = {
  week: number;
  slug: string;
  kind: string;
  title: string;
  subtitle: string;
  minutes: number;
  bird_count: number;
  image: string | null;
};

export type Course = {
  slug: string;
  title: string;
  subtitle: string;
  lessons: CourseLessonSummary[];
};

export async function fetchCourse(slug: string = COURSE_SLUG): Promise<Course> {
  const res = await fetch(apiUrl(`/api/courses/${slug}/`));
  if (!res.ok) throw new Error(`course ${res.status}`);
  return res.json();
}

export async function fetchLesson(slug: string, week: number): Promise<CourseLesson> {
  const res = await fetch(apiUrl(`/api/courses/${slug}/lessons/${week}/`));
  if (!res.ok) throw new Error(`lesson ${res.status}`);
  return res.json();
}

/** The texts of a course in its own language, and whether it has spaced repetition (the advanced courses). */
export type CourseTexts = {
  course: string;
  locale: string;
  srs: boolean;
  texts: Record<string, any> & { sound_label?: Record<string, string>; plumage_words?: Record<string, string> };
  /** What the practice screen says differently from a lesson quiz. */
  practice_texts: Record<string, string>;
};

export async function fetchCourseTexts(slug: string): Promise<CourseTexts> {
  const res = await fetch(apiUrl(`/api/courses/${slug}/texts/`));
  if (!res.ok) throw new Error(`course texts ${res.status}`);
  return res.json();
}

/** "Lesson {week}": fills {name} markers in a course text. */
export function fillText(text: string | undefined, values: Record<string, string | number> = {}): string {
  return (text ?? '').replace(/\{(\w+)\}/g, (match, key) => (key in values ? String(values[key]) : match));
}

// ---------------------------------------------------------------- progress, on this device

export type LessonResult = { score: number; total: number; completedAt: string };
export type CourseProgress = { completed: Record<string, LessonResult> };

const progressKey = (slug: string) => `course:${slug}:progress`;

export async function loadProgress(slug: string = COURSE_SLUG): Promise<CourseProgress> {
  try {
    const raw = await AsyncStorage.getItem(progressKey(slug));
    if (raw) return { completed: {}, ...JSON.parse(raw) };
  } catch {
    // A broken entry starts the course over rather than blocking it.
  }
  return { completed: {} };
}

export async function saveLessonResult(slug: string, week: number, score: number, total: number): Promise<CourseProgress> {
  const progress = await loadProgress(slug);
  const previous = progress.completed[String(week)];
  // Keep the best score when a lesson is done again.
  if (!previous || score >= previous.score) {
    progress.completed[String(week)] = { score, total, completedAt: new Date().toISOString() };
  }
  await AsyncStorage.setItem(progressKey(slug), JSON.stringify(progress));
  void syncProgress(slug);
  return progress;
}

/**
 * Merge this device's results with the signed-in user's server copy (best score per lesson), so
 * progress follows the user across devices. Guests, or a failed request, keep the local copy.
 */
export async function syncProgress(slug: string = COURSE_SLUG): Promise<CourseProgress> {
  const local = await loadProgress(slug);
  try {
    const headers = (await getAuthHeaders()) as Record<string, string>;
    if (!headers.Authorization) return local;
    const results = Object.entries(local.completed).map(([week, r]) => ({
      week: Number(week),
      score: r.score,
      total: r.total,
      completedAt: r.completedAt,
    }));
    const res = await fetch(apiUrl(`/api/courses/${slug}/progress/`), {
      method: 'POST',
      headers,
      body: JSON.stringify({ results }),
    });
    if (!res.ok) return local;
    const merged = { completed: {}, ...(await res.json()) } as CourseProgress;
    await AsyncStorage.setItem(progressKey(slug), JSON.stringify(merged));
    return merged;
  } catch {
    return local;
  }
}

/** A lesson opens once the one before it is done; lesson 1 is always open. */
export function isLessonOpen(week: number, progress: CourseProgress): boolean {
  return week === 1 || !!progress.completed[String(week - 1)];
}

/** The first lesson not yet done, or the last one when everything is done. */
export function currentWeek(lessons: { week: number }[], progress: CourseProgress): number {
  const open = lessons.find((l) => !progress.completed[String(l.week)]);
  return open ? open.week : lessons[lessons.length - 1]?.week ?? 1;
}

// ---------------------------------------------------------------- spaced repetition (advanced courses)

const srsStorageKey = (slug: string) => `course:${slug}:srs`;

export async function loadSrs(slug: string): Promise<SrsStore> {
  try {
    const raw = await AsyncStorage.getItem(srsStorageKey(slug));
    if (raw) return JSON.parse(raw) as SrsStore;
  } catch {
    // A broken entry starts the repetition over rather than blocking the course.
  }
  return {};
}

async function saveSrs(slug: string, store: SrsStore): Promise<void> {
  await AsyncStorage.setItem(srsStorageKey(slug), JSON.stringify(store));
}

/** Write down one answer: a wrong one sends the bird back to the first box, a right one moves it up. */
export async function recordSrsAnswer(slug: string, key: string, correct: boolean): Promise<SrsStore> {
  const store = recordAnswer(await loadSrs(slug), key, correct, Date.now());
  await saveSrs(slug, store);
  return store;
}

/**
 * Merge this device's repetition state with the signed-in user's server copy (the most recently
 * seen side wins per bird). Guests, or a failed request, keep the local state.
 */
export async function syncSrs(slug: string): Promise<SrsStore> {
  const local = await loadSrs(slug);
  try {
    const headers = (await getAuthHeaders()) as Record<string, string>;
    if (!headers.Authorization) return local;
    const res = await fetch(apiUrl(`/api/courses/${slug}/srs/`), {
      method: 'POST',
      headers,
      body: JSON.stringify({ birds: toApi(local) }),
    });
    if (!res.ok) return local;
    const merged = mergeStores(local, fromApi((await res.json()).birds));
    await saveSrs(slug, merged);
    return merged;
  } catch {
    return local;
  }
}

/** Quiz material for the birds to repeat, wherever in the course they were taught. */
export async function fetchPracticeBirds(
  slug: string,
  keys: string[]
): Promise<{ birds: PracticeBird[]; known_species: { species_id: number; name: string }[]; lookalikes: number[][] }> {
  const query = keys.map((key) => `key=${encodeURIComponent(key)}`).join('&');
  const res = await fetch(apiUrl(`/api/courses/${slug}/practice-birds/?${query}`));
  if (!res.ok) throw new Error(`practice birds ${res.status}`);
  return res.json();
}
