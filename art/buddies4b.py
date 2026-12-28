"""Three buddies earned by feats: the mole of the deep dig, the glass fox and the little mountain.

Built on buddies2.py (figure in parts, face, materials) and run by buddies_run.py: see there for the commands.
Boxes and joints go to src/buddy/cast/_boxesC2.ts.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from PIL import Image, ImageFilter  # noqa: E402

import buddies2 as B  # noqa: E402
import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import skins_lib as K  # noqa: E402
from buddies2 import Face, brass, enamel, hewn, hide, limb, moss, soft, start, star_points, steel  # noqa: E402
from hammers_lib import (U, ball, box, crystal, cyl, extrude, gear, glow, lathe, rivet, set_gem,  # noqa: E402
                         smooth_lathe, torus, tube, worked)


def ease(a, b, x):
    k = max(0.0, min(1.0, (x - a) / (b - a)))
    return k * k * (3 - 2 * k)


# ---------------------------------------------------------------- atlas: a small mountain with a hut and a moon of his own
def layered(m, tones, low, high, wobble=0.35):
    """Lays strata over a worked stone: bands of colour by height, a little uneven, multiplied into it."""
    n, l, p = L._nodes(m)
    geo = n.new('ShaderNodeNewGeometry')
    split = n.new('ShaderNodeSeparateXYZ')
    l.new(geo.outputs['Position'], split.inputs[0])
    noise = n.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 1.6
    l.new(geo.outputs['Position'], noise.inputs['Vector'])
    add = n.new('ShaderNodeMath')
    add.operation = 'MULTIPLY_ADD'
    add.inputs[1].default_value = wobble
    l.new(noise.outputs['Fac'], add.inputs[0])
    l.new(split.outputs['Z'], add.inputs[2])
    rng = n.new('ShaderNodeMapRange')
    rng.inputs['From Min'].default_value = (low + B.AT[2]) * U + wobble / 2
    rng.inputs['From Max'].default_value = (high + B.AT[2]) * U + wobble / 2
    l.new(add.outputs[0], rng.inputs['Value'])
    ramp_ = n.new('ShaderNodeValToRGB')
    ramp_.color_ramp.interpolation = 'EASE'
    e = ramp_.color_ramp.elements
    for i, c in enumerate(tones):
        s = e[i] if i < 2 else e.new(i / (len(tones) - 1))
        s.position = i / (len(tones) - 1)
        s.color = rig.linear(c)
    l.new(rng.outputs[0], ramp_.inputs['Fac'])
    was = p.inputs['Base Color'].links[0].from_socket
    l.new(L._mix(n, l, was, ramp_.outputs['Color'], 1.0, 'MULTIPLY'), p.inputs['Base Color'])
    return m


STRATA = ('#6A7FB0', '#A8B4DC', '#8C8FC0', '#E8B890', '#93A4D4', '#7C8CC4', '#D8C4C8', '#8FA6DC', '#7088C0')


def slate():
    return layered(worked('#8F9BB4', '#C6D0E0', '#E4ECF6', '#FFFFFF', rough=0.55, coat=0.2, wear=0.9, dirt=0.8, scale=0.8, soot='#2A2036'),
                   STRATA, 10, 96)


def pale_stone():
    return worked('#6A84C8', '#94AEEA', '#BCD2FA', '#FFFFFF', rough=0.4, coat=0.4, wear=0.5, dirt=0.6, scale=0.5, soot='#3A3060')


def snow():
    m = rig.material('snow', '#EAF6FF', rough=0.5, coat=0.35, emit='#6FA8E8', emit_strength=0.05)
    return L.bumped(L.mottled(m, '#A9C6EA', '#DCEBFA', scale=1.5), 'pebble', 0.10, 0.4)


def greens():
    return [worked('#1E3E14', c, l, l, rough=0.85, coat=0, relief='pebble', strength=0.3, wear=0.3, dirt=0.6)
            for c, l in (('#3E8A2A', '#7CC444'), ('#2E7430', '#5CAE46'), ('#62A42C', '#B4DE54'))]


WIDTH = [(12, 24), (22, 34), (34, 36.5), (46, 34.5), (56, 30.5), (66, 24.5), (77, 17), (89, 10), (100, 4.8), (108, 0.5)]


def crag(a, z, lift=0.0):
    """The mountain's side at an angle and a height: broad ribs that run down from the peak."""
    for (z0, r0), (z1, r1) in zip(WIDTH, WIDTH[1:]):
        if z <= z1:
            break
    r = r0 + (r1 - r0) * max(0, min(1, (z - z0) / (z1 - z0)))
    rib = abs(math.sin(a * 2.5 + 0.9 + 0.014 * z)) * 0.17 + abs(math.sin(a * 4 + 2.2 - 0.02 * z)) * 0.07
    front = max(0, -math.sin(a)) ** 3 * (1 - ease(70, 84, z))
    r = max(0.15, r * (0.90 + rib * (1 - 0.9 * front)) + lift)
    lean = -6.5 * ease(60, 108, z) + 3 * ease(92, 108, z)
    return (lean + r * 1.12 * math.cos(a), r * 0.80 * math.sin(a) * (1 - 0.06 * front), z)


def peak(mat, white, rnd):
    rows = [12, 19, 27, 35, 43, 51, 59, 66, 73, 80, 87, 93, 99, 104]
    n = 22
    spots = {}

    def side(u, v):
        i, j = round(u * (len(rows) - 1)), round(v * n)
        if (i, j) not in spots:
            a = math.tau * (j + (0.5 if i % 2 else 0) + rnd.uniform(-0.16, 0.16)) / n
            z = rows[i] + (rnd.uniform(-1.8, 1.8) if 0 < i < len(rows) - 1 else 0)
            spots[i, j] = crag(a, z, rnd.uniform(-1.7, 1.5))
        return spots[i, j], None
    obj = K.surface(len(rows), n, side, mat, smooth=False)
    m = obj.modifiers.new('bevel', 'BEVEL')
    m.width, m.segments, m.limit_method, m.angle_limit = 0.7 * U, 2, 'ANGLE', math.radians(9)

    def cap(u, v):
        a = math.tau * v
        # it hangs lower between the ribs, and in a few soft tongues
        foot = 77.5 + 4.6 * math.sin(3 * a + 1.3) + 3.4 * math.sin(5 * a + 0.4) + 1.8 * math.sin(9 * a)
        foot += 4 * max(0, -math.sin(a)) ** 2
        z = foot + (107 - foot) * u ** 1.15
        puff = 4.0 * min(1, (u * 9) ** 0.5) * (1 - 0.35 * u) * (1 - u ** 6) + 0.9 * math.sin(a * 5 + 7 * u) * u * (1 - u)
        return crag(a, z, puff - 1.0), None
    K.surface(30, 90, cap, white)


def pine(at, h, green, white, bark, seed=1):
    x, y, z = at
    g = L.collect(lambda: _pine(h, green, white, bark, seed))
    L.group(g, at=at)


def _pine(h, green, white, bark, seed):
    rnd = random.Random(seed)
    cyl(h * 0.055, h * 0.3, bark, at=(0, 0, h * 0.1))
    for i in range(4):
        z0, r = h * (0.16 + i * 0.19), h * (0.27 - i * 0.052)
        turn = rnd.random() * 6

        def tier(u, v, z0=z0, r=r, turn=turn, k=1.0):
            a = math.tau * v
            star = 1 + 0.16 * math.cos(a * 7 + turn)
            rr = r * star * (1 - u) ** 0.85
            return (rr * math.cos(a), rr * math.sin(a), z0 + h * 0.30 * u - h * 0.02 * math.cos(a * 7 + turn) * (1 - u)), None
        K.surface(7, 56, tier, green)

        def frost(u, v, z0=z0, r=r, turn=turn):
            a = math.tau * v
            u = 0.46 + 0.54 * u
            star = 1 + 0.16 * math.cos(a * 7 + turn) + 0.10 * math.sin(a * 3 + i)
            rr = r * star * (1 - u) ** 0.85 + h * 0.014
            return (rr * math.cos(a), rr * math.sin(a), z0 + h * 0.31 * u + h * 0.012), None
        K.surface(6, 56, frost, white)


def hut(white, br, log, dark):
    """A cabin of round logs, its roof bent under the snow."""
    for i in range(5):
        for y in (-5.2, 5.2):
            cyl(1.25, 17, log, at=(0, y, 1.2 + i * 2.2), rot=(0, 90, 0), bevel=0.4)
        for x in (-7.2, 7.2):
            cyl(1.25, 12.6, log, at=(x, 0, 2.3 + i * 2.2), rot=(90, 0, 0), bevel=0.4)
    box(14, 10, 12, dark, at=(0, 0, 6), bevel=0.5)
    extrude([(-7.4, 11), (7.4, 11), (0, 19.4)], 11, log, bevel=0.5)
    warm = L.ember_glow('#FFF6C8', '#FFA92E', 2.2)
    for x, w, h, z in ((-3.4, 5.4, 5.6, 6.4),):
        box(w, 1, h, warm, at=(x, -6.6, z), bevel=0.4)
        for q in (-1, 1):
            box(1, 1.4, h + 1.8, br, at=(x + q * (w / 2 + 0.2), -7, z), bevel=0.3)
            box(w + 1.8, 1.4, 1, br, at=(x, -7, z + q * (h / 2 + 0.2)), bevel=0.3)
        box(0.7, 1.2, h, br, at=(x, -7.1, z), bevel=0.2)
        box(w, 1.2, 0.7, br, at=(x, -7.1, z), bevel=0.2)
    box(4.4, 1.2, 8, worked('#5A1E10', '#B5472A', '#E8855A', rough=0.4), at=(4.4, -6.7, 4), bevel=0.5)
    ball(0.6, br, at=(3.1, -7.6, 4), detail=3)
    for s in (-1, 1):
        L.group([extrude(soft([(-1.5, 0), (13.4, 0), (14.6, 1.6), (13.2, 4.0), (0, 4.6), (-2.4, 2.6)], 2), 17, white, bevel=1.4)],
                at=(0, -0.5, 19.2), rot=(0, 48, 0) if s > 0 else (0, 48, 180))
    box(3.4, 3.4, 8, worked('#4A443E', '#8C8676', '#CFC6AE', rough=0.7), at=(5, 2, 20), bevel=0.6)
    ball(1, white, at=(5, 2, 24.4), scale=(2.6, 2.6, 1.4), detail=4)


def cloud(mat, puffs):
    for x, y, z, r in puffs:
        ball(r, mat, at=(x, y, z), scale=(1.12, 0.9, 0.9), detail=4)


