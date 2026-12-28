"""Buddies of version 8, third box: the clockwork owl, the ice otter and the furnace pup.

Same recipe as art/buddies2.py (which it borrows from); see art/buddies_run.py for the commands.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import buddies2 as B  # noqa: E402
from buddies2 import (EH, ER, Face, brass, egg_profile, enamel, hide, hewn, leaf, limb, mitt, on_egg, soft,  # noqa: E402,F401
                      star_points, start, steel)
import hammers_lib as L  # noqa: E402
import rig  # noqa: E402
import skins_lib as K  # noqa: E402
from hammers_lib import (ball, box, crystal, cyl, extrude, gear, glow, lathe, rivet, set_gem, smooth_lathe,  # noqa: E402,F401
                         torus, tube, worked)

# what is not there at first sight: hidden behind the figure, or only for a moment
B.EXTRA |= {'pebA', 'pebB', 'pebC', 'snowball', 'spark', 'smoke'}


def walnut(grain='z', rough=0.34, scale=1.0):
    """Textures sit in object space: a unit ball scaled to 25 needs scale=25 to look like the rest."""
    return worked('#4A2210', '#8E4C22', '#C6824A', '#EAB478', rough=rough, coat=0.6, grain=grain, wear=0.7, dirt=0.6, scale=scale)


def arch(w, h, n=14):
    """An outline with a round top: foot at z = 0."""
    return [(-w, 0), (w, 0)] + [(w * math.cos(math.pi * i / n), h - w + w * math.sin(math.pi * i / n)) for i in range(n + 1)]


# ---------------------------------------------------------------- gearwing: a longcase clock that became an owl
OWL_EYE = ((-13.4, 14.6), (13.4, 14.6))    # x and radius of each dial
OWL_EYE_Z = 75


def slat(length, br, pale, green):
    """One feather of the wings: a brass blade with an enamel lane, growing up from its rivet."""
    n = length
    extrude(soft([(-3.2, -3), (3.2, -3), (5.2, n * 0.35), (6.6, n * 0.72), (5, n * 0.93), (0, n + 2), (-5, n * 0.93), (-6.6, n * 0.72), (-5.2, n * 0.35)], 2),
            3.2, br, bevel=1.1)
    extrude(soft([(-1.8, n * 0.2), (1.8, n * 0.2), (3.8, n * 0.7), (2.6, n * 0.86), (0, n * 0.94), (-2.6, n * 0.86), (-3.8, n * 0.7)], 2),
            2.2, green, at=(0, -1.3, 0), bevel=0.7)
    tube([(0, -2.9, n * 0.12), (0, -3.1, n * 0.5), (0, -2.8, n * 0.9)], 0.75, pale, radii=[1.2, 1, 0.5])
    for k in (0.42, 0.56, 0.70):
        for s in (-1, 1):
            tube([(0, -2.7, n * k), (s * 3.4, -2.5, n * (k + 0.09))], 0.42, pale)
    ball(3.4, pale, at=(0, -1.6, 0), scale=(1, 0.7, 1), detail=4)


def gearwing():
    f = start(13)
    fc = Face()
    br, pale = brass(0.18, 0.6), brass(0.12, 0.25)
    wood, dark = walnut(), worked('#32150A', '#5E2E16', '#96582E', '#C88A54', rough=0.36, coat=0.6, grain='z', wear=0.7)
    light = worked('#8A5426', '#D49A58', '#F0C48A', '#FFE6BC', rough=0.36, coat=0.5, grain='z', wear=0.5, dirt=0.6)
    green = enamel('#14845C', '#06402E', '#3CD09A', 0.16)
    dial = rig.material('dial', '#FFF6DE', rough=0.16, coat=1.0, emit='#FFF0D0', emit_strength=0.22)
    hollow = rig.material('hollow', '#1E0E08', rough=0.7)
    iris = rig.gem('iris', '#22CE78', glow=0.7)
    st = steel()
    burg = enamel('#C22A3E', '#5A0C18', '#F0707A', 0.2)
    for s, side in ((-1, 'A'), (1, 'B')):
        for i, (a, n) in enumerate(((104, 46), (122, 49), (140, 47), (158, 42))):
            with f.part(f'wing{side}{i + 1}', (s * 23, 6, 55), flat=True):
                L.group(L.collect(lambda: slat(n, br, pale, green)), at=(s * 23, 8 - i * 1.2, 55), rot=(0, s * a, 0))
    with f.part('legL', (-9, -2, 16)):
        limb(wood, [(-9, -1, 19), (-10, -3, 9)], 5.6)
        torus(5.2, 1.7, br, at=(-10, -3, 10))
        cyl(3.0, 8, br, at=(-10, -4, 6), bevel=0.8)
        for a in (-38, 0, 38):
            r = math.radians(a)
            tube([(-10, -4, 5), (-10 + 7 * math.sin(r), -4 - 7 * math.cos(r), 4.6), (-10 + 12 * math.sin(r), -4 - 12 * math.cos(r), 1.6)], 2.7, br, radii=[1.1, 1.15, 0.8])
            crystal(6.5, 2.1, st, at=(-10 + 11 * math.sin(r), -4 - 11 * math.cos(r), 2.6), rot=(98, 0, a), sides=10, tip=0.8)
    with f.part('body', (0, 0, 22)):
        smooth_lathe([(3, 10), (15, 12), (25, 24), (27.5, 38), (24.5, 52), (16, 62)], wood)
        torus(20.8, 2.2, br, at=(0, 0, 17.4))
        # a breast of wooden shingles left and right of the door
        rnd = random.Random(5)
        for row, (z, r) in enumerate(((54, 22.6), (47, 25.0), (40, 26.8), (33, 26.9), (26, 25.0))):
            for a in range(-96, 97, 16):
                q = a + (8 if row % 2 else 0)
                if abs(q) < 27:
                    continue
                g = math.radians(q)
                ball(1, (light, wood, light, dark)[rnd.randrange(4)], at=(r * math.sin(g), -r * math.cos(g), z), scale=(4.5, 2.0, 6.0), rot=(14, 0, q), detail=4)
        # the door of the case, and what swings behind it
        extrude(arch(12.6, 40), 5, br, at=(0, -25.4, 17), rot=(-2, 0, 0), bevel=1.6)
        extrude(arch(9.4, 33.6), 4, hollow, at=(0, -27.0, 20.4), rot=(-2, 0, 0), bevel=0.5)
        for s in (-1, 1):
            rivet(pale, (s * 10.6, -29, 22), 1.5)
            rivet(pale, (s * 10.6, -28, 43), 1.5)
        torus(19, 2.0, br, at=(0, 0, 59))
        for s in (-1, 1):
            ball(1, br, at=(s * 23, 1, 55), scale=(5.4, 7, 7))
            rivet(pale, (s * 25, -5.4, 56), 2)
    with f.part('pendulum', (0, -30, 49)):
        tube([(0, -30, 49), (0, -30, 30)], 0.9, pale)
        cyl(5.6, 2.4, pale, at=(0, -30.4, 28), rot=(90, 0, 0), bevel=0.9)
        set_gem(2.6, 2.6, rig.gem('ruby', '#E5324A', glow=0.6), br, at=(0, -32, 28), claws=0)
    with f.part('head', (0, 0, 62)):
        ball(1, walnut(scale=20), at=(0, 0, 75), scale=(30, 24.5, 21.5))
        torus(1, 0.075, br, at=(0, 2, 75), rot=(90, 0, 0), scale=(30.4, 21.9, 30))
        # ears: two hands of a great clock, laid back
        for s in (-1, 1):
            for k, (lean, n, w) in enumerate(((34, 34, 6.4), (15, 27, 5.6), (52, 25, 5.2))):
                a = math.radians(lean)
                bx, bz = s * (15 + 3 * (lean > 40) - 2 * (lean < 20)), 86 - 3 * (lean > 40)
                tipx, tipz = bx + s * n * math.sin(a), bz + n * math.cos(a)
                mid = (bx + s * n * 0.55 * math.sin(a + 0.22), bz + n * 0.55 * math.cos(a + 0.22))
                y = -12 + k * 2.4
                K.loft([(bx - s * 6, y, bz - 9), (bx, y - 1, bz), (mid[0], y - 1, mid[1]), (tipx, y + 1, tipz)], [3, w, w * 0.92, 0.5], [3, 3.6, 3, 0.5], br if k == 0 else (wood, light)[k - 1], power=1.25)
                if k == 0:
                    K.loft([(bx + s, y - 4.0, bz + 2), (mid[0], y - 3.6, mid[1]), (tipx - s * 2.6, y - 1.4, tipz - 4)], [0.8, w * 0.52, 0.4], [0.8, 1.4, 0.4], green)
        for x, r in OWL_EYE:
            cyl(r + 1.8, 7, br, at=(x, -18, OWL_EYE_Z), rot=(90, 0, 0), bevel=1.6)
            torus(r, 1.9, pale, at=(x, -21.6, OWL_EYE_Z), rot=(90, 0, 0))
            ball(1, dial, at=(x, -20.6, OWL_EYE_Z), scale=(r - 0.6, 4.4, r - 0.6))
            for i in range(12):
                a = math.tau * i / 12
                k0, k1 = (r - 4.4 if i % 3 == 0 else r - 3.4), r - 1.8
                tube([(x + k0 * math.cos(a), -24.0, OWL_EYE_Z + k0 * math.sin(a)), (x + k1 * math.cos(a), -23.0, OWL_EYE_Z + k1 * math.sin(a))], 0.85 if i % 3 == 0 else 0.6, fc.ink)
            px = x + 0.7
            ball(1, fc.ink, at=(px, -23.0, OWL_EYE_Z), scale=(r * 0.62, 2.6, r * 0.62))
            ball(1, iris, at=(px, -23.8, OWL_EYE_Z), scale=(r * 0.55, 2.8, r * 0.55))
            ball(1, fc.ink, at=(px, -25.6, OWL_EYE_Z), scale=(r * 0.40, 1.8, r * 0.43))
            ball(2.5, fc.spark, at=(px - 2.6, -27.4, OWL_EYE_Z + 3.6), detail=3)
            ball(1.2, fc.spark, at=(px + 2.8, -27.2, OWL_EYE_Z - 3.0), detail=3)
        # beak and the plume above it
        L.group(L.collect(lambda: K.loft([(0, 3, 9), (0, -5, 4), (0, -7, -3), (0, -4.5, -9)], [3.4, 5.4, 4.2, 0.4], [3, 5, 4, 0.4], pale)), at=(0, -23, 68))
        set_gem(3.4, 4.2, rig.gem('em', '#1FCB74', glow=0.6), pale, at=(0, -25, 87.5), claws=4)
        for x in (-24.6, 25.4):
            ball(1, fc.blush, at=(x, -15.6, 62.5), scale=(3.4, 2, 2.2))
    for (x, r), n, a, b in ((OWL_EYE[0], 'timeA', 112, 200), (OWL_EYE[1], 'timeB', 68, -20)):
        with f.part(n, (x + 0.7, -25, OWL_EYE_Z)):
            for deg, far, w in ((a, r - 1.4, 1.0), (b, r - 2.6, 1.5)):
                q = math.radians(deg)
                d = (math.cos(q), math.sin(q))
                tube([(x + 0.7 + d[0] * k, -26.0, OWL_EYE_Z + d[1] * k) for k in (r * 0.56, r * 0.72, far)], w, burg, radii=[1.3, 1.0, 0.3])
            torus(r * 0.56, 0.7, pale, at=(x + 0.7, -25.4, OWL_EYE_Z), rot=(90, 0, 0))
    with f.part('lids', (0, -24, 90)):
        for x, r in OWL_EYE:
            fc.lid(x, -21.6, OWL_EYE_Z, r - 2.6, r - 2.6, light, w=1.5)
    with f.part('grin', (0, -28, 62)):
        ball(1, fc.ink, at=(0, -25, 58.4), scale=(5.2, 3, 4.6))
        ball(1, fc.tongue, at=(0, -27.2, 57.4), scale=(3.2, 1.6, 2.6))
        L.group(L.collect(lambda: K.loft([(-4.6, 0, 1), (-3, -2, -3.6), (0, -3, -5), (3, -2, -3.6), (4.6, 0, 1)], [0.7, 1.5, 1.8, 1.5, 0.7], [1, 1.4, 1.6, 1.4, 1], pale)), at=(0, -26, 57.6))
    with f.part('legR', (10, -4, 17)):
        K.loft([(9, -1, 15), (17, -7, 11.5), (24, -11, 10.6)], [8.4, 7, 4.4], [8.4, 7, 4.4], wood)
        torus(4.6, 1.6, br, at=(24, -11, 10.6), rot=(0, 80, -20))
        tube([(24, -11, 10.6), (31, -15, 12.6), (39, -18, 20)], 2.9, br)
        ball(3.8, pale, at=(31, -15, 12.6), detail=4)
    ang = 50
    ax, ay, az = 42, -21, 22

    def chisel():
        lathe([(0.5, -15), (4.2, -14), (4.8, -10), (3.4, -4), (3.8, 4), (3.2, 7)], dark)
        lathe([(0.5, -17), (3.6, -16.4), (3.6, -13)], pale)
        lathe([(4.2, 5), (4.6, 7), (4.4, 11), (2.6, 12)], br)
        extrude([(-2.0, 11), (2.0, 11), (2.4, 24), (5.4, 29), (4.8, 38), (0.6, 41), (-3.4, 38.4), (-4.2, 29), (-2.4, 24)], 3.0, st, bevel=1.1)
        extrude([(-0.9, 14), (0.9, 14), (0.9, 27), (-0.9, 27)], 3.6, br, bevel=0.4)
    with f.part('chisel', (ax, ay, az)):
        L.group(L.collect(chisel), at=(ax, ay, az), rot=(0, ang, 0))
    with f.part('claw', (39, -19, 20)):
        for k, (dx, dz) in enumerate(((-3.4, 4.0), (0.6, 0.6), (4.4, -3.0))):
            tube([(38 + dx * 0.4, -19, 20 + dz * 0.4), (40 + dx, -26, 23.6 + dz), (44 + dx, -27.4, 22.6 + dz), (46.6 + dx, -24, 18.6 + dz)], 2.4, br, radii=[1.1, 1.15, 1.05, 0.8])
            crystal(5, 1.8, st, at=(46.2 + dx, -24.6, 19 + dz), rot=(-20, 150, 0), sides=10, tip=0.8)
        ball(4.4, br, at=(39, -19, 19), detail=4)
    with f.part('outfit', (0, 0, 88)):
        # a nightcap: he has been awake since the last century
        felt = hide('#23408A', '#0E1C46', '#5A7ED0')
        cream = worked('#A8620C', '#F0B43C', '#FFD87A', '#FFF0B4', rough=0.75, coat=0.05, relief='pebble', strength=0.4, wear=0.2, dirt=0.6)
        K.loft([(2, -3, 92), (0, -3, 103), (-10, -4, 112), (-26, -8, 111), (-36, -12, 101)], [17.4, 14, 9.5, 5.6, 2.0], [16, 13, 8.5, 5, 2.0], felt, normal=(0, -1, 0))
        torus(17, 4.0, cream, at=(2, -3, 93.6), scale=(1.04, 0.96, 1))
        for k in range(7):
            a = math.tau * k / 7
            tube([(-37, -12, 101), (-37 + 2.6 * math.cos(a), -12 + 2.6 * math.sin(a), 95), (-37 + 3.4 * math.cos(a), -12 + 3.4 * math.sin(a), 88)], 1.2, cream, radii=[0.8, 1.1, 0.8])
        ball(3.2, pale, at=(-37, -12, 100), detail=4)
        star = glow('#FFD66E', 0.9)
        for x, y, z in ((6, -18.4, 101), (-5, -16.6, 108), (-17, -13.4, 113)):
            extrude(soft(star_points(2.9, 1.4), 1), 1.6, star, at=(x, y, z), rot=(-20, 0, 0), bevel=0.4)
    q = math.radians(ang)
    f.point('tip', (ax + 40 * math.sin(q), ay, az + 40 * math.cos(q)))
    return f


# ---------------------------------------------------------------- frostkit: an otter on his back, tail like a scarf
def frost_fur(scale=1.5):
    return K.noisy(K.mat('#4AA8E8', rough=0.42, coat=0.45), [(0.34, '#2A7CCC'), (0.48, '#4FB0EE'), (0.60, '#8AD4F8'), (0.70, '#D4F2FF')],
                   scale=scale, detail=3, distort=1.4, bump=0.10)


def frostkit():
    f = start(8)
    fc = Face()
    fur, head_fur, ball_fur = frost_fur(), frost_fur(30), frost_fur(12)
    cream = worked('#C8D4E0', '#FFF6E6', '#FFFFFF', '#FFFFFF', rough=0.6, coat=0.2, relief='pebble', strength=0.10, wear=0.1, dirt=0.4, soot='#35608C')
    ice = K.fresnel('#3FA8EC', '#F0FCFF', emit=0.40, rough=0.05, metal_=0.25, blend=0.5, mid='#8AD8FA')
    ice2 = K.fresnel('#1C7CD0', '#C8F0FF', emit=0.34, rough=0.05, metal_=0.3, blend=0.5, mid='#46B0F0')
    pad = rig.material('pad', '#FF9AA8', rough=0.5, coat=0.4, emit='#FF8898', emit_strength=0.12)
    navy = rig.material('navy', '#173A66', rough=0.12, coat=1.0)
    iris = rig.gem('iris', '#17B8C8', glow=0.45)
    stone_ = [worked(d, m, e, '#FFFFFF', rough=0.35, coat=0.5, wear=0.5, dirt=0.4) for d, m, e in
              (('#7A3E1C', '#D07A40', '#F0AC74'), ('#3E4A62', '#8494B0', '#C0CCE0'), ('#6A5220', '#CDA64A', '#F0D88C'))]
    with f.part('floe', (0, 0, 2)):
        rnd = random.Random(12)
        pts = []
        for i in range(18):
            a = math.tau * i / 18
            k = 1 + rnd.uniform(-0.07, 0.07)
            pts.append((52 * k * math.cos(a), 22 * k * math.sin(a)))
        L.group([extrude(pts, 5, K.fresnel('#2F92DC', '#BDEBFF', emit=0.36, rough=0.08, metal_=0.25, blend=0.35, mid='#6CC8F6'), bevel=1.8)], at=(-2, 0, 2.6), rot=(90, 0, 0))
        for x, y, h, r in ((-46, -8, 9, 3.4), (-51, 0, 13, 4), (44, 4, 9, 3.4), (49, -4, 7, 3)):
            crystal(h, r, ice2, at=(x, y, 2), rot=(0, x * 0.45, 0), tip=0.6)
    with f.part('tails', (-38, 2, 20)):
        blue, cr, deep = '#4FB0EE', '#FFF6E6', '#1F70C0'
        cols = []
        for c in (blue, blue, cr, deep, blue, cr, deep, blue, cr, deep, blue, cr, cr):
            cols += [c, c, c]
        path = [(-32, 2, 17), (-48, 2, 20), (-60, 3, 36), (-57, 3, 56), (-43, 1, 70), (-27, -2, 70)]
        K.loft(path, [10, 9.4, 9, 9.6, 11, 12.5, 12], [9, 7.5, 6, 5.2, 4.6, 4.2, 3.4], K.vcol(rough=0.45, coat=0.4, bump=0.25, bump_scale=9), n=90, colors=cols,
               cross=lambda u, a: (1 + 0.03 * math.sin(u * 95), 1 + 0.07 * math.sin(u * 95)))
        # the fringe of the scarf is icicles
        for i in range(6):
            z = 81.6 - i * 4.5
            crystal(12 + (i % 2) * 5, 2.2, ice if i % 2 else ice2, at=(-28, -2.4, z), rot=(0, 82 + i * 7, 0), tip=0.75)
    for n, x, y, z in (('footL', -40, 6, 38), ('footR', -31, -14, 33)):
        with f.part(n, (x + 5, y, z - 14)):
            limb(fur, [(x + 7, y, z - 16), (x + 1, y - 1, z - 5)], 6.4)
            ball(1, ball_fur, at=(x, y - 1.5, z + 3), scale=(9.4, 4.8, 9.8), rot=(0, -14, 0))
            for k in (-1, 0, 1):
                ball(1, ball_fur, at=(x + k * 5.8 - 1.8, y - 2, z + 11 - abs(k) * 2.2), scale=(3.5, 3.6, 4.4), detail=4)
                ball(1, pad, at=(x + k * 5.6 - 1.8, y - 5.0, z + 10.6 - abs(k) * 2.2), scale=(1.9, 1.2, 2.2), detail=3)
            ball(1, pad, at=(x - 0.4, y - 5.6, z + 1.6), scale=(5.0, 1.8, 4.2), detail=4)
    for n, m, x in (('pebA', 0, -14), ('pebB', 1, -4), ('pebC', 2, 6)):
        with f.part(n, (x, 4, 22)):
            hewn(5.6, 5, 5, stone_[m], at=(x, 4, 22), n=18, seed=3 + m, bevel=1.2, rough=0.08)
    with f.part('body', (-6, 0, 16)):
        K.loft([(-40, 2, 21), (-24, 1, 18.6), (-4, 0, 18.4), (14, -1, 23), (28, -2, 36)], [8, 15.4, 15.6, 15.4, 14.6, 12], [8, 15, 16.5, 16, 14, 12], fur, n=60, sides=32)
        K.loft([(-34, -5, 24), (-20, -7.4, 24), (-2, -8, 24), (13, -8.4, 28), (26, -8, 40)], [3, 9.4, 11, 11, 9.6, 6], [4, 9.4, 10.6, 10.4, 9, 6], cream, n=50, sides=28)
        ball(1, ball_fur, at=(29, -2, 38), scale=(13.4, 12.4, 12))
        ball(1, cream, at=(27.4, -8.6, 40), scale=(7.6, 6.2, 8))
        ball(1, ball_fur, at=(-36, 1, 21), scale=(11.5, 12.5, 11.5))
        # frost ferns on his flank
        for x, z, a in ((-26, 9.6, 12), (-4, 7, 0), (16, 13, -26)):
            r = math.radians(a)
            for k in range(5):
                q = -1.0 + k * 0.5
                tube([(x, -15.4, z), (x + 4.6 * math.sin(q - r), -16.2, z + 4.6 * math.cos(q - r)), (x + 8 * math.sin(q * 1.25 - r), -15.2, z + 7.4 * math.cos(q * 1.25 - r))], 0.8, ice, radii=[1.3, 0.9, 0.3])
    with f.part('armL', (14, -8, 33)):
        limb(fur, [(17, -14, 30), (8, -21, 33), (-3, -21, 33)], 4.8)
        ball(1, ball_fur, at=(-5, -21.4, 33), scale=(6.8, 5.6, 6.2))
        for k in (-1, 0, 1):
            ball(2.9, fur, at=(-10, -23, 33 + k * 3.8), detail=4)
    with f.part('head', (30, -2, 40)):
        hx, hy, hz = 31, -8, 58
        ball(1, head_fur, at=(hx, hy, hz), scale=(24.5, 20, 21))
        for s in (-1, 1):
            ball(1, ball_fur, at=(hx + s * 20, hy + 3, hz + 13.5), scale=(6.6, 4.4, 6.6), detail=4)
            ball(1, pad, at=(hx + s * 20.4, hy - 0.6, hz + 13.5), scale=(3.6, 1.8, 3.8), detail=4)
        # a crest of ice where others have hair
        for x, a, n, r, m in ((-9, -34, 15, 4.4, ice2), (-3, -14, 22, 5.4, ice), (5, 8, 19, 5, ice2), (11, 30, 12, 4, ice)):
            crystal(n, r, m, at=(hx + x, hy + 1, hz + 17.5), rot=(6, a, 0), tip=0.62)
        for s in (-1, 1):
            for k, (dz, n) in enumerate(((-1, 9), (-6, 11), (-11, 8))):
                crystal(n, 2.9, ice if k % 2 else ice2, at=(hx + s * 21, hy - 1, hz + dz), rot=(0, s * (92 + k * 15), 0), tip=0.75)
        # mask, muzzle, cheeks
        ball(1, cream, at=(hx, hy - 6.4, hz - 5), scale=(20.6, 15, 14.5))
        for s in (-1, 1):
            ball(1, cream, at=(hx + s * 5, hy - 18.4, hz - 7.6), scale=(7.2, 6, 5.8))
            for k in (-1, 0, 1):
                tube([(hx + s * 9, hy - 22.6, hz - 7 + k * 1.8), (hx + s * 18, hy - 21, hz - 6 + k * 4.2), (hx + s * 27, hy - 17, hz - 7 + k * 6.6)], 0.62, ice, radii=[1.2, 0.9, 0.35])
            ball(1, fc.blush, at=(hx + s * 16, hy - 16.6, hz - 7.4), scale=(3.6, 1.6, 2.3))
        ball(1, navy, at=(hx, hy - 24.4, hz - 3.2), scale=(4.4, 3.0, 3.2))
        ball(0.9, fc.spark, at=(hx - 1.3, hy - 27, hz - 1.8), detail=3)
        fc.eye(hx - 9.6, hy - 18.4, hz + 5.2, 7.2, 9.2, iris, 0.16)
        fc.eye(hx + 9.6, hy - 18.4, hz + 5.2, 7.2, 9.2, iris, 0.16)
        for s in (-1, 1):
            tube([(hx + s * 6.4, hy - 19.4, hz + 17.8), (hx + s * 10, hy - 18.6, hz + 18.8), (hx + s * 14, hy - 17.4, hz + 16.6)], 1.05, navy, radii=[0.5, 1.1, 0.5])
        tube([(hx - 9.4, hy - 22.8, hz - 7.6), (hx - 7.2, hy - 23.8, hz - 11), (hx - 3.4, hy - 25, hz - 13), (hx, hy - 25, hz - 11.2), (hx + 3.4, hy - 25, hz - 13), (hx + 7.2, hy - 23.8, hz - 11), (hx + 9.4, hy - 22.8, hz - 7.6)],
             1.1, fc.ink, radii=[0.5, 0.9, 1, 0.9, 1, 0.9, 0.5])
    with f.part('lids', (31, -28, 72)):
        for s in (-1, 1):
            fc.lid(hx + s * 9.6, hy - 18.4, hz + 5.2, 7.2, 9.2, fur, navy)     # only the lash stays: see soft_lids
    with f.part('grin', (31, -32, 48)):
        fc.grin(hx, hy - 25.4, hz - 13, 5.6, 5.0)
        for s in (-1, 1):
            box(2.4, 1.6, 2.6, fc.white, at=(hx + s * 1.4, hy - 27.4, hz - 11.6), bevel=0.5)
    with f.part('snowball', (-4, -27, 42)):
        ball(5.2, worked('#B8D4EC', '#FFFFFF', '#FFFFFF', '#FFFFFF', rough=0.8, coat=0.1, relief='pebble', strength=0.35, wear=0, dirt=0.4, soot='#6AA0D0'), at=(-4, -27, 41))
    with f.part('armR', (42, -8, 38)):
        limb(fur, [(40, -7, 32), (50, -15, 26), (59, -21, 32)], 5.0)
    ang = 34
    ax, ay, az = 60, -23, 36
    with f.part('icicle', (ax, ay, az)):
        def icicle():
            crystal(43, 4.0, ice, at=(0, 0, 2), sides=7, tip=0.86)
            crystal(11, 3.8, ice2, at=(0, 0, 3), rot=(180, 0, 0), sides=7, tip=0.6)
            for a, h in ((20, 14), (150, 17), (270, 13)):
                r = math.radians(a)
                crystal(h, 2.2, ice2, at=(2.6 * math.cos(r), 2.6 * math.sin(r), 3), rot=(-10 * math.sin(r), 10 * math.cos(r), 0), sides=6, tip=0.8)
            torus(4.6, 1.5, brass(0.14, 0.3), at=(0, 0, 4.6))
        L.group(L.collect(icicle), at=(ax, ay, az), rot=(0, ang, 0))
    with f.part('hand', (59, -23, 34)):
        ball(1, ball_fur, at=(59.6, -24, 34.6), scale=(6.8, 6.2, 6.6))
        for k in range(3):
            ball(3.0, fur, at=(62.4 - k * 1.4, -29, 38 - k * 3.8), scale=(1.3, 1, 1), detail=4)
    with f.part('outfit', (31, -6, 76)):
        # earmuffs somebody knitted for him
        coral = worked('#A82A1C', '#FF6A4C', '#FF9A78', '#FFD0B8', rough=0.85, coat=0, relief='pebble', strength=0.4, wear=0.2, dirt=0.6)
        tube([(hx + 27 * math.cos(math.radians(a)), hy + 1, hz + 1 + 24.5 * math.sin(math.radians(a))) for a in range(-4, 185, 12)], 2.6, brass(0.18, 0.4))
        for s in (-1, 1):
            ball(1, coral, at=(hx + s * 26, hy - 3, hz + 1), scale=(6.4, 9.6, 10))
            torus(7, 1.6, worked('#D8C4A0', '#FFF4DE', '#FFFFFF', '#FFFFFF', rough=0.8, coat=0), at=(hx + s * 25, hy - 9, hz + 1), rot=(70, 0, s * 38))
    q = math.radians(ang)
    f.point('tip', (ax + 44 * math.sin(q), ay, az + 44 * math.cos(q)))
    return f


# ---------------------------------------------------------------- emberpup: a small stove that is a loyal dog
def cast_iron(scale=1.5):
    return worked('#24140E', '#5A453C', '#84695C', '#E8B48C', metal=0.72, rough=0.33, coat=0.3, relief='hammered', strength=0.34, scale=scale, wear=1.0, dirt=0.7)


def flame(path, w, mat, thick=0.6, n=30):
    K.loft(path, [w * k for k in (0.55, 1.0, 0.92, 0.6, 0.05)], [w * thick * k for k in (0.55, 1.0, 0.9, 0.55, 0.05)], mat, n=n, sides=16,
           colors=['#FFF3A6', '#FFD84E', '#FFA824', '#FF7612', '#F24E0A'])


def emberpup():
    f = start(17)
    fc = Face()
    iron, big, mid = cast_iron(), cast_iron(30), cast_iron(13)
    ember = worked('#7A1A04', '#EA5A0C', '#FF8A2C', '#FFD08A', metal=0.25, rough=0.2, coat=1.0, wear=0.5, dirt=0.7, scale=12)
    cu = B.copper()
    br, pale = brass(0.2, 0.6), brass(0.13, 0.3)
    fire = K.vcol(rough=0.4, coat=0.0, emit=1.0)
    hot = L.ember_glow('#FFD860', '#FF520A', 1.15)
    seam = glow('#FF8A1E', 2.0)
    hollow = rig.material('hollow', '#2A0C04', rough=0.8, emit='#7A1C04', emit_strength=0.5)
    iris = rig.gem('iris', '#FF8A12', glow=0.85)
    with f.part('tail', (-6, 26, 36)):
        path = [(-8, 24, 30), (-22, 27, 32), (-36, 27, 42), (-41, 26, 56), (-37, 25, 66)]
        K.loft(path, [4.2, 3.4, 3, 2.8, 2.6], [4.2, 3.4, 3, 2.8, 2.6], iron, n=60, sides=14, cross=lambda u, a: (1 + 0.16 * math.cos(3 * a + u * 34), 1 + 0.16 * math.cos(3 * a + u * 34)))
        torus(4.6, 1.8, br, at=(-26, 27, 34), rot=(0, -62, 0))
        K.loft([(-37, 25, 65), (-37, 25, 75), (-28, 24, 80), (-21, 24, 72)], [2.6, 3.2, 3, 0.6], [2.6, 3.2, 3, 0.6], fire, colors=['#C2300A', '#FF6A12', '#FFB02A', '#FFF0A0'])
        K.loft([(-37, 25, 66), (-44, 25, 74), (-45, 25, 84)], [2.4, 2.6, 0.5], [2.4, 2.6, 0.5], fire, colors=['#C2300A', '#FF7A16', '#FFE070'])
        ball(4, br, at=(-37.4, 25, 65), detail=4)
    for s, n in ((-1, 'legC'), (1, 'legD')):
        with f.part(n, (s * 17, 14, 24)):
            ball(1, mid, at=(s * 18, 12, 21), scale=(12, 14, 15))
            ball(1, mid, at=(s * 21, 4, 7), scale=(9, 12.5, 7.2))
            ball(1, ember, at=(s * 21.4, 8, 24), scale=(9.6, 11, 11))
            torus(1, 0.11, br, at=(s * 20.8, 8, 24), rot=(90, 0, s * 62), scale=(12.4, 12.4, 14))
            rivet(pale, (s * 30.4, 3.6, 25), 2.2)
            torus(8.6, 1.9, br, at=(s * 20, 8, 12), scale=(1, 1.1, 1))
            for k in (-1, 0, 1):
                ball(1, br, at=(s * 21 + k * 5.4, -7, 5), scale=(3.0, 3.4, 3.8), detail=4)
            tube([(s * 24, -6.4, 17), (s * 27, -3, 14), (s * 25, -5, 11)], 0.95, seam, smooth=False, radii=[0.4, 1, 0.4])
    with f.part('spark', (-10, 14, 34)):
        ball(3.2, glow('#FFF6C8', 3.0), at=(-10, 14, 34))
        for i in range(6):
            a = math.tau * i / 6
            tube([(-10, 14, 34), (-10 + 8 * math.cos(a), 14, 34 + 8 * math.sin(a))], 1.5, seam, radii=[1, 0.2])
    with f.part('body', (0, 0, 22)):
        ball(1, big, at=(0, 4, 33), scale=(26, 25, 22.5))
        for s in (-1, 1):
            tube([(s * 14, -20.4, 47), (s * 20, -14, 44), (s * 21, -14, 38), (s * 25, -5, 36)], 1.0, seam, smooth=False, radii=[0.4, 1, 1, 0.4])
        # hoops and rivets of a good stove
        torus(1, 0.075, br, at=(0, 13, 33), rot=(90, 0, 0), scale=(25.6, 22, 24))
        for i in range(12):
            a = math.tau * i / 12
            rivet(pale, (22.8 * math.cos(a), -5.5, 33 + 20 * math.sin(a)), 1.4)
        cyl(17.8, 9, br, at=(0, -18.6, 33), rot=(90, 0, 0), bevel=2)
        cyl(14.4, 4, hollow, at=(0, -22, 33), rot=(90, 0, 0), bevel=0.5)
        # a collar with one live coal in it
        torus(17, 3.4, br, at=(0, -4, 53.6), rot=(14, 0, 0))
        set_gem(4.2, 4.6, rig.gem('em', '#FF7A12', glow=1.0), pale, at=(0, -21.6, 51.4), claws=4)
    with f.part('fire', (0, -25, 22)):
        for x, h, w in ((-8, 17, 4.6), (0, 25, 6.4), (8, 18, 4.8), (-4, 20, 4.2), (4.4, 21, 4.2)):
            flame([(x, -25, 22), (x * 1.05, -25.4, 22 + h * 0.35), (x * 0.8 + 1, -25, 22 + h * 0.7), (x * 0.7 - 0.6, -25, 22 + h)], w, fire)
        rnd = random.Random(3)
        for i in range(9):
            hewn(3.6, 3, 3, (hot, iron)[i % 3 == 2], at=(-10.4 + i * 2.6, -25.6, 22.4 + abs(i - 4) * 0.7 + rnd.uniform(-1, 1)), n=14, seed=i, bevel=0.5)
    with f.part('grate', (15, -26, 33)):
        torus(15.0, 2.4, pale, at=(0, -26.2, 33), rot=(90, 0, 0))
        for x in (-7.6, 0, 7.6):
            h = math.sqrt(15 ** 2 - x * x)
            tube([(x, -27.2, 33 - h), (x, -29.8, 33), (x, -27.2, 33 + h)], 1.35, br)
        tube([(-14.8, -27.2, 28.6), (0, -30, 28.6), (14.8, -27.2, 28.6)], 1.2, br)
        for z in (27, 39):
            box(4, 3, 4, br, at=(-16, -25.6, z), bevel=1)
        ball(2.6, pale, at=(16.4, -28, 33), detail=4)
    for s, n in ((-1, 'legA'), (1, 'legB')):
        with f.part(n, (s * 15, -10, 28)):
            K.loft([(s * 19, -6, 32), (s * 20, -10, 23), (s * 19.6, -14, 10)], [8.6, 8.4, 6.8], [9, 8.6, 7], iron)
            ball(1, mid, at=(s * 19, -6, 32), scale=(8.6, 9, 7.4))
            ball(1, ember, at=(s * 20.4, -8.4, 30), scale=(9.2, 9.6, 8.8))
            torus(1, 0.13, br, at=(s * 20.2, -8.6, 26.4), scale=(9.8, 10, 12))
            for a in (-50, 0, 50):
                g = math.radians(a)
                rivet(pale, (s * 20.4 + 9 * math.sin(g), -8.6 - 9.4 * math.cos(g), 30), 1.3)
            for k, z in enumerate((21.6, 18.4, 15.2)):
                tube([(s * 20 - 3.6 + k * 0.4, -19.8 - k * 0.7, z), (s * 20, -21.4 - k * 0.7, z), (s * 20 + 3.6 - k * 0.4, -19.8 - k * 0.7, z)], 0.95, seam, radii=[0.6, 1, 0.6])
            torus(7.8, 2.2, br, at=(s * 19.6, -14, 13))
            ball(1, mid, at=(s * 20, -19, 7.4), scale=(10, 12.4, 7.6))
            for k in (-1, 0, 1):
                ball(1, br, at=(s * 20 + k * 5.8, -29.2 + abs(k) * 1.6, 5.4), scale=(3.4, 3.6, 4.2), detail=4)
            for k in (-0.5, 0.5):
                tube([(s * 20 + k * 5.8, -29.8, 9.6), (s * 20 + k * 5.4, -26.6, 13)], 0.8, seam, radii=[1, 0.4])
    hx, hy, hz = 0, -13, 71
    for s, n in ((-1, 'earA'), (1, 'earB')):
        with f.part(n, (s * 17, -8, 80)):
            K.loft([(s * 13, 0, 78), (s * 28, 0, 85), (s * 37, -1, 98), (s * 33, -2, 111), (s * 40, -2, 124)], [7, 12.4, 11.4, 7, 0.4], [4, 6, 5, 3, 0.3], fire, n=30, colors=['#FF7A16', '#FF6410', '#F2480A', '#D82E08', '#C02008'])
            K.loft([(s * 8, -3, 82), (s * 13, -3, 95), (s * 15, -4, 106), (s * 8, -4, 116)], [6, 8, 5.4, 0.3], [4, 4, 3, 0.3], fire, n=24, colors=['#FF7A16', '#FF6410', '#F2480A', '#D02A08'])
            flame([(s * 12, -7, 80), (s * 24, -8, 87), (s * 30, -9, 96), (s * 28, -9, 105), (s * 32, -9, 114)], 7.8, fire, 0.62)
            flame([(s * 9, -9, 83), (s * 14, -10, 92), (s * 15.4, -11, 100), (s * 11, -11, 107)], 4.8, fire, 0.6)
            flame([(s * 17, -9, 79), (s * 30, -10, 82), (s * 38, -10, 90), (s * 42, -10, 100)], 4.8, fire, 0.6)
    with f.part('head', (0, -10, 52)):
        ball(1, big, at=(hx, hy, hz), scale=(26.5, 22, 20.5))
        for pts in ([(-24, hy - 9, hz + 2), (-21, hy - 14, hz + 8), (-23, hy - 7, hz + 11)], [(23.6, hy - 9, hz + 1), (21, hy - 14, hz + 6), (22, hy - 9, hz + 11)]):
            tube(pts, 0.95, seam, smooth=False, radii=[0.4, 1, 0.4])
        for s in (-1, 1):
            ball(1, ember, at=(s * 11.6, hy - 1.4, hz + 7.6), scale=(13.6, 18.4, 14.4), rot=(0, s * 16, 0))
        # a brass seam over the skull, copper brows and muzzle
        tube([(0, hy - 21.4, hz + 6), (0, hy - 17, hz + 14), (0, hy - 6, hz + 20.6), (0, hy + 8, hz + 19)], 2.0, br)
        for y, z in ((-19.6, 11.5), (-13, 17.6), (-3, 21.6)):
            rivet(pale, (0, hy + y, hz + z), 1.7)
        for s in (-1, 1):
            torus(7.6, 2.0, br, at=(s * 17.4, hy + 4, hz + 12.6), rot=(16, s * 42, 0))
            ball(1, fc.blush, at=(s * 19.4, hy - 13.6, hz - 6.4), scale=(3.8, 2, 2.4))
        ball(1, cu, at=(0, hy - 20, hz - 12), scale=(10, 8, 5.6))
        for s in (-1, 1):
            fc.eye(s * 10.6, hy - 18.6, hz + 5.4, 7.8, 10, iris, 0.16)
        # a copper chin, and cheeks for the smile to end in
        ball(1, cu, at=(0, hy - 17, hz - 11.6), scale=(17.4, 11.4, 8.2))
        for s in (-1, 1):
            ball(1, cu, at=(s * 15.4, hy - 19.6, hz - 5.4), scale=(4.6, 4.4, 4.2), detail=4)
    # the mouth is in parts, so that he can stop smiling: the tongue slips up behind the muzzle, each half of the
    # smile turns about the middle
    with f.part('tongue', (-3.4, hy - 30, hz - 13)):
        ball(1, fc.tongue, at=(-3.4, hy - 30.6, hz - 16.6), scale=(3.9, 1.8, 5.2), rot=(0, 8, 0))
        tube([(-3.4, hy - 32.4, hz - 14.6), (-3.8, hy - 32.5, hz - 18.4)], 0.5, rig.material('fold', '#B02840', rough=0.5), radii=[1, 0.4])
    with f.part('muzzle', (0, hy - 24, hz - 8)):
        for s in (-1, 1):
            ball(1, cu, at=(s * 6, hy - 22, hz - 9), scale=(8.8, 8.4, 7.4))
            for k in (0, 1, 2):
                ball(0.9, fc.ink, at=(s * (8 + k * 2.4), hy - 29.8 + k * 1.1, hz - 8.6 - (k % 2) * 2.4), detail=3)
        ball(1, fc.ink, at=(0, hy - 29.6, hz - 3.2), scale=(5.6, 3.8, 4.0))
        ball(1.2, fc.spark, at=(-1.8, hy - 33, hz - 1.4), scale=(1.4, 0.6, 0.8), detail=3)
    for s, n in ((-1, 'smileA'), (1, 'smileB')):
        with f.part(n, (0, hy - 30.8, hz - 12.6)):
            tube([(0, hy - 30.8, hz - 12.4), (s * 5.4, hy - 31.2, hz - 14.2), (s * 11.4, hy - 29, hz - 11.8), (s * 16, hy - 26.4, hz - 7), (s * 18.2, hy - 24.2, hz - 1.8)],
                 1.35, fc.ink, radii=[0.9, 1.1, 1.1, 1, 0.6])
            if s > 0:
                crystal(4.2, 1.7, fc.white, at=(8.6, hy - 30.6, hz - 12.8), rot=(180, 0, 0), sides=8, tip=0.8)
    # brow and upper lid in one: they wait on his forehead and come down when he is sorry
    for s, n in ((-1, 'browA'), (1, 'browB')):
        with f.part(n, (s * 11, hy - 18, hz + 17)):
            ball(1, ember, at=(s * 10.8, hy - 16.2, hz + 19), scale=(8.8, 5, 3.4), rot=(0, -s * 3, 0))
            tube([(s * 5, hy - 20.4, hz + 20.4), (s * 10.2, hy - 21.0, hz + 23.4), (s * 16.6, hy - 19, hz + 22.6)], 2.0, iron, radii=[0.8, 1.15, 0.55])
    with f.part('lids', (0, -36, 84)):
        for s in (-1, 1):
            fc.lid(s * 10.6, hy - 18.6, hz + 5.4, 7.8, 10, iron, hot, 1.7)
    with f.part('grin', (0, -44, 58)):
        extrude(soft([(-9.4, 3.6), (0, 5.4), (9.4, 3.6), (8.2, -4), (4, -9), (-4, -9), (-8.2, -4)], 2), 4, fc.ink, at=(0, hy - 30, hz - 15), bevel=1)
        ball(1, fc.tongue, at=(0, hy - 32.4, hz - 20.4), scale=(5.4, 1.8, 3.6))
        for x in (-5.6, 5.6):
            crystal(3.8, 1.5, fc.white, at=(x, hy - 32.4, hz - 11.2), rot=(180, 0, 0), sides=8, tip=0.8)
    with f.part('smoke', (0, 4, 84)):
        rnd = random.Random(8)
        puff = worked('#6A5048', '#B49C90', '#E0D0C4', '#FFFFFF', rough=0.95, coat=0, wear=0.1, dirt=0.5)
        for i in range(9):
            ball(rnd.uniform(4, 6.6), puff, at=(rnd.uniform(-9, 9), 6, 74 + rnd.uniform(-5, 6)), detail=4)
    with f.part('outfit', (0, -14, 50)):
        # a smith's neckerchief
        cloth = worked('#7A1210', '#D8362A', '#F0705A', '#FFB4A0', rough=0.75, coat=0.05, relief='fine', strength=0.2, wear=0.2, dirt=0.7)
        torus(19.4, 4.2, cloth, at=(0, -7, 50.6), rot=(12, 0, 0))
        extrude(soft([(-14, 5), (14, 5), (3, -13), (-3, -13)], 1), 2.6, cloth, at=(0, -28.6, 46), rot=(-14, 0, 0), bevel=0.8)
        for x, z in ((-6, 46.4), (0, 41.6), (6, 46.4)):
            ball(1.7, enamel('#FFE7A2', '#C08A30', '#FFFFFF', 0.4), at=(x, -30.6 + (46 - z) * 0.25, z), scale=(1, 0.5, 1), detail=3)
        for s in (-1, 1):
            ball(1, cloth, at=(-21 + s * 3, -12, 51 + s * 4), scale=(6, 2.6, 3.4), rot=(0, 40 * s, 0), detail=4)
    f.point('tip', (0, hy - 34, hz - 14))
    return f


# ---------------------------------------------------------------- the pictures of the hatching scenes
def dome(phi0, phi1, k0, k1, mat, lift=0.0, nu=40, nv=30):
    """A piece of the egg's own skin."""
    return K.surface(nu, nv, lambda u, v: (on_egg(ER, EH, phi0 + (phi1 - phi0) * u, k0 + (k1 - k0) * v, lift), None), mat, wrap=False, caps=False)


