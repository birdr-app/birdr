"""Store what xeno-canto says about each audio recording (song/call, quality, length, background species).

Course sounds are picked from this (``manage.py pick_course_sounds``). Safe to stop and run again: rows that
already have a ``MediaSound`` are skipped unless ``--refresh`` is given.

    python manage.py backfill_xeno_canto_details --limit 200 --dry-run
    python manage.py backfill_xeno_canto_details
    python manage.py backfill_xeno_canto_details --species-ids 7854,7851     # just these species
"""

from __future__ import annotations

import time

import requests
from django.core.management.base import BaseCommand

from media.models import Media, MediaSound
from media.scrapers.xeno_canto import XenoCantoScraper, _get_xeno_canto_api_key
from media.xeno_canto_details import details_from_recording, normalise_kinds
from media.xeno_canto_urls import xeno_canto_recording_id

USER_AGENT = 'BirdrBot/1.0 (https://motmot.club; xeno-canto details backfill)'
RETRY_STATUS = {429, 500, 502, 503, 504}


class Command(BaseCommand):
    help = 'Fill MediaSound (xeno-canto type, quality, length, background species) for xeno-canto audio rows'

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true')
        parser.add_argument('--limit', type=int, default=None, help='Stop after this many media rows')
        parser.add_argument('--batch-size', type=int, default=50, help='Recordings per API request')
        parser.add_argument('--sleep', type=float, default=0.2, help='Seconds between API requests')
        parser.add_argument('--refresh', action='store_true', help='Also redo rows that already have a MediaSound')
        parser.add_argument('--species-ids', default='', help='Comma-separated species ids to limit the run to')
        parser.add_argument('--kinds-only', action='store_true',
                            help='No API: redo sound_kinds of every MediaSound from the stored type_raw')
        parser.add_argument('--missing-file', default='', help='Write media ids xeno-canto no longer returns to this file')

    def handle(self, *args, **options):
        if options['kinds_only']:
            return self._redo_kinds(options['dry_run'])
        dry_run = options['dry_run']
        batch_size = max(1, options['batch_size'])
        sleep_s = max(0.0, options['sleep'])

        queryset = Media.objects.filter(type='audio', source='xeno_canto')
        if not options['refresh']:
            queryset = queryset.filter(sound__isnull=True)
        species_ids = [int(s) for s in options['species_ids'].split(',') if s.strip()]
        if species_ids:
            queryset = queryset.filter(species_id__in=species_ids)
        queryset = queryset.only('id', 'url', 'link').order_by('id')
        if options['limit']:
            queryset = queryset[:options['limit']]

        total = queryset.count() if not options['limit'] else min(options['limit'], queryset.count())
        self.stdout.write(f'{total} xeno-canto recordings to fill')
        if dry_run:
            self.stdout.write(self.style.WARNING('DRY RUN: nothing will be saved'))
        if not total:
            return

        api_key = _get_xeno_canto_api_key()
        self.session = requests.Session()
        self.session.headers.update({'User-Agent': USER_AGENT})
        self.api_key = api_key
        stats = {'saved': 0, 'missing': 0, 'no_id': 0, 'errors': 0, 'seen': 0}
        missing_ids: list[int] = []
        batch: list[tuple[Media, str]] = []

        def flush():
            if not batch:
                return
            by_xc: dict[str, list[Media]] = {}
            for media, xc_id in batch:
                by_xc.setdefault(xc_id, []).append(media)
            try:
                recordings = self._fetch_recordings(list(by_xc))
            except Exception as exc:  # noqa: BLE001 - keep going, the next run picks these rows up again
                stats['errors'] += len(batch)
                self.stderr.write(self.style.ERROR(f'API request failed for {len(by_xc)} ids: {exc}'))
                batch.clear()
                time.sleep(sleep_s * 5)
                return
            rows = []
            for xc_id, medias in by_xc.items():
                rec = recordings.get(xc_id)
                if rec is None:
                    stats['missing'] += len(medias)
                    missing_ids.extend(m.id for m in medias)
                    continue
                values = details_from_recording(rec)
                rows.extend((m, values) for m in medias)
            if rows and not dry_run:
                self._save(rows)
            stats['saved'] += len(rows)
            batch.clear()
            time.sleep(sleep_s)

        for media in queryset.iterator(chunk_size=2000):
            stats['seen'] += 1
            xc_id = xeno_canto_recording_id(media.link, media.url)
            if not xc_id:
                stats['no_id'] += 1
                continue
            batch.append((media, xc_id))
            if len(batch) >= batch_size:
                flush()
                if (stats['seen'] // batch_size) % 40 == 0:
                    self.stdout.write(f"  {stats['seen']}/{total}  saved={stats['saved']} missing={stats['missing']} errors={stats['errors']}")
                    self.stdout.flush()
        flush()

        if options['missing_file'] and missing_ids:
            with open(options['missing_file'], 'w', encoding='utf-8') as fh:
                fh.write('\n'.join(str(i) for i in missing_ids) + '\n')
        self.stdout.write(self.style.SUCCESS(
            f"Done. saved={stats['saved']} missing_at_xeno_canto={stats['missing']} no_xc_id={stats['no_id']} errors={stats['errors']}"
        ))

    def _redo_kinds(self, dry_run):
        changed = 0
        batch = []
        for sound in MediaSound.objects.only('id', 'type_raw', 'sound_kinds').iterator(chunk_size=5000):
            kinds = normalise_kinds(sound.type_raw)
            if kinds != sound.sound_kinds:
                sound.sound_kinds = kinds
                batch.append(sound)
                if len(batch) >= 2000:
                    changed += len(batch)
                    if not dry_run:
                        MediaSound.objects.bulk_update(batch, ['sound_kinds'])
                    batch = []
        changed += len(batch)
        if batch and not dry_run:
            MediaSound.objects.bulk_update(batch, ['sound_kinds'])
        self.stdout.write(self.style.SUCCESS(f'sound_kinds recomputed for {changed} recordings' + (' (dry run)' if dry_run else '')))

    def _save(self, rows):
        existing = {s.media_id: s for s in MediaSound.objects.filter(media_id__in=[m.id for m, _ in rows])}
        create, update = [], []
        fields = None
        for media, values in rows:
            if media.id in existing:
                obj = existing[media.id]
                for key, value in values.items():
                    setattr(obj, key, value)
                update.append(obj)
                fields = list(values)
            else:
                create.append(MediaSound(media_id=media.id, **values))
        if create:
            MediaSound.objects.bulk_create(create, ignore_conflicts=True)
        if update:
            MediaSound.objects.bulk_update(update, fields + ['fetched_at'])

    def _fetch_recordings(self, ids: list[str]) -> dict[str, dict]:
        query = 'nr:' + ','.join(ids)
        if self.api_key:
            url, params = f'{XenoCantoScraper.API_BASE_V3}/recordings', {'query': query, 'key': self.api_key, 'per_page': 500}
        else:
            url, params = f'{XenoCantoScraper.API_BASE_V2}/recordings', {'query': query}
        for attempt in range(4):
            response = self.session.get(url, params=params, timeout=60)
            if response.status_code in RETRY_STATUS and attempt < 3:
                time.sleep(2 ** attempt * 2)
                continue
            response.raise_for_status()
            break
        recordings = response.json().get('recordings') or []
        return {str(rec['id']): rec for rec in recordings if rec.get('id')}