def lake_eye(fc, x, y, z, rx, rz):
    """A tarn at night: deep water with light round its shore, and a star in it."""
    ball(1, fc.ink, at=(x, y + 1.6, z), scale=(rx + 1.4, 4, rz + 1.4))
    ball(1, fc.white, at=(x, y + 0.4, z), scale=(rx, 4, rz))
    px = x + rx * 0.12
    shore = K.fresnel('#9CF6F0', '#1E8FD8', emit=0.55, rough=0.08, metal_=0.0, blend=0.55, mid='#38CDEE')
    ball(1, shore, at=(px, y - 1.7, z - rz * 0.05), scale=(rx * 0.86, 2.8, rz * 0.88))
    ball(1, rig.material('deep', '#0B2A5C', rough=0.08, coat=1), at=(px, y - 3.2, z + rz * 0.06), scale=(rx * 0.62, 2.2, rz * 0.64))
    ball(rx * 0.25, fc.spark, at=(px - rx * 0.3, y - 5.6, z + rz * 0.40), detail=3)
    extrude(soft(star_points(rx * 0.24, rx * 0.09, 4), 1), 0.8, fc.spark, at=(px + rx * 0.27, y - 5.6, z - rz * 0.16), bevel=0.2)
    ball(rx * 0.09, fc.spark, at=(px + rx * 0.04, y - 5.6, z - rz * 0.4), detail=2)


def rock_palm(st, at, side):
    hewn(8.2, 7.4, 8.2, st, at=at, n=20, seed=3 + side, rough=0.05, bevel=1.2)


def rock_fingers(st, at, side):
    """Three knuckles and a thumb. Apart from the palm, so that a hand can close round what it holds."""
    x, y, z = at
    for i in range(3):
        hewn(5.2, 4.2, 2.9, st, at=(x - side * 5.0, y - 4.6 + abs(i - 1) * 0.6, z + 5 - i * 5), rot=(0, 0, side * 14), n=14, seed=i + 4, bevel=0.9, rough=0.05)
    ball(1, st, at=(x - side * 1.6, y - 4.8, z + 8.4), scale=(3.1, 3.4, 4.8), rot=(0, side * -36, 0), detail=4)


def rock_upper(st, s):
    """From the shoulder down and out to the elbow: his arms swing out to the sides, never over his eyes."""
    hewn(7.4, 7.6, 11, st, at=(s * 40.4, -12.4, 35), rot=(0, s * -25, 0), n=20, seed=22 + s, rough=0.05)


def rock_fore(st, s):
    hewn(7.8, 7.8, 7.6, st, at=(s * 44, -16, 27.5), n=20, seed=33 + s, rough=0.05, bevel=1.1)
    hewn(12.4, 7.4, 7.2, st, at=(s * 34.6, -25, 24.4), rot=(0, s * 14, s * 41), n=22, seed=51 + s, rough=0.05)


def rock_pad(st, gs, s):
    """The shoulder with its moss stays level whatever the arm does."""
    hewn(9.4, 10, 8.4, st, at=(s * 36.5, -10, 44), n=22, seed=22 + s, rough=0.06)
    moss((s * 37, -11, 49), 9.4, 8, 41 + s, n=20, lift=1.4, mats=gs)


class Raised(B.Figure):
    """A figure whose parts may be built so many units off the ground: he got longer legs late."""
    up = 0

    def see(self, p, flat=False):
        return super().see((p[0], p[1], p[2] + self.up), flat)

    def raise_(self, up):
        self.up = up
        at = (B.AT[0], B.AT[1], B.AT[2] + up)
        self.root, self.flat = L.group([], at=at, rot=(0, 0, self.turn)), L.group([], at=at)


LEGS = 8


def atlas():
    start(13)
    f = Raised(13)
    f.raise_(LEGS)
    fc = Face()
    rnd = random.Random(11)
    st, skin, white, gs = slate(), pale_stone(), snow(), greens()
    st2 = worked('#3E5496', '#7690D6', '#A8C2F2', '#FFFFFF', rough=0.55, coat=0.2, wear=0.95, dirt=0.8, scale=0.8, soot='#2A2440')
    br, pale = brass(0.22, 0.5), brass(0.14, 0.3)
    bark = worked('#3A1C0C', '#7A4424', '#A8683A', rough=0.7, coat=0.1, grain='z')
    log = worked('#5C2F17', '#A5602E', '#D8924A', '#F0B878', rough=0.45, coat=0.3, grain='x', wear=0.7)
    dark = rig.material('dark', '#3A1C10', rough=0.8)
    far = worked('#46608E', '#7FA0CC', '#A8C6E6', '#F2FAFF', rough=0.7, coat=0.1, wear=0.7, dirt=0.4, scale=0.6, soot='#2C3A60')
    iris = rig.gem('iris', '#2FA0D8', glow=0.45)
    moonlight = rig.material('moon', '#D8F4FF', rough=0.3, coat=0.6, emit='#8FE2FF', emit_strength=0.75)

    with f.part('headland', (0, 20, 20)):
        # the range behind him: farther, bluer, and it moves a little less than he does
        for x, z0, h, w, sd in ((-24, 46, 28, 11, 3), (-13, 42, 48, 13, 5), (25, 44, 40, 12, 7)):
            crystal(h, w, far, at=(x, 24, z0), rot=(0, 0, sd * 17), sides=7, tip=0.86)
            crystal(h * 0.3, w * 0.42, white, at=(x, 23.4, z0 + h * 0.72), rot=(0, 0, sd * 17), sides=7, tip=0.95)
            crystal(h * 0.62, w * 0.7, far, at=(x + 7, 19, z0), rot=(0, 5, sd * 31), sides=6, tip=0.8)
    for n in ('moonB', 'moonF'):
        with f.part(n, (0, 0, 90), flat=True):
            y = 16 if n == 'moonB' else -16
            ball(5.6, moonlight, at=(0, y, 90))
            for x, z, r in ((-2.2, 1.6, 1.4), (1.8, -1.6, 1.8), (2.2, 2.6, 0.9)):
                ball(r, rig.material('sea', '#9CCDE8', rough=0.5, emit='#6FC4EC', emit_strength=0.4), at=(x, y - 4.7, 90 + z), scale=(1, 0.4, 1), detail=3)
            torus(9.4, 0.5, rig.material('ring', '#FFF3D0', metal=1, rough=0.2, emit='#FFE9B0', emit_strength=0.25), at=(0, y, 90), rot=(17, 24, 0))
    f.raise_(0)
    for s, n in ((-1, 'legL'), (1, 'legR')):
        with f.part(n, (s * 14, 0, 26)):
            hewn(10.6, 11, 9.6, st2, at=(s * 14.6, -2, 23), n=22, seed=6 + s, rough=0.06)
            hewn(8.8, 9.4, 8, st2, at=(s * 15.4, -2.6, 12.6), n=20, seed=16 + s, rough=0.06)
            hewn(12.6, 15, 7, st2, at=(s * 16, -7, 6.6), n=26, seed=60 + s, rough=0.04)
            for x in (-7.4, 0, 7.4):
                hewn(4.5, 4.8, 4.6, st2, at=(s * 16 + x, -19, 4.8), n=16, seed=int(80 + x), bevel=1.2, rough=0.04)
            moss((s * 15.8, -9.5, 11.6), 9, 5, 4 + s, n=16, lift=1.2, mats=gs)
    f.raise_(LEGS)
    with f.part('hut', (36, 6, 58)):
        L.group(L.collect(lambda: hut(white, pale, log, dark)), at=(42, 6, 61), rot=(0, 0, -14)).scale = (1.02,) * 3
        hewn(14, 11, 13, st, at=(37, 8, 49), n=26, seed=77, rough=0.06)
        moss((41, 4, 61), 13, 8, 33, n=26, lift=1.0, mats=gs)
        pine((53, 4, 58), 18, gs[1], white, bark, 8)
    with f.part('body', (0, 0, 18)):
        peak(st, white, rnd)
        # the cliff that is his face: worn smooth by weather, under two brows of snow
        ball(1, skin, at=(1.2, -19, 51), scale=(25, 13.8, 19.5))
        for s in (-1, 1):
            hewn(6.5, 8, 11, st, at=(1.2 + s * 24, -15, 46), rot=(0, s * 14, 0), n=18, seed=40 + s, rough=0.06)
        for x in (-10, 12.4):
            lake_eye(fc, x, -31.4, 53.6, 8.8, 10.6)
        for x, r in ((-9.8, -10), (12.4, 10)):
            ball(1, white, at=(x, -29.6, 67.6), scale=(9.6, 5.4, 3.4), rot=(0, r, 0), detail=4)
            ball(1, white, at=(x - r * 0.62, -30.2, 66), scale=(4.2, 4.4, 3.0), detail=4)
        ball(1, skin, at=(1.2, -33.6, 45.4), scale=(4.2, 3.6, 3.3), detail=4)
        for x in (-19.6, 21.4):
            ball(1, fc.blush, at=(x, -28.6 + 1.0 * (x > 0), 41.6), scale=(4.2, 1.6, 2.5))
        fc.smile(1.2, -32.8, 38.6, 5.4, 1.25)
        # meadow round his waist, with a few flowers and a seam of gems
        for i in range(30):
            a = math.tau * i / 30
            x, y, z = crag(a, 20 + 3 * math.sin(i * 1.9), 1.2)
            moss((x, y, z), 7, 5, 60 + i, n=9, lift=1.6, mats=gs)
        for i, (a, col) in enumerate(((-128, '#FF6A5C'), (-112, '#FFD24A'), (-60, '#FFFFFF'), (-42, '#FF8FA8'), (-150, '#FFFFFF'), (-24, '#FFD24A'))):
            x, y, z = crag(math.radians(a), 24 + 3 * (i % 2), 6.0)
            m = rig.material('fl', col, rough=0.5)
            for k in range(5):
                q = math.tau * k / 5
                ball(1.35, m, at=(x + 1.7 * math.cos(q), y - 1.6, z + 1.7 * math.sin(q)), detail=2)
            ball(1.1, pale, at=(x, y - 2.6, z), detail=2)
        gem_ = [rig.gem('g', c, glow=0.55) for c in ('#1CC8B4', '#38DCEC', '#17A0E0')]
        for i, (dx, dz, l, t) in enumerate(((0, 0, 11, -24), (3.4, 1.6, 8.5, 12), (-3.4, 0.6, 7.5, -52), (1.6, -2.4, 6.4, 42), (-1.6, -2.6, 5.4, -86))):
            crystal(l, 2.3, gem_[i % 3], at=(-29.5 + dx, -14.5, 62 + dz), rot=(24, t, 0), tip=0.45)
    with f.part('trees', (-34, -6, 40)):
        pine((-37, -6, 32), 33, gs[1], white, bark, 1)
        pine((-29.5, -15, 27), 21, gs[0], white, bark, 2)
        pine((-45, -9, 26), 21, gs[0], white, bark, 5)
        moss((-37, -8, 31), 12, 7, 90, n=24, mats=gs)
    with f.part('lids', (1, -36, 67)):
        fc.lid(-10, -31.4, 53.6, 8.8, 10.6, skin)
        fc.lid(12.4, -31.4, 53.6, 8.8, 10.6, skin)
    with f.part('grin', (1.2, -35, 42)):
        fc.grin(1.2, -34.4, 37.6, 7.0, 6.0)
    puffy = rig.material('cloud', '#E4EEFA', rough=0.9, emit='#A8C4EE', emit_strength=0.16)
    with f.part('cloudB', (17, 12, 92), flat=True):
        cloud(puffy, ((8, 12, 91, 4.4), (14, 12, 94, 6.2), (21, 12, 92.6, 5.2), (26.4, 12, 90.6, 3.2)))
    with f.part('cloudA', (-32, -30, 80), flat=True):
        cloud(puffy, ((-46, -30, 78, 4.6), (-40, -30, 81, 6.6), (-32, -30, 82.4, 7.4), (-25, -30, 80, 5.8), (-19.4, -30, 77.8, 3.8), (-35, -30, 77.4, 5), (-28, -30, 77, 4.6)))
    drop = rig.material('drop', '#58C2F4', rough=0.1, coat=1, emit='#3AA8EA', emit_strength=0.5)
    for n, xs in (('rainA', (-40, -32, -24)), ('rainB', (-36, -28, -21))):
        with f.part(n, (-32, -29, 80), flat=True):
            for i, x in enumerate(xs):
                smooth_lathe([(0.1, 5.2), (0.6, 3), (1.5, 0.6), (1.4, -0.8), (0.1, -1.7)], drop, at=(x, -29, 77 + (i % 2) * 2.6))
    with f.part('armL', (-37, -9, 42)):
        rock_upper(st2, -1)
    with f.part('handL', (-44, -16, 27.5)):
        rock_fore(st2, -1)
        rock_palm(st2, (-17.5, -34, 21), -1)
        rock_fingers(st2, (-17.5, -34, 21), -1)
    with f.part('armR', (37, -9, 42)):
        rock_upper(st2, 1)
    with f.part('handR', (44, -16, 27.5)):
        rock_fore(st2, 1)
        rock_palm(st2, (19.5, -34, 21), 1)
    with f.part('pebble', (1, -36, 20)):
        band = K.noisy(K.mat('#E07A3A', rough=0.22, coat=0.9), [(0.34, '#A8431C'), (0.46, '#E8863C'), (0.52, '#FFF0D0'), (0.58, '#E8863C'), (0.7, '#C25A24')],
                       scale=1.1, stretch=(0.5, 0.5, 2.8), detail=3, distort=0.5)
        ball(1, band, at=(1, -36, 20), scale=(15, 12, 11.4), rot=(0, -8, 0))
        # broken open on one side: a geode's own little cave
        ball(1, rig.material('rim', '#FFF0D4', rough=0.4, coat=0.5), at=(1, -42.6, 20.4), scale=(10.4, 5.6, 7.8), rot=(0, -8, 0), detail=4)
        ball(1, rig.material('in', '#0A3F66', rough=0.3), at=(1, -45.0, 20.4), scale=(8.8, 3.8, 6.4), rot=(0, -8, 0), detail=4)
        stones = [rig.gem('p', c, glow=0.6) for c in ('#17A0E0', '#38DCEC', '#1CC8B4', '#A8F6FA')]
        for n_, k, l, r_ in ((9, 1.0, 5.0, 1.7), (5, 0.45, 6.0, 1.9)):
            for i in range(n_):
                q = math.tau * (i + 0.5 * k) / n_
                crystal(l + (i % 3) * 0.7, r_, stones[(i + n_) % 4], at=(1 + 7.4 * k * math.cos(q), -46, 20.4 + 4.9 * k * math.sin(q)),
                        rot=(90 + 30 * k * math.sin(q), 0, 0) if abs(math.cos(q)) < 0.4 else (90 + 26 * k * math.sin(q), 0, 30 * k * math.cos(q)), tip=0.5)
    with f.part('gripR', (19.5, -36, 21)):
        rock_fingers(st2, (19.5, -34, 21), 1)
    for s, n in ((-1, 'padL'), (1, 'padR')):
        with f.part(n, (s * 36.5, -10, 44)):
            rock_pad(st2, gs, s)
    with f.part('outfit', (0, 0, 34)):
        # a scarf as long as a road, knitted by the people in the hut, and their flag on the summit
        wool = worked('#8E1C2A', '#E04848', '#FF8068', rough=0.85, coat=0, relief='pebble', strength=0.4, wear=0.2, dirt=0.5)
        cream = worked('#B08458', '#FFE9C4', '#FFF6E0', rough=0.85, coat=0, relief='pebble', strength=0.4, wear=0.2, dirt=0.5)

        def fold(a, q):
            # round the front only: the far side would show above it. Low enough to leave the smile free.
            low = max(0, -math.sin(a))
            return crag(a, 33 - 8.5 * low ** 1.6 + 3.3 * math.sin(q), 2.4 + 5.4 * low + 2.6 * math.cos(q))

        K.surface(70, 14, lambda u, v: (fold(math.pi * (0.99 + 1.02 * u), math.tau * v), None), wool)
        for i in range(8):
            a = math.pi * (1.06 + 0.88 * i / 7)
            tube([fold(a, k * 0.42) for k in range(-3, 4)], 1.35, cream)
        K.loft([(-25, -30, 29), (-28, -34, 20), (-29, -34, 9)], [4.4, 5.4, 6], [2.4, 2.2, 2], wool, n=16)
        for z in (23, 15):
            K.loft([(-27.6, -34.2, z + 1.6), (-28, -34.4, z - 1.6)], [5.7, 5.9], [2.4, 2.4], cream, n=4)
        for x in (-33.6, -31, -28.6, -26, -24):
            tube([(x, -34, 9), (x - 0.4, -34.4, 4)], 1.1, cream)
        x, y, z = -4.2, 0, 104
        tube([(x, y, z - 4), (x, y, z + 20)], 0.95, pale)
        ball(1.7, pale, at=(x, y, z + 20.6), detail=3)
        K.surface(12, 6, lambda u, v: ((x + 1 + 17 * u, y - 1 + 2.2 * math.sin(5 * u), z + 18.6 - 5.4 * u - (9.6 * (1 - u)) * v + 1.2 * math.sin(4.4 * u)), None), wool, wrap=False)
    f.point('tip', (17, -36, 24))
    return f


