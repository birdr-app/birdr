"""What a xeno-canto API recording says about itself, as plain values for ``MediaSound``.

The API (v3) gives, among others: ``type`` ("song", "call", "song, call", "nocturnal flight call"),
``q`` (A-E), ``length`` ("1:23"), ``also`` (list of background species), ``cnt``, ``rec``, ``date``,
``animal-seen`` and ``playback-used`` ("yes" / "no" / "unknown"). Nothing here touches the database.
"""

from __future__ import annotations

import re
from datetime import date
from typing import Any, Mapping

QUALITIES = ('A', 'B', 'C', 'D', 'E')
# ``yes`` / ``no`` / ``unknown`` as xeno-canto writes them; anything else is stored as unknown.
YES_NO = ('yes', 'no', 'unknown')


def parse_length(value: Any) -> float | None:
    """Seconds from "35", "1:23" or "1:02:03"; None when it cannot be read."""
    text = str(value or '').strip()
    if not text:
        return None
    try:
        seconds = 0.0
        for part in text.split(':'):
            seconds = seconds * 60 + float(part)
        return round(seconds, 1)
    except ValueError:
        return None


# The vocabulary ``sound_kinds`` uses. xeno-canto's own "type" is free text (3,700 different spellings:
# "calls", "song?", "canto", "call and song", "flight calls", "contact call", ...).
KINDS = ('song', 'call', 'flight call', 'nocturnal flight call', 'alarm call', 'begging call',
         'duet', 'subsong', 'drumming', 'non-vocal', 'mimicry', 'other')
_UNSURE = {'', '?', 'uncertain', 'unknown', 'unsure', 'n/a', 'na', 'none', 'not specified'}


def classify_kind(token: str) -> str | None:
    """One xeno-canto type tag as one of ``KINDS``; None for "uncertain" and the like."""
    t = re.sub(r'\s+', ' ', str(token or '')).strip().lower().strip('?!. ')
    if t in _UNSURE:
        return None
    words = set(re.findall(r'[a-zà-ÿ-]+', t))
    if 'nocturnal' in t:
        return 'nocturnal flight call'
    if words & {'begging', 'nestling', 'hatchling', 'fledgling', 'chick', 'chicks', 'juvenile'} and 'calling' not in t:
        return 'begging call'
    if t in ('mimicry', 'imitation', 'mimicry/imitation') or words & {'mimicry', 'imitation', 'mimic', 'mimicking'}:
        return 'mimicry'
    if words & {'alarm', 'scold', 'scolding', 'mobbing', 'distress', 'aggressive', 'agonistic', 'agitated', 'disturbance'}:
        return 'alarm call'
    if 'subsong' in t or 'sub-song' in t or 'whisper' in words:
        return 'subsong'
    if 'duet' in t:
        return 'duet'
    if words & {'drumming', 'drum', 'tapping', 'pecking', 'wingbeats', 'wingbeat', 'wing', 'wings', 'bill', 'booming', 'traffic',
                'wind', 'noise', 'snap', 'snaps', 'clapping', 'clattering', 'clapper', 'clappering', 'flutter', 'whirr', 'whirrs'}:
        return 'drumming' if words & {'drumming', 'drum', 'tapping', 'pecking'} else 'non-vocal'
    if 'flight' in words and ('call' in t or 'calls' in t):
        return 'flight call'
    if words & {'song', 'songs', 'singing', 'canto', 'cantos', 'chant', 'lied', 'gesang', 'zang'} or 'song' in t:
        return 'song'
    if words & {'call', 'calls', 'calling', 'chamado', 'chamados', 'cri', 'cris', 'chip', 'contact'}:
        return 'call'
    return 'other'


def normalise_kinds(value: Any) -> list[str]:
    """The sound kinds of a recording as a list of ``KINDS``: "Song, call" -> ["song", "call"];
    "call and song" -> ["call", "song"]; "flight calls" -> ["flight call"]; "uncertain" -> []. Order is kept, no repeats."""
    if isinstance(value, (list, tuple)):
        parts = [str(v) for v in value]
    else:
        parts = re.split(r'[,;/]|\band\b|&|\+', str(value or ''))
    kinds: list[str] = []
    for part in parts:
        kind = classify_kind(part)
        if kind and kind not in kinds:
            kinds.append(kind)
    return kinds


def background_list(value: Any) -> list[str]:
    """Species heard in the background ("also" in the API) as a list of names."""
    if isinstance(value, str):
        value = [v for v in re.split(r'[,;]', value)]
    return [str(v).strip() for v in (value or []) if str(v).strip()]


def _yes_no(value: Any) -> str:
    text = str(value or '').strip().lower()
    return text if text in YES_NO else 'unknown'


def _quality(value: Any) -> str:
    text = str(value or '').strip().upper()
    return text if text in QUALITIES else ''


def _recorded_on(value: Any) -> date | None:
    match = re.match(r'^(\d{4})-(\d{2})-(\d{2})$', str(value or '').strip())
    if not match:
        return None
    try:
        return date(int(match.group(1)), int(match.group(2)), int(match.group(3)))
    except ValueError:  # xeno-canto writes "2020-00-00" for an unknown date
        return None


def details_from_recording(rec: Mapping[str, Any]) -> dict[str, Any]:
    """The ``MediaSound`` field values for one API recording (without the media itself)."""
    background = background_list(rec.get('also'))
    return {
        'xc_id': int(rec['id']),
        'type_raw': str(rec.get('type') or '')[:200],
        'sound_kinds': normalise_kinds(rec.get('type')),
        'sex': str(rec.get('sex') or '').strip().lower()[:20],
        'stage': str(rec.get('stage') or '').strip().lower()[:20],
        'quality': _quality(rec.get('q')),
        'length_s': parse_length(rec.get('length')),
        'background': background,
        'background_count': len(background),
        'country': str(rec.get('cnt') or '')[:100],
        'recordist': str(rec.get('rec') or '')[:200],
        'recorded_on': _recorded_on(rec.get('date')),
        'animal_seen': _yes_no(rec.get('animal-seen')),
        'playback_used': _yes_no(rec.get('playback-used')),
    }
