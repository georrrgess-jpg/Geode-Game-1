"""Buddies, second batch: mossy, button and flint. See art/buddies_run.py for the commands.

    python art/buddies3.py black | look <id> | parts <id> [part ...|rest] | still <id> | effects | hatch <id> [name ...] | boxes
"""
import math
import random

import buddies2 as B
import hammers_lib as L
import rig
import skins_lib as K
from buddies2 import EH, ER, Face, brass, copper, enamel, hide, leaf, limb, mitt, on_egg, soft, start, steel
from hammers_lib import (U, ball, box, carve, crystal, cyl, extrude, glow, lathe, rivet, set_gem, smooth_lathe,  # noqa: F401
                         torus, tube, worked)

# the portrait wears its resting face: what only a pose or a habit shows stays out of it
B.EXTRA |= {'lidL', 'lidR', 'drops', 'ball', 'patch', 'chips'}


def turned(fn, at=(0, 0, 0), rot=(0, 0, 0)):
    return L.group(L.collect(fn), at=at, rot=rot)


def green(i=0, rough=0.85):
    c, l = (('#4E8A1E', '#8CC83C'), ('#3E7418', '#6EAE2C'), ('#6AA428', '#B4DE54'))[i % 3]
    return worked('#24400E', c, l, l, rough=rough, coat=0, relief='pebble', strength=0.3, wear=0.3, dirt=0.6)


def tuft(pts, mats, r=(2.6, 4.4), seed=1):
    rnd = random.Random(seed)
    for i, p in enumerate(pts):
        ball(rnd.uniform(*r), mats[i % len(mats)], at=p, scale=(1.12, 1.05, 0.85), detail=3)


# ---------------------------------------------------------------- mossy: a snail whose house is a geode
SHELL = (-9, 4, 46)
HINGE, FRONT = (-17, 76), (23, 34)     # the line along which the house opens
OPEN = 17
druse = lambda: [K.fresnel(d, e, emit=0.42, rough=0.05, metal_=0.3, blend=0.45, mid=m)  # noqa: E731
                 for d, m, e in (('#6A22B4', '#A85CF0', '#EBCBFF'), ('#4A128C', '#8A3CDC', '#D8A8FF'), ('#8E44DC', '#C48CFF', '#FFFFFF'))]


def geode_stone():
    return worked('#4C4436', '#94896E', '#B9AE8E', '#F4EBCF', rough=0.62, coat=0.12, relief='pebble', strength=0.16, wear=0.9, dirt=0.8,
                  soot='#241C14')


def house(rx, ry, rz, mat, keep):
    """The rough stone, cut along its opening. keep = 'low' or 'lid'."""
    cx, cy, cz = SHELL
    ob = K.rock(rx, ry, rz, mat, at=SHELL, amp=0.07, freq=1.9, seed=3)
    (hx, hz), (fx, fz) = HINGE, FRONT
    d = math.degrees(math.atan2(hz - fz, fx - hx))
    n = (math.sin(math.radians(d)), math.cos(math.radians(d)))
    s = 60 if keep == 'low' else -60
    cut = L.box(200, 200, 120, mat, at=((hx + fx) / 2 + n[0] * s, cy, (hz + fz) / 2 + n[1] * s), rot=(0, d, 0), bevel=0)
    bpy_update()
    return carve(ob, [cut])


def bpy_update():
    import bpy
    bpy.context.view_layer.update()


def coil(cx, cz, r1, turns, w, mat, y0=4, base=(9, 46, 32, 27, 31), taper=0.45, phase=0.6, n=70):
    """A snail's line lying on the shell's side that faces us."""
    pts, rad = [], []
    for i in range(n):
        k = i / (n - 1)
        a = phase + turns * math.tau * k
        r = r1 * k ** 0.8 + 0.4
        x, z = cx + r * math.cos(a), cz + r * math.sin(a)
        q = 1 - ((x + base[0]) / base[2]) ** 2 - ((z - base[1]) / base[4]) ** 2
        pts.append((x, y0 - base[3] * math.sqrt(max(0.02, q)) - 0.2, z))
        rad.append(taper + (1 - taper) * k)
    tube(pts, w, mat, radii=rad)
    return pts


def snail_skin():
    return worked('#5C7A3A', '#AECB78', '#D3E6A0', '#F4FBD2', rough=0.32, coat=0.6, relief='pebble', strength=0.14, wear=0.35, dirt=0.45)


