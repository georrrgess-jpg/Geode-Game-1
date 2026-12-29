"""Buddy skins of version 9, row b: dragonsmith, moonballerina, phantomquill, mushroomking, admiral.

    python art/buddyskin_b.py quick <id>          the whole figure in one picture, for judging shapes
    python art/buddyskin_b.py parts <id> [part ...|rest] | still <id> | extra <id> [name ...] | boxes

Same rig, same feet, same hundred units as the buddies (art/buddies2.py). `extra` renders what a skin needs beyond
its body: the pictures of its unlock scene, its strike and its trick. They all lie in src/assets/buddy/<id>_*.
"""
import json
import math
import os
import random
import sys

import buddies2 as B
import hammers_lib as L
import rig
import skins_lib as K
from buddies2 import Face, brass, enamel, hide, leaf, limb, mitt, soft, start, steel
from buddies3 import arrow, coil, fur, geode_stone, green, soft_white, tuft, turned
from hammers_lib import (U, ball, box, carve, crystal, cyl, extrude, glow, lathe, rivet, set_gem, smooth_lathe,  # noqa: F401
                         torus, tube, worked)
from PIL import Image, ImageChops, ImageFilter

B.EXTRA |= {'lidL', 'lidR'}


# ---------------------------------------------------------------- shared
def on(c, r, phi, th, lift=0.0):
    """A point of an ellipsoid: phi from the front to the right, th up, in degrees."""
    p, t = math.radians(phi), math.radians(th)
    n = (math.sin(p) * math.cos(t), -math.cos(p) * math.cos(t), math.sin(t))
    return tuple(c[i] + n[i] * (r[i] + lift) for i in range(3))


SCALE = [(-1, 0.55), (-0.9, 0.95), (0.9, 0.95), (1, 0.55), (0.8, -0.35), (0, -1.15), (-0.8, -0.35)]


def scale_tile(size, mat, thick=0.34):
    """One scale: a shield with a raised spine."""
    ob = leaf([(x * size, z * size) for x, z in soft(SCALE, 1)], [(0, 0.5 * size), (0, -0.5 * size)], mat, thick * size)
    for p in ob.data.polygons:
        p.use_smooth = False
    return ob


def scaled(c, r, rows, phis, size, mats, lift=0.5, raise_=14, seed=1):
    """Rows of overlapping scales on an ellipsoid. rows = elevations from the bottom up, phis = (from, to)."""
    rnd = random.Random(seed)
    for j, th in enumerate(rows):
        round_ = max(0.25, math.cos(math.radians(th))) * (r[0] + r[1]) / 2
        n = max(1, round(math.radians(phis[1] - phis[0]) * round_ / (size * 1.62)))
        for i in range(n + (j % 2)):
            phi = phis[0] + (phis[1] - phis[0]) * (i + (0 if j % 2 else 0.5)) / n
            ob = scale_tile(size * rnd.uniform(0.95, 1.05), mats[rnd.randrange(len(mats))])
            L.place(ob, on(c, r, phi, th, lift), (-th - raise_, 0, phi))


def lava(strength=1.5):
    return L.ember_glow('#FFF3B0', '#FF5A0A', strength)


# ---------------------------------------------------------------- the dragon smith: flint in a horned mask, an apron of scales, a hammer that never cools
def obsidian():
    return [worked(d, c, l, '#D8C4E8', rough=0.13, coat=1.0, wear=0.8, dirt=0.3, soot='#08060C') for d, c, l in
            (('#17121F', '#33293F', '#5C4C6C'), ('#100C18', '#241C30', '#463A58'), ('#1E1828', '#403450', '#705E84'), ('#0C0912', '#1C1626', '#382E46'))]


def crimson():
    return [worked(d, c, l, '#FFC27A', metal=0.35, rough=0.2, coat=0.9, wear=0.9, dirt=0.75, soot='#1E0406') for d, c, l in
            (('#5E0810', '#B81824', '#EA3C38'), ('#4C060E', '#9C121E', '#D42C30'), ('#6E0C10', '#CC2A22', '#F65A40'))]


def dragonsmith():
    f = start(20)
    fc = Face()
    ob, cr = obsidian(), crimson()
    hot = [K.fresnel(d, e, emit=e_, rough=0.08, metal_=0.1, blend=0.45, mid=m) for d, m, e, e_ in
           (('#E03408', '#FF7414', '#FFD468', 0.9), ('#C42408', '#FA5A0C', '#FFB84A', 0.8), ('#FF5A10', '#FF9A28', '#FFF0A8', 1.0))]
    blades = (ob, hot)
    teal = [worked(d, c, l, '#FFD98A', metal=0.5, rough=0.2, coat=0.9, wear=1.0, dirt=0.75, soot='#021014') for d, c, l in
            (('#06262E', '#0F5A62', '#2C9C98'), ('#041E26', '#0A444E', '#1E7C80'), ('#082E34', '#14706E', '#46BCAE'))]
    fire = K.vcol(rough=0.2, coat=0.8, emit=1.05)
    coat = worked('#1E1820', '#40343E', '#665662', '#A893A0', rough=0.7, coat=0.05, relief='fine', strength=0.3, wear=0.5, dirt=0.6)
    tan = worked('#A8703C', '#F6CE98', '#FFE4BE', '#FFF8E8', rough=0.7, coat=0.05, relief='fine', strength=0.2, wear=0.2, dirt=0.5)
    paw = worked('#4A3428', '#8A6248', '#B88A68', '#E8C8A4', rough=0.6, coat=0.15, wear=0.4, dirt=0.6)
    leath = hide('#5A2A1A', '#2A100A', '#8E4C30')
    iron = worked('#14141C', '#3C3E4C', '#6E7286', '#D4DCEC', metal=0.9, rough=0.3, coat=0.3, relief='hammered', strength=0.16, wear=1.0, dirt=0.7)
    br, shine = brass(), brass(0.12, 0.35)
    bone = worked('#9A6A34', '#F2D8A4', '#FFF0D0', '#FFFFFF', rough=0.3, coat=0.6, relief='fine', strength=0.1, wear=0.5, dirt=0.7)
    nose = rig.material('nose', '#2A1614', rough=0.12, coat=1.0)
    iris = rig.gem('iris', '#F2901C', glow=0.7)
    drake = L.ember_glow('#FFF6B0', '#FF7A10', 1.7)
    brow = worked('#241C1C', '#4A3E3C', '#7A6A62', '#C8B8A8', rough=0.6, wear=0.4, dirt=0.4)
    tooth = soft_white()
    H = (2, -6, 53)          # the middle of the head

    with f.part('tail', (-14, 12, 14)):
        path = [(-6, 12, 14), (-24, 14, 7), (-42, 12, 8), (-54, 9, 20), (-52, 7, 34)]
        K.loft(path, [8.5, 7.4, 5.8, 4.2, 2.6], [8, 7, 5.4, 4, 2.6], cr[1], n=44, sides=18)
        for i, p in enumerate(K.spline(path, 15)[2:14]):
            q = K.spline(path, 15)
            d = q[min(14, i + 3)] - q[i + 1]
            a = math.degrees(math.atan2(d.x, d.z))
            s = 5.4 - i * 0.24
            turned(lambda s=s: leaf([(-0.6 * s, -1), (0.6 * s, -1), (0, 1.5 * s)], [(0, 0), (0, 0.9 * s)], ob[i % 4] if i % 2 else hot[1], 1.4),
                   at=(p.x - math.cos(math.radians(a)) * -0.0, p.y - 2, p.z + (6.2 - i * 0.3)), rot=(0, a * 0.35 + 12, 0))
        turned(lambda: leaf([(0, 17), (5, 9), (11, 5), (6, 1), (2, -3), (-2, -3), (-6, 1), (-11, 5), (-5, 9)], [(0, 11), (0, 5), (0, 0)], hot, 3.2), at=(-51.6, 7, 36), rot=(0, -10, 0))
        torus(3.4, 1.4, shine, at=(-52.4, 7.2, 33), rot=(0, -8, 0))
    with f.part('bodyBack', (0, 10, 34)):
        # the fan of blades: black glass, and the forge still in their points
        for i in range(13):
            a = -112 + i * 18.7
            k = math.radians(a)
            s = 0.98 + 0.26 * (i % 2) + 0.16 * math.cos(k * 0.8)
            arrow((2 + 17 * math.sin(k), 14 + (i % 2) * 4, 42 + 21 * math.cos(k)), (6, a, 0), s, blades)
    # the forge fire he carries between the horns: three tongues, each moves by itself
    def lick(path, w):
        K.loft(path, [w * k for k in (0.5, 0.95, 1.0, 0.72, 0.4, 0.06)], [w * k * 0.6 for k in (0.5, 0.95, 1.0, 0.72, 0.4, 0.06)], fire, n=40, sides=22, power=1.25,
               colors=['#FFF6B8', '#FFE070', '#FFB028', '#FF7410', '#EE3A0A', '#B81408'])
    for n, path, w in (('fireB', [(-6, 4, 76), (-11, 5, 90), (-7, 6, 100), (-12, 6, 112)], 6.4), ('fireC', [(11, 4, 76), (17, 5, 88), (12, 6, 97), (17, 6, 106)], 6.0),
                       ('fireA', [(3, 2, 78), (-1, 3, 91), (6, 4, 103), (1, 4, 114), (4, 4, 125)], 8.4)):
        with f.part(n, path[0]):
            lick(path, w)
            if n == 'fireA':
                L.place(L.group(L.collect(lambda: lick([(p[0] * 0.55 + 1, p[1] - 4.5, 78 + (p[2] - 78) * 0.55) for p in path], 4.6))))
    for s, n in ((-1, 'legL'), (1, 'legR')):
        with f.part(n, (s * 9, 0, 16)):
            limb(coat, [(s * 9, 0, 17), (s * 10, -1, 8)], 6.2)
            ball(1, iron, at=(s * 11, -5, 4.8), scale=(8.6, 12.5, 5.6))
            for i in (-1, 0, 1):
                turned(lambda: crystal(6.2, 2.2, shine, sides=5, tip=0.7), at=(s * 11 + i * 4.8, -14.5, 3.4), rot=(100, 0, i * 12))
            torus(6.6, 1.8, br, at=(s * 10, -1.2, 10.4))
            extrude([(-9, 0), (9, 0), (9, 1.8), (-9, 1.8)], 20, leath, at=(s * 11, -5, 0), bevel=0.8)
    with f.part('body', (0, 0, 16), under=('head', 'mask')):
        smooth_lathe([(4, 11), (15, 12), (18.4, 18), (18, 27), (14.6, 36), (8, 42)], coat)
        # the apron: rows of dragon's scales on leather, hemmed with brass
        C, R = (0, 0, 24), (18.6, 19.4, 19)
        scaled(C, R, (-46, -31, -16, -1, 14, 29, 44), (-62, 62), 4.5, teal, lift=0.4)
        for s in (-1, 1):
            tube([on(C, R, s * 68, th, 1.2) for th in (-50, -25, 0, 25, 48)], 1.7, br)
        tube([on(C, R, p, -56, 2.4) for p in (-66, -33, 0, 33, 66)], 1.9, br)
        tube([on(C, R, p, 52, 1.6) for p in (-68, -34, 0, 34, 68)], 1.6, br)
        # belt with the buckle: an ember behind a dragon's eye
        for p in range(-90, 90, 12):
            tube([on(C, R, p, -5, 2.6), on(C, R, p + 6, -5.4, 2.8), on(C, R, p + 12.6, -5, 2.6)], 2.6, leath)
        set_gem(4.6, 4.6, rig.gem('ember', '#FF6A14', glow=1.2), shine, at=on(C, R, -4, -5, 4.6), rot=(6, 0, -4), claws=4)
        # a pair of tongs and a horn of quench on the belt
        turned(lambda: (tube([(-2, 0, 0), (-1.4, 0, -10), (1.6, 0, -15)], 0.95, iron), tube([(2, 0, 0), (1.4, 0, -10), (-1.6, 0, -15)], 0.95, iron), rivet(shine, (0, -1, -3), 1.2)),
               at=on(C, R, -46, -2, 5), rot=(0, 8, -40))
    with f.part('head', (2, -2, 38), under=('mask',)):
        ball(1, tan, at=H, scale=(22.6, 18.5, 18))
        for s in (-1, 1):
            ball(1, tan, at=(H[0] + s * 11, -19, 44), scale=(10.4, 8.6, 8.2))
            ball(1, fc.blush, at=(H[0] + s * 17.6, -22.4, 43.4), scale=(3.6, 1.7, 2.3), rot=(0, 0, s * 30))
        for x in (-8.8, 12.8):
            fc.eye(x, -21.4, 53, 7.9, 8.8, iris, 0.14)
        K.loft([(2.6, -19, 44), (2.4, -27, 44.4), (2.0, -32, 46)], [8.4, 6.2, 4.0], [7, 5.2, 3.4], tan, n=16, sides=22, normal=(0, 0, 1))
        ball(1, nose, at=(1.9, -33.2, 46.8), scale=(4.3, 3.4, 3.5))
        ball(1.0, fc.spark, at=(0.7, -36.2, 48.4), detail=3)
        tube([(-3.4, -28.4, 36.4), (2.0, -29.6, 38.0), (7.4, -28.4, 36.4)], 1.1, fc.ink, radii=[0.6, 1.1, 0.6])
        ball(1, tooth, at=(5.4, -29.6, 37.2), scale=(1.2, 1, 2.0), detail=3)
    with f.part('grin', (2, -30, 38)):
        ball(1, tan, at=(2, -27, 37.6), scale=(8.6, 4.2, 4.2))
        fc.grin(2, -31.4, 37.6, 5.6, 5.0)
        ball(1, tooth, at=(5.2, -33.4, 38.6), scale=(1.2, 1, 1.9), detail=3)
    with f.part('lids', (2, -26, 58)):
        for x in (-8.8, 12.8):
            fc.lid(x, -21.4, 53, 7.6, 8.6, tan)
    with f.part('brows', (2, -28, 60)):
        for s, x in ((-1, -8.4), (1, 12.4)):
            turned(lambda: ball(1, brow, scale=(8.2, 3.2, 2.9)), at=(x, -29.0, 60.6), rot=(0, s * -16, 0))
    with f.part('mask', (2, 2, 62)):
        # the upper half of a dragon's head, worn as a smith wears his visor
        M = (2, -3, 56)
        MR = (25.4, 22, 26)

        def shell(u, v):
            a = math.tau * v
            lo = 14 + 9 * math.cos(a - 0) ** 2   # higher over the brow and the nape than at the temples
            th = lo + (90 - lo) * u
            return on(M, MR, math.degrees(a), th), None
        K.surface(18, 72, shell, cr[1])
        scaled(M, MR, (30, 41, 52, 63, 74), (-150, 150), 5.4, cr, lift=0.2, raise_=10, seed=4)
        # the rim in brass
        tube([on(M, MR, a, 14 + 9 * math.cos(math.radians(a)) ** 2, -0.6) for a in range(-170, 180, 14)], 1.6, br, closed=True)
        # his muzzle over the brow
        K.loft([(2, -16, 74), (2, -27, 75), (2, -37, 73), (2, -44, 70.6)], [14, 12.6, 10.6, 7.6], [9.4, 8, 6.4, 4.6], cr[2], n=26, sides=26, normal=(0, 0, 1),
               cross=lambda u, a: (1, 1 + 0.10 * math.cos(3 * a)))
        for i in range(4):   # plates down its bridge
            k = i / 3
            turned(lambda: leaf([(-5.4 + k * 1.6, 3.6), (5.4 - k * 1.6, 3.6), (3.4, -2.6), (0, -5), (-3.4, -2.6)], [(0, 1.6), (0, -2.4)], ob[i], 1.7),
                   at=(2, -24 - i * 5.6, 83.4 - i * 1.7), rot=(-66 + i * 3, 0, 0))
        for s in (-1, 1):
            # nostrils that still glow, eyes that never sleep, and a lip of brass over the teeth
            torus(2.7, 1.2, cr[0], at=(2 + s * 4.4, -46.4, 74), rot=(72, 0, s * 24))
            ball(1, lava(2.2), at=(2 + s * 4.4, -46.4, 74), scale=(2.0, 1.4, 1.8), detail=3)
            turned(lambda: (ball(1, fc.ink, scale=(5.6, 2.6, 3.8)), ball(1, drake, at=(0, -1.4, 0), scale=(4.4, 2.2, 2.9)),
                            ball(1, fc.ink, at=(-s * 0.4, -3.2, 0), scale=(0.95, 1.0, 2.7)),
                            tube([(-s * 6.6, -2.2, 0.6), (0, -4.2, 4.4), (s * 7.4, -1.2, 6.6)], 2.1, cr[0], radii=[0.7, 1.3, 0.6])),
                   at=(2 + s * 12.6, -25.4, 79.6), rot=(-10, s * -14, s * 30))
            lip = [(2 + s * 2, -47, 69.6), (2 + s * 8.4, -42, 69), (2 + s * 12.4, -32, 68.6), (2 + s * 16.6, -23, 68)]
            tube(lip, 1.5, br, radii=[0.9, 1, 1, 0.9])
            for i, p in enumerate(K.spline(lip, 6)[:5]):
                turned(lambda: crystal(5.6 - (i % 2) * 1.6, 1.7, tooth, sides=7, tip=0.92), at=(p.x, p.y, p.z), rot=(180, s * 6, 0))
            # horns, ringed with gold
            hp = [(2 + s * 14, 2, 77), (2 + s * 25, 5, 86), (2 + s * 35, 8, 98), (2 + s * 34, 8, 112), (2 + s * 27, 7, 120)]
            K.loft(hp, [6.6, 6.0, 4.6, 3.0, 0.5], [6.6, 6.0, 4.6, 3.0, 0.5], bone, n=52, sides=20, cross=lambda u, a: ((1 + 0.05 * math.sin(u * 70),) * 2))
            q = K.spline(hp, 41)
            for i in (3, 14):
                d = (q[i + 1] - q[i]).normalized()
                t = torus(6.9 - i * 0.09, 1.8, shine)
                t.location = q[i] * U
                t.rotation_mode = 'QUATERNION'
                t.rotation_quaternion = d.to_track_quat('Z', 'Y')
            # a webbed ear
            fin = lambda: (leaf([(0, -5), (s * 16, 1), (s * 11, 4.4), (s * 17, 10), (s * 9, 11), (s * 8, 17), (0, 9)], [(s * 1, 2), (s * 8, 5)], [cr[0], hot[1], cr[2]], 1.4),  # noqa: E731
                           [tube([(0, -1.4, 2), (e[0] * 0.55, -2.2, e[1] * 0.55 + 1), (e[0], -0.6, e[1])], 0.95, br, radii=[1.2, 1, 0.4]) for e in ((s * 16, 1), (s * 17, 10), (s * 8, 17))])
            turned(fin, at=(2 + s * 23, -8, 62), rot=(0, s * -34, s * 14))
        for i in range(5):  # a crest of embers down the middle
            a = math.radians(6 + i * 22)
            turned(lambda: leaf([(-3.4, -2), (3.4, -2), (1.8, 5), (0, 12 - abs(i - 1.6) * 1.6), (-1.8, 5)], [(0, 1), (0, 6)], hot, 2.0),
                   at=(2, -3 - 21 * math.cos(a + 0.35), 57 + 25.4 * math.sin(a + 0.35) + 1), rot=(38 - i * 24, 0, 0))
    with f.part('armL', (-15, -2, 36)):
        limb(coat, [(-14, -3, 36), (-24, -8, 29), (-24, -16, 22)], 5.0)
        smooth_lathe([(5.8, -4), (7.4, 0), (8.2, 6)], leath, at=(-24, -15, 23), rot=(38, 0, 0))
        torus(8.0, 1.5, br, at=(-24, -11.4, 27.6), rot=(38, 0, 0))
        mitt(leath, (-24, -19, 17.6), 6.8, 1)
        # a shoulder of dragon hide
        ball(1, cr[1], at=(-18.4, -5, 34), scale=(6.8, 6.8, 5.8))
        scaled((-18.4, -5, 34), (6.6, 6.6, 5.6), (-14, 18, 50), (-100, 60), 3.1, cr, seed=8)
        turned(lambda: crystal(10, 3, shine, sides=6, tip=0.7), at=(-22, -6, 37), rot=(0, -58, 0))
    with f.part('hammer', (33, -20, 34)):
        def hammer():
            shaft = worked('#2A1008', '#6E3418', '#A85C2E', '#E0A060', grain='z', rough=0.4, coat=0.4, wear=0.8, dirt=0.6)
            cyl(2.5, 58, shaft, at=(0, 0, 10), bevel=0.8)
            for z in (-19, -3, 6, 27):
                torus(2.9, 1.1, br, at=(0, 0, z))
            ball(4, shine, at=(0, 0, -21), detail=4)
            # its head: black iron, open cracks, the fire inside
            hz = 40
            box(26, 17, 17, iron, at=(3, 0, hz), bevel=2.2)
            for x in (-9.5, 15.5):
                box(4.6, 19.6, 19.6, br, at=(x, 0, hz), bevel=1.8)
            box(5, 15.6, 15.6, iron, at=(19.6, 0, hz), bevel=1.8)
            for pts in (((-6, 5), (-2, 1.6), (0, -4), (4, -6)), ((-2, 1.6), (4, 4), (6, 0.4), (11, 2)), ((4, 4), (5, 7.4)), ((6, .4), (9, -5))):
                tube([(x, -8.9, hz + z) for x, z in pts], 0.95, lava(2.0), smooth=False)
            for pts in (((-5, -6), (0, 0), (3, 5)), ((0, 0), (8, -2), (12, 5))):
                tube([(x, y, hz + 8.9) for x, y in pts], 0.95, lava(2.0), smooth=False)
            # and a dragon's horn for a peen
            K.loft([(-11, 0, hz), (-20, 0, hz + 1.5), (-28, 0, hz + 8)], [7, 5, 0.6], [7, 5, 0.6], bone, n=24, sides=18)
            torus(7.0, 1.6, shine, at=(-12.6, 0, hz), rot=(0, 90, 0))
            set_gem(4.4, 4.4, rig.gem('ember', '#FF6A14', glow=1.3), shine, at=(3, -9.4, hz), claws=4)
        turned(hammer, at=(33, -20, 34), rot=(0, 14, 0))
    with f.part('armR', (15, -2, 36)):
        limb(coat, [(14, -3, 36), (24, -9, 30), (31, -16, 32)], 5.0)
        ball(1, cr[1], at=(18.8, -5, 34), scale=(6.8, 6.8, 5.8))
        scaled((18.8, -5, 34), (6.6, 6.6, 5.6), (-14, 18, 50), (-60, 100), 3.1, cr, seed=9)
        turned(lambda: crystal(10, 3, shine, sides=6, tip=0.7), at=(22.4, -6, 37), rot=(0, 58, 0))
        turned(lambda: (smooth_lathe([(5.6, -4), (7.0, 0), (7.8, 5)], leath), torus(7.7, 1.5, br, at=(0, 0, 5))), at=(29.4, -14.6, 31.6), rot=(40, -52, 0))
    with f.part('hand', (33, -22, 34)):
        mitt(leath, (33, -23.4, 33.6), 6.8, -1)
    f.point('tip', (52, -20, 70))
    return f


