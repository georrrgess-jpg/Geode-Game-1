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
    white = mat('#F2F6FF', rough=0.12, coat=1.0, emit='#C8DCFF', strength=0.08)
    lime = mat('#7CE80E', rough=0.13, coat=1.0, emit='#58D400', strength=0.2)
    navy = mat('#1A2348', rough=0.32, coat=0.7)
    orange = mat('#FF6410', rough=0.14, coat=1.0, emit='#FF4400', strength=0.22)
    chrome = metal('#D2DCF0', 0.14)
    return white, lime, navy, orange, chrome


HULL = [(-23, 14.2), (-13, 18.0), (0, 20.4), (12, 20.2), (24, 17.4), (33, 13.6), (40, 11.0)]


def rocketfist_head():
    white, lime, navy, orange, chrome = _paintwork()
    n = 190
    line = spline([(x, 0, r) for x, r in HULL], n)
    W, G, K, S = lin('#F4F8FF'), lin('#74E40A'), lin('#1A2348'), lin('#A8B8D8')
    skin = vcol(rough=0.12, coat=1.0, emit=0.1)
    with head(rot=TILT_R):
        def hull(u, v):
            q = line[min(n - 1, int(round(u * (n - 1))))]
            x, r, a = q.x, q.z, v * TAU
            c = W
            if -20.5 < x < -13.5 or x > 31.5 or -11.6 < x < -10.2:
                c = G
            elif 19.5 < x < 28.5:
                c = G if (int(x > 24) + int(v * 24)) % 2 else W
            elif abs(x - 14.6) < 0.45 or abs(x + 21.4) < 0.5:
                c = S
            return (x, r * math.cos(a), r * math.sin(a)), c

        surface(n, 144, hull, skin)
        # fins, swept back
        fin = [(11, 15), (23, 32), (36, 41), (49, 42), (47, 29), (39, 9), (26, 11)]
        for s in (1, -1):
            k = 1.0 if s > 0 else 0.9
            plate([(x, z_ * s * k) for x, z_ in fin][::s], 6.2, lime, bevel=2.4)
            round_tube([(24.5, 0, s * 33 * k), (36, 0, s * 40.6 * k), (48.4, 0, s * 41.6 * k)], 1.7, white, radii=[0.8, 1, 1])
        # the main bell and the strapped-on booster
        lathe([(6.8, 38), (8.4, 41), (7.2, 43.5), (9.4, 47), (12.2, 53.5), (11, 54), (7, 47)], chrome, rot=(0, 90, 0))
        torus(11.8, 1.3, orange, at=(53.4, 0, 0), rot=(0, 90, 0))
        by, bz = -17.2, -10.5
        lathe([(0.4, 1), (3.4, 4), (5.6, 10), (6.1, 14)], orange, at=(0, by, bz), rot=(0, 90, 0))
        lathe([(6.1, 14), (6.3, 20), (6.2, 36), (5.4, 38.5)], white, at=(0, by, bz), rot=(0, 90, 0))
        lathe([(4.2, 38), (4.6, 40), (6.8, 46), (6.0, 46.4), (4, 41)], chrome, at=(0, by, bz), rot=(0, 90, 0))
        for x in (19, 33):
            torus(6.3, 0.95, navy, at=(x, by, bz), rot=(0, 90, 0))
        # the porthole
        el = math.radians(17)
        nrm = Vector((0, -math.cos(el), math.sin(el)))
        c = nrm * 19.7 + Vector((-0.5, 0, 0))
        torus(8.7, 2.5, orange, at=tuple(c), rot=(90 - 17, 0, 0))
        ball(8.2, fresnel('#0A1E7A', '#8CF0FF', emit=0.5, mid='#1E84F0'), at=tuple(c), scale=(1, 0.42, 1), rot=(-17, 0, 0), detail=5)
        ball(1.9, glow('#FFFFFF', 1.8), at=tuple(c + nrm * 3.3 + Vector((-3.4, 0, 3.4))), scale=(1.25, 0.4, 0.9), detail=3)
        ball(0.9, glow('#D8FBFF', 1.6), at=tuple(c + nrm * 3.4 + Vector((3.2, 0, -3.4))), detail=2)
        for i in range(8):
            a = TAU * (i + 0.5) / 8
            e2 = Vector((0, math.sin(el), math.cos(el)))
            ball(1.0, chrome, at=tuple(c + nrm * 2.2 + Vector((math.cos(a) * 8.9, 0, 0)) + e2 * math.sin(a) * 8.9), detail=2)
        # rivets along the seams that face us
        for x, r in ((-21.4, 15.2), (17.0, 19.7)):
            for d in range(-70, 71, 20):
                a = math.radians(d)
                ball(0.9, chrome, at=(x, -r * math.cos(a), r * math.sin(a)), detail=2)
        # the collar and the bellows the fist rides on
        torus(13.9, 2.5, chrome, at=(-23.4, 0, 0), rot=(0, 90, 0))
        for i in range(5):
            torus(9.8, 2.5, navy, at=(-26.4 - 3.4 * i, 0, 0), rot=(0, 90, 0))
        cyl(9, 22, navy, at=(-31, 0, 0), rot=(0, 90, 0))
        socket(chrome, lime, r=8.6, top=-15, bottom=-28, at_x=0)


