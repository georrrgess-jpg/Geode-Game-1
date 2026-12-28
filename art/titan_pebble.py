"""Titan 1, the River Warden, in living parts. See the steps at the top of titans_rig.py.

    GEAR_SCRATCH=<folder> python art/titan_pebble.py render 0.25          # everything small
    GEAR_SCRATCH=<folder> python art/titan_pebble.py render 1 head crown  # finals, by name
    GEAR_SCRATCH=<folder> python art/titan_pebble.py twins 1 ; ... pack 1 ; ... poses out.png
    GEAR_SCRATCH=<folder> python art/titan_pebble.py arena back|mid|front|glow 1
    GEAR_SCRATCH=<folder> python art/titan_pebble.py trophy

A sleepy grandfather of river stone. Everything on him is round: the water has had ten thousand years.
Drawn units: 100 high, feet at (0, 0), y up here and down in the game.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402
from PIL import Image  # noqa: E402

import rig  # noqa: E402
import titan_magma as M  # noqa: E402  (the gold cores are the same for every Titan)
import titans_b as B  # noqa: E402
import titans_lib as T  # noqa: E402
import titans_rig as R  # noqa: E402
from titans_rig import P, ball, halo, part, pipe, ring, slab, spike, stand, turned  # noqa: E402

SHOULDER, ELBOW, WRIST = (29.0, 57.5), (34.0, 41.0), (35.5, 25.5)  # the right side; the left is its mirror
TORSO = R.bulge(0, 40, 0, 34, 32.5, 22, 2.5)
FACE = R.bulge(0, 62.5, 10, 21.5, 15.5, 14, 2.5)
EYE_D = 21.6
HEAD, EYE, MOUTH, NOSE = (0, 52), (9.4, 67.0, 5.6), (0, 51.6), (0, 60.6)
DOOR = (0.0, 26.0)
FROG = (-33.0, 66.4)


# ---------------------------------------------------------------- surfaces

def wet(m, low, high, rough=0.1):
    """Dry above, wet below: the lower third of him stands in the river and shines."""
    n, l, p = B.nodes_of(m)
    split = n.new('ShaderNodeSeparateXYZ')
    l.new(n.new('ShaderNodeNewGeometry').outputs['Position'], split.inputs[0])
    span = n.new('ShaderNodeMapRange')
    span.inputs['From Min'].default_value, span.inputs['From Max'].default_value = P(0, low).z, P(0, high).z
    span.inputs['To Min'].default_value, span.inputs['To Max'].default_value = rough, p.inputs['Roughness'].default_value
    l.new(split.outputs['Z'], span.inputs['Value'])
    l.new(span.outputs['Result'], p.inputs['Roughness'])
    return m


def aged(m, band=None, scale=0.9, specks=None, dimples=0.35):
    """What ten thousand years leave: pale rings right through the stone, spots of another mineral, and soft dents."""
    n, l, p = B.nodes_of(m)
    base = p.inputs['Base Color'].links[0].from_socket
    where = n.new('ShaderNodeNewGeometry').outputs['Position']

    def cloud(k, detail=2.0):
        t = n.new('ShaderNodeTexNoise')
        t.inputs['Scale'].default_value, t.inputs['Detail'].default_value = k, detail
        l.new(where, t.inputs['Vector'])
        return t.outputs['Fac']

    def lay(fac, color):
        nonlocal base
        mix = n.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        l.new(fac, mix.inputs['Factor'])
        l.new(base, mix.inputs[6])
        mix.inputs[7].default_value = rig.linear(color)
        base = mix.outputs[2]

    if band:
        split = n.new('ShaderNodeSeparateXYZ')
        l.new(where, split.inputs[0])
        bend = n.new('ShaderNodeMath')
        bend.operation = 'MULTIPLY_ADD'
        l.new(cloud(1.5, 1.0), bend.inputs[0])
        bend.inputs[1].default_value = 1.3
        tip = n.new('ShaderNodeMath')
        tip.operation = 'MULTIPLY_ADD'
        l.new(split.outputs['X'], tip.inputs[0])
        tip.inputs[1].default_value = 0.35
        l.new(split.outputs['Z'], tip.inputs[2])
        l.new(tip.outputs[0], bend.inputs[2])
        times = n.new('ShaderNodeMath')
        times.operation = 'MULTIPLY'
        times.inputs[1].default_value = scale
        l.new(bend.outputs[0], times.inputs[0])
        frac = n.new('ShaderNodeMath')
        frac.operation = 'FRACT'
        l.new(times.outputs[0], frac.inputs[0])
        g = B.ramp(n, [(0.0, '#000000'), (0.40, '#000000'), (0.46, '#D0D0D0'), (0.53, '#202020'), (0.58, '#000000'), (0.62, '#A0A0A0'), (0.66, '#000000'), (1.0, '#000000')])
        l.new(frac.outputs[0], g.inputs['Fac'])
        lay(g.outputs['Color'], band)
    if specks:
        g = B.ramp(n, [(0.0, '#000000'), (0.62, '#000000'), (0.66, '#B0B0B0'), (1.0, '#B0B0B0')])
        l.new(cloud(9.0, 1.0), g.inputs['Fac'])
        lay(g.outputs['Color'], specks)
    l.new(base, p.inputs['Base Color'])
    if dimples:
        b = n.new('ShaderNodeBump')
        b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = dimples, 0.05
        l.new(cloud(5.5, 2.5), b.inputs['Height'])
        for name in ('Normal', 'Coat Normal'):
            if not p.inputs[name].links:
                l.new(b.outputs['Normal'], p.inputs[name])
    return m


def stuff():
    """Warm granite in three values, white quartz, moss, reeds, bronze gone soft, and clear water under it all."""
    rock = dict(coat=0.25, mottle=0.6, scale=1.25, worn=0.35)
    m = dict(
        rock=B.cut('granite', '#879179', '#D6D6B6', '#566150', rough=0.44, **rock),
        dark=B.cut('granite dark', '#4B5145', '#969A7C', '#2B3029', rough=0.44, **rock),
        limb=B.cut('granite limb', '#666F5B', '#BDBF9C', '#3F483B', rough=0.42, **rock),
        shell=B.cut('granite shell', '#A3AA90', '#ECE9CB', '#6C7662', rough=0.4, **rock),
        face=B.cut('river face', '#B5A88C', '#EADFC2', '#81765F', rough=0.4, coat=0.35, mottle=0.45, scale=1.4, worn=0.4),
        nose=B.cut('river nose', '#B08D68', '#E6C79E', '#7C5E42', rough=0.24, coat=0.7, mottle=0.4, scale=1.8, worn=0.3),
        pale=B.cut('river pale', '#CDC0A0', '#F6ECCF', '#9C8F70', rough=0.24, coat=0.6, mottle=0.35, scale=2.0, worn=0.3),
        lid=B.cut('river lid', '#A4926F', '#D8C69E', '#7B6B4E', rough=0.42, coat=0.3, mottle=0.3, worn=0.4),
        quartz=B.cut('quartz', '#EDF1EA', '#FFFFFF', '#B9CCCB', rough=0.14, coat=0.8, mottle=0.4, scale=3.0, worn=0.3, glow=0.05),
        moss=B.cut('moss', '#6FA53A', '#A9CF58', '#46772A', rough=0.85, coat=0.0, mottle=0.5, scale=3.0),
        moss2=B.cut('moss light', '#8FBF45', '#C5DE74', '#5B8D30', rough=0.85, coat=0.0, mottle=0.4, scale=3.0),
        moss3=B.cut('moss deep', '#3F6D2A', '#6D9A3A', '#28491D', rough=0.9, coat=0.0, mottle=0.4, scale=3.0),
        reed=B.cut('reed', '#7F9A3A', '#C3CC6C', '#4F6A28', rough=0.45, coat=0.3, mottle=0.4, scale=3.0),
        reed2=B.cut('reed dark', '#54752F', '#8FA94E', '#35501F', rough=0.5, coat=0.3, mottle=0.4, scale=3.0),
        straw=B.cut('straw', '#CFC07C', '#F6EBB4', '#94884A', rough=0.45, coat=0.3, mottle=0.4, scale=3.0),
        tail=B.cut('cattail', '#8A4E26', '#C98A50', '#5A2F16', rough=0.85, coat=0.0, mottle=0.3, scale=5.0),
        brass=B.cut('old bronze', '#B9803A', '#FFD98E', '#5E6E4A', rough=0.3, coat=0.35, metal=0.8, mottle=0.55, scale=2.6, worn=0.8),
        bright=rig.gold('bright', '#F0B548', 0.2), snail=B.cut('snail', '#C98C4C', '#F6D29A', '#7C4A22', rough=0.2, coat=0.9, mottle=0.4, scale=5.0),
        petal=rig.material('petal', '#FFF6EA', rough=0.5), pink=rig.material('pink', '#F39BB4', rough=0.5), eye=rig.material('flower eye', '#F2B53A', rough=0.5),
        water=rig.material('water', '#3FB6D6', rough=0.05, coat=1.0, emit='#2FA8D0', emit_strength=0.32),
        crystal=T.gem('#38BDE6', 0.3), clear=T.gem('#A9EBFA', 0.42), gem=T.gem('#1B86B6', 0.24),
        deep=rig.material('deep', '#1C2620', rough=0.8), pit=rig.material('pit', '#0F3440', rough=0.5),
        maw=rig.material('maw', '#3A1A14', rough=0.7), tongue=rig.material('tongue', '#D8766A', rough=0.3, coat=0.6),
        frog=B.cut('frog', '#8ED12C', '#D3F27A', '#5FA31C', rough=0.16, coat=1.0, mottle=0.35, scale=5.0),
        belly=rig.material('belly', '#F0F2B0', rough=0.25, coat=0.8), white=rig.material('sclera', '#FFF4DC', rough=0.12, coat=1.0, emit='#FFE9C0', emit_strength=0.14))
    aged(m['rock'], '#B9BF9E', 0.85, '#565F4F')
    aged(m['limb'], '#A3AB8A', 0.85, '#454E40')
    aged(m['shell'], '#DDDCBE', 0.8, '#6A745F')
    aged(m['dark'], None, 1, '#353B32')
    aged(m['face'], '#DCCBA2', 0.7, '#A08E69', 0.25)
    aged(m['nose'], None, 1, '#8E6B4A', 0.2)
    aged(m['pale'], None, 1, '#AE9F7E', 0.25)
    for k in ('dark', 'limb', 'rock'):
        wet(m[k], 6, 36)
    return m


# ---------------------------------------------------------------- shapes

def skin(v, seed, size, power, dent, freq, cuts):
    """Where a worn pebble's surface is in the direction v, in units from its middle."""
    q = Vector([abs(c) ** power for c in v])
    p = v / max(1e-6, (q.x + q.y + q.z)) ** (1 / power)
    p = p * (1 + dent * noise.noise(p * freq + Vector((seed * 3.7, seed * 1.3, 0))))
    for no, c in cuts:  # a face the river has rubbed flat, its rim still soft
        over = p.dot(no) - c
        if over > -0.06:
            p = p - no * (over + 0.06) ** 2 / (over + 0.12) if over < 0.5 else p - no * over
    return Vector((p.x * size[0], p.y * size[1], p.z * size[2]))


