"""Titan 7, the Crowned Vault, in living parts: a safe with a marble head, who cheats. See the steps in titans_rig.py.

    GEAR_SCRATCH=<folder> python art/titan_royal.py render 0.25          # everything small
    GEAR_SCRATCH=<folder> python art/titan_royal.py render 1 head crown  # finals, by name
    GEAR_SCRATCH=<folder> python art/titan_royal.py twins 1 ; ... pack 1 ; ... poses out.png
    GEAR_SCRATCH=<folder> python art/titan_royal.py arena back|mid|front|glow 1 ; ... trophy

Drawn units: 100 high, feet at (0, 0), y up here and down in the game.
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from PIL import Image  # noqa: E402

import rig  # noqa: E402
import titan_magma as M  # noqa: E402
import titans_b as B  # noqa: E402
import titans_lib as T  # noqa: E402
import titans_rig as R  # noqa: E402
from titans_rig import P, U, ball, halo, inset, mirror, part, pipe, ring, rivets, rounded, shell, slab, spike, stand, turned  # noqa: E402

LIT = '#6FF5E0'  # the honest gem: the one bright thing on him
# the right side; the left is its mirror. The upper arm is long enough to show between pauldron and elbow in every pose
SHOULDER, ELBOW, WRIST = (24.5, 52.5), (32.0, 36.7), (33.0, 22.8)
PAD = (26.0, 55.0)  # where the pauldron turns: royal.ts tilts it with the arm
FRONT = 13.5  # how far his front stands towards the player
TORSO = R.bulge(0, 38, 0, 24.5, 25.5, 17, 5)
DOOR = (0.0, 31.0)


def stuff():
    """Deep green enamel worn to steel, old gold, cream marble, ruby velvet. Gold is kept well under the strike sign."""
    m = dict(
        enamel=B.cut('enamel', '#0D5239', '#7FB096', '#072E20', rough=0.16, coat=1.0, mottle=0.4, scale=1.3, worn=0.35),
        leaf=B.cut('leaf', '#0E4A34', '#5E9C80', '#08291E', rough=0.2, coat=0.9, mottle=0.4, scale=1.5, worn=0.3),
        steel=B.cut('steel', '#87908C', '#F2F0E6', '#4A5450', rough=0.32, coat=0.35, metal=0.7, mottle=0.5, scale=1.6, worn=0.9),
        dark=B.cut('dark', '#2C3A36', '#8A9A92', '#141E1B', rough=0.36, coat=0.4, metal=0.45, mottle=0.45, scale=1.4, worn=0.7),
        band=rig.gold('band', '#C27A1C', 0.27),
        brass=rig.gold('brass', '#E09A32', 0.22),
        old=B.cut('old', '#A8620C', '#E8B45A', '#6B3A06', rough=0.3, coat=0.3, metal=0.8, mottle=0.5, scale=1.8, worn=0.6),
        bright=B.cut('bright', '#C4BAB0', '#FFFAF0', '#7A6F69', rough=0.24, coat=0.4, metal=0.85, mottle=0.4, worn=0.7),
        marble=B.veins(B.cut('marble', '#D6D2C6', '#FFFDF4', '#A9A69C', rough=0.2, coat=0.8, mottle=0.4, scale=2.0), '#8C8E88', '#C8902E'),
        skin=B.veins(B.cut('skin', '#DBD6CA', '#FFFDF4', '#B3AEA2', rough=0.2, coat=0.8, mottle=0.35, scale=2.0), '#A9A79E', '#D6BC8A'),
        glove=B.cut('glove', '#D8C9B2', '#FFF3DE', '#9C8870', rough=0.62, coat=0.05, mottle=0.25, scale=1.8),
        palm=B.cut('palm', '#B7A68E', '#DCCDB6', '#7E6C58', rough=0.7, coat=0.0, mottle=0.3, scale=1.8),
        fold=B.cut('fold', '#8A6E50', '#B4977A', '#5C4630', rough=0.75, coat=0.0, mottle=0.3, scale=1.8),
        stitch=rig.material('stitch', '#6E431C', rough=0.6),
        fur=B.cut('fur', '#EDE2D2', '#FFFFFF', '#BFAF9E', rough=0.85, coat=0.0, glow=0.03, mottle=0.4, bump=0.6),
        velvet=B.cut('velvet', '#74122A', '#B8405C', '#3A0814', rough=0.7, coat=0.0, mottle=0.45, scale=1.4),
        lining=B.cut('lining', '#5C2F17', '#9C5A2A', '#2E160A', rough=0.6, mottle=0.4, glow=0.12),
        deep=rig.material('deep', '#140E0A', rough=0.7), ink=rig.material('ink', '#24140C', rough=0.5, coat=0.3),
        ivory=rig.material('ivory', '#F4E8CC', rough=0.3, coat=0.5),
        crystal=T.gem('#2FD9B8', 0.42), pale=T.gem('#9CFBE6', 0.6), dim=T.gem('#10504C', 0.05),
        ruby=T.gem('#8E1530', 0.1), sapphire=T.gem('#2A6FD0', 0.2),
        white=rig.material('sclera', '#FFF7E6', rough=0.12, coat=1.0, emit='#FFF0D8', emit_strength=0.12))
    glass = rig.material('glass', '#D8FFF2', rough=0.05, coat=1.0)
    glass.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = 0.2
    m['glass'] = glass
    # the face wears fewer and paler veins than shoes and shoulders: nothing scratches at his eyes
    m['lid'] = m['skin']
    return m


def egg(at, size, mat, p=2.6, seg=56, taper=0.0, **kw):
    """A polished lump between a ball (p = 2) and a box."""
    o = T.sphere((0, 0, 0), 1, mat, seg=seg)
    for v in o.data.vertices:
        c = v.co
        k = (abs(c.x) ** p + abs(c.y) ** p + abs(c.z) ** p) ** (-1 / p)
        q = 1 - taper * c.y * k
        v.co = (c.x * k * size[0] * U * q, c.y * k * size[1] * U, c.z * k * size[2] * U * q)
    return stand(o, *at, **kw)


def circle(r, n=40, x=0.0, y=0.0, a0=0.0, a1=360.0):
    full = a1 - a0 >= 360
    return [(x + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), y + r * math.sin(math.radians(a0 + (a1 - a0) * i / n)))
            for i in range(n + (0 if full else 1))]


def coin(at, r, mat, thick=0.8, axis=(0, 0, 1)):
    return turned(at, [(r * 0.94, -thick / 2), (r, -thick * 0.3), (r, thick * 0.3), (r * 0.94, thick / 2), (r * 0.8, thick / 2),
                       (r * 0.76, thick * 0.28), (0.01, thick * 0.28)], mat, axis, seg=36)


def stack(x, y, d, n, r, mat, rnd):
    for i in range(n):
        coin((x + rnd.uniform(-0.25, 0.25), y + 0.55 + i * 1.05, d), r, mat, 0.95, (rnd.uniform(-0.05, 0.05), 1, 0.32))


# ---------------------------------------------------------------- the safe

def legs(m):
    slab(rounded([(-17, -4), (17, -4), (19, 4), (-19, 4)], 2.5), (0, 13, 0), 20, m['dark'], bevel=1.2)
    for s in (-1, 1):
        turned((s * 10.5, 4, 1), [(5.4, 0), (5.6, 3), (6.4, 7), (7.2, 10), (6.6, 12)], m['velvet'], (0, 1, 0.1))
        ring((s * 10.5, 9.6, 1.4), 6.2, 0.9, m['band'], (0, 1, 0.25))
        # a marble shoe with a heel, a tongue and a great square buckle
        egg((s * 12.6, 4.6, 8), (9.2, 4.9, 12), m['marble'], 2.7, turn=-s * 2)
        slab(rounded([(-9.4, -1.0), (9.4, -1.0), (9.4, 1.0), (-9.4, 1.0)], 0.9), (s * 12.8, 1.0, 10), 21, m['band'], bevel=0.5)
        slab(rounded([(-3.6, -2.4), (3.6, -2.4), (4.6, 4.2), (-4.6, 4.2)], 1.2), (s * 11.8, 6.8, 17), 2.4, m['leaf'], bevel=0.7, pitch=-22)
        q = rounded([(-3.4, -2.5), (3.4, -2.5), (3.4, 2.5), (-3.4, 2.5)], 0.7)
        pipe([(s * 11.8 + a, 6.4 + b, 20.2 - b * 0.35) for a, b in q], 0.72, m['brass'], cyclic=True)
        pipe([(s * 11.8 - 2.8, 6.4, 20.4), (s * 11.8 + 2.2, 6.4, 20.8)], 0.5, m['bright'])


def window(m, out, seed, shelves, rnd):
    """A lit compartment behind glass: gold bars, coin stacks and a few stones on steel shelves."""
    slab(rounded(out, 1.4), (0, 0, FRONT + 0.4), 1.0, m['lining'], bevel=0)
    xs = [p[0] for p in out]
    for row, (y, x0, x1) in enumerate(shelves):
        slab([(x0, -0.55), (x1, -0.55), (x1, 0.55), (x0, 0.55)], (0, y, FRONT + 2.2), 3.4, m['steel'], bevel=0.2)
        x, i = x0 + 1.9 + (0.5 if x1 - x0 < 6 else 0), seed + row * 3
        while x < x1 - 1.4:
            kind = i % 4
            if kind in (0, 2):
                stack(x, y + 0.6, FRONT + 2.4, 3 + (i * 7) % 4, 1.75, m['old' if kind else 'band'], rnd)
                x += 3.9
            elif kind == 1:
                for j, (dx, dy) in enumerate(((0, 0), (3.4, 0), (1.7, 1.9))):
                    if x + dx + 1.5 < x1:
                        slab([(-1.6, -0.9), (1.6, -0.9), (1.25, 0.9), (-1.25, 0.9)], (x + dx, y + 1.5 + dy, FRONT + 2.6), 2.6, m['band' if j % 2 else 'old'], bevel=0.25)
                x += 7.2 if x + 5 < x1 else 3.9
            else:
                spike((x, y + 0.4, FRONT + 2.6), (0.1, 1, 0.15), 1.5, 5.4, m[('crystal', 'ruby', 'sapphire')[(i // 4 + seed) % 3]], spin=i)
                x += 3.4
            i += 1
    pipe([(x, y, FRONT + 3.2) for x, y in rounded(out, 1.4)], 0.8, m['steel'], cyclic=True)
    # the glass: only its two streaks are seen
    cx, cy = (min(xs) + max(xs)) / 2, sum(p[1] for p in out) / len(out)
    for a, w in ((-1.6, 1.5), (1.0, 0.6)):
        slab([(a - 1.8, -3.6), (a - 1.8 + w, -3.6), (a + 1.8 + w, 3.6), (a + 1.8, 3.6)], (cx, cy, FRONT + 5.2), 0.1, m['glass'], bevel=0)
    halo(cx, cy, 8, '#F5A040', 0.18)


def body(m):
    rnd = random.Random(7)
    out = rounded([(-23.5, 11.6), (23.5, 11.6), (23.5, 54), (15.5, 62.5), (-15.5, 62.5), (-23.5, 54)], 5, 8)
    slab(out, (0, 0, 0), 26, m['dark'], bevel=1.8)
    pipe([(x * 0.985, y, FRONT - 0.4) for x, y in inset(out, 0.6)], 0.9, m['steel'], cyclic=True)
    window(m, [(2.4, 47.4), (11.4, 45.2), (20.6, 45.2), (20.6, 53.4), (15.2, 59.4), (2.4, 59.4)], 0, [(47.6, 3, 20)], rnd)
    window(m, [(-2.4, 47.4), (-11.4, 45.2), (-20.6, 45.2), (-20.6, 53.4), (-15.2, 59.4), (-2.4, 59.4)], 2, [(47.6, -20, -3)], rnd)
    for s, seed in ((1, 5), (-1, 3)):
        window(m, mirror([(16.0, 15.0), (21.6, 15.0), (21.6, 42.4), (16.0, 42.4)], s), seed,
               [(y, *sorted((s * 16.4, s * 21.4))) for y in (15.8, 24.8, 33.8)], rnd)
    # the strongroom behind the door: velvet green, a heap of coins and the crystal he guards
    x, y = DOOR
    slab(circle(14.6, 56), (x, y, FRONT + 0.6), 2.2, m['band'], bevel=0.7)
    slab(circle(12.7, 56), (x, y, FRONT + 1.7), 0.8, m['deep'], bevel=0)
    slab(circle(11.8, 56), (x, y, FRONT + 2.1), 0.4, m['leaf'], bevel=0)
    for i in range(14):
        a = math.tau * (i + 0.5) / 14
        ball((x + 13.6 * math.cos(a), y + 13.6 * math.sin(a), FRONT + 1.8), 0.62, m['bright'], (1, 1, 0.7), seg=14)
    for i, (dx, h, r, lean) in enumerate(((-4.4, 9, 2.1, -0.36), (4.4, 8.4, 2.0, 0.4), (0, 17.5, 3.7, 0.0))):
        spike((x + dx, y - 7, FRONT + 4 + i), (lean, 1, 0.1), r, h, m['crystal' if i < 2 else 'pale'], spin=0.3 + i)
    for i in range(24):
        a = rnd.uniform(-9.2, 9.2)
        coin((x + a, y - 7.0 - rnd.uniform(0, 2.4) + (9 - abs(a)) * 0.12, FRONT + 5 + rnd.uniform(0, 2)), 1.8, m['old' if i % 3 else 'band'], 0.7,
             (rnd.uniform(-0.6, 0.6), 1, rnd.uniform(0.3, 1.2)))
    halo(x, y + 2, 9, LIT, 0.4)
    # his money slot, and the bands that hold him together
    slab(rounded([(-4.6, -1.3), (4.6, -1.3), (4.6, 1.3), (-4.6, 1.3)], 0.8), (0, 14.9, FRONT + 1.6), 2, m['brass'], bevel=0.5)
    slab(rounded([(-3.2, -0.5), (3.2, -0.5), (3.2, 0.5), (-3.2, 0.5)], 0.45), (0, 15.0, FRONT + 2.7), 0.3, m['deep'], bevel=0)
    pipe([(-23.6, 11.8, 10), (23.6, 11.8, 10)], 1.5, m['band'])
    for s in (-1, 1):
        ball((s * 23.6, 11.8, 10), 2.0, m['brass'])
        ball((s * 23.6, 55, -1), 6.6, m['marble'])


CHEST = [(0.5, 47.7), (6.5, 47.0), (12.6, 43.1), (24.2, 43.7), (24.2, 54.6), (16.2, 63), (0.5, 63)]
FLANK = [(16.3, 41.6), (24.2, 42.2), (24.2, 13.4), (9.6, 13.4), (9.6, 16.4), (13.6, 20.6), (16.4, 27), (16.8, 34)]


def plate(m, n, shape, s):
    """A tray: steel sheet, a band of old gold, enamel laid in, worn to steel at the rim."""
    surf = lambda x, y: FRONT + 4.6 + 2.2 * (1 - (x / 25) ** 2)
    q = mirror(shape, s)
    shell(rounded(q, 2.2, 6), surf, 2.8, m['steel'], bevel=0.8)
    shell(rounded(inset(q, 0.95), 1.9, 6), surf, 1.0, m['band'], bevel=0.4, lift=2.6)
    shell(rounded(inset(q, 2.35), 1.5, 6), surf, 1.0, m['enamel'], bevel=0.45, lift=3.0)
    d = lambda x, y: surf(x, y) + 4.3
    if n < 3:  # a rampant curl of gold wire on the breast, his house's sign
        for (ox, oy, r, k) in ((8.2, 52.2, 2.6, 1), (17.6, 49.6, 2.7, -1)):
            pts = [(s * (ox + math.cos(t * 7.4 + 1.2) * r * (1 - t * 0.8) * k), oy + math.sin(t * 7.4 + 1.2) * r * (1 - t * 0.8)) for t in [i / 26 for i in range(27)]]
            pipe([(x, y, d(x, y)) for x, y in pts], 0.42, m['brass'])
        R.cable([(s * x, y, d(x, y)) for x, y in ((4.6, 54.4), (9, 56.6), (13.6, 55.0), (15.4, 51.6))], 0.42, m['brass'])
        pts = [(2.0, 61.4), (2.0, 49.2), (22.6, 45.3), (22.7, 54), (15.6, 61.4), (12.8, 44.8)]
    else:
        for y in (20, 36):
            c = (s * 20.6, y)
            slab([(0, 2.4), (1.5, 0), (0, -2.4), (-1.5, 0)], (*c, d(*c)), 0.7, m['brass'], bevel=0.25)
        c = (s * 20.6, 28)
        pipe([(c[0], y, d(*c) - 0.1) for y in (23.4, 32.6)], 0.4, m['brass'])
        pts = [(18, 40.2), (22.7, 40.4), (22.7, 28), (22.7, 15), (11.2, 15)]
    rivets([(s * x, y) for x, y in pts], 0.8, m['bright'], surf, 3.6)


def epaulette(m, s):
    """The shoulder: a dome of enamel in ribs of gold, with a fringe."""
    x, y = s * 27.6, 54.6
    ax = Vector((s * 0.30, 1, 0.16)).normalized()
    c = Vector((x, y, 3))
    turned(tuple(c), [(10.2, -1.6), (10.8, -0.6), (10.5, 2.2), (9.2, 5.4), (6.6, 8.0), (3.2, 9.4), (0.01, 9.8)], m['enamel'], tuple(ax), seg=64)
    side = Vector((ax.y, -ax.x, 0)).normalized()
    out = side.cross(ax)
    out = out if out.z > 0 else -out
    for a in (-58, 0, 58):
        t = math.radians(a)
        way = side * math.sin(t) + out * math.cos(t)
        pipe([tuple(c + way * r + ax * h) for r, h in ((10.7, 0.4), (10.7, 2.2), (9.4, 5.5), (6.7, 8.3), (3.2, 9.7), (0, 10.1))], 0.62, m['band'])
    ball(tuple(c + ax * 10.2), 1.5, m['brass'])
    ring(tuple(c - ax * 0.8), 10.9, 1.15, m['band'], tuple(ax))
    for i in range(17):
        t = math.radians(-96 + 12 * i)
        q = c + (side * math.sin(t) + out * math.cos(t)) * 10.7 - ax * 1.6
        pipe([tuple(q), tuple(q - ax * 3.4)], 0.86, m['old' if i % 2 else 'band'], [0.75, 1.1])
        ball(tuple(q - ax * 3.6), 0.98, m['old' if i % 2 else 'band'], seg=14)


def door(m):
    x, y, d = *DOOR, FRONT + 6
    turned((x, y, d), [(13.4, -2), (13.6, 0.4), (12.8, 1.4), (11.4, 1.4), (11.0, 0.7), (0.01, 0.7)], m['band'], seg=72)
    turned((x, y, d), [(10.9, 0.5), (10.7, 1.3), (0.01, 1.5)], m['leaf'], seg=72)
    for i in range(20):
        a = math.tau * (i + 0.5) / 20
        pipe([(x + q * math.cos(a), y + q * math.sin(a), d + 1.5) for q in (8.6, 10.2)], 0.3, m['old'])
    for i in range(10):
        a = math.tau * (i + 0.5) / 10
        ball((x + 12.1 * math.cos(a), y + 12.1 * math.sin(a), d + 1.5), 0.78, m['bright'], (1, 1, 0.7), seg=16)
    # the mark the notch has to meet
    slab([(-1.7, 1.6), (1.7, 1.6), (0, -1.5)], (x, y + 11.6, d + 2.2), 1.4, m['ivory'], bevel=0.25)
    for dy in (-5.5, 5.5):
        pipe([(x - 13.8, y + dy - 1.9, d - 1), (x - 13.8, y + dy + 1.9, d - 1)], 1.4, m['brass'])


def door_open(m):
    """The same door swung out on its left hinge: a thick rim seen from the side, the works on its back."""
    x, y, d = DOOR[0] - 13.8, DOOR[1], FRONT + 6
    ax = (-0.93, 0, 0.36)
    c = (x - 4.4, y, d + 6)
    turned(c, [(13.0, -2.2), (13.5, -1.4), (13.5, 1.0), (12.6, 1.9), (11.2, 1.9), (10.9, 1.2), (0.01, 1.2)], m['band'], ax, seg=72)
    turned(c, [(11, 1.0), (10.7, 1.8), (0.01, 2.0)], m['leaf'], ax, seg=72)
    for i in range(5):
        a = math.tau * i / 5 + math.pi / 2
        u = Vector(ax)
        side = Vector((0.36, 0, 0.93)) * math.cos(a) + Vector((0, 1, 0)) * math.sin(a)
        q = Vector(c) + u * 2.6
        pipe([tuple(q + side * 3), tuple(q + side * 10)], 0.9, m['bright'])
    ball(tuple(Vector(c) + Vector(ax) * 2.6), 2.6, m['brass'])
    for dy in (-5.5, 5.5):
        pipe([(x, y + dy - 1.9, d - 1), (x, y + dy + 1.9, d - 1)], 1.4, m['brass'])


def handle(m):
    x, y, d = *DOOR, FRONT + 8.6
    for i in range(3):
        a = math.radians(90 + 60 + 120 * i)
        c, s = math.cos(a), math.sin(a)
        pipe([(x, y, d), (x + 10.6 * c, y + 10.6 * s, d + 0.4)], 1.05, m['bright'], [1, 0.8])
        ball((x + 10.8 * c, y + 10.8 * s, d + 0.5), 1.75, m['brass'], seg=24)


def dial(m):
    """The combination dial: knurled brass, a cream ring of figures, one deep notch at the top. Round light, for it turns."""
    x, y, d = *DOOR, FRONT + 10
    turned((x, y, d), [(8.1, -1), (8.3, 0), (8.2, 2.0), (7.4, 2.6), (6.9, 2.4)], m['band'], seg=72)
    for i in range(36):
        a = math.tau * i / 36
        if abs((a - math.pi / 2 + math.pi) % math.tau - math.pi) > 0.22:
            pipe([(x + 8.25 * math.cos(a), y + 8.25 * math.sin(a), d + h) for h in (-0.6, 2.0)], 0.32, m['brass'])
    turned((x, y, d), [(7.1, 2.2), (7.0, 2.75), (0.01, 2.75)], m['ivory'], seg=72)
    for i in range(1, 24):
        a = math.pi / 2 + math.tau * i / 24
        long = i % 3 == 0
        r0, r1 = (4.9 if long else 5.6), 6.6
        pipe([(x + r * math.cos(a), y + r * math.sin(a), d + 2.8) for r in (r0, r1)], 0.32 if long else 0.2, m['ink'])
    turned((x, y, d), [(4.5, 2.2), (4.3, 4.4), (3.7, 5.0), (0.01, 5.2)], m['band'], seg=48)
    for i in range(12):
        a = math.tau * i / 12
        pipe([(x + 4.35 * math.cos(a), y + 4.35 * math.sin(a), d + h) for h in (2.4, 4.2)], 0.42, m['old'])
    # the notch: a wedge of dark cut through ring and rim, with a pointer on the knob
    slab([(-1.9, 0), (1.9, 0), (0.75, -4.2), (-0.75, -4.2)], (x, y + 8.9, d + 2.8), 0.7, m['ink'], bevel=0.1)
    slab([(-0.85, -1.5), (0.85, -1.5), (0, 1.7)], (x, y + 2.3, d + 5.4), 0.5, m['ivory'], bevel=0.12)


def bolts(m):
    """The five bolts of the door in one picture: made a quarter larger they stand drawn."""
    x, y = DOOR
    c = P(x, y, 0)
    for i in range(5):
        before = set(bpy.context.scene.objects)
        bolt(m)
        bpy.context.view_layer.update()
        turn = Matrix.Translation(c) @ Matrix.Rotation(-math.tau * i / 5, 4, T.TOWARD) @ Matrix.Translation(-c)
        for o in set(bpy.context.scene.objects) - before:
            o.matrix_world = turn @ o.matrix_world


def bolt(m):
    x, y, d = *DOOR, FRONT + 5
    pipe([(x, y + 10, d), (x, y + 16.9, d)], 1.75, m['bright'])
    ring((x, y + 15.6, d), 1.75, 0.34, m['old'], (0, 1, 0))
    slab(rounded([(-3.1, -1.1), (3.1, -1.1), (3.1, 1.1), (-3.1, 1.1)], 0.7), (x, y + 14.0, d + 1.4), 1.7, m['band'], bevel=0.45)
    rivets([(x - 2.2, y + 14.0, d + 2.4), (x + 2.2, y + 14.0, d + 2.4)], 0.5, m['bright'])


# ---------------------------------------------------------------- head

HEAD = (0, 57)
NECK = 3  # units royal.ts stands him higher than he is modelled here
EYE = (7.7, 73.4, 5.4)
SKULL = R.bulge(0, 69.5, 0, 17.6, 15.6, 15.5, 2.7)


def head(m):
    egg((0, 70.2, 0), (17.6, 15.2, 15), m['skin'], 2.75, seg=72, taper=0.05)
    egg((0, 60.5, 5.5), (12.6, 6.6, 11.5), m['skin'], 2.5)  # a chin to look down over
    for s in (-1, 1):
        # a marble wig: two rolls over each ear, tied in old gold
        for i, (x, y, r) in enumerate(((17.9, 68.4, 4.4), (17.0, 61.0, 3.7))):
            turned((s * x, y, -1), [(r * 0.55, -5.5), (r, -4.4), (r, 4.4), (r * 0.62, 5.6), (r * 0.5, 5.2), (0.01, 5.0)], m['marble'], (s * 0.12, 0, 1), seg=40)
            pts = [(s * (x + 0.6) + s * math.cos(t * 9) * r * 0.62 * (1 - t * 0.75), y + math.sin(t * 9) * r * 0.62 * (1 - t * 0.75), 4.9) for t in [k / 24 for k in range(25)]]
            pipe(pts, 0.42, m['old'])
        d = 11.4
        ball((s * EYE[0], EYE[1], d - 1.2), EYE[2] * 1.17, m['old'], (1, 1, 0.8))
        ball((s * EYE[0], EYE[1], d), EYE[2], m['white'])
        egg((s * 10.6, 64.4, 11.8), (3.9, 2.9, 2.8), m['skin'], 2.2)  # well-fed cheeks
    # a keyhole for a nose
    slab([(a * 0.86, b) for a, b in circle(3.1, 32)], (0, 69.0, 15.6), 2.6, m['brass'], bevel=0.8)
    slab(circle(1.0, 20), (0, 69.9, 17.1), 0.5, m['deep'], bevel=0)
    slab([(-0.5, 0.6), (0.5, 0.6), (0.95, -1.8), (-0.95, -1.8)], (0, 69.2, 17.1), 0.5, m['deep'], bevel=0)


PEAKS = [(-64, 98.0), (-33, 102.6), (0, 105.4), (33, 102.6), (64, 98.0)]  # where the five gems sit: angle and height
CROWN = (0, 81.5)


def around(a, h, r=17.6):
    """A place on the crown's wall: angle from the front, height in the picture; the band sags in front, so it is round."""
    t = math.radians(a)
    k = 1 + (h - 82) * 0.011
    return (math.sin(t) * r * k, h - 2.6 * math.cos(t) + 1.2, math.cos(t) * r * 0.82 * k)


