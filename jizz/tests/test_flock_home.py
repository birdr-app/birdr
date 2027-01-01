"""The flock home page: member faces and recent activity on the detail endpoint."""

from datetime import timedelta

from django.contrib.auth.models import User
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from jizz.models import Country, Flock, FlockChallenge, FlockChallengeAttempt, FlockMembership, Game, Player


class FlockHomeTests(TestCase):
    def setUp(self):
        country, _ = Country.objects.get_or_create(code='NL', defaults={'name': 'Netherlands'})
        self.owner = User.objects.create_user('anna', password='x', first_name='Anna')
        self.member = User.objects.create_user('bram', password='x', first_name='Bram')
        self.flock = Flock.objects.create(name='Club', slug='club', owner=self.owner, default_country=country)
        FlockMembership.objects.create(flock=self.flock, user=self.owner, role=FlockMembership.ROLE_OWNER)
        FlockMembership.objects.create(flock=self.flock, user=self.member)
        self.challenge = FlockChallenge.objects.create(
            flock=self.flock, title='Week', country=country, length=20,
            status=FlockChallenge.STATUS_ACTIVE, public_token='abc',
            starts_at=timezone.now() - timedelta(days=1), ends_at=timezone.now() + timedelta(days=6),
        )

    def get(self, user):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(user).access_token}')
        return client.get(reverse('flock-detail', args=['club']))

    def score(self, user, correct, ago):
        player = Player.objects.create(name=user.username, user=user)
        game = Game.objects.create(country=self.challenge.country, host=player, length=20, level='advanced', media='images')
        FlockChallengeAttempt.objects.create(
            challenge=self.challenge, user=user, player=player, game=game, result_token=f'res{game.pk}',
            is_ranked=True, correct_count=correct, completed_at=timezone.now() - ago,
        )

    def test_faces_and_activity_newest_first(self):
        self.score(self.member, 15, timedelta(minutes=5))
        data = self.get(self.owner).json()
        self.assertEqual([f['user_id'] for f in data['faces']], [self.owner.id, self.member.id])
        self.assertIsNone(data['faces'][0]['avatar_url'])
        self.assertEqual([e['type'] for e in data['activity']].count('joined'), 2)
        scores = [e for e in data['activity'] if e['type'] == 'challenge_score']
        self.assertEqual((scores[0]['user_id'], scores[0]['correct'], scores[0]['length']), (self.member.id, 15, 20))
        self.assertEqual(data['activity'], sorted(data['activity'], key=lambda e: e['at'], reverse=True))

    def test_old_scores_and_former_members_are_left_out(self):
        self.score(self.member, 9, timedelta(days=45))
        self.assertNotIn('challenge_score', [e['type'] for e in self.get(self.owner).json()['activity']])
        FlockChallengeAttempt.objects.all().delete()  # one ranked attempt per challenge
        self.score(self.member, 12, timedelta(hours=1))
        FlockMembership.objects.filter(user=self.member).delete()
        self.assertNotIn('challenge_score', [e['type'] for e in self.get(self.owner).json()['activity']])

    def test_outsiders_see_nothing(self):
        outsider = User.objects.create_user('eve', password='x')
        self.assertEqual(self.get(outsider).status_code, 404)

    def test_standings_count_medals_of_finished_weeks_only(self):
        self.score(self.member, 15, timedelta(minutes=5))
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(self.owner).access_token}')
        url = reverse('flock-standings', args=['club'])
        self.assertEqual(client.get(url).json(), {'weeks': 0, 'rows': []})
        self.score(self.owner, 18, timedelta(minutes=4))
        self.challenge.ends_at = timezone.now() - timedelta(minutes=1)
        self.challenge.save(update_fields=['ends_at'])
        data = client.get(url).json()
        self.assertEqual(data['weeks'], 1)
        self.assertEqual([r['is_me'] for r in data['rows']], [True, False])
        self.assertEqual(
            [(r['user_id'], r['rank'], r['gold'], r['silver'], r['bronze'], r['played']) for r in data['rows']],
            [(self.owner.id, 1, 1, 0, 0, 1), (self.member.id, 2, 0, 1, 0, 1)],
        )
