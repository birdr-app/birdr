"""Spam-resistant helpers for the public marketing feedback form."""

from __future__ import annotations

import time

from django.core.cache import caches
from django.core.signing import BadSignature, Signer
from django.core.validators import validate_email
from django.core.exceptions import ValidationError

_SALT = 'marketing-feedback'
_MIN_SECONDS = 1.5
_MAX_SECONDS = 60 * 60
DAILY_LIMIT = 5
_DAY = 24 * 60 * 60


def issue_started_token() -> str:
    return Signer(salt=_SALT).sign(str(int(time.time())))


def started_token_ok(token: str) -> bool:
    try:
        started = int(Signer(salt=_SALT).unsign(token or ''))
    except (BadSignature, TypeError, ValueError):
        return False
    elapsed = time.time() - started
    return _MIN_SECONDS <= elapsed <= _MAX_SECONDS


def client_ip(request) -> str:
    # nginx appends the address it saw, so only the last entry cannot be made up by the sender.
    forwarded = request.META.get('HTTP_X_FORWARDED_FOR', '')
    if forwarded:
        return forwarded.split(',')[-1].strip()[:64]
    return (request.META.get('REMOTE_ADDR') or 'unknown')[:64]


def _daily_key(request) -> str:
    return f'feedback:{time.strftime("%Y-%m-%d", time.gmtime())}:{client_ip(request)}'


def daily_limit_reached(request) -> bool:
    """One count per visitor per (UTC) day, shared by the website forms and /api/feedback/."""
    return caches['shared'].get(_daily_key(request), 0) >= DAILY_LIMIT


def count_feedback(request) -> None:
    # Not incr(): on the database cache that resets the timeout to the default five minutes.
    cache = caches['shared']
    key = _daily_key(request)
    cache.set(key, cache.get(key, 0) + 1, _DAY)


def looks_like_spam(*, website: str, token: str) -> bool:
    if (website or '').strip():
        return True
    return not started_token_ok(token)


def clean_email(value: str) -> str:
    email = (value or '').strip()
    if not email:
        return ''
    try:
        validate_email(email)
    except ValidationError:
        raise
    return email


def safe_next_path(value: str, fallback: str = '/site/') -> str:
    path = (value or '').strip() or fallback
    if path.startswith('//') or '://' in path:
        return fallback
    if not path.startswith('/'):
        return fallback
    return path.split('#')[0].split('?')[0]
