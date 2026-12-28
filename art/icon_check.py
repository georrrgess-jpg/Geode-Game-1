"""Look over the small pictures: is each one whole, light enough, readable, and small enough to inline?

    python art/icon_check.py OUT.png [--new]            every picture in src/assets/icon
    python art/icon_check.py OUT.png dig/relic- rank/   or any other names by their beginning

--new checks only the version 8 set of art/icons.py. The sheet shows each picture at 24, 40 and 64 px on wood,
felt and parchment, then in grey, then as a black shape. Needs only Pillow. Leaves with 1 if something fails.
"""
import ast
import os
import sys

from PIL import Image, ImageDraw, ImageStat

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, 'src', 'assets')
GROUNDS = ('#5C2F17', '#12857D', '#FFF4DC')
EDGE, HEAVY = 8, 9 * 1024
LUMA = (0.35, 0.75)


def finished():
    """The names in SET of art/icons.py, read without starting Blender."""
    tree = ast.parse(open(os.path.join(ROOT, 'art', 'icons.py')).read())
    for node in tree.body:
        if isinstance(node, ast.Assign) and getattr(node.targets[0], 'id', '') == 'SET':
            return [f'icon/{k.value}' for k in node.value.keys]
    return []


def names(starts):
    out = []
    for folder, _, files in os.walk(ASSETS):
        group = os.path.relpath(folder, ASSETS)
        out += [f'{group}/{f[:-5]}' for f in files if f.endswith('.webp')]
    return sorted(n for n in out if n.startswith(tuple(starts)))


def faults(name):
    path = os.path.join(ASSETS, name + '.webp')
    img = Image.open(path).convert('RGBA')
    a, (w, h), bytes_ = img.getchannel('A'), img.size, os.path.getsize(path)
    inside = a.copy()
    inside.paste(0, (2, 2, w - 2, h - 2))
    edge = inside.getextrema()[1]
    solid = a.point(lambda v: 255 if v > 200 else 0)
    x0, y0, x1, y1 = solid.getbbox() or (0, 0, w, h)
    luma = ImageStat.Stat(img.convert('L'), solid).mean[0] / 255
    bad = []
    if edge > EDGE:
        bad.append(f'cut at the edge ({edge})')
    if min(x0, y0, w - x1) < w * 0.05 or h - y1 < h * 0.075:
        bad.append(f'margin {x0 / w:.1%} {y0 / h:.1%} {1 - x1 / w:.1%} below {1 - y1 / h:.1%}')
    if bytes_ > HEAVY:
        bad.append(f'{bytes_ / 1024:.1f} KB')
    if max(w, h) > 192:
        bad.append(f'{w} px wide')
    if not LUMA[0] <= luma <= LUMA[1]:
        bad.append(f'light {luma:.0%}')
    return img, bytes_, bad


def on(ground, img, size):
    tile = Image.new('RGB', (size + 6, 70), ground)
    small = img.resize((size, size), Image.LANCZOS)
    tile.paste(small, (3, (70 - size) // 2), small)
    return tile


def row(name, img, bad):
    line = Image.new('RGB', (800, 70), '#2A1710')
    x = 150
    for ground in GROUNDS:
        for size in (24, 40, 64):
            tile = on(ground, img, size)
            line.paste(tile, (x, 0))
            x += tile.width
    for size in (24, 40):
        tile = on(GROUNDS[0], img, size).convert('L').convert('RGB')
        line.paste(tile, (x, 0))
        x += tile.width
    for size in (24, 34):
        shape = Image.new('RGBA', img.size, (0, 0, 0, 255))
        shape.putalpha(img.getchannel('A').point(lambda v: 255 if v > 150 else 0))
        tile = on('#FFFFFF', shape, size)
        line.paste(tile, (x, 0))
        x += tile.width
    draw = ImageDraw.Draw(line)
    draw.text((6, 6), name, fill='#FFF4DC')
    for i, b in enumerate(bad[:4]):
        draw.text((6, 20 + i * 12), b, fill='#FFB46B')
    return line


def main(args):
    only = '--new' in args
    args = [a for a in args if a != '--new']
    out, starts = args[0], args[1:] or ['icon/']
    chosen = finished() if only else names(starts)
    rows, total, failed = [], 0, []
    for name in chosen:
        img, size, bad = faults(name)
        total += size
        if bad:
            failed.append(name)
            print(f'{name}: {", ".join(bad)}')
        rows.append(row(name, img, bad))
    deep = (len(rows) + 1) // 2
    sheet = Image.new('RGB', (1610, deep * 74), '#2A1710')
    for i, line in enumerate(rows):
        sheet.paste(line, (i // deep * 810, i % deep * 74))
    sheet.save(out)
    print(f'{len(chosen)} pictures, {total / 1024:.0f} KB, {len(failed)} with a fault')
    old = [n for n in chosen if n.startswith('icon/') and n not in finished()]
    if old:
        print('still in the older style:', ' '.join(n[5:] for n in old))
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
