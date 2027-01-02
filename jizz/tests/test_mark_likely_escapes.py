from io import StringIO

from django.core.management import call_command
from django.test import TestCase

from jizz.models import Country, CountrySpecies, Species


class MarkLikelyEscapesTest(TestCase):
    def setUp(self):
        self.region, _ = Country.objects.get_or_create(code='CA-QC', defaults={'name': 'Quebec'})

    def _row(self, code, **kwargs):
        species = Species.objects.create(name=code, name_latin=code, code=code)
        return CountrySpecies.objects.create(
            country=self.region, species=species, status='native', **kwargs
        )

    def _run(self, *args):
        call_command('mark_likely_escapes', *args, stdout=StringIO())

    def test_dry_run_changes_nothing(self):
        row = self._row('eapwhy1')
        self._run()
        row.refresh_from_db()
        self.assertEqual(row.status, 'native')

    def test_apply_marks_only_listed_rows_without_frequency(self):
        escape = self._row('eapwhy1')
        with_frequency = self._row('budger', frequency='rare')
        unlisted = self._row('amhgul1')
        self._run('--apply')
        for row in (escape, with_frequency, unlisted):
            row.refresh_from_db()
        self.assertEqual(escape.status, 'uncertain')
        self.assertEqual(with_frequency.status, 'native')
        self.assertEqual(unlisted.status, 'native')

    def test_region_filter(self):
        row = self._row('eapwhy1')
        self._run('--apply', '--region', 'CA-ON')
        row.refresh_from_db()
        self.assertEqual(row.status, 'native')