def faces(seed, n, near=0.84):
    rnd = random.Random(seed)
    out = []
    for i in range(n):
        a = rnd.uniform(0, math.tau)
        v = Vector((math.cos(a), math.sin(a), rnd.uniform(0.0, 0.7))).normalized()
        out.append((v, rnd.uniform(near, near + 0.08)))
    return out


def pebble(seed, at, size, mat, power=2.5, dent=0.1, freq=1.1, cuts=0, near=0.84, sub=5, **kw):
    """A river stone filling the box 2 x size."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    planes = faces(seed + 77, cuts, near)
    for v in bm.verts:
        v.co = skin(v.co.normalized(), seed, size, power, dent, freq, planes) * R.U
    return stand(B.add(bm, mat, smooth=True), *at, **kw)


def tufts(seed, spots, r, m, mats=('moss', 'moss', 'moss2', 'moss3')):
    """Cushions of moss: many small soft lumps, darker ones deeper in."""
    rnd = random.Random(seed)
    per = {}
    for i, (x, y, d) in enumerate(spots):
        k = mats[i % len(mats)]
        bm = per.setdefault(k, bmesh.new())
        got = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
        s = r * rnd.uniform(0.7, 1.3) * (0.92 if k == 'moss3' else 1.06 if k == 'moss2' else 1)
        c = P(x, y, d - (0.45 * s if k == 'moss3' else 0))
        for v in got['verts']:
            n = v.co.normalized()
            v.co = c + n * s * R.U * rnd.choice((0.72, 0.86, 1.0, 1.3))
    for k, bm in per.items():
        B.add(bm, m[k])


def patch(seed, cx, cy, rx, ry, surface, n, r, m, lift=0.0, **kw):
    """Moss laid on surface(x, y) in an oval that frays at its rim."""
    rnd = random.Random(seed)
    out = []
    for i in range(n):
        t = math.sqrt((i + 0.5) / n)
        a = i * 2.399963
        x, y = cx + math.cos(a) * rx * t * rnd.uniform(0.85, 1.15), cy + math.sin(a) * ry * t * rnd.uniform(0.85, 1.15)
        out.append((x, y, surface(x, y) + lift))
    tufts(seed, out, r, m, **kw)


def flower(m, x, y, d, r=1.5, mat='petal', turn=0.0):
    for i in range(5):
        a = math.tau * i / 5 + turn
        ball((x + math.cos(a) * r * 0.72, y + math.sin(a) * r * 0.72, d), r * 0.56, m[mat], (1, 1, 0.45), seg=16)
    ball((x, y, d + r * 0.22), r * 0.42, m['eye'], (1, 1, 0.7), seg=16)


def snail(m, x, y, d, r=2.4, s=1):
    """An empty shell stuck in a chink."""
    n = 26
    pts, rad = [], []
    for i in range(n):
        t = i / (n - 1)
        a, q = s * (t * 2.4 * math.tau), r * (1 - t) ** 1.15
        pts.append((x + math.cos(a) * q * 0.62, y + math.sin(a) * q * 0.62, d + t * r * 0.75))
        rad.append(max(0.1, (1 - t) ** 1.0))
    pipe(pts, r * 0.44, m['snail'], rad)


def vein(m, pts, surface, r=1.0, lift=0.0, branch=()):
    """Quartz let into the stone: a river seen from high above."""
    def lay(q, k):
        smooth = T.smooth([Vector((x, y, 0)) for x, y in q], 5)
        n = len(smooth) - 1
        pipe([(v.x, v.y, surface(v.x, v.y) + lift - r * k * 0.3) for v in smooth], r * k, m['quartz'],
             [(0.72 + 0.4 * noise.noise(Vector((v.x * 0.5, v.y * 0.5, k)))) * min(1, 0.25 + 4 * min(i, n - i) / n) for i, v in enumerate(smooth)])
    lay(pts, 1.0)
    for b in branch:
        lay(b, 0.55)


def leaf(pts, r, mat):
    n = len(pts) - 1
    return pipe(pts, r, mat, [max(0.05, math.sin(math.pi * min(0.999, 0.22 + 0.78 * i / n)) ** 0.7) for i in range(n + 1)])


def front(*stones):
    """The front of what was built as a function (x, y) -> d, to lay moss and quartz on it, dents and all."""
    trees = []
    for o in stones:
        w = o.matrix_world
        trees.append(BVHTree.FromPolygons([w @ v.co for v in o.data.vertices], [tuple(f.vertices) for f in o.data.polygons]))

    def f(x, y):
        best = None
        for t in trees:
            hit = t.ray_cast(P(x, y, 80), -T.TOWARD)[0]
            if hit:
                d = (hit - P(x, y, 0)).dot(T.TOWARD) / R.U
                best = d if best is None else max(best, d)
        return -4.0 if best is None else best
    return f


# ---------------------------------------------------------------- body

def legs(m):
    pebble(10, (0, 11, 0), (23, 6.4, 13), m['dark'], dent=0.08)
    for s in (-1, 1):
        foot = pebble(12 + s, (s * 15, 7, 4), (12.6, 7.4, 14), m['dark'], power=2.7, dent=0.12, cuts=3)
        for i in range(3):
            pebble(20 + i + 4 * s, (s * 15 + (i - 1) * 7.0, 3.7 + (0.7 if i == 1 else 0), 16.5), (4.0, 3.9, 4.4), m['rock'], dent=0.06, sub=4)
        patch(30 + s, s * 16, 12.6, 8, 1.9, front(foot), 34, 1.25, m)
    flower(m, 20, 12.6, 14, 1.3)


def bed(m, seed, x, y, rx, ry, surface, spikes):
    """What a plate hid: a hollow of clear water-crystal with pebbles lying in it."""
    d = surface(x, y)
    ball((x, y, d - 3.4), 1, m['pit'], (rx, ry, 4.2))
    ball((x, y - 0.3, d - 2.2), 1, m['water'], (rx * 0.9, ry * 0.88, 4.6))
    rnd = random.Random(seed)
    for i in range(5):
        a = rnd.uniform(0, math.tau)
        q = 0.62 * math.sqrt(rnd.random())
        pebble(seed + i, (x + math.cos(a) * rx * q, y - ry * 0.35 + math.sin(a) * ry * q * 0.5, d + 2.6), (1.9, 1.4, 1.3), m[('pale', 'nose', 'rock')[i % 3]], sub=3)
    for i, (sx, sy, h, lean) in enumerate(spikes):
        spike((x + sx * rx, y + sy * ry, d + 0.6), (lean, 1, 0.45), 2.4 + 0.3 * (i % 3), h * 1.1, m[('crystal', 'clear', 'gem')[i % 3]], spin=i * 0.5)
    for i in range(11):
        a = math.tau * i / 11
        pebble(seed + 30 + i, (x + math.cos(a) * rx * 1.02, y + math.sin(a) * ry * 1.02, surface(x + math.cos(a) * rx, y + math.sin(a) * ry) + 0.4),
               (2.6 + rnd.uniform(-0.5, 0.5), 2.1, 2.2), m['dark'], sub=3)


def body(m):
    o = pebble(1, (0, 40, 0), (34, 32.5, 22), m['dark'], dent=0.07, cuts=4, near=0.9, sub=6)
    for s in (-1, 1):
        bed(m, 100 + s * 9, s * 19.5, 44.5, 9.6, 7.8, TORSO, ((-0.35, -0.45, 6.4, -0.35), (0.2, -0.5, 8.5, 0.1), (0.5, -0.3, 6.0, 0.55)))
        bed(m, 140 + s * 9, s * 22.6, 22.6, 7.4, 8.6, TORSO, ((-0.3, -0.45, 6.4, -0.3), (0.3, -0.5, 8.0, 0.3), (0.0, -0.1, 5.0, 0.0)))
        pebble(170 + s, (s * 25, 57, 2), (9, 8, 9), m['dark'], sub=4)
    vein(m, [(-9, 70), (-6, 60), (-9.6, 52), (-5, 45), (3, 41.6), (8.6, 44), (9.6, 51), (15, 56)], front(o), 1.3, branch=([(-6, 47), (-7, 41), (-11, 38)], [(4, 42), (6, 39.5), (11, 37.4)]))
    # the hollow in his middle, where the crystal of the river sleeps
    x, y = DOOR
    d = TORSO(x, y)
    ball((x, y, d - 5), 1, m['pit'], (13.6, 12.4, 6))
    ball((x, y - 1.2, d - 4.4), 1, m['water'], (12.2, 10.6, 6))
    for i, (sx, h, r, lean) in enumerate(((-7, 9, 2.4, -0.45), (7, 9.4, 2.5, 0.4), (-3.4, 12, 2.9, -0.15), (3.6, 11.4, 2.8, 0.16), (0.2, 15, 3.5, 0.0))):
        spike((x + sx, y - 7.4, d - 0.6 + i * 0.3), (lean, 1, 0.2), r, h, m[('gem', 'crystal', 'crystal', 'gem', 'clear')[i]], spin=i * 0.4)
    for i in range(7):
        pebble(190 + i, (x - 9 + 3 * i, y - 7.6 + 0.12 * (i - 3) ** 2, d + 1.4), (2.2, 1.6, 1.6), m[('pale', 'rock', 'nose')[i % 3]], sub=3)
    for i in range(16):
        a = math.tau * (i + 0.5) / 16
        pebble(200 + i, (x + math.cos(a) * 13.8, y + math.sin(a) * 12.4, d - 0.4), (3.2, 2.5, 2.6), m['limb' if i % 3 else 'dark'], sub=3, turn=math.degrees(a) + 90)
    patch(210, 9, 13.6, 6, 1.5, TORSO, 22, 1.2, m, lift=1)
    patch(211, -29, 33.8, 2.6, 2.2, TORSO, 14, 1.2, m)
    snail(m, -12.6, 13.4, TORSO(-12, 13) + 1.8, 2.3)
    halo(0, y, 12, '#5FD8F5', 0.28)


def door(m):
    """The slab before the crystal: a flat stone with the river's bend let into it in quartz."""
    x, y = DOOR
    f = pebble(230, (x, y, 23), (13.6, 12.4, 5.4), m['shell'], power=2.6, dent=0.06, cuts=2, near=0.88)
    f = front(f)
    pts = [(math.cos(a) * (8.8 - 0.62 * a), y + math.sin(a) * (8.0 - 0.56 * a)) for a in [i * 0.4 for i in range(32)]]
    vein(m, pts, f, 1.15)
    vein(m, [(8.6, y + 0.4), (10.3, y + 2.4), (12.4, y + 2.9)], f, 1.0)
    patch(231, x - 6, y + 10.2, 6.4, 1.7, f, 26, 1.25, m, lift=0.2)
    snail(m, x + 8.6, y - 6.6, f(x + 8.6, y - 6.6) + 0.6, 2.2, -1)
    flower(m, x - 8.4, y + 9.4, f(x - 8.4, y + 9.0) + 1.8, 1.25, 'pink')