# ---------------------------------------------------------------- delver: the mole of the deep dig
def fur(obj, n, length, mat, comb=(0, 0, -0.012), seed=1, children=14, thick=0.36):
    """Real hair, short and dense: velvet from a step away. Give it a ball with its true radius, scale near 1."""
    obj.data.materials.append(mat)
    m = obj.modifiers.new('fur', 'PARTICLE_SYSTEM')
    m.particle_system.seed = seed
    s = m.particle_system.settings
    s.type, s.count, s.hair_length = 'HAIR', n, length * U
    s.child_type, s.rendered_child_count, s.child_percent = 'INTERPOLATED', children, 1
    s.material = len(obj.data.materials)
    s.root_radius, s.tip_radius, s.radius_scale = 1, 0.12, thick * U
    s.normal_factor, s.object_align_factor = 0.02, comb
    s.roughness_2, s.roughness_endpoint, s.clump_factor = 0.02, 0.02, 0.35
    return obj


def paw(skin, claw, br, at, side, lean):
    """A hand like a shovel: a broad palm with four long claws, each in a brass cap."""
    def make():
        ball(1, skin, at=(0, 0, 0), scale=(13.5, 6.4, 12))
        for i in range(4):
            a = math.radians(-39 + i * 26)
            x, z = 12.2 * math.sin(a), 9.6 * math.cos(a)
            ball(1, skin, at=(x, -1.4, z), scale=(4.7, 5, 6), rot=(0, math.degrees(a), 0), detail=4)
            K.loft([(x * 1.08, -1.6, z * 1.12), (x * 1.42, -4.0, z * 1.66), (x * 1.60, -9.4, z * 2.22)], [3.9, 3.4, 0.7], [2.8, 2.2, 0.5], claw, n=18)
            torus(3.7, 1.2, br, at=(x * 1.13, -1.9, z * 1.2), rot=(14, math.degrees(a), 0))
        for x, z, r in ((0, -2.4, 5.4), (-6.4, 3.6, 2.5), (-2.2, 5.6, 2.6), (2.4, 5.6, 2.6), (6.5, 3.6, 2.5)):
            ball(1, rig.material('pad', '#FF9E8E', rough=0.45, coat=0.4), at=(x, -5.4, z), scale=(r, 1.8, r * 0.86), detail=4)
    L.group(L.collect(make), at=at, rot=(6, lean, side * 10))


