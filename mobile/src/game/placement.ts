/** Rules for the first-run level check: two blocks of four questions. Mirrors app/src/core/placement.ts. */
import type { PlayLevel } from './playLevel';

export const BLOCK_LENGTH = 4;
export const FIRST_BLOCK_LEVEL: PlayLevel = 'beginner';

/** Level of the second block, from the score of the first. */
export function secondBlockLevel(firstScore: number): PlayLevel {
  if (firstScore >= BLOCK_LENGTH) return 'advanced';
  if (firstScore === BLOCK_LENGTH - 1) return 'novice';
  return 'beginner';
}

/** The level we suggest as default, from the second block. Never Expert. */
export function verdictLevel(blockLevel: PlayLevel, score: number): PlayLevel {
  if (blockLevel === 'advanced') {
    if (score >= 4) return 'pro';
    return score >= 2 ? 'advanced' : 'novice';
  }
  if (blockLevel === 'novice') {
    if (score >= 4) return 'advanced';
    return score >= 2 ? 'novice' : 'beginner';
  }
  return score >= 3 ? 'novice' : 'beginner';
}

export function generatedPlayerName(): string {
  return `Birder ${1000 + Math.floor(Math.random() * 9000)}`;
}
