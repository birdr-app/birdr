from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from jizz.courses.content import course_lessons, lesson_payload, srs_key, srs_pool
from jizz.models import CourseBirdResult, Species
from media.models import Media, MediaPlumage

BIRD = {'box': 2, 'due': '2026-12-01T10:00:00+00:00', 'seen': '2026-11-30T10:00:00+00:00', 'right': 3, 'wrong': 1}


class CourseSrsApiTestCase(TestCase):
    def setUp(self):
        self.user = User.objects.create_user('learner', password='x')
        self.blackbird = Species.objects.create(id=8861, name='Eurasian Blackbird', name_latin='Turdus merula', code='eurbla')
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.url = '/api/courses/nw-europe-advanced/srs/'

    def post(self, birds):
        return self.client.post(self.url, {'birds': birds}, format='json')

    def test_signed_out_is_refused(self):
        self.assertEqual(APIClient().get(self.url).status_code, 401)

    def test_unknown_course_is_404(self):
        self.assertEqual(self.client.get('/api/courses/nope/srs/').status_code, 404)

    def test_post_stores_and_get_returns_the_state(self):
        response = self.post({'8861|adult male': BIRD})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['birds']['8861|adult male']['box'], 2)
        row = CourseBirdResult.objects.get(user=self.user)
        self.assertEqual((row.course, row.species_id, row.plumage, row.right, row.wrong), ('nw-europe-advanced', 8861, 'adult male', 3, 1))
        self.assertEqual(self.client.get(self.url).json()['birds']['8861|adult male']['right'], 3)

    def test_the_most_recently_seen_side_wins(self):
        self.post({'8861|adult male': BIRD})
        older = {**BIRD, 'box': 5, 'seen': '2026-11-29T10:00:00+00:00'}
        self.assertEqual(self.post({'8861|adult male': older}).json()['birds']['8861|adult male']['box'], 2)
        newer = {**BIRD, 'box': 0, 'seen': '2026-12-02T10:00:00+00:00'}
        self.assertEqual(self.post({'8861|adult male': newer}).json()['birds']['8861|adult male']['box'], 0)
        self.assertEqual(CourseBirdResult.objects.count(), 1)

    def test_same_bird_in_two_plumages_is_two_rows(self):
        self.post({'8861|adult male': BIRD, '8861|adult female': BIRD})
        self.assertEqual(CourseBirdResult.objects.count(), 2)

    def test_bad_input_is_refused_and_unknown_species_skipped(self):
        self.assertEqual(self.post({'8861|x': {**BIRD, 'box': 9}}).status_code, 400)
        self.assertEqual(self.post({'8861|x': {'box': 1}}).status_code, 400)
        self.assertEqual(self.post({'abc|x': BIRD}).status_code, 400)
        self.assertEqual(self.client.post(self.url, {'birds': []}, format='json').status_code, 400)
        self.assertEqual(self.post({'999999|adult': BIRD}).status_code, 200)
        self.assertFalse(CourseBirdResult.objects.exists())


class CoursePracticeBirdsTestCase(TestCase):
    def setUp(self):
        cache.clear()
        self.blackbird = Species.objects.create(id=8861, name='Eurasian Blackbird', name_latin='Turdus merula', code='eurbla')
        bird = course_lessons('uk-beginners')[0]['birds'][0]
        self.media = Media.objects.create(
            id=bird['media']['card'][0], species=self.blackbird, type='image', source='inaturalist', contributor='Jan',
            url='https://inaturalist-open-data.s3.amazonaws.com/photos/1/original.jpg',
        )
        self.plumage_text = bird['plumage']['en']

    def test_srs_key_pairs_species_and_plumage(self):
        self.assertEqual(srs_key(8861, 'adult male'), '8861|adult male')
        self.assertEqual(srs_key(8861, ''), '8861|')

    def test_pool_returns_the_birds_asked_for_with_names_and_lookalikes(self):
        pool = srs_pool('uk-beginners', [srs_key(8861, self.plumage_text), '1|nothing'], 'en')
        self.assertEqual([b['key'] for b in pool['birds']], [srs_key(8861, self.plumage_text)])
        self.assertTrue(pool['known_species'])
        self.assertTrue(pool['lookalikes'])

    def test_endpoint_is_public_and_unknown_course_is_404(self):
        response = self.client.get('/api/courses/uk-beginners/practice-birds/', {'key': srs_key(8861, self.plumage_text)})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()['birds']), 1)
        self.assertEqual(self.client.get('/api/courses/nope/practice-birds/').status_code, 404)

    def test_photos_carry_their_plumage_label(self):
        first = lesson_payload('uk-beginners', 1, 'en')['birds'][0]['images'][0]
        self.assertIsNone(first['plumage'])
        MediaPlumage.objects.create(media=self.media, sex='male', stage='adult', season='breeding', source='human')
        first = lesson_payload('uk-beginners', 1, 'en')['birds'][0]['images'][0]
        self.assertEqual(first['plumage'], {'sex': 'male', 'stage': 'adult', 'season': 'breeding', 'source': 'human'})

    def test_quiz_modes_are_passed_on_only_when_the_lesson_has_them(self):
        self.assertIsNone(lesson_payload('uk-beginners', 1, 'en')['quiz']['modes'])


