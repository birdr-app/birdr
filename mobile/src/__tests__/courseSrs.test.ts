import { DAY_MS, dueKeys, fromApi, mergeStores, recordAnswer, srsKey, toApi } from '../lib/courseSrs';

const T0 = 1_000_000_000_000;

describe('spaced repetition', () => {
  it('moves a bird up one box for a right answer, and back to the start for a wrong one', () => {
    let store = recordAnswer({}, '1|', true, T0);
    expect(store['1|'].box).toBe(1);
    expect(store['1|'].due).toBe(T0 + DAY_MS);
    store = recordAnswer(store, '1|', false, T0 + 2000);
    expect(store['1|']).toMatchObject({ box: 0, wrong: 1 });
  });

  it('does not move a bird up when it is not due yet', () => {
    const once = recordAnswer({}, '1|', true, T0);
    const twice = recordAnswer(once, '1|', true, T0 + 1000);
    expect(twice['1|'].box).toBe(1);
    expect(twice['1|'].right).toBe(2);
  });

  it('lists the due birds, the most overdue first, skipping excluded keys', () => {
    const store = {
      a: { box: 1, due: T0 + 5, seen: T0, right: 1, wrong: 0 },
      b: { box: 1, due: T0 + 1, seen: T0, right: 1, wrong: 0 },
      c: { box: 1, due: T0 + 99, seen: T0, right: 1, wrong: 0 },
    };
    expect(dueKeys(store, T0 + 10, 5)).toEqual(['b', 'a']);
    expect(dueKeys(store, T0 + 10, 5, ['b'])).toEqual(['a']);
  });

  it('merges two devices: the most recently seen side wins per bird', () => {
    const a = { x: { box: 1, due: 1, seen: 5, right: 1, wrong: 0 } };
    const b = { x: { box: 3, due: 1, seen: 9, right: 2, wrong: 0 }, y: { box: 2, due: 1, seen: 1, right: 1, wrong: 0 } };
    expect(mergeStores(a, b).x.box).toBe(3);
    expect(Object.keys(mergeStores(a, b))).toEqual(['x', 'y']);
  });

  it('round-trips the server format', () => {
    const store = recordAnswer({}, srsKey(8861, 'adult female'), true, T0);
    expect(fromApi(toApi(store))).toEqual(store);
  });
});
