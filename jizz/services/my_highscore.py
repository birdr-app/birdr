"""Where you stand on the highscore list, for the settings you usually play."""

from collections import Counter

from jizz.models import PlayerScore

# (level, rarity) of each play level; the highscore screens can only filter on these.
PLAY_LEVELS = {
    ('beginner', 'familiar'): 'beginner',
    ('beginner', 'regular'): 'novice',
    ('advanced', 'regular'): 'advanced',
    ('advanced', 'exceptional'): 'pro',
    ('expert', 'exceptional'): 'expert',
}
# Habits change, so only your latest games count.
RECENT_GAMES = 50


def my_highscore(country_code, **owner):
    """owner: player__user=user or player__token=token.

    None when you have no highscore game in this country yet.
    """
    mine = PlayerScore.hiscore_eligible().filter(
        game__country_id=country_code, score__gt=0, **owner,
    )
    recent = [
        row
        for row in mine.order_by('-id').values_list(
            'game__level', 'game__rarity', 'game__length', 'game__media',
        )[:RECENT_GAMES]
        if row[:2] in PLAY_LEVELS
    ]
    if not recent:
        return None
    # Ties go to the settings played most recently.
    level, rarity, length, media = Counter(recent).most_common(1)[0][0]
    best = (
        mine.filter(
            game__level=level, game__rarity=rarity, game__length=length, game__media=media,
        )
        .select_related('game')
        .order_by('-score', 'id')
        .first()
    )
    return {
        'play_level': PLAY_LEVELS[(level, rarity)],
        'length': length,
        'media': media,
        'score': best.score,
        'rank': best.hiscore_rank,
    }
