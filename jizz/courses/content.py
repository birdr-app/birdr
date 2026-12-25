"""Load course lessons from JSON and turn them into what the apps show.

A lesson file holds texts per language (``{"nl": ..., "en": ...}``), species ids and the media
ids picked for each bird. ``lesson_payload`` returns the texts in one language and the media as
display URLs, plus the birds of earlier lessons the quiz may repeat.
"""

from __future__ import annotations

import copy
import json
from functools import lru_cache
from pathlib import Path

from media.display_urls import media_object_display_url

DATA_DIR = Path(__file__).resolve().parent / 'data'

# Courses the apps can open: slug -> title and the language its texts are written in.
COURSES = {
    'nl-beginners': {
        'title': {'nl': 'Vogels van Nederland', 'en': 'Birds of the Netherlands'},
        'subtitle': {
            'nl': 'Een cursus voor beginners: elke week een korte les',
            'en': 'A course for beginners: one short lesson a week',
        },
        'languages': ('nl',),
    },
    'uk-beginners': {
        'title': {'en': 'Birds of Britain'},
        'subtitle': {'en': 'A course for beginners: one short lesson a week'},
        'languages': ('en',),
    },
    'lt-beginners': {
        'title': {'lt': 'Lietuvos paukščiai', 'en': 'Birds of Lithuania'},
        'subtitle': {
            'lt': 'Kursas pradedantiesiems: kas savaitę po trumpą pamoką',
            'en': 'A course for beginners: one short lesson a week',
        },
        'languages': ('lt', 'en'),
    },
    # The English edition of the Lithuanian course. Every text of the lt-beginners files has an English
    # version already, so it needs no overlay folder: it shows the same lessons in English.
    'lt-beginners-en': {
        'title': {'en': 'Birds of Lithuania'},
        'subtitle': {'en': 'A course for beginners: one short lesson a week'},
        'languages': ('en',),
        'translation_of': 'lt-beginners',
    },
    'nw-europe-advanced': {
        'title': {'en': 'Advanced birding: North-West Europe'},
        'subtitle': {'en': 'Gulls, warblers, waders, seabirds, female ducks and strays, with lots of repetition'},
        'languages': ('en',),
    },
    # The Dutch edition of the advanced course: the same lessons, birds, photos and recordings, with the
    # texts translated (data/nw-europe-advanced-nl/lesson-NN.json holds only the translated strings).
    'nw-europe-advanced-nl': {
        'title': {'nl': 'Gevorderde vogelcursus: Noordwest-Europa'},
        'subtitle': {'nl': 'Meeuwen, zangers, steltlopers, zeevogels, vrouwtjeseenden en dwaalgasten, met veel herhaling'},
        'languages': ('nl',),
        'translation_of': 'nw-europe-advanced',
    },
    # The French edition: same overlay mechanism (data/nw-europe-advanced-fr/lesson-NN.json).
    'nw-europe-advanced-fr': {
        'title': {'fr': 'Cours d’ornithologie avancé : Europe du Nord-Ouest'},
        'subtitle': {'fr': 'Goélands, fauvettes, limicoles, oiseaux de mer, canes et égarés, avec beaucoup de révisions'},
        'languages': ('fr',),
        'translation_of': 'nw-europe-advanced',
    },
}


class LessonNotFound(Exception):
    pass


def source_course(slug: str) -> str:
    """The course whose birds, photos and recordings a course uses: itself, or the one it translates."""
    return COURSES[slug].get('translation_of', slug)


def translated_slugs(slug: str) -> list[str]:
    """Courses that are translations of this one."""
    return [other for other, meta in COURSES.items() if meta.get('translation_of') == slug]


def _set_translation(lesson: dict, path: str, value: str, lang: str) -> None:
    """Put a translated string at a path such as ``birds/3/look_for/0`` of a lesson."""
    parts = path.split('/')
    node = lesson
    for part in parts[:-1]:
        node = node[int(part)] if isinstance(node, list) else node[part]
    last = parts[-1]
    node[int(last) if isinstance(node, list) else last] = {lang: value}


def _translated_lessons(slug: str) -> list[dict]:
    """The lessons of the source course with the translated strings of ``slug`` in place of the English ones.

    A string without a translation stays English, so a half-translated lesson still works. Each string is
    stored under the course's own language (``{"nl": ...}``, ``{"fr": ...}``).
    """
    lang = COURSES[slug]['languages'][0]
    lessons = [copy.deepcopy(lesson) for lesson in course_lessons(source_course(slug))]
    by_week = {lesson['week']: lesson for lesson in lessons}
    for path in sorted((DATA_DIR / slug).glob('lesson-*.json')):
        strings = json.loads(path.read_text(encoding='utf-8'))
        lesson = by_week[int(path.stem.split('-')[1])]
        for key, value in strings.items():
            _set_translation(lesson, key, value, lang)
    for lesson in lessons:
        lesson['course'] = slug
    return lessons


