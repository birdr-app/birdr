/**
 * Gradual disclosure on the home screen: new players get Learn and Practise only.
 * After EXPERIENCED_AFTER finished games the menus show their extras and the Tricky birds
 * card can appear; after COMPETE_AFTER the National league, Survival and Flocks join the
 * home screen. "Show all game modes" skips the wait, and a mode a player already uses
 * always stays visible.
 * Same rules as the web app (app/src/core/game-modes.ts).
 */

export const EXPERIENCED_AFTER = 3;
export const COMPETE_AFTER = 10;

export const SHOW_ALL_MODES_STORAGE_KEY = 'birdr-show-all-modes';
export const GAMES_PLAYED_STORAGE_KEY = 'birdr-games-played';
export const PLAYED_SURVIVAL_STORAGE_KEY = 'birdr-played-survival';
export const MODES_UNLOCK_SEEN_STORAGE_KEY = 'birdr-modes-unlock-seen';

export type ModeSize = 'full' | 'locked';

export type ModeVisibilityInput = {
  gamesPlayed: number;
  showAll: boolean;
  inLeague: boolean;
  /** Country Challenge in progress (always a normal card; kept for parity with the plan). */
  hasJourney?: boolean;
  playedSurvival: boolean;
  inFlock?: boolean;
  isAuthenticated?: boolean;
  /** One-time "unlocked" banner already dismissed or shown. */
  unlockSeen?: boolean;
};

export type ModeVisibility = {
  league: ModeSize;
  survival: ModeSize;
  flocks: ModeSize;
  /** Extra items in the menus (leaderboards, tricky birds, review media, …). */
  showMenuExtras: boolean;
  /** Something is still locked: show the "more arrives later" note. */
  hasLocked: boolean;
  /** Regular players get the dashboard: country progress and compact tiles. */
  dashboard: boolean;
  /** Show the one-time "New game modes unlocked" banner. */
  showUnlockBanner: boolean;
};

export function modeVisibility(input: ModeVisibilityInput): ModeVisibility {
  const experienced = input.showAll || input.gamesPlayed >= EXPERIENCED_AFTER;
  const earned = input.gamesPlayed >= COMPETE_AFTER;
  // unlockSeen: players who were shown these modes under the old threshold keep them.
  const open = input.showAll || earned || !!input.unlockSeen;
  const size = (used?: boolean): ModeSize => (open || used ? 'full' : 'locked');
  const league = size(input.inLeague);
  const survival = size(input.playedSurvival);
  const flocks = size(input.inFlock);
  return {
    league,
    survival,
    flocks,
    showMenuExtras: experienced,
    dashboard: open || !!input.inLeague || !!input.inFlock,
    hasLocked: [league, survival, flocks].includes('locked'),
    // Only an earned unlock is celebrated; flipping the switch yourself needs no banner.
    showUnlockBanner: earned && !input.unlockSeen,
  };
}

/** Parse a stored games-played count; anything invalid is 0. */
export function parseGamesPlayed(value: string | null | undefined): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}
