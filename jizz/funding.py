"""Donation bar: add up what came in through the Stripe payment link."""
from datetime import datetime, timezone as dt_timezone

import requests
from django.conf import settings
from django.utils import timezone

from jizz.models import FundingGoal

FUNDING_YEAR = 2027
API = 'https://api.stripe.com/v1/'


class FundingError(Exception):
    pass


def stripe_list(path, params):
    """Every item of a Stripe list endpoint, following pagination."""
    params = {**params, 'limit': 100}
    while True:
        response = requests.get(API + path, params=params, auth=(settings.STRIPE_API_KEY, ''), timeout=30)
        if response.status_code != 200:
            raise FundingError(f'Stripe {path}: HTTP {response.status_code}')
        page = response.json()
        yield from page['data']
        if not page.get('has_more'):
            return
        params['starting_after'] = page['data'][-1]['id']


def donated_cents():
    link = next(
        (row for row in stripe_list('payment_links', {}) if row['url'] == settings.STRIPE_DONATION_LINK),
        None,
    )
    if link is None:
        raise FundingError('Donation payment link not found in this Stripe account')
    since = datetime.fromisoformat(settings.STRIPE_DONATIONS_SINCE).replace(tzinfo=dt_timezone.utc)
    sessions = stripe_list('checkout/sessions', {
        'payment_link': link['id'],
        'status': 'complete',
        'created[gte]': int(since.timestamp()),
        'expand[]': 'data.payment_intent.latest_charge',
    })
    total = 0
    for session in sessions:
        if session.get('payment_status') != 'paid' or session.get('currency') != 'eur':
            continue
        charge = (session.get('payment_intent') or {}).get('latest_charge') or {}
        total += session['amount_total'] - charge.get('amount_refunded', 0)
    return total


def sync_goal(year=FUNDING_YEAR):
    """Recount from Stripe and store it. Safe to run any number of times."""
    if not settings.STRIPE_API_KEY:
        raise FundingError('STRIPE_API_KEY is not set')
    goal = FundingGoal.objects.filter(year=year).first()
    if goal is None:
        raise FundingError(f'No funding goal for {year}')
    goal.stripe_eur = donated_cents() // 100
    goal.synced_at = timezone.now()
    goal.save(update_fields=['stripe_eur', 'synced_at'])
    return goal