def delver():
    f = start(17)
    fc = Face()
    br, pale, st = brass(0.24, 0.7), brass(0.14, 0.3), steel()
    coat_ = worked('#4A281A', '#8E5636', '#C08656', rough=0.75, coat=0, wear=0, dirt=0.2)
    hair = worked('#5A3020', '#A86A42', '#DCA06C', rough=0.55, coat=0.15, wear=0, dirt=0.15)
    cream = worked('#B08458', '#F0D0A0', '#FFEBCC', rough=0.6, coat=0.1, wear=0, dirt=0.15)
    pink = worked('#C06A58', '#F2A48E', '#FFC8B4', '#FFE4D8', rough=0.45, coat=0.35, wear=0.3, dirt=0.5)
    claw = worked('#A88A5C', '#F4E6C4', '#FFFAEC', '#FFFFFF', rough=0.22, coat=0.8, wear=0.4, dirt=0.6)
    hide_ = hide('#8A4422', '#3E1A0C', '#C8763E')
    iris = rig.gem('iris', '#F08A18', glow=0.4)
    lit = L.ember_glow('#FFF0A8', '#FF9A1C', 1.05)

    with f.part('tails', (-24, 10, 16)):
        K.loft([(-20, 12, 18), (-34, 14, 13), (-46, 12, 17), (-52, 10, 25)], [5.4, 4.4, 3.2, 1.0], [5.4, 4.4, 3.2, 1.0], pink, n=30)
        for i in range(5):
            torus(4.5 - i * 0.34, 0.7, pink, at=(-29 - i * 4, 13.4, 14.6 - (i > 1) * 0.6 + (i > 3) * 1.4), rot=(0, 86 + i * 6, 0))
    for s, n in ((-1, 'legL'), (1, 'legR')):
        with f.part(n, (s * 15, 0, 14)):
            fur(ball(11, coat_, at=(s * 16, 0, 12)), 500, 2.6, hair, seed=s + 3)
            ball(1, pink, at=(s * 18, -8, 5), scale=(11.5, 14.5, 5.4))
            for x in (-7, 0, 7):
                ball(1, pink, at=(s * 18 + x, -19, 4.4), scale=(4, 5, 4), detail=4)
                K.loft([(s * 18 + x, -21, 4.6), (s * 18 + x * 1.1, -26, 4.4), (s * 18 + x * 1.2, -29.4, 1.6)], [2.4, 1.9, 0.4], [2.2, 1.7, 0.4], claw, n=12)
    with f.part('body', (0, 0, 14)):
        o = ball(32, coat_, at=(0, 2, 36), scale=(1.14, 0.86, 1.0))
        fur(o, 2600, 2.8, hair)
        fur(ball(22, cream, at=(1, -11, 33), scale=(1.08, 0.86, 1.08)), 1500, 2.4, cream, seed=5)
        torus(1, 0.085, hide_, at=(0, 1, 24), scale=(36.5, 30.4, 34))
        box(12, 4, 10, br, at=(1, -29.6, 23.4), rot=(6, 0, 0), bevel=2)
        set_gem(3.0, 3.0, rig.gem('am', '#FF9A1E', glow=0.7), pale, at=(1, -32, 23.4), claws=0)
        # a pouch with the map of the third tunnel
        L.group(L.collect(lambda: (box(13, 8, 12, hide_, bevel=3), extrude(soft([(-7, 6.6), (7, 6.6), (6, -2), (0, -5), (-6, -2)], 2), 2.4, hide_, at=(0, -4.6, 0.6), bevel=0.8),
                                   rivet(pale, (0, -6.4, -2.6), 1.7), cyl(2.6, 13, rig.material('map', '#FFF0CC', rough=0.6), at=(2, 0, 9), rot=(0, 16, 0), bevel=0.6),
                                   torus(2.7, 0.7, enamel('#C22A2E', '#6E0F16', '#F0665A'), at=(2.3, 0, 10), rot=(0, 16, 0)))), at=(-24, -24, 19), rot=(0, 0, -36))
    with f.part('armL', (-26, -6, 46)):
        fur(ball(9.6, coat_, at=(-30, -7, 43), scale=(1.1, 1, 1)), 420, 2.4, hair, seed=8)
        fur(ball(7.6, coat_, at=(-38, -11, 38)), 320, 2.0, hair, seed=9)
        torus(7.2, 2.3, hide_, at=(-42, -13.4, 38), rot=(0, 64, 20))
        paw(pink, claw, br, (-49, -17, 43), -1, -28)
    with f.part('head', (0, 0, 52), under=()):
        fur(ball(26, coat_, at=(0, -3, 64), scale=(1.14, 0.94, 0.9)), 2200, 2.2, hair, seed=11)
        for s in (-1, 1):
            fur(ball(8.6, cream, at=(1 + s * 9, -25, 50.5), scale=(1.15, 0.9, 0.86)), 420, 1.8, cream, seed=13 + s)
        ball(1, pink, at=(1, -29, 55), scale=(8.6, 9, 6.2))
        # the nose that knows each tunnel
        ball(1, worked('#C8304A', '#FF6E7C', '#FFA6A4', '#FFFFFF', rough=0.16, coat=1, wear=0.1, dirt=0.2), at=(1, -39, 57.4), scale=(6.6, 5.4, 5.2))
        for s in (-1, 1):
            for k in range(3):
                tube([(1 + s * 11, -32.6, 51 - k * 2.4), (1 + s * 21, -34.6, 52.6 - k * 4.4), (1 + s * 29, -31, 52 - k * 6)], 0.5, fc.ink, radii=[1.2, 0.9, 0.3])
        fc.smile(1, -33.4, 45.4, 4.6, 1.2)
        for s in (-1, 1):
            box(3.2, 1.6, 4.0, claw, at=(1 + s * 1.7, -33.2, 42.6), bevel=0.8)
        tube([(21, -21, 67), (29.5, -10, 68), (30.5, 2, 69), (0, 22, 70), (-30.5, 2, 69), (-29.5, -10, 68), (-19, -21, 67)], 2.3, hide_)
        for s in (-1, 1):
            x = 1.2 + s * 11.6
            torus(10.8, 2.7, br, at=(x, -26.4, 66), rot=(90, 0, s * 9))
            torus(10.6, 1.2, pale, at=(x, -28.8, 66), rot=(90, 0, s * 9))
            for k in range(6):
                q = math.tau * (k + 0.5) / 6
                rivet(pale, (x + 10.9 * math.cos(q), -29.2, 66 + 10.9 * math.sin(q)), 1.1)
            fc.eye(x, -26.0, 66, 9.6, 9.8, iris, look=0.12)
        box(5, 3, 3.4, br, at=(1.2, -28.2, 67), bevel=1)
    lens = L.collect(lambda: None)
    del lens
    with f.part('lids', (1, -27, 78)):
        lidskin = worked('#7A4228', '#B87850', '#DCA47A', rough=0.6, coat=0.1, wear=0.1, dirt=0.2)
        for s in (-1, 1):
            fc.lid(1.2 + s * 11.6, -25.6, 66, 8.4, 8.6, lidskin)
    with f.part('grin', (1, -33, 46)):
        fc.grin(1, -34.6, 43.6, 6.4, 6.0)
        for s in (-1, 1):
            box(3.2, 1.4, 3.4, claw, at=(1 + s * 1.7, -36.6, 45.2), bevel=0.7)
    with f.part('headcap', (0, 0, 80)):
        def cap():
            smooth_lathe([(30.5, -3), (30, -1.2), (25.4, 0.6), (24.6, 6), (21, 14), (13, 19.6), (0.5, 21.6)], br)
            torus(30, 1.7, pale, at=(0, 0, -2.4))
            torus(25, 1.5, hide_, at=(0, 0, 2.4))
            K.loft([(0, 23, 4), (0, 19, 14), (0, 8, 21.6), (0, -6, 21.2), (0, -17, 14)], [2.4, 3, 3, 3, 2.2], [1.6, 2.2, 2.4, 2.2, 1.4], pale, n=30, normal=(1, 0, 0))
            for a in range(-80, 81, 32):
                q = math.radians(a)
                rivet(pale, (24.8 * math.sin(q), -24.8 * math.cos(q), 6.2), 1.5)
            # carbide lamp: a flared dish on a bracket
            box(9, 6, 8, br, at=(0, -23.4, 10), bevel=1.6)
            lathe([(4, 0), (5.4, 2), (10.4, 7), (11.6, 9), (10.6, 9.4), (4, 4)], pale, at=(0, -25, 11.4), rot=(84, 0, 0))
            ball(1, rig.material('glass', '#7A4A1E', rough=0.1, coat=1), at=(0, -32, 11.8), scale=(8.6, 3.4, 8.6))
            cyl(2.4, 6, br, at=(0, -25, 20.4), bevel=0.8)
        L.group(L.collect(cap), at=(0, -1, 82), rot=(-7, -5, 0))
    with f.part('lamp', (-1, -34, 94)):
        L.group([ball(1, lit, at=(0, -33, 11.8), scale=(8.8, 3.6, 8.8))], at=(0, -1, 82), rot=(-7, -5, 0))
        for x, z, r in ((-3.6, 97.4, 1.7),):
            ball(r, fc.spark, at=(x, -39, z), detail=3)
    with f.part('drill', (44, -24, 40), flat=True):
        def bit():
            pts = K.helix(4, 34, 4.4, 4.5, n=60)
            k = len(pts)
            tube([(x * (1 - 0.72 * i / k), y * (1 - 0.72 * i / k), z) for i, (x, y, z) in enumerate(pts)], 1.7, st, radii=[1.1 - 0.7 * i / k for i in range(k)])
            crystal(37, 3.2, st, at=(0, 0, 3), sides=10, tip=0.8)
            lathe([(4, 0), (6.6, 1.2), (6.4, 4), (4.4, 6)], pale)
            smooth_lathe([(3, -20), (7.4, -18), (8.6, -12), (8.2, -4), (5, 1)], br)
            gear(9.4, 12, 3, pale, at=(0, 0, -14), rot=(90, 0, 0), hub=br)
            torus(8.4, 1.1, enamel('#C22A2E', '#6E0F16', '#F0665A'), at=(0, 0, -8))
            tube([(0, 0, -20), (0, 0, -27), (0, -9, -28), (0, -9, -33)], 1.7, st, smooth=False)
            ball(3.2, enamel('#C22A2E', '#6E0F16', '#F0665A'), at=(0, -9, -34), detail=4)
        L.group(L.collect(bit), at=(47, -26, 36), rot=(0, 62, 0))
    with f.part('armR', (27, -8, 46)):
        fur(ball(9.6, coat_, at=(28, -10, 42), scale=(1.1, 1, 1)), 420, 2.4, hair, seed=18)
        fur(ball(7.6, coat_, at=(33, -17, 35)), 320, 2.0, hair, seed=19)
        torus(7.2, 2.2, hide_, at=(36, -21, 34.4), rot=(0, 70, -30))
        ball(1, pink, at=(41, -27, 34), scale=(9, 7.4, 9))
        for i in range(4):
            z = 41 - i * 4.7
            ball(1, pink, at=(45.6, -34, z), scale=(5.4, 3.6, 2.9), rot=(0, 24, 20), detail=4)
            K.loft([(40.4, -36.4, z + 1), (35.6, -38.4, z - 0.4), (31.6, -37.4, z - 3)], [2.1, 1.7, 0.4], [2, 1.6, 0.4], claw, n=12)
            torus(2.3, 0.8, br, at=(40.4, -36.4, z + 1), rot=(0, 76, 14))
    red = enamel('#D2343A', '#7A1018', '#FF7A6A', 0.4)
    with f.part('outfit', (0, 0, 46)):
        # a dotted kerchief, tied by somebody with very large hands
        torus(1, 0.14, red, at=(0, 0, 45.6), rot=(5, 0, 0), scale=(27, 24.6, 25))
        K.loft([(1, -24, 45), (1, -29.6, 37), (1, -30.4, 28), (1, -29.4, 22)], [15, 10.6, 5.4, 0.6], [2, 2.2, 1.8, 0.8], red, n=20)
        for x, z in ((-6, 40.4), (1, 41.8), (8, 40.4), (-3, 34.6), (5, 34.8), (1, 28.6)):
            ball(1, rig.material('dot', '#FFF0D0', rough=0.5), at=(x, -31.6 + (z < 40) * -0.7 + abs(x - 1) * 0.16, z), scale=(1.5, 0.9, 1.5), detail=3)
    a = math.radians(62)
    f.point('tip', (47 + 40 * math.sin(a), -26, 36 + 40 * math.cos(a)), flat=True)
    return f