def hatch_gearwing(which):
    br, pale = brass(0.18, 0.6), brass(0.12, 0.25)
    wood, dark = walnut(), worked('#32150A', '#5E2E16', '#96582E', '#C88A54', rough=0.36, coat=0.6, grain='z', wear=0.7)
    night = enamel('#15306E', '#0A1838', '#3258A8', 0.42)
    green = enamel('#14845C', '#06402E', '#3CD09A', 0.16)
    if which == 'moon':
        cream = worked('#C8B078', '#FFF0C0', '#FFFBE6', '#FFFFFF', rough=0.6, coat=0.1, wear=0.1, dirt=0.4, relief='hammered', strength=0.3)
        pts = [(26 * math.cos(math.radians(a)), 26 * math.sin(math.radians(a))) for a in range(54, 307, 6)]
        pts += [(12 + 21 * math.cos(math.radians(a)), 21 * math.sin(math.radians(a))) for a in range(278, 80, -6)]
        extrude(pts, 6, cream, bevel=1.6)
        for x, z, r in ((-17, 1, 3), (-13, -12, 2.2), (-14, 13, 2.4), (-3, -21, 1.6)):
            torus(r, 0.9, cream, at=(x, -3.2, z), rot=(90, 0, 0))
        return
    if which == 'hand':
        extrude(soft([(-1.3, -4), (1.3, -4), (1.5, 6), (3.4, 9.5), (0, 16), (-3.4, 9.5), (-1.5, 6)], 1), 1.6, pale, bevel=0.5)
        ball(2.6, br, at=(0, -0.6, 0), scale=(1, 0.7, 1), detail=4)
        return
    if which == 'door':
        # the left leaf, its hinge at x = -22, drawn from there
        pts = [(-22, 0), (0, 0), (0, 47)] + [(-22 * math.sin(math.radians(a)), 25 + 22 * math.cos(math.radians(a))) for a in range(9, 91, 9)]
        extrude(pts, 4, wood, bevel=1.2)
        inner = [(-18.6, 3.4), (-3, 3.4), (-3, 42.6)] + [(-3 - 15.6 * math.sin(math.radians(a)), 26 + 17 * math.cos(math.radians(a))) for a in range(14, 91, 11)]
        extrude(inner, 3, br, at=(0, -1.4, 0), bevel=0.8)
        extrude([(x * 0.88 - 1.3, z * 0.92 + 1.9) for x, z in inner], 3, green, at=(0, -2.2, 0), bevel=0.8)
        # a carved feather
        tube([(-10.4, -4.4, 8), (-10.8, -4.6, 22), (-8, -4.4, 35)], 0.9, pale, radii=[1.2, 1, 0.5])
        for k in range(5):
            z = 11 + k * 4.6
            for d in (-1, 1):
                tube([(-10.6, -4.2, z), (-10.4 + d * 4.6, -4.2, z + 4.4)], 0.6, pale, radii=[1, 0.5])
        ball(2.0, pale, at=(-2.6, -4.4, 21), detail=4)
        for z in (9, 32):
            cyl(1.8, 6, pale, at=(-21.4, -1.6, z), bevel=0.6)
        return
    lathe(egg_profile(ER, EH, 34), walnut(scale=1.0))
    for k, r in ((0.045, 2.6), (0.60, 2.0)):
        q = egg_profile(ER, EH, 200)[int(k * 200)]
        torus(q[0] + 0.6, r, br, at=(0, 0, q[1]))
    lathe([(17, 0), (21, 1), (21, 4), (14, 6)], br)
    # the open cupboard
    extrude(arch(24.4, 52), 6, br, at=(0, -33.4, 7), bevel=1.6)
    extrude(arch(21.6, 47), 5, rig.material('hollow', '#170A08', rough=0.8), at=(0, -35.0, 9.4), bevel=0.5)
    # a night dial over it: moon, stars, twelve gold hours
    cyl(18.4, 9, br, at=(0, -25.5, 74), rot=(82, 0, 0), bevel=2.4)
    cyl(15.4, 4, night, at=(0, -29.4, 74.6), rot=(82, 0, 0), bevel=0.8)
    torus(15.4, 1.3, pale, at=(0, -31.2, 74.8), rot=(82, 0, 0))
    lit = glow('#FFE9A6', 1.1)
    for i in range(12):
        a = math.tau * i / 12
        ball(1.5 if i % 3 == 0 else 0.95, pale, at=(12.4 * math.cos(a), -31.6 + 1.7 * math.sin(a), 74.8 + 12.4 * math.sin(a)), detail=3)
    for x, z, r in ((-6.4, 69, 2.2), (5.6, 68.4, 1.7), (7, 80, 1.7)):
        extrude(soft(star_points(r, r * 0.5), 1), 1, lit, at=(x, -31.8, z), rot=(-8, 0, 0), bevel=0.3)
    # crown and shoulders
    for s in (-1, 1):
        K.loft([(s * 18, -8, 82), (s * 22.5, -8, 90), (s * 19, -8, 99), (s * 11, -8, 101), (s * 11.6, -8, 95)], [3, 3.4, 2.8, 2.2, 0.8], [3, 3.4, 2.8, 2.2, 0.8], br)
        lathe([(3.4, 0), (4.4, 2), (2.0, 5), (3.2, 8), (0.4, 13)], pale, at=(s * 29, -14, 57))
    lathe([(8, 0), (10, 2), (6, 5), (7.4, 9), (5, 13), (1.6, 17), (0.4, 23)], pale, at=(0, 0, EH - 3))