def rocketfist_fist():
    """The glove at the nose: four rolled fingers, the thumb laid over them."""
    white, lime, navy, orange, chrome = _paintwork()
    with head(rot=TILT_R):
        for zz, r in ((15.0, 5.5), (5.2, 5.75), (-4.8, 5.5), (-14.2, 5.0)):
            round_tube([(-32, 9, zz), (-50, 9.5, zz), (-57.5, -0.5, zz), (-52, -11.5, zz * 0.98), (-36, -13, zz * 0.94)], r, lime,
                       radii=[1, 1.03, 1.06, 1.02, 0.95])
        ball(1, lime, at=(-34, 0.5, 0), scale=(14.5, 15.5, 19.5), detail=5)
        box(20, 26, 35, lime, at=(-34, 0.5, 0), bevel=9)
        box(24, 19, 38, lime, at=(-43.5, -0.5, 0.4), bevel=6)  # no daylight inside the fist
        round_tube([(-25, -9, 14), (-32, -16, 15), (-42.5, -20.5, 8.5), (-47.5, -20.8, -1.5)], 6.1, lime, radii=[1.25, 1.18, 1.04, 0.95])
        torus(13.0, 4.7, white, at=(-22.8, 0, 0), rot=(0, 90, 0))
        torus(13.6, 1.1, orange, at=(-27.6, 0, 0), rot=(0, 90, 0), scale=(1.12, 1.12, 1))


def rocketfist_haft():
    """The launch gantry: an orange lattice round a fuel line, standing on its pad."""
    white, lime, navy, orange, chrome = _paintwork()
    top, foot, w, d = -50, 6, 6.6, 5.4
    cyl(3.6, 74, chrome, at=(0, 0, z(-16)), bevel=0.6)
    levels = 5
    step = (foot - top) / levels
    for sx in (-1, 1):
        for sy in (-1, 1):
            tube([(sx * w, sy * d, z(top)), (sx * w, sy * d, z(foot))], 1.55, orange)
    for i in range(levels + 1):
        y = top + step * i
        box(2 * w + 4.4, 2 * d + 3.6, 2.3, white if i % 2 else lime, at=(0, 0, z(y)), bevel=0.9)
        if i < levels:
            tube([(-w, -d - 0.4, z(y + 0.8)), (w, -d - 0.4, z(y + step - 0.8))], 0.95, orange)
            tube([(w, -d - 0.4, z(y + 0.8)), (-w, -d - 0.4, z(y + step - 0.8))], 0.95, orange)
    # three lamps for the countdown; the game lights them
    for y in (-33.2, -22, -10.8):
        ball(2.7, mat('#4A1410', rough=0.08, coat=1.0, emit='#5A1008', strength=0.3), at=(0, -d - 1.6, z(y)), scale=(1, 0.7, 1), detail=4)
        torus(3.1, 0.85, chrome, at=(0, -d - 1.2, z(y)), rot=(90, 0, 0))
    # a hose for the fuel, looped up the side
    tube([(8, -4, z(10)), (12.5, -5, z(0)), (10.5, -6, z(-14)), (12.8, -5, z(-28)), (8, -4, z(-44))], 1.8, navy)
    # the pad, with its warning stripes
    A, B = lin('#FFC81E'), lin('#1A2348')
    stripes = vcol(rough=0.2, coat=0.9, emit=0.08)

    def pad(u, v):
        a = v * TAU
        return (11.6 * math.cos(a), 11.6 * math.sin(a), z(8 + 8.4 * u)), A if (v * 12 + u * 0.75) % 1 < 0.5 else B

    surface(40, 240, pad, stripes)
    for y, r in ((7.4, 12.2), (17, 12.2)):
        torus(r - 1.2, 1.7, white, at=(0, 0, z(y)))
    lathe([(11, z(17)), (10.4, z(20)), (7.4, z(23.6)), (1, z(24.6))], lime)
    ball(3.0, glow('#FF3A1E', 1.3), at=(0, -11.2, z(12.2)), scale=(1, 0.6, 1), detail=4)
    torus(3.6, 0.9, chrome, at=(0, -11.6, z(12.2)), rot=(90, 0, 0))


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