class AdvancedCoursePagesTestCase(TestCase):
    def test_overview_and_practice_pages(self):
        overview = self.client.get('/site/advanced-bird-course/')
        self.assertEqual(overview.status_code, 200)
        page = overview.content.decode()
        self.assertIn('Advanced birding', page)
        self.assertIn('/site/advanced-bird-course/practice/', page)
        self.assertIn('"educationalLevel": "Advanced"', page)
        self.assertIn('Early Beta Preview', page)
        self.assertIn('action="/site/feedback/"', page)
        self.assertIn('name="topic" value="Advanced birding course (early beta preview)"', page)
        practice = self.client.get('/site/advanced-bird-course/practice/')
        self.assertEqual(practice.status_code, 200)
        text = practice.content.decode()
        self.assertIn('id="quiz-root"', text)
        self.assertIn('noindex', text)
        self.assertIn('course:nw-europe-advanced:srs', text)

    def test_lesson_pages_carry_the_beta_banner(self):
        from jizz.courses.content import course_lessons
        from jizz.marketing.course import ADVANCED_COURSE, lesson_path

        for course in (ADVANCED_COURSE, 'uk-beginners'):
            week = course_lessons(course)[0]['week']
            response = self.client.get(lesson_path(week, course), follow=True)
            self.assertEqual(response.status_code, 200)
            page = response.content.decode()
            self.assertIn('Early Beta Preview', page, course)
            self.assertIn('name="topic" value="', page, course)

    def test_beta_banner_topics_name_the_course(self):
        for url, topic in (
            ('/site/bird-course/', 'Beginners course, UK (early beta preview)'),
            ('/site/vogelcursus/', 'Beginners course, Dutch (early beta preview)'),
            ('/site/gevorderde-vogelcursus/', 'Advanced birding course, Dutch (early beta preview)'),
        ):
            page = self.client.get(url, follow=True).content.decode()
            self.assertIn('Early Beta Preview', page, url)
            self.assertIn(f'name="topic" value="{topic}"', page, url)
        self.assertIn('Deze cursus is nog in ontwikkeling', self.client.get('/site/vogelcursus/', follow=True).content.decode())

    def test_every_course_has_the_beta_banner_in_its_own_language(self):
        from jizz.marketing.course import SITES, course_overview

        for slug, site in SITES.items():
            beta = site['ui']['beta']
            self.assertEqual(beta['badge'], 'Early Beta Preview', slug)
            self.assertTrue(beta['topic'].endswith('(early beta preview)'), slug)
            self.assertEqual(beta['title'] == 'Deze cursus is nog in ontwikkeling', site['locale'] == 'nl', slug)
        self.assertTrue(all(row['beta'] for row in course_overview()))

    def test_other_languages_go_to_the_english_page_and_unknown_lessons_are_404(self):
        self.assertEqual(self.client.get('/nl/site/advanced-bird-course/').status_code, 302)
        self.assertEqual(self.client.get('/site/advanced-bird-course/lesson-99-nothing/').status_code, 404)


class CoursesOverviewTestCase(TestCase):
    def test_overview_lists_every_course_by_level(self):
        from jizz.marketing.course import COURSE_OVERVIEW, SITES

        response = self.client.get('/site/courses/')
        self.assertEqual(response.status_code, 200)
        page = response.content.decode()
        self.assertIn('Beginners courses', page)
        self.assertIn('Advanced courses', page)
        for course, _level, region, language in COURSE_OVERVIEW:
            self.assertIn(SITES[course]['ui']['h1'], page)
            self.assertIn(f'{region} · {language}', page)
        self.assertIn('name="request_country"', page)
        self.assertIn('action="/site/feedback/"', page)

    def test_english_top_menu_points_to_the_overview(self):
        page = self.client.get('/site/').content.decode()
        self.assertIn('<a href="/site/courses/">Bird courses</a>', page)
        self.assertNotIn('>Bird course</a>', page)

    def test_other_languages_go_to_the_english_overview(self):
        response = self.client.get('/nl/site/courses/')
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response['Location'], '/site/courses/')

    def test_course_request_is_stored_as_feedback(self):
        from django.core import mail
        import time

        from django.core.signing import Signer
        from jizz.models import Feedback

        with self.settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend'):
            response = self.client.post('/site/feedback/', {
                'request_country': 'Spain',
                'request_language': 'Spanish',
                'request_level': 'beginners',
                'comment': '',
                # The form must have been open for a few seconds, or it is taken for a bot.
                'started': Signer(salt='marketing-feedback').sign(str(int(time.time()) - 3)),
                'next': '/site/courses/',
                'anchor': 'request-course',
                'website': '',
            })
        self.assertEqual(response['Location'], '/site/courses/?sent=1#request-course')
        self.assertEqual(Feedback.objects.get().comment, 'Course request: beginners course for Spain in Spanish')
        self.assertEqual(len(mail.outbox), 1)

    def test_overview_api_lists_the_same_courses(self):
        from jizz.marketing.course import COURSE_OVERVIEW

        response = self.client.get('/api/courses/')
        self.assertEqual(response.status_code, 200)
        rows = response.json()['courses']
        self.assertEqual([r['course'] for r in rows], [c[0] for c in COURSE_OVERVIEW])
        first = rows[0]
        self.assertEqual(
            sorted(first), ['beta', 'course', 'href', 'language', 'lessons', 'level', 'region', 'title'],
        )
        self.assertTrue(first['href'].startswith('/'))

    def test_texts_api_gives_each_course_its_own_language(self):
        from jizz.marketing.course import COURSE_OVERVIEW

        for course, *_ in COURSE_OVERVIEW:
            response = self.client.get(f'/api/courses/{course}/texts/')
            self.assertEqual(response.status_code, 200, course)
            data = response.json()
            self.assertIn(data['locale'], ('nl', 'en', 'fr', 'lt'))
            for key in ('right', 'wrong', 'next_question', 'bird_n_of', 'back_to_course', 'look_for', 'kicker'):
                self.assertTrue(data['texts'].get(key), (course, key))
        nl = self.client.get('/api/courses/nl-beginners/texts/').json()
        self.assertEqual(nl['locale'], 'nl')
        self.assertFalse(nl['srs'])
        advanced = self.client.get('/api/courses/nw-europe-advanced/texts/').json()
        self.assertEqual(advanced['locale'], 'en')
        self.assertTrue(advanced['srs'])
        self.assertEqual(self.client.get('/api/courses/nope/texts/').status_code, 404)


