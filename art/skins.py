"""The fifteen Treasure Vault hammer skins: src/assets/skins/*.webp and src/vault/skinMeta.ts.

Each skin is a set of parts rendered on one shared frame (see skins_lib): the still body, plus
whatever the game moves on its own (wings, rings, koi...). src/vault/skinArt.ts animates them.
Heads are modelled around their own centre with the striking face towards -x.

    python art/skins.py [skin ...] [--samples N] [--export-only] [--sheet PATH]
"""
import tempfile
import json
import math
import os
import sys
from contextlib import contextmanager

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
from mathutils import Matrix, Vector, noise  # noqa: E402
from PIL import Image, ImageChops, ImageFilter  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
from skins_lib import *  # noqa: E402,F401,F403

SCRATCH = os.environ.get('SKIN_SCRATCH', os.path.join(tempfile.gettempdir(), 'skins'))
RAW = os.path.join(SCRATCH, 'raw')
OUT = os.path.join(rig.ASSETS, 'skins')
META_TS = os.path.join(rig.ROOT, 'src', 'vault', 'skinMeta.ts')
TILT = (11, 0, 22)
PI, TAU = math.pi, math.tau


@contextmanager
def head(rot=TILT, at=(0, 0, 0)):
    """Everything made inside is head-local: turned a little and lifted onto the haft."""
    before = set(bpy.context.scene.collection.objects)
    yield
    new = [o for o in bpy.context.scene.collection.objects if o not in before and o.parent is None]
    group(new, at=(at[0], at[1], HZ + at[2]), rot=rot)


def socket(body, trim, r=9.5, top=-12, bottom=-28, at_x=0):
    """The collar where the haft enters the head (head-local heights)."""
    cyl(r, top - bottom, body, at=(at_x, 0, (top + bottom) / 2), bevel=1.6)
    torus(r + 0.4, 1.5, trim, at=(at_x, 0, bottom + 2))
    torus(r + 0.3, 0.9, trim, at=(at_x, 0, bottom + 6))


# ====================================================================== COMMON
def driftwood_body():
    bleach = grain('#5A4535', '#A8907A', '#D9C6AC', axis='x', scale=1.1, rough=0.62, coat=0.05, bump=0.9)
    groove = mat('#4A3428', rough=0.8)
    endwood = grain('#6E5038', '#C2A080', '#E4CBA6', axis='z', scale=0.8, rough=0.55, bump=0.6)
    hemp = noisy(mat('#C9A063', rough=0.8), [(0.35, '#8E6530'), (0.55, '#C99E58'), (0.7, '#EBCB88')], scale=9, bump=0.4)
    hemp_d = mat('#9A7038', rough=0.8)

    def radius(x, a):
        base = 21.5 + 2.6 * math.sin(x * 0.07 + 1.3) + (2.2 if x > 30 else 0) + (1.4 if x < -34 else 0)
        n = noise.noise(Vector((x * 0.045, math.cos(a) * 1.3, math.sin(a) * 1.3)))
        furrow = max(0.0, math.sin(a * 9 + noise.noise(Vector((x * 0.03, a, 4.0))) * 4.0)) ** 6
        return base + n * 4.2 - furrow * 1.9

    def bend(x):
        return 2.2 * math.sin(x * 0.045 + 0.4)

    with head():
        def log(u, v):
            x = -45 + 90 * u
            a = v * TAU
            edge = 1.0 if 0.03 < u < 0.97 else 0.9
            r = radius(x, a) * edge
            return (x, r * math.cos(a), r * math.sin(a) + bend(x)), None
        surface(90, 72, log, bleach, caps=True)
        # sawn ends with wobbling growth rings
        for x, s in ((-45.4, -1), (45.4, 1)):
            def end(u, v, x=x):
                a = v * TAU
                r = radius(x * 0.99, a) * 0.9 * (1 - u * 0.98)
                return (x + s * u * 1.2, r * math.cos(a), r * math.sin(a) + bend(x)), None
            surface(8, 72, end, endwood, caps=True)
            for i, k in enumerate((0.74, 0.54, 0.36, 0.18)):
                pts = []
                for j in range(26):
                    a = TAU * j / 26
                    r = radius(x, a) * 0.9 * k + noise.noise(Vector((a * 2, i, 1.0))) * 1.6
                    pts.append((x + s * 1.4, r * math.cos(a), r * math.sin(a) + bend(x)))
                tube(pts, 0.55, groove, closed=True)
        # deep splits and a knot hole
        for pts in ([(-40, -18, 9), (-30, -22, 7), (-22, -22.6, 8.5), (-15, -23, 7)],
                    [(16, -22, -8), (27, -23.6, -10), (35, -22, -7.5), (43, -20, -9)],
                    [(20, -18, 13), (30, -19, 14), (38, -18.5, 12)]):
            tube(pts, 1.1, groove, radii=[0.2, 1.1, 0.9, 0.15])
        for x, zz, r in ((-28, -6, 4.6), (33, 6, 3.4)):
            for k in (1.0, 0.66):
                torus(r * k + 0.6, 0.9, groove, at=(x, -23.6, zz), rot=(90, 0, 0), scale=(1.25, 0.82, 1))
            ball(r * 0.42, groove, at=(x, -23.2, zz), scale=(1.3, 0.5, 0.9))
        # rope binding: a tight whipping and a lashing across it
        for i in range(6):
            x = -12.5 + i * 4.3
            r = 23.4 + noise.noise(Vector((x * 0.1, 2.0, 0))) * 1.2
            ring = [(x + 1.2 * math.sin(TAU * j / 10), r * math.cos(TAU * j / 10),
                     r * math.sin(TAU * j / 10) + bend(x)) for j in range(11)]
            rope(ring, hemp, coil=1.05, strand=1.35, pitch=8.5, n=110)
        for sign in (1, -1):
            pts = []
            for j in range(9):
                k = j / 8
                a = math.radians(100 + 180 * k)
                x = -18 * sign + 36 * sign * k
                pts.append((x, 26.6 * math.cos(a), 26.6 * math.sin(a) + bend(x)))
            rope(pts, hemp, coil=1.0, strand=1.25, pitch=8, n=80)
        for k, tilt_ in enumerate((-35, 30, 85)):
            torus(3.8, 1.5, hemp if k != 1 else hemp_d, at=(0, -27.5 - k * 0.6, 0), rot=(90, tilt_, 0), scale=(1.25, 0.8, 1))
        rope([(0, -29, 0), (3, -31, -8), (2, -30, -19), (5, -29, -27)], hemp, coil=0.9, strand=1.1, pitch=7, n=60)
        # a starfish caught in the rope
        orange = noisy(mat('#FF7A2A', rough=0.45, coat=0.4, emit='#FF5A10', strength=0.06),
                       [(0.4, '#E8501C'), (0.62, '#FF9238')], scale=8)
        cream = mat('#FFE6B8', rough=0.5)
        cx, cz = 25.0, -2.0
        for i in range(5):
            a = TAU * i / 5 + math.radians(78)
            c, s = math.cos(a), math.sin(a)
            loft([(cx, -26.5, cz), (cx + c * 7, -27.5, cz + s * 7), (cx + c * 13.5 - s * 1.4, -26, cz + s * 13.5 + c * 1.4)],
                 [5.2, 3.4, 1.0], [3.0, 2.3, 0.9], orange, n=12, sides=14)
            for k in (3.4, 7.2, 10.4):
                ball(1.05 - k * 0.04, cream, at=(cx + c * k, -30.4 + k * 0.12, cz + s * k), detail=2)
        ball(2.2, cream, at=(cx, -30.4, cz), scale=(1, 0.6, 1), detail=3)
        # barnacles crusted on the striking end
        shell = noisy(mat('#E8DCC8', rough=0.75), [(0.4, '#B8A890'), (0.62, '#F4EBDA')], scale=14, bump=0.6)
        dark = mat('#4A3A34', rough=0.9)
        for x, a, r in ((-36, 2.15, 4.6), (-30, 1.75, 3.2), (-40, 1.62, 2.5), (-33, 2.6, 2.4)):
            d = Vector((0, -math.sin(a - PI / 2), math.cos(a - PI / 2)))
            base = Vector((x, d.y * 21.5, d.z * 21.5 + bend(x)))
            tip = base + d * r * 1.1
            loft([base, tip], [r, r * 0.52], [r, r * 0.52], shell, n=6, sides=10)
            ball(r * 0.36, dark, at=tuple(tip - d * 0.4), detail=3)

    # a crooked branch for a haft
    crook = [(0.4, 0, z(-72)), (-2.2, 0, z(-62)), (2.6, 0, z(-50)), (-0.6, 0, z(-40)), (0, 0, z(-30)), (0, 0, z(3))]
    loft(crook, [6.6, 4.8, 5.6, 4.6, 5.4, 5.6], [6.6, 4.8, 5.6, 4.6, 5.4, 5.6], bleach, n=40, sides=18,
         cross=lambda u, a: (1 + 0.09 * math.sin(a * 5 + u * 9), 1 + 0.09 * math.sin(a * 4 + u * 7)))
    loft([(1.6, 0, z(-52)), (8, -1, z(-57)), (11, -1, z(-63))], [3.0, 2.0, 1.2], [3.0, 2.0, 1.2], bleach, n=10, sides=10)
    ball(1.5, endwood, at=(11, -1, z(-63)), detail=3)
    for y0, y1, turns in ((1, -28, 8.5), (-62, -70, 2.6)):
        rope(helix(z(y0), z(y1), 6.6, turns), hemp, coil=1.0, strand=1.4, pitch=9)
    for y in (3.5, 7.5):
        rope([(math.cos(TAU * j / 8) * 6.2, math.sin(TAU * j / 8) * 6.2, z(y)) for j in range(9)], hemp, coil=1.0,
             strand=1.45, pitch=7, n=60)
    ball(5.4, hemp_d, at=(0, 0, z(11)))
    R = seeded(3)
    for i in range(9):
        a = TAU * i / 9
        tube([(2 * math.cos(a), 2 * math.sin(a), z(13)),
              (5.5 * math.cos(a) + R.uniform(-1, 1), 5 * math.sin(a), z(18 + R.uniform(-1, 1.5))),
              (8.0 * math.cos(a) + R.uniform(-1.5, 1.5), 7 * math.sin(a), z(22 + R.uniform(-2, 2)))], 0.75,
             hemp, radii=[1.1, 0.8, 0.4])


def copperkettle_body():
    cop = metal('#E0784A', 0.22, 'hammered', 0.32, coat=0.5)
    cop_s = metal('#F09064', 0.14, coat=0.6)
    brass = metal('#F2BE58', 0.2, coat=0.4)
    dark = metal('#7A3C24', 0.4, 'grain', 0.2)
    wood_ = grain('#2E170C', '#6E3A1C', '#A86434', axis='x', scale=1.6, rough=0.3, coat=0.6, bump=0.3)
    cream = mat('#FFF0D0', rough=0.25, coat=1.0)

    with head(rot=(12, 0, 18)):
        # the pot, a little wider than tall
        prof = [(16, -27), (27, -26), (33.5, -20), (36.5, -10), (36, 0), (32, 10), (24.5, 17), (17, 20), (16.5, 23)]
        lathe(prof, cop, sides=72)
        lathe([(17.8, 20.5), (19.2, 22.6), (17.6, 24.6), (15, 24.6)], brass, sides=72)
        # lid with its wooden knob
        lathe([(15.6, 24), (15.2, 27), (11.5, 30.5), (6, 32.4), (3, 32.8)], cop_s, sides=72)
        torus(14.4, 0.9, brass, at=(0, 0, 27.6))
        cyl(3.2, 5, brass, at=(0, 0, 34), bevel=1)
        ball(5.6, wood_, at=(0, 0, 39.5), scale=(1, 1, 0.82))
        # riveted bands round the belly
        for zz, r in ((-17.5, 35.2), (6.5, 34.4)):
            torus(r, 1.7, brass, at=(0, 0, zz))
            torus(r - 0.3, 0.6, dark, at=(0, 0, zz - 2.4))
        for i in range(22):
            a = TAU * i / 22
            ball(1.25, brass, at=(34.9 * math.cos(a), 34.9 * math.sin(a), -22.0), detail=2)
        torus(27.5, 2.0, dark, at=(0, 0, -26))
        # arched handle with a turned wooden grip
        for x in (-19, 19):
            ball(4.4, brass, at=(x, 0, 19), scale=(1, 0.8, 1))
            ball(1.6, dark, at=(x, -3.6, 19), detail=3)
        arch = [(-19, 0, 20), (-25, 0, 32), (-21, 0, 46), (-9, 0, 52.5), (9, 0, 52.5), (21, 0, 46), (25, 0, 32), (19, 0, 20)]
        tube(arch, 2.1, brass)
        loft([(-11, 0, 52), (0, 0, 53.4), (11, 0, 52)], [4.4, 5.4, 4.4], [4.4, 5.4, 4.4], wood_, n=20, sides=24)
        for x in (-11.6, 11.6):
            torus(4.4, 1.2, brass, at=(x, 0, 51.9), rot=(0, 90 + (14 if x > 0 else -14), 0))
        # the swan spout
        sp = [(29, -2, -8), (42, -3, -6), (47, -3.5, 6), (50, -4, 18), (57, -4, 25)]
        loft(sp, [10.5, 8.2, 6.0, 4.4, 4.2], [10.5, 8.2, 6.0, 4.4, 4.2], cop, n=40, sides=24)
        torus(4.5, 1.4, brass, at=(56.4, -4, 24.4), rot=(0, 50, 0))
        ball(2.9, dark, at=(56.6, -4, 24.6), detail=3)
        torus(10.6, 1.8, brass, at=(31, -2.2, -7.8), rot=(0, 96, 0))
        # the striking boss: a thick riveted brass plate on the near side
        bar(-37.5, 19, 9, dark, bevel=2.2, zz=-4)
        bar(-43, 17.5, 5, brass, bevel=2.0, zz=-4)
        torus(11.5, 1.2, dark, at=(-45.6, 0, -4), rot=(0, 90, 0))
        ball(5.2, cop_s, at=(-45.2, 0, -4), scale=(0.45, 1, 1))
        for i in range(8):
            a = TAU * i / 8
            ball(1.6, cop_s, at=(-45.8, 14.3 * math.cos(a), -4 + 14.3 * math.sin(a)), detail=3)
        # an enamel medallion with a little engraved flame
        torus(11.0, 1.7, brass, at=(1, -36.8, -5), rot=(90, 0, 0))
        cyl(10.6, 3, cream, at=(1, -35.6, -5), rot=(90, 0, 0), bevel=1)
        flame = L.enamel('#E4542A', emit=0.12)
        loft([(1, -37.6, -11), (-2.5, -37.8, -6), (1.6, -37.6, -1), (0.4, -37.4, 3)], [1.0, 4.6, 2.6, 0.3],
             [1.2, 1.2, 1.0, 0.4], flame, n=20, sides=14)
        loft([(2, -38.4, -9.5), (3.4, -38.4, -6), (2, -38.4, -3)], [1.0, 2.4, 0.3], [0.9, 0.9, 0.4],
             L.enamel('#FFC23A', emit=0.2), n=10, sides=10)
        socket(dark, brass, 11, -22, -31)

    haft(grain('#2E170C', '#6E3A1C', '#A86434', axis='z', scale=1.4, rough=0.3, coat=0.6), leather('#7A2E18'),
         leather('#E8C078'), cop)
    torus(6.0, 1.2, brass, at=(0, 0, z(-46)))
    lathe([(5.2, z(4)), (8.8, z(9)), (9.6, z(14)), (7, z(18.5)), (3, z(20.5))], cop)
    torus(9.6, 1.0, brass, at=(0, 0, z(13.5)))
    ball(2.6, brass, at=(0, 0, z(22)))


def riverslate_body():
    slate = noisy(mat('#5E6E7E', rough=0.34, coat=0.45),
                  [(0.34, '#2E3846'), (0.47, '#5A6A7C'), (0.56, '#8496A6'), (0.66, '#56667A')], scale=2.1,
                  detail=9, bump=0.25)
    quartz = mat('#C0CCD6', rough=0.3, coat=0.8, emit='#98A8B8', strength=0.04)
    ash = grain('#8A6438', '#D6AE74', '#F2D6A0', axis='z', scale=1.2, rough=0.45, coat=0.3, bump=0.5)
    thong = leather('#8A4A24')
    thong2 = leather('#B8743A')
    moss = noisy(mat('#4E8A2C', rough=0.9), [(0.4, '#2E5A1C'), (0.6, '#86BE42')], scale=12, bump=0.8)

    rx, ry, rz = 46, 25, 29

    def on_stone(p, out=1.0):
        v = Vector(p)
        k = math.sqrt((v.x / rx) ** 2 + (v.y / ry) ** 2 + (v.z / rz) ** 2)
        return v / k * out

    with head(rot=(10, -5, 22)):
        rock(rx, ry, rz, slate, amp=0.075, freq=1.4, seed=4, flat=-43)
        # quartz veins wandering over the face of the stone
        for ctrl, r in (([(-34, -20, 16), (-20, -22, 8), (-24, -24, -2), (-10, -26, -9), (-12, -20, -23)], 1.15),
                        ([(-20, -22, 8), (-5, -24, 16), (10, -20, 22)], 0.8),
                        ([(22, -22, 17), (27, -24, 4), (38, -18, -2), (43, -8, -10)], 1.0),
                        ([(27, -24, 4), (20, -24, -12), (26, -18, -21)], 0.6)):
            pts = [tuple(on_stone(p, 1.015)) for p in spline(ctrl, 16)]
            tube(pts, r * 0.55, quartz, radii=[0.25 + 0.75 * math.sin(PI * (i + 0.5) / 16) for i in range(16)])
        # rawhide lashing: two bands crossing on the near face
        def wrap(x_of_a, mat_, rad, lift):
            pts = []
            for j in range(33):
                a = TAU * j / 32
                x = x_of_a(a)
                k = math.sqrt(max(0.05, 1 - (x / rx) ** 2))
                pts.append((x, ry * k * lift * math.cos(a), rz * k * lift * math.sin(a)))
            tube(pts, rad, mat_)

        for off in (-3.4, 0, 3.4):
            wrap(lambda a, o=off: o + 12 * math.sin(a), thong if off else thong2, 2.0, 1.07)
            wrap(lambda a, o=off: o - 12 * math.sin(a), thong if off else thong2, 2.0, 1.095)
        ball(5.0, thong, at=(0, -29.5, 0), scale=(1.1, 0.7, 0.9))
        for dx in (-1, 1):
            loft([(dx * 2, -31, -1), (dx * 7, -30, -9), (dx * 6, -29, -17)], [1.8, 1.6, 0.6], [1.0, 0.9, 0.4], thong2,
                 n=12, sides=10)
        # an incised river spiral, the maker's mark
        pts = []
        for i in range(34):
            k = i / 33
            a = TAU * 2.1 * k
            r = 1.2 + 7.5 * k
            pts.append(tuple(on_stone((-27 + r * math.cos(a), -22, -2 + r * math.sin(a)), 1.02)))
        tube(pts, 0.65, mat('#A8B8C8', rough=0.6))
        # a cushion of moss with three tiny white flowers
        R = seeded(11)
        for i in range(70):
            x = R.uniform(10, 36)
            y = R.uniform(-14, 8)
            top = rz * math.sqrt(max(0.02, 1 - (x / rx) ** 2 - (y / ry) ** 2))
            ball(R.uniform(1.5, 3.4), moss, at=(x, y, top + 0.6), scale=(1, 1, 0.7), detail=2)
        petal = mat('#FFF6E8', rough=0.5, emit='#FFF6E8', strength=0.1)
        for fx, fy in ((16, -12), (27, -8), (21, -3)):
            top = rz * math.sqrt(max(0.02, 1 - (fx / rx) ** 2 - (fy / ry) ** 2)) + 6.5
            tube([(fx, fy, top - 5), (fx + 1, fy - 1, top)], 0.55, moss)
            for i in range(5):
                a = TAU * i / 5
                ball(1.7, petal, at=(fx + 1 + 2 * math.cos(a), fy - 1.6, top + 2 * math.sin(a)), scale=(1, 0.5, 1),
                     detail=2)
            ball(1.1, mat('#FFC53A', rough=0.4), at=(fx + 1, fy - 2.6, top), detail=2)

    # an ash haft split to grip the stone
    loft([(0, 0, z(2)), (0, 0, z(-30)), (0.6, 0, z(-52))], [5.2, 5.0, 6.2], [5.2, 5.0, 6.2], ash, n=20, sides=20)
    for s in (-1, 1):
        loft([(0, 0, z(-46)), (s * 7, -9, z(-55)), (s * 11.5, -19, z(-62)), (s * 15, -23, z(-69))],
             [5.6, 4.4, 3.6, 1.2], [5.6, 4.4, 3.4, 1.0], ash, n=24, sides=16)
    for y in (-46, -50):
        torus(6.6, 1.7, thong, at=(0, 0, z(y)))
    rope(helix(z(1), z(-28), 6.4, 9), thong, coil=0.7, strand=1.5, pitch=14, strands=2)
    lathe([(5.0, z(2)), (8.2, z(7)), (7.6, z(13)), (3.6, z(17))], ash)
    torus(8.2, 1.6, thong2, at=(0, 0, z(8)))
    # two feathers and a clay bead on a cord
    cord = leather('#6A3A1C')
    tube([(-5, -5, z(-48)), (-13, -9, z(-45)), (-18, -10, z(-38))], 0.8, cord)
    ball(3.0, mat('#2FA8A0', rough=0.25, coat=1.0), at=(-18, -10, z(-37)))
    for dx, ln, ang in ((-4.5, 25, -20), (3.5, 21, 14)):
        a = math.radians(ang)
        base = Vector((-18, -10, z(-35)))
        d = Vector((math.sin(a), 0, -math.cos(a)))
        quill = [base, base + d * ln * 0.5 + Vector((dx * 0.3, -1, 0)), base + d * ln + Vector((dx * 0.5, 0, 0))]
        loft(quill, [1.2, 4.8, 0.3], [0.8, 0.9, 0.3], vcol(rough=0.7, coat=0.1), n=24, sides=10, power=1.4,
             colors=['#F4EBDA', '#F4EBDA', '#3AA8A8', '#F4EBDA', '#1E5C78'],
             cross=lambda u, a2: (1 - 0.3 * (math.sin(u * 37) > 0.8), 1))
        tube([tuple(p) for p in quill], 0.5, cord)


