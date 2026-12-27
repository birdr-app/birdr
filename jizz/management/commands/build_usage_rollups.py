from datetime import date, timedelta

from django.core.management.base import BaseCommand
from django.db import connection, transaction
from django.utils import timezone

from jizz.models import UsageRollupDay
from jizz.usage_rollups import build_day, delete_day, missing_days


class Command(BaseCommand):
    help = 'Store per-day usage totals for the staff dashboard (finished days that are missing).'

    def add_arguments(self, parser):
        parser.add_argument('--start', type=date.fromisoformat, help='First day, YYYY-MM-DD.')
        parser.add_argument('--end', type=date.fromisoformat, help='Last day, YYYY-MM-DD.')
        parser.add_argument('--rebuild', action='store_true', help='Also redo stored days.')

    def handle(self, *args, start=None, end=None, rebuild=False, **options):
        yesterday = timezone.localdate() - timedelta(days=1)
        start = start or date(2020, 1, 1)
        end = min(end or yesterday, yesterday)
        days = missing_days(start, end)
        if rebuild:
            stored = UsageRollupDay.objects.filter(day__range=(start, end))
            days = sorted({*days, *stored.values_list('day', flat=True)})
        for day in days:
            with transaction.atomic():
                if connection.vendor == 'postgresql':
                    with connection.cursor() as cursor:
                        cursor.execute("SET LOCAL work_mem = '32MB'")
                # One transaction, so the dashboard never sees the day half redone.
                if rebuild:
                    delete_day(day)
                build_day(day)
            self.stdout.write(f'{day} stored')
        self.stdout.write(self.style.SUCCESS(f'{len(days)} day(s) stored.'))