@lru_cache(maxsize=None)
def course_lessons(slug: str) -> tuple[dict, ...]:
    """All lessons of a course, ordered by week."""
    if slug not in COURSES:
        raise LessonNotFound(slug)
    if 'translation_of' in COURSES[slug]:
        lessons = _translated_lessons(slug)
    else:
        folder = DATA_DIR / slug
        lessons = [json.loads(p.read_text(encoding='utf-8')) for p in sorted(folder.glob('lesson-*.json'))]
    return tuple(sorted(lessons, key=lambda lesson: lesson['week']))


@lru_cache(maxsize=None)
def lookalike_groups(slug: str) -> tuple[tuple[int, ...], ...]:
    """Groups of species that beginners mix up (data/<course>/lookalikes.json)."""
    path = DATA_DIR / source_course(slug) / 'lookalikes.json'
    if not path.exists():
        return ()
    groups = json.loads(path.read_text(encoding='utf-8')).get('groups', [])
    return tuple(tuple(g['ids']) for g in groups)


def lesson_by_week(slug: str, week: int) -> dict:
    for lesson in course_lessons(slug):
        if lesson['week'] == week:
            return lesson
    raise LessonNotFound(f'{slug} week {week}')


def photo_picks(slug: str) -> dict[tuple[int, int], dict]:
    """Photos chosen by admins, keyed by (week, species_id). A translation uses its source course's picks."""
    from jizz.models import CoursePhotoPick

    slug = source_course(slug)

    return {
        (p.week, p.species_id): {'card': p.card, 'quiz': p.quiz, 'reject': p.reject, 'done': p.done}
        for p in CoursePhotoPick.objects.filter(course=slug)
    }


def effective_lessons(slug: str) -> list[dict]:
    """The lessons with admin-chosen photos in place of the ones in the files.

    A bird with no main photo yet (marked `needs_photos` in its file until one is chosen) is left
    out, so the apps never show an empty card.
    """
    picks = photo_picks(slug)
    lessons = []
    media_by_bird = {}  # (week, species_id) -> media, for birds that reuse an earlier lesson's photos
    for lesson in course_lessons(slug):
        lesson = copy.deepcopy(lesson)
        for bird in lesson.get('birds', []):
            # A bird repeated in the same plumage (the song lesson) shows the photos chosen for it
            # in the lesson where it was taught, so they are picked only once.
            source = bird.get('photos_from_week')
            if source and (source, bird['species_id']) in media_by_bird:
                bird['media'] = copy.deepcopy(media_by_bird[(source, bird['species_id'])])
            else:
                pick = picks.get((lesson['week'], bird['species_id']))
                if pick and (pick['card'] or pick['quiz']):
                    bird['media'] = {'card': list(pick['card']), 'quiz': list(pick['quiz'])}
            media_by_bird[(lesson['week'], bird['species_id'])] = bird['media']
        lesson['birds'] = [b for b in lesson.get('birds', []) if b['media']['card']]
        lessons.append(lesson)
    return lessons


def clear_cache(slug: str) -> None:
    """Forget the cached course and lesson payloads, e.g. after photos were changed."""
    from django.core.cache import cache

    keys = []
    for course in [slug, *translated_slugs(slug)]:
        for lang in COURSES[course]['languages']:
            keys.append(f'course:{course}:{lang}')
            keys.extend(f'course:{course}:{lesson["week"]}:{lang}' for lesson in course_lessons(course))
    cache.delete_many(keys)


def text(value, lang: str) -> str:
    """One language from a ``{"nl": ..., "en": ...}`` object; plain strings pass through."""
    if value is None:
        return ''
    if isinstance(value, str):
        return value
    return value.get(lang) or value.get('nl') or value.get('en') or ''


def _media_ids(lessons) -> set[int]:
    ids: set[int] = set()
    for lesson in lessons:
        for bird in lesson.get('birds', []):
            media = bird.get('media', {})
            ids.update(media.get('card', []))
            ids.update(media.get('quiz', []))
            ids.update(s['media_id'] for s in bird.get('sound', {}).get('chosen', []))
    return ids


