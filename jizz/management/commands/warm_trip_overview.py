from django.core.management.base import BaseCommand

from jizz.trips.api import cached_overview, overview_languages


class Command(BaseCommand):
    help = 'Rebuild the cached Trip prep overview (/api/trips/), so no visitor waits for it.'

    def handle(self, *args, **options):
        for lang in overview_languages():
            self.stdout.write(f'{lang}: {len(cached_overview(lang, refresh=True))} trips')