def dragonsmith_extra(only):
    def fire(e=1.05):
        return K.vcol(rough=0.25, coat=0.6, emit=e)

    def lick(path, w, m, cols=('#FFF6B8', '#FFE070', '#FFB028', '#FF7410', '#EE3A0A', '#B81408'), t=0.6):
        ks = (0.6, 1.0, 0.9, 0.66, 0.36, 0.05)
        K.loft(path, [w * k for k in ks], [w * k * t for k in ks], m, n=36, sides=20, power=1.2, colors=list(cols))

    def wyrm():
        # the head of the fire that comes out of the forge, looking to the right
        m = fire()
        body = ['#FF9A1C', '#FFC43C', '#FFE68C', '#FFD050', '#FF8A18']
        K.loft([(-26, 0, 30), (-12, 0, 40), (6, 0, 42), (24, 0, 37), (40, 0, 34)], [13, 14, 12, 8.6, 5], [10, 12, 10, 7, 4.4], m, n=40, sides=26, normal=(0, -1, 0), colors=body)
        K.loft([(-4, 0, 30), (10, 0, 25), (24, 0, 22), (34, 0, 23)], [7, 5.6, 4.2, 1.6], [8, 6.4, 4.8, 2], m, n=24, sides=20, colors=['#FF7A12', '#FFA024', '#FFC84A', '#FFE48C'])
        hot = glow('#FFFFFF', 1.8)
        ink = rig.material('ink', '#5A0C04', rough=0.3, emit='#7A1004', emit_strength=0.5)
        ball(1, ink, at=(10, -10, 45), scale=(6.6, 3, 4.4), rot=(0, 14, 0))
        ball(1, hot, at=(11, -12.4, 45), scale=(4.8, 2.0, 2.7), rot=(0, 14, 0))
        ball(1, ink, at=(12.4, -14.2, 45), scale=(1.1, 0.8, 2.6))
        ball(1, ink, at=(37, -4.4, 37), scale=(2.2, 1.4, 1.6))
        tooth = glow('#FFF6D8', 1.0)
        for x, h in ((36, 6.4), (30, 4.4), (24, 5.4), (18, 3.8)):
            crystal(h, 1.8, tooth, at=(x, -4.6, 32.4 - (36 - x) * 0.03), rot=(180, 0, 0), sides=6, tip=0.9)
        for x, h in ((30, 4.6), (22, 3.6)):
            crystal(h, 1.6, tooth, at=(x, -3.6, 25), sides=6, tip=0.9)
        for path, w in (([(4, -4, 50), (-10, -5, 60), (-26, -5, 64), (-44, -4, 60)], 5.4), ([(-4, -8, 46), (-20, -8, 52), (-36, -8, 50), (-52, -7, 42)], 5.8),
                        ([(-8, -9, 38), (-26, -9, 40), (-42, -8, 34), (-54, -7, 26)], 5.4), ([(-8, -8, 30), (-22, -8, 28), (-34, -7, 20), (-42, -7, 12)], 4.6),
                        ([(12, -3, 50), (6, -4, 62), (-4, -4, 72), (-18, -4, 77)], 4.4)):
            lick(path, w, m)

    def wyrmseg():
        m = fire(0.95)
        K.surface(20, 28, lambda u, v: ((18 * math.cos(math.pi * (u - 0.5) * 0.98 + math.pi / 2) * -1, 11 * math.sin(math.pi * (0.01 + 0.98 * u)) * math.cos(math.tau * v), 12.4 * math.sin(math.pi * (0.01 + 0.98 * u)) * math.sin(math.tau * v)),
                                          K.lin('#FFB62E' if v < 0.5 else '#FF8E18')), m)
        for x in (-9, 0, 9):
            turned(lambda: K.loft([(0, 0, -6), (0.6, 0, 0), (0, 0, 7)], [0.6, 1.8, 0.6], [1, 1.2, 1], m, n=10, sides=10, colors=['#FFE88A', '#FFF8D0', '#FFE88A']), at=(x, -10.4, 0))
        lick([(5, -2, 8), (-3, -2, 16), (-12, -2, 21), (-24, -2, 22)], 5.6, m)
        lick([(3, -4, -8), (-5, -4, -13), (-14, -4, -15)], 3.4, m)

    def anvil():
        iron = worked('#14141C', '#3C3E4C', '#6E7286', '#D4DCEC', metal=0.9, rough=0.3, coat=0.3, relief='hammered', strength=0.16, wear=1.0, dirt=0.7)
        br = brass()
        wood = worked('#2A1008', '#6E3418', '#A85C2E', '#E0A060', grain='z', rough=0.5, coat=0.2, wear=0.8, dirt=0.7)
        cyl(27, 20, wood, at=(0, 0, 10), bevel=2)
        for z in (4, 16):
            torus(27, 1.8, br, at=(0, 0, z))
        box(44, 26, 7, iron, at=(0, 0, 23.5), bevel=2.4)
        box(24, 20, 14, iron, at=(0, 0, 32), bevel=3)
        box(58, 26, 12, iron, at=(3, 0, 44), bevel=2)
        K.loft([(-24, 0, 44), (-38, 0, 45), (-52, 0, 48.6)], [6, 4.6, 0.5], [12, 8, 0.6], iron, n=22, sides=22, normal=(0, -1, 0))
        torus(6.8, 1.5, br, at=(-26, 0, 44.4), rot=(0, 90, 0), scale=(0.9, 1.8, 1))
        set_gem(4.4, 4.4, rig.gem('ember', '#FF6A14', glow=1.2), brass(0.12, 0.35), at=(3, -13.4, 44), claws=4)
        for x in (-16, 24):
            rivet(br, (x, -13.2, 44), 1.7)
    def breath():
        # out of the mask's mouth, broad and curling at its end
        m = fire()
        for path, w in (([(23, 0, 65), (37, 0, 66), (52, 0, 74), (66, 0, 76), (78, 0, 88)], 7.5), ([(23, 1, 64), (38, 1, 60), (53, 1, 62), (69, 1, 54), (82, 1, 58)], 8.6),
                        ([(23, 2, 63), (35, 2, 56), (48, 2, 50), (59, 2, 48), (69, 2, 38)], 6.6), ([(24, -4, 64), (40, -5, 63), (56, -5, 66), (72, -4, 65)], 5.6)):
            K.loft(path, [w * k for k in (0.3, 0.8, 1.05, 0.7, 0.05)], [w * k * 0.7 for k in (0.3, 0.8, 1.05, 0.7, 0.05)], m, n=44, sides=20, power=1.2,
                   colors=['#FFFCE0', '#FFEE90', '#FFC23A', '#FF7A12', '#E03208'])

    def mote():
        ball(1, L.ember_glow('#FFD25A', '#FF6A10', 1.1), at=(0, 0, 90), scale=(1.7, 1.7, 2.6), rot=(0, 24, 0), detail=3)

    def sparks():
        rnd = random.Random(7)
        a_, b_ = glow('#FFF2C0', 1.4), glow('#FF8A1C', 1.2)
        for i in range(17):
            a = math.tau * i / 17 + rnd.uniform(-0.1, 0.1)
            r0, r1 = rnd.uniform(5, 8), rnd.uniform(12, 23)
            c, s_ = math.cos(a), math.sin(a)
            tube([(r0 * c, 0, 40 + r0 * s_), (r1 * c, 0, 40 + r1 * s_)], 1.15, (a_, b_)[i % 2], radii=[0.3, 1.2])
    if not only or 'breath' in only:
        shot_('dragonsmith', 'breath', breath, px=3.2, line=0, joint=(22, -64))
    if not only or 'mote' in only:
        shot_('dragonsmith', 'moteA', mote, px=5, line=0, joint=(0, -90))
        shot_('dragonsmith', 'moteB', mote, px=5, line=0, joint=(0, -90))
    if not only or 'sparks' in only:
        shot_('dragonsmith', 'sparks', sparks, px=3, line=0, joint=(0, -40))
    for n, fn, up in (('wyrm', wyrm, 0), ('wyrmseg', wyrmseg, 40), ('anvil', anvil, 0)):
        if not only or n in only:
            shot_('dragonsmith', n, fn, px=3.0 if n != 'anvil' else 3.4, up=up, line=1.3 if n == 'anvil' else 0)


def shot_(who, n, make, px=3.4, up=0, samples=24, line=1.3, quality=78, joint=None):
    """joint = it is a part of the figure too, drawn where it was modelled, and turns about this point (drawn units)."""
    keep = B.keyline
    if not line:   # pure light has no contour
        B.keyline = lambda img, px=0: img
    B.shot(f'{who}_{n}', make, px=px, samples=samples, line=line, group_='buddy', up=up, quality=quality)
    B.keyline = keep
    if joint:
        B.note(f'{who}_{n}', json.load(open(B.BOXES))[f'{who}_{n}']['box'], joint)


# ---------------------------------------------------------------- the moonlight dancer: button, as the silver figure of a music box
def night_mats():
    return dict(
        fur=worked('#A8A4C8', '#F4EEFA', '#FFFFFF', '#FFFFFF', rough=0.6, coat=0.25, relief='fine', strength=0.22, wear=0.2, dirt=0.5, soot='#2E2850'),
        pale=worked('#C8C0DC', '#FFFAFF', '#FFFFFF', '#FFFFFF', rough=0.6, coat=0.2, wear=0.1, dirt=0.3, soot='#3A3460'),
        rose=worked('#B0607C', '#FFB4C4', '#FFD6DE', '#FFF4F6', rough=0.4, coat=0.5, wear=0.2, dirt=0.5, soot='#3A1838'),
        satin=worked('#A03A62', '#F47C9C', '#FFB0C2', '#FFEAF0', rough=0.22, coat=0.8, wear=0.3, dirt=0.5, soot='#2E0C28'),
        silver=worked('#5C6C8C', '#CFDCEE', '#F6FBFF', '#FFFFFF', metal=1, rough=0.14, coat=0.5, wear=0.7, dirt=0.75, soot='#101430'),
        velvet=worked('#0C1040', '#26307E', '#4654B4', '#98A8F0', rough=0.7, coat=0.1, relief='fine', strength=0.2, wear=0.6, dirt=0.6, soot='#04061C'),
        enamel=worked('#0A0E3C', '#1C2874', '#3444A8', '#8CA0F0', metal=0.2, rough=0.12, coat=1.0, wear=0.4, dirt=0.6, soot='#04061C'),
        gold=worked('#8A4A2A', '#F2B48C', '#FFD6B4', '#FFF2E4', metal=1, rough=0.16, coat=0.4, wear=0.8, dirt=0.6),
        moon=[K.fresnel(d, e, emit=q, rough=0.06, metal_=0.12, blend=0.42, mid=m) for d, m, e, q in
              (('#8FB4F4', '#C4D8FF', '#FFFFFF', 0.42), ('#A89CF0', '#D2C8FF', '#FFFFFF', 0.4), ('#6E9CEC', '#A8CCFF', '#F2FBFF', 0.4))],
        pearl=moonstuff(),
        sapphire=rig.gem('sapphire', '#4C7CFF', glow=0.8), opal=rig.gem('opal', '#A8D4FF', glow=0.9), lash=rig.material('lash', '#1C1440', rough=0.3, coat=0.6))


def moonstuff():
    """The moon itself: warm ivory light with the old seas on it."""
    m = K.mat('#FFEFC4', rough=0.32, coat=0.7)
    return K.noisy(m, [(0.3, '#E2B66C'), (0.44, '#FFE2A2'), (0.6, '#FFF6DC')], scale=1.3, detail=5, emit=0.34, bump=0.25)


def star5(r, mat, at, rot=(0, 0, 0), thick=2.4):
    return turned(lambda: leaf(B.star_points(r, r * 0.46), [(0, 0)], mat, thick), at=at, rot=rot)


def frill(m, z, r0, r1, drop, waves, amp, mat, phase=0.0, n=150):
    """A skirt of cloth: from the waist outward and down, in folds that grow to the hem."""
    def fn(u, v):
        a = math.tau * v
        k = u
        fold = math.sin(waves * a + phase) * amp * k ** 1.5
        r = r0 + (r1 - r0) * k + fold * 0.35
        return (r * math.cos(a), r * math.sin(a), z - drop * k ** 1.6 + fold), None
    ob = K.surface(16, n, fn, mat, caps=False)
    so = ob.modifiers.new('s', 'SOLIDIFY')
    so.thickness = 0.7 * U
    hem = [Vector_(fn(1, i / n)[0]) for i in range(0, n, 2)]
    tube([tuple(p) for p in hem], 0.75, m['silver'], closed=True, res=3)
    return hem


def Vector_(p):
    return p


def dancer_head(m, fc, eyes=True):
    fu, pale, si = m['fur'], m['pale'], m['silver']
    ball(1, fu, at=(0, 0, 71), scale=(23, 19.5, 19))
    for s in (-1, 1):
        ball(1, pale, at=(s * 11, -9, 64), scale=(10.4, 9, 8.6))
    ball(1, pale, at=(1, -16, 64.4), scale=(8.4, 8.4, 6.8))
    ball(1, m['rose'], at=(1, -24.4, 67.8), scale=(3.3, 2.5, 2.4))
    ball(0.8, fc.spark, at=(0, -26.7, 68.9), detail=3)
    iris = rig.gem('iris', '#4C74FF', glow=0.85)
    for x in (-9.8, 11.4):
        def eye(x=x):
            ball(1, m['lash'], at=(x, -14.6, 73.6), scale=(7.0, 4.4, 8.8))
            ball(1, iris, at=(x, -17.0, 71), scale=(5.4, 2.6, 5.5))
            ball(1, m['lash'], at=(x, -18.7, 73), scale=(3.0, 1.4, 4.0))
            ball(2.4, fc.spark, at=(x - 2.0, -20.2, 77.4), detail=3)
            ball(1.1, fc.spark, at=(x + 2.5, -20.2, 69.6), detail=3)
        fc.open(eye) if eyes else eye()
        sd = -1 if x < 0 else 1
        for i in range(3):   # lashes
            tube([(x + sd * (4.4 + i * 1.1), -16.6 + i * 0.4, 79.6 - i * 2.4), (x + sd * (7.8 + i * 1.3), -17.4 + i * 0.6, 82.6 - i * 2.4)], 0.95, m['lash'], radii=[1.1, 0.3])
        tube([(x - 5, -16.6, 84.2), (x, -17.8, 86.2), (x + 5, -16.6, 84.6)], 0.95, m['lash'], radii=[0.4, 1.1, 0.4])
    for s in (-1, 1):
        ball(1, fc.blush, at=(s * 17 + 0.6, -15.6, 64.6), scale=(3.9, 2.0, 2.7), rot=(0, 0, s * 38))
        for k in (0, 1):
            tube([(s * 9 + 1, -22, 63.4 - k * 2.4), (s * 20, -23, 64.6 - k * 4.6), (s * 27, -20, 64 - k * 6)], 0.55, si, radii=[1, 0.9, 0.3])
        # a silver star under each eye, as dancers paint them
        star5(1.9, m['opal'], (s * 12.6 + 0.8, -21.0, 61.4), rot=(0, 0, s * 26), thick=0.8)
    for q in (-1, 1):
        tube([(1 + q * 0.2, -24.8, 62.0), (1 + q * 2.4, -24.6, 60.4), (1 + q * 4.6, -23.4, 62.4)], 0.72, fc.ink, radii=[0.9, 1, 0.5])


def dancer_tiara(m):
    si = m['silver']
    tube([(23 * math.cos(math.radians(a)) + 0.4, -17.4 * math.sin(math.radians(a)) - 1, 82.4 + 5 * math.sin(math.radians(a))) for a in range(-6, 188, 14)], 1.5, si)
    crescent(9.4, 0, 4.2, m['pearl'], si, at=(0.6, -18.4, 96), rot=(-8, 90, 0))
    star5(5.2, [m['opal'], m['moon'][0]], (0.6, -20.4, 98.6), thick=2.4)
    for s in (-1, 1):
        for i, (x, z, r) in enumerate(((9.4, 90.6, 2.5), (15.4, 87.6, 1.9), (19.8, 84.4, 1.5))):
            y = -17.0 + i * 3.6
            tube([(s * x, y + 1, z - 4), (s * x, y, z)], 0.7, si)
            ball(r, m['moon'][i % 2], at=(s * x + 0.6, y - 0.4, z + r * 0.7), detail=4)


def crescent(r, r2, off, mats, rim, at=(0, 0, 0), rot=(0, 0, 0), thick=2.6, gem_=None):
    """A crescent opening to the right: cut plates of moonstone in a silver edge."""
    n = 60
    a0 = math.radians(38)
    outer = [(r * math.cos(a0 + (math.tau - 2 * a0) * i / (n - 1)), r * math.sin(a0 + (math.tau - 2 * a0) * i / (n - 1))) for i in range(n)]
    x0, z0 = outer[0]
    r_in = math.hypot(x0 - off, z0)
    b0 = math.atan2(z0, x0 - off)
    inner = [(off + r_in * math.cos(b0 + (math.tau - 2 * b0) * i / (n - 1)), r_in * math.sin(b0 + (math.tau - 2 * b0) * i / (n - 1))) for i in range(n)]

    def make():
        ks = [max(0.0, math.sin(math.pi * i / (n - 1))) ** 0.6 for i in range(n)]

        def fn(u, v):
            i = min(n - 1, round(u * (n - 1)))
            c = 0.5 - 0.5 * math.cos(math.tau * v)          # from the outer edge to the inner one and back
            y = -math.sin(math.tau * v)
            return (outer[i][0] * (1 - c) + inner[i][0] * c, thick * ks[i] * y, outer[i][1] * (1 - c) + inner[i][1] * c), None
        K.surface(n, 28, fn, mats if not isinstance(mats, (list, tuple)) else mats[0])
        w = max(0.5, r * 0.035)
        tube([(x, 0, z) for x, z in outer], w, rim, radii=[0.4 + 0.7 * k for k in ks], res=2)
        tube([(x, 0, z) for x, z in inner], w, rim, radii=[0.4 + 0.5 * k for k in ks], res=2)
    return turned(make, at=at, rot=rot)


