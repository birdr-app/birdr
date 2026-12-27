"""Which addresses we hand sign-in tokens to and put in account mails.

Anything a client sends is only used when it points at one of our own sites (or the
app's sign-in deep link). Otherwise a link to our sign-in or reset endpoint would be
enough to send a user's tokens somewhere else.
"""

from urllib.parse import urlsplit

from django.conf import settings

# birdr://auth/google and birdr://auth/apple, see mobile/src/screens/LoginScreen.tsx
APP_CALLBACK_SCHEME = 'birdr'
APP_CALLBACK_HOST = 'auth'
_LOCAL_HOSTS = ('localhost', '127.0.0.1')


def _own_hosts() -> set[str]:
    hosts = {host.lower() for host in settings.ALLOWED_HOSTS if not host.startswith(('.', '*'))}
    for name in ('SITE_URL', 'MARKETING_URL', 'OAUTH_URL'):
        hosts.add(urlsplit(getattr(settings, name, '') or '').netloc.lower())
    hosts.difference_update(('', *_LOCAL_HOSTS))
    return hosts


def _split(url):
    """The parsed URL, or None for anything browsers and Python could read differently."""
    if not isinstance(url, str) or '\\' in url or any(c <= ' ' or c == '\x7f' for c in url):
        return None
    try:
        parts = urlsplit(url)
        parts.port  # raises on a malformed port
    except ValueError:
        return None
    if '@' in parts.netloc:
        return None
    return parts


def is_own_web_url(url) -> bool:
    """https on one of our hosts; while DEBUG also a local dev server."""
    parts = _split(url)
    if parts is None:
        return False
    if settings.DEBUG and parts.scheme in ('http', 'https') and parts.hostname in _LOCAL_HOSTS:
        return True
    if parts.scheme != 'https':
        return False
    netloc = parts.netloc.lower()
    return netloc.removesuffix(':443') in _own_hosts()


def is_allowed_oauth_redirect(url) -> bool:
    parts = _split(url)
    if parts is None:
        return False
    if parts.scheme == APP_CALLBACK_SCHEME:
        return parts.netloc == APP_CALLBACK_HOST
    return is_own_web_url(url)


def web_origin_for_mail(url) -> str:
    """Origin for links in account mails: the client's if it is ours, else SITE_URL."""
    if is_own_web_url(url):
        parts = urlsplit(url)
        return f'{parts.scheme}://{parts.netloc}'
    return settings.SITE_URL.rstrip('/')
