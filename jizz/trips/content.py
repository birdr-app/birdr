"""Trip prep content: which species a trip covers, and the JSON files that hold its texts.

Layout under ``jizz/trips/data/``:

- ``species/<ebird-code>.json``: ``look_for`` lines, shared by every country.
- ``groups/<group-slug>.json``: ``about`` and ``false_friend`` texts, shared by every country.
- ``<cc>/scope.json``: hand-made changes to the species list (``add``, ``drop``), ``first_day``,
  ``group_overrides`` and regional specialities.
- ``<cc>-<region>/``: a region pack, the same files as a country (see ``is_region``). Its species
  are hand-picked in ``scope.json`` (``"manual": true``) and never repeat the country's own.
- A trip over several countries (``BALTICS``, ``IBERIA``, ``BRITISHISLES``) has its own id and lists ``countries`` in
  ``TRIPS``; its region packs list the ``countries`` their birds are recorded under (the Canary
  Islands under ``ES``, Madeira and the Azores under ``PT``).
- ``<cc>/units.json``: groups, units and the endemics units, written by ``trip_prep_units``.
- ``<cc>/texts.json``: ``here`` texts for groups and species, and the endemics chapter.
- ``lookalikes/<here>__<home>.json``: how to tell a local bird from a lookalike at home (for a
  European birder), shared by every country that lists the pair in ``scope.json``'s ``lookalikes``.

Texts are ``{"en": ..., "nl": ...}`` objects, like the courses.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent / 'data'
LOOKALIKES_DIR = DATA_DIR / 'lookalikes'

# Countries with Trip prep content, and the languages their texts exist in.
TRIPS: dict[str, dict] = {
    'LK': {'name': {'en': 'Sri Lanka', 'nl': 'Sri Lanka'}, 'languages': ('en', 'nl')},
    'SC': {'name': {'en': 'Seychelles', 'nl': 'Seychellen'}, 'languages': ('en', 'nl')},
    'UG': {'name': {'en': 'Uganda', 'nl': 'Oeganda'}, 'languages': ('en', 'nl')},
    'CR': {'name': {'en': 'Costa Rica', 'nl': 'Costa Rica'}, 'languages': ('en', 'nl')},
    'MA': {'name': {'en': 'Morocco', 'nl': 'Marokko'}, 'languages': ('en', 'nl')},
    'DO': {'name': {'en': 'Dominican Republic', 'nl': 'Dominicaanse Republiek'}, 'languages': ('en', 'nl')},
    'NZ': {'name': {'en': 'New Zealand', 'nl': 'Nieuw-Zeeland'}, 'languages': ('en', 'nl')},
    'AU': {'name': {'en': 'Australia', 'nl': 'Australië'}, 'languages': ('en', 'nl')},
    'AU-WETTROPICS': {
        'name': {'en': 'Wet Tropics and Cape York', 'nl': 'Wet Tropics en Kaap York'},
        'languages': ('en', 'nl'),
        'parent': 'AU',
    },
    'AU-TOPEND': {
        'name': {'en': 'Top End and Kimberley', 'nl': 'Top End en Kimberley'},
        'languages': ('en', 'nl'),
        'parent': 'AU',
    },
    'AU-REDCENTRE': {
        'name': {'en': 'Red Centre and outback', 'nl': 'Rode Centrum en outback'},
        'languages': ('en', 'nl'),
        'parent': 'AU',
    },
    'AU-SOUTHWEST': {
        'name': {'en': 'South-west', 'nl': 'Zuidwest'},
        'languages': ('en', 'nl'),
        'parent': 'AU',
    },
    'AU-TASMANIA': {
        'name': {'en': 'Tasmania', 'nl': 'Tasmanië'},
        'languages': ('en', 'nl'),
        'parent': 'AU',
    },
    'AU-SOUTHEAST': {
        'name': {'en': 'South-east heath and mallee', 'nl': 'Zuidoost: heide en mallee'},
        'languages': ('en', 'nl'),
        'parent': 'AU',
    },
    'IBERIA': {
        'name': {'en': 'Iberia', 'nl': 'Iberië'},
        'languages': ('en', 'nl'),
        'countries': ['ES', 'PT'],
    },
    'IBERIA-CANARIES': {
        'name': {'en': 'Canary Islands', 'nl': 'Canarische Eilanden'},
        'languages': ('en', 'nl'),
        'parent': 'IBERIA',
        'countries': ['ES'],
    },
    'IBERIA-MADEIRA': {
        'name': {'en': 'Madeira', 'nl': 'Madeira'},
        'languages': ('en', 'nl'),
        'parent': 'IBERIA',
        'countries': ['PT'],
    },
    'IBERIA-AZORES': {
        'name': {'en': 'Azores', 'nl': 'Azoren'},
        'languages': ('en', 'nl'),
        'parent': 'IBERIA',
        'countries': ['PT'],
    },
    'TH': {'name': {'en': 'Thailand', 'nl': 'Thailand'}, 'languages': ('en', 'nl')},
    'ZA': {'name': {'en': 'South Africa', 'nl': 'Zuid-Afrika'}, 'languages': ('en', 'nl')},
    'ZA-FYNBOS': {
        'name': {'en': 'Fynbos and the Cape', 'nl': 'Fynbos en de Kaap'},
        'languages': ('en', 'nl'),
        'parent': 'ZA',
    },
    'ZA-KAROO': {
        'name': {'en': 'Karoo and Kalahari', 'nl': 'Karoo en Kalahari'},
        'languages': ('en', 'nl'),
        'parent': 'ZA',
    },
    'ZA-LOWVELD': {
        'name': {'en': 'Kruger and the Lowveld', 'nl': 'Kruger en de Lowveld'},
        'languages': ('en', 'nl'),
        'parent': 'ZA',
    },
    'ZA-NATAL': {
        'name': {'en': 'KwaZulu-Natal and Zululand', 'nl': 'KwaZulu-Natal en Zululand'},
        'languages': ('en', 'nl'),
        'parent': 'ZA',
    },
    'ZA-HIGHVELD': {
        'name': {'en': 'Highveld and Drakensberg', 'nl': 'Highveld en Drakensberg'},
        'languages': ('en', 'nl'),
        'parent': 'ZA',
    },
    'ZA-GARDENROUTE': {
        'name': {'en': 'Garden Route and Eastern Cape', 'nl': 'Garden Route en Oost-Kaap'},
        'languages': ('en', 'nl'),
        'parent': 'ZA',
    },
    'KH': {'name': {'en': 'Cambodia', 'nl': 'Cambodja'}, 'languages': ('en', 'nl')},
    'BR': {'name': {'en': 'Brazil', 'nl': 'Brazilië'}, 'languages': ('en', 'nl')},
    'BR-ATLANTIC': {
        'name': {'en': 'Atlantic Forest', 'nl': 'Atlantisch regenwoud'},
        'languages': ('en', 'nl'),
        'parent': 'BR',
    },
    'BR-PANTANAL': {
        'name': {'en': 'Pantanal', 'nl': 'Pantanal'},
        'languages': ('en', 'nl'),
        'parent': 'BR',
    },
    'BR-CERRADO': {
        'name': {'en': 'Cerrado', 'nl': 'Cerrado'},
        'languages': ('en', 'nl'),
        'parent': 'BR',
    },
    'BR-AMAZON': {
        'name': {'en': 'Amazon', 'nl': 'Amazone'},
        'languages': ('en', 'nl'),
        'parent': 'BR',
    },
    'BR-NORTHEAST': {
        'name': {'en': 'North-east', 'nl': 'Noordoosten'},
        'languages': ('en', 'nl'),
        'parent': 'BR',
    },
    'BR-SOUTH': {
        'name': {'en': 'South', 'nl': 'Zuiden'},
        'languages': ('en', 'nl'),
        'parent': 'BR',
    },
    'CO': {'name': {'en': 'Colombia', 'nl': 'Colombia'}, 'languages': ('en', 'nl')},
    'CO-CARIBBEAN': {
        'name': {'en': 'Caribbean coast and Santa Marta', 'nl': 'Caribische kust en Santa Marta'},
        'languages': ('en', 'nl'),
        'parent': 'CO',
    },
    'CO-CHOCO': {
        'name': {'en': 'Chocó and the Western Andes', 'nl': 'Chocó en de Westelijke Andes'},
        'languages': ('en', 'nl'),
        'parent': 'CO',
    },
    'CO-ANDES': {
        'name': {'en': 'Central and Eastern Andes', 'nl': 'Centrale en Oostelijke Andes'},
        'languages': ('en', 'nl'),
        'parent': 'CO',
    },
    'CO-AMAZON': {
        'name': {'en': 'Amazon', 'nl': 'Amazone'},
        'languages': ('en', 'nl'),
        'parent': 'CO',
    },
    'CO-LLANOS': {
        'name': {'en': 'Llanos', 'nl': 'Llanos'},
        'languages': ('en', 'nl'),
        'parent': 'CO',
    },
    'CR-CARIBBEAN': {
        'name': {'en': 'Caribbean lowlands', 'nl': 'Caribisch laagland'},
        'languages': ('en', 'nl'),
        'parent': 'CR',
    },
    'CR-HIGHLANDS': {
        'name': {'en': 'Highlands', 'nl': 'Hooglanden'},
        'languages': ('en', 'nl'),
        'parent': 'CR',
    },
    'CR-SOUTHPACIFIC': {
        'name': {'en': 'South Pacific', 'nl': 'Zuid-Pacific'},
        'languages': ('en', 'nl'),
        'parent': 'CR',
    },
    'CR-NORTHPACIFIC': {
        'name': {'en': 'North Pacific', 'nl': 'Noord-Pacific'},
        'languages': ('en', 'nl'),
        'parent': 'CR',
    },
    'BALTICS': {
        'name': {'en': 'Baltics', 'nl': 'Baltische staten'},
        'languages': ('en', 'nl'),
        'countries': ['EE', 'LV', 'LT'],
    },
    'MX': {'name': {'en': 'Mexico', 'nl': 'Mexico'}, 'languages': ('en', 'nl')},
    'MX-BAJA': {
        'name': {'en': 'Baja California', 'nl': 'Baja California'},
        'languages': ('en', 'nl'),
        'parent': 'MX',
    },
    'MX-NORTH': {
        'name': {'en': 'North and the Sierra Madre Occidental', 'nl': 'Noorden en de Sierra Madre Occidental'},
        'languages': ('en', 'nl'),
        'parent': 'MX',
    },
    'MX-WEST': {
        'name': {'en': 'West Mexico and the Pacific slope', 'nl': 'West-Mexico en de Pacifische helling'},
        'languages': ('en', 'nl'),
        'parent': 'MX',
    },
    'MX-CENTRAL': {
        'name': {'en': 'Central highlands and the Gulf slope', 'nl': 'Centraal hoogland en de Golfhelling'},
        'languages': ('en', 'nl'),
        'parent': 'MX',
    },
    'MX-SOUTH': {
        'name': {'en': 'Oaxaca and Chiapas', 'nl': 'Oaxaca en Chiapas'},
        'languages': ('en', 'nl'),
        'parent': 'MX',
    },
    'MX-YUCATAN': {
        'name': {'en': 'Yucatan Peninsula', 'nl': 'Yucatán'},
        'languages': ('en', 'nl'),
        'parent': 'MX',
    },
    'IN': {'name': {'en': 'India', 'nl': 'India'}, 'languages': ('en', 'nl')},
    'IN-WESTHIMALAYA': {
        'name': {'en': 'Western Himalaya', 'nl': 'Westelijke Himalaya'},
        'languages': ('en', 'nl'),
        'parent': 'IN',
    },
    'IN-SIKKIM': {
        'name': {'en': 'Darjeeling and Sikkim', 'nl': 'Darjeeling en Sikkim'},
        'languages': ('en', 'nl'),
        'parent': 'IN',
    },
    'IN-LADAKH': {
        'name': {'en': 'Ladakh and the high Himalaya', 'nl': 'Ladakh en de hoge Himalaya'},
        'languages': ('en', 'nl'),
        'parent': 'IN',
    },
    'IN-NORTHEAST': {
        'name': {'en': 'Northeast India', 'nl': 'Noordoost-India'},
        'languages': ('en', 'nl'),
        'parent': 'IN',
    },
    'IN-WESTERNGHATS': {
        'name': {'en': 'Western Ghats and the south', 'nl': 'Westelijke Ghats en het zuiden'},
        'languages': ('en', 'nl'),
        'parent': 'IN',
    },
    'IN-CENTRAL': {
        'name': {'en': 'Central India and its tiger forests', 'nl': 'Midden-India en zijn tijgerbossen'},
        'languages': ('en', 'nl'),
        'parent': 'IN',
    },
    'IN-DESERT': {
        'name': {'en': 'Kutch, Gujarat and the Thar desert', 'nl': 'Kutch, Gujarat en de Thar-woestijn'},
        'languages': ('en', 'nl'),
        'parent': 'IN',
    },
    'IN-ANDAMAN': {
        'name': {'en': 'Andaman and Nicobar Islands', 'nl': 'Andamanen en Nicobaren'},
        'languages': ('en', 'nl'),
        'parent': 'IN',
    },
    'JP': {'name': {'en': 'Japan', 'nl': 'Japan'}, 'languages': ('en', 'nl')},
    'JP-HOKKAIDO': {
        'name': {'en': 'Hokkaido', 'nl': 'Hokkaido'},
        'languages': ('en', 'nl'),
        'parent': 'JP',
    },
    'JP-KYUSHU': {
        'name': {'en': 'Kyushu and Tsushima', 'nl': 'Kyushu en Tsushima'},
        'languages': ('en', 'nl'),
        'parent': 'JP',
    },
    'JP-RYUKYU': {
        'name': {'en': 'Ryukyu Islands', 'nl': 'Ryukyu-eilanden'},
        'languages': ('en', 'nl'),
        'parent': 'JP',
    },
    'JP-OGASAWARA': {
        'name': {'en': 'Izu and Ogasawara islands', 'nl': 'Izu- en Ogasawara-eilanden'},
        'languages': ('en', 'nl'),
        'parent': 'JP',
    },
    'BRITISHISLES': {
        'name': {'en': 'British Isles', 'nl': 'Britse Eilanden'},
        'languages': ('en', 'nl'),
        'countries': ['GB', 'IE'],
    },
    # Some photos are unreviewed picks: see each scope.json and approve them on /trip-photos.
    'FR': {'name': {'en': 'France', 'nl': 'Frankrijk'}, 'languages': ('en', 'nl')},
    'IS': {'name': {'en': 'Iceland', 'nl': 'IJsland'}, 'languages': ('en', 'nl')},
    # South-eastern Europe: one trip over 11 countries (a row per country in the trip list), with three packs.
    # Some photos are unreviewed picks: see each scope.json and approve them on /trip-photos.
    'SEEUROPE': {
        'name': {'en': 'South-eastern Europe', 'nl': 'Zuidoost-Europa'},
        'languages': ('en', 'nl'),
        'countries': ['SI', 'HR', 'BA', 'RS', 'ME', 'AL', 'MK', 'BG', 'RO', 'MD', 'GR'],
    },
    'SEEUROPE-MEDITERRANEAN': {
        'name': {'en': 'Greece and the Adriatic coast', 'nl': 'Griekenland en de Adriatische kust'},
        'languages': ('en', 'nl'),
        'parent': 'SEEUROPE',
        'countries': ['GR', 'AL', 'ME', 'HR', 'SI', 'BA', 'MK'],
    },
    'SEEUROPE-DELTA': {
        'name': {'en': 'Danube Delta and the Black Sea', 'nl': 'Donaudelta en de Zwarte Zee'},
        'languages': ('en', 'nl'),
        'parent': 'SEEUROPE',
        'countries': ['RO', 'BG', 'MD'],
    },
    'SEEUROPE-MOUNTAINS': {
        'name': {'en': 'Alps, Carpathians and Balkan mountains', 'nl': 'Alpen, Karpaten en Balkangebergten'},
        'languages': ('en', 'nl'),
        'parent': 'SEEUROPE',
        'countries': ['SI', 'HR', 'BA', 'ME', 'BG', 'RO', 'RS'],
    },
    # The Alps: Switzerland and Austria as one trip (a row per country in the trip list), with four packs.
    # Some photos are unreviewed picks, see each scope.json and approve them on /trip-photos.
    'ALPS': {
        'name': {'en': 'Alps', 'nl': 'Alpen'},
        'languages': ('en', 'nl'),
        'countries': ['CH', 'AT'],
    },
    'ALPS-HIGH': {
        'name': {'en': 'High Alps above the tree line', 'nl': 'Hoge Alpen boven de boomgrens'},
        'languages': ('en', 'nl'),
        'parent': 'ALPS',
        'countries': ['CH', 'AT'],
    },
    'ALPS-FOREST': {
        'name': {'en': 'Mountain forests and alpine valleys', 'nl': 'Berg- en dalbossen van de Alpen'},
        'languages': ('en', 'nl'),
        'parent': 'ALPS',
        'countries': ['CH', 'AT'],
    },
    'ALPS-LAKES': {
        'name': {'en': 'Lakes and wetlands', 'nl': 'Meren en moerassen'},
        'languages': ('en', 'nl'),
        'parent': 'ALPS',
        'countries': ['CH', 'AT'],
    },
    'ALPS-WARM': {
        'name': {'en': 'Warm valleys and the Pannonian steppe', 'nl': 'Warme dalen en de Pannonische steppe'},
        'languages': ('en', 'nl'),
        'parent': 'ALPS',
        'countries': ['AT', 'CH'],
    },
    # The Nordics: Norway, Sweden and Finland as one trip (a row per country in the trip list), with three packs.
    # Some photos are unreviewed picks, see each scope.json and approve them on /trip-photos.
    'NORDICS': {
        'name': {'en': 'Nordics', 'nl': 'Noordse landen'},
        'languages': ('en', 'nl'),
        'countries': ['NO', 'SE', 'FI'],
    },
    'NORDICS-TAIGA': {
        'name': {'en': 'Taiga forests and bogs', 'nl': 'Taigabossen en venen'},
        'languages': ('en', 'nl'),
        'parent': 'NORDICS',
        'countries': ['FI', 'SE', 'NO'],
    },
    'NORDICS-FJELL': {
        'name': {'en': 'Fjell and tundra', 'nl': 'Fjell en toendra'},
        'languages': ('en', 'nl'),
        'parent': 'NORDICS',
        'countries': ['NO', 'SE', 'FI'],
    },
    'NORDICS-COAST': {
        'name': {'en': 'Seabird cliffs and the Arctic coast', 'nl': 'Vogelrotsen en de Arctische kust'},
        'languages': ('en', 'nl'),
        'parent': 'NORDICS',
        'countries': ['NO', 'SE', 'FI'],
    },
    # The United States: country trip of the widespread birds (best-month records in at least four of the six lower-48
    # regions) plus eight region packs by group of states. Published: some photos are unreviewed picks, approve them on /trip-photos.
    'US': {'name': {'en': 'United States', 'nl': 'Verenigde Staten'}, 'languages': ('en', 'nl')},
    'US-NORTHEAST': {
        'name': {'en': 'Northeast', 'nl': 'Noordoosten'},
        'languages': ('en', 'nl'),
        'parent': 'US',
    },
    'US-SOUTHEAST': {
        'name': {'en': 'Southeast and Florida', 'nl': 'Zuidoosten en Florida'},
        'languages': ('en', 'nl'),
        'parent': 'US',
    },
    'US-TEXAS': {
        'name': {'en': 'Texas and the Gulf Coast', 'nl': 'Texas en de Golfkust'},
        'languages': ('en', 'nl'),
        'parent': 'US',
    },
    'US-MIDWEST': {
        'name': {'en': 'Great Lakes and the Plains', 'nl': 'Grote Meren en de Prairies'},
        'languages': ('en', 'nl'),
        'parent': 'US',
    },
    'US-ROCKIES': {
        'name': {'en': 'Rockies and the Southwest', 'nl': 'Rocky Mountains en het Zuidwesten'},
        'languages': ('en', 'nl'),
        'parent': 'US',
    },
    'US-PACIFIC': {
        'name': {'en': 'Pacific coast and Northwest', 'nl': 'Pacifische kust en Noordwesten'},
        'languages': ('en', 'nl'),
        'parent': 'US',
    },
    'US-ALASKA': {
        'name': {'en': 'Alaska', 'nl': 'Alaska'},
        'languages': ('en', 'nl'),
        'parent': 'US',
    },
    'US-HAWAII': {
        'name': {'en': 'Hawaii', 'nl': 'Hawaï'},
        'languages': ('en', 'nl'),
        'parent': 'US',
    },
    # West Africa: Mauritania to Nigeria as one trip (a row per country in the trip list), with five packs.
    # Cabo Verde is a pack but not a row: its birds are not the mainland's. Some photos are unreviewed picks,
    # see each scope.json and approve them on /trip-photos.
    'WESTAFRICA': {
        'name': {'en': 'West Africa', 'nl': 'West-Afrika'},
        'languages': ('en', 'nl'),
        'countries': ['MR', 'SN', 'GM', 'GW', 'GN', 'SL', 'LR', 'CI', 'GH', 'TG', 'BJ', 'NG', 'ML', 'BF', 'NE'],
    },
    'WESTAFRICA-GAMBIA': {
        'name': {'en': 'The Gambia and Senegal', 'nl': 'Gambia en Senegal'},
        'languages': ('en', 'nl'),
        'parent': 'WESTAFRICA',
        'countries': ['GM', 'SN'],
    },
    'WESTAFRICA-FOREST': {
        'name': {'en': 'Upper Guinea rainforest', 'nl': 'Regenwoud van Boven-Guinea'},
        'languages': ('en', 'nl'),
        'parent': 'WESTAFRICA',
        'countries': ['GH', 'CI', 'LR', 'SL', 'GN'],
    },
    'WESTAFRICA-SAHEL': {
        'name': {'en': 'Savanna and Sahel', 'nl': 'Savanne en Sahel'},
        'languages': ('en', 'nl'),
        'parent': 'WESTAFRICA',
        'countries': ['ML', 'BF', 'NE', 'NG', 'BJ', 'GH', 'TG', 'SN', 'MR'],
    },
    'WESTAFRICA-COAST': {
        'name': {'en': 'Coastal wetlands and waders', 'nl': 'Kustwetlanden en steltlopers'},
        'languages': ('en', 'nl'),
        'parent': 'WESTAFRICA',
        'countries': ['MR', 'SN', 'GM', 'GW', 'GH', 'TG', 'BJ', 'NG', 'GN', 'SL'],
    },
    'WESTAFRICA-CAPEVERDE': {
        'name': {'en': 'Cabo Verde', 'nl': 'Kaapverdië'},
        'languages': ('en', 'nl'),
        'parent': 'WESTAFRICA',
        'countries': ['CV'],
    },
    # Madagascar: country trip over the classic route plus three packs. Photos are unreviewed picks, approve them on /trip-photos.
    'MG': {'name': {'en': 'Madagascar', 'nl': 'Madagaskar'}, 'languages': ('en', 'nl')},
    'MG-NORTH': {
        'name': {'en': 'Far north: Masoala to Ankarana', 'nl': 'Verre noorden: Masoala tot Ankarana'},
        'languages': ('en', 'nl'),
        'parent': 'MG',
    },
    'MG-WEST': {
        'name': {'en': 'Dry forests of the west', 'nl': 'Droogbossen van het westen'},
        'languages': ('en', 'nl'),
        'parent': 'MG',
    },
    'MG-SOUTH': {
        'name': {'en': 'Spiny forest and the south-west', 'nl': 'Doornbos en het zuidwesten'},
        'languages': ('en', 'nl'),
        'parent': 'MG',
    },
    # The Caucasus: Armenia, Georgia and Azerbaijan as one trip, with four packs.
    'CAUCASUS': {
        'name': {'en': 'Caucasus', 'nl': 'Kaukasus'},
        'languages': ('en', 'nl'),
        'countries': ['AM', 'GE', 'AZ'],
    },
    'CAUCASUS-HIGH': {
        'name': {'en': 'High Caucasus', 'nl': 'Hoge Kaukasus'},
        'languages': ('en', 'nl'),
        'parent': 'CAUCASUS',
        'countries': ['AM', 'GE', 'AZ'],
    },
    'CAUCASUS-FOREST': {
        'name': {'en': 'Caucasus forests', 'nl': 'Bossen van de Kaukasus'},
        'languages': ('en', 'nl'),
        'parent': 'CAUCASUS',
        'countries': ['AM', 'GE', 'AZ'],
    },
    'CAUCASUS-STEPPE': {
        'name': {'en': 'Steppe, semi-desert and gorges', 'nl': 'Steppe, halfwoestijn en kloven'},
        'languages': ('en', 'nl'),
        'parent': 'CAUCASUS',
        'countries': ['AM', 'GE', 'AZ'],
    },
    'CAUCASUS-WETLANDS': {
        'name': {'en': 'Batumi, coasts and wetlands', 'nl': 'Batumi, kusten en moerassen'},
        'languages': ('en', 'nl'),
        'parent': 'CAUCASUS',
        'countries': ['AM', 'GE', 'AZ'],
    },
    # The Arabian Peninsula: seven countries as one trip (a row per country in the trip list), with five packs.
    # Some photos are unreviewed picks: see each scope.json and approve them on /trip-photos.
    'ARABIA': {
        'name': {'en': 'Arabian Peninsula', 'nl': 'Arabisch Schiereiland'},
        'languages': ('en', 'nl'),
        'countries': ['SA', 'YE', 'OM', 'AE', 'QA', 'BH', 'KW'],
    },
    'ARABIA-SOUTHWEST': {
        'name': {'en': 'Asir and Yemen highlands', 'nl': 'Asir en het Jemenitische hoogland'},
        'languages': ('en', 'nl'),
        'parent': 'ARABIA',
        'countries': ['SA', 'YE'],
    },
    'ARABIA-DHOFAR': {
        'name': {'en': 'Dhofar and the monsoon south', 'nl': 'Dhofar en het moessonzuiden'},
        'languages': ('en', 'nl'),
        'parent': 'ARABIA',
        'countries': ['OM', 'YE'],
    },
    'ARABIA-DESERT': {
        'name': {'en': 'Desert and steppe', 'nl': 'Woestijn en steppe'},
        'languages': ('en', 'nl'),
        'parent': 'ARABIA',
        'countries': ['SA', 'OM', 'AE', 'QA', 'KW', 'BH', 'YE'],
    },
    'ARABIA-COAST': {
        'name': {'en': 'Coasts, mudflats and islands', 'nl': 'Kusten, wadplaten en eilanden'},
        'languages': ('en', 'nl'),
        'parent': 'ARABIA',
        'countries': ['OM', 'AE', 'SA', 'QA', 'BH', 'KW', 'YE'],
    },
    'ARABIA-SOCOTRA': {
        'name': {'en': 'Socotra', 'nl': 'Socotra'},
        'languages': ('en', 'nl'),
        'parent': 'ARABIA',
        'countries': ['YE'],
    },
    # The Philippines: the widespread birds, with four packs by island group.
    # Many photos are unreviewed picks: see each scope.json and approve them on /trip-photos.
    'PH': {
        'name': {'en': 'Philippines', 'nl': 'Filipijnen'},
        'languages': ('en', 'nl'),
    },
    'PH-LUZON': {
        'name': {'en': 'Luzon', 'nl': 'Luzon'},
        'languages': ('en', 'nl'),
        'parent': 'PH',
    },
    'PH-PALAWAN': {
        'name': {'en': 'Palawan', 'nl': 'Palawan'},
        'languages': ('en', 'nl'),
        'parent': 'PH',
    },
    'PH-VISAYAS': {
        'name': {'en': 'Visayas and Mindoro', 'nl': 'Visayas en Mindoro'},
        'languages': ('en', 'nl'),
        'parent': 'PH',
    },
    'PH-MINDANAO': {
        'name': {'en': 'Mindanao, Bohol, Leyte and Samar', 'nl': 'Mindanao, Bohol, Leyte en Samar'},
        'languages': ('en', 'nl'),
        'parent': 'PH',
    },
    # Canada: the widespread birds, with five packs by group of provinces (split from eBird records per province).
    # Draft: photos and texts are not reviewed yet. American Herring Gull, Hudsonian Whimbrel, Northern Yellow Warbler
    # and Western Warbling Vireo need a CountrySpecies row for CA (repair_species_countries).
    'CA': {'name': {'en': 'Canada', 'nl': 'Canada'}, 'languages': ('en', 'nl'), 'draft': True},
    'CA-PACIFIC': {
        'name': {'en': 'British Columbia', 'nl': 'Brits-Columbia'},
        'languages': ('en', 'nl'),
        'parent': 'CA',
        'draft': True,
    },
    'CA-PRAIRIES': {
        'name': {'en': 'Prairies', 'nl': 'Prairies'},
        'languages': ('en', 'nl'),
        'parent': 'CA',
        'draft': True,
    },
    'CA-EAST': {
        'name': {'en': 'Ontario and Quebec', 'nl': 'Ontario en Quebec'},
        'languages': ('en', 'nl'),
        'parent': 'CA',
        'draft': True,
    },
    'CA-ATLANTIC': {
        'name': {'en': 'Atlantic Canada', 'nl': 'Atlantisch Canada'},
        'languages': ('en', 'nl'),
        'parent': 'CA',
        'draft': True,
    },
    'CA-NORTH': {
        'name': {'en': 'The North', 'nl': 'Het hoge noorden'},
        'languages': ('en', 'nl'),
        'parent': 'CA',
        'draft': True,
    },
}

LANGUAGES = ('en', 'nl')

# Ids that older apps and links still use: Spain became Iberia (Spain and Portugal) in November 2026.
TRIP_ALIASES = {'ES': 'IBERIA', 'ES-CANARIES': 'IBERIA-CANARIES'}


def resolve_trip(code: str) -> str:
    """The current trip id for ``code``, in upper case, following ``TRIP_ALIASES``."""
    code = (code or '').upper()
    return TRIP_ALIASES.get(code, code)


def db_country(trip: str) -> str:
    """The country behind a trip id: ``CR`` for ``CR`` and for the region pack ``CR-CARIBBEAN``."""
    return trip.upper().split('-')[0]


def trip_countries(trip: str) -> list[str]:
    """The countries whose birds a trip covers: one, except for a trip that spans several
    (``BALTICS`` lists ``countries`` in ``TRIPS``)."""
    return list(TRIPS.get(trip.upper(), {}).get('countries') or [db_country(trip)])


def is_region(trip: str) -> bool:
    """A region pack: extra birds for one part of a country, on top of the country's own trip."""
    return '-' in trip


