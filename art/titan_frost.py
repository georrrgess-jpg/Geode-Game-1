"""Titan 5, the Glacier King, in living parts. See the steps at the top of titans_rig.py; the commands are those of titan_magma.py.

    GEAR_SCRATCH=<folder> python art/titan_frost.py render 0.25 ; ... drawn 0.25 ; ... pack 0.25 ; ... poses out.png
    GEAR_SCRATCH=<folder> python art/titan_frost.py arena back|mid|front|glow 1
    GEAR_SCRATCH=<folder> python art/titan_frost.py trophy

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
from PIL import Image, ImageChops, ImageDraw, ImageFilter  # noqa: E402

import rig  # noqa: E402
import titans_b as B  # noqa: E402
import titans_lib as T  # noqa: E402
import titans_rig as R  # noqa: E402
from titans_rig import (P, ball, cable, halo, inset, mirror, part, pipe, ring, rivets, rounded, shell, slab, spike, stand,  # noqa: E402
                        stone, turned)

SHOULDER, ELBOW, WRIST = (19.5, 52.0), (25.5, 40.0), (28.5, 27.0)  # the right side; the left is its mirror
HEAD = (0, 52)
EYE = (7.7, 69.6, 5.6)
MOUTH = (0, 53.6)
COLD, NAVY = '#8FE0F5', '#0E2036'

# half width and depth of the robe at a height
ROBE = [(0, 31, 23), (8, 29.4, 22), (18, 26.6, 20), (30, 23.6, 18), (42, 21.2, 16), (52, 19, 14), (58, 14.5, 11)]


def girth(y):
    ys = [r[0] for r in ROBE]
    return float(np.interp(y, ys, [r[1] for r in ROBE])), float(np.interp(y, ys, [r[2] for r in ROBE]))


def front(x, y):
    """How far the robe stands out at a place, for what lies on it."""
    rx, rd = girth(y)
    return rd * math.sqrt(max(0.02, 1 - (x / (rx * 1.04)) ** 2))


def stuff():
    """Robes of pale sea ice, a body of deep blue crystal, hoarfrost for fur, dark slate, old gold for what he is vain about."""
    return dict(
        ice=B.cut('ice', '#58B4DC', '#D4F6FF', '#2F86B8', rough=0.17, coat=0.7, mottle=0.5, scale=1.6, top='#C2ECFA', worn=0.8, glow=0.03),
        pale=B.cut('pale', '#92D6EC', '#F2FFFF', '#54AACF', rough=0.18, coat=0.7, mottle=0.45, scale=1.8, top='#DDF6FD', worn=0.85, glow=0.03),
        teal=B.cut('teal', '#2F8DAE', '#A8E8F5', '#1B607F', rough=0.2, coat=0.6, mottle=0.5, scale=1.6, worn=0.75),
        deep=B.cut('deep', '#1B4F9C', '#77C4F0', '#0E2F6C', rough=0.1, coat=0.9, mottle=0.55, scale=1.3, worn=0.6, glow=0.06),
        slate=B.cut('slate', '#2C3E4E', '#8FA9B8', '#17242F', rough=0.42, coat=0.25, mottle=0.5, scale=1.7, worn=0.75),
        snow=B.cut('snow', '#DCEDF6', '#FFFFFF', '#9AC6DE', rough=0.62, coat=0.0, mottle=0.42, scale=2.4, bump=0.3),
        rime=B.cut('rime', '#CDE8F3', '#FFFFFF', '#86BDD8', rough=0.34, coat=0.35, mottle=0.5, scale=2.2, worn=0.6),
        lock=B.cut('lock', '#A5D3E6', '#F4FDFF', '#649FC0', rough=0.36, coat=0.35, mottle=0.45, scale=2.0, worn=0.5),
        face=B.cut('face', '#4C9CC2', '#BFEBF7', '#2E7299', rough=0.34, coat=0.35, mottle=0.42, scale=1.5, worn=0.6),
        rosy=B.cut('rosy', '#C2889F', '#DCE6F0', '#6BA6C8', rough=0.34, coat=0.4, mottle=0.5, scale=1.2),
        lid=B.cut('lid', '#79BCD8', '#DDF6FC', '#4A8FB3', rough=0.36, coat=0.35, mottle=0.3, worn=0.4),
        nose=B.cut('nose', '#D9515C', '#FFC2C0', '#A83446', rough=0.22, coat=0.8, mottle=0.4, scale=2.0),
        wool=B.cut('wool', '#27437E', '#7FA6DE', '#172B58', rough=0.75, coat=0.0, mottle=0.5, scale=2.2, bump=0.8),
        tail=B.cut('tail', '#24476E', '#6E9CC0', '#152C48', rough=0.5, coat=0.2, mottle=0.3),
        fold=rig.material('fold', '#0F1D3E', rough=0.8),
        gold=rig.gold('gold', '#DB9C36', 0.24),
        silver=B.cut('silver', '#B9C8D0', '#FFFFFF', '#74868F', rough=0.24, coat=0.4, metal=0.8, mottle=0.3, worn=0.7),
        ribbon=B.cut('ribbon', '#A83B52', '#E59AA6', '#74233A', rough=0.6, coat=0.1, mottle=0.3),
        gem=T.gem('#2F7FD0', 0.24), sky=T.gem('#6CCDEB', 0.2), blue=T.gem('#1F5DB4', 0.22),
        air=rig.material('air', '#D8F4FF', rough=0.08, coat=1.0, emit='#BFEFFF', emit_strength=0.12),
        dark=rig.material('dark', NAVY, rough=0.8),
        glass=T.glow('#F4FDFF', 1.2),
        white=rig.material('sclera', '#F6FAF8', rough=0.12, coat=1.0, emit='#EAF7FF', emit_strength=0.12))


# ---------------------------------------------------------------- shapes of his own

def fluff(places, mat, res=0.036):
    """Snow that melts together, as a mesh: places = (x, y, d, r) in units."""
    o = B.drift(random.randrange(10 ** 6), [(P(*p[:3]), p[3] * R.U) for p in places], mat, res=res)
    bpy.context.view_layer.update()
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = bpy.data.meshes.new_from_object(e)
    m = bpy.data.objects.new('fluff', mesh)
    m.matrix_world = o.matrix_world.copy()
    bpy.data.objects.remove(o)
    if not mesh.materials:
        mesh.materials.append(mat)
    for f in mesh.polygons:
        f.use_smooth = True
    bpy.context.scene.collection.objects.link(m)
    return m


def tuft(at, way, h, r, mat, curl=0.0):
    """One lock of hoarfrost: thick where it grows, a point where it ends."""
    w = Vector(way).normalized()
    side = Vector((-w.y, w.x, 0))
    pts = [tuple(Vector(at) + w * h * t + side * curl * h * t * t) for t in (0, 0.25, 0.5, 0.75, 1)]
    return pipe(pts, r, mat, [0.12, 0.92, 1.0, 0.6, 0.04])


def fur(points, r, m, down=(0, -1, 0), long=1.9, seed=1, spots=0):
    """A trim of hoarfrost along points (x, y, d): a soft roll, and out of it two rows of locks that cover one another.
    spots: every so many points a dark tail tip, as on ermine."""
    rnd = random.Random(seed)
    w = Vector(down).normalized()
    fluff([(x, y, d, r * rnd.uniform(0.85, 1.0)) for x, y, d in points], m['snow'])
    n = len(points)
    for row, (back, size, reach) in enumerate(((-0.35, 0.66, 1.0), (-0.75, 0.6, 0.74))):
        for i in range(2 * n - 1):
            a, b = Vector(points[i // 2]), Vector(points[min(n - 1, (i + 1) // 2)])
            q = (a + b) / 2 + w * r * back + Vector((0, 0, r * (0.5 + 0.32 * row)))
            along = (Vector(points[min(n - 1, i // 2 + 1)]) - Vector(points[max(0, i // 2 - 1)])).normalized()
            q = q + along * r * rnd.uniform(-0.25, 0.25)
            way = w + along * rnd.uniform(-0.3, 0.3) + Vector((0, 0, 0.18))
            dark = spots and row and i % (2 * spots) == spots
            tuft(tuple(q), way, r * long * reach * rnd.uniform(0.85, 1.2), r * size * rnd.uniform(0.9, 1.1),
                 m['tail' if dark else 'rime' if (i + row) % 3 == 0 else 'snow'], rnd.uniform(-0.3, 0.3))


def bell(rows, mat, n=13, amp=0.045, bevel=0.35, scallop=0.0, phase=0.0, grow=1.0):
    """A robe of ice in sharp pleats: rows = (height, half width, depth), the last one is the top."""
    bm = bmesh.new()
    rings = []
    for j, (y, rx, rd) in enumerate(rows):
        row = []
        for i in range(2 * n):
            a = math.tau * (i + phase) / (2 * n)
            k = (1 + (amp if i % 2 else -amp) * (1 - 0.5 * j / max(1, len(rows) - 1))) * grow
            row.append(bm.verts.new(P(math.sin(a) * rx * k, y - (scallop if (i % 2 and j == 0) else 0), math.cos(a) * rd * k)))
        rings.append(row)
    for a, b in zip(rings, rings[1:]):
        for i in range(2 * n):
            j = (i + 1) % (2 * n)
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return B.add(bm, mat, bevel=bevel * R.U, seg=2, angle=8)


def around(y, a0, a1, n, out=0.0):
    rx, rd = girth(y)
    return [(math.sin(a) * (rx + out), y, math.cos(a) * (rd + out)) for a in (a0 + (a1 - a0) * i / (n - 1) for i in range(n))]


def flake(at, r, mat, t=0.35, axis=(0, 0, 1)):
    """A six-armed snowflake, his coat of arms."""
    x, y, d = at
    for i in range(6):
        a = math.tau * i / 6 + math.pi / 2
        c, s = math.cos(a), math.sin(a)
        pipe([(x, y, d), (x + c * r, y + s * r, d)], t, mat)
        for q in (0.5, 0.75):
            for e in (-1, 1):
                b = a + e * 0.95
                pipe([(x + c * r * q, y + s * r * q, d), (x + c * r * q + math.cos(b) * r * 0.3, y + s * r * q + math.sin(b) * r * 0.3, d)], t * 0.8, mat)


def bubbles(seed, places, m):
    rnd = random.Random(seed)
    for x, y, r in places:
        ball((x, y, front(x, y) + 0.4), r, m['air'], (1, 1, 0.5), seg=16)
        ball((x - r * 0.3, y + r * 0.35, front(x, y) + 0.4 + r * 0.45), r * 0.28, m['glass'], seg=10)
        if rnd.random() < 0.6:
            ball((x + r * 1.6, y + r * 1.2, front(x, y) + 0.4), r * 0.4, m['air'], (1, 1, 0.5), seg=12)


# ---------------------------------------------------------------- robe and body

def legs(m):
    """The lower robe. It stands: only what is above it leans."""
    for s in (-1, 1):  # pointed shoes of slate
        stone(810 + s, (s * 15, 3.6, 23), (7.0, 3.6, 7), m['slate'], n=36, square=0.7, bevel=1.0, turn=-s * 5)
        ring((s * 16.5, 5.2, 26.4), 1.7, 0.55, m['gold'], axis=(0, 0.3, 1))
    bell([(2, 28, 20), (12, 26, 19), (24, 22, 16)], m['slate'], n=16, amp=0.05, phase=0.5)
    bell([(5.4, 31.2, 23), (12, 29.4, 21.6), (25, 24, 18)], m['ice'], n=12, amp=0.06, scallop=2.4)
    fur([(x, y + 1.2, d + 0.8) for x, y, d in around(5.0, -1.5, 1.5, 17, 0.6)], 2.7, m, seed=4)
    for x, y, d in around(11.6, -1.36, 1.36, 13, 1.2):  # a hem of small gold studs over a cord of slate
        ball((x, y, d + 0.4), 0.75, m['gold'], (1, 1, 0.7), seg=14)
    pipe(around(13.4, -1.5, 1.5, 30, 1.0), 0.6, m['teal'])


CHEST = [(3, 33), (3, 53), (9, 56.6), (17.4, 54.4), (20.2, 46), (21.4, 35), (12.5, 30.6)]
HIP = [(3, 15.5), (3.4, 33), (12, 35.2), (22.2, 33.2), (24.4, 24), (26, 15.8), (20.4, 11.6), (15, 15.4), (9, 11.4)]


def body(m):
    # deep blue crystal with old air in it: what shows wherever a plate has gone
    bell([(12, 24.4, 17.4), (24, 23.2, 16.8), (38, 20.4, 14.8), (50, 18.4, 13), (57, 13.5, 10)], m['deep'], n=9, amp=0.035, bevel=0.6)
    for s in (-1, 1):
        for i, (x, y, r, h, lx) in enumerate(((7, 34, 2.4, 9, -0.1), (12, 33, 3.2, 14, 0.08), (17, 33.5, 2.7, 11, 0.32), (9.8, 31.6, 1.9, 7, 0.0), (15, 31.4, 2.1, 7.5, 0.25),
                                              (13, 15.5, 2.7, 12, 0.05), (18.4, 15.6, 3.0, 14, 0.2), (22, 16, 2.2, 9, 0.4), (16, 14.4, 1.9, 7, 0.1), (8.6, 15, 2.0, 8, -0.1))):
            spike((s * x, y, front(x, y) - 1.6 + (2 if i in (3, 4, 8) else 0)), (s * lx, 1, 0.26), r, h, m[('gem', 'sky', 'blue')[i % 3]], spin=i * 0.5)
        bubbles(3 + s, [(s * 8.6, 49.5, 1.1), (s * 14.2, 50, 0.8), (s * 11.4, 46.4, 0.6), (s * 17.2, 27, 0.9), (s * 6.6, 28.4, 0.8)], m)
        for i, (x, y) in enumerate(((5, 32), (10.5, 30.6), (16.5, 31), (20.6, 32.2))):  # frost where the crystals grow
            fluff([(s * x, y, front(x, y) + 0.2, 1.9), (s * (x + 1.8), y - 0.5, front(x, y), 1.3)], m['rime'])
    # his coat falls open over it
    for s in (-1, 1):
        out = mirror([(19.6, 53.4), (22.4, 40), (25.8, 24), (27.8, 13.4), (24, 12), (21.4, 24), (18.8, 40), (16.6, 54)], s)
        shell(out, lambda x, y: front(x, y) + 1.0, 2.0, m['pale'], bevel=0.7)
    fur([(x, y, d) for x, y, d in around(14.0, -1.45, 1.45, 15, 1.4)], 2.5, m, seed=8)
    # a collar of hoarfrost for the head to sit in
    fur([(math.sin(a) * 17.5, 55.6 - 2.4 * math.cos(a), 11.5 * math.cos(a) + 1.5) for a in [-1.7 + 3.4 * i / 12 for i in range(13)]], 3.4, m, seed=9, spots=2)


def shirt(m):
    """Under it all: a striped nightshirt, three buttons, one of them missing."""
    pale = B.cut('stripeA', '#D8EEF5', '#FFFFFF', '#A9D3E3', rough=0.5, coat=0.15, mottle=0.35)
    blue = B.cut('stripeB', '#4E9FC4', '#BDE8F5', '#34799C', rough=0.5, coat=0.15, mottle=0.35)
    y = 13.0
    i = 0
    while y < 55:
        rows = []
        for q in (y, y + 1.8, y + 3.6):
            rx, rd = girth(q)
            k = 0.76 + 0.05 * math.sin(q * 0.2)
            rows.append((q, rx * k, rd * k))
        bell(rows, pale if i % 2 else blue, n=11, amp=0.03, bevel=0.2)
        y += 3.5
        i += 1
    fur([(x * 0.8, y, d * 0.8) for x, y, d in around(13.0, -1.5, 1.5, 15, 1.0)], 1.7, m, long=1.2, seed=12)
    for s in (-1, 1):
        slab(rounded([(0, 3.4), (s * 9, 3.8), (s * 10.5, -1.6), (s * 5, -4.4)][::s], 1.4), (s * 1.0, 51.4, 13.4), 1.6, pale, bevel=0.6, turn=-s * 6)
    pipe([(0, 47, front(0, 47) * 0.86), (0, 32, front(0, 32) * 0.86), (0, 20, front(0, 20) * 0.88)], 0.5, m['fold'])
    for y in (43.5, 36, 21):
        ball((1.9, y, front(0, y) * 0.86 + 0.6), 1.35, m['gold'], (1, 1, 0.6), seg=20)


def shins(m):
    """Bare blue ankles and slippers with bobbles."""
    for s in (-1, 1):
        stone(820 + s, (s * 9, 10, 4), (4.0, 8.4, 4.2), m['face'], n=34, square=0.8, bevel=0.8)
        stone(822 + s, (s * 10.4, 3.6, 10), (6.6, 3.6, 9), m['wool'], n=40, square=0.76, bevel=0.9)
        fur([(s * 9 + math.sin(a) * 4.6, 6.4, 5 + math.cos(a) * 4.6) for a in [-1.7 + 3.4 * i / 6 for i in range(7)]], 1.5, m, long=1.1, seed=14)
        fluff([(s * 11, 5.4, 18.6, 1.9), (s * 11.9, 6.0, 19, 1.4), (s * 10.3, 6.3, 19, 1.3)], m['snow'])


def medal(at, r, m, kind):
    x, y, d = at
    slab([(-1.5, 0), (1.5, 0), (1.2, 4.4), (-1.2, 4.4)], (x, y + r * 0.6, d - 0.2), 0.7, m['ribbon' if kind else 'wool'], bevel=0.2)
    slab([(-0.4, 0), (0.4, 0), (0.4, 4.3), (-0.4, 4.3)], (x, y + r * 0.6, d + 0.2), 0.7, m['rime'], bevel=0.1)
    slab([(math.cos(math.tau * i / 16) * r * (0.76 if i % 2 else 1.08), math.sin(math.tau * i / 16) * r * (0.76 if i % 2 else 1.08)) for i in range(16)] if kind else T.ngon(20, r), (x, y, d + 0.4), 1.0, m['gold' if kind else 'silver'], bevel=0.3)
    ball((x, y, d + 1.2), r * 0.45, m['sky' if kind else 'gem'], (1, 1, 0.6), seg=18)


def chest(m, s):
    """A breast of layered ice: a clear slab on a slab, with medals he gave himself frozen into it."""
    out = rounded(mirror(CHEST, s), 1.6)
    lay = lambda x, y: front(x, y) + 1.9
    shell(out, lay, 2.4, m['ice'], bevel=0.8)
    shell(rounded(inset(mirror(CHEST, s), 2.0), 1.2), lay, 1.3, m['pale'], bevel=0.5, lift=2.0)
    edge = [p for p in mirror([(3.4, 34), (12.4, 31.4), (20.8, 35.6)], s)]
    pts = []
    for a, b in zip(edge, edge[1:]):
        pts += [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for t in (0, 0.25, 0.5, 0.75)]
    fur([(x, y - 0.6, lay(x, y) + 2.0) for x, y in pts + [edge[-1]]], 1.5, m, long=1.5, seed=20 + s)
    for x0, x1 in ((6.4, 7.4), (10.6, 12.0), (14.6, 16.6)):  # folds carved into the robe
        pipe([(s * (x0 + (x1 - x0) * k), 54 - 20 * k, lay(x0 + (x1 - x0) * k, 54 - 20 * k) + 3.3) for k in (0, 0.25, 0.5, 0.75, 1)], 0.42, m['teal'], [0.2, 1, 1, 1, 0.2])
    medal((s * 13.0, 43.6, lay(12, 43) + 4.4), 2.9, m, 1)
    medal((s * 17.8, 40.6, lay(17, 40) + 4.4), 2.4, m, 0)
    medal((s * 12.8, 36.4, lay(12, 36) + 4.4), 2.2, m, 0)
    for i, (x, y) in enumerate(((7.5, 50.5), (17, 50.6))):  # splinters that lie in the ice
        slab([(-1.8, 0), (0.6, 0.5), (1.8, 0.1), (-0.4, -0.5)], (s * x, y, lay(x, y) + 3.3), 0.3, m['glass'], bevel=0.05, turn=s * 40)


def hip(m, s):
    """The front of the robe: three pleats of ice one over the other, each ends in a point."""
    lay = lambda x, y: front(x, y) + 2.0
    shell(rounded(mirror(HIP, s), 1.0), lay, 1.8, m['teal'], bevel=0.6)
    for i, (x0, x1, low) in enumerate(((3.4, 10.4, 13), (18.6, 25.6, 12.6), (9.6, 19.4, 10.6))):
        top = 33.6 if i < 2 else 34.8
        k = 0.88 if i == 1 else 1.0
        out = rounded(mirror([(x0 * 0.96, top), (x1 * k, top), (x1, low + 5), ((x0 + x1) / 2, low), (x0, low + 5)], s), 0.9)
        shell(out, lay, 1.5, m['pale' if i == 2 else 'ice'], bevel=0.6, lift=1.7 + (1.3 if i == 2 else 0))
    x = 14.4
    slab(T.ngon(4, 2.7, 0, 0.75, 1.25), (s * x, 25, lay(x, 25) + 5.0), 1.1, m['gold'], bevel=0.3)
    slab(T.ngon(4, 1.7, 0, 0.75, 1.25), (s * x, 25, lay(x, 25) + 5.7), 1.0, m['gem'], bevel=0.3)
    for y, r in ((31, 0.7), (19.4, 0.7), (16.8, 0.5)):
        ball((s * x, y, lay(x, y) + 5.0), r, m['gold'], (1, 1, 0.6), seg=14)


def pauldron(m, s):
    """Snow has lain on his shoulders since the last long winter; icicles grew out of it."""
    x, y = s * 21.0, 53.0
    ax = Vector((s * 0.42, 1, 0.15)).normalized()
    turned((x, y, 3), [(10.4, -4.8), (11.0, -3.8), (10.8, -1), (9.4, 3.0), (6.4, 5.8), (0.01, 7.2)], m['ice'], tuple(ax), seg=14)
    c = Vector((x, y, 3)) + ax * -3.9
    ring(tuple(c), 10.9, 0.95, m['gold'], tuple(ax))
    side = Vector((ax.y, -ax.x, 0)).normalized()
    out = side.cross(ax)
    out = out if out.z > 0 else -out
    for i, a in enumerate((-1.15, -0.72, -0.28, 0.18, 0.62, 1.08)):
        q = c + (side * math.sin(a) + out * math.cos(a)) * 11.0
        spike(tuple(q), (math.sin(a) * 0.12, -1, 0.05), 1.55, (6, 9, 6.6, 10, 7, 5)[i if s > 0 else 5 - i], m['sky' if i % 2 else 'pale'], spin=i)
    rnd = random.Random(30 + s)
    fluff([(x + s * dx, y + dy, d, r) for dx, dy, d, r in ((-7, 5.0, 5, 4.0), (-2, 6.8, 6, 4.8), (4, 5.0, 6, 4.6), (8.0, 1.6, 5, 3.6), (0, 6.6, 1, 4.6),
                                                           (0, 3.4, 9, 4.2), (-5.6, 2.6, 8.4, 3.2), (5.4, 1.6, 8.4, 3.2))], m['snow'])
    # rows of locks from the edge up to the crest, each over the one below; dark tail tips among them
    for row, (h, rad, long, w, n) in enumerate(((3.4, 12.6, 6.6, 2.0, 10), (6.2, 12.4, 6.6, 2.1, 9), (9.0, 11.2, 6.2, 2.1, 8), (11.4, 8.8, 5.8, 2.0, 7), (13.4, 5.6, 5.4, 1.9, 5))):
        for i in range(n):
            a = (i / (n - 1) - 0.5) * 2.9 + rnd.uniform(-0.08, 0.08) + (0.14 if row % 2 else 0)
            o = side * math.sin(a) + out * math.cos(a)
            q = c + ax * h + o * rad
            way = o * (0.25 + 0.16 * row) + Vector((0, -1, 0)) * 1.0 - ax * 0.15
            tuft(tuple(q), way, long * rnd.uniform(0.9, 1.15), w, m['tail' if row in (1, 3) and i % 3 == 1 else ('rime', 'snow', 'snow', 'lock')[(i * 3 + row) % 4]], rnd.uniform(-0.25, 0.25))


# ---------------------------------------------------------------- head

def lock(points, r, mat, end=0.03):
    n = len(points)
    return pipe(points, r, mat, [0.7 + 0.3 * math.sin(math.pi * min(1, 2.2 * i / (n - 1))) if i < n * 0.5 else 1 - (1 - end) * ((i - n * 0.5 + 0.5) / (n * 0.5 - 0.5)) ** 1.3
                                for i in range(n)])


def head(m):
    stone(601, (0, 69.4, 0), (16.6, 16.4, 13.5), m['face'], n=70, square=0.7, bevel=2.0, jitter=0.03, taper=0.05)
    for s in (-1, 1):
        # ears that stick out red with cold, sideburns
        o = ball((s * 17.4, 67.5, 1), 4.0, m['rosy'], (0.62, 1.15, 0.6), turn=-s * 14)
        ball((s * 17.8, 67.4, 3.0), 2.2, m['face'], (0.6, 1.2, 0.5), turn=-s * 14)
        for i in range(5):
            tuft((s * (15.2 - 0.3 * i), 71 - i * 3.6, 7 + 0.5 * i), (s * 0.55, -1, 0.2), 6.4, 1.9, m['snow' if i % 2 else 'rime'], s * 0.25)
        ball((s * EYE[0], EYE[1], 9.6), EYE[2] * 1.17, m['fold'], (1, 1, 0.8))
        ball((s * EYE[0], EYE[1], 11.0), EYE[2], m['white'])
        for k in range(2):  # bags under his eyes: he has not slept since the ice age
            pts = [(s * (EYE[0] + math.cos(a) * (6.0 + k * 1.3)), EYE[1] + math.sin(a) * (6.0 + k * 1.3), 12.3 - k * 0.6) for a in
                   [-2.5 + 0.28 * i for i in range(7)]]
            pipe(pts, 0.55 - 0.12 * k, m['lid'], [0.2, 0.7, 1, 1.1, 1, 0.7, 0.2])
    # the root of the beard: from ear to ear, and round the mouth
    rnd = random.Random(8)
    fluff([(math.sin(a) * 14.6, 57.4 - 6.6 * math.cos(a), 7.6 + 4.4 * math.cos(a), 5.6) for a in [-1.45 + 2.9 * i / 10 for i in range(11)]]
          + [(x, 53.4, 12.4, 5.0) for x in (-6, 0, 6)], m['snow'], res=0.045)
    for j, (r0, h, w) in enumerate(((15.6, 10.5, 2.7), (13.4, 9.5, 2.6), (10.4, 8.0, 2.4))):
        n = 14 - 2 * j
        for i in range(n):
            a = -1.42 + 2.84 * i / (n - 1)
            x, y, d = math.sin(a) * r0, 55.4 - 6.0 * math.cos(a) + j * 1.9, 10.6 + 4.6 * math.cos(a) + j * 1.5
            tuft((x, y, d), (math.sin(a) * 0.75 + rnd.uniform(-0.1, 0.1), -1, 0.1), h * rnd.uniform(0.85, 1.12), w, m[('snow', 'rime', 'lock')[(i + j) % 3]],
                 rnd.uniform(-0.25, 0.25))


def cheeks(m, empty=False):
    """Full of winter, or empty."""
    y = 61.4
    for s in (-1, 1):
        if not empty:
            ball((s * 13.0, y - 0.6, 9), 10.2, m['rosy'], (1.0, 0.95, 0.92))
            for k in range(3):  # stretched skin, frost pressing out
                a = 0.15 + 0.4 * k
                pipe([(s * (13 + 8.8 * math.cos(a - 0.12)), y - 0.6 + 8.2 * math.sin(a - 0.12), 14.2), (s * (13 + 6.8 * math.cos(a)), y - 0.6 + 6.4 * math.sin(a), 16.4)],
                     0.42, m['air'], [1, 0.2])
            ball((s * 13 - 3.6, y + 3.6, 17.0), 1.9, m['glass'], (1.4, 0.8, 0.4), turn=24)
        else:
            stone(630 + s, (s * 10.4, y - 2.4, 9), (4.6, 6.0, 4.6), m['face'], n=30, square=0.85, bevel=0.8, turn=s * 8)
            for k in range(2):  # skin that hangs in folds once the winter is out
                pipe(curve([(s * (13.6 - k * 2.6), y + 1.6 - k * 0.8, 12.6), (s * (10.6 - k * 1.8), y - 2.2, 14.4), (s * (11.0 - k * 1.8), y - 5.8, 13.8)], 6), 0.42, m['teal'],
                     bulk(13, (0.1, 1, 0.1)))
            ball((s * 11.4, y - 5.4, 11.6), 2.8, m['rosy'], (1.1, 0.8, 0.6))


def whiskers(m):
    """The moustache, and the red nose that sits on it."""
    x, y = 0, 60.6
    for s in (-1, 1):
        for i, (dy, r, mat, reach) in enumerate(((-1.3, 2.5, 'lock', 0.9), (0.6, 2.9, 'rime', 1.0), (2.0, 2.3, 'snow', 0.86))):
            pts = [(s * 1.0, y + dy * 0.5, 16.8 + i * 0.5), (s * 5.4 * reach, y + dy - 0.6, 18.2 + i * 0.6), (s * 11 * reach, y + dy - 2.8, 17.2 + i * 0.6),
                   (s * 16 * reach, y + dy - 3.4, 14.4 + i * 0.5), (s * 20.4 * reach, y + dy - 0.6, 11.6 + i * 0.5), (s * 21.4 * reach, y + dy + 3.4, 11 + i * 0.5),
                   (s * 19.0 * reach, y + dy + 4.8, 11.4 + i * 0.5)]
            pipe([tuple(uv) for uv in curve(pts, 5)], r, m[mat], bulk(31, (0.6, 1.0, 1.06, 0.86, 0.58, 0.32, 0.04)))
    ball((0, 64.2, 17.6), 4.3, m['nose'], (1.1, 0.98, 0.9))
    ball((-1.5, 66.0, 21.2), 0.95, m['glass'], (1.3, 0.8, 0.5), turn=20)
    fluff([(0.4, 67.8, 18.8, 1.5), (-1.6, 67.3, 18.6, 1.1), (2.2, 67.2, 18.6, 1.1)], m['snow'])


def curve(points, n):
    """A smooth way through points, n steps a leg."""
    out = []
    q = [Vector(p) for p in points]
    for i in range(len(q) - 1):
        a, b, c, d = q[max(0, i - 1)], q[i], q[i + 1], q[min(len(q) - 1, i + 2)]
        for k in range(n):
            t = k / n
            out.append(tuple(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    out.append(tuple(q[-1]))
    return out


def bulk(n, marks):
    return [float(np.interp(i / (n - 1) * (len(marks) - 1), range(len(marks)), marks)) for i in range(n)]


BROW = (8.6, 77.0)


def brow(m, s):
    """A caterpillar of snow with a mind of its own."""
    x, y = BROW[0] * s, BROW[1]
    fluff([(x + s * dx, y + dy, 17.4 - 0.05 * dx * dx, r) for dx, dy, r in ((-5.4, -0.6, 2.1), (-2.7, 0.2, 2.6), (0.2, 0.5, 2.8), (3.0, 0.2, 2.5), (5.6, -0.7, 1.9))], m['snow'])
    for i, dx in enumerate((-5.6, -3.4, -1.0, 1.4, 3.8, 6.2)):
        tuft((x + s * dx, y + 0.6, 18.6 - 0.05 * dx * dx), (s * (0.35 + 0.12 * dx), 0.75, 0.3), 3.6 + 0.3 * abs(dx), 1.15, m['rime' if i % 2 else 'snow'], -s * 0.35)


BAND = (0, 83.6)


def crown(m):
    """A band of old gold round a cap of wool, and seven icicles standing in it."""
    x, y = BAND
    rx, rd = 16.6, 13.4
    ball((0, y + 0.8, 0), 14.8, m['wool'], (1, 0.52, 0.85))
    for i, (a, h, r) in enumerate(((-70, 13.5, 2.6), (-46, 18.5, 3.0), (-22, 15.5, 2.7), (0, 25, 3.7), (22, 17, 2.8), (46, 19.5, 3.1), (70, 13, 2.6))):
        t = math.radians(a)
        px = math.sin(t) * 15.4
        lean = (math.sin(t) * 0.62, 1, 0)
        spike((px, y - 0.6, 5 * math.cos(t) - 6), lean, r, h, m['pale' if i % 2 else 'sky'], spin=i * 0.7, shoulder=0.5)
        spike((px + math.copysign(2.7, px or 1), y - 0.4, 5 * math.cos(t) - 4), (lean[0] + 0.16 * (1 if px >= 0 else -1), 1, 0.1), r * 0.55, h * 0.45, m['ice'], spin=i)
    n = 40
    for lift, t, mat in ((-3.0, 0.75, 'gold'), (3.0, 0.75, 'gold')):
        pipe([(math.sin(math.tau * i / n) * rx, y + lift, math.cos(math.tau * i / n) * rd) for i in range(n)], t, m[mat], cyclic=True)
    band = lambda px, py: rd * math.sqrt(max(0.0, 1 - (px / (rx + 0.05)) ** 2))
    o = turned((0, y, 0), [(rx * 0.93, -2.9), (rx * 0.985, -2.7), (rx * 1.0, 0), (rx * 0.985, 2.7), (rx * 0.93, 2.9)], m['gold'], (0, 1, 0), seg=72)
    squash = Matrix.Identity(3)
    for i in range(3):
        for j in range(3):
            squash[i][j] += (rd / rx - 1) * T.TOWARD[i] * T.TOWARD[j]
    c = P(0, y, 0)
    o.matrix_world = Matrix.Translation(c) @ squash.to_4x4() @ Matrix.Translation(-c) @ o.matrix_world
    for i in range(27):  # beads along both rims
        t = -1.45 + 2.9 * i / 26
        for dy in (-1.75, 1.75):
            ball((math.sin(t) * rx * 1.005, y + dy, math.cos(t) * rd * 1.005), 0.42, m['silver' if i % 2 else 'gold'], seg=10)
    for i, a in enumerate((-58, -30, 0, 30, 58)):
        t = math.radians(a)
        px = math.sin(t) * rx
        slab(T.ngon(4, 2.7 if i == 2 else 2.1, 0, 0.85, 1.1), (px, y, band(px, 0) + 0.7), 1.0, m['silver'], bevel=0.3, yaw=a)
        slab(T.ngon(4, 1.8 if i == 2 else 1.35, 0, 0.85, 1.1), (px, y, band(px, 0) + 1.4), 1.1, m['gem' if i % 2 else 'nose' if i == 2 else 'sky'], bevel=0.35, yaw=a)
    fluff([(-13.6, y + 3.6, 7, 1.9), (-11.4, y + 3.9, 9, 2.0), (-9.4, y + 3.7, 10.4, 1.4), (12, y + 3.7, 8, 1.7), (14, y + 3.3, 6, 1.5)], m['snow'])


OWL = (-6.2, 89.2)


def owl(m, awake=False):
    """The only one who may sit in the crown. Asleep: a snowball with a beak. Awake: two round eyes."""
    x, y = OWL
    d = 9
    ball((x, y + 0.6, d), 5.0, m['snow'], (1, 1.08, 0.9))
    ball((x, y + 3.8, d + 1.2), 3.9, m['snow'], (1.12, 0.92, 0.9))
    for s in (-1, 1):
        ball((x + s * 4.3, y - 0.2, d + 0.6), 3.0, m['rime'], (0.55, 1.25, 0.8), turn=s * (26 if awake else 8))
        tuft((x + s * 2.6, y + 6.2, d + 1), (s * 0.6, 1, 0), 2.6, 0.9, m['rime'], 0)
        ex, ey = x + s * 1.75, y + 4.2
        if awake:
            ball((ex, ey, d + 3.8), 1.75, m['gold'], (1, 1, 0.6), seg=20)
            ball((ex, ey, d + 4.7), 0.95, m['dark'], (1, 1, 0.5), seg=16)
            ball((ex - 0.35, ey + 0.4, d + 5.2), 0.34, m['glass'], seg=8)
        else:
            pipe([(ex - 1.2, ey + 0.3, d + 4.9), (ex, ey - 0.5, d + 5.2), (ex + 1.2, ey + 0.3, d + 4.9)], 0.34, m['fold'])
        for k in range(2):  # flecks on the breast
            ball((x + s * (1.0 + k * 1.2), y + 0.4 - k * 1.5, d + 4.7 - k * 0.4), 0.42, m['teal'], (1.4, 0.7, 0.4), seg=10)
        for k in (-0.6, 0.6):
            ball((x + s * 1.8 + k, y - 4.4, d + 3.4), 0.65, m['gold'], (0.8, 1, 1), seg=10)
    spike((x, y + 3.5, d + 4.6), (0, -1, 0.35), 0.72, 1.9, m['gold'], sides=4)


def pupils(m):
    for s in (-1, 1):
        at = (s * EYE[0], EYE[1])
        g = R.face(*at, 11.0)
        big = EYE[2] * R.U
        for half, k, mat in ((0.6, 1.01, T.paint('#0E3A52', 0.15, 1.0)), (0.51, 1.02, T.glow('#1FA6B8', 0.7)), (0.29, 1.035, m['dark'])):
            T._disc(big * k, half, mat).matrix_world = g
        o = T._disc(big * 1.028, 0.28, T.glow('#7FE6E0', 0.9))
        o.matrix_world = g @ Matrix.Rotation(0.27, 4, 'X')
        for x, y, r in ((-1.2, 1.5, 0.85), (1.25, -1.2, 0.38)):
            ball((at[0] + x, at[1] + y, 16.1), r, T.glow('#FFFFFF', 1.7), seg=16)


def lids(m, mood):
    """Only what lies over the ball; the brows are parts of their own. No lower lids: these cells lie over
    the cheeks, which close the eye from below; a lower lid would float on them. cut = where the upper lid ends, in radii over the middle."""
    r = EYE[2] * R.U
    cut, slant = {'open': (0.56, 0.06), 'half': (0.12, 0.02), 'angry': (0.3, 0.42), 'hurt': (None, 0), 'dizzy': (0.72, -0.3), 'shut': (None, 0)}[mood]
    line = T.line_mat()
    for s in (-1, 1):
        g = R.face(s * EYE[0], EYE[1], 11.0)

        def on(x, y, k=1.12):
            return Vector((x * r, y * r, math.sqrt(max(0.05, 1 - x * x - y * y)) * r)) * k

        def draw(pts, w, k=1.12, radii=None):
            T.tube([on(x, y, k) for x, y in pts], w * r, line, radii).matrix_world = g

        if mood == 'dizzy':
            T.sphere((0, 0, 0), r * 1.02, m['white']).matrix_world = g
            draw([(math.cos(s * (t * 2.3 * math.tau + 0.6)) * 0.7 * t, math.sin(s * (t * 2.3 * math.tau + 0.6)) * 0.7 * t)
                  for t in (i / 60 for i in range(61))], 0.085, 1.04, [0.8 + 0.4 * i / 60 for i in range(61)])
        if cut is None:
            T.sphere((0, 0, 0), r * 1.1, m['lid']).matrix_world = g
            if mood == 'hurt':
                draw([(-s * 0.72, 0.3), (-s * 0.2, 0.02), (s * 0.35, -0.16), (s * 0.78, -0.2)], 0.17, 1.14, [0.7, 1.1, 1.1, 0.6])
                draw([(-s * 0.62, -0.18), (-s * 0.1, -0.3), (s * 0.4, -0.42)], 0.07, 1.14, [0.5, 1, 0.4])
                spike((s * (EYE[0] + 4.6), EYE[1] - 1.4, 15), (s * 0.1, -1, 0), 1.1, 4.4, m['sky'])  # a tear, frozen at once
            else:
                draw([(-0.74, -0.24), (-0.42, 0.12), (0, 0.27), (0.42, 0.12), (0.74, -0.24)], 0.17, 1.14, [0.6, 1.1, 1.2, 1.1, 0.6])
        else:
            lean = -s * slant
            T._dome(r * 1.1, m['lid'], keep_above=cut, slant=lean).matrix_world = g
            no, along = Vector((math.sin(lean), math.cos(lean))), Vector((math.cos(lean), -math.sin(lean)))
            half = math.sqrt(max(0.02, 1 - cut * cut))
            q = [no * cut + along * half * 0.97 * (i / 10 - 1) for i in range(21)]
            T.tube([Vector((v.x * r, v.y * r, math.sqrt(max(0, 1 - v.length_squared)) * r)) * 1.1 for v in q], r * 0.08, line).matrix_world = g


def mouth(m, mood):
    x, y = MOUTH
    d = 19.0
    if mood == 'shut':  # a plum of a mouth, turned down at both ends
        pts = [(-6.0, -1.9), (-3.4, 0.2), (0, 0.9), (3.4, 0.2), (6.0, -1.9)]
        pipe([(x + a, y + b, d) for a, b in curve2(pts)], 1.0, m['fold'], bulk(25, (0.5, 1, 1.1, 1, 0.5)))
        pipe([(x + a * 0.6, y - 2.9 + b * 0.5, d - 0.2) for a, b in curve2(pts)], 1.25, m['rosy'], bulk(25, (0.3, 0.9, 1.1, 0.9, 0.3)))
        return
    if mood == 'o':  # lips like a trumpet, winter behind them
        turned((x, y, d - 1), [(5.6, 0), (6.6, 1.8), (6.4, 3.4), (5.0, 4.2), (3.9, 3.4), (3.5, 1.6), (0.01, 1.4)], m['rosy'], seg=44)
        slab(T.ngon(28, 3.7), (x, y, d + 1.0), 0.4, T.glow('#C4F2FF', 1.1), bevel=0)
        for i in range(8):
            a = math.tau * i / 8
            pipe([(x + 6.2 * math.cos(a), y + 6.2 * math.sin(a), d + 1.4), (x + 4.6 * math.cos(a), y + 4.6 * math.sin(a), d + 3.4)], 0.3, m['nose'], [0.4, 1])
        halo(x, y, 6, COLD, 0.6)
        return
    w, up, low = {'talk': (7.0, 2.6, 3.8), 'roar': (10.4, 4.6, 7.4)}[mood]
    rim = rounded([(-w, 0.35 * up), (-w * 0.5, up), (w * 0.5, up), (w, 0.35 * up), (w * 0.7, -low), (-w * 0.7, -low)], 3.4, 6)
    slab(rim, (x, y, d), 1.2, m['dark'], bevel=0)
    tongue = T.keep_mat('tongue', lambda: rig.material('tongue', '#D9616C', rough=0.3, coat=0.6))
    ball((x, y - low * 0.72, d + 0.6), w * 0.52, tongue, (1, 0.62, 0.3))
    pipe([(x + a, y + b, d + 0.8) for a, b in rim], 0.95, m['rosy'], cyclic=True)
    for i in range(4):
        t = -0.57 + 0.38 * i
        slab(rounded([(-w * 0.16, 0), (-w * 0.14, -up * 0.72), (w * 0.14, -up * 0.72), (w * 0.16, 0)], 0.5), (x + t * w, y + up - 0.5, d + 1.4), 1.4, m['rime'], bevel=0.3)
    if mood == 'roar':
        for t in (-0.5, 0.5):
            spike((x + t * w, y - low + 0.5, d + 1.4), (0, 1, 0), 1.2, 3.6, m['rime'], sides=5)


def curve2(points, n=6):
    return [(a, b) for a, b, _ in curve([(p[0], p[1], 0) for p in points], n)]


# ---------------------------------------------------------------- the beard: three strands that swing and break

STRAND = {1: (-8.0, 48.5), 2: (0.0, 47.5), 3: (8.0, 48.5)}


def strand(m, n, broken=False):
    """Locks of hoarfrost laid over one another down to an icicle; the middle one is held by a ring."""
    x, y = STRAND[n]
    s = n - 2
    foot = 3.4 if n == 2 else 6.6
    wide = 1.36 if n == 2 else 1.22
    end = 32.0 if broken else foot
    rnd = random.Random(40 + n)

    def way(off, d, y1, sway=1.0):
        """The line a lock takes at `off` from the middle of the strand."""
        pts = []
        for i in range(9):
            t = i / 8
            q = y + (y1 - y) * t
            u = (y - q) / (y - foot)
            mid = x + s * (1.2 * math.sin(u * 3.0) + 4.6 * u ** 2.2) + math.sin(u * 6.4 + n * 2) * 1.0 * sway * (1 if s else 1.5)
            pinch = 0.96 + 0.16 * math.sin(u * 8.4 + 0.2) - 0.72 * max(0, u - 0.6) / 0.4
            pts.append((mid + off * wide * max(0.12, pinch), q, d + front(0, q) + 5.2))
        return pts
    # the clear heart first, the bright locks over it
    core = way(0, 0, end)
    pipe(core, 4.1 * wide, m['teal'], bulk(9, (0.9, 1.0, 1.0, 0.95, 0.9) if broken else (0.9, 1.05, 1.0, 0.8, 0.45, 0.03)))
    for i, (off, d, r, mat, to) in enumerate(((-4.2, 0.6, 2.0, 'lock', 0.72), (4.2, 0.6, 2.0, 'lock', 0.76), (-2.6, 2.4, 2.1, 'rime', 0.9), (2.8, 2.4, 2.1, 'snow', 0.84),
                                              (0.1, 3.8, 2.3, 'snow', 0.97))):
        y1 = end if broken else y + (foot - y) * to
        marks = (0.8, 1.05, 1.0, 0.94, 0.86) if broken else (0.75, 1.05, 1.0, 0.85, 0.6, 0.05)
        pipe(way(off, d, y1 + (rnd.uniform(-1.5, 1.5) if broken else 0), 1.2), r * wide, m[mat], bulk(9, marks))
    if broken:
        mid = way(0, 2.4, end)[-1]
        for i in range(7):  # the break: splinters of blue where the frost was solid
            a = math.pi * (i + 0.5) / 7
            spike((mid[0] + math.cos(a) * 4.0 * wide, end + 0.8, mid[2] - 0.5 + math.sin(a) * 2.6), (math.cos(a) * 0.35, -1, 0.2), 1.5, 4.0 + 2.2 * math.sin(i * 2.4) ** 2,
                  m['gem' if i % 2 else 'sky'], spin=i)
        return
    for j, (off, to, mat) in enumerate(((-5.0, 0.66, 'rime'), (5.0, 0.62, 'rime'), (-1.6, 1.0, 'lock'))):  # stray locks that curl away from the rest
        q = way(off, 1.4, y + (foot - y) * to, 1.0)
        k = (1 if off > 0 else -1)
        for i, z in enumerate((3, 1.6, 0.4)):
            q[-3 + i] = (q[-3 + i][0] + k * (0.5, 1.4, 3.0)[i], q[-3 + i][1] + (0, 0.4, 1.4)[i], q[-3 + i][2])
        pipe(q, 1.25 * wide, m[mat], bulk(9, (0.5, 0.9, 1.0, 0.9, 0.6, 0.05)))
    if n == 2:
        end_ = way(0, 3.8, foot)[-2]
        spike((end_[0], end_[1] + 0.6, end_[2]), (0.08, -1, 0), 1.7, 5.4, m['sky'], shoulder=0.3)
    for k in (() if n != 2 else (0.36,)):
        q = way(0, 0, foot)[round(k * 8)]
        r = 5.0 * wide * (1.14 if k < 0.5 else 0.86)
        for dy in (-0.95, 0, 0.95):
            pipe([(q[0] + math.cos(a) * r, q[1] + dy - math.sin(a) * 0.9, q[2] - 1.5 + math.sin(a) * r * 1.02) for a in [math.pi * (i / 14) for i in range(15)]], 0.72,
                 m['gold' if dy else 'teal'])


# ---------------------------------------------------------------- arms: small, in sleeves that are far too wide

def upper(m, s):
    (x, y), (ex, ey) = SHOULDER, ELBOW
    x, ex = x * s, ex * s
    ax = Vector((ex - x, ey - y, 0)).normalized()
    lean = math.degrees(math.atan2(ex - x, y - ey))
    stone(640, (x, y, 3), (6.9, 6.6, 6.2), m['teal'], n=34, square=0.86, bevel=0.9)
    stone(641, (ex, ey, 4), (6.5, 6.4, 6.0), m['teal'], n=34, square=0.86, bevel=0.9)
    for i, (h, r, l) in enumerate(((2.4, 6.7, 5.0), (7.6, 6.9, 4.6))):  # two puffs of the sleeve, each in pleats
        c = Vector((x, y, 3)) + ax * (h + 1.4)
        for k in range(5):
            a = (k - 2) * 0.62
            stone(650 + i * 5 + k, tuple(c + Vector((math.cos(math.radians(lean)), math.sin(math.radians(lean)), 0)) * math.sin(a) * r * 0.8
                                         + Vector((0, 0, math.cos(a) * 3.4))), (2.3, l, 3.4), m['ice' if k % 2 else 'pale'], n=26, square=0.8, bevel=0.6, turn=lean - (k - 2) * 3)
    for h, r in ((6.2, 7.0),):
        ring(tuple(Vector((x, y, 3)) + ax * h), r, 0.62, m['gold'], tuple(ax))


def lower(m, s):
    (x, y), (wx, wy) = ELBOW, WRIST
    x, wx = x * s, wx * s
    ax = Vector((wx - x, wy - y, 0)).normalized()
    top = Vector((x, y, 6))
    stone(643, (x, y, 6), (6.4, 6.2, 5.8), m['ice'], n=34, square=0.86, bevel=0.9)
    turned(tuple(top), [(5.4, 0), (6.4, 2.5), (8.0, 7), (9.6, 11.4), (10.0, 13.2), (8.4, 13.4), (7.4, 11.5)], m['pale'], tuple(ax), seg=13)
    side = Vector((-ax.y, ax.x, 0)) * s
    ring(tuple(top + ax * 8.6), 8.7, 0.6, m['gold'], tuple(ax))
    q = top + ax * 13.4
    ball(tuple(q - ax * 1.2), 8.4, m['dark'], (1, 0.5, 1), turn=math.degrees(math.atan2(ax.x, -ax.y)))
    edge = [q + side * math.cos(a) * 9.4 + Vector((0, 0, math.sin(a) * 9.4)) for a in [math.pi * (i / 8) for i in range(9)]]
    fur([tuple(p) for p in edge], 2.5, m, down=tuple(ax), long=1.3, seed=50 + s)
    c = top + ax * 4.6
    flake((c.x, c.y, c.z + 8.0), 2.7, m['silver'], 0.32)


def mitten(m, s, x, y, open_=False):
    """Navy wool with a snowflake knitted into the back; the thumb looks at the body."""
    w = m['wool']
    ball((x, y + 5.2, 8), 5.4, w, (1, 1.1, 0.95))
    if open_:
        stone(660 + s, (x, y - 2.4, 9), (6.9, 9.2, 4.4), w, n=70, square=0.86, bevel=1.4, jitter=0.02)
        ball((x - s * 7.0, y + 1.2, 9.6), 3.1, w, (0.82, 1.65, 0.9), turn=-s * 40)
        for k in (-1, 0, 1):
            pipe([(x + k * 3.3, y - 4.8 + abs(k) * 0.7, 13.6), (x + k * 3.5, y - 10.6 + abs(k), 12.4)], 0.42, m['fold'], [0.4, 1])
        flake((x, y + 1.0, 14.2), 3.7, m['rime'], 0.45)
    else:
        stone(662 + s, (x, y - 1.6, 9), (7.7, 7.2, 6.6), w, n=70, square=0.82, bevel=1.4, jitter=0.02)
        for k in (-1, 0, 1):
            pipe([(x + k * 3.7, y - 2.8, 16.0), (x + k * 3.8, y - 7.6, 14.4)], 0.5, m['fold'], [0.5, 1])
        ball((x - s * 6.4, y - 0.6, 12.6), 3.0, w, (0.86, 1.5, 0.95), turn=-s * 16)
        flake((x, y + 2.2, 15.7), 2.9, m['rime'], 0.42)


def sceptre(m, x, y, turn):
    """Twisted ice with a snow globe on it: a glacier in winter, for somebody who lives in one."""
    a = math.radians(turn)
    u, v = Vector((math.sin(a), math.cos(a), 0)), Vector((math.cos(a), -math.sin(a), 0))
    at = lambda h, side=0.0, d=0.0: tuple(Vector((x, y, 13)) + u * h + v * side + Vector((0, 0, d)))
    for k in range(3):
        pipe([at(h, math.sin(h * 0.42 + k * 2.09) * 0.95, math.cos(h * 0.42 + k * 2.09) * 0.95) for h in [-19 + 43 * i / 40 for i in range(41)]], 1.15,
             m[('pale', 'ice', 'sky')[k]])
    spike(at(-18), tuple(-u), 1.9, 4.5, m['sky'])
    for h, r in ((-17.4, 2.2), (12.0, 2.2), (22.6, 2.7), (24.4, 3.8)):
        ring(at(h), r, 0.85, m['gold'], tuple(u))
    c = at(31.2)
    ball(c, 7.4, T.keep_mat('globe', lambda: rig.material('globe', '#17496F', rough=0.06, coat=1.0, emit='#2F86A8', emit_strength=0.16)))
    # what is inside lies on the front of the glass
    on = lambda dx, dy, k=1.0: (c[0] + dx, c[1] + dy, c[2] + math.sqrt(max(0.1, 7.4 ** 2 - dx * dx - dy * dy)) * k)
    fluff([(*on(dx, dy, 0.86), r) for dx, dy, r in ((-4.0, -3.8, 2.3), (-1.4, -4.4, 2.6), (1.6, -4.0, 2.5), (4.2, -3.6, 2.1))], m['snow'])
    for dx, h, r in ((-2.4, 5.0, 1.7), (1.4, 6.8, 2.1), (3.8, 3.8, 1.3)):
        q = on(dx, -3.2, 0.9)
        spike(q, (0, 1, 0), r, h, m['sky'], sides=5, shoulder=0.2)
    for dx, dy, r in ((-4.4, 1.6, 0.42), (-1.4, 4.4, 0.5), (3.6, 3.8, 0.42), (5.2, 0.6, 0.36), (-0.4, 1.9, 0.32), (0.6, 5.8, 0.3)):
        ball(on(dx, dy, 1.0), r, m['glass'], seg=10)
    pipe([on(5.4 * math.cos(t), 5.4 * math.sin(t), 1.03) for t in [2.0 + 0.16 * i for i in range(7)]], 0.55, m['glass'], [0.2, 0.8, 1, 1, 1, 0.8, 0.2])
    top = at(38.4)
    for k, (side, h) in enumerate(((-2.0, 3.2), (0, 4.8), (2.0, 3.2))):
        spike(tuple(Vector(top) + v * side), tuple(u + v * side * 0.16), 0.95, h, m['gold'], sides=6)
    ring(at(38.4), 2.6, 0.7, m['gold'], tuple(u))


CLOTH = (-WRIST[0], WRIST[1] - 6)


def hanky(m):
    """A handkerchief of ice. It lives up his left sleeve; he pulls it out to wipe himself where he was touched."""
    x, y = CLOTH
    out = [(-4.2, 5), (0, 6.2), (4.4, 5), (6.0, -1.5), (5.0, -5.4), (7.0, -10.2), (2.6, -8.8), (-0.4, -12.6), (-3.2, -8.8), (-7.0, -10.6), (-5.4, -5)]
    shell(rounded([(x + a, y + b) for a, b in out], 0.9), lambda px, py: 8 + 1.0 * math.sin((px - x) * 1.1 + (py - y) * 0.35), 0.8, m['rime'], bevel=0.3, step=0.8)
    pipe([(x + a * 0.86, y - 0.8 + b * 0.8, 9.6) for a, b in out[3:]], 0.28, m['teal'])
    flake((x, y - 3.6, 10.4), 2.6, m['teal'], 0.38)


def blow(m):
    """The mitten straight at the player, fur behind it and his signet ring on top."""
    x, y = 0, 45
    w = m['wool']
    n = 15
    fur([(x + 20.5 * math.cos(a), y - 1 + 18.6 * math.sin(a), -9) for a in [math.tau * i / n for i in range(n)]], 5.2, m, down=(0, 0, 1), long=0.9, seed=61)
    for row in (0, 1):
        for i in range(26):
            a = math.tau * (i + 0.5 * row) / 26
            tuft((x + (18.6 - row) * math.cos(a), y - 1 + (16.8 - row) * math.sin(a), -6 + 3 * row), (math.cos(a + 0.3), math.sin(a + 0.3), 0.12), 9.4 - 1.8 * row, 2.5,
                 m[('snow', 'rime', 'snow', 'lock')[(i + row) % 4]], 0.35)
    stone(720, (x, y, 0), (23.0, 19.5, 12), w, n=120, square=0.72, bevel=2.4, jitter=0.02)
    for i in range(4):  # four fingers under the wool
        fx = x + (i - 1.5) * 10.8
        dy = (-0.6, 1.4, 1.1, -1.0)[i]
        stone(724 + i, (fx, y + 5.0 + dy, 10.5), (5.9, 11.0, 8.4), w, n=70, square=0.8, bevel=1.6, jitter=0.02)
        if i < 3:
            pipe([(fx + 5.4, y + 14.5, 11.5), (fx + 5.4, y + 8, 17), (fx + 5.4, y - 0.5, 16.8), (fx + 5.4, y - 4.6, 14)], 0.95, m['fold'], [0.5, 1, 1, 0.4])
    stone(742, (x + 2.4, y - 10.6, 14), (15.6, 6.4, 7.4), w, n=70, square=0.8, bevel=1.8, jitter=0.02, turn=7)
    for i, (px, py, r) in enumerate(((-16, 5.6, 3.4), (16, 5.0, 3.2))):
        flake((x + px, y + py, 19.4), r, m['rime'], 0.55)
    # the ring: a small crown with his crystal in it
    cx, cy = x + 5.4, y + 7.4
    ring((cx, cy, 18.6), 6.2, 1.35, m['silver'], axis=(0, 0.1, 1))
    for i in range(8):
        a = math.tau * i / 8
        ball((cx + 6.4 * math.cos(a), cy + 6.4 * math.sin(a), 19.8), 1.0, m['silver'], seg=14)
    for i in range(6):
        a = math.tau * i / 6 + 0.3
        spike((cx + 2.6 * math.cos(a), cy + 2.6 * math.sin(a), 18), (math.cos(a) * 0.42, math.sin(a) * 0.42, 1), 2.1, 6.2, m['sky' if i % 2 else 'gem'], spin=i)
    spike((cx, cy, 18), (0, 0.06, 1), 2.8, 9, m['sky'], spin=0.4)


# ---------------------------------------------------------------- what is called

def core(m, state):
    """The Titans' gold crystal, held here by a claw of silver frost."""
    x, y = 0, 45
    turned((x, y, 0), [(8.4, 0), (8.6, 2), (7.6, 3.4), (6.4, 3.2), (6.0, 1.8), (0.01, 1.6)], m['silver'])
    for i in range(6):
        a = math.tau * (i + 0.5) / 6
        spike((x + 7.2 * math.cos(a), y + 7.2 * math.sin(a), 2.4), (math.cos(a) * 0.5, math.sin(a) * 0.5, 1), 1.25, 3.4, m['pale'], spin=i)
    gold, pale = T.gem('#FFB81E', 0.2), T.gem('#FFE27A', 0.7)
    if state == 'open':
        slab(T.ngon(24, 5.9), (x, y, 2.4), 0.4, T.glow('#FFE9A0', 1.6), bevel=0)
        for i in range(6):
            a = math.tau * i / 6
            spike((x + 4.6 * math.cos(a), y + 4.6 * math.sin(a), 2), (math.cos(a), math.sin(a), 0.7), 1.5, 5, gold if i % 2 else pale, spin=i)
        halo(x, y, 9, '#FFE27A', 0.8)
        return
    R.stand(_cut_gem(6.3, 4.4, gold), x, y, 3)
    if state == 'cracked':
        for pts in (((-4.5, 3), (-1.8, 1.4), (-0.6, 2.2), (0.8, -0.4), (3.2, -1), (4.6, -3.4)), ((0.8, -0.4), (-0.4, -2.4), (0.3, -4.6)), ((-0.6, 2.2), (0.6, 4.8))):
            pipe([(x + a, y + b, 7.7 - 0.05 * (a * a + b * b)) for a, b in pts], 0.55, m['dark'], None)
            pipe([(x + a, y + b, 8.2 - 0.05 * (a * a + b * b)) for a, b in pts], 0.24, T.glow('#FFFBE8', 2.4), None)
    halo(x, y, 9, '#FFB62E', 0.35)


