"""Download the free MaxMind GeoLite2 country database used by the staff usage dashboard."""

import io
import os
import tarfile
import tempfile

import requests
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

URL = 'https://download.maxmind.com/geoip/databases/GeoLite2-Country/download'


class Command(BaseCommand):
    help = (
        'Download GeoLite2-Country.mmdb to GEOIP_COUNTRY_DB. Needs MAXMIND_ACCOUNT_ID and '
        'MAXMIND_LICENSE_KEY (free account at maxmind.com). MaxMind refreshes the file twice '
        'a week; restart the app afterwards so it reloads the file.'
    )

    def handle(self, *args, **options):
        target = settings.GEOIP_COUNTRY_DB
        account_id = settings.MAXMIND_ACCOUNT_ID
        license_key = settings.MAXMIND_LICENSE_KEY
        if not target:
            raise CommandError('Set GEOIP_COUNTRY_DB to the path where the .mmdb file should live.')
        if not account_id or not license_key:
            raise CommandError('Set MAXMIND_ACCOUNT_ID and MAXMIND_LICENSE_KEY.')

        response = requests.get(
            URL,
            params={'suffix': 'tar.gz'},
            auth=(account_id, license_key),
            timeout=120,
        )
        if response.status_code in (401, 403):
            raise CommandError('MaxMind rejected the account id / licence key.')
        response.raise_for_status()

        data = self._extract_mmdb(response.content)

        directory = os.path.dirname(os.path.abspath(target))
        os.makedirs(directory, exist_ok=True)
        # Write next to the target and rename, so readers never see a half-written file.
        fd, tmp_path = tempfile.mkstemp(dir=directory, suffix='.mmdb.tmp')
        try:
            with os.fdopen(fd, 'wb') as handle:
                handle.write(data)
            os.replace(tmp_path, target)
        except Exception:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)
            raise
        self.stdout.write(f'Wrote {len(data) // 1024} KiB to {target}. Restart the app to load it.')

    @staticmethod
    def _extract_mmdb(archive: bytes) -> bytes:
        with tarfile.open(fileobj=io.BytesIO(archive), mode='r:gz') as tar:
            for member in tar.getmembers():
                if member.isfile() and member.name.endswith('.mmdb'):
                    handle = tar.extractfile(member)
                    if handle is not None:
                        return handle.read()
        raise CommandError('No .mmdb file found in the MaxMind download.')
