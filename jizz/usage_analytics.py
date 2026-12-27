from __future__ import annotations

import hashlib
import re
from datetime import date, datetime, timedelta
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

from django.conf import settings
from django.core.cache import caches
from django.db import connection, transaction
from django.db.models import Count
from django.utils import timezone

from jizz.api_event_labels import resolve_websocket_event_label
from jizz.client_info import normalize_app_version
from jizz.models import UsageEvent, UserProfile

# Same-site hosts we treat as “not an external referer”.
_OWN_REFERER_HOSTS = frozenset(
    {
        'birdr.pro',
        'www.birdr.pro',
        'motmot.club',
        'www.motmot.club',
        'jizz.be',
        'www.jizz.be',
        'localhost',
        '127.0.0.1',
    }
)
_UTM_KEYS = ('utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term')
REFERER_URL_MAX = 500
UTM_SOURCE_MAX = 120
UTM_MEDIUM_MAX = 120
UTM_CAMPAIGN_MAX = 180
UTM_EXTRA_MAX = 180

_PLATFORM_CHOICES = {'web', 'ios', 'android'}
_DEVICE_CHOICES = {'desktop', 'mobile', 'tablet', 'unknown'}
_EVENT_TYPE_CHOICES = {'page_view', 'feature', 'api', 'websocket'}
_COUNTRY_RE = re.compile(r'^[A-Za-z]{2}$')
# Plain alternation so it also works as a case-insensitive SQL regex (``user_agent__iregex``).
CRAWLER_UA_PATTERN = (
    r'googlebot|bingbot|slurp|duckduckbot|baiduspider|yandexbot|facebookexternalhit|'
    r'twitterbot|linkedinbot|applebot|semrush|ahrefs|mj12bot|dotbot|petalbot|'
    r'bytespider|gptbot|claudebot|ccbot|amazonbot|ia_archiver|pingdom|uptimerobot'
)
_CRAWLER_UA_RE = re.compile(CRAWLER_UA_PATTERN, re.I)


def get_client_ip(request) -> str | None:
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if x_forwarded_for:
        ip = x_forwarded_for.split(',')[0].strip()
    else:
        ip = (request.META.get('REMOTE_ADDR') or '').strip()
    return ip or None


def request_debug_meta(request) -> dict[str, str]:
    """Stored on events so staff can see proxy headers (nginx, Cloudflare)."""
    return {
        'remote_addr': (request.META.get('REMOTE_ADDR') or '')[:45],
        'x_forwarded_for': (request.META.get('HTTP_X_FORWARDED_FOR') or '')[:500],
        'cf_ipcountry': (request.META.get('HTTP_CF_IPCOUNTRY') or '')[:10],
    }


def _clip_utm(value: str | None, limit: int) -> str:
    return unquote((value or '').strip())[:limit]


def parse_referer_host(referer: str | None, *, request_host: str | None = None) -> str:
    """
    Return the external Referer hostname, or '' for missing / same-origin / unparseable.
    """
    raw = (referer or '').strip()
    if not raw:
        return ''
    try:
        parsed = urlparse(raw)
    except ValueError:
        return ''
    host = (parsed.hostname or '').lower().rstrip('.')
    if not host:
        return ''
    if host in _OWN_REFERER_HOSTS:
        return ''
    if request_host:
        own = request_host.split(':', 1)[0].lower().rstrip('.')
        if host == own or host.endswith('.' + own):
            return ''
    return host[:255]


def utm_params_from_mapping(data: Any) -> dict[str, str]:
    if not isinstance(data, dict):
        return {}
    out: dict[str, str] = {}
    for key in _UTM_KEYS:
        raw = data.get(key)
        if raw is None:
            continue
        value = _clip_utm(str(raw), UTM_CAMPAIGN_MAX if key == 'utm_campaign' else UTM_EXTRA_MAX)
        if key == 'utm_source':
            value = value[:UTM_SOURCE_MAX]
        elif key == 'utm_medium':
            value = value[:UTM_MEDIUM_MAX]
        elif key == 'utm_campaign':
            value = value[:UTM_CAMPAIGN_MAX]
        if value:
            out[key] = value
    return out


def utm_params_from_query_string(query: str | None) -> dict[str, str]:
    if not query:
        return {}
    parsed = parse_qs(query, keep_blank_values=False)
    flat = {key: (values[0] if values else '') for key, values in parsed.items()}
    return utm_params_from_mapping(flat)