class CourseStatsPageTestCase(TestCase):
    def setUp(self):
        from datetime import timedelta

        from django.contrib.auth.models import User
        from django.utils import timezone

        from jizz.models import CourseBirdResult, CourseLessonResult, Species

        now = timezone.now()
        self.a = User.objects.create_user('a', 'a@example.com', 'x')
        self.b = User.objects.create_user('b', 'b@example.com', 'x')
        for user, weeks in ((self.a, (1, 2, 3)), (self.b, (1,))):
            for week in weeks:
                CourseLessonResult.objects.create(
                    user=user, course='uk-beginners', week=week, score=8, total=10, completed_at=now - timedelta(days=1),
                )
        self.species = Species.objects.create(name='Common Gull', name_latin='Larus canus')
        for user, right, wrong in ((self.a, 3, 9), (self.b, 2, 1)):
            CourseBirdResult.objects.create(
                user=user, course='nw-europe-advanced', species=self.species, plumage='adult',
                box=1, due_at=now, last_seen=now, right=right, wrong=wrong,
            )

    def test_unfinished_players_are_split_into_stopped_and_still_going(self):
        from datetime import date, timedelta

        from django.utils import timezone

        from jizz.course_stats import STOPPED_AFTER_DAYS, course_stats_payload
        from jizz.models import CourseLessonResult

        def uk():
            payload = course_stats_payload(date.today() - timedelta(days=30), date.today())
            return next(c for c in payload['courses'] if c['course'] == 'uk-beginners')

        course = uk()
        self.assertEqual((course['still_going'], course['stopped']), (2, 0))

        long_ago = timezone.now() - timedelta(days=STOPPED_AFTER_DAYS + 1)
        CourseLessonResult.objects.filter(user=self.b).update(updated_at=long_ago)
        course = uk()
        self.assertEqual((course['still_going'], course['stopped']), (1, 1))
        self.assertEqual(
            [(s['week'], s['stopped_here'], s['going_here']) for s in course['funnel']],
            [(1, 1, 0), (2, 0, 0), (3, 0, 1)],
        )

    def test_page_counts_players_lessons_and_hardest_birds_without_naming_anyone(self):
        response = self.client.get('/data/courses/')
        self.assertEqual(response.status_code, 200)
        page = response.content.decode()
        self.assertIn('Courses', page)
        self.assertIn('Common Gull', page)
        self.assertNotIn('a@example.com', page)
        courses = {c['course']: c for c in response.context['stats']['courses']}
        uk = courses['uk-beginners']
        self.assertEqual((uk['players'], uk['lessons_completed'], uk['active_7d']), (2, 4, 2))
        self.assertEqual([(s['week'], s['players']) for s in uk['funnel']], [(1, 2), (2, 1), (3, 1)])
        self.assertEqual(uk['funnel'][1]['share'], 50.0)
        self.assertEqual(uk['average_score'], 80.0)
        advanced = courses['nw-europe-advanced']['srs']
        self.assertEqual((advanced['players'], advanced['answers']), (2, 15))
        self.assertEqual(advanced['hardest'][0]['wrong_percent'], 66.7)
        self.assertEqual(sum(response.context['stats']['series'][1]['data']), 4)
        self.assertEqual(response.context['stats']['total_players'], 2)

    def test_page_is_fine_with_no_data(self):
        from jizz.models import CourseBirdResult, CourseLessonResult

        CourseLessonResult.objects.all().delete()
        CourseBirdResult.objects.all().delete()
        response = self.client.get('/data/courses/?granularity=week')
        self.assertEqual(response.status_code, 200)
        self.assertIn('No signed-in player has completed a lesson yet.', response.content.decode())
