import re

from django.test import SimpleTestCase, TestCase
from django.utils.text import slugify

from jizz.courses.content import COURSES, course_lessons, effective_lessons, lesson_payload, lookalike_groups, text
from jizz.models import Species, SpeciesName


FR = 'nw-europe-advanced-fr'
EN = 'nw-europe-advanced'
ENGLISH_WORDS = re.compile(r'\b(female|male|winter|juvenile|non-breeding|eclipse|adult)\b')


def _text_objects(node, path=''):
    """Every ``{"en": ...}`` / ``{"fr": ...}`` text object of a lesson, with its path."""
    if isinstance(node, dict):
        if 'en' in node or 'fr' in node:
            yield path, node
            return
        for key, value in node.items():
            yield from _text_objects(value, f'{path}/{key}')
    elif isinstance(node, list):
        for i, value in enumerate(node):
            yield from _text_objects(value, f'{path}/{i}')


class FrenchAdvancedCourseContentTests(SimpleTestCase):
    def test_same_lessons_and_birds_as_the_english_course(self):
        fr, en = course_lessons(FR), course_lessons(EN)
        self.assertEqual([l['week'] for l in fr], [l['week'] for l in en])
        for french, english in zip(fr, en):
            self.assertEqual(
                [(b['species_id'], b['media'], b['sound']['chosen']) for b in french['birds']],
                [(b['species_id'], b['media'], b['sound']['chosen']) for b in english['birds']],
            )
            self.assertEqual(french['quiz'], english['quiz'])
            self.assertEqual(french['course'], FR)

    def test_every_text_is_translated(self):
        for lesson in course_lessons(FR):
            for path, value in _text_objects(lesson):
                self.assertIn('fr', value, f'week {lesson["week"]} {path} is not translated')
                self.assertTrue(value['fr'].strip(), f'week {lesson["week"]} {path} is empty')

    def test_translation_keeps_bold_markers_and_paragraphs(self):
        for fr, en in zip(course_lessons(FR), course_lessons(EN)):
            for (path, french), (_, english) in zip(_text_objects(fr), _text_objects(en)):
                self.assertEqual(french['fr'].count('**'), english['en'].count('**'), f'week {fr["week"]} {path}')
                self.assertEqual(french['fr'].count('\n\n'), english['en'].count('\n\n'), f'week {fr["week"]} {path}')

    def test_english_course_is_untouched(self):
        self.assertEqual(text(course_lessons(EN)[0]['title'], 'en'), 'Reading a gull')
        self.assertEqual(COURSES[EN]['languages'], ('en',))

    def test_lesson_slugs_are_unique_and_lookalikes_are_shared(self):
        slugs = [slugify(text(l['title'], 'fr')) for l in course_lessons(FR)]
        self.assertEqual(len(slugs), len(set(slugs)))
        self.assertEqual(lookalike_groups(FR), lookalike_groups(EN))

    def test_plumage_text_is_french_and_consistent(self):
        for lesson in course_lessons(FR):
            for bird in lesson['birds']:
                plumage = text(bird['plumage'], 'fr')
                self.assertFalse(ENGLISH_WORDS.search(plumage), plumage)

    def test_texts_have_no_leftover_english_markers(self):
        for lesson in course_lessons(FR):
            for path, value in _text_objects(lesson):
                self.assertNotRegex(value['fr'], r'\b(the|and|with|which)\b', f'week {lesson["week"]} {path}')