def _cut_gem(r, h, mat, n=8):
    bm = bmesh.new()
    row = lambda rr, z, off: [bm.verts.new((math.cos(math.tau * (i + off) / n) * rr * R.U, math.sin(math.tau * (i + off) / n) * rr * R.U, z * R.U)) for i in range(n)]
    a, b, c = row(r, 0, 0), row(r * 0.84, h * 0.62, 0.5), row(r * 0.5, h, 0)
    for i in range(n):
        j = (i + 1) % n
        for f in ((a[i], a[j], b[i]), (a[j], b[j], b[i]), (b[i], c[j], c[i]), (b[i], b[j], c[j])):
            bm.faces.new(f)
    bm.faces.new(c)
    return B.add(bm, mat)


def icicle(m, broken=False):
    """Hangs with its point down, root at the joint."""
    y = 60
    fluff([(-2.6, y - 1, 0, 2.6), (0, y - 0.4, 1, 3.0), (2.6, y - 1.1, 0, 2.5)], m['snow'])
    if not broken:
        spike((0, y - 1, 0), (0, -1, 0), 4.2, 27, m['sky'], shoulder=0.16, spin=0.2)
        spike((-3.2, y - 1, 2), (-0.06, -1, 0), 1.9, 13, m['pale'], shoulder=0.2)
        spike((3.1, y - 1, 2), (0.05, -1, 0), 1.7, 10, m['ice'], shoulder=0.2)
        return
    spike((0, y - 1, 0), (0, -1, 0), 4.2, 9, m['sky'], shoulder=0.8, spin=0.2)
    for i, (x, dy, r, h, a) in enumerate(((-3.4, -13, 2.2, 7, 0.7), (3.0, -15, 2.4, 8, -0.5), (-0.6, -20, 1.9, 7, 0.2), (3.8, -24, 1.3, 4, 1.4), (-3.6, -25, 1.5, 5, -1.1))):
        spike((x, y + dy, i % 2), (math.sin(a), -math.cos(a), 0.2), r, h, m[('sky', 'pale', 'gem')[i % 3]], shoulder=0.35, spin=i)


