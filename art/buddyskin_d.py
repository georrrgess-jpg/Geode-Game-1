"""Buddy skins, fourth box: the phoenix pup, the fox of a thousand gems, the floating isle, the crystal king, the snow globe.

Each stands on the rig of the buddy who wears it (same foot line, size, tip): see art/buddies_run.py for the commands.
Boxes and joints go to src/buddy/skins/_boxesD.ts.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from PIL import Image, ImageFilter  # noqa: E402

import buddies2 as B  # noqa: E402
import buddies4b as Q  # noqa: E402
import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import skins_lib as K  # noqa: E402
from buddies2 import Face, brass, enamel, hewn, hide, limb, soft, start, star_points, steel  # noqa: E402,F401
from buddies4b import fur  # noqa: E402
from hammers_lib import (U, ball, box, crystal, cyl, extrude, gear, glow, lathe, rivet, set_gem,  # noqa: E402,F401
                         smooth_lathe, torus, tube, worked)


# ---------------------------------------------------------------- feathers
def feather(path, w, tones, mat, quill=None, normal=(0, -1, 0), camber=0.3, seed=1, n=46, m=13, point=0.55, edge='#FFF2B8', eye=None, notch=0.10):
    """One feather along a path: a cambered vane with barbs, a shaft, a paler rim. tones run from quill to tip.
    eye = (tones from the middle out) paints a peacock's eye near the tip."""
    rnd = random.Random(seed)
    pts = K.spline(path, n)
    fr = K.frames(pts, normal)
    cols = K.ramp(tones, n)
    rim, dark = rig.linear(edge), rig.linear('#4A0A10')
    length = sum((b - a).length for a, b in zip(pts, pts[1:]))
    cuts = [(rnd.uniform(0.3, 0.9), rnd.choice((-1, 1)), rnd.uniform(0.1, 0.22)) for _ in range(3)]
    half = []
    for i in range(n):
        u = i / (n - 1)
        half.append(w * (math.sin(math.pi * u ** point) ** 0.72 if 0 < u < 1 else 0) + 0.06)

    def fn(u, v):
        i = min(n - 1, round(u * (n - 1)))
        x = v * 2 - 1
        t, s, up = fr[i]
        barb = u * length / 1.5 - abs(x) * w * 0.62
        k = 1 - (notch * (barb % 1) if abs(x) > 0.9 else 0)
        for cu, cs, cd in cuts:
            if x * cs > 0.4:
                k -= cd * max(0, 1 - abs(u - cu) * 22) * abs(x)
        p = pts[i] + s * (x * half[i] * k) + up * (-camber * x * x * half[i] + 0.16 * math.sin(barb * math.tau) * min(1, abs(x) * 3) * min(1, half[i] / 2))
        c = cols[i]
        if eye:
            d = math.hypot((u - 0.72) * length / (w * 1.15), x * half[i] / (w * 0.92))
            if d < 1:
                q = d * len(eye) - 0.5
                j = max(0, min(len(eye) - 1, int(q)))
                k2 = max(0.0, min(1.0, (q - j - 0.36) / 0.28))
                c = Q.mix3(rig.linear(eye[j]), rig.linear(eye[j + 1]) if j < len(eye) - 1 else c, k2)
        c = Q.mix3(c, dark, 0.30 * max(0, math.sin(barb * math.tau)) * (1 - abs(x) * 0.4) * (0.4 if eye else 1))
        c = Q.mix3(c, rim, max(0, abs(x) - 0.72) / 0.28 * 0.72 * min(1, u * 3))
        return p, c
    o = K.surface(n, m, fn, mat, wrap=False)
    if quill:
        r = max(0.35, w * 0.075)
        tube([tuple(p + f[2] * 0.12) for p, f in list(zip(pts, fr))[::5]], r, quill, radii=[1.5 - 1.2 * i / 9 for i in range(len(pts[::5]))])
    return o


