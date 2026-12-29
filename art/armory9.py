"""Version 9, the collector cards of the hammer room: a frame and a background of its own for every rarity.

    python art/armory9.py [frame|back] [rarity ...] [--look DIR]

frame-<rarity>.webp     464x600, primordial 544x680 (it stands out over all four edges)
frame-<rarity>-bg.webp  432x562, the scene behind the hammer: 90 of the 100 units of the card's width

A card is 100 units wide and 130 high. The hammer stands in the middle, so a frame speaks with its corners and its head.
"""
import math
import os
import random
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402
import numpy as np  # noqa: E402
from PIL import Image, ImageChops, ImageDraw, ImageFilter  # noqa: E402

import hammers_lib as L  # noqa: E402
import rig  # noqa: E402
from hammers_lib import U, V, ball, box, crystal, extrude, metal, set_gem, torus, tube, worked  # noqa: E402

LOOK = sys.argv[sys.argv.index('--look') + 1] if '--look' in sys.argv else None
OUT = LOOK or os.path.join(rig.ASSETS, 'vault')
RANKS = ('common', 'rare', 'epic', 'legendary', 'celestial', 'primordial')


def outline(d, w=100, h=130, c=9.0):
    """The rounded-off rectangle of a frame, `d` units in from its outer edge."""
    x, z = w / 2 - d, h / 2 - d
    k = max(0.6, c - d * 0.586)
    return [(-x + k, z), (x - k, z), (x, z - k), (x, -z + k), (x - k, -z), (-x + k, -z), (-x, -z + k), (-x, z - k)]


