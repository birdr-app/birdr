from unittest import mock

from django.test import TestCase

from jizz.game_question_selection import _without_earlier_placement_birds
from jizz.models import Country, Game, Player, PlayerScore, Question, Species
from jizz.player_stats import completed_games_count
from jizz.serializers import GameSerializer


class PlacementGameTests(TestCase):
    def setUp(self):
        self.country, _ = Country.objects.get_or_create(code='NL', defaults={'name': 'Netherlands'})
        self.player = Player.objects.create(name='New birder')

    def _game(self, **kwargs):
        defaults = dict(
            country=self.country, level='beginner', length=4, host=self.player,
            game_type=Game.GAME_TYPE_PLACEMENT,
        )
        defaults.update(kwargs)
        return Game.objects.create(**defaults)

    def test_a_block_is_always_four_single_player_questions(self):
        serializer = GameSerializer(data={
            'country': 'NL', 'level': 'beginner', 'length': 50, 'multiplayer': True,
            'game_type': Game.GAME_TYPE_PLACEMENT,
        })
        serializer.is_valid(raise_exception=True)
        game = serializer.save(host=self.player)
        self.assertEqual((game.length, game.multiplayer), (4, False))

    def test_blocks_do_not_count_as_played_games(self):
        PlayerScore.objects.create(player=self.player, game=self._game(force_ended=True))
        self.assertEqual(completed_games_count(player=self.player), 0)

    def test_blocks_are_not_on_the_high_scores(self):
        PlayerScore.objects.create(player=self.player, game=self._game(), score=900)
        self.assertFalse(PlayerScore.hiscore_eligible().exists())

    def test_second_block_skips_birds_of_the_first(self):
        first, second = (Species.objects.create(name=n, name_latin=n, code=n) for n in ('a', 'b'))
        with mock.patch('jizz.models.Game.add_question'):
            Question.objects.create(game=self._game(), species=first)
        self.assertEqual(
            _without_earlier_placement_birds(self._game(), [first.id, second.id]), [second.id],
        )
        self.assertEqual(_without_earlier_placement_birds(self._game(), [first.id]), [first.id])
