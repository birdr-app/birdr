/**
 * Gradual disclosure on the home screen: new players get Learn and Practise only.
 * After EXPERIENCED_AFTER finished games the menus show their extras and the Tricky birds
 * card can appear; after COMPETE_AFTER the National league, Survival and Flocks join the
 * home screen. "Show all game modes" skips the wait, and a mode a player already uses
 * always stays visible.
 */

export const EXPERIENCED_AFTER = 3;
export const COMPETE_AFTER = 10;

export type ModeSize = 'full' | 'locked';

export type ModeVisibilityInput = {
  gamesPlayed: number;
  showAll: boolean;
  inLeague: boolean;
  playedSurvival: boolean;
  inFlock?: boolean;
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

// --- Local storage (guests, and instant updates before the server catches up) ---

const SHOW_ALL_KEY = 'birdr-show-all-modes';
const GAMES_PLAYED_KEY = 'birdr-games-played';
const COUNTED_GAMES_KEY = 'birdr-games-counted';
const UNLOCK_SEEN_KEY = 'birdr-modes-unlock-seen';
export const GAME_MODES_EVENT = 'birdr-game-modes-changed';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
  try {
    window.dispatchEvent(new Event(GAME_MODES_EVENT));
  } catch {
    /* ignore */
  }
}

export function readStoredShowAll(): boolean {
  return read(SHOW_ALL_KEY) === '1';
}

export function writeStoredShowAll(value: boolean): void {
  write(SHOW_ALL_KEY, value ? '1' : '0');
}

export function readLocalGamesPlayed(): number {
  const n = Number(read(GAMES_PLAYED_KEY));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Count a finished game once (by token), so the unlock happens without a server round trip. */
export function recordGameFinished(gameToken: string | null | undefined, serverCount = 0): void {
  if (!gameToken) return;
  let counted: string[] = [];
  try {
    counted = JSON.parse(read(COUNTED_GAMES_KEY) || '[]');
  } catch {
    counted = [];
  }
  if (!Array.isArray(counted)) counted = [];
  if (counted.includes(gameToken)) return;
  write(COUNTED_GAMES_KEY, JSON.stringify([...counted, gameToken].slice(-50)));
  write(GAMES_PLAYED_KEY, String(Math.max(readLocalGamesPlayed(), serverCount) + 1));
}

export function readUnlockSeen(): boolean {
  return read(UNLOCK_SEEN_KEY) === '1';
}

export function markUnlockSeen(): void {
  write(UNLOCK_SEEN_KEY, '1');
}
