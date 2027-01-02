import type { BirdrJourneyListItem } from '../api/birdrJourney';

/** The Country challenge of exactly this country, state or province. */
export function pickCountryJourney(journeys: BirdrJourneyListItem[], countryCode: string): BirdrJourneyListItem | null {
  return journeys.find((j) => j.country.code.trim().toUpperCase() === countryCode) ?? null;
}
