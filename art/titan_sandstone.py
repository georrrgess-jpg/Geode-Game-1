"""Titan 3, the Canyon Sphinx Stone, in living parts. See the steps at the top of titans_rig.py.

    GEAR_SCRATCH=<folder> python art/titan_sandstone.py render 0.25          # everything small
    GEAR_SCRATCH=<folder> python art/titan_sandstone.py render 1 head crown  # finals, by name
    GEAR_SCRATCH=<folder> python art/titan_sandstone.py twins 1 ; ... outline 1 ; ... pack 1 ; ... poses out.png
    GEAR_SCRATCH=<folder> python art/titan_sandstone.py arena back|mid|front|glow 1 ; ... trophy

Drawn units: 100 high, feet at (0, 0), y up here and down in the game. Her right arm is the left one's picture turned
over (sx = -1 in sandstone.ts), so arms, paws and the hanging slabs of the headdress are made once.
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from PIL import Image, ImageDraw, ImageFilter  # noqa: E402

import rig  # noqa: E402
import titan_magma as M  # noqa: E402  the gold cores are the same in every fight
import titans_b as B  # noqa: E402
import titans_lib as T  # noqa: E402
import titans_rig as R  # noqa: E402
from titans_rig import P, ball, halo, inset, part, ring, rivets, rounded, shell, slab, spike, stone, turned  # noqa: E402

SHOULDER, ELBOW, WRIST = (26.0, 53.0), (33.5, 35.0), (31.0, 19.0)  # the right side; the left is its mirror
JADE = '#1FA877'
LIT = ('#3CF25E', '#38AEFF', '#FF74D2')  # what the three eyes and their seals light with
STRATA = ('#C98A4A', '#F1DDB0', '#D98F62', '#E0A878', '#B9683C', '#EBC68E')
LOCK = (0.0, 27.4)


def erode(m, depth=0.55, shade=0.4, scale=1.0):
    """Wind has run along the beds for ages: level grooves of uneven depth, a little darker inside."""
    n, l, p = B.nodes_of(m)
    geo = n.new('ShaderNodeNewGeometry')
    lay = n.new('ShaderNodeVectorMath')
    lay.operation = 'MULTIPLY'
    lay.inputs[1].default_value = (1.7 * scale, 1.7 * scale, 7.5 * scale)
    l.new(geo.outputs['Position'], lay.inputs[0])
    grain_ = n.new('ShaderNodeTexNoise')
    grain_.inputs['Scale'].default_value, grain_.inputs['Detail'].default_value = 1.0, 1.2
    l.new(lay.outputs[0], grain_.inputs['Vector'])
    cut = B.ramp(n, [(0.0, '#000000'), (0.36, '#000000'), (0.47, '#FFFFFF'), (1.0, '#FFFFFF')])
    l.new(grain_.outputs['Fac'], cut.inputs['Fac'])
    b = n.new('ShaderNodeBump')
    b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = depth, 0.05
    l.new(cut.outputs['Color'], b.inputs['Height'])
    if p.inputs['Normal'].is_linked:
        l.new(p.inputs['Normal'].links[0].from_socket, b.inputs['Normal'])
    base = p.inputs['Base Color'].links[0].from_socket
    dark = n.new('ShaderNodeMix')
    dark.data_type, dark.blend_type = 'RGBA', 'MULTIPLY'
    low = n.new('ShaderNodeMapRange')
    low.inputs['To Min'].default_value, low.inputs['To Max'].default_value = shade, 0.0
    l.new(cut.outputs['Color'], low.inputs['Value'])
    l.new(low.outputs['Result'], dark.inputs['Factor'])
    l.new(base, dark.inputs[6])
    dark.inputs[7].default_value = rig.linear('#A06038')
    l.new(dark.outputs[2], p.inputs['Base Color'])
    l.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def stuff():
    m = _stuff()
    for name in ('strata', 'ochre', 'rose', 'cream', 'clay', 'low1', 'low2', 'low3'):
        erode(m[name])
    erode(m['face'], 0.4, 0.3, 0.8)
    erode(m['muzzle'], 0.3, 0.22, 0.8)
    return m


def _stuff():
    """Banded sandstone in ochre, rose and cream, turquoise and worn brass inlays, honey glass inside."""
    s = dict(rough=0.55, coat=0.16, mottle=0.4, scale=1.5, worn=0.75)
    return dict(
        strata=T.rock('strata3', '#C98A4A', '#A8683A', '#FFE9C0', rough=0.5, coat=0.2, bump=0.1, scale=1.4, bands=STRATA),
        ochre=B.cut('ochre', '#C6863F', '#F6D7A0', '#9A5E2C', **s),
        rose=B.cut('rose', '#D08A5E', '#FBD8B4', '#A85A38', **s),
        cream=B.cut('cream', '#EBD2A0', '#FFF6DC', '#C79C62', **s),
        clay=B.cut('clay', '#97401F', '#E89A68', '#672812', **s),
        deep3=B.cut('deep3', '#6E3420', '#C07A50', '#421A10', **s),
        # the body lies a step darker than what she wears, so slabs, paws and face stand out from it
        low1=B.cut('low1', '#A5622C', '#E9B87C', '#7A421C', **s), low2=B.cut('low2', '#96502F', '#DDA078', '#6A321A', **s),
        low3=B.cut('low3', '#BE8A50', '#F0CE98', '#8E5C30', **s),
        face=T.rock('face3', '#E2A764', '#C98848', '#FFE6BC', rough=0.5, coat=0.22, bump=0.07, scale=1.1,
                    bands=('#E3AA68', '#EDBE80', '#DB9A58', '#F0C88C', '#E0A460', '#E9B674')),
        muzzle=T.rock('muzzle', '#F3DDB4', '#D8AE78', '#FFF8E4', rough=0.46, coat=0.25, bump=0.05, scale=1.1,
                      bands=('#F4E0B8', '#FAEBCB', '#EBD0A0', '#F6E4C0', '#F0D8AC', '#FBEFD4')),
        teal=B.cut('teal', '#1E9A94', '#9CF0E2', '#0F5E60', rough=0.26, coat=0.6, mottle=0.5, scale=3.0, worn=0.6),
        faded=B.cut('faded', '#6FA79A', '#C9E0CC', '#A98A5C', rough=0.6, coat=0.1, mottle=0.9, scale=3.4, worn=0.4),
        brass=rig.gold('brass', '#D99A34', 0.26),
        bright=B.cut('ivory', '#FBEBC8', '#FFFFFF', '#D9B27C', rough=0.2, coat=0.7, mottle=0.25, worn=0.5),
        deep=rig.material('deep', '#20100A', rough=0.8), shade=rig.material('shade3', '#4A2416', rough=0.8),
        honey=T.gem('#B86A1C', 0.22), amber=T.gem('#D98A2C', 0.26), syrup=T.gem('#8E4814', 0.2),
        sand=B.cut('sand3', '#DDAE6A', '#FFE8BC', '#B98548', rough=0.8, coat=0.0, mottle=0.5, scale=4, glow=0.05),
        jade=T.gem(JADE, 0.2), jadelo=T.gem('#0F6E52', 0.12),
        nose=rig.material('nose', '#9A3E34', rough=0.18, coat=1.0),
        pad=B.cut('pad', '#C9705A', '#FFC0A4', '#8E3E30', rough=0.3, coat=0.5, mottle=0.35, worn=0.4),
        lid=B.cut('lid3', '#C9784A', '#FFC898', '#8E4628', rough=0.4, coat=0.3, mottle=0.3, worn=0.5),
        moss=B.cut('moss3', '#7E9A3E', '#D0DC7E', '#4C6428', rough=0.8, coat=0.0, mottle=0.6, scale=5),
        white=rig.material('sclera', '#FFF6E0', rough=0.12, coat=1.0, emit='#FFF0D0', emit_strength=0.14))


def pipe(points, r, mat, radii=None, cyclic=False):
    """A bent line without corners: the points are only where it passes."""
    if len(points) < 3 or cyclic:
        return R.pipe(points, r, mat, radii, cyclic)
    q = T.smooth([Vector(p) for p in points], 6)
    if radii:
        radii = list(np.interp(np.linspace(0, len(radii) - 1, len(q)), range(len(radii)), radii))
    return R.pipe([tuple(v) for v in q], r, mat, radii)


def front(x, y):
    """How far her pyramid comes towards the player."""
    return 18.5 - 0.17 * (y - 14) - 0.0065 * x * x


def lizard(m, at, turn, k=1.0):
    """One of the small tenants of the cracks."""
    a = math.radians(turn)
    q = lambda u, v, d=0.0: (at[0] + (u * math.cos(a) - v * math.sin(a)) * k, at[1] + (u * math.sin(a) + v * math.cos(a)) * k, at[2] + d)
    pipe([q(-6.4, 1.6), q(-4.6, -0.8), q(-2.4, 0.6), q(0, 0), q(2.2, -0.2), q(3.6, 0.3)], 0.95 * k, m['teal'], [0.1, 0.45, 0.8, 1.15, 0.95, 0.75])
    ball(q(4.6, 0.5, 0.2), 1.15 * k, m['teal'], (1.25, 0.9, 0.8), seg=18, turn=turn)
    for u, s in ((-1.6, 1), (-1.6, -1), (1.8, 1), (1.8, -1)):
        pipe([q(u, 0), q(u + 0.5, s * 1.7), q(u + 1.5, s * 2.1)], 0.36 * k, m['teal'])
    for s in (-1, 1):
        ball(q(5.0, 0.5 + s * 0.6, 0.9), 0.3 * k, m['deep'], seg=10)


def chips(m, seed, places, mat='cream'):
    for i, (x, y, d, r) in enumerate(places):
        stone(seed + i, (x, y, d), (r, r * 0.75, r * 0.8), m[mat], n=14, square=0.9, bevel=0.2, jitter=0.25)


# ---------------------------------------------------------------- body

def legs(m):
    """What never moves: the steps she lies on, her haunches and hind paws. In front of the body, so it leans behind them."""
    for i, (y, hw, h, d, mat) in enumerate(((2.6, 38, 3.0, 17, 'clay'), (8.2, 33.5, 3.0, 18, 'cream'))):
        stone(3000 + i, (0, y, 0), (hw, h, d), m[mat], n=80, square=0.42, bevel=0.8, jitter=0.03)
    for i in range(9):  # a worn painted band on the upper step
        x = -16 + 4 * i
        slab([(-1.3, -1.2), (1.3, -1.2), (0, 1.3)], (x, 8.2, 18.0), 0.8, m['teal' if i % 3 else 'faded'], bevel=0.2, turn=180 * (i % 2))
    for s in (-1, 1):
        stone(3010 + s, (s * 33, 15.5, 2), (11.5, 13.0, 13), m['strata'], n=160, square=0.9, bevel=1.2, jitter=0.03, turn=s * 10)
        stone(3014 + s, (s * 38.5, 4.6, 8), (6.8, 4.6, 9), m['rose'], n=40, square=0.76, bevel=1.0)
        for i in range(3):
            stone(3020 + i, (s * (34.6 + i * 3.9), 3.4, 16), (2.2, 2.8, 3.0), m['muzzle'], n=26, square=0.85, bevel=0.5)
        pipe([(s * 26, 12, 15.5), (s * 27.5, 18, 15.6), (s * 32, 23, 14), (s * 37, 23.5, 11)], 0.75, m['teal'], [0.3, 1, 1, 0.3])
        ball((s * 43, 1.2, 10), 4.4, m['sand'], (1.0, 0.5, 1.3))
    ball((0, 0.4, 20), 5.0, m['sand'], (4.2, 0.5, 0.6))
    ball((-22, 0.8, 21), 4.0, m['sand'], (2.0, 0.6, 0.6))


def body(m):
    """A pyramid in courses, each its own bed of stone. Honey glass with sand in it shows wherever a slab has gone."""
    mats = ('low1', 'low2', 'low3', 'low1', 'low2')
    stone(3099, (0, 7.8, -1), (24, 3.6, 15), m['low2'], n=50, square=0.45, bevel=0.6)  # a foot, for when she rises
    for i, (y0, y1, hw) in enumerate(((10, 21.2, 33), (21, 30.4, 30.5), (30.2, 39.2, 27.6), (39, 48, 24.6), (47.8, 56, 21))):
        y = (y0 + y1) / 2
        stone(3100 + i, (0, y, 0), (hw, (y1 - y0) / 2 + 0.2, front(0, y) - 0.6), m[mats[i]], n=90, square=0.4, bevel=0.9, jitter=0.035)
        for s in (-1, 1):  # beds of another colour in the joints
            if i < 4:
                stone(3110 + i * 2 + s, (s * (hw - 9), y1, 2), (6.0, 1.0, front(hw - 9, y) - 2), m['low3'], n=30, square=0.6, bevel=0.3)
    stone(3120, (0, 57, 0), (13, 5, 11), m['clay'], n=40, square=0.7, bevel=1)  # neck
    for s in (-1, 1):
        ball((s * SHOULDER[0], SHOULDER[1], 0), 7.4, m['honey'])
        # windows of honey glass, sand lying in them, crystals growing out
        for x, y, w, h in ((15.2, 43.2, 6.4, 6.2), (22.4, 25.4, 6.4, 8.6)):
            d = front(x, y)
            slab(rounded([(-w, -h), (w, -h), (w * 0.94, h), (-w * 0.94, h)], 1.6), (s * x, y, d - 0.4), 1.6, m['shade'], bevel=0.3)
            slab(rounded([(-w + 1, -h + 1), (w - 1, -h + 1), (w * 0.94 - 1, h - 1), (-w * 0.94 + 1, h - 1)], 1.2), (s * x, y, d + 0.4), 1.0, m['honey'], bevel=0.5)
            dune = [(-w + 1.4, -h + 1.4), (w - 1.4, -h + 1.4), (w - 1.4, -h * 0.25), (w * 0.3, h * 0.05), (-w * 0.35, -h * 0.35), (-w + 1.4, -h * 0.05)]
            slab(rounded([(px * s, py) for px, py in dune], 1.0), (s * x, y, d + 0.9), 1.0, m['sand'], bevel=0.4)
            pipe([(s * (x + w * 0.3), y + h - 1.4, d + 1.5), (s * (x + w * 0.3), y, d + 1.5)], 0.42, m['sand'])
            for i, (dx, r, k, lean) in enumerate(((-0.6, 1.9, 0.95, -0.25), (0.02, 2.4, 1.25, 0.05), (0.62, 1.8, 0.85, 0.3))):
                spike((s * (x + dx * w), y - h + 0.6, d + 1.6), (s * lean, 1, 0.3), r, h * k, m[('amber', 'honey', 'syrup')[i]], spin=i * 0.5)
    # the collar: rows of clay, cream and turquoise beads under the chin
    for k, (rx, ry, mat) in enumerate(((22.0, 13.0, 'clay'), (19.4, 11.0, 'muzzle'), (16.4, 8.8, 'teal'), (13.4, 6.6, 'clay'))):
        out = [(math.cos(a) * rx, math.sin(a) * ry) for a in [math.pi + math.pi * i / 28 for i in range(29)]]
        slab(out + [(rx, 2), (-rx, 2)], (0, 57, 11.4 + 0.9 * k), 1.6, m[mat], bevel=0.4)
    for i in range(15):
        a = math.pi * (1.06 + 0.88 * i / 14)
        ball((math.cos(a) * 20.7, 57 + math.sin(a) * 12.0, 13.2), 1.0, m['brass'], (1, 1, 0.7), seg=16)
    # the seat of the riddle lock
    x, y = LOCK
    f = front(0, y)
    turned((x, y, f - 1.5), [(14.4, 0), (14.6, 2.2), (13.9, 3.0), (13.2, 3.0), (12.9, 1.4), (0.01, 1.2)], m['clay'], seg=72)
    slab(T.ngon(48, 13.0), (x, y, f), 0.6, m['deep'], bevel=0)
    for i in range(12):
        a = math.tau * i / 12
        ball((x + math.cos(a) * 13.9, y + math.sin(a) * 13.9, f + 1.4), 0.6, m['brass'], (1, 1, 0.7), seg=14)
    lizard(m, (-8.0, 13.2, front(-8, 13) + 0.4), 8, 0.9)


def eye_line(k):
    """The picture on the lock, in units round its middle: an eye with rays. k = the ring that carries this piece."""
    lines = []
    for s in (1, -1):
        lines.append([(-11.9 + 23.8 * i / 60, s * 6.6 * (1 - (abs(-1 + i / 30)) ** 1.7)) for i in range(61)])
    for a in (50, 90, 130):
        r = math.radians(a)
        lines.append([(math.cos(r) * q, math.sin(r) * q) for q in (9.6, 10.6, 11.6)])
    lines.append([(2.0 + 0.4 * i, -5.8 - 0.62 * i) for i in range(9)])
    lo, hi = ((9.45, 12.2), (5.7, 8.35))[k]
    for line in lines:
        run = []
        for p in line + [(99, 99)]:
            if lo <= math.hypot(*p) <= hi:
                run.append(p)
            else:
                if len(run) > 1:
                    yield run
                run = []


def lock(m, k):
    """Three rings of one picture. The riddle is solved when the eye looks at you."""
    x, y = LOCK
    d = front(0, y) + 1.4
    if k == 2:
        turned((x, y, d), [(5.0, 0), (5.0, 1.6), (4.5, 2.2), (0.01, 2.2)], m['cream'], seg=48)
        ring((x, y, d + 2.2), 3.0, 0.5, m['teal'])
        ball((x, y, d + 1.6), 2.0, m['jade'], (0.62, 1.15, 0.8))
        slab([(-0.5, -0.5), (0.5, -0.5), (0, 0.6)], (x, y + 3.95, d + 2.3), 0.4, m['clay'], bevel=0.1)
        return
    r0, r1 = ((9.05, 12.75), (5.25, 8.8))[k]
    turned((x, y, d), [(r1, 0), (r1, 1.4 - k * 0.2), (r1 - 0.5, 2.0), (r0 + 0.5, 2.0), (r0, 1.4), (r0, 0), (r1, 0)], m[('ochre', 'cream')[k]], seg=72)
    for line in eye_line(k):
        pipe([(x + a, y + b, d + 2.0) for a, b in line], 0.85, m['teal'])
        for a, b in (line[0], line[-1]):
            ball((x + a, y + b, d + 2.0), 0.62, m['teal'], seg=12)
    for i in range((10, 6)[k]):  # finger holes
        a = math.tau * (i + 0.5) / (10, 6)[k]
        r = (r0 + 0.75)
        ball((x + math.cos(a) * r, y + math.sin(a) * r, d + 2.0), 0.4, m['deep'], (1, 1, 0.5), seg=10)


CHEST = [(8.4, 37.6), (20.6, 36.6), (23.2, 43), (21.6, 50.0), (13.6, 50.2), (8.6, 47.6)]
FLANK = [(15.2, 34.6), (27.2, 35.4), (30.4, 25), (31, 16.4), (16.0, 15.4), (16.6, 25)]


def plate(m, n, shape, s):
    """A carved slab, thick enough to be seen when it falls: raised rim, a wing in worn turquoise."""
    pts = [(x * s, y) for x, y in shape]
    surf = lambda x, y: front(x, y) + 2.2
    shell(rounded(pts, 1.8), surf, 3.0, m['ochre' if n < 3 else 'rose'], bevel=0.9)
    shell(rounded(inset(pts, 1.5), 1.4), surf, 0.8, m['cream'], bevel=0.35, lift=2.8)
    if n < 3:  # two rows of a wing, one feather long gone
        for r in range(2):
            for i in range(3):
                x, y = 19.2 - i * 4.0 - r * 0.5, 46.4 - r * 5.0
                out = rounded([(-1.65, 2.2), (1.65, 2.2), (1.65, -1.0), (0, -2.6), (-1.65, -1.0)], 0.7, 3)
                slab(out, (s * x, y, surf(x, y) + 3.7), 1.0, m['faded' if (r, i) == (1, n % 2) else ('teal', 'clay')[r]], bevel=0.35, turn=s * 6)
    else:  # a palm in the last light, its paint half gone
        shell(rounded(inset(pts, 2.6), 1.2), surf, 0.6, m['teal'], bevel=0.25, lift=3.2)
        x0 = 22.8
        at = lambda x, y: (s * x, y, surf(x, y) + 4.4)
        pipe([at(x0 - 0.6, 18.4), at(x0 + 0.5, 23), at(x0 - 0.2, 27.6)], 0.95, m['cream'], [1.25, 0.9, 0.8])
        for a, k in ((-78, 1), (-38, 1.15), (4, 1.1), (44, 1.15), (82, 1)):
            t = math.radians(a)
            q = [at(x0 - 0.2 + math.sin(t) * u * k, 27.6 + math.cos(t) * u * k * 0.85 - 0.1 * u * u) for u in (0, 1.7, 3.4, 5.2)]
            pipe(q, 1.05, m['faded' if a == 82 else 'cream'], [0.7, 1.1, 0.9, 0.12])
        ball(at(x0 - 3.6, 20.2), 1.3, m['brass'], (1, 1, 0.5), seg=20)
    x, y = shape[1]
    chips(m, 3200 + n * 5, [(s * (x - 0.6), y + 0.4, surf(x, y) + 2.0, 1.5)], 'rose' if n < 3 else 'ochre')


def pauldron(m, s):
    """A shoulder as a small step pyramid: three worn beds and a turquoise cap."""
    x, y = s * 30.0, 54.6
    for i, (dy, w, h, d, mat) in enumerate(((-3.4, 12.0, 4.0, 11.0, 'rose'), (1.9, 9.9, 3.1, 9.2, 'cream'), (6.0, 7.4, 2.5, 7.0, 'ochre'))):
        a = math.radians(-s * 11)
        stone(3300 + i + 5 * (s > 0), (x - math.sin(a) * dy, y + math.cos(a) * dy, 5), (w, h, d), m[mat], n=70, square=0.55, bevel=0.9, jitter=0.05, turn=-s * 11, taper=0.05)
    for i in range(5):  # a row of inlays along the lowest bed
        t = (-1 + i * 0.5)
        a = math.radians(-s * 11)
        px, py = t * 8.6, -3.6
        slab(rounded([(-1.25, -1.7), (1.25, -1.7), (1.25, 1.7), (-1.25, 1.7)], 0.5, 3),
             (x + px * math.cos(a) - py * math.sin(a), y + px * math.sin(a) + py * math.cos(a), 16.2 - abs(t) * 2.4), 1.1,
             m['faded' if i == 3 else 'teal'], bevel=0.3, turn=-s * 11, yaw=t * 28)
    a = Vector((s * 0.19, 1, 0)).normalized()
    turned((x + a.x * 7.4, y + a.y * 7.4, 5), [(4.6, 0), (4.4, 1.6), (3.0, 3.2), (0.01, 3.9)], m['brass'], tuple(a), seg=32)
    if s < 0:
        for i, (dx, r) in enumerate(((-6.5, 2.0), (-3.6, 1.5), (-8.8, 1.4))):
            ball((x + dx, y + 4.8 - abs(dx) * 0.16, 9), r, m['moss'], (1.3, 0.5, 1.2), seg=20)
    else:
        lizard(m, (x + 3.6, y + 2.6, 14.6), 150, 0.8)


# ---------------------------------------------------------------- head

HEAD = (0, 55)
EYE = (9.6, 73.6, 5.7)
ED = 12.6


def head(m):
    stone(3400, (0, 71.6, 0), (22.4, 17.6, 15.5), m['face'], n=200, square=0.86, bevel=2.0, jitter=0.03)
    for s in (-1, 1):
        ball((s * 13.6, 63.6, 5.4), 9.6, m['face'], (1.12, 0.92, 1.0), seg=48)
        ball((s * 5.0, 61.6, 14.4), 6.6, m['muzzle'], (1.1, 0.86, 0.95), seg=48)
        # sockets, whites, the painted line to the temple
        ball((s * EYE[0], EYE[1], ED - 1.5), EYE[2] * 1.17, m['deep'], (1.03, 1, 0.8))
        ball((s * EYE[0], EYE[1], ED), EYE[2], m['white'])
        pipe([(s * 15.4, 72.6, 14.6), (s * 18, 72.7, 13.4), (s * 21.4, 74.6, 9.6), (s * 23.4, 77.0, 6)], 0.95, T.line_mat(), [1.1, 1.0, 0.75, 0.15])
        pipe([(s * 13.4, 68.4, 15.8), (s * 15.6, 65.6, 15.4), (s * 18.2, 65.0, 13.2)], 0.6, T.line_mat(), [0.9, 1.0, 0.2])
        # tabby marks on the cheeks, sockets of the whiskers and the whiskers
        for i, (y, k) in enumerate(((69.4, 0.85), (66.0, 1.0), (62.4, 0.8))):
            pipe([(s * (23.0 - 0.3 * i), y, 7.6), (s * (20.4 - 0.4 * i), y - 0.6, 11.2), (s * (18.2 - 0.6 * i), y - 0.4, 13.2)], 1.05 * k, m['clay'], [0.5, 0.95, 0.9, 0.6, 0.1])
        for i in range(3):
            ball((s * (5.4 + (i % 2) * 2.4), 62.6 - i * 1.5, 20.4 - (i % 2) * 0.8), 0.5, m['clay'], seg=12)
        for i, (dy, up) in enumerate(((0, 0.8), (-2.2, -1.6))):
            pipe([(s * 9.4, 61.6 + dy, 19), (s * 15.5, 61.2 + dy + up * 0.7, 18.6), (s * 21.6, 60.0 + dy + up * 1.7, 15.6)], 0.42, m['bright'], [1, 0.9, 0.2])
    ball((0, 56.6, 13.0), 5.0, m['muzzle'], (1.35, 0.72, 1.0), seg=40)  # chin
    stone(3405, (0, 71.4, 12.4), (3.7, 7.2, 6.4), m['face'], n=120, square=0.9, bevel=0.9, jitter=0.03, taper=0.12)
    slab(rounded([(-3.7, 1.9), (3.7, 1.9), (2.7, -0.9), (0, -2.7), (-2.7, -0.9)], 1.1), (0, 66.0, 18.8), 3.2, m['nose'], bevel=1.0)
    # the mark on her brow
    for x, y, h in ((0, 83.4, 3.6), (-4.2, 82.6, 2.8), (4.2, 82.6, 2.8)):
        pipe([(x * 1.08, y + h, 12.8 - h * 0.6), (x, y, 14.2), (x * 0.8, y - h * 0.8, 14.8)], 1.15, m['clay'], [0.1, 0.9, 1.1, 0.8, 0.1])
    # the brow band, brass with turquoise, where the headdress sits
    band = [(math.sin(a) * 23.2, 70.4 + math.cos(a) * 18.0, 9.0 - 5.5 * abs(math.sin(a)) ** 2) for a in [-2.0 + 4.0 * i / 48 for i in range(49)]]
    pipe(band, 1.6, m['brass'])
    for i in range(8, 41, 3):
        x, y, d = band[i]
        ball((x, y, d + 1.4), 1.0, m['teal'], (1, 1, 0.7), seg=16)
    chips(m, 3410, [(-19.4, 60.0, 10, 1.7), (17.6, 58.2, 10.6, 1.3)], 'muzzle')


WIDE = ((98, 15), (93, 21.4), (87, 26.6), (81, 30.6), (75, 32.8), (67, 33.2), (60, 31), (54, 26.6))


def wide(y):
    for (y0, w0), (y1, w1) in zip(WIDE, WIDE[1:]):
        if y >= y1:
            return w0 + (w1 - w0) * (y0 - min(y, y0)) / (y0 - y1)
    return WIDE[-1][1]


def crown(m):
    """The headdress: beds of stone laid like folded cloth, every end a little different, ears through the top."""
    rnd = random.Random(12)
    n = 9  # below these the cheeks and the hanging slabs hide it
    for i in range(n):
        y1, y0 = 98 - 4 * i, 98 - 4 * (i + 1)
        a, b = wide(y1) + rnd.uniform(-0.6, 0.5), wide(y0) + rnd.uniform(-0.6, 0.5)
        mat = ('clay', 'cream')[i % 2]
        if i == 0:
            out = [(-b, -2.1), (b, -2.1), (a * 0.96, 1.2), (a * 0.62, 2.6), (-a * 0.62, 2.6), (-a * 0.96, 1.2)]
        else:
            out = [(-b, -2.1), (b, -2.1), (a, 2.1), (-a, 2.1)]
        yc = (y0 + y1) / 2
        lie = lambda x, y, i=i: 3.4 + 0.5 * i - 0.0105 * x * x - 0.16 * abs(y - (98 - 4 * i - 2)) + (0.9 if i % 2 else 0)
        shell(rounded([(x, yc + y) for x, y in out], 1.4), lie, 5.0, m[mat], bevel=1.0)
        if i % 2:  # a painted border on the pale beds, worn away where the wind comes from
            for s in (-1, 1):
                for k in range(4):
                    x = b - 3.4 - 3.3 * k
                    if x > 14 and rnd.random() < 0.8:
                        slab([(-1.4, -1.2), (1.4, -1.2), (0, 1.3)], (s * x, yc - 0.1, lie(x, yc) + 5.6), 1.0, m['teal' if rnd.random() < 0.7 else 'faded'], bevel=0.15, yaw=s * 22)
        for s in (-1, 1):  # chips out of the ends, now and then a turquoise bead between two beds
            if rnd.random() < 0.4:
                stone(3500 + i * 2 + (s > 0), (s * (b - 1.2), y0 + 0.6, lie(b, yc) + 3.6), (1.4, 0.9, 1.6), m['rose'], n=14, bevel=0.2, jitter=0.25)
            if i in (4, 6, 8):
                ball((s * (b - 2.2), yc, lie(b, yc) + 5.4), 1.05, m['teal'], (1, 1, 0.7), seg=16)
    for s in (-1, 1):
        for k, mat, d in ((1.0, 'face', 5.4), (0.6, 'pad', 10.4)):
            out = [(-7.2, -6), (7.2, -6), (6.4, 1.5), (3.4, 9.6), (1.2, 10.6), (-3.8, 3.4)]
            slab(rounded([(s * x * k, y * k) for x, y in out], 1.6 * k), (s * (15.2 + (1 - k) * 0.6), 95.4 - (1 - k) * 2.6, d), 5.4, m[mat], bevel=1.3, turn=-s * 9)
        ring((s * 20.6, 99.2, 9.4), 1.7, 0.42, m['brass'], (0.7 * s, 0, 0.7))
    lizard(m, (27.8, 69.0, 8.4), 100, 0.72)


def lappet(m, s=1):
    """The headdress slabs that hang before her shoulders. Joint at the top."""
    x = -23.6 * s
    for i in range(6):
        w = 4.3 - 0.16 * i
        y = 60.4 - 3.7 * i
        slab(rounded([(-w, -1.85), (w, -1.85), (w * 0.99, 1.85), (-w * 0.99, 1.85)], 0.9), (x + 0.12 * i * s, y, 13 + 0.4 * i), 4.6, m[('cream', 'clay')[i % 2]], bevel=0.8)
    slab(rounded([(-4.2, -1.2), (4.2, -1.2), (4.2, 1.2), (-4.2, 1.2)], 0.6), (x + 0.8 * s, 38.8, 15.6), 5, m['brass'], bevel=0.6)
    slab([(-1.2, -1.4), (1.2, -1.4), (0, 1.5)], (x + 0.45 * s, 49.2, 18.6), 0.8, m['teal'], bevel=0.2)


def tuft(m):
    """A bead and three feathers from the ring in her ear."""
    x, y = 0, 45
    ball((x, y - 1.2, 0), 1.2, m['teal'], seg=20)
    for a, h, mat in ((-16, 6.4, 'cream'), (15, 6.4, 'clay'), (0, 7.8, 'muzzle')):
        t = math.radians(a)
        u = (math.sin(t), -math.cos(t))
        pipe([(x + u[0] * q, y - 2 + u[1] * q, 0.4) for q in (0, h * 0.35, h * 0.7, h)], 1.3, m[mat], [0.5, 1.0, 0.95, 0.1])


def pupils(m):
    for s in (-1, 1):
        at = (s * EYE[0], EYE[1])
        g = R.face(*at, ED)
        big = EYE[2] * R.U
        for half, k, mat in ((0.7, 1.01, T.paint('#0A4A3E', 0.15, 1.0)), (0.6, 1.02, T.glow('#1DB78C', 0.55))):
            T._disc(big * k, half, mat).matrix_world = g
        o = T._disc(big * 1.028, 0.3, T.glow('#5CEBB8', 0.55))
        o.matrix_world = g @ Matrix.Rotation(0.27, 4, 'X')
        ball((*at, ED + 4.9), 2.9, m['deep'], (0.4, 1.0, 0.36))  # a cat's pupil: tall and narrow
        for x, y, r in ((-1.5, 1.7, 0.95), (1.5, -1.4, 0.42)):
            ball((at[0] + x, at[1] + y, ED + 5.6), r, T.glow('#FFFFFF', 1.7), seg=16)


def lids(m, mood):
    """What lies over the ball: painted lids, a lash line that runs out, a brow that does half the talking."""
    r = EYE[2] * R.U
    line = T.line_mat()
    for s in (-1, 1):
        cut, slant, by, bt = {'open': (0.42, 0.14, 7.9, 12), 'half': (0.06, 0.02, 7.6, 2), 'angry': (0.24, 0.42, 5.9, 27), 'hurt': (None, 0, 7.2, -22),
                              'dizzy': (0.74, -0.2, 9.0, -14 * s), 'shut': (None, 0, 8.4, -14),
                              'sly': ((0.0, 0.1, 6.2, 16) if s < 0 else (0.5, 0.05, 10.0, -8))}[mood]
        g = R.face(s * EYE[0], EYE[1], ED)

        def on(x, y, k=1.12):
            return Vector((x * r, y * r, math.sqrt(max(0.05, 1 - x * x - y * y)) * r)) * k

        def draw(pts, w, k=1.12, radii=None):
            T.tube([on(x, y, k) for x, y in pts], w * r, line, radii).matrix_world = g

        if mood == 'dizzy':  # each eye goes its own way, and small
            T.sphere((0, 0, 0), r * 1.02, m['white']).matrix_world = g
            way = g @ Matrix.Rotation(-0.42 if s < 0 else 0.4, 4, 'X') @ Matrix.Rotation(-0.36 if s < 0 else -0.3, 4, 'Y')
            T._disc(r * 1.03, 0.5, T.paint('#0A4A3E', 0.15, 1.0)).matrix_world = way
            T._disc(r * 1.04, 0.4, T.glow('#22C79A', 0.7)).matrix_world = way
            T._disc(r * 1.05, 0.17, m['deep']).matrix_world = way
        if cut is None:
            T.sphere((0, 0, 0), r * 1.1, m['lid']).matrix_world = g
            if mood == 'hurt':
                draw([(-s * 0.74, 0.32), (-s * 0.2, 0.04), (s * 0.35, -0.16), (s * 0.82, -0.2)], 0.17, 1.14, [0.7, 1.1, 1.1, 0.6])
                draw([(-s * 0.62, -0.2), (-s * 0.1, -0.32), (s * 0.4, -0.44)], 0.07, 1.14, [0.5, 1, 0.4])
                pipe([(s * (EYE[0] + 5.2), EYE[1] - 2.4, 18), (s * (EYE[0] + 5.6), EYE[1] - 5.6, 18)], 0.75, m['sand'], [0.5, 1.2])
            else:  # laughing: two arches with lashes
                draw([(-0.78, -0.26), (-0.42, 0.12), (0, 0.27), (0.42, 0.12), (0.78, -0.26)], 0.17, 1.14, [0.6, 1.1, 1.2, 1.1, 0.6])
        else:
            lean = -s * slant
            T._dome(r * 1.1, m['lid'], keep_above=cut, slant=lean).matrix_world = g
            no, along = Vector((math.sin(lean), math.cos(lean))), Vector((math.cos(lean), -math.sin(lean)))
            half = math.sqrt(max(0.02, 1 - cut * cut))
            q = [no * cut + along * half * 0.97 * (i / 10 - 1) for i in range(21)]
            T.tube([Vector((v.x * r, v.y * r, math.sqrt(max(0, 1 - v.length_squared)) * r)) * 1.1 for v in q], r * 0.085, line).matrix_world = g
            T._dome(r * 1.08, m['lid'], keep_below={'half': -0.6, 'angry': -0.6}.get(mood, -0.82), slant=-lean * 0.4).matrix_world = g
            tip = no * cut + along * s * half * 0.97
            x0, y0 = EYE[0] * s + tip.x * EYE[2], EYE[1] + tip.y * EYE[2]
            pipe([(x0, y0, ED + 3.6), (x0 + s * 1.6, y0 + 0.9, ED + 2.8), (x0 + s * 3.2, y0 + 2.6, ED + 1.4)], 0.62, line, [1, 0.8, 0.15])
        # the brow: painted clay, thick at the nose, thin at the temple
        a = math.radians(s * bt)
        bx, byy = s * (EYE[0] + 0.8), EYE[1] + by
        pts = []
        for u, v in ((-7.2, -0.9), (-3.4, 0.5), (0.8, 0.9), (4.4, 0.2), (7.8, -1.8)):
            u *= s
            pts.append((bx + u * math.cos(a) - v * math.sin(a), byy + u * math.sin(a) + v * math.cos(a), 16.8 - 0.05 * u * u))
        pipe(pts, 1.75, m['clay'], [0.75, 1.1, 1.05, 0.75, 0.1])
        ball(pts[0], 1.3, m['clay'], seg=20)


MOUTH = (0, 57.8)


def fang(m, x, y, h, w=1.1, d=22.4, lean=0.0):
    pipe([(x, y, d), (x + lean * 0.4, y - h * 0.5, d + 0.4), (x + lean, y - h, d)], w, m['bright'], [1.0, 0.8, 0.06])


def mouth(m, mood):
    x, y = MOUTH
    d = 20.6
    line = T.line_mat()
    if mood in ('shut', 'flat'):
        if mood == 'shut':  # she knows: a long smile that climbs on one side, one fang showing
            pts = [(-8.6, 1.0), (-7.0, -0.9), (-3.4, -1.6), (0, -0.6), (3.6, -1.6), (7.4, -0.2), (10.4, 3.4)]
            fang(m, x + 5.7, y - 0.7, 3.4, 1.15, d + 0.6)
        else:  # and here it falls
            pts = [(-7.6, -2.6), (-4.4, -0.7), (0, 0.2), (4.4, -0.7), (7.6, -2.6)]
        k = len(pts)
        pipe([(x + a, y + b, d + 1.0 - 0.018 * a * a) for a, b in pts], 0.95, line, [0.5] + [1.0] * (k - 2) + [0.5])
        pipe([(x, y + (-0.4 if mood == 'shut' else 0.4), d + 1.2), (x, y + 3.6, d + 1.0)], 0.6, line)
        return
    if mood == 'o':  # pursed, cheeks full of sand
        for s in (-1, 1):
            ball((x + s * 5.6, y + 1.6, d - 5.4), 6.0, m['muzzle'], (1.1, 0.95, 0.9), seg=40)
        turned((x, y + 0.4, d - 0.4), [(4.4, 0), (4.2, 1.6), (3.3, 2.6), (2.4, 2.2), (2.1, 0.8), (0.01, 0.6)], m['pad'], seg=40)
        slab(T.ngon(24, 2.2), (x, y + 0.4, d + 0.4), 0.3, m['deep'], bevel=0)
        return
    w, up, low = {'talk': (7.4, 1.6, 4.2), 'roar': (10.6, 2.6, 9.4)}[mood]
    side = 0.75 if mood == 'roar' else 1.0
    rim = rounded([(-w, up * side + 0.8), (-w * 0.5, up * 0.7), (0, up), (w * 0.5, up * 0.7), (w, up * side + 0.8), (w * 0.72, -low * 0.72), (0, -low), (-w * 0.72, -low * 0.72)], 2.6, 5)
    slab([(a * 1.12, b * 1.1 - 0.4) for a, b in rim], (x, y, d - 1.6), 2.4, m['muzzle'], bevel=0.9)
    slab(rim, (x, y, d + 0.8), 0.7, rig.material('gullet', '#4A120E', rough=0.5), bevel=0)
    ball((x, y - low * 0.72, d + 1.0), w * 0.46, m['pad'], (1.1, 0.62 if mood == 'roar' else 0.42, 0.4))
    pipe([(x + a, y + b, d + 1.2) for a, b in rim], 0.75, line, cyclic=True)
    h = 4.6 if mood == 'roar' else 2.8
    for s in (-1, 1):
        fang(m, x + s * w * 0.6, y + up * 0.7, h, 1.35 if mood == 'roar' else 1.05, d + 2.0, -s * 0.3)
        if mood == 'roar':
            fang(m, x + s * w * 0.42, y - low * 0.78, -3.0, 0.95, d + 2.0)
    for i in range(3 if mood == 'roar' else 0):
        ball((x + (i - 1) * 2.3, y + up * 0.55, d + 1.8), 1.05, m['bright'], (1, 0.9, 0.6), seg=16)


# ---------------------------------------------------------------- the three jade eyes and their seals

def almond(w, h, n=14):
    up = [(-w + 2 * w * i / n, h * (1 - abs(-1 + 2 * i / n) ** 1.9)) for i in range(n + 1)]
    return up + [(x, -y * 0.86) for x, y in reversed(up[1:-1])]


def gem(m, state, color=None):
    """An eye of jade in a stone lid. Dark it sleeps, lit it is the only bright thing on her brow, winking it lies."""
    x, y = 0, 45
    slab(rounded(almond(7.6, 5.9), 0.6, 2), (x, y, 0), 2.6, m['brass'], bevel=0.8)
    slab(rounded(almond(6.6, 4.9), 0.5, 2), (x, y, 1.4), 1.6, m['teal' if state != 'wink' else 'clay'], bevel=0.3)
    if state == 'wink':
        ball((x, y, 0.6), 5.0, m['lid'], (1.12, 0.84, 0.5))
        pipe([(x - 5.2, y + 0.9, 2.6), (x - 2.6, y - 1.5, 3.8), (x, y - 2.1, 4.1), (x + 2.6, y - 1.5, 3.8), (x + 5.2, y + 0.9, 2.6)], 0.75, T.line_mat(), [0.5, 1, 1.1, 1, 0.5])
        for a in (-3.4, 0, 3.4):
            pipe([(x + a, y - 1.9, 3.8), (x + a * 1.3, y - 4.0, 3.4)], 0.5, T.line_mat(), [1, 0.2])
        return
    lit = state == 'lit'
    slab(almond(5.7, 4.1), (x, y, 2.3), 0.4, T.glow(color, 1.0) if lit else m['jadelo'], bevel=0)
    ball((x, y, 1.6), 3.9, T.glow(color, 1.3) if lit else m['jade'], (1, 1, 0.55))
    ball((x, y, 2.6), 3.3, m['deep'] if not lit else T.glow('#FFFFFF', 1.8), (0.26 if not lit else 0.36, 0.95, 0.5))
    if not lit:
        ball((x - 1.9, y + 1.9, 3.6), 0.7, T.glow('#FFFFFF', 0.7), seg=12)
    if lit:
        halo(x, y, 7.5, color, 0.75)


def seal(m, n=0, color=None):
    """A round of jade in a brass ring, the same eye cut into it."""
    x, y = 0, 45
    turned((x, y, 0), [(6.7, 0), (6.9, 1.6), (6.2, 2.7), (5.3, 2.6), (5.1, 1.5), (0.01, 1.4)], m['brass'], seg=48)
    slab(T.ngon(40, 5.1), (x, y, 1.6), 1.2, T.glow(color, 0.85) if color else m['jade'], bevel=0.4)
    ink = T.glow('#FFFFFF', 1.7) if color else m['jadelo']
    out = almond(4.0, 2.9)
    pipe([(x + a, y + b, 2.9) for a, b in out], 0.5, ink, cyclic=True)
    ball((x, y, 2.7), 1.35, ink, (0.8, 1, 0.5), seg=20)
    if color:
        halo(x, y, 7.5, color, 0.7)


# ---------------------------------------------------------------- arms, hanging straight down: the left one

def upper(m):
    (x, y), (ex, ey) = (-SHOULDER[0], SHOULDER[1]), (-ELBOW[0], ELBOW[1])
    ball((x, y, 4), 7.6, m['strata'], seg=48)
    ball((ex, ey, 6), 6.0, m['strata'], seg=40)
    mid = ((x + ex) / 2, (y + ey) / 2, 5)
    turn = math.degrees(math.atan2(ex - x, y - ey))
    stone(3602, mid, (7.4, 11.2, 8.2), m['strata'], n=140, square=0.92, bevel=1.4, turn=turn, jitter=0.03)
    ax = Vector((ex - x, ey - y, 0)).normalized()
    c = Vector(mid) + ax * 1.0
    ring(tuple(c), 7.7, 1.0, m['teal'], tuple(ax))
    ring(tuple(c + ax * 2.0), 7.6, 0.6, m['brass'], tuple(ax))


def lower(m):
    """A cat's foreleg with a broad cuff; the seal sits on it as a part of its own."""
    (x, y), (wx, wy) = (-ELBOW[0], ELBOW[1]), (-WRIST[0], WRIST[1])
    ball((x, y, 7), 6.5, m['strata'], seg=48)
    ball((wx, wy, 10), 6.6, m['muzzle'], seg=40)
    ax = Vector((wx - x, wy - y, 0)).normalized()
    top = Vector((x, y, 9))
    turned(tuple(top), [(5.0, 0), (6.6, 1.2), (7.2, 5), (7.0, 9), (7.4, 14)], m['strata'], tuple(ax), seg=40)
    turned(tuple(top + ax * 5.6), [(7.4, 0), (8.3, 0.5), (8.7, 4.6), (8.9, 9.0), (8.2, 9.6), (7.0, 9.6)], m['clay'], tuple(ax), seg=48)
    for h, r in ((6.2, 8.5), (14.6, 9.0)):
        ring(tuple(top + ax * h), r, 0.95, m['brass'], tuple(ax))
    n = Vector((-ax.y, ax.x, 0))
    for a in (-1.1, 1.1):
        q = top + ax * 10.4 + n * 8.6 * math.sin(a) + Vector((0, 0, 8.6 * math.cos(a)))
        ball(tuple(q), 1.5, m['teal'], (1, 1.6, 0.8), seg=20)


