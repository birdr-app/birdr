import { apiClient } from './client';
import { getApiBaseUrl } from './baseUrl';

/** Trip prep texts exist in these app languages (see TRIPS in jizz/trips/content.py). */
export const TRIP_LOCALES = ['en', 'nl'];

export type TripMedia = {
  id: number;
  url: string;
  contributor: string;
  license: string;
  source: string;
};

/** A public eBird hotspot; `records` counts reports there, not the chance of seeing the bird. */
export type TripSite = { id: string; name: string; region: string; records: number };

export type TripSpecies = {
  code: string;
  species_id: number;
  name: string;
  latin: string;
  group: string;
  endemic: boolean;
  look_for: string[];
  /** Endemics and specialities: the eBird hotspots that report this bird most. */
  sites?: TripSite[];
  here: string;
  images: TripMedia[];
  quiz_images: TripMedia[];
};

/** A bird from home that a trip bird looks like; only the photos and the name. */
export type TripHomeSpecies = {
  code: string;
  species_id: number;
  name: string;
  latin: string;
  images: TripMedia[];
  quiz_images: TripMedia[];
};

/** A trip bird and its lookalike from home, with lines that tell them apart. */
export type TripLookalike = { here: string; home: string; tell: string[] };

export type TripGroup = {
  slug: string;
  name: string;
  about: string;
  here: string;
  false_friends: { if_known: string[]; text: string }[];
  species: string[];
  endemics: string[];
};

export type TripUnit = {
  slug: string;
  title: string;
  intro: string;
  groups: string[];
  species: string[];
};

export type TripSummary = {
  country: string;
  name: string;
  species_count: number;
  endemic_count: number;
  lookalike_count?: number;
  group_count: number;
  languages: string[];
  /** The countries of a trip over several (Iberia, Baltics): the overview shows a row for each. */
  countries?: { code: string; name: string }[];
  /** Overview only: birds in the region packs, other regular birds for Advanced, birds on record. */
  region_species_count?: number;
  extra_count?: number;
  recorded_count?: number;
  /** A region pack names the country trip it adds to (e.g. CR for CR-CARIBBEAN). */
  parent?: string | null;
  parent_name?: string | null;
};

/** A region pack as the country trip lists it: extra birds for one part of the country. */
export type TripRegion = TripSummary & { intro: string; image?: string | null; /** eBird codes of the pack's birds. */ codes?: string[] };

export type Trip = TripSummary & {
  lang: string;
  intro: string;
  groups: TripGroup[];
  units: TripUnit[];
  first_day: TripUnit;
  endemics: {
    why_here: string;
    where: { title: string; text: string }[];
    families: { title: string; text: string }[];
    units: TripUnit[];
  };
  species: Record<string, TripSpecies>;
  lookalikes?: TripLookalike[];
  /** Home birds of the lookalike pairs that aren't trip birds themselves. */
  home_species?: Record<string, TripHomeSpecies>;
  /** Region packs of this country; empty on a pack itself. */
  regions?: TripRegion[];
  /** Birds an Advanced game can ask about that the trip doesn't teach: units built from the database. */
  plus?: { units: TripUnit[]; species: Record<string, TripSpecies> };
  /** Numbers for the country story; empty on a region pack. */
  counts?: { recorded: number; trip: number; plus: number };
};

export type TripProgress = {
  country: string;
  /** eBird codes of the trip's species the player has answered right, in any game. */
  known: string[];
  /** Bird groups the player knows a species of, in any country. */
  known_group_slugs: string[];
};

export type TripAnswer = { species_id: number; answer_id: number; media_id: number | null };

/** The overview lists countries per continent. A trip over several countries is one line: its name,
 *  then a link per country. */
export type TripCountryLink = { key: string; trip: TripSummary; code: string; name: string };
export type TripSection = {
  continent: TripContinent;
  countries: TripCountryLink[];
  groups: { trip: TripSummary; countries: TripCountryLink[] }[];
};

export type TripContinent = 'europe' | 'africa' | 'asia' | 'americas' | 'oceania' | 'other';

const CONTINENT_TRIPS: Record<Exclude<TripContinent, 'other'>, string> = {
  europe: 'FR IS IBERIA BRITISHISLES BALTICS SEEUROPE ALPS NORDICS',
  africa: 'MA ZA UG MG SC WESTAFRICA',
  asia: 'IN LK TH KH JP CAUCASUS ARABIA PH',
  americas: 'CA US MX CR CO BR DO',
  oceania: 'AU NZ',
};