def rollingpin_body():
    maple = grain('#B47434', '#E8B470', '#FFD89C', axis='x', scale=1.3, rough=0.32, coat=0.55, bump=0.25)
    walnut = grain('#4A2410', '#8A4A22', '#B8743C', axis='x', scale=1.6, rough=0.3, coat=0.6, bump=0.25)
    check = gingham('#D8283A', '#FFF4E0', '#F2868A', pitch=4.6)
    flour = mat('#FFFCF2', rough=1.0, emit='#FFF8E8', strength=0.18)
    wheat = mat('#F2B83C', rough=0.45, coat=0.4, emit='#C88418', strength=0.08)
    stalk = mat('#C89830', rough=0.6)

    with head(rot=(12, 0, 20)):
        along_x(lathe([(14.5, -34.5), (19.4, -33), (21, -28), (21.4, 0), (21, 28), (19.4, 33), (14.5, 34.5)], maple,
                      sides=80))
        for s in (-1, 1):
            torus(14.8, 1.6, walnut, at=(s * 34.6, 0, 0), rot=(0, 90, 0))
            bar(s * 36.5, 10.5, 5, walnut, bevel=1.8)
            bar(s * 42, 6.4, 8, walnut, bevel=1.0)
            loft([(s * 44.5, 0, 0), (s * 48, 0, 0), (s * 52, 0, 0), (s * 55, 0, 0)], [6.4, 10.4, 9.6, 3.0],
                 [6.4, 10.4, 9.6, 3.0], walnut, n=20, sides=32)
            torus(7.4, 1.0, walnut, at=(s * 44.8, 0, 0), rot=(0, 90, 0))
            torus(20.9, 0.55, walnut, at=(s * 24, 0, 0), rot=(0, 90, 0))
        # a gingham apron sash, tied in a fat bow
        along_x(lathe([(20, -11), (22.6, -10), (23, 0), (22.6, 10), (20, 11)], check, sides=80))
        for x in (-11, 11):
            torus(22.4, 0.9, mat('#FFF4E0', rough=0.7), at=(x, 0, 0), rot=(0, 90, 0))
        for s in (-1, 1):
            loop = [(0, -24, 4), (s * 7.5, -27, 13), (s * 15, -26, 11.5), (s * 14, -26, 3), (s * 7, -27, 1), (0, -25, 3)]
            loft(loop, [2.2, 5.4, 5.8, 5.4, 3.8, 2.2], [1.6, 2.2, 2.4, 2.2, 1.8, 1.6], check, n=36, sides=14)
            loft([(s * 2, -25, 0), (s * 7, -27.5, -10), (s * 9.5, -26, -21)], [2.4, 4.2, 5.0], [1.6, 1.4, 1.1], check,
                 n=20, sides=12, power=1.3)
        ball(5.2, check, at=(0, -27.5, 2.5), scale=(1, 0.8, 0.95))
        # wheat tucked into the sash
        for k, (tx, tz) in enumerate(((17, 44), (28, 37), (7, 45))):
            path = [(2, -17, 12), (2 + (tx - 2) * 0.5, -17 + k, 12 + (tz - 12) * 0.55), (tx, -15 + k, tz)]
            tube(path, 0.85, stalk)
            a = Vector(path[1])
            b = Vector(path[2])
            d = (b - a).normalized()
            side = d.cross(Vector((0, 1, 0))).normalized()
            for i in range(6):
                c = b - d * (i * 3.5 - 4)
                for s in (-1, 1):
                    g = c + side * s * 2.4
                    loft([tuple(g - d * 2.0), tuple(g + side * s * 0.6), tuple(g + d * 3.0 + side * s * 1.6)],
                         [0.8, 2.1, 0.2], [0.8, 1.8, 0.2], wheat, n=8, sides=10)
                tube([tuple(c), tuple(c + d * 9 + side * (1.5 if i % 2 else -1.5))], 0.25, wheat)
        # flour dusted over the ends
        R = seeded(5)
        for i in range(260):
            s = -1 if i % 3 else 1
            x = s * (33 - abs(R.gauss(0, 9)))
            a = R.gauss(math.radians(135), 0.75)
            ball(R.uniform(0.3, 1.15), flour, at=(x, 21.3 * math.cos(a), 21.3 * math.sin(a)), scale=(1, 1, 0.55), detail=1)
        for i in range(40):
            a, r = R.uniform(0, TAU), R.uniform(2, 8)
            ball(R.uniform(0.3, 0.9), flour, at=(-55.0 + R.uniform(0, 0.5), r * math.cos(a), r * math.sin(a)), detail=1)
        socket(walnut, maple, 9.5, -17, -28)

    haft(grain('#B47434', '#E8B470', '#FFD89C', axis='z', scale=1.4, rough=0.32, coat=0.55), check,
         mat('#FFF4E0', rough=0.7), walnut)
    lathe([(5.0, z(4)), (6.0, z(8)), (9.2, z(13)), (8.6, z(18)), (3.5, z(21.5))], walnut)
    torus(9.3, 0.9, maple, at=(0, 0, z(13.5)))


# ====================================================================== RARE
def _tide():
    """Cut and layered sapphire, pearl, silver gilt and ship's timber."""
    brass = L.worked('#8A5210', '#E0A02C', '#FFD66A', edge='#FFF0B4', metal=1.0, rough=0.2, coat=0.4, relief='fine', strength=0.05, wear=0.8, dirt=0.8)
    oak_ = L.worked('#4A2412', '#8E4E24', '#C07A3C', edge='#E8B070', rough=0.36, coat=0.5, grain='x', scale=1.2, strength=0.3, wear=0.8, dirt=0.8)
    pearl = fresnel('#EAD9CF', '#7FA8E0', emit=0.03, rough=0.14, metal_=0.0, blend=0.36, mid='#E3C6D2')
    foam = fresnel('#E9F1F7', '#5FA8EA', emit=0.04, rough=0.24, metal_=0.0, blend=0.36)
    return brass, oak_, pearl, foam


CREST = [(33, 0, -8), (41, 0, 11), (36, 0, 31), (21, 0, 44), (2, 0, 48), (-16, 0, 43), (-29, 0, 32), (-34, 0, 20), (-28, 0, 11)]


def _crest(k, lift=0.0, y=0.0):
    """A point of the wave's spine, k = 0 at the stern to 1 at the hooked tip, moved outwards by `lift`."""
    pts = spline(CREST, 101)
    i = max(0, min(100, k * 100))
    j = min(99, int(i))
    p = pts[j].lerp(pts[j + 1], i - j)
    t = (pts[min(100, j + 1)] - pts[max(0, j - 1)]).normalized()
    out = Vector((t.z, 0, -t.x))
    return Vector((p.x + out.x * lift, y, p.z + out.z * lift)), out, t


def _facets(path, widths, thicks, tones, n, sides=8, seed=1):
    """A loft cut like a stone: rings turned half a step against each other, three tones of one gem."""
    pts, w, th = spline(path, n), interp(widths, n), interp(thicks, n)
    bm = bmesh.new()
    rows = []
    for i, ((_, s, up), p) in enumerate(zip(frames(pts), pts)):
        rows.append([bm.verts.new((p + s * (math.cos(a) * w[i]) + up * (math.sin(a) * th[i])) * U)
                     for a in (TAU * (j + 0.5 * (i % 2)) / sides for j in range(sides))])
    for i, (a, b) in enumerate(zip(rows, rows[1:])):
        for j in range(sides):
            k = (j + 1) % sides
            if i % 2:
                bm.faces.new((a[j], b[k], b[j]))
                bm.faces.new((a[j], a[k], b[k]))
            else:
                bm.faces.new((a[j], a[k], b[j]))
                bm.faces.new((a[k], b[k], b[j]))
    bm.faces.new(rows[0][::-1])
    bm.faces.new(rows[-1])
    obj = L.mesh_obj('facets', bm, tones[0], False)
    for t in tones[1:]:
        obj.data.materials.append(t)
    R = seeded(seed)
    for p in obj.data.polygons:
        p.material_index = R.choice((0, 0, 1, 1, 2)) if len(tones) > 2 else 0
    return obj


def sapphiretide_body():
    brass, timber, pearl, foam = _tide()
    sapph = gem('#0A52F0', 0.42)
    cut = [rig.material('cut', c, metal=0.5, rough=0.09, coat=0.6, emit=c, emit_strength=g) for c, g in
           (('#0A3FD8', 0.34), ('#062A9C', 0.28), ('#2C86FF', 0.5))]
    for o in bpy.context.scene.collection.objects:
        if o.type == 'LIGHT' and o.location.x > 0 and o.location.y > 0:
            o.data.energy *= 0.3  # the amber rim stands so close that it bleaches the wave's shoulder
    glass = [fresnel('#0C5CE8', '#7CD4FF', emit=0.45, blend=0.42), fresnel('#18A0F0', '#C8F6FF', emit=0.5, blend=0.42)]

    with head(rot=(9, 0, 22)):
        # the hammer: a stave-built barrel in ship's brass, struck on a broad domed face
        zz = -9
        for i in range(12):
            a = TAU * (i + 0.5) / 12
            loft([(-36, 13.2 * math.cos(a), zz + 13.2 * math.sin(a)), (0, 14.6 * math.cos(a), zz + 14.6 * math.sin(a)),
                  (38, 12.6 * math.cos(a), zz + 12.6 * math.sin(a))], [3.75, 4.1, 3.6], [2.2] * 3, timber, n=18, sides=12, power=0.6,
                 normal=(0, math.cos(a), math.sin(a)))
        bar(0, 12.6, 74, mat('#2A130C', rough=0.8), zz=zz)
        for x, r in ((-31, 16.4), (24, 16.2)):
            bar(x, r, 4.6, brass, bevel=1.2, zz=zz)
        for x in (-31, 24):
            for phi in (-30, 5, 40):
                p = L.around(16.4, x, phi)
                ball(1.3, brass, at=(p[0], p[1], p[2] + zz), detail=3)
        L.smooth_lathe([(12, 30), (16.5, 32), (15.2, 36), (17.6, 39), (18.8, 43), (18.4, 49), (16.6, 52), (14.2, 52.6), (13.4, 51.4), (0.1, 51.4)], brass,
                       at=(0, 0, zz), rot=(0, -90, 0))
        ball(13.4, pearl, at=(-51, 0, zz), scale=(0.24, 1, 1))
        L.smooth_lathe([(12.6, 34), (15, 36), (14.4, 40), (9, 43), (4.6, 44), (3.6, 47), (0.1, 48.6)], brass, at=(0, 0, zz), rot=(0, 90, 0))

        # the wave, back to front: the cut crest, then sheets of lighter glass that part and curl inside it
        def spine(lift, y, k0=0.0, k1=1.0, n=16):
            return [tuple(_crest(k0 + (k1 - k0) * i / (n - 1), lift, y)[0]) for i in range(n)]
        _facets(spine(0, 3), [7, 12.5, 13.5, 13, 12, 10.5, 8.4, 5.6, 0.3], [7, 11, 12, 11, 10, 9, 7, 5, 0.3], cut, n=22, sides=9, seed=4)
        sheets = [([(29, 0, -8), (35, 0, 13), (24, 0, 28), (6, 0, 33), (-9, 0, 28), (-18, 0, 18), (-14, 0, 11), (-8, 0, 14)], 7.6, -5, glass[0]),
                  ([(24, 0, -8), (25, 0, 9), (15, 0, 18.5), (2, 0, 20), (-5, 0, 14), (-2, 0, 9), (3, 0, 11)], 6.2, -8, glass[1]),
                  ([(25, 0, -5), (38, 0, 8), (38, 0, 22), (29, 0, 27), (22, 0, 21.5), (26, 0, 17)], 5.2, -11, glass[1])]
        for path, w, y, m in sheets:
            pts = [(x, y, h) for x, _, h in path]
            loft(pts, [w * 0.8, w, w, w * 0.85, w * 0.66, w * 0.45, 0.3], [5, 6, 6, 5, 4, 2.6, 0.3], m, n=60, sides=20, power=1.15)
            ridge = spline([(x, yy - 5.4, h) for x, yy, h in pts], 30)[4:27]
            tube([tuple(q) for q in ridge], 0.75, brass, radii=[0.3 + 0.7 * math.sin(PI * (j + 0.5) / 23) for j in range(23)])
        # foam: enamel claws along the lip with pearls caught between them
        lip = [tuple(_crest(k / 20, 8.4 - 4.0 * max(0, k / 20 - 0.5), -2)[0]) for k in range(7, 21)]
        loft(lip, [0.4, 1.6, 2.6, 3.0, 3.0, 2.6, 1.8, 0.4], [0.4, 2.4, 3.4, 4, 4, 3.4, 2.4, 0.4], foam, n=60, sides=16)
        for k, s in ((0.34, 0.6), (0.45, 0.85), (0.56, 1.05), (0.67, 1.18), (0.78, 1.1), (0.89, 0.85)):
            p, out, fwd = _crest(k, 7.9 - 3.2 * max(0, k - 0.5), -2)
            loft([tuple(p - fwd * 7 * s - out * 2), tuple(p + (out * 2.4 - fwd * 0.5) * s), tuple(p + (fwd * 5.5 + out * 6.0) * s),
                  tuple(p + (fwd * 11.0 + out * 6.4) * s), tuple(p + (fwd * 14.6 + out * 3.4) * s), tuple(p + (fwd * 14.4 - out * 0.8) * s)],
                 [1.0, 4.6 * s, 4.0 * s, 2.8 * s, 1.7 * s, 0.5], [1.0, 4.4 * s, 3.8 * s, 2.7 * s, 1.6 * s, 0.5], foam, n=40, sides=16)
        for k, r in ((0.3, 1.7), (0.4, 2.3), (0.51, 2.9), (0.62, 3.4), (0.73, 3.3), (0.84, 2.8), (0.94, 2.2)):
            ball(r, pearl, at=tuple(_crest(k, 7.2 - 5 * max(0, k - 0.5), -7.5)[0]), detail=4)

        # a gilt scallop with its pearl, where wave and barrel meet
        sx, sz = 3, -17
        for i in range(9):
            a = math.radians(18 + 18 * i)
            ln = 17.5 - 3.0 * abs(math.cos(a))
            loft([(sx, -15.5, sz), (sx + ln * 0.6 * math.cos(a), -19.5, sz + ln * 0.6 * math.sin(a)), (sx + ln * math.cos(a), -17.5, sz + ln * math.sin(a))],
                 [1.2, 2.3, 2.7], [1.6, 2.2, 1.4], foam if i % 2 else brass, n=14, sides=14)
        ball(4.6, pearl, at=(sx, -21, sz + 2.5), detail=4)
        torus(4.9, 1.0, brass, at=(sx, -19, sz + 2.5), rot=(90, 0, 0))
        socket(brass, brass, 9.6, -20, -31)

    # the haft: walnut, a rope grip between brass ferrules, a sapphire in the pommel
    haft(L.worked('#4A2412', '#8E4E24', '#C07A3C', edge='#E8B070', rough=0.36, coat=0.5, grain='z', scale=1.4, strength=0.25), timber, timber, brass, crisscross=False)
    hemp = L.worked('#8A5A24', '#D8A862', '#F4D69C', rough=0.75, coat=0.0, relief='fine', strength=0.3, scale=2.0, wear=0.4, dirt=0.85, reach=2.5)
    rope(helix(z(0), z(-30), 6.6, 8.5), hemp, coil=1.05, strand=1.0, pitch=7.5, n=420)
    L.smooth_lathe([(4.6, z(3)), (8.4, z(6)), (9.4, z(11)), (8.2, z(17)), (5.0, z(20)), (4.2, z(22)), (0.1, z(23))], brass)
    set_stone(4.6, 5.0, sapph, brass, (0, -8.6, z(11.5)), claws=0)
    ball(5.4, pearl, at=(0, 0, z(26.6)), detail=4)
    torus(4.6, 1.2, brass, at=(0, 0, z(22.6)))


def toadstool_body():
    import skins6 as S6
    brass = _workshop_brass()
    red = L.worked('#8C0608', '#B40A08', '#C41008', edge='#FF7A50', rough=0.22, coat=0.6, strength=0.0,
                   wear=0.0, dirt=0.35, soot='#3A0408')
    pale = L.worked('#C88A4C', '#FFD79A', '#FFF0CC', edge='#FFFAEA', rough=0.36, coat=0.6, grain='z', scale=0.8, strength=0.14,
                    soot='#6A3C1C')
    gill = L.worked('#A8703C', '#F2CF98', '#FFEAC4', edge='#FFF8E4', rough=0.4, coat=0.4, strength=0.0, soot='#54290F', dirt=0.95, reach=7)
    pearl = fresnel('#FFEBCB', '#BFE0FF', emit=0.05, rough=0.12, metal_=0.12, blend=0.42, mid='#FFD8CE')
    green = fresnel('#04603A', '#A8FFC8', emit=0.3, mid='#10B468')
    ink = mat('#1E0E08', rough=0.05, coat=1.0)
    L._nodes(pale)[2].inputs['Emission Color'].default_value = lin('#FFC27A')
    L._nodes(pale)[2].inputs['Emission Strength'].default_value = 0.10     # the cap shades it: keep the face readable
    line = mat('#4A2010', rough=0.3, coat=0.7)
    blush = mat('#F0504A', rough=0.15, coat=1.0, emit='#F0504A', strength=0.12)
    moss = (mat('#1E4A12', rough=0.9), mat('#4E9A24', rough=0.7), mat('#9ACB3C', rough=0.7))
    amber = L.worked('#B04404', '#F5831F', '#FFB04A', edge='#FFD898', rough=0.16, coat=0.8, strength=0.0, wear=0.0, dirt=0.0)

    with head(rot=TOAD_TILT):
        surface(40, 96, lambda u, v: (_toad_cap(u * 0.999 + 0.001, v * TAU), None), red, caps=True)
        # the rim: a bevelled brass band with a row of beads
        def rim(profile):
            n = len(profile)
            def fn(u, v):
                a = u * TAU
                dr, dz = profile[int(round(v * n)) % n]
                return (5 + (47 + dr) * math.cos(a), (32 + dr) * math.sin(a), -5 + dz), None
            o = surface(121, n, fn, brass, caps=False)
            b = o.modifiers.new('b', 'BEVEL')
            b.width, b.segments, b.limit_method = 0.35 * U, 3, 'ANGLE'
        rim([(-1.5, 3.4), (0.4, 3.0), (2.4, 0.6), (2.6, -1.6), (0.6, -4.2), (-3, -4.2)])
        for i in range(64):
            a = TAU * i / 64
            ball(0.95, brass, at=(5 + 49.7 * math.cos(a), 34.7 * math.sin(a), -5.4), detail=2)
        # a row of inlaid brass leaves over the rim
        for i in range(34):
            a = PI + PI * (i + 0.5) / 34
            pts = [_spot_frame(_toad_cap, u_, a) for u_ in (0.965, 0.93, 0.885)]
            loft([tuple(p + n * 0.1) for p, n in pts], [0.3, 1.25, 0.12], [0.3, 0.55, 0.12], brass, n=12, sides=10, normal=tuple(pts[1][1]))
        # the gills: carved blades fanning from the stem to the rim
        N = 72
        def under(u, v):
            a = v * TAU
            k = 1 - u
            w = 0.5 + 0.5 * math.cos(a * N)
            zz = -8.2 - 10.5 * u ** 0.8 - 2.6 * w * math.sin(PI * min(1, u * 1.15)) ** 0.6
            return (5 * k + (13 + 33 * k) * math.cos(a), (12 + 19 * k) * math.sin(a), zz), None
        surface(16, N * 8, under, gill, caps=False)
        # pearl spots in brass settings
        for u, a, r in ((0.33, 4.45, 8.4), (0.70, 4.95, 6.6), (0.66, 4.12, 5.6), (0.80, 5.55, 5.2), (0.52, 5.45, 4.6),
                        (0.88, 4.52, 3.4), (0.42, 3.55, 5.0), (0.90, 5.22, 2.6), (0.93, 5.9, 3.0), (0.14, 1.2, 5.2),
                        (0.50, 4.86, 2.2), (0.74, 4.5, 2.0), (0.62, 3.5, 2.6)):
            p, n = _spot_frame(_toad_cap, u, a)
            _facing(lathe([(0.1, r * 0.42), (r * 0.42, r * 0.38), (r * 0.76, r * 0.24), (r * 0.98, 0), (r, -1.4)][::-1], pearl), p + n * 0.5, n)
            _facing(torus(r + 0.35, 0.34 + r * 0.12, brass), p + n * 0.25, n)
        # the striking face, let into the left side
        cyl(16.2, 14, red, at=(-38, 0, 6), rot=(0, 90, 0), bevel=0.5, sides=64)
        torus(16.6, 1.8, brass, at=(-39.5, 0, 6), rot=(0, 90, 0))
        before = set(bpy.context.scene.collection.objects)
        S6.striker(-50.0, 18, brass, green, depth=11)
        jewel(13.2, 13.2, green, at=(-50.1, 0, 0), rot=(0, 0, -90), sides=10, height=0.26)
        turned([o for o in bpy.context.scene.collection.objects if o not in before and o.parent is None], at=(0, 0, 6))
        # the stem: carved pale wood, and its face
        S = L.smooth_lathe([(13.5, -40), (17.2, -36), (18.6, -29), (17.2, -22), (13.6, -15)], pale, sides=96)
        def on(x, zz, lift=0.0):
            # it looks towards the rock, clear of the charm that hangs from the collar
            r = 18.4 - 0.022 * abs(zz + 29) ** 2 + lift
            x -= 5.0
            return (x, -math.sqrt(max(1, r * r - x * x)), zz)
        for s in (-1, 1):
            ex, turn = s * 5.8 - 4.5, s * 20 - 32
            ball(1, ink, at=on(ex, -24.8, -0.7), scale=(2.7, 1.7, 3.5), rot=(0, 0, turn), detail=4)
            torus(1, 0.16, brass, at=on(ex, -24.8, -0.1), rot=(90, 0, turn), scale=(3.0, 3.8, 3.0))
            ball(0.95, glow('#FFFFFF', 3), at=on(ex - 0.9, -23.4, 1.0), detail=3)
            ball(1, blush, at=on(s * 9.2 - 3.9, -30.4, -0.7), scale=(2.7, 1.5, 2.0), rot=(0, 0, s * 34 - 27), detail=4)
            tube([on(ex + s * 2.3, -19.8, 0.2), on(ex + s * 0.2, -18.8, 0.2), on(ex - s * 2.0, -19.7, 0.2)], 0.72, line)
        # the smile sits further round than the eyes: the charm's bracket ends just beside it
        tube([on(x - 7.9, zz + 1.5, 0.1) for x, zz in ((-3.5, -30.8), (-1.8, -33), (0, -33.6), (1.8, -33), (3.5, -30.8))], 0.95, line)
        for s in (-1, 1):
            for i in range(3):      # chip-carved leaves at the sides of the stem
                a = (0.9 if s > 0 else 1.4) + 0.32 * i      # clear of the face, which looks to the left
                r = 17.6 - i * 0.2
                loft([(s * r * math.sin(a), -r * math.cos(a), -37 + i), (s * (r + 1) * math.sin(a), -(r + 1) * math.cos(a), -30), (s * (r - 0.6) * math.sin(a), -(r - 0.6) * math.cos(a), -21)],
                     [0.3, 1.5, 0.2], [0.3, 1.0, 0.2], pale, n=14, sides=10)
        # the brass collar in a ring of moss
        lathe([(9, -46), (12.8, -45), (13.4, -43), (13.4, -40.5), (14.6, -39.5), (14.2, -37.8), (9, -37.6)], brass, sides=72)
        for i in range(16):
            a = TAU * (i + 0.5) / 16
            ball(1.0, brass, at=(13.6 * math.cos(a), 13.6 * math.sin(a), -41.8), detail=2)
        for i, (a, r) in enumerate(((3.5, 3.9), (3.95, 3.2), (5.65, 3.6), (6.05, 4.2), (4.35, 2.2), (5.3, 2.4))):
            _moss_cushion((14.6 * math.cos(a), 14.6 * math.sin(a), -38.2), r, (1.2, 0.8, 0.75), i, moss)
        # the little one beside it
        loft([(17, -10, -40), (24, -12, -36), (27.5, -12.5, -27)], [3.4, 3.0, 2.6], [3.4, 3.0, 2.6], pale, n=20, sides=18)
        lathe([(9.2, 0), (9.0, 1.6), (7.6, 5), (4.6, 7.6), (0.1, 8.6)], amber, at=(28, -12.5, -27.4), sides=48)
        torus(9.2, 0.9, brass, at=(28, -12.5, -27.2))
        lathe([(2.4, -3), (8.8, -0.4), (8.8, 0.2)], gill, at=(28, -12.5, -27.2), sides=48)
        for a, u_, r in ((4.4, 0.62, 1.7), (5.4, 0.7, 1.4), (4.9, 0.25, 1.5), (3.7, 0.75, 1.1)):
            def small(u, b):
                return Vector((28 + 9.0 * math.sin(u * PI / 2) * math.cos(b), -12.5 + 9.0 * math.sin(u * PI / 2) * math.sin(b), -26.6 + 8 * math.cos(u * PI / 2)))
            p, n = _spot_frame(small, u_, a)
            ball(r, pearl, at=tuple(p), detail=3)
        _toad_snail_shell(brass, pearl)
        _moss_cushion((SNAIL[0] + 11, SNAIL[1] + 1, SNAIL[2] - 7.5), 3.4, (1.5, 1, 0.6), 21, moss)
        _moss_cushion((SNAIL[0] - 3, SNAIL[1] - 5, SNAIL[2] - 4.4), 2.0, (1.6, 0.8, 0.6), 22, moss)

    haft(pale, L.leather('#2C6A2E'), L.leather('#F0C878'), brass, top=-52, r=6.0)
    # carved rings where the haft meets the collar, and an acorn of walnut and amber
    lathe([(5.6, z(4)), (8.6, z(6)), (9.3, z(9.6)), (8.4, z(11.4))][::-1], L.worked('#4A2410', '#8A4A20', '#C07A3C', edge='#E8AC6C',
          rough=0.4, coat=0.4, relief='pebble', strength=0.6), sides=48)
    torus(8.7, 0.8, brass, at=(0, 0, z(11.6)))
    lathe([(8.0, z(12)), (7.6, z(16.5)), (4.4, z(21)), (0.6, z(23))][::-1], fresnel('#C05A06', '#FFF0B0', emit=0.35, mid='#FFAA26'), sides=10)


