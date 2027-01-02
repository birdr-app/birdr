from django.contrib.auth.models import User
from django.core.cache import cache, caches
from django.test import TestCase
from rest_framework.test import APIClient

from jizz.models import (
    Answer, Country, CountrySpecies, Game, Player, PlayerScore, Question, RegionSpeciesMonth, Species,
)
from jizz.rematch import create_rematch_game
from jizz.services.month_birds import current_month, month_bird_ids
from media.models import Media


class BirdsThisMonthTests(TestCase):
    def setUp(self):
        cache.clear()
        caches['shared'].clear()
        self.country, _ = Country.objects.get_or_create(code='NL', defaults={'name': 'Netherlands'})
        self.user = User.objects.create_user('month', password='x')
        self.birds = []
        for i in range(6):
            bird = Species.objects.create(code=f'mon{i}', name=f'Month bird {i}', name_latin=f'Avis mensis{i}')
            CountrySpecies.objects.create(
                country=self.country, species=bird, status='native',
                frequency='vagrant' if i == 5 else 'common',
            )
            Media.objects.create(species=bird, type='image', url=f'https://example.com/{i}.jpg', source='test')
            RegionSpeciesMonth.objects.create(region_code='NL', species=bird, month=current_month(), rel_freq=1 - i / 10)
            self.birds.append(bird)
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def _know(self, bird):
        player = Player.objects.create(name='p', user=self.user)
        game = Game.objects.create(country=self.country, level='beginner', length=1, media='images', host=player)
        score = PlayerScore.objects.create(player=player, game=game)
        question = Question.objects.create(game=game, species=bird, sequence=1, number=0)
        Answer.objects.create(player_score=score, question=question, answer=bird, correct=True)

    def test_ranks_the_months_birds_without_vagrants(self):
        self.assertEqual(month_bird_ids('NL'), [b.id for b in self.birds[:5]])

    def test_counts_what_you_know(self):
        self._know(self.birds[0])
        response = self.client.get('/api/practice/birds-this-month/?country_code=nl')
        self.assertEqual(response.status_code, 200)
        self.assertEqual((response.data['total'], response.data['known']), (5, 1))

    def test_country_without_data_has_nothing(self):
        response = self.client.get('/api/practice/birds-this-month/?country_code=BE')
        self.assertEqual(response.data['total'], 0)

    def test_practice_asks_only_the_unknown_birds(self):
        self._know(self.birds[0])
        response = self.client.post('/api/practice/birds-this-month/start/', {'country_code': 'NL'}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        game = Game.objects.get(token=response.data['game']['token'])
        self.assertEqual(game.game_type, Game.GAME_TYPE_MONTH_PRACTICE)
        self.assertEqual(game.length, 4)
        self.assertEqual(set(game.mixup_species.values_list('id', flat=True)), {b.id for b in self.birds[1:5]})
        question = game.questions.get()
        self.assertIn(question.species_id, {b.id for b in self.birds[1:5]})
        self.assertEqual(question.options.count(), 4)

    def test_rematch_asks_what_is_still_unknown(self):
        response = self.client.post('/api/practice/birds-this-month/start/', {'country_code': 'NL'}, format='json')
        first = Game.objects.get(token=response.data['game']['token'])
        self.assertEqual(first.length, 5)
        self._know(self.birds[0])
        again, _ = create_rematch_game(first.token, first.host.token)
        self.assertEqual(again.length, 4)
        self.assertEqual(set(again.mixup_species.values_list('id', flat=True)), {b.id for b in self.birds[1:5]})
