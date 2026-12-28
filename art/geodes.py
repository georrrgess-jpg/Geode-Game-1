"""The rocks of the nine places. Each place is one block of stone (a distance field, see geodes_lib.py);
every find is made from that same block, so its shape says what may be inside:

    common  the block, whole             rare    cracked open a finger wide, blue light in the gap
    epic    a crown of crystals          mythic  shell plates floating off a lit core
    golden  cast in facets, dripping     half    the opened half, banded and full of druse
    bowl    the lower half, for the break that takes the lid off
    studded five set gems on a belt      armor   iron bands with a lock      (overlays that fit this block)
    scars   three chips, for rocks that need more than one blow
    twin    the druse in the waist of a twin rock: the two stones are the common picture, drawn twice

    python art/geodes.py 1 4                 # everything of places 1 and 4
    python art/geodes.py 2:epic 3:half       # single pictures
    GEAR_SCRATCH=<folder> python art/geodes.py --quick 2:epic    # a small preview

Also writes src/render/geodeMeta.ts: outlines, glint spots and cut faces, so the live effects line up.
Run art/sprite_bounds.py afterwards.
"""
import fcntl
import json
import math
import os
import re
import sys
import tempfile

import numpy as np
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import geodes_lib as g  # noqa: E402
import rig  # noqa: E402
from geodes_lib import TAU, Body, Crystals, Paint, cells, col, fbm, fib, hit, mix, noise, norm, planes, rot, smax, smin, smooth  # noqa: E402

KINDS = ['common', 'rare', 'epic', 'mythic', 'golden', 'half', 'bowl', 'studded', 'armor', 'scars']
META_PATH = os.path.join(rig.ROOT, 'src', 'render', 'geodeMeta.ts')


# ====================================================================== the nine blocks
def facets(n, seed, lo, hi, jitter=0.2):
    """Planes of a roughly dressed block."""
    d = fib(n, seed, jitter)
    return d, np.random.RandomState(seed + 5).uniform(lo, hi, n)


def _moss(p):
    """How thick the moss lies: a cushion on the crown that runs down in tongues."""
    a = np.arctan2(p[:, 0], -p[:, 1])
    hem = 0.27 + 0.13 * np.sin(a * 3 + 0.6) + 0.1 * np.sin(a * 7 + 2) + 0.12 * p[:, 0]
    return smooth(0.0, 0.16, p[:, 2] - hem)


def _tuft(p):
    """The moss itself: broad cushions, each with a soft nap."""
    w = p + 0.03 * fbm(p, 4, 2, 2)[:, None]
    return 0.75 * np.sqrt(1 - np.clip(cells(w, 4.2, 3)[0], 0, 0.95) ** 2) + 0.25 * (1 - np.clip(cells(p, 15, 6)[0], 0, 1))


R1 = rot((0, 1, 0), math.radians(5))
F1 = facets(15, 3, 0.80, 0.97)


def river(p):
    q = p @ R1
    b = g.ellipsoid(q, (0.97, 0.82, 0.74), 2.5)
    b = smax(b, planes(q * (1, 1, 1.24), *F1, 0.1), 0.09)
    small = g.ellipsoid(p - (0.62, -0.32, -0.42), (0.36, 0.34, 0.31), 2.3)
    b = smin(b, small, 0.03) + 0.012 * fbm(p, 2.2, 2, 4)
    vein = np.abs(p @ norm((0.42, 0.1, 0.9)) + 0.1 + 0.07 * fbm(p, 1.6, 2, 8))
    b = b - 0.012 * (1 - smooth(0.03, 0.06, vein))
    m = _moss(p)
    return b - m * (0.045 + 0.04 * _tuft(p))


R2 = rot((0, 1, 0), math.radians(-7)) @ rot((1, 0, 0), math.radians(-5))
PITCH = 0.335
COLUMNS = []
_rs = np.random.RandomState(12)
for _i in range(-4, 5):
    for _j in range(-3, 4):
        _c = np.array([PITCH * (_i + _j / 2) + 0.04, PITCH * math.sqrt(3) / 2 * _j])
        _d = math.hypot(_c[0] / 0.86, _c[1] / 0.72)
        if _d < 1.0:
            _top = 0.78 - 0.62 * _d ** 1.6 + _rs.uniform(-0.17, 0.15) - 0.16 * _c[0]
            COLUMNS.append((_c, _top, _rs.uniform(-0.25, 0.3), _rs.normal(size=2) * 0.1, len(COLUMNS)))
HEX = [np.array([math.cos(a), math.sin(a)]) for a in (0, math.pi / 3, 2 * math.pi / 3)]


def basalt(p, which=False, only=None):
    q = p @ R2
    best = np.full(len(p), 9.0)
    ident = np.zeros(len(p), int)
    low = g.ellipsoid(q - (0, 0, 0.12), (1.02, 0.86, 0.98), 2.6)
    for c, top, joint, lean, k in COLUMNS:
        if only and not only(c):
            continue
        r = q[:, :2] - c
        d = np.abs(r @ HEX[0])
        for h in HEX[1:]:
            d = smax(d, np.abs(r @ h), 0.035)
        d = d - PITCH / 2 * 0.965
        lid = (q[:, 2] - top - r @ lean) * 0.98
        d = smax(d, lid, 0.045)
        for z in (joint, joint - 0.5):  # old breaks across the column
            d = d + 0.018 * np.exp(-((q[:, 2] - z - r @ lean[::-1]) / 0.016) ** 2)
        near = d < best
        ident = np.where(near, k, ident)
        best = np.minimum(best, d)
    if only:
        return best
    out = smax(best, low, 0.05)
    return (out, ident) if which else out


# beds from the foot up: height, half thickness, half width, slide sideways
LAYERS = [(-0.62, 0.20, 0.66, 0.03), (-0.33, 0.13, 0.90, -0.02), (-0.13, 0.10, 0.74, 0.04), (0.10, 0.16, 0.97, 0.0),
          (0.33, 0.10, 0.76, 0.07), (0.53, 0.13, 0.80, -0.08), (0.75, 0.12, 0.47, -0.20)]
R3 = rot((0, 1, 0), math.radians(6))


def sandstone(p):
    q = p @ R3
    out = None
    for i, (z, h, w, slide) in enumerate(LAYERS):
        # each bed has its own broken plan: a rough polygon, bitten by gullies that the rain has cut
        a = np.arctan2(q[:, 1] / 0.88, q[:, 0] - slide)
        rad = np.hypot(q[:, 0] - slide, q[:, 1] / 0.88)
        rs = np.random.RandomState(60 + i)
        plan = None
        for k in range(8):
            t = (k + rs.uniform(-0.28, 0.28)) * TAU / 8 + i * 0.4
            side = rad * np.cos(a - t) - w * rs.uniform(0.88, 1.0)
            plan = side if plan is None else smax(plan, side, 0.05)
        gully = np.abs(np.sin(a * 2.5 + i * 1.3 + 2.4 * fbm(q, 1.3, 1, i)))
        plan = plan + 0.06 * np.exp(-(gully / 0.2) ** 2) + 0.035 * fbm(q * (1, 1, 2.2), 2.4, 2, 5 + i)
        flat = np.abs(q[:, 2] - z - 0.05 * fbm(q, 1.1, 1, 70)) - h
        d = smax(plan, flat, 0.055)
        out = d if out is None else smin(out, d, 0.02)
    # an alcove the wind has hollowed out
    cave = np.linalg.norm((q - (0.40, -0.98, 0.02)) / (1.25, 1.0, 0.72), axis=1) - 0.26
    return smax(out, -cave * 0.75, 0.05)


HOLES4 = [((-0.42, -0.72, 0.18), 0.27), ((0.47, -0.62, -0.33), 0.21), ((0.30, -0.5, 0.62), 0.15)]


def grotto(p, whole=False):
    b = g.ellipsoid(p - (0.02, 0, 0.03), (0.79, 0.76, 0.86), 2.15) - 0.02
    f1, _, _ = cells(p + 0.04 * fbm(p, 2, 2, 3)[:, None], 3.1, 4)
    b = b - 0.085 * np.sqrt(np.clip(1 - (f1 / 0.72) ** 2, 0, 1)) + 0.03
    if whole:
        return b
    for c, r in HOLES4:
        d = np.linalg.norm((p - c) * (1, 1, 1.12), axis=1)
        b = smin(b, d - r * 1.12 + 0.015, 0.05)
        b = smax(b, -(np.linalg.norm((p - np.array(c) * 1.13) * (1, 1, 1.12), axis=1) - r * 0.97), 0.03)
    return b


SHARDS5 = []
for _at, _ax, _r, _top, _foot in [((0.0, 0.0), (0.05, 0, 1), 0.60, 0.50, -1.0), ((-0.42, 0.1), (-0.30, 0, 1), 0.37, 0.80, -0.7),
                                  ((0.45, 0.05), (0.42, 0.0, 1), 0.38, 0.56, -0.7), ((0.05, 0.12), (0.10, 0.1, 1), 0.36, 0.98, -0.7),
                                  ((-0.62, -0.2), (-0.75, -0.2, 1), 0.27, 0.42, -0.4), ((0.36, -0.36), (0.35, -0.45, 1), 0.33, 0.16, -0.6),
                                  ((-0.22, -0.42), (-0.12, -0.4, 1), 0.36, 0.34, -0.6)]:
    _u, _v, _w = g.basis(_ax)
    _s = np.random.RandomState(len(SHARDS5) + 31)
    _n = [_u * math.cos(a) + _v * math.sin(a) for a in _s.uniform(0, 1) + np.arange(6) * TAU / 6 + _s.uniform(-0.2, 0.2, 6)]
    _h = [_r * _s.uniform(0.86, 1.05) for _ in range(6)]
    for a in _s.uniform(0, 6) + np.arange(3) * TAU / 3:
        _n.append(norm(_w + (_u * math.cos(a) + _v * math.sin(a)) * _s.uniform(0.5, 1.0)))
        _h.append(_top * _s.uniform(0.8, 0.95))
    _n.append(-_w)
    _h.append(-_foot)
    SHARDS5.append((np.array([*_at, -0.12]), _n, _h))


def frozen(p):
    out = None
    for at, n, h in SHARDS5:
        d = planes(p - at, n, h, 0.022)
        out = d if out is None else smin(out, d, 0.02)
    return smax(out, g.ellipsoid(p - (0, 0, 0.1), (1.0, 0.85, 1.08), 3.0), 0.03)


F6 = facets(26, 8, 0.72, 0.95, 0.3)


def _crust(p):
    """Plates of crust: distance across a seam, and which plate."""
    w = p + 0.07 * np.stack([fbm(p, 2.2, 2, s) for s in (1, 2, 3)], 1)
    f1, f2, who = cells(w, 1.75, 11)
    return f2 - f1, who


HORNS6 = [((0.52, -0.1, -0.12), (0.42, -0.1, 1), 0.22, 0.50), ((-0.72, -0.12, -0.3), (-0.4, -0.15, 1), 0.19, 0.42)]


def magma(p):
    # a crooked tooth of crust: wide at the foot, leaning to a broken peak
    k = smooth(-0.35, 1.0, p[:, 2])
    q = np.stack([(p[:, 0] + 0.16 * k) / (1 - 0.45 * k), p[:, 1] / (1 - 0.4 * k), p[:, 2]], 1)
    b = g.ellipsoid(q, (0.97, 0.82, 0.86), 2.7) * 0.8
    b = smax(b, planes(q * (1, 1.12, 1.05), *F6, 0.025) * 0.8, 0.03)
    gap, _ = _crust(p)
    b = b + 0.075 * (1 - smooth(0.0, 0.17, gap))
    for at, lean, wide, top in HORNS6:  # slabs pushed up on its flank
        u, v, w = g.basis(lean)
        r = p - at
        horn = planes(r, [u, -u, v, -v, norm(w + 0.55 * u), norm(w - 0.8 * u)], [wide, wide * 0.8, wide, wide, top, top * 0.92], 0.025)
        b = smin(b, smax(horn, -(r @ w) - 0.35, 0.03), 0.035)
    return b