def fan(base, spread, mat, quill, tones, n, w, reach, seed=1, y=0.0, bend=0.25, **kw):
    """Feathers out of one point: spread = (first angle, last angle) in degrees from straight up, to the right."""
    for i in range(n):
        k = i / max(1, n - 1)
        a = math.radians(spread[0] + (spread[1] - spread[0]) * k)
        r = reach(k)
        b = a + bend * (1 if spread[1] > spread[0] else -1) * -1
        p0 = base
        p1 = (base[0] + r * 0.5 * math.sin(b), base[1] - 1.5 + y * i * 0.5, base[2] + r * 0.5 * math.cos(b))
        p2 = (base[0] + r * math.sin(a), base[1] + y * i, base[2] + r * math.cos(a))
        feather([p0, p1, p2], w(k), tones, mat, quill, seed=seed + i, **kw)


def plumage(at, scale, mat, tones, rows, size, down=(0, 0, -1), seed=1, arc=(-100, 100), lift=0.6, edge='#FFE79A', overlap=1.7):
    """Rows of small feathers over an egg shape, each row lying on the one below. rows = heights 0..1 from the top."""
    rnd = random.Random(seed)
    cx, cy, cz = at
    rx, ry, rz = scale
    for j, h in enumerate(rows):
        th = math.pi * h
        ring = math.sin(th)
        n = max(3, int((arc[1] - arc[0]) / 360 * math.tau * ring * (rx + ry) / 2 / size * 0.86))
        for i in range(n):
            q = math.radians(arc[0] + (arc[1] - arc[0]) * (i + (0.5 if j % 2 else 0.15)) / n + rnd.uniform(-3, 3))
            l = size * overlap * rnd.uniform(0.9, 1.12)

            def on(a, t, up):
                return (cx + (rx + up) * math.sin(t) * math.sin(a), cy - (ry + up) * math.sin(t) * math.cos(a), cz + (rz + up) * math.cos(t))
            step = l / max(rx, rz)
            nrm = (math.sin(th) * math.sin(q), -math.sin(th) * math.cos(q), math.cos(th))
            feather([on(q, th, 0.1), on(q, th + step * 0.55, lift + 0.8), on(q, th + step, lift + 0.5)], size * 0.62, tones, mat, None, normal=nrm, camber=0.5,
                    seed=seed * 100 + j * 20 + i, n=14, m=7, point=0.62, edge=edge, notch=0.05)


# ---------------------------------------------------------------- phoenixpup: a hound of the sun, wings for ears
FLAME = ('#7A0A1E', '#C4161E', '#F2480E', '#FF8A16', '#FFC93C')
EMBER = ('#FFE27A', '#FFB02A', '#FF7A16', '#E8380E', '#B0101E', '#7A0A2E')
TRAIN = ('#8A0E1A', '#E2480E', '#FF8E1E', '#FF7A18', '#E03A12', '#B0121E')
GOLDEN = ('#B8280E', '#F0640E', '#FFA820', '#FFDC62', '#FFF6C4')
WHITE_HOT = ('#F07A12', '#FFB62E', '#FFE070', '#FFF8D4')
EYE = ('#FFF9DC', '#17B8B4', '#0A5F86', '#0C2F5E', '#FFD24A', '#C8301A')