def paw(m):
    """At rest: a big soft paw of cream stone, four toes, the claws kept out of sight."""
    x, y = -WRIST[0], WRIST[1] - 8.4
    ball((-WRIST[0], WRIST[1], 10), 6.4, m['muzzle'], seg=40)
    stone(3621, (x, y + 0.8, 11), (11.0, 8.6, 9.6), m['muzzle'], n=160, square=0.86, bevel=1.4, jitter=0.02)
    for i in range(4):
        fx = x + (i - 1.5) * 5.4
        dy = (0.8, -0.5, -0.5, 0.8)[i]
        ball((fx, y - 5.0 + dy, 17.4), 3.5, m['muzzle'], (0.92, 1.12, 1.05), seg=36)
    for i in range(3):  # painted stripes on the back of the paw
        fx = x + (i - 1) * 5.0
        pipe([(fx, y + 5.6 - abs(i - 1), 19.0), (fx, y + 2.4 - abs(i - 1) * 0.4, 20.4), (fx, y - 1.0, 20.2)], 1.15, m['clay'], [0.1, 0.9, 1.1, 0.8, 0.1])


def pads(m, x, y, d, k):
    """The underside: one heart of a pad and four beans."""
    q = [(-5.6, 0.6), (-4.6, 3.4), (-1.6, 4.4), (0, 3.6), (1.6, 4.4), (4.6, 3.4), (5.6, 0.6), (4.8, -3.0), (2.0, -4.0), (0, -3.2), (-2.0, -4.0), (-4.8, -3.0)]
    slab(rounded([(a * k, b * k) for a, b in q], 1.7 * k), (x, y, d), 2.6 * k, m['pad'], bevel=1.1 * k)


