"""What the apps get from a trip's JSON files, and the player's progress.

``trip_payload`` holds everything the screens show (texts in one language, photos as display URLs).
``known_species`` is the player's side: species answered right in any game, in any country.
``record_answers`` stores a unit quiz as a ``trip_prep`` game, so it counts everywhere else too.
"""

from __future__ import annotations

import unicodedata
from functools import lru_cache

from django.core.cache import caches

from jizz.courses.content import text
from jizz.trips.content import (
    DATA_DIR,
    TRIPS,
    country_dir,
    db_country,
    load_scope,
    lookalike_path,
    is_region,
    parent_trip,
    trip_countries,
    read_json,
    region_ids,
)
from jizz.trips.sites import load_sites

QUIZ_PHOTOS = 8
# The overview hardly changes: a deploy rebuilds it (``warm_trip_overview``), else once a day.
OVERVIEW_CACHE_SECONDS = 24 * 60 * 60


class TripNotFound(Exception):
    pass


def trip_language(country: str, wanted: str | None) -> str:
    languages = TRIPS[country]['languages']
    wanted = (wanted or '').lower()[:2]
    return wanted if wanted in languages else languages[0]


def photo_picks(trip: str) -> dict[int, dict]:
    """Photos chosen by admins on /trip-photos, keyed by species id."""
    from jizz.models import TripPhotoPick

    return {
        p.species_id: {'card': p.card, 'quiz': p.quiz, 'reject': p.reject, 'done': p.done}
        for p in TripPhotoPick.objects.filter(trip=trip)
    }


def _files(country: str) -> dict:
    """The trip's files, with the photos admins chose in place of the ones in media.json."""
    files = _static_files(country)
    picks = photo_picks(country)
    if not picks:
        return files

    def overlay(media: dict) -> dict:
        out = {}
        for code, entry in media.items():
            pick = picks.get(entry.get('species_id'))
            out[code] = {**entry, 'card': list(pick['card']), 'quiz': list(pick['quiz'])} if pick and pick['card'] else entry
        return out

    return {**files, 'media': overlay(files['media']), 'home_media': overlay(files['home_media'])}


def clear_cache(trip: str) -> None:
    """Forget the cached trip payloads (the trip and its country), e.g. after photos were changed."""
    from django.core.cache import cache

    trips = {trip, parent_trip(trip) or trip}
    cache.delete_many([f'trip:{t}:{lang}' for t in trips if t in TRIPS for lang in TRIPS[t]['languages']])


@lru_cache(maxsize=None)
def _static_files(country: str) -> dict:
    folder = country_dir(country)
    units = read_json(folder / 'units.json')
    if not units:
        raise TripNotFound(country)
    codes = [c for g in units['groups'] for c in g['species']]
    media = read_json(folder / 'media.json', {}) or {}
    scope = load_scope(country)
    return {
        'units': units,
        'texts': read_json(folder / 'texts.json', {}) or {},
        'media': media.get('species', {}),
        # Photos of lookalike home birds that aren't in the trip itself.
        'home_media': media.get('home', {}),
        'scope': scope,
        'lookalikes': [
            {**pair, **(read_json(lookalike_path(pair['here'], pair['home']), {}) or {})} for pair in scope['lookalikes']
        ],
        'groups': {g['slug']: read_json(DATA_DIR / 'groups' / f'{g["slug"]}.json', {}) or {} for g in units['groups']},
        'species': {c: read_json(DATA_DIR / 'species' / f'{c}.json', {}) or {} for c in codes},
    }


def _media_rows(ids) -> dict[int, dict]:
    from media.display_urls import media_object_display_url
    from media.models import Media

    rows = {}
    for media in Media.objects.filter(id__in=ids, hide=False):
        rows[media.id] = {
            'id': media.id,
            'url': media_object_display_url(media),
            'contributor': media.contributor,
            'license': media.copyright_standardized,
            'source': media.source,
        }
    return rows


