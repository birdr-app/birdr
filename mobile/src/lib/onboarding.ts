import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAccessToken } from '../api/auth';
import { PLAYER_TOKEN_STORAGE_KEY } from '../api/player';

export const ONBOARDING_SEEN_KEY = 'motmot-onboarding-seen';

/** True on a first launch: never saw the welcome screen, never played, not signed in. */
export async function isNewVisitor(): Promise<boolean> {
  if (await AsyncStorage.getItem(ONBOARDING_SEEN_KEY)) return false;
  if (await AsyncStorage.getItem(PLAYER_TOKEN_STORAGE_KEY)) return false;
  return !(await getAccessToken());
}

export async function markOnboardingSeen(): Promise<void> {
  await AsyncStorage.setItem(ONBOARDING_SEEN_KEY, '1');
}

export async function sawOnboarding(): Promise<boolean> {
  return !!(await AsyncStorage.getItem(ONBOARDING_SEEN_KEY));
}

/** Region of the device language ("en-GB" is GB), for when the location guess fails. */
export function deviceRegion(): string {
  try {
    const region = Intl.DateTimeFormat().resolvedOptions().locale.split('-').pop() ?? '';
    return /^[A-Z]{2}$/.test(region) ? region : '';
  } catch {
    return '';
  }
}
