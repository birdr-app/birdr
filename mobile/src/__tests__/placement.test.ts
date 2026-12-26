import { generatedPlayerName, secondBlockLevel, verdictLevel } from '../game/placement';

describe('placement rules', () => {
  it('picks the second block from the first score', () => {
    expect([4, 3, 2, 0].map(secondBlockLevel)).toEqual(['advanced', 'novice', 'beginner', 'beginner']);
  });

  it('gives a verdict from the second block and never Expert', () => {
    expect([4, 2, 1].map((s) => verdictLevel('advanced', s))).toEqual(['pro', 'advanced', 'novice']);
    expect([4, 2, 1].map((s) => verdictLevel('novice', s))).toEqual(['advanced', 'novice', 'beginner']);
    expect([3, 2].map((s) => verdictLevel('beginner', s))).toEqual(['novice', 'beginner']);
  });

  it('makes up a name for someone who has none', () => {
    expect(generatedPlayerName()).toMatch(/^Birder \d{4}$/);
  });
});
