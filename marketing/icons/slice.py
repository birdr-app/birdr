"""Cut the 4x4 icon sheets in masters/ into transparent icons for the web and the app.

    python3 marketing/icons/slice.py

One sheet per visual style (file names are the keys of VisualStyle: classic is Bertie,
stylish is the notebook art). Every shape is assigned to the grid cell holding its centre,
so objects in several pieces (the flying birds) stay together. The `none` set is drawn
from line icons, not from a sheet.
"""
import os
from collections import deque
from PIL import Image, ImageChops, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
NAMES = ['trip', 'tricky', 'play', 'trophy',
         'survival', 'flock', 'course', 'checklist',
         'sound', 'photo', 'feedback', 'binoculars',
         'star', 'video', 'map', 'feather']
SIZE = 256


def pieces(mask):
    w, h = mask.size
    px = mask.load()
    seen = bytearray(w * h)
    for y in range(h):
        for x in range(w):
            if seen[y * w + x] or px[x, y] < 128:
                continue
            q = deque([(x, y)]); seen[y * w + x] = 1; pts = []
            while q:
                cx, cy = q.popleft(); pts.append((cx, cy))
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx] and px[nx, ny] >= 128:
                        seen[ny * w + nx] = 1; q.append((nx, ny))
            if len(pts) > 20:
                yield pts


def drop_pale_ground(icon):
    """Clear the whitish floor shadow of the Tody sheet, which shows as a halo on dark cards.
    Only pale, greyish pixels reachable from outside the shape go."""
    w, h = icon.size
    px = icon.load()
    q = deque((x, y) for x in range(w) for y in range(h) if px[x, y][3] < 16)
    seen = set(q)
    while q:
        x, y = q.popleft()
        for n in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if n in seen or not (0 <= n[0] < w and 0 <= n[1] < h):
                continue
            r, g, b, a = px[n]
            low = n[1] > h * 0.55
            if a < 16 or (low and min(r, g, b) > 125 and max(r, g, b) - min(r, g, b) < 40):
                seen.add(n); q.append(n)
                px[n] = (r, g, b, 0)


def slice_sheet(style):
    im = Image.open(os.path.join(HERE, 'masters', style + '.png')).convert('RGBA')
    mask = im.getchannel('A')  # the sheets are generated on a transparent ground
    w, h = im.size
    cells = [Image.new('L', im.size) for _ in NAMES]
    for pts in pieces(mask):
        col = int(sum(p[0] for p in pts) / len(pts) * 4 / w)
        row = int(sum(p[1] for p in pts) / len(pts) * 4 / h)
        cell = cells[row * 4 + col].load()
        for p in pts:
            cell[p] = 255
    for name, cell in zip(NAMES, cells):
        assert cell.getbbox(), f'{style}: no art for {name}'
        # grow the shape a little to keep the soft edge that the threshold dropped
        alpha = ImageChops.multiply(mask, cell.filter(ImageFilter.MaxFilter(5)))
        icon = im.copy(); icon.putalpha(alpha); icon = icon.crop(alpha.getbbox())
        if style == 'tody':
            drop_pale_ground(icon)
            icon = icon.crop(icon.getchannel('A').getbbox())
        side = round(max(icon.size) * 1.06)
        canvas = Image.new('RGBA', (side, side))
        canvas.paste(icon, ((side - icon.width) // 2, (side - icon.height) // 2))
        canvas = canvas.resize((SIZE, SIZE), Image.LANCZOS)
        canvas.save(os.path.join(ROOT, 'mobile/assets/icons', style, name + '.png'), optimize=True)
        canvas.save(os.path.join(ROOT, 'app/public/images/icons', style, name + '.webp'), quality=90)


if __name__ == '__main__':
    for style in ('tody', 'classic', 'stylish'):
        for d in ('mobile/assets/icons', 'app/public/images/icons'):
            os.makedirs(os.path.join(ROOT, d, style), exist_ok=True)
        slice_sheet(style)
