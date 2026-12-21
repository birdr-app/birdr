from types import SimpleNamespace

from django.test import SimpleTestCase

from jizz.courses.sound_pick import COUNTRY_ORDER, choose, chosen_entry, rank, other_background
from jizz.courses.sound_policy import default_want, species_wants_sound, want_for_bird
from jizz.management.commands.pick_course_sounds import _dump_like

ADV = COUNTRY_ORDER['nw-europe-advanced']


def sp(latin, order=''):
    return SimpleNamespace(name_latin=latin, taxonomic_order=SimpleNamespace(name_latin=order), tax_order=order)


def rec(media_id, kinds, q='A', bg=0, country='Netherlands', who=None, seconds=30.0, playback='no'):
    return {'media_id': media_id, 'xc_id': 1000 + media_id, 'kinds': kinds, 'quality': q, 'background': bg,
            'country': country, 'recordist': who or f'rec{media_id}', 'seconds': seconds, 'playback': playback}


class PolicyTests(SimpleTestCase):
    def test_groups(self):
        self.assertEqual(default_want(sp('Phylloscopus trochilus', 'Passeriformes')), 'song')
        self.assertEqual(default_want(sp('Anser anser', 'Anseriformes')), 'call')
        self.assertEqual(default_want(sp('Cygnus olor', 'Anseriformes')), 'call')
        self.assertEqual(default_want(sp('Grus grus', 'Gruiformes')), 'call')
        self.assertEqual(default_want(sp('Strix aluco', 'Strigiformes')), 'song')
        self.assertEqual(default_want(sp('Dendrocopos major', 'Piciformes')), 'call')
        for latin, order in (('Larus argentatus', 'Charadriiformes'), ('Anas platyrhynchos', 'Anseriformes'),
                             ('Buteo buteo', 'Accipitriformes'), ('Fulica atra', 'Gruiformes'),
                             ('Calidris alpina', 'Charadriiformes'), ('Puffinus puffinus', 'Procellariiformes')):
            self.assertEqual(default_want(sp(latin, order)), 'none', latin)
            self.assertFalse(species_wants_sound(sp(latin, order)))

    def test_lesson_file_can_override_the_kind(self):
        warbler = sp('Phylloscopus inornatus', 'Passeriformes')
        self.assertEqual(want_for_bird({'sound': {}}, warbler), 'song')
        self.assertEqual(want_for_bird({'sound': {'want': 'call'}}, warbler), 'call')
        self.assertEqual(want_for_bird({'sound': {'want': 'both'}}, warbler), 'both')
        self.assertEqual(want_for_bird({'sound': {'want': 'none'}}, warbler), 'none')
        gull = sp('Larus argentatus', 'Charadriiformes')
        self.assertEqual(want_for_bird({'sound': {'want': 'call'}}, gull), 'none')
        self.assertEqual(want_for_bird({'sound': {'want': 'call', 'force': True}}, gull), 'call')
        with self.assertRaises(ValueError):
            want_for_bird({'species_id': 1, 'sound': {'want': 'shout'}}, gull)