def _royal_planes():
    n, h = [], []
    for i in range(8):  # an eight-sided cut, table to the front
        a = (i + 0.5) * TAU / 8
        d = np.array([math.cos(a), 0, math.sin(a)])
        r = 0.79 if i in (1, 2, 5, 6) else 0.86
        n.append(d), h.append(r)
        n.append(norm(d + (0, -0.75, 0))), h.append(r * 0.8 + 0.225)
        n.append(norm(d + (0, 0.75, 0))), h.append(r * 0.8 + 0.225)
    n += [np.array([0, -1.0, 0]), np.array([0, 1.0, 0])]
    h += [0.70, 0.70]
    return np.array(n), np.array(h)


F7 = _royal_planes()
R7 = rot((0, 0, 1), math.radians(-14)) @ rot((1, 0, 0), math.radians(-9))


def royal(p, inlay=True):
    q = p @ R7
    d = np.stack([q @ n - h for n, h in zip(*F7)], 0)
    top2 = np.partition(d, -2, axis=0)[-2:]
    b = planes(q, *F7, 0.035)
    if inlay:  # gold laid into every edge, a little proud
        b = b - 0.026 * (1 - smooth(0.030, 0.062, top2[1] - top2[0]))
    return b


R8 = rot((0, 1, 0), math.radians(20))
F8 = facets(13, 17, 0.80, 0.98, 0.25)
BITES = [((-0.36, -0.84, 0.30), 0.30), ((0.40, -0.92, -0.12), 0.34), ((0.10, -0.72, 0.78), 0.26), ((-0.98, -0.3, 0.12), 0.24),
         ((0.82, -0.25, 0.62), 0.27), ((-0.30, -0.95, -0.42), 0.24), ((0.98, -0.42, -0.42), 0.2), ((-0.55, -0.1, 0.86), 0.2)]


def _meteor_core(p):
    # blunt where it met the air, drawn out behind
    q = p @ R8
    thin = 1 - 0.26 * smooth(-0.2, 1.0, q[:, 0])
    b = g.ellipsoid(q / np.stack([np.ones(len(p)), thin, thin], 1), (1.0, 0.86, 0.86), 2.3) * 0.85
    return smax(b, planes(q * (1, 1.12, 1.12), *F8, 0.06), 0.06)


def _dents(p):
    f1, f2, _ = cells(p + 0.05 * fbm(p, 2, 2, 71)[:, None], 1.9, 26)
    return f2 - f1


def meteor(p):
    # thumb-prints melted in on the way down, with a worn ridge between each two
    b = _meteor_core(p) + 0.085 * smooth(0.0, 0.55, _dents(p)) - 0.035
    for c, r in BITES:
        b = smax(b, -(np.linalg.norm(p - c, axis=1) - r), 0.035)
    return b


BORED = list(zip(fib(26, 14, 0.3), np.random.RandomState(4).uniform(0.05, 0.13, 26)))
BRAIN = (np.array([0.30, -0.30, 0.46]), 0.42)


def _maze(p):
    w = p + 0.05 * np.stack([fbm(p, 3, 2, s) for s in (21, 22, 23)], 1)
    return np.sin(34 * w[:, 0] + 2.6 * np.sin(13 * w[:, 2])) * 0.62 + np.sin(34 * w[:, 2] + 2.6 * np.sin(12 * w[:, 0] + 1)) * 0.62


def reef(p):
    b = g.ellipsoid(p - (0, 0, -0.1), (0.95, 0.8, 0.68), 2.6)
    b = smax(b, planes(p * (1, 1, 1.3), *facets(14, 21, 0.84, 1.0), 0.09), 0.08)
    b = smin(b, g.ellipsoid(p - (-0.42, 0.05, 0.32), (0.42, 0.42, 0.34), 2.2), 0.09)
    for d, r in BORED:  # holes the sea has bored
        c = d * (0.95, 0.8, 0.68) + (0, 0, -0.1)
        b = smax(b, -(np.linalg.norm(p - c, axis=1) - r), 0.03)
    dome = np.linalg.norm(p - BRAIN[0], axis=1) - BRAIN[1]
    dome = dome - 0.026 * smooth(-0.3, 0.5, _maze(p))
    return smin(b, dome, 0.02)


BLOCK = {1: river, 2: basalt, 3: sandstone, 4: grotto, 5: frozen, 6: magma, 7: royal, 8: meteor, 9: reef}


# ====================================================================== what they are made of
def two_tone(p, dark, main, light, freq, seed, crisp=0.12):
    """Blotches with a clear border between them, as painted toys have; no speckle."""
    n = fbm(p, freq, 2, seed)
    c = mix(np.tile(col(dark), (len(p), 1)), col(main), smooth(-0.22 - crisp, -0.22 + crisp, n))
    return mix(c, col(light), smooth(0.2 - crisp, 0.2 + crisp, n))


def wear(paint, body, light, dark, k=0.75, r=0.03):
    """Light on the edges hands have rubbed, dark in the joints, brighter where it faces the lamp."""
    e = body.edge(r)
    paint.put(smooth(0.12, 0.6, e) * k, light)
    paint.put(smooth(0.12, 0.7, -e) * 0.8, dark)
    paint.put(smooth(0.35, 0.95, body.n[:, 2]) * 0.22, light)
    paint.put(smooth(-0.1, -0.75, body.n[:, 2]) * 0.35, dark)
    return e


def paint_river(b):
    p = b.p
    paint = Paint(len(p), rough=0.42)
    paint.col = two_tone(p, '#7E8478', '#A9AC9B', '#CDCBB6', 1.5, 6)
    vein = np.abs(p @ norm((0.42, 0.1, 0.9)) + 0.1 + 0.07 * fbm(p, 1.6, 2, 8))
    wear(paint, b, '#EDE6D0', '#4E5349')
    paint.put(1 - smooth(0.026, 0.042, vein), '#FFF9EA', rough=0.2)
    m = _moss(p)
    on = smooth(0.12, 0.3, m)
    tuft = _tuft(p)
    lump = 1 - tuft
    green = mix(np.tile(col('#8CC63A'), (len(p), 1)), col('#3F8A1E'), smooth(0.28, 0.5, lump))
    green = mix(green, col('#2F6B1C'), smooth(0.55, 0.12, m) * 0.75)
    green = mix(green, col('#C9EA5C'), smooth(0.3, 0.9, b.n[:, 2]) * smooth(0.36, 0.2, lump) * 0.85)
    paint.col = mix(paint.col, green, on)
    paint.rough = paint.rough * (1 - on) + 0.7 * on
    return paint


def paint_basalt(b):
    p = b.p
    _, ident = basalt(p, which=True)
    tone = np.random.RandomState(3).uniform(0, 1, len(COLUMNS))[ident]
    paint = Paint(len(p), rough=0.38)
    paint.col = mix(np.tile(col('#435573'), (len(p), 1)), col('#6A82A8'), tone)
    wear(paint, b, '#A9C0DC', '#161D2E', 0.8)
    top = smooth(0.62, 0.86, b.n @ R2 @ np.array([0, 0, 1.0]))
    paint.put(top * 0.75, '#8FA5C4')
    rust = smooth(0.05, 0.2, fbm(p, 1.9, 2, 15) + 0.35 * top - 0.08)
    paint.put(rust * 0.95, '#C8692A', rough=0.6)
    paint.put(rust * smooth(0.2, 0.45, fbm(p, 3.6, 2, 17) + 0.1), '#F0A046', rough=0.6)
    paint.put(smooth(0.1, 0.6, -b.edge(0.03)), '#141A2A')
    return paint


BANDS3 = ['#B4543A', '#EDA552', '#C9604C', '#F7D592', '#D87C6A', '#F2B25E', '#FBE6BA']


def paint_sandstone(b):
    p = b.p
    q = p @ R3
    z = q[:, 2] + 0.045 * fbm(p, 1.3, 2, 4)
    paint = Paint(len(p), BANDS3[0], rough=0.5)
    edges = [-0.45, -0.22, -0.05, 0.25, 0.42, 0.65]
    for lo, c in zip(edges, BANDS3[1:]):
        paint.put(smooth(lo - 0.02, lo + 0.02, z), c)
    # thin laminations inside each bed
    lam = np.sin(z * 62 + 2.0 * fbm(p, 1.1, 1, 9))
    paint.put(smooth(0.35, 0.9, lam) * 0.28, '#FFF0CE')
    paint.put(smooth(0.35, 0.9, -lam) * 0.25, '#8E3A24')
    wear(paint, b, '#FFF0D0', '#7A2E1C', 0.6, 0.035)
    return paint


def paint_grotto(b):
    p = b.p
    paint = Paint(len(p), rough=0.5)
    paint.col = two_tone(p, '#7C7690', '#A39DB4', '#C9C3D2', 1.7, 8)
    wear(paint, b, '#EDE8F2', '#4A4260', 0.55, 0.045)
    for c, r in HOLES4:
        c = np.array(c) * 1.13
        d = np.linalg.norm((p - c) * (1, 1, 1.12), axis=1) / (r * 0.97)
        k = d + 0.05 * fbm(p, 7, 2, 5)
        for hi, a in ((1.36, '#6B4A9A'), (1.27, '#F4E8FF'), (1.2, '#A66BE0'), (1.13, '#FFFFFF')):
            paint.put((k < hi) * 1.0, a, rough=0.15)
        paint.put((k < 1.055) * 1.0, '#4A14A0', rough=0.15, emit='#9A3CFF', k=0.42)
    return paint


def _core5(p):
    d = g.ellipsoid(p - (0.02, 0.02, -0.22), (0.56, 0.5, 0.5), 2.2)
    return d + 0.05 * fbm(p, 3.1, 2, 6)


def paint_frozen(b):
    """Ice you look into: for each point of the skin, how near the sight line passes the dark stone within."""
    p = b.p
    into = norm(-g.TOCAM * 1.0 - b.n * 0.55)   # bent towards the inside as it enters
    near, seen, heart = np.full(len(p), 9.0), np.full(len(p), 9.0), np.full(len(p), 9.0)
    for t in np.linspace(0.02, 1.1, 24):
        d = _core5(p + into * t)
        seen = np.where((seen > 8) & (d < 0), t, seen)
        near = np.minimum(near, d + t * 0.12)
        heart = np.minimum(heart, d)
    paint = Paint(len(p), rough=0.12)
    thick = smooth(0.0, 0.5, near)
    c = mix(np.tile(col('#1450B0'), (len(p), 1)), col('#3E9CE8'), thick)
    c = mix(c, col('#96DCFA'), smooth(0.45, 1.0, thick * 0.6 + 0.5 * smooth(-0.3, 1.0, p[:, 2])) * 0.9)
    stone = two_tone(p + into * np.where(seen > 8, 0, seen)[:, None], '#0D1E48', '#1B3A78', '#3563AC', 2.4, 3)
    c = mix(c, stone, smooth(0.03, -0.10, heart) * (0.85 - 0.55 * smooth(0.1, 0.8, seen)))
    # cracks of white air caught in the ice
    f1, f2, _ = cells(p + into * 0.12, 1.9, 6)
    c = mix(c, col('#D8F6FF'), (1 - smooth(0.0, 0.035, f2 - f1)) * 0.32)
    paint.col = c
    paint.emit = c * 0.17
    e = b.edge(0.022)
    paint.put(smooth(0.12, 0.5, e) * 0.95, '#FFFFFF')
    paint.put(smooth(0.2, 0.8, -e) * 0.6, '#1A58B4')
    paint.put(smooth(0.8, 0.95, b.n[:, 2] + 0.1 * fbm(p, 5, 2, 9)), '#F4FCFF', rough=0.5)
    paint.rough = np.maximum(paint.rough, 0.42 * smooth(0.15, -0.1, b.n[:, 2]))  # an underside mirrors only the bench
    return paint


