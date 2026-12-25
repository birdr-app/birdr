"""Pick the recordings a course bird uses, from what xeno-canto says about each (``MediaSound``).

``rank`` and ``choose`` are plain functions on dicts so they can be tested without a database;
``candidates_for_species`` reads them from the database.
"""

from __future__ import annotations

from typing import Iterable

PICKS_PER_BIRD = 3
LONG_SECONDS = 60
VERY_LONG_SECONDS = 120

_EUROPE = (
    'Spain', 'Portugal', 'Italy', 'Switzerland', 'Austria', 'Poland', 'Czech Republic', 'Czechia', 'Slovakia',
    'Hungary', 'Lithuania', 'Latvia', 'Estonia', 'Iceland', 'Luxembourg', 'Slovenia', 'Croatia', 'Romania',
    'Bulgaria', 'Greece', 'Belarus', 'Ukraine', 'Russia', 'Serbia', 'Bosnia and Herzegovina', 'Montenegro',
    'North Macedonia', 'Albania', 'Moldova', 'Malta', 'Andorra', 'Faroe Islands', 'Gibraltar', 'Turkey',
)
# xeno-canto country names, nearest first, per course. Anything not listed ranks after Europe, then the world.
COUNTRY_ORDER = {
    'nl-beginners': ('Netherlands', 'Belgium', 'Germany', 'France', 'Denmark', 'United Kingdom', 'Luxembourg'),
    'uk-beginners': ('United Kingdom', 'Ireland', 'France', 'Netherlands', 'Belgium', 'Germany', 'Denmark'),
    'lt-beginners': ('Lithuania', 'Latvia', 'Poland', 'Estonia', 'Belarus', 'Germany', 'Sweden', 'Finland'),
    'nw-europe-advanced': ('United Kingdom', 'Ireland', 'Netherlands', 'Belgium', 'Germany', 'France',
                           'Denmark', 'Norway', 'Sweden', 'Finland'),
}

# The vocabulary of ``media.xeno_canto_details.KINDS``.
_SONG = {'song', 'duet'}
_CALL = {'call', 'flight call', 'nocturnal flight call'}
_FLIGHT = {'flight call', 'nocturnal flight call'}
# A recording with any of these is out (begging calls, imitations and quiet subsong teach the wrong thing).
_EXCLUDED = {'begging call', 'mimicry', 'subsong'}
# Tags that say nothing about the voice: ignored when there is a real kind next to them.
_NEUTRAL = {'other', 'non-vocal', 'drumming'}


def country_rank(country: str, order: Iterable[str]) -> int:
    order = list(order)
    if country in order:
        return order.index(country)
    if country in _EUROPE:
        return len(order)
    return len(order) + 1


def _kind_rank(kinds: list[str], want: str) -> int | None:
    """0 is best; None when the recording does not fit ``want`` at all."""
    kinds = [k for k in kinds if k and k not in _NEUTRAL]
    if not kinds or any(k in _EXCLUDED for k in kinds):
        return None
    has_song = any(k in _SONG for k in kinds)
    has_call = any(k in _CALL or k.endswith(' call') for k in kinds)
    pure = len(kinds) == 1
    if want == 'song':
        if not has_song:
            return None
        return 0 if all(k in _SONG for k in kinds) else 2
    if want == 'flight':
        if not any(k in _FLIGHT for k in kinds):
            return None
        return 0 if (pure and 'flight call' in kinds) else (1 if all(k in _CALL for k in kinds) else 3)
    if want == 'passage':
        # Calls of migrants heard overhead: flight calls first, then the plain calls.
        rank = _kind_rank(kinds, 'flight')
        if rank is not None:
            return rank
        rank = _kind_rank(kinds, 'call')
        return None if rank is None else 5 + rank
    if want == 'call':
        if not has_call or has_song:
            # "song, call" recordings are mixed: usable for a call bird only when nothing purer exists
            return 4 if has_call else None
        if kinds == ['call']:
            return 0
        if all(k in _CALL for k in kinds):
            return 1
        return 2 if 'alarm call' not in kinds else 3
    raise ValueError(want)