def _spot_frame(point, u, a):
    """The place and the outward direction of a point on a dome given as point(u, a)."""
    p = point(u, a)
    du = point(min(1, u + 0.02), a) - point(max(0.001, u - 0.02), a)
    da = point(u, a + 0.03) - point(u, a - 0.03)
    n = du.cross(da).normalized()
    if n.dot(p - point(1, a) * 0.2) < 0:
        n = -n
    return p, n


def _facing(obj, p, n):
    """Set obj on a surface, its local +Z along the normal."""
    obj.location = Vector(p) * U
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = Vector(n).to_track_quat('Z', 'Y')
    return obj


def _workshop_brass():
    return L.worked('#7A4408', '#F0AE34', '#FFD974', edge='#FFF6CE', metal=1.0, rough=0.2, coat=0.35, soot='#4E2408',
                    strength=0.06, relief='fine')


def _moss_cushion(at, r, sc, seed, mats):
    """A cushion of moss: a dark heart under a coat of little sprigs."""
    R = seeded(seed)
    ball(r * 0.9, mats[0], at=at, scale=sc, detail=3)
    for i in range(int(60 + r * r * 9)):
        d = Vector((R.uniform(-1, 1), R.uniform(-1, 0.4), R.uniform(-0.5, 1))).normalized()
        p = Vector(at) + Vector((d.x * r * sc[0], d.y * r * sc[1], d.z * r * sc[2]))
        k = R.uniform(0.34, 0.62)
        _facing(ball(k, mats[1 if R.random() < 0.6 else 2], scale=(1, 1, 2.1), detail=1), p, d + Vector((0, 0, 0.5)))


TOAD_TILT = (6, -3, 19)
SNAIL = (22, -6, 32.6)      # local to the head: where the snail sits


def _toad_cap(u, a, lift=0.0):
    """The cap: u = 0 at the crown, 1 at the rim."""
    s, c = math.sin(u * PI / 2), math.cos(u * PI / 2)
    r = s ** 0.88
    return Vector((5 + (47 + lift) * r * math.cos(a), (32 + lift) * r * math.sin(a), -5 + (38 + lift) * max(0, c) ** 0.8))


def _toad_snail_shell(brass, pearl):
    """A cabochon shell of blue enamel wound with brass, a ruby at its heart."""
    enamel = vcol(rough=0.1, metal_=0.35, coat=1.0, emit=0.12)
    x, y, zz = SNAIL
    pts = []
    for i in range(70):
        k = i / 69
        a = -0.9 - TAU * 1.75 * k
        r = 7.2 * (1 - k) ** 0.9 + 0.6
        pts.append((x + 1 + r * math.cos(a), y - k * 3.0, zz + 5.6 + r * math.sin(a)))
    loft(pts, [4.7, 3.9, 2.6, 1.6], [4.9, 4.2, 3.2, 2.2], enamel, n=110, sides=20, colors=['#0C4CC8', '#1478EC', '#18B4E8', '#8CF8F0'])
    wire = []
    for i in range(70):
        k = i / 69
        a = -0.9 - TAU * 1.75 * k
        r = 7.2 * (1 - k) ** 0.9 + 0.6
        t = interp([4.9, 4.2, 3.2, 2.2], 70)[i]
        wire.append((x + 1 + r * 1.06 * math.cos(a), y - k * 3.0 - t, zz + 5.6 + r * 1.06 * math.sin(a)))
    tube(wire[2:52], 0.62, brass)
    set_stone(2.1, 2.1, gem('#FF2A48', 0.5), brass, (x + 1, y - 6.6, zz + 5.6), sides=8, claws=0)
    # its foot, lying along the cap
    loft([(x + 15, y, zz - 6.4), (x + 7, y, zz - 3.4), (x - 5, y, zz - 0.8), (x - 11, y, zz + 0.2)], [0.5, 2.4, 2.6, 1.6], [0.5, 2.8, 3.0, 2.0],
         pearl, n=24, sides=16)


def toadstool_snail():
    """The snail's head and neck, drawn behind the body so that the shell and the cap hide its end."""
    brass = _workshop_brass()
    skin_ = L.worked('#D88A5A', '#FFDDB8', '#FFF4E0', rough=0.18, coat=1.0, strength=0.0, wear=0.0, dirt=0.4, soot='#A8582C')
    ink = mat('#1E0E08', rough=0.05, coat=1.0)
    x, y, zz = SNAIL
    with head(rot=TOAD_TILT):
        loft([(x - 1, y, zz + 1), (x - 7.5, y, zz + 2.2), (x - 11.4, y, zz + 6.4), (x - 13.2, y, zz + 10.4)], [3.4, 3.4, 3.2, 3.0], [3.4, 3.4, 3.2, 3.0], skin_, n=26, sides=18)
        ball(3.9, skin_, at=(x - 13.6, y, zz + 11.4), scale=(1.12, 1, 0.95))
        for dx, h in ((-1.8, 4.2), (2.0, 4.8)):
            tube([(x - 13.6 + dx * 0.7, y - 0.5, zz + 14), (x - 13.8 + dx * 1.3, y - 1, zz + 14 + h * 0.5), (x - 14.4 + dx * 1.8, y - 1, zz + 13 + h)], 0.7, brass)
            ball(1.75, ink, at=(x - 14.4 + dx * 1.8, y - 1.2, zz + 13.4 + h), detail=4)
            ball(0.55, glow('#FFFFFF', 3), at=(x - 15.0 + dx * 1.8, y - 2.8, zz + 14.1 + h), detail=2)
        ball(1.0, mat('#F0504A', rough=0.2, coat=1.0), at=(x - 14.6, y - 3.6, zz + 10.2), scale=(1.2, 0.5, 0.8), detail=3)
        tube([(x - 17.0, y - 2.0, zz + 10.0), (x - 15.6, y - 3.4, zz + 9.0), (x - 13.6, y - 3.8, zz + 9.2)], 0.35, mat('#4A2010', rough=0.4))


# ---------------------------------------------------------------- clockwork
def _gear_mats():
    brass = metal('#F2C056', 0.2, 'brushed', 0.1, coat=0.45)
    copper = metal('#E4845A', 0.22, coat=0.4)
    pale = metal('#FFE3A0', 0.12, coat=0.6)
    steel = metal('#C4CEE0', 0.18, coat=0.4)
    ruby = gem('#FF1E3C', 0.6)
    return brass, copper, pale, steel, ruby


def skeleton_gear(r, teeth, depth, body, hub, jewel_, spokes=5):
    """A spoked clock wheel, face-on, centred on the origin of the render frame."""
    outer, inner = [], []
    for i in range(teeth):
        a = TAU * i / teeth
        for f, k in ((0.0, 0.82), (0.2, 1.0), (0.46, 1.0), (0.66, 0.82)):
            b = a + f * TAU / teeth
            outer.append((r * k * math.cos(b), r * k * math.sin(b)))
            inner.append((r * 0.62 * math.cos(b), r * 0.62 * math.sin(b)))
    ring_plate(outer, inner, depth, body)
    torus(r * 0.71, r * 0.035, hub, at=(0, -depth / 2, 0), rot=(90, 0, 0))
    for i in range(spokes):
        a = TAU * i / spokes + 0.3
        loft([(0, 0, 0), (r * 0.34 * math.cos(a + 0.2), 0, r * 0.34 * math.sin(a + 0.2)),
              (r * 0.66 * math.cos(a), 0, r * 0.66 * math.sin(a))], [r * 0.12, r * 0.08, r * 0.11],
             [depth * 0.4] * 3, body, n=14, sides=12)
    cyl(r * 0.22, depth * 1.4, hub, rot=(90, 0, 0), bevel=1.0)
    ball(r * 0.1, jewel_, at=(0, -depth * 0.8, 0), scale=(1, 0.6, 1), detail=3)


def clockwork_gear():
    brass, copper, pale, steel, ruby = _gear_mats()
    skeleton_gear(21, 14, 5, brass, pale, ruby)


def clockwork_cog():
    brass, copper, pale, steel, ruby = _gear_mats()
    skeleton_gear(14, 10, 5, copper, pale, gem('#18E0C8', 0.6), spokes=4)


def clockwork_key():
    brass, copper, pale, steel, ruby = _gear_mats()
    cyl(3.0, 16, steel, at=(0, 0, -5), bevel=0.8)
    torus(3.4, 1.2, brass, at=(0, 0, -10))
    torus(3.4, 1.2, brass, at=(0, 0, 2))
    for s in (-1, 1):
        torus(8.0, 2.8, pale, at=(s * 9.6, 0, 9), rot=(90, 0, 0), scale=(1.15, 1.0, 1))
        ball(2.4, ruby, at=(s * 19.4, -0.5, 9), detail=3)
    ball(4.6, brass, at=(0, 0, 8))


def clockwork_hands():
    brass, copper, pale, steel, ruby = _gear_mats()
    ink = metal('#2A3470', 0.15, coat=0.8)
    plate([(-1.7, -4), (1.7, -4), (1.1, 9), (3.4, 11), (0, 16.5), (-3.4, 11), (-1.1, 9)], 1.6, ink, bevel=0.6)
    plate([(-1.3, -1.3), (6.5, -1.0), (7.8, -2.6), (11.5, 0), (7.8, 2.6), (6.5, 1.0), (-1.3, 1.3)], 1.6, ink,
          at=(0, -1.2, 0), bevel=0.6)
    ball(2.6, pale, at=(0, -2.2, 0), scale=(1, 0.7, 1), detail=3)


def clockwork_body():
    brass, copper, pale, steel, ruby = _gear_mats()
    walnut = grain('#2A1208', '#66301A', '#A0582C', axis='x', scale=1.5, rough=0.2, coat=0.8, bump=0.2)
    dial = mat('#FFF2D0', rough=0.25, coat=1.0, emit='#FFD888', strength=0.35)
    ink = mat('#3A2414', rough=0.4)
    crystal_ = gem('#2FD8FF', 1.1)

    with head(rot=(10, 0, 18)):
        # the turned walnut barrel of the gavel
        along_x(lathe([(21, -32), (23.5, -26), (19.5, -17), (21, 0), (19.5, 17), (23.5, 26), (21, 32)], walnut, sides=72))
        for s in (-1, 1):
            bar(s * 35, 26.5, 8, brass, bevel=2.6)
            along_x(lathe([(25, -5), (23, -1), (24.6, 3), (22, 6)], walnut, sides=72)).location = V(s * 42.5, 0, 0)
            bar(s * 46.5, 22.5, 5, brass, bevel=2.0)
            torus(26.2, 1.1, pale, at=(s * 31.4, 0, 0), rot=(0, 90, 0))
            torus(26.2, 1.1, pale, at=(s * 38.8, 0, 0), rot=(0, 90, 0))
            for i in range(10):
                a = TAU * i / 10 + 0.15
                ball(1.6, pale, at=(s * 35, 26.6 * math.cos(a), 26.6 * math.sin(a)), detail=3)
            torus(15, 1.3, copper, at=(s * 49.2, 0, 0), rot=(0, 90, 0))
            ball(6, ruby if s > 0 else brass, at=(s * 49, 0, 0), scale=(0.5, 1, 1))
        # the clock case standing proud of the barrel
        cyl(24, 12, brass, at=(0, -18, 2), rot=(90, 0, 0), bevel=3)
        cyl(19.2, 3, dial, at=(0, -24, 2), rot=(90, 0, 0), bevel=0.6)
        torus(21.6, 3.0, pale, at=(0, -25, 2), rot=(90, 0, 0))
        torus(18.6, 0.7, copper, at=(0, -26, 2), rot=(90, 0, 0))
        for i in range(12):
            a = TAU * i / 12
            big = i % 3 == 0
            c, s = math.cos(a), math.sin(a)
            tube([(c * (13.6 if big else 15.2), -26, 2 + s * (13.6 if big else 15.2)), (c * 17.2, -26, 2 + s * 17.2)],
                 1.15 if big else 0.6, ink)
        for i in range(16):
            a = TAU * i / 16 + PI / 16
            ball(1.25, copper, at=(21.6 * math.cos(a), -27.6, 2 + 21.6 * math.sin(a)), detail=2)
        # balance-wheel window below the dial: the glow that keeps it ticking
        for s in (-1, 1):
            tube([(s * 22, -20, -6), (s * 29, -23, -2), (s * 29, -22.5, 9), (s * 22, -20, 13)], 1.6, copper)
            ball(3.6, crystal_, at=(s * 29, -23.5, 3.5), scale=(1, 0.8, 1.3))
        # the mount for the winding key
        lathe([(11, 17), (9, 24), (6, 27), (4.6, 30)], brass, sides=48)
        torus(9.6, 1.4, pale, at=(0, 0, 23))
        # piping: a little escapement arm and steam valve
        tube([(12, 4, 20), (22, 4, 34), (33, 4, 31), (34, 4, 24)], 2.6, copper)
        ball(3.8, pale, at=(22, 3, 35), detail=3)
        socket(brass, pale, 11, -17, -29)

    haft(grain('#2A1208', '#66301A', '#A0582C', axis='z', scale=1.4, rough=0.2, coat=0.8), leather('#5A1E14'),
         metal('#FFD070', 0.2), brass)
    tube(helix(z(-34), z(-60), 5.9, 3.4), 0.95, pale)
    for y in (-44, -53):
        torus(6.2, 1.1, copper, at=(0, 0, z(y)))
    # a pocket-watch pommel
    cyl(9.6, 8, brass, at=(0, 0, z(13)), rot=(90, 0, 0), bevel=2.4)
    torus(8.2, 1.4, pale, at=(0, -4.4, z(13)), rot=(90, 0, 0))
    cyl(7, 1.4, dial, at=(0, -4.2, z(13)), rot=(90, 0, 0), bevel=0.3)
    tube([(0, -5.6, z(8.5)), (0, -5.6, z(13)), (3.4, -5.6, z(14.5))], 0.7, ink, smooth=False)
    ball(2.6, pale, at=(0, 0, z(24)))


