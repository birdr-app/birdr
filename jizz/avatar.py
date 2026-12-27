"""Resize user avatars on upload so the header does not decode huge JPEGs."""
from io import BytesIO

from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import InMemoryUploadedFile
from PIL import Image, UnidentifiedImageError

AVATAR_MAX_PX = 256
LOGO_MAX_PX = 512


def resize_avatar_upload(uploaded):
    """Return a JPEG thumbnail of ``uploaded`` (max 256px on the long edge)."""
    try:
        image = Image.open(uploaded)
        image.load()
    except (UnidentifiedImageError, OSError) as exc:
        raise ValidationError("Invalid image.") from exc

    if image.mode not in ('RGB', 'L'):
        image = image.convert('RGB')
    else:
        image = image.convert('RGB')

    image.thumbnail((AVATAR_MAX_PX, AVATAR_MAX_PX), Image.Resampling.LANCZOS)
    buf = BytesIO()
    image.save(buf, format='JPEG', quality=85, optimize=True)
    buf.seek(0)

    name = getattr(uploaded, 'name', None) or 'avatar.jpg'
    if '.' in name:
        name = name.rsplit('.', 1)[0] + '.jpg'
    else:
        name = f'{name}.jpg'

    return InMemoryUploadedFile(
        buf,
        'ImageField',
        name,
        'image/jpeg',
        buf.getbuffer().nbytes,
        None,
    )


def resize_logo_upload(uploaded):
    """Re-encode an uploaded logo, keeping transparency.

    The stored file gets our own name and an image extension: nginx picks the content
    type of /media/ from the extension, so a kept ``.html`` would run as a page.
    """
    try:
        image = Image.open(uploaded)
        image.load()
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError) as exc:
        raise ValidationError("Invalid image.") from exc

    transparent = image.mode in ('RGBA', 'LA') or 'transparency' in image.info
    image = image.convert('RGBA' if transparent else 'RGB')
    image.thumbnail((LOGO_MAX_PX, LOGO_MAX_PX), Image.Resampling.LANCZOS)
    fmt, extension, content_type = (
        ('PNG', 'png', 'image/png') if transparent else ('JPEG', 'jpg', 'image/jpeg')
    )
    buf = BytesIO()
    image.save(buf, format=fmt, optimize=True)
    buf.seek(0)
    return InMemoryUploadedFile(
        buf, 'ImageField', f'logo.{extension}', content_type, buf.getbuffer().nbytes, None,
    )
