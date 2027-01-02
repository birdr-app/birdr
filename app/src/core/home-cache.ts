import { useCallback, useMemo, useState } from 'react';
import { authService } from '../api/services/auth.service';

/*
 * What the home page showed last time, so it can be drawn at once and then refreshed.
 * Kept per account (or guest player), so nobody sees another player's page.
 */

const PREFIX = 'home-cache:';

function owner(): string {
  try {
    const jwt = authService.getAccessToken();
    if (jwt) {
      const payload = JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      return `user-${payload.user_id ?? payload.email}`;
    }
    return localStorage.getItem('player-token') || 'guest';
  } catch {
    return 'guest';
  }
}

export function readCache<T>(name: string): T | undefined {
  try {
    const raw = localStorage.getItem(`${PREFIX}${owner()}:${name}`);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}

export function writeCache(name: string, value: unknown): void {
  try {
    localStorage.setItem(`${PREFIX}${owner()}:${name}`, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the page just loads the slow way next time.
  }
}

/** useState that starts from the value of last visit. `name` says what the value is about. */
export function useCachedState<T>(name: string, initial: T): [T, (value: T) => void] {
  const key = `${owner()}:${name}`;
  const [state, setState] = useState<{ key: string; value: T } | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stored = useMemo(() => readCache<T>(name), [key]);
  const value = state?.key === key ? state.value : stored !== undefined ? stored : initial;
  const set = useCallback(
    (next: T) => {
      writeCache(name, next);
      setState({ key, value: next });
    },
    [key, name],
  );
  return [value, set];
}
