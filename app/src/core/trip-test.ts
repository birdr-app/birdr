import type { Trip, TripLocalState } from '../api/trip';
import { makeQuestion, shuffle, type TripQuestion } from './trip-quiz';

/** The harder games on a trip, with its own birds only. */
export type TestMode = 'type' | 'survival' | 'weak';

export const TEST_LENGTH = 10;
/** The share of the trip's birds to know before the tests open by themselves. */
export const TESTS_OPEN_AT = 0.5;
export const WEAK_GROUPS = 3;

export type WeakGroup = { slug: string; name: string; known: number; total: number };

/** The trip's birds that have a photo to ask about. */
export function testBirds(trip: Trip): string[] {
  return Object.keys(trip.species).filter((c) => trip.species[c].images.length > 0);
}

/** Sure of a bird: answered right somewhere, and not missed since in a trip quiz. */
function isSure(code: string, known: Set<string>, shaky: Set<string>): boolean {
  return known.has(code) && !shaky.has(code);
}

/** The bird groups you know least of, worst first. */
export function weakGroups(trip: Trip, known: Set<string>, shakyCodes: string[]): WeakGroup[] {
  const shaky = new Set(shakyCodes);
  const birds = new Set(testBirds(trip));
  return trip.groups
    .map((g) => {
      const codes = g.species.filter((c) => birds.has(c));
      return { slug: g.slug, name: g.name, known: codes.filter((c) => isSure(c, known, shaky)).length, total: codes.length };
    })
    .filter((g) => g.known < g.total)
    .sort((a, b) => a.known / a.total - b.known / b.total || b.total - a.total)
    .slice(0, WEAK_GROUPS);
}

/** Which birds a test asks, in order. Survival goes on until the first miss, so it gets them all. */
export function testCodes(
  trip: Trip,
  mode: TestMode,
  known: Set<string>,
  shakyCodes: string[],
  random: () => number = Math.random
): string[] {
  const birds = testBirds(trip);
  if (mode === 'survival') return shuffle(birds, random);
  const shaky = new Set(shakyCodes);
  if (mode === 'type') {
    const first = shuffle(birds.filter((c) => shaky.has(c)), random);
    const rest = shuffle(birds.filter((c) => !shaky.has(c)), random);
    return shuffle([...first, ...rest].slice(0, TEST_LENGTH), random);
  }
  const slugs = new Set(weakGroups(trip, known, shakyCodes).map((g) => g.slug));
  const weak = birds.filter((c) => slugs.has(trip.species[c].group) && !isSure(c, known, shaky));
  const first = shuffle(weak.filter((c) => shaky.has(c)), random);
  const rest = shuffle(weak.filter((c) => !shaky.has(c)), random);
  return shuffle([...first, ...rest].slice(0, TEST_LENGTH), random);
}

/** The questions of one test: a photo per bird, with the closest lookalikes as wrong answers. */
export function buildTest(
  trip: Trip,
  mode: TestMode,
  known: Set<string>,
  shaky: string[],
  random: () => number = Math.random
): TripQuestion[] {
  return testCodes(trip, mode, known, shaky, random)
    .map((code) => makeQuestion(trip, code, [], [], 0, false, random, 1))
    .filter((q): q is TripQuestion => q !== null);
}

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/-/g, ' ')
    .trim();

/** Trip birds whose name holds what was typed (two letters or more); names that start with it come first. */
export function suggestBirds(trip: Trip, query: string, max = 6): string[] {
  const q = plain(query);
  if (q.length < 2) return [];
  return Object.keys(trip.species)
    .map((code) => ({ code, name: plain(trip.species[code].name) }))
    .filter((b) => b.name.includes(q))
    .sort((a, b) => Number(b.name.startsWith(q)) - Number(a.name.startsWith(q)) || a.name.localeCompare(b.name))
    .slice(0, max)
    .map((b) => b.code);
}

/** Device state after a test: right and shaky birds, and the best survival run. */
export function recordTest(
  state: TripLocalState,
  mode: TestMode,
  right: string[],
  wrong: string[]
): TripLocalState {
  return {
    ...state,
    right: Array.from(new Set([...state.right, ...right])),
    shaky: Array.from(new Set([...state.shaky.filter((c) => !right.includes(c)), ...wrong])),
    survival_best: mode === 'survival' ? Math.max(state.survival_best ?? 0, right.length) : state.survival_best,
  };
}
