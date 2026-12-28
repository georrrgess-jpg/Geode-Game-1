"""The fourth batch of Treasure Vault skins, two fists: src/assets/skins/*.webp and src/vault/skinMeta4.ts.

Same frame, light, finish and file layout as art/skins.py, whose exporter is reused as it stands.
Parts the game moves are separate renders; src/vault/skinArt.ts animates them.

    python art/skins4.py [skin[:part] ...] [--samples N] [--export-only] [--sheet PATH]
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
from mathutils import Euler, Vector, noise  # noqa: E402
from PIL import Image  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import skins as base  # noqa: E402
from skins import P, head, socket  # noqa: E402
from skins_lib import *  # noqa: E402,F401,F403

SCRATCH, RAW, OUT = base.SCRATCH, base.RAW, base.OUT
META_TS = os.path.join(rig.ROOT, 'src', 'vault', 'skinMeta4.ts')
PI, TAU = math.pi, math.tau


def round_tube(points, r, material, radii=None):
    """A tube with rounded ends: a sausage, not a pipe."""
    k = radii or [1.0] * len(points)
    tube(points, r, material, radii=k)
    ball(r * k[0], material, at=points[0], detail=4)
    ball(r * k[-1], material, at=points[-1], detail=4)


# ====================================================================== LEGENDARY: rocketfist
TILT_R = (9, 0, 15)


def _paintwork():
    """Fired enamel over metal: deep green, a darker green for the seams, brass, copper and oiled leather."""
    green = mat('#0A9450', metal=0.4, rough=0.16, coat=1.0, emit='#06904A', strength=0.16)
    deep = mat('#043A28', metal=0.5, rough=0.2, coat=1.0)
    brass = metal('#FFC24A', 0.2, coat=0.4)
    copper = metal('#E0713A', 0.22, coat=0.4)
    hide = L.worked('#3A1A0C', '#7A3E1C', '#B0683A', edge='#D89A5E', rough=0.55, coat=0.15, relief='pebble', strength=0.3, scale=1.2)
    return green, deep, brass, copper, hide


HULL = [(-23, 14.2), (-13, 18.0), (0, 20.4), (12, 20.2), (24, 17.4), (33, 13.6), (40, 11.0)]


def heated(profile, at=(0, 0, 0), lo=38.0, hi=54.0):
    """A copper bell that has been hot: straw, rose, violet and blue towards the mouth."""
    tint = [lin(c) for c in ('#E8803C', '#F2A046', '#E8604E', '#A04CB8', '#3C70E0', '#58C8E8')]
    line = spline([(r, 0, x) for r, x in profile], 60)

    def fn(u, v):
        q, a = line[min(59, int(round(u * 59)))], v * TAU
        k = max(0.0, min(0.999, (q.z - lo) / (hi - lo))) * 5
        i = int(k)
        c = tuple(tint[i][j] + (tint[i + 1][j] - tint[i][j]) * (k - i) for j in range(4))
        return (at[0] + q.z, at[1] + q.x * math.cos(a), at[2] + q.x * math.sin(a)), c

    return surface(60, 72, fn, vcol(rough=0.2, metal_=1.0, coat=0.5, emit=0.1), caps=False)


def rocketfist_head():
    green, deep, brass, copper, hide = _paintwork()
    n = 190
    line = spline([(x, 0, r) for x, r in HULL], n)

    def radius(x):
        return min(line, key=lambda q: abs(q.x - x)).z

    G, D = lin('#0A9C54'), lin('#045034')
    skin = vcol(rough=0.15, metal_=0.4, coat=1.0, emit=0.15)
    with head(rot=TILT_R):
        def hull(u, v):
            q = line[min(n - 1, int(round(u * (n - 1))))]
            x, r, a = q.x, q.z, v * TAU
            # a darker flute between the ribs of the tail
            c = D if 18.6 < x < 30 and (v * 12) % 1 < 0.5 or -11.6 < x < -10.4 else G
            return (x, r * math.cos(a), r * math.sin(a)), c

        surface(n, 144, hull, skin)
        # brass straps with rivets hold the shell together
        for x, w in ((-18.6, 4.2), (15.8, 3.2), (32.2, 3.4)):
            prof = [(radius(x - w / 2) - 0.6, x - w / 2), (radius(x - w / 2) + 1.0, x - w / 2 + 0.4),
                    (radius(x + w / 2) + 1.0, x + w / 2 - 0.4), (radius(x + w / 2) - 0.6, x + w / 2)]
            lathe(prof, brass, rot=(0, 90, 0))
            for d in range(-80, 81, 20):
                a, r = math.radians(d), radius(x) + 1.2
                ball(1.05, brass, at=(x, -r * math.cos(a), r * math.sin(a)), detail=3)
        # fins, swept back: enamel in a frame of brass
        fin = [(q.x, q.z) for q in spline([(11, 0, 15), (22, 0, 31), (35, 0, 40), (49, 0, 42)], 14) + spline([(48.4, 0, 39), (46, 0, 26), (39, 0, 9)], 8)]
        for s in (1, -1):
            k = 1.0 if s > 0 else 0.9
            out = [(x, z_ * s * k) for x, z_ in fin][::s]
            mx, mz = 30.0, 24.0 * s * k
            plate(out, 5.0, brass, bevel=1.4)
            plate([(mx + (x - mx) * 0.8, mz + (h - mz) * 0.82) for x, h in out], 6.6, green, bevel=1.0)
            for x, h in ((29, 20), (35, 27), (41, 34)):
                tube([(x - 5, -3.5, h * s * k + 2.5 * s), (x + 4.5, -3.5, h * s * k - 2.5 * s)], 0.7, brass)
        # the main bell and the strapped-on booster
        heated([(6.8, 38), (8.4, 41), (7.2, 43.5), (9.4, 47), (12.2, 53.5), (11, 54), (7, 47)])
        torus(12.0, 1.0, copper, at=(53.4, 0, 0), rot=(0, 90, 0))
        torus(8.2, 1.2, brass, at=(41.2, 0, 0), rot=(0, 90, 0))
        by, bz = -17.2, -10.5
        lathe([(0.4, 1), (3.4, 4), (5.6, 10), (6.1, 14)], brass, at=(0, by, bz), rot=(0, 90, 0))
        lathe([(6.1, 14), (6.3, 20), (6.2, 36), (5.4, 38.5)], copper, at=(0, by, bz), rot=(0, 90, 0))
        heated([(4.2, 38), (4.6, 40), (6.8, 46), (6.0, 46.4), (4, 41)], at=(0, by, bz), lo=37, hi=46.4)
        for x in (15.5, 25, 34.5):
            torus(6.3, 1.0, brass, at=(x, by, bz), rot=(0, 90, 0))
        # the porthole
        el = math.radians(17)
        nrm = Vector((0, -math.cos(el), math.sin(el)))
        c = nrm * 19.7 + Vector((-0.5, 0, 0))
        torus(8.7, 2.5, brass, at=tuple(c), rot=(90 - 17, 0, 0))
        torus(6.9, 0.8, copper, at=tuple(c + nrm * 1.6), rot=(90 - 17, 0, 0))
        ball(7.6, fresnel('#FF7A10', '#8A1E04', emit=1.0, metal_=0.0, mid='#F0560A'), at=tuple(c), scale=(1, 0.5, 1), rot=(-17, 0, 0), detail=5)
        ball(1.7, glow('#FFF4D8', 1.8), at=tuple(c + nrm * 3.6 + Vector((-3.0, 0, 3.0))), scale=(1.25, 0.4, 0.9), detail=3)
        for i in range(8):
            a = TAU * (i + 0.5) / 8
            e2 = Vector((0, math.sin(el), math.cos(el)))
            ball(1.0, copper, at=tuple(c + nrm * 2.2 + Vector((math.cos(a) * 8.9, 0, 0)) + e2 * math.sin(a) * 8.9), detail=2)
        # the collar and the leather bellows the fist rides on
        torus(13.9, 2.5, brass, at=(-23.4, 0, 0), rot=(0, 90, 0))
        for i in range(5):
            torus(9.8, 2.5, hide, at=(-26.4 - 3.4 * i, 0, 0), rot=(0, 90, 0))
        cyl(9, 22, hide, at=(-31, 0, 0), rot=(0, 90, 0))
        socket(brass, copper, r=8.6, top=-15, bottom=-28, at_x=0)


def rocketfist_fist():
    """The glove at the nose: four rolled fingers of enamel, the thumb over them, brass on every knuckle."""
    green, deep, brass, copper, hide = _paintwork()
    with head(rot=TILT_R):
        for zz, r in ((15.0, 5.3), (5.2, 5.5), (-4.8, 5.3), (-14.2, 4.8)):
            path = [(-32, 9, zz), (-51.5, 9.5, zz), (-58.4, -0.5, zz), (-53.5, -11.0, zz * 0.98), (-36, -12.6, zz * 0.94)]
            round_tube(path, r, green, radii=[1, 1.03, 1.06, 1.02, 0.95])
            # the knuckle: a brass shield bound over the finger where it strikes
            band = spline(path, 41)
            tube([tuple(q) for q in band[15:30]], r * 1.17, brass, radii=[0.86, 1.02] + [1.05] * 11 + [1.02, 0.86])
            ball(1.5, copper, at=tuple(band[27] + Vector((-1.5, -r * 1.12, 0))), detail=3)
        ball(1, deep, at=(-34, 0.5, 0), scale=(14.5, 15.0, 19.0), detail=5)
        box(20, 26, 35, green, at=(-34, 0.5, 0), bevel=9)
        box(22, 18, 37, deep, at=(-42.5, -0.5, 0.4), bevel=6)  # no daylight inside the fist
        thumb = [(-25, -9, 14), (-32, -16, 15), (-42.5, -20.5, 8.5), (-47.5, -20.8, -1.5)]
        round_tube(thumb, 6.0, green, radii=[1.25, 1.18, 1.04, 0.95])
        q = spline(thumb, 31)
        tube([tuple(p) for p in q[18:23]], 7.0, brass, radii=[0.95, 1, 1, 1, 0.95])
        torus(13.0, 4.5, green, at=(-22.8, 0, 0), rot=(0, 90, 0))
        torus(13.4, 1.5, brass, at=(-27.4, 0, 0), rot=(0, 90, 0), scale=(1.12, 1.12, 1))
        torus(16.6, 1.5, brass, at=(-20.8, 0, 0), rot=(0, 90, 0))
        for d in range(-70, 80, 28):
            a = math.radians(d)
            ball(1.3, brass, at=(-24.2, -17.2 * math.cos(a), 17.2 * math.sin(a)), detail=3)


def rocketfist_haft():
    """A grip of stitched leather between brass bands, three lamps for the countdown let into its front."""
    green, deep, brass, copper, hide = _paintwork()
    thread = mat('#F2D6A0', rough=0.6)
    cyl(7.4, 62, hide, at=(0, 0, z(-22)), bevel=0.5)
    L.binding(z(6), z(-50), 7.5, 7.5, 7.0, hide, lap=1.1)
    for y, r in ((-49.5, 9.2), (4.5, 9.6)):
        cyl(r, 6, brass, at=(0, 0, z(y)), bevel=1.2)
        for dy in (-3, 3):
            torus(r, 1.0, brass, at=(0, 0, z(y + dy * 0.85)))
        for d in range(-75, 80, 30):
            a = math.radians(d)
            ball(1.15, copper, at=(r * math.sin(a), -r * math.cos(a), z(y)), detail=3)
    # a brass strip down the front carries the lamps; the game lights them
    box(8.6, 5, 40, brass, at=(0, -6.6, z(-22)), bevel=1.6)
    box(6.0, 5.6, 37, deep, at=(0, -6.8, z(-22)), bevel=1.0)
    for y in (-33.2, -22, -10.8):
        ball(3.0, mat('#5A1808', rough=0.08, coat=1.0, emit='#7A2408', strength=0.35), at=(0, -9.8, z(y)), scale=(1, 0.7, 1), detail=4)
        torus(3.4, 1.0, brass, at=(0, -9.8, z(y)), rot=(90, 0, 0))
    for sx in (-1, 1):
        for i in range(11):
            y = -40 + i * 3.7
            tube([(sx * 5.3, -7.0, z(y)), (sx * 6.7, -5.4, z(y + 1.5))], 0.5, thread)
    # a copper fuel line, looped up the side
    tube(spline([(7, -5, z(8)), (11.4, -5, z(0)), (10.4, -6, z(-14)), (11.6, -5, z(-28)), (8, -4, z(-46))], 40), 1.7, copper)
    for y in (-3, -26):
        torus(2.2, 0.9, brass, at=(11.0, -5.2, z(y)))
    # the pommel: enamel in brass, with a ruby at its heart
    lathe([(8.6, z(7)), (11.6, z(9)), (11.8, z(16)), (10.6, z(18.6))], green)
    for y, r in ((8.2, 11.2), (17.4, 11.2)):
        torus(r, 1.4, brass, at=(0, 0, z(y)))
    lathe([(11, z(17.6)), (10.0, z(20.0)), (7.0, z(22.6)), (3, z(24.0)), (0.2, z(24.2))], brass)
    ball(3.4, fresnel('#8E0418', '#FFB0A0', emit=0.8, mid='#F02A2A'), at=(0, -11.2, z(12.8)), scale=(1, 0.6, 1), detail=4)
    torus(4.0, 1.1, brass, at=(0, -11.6, z(12.8)), rot=(90, 0, 0))


# ====================================================================== LEGENDARY: titanfist
TILT_T = (9, 0, 17)
# one stone for each Titan, in the order of the places they guard (src/titan/data.ts)
TITAN_COLORS = ['#1EE8A0', '#2E74FF', '#FF9A1E', '#B040FF', '#5CE4FF', '#FF3418', '#FF4CB0', '#A4FF2E']


def cracked(tones_, scale=2.1, heat=5.0, lo=0.4, hi=0.56, width=0.045, rough=0.62):
    """Stone whose cracks glow: thin seams of light along a warped cell pattern, only here and there."""
    m = mat('#8884A0', rough=rough, coat=0.16)
    nodes, links, p = L._nodes(m)

    def math_(op, a, b, clamp=True):
        k = nodes.new('ShaderNodeMath')
        k.operation, k.use_clamp = op, clamp
        for sock, v in zip(k.inputs, (a, b)):
            if isinstance(v, (int, float)):
                sock.default_value = v
            else:
                links.new(v, sock)
        return k.outputs[0]

    def noise_(s, detail=4.0):
        t = nodes.new('ShaderNodeTexNoise')
        t.inputs['Scale'].default_value, t.inputs['Detail'].default_value = s, detail
        links.new(at, t.inputs['Vector'])
        return t

    at = nodes.new('ShaderNodeTexCoord').outputs['Object']
    body = noise_(2.6, 8.0)
    ramp_ = nodes.new('ShaderNodeValToRGB')
    el = ramp_.color_ramp.elements
    el[0].position, el[0].color = tones_[0][0], lin(tones_[0][1])
    el[1].position, el[1].color = tones_[-1][0], lin(tones_[-1][1])
    for pos, col in tones_[1:-1]:
        el.new(pos).color = lin(col)
    links.new(body.outputs['Fac'], ramp_.inputs['Fac'])
    # warp the cells so no crack runs straight
    warp = nodes.new('ShaderNodeVectorMath')
    warp.operation = 'MULTIPLY_ADD'
    links.new(noise_(3.4).outputs['Color'], warp.inputs[0])
    warp.inputs[1].default_value = (0.26,) * 3
    links.new(at, warp.inputs[2])
    cells = nodes.new('ShaderNodeTexVoronoi')
    cells.feature = 'DISTANCE_TO_EDGE'
    cells.inputs['Scale'].default_value = scale
    links.new(warp.outputs[0], cells.inputs['Vector'])
    dist = cells.outputs['Distance']
    seam = math_('SUBTRACT', 1.0, math_('DIVIDE', dist, width))
    where = math_('DIVIDE', math_('SUBTRACT', noise_(1.1, 1.0).outputs['Fac'], lo), hi - lo)
    light = math_('MULTIPLY', seam, where)
    blend = nodes.new('ShaderNodeMix')
    blend.data_type = 'RGBA'
    links.new(light, blend.inputs['Factor'])
    links.new(ramp_.outputs['Color'], blend.inputs['A'])
    blend.inputs['B'].default_value = lin('#FFB41E')
    links.new(blend.outputs['Result'], p.inputs['Base Color'])
    p.inputs['Emission Color'].default_value = lin('#FFA414')
    links.new(math_('MULTIPLY', light, heat, clamp=False), p.inputs['Emission Strength'])
    # grooves along the seams, grit everywhere else
    groove = math_('DIVIDE', dist, width * 1.9)
    b = nodes.new('ShaderNodeBump')
    b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = 0.8, 0.07
    links.new(math_('ADD', groove, math_('MULTIPLY', body.outputs['Fac'], 0.55), clamp=False), b.inputs['Height'])
    links.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def _titan():
    stone = cracked([(0.3, '#5E5890'), (0.47, '#9A92C4'), (0.62, '#CEC8E6'), (0.75, '#F2ECFA')], lo=0.46, hi=0.6)
    dark = cracked([(0.3, '#332E5C'), (0.5, '#5C5488'), (0.7, '#8E86B4')], scale=2.6)
    pale = cracked([(0.3, '#7A74A8'), (0.46, '#B4ACD8'), (0.6, '#E2DCF4'), (0.75, '#FFFFFF')], scale=1.5, lo=0.5, hi=0.62)
    goldm = gold(0.17, '#FFC02A')
    return stone, dark, pale, goldm


def hewn(path, half, thick, material, normal=(0, 0, 1), power=0.6, seed=0):
    """A finger of rock: square in section, never quite even."""
    def bumps(u, a, s=seed):
        k = 1 + 0.07 * noise.noise(Vector((u * 5 + s * 3.7, math.cos(a) * 1.4, math.sin(a) * 1.4))) + 0.03 * noise.noise(
            Vector((u * 14 + s, math.cos(a) * 4, math.sin(a) * 4)))
        return k, k

    return loft(path, half, thick, material, n=70, sides=48, power=power, normal=normal, cross=bumps)


KNUCKLES = [(-59.6, -12.4, zz) for zz in (20.2, 6.8, -6.6, -19.2)]
CUFF_X, CUFF_R = 20.5, 24.4
CUFF = [(CUFF_X, -CUFF_R * math.cos(math.radians(a)), CUFF_R * math.sin(math.radians(a))) for a in (48, 8, -32)]
THUMB = (-23.5, -35.4, 9.6)


def titanfist_head():
    stone, dark, pale, goldm = _titan()
    jewels = [gem(c, 0.42) for c in TITAN_COLORS]
    with head(rot=TILT_T):
        # the hand
        rock(25, 20, 27.5, dark, at=(-9, 1, 0), amp=0.07, freq=1.4, seed=3, detail=5)
        box(36, 33, 48, dark, at=(-8, 2, 0), bevel=9)
        box(34, 26, 49, dark, at=(-37, 0, 0.5), bevel=6)  # no daylight inside the fist
        for i, (zz, h) in enumerate(((20.2, 7.0), (6.8, 7.1), (-6.6, 6.9), (-19.4, 6.4))):
            hewn([(-22, 14, zz), (-43, 14.5, zz), (-54, 1, zz), (-46.5, -15, zz * 0.99), (-22, -18.5, zz * 0.97)],
                 [7.4, 7.8, 8.2, 7.8, 6.6], [h, h * 1.02, h * 1.04, h, h * 0.9], stone, seed=i)
        hewn([(6, -13, 17), (-6, -22, 19.5), (-21, -27.5, 13), (-32, -29, 2.5), (-36, -28, -6)], [7.6, 8.0, 7.8, 7.6, 6.2],
             [7.0, 7.4, 7.4, 7.0, 5.8], pale, normal=(0, -1, 0), seed=9)
        # the wrist: a gold band, and rock that was once part of something larger
        bar(15, 20.5, 14, dark, sides=64)
        bar(CUFF_X, 22.6, 11.5, goldm, sides=96, bevel=2.6)
        for x in (CUFF_X - 5.4, CUFF_X + 5.4):
            torus(22.6, 1.9, goldm, at=(x, 0, 0), rot=(0, 90, 0))
        rock(17, 19, 20, dark, at=(33, 0, 0), amp=0.2, freq=2.0, seed=6, detail=5)
        amber = fresnel('#C85A00', '#FFF0A0', emit=0.9, mid='#FFA81E')
        for ln, r, at_, rot_ in ((17, 4.0, (39, -6, 5), (0, 72, 8)), (13, 3.2, (38, -9, -6), (0, 104, -6)), (14, 3.4, (36, -2, 13), (0, 44, 0)),
                                 (10, 2.6, (37, -11, 1), (24, 84, 0)), (11, 2.8, (36, -4, -14), (0, 132, 0))):
            L.crystal(ln, r, amber, at=at_, rot=rot_)
        # eight stones, one won from each Titan
        for i, q in enumerate(KNUCKLES):
            L.set_gem(4.4, 4.4, jewels[i], goldm, at=q, rot=(0, 0, -44), claws=4)
        for i, (q, a) in enumerate(zip(CUFF, (48, 8, -32))):
            L.set_gem(4.4, 4.4, jewels[4 + i], goldm, at=q, rot=(-a, 0, 0), claws=4)
        L.set_gem(5.4, 5.4, jewels[7], goldm, at=THUMB, rot=(-22, 0, -14), claws=6)


RUNES = [
    [[(-3, 3.4), (0, 0.2), (3, 3.4)], [(0, 0.2), (0, -3.6)]],
    [[(-2.6, -3.4), (-2.6, 3.4), (2.6, 0), (-2.6, 0)]],
    [[(0, 3.8), (3, 0), (0, -3.8), (-3, 0), (0, 3.8)]],
    [[(-2.8, 3.2), (2.8, 3.2), (-2.8, -3.2), (2.8, -3.2)]],
    [[(-2.6, 3.4), (-2.6, -3.4)], [(-2.6, 0.4), (2.6, 3.4)], [(-2.6, 0.4), (2.6, -3.4)]],
]


def titanfist_haft():
    """A cairn of rune stones, each a little out of true, light in the joints."""
    stone, dark, pale, goldm = _titan()
    ember = glow('#FFB01E', 2.6)
    cyl(7.0, 70, ember, at=(0, 0, z(-18)))
    R = seeded(5)
    y, h = -50.0, 12.2
    for i, strokes in enumerate(RUNES):
        w = 19.6 + R.uniform(-1.2, 1.2)
        yaw = (-9, 7, -5, 9, -7)[i]
        cz = z(y + h / 2)
        box(w, 17.5, h - 1.6, stone if i % 2 else dark, at=(0, 0, cz), rot=(0, R.uniform(-1.6, 1.6), yaw), bevel=2.9)
        for s in strokes:
            for a, b in zip(s, s[1:]):
                turn = math.radians(yaw)
                pts = [(px * math.cos(turn) + 9.0 * math.sin(turn), -9.0 * math.cos(turn) + px * math.sin(turn), cz + pz) for px, pz in (a, b)]
                tube(pts, 0.95, ember)
        y += h
    # the foot
    lathe([(9, z(11)), (12.4, z(11.6)), (13, z(14)), (12, z(18)), (8, z(22.4)), (1, z(23.4))], goldm)
    torus(12.6, 1.6, goldm, at=(0, 0, z(13.2)))
    L.set_gem(3.6, 3.6, gem('#FFB01E', 0.5), goldm, at=(0, -12.4, z(16.4)), rot=(14, 0, 0))
    torus(11.0, 2.2, goldm, at=(0, 0, z(-50)))


def titanfist_chip():
    stone = _titan()[0]
    rock(9, 7, 7.6, stone, amp=0.42, freq=1.5, seed=11, detail=2, smooth=False)


# ====================================================================== assembly
# loose chips hang about the great fist (skinArt.ts, CHIPS, places them again)
CHIPS = [P('chip', at=(-46, -123), k=0.62, rot=20), P('chip', at=(-6, -128), k=0.8, rot=115), P('chip', at=(40, -120), k=0.52, rot=200)]
SKINS = {
    'rocketfist': dict(parts=['haft', 'head', 'fist'], bloom=0.18),
    'titanfist': dict(parts=['haft', 'head', 'chip'], bloom=0.24, still=[*CHIPS, P('haft'), P('head')]),
}
SPRITES = {'chip'}
# the part that lands the blow, where it is not the head itself, and how far it shoots out (skinArt.ts, PUNCH)
FACE = {'rocketfist': ('fist', 9)}

# the exporter of art/skins.py looks its tables up by name: give it these
base.SKINS, base.SPRITES, base.IN_PLACE = SKINS, SPRITES, set()


def on_face(p, rot):
    """Where a point of a turned head lands on the design."""
    q = Euler(tuple(math.radians(a) for a in rot)).to_matrix() @ Vector(p)
    return round(q.x, 1), round(-80 - q.z, 1)


def reach(skin, part):
    """How far a part's striking face lies left of the head centre (the exporter's own measure)."""
    band = base.finished(skin, part).getchannel('A').point(lambda v: 255 if v > 170 else 0)
    (x0, y0), (x1, y1) = base.to_px(-SPAN / 2, -92), base.to_px(0, -68)
    hit = band.crop((0, int(y0), int(x1), int(y1))).getbbox()
    return round(SPAN / 2 - hit[0] / PPU, 1)


def render_part(skin, part, samples):
    sc = scene(samples)
    globals()[f'{skin}_{part}']()
    sc.render.resolution_x = sc.render.resolution_y = SIZE
    os.makedirs(RAW, exist_ok=True)
    sc.render.filepath = os.path.join(RAW, f'{skin}_{part}.png')
    bpy.ops.render.render(write_still=True)


def write_meta(meta):
    lines = ['// Written by art/skins4.py: the same facts as skinMeta.ts, for the fourth batch of skins.',
             "import type { SkinMeta } from './skinMeta';", '',
             'export const SKIN_META_4: Record<string, SkinMeta> = {']
    for skin, m in meta.items():
        parts = ', '.join(f'{p}: {json.dumps(b)}' for p, b in m['parts'].items())
        lines.append(f'  {skin}: {{ face: {m["face"]}, view: {json.dumps(m["view"])}, parts: {{ {parts} }} }},')
    lines.append('};')
    with open(META_TS, 'w') as f:
        f.write('\n'.join(lines) + '\n')


def main():
    args = sys.argv[1:]
    samples, export_only, sheet_path, names = 24, False, os.path.join(SCRATCH, 'sheet4.png'), []
    i = 0
    while i < len(args):
        a = args[i]
        if a == '--samples':
            samples, i = int(args[i + 1]), i + 1
        elif a == '--export-only':
            export_only = True
        elif a == '--sheet':
            sheet_path, i = args[i + 1], i + 1
        else:
            names.append(a)
        i += 1
    os.makedirs(SCRATCH, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    print('JEWELS', [on_face(q, TILT_T) for q in KNUCKLES + CUFF + [THUMB]], 'NOZZLES',
          [on_face(q, TILT_R) for q in ((54, 0, 0), (46, -17.2, -10.5))], flush=True)
    if not export_only:
        for n in names or list(SKINS):
            skin, _, part = n.partition(':')
            for p in ([part] if part else SKINS[skin]['parts']):
                render_part(skin, p, samples)
                print('RENDERED', skin, p, flush=True)
    meta = {}
    for skin, spec in SKINS.items():
        if all(os.path.exists(os.path.join(RAW, f'{skin}_{p}.png')) for p in spec['parts']):
            meta[skin] = base.export(skin, spec.get('quality', 80))
            if skin in FACE:
                part, shot = FACE[skin]
                meta[skin]['face'] = round(reach(skin, part) + shot, 1)
            size = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)
                       if f == f'{skin}.webp' or f.startswith(f'{skin}_'))
            print('SIZE', skin, size, 'face', meta[skin]['face'], flush=True)
    write_meta(meta)
    base.sheet(sheet_path, list(meta), cols=2)


if __name__ == '__main__':
    main()