def heart(m):
    """The crystal of the place: he holds it before him when the robe has gone."""
    for i, (x, h, r, lean) in enumerate(((-5.0, 11, 3.0, -0.42), (5.2, 10, 2.8, 0.45), (-2.6, 15, 3.5, -0.18), (3.0, 14, 3.3, 0.2), (0, 19, 4.6, 0.0))):
        spike((x, 34, i * 1.2), (lean, 1, 0.12), r, h, T.gem(('#2F7FD0', '#3FA6E0', '#2F7FD0', '#5CC6EE', '#4FB4EC')[i], 0.24), spin=0.3 + i * 0.2)
    fluff([(-7 + 2.4 * i, 33.2, 4 + i % 2, 2.1) for i in range(7)], m['snow'])
    halo(0, 46, 12, COLD, 0.4)


def snowflake(m):
    flake((0, 45, 0), 2.1, m['glass'], 0.3)
    halo(0, 45, 2.4, COLD, 0.5)


# ---------------------------------------------------------------- everything, by name

CRACKS = {'plate%d' % i: 'crack%d' % i for i in (1, 3, 5)}
# his right side is the picture of the left one: the poses draw it with -1 across
SAME = {
    'plate2': dict(of='plate1', at=(12, 44), parent='body', z=27),
    'plate4': dict(of='plate3', at=SHOULDER, parent='body', z=44), 'plate6': dict(of='plate5', at=(14, 25), parent='body', z=26),
    'armUpR': dict(of='armUpL', at=SHOULDER, parent='body', z=40), 'armLowR': dict(of='armLowL', at=ELBOW, parent='armUpR', z=64),
    'handR': dict(of='fistL', at=WRIST, parent='armLowR', z=62),
    'loose3': dict(of='loose1', at=(8.0, 48.5), parent='body', z=46)}
