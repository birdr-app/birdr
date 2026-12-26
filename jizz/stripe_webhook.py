"""Stripe tells us about a payment or refund, and the donation bar is recounted at once.

The event only triggers a recount; no amount is taken from it. So a repeated or
missed event cannot skew the total, and the sync_funding cron catches up.
"""
import hashlib
import hmac
import json
import logging
import time

import requests
from django.conf import settings
from django.http import HttpResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from jizz.funding import FundingError, sync_goal

logger = logging.getLogger(__name__)

EVENTS = {
    'checkout.session.completed',
    'checkout.session.async_payment_succeeded',
    'charge.refunded',
}
# Reject signatures older than this, so a captured request cannot be replayed later
TOLERANCE_SECONDS = 300


def signature_is_valid(payload: bytes, header: str, secret: str) -> bool:
    parts = [item.split('=', 1) for item in header.split(',') if '=' in item]
    timestamp = next((value for key, value in parts if key == 't'), '')
    if not timestamp.isdigit() or abs(time.time() - int(timestamp)) > TOLERANCE_SECONDS:
        return False
    expected = hmac.new(secret.encode(), timestamp.encode() + b'.' + payload, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected.encode(), value.encode()) for key, value in parts if key == 'v1')


@csrf_exempt
@require_POST
def stripe_webhook(request):
    secret = settings.STRIPE_WEBHOOK_SECRET
    if not secret:
        return HttpResponse(status=503)
    if not signature_is_valid(request.body, request.headers.get('Stripe-Signature', ''), secret):
        return HttpResponse(status=400)
    try:
        event_type = json.loads(request.body)['type']
    except (ValueError, KeyError, TypeError):
        return HttpResponse(status=400)
    if event_type in EVENTS:
        try:
            sync_goal()
        except (FundingError, requests.RequestException):
            logger.exception('Funding sync after Stripe event %s failed', event_type)
            return HttpResponse(status=500)  # Stripe tries again later
    return HttpResponse(status=200)