def paint_magma(b):
    p = b.p
    gap, who = _crust(p)
    flank = np.min([np.linalg.norm(p - np.array(at) - 0.12 * norm(lean), axis=1) - 1.45 * wide for at, lean, wide, _ in HORNS6], 0)
    gap = np.maximum(gap, 0.3 * smooth(0.06, -0.02, flank))     # the slabs on the flank are whole
    paint = Paint(len(p), rough=0.32)
    paint.col = mix(np.tile(col('#2C292F'), (len(p), 1)), col('#4A464E'), who)
    wear(paint, b, '#8F7F80', '#120C0E', 0.75)
    open_ = smooth(-0.35, 0.25, fbm(p, 1.1, 2, 31) + 0.12)      # some seams have closed again
    heat = (1 - smooth(0.02, 0.085, gap)) * open_
    paint.put((1 - smooth(0.05, 0.2, gap)) * open_ * 0.6, '#8A2A10')
    paint.put(heat, '#FF6A12', rough=0.5)
    paint.emit = mix(np.tile(col('#FF4A08'), (len(p), 1)), col('#FFC23A'), 1 - smooth(0.0, 0.04, gap)) * (heat ** 1.5)[:, None] * 1.15
    return paint


def paint_royal(b):
    p = b.p
    q = p @ R7
    d = np.stack([q @ n - h for n, h in zip(*F7)], 0)
    top2 = np.partition(d, -2, axis=0)[-2:]
    paint = Paint(len(p), rough=0.22)
    w = p + 0.16 * np.stack([fbm(p, 1.6, 3, s) for s in (41, 42, 43)], 1)
    flow = np.abs(fbm(w, 1.7, 2, 44))
    paint.col = two_tone(w, '#0E5A3E', '#147A50', '#2AA36C', 1.4, 45, 0.16)
    paint.put((1 - smooth(0.0, 0.05, flow)) * 0.8, '#A8E8C0')
    paint.put(smooth(0.4, 0.95, b.n[:, 2]) * 0.3, '#6FD8A4')
    gold = 1 - smooth(0.040, 0.056, top2[1] - top2[0])
    fine = np.abs(noise(p, 1.15, 47) + 0.25 * noise(p, 3.1, 48))
    gold = np.maximum(gold, 1 - smooth(0.014, 0.030, fine))     # and one gold vein through the marble
    paint.put(gold, '#FFC53F', rough=0.18, metal=1.0)
    return paint


def paint_meteor(b):
    p = b.p
    core = _meteor_core(p)
    paint = Paint(len(p), rough=0.42, metal=0.45)
    paint.col = two_tone(p, '#234C80', '#33689F', '#568FC6', 1.4, 12)
    pit = np.maximum(smooth(-0.07, -0.16, core), 0.6 * smooth(0.15, 0.4, _dents(p)))
    paint.put(pit * 0.75, '#1B3E70')
    wear(paint, b, '#A9D2F2', '#0C1E40', 0.8, 0.035)
    f1, f2, who = cells(p + 0.08 * np.stack([fbm(p, 2.4, 2, s) for s in (51, 52, 53)], 1), 1.25, 23)
    line = (1 - smooth(0.012, 0.04, f2 - f1)) * smooth(-0.1, 0.2, fbm(p, 1.0, 1, 57) + 0.06)
    paint.put(line, '#BFF4FF', rough=0.2, metal=0.0, emit='#5CD8FF', k=0.75)
    return paint


def paint_reef(b):
    p = b.p
    paint = Paint(len(p), rough=0.55)
    paint.col = two_tone(p, '#D9BC94', '#F0DDBA', '#FFF3DA', 1.6, 18)
    hem = p[:, 2] + 0.30 + 0.30 * fbm(p, 1.9, 2, 61) + 0.10 * np.sin(np.arctan2(p[:, 0], -p[:, 1]) * 5)
    dots = cells(p, 7.5, 62)[0]
    weed = smooth(0.05, -0.02, hem)
    paint.put(weed, '#17968C')
    paint.put(weed * smooth(-0.02, -0.4, hem) * 0.6, '#0B5F6A')
    paint.put(weed * smooth(0.36, 0.26, dots), '#58DCC6')
    paint.put(smooth(0.30, 0.2, cells(p, 4.2, 64)[0]) * smooth(0.02, 0.1, hem) * (b.at(p) < 1), '#F9A98C')
    wear(paint, b, '#FFFBEE', '#7A5A44', 0.6, 0.035)
    dome = np.linalg.norm(p - BRAIN[0], axis=1) - BRAIN[1]
    on = 1 - smooth(0.03, 0.045, dome)
    m = _maze(p)
    paint.put(on, '#E8553F', rough=0.4)
    paint.put(on * smooth(-0.1, 0.35, m), '#FF9A7C', rough=0.4)
    paint.put(on * smooth(0.5, 1.0, m), '#FFC9AE', rough=0.4)
    return paint


PAINT = {1: paint_river, 2: paint_basalt, 3: paint_sandstone, 4: paint_grotto, 5: paint_frozen, 6: paint_magma,
         7: paint_royal, 8: paint_meteor, 9: paint_reef}
FINISH = {1: 0.25, 2: 0.4, 3: 0.12, 4: 0.3, 5: 0.6, 6: 0.55, 7: 0.7, 8: 0.3, 9: 0.25}
"""How much varnish the stone has."""


# ====================================================================== what grows on them
def daisy(at, r=0.055):
    out = norm(np.asarray(at) + (0, -0.5, 0.4))
    u, v, w = g.basis(out)
    for i in range(6):
        a = i * TAU / 6
        side = u * math.cos(a) + v * math.sin(a)
        g.ball(np.asarray(at) + side * r * 0.62 + w * 0.012, r * 0.42, '#FFFFFF', axis=w, squash=0.45, emit=0.05)
    g.ball(np.asarray(at) + w * 0.02, r * 0.34, '#FFC53F', axis=w, squash=0.7)


def branch(at, d, length, r, color, tip, rs, depth=3):
    """A stag of coral: every branch forks and ends in a round, paler bud."""
    d = norm(d)
    side = norm(np.cross(d, (0, 1, 0.01)))
    bend = side * rs.uniform(-0.25, 0.25)
    pts = [np.asarray(at) + d * length * t + bend * length * t * t for t in np.linspace(0, 1, 7)]
    g.tube(pts, lambda t: r * (1 - 0.28 * t), color, rough=0.35, tip=tip if depth == 1 else None)
    g.ball(pts[-1], r * (0.95 if depth == 1 else 0.74), tip if depth == 1 else color, rough=0.35)
    if depth > 1:
        for s in (-1, 1):
            nd = norm(d + side * s * rs.uniform(0.45, 0.7) + np.array([0, rs.uniform(-0.2, 0.2), 0.12]))
            branch(pts[-1], nd, length * rs.uniform(0.62, 0.8), r * 0.76, color, tip, rs, depth - 1)


def trim(tier, x, only=None):
    """What belongs to the place itself, worn by every find but gold."""
    f = BLOCK[tier]
    if tier == 1:
        for d, r in (((-0.42, -0.62, 0.62), 0.07), ((-0.22, -0.66, 0.5), 0.05), ((0.33, -0.55, 0.72), 0.06)):
            daisy(hit(f, d), r)
    if tier == 4:
        rs = x.rs
        for c, r in HOLES4:
            c = np.array(c)
            out = norm(c)
            u, v, _ = g.basis(out)
            for i in range(15):
                a, q = i * 2.399963, math.sqrt((i + 0.5) / 15) * 0.84
                side = u * math.cos(a) + v * math.sin(a)
                at = c * 1.13 + side * r * q - out * r * 0.93 * math.sqrt(max(0.05, 1 - q * q))
                x.add(at, norm(out * 1.0 - side * q * 0.55 + rs.normal(size=3) * 0.12), r * rs.uniform(0.6, 1.15), r * rs.uniform(0.2, 0.28),
                      '#7A1FE0', '#F3C8FF', glow=0.3, tip=False)
    if tier == 9:
        rs = np.random.RandomState(5)
        for d, ln, r, c, t in (((-0.62, -0.1, 0.62), 0.27, 0.062, '#F0483C', '#FFC0A4'), ((-0.93, -0.35, -0.02), 0.15, 0.042, '#FF8A3C', '#FFE0A8')):
            at = hit(f, d, (0, 0, -0.05))
            branch(at * 0.96, norm(np.array(d) + (0, 0, 0.55)), ln, r, c, t, rs)
        for i, (d, ln, r) in enumerate((((0.86, -0.25, 0.1), 0.34, 0.085), ((0.95, -0.42, -0.12), 0.24, 0.07), ((0.74, 0.0, 0.3), 0.36, 0.075))):
            at = hit(f, d)  # sponge pipes
            up = norm(np.array([0.42 + 0.1 * i, -0.1, 1.0]))
            pts = [at - up * 0.08 + up * (ln + 0.08) * t + np.array([0.05 * t * t, 0, 0]) for t in np.linspace(0, 1, 8)]
            g.tube(pts, lambda t, r=r: r * (0.78 + 0.3 * t * t), '#18A89C', rough=0.45, tip='#8FF0DC', sides=16)
            u, v, _ = g.basis(up)
            lip = [pts[-1] + (u * math.cos(a) + v * math.sin(a)) * r * 0.92 for a in np.linspace(0, TAU, 20)]
            g.tube(lip, r * 0.28, '#B4FFEC', rough=0.4)
            g.ball(pts[-1] - up * 0.012, r * 0.86, '#0A5A5E', axis=up, squash=0.12, coat=0)
        shell(hit(f, (-0.50, -0.8, -0.22)), 0.17)
        star(hit(f, (0.36, -0.9, -0.34)), 0.16)


def shell(at, r):
    """A scallop lying on the rock."""
    out = norm(np.asarray(at) + (0, -0.8, 0.1))
    side, up = np.array([1.0, 0, 0]), norm(np.cross((1.0, 0, 0), out)) * -1
    if up[2] < 0:
        up = -up
    verts, faces, paint_c = [], [], []
    n, m = 61, 14
    for j in range(m):
        t = (j + 0.4) / (m - 0.6)
        for i in range(n):
            a = (i / (n - 1) - 0.5) * 2.35
            rib = 0.5 + 0.5 * math.cos(i / (n - 1) * TAU * 9)
            rad = r * t * (1.9 + 0.09 * rib * t)
            h = r * (0.52 * math.sin(math.pi * min(1, t * 0.62 + 0.3)) + 0.07 * rib * t) * math.cos(a * 0.8)
            verts.append(np.asarray(at) - up * r * 0.9 + (side * math.sin(a) + up * math.cos(a)) * rad + out * h)
            paint_c.append(np.clip(mix(col('#FFF4E4'), col('#FF8E7E'), (0.75 - 0.5 * rib) * (0.35 + 0.65 * (math.sin(t * 9) > 0))), 0, 1))
    for j in range(m - 1):
        for i in range(n - 1):
            a = j * n + i
            faces.append([a, a + 1, a + n + 1, a + n])
    paint = Paint(len(verts), rough=0.25)
    paint.col = np.array(paint_c)
    g.mesh(verts, faces, paint, g.surface(0.0, 0.6, bump=0.0))


def star(at, r):
    out = norm(np.asarray(at) + (0, -0.9, 0.1))
    u, v, w = g.basis(out)
    for i in range(5):
        a = i * TAU / 5 + 0.3
        d = u * math.cos(a) + v * math.sin(a)
        c = np.asarray(at) + w * 0.03
        g.tube([c + d * r * t - w * 0.05 * t * t for t in np.linspace(0, 1, 7)], lambda t: r * 0.3 * (1 - 0.72 * t), '#FFB02E', rough=0.4)
        for t in (0.25, 0.5, 0.74):
            g.ball(c + d * r * t + w * (r * 0.3 * (1 - 0.72 * t) - 0.05 * t * t - 0.004), r * 0.055, '#FFF0C0')
    g.ball(np.asarray(at) + w * 0.03, r * 0.32, '#FFB02E', rough=0.4)


# ====================================================================== the finds
SIZE = {5: 0.93}      # blocks modelled a little large
RARE = ('#1C86FF', '#DCF8FF')
EPIC = ('#7A1CE0', '#F2BCFF')
GOLD = ('#E08A00', '#FFF6C4')


def zigzag(knots, turn=None):
    """A crack through these points (x, z) as seen from the front: below zero to its left."""
    kx, kz = np.array(knots, float).T
    kx, kz = kx[np.argsort(kz)], np.sort(kz)
    slope = np.gradient(np.interp(np.linspace(-1.2, 1.2, 241), kz, kx), 0.01)

    def line(p):
        q = p if turn is None else p @ turn
        lean = np.interp(q[:, 2], np.linspace(-1.2, 1.2, 241), slope)
        return (q[:, 0] - np.interp(q[:, 2], kz, kx)) / np.sqrt(1 + lean * lean)

    return line