SLOTS = {'eyes': 'eyesOpen', 'mouth': 'mouthShut', 'handL': 'fistL'}


def winter():
    """The family's lamps are warm and would turn hoarfrost into cream."""
    for (o, _), c in zip(R.begin.lamps + R.begin.twin, ('#FFF4E4', '#D4E8FF', '#8CD6FF', '#CFE6F4', '#EAF3FF', '#A9DCEC')):
        o.data.color = rig.linear(c)[:3]


def build():
    random.seed(5)
    R.begin(bounce='#2A5A70', key=0.78, rim=0.45, back=0.5)
    winter()
    m = stuff()
    with part('legs', (0, 0), None, 18):
        legs(m)
    with part('body', (0, 14), None, 20):
        body(m)
    with part('shirt', (0, 14), None, 20, cell='body'):
        shirt(m)
    with part('shirtLegs', (0, 0), None, 18, cell='legs'):
        shins(m)
    # one side is made, the other shows it mirrored (see SAME): lit from both sides, so nobody sees it
    with part('plate1', (-12, 44), 'body', 27, soft=True):
        chest(m, -1)
    with part('plate5', (-14, 25), 'body', 26, soft=True):
        hip(m, -1)
    with part('plate3', (-SHOULDER[0], SHOULDER[1]), 'body', 44, soft=True):
        pauldron(m, -1)
    for n in (1, 2):
        with part('loose%d' % n, STRAND[n], 'body', 46 + (n == 2), soft=True):
            strand(m, n)
        with part('stump%d' % n, STRAND[n], 'body', 46, cell='loose%d' % n, soft=True):
            strand(m, n, True)
    with part('head', HEAD, 'body', 50):
        head(m)
    with part('cheeks', (0, 61.4), 'head', 51, line=3):  # made full; the poses let them in to three quarters at rest and blow them up
        cheeks(m)
    with part('cheekEmpty', (0, 61.4), 'head', 51, cell='cheeks', line=3):
        cheeks(m, True)
    with part('pupils', (0, EYE[1]), 'head', 52, line=0):
        pupils(m)
    for mood in ('open', 'half', 'angry', 'hurt', 'dizzy', 'shut'):
        with part('eyes' + mood.capitalize(), (0, EYE[1]), 'head', 53, cell='eyes', line=2):
            lids(m, mood)
    for mood in ('shut', 'talk', 'roar', 'o'):
        with part('mouth' + mood.capitalize(), MOUTH, 'head', 54, cell='mouth', line=2):
            mouth(m, mood)
    with part('whiskers', (0, 62), 'head', 55, line=3):
        whiskers(m)
    for side, s in (('L', -1), ('R', 1)):
        with part('brow' + side, (s * BROW[0], BROW[1]), 'head', 56, line=3):
            brow(m, s)
    with part('crown', (0, 81.5), 'head', 58):
        crown(m)
    with part('owl', (OWL[0], 84.8), 'crown', 59, line=3):
        owl(m)
    with part('owlUp', (OWL[0], 84.8), 'crown', 59, line=3):
        owl(m, True)
    with part('armUpL', (-SHOULDER[0], SHOULDER[1]), 'body', 40, soft=True):
        upper(m, -1)
    with part('armLowL', (-ELBOW[0], ELBOW[1]), 'armUpL', 64, soft=True):
        lower(m, -1)
    with part('fistL', (-WRIST[0], WRIST[1]), 'armLowL', 62, cell='handL', soft=True):
        mitten(m, -1, -WRIST[0], WRIST[1] - 8.6)
    with part('openL', (-WRIST[0], WRIST[1]), 'armLowL', 62, cell='handL', soft=True):
        mitten(m, -1, -WRIST[0], WRIST[1] - 8.6, True)
    # his sceptre stands behind the right mitten: a part of its own, so it can stay upright while the arm goes up
    with part('sceptre', (WRIST[0], WRIST[1] - 10), 'handR', 61, soft=True):
        sceptre(m, WRIST[0], WRIST[1] - 10, 0)
    with part('handCloth', CLOTH, 'handL', 61, soft=True, line=3):
        hanky(m)
    with part('blow', (0, 45), None, 90, soft=True):
        blow(m)
    for state in ('Whole', 'Cracked', 'Open'):
        with part('core' + state, (0, 45), None, 95, cell='core', line=3):
            core(m, state.lower())
    with part('icicle', (0, 60), None, 92, cell='prop'):
        icicle(m)
    with part('icicleBroken', (0, 60), None, 92, cell='prop'):
        icicle(m, True)
    with part('heart', (0, 45), None, 92, cell='prop'):
        heart(m)
    with part('flake', (0, 45), None, 92, cell='prop', line=0):
        snowflake(m)


