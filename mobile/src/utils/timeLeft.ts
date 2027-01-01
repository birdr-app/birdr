import { getChallengeTimeRemaining } from './challengeCountdown';

/** "4 days left", "12 hours left" or "20 min left"; empty once it has passed. */
export function timeLeftLabel(
  endsAt: string | null | undefined,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  const left = getChallengeTimeRemaining(endsAt);
  if (!left) return '';
  const [unit, size] =
    left.totalSeconds >= 86400 ? ['days', 86400] : left.totalSeconds >= 3600 ? ['hours', 3600] : ['minutes', 60];
  const count = Math.max(1, Math.round(left.totalSeconds / (size as number)));
  if (count === 1 && unit !== 'minutes') return t(`flock_${unit}_left_one`);
  return t(`flock_${unit}_left`, { count });
}
