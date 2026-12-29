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


# ---------------------------------------------------------------- the floating isle
SEAS = ('#0A1E6E', '#1448B8', '#1E86E0', '#2EB4EC', '#9CF0FF')
BLOSSOM = ('#E8488E', '#FF7CB4', '#FFB0D2', '#FFE0EE')


def shell_centres():
    out = []
    for el, n, k in ((20, 13, 0.5), (47, 10, 0), (74, 6, 0.5)):
        for i in range(n):
            a, e = math.tau * (i + k) / n - math.pi / 2, math.radians(el)
            out.append((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))
    return np.array(out)


def carapace():
    """Every plate a sea, set in gold: rings of light from the deep to the shore."""
    pts = shell_centres()
    cols = [rig.linear(c) for c in SEAS]
    goldc, dark = rig.linear('#FFC23A'), rig.linear('#7A3A08')

    def fn(u, v):
        a, e = math.tau * v, math.radians(-6 + 94 * u)
        d = np.array((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))
        q = np.sort(np.arccos(np.clip(pts @ d, -1, 1)))
        edge = q[1] - q[0]
        up = min(1, max(0, (edge - 0.035) / 0.10))
        up = up * up * (3 - 2 * up)
        ring = 0.5 + 0.5 * math.cos(edge * 34)
        k = 1 + 0.075 * up + 0.012 * ring * up
        p = (55 * k * d[0], 12 + 38 * k * d[1], 46 + 37 * k * d[2])
        if edge < 0.045:
            return p, Q.mix3(goldc, dark, 0.0 if edge > 0.012 else 0.35)
        x = min(3.999, max(0, (edge - 0.045) / 0.42 * 4))
        c = Q.mix3(cols[int(x)], cols[int(x) + 1], x % 1)
        return p, Q.mix3(c, cols[4], 0.45 * ring ** 6 * min(1, edge * 6))
    K.surface(80, 300, fn, K.vcol(rough=0.12, metal_=0.35, coat=1.0, emit=0.22, rim='#BFF4FF'))


def isle_edge(a, seed=0.0):
    return 1 + 0.07 * math.sin(3 * a + 1 + seed) + 0.05 * math.sin(5 * a + 0.4 + seed * 2) + 0.03 * math.sin(9 * a + seed)


def land(cx, cy, z, rx, ry, high, deep, taper, gs, seed=0.0, hill=0.0, n=110):
    """A piece of ground: strata below, grass that hangs over the edge."""
    tones = [rig.linear(c) for c in ('#8A4A2A', '#E0A060', '#B8683C', '#FFD8A0', '#C47C48', '#F0B878', '#7A3E2A')]

    def cliff(u, v):
        a = math.tau * v
        rib = 0.05 * abs(math.sin(a * 11 + seed)) + 0.04 * abs(math.sin(a * 6.5 + 2))
        k = isle_edge(a, seed) * (taper + (1 - taper) * u ** 0.6) * (0.92 + rib)
        x = u * 7 + 0.5 * math.sin(a * 3 + seed) + 0.2 * math.sin(a * 13)
        return (cx + rx * k * math.cos(a), cy + ry * k * math.sin(a), z - deep * (1 - u) * (1 + 0.16 * math.sin(a * 7 + seed) * (1 - u))), tones[int(x) % 7]
    K.surface(22, n, cliff, K.vcol(rough=0.6, coat=0.25, emit=0.08))

    def turf(u, v):
        a = math.tau * v
        hang = max(0, 1 - u * 9)
        tongue = 2.2 + 1.7 * math.sin(a * 13 + seed) + 1.2 * math.sin(a * 21 + 2)
        r = isle_edge(a, seed) * (1 - u) ** 0.8 * (1.05 - 0.03 * hang)
        up = high * (1 - (1 - u) ** 2) + hill * max(0, u - 0.4) + 1.5 * min(1, u * 14)
        bump = 0.35 * math.sin(a * 17 + u * 20) * math.sin(u * 23 + a * 5)
        c = Q.mix3(rig.linear('#3E9A2C'), rig.linear('#B8EC54'), min(1, 0.25 + 0.5 * u + 0.25 * math.sin(a * 5 + u * 9) + (0.35 if u < 0.09 else 0)))
        return (cx + rx * r * math.cos(a), cy + ry * r * math.sin(a), z + up + bump - max(0, tongue) * hang), c
    K.surface(34, n * 2, turf, L.bumped(K.vcol(rough=0.75, coat=0.1, emit=0.10), 'pebble', 0.3, 0.6))


def blossom(at, h, seed=1, tones=BLOSSOM, r=1.0):
    x, y, z = at
    rnd = random.Random(seed)
    bark = worked('#3A1C14', '#7A4430', '#B8785A', rough=0.6, coat=0.2, grain='z')
    K.loft([(x, y, z - 1), (x - 1.6, y, z + h * 0.25), (x + 1, y, z + h * 0.5), (x, y, z + h * 0.75)], [h * 0.09, h * 0.06, h * 0.05, h * 0.03], [h * 0.09, h * 0.06, h * 0.05, h * 0.03], bark, n=14, sides=12)
    mats = [rig.material('b', c, rough=0.6, emit=c, emit_strength=0.16) for c in tones]
    for cx, cz, cr in ((-0.30, 0.62, 0.25), (0.30, 0.66, 0.24), (0.0, 0.86, 0.27), (-0.12, 0.60, 0.22), (0.16, 0.56, 0.2)):
        ball(cr * h * r, mats[0], at=(x + cx * h * r, y + 1, z + cz * h), scale=(1, 0.8, 0.8), detail=3)
        for i in range(34):
            a, e = rnd.uniform(0, math.tau), math.asin(rnd.uniform(-0.6, 1))
            q = cr * h * 0.98
            px, py, pz = math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)
            t = min(3, max(0, int(1.4 + 1.6 * pz + rnd.uniform(-0.8, 0.9))))
            ball(h * rnd.uniform(0.045, 0.075), mats[t], at=(x + cx * h * r + q * px * r, y + 1 + q * py * 0.8, z + cz * h + q * pz * 0.8), detail=2)


def cypress(at, h, seed=1):
    g = [worked('#123A20', c, l, l, rough=0.8, coat=0, relief='pebble', strength=0.4, wear=0.3, dirt=0.5) for c, l in (('#2A7A3E', '#6CC45A'),)][0]
    x, y, z = at
    K.loft([(x, y, z), (x, y, z + h * 0.18), (x, y, z + h * 0.5), (x, y, z + h)], [h * 0.07, h * 0.17, h * 0.15, 0.2], [h * 0.07, h * 0.17, h * 0.15, 0.2], g, n=26, sides=22,
           cross=lambda u, a: (1 + 0.10 * math.sin(a * 5 + u * 22 + seed),) * 2)


def tholos(gold, pale):
    """A round temple of white marble with a dome of gold; its light is always on. Round 0,0,0, about 36 high."""
    marble = worked('#8A7AB0', '#D8CCD8', '#F0E8EC', '#FFFFFF', rough=0.45, coat=0.3, wear=0.2, dirt=0.6, soot='#6A5AA0')
    warm = L.ember_glow('#FFC24A', '#E8620E', 0.8)
    for i, (r, z) in enumerate(((19, 0), (17, 2), (15, 4))):
        cyl(r, 2.2, marble, at=(0, 0, z + 1.1), bevel=0.4)
    cyl(8.2, 14, warm, at=(0, 0, 12.6))
    for i in range(10):
        a = math.tau * (i + 0.5) / 10 - math.pi / 2
        x, y = 12 * math.cos(a), 12 * math.sin(a)
        smooth_lathe([(2.1, 0), (2.2, 0.8), (1.5, 1.6), (1.55, 6), (1.3, 12), (2.0, 13), (2.3, 13.8), (2.3, 14.4)], marble, at=(x, y, 5.6))
        torus(1.75, 0.35, pale, at=(x, y, 18.3))
    cyl(14.6, 2.0, marble, at=(0, 0, 20.8), bevel=0.4)
    torus(14.6, 0.75, gold, at=(0, 0, 22))
    for i in range(14):
        a = math.tau * i / 14
        ball(1.0, pale, at=(14.9 * math.cos(a), 14.9 * math.sin(a), 20.6), detail=3)
    K.surface(26, 144, lambda u, v: ((lambda a, e, k: (12.8 * k * math.cos(e) ** 0.8 * math.cos(a), 12.8 * k * math.cos(e) ** 0.8 * math.sin(a), 22 + 12.5 * math.sin(e)))
                                     (math.tau * v, math.pi / 2 * u, 1 - 0.055 * abs(math.sin(6 * math.tau * v)) ** 0.5 * (1 - u)), None), gold)
    for i in range(12):
        a = math.tau * i / 12
        tube([(13.0 * math.cos(e) ** 0.8 * math.cos(a), 13.0 * math.cos(e) ** 0.8 * math.sin(a), 22 + 12.7 * math.sin(e)) for e in (math.pi / 2 * k / 7 for k in range(8))], 0.42, pale)
    smooth_lathe([(2.6, 0), (3.0, 1), (1.4, 2), (1.0, 3.4), (2.0, 4.6), (1.0, 5.8), (0.3, 7), (0.1, 11)], pale, at=(0, 0, 34))
    ball(2.1, rig.gem('top', '#38E8F0', glow=0.9), at=(0, 0, 38.8), detail=3)


def isle_skin():
    return worked('#0C5A62', '#28B49C', '#74E8C4', '#D8FFE8', rough=0.34, coat=0.7, wear=0.35, dirt=0.35, soot='#0A3A52')


def scales(where, seed=1):
    """Plates of a deeper green with a pale rim: (x, y, z, radius, turn to the side)."""
    deep = worked('#06404E', '#127C84', '#3CC4AC', '#B8FFE8', rough=0.2, coat=0.9, wear=0.5, dirt=0.3, soot='#062C3E')
    for i, (x, y, z, r, q) in enumerate(where):
        ball(1, deep, at=(x, y, z), scale=(r, r * 0.42, r * 0.86), rot=(0, 0, q), detail=4)


def paw(s, at, r, skin, cream, gold, pale, hue):
    """A stout foot with three nails, a cuff of gold above it."""
    x, y, z = at
    ball(1, skin, at=(x, y, z + r * 0.46), scale=(r, r * 1.12, r * 0.58), detail=5)
    for k in (-1, 0, 1):
        K.loft([(x + k * r * 0.52, y - r * 0.86 + abs(k) * r * 0.16, z + r * 0.40), (x + k * r * 0.60, y - r * 1.22 + abs(k) * r * 0.2, z + r * 0.12)], [r * 0.23, r * 0.12], [r * 0.22, r * 0.08], cream, n=10, sides=14)


