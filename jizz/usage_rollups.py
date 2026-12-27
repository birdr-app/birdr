"""
Stored per-day totals for the staff usage dashboard.

``UsageEvent`` has millions of rows, and aggregating them on every page load is what made the
dashboard slow. A finished (UTC) day never changes, so it is summarised once into
``UsageDailyRollup``; the dashboard adds those totals to a live aggregate of the few days
that are not summarised yet (normally just today).
"""

from __future__ import annotations

from collections import Counter
from datetime import date, datetime, timedelta
from typing import Any

from django.db import IntegrityError, transaction
from django.db.models import Count, Min, Q, Sum
from django.db.models.functions import TruncDay
from django.utils import timezone

from jizz.ip_geo import lookup_ip_country_mmdb, mmdb_available
from jizz.models import UsageDailyRollup, UsageEvent, UsageRollupDay

DIMENSIONS = ('platform', 'device_type', 'event_type', 'country_code')
TRAFFIC_FIELDS = ('referer_host', 'utm_source', 'utm_medium', 'utm_campaign')
_SEPARATOR = '\x1f'
_BATCH = 5000
_CHUNK = 1000
# Only this many of the not-yet-summarised keys are merged with the stored totals.
_LIVE_KEYS = 5000
# Paths carry ids, so a day has thousands of one-off ones. Only the busiest are stored, which
# is far more than the dashboard's top 20 needs.
PATHS_PER_DAY = 500


def day_start(day: date) -> datetime:
    return timezone.make_aware(datetime.combine(day, datetime.min.time()))


def _kind_rows(events, kind: str):
    """Yield ``UsageDailyRollup`` field dicts for one kind of total."""
    fields = {
        'path': ('path',),
        'ip': ('ip_address',),
        'session': ('session_key',),
        'traffic': TRAFFIC_FIELDS,
    }[kind]
    if kind == 'path':
        busiest = events.values('path').annotate(n=Count('id')).order_by('-n', 'path')[:PATHS_PER_DAY]
        events = events.filter(path__in=[row['path'] for row in busiest])
    elif kind == 'ip':
        events = events.exclude(ip_address__isnull=True)
    elif kind == 'session':
        events = events.exclude(session_key='')
    grouped = events.values(*DIMENSIONS, *fields).annotate(n=Count('id')).order_by()
    for row in grouped.iterator(chunk_size=_BATCH):
        yield {
            **{name: row[name] for name in DIMENSIONS},
            'kind': kind,
            'key': _SEPARATOR.join(str(row[name]) for name in fields),
            'events': row['n'],
        }


def _day_rows(events):
    """Every total for one day. Countries are looked up here, once, when GeoIP is set up."""
    countries: Counter[tuple[str, ...]] = Counter()
    geo = mmdb_available()
    for kind in ('path', 'ip', 'session', 'traffic'):
        for row in _kind_rows(events, kind):
            yield row
            if kind == 'ip' and geo:
                code = (lookup_ip_country_mmdb(row['key']).get('country_code') or '').upper()
                if code:
                    countries[(*(row[name] for name in DIMENSIONS), code)] += row['events']
    for (*dims, code), n in countries.items():
        yield {**dict(zip(DIMENSIONS, dims)), 'kind': 'country', 'key': code, 'events': n}


def build_day(day: date) -> bool:
    """Summarise one finished day. Returns False if it was already (or is being) summarised."""
    if day >= timezone.localdate():
        raise ValueError(f'{day} has not finished yet')
    events = UsageEvent.objects.filter(
        created_at__gte=day_start(day), created_at__lt=day_start(day + timedelta(days=1))
    )
    try:
        with transaction.atomic():
            # The unique marker comes first, so two processes cannot both add this day.
            UsageRollupDay.objects.create(day=day)
            batch: list[UsageDailyRollup] = []
            for fields in _day_rows(events):
                batch.append(UsageDailyRollup(day=day, **fields))
                if len(batch) >= _BATCH:
                    UsageDailyRollup.objects.bulk_create(batch)
                    batch = []
            UsageDailyRollup.objects.bulk_create(batch)
    except IntegrityError:
        if UsageRollupDay.objects.filter(day=day).exists():
            return False
        raise
    return True


def delete_day(day: date) -> None:
    with transaction.atomic():
        UsageDailyRollup.objects.filter(day=day).delete()
        UsageRollupDay.objects.filter(day=day).delete()


def missing_days(start: date, end: date) -> list[date]:
    """Finished days in the range that hold events but are not summarised yet, oldest first."""
    first_event = UsageEvent.objects.aggregate(first=Min('created_at'))['first']
    if first_event is None:
        return []
    start = max(start, timezone.localtime(first_event).date())
    end = min(end, timezone.localdate() - timedelta(days=1))
    done = set(UsageRollupDay.objects.filter(day__range=(start, end)).values_list('day', flat=True))
    days = (start + timedelta(days=i) for i in range((end - start).days + 1))
    return [day for day in days if day not in done]