def moonballerina(turn=14, spin=False):
    """spin = one picture of her turn: arms over her head, a foot at the knee."""
    f = start(turn)
    fc = Face()
    fc.blush = rig.material('blush', '#FF8CA8', rough=0.6, emit='#FF7A9C', emit_strength=0.15)
    m = night_mats()
    fu, si, ve = m['fur'], m['silver'], m['velvet']

    def shoe(at, rot):
        def make():
            K.loft([(0, 0.4, 10), (0, 0, 6), (0, -0.6, 1.8), (0, -0.6, 0)], [4.4, 4.9, 3.2, 2.5], [4.8, 5.4, 3.4, 2.5], m['satin'], n=22, sides=20)
            for a, b in ((10.4, 15),):
                tube([(-4.0, -1.4, a), (0, -4.4, (a + b) / 2), (4.0, -1.4, b)], 0.85, m['satin'])
                tube([(4.0, -1.4, a), (0, -4.4, (a + b) / 2), (-4.0, -1.4, b)], 0.85, m['satin'])
            for s in (-1, 1):
                ball(1, m['satin'], at=(s * 2.8, -5.4, 9.6), scale=(2.7, 1.2, 1.7), rot=(0, s * -20, 0), detail=3)
        return turned(make, at=at, rot=rot)

    def legs(which):
        if which == 'L':
            if spin:
                limb(m['pale'], [(-5, 0, 33), (-15, -8, 26), (-3, -7, 19)], 3.6)
                shoe((1.5, -6.5, 8), (0, 24, 0))
            else:
                limb(m['pale'], [(-5, 2, 34), (-8, 3, 22), (-9, 4, 14)], 3.7)
                shoe((-9.6, 4, 5.4), (0, 7, 0))
        else:
            limb(m['pale'], [(5, 0, 34), (4.6, -1, 22), (4, -1, 14)], 3.7)
            shoe((3.6, -1.4, 5.4), (0, -2, 0))

    def bodice():
        smooth_lathe([(8.6, 33), (8.0, 37), (8.4, 41), (10.2, 46), (9, 51), (4.4, 54)], ve)
        # silver boning, a moonstone at the heart
        for x in (-46, -16, 16, 46):
            a = math.radians(x)
            tube([(8.6 * math.sin(a), -8.6 * math.cos(a), 34), (8.4 * math.sin(a), -8.4 * math.cos(a), 40), (10.4 * math.sin(a), -10.4 * math.cos(a), 46.6)], 0.62, si)
        torus(9.4, 1.0, si, at=(0, 0, 49.4), rot=(0, 0, 0))
        set_gem(3.0, 3.4, m['opal'], si, at=(0, -10.6, 46.4), claws=4)
        torus(8.6, 1.4, m['satin'], at=(0, 0, 35.4))

    def tutu():
        frill(m, 33.4, 7, 27, 9.6, 13, 1.7, ve, 0.6)
        frill(m, 35, 7, 28.0, 6.6, 13, 1.8, m['moon'][1], 1.9)
        hem = frill(m, 36.6, 7, 27.0, 3.4, 13, 1.9, m['moon'][0], 0)
        n = 13
        for i in range(n):  # petals of cut moonstone on the top layer, a star between
            a = math.tau * i / n - math.pi / 2
            ca, sa = math.cos(a), math.sin(a)
            turned(lambda i=i: leaf([(0, 6.6), (2.9, 2), (2.2, -3.4), (0, -5.4), (-2.2, -3.4), (-2.9, 2)], [(0, 2.6), (0, -2)], m['moon'], 1.3),
                   at=(17.6 * ca, 17.6 * sa, 37.2), rot=(-97, 0, math.degrees(a) + 90))
        for i in range(n):
            p = hem[(int((i + 0.27) / n * len(hem))) % len(hem)]
            ball(1.5, m['opal'], at=(p[0], p[1], p[2] - 1.0), detail=3)

    def earr(s):
        def ear():
            smooth_lathe([(0.1, -3.4), (13, -3.2), (19, 0), (18, 2.2), (14, 0.6), (0.1, -0.6)], fu)
            smooth_lathe([(15.4, 1.0), (13, 0.1), (0.1, -0.9)], m['rose'])
            torus(18.6, 0.95, si, at=(0, 0, 0.6))
            # silver filigree: a small crescent and dots inside the ear
            for i in range(5):
                a = math.radians(200 + i * 35)
                ball(0.9, si, at=(11 * math.cos(a), 11 * math.sin(a), 0.7), detail=3)
        turned(ear, at=(s * 27.5, 5, 88), rot=(90, 0, s * 12))
        limb(fu, [(s * 12, 5, 80), (s * 19, 5, 84)], 5)

    if spin:
        with f.part('x', (0, 0, 0)):
            legs('L'), legs('R'), bodice(), tutu(), dancer_head(m, fc, False), dancer_tiara(m)
            for s in (-1, 1):
                earr(s)
                K.loft([(s * 10, -2, 50), (s * 25, -7, 60), (s * 31, -9, 78), (s * 22, -10, 98), (s * 6, -10, 108)], [3.4, 3.4, 3.2, 3.0, 3.2], [3.4, 3.4, 3.2, 3, 3.2], fu, n=36, sides=16)
                ball(4, m['pale'], at=(s * 5, -10, 108.5), detail=4)
            K.loft([(-4, 9, 32), (-14, 22, 26), (-26, 24, 34), (-32, 18, 46)], [2.8, 2.4, 2, 1.2], [2.8, 2.4, 2, 1.2], m['rose'], n=36, sides=12)
        return f

    with f.part('moon', (0, 0, 62), flat=True):
        # the moon she dances under
        crescent(54, 0, 17, m['pearl'], m['gold'], at=(-3, 30, 64), rot=(0, 24, 0), thick=6)
        for a, r_, q in ((62, 50, 6.0), (84, 41, 4.2), (24, 52, 4.6)):
            b = math.radians(a)
            star5(q, [m['opal'], m['moon'][0]], (-3 + r_ * math.cos(b), 30, 66 + r_ * math.sin(b)), rot=(0, a * 0.4, 0), thick=2.2)
    with f.part('base', (0, 0, 3)):
        # the turntable of the box she came from
        lathe([(0.1, 0), (24, 0), (25, 1), (25, 3.4), (22.6, 4.4), (21.6, 5.4), (0.1, 5.4)], m['enamel'])
        torus(24.6, 1.2, si, at=(0, 0, 1.0))
        torus(22.4, 0.9, si, at=(0, 0, 4.8))
        for i in range(24):
            a = math.tau * i / 24
            ball(1.1, m['gold'] if i % 2 else si, at=(24.8 * math.cos(a), 24.8 * math.sin(a), 2.6), detail=3)
    with f.part('tail', (-6, 9, 32)):
        K.loft([(-4, 9, 32), (-18, 14, 24), (-34, 14, 22), (-46, 10, 32), (-44, 8, 45), (-35, 8, 46), (-34, 8, 39)],
               [3.0, 2.8, 2.6, 2.3, 2.0, 1.6, 1.1], [3.0, 2.8, 2.6, 2.3, 2.0, 1.6, 1.1], m['rose'], n=56, sides=14)
        for s in (-1, 1):
            ball(1, m['satin'], at=(-46.6 + s * 5, 7, 34 + s * 1.4), scale=(5, 2.2, 3.4), rot=(0, s * -18, 0), detail=4)
        star5(3.4, m['opal'], (-46.6, 4.4, 34), thick=1.6)
    with f.part('key', (-13, 13, 46)):
        # still wound up: the silver key between her shoulders
        limb(si, [(-9, 9, 45), (-17, 15, 47)], 1.7)
        for s in (-1, 1):
            torus(5.0, 1.7, si, at=(-20.6, 17, 47.6 + s * 5.8), rot=(90, 0, 30))
        ball(2.6, m['sapphire'], at=(-20, 15.4, 47.6), detail=4)
    for n in ('L', 'R'):
        with f.part('leg' + n, (-5 if n == 'L' else 5, 0, 33)):
            legs(n)
    with f.part('body', (0, 0, 34), under=('head',)):
        bodice()
    with f.part('tutu', (0, 0, 35)):
        tutu()
    for s, n in ((-1, 'headEarL'), (1, 'headEarR')):
        with f.part(n, (s * 15, 5, 81)):
            earr(s)
    with f.part('head', (0, 0, 52)):
        dancer_head(m, fc)
        dancer_tiara(m)
    with f.part('lids', (0, -20, 82)):
        for x in (-9.8, 11.4):
            fc.lid(x, -14.8, 73.6, 6.8, 8.6, fu, lash=m['lash'])
            ball(1, rig.material('shade', '#B8A4F0', rough=0.4, coat=0.5), at=(x, -18.6, 78.4), scale=(4.6, 1.2, 2.0), detail=3)
    with f.part('grin', (1, -23, 60)):
        fc.grin(1, -24.4, 60.2, 4.4, 4.2)
    with f.part('armL', (-9, -2, 48)):
        # held out to the side as one holds a thought
        K.loft([(-8, -2, 48), (-20, -8, 43), (-31, -14, 45), (-38, -17, 53)], [3.6, 3.4, 3.2, 2.6], [3.6, 3.4, 3.2, 2.6], fu, n=36, sides=18)
        ball(1, m['moon'][1], at=(-10.6, -3, 48), scale=(5.6, 5.2, 4.8), detail=4)
        torus(3.6, 1.1, si, at=(-33.6, -15.4, 47.6), rot=(0, 40, 0))
        ball(1, m['pale'], at=(-39, -17.4, 54.4), scale=(3.6, 3.2, 3.8), detail=4)
        for a in (-28, 0, 26):
            tube([(-39.6, -18, 56), (-40.6 + a * 0.12, -19, 60.6 - abs(a) * 0.03)], 1.15, m['pale'], radii=[1.2, 0.8])
    with f.part('armR', (9, -2, 48)):
        K.loft([(8, -2, 48), (18, -9, 41), (27, -16, 38), (32, -20, 38)], [3.6, 3.4, 3.2, 3.0], [3.6, 3.4, 3.2, 3.0], fu, n=36, sides=18)
        ball(1, m['moon'][1], at=(10.6, -3, 48), scale=(5.6, 5.2, 4.8), detail=4)
        torus(3.6, 1.1, si, at=(27, -16, 38), rot=(0, 80, 0))
    with f.part('needle', (33, -21, 38)):
        def needle():
            lathe([(0.1, 62), (0.8, 56), (1.6, 34), (1.9, 0), (2.0, -16), (0.1, -17)], si)
            for z in (-3.4, -1.6, 7, 8.8):
                torus(2.0, 0.8, m['gold'], at=(0, 0, z))
            # its eye is a new moon with a star in it
            crescent(8.6, 0, 3.4, m['pearl'], si, at=(0, 0, -22), rot=(0, 90, 0), thick=2.4)
            star5(3.6, m['opal'], (0, -1, -21.4), thick=1.8)
            # a ribbon wound round it
            tube([(2.6 * math.cos(i * 0.9), 2.6 * math.sin(i * 0.9), 12 + i * 1.5) for i in range(22)], 0.85, m['satin'], res=4)
        turned(needle, at=(33, -21, 38), rot=(0, 24, 0))
    with f.part('hand', (33, -23, 38)):
        ball(1, m['pale'], at=(33, -23.6, 37.8), scale=(4.6, 4.2, 4.4), detail=4)
        for i in range(3):
            ball(1.9, m['pale'], at=(34.6, -27, 40 - i * 2.4), scale=(1.3, 1, 0.9), detail=3)
    a = math.radians(24)
    f.point('tip', (33 + 62 * math.sin(a), -21, 38 + 62 * math.cos(a)))
    return f


def turning(who, build, angles, px=1.9, blur=(-7, -3.5, 0, 3.5, 7), samples=6, quality=54, only=None):
    """Pictures of a figure as it turns, each smeared over a few degrees as an eye sees it, all in the same box."""
    import numpy as np
    out = []
    for a in angles:
        acc = None
        for b in blur:
            f = build(a + b)
            B.show(f, 'x')
            r = B.bpy.context.scene.render
            img, left, top = B.shoot(f.parts['x']['objs'], px, samples)
            size = int(round(B.VIEW * px))
            full = Image.new('RGBA', (size, size))
            full.paste(B.keyline(img, 1.2), (left, top))
            q = np.asarray(full).astype('float32') / 255
            q = np.dstack([q[..., :3] * q[..., 3:], q[..., 3:]])
            acc = q if acc is None else acc + q
        acc /= len(blur)
        al = np.clip(acc[..., 3:], 1e-4, 1)
        out.append(Image.fromarray((np.clip(np.dstack([acc[..., :3] / al, acc[..., 3:]]), 0, 1) * 255).astype('uint8'), 'RGBA'))
    boxes = [o.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox() for o in out]
    b = (min(x[0] for x in boxes) - 2, min(x[1] for x in boxes) - 2, max(x[2] for x in boxes) + 2, max(x[3] for x in boxes) + 2)
    fx, fy = B.feet(px)
    for i, o in enumerate(out):
        size = B.save(o.crop(b), f'buddy/{who}_spin{i}', quality)
        B.note(f'{who}_spin{i}', [round((b[0] - fx) / px, 2), round((b[1] - fy) / px, 2), round((b[2] - b[0]) / px, 2), round((b[3] - b[1]) / px, 2)], (0, 0))
        print('SPIN', i, o.crop(b).size, size, flush=True)


def moonballerina_extra(only):
    want = lambda n: not only or n in only  # noqa: E731

    def boxy(which):
        m = night_mats()
        si, en = m['silver'], m['enamel']
        if which == 'box':
            box(86, 60, 30, en, at=(0, 0, 21), bevel=3)
            box(92, 66, 6, si, at=(0, 0, 6), bevel=2.4)
            box(90, 64, 4, si, at=(0, 0, 36.4), bevel=1.6)
            box(80, 54, 2, m['velvet'], at=(0, 0, 38.6), bevel=0.6)
            for x in (-42, 42):
                smooth_lathe([(5, 6), (3.4, 12), (3, 22), (3.4, 32), (5, 36)], si, at=(x, -30, 0))
                ball(5, si, at=(x, -30, 2.6), detail=4)
            crescent(11, 0, 4.6, m['pearl'], m['gold'], at=(-1, -31.4, 21), rot=(0, 24, 0), thick=2.4)
            star5(4.6, [m['opal'], m['moon'][0]], (4, -32, 21), thick=2)
            for s in (-1, 1):   # silver scrolls and set stones to both sides
                for a, b, t in ((18, 25, 1), (28, 17, -1)):
                    tube([(s * a, -30.6, b), (s * (a + 5), -30.8, b + 4 * t), (s * (a + 9), -30.6, b), (s * (a + 6), -30.6, b - 3 * t), (s * (a + 3.4), -30.6, b)], 0.9, si, radii=[1, 1.2, 1, 0.8, 0.5])
                set_gem(3, 3, m['sapphire'], si, at=(s * 24, -30.8, 14.6), claws=0)
                star5(2.6, m['opal'], (s * 33, -31, 27), thick=1.2)
        elif which == 'lid':
            K.surface(12, 60, lambda u, v: ((45 * math.copysign(abs(math.cos(math.tau * v)) ** 0.35, math.cos(math.tau * v)) * math.cos(u * 1.35) ** 0.5,
                                             32 * math.copysign(abs(math.sin(math.tau * v)) ** 0.35, math.sin(math.tau * v)) * math.cos(u * 1.35) ** 0.5, 40 + 14 * math.sin(u * 1.35)), None), en)
            box(92, 66, 3.4, si, at=(0, 0, 40), bevel=1.4)
            for x in (-26, 0, 26):
                star5(3.6 if x else 5, [m['opal'], m['moon'][0]], (x, -31, 47.6), rot=(-24, 0, 0), thick=1.6)
            ball(3.4, si, at=(0, -33.6, 40.6), detail=4)
        else:   # the lid standing open: a mirror with the night in it
            box(90, 4, 50, si, at=(0, 28, 65), bevel=2)
            sky = K.noisy(K.mat('#1C2874', rough=0.08, coat=1.0), [(0.3, '#0C1040'), (0.5, '#28389A'), (0.72, '#8C7CE8')], scale=1.1, detail=6, emit=0.5)
            box(82, 2, 42, sky, at=(0, 25.4, 65), bevel=0.8)
            rnd = random.Random(3)
            sp = glow('#F4F8FF', 1.6)
            for i in range(34):
                ball(rnd.uniform(0.35, 0.95), sp, at=(rnd.uniform(-38, 38), 24, rnd.uniform(47, 84)), detail=2)
            for x in (-41, 41):
                ball(4, si, at=(x, 26, 89), detail=4)
            star5(6, [m['opal'], m['moon'][0]], (0, 24.5, 91), thick=2.4)

    def note_():
        m = night_mats()
        ball(1, m['moon'][0], at=(-3, 0, 40), scale=(4.8, 3, 3.6), rot=(0, -20, 0), detail=4)
        tube([(1.2, 0, 41), (1.2, 0, 57)], 1.0, m['silver'])
        tube([(1.2, 0, 57), (6, 0, 53), (7, 0, 47)], 1.5, m['silver'], radii=[1.2, 1, 0.3])
        star5(3.0, m['opal'], (-3, -3, 40), thick=1.4)

    def swirl():
        # a ribbon of moonlight round her, twice, open in the middle: a step of it behind, a step before
        ml = K.vcol(rough=0.25, coat=0.6, emit=0.9)
        pts = [((40 - i * 0.12) * math.cos(a), 40 * math.sin(a), 22 + 44 * i / 80 + 5 * math.sin(a)) for i, a in ((i, i / 80 * math.tau * 1.6 - 0.4) for i in range(81))]
        K.loft(pts, [0.2, 2.4, 3.4, 4.4, 3.4, 2.4, 0.2], [0.2, 0.5, 0.6, 0.6, 0.6, 0.5, 0.2], ml, n=160, sides=10, normal=(0, -1, 0), colors=['#8CB8FF', '#D8E8FF', '#FFFFFF', '#E8D0FF', '#FFC0D8'])

    def twinkle():
        w = glow('#FFFFFF', 1.6)
        extrude(B.star_points(7, 1.1, 4), 1.4, w, at=(0, 0, 60), bevel=0.3)
        ball(1.9, glow('#CFE4FF', 1.4), at=(0, 0, 60), detail=3)
    for n in ('twinkA', 'twinkB'):
        if want(n):
            shot_('moonballerina', n, twinkle, px=4, line=0, joint=(0, -60))
    for n in ('box', 'lid', 'mirror'):
        if want(n):
            shot_('moonballerina', n, lambda n=n: boxy(n), px=2.9)
    if want('note'):
        shot_('moonballerina', 'note', note_, px=4)
    if want('swirl'):
        shot_('moonballerina', 'swirl', swirl, px=3, line=0, joint=(0, -46))
    if want('spin'):
        turning('moonballerina', lambda a: moonballerina(14 + a, True), [i * 45 for i in range(8)])