def crown(m):
    """A wall of old gold with five points, velvet inside; the gems are parts of their own."""
    def top(a):
        h = 87.6
        for pa, ph in PEAKS:
            d = abs(a - pa) / 15.5
            if d < 1:
                h = max(h, 87.6 + (ph - 4.2 - 87.6) * (1 - d) ** 0.86)
        return h
    n = 150
    bm = bmesh.new()
    rows = []
    for k in range(8):
        outer = k < 4
        t = (k if outer else 7 - k) / 3
        row = []
        for i in range(n):
            a = -180 + 360 * i / n
            x, y, d = around(a, 81 + (top(a) - 81) * t, 17.6 if outer else 16.4)
            row.append(bm.verts.new(P(x, y, d)))
        rows.append(row)
    for k in range(8):
        for i in range(n):
            bm.faces.new((rows[k][i], rows[k][(i + 1) % n], rows[(k + 1) % 8][(i + 1) % n], rows[(k + 1) % 8][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    B.add(bm, m['band'], smooth=True)
    egg((0, 88, -1), (15.8, 9.5, 13), m['velvet'], 2.2)
    for h, r, mat in ((81.4, 1.35, 'brass'), (87.0, 0.85, 'brass')):
        pipe([around(-100 + 5 * i, h, 18.0) for i in range(41)], r, m[mat])
    for i in range(13):  # stones along the band
        q = around(-78 + 13 * i, 84.3, 18.0)
        if i % 2:
            ball(q, 0.95, m['bright'], (1, 1, 0.7), seg=16)
        else:
            ball(q, 1.55, m['leaf'], (1.15, 0.95, 0.7), seg=20)
    for pa, ph in PEAKS:  # a ridge up each point and the cup its gem sits in
        pipe([around(pa, h, 17.9) for h in (88.2, ph - 7, ph - 4.4)], 0.75, m['brass'], [1.2, 0.9, 0.7])
        x, y, d = around(pa, ph - 4.0, 17.7)
        turned((x, y, d), [(1.0, -0.8), (2.2, 0.6), (2.5, 1.6), (2.0, 1.8), (0.01, 1.2)], m['brass'], (0, 1, 0.2), seg=28)


def gem_at(i):
    x, y, _ = around(*PEAKS[i], 17.7)
    return x, y


def crown_gem(m, lit, i=2):
    """A cut stone, asleep in the crown's own picture, or alight: then it is laid over the sleeping one."""
    x, y = gem_at(i)
    mat = T.gem('#35E6C8', 0.85) if lit else m['dim']
    o = stand(M._cut_gem(3.5, 2.6, mat, 8), x, y, 16)
    o.matrix_world = o.matrix_world @ Matrix.Rotation(math.pi / 8, 4, 'Z')
    ring((x, y, 15.8), 3.5, 0.55, m['brass'])
    if lit:
        for i in range(8):
            a = math.tau * i / 8
            r = 8.6 if i % 2 == 0 else 6.4
            pipe([(x + k * math.cos(a), y + k * math.sin(a), 14) for k in (3.9, r)], 0.6, T.glow('#A8FFEE', 1.2), [1.0, 0.1])
        halo(x - 0.8, y + 0.8, 2.6, '#FFFFFF', 0.9)


def monocle(m):
    x, y, r = EYE
    ring((x, y, 18.4), r * 1.24, 0.82, m['brass'])
    ring((x, y, 18.0), r * 1.1, 0.3, m['old'])
    slab([(-3.2, 0.6), (-2.2, 0.2), (0.2, 3.7), (-0.8, 4.1)], (x, y, 19), 0.05, m['glass'], bevel=0)
    ball((x + r * 1.22, y - 1.4, 18.6), 1.1, m['brass'], seg=16)


def cord(m):
    """The monocle's cord, from his ear to nowhere in particular: it swings after him."""
    pts = [(14.6, 72, 14), (17.6, 66, 14), (17.0, 59, 14), (14.6, 54.4, 15), (12.6, 56.4, 15)]
    R.cable(pts, 0.42, m['old'])
    ball((12.6, 56.4, 15), 0.9, m['brass'], seg=14)


def moustache(m):
    for s in (-1, 1):
        pts = [(0.4, 66.1), (4.0, 65.0), (8.4, 63.6), (13.2, 64.2), (17.0, 67.4), (17.6, 71.2), (14.8, 73.0), (13.0, 70.8), (14.6, 69.4)]
        R.cable([(s * x, y, 17.6 - 0.02 * x * x) for x, y in pts], 1.5, m['brass'], [0.85, 1.25, 1.2, 0.95, 0.72, 0.58, 0.46, 0.38, 0.3])
        pipe([(s * x, y + 0.1, 18.7 - 0.02 * x * x) for x, y in ((2.2, 66.1), (5.6, 65.2), (9.4, 64.5), (13, 65.2))], 0.24, m['old'], [0.3, 1, 1, 0.3])
    ball((0, 66.0, 18.2), 1.5, m['old'], (1, 0.9, 0.7))


def pupils(m):
    for s in (-1, 1):
        at = (s * EYE[0], EYE[1])
        g = R.face(*at, 11.4)
        big = EYE[2] * U
        for half, k, mat in ((0.62, 1.01, T.paint('#063A34', 0.15, 1.0)), (0.53, 1.02, T.glow('#17A08C', 0.55)), (0.3, 1.035, m['deep'])):
            T._disc(big * k, half, mat).matrix_world = g
        T._disc(big * 1.028, 0.28, T.glow('#5FE3CC', 0.7)).matrix_world = g @ Matrix.Rotation(0.27, 4, 'X')
        for x, y, r in ((-1.25, 1.55, 0.9), (1.3, -1.2, 0.4)):
            ball((at[0] + x, at[1] + y, 16.7), r, T.glow('#FFFFFF', 1.7), seg=16)


def lids(m, mood):
    """Lids of marble and brows of brass. One brow is always a little higher: he does not think much of you."""
    r = EYE[2] * U
    # upper lid (radii over the middle), its slant, brow height and turn; one set for each side, left and right
    per = {'open': ((0.34, 0.06, 6.0, 8), (0.52, 0.0, 8.4, -10)), 'half': ((0.02, 0.0, 5.2, 0), (0.12, 0.0, 6.6, -8)),
           'angry': ((0.3, 0.42, 5.0, 24), (0.3, 0.42, 5.0, 24)), 'hurt': ((None, 0, 6.0, -20), (None, 0, 6.0, -20)),
           'dizzy': ((0.72, -0.2, 7.6, -14), (0.72, -0.2, 8.4, -18)), 'shut': ((None, 0, 6.6, -10), (None, 0, 7.4, -14)),
           'sly': ((-0.06, 0.12, 4.9, 12), (0.62, -0.1, 10.0, -20))}[mood]
    line = T.line_mat()
    for s, (cut, slant, by, bt) in zip((-1, 1), per):
        g = R.face(s * EYE[0], EYE[1], 11.4)

        def on(x, y, k=1.12):
            return Vector((x * r, y * r, math.sqrt(max(0.05, 1 - x * x - y * y)) * r)) * k

        def draw(pts, w, k=1.12, radii=None):
            o = T.tube([on(x, y, k) for x, y in pts], w * r, line, radii)
            o.matrix_world = g

        if mood == 'dizzy':
            T.sphere((0, 0, 0), r * 1.02, m['white']).matrix_world = g
            draw([(math.cos(s * (t * 2.3 * math.tau + 0.6)) * 0.7 * t, math.sin(s * (t * 2.3 * math.tau + 0.6)) * 0.7 * t)
                  for t in (i / 60 for i in range(61))], 0.085, 1.04, [0.8 + 0.4 * i / 60 for i in range(61)])
        if cut is None:
            T.sphere((0, 0, 0), r * 1.1, m['lid']).matrix_world = g
            if mood == 'hurt':
                draw([(-s * 0.72, 0.3), (-s * 0.2, 0.02), (s * 0.35, -0.16), (s * 0.78, -0.2)], 0.17, 1.14, [0.7, 1.1, 1.1, 0.6])
                draw([(-s * 0.62, -0.18), (-s * 0.1, -0.3), (s * 0.4, -0.42)], 0.07, 1.14, [0.5, 1, 0.4])
            else:
                draw([(-0.74, -0.24), (-0.42, 0.12), (0, 0.27), (0.42, 0.12), (0.74, -0.24)], 0.17, 1.14, [0.6, 1.1, 1.2, 1.1, 0.6])
        else:
            lean = -s * slant
            T._dome(r * 1.1, m['lid'], keep_above=cut, slant=lean).matrix_world = g
            no, along = Vector((math.sin(lean), math.cos(lean))), Vector((math.cos(lean), -math.sin(lean)))
            half = math.sqrt(max(0.02, 1 - cut * cut))
            q = [no * cut + along * half * 0.97 * (i / 10 - 1) for i in range(21)]
            o = T.tube([Vector((v.x * r, v.y * r, math.sqrt(max(0, 1 - v.length_squared)) * r)) * 1.1 for v in q], r * 0.08, line)
            o.matrix_world = g
            T._dome(r * 1.08, m['lid'], keep_below={'half': -0.5, 'angry': -0.55, 'sly': -0.55}.get(mood, -0.72), slant=-lean * 0.4).matrix_world = g
        # a brow of brass that ends in a curl
        t = math.radians(s * bt)
        c, n = (s * (EYE[0] + 0.4), EYE[1] + by), (math.cos(t), math.sin(t))
        w = [(-5.6, -0.7), (-2.8, 0.7), (0.6, 1.1), (4.0, 0.3), (6.2, -0.4), (7.0, 1.0)]
        R.cable([(c[0] + s * a * n[0] - b * n[1], c[1] + s * a * n[1] + b * n[0], 17.2 - 0.03 * a * a) for a, b in w], 1.5, m['band'],
                [0.7, 1.15, 1.2, 0.9, 0.55, 0.3])


MOUTH = (0, 61.4)


def mouth(m, mood):
    x, y = MOUTH
    d = 17.0
    lip = m['ink']
    if mood == 'shut':  # one corner up: contempt, politely
        pts = [(-5.6, -0.3), (-2.4, -0.9), (1.2, -0.7), (4.2, 0.4), (6.0, 2.0)]
        R.cable([(x + a, y + b, d + 0.4) for a, b in pts], 0.72, lip, [0.5, 1.0, 1.1, 1.0, 0.5])
        return
    if mood == 'o':
        slab([(a * 1.0, b * 1.12) for a, b in circle(3.3, 32)], (x, y - 0.4, d), 1.6, m['skin'], bevel=0.6)
        slab([(a, b * 1.15) for a, b in circle(2.1, 28)], (x, y - 0.4, d + 1.1), 0.3, m['deep'], bevel=0)
        pipe([(x + a, y - 0.4 + b * 1.15, d + 1.2) for a, b in circle(2.3, 32)], 0.5, lip, cyclic=True)
        return
    w, up, low = {'talk': (5.4, 1.5, 3.4), 'roar': (8.8, 3.2, 6.2)}[mood]
    k = 0.8 if mood == 'talk' else 0.35
    rim = rounded([(-w, up * 0.4), (-w * 0.5, up), (w * 0.5, up), (w, up * (0.4 + k)), (w * 0.62, -low), (-w * 0.62, -low)], 2.6, 6)
    slab(rim, (x, y, d), 1.0, m['deep'], bevel=0)
    slab([(a * 0.6, b * 0.42 - low * 0.42) for a, b in rim], (x, y, d + 0.6), 0.5, T.paint('#A0344A', 0.4, 0.5), bevel=0.2)
    pipe([(x + a, y + b, d + 0.8) for a, b in rim], 0.75, lip, cyclic=True)
    n = 5 if mood == 'roar' else 4
    tw = w * 1.36 / n
    for i in range(n):  # small even teeth, one of them gold
        t = (i - (n - 1) / 2) * tw
        slab(rounded([(-tw * 0.44, 0), (tw * 0.44, 0), (tw * 0.4, -up * 0.72 - 0.5), (-tw * 0.4, -up * 0.72 - 0.5)], 0.4, 3), (x + t, y + up - 0.35, d + 1.0), 0.9,
             m['brass' if i == n - 2 else 'ivory'], bevel=0.2)
    if mood == 'roar':
        for i in range(4):
            t = (i - 1.5) * tw * 0.8
            slab(rounded([(-tw * 0.34, 0), (tw * 0.34, 0), (tw * 0.32, 1.7), (-tw * 0.32, 1.7)], 0.4, 3), (x + t, y - low + 0.4, d + 1.0), 0.9, m['ivory'], bevel=0.2)


def collar(m, low=0.0):
    """An ermine ruff. It belongs to the head, so it hides his neck whichever way he looks."""
    path = [(-18.6, 61.6), (-17.6, 58.4), (-14.4, 55.8), (-10, 54), (-5, 53), (0, 52.6), (5, 53), (10, 54), (14.4, 55.8), (17.6, 58.4), (18.6, 61.6)]
    path = [(x, y + low) for x, y in path]
    rnd = random.Random(16)
    pts = [(x, y + 2.6, 15.5 - 0.03 * x * x) for x, y in path]
    pipe(pts, 3.1, m['fur'], [0.7] + [1.0] * 9 + [0.7])
    for (x0, y0, d0), (x1, y1, d1) in zip(pts, pts[1:]):  # tufts
        for k in range(5):
            t = k / 5
            q = (x0 + (x1 - x0) * t + rnd.uniform(-0.6, 0.6), y0 + (y1 - y0) * t + rnd.choice((-2.1, -0.8, 1.0, 2.1)), d0 + (d1 - d0) * t + 2.0)
            ball(q, rnd.uniform(1.3, 1.8), m['fur'], seg=16)
    for x, y in ((-15.8, 59.6), (-11.8, 56.4), (-6.6, 56.6), (-2.0, 54.0), (3.6, 56.0), (8.6, 55.0), (13.2, 57.8), (17.0, 61.0)):
        ball((x, y + low, 21.2 - 0.03 * x * x), 0.95, m['ink'], (0.75, 1.45, 0.6), seg=14)


# ---------------------------------------------------------------- arms, hanging straight down

def upper(m, s):
    """Marble under the green pauldron and over the green forearm, so that the arm reads as one from far away."""
    (x, y), (ex, ey) = SHOULDER, ELBOW
    x, ex = x * s, ex * s
    ax = Vector((ex - x, ey - y, 0)).normalized()
    top = Vector((x, y, 4))
    ball(tuple(top), 5.4, m['marble'])
    turned(tuple(top), [(5.2, 0), (5.7, 4), (5.6, 9), (4.9, 14), (4.5, 17.2)], m['marble'], tuple(ax), seg=48)
    ring(tuple(top + ax * 6.4), 5.75, 0.95, m['band'], tuple(ax))  # the rest stays bare: between brass and brass only marble shows
    for a in (-40, 0, 40):
        n = Vector((-ax.y, ax.x, 0)) * math.sin(math.radians(a)) + Vector((0, 0, math.cos(math.radians(a))))
        ball(tuple(top + ax * 6.4 + n * 6.5), 0.75, m['bright'], seg=14)
    ball((ex, ey, 4), 4.4, m['band'])


def lower(m, s):
    """A flared cuff of enamel that hangs in a brass hinge: the cop at its top sits on the end of the upper arm."""
    (x, y), (wx, wy) = ELBOW, WRIST
    x, wx = x * s, wx * s
    ax = Vector((wx - x, wy - y, 0)).normalized()
    top = Vector((x, y, 7))
    turned(tuple(top), [(3.9, 1), (4.7, 3.4), (5.7, 6.6), (7.3, 11.8), (6.8, 12.4), (5, 12.2)], m['enamel'], tuple(ax), seg=48)
    ring(tuple(top + ax * 5.4), 5.4, 0.7, m['band'], tuple(ax))
    ring(tuple(top + ax * 11.8), 7.1, 1.05, m['band'], tuple(ax))
    for i in range(2):
        q = top + ax * (7.4 + 2.3 * i) + Vector((0, 0, 6.6 + 0.8 * i))
        ball(tuple(q), 0.85, m['brass'], (1, 1, 0.7), seg=16)
    front = (x, y, 8.5)
    turned(front, [(5.0, -2), (5.3, 0), (5.0, 1.4), (4.2, 2.2), (3.9, 1.9), (3.4, 2.4), (2.0, 3.2), (0.01, 3.5)], m['brass'], seg=56)
    ring((x, y, 10.6), 3.9, 0.35, m['ink'])
    turned((x, y, 11.4), [(1.9, 0), (1.9, 0.9), (1.4, 1.5), (0.01, 1.7)], m['bright'], seg=28)


def on(c, size, p, x, y):
    """How far an egg's front stands out at x, y."""
    k = 1 - abs((x - c[0]) / size[0]) ** p - abs((y - c[1]) / size[1]) ** p
    return c[2] + size[2] * max(0.0, k) ** (1 / p)


def seam(m, c, size, p, a, b, n=4):
    """A fold in the leather with stitches along it, on an egg's front."""
    pts = [(a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8) for i in range(9)]
    pipe([(x, y, on(c, size, p, x, y) - 0.05) for x, y in pts], 0.42, m['fold'])
    for i in range(n):
        q = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for t in ((i + 0.18) / n, (i + 0.82) / n)]
        pipe([(x, y, on(c, size, p, x, y) + 0.36) for x, y in q], 0.25, m['stitch'])


def wristband(m, s):
    """The rolled cuff of the glove, with a seam under the roll and a button."""
    x, y = WRIST[0] * s, WRIST[1]
    turned((x, y + 1.5, 9), [(4.6, 0), (4.7, -4), (4.7, -4.6)], m['glove'], (0, 1, 0), seg=40)
    ring((x, y - 1.7, 9), 5.0, 1.55, m['glove'], (0, 1, 0))
    ring((x, y - 3.4, 9), 5.3, 0.42, m['stitch'], (0, 1, 0))
    ball((x + s * 2.6, y - 1.7, 15.0), 0.95, m['brass'], (1, 1, 0.6), seg=18)


def signet(m, at, turn=0.0):
    """A gold ring round a finger, with a stone cut in eight."""
    x, y, z = at
    a = math.radians(turn)
    ring((x, y, z - 1.7), 2.2, 0.62, m['band'], (math.cos(a), math.sin(a), 0))
    turned((x, y, z + 0.2), [(1.9, -0.3), (2.05, 0.3), (1.8, 0.7)], m['brass'], seg=28)
    spike((x, y, z + 0.4), (0, 0.05, 1), 1.75, 1.5, T.gem('#148A6C', 0.12), sides=8, shoulder=0.35)  # darker than the honest gem


def fist(m, s):
    """A gloved fist round the staff: back of the hand outside, four fingers folded over the front, the thumb across them."""
    x, y = WRIST[0] * s, WRIST[1] - 10.4
    wristband(m, s)
    egg((x - s * 0.6, y + 0.3, 9), (6.0, 7.4, 6.4), m['fold'], 2.6)
    c, size = (x + s * 3.0, y + 0.5, 10), (5.0, 7.9, 6.0)
    egg(c, size, m['glove'], 2.5)
    for i in range(4):
        fy = y + 5.5 - i * 3.75
        tip = (4.6, 6.0, 5.7, 4.2)[i]
        path = [(x + s * 2.6, fy + 0.2, 14.4), (x + s * 0.4, fy, 16.8), (x - s * 2.6, fy - 0.2, 16.6), (x - s * tip, fy - 0.5, 14.4)]
        pipe(path, 1.6, m['glove'], [1.0, 1.08, 1.04, 0.95])
        ball(path[0], 1.8, m['glove'], (1.05, 0.95, 1), seg=24)
        ball(path[-1], 1.6 * 0.95, m['glove'], seg=24)
        if i < 3:
            seam(m, c, size, 2.5, (x + s * 4.5, fy - 1.5), (x + s * 7.2, fy + 0.1), 2)
    way = [(x - s * 4.6, y + 7.4, 11.5), (x - s * 5.6, y + 4.6, 16.5), (x - s * 3.4, y + 2.6, 19.2), (x - s * 0.4, y + 1.6, 19.6)]
    pipe(way, 2.15, m['glove'], [1.15, 1.1, 1.0, 0.9])
    ball(way[-1], 2.15 * 0.9, m['glove'], seg=24)
    signet(m, (x - s * 0.6, y + 5.5 - 7.5, 18.6))


def hand(m, s):
    """Open, back to the player: a shrug, a flourish, a hand on the hip or before the mouth."""
    x, y = WRIST[0] * s, WRIST[1] - 8.6
    wristband(m, s)
    c, size = (x, y + 0.4, 9), (7.0, 6.4, 4.6)
    egg(c, size, m['glove'], 2.7)
    for i in range(4):
        a = math.radians(s * (-23 + 15.5 * i))
        q = Vector((x + s * (i - 1.5) * 3.55, y - 4.2 + (0.0, -0.7, -0.6, 0.4)[i], 10.2))
        u = Vector((math.sin(a), -math.cos(a), 0))
        n = (6.8, 7.9, 7.4, 5.6)[i]
        end = q + u * n
        pipe([tuple(q), tuple(q + u * n * 0.5 + Vector((0, 0, 1.0))), tuple(end)], 1.85, m['glove'], [1.0, 1.0, 0.9])
        ball(tuple(end), 1.85 * 0.9, m['glove'], seg=24)
        ball(tuple(q + Vector((0, 0, 1.6))), 1.95, m['glove'], (1, 1, 0.75), seg=24)
        crease = q + u * n * 0.55 + Vector((0, 0, 2.55))
        v = Vector((-u.y, u.x, 0))
        pipe([tuple(crease - v * 1.1 - Vector((0, 0, 0.35))), tuple(crease), tuple(crease + v * 1.1 - Vector((0, 0, 0.35)))], 0.3, m['fold'])
        if i == 2:
            signet(m, tuple(q + u * 2.5 + Vector((0, 0, 2.6))), math.degrees(a) - 90)
        if i < 3:  # between the knuckles, up to the cuff
            seam(m, c, size, 2.7, (x + s * (i - 1.0) * 3.4, y - 2.6), (x + s * (i - 1.0) * 2.5, y + 4.3), 4)
    way = [Vector((x - s * 4.4, y + 1.6, 10)), Vector((x - s * 7.6, y - 1.0, 11)), Vector((x - s * 9.6, y - 4.6, 10.6))]
    pipe([tuple(v) for v in way], 2.2, m['glove'], [1.25, 1.05, 0.88])
    ball(tuple(way[-1]), 2.2 * 0.88, m['glove'], seg=24)


def blow(m):
    """A gloved fist straight at the player, signet ring first, out of an enamel cuff."""
    x, y = 0, 45
    turned((x, y - 2, -20), [(17, 0), (20, 4), (22.4, 10), (22.6, 12), (20.4, 12.6), (18, 11)], m['enamel'], seg=72)
    ring((x, y - 2, -8), 21.6, 1.5, m['band'])
    for i in range(16):
        a = math.tau * (i + 0.5) / 16
        ball((x + 21.6 * math.cos(a), y - 2 + 21.6 * math.sin(a), -6.8), 1.05, m['bright'], (1, 1, 0.8), seg=16)
    slab(circle(19.6, 48), (x, y - 2, -7), 1, m['deep'], bevel=0)
    before = set(bpy.context.scene.objects)
    egg((x, y + 0.2, -1), (18.4, 15.2, 11), m['palm'], 2.8, seg=72)
    for i in range(4):
        fx = x + (i - 1.5) * 9.0
        dy = (-0.4, 1.4, 1.0, -1.3)[i]
        egg((fx, y + 6.9 + dy, 11), (4.25, 6.7, 8.5), m['glove'], 2.5, seg=48)
        egg((fx, y - 4.6 + dy * 0.5, 11.5), (4.05, 4.6, 7), m['glove'], 2.5, seg=48)
    egg((x + 3.0, y - 12.2, 14.5), (12.0, 4.2, 6.6), m['glove'], 2.5, seg=48, turn=6)
    egg((x - 8.4, y - 11.6, 18.5), (4.8, 3.5, 3.6), m['palm'], 2.3, seg=36, turn=8)
    egg((x - 8.8, y - 11.5, 19.6), (4.0, 2.7, 3.2), m['glove'], 2.3, seg=36, turn=8)
    # the signet
    fx, fy = x - 0.5 * 9.0, y + 6.6
    ring((fx, fy - 2.4, 12), 4.7, 1.35, m['band'], (0, 1, 0.12))
    turned((fx, fy, 17.5), [(4.6, 0), (4.8, 2.2), (4.0, 3.2), (3.3, 3.0), (3.2, 2.6), (0.01, 2.6)], m['brass'], seg=40)
    slab(circle(3.0, 32), (fx, fy, 20.4), 0.8, m['leaf'], bevel=0.3)
    slab([(-2, -1.2), (2, -1.2), (2.1, 1.3), (1, 0.2), (0, 1.8), (-1, 0.2), (-2.1, 1.3)], (fx, fy, 21), 0.6, m['band'], bevel=0.15)
    bpy.context.view_layer.update()
    c = P(0, 44, 0)  # the hand comes out of the cuff, over its rim
    big = Matrix.Translation(c) @ Matrix.Scale(1.17, 4) @ Matrix.Translation(-c)
    for o in set(bpy.context.scene.objects) - before:
        o.matrix_world = big @ o.matrix_world


# ---------------------------------------------------------------- the sceptre: staff, head and gem, held in his right fist

GRIP = (WRIST[0], WRIST[1] - 10.4)
SCEPTRE = (GRIP[0], GRIP[1] + 26)


def staff(m):
    x, y = GRIP
    pipe([(x, y - 23.4, 9), (x, y + 26, 9)], 1.35, m['band'])
    for h, r in ((-22.4, 1.9), (-9.4, 1.9), (9.4, 1.9), (23.6, 2.1)):
        turned((x, y + h, 9), [(1.4, -1.6), (r, -0.8), (r, 0.8), (1.4, 1.6)], m['brass'], (0, 1, 0), seg=28)
    for i in range(9):  # a ribbon of enamel wound up the shaft
        a = i * 0.8
        ball((x + math.sin(a) * 1.05, y + 11.2 + i * 1.3, 9 + 1.0), 0.62, m['enamel'], (1.5, 0.7, 0.6), seg=14, turn=35)
    ball((x, y - 24, 9), 1.7, m['bright'], seg=20)


def sceptre_head(m):
    x, y = SCEPTRE
    turned((x, y, 9), [(1.4, -1), (3.0, 0), (3.6, 1.2), (2.4, 2.4), (1.6, 3.0)], m['brass'], (0, 1, 0), seg=36)
    for s in (-1, 1):  # two arms like a lily, and one in front
        R.cable([(x + s * 1.0, y + 2.2, 9), (x + s * 5.2, y + 4.4, 9), (x + s * 5.8, y + 8.6, 9), (x + s * 3.4, y + 11.6, 9), (x + s * 5.0, y + 13.6, 9)], 1.1,
                m['band'], [1.0, 1.2, 1.0, 0.7, 0.35])
        ball((x + s * 5.6, y + 6.6, 9.6), 1.35, m['brass'], seg=18)
    R.cable([(x, y + 2, 11), (x, y + 3.4, 14), (x, y + 6, 14.4)], 0.95, m['band'], [1, 1, 0.4])


def sceptre_gem(m):
    x, y = SCEPTRE
    spike((x, y + 3.4, 10), (0, 1, 0.08), 3.1, 13.2, T.gem('#1E8C7C', 0.14), sides=8, shoulder=0.52)


# ---------------------------------------------------------------- loose bits and props

def cape(m, s):
    """Half a short cape of ruby velvet, falling in folds from the shoulder."""
    nx, ny = 36, 16
    bm = bmesh.new()
    rows = []
    for j in range(ny + 1):
        t = j / ny
        row = []
        for i in range(nx + 1):
            k = i / nx
            x0, x1 = 1.0, 24 + 11 * t ** 0.75
            fold = math.cos(k * 21 + 0.6)
            row.append(bm.verts.new(P(s * (x0 + (x1 - x0) * k), 60 - (44 - 5 * k) * t - 1.5 * fold * t + 2.0 * math.sin(k * 3) * (1 - t), -12 + fold * 2.4 * t + 3 * t)))
        rows.append(row)
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
    hem = [v.co.copy() for v in rows[-1]]
    side = [r[-1].co.copy() for r in rows]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = B.add(bm, m['velvet'], smooth=True)
    o.modifiers.new('s', 'SOLIDIFY').thickness = 0.6 * U
    T.tube(hem, 1.15 * U, m['band'])
    T.tube(side, 0.8 * U, m['band'])


def keys(m):
    x, y = -19.4, 16.0
    d = 20
    for i in range(2):
        ring((x, y - 1.2 - i * 2.2, d), 1.35, 0.42, m['bright'], (1, 0, 0.35) if i % 2 else (0.35, 0, 1))
    c = y - 6.2
    ring((x, c, d), 2.2, 0.5, m['brass'])
    for i, (a, mat, n) in enumerate(((-24, 'band', 6.2), (22, 'bright', 6.0), (0, 'brass', 7.2))):
        key(m, x + math.sin(math.radians(a)) * 1.8, c - 1.6, d + i * 0.7, a, n, m[mat], 1.0)


def key(m, x, y, d, turn, n, mat, k):
    """A key hanging from its bow at (x, y)."""
    t = math.radians(turn)
    u, v = Vector((math.sin(t), -math.cos(t), 0)), Vector((math.cos(t), math.sin(t), 0))
    o = Vector((x, y, d))
    ring(tuple(o + u * 1.3 * k), 1.6 * k, 0.52 * k, mat)
    pipe([tuple(o + u * 2.8 * k), tuple(o + u * n * k)], 0.6 * k, mat)
    for h in (n - 0.5, n - 2.2):
        pipe([tuple(o + u * h * k), tuple(o + u * h * k + v * 2.0 * k)], 0.5 * k, mat)


def money(m, at):
    x, y = at
    coin((x, y, FRONT + 4), 3.0, m['band'], 1.0, (0, 0, 1))
    slab([(-1.5, -1.0), (1.5, -1.0), (1.6, 0.9), (0.75, 0.1), (0, 1.3), (-0.75, 0.1), (-1.6, 0.9)], (x, y, FRONT + 4.6), 0.6, m['brass'], bevel=0.15)


def prize_key(m):
    """The key he hands over in the end."""
    x, y = 0, 45
    slab(circle(3.9, 40), (x, y + 6.6, 0), 1.8, m['brass'], bevel=0.6)
    slab(circle(2.0, 28), (x, y + 6.6, 1.0), 0.6, T.gem('#2FD9B8', 0.4), bevel=0.2)
    for a in (0, 120, 240):
        t = math.radians(90 + a)
        ball((x + 4.4 * math.cos(t), y + 6.6 + 4.4 * math.sin(t), 0), 1.5, m['band'], seg=20)
    pipe([(x, y + 3, 0), (x, y - 9.4, 0)], 1.15, m['brass'])
    turned((x, y + 1.6, 0), [(1.2, -1), (1.9, -0.4), (1.9, 0.4), (1.2, 1)], m['band'], (0, 1, 0), seg=24)
    for h, n in ((-8.8, 4.6), (-5.6, 3.6)):
        slab(rounded([(0, -1.0), (n, -1.0), (n, 1.0), (0, 1.0)], 0.3), (x, y + h, 0), 1.6, m['brass'], bevel=0.3)


def heart(m):
    """The crystal of the place, for the moment the strongroom stands open."""
    for i, (x, h, r, lean) in enumerate(((-6.2, 13, 3.2, -0.42), (6.4, 12.4, 3.0, 0.45), (-3, 18, 3.8, -0.18), (3.4, 17, 3.7, 0.2), (0, 23, 4.9, 0.0))):
        spike((x, 35, i * 1.2), (lean, 1, 0.12), r, h, T.gem('#25C9A8' if i < 4 else '#8AF6DF', 0.24), spin=0.3 + i * 0.2)
    rnd = random.Random(4)
    for i in range(12):
        coin((-9 + 1.65 * i, 34.4 + rnd.uniform(-0.8, 0.8), 5 + i % 3), 2.2, m['old' if i % 3 else 'band'], 0.8, (rnd.uniform(-0.5, 0.5), 1, rnd.uniform(0.4, 1.4)))
    halo(0, 46, 13, LIT, 0.35)


def glint(m):
    pts = []
    for i in range(8):
        r = 2.6 if i % 2 == 0 else 0.55
        a = math.tau * i / 8 + math.pi / 2
        pts.append((r * math.cos(a), r * math.sin(a)))
    slab(pts, (0, 45, 0), 0.2, T.glow('#FFE9B0', 1.4), bevel=0)


# ---------------------------------------------------------------- everything, by name

# the right arm and the right half of the cape are the left ones' pictures, mirrored by sx = -1 in the poses
SAME = dict(armUpR=dict(of='armUpL', at=SHOULDER, parent='body', z=40), armLowR=dict(of='armLowL', at=ELBOW, parent='armUpR', z=62),
            handR=dict(of='fistL', at=WRIST, parent='armLowR', z=61), loose2=dict(of='loose1', at=(18, 58), parent='body', z=8))
CRACKS = {'plate%d' % i: 'crack%d' % i for i in range(1, 7)}
SLOTS = {'eyes': 'eyesOpen', 'mouth': 'mouthShut', 'vent': 'ventOff'}


def build():
    R.begin(bounce='#4A4A1E', key=1.0, rim=0.6)
    m = stuff()
    with part('legs', (0, 0), None, 18):
        legs(m)
    with part('body', (0, 14), None, 20):
        body(m)
    for n, shape, s in ((1, CHEST, -1), (2, CHEST, 1), (5, FLANK, -1), (6, FLANK, 1)):
        with part('plate%d' % n, (s * (12 if n < 3 else 19), 55 if n < 3 else 30), 'body', 26 if n > 2 else 27):
            plate(m, n, shape, s)
    with part('bolts', DOOR, 'body', 28):
        bolts(m)
    with part('handCoin', (-WRIST[0], WRIST[1] - 10.4), 'handL', 60, line=2):
        money(m, (-WRIST[0], WRIST[1] - 10.4))
    with part('door', DOOR, 'body', 29):
        door(m)
        handle(m)
    with part('doorOpen', DOOR, 'body', 29, cell='door'):
        door_open(m)
    with part('dial', DOOR, 'body', 31, soft=True):
        dial(m)
    for n, s in ((3, -1), (4, 1)):
        with part('plate%d' % n, (s * PAD[0], PAD[1]), 'body', 44):
            epaulette(m, s)
    with part('head', HEAD, 'body', 50):
        head(m)
        collar(m, -NECK)
    with part('crown', CROWN, 'head', 49):
        crown(m)
        for i in range(5):
            crown_gem(m, False, i)
    with part('gemLit', gem_at(2), 'crown', 57, cell='vent', line=0):
        crown_gem(m, True)
    with part('pupils', (0, EYE[1]), 'head', 52, line=0):
        pupils(m)
    for mood in ('open', 'half', 'angry', 'hurt', 'dizzy', 'shut', 'sly'):
        with part('eyes' + mood.capitalize(), (0, EYE[1]), 'head', 53, cell='eyes', line=2):
            lids(m, mood)
    for mood in ('shut', 'talk', 'roar', 'o'):
        with part('mouth' + mood.capitalize(), MOUTH, 'head', 54, cell='mouth', line=2 if mood == 'shut' else 0):
            mouth(m, mood)
    with part('moustache', (0, 66), 'head', 55, line=3):
        moustache(m)
    with part('monocle', EYE[:2], 'head', 56, line=2):
        monocle(m)
        cord(m)
    with part('armUpL', (-SHOULDER[0], SHOULDER[1]), 'body', 40, soft=True):
        upper(m, -1)
    with part('armLowL', (-ELBOW[0], ELBOW[1]), 'armUpL', 62, soft=True):
        lower(m, -1)
    with part('fistL', (-WRIST[0], WRIST[1]), 'armLowL', 61, cell='handL', soft=True):  # his right one, mirrored
        fist(m, -1)
    with part('handL', (-WRIST[0], WRIST[1]), 'armLowL', 61, soft=True):
        hand(m, -1)
    with part('staff', GRIP, 'handR', 58, soft=True, line=3):
        staff(m)
        sceptre_head(m)
        sceptre_gem(m)
    with part('blow', (0, 45), None, 90, soft=True):
        blow(m)
    for state in ('Whole', 'Cracked', 'Open'):
        with part('core' + state, (0, 45), None, 95, cell='core', line=3):
            M.core(m, state.lower())
    with part('loose1', (-18, 58), 'body', 8, soft=True):
        cape(m, -1)
    with part('loose3', (-19.4, 16.0), 'body', 32, line=2):
        keys(m)
    with part('key', (0, 45), None, 92, cell='prop'):
        prize_key(m)
    with part('heart', (0, 45), None, 92, cell='prop'):
        heart(m)
    with part('glint', (0, 45), None, 92, cell='prop', line=0):
        glint(m)


def nothing(k):
    """ventOff: a gem that sleeps is already in the crown, so the sign's other cell is an empty one."""
    d = R.folder('royal', k)
    n = 8
    Image.new('RGBA', (n, n), (*rig.INK, 6)).save(os.path.join(d, 'ventOff.png'))
    with open(os.path.join(d, 'ventOff.json'), 'w') as f:
        json.dump(dict(joint=[n / 2, n / 2], at=gem_at(2), parent='crown', z=57, cell='vent'), f)


def twinkle(k):
    """The glint small and half grown: a part in the crown cannot be scaled by the code, so it grows through three cells."""
    d = R.folder('royal', k)
    if not os.path.exists(os.path.join(d, 'glint.json')):
        return
    with open(os.path.join(d, 'glint.json')) as f:
        meta = json.load(f)
    img = Image.open(os.path.join(d, 'glint.png')).convert('RGBA')
    for name, size in (('glint1', 0.42), ('glint2', 0.72)):
        w, h = (max(2, round(v * size)) for v in img.size)
        img.resize((w, h), Image.LANCZOS).save(os.path.join(d, name + '.png'))
        with open(os.path.join(d, name + '.json'), 'w') as f:
            json.dump(dict(meta, joint=[meta['joint'][0] * w / img.width, meta['joint'][1] * h / img.height]), f)


def shine(k):
    """ventOn: the lit gem with light round it, which a render with an empty background cannot hold."""
    d = R.folder('royal', k)
    raw = os.path.join(d, 'gemLit')
    if not os.path.exists(raw + '.json'):
        return
    with open(raw + '.json') as f:
        meta = json.load(f)
    img = Image.open(raw + '.png').convert('RGBA')
    r = round(11 * R.PX * k)
    jx, jy = meta['joint']
    yy, xx = np.mgrid[0:2 * r, 0:2 * r].astype(np.float32)
    q = np.clip(1 - np.hypot(xx - r, yy - r) / r, 0, 1)
    a = (q ** 1.8 * 210).astype(np.uint8)
    base = Image.fromarray(np.dstack([np.full_like(a, 70), np.full_like(a, 245), np.full_like(a, 214), a]), 'RGBA')
    base.alpha_composite(img, (max(0, round(r - jx)), max(0, round(r - jy))))
    meta['joint'] = [r, r]
    base.save(os.path.join(d, 'ventOn.png'))
    with open(os.path.join(d, 'ventOn.json'), 'w') as f:
        json.dump(meta, f)
    os.remove(raw + '.json')
    os.remove(raw + '.png')


# ---------------------------------------------------------------- the arena: a treasury hall, dark and calm in the middle

LAMP = (31.0, 134.0)  # the alarm lamps, asleep in phase 1; royal_glow lights them


def round_door(m, x, y, d, r):
    """One of the hall's other vaults: they have seen many thieves."""
    k = r / 14
    turned((x, y, d), [(r + 2.6, -2), (r + 2.8, 0.6), (r + 1.2, 1.8), (r + 0.2, 1.4), (r, 0)], m['stone'], seg=72)
    turned((x, y, d), [(r, -1), (r - 0.2, 1.2), (r - 1.8 * k, 1.8), (r - 2.2 * k, 1.0)], m['gilt'], seg=72)
    turned((x, y, d), [(r - 2.2 * k, 0.8), (r - 2.8 * k, 1.4), (0.01, 1.8)], m['door'], seg=72)
    for i in range(12):
        a = math.tau * i / 12
        ball((x + (r - 1.1 * k) * math.cos(a), y + (r - 1.1 * k) * math.sin(a), d + 1.8), 0.62 * k, m['steel'], (1, 1, 0.6), seg=12)
    ring((x, y, d + 3), 5.6 * k, 0.85 * k, m['gilt'])
    for i in range(3):
        a = math.tau * i / 3 + x
        c, q = math.cos(a), math.sin(a)
        pipe([(x - 7.6 * k * c, y - 7.6 * k * q, d + 3), (x + 7.6 * k * c, y + 7.6 * k * q, d + 3)], 0.6 * k, m['gilt'])
    ball((x, y, d + 3), 1.9 * k, m['gilt'], seg=24)


def arena_stuff():
    m = stuff()
    cool = dict(rough=0.42, coat=0.35, mottle=0.6, scale=0.55, worn=0.4)
    m['wall'] = B.veins(B.cut('wall', '#15302A', '#2C5247', '#0C1D19', **cool), '#1D3D34', '#2E3A26')
    m['stone'] = B.veins(B.cut('stone', '#1F4037', '#4C7A6B', '#11271F', **cool), '#2C5347', '#55492A')
    m['pave'] = B.veins(B.cut('pave', '#2B5247', '#74A694', '#173229', **cool), '#3C6B5C', '#6E5A2C')
    m['door'] = B.cut('door', '#163A30', '#4B8270', '#0B1F19', rough=0.3, coat=0.6, mottle=0.5, scale=0.9, worn=0.5)
    m['gilt'] = B.cut('gilt', '#7C5118', '#D8A24A', '#432A0A', rough=0.32, coat=0.3, metal=0.75, mottle=0.4, scale=1.2, worn=0.5)
    m['pale'] = B.cut('pale', '#5E7F74', '#A9C6BA', '#35524A', rough=0.4, coat=0.3, mottle=0.5, scale=0.8, worn=0.4)
    m['rope'] = B.cut('rope', '#5C1022', '#A03850', '#300610', rough=0.75, mottle=0.4, scale=1.5)
    return m


def column(m, x, d, r):
    turned((x, 26, d), [(r + 3, 0), (r + 3, 3), (r + 1.6, 5), (r + 1.2, 7), (r, 8.5), (r * 0.9, 112), (r + 0.8, 113.5), (r + 1.4, 116), (r + 3.4, 121), (r + 3.6, 124)],
           m['stone'], (0, 1, 0), seg=56)
    for y in (33.6, 138):
        ring((x, y, d), r + (1.5 if y < 60 else 1.0), 1.0, m['gilt'], (0, 1, 0.06))
    for i in range(7):  # flutes, dark lines that keep it a column when it is far
        a = -1.2 + 0.4 * i
        q = lambda y, k: (x + math.sin(a) * r * k, y, d + math.cos(a) * r * k)
        pipe([q(36, 1.0), q(136, 0.92)], 0.38, m['door'])


def glow_layer():
    """Phase 2: the two alarm lamps wake, amber, and light the walls beside him. Light only, small because it is soft."""
    import numpy as np
    w, h = 384, 672
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = (xx / w - 0.5) * 100, (1 - yy / h) * 175
    a = np.zeros_like(x)
    for s in (-1, 1):
        dx, dy = x - s * LAMP[0], y - LAMP[1]
        lamp = np.exp(-(dx ** 2 + dy ** 2) / 26) * 0.95 + np.exp(-(dx ** 2 + dy ** 2) / 380) * 0.42
        down = np.clip(-dy, 0, None)  # a cone that falls outwards along the wall
        way = (dx - s * down * 0.16) / (4 + down * 0.24)
        cone = np.exp(-way ** 2 * 1.6) * np.exp(-down / 58) * (dy < 0) * 0.36
        a = 1 - (1 - a) * (1 - np.clip(lamp + cone, 0, 0.95))
    a *= 1 - 0.6 * np.exp(-(x ** 2 / 420 + (y - 84) ** 2 / 1600))  # the middle stays his
    rgb = np.stack([np.full_like(a, 238), 138 + 60 * a, 34 + 70 * a ** 2], axis=2)
    path = os.path.join(R.SHEETS, 'royal_glow.webp')
    Image.fromarray(np.dstack([rgb, a * 235]).round().astype(np.uint8), 'RGBA').save(path, 'WEBP', quality=80, method=6)
    print(path, os.path.getsize(path))


def arena(name, k):
    if name == 'glow':
        return glow_layer()
    R.begin(bounce='#3A3A18', key=0.5, rim=0.4)
    m = arena_stuff()
    rnd = random.Random({'back': 5, 'mid': 6, 'front': 9}[name])
    up = Vector((0, 0, 1))
    if name == 'back':
        slab([(-60, 0), (60, 0), (60, 190), (-60, 190)], (0, 0, -52), 2, m['wall'], bevel=0)
        for y in (34, 50, 124, 142):  # string courses
            slab([(-60, -0.9), (60, -0.9), (60, 0.9), (-60, 0.9)], (0, y, -50), 3, m['stone'], bevel=0.4)
        for x in (-10, 10):  # tall quiet panels in the middle
            pipe([(x + a, b, -50.4) for a, b in rounded([(-8, 56), (8, 56), (8, 118), (-8, 118)], 3)], 0.5, m['stone'], cyclic=True)
        for s in (-1, 1):
            round_door(m, s * 36, 69, -48, 11.5)
            round_door(m, s * 36, 104, -48, 11.5)
            column(m, s * 53, -34, 6.6)
            # the lamp on its bracket
            x, y = s * LAMP[0], LAMP[1]
            pipe([(x + s * 8, y + 8, -46), (x, y + 8, -42), (x, y + 4, -42)], 0.8, m['gilt'])
            turned((x, y - 3.2, -42), [(3.4, 0), (3.6, 0.8), (3.2, 1.4)], m['gilt'], (0, 1, 0), seg=32)
            turned((x, y - 1.8, -42), [(2.8, 0), (2.9, 3.2), (2.0, 5.2), (0.01, 5.8)], B.cut('amber', '#8A4E14', '#F0B45A', '#4A2606', rough=0.15, coat=1.0, glow=0.12), (0, 1, 0), seg=32)
            for a in (-1, 0, 1):
                pipe([(x + a * 2.9, y - 2, -40.5), (x + a * 2.9, y + 2, -40.5), (x, y + 4.4, -40.5)], 0.32, m['gilt'])
        # a beam with his crown on it closes the hall above
        slab([(-60, -5), (60, -5), (60, 5), (-60, 5)], (0, 157, -36), 6, m['stone'], bevel=0.8)
        for y in (151.6, 162.4):
            pipe([(-60, y, -32), (60, y, -32)], 0.8, m['gilt'])
        R.layer('royal', 'back', k, soft=1.3, budget=52_000, room=('#0C1814', '#14241F', '#1A2A22'))
    elif name == 'mid':
        # the round floor he stands on: green marble, a brass ring, a star of pale stone
        c = P(0, R.FLOOR - 3, -8)
        T.lathe(P(0, 12, -8), up, [(200 * U, 0), (200 * U, 0.4 * U)], m['wall'], 96)
        T.lathe(c - up * 9 * U, up, [(r * U, h * U) for r, h in ((60, 0), (62, 6), (62, 8.2), (60.5, 9))], m['pave'], 96)
        T.torus(c - up * 0.6 * U, up, 61.5 * U, 1.2 * U, m['gilt'])
        for r, mat in ((45, 'gilt'), (43.6, 'stone'), (37, 'gilt'), (36, 'pave')):
            T.lathe(c + up * (0.05 + (46 - r) * 0.01) * U, up, [(r * U, 0), (r * U, 0.35 * U)], m[mat], 96)
        for i in range(24):
            a = math.tau * i / 24
            B.orb(c + Vector((math.cos(a) * 53, math.sin(a) * 53, 0.3)) * U, 1.0 * U, m['gilt'], (1, 1, 0.5))
        for s in (-1, 1):  # velvet ropes on brass posts, to keep visitors at a distance
            posts = [(s * 40, 44.5, -26), (s * 47.5, 35, 4), (s * 45, 24, 30)]
            for x, y, d in posts:
                turned((x, y - 5, d), [(3.8, 0), (3.8, 0.8), (1.6, 2.0), (1.0, 3), (0.95, 17), (1.7, 17.8), (1.7, 18.8), (0.9, 19.4), (1.9, 21), (1.7, 22.6), (0.01, 23.6)],
                       m['gilt'], (0, 1, 0.1), seg=32)
            for (x0, y0, d0), (x1, y1, d1) in zip(posts, posts[1:]):
                pts = [(x0 + (x1 - x0) * t, y0 + 13 + (y1 - y0) * t - 9 * 4 * t * (1 - t) * 0.6, d0 + (d1 - d0) * t + 1) for t in (i / 14 for i in range(15))]
                pipe(pts, 1.35, m['rope'])
        R.layer('royal', 'mid', k, budget=54_000, stand_on=True)
    else:
        # two heaps of coins in the lower corners; the thumb works between them
        for s in (-1, 1):
            egg((s * 52, -4, 4), (25, 20, 14), m['lining'], 2.0)
            for i in range(190):
                a, q = rnd.uniform(0.02, 1.0), rnd.uniform(0, 1) ** 0.6
                x = 52 - math.sin(a * 1.57) * 26 * q
                y = -4 + math.cos(a * 1.57) * 21 * q
                coin((s * x + rnd.uniform(-0.8, 0.8), y, 14 + (1 - q) * 8 + rnd.uniform(-1, 1)), 2.6, m['gilt' if i % 3 else 'old'], 0.9,
                     (rnd.uniform(-0.8, 0.8), 1, rnd.uniform(0.2, 1.6)))
            for x, y, h, lean, mat in ((44, 12, 9, -0.5, 'crystal'), (35, 3.4, 7, 0.6, 'sapphire'), (50, 15, 10, 0.2, 'sapphire')):
                spike((s * x, y, 26), (s * lean, 1, 0.5), 2.2, h, m[mat], spin=x)
            # a goblet that has seen better parties
            ax = (s * -0.7, 0.75, 0.3)
            turned((s * 41, 6.5, 26), [(2.6, 0), (2.4, 0.7), (0.8, 1.4), (0.8, 4.6), (2.4, 6.0), (3.6, 9), (3.7, 11), (3.2, 11), (2.8, 8)], m['gilt'], ax, seg=36)
        for i in range(12):
            coin((-28 + 5.1 * i, 0.4 + rnd.uniform(-1, 1), 16), 2.6, m['gilt' if i % 2 else 'old'], 0.9, (rnd.uniform(-0.4, 0.4), 1, rnd.uniform(0.2, 1.0)))
        R.layer('royal', 'front', k, budget=50_000)


# ---------------------------------------------------------------- the trophy: his bust in bronze and stone, 192 px

def trophy():
    R.begin(bounce='#5A3A1C', key=0.95, rim=0.6)
    m = stuff()
    worn = dict(rough=0.3, coat=0.3, metal=0.8, mottle=0.5, scale=1.6, worn=0.8)
    bronze = B.cut('bronze', '#9C5F24', '#FFD48A', '#4E2A0E', **worn)
    shade = B.cut('shade', '#6E4018', '#D89A4C', '#341A08', **worn)
    rock = B.cut('rock', '#CFC6B4', '#FFFBEF', '#8F8674', rough=0.45, coat=0.25, mottle=0.5, scale=1.6, worn=0.6)
    for k in ('band', 'brass', 'bright', 'ivory', 'leaf', 'enamel'):
        m[k] = bronze
    for k in ('old', 'velvet', 'dim'):
        m[k] = shade
    for k in ('skin', 'lid', 'marble', 'fur', 'white'):
        m[k] = rock
    before = set(bpy.context.scene.objects)
    foot = egg((0, 52.5, -2), (17, 6, 11), shade, 3.0)  # a low neck under the ermine: the head is what the shelf shows
    collar(m)
    own = set(bpy.context.scene.objects)
    head(m)
    crown(m)
    for i in range(5):  # the five gems, bronze too: this one has nothing left to bluff with
        x, y = gem_at(i)
        ball((x, y, 16 - abs(i - 2) * 3), 3.3, bronze, seg=24)
    moustache(m)
    monocle(m)
    lids(m, 'open')
    mouth(m, 'shut')
    for s in (-1, 1):  # eyes as a sculptor cuts them
        T._disc(EYE[2] * U * 1.02, 0.5, shade).matrix_world = R.face(s * EYE[0], EYE[1], 11.4)
        T._disc(EYE[2] * U * 1.035, 0.27, m['ink']).matrix_world = R.face(s * EYE[0], EYE[1], 11.4)
    bpy.context.view_layer.update()
    for o in set(bpy.context.scene.objects) - own:
        o.matrix_world = Matrix.Translation(T.UP * NECK * U) @ o.matrix_world
    bust = [o for o in bpy.context.scene.objects if o not in before and o != foot]
    move, _ = T._fit(bust, (0.06, 0.035, 0.94, 0.775))
    foot.matrix_world = move @ foot.matrix_world
    T._glows.clear()
    T.plinth(0.76, 0.93)  # the same stand as the other seven, as wide and on the same line
    for o, _ in R.begin.twin:
        o.data.energy = 0
    scene = bpy.context.scene
    scene.camera.location = P(0, 50, 0) + T.TOWARD * 10
    scene.camera.data.ortho_scale = T.V
    img = T._finish(T._shoot(576, 40), 'idle').resize((192, 192), Image.LANCZOS)
    path = os.path.join(R.SHEETS, 'trophy-7.webp')
    img.save(path, 'WEBP', quality=88, method=6)
    print(path, img.getbbox(), os.path.getsize(path))


if __name__ == '__main__':
    if sys.argv[1:2] == ['arena']:
        arena(sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 1.0)
        sys.exit()
    if sys.argv[1:2] == ['trophy']:
        trophy()
        sys.exit()
    k_ = float(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[1] in ('render', 'pack', 'twins') else 1.0
    nothing(k_)
    twinkle(k_)
    R.main('royal', build, SLOTS, CRACKS, SAME)
    if sys.argv[1:2] == ['render']:
        shine(k_)
        twinkle(k_)
