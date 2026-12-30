from datetime import date
from io import StringIO
from unittest import mock

from django.core.management import call_command
from django.test import SimpleTestCase, TestCase

from jizz.models import Species
from media.models import Media, MediaSound
from media.xeno_canto_details import (
    background_list,
    details_from_recording,
    normalise_kinds,
    parse_length,
)

RECORDING = {
    'id': '985808', 'type': 'Song, call ', 'sex': 'Male', 'stage': 'adult', 'q': 'a', 'length': '1:13',
    'also': ['Turdus merula', ' Parus major '], 'cnt': 'Netherlands', 'rec': 'Abe Bakker', 'date': '2025-04-04',
    'animal-seen': 'yes', 'playback-used': 'no',
}


class ParsingTests(SimpleTestCase):
    def test_length(self):
        self.assertEqual(parse_length('0:35'), 35.0)
        self.assertEqual(parse_length('1:23'), 83.0)
        self.assertEqual(parse_length('1:02:03'), 3723.0)
        self.assertEqual(parse_length('35'), 35.0)
        self.assertIsNone(parse_length(''))
        self.assertIsNone(parse_length('n/a'))

    def test_kinds(self):
        self.assertEqual(normalise_kinds('Song, call '), ['song', 'call'])
        self.assertEqual(normalise_kinds('nocturnal flight call'), ['nocturnal flight call'])
        self.assertEqual(normalise_kinds('song; Song'), ['song'])
        self.assertEqual(normalise_kinds(None), [])
        self.assertEqual(normalise_kinds(['Alarm call', 'call']), ['alarm call', 'call'])

    def test_free_text_types_are_mapped_to_the_fixed_vocabulary(self):
        cases = {
            'calls': ['call'], 'Flight calls': ['flight call'], 'song?': ['song'], 'canto': ['song'],
            'call and song': ['call', 'song'], 'song and call': ['song', 'call'], 'contact calls': ['call'],
            'chamado': ['call'], 'dawn song': ['song'], 'display song': ['song'], 'alarm calls': ['alarm call'],
            'begging calls': ['begging call'], 'hatchling or nestling': ['begging call'], 'imitation': ['mimicry'],
            'uncertain': [], '?': [], 'drumming': ['drumming'], 'wingbeats': ['non-vocal'], 'subsong': ['subsong'],
            'duet': ['duet'], 'call flight': ['flight call'], 'song in flight': ['song'], 'chorus': ['other'],
            'nocturnal flight call, call': ['nocturnal flight call', 'call'],
        }
        for raw, expected in cases.items():
            self.assertEqual(normalise_kinds(raw), expected, raw)

    def test_background(self):
        self.assertEqual(background_list(['Turdus merula', ' ', 'Parus major ']), ['Turdus merula', 'Parus major'])
        self.assertEqual(background_list([]), [])
        self.assertEqual(background_list(None), [])

    def test_details(self):
        d = details_from_recording(RECORDING)
        self.assertEqual(d['xc_id'], 985808)
        self.assertEqual(d['sound_kinds'], ['song', 'call'])
        self.assertEqual(d['quality'], 'A')
        self.assertEqual(d['length_s'], 73.0)
        self.assertEqual(d['background_count'], 2)
        self.assertEqual(d['recorded_on'], date(2025, 4, 4))
        self.assertEqual((d['animal_seen'], d['playback_used']), ('yes', 'no'))
        self.assertEqual(d['sex'], 'male')

    def test_odd_values(self):
        d = details_from_recording({'id': 5, 'q': 'no score', 'date': '2020-00-00', 'playback-used': 'maybe'})
        self.assertEqual((d['quality'], d['recorded_on'], d['playback_used'], d['length_s']), ('', None, 'unknown', None))


class BackfillCommandTests(TestCase):
    def setUp(self):
        self.species = Species.objects.create(name='Common Chiffchaff', name_latin='Phylloscopus collybita')
        self.a = Media.objects.create(species=self.species, type='audio', source='xeno_canto', link='https://xeno-canto.org/985808',
                                      url='https://xeno-canto.org/sounds/uploaded/X/a.mp3')
        self.b = Media.objects.create(species=self.species, type='audio', source='xeno_canto', link='https://xeno-canto.org/1',
                                      url='https://xeno-canto.org/sounds/uploaded/X/b.mp3')

    def _run(self, *args):
        out = StringIO()
        with mock.patch('media.management.commands.backfill_xeno_canto_details.Command._fetch_recordings',
                        return_value={'985808': RECORDING}):
            call_command('backfill_xeno_canto_details', *args, '--sleep', '0', stdout=out)
        return out.getvalue()

    def test_dry_run_saves_nothing(self):
        self._run('--dry-run')
        self.assertEqual(MediaSound.objects.count(), 0)

    def test_saves_found_and_counts_missing(self):
        output = self._run()
        self.assertIn('saved=1', output)
        self.assertIn('missing_at_xeno_canto=1', output)
        sound = MediaSound.objects.get(media=self.a)
        self.assertEqual((sound.xc_id, sound.quality, sound.sound_kinds), (985808, 'A', ['song', 'call']))
        self.assertFalse(MediaSound.objects.filter(media=self.b).exists())

    def test_rows_with_details_are_skipped_unless_refreshed(self):
        self._run()
        MediaSound.objects.filter(media=self.a).update(quality='C')
        self._run()
        self.assertEqual(MediaSound.objects.get(media=self.a).quality, 'C')
        self._run('--refresh')
        self.assertEqual(MediaSound.objects.get(media=self.a).quality, 'A')