def phoenixpup():
    f = start(17)
    fc = Face()
    fl = K.vcol(rough=0.34, coat=0.5, emit=0.26, rim='#FFE9A0')
    br, pale = brass(0.16, 0.5), brass(0.1, 0.22)
    under = worked('#5E0A14', '#B41E18', '#E0481A', rough=0.6, coat=0, wear=0, dirt=0.2)
    hair = worked('#8E1016', '#DE3A16', '#FF8A34', rough=0.5, coat=0.2, wear=0, dirt=0.12)
    creamu = worked('#F0B060', '#FFE6B4', '#FFF4D6', rough=0.6, coat=0, wear=0, dirt=0.1)
    cream = worked('#FFD084', '#FFF2D0', '#FFFCF0', rough=0.55, coat=0.15, wear=0, dirt=0.08)
    iris = K.fresnel('#0FA7B8', '#8CFFF0', emit=0.55, rough=0.06, metal_=0.1, blend=0.5, mid='#22D6CE')
    teal = rig.gem('sea', '#16C8C0', glow=0.55)
    sun = L.ember_glow('#FFF6C0', '#FF8A12', 1.35)

    # the train: three long plumes with a sea-blue eye, and shorter flames between them
    trains = (('tailC', [(4, 26, 28), (-22, 32, 36), (-46, 34, 66), (-50, 32, 108)], 10.6, 5),
              ('tailB', [(2, 23, 24), (-30, 28, 24), (-61, 30, 46), (-73, 29, 82)], 10.2, 6),
              ('tailA', [(0, 20, 20), (-30, 23, 12), (-62, 24, 17), (-83, 23, 44)], 9.4, 7))
    for name, path, w, seed in trains:
        with f.part(name, (-8, 18, 26)):
            a, b, c, d = path
            for k, (dw, off) in enumerate(((0.55, 9), (0.5, -8), (0.4, 14))):
                q = [a, (b[0] + off * 0.3, b[1] + 2, b[2] + off * 0.5), (c[0] * (0.98 - 0.06 * k) + off * 0.6, c[1] + 2 + k, c[2] + off * 0.9)]
                feather(q, w * dw, (EMBER[2:], GOLDEN, FLAME)[k], fl, br, seed=seed + k, point=1.1, n=90, m=25)
            feather(path, w, TRAIN, fl, pale, seed=seed * 3, point=1.75, eye=EYE, n=170, m=45, edge='#FFD868', notch=0.09)
    for s, n in ((-1, 'legC'), (1, 'legD')):
        with f.part(n, (s * 17, 14, 24)):
            fur(ball(14, under, at=(s * 18, 12, 20), scale=(0.92, 1.0, 1.05)), 560, 2.4, hair, seed=s + 3)
            plumage((s * 20, 9, 20), (13.4, 12.6, 14.6), fl, FLAME, (0.18, 0.34, 0.5), 6.4, seed=30 + s, arc=(-70 + s * 30, 70 + s * 30))
            fur(ball(8.4, creamu, at=(s * 21, 2, 6.4), scale=(1.12, 1.5, 0.8)), 380, 1.8, cream, seed=s + 9)
            for k in (-1, 0, 1):
                K.loft([(s * 21 + k * 5.2, -7, 6), (s * 21 + k * 5.6, -12, 5.4), (s * 21 + k * 5.7, -14.6, 1.6)], [2.3, 1.9, 0.4], [2.3, 1.8, 0.4], pale, n=12)
    with f.part('body', (0, 0, 22)):
        fur(ball(24, under, at=(0, 4, 33), scale=(1.06, 1.0, 0.94)), 1500, 2.4, hair, seed=2)
        plumage((0, 4, 33), (27.4, 26.4, 24.6), fl, FLAME, (0.24, 0.35, 0.46, 0.57, 0.68, 0.78), 7.0, seed=4, arc=(-120, 120))
        # the breast: pale feathers round a sun that beats
        plumage((0, -3, 34), (18.5, 22.4, 21), fl, WHITE_HOT, (0.26, 0.38, 0.50, 0.62, 0.74, 0.84), 6.6, seed=5, arc=(-62, 62), edge='#FFFDF0')
        # collar of the sun: a gold band, drops of sea stone
        torus(17.6, 2.6, br, at=(0, -4, 53), rot=(14, 0, 0))
        for z, r in ((55, 17.2), (51, 18.0)):
            torus(r, 0.8, pale, at=(0, -4.2, z), rot=(14, 0, 0))
        for a in range(-75, 76, 25):
            if a:
                g = math.radians(a)
                x, y = 20 * math.sin(g), -4 - 20 * math.cos(g)
                set_gem(1.9, 2.6, teal, pale, at=(x, y, 53 + (y + 4) * 0.25), rot=(0, 0, a), claws=0)
    with f.part('heart', (0, -27, 42)):
        # a small sun on the collar: eight rays and a live stone
        for i in range(12):
            a = math.tau * i / 12
            K.loft([(5.0 * math.cos(a), -26, 43 + 5.0 * math.sin(a)), ((11.4 if i % 2 == 0 else 8.6) * math.cos(a), -26.6, 43 + (11.4 if i % 2 == 0 else 8.6) * math.sin(a))], [1.8, 0.25], [1.2, 0.3], pale if i % 2 == 0 else br, n=8)
        torus(5.8, 1.5, pale, at=(0, -26.8, 43), rot=(90, 0, 0))
        L.jewel(5.2, 5.2, sun, at=(0, -27.4, 43), sides=10)
        ball(1.1, fc.spark, at=(-1.8, -31.6, 45.2), detail=3)
    for s, n in ((-1, 'legA'), (1, 'legB')):
        with f.part(n, (s * 15, -10, 28)):
            fur(ball(8.6, under, at=(s * 19, -7, 28), scale=(1, 1, 1.15)), 420, 2.0, hair, seed=s + 21)
            K.loft([(s * 19, -8, 28), (s * 19.8, -12, 18), (s * 19.8, -14, 9)], [8, 7, 6], [8, 7, 6], under)
            plumage((s * 19.4, -10, 25), (9.4, 9.4, 13), fl, FLAME, (0.12, 0.28, 0.44), 5.2, seed=40 + s, arc=(-95, 95))
            # a gold greave with a flame engraved, and three talons
            smooth_lathe([(7.0, 4), (8.4, 5), (7.4, 9), (7.6, 13), (9.6, 17.4), (9.0, 18)], br, at=(s * 19.8, -13, 0))
            torus(9.4, 0.9, pale, at=(s * 19.8, -13, 17.4))
            torus(8.2, 0.9, pale, at=(s * 19.8, -13, 5.6))
            set_gem(2.0, 2.8, teal, pale, at=(s * 19.8, -21.4, 11.6), claws=0)
            fur(ball(8.0, creamu, at=(s * 20, -19, 6.6), scale=(1.16, 1.3, 0.74)), 380, 1.7, cream, seed=s + 25)
            for k in (-1, 0, 1):
                K.loft([(s * 20 + k * 5.4, -26, 6), (s * 20 + k * 5.8, -31.6 + abs(k), 5.4), (s * 20 + k * 6, -34 + abs(k), 1.4)], [2.4, 2.0, 0.4], [2.4, 1.9, 0.4], pale, n=12)
    # ears: two wings
    for s, n in ((-1, 'earA'), (1, 'earB')):
        with f.part(n, (s * 17, -8, 82)):
            b = (s * 15, -4, 80)
            order = (12, 108) if s > 0 else (-12, -108)
            fan((b[0], 1, b[2]), order, fl, br, EMBER, 9, lambda k: 6.6 - 1.4 * k, lambda k: 53 - 22 * k ** 1.3, seed=60 + s, y=0.35, bend=0.42, edge='#FFC04A')
            fan((b[0], -3, b[2] - 0.5), (order[0] * 1.4, order[1] * 0.92), fl, br, ('#FFF0B0', '#FFD050', '#FFA020', '#FF7012', '#F2480E'), 8, lambda k: 5.2 - k, lambda k: 35 - 13 * k, seed=70 + s, y=0.3, bend=0.34)
            fan((b[0], -6, b[2] - 1), (order[0] * 1.8, order[1] * 0.85), fl, None, WHITE_HOT, 6, lambda k: 4.2 - 0.6 * k, lambda k: 19 - 5 * k, seed=80 + s, y=0.3, bend=0.3, edge='#FFFFFF')
            ball(1, br, at=(b[0] + s * 1, -8.4, b[2] + 1), scale=(5, 3, 5), detail=4)
            set_gem(2.8, 2.8, teal, pale, at=(b[0] + s * 1, -11.4, b[2] + 1.2), claws=0)
    hx, hy, hz = 0, -13, 71
    with f.part('head', (0, -10, 52)):
        fur(ball(23.5, under, at=(hx, hy, hz), scale=(1.1, 0.93, 0.87)), 2300, 2.1, hair, seed=11)
        # cheeks of feathers, and a crest of three
        for s in (-1, 1):
            for x, z, l, a, w in ((18.6, -2, 17, 98, 4.2), (17.6, -7, 17, 116, 4.2), (14.5, -12, 14, 136, 3.8)):
                r = math.radians(a)
                feather([(s * x, hy - 8, hz + z), (s * (x + l * 0.5 * math.sin(r)), hy - 9, hz + z + l * 0.5 * math.cos(r) - 1), (s * (x + l * math.sin(r)), hy - 6, hz + z + l * math.cos(r) + 1.5)],
                        w, GOLDEN, fl, None, seed=int(90 + x + s), edge='#FFFDF0')
        for x, z, dx, w, t in ((-4, 19, -9, 4.0, FLAME), (4, 19, 9, 4.0, FLAME), (0, 20, 0, 4.6, GOLDEN)):
            feather([(x * 0.4, hy - 8, hz + z - 2), (x + dx * 0.3, hy - 11, hz + z + 9), (x + dx, hy - 8 - (dx == 0) * 3, hz + z + (21 if dx == 0 else 16))], w, t, fl, br, seed=99 + int(x))
        # pale brows and blaze run down to the muzzle
        fur(ball(10, creamu, at=(0, hy - 13, hz + 6), scale=(0.5, 0.9, 1.3)), 420, 1.8, cream, seed=31)
        for s in (-1, 1):
            fur(ball(7.6, creamu, at=(s * 11.6, hy - 9.6, hz + 13), scale=(1.15, 0.8, 0.6)), 330, 1.7, cream, seed=33 + s)
            fur(ball(8.6, creamu, at=(s * 13, hy - 12.6, hz - 9), scale=(1.1, 0.86, 0.86)), 360, 1.8, cream, seed=36 + s)
            fc.eye(s * 10.6, hy - 19.4, hz + 4.6, 8.4, 10.6, iris, 0.14)
            ball(1, fc.blush, at=(s * 19.6, hy - 17.6, hz - 7.0), scale=(3.6, 1.8, 2.2))
            tube([(s * 17, hy - 22, hz + 11.6), (s * 20.4, hy - 20.6, hz + 13.4), (s * 23, hy - 18, hz + 17.4)], 1.1, fc.ink, radii=[1.1, 0.9, 0.25])
        # the sign of the sun on his brow
        torus(3.7, 1.0, pale, at=(0, hy - 23.4, hz + 15.2), rot=(74, 0, 0), scale=(0.9, 1.3, 1))
        L.jewel(3.0, 4.4, sun, at=(0, hy - 24.0, hz + 15.2), rot=(-16, 0, 0))
    with f.part('tongue', (-3.4, hy - 30, hz - 13)):
        ball(1, fc.tongue, at=(-3.4, hy - 31.0, hz - 16.6), scale=(3.9, 1.8, 5.2), rot=(0, 8, 0))
        tube([(-3.4, hy - 32.8, hz - 14.6), (-3.8, hy - 32.9, hz - 18.4)], 0.5, rig.material('fold', '#B02840', rough=0.5), radii=[1, 0.4])
    with f.part('muzzle', (0, hy - 24, hz - 8)):
        for s in (-1, 1):
            fur(ball(7.4, creamu, at=(s * 5.8, hy - 22.4, hz - 9), scale=(1.12, 1.04, 0.94)), 420, 1.5, cream, seed=44 + s)
        ball(1, fc.ink, at=(0, hy - 30.4, hz - 3.6), scale=(5.4, 3.6, 3.9))
        ball(1.2, fc.spark, at=(-1.8, hy - 33.8, hz - 1.8), scale=(1.5, 0.6, 0.8), detail=3)
        tube([(0, hy - 32, hz - 7), (0, hy - 32.4, hz - 11)], 0.8, fc.ink)
        for s in (-1, 1):
            tube([(0, hy - 32.6, hz - 11.4), (s * 4.6, hy - 32.6, hz - 13.6), (s * 9.6, hy - 30, hz - 11.4), (s * 12.6, hy - 26, hz - 7.6)], 1.15, fc.ink, radii=[1, 1.1, 1, 0.4])
    with f.part('lids', (0, -36, 84)):
        for s in (-1, 1):
            fc.lid(s * 10.6, hy - 19.4, hz + 4.6, 8.4, 10.6, cream, None, 1.8)
    with f.part('grin', (0, -46, 58)):
        extrude(soft([(-9.0, 3.6), (0, 5.0), (9.0, 3.6), (7.6, -4), (3.6, -8.4), (-3.6, -8.4), (-7.6, -4)], 2), 4, fc.ink, at=(0, hy - 31.2, hz - 15), bevel=1)
        ball(1, fc.tongue, at=(0, hy - 33.6, hz - 20), scale=(5.0, 1.8, 3.4))
        for x in (-5.2, 5.2):
            crystal(3.8, 1.5, fc.white, at=(x, hy - 33.6, hz - 11.4), rot=(180, 0, 0), sides=8, tip=0.8)
    with f.part('outfit', (0, -8, 50)):
        # a mantle of the evening sky with a clasp of gold
        silk = enamel('#0E6E86', '#063246', '#3CC8CE', 0.3)
        K.loft([(-24, -8, 52), (-15, -24, 47), (0, -29, 45), (15, -24, 47), (24, -8, 52)], [3.4, 5, 4.4, 5, 3.4], [2, 2.6, 2.4, 2.6, 2], silk, n=40, normal=(0, 0, 1), cross=lambda u, a: (1 + 0.1 * math.sin(a * 3 + u * 30),) * 2)
        for s in (-1, 1):
            set_gem(3.0, 3.0, rig.gem('y', '#FFC53F', glow=0.6), pale, at=(s * 15, -28.4, 47), rot=(0, 0, s * 30), claws=4)
    f.point('tip', (0, hy - 34, hz - 14))
    return f


