"""Organisations and quotes on the community page. Organisation names are never translated."""

from __future__ import annotations

from jizz.marketing.local_names import country_display_name

# (region, ((name, url, country code, English country name), ...))
ORGANISATIONS = (
    ('Europe', (
        ('BirdLife Lithuania', 'https://birdlife.lt/', 'LT', 'Lithuania'),
        ('Association Biom', 'https://www.biom.hr/en/', 'HR', 'Croatia'),
        ('LPO Basse Ardèche', 'https://auvergne-rhone-alpes.lpo.fr/groupes-locaux/basse-ardeche/', 'FR', 'France'),
        ('Lipu Murgia di Sud Est', 'https://www.lipu.it/chi-siamo/organizzazione/delegazioni', 'IT', 'Italy'),
        ('BirdLife Baselland', 'https://www.birdlife-bl.ch/', 'CH', 'Switzerland'),
        ('BirdLife Luzern', 'https://www.birdlife-luzern.ch/', 'CH', 'Switzerland'),
        ('Shropshire Ornithological Society', 'https://www.shropshirebirds.com/the-society/', 'GB', 'United Kingdom'),
        ('Fylde Bird Club', 'https://fyldebirdclub.org/', 'GB', 'United Kingdom'),
        ('Mergus', 'https://www.mergus.be/groep/', 'BE', 'Belgium'),
        ('West Brabantse Vogelwerkgroep', 'https://www.westbrabantsevwg.nl/', 'NL', 'Netherlands'),
        ('Vogelwerkgroep Het Gooi en Omstreken', 'https://vwggooi.nl/', 'NL', 'Netherlands'),
        ('KNNV Leiden', 'https://leiden.knnv.nl/vogelwerkgroep/', 'NL', 'Netherlands'),
        ('IVN ’s-Hertogenbosch', 'https://ivn-s-hertogenbosch.nl/vogels', 'NL', 'Netherlands'),
        ('IVN De Oude Landgraaf', 'https://www.ivn.nl/afdeling/landgraaf/vogelwerkgroep/', 'NL', 'Netherlands'),
        ('IVN Vecht- en Plassengebied', 'https://www.ivn.nl/afdeling/vecht-en-plassengebied/vogels/', 'NL', 'Netherlands'),
        ('IVN Utrecht', 'https://www.ivn.nl/afdeling/utrecht/', 'NL', 'Netherlands'),
        ('GroeneStad071', 'https://groenestad071.nl/', 'NL', 'Netherlands'),
        ('Fatbirder', 'https://fatbirder.com/quizzes/', 'GB', 'United Kingdom'),
    )),
    ('Asia', (
        ('Japan Bird Research Association', 'https://www.bird-research.jp/en/', 'JP', 'Japan'),
    )),
    ('North America', (
        ('Bird Alliance of Oregon', 'https://birdallianceoregon.org/', 'US', 'United States'),
        ('Brookline Bird Club', 'https://www.brooklinebirdclub.org/', 'US', 'United States'),
        ('State College Bird Club', 'https://www.scbirdcl.org/', 'US', 'United States'),
        ('Nature Vancouver', 'https://naturevancouver.ca/', 'CA', 'Canada'),
        ('Mississauga-Oakville Nature', 'https://monature.ca/about/', 'CA', 'Canada'),
    )),
    ('Caribbean', (
        ('Sociedad Ornitológica de la Hispaniola', 'https://www.soh.org.do/', 'DO', 'Dominican Republic'),
        ('CARMABI', 'https://www.carmabi.org/', 'CW', 'Curaçao'),
    )),
    ('Africa', (
        ('Nature Rwanda', 'https://www.naturerwanda.org/', 'RW', 'Rwanda'),
        ('BirdLife Eastern Cape', 'https://www.birdlife-ec.co.za/', 'ZA', 'South Africa'),
        ('BirdLife Sandton', 'https://gobirding.birdlife.org.za/birdlife-sandton/', 'ZA', 'South Africa'),
        ('Dolphin Coast Bird Club', 'https://birdlife.org.za/support-us/join-a-bird-club/', 'ZA', 'South Africa'),
    )),
    ('Oceania', (
        ('Samoa Conservation Society', 'https://samoaconservationsociety.com/', 'WS', 'Samoa'),
    )),
)

# Quoted as written, so the old name Birdr stays.
QUOTES = (
    ('I was deeply impressed by your passion and the scope of Birdr.',
     'Researcher, University of Tsukuba, Japan'),
    ('I have been using your app intensively for two weeks and find it excellent for beginners and for practice!',
     'Association Biom, Croatia'),
    ('I gave it a quick spin and my first impression was that this is an incredibly useful tool!',
     'Bombay Natural History Society, India'),
    ('Birdr is definitely worth giving a go to improve your bird watching skills!',
     'Samoa Conservation Society'),
)


HOME_ORGANISATIONS = (
    'BirdLife Lithuania', 'Association Biom', 'Japan Bird Research Association', 'Nature Rwanda',
    'LPO Basse Ardèche', 'Bird Alliance of Oregon', 'Samoa Conservation Society', 'Nature Vancouver',
    'KNNV Leiden', 'BirdLife Eastern Cape', 'Brookline Bird Club', 'Mergus',
)


def _flag(code: str) -> str:
    return ''.join(chr(0x1F1E6 + ord(letter) - ord('A')) for letter in code)


def _organisation(name: str, url: str, code: str, country: str, locale: str) -> dict:
    return {
        'name': name,
        'url': url,
        'flag': _flag(code),
        'country': country_display_name({'code': code, 'name': country}, locale),
    }


def home_organisations(locale: str) -> list[dict]:
    """The selection shown on the homepage, in HOME_ORGANISATIONS order."""
    rows = {row[0]: row for _, region_rows in ORGANISATIONS for row in region_rows}
    return [_organisation(*rows[name], locale) for name in HOME_ORGANISATIONS]


def community_context(locale: str) -> dict:
    return {
        'organisation_regions': [
            {
                'name': region,
                'organisations': [_organisation(*row, locale) for row in rows],
            }
            for region, rows in ORGANISATIONS
        ],
        'community_quotes': [{'quote': quote, 'attribution': who} for quote, who in QUOTES],
    }
