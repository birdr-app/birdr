import { generatedPlayerName, secondBlockLevel, verdictLevel } from '../core/placement';

describe('level check', () => {
  it('picks the second block from the first score', () => {
    expect([0, 1, 2, 3, 4].map(secondBlockLevel)).toEqual(
      ['beginner', 'beginner', 'beginner', 'novice', 'advanced'],
    );
  });

  it('gives a verdict from the second block', () => {
    expect([0, 1, 2, 3, 4].map((n) => verdictLevel('advanced', n))).toEqual(
      ['novice', 'novice', 'advanced', 'advanced', 'pro'],
    );
    expect([0, 1, 2, 3, 4].map((n) => verdictLevel('novice', n))).toEqual(
      ['beginner', 'beginner', 'novice', 'novice', 'advanced'],
    );
    expect([0, 1, 2, 3, 4].map((n) => verdictLevel('beginner', n))).toEqual(
      ['beginner', 'beginner', 'beginner', 'novice', 'novice'],
    );
  });

  it('generates a name', () => {
    expect(generatedPlayerName(() => 0)).toBe('Birder 1000');
    expect(generatedPlayerName(() => 0.9999)).toBe('Birder 9999');
  });
});