def country_rows(country: str, lang: str) -> list[dict]:
    """The countries of a multi-country trip (Iberia: Spain and Portugal), named in the reader's
    language, so the overview can show one row per country. Empty for a single-country trip."""
    codes = trip_countries(country)
    if len(codes) < 2:
        return []
    from jizz.marketing.local_names import country_display_name
    from jizz.models import Country

    known = {c.code: c for c in Country.objects.filter(code__in=codes)}
    return [{'code': code, 'name': country_display_name(known.get(code) or {'code': code, 'name': code}, lang)} for code in codes]


def trip_summary(country: str, lang: str) -> dict:
    # Photo picks don't change any of this, so skip the query that overlays them.
    files = _static_files(country)
    units = files['units']
    endemics = [c for g in units['groups'] for c in g.get('endemics', [])]
    meta = TRIPS[country]
    return {
        'country': country,
        'name': text(meta['name'], lang),
        'species_count': sum(len(g['species']) for g in units['groups']),
        'endemic_count': len(endemics),
        'lookalike_count': len(files['lookalikes']),
        'group_count': len(units['groups']),
        'languages': list(meta['languages']),
        'countries': country_rows(country, lang),
        # A region pack names its country trip; the country trip lists its packs in trip_payload.
        'parent': parent_trip(country),
        'parent_name': text(TRIPS[parent_trip(country)]['name'], lang) if parent_trip(country) in TRIPS else None,
    }


def overview_counts(country: str) -> dict:
    """The numbers on a trip's card in the overview: birds in the trip, birds in its region packs,
    other regular birds an Advanced game asks about (the bonus rounds, minus what a pack covers)
    and the birds on record."""
    from jizz.models import CountrySpecies

    known = set(trip_species_ids(country))
    region_species = 0
    for region in region_ids(country):
        try:
            files = _static_files(region)
        except TripNotFound:
            continue
        region_species += sum(len(g['species']) for g in files['units']['groups'])
        known |= trip_species_ids(region)
    return {
        'region_species_count': region_species,
        'extra_count': len(_advanced_gap(country, known)),
        'recorded_count': CountrySpecies.objects.filter(country_id__in=trip_countries(country))
        .values('species_id')
        .distinct()
        .count(),
    }


def overview_language(wanted: str | None) -> str:
    """The language the overview is built in: one the trips have texts in, else English."""
    wanted = (wanted or '').lower()[:2]
    return wanted if wanted in overview_languages() else 'en'


def overview_languages() -> list[str]:
    return sorted({lang for trip in TRIPS.values() for lang in trip['languages']})


def build_overview(lang: str) -> list[dict]:
    """The list behind /api/trips/. Takes seconds to build, see ``cached_overview``."""
    trips = [
        {**trip_summary(code, trip_language(code, lang)), **overview_counts(code)}
        for code in TRIPS
        # A pack is listed under its country; a draft trip has no content yet.
        if not is_region(code) and not TRIPS[code].get('draft')
    ]
    # By name in the reader's language; accents and case don't count (Australië sits with the A's).
    trips.sort(key=lambda t: unicodedata.normalize('NFKD', t['name']).encode('ascii', 'ignore').decode().lower())
    return trips


def cached_overview(lang: str, refresh: bool = False) -> list[dict]:
    """``build_overview`` from the cache all web processes share; ``refresh`` rebuilds it."""
    cache = caches['shared']
    key = f'trip-overview:{lang}'
    trips = None if refresh else cache.get(key)
    if trips is None:
        trips = build_overview(lang)
        cache.set(key, trips, OVERVIEW_CACHE_SECONDS)
    return trips


def region_summaries(country: str, lang: str) -> list[dict]:
    """The region packs of a country: name, size and a short intro, for the trip home."""
    out = []
    for region in region_ids(country):
        try:
            files = _files(region)
        except TripNotFound:
            continue
        out.append({
            **trip_summary(region, lang),
            'intro': text(files['texts'].get('intro'), lang),
            'image': _region_image(files),
            # eBird codes of the pack's birds: the country's bonus units drop the ones a region covers.
            'codes': [c for g in files['units']['groups'] for c in g['species']],
        })
    return out


