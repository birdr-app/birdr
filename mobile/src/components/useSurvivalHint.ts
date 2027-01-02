import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { fetchSurvivalRecord, type SurvivalRecordResponse } from '../api/survival';
import { useGame } from '../context/GameContext';
import { useTranslation } from '../i18n/TranslationContext';
import { leagueFlag } from '../lib/league';
import { useCachedState } from '../lib/homeCache';

/** Your best Survival streak (0: not played) and the leader's line, for the country Survival starts in. */
export function useSurvivalHint(homeCountry?: string): { best: number; bestLabel: string; leader?: string } {
  const { t } = useTranslation();
  const { country, player } = useGame();
  const code = country?.code ?? homeCountry;
  const token = player?.token ?? null;
  const [data, setData] = useCachedState<(SurvivalRecordResponse & { code: string }) | null>(`survival:${code}`, null);

  useFocusEffect(
    useCallback(() => {
      if (!code) return undefined;
      let cancelled = false;
      fetchSurvivalRecord(code, token)
        .then((record) => !cancelled && setData({ ...record, code }))
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [code, token])
  );

  const record = data && data.code === code ? data : null;
  const best = record?.personal_best ?? 0;
  return {
    best,
    bestLabel: t('home_survival_best', { n: best }),
    leader: record?.country_record ? `${leagueFlag(record.code)} ${t('home_survival_leader', { n: record.country_record.streak })}` : undefined,
  };
}
