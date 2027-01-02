"""Birds you can expect in your home country this month, and which of them you already know.

The monthly ranking comes from ``RegionSpeciesMonth`` (GBIF's copy of eBird), filled per country with
``manage.py trip_prep_occurrence --country NL``. A country without rows simply has no card.
"""

from __future__ import annotations

from django.core.cache import caches
from django.utils import timezone

from jizz.game_question_selection import candidate_species_ids
from jizz.models import Answer, CountrySpecies, Game, RegionSpeciesMonth

MONTH_BIRDS = 40
PRACTICE_LENGTH = 20
CACHE_SECONDS = 60 * 60 * 24


def current_month() -> int:
    return timezone.localdate().month


def month_bird_ids(country_code: str, month: int | None = None) -> list[int]:
    """The country's most reported birds this month that have a photo to ask about, most reported first."""
    code = (country_code or '').upper()
    month = month or current_month()
    key = f'month-birds:v1:{code}:{month}'
    cache = caches['shared']
    ids = cache.get(key)
    if ids is not None:
        return ids
    ranked = list(
        RegionSpeciesMonth.objects.filter(region_code=code, month=month, species__retired_at__isnull=True)
        .order_by('-rel_freq', 'species_id')
        .values_list('species_id', flat=True)
    )
    ids = []
    if ranked:
        listed = set(
            CountrySpecies.objects.filter(country_id=code, species_id__in=ranked)
            .exclude(frequency__in=['vagrant', 'very_rare'])
            # "Eurasian/Green-winged Teal" is a record of either, not a bird to learn.
            .exclude(species__name__contains='/')
            .values_list('species_id', flat=True)
        )
        # The same pool a practice game can ask about: on the country list, with a photo.
        probe = Game(
            country_id=code, level='beginner', media='images', rarity=Game.RARIT_EXCEPTIONAL,
            include_escapes=False, game_type=Game.GAME_TYPE_MONTH_PRACTICE,
        )
        listed &= set(candidate_species_ids(probe))
        ids = [i for i in ranked if i in listed][:MONTH_BIRDS]
    cache.set(key, ids, CACHE_SECONDS)
    return ids


def known_ids(user, species_ids: list[int]) -> set[int]:
    """Of these birds, the ones the user has answered right at least once."""
    return set(
        Answer.objects.filter(
            player_score__player__user=user, correct=True, question__species_id__in=species_ids,
        ).values_list('question__species_id', flat=True)
    )


def practice_targets(user, species_ids: list[int]) -> list[int]:
    """What a practice asks about: the birds not known yet, or all of them when every one is."""
    known = known_ids(user, species_ids)
    return [i for i in species_ids if i not in known] or species_ids
