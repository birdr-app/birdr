from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Literal

from django.db.models import Count
from django.db.models.functions import TruncDay, TruncMonth, TruncWeek
from django.utils import timezone


from jizz.models import Game, PlayerScore
from jizz.playable_regions import hyphen_parent_code

Granularity = Literal['day', 'week', 'month']

# Quiz country codes rolled up onto world-map ISO alpha-2 regions.
# Hyphenated codes (US-MA, US-EAST, NL-NH) also roll up via prefix; this dict
# is a fallback for any non-hyphen aliases.
WORLD_MAP_COUNTRY_ROLLUP: dict[str, str] = {
    'US-EAST': 'US',
    'US-WEST': 'US',
    'US-AK': 'US',
    'US-HI': 'US',
    'NL-NH': 'NL',
}

_TRUNC = {
    'day': TruncDay,
    'week': TruncWeek,
    'month': TruncMonth,
}


def default_date_range() -> tuple[date, date]:
    """First day of the month 11 months ago through today (12 calendar months)."""
    end = timezone.localdate()
    month = end.month - 11
    year = end.year
    while month <= 0:
        month += 12
        year -= 1
    return date(year, month, 1), end


def parse_date_param(value: str | None, fallback: date) -> date:
    if not value:
        return fallback
    try:
        return date.fromisoformat(value.strip()[:10])
    except ValueError:
        return fallback


def parse_granularity(value: str | None) -> Granularity:
    if value in _TRUNC:
        return value  # type: ignore[return-value]
    return 'month'


def normalize_range(
    start: date,
    end: date,
    *,
    granularity: Granularity,
) -> tuple[date, date]:
    if start > end:
        start, end = end, start

    max_days = {'day': 366, 'week': 366 * 2, 'month': 366 * 5}[granularity]
    if (end - start).days > max_days:
        start = end - timedelta(days=max_days)

    return start, end


def _period_start(value: date | datetime, granularity: Granularity) -> date:
    if isinstance(value, datetime):
        value = timezone.localdate(value)
    if granularity == 'month':
        return value.replace(day=1)
    if granularity == 'week':
        return value - timedelta(days=value.weekday())
    return value


def _advance_period(current: date, granularity: Granularity) -> date:
    if granularity == 'day':
        return current + timedelta(days=1)
    if granularity == 'week':
        return current + timedelta(days=7)
    month = current.month + 1
    year = current.year
    if month > 12:
        month = 1
        year += 1
    return date(year, month, 1)


def _end_period(start: date, end: date, granularity: Granularity) -> date:
    if granularity == 'day':
        return start
    if granularity == 'week':
        return min(start + timedelta(days=6), end)
    if start.month == 12:
        last = date(start.year, 12, 31)
    else:
        last = date(start.year, start.month + 1, 1) - timedelta(days=1)
    return min(last, end)


def iter_periods(start: date, end: date, granularity: Granularity):
    current = _period_start(start, granularity)
    if current < start:
        current = start if granularity == 'day' else _period_start(start, granularity)
    while current <= end:
        yield current
        current = _advance_period(current, granularity)


def games_played_rows(
    start: date,
    end: date,
    *,
    granularity: Granularity = 'month',
) -> list[dict]:
    """
    Count distinct games and players per period from PlayerScore rows.

    Dates are taken from Game.created (PlayerScore has no timestamp).
    """
    start, end = normalize_range(start, end, granularity=granularity)
    trunc = _TRUNC[granularity]('game__created')

    start_dt = timezone.make_aware(datetime.combine(start, datetime.min.time()))
    end_dt = timezone.make_aware(datetime.combine(end, datetime.max.time()))

    aggregated = {
        _period_start(row['period'], granularity): row
        for row in (
            PlayerScore.objects.filter(
                game__isnull=False,
                game__created__gte=start_dt,
                game__created__lte=end_dt,
            )
            .annotate(period=trunc)
            .values('period')
            .annotate(
                games=Count('game_id', distinct=True),
                players=Count('player_id', distinct=True),
            )
        )
    }

    rows: list[dict] = []
    for period_start in iter_periods(start, end, granularity):
        bucket = aggregated.get(period_start, {})
        rows.append(
            {
                'period': period_start.isoformat(),
                'period_end': _end_period(period_start, end, granularity).isoformat(),
                'games': bucket.get('games', 0),
                'players': bucket.get('players', 0),
            }
        )
    return rows


def world_map_country_code(country_code: str) -> str | None:
    """Map a quiz country code to ISO alpha-2 for jsVectorMap, or None if unmappable."""
    code = (country_code or '').strip().upper()
    if not code:
        return None
    if code in WORLD_MAP_COUNTRY_ROLLUP:
        return WORLD_MAP_COUNTRY_ROLLUP[code]
    prefix = hyphen_parent_code(code)
    if prefix:
        return prefix
    if len(code) == 2 and code.isalpha():
        return code
    return None


