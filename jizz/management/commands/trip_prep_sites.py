"""Find the eBird hotspots that report a trip's endemics and specialities most.

    manage.py trip_prep_sites --country CO
    manage.py trip_prep_sites --all

Writes ``jizz/trips/data/<cc>/sites.json``. Counts come from GBIF's copy of the eBird dataset
(CC BY 4.0, facet on ``locality``, which holds the eBird location id); hotspot names come from the
eBird API (``EBIRD_API_TOKEN``), which also tells public hotspots from personal locations.
"""

import datetime
import time

import httpx
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from jizz.models import Species
from jizz.services.gbif_region_months import EBIRD_GBIF_DATASET_KEY
from jizz.trips.content import TRIPS, country_dir, is_region, trip_countries, write_json
from jizz.trips.sites import DATASET_URL, pick_sites, specialty_codes

GBIF = 'https://api.gbif.org/v1'
EBIRD = 'https://api.ebird.org/v2'
YEARS = 10
#: Personal locations can outrank hotspots, so look further than the sites we keep.
FACET_LIMIT = 12


def get_json(client, url, **kwargs):
    for attempt in range(5):
        try:
            r = client.get(url, **kwargs)
        except httpx.TransportError:
            r = None
        if r is not None and r.status_code != 429 and r.status_code < 500:
            return r
        time.sleep(3 * (attempt + 1))
    raise CommandError(f'no answer from {url}')


class Command(BaseCommand):
    help = 'Write "where to see it" hotspots for a trip\'s endemics and specialities.'

    def add_arguments(self, parser):
        parser.add_argument('--country', help='ISO alpha-2 or trip id, e.g. CO')
        parser.add_argument('--all', action='store_true', help='Every country trip with specialties.')

    def handle(self, *args, **opts):
        if not settings.EBIRD_API_TOKEN:
            raise CommandError('EBIRD_API_TOKEN is not set')
        if bool(opts['country']) == opts['all']:
            raise CommandError('give --country or --all')
        countries = [opts['country'].upper()] if opts['country'] else [c for c in TRIPS if not is_region(c)]
        self.hotspots = {}
        with httpx.Client(timeout=60, headers={'User-Agent': 'jizz-django/trip-sites'}) as client:
            for country in countries:
                self.build(client, country)

    def hotspot(self, client, loc_id):
        if loc_id not in self.hotspots:
            r = get_json(client, f'{EBIRD}/ref/hotspot/info/{loc_id}',
                         headers={'X-eBirdApiToken': settings.EBIRD_API_TOKEN})
            if r.status_code in (401, 403):
                raise CommandError('eBird refused the API token')
            # A personal location answers 200 with an empty body.
            data = r.json() if r.status_code == 200 and r.content.strip() else {}
            self.hotspots[loc_id] = {
                'name': data['name'],
                'region': data.get('subnational1Name', ''),
                'country': data.get('countryCode', ''),
            } if data.get('name') else None
        return self.hotspots[loc_id]

    def build(self, client, country):
        codes = specialty_codes(country)
        if not codes:
            return
        latin = dict(Species.objects.filter(code__in=codes).values_list('code', 'name_latin'))
        this_year = datetime.date.today().year
        species, unmatched, nothing = {}, [], []
        for code in codes:
            match = get_json(client, f'{GBIF}/species/match',
                             params={'name': latin.get(code, ''), 'class': 'Aves'}).json()
            if match.get('matchType') in (None, 'NONE', 'HIGHERRANK'):
                unmatched.append(code)
                continue
            params = [
                ('datasetKey', EBIRD_GBIF_DATASET_KEY),
                ('taxonKey', match['usageKey']),
                ('year', f'{this_year - YEARS},{this_year}'),
                ('limit', 0),
                ('facet', 'locality'),
                ('facetLimit', FACET_LIMIT),
            ] + [('country', c) for c in trip_countries(country)]
            data = get_json(client, f'{GBIF}/occurrence/search', params=params).json()
            counts = [(c['name'], c['count']) for f in data.get('facets', []) for c in f['counts']]
            sites = pick_sites(counts, data.get('count', 0), lambda loc: self.hotspot(client, loc))
            if sites:
                species[code] = sites
            else:
                nothing.append(code)
        write_json(country_dir(country) / 'sites.json', {
            'source': 'eBird Observation Dataset via GBIF, CC BY 4.0',
            'url': DATASET_URL,
            'years': [this_year - YEARS, this_year],
            'generated': datetime.date.today().isoformat(),
            'species': species,
        })
        self.stdout.write(
            f'{country}: {len(species)} of {len(codes)} birds have sites'
            f'{"; no hotspot stands out: " + " ".join(nothing) if nothing else ""}'
            f'{"; no GBIF name: " + " ".join(unmatched) if unmatched else ""}'
        )