def palm(m):
    """Open, turned to the player: stop, or a kiss of sand."""
    x, y = -WRIST[0], WRIST[1] - 9.4
    ball((-WRIST[0], WRIST[1], 10), 6.4, m['muzzle'], seg=40)
    stone(3631, (x, y + 0.4, 11), (10.6, 8.6, 6.0), m['muzzle'], n=60, square=0.86, bevel=1.6, jitter=0.04)
    pads(m, x, y + 0.6, 16.4, 0.95)
    for i in range(4):
        a = math.radians((-34, -12, 12, 34)[i])
        c = (x + math.sin(a) * 11.4, y - math.cos(a) * 9.4)
        ball((*c, 12), 4.0, m['muzzle'], (0.98, 1.1, 1.0), seg=36, turn=math.degrees(a))
        ball((c[0], c[1] - 0.2, 15.6), 2.1, m['pad'], (0.9, 1.15, 0.5), seg=24, turn=math.degrees(a))


def claw(m):
    """One claw, pointing down. bake() lays four of them under the paw."""
    pipe([(0, 47.6, 0), (0.1, 45, 0), (0.0, 41.8, 0), (-0.5, 38.8, 0)], 1.9, m['bright'], [1.0, 1.0, 0.72, 0.05])


def blow(m):
    """The paw straight at the player: pads spread, four moons of claws."""
    x, y = 0, 45
    turned((x, y - 3, -16), [(15, 0), (17, 4), (17.8, 9), (16, 12), (12, 12)], m['clay'], seg=56)
    ring((x, y - 3, -6), 17.2, 1.7, m['brass'])
    stone(3650, (x, y - 0.6, 0), (20.6, 17, 11), m['muzzle'], n=240, square=0.88, bevel=2.2, jitter=0.03)
    for i in range(4):
        a = math.radians((-52, -18, 18, 52)[i])
        u = (math.sin(a), math.cos(a))
        c = (x + u[0] * 17.2, y - 0.6 + u[1] * 14.4)
        pipe([(c[0] + u[0] * q, c[1] + u[1] * q, 5 + b) for q, b in ((3, 0), (6.8, 2.4), (10, 1.5), (12.8, -2))], 2.5, m['bright'], [1.0, 1.0, 0.7, 0.05])
        ball((*c, 6), 6.7, m['muzzle'], (0.98, 1.08, 1.0), seg=48, turn=-math.degrees(a))
        ball((c[0] + u[0] * 0.4, c[1] + u[1] * 0.4, 11.7), 4.0, m['pad'], (0.92, 1.15, 0.5), seg=36, turn=-math.degrees(a))
    pads(m, x, y - 4.4, 9.8, 1.8)
    for s in (-1, 1):
        for i, (yy, k) in enumerate(((3.0, 0.8), (-2.6, 1.0), (-8.0, 0.8))):
            pipe([(x + s * (20.4 - 0.9 * i), y + yy, 2), (x + s * (18.0 - 0.9 * i), y + yy - 0.6, 7), (x + s * (14.0 - 0.6 * i), y + yy - 0.4, 10.2)], 1.5 * k, m['clay'], [0.7, 1.05, 1.0, 0.65, 0.08])


