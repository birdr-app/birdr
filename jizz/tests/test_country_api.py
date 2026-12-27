"""The public country API is read-only."""

from django.test import TestCase
from rest_framework.test import APIClient

from jizz.models import Country, CountrySpecies, Species


class CountryApiReadOnlyTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.country, _ = Country.objects.get_or_create(code='NL', defaults={'name': 'Netherlands'})
        species = Species.objects.create(name='Robin', name_latin='Erithacus', code='ROB01')
        CountrySpecies.objects.get_or_create(country=self.country, species=species)

    def test_countries_can_be_read(self):
        self.assertEqual(self.client.get('/api/countries/').status_code, 200)
        self.assertEqual(self.client.get('/api/countries/NL/').status_code, 200)

    def test_countries_cannot_be_written(self):
        for method, url in (
            ('post', '/api/countries/'),
            ('put', '/api/countries/NL/'),
            ('patch', '/api/countries/NL/'),
            ('delete', '/api/countries/NL/'),
        ):
            with self.subTest(method=method):
                response = getattr(self.client, method)(url, {'name': 'x'}, format='json')
                self.assertEqual(response.status_code, 405)
        self.assertEqual(Country.objects.get(code='NL').name, self.country.name)
        self.assertTrue(CountrySpecies.objects.filter(country=self.country).exists())
