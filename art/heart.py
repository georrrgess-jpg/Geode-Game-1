"""The great crystal of the opening: the last goal of the game, cut and lit like the finds on the shelf.

    title_heart     the crystal on its foot of gold; stands between the halves, then on the title's shelf
    film_slivers    five splinters of it side by side, each in a square: they become the logo

    HEART_PREVIEW=<folder> python art/heart.py [heart] [slivers]
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import crystals as C  # noqa: E402  (brings in bpy first)
from PIL import Image, ImageChops, ImageDraw, ImageFilter  # noqa: E402

import numpy as np  # noqa: E402

import rig  # noqa: E402

L = C.L
OUT = os.environ.get('HEART_PREVIEW') or os.path.join(rig.ASSETS, 'intro')
TEAL, PALE = '#08CDBB', '#D8FFF0'


def gems():
    fire = [C.hsv(0.12, 0.75, 1.0), C.hsv(0.93, 0.5, 1.0), C.hsv(0.55, 0.4, 1.0)]
    return (C.Gem('heart', TEAL, PALE, cells=2.6, amount=0.5, core=0.5, fire=fire, gloss=0.05),
            C.Gem('side', '#12A8E0', '#C8FFF8', core=0.42, fire=fire),
            C.Gem('deep', '#0A7FA0', '#6FF5E0', core=0.36),
            C.Gem('amber', '#FF9A12', '#FFE9A0', core=0.45))


def finish(size, big, margin, ink, glow, crop=None):
    """Colour, bloom, the stone's own dark outline and its light on the air."""
    scene = L.bpy.context.scene if hasattr(L, 'bpy') else C.bpy.context.scene
    img = L.shoot(big)
    mask = C.mask_pass(scene, big)
    if crop:
        cells = [(i * big // crop, big * (crop - 1) // (2 * crop), (i + 1) * big // crop, big * (crop + 1) // (2 * crop)) for i in range(crop)]
        out = Image.new('RGBA', (size * crop, size))
        for i, box in enumerate(cells):
            place, _ = C.fit(img.crop(box), size, margin)
            out.paste(polish(place(img.crop(box)), place(mask.crop(box)), size, ink, glow), (i * size, 0))
        return out
    place, at = C.fit(img, size, margin)
    return polish(place(img), place(mask), size, ink, glow)


def polish(img, mask, size, ink, glow):
    k = size / 256
    alpha = img.getchannel('A')
    mask = ImageChops.multiply(mask, alpha)
    rgb = L.grade(img, sat=1.16, contrast=1.12, bright=1.0).convert('RGB')
    black = Image.new('RGB', rgb.size)
    lit = Image.composite(rgb, black, mask)
    rgb = ImageChops.screen(rgb, lit.filter(ImageFilter.GaussianBlur(size * 0.024)).point(lambda v: int(v * 0.2)))
    rgb = rgb.filter(ImageFilter.UnsharpMask(radius=1.1 * k, percent=60, threshold=2))
    rgb.putalpha(alpha)
    n = max(3, int(2.2 * k * 2) | 1)
    grown = alpha.filter(ImageFilter.MaxFilter(n)).filter(ImageFilter.GaussianBlur(0.8 * k))
    out = Image.new('RGBA', img.size, (*ink, 0))
    out.putalpha(grown)
    out.alpha_composite(rgb)
    if glow:
        edge = Image.new('L', img.size, 0)
        m = int(size * 0.03)
        ImageDraw.Draw(edge).rectangle([m, m, size - m, size - m], fill=255)
        air = mask.filter(ImageFilter.MaxFilter(int(5 * k) | 1)).filter(ImageFilter.GaussianBlur(size * 0.034))
        air = ImageChops.multiply(air.point(lambda v: int(v * glow)), edge.filter(ImageFilter.GaussianBlur(size * 0.02)))
        base = Image.new('RGBA', img.size, (110, 255, 226, 0))
        base.putalpha(air)
        base.alpha_composite(out)
        out = base
    return out


def recolour(img, below):
    """A facet that mirrors the empty room comes out grey: give it the stone's own colour, as deep as it is dark."""
    a = np.asarray(img).astype(float) / 255
    rgb = a[..., :3]
    top, low = rgb.max(-1), rgb.min(-1)
    dull = np.clip(1 - (top - low) / np.maximum(top, 1e-3) / 0.55, 0, 1) * np.clip((0.86 - top) / 0.2, 0, 1)
    dull = np.minimum(1, dull * 1.7) * (np.arange(a.shape[0])[:, None] < below * a.shape[0])
    lum = np.clip(rgb @ np.array([0.3, 0.59, 0.11]) * 1.12, 0, 1)[..., None]
    stops = [np.array(c) / 255 for c in ((0, 60, 78), (6, 168, 176), (120, 255, 236))]
    own = np.where(lum < 0.5, stops[0] + (stops[1] - stops[0]) * lum * 2, stops[1] + (stops[2] - stops[1]) * (lum * 2 - 1))
    a[..., :3] = rgb + (own - rgb) * dull[..., None]
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8'), 'RGBA')


def heart():
    scene = rig.reset(view=3.9, tilt=12)
    scene.cycles.samples = 24
    C.TIPS.clear()
    main, side, deep, amber = gems()
    z = -1.0
    # one great point, and a crown of lesser ones that lean away from it
    C.pt(deep, -0.44, z, 1.24, 0.21, lean=-25, y=0.14, seed=3)
    C.pt(side, 0.46, z, 1.36, 0.22, lean=22, y=0.14, seed=5)
    C.pt(main, 0.0, z - 0.1, 2.72, 0.54, lean=2, y=0.0, seed=9, spin=-101)
    C.pt(side, -0.42, z, 0.86, 0.19, lean=-15, y=-0.36, seed=7)
    C.pt(deep, 0.42, z, 0.78, 0.18, lean=17, y=-0.36, seed=11)
    C.pt(amber, -0.66, z, 0.52, 0.13, lean=-42, y=-0.32, seed=13, glint=False)
    C.pt(amber, 0.68, z, 0.56, 0.14, lean=41, y=-0.32, seed=14, glint=False)
    C.pt(amber, 0.08, z, 0.46, 0.14, lean=6, y=-0.6, seed=15, glint=False)
    # it grew out of gold: a rough nugget, run down over a dark stone
    gold, pale = L.gold('#FFB21A', 0.2, 0.1), L.gold('#FFE084', 0.14, 0.14)
    rock = L.mottled('base', '#3A2018', '#8A5436', scale=3.6, rough=0.6, relief=0.9)
    L.rock((0, 0.05, -1.18), 0.5, rock, seed=4, rough=0.16, sub=4, scale=(1.62, 1.1, 0.42))
    rnd = random.Random(6)
    for i in range(17):
        a = math.tau * i / 17 + rnd.uniform(-0.1, 0.1)
        r = rnd.uniform(0.13, 0.22)
        L.rock((math.cos(a) * 0.7, math.sin(a) * 0.44 - 0.04, -0.99 + rnd.uniform(-0.05, 0.04)), r, gold if i % 3 else pale, seed=20 + i, rough=0.2, sub=3)
    for x, zz, r in ((-0.62, -1.12, 0.12), (-0.2, -1.2, 0.14), (0.3, -1.18, 0.13), (0.72, -1.12, 0.11)):
        L.rock((x, -0.5, zz), r, gold, seed=int(x * 50) + 60, rough=0.18, sub=3, scale=(1, 0.6, 1.3))
    img = finish(560, 660, 22, (4, 40, 46), 0.9)
    # a warm light in the root of the great point
    warm = Image.new('L', img.size, 0)
    ImageDraw.Draw(warm).ellipse([230, 330, 330, 470], fill=130)
    warm = ImageChops.multiply(warm.filter(ImageFilter.GaussianBlur(34)), img.getchannel('A'))
    lit = ImageChops.screen(img.convert('RGB'), Image.composite(Image.new('RGB', img.size, (255, 190, 90)), Image.new('RGB', img.size), warm))
    lit.putalpha(img.getchannel('A'))
    save(recolour(lit, 0.62), 'title_heart', 84)


def slivers():
    """Five broken pieces, no two alike: a blade, a point, a stub, a wedge and a chip."""
    scene = rig.reset(view=5.0, tilt=6)
    scene.cycles.samples = 20
    main, side, deep, amber = gems()
    spec = ((main, 0.92, 0.12, -24, 5), (side, 0.8, 0.2, 14, 6), (deep, 0.6, 0.25, 32, 4), (main, 0.74, 0.26, -12, 3), (amber, 0.68, 0.17, 26, 5))
    for i, (g, ln, w, lean, sides) in enumerate(spec):
        x = -2 + i
        a = math.radians(lean)
        C.crystal(g, x - math.sin(a) * ln / 2, -math.cos(a) * ln / 2, ln, w, lean=lean, seed=40 + i, sides=sides, double=i in (0, 3, 4), tip=ln * (0.5, 0.3, 0.42, 0.48, 0.35)[i])
    save(finish(112, 900, 6, (4, 40, 46), 0, crop=5), 'film_slivers', 84)


def save(img, name, quality):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + '.webp')
    img.save(path, 'WEBP', quality=quality, alpha_quality=88, method=6)
    print('HEART', name, img.size, os.path.getsize(path), flush=True)


if __name__ == '__main__':
    for job in sys.argv[1:] or ('heart', 'slivers'):
        {'heart': heart, 'slivers': slivers}[job]()
