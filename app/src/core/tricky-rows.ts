import type { TroubleSpotsResponse } from '../api/practice';

export type TrickyRow = { key: string; name: string; count: number };

/** The two worst open mix-ups; falls back to most-missed birds when no pair stands out. */
export function trickyRows(
  data: TroubleSpotsResponse | null,
  language: string
): { kind: 'pairs' | 'species'; rows: TrickyRow[] } {
  if (!data) return { kind: 'pairs', rows: [] };
  const dutch = language.toLowerCase().startsWith('nl');
  const name = (translated?: string, nl?: string, fallback = '') => translated || (dutch && nl) || fallback;
  const pairs = data.pairs
    .filter((p) => !p.fixed)
    .sort((a, b) => b.total_wrong - a.total_wrong)
    .slice(0, 2)
    .map((p) => ({
      key: `${p.low_id}-${p.high_id}`,
      name: `${name(p.low_name_translated, p.low_name_nl, p.low_name)} / ${name(p.high_name_translated, p.high_name_nl, p.high_name)}`,
      count: p.total_wrong,
    }));
  if (pairs.length) return { kind: 'pairs', rows: pairs };
  const species = data.species
    .filter((s) => !s.fixed && s.wrongly_answered > 0)
    .sort((a, b) => b.wrongly_answered - a.wrongly_answered)
    .slice(0, 2)
    .map((s) => ({
      key: String(s.species_id),
      name: name(s.name_translated, s.name_nl, s.name),
      count: s.wrongly_answered,
    }));
  return { kind: 'species', rows: species };
}