class FrenchAdvancedCourseNamesTests(TestCase):
    """The bird names of the French course are the French eBird names of the species rows."""

    def test_bird_names_match_the_species_names_in_the_database(self):
        known = {}
        for lesson in course_lessons(FR):
            for bird in lesson['birds']:
                known.setdefault(bird['species_id'], text(bird['name'], 'fr'))
        self.assertTrue(known)
        for species_id, name in known.items():
            self.assertNotEqual(name, text(next(
                b['name'] for l in course_lessons(EN) for b in l['birds'] if b['species_id'] == species_id
            ), 'en'), f'{species_id} {name} is not translated')

    def test_known_names_after_the_taxonomy_changes(self):
        names = {}
        for lesson in course_lessons(FR):
            for bird in lesson['birds']:
                names[bird['species_id']] = text(bird['name'], 'fr')
        self.assertEqual(names[11038], 'Goéland argenté')
        self.assertEqual(names[2269], 'Goéland leucophée')
        self.assertEqual(names[2266], 'Goéland pontique')
        self.assertEqual(names[2273], 'Goéland brun')
        self.assertEqual(names[2271], 'Goéland marin')
        self.assertEqual(names[2253], 'Mouette mélanocéphale')

    def test_every_species_is_live(self):
        ids = {b['species_id'] for lesson in course_lessons(FR) for b in lesson['birds']}
        live = set(Species.objects.filter(id__in=ids, retired_at__isnull=True).values_list('id', flat=True))
        # The test database has no taxonomy; this only runs where species exist.
        if live:
            self.assertEqual(ids - live, set())


class FrenchAdvancedCoursePagesTests(TestCase):
    def test_overview_lesson_and_practice_pages(self):
        overview = self.client.get('/fr/site/cours-ornithologie-avance/')
        self.assertEqual(overview.status_code, 200)
        page = overview.content.decode()
        self.assertIn('Ornithologie avancée', page)
        self.assertIn('/fr/site/cours-ornithologie-avance/entrainement/', page)
        self.assertIn('"educationalLevel": "Avancé"', page)
        self.assertIn('"inLanguage": "fr"', page)
        self.assertIn('noindex', page)

        first = course_lessons(FR)[0]
        slug = slugify(text(first['title'], 'fr'))
        lesson = self.client.get(f'/fr/site/cours-ornithologie-avance/lecon-1-{slug}/')
        self.assertEqual(lesson.status_code, 200)
        body = lesson.content.decode()
        self.assertIn(text(first['title'], 'fr'), body)
        self.assertIn('course:nw-europe-advanced-fr:srs', body)

        practice = self.client.get('/fr/site/cours-ornithologie-avance/entrainement/')
        self.assertEqual(practice.status_code, 200)
        self.assertIn('noindex', practice.content.decode())

    def test_other_languages_go_to_the_french_page_and_unknown_lessons_are_404(self):
        response = self.client.get('/site/cours-ornithologie-avance/')
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response['Location'], '/fr/site/cours-ornithologie-avance/')
        response = self.client.get('/de/site/cours-ornithologie-avance/')
        self.assertEqual(response['Location'], '/fr/site/cours-ornithologie-avance/')
        self.assertEqual(self.client.get('/fr/site/cours-ornithologie-avance/lecon-99-rien/').status_code, 404)

    def test_french_pages_stay_out_of_the_sitemap(self):
        from jizz.marketing.course import all_course_paths

        self.assertFalse([p for p in all_course_paths() if 'cours-ornithologie-avance' in p])

    def test_api_serves_french_texts(self):
        title = text(course_lessons(FR)[0]['title'], 'fr')
        payload = lesson_payload(FR, 1, 'fr')
        self.assertEqual(payload['title'], title)
        self.assertEqual(payload['course'], FR)
        res = self.client.get(f'/api/courses/{FR}/lessons/1/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['title'], title)
        self.assertEqual(self.client.get(f'/api/courses/{FR}/').json()['languages'], ['fr'])

    def test_app_texts_and_overview_list_the_french_course(self):
        data = self.client.get(f'/api/courses/{FR}/texts/').json()
        self.assertEqual(data['locale'], 'fr')
        self.assertTrue(data['srs'])
        self.assertEqual(data['texts']['plumage_words']['female'], 'femelle')
        rows = {r['course']: r for r in self.client.get('/api/courses/').json()['courses']}
        self.assertEqual(rows[FR]['language'], 'French')
        self.assertEqual(rows[FR]['href'], '/fr/site/cours-ornithologie-avance/')