def _region_image(files: dict) -> str | None:
    """A photo for the region's row: the first card photo of the first unit's first bird."""
    for unit in files['units']['units']:
        for code in unit['species']:
            card = files['media'].get(code, {}).get('card') or []
            if card:
                row = _media_rows(card[:1]).get(card[0])
                if row:
                    return row['url']
    return None


def trip_payload(country: str, lang: str) -> dict:
    files = _files(country)
    units, texts = files['units'], files['texts']
    codes = [c for g in units['groups'] for c in g['species']]
    endemic_codes = {c for g in units['groups'] for c in g.get('endemics', [])}

    all_media = {**files['home_media'], **files['media']}
    picks = {}
    for code in list(codes) + list(files['home_media']):
        entry = all_media.get(code, {})
        picks[code] = (entry.get('card', []), entry.get('quiz', [])[:QUIZ_PHOTOS])
    rows = _media_rows({m for card, quiz in picks.values() for m in card + quiz})
    group_of = {c: g['slug'] for g in units['groups'] for c in g['species']}
    sites = load_sites(country)

    species = {}
    for code in codes:
        shared = files['species'][code]
        card, quiz = picks[code]
        species[code] = {
            'code': code,
            'species_id': files['media'].get(code, {}).get('species_id'),
            'name': text(shared.get('name'), lang),
            'latin': shared.get('latin', ''),
            'group': group_of[code],
            'endemic': code in endemic_codes,
            'look_for': [text(line, lang) for line in shared.get('look_for', [])],
            'here': text(texts.get('species', {}).get(code, {}).get('here'), lang),
            'images': [rows[m] for m in card if m in rows],
            'quiz_images': [rows[m] for m in quiz if m in rows],
            'sites': sites.get(code, []),
        }

    groups = []
    for group in units['groups']:
        shared = files['groups'][group['slug']]
        groups.append({
            'slug': group['slug'],
            'name': text(group['name'], lang),
            'about': text(shared.get('about'), lang),
            'here': text(texts.get('groups', {}).get(group['slug'], {}).get('here'), lang),
            'false_friends': [
                {'if_known': f['if_known'], 'text': text(f['text'], lang)} for f in shared.get('false_friends', [])
            ],
            'species': group['species'],
            'endemics': group.get('endemics', []),
        })

    unit_texts = texts.get('units', {})
    lookalikes, home_species = _lookalikes(files, lang, picks, rows)
    endemic_texts = texts.get('endemics', {})
    first_day = texts.get('first_day', {})
    return {
        **trip_summary(country, lang),
        'lang': lang,
        'intro': text(texts.get('intro'), lang),
        'groups': groups,
        'units': [
            {
                'slug': u['slug'],
                'title': text(unit_texts.get(u['slug'], {}).get('title') or u['title'], lang),
                'intro': text(unit_texts.get(u['slug'], {}).get('intro'), lang),
                'groups': u['groups'],
                'species': u['species'],
            }
            for u in units['units']
        ],
        'first_day': {
            'slug': 'first-day',
            'title': text(first_day.get('title'), lang),
            'intro': text(first_day.get('intro'), lang),
            'groups': [],
            'species': units['first_day'],
        },
        'endemics': {
            'why_here': text(endemic_texts.get('why_here'), lang),
            'where': [
                {'title': text(w.get('title'), lang), 'text': text(w.get('text'), lang)}
                for w in endemic_texts.get('where', [])
            ],
            'families': [
                {'title': text(f.get('title'), lang), 'text': text(f.get('text'), lang)}
                for f in endemic_texts.get('families', [])
            ],
            'units': [
                {
                    'slug': u['slug'],
                    'title': text(endemic_texts.get('units', {}).get(u['slug'], {}).get('title'), lang),
                    'intro': '',
                    'groups': [],
                    'species': u['species'],
                }
                for u in units['endemic_units']
            ],
        },
        'species': species,
        'lookalikes': lookalikes,
        'home_species': home_species,
        'regions': region_summaries(country, lang),
        'plus': plus_payload(country, lang),
        'counts': counts_payload(country, len(codes)),
    }


