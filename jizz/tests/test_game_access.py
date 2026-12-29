"""Who may join, answer and steer a game (jizz/game_access.py)."""

from asgiref.sync import async_to_sync
from channels.routing import URLRouter
from channels.testing import WebsocketCommunicator
from django.test import TestCase, TransactionTestCase
from django.urls import path
from rest_framework.test import APIClient

from jizz.consumers import QuizConsumer
from jizz.models import Answer, Country, CountrySpecies, Game, Player, PlayerScore, Species
from media.models import Media


def _make_game(**kwargs):
    country, _ = Country.objects.get_or_create(code='NL', defaults={'name': 'Netherlands'})
    for i in range(6):
        species, _ = Species.objects.get_or_create(
            code=f'GA{i}', defaults={'name': f'Bird {i}', 'name_latin': f'Avis {i}'},
        )
        CountrySpecies.objects.get_or_create(country=country, species=species, defaults={'status': 'native'})
        Media.objects.get_or_create(species=species, type='image', url=f'https://x.example/{i}.jpg', source='test')
    host = Player.objects.create(name='Host', language='en')
    fields = {'country': country, 'level': 'beginner', 'length': 3, 'media': 'images', 'host': host}
    game = Game.objects.create(**{**fields, **kwargs})
    PlayerScore.objects.create(player=host, game=game)
    return game, host


class AnswerAccessTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()

    def _answer(self, player, question, species_id=None):
        return self.client.post(
            '/api/answer/',
            {'player_token': player.token, 'question_id': question.id,
             'answer_id': species_id or question.species_id},
            format='json',
        )

    def _member(self, game, name='Friend'):
        player = Player.objects.create(name=name, language='en')
        PlayerScore.objects.create(player=player, game=game)
        return player

    def test_outsider_cannot_answer_join_or_close_the_round(self):
        for multiplayer in (False, True):
            with self.subTest(multiplayer=multiplayer):
                game, _ = _make_game(multiplayer=multiplayer)
                question = game.add_question()
                outsider = Player.objects.create(name='Outsider', language='en')
                self.assertEqual(self._answer(outsider, question).status_code, 403)
                self.assertFalse(PlayerScore.objects.filter(player=outsider, game=game).exists())
                question.refresh_from_db()
                self.assertFalse(question.done)

    def test_only_the_host_closes_the_round(self):
        game, host = _make_game(multiplayer=True)
        question = game.add_question()
        self.assertEqual(self._answer(self._member(game), question).status_code, 201)
        question.refresh_from_db()
        self.assertFalse(question.done)
        self.assertEqual(self._answer(host, question).status_code, 201)
        question.refresh_from_db()
        self.assertTrue(question.done)
        self.assertEqual(game.question.sequence, 2)

    def test_late_answer_counts_for_the_last_round_only(self):
        game, host = _make_game(multiplayer=True)
        friend, slow = self._member(game), self._member(game, 'Slow')
        first = game.add_question()
        self._answer(host, first)
        second = game.question
        self.assertEqual(self._answer(friend, first).status_code, 201)
        self._answer(host, second)
        self.assertEqual(self._answer(slow, first).status_code, 403)

    def test_resending_a_stored_answer_is_fine(self):
        game, host = _make_game()
        question = game.add_question()
        self._answer(host, question)
        self.assertEqual(self._answer(host, question).status_code, 201)
        self.assertEqual(Answer.objects.filter(question=question).count(), 1)

    def test_answer_must_be_one_of_the_options(self):
        game, host = _make_game()
        question = game.add_question()
        other = Species.objects.create(name='Other', name_latin='Alia', code='OTHER')
        self.assertEqual(self._answer(host, question, other.id).status_code, 403)

    def test_no_rounds_past_the_game_length(self):
        game, host = _make_game(length=2)
        game.add_question()
        for _ in range(2):
            self.assertEqual(self._answer(host, game.question).status_code, 201)
        self.assertEqual(game.questions.count(), 2)
        self.assertTrue(game.ended)


class SocketAccessTestCase(TransactionTestCase):
    application = URLRouter([path('mpg/<str:game_token>', QuizConsumer.as_asgi())])

    def _talk(self, game, *messages):
        """Send the messages on one socket and return everything that came back."""
        async def run():
            socket = WebsocketCommunicator(self.application, f'/mpg/{game.token}')
            await socket.connect()
            for message in messages:
                await socket.send_json_to(message)
            received = []
            while not await socket.receive_nothing(timeout=1):
                received.append(await socket.receive_json_from())
            await socket.disconnect()
            return received

        return async_to_sync(run)()

    def test_nothing_happens_before_joining(self):
        game, _ = _make_game(multiplayer=True)
        for action in ('start_game', 'next_question', 'end_game', 'rematch', 'submit_answer'):
            with self.subTest(action=action):
                self.assertEqual([m['action'] for m in self._talk(game, {'action': action})], ['error'])
        self.assertFalse(game.questions.exists())

    def test_guest_cannot_start_or_end(self):
        game, _ = _make_game(multiplayer=True)
        guest = Player.objects.create(name='Guest', language='en')
        join = {'action': 'join_game', 'player_token': guest.token}
        replies = self._talk(game, join, {'action': 'start_game'}, {'action': 'end_game'})
        self.assertEqual([m['action'] for m in replies].count('error'), 2)
        self.assertFalse(game.questions.exists())
        game.refresh_from_db()
        self.assertFalse(game.force_ended)

    def test_cannot_join_a_solo_or_finished_game(self):
        for fields in ({'multiplayer': False}, {'multiplayer': True, 'force_ended': True}):
            with self.subTest(**fields):
                game, _ = _make_game(**fields)
                stranger = Player.objects.create(name='Stranger', language='en')
                replies = self._talk(game, {'action': 'join_game', 'player_token': stranger.token})
                self.assertEqual([m['action'] for m in replies], ['error'])
                self.assertFalse(PlayerScore.objects.filter(player=stranger, game=game).exists())

    def test_host_can_start(self):
        game, host = _make_game(multiplayer=True)
        replies = self._talk(
            game, {'action': 'join_game', 'player_token': host.token}, {'action': 'start_game'},
        )
        self.assertIn('new_question', [m['action'] for m in replies])