def split_path_and_query(path: str | None) -> tuple[str, str]:
    raw = (path or '/').strip() or '/'
    if '?' not in raw:
        return raw, ''
    base, query = raw.split('?', 1)
    return base or '/', query


def traffic_attribution(
    *,
    referer: str | None = None,
    request_host: str | None = None,
    query_string: str | None = None,
    client_utms: dict[str, str] | None = None,
) -> dict[str, Any]:
    """
    Build referer_host + UTM fields for UsageEvent.

    Prefer explicit client UTMs, then URL query string. Store the full Referer URL
    (truncated) in metadata for debugging.
    """
    referer_url = (referer or '').strip()[:REFERER_URL_MAX]
    host = parse_referer_host(referer_url, request_host=request_host)
    utms = utm_params_from_query_string(query_string)
    # Explicit client UTMs override query-string values when present.
    for key, value in (client_utms or {}).items():
        if value:
            utms[key] = value
    return {
        'referer_host': host,
        'utm_source': utms.get('utm_source', ''),
        'utm_medium': utms.get('utm_medium', ''),
        'utm_campaign': utms.get('utm_campaign', ''),
        'traffic': {
            'referer': referer_url,
            **{key: utms[key] for key in _UTM_KEYS if utms.get(key)},
        },
    }


def traffic_attribution_from_request(
    request,
    *,
    path: str,
    client_referer: str | None = None,
    client_utms: dict[str, str] | None = None,
) -> dict[str, Any]:
    _base, path_query = split_path_and_query(path)
    query = path_query or (request.META.get('QUERY_STRING') or '')
    if not query and hasattr(request, 'GET'):
        query = request.GET.urlencode()
    referer = (client_referer or request.META.get('HTTP_REFERER') or '').strip()
    request_host = request.get_host() if hasattr(request, 'get_host') else None
    return traffic_attribution(
        referer=referer,
        request_host=request_host,
        query_string=query,
        client_utms=client_utms,
    )


def top_referer_rows(qs, *, limit: int = 20) -> list[dict[str, Any]]:
    """Aggregate external referer hosts; always include a Direct / unknown bucket when present."""
    rows = list(
        qs.exclude(referer_host='')
        .values('referer_host')
        .annotate(events=Count('id'))
        .order_by('-events', 'referer_host')[:limit]
    )
    direct = qs.filter(referer_host='').count()
    out = [
        {'referer_host': row['referer_host'], 'label': row['referer_host'], 'events': row['events']}
        for row in rows
    ]
    if direct:
        out.append({'referer_host': '', 'label': 'Direct / unknown', 'events': direct})
        out.sort(key=lambda row: (-row['events'], row['label']))
    return out


def top_utm_rows(qs, field: str, *, limit: int = 20) -> list[dict[str, Any]]:
    if field not in ('utm_source', 'utm_medium', 'utm_campaign'):
        raise ValueError(f'Unsupported UTM field: {field}')
    rows = list(
        qs.exclude(**{field: ''})
        .values(field)
        .annotate(events=Count('id'))
        .order_by('-events', field)[:limit]
    )
    return [{'value': row[field], 'events': row['events']} for row in rows]


def resolve_country_code(request, client_country: str | None = None) -> str:
    if client_country:
        code = client_country.strip().upper()[:2]
        if _COUNTRY_RE.match(code):
            return code

    cf_country = (request.META.get('HTTP_CF_IPCOUNTRY') or '').strip().upper()
    if cf_country and cf_country != 'XX' and _COUNTRY_RE.match(cf_country):
        return cf_country

    user = getattr(request, 'user', None)
    if user and user.is_authenticated:
        try:
            profile = user.profile
            code = (profile.country_id or '').strip().upper()
            if code and _COUNTRY_RE.match(code):
                return code
        except UserProfile.DoesNotExist:
            pass

    return ''


def is_crawler_user_agent(user_agent: str | None) -> bool:
    """True for common search/preview crawlers we should not count as visitors."""
    return bool(user_agent) and bool(_CRAWLER_UA_RE.search(user_agent))


_NATIVE_APP_UA_TOKENS = ('okhttp', 'dalvik', 'cfnetwork', 'darwin/')
APP_BUILD_MAX = 32
OS_VERSION_MAX = 64


