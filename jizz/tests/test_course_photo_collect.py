"""The "Collect more photos" button of the course photo picker."""
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from jizz.models import Species
from media.models import Media

OLD = 'https://inaturalist-open-data.s3.amazonaws.com/photos/1/original.jpg'
NEW = 'https://inaturalist-open-data.s3.amazonaws.com/photos/2/original.jpg'


def item(url):
    return {'url': url, 'link': 'https://x/obs', 'contributor': 'A', 'copyright_text': 'cc-by',
            'source': 'inaturalist', 'type': 'image'}


class CollectPhotosTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.species = Species.objects.create(name='Mallard', name_latin='Anas platyrhynchos', code='mallar')
        Media.objects.create(species=self.species, type='image', url=OLD, source='gbif', hide=True)
        self.client = APIClient()
        self.url = f'/api/courses/uk-beginners/photos/species/{self.species.id}/collect/'
        self.staff = User.objects.create_user('staff', password='x', is_staff=True)
        self.player = User.objects.create_user('player', password='x')

    def test_staff_only(self):
        self.client.force_authenticate(self.player)
        self.assertEqual(self.client.post(self.url).status_code, 403)

    @patch('media.collect.get_species_media', return_value={'image': [item(OLD)]})
    @patch('media.scrapers.inaturalist.iNaturalistScraper._find_taxon_record', return_value={'id': 6930})
    @patch('media.scrapers.inaturalist.iNaturalistScraper._fetch_observation_media_v2')
    def test_returns_only_new_photos(self, fetch, _taxon, _search):
        fetch.return_value = [item(NEW)]
        self.client.force_authenticate(self.staff)
        response = self.client.post(self.url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual([m['id'] for m in response.data['added']], [Media.objects.get(url=NEW).id])
        # photo ids already in the library (hidden ones too) are skipped while paging
        self.assertEqual(fetch.call_args.args[1], {1})
        self.assertTrue(Media.objects.get(url=OLD).hide)
        self.assertEqual(Media.objects.count(), 2)