def _media_rows(ids) -> dict[int, dict]:
    """Display data per media id; photos also carry what is known about the bird's plumage."""
    from media.models import Media

    rows = {}
    for media in Media.objects.filter(id__in=ids, hide=False).select_related('plumage'):
        plumage = getattr(media, 'plumage', None)
        rows[media.id] = {
            'id': media.id,
            'url': media_object_display_url(media),
            'contributor': media.contributor,
            'license': media.copyright_standardized,
            'source': media.source,
            'plumage': {
                'sex': plumage.sex, 'stage': plumage.stage, 'season': plumage.season, 'source': plumage.source,
            } if plumage else None,
        }
    return rows


def _pick(ids, rows) -> list[dict]:
    return [rows[i] for i in ids if i in rows]


def _bird(bird: dict, rows: dict, lang: str) -> dict:
    media = bird.get('media', {})
    sound = bird.get('sound', {})
    return {
        'species_id': bird['species_id'],
        'name': text(bird['name'], lang),
        'latin': bird.get('latin', ''),
        'plumage': text(bird.get('plumage'), lang),
        'look_for': [text(line, lang) for line in bird.get('look_for', [])],
        'where_when': text(bird.get('where_when'), lang),
        'note': text(bird.get('note'), lang),
        'dont_confuse': text(bird.get('dont_confuse'), lang),
        'sound': {
            'type': sound.get('type', ''),
            'describe': text(sound.get('describe'), lang),
        },
        'images': _pick(media.get('card', []), rows),
        'quiz_images': _pick(media.get('quiz', []), rows),
        'sounds': _pick([s['media_id'] for s in sound.get('chosen', [])], rows),
    }


def _review_entry(bird: dict, week: int, rows: dict, lang: str) -> dict:
    """A bird of an earlier lesson as the quiz needs it: photos, sounds, and where it was taught."""
    full = _bird(bird, rows, lang)
    return {
        'species_id': full['species_id'],
        'name': full['name'],
        'plumage': full['plumage'],
        'from_week': week,
        'quiz_images': full['quiz_images'] or full['images'],
        'sounds': full['sounds'],
    }


def srs_key(species_id: int, plumage: str) -> str:
    """Spaced repetition tracks a bird in one plumage: "8861|adult female"."""
    return f'{species_id}|{plumage}'


def srs_pool(slug: str, keys: list[str], lang: str) -> dict:
    """Quiz material for the birds a learner has to repeat, wherever in the course they were taught.

    Newest lesson first, so a bird taught again later (a female in another block) uses that card.
    Also returns every bird name and the look-alike groups, for the wrong answers.
    """
    lessons = effective_lessons(slug)
    wanted = set(keys)
    found: dict[str, tuple[dict, int]] = {}
    for lesson in reversed(lessons):
        for bird in lesson.get('birds', []):
            key = srs_key(bird['species_id'], text(bird.get('plumage'), lang))
            if key in wanted and key not in found:
                found[key] = (bird, lesson['week'])
    rows = _media_rows(_media_ids([{'birds': [bird for bird, _ in found.values()]}]))
    birds = [
        {**_review_entry(bird, week, rows, lang), 'key': key}
        for key, (bird, week) in found.items()
    ]
    known: dict[int, str] = {}
    for lesson in lessons:
        for bird in lesson.get('birds', []):
            known.setdefault(bird['species_id'], text(bird['name'], lang))
    return {
        'birds': [b for b in birds if b['quiz_images'] or b['sounds']],
        'known_species': [{'species_id': sid, 'name': name} for sid, name in known.items()],
        'lookalikes': [list(group) for group in lookalike_groups(slug)],
    }


def _lesson_compares(lesson: dict) -> list[dict]:
    """The comparison blocks of a lesson: ``compare`` first, then any ``more_compares`` (one or more per bird)."""
    first = [lesson['compare']] if lesson.get('compare') else []
    return [*first, *lesson.get('more_compares', [])]


def _compare_birds(lesson: dict, lessons: list[dict]) -> dict[int, dict]:
    """The card of every bird a comparison shows: from this lesson, else from the latest earlier lesson that
    teaches it (a vagrant is compared with the European bird it is mistaken for, taught weeks before)."""
    wanted = {sid for compare in _lesson_compares(lesson) for sid in compare.get('species_ids', [])}
    found = {}
    for sid in wanted:
        for other in [lesson, *sorted((l for l in lessons if l['week'] < lesson['week']), key=lambda l: -l['week'])]:
            bird = next((b for b in other.get('birds', []) if b['species_id'] == sid), None)
            if bird:
                found[sid] = bird
                break
    return found