def hatch_frostkit(which):
    ice = K.fresnel('#3FA8EC', '#F0FCFF', emit=0.40, rough=0.05, metal_=0.25, blend=0.5, mid='#8AD8FA')
    ice2 = K.fresnel('#1C7CD0', '#C8F0FF', emit=0.34, rough=0.05, metal_=0.3, blend=0.5, mid='#46B0F0')
    snow = worked('#9CC4E4', '#DCEBF6', '#F2F9FE', '#FFFFFF', rough=0.8, coat=0.1, relief='pebble', strength=0.35, wear=0, dirt=0.4, soot='#6AA0D0')
    if which == 'egg':
        lathe(egg_profile(ER, EH, 34), K.noisy(K.mat('#4AA8E8', rough=0.12, coat=1.0), [(0.32, '#2478C8'), (0.46, '#4FB0EE'), (0.6, '#9CDDFA'), (0.72, '#E8FAFF')],
                                               scale=1.1, stretch=(1, 1, 0.5), detail=3, distort=1.6, bump=0.12))
        # a cap of snow that has begun to slip
        def cap(u, v):
            edge = 0.70 + 0.05 * math.sin(u * math.tau * 5) + 0.03 * math.sin(u * math.tau * 8 + 1)
            return on_egg(ER, EH, u * 360, edge + (1 - edge) * v ** 0.8, 2.6 * min(1, v * 6 + 0.1)), None
        K.surface(90, 24, cap, snow, wrap=False, caps=False)
        for i in range(9):
            a = -80 + i * 20
            x, y, z = on_egg(ER, EH, a, 0.695 + 0.05 * math.sin((a / 360) * math.tau * 5), 1.6)
            crystal(7 + (i * 5) % 8, 2.0, ice if i % 2 else ice2, at=(x, y, z + 1), rot=(180, 0, 0), sides=6, tip=0.85)
        return
    if which == 'flower':
        for i in range(6):
            a = 60 * i
            r = math.radians(a)
            crystal(19, 1.9, ice, at=(0, 0, 0), rot=(0, a, 0), sides=4, tip=0.6)
            for d, k in ((7, 6.4), (11.6, 4.8)):
                for s in (-1, 1):
                    crystal(k, 1.3, ice2 if d < 8 else ice, at=(d * math.sin(r), -0.4, d * math.cos(r)), rot=(0, a + s * 52, 0), sides=4, tip=0.6)
        set_gem(3.2, 3.2, rig.gem('c', '#BDF2FF', glow=0.7), brass(0.14, 0.3), at=(0, -1.6, 0), claws=0)
        return
    # the tongue of ice he comes out on: from the seat of the egg down to the bench
    def tongue(u, v):
        x = -6 + 74 * u
        z = 20 * (1 - u) ** 1.8 + 2.4 + 3.4 * max(0, u - 0.86) * 7
        w = 12 + 7 * math.sin(u * 2.4)
        a = v * math.tau
        rim = 2.6 if math.cos(a) ** 2 > 0.75 else 0
        return (x + 3.4 * math.cos(a) * (u > 0.9), w * math.cos(a), z + (2.4 * math.sin(a) + rim if math.sin(a) > 0 else 3.4 * math.sin(a))), None
    K.surface(50, 40, tongue, K.fresnel('#2F92DC', '#D6F4FF', emit=0.38, rough=0.05, metal_=0.25, blend=0.4, mid='#6CC8F6'))
    for x, z, n in ((8, 15, 10), (20, 10, 13), (34, 6, 8), (48, 4, 10)):
        crystal(n, 2.2, ice2, at=(x, -13, z), rot=(176, 0, 0), sides=6, tip=0.8)


