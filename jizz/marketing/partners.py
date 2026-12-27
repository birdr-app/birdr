"""Page for potential funders and partners. English only: trustees and grant officers read it."""

from __future__ import annotations

from datetime import date, timedelta

from django.core.cache import cache
from django.shortcuts import redirect, render
from django.utils import timezone
from django.views.decorators.http import require_GET

from jizz.games_played_stats import games_played_by_country, games_played_rows
from jizz.marketing.country_stats import confusion_pairs
from jizz.marketing.i18n import locale_from_request
from jizz.marketing.pages import SITE_HOME, base_context, site_path

PARTNERS_PATH = site_path('partners')
_IMPACT_CACHE_TTL = 24 * 60 * 60


def last_month_impact(today: date | None = None) -> dict:
    """Games, players and quiz countries of the last full calendar month, cached for a day."""
    end = (today or timezone.localdate()).replace(day=1) - timedelta(days=1)
    start = end.replace(day=1)
    cache_key = f'marketing-partners-impact:{start.isoformat()}'
    impact = cache.get(cache_key)
    if impact is None:
        row = games_played_rows(start, end, granularity='month')[0]
        countries = games_played_by_country(start, end, limit=1000)['by_country']
        impact = {
            'month': start,
            'games': row['games'],
            'players': row['players'],
            'countries': len(countries),
        }
        cache.set(cache_key, impact, _IMPACT_CACHE_TTL)
    return impact


@require_GET
def partners_page(request):
    if locale_from_request(request) != 'en':
        return redirect(PARTNERS_PATH)
    context = base_context(
        request,
        title='Funding and partnerships | Motmot',
        description=(
            'Motmot is free, open-source training for identifying birds yourself. Usage, '
            'research, roadmap and the projects open to funders and partners.'
        ),
        path=PARTNERS_PATH,
        breadcrumbs=[('Home', SITE_HOME), ('Funding and partnerships', PARTNERS_PATH)],
    )
    # One language only, so no hreflang alternates or language switcher.
    context['locale_alternates'] = []
    context['hreflang_alternates'] = []
    context['locale_default_url'] = context['canonical_url']
    context['impact'] = last_month_impact()
    context['pairs'] = confusion_pairs(limit=8)
    return render(request, 'marketing/partners.html', context)