PLUS_UNIT_SIZE = 6


def counts_payload(country: str, trip_count: int) -> dict:
    """The numbers behind the country story: birds on record, birds in the prep, bonus birds.
    A region pack tells no story of its own."""
    from jizz.models import CountrySpecies

    if country != db_country(country):
        return {}
    recorded = CountrySpecies.objects.filter(country_id__in=trip_countries(country)).values('species_id').distinct().count()
    return {'recorded': recorded, 'trip': trip_count, 'plus': len(_advanced_gap(country, trip_species_ids(country)))}
PLUS_CARD_PHOTOS = 3


def _advanced_gap(country: str, known_ids: set[int]) -> list[int]:
    """Species ids an Advanced game for the country can ask about that the trip doesn't teach,
    in a stable order (by bird group, then id). A region pack has none."""
    from jizz.game_question_selection import _query_option_species_ids
    from jizz.models import Country, Game, Species

    if country != db_country(country) or len(trip_countries(country)) > 1 or not Country.objects.filter(code=country).exists():
        return []
    game = Game(country=Country.objects.get(code=country), level='advanced', rarity=Game.RARIT_REGULAR,
                media='images', game_type=Game.GAME_TYPE_STANDARD)
    missing = set(_query_option_species_ids(game)) - known_ids
    rows = Species.objects.filter(id__in=missing).values_list('id', 'species_group__slug')
    return [sid for sid, _ in sorted(rows, key=lambda r: (r[1] or '~', r[0]))]


def trip_species_ids(country: str) -> set[int]:
    files = _static_files(country)
    return {entry.get('species_id') for entry in files['media'].values() if entry.get('species_id')}


def plus_payload(country: str, lang: str) -> dict:
    """The "Plus" units: birds an Advanced game can ask about that the trip itself doesn't teach.
    Built from the database (names, photos); no hand-written texts, so cards have no look-for lines."""
    from django.db.models import Exists, OuterRef, Q

    from jizz.models import Species
    from media.models import Media, MediaReview

    ids = _advanced_gap(country, trip_species_ids(country))
    if not ids:
        return {'units': [], 'species': {}}
    species = {s.id: s for s in Species.objects.filter(id__in=ids).select_related('species_group')}
    approved = Exists(MediaReview.objects.filter(media_id=OuterRef('id'), review_type=MediaReview.APPROVED))
    rejected = Exists(MediaReview.objects.filter(media_id=OuterRef('id'), review_type__in=MediaReview.REJECTING_TYPES))
    photos: dict[int, list[int]] = {}
    for media in (
        Media.objects.filter(species_id__in=ids, type='image', hide=False)
        .annotate(ok=approved, bad=rejected)
        .filter(Q(ok=True) | Q(bad=False))
        .order_by('-ok', 'id')
        .values('id', 'species_id')
    ):
        photos.setdefault(media['species_id'], []).append(media['id'])
    ids = [i for i in ids if photos.get(i)]
    rows = _media_rows({m for i in ids for m in photos[i][:QUIZ_PHOTOS]})

    def group_name(sp):
        g = sp.species_group
        return (g.name_nl if lang == 'nl' else g.name_en) if g else ''

    out_species = {}
    for i in ids:
        sp = species[i]
        shots = [rows[m] for m in photos[i][:QUIZ_PHOTOS] if m in rows]
        out_species[sp.code] = {
            'code': sp.code,
            'species_id': sp.id,
            'name': (sp.name_nl if lang == 'nl' and sp.name_nl else sp.name),
            'latin': sp.name_latin,
            'group': '',
            'endemic': False,
            'look_for': [],
            'here': '',
            'images': shots[:PLUS_CARD_PHOTOS],
            'quiz_images': shots,
            'sites': [],
        }

    # Chunks of up to six birds of one group; small leftovers are pooled into mixed units.
    chunks: list[tuple[str, list[int]]] = []
    by_group: dict[str, list[int]] = {}
    for i in ids:
        by_group.setdefault(group_name(species[i]), []).append(i)
    leftovers: list[int] = []
    for name, members in by_group.items():
        for start in range(0, len(members), PLUS_UNIT_SIZE):
            part = members[start:start + PLUS_UNIT_SIZE]
            if len(part) >= 3 and name:
                chunks.append((name, part))
            else:
                leftovers += part
    more = 'Meer vogels' if lang == 'nl' else 'More birds'
    for start in range(0, len(leftovers), PLUS_UNIT_SIZE):
        chunks.append((more, leftovers[start:start + PLUS_UNIT_SIZE]))
    totals = {t: sum(1 for x, _ in chunks if x == t) for t, _ in chunks}
    seen: dict[str, int] = {}
    titled = []
    for title, part in chunks:
        seen[title] = seen.get(title, 0) + 1
        titled.append((f'{title} {seen[title]}' if totals[title] > 1 else title, part))
    units = [
        {'slug': f'plus-{n}', 'title': title, 'intro': '', 'groups': [], 'species': [species[i].code for i in part]}
        for n, (title, part) in enumerate(titled, 1)
    ]
    return {'units': units, 'species': out_species}


