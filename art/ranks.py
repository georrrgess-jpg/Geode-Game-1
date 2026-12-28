"""The twelve rank badges: src/assets/rank/<1..12>.webp (208 px).

One workshop medal, twelve times: a hexagon of metal round one cut stone, always in the middle of the picture,
because the game prints the level over it. A rank rises by its metal (walnut, copper, steel, gold, white gold), by its
stone and by ONE big thing behind the medal that nobody else has, so all twelve differ as black shapes at 34 px:

    1 a wooden plaque   2 a hammer      3 a kite of steel   4 laurels     5 a cog wheel      6 steel wings
    7 a great crown     8 a big star    9 a planet's ring  10 high wings 11 a crescent moon 12 a sun of crystals

    python art/ranks.py [--preview FOLDER] [number ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import rig  # noqa: E402
import icons_lib as L  # noqa: E402
from icons_lib import TAU  # noqa: E402

rad = math.radians
SIZE, SHOWN, LIMIT = 208, 46, 16500

# deep, base, light. The names match the colours of RANKS in src/ui/text.ts.
L.STONES.update({
    'carnelian': ('#8A2A08', '#F0702A', '#FFC48A'), 'ice': ('#142A5C', '#2E5CB0', '#86B4F4'),
    'topaz': ('#A85E04', '#FFB91E', '#FFF0A0'), 'amethyst': ('#3E1C84', '#9150E6', '#DCC0FF'),
    'rose': ('#8E1248', '#F23E7C', '#FFB6CE'), 'lagoon': ('#0A4C74', '#18B4DC', '#B4F6FF'),
    'aurora': ('#06564E', '#14C49A', '#B0FFE0'), 'coral': ('#9A2A2E', '#FF7E4E', '#FFD2A6'),
    'diamond': ('#1C56A4', '#58B8F4', '#DCF6FF'),
})


def copper():
    return L._worked('copper', '#A04A1C', '#DE7C40', '#F2A06A', edge='#FFE0C0', metal=0.7, rough=0.26, coat=0.4, lift=0.12,
                     strength=0, dirt=0.8, soot='#4A1A08', reach=6.0)


def white_gold():
    return L._worked('whitegold', '#E6CE96', '#FFF0C8', '#FFF8E2', edge='#FFFFFF', metal=0.45, rough=0.2, coat=0.6, lift=0.2,
                     strength=0, dirt=0.7, soot='#9A6420', reach=5.0)


def hexagon(r, cz=0.0):
    return L.ngon(6, r, rad(90), 0, cz)


def medal(rim, stone, studs=None, r=1.0, groove=None):
    """The part every rank shares. Its middle is the middle of the picture."""
    L.extrude(hexagon(r), 0.46, rim, bev=0.12)
    L.extrude(hexagon(r * 0.8), 0.06, groove or L.old_brass(), y=-0.24, bev=0.02)
    L.facet(hexagon(r * 0.75), -0.25, 0.26, L.stone(stone, 0.34, amount=0.06), table=0.6, seed=4, mid=0.86)
    if studs:
        for x, z in hexagon(r * 0.89):
            L.ball((x, -0.24, z), 0.085, studs)


def plate(outline, mat_, y, depth=0.2, bulge=0.1, width=0.16):
    return L.pillow(outline, depth, mat_, y=y, bulge=bulge, width=width, step=0.055)


def leaf(x, z, angle, length, width, mat_, y=0.2):
    """A thick leaf or feather, pointing along `angle`, with a ridge."""
    pts = [(t * length, math.sin(math.pi * t ** 0.8) ** 0.75 * width / 2) for t in (i / 10 for i in range(11))]
    pts += [(px, -pz) for px, pz in reversed(pts[1:-1])]
    c, s = math.cos(angle), math.sin(angle)
    return L.pillow([(x + px * c - pz * s, z + px * s + pz * c) for px, pz in pts], 0.14, mat_, y=y, bulge=width * 0.42,
                    width=width * 0.5, step=0.05)


def both(fn):
    for s in (-1, 1):
        fn(s)


def side(a, s):
    return a if s > 0 else math.pi - a


def wings(feathers, y=0.24):
    """feathers = [(material, angle, length, width, z of its root)], the lowest first."""
    def one(s):
        for i, (m, a, ln, w, z) in enumerate(feathers):
            leaf(s * 0.52, z, side(rad(a), s), ln, w, m, y=y + i * 0.05)
    both(one)


def laurel(mat_, r=1.3, count=5, y=0.12):
    def one(s):
        L.tube([(s * math.cos(rad(a)) * r, y + 0.1, math.sin(rad(a)) * r) for a in range(-84, 60, 12)], 0.07, mat_)
        for i in range(count):
            a = -70 + i * 31
            x, z = s * math.cos(rad(a)) * r, math.sin(rad(a)) * r
            leaf(x, z, side(rad(a + 52), s), 0.66 - i * 0.03, 0.34, mat_, y=y)
    both(one)


def crown(z, w, h, metal, stone, y=-0.02):
    """Five blunt points and a band: tall enough to be the shape of the badge."""
    pts = [(-w * 0.86, z), (w * 0.86, z), (w * 1.12, z + h * 0.86), (w * 0.6, z + h * 0.44), (w * 0.0, z + h), (-w * 0.6, z + h * 0.44),
           (-w * 1.12, z + h * 0.86)]
    L.extrude(pts, 0.3, metal, y=y, bev=0.07)
    L.box((0, y - 0.04, z + 0.02), (w * 1.86, 0.4, h * 0.24), L.brass(), bev=0.06)
    for x, zz in ((-w * 1.12, z + h * 0.88), (0, z + h * 1.02), (w * 1.12, z + h * 0.88)):
        L.ball((x, y - 0.04, zz), 0.13, L.pale_brass())
    L.set_stone(0, z + h * 0.42, h * 0.17, stone, y - 0.2, L.pale_brass(), glow=0.5)


def pendant(stone, r=0.2, z=-1.0, bezel=None):
    L.set_stone(0, z, r, stone, -0.34, bezel or L.pale_brass(), glow=0.5)


def one():  # Pebble Picker: a walnut plaque, a grey pebble with its first blue crystals
    L.extrude(hexagon(1.12), 0.46, L.walnut('x', 0.06), bev=0.12)
    L.extrude(hexagon(0.86), 0.06, L.mat('#4A2412', rough=0.6), y=-0.24, bev=0.02)
    L.rock((0, -0.3, 0.02), 0.7, L.mottled('pebble', '#75706E', '#B8B2AC', scale=3, rough=0.55, relief=0.3), seed=6, rough=0.12, sub=2,
           scale=(1.02, 0.42, 0.94))
    for x, h, w, lean in ((-0.2, 0.42, 0.14, 24), (0.22, 0.46, 0.15, -26), (0.0, 0.62, 0.18, 0)):
        L.shard((x, -0.66, -0.74), h, w, 'cyan', rad(-lean))
    for x, z in hexagon(0.98):
        L.ball((x, -0.24, z), 0.085, L.iron())


def two():  # Stone Tapper: copper, a hammer behind it
    before = L.names()
    L.mallet(L.iron(), copper(), L.walnut('z', 0.1), length=3.3, w=0.74, r=0.44, thick=1.7)
    objs = L.objects_since(before)
    L.turn(objs, rad(-42))
    L.transform_all(objs, L.Matrix.Translation((0.06, 0.66, 0.06)))
    medal(copper(), 'carnelian', L.pale_brass(), r=1.16)


def three():  # Gem Cutter: steel, a kite with four points
    k = 1.52
    plate([(0, k), (0.42, 0.42), (k, 0), (0.42, -0.42), (0, -k), (-0.42, -0.42), (-k, 0), (-0.42, 0.42)], L.iron(), 0.26, 0.2, 0.2, 0.3)
    medal(L.iron(), 'ice', L.brass(), r=0.98)


def four():  # Crystal Artisan: the first gold, laurels
    laurel(L.brass(), 1.36)
    medal(L.brass(), 'topaz', L.pale_brass(), r=1.06)
    pendant('ruby', 0.23, -1.16)


def five():  # Master Smith: a cog wheel of brass round emerald
    L.extrude(L.gear_pts(8, 1.56, 1.22, 0, 0, rad(22.5)), 0.32, L.old_brass(), y=0.3, bev=0.09)
    L.ring((0, 0.12, 0), 1.16, 0.09, L.brass())
    medal(L.brass(), 'emerald', L.iron(), r=0.98)


def six():  # Geode Sage: open steel wings, level
    s, b = L.iron(), L.enamelled('#2F86F0', 0.14)
    wings([(s, -34, 1.0, 0.56, -0.36), (b, -8, 1.2, 0.6, -0.08), (s, 20, 1.36, 0.64, 0.22)])
    medal(L.brass(), 'sapphire', L.iron(), r=1.1)
    pendant('cyan', 0.24, -1.2)


def seven():  # Royal Lapidary: a great crown on the medal, a red ribbon below
    crown(0.74, 0.96, 0.92, L.brass(), 'ruby', y=0.1)
    plate([(-0.96, -0.3), (-1.62, -0.62), (-1.3, -0.94), (-1.42, -1.4), (-0.6, -1.36), (0, -1.16), (0.6, -1.36), (1.42, -1.4), (1.3, -0.94),
           (1.62, -0.62), (0.96, -0.3)], L.enamelled('#C22440', 0.1), 0.36, 0.2, 0.14, 0.2)
    medal(L.brass(), 'amethyst', L.pale_brass(), r=1.12)
    pendant('garnet', 0.24, -1.22)


def eight():  # Star Forger: a big five-pointed star, glowing like metal from the fire
    m = L._worked('forged', '#D8420E', '#FF8A1E', '#FFB63A', edge='#FFF0B0', metal=0.4, rough=0.24, coat=0.6, lift=0.3, strength=0, dirt=0)
    before = L.names()
    L.star(m, 1.5, 0.5)
    L.grouped(before, 0, move=(0, 0, 0.1))
    medal(L.brass(), 'rose', L.pale_brass(), r=1.02)
    pendant('ruby', 0.2, -1.1)


def nine():  # Cosmic Legend: white gold, a planet's ring with its moon
    w = white_gold()
    before = L.names()
    L.ring((0, 0, 0), 1.74, 0.17, L.brass(), rot=(0, 0, 0))
    L.ring((0, 0, 0), 1.45, 0.11, L.enamelled('#2F6CF0', 0.3), rot=(0, 0, 0))
    objs = L.objects_since(before)
    L.turn(objs, rad(24), axis='X')
    L.turn(objs, rad(-24))
    L.ball((1.22, -0.95, 0.96), 0.3, L._worked('moon', '#C8D4E6', '#EEF4FF', '#FFFFFF', edge='#FFFFFF', rough=0.4, lift=0.2, strength=0, dirt=0.3))
    medal(w, 'lagoon', L.brass(), r=1.08)


def ten():  # Aurora Warden: high wings of green enamel, standing up
    a, b, c = (L.enamelled(h, 0.2) for h in ('#0B7F86', '#14BE98', '#7CF0B8'))
    wings([(L.brass(), 0, 1.12, 0.5, -0.42), (a, 20, 1.36, 0.58, -0.22), (b, 40, 1.6, 0.62, -0.02), (c, 61, 1.74, 0.62, 0.1)])
    medal(white_gold(), 'aurora', L.brass(), r=1.04)
    pendant('emerald', 0.25, -1.14)


def eleven():  # Astral Jeweler: a crescent moon holds the medal, a star between its horns
    out = [(math.cos(rad(a)) * 1.66, math.sin(rad(a)) * 1.66) for a in range(148, 393, 7)]
    inn = [(math.cos(rad(a)) * 1.28, math.sin(rad(a)) * 1.2 + 0.36) for a in range(388, 150, -7)]
    plate(out + inn, white_gold(), 0.2, 0.26, 0.2, 0.24)
    before = L.names()
    L.star(None, 0.42)
    L.grouped(before, 0, move=(0, -0.1, 1.36))
    medal(L.brass(), 'coral', white_gold(), r=1.02)
    for x, z in ((-1.24, -0.86), (1.24, -0.86)):
        L.set_stone(x, z, 0.12, 'garnet', -0.06, L.brass(), glow=0.5)


def twelve():  # Grand Geomancer: a sun of thick crystals and a crown, all of it white gold
    for i in range(1, 10):
        before = L.names()
        L.shard((0, 0, 0.6), 1.5 if i % 2 else 1.24, 0.36, 'cyan' if i % 2 else 'amber')
        L.grouped(before, rad(i * 36), move=(0, 0.4, 0))
    L.extrude(L.circle(1.24), 0.16, L.brass(), y=0.2, bev=0.06)
    crown(0.84, 0.86, 0.98, L.brass(), 'ruby', y=0.0)
    medal(white_gold(), 'diamond', L.brass(), r=1.08)
    pendant('ruby', 0.26, -1.16, L.brass())


BADGES = (one, two, three, four, five, six, seven, eight, nine, ten, eleven, twelve)


def middle_frame(img):
    """The smallest frame that holds everything and keeps the medal in its middle."""
    x0, y0, x1, y1 = img.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()
    c = img.width / 2
    half = math.ceil(max(c - x0, x1 - c, c - y0, y1 - c))
    return (round(c - half), round(c - half), round(c + half), round(c + half))


def main(args):
    out = None
    if '--preview' in args:
        i = args.index('--preview')
        out = args[i + 1]
        del args[i:i + 2]
    for n in [int(a) for a in args] or range(1, 13):
        scene = rig.reset(view=4.2, tilt=6)
        scene.cycles.samples = 8 if out else 32
        scene.cycles.adaptive_threshold = 0.04
        scene.view_settings.exposure = 0.18
        BADGES[n - 1]()
        img = L.shoot(SIZE * (1 if out else 3))
        img = L.finish8(img, SIZE, SHOWN, form=0.5, frame=middle_frame(img))
        if out:
            img.save(os.path.join(out, '%d.png' % n))
        else:
            L.save_under(img, 'rank/%d' % n, LIMIT, best=90)
        print('rank', n, flush=True)


if __name__ == '__main__':
    main(sys.argv[1:])