def mossy():
    f = start(8)
    fc = Face()
    skin = snail_skin()
    spot = worked('#4E6E2E', '#86AC50', '#A6C870', '#D8F0A8', rough=0.35, coat=0.6, wear=0.2, dirt=0.4)
    pale = worked('#A8B070', '#E9EDB8', '#F8FADA', '#FFFFFF', rough=0.32, coat=0.6, wear=0.2, dirt=0.35)
    st = geode_stone()
    band = worked('#7A5A3C', '#D9BC8C', '#F2DDB4', '#FFF8E2', rough=0.42, coat=0.3, relief='pebble', strength=0.2, wear=1.0, dirt=0.9)
    gems = druse()
    br, cu, shine = brass(), copper(), brass(0.14, 0.3)
    greens = [green(i) for i in range(3)]
    iris = rig.gem('iris', '#C9761A', glow=0.45)
    lid = worked('#5C7A3A', '#93B45C', '#B7D480', '#E6F4B8', rough=0.35, coat=0.6, wear=0.3, dirt=0.4)
    with f.part('drops', (-30, -4, 90)):
        water = K.fresnel('#2FA8E8', '#FFFFFF', emit=0.5, rough=0.05, metal_=0.1, mid='#8CDCFF')
        for x, z, r in ((-1, 0, 1.5), (0.6, -5, 1.9), (-1.6, -10, 1.6), (2.4, -9, 1.3), (0.2, -15, 1.9)):
            ball(r, water, at=(-28 + x, -6, 92 + z), scale=(1, 1, 1.4), detail=3)
    with f.part('tail', (-40, 8, 12)):
        path = [(-24, 9, 9), (-44, 9, 9), (-57, 7, 16), (-61, 5, 29), (-55, 4, 40), (-48, 4, 37)]
        K.loft(path, [9, 8, 6, 4.4, 3.2, 2.0], [7, 6, 5, 4, 3, 2.0], skin, n=44, sides=20)
    with f.part('body', (0, 0, 8)):
        # the foot, with a soft frilled hem
        K.loft([(-50, 5, 7), (-34, 2, 9), (-8, 0, 10), (18, 0, 11), (33, -1, 17), (39, -3, 25), (39.6, -3, 31)],
               [5, 8.5, 10, 11, 13, 12, 5], [7, 14, 18, 17, 14, 12, 5], skin, n=54, sides=30)
        # rounded off under the head: it is seen when he draws in
        ball(12.6, skin, at=(39.6, -3, 31), scale=(1, 1, 0.95))
        for x, y, z, q in ((-30, -13, 12, 2.6), (-22, -16.4, 9.6, 1.8), (18, -15.6, 14, 2.4), (25, -14, 19, 1.8), (27, -14.4, 12, 1.5)):
            ball(1, spot, at=(x, y, z), scale=(q * 1.3, 1.6, q), detail=3)
        for i in range(17):
            a = math.pi * (1.02 + 0.98 * i / 16)
            ball(1, pale, at=(-6 + 45 * math.cos(a), 17 * math.sin(a) * 0.98, 3.4), scale=(4.8, 3.4, 3.4), detail=3)
        K.loft([(6, 2, 10), (27, 0, 13), (38, -2, 24), (40, -3, 38)], [13, 13, 12.5, 12], [12, 13, 13, 12], skin, n=30, sides=26)
        for i in range(4):
            x, z = 41 + 3.6 * math.sin(i * 0.9), 10 + i * 5.4
            ball(1, pale, at=(x, -8.6 - 1.4 * math.sin(i), z), scale=(8.4 - i * 0.5, 7, 3.3), rot=(0, -14, 20), detail=4)
    with f.part('bodyShell', (6, 0, 16)):
        house(33, 27, 32, st, 'low')
        cx, cy, cz = SHELL
        # behind the opening lies the druse, its rim banded like agate
        for r, m, dy in ((0.96, gems[0], 1), (0.9, gems[1], -1.5)):
            ball(1, m, at=(cx, cy + 4 + dy, cz), scale=(33 * r, 21 * r, 32 * r))
        rnd = random.Random(5)
        (hx, hz), (fx, fz) = HINGE, FRONT
        dx, dz = fx - hx, fz - hz
        ln = math.hypot(dx, dz)
        nx, nz = -dz / ln, dx / ln
        ang = math.degrees(math.atan2(nx, nz))
        for i in range(15):
            k = 0.1 + 0.84 * i / 14
            up = math.sin(math.pi * k)
            crystal(6 + 9.5 * up * rnd.uniform(0.75, 1.1), rnd.uniform(3.2, 4.8), gems[i % 3],
                    at=(hx + dx * k - nx * 1.5, cy - 15 * math.sin(math.pi * k) + (i % 2) * 5, hz + dz * k - nz * 1.5),
                    rot=(18 - (i % 2) * 14, ang + rnd.uniform(-17, 17), 0), tip=0.5)
        line = coil(-16.5, 40, 22, 2.35, 3.9, band)
        # slivers of the druse have grown through along the line
        for i, k in enumerate((30, 38, 45, 51, 57, 62, 66)):
            x, y, z = line[k]
            L.jewel(1.7 + i * 0.22, 2.2 + i * 0.26, gems[i % 3], at=(x, y - 3.0 - i * 0.12, z), rot=(0, i * 40, 0), sides=6)
        tuft([(-37, -3, 57), (-39, -4, 51), (-35, -8, 62), (-40, 0, 45), (-33, -5, 67), (-38, -9, 55)], greens, seed=3)
        tuft([(3, -21, 19), (-3, -22, 17), (8, -18, 18), (-8, -20, 17)], greens, (2.2, 3.4), seed=6)
        # a hinge somebody made with care
        cyl(3.6, 26, br, at=(hx - 1, cy - 3, hz - 0.5), rot=(90, 0, 0), bevel=1)
        ball(2.6, shine, at=(hx - 1, cy - 16.6, hz - 0.5), detail=4)
    with f.part('bodyLid', (HINGE[0], 0, HINGE[1])):

        def cap():
            house(33.4, 27.4, 32.4, st, 'lid')
            cx, cy, cz = SHELL
            # its rim: brass, with a latch that is never used
            rim = []
            for i in range(21):
                k = i / 20
                x, z = HINGE[0] + (FRONT[0] - HINGE[0]) * k, HINGE[1] + (FRONT[1] - HINGE[1]) * k
                q = 1 - ((x - cx) / 33.4) ** 2 - ((z - cz) / 32.4) ** 2
                rim.append((x + 0.6, cy - 27.4 * math.sqrt(max(0.0, q)) - 0.3, z + 0.8))
            tube(rim, 2.1, br)
            for k in (4, 10, 15):
                rivet(shine, (rim[k][0], rim[k][1] - 1.6, rim[k][2]), 1.7)
            tuft([(-4, -4, 79), (2, -7, 78), (8, -5, 76), (-1, -12, 75), (13, -8, 71), (5, -14, 71), (-8, -9, 78), (10, 2, 76)], greens, seed=9)
            tuft([(20, -14, 57), (18, -17, 53), (22, -10, 60)], greens, (2, 3.2), seed=12)
        # at rest the door stands open by a hand's breadth: a pose shuts it
        for o in [L.group(L.collect(cap))]:
            L.group([L.group([o], at=(-HINGE[0], 0, -HINGE[1]))], at=(HINGE[0], 0, HINGE[1]), rot=(0, -OPEN, 0))
    with f.part('fern', (-29, 0, 74)):
        clay = worked('#7A3216', '#D9713A', '#F0986A', '#FFD0AE', rough=0.6, coat=0.1, wear=0.8, dirt=0.6)
        turned(lambda: (lathe([(0.1, 0), (4.6, 0), (6.4, 8), (6.2, 8.4), (5, 8.4), (5, 7)], clay), torus(6.4, 1.5, clay, at=(0, 0, 8)),
                        ball(1, rig.material('soil', '#3A1E10', rough=0.9), at=(0, 0, 7.4), scale=(5.4, 5.4, 1.6))), at=(-31, -4, 69), rot=(0, -14, 0))
        for i, (a, h) in enumerate(((-62, 14), (-30, 19), (2, 21), (32, 17), (58, 12))):
            s = math.sin(math.radians(a))
            pts = [(-32.6, -4, 77), (-32.6 + s * h * 0.45, -5, 77 + h * 0.7), (-32.6 + s * h * 1.0, -6, 77 + h * (0.98 - 0.45 * abs(s)))]
            curve = K.spline(pts, 9)
            tube(pts, 0.9, greens[1], radii=[1.2, 1, 0.5])
            for j in range(2, 9):
                p, q = curve[j], curve[j] - curve[j - 1]
                t = math.degrees(math.atan2(q.x, q.z))
                for sd in (-1, 1):
                    ball(1, greens[2 if (i + j) % 2 else 0], at=(p.x + sd * 1.7 * math.cos(math.radians(t)), p.y - 0.6, p.z - sd * 1.7 * math.sin(math.radians(t))),
                         scale=(2.5 * (1.15 - j / 12), 0.8, 1.15), rot=(0, t - sd * 25, 0), detail=3)
    with f.part('can', (-55, 0, 40)):
        # a watering can, hung on his own tail
        lathe([(0.1, 0), (7.4, 0), (7.8, 1), (6.6, 11), (6.0, 12), (0.1, 12)], cu, at=(-57, -4, 20))
        torus(7.6, 1.1, br, at=(-57, -4, 21))
        torus(6.3, 1.1, br, at=(-57, -4, 31.6))
        torus(6.4, 1.3, br, at=(-57, -4, 34), rot=(90, 0, 0), scale=(0.9, 1, 1))
        tube([(-51, -5, 24), (-44, -6, 28), (-40, -6, 36)], 1.6, cu, radii=[1.4, 1, 0.8])
        turned(lambda: lathe([(1.6, 0), (3.8, 3), (0.1, 3.6)], br), at=(-40.4, -6, 35), rot=(0, 26, 0))
    # the eyes on their stalks: two parts, for he looks with them one at a time
    for n, x0, x1, z1 in (('L', 34, 35, 80), ('R', 46, 61, 74)):
        with f.part('neck' + n, (x0, -4, 48)):
            K.loft([(x0 + 1, -3, 43), (x0 - (3 if n == 'L' else -3), -4, 58), (x1, -6, z1 - 6)], [6.4, 4.6, 5.2], [6.4, 4.6, 5.2], skin, n=20, sides=20)

            def eye():
                ball(12.0, skin, at=(0, 3, 0))
                fc.eye(0, -5.4, -0.4, 9.2, 10.2, iris, 0.12)
                ball(1, lid, at=(0, -2.4, 7.4), scale=(11.4, 9.6, 5.6), rot=(8, 0, 0))
                tuft([(-7, -7, 13.4), (-2.5, -9, 14.6), (2.5, -9, 14.4), (7, -7, 13)], greens, (2.4, 3.3), seed=14)
            turned(eye, at=(x1, -8, z1), rot=(4, -4 if n == 'L' else 5, 16))
        with f.part('lid' + n, (x1, -14, z1 + 6)):
            turned(lambda: fc.lid(0, -5.6, -0.6, 9.4, 10.2, lid, w=1.7), at=(x1, -8, z1), rot=(4, -4 if n == 'L' else 5, 16))
    with f.part('head', (38, -4, 30)):
        def face():
            ball(1, skin, scale=(19, 17, 15.5))
            ball(1, pale, at=(0, -5.5, -4.4), scale=(15.4, 13, 10))
            fc.smile(0, -18.4, -2.4, 6.4, 1.2)
            for s in (-1, 1):
                ball(1, fc.blush, at=(s * 11.8, -12.6, 0.4), scale=(3.4, 1.8, 2.2), rot=(0, 0, s * 30))
                ball(0.9, fc.ink, at=(s * 1.7, -17.4, 4.6), detail=3)
            # an old gardener's beard
            tuft([(-4, -15.5, -10), (0, -16.5, -11), (4, -15.5, -10), (-1.6, -15.5, -14.4), (2, -15.4, -14), (0.2, -14.6, -18)], greens, (2.8, 3.7), seed=21)
        turned(face, at=(40, -6, 42), rot=(0, 0, 18))
    with f.part('grin', (43, -22, 40)):
        turned(lambda: fc.grin(0, -18.6, -3.4, 6.6, 5), at=(40, -6, 42), rot=(0, 0, 18))
    with f.part('outfit', (40, -5, 54)):
        straw = worked('#B07818', '#F2C458', '#FFE08A', '#FFF6CC', rough=0.6, coat=0.1, wear=0.6, dirt=0.6)

        def hat():
            for i in range(6):
                torus(9 + i * 1.75, 1.35, straw, at=(0, 0, -abs(i - 2) * 0.35))
            smooth_lathe([(9.6, 0), (9.2, 5), (6.6, 9.4), (0.1, 10.6)], straw)
            for z, r in ((3, 9.5), (6, 8.8), (8.6, 7.2)):
                torus(r, 0.8, straw, at=(0, 0, z))
            torus(9.8, 1.5, enamel('#D8463A', '#7A1A14', '#FF8A78', 0.4), at=(0, 0, 1.8))
        turned(hat, at=(43, -8, 57), rot=(8, 6, 0))
    f.point('tip', (24, -5, 50))
    return f