def chest(m, s):
    x, y, d = s * 19.5, 44.5, TORSO(17, 44.5) + 1.2
    o = pebble(240 + s, (x, y, d), (11.6, 9.4, 6.4), m['shell' if s > 0 else 'rock'], dent=0.12, cuts=3, turn=-s * 10)
    f = front(o)
    if s < 0:
        vein(m, [(x - 10.4, y + 3.6), (x - 5, y + 4.2), (x - 1, y - 0.2), (x + 4, y - 0.6), (x + 9.8, y - 4.4)], f, 1.6, branch=([(x - 1.4, y), (x - 4, y - 4), (x - 3.4, y - 7)],))
        patch(245, x - 2, y + 7.2, 5.6, 1.6, f, 24, 1.2, m, lift=0.2)
    else:
        patch(246, x + 4.6, y + 5.0, 5.4, 3.0, f, 40, 1.25, m, lift=0.2)
        flower(m, x + 5.4, y + 5.0, f(x + 5.4, y + 5) + 2.0, 1.5)
        flower(m, x + 1.6, y + 6.4, f(x + 1.6, y + 6.4) + 2.0, 1.15, 'pink', 0.4)
        snail(m, x - 5.6, y - 3.4, f(x - 5.6, y - 3.4) + 0.4, 2.2)


def flank(m, s):
    x, y, d = s * 23.0, 22.6, TORSO(20, 22.6) + 1.0
    o = pebble(250 + s, (x, y, d), (9.4, 10.4, 6.2), m['rock' if s > 0 else 'shell'], dent=0.12, cuts=3, turn=s * 8)
    f = front(o)
    if s > 0:
        vein(m, [(x - 8.4, y + 6.2), (x - 3.4, y + 3.8), (x - 1.2, y - 1.4), (x + 3.6, y - 3), (x + 5.6, y - 7.6)], f, 1.6, branch=([(x - 1, y - 1), (x + 3, y + 2.6), (x + 7.4, y + 3.2)],))
    else:
        patch(255, x - 2.6, y + 7.0, 4.8, 2.0, f, 28, 1.2, m, lift=0.2)
        snail(m, x + 3.6, y - 4.6, f(x + 3.6, y - 4.6) + 0.5, 2.5, -1)
        flower(m, x - 3.0, y + 6.6, f(x - 3, y + 6.6) + 1.9, 1.25)


def cap(m, s):
    """A shoulder: a great round loaf with a cushion of moss. The frog's one is flatter."""
    x, y = s * 30.0, 59.6
    h = 8.6 if s < 0 else 9.6
    o = pebble(260 + s, (x, y, 3), (12.4, h, 11.5), m['shell'], dent=0.1, cuts=3, near=0.88, turn=-s * 14, sub=6)
    f = front(o)
    patch(265 + s, x - s * 0.6, y + h * 0.6, 8.6, 2.9, f, 74, 1.4, m, lift=0.3)
    tufts(270 + s, [(x + math.cos(a) * 10.6, y - 0.6 + math.sin(a) * (h * 1.02), 3) for a in [0.35 + 2.45 * i / 20 for i in range(21)]], 1.4, m)
    if s > 0:
        vein(m, [(x - 9.4, y - 3.4), (x - 4, y - 1.6), (x + 1, y - 4.4), (x + 7.6, y - 3.6)], f, 1.4)
        flower(m, x + 2.6, y + 6.4, f(x + 2.6, y + 6.4) + 2.4, 1.7)
        flower(m, x - 2.2, y + 5.0, f(x - 2.2, y + 5) + 2.4, 1.3, 'pink', 0.5)
        flower(m, x + 6.6, y + 4.6, f(x + 6.6, y + 4.6) + 2.4, 1.2)
    else:
        snail(m, x - 5.4, y - 2.8, f(x - 5.4, y - 2.8) + 0.4, 2.3)
        flower(m, x + 6.4, y + 3.4, f(x + 6.4, y + 3.4) + 2.4, 1.4)


def perch(m):
    """What is left under the frog when his loaf has fallen: a dark knob of the shoulder with some moss on it.
    It keeps inside the outline of the loaf, so nothing of it shows while that is on."""
    x, y = -30.4, 59.4
    o = pebble(280, (x, y, 3), (9.8, 6.6, 9.5), m['limb'], dent=0.08, cuts=3, near=0.88, turn=6, sub=6)
    f = front(o)
    patch(281, x + 0.4, y + 4.6, 7.0, 1.9, f, 50, 1.2, m, lift=0.3)
    tufts(282, [(x + math.cos(a) * 7.6, y + 0.4 + math.sin(a) * 6.2, 3) for a in [0.45 + 2.25 * i / 15 for i in range(16)]], 1.2, m)
    flower(m, x + 6.4, y + 2.6, f(x + 6.4, y + 2.6) + 2.0, 1.2)


# ---------------------------------------------------------------- head

def head(m):
    o = pebble(300, (0, 62.5, 10), (21.5, 15.5, 14), m['face'], dent=0.045, sub=6)
    for s in (-1, 1):
        # cheeks, and ears like two small worn stones
        pebble(303 + s, (s * 13.6, 56.6, 17), (6.4, 5.2, 5.4), m['face'], dent=0.05)
        pebble(306 + s, (s * 21.2, 62.4, 6), (3.6, 5.8, 5), m['rock'], dent=0.08, sub=4, turn=s * 8)
        patch(308 + s, s * 21.2, 67.4, 2.6, 1.8, lambda x, y: 10, 16, 1.15, m)
        # sockets and the whites; lids and pupils are other parts
        ball((s * EYE[0], EYE[1], EYE_D - 2.2), EYE[2] * 1.2, m['lid'], (1.04, 1.02, 0.8))
        ball((s * EYE[0], EYE[1], EYE_D), EYE[2], m['white'])
        # crow's feet: he has smiled for a long time
        for k, a in enumerate((-0.35, 0.05, 0.45)):
            pipe([(s * (16.2 + 0.2 * k), 66 + a * 4, FACE(16.4, 66)), (s * 18.6, 66 + a * 8, FACE(18.6, 66) + 0.1)], 0.3, m['lid'])
    pebble(310, (NOSE[0], NOSE[1], 25), (5.8, 4.7, 5.4), m['nose'], dent=0.05)
    for s in (-1, 1):
        pebble(312 + s, (s * 4.6, NOSE[1] - 1.5, 24), (2.7, 2.4, 3), m['nose'], dent=0.03, sub=4)
    # a quartz thread over the brow
    vein(m, [(-19, 71.5), (-14, 74), (-6, 74.4), (0, 72.6), (5, 74.8)], front(o), 0.8)
    snail(m, 17.4, 57, 20, 1.9, -1)


def lump(m, seed, at, size, n, r=1.75):
    """A loaf of moss."""
    n = int(n * 1.2)
    pebble(seed, at, size, m['moss3'], dent=0.12)
    spots = []
    for i in range(n):
        z = 1 - 1.25 * (i + 0.5) / n
        q = math.sqrt(max(0, 1 - z * z))
        a = i * 2.399963
        v = skin(Vector((math.cos(a) * q, math.sin(a) * q, z)), seed, size, 2.5, 0.12, 1.1, ())
        spots.append((at[0] + v.x, at[1] + v.y, at[2] + v.z))
    tufts(seed + 1, spots, r, m)


def cattail(m, x, y, h, lean, d=-4):
    pts = [(x + lean * t * t, y + h * t, d) for t in (0, 0.3, 0.6, 0.85, 1.0)]
    pipe(pts, 0.62, m['reed'])
    a, b = Vector(pts[3]), Vector(pts[4])
    u = (b - a).normalized()
    pipe([tuple(b - u * 0.5 + u * k) for k in (-5.6, -5.0, -2.6, -0.3, 0.2)], 1.75, m['tail'], [0.45, 0.95, 1.0, 0.95, 0.4])
    pipe([tuple(b), tuple(b + u * 2.4)], 0.42, m['straw'], [1, 0.3])