def parent_trip(trip: str) -> str | None:
    return db_country(trip) if is_region(trip) else None


def region_ids(country: str) -> list[str]:
    """The published region packs of a country, in the order of ``TRIPS`` (drafts are left out)."""
    return [code for code, meta in TRIPS.items() if meta.get('parent') == country and not meta.get('draft')]

# Frequencies that count as "regular": the cut used for the main percentage.
REGULAR_FREQUENCIES = ('abundant', 'very_common', 'common', 'fairly_common', 'uncommon')
FREQUENCY_RANK = {name: rank for rank, name in enumerate(REGULAR_FREQUENCIES + ('rare', 'very_rare', 'vagrant'))}


@dataclass
class ScopeSpecies:
    species_id: int
    code: str
    name: str
    name_nl: str
    latin: str
    status: str
    frequency: str
    frequency_pct: float | None
    tax_ordering: float
    group_slug: str
    group_sort: int
    group_name: dict = field(default_factory=dict)

    @property
    def endemic(self) -> bool:
        return self.status == 'endemic'

    @property
    def commonness(self) -> tuple:
        """Sort key, commonest first. Endemics carry the fallback frequency 'rare', so they rank
        as 'uncommon' here."""
        freq = 'uncommon' if self.endemic and self.frequency not in REGULAR_FREQUENCIES else self.frequency
        return (FREQUENCY_RANK.get(freq, 99), -(self.frequency_pct or 0))


