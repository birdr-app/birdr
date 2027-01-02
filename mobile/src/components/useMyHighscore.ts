import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { fetchMyHighscore, type MyHighscore } from '../api/scores';

/** Your place on the highscore list of your home country. */
export function useMyHighscore(country?: string): MyHighscore | null {
  const [data, setData] = useState<{ country: string; mine: MyHighscore | null } | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!country) return undefined;
      let cancelled = false;
      fetchMyHighscore(country)
        .then((mine) => !cancelled && setData({ country, mine }))
        .catch(() => !cancelled && setData(null));
      return () => {
        cancelled = true;
      };
    }, [country])
  );

  return data && data.country === country ? data.mine : null;
}