# ---------------------------------------------------------------- prismfox: clear glass, and all the light goes to her tails
CLEAR = ('#0A2F6E', '#125E9E', '#2394BE', '#55C6D6', '#B4F0EC')
WARM = ('#FF6F9C', '#FF8A5C', '#FFB640', '#FFE460')
COOL = ('#6CE8A0', '#3CD8E0', '#4C9CFF', '#A878FF')
FILM = ('#FF7FB4', '#FFB070', '#FFE878', '#7CEBB0', '#74D4FF', '#AE92FF')


def mix3(a, b, k):
    return tuple(a[i] + (b[i] - a[i]) * k for i in range(3)) + (1.0,)


def along(tones, u):
    k = max(0.0, min(0.9999, u)) * (len(tones) - 1)
    i = int(k)
    return mix3(rig.linear(tones[i]), rig.linear(tones[i + 1]), k - i)


def cut(obj, tint=None, film=0.2, seed=1, axis=None, deep=None):
    """Paints every facet its own value. tint = the spectrum run along `axis` (from, to in units); without it
    the piece is clear, with a film of colour on some facets."""
    rnd = random.Random(seed)
    me = obj.data
    layer = me.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER')
    white, dark = rig.linear('#FFFFFF'), rig.linear(deep or '#123A66')
    a, b = (Vector(v) * U for v in axis) if axis else (None, None)
    sun = Vector((-0.52, -0.55, 0.65)).normalized()
    for poly in me.polygons:
        # facets that look to the light are pale, the others deep: a cut stone, not a mosaic
        value = max(0, min(1, 0.5 + 0.52 * poly.normal.dot(sun) + rnd.uniform(-0.24, 0.24)))
        if tint:
            c = poly.center
            u = (c - a).dot(b - a) / (b - a).length_squared
            col = along(tint, u + rnd.uniform(-0.05, 0.05))
            col = mix3(col, white, (value - 0.62) * 0.75) if value > 0.62 else mix3(col, dark, (0.5 - value) * 1.3) if value < 0.5 else col
        else:
            col = along(CLEAR, value)
            if rnd.random() < film:
                col = mix3(col, along(FILM, rnd.random()), 0.62)
        for i in poly.loop_indices:
            layer.data[i].color = col
    # every edge of a cut stone catches the light
    line = bpy.data.objects.new('edge', me.copy())
    L.link(line)
    line.data.materials.clear()
    line.data.materials.append(rig.material('edge', '#D6F8FA' if not tint else '#FFF0DC', rough=0.2, emit='#B8F0F6' if not tint else '#FFE9C8', emit_strength=0.35))
    w = line.modifiers.new('w', 'WIREFRAME')
    w.thickness, w.offset, w.use_even_offset = 0.26 * U, 0.4, False
    line.parent = obj
    return obj


def glass(emit=0.36):
    return K.vcol(rough=0.03, metal_=0.55, coat=1.0, emit=emit, rim='#CFF8FF')


def hull(points, mat, seed=1, bevel=0.35, **kw):
    bm = bmesh.new()
    for q in points:
        bm.verts.new(Vector(q) * U)
    out = bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=[v for v in out['geom_interior'] if isinstance(v, bmesh.types.BMVert)], context='VERTS')
    return cut(L.mesh_obj('hull', bm, mat, False), seed=seed, **kw)


def facets(path, widths, thicks, mat, n=9, sides=7, seed=1, normal_=(0, -1, 0), **kw):
    """A limb of cut glass."""
    o = K.loft(path, widths, thicks, mat, n=n, sides=sides, smooth=False, normal=normal_)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return cut(o, seed=seed, **kw)


def both(points):
    return [q for x, y, z in points for q in ((x, y, z), (-x, y, z))]


def prism_eye(fc, x, y, z, rx, rz, side):
    ball(1, fc.ink, at=(x, y + 1.6, z), scale=(rx + 0.7, 4, rz + 0.8), rot=(0, side * 10, 0))
    ball(1, fc.white, at=(x, y + 0.5, z), scale=(rx, 4, rz), rot=(0, side * 10, 0))
    px = x + 0.7
    iris = K.fresnel('#FFE070', '#E8741A', emit=0.5, rough=0.08, metal_=0.1, blend=0.5, mid='#FFB22E')
    ball(1, iris, at=(px, y - 1.8, z - 0.2), scale=(rx * 0.84, 2.6, rz * 0.86))
    ball(1, rig.material('pupil', '#2A0F1E', rough=0.06, coat=1), at=(px, y - 3.4, z), scale=(rx * 0.44, 1.9, rz * 0.66))
    ball(rx * 0.27, fc.spark, at=(px - rx * 0.26, y - 5.5, z + rz * 0.36), detail=3)
    ball(rx * 0.12, fc.spark, at=(px + rx * 0.28, y - 5.2, z - rz * 0.3), detail=3)
    # a heavy lid and one long lash: calm, and a little proud
    tube([(x - side * rx * 0.62, y - 3.8, z + rz * 0.80), (x - side * rx * 0.2, y - 4.6, z + rz * 0.98), (x + side * rx * 0.45, y - 4.6, z + rz * 0.92), (x + side * rx * 1.05, y - 3.0, z + rz * 0.56), (x + side * rx * 1.75, y - 0.6, z + rz * 0.86)],
         1.15, fc.ink, radii=[0.2, 0.8, 1.25, 1.1, 0.25])


def glass_skin():
    return K.fresnel('#2A8CB4', '#B4ECF0', emit=0.24, rough=0.15, metal_=0.05, blend=0.45, mid='#5CBCD2')


def fox_head(fc, g, g2, gold, awake=True):
    hull(both([(7, -6, 20.5), (16, -2, 16), (22, -2, 6), (24, -3, -3), (17, -9, -11), (8, -14, -15), (14, 12, 6), (10, 10, -10), (9, -17, 12), (17, -13, 8), (14, -17, -4)]) + [(0, 6, 21), (0, -14, 18), (0, 17, 6)], g, seed=71, film=0.18)
    # cheek tufts
    for s in (-1, 1):
        for x, z, l, a in ((20, -1, 15, 104), (18, -6, 14, 122), (13, -10, 11, 142)):
            cut(crystal(l, 5, g2, at=(s * x, -5, z), rot=(0, s * a, 0), sides=5, tip=0.8), seed=80 + int(x + s), film=0.35)
    o = hull(both([(8.5, -14, -3), (7.4, -14, -12.5), (3.0, -30, -5.6), (2.8, -30, -9.4), (5.4, -18, 1)]) + [(0, -19, 4), (0, -33, -6), (0, -22, -14.6)], g, seed=77, film=0.15)
    del o
    ball(1, fc.ink, at=(0, -33.4, -5.4), scale=(3.7, 2.6, 2.7), detail=4)
    ball(0.8, fc.spark, at=(-1.2, -35.8, -4.2), detail=2)
    tube([(-6.0, -28.4, -6.4), (-3.4, -32.6, -10.4), (0, -34.0, -8.6), (3.4, -32.6, -10.4), (6.2, -28.2, -6.0)], 0.85, fc.ink, radii=[0.5, 1, 1, 1, 0.5])
    if awake:
        prism_eye(fc, -12.2, -17.0, 3.0, 7.5, 9.8, -1)
        prism_eye(fc, 12.2, -17.0, 3.0, 7.5, 9.8, 1)
    else:
        for s in (-1, 1):
            fc.lid(s * 12.2, -17.0, 3.0, 7.5, 9.8, glass_skin(), w=1.7)
    for s in (-1, 1):
        ball(1, fc.blush, at=(s * 17, -16.6, -8.4), scale=(2.9, 1.2, 1.7), detail=4)
    # the stone that parts the light
    torus(4.6, 1.0, gold, at=(0, -17.8, 14.4), rot=(78, 0, 0), scale=(0.86, 1.15, 1))
    o = L.jewel(3.6, 4.8, rig.gem('w', '#E8FFFF', glow=0.6), at=(0, -18.4, 14.4), rot=(-10, 0, 0))
    tube([(-15, -12.4, 14.6), (-8, -16.6, 16), (-4.4, -18.4, 15)], 0.7, gold)
    tube([(15, -12.4, 14.6), (8, -16.6, 16), (4.4, -18.4, 15)], 0.7, gold)


def fox_ear(s, g, g2):
    o = B.leaf([(s * x, q) for x, q in ((-8, 0), (10, -4), (13, 12), (9, 34), (1, 22))], [(s * 1, 6), (s * 6, 24)], g, 4.0, at=(s * 15, 2, 14), rot=(0, s * 6, 0))
    cut(o, seed=60 + s)
    o = B.leaf([(s * x, q) for x, q in ((-2.6, 4), (7, 1), (9, 12), (7.6, 26), (2.4, 17))], [(s * 3, 8), (s * 6, 19)], g2, 1.6, at=(s * 15, -2.4, 14), rot=(0, s * 6, 0))
    cut(o, tint=('#FF7FA4', '#FFB48C'), axis=((0, 0, 0), (0, 0, 26)), seed=64 + s, deep='#8A1C4A')


