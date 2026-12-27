"""What is particular about a country's bird list, worked out from the list itself.

Every country page used to carry the same text around a species list. This adds the
parts that differ per country: the make-up of the list, the families it is rich in,
the birds with a small range, the countries it shares most birds with and the genera
where lookalikes cluster. Nothing here is written by hand, so it is right for every
country and stays right when the lists change.
"""

from __future__ import annotations

import re

from django.core.cache import cache
from django.db.models import Count

from jizz.marketing.local_names import species_display_names
from jizz.marketing.pages import MARKETING_QUERY_CACHE_TTL, public_species_ids
from jizz.marketing.taxa import _taxon_name, taxa_index
from jizz.models import CountrySpecies, Species
from jizz.trips.content import DATA_DIR, TRIPS, read_json

# Statuses that count as a bird the country really has; rare visitors and introduced
# birds are counted apart. 'unknown' is left out as well: those rows are mostly stray
# records, and counting them would make one-off visitors look like local specialities.
REGULAR_STATUSES = ('native', 'endemic')
# A bird on the lists of this many countries or fewer counts as range-restricted.
RESTRICTED_MAX_COUNTRIES = 3
RESTRICTED_SHOWN = 12
MIN_RESTRICTED = 3
FAMILIES_SHOWN = 5
MIN_FAMILY_SPECIES = 4
MIN_FAMILY_RATIO = 2.0
NEIGHBOURS_SHOWN = 6
GENERA_SHOWN = 4
MIN_GENUS_SPECIES = 4
GENUS_SPECIES_SHOWN = 8
ENDEMICS_SHOWN = 24
REGIONAL_ENDEMICS_SHOWN = 12
# An endemic flagged in up to this many countries is a regional endemic, not a national one.
REGIONAL_ENDEMIC_MAX_COUNTRIES = 5
FIRST_BIRDS_SHOWN = 20
TRIP_TEXT_LANGUAGES = ('en', 'nl')
# The "World" list is a row of its own and would be every country's closest neighbour.
WORLD_CODE = 'world'


def _real_country_rows():
    return CountrySpecies.objects.filter(country__kind='country').exclude(country_id=WORLD_CODE)


def _status_counts(country) -> dict:
    counts = dict(
        CountrySpecies.objects.filter(country=country)
        .values('status').annotate(n=Count('id')).values_list('status', 'n')
    )
    return {
        'regular': sum(counts.get(s, 0) for s in REGULAR_STATUSES),
        'rare': counts.get('rare', 0),
        'introduced': counts.get('introduced', 0),
    }


def _regular_species_ids(country) -> list[int]:
    return list(
        CountrySpecies.objects.filter(country=country, status__in=REGULAR_STATUSES)
        .values_list('species_id', flat=True)
    )


def _restricted_birds(
    country, regular_ids: list[int], public: set[int], locale: str, skip: set[int] = frozenset(),
) -> list[dict]:
    """Birds that only a handful of countries on the Motmot list have (``skip``: already shown)."""
    regular_ids = [pk for pk in regular_ids if pk not in skip]
    if not regular_ids:
        return []
    counts = dict(
        _real_country_rows()
        .filter(species_id__in=regular_ids, status__in=REGULAR_STATUSES)
        .values('species_id').annotate(n=Count('country_id', distinct=True))
        .values_list('species_id', 'n')
    )
    picked = [
        (counts.get(pk, 0), pk) for pk in regular_ids
        if pk in public and 0 < counts.get(pk, 0) <= RESTRICTED_MAX_COUNTRIES
    ]
    if len(picked) < MIN_RESTRICTED:
        return []
    rows = {
        row['id']: row for row in Species.objects.filter(id__in=[pk for _, pk in picked])
        .values('id', 'slug', 'name', 'name_latin')
    }
    names = species_display_names(list(rows), locale)
    out = [
        {
            'slug': rows[pk]['slug'],
            'name': names.get(pk) or rows[pk]['name'],
            'latin': rows[pk]['name_latin'],
            'countries': n,
        }
        for n, pk in picked if pk in rows and rows[pk]['slug']
    ]
    out.sort(key=lambda r: (r['countries'], r['name'].casefold()))
    return out[:RESTRICTED_SHOWN]


