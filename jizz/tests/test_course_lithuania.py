import json
import re

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from jizz.courses.content import course_lessons, lesson_payload, lookalike_groups
from jizz.models import Species
from media.models import Media

LT = 'lt-beginners'
EN = 'lt-beginners-en'


class LithuanianCourseContentTestCase(TestCase):
    def test_every_text_has_lithuanian_and_english(self):
        def walk(value, where):
            if isinstance(value, dict):
                if 'lt' in value or 'en' in value:
                    self.assertTrue(value.get('lt'), where)
                    self.assertTrue(value.get('en'), where)
                    return
                for key, child in value.items():
                    walk(child, f'{where}.{key}')
            elif isinstance(value, list):
                for index, child in enumerate(value):
                    walk(child, f'{where}.{index}')

        lessons = course_lessons(LT)
        self.assertEqual(len(lessons), 20)
        for lesson in lessons:
            walk(lesson, f"week {lesson['week']}")

    def test_the_bold_words_are_explained_in_both_languages(self):
        for lesson in course_lessons(LT):
            for lang in ('lt', 'en'):
                bold = [
                    word.lower()
                    for bird in lesson['birds'] for line in bird['look_for']
                    for word in re.findall(r'\*\*(.+?)\*\*', line[lang])
                ]
                for word in lesson['words']:
                    term = word['term'][lang].lower()
                    stem = term[:max(4, len(term) - 2)]
                    self.assertTrue(any(b.startswith(stem) for b in bold), f"week {lesson['week']} {lang}: {term}")

    def test_english_edition_is_the_same_course_in_english(self):
        lithuanian, english = course_lessons(LT), course_lessons(EN)
        self.assertEqual(
            [[b['species_id'] for b in lesson['birds']] for lesson in lithuanian],
            [[b['species_id'] for b in lesson['birds']] for lesson in english],
        )
        self.assertEqual(lookalike_groups(LT), lookalike_groups(EN))
        self.assertEqual(lesson_payload(EN, 1, 'en')['title'], 'Your first five')
        self.assertEqual(lesson_payload(LT, 1, 'lt')['title'], 'Tavo pirmasis penketas')

    def test_birds_of_lithuania_not_of_western_europe(self):
        species = {b['species_id'] for lesson in course_lessons(LT) for b in lesson['birds']}
        self.assertIn(6986, species)  # Hooded Crow
        self.assertNotIn(6985, species)  # Carrion Crow


class LithuanianCoursePagesTestCase(TestCase):
    def setUp(self):
        cache.clear()
        bird = course_lessons(LT)[0]['birds'][0]
        species = Species.objects.create(
            id=bird['species_id'], name='Great Tit', name_latin='Parus major', code='gretit1',
        )
        for media_id in bird['media']['card']:
            Media.objects.create(
                id=media_id, species=species, type='image', source='inaturalist', contributor='Sam',
                url='https://inaturalist-open-data.s3.amazonaws.com/photos/1/original.jpg',
            )

    def test_api_serves_both_languages(self):
        client = APIClient()
        response = client.get(f'/api/courses/{LT}/lessons/1/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['birds'][0]['name'], 'Didžioji zylė')
        self.assertEqual(client.get(f'/api/courses/{LT}/lessons/1/?lang=en').json()['birds'][0]['name'], 'Great Tit')
        self.assertEqual(client.get(f'/api/courses/{EN}/lessons/1/').json()['birds'][0]['name'], 'Great Tit')

    def test_app_texts(self):
        texts = self.client.get(f'/api/courses/{LT}/texts/')
        self.assertEqual(texts.json()['texts']['back'], 'Atgal')

    def test_lithuanian_pages(self):
        response = self.client.get('/lt/site/pauksciu-kursas/')
        self.assertEqual(response.status_code, 200)
        page = response.content.decode()
        self.assertIn('Lietuvos paukščiai: kursas pradedantiesiems', page)
        self.assertIn('/lt/site/pauksciu-kursas/pamoka-1-tavo-pirmasis-penketas/', page)
        self.assertIn('Paukščių kursas</a>', page)
        lesson = self.client.get('/lt/site/pauksciu-kursas/pamoka-1-tavo-pirmasis-penketas/')
        self.assertEqual(lesson.status_code, 200)
        self.assertIn('<h2>Didžioji zylė</h2>', lesson.content.decode())
        data = json.loads(re.search(
            r'<script id="quiz-data" type="application/json">(.*?)</script>', lesson.content.decode(), re.S,
        ).group(1))
        self.assertEqual(data['week'], 1)

    def test_english_pages(self):
        response = self.client.get('/site/lithuania-bird-course/')
        self.assertEqual(response.status_code, 200)
        page = response.content.decode()
        self.assertIn('Birds of Lithuania: a bird course for beginners', page)
        self.assertIn('/site/lithuania-bird-course/lesson-1-your-first-five/', page)
        self.assertEqual(self.client.get('/site/lithuania-bird-course/lesson-1-your-first-five/').status_code, 200)

    def test_each_edition_has_one_language(self):
        response = self.client.get('/site/pauksciu-kursas/')
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response['Location'], '/lt/site/pauksciu-kursas/')
        response = self.client.get('/lt/site/lithuania-bird-course/')
        self.assertEqual(response['Location'], '/site/lithuania-bird-course/')

    def test_overview_and_sitemap(self):
        page = self.client.get('/site/courses/').content.decode()
        self.assertIn('/lt/site/pauksciu-kursas/', page)
        self.assertIn('/site/lithuania-bird-course/', page)
        xml = self.client.get('/sitemap-course.xml').content.decode()
        self.assertIn('/site/lithuania-bird-course/</loc>', xml)
        # Lithuanian is not an indexed language, so those pages stay out of the sitemap.
        self.assertNotIn('pauksciu-kursas', xml)