# ---------------------------------------------------------------- drawn, not rendered: broken ice, the breath, the frost at the screen's edge

def glass_crack(img, seed, u=1.0, hot=None, n=5):
    """Ice breaks white: a star of splits with a dark lip, rings between them, a corner of small facets."""
    rnd = random.Random(seed)
    w, h = img.size
    big = 2
    al = img.getchannel('A')
    dark, core_, veil = (Image.new('L', (w * big, h * big), 0) for _ in range(3))
    dd, dc, dv = ImageDraw.Draw(dark), ImageDraw.Draw(core_), ImageDraw.Draw(veil)
    box = al.getbbox()
    cx, cy = (box[0] + box[2]) / 2 + rnd.uniform(-0.08, 0.08) * w, (box[1] + box[3]) / 2 + rnd.uniform(-0.06, 0.1) * h
    rays, a0 = [], rnd.uniform(0, math.tau)
    n = 7
    for i in range(n):
        a = a0 + math.tau * i / n + rnd.uniform(-0.38, 0.38)
        x, y = cx, cy
        pts = [(x, y)]
        for _ in range(7):
            a += rnd.uniform(-0.55, 0.55)
            step = rnd.uniform(12, 26) * u
            x, y = x + math.cos(a) * step, y + math.sin(a) * step
            pts.append((x, y))
        rays.append(pts[:(8, 4, 7, 5, 8, 3, 6)[i]])

    def draw(pts, width):
        m = len(pts) - 1
        for i in range(m):
            t = width * (1 - 0.7 * i / m)
            for d, off, tw in ((dd, 1.6 * u, t * 1.25), (dc, 0, t * 0.6)):
                q = [((px + off * 0.6) * big, (py + off) * big) for px, py in pts[i:i + 2]]
                d.line(q, fill=255, width=max(1, round(tw * big)))
                r = tw * big / 2
                d.ellipse((q[1][0] - r, q[1][1] - r, q[1][0] + r, q[1][1] + r), fill=255)
    for i in range(n):
        a, b = rays[i], rays[(i + 1) % n]
        for k in (1, 3):
            if len(a) > k and len(b) > k and rnd.random() < 0.3:
                draw([a[k], b[k + (rnd.random() < 0.5 and len(b) > k + 1)]], 3.4 * u)
        if i % 3 == 0 and len(a) > 3 and len(b) > 3:  # frosted panes between two splits
            dv.polygon([(p[0] * big, p[1] * big) for p in (a[0], a[1], a[2], a[3], b[3], b[2], b[1])], fill=255)
        draw(a, (9 if i in (0, 4) else 5.5) * u)
    inside = al.filter(ImageFilter.MinFilter(max(3, 2 * round(3 * u) + 1)))
    out = img.copy()
    for lay, color, k in ((veil, '#F4FDFF', 0.42), (dark, '#123A66', 0.95), (core_, '#FFFFFF', 1.0)):
        mk = ImageChops.multiply(lay.resize((w, h), Image.LANCZOS), inside).point(lambda v, k=k: int(v * k))
        out.paste(Image.new('RGBA', img.size, color), (0, 0), mk)
    out.putalpha(al)
    return out