def games_played_by_country(
    start: date,
    end: date,
    *,
    granularity: Granularity = 'month',
    limit: int = 25,
) -> dict:
    """Distinct games and players per quiz country in the date range."""
    start, end = normalize_range(start, end, granularity=granularity)
    start_dt = timezone.make_aware(datetime.combine(start, datetime.min.time()))
    end_dt = timezone.make_aware(datetime.combine(end, datetime.max.time()))

    rows = list(
        PlayerScore.objects.filter(
            game__isnull=False,
            game__country__isnull=False,
            game__created__gte=start_dt,
            game__created__lte=end_dt,
        )
        .values('game__country_id', 'game__country__name')
        .annotate(
            games=Count('game_id', distinct=True),
            players=Count('player_id', distinct=True),
        )
        .order_by('-games', 'game__country__name')
    )

    by_country = [
        {
            'country_code': row['game__country_id'],
            'country_name': row['game__country__name'] or row['game__country_id'],
            'games': row['games'],
            'players': row['players'],
        }
        for row in rows[:limit]
    ]

    country_map: dict[str, int] = {}
    for row in rows:
        map_code = world_map_country_code(row['game__country_id'] or '')
        if not map_code:
            continue
        country_map[map_code] = country_map.get(map_code, 0) + row['games']

    return {
        'by_country': by_country,
        'country_map': country_map,
    }


def games_played_for_country(country_code: str) -> dict:
    """All-time distinct games and players for one quiz country."""
    row = PlayerScore.objects.filter(
        game__isnull=False,
        game__country_id=country_code,
    ).aggregate(
        games=Count('game_id', distinct=True),
        players=Count('player_id', distinct=True),
    )
    return {
        'games': row['games'] or 0,
        'players': row['players'] or 0,
    }


def games_played_map_style() -> dict:
    """World map colours for jsVectorMap (Motmot browns; zero-data countries gray)."""
    return {
        'color_scale': [
            '#dcc19c',
            '#d4b88a',
            '#c5a470',
            '#b8923a',
            '#ae8027',
            '#8b6419',
        ],
        'region_initial_fill': '#e0e0e0',
        'region_stroke': '#ffffff',
        'region_stroke_width': 0.4,
    }


def games_played_by_type(
    start: date,
    end: date,
    *,
    granularity: Granularity = 'month',
) -> dict:
    """
    Distinct games per game type: range totals (most played first) and a
    per-period series for each type, aligned with ``games_played_rows``.
    """
    start, end = normalize_range(start, end, granularity=granularity)
    trunc = _TRUNC[granularity]('game__created')
    start_dt = timezone.make_aware(datetime.combine(start, datetime.min.time()))
    end_dt = timezone.make_aware(datetime.combine(end, datetime.max.time()))

    rows = list(
        PlayerScore.objects.filter(
            game__isnull=False,
            game__created__gte=start_dt,
            game__created__lte=end_dt,
        )
        .annotate(period=trunc)
        .values('period', 'game__game_type')
        .annotate(
            games=Count('game_id', distinct=True),
            players=Count('player_id', distinct=True),
        )
    )

    labels = dict(Game.GAME_TYPE_CHOICES)
    periods = [p.isoformat() for p in iter_periods(start, end, granularity)]
    counts: dict[str, dict[str, int]] = {}
    for row in rows:
        game_type = row['game__game_type'] or Game.GAME_TYPE_STANDARD
        period = _period_start(row['period'], granularity).isoformat()
        counts.setdefault(game_type, {})[period] = (
            counts.get(game_type, {}).get(period, 0) + row['games']
        )

    # Distinct games/players over the whole range (a per-period sum would
    # double count players who play in several periods).
    totals = {
        row['game__game_type'] or Game.GAME_TYPE_STANDARD: row
        for row in (
            PlayerScore.objects.filter(
                game__isnull=False,
                game__created__gte=start_dt,
                game__created__lte=end_dt,
            )
            .values('game__game_type')
            .annotate(
                games=Count('game_id', distinct=True),
                players=Count('player_id', distinct=True),
            )
        )
    }

    by_type = [
        {
            'game_type': game_type,
            'label': labels.get(game_type, game_type),
            'games': totals[game_type]['games'],
            'players': totals[game_type]['players'],
        }
        for game_type in totals
    ]
    by_type.sort(key=lambda r: (-r['games'], r['label']))

    type_series = [
        {
            'game_type': row['game_type'],
            'label': row['label'],
            'data': [counts.get(row['game_type'], {}).get(p, 0) for p in periods],
        }
        for row in by_type
    ]
    return {'by_type': by_type, 'type_series': type_series}


def games_played_payload(
    start: date | None = None,
    end: date | None = None,
    *,
    granularity: Granularity | None = None,
) -> dict:
    default_start, default_end = default_date_range()
    start = start or default_start
    end = end or default_end
    granularity = granularity or 'month'
    start, end = normalize_range(start, end, granularity=granularity)
    country_stats = games_played_by_country(start, end, granularity=granularity)
    type_stats = games_played_by_type(start, end, granularity=granularity)
    return {
        'start': start.isoformat(),
        'end': end.isoformat(),
        'granularity': granularity,
        'series': games_played_rows(start, end, granularity=granularity),
        'by_type': type_stats['by_type'],
        'type_series': type_stats['type_series'],
        'by_country': country_stats['by_country'],
        'country_map': country_stats['country_map'],
        'map_style': games_played_map_style(),
    }
