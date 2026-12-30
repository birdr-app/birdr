import { initialPlayLevel } from '../core/play-level';

describe('initialPlayLevel', () => {
  it('starts a new player at Beginner', () => {
    expect(initialPlayLevel(null, false)).toBe('beginner');
  });

  it('keeps Advanced for a player from before the level was remembered', () => {
    expect(initialPlayLevel(null, true)).toBe('advanced');
  });

  it('uses the remembered level', () => {
    expect(initialPlayLevel('pro', true)).toBe('pro');
    expect(initialPlayLevel('advanced', false)).toBe('advanced');
  });

  it('ignores an unknown stored value', () => {
    expect(initialPlayLevel('wizard', false)).toBe('beginner');
  });
});
