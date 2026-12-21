"""Choose the recordings of a course from the xeno-canto details stored on each recording.

Only birds that are told apart by voice get recordings (``jizz/courses/sound_policy.py``); every other bird
gets an empty ``sound.chosen``. A lesson file can say what a bird needs with ``"sound": {"want": "call"}``.

    ./manage.py pick_course_sounds nw-europe-advanced --dry-run
    ./manage.py pick_course_sounds nl-beginners --week 3
    ./manage.py pick_course_sounds uk-beginners --report /tmp/uk-sounds.md

Run ``backfill_xeno_canto_details`` first, on the database whose media ids the lesson files use.
"""

from __future__ import annotations

import json
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from jizz.courses.content import COURSES, DATA_DIR
from jizz.courses.sound_pick import COUNTRY_ORDER, candidates_for_species, choose, chosen_entry
from jizz.courses.sound_policy import want_for_bird
from jizz.models import Species

_DUMP_VARIANTS = [(i, e, t) for i in (2, 1) for e in (False, True) for t in ('\n', '')]


def _dump_like(raw: str, data) -> str:
    """Write ``data`` the way ``raw`` was written, so only the changed lines show in a diff."""
    for indent, ensure_ascii, tail in _DUMP_VARIANTS:
        if json.dumps(json.loads(raw), indent=indent, ensure_ascii=ensure_ascii) + tail == raw:
            return json.dumps(data, indent=indent, ensure_ascii=ensure_ascii) + tail
    return json.dumps(data, indent=2, ensure_ascii=False) + '\n'


def _type_label(want: str) -> str:
    return {'song': 'song', 'call': 'call', 'flight': 'call', 'passage': 'call', 'both': 'song and call'}.get(want, '')


def _problems(want: str, picks: list[dict]) -> list[str]:
    notes = []
    if want == 'none':
        return notes
    if not picks:
        return ['NO RECORDING FITS']
    best = picks[0]
    if best['quality'] != 'A':
        notes.append(f"best is quality {best['quality'] or '?'}")
    if best['background']:
        notes.append(f"{best['background']} background species")
    if len(picks) < 3:
        notes.append(f'only {len(picks)} recordings')
    if want == 'both' and not any(p['picked_as'] == 'call' for p in picks):
        notes.append('no call')
    if want == 'both' and not any(p['picked_as'] == 'song' for p in picks):
        notes.append('no song')
    return notes


class Command(BaseCommand):
    help = 'Pick course recordings (song or call) from the stored xeno-canto details; birds without a voice get none'

    def add_arguments(self, parser):
        parser.add_argument('course', help='Course slug, e.g. nw-europe-advanced (not a translation: those follow it)')
        parser.add_argument('--dry-run', action='store_true', help='Report only; do not write the lesson files')
        parser.add_argument('--week', type=int, default=None)
        parser.add_argument('--report', default='', help='Write the report (markdown) to this file')

    def handle(self, *args, **options):
        course = options['course']
        if course not in COURSES or 'translation_of' in COURSES[course]:
            raise CommandError(f'{course} is not a course with its own lesson files')
        countries = COUNTRY_ORDER.get(course, COUNTRY_ORDER['nw-europe-advanced'])
        folder = DATA_DIR / course

        species_cache: dict[int, Species] = {}
        lessons: list[tuple[Path, str, dict]] = []
        for path in sorted(folder.glob('lesson-*.json')):
            raw = path.read_text(encoding='utf-8')
            lessons.append((path, raw, json.loads(raw)))

        lines = [f'# Sounds for {course}', '', '| lesson | bird | want | picks | notes |', '|---|---|---|---|---|']
        counts = {'birds': 0, 'with_sound': 0, 'none': 0, 'problems': 0}
        has_sound: dict[int, set[int]] = {}  # week -> species ids with recordings
        changed: set[Path] = set()

        for path, raw, lesson in lessons:
            week = lesson['week']
            if options['week'] is not None and week != options['week']:
                has_sound[week] = {b['species_id'] for b in lesson.get('birds', []) if (b.get('sound') or {}).get('chosen')}
                continue
            has_sound[week] = set()
            for bird in lesson.get('birds', []):
                sid = bird['species_id']
                if sid not in species_cache:
                    species_cache[sid] = Species.objects.select_related('taxonomic_order').get(id=sid)
                species = species_cache[sid]
                want = want_for_bird(bird, species)
                name = (bird['name'].get('en') or bird['name'].get('nl')) if isinstance(bird['name'], dict) else bird['name']
                counts['birds'] += 1
                sound = bird.setdefault('sound', {})
                if want == 'none':
                    counts['none'] += 1
                    sound['chosen'] = []
                    sound['type'] = ''
                    sound.pop('available', None)
                    sound['status'] = 'no recordings: not a bird you tell apart by voice'
                    lines.append(f'| {week} | {name} | none | | |')
                    continue
                candidates = candidates_for_species(sid)
                picks = choose(candidates, want, countries)
                notes = _problems(want, picks)
                counts['with_sound'] += bool(picks)
                counts['problems'] += bool(notes)
                if not picks:
                    # Nothing fits here (e.g. every recording is held by a taxonomy split on this database):
                    # keep what the file had rather than leave the bird silent, and say so in the report.
                    notes.append('kept existing recordings' if sound.get('chosen') else 'left without recordings')
                    if sound.get('chosen'):
                        has_sound[week].add(sid)
                    lines.append(f"| {week} | {name} | {want} | | {'; '.join(notes)} |")
                    continue
                sound['chosen'] = [chosen_entry(p) for p in picks]
                sound['type'] = _type_label(want)
                sound['available'] = len(candidates)
                sound['pick'] = f'xeno-canto {want}, ' + ', '.join(countries[:3]) + ' first, quality A, no other birds'
                sound['status'] = 'chosen on stored xeno-canto details; listen before use'
                has_sound[week].add(sid)
                shown = '; '.join(
                    f"XC{p['xc_id']} {p['picked_as']}/{','.join(p['kinds'])} {p['country']} {p['quality']} {p['seconds'] or '?'}s bg{p['background']}"
                    for p in picks
                )
                lines.append(f"| {week} | {name} | {want} | {shown} | {'; '.join(notes)} |")
            self._fix_quiz(lesson, has_sound)
            changed.add(path)

        lines += ['', f"{counts['birds']} birds: {counts['with_sound']} with recordings, {counts['none']} without a voice rule, "
                      f"{counts['problems']} to check."]
        report = '\n'.join(lines) + '\n'
        if options['report']:
            Path(options['report']).write_text(report, encoding='utf-8')
        else:
            self.stdout.write(report)
        if options['dry_run']:
            self.stdout.write(self.style.WARNING('DRY RUN: lesson files not written'))
            return
        for path, raw, lesson in lessons:
            if path in changed:
                path.write_text(_dump_like(raw, lesson), encoding='utf-8')
        self.stdout.write(self.style.SUCCESS(f'Wrote {len(changed)} lesson files'))

    def _fix_quiz(self, lesson: dict, has_sound: dict[int, set[int]]) -> None:
        """A quiz that asks for sound with no bird to play falls back to photos question by question;
        say so in the file too, so the numbers match what is asked."""
        quiz = lesson.get('quiz') or {}
        modes = quiz.get('modes')
        if not modes:
            return
        pool = set(has_sound.get(lesson['week'], set()))
        for week in quiz.get('review_from') or []:
            pool |= has_sound.get(week, set())
        if not pool and any(modes.get(k) for k in ('photo_sound', 'sound')):
            quiz['modes'] = {'photo': sum(modes.values())}
