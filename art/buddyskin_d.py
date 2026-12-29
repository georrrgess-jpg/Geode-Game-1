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


# ---------------------------------------------------------------- voidfox: a night sky that sat down, and a thousand gems in it
HUES = ('#FF2A4A', '#FF7A1A', '#FFC81E', '#1ED878', '#1AD6DC', '#2A78FF', '#8E46FF', '#FF46C0', '#C4DCFF')
RICH = ('#B00828', '#C84A08', '#D08A08', '#0A8A4C', '#0A8CA0', '#1448C8', '#5A20C8', '#B81E88', '#8AA8E0')
DEEPS = ('#4A0014', '#5A1800', '#6A3400', '#003A28', '#003A4C', '#06124E', '#1E0450', '#520038', '#2A4A7A')
PALES = ('#FFC0B8', '#FFE0A8', '#FFF8C0', '#CFFFD8', '#D8FFFF', '#C8E8FF', '#E8D0FF', '#FFD8F4', '#FFFFFF')


def deepcut(obj, tones, axis, seed=1, edge=0.24, sparkle=0.07):
    """A stone whose colour comes from its depth: tones run along `axis`, each facet dark or bright by how it lies to the light,
    and one in a few flashes. (cut() of buddies4b is for clear glass: too milky for a ruby.)"""
    rnd = random.Random(seed)
    me = obj.data
    layer = me.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER')
    a, b = (Vector(v) * U for v in axis)
    sun = Vector((-0.52, -0.55, 0.65)).normalized()
    for poly in me.polygons:
        v = max(0, min(1, 0.46 + 0.42 * poly.normal.dot(sun) + rnd.uniform(-0.26, 0.26)))
        u = (poly.center - a).dot(b - a) / (b - a).length_squared
        c = Q.along(tones, max(0, min(1, u)) * 0.82 + rnd.uniform(-0.04, 0.04))
        k = 0.22 + 1.15 * v
        c = (min(1, c[0] * k), min(1, c[1] * k), min(1, c[2] * k), 1.0)
        if rnd.random() < sparkle:
            c = Q.mix3(c, (1, 1, 1, 1), 0.6)
        for i in poly.loop_indices:
            layer.data[i].color = c
    if edge:
        line = bpy.data.objects.new('edge', me.copy())
        L.link(line)
        line.data.materials.clear()
        e = Q.along(tones, 1.0)
        line.data.materials.append(rig.material('edge', Q.mix3(e, (1, 1, 1, 1), 0.35), rough=0.2, emit='#FFFFFF', emit_strength=0.0))
        n, l, p = K._nodes(line.data.materials[0])
        p.inputs['Emission Color'].default_value = Q.mix3(e, (1, 1, 1, 1), 0.35)
        p.inputs['Emission Strength'].default_value = 0.5
        w = line.modifiers.new('w', 'WIREFRAME')
        w.thickness, w.offset, w.use_even_offset = edge * U, 0.4, False
        line.parent = obj
    return obj


def ruby():
    return K.vcol(rough=0.03, metal_=0.1, coat=0.8, emit=0.55)


