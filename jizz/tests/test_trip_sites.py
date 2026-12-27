from django.test import SimpleTestCase

from jizz.trips.sites import pick_sites, specialty_codes

HOTSPOTS = {f'L{n}': {'name': f'Spot {n}', 'region': 'Cauca', 'country': 'CO'} for n in range(1, 6)}


class PickSitesTestCase(SimpleTestCase):
    def test_busiest_public_hotspots_first(self):
        counts = [('L2', 20), ('L9', 90), ('L1', 50), ('L3', 10), ('L4', 8)]
        sites = pick_sites(counts, 200, HOTSPOTS.get)
        # L9 is a personal location: busiest, never shown.
        self.assertEqual([s['id'] for s in sites], ['L1', 'L2', 'L3'])
        self.assertEqual(sites[0], {'id': 'L1', 'name': 'Spot 1', 'region': 'Cauca', 'country': 'CO', 'records': 50})

    def test_a_few_records_do_not_make_a_site(self):
        self.assertEqual(pick_sites([('L1', 4)], 4, HOTSPOTS.get), [])

    def test_a_bird_that_is_everywhere_gets_no_sites(self):
        self.assertEqual(pick_sites([('L1', 40), ('L2', 30)], 1000, HOTSPOTS.get), [])

    def test_no_records(self):
        self.assertEqual(pick_sites([], 0, HOTSPOTS.get), [])


class SpecialtyCodesTestCase(SimpleTestCase):
    def test_a_country_covers_its_region_packs(self):
        country = specialty_codes('CO')
        self.assertTrue(set(specialty_codes('CO-ANDES')) == set(country))
        self.assertGreater(len(country), 7)  # the country trip alone has seven endemics