# ---------------------------------------------------------------- button: a tailor mouse with a thimble for a helmet
def fur():
    return worked('#B88A5C', '#FFE6BE', '#FFF3DC', '#FFFFFF', rough=0.75, coat=0.05, relief='fine', strength=0.3, wear=0.2, dirt=0.6, soot='#4A2A18')


def button():
    f = start(14)
    fc = Face()
    fu = fur()
    soft_ = worked('#D8B488', '#FFF6E2', '#FFFFFF', '#FFFFFF', rough=0.75, coat=0, wear=0.1, dirt=0.4)
    pink = worked('#B8584C', '#F9A79A', '#FFCDBF', '#FFF0E8', rough=0.5, coat=0.3, wear=0.2, dirt=0.5)
    red = hide('#C22A2E', '#5E0C14', '#F0665A')
    dark = hide('#7E1820', '#3A0810', '#C24444')
    br, shine, st = brass(), brass(0.14, 0.3), steel()
    teal = worked('#0A4F52', '#12857D', '#2CC4B0', '#8CF0E0', rough=0.8, coat=0, relief='pebble', strength=0.3, wear=0.3, dirt=0.5)
    silver = worked('#7C8CA0', '#D8E4EE', '#FFFFFF', '#FFFFFF', metal=0.9, rough=0.2, coat=0.6, wear=0.7, dirt=0.4)
    cord = worked('#8A1420', '#E5324A', '#FF7A80', '#FFC8C0', rough=0.6, coat=0.1, wear=0.3, dirt=0.4)
    white = worked('#C8A878', '#FFF4DC', '#FFFFFF', '#FFFFFF', rough=0.6, coat=0.1, wear=0.1, dirt=0.3)
    amber = rig.gem('iris', '#D9781C', glow=0.7)
    with f.part('patch', (0, 0, 4)):
        # a patch of felt that lies on the bench
        turned(lambda: (box(22, 15, 2.2, teal, bevel=1), [tube([(x, y, 1.0), (x + 3, y, 1.0)], 0.7, white) for y in (-5.5, 5.5) for x in (-9, -4, 1, 6)],
                        [tube([(x, y, 1.0), (x, y + 3, 1.0)], 0.7, white) for x in (-9.4, 9.4) for y in (-4, 0.6)]), at=(0, 0, 3), rot=(26, 0, 0))
    with f.part('tail', (-8, 10, 12)):
        K.loft([(-6, 10, 13), (-24, 12, 5), (-42, 10, 8), (-51, 8, 22), (-45, 7, 36), (-35, 7, 34), (-36, 7, 26)],
               [3.4, 3.1, 2.8, 2.4, 2.1, 1.7, 1.2], [3.4, 3.1, 2.8, 2.4, 2.1, 1.7, 1.2], pink, n=56, sides=14)
        # she tied a bow on it so as not to forget something
        for s in (-1, 1):
            ball(1, red, at=(-50 + s * 5, 5, 25 + s * 1.4), scale=(5, 2.2, 3.4), rot=(0, s * -18, 0), detail=4)
        ball(2.2, red, at=(-50, 3.6, 25), detail=4)
    for s, n in ((-1, 'headEarL'), (1, 'headEarR')):
        with f.part(n, (s * 17, 6, 74)):
            def ear(s=s):
                smooth_lathe([(0.1, -3.4), (14, -3.2), (20.6, 0), (19.4, 2.4), (15, 0.6), (0.1, -0.6)], fu)
                smooth_lathe([(16.4, 1.0), (14, 0.1), (0.1, -0.9)], pink)
                if s < 0:
                    # mended once: a red patch and its stitches
                    turned(lambda: (extrude(soft([(-5, -5), (5, -5), (5, 5), (-5, 5)], 2), 2.2, red, bevel=0.8),
                                    [tube([(x, -1.4, z), (x * 1.42, -1.6, z * 1.42)], 0.75, white) for x, z in ((-4, 0), (4, 0), (0, 4), (0, -4), (3, 3), (-3, 3), (3, -3), (-3, -3))]),
                           at=(-7, 7, 1.0), rot=(-90, 0, 12))
            turned(ear, at=(s * 31, 6, 83), rot=(90, 0, s * 12))
            limb(fu, [(s * 14, 5, 74), (s * 22, 6, 79)], 5.4)
    for s, n in ((-1, 'legL'), (1, 'legR')):
        with f.part(n, (s * 8, 0, 15)):
            limb(fu, [(s * 8, 0, 17), (s * 9, -1, 8)], 5.0)
            ball(1, dark, at=(s * 10, -5, 5), scale=(8, 12.4, 5.4))
            ball(1, red, at=(s * 10, -9, 6), scale=(6.6, 7, 4.4))
            torus(5.6, 1.7, white, at=(s * 9.2, -1.6, 10.6))
            extrude([(-8, 0), (8, 0), (8, 2), (-8, 2)], 20, dark, at=(s * 10, -5, 0), bevel=0.9)
    with f.part('body', (0, 0, 16)):
        smooth_lathe([(6, 12), (17, 13), (18.4, 17), (15.4, 28), (11.6, 40), (8, 47), (4, 49)], red)
        torus(17.8, 1.7, white, at=(0, 0, 14.6))
        # cream shirt front, buttons down it and stitches at the seams
        ball(1, soft_, at=(0, -7.4, 31), scale=(8.6, 9.2, 15.5), rot=(12, 0, 0))
        for i, (z, r) in enumerate(((40.5, 15.6), (32, 18.2))):
            turned(lambda i=i: (cyl(3.5, 2.0, (shine, enamel('#12857D', '#0A4F52', '#2CC4B0'), shine)[i], rot=(90, 0, 0), bevel=0.6),
                                [ball(0.62, fc.ink, at=(a, -1.0, b), detail=2) for a in (-0.9, 0.9) for b in (-0.9, 0.9)]), at=(0, -r, z), rot=(-12, 0, 0))
        for s in (-1, 1):
            for i in range(6):
                z = 17 + i * 4.4
                tube([(s * (10.4 - i * 0.55), -14.6 + i * 1.25, z), (s * (10.1 - i * 0.55), -14.4 + i * 1.25, z + 2.4)], 0.8, white)
        # a tailor's belt with a bobbin
        torus(17.0, 2.0, dark, at=(0, 0, 21.5))
        box(7, 3, 6, br, at=(9, -15.6, 21.5), rot=(0, 0, 28), bevel=1)
        cyl(2.6, 9, cord, at=(-13, -13, 17.6), bevel=0.5)
        for z in (12.6, 22.4):
            cyl(3.9, 1.8, worked('#4A2210', '#B06A34', '#E0A868', grain='z'), at=(-13, -13, z), bevel=0.6)
        # a collar with two points
        for s in (-1, 1):
            extrude(soft([(0, 0), (s * 11, 3), (s * 9, -7)], 1), 2.4, white, at=(s * 1.0, -11.6, 47), rot=(-24, 0, s * 16), bevel=0.8)
    with f.part('head', (0, 0, 47)):
        ball(1, fu, at=(0, 0, 65), scale=(25.5, 21.5, 21))
        for s in (-1, 1):
            ball(1, soft_, at=(s * 12, -10, 57), scale=(11.4, 10, 9.4))
        ball(1, soft_, at=(1, -17.6, 57.6), scale=(9.4, 9.2, 7.6))
        ball(1, pink, at=(1, -26.6, 61.4), scale=(3.7, 2.8, 2.8))
        ball(0.8, fc.spark, at=(0, -29.2, 62.6), detail=3)
        for x in (-10.6, 12):
            ball(1, fc.ink, at=(x, -16.4, 68), scale=(7.2, 4.4, 9.2))
            ball(1, amber, at=(x, -18.9, 65), scale=(5.4, 2.6, 5.4))
            ball(1, fc.ink, at=(x, -20.6, 67), scale=(3.2, 1.4, 4.2))
            ball(2.4, fc.spark, at=(x - 2.0, -22, 72), detail=3)
            ball(1.1, fc.spark, at=(x + 2.6, -22, 64), detail=3)
            tube([(x - 5, -18.6, 79.4), (x, -20, 81.2), (x + 5, -18.6, 79.6)], 1.0, fc.ink, radii=[0.4, 1.1, 0.4])
        for s in (-1, 1):
            ball(1, fc.blush, at=(s * 18.6 + 0.6, -17.6, 58), scale=(3.6, 2.0, 2.5), rot=(0, 0, s * 38))
            for k in (0, 1):
                tube([(s * 9 + 1, -24, 57 - k * 2.6), (s * 21, -25, 58.4 - k * 5), (s * 28, -22, 58 - k * 6.4)], 0.62, white, radii=[1, 0.9, 0.35])
        for q in (-1, 1):
            tube([(1 + q * 0.2, -27.0, 55.4), (1 + q * 2.4, -26.8, 53.8), (1 + q * 4.6, -25.6, 55.8)], 0.72, fc.ink, radii=[0.9, 1, 0.5])
        box(4.4, 1.8, 4.4, soft_, at=(1, -24.6, 51.4), bevel=0.8)
        # the thimble, on straight as a soldier's

        def thimble():
            lathe([(14.8, 0), (15.8, 0.4), (15.8, 2.8), (14.6, 3.4), (12.0, 22), (10.4, 25), (6, 26.8), (0.1, 27.2)], silver)
            torus(15.2, 1.5, br, at=(0, 0, 1.4))
            torus(13.9, 1.1, br, at=(0, 0, 7))
            pit = rig.material('pit', '#5E7084', metal=0.6, rough=0.45)
            for j in range(4):
                for i in range(16):
                    a = math.tau * (i + 0.5 * (j % 2)) / 16
                    r = 13.35 - j * 0.5
                    ball(1, pit, at=(r * math.cos(a), r * math.sin(a), 10.4 + j * 3.6), scale=(0.62, 1.25, 1.25), rot=(0, 0, math.degrees(a)), detail=3)
            set_gem(2.8, 2.8, rig.gem('ruby', '#E5324A', glow=0.5), shine, at=(0, -14.6, 4), claws=0)
        turned(thimble, at=(2, -2, 80), rot=(5, 9, 0))
        for s in (-1, 1):
            tube([(s * 15 + 1, -6, 81), (s * 24, -9, 70), (s * 22, -10, 58)], 1.0, dark)
    with f.part('lids', (0, -20, 77)):
        fc.lid(-10.6, -16.6, 68, 7.0, 9.0, fu)
        fc.lid(12, -16.6, 68, 7.0, 9.0, fu)
    with f.part('grin', (1, -25, 54)):
        fc.grin(1, -26.6, 52.6, 4.8, 4.8)
        box(4.0, 1.6, 2.8, soft_, at=(1, -29, 53.6), bevel=0.7)
    with f.part('armL', (-13, -4, 40)):
        limb(red, [(-12, -4, 40), (-22, -9, 33), (-21, -16, 25)], 4.6)
        torus(4.6, 1.9, white, at=(-21, -15.4, 26), rot=(30, 0, 0))
        mitt(pink, (-20.4, -18, 21), 5.2, 1)
        # the pincushion she wears like a watch
        ball(1, teal, at=(-24, -17.6, 29.6), scale=(5, 4.4, 4.2), detail=4)
        for a, b in ((-30, 0), (10, 1), (40, 0)):
            s = math.sin(math.radians(a))
            tube([(-24 + s * 3, -19, 32), (-24 + s * 7, -20, 37 + b)], 0.5, st)
            ball(1.3, (shine, cord, shine)[b], at=(-24 + s * 7, -20, 37.6 + b), detail=3)
    with f.part('needle', (32, -20, 34)):
        def needle():
            lathe([(0.1, 60), (0.7, 54), (1.7, 34), (2.0, 0), (2.1, -18), (0.1, -19)], st)
            torus(3.2, 1.4, st, at=(0, 0, -21.6), rot=(90, 0, 0), scale=(0.8, 1.6, 1))
            for z in (-3, -1, 7, 9):
                torus(2.1, 0.8, shine, at=(0, 0, z))
        turned(needle, at=(32, -20, 34), rot=(0, 24, 0))
    with f.part('thread', (23, -20, 13)):
        # through the eye and off behind her
        tube([(22, -21, 14), (17, -24, 7), (8, -25, 3.6), (-4, -24, 5), (-8, -23, 2), (-19, -22, 1.8), (-26, -21, 4)], 0.95, cord)
        tube([(22.6, -20, 14), (24.4, -18, 8), (28, -19, 5)], 0.95, cord, radii=[1, 1, 0.8])
    with f.part('armR', (13, -4, 40)):
        limb(red, [(12, -4, 40), (23, -10, 33), (31, -17, 33)], 4.6)
        # her own left sleeve: open at the elbow, with one stitch that never held
        ball(1, soft_, at=(23.4, -13.4, 33.4), scale=(4.4, 3, 3), rot=(0, 20, 0), detail=4)
        for x, z, a in ((20.4, 36.6, 30), (25, 37.2, 0), (27.4, 33, -40), (22, 30, 10)):
            turned(lambda: extrude([(-1.6, 0), (1.6, 0), (0, 4)], 1.4, red, bevel=0.3), at=(x, -14.4, z), rot=(0, a + 180, 0))
        tube([(20, -16.4, 31.6), (25, -16.8, 36), (28, -17, 38.6), (30, -17, 36.6)], 0.7, white)
        torus(4.6, 1.9, white, at=(29.4, -16, 33), rot=(0, 70, 0))
    with f.part('hand', (32, -22, 34)):
        mitt(pink, (32, -23.4, 33.6), 5.7, -1)
    with f.part('outfit', (0, 0, 48)):
        # a long scarf in many colours, every remnant of the year
        tones = [worked(*c, rough=0.75, coat=0, relief='pebble', strength=0.35, wear=0.3, dirt=0.5) for c in
                 (('#A86A08', '#FFC53F', '#FFE08A', '#FFF6D0'), ('#0A4F52', '#1FA394', '#5FE0CC', '#C0FFF0'), ('#17599E', '#4AA8F0', '#9CD6FF', '#E0F4FF'))]
        for i in range(12):
            a, b = math.tau * i / 12, math.tau * (i + 1.12) / 12
            tube([(13 * math.cos(q), 12 * math.sin(q) - 1, 48.6 - 1.2 * math.sin(q)) for q in (a, (a + b) / 2, b)], 4.0, tones[i % 3])
        for i in range(5):
            box(9.6, 3, 6.4, tones[(i + 1) % 3], at=(-9 - i * 0.9, -16.4 - i * 0.8, 44 - i * 5.6), rot=(-8, 8, 0), bevel=1.2)
        for x in (-3, 0, 3):
            tube([(-13.4 + x, -20, 19), (-14 + x, -20.6, 14.6)], 0.8, tones[1])
    a = math.radians(24)
    f.point('tip', (32 + 60 * math.sin(a), -20, 34 + 60 * math.cos(a)))
    return f


