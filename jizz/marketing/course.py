"""The beginners bird courses on the website: an overview and one page per lesson.

Each course is written in one language and has its own pages (Dutch: /site/vogelcursus/,
British English: /site/bird-course/, Lithuanian: /site/pauksciu-kursas/ and its English edition
/site/lithuania-bird-course/, advanced: /site/advanced-bird-course/ and its Dutch edition
/site/gevorderde-vogelcursus/, French edition /site/cours-ornithologie-avance/). The texts around the lessons are in ``SITES``.
"""

from __future__ import annotations

import html
import json
import re

from django.http import Http404, JsonResponse
from django.shortcuts import redirect, render
from django.urls import reverse
from django.utils.safestring import mark_safe
from django.utils.text import slugify
from django.views.decorators.http import require_GET

from jizz.courses.content import LessonNotFound, course_lessons, course_payload, lesson_payload, text
from jizz.marketing.i18n import INDEXED_LOCALES, locale_from_request, localize_path
from jizz.marketing.pages import SITE_HOME, base_context, canonical_origin, dumps_json_ld

COURSE = 'nl-beginners'
LOCALE = 'nl'
UK_COURSE = 'uk-beginners'
LT_COURSE = 'lt-beginners'
LT_COURSE_EN = 'lt-beginners-en'
ADVANCED_COURSE = 'nw-europe-advanced'
ADVANCED_COURSE_NL = 'nw-europe-advanced-nl'
ADVANCED_COURSE_FR = 'nw-europe-advanced-fr'

# The "Early beta" banner and its feedback form, shown on every course: the courses are all still
# being finished (the photos have to be selected and checked). `topic` goes in front of the feedback.
BETA_TEXTS = {
    'en': {
        'badge': 'Early Beta Preview',
        'title': 'This course is still in development',
        'body': (
            'You are looking at an early preview. The lessons and quizzes work, but the course is not finished: '
            'the photos still have to be selected and checked, so some pictures may be weak or not show the right plumage. '
            'Texts and lessons will change.'
        ),
        'cta': 'What do you think?',
        'intro': 'Nice that you are trying this out! Tell us what you like, what is missing or what goes wrong.',
        'placeholder': 'Your feedback…',
        'send': 'Send feedback',
        'thanks': 'Thank you. We read every message.',
        'missing': 'Please write a short message.',
        'email_error': 'That email address does not look valid.',
        'name': 'Name',
        'email': 'Email',
        'optional': 'optional',
    },
    'nl': {
        'badge': 'Early Beta Preview',
        'title': 'Deze cursus is nog in ontwikkeling',
        'body': (
            'Je bekijkt een vroege preview. De lessen en quizzen werken, maar de cursus is nog niet af: '
            'de foto’s moeten nog worden uitgezocht en gecontroleerd, dus sommige plaatjes zijn misschien zwak '
            'of laten niet het juiste kleed zien. Teksten en lessen veranderen nog.'
        ),
        'cta': 'Wat vind je ervan?',
        'intro': 'Fijn dat je dit uitprobeert! Laat weten wat je goed vindt, wat er mist of wat er misgaat.',
        'placeholder': 'Je feedback…',
        'send': 'Stuur feedback',
        'thanks': 'Dank je wel. We lezen elk bericht.',
        'missing': 'Schrijf even een kort bericht.',
        'email_error': 'Dat e-mailadres lijkt niet te kloppen.',
        'name': 'Naam',
        'email': 'E-mail',
        'optional': 'optioneel',
    },
    'lt': {
        'badge': 'Early Beta Preview',
        'title': 'Šis kursas dar kuriamas',
        'body': (
            'Matai ankstyvą peržiūrą. Pamokos ir viktorinos veikia, bet kursas dar nebaigtas: '
            'nuotraukas dar reikia atrinkti ir patikrinti, todėl kai kurios gali būti prastos arba rodyti ne tą apdarą. '
            'Tekstai ir pamokos dar keisis.'
        ),
        'cta': 'Ką manai?',
        'intro': 'Džiaugiamės, kad išbandai! Papasakok, kas patinka, ko trūksta ar kas neveikia.',
        'placeholder': 'Tavo atsiliepimas…',
        'send': 'Siųsti atsiliepimą',
        'thanks': 'Ačiū. Perskaitome kiekvieną žinutę.',
        'missing': 'Parašyk trumpą žinutę.',
        'email_error': 'Šis el. pašto adresas atrodo neteisingas.',
        'name': 'Vardas',
        'email': 'El. paštas',
        'optional': 'neprivaloma',
    },
    'fr': {
        'badge': 'Early Beta Preview',
        'title': 'Ce cours est encore en développement',
        'body': (
            'Tu consultes une préversion. Les leçons et les quiz fonctionnent, mais le cours n’est pas terminé : '
            'les photos doivent encore être sélectionnées et vérifiées, donc certaines images peuvent être faibles '
            'ou ne pas montrer le bon plumage. Les textes et les leçons vont encore changer.'
        ),
        'cta': 'Qu’en penses-tu ?',
        'intro': 'Merci d’essayer ce cours ! Dis-nous ce qui te plaît, ce qui manque ou ce qui ne va pas.',
        'placeholder': 'Ton avis…',
        'send': 'Envoyer mon avis',
        'thanks': 'Merci. Nous lisons chaque message.',
        'missing': 'Écris un court message.',
        'email_error': 'Cette adresse e-mail ne semble pas valide.',
        'name': 'Nom',
        'email': 'E-mail',
        'optional': 'facultatif',
    },
}


def _beta_ui(locale: str, topic: str) -> dict:
    return {'topic': topic, **BETA_TEXTS[locale]}