def _between_columns(p):
    left = lambda c: c[0] < 0.21
    return (basalt(p, only=left) - basalt(p, only=lambda c: not left(c))) * 0.6


def _along_embers(p):
    w = p + 0.07 * np.stack([fbm(p, 2.2, 2, s) for s in (1, 2, 3)], 1)
    return g.sides(w, 1.75, 11, lambda c: c[:, 0] < 0.02 - 0.25 * c[:, 2]) * 0.6


# How the rare one of each place has cracked. The line follows that stone: line (below zero on its left), wide (height,
# half the width of the gap), gape (radians the parts lean apart), points (where the longest crystals look out, in
# picture units, which way, how many, how long).
CRACK = {
    # off-centre through the moss, then a step along the white vein
    1: {'line': zigzag([(-0.30, 1.0), (-0.36, 0.62), (-0.22, 0.45), (-0.44, 0.20), (0.12, -0.08), (0.04, -0.34), (0.20, -0.75)]),
        'wide': [(-0.80, 0.0), (-0.5, 0.03), (-0.05, 0.07), (0.6, 0.085)], 'gape': 0.05, 'foot': 0.15,
        'points': [((-0.02, 0.02), (0.5, -0.7, 0.75), 6, 0.30), ((-0.34, -0.55), (-0.2, -0.3, 1), 4, 0.24)]},
    # straight down between two columns
    2: {'line': _between_columns, 'wide': [(-1, 0.045), (0, 0.055), (1, 0.06)], 'gape': 0.06, 'foot': 0.2,
        'points': [((0.22, 0.45), (0.25, -0.9, 0.5), 7, 0.30)]},
    # a flight of steps, one for each bed
    3: {'line': zigzag([(-0.22, 1.1), (-0.20, 0.67), (0.10, 0.62), (0.13, 0.45), (0.42, 0.40), (0.38, 0.0), (0.12, -0.05), (0.08, -0.22),
                        (-0.22, -0.27), (-0.26, -0.50), (-0.42, -0.56), (-0.44, -0.9)]),
        'wide': [(-0.85, 0.03), (-0.3, 0.05), (0.2, 0.065), (0.9, 0.06)], 'gape': 0.045, 'foot': -0.2,
        'points': [((0.42, -0.12), (0.6, -0.7, 0.8), 7, 0.33)]},
    # slanting from the big pocket down to the small one
    4: {'line': zigzag([(-0.66, 0.95), (-0.50, 0.55), (-0.38, 0.20), (-0.02, 0.06), (0.10, -0.12), (0.46, -0.30), (0.52, -0.52), (0.72, -0.8)]),
        'wide': [(-0.75, 0.0), (-0.4, 0.05), (0.0, 0.10), (0.25, 0.06), (0.62, 0.035), (0.8, 0.0)], 'gape': 0.02, 'foot': 0.3,
        'points': [((0.02, 0.02), (0.1, -0.75, 0.8), 8, 0.36)]},
    # down the joint of two shards and on along the edges of a third; almost white, with a dark lip
    5: {'line': zigzag([(-0.26, 1.1), (-0.21, 0.42), (0.10, 0.24), (0.32, 0.02), (0.20, -0.30), (0.30, -0.9)]),
        'wide': [(-0.85, 0.0), (-0.3, 0.05), (0.2, 0.08), (0.9, 0.09)], 'gape': 0.045, 'foot': 0.1,
        'light': ('#5FB0FA', '#CDEBFF'), 'heart': '#123C94', 'lip': '#08225C', 'big': 1.45,
        'points': [((0.30, 0.0), (0.7, -0.7, 0.5), 7, 0.36), ((-0.24, -0.55), (-0.15, -0.3, 1), 4, 0.30)]},
    # along the ember seams
    6: {'line': _along_embers, 'wide': [(-1, 0.04), (0.2, 0.06), (0.9, 0.05)], 'gape': 0.045, 'foot': 0.1,
        'points': [((-0.05, 0.30), (-0.5, -0.8, 0.45), 6, 0.28), ((0.0, -0.6), (0.35, -0.3, 1), 5, 0.27)]},
    # round the table, along its gold
    7: {'line': zigzag([(-0.02, 1.0), (0.0, 0.60), (0.50, 0.385), (0.665, 0.0), (0.50, -0.385), (0.62, -0.9)], R7),
        'wide': [(-0.8, 0.03), (-0.3, 0.055), (0.1, 0.07), (0.8, 0.05)], 'gape': 0.045, 'foot': 0.6,
        'points': [((0.60, 0.10), (0.9, -0.6, 0.2), 7, 0.29), ((0.30, -0.45), (0.3, -0.7, 0.9), 4, 0.22)]},
    # from dent to dent, closed at both ends
    8: {'line': zigzag([(0.02, 1.0), (0.10, 0.70), (-0.36, 0.32), (-0.12, 0.10), (0.34, -0.10), (0.10, -0.30), (-0.22, -0.44), (-0.30, -0.8)]),
        'wide': [(-0.68, 0.0), (-0.45, 0.05), (0.0, 0.085), (0.35, 0.08), (0.74, 0.0)], 'gape': 0.012, 'foot': 0.0,
        'light': ('#5FB0FA', '#CDEBFF'), 'heart': '#123C94', 'lip': '#08225C', 'big': 1.45,
        'points': [((-0.34, -0.28), (-0.7, -0.75, 0.6), 7, 0.34)]},
    # round the dome of coral
    9: {'line': zigzag([(0.02, 1.0), (-0.13, 0.66), (-0.17, 0.42), (-0.08, 0.17), (0.18, 0.02), (0.30, -0.12), (0.16, -0.36), (0.30, -0.8)]),
        'wide': [(-0.75, 0.0), (-0.4, 0.04), (0.1, 0.085), (0.5, 0.065), (0.9, 0.07)], 'gape': 0.045, 'foot': 0.2,
        'points': [((-0.12, -0.18), (-0.75, -0.6, 0.5), 7, 0.30)]}}
# the crown: which side it grows on, how tall and how thick its points are, sides, pointedness, blade
CROWN = {1: (-1, 0.78, 0.135, 6, 1.6, 1.0), 2: (1, 0.80, 0.145, 6, 0.6, 1.0), 3: (-1, 0.74, 0.21, 4, 1.5, 0.42), 4: (1, 0.70, 0.14, 6, 1.5, 1.0),
         5: (-1, 0.74, 0.095, 5, 3.4, 1.0), 6: (1, 0.82, 0.15, 3, 3.0, 0.8), 7: (0, 0.62, 0.135, 8, 0.9, 1.0), 8: (-1, 0.68, 0.19, 4, 1.2, 1.0),
         9: (1, 0.76, 0.12, 7, 1.1, 1.0)}
AGATE = {
    1: ['#FFF7E4', '#8FB09A', '#D8E4C4', '#5E8C78', '#FFFFFF', '#B8C9A0'], 2: ['#FFE7B0', '#C8692A', '#FFFFFF', '#33415C', '#F0A046', '#6F84A6'],
    3: ['#FFF0CC', '#E07A28', '#FBD890', '#C75B5A', '#FFFFFF', '#F2A060'], 4: ['#F8E8FF', '#8A48D0', '#D9A8FF', '#FFFFFF', '#6A34A8', '#C78CF4'],
    5: ['#F4FDFF', '#3F9FE0', '#B9EEFF', '#FFFFFF', '#2A6CC0', '#7CCBF4'], 6: ['#FFE08A', '#F0600E', '#FFB040', '#3A2624', '#C83408', '#FF8A20'],
    7: ['#FFF4C8', '#0F7A4E', '#FFC53F', '#D8F8DC', '#0B4A34', '#48B884'], 8: ['#EAFBFF', '#2F6AA8', '#8FE4FF', '#14305C', '#FFFFFF', '#5AA6E0'],
    9: ['#FFF6E4', '#FF8A74', '#FFD9BC', '#1FA79A', '#FFFFFF', '#F2664F']}
DRUSE = {1: ('#2FA58C', '#E6FFF4'), 2: ('#E88410', '#FFF0B0'), 3: ('#18A890', '#D2FFF0'), 4: ('#7A1FE0', '#F4CCFF'), 5: ('#1C8CF0', '#EAFBFF'),
         6: ('#F04A08', '#FFE28A'), 7: ('#0FA85C', '#D4FFDC'), 8: ('#28A8F0', '#EAFCFF'), 9: ('#FF6A58', '#FFE6D4')}
LITTLE = 0.0095
QUICK = False
SOFT = {7: 1.2}       # cells of blur for blocks with thin steps
_shift = {}


def block(tier):
    k = SIZE.get(tier, 1.0)
    f = BLOCK[tier]
    return f if k == 1 else (lambda p: f(p / k) * k)


def skin(tier, body, points=None):
    """Paint a mesh as this place's stone. points: where each vertex lay in the whole block."""
    k = SIZE.get(tier, 1.0)
    keep = body.p
    body.p = (keep if points is None else points)
    if k == 1:
        paint = PAINT[tier](body)
    else:
        class Seen:  # the painter thinks in the block's own size
            p, n = body.p / k, body.n
            edge = staticmethod(lambda r: body.edge(r * k))
        paint = PAINT[tier](Seen)
    body.p = keep
    return paint


def finish(tier):
    return g.surface(0.08, FINISH[tier], bump=0.0 if tier == 7 else 0.12)   # on polished gold the bumps glitter


def settle(tier):
    """Every find of a place stands in the same spot, so they can take each other's place."""
    if tier not in _shift:
        b = Body(block(tier), h=0.03)
        low = (b.p @ g.UP).min()
        _shift[tier] = np.array([-(b.p[:, 0].max() + b.p[:, 0].min()) / 2, 0, (-g.FLOOR * 0.985 - low) / g.UP[2]])
    g.set_shift(_shift[tier])


_depths = {}


def depth_of(tier):
    """How deep a point lies in the stone as a whole: joints and gullies do not count as outside."""
    if tier not in _depths:
        _depths[tier] = depth_in(block(tier))
    return _depths[tier]


def depth_in(field):
    b = Body(field, 0.03)
    solid = np.pad(b.grid < 0, 8)
    solid = ndimage.binary_closing(solid, iterations=4)
    far = ndimage.gaussian_filter((ndimage.distance_transform_edt(solid) * b.h).astype(np.float32), 1.0)
    lo = b.lo - 8 * b.h
    return lambda p: ndimage.map_coordinates(far, ((p - lo) / b.h).T, order=1, mode='nearest')


def spots(body, n=12):
    """Ridges that would catch a glint: they stick out, face us and look to the lamp."""
    seen = g.project(body.p)
    e = body.edge(0.03)
    score = np.where((body.n @ g.TOCAM > 0.25) & (np.hypot(seen[:, 0], seen[:, 1]) < 0.86) & (seen[:, 1] < 0.45), e + 0.4 * body.n[:, 2] - 0.3 * body.n[:, 0], -9)
    out = []
    for i in np.argsort(-score):
        if score[i] < -1 or len(out) == n:
            break
        if all(np.hypot(*(seen[i] - q)) > 0.3 for q in out):
            out.append(seen[i])
    return flat(out)


def flat(pts):
    return [round(float(v), 3) for v in np.asarray(pts).ravel()]


def cut_paint(tier, paint, depth, pale, deep, p, skin_at):
    """Where a break shows the inside: a rind, a few bands of the place's agate, then light."""
    # skin_at is above -0.01 on the old outside, which keeps its stone however deep a gully runs
    k = np.where(skin_at < -0.012, depth + 0.02 * fbm(p, 5, 2, 3) - 0.01, 0)
    pal = AGATE[tier]
    for lo, c in ((0.030, pal[3]), (0.055, pal[0]), (0.085, pal[1]), (0.108, pal[2]), (0.135, '#FFFFFF')):
        paint.put(smooth(lo - 0.004, lo + 0.004, k), c, rough=0.15, metal=0.0)
    paint.put(smooth(0.15, 0.165, k), deep, emit=deep, k=0.4)
    paint.emit = np.where((k > 0.16)[:, None], mix(np.tile(col(pale), (len(p), 1)), col(deep), smooth(0.16, 0.3, k)) * 0.5, paint.emit * (k < 0.03)[:, None])


