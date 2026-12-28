"""Titan 2, the Basalt Colossus, in living parts. See the steps at the top of titans_rig.py.

    GEAR_SCRATCH=<folder> python art/titan_basalt.py render 0.25          # everything small
    GEAR_SCRATCH=<folder> python art/titan_basalt.py render 1 head crown  # finals, by name
    GEAR_SCRATCH=<folder> python art/titan_basalt.py twins 1 ; ... pack 1 ; ... poses out.png
    GEAR_SCRATCH=<folder> python art/titan_basalt.py arena back|mid|front|glow 1 ; ... trophy

A silent drill sergeant cut out of a cliff: all columns and corners, no curve. Drawn units: 100 high, feet at (0, 0),
y up here and down in the game.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from PIL import Image, ImageFilter  # noqa: E402

import rig  # noqa: E402
import titan_magma as M  # noqa: E402
import titans_b as B  # noqa: E402
import titans_lib as T  # noqa: E402
import titans_rig as R  # noqa: E402
from titans_rig import P, ball, halo, inset, mirror, part, pipe, ring, rivets, slab, spike, stone, turned  # noqa: E402

AMBER = '#E08A1E'
SHOULDER, ELBOW, WRIST = (27.5, 61.0), (31.0, 44.0), (32.0, 27.0)  # the right side; the left is its mirror
UPRIGHT = Vector((0, 0, 1))  # leans to the camera, so the cut tops of the columns are seen


def stuff():
    """Blue-black basalt with salt on every top edge, rust in the joints, bronze like old medals, amber deep inside."""
    rock = dict(rough=0.46, coat=0.22, mottle=0.75, scale=2.6, worn=0.5, bump=0.1)
    salt = '#C9D6DA'
    # the arms turn far and stand in front: matt stone without a varnish or a pale rim, or they look like smoked glass
    matt = dict(rough=0.62, coat=0.0, mottle=0.7, scale=2.6, worn=0.62, bump=0.2)
    return dict(
        light=B.cut('light', '#7C93AA', '#D2DFE6', '#54697F', **matt), shaft=B.cut('shaft', '#57697E', '#A2B4C2', '#384556', **matt),
        shade=B.cut('shade', '#435164', '#8093A5', '#2B3645', **matt), night=B.cut('night', '#10141A', '#1B222B', '#0A0C10', rough=0.95, coat=0.0, mottle=0.3),
        cap=B.cut('cap', '#343F4D', '#74889A', '#1F2731', **matt),
        rock=B.cut('rock', '#3A4454', '#8AA0B2', '#1F252F', top=salt, **rock),
        dark=B.cut('dark', '#262C36', '#5F7284', '#12161C', **rock),
        slate=B.cut('slate', '#53667E', '#B7CBD8', '#2F3C50', top=salt, **rock),
        pale=B.cut('pale', '#7288A0', '#D6E4EA', '#465A72', **rock),
        rust=B.cut('rust', '#8A4A2A', '#C98250', '#4E2716', rough=0.75, coat=0.0, mottle=0.6, scale=3.0),
        iron=B.cut('iron', '#4A515B', '#AEBBC6', '#5A3A2C', rough=0.36, coat=0.3, metal=0.55, mottle=0.45, scale=2.2, worn=0.85),
        bronze=B.cut('bronze', '#8E6638', '#F0CE94', '#3E6A60', rough=0.32, coat=0.3, metal=0.7, mottle=0.85, scale=3.4, worn=0.75),
        brass=rig.gold('brass', '#E2A64C', 0.24), bright=B.cut('bright', '#C4CDD2', '#FFFFFF', '#77848E', rough=0.24, coat=0.4, metal=0.8, worn=0.7),
        moss=T.rock('moss', '#527A36', '#2D4C1E', '#86AC50', rough=0.8, coat=0.0, bump=0.9, scale=7.0),
        deep=rig.material('deep', '#0C0F14', rough=0.8), ember=T.glow('#B8600E', 0.9), coals=T.glow('#6E3408', 0.7), dusk=T.gem('#C46A10', 0.24), hot=T.glow('#FFA428', 1.2), lamp=T.glow('#FFE7B0', 1.1),
        amber=T.gem('#E8860E', 0.34), honey=T.gem('#F09418', 0.36),
        teal=rig.material('teal', '#176F72', rough=0.7), felt=rig.material('felt', '#0F4C50', rough=0.8),
        white=rig.material('gullwhite', '#F4F1EA', rough=0.6), grey=rig.material('gullgrey', '#8E9CA8', rough=0.6),
        beak=rig.material('beak', '#EFA02E', rough=0.4, coat=0.4), twig=rig.material('twig', '#8E6440', rough=0.8),
        twig2=rig.material('twig2', '#B98D5C', rough=0.8), egg=rig.material('egg', '#A9D3CC', rough=0.35, coat=0.5))


def col(m, x, y, d, h, r, mat='rock', lean=0.0, cuts=(), seed=0, moss=False, axis=None):
    """A six-sided column from y up to y + h, cut across at the shares in `cuts`: rust sits in each joint."""
    rnd = random.Random(seed * 7 + int(x * 10))
    a = axis or (UPRIGHT + T.RIGHT * math.tan(math.radians(lean))).normalized()
    long = h * R.U / a.dot(T.UP) if abs(a.dot(T.UP)) > 0.3 else h * R.U
    foot = P(x, y, d)
    marks = [0.0, *cuts, 1.0]
    for i, (s, t) in enumerate(zip(marks, marks[1:])):
        off = (T.RIGHT * rnd.uniform(-0.35, 0.35)) * R.U if i else Vector((0, 0, 0))
        gap = 0.28 * R.U if t < 1 else 0
        T.prism(foot + a * long * s + off, a, r * R.U * rnd.uniform(0.96, 1.03), long * (t - s) - gap, m[mat], bevel=0.55 * R.U, spin=math.pi / 6)
        if t < 1:
            T.prism(foot + a * (long * t - 0.5 * R.U), a, r * 0.9 * R.U, 0.8 * R.U, m['rust'], bevel=0, spin=math.pi / 6)
    if moss:
        T.prism(foot + a * (long - 0.35 * R.U), a, r * 0.98 * R.U, 1.1 * R.U, m['moss'], bevel=0.45 * R.U, spin=math.pi / 6)


def nick(m, points, d, r=0.26):
    """A cut in the stone: a dark line with its lower lip in the light."""
    pipe([(x + 0.12, y - 0.28, d - 0.1) for x, y in points], r, m['pale'])
    pipe([(x, y, d) for x, y in points], r, m['deep'])


def hexa(r, sy=1.0, turn=0.0):
    return [(math.cos(math.tau * i / 6 + turn) * r, math.sin(math.tau * i / 6 + turn) * r * sy) for i in range(6)]


def block(w, h, c):
    """A box with cut corners, its middle at (0, 0): the only outline he knows."""
    return [(-w + c, -h), (w - c, -h), (w, -h + c), (w, h - c), (w - c, h), (-w + c, h), (-w, h - c), (-w, -h + c)]


def band(m, at, r, h, axis, mat='bronze', deep=None):
    """A six-sided hoop round a bundle of columns."""
    ax = Vector(axis).normalized()
    turned(at, [(r, -h / 2), (r + 0.9, -h / 2 + 0.3), (r + 0.9, h / 2 - 0.3), (r, h / 2)], m[mat], tuple(ax), seg=6)


# ---------------------------------------------------------------- body

def legs(m):
    slab(block(16, 4.6, 2), (0, 22, 0), 16, m['dark'], bevel=1.0)
    for s in (-1, 1):
        for i, (x, d, r) in enumerate(((6.6, -4, 4.6), (15.8, -4, 4.6), (11.2, 4, 5.4))):
            col(m, s * x, 4, d, 20, r, 'dark' if i < 2 else 'rock', cuts=(0.42, 0.7), seed=i)
        slab(block(9.6, 1.5, 0.8), (s * 11.4, 11.4, 9), 5, m['bronze'], bevel=0.5)
        rivets([(s * 11.4 + x, 11.4, 12.0) for x in (-5.4, 5.4)], 0.8, m['brass'])
        # feet: one broad block, three column ends for toes
        slab(block(11.6, 4.8, 1.8), (s * 12.6, 4.6, 6), 18, m['dark'], bevel=1.0)
        for i in range(3):
            slab(block(3.3, 3.5, 1.1), (s * 12.6 + (i - 1) * 7.2, 4.0, 16.4), 4, m['slate'], bevel=0.7)


CAGE = (0, 45)


def body(m):
    """Columns round a hollow; the amber stands in the hollow behind thin bars."""
    for i, x in enumerate((-19.5, -13, -6.5, 0, 6.5, 13, 19.5)):
        col(m, x, 22, -9, 46 - abs(x) * 0.12, 4.4, 'dark', cuts=(0.4, 0.75), seed=i)
    for s in (-1, 1):
        for i, (x, d, y, h, r) in enumerate(((20.0, 0, 22, 45, 4.6), (13.4, 4.5, 21, 46, 4.4), (10, 7, 58, 9, 3.6), (9.6, 7, 20, 12, 3.8))):
            col(m, s * x, y, d, h, r, 'rock' if i != 1 else 'dark', cuts=(0.27, 0.55, 0.8) if h > 20 else (), seed=i + 3 * s)
        # crystal in the joints under the plates, growing outwards
        for i, (x, y, r, h, lx, ly) in enumerate(((17, 52, 2.2, 7, 0.4, 1), (12.4, 60, 1.9, 6, 0.1, 1), (17.4, 38, 2.4, 7.5, 0.5, 0.8), (13, 30, 2.1, 7, 0.25, 1),
                                                  (18.6, 28, 1.8, 6, 0.5, 0.8), (10.2, 40.5, 1.7, 6, -0.2, 1))):
            spike((s * x, y, 7.2), (s * lx, ly, 0.5), r, h, m['amber' if i % 2 else 'dusk'], spin=i)
    slab(block(9.6, 17, 3), (0, CAGE[1], -1.5), 2, m['deep'], bevel=0)
    slab(block(7.6, 14.5, 2.5), (0, CAGE[1], -0.2), 0.6, m['coals'], bevel=0)
    # the core itself: one tall crystal with two small ones, floating on its base
    spike((0, 32.5, 3), (0, 1, 0.06), 4.8, 25, m['dusk'], spin=0.5, shoulder=0.72)
    spike((-4.8, 32, 3), (-0.2, 1, 0.1), 2.2, 13, m['dusk'], spin=0.1)
    spike((4.9, 32, 3), (0.2, 1, 0.1), 2.2, 11, m['dusk'], spin=0.8)
    for x in (-7.2, -2.7, 2.7, 7.2):  # the cage
        col(m, x, 30, 9.5, 28, 0.95, 'iron')
    for y in (30.6, 58.4):
        slab(block(10.4, 1.9, 0.9), (0, y, 9.6), 4.4, m['bronze'], bevel=0.5)
        rivets([(x, y, 12.2) for x in (-7.4, -2.6, 2.6, 7.4)], 0.8, m['brass'])
    # the belt: a bar of iron with the buckle of a sergeant
    slab(block(22.4, 2.2, 1.0), (0, 24.0, 8), 7, m['iron'], bevel=0.6)
    slab(hexa(5.4, 0.92), (0, 24.2, 13), 2.2, m['bronze'], bevel=0.7)
    slab(hexa(3.2, 0.92), (0, 24.2, 14.6), 1.2, m['dark'], bevel=0.3)
    slab(hexa(1.6), (0, 24.2, 15.5), 0.8, m['brass'], bevel=0.2)
    rivets([(s * x, 24.0, 11.8) for s in (-1, 1) for x in (9.4, 17.6)], 0.95, m['brass'])
    halo(0, 45, 12, AMBER, 0.28)


def plate(m, n, s):
    """A hexagon of basalt, thick as a paving stone, with a bronze edge. Rank marks on the left, medals on the right."""
    x, y = s * 11.2, (57.0 if n < 3 else 38.2)
    r, d, yaw = 11.1, 13.5, s * 13
    slab(hexa(r, 0.94), (x, y, d), 5.2, m['slate'], bevel=1.2, yaw=yaw)
    slab(hexa(r - 2.5, 0.94), (x, y, d + 2.8), 1.0, m['bronze'], bevel=0.35, yaw=yaw)
    slab(hexa(r - 3.7, 0.94), (x, y, d + 3.1), 1.4, m['rock'], bevel=0.4, yaw=yaw)
    k = math.sin(math.radians(yaw))
    rivets([(x + a * 0.97, y + b, d + 3.0 - a * k) for a, b in hexa(r - 1.25, 0.94)], 0.8, m['brass'])
    top = d + 4.3
    rnd = random.Random(n)
    for i in range(3):  # corners lost long ago
        a = math.tau * (i * 2 + rnd.choice((0, 1))) / 6 + 0.5
        q = (x + math.cos(a) * r * 0.86, y + math.sin(a) * r * 0.8)
        nick(m, (q, (q[0] - math.cos(a) * 1.7, q[1] - math.sin(a) * 1.0), (q[0] - math.cos(a) * 1.9 + 1.2, q[1] - math.sin(a) * 2.4)), d + 2.9 - (q[0] - x) * math.sin(math.radians(yaw)), 0.22)
    if n == 1:  # three chevrons
        for i in range(3):
            q = 3.0 - i * 2.9
            slab([(-4.6, q - 2.3), (-4.6, q - 0.5), (0, q + 2.0), (4.6, q - 0.5), (4.6, q - 2.3), (0, q + 0.2)], (x, y - 0.6, top), 1.1, m['brass'], bevel=0.25, yaw=yaw)
    elif n == 2:  # a row of medals: ribbon, disc
        for i, w in enumerate((-3.9, 0, 3.9)):
            slab([(-1.3, 4.6), (1.3, 4.6), (1.3, 1.2), (0, 0.2), (-1.3, 1.2)], (x + w, y, top - w * k), 0.7, m['teal' if i % 2 == 0 else 'bright'], bevel=0.15, yaw=yaw)
            slab(hexa(1.75) if i != 1 else T.star(5, 2.2, 1.0), (x + w, y - 1.8, top - w * k + 0.3), 0.9, m['brass'], bevel=0.25, yaw=yaw)
    else:  # an inlay of the same shape, chipped
        slab(hexa(4.3, 0.94, math.pi / 6), (x, y, top), 1.0, m['pale'], bevel=0.45, yaw=yaw)
        slab(hexa(1.9, 0.94, math.pi / 6), (x, y, top + 0.9), 0.8, m['bronze'], bevel=0.3, yaw=yaw)


def shoulder(m, s):
    """Square shoulders of cut pillars in a hoop with rivets."""
    x, y = s * 30.4, 51.0
    for i, (dx, d, h, r) in enumerate(((-7.6, -5, 21.5, 4.4), (0, -7, 25.0, 4.5), (7.6, -5, 22.4, 4.4), (-8.2, 4.5, 17.5, 4.4), (8.0, 4.5, 18.4, 4.4),
                                       (-4.0, 11, 19.6, 4.6), (4.2, 11, 21.0, 4.6))):
        col(m, x + s * dx, y, d, h, r, 'slate' if i in (1, 5, 3) else 'rock', cuts=(0.42, 0.74) if i > 2 else (), seed=i + 20, moss=i in ((0, 4) if s < 0 else (2, 3)))
    slab(block(12.6, 1.6, 0.8), (x, y + 3.4, 16), 2.6, m['bronze'], bevel=0.6)
    for q in (-1, 1):
        slab(block(1.8, 1.6, 0.6), (x + q * 12.0, y + 3.4, 11), 9, m['bronze'], bevel=0.6, yaw=q * 40)
    rivets([(x + a, y + 3.4, 17.7) for a in (-9.4, 0, 9.4)], 0.9, m['brass'])


# ---------------------------------------------------------------- head: a helmet with one long slit

HEAD = (0, 62)
SLIT = (0, 79.4)
LAMP, LX = 4.1, 7.4
MOUTH = (0, 68.2)
FRONT = 14.0


def head(m):
    # the helm: one hewn block, wider at the brow than at the jaw
    slab([(-18.6, 74), (-18.6, 92), (-16.6, 94), (16.6, 94), (18.6, 92), (18.6, 74), (16, 71.6), (-16, 71.6)], (0, 0, 0), 26, m['rock'], bevel=1.3)
    # jaw: three column ends side by side, the middle one the chin
    for x, y, w, h, d in ((-10.6, 68, 5.2, 7.0, 3), (10.6, 68, 5.2, 7.0, 3), (0, 67.2, 7.6, 8.0, 4)):
        slab(block(w, h, 1.9), (x, y, d), 20, m['slate'], bevel=1.1)
    # the slit goes right across; cheeks and forehead are plates that leave it open
    slab(block(17.2, 5.6, 1.6), (SLIT[0], SLIT[1], FRONT - 1.4), 1.4, m['deep'], bevel=0)
    for s in (-1, 1):
        slab([(s * 18.9, 85.4), (s * 18.9, 73.8), (s * 13.4, 70.6), (s * 8.4, 70.6), (s * 11.2, 74.0), (s * 15.4, 74.8), (s * 15.4, 85.4)][::s],
             (0, 0, FRONT + 0.4), 4.6, m['slate'], bevel=0.8)
        col(m, s * 19.4, 69.5, 5, 21.5, 3.5, 'rock', cuts=(0.3, 0.68), seed=9 + s)  # a column for each temple, the visor hangs on it
        slab(hexa(2.3), (s * 20.0, 79.4, 10), 2.0, m['bronze'], bevel=0.5)
        slab(hexa(1.1), (s * 20.0, 79.4, 11.4), 0.8, m['brass'], bevel=0.2)
        rivets([(s * 17.1, 76.4, FRONT + 3.0), (s * 13.0, 72.6, FRONT + 3.0)], 0.8, m['brass'])
    slab([(-2.6, 75.0), (2.6, 75.0), (4.4, 71.4), (-4.4, 71.4)], (0, 0, FRONT + 0.6), 4.2, m['bronze'], bevel=0.7)  # the nose guard
    # years of weather, and a tally on the jaw: he counts
    nick(m, ((-15.6, 88.6), (-13.2, 87.2), (-12.4, 88.0), (-9.8, 86.4)), FRONT + 2.6)
    nick(m, ((17.6, 83.6), (16.4, 81.6), (17.4, 80.4)), FRONT + 3.4)
    for i in range(4):
        nick(m, ((9.0 + i * 1.4, 69.2), (9.2 + i * 1.4, 65.6)), 13.4)
    nick(m, ((8.2, 66.4), (14.6, 68.4)), 13.4)
    nick(m, ((-13.8, 63.6), (-12.0, 65.4), (-12.6, 67.0)), 13.4)
    # the forehead: a band of bronze with the badge of the watch
    slab([(-18.9, 85.0), (-18.9, 92), (-17, 93.9), (17, 93.9), (18.9, 92), (18.9, 85.0)], (0, 0, FRONT - 0.6), 3.2, m['slate'], bevel=0.8)
    slab(block(18.8, 1.5, 0.6), (0, 91.0, FRONT + 1.2), 2.0, m['bronze'], bevel=0.45)
    rivets([(x, 91.0, FRONT + 2.6) for x in (-15.4, -11, 11, 15.4)], 0.8, m['brass'])
    slab(hexa(4.6, 0.95), (0, 90.4, FRONT + 2.2), 2.4, m['bronze'], bevel=0.7)
    slab(T.star(6, 2.9, 1.3), (0, 90.4, FRONT + 3.7), 1.0, m['brass'], bevel=0.3)


def crown(m):
    """The flat top: columns cut off level, as a sergeant likes it, with a little moss at the back."""
    for i, (x, d, h) in enumerate(((-14.2, -6, 8.2), (-7.2, -8, 9.0), (0, -9, 8.6), (7.2, -8, 9.0), (-14.6, 4, 7.0), (-7.4, 6, 7.2), (0, 7, 7.0), (7.4, 6, 7.2))):
        col(m, x, 89, d, h, 4.1, 'slate' if i in (1, 4, 6) else 'rock', seed=i + 40, moss=i in (0, 2, 5))


CROOK = (14.4, 91)


def crook(m):
    """The one column that will not stand in line. A part of its own: he pushes it back."""
    col(m, 14.4, 86, 1, 12.4, 4.2, 'pale', cuts=(0.62,), seed=47)


def pupils(m):
    for s in (-1, 1):
        g = lambda d: (s * LX, SLIT[1], d)
        slab(T.ngon(32, LAMP), g(FRONT), 0.5, m['iron'], bevel=0.1)
        slab(T.ngon(32, LAMP * 0.9), g(FRONT + 0.4), 0.4, T.glow('#C97B22', 0.75), bevel=0)
        slab(T.ngon(32, LAMP * 0.74), g(FRONT + 0.8), 0.3, T.glow('#F2C466', 0.85), bevel=0)
        slab(T.ngon(32, LAMP * 0.52), (s * LX, SLIT[1] - 0.5, FRONT + 1.0), 0.3, T.glow('#FFEDBE', 1.0), bevel=0)
        slab(hexa(LAMP * 0.36, 1.0, math.pi / 6), g(FRONT + 1.4), 0.3, m['deep'], bevel=0)
        ball((s * LX - 1.2, SLIT[1] + 1.4, FRONT + 2), 0.55, T.glow('#FFFFFF', 1.6), seg=12)
        halo(s * LX, SLIT[1], 6.0, '#FFD890', 0.25)


def lids(m, mood):
    """Shutters over the slit: two leaves above, two below. cut = lower edge of the upper leaf at nose and temple."""
    x0, y0 = SLIT
    d = FRONT + 3.4
    up = {'open': (4.0, 4.6), 'half': (0.9, 1.3), 'angry': (-0.4, 4.6), 'hurt': (4.6, 2.8), 'dizzy': (5.0, 3.6), 'shut': (2.9, 2.5)}[mood]
    low = {'open': (-4.6, -4.6), 'half': (-3.6, -3.6), 'angry': (-3.4, -2.6), 'hurt': (-4.2, -4.4), 'dizzy': (-5.2, -4.4), 'shut': (-3.9, -3.9)}[mood]
    for s in (-1, 1):
        if mood == 'dizzy':  # the lamps turn in circles
            slab(T.ngon(32, LAMP), (s * LX, y0, FRONT), 0.6, T.glow('#FFE7B0', 0.95), bevel=0.1)
            pts = [(s * LX + math.cos(s * t * 13 + 0.5) * 3.5 * t, y0 + math.sin(s * t * 13 + 0.5) * 3.5 * t, FRONT + 1.2) for t in (i / 50 for i in range(51))]
            pipe(pts, 0.42, m['deep'])
        if mood == 'hurt':  # lamps squeezed to a corner each, pointing at the nose
            pipe([(s * (LX + 3.6), y0 + 3.0, FRONT + 1), (s * (LX - 3.4), y0 - 0.2, FRONT + 1), (s * (LX + 3.6), y0 - 3.2, FRONT + 1)], 0.95, m['lamp'])
            halo(s * LX, y0, 5, '#FFE2A0', 0.3)
        if mood == 'shut':  # he finds something funny, and it is over at once
            pipe([(s * LX - 4.2, y0 - 2.4, FRONT + 1), (s * LX, y0 + 1.6, FRONT + 1), (s * LX + 4.2, y0 - 2.4, FRONT + 1)], 0.95, m['lamp'])
            halo(s * LX, y0, 5, '#FFE2A0', 0.3)
        w = 16.0
        gap = 0.25
        # the upper leaf: an iron shutter with a heavy lip, the brow of the face
        top = 8.8
        a, b = up
        out = [(s * gap, a), (s * w, b), (s * (w + 1.6), b + 1.4), (s * (w + 1.6), top - 1.5), (s * w, top), (s * gap, top)]
        slab(out[::s], (0, y0, d), 3.0, m['iron'], bevel=0.7)
        lip = [(s * gap, a - 0.3), (s * w, b - 0.3), (s * (w + 1.7), b + 1.0), (s * (w + 1.7), b + 2.6), (s * gap, a + 2.0)]
        slab(lip[::s], (0, y0, d + 1.4), 3.0, m['bronze' if mood in ('open', 'half', 'angry') else 'bronze'], bevel=0.6)
        rivets([(s * t, y0 + a + (b - a) * t / w + 0.9, d + 3.2) for t in (3.4, 8.4, 13.4)], 0.62, m['brass'])
        a, b = low
        out = [(s * gap, a), (s * w * 0.96, b), (s * w * 0.96, -5.8), (s * 13.2, -7.0), (s * 6.0, -7.0), (s * gap, -5.6)]
        slab(out[::-s], (0, y0, d - 1.4), 2.4, m['iron'], bevel=0.5)


def mouth(m, mood):
    """He does not speak. A slot in the jaw, square at every corner."""
    x, y = MOUTH
    d = FRONT + 1.6
    if mood == 'shut':  # a straight line, turned down at the ends by two small steps
        out = [(-8.4, -2.6), (-8.4, -0.6), (-6.0, 1.0), (6.0, 1.0), (8.4, -0.6), (8.4, -2.6), (6.2, -2.6), (5.0, -1.2), (-5.0, -1.2), (-6.2, -2.6)]
        slab(out[::-1], (x, y, d), 1.6, m['iron'], bevel=0.5)
        slab([(-7.2, -1.6), (-5.2, 0.35), (5.2, 0.35), (7.2, -1.6), (5.2, -0.45), (-5.2, -0.45)][::-1], (x, y, d + 1.0), 0.5, m['deep'], bevel=0)
        return
    w, h, c = {'talk': (7.4, 3.0, 1.4), 'roar': (9.8, 5.9, 2.4), 'o': (5.0, 4.4, 2.2)}[mood]
    out = block(w, h, c) if mood != 'o' else hexa(5.2, 0.92)
    slab([(a * 1.0, b) for a, b in out], (x, y, d), 2.6, m['iron'], bevel=0.7)
    k = 1.35 if mood != 'talk' else 1.0
    slab(inset(out, k), (x, y, d + 1.2), 0.8, m['deep'], bevel=0)
    if mood == 'o':
        slab(inset(out, 2.4), (x, y, d + 1.7), 0.3, m['ember'], bevel=0)
        halo(x, y, 4.5, AMBER, 0.4)
        return
    # deep in the throat the amber of the core; teeth are cut stones
    slab([(-w * 0.6, -h * 0.62), (w * 0.6, -h * 0.62), (w * 0.42, -h * 0.05), (-w * 0.42, -h * 0.05)], (x, y, d + 1.7), 0.3, m['ember'], bevel=0)
    for i in range(4):
        t = (i - 1.5) * w * 0.43
        q = h * (0.42 if mood == 'roar' else 0.55)
        slab(block(w * 0.18, q / 2, 0.4), (x + t, y + h - k * 0.8 - q / 2, d + 2.0), 1.4, m['bright'], bevel=0.35)
    if mood == 'roar':
        for t in (-0.52, 0.52):
            slab(block(1.8, 1.5, 0.4), (x + t * w, y - h + 2.4, d + 2.0), 1.4, m['bright'], bevel=0.35)
        halo(x, y - 2, 7, AMBER, 0.4)


# ---------------------------------------------------------------- arms, hanging straight down: three columns bound with iron

def bolt(m, at, r, pin=True):
    """A joint without a curve: a six-sided cap with a bronze pin, under which the two halves turn."""
    x, y, d = at
    slab(hexa(r), (x, y, d - 2), 9, m['cap' if pin else 'shade'], bevel=0.7)
    if not pin:  # the half that lies under another one: only a peg
        return
    slab(hexa(r - 1.5), (x, y, d + 2.7), 0.8, m['shade'], bevel=0.35)
    slab(hexa(r * 0.68, 1.0), (x, y, d + 3.0), 0.4, m['rust'], bevel=0)  # rust has run out from under the washer
    slab(hexa(r * 0.62, 1.0), (x, y, d + 3.3), 2.0, m['shaft'], bevel=0.45)
    slab(hexa(r * 0.34, 1.0, math.pi / 6), (x, y, d + 4.4), 1.6, m['bronze'], bevel=0.35)


def facets(o, front, side):
    """Another stone on the faces that turn away: flat, hard sides, whatever the lamps do once the arm is up."""
    bpy.context.view_layer.update()
    turn = o.matrix_world.to_3x3()
    o.data.materials.append(side)
    for f in o.data.polygons:
        f.material_index = 0 if (turn @ f.normal).normalized().dot(T.TOWARD) > 0.8 else 1


def limb(m, a, b, d, r, spread, mats, seed, cuts, ends=(0, 0, 0)):
    """Three columns side by side from a to b, square to the player, a flat face to the front, the middle one before the
    others. mats = (face, side) for each; ends = how much each one is longer than b: cut stone never ends in one line."""
    v = Vector((b[0] - a[0], b[1] - a[1]))
    ax = (T.RIGHT * v.x + T.UP * v.y).normalized()
    n = Vector((-v.y, v.x)).normalized()
    for i, k in enumerate((-1, 1, 0)):
        q = Vector(a) + n * spread * k
        rr = r * (1.0 if k else 1.16)
        marks = [0.0, *[c + 0.13 * k for c in cuts], 1.0]
        foot, long = P(q.x, q.y, d + (0 if k else r * 0.95)), (v.length + ends[i]) * R.U
        for j, (t0, t1) in enumerate(zip(marks, marks[1:])):
            wide = rr * (1.0 if j % 2 else 0.96)
            o = T.prism(foot + ax * long * t0, ax, wide * R.U, long * (t1 - t0) - 0.7 * R.U, m[mats[i][0]], bevel=0.32 * R.U)
            best, spin = -1, 0
            for step in (0, math.pi / 6):  # the turn that shows a face, not an edge
                w = o.matrix_world.to_3x3()
                top = max((w @ f.normal).normalized().dot(T.TOWARD) for f in o.data.polygons)
                if top > best + 0.01:
                    best, spin = top, step
                o.matrix_world = o.matrix_world @ Matrix.Rotation(math.pi / 6, 4, 'Z')
                bpy.context.view_layer.update()
            o.matrix_world = o.matrix_world @ Matrix.Rotation(spin - math.pi / 3, 4, 'Z')
            facets(o, None, m[mats[i][1]])
        T.prism(foot + ax * 0.3 * R.U, ax, rr * 0.86 * R.U, long * 0.93, m['rust'], bevel=0, spin=math.pi / 6)
    return v.normalized(), n


ARM = (('shaft', 'shade'), ('shade', 'shade'), ('light', 'shaft'))  # left, right, middle: three stones, three values


def upper(m, s):
    a, b = (SHOULDER[0] * s, SHOULDER[1]), (ELBOW[0] * s, ELBOW[1])
    bolt(m, (*a, 0), 6.4, pin=False)
    bolt(m, (*b, 1), 5.4)  # seen when the forearm goes behind his back
    v, n = limb(m, a, (b[0], b[1] + 4), 1, 4.6, 5.0, ARM, 1, (0.5,), (-0.8, 0.3, 1.2))
    turn = math.degrees(math.atan2(v.y, v.x)) + 90
    c = Vector(a) + v * 10.4
    slab(block(10.0, 1.4, 0.7), (c.x, c.y, 5), 11, m['bronze'], bevel=0.6, turn=turn)
    rivets([(c.x + n.x * k, c.y + n.y * k, 10.9) for k in (-6.4, 6.4)], 0.8, m['brass'])


def lower(m, s):
    a, b = (ELBOW[0] * s, ELBOW[1]), (WRIST[0] * s, WRIST[1])
    bolt(m, (*b, 3), 5.6, pin=False)
    v, n = limb(m, (a[0], a[1] + 1.4), (b[0], b[1] + 2.8), 5, 5.4, 5.9, ARM, 2, (0.5,), (-0.7, 0.4, 1.3))
    bolt(m, (a[0], a[1] + 1.4, 15), 5.3)  # the elbow guard lies on the columns and throws its shadow on them
    slab(hexa(6.0), (*a, 3), 9, m['cap'], bevel=0.6)
    turn = math.degrees(math.atan2(v.y, v.x)) + 90
    c = Vector(a) + v * 12.0
    slab(block(11.6, 1.6, 0.8), (c.x, c.y, 9), 14, m['bronze'], bevel=0.6, turn=turn)
    rivets([(c.x + n.x * q, c.y + n.y * q, 16.4) for q in (-8, 0, 8)], 0.9, m['brass'])


def fist(m, s):
    """A hammerhead: a block with a hoop at each end, the four fingers folded in its middle."""
    x, y = WRIST[0] * s, WRIST[1] - 11.4
    bolt(m, (WRIST[0] * s, WRIST[1], 7), 6.0, pin=False)
    slab(block(12.4, 8.6, 2.6), (x, y, 8), 20, m['shade'], bevel=1.0)
    for q in (-1, 1):
        slab(block(1.7, 9.2, 1.0), (x + q * 10.4, y, 8.4), 21.4, m['bronze'], bevel=0.7)
        rivets([(x + q * 10.4, y + b, 19.6) for b in (-5.4, 5.4)], 0.85, m['brass'])
    slab(block(8.8, 7.4, 1.0), (x, y - 0.8, 17.6), 1.6, m['night'], bevel=0)  # the dark between the fingers
    slab(block(8.7, 3.9, 1.7), (x, y + 4.1, 18.2), 4, m['light'], bevel=0.6)
    slab(hexa(3.0), (x, y + 3.6, 20.2), 0.5, m['rust'], bevel=0)
    slab(hexa(2.4), (x, y + 3.6, 20.6), 1.2, m['bronze'], bevel=0.35)
    for i in range(4):  # fingers, then knuckles: column ends that stand out below the block
        fx, low = x + (i - 1.5) * 4.5, (0, 0.8, 0.6, -0.3)[i if s < 0 else 3 - i]
        slab(block(1.95, 3.2, 0.5), (fx, y - 2.6, 17.4), 4, m['shaft'], bevel=0.35)
        slab(hexa(2.85, 1.2, math.pi / 6), (fx, y - 6.8 - low, 18), 9, m['shaft'], bevel=0.45)
        slab(hexa(2.0, 1.2, math.pi / 6), (fx, y - 6.8 - low, 22.4), 1.4, m['light'], bevel=0.4)


def palm(m, x, y, s):
    bolt(m, (WRIST[0] * s, WRIST[1], 7), 6.0, pin=False)
    slab(block(9.0, 6.4, 2.2), (x, y + 2.4, 9), 11, m['shaft'], bevel=1.1)
    slab(hexa(4.6, 0.95), (x, y + 2.8, 14.8), 2, m['bronze'], bevel=0.5)
    slab(hexa(2.4, 0.95), (x, y + 2.8, 16.2), 1, m['brass'], bevel=0.3)


def hand(m, s):
    """Flat, fingers closed: a salute, a halt, a push."""
    x, y = WRIST[0] * s, WRIST[1] - 9.4
    palm(m, x, y, s)
    for i in range(4):
        fx, long = x + (i - 1.5) * 4.6, (5.6, 6.6, 6.4, 5.2)[i if s > 0 else 3 - i]
        slab(block(2.15, 3.2, 0.8), (fx, y - 6.6, 10), 7, m['light'], bevel=0.7)
        slab(block(2.0, long / 2, 0.8), (fx, y - 9.6 - long / 2, 10), 6.4, m['shaft'], bevel=0.7)
    slab(block(2.4, 5.0, 1.0), (x - s * 10.4, y - 1.4, 10.4), 7, m['light'], bevel=0.8, turn=-s * 26)


def point(m, s):
    """One finger. It is all he ever says."""
    x, y = WRIST[0] * s, WRIST[1] - 9.4
    palm(m, x, y, s)
    fx = x - s * 5.4
    for j, (dy, h, w, mat) in enumerate(((-6.6, 3.6, 2.9, 'light'), (-13.2, 3.8, 2.7, 'shaft'), (-19.6, 3.2, 2.4, 'light'))):
        slab(block(w, h, 0.9), (fx, y + dy, 12), 7.4, m[mat], bevel=0.75)
    slab(block(3.0, 0.9, 0.4), (fx, y - 9.9, 12), 8.6, m['bronze'], bevel=0.35)
    for i in range(3):
        gx = x + s * (-0.5 + 4.4 * i)
        slab(block(2.05, 3.6, 0.9), (gx, y - 5.6, 14), 7, m['light'], bevel=0.7)
        slab(block(1.7, 1.5, 0.6), (gx, y - 7.4, 18), 1.6, m['light'], bevel=0.5)
    slab(block(2.3, 5.4, 1.0), (x + s * 1.2, y - 1.6, 19), 3.4, m['shaft'], bevel=0.8, turn=s * 66)


def blow(m):
    """The hammer straight at the player, in the matt stones of the fists."""
    x, y = 0, 45
    slab(block(26.5, 23.5, 7.5), (x, y, -9), 16, m['bronze'], bevel=1.6)
    rivets([(x + q * 24.0, y + t, -0.6) for q in (-1, 1) for t in (-12, 0, 12)] + [(x + t, y + q * 21.2, -0.6) for q in (-1, 1) for t in (-14, 0, 14)], 1.4, m['brass'])
    slab(block(22.8, 19.8, 6), (x, y, -2), 14, m['shade'], bevel=1.6)
    r = 7.1
    w = r * math.sqrt(3)
    # knuckles: the cut ends of seven columns, packed as they grow
    for i in range(4):
        fx, fy, out = x + (i - 1.5) * w * 0.98, y + 8.2 + (0, 1.0, 0.8, -0.5)[i], (0, 2.0, 1.4, -0.6)[i]
        slab(hexa(r, 1.06, math.pi / 6), (fx, fy, 6 + out), 16, m['shaft'], bevel=1.0, yaw=(i - 1.5) * 5, pitch=-8)
        slab(hexa(r * 0.62, 1.06, math.pi / 6), (fx, fy + 0.4, 14.4 + out), 2.2, m['light'], bevel=0.8, yaw=(i - 1.5) * 5, pitch=-8)
        if i in (0, 2):  # two of them have hit something harder
            q = 1 if i else -1
            nick(m, ((fx + q * 5.4, fy + 3.0), (fx + q * 3.6, fy + 1.6 - i), (fx + q * 3.9, fy + 0.2 - i), (fx + q * 2.2, fy - 1.2 - i)), 16.4 + out, 0.3)
    for i in range(3):
        fx = x + (i - 1) * w * 0.98
        slab(hexa(r * 0.98, 1.0, math.pi / 6), (fx, y - 3.4, 3.5), 14, m['shaft'], bevel=1.0, pitch=10)
    for q in (-1, 1):
        slab(block(3.4, 5.6, 1.6), (x + q * 19.6, y - 4.6, 3), 11, m['shade'], bevel=0.9)
    slab(block(13.5, 4.6, 2.0), (x + 3.0, y - 13.6, 8), 13, m['light'], bevel=1.1, turn=5)
    slab(hexa(4.6, 0.95), (x - 9.4, y - 14.8, 13.4), 4, m['light'], bevel=0.8, turn=5)
    nick(m, ((3.0, 32.6), (5.6, 31.4), (7.0, 32.4), (9.6, 31.2)), 14.8, 0.32)


# ---------------------------------------------------------------- loose bits, the gull, the far light

def banner(m):
    """The torn banner on his belt."""
    top, x = 21.4, 0
    out = [(-6.6, 0), (6.6, 0), (6.3, -9.6), (4.7, -8.1), (3.5, -12.6), (1.6, -10.4), (-0.4, -14.6), (-2.4, -11.2), (-4.1, -13.0), (-5.0, -9.3), (-6.4, -10.8)]
    slab(out[::-1], (x, top, 15), 0.8, m['teal'], bevel=0.2)
    slab([(-6.6, -1.4), (6.6, -1.4), (6.6, -2.4), (-6.6, -2.4)], (x, top, 15.6), 0.5, m['brass'], bevel=0.1)
    pipe([(x - 7.4, top, 15.4), (x + 7.4, top, 15.4)], 1.0, m['bronze'])
    slab(hexa(2.6), (x, top - 6.0, 15.7), 0.6, m['brass'], bevel=0.2)
    slab(hexa(1.6), (x, top - 6.0, 16.1), 0.5, m['felt'], bevel=0.1)


def chains(m, x, y, d, n=4):
    for i in range(n):
        ring((x, y - 1.4 - i * 2.5, d), 1.6, 0.52, m['bright'], (1, 0, 0.35) if i % 2 else (0.35, 0, 1))


NEST = (-29, 75)


def nest(m):
    x, y = NEST
    # its own pillar: when the shoulder has fallen the nest is still safe
    col(m, x + 0.6, 50, -8, y - 50.5, 5.0, 'rock', cuts=(0.35, 0.7), seed=33)
    rnd = random.Random(4)
    for i in range(46):
        a, b = rnd.uniform(0, math.tau), rnd.uniform(0.5, 1.2)
        r = rnd.uniform(6.0, 7.4)
        h = y - 0.6 + rnd.uniform(-1.3, 1.9)
        p = [(x + r * math.cos(a + t * b), h + math.sin(t * 3) * 0.3 + r * 0.16 * math.sin(a + t * b), -4 - r * 0.8 * math.sin(a + t * b)) for t in (0, 0.5, 1)]
        pipe(p, rnd.uniform(0.32, 0.5), m[('twig', 'twig2', 'rust')[i % 3]])
    for dx in (3.6, 5.2):
        ball((x + dx, y + 1.8, -3), 1.7, m['egg'], (0.85, 1.1, 0.85))


GULL = (-31, 77)


def gull(m, fly=False):
    x, y = GULL
    if fly:
        y += 3
    d = -2
    ball((x, y + 2.8, d), 3.6, m['white'], (1.35, 0.92, 0.9), turn=-8)
    ball((x + 4.0, y + 6.6, d + 0.6), 2.5, m['white'])
    ball((x + 5.1, y + 7.2, d + 2.7), 0.5, m['deep'])
    pipe([(x + 5.6, y + 6.4, d + 1.2), (x + 7.4, y + 6.2, d + 1.2), (x + 8.6, y + 5.5, d + 1.2)], 0.9, m['beak'], [1, 0.85, 0.35])
    if not fly:
        ball((x - 1.0, y + 3.3, d + 2.0), 3.2, m['grey'], (1.35, 0.62, 0.5), turn=-14)
        pipe([(x - 3.4, y + 2.6, d + 1), (x - 6.8, y + 1.7, d + 1)], 0.9, m['deep'], [1, 0.3])
        return
    pipe([(x - 3.6, y + 2.2, d), (x - 6.4, y + 1.2, d)], 1.4, m['white'], [1, 0.5])
    for s, k in ((-1, 1.0), (1, 0.9)):  # wings up, tips black
        pts = [(x + s * a * k - 0.6, y + 4 + b * k, d + 1.4 * s) for a, b in ((0.4, 0), (3.2, 5.2), (6.6, 8.0), (10.6, 8.6), (13.2, 7.4))]
        pipe(pts, 2.1, m['grey'], [0.8, 1.1, 0.9, 0.6, 0.25])
        pipe(pts[3:], 1.35, m['deep'], [0.95, 0.35])
    for s in (-1, 1):
        pipe([(x + s * 1.2, y - 0.2, d + 1), (x + s * 1.6, y - 2.6, d + 1)], 0.35, m['beak'])


LIGHT = (38.5, 93)


def lighthouse(m):
    """Small and far away, on its own rock."""
    x, y = LIGHT
    wall, stripe = B.cut('wall', '#B9C2C4', '#E9F0F0', '#76858C', rough=0.6, coat=0.1), B.cut('stripe', '#55707E', '#8FA9B4', '#33464F', rough=0.6, coat=0.1)
    d = -30
    r = [3.0, 2.72, 2.45, 2.2, 2.0]
    for i in range(4):
        turned((x, y - 14 + 3 * i, d), [(r[i], 0), (r[i + 1], 3)], stripe if i % 2 else wall, (0, 1, 0))
    turned((x, y - 2, d), [(2.9, 0), (2.9, 0.7), (1.5, 0.8), (1.5, 3.2), (2.4, 3.3), (0.3, 5.4)], m['dark'], (0, 1, 0))
    ball((x, y, d + 1.4), 1.25, T.glow('#FFF0C8', 2.0))
    m['haze'] = B.cut('haze', '#3E515C', '#5E7682', '#2F404A', top='#718A94', rough=0.9, coat=0.0, mottle=0.5, scale=1.4, worn=0.2)
    for i, (dx, h, w, z) in enumerate(((-4.4, 24, 2.5, 0), (4.6, 22, 2.4, 0), (-1.6, 27.6, 2.7, 3), (2.2, 26.4, 2.7, 3))):  # a stack that goes down into the haze
        col(m, x + dx, y - 42, d + z, h, w, 'haze', seed=i + 60, cuts=(0.4, 0.72))
    halo(x, y, 5, '#FFF0C8', 0.6)


# ---------------------------------------------------------------- what falls

PILLAR = (0, 0)


def pillar(m):
    """The one that comes down: 22 by 56. Its foot is its joint."""
    col(m, 0, 1, 0, 53, 9.8, 'slate', cuts=(0.2, 0.47, 0.72), seed=80)
    for y in (12, 43):
        slab(block(10.6, 2.0, 0.9), (0, y, 8), 8, m['bronze'], bevel=0.6)
        rivets([(x, y, 12.6) for x in (-7, 0, 7)], 1.0, m['brass'])


def stump(m):
    for i, (x, d, h, r) in enumerate(((-6, -3, 9, 5.2), (4.6, -4, 13, 5.4), (0, 5, 7.4, 5.6), (10, 3, 5, 4.4))):
        col(m, x, 0, d, h, r, ('rock', 'slate')[i % 2], seed=i + 90, lean=(-6, 4, 0, 10)[i])
    spike((0, 6, 8), (0.3, 1, 0.4), 1.8, 6, m['amber'])


def heart(m):
    """The core on its own small base, for the end: the one thing left standing."""
    for i, (x, d) in enumerate(((-8, 0), (8, 0), (-4, 7), (4, 7))):
        col(m, x, 28, d, 6 + 1.5 * (i % 2), 4.6, 'rock', seed=i + 70)
    slab(hexa(10.4, 0.42), (0, 35.4, 2), 3, m['bronze'], bevel=0.6)
    spike((0, 36, 3), (0, 1, 0.1), 6.2, 25, T.gem('#FFA62A', 0.22), spin=0.5, shoulder=0.72)
    spike((-6.4, 36, 3), (-0.3, 1, 0.1), 3.0, 13, T.gem('#E8860E', 0.2), spin=0.1)
    spike((6.6, 36, 3), (0.32, 1, 0.1), 3.0, 11, T.gem('#E8860E', 0.2), spin=0.8)
    halo(0, 48, 13, '#FFB62E', 0.35)


def puffs(seed, spots, color=('#E6ECEC', '#FFFFFF', '#A9B7BC')):
    fog = B.cut('fog%d' % seed, *color, rough=0.9, coat=0.0, mottle=0.4, glow=0.06)
    rnd = random.Random(seed)
    for x, y, r in spots:
        for k in range(5):
            a = k * 1.26 + rnd.uniform(0, 1)
            ball((x + math.cos(a) * r * 0.55, y + math.sin(a) * r * 0.42, 24 + k * 0.4), r * 0.7, fog, seg=20)


def dust(m):
    puffs(9, [(-9, 45, 3.6), (-3.4, 46.4, 4.4), (4, 46, 4.6), (10, 44.8, 3.2), (0.6, 49.6, 3.0), (-13.4, 43.8, 1.8), (14.2, 43.6, 1.6)], ('#9AA3A6', '#CBD3D4', '#667074'))


STEAM = (-13.6, 79.0)  # the outer end of the slit: the lamps stay clear


def steam(k):
    """What leaves the slit when he lets off steam: one hard jet that widens, rolls up and is gone. Painted, not
    rendered: balls with an outline look like cotton. Six soft puffs, each lit from above, thinner the older they are."""
    w, h = round(270 * k), round(190 * k)
    jx, jy = 262 * k, 128 * k
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u, v = (jx - xx) / (10 * k), (jy - yy) / (10 * k)  # units outwards and up from the slit
    rgb, al = np.zeros((h, w, 3), np.float32), np.zeros((h, w), np.float32)

    def lay(a, c):
        nonlocal rgb, al
        out = a + al * (1 - a)
        rgb = np.where(out[..., None] > 1e-4, (c * a[..., None] + rgb * (al * (1 - a))[..., None]) / np.maximum(out, 1e-4)[..., None], c)
        al = out
    lit, shade = np.array([244, 248, 247], np.float32), np.array([120, 142, 153], np.float32)
    for x, y, r, a, soft in ((22.0, 6.8, 3.4, 0.45, 0.95), (19.6, 1.4, 3.8, 0.60, 0.8), (17.2, 5.8, 4.8, 0.78, 0.6), (13.6, -0.4, 4.0, 0.86, 0.45), (12.0, 3.6, 4.2, 0.94, 0.35),
                             (8.2, 0.7, 3.2, 1.0, 0.25)):
        dx, dy = (u - x) / r, (v - y) / r
        q = np.sqrt(dx * dx + dy * dy)
        edge = np.clip((1 - q) / soft, 0, 1)
        edge = edge * edge * (3 - 2 * edge)
        up = np.clip(0.52 + 0.55 * dy - 0.12 * dx + 0.2 * (1 - q), 0, 1)[..., None]
        lay(edge * a, shade * (1 - up) + lit * up)
    wide = 0.75 + 0.2 * np.clip(u, 0, 20)  # the jet itself: a cone, white and hard where it leaves the slit
    d = np.abs(v - 0.05 * u) / wide
    lay(np.clip((1 - d) / 0.45, 0, 1) * np.clip(1.0 - u / 11.5, 0, 1) ** 0.7 * np.clip((u + 0.5) / 0.5, 0, 1), np.clip(1.08 - 0.4 * d, 0, 1)[..., None] * lit)
    return Image.fromarray(np.dstack([rgb, al * 255]).clip(0, 255).round().astype(np.uint8), 'RGBA'), [jx, jy]


# ---------------------------------------------------------------- everything, by name

CRACKS = {'plate%d' % i: 'crack%d' % i for i in range(1, 6)}
SLOTS = {'eyes': 'eyesOpen', 'mouth': 'mouthShut', 'handL': 'fistL', 'beam': 'beam0'}
# the right arm wears the left arm's pictures, turned over by the poses (sx -1): a limb is lit from both sides anyway
SAME = {'plate6': dict(of='plate5', at=(11.2, 38.2), parent='body', z=26),
        'armUpR': dict(of='armUpL', at=SHOULDER, parent='body', z=40), 'armLowR': dict(of='armLowL', at=ELBOW, parent='armUpR', z=62),
        'handR': dict(of='fistL', at=WRIST, parent='armLowR', z=60), 'steamR': dict(of='steamL', at=(-STEAM[0], STEAM[1]), parent='head', z=56),
        # the same lower arms once more behind his body: at ease he puts them behind his back
        'armRestL': dict(of='armLowL', at=(-ELBOW[0], ELBOW[1]), parent='armUpL', z=15), 'armRestR': dict(of='armLowL', at=ELBOW, parent='armUpR', z=15)}
ALIAS = {'fistR': 'fistL', 'handL': 'flatL', 'handR': 'flatL', 'pointR': 'pointL', 'crack6': 'crack5'}  # cells with two names  handL is the name of the slot too, so its open hand is rendered as flatL


def build():
    R.begin(bounce='#3E5A66', key=1.12, rim=0.8)
    # less of the second and the low lamp than the pipeline gives: from all sides at once the arms lose their sides
    R.begin.twin = [(o, e * q) for (o, e), q in zip(R.begin.twin, (0.55, 0.3))]
    m = stuff()
    with part('lighthouse', (LIGHT[0], LIGHT[1]), None, 2, line=1):
        lighthouse(m)
    with part('gull', GULL, 'body', 9, line=3):
        gull(m)
    with part('gullFly', GULL, 'body', 11, line=3):
        gull(m, True)
    with part('legs', (0, 0), None, 18):
        legs(m)
    with part('body', (0, 18), None, 20):
        body(m)
        nest(m)  # part of him, like the still chain: a frame may show 32 pictures and no more
        chains(m, 17.6, 23.4, 14)
    for n, s in ((1, -1), (2, 1), (5, -1)):
        with part('plate%d' % n, (s * 11.2, 57.0 if n < 3 else 38.2), 'body', 27 if n < 3 else 26):
            plate(m, n, s)
    for n, s in ((3, -1), (4, 1)):
        with part('plate%d' % n, (s * SHOULDER[0], SHOULDER[1]), 'body', 44):
            shoulder(m, s)
    with part('loose1', (0, 21.4), 'body', 30, line=3):
        banner(m)
    with part('loose2', (-17.6, 23.4), 'body', 31, line=2):
        chains(m, -17.6, 23.4, 14)
    with part('head', HEAD, 'body', 50):
        head(m)
    with part('crown', (0, 92), 'head', 47):
        crown(m)
    with part('crook', CROOK, 'head', 48):
        crook(m)
    with part('pupils', SLIT, 'head', 52, line=0):
        pupils(m)
    for mood in ('open', 'half', 'angry', 'hurt', 'dizzy', 'shut'):
        with part('eyes' + mood.capitalize(), SLIT, 'head', 53, cell='eyes', line=2):
            lids(m, mood)
    for mood in ('shut', 'talk', 'roar', 'o'):
        with part('mouth' + mood.capitalize(), MOUTH, 'head', 54, cell='mouth', line=2):
            mouth(m, mood)
    for side, s in (('L', -1),):
        with part('armUp' + side, (s * SHOULDER[0], SHOULDER[1]), 'body', 40, soft=True):
            upper(m, s)
        with part('armLow' + side, (s * ELBOW[0], ELBOW[1]), 'armUp' + side, 62, soft=True):
            lower(m, s)
        for name, make in (('fist', fist), ('flat', hand), ('point', point)):
            with part(name + side, (s * WRIST[0], WRIST[1]), 'armLow' + side, 60, cell='hand' + side, soft=True):
                make(m, s)
    with part('blow', (0, 45), None, 90, soft=True):
        blow(m)
    for state in ('Whole', 'Cracked', 'Open'):
        with part('core' + state, (0, 45), None, 95, cell='core', line=3):
            M.core(m, state.lower())
    for name, make, at in (('pillar', pillar, (0, 0)), ('stump', stump, (0, 0)), ('dust', dust, (0, 44)), ('heart', heart, (0, 45))):
        with part(name, at, None, 92, cell='prop'):
            make(m)


# ---------------------------------------------------------------- the arena: a causeway in a grey sea

def paving(m, rnd, c, r, xs, ys, height, mats):
    """A floor of column ends, packed as they grow. c = its middle; height(x, y) in units, None leaves a hole."""
    w, h = r * math.sqrt(3), r * 1.5
    for j in range(int(ys[0] / h), int(ys[1] / h) + 1):
        for i in range(int(xs[0] / w) - 1, int(xs[1] / w) + 1):
            x, y = (i + 0.5 * (j % 2)) * w, j * h
            top = height(x, y)
            if top is None:
                continue
            o = T.prism(c + Vector((x, y, top - 40)) * R.U, UPRIGHT, r * 0.965 * R.U, 40 * R.U, m[rnd.choice(mats)], bevel=0.5 * R.U, spin=math.pi / 6)
            o.visible_shadow = True


def seam_layer():
    """Phase 2: the floor has split into two lanes, and what is under it shines out. Light only."""
    w, h = 384, 672
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = (xx / w - 0.5) * 100, (1 - yy / h) * 175
    # the crack zigzags along the joints of the columns, wide near the player, thin at the back
    knots = [(0, -4.0), (8, 1.5), (13, -2.6), (18, 1.6), (22.5, -1.2), (26.5, 1.4), (30, -0.8), (33.5, 0.9), (37, -0.4), (40, 0.3), (43, 0)]
    mid = np.interp(y, [k[0] for k in knots], [k[1] for k in knots])
    wide = np.interp(y, [0, 43, 46], [1.9, 0.35, 0.0])
    off = np.abs(x - mid)
    fade = np.clip((46 - y) / 10, 0, 1)
    line = np.clip((wide - off) / 0.5 + 0.5, 0, 1) * (y < 44)
    lips = np.clip((wide * 1.7 + 0.5 - off) / 0.5 + 0.5, 0, 1) * (y < 45)  # the dark walls of the split
    heat = np.clip(1 - off / np.maximum(0.05, wide), 0, 1)
    glow = np.exp(-off / (3.5 + wide * 3)) * fade * 0.5 + np.exp(-((x / 34) ** 2 + ((y - 20) / 13) ** 2)) * 0.2
    a = np.clip(np.maximum(np.maximum(line, lips * 0.9), glow), 0, 1)
    k = lips * (1 - line)  # 1 on the walls, 0 in the light
    rgb = np.dstack([(214 + 34 * heat * line) * (1 - k) + 34 * k, (106 + 62 * heat * line) * (1 - k) + 16 * k, (26 + 30 * heat * line) * (1 - k) + 10 * k])
    path = os.path.join(R.SHEETS, 'basalt_glow.webp')
    Image.fromarray(np.dstack([rgb, a * 255]).clip(0, 255).round().astype(np.uint8), 'RGBA').save(path, 'WEBP', quality=82, method=6)
    print(path, os.path.getsize(path))


# a night sky that pales towards the sea; the horizon lies behind his chest
ROOM = ('#141D25', '#17222A', '#1C2932', '#22313A', '#2A3B45', '#344751', '#40555F', '#4B626B', '#526A73', '#33474F', '#2C4048', '#263840', '#203138', '#1B2A31')


def mixed(a, b, t):
    return '#' + ''.join('%02X' % round(int(a[i:i + 2], 16) * (1 - t) + int(b[i:i + 2], 16) * t) for i in (1, 3, 5))


def arena(name, k):
    if name == 'glow':
        return seam_layer()
    R.begin(bounce='#2C4650', key=0.55, rim=0.5)
    m = stuff()
    cool = dict(rough=0.6, coat=0.08, mottle=0.6, scale=1.1, worn=0.25)
    m['far'] = B.cut('far', '#34454F', '#4B606B', '#2B3A43', rough=0.9, coat=0.0, mottle=0.4, scale=0.6)
    m['cliff'] = B.cut('cliff', '#26323B', '#4E6470', '#151D23', top='#5E7680', **cool)
    m['pave'] = B.cut('pave', '#37454F', '#7C95A0', '#1E282F', top='#566A74', **cool)
    m['pave2'] = B.cut('pave2', '#2F3B45', '#6C8490', '#1A2228', top='#48596A', **cool)
    m['near'] = B.cut('near', '#1B232B', '#53697A', '#0D1216', top='#3A4C58', **cool)
    m['sea'] = B.cut('sea', '#1C343B', '#48717A', '#122329', rough=0.24, coat=0.7, mottle=0.8, scale=1.3)
    m['swell'] = rig.material('swell', '#4F6C76', rough=1.0)
    m['foam'] = rig.material('foam', '#A9BEC2', rough=0.8)
    rnd = random.Random({'back': 5, 'mid': 6, 'front': 9}[name])
    up = Vector((0, 0, 1))
    if name == 'back':
        for i, (x, top) in enumerate(((33.6, 74), (37, 84), (40.6, 88), (44, 80), (-37, 82), (-41, 90), (-33, 73))):
            col(m, x, 50, -75 + i % 2, top - 50, 2.4, 'far', cuts=(0.5,), seed=i + 30)
        # stacks of columns on both sides, higher and nearer outwards; the middle is haze over an empty sea
        for s in (-1, 1):
            for i in range(9):
                x = s * (24 + i * 3.6)
                col(m, x, 40, -70 + i, 34 + i * 2.2 + rnd.uniform(-3, 5) + (9 if i in (3, 4) else 0), 2.6, 'far', cuts=(0.5,), seed=i)
            for i in range(10):
                x = s * (35 + (i % 5) * 4.4 + (i // 5) * 1.6)
                y = 58 + ((i % 5) / 4) ** 1.5 * 66 - (i // 5) * 26
                col(m, x, 20, -40 + 9 * (i // 5), y + rnd.uniform(-5, 5), 3.5, 'cliff', cuts=(0.22, 0.45, 0.63, 0.82), seed=i + 7 * s, moss=i % 4 == 0)
        for i in range(26):  # slow swells
            y = rnd.uniform(36, 63)
            x, l = rnd.uniform(-46, 46), rnd.uniform(4, 11) * (1.6 - (y - 36) / 40)
            pipe([(x - l, y, -20), (x, y + 0.35, -20), (x + l, y, -20)], 0.16, m['swell'], [0.1, 1, 0.1])
        for i, (x, y, w) in enumerate(((-30, 118, 26), (24, 128, 30), (-8, 142, 34), (34, 104, 20), (-40, 98, 18), (8, 156, 30))):
            hue = 0.25 + 0.55 * (156 - y) / 58
            cloud, under = T.glow(mixed('#22303A', '#4C6169', hue), 1.0), T.glow(mixed('#1C2832', '#40535C', hue), 1.0)
            for j in range(7):
                t = (j - 3) / 3
                for lift, mat in ((0.0, cloud), (-1.5, under)):  # flat light: a paler back, a darker belly
                    ball((x + t * w, y + 1.6 * math.sin(j * 2.1 + i) + lift, -110 - lift), 3.4 + 3.2 * (1 - t * t), mat, (2.1, 0.55, 0.05), seg=24)
        halo(0, 72, 34, '#8FA9B0', 0.2)
        halo(-8, 128, 40, '#7E98A4', 0.16)
        R.layer('basalt', 'back', k, soft=1.4, budget=50_000, room=ROOM)
    elif name == 'mid':
        c = P(0, R.FLOOR - 1.5, -6)

        def height(x, y):  # level where he stands, steps down to the water in front and at the sides
            if y > 66:
                return None
            f = max(0.0, -y - 34) / 9
            e = max(0.0, abs(x) - 44) / 8
            lift = 0 if abs(x) < 34 and abs(y) < 30 else rnd.uniform(-1.3, 0.9)
            return -2.8 * int(f + rnd.uniform(0, 0.8)) - 1.6 * int(e) + lift
        paving(m, rnd, c, 5.6, (-66, 66), (-70, 66), height, ('pave', 'pave', 'pave2'))
        T.lathe(P(0, 10, 0), up, [(160 * R.U, 0), (160 * R.U, 0.2 * R.U)], m['sea'], 64)
        for s in (-1, 1):  # posts of the causeway with a chain between them
            for i, (x, y, h, r_) in enumerate(((47, 30, 34, 4.2), (40.5, 32, 21, 3.8), (49, 25, 15, 4.0), (43, 24, 7, 3.6))):
                col(m, s * x, y, -8 + i * 5, h, r_, 'cliff', cuts=(0.35, 0.7), seed=i + 3 * s, moss=i % 2 == 0)
        R.layer('basalt', 'mid', k, budget=60_000, stand_on=True)
    else:
        for s in (-1, 1):
            for i, (x, y, r_) in enumerate(((50, 26, 6.4), (41.5, 13, 5.6), (52, 13, 5.8), (33, 6.6, 5.0), (46, 3, 6.0), (25, 2.6, 4.2))):
                col(m, s * x, y - 34, 8 + i * 3, 34, r_, 'near', cuts=(0.62, 0.84), seed=i + 5 * s, moss=i in (1, 5))
        R.layer('basalt', 'front', k, budget=44_000)


def trophy(k=1.0):
    """The bust for the shelf: his helmet cast in bronze over dark stone, on the plinth all trophies share."""
    T.begin()
    m = stuff()
    m['slate'], m['pale'] = m['bronze'], B.cut('light', '#B08A55', '#FFE9BC', '#4C7A6E', rough=0.28, coat=0.3, metal=0.7, mottle=0.5, worn=0.7)
    m['iron'] = m['rock']
    before = set(bpy.context.scene.objects)
    head(m)
    crown(m)
    crook(m)
    pupils(m)
    lids(m, 'half')
    mouth(m, 'shut')
    T._fit([o for o in bpy.context.scene.objects if o not in before], (0.1, 0.05, 0.9, 0.79))
    T._glows.clear()
    T.plinth(0.76, 0.93)
    img = T._finish(T._shoot(384, 32), 'trophy')
    img = img.crop(img.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
    q = min(170 / img.width, 166 / img.height)  # the margins of the style guide: 5.5 % round it, 8 % below
    img = img.resize((round(img.width * q), round(img.height * q)), Image.LANCZOS)
    page = Image.new('RGBA', (192, 192), (0, 0, 0, 0))
    page.paste(img, ((192 - img.width) // 2, 176 - img.height))
    img = page
    path = os.path.join(R.SHEETS, 'trophy-2.webp')
    img.save(path, 'WEBP', quality=88, method=6)
    print(path, os.path.getsize(path), img.getchannel('A').getbbox())


def painted(k):
    """Cells that are light, not things: the far beam in three strengths, steam, and the edge of the pillar that will fall."""
    import json
    d = R.folder('basalt', k)

    def keep(name, img, joint, at, z, cell, parent=None):
        img.save(os.path.join(d, name + '.png'))
        with open(os.path.join(d, name + '.json'), 'w') as f:
            json.dump(dict(joint=joint, at=at, parent=parent, z=z, cell=cell), f)

    img, joint = steam(k)
    keep('steamL', img, joint, list(STEAM), 56, None, 'head')
    # drawn small, laid out four times as large by the poses: it is soft
    w, h = round(220 * k), round(80 * k)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u, v = xx / w, (yy / h - 0.5) * 2
    wide = 0.05 + 0.85 * u
    a = np.exp(-(v / wide) ** 2 * 3.0) * (1 - u) ** 1.2 * np.clip(u * 30, 0, 1)
    for i, s in enumerate((0.012, 0.12, 0.24, 0.36)):
        rgb = np.dstack([np.full_like(a, 255), np.full_like(a, 240), np.full_like(a, 205), np.clip(a, 0, 1) * s * 255])
        if i == 0:
            rgb = rgb[:round(8 * k), :round(8 * k)].copy()
            rgb[..., 3] = 6
        keep('beam%d' % i, Image.fromarray(rgb.round().astype(np.uint8), 'RGBA'), [0, rgb.shape[0] / 2], list(LIGHT), 1, 'beam')
    with open(os.path.join(d, 'pillar.json')) as f:
        p = json.load(f)
    al = Image.open(os.path.join(d, 'pillar.png')).getchannel('A')
    big = Image.new('L', (al.width + 2 * round(14 * k), al.height + 2 * round(14 * k)), 0)
    big.paste(al, (round(14 * k), round(14 * k)))
    n = max(1, round(5 * k))
    solid = big.point(lambda q: 255 if q > 128 else 0)
    rim = np.asarray(solid.filter(ImageFilter.MaxFilter(3)), np.float32) - np.asarray(solid.filter(ImageFilter.MinFilter(n * 2 + 1)), np.float32)
    line = Image.fromarray(np.clip(rim, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2 * k))
    soft = np.asarray(line.filter(ImageFilter.GaussianBlur(5 * k)), np.float32) * 1.4
    hard = np.asarray(line, np.float32)
    a = np.clip(np.maximum(hard, soft), 0, 255)
    q = (hard / 255)[..., None]
    rgb = np.array([255, 196, 84], np.float32) * (1 - q) + np.array([255, 246, 214], np.float32) * q
    keep('pillarLit', Image.fromarray(np.dstack([rgb, a]).round().astype(np.uint8), 'RGBA'), [p['joint'][0] + round(14 * k), p['joint'][1] + round(14 * k)], p['at'], 92, 'prop')


if __name__ == '__main__':
    job = sys.argv[1] if len(sys.argv) > 1 else 'render'
    if job == 'arena':
        arena(sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 1.0)
        sys.exit()
    if job == 'trophy':
        trophy()
        sys.exit()
    if job == 'painted':
        painted(float(sys.argv[2]))
        sys.exit()
    R.main('basalt', build, SLOTS, CRACKS, SAME)
    if job == 'pack':
        path = os.path.join(R.BODIES, 'basalt.meta.ts')
        with open(path) as f:
            text = f.read()
        for name, of in ALIAS.items():
            cell = next(q for q in text.split('\n') if q.startswith('  %s: {' % of))
            text = text.replace(cell, cell + '\n' + cell.replace(of, name, 1), 1)
        with open(path, 'w') as f:
            f.write(text)