def country_dir(country: str) -> Path:
    return DATA_DIR / country.lower()


def read_json(path: Path, default=None):
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding='utf-8'))


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def load_scope(country: str) -> dict:
    scope = read_json(country_dir(country) / 'scope.json', {}) or {}
    scope.setdefault('add', [])
    scope.setdefault('drop', [])
    scope.setdefault('first_day', [])
    scope.setdefault('group_overrides', {})
    scope.setdefault('regional_specialities', [])
    scope.setdefault('lookalikes', [])
    # A region pack lists its species by hand: the country's frequency cut doesn't apply.
    scope.setdefault('manual', is_region(country))
    return scope


def lookalike_path(here: str, home: str) -> Path:
    return LOOKALIKES_DIR / f'{here}__{home}.json'


def home_codes(scope: dict, in_scope) -> list[str]:
    """Lookalike home birds that aren't in the trip itself: they need their own photos."""
    out = []
    for pair in scope.get('lookalikes', []):
        if pair['home'] not in in_scope and pair['home'] not in out:
            out.append(pair['home'])
    return out


def parent_codes(trip: str) -> list[str]:
    """The species of the country trip behind a region pack (from its units.json)."""
    parent = parent_trip(trip)
    units = read_json(country_dir(parent) / 'units.json') if parent else None
    return [c for g in (units or {}).get('groups', []) for c in g['species']]