export function tripSections(trips: TripSummary[], lang: string): TripSection[] {
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, lang, { sensitivity: 'base' });
  const continentOf = (id: string) =>
    (Object.keys(CONTINENT_TRIPS) as (keyof typeof CONTINENT_TRIPS)[]).find((c) => CONTINENT_TRIPS[c].split(' ').includes(id)) ??
    'other';
  const order: TripContinent[] = ['europe', 'africa', 'asia', 'americas', 'oceania', 'other'];
  return order
    .map((continent) => {
      const own = trips.filter((t) => !t.parent && continentOf(t.country) === continent);
      const several = (t: TripSummary) => (t.countries?.length ?? 0) > 1;
      return {
        continent,
        countries: own
          .filter((t) => !several(t))
          .map((t) => ({ key: t.country, trip: t, code: t.country, name: t.name }))
          .sort(byName),
        groups: own
          .filter(several)
          .sort(byName)
          .map((trip) => ({
            trip,
            countries: trip.countries!.map((c) => ({ key: `${trip.country}:${c.code}`, trip, code: c.code, name: c.name })).sort(byName),
          })),
      };
    })
    .filter((s) => s.countries.length || s.groups.length);
}

export async function fetchTrips(lang: string): Promise<TripSummary[]> {
  const res = await fetch(`${getApiBaseUrl()}/api/trips/?lang=${encodeURIComponent(lang)}`);
  if (!res.ok) throw new Error(`trips ${res.status}`);
  return res.json();
}

export async function fetchTrip(country: string, lang: string): Promise<Trip> {
  const res = await fetch(`${getApiBaseUrl()}/api/trips/${country}/?lang=${encodeURIComponent(lang)}`);
  if (!res.ok) throw new Error(`trip ${res.status}`);
  return res.json();
}

/** Per bird, 12 numbers (Jan..Dec): how likely it is that month, 1 = its best month, 0 = not recorded. */
export type TripSeasonality = {
  country: string;
  months: Record<string, number[]>;
  /** The first day's birds per travel month ("1".."12"); empty when the trip has no scores yet. */
  first_day?: Record<string, string[]>;
  source?: string;
};

/** The trip with the first day of the travel month, when the server has one. Every bird of it is a bird of the trip. */
export function withTravelMonth(trip: Trip, firstDay: string[] | null): Trip {
  const codes = (firstDay ?? []).filter((c) => trip.species[c]);
  return codes.length ? { ...trip, first_day: { ...trip.first_day, species: codes } } : trip;
}

export async function fetchTripSeasonality(country: string): Promise<TripSeasonality> {
  const res = await fetch(`${getApiBaseUrl()}/api/trips/${country}/seasonality/`);
  if (!res.ok) throw new Error(`trip seasonality ${res.status}`);
  return res.json();
}

const EMPTY_PROGRESS = (country: string): TripProgress => ({ country, known: [], known_group_slugs: [] });

/** The player's known species. Without a player or a network, the trip starts from nothing. */
export async function fetchTripProgress(country: string): Promise<TripProgress> {
  try {
    return await apiClient.get<TripProgress>(`/api/trips/${country}/progress/`);
  } catch {
    return EMPTY_PROGRESS(country);
  }
}

/** Store a unit quiz as a game; returns fresh progress, or null when it couldn't be saved. */
export async function postTripAnswers(country: string, answers: TripAnswer[]): Promise<TripProgress | null> {
  try {
    return await apiClient.post<TripProgress>(`/api/trips/${country}/answers/`, { answers });
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- state on this device

export type TripLocalState = {
  /** Units finished (every bird answered right once). */
  units_done: string[];
  /** Species whose card the player has seen. */
  cards_seen: string[];
  families_done: boolean;
  lookalikes_done: boolean;
  /** Region packs the player added to this country's trip: their birds count in its total. */
  regions: string[];
  /** Species answered wrong last time in a trip quiz: the "shaky" ones. */
  shaky: string[];
  /** Species answered right in a trip quiz on this device (counts even when saving failed). */
  right: string[];
  /** Longest run in the trip's survival test. */
  survival_best?: number;
};

const stateKey = (country: string) => `trip:${country}:state`;

export function loadTripState(country: string): TripLocalState {
  const empty: TripLocalState = { units_done: [], cards_seen: [], families_done: false, lookalikes_done: false, regions: [], shaky: [], right: [] };
  try {
    const raw = window.localStorage.getItem(stateKey(country));
    if (raw) return { ...empty, ...JSON.parse(raw) };
  } catch {
    // Blocked storage: the trip still works, it just doesn't remember units.
  }
  return empty;
}

export function saveTripState(country: string, state: TripLocalState): TripLocalState {
  try {
    window.localStorage.setItem(stateKey(country), JSON.stringify(state));
  } catch {
    // Progress then lasts only for this visit.
  }
  return state;
}

export function updateTripState(country: string, change: (s: TripLocalState) => TripLocalState): TripLocalState {
  return saveTripState(country, change(loadTripState(country)));
}
