"""Where to see a trip's specialties: the eBird hotspots that report them most.

``jizz/trips/data/<cc>/sites.json`` is written by ``trip_prep_sites`` and covers the country trip
and its region packs. Counts are records in eBird's GBIF dataset (CC BY 4.0): where people report a
bird, not the chance of seeing it.
"""

from jizz.trips.content import TRIPS, country_dir, db_country, load_scope, read_json

SITES_PER_BIRD = 3
#: A hotspot needs this many records of the bird to be worth sending someone to.
MIN_SITE_RECORDS = 5
#: If the top hotspots together hold less than this share, the bird is everywhere: name no site.
MIN_TOP_SHARE = 0.15

DATASET_URL = 'https://www.gbif.org/dataset/4fa7b334-ce0d-4e88-aaae-2e0c138d049e'


def specialty_codes(country: str) -> list[str]:
    """The endemics and hand-listed regional specialities of a country trip and its packs."""
    country = db_country(country)
    trips = [country] + [code for code, meta in TRIPS.items() if meta.get('parent') == country]
    codes = set()
    for trip in trips:
        units = read_json(country_dir(trip) / 'units.json') or {}
        codes.update(c for g in units.get('groups', []) for c in g.get('endemics', []))
        codes.update(load_scope(trip)['regional_specialities'])
    return sorted(codes)


def pick_sites(counts: list[tuple[str, int]], total: int, lookup) -> list[dict]:
    """The top hotspots from ``counts`` (eBird location id, records), busiest first.

    ``lookup(loc_id)`` returns the hotspot's details, or None for a location that isn't a public
    hotspot (a personal location): those are never shown.
    """
    sites = []
    for loc_id, records in sorted(counts, key=lambda row: -row[1]):
        if records < MIN_SITE_RECORDS or len(sites) == SITES_PER_BIRD:
            break
        info = lookup(loc_id)
        if info:
            sites.append({'id': loc_id, **info, 'records': records})
    if not total or sum(s['records'] for s in sites) / total < MIN_TOP_SHARE:
        return []
    return sites


def load_sites(trip: str) -> dict:
    """``{species_code: [site, …]}`` for a trip or region pack; empty when not generated."""
    data = read_json(country_dir(db_country(trip)) / 'sites.json') or {}
    return data.get('species', {})