def _lookalikes(files: dict, lang: str, picks: dict, rows: dict) -> tuple[list, dict]:
    """The lookalike pairs, and the home birds that aren't in the trip (name and photos)."""
    from jizz.models import Species

    pairs = [
        {'here': p['here'], 'home': p['home'], 'tell': [text(line, lang) for line in p.get('tell', [])]}
        for p in files['lookalikes']
    ]
    home = {}
    for sp in Species.objects.filter(code__in=list(files['home_media'])):
        card, quiz = picks[sp.code]
        home[sp.code] = {
            'code': sp.code,
            'species_id': sp.id,
            'name': (sp.name_nl or sp.name) if lang == 'nl' else sp.name,
            'latin': sp.name_latin,
            'images': [rows[m] for m in card if m in rows],
            'quiz_images': [rows[m] for m in quiz if m in rows],
        }
    return pairs, home


# ---------------------------------------------------------------- the player's side


def players_for_request(request):
    """The players whose answers count: every player of a logged-in user, or the token's player."""
    from jizz.models import Player

    if request.user and request.user.is_authenticated:
        return list(Player.objects.filter(user=request.user))
    token = request.auth if isinstance(request.auth, str) else None
    if not token:
        return []
    return list(Player.objects.filter(token=token))


def known_species_ids(players) -> set[int]:
    """Species these players answered right at least once, in any game and any country."""
    from jizz.models import Answer

    if not players:
        return set()
    return set(
        Answer.objects.filter(player_score__player__in=players, correct=True)
        .values_list('question__species_id', flat=True)
        .distinct()
    )


def trip_progress(country: str, players) -> dict:
    files = _files(country)
    all_media = {**files['home_media'], **files['media']}
    id_to_code = {entry.get('species_id'): code for code, entry in all_media.items() if entry.get('species_id')}
    known = known_species_ids(players) & set(id_to_code)
    return {'country': country, 'known': sorted(id_to_code[i] for i in known), 'known_group_slugs': known_group_slugs(players)}


def known_group_slugs(players) -> list[str]:
    """Bird groups the players know a species of (any country): drives the false-friend notes."""
    from jizz.models import Species

    ids = known_species_ids(players)
    if not ids:
        return []
    return sorted(
        set(Species.objects.filter(id__in=ids, species_group__isnull=False).values_list('species_group__slug', flat=True))
    )