def frostpine_body():
    import skins6 as S6
    _BAUBLES.clear()
    brass = _workshop_brass()
    steel = L.worked('#39506E', '#A9C2DE', '#E2F0FF', edge='#FFFFFF', metal=1.0, rough=0.2, coat=0.4, soot='#16283C', strength=0.05, relief='fine')
    bark = L.worked('#24120A', '#5C3218', '#8E5830', edge='#C08A54', rough=0.6, coat=0.15, grain='x', scale=1.3, strength=0.7, dirt=0.9, reach=4,
                    soot='#120804')
    ice = fresnel('#0E5CC8', '#E8FAFF', emit=0.36, mid='#38ACF4', metal_=0.25)
    ice_l = fresnel('#58BCF8', '#FFFFFF', emit=0.5, mid='#A8E4FF')
    snow = noisy(mat('#F4F9FF', rough=0.5, coat=0.35, emit='#B8D8FF', strength=0.14), [(0.35, '#D8E9FC'), (0.6, '#FFFFFF')], scale=5, bump=0.25)
    glint = glow('#FFFFFF', 2.4)
    boughs = vcol(rough=0.34, coat=0.7, emit=0.04)
    gems = {'ruby': fresnel('#C00A20', '#FFD0C8', emit=0.45, mid='#FF3040'), 'amber': fresnel('#D86A04', '#FFF6C0', emit=0.5, mid='#FFB420'),
            'sky': fresnel('#0A62D0', '#F0FFFF', emit=0.45, mid='#38B8FF')}

    with head(rot=PINE_TILT):
        # the log, with plates of real bark
        def log(u, v):
            x = -36 + 72 * u
            a = v * TAU
            q = Vector((x * 0.055, math.cos(a) * 3.2, math.sin(a) * 3.2))
            crack = abs(noise.noise(q * 1.5)) + 0.5 * abs(noise.noise(q * 3.1 + Vector((4, 1, 7))))
            r = 16.8 + 3.0 * min(1, crack * 3.4) + 0.8 * noise.noise(q * 0.7)
            return (x, r * math.cos(a), r * math.sin(a) - 3), None
        surface(150, 220, log, bark, caps=True)
        # a sawn knot
        lathe([(0.1, 1.6), (2.8, 1.5), (3.0, 0.8), (3.6, 1.4), (4.6, 0.8), (5.2, -1)][::-1], L.worked('#7A4420', '#D89C5C', '#F4CC90', rough=0.4, grain='z', rings=True, coat=0.3),
              at=(-20, -18.6, -2), rot=(84, 0, -8))
        for x, w in ((-28, 4.6), (28, 4.6)):
            cyl(21.4, w, brass, at=(x, 0, -3), rot=(0, 90, 0), bevel=0.8, sides=72)
            for s in (-1, 1):
                torus(21.4, 0.8, brass, at=(x + s * w / 2, 0, -3), rot=(0, 90, 0))
            for i in range(14):
                a = TAU * i / 14
                ball(1.15, steel, at=(x, 21.6 * math.cos(a), -3 + 21.6 * math.sin(a)), detail=2)
        # the striking face: a brass cap with a cut block of ice
        before = set(bpy.context.scene.collection.objects)
        S6.striker(-44.2, 21.6, brass, ice, depth=11.4, facets=10)
        jewel(16, 16, ice, at=(-44.3, 0, 0), rot=(0, 0, -90), sides=10, height=0.26)
        # and a cluster of cut ice at the other end
        cyl(20.4, 5, brass, at=(36, 0, 0), rot=(0, 90, 0), bevel=1.2, sides=72)
        torus(17, 1.4, brass, at=(38.6, 0, 0), rot=(0, 90, 0))
        crystal(20, 10, ice, at=(34, -4, 2), rot=(0, 84, 8), tip=0.55)
        for x_, a, ln, r, m_ in ((35, 0.2, 12, 5.4, ice), (35, 1.2, 15, 5.6, ice_l), (35, 2.2, 10, 5, ice), (35, 3.3, 14, 5.6, ice_l), (35, 4.1, 13, 5.2, ice_l), (35, 5.0, 16, 5.8, ice), (35, 5.8, 11, 4.6, ice_l)):
            crystal(ln, r, m_, at=(x_, 11.5 * math.cos(a), 11.5 * math.sin(a)), rot=(0, 90 - 26 * math.sin(a), 26 * math.cos(a)), tip=0.6)
        turned([o for o in bpy.context.scene.collection.objects if o not in before and o.parent is None], at=(0, 0, -3))

        # the medal: a flake of ice on steel blue
        cyl(12.4, 3, L.enamel('#1258A8'), at=(2, -20.6, -3), rot=(90, 0, 0), sides=64)
        torus(12.6, 1.5, brass, at=(2, -21.6, -3), rot=(90, 0, 0))
        for i in range(6):
            a = TAU * i / 6 + PI / 2
            c, s = math.cos(a), math.sin(a)
            tube([(2, -23, -3), (2 + 9.6 * c, -23, -3 + 9.6 * s)], 0.95, ice_l)
            for t, ln in ((5.0, 3.6), (7.6, 2.4)):
                for side in (-1, 1):
                    b = a + side * 0.9
                    tube([(2 + t * c, -23, -3 + t * s), (2 + t * c + ln * math.cos(b), -23, -3 + t * s + ln * math.sin(b))], 0.62, ice_l)
        set_stone(2.9, 2.9, gem('#2FA8FF', 0.7), brass, (2, -24, -3), sides=6, claws=0)

        # the pine: rows of carved boughs
        cx, cy = 3, -1
        cyl(4.6, 10, bark, at=(cx, cy, 18), bevel=1)
        green = ['#06382C', '#0C5A44', '#1A8662', '#52C49A']
        lathe([(15, 21), (10, 32), (6, 45), (1, 58)], mat('#052A20', rough=0.8), at=(cx, cy, 0))
        rows = ((22, 26, 13, 15), (30, 21.5, 12, 14), (38, 17, 10, 12.5), (45.5, 12.5, 9, 11), (52, 8, 7, 9))
        for ri, (base, r, n, ln) in enumerate(rows):
            for i in range(n):
                a = TAU * (i + 0.5 * (ri % 2)) / n + 0.13
                o = Vector((math.cos(a), math.sin(a) * 0.72, 0))
                root = Vector((cx, cy, base + ln * 0.62)) + o * (r * 0.2)
                tip = Vector((cx, cy, base - 3.4)) + o * r
                S6.feather(root, tip, r * 0.27 + 0.6, green, boughs, normal=(o.x, o.y, 1.0), lift=2.4, barbs=7, n=20, m=9)
                if o.y < 0.35:
                    m1, m2, m3 = (root.lerp(tip, k) for k in (0.48, 0.76, 0.99))
                    up = Vector((o.x * 1.2, o.y * 1.6, 2.6))
                    loft([tuple(m1 + up * 1.1), tuple(m2 + up * 1.0), tuple(m3 + up * 0.75)], [0.3, r * 0.105 + 0.9, 0.7], [0.3, 1.5, 0.6], snow, n=14, sides=10,
                         normal=(o.x, o.y, 1))
        # cut glass baubles on the bough tips
        for k, (name, x, y, zz, r) in enumerate((('ruby', -10, -21, 21, 3.8), ('amber', 5, -22, 22.5, 4.0), ('sky', 19, -16, 23, 3.5), ('amber', -6, -18, 32, 3.4),
                                        ('ruby', 9, -17, 34, 3.4), ('sky', -0.5, -14, 42.5, 3.1), ('sky', -18, -10, 26.5, 2.9), ('ruby', 6.5, -10, 49.5, 2.7))):
            _bauble(f'{k}{name}', (x, y, zz), r, gems[name], brass)
        # the star
        plate(star_outline(8.6, 4.0), 2.6, brass, at=(cx, cy - 1, 61), bevel=0.7)
        set_stone(2.7, 2.7, gem('#A8ECFF', 1.2), brass, (cx, cy - 3, 61), sides=8, claws=0)

        for i, (x, y, zz, sx, sy, sz) in enumerate(((-17, -4, 15.5, 11, 12, 4.6), (-4, -9, 16.5, 10, 9, 4.0), (12, -9, 16.6, 12, 9, 4.2), (20, -3, 15.8, 6, 11, 3.8), (-38, -3, 18.6, 8, 13, 4.6), (32, -3, 18.6, 10, 13, 4.8),
                                                        (-30, -13, 14.6, 5, 5, 4.2), (8, -14.6, 13.0, 11, 5.4, 4.8), (16.5, -15.2, 11.4, 6, 4.4, 5.2), (27, -14, 12.4, 6, 5, 5.6), (-9, -15, 12.8, 5, 5, 3.4))):
            _snowdrift((x, y, zz), (sx, sy, sz), i + 2, snow, glint)
        # holly in enamel, with ruby berries
        leaf = L.worked('#0A4A24', '#14843E', '#3CC468', edge='#C8FFD0', rough=0.14, coat=1.0, strength=0.0)
        for ang, y in ((2.75, -19), (1.95, -18), (0.75, -18)):
            d = Vector((math.cos(ang), 0, math.sin(ang)))
            b = Vector((-21, y, 16))
            loft([tuple(b), tuple(b + d * 6 + Vector((0, -1.4, 0))), tuple(b + d * 12)], [0.6, 4.0, 0.3], [0.5, 0.9, 0.3], leaf, n=26, sides=14, power=1.4,
                 cross=lambda u, a: (1 + 0.26 * abs(math.sin(u * 12)), 1))
            tube([tuple(b + Vector((0, -1, 0))), tuple(b + d * 6 + Vector((0, -2.4, 0))), tuple(b + d * 10.4 + Vector((0, -0.6, 0)))], 0.35, brass)
        for x, zz in ((-23.4, 15.4), (-18.4, 14.8), (-20.8, 19)):
            ball(2.7, gems['ruby'], at=(x, -21.4, zz), detail=4)
        # chimes of cut ice hang from brass under the bands
        for x, ln, r in ((-41, 17, 3.2), (-33.5, 27, 4.4), (-26, 20, 3.6), (-19, 13, 2.8), (19, 14, 2.8), (26, 22, 3.7), (33.5, 28, 4.5), (41, 16, 3.2)):
            top = -24.6 if abs(x) < 40 else -23
            ball(1.5, brass, at=(x, -6, top + 0.4), detail=3)
            lathe([(0.8, 0), (r * 0.8, -1.4), (r * 0.86, -3.6)], brass, at=(x, -6, top), sides=24)
            lathe([(r * 0.72, -3), (r, -ln * 0.42), (r * 0.62, -ln * 0.68), (0.05, -ln)], ice_l if ln > 21 or ln < 15 else ice, at=(x, -6, top), sides=6).data.polygons.foreach_set('use_smooth', [False] * 20)
        socket(steel, brass, 9.6, -21, -34)

    haft(_dark_walnut(), L.leather('#20508C'), L.leather('#D8E8F8'), brass, top=-48, r=5.8)
    lathe([(5, z(4)), (8.8, z(7)), (9, z(10)), (6.4, z(13))][::-1], brass)
    torus(9.1, 0.8, steel, at=(0, 0, z(8.5)))
    lathe([(4.8, z(12)), (7, z(18)), (0.05, z(31))][::-1], ice, sides=6).data.polygons.foreach_set('use_smooth', [False] * 14)


_BAUBLES = {}     # where they hang, for the lights in src/vault/skins/frostpine.ts
PINE_TILT = (8, 0, 18)


def _snowdrift(at, sc, seed, snow, glint):
    """Packed snow with a few crystals that catch the light."""
    rock(sc[0], sc[1], sc[2], snow, at=at, amp=0.1, freq=1.4, seed=seed, detail=5)
    R = seeded(seed)
    for i in range(int(sc[0] * 1.7)):
        d = Vector((R.uniform(-1, 1), R.uniform(-1, -0.1), R.uniform(0.1, 1))).normalized()
        ball(R.uniform(0.3, 0.6), glint, at=(at[0] + d.x * sc[0], at[1] + d.y * sc[1], at[2] + d.z * sc[2]), detail=1)


def _bauble(name, at, r, stone, trim):
    """A cut glass ball on a brass cap."""
    ball(r, stone, at=at, detail=2).data.polygons.foreach_set('use_smooth', [False] * 320)
    torus(r * 1.0, r * 0.13, trim, at=at)
    cyl(r * 0.42, r * 0.5, trim, at=(at[0], at[1], at[2] + r * 1.08), bevel=0.2, sides=20)
    torus(r * 0.3, r * 0.1, trim, at=(at[0], at[1], at[2] + r * 1.6), rot=(90, 0, 0))
    e = link(bpy.data.objects.new(name, None))
    e.location = V(*at)
    _BAUBLES[name] = e


def _dark_walnut():
    return L.worked('#2E140A', '#6E3818', '#A46432', edge='#D8965A', rough=0.36, coat=0.5, grain='z', strength=0.25)


# ====================================================================== EPIC
def _ame():
    stones = [gem('#8A2CFF', 0.42), gem('#B44CFF', 0.6), gem('#6418D8', 0.3), gem('#E078FF', 0.85), gem('#4A10A8', 0.3)]
    silver = metal('#E8ECFA', 0.11, coat=0.6)
    silver_d = metal('#8890B0', 0.3, 'hammered', 0.25)
    return stones, silver, silver_d


def heart_xz(t, k=1.0):
    x = 16 * math.sin(t) ** 3
    zz = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
    return x * 2.85 * k, (zz + 2.4) * 2.5 * k


def amethyst_head():
    stones, silver, silver_d = _ame()
    R = seeded(17)
    shell = vcol(rough=0.58, metal_=0.05, coat=0.1, emit=0.015, bump=1.0, bump_scale=7)
    inner = vcol(rough=0.12, metal_=0.4, coat=0.8, emit=0.55)

    with head(rot=(6, -6, 8)):
        # the broken rock: rings from the back of the stone, round the rim, down into the hollow
        prof = [(0.05, 19, '#120A18'), (0.55, 17.5, '#1C1024'), (0.86, 12, '#2C1C34'), (1.04, 2, '#140A1C'),
                (1.07, -7, '#2E1E36'), (1.02, -13, '#180E20'), (0.95, -15.5, '#4A3060'), (0.92, -16, '#FFFCFF'), (0.86, -16, '#B8A8E8'),
                (0.8, -16.5, '#F0E4FF'), (0.73, -14, '#9050E0'), (0.64, -7, '#5A18B0'), (0.4, -3, '#3A0C80'),
                (0.05, -2, '#2A0860')]
        nu = len(prof) * 4
        ks = interp([p[0] for p in prof], nu)
        ys = interp([p[1] for p in prof], nu)
        cs = ramp([p[2] for p in prof], nu)

        def geode(u, v):
            i = min(nu - 1, int(round(u * (nu - 1))))
            t = v * TAU
            x, zz = heart_xz(t, ks[i])
            rough_ = 1.0 if ys[i] > -15 else 0.25
            n = noise.noise(Vector((x * 0.08, ys[i] * 0.1, zz * 0.08)))
            n2 = noise.noise(Vector((x * 0.21, ys[i] * 0.2, zz * 0.21)))
            k = 1 + (n * 0.11 + n2 * 0.09) * rough_
            return (x * k, ys[i] + n2 * 2.4 * rough_, zz * k), cs[i]

        surface(nu, 120, geode, shell, caps=True)
        # the druse lining the hollow
        for i in range(150):
            t = R.uniform(0, TAU)
            k = R.uniform(0.18, 0.7)
            x, zz = heart_xz(t, k)
            ln = R.uniform(5.5, 10) * (1.25 - k * 0.6)
            d = Vector((-x * 0.012 * R.uniform(0.4, 1.6), -1, -zz * 0.012 * R.uniform(0.4, 1.6))).normalized()
            o = crystal(ln, R.uniform(2.4, 4.0), stones[R.randrange(4)], at=(x, -3 - (k - 0.3) * 8, zz), tip=0.55)
            o.rotation_mode = 'QUATERNION'
            o.rotation_quaternion = d.to_track_quat('Z', 'Y')
        # the living cluster at the centre
        for i, (a, tilt_, ln, r) in enumerate(((1.57, 0.02, 24, 6.4), (2.5, 0.62, 19, 5.2), (0.6, 0.62, 18, 5.0),
                                              (3.55, 0.7, 14, 4.4), (5.8, 0.68, 15, 4.4), (4.7, 0.6, 13, 4.0))):
            d = Vector((math.cos(a) * tilt_, -1 + tilt_ * 0.45, math.sin(a) * tilt_ + 0.14)).normalized()
            o = crystal(ln, r, stones[3 if i == 0 else i % 3], at=(math.cos(a) * 2, -6, math.sin(a) * 2 - 1), tip=0.42)
            o.rotation_mode = 'QUATERNION'
            o.rotation_quaternion = d.to_track_quat('Z', 'Y')
        # great points erupting from the back and crown
        for x, zz, a, ln, r, s in ((25, 24, 36, 34, 8.5, 1), (35, 12, 62, 27, 7, 0), (14, 29, 14, 24, 6.4, 2),
                                   (38, -2, 92, 22, 6, 1), (-24, 26, -30, 25, 6.4, 0), (-13, 29, -10, 17, 5, 3),
                                   (31, 19, 48, 20, 5, 3)):
            crystal(ln, r, stones[s], at=(x, 8, zz), rot=(R.uniform(-8, 8), a, 0), tip=0.38)
            crystal(ln * 0.55, r * 0.6, stones[(s + 1) % 4], at=(x + 6 * math.cos(math.radians(a)), 3, zz - 4),
                    rot=(0, a + 22, 0), tip=0.45)
        # striking face: a silver cap over the left lobe
        with_face = [(-46.0, 3, 14.5)]
        for x, zz, r in with_face:
            bar(x + 4, r, 9, silver_d, bevel=2.2, zz=zz)
            bar(x - 1.5, r - 2, 4, silver, bevel=1.4, zz=zz)
            torus(r - 1.6, 1.3, silver, at=(x + 4, 0, zz), rot=(0, 90, 0))
            for i in range(6):
                a = TAU * i / 6
                crystal(7, 2.6, stones[3], at=(x - 3, 6.5 * math.cos(a), zz + 6.5 * math.sin(a)), rot=(0, -90, 0), tip=0.7)
            ball(4.4, stones[3], at=(x - 4, 0, zz), scale=(0.7, 1, 1), detail=1)
        # silver wings of filigree gripping the point of the heart
        for s in (-1, 1):
            tube([(0, -15, -33), (s * 11, -18, -25), (s * 23, -19, -17), (s * 35, -16, -4), (s * 37, -13, 6)], 2.3, silver,
                 radii=[1.35, 1.2, 1.0, 0.75, 0.35])
            scroll(s * 27, -22, 6.6, 1.3, silver, depth=-16, radius=1.25, phase=PI / 2, hand=s)
            tube([(s * 11, -18, -25), (s * 18, -18, -29), (s * 26, -16, -28)], 1.3, silver, radii=[1, 0.8, 0.5])
            for j in range(3):
                p = ((s * 15, -19.6, -22), (s * 24, -20.4, -15), (s * 32, -18, -6))[j]
                crystal(8 - j, 2.3, stones[1], at=p, rot=(0, s * (48 + j * 14), 0), tip=0.6)
        set_stone(6.4, 6.8, gem('#FF5CF0', 0.9), silver, (0, -19, -30), sides=8, claws=4)
        socket(silver_d, silver, 10.5, -28, -38)


def amethyst_haft():
    stones, silver, silver_d = _ame()
    haft(silver, leather('#3C1470'), leather('#D8B8FF'), silver, top=-60)
    tube(helix(z(-35), z(-52), 6.0, 1.7), 1.1, silver_d)
    for ph in (0.4, PI + 0.4):
        tube(helix(z(-35), z(-52), 6.6, 1.5, phase=ph), 0.75, stones[3])
    for s in (-1, 1):
        tube([(s * 3, -4, z(-36)), (s * 11, -5, z(-44)), (s * 13, -5, z(-53))], 1.5, silver, radii=[1.2, 1.0, 0.5])
        crystal(9, 2.6, stones[1], at=(s * 13, -5, z(-52)), rot=(0, s * 14, 0), tip=0.6)
    lathe([(4.6, z(4)), (9.0, z(8)), (8.6, z(11))], silver)
    for i in range(5):
        a = TAU * i / 5 + 0.2
        tube([(7 * math.cos(a), 7 * math.sin(a), z(10)), (9 * math.cos(a), 9 * math.sin(a), z(15)),
              (5 * math.cos(a), 5 * math.sin(a), z(21))], 1.2, silver, radii=[1.1, 0.9, 0.4])
    crystal(22, 6.2, stones[1], at=(0, 0, z(9)), rot=(180, 0, 0), tip=0.45)


def amethyst_shard():
    stones, silver, silver_d = _ame()
    g = [crystal(10, 4.4, stones[1], at=(0, 0, 0), tip=0.5), crystal(10, 4.4, stones[3], at=(0, 0, 0), rot=(180, 0, 0), tip=0.7)]
    group(g, at=(0, 0, 0), rot=(0, 24, 0))


def _koi_mats():
    skin = vcol(rough=0.18, metal_=0.35, coat=1.0, emit=0.22, bump=0.25, bump_scale=3.4)
    fin = vcol(rough=0.2, metal_=0.3, coat=1.0, emit=0.16)
    return skin, fin


def _koi(cols, fin_cols, patches=None):
    """A koi seen from above, swimming towards +x, centred on the render origin."""
    skin, fin = _koi_mats()
    eye = mat('#1A0E0A', rough=0.1, coat=1.0)
    body = [(22, 0, 0), (17, 0, 0), (8, 0, 0), (-3, 0, 0), (-12, 0, 0), (-19, 0, 0)]
    trunk = loft(body, [2.6, 6.4, 8.2, 6.8, 3.8, 1.9], [2.6, 6.0, 7.4, 6.0, 3.6, 1.9], skin, n=60, sides=40,
                 normal=(0, -1, 0), colors=cols)
    if patches:
        col = trunk.data.color_attributes['col']
        for i, v in enumerate(trunk.data.vertices):
            for x, zz, rx, rz_, hex_ in patches:
                wob = 1 + 0.35 * noise.noise(Vector((v.co.x / U * 0.3, v.co.z / U * 0.3, 2.0)))
                if ((v.co.x / U - x) / rx) ** 2 + ((v.co.z / U - zz) / rz_) ** 2 < wob:
                    col.data[i].color = lin(hex_)
    for s in (-1, 1):
        loft([(-17, 0, 0), (-24, 0, s * 4.6), (-31, 0, s * 9.5), (-34, 0, s * 12)], [1.6, 4.6, 4.0, 0.3],
             [1.4, 0.9, 0.5, 0.3], fin, n=20, sides=12, power=1.5, colors=fin_cols,
             cross=lambda u, a: (1 + 0.16 * math.sin(u * 26), 1))
        loft([(10, 0, s * 6.6), (4, 0, s * 13), (-3, 0, s * 15.5)], [1.6, 4.0, 0.3], [1.0, 0.6, 0.2], fin, n=16,
             sides=10, power=1.6, colors=fin_cols)
        loft([(-6, 0, s * 4.6), (-11, 0, s * 8.4), (-15, 0, s * 9.4)], [1.2, 2.4, 0.2], [0.8, 0.5, 0.2], fin, n=10,
             sides=8, power=1.6, colors=fin_cols)
        ball(1.9, eye, at=(16.4, -5.0, s * 3.4), detail=3)
        ball(0.6, mat('#FFFFFF', rough=0.1, emit='#FFFFFF', strength=1.0), at=(17.2, -6.7, s * 3.0), detail=2)
        tube([(20.5, -2, s * 2), (23.6, -2, s * 4.6), (22.6, -2, s * 7.4)], 0.55,
             mat('#FFD060', rough=0.3, emit='#FFB020', strength=0.6), radii=[1, 0.8, 0.4])
    loft([(6, -7.4, 0), (-2, -8, 0), (-10, -4.6, 0)], [0.6, 1.3, 0.2], [1.2, 2.2, 0.4], fin, n=14, sides=8,
         colors=fin_cols)


def koilantern_koi():
    _koi(['#FFD040', '#FF8A08', '#F44E00', '#FF6A04', '#D83800'], ['#FF6A00', '#FF9A10', '#FFD860'])


def koilantern_koi2():
    _koi(['#FFFDF4', '#FFF4DC', '#FFFAEC', '#FFE8B0', '#FFD060'], ['#FF9028', '#FFC870', '#FFF0D0'],
         patches=((12, 0.5, 5.2, 4.8, '#FF6A14'), (-1, 1.4, 6.0, 5.2, '#FF8A10'), (-11, -0.6, 3.4, 2.6, '#FF6A14')))


def _lantern_mats():
    goldm = gold(0.16, '#FFC850')
    lacquer = mat('#B8141E', rough=0.1, coat=1.0, emit='#80080C', strength=0.18)
    black = mat('#2A0E14', rough=0.12, coat=1.0)
    silk = noisy(mat('#E81C30', rough=0.5), [(0.4, '#C00C24'), (0.6, '#FF3A3A')], scale=3, stretch=(6, 6, 0.3))
    jade = gem('#20D8A8', 0.4)
    return goldm, lacquer, black, silk, jade