# ---------------------------------------------------------------- the night writer: quill, all ink and starlight
def nightly(rim='#7CE0FF', glow_=0.5, seed=1.0):
    """Ink with a night sky in it: dark clouds, a few stars, and an edge that holds the light."""
    m = K.mat('#120E38', metal=0.2, rough=0.24, coat=0.9)
    nodes, links, p = K._nodes(m)
    co = L._coords(nodes, links, (1, 1, 1))
    tex = nodes.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = 1.5 * seed
    tex.inputs['Detail'].default_value = 5
    tex.inputs['Distortion'].default_value = 1.1
    links.new(co, tex.inputs['Vector'])
    sky = K._ramp_node(nodes, [(0.34, '#0A0826'), (0.5, '#231A6C'), (0.62, '#5232BE'), (0.74, '#2E9CC8')])
    links.new(tex.outputs['Fac'], sky.inputs['Fac'])
    lw = nodes.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.32
    edge = K._ramp_node(nodes, [(0.3, '#000000'), (0.95, rim)])
    links.new(lw.outputs['Facing'], edge.inputs['Fac'])
    st = nodes.new('ShaderNodeTexVoronoi')
    st.inputs['Scale'].default_value = 5.5
    links.new(co, st.inputs['Vector'])
    dots = K._ramp_node(nodes, [(0.0, '#FFFFFF'), (0.13, '#E8F4FF'), (0.19, '#000000')])
    links.new(st.outputs['Distance'], dots.inputs['Fac'])
    a = L._mix(nodes, links, sky.outputs['Color'], edge.outputs['Color'], 1.0, 'ADD')
    b = L._mix(nodes, links, a, dots.outputs['Color'], 1.0, 'ADD')
    links.new(a, p.inputs['Base Color'])
    links.new(b, p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = glow_
    return m


INKY = ['#0C0A2C', '#1A1458', '#3A28A0', '#5A50E0', '#6CC4FF', '#E4FBFF']


def nfeather(path, w, mat, colors=INKY, thick=0.3, spine=None, n=34):
    """A feather whose tip is already light."""
    K.loft(path, [w * k for k in (0.25, 0.8, 1.0, 0.98, 0.78, 0.08)], [w * thick * k for k in (0.4, 0.9, 1.0, 0.9, 0.7, 0.1)], mat, n=n, sides=16, power=1.25, colors=colors,
           cross=lambda u, a: (1 + 0.045 * math.sin(u * 62), 1))
    if spine:
        q = K.spline(path, 12)
        tube([(p.x, p.y - w * thick * 0.96, p.z) for p in q[1:]], 0.55, spine, radii=[1.4 - i * 0.1 for i in range(11)], res=3)


def script(seed, long, m, h=7.0, r=1.0):
    """One line of a hand nobody can read, and everybody thinks he nearly can."""
    rnd = random.Random(seed)
    pts, x = [], 0.0
    while x < long:
        kind, k = rnd.randrange(4), rnd.uniform(0.8, 1.15)
        tall = h * (k * (1.5 if kind == 1 else 0.8))
        low = -h * 0.75 if kind == 2 else 0
        w = rnd.uniform(3.6, 5.4)
        pts += [(x, 0, 0.4), (x + w * 0.75, 0, tall * 0.65), (x + w * 0.42, 0, tall), (x + w * 0.2, 0, tall * 0.5), (x + w * 0.5, 0, low), (x + w * 0.9, 0, 0.2)]
        x += w
    pts.append((x + 6, 0, 2.6))
    return tube(pts, r, m, radii=[0.55 + 0.6 * abs(math.sin(i * 1.7)) for i in range(len(pts))], res=5)


def nib(m_, dark):
    """The golden nib at the origin, point down."""
    leaf([(0, -15), (2.0, -9), (3.4, -2), (2.6, 3), (-2.6, 3), (-3.4, -2), (-2.0, -9)], [(0, 1), (0, -7)], m_, 1.7)
    ball(1, dark, at=(0, -1.9, -2.6), scale=(0.9, 0.5, 0.9), detail=3)
    tube([(0, -1.9, -3), (0, -0.6, -13)], 0.35, dark)


def phantomquill():
    f = start(26)
    fc = Face()
    fc.blush = rig.material('blush', '#B08CFF', rough=0.6, emit='#9C70FF', emit_strength=0.3)
    sky, sky2 = nightly(), nightly('#C49CFF', 0.6, 1.4)
    fe = K.vcol(rough=0.28, metal_=0.15, coat=0.7, emit=0.42)
    lit = K.vcol(rough=0.3, coat=0.4, emit=0.8)
    silver = worked('#505A84', '#CBD6F0', '#F4F8FF', '#FFFFFF', metal=1, rough=0.13, coat=0.5, wear=0.7, dirt=0.75, soot='#0C0A2C')
    gold = worked('#7A4410', '#F6BC50', '#FFDE8A', '#FFF8DC', metal=1, rough=0.14, coat=0.4, wear=0.8, dirt=0.55)
    pale = worked('#9488C8', '#EAE4FF', '#FFFFFF', '#FFFFFF', rough=0.5, coat=0.35, wear=0.1, dirt=0.5, soot='#1C1450')
    satin = worked('#3A0E5C', '#8A34C4', '#C678F4', '#F4D0FF', rough=0.3, coat=0.6, relief='fine', strength=0.12, wear=0.3, dirt=0.7, soot='#12041E')
    beak = worked('#8A5614', '#FFC95A', '#FFE59A', '#FFFBE0', metal=0.35, rough=0.15, coat=0.9, wear=0.4, dirt=0.4)
    iris = rig.gem('iris', '#22C4F4', glow=1.0)
    star = glow('#E8F8FF', 1.5)
    halo = K.fresnel('#5CB4F4', '#FFFFFF', emit=0.5, rough=0.1, metal_=0.2, blend=0.4, mid='#B4E8FF')
    HEAD = dict(at=(1, 0, 72), rot=(-3, 0, 10))
    for n, a, ln, y in (('tailsC', 118, 66, 20), ('tailsB', 146, 62, 18), ('tails', 132, 80, 16)):
        with f.part(n, (-8, 14, 35), flat=True):
            r = math.radians(a)
            c, s_ = math.cos(r), math.sin(r)
            bend = lambda k, q: (-6 + ln * k * c - q * s_, y, 34 + ln * k * s_ * 0.98 + q * c)  # noqa: E731
            nfeather([bend(0, 0), bend(0.3, 1.5), bend(0.55, 0.6), bend(0.8, -2.5), bend(0.93, -5), bend(1.05, -9)], 8.6, fe, spine=silver)
            p = bend(0.78, -2.2)
            crescent(4.6, 0, 1.8, glow('#FFF0B8', 0.9), gold, at=(p[0], p[1] - 3.4, p[2]), rot=(0, 90 - a, 0), thick=1.2)
    # a cloak cut from the night, its hem already going up in ink; what hangs before him is a part of its own
    def hem(v):
        return 3 + 5.5 * abs(math.sin(v * math.pi * 4.5)) + 3 * math.sin(v * 9)

    def cl(u, v):
        a = math.radians(-147 + 294 * v) + math.pi / 2       # open to the front
        wave = math.sin(v * math.pi * 9) * 2.6 * u
        rx, ry = 13 + 21 * u ** 0.85 + wave, 11 + 14 * u ** 0.85 + wave
        return (rx * math.cos(a), 3 + ry * math.sin(a), 58 - (58 - hem(v)) * u), None

    def cloth(v0, v1, edges):
        at_ = lambda u, v: cl(u, v0 + (v1 - v0) * v)  # noqa: E731
        ob = K.surface(26, 90, at_, sky, wrap=False)
        so = ob.modifiers.new('s', 'SOLIDIFY')
        so.thickness = 1.0 * U
        K.surface(26, 90, lambda u, v: ((lambda p: (p[0] * 0.955, p[1] * 0.93 + 0.2, p[2]))(at_(u, v)[0]), None), satin, wrap=False)
        tube([at_(1, i / 50)[0] for i in range(51)], 0.9, silver, res=3)
        for v in edges:
            tube([cl(u / 12, v)[0] for u in range(13)], 1.3, silver, res=3)
    with f.part('cloak', (0, 6, 54)):
        cloth(0.1, 0.9, ())
    with f.part('collar', (0, 8, 56)):
        def co_(u, v):
            a = math.radians(-122 + 244 * v) + math.pi / 2
            pts = 0.5 + 0.5 * abs(math.cos(v * math.pi)) ** 0.7
            r_ = 14 + 21 * u ** 1.3
            return (r_ * math.cos(a) * 1.08, 4 + r_ * 0.8 * math.sin(a), 53 + 25 * u * pts), None
        ob = K.surface(14, 60, co_, satin, wrap=False)
        so = ob.modifiers.new('s', 'SOLIDIFY')
        so.thickness = 1.2 * U
        tube([co_(1, i / 40)[0] for i in range(41)], 1.1, silver, res=3)
    with f.part('wispB', (0, 6, 14)):
        for pts, w in (([(-8, 6, 20), (-24, 8, 10), (-40, 8, 9), (-50, 8, 18), (-46, 7, 27), (-39, 7, 24)], 6), ([(8, 8, 18), (24, 8, 9), (38, 6, 7), (47, 5, 13), (45, 5, 20)], 5)):
            K.loft(pts, [w, w, w * 0.8, w * 0.55, w * 0.35, 0.2], [w * 0.8, w * 0.8, w * 0.6, w * 0.45, w * 0.3, 0.2], lit, n=44, sides=16,
                   colors=['#100C38', '#241A70', '#4A3CC8', '#5CA8F8', '#C8F4FF'])
    with f.part('wispA', (0, 0, 26)):
        # where feet would be there is ink, and it writes on the bench as it goes
        K.loft([(0, 0, 32), (-3, -1, 20), (3, -2, 10), (12, -5, 4.4), (24, -9, 4), (30, -11, 9), (25, -11, 13), (21, -11, 10)], [16, 14, 10, 7, 5, 3.6, 2.4, 0.4], [14, 12, 9, 5.4, 3.8, 3, 2, 0.4],
               lit, n=70, sides=26, colors=['#0E0A30', '#161048', '#2A1E84', '#4A40CC', '#5C9CF4', '#8CDCFF', '#E0FAFF'])
        K.loft([(-4, -4, 18), (-14, -8, 9), (-26, -11, 5), (-34, -12, 9), (-31, -12, 15), (-26, -12, 13)], [6, 6.4, 5, 3.4, 2.2, 0.3], [5, 5.4, 4, 3, 2, 0.3], lit, n=44, sides=18,
               colors=['#161048', '#2A1E84', '#4A40CC', '#64B0F8', '#D0F6FF'])
        rnd = random.Random(8)
        for i in range(9):
            ball(rnd.uniform(0.6, 1.2), star, at=(rnd.uniform(-10, 12), -15 + 0.3 * i, rnd.uniform(9, 28)), detail=2)
    with f.part('body', (0, 0, 26), under=('head',)):
        ball(1, sky, at=(0, 1, 38), scale=(19, 17.6, 19.5))
        for z, n in ((47, 9), (40, 11), (33, 11), (26, 9)):
            q = math.sqrt(max(0.05, 1 - ((z - 38) / 19.5) ** 2))
            for i in range(n):
                a_ = math.radians(-80 + 160 * (i + 0.5 * (z % 2)) / n)
                ball(1, sky2, at=(19.4 * q * math.sin(a_), 1 - 18 * q * math.cos(a_), z), scale=(3.8, 1.3, 5.4), rot=(9 - 50 * (z - 38) / 19.5, 0, math.degrees(a_)), detail=4)
        # a poet's shirt front, three frills deep
        for i, (z, w, y) in enumerate(((27, 9.0, -14.0), (34, 10.0, -15.6), (41, 10.4, -15.4), (47.6, 9.4, -13.6))):
            K.surface(6, 40, lambda u, v, z=z, w=w, y=y: ((w * (2 * v - 1) * (0.55 + 0.45 * u), y - 1.0 - 3.0 * u + 7.5 * (2 * v - 1) ** 2 + 1.5 * u * math.sin(v * math.pi * 7), z + 3 - 8.4 * u - 1.6 * u * abs(2 * v - 1) ** 2), None), pale, wrap=False).modifiers.new('s', 'SOLIDIFY').thickness = 0.9 * U
        # the clasp of the cloak: a moon and its star on a chain
        tube([(-14, -8, 50), (-7, -16.4, 47.6), (0, -19.4, 46.6), (7, -16.4, 47.6), (14, -8, 50)], 1.1, silver)
        crescent(6.2, 0, 2.5, moonstuff(), gold, at=(-0.4, -20.6, 46), rot=(0, 24, 0), thick=1.8)
        star5(2.6, rig.gem('st', '#7CE8FF', glow=1.0), (1.6, -21.6, 46.4), thick=1.4)
    with f.part('cloakF', (0, -4, 56), under=('head',)):
        cloth(0.0, 0.21, (0.0,))
        cloth(0.79, 1.0, (1.0,))
    with f.part('wingL', (-15, -2, 49)):
        def back_wing():
            for a, ln in ((-126, 34), (-108, 38), (-90, 35), (-72, 28)):
                r = math.radians(a)
                nfeather([(k * ln * math.cos(r), 0.02 * a, k * ln * math.sin(r) + 3 * k * k) for k in (0, 0.25, 0.5, 0.75, 0.9, 1)], 5.8, fe)
            ball(1, sky2, at=(0, -1, -4), scale=(7.4, 5, 9))
        turned(back_wing, at=(-17, -4, 49), rot=(0, 26, 0))
    with f.part('jaw', (8, -18, 64)):
        turned(lambda: (tube([(0, -13, -11.6), (0, -25, -13.4), (0, -35, -14.4)], 4.2, beak, radii=[1.1, 0.85, 0.12]),
                        tube([(0, -15, -9.8), (0, -29, -11.2)], 3.0, fc.tongue, radii=[1, 0.2])), **HEAD)
    with f.part('head', (0, 0, 55)):
        def head():
            ball(1, sky, scale=(21.4, 19.4, 19.4))
            # crest: five plumes thrown back, light at their ends
            for x, a, ln in ((-13, 152, 19), (-8, 136, 27), (-1, 120, 33), (6, 104, 27), (11, 88, 19)):
                r = math.radians(a)
                nfeather([(x + k * ln * math.cos(r), 3, 13 - abs(x) * 0.3 + k * ln * math.sin(r) - 6 * k * k) for k in (0, 0.25, 0.5, 0.75, 0.9, 1)], 4.6, fe, thick=0.5)
            for s in (-1, 1):
                ball(1, pale, at=(s * 8.6, -9.0, -4.0), scale=(9.0, 9.4, 8.6))
                ball(1, fc.blush, at=(s * 14.8, -14.4, -5.4), scale=(3.0, 1.6, 2.2), rot=(0, 0, s * 38))
            tube([(0, -13, -7.0), (0, -23, -6.6), (0, -33, -9.2), (0, -41, -15.4)], 6.0, beak, radii=[1.14, 0.98, 0.64, 0.05])
            for s in (-1, 1):
                ball(1, fc.ink, at=(s * 4.0, -20.6, -4.0), scale=(0.9, 1.5, 0.7), detail=3)
            fc.eye(-9.4, -14.4, 5.0, 7.6, 9.8, iris, look=0.24)
            tube([(-17.4, -11.4, 16.4), (-10, -16.6, 18.6), (-3.4, -17.6, 15.2)], 1.7, sky2, radii=[0.4, 1.2, 0.6])

            def mask():
                # half a mask of silver: a moon round the eye, wings of filigree, a star at its corner
                fc.eye(0, 0.2, 0, 7.9, 9.4, iris, look=0.1)
                ring = K.ring_plate([(12.6 * math.cos(math.tau * i / 48) * 1.0, 13.8 * math.sin(math.tau * i / 48)) for i in range(48)],
                                    [(8.6 * math.cos(math.tau * i / 48), 10.0 * math.sin(math.tau * i / 48)) for i in range(48)], 2.6, silver, at=(0, -1.6, 0))
                assert ring
                for a, r_ in ((24, 21), (48, 24), (72, 20)):
                    q = math.radians(a)
                    turned(lambda r_=r_: leaf([(0, r_ - 11), (2.6, 4), (1.8, 0), (-1.8, 0), (-2.6, 4)], [(0, 5)], halo, 1.4), at=(11.4 * math.cos(q), -1.6, 12.4 * math.sin(q)), rot=(0, 90 - a, 0))
                for a in range(150, 330, 30):
                    q = math.radians(a)
                    ball(1.1, rig.gem('dot', '#7CE8FF', glow=0.9), at=(10.6 * math.cos(q), -3.4, 11.9 * math.sin(q)), detail=3)
                star5(3.6, gold, (9.4, -4.4, 11.0), rot=(0, 14, 0), thick=1.6)
            turned(mask, at=(10.8, -14.6, 5.6), rot=(0, 0, 16))
        turned(head, **HEAD)
    with f.part('lids', (-6, -16, 85)):
        turned(lambda: (fc.lid(-9.4, -14.4, 5.0, 7.6, 9.8, sky, glow('#BDEBFF', 0.9), 1.4),
                        turned(lambda: fc.lid(0, 0.2, 0, 7.9, 9.4, sky, glow('#BDEBFF', 0.9), 1.5), at=(10.8, -14.6, 5.6), rot=(0, 0, 16))), **HEAD)
    moonf = K.vcol(rough=0.35, coat=0.4, emit=0.22)
    PEN = dict(at=(45, -20, 42), rot=(0, -9, 0))
    with f.part('pen', (45, -20, 42)):
        # the pen: one feather of the moon, and a nib of gold
        def pen():
            tube([(0, 0, -12), (0, 0, 8)], 1.7, silver, radii=[1.0, 0.8])
            torus(2.4, 0.9, gold, at=(0, 0, -11))
            torus(2.2, 0.8, gold, at=(0, 0, 6))
            turned(lambda: nib(gold, rig.material('ink', '#14103C', rough=0.2)), at=(0, 0, -15))
            path = [(0, 0, 6), (-2.5, 0, 17), (-2.6, 0, 30), (2, 0, 43), (7, 0, 50), (15, 0, 55)]
            K.loft(path, [1.2, 6.4, 8.2, 8.4, 6.8, 0.5], [0.8, 1.8, 2, 1.9, 1.5, 0.2], moonf, n=70, sides=18, power=1.3, colors=['#5A5CE0', '#8CA8F4', '#D8E4FF', '#F4F8FF', '#A8E4FF', '#FFFFFF'],
                   cross=lambda u, a: (1 + 0.07 * math.sin(u * 88) + (-0.3 if 0.42 < u < 0.46 and math.cos(a) > 0 else 0), 1))
            q = K.spline(path, 12)
            tube([(p.x, p.y - 1.9, p.z) for p in q[:11]], 0.7, silver, radii=[1.4 - i * 0.1 for i in range(11)], res=3)
        turned(pen, **PEN)
    with f.part('wingR', (16, -4, 50)):
        def front_wing():
            for a, ln, w in ((-50, 27, 5.0), (-32, 31, 5.2), (-14, 31, 5.2), (4, 26, 4.6)):
                r = math.radians(a)
                nfeather([(k * ln * math.cos(r), a * 0.02 - 1, k * ln * math.sin(r) + 5 * k * k) for k in (0, 0.25, 0.5, 0.75, 0.9, 1)], w, fe, spine=silver)
            for i, a in enumerate((-52, -34, -16, 2, 20)):
                q = math.radians(a)
                ball(1, sky2, at=(11 * math.cos(q), -1.8, 11 * math.sin(q) - 1), scale=(5.4, 2.6, 3.6), rot=(0, -a, 0), detail=4)
            ball(1, sky2, at=(0, -3, 0), scale=(8.6, 4.6, 8))
        turned(front_wing, at=(15, -9, 49), rot=(0, 0, 14))
    a = math.radians(-9)
    f.point('tip', (45 - 30 * math.sin(a), -20, 42 - 30 * math.cos(a)))
    return f


def phantomquill_extra(only):
    want = lambda n: not only or n in only  # noqa: E731
    ink = lambda c='#9CE8FF', e=1.7: glow(c, e)  # noqa: E731

    def book():
        # the book he comes out of: it lies open and leans to the reader, and its middle is lit from below
        cover = worked('#1A0E48', '#3A2490', '#6448D0', '#B8A4FF', rough=0.35, coat=0.6, relief='fine', strength=0.2, wear=0.5, dirt=0.6, soot='#060418')
        gold = worked('#7A4410', '#F6BC50', '#FFDE8A', '#FFF8DC', metal=1, rough=0.14, coat=0.4, wear=0.8, dirt=0.55)
        leafy = K.noisy(K.mat('#FFF2D2', rough=0.7), [(0.3, '#F0D8A4'), (0.6, '#FFF6E0')], scale=1.4, detail=5, emit=0.1)
        edge = worked('#A8824C', '#E8CC94', '#FFE8BC', '#FFF6DC', rough=0.6, relief='brushed', strength=0.5, dirt=0.4)
        dark, lit = rig.material('dk', '#2C1C74', rough=0.4), ink('#6CD4FF', 1.3)

        def flat_():
            box(132, 80, 4, cover, at=(0, 0, 2), bevel=2)
            for sx in (-1, 1):
                for sy in (-1, 1):
                    box(15, 14, 5.4, gold, at=(sx * 60, sy * 34.6, 2.2), bevel=1.8)

                def page(u, v, sx=sx, top=0.0):
                    return (sx * (1.2 + 60 * u), -36 + 72 * v, 5 + 9 * math.sin(min(1, u * 1.25) * math.pi * 0.5) * (1 - 0.55 * u * u) + top), None
                K.surface(30, 8, page, leafy, wrap=False)
                for q in range(5):   # the leaves below it, seen at the edge
                    tube([page(i / 20, 0, top=-1.1 * q - 0.6)[0] for i in range(21)], 0.62, edge, res=2)
                    tube([(sx * 61.2, y, 9.0 - 1.1 * q - 0.6) for y in (-36, 36)], 0.62, edge, res=2)
                for k in range(6):
                    y = 26 - k * 10
                    rnd = random.Random(k * 7 + sx)
                    x, end = 9.0, 54 - (14 if k == 5 else rnd.uniform(0, 7))
                    pts = []
                    while x < end:
                        up = 2.6 * (1 if len(pts) % 2 else -1) * rnd.uniform(0.5, 1.2)
                        u = (x if sx > 0 else 61 - x) / 60
                        pp = page(max(0.05, min(0.97, u)), (y + up + 36) / 72)[0]
                        pts.append((pp[0], pp[1], pp[2] + 0.5))
                        x += 1.9
                    tube(pts, 0.75, lit if k in (1, 4) else dark, res=3)
            tube([(0, -37, 5.4), (0, 37, 5.4)], 2.2, ink('#D8F6FF', 2.2))
            K.loft([(0, -36, 6), (1, -44, 3), (-2, -50, -5), (1, -53, -13)], [2.6, 2.6, 2.8, 3.2], [0.5] * 4, worked('#5A1486', '#B050F0', '#DC98FF', '#FFFFFF', rough=0.3, coat=0.5), n=30, sides=8)
        turned(flat_, at=(0, 0, 24), rot=(33, 0, 0))

    def page_():
        m = K.vcol(rough=0.6, emit=0.35)
        K.loft([(-15, 0, 44), (-8, 3, 49), (2, 0, 50), (10, -3, 48), (17, 0, 53)], [20, 21, 21, 21, 20], [0.5] * 5, m, n=40, sides=12, power=6, normal=(0, 1, 0), colors=['#C8B4F0', '#FFF2D4', '#FFFAEC', '#F4E2F4', '#B8D8FF'])
        for k in range(4):
            turned(lambda k=k: script(20 + k, 20, rig.material('i', '#3A20A0', rough=0.4), 2.6, 0.5), at=(-11, -3.2, 60 - k * 7), rot=(0, -4, 0))
    LINES = {'scriptA': (4, 34, '#8CE4FF'), 'scriptB': (11, 28, '#C8A8FF'), 'scriptC': (23, 24, '#FFE6A0')}
    if want('book'):
        shot_('phantomquill', 'book', book, px=2.9)
    if want('page'):
        shot_('phantomquill', 'page', page_, px=3, line=0.8)
    for n, (seed, long, c) in LINES.items():
        if want(n):
            shot_('phantomquill', n, lambda: turned(lambda: script(seed, long, ink(c, 1.05), 8.4, 0.72), at=(0, 0, 60)), px=3.4, line=0, joint=(0, -60))

    def spark():
        extrude(B.star_points(7, 1.1, 4), 1.4, ink('#FFFFFF', 1.6), at=(0, 0, 60), bevel=0.3)
        ball(1.9, ink('#BFE8FF', 1.4), at=(0, 0, 60), detail=3)
    for n in ('starA', 'starB'):
        if want(n):
            shot_('phantomquill', n, spark, px=4, line=0, joint=(0, -60))


# ---------------------------------------------------------------- the mushroom king: mossy, whose house is a toadstool with a crown on it
CAP = (-17, 4, 60)


def toadstool(r, red, white, stem_, glow_=None, h=1.0):
    """A small one, standing on the origin."""
    smooth_lathe([(r * 0.42, 0), (r * 0.36, r * 0.5), (r * 0.3, r * 1.1 * h)], stem_)
    z = r * 1.05 * h
    smooth_lathe([(r * 0.3, z), (r * 0.94, z - r * 0.1), (r, z + r * 0.08), (r * 0.9, z + r * 0.4), (r * 0.6, z + r * 0.74), (r * 0.1, z + r * 0.88)], red)
    for a, t, q in ((-20, 40, 0.2), (28, 62, 0.17), (-62, 66, 0.15), (60, 30, 0.13), (5, 8, 0.15), (-160, 50, 0.2)):
        A, T = math.radians(a - 90), math.radians(t)
        ball(1, white, at=(r * 0.95 * math.sin(T) * math.cos(A), r * 0.95 * math.sin(T) * math.sin(A), z + r * 0.05 + r * 0.82 * math.cos(T)), scale=(r * q, r * q, r * 0.07), rot=(0, t, a - 90), detail=3)


def mushroomking():
    f = start(8)
    fc = Face()
    fc.blush = rig.material('blush', '#FF8E86', rough=0.6, emit='#FF6A5C', emit_strength=0.14)
    skin = worked('#B8895E', '#F6DDB6', '#FFF0D6', '#FFFFFF', rough=0.34, coat=0.55, relief='pebble', strength=0.12, wear=0.3, dirt=0.45, soot='#4A2814')
    pale = worked('#D8B088', '#FFF6E4', '#FFFFFF', '#FFFFFF', rough=0.36, coat=0.5, wear=0.2, dirt=0.35, soot='#6A4428')
    red = worked('#8E0A14', '#E8262A', '#FF5A48', '#FFB49A', rough=0.14, coat=1.0, relief='fine', strength=0.05, wear=0.35, dirt=0.4, soot='#4A0410')
    spot = worked('#D8C0A4', '#FFF8EC', '#FFFFFF', '#FFFFFF', rough=0.6, coat=0.2, relief='pebble', strength=0.3, wear=0.2, dirt=0.3)
    stem_ = worked('#B89468', '#F4E2C2', '#FFF4DE', '#FFFFFF', rough=0.5, coat=0.25, relief='brushed', strength=0.35, wear=0.4, dirt=0.6, soot='#4A3018')
    velvet = worked('#12380E', '#2F7A24', '#4FA436', '#A8E070', rough=0.85, coat=0, relief='fine', strength=0.5, wear=0.55, dirt=0.55, soot='#061A06')
    lining = worked('#5C0A1C', '#B01C34', '#D84452', '#FF9A98', rough=0.5, relief='fine', strength=0.2, wear=0.3, dirt=0.5)
    gold = worked('#7A4410', '#F6BC50', '#FFDE8A', '#FFF8DC', metal=1, rough=0.14, coat=0.4, wear=0.8, dirt=0.55)
    fur = worked('#B8B0A4', '#FFFDF6', '#FFFFFF', '#FFFFFF', rough=0.8, relief='fine', strength=0.4, wear=0.1, dirt=0.5, soot='#5A4A3C')
    fleck = rig.material('fleck', '#2A1A1E', rough=0.6)
    greens = [green(i) for i in range(3)]
    warm, spore = glow('#FFC24A', 1.5), glow('#8CFFD8', 1.5)
    iris = rig.gem('iris', '#2FA84C', glow=0.7)
    ruby, em = rig.gem('ruby', '#FF3048', glow=0.7), rig.gem('em', '#3CE08A', glow=0.8)
    cx, cy, cz = CAP

    with f.part('tail', (-40, 8, 12)):
        path = [(-24, 9, 9), (-46, 9, 8), (-60, 5, 13), (-67, -3, 24), (-62, -10, 32), (-54, -9, 31)]
        K.loft(path, [9, 8, 6, 4.6, 3.6, 2.4], [7, 6, 5, 4.4, 3.4, 2.4], skin, n=44, sides=20)
    with f.part('sceptre', (-62, -4, 30)):
        def sc():
            tube([(0, 0, -20), (0, 0, 32)], 1.7, gold, radii=[0.9, 1.1])
            ball(3, gold, at=(0, 0, -21), detail=4)
            for z in (-6, 6, 27):
                torus(2.6, 1.0, gold, at=(0, 0, z))
            for a in range(0, 360, 90):
                q = math.radians(a + 40)
                tube([(1.5 * math.cos(q), 1.5 * math.sin(q), 30), (6.4 * math.cos(q), 6.4 * math.sin(q), 35), (6.6 * math.cos(q), 6.6 * math.sin(q), 41)], 1.0, gold, radii=[1.2, 1, 0.4])
            lit = K.fresnel('#18B49C', '#F2FFF8', emit=0.9, rough=0.1, metal_=0.1, blend=0.45, mid='#5CF4CC')
            turned(lambda: toadstool(9.4, lit, glow('#F4FFF4', 1.2), pale, h=0.9), at=(0, 0, 33))
        turned(sc, at=(-61, -11, 31), rot=(0, -9, 0))
    # velvet of moss: it hangs from under the tower to the ground, and its hem is the king's fur
    def cl(u, v):
        a = math.tau * v
        fold = math.sin(v * math.tau * 11) * 1.9 * u ** 1.4 + math.sin(v * math.tau * 5 + 1) * 1.2 * u
        rx, ry = 27.5 + 17.5 * u ** 0.8 + fold, 26 + 6 * u ** 0.8 + fold
        return (-12 + rx * math.cos(a), 3 + ry * math.sin(a), 33 - 26 * u ** 1.25 + 0.8 * math.sin(v * math.tau * 11)), None

    def cloth(v0, v1):
        """The half before the tower, or the half behind it."""
        ob = K.surface(26, 120, lambda u, v: cl(u, v0 + (v1 - v0) * v), velvet, wrap=False)
        so = ob.modifiers.new('s', 'SOLIDIFY')
        so.thickness = 1.6 * U
        for i in range(29):
            v = v0 + (v1 - v0) * i / 28
            p = cl(1, v)[0]
            ball(1, fur, at=(p[0], p[1] - 0.4, p[2] - 0.4), scale=(3.6, 3.2, 3.2), detail=3)
            if i % 3 == 1:
                ball(1, fleck, at=(p[0] + 0.4 * math.cos(math.tau * v), p[1] - 3.2, p[2] - 0.6), scale=(0.9, 0.9, 1.7), detail=3)
        for u in (0.0, 0.8):
            tube([cl(u, v0 + (v1 - v0) * i / 60)[0] for i in range(61)], 1.5 if u == 0 else 0.9, gold, res=3)
    with f.part('cloakB', (-10, 0, 34)):
        cloth(0.0, 0.5)
    with f.part('body', (0, 0, 8)):
        K.loft([(-50, 5, 7), (-34, 2, 9), (-8, 0, 10), (18, 0, 11), (33, -1, 17), (39, -3, 25), (39.6, -3, 31)],
               [5, 8.5, 10, 11, 13, 12, 5], [7, 14, 18, 17, 14, 12, 5], skin, n=54, sides=30)
        ball(12.6, skin, at=(39.6, -3, 31), scale=(1, 1, 0.95))
        for i in range(17):
            a = math.pi * (1.02 + 0.98 * i / 16)
            ball(1, pale, at=(-6 + 45 * math.cos(a), 17 * math.sin(a) * 0.98, 3.4), scale=(4.8, 3.4, 3.4), detail=3)
        K.loft([(6, 2, 10), (27, 0, 13), (38, -2, 24), (40, -3, 38)], [13, 13, 12.5, 12], [12, 13, 13, 12], skin, n=30, sides=26)
        for i in range(4):
            x, z = 41 + 3.6 * math.sin(i * 0.9), 10 + i * 5.4
            ball(1, pale, at=(x, -8.6 - 1.4 * math.sin(i), z), scale=(8.4 - i * 0.5, 7, 3.3), rot=(0, -14, 20), detail=4)
    with f.part('collar', (38, -3, 28)):
        # a king's fur, with the dark tails in it, and a clasp
        def ruff():
            for i in range(22):
                a = math.tau * i / 22
                ball(1, fur, at=(17 * math.cos(a), 16 * math.sin(a), 0.8 * math.sin(i * 2.3)), scale=(4.8, 4.8, 4.6), detail=4)
            for i in range(11):
                a = math.tau * (i + 0.4) / 11
                ball(1, fleck, at=(20.8 * math.cos(a), 19.8 * math.sin(a), 0.6 - 1.4 * (i % 2)), scale=(1.0, 1.0, 2.0), detail=3)
        turned(ruff, at=(37, -3, 26), rot=(0, 16, 0))
        turned(lambda: set_gem(4.6, 4.6, ruby, gold, at=(0, 0, 0), claws=6), at=(43, -23.6, 21.6), rot=(12, 0, 16))
    for n, x0, x1, z1 in (('L', 34, 35, 80), ('R', 46, 61, 74)):
        rot = (4, -4 if n == 'L' else 5, 16)
        with f.part('neck' + n, (x0, -4, 48)):
            K.loft([(x0 + 1, -3, 43), (x0 - (3 if n == 'L' else -3), -4, 58), (x1, -6, z1 - 6)], [6.4, 4.6, 5.2], [6.4, 4.6, 5.2], skin, n=20, sides=20)

            def eye():
                ball(12.0, skin, at=(0, 3, 0))
                fc.eye(0, -5.4, -0.4, 9.2, 10.2, iris, 0.12)
                # each eye has a small cap of its own
                smooth_lathe([(11.6, 6.4), (13.6, 6.0), (14.0, 7.6), (12.2, 11.6), (8, 15.4), (3, 17.2), (0.1, 17.4)], red, at=(0, 1.4, 0))
                for a, t, q in ((-95, 52, 2.6), (-40, 40, 2.0), (-140, 38, 2.2), (-80, 14, 1.8), (-12, 66, 1.8), (-168, 68, 1.9)):
                    A, T = math.radians(a), math.radians(t)
                    ball(1, spot, at=(12.9 * math.sin(T) * math.cos(A), 1.4 + 12.9 * math.sin(T) * math.sin(A), 6.4 + 10.8 * math.cos(T)), scale=(q, q, 0.9), rot=(0, t, a), detail=3)
            turned(eye, at=(x1, -8, z1), rot=rot)
        with f.part('lid' + n, (x1, -14, z1 + 6)):
            turned(lambda: fc.lid(0, -5.6, -0.6, 9.4, 10.2, skin, w=1.7), at=(x1, -8, z1), rot=rot)
    with f.part('head', (38, -4, 30)):
        def face():
            ball(1, skin, scale=(19, 17, 15.5))
            ball(1, pale, at=(0, -5.5, -4.4), scale=(15.4, 13, 10))
            fc.smile(0, -18.4, -4.4, 5.4, 1.2)
            for s in (-1, 1):
                ball(1, fc.blush, at=(s * 12.6, -12.2, 1.4), scale=(3.4, 1.8, 2.2), rot=(0, 0, s * 30))
                ball(0.9, fc.ink, at=(s * 1.7, -17.4, 4.6), detail=3)
                # a moustache of moss, waxed
                K.loft([(0, -18.6, 1.2), (s * 5, -18.6, 0.6), (s * 10, -16.8, 0.4), (s * 14.4, -14.4, 4.4), (s * 13, -14.6, 7.0)], [2.0, 3.0, 2.4, 1.4, 0.3], [1.8, 2.4, 2, 1.2, 0.3], greens[1], n=30, sides=12)
            tuft([(-4, -15.5, -10), (0, -16.5, -11), (4, -15.5, -10), (-1.6, -15.5, -14.4), (2, -15.4, -14), (0.2, -14.6, -18)], greens, (2.8, 3.7), seed=21)
        turned(face, at=(40, -6, 42), rot=(0, 0, 18))
    with f.part('grin', (43, -22, 40)):
        turned(lambda: fc.grin(0, -18.6, -5.0, 5.8, 4.6), at=(40, -6, 42), rot=(0, 0, 18))
    with f.part('bodyShell', (6, 0, 16)):
        # the stem: a tower somebody lives in
        smooth_lathe([(27, 0), (27.4, 8), (24, 20), (20.6, 32), (19.6, 44), (20, 50)], stem_, at=(cx + 3, cy, 12))
        smooth_lathe([(20, 0), (25, -1.6), (27.4, -5), (26, -6), (20.4, -2)], pale, at=(cx + 2, cy, 54))
        for i in range(26):
            a = math.tau * i / 26
            ball(1, pale, at=(cx + 2 + 27 * math.cos(a), cy + 27 * math.sin(a), 48.4), scale=(3.0, 3.0, 2.0), detail=3)

        def window(w, h):
            pts = [(-w, 0), (w, 0), (w, h * 0.55), (w * 0.7, h * 0.86), (0, h), (-w * 0.7, h * 0.86), (-w, h * 0.55)]
            extrude(soft(pts, 1), 1.6, warm, bevel=0.3)
            tube([(x_, -0.6, z_) for x_, z_ in pts + [pts[0]]], 1.2, gold, res=3)
            tube([(0, -1.2, 0), (0, -1.2, h)], 0.6, gold)
            tube([(-w, -1.2, h * 0.5), (w, -1.2, h * 0.5)], 0.6, gold)
        for x, z, w, h, d in ((-13, 32, 3.8, 10, -32), (4, 33, 4.4, 11.4, 10)):
            q = 21.6
            turned(lambda w=w, h=h: window(w, h), at=(cx + 3 + q * math.sin(math.radians(d)), cy - q * math.cos(math.radians(d)), z), rot=(0, 0, d))
        # gills, lit from within
        gill = K.vcol(rough=0.6, emit=0.55)
        shades = K.ramp(['#FFB860', '#FFF0D0'], 10)
        K.surface(10, 480, lambda u, v: ((cx + (19 + 17.4 * u) * math.cos(math.tau * v), cy + (19 + 17.4 * u) * math.sin(math.tau * v), 57.4 - 3.4 * u + 1.2 * math.sin(math.tau * v * 60)),
                                         shades[min(9, int(u * 10))]), gill, caps=False)
    with f.part('bodyLid', (cx, 0, 56)):
        def cap():
            smooth_lathe([(36, -5.6), (39.4, -6.4), (41, -4), (40.6, 1), (37.4, 11), (31, 20), (22, 27), (11, 31.4), (0.1, 32.6)], red)
            for a, t, q in ((-92, 58, 6.6), (-52, 46, 4.8), (-128, 40, 5.2), (-24, 68, 5.6), (-150, 70, 5.4), (-70, 80, 3.6), (-112, 78, 3.2), (-72, 26, 4.0), (-168, 40, 4), (-8, 36, 3.8), (-38, 86, 2.8), (-136, 88, 2.6)):
                A, T = math.radians(a), math.radians(t)
                nx, ny, nz = math.sin(T) * math.cos(A), math.sin(T) * math.sin(A), math.cos(T)
                k = (abs(math.sin(T)) ** 2.3 + abs(math.cos(T)) ** 2.3) ** (-1 / 2.3)
                ball(1, spot, at=(40.4 * k * nx, 40.4 * k * ny, -1 + 33.4 * k * nz), scale=(q, q, 1.9), rot=(0, t * (0.9 if t > 70 else 1) - 4, a), detail=4)
        turned(cap, at=(cx, cy, cz), rot=(0, -5, 0))
    with f.part('crown', (cx - 3, 0, 90)):
        def crown():
            band = lambda u, v: (((13.2 + 2.2 * u) * math.cos(math.tau * v), (13.2 + 2.2 * u) * math.sin(math.tau * v), 6 * u + (0 if u < 0.6 else (u - 0.6) * 2.5 * 7.5 * abs(math.cos(math.pi * v * 6)) ** 1.5)), None)  # noqa: E731
            royal = worked('#C07C1C', '#FFCB58', '#FFE79A', '#FFFCE8', metal=0.75, rough=0.2, coat=0.6, wear=0.8, dirt=0.35)
            K.surface(12, 180, band, royal, caps=False)
            K.surface(12, 180, lambda u, v: (tuple(c * (0.93 if i < 2 else 1) for i, c in enumerate(band(u, v)[0])), None), royal, caps=False)
            torus(13.6, 1.7, gold, at=(0, 0, 0.6))
            ball(1, lining, at=(0, 0, 5), scale=(12, 12, 5.4))
            for i in range(6):
                a = math.tau * i / 6
                ball(2.0, spot, at=(16.0 * math.cos(a), 16.0 * math.sin(a), 14.8), detail=4)
            for i in range(12):
                a = math.tau * (i + 0.5) / 12
                turned(lambda i=i: L.jewel(2.0, 2.6, ruby if i % 2 else em, sides=6), at=(14.8 * math.cos(a), 14.8 * math.sin(a), 4.4))
        turned(crown, at=(cx - 3, cy, 89.6), rot=(4, -6, 0))
    with f.part('cloak', (-10, 0, 34)):
        cloth(0.49, 1.01)
        rnd = random.Random(4)
        for i in range(90):   # it is still growing
            u, v = rnd.uniform(0.02, 0.7), rnd.uniform(0.5, 1.0)
            p = cl(u, v)[0]
            ball(rnd.uniform(0.8, 1.7), greens[i % 3], at=(p[0], p[1] - 0.6, p[2] + 0.4), scale=(1.1, 0.8, 0.9), detail=2)
        for v in (0.61, 0.7, 0.79, 0.88):
            p = cl(0.52, v)[0]
            turned(lambda: toadstool(4.0, gold, spot, gold), at=(p[0], p[1] - 0.2, p[2] - 3.4), rot=(22, 0, math.degrees(math.tau * v) + 90))
    f.point('tip', (26, -5, 60))
    return f


def mushroomking_extra(only):
    want = lambda n: not only or n in only  # noqa: E731

    def mats():
        return (worked('#8E0A14', '#E8262A', '#FF5A48', '#FFB49A', rough=0.14, coat=1.0, wear=0.35, dirt=0.4, soot='#4A0410'), worked('#D8C0A4', '#FFF8EC', '#FFFFFF', '#FFFFFF', rough=0.6, wear=0.2, dirt=0.3),
                worked('#B89468', '#F4E2C2', '#FFF4DE', '#FFFFFF', rough=0.5, relief='brushed', strength=0.35, dirt=0.6, soot='#4A3018'))

    def spore(c, e):
        # a seed of light under a parasol of hairs
        ball(3.0, glow(c, e), at=(0, 0, 58), scale=(1, 1, 1.15), detail=4)
        tube([(0, 0, 60), (0.6, 0, 64)], 0.5, glow(c, e))
        for a in (-64, -34, 0, 34, 64):
            q = math.radians(a)
            tube([(0.6, 0, 64), (0.6 + 3 * math.sin(q), 0, 64 + 3.4 * math.cos(q)), (0.6 + 6.4 * math.sin(q), 0, 64 + 5.4 * math.cos(q))], 0.42, glow('#FFFFFF', 1.2), radii=[1, 1, 0.8])

    def mound():
        # forest floor: a hump of moss with roots, leaves and small stones in it
        g = [green(i) for i in range(3)]
        earth = worked('#24120A', '#5A3820', '#8A5C38', '#C89C6C', rough=0.9, relief='pebble', strength=0.6, wear=0.6, dirt=0.8)
        ball(1, earth, at=(0, 4, -2), scale=(66, 28, 14))
        ball(1, g[1], at=(0, 5, 0), scale=(62, 26, 14))
        rnd = random.Random(12)
        for i in range(230):
            a, q = rnd.uniform(-math.pi, 0), rnd.uniform(0.1, 1) ** 0.6
            x, y = 62 * q * math.cos(a), 5 + 26 * q * math.sin(a)
            ball(rnd.uniform(1.8, 4.2), g[i % 3], at=(x, y, 14 * math.sqrt(max(0, 1 - q * q))), scale=(1.15, 1, 0.8), detail=2)
        for x, z, r in ((-46, 1, 5), (52, 0, 4), (30, -3, 3.4)):
            ball(r, geode_stone(), at=(x, -22, z), scale=(1.2, 1, 0.8), detail=3)

    def small(r, h, tilt):
        a, b, c = mats()
        turned(lambda: toadstool(r, a, b, c, h=h), at=(0, 0, 0), rot=(0, tilt, 0))
    if want('spores'):
        for n, c in (('sporeA', '#7CFFD4'), ('sporeB', '#FFE27A'), ('sporeC', '#7CFFD4'), ('sporeD', '#FFE27A'), ('sporeE', '#B8FF9C')):
            shot_('mushroomking', n, lambda: spore(c, 1.1), px=3.4, line=0, joint=(0, -60))
    if want('mound'):
        shot_('mushroomking', 'mound', mound, px=2.9, up=20)
    if want('small'):
        shot_('mushroomking', 'smallA', lambda: small(12, 1.2, -6), px=3.4)
        shot_('mushroomking', 'smallB', lambda: small(9, 1.7, 9), px=3.4)


# ---------------------------------------------------------------- the star admiral: barnaby, with the sky on his back and a fleet of one
def sailor():
    return dict(
        navy=worked('#0A1238', '#1E3478', '#3452AC', '#86A8F0', rough=0.55, coat=0.2, relief='fine', strength=0.25, wear=0.5, dirt=0.5, soot='#040818'),
        gold=worked('#8A5214', '#FFC650', '#FFE490', '#FFFBE0', metal=0.95, rough=0.15, coat=0.5, wear=0.8, dirt=0.45),
        white=worked('#A8B0CC', '#FAFBFF', '#FFFFFF', '#FFFFFF', rough=0.6, coat=0.2, relief='fine', strength=0.2, wear=0.1, dirt=0.4, soot='#2A3050'),
        red=worked('#6E0C1C', '#D8283C', '#FF6068', '#FFC0B8', rough=0.4, coat=0.4, wear=0.3, dirt=0.4))


def little_ship():
    """A galleon the length of a hand, on a wave of its own. Middle of the hull at the origin, bow to the right."""
    m = sailor()
    hull = worked('#4A1E0C', '#B4602C', '#E09A5C', '#FFE0B0', rough=0.35, coat=0.6, wear=0.7, dirt=0.6)
    cloth_ = K.fresnel('#A8C4F4', '#FFFFFF', emit=0.35, rough=0.6, metal_=0, blend=0.5, mid='#F2F7FF')
    K.loft([(-12, 0, 3), (-8, 0, 0), (0, 0, -1), (8, 0, 0.4), (14, 0, 4.4)], [5.4, 6.4, 6.4, 5.4, 1], [4.4, 5.6, 6, 4.6, 0.6], hull, n=30, sides=18)
    box(9, 9, 6, hull, at=(-10.6, 0, 7), bevel=1)
    for z, x0, x1 in ((3.6, -13, 13), (10.2, -15.4, -6)):
        tube([(x0, -4.8, z + 0.6), ((x0 + x1) / 2, -5.6, z), (x1, -2.2 if z < 5 else -4.8, z + (2 if z < 5 else 0.4))], 0.9, m['gold'])
    for x in (-5, 0, 5):
        ball(1.1, glow('#FFD87A', 1.4), at=(x, -5.9, 1.2), detail=3)
    ball(1.8, glow('#FFD87A', 1.6), at=(-16, 0, 13), detail=3)
    tube([(-14.6, 0, 9), (-16, 0, 13)], 0.5, m['gold'])
    tube([(12, 0, 4.6), (20, 0, 9)], 0.8, hull)
    for x, h, w in ((-6, 26, 8.6), (4, 31, 9.4)):
        tube([(x, 0, 2), (x, 0, h)], 0.8, hull)
        for z0, z1, k in ((8, 18, 1), (19, h - 3, 0.72)):
            K.surface(10, 14, lambda u, v, x=x, w=w, k=k, z0=z0, z1=z1: ((x + 1 + 5.2 * k * math.sin(u * math.pi) * (1 - 0.3 * (2 * v - 1) ** 2) + (2 * v - 1) * w * k * 0.72, -1.4 - (2 * v - 1) * 2, z0 + (z1 - z0) * u), None),
                      cloth_, wrap=False).modifiers.new('s', 'SOLIDIFY').thickness = 0.5 * U
        star5(2.4, m['gold'], (x + 5, -3.4, 13.4), thick=0.8)
        K.loft([(x, 0, h - 0.4), (x - 4, 0, h + 1), (x - 8, 0, h - 0.6)], [1.8, 1.4, 0.2], [0.4] * 3, worked('#0E5A78', '#1FA8C4', '#5CD8E8', '#D0FBFF', rough=0.4, coat=0.4), n=14, sides=8)
    K.surface(8, 8, lambda u, v: ((8 + 10 * u * (1 - v) + 0.2, -0.6 + 1.4 * math.sin(u * 3) * (1 - v), 7 + 4 * u * (1 - v) + 17 * v * (1 - u * 0.4)), None), cloth_, wrap=False)
    # the wave it rides: light, with stars in it
    sea = K.vcol(rough=0.2, coat=0.6, emit=0.75)
    K.loft([(-24, -1, -3), (-15, -4, -5.6), (-3, -6, -4.6), (9, -6, -6.4), (18, -3, -2.6), (21, -2, 1.6), (18, -2, 3)], [0.3, 3, 4, 4, 2.6, 1.3, 0.2], [0.3, 3, 4, 4, 2.4, 1.3, 0.2], sea, n=60, sides=14,
           colors=['#3C5CF0', '#4C9CFF', '#7CE0FF', '#58B0FF', '#C8F6FF', '#FFFFFF'])
    for x, z, r in ((-19, -8.6, 1.6), (-9, -10, 2.0), (2, -10.4, 1.5), (12, -9.6, 1.8)):
        extrude(B.star_points(r * 1.7, r * 0.5, 4), 0.8, glow('#FFF6C8', 1.5), at=(x, -8, z), bevel=0.1)


def admiral():
    f = start(-22)
    fc = Face()
    m = sailor()
    navy, gold, white, red = m['navy'], m['gold'], m['white'], m['red']
    aqua = worked('#0E5A78', '#1FA8C4', '#5CD8E8', '#D0FBFF', rough=0.4, coat=0.4, wear=0.3, dirt=0.4)
    skin = hide('#7FA05A', '#33501E', '#C4E08C')
    cream = hide('#EDE2B0', '#A0904C', '#FFFCDC')
    nail = enamel('#FFF0D0', '#B4925A', '#FFFFFF', 0.3)
    iris = rig.gem('iris', '#2E8CF0', glow=0.7)
    lit = glow('#FFF2B0', 1.5)
    night_ = K.noisy(K.mat('#1C2C8C', rough=0.12, coat=1.0, metal=0.1), [(0.3, '#070C3C'), (0.46, '#1C38A4'), (0.58, '#4A44CC'), (0.7, '#2EA4EC'), (0.82, '#A8E8FF')], scale=1.0, detail=6, emit=0.34)
    C, RX, RY, RZ = (-7, 0, 38), 37, 28, 36

    def on(a, e, k=1.0):
        a, e = math.radians(a), math.radians(e)
        return (C[0] + RX * k * math.cos(e) * math.cos(a), C[1] + RY * k * math.cos(e) * math.sin(a), C[2] + RZ * k * math.sin(e))

    def leg(x, y, top=24):
        lathe([(6, 8), (8.4, 14), (8.8, top), (3, top + 5)], white, at=(x, y, 0))
        lathe([(0.5, 0), (10.0, 0.3), (10.6, 2.6), (9.2, 7), (8.6, 13), (9.8, 14.6), (8.4, 15.4)], navy, at=(x, y, 0))
        torus(9.7, 1.4, gold, at=(x, y, 14.4))
        ball(1, navy, at=(x + 4, y - 6, 3.6), scale=(6.4, 6.2, 4), detail=4)
        L.jewel(2.0, 2.4, lit, at=(x + 3, y - 9.6, 13.6), sides=5)
    with f.part('flag', (-34, 6, 72)):
        tube([(-32, 7, 58), (-34, 7, 104)], 1.7, gold, radii=[1.2, 0.9])
        ball(3.0, gold, at=(-34, 7, 105), detail=4)

        def fl(u, v):
            wave = math.sin(u * 5.4 + 0.4) * 3.0 * u
            cut = 7.0 * max(0, u - 0.72) / 0.28 * (1 - abs(2 * v - 1))
            return (-35 - 31 * u + cut * 1.2, 7 + wave * 1.4, 101 - 15 * v * (1 - 0.12 * u) + wave - 2 * u), None
        K.surface(26, 13, fl, aqua, wrap=False).modifiers.new('s', 'SOLIDIFY').thickness = 1.0 * U
        for v in (0, 1):
            tube([fl(i / 20, v)[0] for i in range(21)], 0.7, gold, res=2)
        star5(4.6, white, (-48, 1.6, 93), thick=1.4)
    with f.part('legB', (-28, 14, 22)):
        leg(-28, 15)
    with f.part('legA', (20, 14, 22)):
        leg(20, 16)
    with f.part('legC', (-27, -14, 22)):
        leg(-27, -13)
    with f.part('body', (-4, 0, 26)):
        # the shell: a globe of the heavens, in its brass ring
        ball(1, night_, at=C, scale=(RX, RY, RZ))
        ball(1, cream, at=(-7, 0, 21), scale=(37, 28, 17))
        rnd = random.Random(11)
        for i in range(70):
            a, e = rnd.uniform(-175, 5), rnd.uniform(4, 84)
            ball(rnd.uniform(0.3, 0.75), lit, at=on(a, e, 1.0), detail=2)
        for line in (((-150, 26), (-132, 42), (-112, 36), (-96, 50), (-70, 46), (-62, 28), (-96, 24), (-112, 36)), ((-46, 34), (-34, 52), (-52, 66), (-80, 68), (-20, 38))):
            for p, q in zip(line, line[1:]):
                tube([on(*p, 1.012), on((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 1.02), on(*q, 1.012)], 0.42, gold, res=2)
            for a, e in line:
                p = on(a, e, 1.02)
                extrude(B.star_points(3.4, 1.0, 4), 1.0, lit, at=p, rot=(-e * 0.8, 0, a + 90), bevel=0.2)
        tube([on(-128, e, 1.03) if e < 90 else on(52, 180 - e, 1.03) for e in range(6, 175, 8)], 1.7, gold)
        # the coat: navy cloth round him from the ring down, open in front, with its braid and its buttons
        def coat(u, v):
            a = math.radians(-8 - 186 * v)
            fold = math.sin(v * 24) * 1.0 * u
            k = 1.035 + 0.17 * u + 0.02 * fold
            return (C[0] + RX * k * math.cos(a) * 1.02, RY * k * math.sin(a) * 1.02, 40 - 24 * u - 3.5 * u * math.sin(v * math.pi) + 0.6 * fold), None
        K.surface(18, 110, coat, navy, wrap=False).modifiers.new('s', 'SOLIDIFY').thickness = 1.8 * U
        for u, w in ((0.985, 1.5), (0.84, 0.7)):
            tube([coat(u, i / 60)[0] for i in range(61)], w, gold, res=3)
        ring = [on(a, 4, 1.05) for a in range(0, 360, 6)]
        tube(ring, 2.5, gold, closed=True)
        for a in range(-170, 0, 17):
            ball(1.2, lit, at=on(a, 4, 1.13), detail=3)
        # a pocket with its flap, medals, and his star worked in gold thread
        at_ = lambda u, v, o=1.4: (lambda p: (p[0], p[1] - o, p[2]))(coat(u, v)[0])  # noqa: E731
        flap = [(0.34, 0.45), (0.34, 0.53), (0.34, 0.61), (0.52, 0.605), (0.6, 0.53), (0.52, 0.455)]
        tube([at_(*q) for q in flap], 0.95, gold, closed=True, smooth=False)
        ball(2.2, gold, at=at_(0.5, 0.53, 1.8), scale=(1, 0.6, 1), detail=4)
        for v in (0.74, 0.79, 0.84):
            for u in (0.3, 0.6):
                ball(2.0, gold, at=at_(u, v, 1.0), scale=(1, 0.7, 1), detail=4)
            tube([at_(0.3, v), at_(0.6, v)], 0.55, gold)
        for v, c in ((0.335, red), (0.385, aqua)):
            p, q = at_(0.2, v, 2.0), at_(0.5, v, 2.4)
            K.loft([p, ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2), q], [2.5, 2.5, 2.0], [0.6] * 3, c, n=8, sides=8)
            cyl(3.0, 1.4, gold, at=(q[0], q[1] - 0.6, q[2] - 2.6), rot=(90, 0, 0), bevel=0.5)
            star5(2.2, white, (q[0], q[1] - 1.8, q[2] - 2.6), thick=0.8)
        # the gate his head comes out of
        torus(13, 2.8, gold, at=(33, -3, 33), rot=(0, 82, 0))
        ball(1, rig.material('hollow', '#0C1030', rough=0.8), at=(31.6, -3, 33), scale=(3.4, 12.4, 12.4))
        ball(1, skin, at=(-47, 2, 23), scale=(8, 4, 4), rot=(0, 20, 0))
    if sys.argv[1] == 'still':     # only its place in the order: the portrait is laid together from finished pictures
        with f.part('shipA', (0, 0, 60)):
            little_ship()
    face_at = dict(at=(51, -13, 53), rot=(3, 0, 46))
    big = 1.16
    with f.part('neck', (30, -4, 31)):
        tube([(27, -3, 32), (39, -7, 34), (49, -12, 44)], 8.8, skin, radii=[1.05, 1, 0.95])
        # stiff collar, white stock
        turned(lambda: (smooth_lathe([(11.6, -5), (12.4, 0), (14.4, 7), (13.4, 7.4), (11, 1)], navy), torus(14, 1.3, gold, at=(0, 0, 7)), torus(11.8, 1.5, gold, at=(0, 0, -5))), at=(40, -7.4, 34), rot=(0, 50, 14))
        for i, (x, y, z, r) in enumerate(((52, -21, 34, 5.6), (53, -22, 28, 5.0), (52, -22, 22.6, 4.0))):
            ball(1, white, at=(x, y, z), scale=(r * 1.1, 2.6, r * 0.72), rot=(0, 0, 40), detail=4)
        star5(3.4, gold, (53.6, -25.6, 33.4), rot=(0, 0, 40), thick=1.8)
    with f.part('head', (45, -10, 42)):
        def head():
            ball(1, skin, at=(0, 0, 3), scale=(18.4, 17, 16.4))
            ball(1, skin, at=(0, -9.4, -5.6), scale=(14, 12, 9.4))
            ball(1, cream, at=(0, -8.6, -8.6), scale=(13.2, 11.4, 7.4))
            for x in (-2.6, 2.6):
                ball(1, fc.ink, at=(x, -20.4, -0.6), scale=(1.0, 0.8, 0.8), detail=3)
            fc.smile(0, -20.4, -9.4, 5.0, 1.0)
            for x in (-7.8, 7.8):
                fc.eye(x, -14.6, 7.4, 7.6, 9.2, iris, look=0.12 * (1 if x < 0 else -0.2))
                ball(1, skin, at=(x, -14.4, 14.8), scale=(8.6, 6.0, 4.0))
                s = 1 if x > 0 else -1
                # brows like bow waves, whiskers like spray
                K.loft([(x - s * 5.4, -18.6, 19.4), (x, -20.2, 21.6), (x + s * 6, -18.2, 19.8), (x + s * 9.8, -15, 20.6)], [1.4, 2.6, 2.4, 0.3], [1.4, 2.2, 2, 0.3], white, n=24, sides=12)
                K.loft([(s * 0.6, -21.6, -3.6), (s * 5, -21.8, -4.4), (s * 11, -17.6, -5.4), (s * 17, -11.6, -1.6), (s * 18.4, -10, 3.4)], [2.4, 3.6, 3.6, 2.4, 0.3], [2, 2.8, 2.8, 2, 0.3], white, n=32, sides=14)
                K.loft([(s * 12, -14, -6), (s * 17, -7, -4), (s * 19, -2, 3), (s * 19.4, 0, 9)], [2.4, 4.4, 4.2, 1.8], [2, 3.2, 3, 1.6], white, n=24, sides=14)
                ball(1, fc.blush, at=(s * 12.4, -14.8, -0.2), scale=(2.8, 1.4, 1.9))
        L.group(L.collect(head), **face_at).scale = (big,) * 3
    with f.part('lids', (52, -20, 68)):
        L.group(L.collect(lambda: [fc.lid(x, -14.6, 7.4, 7.6, 9.2, skin, w=1.5) for x in (-7.8, 7.8)]), **face_at).scale = (big,) * 3
    with f.part('grin', (58, -28, 44)):
        L.group(L.collect(lambda: fc.grin(0, -20.8, -9.6, 6.0, 5.2)), **face_at).scale = (big,) * 3
    with f.part('hat', (49, -8, 72)):
        def hat():
            top = soft([(-29, -5), (-26, 5), (-15, 14), (0, 19), (15, 14), (26, 5), (29, -5), (15, -2.4), (0, -1), (-15, -2.4)], 2)
            extrude(top, 13, navy, bevel=3)
            for y in (-7.2, 7.2):
                tube([(x, y, z) for x, z in top], 1.5, gold, closed=True, res=3)
            for i in range(15):     # white down along the brim
                k = -1 + 2 * i / 14
                ball(1, white, at=(24 * k, 0, 18.4 - 13.6 * abs(k) ** 1.9), scale=(3.4, 5.6, 3.2), detail=3)
            turned(lambda: (torus(5.4, 1.5, white, rot=(90, 0, 0)), ball(1, aqua, scale=(4.8, 1.6, 4.8))), at=(0, -8.2, 8))
            star5(4.4, gold, (0, -10.6, 8), thick=2)
            K.loft([(4, -8, 13), (10, -9, 23), (19, -8, 29), (28, -6, 26)], [2.6, 5.6, 5.4, 0.6], [1.6, 2.4, 2.2, 0.4], white, n=34, sides=14, cross=lambda u, a: (1 + 0.1 * math.sin(u * 50), 1))
        turned(hat, at=(49, -9, 77.5), rot=(-10, -4, 46))
    with f.part('armR', (22, -18, 24)):
        limb(navy, [(20, -18, 30), (31, -27, 23), (41, -28, 29)], 7.6)
        turned(lambda: (smooth_lathe([(8.2, -4), (9.8, 0), (10, 5), (8.4, 5.4)], navy), torus(9.6, 1.4, gold, at=(0, 0, -1.4)), torus(9.8, 1.0, gold, at=(0, 0, 3.6)), torus(7.8, 2.0, white, at=(0, 0, 6))), at=(37, -27.6, 26.4), rot=(0, 56, -4))
    hold_ = (46, -30, 31)
    with f.part('anchor', hold_):
        def anchor():
            shine = worked('#A0A8C4', '#F0F4FF', '#FFFFFF', '#FFFFFF', metal=0.7, rough=0.14, coat=0.5, wear=0.6, dirt=0.4)
            torus(4.4, 1.6, gold, at=(0, 0, 12.6), rot=(90, 0, 0))
            tube([(0, 0, 9), (0, 0, -30)], 2.7, gold, radii=[0.9, 1.0, 1.25])
            tube([(-10, 0, 4.4), (10, 0, 4.4)], 1.9, gold)
            for x in (-10.4, 10.4):
                ball(2.8, gold, at=(x, 0, 4.4), detail=4)
            K.loft([(-19, 0, -13), (-15, 0, -24), (0, 0, -32), (15, 0, -24), (19, 0, -13)], [1.8, 3.6, 5.4, 3.6, 1.8], [1.8, 3.2, 4.4, 3.2, 1.8], gold, n=50, sides=16, normal=(0, -1, 0))
            for s in (-1, 1):
                turned(lambda: leaf([(0, 9), (6.6, -4.6), (0, -1.6), (-6.6, -4.6)], [(0, 0)], shine, 4), at=(s * 19, 0, -11), rot=(0, s * 14, 0))
            set_gem(4.4, 4.4, rig.gem('sap', '#3C9CFF', glow=0.9), gold, at=(0, -5.2, -29), claws=5)
            star5(3.4, lit, (0, -3.4, -9), thick=1.6)
        turned(anchor, at=hold_, rot=(0, -9, 22))
    with f.part('hand', hold_):
        ball(1, white, at=(46, -31, 31), scale=(8.0, 7.6, 7.6))
        for i in range(3):
            ball(1, white, at=(48.8 + i * 0.4, -36.4, 35.6 - i * 4.4), scale=(3.8, 3.4, 2.5), detail=4)
    with f.part('epaulette', (17, -22, 42)):
        def ep():
            ball(1, gold, scale=(11.4, 9.4, 4.2))
            torus(1, 0.16, gold, scale=(11, 9, 9))
            star5(4.6, lit, (0, -1.4, 4.4), rot=(-90, 0, 0), thick=1.6)
            for i in range(15):
                a = math.radians(-200 + 220 * i / 14)
                x, y = 11 * math.cos(a), 9 * math.sin(a)
                tube([(x, y, -0.6), (x * 1.1, y * 1.12, -5), (x * 1.12, y * 1.14, -10.6 + 0.8 * (i % 2))], 1.15, gold, radii=[0.9, 1, 1.15], res=3)
        turned(ep, at=(17, -22.6, 41), rot=(34, 8, 10))
    f.point('tip', (58, -30, 12))
    return f


def admiral_extra(only):
    want = lambda n: not only or n in only  # noqa: E731
    for n in ('shipA', 'shipB'):
        if want(n):
            def ship(way=1 if n == 'shipA' else -1):   # there and back: a part cannot be drawn mirrored
                turned(little_ship, at=(0, 0, 60), rot=(0, 0, -14 * way)).scale = (way, 1, 1)
            shot_('admiral', n, ship, px=3.6, line=0.9, quality=74, joint=(0, -60))

    def star():
        extrude(B.star_points(7.4, 1.6, 4), 1.4, glow('#FFE68C', 1.4), at=(0, 0, 60), bevel=0.3)
        ball(2.0, glow('#FFFFFF', 1.4), at=(0, -0.6, 60), detail=3)
    for n in ('starA', 'starB', 'starC'):
        if want(n):
            shot_('admiral', n, star, px=4, line=0, joint=(0, -60))


# ---------------------------------------------------------------- the lighthouse keeper: barnaby, with the lamp itself for a hat
def gull(up=None):
    """Middle of the body at the origin, looking right. `up`: wings high (1), low (-1), or folded (None)."""
    w = worked('#A8B4CC', '#FAFCFF', '#FFFFFF', '#FFFFFF', rough=0.5, coat=0.2, wear=0.1, dirt=0.3, soot='#38405C')
    g = worked('#4C5C80', '#8CA0C4', '#B4C4E0', '#F0F6FF', rough=0.5, coat=0.2, wear=0.2, dirt=0.3)
    ink = rig.material('gink', '#141A2C', rough=0.3)
    y = enamel('#FFB42E', '#B8640C', '#FFE28A', 0.25)
    K.loft([(-14, 0, -1.4), (-7, 0, -0.6), (0, 0, 0), (6, 0, 2.6), (9, 0, 6)], [0.8, 4.4, 6, 5, 3.6], [1.4, 4.2, 5.6, 4.6, 3.6], w, n=30, sides=18)
    ball(5.2, w, at=(9.4, 0, 7.6))
    K.loft([(13, 0, 7.4), (17, 0, 7.0), (20, 0, 5.4)], [2.0, 1.5, 0.3], [1.9, 1.3, 0.3], y, n=14, sides=10)
    ball(1.35, ink, at=(11.2, -4.6, 8.8), detail=3)
    ball(0.45, glow('#FFFFFF', 1.4), at=(11.6, -5.8, 9.4), detail=2)
    for i in (-1, 0, 1):
        K.loft([(-12, i * 1.6, -1), (-20, i * 3, -1.6 + i)], [1.6, 1.2], [0.6, 0.4], w, n=8, sides=8)
    if up is None:
        K.loft([(5, -4.6, 2), (-3, -6, 1.2), (-12, -4.6, -0.6), (-19, -2, -1.4)], [3.2, 4.6, 3.0, 0.4], [1.4, 1.8, 1.4, 0.3], g, n=24, sides=12)
        K.loft([(-13, -4.4, -1.2), (-18, -2.6, -1.8), (-23, -1, -1.8)], [2.0, 1.5, 0.3], [1.2, 1, 0.3], ink, n=10, sides=8)
        for x in (-1, 3):
            tube([(x, -1.6, -5), (x, -1.6, -10), (x + 2.6, -2.6, -10.4)], 0.6, y)
        return
    for s in (-1, 1):
        tip_ = (-8 + 3 * s, s * -9, 21 if up > 0 else -13)
        mid = (0 + 3 * s, s * -9, 13 if up > 0 else 1)
        K.loft([(3, s * -3, 2.6), mid, tip_], [5.4, 4.8, 1.6], [1.2, 1, 0.5], g if s > 0 else w, n=24, sides=12)
        K.loft([tuple(a + (b - a) * 0.72 for a, b in zip(mid, tip_)), tuple(a + (b - a) * 1.32 for a, b in zip(mid, tip_))], [2.8, 0.4], [0.9, 0.3], ink, n=10, sides=8)


def lighthouse():
    f = start(-22)
    fc = Face()
    gold = sailor()['gold']
    oil = worked('#A04E02', '#FFA60A', '#FFC83A', '#FFEFA0', rough=0.22, coat=0.9, relief='fine', strength=0.08, wear=0.35, dirt=0.45, soot='#5A2A04')
    rope = worked('#8A5C30', '#F0D4A0', '#FFECC8', '#FFFFFF', rough=0.8, relief='brushed', strength=0.6, wear=0.4, dirt=0.6, soot='#4A2C14')
    white = worked('#A8B0CC', '#FAFBFF', '#FFFFFF', '#FFFFFF', rough=0.45, coat=0.4, relief='fine', strength=0.15, wear=0.1, dirt=0.4, soot='#2A3050')
    red = worked('#780A16', '#E22A30', '#FF625A', '#FFC4B4', rough=0.16, coat=1.0, wear=0.35, dirt=0.4, soot='#3C040C')
    boot = worked('#0C3040', '#1C6C84', '#3CA4B8', '#B0F0F8', rough=0.2, coat=0.9, wear=0.4, dirt=0.4)
    skin = hide('#7FA05A', '#33501E', '#C4E08C')
    cream = hide('#EDE2B0', '#A0904C', '#FFFCDC')
    iris = rig.gem('iris', '#2E8CF0', glow=0.7)
    lit = glow('#FFF2B0', 1.5)
    deep = K.noisy(K.mat('#0E6C84', rough=0.12, coat=1.0, metal=0.05), [(0.3, '#06384C'), (0.46, '#0E7488'), (0.6, '#1CA8A8'), (0.74, '#5CE0CC'), (0.86, '#D8FFF0')], scale=0.9, detail=5, emit=0.14)
    C, RX, RY, RZ = (-7, 0, 38), 37, 28, 36

    def on(a, e, k=1.0):
        a, e = math.radians(a), math.radians(e)
        return (C[0] + RX * k * math.cos(e) * math.cos(a), C[1] + RY * k * math.cos(e) * math.sin(a), C[2] + RZ * k * math.sin(e))

    def twine(pts, r, closed=False):
        """A rope: two strands about each other."""
        n = len(pts)
        for s in (0, math.pi):
            tube([(x + r * 0.55 * math.cos(i * 1.15 + s), y + r * 0.3 * math.sin(i * 1.15 + s), z + r * 0.55 * math.sin(i * 1.15 + s)) for i, (x, y, z) in enumerate(pts)], r * 0.72, rope, closed=closed, res=2)
        return n

    def leg(x, y):
        lathe([(8.6, 12), (9.0, 24), (3, 29)], oil, at=(x, y, 0))
        lathe([(0.5, 0), (10.0, 0.3), (10.6, 2.6), (9.2, 7), (8.8, 13), (10.2, 14.6), (8.6, 15.6)], boot, at=(x, y, 0))
        torus(9.8, 1.3, white, at=(x, y, 14.4))
        ball(1, boot, at=(x + 4, y - 6, 3.6), scale=(6.6, 6.4, 4.2), detail=4)
    with f.part('legB', (-28, 14, 22)):
        leg(-28, 15)
    with f.part('legA', (20, 14, 22)):
        leg(20, 16)
    with f.part('legC', (-27, -14, 22)):
        leg(-27, -13)
    with f.part('body', (-4, 0, 26)):
        # the shell: deep water, with a net over it and glass floats in the net
        ball(1, deep, at=C, scale=(RX, RY, RZ))
        ball(1, cream, at=(-7, 0, 21), scale=(37, 28, 17))
        for d in (-1, 1):
            for a0 in range(-240, 80, 34):
                pts = [(a0 + d * 0.78 * e, e) for e in range(4, 80, 5)]
                tube([on(a, e, 1.015) for a, e in pts], 0.85, rope, res=2)
        for a, e, r, c in ((-118, 30, 6.4, '#4CE0FF'), (-66, 47, 5.4, '#7CFFB8'), (-140, 58, 4.8, '#FFC84C'), (-38, 24, 4.4, '#FF8C6C'), (-92, 66, 4.0, '#4CE0FF')):
            p = on(a, e, 1.08)
            ball(r, rig.gem('float' + c[1:], c, glow=0.65), at=p)
            q = math.radians(a)
            torus(r, 0.75, rope, at=p, rot=(90, 0, a + 90))
            torus(r, 0.75, rope, at=p, rot=(0, 0, 0))
            del q
        # a star of the sea that has come along
        extrude(soft(B.star_points(6.4, 2.9, 5), 2), 2.4, worked('#A83414', '#FF7A3C', '#FFA868', '#FFE0B8', rough=0.6, relief='pebble', strength=0.4, wear=0.4), at=on(-88, 18, 1.05), rot=(-8, 12, 2), bevel=1)

        def coat(u, v):
            a = math.radians(-8 - 186 * v)
            fold = math.sin(v * 24) * 1.0 * u
            k = 1.035 + 0.17 * u + 0.02 * fold
            return (C[0] + RX * k * math.cos(a) * 1.02, RY * k * math.sin(a) * 1.02, 40 - 24 * u - 3.5 * u * math.sin(v * math.pi) + 0.6 * fold), None
        K.surface(18, 110, coat, oil, wrap=False).modifiers.new('s', 'SOLIDIFY').thickness = 1.8 * U
        twine([coat(0.985, i / 110)[0] for i in range(111)], 1.9)
        twine([on(a, 4, 1.05) for a in range(0, 360, 3)], 2.9, closed=True)
        at_ = lambda u, v, o=1.4: (lambda p: (p[0], p[1] - o, p[2]))(coat(u, v)[0])  # noqa: E731
        for v0, v1 in ((0.4, 0.54), (0.7, 0.84)):     # pockets with a flap, a toggle in the middle of each
            flap = [(0.36, v0), (0.36, v1), (0.56, v1), (0.64, (v0 + v1) / 2), (0.56, v0)]
            K.surface(8, 12, lambda u, v, v0=v0, v1=v1: (at_(0.36 + 0.24 * u, v0 + (v1 - v0) * v, 1.0), None), oil, wrap=False).modifiers.new('s', 'SOLIDIFY').thickness = 1.4 * U
            tube([at_(*q, 1.8) for q in flap], 0.8, white, closed=True, smooth=False)
            p = at_(0.55, (v0 + v1) / 2, 3)
            tube([(p[0] - 3.2, p[1], p[2]), (p[0] + 3.2, p[1], p[2])], 1.5, boot)
        # one coil of rope over his flank
        for r in (6.6, 4.9, 3.2):
            p = at_(0.55, 0.62, 2.4)
            torus(r, 1.05, rope, at=p, rot=(90, 0, -8))
        twine([on(82 + 0, 0, 0)] and [(33 + 0.6 * math.sin(i), -3 + 13 * math.cos(math.tau * i / 40), 33 + 13 * math.sin(math.tau * i / 40)) for i in range(40)], 3.0, closed=True)
        ball(1, rig.material('hollow', '#0C2030', rough=0.8), at=(31.6, -3, 33), scale=(3.4, 12.4, 12.4))
        ball(1, skin, at=(-47, 2, 23), scale=(8, 4, 4), rot=(0, 20, 0))
    with f.part('gull', (-28, -2, 71)):
        turned(gull, at=(-29, -4, 81), rot=(0, -8, -14))
    if sys.argv[1] in ('still', 'quick'):
        with f.part('flyA', (0, 0, 60)):
            turned(lambda: gull(1), at=(0, 0, 60) if sys.argv[1] == 'still' else (-2, 0, 122), rot=(0, -8, -12))
    face_at = dict(at=(51, -13, 53), rot=(3, 0, 46))
    big = 1.16
    with f.part('neck', (30, -4, 31)):
        tube([(27, -3, 32), (39, -7, 34), (49, -12, 44)], 8.8, skin, radii=[1.05, 1, 0.95])
        turned(lambda: (smooth_lathe([(11.6, -5), (12.8, 0), (15.6, 7), (14.4, 7.6), (11, 1)], oil), torus(15, 1.5, rope, at=(0, 0, 7)), torus(11.8, 1.5, rope, at=(0, 0, -5))), at=(40, -7.4, 34), rot=(0, 50, 14))
    with f.part('head', (45, -10, 42), under=('hat',)):
        def head():
            ball(1, skin, at=(0, 0, 3), scale=(18.4, 17, 16.4))
            ball(1, skin, at=(0, -9.4, -5.6), scale=(14, 12, 9.4))
            for x in (-2.6, 2.6):
                ball(1, fc.ink, at=(x, -20.8, -0.2), scale=(1.0, 0.8, 0.8), detail=3)
            # a keeper's beard, in locks like surf over one soft mass
            surf = K.fresnel('#DCE6F8', '#FFFFFF', emit=0.3, rough=0.6, metal_=0, blend=0.4, mid='#F6F9FF')
            K.loft([(0, -10, -3), (0, -13, -11), (0, -14, -18), (0, -15, -23)], [16.5, 14.6, 9.6, 2.6], [7, 7.6, 5.6, 2], surf, n=24, sides=28)
            for row_, (n, z, y, L_, r) in enumerate(((9, -9, -14, 13, 3.8), (7, -8, -17.6, 10, 3.6), (5, -7.4, -19.6, 6.4, 3.0))):
                for i in range(n):
                    k = -1 + 2 * i / (n - 1)
                    x0 = 15.5 * k * (1 - 0.14 * row_)
                    y0 = y + 9 * k * k
                    K.loft([(x0, y0, z + 7 * k * k), (x0 * 0.92, y0 - 1.6, z - L_ * 0.45 + 5 * k * k), (x0 * 0.6 + 1.2 * math.sin(i * 2), y0 - 0.6, z - L_ * (1 - 0.35 * k * k)), (x0 * 0.5 + 2.4 * math.sin(i * 2), y0 - 1.8, z - L_ * (1.12 - 0.35 * k * k))],
                           [r, r * 1.2, r * 0.8, 0.4], [r * 0.6, r * 0.7, r * 0.5, 0.3], surf, n=20, sides=10)
            fc.smile(0, -23.4, -8.4, 4.0, 1.0)
            for x in (-7.8, 7.8):
                fc.eye(x, -14.6, 7.4, 7.6, 9.2, iris, look=0.12 * (1 if x < 0 else -0.2))
                ball(1, skin, at=(x, -14.4, 14.8), scale=(8.6, 6.0, 4.0))
                s = 1 if x > 0 else -1
                K.loft([(x - s * 5.4, -18.6, 18.6), (x, -20.2, 21.4), (x + s * 6, -18.2, 19.8), (x + s * 9.8, -15, 17.6)], [1.6, 2.8, 2.6, 0.4], [1.4, 2.2, 2, 0.3], white, n=24, sides=12)
                K.loft([(s * 0.4, -22.2, -3.4), (s * 5, -23, -4.0), (s * 11, -18.6, -5.4), (s * 16.6, -12.6, -3.6), (s * 18, -11, 0.4)], [2.6, 3.8, 3.6, 2.2, 0.3], [2, 2.8, 2.8, 2, 0.3], surf, n=32, sides=14)
                ball(1, fc.blush, at=(s * 12.6, -14.8, 0.6), scale=(3.0, 1.4, 2.0))
        L.group(L.collect(head), **face_at).scale = (big,) * 3
    with f.part('lids', (52, -20, 68)):
        L.group(L.collect(lambda: [fc.lid(x, -14.6, 7.4, 7.6, 9.2, skin, w=1.5) for x in (-7.8, 7.8)]), **face_at).scale = (big,) * 3
    with f.part('grin', (58, -28, 44)):
        L.group(L.collect(lambda: fc.grin(0, -23.8, -8.6, 5.0, 4.6)), **face_at).scale = (big,) * 3
    with f.part('hat', (49, -8, 72)):
        def lamp():
            # a sou'wester that has become a tower: brim, stripes, gallery, lamp room, dome
            smooth_lathe([(16, 1), (25, -3.4), (26.6, -2.6), (24, 0.6), (17.4, 3.6)], oil)
            torus(25.6, 1.1, rope, at=(0, 0, -2.8))
            for i, m_ in enumerate((white, red, white, red)):
                z, r = 2 + 4.6 * i, 17.4 - 1.2 * i
                smooth_lathe([(r - 0.4, z), (r, z + 0.4), (r - 1.0, z + 4.2), (r - 1.4, z + 4.7)], m_)
            smooth_lathe([(12, 20), (17.4, 21), (17.8, 22.6), (12, 23)], gold)
            for i in range(14):
                a = math.tau * i / 14
                tube([(16.6 * math.cos(a), 16.6 * math.sin(a), 22), (16.6 * math.cos(a), 16.6 * math.sin(a), 28)], 0.55, gold, res=2)
            for z in (25.4, 28.2):
                torus(16.6, 0.6, gold, at=(0, 0, z))
            core = K.fresnel('#FFB01E', '#FFFFFF', emit=1.7, rough=0.1, metal_=0, blend=0.5, mid='#FFE68A')
            smooth_lathe([(5, 23), (10.6, 26), (11.6, 31.5), (10.6, 37), (5, 40)], core)
            for z in (26.6, 29, 31.5, 34, 36.4):
                torus(11.6 - 0.05 * (z - 31.5) ** 2, 0.55, glow('#FFFFFF', 1.7), at=(0, 0, z))
            for i in range(8):
                a = math.tau * (i + 0.5) / 8
                tube([(12.6 * math.cos(a), 12.6 * math.sin(a), 23), (12.6 * math.cos(a), 12.6 * math.sin(a), 40)], 0.75, gold, res=2)
            smooth_lathe([(15.6, 38.6), (16, 40.2), (13.6, 43.6), (8, 48), (2.4, 50.4), (0.1, 50.8)], red)
            torus(15.4, 1.0, gold, at=(0, 0, 39.4))
            ball(2.8, gold, at=(0, 0, 52.4), detail=4)
            tube([(0, 0, 53), (0, 0, 59)], 0.6, gold, radii=[1, 0.4])
        turned(lamp, at=(49, -9, 72.5), rot=(-7, -3, 46)).scale = (0.94,) * 3
    with f.part('armR', (22, -18, 24)):
        limb(oil, [(20, -18, 30), (31, -27, 23), (41, -28, 29)], 7.6)
        turned(lambda: (smooth_lathe([(8.2, -4), (9.8, 0), (10, 5), (8.4, 5.4)], oil), torus(9.8, 1.3, rope, at=(0, 0, 4))), at=(37, -27.6, 26.4), rot=(0, 56, -4))
    hold_ = (46, -30, 31)
    with f.part('bell', hold_):
        def bell():
            shine = worked('#7A4410', '#F6B440', '#FFE08A', '#FFFBE0', metal=0.95, rough=0.12, coat=0.6, relief='pebble', strength=0.04, wear=0.8, dirt=0.5)
            for i in range(3):
                ball(2.6 - 0.2 * i, rope, at=(0, 0, 13.4 - 3.4 * i), scale=(1.1, 1.1, 0.8), detail=4)
            torus(4.2, 1.5, gold, at=(0, 0, -2), rot=(90, 0, 0))
            smooth_lathe([(0.1, -5), (6, -5.6), (9.6, -9), (11, -15), (12.4, -22), (16.4, -28.6), (17.6, -31.6), (16.6, -33), (13, -31), (9, -20)], shine)
            for z, r in ((-12.4, 10.8), (-26.2, 15.0), (-30.8, 17.6)):
                torus(r, 0.9, gold, at=(0, 0, z))
            star5(4.6, white, (0, -12.4, -19.4), rot=(-10, 0, 0), thick=1.6)
            ball(4.2, gold, at=(0, 0, -34), detail=4)
        turned(bell, at=hold_, rot=(0, -9, 22))
    with f.part('hand', hold_):
        ball(1, skin, at=(46, -31, 31), scale=(8.0, 7.6, 7.6))
        for i in range(3):
            ball(1, skin, at=(48.8 + i * 0.4, -36.4, 35.6 - i * 4.4), scale=(3.8, 3.4, 2.5), detail=4)
    f.point('tip', (58, -30, 12))
    return f


def lighthouse_extra(only):
    want = lambda n: not only or n in only  # noqa: E731
    for n, up in (('flyA', 1), ('flyB', -1)):
        if want(n):
            shot_('lighthouse', n, lambda up=up: turned(lambda: gull(up), at=(0, 0, 60), rot=(0, -8, -12)), px=3.4, line=0.9, quality=74, joint=(0, -60))
    for n, way in (('beamR', 1), ('beamL', -1)):
        if want(n):     # light in the air, painted: a cone that fades to its end and to its sides
            import numpy as np
            W, H, px = 92, 84, 1.8
            x, y = np.meshgrid((np.arange(int(W * px)) + 0.5) / px, (np.arange(int(H * px)) + 0.5) / px - H / 2)
            wide = 6.4 + 0.38 * x
            e = np.abs(y) / wide
            a = np.clip(1 - e, 0, 1) ** 0.8 * (0.35 + 0.65 * np.clip(1 - e * 2.2, 0, 1)) * (1 - x / W) ** 0.95 * np.clip(x / 3, 0, 1)
            rgb = np.stack([np.full_like(a, 255), 236 + 14 * (1 - x / W), 150 + 90 * (1 - x / W) * np.clip(1 - e, 0, 1)], -1)
            im = Image.fromarray(np.dstack([rgb, 255 * a]).clip(0, 255).astype('uint8'), 'RGBA')
            if way < 0:
                im = im.transpose(Image.FLIP_LEFT_RIGHT)
            B.save(im, f'buddy/lighthouse_{n}', 70)
            paths = os.path.join(rig.ROOT, 'art', 'buddyskin_b.json')
            have = json.load(open(paths))
            hat = have['lighthouse_hat']['box']     # it starts in the lamp
            lx, ly = round(hat[0] + hat[2] / 2, 1), round(hat[1] + hat[3] * 0.36, 1)
            have[f'lighthouse_{n}'] = {'box': [lx if way > 0 else lx - W, ly - H / 2, W, H], 'joint': [lx, ly]}
            json.dump(have, open(paths, 'w'), indent=0, sort_keys=True)


# ---------------------------------------------------------------- the gingerbread cottage: mossy, baked
RED_, WHITE_, WOOL_ = (K.ramp([c, c], 2)[0] for c in ('#F0283C', '#FFFDFA', '#2C9C4C'))


def baked():
    return dict(
        dough=worked('#6A2E0C', '#C8763A', '#E49A58', '#FFD49C', rough=0.75, coat=0.06, relief='pebble', strength=0.28, wear=0.4, dirt=0.55, soot='#3C1606'),
        wall=worked('#5A240A', '#A8561F', '#CC7C3C', '#F4BC80', rough=0.8, coat=0.04, relief='pebble', strength=0.34, wear=0.45, dirt=0.6, soot='#341204'),
        icing=worked('#C8B4C0', '#FFFCFA', '#FFFFFF', '#FFFFFF', rough=0.26, coat=0.8, wear=0.05, dirt=0.22, soot='#A07888'),
        red=worked('#900A1C', '#F0283C', '#FF6A6A', '#FFD0C8', rough=0.12, coat=1.0, wear=0.2, dirt=0.3),
        gum={k: K.fresnel(b, '#FFFFFF', emit=0.28, rough=0.3, metal_=0, blend=0.28, mid=c) for k, b, c in (
            ('r', '#D8142C', '#FF4C54'), ('g', '#10943C', '#3CD868'), ('y', '#E88A08', '#FFC83C'), ('b', '#1C6CD8', '#54B4FF'), ('p', '#B02CB0', '#F47CEC'))})


def gumdrop(r, mat, at, rot=(0, 0, 0)):
    turned(lambda: smooth_lathe([(r * 0.96, 0), (r, r * 0.24), (r * 0.8, r * 0.95), (r * 0.44, r * 1.34), (0.1, r * 1.46)], mat), at=at, rot=rot)


def cane(z0, z1, r, bend, icing, red, w=2.6):
    """A candy cane along z with its hook to the left, its stripe wound round it."""
    path = [(0, 0, z0 + (z1 - z0) * i / 30) for i in range(31)] + [(-bend + bend * math.cos(math.pi * i / 16), 0, z1 + bend * math.sin(math.pi * i / 16)) for i in range(1, 20)]
    n = len(path)
    paint = K.vcol(rough=0.14, coat=1.0, emit=0.05)

    def sk(u, v):
        i = min(n - 1.001, u * (n - 1))
        j = int(i)
        k = i - j
        p = [a + (b - a) * k for a, b in zip(path[j], path[j + 1])]
        dx, dz = path[j + 1][0] - path[j][0], path[j + 1][2] - path[j][2]
        q = math.hypot(dx, dz) or 1
        nx, nz = dz / q, -dx / q
        a = math.tau * v
        end = min(1, (min(u, 1 - u) * 60) ** 0.5) if min(u, 1 - u) * 60 < 1 else 1
        c = (u * w * 3.4 + v) % 1
        return (p[0] + nx * r * end * math.cos(a), r * end * math.sin(a), p[2] + nz * r * end * math.cos(a)), (RED_ if c < 0.42 else WHITE_)
    K.surface(260, 40, sk, paint)


def gingermoss():
    f = start(8)
    fc = Face()
    fc.blush = rig.material('blush', '#FF7A6E', rough=0.6, emit='#FF5A4C', emit_strength=0.16)
    m = baked()
    dough, wall, icing, red, gum = m['dough'], m['wall'], m['icing'], m['red'], m['gum']
    warm = glow('#FFC24A', 1.6)
    iris = rig.gem('iris', '#2FA84C', glow=0.7)
    wool = K.vcol(rough=0.85)
    rnd = random.Random(6)

    def pipe_(pts, r=1.0, closed=False):
        tube(pts, r, icing, closed=closed, res=3)
    with f.part('tail', (-40, 8, 12)):
        K.loft([(-24, 9, 9), (-46, 9, 8), (-60, 5, 13), (-67, -3, 24), (-62, -10, 32), (-54, -9, 31)], [9, 8, 6, 4.6, 3.6, 2.4], [7, 6, 5, 4.4, 3.4, 2.4], dough, n=44, sides=20)
        pipe_([(-44, 0.6, 12), (-50, 0.4, 8), (-55, -1, 14), (-60, -3.6, 13), (-62, -6, 20), (-67, -7.6, 22), (-64, -10.6, 27)], 0.95)
    with f.part('cane', (-62, -4, 30)):
        turned(lambda: (cane(-26, 34, 3.7, 9, icing, red), torus(4.4, 1.4, m['gum']['g'], at=(0, 0, 14)), [K.loft([(0, -3.4, 14), (s * 6, -5, 18.6), (s * 10, -4.6, 13), (0, -3.4, 14)], [1, 2.8, 2.6, 1], [0.8, 1.2, 1.2, 0.8], gum['g'], n=20, sides=10) for s in (-1, 1)], ball(2.4, gum['r'], at=(0, -5.4, 14.4))),
               at=(-61, -11, 32), rot=(0, -9, 0))
    with f.part('body', (0, 0, 8)):
        K.loft([(-50, 5, 7), (-34, 2, 9), (-8, 0, 10), (18, 0, 11), (33, -1, 17), (39, -3, 25), (39.6, -3, 31)], [5, 8.5, 10, 11, 13, 12, 5], [7, 14, 18, 17, 14, 12, 5], dough, n=54, sides=30)
        ball(12.6, dough, at=(39.6, -3, 31), scale=(1, 1, 0.95))
        K.loft([(6, 2, 10), (27, 0, 13), (38, -2, 24), (40, -3, 38)], [13, 13, 12.5, 12], [12, 13, 13, 12], dough, n=30, sides=26)
        # icing along his foot, and three gumdrops for buttons
        pipe_([(-48 + 96 * i / 60, -17.4 * math.sin(math.pi * (0.1 + 0.84 * i / 60)) - 1.6, 5 + 2.4 * math.sin(i * 1.25)) for i in range(61)], 1.25)
        for i, k in enumerate('gyr'):
            gumdrop(3.7, gum[k], (43.6 + 1.6 * math.sin(i), -15.4 + 0.4 * i, 8.6 + 6.2 * i), rot=(84, 0, 20))
    with f.part('scarf', (38, -3, 28)):
        def knit():
            def ring(u, v):
                a, b = math.tau * u, math.tau * v
                r = 5.4 + 0.5 * math.sin(a * 44) * abs(math.sin(b * 3 + (a * 22) % 1))
                return ((15 + r * math.cos(b)) * math.cos(a), (14 + r * math.cos(b)) * math.sin(a), r * 0.92 * math.sin(b)), (WOOL_ if int(u * 14) % 2 else WHITE_)
            K.surface(280, 24, ring, wool, caps=False)

            def end(u, v):
                k = 2 * v - 1
                x = -4 + 2.4 * math.sin(u * 3) + 6 * k
                return (x, -19.4 - 2.4 * math.sin(u * 2.6) + 0.5 * math.sin(v * 40), -2 - 22 * u), (WOOL_ if int(u * 5) % 2 else WHITE_)
            K.surface(50, 30, end, wool, wrap=False).modifiers.new('s', 'SOLIDIFY').thickness = 2.4 * U
            for i in range(6):
                tube([(-7.4 + i * 2.2, -20.6, -24), (-7.8 + i * 2.3, -20.6, -29)], 0.9, icing)
        turned(knit, at=(37, -3, 27), rot=(0, 16, -10))
    for n, x0, x1, z1 in (('L', 34, 35, 80), ('R', 46, 61, 74)):
        rot = (4, -4 if n == 'L' else 5, 16)
        with f.part('neck' + n, (x0, -4, 48)):
            K.loft([(x0 + 1, -3, 43), (x0 - (3 if n == 'L' else -3), -4, 58), (x1, -6, z1 - 6)], [6.4, 4.6, 5.2], [6.4, 4.6, 5.2], dough, n=20, sides=20)

            def eye(n=n):
                ball(12.0, dough, at=(0, 3, 0))
                fc.eye(0, -5.4, -0.4, 9.2, 10.2, iris, 0.12)
                # a dollop of icing with a gumdrop on it
                smooth_lathe([(11.4, 6.2), (12.9, 6.8), (12.6, 9.6), (9, 13.4), (4, 15.4), (0.1, 15.8)], icing, at=(0, 1.4, 0))
                for i in range(11):
                    a = math.tau * i / 11
                    ball(1, icing, at=(12.2 * math.cos(a), 1.4 + 12.2 * math.sin(a), 6.4 - 1.3 * (i % 3)), scale=(2.7, 2.7, 3.0), detail=3)
                gumdrop(4.8, gum['r' if n == 'L' else 'g'], (0, 1, 14.4))
            turned(eye, at=(x1, -8, z1), rot=rot)
        with f.part('lid' + n, (x1, -14, z1 + 6)):
            turned(lambda: fc.lid(0, -5.6, -0.6, 9.4, 10.2, dough, w=1.7), at=(x1, -8, z1), rot=rot)
    with f.part('head', (38, -4, 30)):
        def face():
            ball(1, dough, scale=(19, 17, 15.5))
            fc.smile(0, -18.0, -4.4, 5.8, 1.3)
            for s in (-1, 1):
                ball(1, fc.blush, at=(s * 12.6, -12.4, 1.0), scale=(3.8, 1.8, 2.6), rot=(0, 0, s * 30))
                # icing where another has a moustache
                K.loft([(0, -18.2, 1.0), (s * 5, -18.6, 0.2), (s * 10, -16.6, 0.4), (s * 14, -14.2, 4.6)], [2.2, 3.0, 2.4, 0.5], [1.7, 2.2, 1.9, 0.4], icing, n=26, sides=12)
            gumdrop(2.9, gum['r'], (0, -16.8, 4.0), rot=(82, 0, 0))
            pipe_([(9 * math.sin(a), -13.4 + 5 * abs(math.sin(a)), 10 + 2.4 * math.cos(a * 3)) for a in [-1.3 + 2.6 * i / 24 for i in range(25)]], 0.95)
        turned(face, at=(40, -6, 42), rot=(0, 0, 18))
    with f.part('grin', (43, -22, 40)):
        turned(lambda: fc.grin(0, -18.4, -5.0, 6.0, 4.8), at=(40, -6, 42), rot=(0, 0, 18))
    # the house. Its gable looks at us a little from the side, so that the roof shows its candy
    HOUSE = dict(at=(-15, 3, 10), rot=(0, 0, 24))
    W_, D_, EAVE, TOP = 25, 23, 34, 62
    with f.part('bodyShell', (6, 0, 16)):
        def walls():
            extrude(soft([(-W_, 0), (W_, 0), (W_, EAVE), (0, TOP), (-W_, EAVE)], 1), D_ * 2, wall, bevel=1.4)
            front = -D_ - 0.4
            for x in (-W_, W_):       # beads of icing up the corners
                for i in range(9):
                    ball(2.7, icing, at=(x, front + 0.8, 2 + i * 4.0), scale=(1, 1, 0.86), detail=3)
            for i in range(9):
                ball(2.6, icing, at=(-W_ - 0.2, D_ - 1, 2 + i * 4.0), detail=3)
            for i in range(6):
                ball(2.6, icing, at=(-W_ - 0.4, -D_ + 6 + i * 6.8, 2), detail=3)
            # the door: a biscuit, with a wreath
            door = [(-8, 0), (8, 0), (8, 16), (5.4, 21.4), (0, 23.4), (-5.4, 21.4), (-8, 16)]
            extrude(soft(door, 1), 2.4, dough, at=(4, front - 0.6, 1), bevel=0.8)
            pipe_([(4 + x, front - 2.4, 1 + z) for x, z in door[1:] + door[:1]], 1.25)
            torus(3.7, 1.35, gum['g'], at=(4, front - 2.6, 15), rot=(90, 0, 0))
            ball(1.3, gum['r'], at=(4, front - 4.2, 11.4), detail=3)
            ball(1.2, gum['y'], at=(9.4, front - 2.6, 9), detail=3)
            # windows of clear sugar with the lamp lit behind them
            for x, z, r in ((-14, 14, 5.4), (0, 43, 5.6)):
                extrude(L.ngon(r, 24) if hasattr(L, 'ngon') else [(r * math.cos(math.tau * i / 24), r * math.sin(math.tau * i / 24)) for i in range(24)], 1.8, warm, at=(x, front - 0.4, z), bevel=0.3)
                torus(r, 1.25, icing, at=(x, front - 1.6, z), rot=(90, 0, 0))
                for h in (0, 1):
                    tube([(x - r * h, front - 1.8, z - r * (1 - h)), (x + r * h, front - 1.8, z + r * (1 - h))], 0.8, icing)
            for s in (-1, 1):
                ball(2.0, gum['b' if s < 0 else 'p'], at=(s * 11, front - 0.6, 37), scale=(1, 0.7, 1), detail=4)
            pipe_([(-W_ + 3 + (2 * W_ - 6) * i / 40, front - 0.8, 28.4 - 2.4 * abs(math.sin(i * math.pi / 8))) for i in range(41)], 1.05)
            extrude([(-6, -6.4), (6, -6.4), (6, 6.4), (-6, 6.4)], 1.8, warm, at=(-W_ - 0.4, 2, 18), rot=(0, 0, -90), bevel=0.4)
            pipe_([(-W_ - 1.8, 2 + a, 18 + b) for a, b in ((-6, -6.4), (6, -6.4), (6, 6.4), (-6, 6.4))], 1.2, closed=True)
        turned(walls, **HOUSE)
    with f.part('bodyLid', (-15, 0, 48)):
        def roof():
            # the gable comes along, or one would look up into the roof
            extrude([(-W_ + 0.6, EAVE - 0.6), (W_ - 0.6, EAVE - 0.6), (0, TOP - 0.6)], 2, wall, at=(0, -D_ - 0.8, 0), bevel=0.5)
            y0 = -D_ - 1.8
            extrude([(5.6 * math.cos(math.tau * i / 24), 5.6 * math.sin(math.tau * i / 24)) for i in range(24)], 1.8, warm, at=(0, y0, 43), bevel=0.3)
            torus(5.6, 1.25, icing, at=(0, y0 - 1.2, 43), rot=(90, 0, 0))
            for h in (0, 1):
                tube([(-5.6 * h, y0 - 1.4, 43 - 5.6 * (1 - h)), (5.6 * h, y0 - 1.4, 43 + 5.6 * (1 - h))], 0.8, icing)
            for s in (-1, 1):
                ball(2.0, gum['b' if s < 0 else 'p'], at=(s * 11, y0, 37), scale=(1, 0.7, 1), detail=4)
            sl = math.atan2(TOP - EAVE, W_)
            over = 8
            for s in (-1, 1):
                a = (0, TOP + 3.6)
                b = (s * (W_ + over), TOP + 3.6 - (W_ + over) * math.tan(sl))
                nx, nz = s * math.sin(sl), math.cos(sl)
                slab = lambda o0, o1, k0=0.0, k1=1.0: [(a[0] + (b[0] - a[0]) * k + nx * o, a[1] + (b[1] - a[1]) * k + nz * o) for k, o in ((k0, o0), (k1, o0), (k1, o1), (k0, o1))]  # noqa: E731
                extrude(slab(-2, 2), D_ * 2 + 13, dough, bevel=1.0)

                def snow(u, v, s=s, a=a, b=b, nx=nx, nz=nz):
                    y = -D_ - 8.2 + (2 * D_ + 16.4) * v
                    k = (-0.02 + (0.68 + 0.1 * math.sin(v * 21) + 0.07 * math.sin(v * 47 + 1)) * u)
                    o = 2.2 + 3.6 * min(1, (1 - u) * 5) ** 0.5 * min(1, v * 12, (1 - v) * 12) ** 0.5 + 0.5 * math.sin(v * 13 + u * 5)
                    return (a[0] + (b[0] - a[0]) * k + nx * o, y, a[1] + (b[1] - a[1]) * k + nz * o), None
                K.surface(30, 90, snow, icing, wrap=False).modifiers.new('s', 'SOLIDIFY').thickness = 2.0 * U
                # icing hangs from the gable edge in drops
                y = -D_ - 7.0
                pipe_([(a[0] + (b[0] - a[0]) * i / 24, y, a[1] + (b[1] - a[1]) * i / 24 + 0.6) for i in range(25)], 2.5)
                for i in range(1, 9):
                    k = i / 8.4
                    d = (3.4, 6.4, 4.4, 7.4)[i % 4]
                    p = (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)
                    K.loft([(p[0], y, p[1]), (p[0], y - 0.4, p[1] - d * 0.6), (p[0], y - 0.4, p[1] - d)], [2.2, 1.6, 1.7], [1.8, 1.4, 1.5], icing, n=12, sides=10)
                # and the sweets along the eaves and over the roof
                for i in range(7):
                    y_ = -D_ - 4 + i * 9.0
                    gumdrop(3.2, gum['rgybp'[(i + (s > 0)) % 5]], (b[0] * 0.95 + nx * 2, y_, a[1] + (b[1] - a[1]) * 0.95 + nz * 2), rot=(0, s * math.degrees(sl), 0))
                for i, (k, v) in enumerate(((0.42, 0.24), (0.3, 0.55), (0.52, 0.72), (0.2, 0.86), (0.56, 0.45))):
                    y_ = -D_ - 8 + (2 * D_ + 16) * v
                    gumdrop(3.0, gum['ybrgp'[i]], (a[0] + (b[0] - a[0]) * k + nx * 5.4, y_, a[1] + (b[1] - a[1]) * k + nz * 5.4), rot=(0, s * math.degrees(sl), 0))
            for i in range(11):
                ball(1, icing, at=(0, -D_ - 5 + i * 5.6, TOP + 8 + 0.6 * math.sin(i * 2)), scale=(5.4, 4.2, 3.8), detail=3)
            # at the peak a round mint
            mint = K.vcol(rough=0.14, coat=1.0)
            K.surface(8, 96, lambda u, v: ((8.6 * u * math.cos(math.tau * v), -D_ - 10.6 - 1.4 * (1 - u * u), TOP + 5 + 8.6 * u * math.sin(math.tau * v)), RED_ if (v * 7 + u * 0.5) % 1 < 0.5 else WHITE_), mint, caps=False)
            torus(8.4, 1.5, icing, at=(0, -D_ - 10, TOP + 5), rot=(90, 0, 0))
        turned(roof, **HOUSE)
    with f.part('chimney', (-28, 4, 72)):
        def flue():
            for i in range(4):
                for j in range(2):
                    box(6.6, 12, 4.6, dough if (i + j) % 2 else wall, at=(-3.4 + 6.8 * j, 0, i * 4.9), bevel=0.9)
            box(17, 15, 4, icing, at=(0, 0, 19.6), bevel=1.6)
            for x, d in ((-6.4, 5), (-2, 3), (2.6, 6), (6.6, 3.4)):
                K.loft([(x, -7, 19), (x, -7.6, 19 - d)], [2.0, 1.5], [1.4, 1.3], icing, n=8, sides=10)
        turned(flue, at=(-33, 2, 64), rot=(0, 0, 24))
    with f.part('drift', (-10, 0, 14)):
        # snow of icing sugar round the foot of the house
        for i in range(15):
            k = i / 14
            a = math.pi * (1.04 + 0.9 * k)
            ball(1, icing, at=(-13 + 36 * math.cos(a), 1 + 29 * math.sin(a), 6.0 + 1.4 * math.sin(i * 2.1)), scale=(7.4, 6, 5.4 + 1.6 * math.sin(i * 1.7)), detail=4)
        for i, (k, c) in enumerate(((0.2, 'p'), (0.36, 'y'), (0.7, 'b'), (0.84, 'r'))):
            a = math.pi * (1.04 + 0.9 * k)
            gumdrop(4.0, gum[c], (-13 + 39 * math.cos(a), 1 + 33 * math.sin(a), 8), rot=(14, 0, 0))
        turned(lambda: cane(0, 13, 2.1, 5, icing, red, w=1.6), at=(-32, -26, 8), rot=(0, -14, 0))
    f.point('tip', (26, -5, 60))
    return f


def gingermoss_extra(only):
    want = lambda n: not only or n in only  # noqa: E731

    def flake():
        g = glow('#F4FAFF', 1.25)
        for i in range(6):
            q = math.tau * i / 6
            d = lambda r, o=0.0: (r * math.sin(q + o), 0, 60 + r * math.cos(q + o))  # noqa: E731,B023
            tube([d(0), d(7.4)], 0.75, g)
            for s in (-1, 1):
                tube([d(4.2), d(6.8, 0.42 * s)], 0.6, g)
        ball(1.7, glow('#8CD8FF', 1.3), at=(0, -0.6, 60), detail=3)

    def heart():
        m = baked()
        pts = [(0, -7), (-7, 0), (-7.6, 4), (-4.6, 7), (-1.4, 6), (0, 3.6), (1.4, 6), (4.6, 7), (7.6, 4), (7, 0)]
        extrude(soft(pts, 2), 3, m['dough'], at=(0, 0, 60), bevel=1)
        tube([(x * 0.76, -2, 60 + z * 0.76) for x, z in soft(pts, 2)], 0.8, m['icing'], closed=True)
        ball(1.6, m['gum']['r'], at=(0, -2, 60.6), detail=3)
    for n, make in (('flakeA', flake), ('flakeB', flake), ('heartA', heart), ('heartB', heart)):
        if want(n):
            shot_('gingermoss', n, make, px=3.6, line=0 if 'fl' in n else 0.9, quality=72, joint=(0, -60))


CAST = {'dragonsmith': dragonsmith, 'moonballerina': moonballerina, 'phantomquill': phantomquill, 'mushroomking': mushroomking, 'admiral': admiral, 'lighthouse': lighthouse, 'gingermoss': gingermoss}
EXTRAS = {'dragonsmith': dragonsmith_extra, 'moonballerina': moonballerina_extra, 'phantomquill': phantomquill_extra, 'mushroomking': mushroomking_extra, 'admiral': admiral_extra, 'lighthouse': lighthouse_extra, 'gingermoss': gingermoss_extra}


PLACED = {'admiral_shipA': (-20, -8), 'lighthouse_flyA': (0, -62)}
SOFT = {'moonballerina_head': 76, 'moonballerina_moon': 60, 'moonballerina_mirror': 60}


def shut(who, fig, samples):
    """Like B.shut, but what shades the face (a mask, a hat) shades the shut eyes too."""
    import bpy
    kin = lambda objs: [k for o in objs for k in (o, *o.children_recursive)]  # noqa: E731
    kids = kin(fig.parts['lids']['objs'])
    over = [o for o in kids if o.get('over')]
    host = set(kin(fig.parts['head']['objs']))
    shade = set(kin([o for n in fig.parts['head']['under'] for o in fig.parts[n]['objs']]))

    def see(who_, dark=()):
        for o in bpy.context.scene.collection.objects:
            if o.type in ('MESH', 'CURVE'):
                o.hide_render = o not in who_ and o not in dark
                o.visible_camera = o in who_
        return B.shoot(over, B.PX, samples, 9)
    lash = {o for o in kids if o not in over}
    img, left, top = see({o for o in host if not o.get('open')} | lash, shade)
    mask = see(set(over))[0].getchannel('A').filter(ImageFilter.MaxFilter(11)).filter(ImageFilter.GaussianBlur(1.5))
    line = see(lash)[0].getchannel('A')
    img.putalpha(ImageChops.darker(img.getchannel('A'), ImageChops.lighter(mask, line)))
    return img, left, top


def quick(who, px=3.2, samples=10):
    """Everything at once: a second to judge shape, colour and face."""
    f = CAST[who]()
    names = {n for n in f.parts if n not in B.EXTRA}
    B.show(f, names)
    import bpy
    bpy.context.scene.render.threads = 4
    img, *_ = B.shoot([o for n in names for o in f.parts[n]['objs']], px, samples)
    img = B.keyline(img, 1.5)
    img = img.crop(img.getbbox())
    pad = Image.new('RGBA', (img.width + 130, img.height + 20), '#7A5638')
    pad.alpha_composite(img, (10, 10))
    k = 70 / img.height
    s = img.resize((round(img.width * k), 70), Image.LANCZOS)
    pad.alpha_composite(s, (img.width + 25, img.height - 60))
    pad.convert('RGB').save(os.path.join(B.SCRATCH, f'quick_{who}.png'))


if __name__ == '__main__':
    B.FACE.update({k: 'head' for k in CAST})
    B.PX = 4.0
    B.shut = shut
    _save = B.save
    # large and soft: these need fewer bytes than their size asks for
    B.save = lambda img, name, quality=82: _save(img, name, min(quality, SOFT.get(name.split('/')[-1], 100)))
    _reset = rig.reset

    def reset(*a, **k):
        scene = _reset(*a, **k)
        scene.render.threads = int(os.environ.get('THREADS', '4'))
        scene.render.use_persistent_data = True
        return scene
    rig.reset = reset
    if sys.argv[1] == 'quick':
        os.makedirs(B.SCRATCH, exist_ok=True)
        for k in sys.argv[2:]:
            quick(k)
    elif sys.argv[1] == 'extra':
        B.BOXES = os.path.join(rig.ROOT, 'art', 'buddyskin_b.json')
        B.CAST = CAST
        EXTRAS[sys.argv[2]](sys.argv[3:])
    elif sys.argv[1] == 'still':
        # what moves by itself in the game is given its place in the portrait here
        from buddies_run import still
        have = json.load(open(os.path.join(rig.ROOT, 'art', 'buddyskin_b.json')))
        for n, (dx, dy) in PLACED.items():
            if n in have:
                have[n]['box'][0] += dx
                have[n]['box'][1] += dy
        os.makedirs(B.SCRATCH, exist_ok=True)
        B.BOXES = os.path.join(B.SCRATCH, 'still_boxes.json')
        json.dump(have, open(B.BOXES, 'w'))
        B.CAST = CAST
        still(sys.argv[2])
    else:
        from buddies_run import run
        run('buddyskin_b', '../skins/_boxesB', CAST, {})