def lump(mat):
    """The coal, twice the same: once dead, once alight."""
    hewn(37, 27, 37.5, mat, at=(0, 0, 37), n=34, seed=11, bevel=1.7, rough=0.09)
    for x, y, z, r, h, seed in ((-27, -6, 15, 14, 13, 1), (25, -9, 13, 15, 12, 2), (21, 2, 62, 12, 11, 5)):
        hewn(r, r * 0.9, h, mat, at=(x, y, z), n=20, seed=seed, bevel=1.4, rough=0.10)


# where it has burst open: angle round the lump and height, as on an egg
CRACKS = (((-70, 0.42), (-44, 0.50), (-22, 0.44), (-4, 0.55), (18, 0.50), (40, 0.60), (66, 0.55)), ((-4, 0.55), (-12, 0.68), (4, 0.78), (-4, 0.90)),
          ((-22, 0.44), (-32, 0.32), (-16, 0.22), (-24, 0.12)), ((18, 0.50), (28, 0.38), (16, 0.28), (26, 0.16)), ((40, 0.60), (34, 0.72), (46, 0.82)), ((-44, 0.50), (-52, 0.64), (-38, 0.76)))


def hatch_emberpup(which):
    hot = L.ember_glow('#FFE27A', '#FF5A0A', 1.35)
    fire = K.vcol(rough=0.4, coat=0.0, emit=1.0)
    if which in ('coal', 'embers'):
        lit = which == 'embers'
        # one heap of the same lumps: black over a dead core, and once more with the core alight
        coal = K.noisy(K.mat('#2E2422', rough=0.3, coat=0.7), [(0.36, '#1C1413'), (0.55, '#3A2E2B'), (0.7, '#5E4E48')], scale=1.8, detail=4, bump=0.35)
        skin = K.noisy(K.mat('#6A1A08', rough=0.4, coat=0.4), [(0.34, '#2A100A'), (0.47, '#7A2008'), (0.60, '#E04C0A'), (0.74, '#FF9A2A')], scale=1.5, detail=4, distort=0.8, emit=0.7, bump=0.35)
        lump(skin if lit else coal)
        for path in CRACKS:
            pts = []
            for a, k in path:
                b, g = -math.pi / 2 + math.pi * k, math.radians(a)
                pts.append((36.4 * math.cos(b) * math.sin(g), -26.8 * math.cos(b) * math.cos(g) - 0.6, 37 + 36.8 * math.sin(b)))
            tube(pts, 2.5 if lit else 1.8, glow('#FF7A18', 1.7, base='#FF5A0A') if lit else rig.material('dead', '#0E0705', rough=0.8), smooth=False, radii=[0.4] + [1.0] * (len(pts) - 2) + [0.35])
        if not lit:
            # a splinter of the Titan's armour is still in it
            pale = brass(0.13, 0.3)
            leaf(((-4, -9), (5, -7), (9, 3), (2, 12), (-7, 6)), ((-1, -3), (1, 5)), [pale, brass(0.2, 0.6), pale], 3.4, at=(15, -26, 49), rot=(0, 18, 0))
        return
    if which == 'burn':
        # the mark on the felt
        rnd = random.Random(6)
        char = K.noisy(K.mat('#1C100C', rough=0.9), [(0.4, '#120A08'), (0.6, '#4A2412')], scale=3, bump=0.3)
        pts = [((36 + rnd.uniform(-5, 6)) * math.cos(math.tau * i / 26), (11.5 + rnd.uniform(-1.6, 1.8)) * math.sin(math.tau * i / 26)) for i in range(26)]
        extrude(pts, 1.4, char, bevel=0.4)
        for i in range(26):
            if i % 3:
                x, z = pts[i]
                ball(rnd.uniform(0.8, 1.7), hot, at=(x * 0.97, -1.2, z * 0.97), detail=3)
        return
    # the forge the room turns into, built at six tenths of its size
    st = worked('#4A2A1C', '#8A5A40', '#B88460', '#F0C090', rough=0.7, coat=0.08, wear=1.0, dirt=0.85, soot='#1C0D07')
    st2 = worked('#5A3424', '#A26E4E', '#CC9872', '#FFD8A8', rough=0.7, coat=0.05, wear=0.9, dirt=0.85, soot='#1C0D07')
    br, pale, iron = brass(0.2, 0.6), brass(0.13, 0.3), cast_iron()
    ball(1, rig.material('hollow', '#3A0E04', rough=0.9, emit='#B8380A', emit_strength=0.55), at=(0, 16, 26), scale=(31, 6, 38))
    for i in range(11):
        a = math.radians(-8 + i * 19.6)
        hewn(8.6, 8, 7.6, (st, st2)[i % 2], at=(-36 * math.cos(a), 4, 30 + 32 * math.sin(a)), rot=(0, math.degrees(a), 0), n=20, seed=i + 2, bevel=1.0, rough=0.05)
    for s in (-1, 1):
        for k in range(3):
            hewn(9.4, 9, 7.2, (st2, st)[k % 2], at=(s * 37, 3, 5 + k * 11.4 - 4), n=20, seed=20 + k + s, bevel=1.0, rough=0.05)
    gear(10, 10, 4, br, at=(0, -6, 64), hub=pale)
    set_gem(4, 4, rig.gem('e', '#FF7A12', glow=1.0), pale, at=(0, -10, 64), claws=4)
    for x, h, w in ((-20, 26, 7), (-9, 40, 9), (3, 50, 10), (14, 36, 8), (22, 24, 6.4)):
        K.loft([(x, 9, -2), (x * 1.08, 8, h * 0.35), (x * 0.86 + 2, 8, h * 0.7), (x * 0.8 - 1, 8, h)], [w * 0.7, w, w * 0.7, 0.4], [3, 4, 3, 0.4], fire, n=30, colors=['#FF9A1E', '#FF7012', '#F24A0A', '#C82A08'])
        K.loft([(x, 5, -2), (x * 1.05, 4, h * 0.24), (x * 0.9 + 1, 4, h * 0.48), (x * 0.86, 4, h * 0.7)], [w * 0.5, w * 0.62, w * 0.4, 0.3], [2, 3, 2, 0.3], fire, n=24, colors=['#FFF3A6', '#FFD84E', '#FFA824', '#FF7612'])
    # tongs and hammer on their hooks
    for s in (-1, 1):
        tube([(s * 44, -1, 45), (s * 52, -4, 47), (s * 53, -5, 43)], 1.3, br)
    tube([(-51, -5, 42), (-54, -5, 30), (-49, -5, 16)], 1.5, iron)
    tube([(-53, -6, 42), (-49, -6, 30), (-54, -6, 16)], 1.5, iron)
    ball(2.2, br, at=(-51.4, -7, 34), detail=4)
    cyl(1.6, 26, walnut(), at=(53, -5, 29), bevel=0.4)
    box(13, 6, 7, iron, at=(53, -5, 17), bevel=1.4)


