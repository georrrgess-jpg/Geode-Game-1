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
from buddies3 import arrow, coil, fur, soft_white, tuft, turned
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


CAST = {'dragonsmith': dragonsmith}
EXTRAS = {'dragonsmith': dragonsmith_extra}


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
    else:
        from buddies_run import run
        run('buddyskin_b', '../skins/_boxesB', CAST, {})
