jest.mock('../api/config', () => ({ apiUrl: (path: string) => path }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

import { boldParts, buildCourseQuiz, modeList, plumageLabel } from '../lib/courseQuiz';
import { currentWeek, isLessonOpen } from '../api/course';
import type { CourseLesson, CourseMedia } from '../api/course';

const media = (id: number): CourseMedia => ({ id, url: `https://x/${id}.jpg`, contributor: '', license: '', source: '' });

function bird(name: string, id: number) {
  return {
    species_id: id,
    name,
    latin: '',
    plumage: '',
    look_for: [],
    where_when: '',
    note: '',
    dont_confuse: '',
    sound: { type: 'song', describe: '' },
    images: [media(id * 10)],
    quiz_images: [media(id * 10 + 1), media(id * 10 + 2)],
    sounds: [media(id * 10 + 5)],
  };
}

function lesson(overrides: Partial<CourseLesson> = {}): CourseLesson {
  return {
    course: 'nl-beginners',
    week: 2,
    slug: 'x',
    kind: 'species',
    season: 'any',
    minutes: 10,
    title: '',
    subtitle: '',
    intro: '',
    words: [],
    birds: ['Wilde eend', 'Meerkoet', 'Waterhoen', 'Knobbelzwaan', 'Blauwe reiger'].map((n, i) => bird(n, i + 1)),
    compare: null,
    quiz: { questions: 8, kind: 'photo', review_questions: 2 },
    review_birds: ['Merel', 'Huismus', 'Koolmees'].map((name, i) => ({
      species_id: 100 + i,
      name,
      plumage: '',
      from_week: 1,
      quiz_images: [media(1000 + i)],
      sounds: [],
    })),
    outside: '',
    next: '',
    ...overrides,
  };
}

let seed = 1;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

describe('buildCourseQuiz', () => {
  it('asks every new bird and the review birds, with four different options', () => {
    const quiz = buildCourseQuiz(lesson(), random);
    expect(quiz).toHaveLength(8);
    expect(quiz.filter((q) => q.review)).toHaveLength(2);
    const asked = new Set(quiz.filter((q) => !q.review).map((q) => q.answer));
    expect(asked.size).toBe(5);
    for (const q of quiz) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(q.answer);
      expect(q.image).not.toBeNull();
    }
  });

  it('always offers known look-alikes as wrong answers, and never untaught birds', () => {
    const l = lesson({
      quiz: { questions: 12, kind: 'photo', review_questions: 0 },
      known_species: [
        ...['Wilde eend', 'Meerkoet', 'Waterhoen', 'Knobbelzwaan', 'Blauwe reiger'].map((name, i) => ({ species_id: i + 1, name })),
        ...['Merel', 'Huismus', 'Koolmees'].map((name, i) => ({ species_id: 100 + i, name })),
      ],
      // Meerkoet (2) and Waterhoen (3); Blauwe reiger (5) with an untaught bird (999).
      lookalikes: [[2, 3], [5, 999]],
    });
    const quiz = buildCourseQuiz(l, random);
    for (const q of quiz) {
      if (q.answer === 'Meerkoet') expect(q.options).toContain('Waterhoen');
      if (q.answer === 'Waterhoen') expect(q.options).toContain('Meerkoet');
      expect(q.options).toHaveLength(4);
    }
    expect(quiz.some((q) => q.answer === 'Meerkoet')).toBe(true);
  });

  it('plays sounds in a sound lesson', () => {
    const quiz = buildCourseQuiz(lesson({ quiz: { questions: 6, kind: 'sound', review_questions: 0 } }), random);
    expect(quiz.every((q) => q.sound && !q.image)).toBe(true);
  });

  it('asks only earlier birds in a review lesson', () => {
    const quiz = buildCourseQuiz(lesson({ kind: 'review', birds: [], quiz: { questions: 6, kind: 'photo', review_questions: 0 } }), random);
    expect(quiz).toHaveLength(6);
    expect(quiz.every((q) => q.review)).toBe(true);
  });
});

describe('buildCourseQuiz with spaced repetition and modes', () => {
  it('asks the birds to repeat first, and keeps their spaced repetition key', () => {
    const due = [{ species_id: 200, name: 'Zilvermeeuw', plumage: 'adult', from_week: 1, quiz_images: [media(2000)], sounds: [], key: '200|adult' }];
    const quiz = buildCourseQuiz(lesson(), random, { dueBirds: due });
    const repeated = quiz.filter((q) => q.answer === 'Zilvermeeuw');
    expect(repeated.length).toBeGreaterThan(0);
    expect(repeated.every((q) => q.review && q.key === '200|adult' && q.plumage === 'adult')).toBe(true);
  });

  it('asks each question by photo, by sound or by both, as the lesson says', () => {
    const quiz = buildCourseQuiz(lesson({ quiz: { questions: 12, kind: 'photo', review_questions: 0, modes: { photo: 6, photo_sound: 4, sound: 2 } } }), random);
    const count = (mode: string) => quiz.filter((q) => q.mode === mode).length;
    expect([count('photo'), count('photo_sound'), count('sound')]).toEqual([6, 4, 2]);
    for (const q of quiz) {
      if (q.mode === 'sound') expect(q.image).toBeNull();
      if (q.mode === 'photo') expect(q.sound).toBeNull();
      if (q.mode === 'photo_sound') expect(q.image && q.sound).toBeTruthy();
    }
  });

  it('falls back to a photo for a bird without a recording', () => {
    const noSound = lesson({ birds: [{ ...bird('Merel', 1), sounds: [] }], quiz: { questions: 4, kind: 'photo', review_questions: 0, modes: { sound: 4 } } });
    expect(buildCourseQuiz(noSound, random).every((q) => q.mode === 'photo' && q.image)).toBe(true);
  });

  it('spreads modes over the questions', () => {
    expect(modeList({ photo: 2, sound: 1 }, 7)).toHaveLength(7);
  });

  it('describes the plumage of a photo, in the course words when it has them', () => {
    const p = { sex: 'female', stage: 'adult', season: 'non_breeding', source: 'human' };
    expect(plumageLabel(p)).toBe('female, adult, non-breeding');
    expect(plumageLabel(p, { female: 'vrouwtje', 'non-breeding': 'winterkleed' })).toBe('vrouwtje, adult, winterkleed');
    expect(plumageLabel(null)).toBe('');
  });
});

describe('course progress', () => {
  it('opens a lesson once the one before is done', () => {
    const progress = { completed: { '1': { score: 7, total: 8, completedAt: '' } } };
    expect(isLessonOpen(1, { completed: {} })).toBe(true);
    expect(isLessonOpen(2, progress)).toBe(true);
    expect(isLessonOpen(3, progress)).toBe(false);
    expect(currentWeek([{ week: 1 }, { week: 2 }, { week: 3 }], progress)).toBe(2);
  });
});

describe('boldParts', () => {
  it('splits bold markers', () => {
    expect(boldParts('Gele **oogring** hier')).toEqual([
      { text: 'Gele ', bold: false },
      { text: 'oogring', bold: true },
      { text: ' hier', bold: false },
    ]);
  });
});