# ---------------------------------------------------------------- flint: a chestnut with a temper, made of arrowheads
def knapped():
    tones = [worked(d, c, l, '#F2F6F4', rough=0.24, coat=0.7, wear=0.9, dirt=0.35, soot='#1C1A1C') for d, c, l in
             (('#38424C', '#6E7E8A', '#A2B2BA'), ('#2A323C', '#54626E', '#8494A0'), ('#4A565E', '#8E9EA6', '#C4D0D2'), ('#222A34', '#445260', '#70808C'))]
    honey = [K.fresnel(d, e, emit=0.42, rough=0.08, metal_=0.1, blend=0.45, mid=m) for d, m, e in
             (('#D07A10', '#FFB02E', '#FFEBB0'), ('#B86208', '#F0951C', '#FFDC8C'), ('#E8982A', '#FFC95A', '#FFF8D8'))]
    return tones, honey


HEAD_ = [(-3.6, 0), (-3.9, 4), (-8.2, 7.4), (-7.4, 13), (-4.6, 21), (0, 31), (4.6, 21), (7.4, 13), (8.2, 7.4), (3.9, 4), (3.6, 0)]


def arrow(at, rot, size, mats, thick=4.2):
    """One spike: a chipped arrowhead, grey at the root and clear honey at the point."""
    tones, honey = mats

    def make():
        s = size
        leaf([(x * s, z * s) for x, z in HEAD_], [(0, 2 * s), (0.6 * s, 9 * s), (-0.5 * s, 16 * s), (0, 26 * s)], tones, thick * s)
        leaf([(x * s, z * s) for x, z in ((-5.7, 18.2), (0, 32), (5.7, 18.2), (2.0, 19.8), (-1.6, 18.6))], [(0.2 * s, 21 * s), (0, 27 * s)], honey, thick * s * 0.86)
    return turned(make, at=at, rot=rot)


