from django.core.cache import cache
from django.test import TestCase, override_settings

from jizz.marketing.sitemaps import localized_urls, pages_path_locales


@override_settings(PUBLIC_SITE_URL='https://motmot.club')
class PartnersPageTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_page_is_english_only(self):
        response = self.client.get('/site/partners/')
        self.assertEqual(response.status_code, 200)
        html = response.content.decode()
        self.assertIn('Projects you can fund', html)
        self.assertNotIn('rel="alternate" hreflang="nl"', html)
        self.assertEqual(self.client.get('/nl/site/partners/')['Location'], '/site/partners/')

    def test_footer_links_to_it(self):
        self.assertIn('href="/site/partners/"', self.client.get('/site/page/about/').content.decode())

    def test_sitemap_lists_the_english_page_only(self):
        urls = localized_urls(['/site/partners/'], 'https://motmot.club', path_locales=pages_path_locales())
        self.assertEqual(urls, ['https://motmot.club/site/partners/'])