def hatch_phoenixpup(which):
    fl = K.vcol(rough=0.4, coat=0.2, emit=0.75, rim='#FFF3B8')
    if which in ('ash', 'ember'):
        # a heap of ash; and the same heap with the fire still in it
        lit = which == 'ember'
        rnd = random.Random(12)
        ash = worked('#4A4144', '#A89E9C', '#D8CFCA', '#FFFFFF', rough=0.95, coat=0, wear=0.2, dirt=0.85, relief='pebble', strength=0.5)
        coal = K.noisy(K.mat('#8A1E08', rough=0.6), [(0.36, '#3A100A'), (0.48, '#C4300A'), (0.58, '#FF8A1E'), (0.7, '#FFE27A')], scale=2.2, detail=5, distort=0.8, emit=0.95, bump=0.5)
        m = coal if lit else ash
        def heap(u, v):
            a = u * math.tau
            k = v * (1 + 0.10 * math.sin(a * 5 + 1) + 0.06 * math.sin(a * 9))
            h = 29 * math.exp(-(1.75 * k) ** 2) + 5 * max(0, 1 - k) + 1.5 * math.sin(a * 6 + v * 9) * v * (1 - v)
            return (50 * k * math.cos(a) - 3 * (1 - v), 21 * k * math.sin(a), h), None
        K.surface(120, 40, heap, m, wrap=False, caps=False)
        for i in range(70):
            a, k = rnd.uniform(math.pi, math.tau), rnd.uniform(0.15, 1.0) ** 0.8
            x, y, z = heap(a / math.tau, k)[0]
            hewn(rnd.uniform(1.2, 3.4), 1.6, rnd.uniform(0.8, 2), m, at=(x, y - 0.4, z), rot=(rnd.uniform(-40, 40), rnd.uniform(-40, 40), rnd.uniform(0, 90)), n=9, seed=i, bevel=0.3)
        for x, z, a in ((-20, 13, -40), (11, 23, 24), (27, 8, 60)):
            r_ = math.radians(a)
            feather([(x, -10, z), (x + 9 * math.sin(r_), -13, z + 9 * math.cos(r_)), (x + 21 * math.sin(r_), -11, z + 17 * math.cos(r_))], 3.6, EMBER if lit else ('#5A5052', '#8E8482', '#C8BEBA', '#E8E0DC'), fl if lit else K.vcol(rough=0.9, coat=0),
                    seed=x, edge='#FFE27A' if lit else '#F4EEEA')
        return
    if which == 'wing':
        # the great wing he comes out of: three tiers, spread to the right, its shoulder at 0
        fan((0, 4, 0), (4, 112), fl, None, EMBER, 11, lambda k: 9.4 - 3.6 * k, lambda k: 96 - 48 * k ** 1.2, seed=1, y=0.4, bend=0.42, edge='#FFC04A')
        fan((0, 0, 0), (10, 108), fl, None, ('#FFF0B0', '#FFD050', '#FFA020', '#FF7012', '#F2480E'), 9, lambda k: 7.4 - 2 * k, lambda k: 64 - 28 * k, seed=20, y=0.4, bend=0.42)
        fan((0, -5, 0), (16, 104), fl, None, WHITE_HOT, 7, lambda k: 5.6 - k, lambda k: 36 - 12 * k, seed=40, y=0.4, bend=0.4, edge='#FFFFFF')
        return
    # the fire he rises in
    fire = K.vcol(rough=0.4, coat=0.0, emit=1.0)
    for x, h, w, t in ((-22, 62, 10, 1), (22, 56, 10, 1), (-10, 88, 13, 1), (12, 96, 13, 1), (0, 118, 15, 1)):
        K.loft([(x, 9, 0), (x * 1.3 + 3, 8, h * 0.35), (x * 0.9 - 4, 8, h * 0.7), (x * 0.7 + 2, 8, h)], [w * 0.8, w, w * 0.55, 0.3], [3, 4, 3, 0.4], fire, n=40, colors=['#FFB02A', '#FF8412', '#F2480E', '#C0101E'])
    for x, h, w in ((-14, 48, 7), (14, 44, 7), (-4, 72, 9), (6, 62, 8)):
        K.loft([(x, 3, 0), (x * 1.2 - 2, 2, h * 0.35), (x * 0.9 + 3, 2, h * 0.7), (x * 0.8, 2, h)], [w * 0.8, w, w * 0.5, 0.3], [2, 3, 2, 0.3], fire, n=30, colors=['#FFFBE0', '#FFE67A', '#FFC030', '#FF8A16'])


