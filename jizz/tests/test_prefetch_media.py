from concurrent.futures import ThreadPoolExecutor

from django.core.cache import cache
from django.db import connections
from django.test import TestCase, TransactionTestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from jizz.models import (
    Answer, Country, CountrySpecies, Game, Player, PlayerScore, Question,
    QuestionMediaReady, Species,
)
from jizz.question_play import load_question_for_play, serialize_question_for_play
from media.models import Media, MediaReview


class PrefetchMediaTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient()
        self.country = Country.objects.get_or_create(
            code='NL', defaults={'name': 'Netherlands'},
        )[0]
        self.player = Player.objects.create(name='Prefetch player')
        for i in range(6):
            species = Species.objects.create(
                name=f'Bird {i}', name_latin=f'Avis {i}', code=f'prefetch{i}',
            )
            CountrySpecies.objects.create(
                country=self.country, species=species,
                status='native', frequency='common',
            )
            for kind, extension in [('image', 'jpg'), ('audio', 'mp3'), ('video', 'mp4')]:
                Media.objects.create(
                    species=species, type=kind, source='wikimedia',
                    url=f'https://example.com/{i}.{extension}',
                )
        self.game = Game.objects.create(
            country=self.country, host=self.player, level='beginner',
            length=3, media='images',
        )
        self.score = PlayerScore.objects.create(game=self.game, player=self.player)
        self.question = self.game.add_question()

    def prefetch(self, question=None, player=None):
        return self.client.post(
            reverse('question-prefetch-media', args=[(question or self.question).pk]),
            {'player_token': (player or self.player).token},
            format='json',
        )

    def advance(self):
        Answer.objects.create(
            question=self.question, player_score=self.score,
            answer=self.question.species,
        )
        return self.game.add_question()

    def test_reservation_is_reused_and_only_consumed_when_advancing(self):
        original_created = self.question.created
        response = self.prefetch()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.data), {'media'})
        self.assertEqual(set(response.data['media']), {'url', 'kind'})
        self.assertEqual(self.prefetch().data, response.data)
        self.game.refresh_from_db()
        reserved = self.game.prefetched_media
        self.assertIsNotNone(reserved)
        self.assertNotEqual(reserved.species_id, self.question.species_id)
        self.assertEqual(self.game.question.pk, self.question.pk)
        self.assertEqual(self.game.progress, 1)
        self.assertFalse(self.game.ended)
        self.assertFalse(QuestionMediaReady.objects.exists())
        self.assertFalse(Answer.objects.exists())
        self.question.refresh_from_db()
        self.assertFalse(self.question.done)
        self.assertEqual(self.question.created, original_created)

        before_advance = timezone.now()
        upcoming = self.advance()
        self.assertGreaterEqual(upcoming.created, before_advance)
        self.assertEqual(upcoming.sequence, 2)
        self.assertEqual(upcoming.media_id, reserved.pk)
        self.assertEqual(upcoming.species_id, reserved.species_id)
        self.assertIn(upcoming.species_id, upcoming.options.values_list('pk', flat=True))
        data = serialize_question_for_play(load_question_for_play(upcoming.pk))
        self.assertEqual(data['images'][0]['url'], response.data['media']['url'])
        self.game.refresh_from_db()
        self.assertIsNone(self.game.prefetched_media_id)

    def test_audio_and_video_reserve_the_exact_play_url(self):
        for kind, field in [('audio', 'sounds'), ('video', 'videos')]:
            with self.subTest(kind=kind):
                game = Game.objects.create(
                    country=self.country, host=self.player, level='advanced',
                    length=3, media=kind,
                )
                score = PlayerScore.objects.create(game=game, player=self.player)
                question = game.add_question()
                response = self.prefetch(question)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.data['media']['kind'], kind)
                Answer.objects.create(
                    question=question, player_score=score, answer=question.species,
                )
                upcoming = game.add_question()
                data = serialize_question_for_play(load_question_for_play(upcoming.pk))
                self.assertEqual(data[field][0]['url'], response.data['media']['url'])

    def test_missing_or_unrelated_player_cannot_reserve_media(self):
        url = reverse('question-prefetch-media', args=[self.question.pk])
        self.assertEqual(self.client.post(url, {}, format='json').status_code, 400)
        outsider = Player.objects.create(name='Other player')
        self.assertEqual(self.prefetch(player=outsider).status_code, 403)
        self.game.refresh_from_db()
        self.assertIsNone(self.game.prefetched_media_id)

    def test_final_ended_and_stale_questions_do_not_reserve(self):
        self.game.length = 1
        self.game.save(update_fields=['length'])
        self.assertEqual(self.prefetch().data, {'media': None})
        self.game.length = 3
        self.game.save(update_fields=['length'])
        self.advance()
        self.assertEqual(self.prefetch().data, {'media': None})
        self.game.force_ended = True
        self.game.save(update_fields=['force_ended'])
        self.assertEqual(self.prefetch(self.game.question).data, {'media': None})
        self.game.refresh_from_db()
        self.assertIsNone(self.game.prefetched_media_id)

    def test_rejected_reserved_media_is_not_used(self):
        self.prefetch()
        self.game.refresh_from_db()
        rejected = self.game.prefetched_media
        MediaReview.objects.create(
            media=rejected, player=self.player, review_type=MediaReview.REJECTED,
        )
        upcoming = self.advance()
        data = serialize_question_for_play(load_question_for_play(upcoming.pk))
        self.assertNotEqual(upcoming.media_id, rejected.pk)
        self.assertNotIn(rejected.pk, [item['id'] for item in data['images']])

    def test_hidden_reservation_is_replaced_on_repeated_prefetch(self):
        self.prefetch()
        self.game.refresh_from_db()
        hidden = self.game.prefetched_media
        hidden.hide = True
        hidden.save(update_fields=['hide'])
        response = self.prefetch()
        self.assertEqual(response.status_code, 200)
        self.assertNotEqual(response.data['media']['url'], hidden.url)

    def test_pregenerated_mixed_media_uses_existing_next_question(self):
        self.game.questions_pregenerated = True
        self.game.save(update_fields=['questions_pregenerated'])
        audio = Media.objects.filter(type='audio').first()
        upcoming = Question.objects.create(
            game=self.game, species=audio.species, media=audio, sequence=2,
        )
        response = self.prefetch()
        self.assertEqual(response.data, {'media': {'url': audio.url, 'kind': 'audio'}})
        self.assertEqual(self.game.questions.count(), 2)
        self.assertEqual(self.game.question.pk, self.question.pk)
        self.game.refresh_from_db()
        self.assertIsNone(self.game.prefetched_media_id)
        upcoming.refresh_from_db()
        self.assertFalse(upcoming.done)

    def test_practice_reservation_keeps_target_and_options_in_practice_pool(self):
        pool = list(Species.objects.order_by('pk')[:2])
        self.game.game_type = Game.GAME_TYPE_PAIR_PRACTICE
        self.game.pair_species_low = pool[0]
        self.game.pair_species_high = pool[1]
        self.game.save()
        response = self.prefetch()
        self.assertEqual(response.status_code, 200)
        upcoming = self.advance()
        self.assertIn(upcoming.species, pool)
        self.assertEqual(set(upcoming.options.values_list('pk', flat=True)), {s.pk for s in pool})
        self.assertEqual(upcoming.media.url, response.data['media']['url'])

    def test_survival_can_prefetch_beyond_its_zero_fixed_length(self):
        self.game.game_type = Game.GAME_TYPE_SURVIVAL
        self.game.length = 0
        self.game.save()
        self.assertIsNotNone(self.prefetch().data['media'])
        self.assertEqual(self.game.questions.count(), 1)


