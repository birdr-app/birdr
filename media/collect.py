"""Collect more media for a species: the admin "Get media" actions and the course photo page."""

from __future__ import annotations

import logging
import re
from collections import Counter

from jizz.models import Species, Subspecies
from media.models import Media
from media.utils import get_species_media, parse_copyright

logger = logging.getLogger(__name__)

# How far past the top results to look, and how many of those to add per click.
EXTRA_PAGE_SIZE = 100
EXTRA_PAGES = 5
EXTRA_PHOTOS = 30
PER_OBSERVATION = 2  # more are usually near-identical shots

_INATURALIST_PHOTO = re.compile(r'inaturalist[^/]*(?:\.[^/]+)*/photos/(\d+)/')


def storage_target(species):
    """(species, subspecies) the media of `species` belongs on: a lumped species' goes to the survivor."""
    if species.retired_at and species.merged_into_id:
        return species.merged_into, Subspecies.objects.filter(code=species.code).first()
    return species, None


def store_media(species, items) -> list[Media]:
    """Save scraped items, keeping rows that exist (matched on url). Returns the new ones."""
    store_species, form = storage_target(species)
    new = []
    for item in items:
        copyright_text = item['copyright_text'] or ''
        standardized, non_commercial = parse_copyright(copyright_text)
        fields = {
            'link': item['link'],
            'contributor': item['contributor'],
            'source': item['source'],
            'copyright_text': copyright_text,
            'copyright_standardized': standardized,
            'non_commercial_only': non_commercial,
        }
        # Not get_or_create: some species already have duplicate rows.
        row = Media.objects.filter(species=store_species, url=item['url'], type=item['type']).order_by('id').first()
        if row is None:
            new.append(Media.objects.create(
                species=store_species, subspecies=form, url=item['url'], type=item['type'], **fields,
            ))
            continue
        if form:  # a file already on the survivor that this form-specific search found again
            Media.objects.filter(pk=row.pk, subspecies__isnull=True).update(subspecies=form)
        Media.objects.filter(pk=row.pk).update(**fields)
    return new


def unseen_inaturalist_photos(species, limit: int = EXTRA_PHOTOS) -> list[dict]:
    """Photos from further down iNaturalist's list that the species does not have yet.

    A plain search returns the same top results every time, so a species that was scraped before
    (or whose top photos were rejected) gets nothing new from it.
    """
    from media.scrapers.inaturalist import iNaturalistScraper

    scraper = iNaturalistScraper()
    taxon = scraper._find_taxon_record(species.name_latin)
    if not taxon or not taxon.get('id'):
        return []
    store_species, _ = storage_target(species)
    urls = Media.objects.filter(species=store_species, type='image').values_list('url', flat=True)
    known = {int(m.group(1)) for m in map(_INATURALIST_PHOTO.search, filter(None, urls)) if m}
    found = scraper._fetch_observation_media_v2(
        taxon['id'], known, kind='photos', per_page=EXTRA_PAGE_SIZE, max_pages=EXTRA_PAGES,
    )
    per_observation = Counter()
    picked = []
    for item in found:
        if per_observation[item['link']] >= PER_OBSERVATION:
            continue
        per_observation[item['link']] += 1
        picked.append({**item, 'type': 'image', 'source': 'inaturalist'})
        if len(picked) == limit:
            break
    return picked


def collect_more_photos(species) -> list[Media]:
    """What admin "Get pics" does, plus photos further down the list. Returns the new rows."""
    new = store_media(species, get_species_media(species, ['image'])['image'])
    try:
        new += store_media(species, unseen_inaturalist_photos(species))
    except Exception:  # keep what the first search found
        logger.exception('Extra iNaturalist photos failed for %s', species.name_latin)
    return new
