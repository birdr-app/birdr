/** The trip prep that covers a country: its own, or one over several countries. Not a region pack. */
export function tripFor<T extends { country: string; parent?: string | null; countries?: { code: string }[] }>(
  trips: T[],
  code: string
): T | undefined {
  const own = trips.filter((t) => !t.parent);
  return own.find((t) => t.country === code) ?? own.find((t) => t.countries?.some((c) => c.code === code));
}
