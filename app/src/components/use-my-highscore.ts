import { useEffect, useState } from 'react';
import { fetchMyHighscore, type MyHighscore } from '../api/hiscores';

/** Your place on the highscore list of your home country. */
export function useMyHighscore(country?: string): MyHighscore | null {
  const [data, setData] = useState<{ country: string; mine: MyHighscore | null } | null>(null);

  useEffect(() => {
    if (!country) return undefined;
    let cancelled = false;
    fetchMyHighscore(country)
      .then((mine) => {
        if (!cancelled) setData({ country, mine });
      })
      .catch(() => {
        if (!cancelled) setData(null);
      });
    return () => {
      cancelled = true;
    };
  }, [country]);

  return data && data.country === country ? data.mine : null;
}
