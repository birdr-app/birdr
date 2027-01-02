from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse, HttpResponseRedirect
from django.shortcuts import render
from django.urls import path, re_path, include
from django.views.generic import RedirectView
from django.views.static import serve as serve_static
from rest_framework import routers
from rest_framework_simplejwt import views as jwt_views
from jizz.jwt_views import EmailOrUsernameTokenObtainPairView
from jizz.marketing.views import (
    bird_page,
    birds_index,
    cms_legacy_redirect,
    legacy_countries_redirect,
    update_page,
    updates_index,
    compare_page,
    compare_community,
    country_page,
    region_page,
    intent_page,
    landing,
    my_edits,
    national_league_page,
    robots_txt,
    site_feedback,
    site_logout,
    survival_page,
)
from jizz.marketing import static_pages
from jizz.marketing.partners import partners_page
from jizz.marketing.api import SpeciesDescriptionView
from jizz.marketing import sitemaps as marketing_sitemaps
from jizz.marketing import course as marketing_course
from jizz.marketing import taxa as marketing_taxa

from jizz.views import CountryDetailView, CountryViewSet, SpeciesListView, SpeciesDetailView, SpeciesBySlugView, SpeciesCoverView, GameCreateView, \
    GameDetailView, GameDetailWithAnswersByPlayerTokenView, QuestionMediaReadyView, QuestionNextMediaView, PlayerCreateView, PlayerView, PlayerLinkView, AnswerView, AnswerDetail, \
    PlayerScoreListView, MyHighscoreView, \
    PlayerStatsView, MemberStatsView, FeedbackListView, QuestionView, \
    ReactionView, \
    FamilyListView, OrderListView, SpeciesGroupListView, LanguageListView, RegisterView, ProfileView, \
    PasswordResetRequestView, PasswordResetConfirmView, OAuthCompleteView, UserGamesView, UserGameDetailView, \
    MediaListView, MediaReviewSpeciesListView, MediaReviewCollectView, MediaSourceListView, ReviewMediaView, FirstAssertionReviewView, FlagMediaView, MediaApprovalView, SpeciesReviewStatsView, GoogleLoginView, AppleLoginView, \
    PageListView, PageDetailView
from jizz.data_views import (
    data_country_challenge_leaderboard_api_view,
    data_country_challenge_leaderboard_view,
    data_courses_view,
    data_games_played_api_view,
    data_games_played_view,
    data_index_view,
    data_most_games_view,
    data_most_reviews_view,
    data_taxon_families_view,
    data_taxon_orders_view,
    data_taxon_groups_view,
)
from jizz.stripe_webhook import stripe_webhook
from jizz.update_views import (
    UpdateDetailView,
    UpdateEmailOpenTrackingView,
    UpdateEmailUnsubscribeView,
    UpdateListView,
    UpdateThumbsUpView,
)
from jizz.analytics_views import (
    UsageEventCreateView,
    staff_usage_api_view,
    staff_usage_view,
)
from jizz.quiz_mistake_views import (
    quiz_mistake_pairs_view,
    quiz_mistake_species_view,
    quiz_mistake_stats_legacy_redirect,
    staff_quiz_mistakes_redirect,
)
from jizz.birdr_journey_views import (
    BirdrJourneyView,
    BirdrJourneyDetailView,
    BirdrJourneyStartStepView,
    BirdrJourneyCompleteStepView,
    BirdrJourneyAdvanceLevelView,
    CountryChallengeLeaderboardView,
)
from jizz.checklist_views import ChecklistView
from jizz.app_version_views import AppVersionView
from jizz.courses.views import CourseDetailView, CourseLessonView, CoursePracticeBirdsView, CourseProgressView, CourseSrsView
from jizz.courses.admin_views import CourseCollectPhotosView, CourseCommonsPhotoView, CoursePhotoPickView, CoursePhotoPlumageView, CoursePhotosView, CoursePlumageBackfillView, CourseSpeciesMediaView
from jizz.trips.admin_views import TripCommonsPhotoView, TripPhotoPickView, TripPhotosView, TripSpeciesMediaView
from jizz.trips.views import TripAnswersView, TripDetailView, TripListView, TripProgressView, TripSeasonalityView
from jizz.geo_views import GeoCountryView
from jizz.practice_views import (
    GlobalTroubleSpotsView,
    StartConfusionPairPracticeView,
    StartMixupPracticeView,
    BirdsThisMonthView,
    StartMonthPracticeView,
    StartSpeciesPracticeView,
    TroubleSpotsView,
)
from jizz.league_views import (
    LeagueCelebrationsSeenView,
    LeagueCompleteView,
    LeagueCountryView,
    LeagueJoinView,
    LeagueLeaderboardView,
    LeagueLeaveView,
    LeagueMembershipView,
    LeagueOverviewView,
    LeagueStartView,
)
from jizz.survival_views import (
    SurvivalRecordView,
    SurvivalResultView,
    SurvivalScoresView,
    SurvivalStartView,
)
from jizz.daily_challenge_views import (
    FriendsListView,
    FriendRequestsListView,
    FriendRequestView,
    FriendAcceptView,
    FriendDeclineView,
    DailyChallengeCreateView,
    DailyChallengeDetailView,
    DailyChallengeInviteView,
    DailyChallengeAcceptByIdView,
    DailyChallengeDeclineView,
    DailyChallengeStartView,
    DailyChallengeRoundView,
    DailyChallengeAcceptByTokenView,
    DailyChallengeAcceptByTokenPostView,
    DeviceTokenCreateView,
    DeviceTokenDeleteView,
)
from jizz.mobile_push.views import PushRegisterView
from jizz.flock_views import (
    FlockStandingsView,
    FlockMyMembershipView,
    FlockListCreateView,
    FlockDetailView,
    FlockProgressView,
    FlockMembersView, FlockMemberStatsView,
    FlockLeaveView,
    FlockMemberDetailView,
    FlockInviteRotateView,
    FlockInvitePreviewView,
    FlockInviteJoinView,
    FlockChallengeCreateView,
    FlockChallengeDetailView,
    FlockChallengeStartView,
    FlockChallengeCompleteView,
    FlockChallengeLeaderboardView,
    FlockPublicResultView,
    flock_result_page,
    flock_result_og_image,
    flock_challenge_share_page,
    flock_challenge_history_page,
    flock_challenge_og_image,
)
from jizz.shared_game_views import (
    SharedGameListCreateView,
    SharedGameDetailView,
    SharedGamePlayView,
    SharedGameFinishView,
    SharedGameStatsView,
    SharedGameFlocksView,
)
from jizz.game_share_views import (
    GamePublicShareView,
    game_result_og_image,
    game_result_share_page,
)