def parse_device_type(user_agent: str) -> str:
    ua = (user_agent or '').lower()
    if not ua:
        return 'unknown'
    if 'ipad' in ua or 'tablet' in ua:
        return 'tablet'
    if any(
        token in ua
        for token in ('mobile', 'iphone', 'android', 'okhttp', 'dalvik')
    ):
        return 'mobile'
    return 'desktop'


def infer_platform_from_user_agent(user_agent: str) -> str:
    ua = (user_agent or '').lower()
    if any(token in ua for token in ('iphone', 'ipad', 'ios', 'cfnetwork')):
        return 'ios'
    if any(token in ua for token in ('android', 'okhttp', 'dalvik')):
        return 'android'
    return 'web'


def _header_map_get(headers: dict[str, str], *names: str) -> str:
    for name in names:
        value = (headers.get(name) or '').strip()
        if value:
            return value
    return ''


def headers_from_request(request) -> dict[str, str]:
    meta = getattr(request, 'META', None) or {}
    out: dict[str, str] = {}
    for key, value in meta.items():
        if not key.startswith('HTTP_') or not isinstance(value, str):
            continue
        header = key[5:].replace('_', '-').lower()
        out[header] = value
    return out


def headers_from_scope(scope) -> dict[str, str]:
    out: dict[str, str] = {}
    for key, value in scope.get('headers') or []:
        name = key.decode('latin1', errors='replace').lower()
        out[name] = value.decode('latin1', errors='replace')
    return out


def app_identity_from_headers(headers: dict[str, str] | None) -> dict[str, str]:
    """Read optional app identity headers. Missing values become empty strings."""
    headers = headers or {}
    platform = _header_map_get(
        headers,
        'x-platform',
        'x-birdr-platform',
        'x-birdr-device-type',
    ).strip().lower()
    if platform not in _PLATFORM_CHOICES:
        platform = ''
    return {
        'app_version': normalize_app_version(
            _header_map_get(headers, 'x-app-version', 'x-birdr-app-version')
        ),
        'app_build': _header_map_get(headers, 'x-app-build', 'x-birdr-app-build')[:APP_BUILD_MAX],
        'os_version': _header_map_get(headers, 'x-os-version', 'x-birdr-os-version')[:OS_VERSION_MAX],
        'platform': platform,
    }


def app_identity_from_mapping(data: Any) -> dict[str, str]:
    """Optional identity on websocket join payloads. Missing keys are empty."""
    if not isinstance(data, dict):
        return {'app_version': '', 'app_build': '', 'os_version': '', 'platform': ''}
    platform = str(
        data.get('platform') or data.get('device_type') or data.get('deviceType') or ''
    ).strip().lower()
    if platform not in _PLATFORM_CHOICES:
        platform = ''
    return {
        'app_version': normalize_app_version(
            data.get('app_version') or data.get('appVersion')
        ),
        'app_build': str(data.get('app_build') or data.get('appBuild') or '').strip()[:APP_BUILD_MAX],
        'os_version': str(data.get('os_version') or data.get('osVersion') or '').strip()[:OS_VERSION_MAX],
        'platform': platform,
    }


def merge_app_identity(*identities: dict[str, str]) -> dict[str, str]:
    """First non-empty value wins (headers first, then payload fallback)."""
    merged = {'app_version': '', 'app_build': '', 'os_version': '', 'platform': ''}
    for identity in identities:
        for key in merged:
            if not merged[key] and identity.get(key):
                merged[key] = identity[key]
    return merged


def resolve_device_type(user_agent: str, platform: str = '') -> str:
    """Native app traffic is never Desktop, even when UA is only okhttp."""
    ua_device = parse_device_type(user_agent)
    if platform in ('ios', 'android'):
        return 'tablet' if ua_device == 'tablet' else 'mobile'
    ua = (user_agent or '').lower()
    if any(token in ua for token in _NATIVE_APP_UA_TOKENS):
        return 'tablet' if ua_device == 'tablet' else 'mobile'
    return ua_device


def infer_platform_from_request(request) -> str:
    identity = app_identity_from_headers(headers_from_request(request))
    if identity['platform'] in _PLATFORM_CHOICES:
        return identity['platform']
    user_agent = request.META.get('HTTP_USER_AGENT') or ''
    return infer_platform_from_user_agent(user_agent)