class ConcurrentPrefetchMediaTests(TransactionTestCase):
    def test_concurrent_requests_share_one_reservation(self):
        cache.clear()
        self.addCleanup(cache.clear)
        country = Country.objects.get_or_create(
            code='NL', defaults={'name': 'Netherlands'},
        )[0]
        player = Player.objects.create(name='Concurrent player')
        for i in range(3):
            species = Species.objects.create(name=f'Bird {i}', code=f'conc{i}')
            CountrySpecies.objects.create(
                country=country, species=species, status='native', frequency='common',
            )
            Media.objects.create(
                species=species, type='image', url=f'https://example.com/concurrent{i}.jpg',
            )
        game = Game.objects.create(
            country=country, host=player, level='beginner', length=3,
        )
        PlayerScore.objects.create(game=game, player=player)
        question = game.add_question()
        url = reverse('question-prefetch-media', args=[question.pk])

        def reserve():
            try:
                response = APIClient().post(
                    url, {'player_token': player.token}, format='json',
                )
                return response.status_code, response.data
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as workers:
            results = list(workers.map(lambda _: reserve(), range(2)))
        self.assertEqual(results[0][0], 200)
        self.assertEqual(results[0], results[1])
        self.assertEqual(game.questions.count(), 1)
        game.refresh_from_db()
        self.assertIsNotNone(game.prefetched_media_id)