def crown(m, reeds=True, r=1.75):
    """A hat of moss like a loaf that has sagged, with the reeds he forgot to pull out."""
    for x, y, h, lean in ((-12, 86, 13, -4), (13, 87, 17, 4), (19, 85, 12, 6)) if reeds else ():
        cattail(m, x, y, h, lean)
    for x, y, h, lean in ((-16, 86, 12, -6), (-8, 88, 11, -2), (9.6, 88, 13, 1), (17, 86, 15, 8), (22, 83, 11, 9)) if reeds else ():
        leaf([(x + lean * t * t, y + h * t, -5) for t in (0, 0.25, 0.5, 0.75, 1)], 1.25, m['reed' if x > 0 else 'reed2'])
    lump(m, 330, (0, 85.6, 4), (22, 8.6, 14), 330, r)
    lump(m, 332, (-15.6, 81.4, 6), (11.6, 7.4, 11), 190, r)
    lump(m, 334, (15.4, 82.4, 6), (12.4, 7.0, 11), 190, r)
    lump(m, 336, (-3.5, 91.6, 1), (13.5, 6.4, 10), 170, r)
    for x, y, d, r, k in ((-17, 83.6, 17.4, 1.9, 'petal'), (-11.4, 86.6, 18, 1.5, 'pink'), (3.6, 88.4, 18.6, 2.1, 'petal'), (9.6, 84.4, 18.4, 1.5, 'petal'),
                          (18.4, 85.4, 17.2, 1.8, 'pink'), (-4.6, 94.2, 12.4, 1.5, 'petal'), (-22.4, 80.4, 15, 1.3, 'petal')):
        flower(m, x, y, d + 2.6, r * 1.1, k, x)
    # two small mushrooms and a snail that lives there
    for x, y, r in ((-1.6, 97.2, 2.8), (3.6, 96.0, 2.1)):
        pipe([(x, y, 6), (x + 0.3, y + r * 1.2, 6)], r * 0.36, m['belly'])
        turned((x + 0.3, y + r * 1.1, 6), [(r * 1.05, 0), (r * 1.1, r * 0.2), (r * 0.8, r * 0.7), (r * 0.36, r * 0.98), (0.001, r * 1.04)], m['tail'], (0, 1, 0.25))


RIM = (17.5, 80.5)


def rim(m):
    """The sagging corner of the hat: it nods a moment after he does."""
    lump(m, 340, (22.4, 77.6, 6), (8.6, 6.6, 8), 120)
    lump(m, 342, (26.0, 72.4, 6), (5.6, 5.0, 6), 70)
    for i, (x, h) in enumerate(((23, 6), (26, 8.4), (28.6, 5.6))):
        leaf([(x + 0.4 * math.sin(t * 4), 71 - h * t, 9) for t in (0, 0.25, 0.5, 0.75, 1)], 0.95, m['reed2' if i % 2 else 'reed'])
    flower(m, 22.6, 78.6, 15.4, 1.7)
    flower(m, 27, 73.4, 12.6, 1.2, 'pink')


def beard(m):
    """Reeds and rushes, a bronze ring to keep them out of the soup."""
    rnd = random.Random(8)
    for i in range(29):
        t = -1 + 2 * ((i * 11) % 29) / 28
        x0, x1 = t * 13.2, t * 9.6 + rnd.uniform(-0.8, 0.8)
        low = 33.4 + 9.5 * abs(t) ** 1.7 + rnd.uniform(-1.6, 3.2)
        top = 53.0 + 1.6 * t * t
        d = 14 - 4 * abs(t) + (i % 3) * 1.2
        leaf([(x0 + (x1 - x0) * k + 0.8 * math.sin(k * 3 + i), top + (low - top) * k, d + 2 * math.sin(k * 2.6)) for k in (0, 0.2, 0.4, 0.6, 0.8, 1)],
             rnd.uniform(1.3, 1.75), m[('reed', 'straw', 'reed2', 'reed', 'straw')[i % 5]])
    for x, y in ((-8.2, 40.4), (8.8, 41.4)):
        pipe([(x, y + 7, 17), (x * 0.96, y, 18)], 0.55, m['reed'])
        pipe([(x * 0.96, y + k, 18) for k in (0.6, 0, -2.6, -4.6, -5.2)], 1.6, m['tail'], [0.4, 0.95, 1, 0.95, 0.4])
    ring((0, 39.4, 14.4), 4.4, 1.25, m['brass'], (0, 1, 0.35))
    ball((0, 38.2, 19.8), 1.5, m['clear'], (1, 1, 0.7))
    flower(m, -5.2, 46.6, 18.4, 1.3)


STACHE = (0, 58.0)


def stache(m):
    for s in (-1, 1):
        for i, (w, drop, r, k) in enumerate(((15.6, 8.8, 2.1, 'straw'), (13.4, 5.0, 1.75, 'reed'), (11.2, 7.4, 1.6, 'straw'), (15.0, 6.6, 1.0, 'reed2'), (8.4, 5.4, 1.1, 'moss2'))):
            pts = [(s * (0.4 + w * t), 57.4 - i * 0.25 + 1.5 * math.sin(t * 3.0) - drop * t ** 2.1, 26.6 + 0.3 * i - 5 * t * t) for t in (0, 0.18, 0.36, 0.55, 0.75, 0.9, 1)]
            leaf(pts, r, m[k])


def pupils(m):
    for s in (-1, 1):
        at = (s * EYE[0], EYE[1])
        g = R.face(*at, EYE_D)
        big = EYE[2] * R.U
        for half, k, mat in ((0.64, 1.01, T.paint('#5A3210', 0.15, 1.0)), (0.55, 1.02, T.glow('#D98A1E', 0.42)), (0.3, 1.035, m['deep'])):
            T._disc(big * k, half, mat).matrix_world = g
        o = T._disc(big * 1.027, 0.3, T.glow('#F6C45A', 0.5))
        o.matrix_world = g @ Matrix.Rotation(0.26, 4, 'X')
        for x, y, r in ((-1.3, 1.55, 0.95), (1.35, -1.3, 0.42)):
            ball((at[0] + x, at[1] + y, EYE_D + 5.4), r, T.glow('#FFFFFF', 1.5), seg=16)


def lids(m, mood):
    """Only what lies over the ball. His upper lids are heavy: wide awake is half asleep for others."""
    r = EYE[2] * R.U
    # cut = where the upper lid ends, slant, brow height, brow turn
    cut, slant, by, bt = {'open': (0.34, -0.1, 7.9, -8), 'half': (-0.04, -0.12, 6.8, -10), 'angry': (0.3, 0.26, 6.2, 14), 'hurt': (None, 0, 6.6, -22),
                          'dizzy': (0.72, -0.25, 8.6, -14), 'shut': (None, 0, 7.4, -9)}[mood]
    line = T.line_mat()
    for s in (-1, 1):
        if mood == 'angry':  # he takes aim: one eye wide, the other nearly shut
            cut, slant, by, bt = (-0.3, 0.1, 5.4, 4) if s < 0 else (0.42, -0.04, 8.4, -4)
        g = R.face(s * EYE[0], EYE[1], EYE_D)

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
            if mood == 'hurt':  # "sorry": squeezed shut, the crease climbs to the nose
                draw([(-s * 0.72, 0.26), (-s * 0.2, -0.02), (s * 0.35, -0.2), (s * 0.78, -0.24)], 0.16, 1.14, [0.7, 1.1, 1.1, 0.6])
                draw([(-s * 0.6, -0.22), (-s * 0.1, -0.36), (s * 0.4, -0.48)], 0.07, 1.14, [0.5, 1, 0.4])
            else:  # asleep, content: two hanging bows with lashes of moss
                draw([(-0.78, -0.1), (-0.42, -0.36), (0, -0.46), (0.42, -0.36), (0.78, -0.1)], 0.15, 1.14, [0.6, 1.1, 1.2, 1.1, 0.6])
        else:
            lean = -s * slant
            T._dome(r * 1.1, m['lid'], keep_above=cut, slant=lean).matrix_world = g
            no, along = Vector((math.sin(lean), math.cos(lean))), Vector((math.cos(lean), -math.sin(lean)))
            half = math.sqrt(max(0.02, 1 - cut * cut))
            q = [no * cut + along * half * 0.97 * (i / 10 - 1) for i in range(21)]
            T.tube([Vector((v.x * r, v.y * r, math.sqrt(max(0, 1 - v.length_squared)) * r)) * 1.1 for v in q], r * 0.075, line).matrix_world = g
            fold = [no * (cut + 0.3) + along * half * 0.72 * (i / 6 - 1) for i in range(13)]
            if mood != 'dizzy':  # the fold of a heavy lid
                T.tube([Vector((v.x * r, v.y * r, math.sqrt(max(0, 1 - v.length_squared)) * r)) * 1.1 for v in fold], r * 0.03, line).matrix_world = g
            T._dome(r * 1.08, m['lid'], keep_below={'half': -0.6, 'angry': -0.62}.get(mood, -0.74), slant=-lean * 0.4).matrix_world = g
        # the brow: a bushy sheaf of dry reeds, combed outwards, one blade that never obeys
        cx, cy, a = s * (EYE[0] + 0.4), EYE[1] + by, math.radians(s * bt)
        turn = lambda u, v: (cx + u * math.cos(a) - v * math.sin(a), cy + u * math.sin(a) + v * math.cos(a))
        for i, (u0, u1, v0, lift_, w, k) in enumerate(((-6.2, 5.4, -0.9, 0.9, 1.5, 'straw'), (-5.6, 6.6, 0.3, 0.6, 1.5, 'straw'), (-4.6, 7.2, -0.7, -0.6, 1.25, 'reed'),
                                                        (-6.4, 1.6, -0.2, 1.6, 1.3, 'straw'), (-3.4, 7.8, 0.6, 1.6, 0.95, 'straw'), (-5.6, 3.6, 0.8, 1.7, 0.85, 'moss2'))):
            pts = []
            for q in (0, 0.2, 0.4, 0.6, 0.8, 1):
                u = u0 + (u1 - u0) * q
                x, y = turn(s * u, v0 + 1.7 * math.sin(q * 2.6) + lift_ * q * q - 0.5)
                pts.append((x, y, EYE_D + 3.4 + 0.5 * i + 1.5 * math.sin(q * 3)))
            leaf(pts, w, m[k])


