"""Sign-in tokens and account mail links only go to our own addresses."""

from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.sessions.backends.db import SessionStore
from django.core import mail
from django.http import HttpResponse
from django.test import RequestFactory, SimpleTestCase, TestCase, override_settings
from rest_framework.test import APIClient

from jizz.middleware import SocialAuthRedirectUriMiddleware
from jizz.safe_redirects import is_allowed_oauth_redirect, web_origin_for_mail

OWN = override_settings(
    DEBUG=False,
    ALLOWED_HOSTS=['testserver', 'motmot.club', 'birdr.pro'],
    SITE_URL='https://motmot.club',
    MARKETING_URL='https://motmot.club',
    OAUTH_URL='https://birdr.pro',
)

FOREIGN = (
    'https://evil.example/cb',
    'http://motmot.club/login/google',
    'https://motmot.club.evil.example/',
    'https://motmot.club@evil.example/',
    'https://evil.example\\@motmot.club/',
    'https://motmot.club:8443/',
    'https://motmot.club:x/',
    '//evil.example/',
    '/login/google',
    'javascript:alert(1)',
    'birdr://evil.example/cb',
    'exp://evil.example',
    'http://localhost:3000/',
    ' https://motmot.club/',
    '',
    None,
    ['https://motmot.club'],
)


@OWN
class RedirectAllowlistTestCase(SimpleTestCase):
    def test_own_addresses(self):
        for url in (
            'https://motmot.club/login/google',
            'https://birdr.pro/login/apple',
            'https://motmot.club:443/site/?a=1',
            'birdr://auth/google',
            'birdr://auth/apple',
        ):
            with self.subTest(url=url):
                self.assertTrue(is_allowed_oauth_redirect(url))

    def test_foreign_addresses(self):
        for url in FOREIGN:
            with self.subTest(url=url):
                self.assertFalse(is_allowed_oauth_redirect(url))

    @override_settings(DEBUG=True)
    def test_local_dev_server_while_debugging(self):
        self.assertTrue(is_allowed_oauth_redirect('http://localhost:3000/login/google'))

    def test_mail_origin(self):
        self.assertEqual(web_origin_for_mail('https://birdr.pro/some/path'), 'https://birdr.pro')
        for url in ('https://evil.example', 'birdr://auth/x', None, 7):
            with self.subTest(url=url):
                self.assertEqual(web_origin_for_mail(url), 'https://motmot.club')


@OWN
class OAuthRedirectTestCase(TestCase):
    def _start(self, session, redirect_uri, backend='google-oauth2'):
        request = RequestFactory().get(f'/auth/login/{backend}/', {'redirect_uri': redirect_uri})
        request.session = session
        SocialAuthRedirectUriMiddleware(lambda r: HttpResponse())(request)

    def test_foreign_target_is_not_stored_and_clears_an_earlier_one(self):
        session = SessionStore()
        self._start(session, 'birdr://auth/apple', backend='apple-id')
        self.assertEqual(session['social_auth_app_callback'], 'birdr://auth/apple')
        self._start(session, 'https://evil.example/cb')
        self.assertNotIn('social_auth_redirect_uri', session)
        self.assertNotIn('social_auth_app_callback', session)

    def test_complete_view_ignores_a_foreign_redirect_uri(self):
        user = get_user_model().objects.create_user('o@example.com', 'o@example.com', 'x-pass-12345')

        def sign_in(request, backend):
            request.user = request._request.user = user

        with patch('jizz.views.social_complete', side_effect=sign_in):
            response = self.client.get(
                '/auth/complete/google-oauth2/', {'redirect_uri': 'https://evil.example/cb'},
            )
        self.assertEqual(response.status_code, 302)
        self.assertNotIn('evil.example', response['Location'])


@OWN
class AccountMailLinkTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()

    def _mail_text(self):
        message = mail.outbox[-1]
        return message.body + ''.join(content for content, _ in message.alternatives)

    def test_password_reset_ignores_a_foreign_frontend_url(self):
        get_user_model().objects.create_user('r@example.com', 'r@example.com', 'x-pass-12345')
        response = self.client.post(
            '/api/password-reset/',
            {'email': 'r@example.com', 'frontend_url': 'https://evil.example'},
            format='json',
        )
        self.assertEqual(response.status_code, 200)
        self.assertIn('https://motmot.club/reset-password/', self._mail_text())
        self.assertNotIn('evil.example', self._mail_text())

    def test_welcome_mail_ignores_a_foreign_frontend_url(self):
        response = self.client.post(
            '/api/register/',
            {
                'username': 'newbirder',
                'email': 'n@example.com',
                'password': 'x-pass-12345',
                'frontend_url': 'https://evil.example',
            },
            format='json',
        )
        self.assertEqual(response.status_code, 201)
        self.assertNotIn('evil.example', self._mail_text())
