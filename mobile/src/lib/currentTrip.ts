import AsyncStorage from '@react-native-async-storage/async-storage';
import { leagueFlag } from './league';

/** A trip over several countries has no flag of its own. */
const MULTI_COUNTRY_FLAGS: Record<string, string> = { BALTICS: '🇪🇪🇱🇻🇱🇹', IBERIA: '🇪🇸🇵🇹', BRITISHISLES: '🇬🇧🇮🇪' };

export function tripFlag(country: string): string {
  return MULTI_COUNTRY_FLAGS[country] || leagueFlag(country) || '🧳';
}

/** The trip the home screen follows (the one opened last) and which home tab was open. */
export type CurrentTrip = { country: string; tab: 'home' | 'trip' };

const KEY = 'trip:current';

export async function loadCurrentTrip(): Promise<CurrentTrip | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as CurrentTrip) : null;
  } catch {
    return null;
  }
}

async function save(value: CurrentTrip | null): Promise<void> {
  try {
    if (value) await AsyncStorage.setItem(KEY, JSON.stringify(value));
    else await AsyncStorage.removeItem(KEY);
  } catch {
    // The switch then lasts only while the app is open.
  }
}

/** Opening a trip makes it the current one; the home tab stays as it was. */
export async function rememberTrip(country: string): Promise<void> {
  const current = await loadCurrentTrip();
  await save({ country, tab: current?.tab ?? 'home' });
}

export const saveCurrentTrip = save;