def mouth(m, mood):
    x, y = MOUTH
    d = 23
    line = T.line_mat()
    if mood == 'shut':
        pipe([(x + t * 6.6, y - 2.4 + 2.6 * t * t, d) for t in (-1, -0.7, -0.35, 0, 0.35, 0.7, 1)], 0.7, line, [0.5, 0.9, 1.1, 1.2, 1.1, 0.9, 0.5])
        pebble(350, (x, y - 4.4, d - 1.4), (3.8, 1.3, 2), m['face'], sub=4)
        return
    if mood == 'o':
        # cheeks blown up like two eggs, and a small round mouth between them
        for s in (-1, 1):
            pebble(352 + s, (x + s * 11.4, y + 2.4, d - 5), (10.4, 8.6, 9), m['face'], dent=0.03)
            ball((x + s * 13.4, y + 2.6, d + 3.0), 3.2, T.paint('#D9987A', 0.5, 0.3), (1.2, 0.9, 0.3))
        pebble(356, (x, y + 3.4, d - 4), (7, 6.4, 7), m['face'], dent=0.03, sub=4)
        pebble(355, (x, y - 1.6, d - 1.4), (5.6, 4.6, 4.6), m['face'], dent=0.03, sub=4)
        turned((x, y - 1.8, d + 2.0), [(3.9, 0), (3.8, 1.0), (3.1, 1.7), (2.4, 1.6), (2.2, 0.8)], m['nose'])
        slab(T.ngon(24, 2.5), (x, y - 1.8, d + 4.2), 0.4, m['maw'], bevel=0)
        return
    w, up, low = {'talk': (5.6, 1.6, 3.2), 'roar': (8.8, 2.4, 6.4)}[mood]
    out = R.rounded([(-w, up), (w, up), (w * 0.78, -low), (-w * 0.78, -low)], 3.0 if mood == 'roar' else 2.0, 6)
    slab(out, (x, y, d - 1), 1.2, m['maw'], bevel=0)
    slab(R.rounded([(-w * 0.6, -low * 0.35), (w * 0.6, -low * 0.35), (w * 0.52, -low * 0.94), (-w * 0.52, -low * 0.94)], 1.6, 5), (x, y, d - 0.3), 1.6, m['tongue'], bevel=0.8)
    pipe([(x + a, y + b, d - 0.2) for a, b in out], 0.85, m['face'], cyclic=True)
    for t, k in ((-0.42, 1.0), (0.38, 0.8)):  # the two teeth he has left, small pebbles
        pebble(357, (x + t * w, y + up - 1.2 * k, d + 0.5), (1.5 * k, 1.5 * k, 1), m['belly'], sub=3)


# ---------------------------------------------------------------- the lodger

def frog(m, mood):
    x, y = FROG
    pebble(400, (x, y + 4.0, 4), (6.6, 4.4, 5.6), m['frog'], power=2.2, dent=0.03)
    pebble(401, (x, y + 7.4, 6), (6.0, 3.9, 5), m['frog'], power=2.2, dent=0.02)
    pebble(402, (x, y + 2.8, 7), (4.6, 3.2, 3.6), m['belly'], power=2.2, dent=0.02, sub=4)
    line = T.line_mat()
    for s in (-1, 1):
        pebble(403 + s, (x + s * 6.2, y + 2.6, 3), (3.0, 3.0, 4), m['frog'], sub=4, turn=-s * 24)
        for i in range(3):
            ball((x + s * (5.4 + 1.5 * i), y + 0.2, 7.4 - abs(i - 1)), 0.95, m['frog'], (1.1, 0.75, 1.2), seg=16)
        ball((x + s * 3.4, y + 10.6, 7), 2.55, m['frog'], seg=24)
        ball((x + s * 3.4, y + 10.8, 8.4), 1.95, m['white'], seg=24)
        ball((x + s * 3.2, y + 10.7, 10.0), 0.98, line, (0.8, 1.15, 0.6), seg=20)
        ball((x + s * 3.2 - 0.4, y + 11.2, 10.7), 0.3, T.glow('#FFFFFF', 1.5), seg=12)
        if mood == 'hide':  # both hands over his eyes: he cannot look
            pipe([(x + s * 6.0, y + 4.4, 9), (x + s * 7.4, y + 7.6, 10.4), (x + s * 4.4, y + 9.0, 11.6)], 1.25, m['frog'])
            for i in range(4):
                a = math.radians(s * (-46 + 26 * i) + 90)
                pipe([(x + s * 3.8, y + 8.8, 11.8), (x + s * 3.4 + math.cos(a) * 3.3, y + 9.0 + math.sin(a) * 2.9, 11.8)], 0.66, m['frog'], [0.9, 1.15])
        else:
            pipe([(x + s * 4.6, y + 4.6, 8.4), (x + s * 4.9, y + 2.2, 9.6), (x + s * 3.9, y + 0.4, 10)], 1.15, m['frog'])
            for i in (-1, 0, 1):
                ball((x + s * 3.9 + i * 1.15, y + 0.2, 11), 0.72, m['frog'], seg=12)
    pipe([(x + t * 4.4, y + 6.9 + 0.8 * t * t, 11.2 - 2.2 * t * t) for t in (-1, -0.5, 0, 0.5, 1)], 0.34, line, [0.5, 1, 1, 1, 0.5])


THROAT = (FROG[0], FROG[1] + 5.6)


def throat(m, full):
    """His sign: the pouch under the chin. Empty it is a fold, full it is as big as he is."""
    x, y = THROAT
    if not full:
        pebble(420, (x, y - 0.4, 11), (3.0, 0.9, 1.0), m['frog'], power=2.1, dent=0.0, sub=4)
        return
    pouch = B.cut('pouch', '#F6E39A', '#FFFBE0', '#D8C260', rough=0.1, coat=1.0, mottle=0.3, scale=3.0, glow=0.12)
    pebble(421, (x, y - 1.4, 11), (6.6, 5.2, 6), pouch, power=2.0, dent=0.0)
    for s in (-1, 1):
        pebble(422 + s, (x + s * 5.8, y + 2.0, 9), (2.6, 2.2, 2.6), pouch, power=2.0, dent=0.0, sub=4)
    pipe([(x + t * 4.6, y + 1.9 + 0.7 * t * t, 18 - 2.2 * t * t) for t in (-1, -0.5, 0, 0.5, 1)], 0.36, T.line_mat(), [0.5, 1, 1, 1, 0.5])


# ---------------------------------------------------------------- arms, hanging straight down

def between(seed, a, b, r, mat, over=2.5, d=5.0, **kw):
    """A long worn stone from a to b."""
    (x, y), (u, v) = a, b
    h = math.hypot(u - x, v - y) / 2
    return pebble(seed, ((x + u) / 2, (y + v) / 2, d), (r, h + over, r), mat, turn=math.degrees(math.atan2(u - x, y - v)), **kw)


def upper(m, s):
    a, b = (SHOULDER[0] * s, SHOULDER[1]), (ELBOW[0] * s, ELBOW[1])
    pebble(450, (*b, 6), (6.8, 6.8, 6.6), m['dark'], dent=0.05, power=2.1)
    o = between(452 + s, a, b, 8.2, m['limb'], over=6, dent=0.1, cuts=3, near=0.88)
    f = front(o)
    c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    if s > 0:
        vein(m, [(c[0] - 6, c[1] + 6.4), (c[0] - 1, c[1] + 4), (c[0] + 1.4, c[1] - 1), (c[0] + 0.4, c[1] - 6), (c[0] + 3, c[1] - 9)], f, 1.45)
    else:
        patch(455, c[0] - 2.6, c[1] - 1, 3.4, 5.4, f, 34, 1.2, m, lift=0.1)


def lower(m, s):
    a, b = (ELBOW[0] * s, ELBOW[1]), (WRIST[0] * s, WRIST[1])
    pebble(460, (*b, 9), (6.6, 6.4, 6.4), m['dark'], dent=0.05, power=2.1)
    o = between(462 + s, a, b, 8.4, m['rock'], over=5.6, d=8, dent=0.1, cuts=3, near=0.88)
    c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    f = front(o)
    ax = Vector((b[0] - a[0], b[1] - a[1], 0)).normalized()
    q = Vector((*c, 8)) + ax * 4.6
    # a bronze bangle from a time when he still dressed for work
    ring(tuple(q), 7.9, 1.7, m['brass'], tuple(ax))
    for k in (-1, 1):
        ring(tuple(q + ax * 1.7 * k), 7.9, 0.55, m['brass'], tuple(ax))
    n = Vector((-ax.y, ax.x, 0)) * s
    for a_ in (-0.8, 0, 0.8):
        p = q + n * 9.5 * math.sin(a_) + Vector((0, 0, 9.5 * math.cos(a_)))
        ball(tuple(p), 1.15, m['crystal' if a_ == 0 else 'bright'], (1, 1, 0.8), seg=16)
    if s > 0:
        vein(m, [(c[0] - 2.4, c[1] + 11), (c[0] - 0.4, c[1] + 7), (c[0] + 2.4, c[1] + 3.4), (c[0] + 1.2, c[1] - 0.8)], f, 1.4)
    else:
        patch(466, c[0] + 0.6, c[1] + 5.4, 5.0, 3.4, f, 34, 1.2, m, lift=0.1)
        flower(m, c[0] + 1.4, c[1] + 5.4, 18.4, 1.3)


def finger(m, seed, at, a, joints, mat='limb', tip='rock'):
    """Pebbles in a row; a = degrees from straight down."""
    t = math.radians(a)
    u = Vector((math.sin(t), -math.cos(t), 0))
    c = Vector(at)
    for j, (r, h) in enumerate(joints):
        c = c + u * h
        pebble(seed + j, tuple(c), (r, h * 1.12, r), m[tip if j == len(joints) - 1 else mat], dent=0.07, power=2.3, sub=4, turn=a)
        if j == len(joints) - 1:  # a worn nail
            pebble(seed + 7, tuple(c + u * r * 0.42 + Vector((0, 0, r * 0.62))), (r * 0.6, h * 0.62, r * 0.42), m['pale'], dent=0.05, sub=4, turn=a)
        c = c + u * h * 0.72


def hand(m, s):
    """Long and flat, a paddle: the slap of somebody who does not want to hurt you."""
    x, y = WRIST[0] * s, WRIST[1] - 7.4
    pebble(470, (WRIST[0] * s, WRIST[1], 9), (6.5, 6.2, 6.2), m['limb'], dent=0.05, sub=4)
    for i in range(3):
        finger(m, 480 + i * 3, (x + (i - 1) * 6.7, y - 4.0 - (0.7 if i == 1 else 0), 10), (i - 1) * 7, ((3.8, 4.4), (3.6, 4.2)))
    o = pebble(472, (x, y + 0.4, 10), (10.9, 8.2, 6.8), m['rock'], dent=0.07, cuts=2, near=0.9)
    f = front(o)
    if s > 0:
        vein(m, [(x - 5, y + 7), (x - 2, y + 3.4), (x + 2.6, y + 1.2), (x + 1.6, y - 3), (x + 4.8, y - 5.8)], f, 1.05)
    else:
        patch(474, x - 2.4, y + 3.6, 4.8, 2.2, f, 24, 1.15, m, lift=0.1)
    finger(m, 490, (x - s * 7.8, y + 1.4, 12), -s * 48, ((3.7, 3.4), (3.5, 3.4)))