def scope_species(country: str) -> list[ScopeSpecies]:
    """The species a trip to ``country`` covers, in taxonomic order.

    Native, endemic and introduced species from ``CountrySpecies``, regular ones only (abundant to
    uncommon) plus every endemic, then ``scope.json``'s ``add`` and ``drop`` (eBird codes).
    A region pack (``CR-CARIBBEAN``) takes only its ``add`` list, minus the birds the country's own
    trip already has. Species without an eBird group take the group of another species in their
    family.
    """
    from django.db.models import Q

    from jizz.models import CountrySpecies, Species

    scope = load_scope(country)
    if scope['manual']:
        wanted = Q(species__code__in=scope['add'])
        own = set(parent_codes(country))
        rows = list(
            CountrySpecies.objects.filter(country_id__in=trip_countries(country))
            .filter(wanted)
            .exclude(species__code__in=list(scope['drop']) + sorted(own))
            .select_related('species', 'species__species_group')
        )
    else:
        regular = Q(status__in=('native', 'introduced'), frequency__in=REGULAR_FREQUENCIES) | Q(status='endemic')
        rows = list(
            CountrySpecies.objects.filter(country_id__in=trip_countries(country))
            .filter(regular | Q(species__code__in=scope['add']))
            .exclude(species__code__in=scope['drop'])
            .select_related('species', 'species__species_group')
        )

    # A trip over several countries: a bird on more than one list counts once, at its commonest.
    best: dict[int, object] = {}
    for cs in rows:
        cur = best.get(cs.species_id)
        if cur is None or (FREQUENCY_RANK.get(cs.frequency, 99), -(cs.frequency_pct or 0)) < (
            FREQUENCY_RANK.get(cur.frequency, 99),
            -(cur.frequency_pct or 0),
        ):
            best[cs.species_id] = cs
    rows = list(best.values())

    family_group = {}
    family_ids = {cs.species.taxonomic_family_id for cs in rows if cs.species.species_group_id is None}
    if family_ids:
        for sp in Species.objects.filter(taxonomic_family_id__in=family_ids, species_group__isnull=False).select_related(
            'species_group'
        ):
            family_group.setdefault(sp.taxonomic_family_id, sp.species_group)

    groups_by_slug = {}
    out = []
    for cs in rows:
        sp = cs.species
        group = sp.species_group or family_group.get(sp.taxonomic_family_id)
        override = scope['group_overrides'].get(sp.code)
        if override:
            from jizz.models import SpeciesGroup

            group = groups_by_slug.get(override) or SpeciesGroup.objects.get(slug=override)
        if group is None:
            raise ValueError(f'No species group for {sp.code} ({sp.name}); add one to group_overrides')
        groups_by_slug[group.slug] = group
        out.append(
            ScopeSpecies(
                species_id=sp.id,
                code=sp.code,
                name=sp.name,
                name_nl=sp.name_nl or sp.name,
                latin=sp.name_latin,
                status=cs.status,
                frequency=cs.frequency or '',
                frequency_pct=cs.frequency_pct,
                tax_ordering=sp.tax_ordering or 0,
                group_slug=group.slug,
                group_sort=group.sort_order,
                group_name={'en': group.name_en, 'nl': group.name_nl},
            )
        )
    out.sort(key=lambda s: s.tax_ordering)
    return out