def rank(candidate: dict, want: str, countries: Iterable[str]):
    """Sort key for one candidate (lower is better), or None if it cannot be used for ``want``."""
    kind = _kind_rank(candidate['kinds'], want)
    if kind is None:
        return None
    seconds = candidate.get('seconds')
    length_penalty = 0 if seconds is None or seconds <= LONG_SECONDS else (1 if seconds <= VERY_LONG_SECONDS else 2)
    quality = 'ABCDE'.find(candidate.get('quality') or '') if candidate.get('quality') else 5
    return (
        kind,
        quality,
        1 if candidate.get('background', 0) else 0,
        1 if candidate.get('playback') == 'yes' else 0,
        country_rank(candidate.get('country') or '', countries),
        length_penalty,
        candidate.get('background', 0),
        seconds if seconds is not None else 999.0,
        candidate['media_id'],
    )


def _best(candidates: list[dict], want: str, countries, taken_recordists: set[str], taken_ids: set[int]):
    ranked = []
    for candidate in candidates:
        if candidate['media_id'] in taken_ids:
            continue
        key = rank(candidate, want, countries)
        if key is not None:
            ranked.append((key, candidate))
    ranked.sort(key=lambda pair: pair[0])
    if not ranked:
        return None
    best = ranked[0][1]
    for _key, candidate in ranked:
        if (candidate.get('recordist') or '') not in taken_recordists:
            # A new voice is nice, but not at the price of a noisier recording: keep the recordist who has
            # a clean one (no other birds audible) when the newcomer's recording has other birds behind it.
            if not best.get('background') and candidate.get('background'):
                return best
            return candidate
    return best  # only one recordist has anything: reuse them


def choose(candidates: list[dict], want: str, countries: Iterable[str], n: int = PICKS_PER_BIRD) -> list[dict]:
    """Up to ``n`` recordings for a bird: the best by kind, quality, background species, country and length,
    from different recordists where possible. ``both`` takes the best song, the best call, then the best of either."""
    countries = list(countries)
    chosen: list[dict] = []
    recordists: set[str] = set()
    ids: set[int] = set()

    def take(for_want):
        candidate = _best(candidates, for_want, countries, recordists, ids)
        if candidate is None:
            return False
        chosen.append({**candidate, 'picked_as': for_want})
        recordists.add(candidate.get('recordist') or '')
        ids.add(candidate['media_id'])
        return True

    if want == 'none':
        return []
    if want == 'both':
        take('song')
        take('call')
        while len(chosen) < n and (take('song') or take('call')):
            pass
    else:
        while len(chosen) < n and take(want):
            pass
    return chosen


def other_background(background, own_latin: str, fallback_count: int = 0) -> int:
    """Other bird species heard behind a recording: xeno-canto lists the bird itself too when a second
    one is singing, and that is no problem for a learner."""
    if not isinstance(background, list):
        return fallback_count
    return len([name for name in background if name and name != own_latin])


def candidates_for_species(species_id: int) -> list[dict]:
    """Usable xeno-canto recordings of a species with their details (visible, not a duplicate, not held)."""
    from jizz.models import Species
    from media.models import Media

    own = Species.objects.filter(id=species_id).values_list('name_latin', flat=True).first() or ''
    rows = (
        Media.objects.filter(
            species_id=species_id, type='audio', source='xeno_canto', hide=False,
            duplicate_of__isnull=True, held_for_change__isnull=True, sound__isnull=False,
        )
        .select_related('sound')
        .order_by('id')
    )
    return [
        {
            'media_id': m.id,
            'xc_id': m.sound.xc_id,
            'kinds': m.sound.sound_kinds,
            'quality': m.sound.quality,
            'seconds': m.sound.length_s,
            'background': other_background(m.sound.background, own, m.sound.background_count),
            'playback': m.sound.playback_used,
            'country': m.sound.country,
            'recordist': m.sound.recordist,
        }
        for m in rows
    ]


def chosen_entry(candidate: dict) -> dict:
    """The ``sound.chosen`` entry of a lesson file for a picked recording."""
    kinds = candidate['kinds']
    kind = candidate.get('picked_as')
    if kind in ('flight',) or kind is None:
        kind = kinds[0] if kinds else ''
    if kind == 'call' and 'flight call' in kinds and 'call' not in kinds:
        kind = 'flight call'
    return {
        'media_id': candidate['media_id'],
        'xeno_canto': f"XC{candidate['xc_id']}",
        'type': kind,
        'country': candidate.get('country', ''),
        'quality': candidate.get('quality', ''),
        'seconds': candidate.get('seconds'),
        'background_species': candidate.get('background', 0),
        'recordist': candidate.get('recordist', ''),
    }