# What the pages say around the lesson texts, per course. "{x}" parts are filled in by the page.
SITES = {
    COURSE: {
        'locale': 'nl',
        'index_name': 'marketing-course',
        'lesson_name': 'marketing-course-lesson',
        'ui': {
            'beta': _beta_ui('nl', 'Beginners course, Dutch (early beta preview)'),
            'index_title': 'Vogelcursus voor beginners: vogels van Nederland herkennen | Motmot',
            'index_description': (
                'Gratis online vogelcursus voor beginners: in twintig korte lessen leer je de vogels van '
                'Nederland herkennen, van de merel in je tuin tot de wadvogels. Met foto’s, geluiden en een quiz.'
            ),
            'crumb_course': 'Vogelcursus',
            'crumb_lesson': 'Les {week}',
            'syllabus_name': 'Les {week}: {title}',
            'lesson_title': 'Les {week}: {title} | Vogelcursus | Motmot',
            'lesson_description': '{subtitle}. Les {week} van de gratis vogelcursus voor beginners van Motmot, met foto’s, geluiden en een quiz.',
            'h1': 'Vogels van Nederland: een vogelcursus voor beginners',
            'lead': (
                'Leer in twintig korte lessen de vogels van Nederland herkennen. Je begint met de merel en de koolmees in je '
                "tuin en eindigt met de wadvogels aan de kust. Elke les duurt een minuut of tien, met foto's, geluiden en een quiz. "
                'Gratis, en zonder account.'
            ),
            'start': 'Begin met les 1',
            'how_title': 'Zo werkt een les',
            'steps': [
                ('Introductie', 'Waar we zijn en wat je gaat leren: de achtertuin, de vijver, het weiland.'),
                ('Vogel voor vogel', 'Per vogel drie dingen om op te letten, een foto en het geluid.'),
                ('Quiz', 'Pas aan het eind: herken je de vogels, ook tussen de vogels die erop lijken?'),
                ('Naar buiten', 'Een kleine opdracht voor de komende week.'),
            ],
            'all_title': 'Alle lessen',
            'all_lead': 'Doe elke week één les, in je eigen tempo. Je voortgang wordt in deze browser bewaard.',
            'parts': [(1, 'Deel 1: de basis'), (11, 'Deel 2: leefgebieden')],
            'birds_count': '{n} vogels',
            'minutes_short': '{n} min',
            'kicker': 'Vogelcursus · Les {week} · {minutes} minuten',
            'today': 'Vandaag: {n} vogels',
            'anchor': 'vogel',
            'to_quiz': 'Naar de quiz',
            'photo_by': 'Foto:',
            'unknown': 'onbekend',
            'bird_word': 'Vogel',
            'of_word': 'van',
            'look_for': 'Zo herken je hem',
            'where_when': 'Waar en wanneer',
            'recording': 'Opname:',
            'dont_confuse': 'Niet verwarren met:',
            'quiz': 'Quiz',
            'quiz_questions': '{n} vragen',
            'quiz_sound_only': ', alleen geluid',
            'quiz_with_review': ', met een paar vogels uit eerdere lessen ertussen',
            'quiz_tail': '. Je antwoorden blijven in deze browser.',
            'quiz_start': 'Start de quiz',
            'outside': 'Deze week buiten',
            'lessons_nav': 'Lessen',
            'prev': '← Les {week}',
            'all_lessons': 'Alle lessen',
            'next': 'Les {week} →',
            'sound_label': {'song': 'Zang', 'call': 'Roep', 'other': 'Geluid'},
        },
        'js': {
            'done_line': 'Klaar · {score} van {total} goed',
            'continue': 'Verder met les {week}',
            'progress': '{done} van {total} lessen klaar',
            'question_n_of': 'Vraag {n} van {total}',
            'review': ' · herhaling',
            'which_see': 'Welke vogel is dit?',
            'which_hear': 'Welke vogel hoor je?',
            'right': 'Ja, {name}.',
            'wrong': 'Dat was een {name}.',
            'next_question': 'Volgende vraag',
            'see_score': 'Bekijk je score',
            'good': 'Goed gedaan! Les {week} is klaar.',
            'try_again': 'Les {week} is klaar. Kijk de vogels die je fout had nog eens na, en probeer het opnieuw.',
            'again': 'Quiz nog een keer',
            'next_lesson': 'Naar de volgende les',
            'no_questions': 'Voor deze les zijn nog geen quizvragen.',
        },
    },
    UK_COURSE: {
        'locale': 'en',
        'index_name': 'marketing-course-uk',
        'lesson_name': 'marketing-course-uk-lesson',
        'ui': {
            'beta': _beta_ui('en', 'Beginners course, UK (early beta preview)'),
            'index_title': 'Bird course for beginners: learn the birds of Britain | Motmot',
            'index_description': (
                'Free online bird course for beginners: learn to recognise the birds of Britain in twenty short '
                'lessons, from the Blackbird in your garden to the waders on the coast. With photos, sounds and a quiz.'
            ),
            'crumb_course': 'Bird course',
            'crumb_lesson': 'Lesson {week}',
            'syllabus_name': 'Lesson {week}: {title}',
            'lesson_title': 'Lesson {week}: {title} | Bird course | Motmot',
            'lesson_description': '{subtitle}. Lesson {week} of Motmot’s free bird course for beginners, with photos, sounds and a quiz.',
            'h1': 'Birds of Britain: a bird course for beginners',
            'lead': (
                'Learn to recognise the birds of Britain in twenty short lessons. You start with the Blackbird and the '
                'Great Tit in your garden and finish with the waders on the coast. Each lesson takes about ten minutes, '
                'with photos, sounds and a quiz. Free, and no account needed.'
            ),
            'start': 'Start lesson 1',
            'how_title': 'How a lesson works',
            'steps': [
                ('Introduction', 'Where we are and what you will learn: the garden, the park lake, the meadow.'),
                ('Bird by bird', 'Three things to look for with each bird, a photo and its sound.'),
                ('Quiz', 'Only at the end: can you tell the birds apart, even the ones that look alike?'),
                ('Out and about', 'A small task for the week ahead.'),
            ],
            'all_title': 'All lessons',
            'all_lead': 'Do one lesson a week, at your own pace. Your progress is saved in this browser.',
            'parts': [(1, 'Part 1: the basics'), (11, 'Part 2: habitats')],
            'birds_count': '{n} birds',
            'minutes_short': '{n} min',
            'kicker': 'Bird course · Lesson {week} · {minutes} minutes',
            'today': 'Today: {n} birds',
            'anchor': 'bird',
            'to_quiz': 'Go to the quiz',
            'photo_by': 'Photo:',
            'unknown': 'unknown',
            'bird_word': 'Bird',
            'of_word': 'of',
            'look_for': 'How to recognise it',
            'where_when': 'Where and when',
            'recording': 'Recording:',
            'dont_confuse': 'Don’t confuse with:',
            'quiz': 'Quiz',
            'quiz_questions': '{n} questions',
            'quiz_sound_only': ', sound only',
            'quiz_with_review': ', with a few birds from earlier lessons mixed in',
            'quiz_tail': '. Your answers stay in this browser.',
            'quiz_start': 'Start the quiz',
            'outside': 'Out and about this week',
            'lessons_nav': 'Lessons',
            'prev': '← Lesson {week}',
            'all_lessons': 'All lessons',
            'next': 'Lesson {week} →',
            'sound_label': {'song': 'Song', 'call': 'Call', 'other': 'Sound'},
        },
        'js': {
            'done_line': 'Done · {score} of {total} right',
            'continue': 'Continue with lesson {week}',
            'progress': '{done} of {total} lessons done',
            'question_n_of': 'Question {n} of {total}',
            'review': ' · review',
            'which_see': 'Which bird is this?',
            'which_hear': 'Which bird can you hear?',
            'right': 'Yes, {name}.',
            'wrong': 'That was {name}.',
            'next_question': 'Next question',
            'see_score': 'See your score',
            'good': 'Well done! Lesson {week} is done.',
            'try_again': 'Lesson {week} is done. Have another look at the birds you got wrong, and try again.',
            'again': 'Quiz again',
            'next_lesson': 'On to the next lesson',
            'no_questions': 'There are no quiz questions for this lesson yet.',
        },
    },
    LT_COURSE: {
        'locale': 'lt',
        'index_name': 'marketing-course-lt',
        'lesson_name': 'marketing-course-lt-lesson',
        'ui': {
            'beta': _beta_ui('lt', 'Beginners course, Lithuania, Lithuanian (early beta preview)'),
            'index_title': 'Paukščių kursas pradedantiesiems: pažink Lietuvos paukščius | Motmot',
            'index_description': (
                'Nemokamas internetinis paukščių pažinimo kursas pradedantiesiems: per dvidešimt trumpų pamokų išmoksi '
                'atpažinti Lietuvos paukščius, nuo zylės kieme iki gervės pelkėje. Su nuotraukomis, garsais ir viktorina.'
            ),
            'crumb_course': 'Paukščių kursas',
            'crumb_lesson': '{week} pamoka',
            'syllabus_name': '{week} pamoka: {title}',
            'lesson_title': '{week} pamoka: {title} | Paukščių kursas | Motmot',
            'lesson_description': '{subtitle}. {week} pamoka iš nemokamo Motmot paukščių kurso pradedantiesiems, su nuotraukomis, garsais ir viktorina.',
            'h1': 'Lietuvos paukščiai: kursas pradedantiesiems',
            'lead': (
                'Per dvidešimt trumpų pamokų išmok atpažinti Lietuvos paukščius. Pradėsi nuo zylės ir strazdo savo kieme, '
                'o baigsi gervėmis ir gandrais šlapžemėse. Kiekviena pamoka trunka apie dešimt minučių, su nuotraukomis, '
                'garsais ir viktorina. Nemokamai ir be paskyros.'
            ),
            'start': 'Pradėti 1 pamoką',
            'how_title': 'Kaip vyksta pamoka',
            'steps': [
                ('Įžanga', 'Kur esame ir ką sužinosi: kiemas, tvenkinys, pieva.'),
                ('Paukštis po paukščio', 'Trys dalykai, į kuriuos verta žiūrėti, nuotrauka ir balsas.'),
                ('Viktorina', 'Tik pabaigoje: ar atskirsi paukščius, net panašius?'),
                ('Į lauką', 'Maža užduotis ateinančiai savaitei.'),
            ],
            'all_title': 'Visos pamokos',
            'all_lead': 'Po vieną pamoką per savaitę, savo tempu. Tavo pažanga išsaugoma šioje naršyklėje.',
            'parts': [(1, '1 dalis: pagrindai'), (11, '2 dalis: buveinės')],
            'birds_count': 'Paukščių: {n}',
            'minutes_short': '{n} min.',
            'kicker': 'Paukščių kursas · {week} pamoka · {minutes} min.',
            'today': 'Šiandien paukščių: {n}',
            'anchor': 'paukstis',
            'to_quiz': 'Į viktoriną',
            'photo_by': 'Nuotrauka:',
            'unknown': 'nežinomas',
            'bird_word': 'Paukštis',
            'of_word': 'iš',
            'look_for': 'Kaip atpažinti',
            'where_when': 'Kur ir kada',
            'recording': 'Įrašas:',
            'dont_confuse': 'Nesupainiok:',
            'quiz': 'Viktorina',
            'quiz_questions': 'Klausimų: {n}',
            'quiz_sound_only': ', tik garsai',
            'quiz_with_review': ', su keliais paukščiais iš ankstesnių pamokų',
            'quiz_tail': '. Tavo atsakymai lieka šioje naršyklėje.',
            'quiz_start': 'Pradėti viktoriną',
            'outside': 'Šią savaitę lauke',
            'lessons_nav': 'Pamokos',
            'prev': '← {week} pamoka',
            'all_lessons': 'Visos pamokos',
            'next': '{week} pamoka →',
            'sound_label': {'song': 'Giesmė', 'call': 'Šūksnis', 'other': 'Garsas'},
        },
        'js': {
            'done_line': 'Baigta · teisingų atsakymų: {score} iš {total}',
            'continue': 'Tęsti: {week} pamoka',
            'progress': 'Baigta pamokų: {done} iš {total}',
            'question_n_of': '{n} klausimas iš {total}',
            'review': ' · kartojimas',
            'which_see': 'Koks čia paukštis?',
            'which_hear': 'Kokį paukštį girdi?',
            'right': 'Taip, tai {name}.',
            'wrong': 'Tai buvo {name}.',
            'next_question': 'Kitas klausimas',
            'see_score': 'Pamatyti rezultatą',
            'good': 'Puiku! {week} pamoka baigta.',
            'try_again': '{week} pamoka baigta. Dar kartą peržiūrėk paukščius, kuriuos suklydai, ir pabandyk iš naujo.',
            'again': 'Viktorina dar kartą',
            'next_lesson': 'Į kitą pamoką',
            'no_questions': 'Šiai pamokai dar nėra viktorinos klausimų.',
        },
    },
    LT_COURSE_EN: {
        'locale': 'en',
        'index_name': 'marketing-course-lt-en',
        'lesson_name': 'marketing-course-lt-en-lesson',
        'ui': None,
        'js': None,
    },
    ADVANCED_COURSE: {
        'locale': 'en',
        'index_name': 'marketing-course-advanced',
        'lesson_name': 'marketing-course-advanced-lesson',
        'practice_name': 'marketing-course-advanced-practice',
        'srs': True,
        'ui': {
            'level': 'Advanced',
            'beta': _beta_ui('en', 'Advanced birding course (early beta preview)'),
            'index_title': 'Advanced birding course for North-West Europe: gulls, warblers, waders and strays | Motmot',
            'index_description': (
                'Free advanced bird identification course for the UK, Ireland, the Netherlands, Germany, France and Scandinavia: '
                'big gulls, leaf warblers, stints, seabirds from land, female ducks and rarities, with photos, calls and spaced repetition.'
            ),
            'crumb_course': 'Advanced birding course',
            'crumb_lesson': 'Lesson {week}',
            'syllabus_name': 'Lesson {week}: {title}',
            'lesson_title': 'Lesson {week}: {title} | Advanced birding course | Motmot',
            'lesson_description': '{subtitle}. Lesson {week} of Motmot’s advanced birding course for North-West Europe, with photos, calls and spaced repetition.',
            'h1': 'Advanced birding: North-West Europe',
            'lead': (
                'You know a Chiffchaff from a Willow Warbler and a Dunlin from a Little Stint. Now go group by group: '
                'big gulls, Siberian leaf warblers, stints and sandpipers, seabirds from the shore in an autumn gale, '
                'female ducks, and the strays that turn up when the wind is right. Forty lessons, with photos, calls and '
                'a lot of repetition, so that the birds you have seen come back just before you forget them. Free, and no account needed.'
            ),
            'start': 'Start lesson 1',
            'practice': 'Practice',
            'how_title': 'How a lesson works',
            'steps': [
                ('Group by group', 'One family at a time: what separates the look-alikes, and the words to describe it.'),
                ('Seasons and migration', 'When each bird is here, and where in North-West Europe it is regular or a stray.'),
                ('Photos and calls', 'Questions with a photo, a recording, or both, including females, young birds and winter plumages.'),
                ('Repetition', 'Birds you get wrong come back soon; birds you know come back later. Practice has the ones that are due.'),
            ],
            'all_title': 'All lessons',
            'all_lead': 'Every fifth lesson is a review. Your progress and the birds you have to repeat are saved in this browser, and in your account when you are signed in.',
            'parts': [
                (1, 'Block 1: gulls'), (6, 'Block 2: warblers'), (11, 'Block 3: waders'), (16, 'Block 4: seabirds from land'),
                (21, 'Block 5: ducks and geese'), (26, 'Block 6: field birds'), (31, 'Block 7: strays'), (36, 'Block 8: pro'),
            ],
            'birds_count': '{n} birds',
            'minutes_short': '{n} min',
            'kicker': 'Advanced birding · Lesson {week} · {minutes} minutes',
            'today': 'Today: {n} birds',
            'anchor': 'bird',
            'to_quiz': 'Go to the quiz',
            'photo_by': 'Photo:',
            'unknown': 'unknown',
            'bird_word': 'Bird',
            'of_word': 'of',
            'look_for': 'How to recognise it',
            'where_when': 'Where and when',
            'recording': 'Recording:',
            'dont_confuse': 'Don’t confuse with:',
            'quiz': 'Quiz',
            'quiz_questions': '{n} questions',
            'quiz_sound_only': ', sound only',
            'quiz_with_review': ', with birds you have to repeat mixed in',
            'quiz_tail': '. Your answers decide when each bird comes back.',
            'quiz_start': 'Start the quiz',
            'outside': 'Out and about this week',
            'lessons_nav': 'Lessons',
            'prev': '← Lesson {week}',
            'all_lessons': 'All lessons',
            'next': 'Lesson {week} →',
            'sound_label': {'song': 'Song', 'call': 'Call', 'other': 'Sound'},
            'practice_title': 'Practice',
            'practice_lead': 'Ten questions with the birds that are due to come back. Right answers push a bird further away, wrong answers bring it back tomorrow.',
            'practice_start': 'Start practice',
            'practice_back': 'Back to the course',
        },
        'js': {
            'done_line': 'Done · {score} of {total} right',
            'continue': 'Continue with lesson {week}',
            'progress': '{done} of {total} lessons done',
            'question_n_of': 'Question {n} of {total}',
            'review': ' · repeat',
            'which_see': 'Which bird is this?',
            'which_hear': 'Which bird can you hear?',
            'which_both': 'Which bird is this? Look and listen.',
            'right': 'Yes, {name}.',
            'wrong': 'That was {name}.',
            'next_question': 'Next question',
            'see_score': 'See your score',
            'good': 'Well done! Lesson {week} is done.',
            'try_again': 'Lesson {week} is done. Have another look at the birds you got wrong, and try again.',
            'again': 'Quiz again',
            'next_lesson': 'On to the next lesson',
            'no_questions': 'There are no quiz questions for this lesson yet.',
            'show_plumage': True,
            'photo_shows': 'This photo shows: {label}.',
            'loading': 'Loading…',
            'due_count': '{n} birds to repeat',
            'none_due': 'Nothing is due right now. Come back later, or revisit a lesson.',
        },
        'practice_js': {
            'good': 'Well done! Practice is done.',
            'try_again': 'Practice is done. The birds you got wrong will be back soon.',
            'again': 'Practise again',
            'next_lesson': 'Back to the course',
        },
    },
    ADVANCED_COURSE_NL: {
        'locale': 'nl',
        'index_name': 'marketing-course-advanced-nl',
        'lesson_name': 'marketing-course-advanced-nl-lesson',
        'practice_name': 'marketing-course-advanced-nl-practice',
        'srs': True,
        'ui': {
            'level': 'Gevorderd',
            'beta': _beta_ui('nl', 'Advanced birding course, Dutch (early beta preview)'),
            'index_title': 'Gevorderde vogelcursus voor Noordwest-Europa: meeuwen, zangers, steltlopers en dwaalgasten | Motmot',
            'index_description': (
                'Gratis gevorderde vogelcursus voor Nederland, België, het Verenigd Koninkrijk, Duitsland, Frankrijk en Scandinavië: '
                'grote meeuwen, Siberische boszangers, strandlopers, zeevogels vanaf de kust, vrouwtjeseenden en zeldzaamheden, '
                'met foto’s, geluiden en gespreide herhaling.'
            ),
            'crumb_course': 'Gevorderde vogelcursus',
            'crumb_lesson': 'Les {week}',
            'syllabus_name': 'Les {week}: {title}',
            'lesson_title': 'Les {week}: {title} | Gevorderde vogelcursus | Motmot',
            'lesson_description': '{subtitle}. Les {week} van Motmots gevorderde vogelcursus voor Noordwest-Europa, met foto’s, geluiden en gespreide herhaling.',
            'h1': 'Gevorderd vogels kijken: Noordwest-Europa',
            'lead': (
                'Je kent een Tjiftjaf van een Fitis en een Bonte strandloper van een Kleine strandloper. Nu ga je groep voor groep: '
                'grote meeuwen, Siberische boszangers, strandlopers en ruiters, zeevogels vanaf de kust bij een najaarsstorm, '
                'vrouwtjeseenden en de dwaalgasten die opduiken als de wind goed staat. Veertig lessen met foto’s, geluiden en '
                'veel herhaling, zodat de vogels die je gezien hebt terugkomen vlak voordat je ze vergeet. Gratis, en zonder account.'
            ),
            'start': 'Begin met les 1',
            'practice': 'Oefenen',
            'how_title': 'Zo werkt een les',
            'steps': [
                ('Groep voor groep', 'Eén familie tegelijk: wat de vogels die op elkaar lijken uit elkaar houdt, en de woorden om dat te beschrijven.'),
                ('Seizoenen en trek', 'Wanneer elke vogel er is, en waar in Noordwest-Europa hij gewoon is of een dwaalgast.'),
                ('Foto’s en geluiden', 'Vragen met een foto, een opname of allebei, ook van vrouwtjes, jonge vogels en winterkleden.'),
                ('Herhaling', 'Vogels die je fout hebt komen snel terug, vogels die je kent later. Bij Oefenen vind je de vogels die aan de beurt zijn.'),
            ],
            'all_title': 'Alle lessen',
            'all_lead': 'Elke vijfde les is een herhaling. Je voortgang en de vogels die je moet herhalen worden bewaard in deze browser, en in je account als je bent ingelogd.',
            'parts': [
                (1, 'Blok 1: meeuwen'), (6, 'Blok 2: zangers'), (11, 'Blok 3: steltlopers'), (16, 'Blok 4: zeevogels vanaf de kust'),
                (21, 'Blok 5: eenden en ganzen'), (26, 'Blok 6: vogels van het open veld'), (31, 'Blok 7: dwaalgasten'), (36, 'Blok 8: voor de echte kenner'),
            ],
            'birds_count': '{n} vogels',
            'minutes_short': '{n} min',
            'kicker': 'Gevorderd vogels kijken · Les {week} · {minutes} minuten',
            'today': 'Vandaag: {n} vogels',
            'anchor': 'vogel',
            'to_quiz': 'Naar de quiz',
            'photo_by': 'Foto:',
            'unknown': 'onbekend',
            'bird_word': 'Vogel',
            'of_word': 'van',
            'look_for': 'Zo herken je hem',
            'where_when': 'Waar en wanneer',
            'recording': 'Opname:',
            'dont_confuse': 'Niet verwarren met:',
            'quiz': 'Quiz',
            'quiz_questions': '{n} vragen',
            'quiz_sound_only': ', alleen geluid',
            'quiz_with_review': ', met vogels die je moet herhalen erdoorheen',
            'quiz_tail': '. Je antwoorden bepalen wanneer elke vogel terugkomt.',
            'quiz_start': 'Start de quiz',
            'outside': 'Deze week buiten',
            'lessons_nav': 'Lessen',
            'prev': '← Les {week}',
            'all_lessons': 'Alle lessen',
            'next': 'Les {week} →',
            'sound_label': {'song': 'Zang', 'call': 'Roep', 'other': 'Geluid'},
            'practice_title': 'Oefenen',
            'practice_lead': 'Tien vragen over de vogels die aan de beurt zijn om terug te komen. Goede antwoorden schuiven een vogel verder weg, foute antwoorden brengen hem morgen terug.',
            'practice_start': 'Begin met oefenen',
            'practice_back': 'Terug naar de cursus',
        },
        'js': {
            'done_line': 'Klaar · {score} van {total} goed',
            'continue': 'Verder met les {week}',
            'progress': '{done} van {total} lessen gedaan',
            'question_n_of': 'Vraag {n} van {total}',
            'review': ' · herhaling',
            'which_see': 'Welke vogel is dit?',
            'which_hear': 'Welke vogel hoor je?',
            'which_both': 'Welke vogel is dit? Kijk en luister.',
            'right': 'Goed, {name}.',
            'wrong': 'Dat was {name}.',
            'next_question': 'Volgende vraag',
            'see_score': 'Bekijk je score',
            'good': 'Goed gedaan! Les {week} is klaar.',
            'try_again': 'Les {week} is klaar. Kijk nog eens naar de vogels die je fout had en probeer het opnieuw.',
            'again': 'Quiz opnieuw',
            'next_lesson': 'Door naar de volgende les',
            'no_questions': 'Er zijn nog geen quizvragen voor deze les.',
            'show_plumage': True,
            'photo_shows': 'Deze foto toont: {label}.',
            'loading': 'Laden…',
            'due_count': '{n} vogels om te herhalen',
            'none_due': 'Er is nu niets aan de beurt. Kom later terug, of bekijk een les nog eens.',
            'plumage_words': {
                'male': 'mannetje', 'female': 'vrouwtje',
                'adult': 'adult', 'immature': 'onvolwassen', 'juvenile': 'juveniel', 'chick': 'kuiken',
                'breeding': 'zomerkleed', 'non-breeding': 'winterkleed', 'eclipse': 'eclipskleed',
            },
        },
        'practice_js': {
            'good': 'Goed gedaan! Het oefenen is klaar.',
            'try_again': 'Het oefenen is klaar. De vogels die je fout had komen snel terug.',
            'again': 'Nog eens oefenen',
            'next_lesson': 'Terug naar de cursus',
        },
    },
    ADVANCED_COURSE_FR: {
        'locale': 'fr',
        'index_name': 'marketing-course-advanced-fr',
        'lesson_name': 'marketing-course-advanced-fr-lesson',
        'practice_name': 'marketing-course-advanced-fr-practice',
        'srs': True,
        'ui': {
            'level': 'Avancé',
            'beta': _beta_ui('fr', 'Advanced birding course, French (early beta preview)'),
            'index_title': 'Cours d’ornithologie avancé pour l’Europe du Nord-Ouest : goélands, fauvettes, limicoles et oiseaux égarés | Motmot',
            'index_description': (
                'Cours d’ornithologie avancé gratuit pour la France, la Belgique, les Pays-Bas, le Royaume-Uni, l’Allemagne et la Scandinavie : '
                'grands goélands, pouillots sibériens, bécasseaux, oiseaux de mer vus de la côte, femelles de canards et raretés, '
                'avec photos, sons et révisions espacées.'
            ),
            'crumb_course': 'Cours d’ornithologie avancé',
            'crumb_lesson': 'Leçon {week}',
            'syllabus_name': 'Leçon {week} : {title}',
            'lesson_title': 'Leçon {week} : {title} | Cours d’ornithologie avancé | Motmot',
            'lesson_description': '{subtitle}. Leçon {week} du cours d’ornithologie avancé de Motmot pour l’Europe du Nord-Ouest, avec photos, sons et révisions espacées.',
            'h1': 'Ornithologie avancée : Europe du Nord-Ouest',
            'lead': (
                'Tu sais distinguer un Pouillot véloce d’un Pouillot fitis et un Bécasseau variable d’un Bécasseau minute. Maintenant, on avance groupe par groupe : '
                'grands goélands, pouillots sibériens, bécasseaux et chevaliers, oiseaux de mer observés depuis la côte par tempête d’automne, '
                'femelles de canards et oiseaux égarés qui apparaissent quand le vent tourne. Quarante leçons avec photos, sons et '
                'beaucoup de révisions, pour que les oiseaux déjà vus reviennent juste avant que tu ne les oublies. Gratuit, et sans compte.'
            ),
            'start': 'Commencer la leçon 1',
            'practice': 'S’entraîner',
            'how_title': 'Comment se déroule une leçon',
            'steps': [
                ('Groupe par groupe', 'Une famille à la fois : ce qui distingue des oiseaux qui se ressemblent, et les mots pour le décrire.'),
                ('Saisons et migration', 'Quand chaque oiseau est présent, et où en Europe du Nord-Ouest il est commun ou égaré.'),
                ('Photos et sons', 'Des questions avec une photo, un enregistrement ou les deux, y compris sur les femelles, les jeunes et les plumages d’hiver.'),
                ('Révision', 'Les oiseaux que tu rates reviennent vite, ceux que tu connais plus tard. Dans « S’entraîner », tu trouves les oiseaux à réviser.'),
            ],
            'all_title': 'Toutes les leçons',
            'all_lead': 'Une leçon sur cinq est une révision. Ta progression et les oiseaux à réviser sont enregistrés dans ce navigateur, et dans ton compte si tu es connecté.',
            'parts': [
                (1, 'Bloc 1 : goélands et sternes'), (6, 'Bloc 2 : fauvettes et pouillots'), (11, 'Bloc 3 : limicoles'), (16, 'Bloc 4 : oiseaux de mer vus de la côte'),
                (21, 'Bloc 5 : canards et oies'), (26, 'Bloc 6 : oiseaux des milieux ouverts'), (31, 'Bloc 7 : oiseaux égarés'), (36, 'Bloc 8 : pour les vrais connaisseurs'),
            ],
            'birds_count': '{n} oiseaux',
            'minutes_short': '{n} min',
            'kicker': 'Ornithologie avancée · Leçon {week} · {minutes} minutes',
            'today': 'Aujourd’hui : {n} oiseaux',
            'anchor': 'oiseau',
            'to_quiz': 'Aller au quiz',
            'photo_by': 'Photo :',
            'unknown': 'inconnu',
            'bird_word': 'Oiseau',
            'of_word': 'sur',
            'look_for': 'Comment le reconnaître',
            'where_when': 'Où et quand',
            'recording': 'Enregistrement :',
            'dont_confuse': 'À ne pas confondre avec :',
            'quiz': 'Quiz',
            'quiz_questions': '{n} questions',
            'quiz_sound_only': ', son uniquement',
            'quiz_with_review': ', avec des oiseaux à réviser mêlés aux autres',
            'quiz_tail': '. Tes réponses déterminent quand chaque oiseau reviendra.',
            'quiz_start': 'Commencer le quiz',
            'outside': 'Cette semaine, dehors',
            'lessons_nav': 'Leçons',
            'prev': '← Leçon {week}',
            'all_lessons': 'Toutes les leçons',
            'next': 'Leçon {week} →',
            'sound_label': {'song': 'Chant', 'call': 'Cri', 'other': 'Son'},
            'practice_title': 'S’entraîner',
            'practice_lead': 'Dix questions sur les oiseaux dont c’est le tour de revenir. Une bonne réponse éloigne l’oiseau, une mauvaise le ramène demain.',
            'practice_start': 'Commencer l’entraînement',
            'practice_back': 'Retour au cours',
        },
        'js': {
            'done_line': 'Terminé · {score} bonnes réponses sur {total}',
            'continue': 'Continuer avec la leçon {week}',
            'progress': '{done} leçons sur {total} terminées',
            'question_n_of': 'Question {n} sur {total}',
            'review': ' · révision',
            'which_see': 'Quel est cet oiseau ?',
            'which_hear': 'Quel oiseau entends-tu ?',
            'which_both': 'Quel est cet oiseau ? Regarde et écoute.',
            'right': 'Bravo, c’est {name}.',
            'wrong': 'C’était {name}.',
            'next_question': 'Question suivante',
            'see_score': 'Voir mon score',
            'good': 'Bien joué ! La leçon {week} est terminée.',
            'try_again': 'La leçon {week} est terminée. Regarde encore les oiseaux que tu as ratés et réessaie.',
            'again': 'Refaire le quiz',
            'next_lesson': 'Passer à la leçon suivante',
            'no_questions': 'Il n’y a pas encore de questions de quiz pour cette leçon.',
            'show_plumage': True,
            'photo_shows': 'Cette photo montre : {label}.',
            'loading': 'Chargement…',
            'due_count': '{n} oiseaux à réviser',
            'none_due': 'Rien à réviser pour le moment. Reviens plus tard, ou relis une leçon.',
            'plumage_words': {
                'male': 'mâle', 'female': 'femelle',
                'adult': 'adulte', 'immature': 'immature', 'juvenile': 'juvénile', 'chick': 'poussin',
                'breeding': 'plumage nuptial', 'non-breeding': 'plumage internuptial', 'eclipse': 'plumage d’éclipse',
            },
        },
        'practice_js': {
            'good': 'Bien joué ! L’entraînement est terminé.',
            'try_again': 'L’entraînement est terminé. Les oiseaux que tu as ratés reviendront bientôt.',
            'again': 'S’entraîner encore',
            'next_lesson': 'Retour au cours',
        },
    },
}