router = routers.DefaultRouter()
router.register(r'countries', CountryViewSet, 'countries')


def apple_app_site_association(request):
    """iOS Universal Links: so https://motmot.club/join/* (and the old birdr.pro links) open in the app.
    Content is read from jizz/well-known/apple-app-site-association so nginx can alias to the same file."""
    import json
    from pathlib import Path
    path = Path(__file__).resolve().parent / "well-known" / "apple-app-site-association"
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    return JsonResponse(data, content_type="application/json")


def android_asset_links(request):
    """Android App Links: so https://motmot.club/join/* (and the old birdr.pro links) open in the app.
    Content is read from jizz/well-known/assetlinks.json so nginx can alias to the same file."""
    import json
    from pathlib import Path
    path = Path(__file__).resolve().parent / "well-known" / "assetlinks.json"
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    return JsonResponse(data, safe=False, content_type="application/json")


def join_challenge_redirect(request, token):
    """Try app deep link, then fall back to web app at /join/challenge/<token>/web/."""
    from jizz.services.species_cover import absolute_media_url

    fallback_url = absolute_media_url(f'/join/challenge/{token}/web/', request)
    return render(request, 'jizz/join_redirect.html', {
        'deep_link': f'birdr://join/challenge/{token}',
        'fallback_url': fallback_url,
    })


def join_flock_redirect(request, token):
    """Prefer web for new players; try the app deep link only on mobile browsers."""
    from jizz.services.species_cover import absolute_media_url
    from jizz.usage_analytics import parse_device_type

    fallback_url = absolute_media_url(f'/join/flock/{token}/web/', request)
    device = parse_device_type(request.META.get('HTTP_USER_AGENT', ''))
    if device == 'desktop':
        return HttpResponseRedirect(fallback_url)
    return render(request, 'jizz/join_redirect.html', {
        'deep_link': f'birdr://join/flock/{token}',
        'fallback_url': fallback_url,
    })


# Crawlers that fetch a link to build a chat preview; they must get the Open Graph tags, not a redirect.
LINK_PREVIEW_BOTS = (
    'whatsapp', 'facebookexternalhit', 'telegrambot', 'slackbot', 'twitterbot',
    'discordbot', 'linkedinbot', 'signal', 'skypeuripreview', 'applebot',
)


def join_shared_game_redirect(request, token, try_app=True):
    """Shared game link: link-preview tags for chat apps, then the app or the web page.

    The share link is /s/<token>/ (try_app=False): older app versions claim /join/ and the
    birdr:// scheme but cannot open shared games, so people go straight to the web page.
    New Android apps claim /s/ and never reach this view; iOS follows once /s/* is in the
    apple-app-site-association file. /join/s/<token>/ is kept as an alias that tries the app.
    """
    from jizz.models import SharedGame
    from jizz.services.species_cover import absolute_media_url
    from jizz.shared_game import share_preview
    from jizz.usage_analytics import parse_device_type

    fallback_url = absolute_media_url(f'/join/s/{token}/web/', request)
    shared_game = SharedGame.objects.select_related('owner', 'template_game__country').filter(token=token).first()
    preview = share_preview(shared_game) if shared_game else {}
    user_agent = request.META.get('HTTP_USER_AGENT', '')
    is_preview_bot = any(bot in user_agent.lower() for bot in LINK_PREVIEW_BOTS)
    if is_preview_bot:
        return render(request, 'jizz/join_redirect.html', {
            'fallback_url': fallback_url,
            'og_title': preview.get('title'),
            'og_description': preview.get('description'),
            'og_url': absolute_media_url(f'/s/{token}/', request),
        })
    if not try_app or parse_device_type(user_agent) == 'desktop':
        return HttpResponseRedirect(fallback_url)
    return render(request, 'jizz/join_redirect.html', {
        'deep_link': f'birdr://join/s/{token}',
        'fallback_url': fallback_url,
        'og_title': preview.get('title'),
        'og_description': preview.get('description'),
        'og_url': absolute_media_url(f'/s/{token}/', request),
    })


def join_game_redirect(request, token):
    """Try app deep link, then fall back to web app at /join/<token>/web/."""
    from jizz.services.species_cover import absolute_media_url

    fallback_url = absolute_media_url(f'/join/{token}/web/', request)
    return render(request, 'jizz/join_redirect.html', {
        'deep_link': f'birdr://join/{token}',
        'fallback_url': fallback_url,
    })