def noise(w, h, cell, seed, wrap=True):
    """Soft value noise 0..1 that meets itself at the edges."""
    rnd = np.random.RandomState(seed)
    cw, ch = cell
    g = rnd.rand(max(2, round(h / ch)), max(2, round(w / cw)))
    big = np.tile(g, (3, 3))
    im = Image.fromarray((big * 255).astype(np.uint8)).resize((w * 3, h * 3), Image.BICUBIC).crop((w, h, 2 * w, 2 * h))
    return np.asarray(im).astype(np.float32) / 255


def keep(name, img, joint, cell, k):
    d = R.folder('frost', k)
    img.save(os.path.join(d, name + '.png'))
    with open(os.path.join(d, name + '.json'), 'w') as f:
        json.dump(dict(joint=joint, at=[0, 45], parent=None, z=92, cell=cell), f)


def drawn(k):
    # the breath, soft, so half its size will do: 256 x 128 of 512 x 256, from the lips at its left edge to the right, for the code to turn and stretch
    w, h = 512, 256
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    t, y = xx / w, (yy - h / 2 + 0.5) / (h / 2)
    wide = 0.24 + 0.62 * t ** 0.75
    q = np.abs(y) / wide
    body_ = np.clip(1 - q, 0, 1) ** 0.75
    n = 0.55 * noise(w, h, (90, 10), 3) + 0.45 * noise(w, h, (40, 5), 4)
    a = body_ * (0.5 + 0.62 * n) * np.clip(t / 0.05, 0, 1) * np.clip((1 - t) / 0.3, 0, 1) ** 0.8
    core_ = np.clip(1 - q * 1.9, 0, 1) ** 1.2 * (1 - 0.45 * t)
    rgb = np.stack([np.interp(core_ + 0.35 * n, (0, 0.5, 1.2), c) for c in ((150, 205, 255), (222, 242, 255), (238, 252, 255))], axis=2)
    img = Image.fromarray(np.dstack([rgb, np.clip(a + (np.random.RandomState(9).rand(h, w) - 0.5) * 0.09 * (a > 0.01), 0, 0.94) * 255]).astype(np.uint8), 'RGBA')
    d = ImageDraw.Draw(img)
    rnd = random.Random(2)
    for _ in range(34):
        u = rnd.uniform(0.08, 0.88)
        v = rnd.uniform(-0.78, 0.78) * (0.24 + 0.62 * u ** 0.75)
        x, yv, r = u * w, h / 2 + v * h / 2, rnd.uniform(1.6, 4.2)
        d.ellipse((x - r * 2.2, yv - r, x + r * 2.2, yv + r), fill=(255, 255, 255, 235))
    keep('breath', img.resize((round(w * k / 2), round(h * k / 2)), Image.LANCZOS), [0, h * k / 4], 'prop', k)
    # frost for the edge of the screen: grows down from its upper side, meets itself left and right
    w, h, big = 512, 150, 2
    lay = Image.new('L', (w * big, h * big), 0)
    d = ImageDraw.Draw(lay)

    def fern(x, y, a, length, width, deep):
        n_ = max(4, int(length / 9))
        for i in range(n_):
            t0 = i / n_
            x1, y1 = x + math.cos(a) * length / n_, y + math.sin(a) * length / n_
            for ox in (-w, 0, w):
                d.line(((x + ox) * big, y * big, (x1 + ox) * big, y1 * big), fill=255, width=max(1, round(width * (1 - 0.75 * t0) * big)))
            if deep and i:
                for s in (-1, 1):
                    fern(x, y, a + s * 0.95, length * (0.42 * (1 - t0) + 0.05), width * 0.62, deep - 1)
            x, y = x1, y1
            a += rnd.uniform(-0.06, 0.06)
    for i in range(15):
        fern((i + 0.5) * w / 15 + rnd.uniform(-9, 9), -4, math.pi / 2 + rnd.uniform(-0.45, 0.45), rnd.uniform(62, 122), 4.6, 2)
    ferns = np.asarray(lay.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255
    yy = np.mgrid[0:h, 0:w][0].astype(np.float32) / h
    veil = np.clip(1 - yy / (0.32 + 0.3 * noise(w, h, (64, 400), 7)), 0, 1) ** 1.1 * 0.8
    body_ = np.asarray(Image.fromarray((ferns * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(3))).astype(np.float32) / 255
    a = np.clip(np.maximum(veil, body_ * 0.86 * np.clip(1.3 - yy, 0, 1)), 0, 0.92)
    rgb = np.stack([v + (255 - v) * (0.1 + 0.9 * ferns) for v in (np.full_like(a, c) for c in (140, 200, 226))], axis=2)
    img = Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), 'RGBA')
    keep('frost', img.resize((round(w * k), round(h * k)), Image.LANCZOS), [w * k / 2, 0], 'prop', k)