# ---------------------------------------------------------------- tail, sand, what the break shows

def tail(m):
    """The stem behind her; the hook on top is a part of its own, so its tip can write."""
    pipe(T.smooth([Vector(q) for q in ((30, 20, 0), (39, 22, 0), (43.4, 31, 0), (43.2, 44, 0), (42.2, 56, 0), (41.8, 67, 0))], 6), 2.7, m['strata'])
    for t in ((43.3, 40, 0), (42.4, 53, 0)):
        ring(t, 2.7, 0.75, m['clay'], (-0.05, 1, 0))


def hook(m):
    """Together they make a question mark, high enough that its tuft stands free beside the headdress. The ring at the
    lower end is the seam: its keyline is the only line across the tail."""
    pts = [Vector(q) for q in ((41.8, 65.2, 0), (41.8, 70, 0), (44.4, 76.4, 0), (45.4, 83.4, 0), (42.6, 89.8, 0), (37.4, 91.0, 0))]
    pipe(T.smooth(pts, 6), 2.6, m['strata'])
    ring((41.8, 65.4, 0), 2.75, 0.95, m['clay'], (0, 1, 0))
    ring((38.0, 91.1, 0), 2.4, 0.9, m['brass'], (1, 0.1, 0))
    for a, h in ((172, 6.6), (206, 8.8), (240, 7.6)):
        t = math.radians(a)
        pipe([(37.0 + math.cos(t) * q, 90.7 + math.sin(t) * q, 0.6) for q in (0, h * 0.35, h * 0.7, h)], 2.5, m['clay'], [0.8, 1.2, 0.9, 0.06])