def prismfox():
    f = start(15)
    fc = Face()
    g, g2 = glass(), glass(0.42)
    gold, pale = brass(0.15, 0.45), brass(0.12, 0.25)
    ink = fc.ink
    with f.part('tailsL', (-8, 14, 12), flat=True):
        path = [(6, 24, 14), (-27, 22, 12), (-44, 22, 32), (-44, 20, 60), (-36, 18, 84), (-47, 16, 108)]
        facets(path, [4.5, 9, 14.5, 17, 12.5, 0.5], [4, 7, 10, 10, 7, 0.4], g2, n=11, sides=8, seed=3, tint=WARM, axis=((-36, 20, 6), (-42, 20, 104)), deep='#8A1C4A')
        facets([(-44, 14, 26), (-54, 12, 46), (-66, 14, 66)], [5, 8, 0.4], [3, 4, 0.4], g2, n=6, sides=6, seed=5, tint=WARM, axis=((-36, 20, 6), (-42, 20, 104)), deep='#8A1C4A')
    with f.part('tailsR', (10, 14, 12), flat=True):
        path = [(8, 20, 10), (28, 20, 7), (48, 19, 18), (57, 18, 38), (52, 17, 56), (45, 16, 66)]
        facets(path, [4, 8, 13, 13.5, 8, 2.6], [4, 6, 9, 9, 6, 2.6], g2, n=10, sides=8, seed=8, tint=COOL, axis=((14, 18, 6), (54, 18, 64)), deep='#1A2A8A')

        def cutter():
            lathe([(3.4, 0), (4.2, 1.4), (3.6, 5), (2.4, 8), (2.8, 9)], gold)
            torus(4.0, 0.9, pale, at=(0, 0, 1.6))
            o = crystal(11, 3.4, g2, at=(0, 0, 8), sides=6, tip=0.72)
            cut(o, seed=4)
        L.group(L.collect(cutter), at=(46, 16, 64), rot=(0, -36, 0))
    with f.part('body', (0, 4, 12)):
        for s in (-1, 1):
            facets([(s * 13, 8, 24), (s * 18, 2, 14), (s * 17, -8, 6)], [9, 14, 8], [10, 13, 8], g, n=4, sides=7, seed=20 + s)
            facets([(s * 15, -4, 4.6), (s * 17, -13, 4.4), (s * 18, -21, 3)], [5.5, 6.4, 2.6], [4, 4.4, 2], g, n=3, sides=5, seed=24 + s)
        facets([(0, 10, 6), (0, 8, 20), (0, 3, 37), (1, -1, 56)], [18, 19, 14, 8], [16, 16, 12, 8], g, n=5, sides=8, seed=30)
    for s, n in ((-1, 'legL'), (1, 'legR')):
        with f.part(n, (s * 7, -12, 32)):
            facets([(s * 7, -11, 36), (s * 7.6, -13.6, 22), (s * 7.6, -14, 10), (s * 7.8, -15.6, 4)], [6, 4.8, 3.9, 5.2], [6.5, 5, 4.2, 5.4], g, n=4, sides=6, seed=50 + s)
            facets([(s * 7.8, -13, 3.8), (s * 8, -19.6, 3.6), (s * 8, -25, 2.4)], [5.6, 6.0, 2.6], [4.2, 4.2, 2.2], g, n=3, sides=5, seed=54 + s)
            if s > 0:
                torus(4.9, 1.15, gold, at=(7.8, -13.8, 10.4))
                ball(1.7, rig.gem('b', '#FFC53F', glow=0.6), at=(7.8, -19.4, 10.4), detail=3)
    with f.part('neckruff', (1, -4, 58)):
        # long cut drops, one row over another, down over her shoulders
        for z, r, l, n_, k in ((51, 14.5, 27, 5, 0), (56, 13.2, 22, 4, 0.5), (61, 10.6, 17, 3, 0)):
            for i in range(n_):
                q = -72 + (i + k) * 144 / (n_ - 1 + 2 * k)
                a = math.radians(q)
                ll = l * (0.78 + 0.22 * math.cos(a))
                o = B.leaf([(0, 0.2 * ll), (0.27 * ll, 0.02 * ll), (0.25 * ll, -0.42 * ll), (0, -ll), (-0.25 * ll, -0.42 * ll), (-0.27 * ll, 0.02 * ll)], [(0, 0), (0, -0.5 * ll)], g2, 4.0,
                           at=(r * math.sin(a) + 1, -r * 0.95 * math.cos(a) + 1, z), rot=(-17, 0, q))
                cut(o, seed=40 + i + n_, film=0.32)
    H = dict(at=(2, -6, 67), rot=(4, 0, -3))
    for s, n in ((-1, 'headearL'), (1, 'headearR')):
        with f.part(n, (2 + s * 15, -3, 82)):
            L.group(L.collect(lambda s=s: fox_ear(s, g, g2)), **H)
    with f.part('head', (2, -2, 56)):
        L.group(L.collect(lambda: fox_head(fc, g, g2, gold)), **H)
    shut = glass_skin()
    with f.part('lids', (2, -26, 80)):
        L.group(L.collect(lambda: [fc.lid(s * 12.2, -17.0, 3.0, 7.5, 9.8, shut, w=1.6) for s in (-1, 1)]), **H)
    with f.part('grin', (2, -36, 56)):
        L.group(L.collect(lambda: fc.grin(0, -31.4, -12.6, 4.2, 4.0)), **H)
    with f.part('outfit', (0, 0, 54)):
        # a silk ribbon the colour of evening, and a bell that makes no sound
        silk = enamel('#8A2E6E', '#3E0F38', '#D86AB0', 0.25)
        before = set(bpy.context.scene.collection.objects)
        torus(1, 0.2, silk, at=(1, -1, 55), rot=(8, 0, 0), scale=(12.4, 11.6, 13))
        for s in (-1, 1):
            K.loft([(1, -15, 53), (1 + s * 9, -17, 57), (1 + s * 16, -15, 54)], [2, 6, 5], [1.4, 2.4, 1], silk, n=14, normal=(0, -1, 0))
            K.loft([(1, -15.4, 52), (1 + s * 5, -18, 43), (1 + s * 9, -19, 33)], [2, 3.6, 4.4], [1.2, 1.4, 0.8], silk, n=14)
        ball(5.2, gold, at=(1, -18.6, 50), detail=4)
        torus(5.2, 0.8, pale, at=(1, -18.6, 50))
        ball(1.2, ink, at=(1, -23, 47.6), detail=3)
        # under her chin, not over her smile
        L.group([o for o in bpy.context.scene.collection.objects if o not in before], at=(0.4, -7, -4)).scale = (0.84,) * 3
    f.point('tip', (46 - 19 * math.sin(math.radians(36)), 16, 64 + 19 * math.cos(math.radians(36))), flat=True)
    return f


CAST = {'atlas': atlas, 'delver': delver, 'prismfox': prismfox}