# The English edition of the Lithuanian course says what the British course says, about Lithuania.
SITES[LT_COURSE_EN]['js'] = SITES[UK_COURSE]['js']
SITES[LT_COURSE_EN]['ui'] = {
    **SITES[UK_COURSE]['ui'],
    'beta': _beta_ui('en', 'Beginners course, Lithuania, English (early beta preview)'),
    'index_title': 'Bird course for beginners: learn the birds of Lithuania | Motmot',
    'index_description': (
        'Free online bird course for beginners: learn to recognise the birds of Lithuania in twenty short '
        'lessons, from the Great Tit in your garden to the cranes on the bogs. With photos, sounds and a quiz.'
    ),
    'h1': 'Birds of Lithuania: a bird course for beginners',
    'lead': (
        'Learn to recognise the birds of Lithuania in twenty short lessons. You start with the tits and the '
        'Blackbird near your home and finish with cranes and storks in the wetlands. Each lesson takes about ten '
        'minutes, with photos, sounds and a quiz. Free, and no account needed.'
    ),
    'steps': [
        ('Introduction', 'Where we are and what you will learn: the garden, the pond, the meadow.'),
        *SITES[UK_COURSE]['ui']['steps'][1:],
    ],
}


def _fmt(template: str, **values) -> str:
    return template.format(**values)


