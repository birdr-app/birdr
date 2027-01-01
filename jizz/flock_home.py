"""What a flock's home page shows besides the challenge: who is in it and what happened lately."""

from datetime import timedelta

from django.utils.timezone import now

from jizz.models import Flock, FlockChallengeAttempt, SharedGameAttempt
from jizz.services.species_cover import absolute_media_url
from jizz.user_names import player_name_for_user

MAX_FACES = 8
MAX_ACTIVITY = 6
ACTIVITY_DAYS = 30


def _avatar_url(user, request) -> str | None:
    profile = getattr(user, 'profile', None)
    if not profile or not profile.avatar:
        return None
    return absolute_media_url(profile.avatar.url, request)


def flock_faces(flock: Flock, request) -> list[dict]:
    memberships = flock.memberships.select_related('user__profile').order_by('joined_at', 'id')[:MAX_FACES]
    return [
        {
            'user_id': m.user_id,
            'display_name': player_name_for_user(m.user),
            'avatar_url': _avatar_url(m.user, request),
        }
        for m in memberships
    ]


def flock_activity(flock: Flock) -> list[dict]:
    """Newest first: members joining, quizzes posted, and scores by current members."""
    since = now() - timedelta(days=ACTIVITY_DAYS)
    member_ids = list(flock.memberships.values_list('user_id', flat=True))
    events = []

    def add(kind, at, user, **extra):
        events.append({
            'type': kind,
            'at': at,
            'user_id': user.id,
            'name': player_name_for_user(user),
            'correct': None,
            'length': None,
            'game_token': None,
            **extra,
        })

    for m in flock.memberships.filter(joined_at__gte=since).select_related('user').order_by('-joined_at')[:MAX_ACTIVITY]:
        add('joined', m.joined_at, m.user)

    attempts = (
        FlockChallengeAttempt.objects.filter(
            challenge__flock=flock, is_ranked=True, completed_at__gte=since, user_id__in=member_ids,
        )
        .select_related('user', 'challenge')
        .order_by('-completed_at')[:MAX_ACTIVITY]
    )
    for a in attempts:
        add('challenge_score', a.completed_at, a.user, correct=a.correct_count, length=a.challenge.length)

    links = (
        flock.shared_games.filter(created__gte=since, added_by__isnull=False)
        .select_related('added_by', 'shared_game')
        .order_by('-created')[:MAX_ACTIVITY]
    )
    for link in links:
        add('game_added', link.created, link.added_by, game_token=link.shared_game.token)

    plays = (
        SharedGameAttempt.objects.filter(
            shared_game__flock_links__flock=flock,
            is_ranked=True,
            completed_at__gte=since,
            user_id__in=member_ids,
        )
        .select_related('user', 'shared_game__template_game')
        .order_by('-completed_at')[:MAX_ACTIVITY]
    )
    for a in plays:
        add(
            'game_score', a.completed_at, a.user,
            correct=a.correct_count,
            length=a.shared_game.template_game.length,
            game_token=a.shared_game.token,
        )

    events.sort(key=lambda e: e['at'], reverse=True)
    return [{**e, 'at': e['at'].isoformat()} for e in events[:MAX_ACTIVITY]]
