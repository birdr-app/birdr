import type { IntlShape } from 'react-intl';

/** "4 days left", "12 hours left" or "20 min left"; empty once it has passed. */
export function timeLeftLabel(endsAt: string | null | undefined, intl: IntlShape): string {
  const seconds = endsAt ? Math.floor((Date.parse(endsAt) - Date.now()) / 1000) : 0;
  if (!(seconds > 0)) return '';
  const [unit, size] = seconds >= 86400 ? ['days', 86400] : seconds >= 3600 ? ['hours', 3600] : ['minutes', 60];
  const count = Math.max(1, Math.round(seconds / (size as number)));
  const id = count === 1 && unit !== 'minutes' ? `flock_${unit}_left_one` : `flock_${unit}_left`;
  return intl.formatMessage({ id }, { count });
}