# ---------------------------------------------------------------- the hatching scenes' pictures
def stones():
    """Eight stones, one for each Titan, in a row of four over a row of four (see _boxesC2 and atlas.ts)."""
    def at(i):
        return (-51 + 34 * (i % 4), 0, 17 + 34 * (i // 4))
    pale = brass(0.14, 0.3)
    gem_ = lambda c, k=0.6: rig.gem('g', c, glow=k)  # noqa: E731
    rough = dict(rough=0.55, coat=0.25, wear=1.0, dirt=0.8)
    x, y, z = at(0)
    ball(1, K.noisy(K.mat('#4AA8A0', rough=0.25, coat=0.8), [(0.36, '#1F6E78'), (0.5, '#4AB0A8'), (0.56, '#E8FFF4'), (0.62, '#4AB0A8'), (0.75, '#2A8088')], scale=1.2, stretch=(0.5, 0.5, 2.6), detail=3, distort=0.5),
         at=at(0), scale=(15, 12, 12.6), rot=(0, 14, 0))
    x, y, z = at(1)
    b = worked('#1E2438', '#46506E', '#7884A4', '#C8D4EC', **rough)
    for i, (dx, dz, h) in enumerate(((-9, 0, 20), (0, 0, 27), (9, 0, 22), (-4.6, -5, 17), (4.8, -5, 19))):
        cyl(5.4, h, b, at=(x + dx, y - (6 if dz else 0), z - 13.5 + h / 2), sides=6, smooth=False, bevel=0.8)
        ball(1, gem_('#38DCEC', 0.9), at=(x + dx, y - (6 if dz else 0), z - 13.5 + h), scale=(2.4, 2.4, 0.8), detail=3)
    x, y, z = at(2)
    hewn(15, 12, 13.4, layered(worked('#B0602A', '#F0A050', '#FFC880', '#FFF0D0', **rough), ('#FFFFFF', '#D88850', '#FFF0D0', '#E09860', '#FFFFFF'), z - 14, z + 14), at=at(2), n=24, seed=3, rough=0.06)
    set_gem(4.6, 3.4, gem_('#1CC8B4'), pale, at=(x, y - 11.6, z + 1), claws=0)
    x, y, z = at(3)
    hewn(14.4, 11.5, 12.6, worked('#3A2468', '#6E50A8', '#A488D8', '#E8D8FF', **rough), at=at(3), n=24, seed=5, rough=0.06)
    for i, (dx, dz, l, t) in enumerate(((0, 2, 13, 0), (-5, 0, 10, -34), (5, 0, 10.5, 32), (-1.5, -4, 8, -70), (3, -5, 8, 80))):
        crystal(l, 3.0, gem_(('#C084FF', '#9B4DE0', '#DDB4FF')[i % 3]), at=(x + dx, y - 9, z + dz), rot=(28, t, 0), tip=0.45)
    x, y, z = at(4)
    ice = K.fresnel('#4FA8E8', '#F2FCFF', emit=0.35, rough=0.06, metal_=0.2, blend=0.5, mid='#9CD8F8')
    hewn(13.6, 11, 12.8, ice, at=at(4), n=18, seed=7, rough=0.08, bevel=0.8)
    for dx, l, t in ((-6, 11, -22), (1, 14, 4), (7, 10, 26)):
        crystal(l, 3.2, ice, at=(x + dx, y - 1, z + 7), rot=(8, t, 0), tip=0.6)
    x, y, z = at(5)
    hewn(14.6, 12, 13, worked('#1C100E', '#4A302A', '#7A5648', '#FFB070', **rough), at=at(5), n=24, seed=9, rough=0.06)
    hot = L.ember_glow('#FFF0A0', '#FF5A14', 1.6)
    for pts in ([(-10, 5), (-4, 2), (-5, -4), (1, -6), (0, -11)], [(-4, 2), (2, 6), (8, 3), (12, 5)], [(1, -6), (7, -5), (10, -9)]):
        tube([(x + a, y - 11.8 + 0.032 * (a * a + c * c), z + c) for a, c in pts], 1.25, hot, smooth=False)
    x, y, z = at(6)
    hewn(14, 11.6, 12.8, brass(0.2, 0.6), at=at(6), n=20, seed=11, rough=0.05)
    set_gem(5.4, 6.2, gem_('#E5324A'), pale, at=(x, y - 11.2, z), claws=4)
    for a in range(0, 360, 60):
        q = math.radians(a + 30)
        rivet(pale, (x + 10 * math.cos(q), y - 7.6, z + 9.2 * math.sin(q)), 1.7)
    x, y, z = at(7)
    hewn(14.4, 12, 12.8, worked('#0C1638', '#24387A', '#4C68B8', '#BCD8FF', rough=0.35, coat=0.7, wear=1.0, dirt=0.6), at=at(7), n=22, seed=13, rough=0.07)
    lit = glow('#DDF8FF', 1.6)
    extrude(soft(star_points(6.4, 2.4), 1), 2, lit, at=(x, y - 12, z), bevel=0.6)
    for dx, dz, k in ((-9, 5, 1), (8, 7, 0.8), (9, -5, 1), (-7, -7, 0.8), (-1, 10, 0.7)):
        ball(k, lit, at=(x + dx, y - 9.4, z + dz), detail=3)


def hatch_atlas(which):
    fc = Face()
    if which == 'stones':
        stones()
    elif which == 'eyes':
        # what looks out between the stones
        for x in (-11.4, 11.4):
            lake_eye(fc, x, -5, 14, 8.8, 10.6)
    else:
        far = [worked(d, m, l, e, rough=0.75, coat=0.1, wear=0.8, dirt=0.4, scale=0.5, soot='#2A2450') for d, m, l, e in
               (('#5A5C9A', '#8C90C8', '#B8B8E4', '#FFE8D8'), ('#3C4684', '#6474B4', '#94A4DC', '#FFE2C8'))]
        white = snow()
        rnd = random.Random(6)
        for row, (y, hs) in enumerate(((30, (30, 46, 36, 58, 40, 52, 34, 44)), (10, (24, 34, 20, 26, 22, 38, 28, 22)))):
            for i, h in enumerate(hs):
                x = -78 + i * 22.2 + rnd.uniform(-4, 4) + row * 5
                x = max(-76 + h * 0.34, min(76 - h * 0.34, x))
                for dx, k in ((0, 1), (h * 0.2, 0.66), (-h * 0.2, 0.55)):
                    crystal(h * k, h * 0.34 * (0.8 + 0.2 * k), far[row], at=(x + dx, y - 3 * (1 - k), 0), rot=(0, 0, rnd.uniform(0, 60)), sides=7, tip=0.97)
                if h > 25:
                    turn = rnd.uniform(0, 60)
                    crystal(h * 0.34, h * 0.135, white, at=(x, y - 1.4, h * 0.675), rot=(0, 0, turn), sides=9, tip=0.96)


def hatch_delver(which):
    br, pale = brass(0.24, 0.6), brass(0.14, 0.3)
    walnut = worked('#5C2F17', '#9C5A2A', '#D8924A', '#F0B878', rough=0.38, coat=0.5, grain='x', rings=True, wear=0.8)
    if which == 'bench':
        for i in range(3):
            box(154, 14, 9, walnut, at=(0, -14 + i * 14.6, -5 - 0.01 * i), bevel=1.4)
        box(158, 4, 14, walnut, at=(0, -23.4, -8.4), bevel=1.6)
        for x in (-70, 0, 70):
            box(13, 2, 11, br, at=(x, -26, -8.4), bevel=0.8)
            for dx in (-3.6, 3.6):
                rivet(pale, (x + dx, -27.4, -8.4), 1.5)
    elif which == 'hill':
        earth(62, 33, 24, 5, walnut)
    elif which == 'plank':
        o = extrude([(-17, -3.4), (14, -3.4), (11, -1.6), (18, -0.4), (12.6, 1), (15.4, 3.4), (-14, 3.4), (-18.6, 1.6), (-14.6, 0.2)], 3.6, walnut, bevel=0.6)
        del o
        rivet(br, (-10, -2, 0), 1.4)
    else:
        # a pit lantern with a crystal where the wick should be
        lathe([(11, 0), (12.4, 1.4), (12, 4), (9.6, 5.4)], br)
        lathe([(9.6, 26), (11.4, 27), (11, 29), (6, 33.6), (3, 35), (2, 37)], br)
        for i in range(5):
            a = math.tau * i / 5 + 0.3
            tube([(10 * math.cos(a), 10 * math.sin(a), 4), (11 * math.cos(a), 11 * math.sin(a), 15), (10 * math.cos(a), 10 * math.sin(a), 27)], 1.0, pale)
        torus(11.4, 0.8, pale, at=(0, 0, 15.4))
        ball(1, L.ember_glow('#FFF6C0', '#FFA41E', 1.1), at=(0, 3, 15.4), scale=(8.6, 6, 10.4))
        gem_ = rig.gem('a', '#FFB62E', glow=1.1)
        for dx, l, t in ((0, 17, 0), (-3, 11, -20), (3.2, 12, 22)):
            crystal(l, 3, gem_, at=(dx, -5, 5), rot=(4, t, 0), tip=0.4)
        torus(6.4, 1.1, pale, at=(0, 0, 41.4), rot=(90, 0, 0), scale=(1, 0.86, 1))


def earth(rx, h, ry, seed, walnut=None):
    """A heap of dug earth: clods, a few stones, a root, one small gem, and the boards that were in the way."""
    rnd = random.Random(seed)
    dirt_ = [worked(d, m, l, e, rough=0.95, coat=0, relief='pebble', strength=0.5, wear=0.5, dirt=0.8, soot='#1C0D07') for d, m, l, e in
             (('#3A2012', '#7A4A2A', '#A87044', '#D8A878'), ('#30180C', '#643A20', '#925C36', '#C89464'), ('#4A2C18', '#8E5C38', '#BC8656', '#E8C090'))]
    K.surface(12, 40, lambda u, v: ((rx * 0.93 * math.cos(math.tau * v) * (1 - u) ** 0.62, ry * math.sin(math.tau * v) * (1 - u) ** 0.62, h * 0.9 * u), None), dirt_[1])
    for i in range(150):
        k, a = rnd.random() ** 0.8, rnd.uniform(math.pi * 0.95, math.tau * 1.02)
        w = (1 - k) ** 0.62
        rr = rnd.uniform(3.0, 7.4) * (1 - 0.3 * k)
        hewn(rr, rr * 0.9, rr * 0.82, dirt_[i % 3], at=(rx * w * math.cos(a) * 0.95, ry * w * math.sin(a), h * 0.9 * k + 1.4), rot=(rnd.uniform(0, 90), 0, rnd.uniform(0, 90)), n=13, seed=i, bevel=0.8, rough=0.14)
    pebble_ = worked('#5C6478', '#98A2B4', '#C8D0DC', '#FFFFFF', rough=0.5, coat=0.3)
    for x, k in ((-0.5, 0.3), (0.32, 0.18), (0.62, 0.36)):
        w = (1 - k) ** 0.62
        hewn(4.4, 4, 3.6, pebble_, at=(rx * x, -ry * math.sqrt(max(0.05, w * w - x * x)) - 2.4, h * k + 2), n=14, seed=int(90 * k), bevel=1)
    crystal(9, 2.4, rig.gem('e', '#1FCB74', glow=0.6), at=(-rx * 0.2, -ry * 0.86, h * 0.36), rot=(34, -24, 0), tip=0.45)
    crystal(6.4, 1.9, rig.gem('e', '#2FB4F0', glow=0.6), at=(-rx * 0.13, -ry * 0.88, h * 0.32), rot=(34, 26, 0), tip=0.45)
    if walnut:
        for x, t, l, z in ((-0.84, -58, 44, 9), (0.86, 54, 40, 8), (-0.56, -28, 34, 14), (0.52, 26, 30, 16)):
            L.group([extrude([(-4.6, 0), (4.6, 0), (4.6, l * 0.86), (2, l * 0.8), (0.4, l), (-2.4, l * 0.84), (-4.6, l * 0.93)], 3.4, worked('#5C2F17', '#A5602E', '#D8924A', '#F0B878', rough=0.45, coat=0.3, grain='z', wear=0.8), bevel=0.7)],
                    at=(rx * x * 0.8, ry * 0.4 - abs(t) * 0.2, z - 6), rot=(0, t, 0))


def hatch_prismfox(which):
    fc = Face()
    gold = brass(0.15, 0.4)
    if which == 'shell':
        m = K.noisy(K.mat('#D8DCE8', rough=0.25, coat=0.9), [(0.36, '#8FA4C4'), (0.5, '#C2CCE0'), (0.58, '#E6D8E4'), (0.7, '#B8D8DC')], scale=1.1, detail=3, distort=1.2, bump=0.08)
        lathe(B.egg_profile(B.ER, B.EH, 34), m)
        # gold wire laid by somebody patient: three branches that meet in the middle
        for a0, a1, k0, k1 in ((-70, -4, 0.80, 0.55), (66, 6, 0.84, 0.55), (4, 0, 0.12, 0.47)):
            pts = [B.on_egg(B.ER, B.EH, a0 + (a1 - a0) * i / 7 + 6 * math.sin(i * 1.4), k0 + (k1 - k0) * i / 7, 0.4) for i in range(8)]
            tube(pts, 1.0, gold)
            for i in (1, 3, 5):
                x, y, z = pts[i]
                ball(1, gold, at=(x, y - 0.6, z), scale=(3.0, 1.1, 1.7), rot=(0, 40 * (-1) ** i, 0), detail=4)
        x, y, z = B.on_egg(B.ER, B.EH, 0, 0.51, 0.5)
        set_gem(6, 7, rig.gem('w', '#D8FFFF', glow=0.6), gold, at=(x, y, z), claws=3)
        return
    if which == 'glass':
        bm = bmesh.new()
        for k, n, off in ((0.02, 6, 0), (0.17, 8, 0.5), (0.38, 8, 0), (0.6, 8, 0.5), (0.8, 7, 0), (0.95, 5, 0.5)):
            for i in range(n):
                bm.verts.new(L.V(*B.on_egg(B.ER + 2, B.EH + 2, (i + off) * 360 / n, k)))
        bmesh.ops.convex_hull(bm, input=bm.verts)
        cut(L.mesh_obj('g', bm, glass(0.4), False), seed=5, film=0.4)
        return
    # asleep: nose on her paws, one tail for a pillow and one for a blanket
    g, g2 = glass(), glass(0.42)

    def nap():
        facets([(-26, 6, 12), (-14, 6, 20), (6, 6, 21), (24, 4, 13)], [9, 17, 17, 8], [9, 15, 15, 8], g, n=6, sides=8, seed=3, normal_=(0, 0, 1))
        facets([(26, 14, 10), (34, 8, 26), (18, 6, 43), (-8, 8, 46), (-26, 6, 38)], [5, 9, 12, 10, 0.5], [4, 7, 8, 7, 0.4], g2, n=9, sides=7, seed=6, tint=COOL, axis=((34, 0, 10), (-26, 0, 42)), deep='#1A2A8A')
        L.group(L.collect(lambda: (fox_head(fc, g, g2, gold, False), fox_ear(-1, g, g2), fox_ear(1, g, g2))), at=(9, -15, 24), rot=(12, 12, -6)).scale = (0.72,) * 3
        facets([(-32, 4, 14), (-36, -10, 10), (-22, -24, 7), (4, -30, 6), (28, -26, 9), (40, -20, 17)], [5, 9, 9, 8, 7, 0.5], [4, 7, 7, 6, 5, 0.4], g2, n=10, sides=7, seed=8, tint=WARM, axis=((-36, 0, 8), (40, 0, 14)), deep='#8A1C4A', normal_=(0, -1, 0))
    L.group(L.collect(nap), at=(0, 0, 0), rot=(0, 0, 0)).scale = (0.86,) * 3


HATCH = {'atlas': (hatch_atlas, ('stones', 'eyes', 'range')), 'delver': (hatch_delver, ('hill', 'bench', 'plank', 'lantern')),
         'prismfox': (hatch_prismfox, ('shell', 'glass', 'sleep'))}


# ---------------------------------------------------------------- lights, flakes and the rest
def radial(n, rgb, power=1.6, top=255):
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    a = np.clip(1 - np.hypot(x, y), 0, 1) ** power * top
    return Image.fromarray(np.dstack([np.full((n, n), c) for c in rgb] + [a]).astype('uint8'), 'RGBA')


def about(cx, cy, w, h):
    return [round(cx - w / 2, 2), round(cy - h / 2, 2), w, h]


def twinkle(n, spots, rgb, halo):
    """Four-pointed stars with a soft halo, by hand: spots = (x, y, size) of 0..1."""
    out = np.zeros((n, n))
    y, x = np.mgrid[0:n, 0:n] / (n - 1)
    for sx, sy, r in spots:
        dx, dy = np.abs(x - sx) / r, np.abs(y - sy) / r
        star = np.clip(1.25 - (np.sqrt(dx) + np.sqrt(dy)) ** 2, 0, 1) * 1.6
        out = np.maximum(out, np.maximum(np.clip(star, 0, 1), np.clip(1 - np.hypot(dx, dy), 0, 1) ** 2 * 0.42))
    k = np.clip(out * 1.4 - 0.4, 0, 1)[..., None]
    col = np.array(halo) * (1 - k) + np.array(rgb) * k
    return Image.fromarray(np.dstack([col, out * 255]).astype('uint8'), 'RGBA')


def snowfall(spots, wide=60, high=41.25, k=8):
    """Plump soft flakes, drawn large and few: a crystal of six round petals, or a plain ball of snow. x, y, r in units."""
    from PIL import ImageDraw
    img = Image.new('L', (round(wide * k), round(high * k)))
    d = ImageDraw.Draw(img)
    dot = lambda x, y, r: d.ellipse([(x - r) * k, (y - r) * k, (x + r) * k, (y + r) * k], fill=255)  # noqa: E731
    for i, (x, y, r, plain) in enumerate(spots):
        if plain:
            dot(x, y, r * 0.62)
            continue
        dot(x, y, r * 0.36)
        for j in range(6):
            a = 0.3 * i + j * math.pi / 3
            for q in range(9):
                dot(x + r * q / 12 * math.cos(a), y + r * q / 12 * math.sin(a), r * 0.13)
            dot(x + r * 0.74 * math.cos(a), y + r * 0.74 * math.sin(a), r * 0.26)
    a = np.asarray(img.resize((round(wide * 4), round(high * 4)), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.7)), float)
    # a breath of blue round each, so that white stays white on snow and on pale wood
    halo = np.asarray(Image.fromarray(a.astype('uint8')).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(2.2)), float) * 0.8
    out = np.maximum(a, halo)
    m = (a / 255)[..., None]
    col = np.array((104, 150, 216)) * (1 - m) + np.array((255, 255, 255)) * m
    return Image.fromarray(np.dstack([col, out]).astype('uint8'), 'RGBA')


