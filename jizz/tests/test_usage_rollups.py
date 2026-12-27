from datetime import date, datetime, timedelta
from unittest.mock import patch

from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone

from jizz.models import UsageDailyRollup, UsageEvent, UsageRollupDay
from jizz.usage_analytics import usage_dashboard
from jizz.usage_rollups import build_day, missing_days

DAY_ONE = date(2026, 5, 1)
DAY_TWO = date(2026, 5, 2)


def _event(day, *, path, ip='84.85.68.210', session='s1', **fields):
    row = UsageEvent.objects.create(path=path, ip_address=ip, session_key=session, **fields)
    UsageEvent.objects.filter(pk=row.pk).update(
        created_at=timezone.make_aware(datetime(day.year, day.month, day.day, 12, 0))
    )


@override_settings(USAGE_STATS_CACHE_SECONDS=0)
@patch('jizz.ip_geo.mmdb_available', return_value=True)
@patch('jizz.usage_rollups.mmdb_available', lambda: True)
@patch('jizz.usage_rollups.lookup_ip_country_mmdb', lambda ip: {'country_code': 'NL'})
@patch('jizz.ip_geo.lookup_ip_country_mmdb', lambda ip: {'country_code': 'NL'})
@patch('jizz.ip_geo.enrich_ip_rows', lambda rows: rows)
class UsageRollupTests(TestCase):
    def setUp(self):
        _event(DAY_ONE, path='/a', platform='web', referer_host='google.com', utm_source='news')
        _event(DAY_ONE, path='/b', platform='ios', session='s2', ip='139.178.131.76')
        _event(DAY_TWO, path='/a', platform='web')
        _event(DAY_TWO, path='/a', platform='ios', session='s3', ip=None, event_type='api')

    def _dashboards(self):
        return [
            usage_dashboard(DAY_ONE, DAY_TWO, **filters)
            for filters in ({}, {'platform': 'ios'}, {'event_type': 'api'}, {'ip_address': '84.85.68.210'})
        ]

    def test_stored_days_give_the_same_numbers_as_the_raw_events(self, _mmdb):
        with patch('jizz.usage_analytics.LAZY_ROLLUP_DAYS', 0), patch(
            'jizz.usage_rollups.build_day'
        ), patch('jizz.usage_rollups.missing_days', return_value=[]):
            raw = self._dashboards()
        self.assertFalse(UsageRollupDay.objects.exists())

        # One day stored and one live, then both stored.
        for day in (DAY_ONE, DAY_TWO):
            self.assertTrue(build_day(day))
            with patch('jizz.usage_rollups.missing_days', return_value=[]):
                self.assertEqual(self._dashboards(), raw)

        all_events = raw[0][0]
        self.assertEqual(all_events['total_events'], 4)
        self.assertEqual(all_events['unique_sessions'], 3)
        self.assertEqual(all_events['top_paths'][0], {'path': '/a', 'events': 3})
        self.assertEqual(all_events['by_country'], [{'country_code': 'NL', 'events': 3}])

    def test_stored_day_no_longer_reads_the_events(self, _mmdb):
        build_day(DAY_ONE)
        build_day(DAY_TWO)
        UsageEvent.objects.all().delete()
        payload, top_ips = usage_dashboard(DAY_ONE, DAY_TWO)
        self.assertEqual(payload['total_events'], 4)
        self.assertEqual(top_ips[0], {'ip_address': '84.85.68.210', 'events': 2})

    def test_only_the_busiest_paths_are_stored(self, _mmdb):
        with patch('jizz.usage_rollups.PATHS_PER_DAY', 1):
            build_day(DAY_ONE)
        paths = UsageDailyRollup.objects.filter(kind='path').values_list('key', flat=True)
        self.assertEqual(list(paths), ['/a'])
        self.assertEqual(usage_dashboard(DAY_ONE, DAY_ONE)[0]['total_events'], 2)

    def test_stored_countries_need_no_lookup_on_page_load(self, _mmdb):
        build_day(DAY_ONE)
        build_day(DAY_TWO)
        with patch('jizz.ip_geo.lookup_ip_country_mmdb') as lookup:
            payload, _ips = usage_dashboard(DAY_ONE, DAY_TWO)
        lookup.assert_not_called()
        self.assertEqual(payload['by_country'], [{'country_code': 'NL', 'events': 3}])

    def test_building_twice_adds_nothing(self, _mmdb):
        self.assertTrue(build_day(DAY_ONE))
        rows = UsageDailyRollup.objects.count()
        self.assertFalse(build_day(DAY_ONE))
        self.assertEqual(UsageDailyRollup.objects.count(), rows)

    def test_today_cannot_be_stored(self, _mmdb):
        with self.assertRaises(ValueError):
            build_day(timezone.localdate())
        self.assertNotIn(timezone.localdate(), missing_days(DAY_ONE, timezone.localdate()))

    def test_page_load_stores_only_a_few_missing_days(self, _mmdb):
        usage_dashboard(DAY_ONE, DAY_ONE + timedelta(days=9))
        self.assertEqual(UsageRollupDay.objects.count(), 2)

    def test_command_stores_and_rebuilds(self, _mmdb):
        call_command('build_usage_rollups', end=DAY_TWO, verbosity=0, stdout=open('/dev/null', 'w'))
        self.assertEqual(UsageRollupDay.objects.count(), 2)
        rows = UsageDailyRollup.objects.count()
        call_command('build_usage_rollups', start=DAY_ONE, end=DAY_TWO, rebuild=True, stdout=open('/dev/null', 'w'))
        self.assertEqual(UsageDailyRollup.objects.count(), rows)
