"""Treasure Vault skins, version 8, lane 2b: Storm in a Bottle, Winter Globe, Bell Jelly, Writer's Weight.

    python art/skins6b.py [skin[:part] ...] [--samples 24] [--small] [--export] [--sheet out.png]

Raw renders go to GEAR_SCRATCH; --export writes the pictures and measures through skins_lib.export.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Vector, noise  # noqa: E402
from PIL import Image, ImageFilter  # noqa: E402

import hammers_lib as L  # noqa: E402
import skins_lib as K  # noqa: E402
from skins import billow, head, socket  # noqa: E402
from skins2 import glass_material  # noqa: E402
from skins_lib import (HZ, SPAN, U, along_x, ball, bar, box, crystal, cyl, fresnel, gem, glow, gold, grain, group,  # noqa: E402
                       haft, helix, interp, jewel, lathe, leather, lin, loft, mat, metal, mesh_obj, noisy, plate, ramp, ring_plate, rock,
                       rope, seeded, set_stone, spline, surface, torus, tube, vcol, z)

SCRATCH = os.path.join(os.environ.get('GEAR_SCRATCH', '/tmp/skins6b'))
RAW = os.path.join(SCRATCH, 'raw')
PPU = 4.6
SIZE = int(SPAN * PPU)
TAU, PI = math.tau, math.pi


def walnut(axis='x', scale=1.4):
    return grain('#4A2210', '#8C4A22', '#C47C3E', axis=axis, scale=scale, rough=0.34, coat=0.5, bump=0.25)


def brass_set():
    return gold(0.2, '#F2AE34'), metal('#FFDC82', 0.16, coat=0.5), metal('#A8620C', 0.34)


def smooth_profile(pts, n):
    """[(radius, height)] through a spline."""
    return [(max(0.02, p.x), p.z) for p in spline([(r, 0, h) for r, h in pts], n)]


def patch(fn, u0, u1, v0, v1, m, n=14):
    """A piece of a surface fn(u, v) -> point: the reflection of a window."""
    return surface(n, n, lambda u, v: (fn(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v), None), m, wrap=False, caps=False)


# ====================================================================== Storm in a Bottle
FLASK = smooth_profile([(12.5, -36), (12.5, -29), (15, -24), (22.5, -17.5), (29.5, -8), (32, 3), (32, 14), (29, 25), (23, 32), (17, 35)], 60)
LIFT = 5  # the bottle lies a little above the head centre


def flask_r(x):
    for (r0, x0), (r1, x1) in zip(FLASK, FLASK[1:]):
        if x0 <= x <= x1:
            return r0 + (r1 - r0) * (x - x0) / max(1e-6, x1 - x0)
    return FLASK[0][0] if x < FLASK[0][1] else FLASK[-1][0]


def on_flask(x, a, off=0.0):
    r = flask_r(x) + off
    return (x, r * math.cos(a), r * math.sin(a) + LIFT)


def _storm_mats():
    brass, pale, dark = brass_set()
    cork = noisy(mat('#C98F55', rough=0.72, coat=0.08), [(0.34, '#6B3814'), (0.48, '#B87232'), (0.7, '#E2A960')], scale=6.5, detail=5, bump=0.45)
    hemp = mat('#C08A44', rough=0.75, coat=0.0)
    return brass, pale, dark, cork, hemp


def ring_rope(x, r, m, coil=1.25, strand=1.25, zz=LIFT):
    rope([(x, r * math.cos(a), r * math.sin(a) + zz) for a in [TAU * i / 24 for i in range(26)]], m, coil=coil, strand=strand, pitch=9)


def stormglass_head():
    brass, pale, dark, cork, hemp = _storm_mats()
    sky = vcol(rough=0.12, coat=1.0, emit=0.3, rim='#A8DCE8', rim_strength=0.6)
    stops = ramp(['#1F6472', '#3FA0A8', '#23526A', '#142C46', '#0C1930'], 40)
    with head(rot=(8, 0, 18)):
        def body(u, v):
            r, x = FLASK[int(u * (len(FLASK) - 1))]
            a = v * TAU
            k = 0.5 + 0.5 * math.sin(a) + 0.05 * math.sin(x * 0.2 + a * 2)
            return (x, r * math.cos(a), r * math.sin(a) + LIFT), stops[int(max(0, min(1, k)) * 39)]
        surface(len(FLASK), 96, body, sky)
        # the cork: a fat turned plug, the striking face, hooped in brass
        c = along_x(lathe([(15, -61.5), (17.6, -60), (18.2, -57), (16.8, -47), (14.5, -40), (12, -37)], cork, sides=72))
        c.location = K.V(0, 0, LIFT)
        bar(-50, 18.6, 4.6, brass, bevel=1.2, zz=LIFT)
        for s in (-52.3, -47.7):
            torus(18.5, 0.75, pale, at=(s, 0, LIFT), rot=(0, 90, 0))
        # the lip and the rope whipping round the neck
        torus(13.6, 3.0, brass, at=(-38, 0, LIFT), rot=(0, 90, 0))
        for i in range(4):
            ring_rope(-33.6 + i * 3.1, 13.9 + (1.2 if i == 3 else 0), hemp)
        # the foot
        foot = along_x(lathe([(26.5, 27.5), (29, 28.4), (28.6, 31), (24.5, 35), (21, 38), (22.5, 41), (22.5, 45), (19, 46.5)], brass, sides=72))
        foot.location = K.V(0, 0, LIFT)
        torus(28.4, 1.2, pale, at=(29, 0, LIFT), rot=(0, 90, 0))
        torus(22.6, 1.0, pale, at=(43, 0, LIFT), rot=(0, 90, 0))
        for i in range(12):
            a = TAU * i / 12
            ball(1.4, pale, at=(32.6, 27.4 * math.cos(a), 27.4 * math.sin(a) + LIFT), detail=3)
        # the sling: ropes over the shoulder that frame the window
        for a in (110, 238):
            a = math.radians(a)
            rope([on_flask(x, a, 1.3) for x in range(-22, 29, 5)], hemp, coil=1.15, strand=1.2, pitch=9)
        ring_rope(24, flask_r(24) + 1.4, hemp)
        # saddle under the bottle, riveted
        sad = walnut('x', 1.5)
        patch(lambda x, a: on_flask(x, a, 3.4), -11, 20, math.radians(222), math.radians(318), sad, 30).modifiers.new('s', 'SOLIDIFY').thickness = 3 * U
        for x in (-8.5, 17.5):
            tube([on_flask(x, math.radians(d), 4.2) for d in range(224, 317, 8)], 1.7, brass)
            ball(2.0, pale, at=on_flask(x, math.radians(226), 5), detail=3)
        socket(brass, pale, 11.5, -26, -41, at_x=4)
        # the barometer: it has seen this coming
        cyl(11.5, 6, brass, at=(4, -20, -27), rot=(90, 0, 0), bevel=2)
        cyl(9.2, 1.6, mat('#FFF4DC', rough=0.3, coat=0.8, emit='#FFE8BC', strength=0.2), at=(4, -23, -27), rot=(90, 0, 0), bevel=0.3)
        torus(9.8, 1.4, pale, at=(4, -23.4, -27), rot=(90, 0, 0))
        ink = mat('#3A2414', rough=0.5)
        for i in range(7):
            a = math.radians(-20 + i * 220 / 6)
            tube([(4 + 6.4 * math.cos(a), -24, -27 + 6.4 * math.sin(a)), (4 + 8 * math.cos(a), -24, -27 + 8 * math.sin(a))], 0.6, ink)
        tube([(5.6, -24.4, -28.2), (-1.8, -24.4, -22.4)], 0.95, mat('#C9261E', rough=0.3, coat=0.6), radii=[1.2, 0.3])
        ball(1.5, brass, at=(4, -24.4, -27), detail=3)
        # the mast of the wind cups
        lathe([(5.4, 35), (6, 37), (3.4, 39), (2.2, 41), (1.9, 49), (0.4, 50)], brass, at=(6, 0, 0), sides=32)


def stormglass_haft():
    brass, pale, dark, cork, hemp = _storm_mats()
    K.haft(walnut('z'), leather('#3D586B'), hemp, brass, top=-48)
    tube(helix(z(-34.5), z(-44), 6.0, 2.6), 1.1, hemp)
    lathe([(4.6, z(4)), (9, z(7)), (9.4, z(10)), (6, z(12))], brass)
    # a drop of amber lightning in claws
    jewel(8, 9.6, gem('#FFB52E', 0.55), at=(0, 0, z(19.5)), sides=10, height=0.8)
    for s in (-1, 1):
        tube([(s * 7, -1, z(9)), (s * 9.6, -2, z(17)), (s * 5.2, -3, z(27))], 1.3, pale, radii=[1.2, 1, 0.5])
    ball(2.2, pale, at=(0, 0, z(30)), detail=3)


def stormglass_puff():
    """One piece of cloud, lit from below by the storm in it; the game sends several round inside the glass."""
    m = vcol(rough=0.45, coat=0.25, emit=0.22)
    billow([(-9, 0, -1, 6.5), (-2, -1, 3, 8.6), (7, 0, 1, 7.4), (12.5, 0, -2.5, 4.6), (-14, 0, -3, 4.2), (1, -2, -3, 6.5)], m,
           ['#FFA820', '#FFB840', '#F4B466', '#9A8F92', '#6E8CA4', '#B4D0E0', '#F6FCFF'])


def stormglass_cup():
    """One cup of the wind meter; the game draws the arms and turns three of these round the mast."""
    brass, pale, dark, cork, hemp = _storm_mats()
    inside = mat('#5A2C0C', rough=0.55, metal=0.3)
    g = [lathe([(0.3, -8.2), (4, -7.2), (6.8, -4.2), (7.9, 0), (6.8, 0.2), (6, -2.6), (3.4, -5.4), (0.3, -6.4)], brass, sides=48),
         torus(7.4, 0.9, pale), ball(6.2, inside, at=(0, 0, -1.2), scale=(1, 1, 0.55), detail=4)]
    group(g, rot=(68, 0, 32))


def stormglass_glass():
    """What the glass itself adds, laid over the weather."""
    with head(rot=(8, 0, 18)):
        g = glass_material('#FFFFFF', '#DDF6FF', 3.0, 0.62)
        surface(60, 80, lambda u, v: (on_flask(-22 + 49 * u, math.radians(-38 + 256 * v), 0.6), None), g, wrap=False, caps=False)
        w = glow('#FFFFFF', 1.3)
        d = math.radians
        patch(lambda x, a: on_flask(x, a, 1.1), -13, -4, d(128), d(152), w)
        patch(lambda x, a: on_flask(x, a, 1.1), -1.6, 2.4, d(126), d(149), w)
        patch(lambda x, a: on_flask(x, a, 1.1), 6, 19, d(214), d(219), w)


# ====================================================================== Winter Globe
GLOBE, GLOBE_Z, LOG_Z = 27.5, 33, -7


def _winter_mats():
    brass, pale, dark = brass_set()
    steel = metal('#9DB8DC', 0.2, coat=0.6)
    steel_l = metal('#DCE8F8', 0.14, coat=0.6)
    snow = noisy(mat('#F4F8FF', rough=0.6, coat=0.2, emit='#A9C8F0', strength=0.16), [(0.4, '#DCE9FA'), (0.6, '#FFFFFF')], scale=5, bump=0.2)
    return brass, pale, dark, steel, steel_l, snow


def snowglobe_head():
    brass, pale, dark, steel, steel_l, snow = _winter_mats()
    wood = walnut('x', 1.2)
    with head(rot=(9, 0, 18)):
        log = along_x(lathe(smooth_profile([(20.5, -45), (21, -39), (17.4, -33), (15.6, -26), (17.6, -14), (18.4, 0), (17.6, 14), (15.6, 26), (17.4, 33), (21, 39), (20.5, 45)], 70), wood, sides=80))
        log.location = K.V(0, 0, LOG_Z)
        for s in (-1, 1):
            along_x(lathe([(20.8, -3.4), (22.8, -2.6), (22.8, 2.6), (20.8, 3.4)], steel, sides=80)).location = K.V(s * 40.5, 0, LOG_Z)
            for t in (-3, 3):
                torus(22.4, 0.8, steel_l, at=(s * 40.5 + t, 0, LOG_Z), rot=(0, 90, 0))
            for i in range(10):
                a = TAU * i / 10 + 0.2
                ball(1.4, steel_l, at=(s * 40.5, 23 * math.cos(a), 23 * math.sin(a) + LOG_Z), detail=3)
            torus(16.4, 0.9, brass, at=(s * 26, 0, LOG_Z), rot=(0, 90, 0))
            # the striking face: end grain set in a turned rim
            face = along_x(lathe([(19.6, -1.5), (19, 1.2), (15.5, 2.4), (14.4, 1.4), (6, 2.2), (0.3, 2.6)], wood, sides=80))
            face.location = K.V(s * 46, 0, LOG_Z)
            face.scale = (1, 1, s)
        for i in range(6):
            a = TAU * i / 6 + PI / 2
            c, q = math.cos(a), math.sin(a)
            tube([(0, -18.8, LOG_Z), (9 * c, -18.2 + 2.2 * q * q, LOG_Z + 9 * q)], 0.95, steel_l)
            for b in (a - 0.8, a + 0.8):
                tube([(5.2 * c, -18.9 + q * q, LOG_Z + 5.2 * q), (5.2 * c + 3 * math.cos(b), -18.7 + 1.6 * q * q, LOG_Z + 5.2 * q + 3 * math.sin(b))], 0.65, steel_l)
        jewel(2.6, 2.6, gem('#2F86F0', 0.5), at=(0, -19.6, LOG_Z), sides=6)
        # the mount: a walnut dish and a steel crown with sapphires
        lathe([(20, 5), (25.5, 7), (26.4, 10), (24, 13.5), (22, 14)], wood, sides=80)
        lathe([(23.6, 12), (26, 12.8), (26.4, 15.8), (24.4, 17.6), (22, 17)], steel, sides=80)
        torus(26.2, 0.9, steel_l, at=(0, 0, 13.2))
        torus(25, 0.9, steel_l, at=(0, 0, 17.4))
        for i, a in enumerate((-150, -90, -30)):
            a = math.radians(a)
            set_stone(3.6 if i == 1 else 2.6, 3.6 if i == 1 else 2.6, gem('#2F86F0', 0.5), pale, (27 * math.cos(a), 27 * math.sin(a), 12), rot=(0, 0, math.degrees(a) + 90), sides=8, claws=0)
        socket(steel, steel_l, 11, -22, -38)

        # the night inside: the far wall of the ball, seen through the near one
        sky = vcol(rough=0.8, coat=0.0, emit=0.62)
        stops = ramp(['#A8D2F4', '#6FA8E0', '#356EB8', '#1C458E', '#102860'], 40)

        def wall(u, v):
            th, a = PI * (0.02 + 0.8 * u), PI * v
            p = (GLOBE * math.sin(th) * math.cos(a), GLOBE * math.sin(th) * math.sin(a), GLOBE * math.cos(th) + GLOBE_Z)
            return p, stops[int(max(0, min(1, (math.cos(th) + 0.55) / 1.5)) * 39)]
        surface(50, 60, wall, sky, wrap=False, caps=False)
        moon = mat('#FFE08A', rough=0.9, emit='#FFE59A', strength=0.75)
        ball(3.8, moon, at=(15.5, 14, GLOBE_Z + 13), detail=4)

        def drift(u, v):
            r, a = 22.5 * max(0.01, u), v * TAU
            x, y = r * math.cos(a), r * math.sin(a)
            h = GLOBE_Z - 13.5 + 3.2 * (1 - u * u) + 1.3 * noise.noise(Vector((x * 0.09, y * 0.09, 3)))
            return (x, y, h if u < 0.985 else h - 3), None
        surface(30, 70, drift, snow)
        # the cabin: logs, a fat snowy roof, and someone at home
        timber = grain('#5A2C14', '#A05A2A', '#D08C4C', axis='x', scale=2, rough=0.5, bump=0.4)
        lamp = glow('#FFC24A', 2.4)
        before = K.L.bpy.context.scene.collection.objects[:]
        w, dpt, base = 19, 13, GLOBE_Z - 11
        box(w - 1, dpt - 1, 11.5, timber, at=(0, 0, base + 5.5), bevel=0.4)
        for i in range(5):
            for s in (-1, 1):
                cyl(1.35, w + 3, timber, at=(0, s * dpt / 2, base + 1.2 + i * 2.4), rot=(0, 90, 0), bevel=0.4, sides=14)
                cyl(1.35, dpt + 3, timber, at=(s * w / 2, 0, base + 0.4 + i * 2.4), rot=(90, 0, 0), bevel=0.4, sides=14)
        gable = [(-w / 2 - 0.5, 0), (w / 2 + 0.5, 0), (0, 9.5)]
        plate([(p[0], p[1]) for p in gable], dpt, timber, at=(0, 0, base + 11.6), bevel=0.3)
        for s in (-1, 1):
            loft([(0, 0, base + 22.6), (s * 7, 0, base + 16.6), (s * 13.4, 0, base + 10.6)], [dpt / 2 + 3] * 3, [1.8, 2.3, 1.7], snow,
                 n=16, sides=24, power=0.6, normal=(s * 0.6, 0, 0.8))
        plate([(-2.7, 0), (2.7, 0), (2.7, 6.4), (0, 8), (-2.7, 6.4)], 1.4, mat('#7A2A20', rough=0.4, coat=0.4), at=(4.2, -dpt / 2 - 1.2, base), bevel=0.4)
        ball(0.6, pale, at=(5.8, -dpt / 2 - 2.2, base + 3.4), detail=2)
        box(6.4, 1.4, 6, lamp, at=(-4.4, -dpt / 2 - 1.1, base + 5.8), bevel=0.3)
        for a_, b_ in (((-4.4, 2.8), (-4.4, 8.8)), ((-7.6, 5.8), (-1.2, 5.8))):
            tube([(a_[0], -dpt / 2 - 2, base + a_[1]), (b_[0], -dpt / 2 - 2, base + b_[1])], 0.5, timber)
        cyl(2.6, 0.8, lamp, at=(0, -dpt / 2 - 0.6, base + 15), rot=(90, 0, 0), bevel=0.2)
        box(4, 4, 9, mat('#7C8CA4', rough=0.6), at=(5.4, 1.5, base + 20), bevel=0.6)
        rock(2.9, 2.9, 1.5, snow, at=(5.4, 1.5, base + 24.8), detail=3)
        group([o for o in bpy.context.scene.collection.objects if o not in before and o.parent is None], at=(2, -1, 0), rot=(0, 0, -10))
        # two firs
        fir = vcol(rough=0.5, coat=0.3, emit=0.1)
        for x, y, h, r in ((-15, -4, 19, 6.8), (16.4, 3, 15, 5.4)):
            for k in range(3):
                b = GLOBE_Z - 11.5 + h * (0.12 + 0.27 * k)
                rr = r * (1 - 0.24 * k)
                cols = ramp(['#FFFFFF', '#E8F4FF', '#2F8468', '#1C6350'], 12)

                def tier(u, v, b=b, rr=rr, hh=h * 0.36):
                    a = v * TAU
                    q = rr * max(0.02, u) * (1 + 0.12 * u * math.sin(a * 7))
                    return (x + q * math.cos(a), y + q * math.sin(a), b + hh * (1 - u) - 0.6 * u * math.sin(a * 7)), cols[int(u * 11)]
                surface(12, 56, tier, fir, caps=False)


def snowglobe_haft():
    brass, pale, dark, steel, steel_l, snow = _winter_mats()
    haft(walnut('z'), leather('#33587F'), leather('#C9DCF2'), steel, top=-46)
    lathe([(4.6, z(4)), (9, z(7)), (9.6, z(11)), (8, z(16)), (9.8, z(21)), (6, z(25)), (0.4, z(26))], walnut('z'), sides=64)
    torus(8.2, 1.3, steel_l, at=(0, 0, z(16)))
    jewel(3.4, 3.4, gem('#2F86F0', 0.5), at=(0, -9.4, z(10.6)))


def snowglobe_bell():
    """A sleigh bell on its strap, hung by the point in the middle."""
    brass, pale, dark, steel, steel_l, snow = _winter_mats()
    red = leather('#B02A34')
    loft([(0, 0, 3), (0, 0, -4), (0, 0, -9)], [2.4, 2.4, 2.8], [1.0, 1.0, 1.0], red, n=16, sides=20, power=0.6)
    torus(2.2, 0.9, pale, at=(0, 0, -10), rot=(90, 0, 0))
    ball(7, brass, at=(0, 0, -17.6), detail=5)
    torus(7, 1.0, pale, at=(0, 0, -17.6))
    tube([(-4.4, -5.0, -20.4), (0, -5.9, -21.6), (4.4, -5.0, -20.4)], 0.9, dark)
    for s in (-1, 1):
        ball(1.5, dark, at=(s * 4.6, -4.9, -20.2), detail=3)


def snowglobe_glass():
    with head(rot=(9, 0, 18)):
        c = Vector((0, 0, GLOBE_Z))
        rim = glass_material('#FFFFFF', '#E2F2FF', 2.7, 0.8)
        top_ = lambda u, v: (tuple(c + Vector((math.sin(PI * 0.8 * u) * math.cos(v * TAU), math.sin(PI * 0.8 * u) * math.sin(v * TAU), math.cos(PI * 0.8 * u))) * (GLOBE + 0.7)), None)  # noqa: E731
        surface(60, 90, top_, rim, caps=False)
        w = glow('#FFFFFF', 1.3)

        def at_(t, a):
            return tuple(c + Vector((math.sin(t) * math.cos(a), math.sin(t) * math.sin(a), math.cos(t))) * (GLOBE + 1))
        d = math.radians
        patch(at_, d(38), d(62), d(-158), d(-138), w)
        patch(at_, d(36), d(60), d(-133), d(-123), w)
        patch(at_, d(66), d(76), d(-160), d(-142), w)
        patch(at_, d(82), d(112), d(-50), d(-45), w)


# ====================================================================== Bell Jelly
def _jelly_mats():
    brass, pale, dark = brass_set()
    glass = vcol(rough=0.06, metal_=0.2, coat=1.0, emit=0.3, rim='#D6FFF4', rim_strength=0.9)
    return brass, pale, dark, glass


BELL = smooth_profile([(10, 43), (19, 41.6), (28, 36.5), (34.6, 28), (38, 17), (38.6, 6), (37, -4), (34.5, -9)], 60)


def on_dome(u, a, off=0.0):
    """The jelly swims to the left: its crown at -x, its hem to the right. a = 180 degrees is toward us, 90 up."""
    t = max(0, min(58.999, u * 59))
    (r0, h0), (r1, h1) = BELL[int(t)], BELL[int(t) + 1]
    r, h = r0 + (r1 - r0) * (t % 1), h0 + (h1 - h0) * (t % 1)
    rr = r * (1 - 0.03 * (0.5 + 0.5 * math.cos(a * 16)) * max(0, u - 0.35)) + off
    return -h - 2, rr * math.cos(a), rr * math.sin(a)


SWIM = 15  # the bell noses a little upward, as they swim; the walnut stays level


def smooth01(k):
    k = max(0, min(1, k))
    return k * k * (3 - 2 * k)


def blend(a, b, k):
    return tuple(a[j] + (b[j] - a[j]) * k for j in range(len(a)))


def jellybell_dome():
    """One round bell of glass with its light inside: the organs are painted soft, as if seen through it."""
    d = math.radians
    glass = vcol(rough=0.07, metal_=0.15, coat=1.0, emit=0.3, rim='#B8FFF0', rim_strength=0.7)
    cols = ramp(['#0A7F8C', '#056A7E', '#045E76', '#067888', '#12A5A4', '#6FEBD4'], 60)
    honey, lamp = lin('#FFB93C'), lin('#FFF3C4')
    with head(rot=(6, SWIM, 13)):
        def dome(u, v):
            a = v * TAU
            c = cols[int(max(0, min(1, u + 0.05 * math.sin(a))) * 59)]
            # the glow in the middle of the bell, toward us
            near = math.cos(a - d(172))
            c = blend(c, lin('#3FE6D0'), 0.8 * math.exp(-((u - 0.55) / 0.24) ** 2) * max(0, near) ** 3)
            # fine canals from the crown to the hem
            c = blend(c, lin('#D8FFF2'), 0.5 * max(0, math.cos(a * 16)) ** 10 * smooth01((u - 0.3) / 0.4))
            # four horseshoes of honey light round the middle
            for mid in (d(167), d(95), d(239), d(23), d(-49)):
                da = (a - mid + PI) % TAU - PI
                x, y = (u - 0.47) / 0.135, da / 0.34
                r = math.hypot(x, y)
                open_ = smooth01((0.95 - x) / 0.5)  # the horseshoe opens toward the hem
                c = blend(c, honey, 0.95 * math.exp(-((r - 1) / 0.36) ** 2) * open_)
                c = blend(c, lamp, 0.9 * math.exp(-((r - 1) / 0.17) ** 2) * open_)
            return on_dome(u, a), c
        surface(130, 420, dome, glass, caps=False)
        along_x(lathe([(34, 4), (28, 1), (12, 0), (0.4, 0)], mat('#0A5F6C', rough=0.4, emit='#19B0A8', strength=0.3), sides=64))
        w = glow('#FFFFFF', 1.2)
        patch(lambda u, a: on_dome(u, a, 0.6), 0.2, 0.62, d(122), d(129), w)
        patch(lambda u, a: on_dome(u, a, 0.6), 0.68, 0.75, d(122), d(128), w)
        patch(lambda u, a: on_dome(u, a, 0.6), 0.72, 0.9, d(243), d(247), w)


def jellybell_skirt():
    """The frill under the bell: two pale layers in deep waves."""
    m = vcol(rough=0.2, coat=0.8, emit=0.12)
    rc = ramp(['#066E7C', '#1BAFA8', '#66DCCA', '#BDF6E6', '#F2FFFA'], 40)
    with head(rot=(6, SWIM, 13)):
        for layer, (r0, r1, long, waves, amp) in enumerate(((33.5, 43.5, 15, 11, 3.6), (27, 34, 23, 9, 3.4))):
            def frill(u, v, r0=r0, r1=r1, long=long, waves=waves, amp=amp, layer=layer):
                a = v * TAU
                q = math.sin(a * waves + layer)
                fine = math.sin(a * waves * 3 + 1)
                r = r0 + (r1 - r0) * math.sin(u * PI / 2) + u * u * (amp * q + 0.6 * fine)
                x = 4 + long * u + u * u * (4.2 * math.cos(a * waves + layer) + 0.7 * fine)
                k = 0.05 + 0.68 * u ** 1.6 + 0.27 * q * u
                return (x, r * math.cos(a), r * math.sin(a)), rc[int(max(0, min(1, k)) * 39)]
            surface(26, 460, frill, m, caps=False)
            tube([frill(1.0, i / 230)[0] for i in range(230)], 0.8, mat('#EFFFF8', rough=0.25, coat=0.8, emit='#CFFFF0', strength=0.25), closed=True, res=2)


def jellybell_head():
    """The nose it strikes with, and the slim brass fork that carries the bell by a pin, so that the glass stays free."""
    brass, pale, dark, glass = _jelly_mats()
    wood = walnut('x', 1.6)
    d = math.radians
    with head(rot=(6, 0, 13)):
        along_x(lathe([(15.5, -42), (18.2, -43.4), (18, -45.5), (14.6, -47)], brass, sides=72))
        torus(17.9, 0.9, pale, at=(-43, 0, 0), rot=(0, 90, 0))
        along_x(lathe([(14, -46), (15.8, -48), (18.4, -52), (18.8, -56), (17.6, -59), (14, -60.4), (0.4, -61)], wood, sides=72))
        along_x(lathe([(18.8, -51.6), (19.7, -52.4), (19.7, -55.4), (18.8, -56.2)], brass, sides=72))
        for r, w, t, m in ((40.6, (3.0, 2.6, 2.3, 2.6), 1.5, brass), (41.9, (0.8, 0.7, 0.6, 0.6), 1.1, pale)):
            loft([(0, r * math.cos(d(a)), r * math.sin(d(a))) for a in range(184, 275, 6)], w, [t] * 4, m, n=60, sides=20, power=0.6, normal=(0, -1, 0))
        set_stone(4.6, 4.6, gem('#FFB62E', 0.55), pale, (0, -42.2, 0), sides=10, claws=4)
        socket(brass, pale, 11.5, -37, -46)


def jellybell_haft():
    brass, pale, dark, glass = _jelly_mats()
    haft(walnut('z'), leather('#0E6A6A'), leather('#9CEBD8'), brass, top=-46)
    lathe([(4.6, z(4)), (8.6, z(7)), (9, z(10)), (5.4, z(12.6))], brass)
    ball(8.2, fresnel('#07616C', '#D6FFF4', emit=0.45, mid='#1FC4B0'), at=(0, 0, z(19)), detail=5)
    torus(8.3, 1.0, pale, at=(0, 0, z(19)), rot=(0, 0, 0))
    ball(2.2, pale, at=(0, 0, z(28.4)), detail=3)


ARM = [(0, 0, 0), (15, 0, 4), (31, 0, 0), (42, 0, -13), (43, 0, -29), (37, 0, -43), (34, 0, -57), (39, 0, -70), (51, 0, -74), (60, 0, -65), (57, 0, -54), (48, 0, -55)]


def jellybell_arm():
    """A long ruffled arm of pale glass: it streams right from the middle of the frame, droops and curls."""
    m = vcol(rough=0.2, coat=0.8, emit=0.16)
    cols = ramp(['#0F9898', '#45CDBC', '#A2F0DC', '#E6FFF4', '#FFFFFF'], 40)
    pts = spline(ARM, 260)
    fr = K.frames(pts)

    def fn(u, v):
        t = u * 259
        i = min(259, int(t + 0.5))
        p, (tan, side, up) = pts[i], fr[i]
        k = v * 2 - 1
        edge = abs(k) ** 1.5
        w = 1.2 + 7.2 * (1 - u) ** 1.05 * min(1, 0.55 + u * 4)
        wave = u * 62 + (1.7 if k > 0 else 0)
        q = p + side * (k * w * (1 + 0.16 * edge * math.sin(wave))) + up * (edge * w * 0.5 * math.cos(wave)) + tan * (edge * 1.2 * math.sin(wave + 0.8))
        return tuple(q), cols[int(max(0, min(1, 0.1 + 0.7 * edge + 0.16 * u + 0.12 * edge * math.cos(wave))) * 39)]
    surface(420, 31, fn, m, wrap=False, caps=False)
    tube([tuple(p + Vector((0, -1.2, 0))) for p in pts[::8]], 0.9, fresnel('#F0A428', '#FFF6D0', emit=0.6, mid='#FFCB5E'),
         radii=[1.2 - 0.028 * i for i in range(len(pts[::8]))])


def jellybell_bead():
    ball(3.9, fresnel('#0A8C90', '#E6FFF8', emit=0.6, mid='#3CE0C8'), detail=5)
    torus(1.9, 0.75, brass_set()[1], at=(0, 0, 3.7))
    ball(0.9, glow('#FFFFFF', 1.5), at=(-1.2, -3.0, 1.3), detail=3)


def jellybell_drop():
    """The honey-coloured weight at the end of a string."""
    brass, pale, dark = brass_set()
    lathe([(1.5, 4.6), (2.6, 3.6), (2.8, 2), (1.6, 1)], brass, sides=32)
    lathe(smooth_profile([(0.8, 1.6), (3, -1.6), (4.8, -6), (4.2, -10), (0.3, -12.4)], 24), fresnel('#C46A08', '#FFF0B4', emit=0.7, mid='#FFB62E'), sides=40)
    ball(1.0, glow('#FFFFFF', 1.5), at=(-1.7, -4.2, -5), detail=3)


# ====================================================================== Writer's Weight
def _desk_mats():
    brass, pale, dark = brass_set()
    hide = L.leather('#3A6CA8')
    thread = mat('#E8F1FB', rough=0.6)
    return brass, pale, dark, hide, thread


def cut_glass(rings, sides, fn):
    """Flat facets, their tone chosen by fn(ring, side) from three materials."""
    bm = bmesh.new()
    rows = []
    for r, h, off in rings:
        rows.append([bm.verts.new(K.V(r * math.cos(TAU * (i + off) / sides), r * math.sin(TAU * (i + off) / sides), h)) for i in range(sides)])
    faces = []
    for k, (a, b) in enumerate(zip(rows, rows[1:])):
        shift = round((rings[k + 1][2] - rings[k][2]) * 2)
        for i in range(sides):
            j = (i + 1) % sides
            if shift == 1:
                faces += [(bm.faces.new((a[i], a[j], b[i])), k, i * 2), (bm.faces.new((a[j], b[j], b[i])), k, i * 2 + 1)]
            elif shift == -1:
                faces += [(bm.faces.new((a[i], b[j], b[i])), k, i * 2), (bm.faces.new((a[i], a[j], b[j])), k, i * 2 + 1)]
            else:
                faces.append((bm.faces.new((a[i], a[j], b[j], b[i])), k, i))
    for f, k, i in faces:
        f.material_index = fn(k, i)
    return bm


BLOCK = 1.17  # the block and its well are the picture; the quill only signs it


def inkwell_head():
    brass, pale, dark, hide, thread = _desk_mats()
    with head(rot=(11, 0, 19)):
        before = set(bpy.context.scene.collection.objects)
        wood = walnut('x', 1.4)
        for s in (-1, 1):
            box(24, 32, 33, hide, at=(s * 34, 0, -2), bevel=4)
            # stitches along the front and the top edge
            for zz in (-14, 10):
                for i in range(6):
                    x = s * 33.4 - 8 + i * 3.2
                    tube([(x - 1.25, -16.3, zz), (x + 1.25, -16.3, zz)], 0.55, thread)
            for i in range(6):
                x = s * 33.4 - 8 + i * 3.2
                tube([(x - 1.25, -12, 14.8), (x + 1.25, -12, 14.8)], 0.55, thread)
            # a shield of brass on each side
            set_stone(4.2, 4.2, gem('#2F86F0', 0.55), pale, (s * 33.4, -16.6, -2), sides=8, claws=4)
            # the striking plates
            box(6, 36, 37, brass, at=(s * 48, 0, -2), bevel=2.4)
            box(3.4, 30, 31, wood, at=(s * 51.8, 0, -2), bevel=1.6)
            box(2.4, 31.5, 34, pale, at=(s * 44.2, 0, -2), bevel=0.9)
            box(4.4, 35, 36, brass, at=(s * 22, 0, -2), bevel=1.6)
        box(66, 30, 7, mat('#7A4020', rough=0.75), at=(0, 0, -21.6), bevel=2.4)
        box(40, 34, 5, brass, at=(0, 0, -18), bevel=1.6)
        # the well: eight sides of cut glass, ink up to the shoulder
        ink = fresnel('#0A2A78', '#CFEAFF', emit=0.35, mid='#1E5CD0', blend=0.35)
        ink_d = fresnel('#061A50', '#8FC4FF', emit=0.3, mid='#123C9C', blend=0.35)
        ink_l = fresnel('#3F92F0', '#FFFFFF', emit=0.5, mid='#8CC8FF', blend=0.35)
        clear = fresnel('#7FB6E4', '#FFFFFF', emit=0.5, mid='#CBE8FF', blend=0.35)
        clear_d = fresnel('#5F9AD0', '#FFFFFF', emit=0.42, mid='#AED6F6', blend=0.35)
        rings = [(18.5, -17, 0), (22, -12, 0.5), (22.4, -5, 1.0), (22.4, 8, 1.0), (19.5, 15, 1.5), (13, 22, 2.0), (10.6, 24, 2.0), (10.6, 27, 2.0)]

        def pick(k, i):
            if k < 2:
                return (1, 0, 0, 1, 2)[(i + k) % 5]
            return (0, 1)[i % 2] if k == 2 else 3 + (i % 2)
        obj = mesh_obj('well', cut_glass(rings, 12, pick), None, False, 0.5, 2)
        for m in (ink, ink_d, ink_l, clear, clear_d):
            obj.data.materials.append(m)
        # the ink line, and the window of the study on the shoulder
        tube([(22.1 * math.cos(TAU * i / 12), 22.1 * math.sin(TAU * i / 12), 8) for i in range(12)], 0.55, mat('#A8D4FF', rough=0.2, emit='#8CC8FF', strength=0.4), closed=True, smooth=False)
        w = glow('#FFFFFF', 1.2)
        for a0, a1, h0, h1 in ((-128, -119, -2, 5.6), (-114.5, -110, -2, 5.6)):
            patch(lambda q, a: (22.5 * math.cos(a), 22.5 * math.sin(a), q), h0, h1, math.radians(a0), math.radians(a1), w, 6)
        lathe([(10.8, 25), (12.6, 26), (12.6, 29), (11, 30), (8, 30)], brass, sides=48)
        torus(12.5, 0.9, pale, at=(0, 0, 27.4))
        cyl(9, 1, mat('#06153E', rough=0.1, coat=1), at=(0, 0, 30), bevel=0.2)
        # the pen's cup, behind on the right
        lathe([(6, 12), (7.4, 13.5), (6.6, 17), (7.6, 23), (8.2, 25), (6, 25.4)], brass, at=(33, 5, 0), sides=40)
        torus(8, 0.9, pale, at=(33, 5, 24.6))
        K.turned([o for o in bpy.context.scene.collection.objects if o not in before and o.parent is None], at=(0, 0, 1), scale=BLOCK)
        socket(brass, pale, 12, -26, -41)


def inkwell_lid():
    """A little brass dome, hinged at its right edge, which is the middle of the frame."""
    brass, pale, dark, hide, thread = _desk_mats()
    g = [lathe([(12.6, 0), (13.4, 1), (13, 3.2), (11.4, 6), (7.5, 9.4), (3, 11), (0.3, 11.2)], brass, sides=56),
         torus(13.1, 0.9, pale, at=(0, 0, 1.2)), ball(3.1, pale, at=(0, 0, 13), detail=4)]
    for i in range(10):
        a = TAU * i / 10
        g.append(tube([(13 * math.cos(a), 13 * math.sin(a), 3), (9.4 * math.cos(a), 9.4 * math.sin(a), 8.3), (3 * math.cos(a), 3 * math.sin(a), 11.2)], 0.5, pale))
    group(g, at=(-12.5, 0, 0), rot=(11, 0, 0))


def inkwell_haft():
    brass, pale, dark, hide, thread = _desk_mats()
    haft(walnut('z'), hide, thread, brass, top=-46)
    lathe([(4.6, z(4)), (9, z(7)), (9.4, z(10)), (6, z(13))], brass)
    # the pommel is a seal, ready for wax
    lathe([(5.4, z(12)), (6.6, z(15)), (10.6, z(19)), (11.2, z(23)), (10.4, z(25))], brass, sides=56)
    cyl(9.4, 2.4, mat('#B0242E', rough=0.35, coat=0.7), at=(0, 0, z(26)), bevel=1)
    torus(11, 0.9, pale, at=(0, 0, z(21)))


def inkwell_quill():
    """A goose quill standing on its nib at the middle of the frame."""
    brass, pale, dark, hide, thread = _desk_mats()
    spine = spline([(0, 0, 0), (2.5, 0, 22), (4, 0, 45), (1, 0, 66), (-7, 0, 84)], 90)
    feather = vcol(rough=0.5, coat=0.25, emit=0.16)
    body = ramp(['#1D4C8C', '#3F86D4', '#8CC2F2', '#EAF6FF', '#FFFFFF'], 40)
    fr = K.frames(spine)

    def blade(side):
        # split into barbs here and there, as real feathers are
        cuts = [0.23, 0.41, 0.66] if side > 0 else [0.33, 0.55, 0.8]

        def fn(u, v):
            t = 0.2 + 0.8 * u
            i = min(89, int(t * 89))
            p, (tan, sd, up) = spine[i], fr[i]
            w = (13 if side > 0 else 9.5) * math.sin(PI * min(1, u * 1.02) ** 0.62) ** 0.72
            for c in cuts:
                d = u - c
                if 0 <= d < 0.045:
                    w *= 0.55 + 0.45 * d / 0.045
            barb = 1 + 0.035 * math.sin(u * 190)
            q = p + sd * (-side * w * v * barb) + tan * (w * v * 0.75) + up * (2.2 * math.sin(v * PI * 0.8) + 0.25 * math.sin((u - v * 0.1) * 230))
            k = 0.16 + 0.62 * u + 0.16 * v + 0.07 * math.sin((u - v * 0.12) * 95)
            return tuple(q), body[int(max(0, min(1, k)) * 39)]
        surface(260, 14, fn, feather, wrap=False, caps=False)
    blade(1)
    blade(-1)
    tube([tuple(p + Vector((0, -1.6, 0))) for p in spine[::9]] + [tuple(spine[-1])], 1.3, mat('#FFF4DC', rough=0.35, coat=0.6), radii=[1.5, 1.5, 1.4, 1.3, 1.1, 0.95, 0.8, 0.65, 0.5, 0.35, 0.2])
    # a gold nib and a wrap of thread
    loft([(0, 0, -9), (0, 0, -3), (0, 0, 2)], [0.2, 2.4, 1.9], [0.2, 1.6, 1.8], pale, n=20, sides=20)
    tube(helix(2, 11, 2.3, 6), 0.7, brass)


# ====================================================================== catalogue
def P(part, x=None, y=0.0, rot=0.0, k=1.0, kx=None):
    """One layer of a still: in place, or a loose part put at (x, y) of the design."""
    return part, x, y, rot, k, kx


SKINS = {
    'stormglass': dict(parts=['haft', 'head', 'puff', 'cup', 'glass'], bare=['glass'], loose=['puff', 'cup'], bloom=0.2,
                       still=[P('haft'), P('head'), P('lamp', 0, 0), P('puff', 16, -97, k=0.72), P('puff', -6, -94, k=0.8), P('puff', 14, -76, k=0.95), P('puff', -5, -80, k=0.9),
                              P('bolt', 0, 0), P('glass'), P('cup', -4, -133.4, k=0.84, kx=-1), P('arms', 0, 0), P('cup', 26.5, -128.7), P('cup', -11.5, -127.6, kx=-1)]),
    'snowglobe': dict(parts=['haft', 'head', 'bell', 'glass'], bare=['glass'], loose=['bell'], bloom=0.2,
                      still=[P('bell', -26, -61, 6, 0.95), P('bell', 25, -59, -6, 0.95), P('haft'), P('head'), P('glass')]),
    'jellybell': dict(parts=['haft', 'head', 'dome', 'skirt', 'arm', 'bead', 'drop'], loose=['arm', 'bead', 'drop'], bloom=0.2, quality=78,
                      still=[P('arm', 14, -98, -8, 1.0), P('strings', 0, 0), P('arm', 10, -76, 8, 0.96), P('arm', 6, -60, 22, 0.8), P('skirt'), P('haft'), P('dome'), P('head')]),
    'inkwell': dict(parts=['haft', 'head', 'quill', 'lid'], loose=['quill', 'lid'], bloom=0.16,
                    still=[P('quill', 36, -105, 40, 0.62), P('haft'), P('head'), P('lid', 13, -116, 0, 1.17)]),
}


def render_part(skin, part, samples, size):
    sc = K.scene(samples)
    sc.cycles.adaptive_threshold = 0.04
    globals()[f'{skin}_{part}']()
    sc.render.resolution_x = sc.render.resolution_y = size
    os.makedirs(RAW, exist_ok=True)
    sc.render.filepath = os.path.join(RAW, f'{skin}_{part}.png')
    bpy.ops.render.render(write_still=True)


def finished(skin, part):
    img = Image.open(os.path.join(RAW, f'{skin}_{part}.png')).convert('RGBA')
    spec = SKINS[skin]
    if part in spec.get('bare', ()):
        return img
    img = L.bloom(img, spec['bloom'], radius=0.012, threshold=200)
    wide = max(3, int(img.width / SPAN * 1.5) | 1)  # a keyline of about 0.7 units, whatever the size
    grown = img.getchannel('A').point(lambda v: 255 if v > 150 else 0).filter(ImageFilter.MaxFilter(wide))
    grown = grown.filter(ImageFilter.GaussianBlur(0.8)).point(lambda v: int(v * 0.92))
    base = Image.new('RGBA', img.size, (42, 19, 12, 0))
    base.putalpha(grown)
    base.alpha_composite(img)
    return base


def place(canvas, img, x, y, rot, k, kx):
    s = canvas.width / SPAN
    m = img.width
    w = max(1, round(m * k * abs(kx if kx is not None else 1)))
    out = img.transpose(Image.FLIP_LEFT_RIGHT) if kx is not None and kx < 0 else img
    out = out.resize((w, max(1, round(m * k))), Image.LANCZOS).rotate(-rot, Image.BICUBIC, expand=True)
    big = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
    big.paste(out, (round((x + SPAN / 2) * s - out.width / 2), round((y - K.CY + SPAN / 2) * s - out.height / 2)))
    canvas.alpha_composite(big)


def strings(canvas, parts):
    """The tentacles at rest, as src/vault/skins/jellybell.ts draws them."""
    from PIL import ImageDraw
    s = canvas.width / SPAN
    for y0, n in ((-88, 11), (-66, 10)):
        at, x, y, a = [], 14.0, float(y0), 0.12
        for _ in range(n + 1):
            at.append((x, y))
            x, y, a = x + 6 * math.cos(a), y + 6 * math.sin(a), a + 0.14
        px = [((x + SPAN / 2) * s, (y - K.CY + SPAN / 2) * s) for x, y in at]
        ImageDraw.Draw(canvas).line(px, fill=(255, 220, 130, 255), width=max(1, round(s)))
        for i, (x, y) in enumerate(at):
            place(canvas, parts['drop' if i == n else 'bead'], x, y, 0, 0.74 - 0.03 * i if i < n else 0.66, None)


def arms(canvas):
    from PIL import ImageDraw
    s = canvas.width / SPAN
    at = [((x + SPAN / 2) * s, (y - K.CY + SPAN / 2) * s) for x, y in ((6, -130), (26.5, -128.7), (-11.5, -127.6))]
    for color, wide in (((42, 19, 12, 255), 4), ((255, 216, 120, 255), 2.3)):
        for q in at[1:]:
            ImageDraw.Draw(canvas).line([at[0], q], fill=color, width=round(wide * s))


def forked(canvas):
    from PIL import ImageDraw
    s = canvas.width / SPAN
    pts = [(9, -92), (4, -86), (10, -83), (3, -74), (8, -72), (4, -65)]
    px = [((x + SPAN / 2) * s, (y - K.CY + SPAN / 2) * s) for x, y in pts]
    glow_ = Image.new('RGBA', canvas.size, (255, 208, 90, 0))
    ImageDraw.Draw(glow_).line(px, fill=(255, 208, 90, 255), width=round(5 * s), joint='curve')
    canvas.alpha_composite(glow_.filter(ImageFilter.GaussianBlur(1.8 * s)))
    ImageDraw.Draw(canvas).line(px, fill=(255, 250, 220, 255), width=round(1.7 * s), joint='curve')


def lamp(canvas):
    """The warm light that stays in the bottle between two strokes."""
    from PIL import ImageDraw
    s = canvas.width / SPAN
    x, y = (5 + SPAN / 2) * s, (-80 - K.CY + SPAN / 2) * s
    warm = Image.new('RGBA', canvas.size, (255, 196, 92, 0))
    ImageDraw.Draw(warm).ellipse((x - 17 * s, y - 14 * s, x + 17 * s, y + 14 * s), fill=(255, 196, 92, 215))
    canvas.alpha_composite(warm.filter(ImageFilter.GaussianBlur(4.2 * s)))


def still(skin, parts):
    size = parts['head'].width
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    for part, x, y, rot, k, kx in SKINS[skin]['still']:
        if part == 'strings':
            strings(canvas, parts)
        elif part == 'arms':
            arms(canvas)
        elif part == 'lamp':
            lamp(canvas)
        elif part == 'bolt':
            forked(canvas)
        elif x is None:
            canvas.alpha_composite(parts[part])
        else:
            place(canvas, parts[part], x, y, rot, k, kx)
    return canvas


def main():
    args, names = sys.argv[1:], []
    samples, size, out, export = 24, SIZE, None, '--export' in sys.argv
    i = 0
    while i < len(args):
        if args[i] == '--samples':
            samples, i = int(args[i + 1]), i + 1
        elif args[i] == '--sheet':
            out, i = args[i + 1], i + 1
        elif args[i] == '--small':
            samples, size = 8, 416
        elif args[i] != '--export':
            names.append(args[i])
        i += 1
    if not export:
        for n in names or SKINS:
            skin, _, part = n.partition(':')
            for p in part.split(',') if part else SKINS[skin]['parts']:
                render_part(skin, p, samples, size)
                print('RENDERED', skin, p, flush=True)
    shown = []
    for skin in dict.fromkeys(n.partition(':')[0] for n in names or SKINS):
        spec = SKINS[skin]
        parts = {p: finished(skin, p) for p in spec['parts']}
        whole = still(skin, parts)
        shown.append(whole)
        if export:
            K.export(skin, parts, still=whole, loose=spec['loose'], quality=spec.get('quality', 88), part_px=spec.get('px'))
    if out:
        cell = 700
        s = Image.new('RGB', (cell * len(shown) + 240, cell), (110, 64, 34))
        for i, im in enumerate(shown):
            b = im.getbbox()
            im = im.crop(b)
            for k, xy in ((660 / max(im.size), (i * cell + 20, 20)), (110 / max(im.size), (len(shown) * cell + 10, 10 + i * 120)),
                          (60 / max(im.size), (len(shown) * cell + 140, 10 + i * 120))):
                q = im.resize((max(1, int(im.width * k)), max(1, int(im.height * k))), Image.LANCZOS)
                s.paste(q, xy, q)
        s.save(out)


if __name__ == '__main__':
    main()
