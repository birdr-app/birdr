import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { fetchMyHighscore, type MyHighscore } from '../api/scores';
import { useCachedState } from '../lib/homeCache';

/** Your place on the highscore list of your home country. */
export function useMyHighscore(country?: string): MyHighscore | null {
  const [data, setData] = useCachedState<{ country: string; mine: MyHighscore | null } | null>(`highscore:${country}`, null);

  useFocusEffect(
    useCallback(() => {
      if (!country) return undefined;
      let cancelled = false;
      fetchMyHighscore(country)
        .then((mine) => !cancelled && setData({ country, mine }))
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [country])
  );

  return data && data.country === country ? data.mine : null;
}