def night(stars=9.0, rim='#A88CFF', glow_=0.75, big=0.10):
    """Deep space behind glass: clouds of violet and blue, two sizes of stars, and a bright edge."""
    m = K.mat('#0A0824', metal=0.15, rough=0.12, coat=1.0)
    n, l, p = K._nodes(m)
    tex = n.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value, tex.inputs['Detail'].default_value, tex.inputs['Distortion'].default_value = 1.5, 5, 0.9
    l.new(L._coords(n, l, (1, 1, 1)), tex.inputs['Vector'])
    neb = K._ramp_node(n, [(0.34, '#05041A'), (0.46, '#120C44'), (0.56, '#3A1A8C'), (0.64, '#8A2EA8'), (0.72, '#2E8CC8'), (0.82, '#8CE8FF')])
    l.new(tex.outputs['Fac'], neb.inputs['Fac'])
    out = neb.outputs['Color']
    for scale, thr in ((stars, big), (stars * 2.1, big * 1.2)):
        v = n.new('ShaderNodeTexVoronoi')
        v.inputs['Scale'].default_value = scale
        l.new(L._coords(n, l, (1, 1, 1)), v.inputs['Vector'])
        r = K._ramp_node(n, [(0.0, '#FFFFFF'), (thr * 0.6, '#C8D8FF'), (thr, '#000000')])
        l.new(v.outputs['Distance'], r.inputs['Fac'])
        out = L._mix(n, l, out, r.outputs['Color'], 1.0, 'ADD')
    lw = n.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.32
    pw = n.new('ShaderNodeMath')
    pw.operation, pw.inputs[1].default_value = 'POWER', 2.0
    l.new(lw.outputs['Facing'], pw.inputs[0])
    out = L._mix(n, l, out, rim, pw.outputs[0])
    l.new(out, p.inputs['Base Color'])
    l.new(out, p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = glow_
    return m


def stone_(rx, rz, hue, at, rot=(0, 0, 0), bezel=None, sides=8, height=0.62, seed=1, mat=None):
    """A true cut stone: dark heart, every facet its own value, a bright edge; set in a ring of gold."""
    o = L.jewel(rx, rz, mat or ruby(), at=at, rot=rot, sides=sides, height=height)
    deepcut(o, (RICH[hue], HUES[hue], HUES[hue]), ((0, 0, -rz), (0, 0, rz)), seed)
    if bezel:
        torus(1, 0.17, bezel, at=at, rot=(rot[0] + 90, rot[1], rot[2]), scale=(rx * 1.1, rz * 1.1, max(rx, rz)))
    return o


def loose_gem(hue, r=6.0, seed=1, at=(0, 0, 0), rot=(0, 0, 0)):
    """A brilliant seen from the side: table, crown, girdle, point."""
    pts = []
    for z, k, n_, off in ((0.62, 0.55, 8, 0), (0.24, 1.0, 8, 0.5), (0.12, 1.0, 8, 0.5), (-0.42, 0.52, 8, 0)):
        pts += [(k * r * math.cos(math.tau * (i + off) / n_), k * r * math.sin(math.tau * (i + off) / n_), z * r) for i in range(n_)]
    pts.append((0, 0, -r * 1.05))
    bm = bmesh.new()
    for q in pts:
        bm.verts.new(Vector(q) * U)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    o = deepcut(L.mesh_obj('gem', bm, ruby(), False), (DEEPS[hue], RICH[hue], HUES[hue], HUES[hue], PALES[hue]), ((0, 0, -r), (0, 0, r * 0.7)), seed, edge=0.2)
    return L.place(o, at, rot)


# nine tails: the angle each stands at (0 = straight up, right is positive), its length, and its stone
TAILS = tuple((-84 + 18.6 * i, (70, 78, 86, 93, 98, 98, 92, 82, 68)[i], i) for i in range(9))


def voidfox():
    f = start(15)
    fc = Face()
    sky = night()
    skyb = night(stars=11, rim='#C8B0FF', glow_=0.9)
    gold, pale = brass(0.13, 0.4), brass(0.09, 0.2)
    silver = worked('#8C86D8', '#E6E2FF', '#FFFFFF', '#FFFFFF', rough=0.42, coat=0.35, wear=0, dirt=0.12, soot='#5A48B0')
    for a, reach, i in sorted(TAILS, key=lambda q: abs(q[2] - 3.8)):
        with f.part(f'tail{i + 1}', (4, 18, 15), flat=True):
            r = math.radians(a)
            side = -1 if a < 0 else 1
            depth = 26 - abs(i - 4) * 1.6
            c0, s0 = math.cos(r), math.sin(r)
            bend = 0.42 * side * (0.35 + abs(a) / 90)
            at = lambda k, b: (4 + reach * k * math.sin(r + bend * b), depth, 15 + reach * k * math.cos(r + bend * b))  # noqa: E731
            w = 13.0 if i in (0, 8) else 14.0
            pts = K.spline([(4, depth, 15), at(0.28, 0.95), at(0.56, 0.65), at(0.80, 0.12), at(1.08, -0.42)], 41)
            pts = [tuple(p) for p in pts]
            k = 24   # from here on the tail is a stone
            K.loft(pts[:k + 1:4], [3.5, 6.5, 9.6, 12.4, 13.8, 13.6, w * 0.86], [3, 5, 7, 8.6, 9, 8.4, 7], night(stars=8, rim=HUES[i], glow_=0.95), n=40, sides=30)
            o = K.loft(pts[k - 1::4][:4] + [pts[-1]], [w * 0.88, w * 1.02, w * 0.80, w * 0.44, 0.2], [7, 8, 6, 3.6, 0.2], ruby(), n=5, sides=8, smooth=False)
            bm = bmesh.new()
            bm.from_mesh(o.data)
            bmesh.ops.triangulate(bm, faces=bm.faces)
            bm.to_mesh(o.data)
            bm.free()
            deepcut(o, (DEEPS[i], RICH[i], HUES[i], HUES[i], PALES[i]), (pts[k - 2], pts[-1]), 200 + i)
            # a collar of gold where night turns into stone, three small stones on it
            a_, b_ = Vector(pts[k - 1]), Vector(pts[k + 1])
            t = (b_ - a_).normalized()
            lean = math.degrees(math.atan2(t.x, t.z))

            def collar(i=i):
                torus(1, 0.13, gold, at=(0, 0, 0), scale=(w * 0.92, 7.9, 9))
                torus(1, 0.07, pale, at=(0, 0, 1.6), scale=(w * 0.94, 8.0, 9))
                torus(1, 0.07, pale, at=(0, 0, -1.6), scale=(w * 0.94, 8.0, 9))
                for x in (-7, 0, 7):
                    stone_(1.7 if x else 2.4, 1.9 if x else 2.7, (i + (4 if x else 0)) % 9, (x, -8.6 + abs(x) * 0.18, 0), rot=(0, 0, x * 3), bezel=pale, seed=i + 7 + x)
            L.group(L.collect(collar), at=pts[k], rot=(0, lean, 0))
    line = glow('#FFE9A8', 0.9, base='#FFD25A')

    def constellation(points, hues, r=2.3):
        """Stones joined by a thread of gold."""
        tube([p for p in points], 0.42, line, smooth=False)
        for k, (p, h) in enumerate(zip(points, hues)):
            ang = math.degrees(math.atan2(p[0], -p[1])) if len(p) == 3 else 0
            stone_(r * (1.35 if k % 3 == 0 else 0.85), r * (1.6 if k % 3 == 0 else 0.95), h, (p[0], p[1] - 0.6, p[2]), rot=(0, 0, ang), bezel=pale, seed=k + 5)

    with f.part('body', (0, 4, 12)):
        for s in (-1, 1):
            K.loft([(s * 11, 9, 32), (s * 17, 4, 21), (s * 18.5, -4, 11), (s * 17, -11, 4)], [9, 14.5, 14, 7], [9, 14, 14, 6], sky, n=30, sides=28)
            K.loft([(s * 15, -4, 5), (s * 17.4, -15, 4.8), (s * 18.6, -23, 3.4)], [5.8, 7.2, 4.4], [4.6, 5, 3.2], skyb, n=20, sides=18)
            for k in (-1, 0, 1):
                K.loft([(s * 18.6 + k * 3.4, -23.6, 4), (s * 18.8 + k * 3.6, -28.2, 1.4)], [1.6, 0.3], [1.5, 0.3], pale, n=8, sides=10)
        K.loft([(0, 11, 5), (0, 9, 20), (0, 4, 38), (1, -1, 58)], [19, 19.5, 14, 8.6], [16, 16, 12, 8.4], sky, n=34, sides=30)
        for s in (-1, 1):
            constellation([(s * 13, -10.8, 31), (s * 22, -11.5, 27.4), (s * 28.5, -8, 20), (s * 23.5, -16.6, 13.4), (s * 30, -9.6, 9)],
                          (6, 2, 4, 0, 3) if s < 0 else (1, 5, 7, 2, 4))
    for s, n in ((-1, 'legL'), (1, 'legR')):
        with f.part(n, (s * 7, -12, 32)):
            K.loft([(s * 7, -10, 38), (s * 7.6, -13.6, 24), (s * 7.6, -14, 11), (s * 7.8, -15.6, 5)], [7, 5.4, 4.4, 5.4], [7, 5.4, 4.6, 5.4], skyb, n=30, sides=22)
            ball(1, skyb, at=(s * 8, -19.4, 4.2), scale=(6.6, 8, 4.4))
            for k in (-1, 0, 1):
                K.loft([(s * 8 + k * 3.2, -26, 4), (s * 8 + k * 3.4, -30.4, 1.2)], [1.6, 0.3], [1.5, 0.3], pale, n=8, sides=10)
            # greaves of gold with a stone each
            smooth_lathe([(5.0, 8.6), (5.8, 9.4), (5.3, 13), (5.5, 17), (6.9, 20.4), (6.3, 21)], gold, at=(s * 7.7, -13.9, 0))
            for z, q in ((9.4, 5.7), (20.4, 6.8)):
                torus(q, 0.6, pale, at=(s * 7.7, -13.9, z))
            stone_(2.3, 3.3, 4 if s < 0 else 0, (s * 7.7, -20.2, 14.6), bezel=pale, seed=9 + s)
    with f.part('ruff', (1, -4, 58)):
        # a breast of long cut drops from night to rose, and on it the great diamond
        g2 = K.vcol(rough=0.04, metal_=0.4, coat=1.0, emit=0.5, rim='#E8D0FF')
        for z, r, l_, n_, k in ((50, 15.0, 27, 6, 0), (55.5, 13.6, 22, 5, 0.5), (61, 11.0, 17, 4, 0)):
            for i in range(n_):
                q = -78 + (i + k) * 156 / (n_ - 1 + 2 * k)
                a = math.radians(q)
                ll = l_ * (0.76 + 0.24 * math.cos(a))
                o = B.leaf([(0, 0.2 * ll), (0.25 * ll, 0.02 * ll), (0.23 * ll, -0.42 * ll), (0, -ll), (-0.23 * ll, -0.42 * ll), (-0.25 * ll, 0.02 * ll)], [(0, 0), (0, -0.5 * ll)], g2, 4.0,
                           at=(r * math.sin(a) + 1, -r * 0.95 * math.cos(a) + 1, z), rot=(-17, 0, q))
                deepcut(o, ('#FF5AC8', '#B03CFF', '#4A22C0', '#140A50'), ((0, 0, -ll), (0, 0, 0.2 * ll)), 40 + i + n_)
        torus(1, 0.14, gold, at=(1, -2, 58), rot=(12, 0, 0), scale=(13.4, 12.8, 13))
        for q in range(-66, 67, 22):
            a = math.radians(q)
            if q:
                stone_(1.9, 2.4, (q // 22 + 9) % 9, (1 + 14.4 * math.sin(a), -2 - 14.0 * math.cos(a), 58 - 3.0 * math.cos(a)), rot=(0, 0, q), bezel=pale, seed=q + 90)
    with f.part('star', (1, -20, 42.5)):
        for i in range(9):
            a = math.tau * i / 9 + math.pi / 2
            K.loft([(1 + 5.4 * math.cos(a), -21.4, 42.5 + 5.4 * math.sin(a)), (1 + 10.4 * math.cos(a), -21.6, 42.5 + 10.4 * math.sin(a))], [1.7, 0.25], [1.2, 0.3], pale, n=8)
        stone_(6.0, 6.0, 8, (1, -22.4, 42.5), bezel=pale, sides=10, height=0.7, seed=4)
    H = dict(at=(2, -6, 67), rot=(4, 0, -3))

    def ear(s):
        o = K.loft([(s * 13.5, 1, 10), (s * 17.6, 1, 22), (s * 21.5, 1, 35), (s * 23.5, 1, 47)], [9.6, 9.4, 6.4, 0.4], [4.4, 4, 2.6, 0.4], sky, n=30, sides=22, power=1.0)
        del o
        o = B.leaf([(s * x, q) for x, q in ((-3.6, 4), (6.6, 1), (8.6, 12), (7.4, 28), (2.0, 17))], [(s * 2.4, 8), (s * 5, 20)], K.vcol(rough=0.05, metal_=0.3, coat=1, emit=0.6), 1.6, at=(s * 13.6, -3.4, 11.6), rot=(0, s * 6, 0))
        deepcut(o, ('#FF4AB8', '#B040FF', '#3AC8FF'), ((0, 0, 0), (0, 0, 28)), 64 + s)
        # a cuff of gold, and a stone that hangs from it
        torus(1, 0.13, pale, at=(s * 21.0, 0.8, 32.4), rot=(0, s * 17, 0), scale=(7.8, 4.2, 7))
        torus(1, 0.10, gold, at=(s * 21.9, 0.8, 35.6), rot=(0, s * 17, 0), scale=(6.6, 3.8, 7))
        tube([(s * 27.4, -2, 29.4), (s * 28.6, -2.4, 25.6)], 0.5, pale)
        loose_gem(4 if s < 0 else 7, 3.6, seed=8, at=(s * 28.8, -2.4, 21.6))
    for s, n in ((-1, 'headearL'), (1, 'headearR')):
        with f.part(n, (2 + s * 15, -3, 80)):
            L.group(L.collect(lambda s=s: ear(s)), **H)

    def head():
        iris = K.fresnel('#8A2CFF', '#6CF4FF', emit=0.62, rough=0.05, metal_=0.1, blend=0.62, mid='#3A8CFF')
        lid = worked('#3A2290', '#7A58E0', '#A88CFF', '#E0D4FF', rough=0.3, coat=0.7, wear=0, dirt=0.1, soot='#2A1470')
        ball(1, sky, at=(0, 1, 5), scale=(24.5, 18.5, 18.5))
        for s in (-1, 1):
            # a mask of moonlight, swept back to three points at each cheek
            for x, z, l_, a, w in ((15.5, 0, 21, 97, 5.6), (14, -5.5, 21, 114, 5.8), (10.5, -9.5, 17, 134, 5.2)):
                r = math.radians(a)
                K.loft([(s * x * 0.7, -8.5, z), (s * (x + l_ * 0.36 * math.sin(r)), -10, z + l_ * 0.36 * math.cos(r)), (s * (x + l_ * math.sin(r)), -3, z + l_ * math.cos(r) + 2.5)], [w, w, 0.3], [6, 4.4, 0.3], silver, n=22, sides=18)
            ball(1, silver, at=(s * 7.6, -13, -6), scale=(9.4, 7.6, 7.2))
            ball(1, silver, at=(s * 11.4, -11.6, 12.4), scale=(5.4, 3.6, 2.8), rot=(0, -s * 14, 0))
        K.loft([(0, -13, -4.4), (0, -22, -6.2), (0, -31.6, -7)], [8.6, 6.2, 3.2], [6.6, 5.0, 2.8], silver, n=24, sides=22, normal=(0, 0, 1))
        ball(1, fc.ink, at=(0, -33.6, -5.0), scale=(3.9, 2.8, 2.9), detail=4)
        ball(0.9, fc.spark, at=(-1.2, -36.2, -3.8), detail=2)
        tube([(-7.0, -27.0, -7.4), (-3.8, -31.8, -11.0), (0, -33.0, -9.4), (3.8, -31.8, -11.0), (7.2, -26.8, -7.0)], 0.9, fc.ink, radii=[0.5, 1, 1, 1, 0.5])
        for s in (-1, 1):
            x, y, z, rx, rz = s * 11.6, -16.6, 3.0, 8.4, 10.4
            # the lid waits behind the eye
            ball(1, lid, at=(x, y + 3.2, z), scale=(rx + 0.6, 4.4, rz + 0.6), rot=(0, s * 10, 0))
            ball(1, fc.ink, at=(x, y + 1.6, z), scale=(rx + 0.8, 4, rz + 0.9), rot=(0, s * 10, 0))['open'] = True
            ball(1, fc.white, at=(x, y + 0.5, z), scale=(rx, 4, rz), rot=(0, s * 10, 0))['open'] = True
            px = x + 0.7
            for o in (ball(1, iris, at=(px, y - 1.8, z - 0.2), scale=(rx * 0.88, 2.6, rz * 0.9)), ball(1, rig.material('pupil', '#120630', rough=0.05, coat=1), at=(px, y - 3.5, z), scale=(rx * 0.50, 1.9, rz * 0.62)),
                      ball(rx * 0.28, fc.spark, at=(px - rx * 0.28, y - 5.7, z + rz * 0.36), detail=3), ball(rx * 0.14, fc.spark, at=(px + rx * 0.3, y - 5.4, z - rz * 0.32), detail=3),
                      ball(rx * 0.08, fc.spark, at=(px + rx * 0.1, y - 5.6, z - rz * 0.12), detail=2),
                      tube([(x - s * rx * 0.62, y - 3.8, z + rz * 0.80), (x - s * rx * 0.2, y - 4.6, z + rz * 1.0), (x + s * rx * 0.45, y - 4.6, z + rz * 0.95), (x + s * rx * 1.05, y - 3.0, z + rz * 0.58), (x + s * rx * 1.7, y - 0.6, z + rz * 0.9)],
                           1.2, fc.ink, radii=[0.2, 0.8, 1.25, 1.1, 0.25])):
                o['open'] = True
            ball(1, rig.material('blush', '#FF6AC0', rough=0.6, emit='#FF5AC0', emit_strength=0.3), at=(s * 17, -14.8, -7.2), scale=(3.0, 1.4, 1.8), detail=4)
        # the crown: a crescent of gold with nine points and the nine stones in little
        arc = [(24 * math.sin(math.radians(q)) * 0.92, -17.6 * math.cos(math.radians(q)) * 0.93 - 0.4, 15 + 1.5 * math.cos(math.radians(q))) for q in range(-64, 65, 16)]
        tube(arc, 1.15, gold, radii=[0.5] + [1.0] * (len(arc) - 2) + [0.5])
        for i, (x, y, z) in enumerate(arc):
            h = 5 + 6.5 * (1 - abs(i - 4) / 4) ** 1.2
            K.loft([(x, y, z), (x * 1.03, y * 1.0, z + h * 0.5), (x * 1.05, y * 0.94, z + h)], [1.5, 1.0, 0.2], [1.0, 0.8, 0.2], pale, n=10, sides=10)
            if i != 4:
                stone_(1.25, 1.5, i, (x, y - 1.0, z), rot=(0, 0, -64 + 16 * i), bezel=pale, seed=i + 60)
        stone_(3.2, 4.6, 6, (0, -18.4, 17.4), rot=(-10, 0, 0), bezel=pale, seed=70, sides=8)
    with f.part('head', (2, -2, 56)):
        L.group(L.collect(head), **H)
    with f.part('lids', (2, -26, 80)):
        L.group(L.collect(lambda: [fc.lid(s * 11.6, -16.6, 3.0, 8.4, 10.4, sky, fc.ink, w=1.9) for s in (-1, 1)]), **H)
    with f.part('grin', (2, -36, 56)):
        L.group(L.collect(lambda: fc.grin(0, -31.4, -12.8, 4.6, 4.4)), **H)
    with f.part('outfit', (0, 0, 54)):
        # a veil of dawn, thrown over her shoulders
        silk = enamel('#C83A8E', '#5A0E4A', '#FF9ACC', 0.24)
        K.loft([(-15, 4, 62), (-14, -13, 58), (0, -21, 55.6), (15, -13, 58), (16, 4, 62)], [2, 3.2, 3.4, 3.2, 2], [1.4, 2, 2.2, 2, 1.4], silk, n=40, normal=(0, 0, 1), cross=lambda u, a: (1 + 0.12 * math.sin(a * 3 + u * 26),) * 2)
        for s, x in ((-1, -14), (1, 16)):
            K.loft([(x * 0.9, -12, 58), (x * 1.15, -13, 45), (x * 1.5, -10, 32)], [2.4, 4.4, 5.6], [1.4, 1.2, 0.6], silk, n=20)
        stone_(3.0, 3.0, 2, (1, -23.6, 55.4), bezel=pale, seed=3)
    for a, reach, i in TAILS:
        r = math.radians(a)
        bend = 0.42 * (-1 if a < 0 else 1) * (0.35 + abs(a) / 90)
        f.point(f't{i + 1}', (4 + reach * math.sin(r - bend * 0.3), 20, 15 + reach * math.cos(r - bend * 0.3)), flat=True)
    f.point('tip', (73, 0, 28), flat=True)
    return f


def hatch_voidfox(which):
    # her two eyes in the dark
    fc = Face()
    iris = K.fresnel('#6A34FF', '#9CFFF4', emit=0.9, rough=0.05, metal_=0.1, blend=0.62, mid='#2AC8FF')
    for s in (-1, 1):
        ball(1, fc.white, at=(s * 15, 0, 0), scale=(10.4, 4, 12.6), rot=(0, s * 10, 0))
        ball(1, iris, at=(s * 15 + 0.6, -2.6, -0.2), scale=(9.4, 2.6, 11.4))
        ball(1, rig.material('pupil', '#120630', rough=0.05, coat=1), at=(s * 15 + 0.6, -4.4, 0), scale=(5.2, 1.9, 7.6))
        ball(2.9, fc.spark, at=(s * 15 - 2.4, -6.6, 4.4), detail=3)
        ball(1.4, fc.spark, at=(s * 15 + 3.6, -6.2, -4), detail=3)


CAST = {'phoenixpup': phoenixpup, 'voidfox': voidfox}
HATCH = {'phoenixpup': (hatch_phoenixpup, ('ash', 'ember', 'wing', 'fire'), 8), 'voidfox': (hatch_voidfox, ('eyes',))}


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


def alone(name, make, px=4.4, at=(0, 0), joint=(0, 0), quality=80, line=1.3, samples=20, exact=None):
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
    if exact:
        q = tuple(int(round(size / 2 + v * px)) for v in (-exact[0] / 2, -exact[1] / 2, exact[0] / 2, exact[1] / 2))
    box_ = [round((q[0] - size / 2) / px + at[0], 2), round((q[1] - size / 2) / px + at[1], 2), round((q[2] - q[0]) / px, 2), round((q[3] - q[1]) / px, 2)]
    print('PART', name, cut_.size, B.save(full.crop(q), f'buddy/{name}', quality))
    B.note(name, box_, joint)


def rgb(c):
    return np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float)


def cloud_noise(n, seed, octaves=5, start_=3):
    """Soft clouds, 0 to 1, from resized grains of chance."""
    g = np.random.default_rng(seed)
    out = np.zeros((n, n))
    amp = 1.0
    for o in range(octaves):
        k = start_ * 2 ** o
        out += amp * np.asarray(Image.fromarray(g.random((k, k)).astype('float32')).resize((n, n), Image.BICUBIC))
        amp *= 0.55
    return (out - out.min()) / (out.max() - out.min())


def voidfox_effects():
    n = 340
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    rr, aa = np.hypot(x, y), np.arctan2(y, x)
    a, b = cloud_noise(n, 5), cloud_noise(n, 9)
    # a nebula she sits in front of: two arms, violet into rose and blue, and stars
    arms = 0.5 + 0.5 * np.cos(aa * 2 - rr * 5.4 + (a - 0.5) * 3)
    k = np.clip(1 - rr, 0, 1) ** 0.9 * (0.30 + 0.9 * arms * a + 0.35 * b)
    k = np.clip(k * 1.25, 0, 1)
    mix = np.clip((b - 0.25) * 1.8, 0, 1)[..., None]
    col = rgb('#5A2AE8') * (1 - mix) + rgb('#A83CF4') * mix
    mix2 = np.clip((a - 0.5) * 2.4, 0, 1)[..., None]
    col = col * (1 - mix2) + rgb('#48C8FF') * mix2
    img = Image.fromarray(np.dstack([col, k * 215]).astype('uint8'), 'RGBA')
    rnd = random.Random(4)
    spots = []
    for i in range(46):
        q, r_ = rnd.uniform(0, math.tau), rnd.uniform(0.25, 0.9)
        spots.append((0.5 + 0.5 * r_ * math.cos(q), 0.5 + 0.5 * r_ * math.sin(q), rnd.choice((0.012, 0.016, 0.022, 0.034))))
    img.alpha_composite(Q.twinkle(n, spots, (255, 255, 255), (200, 190, 255)))
    B.painted('voidfox_halo', img, Q.about(0, -58, 196, 196), (0, -58), 70)
    # the nova: a ring of nine colours with nine rays
    q9 = ((aa + math.pi / 2) / math.tau % 1) * 9
    i0 = np.floor(q9).astype(int) % 9
    f_ = (q9 - np.floor(q9))[..., None]
    f_ = f_ * f_ * (3 - 2 * f_)
    hue = np.array([rgb(c) for c in HUES])
    col = hue[i0] * (1 - f_) + hue[(i0 + 1) % 9] * f_
    ray = (0.5 + 0.5 * np.cos(q9 * math.tau)) ** 7
    ring = np.exp(-((rr - 0.70) / 0.035) ** 2) + 0.4 * np.exp(-((rr - 0.70) / 0.10) ** 2)
    beams = ray * np.clip(1 - rr, 0, 1) ** 0.6 * np.clip(rr * 5, 0, 1)
    k = np.clip(ring + beams * 0.95, 0, 1)
    white = np.clip(np.exp(-((rr - 0.70) / 0.014) ** 2) * 0.85 + ray ** 3 * np.clip(1 - rr * 1.5, 0, 1), 0, 1)[..., None]
    B.painted('voidfox_glownova', Image.fromarray(np.dstack([col * (1 - white) + 255 * white, k * 240]).astype('uint8'), 'RGBA'), Q.about(0, -52, 200, 200), (0, -52), 70)
    B.painted('voidfox_starsglint', Q.twinkle(96, ((0.5, 0.5, 0.5),), (255, 255, 255), (190, 170, 255)), Q.about(0, -50, 30, 30), (0, -50), 66)

    def nine():
        for i in range(9):
            loose_gem(i, 7.2, seed=i + 3, at=((i % 3 - 1) * 18, 0, (1 - i // 3) * 18 + 1), rot=(14, 0, 9))
    alone('voidfox_gems', nine, px=4.2, exact=(54, 54), line=1.2)
    # the hole in the sky they fall into
    m = 300
    y, x = np.mgrid[0:m, 0:m] / (m - 1) * 2 - 1
    rr, aa = np.hypot(x, y), np.arctan2(y, x)
    q9 = ((aa + math.pi / 2) / math.tau % 1) * 9
    i0, f_ = np.floor(q9).astype(int) % 9, (q9 - np.floor(q9))[..., None]
    col = hue[i0] * (1 - f_) + hue[(i0 + 1) % 9] * f_
    d = rr - 0.62
    lit = np.where(d > 0, np.clip(1 - d / 0.36, 0, 1) ** 2.4 * (0.75 + 0.25 * np.cos(aa * 5 + 1)), 0)
    core = np.exp(-(d / 0.022) ** 2)[..., None]
    inside = np.clip((0.625 - rr) / 0.02, 0, 1)
    out = (col * (1 - core) + 255 * core) * (1 - inside[..., None]) + rgb('#05031A') * inside[..., None]
    B.save(Image.fromarray(np.dstack([out, np.maximum(np.maximum(lit, core[..., 0]), inside) * 255]).astype('uint8'), 'RGBA'), 'buddyhatch/voidfox_void', 74)
    B.note('voidfox_void', [-60, -60, 120, 120])


def effects():
    which = sys.argv[2]
    if which == 'voidfox':
        voidfox_effects()
    if which == 'phoenixpup':
        alone('phoenixpup_plume', lambda: feather([(-13, 0, -5), (-3, -1, -3), (6, -1, 1), (14, 0, 8)], 4.8, EMBER, K.vcol(rough=0.34, coat=0.5, emit=0.45, rim='#FFE9A0'), brass(0.1, 0.2), n=70, m=21, point=0.8, edge='#FFE27A'), px=5, at=(0, -60), joint=(0, -60))
        B.painted('phoenixpup_halo', rays(260, ((255, 226, 130), (255, 96, 20)), 9, inner=0.45, top=205), Q.about(-2, -62, 184, 184), (0, -54), 62)
        for k, spots in (('starsA', ((0.3, 0.8, 0.16), (0.7, 0.62, 0.11), (0.42, 0.36, 0.09), (0.66, 0.16, 0.07))), ('starsB', ((0.68, 0.82, 0.13), (0.28, 0.55, 0.12), (0.6, 0.33, 0.1), (0.36, 0.12, 0.06)))):
            B.painted(f'phoenixpup_{k}', Q.twinkle(140, spots, (255, 250, 210), (255, 138, 30)), Q.about(0, -30, 44, 60), (0, -30), 66)
        n = 300
        y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
        rr, aa = np.hypot(x, y), np.arctan2(y, x)
        wob = 0.80 + 0.035 * np.sin(aa * 9) + 0.02 * np.sin(aa * 17 + 1)
        d = rr - wob
        k = np.where(d > 0, np.clip(1 - d / (0.09 + 0.07 * (0.5 + 0.5 * np.sin(aa * 13 + 2))), 0, 1), np.clip(1 + d / 0.09, 0, 1)) ** 1.3
        c = np.array((255, 92, 14)) * (1 - k[..., None]) + np.array((255, 244, 190)) * k[..., None]
        B.painted('phoenixpup_glowring', Image.fromarray(np.dstack([c, k * 245]).astype('uint8'), 'RGBA'), Q.about(0, -8, 124, 34), (0, -8), 66)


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