def soft_lids(who):
    """Shut eyes that are no goggles: the skin round each eye carried on across it, without a rim, and only the lash
    drawn. Run after `parts`, which leaves plain lids behind."""
    import json
    import numpy as np
    from PIL import Image, ImageFilter
    f = CAST[who]()
    lids = f.parts['lids']['objs']
    B.show(f, 'lids')
    full, left, top = B.shoot(lids, B.PX, 8)
    for o in lids:
        o.hide_render = o.type != 'CURVE'
    lash, _, _ = B.shoot(lids, B.PX, 24)
    hx, hy, _, _ = json.load(open(B.BOXES))[f'{who}_head']['box']
    fx, fy = B.feet(B.PX)
    face = Image.open(os.path.join(rig.ASSETS, 'buddy', f'{who}_head.webp')).convert('RGBA')
    at = (round(hx * B.PX + fx) - left, round(hy * B.PX + fy) - top)
    under = Image.new('RGBA', full.size)
    under.paste(face, at)
    skin = np.asarray(under.convert('RGB')).astype(float)
    eye = full.getchannel('A').point(lambda v: 255 if v > 100 else 0).filter(ImageFilter.MaxFilter(9))
    hole = np.asarray(eye) > 0
    skin[hole] = skin[~hole].mean(axis=0)
    # the colours of the edge run inward until they meet
    for n in (31, 15, 7, 3, 1):
        for _ in range(260 if n > 1 else 500):
            m = (np.roll(skin, n, 0) + np.roll(skin, -n, 0) + np.roll(skin, n, 1) + np.roll(skin, -n, 1)) / 4
            skin[hole] = m[hole]
    # a little roundness: lighter above, and a soft shade under the lash
    a = np.asarray(eye.filter(ImageFilter.GaussianBlur(7))).astype(float) / 255
    skin += ((np.roll(a, -9, 0) - np.roll(a, 9, 0)) * -26)[..., None]
    out = Image.fromarray(np.clip(skin, 0, 255).astype('uint8'), 'RGB').convert('RGBA')
    out.putalpha(eye.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.6)))
    out.alpha_composite(lash)
    cut, box_ = B.trim(out, left, top, B.PX)
    print('LIDS', who, B.save(cut, f'buddy/{who}_lids', 84))
    B.note(f'{who}_lids', box_, f.parts['lids']['joint'])