def _js_ui(course: str, **overrides) -> dict:
    """The texts and keys the page scripts need; courses with spaced repetition also get their storage keys."""
    site = SITES[course]
    ui = {**site['js'], 'storage_key': f'course:{course}:progress', **overrides}
    if site.get('srs'):
        ui['srs_key'] = f'course:{course}:srs'
        ui['api_base'] = f'/api/courses/{course}'
    return ui


def lesson_slug(lesson: dict, course: str = COURSE) -> str:
    return slugify(text(lesson['title'], SITES[course]['locale']))


def lesson_path(week: int, course: str = COURSE) -> str:
    lesson = next(l for l in course_lessons(course) if l['week'] == week)
    return reverse(SITES[course]['lesson_name'], kwargs={'week': week, 'slug': lesson_slug(lesson, course)})


def course_paths(course: str = COURSE) -> list[str]:
    """Logical paths of a course's pages, for the sitemap (each served in its own language only)."""
    return [reverse(SITES[course]['index_name'])] + [lesson_path(l['week'], course) for l in course_lessons(course)]


def _indexed_courses() -> list[str]:
    """Courses in a language Google may index; the others (French for now) stay out of the sitemaps."""
    return [course for course, site in SITES.items() if site['locale'] in INDEXED_LOCALES]


