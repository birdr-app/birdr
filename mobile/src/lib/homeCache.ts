import { useCallback, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAccessToken, getRefreshToken } from '../api/auth';

/*
 * What the home screen showed last time, so it can be drawn at once and then refreshed.
 * Held in memory (read once at startup) and cleared when the account changes.
 */

const PREFIX = 'home-cache:';
const memory = new Map<string, unknown>();
let signedIn = false;

/** Call before the first screen is drawn. */
export async function loadHomeCache(): Promise<void> {
  try {
    signedIn = !!((await getRefreshToken()) || (await getAccessToken()));
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
    for (const [key, raw] of await AsyncStorage.multiGet(keys)) {
      if (raw) memory.set(key.slice(PREFIX.length), JSON.parse(raw));
    }
  } catch {
    // The screens just load the slow way.
  }
}

/** Whether a sign-in was stored at startup; it still has to be confirmed. */
export function wasSignedIn(): boolean {
  return signedIn;
}

export function readCache<T>(name: string): T | undefined {
  return memory.get(name) as T | undefined;
}

export function writeCache(name: string, value: unknown): void {
  memory.set(name, value);
  AsyncStorage.setItem(PREFIX + name, JSON.stringify(value) ?? 'null').catch(() => {});
}

export async function clearHomeCache(): Promise<void> {
  memory.clear();
  try {
    await AsyncStorage.multiRemove((await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX)));
  } catch {
    // Nothing to do.
  }
}

/** useState that starts from the value of last visit. `name` says what the value is about. */
export function useCachedState<T>(name: string, initial: T): [T, (value: T) => void] {
  const [state, setState] = useState<{ name: string; value: T } | null>(null);
  const stored = readCache<T>(name);
  const value = state?.name === name ? state.value : stored !== undefined ? stored : initial;
  const set = useCallback(
    (next: T) => {
      writeCache(name, next);
      setState({ name, value: next });
    },
    [name]
  );
  return [value, set];
}