def _standout_families(country, public: set[int], locale: str) -> list[dict]:
    """Families that are a bigger share of this list than of all birds."""
    mine = dict(
        Species.objects.filter(
            countryspecies__country=country,
            countryspecies__status__in=REGULAR_STATUSES,
            id__in=public,
        )
        .exclude(taxonomic_family=None)
        .values('taxonomic_family_id').annotate(n=Count('id', distinct=True))
        .values_list('taxonomic_family_id', 'n')
    )
    families = {
        f['id']: f for order in taxa_index()['orders'] for f in order['families']
    }
    total_mine = sum(mine.values())
    total_all = sum(f['count'] for f in families.values())
    if not total_mine or not total_all:
        return []
    rows = []
    for family_id, n in mine.items():
        family = families.get(family_id)
        if family is None or n < MIN_FAMILY_SPECIES:
            continue
        ratio = (n / total_mine) / (family['count'] / total_all)
        if ratio >= MIN_FAMILY_RATIO:
            rows.append({
                'name': _taxon_name(family, locale),
                'url': family['url'],
                'count': n,
                'ratio': round(ratio, 1),
            })
    rows.sort(key=lambda r: (-r['ratio'], -r['count']))
    return rows[:FAMILIES_SHOWN]


def _shared_with(country, regular_ids: list[int], link_countries: dict) -> list[dict]:
    """Countries with the most similar bird list (shared birds over combined birds)."""
    if not regular_ids:
        return []
    mine = len(regular_ids)
    shared = dict(
        _real_country_rows()
        .filter(species_id__in=regular_ids, status__in=REGULAR_STATUSES)
        .exclude(country=country)
        .values('country_id').annotate(n=Count('species_id', distinct=True))
        .values_list('country_id', 'n')
    )
    shared = {code: n for code, n in shared.items() if code in link_countries}
    totals = dict(
        _real_country_rows()
        .filter(country_id__in=list(shared), status__in=REGULAR_STATUSES)
        .values('country_id').annotate(n=Count('species_id', distinct=True))
        .values_list('country_id', 'n')
    )
    rows = []
    for code, n in shared.items():
        union = mine + totals.get(code, n) - n
        rows.append((n / union if union else 0.0, code, n))
    rows.sort(reverse=True)
    # Picked by similarity, shown from most to fewest shared birds.
    closest = sorted(rows[:NEIGHBOURS_SHOWN], key=lambda r: -r[2])
    out = []
    for _, code, n in closest:
        link = link_countries[code]
        out.append({
            'code': code,
            'name': link['name'],
            'url': link['url'],
            'shared': n,
            'percent': round(100 * n / mine),
        })
    return out


def _lookalike_genera(country, public: set[int], locale: str) -> list[dict]:
    """The genera with the most species on the list: where close relatives pile up."""
    rows = list(
        Species.objects.filter(
            countryspecies__country=country,
            countryspecies__status__in=REGULAR_STATUSES,
            id__in=public,
        )
        .exclude(taxonomic_genus=None)
        .values('id', 'slug', 'name', 'name_latin', 'taxonomic_genus__name_latin')
        .distinct()
    )
    by_genus: dict[str, list[dict]] = {}
    for row in rows:
        by_genus.setdefault(row['taxonomic_genus__name_latin'], []).append(row)
    big = sorted(
        (g for g in by_genus.items() if len(g[1]) >= MIN_GENUS_SPECIES),
        key=lambda g: (-len(g[1]), g[0]),
    )[:GENERA_SHOWN]
    ids = [row['id'] for _, members in big for row in members[:GENUS_SPECIES_SHOWN]]
    names = species_display_names(ids, locale) if ids else {}
    out = []
    for genus, members in big:
        members = sorted(members, key=lambda r: r['name_latin'])
        out.append({
            'genus': genus,
            'count': len(members),
            'species': [
                {'slug': m['slug'], 'name': names.get(m['id']) or m['name'], 'latin': m['name_latin']}
                for m in members[:GENUS_SPECIES_SHOWN] if m['slug']
            ],
            'more': max(0, len(members) - GENUS_SPECIES_SHOWN),
        })
    return out


