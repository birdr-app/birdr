"""
Move course rows from retired species to the species they were merged into.

After a taxonomy lump/split/recode the course lesson files point at the successor, but users'
spaced-repetition rows (CourseBirdResult) and admin photo picks (CoursePhotoPick) still hang on
the retired row (Herring Gull 2268 -> European Herring Gull 11038). Picks also list media ids; the
retired species' photos were kept as hidden duplicates, so those ids are swapped for the visible
copy (Media.duplicate_of).

    python manage.py move_course_rows_to_successor --dry-run
    python manage.py move_course_rows_to_successor
"""
from django.apps import apps
from django.core.management.base import BaseCommand
from django.db import transaction

from jizz.models import CourseBirdResult, CoursePhotoPick, Species


def _remap(ids, media_by_id, successor_id):
    out = []
    for i in ids:
        m = media_by_id.get(i)
        if m is not None and m.duplicate_of_id and m.species_id == successor_id:
            i = m.duplicate_of_id
        if i not in out:
            out.append(i)
    return out


class Command(BaseCommand):
    help = "Move CourseBirdResult and CoursePhotoPick rows from retired species to their successor."

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true')

    def handle(self, *args, **opts):
        Media = apps.get_model('media', 'Media')
        moved_results = merged_results = moved_picks = dropped_picks = 0
        retired = Species.objects.filter(retired_at__isnull=False, merged_into__isnull=False)
        with transaction.atomic():
            for old in retired.order_by('id'):
                new = old.merged_into
                for r in CourseBirdResult.objects.filter(species=old):
                    other = CourseBirdResult.objects.filter(
                        user_id=r.user_id, course=r.course, species=new, plumage=r.plumage,
                    ).first()
                    if other is None:
                        r.species = new
                        r.save(update_fields=['species'])
                        moved_results += 1
                    else:
                        if r.last_seen > other.last_seen:
                            for f in ('box', 'due_at', 'last_seen', 'right', 'wrong'):
                                setattr(other, f, getattr(r, f))
                            other.save()
                        r.delete()
                        merged_results += 1
                for p in CoursePhotoPick.objects.filter(species=old):
                    if CoursePhotoPick.objects.filter(course=p.course, week=p.week, species=new).exists():
                        p.delete()
                        dropped_picks += 1
                        continue
                    ids = set(p.card) | set(p.quiz) | set(p.reject)
                    media_by_id = {m.id: m for m in Media.objects.filter(id__in=ids)}
                    p.card = _remap(p.card, media_by_id, new.id)
                    p.quiz = _remap(p.quiz, media_by_id, new.id)
                    p.reject = _remap(p.reject, media_by_id, new.id)
                    p.species = new
                    p.save()
                    moved_picks += 1
                    self.stdout.write(f'{p.course} week {p.week}: {old.name} pick -> {new.name}')
            if opts['dry_run']:
                transaction.set_rollback(True)
        would = 'would be ' if opts['dry_run'] else ''
        self.stdout.write(self.style.SUCCESS(
            f'{moved_results} results {would}moved, {merged_results} merged; '
            f'{moved_picks} picks {would}moved, {dropped_picks} dropped (successor already had one).'
        ))