def sand(k):
    """All her sand is one picture: it trickles from the headdress, blows from her palm (turned aside, wide) and runs out
    of an ear. Loose grains, no keyline, thinning out below; joint where it starts. Drawn, not rendered."""
    rnd = random.Random(8)
    over, wide_, high = 4, 14.0, 27.0
    s = R.PX * k * over
    size = (round(wide_ * s), round(high * s))
    top = 1.2
    spread = lambda u: 1.05 + 2.75 * u ** 1.3
    lane = lambda u: 0.35 * math.sin(u * 5.0)
    # the stream: soft strands beside each other, lit from the left, gone before the grains are
    img = Image.new('RGBa', size, (0, 0, 0, 0))
    for off, width, c in ((0.0, 1.0, (172, 98, 40)), (-0.1, 0.84, (238, 172, 86)), (0.34, 0.2, (206, 134, 62)), (-0.34, 0.34, (255, 208, 128)), (-0.02, 0.12, (255, 226, 164))):
        veil = Image.new('L', size, 0)
        pen = ImageDraw.Draw(veil)
        for i in range(260):
            u = i / 260
            x, y, r = wide_ / 2 + lane(u) + off * spread(u), top + u * 20.5, spread(u) * width
            pen.ellipse([(x - r) * s, (y - max(r, 0.5)) * s, (x + r) * s, (y + max(r, 0.5)) * s], fill=round(255 * min(1, 2.4 * (1 - u)) ** 1.3))
        veil = veil.filter(ImageFilter.GaussianBlur((0.22 if width < 0.5 else 0.3) * s))
        coat = Image.new('RGBA', size, (*c, 0))
        coat.putalpha(veil)
        img = Image.alpha_composite(img.convert('RGBA'), coat).convert('RGBa')
    img = img.convert('RGBA')
    for u, side, r in ((0.6, 0.35, 1.5), (0.66, -0.45, 1.9), (0.76, 0.5, 2.2), (0.8, -0.4, 2.3), (0.92, 0.12, 2.2)):  # dust it kicks up
        for q, d, c in ((r, 0, (184, 110, 48)), (r * 0.86, 0.12, (240, 178, 94)), (r * 0.5, 0.36, (255, 218, 148))):
            x, y = wide_ / 2 + lane(u) + side * spread(u) - d * r, top + u * 20.5 - d * r
            veil = Image.new('L', size, 0)
            ImageDraw.Draw(veil).ellipse([(x - q) * s, (y - q) * s, (x + q) * s, (y + q) * s], fill=235 if d < 0.3 else 170)
            coat = Image.new('RGBA', size, (*c, 0))
            coat.putalpha(veil.filter(ImageFilter.GaussianBlur((0.14 if d < 0.3 else 0.5) * s)))
            img = Image.alpha_composite(img, coat)
    pen = ImageDraw.Draw(img)
    grains = []
    for i in range(76):  # loose grains: along both edges, and more and more of them where the stream comes apart
        u = 1 - rnd.random() ** 1.7 * 0.93
        side = rnd.choice((-1, 1)) * rnd.uniform(0.75, 1.3) if u < 0.72 else rnd.uniform(-1.2, 1.2)
        grains.append((u, side, rnd.uniform(0.3, 0.7) * (0.7 + 0.4 * u)))
    for u, side, r in grains:
        x, y = wide_ / 2 + lane(u) + side * spread(u), top + u * 22.6 + rnd.uniform(-0.3, 0.3)
        for q, dx, c in ((r, 0, '#B26E30'), (r * 0.82, 0.14, rnd.choice(('#F0B45C', '#FFCB78', '#FFDFA0'))), (r * 0.36, 0.36, '#FFF2CC')):
            cx, cy = x - dx * r, y - dx * r
            pen.ellipse([(cx - q) * s, (cy - q) * s, (cx + q) * s, (cy + q) * s], fill=c)
    img = img.convert('RGBa').resize((size[0] // over, size[1] // over), Image.LANCZOS).convert('RGBA')
    d = R.folder('sandstone', k)
    img.save(os.path.join(d, 'sand.png'))
    with open(os.path.join(d, 'sand.json'), 'w') as f:
        json.dump(dict(joint=[img.width / 2, top * R.PX * k], at=[0, 58], parent='head', z=58, cell=None), f)
    print('sand', img.size)


def heart(m):
    """The crystal of the place on its small stair."""
    for i, (y, hw, mat) in enumerate(((33.6, 10.6, 'clay'), (35.8, 8.2, 'cream'), (38.0, 5.8, 'ochre'))):
        stone(3700 + i, (0, y, 3 - i), (hw, 1.3, 6 - i * 1.4), m[mat], n=50, square=0.45, bevel=0.4, jitter=0.03)
    for i, (x, h, r, lean) in enumerate(((-3.8, 9.5, 2.1, -0.34), (4.0, 9, 2.0, 0.36), (0, 16, 4.0, 0.0))):
        spike((x, 38.6, i * 1.2), (lean, 1, 0.1), r, h, T.gem('#17B57E' if i < 2 else '#2FDCA0', 0.3), spin=0.3 + i * 0.2)
    halo(0, 50, 11, '#7CFFCB', 0.35)


# ---------------------------------------------------------------- everything, by name

SAME = {
    'armUpR': dict(of='armUpL', at=SHOULDER, parent='body', z=47),
    'armLowR': dict(of='armLowL', at=ELBOW, parent='armUpR', z=62),
    'loose3': dict(of='loose2', at=(23.6, 62.2), parent='head', z=49),
    'gem1': dict(of='gemDark', at=(-25.2, 80.6), parent='crown', z=56),
    'gem2': dict(of='gemDark', at=(0, 94.0), parent='crown', z=56),
    'gem3': dict(of='gemDark', at=(25.2, 80.6), parent='crown', z=56),
    'seal1': dict(of='sealDark', at=(-32.0, 25.4), parent='armLowL', z=64),
    'seal2': dict(of='sealDark', at=(0, 46.6), parent='body', z=32),
    'seal3': dict(of='sealDark', at=(32.0, 25.4), parent='armLowR', z=64),
    'handR': dict(of='fistL', at=WRIST, parent='armLowR', z=60),
}
CRACKS = {'plate%d' % i: 'crack%d' % i for i in range(1, 7)}
SLOTS = {'eyes': 'eyesOpen', 'mouth': 'mouthShut', 'handL': 'fistL'}


def build():
    R.begin(bounce='#7A5230', key=1.0, rim=0.55)
    m = stuff()
    with part('legs', (0, 0), None, 22):
        legs(m)
    with part('body', (0, 14), None, 20):
        body(m)
    for k, r in enumerate((13, 9, 5)):
        with part('ring%d' % (k + 1), LOCK, None, 23 + k, cell='prop', soft=True, line=2):
            lock(m, k)
    for n, shape, s in ((1, CHEST, -1), (2, CHEST, 1), (5, FLANK, -1), (6, FLANK, 1)):
        with part('plate%d' % n, (s * (15.2 if n < 3 else 22.6), 43.2 if n < 3 else 25.4), 'body', 27 if n > 2 else 28):
            plate(m, n, shape, s)
    for n, s in ((3, -1), (4, 1)):
        with part('plate%d' % n, (s * SHOULDER[0], SHOULDER[1]), 'body', 48):
            pauldron(m, s)
    with part('tail', (30, 20), None, 8):
        tail(m)
    with part('loose1', (41.8, 65.6), 'tail', 9):
        hook(m)
    with part('head', HEAD, 'body', 50):
        head(m)
    with part('crown', (0, 78), 'head', 46):
        crown(m)
    with part('loose2', (-23.6, 62.2), 'head', 49, soft=True):
        lappet(m)
    with part('tuft', (0, 45), None, 57, cell='prop', line=2):
        tuft(m)
    with part('pupils', (0, EYE[1]), 'head', 52, line=0):
        pupils(m)
    for mood in ('open', 'half', 'angry', 'hurt', 'dizzy', 'shut'):
        with part('eyes' + mood.capitalize(), (0, EYE[1]), 'head', 53, cell='eyes', line=2):
            lids(m, mood)
    for mood in ('shut', 'talk', 'roar', 'o', 'flat'):
        with part('mouth' + mood.capitalize(), MOUTH, 'head', 54, cell='mouth', line=0 if mood in ('shut', 'flat') else 2):
            mouth(m, mood)
    with part('gemDark', (0, 45), None, 56, cell='gem1', line=3):
        gem(m, 'dark')
    with part('gemWink', (0, 45), None, 56, cell='gem1', line=3):
        gem(m, 'wink')
    with part('sealDark', (0, 45), None, 64, cell='seal1', line=3):
        seal(m)
    for i, c in enumerate(LIT):
        with part('gem%dLit' % (i + 1), (0, 45), None, 56, cell='gem1', line=3):
            gem(m, 'lit', c)
        with part('seal%dLit' % (i + 1), (0, 45), None, 64, cell='seal1', line=3):
            seal(m, i, c)
    with part('armUpL', (-SHOULDER[0], SHOULDER[1]), 'body', 47, soft=True):  # above the headdress (46), so a raised arm stays whole; below the face (50)
        upper(m)
    with part('armLowL', (-ELBOW[0], ELBOW[1]), 'armUpL', 62, soft=True):
        lower(m)
    with part('fistL', (-WRIST[0], WRIST[1]), 'armLowL', 60, cell='handL', soft=True):
        paw(m)
    with part('palmL', (-WRIST[0], WRIST[1]), 'armLowL', 60, cell='handL', soft=True):
        palm(m)
    with part('claw', (0, 45), 'handL', 59, cell='claw', soft=True, line=3):
        claw(m)
    with part('blow', (0, 45), None, 90, soft=True):
        blow(m)
    for state in ('Whole', 'Cracked', 'Open'):
        with part('core' + state, (0, 45), None, 95, cell='core', line=3):
            M.core(m, state.lower())
    with part('heart', (0, 45), None, 92, cell='prop'):
        heart(m)


def moved(make, dx, dy):
    """Things modelled round (0, 45) carried to where their part rests."""
    before = set(bpy.context.scene.objects)
    make()
    new = [o for o in bpy.context.scene.objects if o not in before]
    bpy.context.view_layer.update()
    shift = Matrix.Translation(P(dx, 45 + dy) - P(0, 45))
    for o in new:
        o.matrix_world = shift @ o.matrix_world
    return new


# ---------------------------------------------------------------- made from the finished parts

PX_OUT = R.PX / 3
UNSOLVED = (48, -100, 135)  # how the rings of the lock stand until the break


def bake(k):
    """A frame may take 32 pictures, so what never moves alone is laid on its neighbour here: the unsolved lock on the
    body, the tassels on the crown, four claws under the paw. The untouched pictures wait in raw/."""
    d = R.folder('sandstone', k)
    raw = os.path.join(d, 'raw')
    os.makedirs(raw, exist_ok=True)

    def book(name):
        f = os.path.join(d, name + '.json')
        if os.path.exists(f) and not json.load(open(f)).get('baked'):  # fresh from the camera
            for e in ('.png', '.json'):
                os.replace(os.path.join(d, name + e), os.path.join(raw, name + e))
        b = json.load(open(os.path.join(raw, name + '.json')))
        return b, Image.open(os.path.join(raw, name + '.png')).convert('RGBA')

    def lay(name, bits, under=False):
        """bits: (picture, its joint, where the joint goes in units from the joint of `name`, y up, turn, mirrored)"""
        b, img = book(name)
        pad = int(60 * k)
        out = Image.new('RGBA', (img.width + 2 * pad, img.height + 2 * pad), (0, 0, 0, 0))
        jx, jy = b['joint'][0] + pad, b['joint'][1] + pad
        if not under:
            out.alpha_composite(img, (pad, pad))
        for pic, (px, py), (x, y), turn, flip in bits:
            # four times as large while it is turned, so its lines stay as sharp as the rest
            full = Image.new('RGBA', (out.width, out.height), (0, 0, 0, 0))
            t = math.radians(turn)
            c, n, f = math.cos(t), math.sin(t), -1 if flip else 1
            cx, cy = jx + x * R.PX * k, jy - y * R.PX * k
            full = Image.fromarray(np.asarray(pic).astype(np.uint8)).convert('RGBa').transform(
                full.size, Image.AFFINE, (f * c, f * n, px - f * (c * cx + n * cy), -n, c, py + n * cx - c * cy), Image.BICUBIC).convert('RGBA')
            out.alpha_composite(full)
        if under:
            out.alpha_composite(img, (pad, pad))
        out.save(os.path.join(d, name + '.png'))
        with open(os.path.join(d, name + '.json'), 'w') as f:
            json.dump(dict(b, joint=[jx, jy], baked=True), f)

    rings = []
    for i, turn in enumerate(UNSOLVED):
        with open(os.path.join(d, 'ring%d.json' % (i + 1))) as f:
            rings.append((Image.open(os.path.join(d, 'ring%d.png' % (i + 1))).convert('RGBA'), json.load(f)['joint'], (LOCK[0], LOCK[1] - 14), turn, False))
    lay('body', rings)
    b, img = book('tuft')
    lay('crown', [(img, b['joint'], (s * 20.6, 97.6 - 78), 0, s > 0) for s in (-1, 1)])
    b, img = book('claw')
    lay('fistL', [(img, b['joint'], ((i - 1.5) * 5.4, -15.4 + abs(i - 1.5) * 0.7), (1.5 - i) * 5, False) for i in range(4)], under=True)
    print('baked')


def outline(k):
    """All that shows of her in the sandstorm: head, headdress and arms as a white line with a breath of white inside.
    Made at a third of the sheet's scale, because it is soft: draw it with prop('outline', 0, 0, 0, 3, alpha)."""
    body_, sheet = R.body_of('sandstone'), Image.open(os.path.join(R.SHEETS, 'sandstone_rig.webp')).convert('RGBA')
    keep = {'head', 'crown', 'loose2', 'loose3', 'plate3', 'plate4', 'armUpL', 'armUpR', 'armLowL', 'armLowR', 'handL', 'handR', 'gem1', 'gem2', 'gem3',
            'seal1', 'seal3'}
    names = {p['name'] for p in body_['parts']}
    big = PX_OUT * k
    img = R.draw(body_, sheet, 'idleA', big, hide=names - keep)
    al = img.getchannel('A').point(lambda v: 255 if v > 90 else 0)
    px = lambda v: max(3, int(v * k) * 2 + 1)
    line = np.asarray(al.filter(ImageFilter.MaxFilter(px(2))), float) - np.asarray(al.filter(ImageFilter.MinFilter(px(1))), float)
    glow_ = np.asarray(Image.fromarray(line.clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5 * k)), float)
    # eyes and smile stay: she still watches
    look = lambda *show: np.asarray(R.draw(body_, sheet, 'idleA', big, hide=names - set(show)).getchannel('A'), float)
    marks = np.maximum(look('pupils') * (1 - look('eyes') / 255), look('mouth'))
    a = np.maximum.reduce([np.asarray(Image.fromarray(line.clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7 * k)), float),
                           glow_ * 0.7, np.asarray(al, float) * 0.13, marks]).clip(0, 255)
    out = Image.new('RGBA', img.size, (255, 255, 255, 0))
    out.putalpha(Image.fromarray(a.astype(np.uint8)))
    d = R.folder('sandstone', k)
    out.save(os.path.join(d, 'outline.png'))
    with open(os.path.join(d, 'outline.json'), 'w') as f:
        json.dump(dict(joint=[out.width / 2, out.height - 12 * big], at=[0, 0], parent=None, z=96, cell='prop'), f)
    print('outline', out.getbbox(), out.size)