# ---- Trip prep: hand-written texts and tips, used where a country has them ----------------

def _clean(text: str) -> str:
    """Trip texts mark the words to look at with **bold**; plain text is wanted here."""
    return re.sub(r'\*\*(.+?)\*\*', r'\1', text or '').strip()


def _in(value, lang: str) -> str:
    """One language of a {"en": ..., "nl": ...} text; no fallback to another language."""
    if isinstance(value, str):
        return value
    return (value or {}).get(lang, '') if isinstance(value, dict) else ''


def _trip_files(country_code: str, locale: str) -> dict | None:
    """The published trip prep texts of a country, when there are some in this language.

    Only a trip of its own counts: the texts of a trip over several countries (Iberia, the
    Baltics) or of a region pack describe more than this one country, and a draft trip is
    not public yet.
    """
    meta = TRIPS.get(country_code)
    if not meta or meta.get('draft') or meta.get('countries') or meta.get('parent'):
        return None
    if locale not in TRIP_TEXT_LANGUAGES or locale not in meta['languages']:
        return None
    folder = DATA_DIR / country_code.lower()
    texts = read_json(folder / 'texts.json', {}) or {}
    units = read_json(folder / 'units.json', {}) or {}
    return {'texts': texts, 'units': units} if texts and units else None


def _species_tips(codes, trip: dict | None, locale: str) -> dict[str, str]:
    """A line on how to recognise each bird: the trip's text for this country first, then
    the shared look-for lines. Only in the languages those texts exist in."""
    if locale not in TRIP_TEXT_LANGUAGES:
        return {}
    here = (trip or {}).get('texts', {}).get('species', {})
    out = {}
    for code in codes:
        tip = _clean(_in((here.get(code) or {}).get('here'), locale))
        if not tip:
            lines = (read_json(DATA_DIR / 'species' / f'{code}.json', {}) or {}).get('look_for') or []
            tip = ' · '.join(_clean(_in(line, locale)) for line in lines[:2] if _in(line, locale))
        if tip:
            out[code] = tip
    return out


def _species_rows(species_rows, locale: str, trip: dict | None) -> list[dict]:
    """Species rows (id, slug, name, name_latin, code) as page items with an identification tip."""
    names = species_display_names([r['id'] for r in species_rows], locale)
    tips = _species_tips([r['code'] for r in species_rows], trip, locale)
    return [
        {
            'slug': r['slug'],
            'name': names.get(r['id']) or r['name'],
            'latin': r['name_latin'],
            'tip': tips.get(r['code'], ''),
        }
        for r in species_rows if r['slug']
    ]