class PickTests(SimpleTestCase):
    def test_kind_comes_first(self):
        candidates = [rec(1, ['call']), rec(2, ['song'], q='B'), rec(3, ['song', 'call'])]
        self.assertEqual([c['media_id'] for c in choose(candidates, 'song', ADV)][:2], [2, 3])
        self.assertEqual([c['media_id'] for c in choose(candidates, 'call', ADV)][:2], [1, 3])

    def test_unusable_kinds_are_left_out(self):
        candidates = [rec(1, ['begging call']), rec(2, ['alarm call', 'song']), rec(3, ['song'])]
        self.assertEqual([c['media_id'] for c in choose(candidates, 'song', ADV)], [3, 2])
        self.assertEqual(choose([rec(1, ['song'])], 'call', ADV), [])

    def test_quality_then_background_then_country(self):
        candidates = [
            rec(1, ['song'], q='B', country='United Kingdom'),
            rec(2, ['song'], q='A', bg=2, country='United Kingdom'),
            rec(3, ['song'], q='A', country='Spain'),
            rec(4, ['song'], q='A', country='Germany'),
        ]
        self.assertEqual([c['media_id'] for c in choose(candidates, 'song', ADV, n=4)], [4, 3, 2, 1])

    def test_country_order_follows_the_course(self):
        candidates = [rec(1, ['song'], country='United Kingdom'), rec(2, ['song'], country='Netherlands')]
        self.assertEqual(choose(candidates, 'song', COUNTRY_ORDER['nl-beginners'], n=1)[0]['media_id'], 2)
        self.assertEqual(choose(candidates, 'song', COUNTRY_ORDER['uk-beginners'], n=1)[0]['media_id'], 1)

    def test_different_recordists_and_limit(self):
        candidates = [rec(1, ['song'], who='A'), rec(2, ['song'], who='A'), rec(3, ['song'], who='B', q='B'),
                      rec(4, ['song'], who='C', q='C'), rec(5, ['song'], who='D', q='C')]
        self.assertEqual([c['media_id'] for c in choose(candidates, 'song', ADV)], [1, 3, 4])

    def test_own_species_is_not_background(self):
        self.assertEqual(other_background(['Erithacus rubecula'], 'Erithacus rubecula', 1), 0)
        self.assertEqual(other_background(['Erithacus rubecula', 'Parus major'], 'Erithacus rubecula', 2), 1)
        self.assertEqual(other_background(None, 'Erithacus rubecula', 3), 3)

    def test_a_clean_recording_beats_variety_of_recordists(self):
        candidates = [rec(1, ['song'], who='a'), rec(2, ['song'], who='a'), rec(3, ['song'], bg=3, who='b')]
        self.assertEqual([c['media_id'] for c in choose(candidates, 'song', ADV, n=3)], [1, 2, 3])
        noisy_first = [rec(1, ['song'], who='a'), rec(3, ['song'], bg=1, who='b'), rec(4, ['song'], bg=1, who='b')]
        self.assertEqual([c['media_id'] for c in choose(noisy_first, 'song', ADV, n=3)], [1, 3, 4])

    def test_passage_prefers_flight_calls_then_plain_calls(self):
        candidates = [rec(1, ['call']), rec(2, ['flight call']), rec(3, ['call', 'song']), rec(4, ['nocturnal flight call'])]
        self.assertEqual([c['media_id'] for c in choose(candidates, 'passage', ADV, n=4)], [2, 4, 1, 3])
        self.assertEqual(want_for_bird({'sound': {'want': 'passage'}}, sp('Anthus pratensis', 'Passeriformes')), 'passage')

    def test_one_recordist_is_reused_when_nobody_else_has_any(self):
        candidates = [rec(1, ['song'], who='A'), rec(2, ['song'], who='A')]
        self.assertEqual([c['media_id'] for c in choose(candidates, 'song', ADV)], [1, 2])

    def test_both_takes_a_song_and_a_call(self):
        candidates = [rec(1, ['song'], who='A'), rec(2, ['song'], who='B'), rec(3, ['call'], who='C', q='B')]
        picked = choose(candidates, 'both', ADV)
        self.assertEqual([(c['media_id'], c['picked_as']) for c in picked], [(1, 'song'), (3, 'call'), (2, 'song')])

    def test_flight_calls_and_entry_shape(self):
        candidates = [rec(1, ['flight call']), rec(2, ['call']), rec(3, ['nocturnal flight call'])]
        self.assertEqual([c['media_id'] for c in choose(candidates, 'flight', ADV)], [1, 3])
        entry = chosen_entry(choose(candidates, 'call', ADV)[0])
        self.assertEqual(sorted(entry), ['background_species', 'country', 'media_id', 'quality', 'recordist', 'seconds', 'type', 'xeno_canto'])
        self.assertEqual((entry['xeno_canto'], entry['type']), ('XC1002', 'call'))

    def test_neutral_tags_do_not_disqualify_but_imitations_do(self):
        self.assertEqual(len(choose([rec(1, ['song', 'other']), rec(2, ['call', 'drumming'])], 'song', ADV)), 1)
        self.assertEqual(choose([rec(1, ['song', 'mimicry']), rec(2, ['subsong']), rec(3, ['other'])], 'song', ADV), [])

    def test_long_recordings_rank_after_short_ones(self):
        self.assertLess(rank(rec(1, ['song'], seconds=40), 'song', ADV), rank(rec(2, ['song'], seconds=200), 'song', ADV))


class DumpTests(SimpleTestCase):
    def test_keeps_the_file_style(self):
        raw = '{\n  "a": "é",\n  "b": [\n    1\n  ]\n}\n'
        self.assertEqual(_dump_like(raw, {'a': 'é', 'b': [1, 2]}), '{\n  "a": "é",\n  "b": [\n    1,\n    2\n  ]\n}\n')
