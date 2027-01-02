import { COMPETE_AFTER, EXPERIENCED_AFTER, modeVisibility, parseGamesPlayed } from '../game/gameModes';
import { translations } from '../i18n/translations';

const beginner = {
  gamesPlayed: 0,
  showAll: false,
  inLeague: false,
  hasJourney: false,
  playedSurvival: false,
  isAuthenticated: false,
};

describe('modeVisibility', () => {
  it('gives a new player Learn and Practise only', () => {
    expect(modeVisibility(beginner)).toEqual({
      league: 'locked',
      survival: 'locked',
      flocks: 'locked',
      showMenuExtras: false,
      hasLocked: true,
      dashboard: false,
      showUnlockBanner: false,
    });
  });

  it('turns into a dashboard for regulars and for league or flock members', () => {
    expect(modeVisibility({ ...beginner, gamesPlayed: COMPETE_AFTER }).dashboard).toBe(true);
    expect(modeVisibility({ ...beginner, inLeague: true }).dashboard).toBe(true);
    expect(modeVisibility({ ...beginner, inFlock: true }).dashboard).toBe(true);
    expect(modeVisibility({ ...beginner, playedSurvival: true }).dashboard).toBe(false);
  });

  it('keeps modes the player already uses', () => {
    const v = modeVisibility({ ...beginner, inLeague: true, playedSurvival: true });
    expect([v.league, v.survival, v.flocks]).toEqual(['full', 'full', 'locked']);
    expect(modeVisibility({ ...beginner, inFlock: true }).flocks).toBe('full');
  });

  it('adds menu extras first, then the ways to compete', () => {
    const early = modeVisibility({ ...beginner, gamesPlayed: EXPERIENCED_AFTER });
    expect([early.showMenuExtras, early.league]).toEqual([true, 'locked']);
    expect(modeVisibility({ ...beginner, gamesPlayed: COMPETE_AFTER - 1 }).hasLocked).toBe(true);
    const v = modeVisibility({ ...beginner, gamesPlayed: COMPETE_AFTER });
    expect([v.league, v.survival, v.flocks]).toEqual(['full', 'full', 'full']);
    expect(v.showUnlockBanner).toBe(true);
  });

  it('keeps them for players who were already shown them', () => {
    const v = modeVisibility({ ...beginner, gamesPlayed: 5, unlockSeen: true });
    expect([v.league, v.hasLocked, v.showUnlockBanner]).toEqual(['full', false, false]);
  });

  it('shows everything when you choose to, without a banner', () => {
    const v = modeVisibility({ ...beginner, showAll: true });
    expect([v.league, v.hasLocked, v.showMenuExtras, v.showUnlockBanner]).toEqual(['full', false, true, false]);
  });
});

describe('parseGamesPlayed', () => {
  it('reads stored counts defensively', () => {
    expect(parseGamesPlayed('4')).toBe(4);
    expect(parseGamesPlayed(null)).toBe(0);
    expect(parseGamesPlayed('abc')).toBe(0);
    expect(parseGamesPlayed('-2')).toBe(0);
  });
});

describe('game modes i18n', () => {
  const keys = ['more_ways_to_play', 'show_all_game_modes', 'show_all_game_modes_hint', 'game_modes_unlocked'];

  it('has every key in every locale', () => {
    for (const [locale, catalog] of Object.entries(translations)) {
      for (const key of keys) {
        expect([locale, key, typeof catalog[key]]).toEqual([locale, key, 'string']);
      }
    }
  });

  it('translates them beyond English', () => {
    for (const [locale, catalog] of Object.entries(translations)) {
      if (locale === 'en') continue;
      expect([locale, catalog.show_all_game_modes]).not.toEqual([locale, translations.en.show_all_game_modes]);
    }
  });
});