def worldturtle():
    f = start(13)
    fc = Face()
    gold, pale = brass(0.13, 0.4), brass(0.09, 0.2)
    skin = isle_skin()
    cream = worked('#C88E5A', '#FFE9BE', '#FFF8E4', '#FFFFFF', rough=0.4, coat=0.5, wear=0.2, dirt=0.35, soot='#9A5A3A')
    puffy = rig.material('cloud', '#F4F2FF', rough=0.9, emit='#B8B4F0', emit_strength=0.14)
    sea = K.fresnel('#2A9CF0', '#D8FFFF', emit=0.45, rough=0.08, metal_=0.0, blend=0.5, mid='#6CD8FF')
    foam = rig.material('foam', '#FFFFFF', rough=0.5, emit='#D8F6FF', emit_strength=0.45)
    gs = None

    for n in ('sunB', 'sunF', 'sunS', 'moonB', 'moonF'):
        with f.part(n, (0, 0, 104), flat=True):
            y = 40 if n.endswith('B') else -40
            if n.startswith('sun'):
                ball(6.0, rig.material('sun', '#FFE27A', rough=0.3, coat=0.6, emit='#FFC02E', emit_strength=1.0), at=(0, y, 104))
                for i in range(12):
                    a = math.tau * i / 12
                    l_ = 12.6 if i % 2 == 0 else 10.2
                    K.loft([(6.6 * math.cos(a), y, 104 + 6.6 * math.sin(a)), (l_ * math.cos(a), y, 104 + l_ * math.sin(a))], [1.7, 0.2], [1.1, 0.2], pale, n=8, sides=10)
                torus(6.7, 0.7, gold, at=(0, y - 1, 104), rot=(90, 0, 0))
            else:
                m = rig.material('moon', '#E8F6FF', rough=0.25, coat=0.8, emit='#8FC8FF', emit_strength=0.7)
                extrude(soft([(5.4 * math.cos(q), 5.4 * math.sin(q)) for q in np.linspace(0.9, math.tau - 0.9, 26)] + [(2.6 + 4.2 * math.cos(q), 4.2 * math.sin(q)) for q in np.linspace(math.tau - 1.45, 1.45, 18)], 1), 2.4, m, at=(0, y, 104), rot=(0, 24, 0), bevel=0.7)
                ball(0.9, pale, at=(3.0, y, 104), detail=3)
    for s, n in ((-1, 'legL'), (1, 'legR')):
        with f.part(n, (s * 42, 14, 30)):
            K.loft([(s * 38, 14, 34), (s * 45, 12, 20), (s * 47, 9, 6)], [12, 11.5, 10.5], [12, 11, 10], skin, n=20, sides=24)
            paw(s, (s * 47.4, 5, 0), 11.6, skin, cream, gold, pale, 0)
    with f.part('body', (0, 6, 20)):
        # belly, shell, and the great ring with the stones of the places
        ball(1, cream, at=(0, 6, 31), scale=(43, 30, 20))
        for z, k in ((22, 0.92), (29, 1.0)):
            tube([(43.4 * k * math.sin(q), 6 - 30.4 * k * math.cos(q), z) for q in np.linspace(-1.3, 1.3, 26)], 0.7, gold)
        carapace()

        def rim_at(q, k=1.0, z=0.0):
            return (61 * k * math.sin(q), 12 - 43.5 * k * math.cos(q), 45.5 + z + 2.4 * math.cos(q * 9) * 0.35)
        K.surface(120, 26, lambda u, v: ((lambda q, b: (lambda p: (p[0], p[1], p[2] + 5.6 * math.sin(b)))(rim_at(q, 1 + 0.062 * math.cos(b) + 0.004 * math.cos(q * 36))))(math.tau * u, math.tau * v), None), gold)
        for z in (5.4, -5.2):
            tube([rim_at(q, 1.012, z) for q in np.linspace(-math.pi, math.pi, 120)], 0.95, pale)
        for i, q in enumerate((-84, -66, -49, -33, 33, 49, 66, 84)):
            r = math.radians(q)
            stone_(4.0, 4.0, i, rim_at(r, 1.062, 0), rot=(0, 0, math.degrees(math.atan2(math.sin(r) * 43.5, math.cos(r) * 61))), bezel=pale, seed=i + 3, sides=8, height=0.7)
        for q in np.arange(-75, 76, 17):
            if abs(q) > 34:
                ball(1.3, pale, at=rim_at(math.radians(q), 1.07), detail=3)
    with f.part('isle', (0, 10, 78)):
        land(0, 8, 84, 40, 27, 3.0, 11, 0.80, gs, hill=4)
        # the river, from the temple's steps to the edge
        K.loft([(10, -8, 90.6), (19, -11, 89.0), (27, -15.4, 87.6), (32.4, -19.4, 86.4)], [2.4, 3.4, 4.4, 5.4], [0.7, 0.7, 0.8, 0.9], sea, n=24, normal=(0, 0, 1))
        for x, y, z, r in ((13, -13.6, 88.0, 2.2), (24, -8.0, 88.8, 1.9), (25.4, -20, 85.8, 2.4), (-6, -17.6, 86.8, 1.8)):
            hewn(r * 1.4, r, r * 1.2, slate_(), at=(x, y, z), n=12, seed=int(x + 30), rough=0.06, bevel=0.5)
        # a path of marble plates
        for i, (x, y, z) in enumerate(((-1, -12.4, 88.6), (-4, -15.6, 87.6), (-9.4, -17.6, 86.6))):
            ball(1, cream, at=(x, y, z), scale=(3.4 - i * 0.2, 1.8, 0.7), detail=3)
        rnd = random.Random(7)
        for i in range(30):
            q = rnd.uniform(-2.7, -0.4)
            k = rnd.uniform(0.62, 0.95)
            x, y = 40 * k * math.cos(q), 8 + 27 * k * math.sin(q)
            if 6 < x < 36:
                continue
            c = rnd.choice(('#FFFFFF', '#FFD24A', '#FF6A9C', '#FF5A4A', '#C88CFF'))
            ball(rnd.uniform(0.8, 1.2), rig.material('fl', c, rough=0.5, emit=c, emit_strength=0.15), at=(x, y, 87.2 + 2.4 * (1 - k)), detail=2)
        cypress((28, 10, 87), 23, 2)
        cypress((21, 15, 88), 29, 5)
        cypress((-17, 16, 88), 26, 3)
        ball(1, worked('#1E4A20', '#4C9A34', '#A4DC54', rough=0.8, coat=0, relief='pebble', strength=0.4), at=(34, -2, 88.4), scale=(5, 4.4, 4.4), detail=4)
    with f.part('temple', (1, 2, 90)):
        g = L.group(L.collect(lambda: tholos(gold, pale)), at=(1, 3, 89))
        g.scale = (1.0,) * 3
    with f.part('tree', (-25, -4, 86)):
        blossom((-26, -6, 86), 25, 3)
    with f.part('fall', (34, -30, 84), flat=False):
        # over the edge, over the ring, down into the clouds
        path = [(31, -19, 86.6), (36.4, -23.0, 85.8), (41.4, -28, 79), (44.0, -33.4, 63), (45.6, -36.0, 46), (46.4, -37, 26), (46.8, -37, 9)]
        K.loft(path, [4.6, 4.9, 4.6, 4.5, 5.0, 5.5, 6.2], [0.8, 1.2, 1.6, 1.7, 1.8, 1.9, 2.0], sea, n=60, sides=40, cross=lambda u, a: (1 + 0.06 * math.sin(a * 7 + u * 9),) * 2)
        rnd = random.Random(5)
        for i in range(17):
            # threads of white water, each of its own length
            x, a, b = rnd.uniform(-4.4, 4.4), rnd.uniform(0, 4.4), rnd.uniform(1.0, 2.6)
            pts = [tuple(q) for q in K.spline(path, 61)][int(a * 10):int(min(6, a + b) * 10) + 1:3]
            if len(pts) > 2:
                tube([(px + x * (0.95 + 0.08 * k / 6) + 0.3 * math.sin(k * 1.3 + i), py - 1.9 + abs(x) * 0.12, pz) for k, (px, py, pz) in enumerate(pts)], rnd.uniform(0.35, 0.8), foam,
                     radii=[0.2] + [1.0] * (len(pts) - 2) + [0.2])
        for i in range(16):
            # it breaks on the ring
            a = math.tau * i / 16
            ball(rnd.uniform(0.9, 1.9), foam, at=(44.8 + 7.0 * math.cos(a), -37.6, 50.6 + 1.8 * math.sin(a)), detail=2)
    with f.part('spray', (50, -40, 8), flat=False):
        Q.cloud(puffy, ((40, -36, 5, 3.6), (45, -39, 7.4, 5), (52, -39, 7.6, 5.4), (59, -36, 6, 4.6), (65, -34, 4.4, 3.2), (50, -42, 4, 4.4)))
    for s, n in ((-1, 'armL'), (1, 'armR')):
        with f.part(n, (s * 29, -14, 34)):
            K.loft([(s * 24, -10, 38), (s * 30, -19, 26), (s * 32, -25, 8)], [13, 12.5, 11.5], [13, 12, 11], skin, n=24, sides=28)
            paw(s, (s * 32.4, -29, 0), 13, skin, cream, gold, pale, 0)
            torus(1, 0.13, gold, at=(s * 31.4, -23.8, 14.4), rot=(-10, s * -6, 0), scale=(13.2, 12.6, 14))
            for z in (12.6, 16.2):
                torus(1, 0.06, pale, at=(s * 31.6 - s * (z - 14) * 0.12, -24 + (z - 14) * 0.3, z), rot=(-10, s * -6, 0), scale=(13.4, 12.8, 14))
            stone_(3.2, 3.8, 4 if s < 0 else 2, (s * 32.0, -37.4, 13.6), bezel=pale, seed=9 + s)
            scales([(s * 24.5, -31.0, 27.0, 3.2, s * -14), (s * 38.4, -28.0, 24.4, 3.0, s * 40), (s * 41.4, -22.0, 29.6, 3.0, s * 56), (s * 39.6, -28.6, 18.6 + 1, 2.2, s * 40)], 5 + s)
            for x, z, r in ((-5, 24.5, 2.2), (0.5, 26.4, 2.8), (6, 25, 2.0)):
                ball(1, pale, at=(s * 30 + x, -30.4 + abs(x) * 0.3, z), scale=(r, 0.9, r * 0.8), detail=3)
    H = dict(at=(1, -31, 45), rot=(3, 0, 0))

    def head():
        iris = K.fresnel('#0A6AD8', '#B8FFF0', emit=0.6, rough=0.05, metal_=0.0, blend=0.6, mid='#22C4E8')
        ball(1, skin, at=(0, 2, 2), scale=(28.5, 22, 21.5))
        ball(1, skin, at=(0, -2, -7), scale=(27, 20, 13.5))
        # a broad, pale beak
        ball(1, cream, at=(0, -8.4, -9.6), scale=(19.5, 15, 9.6))
        for s in (-1, 1):
            ball(1, cream, at=(s * 9, -9.6, -7.4), scale=(9.4, 13, 7.6))
            ball(1, fc.ink, at=(s * 2.6, -24.0, -3.4), scale=(0.95, 0.7, 0.7), detail=3)
        fc.smile(0, -23.4, -10.2, 7.4, 1.35)
        for s in (-1, 1):
            x, y, z, rx, rz = s * 13.4, -17.6, 3.4, 8.8, 10.4
            for o in (ball(1, fc.ink, at=(x, y + 1.6, z), scale=(rx + 1.1, 4, rz + 1.1), rot=(0, s * 6, 0)), ball(1, fc.white, at=(x, y + 0.5, z), scale=(rx, 4, rz), rot=(0, s * 6, 0)),
                      ball(1, iris, at=(x - s * 0.8, y - 1.8, z - 0.2), scale=(rx * 0.88, 2.6, rz * 0.9)), ball(1, rig.material('pupil', '#06203E', rough=0.05, coat=1), at=(x - s * 0.8, y - 3.5, z), scale=(rx * 0.54, 1.9, rz * 0.6)),
                      ball(rx * 0.29, fc.spark, at=(x - s * 0.8 - rx * 0.3, y - 5.8, z + rz * 0.36), detail=3), ball(rx * 0.13, fc.spark, at=(x - s * 0.8 + rx * 0.3, y - 5.4, z - rz * 0.32), detail=3)):
                o['open'] = True
            # brows of gold, a blush, three golden scales on each temple
            K.loft([(s * 5.6, -18.6, 15.2), (s * 13, -18.0, 17.8), (s * 21.4, -12.4, 15.6)], [1.0, 2.2, 0.5], [0.8, 1.3, 0.5], pale, n=20, sides=14, normal=(0, -1, 0))
            ball(1, rig.material('blush', '#FF7A7A', rough=0.6, emit='#FF6A6A', emit_strength=0.25), at=(s * 21.6, -13.6, -6.4), scale=(4.0, 1.8, 2.5), rot=(0, 0, s * 38), detail=4)
            for x_, y_, z_, r in ((25.6, -9.4, 6.4, 1.7), (27.0, -6.6, 1.6, 1.4), (24.8, -8.4, 11.2, 1.4)):
                ball(1, pale, at=(s * x_, y_, z_), scale=(r, 1.0, r), detail=3)
        for s in (-1, 1):
            scales([(s * 10.6, -10.4, 20.6, 3.4, s * 22), (s * 17.2, -8.0, 18.2, 2.8, s * 40), (s * 7.4, -4.0, 23.6, 3.0, s * 12), (s * 14.4, -2.0, 21.8, 3.0, s * 30), (s * 27.6, -3.0, -4.4, 2.6, s * 70), (s * 26.0, -7.4, -9.0, 2.0, s * 60)], 20 + s)
        # the ninth place, on his brow
        for i in range(7):
            q = math.radians(-66 + 22 * i)
            l_ = 8.6 - abs(i - 3) * 1.3
            K.loft([(3.4 * math.sin(q), -17.0, 18.0 + 3.4 * math.cos(q)), ((3 + l_) * math.sin(q), -14.0 + 1.3 * abs(i - 3) * 0.5, 18.0 + (3 + l_) * math.cos(q))], [1.9, 0.3], [1.0, 0.4], pale, n=12, sides=12)
        stone_(4.6, 5.2, 8, (0, -18.4, 17.0), rot=(-32, 0, 0), bezel=pale, seed=12, sides=9, height=0.7)
    with f.part('head', (1, -14, 36)):
        L.group(L.collect(head), **H)
    with f.part('lids', (1, -46, 62)):
        L.group(L.collect(lambda: [fc.lid(s * 13.4, -17.6, 3.4, 8.8, 10.4, skin, fc.ink, w=1.9) for s in (-1, 1)]), **H)
    with f.part('grin', (1, -56, 34)):
        L.group(L.collect(lambda: fc.grin(0, -23.8, -11.0, 7.2, 6.0)), **H)
    for n, x, z, seed in (('isleA', -63, 95, 1.0), ('isleB', 64, 107, 2.4)):
        with f.part(n, (x, 0, z), flat=True):
            land(x, 0, z, 10.5, 9, 1.4, 14, 0.12, gs, seed=seed, n=44)
            if n == 'isleA':
                cypress((x + 3, 1, z + 1.6), 13, 2)
                cypress((x - 3.6, 0, z + 1.4), 9, 4)
            else:
                blossom((x, 0, z + 1), 14, 6)
    with f.part('cloudB', (-60, -20, 8), flat=False):
        Q.cloud(puffy, ((-72, -20, 4.6, 3.4), (-66, -20, 6.4, 5), (-58, -22, 7.4, 5.8), (-50, -22, 6, 4.8)))
    with f.part('outfit', (0, -20, 30)):
        silk = enamel('#D83A5A', '#6A0E2A', '#FF9AA8', 0.24)
        K.loft([(-27, -14, 40), (-22, -34, 27), (1, -42, 22), (24, -34, 27), (29, -14, 40)], [2, 3.4, 3.8, 3.4, 2], [1.4, 2.2, 2.4, 2.2, 1.4], silk, n=44, normal=(0, 0, 1), cross=lambda u, a: (1 + 0.12 * math.sin(a * 3 + u * 26),) * 2)
        stone_(3.6, 3.6, 2, (1, -45, 21.6), bezel=pale, seed=3)
    for i, q in enumerate((-84, -66, -49, -33, 33, 49, 66, 84)):
        r = math.radians(q)
        f.point(f'g{i + 1 if i < 4 else i + 2}', (64.8 * math.sin(r), 12 - 46.2 * math.cos(r), 46))
    f.point('g5', (1, -50, 63))
    f.point('tip', (72, 0, 28), flat=True)
    return f


def slate_():
    return worked('#6A7088', '#B0B8CC', '#E8EEF8', '#FFFFFF', rough=0.5, coat=0.3, wear=0.6, dirt=0.5, scale=0.6)


def hatch_worldturtle(which):
    if which == 'sea':
        puffy = rig.material('cloud', '#8F9AE0', rough=0.95, emit='#7A6AD8', emit_strength=0.10)
        rnd = random.Random(3)
        for row_, (z, r0) in enumerate(((9, 9), (0, 10), (-9, 9))):
            for i in range(9):
                x = -60 + 15 * i + (7 if row_ == 1 else 0) + rnd.uniform(-2, 2)
                if abs(x) < 66:
                    k = 1 - 0.45 * (abs(x) / 66) ** 3
                    ball(r0 * k * rnd.uniform(0.85, 1.2), puffy, at=(x, -8 * row_, z * k + rnd.uniform(-1.5, 1.5)), scale=(1.25, 0.9, 0.9), detail=4)
        return
    # two eyes, each as large as a lake, under the clouds
    fc = Face()
    iris = K.fresnel('#0A9AE8', '#D8FFF0', emit=1.0, rough=0.05, metal_=0.0, blend=0.6, mid='#3CE8E0')
    for s in (-1, 1):
        ball(1, fc.white, at=(s * 21, 0, 0), scale=(13.4, 4, 15.6), rot=(0, s * 6, 0))
        ball(1, iris, at=(s * 21 - s, -2.6, -0.2), scale=(12.0, 2.6, 14.2))
        ball(1, rig.material('pupil', '#06203E', rough=0.05, coat=1), at=(s * 21 - s, -4.4, 0), scale=(7.2, 1.9, 9.4))
        ball(3.8, fc.spark, at=(s * 21 - 4.6, -7, 5.6), detail=3)
        ball(1.7, fc.spark, at=(s * 21 + 3.6, -6.6, -5), detail=3)