CAST = {'phoenixpup': phoenixpup}
HATCH = {'phoenixpup': (hatch_phoenixpup, ('ash', 'ember', 'wing', 'fire'), 8)}


def rays(n, rgb, count, inner=0.3, seed=1, top=200):
    """A nimbus: soft light with tongues of different length."""
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    r, a = np.hypot(x, y), np.arctan2(y, x)
    wave = 0.5 + 0.5 * np.cos(a * count + 0.7 * np.sin(a * 3 + seed))
    wave2 = 0.5 + 0.5 * np.cos(a * (count // 2 + 1) + seed)
    reach = inner + (1 - inner) * (0.45 + 0.35 * wave + 0.20 * wave2)
    k = np.clip(1 - r / reach, 0, 1) ** 1.25
    k = np.maximum(k * 0.9, np.clip(1 - r / 0.86, 0, 1) ** 1.8 * 0.8)
    c = np.array(rgb[1])[None, None] * (1 - k[..., None]) + np.array(rgb[0])[None, None] * k[..., None]
    return Image.fromarray(np.dstack([c, k * top]).astype('uint8'), 'RGBA')


def alone(name, make, px=4.4, at=(0, 0), joint=(0, 0), quality=80, line=1.3, samples=20):
    """A small thing modelled round 0,0 and laid at `at` in drawn units."""
    f = start(0)
    f.root.location.z -= B.AT[2] * U
    with f.part('x', (0, 0, 0)):
        make()
    B.show(f, 'x')
    img, left, top = B.shoot(f.parts['x']['objs'], px, samples)
    cut_, _ = B.trim(B.keyline(img, line), left, top, px)
    size = int(round(B.VIEW * px))
    b = B.shoot  # the frame's middle is 0,0 now
    del b
    full = Image.new('RGBA', (size, size))
    full.paste(B.keyline(img, line), (left, top))
    q = full.getchannel('A').point(lambda v: 255 if v > 6 else 0).getbbox()
    q = (q[0] - 3, q[1] - 3, q[2] + 3, q[3] + 3)
    box_ = [round((q[0] - size / 2) / px + at[0], 2), round((q[1] - size / 2) / px + at[1], 2), round((q[2] - q[0]) / px, 2), round((q[3] - q[1]) / px, 2)]
    print('PART', name, cut_.size, B.save(full.crop(q), f'buddy/{name}', quality))
    B.note(name, box_, joint)


def effects():
    which = sys.argv[2]
    if which == 'phoenixpup':
        alone('phoenixpup_plume', lambda: feather([(-13, 0, -5), (-3, -1, -3), (6, -1, 1), (14, 0, 8)], 4.8, EMBER, K.vcol(rough=0.34, coat=0.5, emit=0.45, rim='#FFE9A0'), brass(0.1, 0.2), n=70, m=21, point=0.8, edge='#FFE27A'), px=5, at=(0, -60), joint=(0, -60))
        B.painted('phoenixpup_halo', rays(260, ((255, 226, 130), (255, 96, 20)), 9, inner=0.45, top=205), Q.about(-2, -62, 184, 184), (0, -54), 62)
        for k, spots in (('sparksA', ((0.3, 0.8, 0.16), (0.7, 0.62, 0.11), (0.42, 0.36, 0.09), (0.66, 0.16, 0.07))), ('sparksB', ((0.68, 0.82, 0.13), (0.28, 0.55, 0.12), (0.6, 0.33, 0.1), (0.36, 0.12, 0.06)))):
            B.painted(f'phoenixpup_{k}', Q.twinkle(140, spots, (255, 250, 210), (255, 138, 30)), Q.about(0, -30, 44, 60), (0, -30), 66)
        n = 300
        y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
        rr, aa = np.hypot(x, y), np.arctan2(y, x)
        wob = 0.80 + 0.035 * np.sin(aa * 9) + 0.02 * np.sin(aa * 17 + 1)
        d = rr - wob
        k = np.where(d > 0, np.clip(1 - d / (0.09 + 0.07 * (0.5 + 0.5 * np.sin(aa * 13 + 2))), 0, 1), np.clip(1 + d / 0.09, 0, 1)) ** 1.3
        c = np.array((255, 92, 14)) * (1 - k[..., None]) + np.array((255, 244, 190)) * k[..., None]
        B.painted('phoenixpup_ring', Image.fromarray(np.dstack([c, k * 245]).astype('uint8'), 'RGBA'), Q.about(0, -8, 124, 34), (0, -8), 66)


def quick(who, px=3.6, samples=10, turn=None):
    """Everything at once, seen by the camera in one go: for judging the shapes."""
    fig = CAST[who]()
    names = {n for n in fig.parts if n not in B.EXTRA}
    B.show(fig, names)
    img, _, _ = B.shoot([o for n in names for o in fig.parts[n]['objs']], px, samples, 3)
    back = Image.new('RGBA', img.size, '#7a563c')
    back.alpha_composite(B.keyline(img))
    back.convert('RGB').save(os.path.join(B.SCRATCH, f'quick_{who}.png'))


MASTERS = os.path.join(B.SCRATCH, 'masters')


def master(img, name, quality=82):
    """Every picture is kept without loss beside the first go at it, so that `pack` can weigh them all together."""
    path = os.path.join(MASTERS, name + '.png')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path)
    return first_save(img, name, quality)


def pack(who, budget):
    """The best quality at which all pictures of a skin together stay under so many KB. The face gets more than the rest."""
    from io import BytesIO
    mine = [(d, n) for d in ('buddy', 'buddyhatch') if os.path.isdir(os.path.join(MASTERS, d)) for n in sorted(os.listdir(os.path.join(MASTERS, d))) if n.startswith(who + '_')]
    for q in range(84, 30, -3):
        out = {}
        for d, n in mine:
            part = n[len(who) + 1:-4]
            b = BytesIO()
            k = q + (8 if part in ('head', 'lids', 'muzzle') else -12 if d == 'buddyhatch' or part in ('aura', 'halo') else 0)
            Image.open(os.path.join(MASTERS, d, n)).save(b, 'WEBP', quality=max(20, k), alpha_quality=70, method=6)
            out[d, n] = b.getvalue()
        if sum(map(len, out.values())) <= budget * 1000:
            break
    for (d, n), data in out.items():
        with open(os.path.join(rig.ASSETS, d, n[:-4] + '.webp'), 'wb') as f:
            f.write(data)
    print('SIZE', who, 'quality', q, sum(map(len, out.values())), 'bytes')


if __name__ == '__main__':
    first_save, B.save = B.save, master
    B.EXTRA |= {'tongue'} if sys.argv[1] == 'still' else set()
    B.FACE.update(phoenixpup='head', voidfox='head', worldturtle='head', crystalmole='head', snowglobesprocket='head')
    was = B.start

    def start_fast(turn):
        fig = was(turn)
        bpy.context.scene.render.threads = int(os.environ.get('CORES', '4'))
        bpy.context.scene.cycles.adaptive_threshold = 0.04
        return fig
    start = B.start = start_fast
    import buddies_run
    if sys.argv[1] == 'pack':
        pack(sys.argv[2], float(sys.argv[3]))
    elif sys.argv[1] == 'quick':
        os.makedirs(B.SCRATCH, exist_ok=True)
        quick(sys.argv[2])
    else:
        buddies_run.run('buddyskin_d', '../skins/_boxesD', CAST, HATCH, effects)