def flint():
    f = start(20)
    fc = Face()
    mats = knapped()
    coat = worked('#3A3430', '#756A62', '#9A8E82', '#D8CCBC', rough=0.7, coat=0.05, relief='fine', strength=0.3, wear=0.5, dirt=0.6)
    tan = worked('#A8703C', '#F6CE98', '#FFE4BE', '#FFF8E8', rough=0.7, coat=0.05, relief='fine', strength=0.2, wear=0.2, dirt=0.5)
    paw = worked('#4A3428', '#8A6248', '#B88A68', '#E8C8A4', rough=0.6, coat=0.15, wear=0.4, dirt=0.6)
    nose = rig.material('nose', '#2A1614', rough=0.12, coat=1.0)
    iris = rig.gem('iris', '#F2901C', glow=0.6)
    brow = worked('#241C1C', '#4A3E3C', '#7A6A62', '#C8B8A8', rough=0.6, wear=0.4, dirt=0.4)
    br, shine = brass(), brass(0.14, 0.3)
    stone_ = worked('#0A4F52', '#2C9C94', '#6CD0C4', '#D8FFF4', rough=0.5, coat=0.2, wear=0.5, dirt=0.5)
    C = (-2, 6, 46)
    with f.part('chips', (30, -30, 60)):
        lt = glow('#FFB02E', 1.1)
        for i in range(7):
            a = -0.5 + i * 0.42
            r0, r1 = 3.4, 8 + (i % 3) * 3
            tube([(30 + r0 * math.cos(a), -30, 60 + r0 * math.sin(a)), (30 + r1 * math.cos(a), -30, 60 + r1 * math.sin(a))], 1.0, lt, radii=[1.3, 0.4])
    with f.part('bodyBack', (0, 10, 20)):
        # the ring of spikes against the sky
        for i in range(11):
            a = -118 + i * 23.6
            k = math.radians(a)
            s = 0.92 + 0.24 * (i % 2) + (0.1 if 3 <= i <= 6 else 0)
            arrow((C[0] + 23 * math.sin(k), 12 + (i % 2) * 5, C[2] + 23 * math.cos(k)), (6, a, 0), s, mats)
    for n, x, y in (('legBL', -20, 10), ('legBR', 12, 14)):
        with f.part(n, (x, y, 16)):
            limb(coat, [(x, y, 18), (x * 1.04, y - 2, 7)], 6.4)
            ball(1, paw, at=(x * 1.05, y - 5, 5), scale=(8, 10, 5))
    with f.part('body', (0, 4, 20)):
        ball(1, coat, at=C, scale=(31, 27, 30))
        for ring, (n, tilt, r, s0) in enumerate(((9, 22, 23, 0.86), (7, 46, 17, 0.8))):
            for i in range(n):
                a = -104 + 208 * i / (n - 1)
                k, t = math.radians(a), math.radians(tilt)
                d = (math.sin(k) * math.cos(t), -math.sin(t), math.cos(k) * math.cos(t))
                arrow((C[0] + 25 * d[0], C[1] + 22 * d[1] - 2, C[2] + 24 * d[2]), (tilt * math.cos(k) * 0.95, a, -tilt * math.sin(k) * 0.5), s0 * (1 + 0.1 * ((i + ring) % 2)), mats)
        ball(1, tan, at=(2, -10, 30), scale=(21, 15, 16))
    for n, x, y in (('legFL', -11, -13), ('legFR', 15, -12)):
        with f.part(n, (x, y, 16)):
            limb(tan, [(x, y, 17), (x * 1.06, y - 2, 7)], 5.6)
            ball(1, paw, at=(x * 1.08, y - 6, 4.8), scale=(7.8, 9.4, 4.8))
            for i in (-1, 0, 1):
                ball(1.9, paw, at=(x * 1.08 + i * 4, y - 14, 4), detail=3)
    with f.part('head', (2, -10, 30)):
        ball(1, tan, at=(3, -14, 43), scale=(23, 16, 19))
        for s in (-1, 1):
            ball(1, tan, at=(3 + s * 11, -20, 35), scale=(10.5, 9, 8.4))
            # small round ears that he believes nobody has seen
            ball(1, coat, at=(3 + s * 20, -13, 57), scale=(6.6, 4, 6.6))
            ball(1, fc.blush, at=(3 + s * 20, -16, 57), scale=(3.9, 2, 3.9))
        # hair of small spikes over the brow
        for i, a in enumerate((-46, -24, -2, 20, 42)):
            k = math.radians(a)
            arrow((3 + 21 * math.sin(k), -16, 46 + 16 * math.cos(k)), (30, a, 0), 0.6 + 0.12 * (i == 2), mats)
        for x in (-8, 14.4):
            fc.eye(x, -28, 44.6, 7.8, 8.6, iris, 0.14)
        # a snout that turns up
        K.loft([(3.4, -22, 35), (3.2, -31, 35.4), (2.6, -36.5, 37.6)], [9, 6.8, 4.2], [7.6, 5.6, 3.6], tan, n=16, sides=22, normal=(0, 0, 1))
        ball(1, nose, at=(2.4, -37.8, 38.4), scale=(4.6, 3.6, 3.8))
        ball(1.1, fc.spark, at=(1.2, -41, 40.2), detail=3)
        for x in (-13, 21):
            ball(1, fc.blush, at=(x, -26.6 if x < 0 else -25.6, 33.6), scale=(3.4, 1.6, 2.2))
        tube([(-3.0, -32.4, 26.0), (2.4, -33.6, 28.4), (7.8, -32.4, 26.0)], 1.15, fc.ink, radii=[0.6, 1.1, 0.6])
        ball(1, soft_white(), at=(6.0, -33.8, 27.8), scale=(1.2, 1, 1.9), detail=3)
    with f.part('brows', (3, -36, 53)):
        for s, x in ((-1, -7.4), (1, 14.0)):
            turned(lambda: ball(1, brow, scale=(8.8, 3.6, 3.4)), at=(x, -34.6, 51.6), rot=(0, s * -17, 0))
    with f.part('lids', (4, -33, 52)):
        for x in (-8, 14.4):
            fc.lid(x, -28, 44.6, 7.6, 8.4, tan)
    with f.part('grin', (2.6, -33, 28)):
        ball(1, tan, at=(2.6, -30.4, 27.2), scale=(9, 4.6, 4.4))
        fc.smile(2.6, -35.6, 27.4, 5.4, 1.15)
    with f.part('stone', (18, -34, 12)):
        # his whetstone, in a brass shoe
        turned(lambda: (box(8, 6, 16, stone_, bevel=1.4), box(9.4, 7.4, 4.6, br, at=(0, 0, -7.4), bevel=1.2), rivet(shine, (0, -4, -7.4), 1.3)), at=(27, -26, 9), rot=(0, 12, 0))
    with f.part('ball', (0, 0, 34)):
        ball(27, coat, at=(0, 0, 34))
        for i in range(12):
            a = i * 30 + 8
            k = math.radians(a)
            arrow((22 * math.sin(k), 4, 34 + 22 * math.cos(k)), (0, a, 0), 0.72 + 0.14 * (i % 2), mats)
        for tilt, n in ((32, 11), (60, 7), (88, 2)):
            for i in range(n):
                a = i * 360 / n + tilt
                k, t = math.radians(a), math.radians(tilt)
                d = (math.sin(k) * math.cos(t), -math.sin(t), math.cos(k) * math.cos(t))
                arrow((24 * d[0], 23 * d[1], 34 + 24 * d[2]), (tilt, a, 0), 0.78, mats)
    with f.part('outfit', (3, -24, 26)):
        # a knitted scarf from someone who is not afraid of him
        wool = worked('#8A1A14', '#E8503A', '#FF8A6C', '#FFD0BC', rough=0.85, coat=0, relief='pebble', strength=0.4, wear=0.2, dirt=0.5)
        wool2 = worked('#C89040', '#FFE9BC', '#FFFFFF', '#FFFFFF', rough=0.85, coat=0, relief='pebble', strength=0.4, wear=0.2, dirt=0.5)
        for i in range(9):
            a, b = math.radians(-82 + i * 18.4), math.radians(-82 + (i + 1.15) * 18.4)
            tube([(3 + 23 * math.sin(q), -12 - 19 * math.cos(q), 23 - 3 * math.cos(q)) for q in (a, (a + b) / 2, b)], 4.6, wool if i % 2 else wool2)
        for i in range(4):
            box(9.6, 3.4, 5.4, wool2 if i % 2 else wool, at=(-9 - i * 0.7, -33 - i * 0.4, 18.6 - i * 4.6), rot=(-4, 8, 0), bevel=1.3)
    f.point('tip', (34, -8, 34))
    return f