def effects():
    """Two pictures made after the parts: shut eyes without a rim, and the light the furnace pup throws on what is
    round him, an additive picture of at most 30 %."""
    import numpy as np
    from PIL import Image
    soft_lids('frostkit')
    soft_lids('emberpup')
    n = 150
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    r = np.hypot(x, y)
    a = np.clip(1 - r, 0, 1) ** 1.5 * 255 * 0.42
    img = np.dstack([np.full((n, n), 255), 120 + 70 * np.clip(1 - r * 1.6, 0, 1), 30 + 40 * np.clip(1 - r * 1.6, 0, 1), np.minimum(a, 76)]).astype('uint8')
    B.painted('emberpup_shine', Image.fromarray(img, 'RGBA'), [-84, -140, 168, 168], (0, -56), 60)


CAST = {'gearwing': gearwing, 'frostkit': frostkit, 'emberpup': emberpup}
HATCH = {'gearwing': (hatch_gearwing, ('case', 'door', 'hand', 'moon')), 'frostkit': (hatch_frostkit, ('egg', 'flower', 'tongue')),
         'emberpup': (hatch_emberpup, ('coal', 'embers', 'forge', 'burn'))}

if __name__ == '__main__':
    from buddies_run import run
    run('buddies4', '_boxesC1', CAST, HATCH, effects)
