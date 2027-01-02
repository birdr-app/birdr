import { useContext, useEffect, useState } from 'react';
import { countryCodeToFlag } from '../api/birdrJourney';
import { fetchSurvivalRecord, type SurvivalRecordResponse } from '../api/survival';
import AppContext from '../core/app-context';
import { useTripText } from '../pages/trip/use-trip';
import { useCachedState } from '../core/home-cache';

/** Your best Survival streak (0: not played) and the leader's line, for the country Survival starts in. */
export function useSurvivalHint(homeCountry?: string): { best: number; bestLabel: string; leader?: string } {
  const t = useTripText();
  const { country } = useContext(AppContext);
  const code = country?.code ?? homeCountry;
  const [data, setData] = useCachedState<(SurvivalRecordResponse & { code: string }) | null>(`survival:${code}`, null);

  useEffect(() => {
    if (!code) return undefined;
    let cancelled = false;
    fetchSurvivalRecord(code)
      .then((record) => {
        if (!cancelled) setData({ ...record, code });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [code]);

  const record = data && data.code === code ? data : null;
  const best = record?.personal_best ?? 0;
  return {
    best,
    bestLabel: t('home_survival_best', 'Your best: {n}', { n: best }),
    leader: record?.country_record
      ? `${countryCodeToFlag(record.code)} ${t('home_survival_leader', 'Leader {n}', { n: record.country_record.streak })}`
      : undefined,
  };
}