def open_update_redirect(request, pk):
    """Open update in the app on mobile; go straight to the website on desktop."""
    from jizz.services.species_cover import absolute_media_url
    from jizz.usage_analytics import parse_device_type

    fallback_url = absolute_media_url(f'/updates/{pk}', request)
    device = parse_device_type(request.META.get('HTTP_USER_AGENT', ''))
    if device == 'desktop':
        return HttpResponseRedirect(fallback_url)
    return render(request, 'jizz/join_redirect.html', {
        'deep_link': f'birdr://updates/{pk}',
        'fallback_url': fallback_url,
    })


def open_app_redirect(request):
    """Open Motmot home (or a mapped path) in the app on mobile; stay on web on desktop."""
    import re

    from jizz.services.species_cover import absolute_media_url
    from jizz.usage_analytics import parse_device_type

    path = (request.GET.get('path') or '/').split('?')[0]
    if not path.startswith('/'):
        path = f'/{path}'

    fallback_url = absolute_media_url(path, request)
    device = parse_device_type(request.META.get('HTTP_USER_AGENT', ''))
    if device == 'desktop':
        return HttpResponseRedirect(fallback_url)

    update_match = re.match(r'^/updates/(\d+)/?$', path)
    deep_link = f'birdr://updates/{update_match.group(1)}' if update_match else 'birdr://home'
    return render(request, 'jizz/join_redirect.html', {
        'deep_link': deep_link,
        'fallback_url': fallback_url,
    })


def _open_in_app_or_web(request, web_path, deep_link):
    """Try the app deep link on mobile; go straight to the website on desktop."""
    from jizz.services.species_cover import absolute_media_url
    from jizz.usage_analytics import parse_device_type

    fallback_url = absolute_media_url(web_path, request)
    device = parse_device_type(request.META.get('HTTP_USER_AGENT', ''))
    if device == 'desktop':
        return HttpResponseRedirect(fallback_url)
    return render(request, 'jizz/join_redirect.html', {
        'deep_link': deep_link,
        'fallback_url': fallback_url,
    })


def open_survival_redirect(request):
    """Open the Survival start screen in the app on mobile, /survival on the web."""
    return _open_in_app_or_web(request, '/survival', 'birdr://survival')


def open_league_redirect(request, country_code=None):
    """Open the National league (optionally a country's) in the app on mobile, /league on the web."""
    if country_code:
        code = country_code.upper()
        return _open_in_app_or_web(request, f'/league/{code}', f'birdr://league/{code}')
    return _open_in_app_or_web(request, '/league', 'birdr://league')


