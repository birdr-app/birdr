import io
import os
import tarfile
import tempfile
from unittest.mock import MagicMock, patch

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import SimpleTestCase, override_settings


def _archive(members: dict[str, bytes]) -> bytes:
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode='w:gz') as tar:
        for name, content in members.items():
            info = tarfile.TarInfo(name)
            info.size = len(content)
            tar.addfile(info, io.BytesIO(content))
    return buffer.getvalue()


class UpdateGeoipDbTests(SimpleTestCase):
    def test_writes_mmdb_from_archive(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = os.path.join(tmp, 'geo', 'GeoLite2-Country.mmdb')
            response = MagicMock(status_code=200, content=_archive({
                'GeoLite2-Country_20261219/COPYRIGHT.txt': b'x',
                'GeoLite2-Country_20261219/GeoLite2-Country.mmdb': b'MMDB-BYTES',
            }))
            with override_settings(GEOIP_COUNTRY_DB=target, MAXMIND_ACCOUNT_ID='1', MAXMIND_LICENSE_KEY='k'), patch(
                'jizz.management.commands.update_geoip_db.requests.get', return_value=response
            ) as mock_get:
                call_command('update_geoip_db', stdout=io.StringIO())
            with open(target, 'rb') as handle:
                self.assertEqual(handle.read(), b'MMDB-BYTES')
            self.assertEqual(mock_get.call_args.kwargs['auth'], ('1', 'k'))
            self.assertEqual(os.listdir(os.path.dirname(target)), ['GeoLite2-Country.mmdb'])

    def test_requires_settings(self):
        with override_settings(GEOIP_COUNTRY_DB='', MAXMIND_ACCOUNT_ID='', MAXMIND_LICENSE_KEY=''):
            with self.assertRaises(CommandError):
                call_command('update_geoip_db')

    def test_bad_credentials(self):
        with tempfile.TemporaryDirectory() as tmp:
            with override_settings(
                GEOIP_COUNTRY_DB=os.path.join(tmp, 'g.mmdb'), MAXMIND_ACCOUNT_ID='1', MAXMIND_LICENSE_KEY='bad'
            ), patch(
                'jizz.management.commands.update_geoip_db.requests.get',
                return_value=MagicMock(status_code=401),
            ):
                with self.assertRaises(CommandError):
                    call_command('update_geoip_db')
