"""Copy photos from small external hosts to our own bucket (see ``media.mirror``).

Photos on artsobservasjoner.no sit on a small IIS origin that now and then answers
502, which breaks a question in the middle of a game. Each photo is downloaded
once, scaled down to 960px wide and stored under its original host and path;
``Media.mirrored_at`` then makes the API serve the copy.

The bucket is publicly readable only under ``upload.wikimedia.org/``, so these
objects are uploaded with a public-read ACL instead of widening the bucket policy.

Resumable: media with ``mirrored_at`` set are skipped, so it can run in the
background or from cron to pick up newly scraped photos.

    python manage.py mirror_external_media --dry-run
    python manage.py mirror_external_media --limit 100
    python manage.py mirror_external_media --ids 873991 341274 --include-hidden
"""

from __future__ import annotations

import time

import requests
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db.models import Q
from django.utils import timezone

from media.management.commands.mirror_wikimedia_media import _in_order, _retry_after, play_order
from media.mirror import (
    CACHE_CONTROL,
    EXTERNAL_MIRROR_HOSTS,
    EXTERNAL_MIRROR_WIDTH,
    bucket_client,
    is_external_mirror_url,
    mirror_key,
    mirrored_url,
    shrink_image,
)
from media.models import Media

USER_AGENT = 'BirdrBot/1.0 (https://motmot.club; media mirror)'
MAX_TRIES = 5
RETRY_STATUSES = (429, 500, 502, 503, 504)


class Command(BaseCommand):
    help = 'Copy photos from external hosts (artsobservasjoner.no) to the media bucket'

    def add_arguments(self, parser):
        parser.add_argument('--limit', type=int, default=None)
        parser.add_argument('--ids', type=int, nargs='+', help='Only these Media ids')
        parser.add_argument('--sleep', type=float, default=1.0, help='Seconds between downloads')
        parser.add_argument('--dry-run', action='store_true')
        parser.add_argument(
            '--include-hidden', action='store_true',
            help='Also copy hidden photos (league days keep serving the photos they were generated with)',
        )

    def handle(self, *args, **options):
        for name in ('S3_HOST', 'S3_ACCESS_KEY', 'S3_SECRET_KEY', 'MEDIA_MIRROR_BUCKET', 'MEDIA_MIRROR_BASE_URL'):
            if not getattr(settings, name, ''):
                raise CommandError(f'{name} is not set')
        self.bucket = settings.MEDIA_MIRROR_BUCKET
        self.client = bucket_client()
        self.session = requests.Session()
        self.session.headers.update({'User-Agent': USER_AGENT})
        self.sleep_s = max(0.0, options['sleep'])
        self.dry_run = options['dry_run']
        if self.dry_run:
            self.stdout.write(self.style.WARNING('DRY RUN — nothing is uploaded or saved'))

        hosts = Q()
        for host in EXTERNAL_MIRROR_HOSTS:
            hosts |= Q(url__icontains=f'//{host}/')
        queryset = Media.objects.filter(hosts, type='image', mirrored_at__isnull=True)
        if not options['include_hidden']:
            queryset = queryset.filter(hide=False)
        if options['ids']:
            queryset = queryset.filter(id__in=options['ids'])
        self.mirror(queryset, options['limit'])

    def mirror(self, queryset, limit):
        ids = play_order(queryset)
        if limit:
            ids = ids[:limit]
        total = len(ids)
        self.stdout.write(f'Found {total} photos to copy, most played first')
        mirrored = skipped = failed = 0
        verified_public = False
        for media in _in_order(ids):
            if not is_external_mirror_url(media.url):
                skipped += 1
                continue
            if self.dry_run:
                mirrored += 1
                continue
            try:
                self.copy(media.url)
                if not verified_public:
                    # Without public read, players get 403s instead of photos.
                    self.verify_public(media.url)
                    verified_public = True
            except CommandError:
                raise
            except Exception as exc:
                failed += 1
                self.stderr.write(f'  media {media.id}: {exc}')
                continue
            Media.objects.filter(pk=media.pk).update(mirrored_at=timezone.now())
            mirrored += 1
            if mirrored % 100 == 0:
                self.stdout.write(f'  copied {mirrored}/{total}')
                self.stdout.flush()
        self.stdout.write(self.style.SUCCESS(f'Done. copied={mirrored} skipped={skipped} failed={failed}'))

    def copy(self, url: str):
        response = self.download(url)
        content_type = response.headers.get('Content-Type', '').split(';')[0]
        if not content_type.startswith('image/'):
            raise ValueError(f'{url} is {content_type or "no content type"}, not an image')
        body = shrink_image(response.content, EXTERNAL_MIRROR_WIDTH)
        self.client.put_object(
            Bucket=self.bucket,
            Key=mirror_key(url),
            Body=body,
            ContentType=content_type,
            CacheControl=CACHE_CONTROL,
            ACL='public-read',
        )

    def download(self, url: str):
        for attempt in range(1, MAX_TRIES + 1):
            time.sleep(self.sleep_s)
            response = self.session.get(url, timeout=60)
            if response.status_code in RETRY_STATUSES and attempt < MAX_TRIES:
                wait = _retry_after(response) or 10 * attempt
                self.stderr.write(f'  {response.status_code} from the origin, waiting {wait}s')
                time.sleep(wait)
                continue
            response.raise_for_status()
            return response
        raise RuntimeError('unreachable')

    def verify_public(self, url: str):
        public_url = mirrored_url(url)
        status = requests.head(public_url, timeout=30).status_code
        if status != 200:
            raise CommandError(
                f'Uploaded photo is not publicly readable ({status} for {public_url}). '
                'Check MEDIA_MIRROR_BASE_URL and that the bucket accepts public-read ACLs.'
            )
