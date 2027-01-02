/** The trip the home page follows (the one opened last) and which home tab was open. */
export type CurrentTrip = { country: string; tab: 'home' | 'trip' };

const KEY = 'trip:current';

export function loadCurrentTrip(): CurrentTrip | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as CurrentTrip) : null;
  } catch {
    return null;
  }
}

export function saveCurrentTrip(value: CurrentTrip | null): void {
  try {
    if (value) window.localStorage.setItem(KEY, JSON.stringify(value));
    else window.localStorage.removeItem(KEY);
  } catch {
    /* the switch then lasts only while the page is open */
  }
}

/** Opening a trip makes it the current one; the home tab stays as it was. */
export function rememberTrip(country: string): void {
  saveCurrentTrip({ country, tab: loadCurrentTrip()?.tab ?? 'home' });
}