def lesson_payload(slug: str, week: int, lang: str = 'nl') -> dict:
    lesson_by_week(slug, week)  # raises LessonNotFound
    lessons = effective_lessons(slug)
    lesson = next(l for l in lessons if l['week'] == week)
    weeks = set(lesson.get('quiz', {}).get('review_from') or [])
    review_lessons = [other for other in lessons if other['week'] in weeks]
    compare_birds = _compare_birds(lesson, lessons)
    rows = _media_rows(_media_ids([lesson, *review_lessons, {'birds': list(compare_birds.values())}]))

    review_birds = []
    seen = {(b['species_id'], text(b.get('plumage'), lang)) for b in lesson.get('birds', [])}
    for other in review_lessons:
        for bird in other.get('birds', []):
            key = (bird['species_id'], text(bird.get('plumage'), lang))
            if key in seen:
                continue
            seen.add(key)
            review_birds.append(_review_entry(bird, other['week'], rows, lang))

    # Every bird taught up to and including this lesson: the quiz takes its wrong answers from
    # these, look-alikes of the right answer first.
    known = {}
    for other in lessons:
        if other['week'] <= week:
            for bird in other.get('birds', []):
                known.setdefault(bird['species_id'], text(bird['name'], lang))
    lookalikes = [
        [sid for sid in group if sid in known]
        for group in lookalike_groups(slug)
    ]

    compares = []
    for item in _lesson_compares(lesson):
        pair = []
        for sid in item.get('species_ids', []):
            if sid in compare_birds:
                card = _bird(compare_birds[sid], rows, lang)
                pair.append({'species_id': sid, 'name': card['name'], 'images': card['images'][:1]})
        compares.append({
            'after_species_id': item.get('after_species_id'),
            'species_ids': item.get('species_ids', []),
            'title': text(item.get('title'), lang),
            'text': text(item.get('text'), lang),
            'pair': pair,
        })
    compare = compares[0] if compares else None
    quiz = lesson.get('quiz', {})
    return {
        'course': slug,
        'week': lesson['week'],
        'slug': lesson['slug'],
        'kind': lesson.get('kind', 'species'),
        'season': lesson.get('season', 'any'),
        'minutes': lesson.get('minutes', 10),
        'title': text(lesson['title'], lang),
        'subtitle': text(lesson.get('subtitle'), lang),
        'intro': text(lesson.get('intro'), lang),
        'words': [
            {'term': text(w['term'], lang), 'explain': text(w['explain'], lang)}
            for w in lesson.get('words', [])
        ],
        'birds': [_bird(b, rows, lang) for b in lesson.get('birds', [])],
        # `compare` is the first block, as older apps know it; `compares` has every block, with the
        # photos of the birds shown (also those taught in an earlier lesson).
        'compare': compare,
        'compares': compares,
        'quiz': {
            'questions': quiz.get('questions', 8),
            'kind': quiz.get('kind', 'photo'),
            'review_questions': quiz.get('review_questions', 0),
            # Mix of question kinds, e.g. {"photo": 4, "photo_sound": 3, "sound": 1}; absent = all photo or all sound.
            'modes': quiz.get('modes'),
        },
        'review_birds': review_birds,
        'known_species': [{'species_id': sid, 'name': name} for sid, name in known.items()],
        'lookalikes': [group for group in lookalikes if len(group) > 1],
        'outside': text(lesson.get('outside'), lang),
        'next': text(lesson.get('next'), lang),
    }


def course_payload(slug: str, lang: str = 'nl') -> dict:
    meta = COURSES[slug]
    lessons = effective_lessons(slug)
    first_card = {}
    for lesson in lessons:
        birds = lesson.get('birds', [])
        if birds and birds[0].get('media', {}).get('card'):
            first_card[lesson['week']] = birds[0]['media']['card'][0]
    rows = _media_rows(first_card.values())
    return {
        'slug': slug,
        'title': text(meta['title'], lang),
        'subtitle': text(meta['subtitle'], lang),
        'languages': list(meta['languages']),
        'lessons': [
            {
                'week': lesson['week'],
                'slug': lesson['slug'],
                'kind': lesson.get('kind', 'species'),
                'title': text(lesson['title'], lang),
                'subtitle': text(lesson.get('subtitle'), lang),
                'minutes': lesson.get('minutes', 10),
                'bird_count': len(lesson.get('birds', [])),
                'image': rows.get(first_card.get(lesson['week']), {}).get('url'),
            }
            for lesson in lessons
        ],
    }