def soft_white():
    return rig.material('tooth', '#FFFDF2', rough=0.2, coat=0.8)


def aura(who, fig, plain=B.aura):
    """Mossy looks so far to the right that his light would be cut by the camera: he steps back for it."""
    back = 14 if who == 'mossy' else 0
    fig.root.location.x -= back * U
    plain(who, fig)
    if back:
        import json
        x, *rest = json.load(open(B.BOXES))[f'{who}_aura']['box']
        B.note(f'{who}_aura', [round(x + back, 2), *rest], (0, 0))


B.aura = aura
CAST = {'mossy': mossy, 'button': button, 'flint': flint}


# ---------------------------------------------------------------- the pictures of the hatching scenes
def hatch_mossy(which):
    greens = [green(i) for i in range(3)]
    if which == 'egg':
        K.rock(ER + 1, ER - 3, EH / 2, geode_stone(), at=(0, 0, EH / 2), amp=0.055, freq=1.9, seed=3)
        band = worked('#7A5A3C', '#D9BC8C', '#F2DDB4', '#FFF8E2', rough=0.42, coat=0.3, relief='pebble', strength=0.2, wear=1.0, dirt=0.9)
        gems = druse()
        line = coil(-2, 42, 24, 2.35, 4.1, band, y0=0, base=(0, EH / 2, ER + 2, ER - 2, EH / 2))
        for i, k in enumerate((30, 38, 45, 51, 57, 62, 66)):
            x, y, z = line[k]
            L.jewel(1.8 + i * 0.24, 2.3 + i * 0.28, gems[i % 3], at=(x, y - 3.2 - i * 0.12, z), rot=(0, i * 40, 0), sides=6)
        tuft([on_egg(ER, EH, a, k, 0.5) for a, k in ((-20, 0.9), (0, 0.88), (18, 0.91), (-46, 0.84), (40, 0.86), (8, 0.97), (-10, 0.98), (-64, 0.76), (30, 0.8), (60, 0.8))], greens, (3.6, 5.4), seed=9)
        tuft([on_egg(ER, EH, a, k, 0.5) for a, k in ((58, 0.3), (50, 0.25), (64, 0.36), (-60, 0.2), (-50, 0.16))], greens, (2.8, 4.2), seed=4)
        return
    # a nest somebody has lined with moss: the back half behind the egg, the front half before it
    rnd = random.Random(11 if which == 'nestB' else 12)
    straw = [worked(d, c, l, '#FFF6CC', rough=0.6, coat=0.1, wear=0.5, dirt=0.7) for d, c, l in
             (('#8A5210', '#D9A03C', '#F7CF74'), ('#6E3E12', '#B4783A', '#DCA864'), ('#A8741C', '#F2C458', '#FFE59A'))]
    lo, hi = (8, 172) if which == 'nestB' else (188, 352)
    for i in range(64):
        a = math.radians(rnd.uniform(lo, hi))
        w, r, z = rnd.uniform(0.35, 0.7), 41 + rnd.uniform(-5, 5), 5 + rnd.uniform(-3.5, 7)
        pts = [((r + rnd.uniform(-2, 2)) * math.cos(a + q), (r - 14) * math.sin(a + q), z + rnd.uniform(-1.6, 1.6)) for q in (-w, 0, w)]
        tube(pts, rnd.uniform(1.0, 1.7), straw[i % 3], radii=[0.5, 1, 0.5])
    tuft([(38 * math.cos(math.radians(a)), 25 * math.sin(math.radians(a)), 12 + rnd.uniform(-1, 2)) for a in range(lo + 10, hi - 5, 22)], greens, (3, 4.4), seed=2)


