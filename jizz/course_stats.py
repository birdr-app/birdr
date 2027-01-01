"""Who plays the courses, and how far they get: aggregates of the signed-in players' progress.

Only players who are signed in are counted (a guest's progress stays in their browser or app until
they sign in). Nothing here names a player: it is all counts. A lesson result is the player's best
attempt, dated when that best attempt happened, so a lesson that was repeated for a better score
shows up on the later date.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta

from django.db.models import Count, Max, Sum
from django.utils import timezone

from jizz.games_played_stats import Granularity, _TRUNC, _period_start, iter_periods, normalize_range
from jizz.models import CourseBirdResult, CourseLessonResult, Species

# A bird needs this many answers before its error rate says anything.
MIN_ANSWERS_HARDEST = 10
HARDEST_BIRDS = 10
# An unfinished player who has done nothing in a course for this long counts as stopped.
STOPPED_AFTER_DAYS = 14


def _course_rows() -> list[dict]:
    from jizz.marketing.course import course_overview

    return course_overview()


def _percent(part: float, whole: float) -> float | None:
    return round(100 * part / whole, 1) if whole else None


def _where_unfinished(lessons, birds, course_lessons: int, since: datetime) -> tuple[dict, dict]:
    """Unfinished players by the furthest lesson they completed: (stopped, still going).

    Still going means any lesson or practice activity since ``since``.
    """
    practised = dict(birds.values('user_id').annotate(last=Max('last_seen')).values_list('user_id', 'last'))
    stopped: dict[int, int] = {}
    going: dict[int, int] = {}
    for row in lessons.values('user_id').annotate(done=Count('id'), furthest=Max('week'), last=Max('updated_at')):
        if row['done'] >= course_lessons:
            continue
        last = max(row['last'], practised.get(row['user_id'], row['last']))
        bucket = going if last >= since else stopped
        bucket[row['furthest']] = bucket.get(row['furthest'], 0) + 1
    return stopped, going


def course_stats_payload(start: date, end: date, *, granularity: Granularity = 'month') -> dict:
    start, end = normalize_range(start, end, granularity=granularity)
    start_dt = timezone.make_aware(datetime.combine(start, datetime.min.time()))
    end_dt = timezone.make_aware(datetime.combine(end, datetime.max.time()))
    now = timezone.now()
    week_ago, month_ago = now - timedelta(days=7), now - timedelta(days=30)
    stopped_since = now - timedelta(days=STOPPED_AFTER_DAYS)
    trunc = _TRUNC[granularity]('completed_at')

    periods = [p.isoformat() for p in iter_periods(start, end, granularity)]
    courses = []
    series = []
    for row in _course_rows():
        slug = row['course']
        lessons = CourseLessonResult.objects.filter(course=slug)
        birds = CourseBirdResult.objects.filter(course=slug)

        players = set(lessons.values_list('user_id', flat=True)) | set(birds.values_list('user_id', flat=True))
        active = lambda since: len(  # noqa: E731
            set(lessons.filter(updated_at__gte=since).values_list('user_id', flat=True))
            | set(birds.filter(last_seen__gte=since).values_list('user_id', flat=True))
        )
        per_player = list(lessons.values('user_id').annotate(done=Count('id')).values_list('done', flat=True))
        finished = sum(1 for done in per_player if done >= row['lessons'])

        stopped, going = _where_unfinished(lessons, birds, row['lessons'], stopped_since)

        funnel = []
        for week_row in lessons.values('week').annotate(
            players=Count('user_id', distinct=True), score=Sum('score'), total=Sum('total'),
        ).order_by('week'):
            funnel.append({
                'week': week_row['week'],
                'players': week_row['players'],
                'average_score': _percent(week_row['score'] or 0, week_row['total'] or 0),
                'stopped_here': stopped.get(week_row['week'], 0),
                'going_here': going.get(week_row['week'], 0),
            })
        first = funnel[0]['players'] if funnel else 0
        for item in funnel:
            item['share'] = _percent(item['players'], first)

        practice = birds.aggregate(right=Sum('right'), wrong=Sum('wrong'), tracked=Count('id'))
        practice_players = birds.values('user_id').distinct().count()
        right, wrong = practice['right'] or 0, practice['wrong'] or 0
        hardest = []
        if right + wrong:
            names = {s.id: s for s in Species.objects.filter(
                id__in=birds.values('species_id').distinct())}
            for bird in (
                birds.values('species_id')
                .annotate(right=Sum('right'), wrong=Sum('wrong'), players=Count('user_id', distinct=True))
            ):
                answers = bird['right'] + bird['wrong']
                if answers >= MIN_ANSWERS_HARDEST:
                    hardest.append({
                        'species_id': bird['species_id'],
                        'name': names[bird['species_id']].name,
                        'answers': answers,
                        'wrong_percent': _percent(bird['wrong'], answers),
                        'players': bird['players'],
                    })
            hardest.sort(key=lambda b: (-b['wrong_percent'], -b['answers']))
            hardest = hardest[:HARDEST_BIRDS]

        in_range = lessons.filter(completed_at__gte=start_dt, completed_at__lte=end_dt)
        by_period: dict[str, int] = {}
        for period_row in in_range.annotate(period=trunc).values('period').annotate(n=Count('id')):
            key = _period_start(period_row['period'], granularity).isoformat()
            by_period[key] = by_period.get(key, 0) + period_row['n']
        series.append({'course': slug, 'label': row['title'], 'data': [by_period.get(p, 0) for p in periods]})

        courses.append({
            **row,
            'players': len(players),
            'players_in_range': in_range.values('user_id').distinct().count(),
            'active_7d': active(week_ago),
            'active_30d': active(month_ago),
            'lessons_completed': lessons.count(),
            'lessons_in_range': in_range.count(),
            'average_lessons': round(sum(per_player) / len(per_player), 1) if per_player else 0,
            'finished': finished,
            'stopped': sum(stopped.values()),
            'still_going': sum(going.values()),
            'average_score': _percent(
                lessons.aggregate(s=Sum('score'))['s'] or 0, lessons.aggregate(t=Sum('total'))['t'] or 0,
            ),
            'funnel': funnel,
            'srs': {
                'players': practice_players,
                'birds_tracked': practice['tracked'] or 0,
                'answers': right + wrong,
                'right_percent': _percent(right, right + wrong),
                'hardest': hardest,
            },
        })

    return {
        'start': start.isoformat(),
        'end': end.isoformat(),
        'granularity': granularity,
        'stopped_after_days': STOPPED_AFTER_DAYS,
        'labels': periods,
        'courses': courses,
        'series': series,
        'total_players': len(
            set(CourseLessonResult.objects.values_list('user_id', flat=True))
            | set(CourseBirdResult.objects.values_list('user_id', flat=True))
        ),
    }