def all_course_paths() -> list[str]:
    return [path for course in _indexed_courses() for path in course_paths(course)]


def course_path_locales() -> dict[str, tuple[str, ...]]:
    """The one language each course page exists in."""
    return {path: (SITES[course]['locale'],) for course in _indexed_courses() for path in course_paths(course)}


def _bold(value: str) -> str:
    """Escape, then turn "**word**" into <strong>word</strong>."""
    return mark_safe(re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', html.escape(value or '')))


def _paragraphs(value: str) -> list[str]:
    return [_bold(p) for p in re.split(r'\n\s*\n', value or '') if p.strip()]


def _own_language_only(request, path: str, locale: str):
    """A course is written in one language: other languages go to that course page."""
    if locale_from_request(request) != locale:
        query = request.META.get('QUERY_STRING')
        return redirect(localize_path(path, locale) + (f'?{query}' if query else ''))
    return None


def _context(request, *, title, description, path, breadcrumbs, extra_json_ld=None, **extra):
    context = base_context(
        request, title=title, description=description, path=path, breadcrumbs=breadcrumbs,
        extra_json_ld=extra_json_ld, **extra,
    )
    # One language only: no hreflang alternates, and x-default is the course page itself.
    context['locale_alternates'] = []
    context['hreflang_alternates'] = []
    context['locale_default_url'] = context['canonical_url']
    context['nav_section'] = 'course'
    return context


def _course_index(request, course: str):
    site = SITES[course]
    locale, ui = site['locale'], site['ui']
    path = reverse(site['index_name'])
    if response := _own_language_only(request, path, locale):
        return response
    payload = course_payload(course, locale)
    parts = dict(ui['parts'])
    part_starts = sorted(parts)
    lessons = []
    for row in payload['lessons']:
        week = row['week']
        is_start = week in parts
        is_end = week + 1 in parts or week == payload['lessons'][-1]['week']
        meta = row['subtitle']
        if row['bird_count']:
            meta += ' · ' + _fmt(ui['birds_count'], n=row['bird_count'])
        meta += ' · ' + _fmt(ui['minutes_short'], n=row['minutes'])
        lessons.append({
            **row,
            'href': localize_path(lesson_path(week, course), locale),
            'meta': meta,
            'part_heading': parts.get(week, ''),
            'opens_list': is_start,
            'closes_list': is_end,
        })
    origin = canonical_origin(request)
    course_ld = {
        '@context': 'https://schema.org',
        '@type': 'Course',
        'name': payload['title'],
        'description': payload['subtitle'],
        'inLanguage': locale,
        'educationalLevel': ui.get('level', 'Beginner'),
        'isAccessibleForFree': True,
        'url': origin + localize_path(path, locale),
        'provider': {'@type': 'Organization', 'name': 'Motmot', 'url': origin + SITE_HOME},
        'hasCourseInstance': {'@type': 'CourseInstance', 'courseMode': 'online', 'courseWorkload': 'PT10M'},
        'syllabusSections': [
            {
                '@type': 'Syllabus',
                'name': _fmt(ui['syllabus_name'], week=row['week'], title=row['title']),
                'description': row['subtitle'],
            }
            for row in payload['lessons']
        ],
    }
    context = _context(
        request,
        title=ui['index_title'],
        description=ui['index_description'],
        path=path,
        breadcrumbs=[('Home', SITE_HOME), (ui['crumb_course'], path)],
        extra_json_ld=[course_ld],
        course=payload,
        lessons=lessons,
        ui=ui,
        js_ui=_js_ui(course),
        practice_href=localize_path(reverse(site['practice_name']), locale) if site.get('srs') else '',
    )
    return render(request, 'marketing/course_index.html', context)


def _course_lesson(request, course: str, week: int, slug: str):
    site = SITES[course]
    locale, ui = site['locale'], site['ui']
    try:
        payload = lesson_payload(course, week, locale)
    except LessonNotFound:
        raise Http404
    path = lesson_path(week, course)
    if slug != lesson_slug(next(l for l in course_lessons(course) if l['week'] == week), course):
        return redirect(localize_path(path, locale), permanent=True)
    if response := _own_language_only(request, path, locale):
        return response

    birds = []
    for bird in payload['birds']:
        # Comparison blocks shown after this bird's card, each with the photos of the two birds compared.
        compares = [c for c in payload['compares'] if c['after_species_id'] == bird['species_id'] and len(c['pair']) == 2]
        bold = {m.lower() for line in bird['look_for'] for m in re.findall(r'\*\*(.+?)\*\*', line)}
        words = [
            w for w in payload['words']
            if any(b.startswith(w['term'].lower()[:max(4, len(w['term']) - 2)]) for b in bold)
        ]
        labels = ui['sound_label']
        birds.append({
            **bird,
            'look_for_html': [_bold(line) for line in bird['look_for']],
            'words': words,
            'compares': compares,
            'photo': bird['images'][0] if bird['images'] else None,
            'sound_label': labels.get(bird['sound']['type'], labels['other']),
        })

    weeks = [l['week'] for l in course_lessons(course)]
    prev_week = week - 1 if week - 1 in weeks else None
    next_week = week + 1 if week + 1 in weeks else None
    quiz_data = {
        key: payload[key]
        for key in ('week', 'kind', 'birds', 'quiz', 'review_birds', 'known_species', 'lookalikes')
    }
    quiz = payload['quiz']
    quiz_intro = _fmt(ui['quiz_questions'], n=quiz['questions'])
    if quiz['kind'] == 'sound':
        quiz_intro += ui['quiz_sound_only']
    if quiz['review_questions'] and payload['kind'] != 'review':
        quiz_intro += ui['quiz_with_review']
    quiz_intro += ui['quiz_tail']
    course_path = reverse(site['index_name'])
    context = _context(
        request,
        title=_fmt(ui['lesson_title'], week=week, title=payload['title']),
        description=_fmt(ui['lesson_description'], subtitle=payload['subtitle'], week=week),
        path=path,
        breadcrumbs=[
            ('Home', SITE_HOME),
            (ui['crumb_course'], course_path),
            (_fmt(ui['crumb_lesson'], week=week), path),
        ],
        lesson=payload,
        intro_html=_paragraphs(payload['intro']),
        birds=birds,
        course_href=localize_path(course_path, locale),
        prev_href=localize_path(lesson_path(prev_week, course), locale) if prev_week else '',
        next_href=localize_path(lesson_path(next_week, course), locale) if next_week else '',
        next_week=next_week,
        quiz_json=mark_safe(json.dumps(quiz_data, ensure_ascii=False).replace('</', '<\\/')),
        ui=ui,
        js_ui=_js_ui(course),
        kicker=_fmt(ui['kicker'], week=week, minutes=payload['minutes']),
        today=_fmt(ui['today'], n=len(birds)),
        quiz_intro=quiz_intro,
        prev_label=_fmt(ui['prev'], week=week - 1),
        next_label=_fmt(ui['next'], week=next_week) if next_week else '',
    )
    return render(request, 'marketing/course_lesson.html', context)


def _course_practice(request, course: str):
    """Ten questions with the birds that are due, from the spaced repetition in this browser."""
    site = SITES[course]
    locale, ui = site['locale'], site['ui']
    path = reverse(site['practice_name'])
    if response := _own_language_only(request, path, locale):
        return response
    course_path = reverse(site['index_name'])
    context = _context(
        request,
        title=f"{ui['practice_title']} | {ui['crumb_course']} | Motmot",
        description=ui['practice_lead'],
        path=path,
        breadcrumbs=[('Home', SITE_HOME), (ui['crumb_course'], course_path), (ui['practice_title'], path)],
        ui=ui,
        js_ui=_js_ui(course, **site.get('practice_js', {})),
        course_href=localize_path(course_path, locale),
    )
    context['noindex'] = True
    return render(request, 'marketing/course_practice.html', context)


@require_GET
def course_index(request):
    return _course_index(request, COURSE)


@require_GET
def course_lesson(request, week: int, slug: str):
    return _course_lesson(request, COURSE, week, slug)


@require_GET
def course_index_uk(request):
    return _course_index(request, UK_COURSE)


@require_GET
def course_lesson_uk(request, week: int, slug: str):
    return _course_lesson(request, UK_COURSE, week, slug)


@require_GET
def course_index_lt(request):
    return _course_index(request, LT_COURSE)


@require_GET
def course_lesson_lt(request, week: int, slug: str):
    return _course_lesson(request, LT_COURSE, week, slug)


@require_GET
def course_index_lt_en(request):
    return _course_index(request, LT_COURSE_EN)


@require_GET
def course_lesson_lt_en(request, week: int, slug: str):
    return _course_lesson(request, LT_COURSE_EN, week, slug)


@require_GET
def course_index_advanced(request):
    return _course_index(request, ADVANCED_COURSE)


@require_GET
def course_lesson_advanced(request, week: int, slug: str):
    return _course_lesson(request, ADVANCED_COURSE, week, slug)


@require_GET
def course_practice_advanced(request):
    return _course_practice(request, ADVANCED_COURSE)


@require_GET
def course_index_advanced_nl(request):
    return _course_index(request, ADVANCED_COURSE_NL)


@require_GET
def course_lesson_advanced_nl(request, week: int, slug: str):
    return _course_lesson(request, ADVANCED_COURSE_NL, week, slug)


@require_GET
def course_practice_advanced_nl(request):
    return _course_practice(request, ADVANCED_COURSE_NL)


@require_GET
def course_index_advanced_fr(request):
    return _course_index(request, ADVANCED_COURSE_FR)


@require_GET
def course_lesson_advanced_fr(request, week: int, slug: str):
    return _course_lesson(request, ADVANCED_COURSE_FR, week, slug)


@require_GET
def course_practice_advanced_fr(request):
    return _course_practice(request, ADVANCED_COURSE_FR)


# The courses on offer, for the overview page: (course, level, region, language).
COURSE_OVERVIEW = [
    (COURSE, 'Beginners', 'Netherlands', 'Dutch'),
    (UK_COURSE, 'Beginners', 'United Kingdom', 'English'),
    (LT_COURSE, 'Beginners', 'Lithuania', 'Lithuanian'),
    (LT_COURSE_EN, 'Beginners', 'Lithuania', 'English'),
    (ADVANCED_COURSE, 'Advanced', 'North-West Europe', 'English'),
    (ADVANCED_COURSE_NL, 'Advanced', 'North-West Europe', 'Dutch'),
    (ADVANCED_COURSE_FR, 'Advanced', 'North-West Europe', 'French'),
]
COURSES_PATH = '/site/courses/'


def course_overview() -> list[dict]:
    """Every course on offer, for the overview page and the app."""
    rows = []
    for course, level, region, language in COURSE_OVERVIEW:
        site = SITES[course]
        rows.append({
            'course': course,
            'level': level,
            'title': site['ui']['h1'],
            'href': localize_path(reverse(site['index_name']), site['locale']),
            'region': region,
            'language': language,
            'lessons': len(course_lessons(course)),
            'beta': bool(site['ui'].get('beta')),
        })
    return rows


@require_GET
def courses_overview_api(request):
    """The same list as JSON, for the mobile app."""
    return JsonResponse({'courses': course_overview()})


@require_GET
def courses_overview(request):
    """Which countries and languages have a beginners or advanced course, and a form to ask for another."""
    if response := _own_language_only(request, COURSES_PATH, 'en'):
        return response
    groups: dict[str, list[dict]] = {}
    for row in course_overview():
        groups.setdefault(row['level'], []).append(row)
    context = _context(
        request,
        title='Bird courses by country and language | Motmot',
        description=(
            'Free bird identification courses from Motmot: beginners and advanced courses for the Netherlands, '
            'the United Kingdom, Lithuania and North-West Europe, in English, Dutch, French and Lithuanian. Ask for a course in your country or language.'
        ),
        path=COURSES_PATH,
        breadcrumbs=[('Home', SITE_HOME), ('Courses', COURSES_PATH)],
        groups=groups,
        sent=request.GET.get('sent', ''),
    )
    return render(request, 'marketing/courses_overview.html', context)


# Texts the apps need that the website pages do not have, per course language. The apps fetch these
# together with the website texts of a course (see ``course_texts``), so a course is written once.
APP_COURSE_TEXTS = {
    'nl': {
        'bird_n_of': 'Vogel {n} van {total}',
        'start_birds': 'Begin met vogel 1',
        'back': 'Terug',
        'next_bird': 'Volgende vogel',
        'listen': 'Luister',
        'listen_to': 'Luister naar de {name}',
        'lesson_done': 'Les {week} klaar',
        'back_to_course': 'Terug naar de cursus',
        'finish_lesson': 'Les afronden',
        'lesson_load_error': 'De les kon niet worden geladen.',
        'course_load_error': 'De cursus kon niet worden geladen.',
        'retry': 'Opnieuw proberen',
        'lessons_done': '{done} van {total} lessen klaar',
        'practice_button': 'Oefenen',
        'loading': 'Laden…',
        'none_due': 'Er is nu niets aan de beurt. Kom later terug, of bekijk een les nog eens.',
        'due_count': '{n} vogels om te herhalen',
        'which_both': 'Welke vogel is dit?',
        'next_lesson_button': 'Volgende les',
        'here_start': 'Begin hier',
        'start_lesson': 'Start les',
        'course_complete': 'Je hebt de hele cursus gedaan!',
        'repeat_hint': 'Herhaal een les wanneer je wilt.',
        'opens_after': 'Gaat open na les {n}',
        'step_n_of': 'Stap {n} van {total}',
        'unlock_hint': 'Een les gaat open als je de vorige hebt gedaan.',
    },
    'en': {
        'bird_n_of': 'Bird {n} of {total}',
        'start_birds': 'Start with bird 1',
        'back': 'Back',
        'next_bird': 'Next bird',
        'listen': 'Listen',
        'listen_to': 'Listen to the {name}',
        'lesson_done': 'Lesson {week} done',
        'back_to_course': 'Back to the course',
        'finish_lesson': 'Finish lesson',
        'lesson_load_error': 'The lesson could not be loaded.',
        'course_load_error': 'The course could not be loaded.',
        'retry': 'Try again',
        'lessons_done': '{done} of {total} lessons done',
        'practice_button': 'Practice',
        'loading': 'Loading…',
        'none_due': 'Nothing is due right now. Come back later, or have another look at a lesson.',
        'due_count': '{n} birds to repeat',
        'which_both': 'Which bird is this?',
        'next_lesson_button': 'Next lesson',
        'here_start': 'Start here',
        'start_lesson': 'Start lesson',
        'course_complete': 'You have done the whole course!',
        'repeat_hint': 'Repeat a lesson whenever you like.',
        'opens_after': 'Opens after lesson {n}',
        'step_n_of': 'Step {n} of {total}',
        'unlock_hint': 'A lesson opens when you have done the one before.',
    },
    'lt': {
        'bird_n_of': '{n} paukštis iš {total}',
        'start_birds': 'Pradėti nuo 1 paukščio',
        'back': 'Atgal',
        'next_bird': 'Kitas paukštis',
        'listen': 'Klausyti',
        'listen_to': 'Klausyti: {name}',
        'lesson_done': '{week} pamoka baigta',
        'back_to_course': 'Atgal į kursą',
        'finish_lesson': 'Baigti pamoką',
        'lesson_load_error': 'Nepavyko įkelti pamokos.',
        'course_load_error': 'Nepavyko įkelti kurso.',
        'retry': 'Bandyti dar kartą',
        'lessons_done': 'Baigta pamokų: {done} iš {total}',
        'practice_button': 'Treniruotis',
        'loading': 'Įkeliama…',
        'none_due': 'Šiuo metu nėra ką kartoti. Sugrįžk vėliau arba peržiūrėk pamoką.',
        'due_count': 'Paukščių pakartoti: {n}',
        'which_both': 'Koks čia paukštis?',
        'next_lesson_button': 'Kita pamoka',
        'here_start': 'Pradėk čia',
        'start_lesson': 'Pradėti pamoką',
        'course_complete': 'Baigei visą kursą!',
        'repeat_hint': 'Pamokas gali kartoti kada tik nori.',
        'opens_after': 'Atsirakins po {n} pamokos',
        'step_n_of': '{n} žingsnis iš {total}',
        'unlock_hint': 'Pamoka atsirakina, kai baigi ankstesnę.',
    },
    'fr': {
        'bird_n_of': 'Oiseau {n} sur {total}',
        'start_birds': 'Commencer par l’oiseau 1',
        'back': 'Retour',
        'next_bird': 'Oiseau suivant',
        'listen': 'Écouter',
        'listen_to': 'Écouter : {name}',
        'lesson_done': 'Leçon {week} terminée',
        'back_to_course': 'Retour au cours',
        'finish_lesson': 'Terminer la leçon',
        'lesson_load_error': 'Impossible de charger la leçon.',
        'course_load_error': 'Impossible de charger le cours.',
        'retry': 'Réessayer',
        'lessons_done': '{done} leçons sur {total} terminées',
        'practice_button': 'S’entraîner',
        'loading': 'Chargement…',
        'none_due': 'Rien à réviser pour le moment. Reviens plus tard, ou relis une leçon.',
        'due_count': '{n} oiseaux à réviser',
        'which_both': 'Quel est cet oiseau ?',
        'next_lesson_button': 'Leçon suivante',
        'here_start': 'Commence ici',
        'start_lesson': 'Commencer la leçon',
        'course_complete': 'Tu as terminé tout le cours !',
        'repeat_hint': 'Refais une leçon quand tu veux.',
        'opens_after': 'S’ouvre après la leçon {n}',
        'step_n_of': 'Étape {n} sur {total}',
        'unlock_hint': 'Une leçon s’ouvre quand tu as terminé la précédente.',
    },
}
# What the apps take from a course's website texts (``ui`` entries; the quiz texts in ``js`` come whole).
APP_UI_KEYS = (
    'h1', 'start', 'all_title', 'kicker', 'today', 'to_quiz', 'quiz_start', 'quiz', 'photo_by', 'unknown', 'look_for', 'where_when',
    'recording', 'dont_confuse', 'outside', 'birds_count', 'minutes_short', 'sound_label', 'syllabus_name',
    'practice', 'practice_title', 'practice_lead', 'practice_start', 'practice_back', 'quiz_questions',
    'quiz_sound_only', 'quiz_with_review',
)


def course_texts(course: str) -> dict:
    """Everything an app needs to write the pages of one course in the course's own language."""
    site = SITES[course]
    texts = dict(APP_COURSE_TEXTS[site['locale']])
    texts.update({k: site['ui'][k] for k in APP_UI_KEYS if k in site['ui']})
    texts.update({k: v for k, v in site['js'].items() if k not in ('storage_key', 'srs_key', 'api_base')})
    return {
        'course': course,
        'locale': site['locale'],
        'srs': bool(site.get('srs')),
        'texts': texts,
        # What the practice page says differently from a lesson quiz.
        'practice_texts': dict(site.get('practice_js', {})),
    }


@require_GET
def courses_texts_api(request, slug: str):
    """The texts of one course, for the mobile app."""
    if slug not in SITES:
        raise Http404
    return JsonResponse(course_texts(slug))
