"""The staff "Collect more photos" button on the media review page."""
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from jizz.models import Species
from media.models import Media


class MediaReviewCollectTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.species = Species.objects.create(name='Mallard', name_latin='Anas platyrhynchos', code='mallar')
        self.client = APIClient()
        self.url = f'/api/media-review-species/{self.species.id}/collect/'
        self.staff = User.objects.create_user('staff', password='x', is_staff=True)
        self.player = User.objects.create_user('player', password='x')

    def test_only_staff(self):
        with patch('jizz.views.collect_more_photos') as collect:
            self.assertIn(self.client.post(self.url).status_code, (401, 403))
            self.client.force_authenticate(self.player)
            self.assertEqual(self.client.post(self.url).status_code, 403)
        collect.assert_not_called()

    def test_counts_visible_new_photos(self):
        rows = [Media(hide=False), Media(hide=True), Media(hide=False)]
        self.client.force_authenticate(self.staff)
        with patch('jizz.views.collect_more_photos', return_value=rows) as collect:
            response = self.client.post(self.url)
        self.assertEqual(response.json(), {'added': 2})
        collect.assert_called_once_with(self.species)

    def test_new_photos_of_one_species_show_despite_cached_counts(self):
        url = f'/api/media-review-species/?type=image&species={self.species.id}'
        self.client.get('/api/media-review-species/?type=image')  # fills the count cache
        Media.objects.create(species=self.species, type='image', url='https://example.com/1.jpg')
        results = self.client.get(url).json()['results']
        self.assertEqual([(r['id'], r['total_media']) for r in results], [(self.species.id, 1)])