def _endemic_birds(country, public: set[int], locale: str, trip: dict | None) -> dict:
    """Birds flagged endemic on this country's list: its own, and those it shares with a few
    neighbours (a bird found in two countries is a regional endemic, not a national one)."""
    ids = list(
        CountrySpecies.objects.filter(country=country, status='endemic')
        .values_list('species_id', flat=True)
    )
    ids = [pk for pk in ids if pk in public]
    empty = {'only': [], 'only_total': 0, 'only_more': 0, 'regional': [], 'regional_total': 0, 'regional_more': 0, 'ids': set()}
    if not ids:
        return empty
    counts = dict(
        CountrySpecies.objects.filter(species_id__in=ids, status='endemic', country__kind='country')
        .exclude(country_id=WORLD_CODE)
        .values('species_id').annotate(n=Count('country_id', distinct=True))
        .values_list('species_id', 'n')
    )
    only = [pk for pk in ids if counts.get(pk, 1) <= 1]
    regional = [pk for pk in ids if 2 <= counts.get(pk, 1) <= REGIONAL_ENDEMIC_MAX_COUNTRIES]
    rows = {
        r['id']: r for r in Species.objects.filter(id__in=only + regional)
        .values('id', 'slug', 'name', 'name_latin', 'code')
    }

    def pick(pks: list[int], limit: int) -> list[dict]:
        chosen = [rows[pk] for pk in pks if pk in rows]
        tips = _species_tips([r['code'] for r in chosen], trip, locale)
        # Birds we can say something about come first, then alphabetical.
        chosen.sort(key=lambda r: (r['code'] not in tips, r['name_latin']))
        return _species_rows(chosen[:limit], locale, trip)

    return {
        'only': pick(only, ENDEMICS_SHOWN),
        'only_total': len(only),
        'only_more': max(0, len(only) - ENDEMICS_SHOWN),
        'regional': pick(regional, REGIONAL_ENDEMICS_SHOWN),
        'regional_total': len(regional),
        'regional_more': max(0, len(regional) - REGIONAL_ENDEMICS_SHOWN),
        'ids': set(only) | set(regional),
    }


def _first_birds(trip: dict | None, public: set[int], locale: str) -> list[dict]:
    """The birds a visitor meets on the first day, as picked for the trip prep."""
    codes = (trip or {}).get('units', {}).get('first_day') or []
    if not codes:
        return []
    rows = {
        r['code']: r for r in Species.objects.filter(code__in=codes, id__in=public)
        .values('id', 'slug', 'name', 'name_latin', 'code')
    }
    picked = [rows[c] for c in codes if c in rows][:FIRST_BIRDS_SHOWN]
    return _species_rows(picked, locale, trip)


def _trip_prose(trip: dict | None, locale: str) -> dict:
    """Hand-written paragraphs from the trip prep: the country in short, why it has endemics
    and where to look for them, what to expect on the first day."""
    if not trip:
        return {}
    texts = trip['texts']
    endemics = texts.get('endemics') or {}
    return {
        'intro': _in(texts.get('intro'), locale),
        'why_endemic': _in(endemics.get('why_here'), locale),
        'where': [
            {'title': _in(w.get('title'), locale), 'text': _in(w.get('text'), locale)}
            for w in endemics.get('where', []) if _in(w.get('text'), locale)
        ],
        'first_day_intro': _in((texts.get('first_day') or {}).get('intro'), locale),
    }


def country_profile(country, locale: str, *, link_countries: dict | None = None) -> dict:
    """Context for the country page's "at a glance" section.

    link_countries maps a country code to {'name', 'url'} for the countries that have a
    page; without it (a region page) the neighbour list and the range-restricted birds,
    which only make sense between countries, are left out.
    """
    is_country = link_countries is not None
    key = f'marketing-country-profile-v2:{country.code}:{locale}:{int(is_country)}'
    cached = cache.get(key)
    if cached is not None:
        return cached
    public = set(public_species_ids())
    regular_ids = _regular_species_ids(country)
    trip = _trip_files(country.code, locale) if is_country else None
    endemics = _endemic_birds(country, public, locale, trip) if is_country else None
    profile = {
        'facts': _status_counts(country),
        'standout_families': _standout_families(country, public, locale),
        'lookalike_genera': _lookalike_genera(country, public, locale),
        'restricted_birds': [],
        'restricted_max': RESTRICTED_MAX_COUNTRIES,
        'shared_with': [],
    }
    if is_country:
        profile['endemics'] = endemics
        profile['first_birds'] = _first_birds(trip, public, locale)
        profile['prose'] = _trip_prose(trip, locale)
        profile['restricted_birds'] = _restricted_birds(
            country, regular_ids, public, locale, skip=endemics['ids'],
        )
        profile['shared_with'] = _shared_with(country, regular_ids, link_countries)
    out = {'profile': profile}
    cache.set(key, out, MARKETING_QUERY_CACHE_TTL)
    return out
