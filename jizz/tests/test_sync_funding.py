import hashlib
import hmac
import json
import time
from unittest.mock import patch

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings

from jizz.models import FundingGoal

LINK = 'https://buy.stripe.com/test'


class FakeResponse:
    def __init__(self, data, has_more=False, status_code=200):
        self.status_code = status_code
        self._body = {'data': data, 'has_more': has_more}

    def json(self):
        return self._body


def session(pk, cents, refunded=0, status='paid', currency='eur'):
    return {
        'id': pk, 'amount_total': cents, 'payment_status': status, 'currency': currency,
        'payment_intent': {'latest_charge': {'amount_refunded': refunded}},
    }


@override_settings(STRIPE_API_KEY='rk_test', STRIPE_DONATION_LINK=LINK)
class SyncFundingTests(TestCase):
    def setUp(self):
        self.goal, _ = FundingGoal.objects.update_or_create(year=2027, defaults={'other_eur': 5, 'stripe_eur': 0})

    @patch('jizz.funding.requests.get')
    def test_sums_paid_donations_across_pages_minus_refunds(self, get):
        get.side_effect = [
            FakeResponse([{'id': 'plink_1', 'url': LINK}]),
            FakeResponse([session('cs_1', 1000), session('cs_2', 500, status='unpaid')], has_more=True),
            FakeResponse([session('cs_3', 2000, refunded=500), session('cs_4', 900, currency='usd')]),
        ]
        call_command('sync_funding', stdout=open('/dev/null', 'w'))
        self.goal.refresh_from_db()
        self.assertEqual(self.goal.stripe_eur, 25)
        self.assertEqual(self.goal.raised_eur, 30)
        self.assertEqual(get.call_args.kwargs['params']['starting_after'], 'cs_2')

    @patch('jizz.funding.requests.get')
    def test_stripe_error_keeps_the_old_amount(self, get):
        FundingGoal.objects.filter(pk=self.goal.pk).update(stripe_eur=40)
        get.return_value = FakeResponse([], status_code=401)
        with self.assertRaises(CommandError):
            call_command('sync_funding')
        self.goal.refresh_from_db()
        self.assertEqual(self.goal.stripe_eur, 40)


def signed(body, secret='whsec_test', age=0):
    stamp = str(int(time.time()) - age)
    digest = hmac.new(secret.encode(), f'{stamp}.{body}'.encode(), hashlib.sha256).hexdigest()
    return f't={stamp},v1={digest}'


@override_settings(STRIPE_API_KEY='rk_test', STRIPE_DONATION_LINK=LINK, STRIPE_WEBHOOK_SECRET='whsec_test')
class StripeWebhookTests(TestCase):
    url = '/api/stripe/webhook/'

    def post(self, event_type, signature=None):
        body = json.dumps({'type': event_type})
        return self.client_class(enforce_csrf_checks=True).post(
            self.url, body, content_type='application/json',
            HTTP_STRIPE_SIGNATURE=signed(body) if signature is None else signature,
        )

    @patch('jizz.funding.requests.get')
    def test_payment_event_recounts_from_stripe(self, get):
        get.side_effect = [
            FakeResponse([{'id': 'plink_1', 'url': LINK}]),
            FakeResponse([session('cs_1', 1500)]),
        ]
        self.assertEqual(self.post('checkout.session.completed').status_code, 200)
        self.assertEqual(FundingGoal.objects.get(year=2027).stripe_eur, 15)

    @patch('jizz.funding.requests.get')
    def test_bad_or_old_signature_is_rejected(self, get):
        body = json.dumps({'type': 'checkout.session.completed'})
        for signature in ('', 'nonsense', signed(body, secret='wrong'), signed(body, age=3600)):
            self.assertEqual(self.post('checkout.session.completed', signature).status_code, 400)
        get.assert_not_called()

    @patch('jizz.funding.requests.get')
    def test_other_events_are_acknowledged_without_a_recount(self, get):
        self.assertEqual(self.post('customer.created').status_code, 200)
        get.assert_not_called()

    @patch('jizz.funding.requests.get')
    def test_failed_recount_asks_stripe_to_retry(self, get):
        get.return_value = FakeResponse([], status_code=401)
        with self.assertLogs('jizz.stripe_webhook', level='ERROR'):
            self.assertEqual(self.post('charge.refunded').status_code, 500)

    @override_settings(STRIPE_WEBHOOK_SECRET='')
    def test_disabled_without_a_secret(self):
        self.assertEqual(self.post('checkout.session.completed').status_code, 503)