def blow(m):
    """The open palm straight at the player, worn as smooth as a plate, the river's bend cut into it."""
    before = set(bpy.context.scene.objects)
    x, y = 0, 45
    pebble(530, (x, y - 14, -14), (13, 12, 12), m['dark'], dent=0.05)
    ring((x, y - 17, -8), 14.4, 3.0, m['brass'], (0, 0.5, 1))
    for i, (a, dx, h) in enumerate(((15, -15.6, -0.6), (5, -5.4, 2.0), (-5, 5.6, 1.8), (-16, 16.0, -1.2))):
        t = math.radians(-a)
        u = Vector((math.sin(t), math.cos(t), 0))
        c = Vector((x + dx, y + 6.4 + h, 2))
        for j, (r, l) in enumerate(((6.1, 6.0), (5.8, 5.6))):
            c = c + u * l * (0.7 if j == 0 else 1)
            pebble(540 + i * 4 + j, tuple(c), (r, l * 1.24, r * 0.95), m['limb'], dent=0.06, turn=a, sub=5)
            pebble(560 + i * 4 + j, tuple(c + Vector((0, 0, r * 0.62))), (r * 0.7, l * 0.86, r * 0.5), m['shell' if j == 0 else 'face'], dent=0.05, turn=a, sub=4)
            c = c + u * l * 0.74
    pebble(532, (x, y - 4.4, 0), (22, 16.2, 9.5), m['rock'], power=2.7, dent=0.06, cuts=2, near=0.92, sub=6)
    # the ball of the thumb and the pad under the fingers, lighter where the water ran
    o = pebble(534, (x + 0.6, y - 5.4, 5), (15.4, 11.0, 6.6), m['face'], power=2.4, dent=0.04)
    f = front(o)
    vein(m, [(x + 0.6 + math.cos(a) * (11.0 - 0.78 * a), y - 5.4 + math.sin(a) * (8.0 - 0.56 * a)) for a in [i * 0.4 for i in range(32)]], f, 1.35)
    for j, (px, py, r, l, a) in enumerate(((-20.4, y - 5.6, 5.6, 6.4, 48), (-25.4, y - 0.6, 4.9, 5.0, 38))):
        pebble(580 + j, (x + px, py, 5), (r, l, r), m['limb'], dent=0.06, turn=a)
        pebble(584 + j, (x + px, py, 5 + r * 0.6), (r * 0.7, l * 0.72, r * 0.5), m['face' if j else 'shell'], dent=0.05, turn=a, sub=4)
    patch(590, x + 17.4, y - 14.4, 5.4, 3.4, lambda u, v: 5, 36, 1.7, m)
    flower(m, x + 17, y - 13.4, 8.4, 2.0)
    c = Matrix.Translation(P(0, 45, 0))
    small = c @ Matrix.Scale(0.85, 4) @ c.inverted()  # the sheet has no room for more; the fight scales it anyway
    for o in set(bpy.context.scene.objects) - before:
        o.matrix_world = small @ o.matrix_world


# ---------------------------------------------------------------- loose bits, props, the break

def drip(m):
    drop(m, -24.6, 74.0, 1.0)


def drop(m, x, y, k):
    pts = [(x, y + 2.4 * k, 12), (x, y + 1.3 * k, 12), (x, y, 12), (x, y - 1.1 * k, 12), (x, y - 1.8 * k, 12)]
    pipe(pts, 1.45 * k, m['clear'], [0.08, 0.45, 0.95, 0.95, 0.3])
    ball((x - 0.45 * k, y, 13.2), 0.34 * k, T.glow('#FFFFFF', 1.4), (0.7, 1.2, 0.6), seg=12)


def skipper(m, turn):
    """A flat stone from the river bed, turning as it skips: 160 px."""
    o = pebble(600, (0, 45, 0), (7.3, 6.2, 2.7), m['shell'], power=2.2, dent=0.12, cuts=2)
    base = o.matrix_world.copy()
    f = R.bulge(0, 45, 0, 7.3, 6.2, 2.7, 2.2)
    before = set(bpy.context.scene.objects)
    vein(m, [(-6.6, 46.8), (-2.6, 46.2), (0.2, 43.6), (3.4, 44.2), (6.2, 42.4)], f, 0.95)
    extra = [q for q in bpy.context.scene.objects if q not in before]
    c = Matrix.Translation(P(0, 45, 0))
    spin = c @ (T.FACE.to_4x4() @ Matrix.Rotation(math.radians(-38), 4, 'X') @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ T.FACE.to_4x4().inverted()) @ c.inverted()
    for q in [o] + extra:
        q.matrix_world = spin @ q.matrix_world
    return base


def heart(m):
    """The crystal of the river, for the moment the slab slides open."""
    for i, (x, h, r, lean) in enumerate(((-7, 13, 3.3, -0.5), (7.2, 12.4, 3.2, 0.5), (-3.6, 18, 4.0, -0.2), (3.8, 17, 3.9, 0.2), (0, 23.4, 5.4, 0.0))):
        spike((x, 35, i * 1.2), (lean, 1, 0.12), r, h, T.gem(('#1B86B6', '#1B86B6', '#38BDE6', '#38BDE6', '#A9EBFA')[i], 0.26), spin=0.3 + i * 0.2)
    for i in range(7):
        pebble(620 + i, (-9 + 3 * i, 34.4, 4 + i % 2), (2.5, 2.0, 2.2), m[('pale', 'rock', 'nose')[i % 3]], sub=3)
    halo(0, 47, 12, '#A6F0FF', 0.3)


# ---------------------------------------------------------------- everything, by name

CRACKS = {'plate%d' % i: 'crack%d' % i for i in range(1, 7)}
SLOTS = {'eyes': 'eyesOpen', 'mouth': 'mouthShut', 'vent': 'ventOff', 'frog': 'frogCalm', 'handL': 'openL', 'handR': 'openR'}


def build():
    R.begin(bounce='#4E5236', key=1.0, rim=0.62)
    R.begin.lamps[2][0].data.color = (1.0, 0.74, 0.36)  # the evening sun behind him, not the cold rim of the others
    m = stuff()
    with part('legs', (0, 0), None, 18):
        legs(m)
    with part('body', (0, 12), None, 20):
        body(m)
    with part('door', DOOR, 'body', 24):
        door(m)
    for n, make, s, at in ((1, chest, -1, (19.5, 44.5)), (2, chest, 1, (19.5, 44.5)), (5, flank, -1, (23, 22.6)), (6, flank, 1, (23, 22.6))):
        with part('plate%d' % n, (s * at[0], at[1]), 'body', 26 if n > 2 else 27):
            make(m, s)
    for n, s in ((3, -1), (4, 1)):
        with part('plate%d' % n, (s * SHOULDER[0], SHOULDER[1]), 'body', 44, soft=False):
            cap(m, s)
    with part('perch', (-SHOULDER[0], SHOULDER[1]), 'body', 42):
        perch(m)
    with part('head', HEAD, 'body', 50):
        head(m)
    with part('crown', (0, 78), 'head', 51):
        crown(m)
    with part('loose1', (0, 53), 'head', 49):
        beard(m)
    with part('loose2', RIM, 'crown', 51):
        rim(m)
    with part('loose3', (-24.6, 76.4), 'crown', 58, line=2):
        drip(m)
    with part('stache', STACHE, 'head', 56, line=3):
        stache(m)
    with part('pupils', (0, EYE[1]), 'head', 52, line=0):
        pupils(m)
    for mood in ('open', 'half', 'angry', 'hurt', 'dizzy', 'shut'):
        with part('eyes' + mood.capitalize(), (0, EYE[1]), 'head', 53, cell='eyes', line=2):
            lids(m, mood)
    for mood in ('shut', 'talk', 'roar', 'o'):
        with part('mouth' + mood.capitalize(), MOUTH, 'head', 54, cell='mouth', line=2):
            mouth(m, mood)
    for mood in ('calm', 'hide'):  # before the raised forearm: he is the sign, nothing may cover him
        with part('frog' + mood.capitalize(), FROG, 'body', 63, cell='frog', line=3):
            frog(m, mood)
    for name, full in (('ventOff', False), ('ventOn', True)):
        with part(name, THROAT, 'frog', 64, cell='vent', line=2 if full else 0):
            throat(m, full)
    for side, s in (('L', -1), ('R', 1)):
        with part('armUp' + side, (s * SHOULDER[0], SHOULDER[1]), 'body', 40, soft=True):
            upper(m, s)
        with part('armLow' + side, (s * ELBOW[0], ELBOW[1]), 'armUp' + side, 62, soft=True):
            lower(m, s)
        with part('open' + side, (s * WRIST[0], WRIST[1]), 'armLow' + side, 60, cell='hand' + side, soft=True):
            hand(m, s)
    with part('blow', (0, 45), None, 90, soft=True):
        blow(m)
    core = dict(m, brass=m['bright'], bright=rig.gold('rivet', '#FFE3A0', 0.18))
    for state in ('Whole', 'Cracked', 'Open'):
        with part('core' + state, (0, 45), None, 95, cell='core', line=3):
            M.core(core, state.lower())
    for i in range(4):
        with part('stone%d' % (i + 1), (0, 45), None, 92, cell='prop', soft=True, line=3):
            skipper(m, 45 * i)
    with part('heart', (0, 45), None, 92, cell='prop'):
        heart(m)
    with part('drop', (0, 45), None, 92, cell='prop', line=2):
        drop(m, 0, 45, 0.9)


# ---------------------------------------------------------------- the arena: a bend of the river at dusk