def make_common(tier, meta):
    b = Body(block(tier), LITTLE, soft=SOFT.get(tier, 0))
    g.mesh(b.p, b.f, skin(tier, b), finish(tier), normals=b.n)
    x = Crystals(tier * 5)
    trim_scaled(tier, x)
    x.build()
    seen = g.project(b.p)
    meta['outline'][str(tier)] = flat(g.outline(seen))
    meta['fx'][f'{tier}-common'] = {'veins': [], 'tips': [], 'win': [], 'spots': spots(b)}


def trim_scaled(tier, x):
    trim(tier, x)


def make_rare(tier, meta):
    """The block has cracked open along a line of its own, and blue light stands in the gap."""
    f = block(tier)
    deep = depth_of(tier)
    how = CRACK[tier]
    k = SIZE.get(tier, 1.0)
    line = how['line']
    wz, ww = np.array(how['wide']).T
    big = how.get('big', 1.0)  # on blue stone the seam has to be wider to be seen
    ww = ww * (1 + (big - 1) * 0.6)

    def side(p):
        return line(p / k) * k + 0.03 * fbm(p, 4.5, 2, 80 + tier)

    def gap(p):
        """Above zero where the stone has parted."""
        return np.interp(p[:, 2] / k, wz, ww) - np.abs(side(p))

    b = Body(lambda p: smax(f(p), gap(p), 0.014), LITTLE, soft=0.6)
    s = np.sign(side(b.p))
    paint = skin(tier, b)
    wide = gap(b.p)
    if how.get('lip'):  # on blue stone the light needs a dark edge to stand against
        lip = smooth(-0.165, -0.135, wide) * (f(b.p) > -0.02)
        paint.put(lip, how['lip'], rough=0.75)
        paint.emit = paint.emit * (1 - lip)[:, None]
    cut_paint(tier, paint, deep(b.p), *reversed(how.get('light', RARE)), b.p, f(b.p))
    if how.get('lip'):  # and dark walls behind the crystals
        paint.put((f(b.p) <= -0.012) * 1.0, how['lip'], rough=0.4, emit=how['lip'], k=0.15)
    foot = np.array([how.get('foot', 0.0), 0, -0.9])

    def part(p, s):
        a = s * how['gape']
        c, d = np.cos(a), np.sin(a)
        q = p - foot
        return np.stack([q[:, 0] * c + q[:, 2] * d, q[:, 1], -q[:, 0] * d + q[:, 2] * c], 1) + foot

    where = part(b.p, s)
    g.mesh(where, b.f, paint, finish(tier), normals=b.n)
    x = Crystals(tier * 5)
    trim_parted(tier, x, side, part, lambda p: gap(p) > -0.09)
    x.build()
    # points grow from both walls of the gap towards the light
    x = Crystals(tier * 7 + 2)
    rs = x.rs
    walls = np.where((np.abs(wide) < 0.016) & (deep(b.p) > 0.055) & (deep(b.p) < 0.34) & (b.n @ g.TOCAM > -0.35))[0]
    rs.shuffle(walls)
    kept, girth = np.zeros((0, 3)), np.zeros(0)
    hue = how.get('light', RARE)
    for size, apart in ((1.0, 0.115), (0.62, 0.062)):
        for i in walls:
            p = where[i]
            if len(kept) and np.min(np.sum((kept - p) ** 2, 1) / (0.5 * (girth + apart)) ** 2) < 1:
                continue
            kept, girth = np.vstack([kept, p]), np.append(girth, apart)
            room = float(np.interp(b.p[i, 2] / k, wz, ww)) + 0.03
            out = norm(b.n[i] * rs.uniform(0.35, 0.8) + g.TOCAM * 0.45 + (0, 0, rs.uniform(0.1, 0.9)))
            x.add(p - out * 0.03, out, size * room * rs.uniform(1.9, 2.7) + 0.03, size * min(0.062 * big, room * 0.5) * rs.uniform(0.85, 1.15), *hue,
                  glow=0.42 / big, tip=False, point=2.4)
    # and somewhere along it, never at the same spot on two stones, the longest have found their way out
    seen = g.project(where)
    ring = np.where((np.abs(wide) < 0.03) & (deep(b.p) > 0.03) & (deep(b.p) < 0.10) & (where[:, 1] < 0.25))[0]
    for (px, py), way, n, long in how['points']:
        root = where[ring[np.argmin(np.hypot(seen[ring, 0] - px, seen[ring, 1] - py))]]
        way = norm(np.array(way) * (1, 0.6, 1))
        u, v, w = g.basis(way)
        for j in range(n):
            a = j * 2.4 + tier
            off = 0 if j == 0 else 0.045 + 0.011 * j
            fan = u * math.cos(a) + v * math.sin(a)
            x.add(root + fan * off * 0.8 - w * 0.07, norm(w + fan * off * 5), long * (1.4 if j == 0 else rs.uniform(0.6, 1.1)) * (1 + (big - 1) * 0.5) + 0.07,
                  (0.066 if j == 0 else rs.uniform(0.042, 0.056)) * big, *hue, glow=0.42 / big, tip=j < 3, point=2.6)
    x.build(glow=1.8)
    core = Body(lambda p: smax(0.2 - deep(p), np.abs(side(p)) - 0.10, 0.03), 0.03)
    glow = Paint(len(core.p), '#0A3FA8', 0.3)
    glow.emit[:] = col(how.get('heart', '#0E62E0')) * 0.4
    g.mesh(core.p, core.f, glow, g.surface(0.0, 0.2, 2.0, ao=False, bump=0.0))
    # the course of the gap, from the crown down: the game sends its light along it
    front = ring[where[ring, 1] < np.quantile(where[ring, 1], 0.6)]
    front = front[np.argsort(-where[front, 2])]
    course = [np.median(seen[part_], axis=0) for part_ in np.array_split(front, 11)]
    meta['fx'][f'{tier}-rare'] = {'veins': [flat(course)], 'tips': flat(g.project(np.array(x.tips))), 'win': [], 'spots': spots(b, 9)}


def trim_parted(tier, x, side, part, lost):
    """The dressing of the place moves with the half it stands on."""
    import bpy
    before = set(bpy.data.objects)
    trim(tier, x)
    if x.v:
        v = np.array(x.v)
        for face in x.f:  # a point goes with its foot
            s = np.sign(side(v[face[:1]]))
            v[face] = part(v[face], np.repeat(s, len(face)))
        x.v = list(v)
    for o in set(bpy.data.objects) - before:
        n = len(o.data.vertices)
        v = np.empty(n * 3, np.float32)
        o.data.vertices.foreach_get('co', v)
        v = v.reshape(-1, 3) - g.SHIFT
        if n < 2000 and lost(v.mean(0)[None])[0]:   # a flower that grew where the crack runs
            bpy.data.objects.remove(o)
            continue
        s = np.sign(side(v.mean(0)[None]))
        o.data.vertices.foreach_set('co', (part(v, np.repeat(s, n)) + g.SHIFT).astype(np.float32).ravel())
        o.data.update()


def make_epic(tier, meta):
    """Its crystals have broken through and stand as a crown on one side, past the outline."""
    f = block(tier)
    way, long, wide, sides, point, blade = CROWN[tier]
    rs = np.random.RandomState(tier * 3 + 1)
    kw = {'sides': sides, 'point': point, 'flat': blade}
    x = Crystals(tier * 11 + 4)
    lean = way * 0.62
    root = hit(f, (lean, -0.3, 1.0))
    axis = norm((way * 0.42, -0.12, 1.0))
    feet = []
    rows = [(0.0, 0.0, 1.0, 1.0)] + [(s * 0.23, -0.06, 0.78, 0.86) for s in (-1, 1)] + [(s * 0.45, -0.02, 0.56, 0.72) for s in (-1, 1)] + \
           [(-0.12, -0.32, 0.5, 0.7), (0.14, -0.34, 0.42, 0.66), (0.34, -0.3, 0.34, 0.6), (-0.34, -0.28, 0.36, 0.6), (0.62, -0.05, 0.36, 0.55), (-0.6, -0.1, 0.3, 0.5)]
    for u, v, ln, w in rows:
        a = hit(f, norm((lean + u, -0.3 + v * 1.6, 1.0)))
        out = norm(axis + np.array([u * 1.15, v * 1.3, -abs(u) * 0.25]))
        ln *= rs.uniform(0.92, 1.06)
        x.add(a - out * 0.05, out, long * ln + 0.05, wide * w, *EPIC, glow=0.2, **kw)
        feet.append(a)
    for i in range(34):  # a skirt of small ones where the stone has burst
        a = hit(f, norm((lean + rs.normal() * 0.36, -0.35 + rs.normal() * 0.33, 1.0)))
        out = norm(axis * 0.8 + (a - root) * 1.6 + rs.normal(size=3) * 0.2)
        x.add(a - out * 0.02, out, rs.uniform(0.09, 0.2), wide * rs.uniform(0.28, 0.42), *EPIC, glow=0.28, tip=False, **kw)
        feet.append(a)
    b = Body(f, LITTLE, soft=SOFT.get(tier, 0))
    paint = skin(tier, b)
    near = np.min([np.linalg.norm(b.p - a, axis=1) for a in feet], 0)
    near = near + 0.05 * fbm(b.p, 5, 2, 91)
    paint.put(smooth(0.2, 0.08, near) * 0.85, '#4A1090', rough=0.3)
    paint.put(smooth(0.12, 0.05, near), '#B05CF5', rough=0.2, emit='#9A3CFF', k=0.3)
    # light runs out from under the crown through a few cracks
    f1, f2, _ = cells(b.p + 0.05 * fbm(b.p, 3, 2, 92)[:, None], 2.6, 40 + tier)
    vein = (1 - smooth(0.02, 0.06, f2 - f1)) * smooth(0.55, 0.2, near)
    paint.put(vein, '#D79AFF', emit='#A848FF', k=0.8)
    g.mesh(b.p, b.f, paint, finish(tier), normals=b.n)
    y = Crystals(tier * 5)
    trim_clear(tier, y, root)
    y.build()
    x.build(glow=1.7)
    tips = sorted(g.project(np.array(x.tips)).tolist(), key=lambda t: t[1])[:8]
    meta['fx'][f'{tier}-epic'] = {'veins': [], 'tips': flat(tips), 'win': [], 'spots': spots(b, 9)}


def trim_clear(tier, x, root):
    """The place's dressing, without what the crown has pushed aside."""
    import bpy
    before = set(bpy.data.objects)
    trim(tier, x)
    for o in set(bpy.data.objects) - before:
        n = len(o.data.vertices)
        v = np.empty(n * 3, np.float32)
        o.data.vertices.foreach_get('co', v)
        if np.linalg.norm((v.reshape(-1, 3) - g.SHIFT).mean(0) - root) < 0.42:
            bpy.data.objects.remove(o)