def hatch_button(which):
    red, dark = hide('#C22A2E', '#5E0C14', '#F0665A'), hide('#7E1820', '#3A0810', '#C24444')
    white = worked('#C8A878', '#FFF4DC', '#FFFFFF', '#FFFFFF', rough=0.6, coat=0.1, wear=0.1, dirt=0.3)
    br, shine = brass(), brass(0.14, 0.3)
    check = K.gingham('#FFF4DC', '#F2A48C', '#D9604C', pitch=8.0)
    if which in ('left', 'right'):
        s = -1 if which == 'left' else 1
        K.surface(30, 44, lambda u, v: (on_egg(ER, EH, s * 104 * u, 0.004 + 0.992 * v), None), red, wrap=False, caps=False)
        # a hem with stitches along the front, panels, and a pocket
        edge = [on_egg(ER, EH, s * 1.5, 0.05 + 0.9 * i / 14, 0.5) for i in range(15)]
        tube(edge, 1.8, dark)
        for k in range(17):
            p, q = on_egg(ER, EH, s * 9, 0.09 + k * 0.049, 0.4), on_egg(ER, EH, s * 9, 0.115 + k * 0.049, 0.4)
            tube([p, q], 0.85, white)
        for k in range(13):
            tube([on_egg(ER, EH, s * 52, 0.12 + k * 0.06, 0.2), on_egg(ER, EH, s * 52, 0.15 + k * 0.06, 0.2)], 0.75, white)
        for a in range(4, 100, 9):
            tube([on_egg(ER, EH, s * a, 0.60, 0.4), on_egg(ER, EH, s * (a + 5), 0.60, 0.4)], 0.8, white)
        if s < 0:
            for k in (0.30, 0.45, 0.72):
                turned(lambda: (cyl(4.4, 2.4, shine, rot=(90, 0, 0), bevel=0.8), torus(3.1, 0.7, br, at=(0, -1.2, 0), rot=(90, 0, 0)),
                                [ball(0.8, dark, at=(a, -1.5, b), detail=2) for a in (-1.1, 1.1) for b in (-1.1, 1.1)]),
                       at=on_egg(ER, EH, -19, k, 1.4), rot=(0, 0, -19))
        else:
            teal = worked('#0A4F52', '#12857D', '#2CC4B0', '#8CF0E0', rough=0.8, coat=0, relief='pebble', strength=0.3, wear=0.3, dirt=0.5)
            x, y, z = on_egg(ER, EH, 34, 0.32, 1.8)
            turned(lambda: (extrude(soft([(-8, -8), (8, -8), (8, 8), (-8, 8)], 1), 1.8, teal, bevel=0.6),
                            [tube([(a, -1.2, b), (a * 1.32, -0.8, b * 1.32)], 0.8, white) for a in (-7, 0, 7) for b in (-7, 0, 7) if a or b]), at=(x, y, z), rot=(-8, 0, 34))
        return
    if which == 'flap':
        # one front of the coat seen from inside; its fold stands at x = 0
        half = [(r, z) for r, z in B.egg_profile(ER, EH, 26)]
        extrude([(0, z) for _, z in reversed(half)] + half, 2.4, check, bevel=0.7)
        tube([(r, -1.2, z) for r, z in half[1:-1]], 2.0, dark)
        tube([(0.6, -1.2, 3), (0.6, -1.2, EH - 3)], 1.4, dark)
        for i in range(2, 24, 2):
            (a, p), (b, q) = half[i], half[i + 1]
            tube([(a - 4, -1.6, p), (b - 4, -1.6, q)], 0.8, white)
        return
    # the back of the coat, from inside: a hollow with its lining and a loop to hang it by
    lathe(B.egg_profile(ER + 1, EH + 1, 30), dark)
    prof = B.egg_profile(ER - 2.6, EH - 5, 40)

    def inside(u, v):
        q = v * 40
        i = min(39, int(q))
        w = prof[i][0] + (prof[i + 1][0] - prof[i][0]) * (q - i)
        z = prof[i][1] + (prof[i + 1][1] - prof[i][1]) * (q - i)
        x = 2 * u - 1
        # hollow: the middle lies deeper than the rim, so the light pools in it
        return (w * x, -ER - 8 + 9 * (1 - x * x) * math.sin(math.pi * v) ** 0.6, z + 2.5 - 4.4), None
    K.surface(40, 41, inside, check, wrap=False, caps=False)
    rim = [(w * 0.93 * s, -ER - 8.6, z - 1.9 + (EH / 2 - z) * 0.05) for s in (1, -1) for w, z in (prof[2:-2] if s > 0 else prof[-3:1:-1])]
    for i in range(0, len(rim) - 1, 2):
        tube([rim[i], rim[i + 1]], 0.8, white)
    tube([(-5, 0, EH - 1), (0, 0, EH + 7), (5, 0, EH - 1)], 1.6, br)
    extrude(soft([(-8, 4), (8, 4), (8, -4), (-8, -4)], 1), 1.4, white, at=(0, -ER - 3, EH * 0.80), rot=(-4, 0, 0), bevel=0.4)
    turned(lambda: (cyl(2.2, 1.4, br, rot=(90, 0, 0), bevel=0.4)), at=(0, -ER - 5, EH * 0.80))