def grow(m, x, y, d, r, seed, mats, n=9):
    """A tree top far away: lumps, dark against the last light."""
    rnd = random.Random(seed)
    for i in range(n):
        a, q = i * 2.4, r * math.sqrt(i / n)
        at, size = (x + math.cos(a) * q, y + math.sin(a) * q * 0.8, d + rnd.uniform(-2, 2)), (r * 0.5, r * 0.42, r * 0.4)
        pebble(seed * 50 + i, at, size, m[mats[i % len(mats)]], sub=3)
        spots = []
        for j in range(60):
            z = 1 - 1.3 * (j + 0.5) / 60
            c, t = j * 2.399963, math.sqrt(max(0, 1 - z * z))
            spots.append((at[0] + math.cos(c) * t * size[0], at[1] + math.sin(c) * t * size[1], at[2] + z * size[2]))
        tufts(seed * 50 + i, spots, r * 0.13, m, mats)


def mill(m, x, y, d):
    slab([(-10, 0), (10, 0), (9, 22), (-9, 22)], (x, y, d), 6, m['wall'], bevel=0.6)
    slab([(-13, 21), (13, 21), (3, 37), (-3, 37)], (x, y, d + 1), 9, m['roof'], bevel=0.8)
    for i in range(4):
        pipe([(x - 11.6 + i * 2.6, y + 23.6 + i * 3.4, d + 9.6), (x + 11.6 - i * 2.6, y + 23.6 + i * 3.4, d + 9.6)], 0.5, m['beam'])
    for i in range(3):
        slab([(-0.7, 0), (0.7, 0), (0.7, 22), (-0.7, 22)], (x - 8 + i * 8, y, d + 5.4), 1.4, m['beam'], bevel=0.2)
    for dx, dy in ((-3.8, 13), (4.2, 13)):
        slab(R.rounded([(-2.2, -2.8), (2.2, -2.8), (2.2, 2.8), (-2.2, 2.8)], 0.8), (x + dx, y + dy, d + 5.6), 1.2, m['beam'], bevel=0.3)
        slab(R.rounded([(-1.5, -2.1), (1.5, -2.1), (1.5, 2.1), (-1.5, 2.1)], 0.6), (x + dx, y + dy, d + 6.6), 0.5, m['lamp'], bevel=0.1)
        halo(x + dx, y + dy, 9, '#FFB25A', 0.35)
    cx, cy, r = x - 12, y + 3, 10.5
    ring((cx, cy, d + 11), r, 0.9, m['beam'])
    ring((cx, cy, d + 11), r * 0.72, 0.5, m['beam'])
    for i in range(12):
        a = math.tau * i / 12
        pipe([(cx, cy, d + 11), (cx + math.cos(a) * r, cy + math.sin(a) * r, d + 11)], 0.45, m['beam'])
        slab([(-1.5, -0.5), (1.5, -0.5), (1.5, 0.5), (-1.5, 0.5)], (cx + math.cos(a) * (r + 0.6), cy + math.sin(a) * (r + 0.6), d + 9), 4, m['beam'], bevel=0.1, turn=math.degrees(a))
    ball((cx, cy, d + 12), 1.8, m['beam'])


def reeds(m, x, y, d, h, seed, n=7, tails=2):
    rnd = random.Random(seed)
    for i in range(n):
        lean = rnd.uniform(-0.28, 0.28)
        k = h * rnd.uniform(0.6, 1.0)
        leaf([(x + rnd.uniform(-3, 3) + lean * k * t * t, y + k * t, d + rnd.uniform(-1, 1)) for t in (0, 0.25, 0.5, 0.75, 1)], h * 0.036, m['reed2' if i % 2 else 'reed'])
    for i in range(tails):
        cattail(m, x + rnd.uniform(-3.4, 3.4), y, h * rnd.uniform(0.86, 1.1), rnd.uniform(-3, 3), d + 1.4)


def pad(m, x, d, r, seed, bloom=False, y=None):
    """A lily pad on the water; d is how near, the tilt of the camera does the rest."""
    c = P(x, y, d)
    out = [(math.cos(a) * r, math.sin(a) * r) for a in [0.35 + (math.tau - 0.7) * i / 26 for i in range(27)]] + [(r * 0.12, 0)]
    o = T.plate([(a * R.U, b * R.U) for a, b in out], 0.5, 0.5, 0, 0.5 * R.U, m['pad'], bevel=0.2 * R.U)
    o.matrix_world = Matrix.Translation(c) @ Matrix.Rotation(seed * 1.7, 4, 'Z')
    if bloom:
        for i in range(9):
            a = math.tau * i / 9
            for q, w, k in ((1.6, 1.0, 'petal'), (0.8, 0.9, 'pink')):
                ball((x + math.cos(a) * q * 1.1, y + 1.4 + math.sin(a) * q * 0.45 + (0.9 if k == 'pink' else 0), d + 1 - math.sin(a) * q), w, m[k], (0.75, 1.1, 0.6), seg=12)
        ball((x, y + 2.4, d + 2), 0.7, m['eye'], seg=12)


def glow_layer():
    """Phase 2: the river has risen to his feet, and the last light lies on it. Light only, small, because it is soft."""
    w, h = 384, 672
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = (xx / w - 0.5) * 100, (1 - yy / h) * 175
    level = np.clip((47 - y) / 5, 0, 1) * np.clip(y / 14, 0, 1)
    near = 1 + (47 - np.clip(y, 0, 47)) / 16
    a = np.zeros_like(x)
    rnd = random.Random(4)
    for i in range(46):  # glints: flat lenses, longer the nearer they lie
        cy = rnd.uniform(5, 45)
        n = 1 + (47 - cy) / 18
        cx, rx = rnd.uniform(-52, 52), rnd.uniform(4, 10) * n
        a += np.exp(-((x - cx) / rx) ** 2 - ((y - cy - 0.5 * np.sin(x * 0.35 + i)) / (0.34 * n)) ** 2) * rnd.uniform(0.3, 0.75)
    ringed = np.sqrt((x / 47) ** 2 + ((y - 30) / 9.5) ** 2)
    foam = np.exp(-((ringed - 1 - 0.02 * np.sin(np.arctan2(y - 30, x) * 17)) / 0.05) ** 2) * 0.55
    a = np.clip(1 - (1 - 0.2 * level) * (1 - np.clip(a, 0, 0.8) * level) * (1 - foam * (near > 1.2)), 0, 0.8) * 0.8
    k = a[..., None]
    rgb = np.array([40, 128, 150]) * (1 - k) + np.array([150, 226, 236]) * k
    path = os.path.join(R.SHEETS, 'pebble_glow.webp')
    Image.fromarray(np.dstack([rgb, a * 255]).round().astype(np.uint8), 'RGBA').save(path, 'WEBP', quality=78, method=6)
    print(path, os.path.getsize(path))


def river(m, y, radius, d=0):
    up = Vector((0, 0, 1))
    T.lathe(P(0, y, d), up, [(radius * R.U, 0), (radius * R.U, 0.2 * R.U)], m['river'], 96)