def make_mythic(tier, meta):
    """The shell has come apart into plates that float a finger off a burning core."""
    whole_skin()
    f, deep = block(tier), depth_of(tier)
    seeds = fib(15, 4 + tier, 0.16)
    # the plate nearest to the upper right front is missing: there the core lies open
    gone = int(np.argmax(seeds @ norm((0.30, -1.0, 0.22))))

    def which(p):
        d = norm(p - (0, 0, -0.05)) + 0.07 * np.stack([fbm(p, 2.6, 2, s) for s in (95, 96, 97)], 1)
        dot = d @ seeds.T
        two = np.partition(dot, -2, axis=1)[:, -2:]
        return np.argmax(dot, 1), (two[:, 1] - two[:, 0]) * np.linalg.norm(p, axis=1) * 0.75

    def plates(p):
        who, wall = which(p)
        d = f(p)
        shell = smax(smax(d, deep(p) - 0.2, 0.02), 0.014 - wall, 0.02)
        return np.where(who == gone, np.maximum(shell, 0.03), shell)

    b = Body(plates, LITTLE, soft=SOFT.get(tier, 0))
    who, _ = which(b.p)
    paint = skin(tier, b)
    cut_paint(tier, paint, deep(b.p) * 0.85, '#FFC040', '#F08A10', b.p, f(b.p))
    rs = np.random.RandomState(tier + 50)
    off = np.array([s * rs.uniform(0.13, 0.19) + (0, 0, 0.05 + 0.14 * max(0, s[2])) for s in seeds])
    turn = [rot(norm(rs.normal(size=3)), rs.uniform(-0.13, 0.13)) for _ in seeds]
    small = 0.83      # so that the plates still fit into the picture
    out = np.empty_like(b.p)
    for i in range(len(seeds)):
        m = who == i
        if m.any():
            mid = b.p[m].mean(0)
            out[m] = (((b.p[m] - mid) @ turn[i]) + mid) * small + off[i]
            b.n[m] = b.n[m] @ turn[i]
    lift = np.array([0, 0, 0.02])
    g.mesh(out + lift, b.f, paint, finish(tier), normals=b.n)
    # the core: a cut gem, gold with the light inside
    core = Body(lambda p: planes(p, fib(26, 3, 0.12), np.full(26, 0.53), 0.008), 0.02)
    k = Paint(len(core.p), '#FFB020', 0.08, 0.1)
    e = core.edge(0.03)
    face = core.n @ norm((-0.5, -0.5, 0.7))
    k.col = mix(np.tile(col('#F08000'), (len(core.p), 1)), col('#FFD84E'), smooth(-0.4, 0.9, face))
    k.put(smooth(0.1, 0.4, e), '#FFFBE0')
    k.emit = k.col * 0.36
    g.mesh(core.p + lift, core.f, k, g.surface(0.0, 1.0, 1.6, 0.04, ao=False, bump=0.0))
    x = Crystals(tier * 9)
    for d in fib(26, 7, 0.2):
        x.add(d * 0.46 + lift, d, x.rs.uniform(0.24, 0.40), x.rs.uniform(0.07, 0.11), '#FF9A10', '#FFF8C4', glow=0.36, tip=d[1] < 0)
    x.build(glow=1.5)
    # crumbs that hang about it
    y = Crystals(tier)
    for i in range(9):
        a = i * 2.4 + 0.5
        c = np.array([math.cos(a) * rs.uniform(0.98, 1.12), rs.uniform(-0.4, 0.1), math.sin(a) * rs.uniform(0.72, 0.95) + 0.1])
        y.add(c, norm(rs.normal(size=3)), rs.uniform(0.07, 0.12), rs.uniform(0.028, 0.045), '#FFA010', '#FFF6C0', glow=0.5, point=1.4)
    y.build()
    mid = g.project((seeds[gone] * 0.5 + lift)[None])[0]
    meta['fx'][f'{tier}-mythic'] = {'veins': [], 'tips': flat(g.project(np.array(y.tips))), 'win': flat([mid[0], mid[1], 0.34, 0.32]), 'spots': spots(b, 9)}


def one_heart(shards, k=1.0):
    """The shards of ice stand apart: one more in their midst gives a knife or a mould something solid."""
    d = fib(16, 5, 0.2)
    h = np.random.RandomState(5).uniform(0.62, 0.72, 16) * k
    return lambda p: smin(shards(p), planes(p - (0, 0, -0.06), d, h, 0.02), 0.03)


def make_golden(tier, meta):
    """The block under poured gold: it keeps the outline of its place, large facets are cast on it, the last of the melt
    still runs down, and at the foot the stone of the place looks out."""
    whole_skin()
    f = one_heart(block(tier)) if tier == 5 else block(tier)
    if tier == 2:  # the melt has filled the joints between the columns
        f = lambda p: basalt(p) - 0.008
    raw = Body(f, 0.04)
    d = fib(24, {5: 71}.get(tier, 60 + tier), 0.14)
    h = np.array([np.quantile(raw.p @ n, 0.992) for n in d]) * np.random.RandomState(tier).uniform(0.88, 0.97, 24)

    rs = np.random.RandomState(tier + 40)
    feet = [(a + rs.uniform(-0.14, 0.14), rs.uniform(0.12, 0.19), rs.uniform(0.10, 0.42)) for a in np.linspace(-2.7, 2.7, 9)]

    def poured(p):
        """Above zero where the gold has run."""
        a = np.arctan2(p[:, 0], -p[:, 1])
        return p[:, 2] + 0.14 + 0.05 * np.sin(a * 3 + tier) + sum(ln * np.exp(-((a - at) / w) ** 4) for at, w, ln in feet)

    def cast(p):
        return smax(f(p) * 0.9, planes(p, d, h, 0.02) - 0.2 * smooth(0.02, -0.03, poured(p)), 0.015)

    rs = np.random.RandomState({5: 23}.get(tier, tier + 7))
    runs = [(a + rs.uniform(-0.12, 0.12), rs.uniform(0.11, 0.17), rs.uniform(0.28, 0.85)) for a in np.linspace(-2.6, 2.6, 9)]

    def melt(p):
        a = np.arctan2(p[:, 0], -p[:, 1])
        hem = 0.42 + 0.05 * np.sin(a * 5) - sum(ln * np.exp(-((a - at) / w) ** 4) for at, w, ln in runs)
        near = np.min([np.hypot((a - at) * 0.75, p[:, 2] - (0.42 - ln * 0.93)) for at, w, ln in runs], 0)
        return smooth(-0.01, 0.10, p[:, 2] - hem) * (0.038 + 0.03 * smooth(0.16, 0.0, near) + 0.05 * fbm(p, 2.1, 2, 67))

    b = Body(lambda p: cast(p) - melt(p) - 0.035 * smooth(-0.015, 0.05, poured(p)), LITTLE, soft=0.8)
    m = smooth(0.006, 0.02, melt(b.p))
    paint = Paint(len(b.p), '#F2A516', 0.3, 0.93)
    paint.col = two_tone(b.p, '#FFA814', '#FFB82A', '#FFC840', 1.3, 66)
    e = b.edge(0.02)
    paint.put(smooth(0.08, 0.4, e), '#FFF4C4', rough=0.12)
    paint.put(smooth(0.1, 0.6, -e) * 0.8, '#A55A06')
    paint.put(m, '#FFCB3C', rough=0.2, metal=0.9)
    paint.put(m * smooth(0.2, 0.8, e), '#FFF7D0')
    stone, bare = skin(tier, b), smooth(0.004, -0.008, poured(b.p))
    paint.col = mix(paint.col, stone.col, bare)
    paint.rough, paint.metal = (x * (1 - bare) + y * bare for x, y in ((paint.rough, stone.rough), (paint.metal, stone.metal)))
    paint.emit = stone.emit * bare[:, None]
    paint.put(smooth(-0.06, -0.008, poured(b.p)) * bare * 0.6, '#3A1C08')  # the shade under the hem of the gold
    g.mesh(b.p, b.f, paint, g.surface(0.03, 0.6, ao=True, bump=0.0, coat_rough=0.05), normals=b.n)
    meta['fx'][f'{tier}-golden'] = {'veins': [], 'tips': [], 'win': [], 'spots': spots(b, 12)}


ALL_HOLES = (tuple(HOLES4), tuple(BORED))


def whole_skin():
    """No peep-holes and no holes bored by the sea: on a cut, a cast or a floating piece they only look like faults."""
    global HOLES4, BORED
    HOLES4, BORED = [], []