def normalize_platform(value: str | None) -> str:
    platform = (value or 'web').strip().lower()
    return platform if platform in _PLATFORM_CHOICES else 'web'


def normalize_event_type(value: str | None) -> str:
    event_type = (value or 'page_view').strip().lower()
    return event_type if event_type in _EVENT_TYPE_CHOICES else 'page_view'


def normalize_path(value: str | None) -> str:
    path = (value or '/').strip()
    if '?' in path:
        path = path.split('?', 1)[0]
    if not path.startswith('/'):
        path = f'/{path}'
    return path[:500]


def record_usage_event(
    request,
    *,
    path: str,
    event_type: str = 'page_view',
    platform: str | None = None,
    session_key: str = '',
    country_code: str | None = None,
    metadata: dict | None = None,
    referer: str | None = None,
    utm_source: str = '',
    utm_medium: str = '',
    utm_campaign: str = '',
) -> UsageEvent:
    user_agent = (request.META.get('HTTP_USER_AGENT') or '')[:2000]
    identity = app_identity_from_headers(headers_from_request(request))
    resolved_platform = normalize_platform(
        platform or identity['platform'] or infer_platform_from_request(request)
    )
    device_type = resolve_device_type(user_agent, resolved_platform)
    user = request.user if getattr(request, 'user', None) and request.user.is_authenticated else None
    merged_metadata = dict(metadata or {})
    # Prefer dedicated kwargs; fall back to traffic keys nested in client metadata.
    client_traffic = merged_metadata.pop('traffic', None)
    if not isinstance(client_traffic, dict):
        client_traffic = {}
    client_utms = utm_params_from_mapping(
        {
            'utm_source': utm_source or client_traffic.get('utm_source') or merged_metadata.pop('utm_source', ''),
            'utm_medium': utm_medium or client_traffic.get('utm_medium') or merged_metadata.pop('utm_medium', ''),
            'utm_campaign': utm_campaign
            or client_traffic.get('utm_campaign')
            or merged_metadata.pop('utm_campaign', ''),
            'utm_content': client_traffic.get('utm_content') or merged_metadata.pop('utm_content', ''),
            'utm_term': client_traffic.get('utm_term') or merged_metadata.pop('utm_term', ''),
        }
    )
    client_referer = referer or client_traffic.get('referer') or merged_metadata.pop('referer', None)
    attribution = traffic_attribution_from_request(
        request,
        path=path,
        client_referer=client_referer,
        client_utms=client_utms,
    )
    merged_metadata['proxy'] = request_debug_meta(request)
    if attribution['traffic'].get('referer') or any(
        attribution['traffic'].get(key) for key in _UTM_KEYS
    ):
        merged_metadata['traffic'] = attribution['traffic']

    event_type_norm = normalize_event_type(event_type)
    return UsageEvent.objects.create(
        event_type=event_type_norm,
        path=normalize_path(path) if event_type_norm in ('page_view', 'feature') else path[:500],
        platform=resolved_platform,
        device_type=device_type,
        country_code=resolve_country_code(request, country_code),
        ip_address=get_client_ip(request),
        user=user,
        session_key=(session_key or '')[:64],
        user_agent=user_agent,
        app_version=identity['app_version'],
        app_build=identity['app_build'],
        os_version=identity['os_version'],
        referer_host=attribution['referer_host'],
        utm_source=attribution['utm_source'],
        utm_medium=attribution['utm_medium'],
        utm_campaign=attribution['utm_campaign'],
        metadata=merged_metadata,
    )


def _scope_header(scope, name: str) -> str:
    wanted = name.lower().encode('latin1')
    for key, value in scope.get('headers') or []:
        if key.lower() == wanted:
            return value.decode('latin1', errors='replace')
    return ''


def _scope_client_ip(scope) -> str | None:
    client = scope.get('client')
    if client:
        return client[0]
    forwarded = _scope_header(scope, 'x-forwarded-for')
    if forwarded:
        return forwarded.split(',')[0].strip() or None
    return None


def scope_debug_meta(scope) -> dict[str, str]:
    return {
        'remote_addr': (_scope_client_ip(scope) or '')[:45],
        'x_forwarded_for': (_scope_header(scope, 'x-forwarded-for') or '')[:500],
        'cf_ipcountry': (_scope_header(scope, 'cf-ipcountry') or '')[:10],
    }