class UsageTotals:
    """Totals for one date range and filter set: stored days plus a live query for the rest."""

    def __init__(self, start: date, end: date, events, filters: dict[str, str], *, use_stored: bool):
        stored_days: set[date] = set()
        if use_stored:
            stored_days = set(
                UsageRollupDay.objects.filter(day__range=(start, end)).values_list('day', flat=True)
            )
        stored = UsageDailyRollup.objects.filter(day__range=(start, end), **filters)
        self.stored = stored if stored_days else stored.none()

        # ``events`` is already filtered; narrow it to the days without stored totals.
        live_ranges = Q()
        first = None
        day = start
        while day <= end + timedelta(days=1):
            is_live = day <= end and day not in stored_days
            if is_live and first is None:
                first = day
            elif not is_live and first is not None:
                live_ranges |= Q(created_at__gte=day_start(first), created_at__lt=day_start(day))
                first = None
            day += timedelta(days=1)
        self.live = events.filter(live_ranges) if live_ranges else events.none()

    def series(self) -> list[dict[str, Any]]:
        counts: Counter[str] = Counter()
        for row in self.stored.filter(kind='traffic').values('day').annotate(n=Sum('events')).order_by():
            counts[row['day'].isoformat()] += row['n']
        live = self.live.annotate(day=TruncDay('created_at')).values('day').annotate(n=Count('id'))
        for row in live.order_by():
            counts[row['day'].date().isoformat()] += row['n']
        return [{'period': day, 'events': counts[day]} for day in sorted(counts)]

    def breakdowns(self) -> tuple[Counter, Counter, Counter]:
        """Events per platform, device type and event type."""
        names = ('platform', 'device_type', 'event_type')
        counters = (Counter(), Counter(), Counter())
        for queryset, total in (
            (self.stored.filter(kind='traffic'), Sum('events')),
            (self.live, Count('id')),
        ):
            for row in queryset.values(*names).annotate(n=total).order_by():
                for name, counter in zip(names, counters):
                    counter[row[name]] += row['n']
        return counters

    def top(self, kind: str, field: str, limit: int | None) -> list[tuple[str, int]]:
        """Busiest ``path`` or ``ip`` keys as ``(key, events)``; ``limit=None`` returns all."""
        live = self.live.exclude(ip_address__isnull=True) if field == 'ip_address' else self.live
        live = live.values(field).annotate(n=Count('id')).order_by('-n', field)
        if limit:
            live = live[: max(limit, _LIVE_KEYS)]
        counts: Counter[str] = Counter({str(row[field]): row['n'] for row in live})

        stored = self.stored.filter(kind=kind).values('key').annotate(n=Sum('events'))
        stored_counts: dict[str, int] = {}
        if limit:
            # The merged top is among the stored top and the keys that also have live events.
            for row in stored.order_by('-n', 'key')[:limit]:
                stored_counts[row['key']] = row['n']
            keys = list(counts)
            for i in range(0, len(keys), _CHUNK):
                for row in stored.filter(key__in=keys[i : i + _CHUNK]).order_by():
                    stored_counts[row['key']] = row['n']
        else:
            for row in stored.order_by():
                stored_counts[row['key']] = row['n']
        counts.update(stored_counts)
        return sorted(counts.items(), key=lambda item: (-item[1], item[0]))[:limit]

    def stored_countries(self) -> Counter:
        """Events per GeoIP country on the stored days."""
        rows = self.stored.filter(kind='country').values('key').annotate(n=Sum('events'))
        return Counter({row['key']: row['n'] for row in rows.order_by()})

    def live_ips(self) -> list[dict[str, Any]]:
        live = self.live.exclude(ip_address__isnull=True).values('ip_address')
        return [
            {'ip_address': str(row['ip_address']), 'events': row['n']}
            for row in live.annotate(n=Count('id')).order_by()
        ]

    def unique_sessions(self) -> int:
        stored = self.stored.filter(kind='session').values_list('key').order_by()
        live = self.live.exclude(session_key='').values_list('session_key').order_by().distinct()
        # UNION drops duplicates, so a session seen on several days counts once. Django skips
        # the union when nothing is stored, hence ``distinct()`` on both sides.
        return stored.distinct().union(live).count()

    def traffic(self) -> list[dict[str, Any]]:
        """Rows of referer host and UTM values with their event counts."""
        counts: Counter[tuple[str, ...]] = Counter()
        stored = self.stored.filter(kind='traffic').values('key').annotate(n=Sum('events'))
        for row in stored.order_by():
            counts[tuple(row['key'].split(_SEPARATOR))] += row['n']
        for row in self.live.values(*TRAFFIC_FIELDS).annotate(n=Count('id')).order_by():
            counts[tuple(row[name] for name in TRAFFIC_FIELDS)] += row['n']
        return [{**dict(zip(TRAFFIC_FIELDS, key)), 'events': n} for key, n in counts.items()]