# ---------------------------------------------------------------- the arena: a throne hall in a glacier

def footing(img):
    """His shadow, cold instead of brown: wider than the others', for the hem of a robe."""
    w, h = img.size
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = (xx / w - 0.5) * 100, (1 - yy / h) * 175 - R.FLOOR
    k = np.clip(np.exp(-((x / 33) ** 4 + ((y + 0.5) / 4.6) ** 2)) * 0.72, 0, 1)[..., None]
    a = np.asarray(img).astype(np.float32).copy()
    a[..., :3] = a[..., :3] * (1 - k) + np.array([6, 13, 24], np.float32) * k
    return Image.fromarray(a.round().astype(np.uint8), img.mode)


def window(m):
    """High behind the throne: a pointed window of blue panes, a green light far off behind it."""
    d, w, y0, y1 = -46, 17, 74, 136
    arch = [(-w, y0), (w, y0), (w, y1)] + [(w * math.cos(t), y1 + 26 * math.sin(t) ** 0.85) for t in [math.pi * i / 16 for i in range(1, 16)]] + [(-w, y1)]
    slab(arch, (0, 0, d), 1.0, m['pane'], bevel=0)
    pipe([(x, y, d + 2) for x, y in arch], 1.9, m['col'], cyclic=True)
    for x in (-5.8, 5.8):
        pipe([(x, y0, d + 1.6), (x, y1 + 22, d + 1.6)], 0.9, m['col'])
    for y in (92, 110, 128):
        pipe([(-w, y, d + 1.6), (w, y, d + 1.6)], 0.8, m['col'])