def record_websocket_usage_event(
    scope,
    *,
    action: str,
    metadata: dict | None = None,
    app_version: str = '',
    app_build: str = '',
    os_version: str = '',
    platform: str = '',
) -> UsageEvent | None:
    label = resolve_websocket_event_label(action)
    if not label:
        return None

    headers = headers_from_scope(scope)
    user_agent = (headers.get('user-agent') or '')[:2000]
    identity = merge_app_identity(
        app_identity_from_headers(headers),
        {
            'app_version': normalize_app_version(app_version),
            'app_build': (app_build or '')[:APP_BUILD_MAX],
            'os_version': (os_version or '')[:OS_VERSION_MAX],
            'platform': platform if platform in _PLATFORM_CHOICES else '',
        },
    )
    resolved_platform = normalize_platform(
        identity['platform'] or infer_platform_from_user_agent(user_agent)
    )
    country = (headers.get('cf-ipcountry') or '').strip().upper()[:2]
    if country == 'XX':
        country = ''

    ws_metadata = {'action': action, **(metadata or {}), 'proxy': scope_debug_meta(scope)}

    return UsageEvent.objects.create(
        event_type='websocket',
        path=label[:500],
        platform=resolved_platform,
        device_type=resolve_device_type(user_agent, resolved_platform),
        country_code=country if _COUNTRY_RE.match(country or '') else '',
        ip_address=_scope_client_ip(scope),
        user=None,
        session_key='',
        user_agent=user_agent,
        app_version=identity['app_version'],
        app_build=identity['app_build'],
        os_version=identity['os_version'],
        metadata=ws_metadata,
    )


def default_date_range() -> tuple[date, date]:
    end = timezone.localdate()
    return end - timedelta(days=29), end


def parse_date_param(value: str | None, fallback: date) -> date:
    if not value:
        return fallback
    try:
        return date.fromisoformat(value.strip()[:10])
    except ValueError:
        return fallback


def normalize_range(start: date, end: date) -> tuple[date, date]:
    if start > end:
        start, end = end, start
    if (end - start).days > 366:
        start = end - timedelta(days=366)
    return start, end


def _filtered_queryset(
    start: date,
    end: date,
    *,
    platform: str | None = None,
    device_type: str | None = None,
    country_code: str | None = None,
    event_type: str | None = None,
    ip_address: str | None = None,
):
    start_dt = timezone.make_aware(datetime.combine(start, datetime.min.time()))
    end_dt = timezone.make_aware(datetime.combine(end, datetime.max.time()))
    qs = UsageEvent.objects.filter(created_at__gte=start_dt, created_at__lte=end_dt)

    if platform in _PLATFORM_CHOICES:
        qs = qs.filter(platform=platform)
    if device_type in _DEVICE_CHOICES:
        qs = qs.filter(device_type=device_type)
    if country_code and _COUNTRY_RE.match(country_code.upper()):
        qs = qs.filter(country_code=country_code.upper())
    if event_type in _EVENT_TYPE_CHOICES:
        qs = qs.filter(event_type=event_type)
    if ip_address:
        qs = qs.filter(ip_address=ip_address.strip())
    return qs


# Without the local MaxMind file every IP has to go through the DB cache (and ip-api on a miss),
# so only the busiest IPs are resolved; with it the whole range is resolved in memory.
IP_COUNTRY_LIMIT_WITHOUT_MMDB = 5000
IP_COUNTRY_LIVE_LOOKUPS = 10
TOP_IPS_LIMIT = 15
# Finished days summarised during a page load, at most.
LAZY_ROLLUP_DAYS = 2


def _ip_event_rows(qs, *, limit: int | None = None) -> list[dict[str, Any]]:
    rows = (
        qs.exclude(ip_address__isnull=True)
        .values('ip_address')
        .annotate(events=Count('id'))
        .order_by('-events', 'ip_address')
    )
    return list(rows[:limit] if limit else rows)


