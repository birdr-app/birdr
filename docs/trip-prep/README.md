# Trip prep

A feature that gets a birder ready for a trip to a country where they only know some of the birds.
Example: a European birder travelling to Sri Lanka. This is the plan for screens, the learning
flow, progress, the content per country and the scripts that make it.

**Status:** the content pipeline is built (`jizz/trips/`, commands `trip_prep_units`,
`trip_prep_texts`, `trip_prep_media`, `trip_prep_build`, writing guide `STYLE.md`) and Sri Lanka's
content is drafted in `jizz/trips/data/lk/` with shared texts in `jizz/trips/data/{groups,species}/`.
Seychelles (`sc/`, 55 species) and Uganda (`ug/`, 202 species) followed; their species lists are
hand-picked in `scope.json`, because eBird Status & Trends models too few of their birds for the
frequency cut. Their photos are reviewed (see `sc/report.md` and `ug/report.md`) and both are
published in `TRIPS`. Australia (`au/`, 293 species, hand-picked, plus six region packs, see `regions.md`) has all its texts in English and Dutch, its photos reviewed (see `au/` report in `au-photos.md`; a few look-alike picks wait for the owner's eye) and is published in `TRIPS` with the packs. A country folder that is not in `TRIPS` counts as a draft: the test suite checks
its texts and units, but not its photos.
Iberia (`iberia/`, Spain and Portugal as one trip like the Baltics, 223 species, hand-picked, 9 lookalike pairs, no endemics chapter) has its texts in English and Dutch and its photos picked by the owner. It is published in `TRIPS`, together with the Canary Islands region pack (`iberia-canaries/`, 21 species, 4 units). Madeira (`iberia-madeira/`, 12 species) and the Azores (`iberia-azores/`, 9 species) are published too. Their photos for Trocaz Pigeon, Madeira Firecrest, Madeira Chaffinch, Azores Bullfinch, Azores Chaffinch, Monteiro's Storm-Petrel and Cory's Shearwater were picked from unreviewed candidates (Monteiro's are in-hand ringing shots, since the bird is rarely photographed in flight). The picked photos still need approving in the media review page on production. The old ids `ES` and `ES-CANARIES` still work in the API (`TRIP_ALIASES`).
Colombia (`co/`, 379 species, hand-picked from an occurrence assessment of all 1,959 species) is a draft with five region packs: `co-caribbean` (73), `co-choco` (158), `co-andes` (112), `co-amazon` (187) and `co-llanos` (50). Texts in English and Dutch are complete and the build check shows 0 errors. Card and quiz photos were picked by review agents from contact sheets and are not approved on production; 17 species with no usable photo were left out of the scopes (see each `scope.json`). Published in `TRIPS` with the five packs; check the photos on `/trip-photos`.
Thailand (`th/`, 274 species, hand-picked from GBIF/eBird record counts, 55 units, one endemic) and the Baltics (`baltics/`, one trip over Estonia, Latvia and Lithuania via `countries` in `TRIPS`, 202 species, 38 units, hand-grouped: do not re-run `trip_prep_units` for it) have texts in English and Dutch, passed the build check and are published in `TRIPS`. Their photos were picked by review agents and are not approved on production; check them on `/trip-photos`. For Thailand do not re-run `trip_prep_media` before the picks are approved, it would overwrite them.
Cambodia (`kh/`, 259 species, 52 units, three endemics) and South Africa (`za/`, 334 species, 64 units, 19 endemics) are hand-picked the same way, have texts in English and Dutch, pass the build check and are published in `TRIPS`. Their `media.json` was written from review-agent picks and is not approved on production: do not re-run `trip_prep_media` for `KH` or `ZA`. Left out for lack of usable photos: Siamese Pied Starling and Hainan Blue Flycatcher (KH); White-backed Mousebird, Greater Honeyguide and Cape Parrot (ZA). `groups/honeyguides.json` is unused.
South Africa has six region packs, all published in `TRIPS` (288 species in total): `za-fynbos` (42), `za-karoo` (35), `za-lowveld` (71), `za-natal` (79), `za-highveld` (33) and `za-gardenroute` (28). Each is hand-picked and its units are hand-grouped, so do not re-run `trip_prep_units` or `trip_prep_media` for them. Their photos are review-agent picks, not approved on production. The packs are smaller than planned because the country trip already holds most headline birds; a bird sits in exactly one pack (Denham's Bustard and Cape Eagle Owl in Highveld, Blue Bustard in Karoo). Left out for lack of usable photos include White-backed Mousebird, Tractrac Chat, Yellow-tufted Pipit, Flappet Lark and Common Reed Warbler.
British Isles (`britishisles/`, United Kingdom and Ireland as one trip via `countries` in `TRIPS`, 195 species, 39 units, 5 lookalike pairs, one endemic: Scottish Crossbill) is hand-picked (`manual`), has texts in English and Dutch and is published in `TRIPS`. Do not re-run `trip_prep_units`: its units are hand-grouped. Photos come from the approved pool on production, except Common Pheasant, European Herring Gull, Red-billed Chough and Scottish Crossbill, whose picks are from unreviewed candidates and need approving on `/trip-photos` (Scottish Crossbill has only 5 photos, check their licences). Western Barn Owl is missing because the database has no United Kingdom or Ireland record for it, and Red Grouse is covered by Willow Ptarmigan.
Mexico (`mx/`, 291 species, 55 units, six endemics) is the country trip, with six region packs, all published in `TRIPS`: `mx-baja` (Baja California, 52), `mx-north` (north and the Sierra Madre Occidental, 37), `mx-west` (West Mexico and the Pacific slope, 53), `mx-central` (central highlands and the Gulf slope, 89), `mx-south` (Oaxaca and Chiapas, 106) and `mx-yucatan` (Yucatan Peninsula, 106), 734 species in all (291 in the country trip, 443 in the packs). The split comes from GBIF's copy of eBird (`mx/occurrence.csv`, per-state records): a bird is in the country trip when it has at least 6,000 records and no region holds half of them, otherwise it goes in the region with most of its records (1,200 records minimum, 600 for endemics). Units are group-based, so do not re-run `trip_prep_units`; their titles and intros are in `texts.json`. 226 species had fewer than six approved photos: their picks are review-agent picks from unreviewed candidates, many from iNaturalist, and need approving on `/trip-photos`. Saltmarsh Willet was left out for lack of a usable photo. The species texts were written without a source check, so they need a fact check.
India (`in/`, 277 species, 50 units, four endemics) is the country trip, hand-picked for a classic north India route (Delhi, Agra, Bharatpur, Ranthambore, Corbett lowlands) because eBird Status & Trends marks most Indian birds as rare. It has eight region packs, all published in `TRIPS`, 448 species in all: `in-westhimalaya` (Western Himalaya, Uttarakhand and Himachal, 66), `in-sikkim` (Darjeeling and Sikkim, 38), `in-ladakh` (Ladakh and the high Himalaya, 30), `in-northeast` (Assam, Arunachal and the rest of the north-east, 73), `in-westernghats` (Western Ghats and the south, 75), `in-central` (tiger forests and dry woodland of central India, 39), `in-desert` (Kutch, Gujarat and the Thar, 76) and `in-andaman` (Andaman and Nicobar Islands, 51). The packs are hand-picked (`manual`), not split from per-state records: `in/occurrence.csv` holds country-wide GBIF/eBird counts only, so a bird sits in the pack where a visitor most often meets it. The Himalaya was first one pack of 134 species and was split in November 2026 into west, Sikkim and Ladakh; high mountain birds that live all along the range (Lammergeier, Golden Eagle, choughs, Chukar, snowcocks, Snow Pigeon) are in Ladakh, and birds shared by west and east (Kalij Pheasant, Spotted Forktail, Red-billed Leiothrix, Rufous Sibia, Crimson Sunbird) were put with the pack where they are most often seen; the owner can move them. Units of 2 or 3 species in the first drafts were merged so every unit now holds 4 to 7 species, and the merged unit texts are partly joined from the old ones. Units are hand-grouped: do not re-run `trip_prep_units` or `trip_prep_media` for any `IN` folder. Photos are review-agent picks from unreviewed candidates (a few species use approved photos) and need approving on `/trip-photos`; each `scope.json` lists the shaky picks and the species left out for lack of a usable photo. The species texts were written without a source check, so they need a fact check.
Japan (`jp/`, 157 species, 30 units, three endemics) is the country trip for a normal 2 to 3 week Honshu trip (Tokyo and Kanto, Karuizawa, Fuji, Japan Alps, Kyoto, Osaka, Hiroshima). It is the first trip whose species list comes from BirdNET GeoModel scores: a bird is in when its best-month score over the trip's sample areas (`jp/areas.json`) is at least 0.25, plus a handful of hand-added birds the model rates low (Copper Pheasant, Japanese Accentor, Japanese Robin, Yellow-billed Grosbeak, Japanese Leaf Warbler). Four region packs hold the rest, 143 species in all, all published in `TRIPS`: `jp-hokkaido` (Hokkaido, 56: cranes, sea eagles, Blakiston's Fish-Owl, sea ducks, auks, northern woodpeckers), `jp-kyushu` (Kyushu and Tsushima, 19: Izumi cranes, Black-faced Spoonbill, Saunders's Gull, Asian migrants), `jp-ryukyu` (Amami, Okinawa, Miyako and Yaeyama, 47, nine endemics) and `jp-ogasawara` (Izu and Ogasawara islands, 21: Pacific seabirds, Bonin White-eye, Izu Thrush). Okinawa, Amami and Yaeyama are one pack because the model cannot tell them apart. The model has no view on small-island endemics (Okinawa Rail scores 0.04), so the three island packs and Kyushu are hand-picked from eBird's species lists per region (`product/spplist`); `docs/trip-prep/audit-jp.md` lists them under *The model has no view on these*. Units are hand-grouped: do not re-run `trip_prep_units` or `trip_prep_media` for any `JP` folder. Photos are review-agent picks from unreviewed candidates (103 species had no approved photo; the rest use approved ones) and need approving on `/trip-photos`; each `scope.json` lists the shaky picks. Left out because Japan has no row for them in the country species table: Vega Gull, Siberian Pipit, Mongolian Gull and Black-backed Swamphen. Texts were written with a Wikipedia check only and need a fact check, especially plumage lines for the island endemics (Owston's Tit, Izu Robin, Iriomote Tit, Okinawa Robin).
South-eastern Europe (`seeurope/`, Slovenia, Croatia, Bosnia and Herzegovina, Serbia, Montenegro, Albania, North Macedonia, Bulgaria, Romania, Moldova and Greece as one trip via `countries` in `TRIPS`) is built and published in `TRIPS` (November 2026): `areas.json`, `scope.json` and `geoscore.csv` exist, and `units.json` (hand-titled in English and Dutch; do not re-run `trip_prep_units` without `--reset-titles` in mind: it keeps edited titles, but the slugs are group-based) and texts in English and Dutch (unit titles and intros, group `here` texts, first day, 23 new species texts; 0 errors in the build check, species texts written without a source check, so they need a fact check) and `media.json` for all four (156 of 176 / 36 / 35 / 29 species use photos already approved on production; 20 species had none or too few, so their picks are review-agent picks from unreviewed candidates that need approving on `/trip-photos`, shaky ones listed in each `scope.json`; do not re-run `trip_prep_media` for `SEEUROPE*` before they are approved) and 14 look-alike pairs (6 on the country trip, 5 Mediterranean, 2 delta, 1 mountains; 8 new pair files, e.g. Sombre vs Marsh Tit, Syrian vs Great Spotted Woodpecker, Collared vs Pied Flycatcher, Cretzschmar's vs Ortolan Bunting; the others reuse existing files), and all four entries are published (no `draft` flag; the trip list shows a row per country, "Albania – South-eastern Europe"). Kosovo is not in the database, so it is not part of the trip. The country trip is 177 birds with a best-month GeoModel score of at least 0.30 over 16 lowland places (one or two per country); three region packs hold 100 hand-picked birds: `seeurope-mediterranean` (Greece and the Adriatic coast, 36), `seeurope-delta` (Danube Delta and the Black Sea, 35) and `seeurope-mountains` (Alps, Carpathians and Balkan mountains, 29). The model rates most of the specialists low (Krüper's Nuthatch 0.04, Ural Owl 0.04, Capercaillie 0.10), so the packs are hand lists checked against eBird's species lists; Cinereous Bunting, Black-headed Bunting and Rock Ptarmigan have no model score. Area coordinates were typed by hand. Next: approve the picked photos on `/trip-photos`, fact-check the texts, then check the trip list and packs in the apps.
The texts still need a human review.

The web app has the screens (`app/src/pages/trip/`, routes `/trips`, `/trips/<cc>`, `.../families`,
`.../units/<slug>`, `.../endemics`, `.../lookalikes`), backed by `/api/trips/` (`jizz/trips/views.py`).
For a country close to home (Morocco for a Dutch birder) the screens skip what the player knows:
units whose birds are all known fold away on the trip home and count as done, a partly known unit
shows cards and quiz questions only for its new birds, and *Meet the families* gives a card only to
new groups (the known ones share one card). *Lookalikes from home* pairs trip birds with European
birds they can be taken for (`lookalikes/` and `scope.json`, see `STYLE.md`); Sri Lanka has 13 pairs.
The mobile app doesn't have the lookalikes or the folding yet. Unit quizzes are
stored as `trip_prep` games with score 0 (kept out of hiscores and best scores), so they count as
"known" everywhere. Not built yet: the `Trip` model (units done and cards seen live on the device for
now), the review screen for shaky birds, "closest bird you know" on cards, sounds, and the mobile app.

**Name:** *Trip prep* in menus; the screen title reads "Get ready for Sri Lanka" (NL: *Klaar voor
Sri Lanka*). Alternatives considered: "Bird briefing", "Destination".
Madagascar (`mg/`, 117 species, 22 units, 67 endemics) is the country trip for the classic 2 to 3 week route (Antananarivo and the Tana rice fields, Andasibe-Mantadia, Ranomafana, Isalo, Ankarafantsika), with three region packs: `mg-north` (Masoala, Marojejy, Montagne d'Ambre, Ankarana, Nosy Be, 16), `mg-west` (Kirindy, Bemaraha, Mahajanga, Kinkony and the west coast, 40) and `mg-south` (Ifaty, Zombitse, Tsimanampetsotsa, 17). All four are `draft` in `TRIPS` (built November 2026). BirdNET GeoModel is nearly blind to Madagascar's forest endemics (Helmet Vanga 0.02, Scaly Ground-Roller 0.04), so the lists are hand-picked (`manual`) from eBird province lists and knowledge of the route; `areas.json` holds hand-typed sample places and `geoscore.csv` holds the model scores used only for the widespread birds. Units are hand-grouped: do not re-run `trip_prep_units`. Texts are in English and Dutch and pass the build check; the species texts were written without a thorough source check (the writers listed their unsure species), so they need a fact check, especially the ground-rollers, Subdesert Brush-Warbler, Forest Fody and Bernier's Vanga. Production has no approved photos for the Madagascar endemics, so `media.json` holds review-agent picks from unreviewed candidates (iNaturalist and Wikimedia): approve them on `/trip-photos`, and do not re-run `trip_prep_media` for `MG*`. Left out for lack of usable photos (the candidate pools were polluted with wrong-species images): Henst's Goshawk, Nelicourvi Weaver, Forest Fody, Grey-crowned Tetraka, Green Jery, Brown Emutail, Grey Emutail (MG), Madagascar Serpent-Eagle, Roseate Tern (north), Kittlitz's and White-fronted Plover (west), Madagascar Plover (south). Many remaining picks are flagged as doubtful identity (jeries, newtonias, tetrakas, vangas, swifts, terns): check them first on `/trip-photos`. Three look-alike pairs: Malagasy Pond Heron vs Squacco Heron, Madagascar vs Common Kestrel, Kelp vs Great Black-backed Gull. The database's Barn Owl row for Madagascar is American Barn Owl, so the owl is not in the trip. Next: approve photos, fact-check the texts, then drop `draft`.
The Nordics (`nordics/`, Norway, Sweden and Finland as one trip via `countries` in `TRIPS`, 169 species, 30 units) is the country trip for a normal summer trip from Skåne to Tromsø and Rovaniemi, with three region packs: `nordics-taiga` (taiga forests and bogs of Finland, Sweden and the Pasvik valley, 27: grouse, owls, woodpeckers, Siberian Jay and Siberian Tit, Pine Grosbeak, the eastern warblers and buntings), `nordics-fjell` (Dovrefjell, Abisko, Kilpisjärvi and the Finnmark plateau, 15: ptarmigans, Dotterel, Rough-legged Buzzard, Snow and Lapland Bunting, Ring Ouzel) and `nordics-coast` (Runde, Røst, Varanger, Hornøya, Stora Karlsö and the Baltic archipelagos, 25: the auks, Gannet, skuas, storm-petrels, King and Steller's Eider). All four were `draft` when built (December 2026) and are published since the same month. The country list is the GeoModel best-month cut over 16 hand-typed lowland places (`areas.json`, score at least 0.40) with the specialists moved into the packs; Eurasian Wren and Common Reed Bunting are hand-added, and the passage waders and geese (Curlew Sandpiper, Little Stint, Red Knot, Grey Plover, Sanderling, Brent, Pink-footed, White-fronted and Tundra Bean Goose, Bar-tailed Godwit) are left out. The model is blind to most northern specialists (Siberian Tit 0.15, Rock Ptarmigan 0.09), so the packs are hand lists. Units are hand-grouped, not the generated ones: do not re-run `trip_prep_units`. Photos: all species use photos approved on production except Common Pheasant, European Herring Gull, Spotted Nutcracker, Red-flanked Bluetail and Siberian Jay, whose picks are unreviewed (reused from the South-eastern Europe and Japan trips; Siberian Jay picked from the Swedish and Norwegian records): approve them on `/trip-photos`. Texts are in English and Dutch; the facts were written with a Wikipedia/eBird check only and need a fact check. Nine look-alike pairs (Thrush vs Common Nightingale, Parrot vs Common Crossbill, Siberian vs Willow Tit, Boreal vs Little Owl, Rustic vs Reed Bunting, Spotted Nutcracker vs Eurasian Jay, Arctic vs Willow Warbler, Rough-legged vs Common Buzzard, Iceland vs Herring Gull) plus Hooded vs Carrion Crow. Geoscores are in `nordics/geoscore.csv`; production needs `trip_prep_geoscore --country NORDICS --from-csv` after a deploy. Next: approve photos, fact-check the texts, then drop `draft`.

The Alps (`alps/`, Switzerland and Austria as one trip via `countries: ['CH', 'AT']` in `TRIPS`; built and published December 2026) have a country trip of 107 birds and four region packs: `alps-high` (above the tree line, 16), `alps-forest` (montane forest and alpine valleys, 18), `alps-lakes` (lakes and wetlands, 45) and `alps-warm` (warm dry valleys and the Pannonian steppe, 20). Why this split: a visitor to the Alps meets four quite different sets of birds, and each is reached with a different kind of trip (cable cars and passes, forest walks, lakeside hides, dry slopes and steppe). Liechtenstein, the French, Italian, German and Slovenian Alps are not part of it. The country list is every bird with a best-month BirdNET GeoModel score of at least 0.30 over 14 valley-floor and lakeside places (192 birds), minus the birds that sit in a pack (a pack wins over the country rule), northern winter visitors and vagrants, feral and introduced birds and birds a visitor will hardly meet; the packs are hand lists checked against eBird's species lists for CH and AT, because the model has no elevation input and cannot tell a valley from a summit (it still rates Alpine Chough 0.41, Crested Tit 0.91, Wallcreeper 0.23, Black Grouse 0.27, Rock Ptarmigan and Western Capercaillie low). Rock Ptarmigan, Western Capercaillie, Hazel Grouse, Ural Owl, Tengmalm's Owl, Wallcreeper, Snowfinch and the steppe birds (Great Bustard, Saker Falcon, Imperial Eagle) are hard to find; the unit intros say so. 23 birds overlap with `seeurope-mountains` (Alpine Chough, Wallcreeper, Crested Tit and so on): the two trips are separate and may both be used. Units are hand-grouped (do not re-run `trip_prep_units`); 12 new look-alike pairs were written (e.g. Alpine vs Common Swift, Willow vs Marsh Tit, Saker vs Peregrine Falcon). Texts are English and Dutch and pass the build check; species texts are the shared ones, only Saker Falcon is new, and the unit intros and group texts were written without a source check. 200 of the 206 species and every look-alike home bird but European Herring Gull use photos already approved on production (read from the local database); Common Pheasant, White-winged Snowfinch, Rock Bunting and Spotted Nutcracker reuse the unreviewed picks of South-eastern Europe, and Citril Finch and Saker Falcon were picked by eye from unreviewed candidates: approve them on `/trip-photos`. Next: check those photos, fact-check the texts, load `geoscore.csv` after a deploy (`trip_prep_geoscore --country ALPS --from-csv`), then check the live trip.
The United States (`us/`, 258 species, 54 units) is the country trip of the widespread birds, with eight region packs by group of states, 708 species in all, all published in `TRIPS` (built December 2026, `draft` dropped 20 December 2026): `us-northeast` (Northeast, 17), `us-southeast` (Southeast and Florida, 36), `us-texas` (Texas and the Gulf Coast, 59), `us-midwest` (Great Lakes and the Plains, 13), `us-rockies` (Rockies and the Southwest, 113), `us-pacific` (Pacific coast and Northwest, 78), `us-alaska` (65) and `us-hawaii` (69). The split comes from GBIF's copy of eBird per state group (`us/occurrence.csv`, fetched with `trip_prep_occurrence --country US --pack US-NORTHEAST=...`; the region codes are at most 12 characters, so the Midwest is `US-MIDWEST`): a bird is in the country trip when its share of the checklist records is at least 1 in 10,000 in four of the six lower-48 regions; otherwise it goes to the lower-48 region where its share is highest (at least 1 in 100,000 and 2,000 records), or to Alaska or Hawaii when most of its records are there. A first version gave Alaska birds that are mostly recorded in the lower 48 (Varied Thrush, Black Oystercatcher, Surfbird) to the Alaska pack because Alaska has few records overall; those were moved to the Pacific and Rockies packs afterwards (Alaska keeps a bird only when at least 20% of its US records are there). The eastern packs are small on purpose: most eastern birds are widespread and sit in the country trip. Writers dropped vagrants and escapes from each pool; the dropped birds are in each `scope.json` `notes`. Units are hand-grouped: do not re-run `trip_prep_units` for any `US` folder, it wipes them. Ten look-alike pairs (American vs Carrion Crow, American vs Eurasian Wigeon, Chimney vs Common Swift, Blue vs Eurasian Jay, and so on). 30 introduced birds had no approved photo (parrots, Hawaii's francolins, munias, bulbuls, Saltmarsh Willet): their picks are by eye from unreviewed candidates and need approving on `/trip-photos`; identification is doubtful for Mitred vs Red-masked Parakeet, Lilac- vs Red-crowned Amazon, African Silverbill, Japanese Bush Warbler and Warbling White-eye. Texts are in English and Dutch, written without a thorough source check, so they need a fact check. Next: approve the photos, fact-check the texts.

West Africa (`westafrica/`, fifteen countries as one trip via `countries` in `TRIPS`: Mauritania, Senegal, The Gambia, Guinea-Bissau, Guinea, Sierra Leone, Liberia, Côte d'Ivoire, Ghana, Togo, Benin, Nigeria, Mali, Burkina Faso and Niger; built December 2026, all six entries published) has a country trip of 155 birds and four region packs plus one island pack: `westafrica-gambia` (The Gambia and Senegal: river, creeks, owls, nightjars, kingfishers, 57), `westafrica-forest` (Upper Guinea rainforest in Ghana, Côte d'Ivoire, Liberia, Sierra Leone and Guinea, 90), `westafrica-sahel` (savanna and Sahel belt, 55), `westafrica-coast` (coastal wetlands, mangroves, waders and terns, 51) and `westafrica-capeverde` (Cabo Verde endemics and seabirds, 22; Cabo Verde has no country row of its own, because it is a trip of its own, not part of the mainland trip, so its pack lists `countries: ['CV']` and sits under the parent). Where the line is drawn: the Upper Guinea forest block and the Sahel with the Guinea coast between them. Cameroon, Equatorial Guinea and Gabon are Lower Guinea and Central Africa (SE Nigeria and Cross River are not sampled either), Chad is Central Africa, São Tomé and Príncipe is a separate island endemic trip, and Western Sahara is Mauritania's northern neighbour with hardly any birders; Mali, Burkina Faso and Niger are in for their birds, but travel advisories are against most visits and the texts say so. The country list is every bird with a best-month BirdNET GeoModel score of at least 0.25 over 22 hand-typed lowland places (one or two per country; 157 birds), minus Red Junglefowl, House Sparrow, Rock Dove and the coast birds that sit in `westafrica-coast`, plus six Palearctic migrants hand-added because eBird's list names differ (Whinchat, Sand Martin, Common Redstart, European Pied Flycatcher, Common Chiffchaff, Little Grebe); 0.20 would give 207 birds, 0.30 would give 132. The packs are hand lists checked against eBird's species lists for the pack's countries (a bird without a `CountrySpecies` row or without an eBird record there is out). Units are hand-grouped (do not re-run `trip_prep_units`); 29 look-alike pairs were written (12 on the country trip, e.g. Black vs Red Kite, Shikra vs Eurasian Sparrowhawk, Laughing vs European Turtle Dove, Western Reef Heron vs Little Egret; Gambia 4, Sahel 3, Forest 1, Coast 5, Cabo Verde 4); most of the pair files are new. Blind spots of the model: it has no elevation, scores rare and skulking forest birds low (the forest pack is hand-picked for that reason), is blind to island endemics (Cabo Verde has its own pack for the same reason; the geoscore only says something about the mainland), and all area coordinates (22 for the country trip, 9 to 13 per pack) were typed by hand. Production has few approved photos of West African birds: 60 of the 155 country birds, 45 of the 57 Gambia, 83 of 90 Forest, 42 of 55 Sahel, 3 of 51 Coast and 12 of 22 Cabo Verde birds had fewer than 4 approved photos there, and got picks from the candidate pool (chosen from contact sheets, not approved; the doubtful ones are listed in each `scope.json`) that need approving on `/trip-photos`; do not re-run `trip_prep_media` for `WESTAFRICA*` before they are approved. On 2026-12-21 the admin get-pics logic (`get_species_media`) was run on production for 24 West African species with fewer than 25 candidates; 22 got new candidates and 18 picks were redone (Gambia: Ahanta Spurfowl; Cabo Verde: Swamp Warbler, Raso Skylark, Little Shearwater; Forest: 14 species), still unreviewed. Pel's Fishing Owl was first dropped from the Gambia pack because none of its candidate photos loaded; after new candidates were added on production it is back (picks from production ids 13508xx/13509xx, unreviewed). About 175 species texts (three look-for lines each) and the unit and group texts were written without a full source check: the ones the writers flagged as unsure are in the shared notes folder, and the forest pack in particular needs a fact check (Grey Longbill, Yellow-browed Camaroptera, Green Hylia, Tit-hylia, White-tailed Alethe, Ussher's Flycatcher, the sunbird females, the hornbill bill and casque colours). Scores sit in the local database only: after a deploy run `trip_prep_geoscore --country WESTAFRICA --from-csv` (the command now filters eBird on the countries of the trip and its packs, so Cabo Verde birds are not dropped). Next: approve the picked photos, fact-check the texts, the entries are published (no `draft` flag) so the trip list shows a row per country.

## Decisions so far

- **Selected countries, not all countries.** Every country gets written content (group and species
  texts, an endemics chapter, chosen photos). First five: Costa Rica, Sri Lanka, Gabon, Madagascar,
  New Zealand. Adding a country is a repeatable pipeline of scripts plus a writing and review pass.
- **Earlier answers count.** A species answered correctly in any game, in any country, is "known".
- **Group texts adapt to the player's background.** "Wrens" means one bird to a European and
  eighty to an American; the text says so (see *Texts that know what you know*).
- **Endemics get their own chapter** per country.
- **No travel month in the first release.** See *Travel month* for what it would take; it is less
  than a new eBird integration.

## Learning approach

The order is: **know what kinds of birds live there → meet each kind's species → get quizzed →
review the mistakes.** Three rules:

1. **Start from what you know.** A European birder already knows herons, kingfishers and wagtails,
   but not bulbuls, babblers or sunbirds. Every screen separates "old friends" from "new to you".
2. **Show before you quiz.** You never get a question about a bird you haven't seen a card for.
3. **A wrong answer goes back in the queue.** A unit isn't scored. It's done once every bird in it
   has been answered right at least once. This matches the main measure, "correct at some point".

## What counts

- **Species in scope:** `CountrySpecies` with status `native` or `endemic`, and established
  `introduced` species, with frequency **abundant to uncommon**. Introduced birds matter: in New
  Zealand the Blackbird, Song Thrush and Common Myna are among the first birds you see. Rare and
  vagrant species stay out. A per-country `scope.json` can add or drop species by hand.
- **Progress:** identified species ÷ species in scope, counting answers from any game in any
  country. The checklist service already builds this "identified" set
  (`jizz/services/checklist.py`); it only needs to drop the per-country filter.
- **Endemics:** their own counter on the trip home screen, their own chapter, and a badge wherever
  they appear.

## Screens

### 1. Start a trip

Pick one of the countries that have Trip prep. A preview shows before starting:

> Sri Lanka: 250 regular species in 60 groups, 34 endemics.
> You already know 61 of them from other games. 23 groups are new to you.

### 2. Trip home: the main progress screen

```
 🇱🇰 Sri Lanka                    38 days to go
        ┌───────┐
        │  34%  │  85 / 250 species
        └───────┘
  Endemics 6/34 · Groups met 60/60 · Shaky 14

 [ Continue: Bulbuls 2/3 ▶ ]

 Meet the families            ✓ done
 Endemics of Sri Lanka        6/34  ▸
 Review my shaky birds (14)         ▸

 Groups
  Bulbuls          ████░░ 4/6
  Babblers         █░░░░░ 1/8
  Herons & egrets  █████▉ 12/13  (old friends)
  …
```

(Numbers are illustrations.)

### 3. Meet the families (the introduction)

One swipeable card per bird group: name, a short text (see *Texts that know what you know*), three
or four example photos, "6 species in Sri Lanka", and a tag: *new to you*, *old friend* or *false
friend*. New groups come first. A short family quiz follows: a photo, and you pick the group from
four.

Groups start from `SpeciesGroup` (the birder groups from eBird, translated into all eight languages)
rather than the scientific family; the country's `units.json` can rename, merge or split them.

### 4. Unit (the main loop)

The same shape as a course lesson: intro → species cards → quiz → result.

- A unit holds **4–7 species from one group**. Large groups are split in taxonomic order, so
  lookalikes end up in the same unit. Within a unit the commonest birds come first.
- **Species card:** chosen photos, name and Latin name, how common it is, the endemic badge, a sound
  button, the "look for" text, and **"Closest bird you know"**: a species from the same genus or
  group the player has identified before, picked at runtime.
- **Quiz:** about 8–10 questions with four options. Wrong options come from the same group plus
  earlier units. Each unit also asks 2–3 review questions from earlier units.
- **Test out:** when the player already knows most of a unit's birds: "You know 5 of 6, quick
  check?" goes straight to the quiz.
- **Only the new birds:** when the player knows some of a unit's birds, the cards and the quiz
  cover the new ones; the known ones still appear as wrong options. "Show all" brings them back.
- **Lookalikes from home:** one card per pair, the home bird next to the trip bird with two or three
  lines on how to tell them apart, then a quiz that shows either bird and asks which of the two it
  is. It comes after *Your first day*. For a country close to home this is the main chapter.

### 5. Group detail

A grid of the group's species, each in one of four states: not started (grey), cards seen,
identified (✓), shaky (last answer wrong, orange). Tapping a species opens its card.

### 6. Endemics chapter

See *Endemics chapter* below.

### 7. Review

A mixed quiz of learned birds, weighted towards the shaky ones. The one to play on the plane.

**Entry points:** a tile on the home page and an item in the menu. With more than one trip, a list
of trips.

## Ordering

1. Meet the families
2. **"Your first day"**: the 20 commonest birds in the country across all groups, so the first walk
   outside already pays off
3. Group units: new groups first, ordered by how common their birds are; old-friend groups later
4. Endemics chapter, available in parallel all along

## Texts that know what you know

A group text has parts, and the app picks which to show from the species the player has identified
(in any country). No "home region" setting is needed; the answers say it.

| Part | Shown when | Example (Costa Rica, Wrens) |
|---|---|---|
| `about` | The player knows no species in this group | "Small brown birds with barred wings and a cocked tail, heard far more often than seen." |
| `known` (generated) | The player knows one or more | "You know Eurasian Wren." |
| `here` | Always | "Costa Rica has 22 wrens. Most live low in dense forest; learn their songs." |
| `false_friend` | The player knows a *different* group with a similar name | New World Warblers, for someone who knows Old World warblers: "Not related to the warblers you know. These are colourful, active and often in mixed flocks." |

`about` is general and stored once per group (`SpeciesGroup.description_*`, empty today). `here` is
written per country. `false_friend` names the groups it reacts to, for example
`{"if_known": ["reed-warblers-and-allies", "leaf-warblers"], "text": {...}}`. Typical false friends:
New World warblers, American robins, New World vultures, the Australasian robins and wrens in New
Zealand.

Species texts work the same way in small: a general `look_for` (three points, stored once per
species, so Barn Swallow is written once) and an optional `here` line per country ("In Sri Lanka,
watch for Red-rumped Swallow alongside it").

## Endemics chapter

One chapter per country, in four parts:

1. **Why here:** a short text on why the country has its own birds (island, mountains, forest
   block) and how many there are.
2. **Where to find them:** the regions or habitats that hold most endemics (Sri Lanka's wet zone,
   the Talamanca highlands, Madagascar's eastern rainforest), as a few short cards. This is where the
   itinerary will later plug in.
3. **Endemic families:** where a whole family lives only here (Madagascar's vangas, couas, mesites
   and ground-rollers; New Zealand's kiwis and wattlebirds), a family card first.
4. **The birds:** units of about 6, then the quiz, like any unit. Endemics also stay in their normal
   group units, with the badge.

Some countries have few true endemics: Costa Rica has 8 in the database and Gabon 1. Their chapter
also covers **regional specialities**, birds you can only see in a small region across a border,
such as the Chiriquí highland birds shared with Panama or Lower Guinea forest birds. These get a
"Regional speciality" badge and come from a hand-made list in the country folder, since
`CountrySpecies` doesn't record them.

Open: rare endemics (many are local or hard to find) are in the chapter, but do they count towards
the main percentage? Suggested: they count towards the endemics counter only.

## The five countries

Counts from the local database (native, endemic and introduced species, before the rarity cut):

| Country | Species | Endemic | Groups | ≥3 photos | ≥3 *approved* photos | With sound |
|---|---|---|---|---|---|---|
| Sri Lanka | 357 | 34 | 70 | 357 | 110 | 330 |
| New Zealand | 236 | 73 | 46 | 235 | 46 | 209 |
| Madagascar | 243 | 107 | 53 | 240 | 51 | 223 |
| Costa Rica | 793 | 8 | 70 | 793 | 73 | 758 |
| Gabon | 598 | 1 | 81 | 587 | 89 | 531 |

Suggested order:

1. **Sri Lanka** as the pilot: small, a strong endemics story, and overlap with India later.
2. **New Zealand:** tests introduced birds and a high "already known" share for Europeans. Seabirds
   (albatrosses, petrels, shearwaters) are hard and may need their own chapter.
3. **Madagascar:** the endemics chapter is most of the course.
4. **Costa Rica:** the big one: hummingbirds, tanagers, tyrant flycatchers.
5. **Gabon:** forest birds that are heard more than seen. It leans on sounds, and the weakest photo
   set is likely.

Two data problems show up already:

- **Rarity isn't filled in for these countries locally.** Every native species has frequency `rare`,
  which is the fallback value. "Abundant to uncommon" would select nothing. Step 2 of the pipeline
  fixes this; production may be different, so check there first.
- **Few photos are approved.** Nearly every species has three or more photos, but only 10–30% have
  three approved ones. Photo review is the biggest single job per country.

## Adding a country: the pipeline

Content lives in the repo as JSON, like the courses (`jizz/courses/data/`), so every change is
reviewed in a diff and ships with the code:

```
jizz/trips/data/
  species/<ebird-code>.json      look_for texts, shared by all countries
  groups/<group-slug>.json       about and false_friend texts, shared by all countries
  lk/
    scope.json                   species added or dropped by hand, regional specialities
    units.json                   groups, unit splits, order, "Your first day"
    texts.json                   here texts for groups and species, endemics chapter
    media.json                   chosen card photos, quiz photos and sounds per species
    report.md                    output of the readiness check
```

Each step is a management command, except the writing (step 5), which is done by a Claude Code
session following a project skill and a style guide, like the Netherlands course. A
`trip-prep-add-country` skill runs the whole list in order, so adding a country is "run the skill
for GA, then review".

| # | Step | Command | Manual work |
|---|---|---|---|
| 1 | **Readiness check:** species by status and frequency, endemics, groups, photo and sound coverage, missing names in the eight languages | `trip_prep_check --country LK` → `report.md` | Read the report |
| 2 | **Rarity:** fill `CountrySpecies.frequency` from eBird Status & Trends | existing `provision_country_species_frequency --country LK --all-species` or `ebird_st_commonness` | Spot-check the commonest 30 against a field guide |
| 3 | **Scope and endemics:** compare the endemic list with a reference list; list regional specialities; mark established introduced species | `trip_prep_scope --country LK` writes a draft `scope.json` with suggestions | Accept or fix the suggestions |
| 4 | **Groups and units:** group in-scope species by `SpeciesGroup`, merge one-species groups into a neighbour or an "Odd ones out" unit, split large groups into 4–7 in taxonomic order, pick "Your first day" | `trip_prep_units --country LK` → `units.json` | Rename, merge and reorder |
| 5 | **Texts:** `about` and `false_friend` for groups that don't have them yet, `look_for` for species that don't have one yet, `here` texts, the endemics chapter. English first, then Dutch. Facts from Wikipedia and eBird, written in our own words (no copied field-guide text) | Claude Code session via the skill; `trip_prep_texts --missing --country LK` lists what's still empty | Review every text; this is the largest manual step |
| 6 | **Photos and sounds:** rank candidate photos per species (existing bird detection and predictions, size, earlier reviews), queue them in the media review page for this country, pick 3–4 card photos and a quiz set, pick 1–2 sounds | `trip_prep_media --country LK` | Review photos in the media review page, using the existing criteria: clear, close, wild, adult |
| 7 | **Build and check:** every in-scope species in exactly one unit, every species has a text, enough approved photos and a sound where possible, endemics flagged, all JSON valid | `trip_prep_build --country LK` (also runs in the tests) | — |
| 8 | **Publish:** add the country to the `TRIPS` list with the languages its texts exist in | Code change | Try it in the app |

Shared texts make each next country cheaper: Sri Lanka writes "Bulbuls" and "Barn Swallow" once,
and India reuses them.

Languages: English and Dutch first, like the course. The other six languages can be added per
country later; until then the trip is shown only in the languages listed in `TRIPS`.

## Data and backend

- **`Trip`** model: user, country, created and archived dates, and a small JSON state (units done,
  cards seen). Later: a travel month and stops.
- **Units are read from `units.json`**, not stored per player.
- **Species quizzes run as real games** (a new `game_type='trip_prep'`) with the species list set in
  advance. Answers land in `Answer`, so the progress number, the checklist and the trouble-spot
  pages work without extra code. The family quiz runs in the app like the course quiz
  (`app/src/core/course-quiz.ts`), because "pick the group" doesn't fit the `Answer` model.
- **Background-aware texts:** the trip API returns, per group, how many of its species the player
  knows (any country) and their names, plus which `false_friend` texts apply. The app picks the
  parts to show.

## Travel month

**Update (November 2026):** the month picker now runs on BirdNET GeoModel scores, which also choose the
first day per month: see [geoscore.md](geoscore.md). Colombia is done; other trips still use the GBIF
curves (`RegionSpeciesMonth`) until `trip_prep_geoscore` is run for them. The text below is the
original plan.

No new eBird integration is needed. The building blocks exist:

- `CountrySpeciesFrequency` stores frequency per month, and games already have a season filter
  (`Game.season`, `jizz/services/seasonal_frequency.py`).
- `import_ebird_country_frequencies` fills it from a country's eBird bar chart (one file, downloaded
  by hand while logged in to eBird) or from Status & Trends CSVs (3,360 species files are already
  in `jizz/ebird_st_csv`).

What's missing is the data: the local database has no monthly rows at all. Per country this is one
bar chart download and one import, so it could become pipeline step 2b. It stays out of the first
release to keep the scope small.

## Later: itinerary

The player adds stops: an eBird hotspot and dates. This is where an eBird integration is needed:
the API gives a hotspot's all-time species list and observations per date, but no per-month
frequency. Options:

- query the historic observations per day of the travel month over a few years (about 150 calls per
  hotspot, cacheable);
- the hotspot's bar chart download, by hand, for a curated list of hotspots per country.

The species list becomes the birds reported at those hotspots in that month, and units are filtered
to it; the texts stay the same. Progress could also be shown per stop ("Ready for Sinharaja: 81%").
The endemics chapter's "where to find them" cards are the first place to link hotspots.

## Open questions

1. Do rare endemics count towards the main percentage, or only towards the endemics counter?
2. Should a trip open to players in the other six languages with English texts, or only once texts
   exist in their language?
3. Is Sri Lanka the right pilot?