def koilantern_head():
    goldm, lacquer, black, silk, jade = _lantern_mats()
    paper = vcol(rough=0.6, coat=0.15, emit=1.05, bump=0.08, bump_scale=20)

    with head(rot=(8, 0, 12)):
        # paper globe, lit from within: brightest in the belly
        cols = ramp(['#B80C18', '#E8301C', '#FF7818', '#FFC040', '#FFEA98', '#FFC040', '#FF7818', '#E8301C', '#B80C18'],
                    41)

        def globe(u, v):
            a = v * TAU
            zz = -27 + 54 * u
            k = math.sqrt(max(0.0, 1 - (zz / 33) ** 2))
            rib = 1 + 0.035 * abs(math.sin(a * 8)) + 0.014 * abs(math.sin(u * PI * 11))
            c = cols[int(u * 40)]
            shade = 0.82 + 0.18 * abs(math.sin(a * 8))
            return (36 * k * rib * math.cos(a), 31 * k * rib * math.sin(a), zz), (c[0] * shade, c[1] * shade, c[2] * shade, 1)

        surface(41, 96, globe, paper, caps=True)
        for i in range(16):
            a = TAU * i / 16
            pts = []
            for j in range(9):
                zz = -27 + 54 * j / 8
                k = math.sqrt(max(0.0, 1 - (zz / 33) ** 2))
                pts.append((36.4 * k * math.cos(a), 31.4 * k * math.sin(a), zz))
            tube(pts, 0.7, goldm)
        # painted blossoms
        petal = mat('#FFFFFF', rough=0.4, emit='#FFD8E4', strength=0.9)
        heart_ = mat('#FFB020', rough=0.4, emit='#FF9000', strength=0.8)
        for x, zz, r in ((-14, 5, 5.0), (11, -9, 3.9), (16, 11, 3.0), (-4, -15, 2.6)):
            k = math.sqrt(max(0.05, 1 - (x / 36) ** 2 - (zz / 33) ** 2))
            y = -31.6 * k - 0.6
            for i in range(5):
                a = TAU * i / 5 + x
                loft([(x, y, zz), (x + r * math.cos(a), y - 0.3, zz + r * math.sin(a))], [r * 0.2, r * 0.46],
                     [0.6, 0.5], petal, n=6, sides=10, power=0.8)
            ball(r * 0.24, heart_, at=(x, y - 0.9, zz), detail=2)
        tube([(-22, -25, -5), (-18, -28.6, 0), (-14, -30.8, 4)], 0.6, mat('#7A2410', rough=0.5), radii=[0.4, 1, 0.7])
        # gilded collars
        for s in (-1, 1):
            zc = s * 28
            lathe([(19, -4), (23, -2.6), (23, 2.6), (19, 4)], black, at=(0, 0, zc), sides=64)
            torus(23, 1.4, goldm, at=(0, 0, zc + 3))
            torus(23, 1.4, goldm, at=(0, 0, zc - 3))
            for i in range(14):
                a = TAU * i / 14
                ball(1.3, goldm, at=(23.3 * math.cos(a), 23.3 * math.sin(a), zc), detail=2)
        # the pagoda roof with upturned eaves
        def roof(base, r, h, sides=6):
            def fn(u, v):
                a = v * TAU
                corner = max(0.0, math.cos((a - PI / 2) * sides)) ** 4
                rr = 4 + (r - 4) * u ** 1.25 * (1 + 0.2 * corner * u)
                zz = base + h * (1 - u) ** 1.7 + 6.5 * corner * u ** 4
                return (rr * math.cos(a), rr * 0.8 * math.sin(a), zz), None
            surface(18, 96, fn, lacquer, caps=False)
            tube([fn(1, i / 96)[0] for i in range(0, 96, 2)], 1.7, goldm, closed=True)
            for i in range(sides):
                v = ((TAU * i / sides) + PI / 2) / TAU % 1
                tube([fn(u, v)[0] for u in (0.05, 0.3, 0.55, 0.8, 1.0)], 1.4, goldm)
                p = fn(1, v)[0]
                ball(2.3, jade, at=(p[0], p[1], p[2] + 1.6), detail=3)

        roof(33, 33, 15)
        lathe([(5, 46), (7.4, 49), (4, 52), (6, 55), (2.6, 58)], goldm, sides=32)
        ball(5.4, jade, at=(0, 0, 62))
        torus(6.2, 1.1, goldm, at=(0, 0, 62), rot=(90, 0, 0))
        loft([(0, 0, 66), (0, 0, 70), (0, 0, 76)], [2.2, 2.6, 0.2], [2.2, 2.6, 0.2], goldm, n=8, sides=12)
        # tassels swinging from the eaves
        for x in (-31, 31):
            tube([(x, -10, 34), (x * 1.06, -11, 24)], 0.6, goldm)
            ball(3.0, jade, at=(x * 1.06, -11, 23))
            torus(2.6, 1.2, goldm, at=(x * 1.06, -11, 19.6))
            R = seeded(abs(x))
            for i in range(16):
                a = TAU * i / 16
                tube([(x * 1.06 + math.cos(a) * 1.4, -11 + math.sin(a), 19),
                      (x * 1.08 + math.cos(a) * 3.6, -11 + math.sin(a) * 3, 8),
                      (x * 1.1 + math.cos(a) * 4.2 + R.uniform(-1, 1), -11 + math.sin(a) * 3.6, -3 + R.uniform(-2, 2))],
                     0.75, silk, radii=[1, 1, 0.5])
        # striking face: a golden lotus boss
        bar(-38, 13, 9, black, bevel=2)
        torus(13.4, 1.6, goldm, at=(-41, 0, 0), rot=(0, 90, 0))
        bar(-44.5, 11, 5, goldm, bevel=1.8)
        for i in range(8):
            a = TAU * i / 8
            loft([(-47, 0, 0), (-47.8, 8.5 * math.cos(a), 8.5 * math.sin(a))], [1.2, 3.6], [1.4, 1.0], goldm, n=6, sides=10)
        ball(4.6, jade, at=(-48, 0, 0), scale=(0.6, 1, 1))
        socket(black, goldm, 10, -29, -39)


def koilantern_haft():
    goldm, lacquer, black, silk, jade = _lantern_mats()
    haft(black, leather('#A8101E'), leather('#FFD070'), goldm, top=-60)
    tube(helix(z(-35), z(-56), 6.0, 2.2), 1.0, goldm)
    for y in (-40, -48):
        torus(6.4, 1.3, lacquer, at=(0, 0, z(y)))
    lathe([(4.6, z(4)), (8.8, z(8)), (8.4, z(12)), (4.2, z(15))], goldm)
    ball(5.2, jade, at=(0, 0, z(19)))
    torus(2.4, 0.9, goldm, at=(0, 0, z(24.6)), rot=(90, 0, 0))
    R = seeded(4)
    for i in range(18):
        a = TAU * i / 18
        tube([(math.cos(a) * 1.2, math.sin(a) * 1.2, z(26)), (math.cos(a) * 3.8, math.sin(a) * 3, z(30)),
              (math.cos(a) * 4.6 + R.uniform(-1, 1), math.sin(a) * 3.6, z(36 + R.uniform(-1, 2)))], 0.7, silk,
             radii=[1, 1, 0.5])


def billow(puffs, material, cols):
    """Spheres melted into one cloud, shaded from a dark belly to a lit crown."""
    before = set(bpy.context.scene.collection.objects)
    for x, y, zz, r in puffs:
        ball(r, material, at=(x, y, zz), scale=(1, 0.82, 0.86), detail=4)
    parts = [o for o in bpy.context.scene.collection.objects if o not in before]
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.data.remesh_voxel_size = 1.0 * U
    bpy.ops.object.voxel_remesh()
    sm = obj.modifiers.new('smooth', 'SMOOTH')
    sm.iterations, sm.factor = 6, 0.6
    bpy.ops.object.modifier_apply(modifier='smooth')
    me = obj.data
    me.materials.clear()
    me.materials.append(material)
    for poly in me.polygons:
        poly.use_smooth = True
    stops = ramp(cols, 32)
    paint(me, [stops[int(max(0, min(1, v.normal.z * 0.55 + 0.5)) * 31)] for v in me.vertices])


DRUM_TILT = (9, 0, 21)
DRUM_ARC, DRUM_AT = 46.5, (27, 58.5, 90, 121.5, 153)


def _drum_mats():
    brass = L.worked('#8A5210', '#E0A238', '#FFD468', edge='#FFF0B4', metal=1.0, rough=0.2, coat=0.35, relief='fine', strength=0.08,
                     dirt=0.6, soot='#4A220A', reach=4.0)
    pale = metal('#FFE2A0', 0.15, coat=0.5)
    lacquer = L.worked('#4E0306', '#940C10', '#B81E16', edge='#F0905A', rough=0.24, coat=0.4, grain='x', scale=0.8, strength=0.14, dirt=0.6,
                       soot='#1C0304', wear=0.6)
    hide = L.worked('#C89A5E', '#F0D09A', '#FDEBC4', edge='#FFF0D0', rough=0.6, coat=0.08, relief='pebble', strength=0.12, scale=0.8, dirt=0.5,
                    soot='#7A4418', reach=6.0)
    stone = L.worked('#46627E', '#7898B8', '#A8C6DC', edge='#DCE8EC', rough=0.36, coat=0.45, strength=0.1, dirt=0.8, soot='#1A2230',
                     reach=9.0, wear=0.5)
    # a breath of their own light, so that hide stays cream and lacquer red on a dark bench
    for m, colour, k in ((hide, '#FFE2B0', 0.24), (lacquer, '#C01008', 0.07)):
        p = m.node_tree.nodes['Principled BSDF']
        p.inputs['Emission Color'].default_value = lin(colour)
        p.inputs['Emission Strength'].default_value = k
    return brass, pale, lacquer, hide, stone


def _topaz():
    """Three tones of one stone: which facet gets which is decided by the way it looks."""
    return [mat(c, metal=0.35, rough=0.06, coat=1.0, emit=c, strength=e)
            for c, e in (('#A03A00', 0.2), ('#F07E00', 0.3), ('#FFC02E', 0.42))]


