import type { Trip, TripLocalState, TripSpecies } from '../api/trip';
import { buildTest, recordTest, suggestBirds, testCodes, weakGroups } from '../core/trip-test';

const species = Object.fromEntries(
  [['a', 'Red-vented Bulbul', 'bulbuls'], ['b', 'Red-whiskered Bulbul', 'bulbuls'], ['c', 'Purple Heron', 'herons'], ['d', 'Grey Heron', 'herons']].map(
    ([code, name, group]) => {
      const images = [{ id: code.charCodeAt(0), url: '', contributor: '', license: '', source: '' }];
      return [code, { code, species_id: code.charCodeAt(0), name, latin: code, group, endemic: false, look_for: [], here: '', images, quiz_images: images } as TripSpecies];
    }
  )
);
const trip = {
  species,
  units: [],
  groups: [
    { slug: 'bulbuls', name: 'Bulbuls', species: ['a', 'b'] },
    { slug: 'herons', name: 'Herons', species: ['c', 'd'] },
  ],
} as unknown as Trip;

const state: TripLocalState = { units_done: [], cards_seen: [], families_done: false, lookalikes_done: false, regions: [], shaky: ['a'], right: [] };

describe('trip tests', () => {
  it('ranks the groups you know least and leaves out the ones you know', () => {
    const groups = weakGroups(trip, new Set(['a', 'b', 'c', 'd']), ['a']);
    expect(groups.map((g) => [g.slug, g.known, g.total])).toEqual([['bulbuls', 1, 2]]);
  });

  it('asks trip birds only: all of them in survival, the unsure ones of weak groups', () => {
    expect(testCodes(trip, 'survival', new Set(), []).sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(testCodes(trip, 'weak', new Set(['a', 'b', 'c', 'd']), ['a'])).toEqual(['a']);
    for (const q of buildTest(trip, 'type', new Set(), [])) {
      expect(q.options).toContain(q.code);
      q.options.forEach((o) => expect(species[o]).toBeDefined());
    }
  });

  it('suggests trip birds from two letters, ignoring hyphens', () => {
    expect(suggestBirds(trip, 'r')).toEqual([]);
    expect(suggestBirds(trip, 'red vented')).toEqual(['a']);
    expect(suggestBirds(trip, 'heron')).toEqual(['d', 'c']);
  });

  it('keeps right and shaky birds and the best survival run', () => {
    const next = recordTest(state, 'survival', ['a', 'b'], ['c']);
    expect(next.shaky).toEqual(['c']);
    expect(next.right).toEqual(['a', 'b']);
    expect(next.survival_best).toBe(2);
    expect(recordTest(next, 'type', [], []).survival_best).toBe(2);
  });
});
