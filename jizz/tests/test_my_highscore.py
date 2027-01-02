from django.urls import reverse

from jizz.tests.test_hiscore_rank import HiscoreRankTestCase


class MyHighscoreTestCase(HiscoreRankTestCase):
    """GET /api/scores/mine/?country=NL"""

    def _get(self, country='NL'):
        return self.client.get(reverse('my-highscore'), {'country': country})

    def _mine(self, score, **kwargs):
        return self._score(self._game(**kwargs), score, player=self.player)

    def test_rank_for_the_settings_played_most(self):
        pro = {'rarity': 'exceptional', 'length': 20}
        self._mine(500, **pro)
        self._mine(700, **pro)
        self._mine(9000, rarity='regular')
        self._score(self._game(**pro), 900)
        self._score(self._game(**pro), 600)

        self.assertEqual(
            self._get().json(),
            {'play_level': 'pro', 'length': 20, 'media': 'images', 'score': 700, 'rank': 2},
        )

    def test_empty_without_games_in_that_country(self):
        self._mine(500, rarity='regular')
        self.assertEqual(self._get('DE').json(), {})

    def test_empty_when_signed_out(self):
        self._mine(500, rarity='regular')
        self.client.credentials()
        self.assertEqual(self._get().json(), {})