def fox_glow(who, fig):
    """Her light comes in three: one for herself and one for each tail, which goes where the tail goes."""
    px = 1.6
    for name, starts in (('aura', ('body', 'head', 'neck', 'leg')), ('glowL', ('tailsL',)), ('glowR', ('tailsR',))):
        names = [n for n in fig.parts if n.startswith(starts)]
        B.show(fig, set(names))
        img, left, top = B.shoot([o for n in names for o in fig.parts[n]['objs']], px, 1, pad=26)
        a = img.getchannel('A').filter(ImageFilter.MaxFilter(9))
        halo = Image.fromarray(np.maximum(np.asarray(a.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(9)), float) * 0.62,
                                          np.asarray(a.filter(ImageFilter.GaussianBlur(5)), float) * 0.72).astype('uint8'))
        out = Image.new('RGBA', img.size, (255, 206, 84, 0))
        out.putalpha(halo)
        cut_, box_ = B.trim(out, left, top, px, 1)
        B.save(cut_, f'buddy/{who}_{name}', 60)
        B.note(f'{who}_{name}', box_, fig.parts[names[0]]['joint'] if name != 'aura' else (0, 0))


def effects():
    # atlas: the light of the hut's window, starlight round the peak, and snow for the trick
    B.painted('atlas_glow', radial(110, (255, 186, 70), 1.9, 190), about(35.8, -75.9, 27, 27), (35.8, -75.9), 60)
    B.painted('atlas_starsA', twinkle(300, ((0.10, 0.52, 0.055), (0.27, 0.13, 0.04), (0.86, 0.30, 0.03)), (255, 255, 255), (127, 230, 255)), about(-2, -84, 112, 96), (-2, -84), 60)
    B.painted('atlas_starsB', twinkle(300, ((0.90, 0.16, 0.05), (0.62, 0.05, 0.035), (0.04, 0.27, 0.032)), (255, 255, 255), (160, 220, 255)), about(-2, -84, 112, 96), (-2, -84), 60)
    for n, spots in (('flakesA', ((7, 13, 6, 0), (20, 7, 4.6, 1), (31, 15, 6.6, 0), (45, 7, 5.4, 0), (54, 17, 4.6, 1), (17, 27, 5, 0), (42, 28, 4.4, 1))),
                     ('flakesB', ((5, 25, 4.6, 1), (8, 9, 6.2, 0), (8, 36, 5.2, 0), (22, 5, 4.2, 1), (38, 6, 4.8, 0), (50, 14, 6.4, 0), (55, 26, 4.2, 1), (53, 36, 5.2, 0)))):
        B.painted(f'atlas_{n}', snowfall(spots), about(-6, -120, 60, 41.25), (-6, -120), 70)
    # the powder that flies off his summit when he stamps
    f = start(0)
    rnd = random.Random(5)
    powder = rig.material('powder', '#F2F8FF', rough=0.9, emit='#A8CCF6', emit_strength=0.22)
    for i in range(13):
        a = math.pi * i / 12
        r = 21 + 5 * (i % 2)
        ball(1, powder, at=(1.25 * r * math.cos(a), 0, 0.8 * r * math.sin(a)), scale=(rnd.uniform(6, 8.6),) * 3, detail=4)
        ball(rnd.uniform(1.6, 2.6), powder, at=(1.25 * (r + 13) * math.cos(a + 0.1), 0, 0.8 * (r + 13) * math.sin(a + 0.1)), detail=3)
        ball(rnd.uniform(5, 7), powder, at=(1.1 * 12 * math.cos(a), 1, 9 * math.sin(a)), detail=4)
    objs = [o for o in bpy.context.scene.collection.objects if o.type in ('MESH', 'CURVE')]
    img, left, top = B.shoot(objs, 3, 16)
    cut_, _ = B.trim(B.keyline(img, 1.0, 0.5), left, top, 3)
    w, h = cut_.width / 3, cut_.height / 3
    B.painted('atlas_puff', cut_, [round(-6 - w / 2, 2), round(-101 - h, 2), round(w, 2), round(h, 2)], (-6, -104), 76)
    del f
    # delver: his lamp's light, and the hill he goes home through
    B.painted('delver_halo', radial(150, (255, 196, 84), 1.5, 150), about(8, -92, 74, 74), (8, -92), 55)
    f = start(0)
    earth(47, 29, 22, 11)
    L.group([o for o in bpy.context.scene.collection.objects if o.type in ('MESH', 'CURVE') and o.parent is None], at=B.AT)
    objs = [o for o in bpy.context.scene.collection.objects if o.type in ('MESH', 'CURVE')]
    del f
    img, left, top = B.shoot(objs, 3.4, 16)
    cut_, box_ = B.trim(B.keyline(img, 1.4), left, top, 3.4)
    B.painted('delver_mound', cut_, box_, (0, 0))
    # prismfox: a rainbow, and a spot of sun to catch
    n = 460
    y, x = np.mgrid[0:n // 2, 0:n] / (n - 1) * 2 - np.array([[[1]], [[1]]])
    rr, aa = np.hypot(x, y), np.arctan2(-y, x) / math.pi
    bands = np.array([rig_rgb(c) for c in ('#7A5CFF', '#3C9CFF', '#30D8D8', '#5CE07C', '#FFE24A', '#FF9A3C', '#FF5A7C')], float)
    u = np.clip((rr - 0.70) / 0.28, 0, 1) * 6
    i0 = np.clip(np.floor(u).astype(int), 0, 5)
    k = np.clip((u - i0 - 0.3) / 0.4, 0, 1)[..., None]
    col = bands[i0] * (1 - k) + bands[i0 + 1] * k
    shine = np.exp(-((rr - 0.9) / 0.035) ** 2)[..., None] * 0.35
    col = col * (1 - shine) + 255 * shine
    edge = np.clip((rr - 0.69) / 0.03, 0, 1) * np.clip((0.99 - rr) / 0.03, 0, 1) * np.clip(np.minimum(aa, 1 - aa) / 0.09, 0, 1)
    B.painted('prismfox_rainbow', Image.fromarray(np.dstack([col, edge * 225]).astype('uint8'), 'RGBA'), [-80, -106, 160, 80], (0, -26), 74)
    spot = radial(120, (255, 224, 120), 1.1, 215)
    spot.alpha_composite(twinkle(120, ((0.5, 0.5, 0.3),), (255, 255, 255), (255, 214, 96)))
    B.painted('prismfox_sunspot', spot, about(30, -8, 26, 20), (30, -8), 60)


def rig_rgb(c):
    return [int(c[i:i + 2], 16) for i in (1, 3, 5)]

if __name__ == '__main__':
    B.EXTRA |= {'moonF', 'moonB', 'cloudA', 'cloudB', 'rainA', 'rainB'} if sys.argv[1] in ('still', 'black') else {'rainA', 'rainB'}
    from buddies_run import run
    gold_light = B.aura
    B.aura = lambda who, fig: (fox_glow if who == 'prismfox' else gold_light)(who, fig)
    run('buddies4b', '_boxesC2', CAST, HATCH, effects)
