"""
Mark escaped cage and collection birds as 'uncertain' instead of 'native'.

The eBird species list of a region includes every escape, and sync_regions imports them all as
native without a frequency, which makes them quiz questions. 'uncertain' keeps them in the
country list for games with escapes switched on.

The rows come from jizz/data/likely_escapes.csv (reviewed by hand, 2027-01-02).

    python manage.py mark_likely_escapes                     # dry run
    python manage.py mark_likely_escapes --region CA-QC      # dry run, one region
    python manage.py mark_likely_escapes --apply
"""
import csv
from collections import defaultdict
from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import transaction
from django.db.models import Q

from jizz.models import CountrySpecies

DATA_FILE = Path(__file__).resolve().parents[2] / 'data' / 'likely_escapes.csv'


class Command(BaseCommand):
    help = "Mark likely escapes as 'uncertain' (dry run unless --apply)."

    def add_arguments(self, parser):
        parser.add_argument('--apply', action='store_true', help='Write the changes.')
        parser.add_argument(
            '--region', action='append', default=[],
            help='Only this region code (repeatable). Default: all listed regions.',
        )

    def handle(self, *args, **opts):
        wanted = defaultdict(set)
        with DATA_FILE.open(newline='') as fh:
            for row in csv.DictReader(fh):
                if not opts['region'] or row['region_code'] in opts['region']:
                    wanted[row['region_code']].add(row['species_code'])

        total = 0
        with transaction.atomic():
            for region, codes in sorted(wanted.items()):
                # Rows that gained a frequency or another status since the review are left alone.
                rows = CountrySpecies.objects.filter(
                    Q(frequency__isnull=True) | Q(frequency=''),
                    country_id=region,
                    species__code__in=codes,
                    status__in=['native', 'endemic', 'rare'],
                )
                names = sorted(rows.values_list('species__name', flat=True))
                if not names:
                    continue
                total += len(names)
                self.stdout.write(f'{region} ({len(names)}): {", ".join(names)}')
                if opts['apply']:
                    rows.update(status='uncertain')

        listed = sum(len(codes) for codes in wanted.values())
        verb = 'Marked' if opts['apply'] else 'Would mark'
        self.stdout.write(f'{verb} {total} of {listed} listed rows as uncertain.')
        if not opts['apply']:
            self.stdout.write('Dry run: nothing changed. Add --apply to write.')