def chipped(rx, ry, rz, at, tones, honey, n, seed, top=None):
    """An egg of struck flint: flat faces, no two neighbours of one value, a few of them clear honey."""
    import bmesh
    rnd = random.Random(seed)
    bm = bmesh.new()
    for i in range(n):
        k = 1 - 2 * (i + 0.5) / n
        a = i * 2.39996 + rnd.uniform(-0.4, 0.4)
        w = math.sqrt(1 - k * k) * (1 - 0.15 * k)
        d = rnd.uniform(0.95, 1.03)
        z = rz * k * d
        if top is None or at[2] + z <= top + 2:
            bm.verts.new((rx * w * math.cos(a) * d * U, ry * w * math.sin(a) * d * U, z * U))
    out = bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=[v for v in out['geom_interior'] if isinstance(v, bmesh.types.BMVert)], context='VERTS')
    ob = L.mesh_obj('chipped', bm, tones[0], False)
    mats = [*tones, *honey]
    for m in mats[1:]:
        ob.data.materials.append(m)
    for i, poly in enumerate(ob.data.polygons):
        poly.material_index = len(tones) + i % len(honey) if honey and rnd.random() < 0.13 else rnd.randrange(len(tones))
    return L.place(ob, at)


def hatch_flint(which):
    mats = knapped()
    chalk = K.noisy(K.mat('#D8C8A8', rough=0.75), [(0.34, '#8A7A68'), (0.47, '#D2C0A0'), (0.62, '#F4E8CE')], scale=1.5, detail=5, distort=0.7, bump=0.3)
    if which == 'spike':
        arrow((0, 0, 0), (0, 0, 0), 1.0, mats, 5)
        return
    if which == 'egg':
        # a nodule struck all over, clear honey in its deepest cuts, the chalk it lay in still on its head and foot
        tones, honey = mats
        chipped(ER, ER - 3, EH / 2, (0, 0, EH / 2), tones, honey, 92, 8)
        jag = lambda v, q: 0.6 * math.sin(v * math.tau * 5 + q) + 0.4 * math.sin(v * math.tau * 11 + 2 * q)  # noqa: E731
        for k0, k1, wild, q in ((0.80, 0.998, 0.035, 1.0), (0.17, 0.002, 0.03, 2.6)):
            def crust(u, v, k0=k0, k1=k1, wild=wild, q=q):
                edge = k0 + wild * jag(v, q)
                k = edge + (k1 - edge) * max(0.0, (u - 0.08) / 0.92)
                return on_egg(ER, EH, v * 360, k, (-1.5 if u == 0 else 1.9 + 0.5 * jag(v * 2 + u, q) * (1 - u))), None
            K.surface(22, 90, crust, chalk)
        return
    # half a husk, like a chestnut's: spikes outside, cream velvet within
    velvet = worked('#C89050', '#FFE8BC', '#FFF6DE', '#FFFFFF', rough=0.85, coat=0, relief='fine', strength=0.3, wear=0.1, dirt=0.6)
    chipped(34, 33, 33, (0, 0, 33), mats[0], (), 74, 5, top=33)
    torus(32, 2.6, chalk, at=(0, 0, 34))
    lathe([(30 * math.cos(math.radians(a)), 34 + 26 * math.sin(math.radians(a))) for a in range(-88, 1, 6)], velvet)
    ball(1, velvet, at=(0, 6, 33.6), scale=(30, 24, 3))
    for i in range(9):
        a = -168 + i * 42 * 0.97
        k = math.radians(max(-176, min(176, a)))
        arrow((29 * math.sin(k * 0.62), -10, 32 - 28 * math.cos(k * 0.62)), (0, 180 - math.degrees(k * 0.62), 0), 0.62 + 0.1 * (i % 2), mats)


HATCH = {'mossy': (hatch_mossy, ('egg', 'nestB', 'nestF')), 'button': (hatch_button, ('left', 'right', 'flap', 'lining')),
         'flint': (hatch_flint, ('egg', 'spike', 'husk'))}


def lights(name, make, mid, px=3, line=1.2):
    """A small extra of a trick; `mid` is where its middle lies at rest, behind the figure."""
    start(0)
    objs = L.collect(make)
    g = [o for o in objs]
    img, left, top = B.shoot([o for q in g for o in ([q] + list(q.children_recursive))], px, 16)
    cut, _ = B.trim(B.keyline(img, line), left, top, px)
    w, h = cut.width / px, cut.height / px
    B.painted(name, cut, [round(mid[0] - w / 2, 2), round(mid[1] - h / 2, 2), round(w, 2), round(h, 2)], mid)


def effects():
    def star(r, m, at, spin=0.0):
        turned(lambda: extrude([(k * math.cos(math.pi * i / 4), k * math.sin(math.pi * i / 4)) for i in range(8) for k in (r if i % 2 == 0 else r * 0.24,)], 2, m, bevel=0.4),
               at=at, rot=(0, spin, 0))

    def sparkle():
        lilac, white, gold = glow('#C27CFF', 0.95), glow('#FFF0D8', 1.1), glow('#FFC23E', 0.95)
        for x, z, r, m in ((-20, -4, 5, lilac), (-10, 8, 7.4, white), (3, 2, 4.4, gold), (12, 11, 6, lilac), (21, 0, 5.4, white), (2, -9, 3.6, lilac)):
            star(r, m, (x, 0, z), x)
    lights('mossy_sparkle', sparkle, (-9, -46))

    def loop():
        cord = worked('#8A1420', '#E5324A', '#FF7A80', '#FFC8C0', rough=0.6, coat=0.1, wear=0.3, dirt=0.4)
        tube([(-14, 0, -6), (-9, 0, 5), (1, 0, 8), (8, 0, 1), (3, 0, -7), (-4, 0, -3), (0, 0, 6), (10, 0, 9), (16, 0, 5)], 1.25, cord, radii=[0.8] + [1] * 7 + [0.7])
    lights('button_loop', loop, (0, -30))

    def spark():
        hot, amber = glow('#FFF2C4', 1.2), glow('#FF7A10', 0.9)
        star(13, amber, (0, 1, 0), 10)
        star(8.4, hot, (0, -1, 0), 32)
        for i in range(7):
            a = math.tau * i / 7 + 0.3
            tube([(14 * math.cos(a), 0, 14 * math.sin(a)), ((18 + 4 * (i % 2)) * math.cos(a), 0, (18 + 4 * (i % 2)) * math.sin(a))], 1.2, (amber, hot)[i % 2], radii=[1.2, 0.4])
    lights('flint_spark', spark, (0, -42))


if __name__ == '__main__':
    from buddies_run import run
    run('buddies3', '_boxesB1', CAST, HATCH, effects)