def cut_stone(points, depth, tones, at=(0, 0, 0), rot=(0, 0, 0), rim=1.6, table=1):
    """An outline cut like a gem: a flat table and sloping facets, light towards the upper left."""
    bm = bmesh.new()
    front = [bm.verts.new(V(x, 0, zz)) for x, zz in points]
    back = [bm.verts.new(V(x, depth * 0.5, zz)) for x, zz in points]
    face = bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    n = len(points)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], back[i], back[j], front[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.inset_region(bm, faces=[face], thickness=rim * U, depth=depth * 0.5 * U, use_even_offset=True)
    obj = L.mesh_obj('cut', bm, None, False)
    for t in tones:
        obj.data.materials.append(t)
    for p in obj.data.polygons:
        k = p.normal.dot(Vector((-0.6, 0, 0.8)))
        p.material_index = table if abs(p.normal.y) > 0.95 else 2 if k > 0.25 else 0 if k < -0.25 else 1
    return L.place(obj, at, rot)


BOLT = [(4.4, 17.2), (-12.0, -2.8), (-3.4, -2.2), (-8.0, -19.2), (12.6, 4.8), (3.8, 4.2), (12.2, 17.2)]


def thunderdrum_emblem():
    """The bolt on the hide: topaz in a mount of gold leaf. It beats by itself, so it is a part of its own."""
    brass, pale, lacquer, hide, stone = _drum_mats()
    before = set(bpy.context.scene.collection.objects)
    cx, cz = (sum(p[i] for p in BOLT) / len(BOLT) for i in (0, 1))
    leaf = gold(0.16, '#FFCF4A')
    plate([(cx + (x - cx) * 1.36, cz + (zz - cz) * 1.24) for x, zz in BOLT], 2.4, mat('#2E0506', rough=0.2, coat=1.0), at=(0, 1.2, 0), bevel=0.7)
    plate([(cx + (x - cx) * 1.2, cz + (zz - cz) * 1.14) for x, zz in BOLT], 2.8, leaf, bevel=0.9)
    cut_stone(BOLT, 4.4, _topaz(), at=(0, -1.6, 0), rim=1.7)
    group([o for o in bpy.context.scene.collection.objects if o not in before and o.parent is None], rot=DRUM_TILT)


def thunderdrum_head():
    brass, pale, lacquer, hide, stone = _drum_mats()
    topaz = _topaz()
    ink = mat('#2E0506', rough=0.2, coat=1.0)
    paint_ = noisy(mat('#7C0C10', rough=0.8), [(0.36, '#5E0206'), (0.62, '#8E070C')], scale=2.4, emit=0.1)
    stone_ = gem('#FF8C00', 0.22)
    amber = mat('#F08000', metal=0.2, rough=0.08, coat=1.0, emit='#E86A00', strength=0.25)
    with head(DRUM_TILT):
        # the hammer: a turned lacquer barrel through the drum, a brass striking face on its left end
        for s, end in ((-1, 41), (1, 37)):
            lathe([(13.6, 0), (14.6, 26), (13.2, 33), (13.2, end)], lacquer, at=(0, 2, 0), rot=(0, 90 * s, 0), sides=72)
            torus(14.6, 1.7, brass, at=(s * 32, 2, 0), rot=(0, 90, 0))
        lathe([(14.6, 35), (17.4, 37), (18.0, 40), (16.4, 41.6), (14.4, 42.0), (14.4, 47.6), (17.0, 48), (17.8, 51), (16.6, 53.4), (14.4, 54)],
              brass, at=(0, 2, 0), rot=(0, -90, 0), sides=80)
        lathe([(14.9, 41.6), (16.0, 44.8), (14.9, 48.2)], lacquer, at=(0, 2, 0), rot=(0, -90, 0), sides=80)
        torus(12.6, 1.0, pale, at=(-54, 2, 0), rot=(0, 90, 0))
        cyl(11.4, 1.6, lacquer, at=(-54, 2, 0), rot=(0, 90, 0), bevel=0.5)
        set_stone(4.6, 4.6, stone_, brass, (-55, 2, 0), rot=(0, 0, -90), sides=10)
        lathe([(14.2, 35), (16.2, 37), (16.4, 41), (14.4, 44), (8, 46), (5, 49), (0.5, 50.5)], brass, at=(0, 2, 0), rot=(0, 90, 0), sides=80)
        # the drum: lacquered staves, two brass hoops, a hide nailed over the front
        lathe([(29, -15), (34, -10), (35.8, 0), (34.4, 10), (29.6, 15)], lacquer, rot=(90, 0, 0), sides=96)
        for i in range(30):   # the seams between the staves
            c, s = math.cos(TAU * i / 30), math.sin(TAU * i / 30)
            tube([(r * c, y, r * s) for r, y in ((29.4, -14.6), (33.9, -10), (35.75, 0), (34.3, 10))], 0.42, ink)
        torus(29.0, 2.1, brass, at=(0, -15.0, 0), rot=(90, 0, 0))
        lathe([(26.6, 14), (26.6, 17), (25.4, 18.6), (23.6, 18.2), (12, 18.0), (0.1, 18.0)], hide, rot=(90, 0, 0), sides=96)
        torus(25.4, 1.2, ink, at=(0, -17.4, 0), rot=(90, 0, 0))
        for i in range(20):
            a = TAU * i / 20
            ball(1.95, pale, at=(29.0 * math.cos(a), -16.8, 29.0 * math.sin(a)), scale=(1, 0.8, 1), detail=3)
        cyl(19.6, 1.0, paint_, at=(0, -18.2, 0), rot=(90, 0, 0), bevel=0.3)
        torus(19.8, 0.95, pale, at=(0, -18.6, 0), rot=(90, 0, 0))
        # rays of gold leaf round the bolt
        for i in range(16):
            a = TAU * i / 16
            r0, r1, w = 9.6, (17.6 if i % 2 else 14.6), 0.13
            plate([(r0 * math.cos(a - w), r0 * math.sin(a - w)), (r1 * math.cos(a), r1 * math.sin(a)), (r0 * math.cos(a + w), r0 * math.sin(a + w))],
                  0.8, pale, at=(0, -18.8, 0), bevel=0.2)
        # the ring of little drums on its brass arc
        r0 = DRUM_ARC
        tube([(r0 * math.cos(math.radians(a)), 7, 2 + r0 * math.sin(math.radians(a))) for a in range(18, 163, 12)], 2.0, brass)
        for i, a in enumerate(DRUM_AT):
            cx, cz = r0 * math.cos(math.radians(a)), 2 + r0 * math.sin(math.radians(a))
            r = 10.8 if i == 2 else 9.6
            lathe([(r * 0.7, -8), (r * 0.96, -5), (r, 0), (r, 4)], lacquer, at=(cx, 4, cz), rot=(90, 0, 0), sides=56)
            torus(r - 0.3, 1.5, brass, at=(cx, 0, cz), rot=(90, 0, 0))
            lathe([(r * 0.92, 3), (r * 0.88, 5.0), (0.1, 5.2)], hide, at=(cx, 4, cz), rot=(90, 0, 0), sides=56)
            torus(r * 0.3, 0.6, brass, at=(cx, -1.3, cz), rot=(90, 0, 0))
            ball(r * 0.3, amber, at=(cx, -1.2, cz), scale=(1, 0.55, 1), detail=4)
        for j in range(4):
            a = math.radians((DRUM_AT[j] + DRUM_AT[j + 1]) / 2)
            before = set(bpy.context.scene.collection.objects)
            side = -1 if j < 2 else 1
            zig = [(x * 0.86, zz * 0.78) for x, zz in ((4.2, 13), (-6.4, -1), (-1.4, -1), (-3.0, -13), (7.6, 3.6), (2.4, 3.6), (8.6, 13))]
            cut_stone([(x * side, zz) for x, zz in zig][::side], 5, topaz, rim=1.6)
            ball(2.8, brass, at=(0, 1, -7.4), detail=3)
            group([o for o in bpy.context.scene.collection.objects if o not in before and o.parent is None],
                  at=(55 * math.cos(a), 5, 2 + 55 * math.sin(a)), rot=(0, 90 - math.degrees(a), 0))
        # a storm cloud carved from blue-grey stone carries it, with curls of brass let in
        puffs = ((-26, -9, -29, 8.5), (-15, -13, -32, 10.5), (-2, -16, -35, 10), (12, -14, -33, 10.5), (24, -10, -29, 9),
                 (-34, -6, -26, 5.5), (33, -7, -26, 5.8), (-8, -18, -27, 7), (6, -18, -27, 6.6))
        billow([(x, y, zz, r) for x, y, zz, r in puffs], stone, ['#3A4756', '#DCE8EC'])
        for x, zz, r, s in ((-22, -31, 5.6, -1), (21, -31, 5.6, 1), (-1, -34, 5.0, 1)):
            scroll(x, zz, r, 1.35, pale, depth=-24.5, radius=0.95, phase=PI / 2, hand=-s)
        lathe([(12, -36), (11, -41), (8.6, -43), (8.6, -46)], brass, sides=56)


def thunderdrum_haft():
    brass, pale, lacquer, hide, stone = _drum_mats()
    walnut = L.wood('#3E1A0C', '#8A4822', axis='z')
    stone_ = gem('#FF8C00', 0.22)

    def pommel():
        lathe([(7.4, z(4)), (9.8, z(6)), (9.8, z(9)), (8.0, z(11)), (8.8, z(13.5)), (7.6, z(20)), (3.8, z(24)), (0.5, z(25.4))], brass)
        set_stone(4.6, 5.0, stone_, brass, (0, -8.6, z(15.6)), sides=10)

    haft(walnut, leather('#8E1C16'), pale, brass, pommel, top=-62)
    torus(6.0, 1.5, brass, at=(0, 0, z(-46)))
    for y in (-42, -50):
        torus(5.6, 0.7, pale, at=(0, 0, z(y)))


# ====================================================================== LEGENDARY
def _phx():
    goldm = gold(0.15, '#FFC23A')
    pale = metal('#FFE9A8', 0.1, coat=0.6)
    bronze = metal('#A8481C', 0.3, 'hammered', 0.25)
    ruby = gem('#FF1630', 0.75)
    flame = vcol(rough=0.2, metal_=0.45, coat=0.8, emit=0.3)
    hot = glow('#FFE070', 3.4)
    return goldm, pale, bronze, ruby, flame, hot


FIRE = ['#FFE468', '#FFA400', '#FF4E00', '#E0140A', '#A00040', '#58086A']


def feather(flame, base, tip, bend, w, cols, depth=0.0, n=28, thick=1.5, quill=None):
    a, b = Vector((base[0], depth, base[1])), Vector((tip[0], depth, tip[1]))
    d = b - a
    side = Vector((-d.z, 0, d.x)).normalized()
    path = [a, a + d * 0.34 + side * bend * 0.8, a + d * 0.7 + side * bend, b]
    loft(path, [w * 0.35, w, w * 0.78, 0.15], [thick, thick * 1.3, thick * 0.9, 0.2], flame, n=n, sides=12, power=1.45,
         colors=cols, cross=lambda u, ang: (1 - 0.16 * max(0, math.sin(u * 30 + (1 if math.cos(ang) > 0 else 2.4))) * (u > 0.35), 1))
    if quill:
        pts = spline([(p.x, p.y - thick * 1.5, p.z) for p in path], 9)
        tube([tuple(p) for p in pts[:-1]], 0.6, quill, radii=[1.2, 1.1, 1, 0.9, 0.75, 0.6, 0.45, 0.25])


def phoenix_wing():
    """The right wing, root at (20, 6) head-local; the game mirrors it for the left."""
    goldm, pale, bronze, ruby, flame, hot = _phx()
    with head(rot=(0, 0, 0)):
        root = set(bpy.context.scene.collection.objects)
        # raised high, as a bird about to beat down
        arm = [(18, 4), (31, 31), (47, 54), (66, 68), (88, 72)]
        arm_p = spline([(x, 0, zz) for x, zz in arm], 60)
        # long flight feathers: broad enough to overlap, sweeping from the tip down to the root
        for i in range(11):
            k = i / 10
            p = arm_p[int(58 - k * 46)]
            ang = math.radians(34 - 122 * k)
            ln = 39 - 2.1 * i + (5 if i < 3 else 0)
            tip = (p.x + ln * math.cos(ang), p.z + ln * math.sin(ang))
            feather(flame, (p.x - 2, p.z - 2), tip, 6 - i * 0.4, 9.6, FIRE, depth=5 + i * 0.35, quill=goldm)
        # middle coverts
        for i in range(10):
            k = i / 9
            p = arm_p[int(56 - k * 50)]
            ang = math.radians(4 - 100 * k)
            ln = 25 - i * 0.8
            tip = (p.x + ln * math.cos(ang), p.z + ln * math.sin(ang))
            feather(flame, (p.x - 2, p.z), tip, 4, 7.8, FIRE[:5], depth=2 + i * 0.25, n=22, quill=pale)
        # small gold coverts hugging the leading edge
        for i in range(12):
            k = i / 11
            p = arm_p[int(52 - k * 50)]
            ang = math.radians(-10 - 76 * k)
            tip = (p.x + 14 * math.cos(ang), p.z + 14 * math.sin(ang))
            feather(flame, (p.x - 1, p.z + 1), tip, 2.4, 5.8, ['#FFF4B8', '#FFD030', '#FF9A10'], depth=-1 + i * 0.1, n=16)
        # the gilded leading bone with its curls
        tube([(p.x, -3, p.z + 1) for p in arm_p[::5]] + [(93, -3, 68)], 3.6, goldm,
             radii=[1.35, 1.3, 1.25, 1.18, 1.1, 1.02, 0.95, 0.88, 0.8, 0.72, 0.64, 0.56, 0.3])
        for i in (10, 24, 38, 50):
            p = arm_p[i]
            ball(2.8, ruby, at=(p.x, -6.8, p.z + 1), detail=2)
        scroll(29, 30, 8, 1.3, goldm, depth=-3, radius=1.4, phase=-0.4, hand=1)
        # flame licks flicking off the crest of the wing
        for x, zz, dx, dz in ((46, 54, -5, 17), (61, 66, -1, 19), (78, 72, 7, 17), (33, 36, -8, 13)):
            feather(flame, (x, zz), (x + dx, zz + dz), -5, 4.6, ['#E8300C', '#FF8A10', '#FFE060'], depth=1, n=18)
        # keep the whole span inside the frame, shrinking about the root
        k = 0.775
        g = group([o for o in bpy.context.scene.collection.objects if o not in root and o.parent is None])
        g.scale = (k, k, k)
        g.location = (18 * U * (1 - k), 0, 6 * U * (1 - k))


def phoenix_tail():
    """Broad plumes of fire that stream down and curl up at the ends, each with a golden eye."""
    goldm, pale, bronze, ruby, flame, hot = _phx()
    heat = ['#A00830', '#EC2408', '#FF6A00', '#FFB814', '#FFF08C']
    for s in (-1, 1):
        for pts, w, dp in (([(4, -68), (24, -50), (43, -48), (53, -66)], 10.5, 9.5),
                           ([(4, -64), (17, -38), (31, -27), (45, -35)], 9.0, 8),
                           ([(2, -60), (6, -35), (13, -17), (27, -14)], 7.4, 6.5)):
            path = [Vector((s * x, dp, z(y))) for x, y in pts]
            loft(path, [3, w * 0.8, w, 0.3], [1.6, 2.2, 1.7, 0.2], flame, n=44, sides=14, power=1.35, colors=heat,
                 cross=lambda u, ang: (1 - 0.2 * max(0, math.sin(u * 34)) * (u > 0.3), 1))
            line = spline([(q.x, q.y - 3.0, q.z) for q in path], 24)
            tube([tuple(q) for q in line[1:18]], 0.75, goldm, radii=[1.2 - 0.04 * i for i in range(17)])
            e = line[17]
            torus(3.5, 1.15, goldm, at=(e.x, dp - 3.6, e.z), rot=(90, 0, 0))
            ball(2.7, gem('#FF2448', 1.1), at=(e.x, dp - 3.2, e.z), scale=(1, 0.6, 1), detail=3)
            ball(0.9, hot, at=(e.x - 0.8, dp - 5.4, e.z + 0.9), detail=2)


def phoenix_head():
    goldm, pale, bronze, ruby, flame, hot = _phx()
    with head(rot=(9, 0, 13)):
        # the forge-anvil striking block
        outline = [(-40, 17), (-30, 20), (-12, 15), (12, 15), (30, 19), (38, 12), (46, 2), (38, -8), (26, -16),
                   (8, -14), (0, -18), (-8, -14), (-24, -17), (-40, -15)]
        plate(outline, 34, bronze, bevel=5)
        bar(-42, 18.5, 9, goldm, sides=8, bevel=3)
        bar(-48, 15, 4.5, pale, sides=8, bevel=1.6)
        torus(18.5, 1.8, pale, at=(-37.4, 0, 0), rot=(0, 90, 0))
        for i in range(8):
            a = TAU * i / 8 + PI / 8
            crystal(6.5, 2.6, ruby, at=(-48, 9 * math.cos(a), 9 * math.sin(a)), rot=(0, -90, 0), tip=0.7)
        ball(5, hot, at=(-50.6, 0, 0), scale=(0.5, 1, 1), detail=2)
        # golden mouldings on the block
        for pts in ([(-34, -18, 17), (-16, -18.6, 12.4), (0, -19, 13), (16, -18.6, 12.4), (31, -18, 16)],
                    [(-34, -18, -13), (-18, -18.6, -13.4), (-6, -19, -11), (0, -19, -15), (6, -19, -11),
                     (18, -18.6, -12), (31, -18, -9)]):
            tube(pts, 1.8, goldm)
        for s in (-1, 1):
            scroll(s * 24, 0, 8.5, 1.5, goldm, depth=-18.6, radius=1.5, phase=PI / 2, hand=s)
        # the heart of the forge
        for i in range(12):
            a = TAU * i / 12
            ln = 19 if i % 2 == 0 else 15
            feather(flame, (10 * math.cos(a), 10 * math.sin(a)), (ln * math.cos(a), ln * math.sin(a)), 2.4, 3.6,
                    ['#FFF2A0', '#FFB010', '#FF4A08'], depth=-19, n=14, thick=1.3)
        torus(11, 2.6, goldm, at=(0, -21, 0), rot=(90, 0, 0))
        set_stone(9.4, 9.4, ruby, goldm, (0, -23, 0), sides=12, claws=4)
        ball(2.6, hot, at=(-2.4, -30, 3), detail=3)
        # the phoenix itself, rising out of the forge and looking down the strike
        before_bird = set(bpy.context.scene.collection.objects)
        neck = [(12, -2, 10), (16, -5, 24), (10, -7, 35), (0, -8, 41), (-7, -8, 47)]
        loft(neck, [12, 9.4, 7.2, 6.6, 7.4], [11, 9, 7, 6.4, 7.4], flame, n=40, sides=24,
             colors=['#FF5A08', '#FF8A10', '#FFB41C', '#FFCE34', '#FFD84A'])
        # scalloped breast feathers
        for row, (cx, cz, w) in enumerate(((13, 14, 4.6), (15.5, 20.5, 4.0), (13.5, 27, 3.6), (9, 32.5, 3.2), (3.5, 36.5, 2.8))):
            for j in (-1, 0, 1):
                x = cx + j * w * 1.25 - 3
                feather(flame, (x, cz + 3.6), (x + 2.2, cz - 5), 1.0, w * 0.8,
                        ['#FFF2A0', '#FFC41C', '#FF5A08'], depth=-15 + row * 1.1 + abs(j) * 2, n=10, thick=1.0)
        ball(9.6, goldm, at=(-8, -8, 48), scale=(1.12, 0.92, 1))
        # hooked beak
        loft([(-14, -9, 50), (-22, -10, 49), (-28, -10, 45), (-29, -10, 39)], [5.6, 4.0, 2.4, 0.2], [5.0, 3.6, 2.0, 0.2],
             pale, n=24, sides=16)
        loft([(-13, -9, 44), (-19, -10, 41.5), (-23, -10, 40)], [3.0, 2.0, 0.2], [2.6, 1.8, 0.2], goldm, n=12, sides=12)
        tube([(-14, -15.6, 46.6), (-20, -14.6, 45.2), (-26, -12.6, 43)], 0.6, bronze)
        # eye with its painted flick
        ball(3.3, mat('#FFF8E0', rough=0.1, coat=1.0, emit='#FFF0B0', strength=1.6), at=(-10, -17, 50.5), scale=(1.15, 0.6, 1))
        ball(1.75, mat('#3A0408', rough=0.05, coat=1.0), at=(-10.8, -19.2, 50.4), detail=3)
        ball(0.6, glow('#FFFFFF', 3), at=(-11.4, -20.8, 51.4), detail=2)
        tube([(-15, -17.4, 51), (-10, -19, 55.4), (-3, -18, 54.6), (4, -16, 58)], 1.25, mat('#C00830', rough=0.2, coat=1.0,
             emit='#A00020', strength=0.5), radii=[0.4, 1.1, 0.9, 0.2])
        # the crest of flame
        for tx, tz, bend, w, dp in ((12, 74, -8, 4.6, -6), (24, 66, -9, 4.8, -4), (28, 53, -7, 4.2, -2), (1, 72, -5, 3.6, -9)):
            feather(flame, (-6, 53), (tx, tz), bend, w, ['#FFD030', '#FF7A08', '#E81018', '#B00850'], depth=dp, n=28)
            ball(1.9, ruby, at=(tx, dp - 1.5, tz), detail=2)
        bird = group([o for o in bpy.context.scene.collection.objects if o not in before_bird and o.parent is None])
        big = 1.17
        bird.scale = (big, big, big)
        bird.location = (6 * U * (1 - big), -4 * U * (1 - big), 12 * U * (1 - big))
        for s in (-1, 1):
            tube([(s * 16, -12, 14), (s * 28, -14, 24), (s * 37, -12, 20)], 2.2, goldm, radii=[1.2, 0.9, 0.3])
        socket(bronze, goldm, 11.5, -16, -30)


def phoenix_haft():
    goldm, pale, bronze, ruby, flame, hot = _phx()
    haft(bronze, leather('#9A0E18'), leather('#FFC850'), goldm, top=-66)
    for ph, col in ((0, goldm), (PI, pale)):
        tube(helix(z(-35), z(-62), 6.2, 2.2, phase=ph), 1.1, col)
    for i in range(5):
        a = math.radians(-60 + 30 * i)
        feather(flame, (math.sin(a) * 4, z(-60)), (math.sin(a) * 15, z(-44)), 2, 3.6, ['#FFF0A0', '#FFA810', '#E82010'],
                depth=-7, n=14)
    torus(7, 1.8, goldm, at=(0, 0, z(-61)))
    lathe([(4.6, z(4)), (9.2, z(8)), (8.6, z(11))], goldm)
    set_stone(5.6, 6.4, ruby, goldm, (0, -6.5, z(15)), claws=4)
    lathe([(8.2, z(10)), (7.4, z(15)), (4.4, z(21)), (1.0, z(25))], bronze)
    for s in (-1, 1):
        tube([(s * 7, -2, z(11)), (s * 13, -3, z(17)), (s * 10, -3, z(25))], 1.4, goldm, radii=[1.1, 0.8, 0.25])


def _sea():
    goldm = gold(0.17, '#FFC850')
    pale = metal('#FFEAB0', 0.12, coat=0.6)
    scale_ms = [fresnel('#04505A', '#7CF8E0', emit=0.3, mid='#0C9A94', metal_=0.55, rough=0.14),
                fresnel('#067078', '#A8FFE8', emit=0.34, mid='#14B8A8', metal_=0.55, rough=0.14),
                fresnel('#043C58', '#60E0F8', emit=0.3, mid='#0A7C9C', metal_=0.55, rough=0.14)]
    belly = mat('#FFE6A8', rough=0.2, coat=1.0, emit='#E8A838', strength=0.25, metal=0.3)
    skin = vcol(rough=0.2, metal_=0.45, coat=1.0, emit=0.16)
    fin = vcol(rough=0.2, metal_=0.2, coat=1.0, emit=0.55)
    coral = vcol(rough=0.3, coat=0.8, emit=0.22)
    return goldm, pale, scale_ms, belly, skin, fin, coral


FIN = ['#FFF0A8', '#FFB838', '#FF6A5A', '#D83A9A']


def serpent(path, radii, scales=True, seed=1, frill=True, frill_side=1.0):
    """A scaled coil along `path`; radii are spread along it. Belly faces the viewer's low side."""
    goldm, pale, scale_ms, belly, skin, fin, coral = _sea()
    pts = spline(path, 220)
    rs = interp(radii, 220)
    cols = ramp(['#0A8A8C'], 220)
    loft(path, [r * 0.93 for r in radii], [r * 0.93 for r in radii], skin, n=110, sides=24, colors=['#075A64', '#0A8A8C', '#075A64'])
    length = [0.0]
    for a, b in zip(pts, pts[1:]):
        length.append(length[-1] + (b - a).length)
    fr = frames(pts)
    if scales:
        protos = []
        for m in scale_ms:
            o = ball(1.0, m, at=(0, 0, 500), detail=2)
            for v in o.data.vertices:
                k = v.co.z / U
                v.co.x *= (1.0 - max(0, -k) * 0.55)
                v.co.y *= 0.34
                v.co.z *= 1.3
            protos.append(o)
        R = seeded(seed)
        d = 1.0
        row = 0
        while d < length[-1] - 1.5:
            i = next(j for j, l in enumerate(length) if l >= d)
            t, s, u = fr[i]
            r = rs[i]
            count = max(6, int(TAU * r / max(2.2, r * 0.52)))
            for k in range(count):
                a = TAU * (k + 0.5 * (row % 2)) / count
                nrm = s * math.cos(a) + u * math.sin(a)
                if nrm.y > 0.55:
                    continue
                size = max(1.3, r * 0.36)
                o = protos[(k + row) % 3 if R.random() > 0.15 else 1].copy()
                link(o)
                o.location = (pts[i] + nrm * r * 0.94) * U
                z_axis = -t + nrm * 0.3
                z_axis.normalize()
                y_axis = nrm - z_axis * nrm.dot(z_axis)
                y_axis.normalize()
                x_axis = y_axis.cross(z_axis)
                o.rotation_euler = Matrix((x_axis, y_axis, z_axis)).transposed().to_euler()
                o.scale = (size, size, size)
            d += max(1.6, r * 0.38)
            row += 1
        for o in protos:
            bpy.data.objects.remove(o)
    if frill:
        d = 4.0
        while d < length[-1] - 6:
            i = next(j for j, l in enumerate(length) if l >= d)
            t, s, u = fr[i]
            r = rs[i]
            out = s * frill_side
            out = Vector((out.x, out.y * 0.2, out.z)).normalized()
            base = pts[i] + out * r * 0.7
            tip = pts[i] + out * (r * 1.95) - t * r * 0.9
            loft([tuple(base), tuple(base.lerp(tip, 0.55) + out * r * 0.18), tuple(tip)], [r * 0.5, r * 0.36, 0.15],
                 [0.9, 0.6, 0.15], fin, n=10, sides=8, power=1.5, colors=['#0AB0A0', '#FFC040', '#FF5A6A'], normal=(0, -1, 0))
            tube([tuple(base), tuple(tip)], max(0.45, r * 0.07), goldm, radii=[1, 0.35])
            d += max(4.0, r * 0.86)


def leviathan_haft():
    goldm, pale, scale_ms, belly, skin, fin, coral = _sea()
    haft(metal('#0A4A62', 0.18, coat=0.8), leather('#0A5A6C'), leather('#FFD878'), goldm, top=-66)
    path = []
    n = 17
    for i in range(n):
        k = i / (n - 1)
        a = PI * 0.5 - k * TAU * 2.0
        r = 8.6 + 1.6 * k
        path.append((r * math.cos(a), r * math.sin(a), z(4 - 72 * k)))
    serpent(path, [2.2, 3.4, 4.4, 5.4, 6.2], seed=2, frill_side=-1.0)
    # the tail fluke under the pommel
    lathe([(4.6, z(4)), (9.0, z(8)), (8.4, z(12)), (4.0, z(15))], goldm)
    set_stone(4.6, 5.2, gem('#FF7AB8', 0.6), goldm, (0, -8.4, z(10)), claws=4)
    for s, ln in ((-1, 26), (1, 23)):
        loft([(s * 2, -3, z(10)), (s * 9, -4, z(18)), (s * 19, -4, z(22)), (s * ln, -4, z(12))], [3.4, 7.4, 6.0, 0.2],
             [1.6, 1.4, 0.9, 0.2], fin, n=30, sides=14, power=1.5, colors=['#0AB0A0', '#14C8B0', '#FFC040', '#FF5A8A'],
             cross=lambda u, a: (1 + 0.14 * math.sin(u * 34), 1))
        for j, (tx, ty) in enumerate(((s * 14, 24), (s * 20, 22), (s * 25, 15))):
            tube([(s * 3, -5.4, z(11)), (s * (7 + j * 3), -5.6, z(17 + j)), (tx, -5, z(ty))], 0.6, pale, radii=[1, 0.8, 0.3])


def leviathan_head():
    goldm, pale, scale_ms, belly, skin, fin, coral = _sea()
    with head(rot=(8, 0, 12)):
        # golden scallop cradle
        for i in range(11):
            a = math.radians(188 + 16.4 * i)
            c, s = math.cos(a), math.sin(a)
            loft([(0, 3, -16), (c * 19, -2, -16 + s * 13), (c * 36, -5, -14 + s * 18)], [3, 6.2, 6.0], [2.4, 3.4, 2.2],
                 goldm, n=14, sides=14)
            ball(3.6, pale, at=(c * 37.6, -6, -14 + s * 19), detail=3)
            tube([(c * 6, -2, -18 + s * 4), (c * 20, -7, -16 + s * 14), (c * 34, -8.4, -14 + s * 17.4)], 0.9, pale,
                 radii=[0.6, 1.1, 0.5])
        # coral antlers bursting behind
        R = seeded(31)

        def branch(p, d, ln, r, level):
            e = p + d * ln
            m = p + d * ln * 0.5 + Vector((R.uniform(-3, 3), 0, R.uniform(-3, 3)))
            loft([tuple(p), tuple(m), tuple(e)], [r, r * 0.82, r * 0.62], [r, r * 0.82, r * 0.62], coral, n=10, sides=10,
                 colors=['#E8245A', '#FF5A6A', '#FF9A7A'] if level else ['#B81458', '#E8245A', '#FF5A6A'])
            ball(r * 0.7, coral_tip, at=tuple(e), detail=2)
            if level < 2:
                for s in (-1, 1):
                    a = s * R.uniform(0.45, 0.85)
                    nd = Vector((d.x * math.cos(a) - d.z * math.sin(a), 0, d.x * math.sin(a) + d.z * math.cos(a)))
                    branch(p + d * ln * R.uniform(0.6, 0.95), nd, ln * 0.6, r * 0.66, level + 1)

        coral_tip = mat('#FFD0C0', rough=0.3, coat=0.8, emit='#FF9A8A', strength=0.7)
        branch(Vector((24, 12, -6)), Vector((0.9, 0, 0.35)).normalized(), 24, 4.6, 0)
        branch(Vector((28, 14, -12)), Vector((0.95, 0, -0.3)).normalized(), 17, 3.6, 1)
        branch(Vector((-22, 14, 8)), Vector((-0.55, 0, 0.83)).normalized(), 18, 3.6, 0)
        # the striking face: a gold ram with a pink pearl set in it
        bar(-38, 12.5, 12, goldm, bevel=3, zz=-8)
        bar(-45.5, 15, 5, pale, sides=10, bevel=2, zz=-8)
        torus(12.8, 1.4, pale, at=(-33, 0, -8), rot=(0, 90, 0))
        ball(9, gem('#FF9AD0', 0.5), at=(-47.6, 0, -8), scale=(0.45, 1, 1))
        for i in range(10):
            a = TAU * i / 10
            ball(1.9, gem('#40F0E0', 0.8), at=(-48, 12.2 * math.cos(a), -8 + 12.2 * math.sin(a)), detail=2)
        # the serpent's loop: up out of the deep behind the pearl and over the top
        serpent([(2, 6, -32), (24, 9, -24), (37, 9, -2), (33, 10, 22), (18, 8, 35), (2, 4, 40)], [8.4, 9.6, 9.6, 8.8, 8.0],
                seed=5, frill_side=-1.0)
        socket(goldm, pale, 11, -30, -40)


def leviathan_pearl():
    """The great pearl: face-on so the game can set it glowing."""
    goldm, pale, scale_ms, belly, skin, fin, coral = _sea()
    pearl = vcol(rough=0.08, metal_=0.55, coat=1.0, emit=0.34, rim='#A8FFF4', bump=0.03, bump_scale=3)
    with head(rot=(8, 0, 12)):
        def surf(u, v):
            a = v * TAU
            b = (u - 0.5) * PI
            p = Vector((math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b)))
            n = noise.noise(p * 1.7 + Vector((3, 1, 2)))
            n2 = noise.noise(p * 2.3 + Vector((9, 4, 7)))
            base = Vector(lin('#FFF0F4')[:3])
            pink = Vector(lin('#FF9AD8')[:3])
            aqua = Vector(lin('#7CF0F0')[:3])
            lav = Vector(lin('#B49CFF')[:3])
            c = base.lerp(pink, max(0, min(1, n * 2.4 + 0.1)))
            c = c.lerp(aqua, max(0, min(1, -n * 2.4)))
            c = c.lerp(lav, max(0, min(1, n2 * 2.2 - 0.25)))
            return tuple(p * 25.5), (c.x, c.y, c.z, 1)

        surface(60, 72, surf, pearl, caps=True)
        ball(3.6, glow('#FFFFFF', 2.6), at=(-10, -22.5, 10), scale=(1.2, 0.3, 0.8), detail=3)
        ball(1.4, glow('#FFFFFF', 2.6), at=(-4, -24.4, 15), scale=(1, 0.3, 1), detail=3)