def worldturtle_effects():
    # dawn behind him: gold in the middle, rose, then the blue of the morning, with broad beams
    n = 340
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    rr, aa = np.hypot(x, y), np.arctan2(y, x)
    beam = (0.5 + 0.5 * np.cos(aa * 18)) ** 1.5
    k = np.clip(1 - rr, 0, 1) ** 1.05 * (0.62 + 0.55 * beam * np.clip(rr * 2.2, 0, 1))
    m1, m2 = np.clip(rr / 0.45, 0, 1)[..., None], np.clip((rr - 0.42) / 0.4, 0, 1)[..., None]
    col = (rgb('#FFF0A8') * (1 - m1) + rgb('#FFB45A') * m1) * (1 - m2) + rgb('#FF7AA8') * m2
    B.painted('worldturtle_halo', Image.fromarray(np.dstack([col, np.clip(k * 1.15, 0, 1) * 215]).astype('uint8'), 'RGBA'), Q.about(0, -74, 196, 196), (0, -74), 70)
    # a rainbow from one side of the isle to the other
    n = 380
    y, x = np.mgrid[0:n // 2, 0:n] / (n - 1)
    x, y = x * 2 - 1, y * 2 - 1
    rr = np.hypot(x, y)
    band = np.clip((rr - 0.70) / 0.26, 0, 1)
    cs = [rgb(c) for c in ('#9A4CFF', '#3A7CFF', '#1ED8E8', '#4CE868', '#FFE84A', '#FF9A2A', '#FF3A5A')]
    q = band * 6
    i0 = np.clip(q.astype(int), 0, 5)
    fr = (q - i0)[..., None]
    fr = fr * fr * (3 - 2 * fr)
    arr = np.array(cs)
    col = arr[i0] * (1 - fr) + arr[i0 + 1] * fr
    edge = np.clip((rr - 0.70) / 0.05, 0, 1) * np.clip((0.96 - rr) / 0.05, 0, 1) * np.clip(-y / 0.30, 0, 1)
    shine = (np.exp(-((band - 0.72) / 0.07) ** 2) * 0.45)[..., None]
    B.painted('worldturtle_glowbow', Image.fromarray(np.dstack([col * (1 - shine) + 255 * shine, edge * 225]).astype('uint8'), 'RGBA'), [-84, -146, 168, 84], (0, -62), 70)
    B.painted('worldturtle_starsglint', Q.twinkle(96, ((0.5, 0.5, 0.5),), (255, 255, 240), (255, 206, 110)), Q.about(0, -50, 30, 30), (0, -50), 66)
    # petals in the wind
    from PIL import ImageDraw
    for name, seed in (('petalsA', 3), ('petalsB', 8)):
        rnd = random.Random(seed)
        img = Image.new('RGBA', (480, 320))
        for i in range(8):
            w, h = rnd.uniform(17, 27), rnd.uniform(9, 14)
            one = Image.new('RGBA', (80, 80))
            d = ImageDraw.Draw(one)
            d.ellipse((40 - w, 40 - h, 40 + w, 40 + h), fill='#C8306E')
            d.ellipse((42 - w, 42 - h, 38 + w, 38 + h), fill=rnd.choice(BLOSSOM[1:]))
            d.ellipse((40 - w * 0.5, 40 - h * 0.7, 40 + w * 0.5, 40 - h * 0.05), fill='#FFF0F6')
            one = one.rotate(rnd.uniform(0, 180), Image.BICUBIC)
            img.alpha_composite(one, (int((i + 0.5) / 8 * 400), int(rnd.uniform(0, 240))))
        B.painted(f'worldturtle_glow{name}', img.resize((240, 160), Image.LANCZOS), Q.about(-20, -100, 60, 40), (-20, -100), 66)
    # threads of white water that run down the fall
    for name, xs in (('fallA', (0.25, 0.62)), ('fallB', (0.45, 0.8))):
        y, x = np.mgrid[0:110, 0:44] / np.array([109, 43])[:, None, None]
        k = sum(np.exp(-((x - c) / (0.10 - 0.03 * i)) ** 2) * np.clip(np.sin(np.clip((y - 0.18 * i) / 0.82, 0, 1) * math.pi), 0, 1) ** 0.8 for i, c in enumerate(xs))
        B.painted(f'worldturtle_{name}', Image.fromarray(np.dstack([x * 0 + 255, x * 0 + 255, x * 0 + 255, np.clip(k, 0, 1) * 235]).astype('uint8'), 'RGBA'), Q.about(53.9, -55, 9, 24), (53.9, -55), 66)
    # rings of water, for the unlock scene and the blow
    n = 260
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    rr, aa = np.hypot(x, y), np.arctan2(y, x)
    crest = 0.80 + 0.03 * np.sin(aa * 9) + 0.02 * np.sin(aa * 14 + 1)
    d = rr - crest
    k = np.where(d > 0, np.clip(1 - d / 0.07, 0, 1), np.clip(1 + d / 0.22, 0, 1) ** 1.6)
    w = np.clip(1 - np.abs(d) / 0.05, 0, 1)[..., None]
    col = rgb('#38B8F8') * (1 - w) + 255 * w
    B.painted('worldturtle_glowwave', Image.fromarray(np.dstack([col, k * 240]).astype('uint8'), 'RGBA'), Q.about(0, -20, 100, 100), (0, -20), 66)


# ---------------------------------------------------------------- the crystal king
AMETHYST = ('#2A0A6E', '#5A1EC8', '#9A46FF', '#C88CFF', '#F4DCFF')
CARTGEMS = (0, 3, 4, 2, 7, 5, 1, 8)


def spar(l, r, at, rot=(0, 0, 0), tones=AMETHYST, seed=1, sides=6):
    """One cut crystal that grows along its own z."""
    def make():
        rnd = random.Random(seed)
        ring = [(math.cos(math.tau * (i + rnd.uniform(-0.18, 0.18)) / sides), math.sin(math.tau * (i + rnd.uniform(-0.18, 0.18)) / sides)) for i in range(sides)]
        tip = (r * rnd.uniform(-0.25, 0.25), r * rnd.uniform(-0.25, 0.25), l)
        rows = [(0.78, -l * 0.04), (1.0, l * 0.30), (0.92, l * 0.68), (0.0, l)]

        def fn(u, v):
            i, j = round(u * 3), round(v * sides) % sides
            k, z = rows[i]
            if i == 3:
                return tip, None
            z += l * 0.09 * math.sin(j * 2.1 + seed) * (i > 0)
            return (r * k * ring[j][0], r * k * ring[j][1], z), None
        o = K.surface(4, sides, fn, ruby(), smooth=False)
        deepcut(o, tones, ((0, 0, 0), (0, 0, l)), seed, sparkle=0.05)
    L.group(L.collect(make), at=at, rot=rot)


def geode(r, at, rot=(0, 0, 0), seed=1, crystals=True, deep=0.8, tones=AMETHYST, long=0.42):
    """Half a stone, open towards the viewer: rough outside, bands of agate, and a cave of amethyst."""
    stone = [rig.linear(c) for c in ('#4A4258', '#7E748E', '#A89CB4')]
    bands = [rig.linear(c) for c in ('#F0C24A', '#FFF4E0', '#8C6CE0', '#E8DCFF', '#5A2CB8', '#F6ECFF')]
    dark = rig.linear('#2A0A5A')

    def make():
        def lump(a, s=0.0):
            return 1 + 0.05 * math.sin(3 * a + seed) + 0.035 * math.sin(7 * a + 2 * seed + s) + 0.02 * math.sin(13 * a + s)

        def fn(u, v):
            a = math.tau * v
            k = lump(a)
            if u < 0.5:
                q = u / 0.5 * math.pi / 2
                n = 1 + 0.05 * math.sin(a * 9 + q * 7 + seed) * math.sin(q * 11 + a * 3)
                c = Q.mix3(stone[0], stone[2], 0.5 + 0.5 * math.sin(a * 11 + q * 9 + seed) * math.sin(q * 6 + a * 4))
                return (r * k * n * math.sin(q) * math.cos(a), r * deep * math.cos(q) * n, r * k * n * math.sin(q) * math.sin(a)), c
            if u < 0.8:
                x = (u - 0.5) / 0.3
                rr = 1 - 0.27 * x
                return (r * k * rr * math.cos(a), -r * 0.10 * math.sin(math.pi * min(1, x * 1.2)) ** 0.5, r * k * rr * math.sin(a)), bands[min(5, int(x * 6))]
            x = (u - 0.8) / 0.2
            rr = 0.73 * (1 - x)
            return (r * k * rr * math.cos(a), r * 0.34 * math.sin(x * math.pi / 2), r * k * rr * math.sin(a)), dark
        K.surface(61, 120, fn, K.vcol(rough=0.35, coat=0.5, emit=0.12, metal_=0.0))
        torus(r * 1.0, r * 0.045, brass(0.12, 0.2), at=(0, 0, 0), rot=(90, 0, 0), scale=(1, 1, 1))
        if crystals:
            for ring, (n, k, ln) in enumerate(((13, 0.60, long * 0.8), (8, 0.36, long), (1, 0.0, long * 1.25))):
                for i in range(n):
                    q = math.tau * (i + 0.5 * ring) / n
                    x, z = r * k * math.cos(q), r * k * math.sin(q)
                    lean = 46 * k / 0.6 + (9 if n == 1 else 0)
                    spar(r * ln * (0.85 + 0.3 * ((i * 7 + seed) % 5) / 4), r * (0.13 if ring else 0.105), (x, r * 0.10, z),
                         rot=(90 - lean * math.sin(q) * -1 * -1, 0, 0) if abs(math.cos(q)) < 0.05 else (90 - lean * math.sin(q), 0, lean * math.cos(q)), tones=tones, seed=seed * 40 + ring * 17 + i)
    L.group(L.collect(make), at=at, rot=rot)


def crystalmole():
    f = start(17)
    fc = Face()
    gold, pale = brass(0.13, 0.4), brass(0.09, 0.2)
    coat_ = worked('#2A1E52', '#4A3A86', '#7462B8', rough=0.7, coat=0, wear=0, dirt=0.2)
    hair = worked('#362868', '#6654AC', '#A48EE0', rough=0.5, coat=0.2, wear=0, dirt=0.15)
    white = rig.material('ermine', '#FFFFFF', rough=0.6, emit='#E4DCFF', emit_strength=0.05)
    cream = worked('#B08458', '#F6DCB4', '#FFF2DA', rough=0.6, coat=0.1, wear=0, dirt=0.15)
    pink = worked('#C06A78', '#F6A8A8', '#FFD0C8', '#FFE8E4', rough=0.4, coat=0.4, wear=0.3, dirt=0.4)
    velvet = enamel('#C01838', '#5A0420', '#FF6A7A', 0.35)
    iris = K.fresnel('#5A18D8', '#F0B8FF', emit=0.6, rough=0.05, metal_=0.1, blend=0.6, mid='#A040FF')

    with f.part('cape', (0, 14, 52)):
        def fall(u, v):
            a = math.radians(-102 + 204 * v)
            fold = 1 + 0.06 * math.sin(v * math.tau * 7) * u
            r = (33 + 33 * u ** 0.8) * fold
            return (r * 1.12 * math.sin(a), 8 + r * 0.72 * math.cos(a), 56 - 53 * u + 2.0 * math.sin(v * math.tau * 7) * u), None
        K.surface(40, 160, fall, velvet, wrap=False)
        rnd = random.Random(2)
        for s in (-1, 1):
            # ermine along the front edges, dark tails in it
            pts = [fall(k / 6, 0.0 if s < 0 else 1.0)[0] for k in range(7)]
            fur(K.loft([(x, y - 1.5, z) for x, y, z in pts], [3.6] * 6 + [4.2], [3.4] * 6 + [3.6], white, n=30), 900, 1.8, white, seed=4 + s)
            for x, y, z in pts[1:6:2]:
                K.loft([(x, y - 5.4, z + 2), (x + rnd.uniform(-1, 1), y - 6.0, z - 2.4)], [1.1, 0.3], [0.9, 0.3], fc.ink, n=8)
    with f.part('tails', (-20, 12, 14)):
        K.loft([(-18, 12, 14), (-30, 14, 9), (-40, 12, 11), (-46, 10, 18)], [5, 4.2, 3.2, 1.0], [5, 4.2, 3.2, 1.0], pink, n=30)
        for i in range(4):
            torus(4.4 - i * 0.34, 0.8, pale, at=(-25 - i * 4.4, 13.4, 11.4 - (i > 1) * 0.6), rot=(0, 86 + i * 6, 0))
    for s, n in ((-1, 'legL'), (1, 'legR')):
        with f.part(n, (s * 15, 0, 14)):
            fur(ball(11, coat_, at=(s * 16, 0, 12)), 420, 2.6, hair, seed=s + 3)
            smooth_lathe([(9.6, 0), (11.6, 1), (10.8, 4), (11.4, 7), (12.6, 8.6), (11.6, 9.4)], gold, at=(s * 16.4, -2, 6))
            ball(1, gold, at=(s * 18, -9, 4.6), scale=(11.6, 15, 5.6))
            for x in (-7, 0, 7):
                spar(9.5, 3.0, (s * 18 + x, -17.6, 4.4), rot=(80, 0, s * 2 + x * 1.5), seed=int(x + 20 + s))
            stone_(2.6, 2.6, 7, (s * 17.4, -13.8, 12.2), rot=(-34, 0, 0), bezel=pale, seed=5 + s)
    with f.part('body', (0, 0, 14)):
        fur(ball(32, coat_, at=(0, 2, 36), scale=(1.1, 0.86, 1.0)), 1700, 2.8, hair)
        # the great geode he was found in is his breastplate now
        geode(20.5, (1, -29.5, 31), rot=(-6, 0, 0), seed=3, long=0.52)
        torus(1, 0.09, gold, at=(0, 1, 21), rot=(0, 0, 0), scale=(37.6, 31.4, 34))
        for q in (-62, -44, 44, 62):
            a = math.radians(q)
            stone_(2.6, 2.8, {-62: 4, -44: 0, 44: 3, 62: 2}[q], (40.6 * math.sin(a), 1 - 34.6 * math.cos(a), 21), rot=(0, 0, q), bezel=pale, seed=q + 90)
    with f.part('armL', (-26, -6, 46)):
        fur(ball(8.8, coat_, at=(-33, -7, 42), scale=(1.1, 1, 1)), 420, 2.4, hair, seed=8)
        fur(ball(7.6, coat_, at=(-38, -11, 38)), 320, 2.0, hair, seed=9)
        torus(7.4, 2.4, gold, at=(-42, -13.4, 38), rot=(0, 64, 20))
        torus(8.2, 0.9, pale, at=(-43.4, -13.8, 38.4), rot=(0, 64, 20))
        Q.paw(pink, pale, gold, (-49, -17, 43), -1, -28)
    for s, n in ((-1, 'padL'), (1, 'padR')):
        with f.part(n, (s * 28, -8, 48)):
            geode(9.8, (s * 37, -15, 47.5), rot=(-34, 0, s * 26), seed=8 + s, long=0.62)
    with f.part('head', (0, 0, 52), under=()):
        fur(ball(26, coat_, at=(0, -3, 64), scale=(1.16, 0.94, 0.9)), 2000, 2.2, hair, seed=11)
        fur(ball(15, cream, at=(1, -13.4, 61), scale=(1.45, 0.86, 0.94)), 900, 1.6, cream, seed=12)
        for s in (-1, 1):
            fur(ball(8.6, cream, at=(1 + s * 9, -25, 50.5), scale=(1.1, 0.9, 0.86)), 380, 1.8, cream, seed=13 + s)
        ball(1, cream, at=(1, -28, 54), scale=(8.6, 9, 6.2))
        ball(1, worked('#C8304A', '#FF6E7C', '#FFA6A4', '#FFFFFF', rough=0.16, coat=1, wear=0.1, dirt=0.2), at=(1, -39, 58), scale=(6.8, 5.4, 5.4))
        ball(1.4, fc.spark, at=(-1.6, -43.4, 60.6), detail=3)
        for s in (-1, 1):
            # a king's moustache, curled at the ends, and brows to match
            fur(K.loft([(1 + s * 1, -36.6, 53.4), (1 + s * 9, -37.4, 51.0), (1 + s * 18, -33.6, 50.6), (1 + s * 25, -28.6, 54.6), (1 + s * 25.4, -27.4, 59.2), (1 + s * 22.0, -28.6, 59.6)],
                   [2.6, 4.4, 3.8, 2.6, 1.7, 0.4], [2.2, 3.0, 2.8, 2.0, 1.4, 0.4], white, n=40, sides=20), 520, 0.9, white, seed=41 + s)
            fur(K.loft([(1 + s * 5.6, -28.4, 77.6), (1 + s * 12, -27.6, 80.2), (1 + s * 21.6, -20.6, 78.0)], [1.2, 3.0, 0.5], [1.0, 2.2, 0.5], white, n=24, sides=16), 300, 0.9, white, seed=51 + s)
        fc.smile(1, -34.6, 45.2, 4.6, 1.2)
        for s in (-1, 1):
            box(3.2, 1.6, 4.0, white, at=(1 + s * 1.7, -34.4, 42.4), bevel=0.8)
        for s in (-1, 1):
            x = 1.2 + s * 11.6
            torus(10.6, 1.9, gold, at=(x, -26.4, 66), rot=(90, 0, s * 9))
            torus(10.4, 0.8, pale, at=(x, -28.4, 66), rot=(90, 0, s * 9))
            for k in range(4):
                q = math.tau * (k + 0.5) / 4
                stone_(1.3, 1.3, (4, 7, 0, 3)[k], (x + 11 * math.cos(q), -28.6, 66 + 11 * math.sin(q)), bezel=pale, seed=k + 3)
            ball(1, worked('#7A58D0', '#B08CF4', '#D4BCFF', rough=0.5, coat=0.3, wear=0.1, dirt=0.2), at=(x, -24.8, 66), scale=(9.6, 4.4, 9.8))
            fc.eye(x, -26.0, 66, 9.8, 10.0, iris, look=0.12)
        box(5, 3, 3.4, gold, at=(1.2, -28.2, 67), bevel=1)
    with f.part('lids', (1, -27, 78)):
        lidskin = worked('#7A68C0', '#B4A2EE', '#D4C8FF', rough=0.6, coat=0.1, wear=0.1, dirt=0.2)
        for s in (-1, 1):
            fc.lid(1.2 + s * 11.6, -25.6, 66, 8.8, 9.0, lidskin)
    with f.part('grin', (1, -33, 46)):
        fc.grin(1, -35.6, 43.8, 6.4, 6.0)
        for s in (-1, 1):
            box(3.2, 1.4, 3.4, white, at=(1 + s * 1.7, -37.6, 45.4), bevel=0.7)
    with f.part('crown', (0, 0, 82)):
        def crown():
            fur(torus(23.4, 3.7, white, at=(0, 0, 0), scale=(1, 0.93, 1)), 1300, 1.5, white, seed=31)
            for a in range(-80, 81, 40):
                q = math.radians(a)
                K.loft([(27 * math.sin(q), -25.2 * math.cos(q), 2.4), (27.4 * math.sin(q), -25.8 * math.cos(q), -2.4)], [1.1, 0.3], [0.9, 0.3], fc.ink, n=8)
            smooth_lathe([(22.4, 2.6), (22.8, 4), (22.0, 6), (22.2, 9.4), (23.6, 11), (22.0, 11.8), (20.6, 10)], gold)
            torus(23.2, 0.7, pale, at=(0, 0, 11))
            for i in range(11):
                a = math.tau * i / 11 - math.pi / 2
                front = 0.5 - 0.5 * math.sin(a)
                x, y = 20.6 * math.cos(a), 20.6 * math.sin(a)
                h = 19 + 13 * front * abs(math.sin(a)) ** 2
                spar(h, 5.0, (x, y, 7.4), rot=(-17 * math.sin(a) * -1, 17 * math.cos(a), 0), seed=70 + i)
                q = a + math.tau / 22
                spar(h * 0.52, 3.0, (21 * math.cos(q), 21 * math.sin(q), 8), rot=(24 * math.sin(q), 24 * math.cos(q), 0), tones=('#8A1EA8', '#D83CE8', '#FF7AF0', '#FFB8F8', '#FFF0FF'), seed=90 + i)
            for a, hue in ((-64, 4), (-32, 3), (0, 0), (32, 2), (64, 5)):
                q = math.radians(a)
                stone_(3.4 if a else 4.4, 3.0 if a else 4.4, hue, (22.8 * math.sin(q), -22.8 * math.cos(q), 7.2), rot=(0, 0, a), bezel=pale, seed=a + 100)
        L.group(L.collect(crown), at=(0, -2, 83.5), rot=(-7, -5, 0))
    with f.part('drill', (44, -24, 40), flat=True):
        def bit():
            spar(38, 8.2, (0, 0, 1), seed=8, sides=8)
            pts = K.helix(3, 30, 8.4, 2.6, n=60)
            k = len(pts)
            tube([(x * (1 - 0.62 * i / k), y * (1 - 0.62 * i / k), z) for i, (x, y, z) in enumerate(pts)], 1.5, pale, radii=[1.2 - 0.7 * i / k for i in range(k)])
            for i in range(5):
                a = math.tau * i / 5
                spar(12, 2.6, (6 * math.cos(a), 6 * math.sin(a), -1), rot=(-38 * math.sin(a), 38 * math.cos(a), 0), tones=('#8A1EA8', '#D83CE8', '#FF7AF0', '#FFB8F8', '#FFF0FF'), seed=30 + i)
            smooth_lathe([(3, -20), (7.4, -18), (8.6, -12), (8.0, -5), (9.6, -1.6), (8.0, 1)], gold)
            for z, r in ((-16.6, 7.8), (-3, 9.4)):
                torus(r, 0.8, pale, at=(0, 0, z))
            tube([(0, 0, -20), (0, 0, -30)], 2.0, gold, smooth=False)
            stone_(3.6, 3.6, 4, (0, -8.6, -10.6), bezel=pale, seed=3)
            loose_gem(0, 5.6, seed=5, at=(0, 0, -34), rot=(180, 0, 0))
        L.group(L.collect(bit), at=(47, -26, 36), rot=(0, 62, 0))
    with f.part('armR', (27, -8, 46)):
        fur(ball(8.8, coat_, at=(32, -10, 40.5), scale=(1.1, 1, 1)), 420, 2.4, hair, seed=18)
        fur(ball(7.4, coat_, at=(35, -17, 35)), 320, 2.0, hair, seed=19)
        torus(7.4, 2.3, gold, at=(36, -21, 34.4), rot=(0, 70, -30))
        ball(1, pink, at=(41, -27, 34), scale=(9, 7.4, 9))
        for i in range(4):
            z = 41 - i * 4.7
            ball(1, pink, at=(45.6, -34, z), scale=(5.4, 3.6, 2.9), rot=(0, 24, 20), detail=4)
            K.loft([(40.4, -36.4, z + 1), (35.6, -38.4, z - 0.4), (31.6, -37.4, z - 3)], [2.1, 1.7, 0.4], [2, 1.6, 0.4], pale, n=12)
    with f.part('cartgems', (-58, -26, 24), flat=True):
        rnd = random.Random(12)
        for lay, (n, z, w) in enumerate(((7, 25, 19), (6, 30.6, 14), (4, 36, 8.4), (2, 41, 3.4))):
            for i in range(n):
                x = -60 + w * (2 * (i + 0.5) / n - 1) + rnd.uniform(-1, 1)
                loose_gem(CARTGEMS[(i * 3 + lay * 2) % 8], rnd.uniform(5.0, 6.6), seed=lay * 10 + i, at=(x, -26 - rnd.uniform(0, 5) + lay * 1.4, z), rot=(rnd.uniform(-10, 40), rnd.uniform(-50, 50), rnd.uniform(0, 60)))
        spar(20, 4.4, (-68, -22, 26), rot=(0, -20, 0), seed=3)
        spar(15, 3.6, (-51, -22, 28), rot=(0, 24, 0), tones=('#003A4C', '#0A8CA0', '#1AD6DC', '#9CF6FF', '#FFFFFF'), seed=4)
    with f.part('cart', (-60, -24, 8), flat=True):
        wood = worked('#3A1C10', '#7A3E22', '#B8703C', rough=0.45, coat=0.4, grain='x', wear=0.4)
        for i, (z, w) in enumerate(((11, 17), (16.4, 19), (21.8, 21))):
            box(w * 2, 17 + i * 1.6, 5.0, wood, at=(-60, -26, z), bevel=0.9)
        for s in (-1, 1):
            extrude([(-60 + s * 18.4, 7), (-60 + s * 14.2, 7), (-60 + s * 17.6, 25), (-60 + s * 22.4, 25)], 21, gold, at=(0, -26, 0), bevel=0.7)
            for z, x in ((11, 16.4), (21.6, 19)):
                rivet(pale, (-60 + s * x, -37, z), 1.2)
        box(47, 21.4, 2.6, gold, at=(-60, -26, 25.4), bevel=0.8)
        geode(7.6, (-60, -36.4, 16.4), seed=14, long=0.5, deep=0.3)
    for s, n in ((-1, 'wheelA'), (1, 'wheelB')):
        with f.part(n, (-60 + s * 11.5, -40, 6.6), flat=True):
            L.group(L.collect(lambda: (torus(6.0, 1.3, gold, rot=(90, 0, 0)), torus(5.0, 0.5, pale, at=(0, -1, 0), rot=(90, 0, 0)), [tube([(0, 0, 0), (5.6 * math.cos(q), 0, 5.6 * math.sin(q))], 0.8, pale, smooth=False) for q in np.arange(6) * math.tau / 6],
                                       stone_(2.0, 2.0, 0, (0, -1.4, 0), bezel=pale, seed=4))), at=(-60 + s * 11.5, -39, 6.6))
    with f.part('outfit', (0, 0, 46)):
        # the chain of the realm: gold links with a stone in each
        for i in range(11):
            a = math.radians(-75 + 15 * i)
            low = math.cos(a) ** 2
            p = (29 * math.sin(a), -1 - 34 * math.cos(a), 49 - 4 * low)
            stone_(3.0, 3.0, (2, 0, 4)[i % 3], p, rot=(0, 0, math.degrees(a)), bezel=pale, seed=i + 3)
    a = math.radians(62)
    f.point('tip', (47 + 40 * math.sin(a), -26, 36 + 40 * math.cos(a)), flat=True)
    return f


def nine_gems():
    for i in range(9):
        loose_gem(i, 7.2, seed=i + 13, at=((i % 3 - 1) * 18, 0, (1 - i // 3) * 18 + 1), rot=(14, 0, 9))


def boulder(half=0):
    """The stone he slept in. half: 0 shut, -1 the left half open, 1 the right half open."""
    if half == 0:
        rough = worked('#3A3448', '#7A7088', '#B0A4BC', '#E8DCF0', rough=0.8, coat=0.1, wear=0.7, dirt=0.8, scale=0.5, soot='#2A2036')
        hewn(41, 30, 38, rough, at=(0, 0, 0), n=70, seed=5, rough=0.13, bevel=1.0)
        # small crystals look out of it here and there: it is no common stone
        for i, (q, k) in enumerate(((-2.5, 0.72), (-0.5, 0.8), (0.9, 0.7), (2.2, 0.82), (-1.5, 0.6), (3.0, 0.5))):
            for j in (-1, 0, 1):
                spar(9 + 3 * (j == 0), 2.4, (38 * k * math.cos(q) + j * 3, -26 * math.sqrt(1 - k * k), 35 * k * math.sin(q)), rot=(62, 0, 30 * math.cos(q) + j * 22), seed=i * 3 + j + 5)
        return
    geode(40, (0, 0, 0), rot=(0, 0, 0), seed=5, long=0.46)


def crystalmole_effects():
    n = 340
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    rr, aa = np.hypot(x, y), np.arctan2(y, x)
    # light as it falls through a stone: broad and narrow facets, violet into rose
    edge = np.abs(((aa / math.tau * 14) % 1) - 0.5) * 2
    k = np.clip(1 - rr, 0, 1) ** 1.0 * (0.45 + 0.75 * edge ** 1.5)
    m = np.clip(rr * 1.4, 0, 1)[..., None]
    col = rgb('#F0C8FF') * (1 - m) + rgb('#9A3CFF') * m
    B.painted('crystalmole_halo', Image.fromarray(np.dstack([col, np.clip(k, 0, 1) * 205]).astype('uint8'), 'RGBA'), Q.about(0, -60, 188, 188), (0, -60), 70)
    B.painted('crystalmole_starsglint', Q.twinkle(96, ((0.5, 0.5, 0.5),), (255, 255, 255), (220, 150, 255)), Q.about(0, -50, 30, 30), (0, -50), 66)
    alone('crystalmole_gems', nine_gems, px=4.2, exact=(54, 54), line=1.2)

    alone('crystalmole_gem', lambda: loose_gem(0, 7.2, seed=13, rot=(14, 0, 9)), px=4.2, at=(-52, -40), joint=(-52, -40), line=1.2)

    def spikes():
        for i, (px, h, a) in enumerate(((-34, 18, -34), (-26, 28, -24), (-16, 38, -13), (-5, 48, -4), (7, 44, 6), (17, 34, 15), (26, 25, 26), (34, 16, 36))):
            spar(h, h * 0.15 + 2, (px, (i % 2) * 4, 0), rot=(0, a, 0), seed=50 + i, tones=AMETHYST if i % 3 else ('#8A1EA8', '#D83CE8', '#FF7AF0', '#FFB8F8', '#FFF0FF'))
    alone('crystalmole_spikes', spikes, px=3.6, at=(0, 0), joint=(0, 0))


# ---------------------------------------------------------------- the snow globe
def house(x, y, z, w, h, wall, roof, seed=1, tower=False):
    """A small house with lit windows and a thick roof of snow, its front at y."""
    warm = L.ember_glow('#FFF2B0', '#FF9A22', 2.0)
    d = w * 0.8
    box(w, d, h, wall, at=(x, y, z + h / 2), bevel=w * 0.03)
    snow_ = rig.material('snow', '#F4FAFF', rough=0.5, coat=0.3, emit='#A8C8FF', emit_strength=0.10)
    tall = w * (1.5 if tower else 0.62)
    extrude([(x - w * 0.5, z + h), (x + w * 0.5, z + h), (x, z + h + tall)], d, wall, at=(0, y, 0), bevel=0.1)
    for s in (-1, 1):
        a, b = (x + s * w * 0.66, z + h - tall * 0.22), (x, z + h + tall * 1.04)
        t = w * 0.13
        extrude([a, b, (b[0], b[1] + t * 1.6), (a[0] + s * t * 0.5, a[1] + t * 0.9)], d * 1.24, snow_, at=(0, y - d * 0.04, 0), bevel=w * 0.05)
        extrude([(a[0], a[1] - t * 0.5), (b[0], b[1] - t * 0.6), b, a], d * 1.16, roof, at=(0, y - d * 0.02, 0), bevel=w * 0.02)
    q = w * 0.15
    for xx, zz in (((-0.24, 0.62), (0.24, 0.62)) if not tower else ((0, 0.78), (0, 0.42))):
        box(q * 1.5, 0.5, q * 1.9, warm, at=(x + xx * w, y - d / 2 - 0.15, z + zz * h), bevel=q * 0.3)
    box(q * 1.5, 0.5, h * 0.36, roof, at=(x, y - d / 2 - 0.2, z + h * 0.18), bevel=q * 0.2)
    if tower:
        ball(w * 0.12, brass(0.1, 0.2), at=(x, y, z + h + tall * 1.14), detail=3)
        ball(w * 0.17, warm, at=(x, y - d / 2 - 0.2, z + h + tall * 0.22), scale=(1, 0.3, 1), detail=3)
    else:
        box(w * 0.14, w * 0.14, w * 0.42, wall, at=(x + w * 0.24, y, z + h + tall * 0.86), bevel=0.1)
        ball(w * 0.11, snow_, at=(x + w * 0.24, y, z + h + tall * 1.2), detail=3)


def walls(k):
    c = (('#8A2A2A', '#D85A44', '#FF9A78'), ('#A8701A', '#F4BC50', '#FFE08A'), ('#1E5A7A', '#4CA4D0', '#9CDCF4'), ('#5A3A8A', '#9C74D8', '#CCB0FF'), ('#2A6A44', '#5CB878', '#A4E8AC'))[k % 5]
    return worked(c[0], c[1], c[2], rough=0.6, coat=0.2, wear=0.2, dirt=0.3, scale=0.4)


def village(x, y, z, k):
    """The little town, k large, on ground at height z."""
    white = Q.snow()
    gs = Q.greens()
    bark = worked('#3A1C0C', '#7A4424', '#A8683A', rough=0.7, coat=0.1, grain='z')
    roofs = [enamel('#B02A34', '#5A0A14', '#F06A5A'), enamel('#2A4AA8', '#0E1C50', '#6C90F0'), enamel('#1E7A6A', '#08382E', '#5CC8B0')]
    at = lambda dx, dz: (x + dx * k, z + dz * k)  # noqa: E731
    for dx, dy, dz, w, h, wa, ro, tw in ((-13, 5, 3.4, 8, 7, 2, 0, False), (13.4, 5, 3.0, 8.4, 7, 0, 1, False), (0.6, 6, 4.0, 7.4, 14, 1, 0, True), (-6.4, 0, 0.8, 8, 6.4, 3, 1, False), (7.0, -0.4, 0.6, 8.4, 6.0, 1, 2, False)):
        a, b = at(dx, dz)
        house(a, y + dy * k, b, w * k, h * k, walls(wa), roofs[ro], tower=tw)
    for dx, dy, dz, h, s in ((-18, 1, 1.0, 12, 1), (18.4, 1, 0.6, 11, 4), (-1.0, -3.0, -0.2, 9, 7), (13.2, -5, -1.6, 8, 3), (-13.4, -5, -1.4, 8.4, 9)):
        a, b = at(dx, dz)
        Q.pine((a, y + dy * k, b), h * k, gs[s % 3], white, bark, s)


CANDY = ('#FFFFFF', '#E8203A')


def candy(path, r, seed=0.0, turns=5):
    """A limb of sugar: white with a red stripe that winds round it."""
    pts = [Vector(p) for p in K.spline(path, 40)]
    fr = K.frames(pts, (0, -1, 0))
    a_, b_ = rig.linear('#FFFFFF'), rig.linear('#E01830')

    def fn(u, v):
        i = min(39, round(u * 39))
        q = math.tau * v
        t, s, up = fr[i]
        x = (u * turns + v + seed) % 1
        return pts[i] + s * (r * math.cos(q)) + up * (r * math.sin(q)), b_ if x < 0.46 else a_
    K.surface(40, 28, fn, K.vcol(rough=0.12, coat=1.0, emit=0.12))


def knit(tones, rows=9):
    """Wool: ribs and rows, in colours that follow each other from bottom to top."""
    cs = [rig.linear(c) for c in tones]

    def colour(u, v, ribs=26):
        c = cs[min(len(cs) - 1, int(u * len(cs)))]
        d = 0.5 + 0.5 * math.sin(v * math.tau * ribs + 2.2 * abs(math.sin(u * math.pi * rows)))
        return Q.mix3(c, rig.linear('#3A0A1A'), 0.34 * (1 - d)), d
    return colour


def snowglobesprocket():
    start(26)
    f = Q.Raised(26)
    f.raise_(0)
    fc = Face()
    gold, pale = brass(0.13, 0.4), brass(0.09, 0.2)
    red = enamel('#C81E34', '#5E0612', '#FF6A64', 0.4)
    snow_ = rig.material('snow', '#F4FAFF', rough=0.5, coat=0.35, emit='#A8C8FF', emit_strength=0.08)
    lamp = L.ember_glow('#FFF6D8', '#FFBE52', 1.15)
    glove = K.vcol(rough=0.8, coat=0.0, emit=0.08)
    ice = K.fresnel('#3CB4F0', '#F0FDFF', emit=0.45, rough=0.04, metal_=0.25, blend=0.5, mid='#9CE4FF')
    wool = K.vcol(rough=0.85, coat=0, emit=0.06)
    CX, CZ, R = 0, 53, 30.0

    def mitten(at, turn, s):
        """A red mitten with a snowflake on its back and a cuff of white wool."""
        def make():
            col = knit(('#D8203A', '#D8203A', '#F04A54'))
            K.surface(18, 60, lambda u, v: ((lambda e, a: ((6.6 + 0.15 * math.sin(a * 13)) * math.cos(e) * math.cos(a), 5.0 * math.cos(e) * math.sin(a), 7.4 * math.sin(e) + 1.4))(math.pi * (u - 0.5), math.tau * v), col(u, v, 13)[0]), glove)
            ball(1, rig.material('wool', '#D8203A', rough=0.85), at=(s * 5.8, -1.8, 0.6), scale=(2.7, 2.7, 4.2), rot=(0, s * 38, 0), detail=4)
            torus(4.6, 2.3, snow_, at=(0, 0, -5.4))
            for i in range(6):
                q = math.tau * i / 6
                tube([(0, -5.2, 2), (3.4 * math.cos(q), -4.8, 2 + 3.4 * math.sin(q))], 0.55, snow_, smooth=False)
        L.group(L.collect(make), at=at, rot=turn)

    with f.part('armL', (-17, -4, 34)):
        candy([(-19, -4, 32), (-28, -9, 31), (-35, -14, 39)], 2.7)
        mitten((-37.6, -15.4, 43.6), (0, -26, 0), 1)
    with f.part('wheel', (0, 0, 12.4), flat=True):
        torus(10.2, 2.4, red, at=(0, 0, 12.4), rot=(90, 0, 0))
        torus(10.2, 0.8, pale, at=(0, -2.3, 12.4), rot=(90, 0, 0))
        for i in range(6):
            # its spokes are a flake of ice
            a = math.tau * i / 6 + 0.26
            c, s = math.cos(a), math.sin(a)
            tube([(0, -1, 12.4), (8.6 * c, -1, 12.4 + 8.6 * s)], 1.0, ice, smooth=False)
            for q in (-0.9, 0.9):
                tube([(5.0 * c, -1, 12.4 + 5.0 * s), (5.0 * c + 3.2 * math.cos(a + q), -1, 12.4 + 5.0 * s + 3.2 * math.sin(a + q))], 0.7, ice, smooth=False)
        stone_(2.8, 2.8, 0, (0, -3.2, 12.4), bezel=pale, seed=4)
    with f.part('body', (0, 0, 24), under=()):
        for s in (-1, 1):
            tube([(s * 3, 6 * s, 12.4), (s * 6, 6 * s, 22)], 2.0, gold, smooth=False)
        # the stand: enamel and gold, a drift of snow on its edge
        smooth_lathe([(9, 17.4), (17, 18.4), (22.4, 21), (23.4, 24), (21.4, 26.4), (21.6, 30.4), (25.0, 33), (24, 35)], red)
        torus(22.8, 1.2, gold, at=(0, 0, 22.4))
        torus(21.6, 1.5, pale, at=(0, 0, 26.6))
        torus(24.6, 1.6, gold, at=(0, 0, 33.4))
        for q in range(-75, 76, 25):
            a = math.radians(q)
            stone_(2.3, 2.6, {0: 0, 25: 4, 50: 3, 75: 2}[abs(q)], (22.0 * math.sin(a), -22.0 * math.cos(a), 30.0), rot=(0, 0, q), bezel=pale, seed=q + 80)
        for i in range(16):
            a = math.tau * i / 16
            ball(1.0, pale, at=(23.4 * math.cos(a), 23.4 * math.sin(a), 19.8), detail=3)
        # behind the glass it is always a winter's evening
        dusk = K.vcol(rough=0.4, coat=0.2, emit=0.5)
        cs = [rig.linear(c) for c in ('#FFD0D8', '#FFA8D0', '#9C8CFF', '#4C6CF0', '#2438B8', '#101A70')]

        def evening(u, v):
            a = math.tau * v
            x, z = R * u * math.cos(a), R * u * math.sin(a)
            k = min(4.999, max(0, (z + 13) / 36 * 5 + 0.25 * math.sin(x * 0.3)))
            return (CX + x, 9 - 3 * math.sqrt(1 - u * u), CZ + z), Q.mix3(cs[int(k)], cs[int(k) + 1], k % 1)
        K.surface(40, 110, evening, dusk)
        ball(3.6, rig.material('moon', '#FFF8DC', rough=0.4, emit='#FFF0B8', emit_strength=0.8), at=(17.6, 3, 66), scale=(1, 0.4, 1))
        rnd = random.Random(9)
        for i in range(16):
            q, k = rnd.uniform(0.1, 3.0), rnd.uniform(0.3, 0.9)
            ball(rnd.uniform(0.3, 0.6), fc.spark, at=(R * k * math.cos(q), 3.6, 54 + 27 * k * math.sin(q)), detail=2)
        ball(1, snow_, at=(0, 0, 34.6), scale=(26.4, 13, 6.4))
        ball(1, snow_, at=(-9, 4, 36), scale=(12, 7, 6))
        ball(1, snow_, at=(10, 4, 35.6), scale=(12, 7, 6))
        village(0, -3, 37.6, 1.16)
        ball(1, rig.material('pond', '#8CD8FF', rough=0.05, coat=1, emit='#5CB8FF', emit_strength=0.3), at=(1.6, -11.4, 37.0), scale=(5.6, 2.4, 0.6))
        # the ring that holds the glass
        torus(1, 0.05, pale, at=(0, 0, 35.4), scale=(26, 26, 24))
    f.raise_(6)
    H = dict(at=(0, -2, 91), rot=(3, 0, 8))

    def head():
        ball(1, red, at=(0, 3, 0), scale=(21.5, 17, 18.5))
        torus(1, 0.10, pale, at=(0, -7.0, 0), rot=(90, 0, 0), scale=(18.6, 16.2, 15))
        ball(1, lamp, at=(0, -7.6, 0), scale=(17.6, 7.6, 15.0))
        for s in (-1, 1):
            x = s * 7.4
            fc.open(lambda: (ball(1, fc.ink, at=(x, -14.2, 0.8), scale=(4.4, 2.2, 6.2)), ball(1.75, fc.spark, at=(x - 1.3, -16.6, 3.4), detail=3), ball(0.9, fc.spark, at=(x + 1.4, -16.4, -1.8), detail=3),
                             [tube([(x + s * 3.4, -14.4, 3.8 + k * 1.5), (x + s * (7.0 - k * 1.2), -14.0, 6.6 + k * 2.4)], 0.9, fc.ink, radii=[1.2, 0.5]) for k in (0, 1)]))
            ball(1, fc.blush, at=(s * 12.0, -12.6, -5.6), scale=(2.9, 1.2, 1.8))
            # ear muffs, a gem in each
            ball(1, snow_, at=(s * 21.4, 0, 0), scale=(5.4, 8.4, 8.8), detail=5)
            stone_(3.6, 3.8, 4, (s * 25.4, -4.6, 0), rot=(0, 0, s * 62), bezel=pale, seed=8 + s)
        # a carrot for a nose
        carrot = worked('#C84A08', '#FF8A22', '#FFBC5A', rough=0.4, coat=0.4, wear=0.1, dirt=0.2)
        K.loft([(0, -14, -2.4), (0.6, -19, -2.2), (1.2, -24.6, -1.2)], [2.6, 1.9, 0.3], [2.6, 1.9, 0.3], carrot, n=14, sides=14, normal=(0, 0, 1))
        fc.smile(0, -14.6, -7.6, 3.8, 1.1)
    with f.part('head', (0, 0, 74)):
        L.group(L.collect(head), **H)
    with f.part('lids', (0, -18, 98)):
        shut = glow('#FFE7A2', 0.92, base='#FFE7A2')

        def lids():
            for s in (-1, 1):
                x = s * 7.4
                fc.lid(x, -12.2, 0.8, 4.7, 6.6, shut, w=1.6)
                ball(1, shut, at=(x + s * 5, -13.0, 6.4), scale=(3.6, 3, 4.4))['over'] = True
                tube([(x + s * 3.6, -18, -1.2), (x + s * 5.4, -17.8, -0.9), (x + s * 7.0, -17.4, 0.6)], 1.0, fc.ink, radii=[1.1, 0.9, 0.4])
        L.group(L.collect(lids), **H)
    with f.part('grin', (0, -18, 83)):
        L.group(L.collect(lambda: fc.grin(0, -15.0, -8.4, 5.0, 4.8)), **H)
    with f.part('hat', (0, 0, 104)):
        def hat():
            col = knit(('#D8203A', '#D8203A', '#FFFFFF', '#1E6AC8', '#FFFFFF', '#D8203A', '#D8203A', '#B8142C'))

            def cap(u, v):
                a = math.tau * v
                c, d = col(u, v)
                r = 20.6 * math.cos(u * math.pi / 2) ** 0.62 + 0.45 * d
                lean = 9 * u ** 2.2
                return (r * math.cos(a) + lean, r * 0.88 * math.sin(a), 24 * math.sin(u * math.pi / 2) ** 1.1), c
            K.surface(44, 180, cap, wool)
            fur(torus(20.8, 3.3, snow_, at=(0, 0, 0), scale=(1, 0.9, 1)), 1100, 1.6, snow_, seed=6)
        L.group(L.collect(hat), at=(0, 0, 104), rot=(-13, 7, 8))
    with f.part('pom', (11, 0, 123)):
        fur(ball(6.4, snow_, at=(13.4, -4, 126.5)), 700, 2.6, snow_, seed=8)
    with f.part('scarf', (0, 0, 74)):
        col = knit(('#FFFFFF', '#D8203A') * 9)

        def ring(u, v):
            a, b = math.tau * u, math.tau * v
            c, d = col(u, v, 12)
            r = 13.4 + (4.6 + 0.3 * d) * math.cos(b)
            return (r * 1.15 * math.cos(a), r * 1.05 * math.sin(a), 74.4 + 1.6 * math.sin(a) + 4.2 * math.sin(b)), c
        K.surface(140, 36, ring, wool)
    with f.part('scarfend', (-11, -14, 72)):
        col2 = knit(('#FFFFFF', '#D8203A') * 4)

        def tail(u, v):
            a = math.tau * v
            c, d = col2(u, v, 10)
            w = 5.0 + 1.6 * u
            x = -12 - 30 * u
            return (x + 2.0 * math.cos(a) * 0.4, -15 + 2.6 * math.sin(a) + 2 * math.sin(u * 5), 73 - 6 * u + 4.5 * math.sin(u * 5.4) + w * math.cos(a)), c
        K.surface(70, 32, tail, wool)
        for i in range(6):
            tube([(-41.4, -16.6, 57.6 + i * 2.4), (-46.8, -17, 55.4 + i * 3.0)], 1.0, snow_ if i % 2 else rig.material('w', '#D8203A', rough=0.85))
    f.raise_(0)
    with f.part('armR', (17, -4, 34)):
        candy([(19, -4, 32), (27, -11, 33), (34, -17, 44)], 2.7, 0.3)
    for n, s in (('jawB', -1), ('jawA', 1)):
        with f.part(n, (36, -20, 47)):
            def jaw(s=s):
                # icicles, one a little longer
                l_ = 47 if s > 0 else 43
                o = extrude(soft([(-2.8, -3), (2.8, -3), (3.6, 12), (3.0 + 1.4 * s, 26), (2.0 * s + 0.8, 36), (1.0 * s, l_), (-1.8 + 1.2 * s, 34), (-3.4 + 1.2 * s, 14)], 1), 3.8, ice, bevel=1.1)
                del o
                torus(3.8, 1.0, pale, at=(0, 0, 7), scale=(1, 0.8, 1))
                torus(3.8, 0.7, pale, at=(0, 0, 10), scale=(1, 0.8, 1))
            L.group(L.collect(jaw), at=(36, -20 - s * 1.7, 47), rot=(0, 42 + s * 13, 0))
            if s > 0:
                cyl(4.8, 7, gold, at=(36, -20, 47), rot=(90, 0, 0), bevel=1.2)
                stone_(3.0, 3.0, 0, (36, -24.4, 47), bezel=pale, seed=4)
    with f.part('hand', (36, -22, 46)):
        mitten((34.6, -25, 43.4), (0, 24, 0), -1)
    f.raise_(6)
    with f.part('outfit', (0, 0, 57)):
        # a sprig of holly at her collar
        leaf = enamel('#1E8A3C', '#06380E', '#7CE88C')
        for a in (-52, 42):
            B.leaf([(0, 0), (4, 3), (3, 6), (5, 9), (2.4, 12), (0, 16), (-2.4, 12), (-5, 9), (-3, 6), (-4, 3)], [(0, 1), (0, 14)], leaf, 1.4, at=(4, -18.6, 72), rot=(0, a, 0))
        for x, z in ((2.4, 71.6), (6, 72.2), (4.2, 75)):
            ball(2.1, rig.material('berry', '#FF2A3A', rough=0.1, coat=1, emit='#C80014', emit_strength=0.2), at=(x, -20.6, z), detail=4)
    f.raise_(0)
    f.point('globe', (CX, 0, CZ))
    f.point('tip', (36 + 47 * math.sin(math.radians(42)), -20, 47 + 47 * math.cos(math.radians(42))))
    return f


def flake(r=10.0):
    """One flake of ice, as large as a hand."""
    ice = K.fresnel('#58C4F8', '#FFFFFF', emit=0.6, rough=0.04, metal_=0.2, blend=0.5, mid='#B8ECFF')
    for i in range(6):
        a = math.tau * i / 6 + math.pi / 6
        c, s = math.cos(a), math.sin(a)
        K.loft([(0, 0, 0), (r * 0.55 * c, 0, r * 0.55 * s), (r * c, 0, r * s)], [r * 0.10, r * 0.085, r * 0.03], [r * 0.10, r * 0.085, r * 0.03], ice, n=6, sides=6, smooth=False)
        for k, l_ in ((0.42, 0.34), (0.68, 0.22)):
            for q in (-1.0, 1.0):
                b = a + q
                K.loft([(r * k * c, 0, r * k * s), (r * k * c + r * l_ * math.cos(b), 0, r * k * s + r * l_ * math.sin(b))], [r * 0.065, r * 0.02], [r * 0.065, r * 0.02], ice, n=4, sides=6, smooth=False)
    spar(r * 0.12, r * 0.2, (0, -r * 0.04, 0), rot=(90, 0, 0), tones=('#2A8CE0', '#8CDCFF', '#FFFFFF'), seed=3)


def hatch_snowglobe(which):
    snow_ = rig.material('snow', '#E8F2FF', rough=0.6, coat=0.3, emit='#8CB4FF', emit_strength=0.08)
    if which == 'ball':
        fur(hewn(30, 30, 30, snow_, at=(0, 0, 0), n=90, seed=4, rough=0.05, bevel=3), 2600, 1.1, snow_, seed=3)
        gs = Q.greens()
        for i in range(5):
            B.leaf([(0, 0), (4, 3), (3, 6), (5, 9), (2.4, 12), (0, 16), (-2.4, 12), (-5, 9), (-3, 6), (-4, 3)], [(0, 1), (0, 14)], gs[i % 3], 1.4, at=(12 - i * 7, -29 + abs(i - 2) * 2, 10 - (i * 11) % 23), rot=(0, i * 77, 0))
        return
    ball(1, snow_, at=(0, 6, -9), scale=(72, 16, 13))
    village(-30, -4, 0, 1.55)
    village(30, -4, 0, 1.55)


def snowglobe_effects():
    pts = B.load_json(B.BOXES)['snowglobesprocket.points'] if hasattr(B, 'load_json') else __import__('json').load(open(B.BOXES))['snowglobesprocket.points']
    gx, gy = pts.get('points', pts)['globe']
    n = 330
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    x, y = x * 1.04, y * 1.04
    rr, aa = np.hypot(x, y), np.arctan2(y, x)
    inside = np.clip((1 - rr) / 0.012, 0, 1)
    rim = np.clip(rr, 0, 1) ** 9 * 0.75 + np.clip(rr, 0, 1) ** 3 * 0.12
    def arc(r0, w, a0, wa):
        d = np.angle(np.exp(1j * (aa - a0)))
        return np.exp(-((rr - r0) / w) ** 2) * np.clip(1 - (np.abs(d) / wa) ** 3, 0, 1)
    glare = arc(0.80, 0.055, -2.35, 0.62) * 0.95 + arc(0.80, 0.045, -1.42, 0.13) * 0.8 + arc(0.86, 0.035, 0.8, 0.55) * 0.55
    sheen = np.clip(1 - np.hypot((x + 0.25) / 0.75, (y + 0.45) / 0.42), 0, 1) * 0.28
    k = np.clip(rim + glare + sheen, 0, 1) * inside * np.clip((0.60 - y) / 0.05, 0, 1)
    w = np.clip(glare * 1.4 + sheen, 0, 1)[..., None]
    col = rgb('#8CD0FF') * (1 - w) + 255 * w
    B.painted('snowglobesprocket_shineglass', Image.fromarray(np.dstack([col, k * 255]).astype('uint8'), 'RGBA'), Q.about(gx, gy, 62.4, 62.4), (gx, gy), 72)
    from PIL import ImageDraw
    for name, seed in (('starsflakesA', 3), ('starsflakesB', 11)):
        rnd = random.Random(seed)
        img = Image.new('RGBA', (600, 600))
        d = ImageDraw.Draw(img)
        for i in range(26):
            q, k_ = i * 2.39996 + seed, math.sqrt((i + 0.5) / 26) * 0.84
            if k_ * math.sin(q) > 0.48:
                continue
            cx, cy, r_ = 300 + 300 * k_ * math.cos(q), 300 + 300 * k_ * math.sin(q), rnd.choice((6, 8, 10, 13))
            d.ellipse((cx - r_ * 1.7, cy - r_ * 1.7, cx + r_ * 1.7, cy + r_ * 1.7), fill=(190, 225, 255, 80))
            d.ellipse((cx - r_, cy - r_, cx + r_, cy + r_), fill=(255, 255, 255, 250))
        B.painted(f'snowglobesprocket_{name}', img.resize((240, 240), Image.LANCZOS), Q.about(gx, gy, 58, 58), (gx, gy), 66)
    n = 300
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    rr, aa = np.hypot(x, y), np.arctan2(y, x)
    k = np.clip(1 - rr, 0, 1) ** 1.3 * (0.65 + 0.35 * np.cos(aa * 6) ** 2)
    m = np.clip(rr * 1.6, 0, 1)[..., None]
    B.painted('snowglobesprocket_halo', Image.fromarray(np.dstack([rgb('#E8F8FF') * (1 - m) + rgb('#4C9CFF') * m, k * 190]).astype('uint8'), 'RGBA'), Q.about(0, -64, 170, 170), (0, -64), 66)
    # light in the windows of the town
    g = np.clip(1 - rr, 0, 1) ** 1.5
    B.painted('snowglobesprocket_glowtown', Image.fromarray(np.dstack([x * 0 + 255, x * 0 + 190, x * 0 + 84, g * 105]).astype('uint8'), 'RGBA').resize((110, 110)), Q.about(gx, gy + 8, 50, 36), (gx, gy + 8), 60)
    B.painted('snowglobesprocket_starsglint', Q.twinkle(96, ((0.5, 0.5, 0.5),), (255, 255, 255), (150, 210, 255)), Q.about(0, -50, 30, 30), (0, -50), 66)
    for which in ('starsflake', 'starsflakeB'):
        alone('snowglobesprocket_' + which, lambda: flake(10), px=6.4, at=(0, -60), joint=(0, -60), line=1.4)


# ---------------------------------------------------------------- the comet pup
COLD = ('#FFFFFF', '#D8FBFF', '#7CE4FF', '#2C9CFF', '#2A4CF0', '#4A1EC0')
COLD_CORE = ('#FFFFFF', '#FFFFFF', '#E4FCFF', '#A8F0FF', '#5CC8FF')


def tongues(path, w, mat, seed=1, n=6, y=0.0, side=1.0):
    """Cold fire along a path: deep tongues behind, a white heart in front."""
    rnd = random.Random(seed)
    pts = [Vector(p) for p in path]
    for i in range(n):
        k = i / max(1, n - 1) * 2 - 1
        reach = 1.0 - 0.34 * abs(k) + rnd.uniform(-0.06, 0.04)
        q = []
        for j, p in enumerate(pts):
            a = pts[max(0, j - 1)]
            b = pts[min(len(pts) - 1, j + 1)]
            d = (b - a).normalized()
            across = Vector((-d.z, 0, d.x)) * side
            u = j / (len(pts) - 1)
            o = pts[0].lerp(p, reach) + across * k * w * (0.35 + 1.0 * u) + across * math.sin(u * 5 + i * 1.7) * w * 0.14 * u
            q.append((o.x, o.y + y + abs(k) * 2.5, o.z))
        K.loft(q, [w * 0.55, w * 0.66, w * 0.42, 0.25], [w * 0.34, w * 0.4, w * 0.24, 0.25], mat, n=44, colors=list(COLD if abs(k) > 0.5 else COLD[:5]))
    for i, (k, r) in enumerate(((-0.28, 0.62), (0.3, 0.7), (0.0, 0.8))):
        q = []
        for j, p in enumerate(pts):
            a, b = pts[max(0, j - 1)], pts[min(len(pts) - 1, j + 1)]
            d = (b - a).normalized()
            across = Vector((-d.z, 0, d.x)) * side
            u = j / (len(pts) - 1)
            o = pts[0].lerp(p, r) + across * (k * w * (0.5 + u) + math.sin(u * 6 + i * 2) * w * 0.10)
            q.append((o.x, o.y + y - w * 0.42 - i * 0.6, o.z))
        K.loft(q, [w * 0.24, w * 0.28, w * 0.17, 0.2], [w * 0.15, w * 0.18, w * 0.1, 0.2], mat, n=36, colors=list(COLD_CORE))


def star5(r, mat, at, rot=(0, 0, 0), deep=1.6, inner=0.5):
    pts = [((r if i % 2 == 0 else r * inner) * math.sin(math.pi * i / 5), (r if i % 2 == 0 else r * inner) * math.cos(math.pi * i / 5)) for i in range(10)]
    extrude(soft(pts, 2), deep, mat, at=at, rot=rot, bevel=0.5)


def meteor(r, at, seed=1):
    """A small rock that fell from very far: dark stone, ice in its cracks."""
    stone = K.noisy(K.mat('#4A5A8A', rough=0.5), [(0.38, '#3A4CA0'), (0.50, '#6A80D0'), (0.565, '#8CA4EC'), (0.58, '#8CF4FF'), (0.63, '#E8FFFF'), (0.655, '#8CA4EC'), (0.8, '#C0D0FF')], scale=0.32 * 9 / r, detail=4, distort=0.7, bump=0.5, emit=0.22)
    hewn(r, r * 0.92, r * 0.96, stone, at=at, n=130, seed=seed, rough=0.10, bevel=0.3)
    pale = worked('#4A5C9C', '#8CA0DC', '#D0DCFF', rough=0.5, coat=0.2, wear=0.4, dirt=0.4)
    ice = rig.gem('ice', '#8CF0FF', glow=0.9)
    for x, z, k in ((-0.34, 0.22, 0.34), (0.42, -0.34, 0.20), (0.46, 0.36, 0.12)):
        d = 0.9 * math.sqrt(max(0, 1 - x * x - z * z)) * 0.95
        turn = (90 - math.degrees(z), 0, math.degrees(x))
        torus(r * k, r * k * 0.26, pale, at=(at[0] + x * r, at[1] - d * r, at[2] + z * r), rot=turn)
        ball(1, ice, at=(at[0] + x * r, at[1] - d * r + r * 0.03, at[2] + z * r), scale=(r * k * 0.8, r * k * 0.8, r * k * 0.3), rot=turn, detail=4)


def cometpup():
    f = start(17)
    fc = Face()
    cold = K.vcol(rough=0.3, coat=0.4, emit=0.62, rim='#E8FCFF')
    pale = brass(0.09, 0.2)
    under = worked('#0E1E66', '#2450C8', '#4C8CF0', rough=0.6, coat=0, wear=0, dirt=0.2)
    hair = worked('#1C3CA8', '#3C82F0', '#9CD8FF', rough=0.5, coat=0.2, wear=0, dirt=0.12)
    creamu = rig.material('snowu', '#E4F4FF', rough=0.6, emit='#8CC4FF', emit_strength=0.16)
    cream = rig.material('snowfur', '#FFFFFF', rough=0.55, emit='#A8D8FF', emit_strength=0.20)
    band = enamel('#4A22C8', '#1C0A6A', '#A88CFF', 0.35)
    iris = K.fresnel('#2A5CFF', '#A8F4FF', emit=0.6, rough=0.06, metal_=0.1, blend=0.5, mid='#38B8FF')
    gold = rig.material('starlight', '#FFE88A', rough=0.25, coat=0.6, emit='#FFD84A', emit_strength=0.55)
    ice = rig.gem('ice2', '#7CE8FF', glow=0.6)

    for name, path, w, seed in (('tailC', [(4, 28, 30), (-20, 34, 48), (-32, 35, 80), (-26, 32, 116)], 8.6, 5),
                                ('tailB', [(2, 25, 26), (-32, 30, 32), (-58, 32, 62), (-62, 30, 104)], 10.0, 6),
                                ('tailA', [(0, 22, 20), (-32, 25, 16), (-64, 26, 32), (-82, 24, 66)], 9.0, 7)):
        with f.part(name, (-8, 18, 26)):
            tongues(path, w, cold, seed=seed)
    for s, n in ((-1, 'legC'), (1, 'legD')):
        with f.part(n, (s * 17, 14, 24)):
            fur(ball(14.6, under, at=(s * 18, 12, 20), scale=(0.96, 1.0, 1.06)), 620, 2.6, hair, seed=s + 3)
            fur(ball(8.8, creamu, at=(s * 21, 2, 6.4), scale=(1.12, 1.5, 0.8)), 400, 1.9, cream, seed=s + 9)
            for k in (-1, 0, 1):
                ball(1, ice, at=(s * 21 + k * 5.4, -11.4, 4.6), scale=(1.6, 2.2, 1.6), detail=3)
            star5(3.4, gold, (s * 27, -1.6, 25), rot=(0, 0, s * 38))
    with f.part('body', (0, 0, 22)):
        fur(ball(24.6, under, at=(0, 4, 33), scale=(1.06, 1.0, 0.95)), 1700, 2.7, hair, seed=2)
        fur(ball(17, creamu, at=(0, -8.4, 33), scale=(0.94, 0.94, 1.08)), 980, 2.6, cream, seed=5)
        for x, z, r in ((-20, 38, 2.4), (20.6, 35, 2.8), (-21, 27, 1.8), (18.8, 44, 1.7)):
            star5(r, gold, (x, -14.4 + abs(x) * 0.12, z), rot=(0, 0, x * 1.9))
        torus(17.6, 3.0, band, at=(0, -4, 53), rot=(14, 0, 0))
        for z, r in ((55.6, 17.2), (50.4, 18.2)):
            torus(r, 0.8, pale, at=(0, -4.2, z), rot=(14, 0, 0))
        for a in range(-80, 81, 20):
            if a:
                g = math.radians(a)
                x, y = 20.6 * math.sin(g), -4 - 20.6 * math.cos(g)
                star5(1.9, gold, (x, y, 53 + (y + 4) * 0.25), rot=(0, 0, a), deep=1.0)
    with f.part('heart', (0, -27, 47)):
        # the little meteor on his collar, still burning
        torus(2.4, 0.8, pale, at=(0, -26.4, 49.6), rot=(90, 0, 0))
        for x, l, w in ((-10, 13, 3.6), (10, 12, 3.6), (-6, 19, 3.6), (6.4, 18, 3.6)):
            K.loft([(x * 0.9, -25, 41), (x * 1.5, -25, 41 + l * 0.6), (x * 1.3 + 2, -25, 41 + l)], [w, w * 0.8, 0.2], [1.6, 1.4, 0.2], cold, n=20, colors=['#E8FCFF', '#6CDCFF', '#2C7CFF'])
        meteor(8.4, (0, -28.4, 40), seed=4)
    for s, n in ((-1, 'legA'), (1, 'legB')):
        with f.part(n, (s * 15, -10, 28)):
            fur(ball(8.8, under, at=(s * 19, -7, 28), scale=(1, 1, 1.15)), 460, 2.2, hair, seed=s + 21)
            fur(K.loft([(s * 19, -8, 28), (s * 19.8, -12, 18), (s * 19.8, -14, 9)], [8.4, 7.6, 7], [8.4, 7.6, 7], under), 620, 2.1, hair, seed=s + 41)
            fur(ball(8.8, creamu, at=(s * 20, -18, 7.2), scale=(1.18, 1.3, 0.8)), 460, 1.9, cream, seed=s + 25)
            for k in (-1, 0, 1):
                ball(1, ice, at=(s * 20 + k * 5.4, -29.2 + abs(k), 5.0), scale=(1.6, 2.2, 1.6), detail=3)
            star5(3.0, gold, (s * 21.4, -20.6, 21), rot=(0, 0, s * 12))
    # ears: soft ones that end in cold fire and stream back
    for s, n in ((-1, 'earA'), (1, 'earB')):
        with f.part(n, (s * 17, -8, 82)):
            tongues([(s * 14, 1, 82), (s * 25, 2, 98), (s * 39, 4, 108), (s * 58, 5, 110)], 7.4, cold, seed=60 + s, n=5, y=1, side=s)
            fur(K.loft([(s * 11, -4, 82), (s * 20, -5, 95), (s * 30, -4, 103), (s * 39, -2, 106)], [8.4, 9.4, 6.4, 1.6], [4.6, 5, 3.6, 1.2], under, n=34), 900, 2.3, hair, seed=70 + s)
            K.loft([(s * 13.6, -9, 84), (s * 21, -10.2, 94.6), (s * 30, -8.2, 101.6)], [4.6, 5.2, 0.6], [1.4, 1.6, 0.5], worked('#6C8CF0', '#B8D0FF', '#E8F2FF', rough=0.5, coat=0.2, wear=0, dirt=0.1), n=24)
    hx, hy, hz = 0, -13, 71
    with f.part('head', (0, -10, 52)):
        fur(ball(23.8, under, at=(hx, hy, hz), scale=(1.12, 0.93, 0.88)), 2400, 2.3, hair, seed=11)
        for s in (-1, 1):
            for j, (x, z, a, l) in enumerate(((22, -4, 96, 11), (21, -9, 114, 11), (17, -14, 134, 9))):
                r = math.radians(a)
                K.loft([(s * x, hy - 5, hz + z), (s * (x + l * 0.5 * math.sin(r)), hy - 6, hz + z + l * 0.5 * math.cos(r) - 1), (s * (x + l * math.sin(r)), hy - 4, hz + z + l * math.cos(r) + 2)], [3.8, 2.8, 0.3], [2.4, 1.8, 0.3], cold, n=20, colors=['#FFFFFF', '#B8F0FF', '#4CB0FF'])
        # a forelock of cold fire
        for x, dx, h, w in ((-5, -9, 15, 4.0), (5, 10, 14, 4.0), (0, 3, 21, 5.0)):
            K.loft([(x, hy - 7, hz + 17), (x + dx * 0.3, hy - 11, hz + 17 + h * 0.5), (x + dx, hy - 8, hz + 17 + h)], [w, w * 0.8, 0.25], [w * 0.7, w * 0.6, 0.25], cold, n=26, colors=['#FFFFFF', '#A8F0FF', '#3C9CFF', '#3A3CE0'])
        fur(ball(10, creamu, at=(0, hy - 13, hz + 5), scale=(0.52, 0.9, 1.3)), 420, 1.8, cream, seed=31)
        for s in (-1, 1):
            fur(ball(7.6, creamu, at=(s * 11.6, hy - 9.6, hz + 13), scale=(1.15, 0.8, 0.6)), 330, 1.7, cream, seed=33 + s)
            fur(ball(8.8, creamu, at=(s * 13, hy - 12.6, hz - 9), scale=(1.14, 0.86, 0.86)), 380, 1.8, cream, seed=36 + s)
            fc.eye(s * 10.8, hy - 19.4, hz + 4.6, 8.8, 11.0, iris, 0.14)
            tube([(s * 17.4, hy - 22, hz + 11.8), (s * 20.8, hy - 20.6, hz + 13.6), (s * 23.4, hy - 18, hz + 17.2)], 1.1, fc.ink, radii=[1.1, 0.9, 0.25])
            # his freckles are stars
            for x, z, r in ((16.0, -7.4, 1.9), (20.4, -5.2, 1.5), (19.0, -10.4, 1.4)):
                star5(r, gold, (s * x, hy - 21.6 + (x - 16) * 0.9, hz + z), rot=(0, 0, s * 26 + x), deep=1.2)
        star5(4.8, gold, (0, hy - 23.6, hz + 15.6), rot=(-16, 0, 0), deep=2.2)
    with f.part('tongue', (-3.4, hy - 30, hz - 13)):
        ball(1, fc.tongue, at=(-3.4, hy - 31.0, hz - 16.6), scale=(3.9, 1.8, 5.2), rot=(0, 8, 0))
        tube([(-3.4, hy - 32.8, hz - 14.6), (-3.8, hy - 32.9, hz - 18.4)], 0.5, rig.material('fold', '#B02840', rough=0.5), radii=[1, 0.4])
    with f.part('muzzle', (0, hy - 24, hz - 8)):
        for s in (-1, 1):
            fur(ball(7.4, creamu, at=(s * 5.8, hy - 22.4, hz - 9), scale=(1.12, 1.04, 0.94)), 420, 1.5, cream, seed=44 + s)
        ball(1, rig.material('nose', '#1A1C5C', rough=0.15, coat=1), at=(0, hy - 30.4, hz - 3.6), scale=(5.4, 3.6, 3.9))
        ball(1.2, fc.spark, at=(-1.8, hy - 33.8, hz - 1.8), scale=(1.5, 0.6, 0.8), detail=3)
        tube([(0, hy - 32, hz - 7), (0, hy - 32.4, hz - 11)], 0.8, fc.ink)
        for s in (-1, 1):
            tube([(0, hy - 32.6, hz - 11.4), (s * 4.6, hy - 32.6, hz - 13.6), (s * 9.6, hy - 30, hz - 11.4), (s * 12.6, hy - 26, hz - 7.6)], 1.15, fc.ink, radii=[1, 1.1, 1, 0.4])
    with f.part('lids', (0, -36, 84)):
        for s in (-1, 1):
            fc.lid(s * 10.8, hy - 19.4, hz + 4.6, 8.8, 11.0, cream, None, 1.8)
    with f.part('grin', (0, -46, 58)):
        extrude(soft([(-9.0, 3.6), (0, 5.0), (9.0, 3.6), (7.6, -4), (3.6, -8.4), (-3.6, -8.4), (-7.6, -4)], 2), 4, fc.ink, at=(0, hy - 31.2, hz - 15), bevel=1)
        ball(1, fc.tongue, at=(0, hy - 33.6, hz - 20), scale=(5.0, 1.8, 3.4))
        for x in (-5.2, 5.2):
            crystal(3.8, 1.5, fc.white, at=(x, hy - 33.6, hz - 11.4), rot=(180, 0, 0), sides=8, tip=0.8)
    with f.part('outfit', (0, -8, 50)):
        silk = enamel('#3C2CC0', '#140A5A', '#8CB0FF', 0.3)
        K.loft([(-24, -8, 52), (-15, -24, 47), (0, -29, 45), (15, -24, 47), (24, -8, 52)], [3.4, 5, 4.4, 5, 3.4], [2, 2.6, 2.4, 2.6, 2], silk, n=40, normal=(0, 0, 1), cross=lambda u, a: (1 + 0.1 * math.sin(a * 3 + u * 30),) * 2)
        for s in (-1, 1):
            star5(3.6, gold, (s * 15, -28.4, 47), rot=(0, 0, s * 30))
    f.point('tip', (0, hy - 34, hz - 14))
    return f


def hatch_comet(which):
    meteor(33, (0, 0, 0), seed=9)
    ice = rig.gem('ice3', '#8CF0FF', glow=0.8)
    for i, (q, l) in enumerate(((0.5, 15), (1.3, 20), (2.2, 16), (3.4, 12), (5.6, 13))):
        crystal(l, 4.0, ice, at=(27 * math.cos(q), 2, 27 * math.sin(q)), rot=(0, 90 - math.degrees(q), 0), sides=6, tip=0.5)


def comet_effects():
    B.painted('cometpup_halo', rays(260, ((190, 246, 255), (60, 90, 255)), 7, inner=0.45, seed=4, top=170), Q.about(-2, -62, 184, 184), (0, -54), 62)
    for k, spots in (('starsA', ((0.3, 0.8, 0.16), (0.7, 0.62, 0.11), (0.42, 0.36, 0.09), (0.66, 0.16, 0.07))), ('starsB', ((0.68, 0.82, 0.13), (0.28, 0.55, 0.12), (0.6, 0.33, 0.1), (0.36, 0.12, 0.06)))):
        B.painted(f'cometpup_{k}', Q.twinkle(140, spots, (255, 255, 255), (90, 200, 255)), Q.about(0, -30, 44, 60), (0, -30), 66)
    cold = K.vcol(rough=0.3, coat=0.3, emit=0.8, rim='#FFFFFF')
    gold = lambda: rig.material('starlight', '#FFE88A', rough=0.25, coat=0.6, emit='#FFD84A', emit_strength=0.6)  # noqa: E731

    def small():
        # a shooting star: its head at 0, its tail to the left
        cold = K.vcol(rough=0.3, coat=0.3, emit=0.8, rim='#FFFFFF')
        for z, l, w in ((-3.4, 26, 2.6), (3.4, 28, 2.6), (0, 38, 4.0)):
            K.loft([(0, 2, z), (-l * 0.45, 2, z * 1.5), (-l, 2, z * 1.2 + 1)], [w, w * 0.8, 0.2], [1.6, 1.4, 0.2], cold, n=30, colors=['#FFFFFF', '#A8F0FF', '#4CA8FF', '#4A3CE8'])
        star5(8, gold(), (0, -3, 0), rot=(0, 14, 0), deep=3)
    alone('cometpup_star', small, px=4.4, at=(0, -60), joint=(0, -60), line=1.3)


# ---------------------------------------------------------------- the moon miner
def moonrock(r, at, seed=1, glow_=True):
    tones = ((0.34, '#1E9CB0'), (0.44, '#5CE8E0'), (0.52, '#C8FFF0'), (0.62, '#FFFFFF')) if glow_ else ((0.34, '#6A6E88'), (0.5, '#A8ACC4'), (0.66, '#E4E6F4'))
    m = K.noisy(K.mat('#A8F4E8', rough=0.4), list(tones), scale=0.45 * 6 / r, detail=4, distort=0.6, emit=0.42 if glow_ else 0.0, bump=0.7)
    hewn(r, r * 0.9, r * 0.92, m, at=at, rot=(seed * 31 % 50, seed * 17 % 60, seed * 47 % 90), n=20, seed=seed, bevel=0.4)


def moonminer():
    f = start(17)
    fc = Face()
    gold, pale = brass(0.13, 0.4), brass(0.09, 0.2)
    suit = worked('#8E96B8', '#EEF1FB', '#FFFFFF', rough=0.5, coat=0.25, wear=0.05, dirt=0.35)
    shell = worked('#A4ACCC', '#F8FAFF', '#FFFFFF', rough=0.2, coat=0.9, wear=0.05, dirt=0.15)
    trim = enamel('#FF7A1E', '#B03A04', '#FFC48A', 0.35)
    navy = enamel('#20408C', '#0A1844', '#6C9CF0', 0.35)
    rubber = worked('#1E2440', '#3C4670', '#7484B4', rough=0.6, coat=0.1, wear=0.2, dirt=0.3)
    foil = worked('#A8640A', '#FFC030', '#FFE890', '#FFFFFF', rough=0.2, coat=0.6, wear=0.3, dirt=0.4, relief='pebble', strength=0.5)
    coat_ = worked('#5A3C44', '#96686C', '#C49C98', rough=0.7, coat=0, wear=0, dirt=0.2)
    hair = worked('#7A5458', '#BC8C88', '#F0C8BC', rough=0.5, coat=0.2, wear=0, dirt=0.15)
    cream = worked('#B08458', '#F6DCB4', '#FFF2DA', rough=0.6, coat=0.1, wear=0, dirt=0.15)
    pink = worked('#C06A78', '#F6A8A8', '#FFD0C8', '#FFE8E4', rough=0.4, coat=0.4, wear=0.3, dirt=0.4)
    iris = K.fresnel('#0A7CA8', '#A8FFF0', emit=0.55, rough=0.05, metal_=0.1, blend=0.6, mid='#1EC8D0')
    lamp = L.ember_glow('#F4FFFF', '#5CF0E0', 1.2)

    def ring(at, r, w, m, rot):
        torus(r, w, m, at=at, rot=rot)

    with f.part('pack', (0, 16, 46)):
        # what he breathes: a white pack with two gold bottles and an aerial
        box(58, 16, 40, shell, at=(0, 24, 44), bevel=6)
        for s in (-1, 1):
            smooth_lathe([(0, -20), (6, -19), (7.4, -15), (7.4, 14), (5, 19), (2.4, 21), (2.4, 24), (0, 24)], foil, at=(s * 33, 20, 42))
            torus(7.6, 1.1, navy, at=(s * 33, 20, 48))
            torus(7.6, 1.1, navy, at=(s * 33, 20, 34))
        tube([(-27, 22, 62), (-33, 22, 88), (-35, 22, 104)], 1.0, pale, smooth=False)
        ball(3.4, lamp, at=(-35.2, 22, 106.6))
    with f.part('tails', (-20, 12, 14)):
        K.loft([(-18, 12, 14), (-30, 14, 9), (-40, 12, 11), (-46, 10, 18)], [6, 5.2, 4.2, 2.6], [6, 5.2, 4.2, 2.6], suit, n=30)
        for i in range(4):
            torus(5.6 - i * 0.6, 1.0, trim if i % 2 == 0 else rubber, at=(-25 - i * 4.6, 13.4, 11.4 - (i > 1) * 0.4 + (i == 3) * 2), rot=(0, 86 + i * 9, 0))
    for s, n in ((-1, 'legL'), (1, 'legR')):
        with f.part(n, (s * 15, 0, 14)):
            ball(12, suit, at=(s * 16, 0, 13), scale=(1.05, 1, 1))
            ring((s * 16.4, -1, 10), 12.2, 1.6, trim, (0, 0, 0))
            ball(1, shell, at=(s * 18, -8, 5.4), scale=(13, 16.4, 7))
            box(25, 32, 4, rubber, at=(s * 18, -8, 1.6), bevel=1.6)
            for x in (-8, 0, 8):
                box(4.6, 3, 4.6, rubber, at=(s * 18 + x, -23, 2.6), bevel=1)
            star5(3.4, gold, (s * 18.6, -22.6, 9), rot=(-34, 0, s * 6))
    with f.part('body', (0, 0, 14)):
        ball(32, suit, at=(0, 2, 34), scale=(1.12, 0.88, 0.94))
        for z, r in ((20, 34.4), (24.5, 35.6)):
            torus(1, 0.028, rubber, at=(0, 2, z), scale=(r, r * 0.79, 34))
        torus(1, 0.05, trim, at=(0, 2, 16.4), scale=(33, 26.6, 36))
        # the box on his breast, with a round screen and three keys
        box(26, 7, 17, shell, at=(1, -26.4, 35), rot=(-8, 0, 0), bevel=2.6)
        torus(5.2, 1.1, gold, at=(-5.4, -30.6, 36), rot=(82, 0, 0))
        L.jewel(4.8, 4.8, lamp, at=(-5.4, -30.6, 36), sides=12)
        for i, c in enumerate(('#FF4A5C', '#FFC82E', '#3CE08C')):
            ball(2.0, rig.material('key%d' % i, c, rough=0.2, coat=1, emit=c, emit_strength=0.35), at=(3.4 + i * 4.2, -30.4, 38.6))
        for i in range(3):
            box(10.6 - i * 2.4, 1.4, 1.3, navy, at=(7.4 - i * 1.2, -30.6, 33.6 - i * 2.4), bevel=0.4)
        # patches: a moon, and a star over a hill
        for s, c in ((-1, navy), (1, trim)):
            a = math.radians(s * 50)
            x, y = 34.4 * math.sin(a), 2 - 27.6 * math.cos(a)
            def patch():
                smooth_lathe([(0, 0), (6.4, 0), (6.8, 0.6), (6.4, 1.2), (0, 1.4)], c)
                torus(6.4, 0.8, gold, at=(0, 0, 0.8))
            L.group(L.collect(patch), at=(x, y - 0.6, 33), rot=(90, 0, s * 50))
            if s > 0:
                star5(4.2, rig.material('w', '#FFFFFF', rough=0.4), (x + 0.6, y - 2.4, 33), rot=(0, 0, 50), deep=1.2)
            else:
                ball(1, rig.material('m', '#FFF0B0', rough=0.4, emit='#FFE27A', emit_strength=0.3), at=(x - 0.6, y - 1.6, 33.4), scale=(3.8, 1.4, 3.8), rot=(0, 0, -50))
                ball(1, navy, at=(x + 1.0, y - 3.0, 34.8), scale=(3.0, 1.2, 3.0), rot=(0, 0, -50))
        torus(26, 3.6, shell, at=(1, -3, 53), scale=(1.12, 0.96, 1))
        torus(28.0, 1.2, gold, at=(1, -3, 51), scale=(1.12, 0.96, 1))
        for a in range(-75, 76, 30):
            g = math.radians(a)
            ball(1.6, gold, at=(1 + 32.4 * math.sin(g), -3 - 28 * math.cos(g), 53.4))
    with f.part('armL', (-26, -6, 46)):
        ball(10, suit, at=(-33, -7, 43), scale=(1.12, 1, 1))
        ball(8.4, suit, at=(-39, -11, 38.6))
        ring((-36.4, -9, 41), 8.8, 1.3, trim, (0, 52, 20))
        ring((-43, -13.6, 38.6), 7.8, 2.0, navy, (0, 64, 20))
        ball(1, shell, at=(-49.4, -16, 42), scale=(7.4, 6.6, 8.2), rot=(0, -28, 0))
        for i in range(3):
            K.loft([(-49 + (i - 1) * 4.6, -19, 46), (-50.6 + (i - 1) * 5.6, -20.4, 52), (-51 + (i - 1) * 6, -21, 55)], [2.9, 2.7, 1.4], [2.9, 2.6, 1.4], trim, n=12)
        K.loft([(-44.6, -20, 41), (-41, -21, 45.6)], [2.9, 1.7], [2.7, 1.6], trim, n=10)
    with f.part('shell', (0, 0, 52)):
        # the back of the helmet, white, with a red band and two ear cups
        ball(1, shell, at=(1, 8, 67), scale=(38.4, 27, 37.4))
        for s in (-1, 1):
            cyl(9.4, 8, shell, at=(1 + s * 37, 0, 64), rot=(0, 90, 0), bevel=2)
            torus(8.2, 1.4, trim, at=(1 + s * 40.6, 0, 64), rot=(0, 90, 0))
            ball(4, lamp, at=(1 + s * 41, -1, 64), scale=(0.6, 1, 1))
        ball(1, rig.material('inside', '#1C3C74', rough=0.5, emit='#1C4C9C', emit_strength=0.25), at=(1, -1.6, 66), scale=(35.4, 26, 34.4))
    with f.part('head', (0, 0, 52), under=()):
        k = 0.92
        fur(ball(24.6, coat_, at=(1, -4, 63), scale=(1.12, 0.92, 0.9)), 1700, 2.0, hair, seed=11)
        fur(ball(14, cream, at=(1, -13.4, 60.4), scale=(1.45, 0.86, 0.96)), 860, 1.5, cream, seed=12)
        for s in (-1, 1):
            fur(ball(8.0, cream, at=(1 + s * 8.4, -24.4, 50.6), scale=(1.1, 0.9, 0.84)), 360, 1.6, cream, seed=13 + s)
            ball(1, worked('#D09C90', '#F0CCBC', '#FFE8DC', rough=0.6, coat=0.1, wear=0, dirt=0.1), at=(1 + s * 11.0, -23.0, 65.4), scale=(10.2, 4.4, 11.4))
            fc.eye(1 + s * 11.0, -24.6, 65.4, 9.0, 10.4, iris, look=0.12)
            tube([(1 + s * 5.4, -27.4, 79.0), (1 + s * 11, -27.4, 81.0), (1 + s * 16.6, -24.6, 79.2)], 1.3, fc.ink, radii=[0.7, 1.1, 0.4])
            ball(1, fc.blush, at=(1 + s * 18.4, -25.0, 54.6), scale=(3.6, 1.6, 2.2))
        ball(1, cream, at=(1, -28, 53.6), scale=(8.0, 8.6, 5.8))
        ball(1, worked('#C8304A', '#FF6E7C', '#FFA6A4', '#FFFFFF', rough=0.16, coat=1, wear=0.1, dirt=0.2), at=(1, -37.4, 57), scale=(6.2, 5.0, 5.0))
        ball(1.3, fc.spark, at=(-1.4, -41.6, 59.4), detail=3)
        fc.smile(1, -34.0, 48.4, 5.4, 1.2)
        for s in (-1, 1):
            box(3.0, 1.6, 3.6, fc.white, at=(1 + s * 1.6, -33.8, 45.4), bevel=0.8)
    with f.part('lids', (1, -27, 78)):
        lidskin = worked('#C89C74', '#F6DCB4', '#FFF2DA', rough=0.6, coat=0.1, wear=0.1, dirt=0.2)
        for s in (-1, 1):
            fc.lid(1 + s * 11.0, -24.4, 65.4, 9.0, 10.4, lidskin)
    with f.part('grin', (1, -33, 46)):
        fc.grin(1, -35.0, 46.8, 6.2, 5.6)
        for s in (-1, 1):
            box(3.0, 1.4, 3.2, fc.white, at=(1 + s * 1.6, -37.0, 48.2), bevel=0.7)
    with f.part('cap', (1, -4, 100)):
        # over the glass: a gold rim, and a lamp on top
        pts = [(1 + 37.6 * math.cos(math.radians(a)), -6, 67 + 36.6 * math.sin(math.radians(a))) for a in range(-32, 213, 7)]
        tube(pts, 2.6, shell, smooth=False)
        tube([(x, y - 2.4, z) for x, y, z in pts], 0.9, gold, smooth=False)
        box(17, 12, 8, trim, at=(1, -7, 105), bevel=2.6)
        cyl(6.8, 7, shell, at=(1, -14, 106), rot=(90, 0, 0), bevel=1.4)
        torus(6.2, 1.2, gold, at=(1, -17.6, 106), rot=(90, 0, 0))
        ball(1, lamp, at=(1, -17, 106), scale=(5.4, 2.6, 5.4))
    with f.part('drill', (44, -24, 40), flat=True):
        def bit():
            smooth_lathe([(9.4, 0), (10.4, 2), (9.2, 5), (7.8, 12), (5.0, 24), (1.2, 37), (0, 39)], steel())
            pts = K.helix(3.5, 34, 9.6, 2.2, n=70)
            k = len(pts)
            tube([(x * (1 - 0.82 * i / k), y * (1 - 0.82 * i / k), z) for i, (x, y, z) in enumerate(pts)], 1.7, gold, radii=[1.3 - 0.7 * i / k for i in range(k)])
            smooth_lathe([(4, -22), (9.6, -20), (11, -14), (10.6, -6), (11.4, -2), (9.4, 1)], shell)
            for z, m in ((-17, trim), (-4, navy)):
                torus(10.8, 1.3, m, at=(0, 0, z))
            tube([(0, 0, -20), (0, 0, -31)], 2.4, rubber, smooth=False)
            torus(4.4, 1.6, trim, at=(0, 0, -35), rot=(90, 0, 0))
            L.jewel(4.0, 4.0, lamp, at=(0, -10.8, -10.6), sides=10)
        L.group(L.collect(bit), at=(47, -26, 36), rot=(0, 62, 0))
    with f.part('armR', (27, -8, 46)):
        ball(10, suit, at=(32, -10, 41), scale=(1.12, 1, 1))
        ball(8.4, suit, at=(35.6, -17, 35.4))
        ring((34, -13.6, 38), 8.8, 1.3, trim, (20, 60, -30))
        ring((37, -21, 34.6), 7.8, 2.0, navy, (0, 70, -30))
        ball(1, shell, at=(41, -27, 34), scale=(9, 7.4, 9))
        for i in range(3):
            z = 40 - i * 5.8
            ball(1, trim, at=(44.4, -35, z), scale=(6.4, 3.8, 3.3), rot=(0, 24, 20), detail=4)
    with f.part('cartgems', (-58, -26, 24), flat=True):
        rnd = random.Random(12)
        for lay, (n, z, w) in enumerate(((5, 25, 18), (4, 32, 12.6), (2, 39.4, 6))):
            for i in range(n):
                moonrock(rnd.uniform(6.4, 8.2), (-60 + w * (2 * (i + 0.5) / n - 1) * 1.12 + rnd.uniform(-1, 1), -26 - rnd.uniform(0, 4) + lay * 1.4, z), seed=lay * 10 + i + 2, glow_=(i + lay) % 3 != 1)
        crystal(15, 3.4, rig.gem('luna', '#7CFFF0', glow=0.9), at=(-70, -24, 28), rot=(0, -26, 0), sides=6, tip=0.5)
        crystal(18, 3.8, rig.gem('luna2', '#B8A0FF', glow=0.9), at=(-51, -22, 30), rot=(0, 20, 0), sides=6, tip=0.5)
    with f.part('cart', (-60, -24, 8), flat=True):
        # a little moon car: gold foil, white rails, a lamp in front
        extrude([(-79, 9), (-41, 9), (-37, 25), (-83, 25)], 19, foil, at=(0, -26, 0), bevel=1.6)
        box(48, 22, 3.4, shell, at=(-60, -26, 25.6), bevel=1.4)
        box(40, 21, 3.0, navy, at=(-60, -26, 9.4), bevel=1.2)
        for s in (-1, 1):
            tube([(-60 + s * 19, -36.6, 10), (-60 + s * 22, -37.4, 25)], 1.4, shell, smooth=False)
        cyl(5.2, 3, shell, at=(-60, -37, 17), rot=(90, 0, 0), bevel=0.8)
        ball(1, rig.material('m2', '#FFF0B0', rough=0.4, emit='#FFE27A', emit_strength=0.4), at=(-60, -38.4, 17), scale=(3.9, 1.0, 3.9))
        ball(1, shell, at=(-58.4, -39.4, 18.2), scale=(3.1, 0.9, 3.1))
    for s, n in ((-1, 'wheelA'), (1, 'wheelB')):
        with f.part(n, (-60 + s * 12.5, -40, 7), flat=True):
            L.group(L.collect(lambda: (torus(6.2, 2.0, rubber, rot=(90, 0, 0)), [box(2.4, 5, 2, rubber, at=(8.0 * math.cos(q), 0, 8.0 * math.sin(q)), rot=(0, 90 - math.degrees(q), 0), bevel=0.4) for q in np.arange(10) * math.tau / 10],
                                       [tube([(0, -0.6, 0), (5.4 * math.cos(q), -0.6, 5.4 * math.sin(q))], 1.0, pale, smooth=False) for q in np.arange(5) * math.tau / 5], ball(2.4, trim, at=(0, -1.6, 0)))), at=(-60 + s * 12.5, -39, 7))
    with f.part('outfit', (0, 0, 46)):
        silk = enamel('#C81E50', '#5A0424', '#FF8AA0', 0.3)
        K.loft([(-31, -14, 47), (-20, -29, 45), (1, -36, 43), (22, -29, 45), (33, -14, 47)], [3, 4.4, 4.2, 4.4, 3], [2, 2.6, 2.4, 2.6, 2], silk, n=40, normal=(0, 0, 1), cross=lambda u, a: (1 + 0.1 * math.sin(a * 3 + u * 30),) * 2)
        star5(5, gold, (1, -40, 43), rot=(-8, 0, 0))
    a = math.radians(62)
    f.point('tip', (47 + 40 * math.sin(a), -26, 36 + 40 * math.cos(a)), flat=True)
    f.point('globe', (1, -6, 67))
    return f


def hatch_moon(which):
    shell = worked('#A4ACCC', '#F8FAFF', '#FFFFFF', rough=0.2, coat=0.8, wear=0.05, dirt=0.2)
    trim = enamel('#FF7A1E', '#B03A04', '#FFC48A', 0.35)
    gold = brass(0.12, 0.35)
    foil = worked('#A8640A', '#FFC030', '#FFE890', '#FFFFFF', rough=0.2, coat=0.6, wear=0.3, dirt=0.4, relief='pebble', strength=0.5)
    lamp = L.ember_glow('#F4FFFF', '#5CF0E0', 1.2)
    if which == 'lander':
        # his ship: a round white bell on gold legs, with one window
        smooth_lathe([(24, -18), (31, -14), (33, -2), (30, 14), (22, 28), (10, 37), (0, 40)], shell)
        torus(32.6, 1.8, trim, at=(0, 0, -5))
        torus(22.6, 1.4, trim, at=(0, 0, 27.4))
        smooth_lathe([(0, -30), (13, -30), (10, -22), (22, -20), (29, -16), (24, -13)], foil)
        torus(11, 2.6, gold, at=(0, -29.6, 8), rot=(80, 0, 0))
        ball(1, lamp, at=(0, -28.6, 8), scale=(9.8, 3, 9.8))
        for s in (-1, 1):
            tube([(s * 24, -4, -14), (s * 41, -8, -30), (s * 44, -8, -36)], 2.2, gold, smooth=False)
            tube([(s * 14, -4, -22), (s * 42, -8, -31)], 1.5, gold, smooth=False)
            smooth_lathe([(0, 0), (8, 0), (8.6, 1.6), (4, 3.6), (0, 4)], foil, at=(s * 44, -8, -39))
        tube([(0, 0, 38), (0, 0, 50)], 1.2, gold, smooth=False)
        ball(3, lamp, at=(0, 0, 51))
        return
    # a whole blue world, far away: seas, green lands of nobody's map, and white clouds
    sea = K.noisy(K.mat('#1E6CE0', rough=0.3), [(0.44, '#1448C0'), (0.505, '#2C90F0'), (0.515, '#3CC078'), (0.60, '#1E8C50'), (0.7, '#E8D890')], scale=0.9, detail=6, distort=0.5, emit=0.16)
    ball(30, sea, at=(0, 0, 0))
    cloud = rig.material('cloud', '#FFFFFF', rough=0.7, emit='#FFFFFF', emit_strength=0.2)
    rnd = random.Random(8)
    for i, (z0, a0, n, w) in enumerate(((20, -0.9, 9, 2.6), (13, 0.1, 7, 2.0), (4, -1.2, 8, 2.4), (-3, 0.0, 9, 3.0), (-13, -0.8, 7, 2.2), (-20, -0.1, 8, 2.6))):
        pts = []
        for j in range(n):
            a, z = a0 + j * 0.13, z0 + 1.8 * math.sin(j * 0.9 + i)
            r = math.sqrt(30.3 ** 2 - z * z)
            pts.append((r * math.sin(a), -r * math.cos(a), z))
        K.loft(pts, [0.5] + [w * (0.7 + 0.45 * abs(math.sin(j * 1.9 + i))) for j in range(1, n - 1)] + [0.4], [0.5] * n, cloud, n=50, normal=(0, -1, 0))


def moon_effects():
    pts = __import__('json').load(open(B.BOXES))['moonminer.points']
    gx, gy = pts.get('points', pts)['globe']
    n = 330
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    x, y = x * 1.04, y * 1.04
    rr, aa = np.hypot(x, y), np.arctan2(y, x)
    inside = np.clip((1 - rr) / 0.012, 0, 1)
    def arc(r0, w, a0, wa):
        d = np.angle(np.exp(1j * (aa - a0)))
        return np.exp(-((rr - r0) / w) ** 2) * np.clip(1 - (np.abs(d) / wa) ** 3, 0, 1)
    glare = arc(0.83, 0.05, -2.35, 0.55) * 0.95 + arc(0.83, 0.04, -1.5, 0.12) * 0.8 + arc(0.88, 0.03, 0.7, 0.5) * 0.55
    rim = np.clip(rr, 0, 1) ** 9 * 0.6 + np.clip(rr, 0, 1) ** 3 * 0.10
    sheen = np.clip(1 - np.hypot((x + 0.3) / 0.6, (y + 0.55) / 0.34), 0, 1) * 0.22
    k = np.clip(rim + glare + sheen, 0, 1) * inside * np.clip((0.74 - y) / 0.05, 0, 1)
    w = np.clip(glare * 1.4 + sheen, 0, 1)[..., None]
    B.painted('moonminer_shineglass', Image.fromarray(np.dstack([rgb('#8CE4FF') * (1 - w) + 255 * w, k * 255]).astype('uint8'), 'RGBA'), Q.about(gx, gy, 76, 74), (gx, gy), 72)
    B.painted('moonminer_halo', rays(260, ((214, 255, 250), (90, 130, 255)), 11, inner=0.55, seed=2, top=130), Q.about(0, -60, 188, 188), (0, -60), 62)
    B.painted('moonminer_starsglint', Q.twinkle(96, ((0.5, 0.5, 0.5),), (255, 255, 255), (110, 240, 230)), Q.about(0, -50, 30, 30), (0, -50), 66)
    alone('moonminer_rock', lambda: moonrock(8.4, (0, 0, 0), seed=5), px=5, at=(-52, -40), joint=(-52, -40), line=1.3)
    m = 260
    y, x = np.mgrid[0:m, 0:m] / (m - 1) * 2 - 1
    rr, aa = np.hypot(x, y), np.arctan2(y, x)
    d = rr - 0.78 - 0.03 * np.sin(aa * 11)
    k = np.where(d > 0, np.clip(1 - d / 0.16, 0, 1), np.clip(1 + d / 0.24, 0, 1)) ** 1.4
    B.painted('moonminer_glowring', Image.fromarray(np.dstack([rgb('#5CD8E8') * (1 - k[..., None]) + 255 * k[..., None], k * 225]).astype('uint8'), 'RGBA'), Q.about(0, -6, 124, 34), (0, -6), 66)


CAST = {'phoenixpup': phoenixpup, 'voidfox': voidfox, 'worldturtle': worldturtle, 'crystalmole': crystalmole, 'snowglobesprocket': snowglobesprocket, 'cometpup': cometpup, 'moonminer': moonminer}
HATCH = {'phoenixpup': (hatch_phoenixpup, ('ash', 'ember', 'wing', 'fire'), 8), 'voidfox': (hatch_voidfox, ('eyes',)), 'worldturtle': (hatch_worldturtle, ('sea', 'eyes')), 'crystalmole': (lambda n: boulder({'boulder': 0, 'open': 1}[n]), ('boulder', 'open'), 12), 'snowglobesprocket': (hatch_snowglobe, ('ball', 'town'), 10), 'cometpup': (hatch_comet, ('rock',), 10), 'moonminer': (hatch_moon, ('lander', 'world'), 10)}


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
    if which == 'worldturtle':
        worldturtle_effects()
    if which == 'crystalmole':
        crystalmole_effects()
    if which == 'cometpup':
        comet_effects()
    if which == 'moonminer':
        moon_effects()
    if which == 'snowglobesprocket':
        snowglobe_effects()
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
        if who in ('cometpup', 'moonminer'):
            d = 'buddy'  # one file a look: the scene's pictures lie in its own pack
        with open(os.path.join(rig.ASSETS, d, n[:-4] + '.webp'), 'wb') as f:
            f.write(data)
    print('SIZE', who, 'quality', q, sum(map(len, out.values())), 'bytes')


if __name__ == '__main__':
    first_save, B.save = B.save, master
    B.EXTRA |= {'tongue', 'sunF', 'sunS', 'moonF', 'fallA', 'fallB'} if sys.argv[1] == 'still' else set()
    B.FACE.update(phoenixpup='head', voidfox='head', worldturtle='head', crystalmole='head', snowglobesprocket='head', cometpup='head', moonminer='head')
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
