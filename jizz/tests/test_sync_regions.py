from unittest.mock import patch

from django.test import TestCase

from jizz.models import Country, CountrySpecies, Species
from jizz.utils import sync_regions


class SyncRegionsStatusTest(TestCase):
    def setUp(self):
        self.parent, _ = Country.objects.get_or_create(code='CA', defaults={'name': 'Canada'})
        self.region, _ = Country.objects.get_or_create(code='CA-QC', defaults={'name': 'Quebec'})
        self.region.parent = self.parent
        self.region.save()
        CountrySpecies.objects.filter(country__in=[self.parent, self.region]).delete()
        self.robin = Species.objects.create(name='Robin', name_latin='Turdus m', code='amerob')
        self.whydah = Species.objects.create(name='Whydah', name_latin='Vidua p', code='eapwhy1')

    def _sync(self, country):
        with patch('jizz.utils.requests.get') as get:
            get.return_value.json.return_value = ['amerob', 'eapwhy1']
            sync_regions(country, country.code)
        return dict(
            CountrySpecies.objects.filter(country=country).values_list('species__code', 'status')
        )

    def test_species_missing_from_parent_country_is_uncertain(self):
        CountrySpecies.objects.create(country=self.parent, species=self.robin, status='native')
        self.assertEqual(self._sync(self.region), {'amerob': 'native', 'eapwhy1': 'uncertain'})

    def test_parent_without_species_list_keeps_native(self):
        self.assertEqual(self._sync(self.region), {'amerob': 'native', 'eapwhy1': 'native'})

    def test_country_without_parent_keeps_native(self):
        self.assertEqual(self._sync(self.parent), {'amerob': 'native', 'eapwhy1': 'native'})

    def test_existing_rows_are_not_changed(self):
        CountrySpecies.objects.create(country=self.parent, species=self.robin, status='native')
        CountrySpecies.objects.create(country=self.region, species=self.whydah, status='rare')
        self.assertEqual(self._sync(self.region)['eapwhy1'], 'rare')