def leviathan_neck():
    """Neck and head, arching over the pearl and looking down the strike. Sways about (2, 40)."""
    goldm, pale, scale_ms, belly, skin, fin, coral = _sea()
    with head(rot=(8, 0, 12)):
        serpent([(8, 1, 39), (-4, -4, 43), (-16, -8, 43), (-24, -12, 37), (-28, -14, 30)], [8.3, 8.2, 8.0, 8.0, 8.2],
                seed=9, frill_side=-1.0)
        hx, hz = -30, 27
        y = -15
        green = ['#0A7478', '#0C9A94', '#20C8B0']
        # skull and long snout
        loft([(hx + 9, y, hz + 7), (hx, y, hz + 4), (hx - 10, y, hz - 1), (hx - 19, y, hz - 5), (hx - 24, y, hz - 6)],
             [9.4, 11.4, 7.4, 5.6, 2.6], [9, 10.4, 7, 5.2, 2.4], skin, n=30, sides=24,
             colors=['#075A64', '#0A8A8C', '#10A89C', '#20C8B0', '#7CF0D0'])
        # lower jaw, open
        loft([(hx + 4, y + 1, hz - 4), (hx - 6, y, hz - 12), (hx - 15, y, hz - 17), (hx - 19, y, hz - 18)],
             [6.4, 4.6, 3.2, 1.2], [6, 4, 2.8, 1.1], skin, n=20, sides=16, colors=['#0A8A8C', '#10A89C', '#7CF0D0'])
        loft([(hx + 2, y - 2, hz - 4), (hx - 8, y - 2, hz - 9), (hx - 17, y - 2, hz - 12)], [4.0, 3.0, 0.8], [3.0, 2.0, 0.6],
             mat('#C8185C', rough=0.3, coat=0.8, emit='#A00848', strength=0.5), n=14, sides=12)
        tooth = mat('#FFFCF0', rough=0.15, coat=1.0, emit='#FFF8E0', strength=0.25)
        for k, (tx, tz, ln) in enumerate(((-21.5, -7.6, 6.6), (-16, -7.0, 4.4), (-11, -6.0, 3.6), (-6, -5.2, 3.0))):
            loft([(hx + tx, y - 5, hz + tz + 0.6), (hx + tx - 0.6, y - 5.4, hz + tz - ln)], [1.7, 0.1], [1.7, 0.1], tooth,
                 n=5, sides=8)
        for tx, tz, ln in ((-16.5, -15, 5.6), (-11, -12, 3.6), (-6, -9.6, 2.8)):
            loft([(hx + tx, y - 4.4, hz + tz - 0.6), (hx + tx - 0.3, y - 4.8, hz + tz + ln)], [1.5, 0.1], [1.5, 0.1], tooth,
                 n=5, sides=8)
        # gilded brow and nose ridge
        tube([(hx - 23, y - 3, hz - 3.4), (hx - 14, y - 6.6, hz + 2.6), (hx - 6, y - 9.6, hz + 9), (hx + 3, y - 9, hz + 12),
              (hx + 11, y - 6, hz + 17)], 1.9, goldm, radii=[0.6, 0.9, 1.2, 1.0, 0.3])
        ball(2.0, goldm, at=(hx - 21.5, y - 4.6, hz - 4), detail=3)
        ball(0.9, mat('#3A1020', rough=0.6), at=(hx - 21.8, y - 6.4, hz - 3.8), detail=2)
        # the eye
        torus(4.2, 1.1, goldm, at=(hx - 3.4, y - 10.2, hz + 3.6), rot=(90, 0, 0), scale=(1.2, 0.85, 1))
        ball(3.9, glow('#FFD820', 2.6), at=(hx - 3.4, y - 9.4, hz + 3.6), scale=(1.2, 0.55, 0.85))
        ball(1.1, mat('#200800', rough=0.1, coat=1.0), at=(hx - 3.8, y - 11.8, hz + 3.6), scale=(0.7, 0.5, 2.1), detail=3)
        ball(0.6, glow('#FFFFFF', 3), at=(hx - 5, y - 12.6, hz + 4.8), detail=2)
        # horns sweeping back, cheek fins, whiskers
        for d, dp, k in ((0, -6, 1.0), (5, 3, 0.85)):
            loft([(hx + 2 + d, y + dp, hz + 11), (hx + 9 + d, y + dp, hz + 23 * k), (hx + 21 + d, y + dp, hz + 27 * k),
                  (hx + 31 + d, y + dp, hz + 23 * k)], [3.6, 2.8, 1.8, 0.2], [3.6, 2.8, 1.8, 0.2], pale, n=24, sides=12,
                 cross=lambda u, a: (1 + 0.14 * (math.sin(u * 44) > 0.3), 1 + 0.14 * (math.sin(u * 44) > 0.3)))
        for j, (tx, tz) in enumerate(((22, 4), (21, -6), (15, -13))):
            tip = Vector((hx + tx, y - 3 + j, hz + tz))
            base = Vector((hx + 5, y - 7, hz + 1))
            loft([tuple(base), tuple(base.lerp(tip, 0.55) + Vector((0, 0, 2.4))), tuple(tip)], [1.6, 4.2, 0.15],
                 [1.0, 0.8, 0.15], fin, n=16, sides=10, power=1.5, colors=FIN)
            tube([tuple(base), tuple(base.lerp(tip, 0.55) + Vector((0, -0.8, 2.4))), tuple(tip)], 0.55, goldm,
                 radii=[1, 0.8, 0.3])
        for s, path in ((1, [(hx - 19, y - 6, hz - 6), (hx - 26, y - 8, hz - 12), (hx - 23, y - 9, hz - 22),
                             (hx - 14, y - 9, hz - 27), (hx - 12, y - 9, hz - 34)]),
                        (-1, [(hx - 20, y - 4, hz - 3), (hx - 29, y - 4, hz + 3), (hx - 29, y - 3, hz + 14),
                              (hx - 21, y - 2, hz + 18)])):
            tube(path, 0.95, goldm, radii=[1.3, 1.0, 0.8, 0.6, 0.3][:len(path)])
            ball(1.6, gem('#40F0E0', 1.2), at=path[-1], detail=2)
        for j, (tx, tz) in enumerate(((2, -17), (7, -13), (11, -8))):
            loft([(hx + tx - 2, y - 2, hz + tz + 6), (hx + tx + 2, y - 3, hz + tz - 3)], [2.6, 0.2], [1.2, 0.2], fin, n=8,
                 sides=8, colors=FIN)


# ====================================================================== CELESTIAL
def _aur():
    goldm = gold(0.14, '#FFCC4A')
    pale = metal('#FFF0C0', 0.09, coat=0.7)
    ice = fresnel('#06247E', '#E8FCFF', emit=0.45, mid='#1C8CE0', metal_=0.45)
    ice_t = fresnel('#0A8A96', '#F0FFF8', emit=0.6, mid='#40F0C0', metal_=0.4)
    ice_v = fresnel('#3818B0', '#F8E8FF', emit=0.55, mid='#9A70FF', metal_=0.4)
    ice_l = fresnel('#58B8F8', '#FFFFFF', emit=0.85, mid='#C0F4FF')
    snow = mat('#F4FAFF', rough=0.4, coat=0.5, emit='#B8D8FF', strength=0.25)
    return goldm, pale, ice, ice_t, ice_v, ice_l, snow


def aurora_head():
    goldm, pale, ice, ice_t, ice_v, ice_l, snow = _aur()
    with head(rot=(9, 0, 15)):
        # the striking crystal: a long faceted bar of glacier ice
        loft([(-46, 0, 0), (-38, 0, 0), (-20, 0, 0), (0, 0, 0), (20, 0, 0), (38, 0, 0), (46, 0, 0)],
             [12, 18, 15, 17, 15, 18, 8], [12, 18, 15, 17, 15, 18, 8], ice, n=13, sides=8, smooth=False)
        for s in (-1, 1):
            torus(18.4, 2.6, goldm, at=(s * 31, 0, 0), rot=(0, 90, 0))
            torus(18.8, 1.0, pale, at=(s * 27.4, 0, 0), rot=(0, 90, 0))
            torus(17.6, 1.0, pale, at=(s * 34.8, 0, 0), rot=(0, 90, 0))
            for i in range(8):
                a = TAU * i / 8 + 0.1
                ball(1.8, ice_l, at=(s * 31, 20.8 * math.cos(a), 20.8 * math.sin(a)), detail=1)
            # gold filigree laid over the ice
            for zz, h in ((12.5, 1), (-12.5, -1)):
                tube([(s * 27, -14.6, zz * 0.8), (s * 18, -15.4, zz), (s * 12, -16.6, zz * 0.3)], 1.25, goldm,
                     radii=[1, 0.85, 0.5])
                scroll(s * 21, zz * 0.34, 4.6, 1.2, goldm, depth=-16.4, radius=0.9, phase=h * PI / 2, hand=s * h)
        # faceted striking tips
        for s in (-1, 1):
            for i in range(6):
                a = TAU * i / 6 + 0.3
                crystal(13, 4.4, ice_l, at=(s * 41, 10.5 * math.cos(a), 10.5 * math.sin(a)), rot=(math.degrees(-a) + 90, s * 72, 0),
                        tip=0.6)
            crystal(13, 7, ice_l if s < 0 else ice_v, at=(s * 41, 0, 0), rot=(0, s * 90, 0), tip=0.62)
        # sweeping plumes of crystal to either side of the crown
        for s in (-1, 1):
            ice_p = fresnel('#8A1878', '#FFF0FC', emit=0.6, mid='#FF70D0', metal_=0.35)
            for i, (bx, bz, ang, ln, r, m) in enumerate(((23, 13, 38, 48, 7.4, ice_t), (29, 10, 55, 54, 7.2, ice),
                                                         (34, 5, 72, 47, 6.4, ice_v), (36, -2, 90, 35, 5.4, ice_p),
                                                         (33, -9, 112, 25, 4.4, ice_t), (25, 15, 47, 30, 4.0, ice_p))):
                if s < 0 and ang > 50:
                    ln *= 0.72  # the striking side keeps its face clear
                crystal(ln, r, m, at=(s * bx, 7 + i, bz), rot=(0, s * ang, 0), tip=0.42)
                if i < 4:  # a gold collar roots each blade
                    torus(r * 0.98, 1.1, goldm, at=(s * (bx + 7 * math.sin(math.radians(ang))), 7 + i,
                                                    bz + 7 * math.cos(math.radians(ang))), rot=(0, s * ang, 0))
            tube([(s * 12, 1, 15), (s * 30, 0, 22), (s * 44, 0, 16), (s * 47, 0, 4)], 2.4, goldm, radii=[1.2, 1.0, 0.7, 0.3])
            scroll(s * 41, 24, 6, 1.3, goldm, depth=2, radius=1.2, phase=-PI / 2, hand=s)
        # the jewel mount for the turning snowflake
        cyl(17, 5, goldm, at=(0, -17, 0), rot=(90, 0, 0), bevel=2)
        cyl(14.4, 3, mat('#0A1E5A', rough=0.06, coat=1.0, emit='#10307A', strength=0.6), at=(0, -19, 0), rot=(90, 0, 0), bevel=0.6)
        torus(15.6, 1.3, pale, at=(0, -20.6, 0), rot=(90, 0, 0))
        for i in range(16):
            a = TAU * i / 16
            ball(1.0, ice_l, at=(15.6 * math.cos(a), -22, 15.6 * math.sin(a)), detail=1)
        socket(goldm, pale, 11.5, -14, -30)
        for i in range(5):
            x = -12 + i * 6
            crystal(9 + 6 * (i % 2), 2.6, ice_l if i % 2 else ice, at=(x, -10, -15), rot=(180, 0, 0), tip=0.7)


def aurora_crown():
    """The crown of gold and light, which floats clear above the head."""
    goldm, pale, ice, ice_t, ice_v, ice_l, snow = _aur()
    lit = fresnel('#08A87C', '#F4FFF8', emit=1.0, mid='#38F0BC', metal_=0.25)
    with head(rot=(9, 0, 15)):
        root = set(bpy.context.scene.collection.objects)
        base = 27

        def band(u, v):
            a = v * TAU
            r = 19 + 4 * u
            return (r * math.cos(a), r * 0.72 * math.sin(a), base + 11 * u - 1.6 * math.sin(a) ** 2), None

        surface(8, 80, band, goldm, caps=False)
        for u in (0.0, 1.0):
            tube([band(u, i / 40)[0] for i in range(40)], 2.0 if u else 2.4, pale, closed=True)
        # broad golden points, each tipped with a star-bright jewel
        for a, h, w, col in ((322, 21, 6.4, '#FF5CC8'), (218, 21, 6.4, '#FF5CC8'), (8, 28, 5.6, '#50D8FF'),
                             (172, 28, 5.6, '#50D8FF'), (62, 20, 4.6, '#B090FF'), (118, 20, 4.6, '#B090FF')):
            ra = math.radians(a)
            x, y = 22.6 * math.cos(ra), 22.6 * 0.72 * math.sin(ra)
            lean = math.cos(ra) * 7
            loft([(x, y, base + 9), (x + lean * 0.35, y, base + 9 + h * 0.5), (x + lean, y, base + 9 + h)],
                 [w, w * 0.45, 0.9], [2.0, 1.5, 0.8], goldm, n=16, sides=10, power=1.5)
            ball(3.5, gem(col, 1.2), at=(x + lean, y - 0.6, base + 11.5 + h), detail=3)
            ball(1.0, snow, at=(x + lean - 1.1, y - 3.8, base + 12.8 + h), detail=2)
        # the great central crystal, cradled in gold
        y0 = -22.6 * 0.72
        crystal(44, 8.4, lit, at=(0, y0 + 1.5, base + 8), tip=0.4)
        for s in (-1, 1):
            loft([(s * 13, y0, base + 10), (s * 11.5, y0 - 2, base + 22), (s * 6.4, y0 - 4, base + 31)], [3.6, 2.2, 0.3],
                 [1.8, 1.4, 0.3], goldm, n=16, sides=10, power=1.5)
        for a, col, rx in ((270, '#20F0C0', 5.6), (232, '#FF5CC8', 3.0), (308, '#FF5CC8', 3.0), (195, '#50C8FF', 3.0),
                           (345, '#50C8FF', 3.0)):
            ra = math.radians(a)
            set_stone(rx, rx * 1.12, gem(col, 1.0), pale,
                      (21.6 * math.cos(ra), 21.6 * 0.72 * math.sin(ra) - 1.6, base + 5.4 - 1.6 * math.sin(ra) ** 2),
                      rot=(0, 0, (a - 270) * 0.9), claws=0)
        for i in range(12):
            ra = TAU * i / 12 + 0.26
            ball(1.5, ice_l, at=(21 * math.cos(ra), 21 * 0.72 * math.sin(ra), base - 2.8), detail=1)
        k = 1.08
        g = group([o for o in bpy.context.scene.collection.objects if o not in root and o.parent is None])
        g.scale = (k, k, k)
        g.location = (0, 0, base * U * (1 - k))


def aurora_flake():
    goldm, pale, ice, ice_t, ice_v, ice_l, snow = _aur()
    white = mat('#FFFFFF', rough=0.1, coat=1.0, emit='#C8F0FF', strength=1.0)
    for i in range(6):
        a = TAU * i / 6 + PI / 2
        c, s = math.cos(a), math.sin(a)
        crystal(12.5, 2.2, white, at=(c * 1.5, 0, s * 1.5), rot=(0, math.degrees(PI / 2 - a), 0), tip=0.3)
        for t, ln in ((6.2, 5.0), (9.6, 3.4)):
            for side in (-1, 1):
                b = a + side * 0.9
                tube([(t * c, 0, t * s), (t * c + ln * math.cos(b), 0, t * s + ln * math.sin(b))], 0.8, white)
    set_stone(4.0, 4.0, gem('#40F8D8', 1.2), pale, (0, -2, 0), sides=6, claws=0)


def aurora_shard():
    goldm, pale, ice, ice_t, ice_v, ice_l, snow = _aur()
    g = [crystal(12, 4.0, ice_t, tip=0.5), crystal(9, 4.0, ice_l, rot=(180, 0, 0), tip=0.8)]
    torus(4.4, 1.0, goldm)
    group(g, at=(0, 0, 0), rot=(0, 0, 20))


def aurora_haft():
    goldm, pale, ice, ice_t, ice_v, ice_l, snow = _aur()
    haft(metal('#C8DCF8', 0.1, coat=0.8), leather('#12286C'), leather('#80FFE0'), goldm, top=-66)
    for ph, m in ((0, goldm), (PI, ice_t)):
        tube(helix(z(-35), z(-60), 6.2, 1.8, phase=ph), 1.15, m)
    for s in (-1, 1):
        for i, (dx, dz, ln, m) in enumerate(((8, -52, 15, ice), (11, -44, 11, ice_t))):
            crystal(ln, 3.0, m, at=(s * 4, -2 + i, z(dz)), rot=(0, s * (40 + i * 24), 0), tip=0.55)
        tube([(s * 4, -5, z(-56)), (s * 12, -6, z(-50)), (s * 13, -6, z(-41)), (s * 8, -6, z(-38))], 1.3, goldm,
             radii=[1.2, 1.0, 0.7, 0.3])
    set_stone(3.8, 4.6, gem('#40F8D8', 1.0), goldm, (0, -7.6, z(-58)), claws=4)
    lathe([(4.6, z(4)), (9.2, z(8)), (8.6, z(11))], goldm)
    crystal(21, 6.6, ice, at=(0, 0, z(10)), rot=(180, 0, 0), tip=0.45)
    for i in range(4):
        a = TAU * i / 4 + 0.75
        crystal(12, 3, ice_l, at=(math.cos(a) * 5, math.sin(a) * 5, z(10)), rot=(180 - math.sin(a) * 34, -math.cos(a) * 34, 0),
                tip=0.6)
    for i in range(4):
        a = TAU * i / 4 + 0.6
        tube([(7 * math.cos(a), 7 * math.sin(a), z(9)), (9.4 * math.cos(a), 9.4 * math.sin(a), z(15)),
              (5 * math.cos(a), 5 * math.sin(a), z(23))], 1.1, goldm, radii=[1.1, 0.9, 0.3])


def _star():
    goldm = gold(0.13, '#FFC640')
    pale = metal('#FFF0B8', 0.08, coat=0.7)
    night = noisy(mat('#161048', rough=0.06, coat=1.0, emit='#2A1878', strength=0.5),
                  [(0.34, '#08062A'), (0.48, '#24147A'), (0.58, '#6A24B0'), (0.66, '#FF50A8'), (0.74, '#1A1060')], scale=1.6,
                  detail=9, distort=1.4, emit=0.5)
    rose = gem('#FF4FA8', 0.9)
    aqua = gem('#40E8FF', 0.9)
    violet = gem('#9A4CFF', 0.8)
    white = glow('#FFFDF0', 4.0)
    return goldm, pale, night, rose, aqua, violet, white


def starheart_core():
    """The newborn star: a churning surface in a thin corona, face-on."""
    goldm, pale, night, rose, aqua, violet, white = _star()
    plasma = noisy(mat('#000000', rough=1.0, emit='#FFD060', strength=1.0),
                   [(0.37, '#B00848'), (0.45, '#FF3A10'), (0.52, '#FF8C00'), (0.59, '#FFCC20'), (0.69, '#FFFAD0')], scale=2.0,
                   detail=10, distort=2.4, emit=1.0)
    nodes, links, bsdf = plasma.node_tree.nodes, plasma.node_tree.links, plasma.node_tree.nodes['Principled BSDF']
    colour = bsdf.inputs['Emission Color'].links[0].from_socket
    for lk in list(bsdf.inputs['Base Color'].links):
        links.remove(lk)
    bsdf.inputs['Base Color'].default_value = (0, 0, 0, 1)
    bsdf.inputs['Specular IOR Level'].default_value = 0.0
    lw = nodes.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.5
    sq = nodes.new('ShaderNodeMath')
    sq.operation = 'POWER'
    sq.inputs[1].default_value = 2.6
    links.new(lw.outputs['Facing'], sq.inputs[0])
    mix = nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    links.new(sq.outputs[0], mix.inputs['Factor'])
    links.new(colour, mix.inputs['A'])
    mix.inputs['B'].default_value = lin('#FF1478')
    links.new(mix.outputs['Result'], bsdf.inputs['Emission Color'])
    ball(24, plasma, detail=6)
    rimglow = fresnel('#FFF4B0', '#FF2880', emit=1.4, mid='#FFC850', metal_=0.0)
    torus(24.2, 1.3, rimglow, rot=(90, 0, 0))
    ball(3.8, white, at=(-7.5, -23, 9), scale=(1, 0.3, 1), detail=3)


def starheart_corona():
    """Flares, face-on: the game turns them behind the star."""
    goldm, pale, night, rose, aqua, violet, white = _star()
    fire = vcol(rough=0.5, coat=0.0, emit=0.95)
    for i in range(16):
        a = TAU * i / 16
        big = i % 4 == 0
        ln = 47 if big else 39 if i % 2 == 0 else 33
        c, s = math.cos(a), math.sin(a)
        bend = 5.4 if i % 2 else 1.0
        loft([(c * 20, 0, s * 20), (c * (ln * 0.72) - s * bend, 0, s * (ln * 0.72) + c * bend), (c * ln, 0, s * ln)],
             [7.6 if i % 2 == 0 else 4.6, 3.0 if big else 2.4, 0.1], [1.6, 1.0, 0.1], fire, n=18, sides=10, power=1.4,
             colors=['#FFF8C0', '#FFA814', '#FF2C90'] if big else ['#FFF0A0', '#FF8A18', '#C81488'])


def starheart_ring1():
    """The broad golden band, set with jewels."""
    goldm, pale, night, rose, aqua, violet, white = _star()

    def band(u, v):
        a, b = v * TAU, u * TAU
        r = 44 + 4.6 * math.cos(b)
        return (r * math.cos(a), 1.7 * math.sin(b), r * math.sin(a)), None

    ice = mat('#28D8F0', metal=0.6, rough=0.3, coat=0.8, emit='#10B8E0', strength=0.55)
    surface(17, 120, band, ice, caps=False)
    for r, t in ((48.8, 1.35), (39.2, 1.1)):
        torus(r, t, pale, rot=(90, 0, 0))
    for i in range(8):
        a = TAU * i / 8 + PI / 8
        ball(4.0, rose if i % 2 else violet, at=(44 * math.cos(a), -2.2, 44 * math.sin(a)), scale=(1, 0.7, 1), detail=3)
        b = TAU * i / 8
        ball(1.7, white, at=(44 * math.cos(b), -2.2, 44 * math.sin(b)), detail=2)


