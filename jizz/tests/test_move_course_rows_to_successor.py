from datetime import timedelta
from io import StringIO

from django.apps import apps
from django.contrib.auth.models import User
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from jizz.models import CourseBirdResult, CoursePhotoPick, Species


class MoveCourseRowsToSuccessorTestCase(TestCase):
    def setUp(self):
        Media = apps.get_model('media', 'Media')
        self.new = Species.objects.create(id=11038, name='European Herring Gull', name_latin='Larus argentatus', code='euhgul1')
        self.old = Species.objects.create(
            id=2268, name='Herring Gull', name_latin='Larus argentatus argentatus', code='hergul',
            retired_at=timezone.now(), merged_into=self.new,
        )
        self.visible = Media.objects.create(species=self.new, type='image', url='https://example.com/a.jpg')
        self.hidden = Media.objects.create(
            species=self.new, type='image', url='https://example.com/a.jpg', hide=True, duplicate_of=self.visible,
        )
        self.user = User.objects.create_user('u')
        self.now = timezone.now()

    def run_command(self, *args):
        out = StringIO()
        call_command('move_course_rows_to_successor', *args, stdout=out)
        return out.getvalue()

    def test_pick_moves_and_swaps_hidden_duplicates_for_the_visible_copy(self):
        CoursePhotoPick.objects.create(course='nl-beginners', week=6, species=self.old, card=[self.hidden.id], quiz=[self.hidden.id, 5])
        self.run_command()
        pick = CoursePhotoPick.objects.get(course='nl-beginners', week=6)
        self.assertEqual(pick.species_id, self.new.id)
        self.assertEqual((pick.card, pick.quiz), ([self.visible.id], [self.visible.id, 5]))

    def test_dry_run_changes_nothing(self):
        CoursePhotoPick.objects.create(course='nl-beginners', week=6, species=self.old, card=[1])
        self.run_command('--dry-run')
        self.assertEqual(CoursePhotoPick.objects.get().species_id, self.old.id)

    def test_results_move_and_the_most_recently_seen_wins_on_a_clash(self):
        other = User.objects.create_user('v')
        make = lambda user, species, box, seen: CourseBirdResult.objects.create(
            user=user, course='nl-beginners', species=species, box=box, due_at=self.now, last_seen=seen,
        )
        make(self.user, self.old, 2, self.now)
        make(other, self.old, 3, self.now)
        make(other, self.new, 1, self.now - timedelta(days=1))
        self.run_command()
        self.assertFalse(CourseBirdResult.objects.filter(species=self.old).exists())
        self.assertEqual(CourseBirdResult.objects.get(user=self.user).species_id, self.new.id)
        self.assertEqual(CourseBirdResult.objects.get(user=other).box, 3)