def arena(name, k):
    if name == 'glow':
        return glow_layer()
    R.begin(bounce='#22302C', key=0.42, rim=0.5)
    R.begin.lamps[2][0].data.color = (1.0, 0.66, 0.34)
    m = stuff()
    cool = dict(rough=0.65, coat=0.05, mottle=0.5, scale=0.9, worn=0.3)
    m['far'] = B.cut('far', '#26393A', '#3C5250', '#1A2828', **cool)
    m['hill'] = B.cut('hill', '#203131', '#374B45', '#162322', **cool)
    m['tree'] = B.cut('tree', '#22372B', '#4B5F3C', '#14231C', **cool)
    m['tree2'] = B.cut('tree2', '#2B4430', '#6A7444', '#1A2D20', **cool)
    m['wall'] = B.cut('wall', '#4A4C44', '#7E7660', '#2C2F2B', **cool)
    m['roof'] = B.cut('roof', '#4A3025', '#8A5C3C', '#2A1A14', **cool)
    m['beam'] = B.cut('beam', '#33231B', '#6E4C32', '#1D130F', **cool)
    m['cloud'] = B.cut('cloud', '#54524E', '#A9774F', '#33403F', rough=0.9, coat=0.0, glow=0.05)
    m['lamp'] = T.glow('#F0A050', 0.55)
    m['near'] = B.cut('near', '#4B5649', '#8C8F72', '#2A322A', rough=0.4, coat=0.4, mottle=0.5, scale=0.9, worn=0.4)
    m['pave'] = aged(B.cut('pave', '#59645A', '#A5A88A', '#343D36', rough=0.34, coat=0.4, mottle=0.5, scale=0.9, worn=0.4), '#7F8874', 0.5, '#3F493F')
    m['pad'] = B.cut('pad', '#3C6B3A', '#86A754', '#264A2A', rough=0.35, coat=0.5, mottle=0.4, scale=2.0)
    m['river'] = rig.material('river', '#0D2C36', rough=0.3, coat=0.0, emit='#123C48', emit_strength=0.3)
    m['river'].node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.22
    n, l, p = B.nodes_of(m['river'])  # long low ripples
    t = n.new('ShaderNodeTexNoise')
    t.inputs['Scale'].default_value = 1.0
    sc = n.new('ShaderNodeVectorMath')
    sc.operation, sc.inputs[1].default_value = 'MULTIPLY', (0.9, 5.0, 1)
    l.new(n.new('ShaderNodeNewGeometry').outputs['Position'], sc.inputs[0])
    l.new(sc.outputs[0], t.inputs['Vector'])
    b = n.new('ShaderNodeBump')
    b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = 0.55, 0.06
    l.new(t.outputs['Fac'], b.inputs['Height'])
    l.new(b.outputs['Normal'], p.inputs['Normal'])
    rnd = random.Random({'back': 5, 'mid': 6, 'front': 9}[name])
    if name == 'back':
        # hills, a line of far trees, the mill on its rise; the middle is an even evening sky
        pebble(800, (-26, 50, -50), (60, 30, 10), m['far'], power=2.0, dent=0.1)
        pebble(801, (34, 58, -46), (44, 34, 10), m['hill'], power=2.0, dent=0.1)
        for i in range(17):
            x = -52 + 6.4 * i
            grow(m, x, 70 + 11 * (abs(x) / 52) ** 2 + rnd.uniform(-3, 3), -40, rnd.uniform(6, 8.5), 810 + i, ('tree', 'far'), 6)
        for x, y, r, seed in ((-46, 112, 13, 840), (-35, 100, 10, 841), (-51, 94, 12, 842), (-40, 126, 9, 843), (-30, 88, 8, 844), (50, 84, 9, 845), (19, 82, 7, 846)):
            pipe([(x, 60, -30), (x + 1, y, -30)], 1.6, m['beam'])
            grow(m, x, y, -26, r, seed, ('tree', 'tree2', 'tree'), 11)
        mill(m, 35, 95, -34)
        pebble(803, (44, 78, -44), (30, 22, 8), m['hill'], power=2.0, dent=0.1)
        for i in range(3):  # ducks do not fly at night, swallows do
            x, y = -22 + i * 5.4 + rnd.uniform(-1, 1), 149 + (i % 3) * 3.4
            pipe([(x - 1.9, y + 0.8, 0), (x - 0.8, y + 0.9, 0), (x, y, 0), (x + 0.8, y + 0.9, 0), (x + 1.9, y + 0.8, 0)], 0.26, m['beam'], [0.3, 0.9, 1, 0.9, 0.3])
        # a thin moon and two long clouds that still have the sun
        turns = [math.pi * (i / 20 - 0.5) for i in range(21)]
        moon = [(math.cos(a) * 4.6, math.sin(a) * 4.6) for a in turns] + [(math.cos(a) * 2.3, math.sin(a) * 4.6) for a in turns[-2:0:-1]]
        slab(moon, (17, 152, -48), 0.4, rig.material('moon', '#0A0F12', rough=1.0, emit='#E6E2C4', emit_strength=0.55), bevel=0.05, turn=24)
        halo(17, 152, 19, '#A8C4B8', 0.3)
        for x, y, w, seed in ((-20, 141, 30, 850), (26, 134, 26, 851), (4, 165, 34, 852)):
            for j in range(5):
                pebble(seed + j * 7, (x + (j - 2) * w * 0.3, y + rnd.uniform(-0.8, 0.8), -44), (w * 0.3, 1.3 - 0.22 * abs(j - 2), 1), m['cloud'], power=2.0, sub=3)
        halo(0, 78, 62, '#E8894A', 0.3)
        halo(-30, 104, 40, '#E8894A', 0.14)
        R.layer('pebble', 'back', k, soft=1.1, budget=50_000, room=('#16202E', '#1F3038', '#3A4A42', '#4A4A38', '#1C2F30', '#142326'))
    elif name == 'mid':
        # still water, the great flat stone he lives on, rocks with moss and rushes at the sides
        R.begin.lamps[2][0].data.energy *= 0.4
        river(m, 22, 135)
        up = Vector((0, 0, 1))
        for x, y, d, rx, seed, h in ((0, R.FLOOR - 2.8, 0, 46, 860, 4.2), (-40, 21, 26, 13, 861, 2.6), (43, 20, 28, 11, 862, 2.6), (30, 42.5, -70, 9, 863, 2), (-26, 43.6, -80, 8, 864, 2)):
            o = pebble(seed, (0, 0, 0), (rx, h, rx * 0.62), m['pave'], power=2.6, dent=0.07, sub=6)
            o.matrix_world = Matrix.Translation(P(x, y, d)) @ Matrix.Rotation(math.radians(90), 4, 'X')
        ground = front(*[o for o in bpy.context.scene.objects if o.type == 'MESH' and len(o.data.vertices) > 30000])
        for s in (-1, 1):
            for i, (x, y, r, d) in enumerate(((47, 41, 9, -40), (52, 35, 10, -10), (38.5, 41, 5, -46))):
                pebble(870 + i + 9 * s, (s * x, y, d), (r, r * 0.72, r * 0.8), m['near'], dent=0.16, cuts=3)
                patch(880 + i, s * x, y + r * 0.5, r * 0.62, r * 0.2, lambda a, b, r=r, d=d: d + r * 0.6, 40, 1.4, m)
            reeds(m, s * 44, 44, -56, 24, 890 + s, 9, 3)
            reeds(m, s * 50, 40, -20, 30, 893 + s, 8, 2)
            for i in range(9):  # moss in the seams of his stone
                x = s * rnd.uniform(24, 42)
                tufts(900 + i, [(x + rnd.uniform(-2, 2), 28.6 + rnd.uniform(-0.8, 0.8), 34) for _ in range(5)], 1.1, m)
        R.layer('pebble', 'mid', k, budget=48_000, stand_on=True)
    else:
        # stepping stones, lilies and rushes in the two lower corners; the thumb works in the middle
        for s in (-1, 1):
            for i, (x, y, r, d) in enumerate(((46, 5, 13, 20), (33, 1.5, 8, 30), (52, 17, 9, 10))):
                pebble(920 + i + 7 * s, (s * x, y, d), (r, r * 0.5, r * 0.8), m['near'], dent=0.1, cuts=2)
                patch(930 + i, s * (x + 2), y + r * 0.36, r * 0.5, r * 0.1, lambda a, b, r=r, d=d: d + r * 0.5, 30, 1.5, m)
            reeds(m, s * 49, 12, 6, 34, 940 + s, 9, 3)
            reeds(m, s * 42, 6, 2, 20, 943 + s, 7, 1)
            for i in range(12):  # willow leaves that hang into the picture
                x = s * (54 - i * 2.2)
                low = 175 - (34 - i * 2.4) * rnd.uniform(0.7, 1.0)
                pts = [(x + s * 1.2 * math.sin(q * 3 + i), 178 + (low - 178) * q, 5) for q in (0, 0.25, 0.5, 0.75, 1)]
                pipe(pts, 0.35, m['reed2'], [1, 1, 0.8, 0.6, 0.3])
                for j in range(int((178 - low) / 2.6)):
                    q = j / ((178 - low) / 2.6)
                    y = 178 + (low - 178) * q
                    px, side = x + s * 1.2 * math.sin(q * 3 + i), (j % 2) * 2 - 1
                    leaf([(px, y, 5.4), (px + side * 1.0, y - 1.6, 5.8), (px + side * 1.5, y - 3.6, 5.6)], 0.75, m['tree2' if j % 3 else 'reed2'])
        for x, y, r, seed, bloom in ((-20, 4.6, 6, 1, True), (-29, 9.6, 4.6, 2, False), (19, 3.4, 5.4, 3, False), (27.4, 8.6, 5.2, 4, True)):
            pad(m, x, 34, r, seed, bloom, y)
        R.layer('pebble', 'front', k, budget=44_000)


def trophy():
    """The bust for the shelf: his stone face under a hat of old bronze, on the plinth all trophies share."""
    T.begin()
    T.dim(rim=0.6)
    m = stuff()
    for k, a, b, c in (('moss', '#6FB08E', '#D8B070', '#4B806A'), ('moss2', '#96CBA8', '#F2DCA0', '#5E967C'), ('moss3', '#4C7A66', '#B98A4A', '#305548'),
                       ('straw', '#D8A85A', '#FFEBC0', '#8A6A3A'), ('reed', '#A8763A', '#EBC888', '#4F7A68'), ('reed2', '#7A5630', '#C89A5C', '#3C6054'),
                       ('tail', '#5E7F6E', '#A8CDB8', '#34544A'), ('frog', '#E0A83C', '#FFEBB0', '#9A6A24')):
        m[k] = B.cut('cast ' + k, a, b, c, rough=0.36, coat=0.3, metal=0.25 if 'moss' in k else 0.7, mottle=0.5, scale=3.0, worn=0.4)
    m['petal'] = m['pink'] = rig.gold('petal cast', '#FFE3A0', 0.2)
    before = set(bpy.context.scene.objects)
    head(m)
    crown(m, reeds=False, r=2.6)
    stache(m)
    pupils(m)
    lids(m, 'half')
    mouth(m, 'shut')
    now = set(bpy.context.scene.objects)
    frog(m, 'calm')  # he sits on the hat, where everybody can see him
    c = P(*FROG, 0)
    for o in set(bpy.context.scene.objects) - now:
        o.matrix_world = Matrix.Translation(P(7, 92, 12)) @ Matrix.Scale(1.25, 4) @ Matrix.Translation(-c) @ o.matrix_world
    T._fit([o for o in bpy.context.scene.objects if o not in before], (0.08, 0.04, 0.92, 0.79))
    T._glows.clear()
    T.plinth(0.76, 0.93)
    img = T._finish(T._shoot(384, 32), 'trophy')
    img = img.crop(img.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
    q = min(170 / img.width, 166 / img.height)  # the margins of the style guide: 5.5 % round it, 8 % below
    img = img.resize((round(img.width * q), round(img.height * q)), Image.LANCZOS)
    page = Image.new('RGBA', (192, 192), (0, 0, 0, 0))
    page.paste(img, ((192 - img.width) // 2, 176 - img.height))
    path = os.path.join(R.SHEETS, 'trophy-1.webp')
    page.save(path, 'WEBP', quality=88, method=6)
    print(path, os.path.getsize(path))


_crack = R.crack


def crack(img, seed, u=1.0, **kw):
    """The cracks of the Furnace with water standing in them. Drawn twice on white, black and white inside: what
    differs is the core, what is dark both times is the split."""
    a = np.asarray(img).astype(np.float32)
    white = Image.new('RGBA', img.size, 'white')
    white.putalpha(img.getchannel('A'))
    lo, hi = (np.asarray(_crack(white, seed, u, hot=h, **kw)).astype(np.float32)[..., 0] for h in ('#000000', '#FFFFFF'))
    core = np.clip((hi - lo) / 255, 0, 1)[..., None]
    dark = np.clip((225 - lo) / 195, 0, 1)[..., None]
    lip = np.roll(dark, (round(3 * u), round(2 * u)), (0, 1)) * (1 - dark)
    rgb = a[..., :3]
    rgb = rgb + (np.array([236, 226, 196]) - rgb) * lip * 0.5
    rgb = rgb + (np.array([24, 30, 26]) - rgb) * np.maximum(dark, core)
    rgb = rgb + (np.array([126, 222, 248]) - rgb) * core
    return Image.fromarray(np.concatenate([rgb, a[..., 3:]], axis=2).round().astype(np.uint8), 'RGBA')


R.crack = crack

if __name__ == '__main__':
    if sys.argv[1:2] == ['arena']:
        arena(sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 1.0)
        sys.exit()
    if sys.argv[1:2] == ['trophy']:
        trophy()
        sys.exit()
    R.main('pebble', build, SLOTS, CRACKS)
