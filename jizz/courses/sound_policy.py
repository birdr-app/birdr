"""Which course birds get recordings, and which kind (song or call).

Recordings only help for birds you find or tell apart by voice: songbirds, the geese, swans and cranes
that pass overhead calling, owls, the nightjar, the cuckoo, rails and crakes, the quail and woodpeckers.
Gulls, terns, seabirds, ducks, raptors and waders get photos only.

A lesson file may override the default for one bird with ``"sound": {"want": "song" | "call" | "both" | "flight"}``
(``"want": "none"`` switches a bird's recordings off).
"""

from __future__ import annotations

WANTS = ('song', 'call', 'both', 'flight', 'passage', 'none')

# order (taxonomic_order.name_latin, else Species.tax_order) -> default want
_ORDER_DEFAULT = {
    'Passeriformes': 'song',
    'Strigiformes': 'song',
    'Caprimulgiformes': 'song',
    'Cuculiformes': 'song',
    'Piciformes': 'call',
}
# genus (first word of name_latin) -> default want, for orders only some of whose birds qualify
_GENUS_DEFAULT = {
    # geese, swans: flight and contact calls
    'Anser': 'call', 'Branta': 'call', 'Cygnus': 'call',
    # cranes
    'Grus': 'call',
    # rails and crakes (not Coot and Moorhen: you see those)
    'Rallus': 'call', 'Crex': 'song', 'Porzana': 'song', 'Zapornia': 'song',
    # Wryneck: the far-carrying song is the voice to learn
    'Jynx': 'song',
    # Quail
    'Coturnix': 'song',
}


def _order_name(species) -> str:
    order = getattr(species, 'taxonomic_order', None)
    if order is not None and order.name_latin:
        return order.name_latin
    return getattr(species, 'tax_order', '') or ''


def default_want(species) -> str:
    """"song", "call" or "none" for a species, from its group."""
    genus = (species.name_latin or '').split(' ')[0]
    if genus in _GENUS_DEFAULT:
        return _GENUS_DEFAULT[genus]
    return _ORDER_DEFAULT.get(_order_name(species), 'none')


def species_wants_sound(species) -> bool:
    return default_want(species) != 'none'


def want_for_bird(bird: dict, species) -> str:
    """What a lesson bird needs: the lesson file's ``sound.want`` when set, else the group's default.

    A bird whose group gets no recordings stays at "none" even if the file asks for one (set
    ``sound.force: true`` to keep a deliberate exception, for example a calling wader).
    """
    sound = bird.get('sound') or {}
    asked = sound.get('want')
    if asked is not None and asked not in WANTS:
        raise ValueError(f'unknown sound.want {asked!r} for species {bird.get("species_id")}')
    default = default_want(species)
    if asked == 'none':
        return 'none'
    if asked and (default != 'none' or sound.get('force')):
        return asked
    return default