def starheart_ring2():
    """A fine far orbit of light, strung with little stars."""
    goldm, pale, night, rose, aqua, violet, white = _star()
    # soft satin: mirror stripes on a thin hoop turn to speckle once it is tipped
    satin = mat('#E0B8FF', metal=0.6, rough=0.42, coat=0.4, emit='#B060F0', strength=0.9)
    torus(57, 2.3, satin, rot=(90, 0, 0))
    for i in range(6):
        a = TAU * i / 6
        plate(star_outline(5.0, 1.9, 4), 3, white if i % 2 else pale, at=(57 * math.cos(a), -2, 57 * math.sin(a)), bevel=1.0)


def _planet(r, stops, ringed, seed):
    goldm, pale, night, rose, aqua, violet, white = _star()
    m = noisy(mat('#8060FF', rough=0.18, coat=1.0, emit='#8060FF', strength=0.3), stops, scale=1.1 + seed * 0.2,
              stretch=(1, 1, 3.2), distort=0.8, emit=0.3)
    ball(r, m, detail=5)
    if ringed:
        torus(r * 1.75, r * 0.15, pale, rot=(17, -22, 0))
        torus(r * 1.42, r * 0.08, rose, rot=(17, -22, 0))


def starheart_planet1():
    _planet(8, [(0.38, '#1C6CFF'), (0.48, '#40E8FF'), (0.56, '#E8FFFF'), (0.66, '#2A50E0')], True, 1)


def starheart_planet2():
    _planet(7, [(0.38, '#FF2A6A'), (0.5, '#FF8A50'), (0.6, '#FFE090'), (0.7, '#D8207A')], False, 2)


def starheart_head():
    """Wings of night sky that cradle the star; the star itself is a separate part."""
    goldm, pale, night, rose, aqua, violet, white = _star()
    with head(rot=(7, 0, 10)):
        # a crescent bound in gold, its horns flaring high on either side of the star
        def arc(u, side=0.0, depth=0.0):
            t = math.radians(146 + 248 * u)
            fat = math.sin(PI * u) ** 0.7
            flare = max(0.0, (abs(u - 0.5) * 2 - 0.55) / 0.45) ** 2
            r = 36 + 11 * flare + (2.0 + 8.0 * fat) * side
            return (r * math.cos(t) * 1.03, depth, r * math.sin(t))

        def crescent(u, v):
            a = v * TAU
            fat = math.sin(PI * u) ** 0.7
            x, _, zz = arc(u, math.cos(a) * 0.92)
            return (x, (1.6 + 8.0 * fat) * math.sin(a), zz), None

        sky = noisy(mat('#0C0830', rough=0.22, coat=0.6, emit='#1C1060', strength=0.45),
                    [(0.36, '#04031A'), (0.5, '#120A50'), (0.6, '#3C1488'), (0.68, '#C83C90'), (0.76, '#0C0838')], scale=1.8,
                    detail=9, distort=1.4, emit=0.45)
        surface(84, 28, crescent, sky, caps=True)
        for side, th in ((0.95, 2.3), (-0.95, 1.8)):
            tube([arc(i / 32, side, -(1.2 + 4.6 * math.sin(PI * i / 32) ** 0.7)) for i in range(33)], th, goldm,
                 radii=[0.45 + 0.75 * math.sin(PI * (i + 0.5) / 33) for i in range(33)])
        R = seeded(6)
        for i in range(30):
            u = R.uniform(0.08, 0.92)
            fat = math.sin(PI * u) ** 0.7
            x, _, zz = arc(u, R.uniform(-0.55, 0.55))
            ball(R.uniform(0.4, 1.15), white, at=(x, -(2.0 + 8.0 * fat), zz), detail=1)
        # horns of the crescent ending in stars
        for u, m in ((0.0, rose), (1.0, aqua)):
            x, _, zz = arc(u)
            plate(star_outline(10.5, 4.0), 4, pale, at=(x, -2, zz + 3), bevel=1.5, taper=0.8)
            ball(2.8, m, at=(x, -5.4, zz + 3), detail=2)
        # blades of starlight fanning out behind, longer on the trailing side
        for ang, ln, w, m in ((30, 30, 6.4, violet), (6, 34, 7.0, aqua), (-19, 24, 5.4, rose), (150, 24, 5.2, violet),
                              (207, 15, 4.0, aqua), (-43, 15, 3.8, violet)):
            a = math.radians(ang)
            x, zz = 37 * math.cos(a), 37 * math.sin(a)
            crystal(ln, w, m, at=(x, 8, zz), rot=(0, 90 - ang, 0), tip=0.66)
            torus(w * 0.95, 1.2, goldm, at=(x + 8 * math.cos(a), 8, zz + 8 * math.sin(a)), rot=(0, 90 - ang, 0))
        # claws reaching up around the star
        for s in (-1, 1):
            tube([(s * 15, -7, -34), (s * 27, -18, -24), (s * 30, -22, -12), (s * 27, -22, -3)], 3.0, goldm,
                 radii=[1.4, 1.05, 0.75, 0.2])
            ball(2.7, aqua, at=(s * 29.5, -24, -15), detail=2)
        set_stone(6.4, 7.0, rose, goldm, (0, -14.5, -37), sides=8, claws=4)
        # striking boss: a golden sun-star
        bar(-43, 12, 12, sky, bevel=2.2)
        torus(12.4, 1.9, goldm, at=(-38.5, 0, 0), rot=(0, 90, 0))
        torus(12.4, 1.2, pale, at=(-45, 0, 0), rot=(0, 90, 0))
        bar(-50.5, 15.5, 6, goldm, sides=10, bevel=2.4)
        for i in range(8):
            a = TAU * i / 8
            crystal(12 if i % 2 == 0 else 8.5, 3.8, pale, at=(-51, 11.5 * math.cos(a), 11.5 * math.sin(a)),
                    rot=(math.degrees(-a) + 90, -34, 0), tip=0.75)
        ball(8.2, rose, at=(-54, 0, 0), scale=(0.55, 1, 1), detail=2)
        bar(40, 10.5, 9, goldm, sides=10, bevel=2.4)
        torus(10.8, 1.2, pale, at=(43, 0, 0), rot=(0, 90, 0))
        socket(night, goldm, 11, -34, -46)


def starheart_haft():
    goldm, pale, night, rose, aqua, violet, white = _star()
    haft(night, leather('#2A1470'), leather('#FFD060'), goldm, top=-44)
    for ph, m in ((0, goldm), (PI, pale)):
        tube(helix(z(-34), z(-48), 6.0, 1.3, phase=ph), 1.0, m)
    for y, x in ((-39, 0), (-12, 0)):
        if y < -30:
            plate(star_outline(6.4, 2.6), 3, pale, at=(x, -8.4, z(y)), bevel=1.1, taper=0.8)
            ball(1.6, aqua, at=(x, -10.4, z(y)), detail=2)
    lathe([(4.6, z(4)), (9.0, z(8)), (8.4, z(11))], goldm)
    ball(6.8, night, at=(0, 0, z(17)))
    torus(9.6, 1.0, pale, at=(0, 0, z(17)), rot=(76, 22, 0))
    plate(star_outline(5.4, 2.2), 3, white, at=(0, -8, z(17)), bevel=0.9)
    loft([(0, 0, z(22)), (0, 0, z(26)), (0, 0, z(33))], [3.2, 2.4, 0.15], [3.2, 2.4, 0.15], goldm, n=8, sides=10)


# ====================================================================== the catalogue
def P(name, **kw):
    return (name, kw)


SKINS = {
    'driftwood': dict(parts=['body']),
    'copperkettle': dict(parts=['body']),
    'riverslate': dict(parts=['body']),
    'rollingpin': dict(parts=['body']),
    'sapphiretide': dict(parts=['body'], bloom=0.3),
    # the snail's head lies behind the body
    'toadstool': dict(parts=['snail', 'body'], bloom=0.2),
    'clockwork': dict(parts=['body', 'gear', 'cog', 'key', 'hands'], bloom=0.2,
                      still=[P('gear', at=(27, -103)), P('cog', at=(-29, -101)), P('key', at=(0, -117)), P('body'),
                             P('hands', at=(-1, -82), rot=40)]),
    'frostpine': dict(parts=['body'], bloom=0.17),
    'amethyst': dict(parts=['haft', 'head', 'shard'], bloom=0.4,
                     still=[P('shard', at=(-55, -112), k=0.8), P('haft'), P('head'), P('shard', at=(56, -62)),
                            P('shard', at=(-52, -48), k=0.66)]),
    'koilantern': dict(parts=['haft', 'head', 'koi', 'koi2'], bloom=0.36,
                       still=[P('haft'), P('head'), P('koi', at=(47, -62), rot=62, k=0.92),
                              P('koi2', at=(-48, -98), rot=242, k=0.92)]),
    'thunderdrum': dict(parts=['haft', 'head', 'emblem'], bloom=0.14,
                        still=[P('haft'), P('head'), P('emblem', at=(7.3, -76.8))]),
    'phoenix': dict(parts=['wing', 'tail', 'haft', 'head'], bloom=0.22,
                    still=[P('wing', mirror=True), P('wing'), P('tail'), P('haft'), P('head')]),
    'leviathan': dict(parts=['haft', 'head', 'pearl', 'neck'], bloom=0.34,
                      still=[P('haft'), P('head'), P('pearl'), P('neck')]),
    'aurora': dict(parts=['haft', 'head', 'crown', 'flake', 'shard'], bloom=0.42,
                   still=[P('shard', at=(-60, -112)), P('haft'), P('head'), P('crown', at=(0, -68)),
                          P('flake', at=(4.6, -77.4), k=0.98), P('shard', at=(60, -52), k=0.85),
                          P('shard', at=(-56, -52), k=0.7)]),
    'starheart': dict(parts=['haft', 'head', 'core', 'corona', 'ring1', 'ring2', 'planet1', 'planet2'], bloom=0.34,
                      still=[P('ring2', at=(0, -80), rot=-22, sy=0.3, half='back'),
                             P('ring1', at=(0, -80), rot=18, sy=0.33, half='back'),
                             P('corona', at=(0, -80)), P('haft'), P('head'), P('core', at=(0, -80)),
                             P('ring1', at=(0, -80), rot=18, sy=0.33, half='front'),
                             P('ring2', at=(0, -80), rot=-22, sy=0.3, half='front'),
                             P('planet1', at=(54, -104)), P('planet2', at=(47, -52))]),
}

# parts the game places itself: modelled about the middle of the frame
SPRITES = {'gear', 'cog', 'key', 'hands', 'shard', 'koi', 'koi2', 'emblem', 'crown', 'flake', 'core', 'corona',
           'ring1', 'ring2', 'planet1', 'planet2'}
# the aurora crown is modelled in place; it only bobs
IN_PLACE = {('aurora', 'crown')}


def aurora_texture(path, w=384, h=160):
    """Vertical curtains of light: a bright lower hem fading upward from green through violet to rose."""
    import numpy as np

    rng = np.random.default_rng(9)
    x = np.linspace(0, 1, w, endpoint=False)

    def waves(freqs):
        return sum(np.sin(2 * PI * f * x + rng.uniform(0, TAU)) / (1 + i * 0.6) for i, f in enumerate(freqs))

    hem = 0.80 + 0.07 * waves((1, 3))
    rays = np.clip(0.55 + 0.2 * waves((3, 7, 13, 23)) + 0.16 * waves((31, 47)), 0.05, 1.0)
    reach = 0.5 + 0.13 * waves((2, 5, 11))
    y = np.linspace(0, 1, h)[:, None]
    up = (hem[None, :] - y) / np.clip(reach, 0.2, 0.9)[None, :]
    body = np.where(up >= 0, np.exp(-up * 2.1) * np.clip(up * 14 + 0.2, 0, 1), np.exp(up * 22) * 0.2)
    ends = np.clip(np.minimum(x, 1 - x) / 0.16, 0, 1) ** 1.3
    a = np.clip(body * rays[None, :] * ends[None, :] * 1.5, 0, 1)
    a *= np.clip((1 - y) / 0.06, 0, 1) * np.clip(y / 0.1, 0, 1)
    stops = [(0.0, (190, 255, 220)), (0.12, (40, 255, 170)), (0.42, (30, 200, 255)), (0.72, (140, 100, 255)), (1.1, (255, 80, 190))]
    t = np.clip(up, 0, 1.1)
    rgb = np.stack([np.interp(t, [p for p, _ in stops], [c[i] for _, c in stops]) for i in range(3)], axis=-1)
    img = np.dstack([rgb, a * 255]).astype(np.uint8)
    Image.fromarray(img, 'RGBA').save(path, 'WEBP', quality=80, alpha_quality=80, method=6)


def backdrop(skin, canvas):
    """Light that belongs behind a Celestial even in a still picture."""
    if skin != 'aurora':
        return
    tex = Image.open(os.path.join(OUT, 'aurora_veil.webp')).convert('RGBA')
    for cx, cy, w, h, rot, k in ((-6, -112, 180, 84, -7, 0.85), (14, -96, 140, 66, 12, 0.6)):
        layer = tex.resize((int(w * PPU), int(h * PPU)), Image.LANCZOS)
        layer.putalpha(layer.getchannel('A').point(lambda v: int(v * k)))
        layer = layer.rotate(-rot, resample=Image.BICUBIC, expand=True)
        px, py = to_px(cx, cy)
        big = Image.new('RGBA', (SIZE * 3, SIZE * 3), (0, 0, 0, 0))
        big.paste(layer, (int(SIZE + px - layer.width / 2), int(SIZE + py - layer.height / 2)))
        canvas.alpha_composite(big.crop((SIZE, SIZE, SIZE * 2, SIZE * 2)))


def render_part(skin, part, samples):
    sc = scene(samples)
    globals()[f'{skin}_{part}']()
    sc.render.resolution_x = sc.render.resolution_y = SIZE
    os.makedirs(RAW, exist_ok=True)
    path = os.path.join(RAW, f'{skin}_{part}.png')
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


FADE_RIGHT = {('leviathan', 'neck'): (5.0, 15.5)}


def finished(skin, part):
    """The raw render with its baked glow and keyline."""
    img = Image.open(os.path.join(RAW, f'{skin}_{part}.png')).convert('RGBA')
    k = SKINS[skin].get('bloom', 0)
    if k:
        img = L.bloom(img, k, radius=0.015, threshold=196)
    solid = img.getchannel('A').point(lambda v: 255 if v > 150 else 0)
    grown = solid.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(0.7))
    grown = grown.point(lambda v: int(v * 0.92))
    base = Image.new('RGBA', img.size, (34, 20, 24, 0))
    base.putalpha(grown)
    base.alpha_composite(img)
    if (skin, part) in FADE_RIGHT:
        # this part's end lies over its neighbour: melt it in so no keyline crosses the join
        x0, x1 = (to_px(x, 0)[0] for x in FADE_RIGHT[(skin, part)])
        ramp = Image.new('L', (SIZE, 1))
        ramp.putdata([int(255 * max(0.0, min(1.0, (x1 - i) / (x1 - x0)))) for i in range(SIZE)])
        base.putalpha(ImageChops.multiply(base.getchannel('A'), ramp.resize(base.size)))
    return base


def bbox_of(img):
    box_ = img.getchannel('A').point(lambda v: 255 if v > 5 else 0).getbbox()
    x0, y0, x1, y1 = box_
    return max(0, x0 - 1), max(0, y0 - 1), min(SIZE, x1 + 1), min(SIZE, y1 + 1)


def design_box(box_):
    x0, y0, x1, y1 = box_
    return [round(x0 / PPU - SPAN / 2, 2), round(y0 / PPU + CY - SPAN / 2, 2), round((x1 - x0) / PPU, 2),
            round((y1 - y0) / PPU, 2)]


def to_px(x, y):
    return (x + SPAN / 2) * PPU, (y - CY + SPAN / 2) * PPU


def stamp(canvas, img, at=None, rot=0.0, k=1.0, sy=1.0, mirror=False, half=None):
    """Composite a part onto the still the way the game would draw it (rot clockwise, degrees)."""
    if mirror:
        img = img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    if at is None:
        canvas.alpha_composite(img)
        return
    cx, cy = SIZE / 2, SIZE / 2  # a sprite part's own centre is the middle of its render
    layer = img
    if half:
        # which half of a ring lies behind the star: the upper one, before it is tipped
        mask = Image.new('L', img.size, 0)
        mask.paste(255, (0, 0, SIZE, SIZE // 2) if half == 'back' else (0, SIZE // 2, SIZE, SIZE))
        layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
        layer.paste(img, (0, 0), mask)
    if sy != 1.0 or k != 1.0:
        w, h = max(1, int(SIZE * k)), max(1, int(SIZE * k * sy))
        small = layer.resize((w, h), Image.LANCZOS)
        layer = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
        layer.paste(small, (int(cx - w / 2), int(cy - h / 2)))
    if rot:
        layer = layer.rotate(-rot, resample=Image.BICUBIC, center=(cx, cy))
    px, py = to_px(*at)
    big = Image.new('RGBA', (SIZE * 3, SIZE * 3), (0, 0, 0, 0))
    big.paste(layer, (int(SIZE + px - cx), int(SIZE + py - cy)))
    canvas.alpha_composite(big.crop((SIZE, SIZE, SIZE * 2, SIZE * 2)))


STILL_PX = 384


def export(skin, quality=82):
    spec = SKINS[skin]
    os.makedirs(OUT, exist_ok=True)
    meta = {'parts': {}}
    images = {p: finished(skin, p) for p in spec['parts']}
    main = images['head' if 'head' in images else 'body']
    band = main.getchannel('A').point(lambda v: 255 if v > 170 else 0)
    px0, py0 = to_px(-SPAN / 2, -92)
    px1, py1 = to_px(0, -68)
    hit = band.crop((0, int(py0), int(px1), int(py1))).getbbox()
    meta['face'] = round(SPAN / 2 - hit[0] / PPU, 1) if hit else 46
    single = spec['parts'] == ['body']
    for part, img in images.items():
        box_ = bbox_of(img)
        crop = img.crop(box_)
        d = design_box(box_)
        if part in SPRITES and (skin, part) not in IN_PLACE:
            d = [d[0], round(d[1] - CY, 2), d[2], d[3]]
        meta['parts'][part] = d
        name = f'{skin}.webp' if single else f'{skin}_{part}.webp'
        crop.save(os.path.join(OUT, name), 'WEBP', quality=quality, alpha_quality=88, method=6)
    canvas = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    for part, kw in spec.get('still', [P(p) for p in spec['parts']]):
        kw = dict(kw)
        if (skin, part) in IN_PLACE:
            dy = kw.pop('at', (0, CY))[1] - CY
            shifted = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
            shifted.paste(images[part], (0, int(dy * PPU)))
            canvas.alpha_composite(shifted)
            continue
        stamp(canvas, images[part], **kw)
    vx0, vy0, vx1, vy1 = bbox_of(canvas)
    meta['view'] = [round((vx0 + vx1) / 2 / PPU - SPAN / 2, 1), round((vy0 + vy1) / 2 / PPU + CY - SPAN / 2, 1),
                    round(max(vx1 - vx0, vy1 - vy0) / PPU, 1)]
    under = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    backdrop(skin, under)
    under.alpha_composite(canvas)
    canvas = under
    box_ = bbox_of(canvas)
    crop = canvas.crop(box_)
    side = int(max(crop.size) * 1.02)
    square = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    square.paste(crop, ((side - crop.width) // 2, (side - crop.height) // 2))
    square.save(os.path.join(SCRATCH, f'still_{skin}.png'))
    if not single:
        square.resize((STILL_PX, STILL_PX), Image.LANCZOS).save(os.path.join(OUT, f'{skin}.webp'), 'WEBP', quality=quality,
                                                               alpha_quality=88, method=6)
    return meta


def write_meta(meta):
    lines = ['// Written by art/skins.py: where each rendered part sits, in hammer design units.',
             'export type Box = readonly [x: number, y: number, w: number, h: number];',
             'export interface SkinMeta {',
             '  /** How far the striking face reaches left of the head centre. */',
             '  face: number;',
             '  /** Centre and side of the square that holds the whole skin at rest. */',
             '  view: readonly [cx: number, cy: number, side: number];',
             '  /** Parts placed by the game are boxed about their own centre, the rest about the grip. */',
             '  parts: Record<string, Box>;',
             '}',
             'export const SKIN_META: Record<string, SkinMeta> = {']
    for skin in SKINS:
        if skin not in meta:
            continue
        m = meta[skin]
        parts = ', '.join(f'{p}: {json.dumps(b)}' for p, b in m['parts'].items())
        lines.append(f'  {skin}: {{ face: {m["face"]}, view: {json.dumps(m["view"])}, parts: {{ {parts} }} }},')
    lines.append('};')
    with open(META_TS, 'w') as f:
        f.write('\n'.join(lines) + '\n')


def sheet(path, names, cell=384, cols=5):
    rows = (len(names) + cols - 1) // cols
    canvas = Image.new('RGBA', (cols * cell, rows * cell), (54, 34, 28, 255))
    for i, n in enumerate(names):
        p = os.path.join(SCRATCH, f'still_{n}.png')
        if not os.path.exists(p):
            continue
        im = Image.open(p).convert('RGBA').resize((cell, cell), Image.LANCZOS)
        canvas.alpha_composite(im, ((i % cols) * cell, (i // cols) * cell))
    canvas.convert('RGB').save(path)


def main():
    args = sys.argv[1:]
    samples, export_only, sheet_path, only = 56, False, os.path.join(SCRATCH, 'sheet.png'), None
    names = []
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
    todo = names or list(SKINS)
    os.makedirs(SCRATCH, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    aurora_texture(os.path.join(OUT, 'aurora_veil.webp'))
    if not export_only:
        for n in todo:
            skin, _, part = n.partition(':')
            for p in ([part] if part else SKINS[skin]['parts']):
                render_part(skin, p, samples)
                print('RENDERED', skin, p, flush=True)
    meta = {}
    for skin in SKINS:
        if all(os.path.exists(os.path.join(RAW, f'{skin}_{p}.png')) for p in SKINS[skin]['parts']):
            meta[skin] = export(skin)
    write_meta(meta)
    sheet(sheet_path, list(SKINS))
    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print('TOTAL', total, 'bytes;', 'faces', {k: v['face'] for k, v in meta.items()}, flush=True)


if __name__ == '__main__':
    main()