urlpatterns = [
    path('robots.txt', robots_txt, name='marketing-robots'),
    path('sitemap.xml', marketing_sitemaps.sitemap_index, name='marketing-sitemap'),
    # Same index under a second name, for Search Console, which keeps showing an old fetch
    # failure for sitemap.xml. Must come before the section pattern below.
    path('sitemap-index.xml', marketing_sitemaps.sitemap_index, name='marketing-sitemap-index'),
    path('sitemap-<slug:section>.xml', marketing_sitemaps.sitemap_section, name='marketing-sitemap-section'),
    path('site/', landing, name='marketing-landing'),
    path(
        'site/how-it-works/',
        intent_page,
        {'slug': 'how-it-works'},
        name='marketing-how-it-works',
    ),
    path(
        'site/bird-identification-quiz/',
        RedirectView.as_view(url='/play', permanent=True, query_string=True),
        name='marketing-bird-identification-quiz',
    ),
    path(
        'site/learn-bird-identification/',
        intent_page,
        {'slug': 'learn-bird-identification'},
        name='marketing-learn-bird-identification',
    ),
    path('site/countries/', intent_page, {'slug': 'countries'}, name='marketing-countries'),
    path('site/bird-quiz-by-country/', legacy_countries_redirect),
    path('site/birding-app/', intent_page, {'slug': 'birding-app'}, name='marketing-birding-app'),
    path('site/flocks/', intent_page, {'slug': 'flocks'}, name='marketing-flocks'),
    path('site/community/', intent_page, {'slug': 'community'}, name='marketing-community'),
    path('site/newsletter/', intent_page, {'slug': 'newsletter'}, name='marketing-newsletter'),
    path('site/faq/', intent_page, {'slug': 'faq'}, name='marketing-faq'),
    path('site/my-tricky-birds/', intent_page, {'slug': 'my-tricky-birds'}, name='marketing-my-tricky-birds'),
    path('site/national-league/', national_league_page, name='marketing-national-league'),
    path('site/survival/', survival_page, name='marketing-survival'),
    path('site/partners/', partners_page, name='marketing-partners'),
    path('site/courses/', marketing_course.courses_overview, name='marketing-courses'),
    path('site/vogelcursus/', marketing_course.course_index, name='marketing-course'),
    path('site/vogelcursus/les-<int:week>-<slug:slug>/', marketing_course.course_lesson, name='marketing-course-lesson'),
    path('site/bird-course/', marketing_course.course_index_uk, name='marketing-course-uk'),
    path('site/bird-course/lesson-<int:week>-<slug:slug>/', marketing_course.course_lesson_uk, name='marketing-course-uk-lesson'),
    path('site/pauksciu-kursas/', marketing_course.course_index_lt, name='marketing-course-lt'),
    path('site/pauksciu-kursas/pamoka-<int:week>-<slug:slug>/', marketing_course.course_lesson_lt, name='marketing-course-lt-lesson'),
    path('site/lithuania-bird-course/', marketing_course.course_index_lt_en, name='marketing-course-lt-en'),
    path('site/lithuania-bird-course/lesson-<int:week>-<slug:slug>/', marketing_course.course_lesson_lt_en, name='marketing-course-lt-en-lesson'),
    path('site/advanced-bird-course/', marketing_course.course_index_advanced, name='marketing-course-advanced'),
    path('site/advanced-bird-course/practice/', marketing_course.course_practice_advanced, name='marketing-course-advanced-practice'),
    path('site/advanced-bird-course/lesson-<int:week>-<slug:slug>/', marketing_course.course_lesson_advanced, name='marketing-course-advanced-lesson'),
    path('site/gevorderde-vogelcursus/', marketing_course.course_index_advanced_nl, name='marketing-course-advanced-nl'),
    path('site/gevorderde-vogelcursus/oefenen/', marketing_course.course_practice_advanced_nl, name='marketing-course-advanced-nl-practice'),
    path('site/gevorderde-vogelcursus/les-<int:week>-<slug:slug>/', marketing_course.course_lesson_advanced_nl, name='marketing-course-advanced-nl-lesson'),
    path('site/cours-ornithologie-avance/', marketing_course.course_index_advanced_fr, name='marketing-course-advanced-fr'),
    path('site/cours-ornithologie-avance/entrainement/', marketing_course.course_practice_advanced_fr, name='marketing-course-advanced-fr-practice'),
    path('site/cours-ornithologie-avance/lecon-<int:week>-<slug:slug>/', marketing_course.course_lesson_advanced_fr, name='marketing-course-advanced-fr-lesson'),
    path('site/my-edits/', my_edits, name='marketing-my-edits'),
    path('site/logout/', site_logout, name='marketing-logout'),
    path('site/countries/<slug:slug>/', country_page, name='marketing-country'),
    path('site/countries/<slug:country>/<slug:slug>/', region_page, name='marketing-region'),
    path('site/birds/', birds_index, name='marketing-birds'),
    path('site/orders/', marketing_taxa.orders_index, name='marketing-orders'),
    path('site/orders/<slug:slug>/', marketing_taxa.order_page, name='marketing-order'),
    path('site/families/', RedirectView.as_view(url='/site/orders/', permanent=True)),
    path('site/families/<slug:slug>/', marketing_taxa.family_page, name='marketing-family'),
    path('site/groups/', marketing_taxa.groups_index, name='marketing-groups'),
    path('site/groups/<slug:slug>/', marketing_taxa.group_page, name='marketing-group'),
    path('site/birds/<slug:slug>/', bird_page, name='marketing-bird'),
    path('site/compare/<slug:pair>/community/', compare_community, name='marketing-compare-community'),
    path('site/compare/<slug:pair>/', compare_page, name='marketing-compare'),
    path('site/page/', static_pages.pages_index_redirect, name='marketing-cms-index'),
    path('site/page/about/', static_pages.static_page, {'slug': 'about'}, name='marketing-about'),
    path('site/page/privacy/', static_pages.static_page, {'slug': 'privacy'}, name='marketing-privacy'),
    path('site/updates/', updates_index, name='marketing-updates'),
    path('site/updates/<int:pk>/', update_page, name='marketing-update'),
    path('site/feedback/', site_feedback, name='marketing-feedback'),
    path('site/<slug:slug>/', cms_legacy_redirect),
    path('', RedirectView.as_view(url='/site/', permanent=True, query_string=True)),
    path('how-it-works/', RedirectView.as_view(url='/site/how-it-works/', permanent=True, query_string=True)),
    path(
        'bird-identification-quiz/',
        RedirectView.as_view(url='/play', permanent=True, query_string=True),
    ),
    path(
        'learn-bird-identification/',
        RedirectView.as_view(url='/site/learn-bird-identification/', permanent=True, query_string=True),
    ),
    path('bird-quiz-by-country/', legacy_countries_redirect),
    path('birding-app/', RedirectView.as_view(url='/site/birding-app/', permanent=True, query_string=True)),
    path('flocks/', RedirectView.as_view(url='/site/flocks/', permanent=True, query_string=True)),
    path('community/', RedirectView.as_view(url='/site/community/', permanent=True, query_string=True)),
    path('newsletter/', RedirectView.as_view(url='/site/newsletter/', permanent=True, query_string=True)),
    path('faq/', RedirectView.as_view(url='/site/faq/', permanent=True, query_string=True)),
    path('my-tricky-birds/', RedirectView.as_view(url='/site/my-tricky-birds/', permanent=True, query_string=True)),
    path('national-league/', RedirectView.as_view(url='/site/national-league/', permanent=True, query_string=True)),
    path(
        'survival-mode/',
        RedirectView.as_view(url='/site/survival/', permanent=True, query_string=True),
    ),
    path(
        'countries/<slug:slug>/',
        RedirectView.as_view(url='/site/countries/%(slug)s/', permanent=True, query_string=True),
    ),
    path('birds/', RedirectView.as_view(url='/site/birds/', permanent=True, query_string=True)),
    path('birds/<slug:slug>/', RedirectView.as_view(url='/site/birds/%(slug)s/', permanent=True, query_string=True)),
    path(
        'compare/<slug:pair>/',
        RedirectView.as_view(url='/site/compare/%(pair)s/', permanent=True, query_string=True),
    ),
    path('page/', RedirectView.as_view(url='/site/page/', permanent=True, query_string=True)),
    path('page/<slug:slug>/', RedirectView.as_view(url='/site/page/%(slug)s/', permanent=True, query_string=True)),

    path('.well-known/apple-app-site-association', apple_app_site_association),
    path('.well-known/assetlinks.json', android_asset_links),

    path('join/challenge/<str:token>/', join_challenge_redirect, name='join-challenge'),
    path('join/flock/<str:token>/', join_flock_redirect, name='join-flock'),
    path('join/s/<str:token>/', join_shared_game_redirect, name='join-shared-game'),
    path('s/<str:token>/', join_shared_game_redirect, {'try_app': False}, name='shared-game-link'),
    path('join/<str:token>/', join_game_redirect, name='join-game'),
    path('flocks/results/<str:result_token>/', flock_result_page, name='flock-result-page'),
    path(
        'flocks/results/<str:result_token>/og.png',
        flock_result_og_image,
        name='flock-result-og',
    ),
    path(
        'flocks/c/<str:public_token>/history/',
        flock_challenge_history_page,
        name='flock-challenge-history',
    ),
    path(
        'flocks/c/<str:public_token>/',
        flock_challenge_share_page,
        name='flock-challenge-share',
    ),
    path(
        'flocks/c/<str:public_token>/og.png',
        flock_challenge_og_image,
        name='flock-challenge-og',
    ),
    path('g/<str:token>/', game_result_share_page, name='game-result-share'),
    path('g/<str:token>/og.png', game_result_og_image, name='game-result-og'),
    path('open/update/<int:pk>/', open_update_redirect, name='open-update'),
    path('open/app/', open_app_redirect, name='open-app'),
    path('open/survival/', open_survival_redirect, name='open-survival'),
    path('open/league/', open_league_redirect, name='open-league'),
    re_path(r'^open/league/(?P<country_code>[A-Za-z0-9-]{2,10})/$', open_league_redirect, name='open-league-country'),

    path('admin/', admin.site.urls),

    path('data/', data_index_view, name='data-index'),
    path('data/quiz-mistakes/', quiz_mistake_stats_legacy_redirect, name='data-quiz-mistakes'),
    path('data/quiz-mistakes/species/', quiz_mistake_species_view, name='data-quiz-mistake-species'),
    path('data/quiz-mistakes/pairs/', quiz_mistake_pairs_view, name='data-quiz-mistake-pairs'),
    path('data/taxons/orders/', data_taxon_orders_view, name='data-taxon-orders'),
    path('data/taxons/families/', data_taxon_families_view, name='data-taxon-families'),
    path('data/taxons/groups/', data_taxon_groups_view, name='data-taxon-groups'),
    path('data/courses/', data_courses_view, name='data-courses'),
    path('data/games-played/', data_games_played_view, name='data-games-played'),
    path('data/games-played/api/', data_games_played_api_view, name='data-games-played-api'),
    path('data/most-games/', data_most_games_view, name='data-most-games'),
    path('data/most-reviews/', data_most_reviews_view, name='data-most-reviews'),
    path(
        'data/country-challenge-leaderboard/',
        data_country_challenge_leaderboard_view,
        name='data-country-challenge-leaderboard',
    ),
    path(
        'data/country-challenge-leaderboard/api/',
        data_country_challenge_leaderboard_api_view,
        name='data-country-challenge-leaderboard-api',
    ),

    path('staff/quiz-mistakes/', staff_quiz_mistakes_redirect, name='quiz-mistake-stats'),
    path('staff/quiz-mistakes/species/', staff_quiz_mistakes_redirect, {'subpath': 'species'}, name='quiz-mistake-species'),
    path('staff/quiz-mistakes/pairs/', staff_quiz_mistakes_redirect, {'subpath': 'pairs'}, name='quiz-mistake-pairs'),
    path('staff/usage/', staff_usage_view, name='staff-usage'),
    path('staff/usage/api/', staff_usage_api_view, name='staff-usage-api'),
    re_path(r"^country/(?P<pk>\w+)/$", CountryDetailView.as_view(), name="country-detail"),
    re_path(r"^country/(?P<pk>\w+)/species$", CountryDetailView.as_view(), name="country-detail"),

    # JWT token routes must come before the social oauth2 include, so POST /token/ (username+password login) is handled by JWT, not OAuth2
    path('token/', EmailOrUsernameTokenObtainPairView.as_view(), name='token-obtain-pair'),
    path('token/refresh/', jwt_views.TokenRefreshView.as_view(), name='token-refresh'),
    path('token/', include('rest_framework_social_oauth2.urls')),
    path('auth/complete/<str:backend>/', OAuthCompleteView.as_view(), name='oauth-complete'),
    path('auth/', include('social_django.urls', namespace='social')),

    path('api/register/', RegisterView.as_view(), name='register'),
    path('api/profile/', ProfileView.as_view(), name='profile'),
    path('api/member-stats/', MemberStatsView.as_view(), name='member-stats'),
    path('api/stripe/webhook/', stripe_webhook, name='stripe-webhook'),
    path('api/analytics/event/', UsageEventCreateView.as_view(), name='analytics-event'),
    path('api/checklist/', ChecklistView.as_view(), name='checklist'),
    path('api/my-games/', UserGamesView.as_view(), name='user-games'),
    re_path(r'^api/my-games/(?P<token>[\w-]+)/$', UserGameDetailView.as_view(), name='user-game-detail'),
    path('api/password-reset/', PasswordResetRequestView.as_view(), name='password-reset-request'),
    path('api/password-reset/confirm/', PasswordResetConfirmView.as_view(), name='password-reset-confirm'),
    path('api/google-login/', GoogleLoginView.as_view(), name='google-login'),
    path('api/apple-login/', AppleLoginView.as_view(), name='apple-login'),

    path('api/', include(router.urls)),

    re_path(r"^api/languages/$", LanguageListView.as_view(), name="language-list"),
    re_path(r"^api/player/$", PlayerCreateView.as_view(), name="player-create"),
    re_path(r"^api/player/link/$", PlayerLinkView.as_view(), name="player-link"),
    re_path(r"^api/player/(?P<token>[\w-]+)/$", PlayerView.as_view(), name="player-load"),
    re_path(r"^api/player/(?P<token>[\w-]+)/stats/$", PlayerStatsView.as_view(), name="player-stats"),

    re_path(r"^api/species/$", SpeciesListView.as_view(), name="species-list"),
    path('api/species/by-slug/<slug:slug>/', SpeciesBySlugView.as_view(), name='species-by-slug'),
    re_path(r"^api/species/(?P<pk>\w+)/cover/$", SpeciesCoverView.as_view(), name="species-cover"),
    re_path(r"^api/species/(?P<pk>\w+)/$", SpeciesDetailView.as_view(), name="species-detail"),

    re_path(r"^api/games/$", GameCreateView.as_view(), name="game-list"),
    re_path(
        r"^api/games/(?P<token>[\w-]+)/share/$",
        GamePublicShareView.as_view(),
        name="game-public-share",
    ),
    re_path(
        r"^api/games/(?P<token>[\w-]+)/with-answers/$",
        GameDetailWithAnswersByPlayerTokenView.as_view(),
        name="game-detail-with-answers",
    ),
    re_path(r"^api/games/(?P<token>[\w-]+)/$", GameDetailView.as_view(), name="game-detail"),
    re_path(r"^api/species/$", SpeciesListView.as_view(), name="species-list"),

    re_path(r"^api/families/$", FamilyListView.as_view(), name="family-list"),
    re_path(r"^api/orders/$", OrderListView.as_view(), name="order-list"),
    re_path(r"^api/groups/$", SpeciesGroupListView.as_view(), name="species-group-list"),

    re_path(r"^api/games/(?P<token>[\w-]+)/question$", QuestionView.as_view(), name="game-question-detail"),
    re_path(r"^api/answer/$", AnswerView.as_view(), name="answer-create"),
    re_path(r"^api/answer/(?P<question>[\w-]+)/(?P<token>[\w-]+)$", AnswerDetail.as_view(), name="answer-detail"),


    re_path(r"^api/media/$", MediaListView.as_view(), name="media-list"),
    path('api/media/<int:pk>/approval/', MediaApprovalView.as_view(), name='media-approval'),
    re_path(r"^api/media-review-species/$", MediaReviewSpeciesListView.as_view(), name="media-review-species"),
    path('api/media-review-species/<int:species_id>/collect/', MediaReviewCollectView.as_view(), name='media-review-collect'),
    re_path(r"^api/media-sources/$", MediaSourceListView.as_view(), name="media-sources"),
    path('api/review-media/first-assertion/', FirstAssertionReviewView.as_view(), name='review-media-first-assertion'),
    re_path(r"^api/review-media/$", ReviewMediaView.as_view(), name="review-media-create"),
    re_path(r"^api/flag-media/$", FlagMediaView.as_view(), name="flag-media-create"),
    re_path(r"^api/species-review-stats/$", SpeciesReviewStatsView.as_view(), name="species-review-stats"),
    path('api/pages/', PageListView.as_view(), name='page-list'),
    path('api/pages/<slug:slug>/', PageDetailView.as_view(), name='page-detail'),
    # Not under /api/species/: nginx caches that prefix for an hour, which froze the polling.
    path('api/compare/species-description/<int:species_id>/', SpeciesDescriptionView.as_view(), name='species-description'),

    re_path(r"^api/questions/(?P<pk>\d+)/next-media/$", QuestionNextMediaView.as_view(), name="question-next-media"),
    re_path(r"^api/questions/(?P<pk>\d+)/media-ready/$", QuestionMediaReadyView.as_view(), name="question-media-ready"),
    re_path(r"^api/scores/$", PlayerScoreListView.as_view(), name="scores"),
    path("api/scores/mine/", MyHighscoreView.as_view(), name="my-highscore"),

    re_path(r"^api/feedback/$", FeedbackListView.as_view(), name="feedback"),
    path('api/app-version/', AppVersionView.as_view(), name='app-version'),
    path('api/courses/', marketing_course.courses_overview_api, name='courses-overview'),
    path('api/courses/<slug:slug>/', CourseDetailView.as_view(), name='course-detail'),
    path('api/courses/<slug:slug>/texts/', marketing_course.courses_texts_api, name='course-texts'),
    path('api/courses/<slug:slug>/progress/', CourseProgressView.as_view(), name='course-progress'),
    path('api/courses/<slug:slug>/srs/', CourseSrsView.as_view(), name='course-srs'),
    path('api/courses/<slug:slug>/practice-birds/', CoursePracticeBirdsView.as_view(), name='course-practice-birds'),
    path('api/courses/<slug:slug>/lessons/<int:week>/', CourseLessonView.as_view(), name='course-lesson'),
    path('api/courses/<slug:slug>/photos/', CoursePhotosView.as_view(), name='course-photos'),
    path('api/courses/<slug:slug>/photos/species/<int:species_id>/', CourseSpeciesMediaView.as_view(), name='course-photos-species'),
    path('api/courses/<slug:slug>/photos/species/<int:species_id>/commons/', CourseCommonsPhotoView.as_view(), name='course-photos-commons'),
    path('api/courses/<slug:slug>/photos/species/<int:species_id>/collect/', CourseCollectPhotosView.as_view(), name='course-photos-collect'),
    path('api/courses/<slug:slug>/photos/<int:week>/<int:species_id>/', CoursePhotoPickView.as_view(), name='course-photo-pick'),
    path('api/courses/<slug:slug>/photos/media/<int:media_id>/plumage/', CoursePhotoPlumageView.as_view(), name='course-photo-plumage'),
    path('api/courses/<slug:slug>/photos/plumage-backfill/', CoursePlumageBackfillView.as_view(), name='course-plumage-backfill'),
    path('api/trips/', TripListView.as_view(), name='trip-list'),
    path('api/trips/<str:country>/photos/', TripPhotosView.as_view(), name='trip-photos'),
    path('api/trips/<str:country>/photos/species/<int:species_id>/', TripSpeciesMediaView.as_view(), name='trip-photos-species'),
    path('api/trips/<str:country>/photos/species/<int:species_id>/commons/', TripCommonsPhotoView.as_view(), name='trip-photos-commons'),
    path('api/trips/<str:country>/photos/<int:species_id>/', TripPhotoPickView.as_view(), name='trip-photos-pick'),
    path('api/trips/<str:country>/', TripDetailView.as_view(), name='trip-detail'),
    path('api/trips/<str:country>/seasonality/', TripSeasonalityView.as_view(), name='trip-seasonality'),
    path('api/trips/<str:country>/progress/', TripProgressView.as_view(), name='trip-progress'),
    path('api/trips/<str:country>/answers/', TripAnswersView.as_view(), name='trip-answers'),
    path('api/geo/country/', GeoCountryView.as_view(), name='geo-country'),
    path('api/practice/trouble-spots/', TroubleSpotsView.as_view(), name='practice-trouble-spots'),
    path(
        'api/practice/trouble-spots/everyone/',
        GlobalTroubleSpotsView.as_view(),
        name='practice-trouble-spots-everyone',
    ),
    path(
        'api/practice/confusion-pair/start/',
        StartConfusionPairPracticeView.as_view(),
        name='practice-confusion-pair-start',
    ),
    path(
        'api/practice/species/start/',
        StartSpeciesPracticeView.as_view(),
        name='practice-species-start',
    ),
    path(
        'api/practice/mixup-flock/start/',
        StartMixupPracticeView.as_view(),
        name='practice-mixup-flock-start',
    ),
    path('api/practice/birds-this-month/', BirdsThisMonthView.as_view(), name='practice-birds-this-month'),
    path(
        'api/practice/birds-this-month/start/',
        StartMonthPracticeView.as_view(),
        name='practice-birds-this-month-start',
    ),
    path('api/league/', LeagueOverviewView.as_view(), name='league-overview'),
    path('api/league/attempts/<int:attempt_id>/complete/', LeagueCompleteView.as_view(), name='league-complete'),
    path('api/league/<str:code>/', LeagueCountryView.as_view(), name='league-country'),
    path('api/league/<str:code>/join/', LeagueJoinView.as_view(), name='league-join'),
    path('api/league/<str:code>/leave/', LeagueLeaveView.as_view(), name='league-leave'),
    path('api/league/<str:code>/membership/', LeagueMembershipView.as_view(), name='league-membership'),
    path('api/league/<str:code>/celebrations/seen/', LeagueCelebrationsSeenView.as_view(), name='league-celebrations-seen'),
    path('api/league/<str:code>/today/start/', LeagueStartView.as_view(), name='league-start'),
    path('api/league/<str:code>/leaderboard/', LeagueLeaderboardView.as_view(), name='league-leaderboard'),
    path('api/survival/start/', SurvivalStartView.as_view(), name='survival-start'),
    path('api/survival/record/', SurvivalRecordView.as_view(), name='survival-record'),
    path('api/survival/scores/', SurvivalScoresView.as_view(), name='survival-scores'),
    path('api/survival/<str:token>/result/', SurvivalResultView.as_view(), name='survival-result'),
    re_path(r"^api/updates/$", UpdateListView.as_view(), name="updates"),
    re_path(r"^api/updates/(?P<pk>\d+)/$", UpdateDetailView.as_view(), name="update-detail"),
    re_path(r"^api/updates/(?P<pk>\d+)/thumbs-up/$", UpdateThumbsUpView.as_view(), name="update-thumbs-up"),
    path('api/updates/email-open/<uuid:token>/', UpdateEmailOpenTrackingView.as_view(), name='update-email-open'),
    path('api/updates/unsubscribe/<uuid:token>/', UpdateEmailUnsubscribeView.as_view(), name='update-email-unsubscribe'),
    re_path(r"^api/updates/reactions/$", ReactionView.as_view(), name="reactions"),

    path('api/birdr-journey/', BirdrJourneyView.as_view(), name='birdr-journey'),
    path(
        'api/birdr-journey/leaderboard/',
        CountryChallengeLeaderboardView.as_view(),
        name='birdr-journey-leaderboard',
    ),
    path(
        'api/birdr-journey/<int:journey_id>/',
        BirdrJourneyDetailView.as_view(),
        name='birdr-journey-detail',
    ),
    path(
        'api/birdr-journey/<int:journey_id>/start-step/',
        BirdrJourneyStartStepView.as_view(),
        name='birdr-journey-start-step',
    ),
    path(
        'api/birdr-journey/<int:journey_id>/complete-step/',
        BirdrJourneyCompleteStepView.as_view(),
        name='birdr-journey-complete-step',
    ),
    path(
        'api/birdr-journey/<int:journey_id>/advance-level/',
        BirdrJourneyAdvanceLevelView.as_view(),
        name='birdr-journey-advance-level',
    ),

    # Friends
    path('api/friends/', FriendsListView.as_view(), name='friends-list'),
    path('api/friends/requests/', FriendRequestsListView.as_view(), name='friends-requests'),
    path('api/friends/request/', FriendRequestView.as_view(), name='friends-request'),
    path('api/friends/accept/<int:pk>/', FriendAcceptView.as_view(), name='friends-accept'),
    path('api/friends/decline/<int:pk>/', FriendDeclineView.as_view(), name='friends-decline'),

    # Daily challenges
    path('api/daily-challenges/', DailyChallengeCreateView.as_view(), name='daily-challenge-list-create'),
    path('api/daily-challenges/accept-by-token/', DailyChallengeAcceptByTokenPostView.as_view(), name='daily-challenge-accept-by-token'),
    re_path(r'^api/daily-challenges/accept/(?P<token>[\w-]+)/$', DailyChallengeAcceptByTokenView.as_view(), name='daily-challenge-accept-by-token-get'),
    re_path(r'^api/daily-challenges/(?P<pk>\d+)/$', DailyChallengeDetailView.as_view(), name='daily-challenge-detail'),
    path('api/daily-challenges/<int:pk>/invite/', DailyChallengeInviteView.as_view(), name='daily-challenge-invite'),
    path('api/daily-challenges/<int:pk>/accept/', DailyChallengeAcceptByIdView.as_view(), name='daily-challenge-accept'),
    path('api/daily-challenges/<int:pk>/decline/', DailyChallengeDeclineView.as_view(), name='daily-challenge-decline'),
    path('api/daily-challenges/<int:pk>/start/', DailyChallengeStartView.as_view(), name='daily-challenge-start'),
    path('api/daily-challenges/<int:pk>/rounds/<int:day>/', DailyChallengeRoundView.as_view(), name='daily-challenge-round'),

    # Shared games (play by link, own leaderboard)
    path('api/shared-games/', SharedGameListCreateView.as_view(), name='shared-game-list-create'),
    path('api/shared-games/<str:token>/', SharedGameDetailView.as_view(), name='shared-game-detail'),
    path('api/shared-games/<str:token>/play/', SharedGamePlayView.as_view(), name='shared-game-play'),
    path('api/shared-games/<str:token>/finish/', SharedGameFinishView.as_view(), name='shared-game-finish'),
    path('api/shared-games/<str:token>/stats/', SharedGameStatsView.as_view(), name='shared-game-stats'),
    path('api/shared-games/<str:token>/flocks/', SharedGameFlocksView.as_view(), name='shared-game-flocks'),

    # Flocks (Phase 1)
    path('api/flocks/', FlockListCreateView.as_view(), name='flock-list-create'),
    path('api/flocks/join/', FlockInviteJoinView.as_view(), name='flock-join'),
    path('api/flocks/invite/<str:token>/', FlockInvitePreviewView.as_view(), name='flock-invite-preview'),
    path('api/flocks/results/<str:result_token>/', FlockPublicResultView.as_view(), name='flock-public-result'),
    path('api/flocks/<slug:slug>/', FlockDetailView.as_view(), name='flock-detail'),
    path('api/flocks/<slug:slug>/standings/', FlockStandingsView.as_view(), name='flock-standings'),
    path('api/flocks/<slug:slug>/progress/', FlockProgressView.as_view(), name='flock-progress'),
    path('api/flocks/<slug:slug>/members/', FlockMembersView.as_view(), name='flock-members'),
    path(
        'api/flocks/<slug:slug>/members/<int:user_id>/stats/',
        FlockMemberStatsView.as_view(),
        name='flock-member-stats',
    ),
    path(
        'api/flocks/<slug:slug>/members/<int:user_id>/',
        FlockMemberDetailView.as_view(),
        name='flock-member-detail',
    ),
    path('api/flocks/<slug:slug>/leave/', FlockLeaveView.as_view(), name='flock-leave'),
    path('api/flocks/<slug:slug>/membership/', FlockMyMembershipView.as_view(), name='flock-my-membership'),
    path('api/flocks/<slug:slug>/invite/', FlockInviteRotateView.as_view(), name='flock-invite-rotate'),
    path('api/flocks/<slug:slug>/challenges/', FlockChallengeCreateView.as_view(), name='flock-challenge-create'),
    path(
        'api/flocks/<slug:slug>/challenges/<int:challenge_id>/',
        FlockChallengeDetailView.as_view(),
        name='flock-challenge-detail',
    ),
    path(
        'api/flocks/<slug:slug>/challenges/<int:challenge_id>/start/',
        FlockChallengeStartView.as_view(),
        name='flock-challenge-start',
    ),
    path(
        'api/flocks/<slug:slug>/challenges/<int:challenge_id>/complete/',
        FlockChallengeCompleteView.as_view(),
        name='flock-challenge-complete',
    ),
    path(
        'api/flocks/<slug:slug>/challenges/<int:challenge_id>/leaderboard/',
        FlockChallengeLeaderboardView.as_view(),
        name='flock-challenge-leaderboard',
    ),

    # Device tokens (push)
    path('api/device-tokens/', DeviceTokenCreateView.as_view(), name='device-token-create'),
    path('api/device-tokens/<int:pk>/', DeviceTokenDeleteView.as_view(), name='device-token-delete'),
    path('api/mobile/push/register/', PushRegisterView.as_view(), name='mobile-push-register'),

    # Compare app URLs
    path('api/compare/', include('compare.urls')),
]

handler404 = 'jizz.marketing.views.marketing_404'

urlpatterns += router.urls

_public = settings.BASE_DIR.parent / 'app' / 'public'
urlpatterns += [
    re_path(
        r'^(?P<path>(?:favicon\.ico|favicon-16x16\.png|favicon-32x32\.png|'
        r'apple-touch-icon\.png|android-chrome-(?:192x192|512x512)\.png|logo192\.png|logo512\.png|images/(?:stylish/)?birdr-[\w.-]+\.(?:png|gif|svg)|'
        r'images/motmot/[\w-]+\.(?:png|svg|webp)|images/newsletter/[\w-]+\.png))$',
        serve_static,
        {'document_root': str(_public)},
    ),
]

# Serve media files in development
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