def make_half(tier, meta):
    """The left half, its cut face turned to us: the place's rind, its agate, and a hollow full of points."""
    whole_skin()
    f, deep = block(tier), depth_of(tier)
    if tier == 5:
        f = one_heart(f)
        deep = depth_in(f)
    turn = rot((0, 0, 1), math.radians(-40))
    wall = {2: 0.23, 3: 0.23, 5: 0.24}.get(tier, 0.25)
    cut = {5: 0.05}.get(tier, 0.0)  # where the knife goes in: through the middle, or beside a thin place

    def ragged(p):
        return deep(p) + 0.028 * fbm(p, 2.4, 2, 33) + 0.012 * fbm(p, 7, 2, 34)

    def half(p):
        hollow = wall - ragged(p)
        return smax(smax(f(p), p[:, 0] - cut, 0.012), -hollow * 0.9, 0.018)

    b = Body(half, LITTLE, soft=SOFT.get(tier, 0))
    paint = skin(tier, b)
    k = ragged(b.p)
    x0 = b.p[:, 0] - cut
    on = smooth(-0.022, -0.006, x0)
    pal = AGATE[tier]
    rs = np.random.RandomState(tier + 3)
    paint.put(on, pal[3], rough=0.12, metal=0.0)
    paint.emit *= 1 - on[:, None]
    lo, i = 0.045, 0
    while lo < wall - 0.045:  # many bands, no two of the same width
        paint.put(on * smooth(lo - 0.003, lo + 0.003, k), pal[(i * 2 + i // 3) % 6], rough=0.12)
        lo += rs.uniform(0.011, 0.027)
        i += 1
    paint.put(on * smooth(wall - 0.048, wall - 0.040, k), '#FFFFFF', rough=0.1)
    deepc, pale = DRUSE[tier]
    paint.put(on * smooth(wall - 0.022, wall - 0.004, k), pale, rough=0.1)
    inside = smooth(wall - 0.012, wall + 0.006, k) * (1 - on)
    paint.put(inside, col(deepc) * 0.62, rough=0.2, emit=deepc, k=0.3)
    x = Crystals(tier * 5 + 3)
    r2 = x.rs
    lining = np.where((k > wall - 0.02) & (x0 < -0.02) & (deep(b.p) > wall * 0.8) & (b.n @ np.array([1.0, 0, 0]) > -0.55))[0]
    r2.shuffle(lining)
    kept = []
    for size, gap, n in ((1.0, 0.17, 26), (0.62, 0.10, 90), (0.4, 0.055, 260)):
        put = 0
        for i in lining:
            p = b.p[i]
            if put == n:
                break
            if kept and min(np.sum((p - q) ** 2) / (0.5 * (g_ + gap)) ** 2 for q, g_ in kept) < 1:
                continue
            kept.append((p, gap))
            out = norm(b.n[i] + np.array([0.55, 0, 0]) + r2.normal(size=3) * 0.16)
            room = max(0.05, cut - p[0] + 0.10)      # points may look out of the hollow, not far
            ln = min(0.34 * size * r2.uniform(0.75, 1.2), room / max(0.3, out[0]))
            shade = col(deepc) * r2.uniform(0.75, 1.15)
            x.add(p, out, ln, 0.075 * size * r2.uniform(0.8, 1.15), np.clip(shade * 1.1, 0, 1), pale, glow=0.5, tip=False, point=1.8)
            put += 1
    # stand it on the bench, middle of the picture
    v = b.p @ turn.T
    low = (v @ g.UP).min()
    g.set_shift((-(v[:, 0].max() + v[:, 0].min()) / 2, 0, (-g.FLOOR * 0.985 - low) / g.UP[2]))
    g.mesh(v, b.f, paint, finish(tier), normals=b.n @ turn.T)
    x.v = list(np.array(x.v) @ turn.T)
    x.build(glow=1.7)

    def ring(at):
        out = []
        for a in np.arange(48) * TAU / 48:
            line = np.outer(np.linspace(0, 1.25, 160), (0, math.cos(a), math.sin(a))) + (cut, 0, 0)
            far = np.where(ragged(line) > at)[0]
            out.append(line[far[-1]] if len(far) else line[0])
        return flat(g.project(np.array(out) @ turn.T))

    mid = g.project(np.array([[cut - 0.18, 0, 0.0]]) @ turn.T)[0]
    meta['half'][str(tier)] = {'face': ring(0.045), 'cave': ring(wall), 'mid': flat(mid)}


def make_bowl(tier, meta):
    """What stays on the bench when the lid is off: the lower half in its place, its hollow open to the lamp."""
    f, deep = block(tier), depth_of(tier)
    tip = math.radians(15)      # the cut leans to us, so that more of the hollow is seen
    up = np.array([0, -math.sin(tip), math.cos(tip)])
    back = np.array([0, math.cos(tip), math.sin(tip)])
    mid = np.array([0, 0, 0.04 / g.UP[2] - g.SHIFT[2]])     # the height the game parts it at: CUT in geodeShell.ts
    wall = {2: 0.20, 3: 0.20}.get(tier, 0.22)

    def over(p):
        return (p - mid) @ up + 0.016 * fbm(p, 4.5, 2, 35)

    def ragged(p):
        return deep(p) + 0.028 * fbm(p, 2.4, 2, 33) + 0.012 * fbm(p, 7, 2, 34)

    b = Body(lambda p: smax(smax(f(p), over(p), 0.014), (ragged(p) - wall) * 0.9, 0.018), LITTLE, soft=SOFT.get(tier, 0))
    paint = skin(tier, b)
    k, h = ragged(b.p), over(b.p)
    on = smooth(-0.022, -0.006, h)
    pal = AGATE[tier]
    rs = np.random.RandomState(tier + 3)
    paint.put(on, pal[3], rough=0.14, metal=0.0)
    paint.emit *= 1 - on[:, None]
    lo, i = 0.04, 0
    while lo < wall - 0.04:
        paint.put(on * smooth(lo - 0.004, lo + 0.004, k), pal[(i * 2 + i // 3) % 6], rough=0.14)
        lo += rs.uniform(0.014, 0.028)
        i += 1
    deepc, pale = DRUSE[tier]
    paint.put(on * smooth(wall - 0.044, wall - 0.034, k), '#FFFFFF', rough=0.12)
    paint.put(on * smooth(wall - 0.020, wall - 0.004, k), pale, rough=0.12)
    inside = smooth(wall - 0.012, wall + 0.006, k) * (1 - on)
    paint.put(inside, col(deepc) * 0.62, rough=0.2, emit=deepc, k=0.3)
    x = Crystals(tier * 5 + 9)
    r2 = x.rs
    lining = np.where((k > wall - 0.02) & (h < -0.02) & (deep(b.p) > wall * 0.8) & (b.n @ up > -0.5) & (b.n @ g.TOCAM > -0.5))[0]
    r2.shuffle(lining)
    kept, girth = np.zeros((0, 3)), np.zeros(0)
    for size, gap, n in ((1.0, 0.17, 24), (0.62, 0.10, 90), (0.4, 0.06, 240)):
        put = 0
        for i in lining:
            p = b.p[i]
            if put == n:
                break
            if len(kept) and np.min(np.sum((kept - p) ** 2, 1) / (0.5 * (girth + gap)) ** 2) < 1:
                continue
            kept, girth = np.vstack([kept, p]), np.append(girth, gap)
            out = norm(b.n[i] + up * 0.8 + r2.normal(size=3) * 0.16)
            ln = min(0.36 * size * r2.uniform(0.75, 1.2), max(0.05, 0.15 - h[i]) / max(0.3, out @ up))
            shade = col(deepc) * r2.uniform(0.75, 1.15)
            x.add(p, out, ln, 0.078 * size * r2.uniform(0.8, 1.15), np.clip(shade * 1.1, 0, 1), pale, glow=0.5, tip=False, point=1.8)
            put += 1
    g.mesh(b.p, b.f, paint, finish(tier), normals=b.n)
    x.build(glow=1.7)
    y = Crystals(tier * 5)
    trim_below(tier, y, lambda p: (p - mid) @ up)
    y.build()

    def ring(inside):
        out = []
        for a in np.arange(48) * TAU / 48:
            line = mid + np.outer(np.linspace(0, 1.3, 260), math.cos(a) * np.array([1.0, 0, 0]) - math.sin(a) * back)
            far = np.where(inside(line))[0]
            out.append(line[far[-1]] if len(far) else line[0])
        out = np.array(out)
        for _ in range(2):
            out = (np.roll(out, 1, 0) + 2 * out + np.roll(out, -1, 0)) / 4
        return flat(g.project(out))

    meta['bowl'][str(tier)] = {'lip': ring(lambda p: f(p) < 0), 'cave': ring(lambda p: ragged(p) > wall), 'mid': flat(g.project(mid[None])[0])}


def trim_below(tier, x, over):
    """The dressing of the place, without what went off with the lid."""
    import bpy
    before = set(bpy.data.objects)
    trim(tier, x)
    if x.v:
        v = np.array(x.v)
        x.f = [face for face in x.f if over(v[face]).max() < 0]
    for o in set(bpy.data.objects) - before:
        n = len(o.data.vertices)
        v = np.empty(n * 3, np.float32)
        o.data.vertices.foreach_get('co', v)
        if over(v.reshape(-1, 3) - g.SHIFT).max() > 0:
            bpy.data.objects.remove(o)


def ghost(tier):
    """The block itself, seen by nothing but its shape: what lies behind it is hidden."""
    b = Body(block(tier), 0.016)
    o = g.mesh(b.p, b.f, Paint(len(b.p)), finish(tier))
    o.is_holdout = True
    return b


def make_studded(tier, meta):
    """Five set gems on a gold chain round the middle; the stone and its cracks stay in sight."""
    ghost(tier)
    colours = [('#1660E8', '#C4E2FF'), ('#F09000', '#FFF0B0'), ('#E0142E', '#FFC0C4'), ('#10A85A', '#C8FFDC'), ('#18B8D0', '#D6FBFF')]
    r = 0.098
    spots_ = []

    up = norm((-0.10, 0.10, 1.0))
    ax = norm(np.array([1.0, 0, 0]) - up * up[0])
    line, _ = taut(tier, (np.array([0.0, 0, -0.10]), ax, np.cross(up, ax)))

    def lay(a, lift):
        p = line[int(round((a - math.pi / 2) % TAU / TAU * 159))]
        return p + norm((p[0], p[1], 0)) * lift

    for a, c in zip(np.radians([-64, -32, 0, 32, 64]), colours):
        p = lay(a, 0.045)
        out = norm(np.array([math.sin(a), -math.cos(a), 0.12]) + 0.25 * g.TOCAM)
        big = r * (1.12 if abs(a) < 0.1 else 1.0)
        u, v, w = g.basis(out)
        ring = [p + (u * math.cos(t) + v * math.sin(t)) * big * 1.10 for t in np.linspace(0, TAU, 33)]
        g.tube(ring, big * 0.24, '#FFC53F', rough=0.2, metal=1.0, sides=10)
        for t in np.arange(4) * TAU / 4 + 0.4:
            g.ball(p + (u * math.cos(t) + v * math.sin(t)) * big * 1.02 + w * big * 0.26, big * 0.17, '#FFE08A', rough=0.15, metal=1.0)
        jewel(p + w * big * 0.05, w, big, *c)
        q = g.project(p[None])[0]
        spots_ += [float(q[0]), float(q[1]), big]
    for lift in (0.028, -0.028):
        pts = []
        for a in np.radians(np.linspace(-84, 84, 70)):
            p = lay(a, 0.035)
            pts.append(p + np.array([0, 0, lift]))
        pts = np.array(pts)
        for _ in range(3):  # a chain hangs taut over the hollows
            pts[1:-1] = (pts[:-2] + pts[2:] + pts[1:-1] * 2) / 4
        g.tube(pts, 0.017, '#F5B53A', rough=0.22, metal=1.0, sides=8)
    meta['trait'].setdefault('gems', {})[str(tier)] = flat(spots_)


def jewel(at, axis, r, deep, pale):
    """A round cut stone: table, star, kites and girdle, each face its own value."""
    x = Crystals(1)
    u, v, w = g.basis(axis)
    ring = lambda k, h, off: [at + (u * math.cos((i + off) * TAU / 8) + v * math.sin((i + off) * TAU / 8)) * r * k + w * r * h for i in range(8)]
    base, mid, table = ring(1.0, 0.0, 0), ring(0.82, 0.34, 0.5), ring(0.52, 0.5, 0)
    dc, pc = col(deep), col(pale)

    def face(pts, t):
        n = norm(np.cross(pts[1] - pts[0], pts[2] - pts[0]))
        n = n if n @ w > 0 else -n
        lit = float(n @ norm((-0.62, -0.5, 0.6)))
        c = mix(dc * 0.72, pc, np.clip(0.75 * smooth(0.35, 0.98, lit) + t, 0, 1))
        x._face(pts, [np.clip(c, 0, 1)] * len(pts), [dc * 0.22] * len(pts))

    for i in range(8):
        j = (i + 1) % 8
        face([base[i], base[j], mid[i]], 0.0)
        face([mid[i], base[j], mid[j]], 0.08)
        face([mid[i], mid[j], table[j]], 0.05)
        face([table[i], mid[i], table[j]], 0.12)
    face(table, 0.16)
    x.build(metal=0.1, rough=0.05, coat=1.0, glow=1.4)


def strap(points, outs, side, wide, thick, rivets, iron):
    """A flat band of iron with rounded edges along points; outs: which way is off the stone."""
    profile = [(-0.5, 0.0), (-0.5, 0.6), (-0.40, 1.0), (-0.28, 1.0), (-0.22, 0.78), (0.22, 0.78), (0.28, 1.0), (0.40, 1.0), (0.5, 0.6), (0.5, 0.0)]
    tone = [0.4, 0.75, 1.5, 1.25, 0.72, 0.8, 1.15, 1.3, 0.6, 0.35]
    v, c, f = [], [], []
    n = len(profile)
    for p, o in zip(points, outs):
        for (a, h), t in zip(profile, tone):
            v.append(p + side * a * wide + o * h * thick)
            c.append(np.clip(col(iron) * t, 0, 1))
    for i in range(len(points) - 1):
        for k in range(n - 1):
            a = i * n + k
            f.append([a, a + 1, a + n + 1, a + n])
    paint = Paint(len(v), rough=0.34, metal=0.75)
    paint.col = np.array(c)
    g.mesh(v, f, paint, g.surface(0.12, 0.3, bump=0.05))
    for i in rivets:
        i = int(i)
        g.ball(points[i] + outs[i] * thick * 0.85, wide * 0.17, '#FFC53F', rough=0.2, metal=1.0, axis=outs[i], squash=0.7)


def taut(tier, plane):
    """The line a band takes round the stone in this plane (origin, two axes): it spans the hollows."""
    from scipy.spatial import ConvexHull
    o, a, b = plane
    f = block(tier)
    pts = []
    for t in np.linspace(0, TAU, 150, endpoint=False):
        d = a * math.cos(t) + b * math.sin(t)
        r = np.linspace(1.5, 0, 260)
        val = f(o + np.outer(r, d))
        i = int(np.argmax(val < 0))
        pts.append((r[i] * math.cos(t), r[i] * math.sin(t)))
    pts = np.array(pts)
    hull = pts[ConvexHull(pts).vertices]
    line = []
    for t in np.linspace(0, TAU, 160):  # where a ray leaves the hull
        d = np.array([math.cos(t), math.sin(t)])
        best = 0
        for i in range(len(hull)):
            p, q = hull[i], hull[(i + 1) % len(hull)]
            m = np.array([d, p - q]).T
            if abs(np.linalg.det(m)) > 1e-9:
                k, s = np.linalg.solve(m, p)
                if k > 0 and -1e-6 <= s <= 1 + 1e-6:
                    best = max(best, k)
        line.append(d * best)
    line = np.array(line)
    for _ in range(6):
        line[1:-1] = (line[:-2] + line[2:] + 2 * line[1:-1]) / 4
    step = norm(np.gradient(line, axis=0))
    outs = np.stack([step[:, 1], -step[:, 0]], 1)
    lift = lambda q: np.outer(q[:, 0], a) + np.outer(q[:, 1], b)
    return o + lift(line), lift(outs)


def make_armor(tier, meta):
    """Two iron hoops, a strap over the top and a lock where they meet."""
    ghost(tier)
    iron = '#7C8CA4'
    ex, ey, ez = np.eye(3)
    mids = []
    for z, tilt in ((0.26, 0.05), (-0.30, -0.04)):
        up = norm((-tilt, 0.0, 1.0))
        a = norm(ex - up * (ex @ up))
        p, o = taut(tier, (np.array([0.0, 0, z]), a, np.cross(up, a)))
        mids.append(p[np.argmin(np.abs(p[:, 0]) + 10 * (p[:, 1] > 0))])
        near = p[:, 1] < 0.12       # what runs round the back is never seen
        strap(p[near] + o[near] * 0.02, o[near], up, 0.15, 0.05, range(5, near.sum(), 11), iron)
    p, o = taut(tier, (np.array([0.0, 0, -0.02]), -ey, ez))
    near = np.roll(p[:, 1] < 0.12, 60)
    strap(np.roll(p, 60, 0)[near], np.roll(o, 60, 0)[near], ex, 0.15, 0.062, range(4, near.sum(), 10), '#8898B0')
    # the lock hangs on the upper crossing
    front = p[(p[:, 1] < 0) & (p[:, 2] < mids[0][2] + 0.05) & (p[:, 2] > mids[1][2] - 0.05)][:, 1].min()
    at = np.array([0, min(front, mids[0][1], mids[1][1]) - 0.10, mids[0][2] - 0.24])
    g.tube([at + (0.095 * math.cos(t), 0, 0.09 + 0.13 * math.sin(t)) for t in np.linspace(0, math.pi, 18)], 0.03, '#C8D4E6', rough=0.25, metal=1.0)
    body = Body(lambda q: smax(smax(np.abs(q[:, 0] - at[0]) - 0.165, np.abs(q[:, 1] - at[1]) - 0.07, 0.05), np.abs(q[:, 2] - at[2] + 0.05) - 0.15, 0.05), 0.012,
                lo=at - 0.3, hi=at + 0.3)
    paint = Paint(len(body.p), '#F0A81E', 0.22, 1.0)
    paint.put(smooth(0.1, 0.5, body.edge(0.03)), '#FFE9A0')
    q = body.p - at
    hole = np.minimum(np.hypot(q[:, 0], q[:, 2] + 0.02) - 0.036, np.maximum(np.abs(q[:, 0]) - 0.016, np.abs(q[:, 2] + 0.07) - 0.055))
    paint.put(smooth(0.006, -0.002, np.abs(hole) - 0.012) * (q[:, 1] < 0), '#A8620C')
    paint.put(smooth(0.004, -0.004, hole) * (q[:, 1] < 0), '#1A0C06', metal=0.0, rough=0.9)
    g.mesh(body.p, body.f, paint, g.surface(0.03, 0.5, bump=0.0))
    # what flies off at the first blow: the corners, and the lock in the middle
    x, y = g.project(mids[0][None])[0]
    y2 = g.project(mids[1][None])[0][1]
    w, h = 0.16, (y + y2) / 2
    parts = [[-1.25, -1.2, x - 0.08, -1.2, x - 0.08, h, -1.25, h], [x + 0.08, -1.2, 1.25, -1.2, 1.25, h, x + 0.08, h],
             [-1.25, h, x - 0.08, h, x - 0.08, 1.0, -1.25, 1.0], [x + 0.08, h, 1.25, h, 1.25, 1.0, x + 0.08, 1.0],
             [x - 0.08, -1.2, x + 0.08, -1.2, x + 0.08, y - 0.1, x - 0.08, y - 0.1], [x - w - 0.03, y - 0.1, x + w + 0.03, y - 0.1, x + w + 0.03, h + 0.1, x - w - 0.03, h + 0.1],
             [x - 0.08, h + 0.1, x + 0.08, h + 0.1, x + 0.08, 1.0, x - 0.08, 1.0]]
    meta['trait'].setdefault('armor', {})[str(tier)] = [flat(p) for p in parts]


# where a rock that takes more than one blow chips: picture units, size
SCARS = [((0.36, -0.30), 0.21), ((-0.34, -0.04), 0.23), ((0.10, 0.22), 0.20)]


def make_scars(tier, _meta):
    """Three wounds, one for each blow: a chip knocked out of the stone down to its druse. Cut out as overlays; the game draws the cracks."""
    f, deep = block(tier), depth_of(tier)
    places = []
    for i, ((x, y), r) in enumerate(SCARS):
        z = -y / g.UP[2] - g.SHIFT[2]
        start = np.array([x - g.SHIFT[0], 0, z])
        ray = start + np.outer(np.linspace(1.6, -0.6, 500), g.TOCAM)
        at = ray[int(np.argmax(f(ray) < 0))]
        u, v, w = g.basis(g.TOCAM)
        places.append((at, u, v, w, r))

    def wound(p, i):
        at, u, v, w, r = places[i]
        q = p - at
        a, b, c = q @ u, q @ v, q @ w
        chip = np.sqrt((a / r) ** 2 + (b / (r * 0.82)) ** 2 + (c / (r * 0.62)) ** 2) * (1 + 0.45 * fbm(p, 4.2, 2, 70 + i)) - 1
        return chip * r * 0.6

    def hurt(p):
        d = f(p)
        for i in range(3):
            d = smax(d, -wound(p, i), 0.02)
        return d

    b = Body(hurt, LITTLE, soft=SOFT.get(tier, 0))
    paint = skin(tier, b)
    masks = []
    deepc = DRUSE[tier][0]
    for i in range(3):
        chip = wound(b.p, i)
        inside = smooth(-0.006, -0.016, f(b.p))
        k = deep(b.p) + 0.014 * fbm(b.p, 5, 2, 8)
        m = inside * smooth(0.02, 0.006, chip)
        pal = AGATE[tier]
        paint.put(m, pal[3], rough=0.2, metal=0.0)
        for lo, c in ((0.030, pal[0]), (0.048, pal[1]), (0.062, pal[2]), (0.080, deepc)):
            paint.put(m * smooth(lo - 0.004, lo + 0.004, k), c, rough=0.15)
        touched = (chip < 0.035) & (b.n @ g.TOCAM > -0.2)
        masks.append(g.project(b.p[touched]))
    g.mesh(b.p, b.f, paint, finish(tier), normals=b.n)
    x = Crystals(tier * 5)
    trim(tier, x)
    x.build()
    size = 240 if QUICK else 640
    pic = g.photograph(f'{tier}-hurt', bloom=0.35, ink=0, rim=0)
    whole = np.asarray(pic).astype(float)
    folder = g.SCRATCH or os.path.join(rig.ASSETS, 'geode')
    os.remove(os.path.join(folder, f'{tier}-hurt.webp'))
    for i, pts in enumerate(masks):
        m = np.zeros((size, size))
        px = ((pts + (g.VIEW / 2, g.TOP)) / g.VIEW * size).astype(int)
        px = px[(px >= 0).all(1) & (px < size).all(1)]
        m[px[:, 1], px[:, 0]] = 1
        s_ = size / 640
        m = ndimage.binary_closing(m, iterations=max(1, int(4 * s_)))
        m = ndimage.gaussian_filter(ndimage.binary_dilation(m, iterations=max(1, int(3 * s_))).astype(float), 1.6 * s_)
        out = whole.copy()
        out[..., 3] *= np.clip(m * 1.2 - 0.1, 0, 1)
        out[out[..., 3] < 1] = 0
        g.Image.fromarray(out.astype(np.uint8), 'RGBA').save(os.path.join(folder, f'{tier}-scar{i + 1}.webp'), 'WEBP', quality=80, alpha_quality=80, method=6)


def make_twin():
    """The druse that has grown along the waist of two stones: cyan to the left, magenta to the right."""
    g.stage(240 if QUICK else 640, 8 if QUICK else 24)
    g.set_shift((0, 0, 0))
    x = Crystals(77)
    rs = x.rs
    left, right = ('#0E9CE0', '#D2F8FF'), ('#D8208C', '#FFD0EA')
    # four clumps of different size, not one neat row
    for y, n, k in ((-0.22, 11, 1.0), (0.02, 10, 0.78), (0.24, 11, 0.9), (0.46, 9, 0.75), (0.64, 6, 0.5)):
        for i in range(n):
            side = -1 if i % 2 else 1
            far = rs.uniform(0.1, 1.0)
            at = np.array([side * 0.02 + rs.uniform(-0.03, 0.03), -0.6, -(y + rs.uniform(-0.05, 0.07)) / g.UP[2] - 0.13])
            out = norm((side * far, -0.8, rs.uniform(-0.25, 0.9)))
            x.add(at, out, k * rs.uniform(0.18, 0.34), k * rs.uniform(0.05, 0.085), *(left if side < 0 else right), glow=0.3)
    for u, ln in ((-0.30, 0.40), (0.22, 0.46), (-0.05, 0.58), (-0.62, 0.27), (0.60, 0.30)):  # the crest in the notch
        x.add((u * 0.2, -0.5, 0.10), norm((u, -0.1, 0.8)), ln, 0.082, *(left if u < 0 else right), glow=0.3)
    x.build(glow=1.6)
    g.photograph('trait-twin', bloom=0.4, quality=84)


def shoot(tier, kind, meta):
    global HOLES4, BORED
    HOLES4, BORED = list(ALL_HOLES[0]), list(ALL_HOLES[1])
    _depths.clear()
    size = {'studded': 640, 'armor': 640}.get(kind, 640)
    g.stage(240 if QUICK else size, 8 if QUICK else 24, int(os.environ.get('ROCK_THREADS', '2')))
    if kind == 'golden':
        g.light_from('gold')
    elif tier in (5, 8):
        g.light_from('snow' if tier == 5 else 'night')
    settle(tier)
    globals()[f'make_{kind}'](tier, meta)
    if kind == 'scars':
        return  # it saves its own three
    bloom = {'common': 0.5 if tier in (4, 5, 6, 8) else 0.0, 'rare': 0.75, 'epic': 0.5, 'mythic': 0.55, 'golden': 0.0}.get(kind, 0.0)
    g.photograph(f'{tier}-{kind}', bloom=bloom, quality=66 if kind == 'golden' else 80, ink=6.5 if kind == 'golden' else 4.0)


def main(args):
    global QUICK, LITTLE
    if '--quick' in args:
        QUICK, LITTLE = True, 0.02
        args = [a for a in args if a != '--quick']
    jobs = []
    for a in args or [str(t) for t in BLOCK] + ['twin']:
        if a == 'twin':
            make_twin()
            continue
        t, _, k = a.partition(':')
        for tier in (BLOCK if t == 'all' else [int(t)]):
            jobs += [(tier, one) for one in ([k] if k else KINDS)]
    for tier, kind in jobs:
        meta = {'outline': {}, 'fx': {}, 'half': {}, 'bowl': {}, 'trait': {}}
        shoot(tier, kind, meta)
        if not QUICK:
            save_meta(meta)


HEAD = """/* Generated by art/geodes.py: do not edit. Canvas units are geode radii, origin at the centre. */
export interface GeodeMeta {
  outline: Record<string, number[]>;
  /** win: centre and half-size of the lit opening; spots: ridge points that catch the light. */
  fx: Record<string, { veins: number[][]; tips: number[]; win: number[]; spots: number[] }>;
  half: Record<string, { face: number[]; cave: number[]; mid: number[] }>;
  /** The lower half with the lid off. lip: outline of the cut, from the right end round the front to the left and back. */
  bowl: Record<string, { lip: number[]; cave: number[]; mid: number[] }>;
  /** What special rocks wear, for each place. gems: x, y, radius of each. armor: the parts it flies apart in. */
  trait: { gems: Record<string, number[]>; armor: Record<string, number[][]> };
}
"""


def save_meta(fresh):
    """Merge this job's entries into the file; two jobs may run side by side."""
    with open(os.path.join(tempfile.gettempdir(), 'geode-meta.lock'), 'w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        found = re.search(r'= (\{.*\});', open(META_PATH).read(), re.S) if os.path.exists(META_PATH) else None
        meta = json.loads(found.group(1)) if found else {}
        for section in ('outline', 'fx', 'half', 'bowl'):
            meta.setdefault(section, {}).update(fresh.get(section, {}))
        wear_ = meta.setdefault('trait', {})
        if 'seam' in wear_:  # the shape of version 7
            wear_.clear()
        for part in ('gems', 'armor'):
            wear_.setdefault(part, {}).update(fresh['trait'].get(part, {}))
        with open(META_PATH, 'w') as f:
            f.write(HEAD + f'export const META: GeodeMeta = {json.dumps(meta, separators=(",", ":"), sort_keys=True)};\n')


if __name__ == '__main__':
    main(sys.argv[1:])