def _country_events_from_ip_rows(ip_rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Aggregate per-IP event counts by GeoIP country (same lookup path as Top IP addresses)."""
    from collections import Counter

    from jizz.ip_geo import lookup_ip_country_mmdb, lookup_ip_locations, mmdb_available

    counter: Counter[str] = Counter()
    ips = [str(row['ip_address']).strip() for row in ip_rows]

    if mmdb_available():
        # In-process lookups take microseconds, so skip the DB cache entirely.
        locations = {ip: lookup_ip_country_mmdb(ip) for ip in ips}
    else:
        locations = lookup_ip_locations(ips, max_live_lookups=IP_COUNTRY_LIVE_LOOKUPS)

    for row, ip in zip(ip_rows, ips):
        code = ((locations.get(ip) or {}).get('country_code') or '').upper()
        if code:
            counter[code] += row['events']
    return counter.most_common()


def usage_by_ip_country(qs, *, limit: int = 50) -> list[dict[str, Any]]:
    """Aggregate events by GeoIP country code (same lookup path as Top IP addresses)."""
    from jizz.ip_geo import mmdb_available

    ip_rows = _ip_event_rows(qs, limit=None if mmdb_available() else IP_COUNTRY_LIMIT_WITHOUT_MMDB)
    return [
        {'country_code': code, 'events': count}
        for code, count in _country_events_from_ip_rows(ip_rows)[:limit]
    ]


def _traffic_rollups(rows: list[dict[str, Any]]) -> dict[str, list[dict[str, Any]]]:
    """Referer and UTM tables from one set of grouped rows."""
    from collections import Counter

    referers: Counter[str] = Counter()
    sources: Counter[str] = Counter()
    mediums: Counter[str] = Counter()
    campaigns: Counter[str] = Counter()
    for row in rows:
        referers[row['referer_host']] += row['events']
        if row['utm_source']:
            sources[row['utm_source']] += row['events']
        if row['utm_medium']:
            mediums[row['utm_medium']] += row['events']
        if row['utm_campaign']:
            campaigns[row['utm_campaign']] += row['events']

    def _top(counter: Counter[str], limit: int = 20) -> list[tuple[str, int]]:
        return sorted(counter.items(), key=lambda item: (-item[1], item[0]))[:limit]

    referer_rows = [
        {'referer_host': host, 'label': host, 'events': events}
        for host, events in _top(Counter({k: v for k, v in referers.items() if k}))
    ]
    direct = referers.get('', 0)
    if direct:
        referer_rows.append({'referer_host': '', 'label': 'Direct / unknown', 'events': direct})
        referer_rows.sort(key=lambda row: (-row['events'], row['label']))

    def _utm(counter: Counter[str]) -> list[dict[str, Any]]:
        return [{'value': value, 'events': events} for value, events in _top(counter)]

    return {
        'top_referers': referer_rows,
        'top_utm_sources': _utm(sources),
        'top_utm_mediums': _utm(mediums),
        'top_utm_campaigns': _utm(campaigns),
    }


def _ranked(counter, label: str) -> list[dict[str, Any]]:
    return [
        {label: key, 'events': events}
        for key, events in sorted(counter.items(), key=lambda item: (-item[1], item[0]))
    ]


def _top_ip_rows(totals, limit: int) -> list[dict[str, Any]]:
    return [{'ip_address': ip, 'events': n} for ip, n in totals.top('ip', 'ip_address', limit)]


def _build_usage_dashboard(
    start: date,
    end: date,
    *,
    platform: str | None,
    device_type: str | None,
    country_code: str | None,
    event_type: str | None,
    ip_address: str | None,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    from jizz.games_played_stats import games_played_map_style
    from jizz.ip_geo import enrich_ip_rows, mmdb_available
    from jizz.usage_rollups import UsageTotals, build_day, missing_days

    events = _filtered_queryset(
        start,
        end,
        platform=platform,
        device_type=device_type,
        country_code=country_code,
        event_type=event_type,
        ip_address=ip_address,
    )
    filters: dict[str, str] = {}
    if platform in _PLATFORM_CHOICES:
        filters['platform'] = platform
    if device_type in _DEVICE_CHOICES:
        filters['device_type'] = device_type
    if country_code and _COUNTRY_RE.match(country_code.upper()):
        filters['country_code'] = country_code.upper()
    if event_type in _EVENT_TYPE_CHOICES:
        filters['event_type'] = event_type

    # Stored totals are not broken down per IP; that filter is served by the (ip, date) index.
    use_stored = not ip_address
    if use_stored:
        # Keeps the totals current without a cron job; a long backlog is for
        # ``manage.py build_usage_rollups``.
        for day in missing_days(start, end)[-LAZY_ROLLUP_DAYS:]:
            build_day(day)

    with transaction.atomic():
        if connection.vendor == 'postgresql':
            with connection.cursor() as cursor:
                cursor.execute("SET LOCAL work_mem = '64MB'")
        totals = UsageTotals(start, end, events, filters, use_stored=use_stored)

        series = totals.series()
        top_paths = [{'path': path, 'events': n} for path, n in totals.top('path', 'path', 20)]
        by_platform_counts, by_device_counts, by_event_type_counts = totals.breakdowns()

        if mmdb_available():
            # Stored days already hold their countries; only the live IPs need a lookup.
            countries = totals.stored_countries()
            countries.update(dict(_country_events_from_ip_rows(totals.live_ips())))
            country_events = sorted(countries.items(), key=lambda item: (-item[1], item[0]))
            ip_rows = _top_ip_rows(totals, TOP_IPS_LIMIT)
        else:
            # Without GeoIP each IP costs a cache or web lookup: only the busiest count.
            ip_rows = _top_ip_rows(totals, IP_COUNTRY_LIMIT_WITHOUT_MMDB)
            country_events = None
        unique_sessions = totals.unique_sessions()
        traffic = totals.traffic()

    if country_events is None:
        country_events = _country_events_from_ip_rows(ip_rows)
    by_country = [{'country_code': code, 'events': count} for code, count in country_events[:50]]
    top_ips = enrich_ip_rows(ip_rows[:TOP_IPS_LIMIT])

    payload = {
        'start': start.isoformat(),
        'end': end.isoformat(),
        'platform': platform or '',
        'device_type': device_type or '',
        'country_code': (country_code or '').upper(),
        'event_type': event_type or '',
        'total_events': sum(row['events'] for row in series),
        'unique_sessions': unique_sessions,
        'series': series,
        'top_paths': top_paths,
        'by_platform': _ranked(by_platform_counts, 'platform'),
        'by_device': _ranked(by_device_counts, 'device_type'),
        'by_event_type': _ranked(by_event_type_counts, 'event_type'),
        'by_country': by_country,
        'country_map': {row['country_code']: row['events'] for row in by_country},
        **_traffic_rollups(traffic),
        'map_style': games_played_map_style(),
    }
    return payload, top_ips


def _dashboard_cache_key(start, end, platform, device_type, country_code, event_type, ip_address) -> str:
    raw = '|'.join(
        str(part or '')
        for part in (start, end, platform, device_type, country_code, event_type, ip_address)
    )
    return 'usage-dashboard:' + hashlib.md5(raw.encode()).hexdigest()


def usage_dashboard(
    start: date,
    end: date,
    *,
    platform: str | None = None,
    device_type: str | None = None,
    country_code: str | None = None,
    event_type: str | None = None,
    ip_address: str | None = None,
    refresh: bool = False,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Stats payload plus Top IPs, cached for ``USAGE_STATS_CACHE_SECONDS`` (0 disables)."""
    start, end = normalize_range(start, end)
    # Shared between the gunicorn workers; the default cache is per process.
    cache = caches['shared']
    ttl = getattr(settings, 'USAGE_STATS_CACHE_SECONDS', 0)
    key = _dashboard_cache_key(start, end, platform, device_type, country_code, event_type, ip_address)
    if ttl and not refresh:
        hit = cache.get(key)
        if hit is not None:
            return hit['payload'], hit['top_ips']
    payload, top_ips = _build_usage_dashboard(
        start,
        end,
        platform=platform,
        device_type=device_type,
        country_code=country_code,
        event_type=event_type,
        ip_address=ip_address,
    )
    if ttl:
        cache.set(key, {'payload': payload, 'top_ips': top_ips}, ttl)
    return payload, top_ips


def usage_stats_payload(
    start: date,
    end: date,
    *,
    platform: str | None = None,
    device_type: str | None = None,
    country_code: str | None = None,
    event_type: str | None = None,
    ip_address: str | None = None,
    refresh: bool = False,
) -> dict[str, Any]:
    payload, _top_ips = usage_dashboard(
        start,
        end,
        platform=platform,
        device_type=device_type,
        country_code=country_code,
        event_type=event_type,
        ip_address=ip_address,
        refresh=refresh,
    )
    return payload


def usage_top_ips(qs, *, limit: int = TOP_IPS_LIMIT) -> list[dict[str, Any]]:
    from jizz.ip_geo import enrich_ip_rows

    return enrich_ip_rows(_ip_event_rows(qs, limit=limit))