def record_answers(country: str, player, answers: list[dict]) -> int:
    """Store a finished unit quiz as a ``trip_prep`` game. ``answers`` holds species ids:
    ``{"species_id", "answer_id", "media_id"}``. Scores stay 0, so trip quizzes never reach a
    leaderboard. Returns the game id."""
    from django.db import transaction

    from jizz.models import Answer, Country, Game, PlayerScore, Question, Species

    files = _files(country)
    allowed = {entry.get('species_id') for entry in [*files['media'].values(), *files['home_media'].values()]}
    allowed |= set(_advanced_gap(country, trip_species_ids(country)))
    rows = [a for a in answers if a.get('species_id') in allowed and a.get('answer_id')]
    if not rows:
        return 0
    species = {s.id: s for s in Species.objects.filter(id__in={a['species_id'] for a in rows} | {a['answer_id'] for a in rows})}
    rows = [a for a in rows if a['species_id'] in species and a['answer_id'] in species]
    from media.models import Media

    media_ids = set(Media.objects.filter(id__in={a.get('media_id') for a in rows if a.get('media_id')}).values_list('id', flat=True))

    with transaction.atomic():
        game = Game.objects.create(
            country=Country.objects.filter(code=db_country(country)).first(),
            language=player.language or 'en',
            level='beginner',
            length=len(rows),
            game_type=Game.GAME_TYPE_TRIP_PREP,
            host=player,
        )
        score = PlayerScore.objects.create(player=player, game=game)
        for number, row in enumerate(rows, start=1):
            question = Question.objects.create(
                game=game,
                species=species[row['species_id']],
                number=number,
                sequence=number,
                done=True,
                media_id=row.get('media_id') if row.get('media_id') in media_ids else None,
            )
            Answer.objects.create(question=question, player_score=score, answer=species[row['answer_id']])
        Answer.objects.filter(player_score=score).update(score=0)
        PlayerScore.objects.filter(pk=score.pk).update(score=0)
    return game.id


def trip_seasonality(country: str) -> dict:
    """Per-bird seasonal index for a trip, for the travel-month picker.

    ``months[code]`` is 12 numbers (Jan..Dec), scaled so the bird's own best month is 1.0 and
    0.0 means not there. Birds use the trip's BirdNET GeoModel scores (``RegionSpeciesScore``,
    ``trip_prep_geoscore``) when it has them, else GBIF's copy of eBird (``RegionSpeciesMonth``:
    a region's own data first, then its packs'). ``first_day[month]`` ("1".."12") is the first
    day's birds for that travel month, empty without scores. ``source`` says where curves came from.
    """
    from jizz.models import RegionSpeciesMonth
    from jizz.trips import geoscore

    files = _files(country)
    codes = {c for g in files['units']['groups'] for c in g['species']}
    months = geoscore.season_curves(country, codes)
    has_geo = bool(months)
    first_day = {} if is_region(country) else geoscore.first_day_by_month(country, files['units'])

    regions = [country] + list(region_ids(country))
    rows = RegionSpeciesMonth.objects.filter(
        region_code__in=regions, species__code__in=codes - set(months),
    ).values_list('species__code', 'region_code', 'month', 'rel_freq')
    # Prefer the trip's own region data; fall back to the sub-packs' data.
    best: dict[str, tuple[int, list[float]]] = {}
    for code, region, month, rel in rows:
        rank = 0 if region == country else 1
        cur = best.get(code)
        if cur is None or rank < cur[0]:
            cur = best[code] = (rank, [0.0] * 12)
        if rank == cur[0]:
            cur[1][month - 1] = max(cur[1][month - 1], rel)
    for code, (_, vals) in best.items():
        peak = max(vals) or 1.0
        months[code] = [round(v / peak, 3) for v in vals]
    return {
        'country': country,
        'months': months,
        'first_day': first_day,
        'source': 'birdnet_geomodel' if has_geo else ('gbif_ebird' if best else ''),
    }