def moulding(profile, mat, bevel=0.7, **kw):
    """A frame with this profile all round: pairs of (units in from the edge, units towards us)."""
    bm = bmesh.new()
    rings = [[bm.verts.new(V(x, -y, z)) for x, z in outline(d, **kw)] for d, y in profile]
    for a, b in zip(rings, rings[1:]):
        for k in range(8):
            bm.faces.new((a[k], b[k], b[(k + 1) % 8], a[(k + 1) % 8]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return L.mesh_obj('moulding', bm, mat, True, bevel)


def bead(d, y, r, mat, **kw):
    return tube([(x, -y, z) for x, z in outline(d, **kw)], r, mat, closed=True, smooth=False)


def pearls(d, y, r, mat, step, **kw):
    pts = outline(d, **kw)
    for a, b in zip(pts, pts[1:] + pts[:1]):
        ln = math.dist(a, b)
        n = max(1, round(ln / step))
        for i in range(n):
            t = i / n
            ball(r, mat, at=(a[0] + (b[0] - a[0]) * t, -y, a[1] + (b[1] - a[1]) * t), detail=2)


def star(points, big, small, depth, mat, at, turn=0.0, bevel=0.8, second=None):
    pts = []
    for i in range(points * 2):
        r = small if i % 2 else (big if second is None or i % 4 == 0 else second)
        a = math.pi * i / points + math.pi / 2 + turn
        pts.append((math.cos(a) * r, math.sin(a) * r))
    return extrude(pts, depth, mat, at=at, bevel=bevel, taper=0.55)


CORNERS = [(sx, sz) for sx in (-1, 1) for sz in (1, -1)]


# ---------------------------------------------------------------- the frames
def frame_common():
    for vertical in (True, False):
        # two woods laid crosswise: the uprights, then the rails between them
        g = 'z' if vertical else 'x'
        m = worked('#3A1B0C', '#8A4E26', '#C98A4C', edge='#F0BE82', grain=g, rough=0.36, coat=0.5, strength=0.2, scale=0.6)
        for s in (-1, 1):
            if vertical:
                pts = [(-50, 65), (-37, 52), (-37, -52), (-50, -65)]
            else:
                pts = [(-50, 65), (50, 65), (37, 52), (-37, 52)]
            pts = [(x * (s if vertical else 1), z * (1 if vertical else s)) for x, z in pts]
            cx, cz = sum(p[0] for p in pts) / 4, sum(p[1] for p in pts) / 4
            extrude([((x - cx) * 0.985, (z - cz) * 0.996) for x, z in pts] if vertical else [((x - cx) * 0.99, (z - cz) * 0.97) for x, z in pts],
                    9, m, at=(cx, 0, cz), bevel=2.6)
    trim = worked('#241006', '#5A2C14', '#8A4E26', edge='#D89C5C', rough=0.34, coat=0.5, strength=0.1)
    moulding([(10.2, 3), (10.6, 6.4), (12, 6.8), (13.6, 4), (14.2, -4)], trim, c=2)
    iron = worked('#5A6270', '#A8B4C4', '#D4DEEA', edge='#FFFFFF', metal=0.9, rough=0.3, relief='hammered', strength=0.35)
    for sx, sz in CORNERS:
        pts = [(0, 0), (-19, 0), (-15.5, -5.2), (-7.6, -7.6), (-5.2, -15.5), (0, -19)]
        extrude([(x * sx, z * sz) for x, z in pts], 3, iron, at=(sx * 49.4, -5.6, sz * 64.4), bevel=0.9)
        for dx, dz in ((13.5, 2.9), (4.2, 4.2), (2.9, 13.5)):
            ball(1.5, iron, at=(sx * (49.4 - dx), -7.4, sz * (64.4 - dz)), detail=3)


def frame_rare():
    silver = worked('#4C6484', '#B4CCE6', '#E8F4FF', edge='#FFFFFF', metal=1.0, rough=0.17, relief='fine', strength=0.05)
    glass = rig.material('glass', '#1668E8', metal=0.35, rough=0.05, coat=1.0, emit='#1A74FF', emit_strength=0.28)
    moulding([(1.2, -4), (1.0, 3), (2.6, 5), (4.0, 4.0)], silver)
    # the glass bar lies between two silver rails, cut to a ridge
    moulding([(3.4, 3), (6.6, 8.2), (7.2, 8.2), (10.2, 3)], glass, bevel=0.3)
    moulding([(9.8, 3.4), (11.0, 5.2), (12.2, 4.4), (12.6, -4)], silver)
    pale = rig.gem('pale', '#7CC8FF', glow=0.5)
    deep = rig.gem('deep', '#1E86FF', glow=0.45)
    for sx, sz in CORNERS:
        at = (sx * 42.6, -8.5, sz * 57.6)
        extrude([(0, 11.5), (4.4, 4.4), (11.5, 0), (4.4, -4.4), (0, -11.5), (-4.4, -4.4), (-11.5, 0), (-4.4, 4.4)], 4, silver, at=at, bevel=1.1)
        set_gem(4.8, 4.8, deep, silver, at=(at[0], -11.5, at[2]), sides=8, claws=4)
    for s in (-1, 1):
        extrude([(0, 12), (3.2, 0), (0, -12), (-3.2, 0)], 3.4, silver, at=(s * 43.4, -8.4, 4), bevel=0.9)
        set_gem(1.7, 4.4, pale, silver, at=(s * 43.4, -10.4, 4), sides=8, claws=0)
    extrude([(12, 0), (0, 3.6), (-12, 0), (0, -3.6)], 3.4, silver, at=(0, -8.4, 58.4), bevel=0.9)
    set_gem(4.4, 1.9, pale, silver, at=(0, -10.4, 58.4), sides=8, claws=0)


def frame_epic():
    gold = worked('#8A4A0A', '#F0B040', '#FFDC80', edge='#FFF6CC', metal=1.0, rough=0.2, relief='fine', strength=0.05)
    violet = rig.material('violet', '#7A22D0', metal=0.4, rough=0.07, coat=1.0, emit='#8A2CF0', emit_strength=0.22)
    moulding([(1.0, -4), (0.8, 4), (2.2, 5.6), (3.4, 4.6)], gold, c=13)
    moulding([(3.0, 3), (6.4, 8), (9.8, 3)], violet, bevel=0.3, c=13)
    moulding([(9.4, 3.6), (10.6, 5.6), (11.8, 4.6), (12.4, -4)], gold, c=13)
    a, b, c = rig.gem('a', '#A83CFF', glow=0.34), rig.gem('b', '#D48CFF', glow=0.5), rig.gem('c', '#6A1CD8', glow=0.3)
    rnd = random.Random(5)
    # crystals grow out of the corners, over the edge and along both bars
    for sx, sz in CORNERS:
        for i, (turn, ln, r, y) in enumerate(((45, 13, 4.4, 9), (12, 14, 3.4, 8), (78, 14, 3.4, 8), (-10, 17, 2.7, 7), (100, 17, 2.7, 7),
                                              (30, 9, 2.8, 12), (62, 9, 2.8, 12), (-36, 11, 2.2, 7), (126, 11, 2.2, 7))):
            t = turn + rnd.uniform(-5, 5)
            away = (0 if sz > 0 else 180) + sx * sz * t
            crystal(ln, r, (a, b, c)[i % 3], at=(sx * 40.5, -y, sz * 55.5), rot=(12 * sz, away, 0))
        torus(5.4, 1.6, gold, at=(sx * 40.5, -9, sz * 55.5), rot=(90, 0, 0))
    set_gem(7.4, 6.0, b, gold, at=(0, -9, 58.5), sides=12, claws=6)
    for s in (-1, 1):
        tube([(s * 8, -8, 58), (s * 16, -9, 62), (s * 22, -8, 58.5), (s * 18.5, -8, 55)], 1.7, gold, radii=[1.2, 1.1, 0.8, 0.4])
        set_gem(2.4, 5.4, b, gold, at=(s * 43.6, -8, 2), sides=8, claws=4)


def frame_legendary():
    gold = worked('#8C4506', '#F4AE2C', '#FFD968', edge='#FFF8D0', metal=1.0, rough=0.17, relief='fine', strength=0.06)
    pale = metal('#FFEDB0', 0.1, coat=0.7)
    red = rig.material('red', '#A81020', metal=0.3, rough=0.1, coat=1.0, emit='#C01428', emit_strength=0.1)
    ruby = rig.gem('ruby', '#FF1E3C', glow=0.4)
    moulding([(1.2, -4), (1.0, 4.4), (3.0, 7), (4.4, 6.6), (5.2, 4.2)], gold, c=8)
    moulding([(4.6, 3.6), (8.8, 3.6)], red, bevel=0, c=8)
    moulding([(8.2, 4), (9.4, 6.4), (11, 6.4), (12.4, 3.4), (12.8, -4)], gold, c=8)
    pearls(6.8, 5.2, 1.35, pale, 5.2, c=8)
    # leaves of a laurel climb from the foot, the corners above are scrolls
    for sx, sz in CORNERS:
        x, z = sx * 41, sz * 56
        extrude([(0, 12), (5, 6), (12, 0), (6, -5), (0, -12), (-5, -6), (-12, 0), (-6, 5)], 4, gold, at=(x, -7, z), bevel=1.4)
        for k in range(5):
            t = math.radians(-20 + 65 * k / 2)
            dx, dz = -sx * math.cos(t) * 11, -sz * math.sin(t) * 11
            extrude([(0, 7.5), (2.7, 1), (0, -5), (-2.7, 1)], 2.6, pale if k % 2 else gold, at=(x + dx, -9, z + dz),
                    rot=(0, math.degrees(math.atan2(dx, dz)), 0), bevel=0.9)
        set_gem(4.8, 4.8, ruby, pale, at=(x, -10.4, z), sides=10, claws=6)
    z = 57
    extrude([(-20, -6), (-23, 7), (-12, 1.5), (0, 8), (12, 1.5), (23, 7), (20, -6)], 6, gold, at=(0, -9, z), bevel=1.6)
    box(38, 4, 3, pale, at=(0, -12, z - 4.6), bevel=1)
    for x, zz in ((-23, 6.6), (0, 7.4), (23, 6.6)):
        ball(2.2, pale, at=(x, -10, z + zz), detail=3)
    for x in (-10.5, 10.5):
        set_gem(2.2, 2.2, ruby, pale, at=(x, -12.6, z), claws=0)
    for s in (-1, 1):
        extrude([(0, 15), (3.6, 5), (2.6, 0), (3.6, -5), (0, -15), (-3.6, -5), (-2.6, 0), (-3.6, 5)], 3.4, gold, at=(s * 43.2, -8, 2), bevel=1.0)
        set_gem(2.5, 3.6, ruby, pale, at=(s * 43.2, -10.4, 2), claws=4)


def frame_celestial():
    gold = worked('#8A5A1A', '#F2C462', '#FFE9A8', edge='#FFFFF0', metal=1.0, rough=0.16, relief='fine', strength=0.05)
    night = rig.material('night', '#0C1E6E', metal=0.55, rough=0.1, coat=1.0, emit='#1430A8', emit_strength=0.16)
    pearl = rig.material('pearl', '#B9D2F4', metal=0.45, rough=0.16, coat=0.8, emit='#9CC8FF', emit_strength=0.08)
    ice = rig.gem('ice', '#8CF4FF', glow=0.7)
    moulding([(1.2, -4), (1.0, 4.2), (2.2, 5.6), (3.4, 4.4)], gold, c=15)
    moulding([(3.0, 3.4), (6.4, 6.6), (9.8, 3.4)], night, c=15)
    moulding([(9.4, 4), (10.6, 5.8), (11.8, 4.4), (12.2, -4)], gold, c=15)
    rnd = random.Random(12)
    # stars inlaid in the night of the bars
    for s in (-1, 1):
        for zz, r in ((33, 2.7), (22, 1.5), (12, 3.3), (0, 1.6), (-10, 2.5), (-21, 1.5), (-32, 2.7)):
            star(4, r * 1.35, r * 0.42, 1.8, pearl if r < 2 else gold, at=(s * 43.6, -7.6, zz), bevel=0.2)
        for x in (18, 27):
            star(4, 2.6 if x > 20 else 1.9, 0.8, 1.8, gold, at=(s * x, -7.6, 58.6), bevel=0.2)
    # a moon in each upper corner with a star in its arm, a comet's star in the lower ones
    for sx, sz in CORNERS:
        x, z = sx * 39.5, sz * 54.5
        if sz > 0:
            # the open side of the moon looks to the middle of the card
            turn = 45 if sx > 0 else 135
            arc = [math.radians(turn - 138 + 276 * i / 12) for i in range(13)]
            tube([(x + math.cos(t) * 7.6, -8.5, z + math.sin(t) * 7.6) for t in arc], 3.3, pearl,
                 radii=[0.04 + 0.96 * math.sin(math.pi * i / 12) ** 0.8 for i in range(13)])
            star(4, 6.6, 1.9, 3.4, gold, at=(x - sx * 2.2, -11, z - 2.2), bevel=0.4)
        else:
            star(8, 11.5, 3.6, 4, gold, at=(x, -9, z), bevel=0.6, second=6.6)
        if sz < 0:
            ball(2.6, ice, at=(x, -11.5, z), detail=3)
    star(8, 13, 4.2, 5, gold, at=(0, -10, 56.5), bevel=0.8, second=8)
    set_gem(4.4, 4.4, ice, pearl, at=(0, -13.6, 56.5), sides=12, claws=0)


def frame_primordial():
    red = worked('#4A0E06', '#D8602C', '#FFA860', edge='#FFE6B0', metal=1.0, rough=0.2, relief='hammered', strength=0.22)
    gold = worked('#8C3A06', '#FFB43C', '#FFE088', edge='#FFFBDC', metal=1.0, rough=0.15, relief='fine', strength=0.05)
    rock = worked('#120605', '#3A1512', '#6A2A20', edge='#C8603C', rough=0.4, coat=0.4, relief='pebble', strength=0.5)
    fire = L.ember_glow('#FF9A28', '#F02A06', 1.15)
    moulding([(0.6, -4), (0.4, 4.4), (2.4, 6.8), (4.2, 5)], red, c=10)
    moulding([(3.8, 3.2), (9.2, 3.2)], fire, bevel=0, c=10)
    moulding([(8.8, 4), (10.2, 6.6), (11.4, 6), (12.6, -4)], gold, c=10)
    rnd = random.Random(9)
    # broken plates over living fire: it shines through every gap
    pts = outline(6.4, c=10)
    for a, b in zip(pts, pts[1:] + pts[:1]):
        ln = math.dist(a, b)
        n = max(1, round(ln / 10))
        ang = math.atan2(b[1] - a[1], b[0] - a[0])
        for i in range(n):
            t = (i + 0.5) / n
            w = ln / n - 1.7
            q = [(-w / 2 + rnd.uniform(-1, 1), 2.9), (w / 2 + rnd.uniform(-1, 1), 2.9), (w / 2 + rnd.uniform(-1.4, 1), -2.9), (-w / 2 + rnd.uniform(-1, 1.4), -2.9)]
            q = [(x * math.cos(ang) - z * math.sin(ang), x * math.sin(ang) + z * math.cos(ang)) for x, z in q]
            extrude(q, 4, rock if i % 3 else red, at=(a[0] + (b[0] - a[0]) * t, -5.4, a[1] + (b[1] - a[1]) * t), bevel=0.9, taper=0.86)
    ruby = rig.gem('ruby', '#F01808', glow=0.35)
    for sx, sz in CORNERS:
        # horns of red gold sweep out over the corner
        for k, (turn, ln, r) in enumerate(((45, 25, 4.2), (14, 21, 3.4), (76, 21, 3.4), (-14, 15, 2.4), (104, 15, 2.4))):
            t = math.radians(turn)
            ux, uz = sx * math.sin(t), sz * math.cos(t)
            bx, bz = sx * math.sin(math.radians(90 - turn)), sz * math.cos(math.radians(90 - turn))
            x0, z0 = sx * 36, sz * 51
            tube([(x0, -8, z0), (x0 + ux * ln * 0.55 + (bx - ux) * 1.6, -11, z0 + uz * ln * 0.55 + (bz - uz) * 1.6), (x0 + ux * ln, -9, z0 + uz * ln)],
                 r, red if k % 2 else gold, radii=[1.0, 0.8, 0.04])
        set_gem(5.4, 5.4, ruby, gold, at=(sx * 37.5, -13, sz * 52.5), sides=10, claws=6)
    # a heart of fire at the head, flames of gold either side
    for s in (-1, 1):
        for k, (dx, dz, ln, turn) in enumerate(((5, 0, 17, 18), (10, -2, 17, 48), (14, -3, 15, 74))):
            t = math.radians(turn)
            tube([(s * dx, -9 - k, 60 + dz), (s * (dx + math.sin(t) * ln * 0.6 + 1), -12, 60 + dz + math.cos(t) * ln * 0.4), (s * (dx + math.sin(t) * ln), -10, 60 + dz + math.cos(t) * ln * 0.8)],
                 3.2 - k * 0.3, gold if k % 2 else red, radii=[1.0, 0.85, 0.04])
        extrude([(0, 14), (4, 4), (3, 0), (4, -4), (0, -14), (-4, -4), (-3, 0), (-4, 4)], 4, gold, at=(s * 44, -9, 0), bevel=1.1)
        set_gem(2.6, 4.6, ruby, gold, at=(s * 44, -12, 0), claws=0)
    set_gem(7.6, 8.6, ruby, gold, at=(0, -13, 60), sides=12, claws=6)


# ---------------------------------------------------------------- the scenes behind the hammer
BW, BH = 90, 117


def back_common():
    m = [worked(a, b, c, edge='#D8A468', grain='z', rough=0.5, coat=0.3, strength=0.2, scale=0.5) for a, b, c in
         (('#2E150A', '#744220', '#A86C38'), ('#34180B', '#844C26', '#B87A42'), ('#2A1208', '#683A1C', '#9A6030'))]
    for i in range(7):
        b = box(12.6, 4, 130, m[i * 2 % 3], at=((i - 3) * 13, 4, 0), bevel=1.0)
        b.rotation_euler[2] = 0
    # a turned disc of lighter wood behind the head
    ring = worked('#5A2C12', '#B87840', '#E8B87C', edge='#FFE2B0', grain='y', rings=True, rough=0.4, coat=0.4, strength=0.1, scale=0.6)
    L.cyl(33, 4, ring, at=(0, 1, 9), rot=(90, 0, 0), bevel=1.6, sides=96)
    torus(30, 1.6, m[1], at=(0, -1, 9), rot=(90, 0, 0))
    iron = worked('#5A6270', '#A8B4C4', '#D4DEEA', edge='#FFFFFF', metal=0.9, rough=0.35)
    for i in range(12):
        t = math.tau * i / 12
        ball(1.2, iron, at=(math.cos(t) * 34.6, 1.4, 9 + math.sin(t) * 34.6), detail=3)


def shards(tones, rnd, rings, depth, twist=0.0):
    """Cut panes round the middle, like a window of coloured glass."""
    cz = 9
    for k, (r0, r1, n) in enumerate(rings):
        for i in range(n):
            a0, a1 = math.tau * (i + (k % 2) / 2) / n + twist * k, math.tau * (i + 1 + (k % 2) / 2) / n + twist * k
            q = [(math.cos(a0) * r0, math.sin(a0) * r0), (math.cos(a0) * r1, math.sin(a0) * r1),
                 (math.cos((a0 + a1) / 2) * r1 * 1.02, math.sin((a0 + a1) / 2) * r1 * 1.02), (math.cos(a1) * r1, math.sin(a1) * r1), (math.cos(a1) * r0, math.sin(a1) * r0)]
            cx, cy = sum(p[0] for p in q) / 5, sum(p[1] for p in q) / 5
            q = [((x - cx) * 0.95, (z - cy) * 0.95) for x, z in q]
            o = extrude(q, 3, tones[k][rnd.randrange(len(tones[k]))], at=(cx, depth, cz + cy), bevel=0.8)
            o.rotation_euler = (rnd.uniform(-.09, .09), 0, rnd.uniform(-.13, .13))


def back_rare():
    def pane(c, e):
        return rig.material('pane', c, metal=0.2, rough=0.08, coat=1.0, emit=c, emit_strength=e)
    lead = metal('#A8C4E4', 0.22, name='lead')
    box(130, 1, 150, lead, at=(0, 6, 0), bevel=0)
    rnd = random.Random(3)
    shards([[pane('#8CD4FF', 0.8), pane('#64BCFF', 0.75)], [pane('#3A9CFF', 0.55), pane('#58B4FF', 0.55), pane('#2A84F4', 0.5)],
            [pane('#1C68DC', 0.4), pane('#2A80F0', 0.4), pane('#1454BC', 0.36)], [pane('#103E96', 0.28), pane('#16489E', 0.28), pane('#0C327C', 0.25)]],
           rnd, ((0, 20, 8), (20, 35, 16), (35, 52, 16), (52, 90, 16)), 3)
    pale = pane('#A8E0FF', 0.7)
    for i in range(8):
        t = math.tau * i / 8
        extrude([(0, 25 if i % 2 else 33), (3.6, 8), (0, 0), (-3.6, 8)], 3, pale, at=(0, -0.5, 9), rot=(0, math.degrees(t), 0), bevel=0.5, taper=0.8)


def back_epic():
    tones = [rig.gem('v%d' % i, c, glow=g) for i, (c, g) in enumerate((('#5A14B4', 0.2), ('#7A24D8', 0.24), ('#A44CFF', 0.34), ('#D69CFF', 0.5), ('#3C0A84', 0.16)))]
    box(140, 1, 160, rig.material('deep', '#2A0660', rough=0.4, emit='#4A10A0', emit_strength=0.4), at=(0, 30, 0), bevel=0)
    rnd = random.Random(8)
    # we look into the inside of a geode: its crystals point to the light in the middle
    for k, (r, n, ln, w) in enumerate(((68, 26, 30, 7), (57, 26, 22, 5.6), (47, 28, 17, 4.4), (39, 30, 12, 3.2))):
        for i in range(n):
            a = math.tau * (i + rnd.random() * 0.7) / n
            x, z = math.cos(a) * r * 0.86, math.sin(a) * r * 1.1
            o = crystal(ln * rnd.uniform(0.7, 1.25), w * rnd.uniform(0.7, 1.2), tones[(k + rnd.randrange(3)) % 5 if rnd.random() < 0.85 else 3], at=(x, k * 5 - 4, 5 + z))
            o.rotation_euler = (math.radians(rnd.uniform(6, 34)) * (1 if z > 0 else -1), -a - math.pi / 2 + rnd.uniform(-.25, .25), 0)


def back_legendary():
    a = worked('#8A3A04', '#E89420', '#FFC04C', edge='#FFF0B8', metal=1.0, rough=0.24, relief='brushed', strength=0.12)
    b = worked('#6A1E04', '#B8540E', '#E08828', edge='#FFD890', metal=1.0, rough=0.34, relief='hammered', strength=0.3)
    box(140, 2, 160, b, at=(0, 6, 0), bevel=0)
    # raised rays from behind the head, long and short
    for i in range(24):
        t = math.tau * i / 24
        big = i % 2 == 0
        w0, w1, r1 = (2.3, 8.6, 92) if big else (1.0, 3.4, 92)
        extrude([(-w0 / 2, 19), (-w1 / 2, r1), (w1 / 2, r1), (w0 / 2, 19)], 7 if big else 4, a, at=(0, 3, 9), rot=(0, math.degrees(t), 0), bevel=1.0)
    L.cyl(23, 7, a, at=(0, 2, 9), rot=(90, 0, 0), bevel=2, sides=96)
    pale = metal('#FFEDB0', 0.12)
    torus(21, 1.5, pale, at=(0, -2, 9), rot=(90, 0, 0))
    for i in range(24):
        t = math.tau * (i + 0.5) / 24
        ball(1.3, pale, at=(math.cos(t) * 26.5, 0, 9 + math.sin(t) * 26.5), detail=3)


def back_celestial():
    """Only the gold in front of the sky: the sky itself is painted under it."""
    gold = worked('#8A5A1A', '#F2C462', '#FFE9A8', edge='#FFFFF0', metal=1.0, rough=0.2)
    pearl = rig.material('pearl', '#EAF4FF', metal=0.1, rough=0.2, coat=1.0, emit='#BFE4FF', emit_strength=0.4)
    for r, w in ((34, 0.55), (43.5, 0.8), (56, 0.5)):
        torus(r, w, gold, at=(0, 0, 9), rot=(90, 0, 0))
    for r, t, s, m in ((34, 205, 2.4, pearl), (43.5, 38, 3.8, gold), (43.5, 160, 2.2, pearl), (56, 122, 3.0, pearl), (56, 60, 2.2, gold), (56, 222, 4.2, gold), (43.5, 322, 2.8, pearl)):
        t = math.radians(t)
        ball(s, m, at=(math.cos(t) * r, -1, 9 + math.sin(t) * r), detail=4)


def back_primordial():
    rock = [worked(a, b, c, edge='#D8703C', rough=0.42, coat=0.4, relief='pebble', strength=0.6) for a, b, c in
            (('#140606', '#3E1410', '#6C281C'), ('#1C0808', '#501A12', '#7E3020'))]
    red = worked('#5A1206', '#D8602C', '#FFA45C', edge='#FFE6B0', metal=1.0, rough=0.24, relief='hammered', strength=0.25)
    fire = rig.material('fire', '#C02A04', rough=0.8, emit='#FF4A0A', emit_strength=0.75)
    box(140, 1, 160, fire, at=(0, 7, 0), bevel=0)
    core = L.ember_glow('#FFC048', '#FF7A14', 0.8)
    L.cyl(20, 2, core, at=(0, 6, 9), rot=(90, 0, 0), bevel=1, sides=64)
    rnd = random.Random(21)
    for k, (r0, r1, n) in enumerate(((15, 27, 9), (28, 42, 12), (43, 60, 14), (61, 92, 14))):
        for i in range(n):
            g = 0.035 + k * 0.004
            a0, a1 = math.tau * (i + k * 0.37 + rnd.uniform(-.13, .13)) / n + g, math.tau * (i + 1 + k * 0.37 + rnd.uniform(-.13, .13)) / n - g
            j = lambda r: r * rnd.uniform(0.95, 1.04)  # noqa: E731
            am = (a0 + a1) / 2
            q = [(math.cos(t) * r, math.sin(t) * r) for t, r in ((a0, j(r0)), (a0, j(r1)), (am, j(r1) * 1.03), (a1, j(r1)), (a1, j(r0)), (am, j(r0) * 0.98))]
            cx, cy = sum(p[0] for p in q) / 6, sum(p[1] for p in q) / 6
            o = extrude([(x - cx, z - cy) for x, z in q], 6 + k, red if (i * 3 + k) % 7 == 0 else rock[(i + k) % 2], at=(cx, 3 - k, 9 + cy), bevel=1.3, taper=0.9)
            o.rotation_euler = (rnd.uniform(-.1, .1), 0, rnd.uniform(-.1, .1))


def sky(w, h):
    """A deep night: violet and sea-green clouds, a river of light across it, stars of three sizes."""
    rng = np.random.default_rng(4)

    def cloud(cells, seed):
        r = np.random.default_rng(seed)
        out = np.zeros((h, w))
        for i in range(5):
            n = cells * 2 ** i
            g = Image.fromarray((r.random((n * 13 // 10 + 1, n)) * 255).astype('uint8')).resize((w, h), Image.BICUBIC)
            out += np.asarray(g) / 255 * 0.5 ** (i + 1)
        return out
    y, x = np.mgrid[0:h, 0:w]
    y, x = y / h, x / w
    band = np.exp(-(((y - 0.42) + (x - 0.5) * 0.75 + (cloud(3, 2) - 0.5) * 0.5) / 0.2) ** 2)
    a, b = np.clip(cloud(3, 5) * 2.4 - 0.75, 0, 1), np.clip(cloud(4, 9) * 2.4 - 0.8, 0, 1)
    col = np.array([5, 10, 44.]) + np.array([10, 20, 56.]) * (1 - y)[..., None]
    col = col + (a * 0.75)[..., None] * np.array([78, 30, 150.]) + (b * 0.6)[..., None] * np.array([6, 100, 150.])
    col = col + (band * (0.25 + 0.95 * cloud(5, 11)))[..., None] * np.array([110, 150, 235.])
    core = np.exp(-(((x - 0.5) / 0.3) ** 2 + ((y - 0.42) / 0.24) ** 2))
    col = col + core[..., None] * np.array([70, 120, 170.])
    im = Image.fromarray(np.clip(col, 0, 255).astype('uint8')).convert('RGB')
    k = 3
    st = Image.new('RGB', (w * k, h * k))
    d = ImageDraw.Draw(st)
    for i in range(260):
        px, py = rng.random(2) * (w * k, h * k)
        r = rng.choice([0.7, 1.1, 1.8], p=[.66, .26, .08]) * k
        c = [(255, 255, 255), (170, 220, 255), (255, 226, 170)][rng.integers(3)]
        d.ellipse([px - r, py - r, px + r, py + r], fill=c)
        if r > 1.5 * k:
            for dx, dy in ((9, .5), (.5, 9)):
                d.polygon([(px - dx * k, py), (px, py - dy * k), (px + dx * k, py), (px, py + dy * k)], fill=c)
    st = st.resize((w, h), Image.LANCZOS)
    im = ImageChops.screen(im, st.filter(ImageFilter.GaussianBlur(3)).point(lambda v: min(255, v * 2)))
    return ImageChops.screen(im, st)


# ---------------------------------------------------------------- the camera
def shoot(build, w, h, view, dim=1.0, samples=28, clear=True, front=130):
    scene = rig.reset(view=view * U, tilt=0)
    if front:
        rig._area((-1.5, -7, 1.5), front, (1.0, 0.95, 0.88), 6.0)
    for o in scene.collection.objects:
        if o.type == 'LIGHT':
            o.data.energy *= dim
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = dim
    build()
    k = 0.6 if LOOK else 1
    scene.render.resolution_x, scene.render.resolution_y = round(w * k), round(h * k)
    scene.cycles.samples = 12 if LOOK else samples
    scene.cycles.adaptive_threshold = 0.04
    scene.render.film_transparent = clear
    with tempfile.TemporaryDirectory() as tmp:
        scene.render.filepath = os.path.join(tmp, 'r.png')
        bpy.ops.render.render(write_still=True)
        return Image.open(scene.render.filepath).convert('RGBA').resize((w, h), Image.LANCZOS)


def frame(rank):
    w, h, view = (544, 680, 146.6) if rank == 'primordial' else (464, 600, 130)
    # what stands out over the edge must still fit into the picture
    img = shoot(globals()['frame_' + rank], w, h, view * {'common': 1.004, 'epic': 1.1, 'primordial': 1.02}.get(rank, 1.055))
    if rank in ('primordial', 'epic', 'celestial'):
        img = L.bloom(img, 0.5 if rank == 'primordial' else 0.28, 0.014, 215)
    # a dark line of ink round it, inside as well as out
    grown = img.getchannel('A').filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(0.8))
    base = Image.new('RGBA', img.size, (30, 13, 8, 0))
    base.putalpha(grown)
    base.alpha_composite(img)
    return base


def back(rank):
    w, h = 432, 562
    clear = rank == 'celestial'
    img = shoot(globals()['back_' + rank], w, h, BH, dim=0.8, samples=28, clear=clear)
    if clear:
        # the gold rings throw a little shadow on nothing, but a glow round themselves
        under = sky(w, h).convert('RGBA')
        halo = Image.new('RGBA', img.size, (120, 190, 255, 0))
        halo.putalpha(img.getchannel('A').filter(ImageFilter.GaussianBlur(5)).point(lambda v: v // 2))
        under.alpha_composite(halo)
        under.alpha_composite(img)
        img = under
    # light behind the head, dusk towards the edge: the hammer stands before it
    y, x = np.mgrid[0:h, 0:w]
    r = np.hypot((x / w - 0.5) / 0.62, (y / h - 0.42) / 0.66)
    lit = {'common': (255, 214, 150), 'rare': (170, 220, 255), 'epic': (214, 150, 255), 'legendary': (255, 226, 140), 'celestial': (150, 220, 255), 'primordial': (255, 150, 70)}[rank]
    glow = np.clip(1 - r * 1.35, 0, 1) ** 1.6 * {'legendary': 0.3, 'primordial': 0.4, 'epic': 0.6, 'common': 0.35}.get(rank, 0.35)
    a = np.asarray(img.convert('RGB')).astype(float)
    a = 255 - (255 - a) * (1 - glow[..., None] * np.array(lit) / 255)
    a *= (1 - 0.72 * np.clip(r - 0.52, 0, 1) ** 1.1)[..., None]
    if rank == 'legendary':
        # gold before gold: the ground goes down to a deep amber, only the light behind the head stays
        a *= np.array([0.74, 0.56, 0.42]) + np.clip(1 - r * 1.2, 0, 1)[..., None] * np.array([0.2, 0.26, 0.2])
    # the frame throws its shadow in from above and from the left
    edge = np.clip(np.minimum((x - 26) / 46, (y - 30) / 60), 0, 1)
    a *= (0.42 + 0.58 * edge)[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype('uint8'))


def main():
    names = [a for a in sys.argv[1:] if a in RANKS] or RANKS
    kinds = [a for a in sys.argv[1:] if a in ('frame', 'back')] or ('frame', 'back')
    os.makedirs(OUT, exist_ok=True)
    for rank in names:
        for kind in kinds:
            img = globals()[kind](rank)
            path = os.path.join(OUT, 'frame-%s%s.webp' % (rank, '-bg' if kind == 'back' else ''))
            img.save(path, 'WEBP', quality=84 if kind == 'frame' else 80, alpha_quality=88, method=6)
            print('ARMORY', path, img.size, os.path.getsize(path), flush=True)


if __name__ == '__main__':
    main()
