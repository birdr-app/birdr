/**
 * The first-run level check: two blocks of four questions, then a verdict.
 * Same rules as the mobile app (mobile/src/game/placement.ts). See docs/onboarding/PLAN.md.
 */
import type { PlayLevel } from './play-level';

export const BLOCK_LENGTH = 4;

/** The first block is always easy. */
export const FIRST_BLOCK_LEVEL: PlayLevel = 'beginner';

export function secondBlockLevel(firstScore: number): PlayLevel {
  if (firstScore >= 4) return 'advanced';
  if (firstScore === 3) return 'novice';
  return 'beginner';
}

/** Expert is never a verdict: eight questions are too few to tell. */
export function verdictLevel(secondLevel: PlayLevel, secondScore: number): PlayLevel {
  if (secondLevel === 'advanced') {
    if (secondScore >= 4) return 'pro';
    return secondScore >= 2 ? 'advanced' : 'novice';
  }
  if (secondLevel === 'novice') {
    if (secondScore >= 4) return 'advanced';
    return secondScore >= 2 ? 'novice' : 'beginner';
  }
  return secondScore >= 3 ? 'novice' : 'beginner';
}

/** Set once the welcome screen has been shown, whether or not the check was finished. */
export const ONBOARDING_SEEN_KEY = 'motmot-onboarding-seen';

/** Someone this device has never seen: no player, no sign-in and no welcome yet. */
export function isNewVisitor(): boolean {
  try {
    return (
      !localStorage.getItem(ONBOARDING_SEEN_KEY) &&
      !localStorage.getItem('player-token') &&
      !localStorage.getItem('access_token') &&
      !localStorage.getItem('jw_token')
    );
  } catch {
    return false;
  }
}

export function markOnboardingSeen(): void {
  try {
    localStorage.setItem(ONBOARDING_SEEN_KEY, '1');
  } catch {
    /* ignore */
  }
}

export function sawOnboarding(): boolean {
  try {
    return !!localStorage.getItem(ONBOARDING_SEEN_KEY);
  } catch {
    return false;
  }
}

/** A name for a new player, so nobody has to type one before seeing a bird. */
export function generatedPlayerName(random: () => number = Math.random): string {
  return `Birder ${1000 + Math.floor(random() * 9000)}`;
}
