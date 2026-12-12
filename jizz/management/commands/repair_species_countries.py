import json
import time
from datetime import datetime

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from jizz.models import Species
from jizz.services.taxonomy_succession import fetch_spplist, repair_species_countries


class Command(BaseCommand):
    help = (
        "Rebuild the country lists of named species from eBird's regional species lists. For splits "
        'that were never recorded as a TaxonomyChange (for example Barn Owl: brnowl webowl1 eabowl1), '
        'where the continuing species kept the old lumped list. Dry run unless --apply; removed rows '
        'are written to a snapshot file so they can be restored. Needs EBIRD_API_TOKEN.'
    )

    def add_arguments(self, parser):
        parser.add_argument('species', nargs='+', help='eBird species codes, e.g. brnowl webowl1 eabowl1')
        parser.add_argument('--apply', action='store_true', help='Write the changes (default: report only).')
        parser.add_argument('--snapshot', default='',
                            help='File for the removed rows (default country_repair_<timestamp>.json).')

    def handle(self, *args, **options):
        token = settings.EBIRD_API_TOKEN or ''
        if not token:
            raise CommandError('EBIRD_API_TOKEN is not set.')
        species = []
        for code in options['species']:
            sp = Species.objects.filter(code=code, retired_at__isnull=True).first()
            if sp is None:
                raise CommandError(f'No active species with code {code!r}.')
            species.append(sp)
        apply = options['apply']

        def fetch(region):
            # eBird now and then refuses a request (rate limit): retry, then leave the region as is.
            for wait in (0, 2, 6):
                time.sleep(wait or 0.15)
                listed = fetch_spplist(region, token=token)
                if listed is not None:
                    return listed
            return None

        with transaction.atomic():
            stats = repair_species_countries(species, fetch=fetch, apply=apply)
        snapshot = stats.pop('removed_snapshot')
        prefix = '' if apply else '[dry-run] '
        for sp in species:
            per = stats['per_species'][sp.code]
            self.stdout.write(f'{prefix}{sp.code} {sp.name}: +{per["added"]} added, -{per["removed"]} removed')
        self.stdout.write(
            f'{prefix}{stats["regions"]} regions checked, {stats["unverified"]} skipped '
            f'(not an eBird region, not fetched or empty); {stats["added"]} added, {stats["removed"]} removed.'
        )
        if snapshot and apply:
            path = options['snapshot'] or f'country_repair_{datetime.now():%Y%m%d_%H%M%S}.json'
            with open(path, 'w') as fh:
                json.dump(snapshot, fh, indent=1)
            self.stdout.write(f'Removed rows saved to {path}')
        if apply and stats['added']:
            self.stdout.write("New rows copy the old list's commonness; run ebird_st_commonness to rescore them.")