def aurora(img):
    """Northern lights behind the panes only: they are there all night, one sees them once the hall is dark."""
    w, h = img.size
    a = np.asarray(img.convert('RGB')).astype(np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = (xx / w - 0.5) * 100, (1 - yy / h) * 175
    inside = (np.abs(x) < 16.5) & (y > 75) & (y < 136 + 25 * np.sqrt(np.clip(1 - (x / 17) ** 2, 0, 1)))
    line = 118 + 9 * np.sin(x * 0.24 + 0.6) + 4 * np.sin(x * 0.6)
    lift = y - line
    k = np.where(lift > 0, np.exp(-lift / 15), np.exp(lift / 2.6)) * (0.72 + 0.28 * np.sin(x * 2.1)) * inside
    k2 = np.where(lift + 24 > 0, np.exp(-(lift + 24) / 9), np.exp((lift + 24) / 2.2)) * inside * 0.5
    for f, c in ((k * 0.5, (52, 190, 150)), (k2 * 0.5, (60, 130, 190))):
        a = 255 - (255 - a) * (1 - f[..., None] * np.array(c) / 255)
    return Image.fromarray(a.astype(np.uint8), 'RGB')


def courtier(m, seed, x, y0, d, h, turn=0):
    """Somebody who once kept the king waiting: a shape under ice."""
    rnd = random.Random(seed)
    fat = rnd.uniform(0.9, 1.15)
    turned((x, y0, d), [(8 * fat, 0), (7 * fat, h * 0.18), (4.6 * fat, h * 0.5), (5.4 * fat, h * 0.64), (4.0 * fat, h * 0.74), (0.01, h * 0.76)], m['ghost'], (0, 1, 0), seg=11)
    ball((x + turn, y0 + h * 0.83, d + 1), 3.6, m['ghost'], (1, 1.15, 1))
    kind = seed % 3
    if kind == 0:  # a tall hat
        turned((x + turn, y0 + h * 0.86, d), [(5.4, 0), (5.4, 0.9), (3.3, 1.2), (3.6, 8.5), (0.01, 8.6)], m['ghost'], (0.06, 1, 0), seg=14)
    elif kind == 1:  # a plume
        for i in range(4):
            tuft((x + turn, y0 + h * 0.9, d), (-0.5 + i * 0.35, 1, 0), 9, 1.4, m['ghost'], 0.3)
    else:  # high hair
        ball((x + turn, y0 + h * 0.93, d), 4.2, m['ghost'], (0.9, 1.5, 0.9))
    for s in (-1, 1):  # hands folded, waiting still
        pipe([(x + s * 4.6 * fat, y0 + h * 0.64, d + 2), (x + s * 5.6 * fat, y0 + h * 0.5, d + 4), (x + s * 0.8, y0 + h * 0.46, d + 7)], 1.7, m['ghost'], [1, 0.95, 0.8])


def column(m, x, y0, y1, r, d, seed):
    spike((x, y0, d), (0, 1, 0), r, y1 - y0, m['col'], spin=seed, shoulder=0.999)
    for i in range(4):
        rnd = random.Random(seed * 9 + i)
        spike((x + rnd.uniform(-r, r) * 1.1, y0 - 1, d + r * 0.6), (rnd.uniform(-0.12, 0.12), 1, 0), r * 0.42, rnd.uniform(10, 26), m['near'], spin=i)
        spike((x + rnd.uniform(-r, r) * 1.1, y1 + 1, d + r * 0.6), (rnd.uniform(-0.05, 0.05), -1, 0), r * 0.36, rnd.uniform(10, 28), m['near'], spin=i, shoulder=0.2)


def storm():
    """Phase 2, the blizzard: light only, over back and mid. It meets itself left and right, so it may slide."""
    w, h = 384, 672
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = (xx / w - 0.5) * 100, (1 - yy / h) * 175
    # bands of driven snow, sheared so that they fall from the right
    base = 0.6 * noise(w, h, (128, 34), 11) + 0.4 * noise(w, h, (64, 14), 12)
    shear = np.zeros_like(base)
    for r in range(h):
        shear[r] = np.roll(base[r], -round(r * w / h))  # one whole turn from top to bottom: no seam
    a = np.clip((shear - 0.46) * 1.5, 0, 0.6) * 0.55
    rnd = random.Random(12)
    lay = Image.new('L', (w * 2, h * 2), 0)
    d = ImageDraw.Draw(lay)
    for _ in range(150):
        px, py, n = rnd.uniform(0, w), rnd.uniform(0, h), rnd.uniform(5, 17)
        for ox in (-w, 0, w):
            d.line(((px + ox) * 2, py * 2, (px + ox - n) * 2, (py + n * 0.62) * 2), fill=rnd.randrange(80, 210), width=rnd.choice((2, 3, 4)))
    a = 1 - (1 - a) * (1 - np.asarray(lay.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255 * 0.5)
    a *= 1 - 0.7 * np.exp(-((y - 78) ** 2 / 2400))  # thin where he stands, for the whole width: the tile slides
    rgb = np.stack([np.full_like(a, v) for v in (168, 214, 232)], axis=2)
    path = os.path.join(R.SHEETS, 'frost_glow.webp')
    Image.fromarray(np.dstack([rgb, a * 255]).round().astype(np.uint8), 'RGBA').save(path, 'WEBP', quality=62, method=6, alpha_quality=60)
    print(path, os.path.getsize(path))


def arena(name, k):
    if name == 'glow':
        return storm()
    random.seed(7)
    R.begin(bounce='#16384C', key=0.42, rim=0.4, back=0.2)
    winter()
    R.begin.lamps[0][0].data.color = rig.linear('#CFE4F0')[:3]
    for el in next(n for n in bpy.context.scene.world.node_tree.nodes if n.type == 'VALTORGB').color_ramp.elements:
        c = el.color
        if c[0] > c[2]:  # the workshop's brown horizon would lie on the ice floor
            el.color = (c[2] * 0.6, c[1] * 1.0, c[0] * 1.1, 1)
    R.footing = footing
    m = stuff()
    cool = dict(rough=0.5, coat=0.12, mottle=0.55, scale=0.8, worn=0.55)
    m['wall'] = B.cut('wall', '#1C3A4C', '#4C7C92', '#0F2230', **cool)
    m['col'] = B.cut('col', '#2A5266', '#7FB4C6', '#152F3F', **cool)
    m['near'] = B.cut('near', '#34667C', '#A4DBE8', '#1B4356', **cool)
    m['pave'] = B.cut('pave', '#24404F', '#6C9AAC', '#142733', rough=0.22, coat=0.5, mottle=0.5, scale=0.7, worn=0.5)
    m['ghost'] = B.cut('ghost', '#234A5D', '#4F8396', '#17384A', rough=0.7, coat=0.0, mottle=0.5, scale=0.9, worn=0.3)
    m['pane'] = B.cut('pane', '#2C6480', '#3E86A2', '#1B4660', rough=0.4, coat=0.2, mottle=0.6, scale=0.7, glow=0.24)
    rnd = random.Random({'back': 5, 'mid': 6, 'front': 9}[name])
    if name == 'back':
        for i in range(21):  # a wall of standing ice, darker in the middle
            x = -55 + i * 5.5
            a = abs(x) / 55
            if abs(x) > 19:
                spike((x + rnd.uniform(-1, 1), 0, -44 + 14 * a), (0, 1, 0), 4.4, 178, m['wall'], spin=rnd.uniform(0, 1), shoulder=0.99)
            spike((x + 2, 0, -40 + 14 * a), (rnd.uniform(-0.04, 0.04), 1, 0), 3.8, 44 + 34 * a ** 2 + rnd.uniform(-7, 7), m['wall'], spin=rnd.uniform(0, 1))
        slab([(-24, 0), (24, 0), (24, 74), (-24, 74)], (0, 0, -47), 2, m['wall'], bevel=0.4)
        window(m)
        for i in range(17):  # the roof hangs in icicles
            x = -52 + 6.5 * i
            spike((x, 180, -30 + rnd.uniform(-6, 6)), (0, -1, 0), 3.4, 14 + 30 * (abs(x) / 52) ** 1.5 + rnd.uniform(0, 9), m['col'], spin=i, shoulder=0.2)
        # the back of the throne: ice that grew into a chair
        for i, (x, h) in enumerate(((-27, 74), (-21, 84), (21, 86), (27, 72))):
            spike((x, 18, -34), (0.05 * (1 if x > 0 else -1), 1, 0), 4.0, h - 18, m['col'], spin=i)
        halo(0, 116, 34, '#3E8CA8', 0.12)
        R.layer('frost', 'back', k, soft=1.8, budget=44_000, room=('#0D1D29', '#142C3A', '#101F2B'))
        path = os.path.join(R.SHEETS, 'frost_back.webp') if k >= 1 else os.path.join(R.SCRATCH, 'frost_back.png')
        img = aurora(Image.open(path))
        img.save(path, **(dict(quality=74, method=6) if k >= 1 else {}))
        print(os.path.getsize(path))
    elif name == 'mid':
        up = Vector((0, 0, 1))
        c = P(0, R.FLOOR - 3, -8)
        T.lathe(c - up * 9 * R.U, up, [(r * R.U, h * R.U) for r, h in ((66, 0), (68, 6), (68, 8.2), (66.5, 9))], m['pave'], 12)
        T.lathe(c + up * 0.05 * R.U, up, [(44 * R.U, 0), (44 * R.U, 0.5 * R.U)], m['near'], 72)
        T.lathe(c + up * 0.1 * R.U, up, [(41.5 * R.U, 0), (41.5 * R.U, 0.7 * R.U)], m['pave'], 72)
        T.lathe(P(0, 14, 0), up, [(130 * R.U, 0), (130 * R.U, 0.2 * R.U)], m['wall'], 60)
        for s in (-1, 1):
            column(m, s * 57, 22, 180, 5.5, -24, 3 + s)
            for i, (x, y, d, h) in enumerate(((29.5, 70, -34, 38), (42.5, 58, -28, 46))):
                spike((s * x, 24, d), (0, 1, 0), 7.6, y - 23, m['wall'], spin=0.2 + i, shoulder=0.98)  # each on a block of ice
                courtier(m, 4 + i * 2 + s, s * x, y, d, h, turn=-s * 1.4)
            fluff([(s * (36 + i * 5), 26.6 - i * 1.2, 4 + i * 2, 3.4 - 0.2 * i) for i in range(5)], m['near'], res=0.06)
        R.layer('frost', 'mid', k, budget=48_000, stand_on=True)
    else:
        for s in (-1, 1):  # drifts and broken steps in the lower corners; the thumb works between them
            for i, (x, y, r, h) in enumerate(((50, -2, 5.4, 34), (43, -3, 4.2, 23), (36, -3, 3.2, 14), (54, -2, 4, 44), (30, -3, 2.4, 9))):
                spike((s * x, y, 10 + i), (s * 0.12, 1, 0.05), r, h + rnd.uniform(-2, 2), m['near' if i % 2 else 'col'], spin=i)
            fluff([(s * (52 - i * 6.4), 1.6 - 0.7 * i, 22, 6.4 - i * 0.8) for i in range(5)], m['frosted'] if 'frosted' in m else m['near'], res=0.07)
            for i in range(4):
                spike((s * (52 - i * 4.4), 180, 14), (0, -1, 0), 2.6 - 0.3 * i, 40 - i * 9 + rnd.uniform(-3, 3), m['near'], spin=i, shoulder=0.15)
        for i in range(15):
            x = -49 + 7 * i
            stone(470 + i, (x, -2.4 + rnd.uniform(-1, 1), 20), (4.8, 3.4, 4), m['col'], n=22, bevel=0.6)
        R.layer('frost', 'front', k, budget=44_000)


def trophy():
    """The bust for the trophy shelf: his skin in bronze, beard and frost in pale stone, on the stand all eight share. 192 px."""
    R.begin(bounce='#5A3A1C', key=0.95, rim=0.6)
    m = stuff()
    worn = dict(rough=0.3, coat=0.3, metal=0.8, mottle=0.5, scale=1.6, worn=0.8)
    bronze = B.cut('bronze', '#9C5F24', '#FFD48A', '#4E2A0E', **worn)
    light = B.cut('bronze light', '#C98A3E', '#FFE7B8', '#7A4A1C', **worn)
    shade = B.cut('shade', '#6E4018', '#D89A4C', '#341A08', **worn)
    rock = B.cut('rock', '#C6C1B8', '#FFFBF2', '#857F78', rough=0.5, coat=0.2, mottle=0.5, scale=1.6, worn=0.6)
    m.update({k: bronze for k in ('face', 'lid', 'rosy', 'ice', 'pale', 'sky')})
    m.update({k: light for k in ('gold', 'nose', 'gem', 'blue', 'ribbon', 'silver', 'air', 'glass')})
    m.update({k: shade for k in ('slate', 'wool', 'tail', 'deep', 'teal')})
    m.update({k: rock for k in ('snow', 'rime', 'lock', 'white')})
    before = set(bpy.context.scene.objects)
    head(m)
    cheeks(m, True)
    crown(m)
    owl(m)
    whiskers(m)
    for s in (-1, 1):
        brow(m, s)
    lids(m, 'open')
    mouth(m, 'shut')
    for s in (-1, 1):  # eyes as a sculptor cuts them
        T._disc(EYE[2] * R.U * 1.03, 0.5, shade).matrix_world = R.face(s * EYE[0], EYE[1], 11.4)
        T._disc(EYE[2] * R.U * 1.05, 0.26, m['dark']).matrix_world = R.face(s * EYE[0], EYE[1], 11.4)
    bpy.context.view_layer.update()
    T._fit([o for o in bpy.context.scene.objects if o not in before], (0.06, 0.045, 0.94, 0.79))
    T._glows.clear()
    T.plinth(0.765, 0.93)
    for o, _ in R.begin.twin:
        o.data.energy = 0
    scene = bpy.context.scene
    scene.camera.location = P(0, 50, 0) + T.TOWARD * 10
    scene.camera.data.ortho_scale = T.V
    pic = T._finish(T._shoot(576, 40), 'idle')
    pic = pic.crop(pic.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
    pic = pic.resize((round(pic.width * 182 / pic.height), 182), Image.LANCZOS)  # as large on the shelf as the others
    img = Image.new('RGBA', (192, 192), (0, 0, 0, 0))
    img.paste(pic, ((192 - pic.width) // 2, 5))
    path = os.path.join(R.SHEETS, 'trophy-5.webp')
    img.save(path, 'WEBP', quality=88, method=6)
    print(path, img.getbbox(), os.path.getsize(path))


def tight(k, size=R.SHEET, gap=3, tries=60):
    """This sheet is nearly full, and largest first does not always fit: look for an order that does and hand it to pack()."""
    box = {}
    for n, p in R.load('frost', k).items():
        b = p['img'].getchannel('A').point(lambda v: 255 if v > 3 else 0).getbbox()
        box[n] = (round((b[2] - b[0]) / k) + gap, round((b[3] - b[1]) / k) + gap)

    def lowest(order):
        free, low = [(0, 0, size, size)], 0
        for n in order:
            w, h = box[n]
            fits = [(min(fw - w, fh - h), fy, fx) for fx, fy, fw, fh in free if fw >= w and fh >= h]
            if not fits:
                return None
            _, y, x = min(fits)
            left = []
            for fx, fy, fw, fh in free:
                if x >= fx + fw or x + w <= fx or y >= fy + fh or y + h <= fy:
                    left.append((fx, fy, fw, fh))
                    continue
                left += [r for r in ((fx, fy, x - fx, fh), (x + w, fy, fx + fw - x - w, fh), (fx, fy, fw, y - fy), (fx, y + h, fw, fy + fh - y - h))
                         if r[2] > 8 and r[3] > 8]
            left = list(dict.fromkeys(left))
            free = [a for a in left if not any(a != b and a[0] >= b[0] and a[1] >= b[1] and a[0] + a[2] <= b[0] + b[2] and a[1] + a[3] <= b[1] + b[3]
                                               for b in left)]
            low = max(low, y + h)
        return low
    rnd = random.Random(1)
    print('sheet filled to %.1f %%' % (100 * sum(w * h for w, h in box.values()) / size ** 2))
    for i in range(tries):
        rub = 0.0 if i < 3 else 0.35
        by = (lambda n: max(box[n]), lambda n: box[n][0] * box[n][1], lambda n: sum(box[n]))[i % 3]
        order = sorted(box, key=lambda n: -by(n) * rnd.uniform(1 - rub, 1 + rub))
        if lowest(order):
            print('order found after', i + 1)
            return order
    sys.exit('THE SHEET IS FULL: %d orders tried' % tries)


if __name__ == '__main__':
    R.crack = glass_crack
    if sys.argv[1:2] == ['pack']:
        found = tight(float(sys.argv[2]) if len(sys.argv) > 2 else 1.0)
        # the many small edges cost more bytes than the colours: fewer steps of alpha leave room for a finer picture
        save = Image.Image.save
        Image.Image.save = lambda self, f, kind=None, **kw: save(self, f, kind, **(dict(kw, alpha_quality=70) if kind == 'WEBP' else kw))
        R.sorted = lambda it, key=None: list(found) if key and set(it) == set(found) else sorted(it, key=key)
    job = sys.argv[1:2]
    if job == ['arena']:
        arena(sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 1.0)
    elif job == ['drawn']:
        drawn(float(sys.argv[2]) if len(sys.argv) > 2 else 1.0)
    elif job == ['trophy']:
        trophy()
    else:
        R.main('frost', build, SLOTS, CRACKS, SAME)