def trophy():
    """Bronze and stone, 192 px: the head of the riddle on a stand."""
    T.begin()
    m = stuff()
    bronze = B.cut('bronze', '#BC7636', '#FFE0A8', '#6E3C1A', rough=0.34, coat=0.3, metal=0.7, mottle=0.45, scale=1.6, worn=0.9)
    pale = B.cut('bronze2', '#D09A4C', '#FFF0C0', '#8A5A26', rough=0.26, coat=0.4, metal=0.8, mottle=0.35, scale=1.6, worn=0.9)
    dark = B.cut('bronze3', '#5E3A22', '#D09A60', '#30190D', rough=0.36, coat=0.3, metal=0.7, mottle=0.4, worn=0.8)
    grey = B.cut('plinth3', '#8E8378', '#E6DACA', '#554A42', rough=0.5, coat=0.2, mottle=0.5, scale=2, worn=0.8)
    m.update(face=bronze, muzzle=pale, clay=dark, cream=grey, lid=bronze, white=m['bright'], pad=dark, nose=dark, faded=m['teal'])
    before = set(bpy.context.scene.objects)
    head(m)
    crown(m)
    lids(m, 'open')
    pupils(m)
    mouth(m, 'shut')
    for x, y in ((-25.2, 80.6), (0, 94.0), (25.2, 80.6)):
        for o in moved(lambda: gem(m, 'dark'), x, y - 45):
            bpy.context.view_layer.update()
            o.matrix_world = Matrix.Translation(T.TOWARD * 18 * R.U) @ o.matrix_world
    lappet(m)
    lappet(m, -1)
    stone(3800, (0, 46, 1), (20, 9.5, 11), grey, n=70, square=0.5, bevel=1.2, jitter=0.03)
    for k, (rx, ry, mat) in enumerate(((19.0, 15.5, 'clay'), (16.0, 12.6, 'muzzle'), (12.6, 9.6, 'teal'))):
        out = [(math.cos(a) * rx, math.sin(a) * ry) for a in [math.pi + math.pi * i / 28 for i in range(29)]]
        slab(out, (0, 57, 12.0 + 0.9 * k), 1.6, m[mat], bevel=0.4)
    objs = [o for o in bpy.context.scene.objects if o not in before]
    T._fit(objs, (0.09, 0.04, 0.91, 0.79))
    T._glows.clear()
    T.plinth(0.76, 0.93)
    big = T._finish(T._shoot(384, 40), 'trophy')
    big = big.crop(big.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
    q = min(172 / big.width, 166 / big.height)  # the foot stands at 176 px, as on every stand of the new row
    big = big.convert('RGBa').resize((round(big.width * q), round(big.height * q)), Image.LANCZOS).convert('RGBA')
    img = Image.new('RGBA', (192, 192), (0, 0, 0, 0))
    img.paste(big, ((192 - big.width) // 2, 176 - big.height))
    path = os.path.join(R.SHEETS, 'trophy-3.webp')
    q = 92
    while True:
        img.save(path, 'WEBP', quality=q, method=6, alpha_quality=90)
        if os.path.getsize(path) <= 16_000 or q < 60:
            break
        q -= 4
    print(path, img.size, os.path.getsize(path), 'q%d' % q)


# ---------------------------------------------------------------- the arena: a canyon at noon, seen from its shade

def sand_layer():
    """Phase 2: the sand is up. Its left edge fits its right one, so it can be moved sideways for ever. Light only."""
    w, h = 384, 672
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = xx / w * math.tau, yy / h
    rnd = random.Random(31)
    a = np.zeros_like(x)
    for i in range(26):  # long level streaks, whole waves across the width
        n, c, wide_ = rnd.choice((1, 1, 2, 2, 3)), rnd.uniform(0, 1), rnd.uniform(0.01, 0.045)
        bend = 0.025 * np.sin(x * rnd.choice((1, 2)) + rnd.uniform(0, 6))
        a += np.exp(-((y - c - bend) / wide_) ** 2) * (0.5 + 0.5 * np.sin(x * n + rnd.uniform(0, 6))) ** 2 * rnd.uniform(0.4, 1.0)
    a = 1 - np.exp(-a * 0.9)
    a *= 0.42 + 0.35 * np.abs(y - 0.45) * 2  # thinner where she stands
    rgb = np.stack([np.full_like(a, 226), np.full_like(a, 168), np.full_like(a, 104)], axis=2)
    path = os.path.join(R.SHEETS, 'sandstone_glow.webp')
    Image.fromarray(np.dstack([rgb, a.clip(0, 0.75) * 255]).round().astype(np.uint8), 'RGBA').save(path, 'WEBP', quality=60, method=6, alpha_quality=100)
    print(path, os.path.getsize(path))


def jar(m, x, y, d, k, turn, mat):
    """A tall jar, half drowned in sand."""
    a = math.radians(turn)
    ax = (-math.sin(a), math.cos(a), 0)
    at = lambda h: (x + ax[0] * h * k, y + ax[1] * h * k, d)
    turned((x, y, d), [(q[0] * k, q[1] * k) for q in ((5, 0), (8.4, 5), (9.4, 10), (8.4, 15), (5.4, 18.6), (4.6, 20.4), (6.0, 21.8), (5.8, 23), (4.4, 23), (3.6, 20))], m[mat], ax)
    for h, r, c in ((12.6, 9.2, 'teal'), (8.0, 9.3, 'pale'), (17.2, 6.8, 'pale')):
        ring(at(h), r * k, 0.62 * k, m[c], ax)


def cliff(m, rnd, s, d, edge, mats, y0, y1, thick, seed):
    """One wall of the canyon: beds of hard and soft stone, the hard ones standing out as ledges."""
    y, i, hard = y0, 0, True
    while y < y1:
        h = rnd.uniform(8, 15) if hard else rnd.uniform(3, 5.5)
        x = edge(y + h / 2) + (rnd.uniform(-2.5, 0) if hard else rnd.uniform(1.5, 3.5))
        stone(seed + i, (s * (x + 26), y + h / 2, d - (0 if hard else 1.5)), (26, h / 2 + 0.4, thick), m[mats[i % len(mats)]], n=70, square=0.5,
              bevel=0.9, jitter=0.07, turn=s * rnd.uniform(-1.6, 1.6))
        y, i, hard = y + h, i + 1, not hard


def arena(name, k):
    if name == 'glow':
        return sand_layer()
    R.begin(bounce='#3A2A20', key=0.42, rim=0.5)
    m = stuff()
    cool = dict(rough=0.75, coat=0.0, mottle=0.55, scale=0.7, worn=0.45)
    m['wall'] = erode(B.cut('wall', '#33505A', '#6E8C92', '#1E333C', **cool), 0.5, 0.35, 0.35)
    m['wall2'] = erode(B.cut('wall2', '#3F4F52', '#8A9A92', '#25363C', **cool), 0.5, 0.35, 0.35)
    m['wall3'] = erode(B.cut('wall3', '#2A434E', '#5E7E88', '#182B34', **cool), 0.5, 0.35, 0.35)
    m['pave'] = erode(B.cut('pave', '#5C5148', '#B09A7C', '#332C28', rough=0.7, coat=0.05, mottle=0.5, scale=0.8, worn=0.6), 0.3, 0.3, 0.5)
    m['col'] = erode(B.cut('col', '#75604E', '#CDB08A', '#43352C', rough=0.6, coat=0.1, mottle=0.5, scale=1.0, worn=0.6), 0.5, 0.4, 0.6)
    m['dune'] = B.cut('dune', '#8E6C48', '#D8B684', '#5C432C', rough=0.9, coat=0.0, mottle=0.6, scale=1.2)
    m['pot'] = B.cut('pot', '#8A4428', '#E09A68', '#4C2012', rough=0.45, coat=0.25, mottle=0.4, worn=0.6)
    m['pale'] = B.cut('pale', '#C2A67C', '#EFDCB4', '#7E6644', rough=0.6, coat=0.1, mottle=0.5, worn=0.5)
    m['teal'] = B.cut('oldteal', '#2F7A78', '#86C6BC', '#54614E', rough=0.5, coat=0.2, mottle=0.9, scale=2.4, worn=0.5)
    m['iron3'] = B.cut('iron3', '#5A4632', '#C09A68', '#2E2218', rough=0.4, coat=0.2, metal=0.6, mottle=0.4, worn=0.7)
    rnd = random.Random({'back': 5, 'mid': 6, 'front': 9}[name])
    if name == 'back':
        # the far gap, the only bright thing, high above her
        haze = lambda name_, c: rig.material(name_, '#0A0605', rough=1.0, emit=c, emit_strength=0.42)
        # sky is the room's own gradient; two table mountains stand in the noon haze
        slab(rounded([(-60, 90), (24, 90), (22, 146), (16, 149), (13, 156), (-3, 158), (-7, 152), (-14, 150), (-17, 145), (-60, 143)], 1.6), (0, 0, -92), 1, haze('haze1', '#B58468'), bevel=0)
        slab(rounded([(0, 90), (60, 90), (60, 152), (30, 151), (27, 145), (19, 144), (15, 138), (0, 137)], 1.6), (0, 0, -88), 1, haze('haze2', '#946854'), bevel=0)
        far = T.rock('far', '#3E5A5E', '#35505A', '#55706E', rough=0.9, coat=0.0, bump=0.0, scale=0.5, bands=('#2F4A58', '#33505C', '#35505A', '#2E4856'))
        rim = [(-60, -10), (60, -10), (60, 145), (47, 143), (44, 137), (31, 135), (29, 129), (17, 131), (14, 137), (4, 138), (1, 132), (-11, 130), (-14, 136), (-27, 138),
               (-31, 144), (-60, 148)]
        slab(rounded(rim, 2.5), (0, 0, -70), 4, far, bevel=1.2)
        for s in (-1, 1):
            cliff(m, rnd, s, -52, lambda y: 27 + 0.1 * y + 5 * math.sin(y * 0.05 + s), ('wall', 'wall2'), -8, 118 - 9 * s, 7, 1500 + 60 * s)
            cliff(m, rnd, s, -34, lambda y: 45 - 28 * max(0, (y - 80) / 100) ** 1.15 + s, ('wall3', 'wall', 'wall3', 'wall2'), -8, 184, 12, 1700 + 60 * s)
        B.lamp(P(4, 166, -58), (1, 0.74, 0.5), 70, 1.2)
        B.lamp(P(4, 142, -44), (1, 0.7, 0.4), 30, 0.8)
        halo(4, 160, 26, '#F0D0A8', 0.3)
        halo(3, 132, 24, '#B88868', 0.1)
        R.layer('sandstone', 'back', k, soft=1.4, budget=40_000, room=('#E2BC90', '#CFA078', '#A87A60', '#22363E', '#22363E', '#22363E', '#22363E', '#2A2A28'))
    elif name == 'mid':
        up = Vector((0, 0, 1))
        c = P(0, R.FLOOR - 3, -8)
        T.lathe(c - up * 9 * R.U, up, [(r * R.U, h * R.U) for r, h in ((62, 0), (60, 4), (62, 5), (61.5, 9))], m['pave'], 96)
        T.lathe(c + up * 0.05 * R.U, up, [(47 * R.U, 0), (46.4 * R.U, 0.7 * R.U)], m['col'], 96)
        T.lathe(c + up * 0.1 * R.U, up, [(42 * R.U, 0), (42 * R.U, 0.8 * R.U)], m['pave'], 96)
        for i in range(28):  # a ring of worn inlays, the ring she walks at night
            a = math.tau * i / 28
            q = c + Vector((math.cos(a) * 53.5, math.sin(a) * 53.5, 0.1)) * R.U
            B.orb(q, 2.3 * R.U, m['teal' if i % 3 else 'pale'], (1.2, 1.2, 0.24))
        for s in (-1, 1):  # pillars that carried a roof once, their pictures half rubbed off
            for i, (x, top, r, d) in enumerate(((48.5, 130 if s < 0 else 117, 6.6, -12), (52, 60 if s < 0 else 66, 6.0, 10))):
                y0 = 24 if i == 0 else 18
                turned((s * x, y0, d), [(r * 1.35, 0), (r * 1.35, 3), (r, 4), (r * 0.94, (top - y0) * 0.6), (r * 0.9, top - y0 - 2), (r * 0.6, top - y0 + 1), (0.01, top - y0 - 0.5)], m['col'], (0, 1, 0))
                for h, t, mat in ((10, 1.1, 'pot'), (13, 0.7, 'teal'), (0.62 * (top - y0), 1.1, 'pot'), (0.62 * (top - y0) + 3, 0.7, 'teal')):
                    ring((s * x, y0 + h, d), r * 0.96, t, m[mat], (0, 1, 0))
                for j in range(3):  # small carved figures: a bird, a boat, a sun, as far as one can tell
                    y = y0 + 19 + j * 8.5
                    if y < top - 14:
                        cx = s * (x - r * 0.36)
                        slab([[(-1.8, -2), (1.8, -2), (0.4, 0.4), (1.2, 2.2), (-0.6, 1.0)], [(-2.4, 0.4), (2.4, 0.4), (1.4, -1), (-1.4, -1)], T.ngon(10, 1.6)][j],
                             (cx, y, d + r * 0.97), 0.7, m[('teal', 'pot', 'pale')[j]], bevel=0.15, yaw=-s * 22)
            # a fire bowl on the inner side of the tall pillar, for the evening
            x, y, d = s * 41.0, 98, -8
            R.pipe([(x + s * 6, y - 1, d - 2), (x + s * 3, y + 1, d), (x, y + 5, d)], 0.8, m['iron3'])
            turned((x, y + 5, d), [(1.4, 0), (3.8, 1.6), (4.5, 3.6), (4.0, 3.6), (3.2, 2.2)], m['iron3'], (0, 1, 0))
            for dx, r, h, mat in ((-1.4, 1.3, 4.6, T.glow('#A8420F', 0.6)), (1.4, 1.2, 4.2, T.glow('#A8420F', 0.6)), (0, 1.8, 7, T.glow('#D8661C', 0.65)), (0, 1.0, 4.4, T.glow('#F09A40', 0.75))):
                M.flame((x + dx, y + 8, d + (1.4 if h == 4.4 else 0)), r, h, mat, sway=dx or 0.4)
            halo(x, y + 11, 11, '#D8661C', 0.3)
            B.lamp(P(x, y + 14, d + 4), (1, 0.55, 0.2), 5, 0.3)
            ball((s * 46, 20, 20), 12, m['dune'], (2.0, 0.55, 1.2))
        ball((0, 6, 26), 20, m['dune'], (3.4, 0.62, 0.8))
        ball((-34, 10, 22), 12, m['dune'], (2.2, 0.6, 0.8))
        R.layer('sandstone', 'mid', k, budget=52_000, stand_on=True)
    else:
        for s in (-1, 1):
            ball((s * 46, -3, 20), 16, m['dune'], (1.7, 0.8, 1.0))
            ball((s * 22, -7, 24), 12, m['dune'], (2.2, 0.72, 1.0))
            B.lamp(P(s * 26, 20, 44), (1, 0.72, 0.44), 7, 0.5)
        jar(m, -45, -1, 14, 1.2, 14, 'pot')
        jar(m, -34.5, -5.5, 22, 0.66, -26, 'pale')
        jar(m, 46, -5, 12, 1.05, -20, 'pale')
        jar(m, 37, -7, 24, 0.7, 8, 'pot')
        ball((-46, -2, 34), 10, m['dune'], (1.7, 0.62, 0.8))
        ball((44, -3, 36), 10, m['dune'], (1.7, 0.6, 0.8))
        for i, (x, y, r) in enumerate(((-24, 1.2, 3.0), (26, 0.6, 2.6), (-19, -0.4, 1.8), (50, 21, 3.4))):
            stone(560 + i, (x, y, 32), (r, r * 0.8, r), m['col'], n=30, square=0.8, bevel=0.5)
        lizard(m, (27.4, 3.4, 35), 24, 1.0)
        R.layer('sandstone', 'front', k, budget=46_000)


if __name__ == '__main__':
    job, big_ = (sys.argv[1:] + ['render'])[0], float(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[1] in ('outline', 'pack') else 1.0
    if job == 'arena':
        arena(sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 1.0)
    elif job == 'outline':
        outline(big_)
    elif job == 'twins':  # sand in the cracks, not fire
        R.twin('sandstone', 1.0, CRACKS, seed=5, hot='#FFE6B4')
    elif job == 'sand':
        sand(float(sys.argv[2]))
    elif job == 'bake':
        bake(float(sys.argv[2]))
    elif job == 'trophy':
        trophy()
    else:
        R.main('sandstone', build, SLOTS, CRACKS, SAME)
