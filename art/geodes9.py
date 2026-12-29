"""The rocks of version 9: the blocks of geodes.py in new materials (geodes9_lib.py): stone with grain, moss of fibres,
agate in hair-thin bands, crystals of glass. Same frame, resting line and names, so the game finds everything where it was.

    ROCK_THREADS=4 python art/geodes9.py 1 4             # everything of places 1 and 4
    python art/geodes9.py 2:epic 3:half                  # single pictures
    GEAR_SCRATCH=<folder> python art/geodes9.py --quick 2:epic      # a small preview

A place is: SKIN[tier](body) -> Skin (its colours and grain), STONE[tier] (settings of the material), GROW[tier] (what grows
on it), AGATE and DRUSE (its inside). Outlines and cut faces go to src/render/geodeMeta.ts as before.
Afterwards: art/chips.py <places>, art/sprite_bounds.py, tools/v8/rock-hearts.py.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import geodes as old  # noqa: E402
import geodes9_lib as m  # noqa: E402
import geodes_lib as g  # noqa: E402
from geodes9_lib import Gems, Skin, lay  # noqa: E402
from geodes_lib import TAU, Body, cells, col, fbm, fib, hit, mix, norm, planes, rot, smax, smin, smooth  # noqa: E402

KINDS = old.KINDS
QUICK = False
FINE = 0.0095
SIZE = {k: 768 for k in ('common', 'rare', 'epic', 'mythic', 'golden', 'half', 'bowl')}      # side of the saved picture, else 640
SKIN, STONE, GROW = {}, {}, {}
AGATE = {
    1: ['#4F8F80', '#F2E6BE', '#1F8478', '#FFF8E2', '#9CD0A4', '#125F62', '#E8C98C', '#5CC0A8'],
    2: ['#5A3420', '#F0A046', '#FFE7B8', '#A8481C', '#33415C', '#F6C478', '#C8692A', '#FFF4DC'],
    3: ['#9A3E28', '#F4C079', '#FFF0CC', '#D0603A', '#F7D592', '#B84A44', '#FFE2B0', '#E88C4E'],
    4: ['#5A4A78', '#D9C2EE', '#7A3CC0', '#F4E8FF', '#4A2288', '#B88CE0', '#FFFFFF', '#8E5AD0'],
    5: ['#2A5CA8', '#D8F2FF', '#3F9FE0', '#FFFFFF', '#1C4488', '#9AD8F6', '#EAFBFF', '#5AB0EA']}
DRUSE = {1: ('#00A084', '#D8FFF2'), 2: ('#8E22DC', '#FFD6FF'), 3: ('#0A92B8', '#D4FAFF'), 4: ('#6A12D8', '#F2D0FF'), 5: ('#0070FF', '#EAFCFF')}
WARM = {5: '#58D8FF'}     # the light at the bottom of a hollow; ice has none that is warm
RARE = ('#0F6CF0', '#D8F6FF')
EPIC = ('#7412DC', '#F4C4FF')
AMBER = ('#FF9408', '#FFF6BC')


# ====================================================================== place 1, the riverbank
def _pebble(p):
    return g.ellipsoid(p - (0.62, -0.32, -0.42), (0.36, 0.34, 0.31), 2.3)


def _river(p):
    """The boulder of version 8; the pebble at its foot is now a stone of its own with a joint round it."""
    q = p @ old.R1
    b = g.ellipsoid(q, (0.97, 0.82, 0.74), 2.5)
    b = smax(b, planes(q * (1, 1, 1.24), *old.F1, 0.05), 0.05) + 0.014 * fbm(p, 2.2, 2, 4)
    v = np.abs(p @ norm((0.42, 0.1, 0.9)) + 0.1 + 0.07 * fbm(p, 1.6, 2, 8))
    b = b - 0.012 * (1 - smooth(0.03, 0.06, v))
    k = old._moss(p)
    b = b - k * (0.03 + 0.035 * old._tuft(p))
    s = _pebble(p) + 0.006 * fbm(p, 4, 2, 3)
    return np.minimum(smax(b, -(s - 0.016), 0.02), s)


old.BLOCK[1] = _river


def cracks(p, freq, seed, wide=0.03, bend=0.06):
    """1 in the middle of a hairline crack."""
    f1, f2, _ = cells(p + bend * fbm(p, 3, 3, seed)[:, None], freq, seed)
    return 1 - smooth(0.0, wide, f2 - f1)


def skin_river(b):
    p, n = b.p, b.n
    s = Skin(len(p), rough=0.62)
    e = b.edge(0.03)
    s.col = old.two_tone(p, '#7C93A6', '#A8B9C4', '#D6DEDC', 1.5, 6, 0.2)
    lay_ = np.sin((p @ norm((0.3, 0.2, 1.0))) * 34 + 3 * fbm(p, 1.8, 3, 41))        # faint beds
    s.put(smooth(0.3, 1.0, lay_) * 0.22, '#5E6166')
    s.put(smooth(0.05, 0.5, e) * 0.6, '#E6DCC4')
    s.put(smooth(0.05, 0.6, -e) * 0.75, '#33302C')
    s.high = 0.020 * fbm(p, 5, 4, 21) + 0.006 * fbm(p, 24, 2, 22)
    chip = smooth(0.1, 0.5, e) * smooth(0.05, 0.3, fbm(p, 7, 2, 23))                 # knocks on the edges
    s.high -= 0.018 * chip
    s.put(chip * 0.5, '#D8D2C0')
    c = cracks(p, 1.5, 5, 0.035) * smooth(-0.1, 0.15, fbm(p, 1.7, 2, 6))
    s.high -= 0.02 * c
    s.put(c * 0.85, '#2A2622')
    v = np.abs(p @ norm((0.42, 0.1, 0.9)) + 0.1 + 0.07 * fbm(p, 1.6, 2, 8)) + 0.010 * fbm(p, 9, 2, 9)
    for lo, hi, c_ in ((0.034, 0.046, '#8C6A48'), (0.026, 0.034, '#FFF9EA')):
        s.put(1 - smooth(lo, hi, v), c_, rough=0.22)
    s.put((1 - smooth(0.0, 0.007, np.abs(v - 0.012))) * 0.6, '#C8B493')
    s.grain *= smooth(0.03, 0.05, v) * 0.8 + 0.2
    # lichen: pale rosettes with a darker middle
    f1, _, who = cells(p + 0.035 * fbm(p, 11, 2, 31)[:, None], 3.6, 31)
    for lo, tone, rim in ((0.80, '#D9A23C', '#F6D27C'), (0.62, '#A9B99A', '#DCE6C8')):
        on = (who > lo) & (who < lo + 0.13)
        s.put(on * smooth(0.34, 0.30, f1) * 0.9, rim, rough=0.8)
        s.put(on * smooth(0.27, 0.12, f1 + 0.10 * fbm(p, 26, 2, 32)) * 0.9, tone)
        s.high += on * smooth(0.34, 0.29, f1) * 0.005
    # the pebble: dark slate, polished by the water, with one white ring
    d = _pebble(p)
    peb = smooth(0.012, 0.004, d) * (np.abs(d) < 0.03)
    s.put(peb, '#57788E', rough=0.28)
    s.put(peb * smooth(0.0, 0.5, fbm(p, 4, 3, 35)), '#86A6B8')
    ring = np.abs((p - (0.62, -0.32, -0.42)) @ norm((0.5, 0.15, -0.85)) + 0.02 * fbm(p, 5, 2, 36))
    s.put(peb * smooth(0.026, 0.018, np.abs(ring - 0.03)), '#F2EEE0', rough=0.2)
    s.high = s.high * (1 - peb * 0.8)
    s.grain *= 1 - 0.6 * peb
    # wet to the water line
    line = p[:, 2] + 0.05 * fbm(p, 3, 2, 37) + 0.36
    wet = smooth(0.04, -0.04, line)
    s.col = s.col * (1 - 0.42 * wet)[:, None] + col('#20343A') * (0.10 * wet)[:, None]
    s.rough = s.rough * (1 - wet) + 0.16 * wet
    s.put(smooth(0.03, 0.0, np.abs(line - 0.045)) * 0.25, '#E8E0CC')
    # the bed of the moss
    s.moss = smooth(0.12, 0.5, old._moss(p) + 0.10 * fbm(p, 9, 2, 38))
    s.moss = np.maximum(s.moss, 0.8 * smooth(0.2, 0.32, fbm(p, 2.6, 2, 44)) * smooth(-0.1, 0.3, n[:, 2]) * (p[:, 2] > -0.05) * (1 - peb))
    s.put(smooth(0.1, 0.5, s.moss), '#22380F', rough=0.9)
    return s


def grow_river(on, free=lambda p: True):
    m.moss(on.p, on.n, on.skin.moss, seed=3)
    for d, fronds in (((-0.66, -0.60, 0.40), ((0.50, (-0.9, -0.35, 0.85)), (0.44, (-0.25, -0.5, 1.0)), (0.40, (-0.95, -0.55, 0.0)), (0.34, (0.6, -0.6, 0.75)))),
                      ((0.62, -0.50, 0.62), ((0.40, (0.95, -0.35, 0.8)), (0.34, (0.1, -0.5, 1.0)), (0.30, (0.95, -0.6, 0.0))))):
        at = hit(on.f, d)
        i = on.at(at) if free(at) else None
        if i is not None:
            parts = []
            for long, way in fronds if on.whole else fronds[1:2]:
                parts += m.fern(on.p[i] + on.n[i] * 0.055, way, long, int(long * 100))
            m.leaves(parts)
    for d, r in (((-0.42, -0.62, 0.62), 0.082), ((-0.22, -0.66, 0.5), 0.060), ((0.33, -0.55, 0.72), 0.074), ((0.16, -0.6, 0.62), 0.050)):
        at = hit(on.f, d)
        i = on.at(at) if free(at) else None
        if i is not None:
            flower(on.p[i] + on.n[i] * 0.045, norm(on.n[i] * 0.6 + g.TOCAM * 0.8), r)


def flower(at, w, r):
    u, v, w = g.basis(w)
    parts = []
    for i in range(8):
        a = i * TAU / 8
        d = u * math.cos(a) + v * math.sin(a)
        t = np.linspace(0.1, 1, 6)
        parts.append(m.blade(at + np.outer(t * r, d) + np.outer(0.25 * r * np.sin(t * 2.6), w), w, r * 0.30, '#F4F0E4', '#FFFFFF', fold=0.3))
    m.leaves(parts)
    g.ball(at + w * r * 0.12, r * 0.28, '#FFB81E', rough=0.5, axis=w, squash=0.6)


SKIN[1], GROW[1] = skin_river, grow_river
STONE[1] = dict(speck=('#2C2C30', '#F4EEDC'), specks=0.30, size=62, pits=0.45, bump=0.55)


# ====================================================================== place 2, basalt
ALL2 = [((-0.44, -0.72, 0.00), 0.135), ((0.36, -0.80, -0.30), 0.095), ((0.12, -0.80, 0.26), 0.062)]


POCKETS2 = list(ALL2)


def _seat(f, d):
    return hit(f, d)


def pocket(p, at, r, seed):
    """1 at the rim of a filled bubble in the stone, below 1 inside."""
    return np.linalg.norm(p - at, axis=1) / r * (1 + 0.16 * fbm(p, 6, 2, seed))


def skin_basalt(b):
    p, n = b.p, b.n
    _, who = old.basalt(p, which=True)
    rs = np.random.RandomState(3)
    tone = rs.uniform(0, 1, len(old.COLUMNS))[who]
    s = Skin(len(p), rough=0.55)
    s.col = mix(np.tile(col('#40557A'), (len(p), 1)), col('#7F9CC8'), tone)
    q = p @ old.R2
    top = smooth(0.62, 0.86, n @ old.R2 @ np.array([0, 0, 1.0]))
    e = b.edge(0.025)
    # the skin of a column: fine cross ribs where it cooled inch by inch, bubbles, knocked edges
    rib = np.sin(q[:, 2] * 88 + tone * 30 + 1.6 * fbm(p, 5, 2, 11)) * (1 - top)
    s.high = 0.0016 * rib * smooth(-0.2, 0.3, fbm(p, 2, 2, 10)) + 0.014 * fbm(p, 8, 4, 12)
    s.put(smooth(0.2, 1.0, -rib) * 0.10, '#202A3C')
    f1, _, big = cells(p, 15, 13)
    bub = smooth(0.34, 0.16, f1) * (big > 0.70)
    s.high -= 0.016 * bub
    s.put(bub * 0.75, '#141A28')
    s.put(smooth(0.08, 0.45, e) * 0.85, '#B4C8E0', rough=0.42)
    chip = smooth(0.12, 0.45, e) * smooth(0.0, 0.25, fbm(p, 6, 2, 14))
    s.high -= 0.024 * chip
    s.put(chip * 0.6, '#8296B4')
    s.put(smooth(0.05, 0.5, -e) * 0.9, '#0E1320')
    s.put(top * 0.65, '#9DB2D0', rough=0.6)
    c = cracks(p, 2.3, 15, 0.03) * top
    s.high -= 0.015 * c
    s.put(c * 0.8, '#1A2234')
    # rust that has bled from the joints, and lichen in rosettes on the heads
    rust = smooth(0.24, 0.50, fbm(p * (1, 1, 0.5), 2.2, 3, 16) + 0.10 * top)
    s.put(rust * 0.55, '#9A4A20', rough=0.75)
    s.put(rust * smooth(0.0, 0.3, fbm(p, 13, 3, 17)) * 0.7, '#E08434')
    f1, _, big = cells(p + 0.03 * fbm(p, 12, 2, 18)[:, None], 4.6, 18)
    li = (big > 0.93) * smooth(0.36, 0.30, f1) * smooth(-0.3, 0.3, n[:, 2] + 0.3)
    s.put(li * 0.95, '#FFC65A', rough=0.85)
    s.put(li * smooth(0.28, 0.12, f1 + 0.1 * fbm(p, 24, 2, 19)), '#E0862A')
    s.high += li * 0.005
    # bubbles filled with violet druse, a ring of agate round each
    for i, (d, r) in enumerate(POCKETS2):
        k = pocket(p, _seat(old.BLOCK[2], d), r, 20 + i)
        s.high -= 0.05 * smooth(1.0, 0.6, k)
        s.put(smooth(1.62, 1.35, k) * 0.7, '#1A2030')
        for lim, c_ in ((1.36, '#F0A046'), (1.27, '#FFF1D6'), (1.20, '#8E4AC8'), (1.13, '#FFFFFF')):
            s.put((k < lim) * 1.0, c_, rough=0.14)
        s.put((k < 1.05) * 1.0, '#3A0C78', rough=0.2, emit='#7A20E0', k=0.5)
        s.grain *= smooth(1.36, 1.5, k)
    return s


def druse_in(on, x, at, r, deep, pale, seed, free=lambda p: True, tall=1.0):
    """Small crystals in the hollow round this spot, those in the middle longest."""
    if not free(at):
        return
    rs = np.random.RandomState(seed)
    d = np.linalg.norm(on.q - at, axis=1)
    bed = np.where((d < r * 1.02) & (on.skin.cut < 0.3))[0]
    if len(bed) < 20:
        return
    kept = []
    for size, apart, n in ((1.0, 0.42, 14), (0.6, 0.24, 40), (0.34, 0.14, 120)):
        for i in m.spread(on.p[bed], apart * r, n, rs, kept):
            j = bed[i]
            t = d[j] / r
            w = norm(on.n[j] + 0.25 * g.TOCAM + rs.normal(size=3) * 0.28 - 0.35 * t * norm((on.q[j] - at) @ on.spin))
            ln = r * size * rs.uniform(0.75, 1.15) * (1.15 - 0.5 * t) * tall
            x.add(on.p[j] - w * r * 0.08, w, ln, ln * rs.uniform(0.26, 0.34), deep, pale, glow=0.55, tip=False, point=1.6)


def grow_basalt(on, free=lambda p: True):
    x = Gems(21)
    for i, (d, r) in enumerate(POCKETS2):
        druse_in(on, x, _seat(on.f, d), r, *DRUSE[2], 30 + i, free, 1.1)
    x.build()
    moss_bits(on, free, 5, ('#24460F', '#5C8A1E', '#B4C83C', '#EEF08A'), 0.42)


def moss_bits(on, free, seed, colours, above=0.30, freq=3.2, long=0.034):
    """A few small cushions in sheltered corners, never more than a tenth of the stone."""
    t = smooth(above, above + 0.08, fbm(on.q, freq, 2, seed)) * smooth(-0.2, 0.3, on.n[:, 2]) * (on.skin.cut < 0.2) * (on.skin.metal < 0.5) * (on.skin.grain > 0.5)
    on_ = np.where(t > 0.3)[0]
    t[on_] *= np.array([free(p) for p in on.q[on_]], float)
    m.moss(on.p, on.n, t, seed=seed, long=long, colours=colours, apart=0.020, hairs=12)


SKIN[2], GROW[2] = skin_basalt, grow_basalt
STONE[2] = dict(speck=('#10141E', '#C8D8F0'), specks=0.34, size=66, pits=0.65, bump=0.6, tint=0.14, ao=0.28)


# ====================================================================== place 3, sandstone
def skin_sandstone(b):
    p, n = b.p, b.n
    q = p @ old.R3
    z = q[:, 2] + 0.045 * fbm(p, 1.3, 2, 4)
    s = Skin(len(p), old.BANDS3[0], rough=0.72)
    for lo, c in zip([-0.45, -0.22, -0.05, 0.25, 0.42, 0.65], ['#F0B063', '#C9583E', '#FBDC9C', '#DE7E5C', '#F6BC68', '#FFECC4']):
        s.put(smooth(lo - 0.02, lo + 0.02, z), c)
    e = b.edge(0.03)
    side = 1 - smooth(0.45, 0.8, np.abs(n[:, 2]))
    # laminations: the soft ones have weathered back
    lam = 2.2 * fbm(np.stack([p[:, 0] * 0.5, p[:, 1] * 0.5, z * 17], 1), 1.0, 3, 9, 0.6)      # no two alike
    s.high = (0.012 * lam * side) + 0.012 * fbm(p, 9, 4, 8)
    s.put(smooth(0.2, 1.0, lam) * side * 0.45, '#FFF0C8')
    s.put(smooth(0.2, 1.0, -lam) * side * 0.40, '#A04A28')
    # honeycombs the wind has eaten into two of the beds
    f1, f2, big = cells(p * (1, 1, 1.25) + 0.02 * fbm(p, 6, 2, 21)[:, None], 7.5, 22)
    zone = smooth(0.0, 0.2, fbm(p, 1.7, 2, 23) + 0.08) * side * smooth(0.10, 0.04, np.abs(np.abs(z - 0.10) - 0.06) - 0.06)
    comb = smooth(0.05, 0.30, f2 - f1) * zone
    s.high -= 0.040 * comb
    s.put(comb * 0.55, '#8E4022')
    s.put(smooth(0.08, 0.5, e) * 0.7, '#FFF2D2')
    chip = smooth(0.12, 0.45, e) * smooth(0.05, 0.3, fbm(p, 7, 2, 24))
    s.high -= 0.022 * chip
    s.put(chip * 0.5, '#FFE2AC')
    s.put(smooth(0.05, 0.55, -e) * 0.85, '#5E2012')
    c = cracks(p * (1, 1, 0.35), 2.0, 25, 0.03) * side
    s.high -= 0.02 * c
    s.put(c * 0.8, '#5A2414')
    # desert varnish: dark curtains that hang from the ledges, with a sheen
    run = fbm(p * (1, 1, 0.10), 6.5, 3, 26) + 0.35 * fbm(p, 1.5, 2, 27)
    var = smooth(0.16, 0.50, run) * side
    s.put(var * 0.55, '#7A3424', rough=0.38)
    s.put(var * smooth(0.45, 0.65, run) * 0.5, '#4A2226', rough=0.32)
    # sand that lies on the ledges
    dust = smooth(0.75, 0.95, n[:, 2]) * smooth(-0.15, 0.15, fbm(p, 4, 2, 28))
    s.put(dust * 0.7, '#FFE3A6', rough=0.95)
    return s


def rosette(at, w, r, colour, tip, seed, rows=4):
    rs = np.random.RandomState(seed)
    u, v, w = g.basis(w)
    parts = []
    for j in range(rows):
        n = 8 - j
        for i in range(n):
            a = (i + 0.5 * j) * TAU / n + rs.uniform(-0.08, 0.08)
            d = u * math.cos(a) + v * math.sin(a)
            lift = 0.25 + 0.42 * j
            t = np.linspace(0, 1, 7)
            ln = r * (1 - 0.17 * j)
            pts = at + np.outer(t * ln * math.cos(lift), d) + np.outer(ln * (math.sin(lift) * t + 0.18 * t * t) + 0.02 * r, w)
            parts.append(m.blade(pts, norm(w - d * 0.4), r * 0.24, colour, tip, fold=0.55))
    m.leaves(parts, 0.35)


def grass(on, spots, seed, colours, long=0.16, n=26):
    rs = np.random.RandomState(seed)
    P, C, R = [], [], []
    t = np.linspace(0, 1, 7)
    for i, k in spots:
        for _ in range(n):
            way = norm(np.array([rs.normal() * 0.45, rs.normal() * 0.35 - 0.1, 1.0]))
            ln = long * k * rs.uniform(0.5, 1.2)
            root = on.p[i] + np.append(rs.normal(size=2) * 0.014, -0.01)
            P.append(root + np.outer(t * ln, way) + np.outer(t * t * ln * 0.45, (way[0] * 1.6, way[1], -0.5)))
            C.append(mix(np.tile(col(colours[0]), (7, 1)), col(colours[1]), t))
            R.append(0.0052 * (1 - 0.8 * t))
    if P:
        m.fibres(np.concatenate(P), np.full(len(P), 7), np.concatenate(R), np.concatenate(C))


def grow_sandstone(on, free=lambda p: True):
    for d, r, seed in (((0.62, -0.62, 0.36), 0.105, 1), ((-0.56, -0.66, 0.02), 0.090, 2), ((0.20, -0.72, -0.17), 0.066, 3)):
        at = hit(on.f, d)
        i = on.at(at) if free(at) else None
        if i is not None:
            rosette(on.p[i] + on.n[i] * 0.005, norm(on.n[i] * 0.5 + (0, -0.35, 0.8)), r, '#2F8A78', '#FFB4A0' if seed != 2 else '#D8F0A0', seed)
    spots = []
    for d, k in (((-0.30, -0.55, 0.86), 1.0), ((0.72, -0.45, 0.32), 0.8), ((-0.72, -0.5, 0.05), 0.9)):
        at = hit(on.f, d)
        i = on.at(at) if free(at) else None
        if i is not None:
            spots.append((i, k))
    grass(on, spots, 4, ('#A07828', '#FFE9A0'))


SKIN[3], GROW[3] = skin_sandstone, grow_sandstone
STONE[3] = dict(speck=('#7A3018', '#FFF6DC'), specks=0.42, size=84, pits=0.35, bump=0.65, tint=0.12, coat=0.05, ao=0.34)


# ====================================================================== place 4, the amethyst cave
def skin_grotto(b):
    p, n = b.p, b.n
    s = Skin(len(p), rough=0.6)
    s.col = old.two_tone(p, '#605E8C', '#928EBA', '#C4C0E0', 1.7, 8, 0.2)
    e = b.edge(0.04)
    s.high = 0.020 * fbm(p, 6, 4, 41) + 0.006 * fbm(p, 22, 2, 42)
    s.put(smooth(0.1, 0.55, e) * 0.55, '#F1ECF6')
    s.put(smooth(0.0, 0.5, -e) * 0.9, '#2C2148')
    c = cracks(p, 1.7, 43, 0.03) * smooth(-0.05, 0.15, fbm(p, 1.9, 2, 44))
    s.high -= 0.022 * c
    s.put(c * 0.9, '#241A3C')
    # a crust of white lime with a frayed hem, and stains of violet
    lime = smooth(0.30, 0.52, fbm(p, 2.0, 4, 45) + 0.35 * n[:, 2])
    s.put(lime * 0.60, '#EEE8FA', rough=0.8)
    s.high += lime * 0.008
    s.put(smooth(0.05, 0.5, fbm(p, 1.6, 3, 46)) * (1 - lime) * 0.40, '#7E5CB8')
    for c_, r in old.HOLES4:
        c_ = np.array(c_) * 1.13
        k = np.linalg.norm((p - c_) * (1, 1, 1.12), axis=1) / (r * 0.97) + 0.05 * fbm(p, 7, 2, 5)
        ring = smooth(1.52, 1.47, k)            # agate round the mouth, in the same thin bands as the cut
        s.cut = np.maximum(s.cut, ring * smooth(1.05, 1.08, k))
        s.aga = np.where(k < 1.6, np.clip((1.52 - k) * 0.5, 0, 0.25), s.aga)
        s.high *= 1 - ring
        s.put((k < 1.075) * 1.0, '#2C0A66', rough=0.2, emit='#7A1CF0', k=0.6)
        s.grain *= 1 - ring
    return s


def grow_grotto(on, free=lambda p: True):
    x = Gems(31)
    for j, (c, r) in enumerate(old.HOLES4):
        c = np.array(c)
        druse_in(on, x, c * 1.13 - norm(c) * r * 0.75, r * 1.05, *DRUSE[4], 50 + j, free, 0.65 if on.calm else 1.5)
    # glitter of small quartz in the dimples of the stone
    rs = np.random.RandomState(6)
    e = on.b.edge(0.04)
    bed = np.where((e < -0.22) & (on.n @ g.TOCAM > 0) & (on.skin.cut < 0.1) & (on.skin.grain > 0.5) & (on.skin.metal < 0.5))[0]
    for i in m.spread(on.p[bed], 0.034, 420, rs):
        i = bed[i]
        if free(on.q[i]):
            w = norm(on.n[i] + rs.normal(size=3) * 0.4)
            ln = rs.uniform(0.028, 0.062)
            x.add(on.p[i] - w * 0.008, w, ln, ln * 0.33, '#9A5AE8', '#FBEFFF', glow=0.4, tip=False)
    x.build()


SKIN[4], GROW[4] = skin_grotto, grow_grotto
STONE[4] = dict(speck=('#2A2040', '#FFFFFF'), specks=0.36, size=60, pits=0.55, bump=0.6, tint=0.15, ao=0.28)


# ====================================================================== place 5, blue ice
def skin_frozen(b):
    p, n = b.p, b.n
    s = Skin(len(p), '#BFE4FF', rough=0.05)
    e = b.edge(0.022)
    up = n[:, 2]
    # frost: thick where the snow comes from, thin feathers down the edges
    fray = fbm(p, 6, 4, 51)
    frost = smooth(0.52, 0.72, up + 0.38 * fray)
    rim = smooth(0.035, 0.12, e + 0.03 * fray) * 0.95
    breath = smooth(0.0, 0.5, fbm(p, 2.2, 4, 53)) * 0.16
    white = np.clip(np.maximum(np.maximum(frost, rim), breath), 0, 1)
    s.put(white, '#F2FBFF', rough=0.55)
    s.grain = 1 - white * 0.92
    s.high = 0.010 * frost + 0.004 * fbm(p, 14, 3, 54) * white + 0.004 * fbm(p, 3, 2, 55)
    s.put(smooth(0.15, 0.7, -e) * 0.5, '#2A78D8')
    s.moss = frost
    # white cracks that run through the clear, and stars where it was struck
    f1, f2, _ = cells(p + 0.05 * fbm(p, 3, 2, 57)[:, None], 1.9, 58)
    crack = (1 - smooth(0.003, 0.016, f2 - f1)) * smooth(-0.15, 0.2, fbm(p, 2.1, 2, 59))
    white = np.clip(np.maximum(white, crack * 0.8), 0, 1)
    s.put(crack * 0.8, '#F2FBFF', rough=0.4)
    s.grain = np.minimum(s.grain, 1 - crack * 0.75)
    # each face has its own depth of blue: bright where it looks to the lamp, deep below
    face = 0.62 * smooth(-0.3, 0.9, n @ norm((-0.62, -0.5, 0.6))) + 0.38 * smooth(-0.8, 0.9, p[:, 2])
    s.col = mix(mix(np.tile(col('#3E86E8'), (len(p), 1)), col('#D8F6FF'), smooth(0.1, 0.9, face)), s.col, white)
    s.emit = mix(np.tile(col('#0A3CB0'), (len(p), 1)), col('#7FE0FF'), smooth(0.25, 0.85, face)) * (0.42 * (1 - white))[:, None] + col('#BFE6FF')[None] * (0.06 * white)[:, None]
    return s


def grow_frozen(on, free=lambda p: True):
    if on.skin.metal.max() > 0.5:
        return
    rs = np.random.RandomState(8)
    k = old.SIZE.get(5, 1.0)
    # the dark stone the ice has grown round
    inner = lambda p: np.maximum(old._core5(p / k) * k, on.b.at(p) + 0.05)
    if on.whole:
        c = Body(inner, 0.02)
        t = g.Paint(len(c.p), rough=0.5)
        t.col = old.two_tone(c.p, '#123A8C', '#1F5CB8', '#5AA4E8', 2.4, 3)
        g.mesh(c.p, c.f, t, g.surface(0.1, 0.2, ao=False))
    # old breaks, healed: thin silver sheets hanging in the clear
    for j in range(11):
        w = norm(rs.normal(size=3) * (1, 0.5, 1))
        u, v, _ = g.basis(w)
        at = np.array([rs.uniform(-0.55, 0.55), rs.uniform(-0.55, -0.2), rs.uniform(-0.5, 0.45)])
        a, q = np.meshgrid(np.linspace(0, TAU, 41)[:-1], np.linspace(0, 1, 9))
        rad = rs.uniform(0.14, 0.26) * (1 + 0.35 * np.sin(a * 3 + j) + 0.2 * np.sin(a * 7)) * q
        pts = at + (np.cos(a) * rad)[..., None] * u + (np.sin(a) * rad * 0.7)[..., None] * v
        pts = pts.reshape(-1, 3) + np.outer(0.02 * fbm(pts.reshape(-1, 3), 5, 2, j), w)
        inside = (on.b.at(pts) < -0.025) & np.array([free(q_) for q_ in pts])
        f = [[r_ * 40 + i, r_ * 40 + (i + 1) % 40, (r_ + 1) * 40 + (i + 1) % 40, (r_ + 1) * 40 + i] for r_ in range(8) for i in range(40)]
        f = [q_ for q_ in f if inside[q_].all()]
        if f:
            near = on.tree.query(pts)[1]
            m.sheet(np.array([on.moved(i, q_) for i, q_ in zip(near, pts)]) if not on.whole else pts, np.array(f))
    # bubbles that were rising when the frost caught them
    P = []
    for _ in range(46):
        at = np.array([rs.uniform(-0.75, 0.75), rs.uniform(-0.7, -0.15), rs.uniform(-0.8, 0.3)])
        lean = np.array([rs.normal() * 0.12, 0, 1.0])
        for j in range(rs.randint(4, 11)):
            P.append((at + lean * j * rs.uniform(0.04, 0.07) + rs.normal(size=3) * 0.012, rs.uniform(0.007, 0.022) * (1.2 - 0.06 * j)))
    pts = np.array([q for q, _ in P])
    ok = on.b.at(pts) < -0.035
    for (q, r), good in zip(P, ok):
        if good and free(q):
            i = on.tree.query(q)[1]
            g.ball(on.moved(i, q), r, '#F4FCFF', rough=0.15, emit=0.22, coat=1.0)
    # needles of hoar frost on the crests
    bed = np.where((on.skin.moss > 0.75) & (on.n @ g.TOCAM > -0.3))[0]
    if len(bed):
        roots = bed[m.spread(on.p[bed], 0.017, 2600, rs)]
        N = on.n[roots]
        w = norm(np.repeat(N, 5, 0) + rs.normal(size=(len(roots) * 5, 3)) * 0.55)
        ln = rs.uniform(0.012, 0.040, len(w))
        t = np.linspace(0, 1, 3)
        pts = np.repeat(on.p[roots], 5, 0)[:, None] + w[:, None] * (t[None] * ln[:, None])[..., None]
        c = np.tile(np.array([col('#BFE2FA'), col('#EAF8FF'), col('#FFFFFF')]), (len(w), 1))
        m.fibres(pts.reshape(-1, 3), np.full(len(w), 3), np.tile([0.0042, 0.003, 0.0008], len(w)), c, 0.4)


SKIN[5], GROW[5], STONE[5] = skin_frozen, grow_frozen, {}


# ====================================================================== putting a stone into the picture
class On:
    """What grows on a stone needs: f the whole block, q where each point lay in it, p and n where it is now."""

    def __init__(self, f, q, p, n, skin):
        self.f, self.q, self.p, self.n, self.skin = f, q, p, n, skin
        self.tree = m.cKDTree(q)

    def at(self, spot, near=0.035):
        """The point that lay at this spot of the whole block, or None if that piece is gone."""
        d, i = self.tree.query(spot)
        return int(i) if d < near and self.skin.cut[i] < 0.3 else None

    def moved(self, i, spot):
        """Where a spot near point i of the whole block has gone with its piece."""
        return self.p[i] + (np.asarray(spot) - self.q[i]) @ self.spin


def body(tier, fn, soft=None):
    return Body(fn, FINE, soft=old.SOFT.get(tier, 0) if soft is None else soft)


def skin_of(tier, b):
    k = old.SIZE.get(tier, 1.0)
    if k == 1:
        return SKIN[tier](b)

    class Seen:
        p, n = b.p / k, b.n
        edge = staticmethod(lambda r: b.edge(r * k))
    return SKIN[tier](Seen)


def matter(tier, wall=0.25, **more):
    return (m.ice if tier == 5 else m.stone)(**{**STONE[tier], 'bands': m.band_strip(AGATE[tier], tier + 3, wall), 'wall': wall, **more})


def put(tier, b, skin, mat, p=None, n=None, grow=True, spin=None, whole=False, calm=False):
    p, n = b.p if p is None else p, b.n if n is None else n
    q, n2 = lay(p, b.f, skin, mat, n)
    on = On(old.block(tier), b.p, q, n2, skin)
    on.whole, on.calm = whole, calm
    on.b, on.spin = b, np.eye(3) if spin is None else spin
    if grow and tier in GROW:
        GROW[tier](on)
    return on


def make_common(tier, meta):
    b = m.fine(body(tier, old.block(tier)))
    put(tier, b, skin_of(tier, b), matter(tier), whole=True)
    meta['outline'][str(tier)] = old.flat(g.outline(g.project(b.p)))
    meta['fx'][f'{tier}-common'] = {'veins': [], 'tips': [], 'win': [], 'spots': old.spots(b)}


# ====================================================================== the inside
def ragged(deep):
    return lambda p: deep(p) + 0.030 * fbm(p, 2.2, 2, 33) + 0.012 * fbm(p, 6, 2, 34)


def hollow(tier, b, x, k, open_, wall, look, seed, move=None):
    """The druse of a hollow: a sugar of tiny points, then crystals of three sizes that point to the middle.
    k: depth of each point of the skin, open_: how far it lies behind the cut (below zero = inside), look: which way the hollow opens."""
    deep, pale = DRUSE[tier]
    rs = np.random.RandomState(seed)
    area = np.where((k > wall - 0.012) & (open_ < -0.004) & (b.n @ look > -0.6))[0]
    mid = b.p[area].mean(0)
    kept = []
    # two great ones, brighter than all the rest: they are what still sparkles when the picture is as small as a thumb
    inner = area[open_[area] < -0.12]
    side = norm(np.cross(look, (0.0, 1.0, 0.0)) if abs(look[2]) > 0.7 else np.array([0, 0.45, -1.0]))
    for way, long, wide in ((side, 0.56, 0.118), (-side * 0.6 + norm(np.cross(side, look)), 0.44, 0.096)):
        i = inner[np.argmax((b.p[inner] - mid) @ norm(way - look * 0.55))]
        out = norm(norm(mid - b.p[i]) + look * 0.62)
        x.add(b.p[i] - out * 0.04, out, long, wide, np.clip(mix(col(deep), col(pale), 0.18) * 1.15, 0, 1), '#FFFFFF', glow=1.0, tip=False, point=1.5)
        kept.append((b.p[i], wide * 2.3))
    for width, apart, count, reach in ((0.080, 0.21, 11, 0.46), (0.055, 0.125, 34, 0.32), (0.034, 0.066, 130, 0.19), (0.017, 0.030, 700, 0.06)):
        pool = area if width < 0.03 else area[open_[area] < -0.05]
        for i in m.spread(b.p[pool], apart, count, rs, kept):
            i = pool[i]
            p = b.p[i]
            out = norm(b.n[i] * 0.55 + norm(mid - p) * 0.55 + look * 0.25 + rs.normal(size=3) * 0.24)
            room = max(0.03, 0.09 - open_[i])
            ln = min(reach * rs.uniform(0.7, 1.25), room / max(0.25, out @ look))
            if open_[i] > -0.16:        # near the cut nothing long: it would lie across the view as a dark bar
                ln = min(ln, 0.15)
            tone = rs.uniform(0.7, 1.15)
            w = min(width * rs.uniform(0.75, 1.2), ln * 0.42)
            x.add(p - b.n[i] * 0.02, out, ln + 0.02, w, np.clip(col(deep) * tone, 0, 1), pale, glow=0.55 if width > 0.03 else 0.3, tip=False,
                  point=rs.uniform(1.2, 1.9))
    # the sugar on the lip, where the agate ends
    rim = np.where((k > wall - 0.020) & (k < wall + 0.012) & (open_ > -0.05))[0]
    for i in m.spread(b.p[rim], 0.017, 900, rs):
        i = rim[i]
        out = norm(b.n[i] + look * 0.4 + norm(mid - b.p[i]) * 0.5 + rs.normal(size=3) * 0.35)
        x.add(b.p[i] - out * 0.006, out, rs.uniform(0.020, 0.036), rs.uniform(0.007, 0.011), mix(col(deep), col(pale), 0.55), '#FFFFFF', glow=0.12, tip=False)
    return mid


def cut_skin(tier, s, k, on, inside, tint=None, light=0.75):
    """Agate on the cut, the dark wall of the hollow behind it."""
    s.cut = on
    s.aga = np.clip(k, 0, 1)
    s.high *= 1 - on
    s.moss *= 1 - np.clip(on * 3, 0, 1)
    s.emit *= (1 - on)[:, None]
    deep = col(tint or DRUSE[tier][0])
    s.put(inside, deep * 0.45, rough=0.3)
    s.emit = np.maximum(s.emit, deep * (inside * light)[:, None])
    s.cut = s.cut * (1 - inside)
    s.high *= 1 - inside
    s.moss *= (1 - inside) * (k < 0.05)
    s.grain *= 1 - inside


WALL = {1: 0.22, 2: 0.21, 3: 0.21, 4: 0.23, 5: 0.22}


def make_half(tier, meta):
    old.whole_skin()
    f, deep = old.block(tier), old.depth_of(tier)
    if tier == 5:
        f = old.one_heart(f)
        deep = old.depth_in(f)
    turn = rot((0, 0, 1), math.radians(-40))
    wall = WALL[tier]
    cut = {5: 0.05}.get(tier, 0.0)
    rag = ragged(deep)
    b = m.fine(body(tier, lambda p: smax(smax(f(p), p[:, 0] - cut, 0.012), -(wall - rag(p)) * 0.9, 0.012)))
    s = skin_of(tier, b)
    k, x0 = rag(b.p), b.p[:, 0] - cut
    on = smooth(-0.016, -0.006, x0)
    inside = smooth(wall - 0.006, wall + 0.006, k) * smooth(-0.004, -0.012, x0)
    cut_skin(tier, s, k, on, inside)
    x = Gems(tier * 5 + 3)
    look = np.array([1.0, 0, 0])
    mid = hollow(tier, b, x, k, x0, wall, look, tier + 60)
    v = b.p @ turn.T
    low = (v @ g.UP).min()
    g.set_shift((-(v[:, 0].max() + v[:, 0].min()) / 2, 0, (-g.FLOOR * 0.985 - low) / g.UP[2]))
    put(tier, b, s, matter(tier, wall), v, b.n @ turn.T, spin=turn.T)
    x.turn(turn)
    x.build()
    m.lamp((mid + look * 0.05) @ turn.T, DRUSE[tier][1], 15.0, 0.10)
    m.lamp((mid - look * 0.16) @ turn.T, WARM.get(tier, '#FFB45A'), 8.0, 0.08)     # warm in the depth

    def ring(at):
        out = []
        for a in np.arange(48) * TAU / 48:
            line = np.outer(np.linspace(0, 1.25, 160), (0, math.cos(a), math.sin(a))) + (cut, 0, 0)
            far = np.where(rag(line) > at)[0]
            out.append(line[far[-1]] if len(far) else line[0])
        return old.flat(g.project(np.array(out) @ turn.T))

    m2 = g.project(np.array([[cut - 0.18, 0, 0.0]]) @ turn.T)[0]
    meta['half'][str(tier)] = {'face': ring(0.03), 'cave': ring(wall), 'mid': old.flat(m2)}


def make_bowl(tier, meta):
    f, deep = old.block(tier), old.depth_of(tier)
    tip = math.radians(15)
    up = np.array([0, -math.sin(tip), math.cos(tip)])
    back = np.array([0, math.cos(tip), math.sin(tip)])
    mid = np.array([0, 0, 0.04 / g.UP[2] - g.SHIFT[2]])
    wall = WALL[tier] - 0.02
    over = lambda p: (p - mid) @ up + 0.016 * fbm(p, 4.5, 2, 35)
    rag = ragged(deep)
    b = m.fine(body(tier, lambda p: smax(smax(f(p), over(p), 0.012), (rag(p) - wall) * 0.9, 0.012)))
    s = skin_of(tier, b)
    k, h = rag(b.p), over(b.p)
    on = smooth(-0.016, -0.006, h)
    inside = smooth(wall - 0.006, wall + 0.006, k) * smooth(-0.004, -0.012, h)
    cut_skin(tier, s, k, on, inside)
    x = Gems(tier * 5 + 9)
    heart = hollow(tier, b, x, k, h, wall, up, tier + 70)
    put(tier, b, s, matter(tier, wall))
    x.build()
    m.lamp(heart + up * 0.06, DRUSE[tier][1], 15.0, 0.10)
    m.lamp(heart - up * 0.10, WARM.get(tier, '#FFB45A'), 10.0, 0.08)

    def ring(inside):
        out = []
        for a in np.arange(48) * TAU / 48:
            line = mid + np.outer(np.linspace(0, 1.3, 260), math.cos(a) * np.array([1.0, 0, 0]) - math.sin(a) * back)
            far = np.where(inside(line))[0]
            out.append(line[far[-1]] if len(far) else line[0])
        out = np.array(out)
        for _ in range(2):
            out = (np.roll(out, 1, 0) + 2 * out + np.roll(out, -1, 0)) / 4
        return old.flat(g.project(out))

    meta['bowl'][str(tier)] = {'lip': ring(lambda p: f(p) < 0), 'cave': ring(lambda p: rag(p) > wall), 'mid': old.flat(g.project(mid[None])[0])}


# ====================================================================== the finds
def make_rare(tier, meta):
    """The block has cracked open along a line of its own; blue crystals have grown out of the gap."""
    f, deep = old.block(tier), old.depth_of(tier)
    how = old.CRACK[tier]
    k = old.SIZE.get(tier, 1.0)
    line, hue = how['line'], how.get('light', RARE)
    if tier == 5:
        hue = ('#2FB4F4', '#FFFFFF')
    wz, ww = np.array(how['wide']).T
    ww = ww * (1.9 if tier == 4 else 1.45)
    side = lambda p: line(p / k) * k + 0.03 * fbm(p, 4.5, 2, 80 + tier) + 0.008 * fbm(p, 16, 2, 81)
    gap = lambda p: np.interp(p[:, 2] / k, wz, ww) - np.abs(side(p))
    b = m.fine(body(tier, lambda p: smax(f(p), gap(p), 0.012), 0.6))
    sg = np.sign(side(b.p))
    s = skin_of(tier, b)
    on = smooth(-0.006, -0.014, f(b.p))
    d = deep(b.p)
    cut_skin(tier, s, d, on, on * smooth(0.075, 0.095, d + 0.02 * fbm(b.p, 6, 2, 82)), RARE[0], 0.8)
    if how.get('lip'):      # on blue stone the crack needs a dark edge to stand against
        lip = smooth(-0.13, -0.05, gap(b.p)) * (1 - on)
        s.put(lip * 0.85, how['lip'], rough=0.5)
        s.emit = s.emit * (1 - lip)[:, None]
        s.grain *= 1 - lip
    foot = np.array([how.get('foot', 0.0), 0, -0.9])

    def part(p, s_):
        a = s_ * how['gape']
        c, e = np.cos(a), np.sin(a)
        q = p - foot
        return np.stack([q[:, 0] * c + q[:, 2] * e, q[:, 1], -q[:, 0] * e + q[:, 2] * c], 1) + foot

    where = part(b.p, sg)
    put(tier, b, s, matter(tier, 0.12), where, calm=True)     # calm: what the place grows itself stays small beside the blue
    x = Gems(tier * 7 + 2)
    rs = x.rs
    wide = gap(b.p)
    walls = np.where((np.abs(wide) < 0.016) & (d > 0.04) & (d < 0.34) & (b.n @ g.TOCAM > -0.35))[0]
    kept = []
    for size, apart, n in ((1.0, 0.135, 60), (0.62, 0.075, 160), (0.3, 0.036, 700)):
        for i in m.spread(where[walls], apart, n, rs, kept):
            i = walls[i]
            room = float(np.interp(b.p[i, 2] / k, wz, ww)) + 0.03
            out = norm(b.n[i] * rs.uniform(0.35, 0.8) + g.TOCAM * 0.55 + (0, 0, rs.uniform(0.1, 0.8)) + rs.normal(size=3) * 0.12)
            ln = size * room * rs.uniform(1.6, 2.5) + 0.03
            x.add(where[i] - out * 0.03, out, ln, min(size * rs.uniform(0.044, 0.058), ln * 0.4), *hue, glow=0.6, tip=False, point=1.6)
    core = Body(lambda p: smax(0.17 - deep(p), np.abs(side(p)) - 0.13, 0.03), 0.03)
    bed = np.where(core.n @ g.TOCAM > 0.1)[0]
    for size, apart, n in ((1.0, 0.13, 60), (0.6, 0.07, 160), (0.32, 0.036, 500)):
        for i in m.spread(core.p[bed], apart, n, rs, kept):
            i = bed[i]
            out = norm(g.TOCAM * 0.8 + core.n[i] * 0.4 + rs.normal(size=3) * 0.42)
            ln = size * rs.uniform(0.17, 0.27)
            x.add(core.p[i] - out * 0.02, out, ln, min(size * rs.uniform(0.046, 0.062), ln * 0.36), *hue, glow=0.6, tip=False, point=1.6)
    seen = g.project(where)
    ring = np.where((np.abs(wide) < 0.03) & (d > 0.03) & (d < 0.10) & (where[:, 1] < 0.25))[0]
    for (px, py), way, n, long in how['points']:        # where the longest have found their way out
        root = where[ring[np.argmin(np.hypot(seen[ring, 0] - px, seen[ring, 1] - py))]]
        u, v, w = g.basis(norm(np.array(way) * (1, 0.6, 1)))
        for j in range(n):
            a = j * 2.4 + tier
            off = 0 if j == 0 else 0.055 + 0.012 * j
            fan = u * math.cos(a) + v * math.sin(a)
            x.add(root + fan * off * 0.8 - w * 0.08, norm(w + fan * off * 5), long * (1.5 if j == 0 else rs.uniform(0.6, 1.15)) + 0.09,
                  0.085 if j == 0 else rs.uniform(0.048, 0.066), *hue, glow=0.55, tip=j < 3, point=1.7)
    x.build()
    glow = g.Paint(len(core.p), '#0A2F90', 0.3)
    glow.emit[:] = col('#0A48D0') * 0.55
    g.mesh(core.p, core.f, glow, g.surface(0.0, 0.2, 2.0, ao=False, bump=0.0))
    front = ring[where[ring, 1] < np.quantile(where[ring, 1], 0.6)]
    front = front[np.argsort(-where[front, 2])]
    course = [np.median(seen[p_], axis=0) for p_ in np.array_split(front, 11)]
    for p_ in np.array_split(front, 4):
        m.lamp(np.median(where[p_], axis=0) + g.TOCAM * 0.22, '#4AA8FF', 1.6, 0.05)
    meta['fx'][f'{tier}-rare'] = {'veins': [old.flat(course)], 'tips': old.flat(g.project(np.array(x.tips))), 'win': [], 'spots': old.spots(b, 9)}


def make_epic(tier, meta):
    """Amethyst has broken through the crown: great points with a skirt of small ones, the stone burst open round their feet."""
    f = old.block(tier)
    way, long, wide, _, point, _ = old.CROWN[tier]
    long = min(long, 0.70) if tier == 3 else long       # it stands on the highest stone: keep it in the picture
    point = float(np.clip(point, 1.0, 2.2))
    x = Gems(tier * 11 + 4)
    rs = x.rs
    lean = way * 0.62
    root = hit(f, (lean, -0.3, 1.0))
    axis = norm((way * 0.42, -0.12, 1.0))
    feet = []
    rows = [(0.0, 0.0, 1.0, 1.0), (-0.21, -0.06, 0.74, 0.80), (0.24, -0.06, 0.82, 0.86), (-0.44, -0.02, 0.52, 0.66), (0.47, -0.02, 0.58, 0.68),
            (-0.10, -0.32, 0.50, 0.62), (0.15, -0.34, 0.40, 0.60), (0.36, -0.3, 0.32, 0.5), (-0.34, -0.28, 0.36, 0.52), (0.64, -0.05, 0.34, 0.45), (-0.62, -0.1, 0.28, 0.42)]
    for u, v, ln, w in rows:
        a = hit(f, norm((lean + u, -0.3 + v * 1.6, 1.0)))
        out = norm(axis + np.array([u * 1.15, v * 1.3, -abs(u) * 0.25]) + rs.normal(size=3) * 0.04)
        x.add(a - out * 0.07, out, long * ln * rs.uniform(0.94, 1.08) + 0.07, wide * w * 0.92, *EPIC, glow=0.42, point=point)
        feet.append(a)
    for i in range(46):
        a = hit(f, norm((lean + rs.normal() * 0.38, -0.35 + rs.normal() * 0.33, 1.0)))
        out = norm(axis * 0.8 + (a - root) * 1.6 + rs.normal(size=3) * 0.25)
        ln = rs.uniform(0.09, 0.24)
        x.add(a - out * 0.03, out, ln + 0.03, min(wide * rs.uniform(0.24, 0.40), ln * 0.35), *EPIC, glow=0.45, tip=False, point=point)
        feet.append(a)
    near_ = lambda p: np.min([np.linalg.norm(p - a, axis=1) for a in feet], 0)
    b = m.fine(body(tier, f))
    s = skin_of(tier, b)
    near = near_(b.p) + 0.05 * fbm(b.p, 5, 2, 91)
    bed = smooth(0.12, 0.07, near)
    s.high += 0.03 * smooth(0.17, 0.10, near) - 0.045 * bed     # the stone stands up round the wound
    s.put(smooth(0.20, 0.11, near) * 0.7, '#3A1466', rough=0.4)
    s.put(bed, '#5A14B4', rough=0.25, emit='#8A2CF0', k=0.5)
    s.moss *= smooth(0.13, 0.20, near)
    s.grain *= 1 - bed
    f1, f2, _ = cells(b.p + 0.05 * fbm(b.p, 3, 2, 92)[:, None], 2.6, 40 + tier)
    vein = (1 - smooth(0.012, 0.045, f2 - f1)) * smooth(0.55, 0.2, near)
    s.high -= 0.018 * vein
    s.put(vein, '#D79AFF', emit='#A848FF', k=1.0)
    s.moss *= 1 - vein
    on = put(tier, b, s, matter(tier), grow=False, whole=True)
    GROW[tier](on, lambda p: np.linalg.norm(p - root) > 0.42) if tier in GROW else None
    sugar = np.where((bed > 0.6) & (b.n @ g.TOCAM > -0.2))[0]
    for i in m.spread(b.p[sugar], 0.030, 900, rs):
        i = sugar[i]
        out = norm(b.n[i] + rs.normal(size=3) * 0.35)
        ln = rs.uniform(0.03, 0.07)
        x.add(on.p[i] - out * 0.01, out, ln, ln * 0.33, *EPIC, glow=0.35, tip=False)
    x.build()
    m.lamp(root + axis * 0.16 + g.TOCAM * 0.18, '#C070FF', 2.5, 0.08)
    tips = sorted(g.project(np.array(x.tips)).tolist(), key=lambda t: t[1])[:8]
    meta['fx'][f'{tier}-epic'] = {'veins': [], 'tips': old.flat(tips), 'win': [], 'spots': old.spots(b, 9)}


def make_mythic(tier, meta):
    """The shell has come apart into plates that float round a heart of fire opal and amber points."""
    old.whole_skin()
    f, deep = old.block(tier), old.depth_of(tier)
    seeds = fib(15, 4 + tier, 0.16)
    gone = int(np.argmax(seeds @ norm((0.30, -1.0, 0.22))))

    def which(p):
        d = norm(p - (0, 0, -0.05)) + 0.07 * np.stack([fbm(p, 2.6, 2, s) for s in (95, 96, 97)], 1)
        dot = d @ seeds.T
        two = np.partition(dot, -2, axis=1)[:, -2:]
        return np.argmax(dot, 1), (two[:, 1] - two[:, 0]) * np.linalg.norm(p, axis=1) * 0.75

    def plates(p):
        who, wall = which(p)
        shell = smax(smax(f(p), deep(p) - 0.2, 0.02), 0.014 - wall, 0.02)
        return np.where(who == gone, np.maximum(shell, 0.03), shell)

    b = m.fine(body(tier, plates))
    who, _ = which(b.p)
    s = skin_of(tier, b)
    d = deep(b.p) + 0.012 * fbm(b.p, 6, 2, 34)
    on = smooth(-0.006, -0.016, f(b.p))
    cut_skin(tier, s, d, on, on * smooth(0.165, 0.185, d), '#E07010', 0.28)
    rs = np.random.RandomState(tier + 50)
    off = np.array([s_ * rs.uniform(0.13, 0.19) + (0, 0, 0.05 + 0.14 * max(0, s_[2])) for s_ in seeds])
    turn = [rot(norm(rs.normal(size=3)), rs.uniform(-0.13, 0.13)) for _ in seeds]
    small = 0.83
    out, n2 = np.empty_like(b.p), b.n.copy()
    for i in range(len(seeds)):
        k = who == i
        if k.any():
            mid = b.p[k].mean(0)
            out[k] = (((b.p[k] - mid) @ turn[i]) + mid) * small + off[i]
            n2[k] = b.n[k] @ turn[i]
    lift = np.array([0, 0, 0.02])
    put(tier, b, s, matter(tier, 0.185), out + lift, n2)
    core = Body(lambda p: np.linalg.norm(p, axis=1) - 0.36 + 0.03 * fbm(p, 4, 2, 3), 0.02)
    k = g.Paint(len(core.p), '#8A2A00', 0.3)
    k.emit[:] = col('#FF7A08') * 0.7
    g.mesh(core.p + lift, core.f, k, g.surface(0.0, 0.3, 1.6, ao=False, bump=0.0))
    x = Gems(tier * 9)
    kept = []
    ballpts = fib(4000, 3) * 0.36
    for size, apart, n in ((1.0, 0.20, 40), (0.62, 0.10, 160), (0.34, 0.05, 700)):
        for i in m.spread(ballpts, apart, n, x.rs, kept):
            w = norm(norm(ballpts[i]) + x.rs.normal(size=3) * 0.16)
            ln = size * x.rs.uniform(0.24, 0.42)
            x.add(ballpts[i] - w * 0.03 + lift, w, ln, min(0.082 * size * x.rs.uniform(0.8, 1.25), ln * 0.36), *AMBER, glow=0.95, tip=False, point=1.6)
    y = Gems(tier)
    for i in range(9):
        a = i * 2.4 + 0.5
        c = np.array([math.cos(a) * rs.uniform(0.98, 1.12), rs.uniform(-0.4, 0.1), math.sin(a) * rs.uniform(0.72, 0.95) + 0.1])
        y.add(c, norm(rs.normal(size=3)), rs.uniform(0.08, 0.13), rs.uniform(0.026, 0.040), *AMBER, glow=0.8, point=1.4)
    x.items += y.items
    x.build()
    for w in (seeds[gone], (-0.7, -0.6, 0.5), (0.7, -0.5, -0.4), (0.0, -0.5, 0.9), (-0.6, -0.6, -0.5)):
        m.lamp(norm(w) * 0.74 + lift, '#FFA030', 1.7, 0.05)
    mid = g.project((seeds[gone] * 0.5 + lift)[None])[0]
    meta['fx'][f'{tier}-mythic'] = {'veins': [], 'tips': old.flat(g.project(np.array(y.tips))), 'win': old.flat([mid[0], mid[1], 0.34, 0.32]), 'spots': old.spots(b, 9)}


def make_golden(tier, meta):
    """The block under poured gold, chased by hand: dents of the hammer, bright ridges, a dark patina in the folds; at the foot the
    stone of the place looks out."""
    old.whole_skin()
    POCKETS2.clear()
    f = old.one_heart(old.block(tier)) if tier == 5 else old.block(tier)
    if tier == 2:
        f = lambda p: old.basalt(p) - 0.008
    raw = Body(f, 0.04)
    d = fib(24, {5: 71}.get(tier, 60 + tier), 0.14)
    h = np.array([np.quantile(raw.p @ n, 0.992) for n in d]) * np.random.RandomState(tier).uniform(0.88, 0.97, 24)
    rs = np.random.RandomState(tier + 40)
    feet = [(a + rs.uniform(-0.14, 0.14), rs.uniform(0.12, 0.19), rs.uniform(0.10, 0.42)) for a in np.linspace(-2.7, 2.7, 9)]

    def poured(p):
        a = np.arctan2(p[:, 0], -p[:, 1])
        return p[:, 2] + (0.40 if tier == 5 else 0.14) + 0.05 * np.sin(a * 3 + tier) + sum(ln * np.exp(-((a - at) / w) ** 4) for at, w, ln in feet)

    cast = lambda p: smax(f(p) * 0.9, planes(p, d, h, 0.02) - 0.2 * smooth(0.02, -0.03, poured(p)), 0.015)
    rs = np.random.RandomState({5: 23}.get(tier, tier + 7))
    runs = [(a + rs.uniform(-0.12, 0.12), rs.uniform(0.11, 0.17), rs.uniform(0.28, 0.85)) for a in np.linspace(-2.6, 2.6, 9)]

    def melt(p):
        a = np.arctan2(p[:, 0], -p[:, 1])
        hem = 0.42 + 0.05 * np.sin(a * 5) - sum(ln * np.exp(-((a - at) / w) ** 4) for at, w, ln in runs)
        near = np.min([np.hypot((a - at) * 0.75, p[:, 2] - (0.42 - ln * 0.93)) for at, w, ln in runs], 0)
        return smooth(-0.01, 0.10, p[:, 2] - hem) * (0.038 + 0.03 * smooth(0.16, 0.0, near) + 0.05 * fbm(p, 2.1, 2, 67))

    b = m.fine(body(tier, lambda p: cast(p) - melt(p) - 0.035 * smooth(-0.015, 0.05, poured(p)), 0.8))
    s = skin_of(tier, b)
    over = smooth(-0.008, 0.004, poured(b.p))
    k = smooth(0.006, 0.02, melt(b.p))
    e = b.edge(0.02)
    au = Skin(len(b.p), '#F0A21A', 0.24, 1.0)
    au.col = old.two_tone(b.p, '#FFA41A', '#FFBC36', '#FFD05A', 1.3, 66, 0.25)
    f1, f2, _ = cells(b.p, 6.5, 12)
    dent = smooth(0.62, 0.0, f1) * (1 - k)              # the blows of a small round hammer
    au.high = -0.013 * dent
    au.put(smooth(0.08, 0.4, e), '#FFF0B8', rough=0.10)
    au.put(smooth(0.05, 0.5, -e) * 0.9, '#944E08', rough=0.4)
    au.put(k * 0.8, '#FFC63A', rough=0.13)
    au.put(k * smooth(0.2, 0.8, e), '#FFF7D0')
    for key in ('rough', 'metal', 'high', 'moss'):
        setattr(s, key, getattr(s, key) * (1 - over) + getattr(au, key) * over)
    s.col, s.emit = mix(s.col, au.col, over), s.emit * (1 - over)[:, None]
    s.grain *= 1 - over
    s.moss *= poured(b.p) < -0.05
    s.put(smooth(-0.07, -0.008, poured(b.p)) * (1 - over) * 0.7, '#2A1206')
    put(tier, b, s, matter(tier, coat=0.25), grow=False)
    meta['fx'][f'{tier}-golden'] = {'veins': [], 'tips': [], 'win': [], 'spots': old.spots(b, 12)}


# ====================================================================== what special rocks wear
def _dressed(fn):
    """The bands and settings of geodes.py, in worked metal: every painted metal part gets the material above."""
    def run(tier, meta):
        import bpy
        plain, mats = g.surface, {}

        def surface(grain=0.1, coat=0.3, *a, **k):
            if 'metal' not in mats:
                mats['metal'] = m.metal()
            return mats['metal']
        glass = m.glass(ior=1.75, clear=0.6, streak=0.15, depth=5.0, edge=1.0)
        cut, strap = old.jewel, old.strap
        old.jewel = lambda at, axis, r, deep, pale: m.brilliant(at, axis, r * 1.02, deep, pale, glass)
        old.strap = forged
        g.surface = surface
        try:
            fn(tier, meta)
        finally:
            g.surface, old.jewel, old.strap = plain, cut, strap
    return run


def forged(points, outs, side, wide, thick, rivets, iron):
    """A band of forged iron: rolled edges worn bright, a sunk field with a brass rope down its middle, set rivets."""
    profile = [(-0.5, 0.0), (-0.5, 0.7), (-0.44, 1.0), (-0.34, 1.05), (-0.27, 0.9), (-0.25, 0.55), (0.25, 0.55), (0.27, 0.9), (0.34, 1.05), (0.44, 1.0), (0.5, 0.7), (0.5, 0.0)]
    tone = ['#2E3642', '#5E6C80', '#DCE6F0', '#B8C6D8', '#7C8CA2', '#5A6678', '#6E7C92', '#8290A8', '#A8B6C8', '#D0DCE8', '#55627A', '#2A313C']
    wide = wide * 1.06
    v, c, f = [], [], []
    n = len(profile)
    rs = np.random.RandomState(5)
    dent = np.convolve(rs.normal(size=(len(points) + 8)), np.ones(5) / 5, 'same')[4:-4]
    for p, o, d in zip(points, outs, dent):
        for j, ((a, h), t) in enumerate(zip(profile, tone)):
            v.append(p + side * a * wide * (1 + 0.05 * d) + o * h * thick * (1 + 0.10 * d))
            c.append(np.clip(col(t) * (1 + 0.12 * d), 0, 1))
    for i in range(len(points) - 1):
        for k in range(n - 1):
            a = i * n + k
            f.append([a, a + 1, a + n + 1, a + n])
    paint = g.Paint(len(v), rough=0.32, metal=0.9)
    paint.col = np.array(c)
    g.mesh(v, f, paint, g.surface())
    mid = points + outs * thick * 0.62
    along = np.linspace(0, 1, len(points) * 3)
    fine_ = np.stack([np.interp(along, np.linspace(0, 1, len(points)), mid[:, i]) for i in range(3)], 1)
    fo = np.stack([np.interp(along, np.linspace(0, 1, len(points)), outs[:, i]) for i in range(3)], 1)
    for ph in (0, math.pi):     # two strands, twisted
        w = np.arange(len(fine_)) * 0.62 + ph
        g.tube(fine_ + side * np.sin(w)[:, None] * wide * 0.07 + fo * (np.cos(w) * wide * 0.07)[:, None], wide * 0.062, '#E8A838', rough=0.2, metal=1.0, sides=6)
    for i in rivets:
        i = int(i)
        at = points[i] + outs[i] * thick * 0.62
        g.ball(at, wide * 0.25, '#8A94A6', rough=0.3, metal=1.0, axis=outs[i], squash=0.45)
        g.ball(at + outs[i] * wide * 0.06, wide * 0.17, '#FFC84A', rough=0.16, metal=1.0, axis=outs[i], squash=0.8)


make_studded, make_armor = _dressed(old.make_studded), _dressed(old.make_armor)


def make_scars(tier, _meta):
    """Three wounds, one for each blow: a chip knocked out of the stone, agate on its edge and first crystals in its ground."""
    f, deep = old.block(tier), old.depth_of(tier)
    places = []
    for (x, y), r in old.SCARS:
        start = np.array([x - g.SHIFT[0], 0, -y / g.UP[2] - g.SHIFT[2]])
        ray = start + np.outer(np.linspace(1.6, -0.6, 500), g.TOCAM)
        places.append((ray[int(np.argmax(f(ray) < 0))], *g.basis(g.TOCAM), r))

    def wound(p, i):
        at, u, v, w, r = places[i]
        q = p - at
        a, b, c = q @ u, q @ v, q @ w
        return (np.sqrt((a / r) ** 2 + (b / (r * 0.82)) ** 2 + (c / (r * 0.62)) ** 2) * (1 + 0.5 * fbm(p, 4.2, 3, 70 + i)) - 1) * r * 0.6

    def hurt(p):
        d = f(p)
        for i in range(3):
            d = smax(d, -wound(p, i), 0.012)
        return d

    b = m.fine(body(tier, hurt))
    s = skin_of(tier, b)
    on = smooth(-0.004, -0.012, f(b.p))
    k = deep(b.p) + 0.014 * fbm(b.p, 5, 2, 8)
    bed = on * smooth(0.075, 0.090, k)
    cut_skin(tier, s, k, on, bed, light=0.5)
    masks = [g.project(b.p[(wound(b.p, i) < 0.035) & (b.n @ g.TOCAM > -0.2)]) for i in range(3)]
    near = np.min([wound(b.p, i) for i in range(3)], 0)
    s.moss *= near > 0.03
    put(tier, b, s, matter(tier, 0.10))
    x = Gems(tier * 5 + 1)
    kept = []
    pool = np.where(bed > 0.5)[0]
    for size, apart, n in ((1.0, 0.075, 40), (0.5, 0.034, 400)):
        for i in m.spread(b.p[pool], apart, n, x.rs, kept) if len(pool) else ():
            i = pool[i]
            out = norm(b.n[i] + g.TOCAM * 0.4 + x.rs.normal(size=3) * 0.3)
            ln = size * x.rs.uniform(0.07, 0.12)
            x.add(b.p[i] - out * 0.01, out, ln, ln * 0.32, *DRUSE[tier], glow=0.55, tip=False)
    x.build()
    pic = grade(g.photograph(f'{tier}-hurt', bloom=0, ink=0, rim=0), *GRADE.get('common', (1.14, 1.10, 1.06)))
    folder = g.SCRATCH or os.path.join(old.rig.ASSETS, 'geode')
    os.remove(os.path.join(folder, f'{tier}-hurt.webp'))
    if not QUICK:
        pic = pic.resize((640, 640), g.Image.LANCZOS)
    size = pic.width
    whole = np.asarray(pic).astype(float)
    for i, pts in enumerate(masks):
        k = np.zeros((size, size))
        px = ((pts + (g.VIEW / 2, g.TOP)) / g.VIEW * size).astype(int)
        px = px[(px >= 0).all(1) & (px < size).all(1)]
        k[px[:, 1], px[:, 0]] = 1
        q = size / 640
        k = old.ndimage.binary_closing(k, iterations=max(1, int(4 * q)))
        k = old.ndimage.gaussian_filter(old.ndimage.binary_dilation(k, iterations=max(1, int(3 * q))).astype(float), 1.6 * q)
        out = whole.copy()
        out[..., 3] *= np.clip(k * 1.2 - 0.1, 0, 1)
        out[out[..., 3] < 1] = 0
        save(g.Image.fromarray(out.astype(np.uint8), 'RGBA'), f'{tier}-scar{i + 1}', 78)


# ====================================================================== the photograph
BLOOM = {'rare': 0.30, 'epic': 0.22, 'mythic': 0.35}


def shoot(tier, kind, meta):
    import bpy
    old.HOLES4, old.BORED = list(old.ALL_HOLES[0]), list(old.ALL_HOLES[1])
    old._depths.clear()
    POCKETS2[:] = ALL2
    size = SIZE.get(kind, 640)
    scene = g.stage(300 if QUICK else 768, 12 if QUICK else 32, int(os.environ.get('ROCK_THREADS', '2')))
    scene.cycles.max_bounces, scene.cycles.transmission_bounces, scene.cycles.transparent_max_bounces = 9, 8, 12
    scene.cycles.caustics_refractive = scene.cycles.caustics_reflective = False
    scene.cycles.sample_clamp_indirect = 6.0
    if kind == 'golden':
        g.light_from('gold')
    elif tier in (5, 8):
        g.light_from('snow' if tier == 5 else 'night')
    old.settle(tier)
    globals()[f'make_{kind}'](tier, meta)
    if kind == 'scars':     # it saves its own three
        return
    pic = g.photograph(f'{tier}-{kind}', bloom=0 if QUICK else BLOOM.get(kind, 0.0), quality=80, crop=None if QUICK else size)
    save(grade(pic, *GRADE.get(kind, (1.14, 1.10, 1.06))), f'{tier}-{kind}', QUALITY.get(kind, 78))


def grade(pic, sat, contrast, light):
    """The last touch on the finished picture: more colour, darker darks, brighter lights; the ink line stays."""
    a = np.asarray(pic).astype(float) / 255
    c = np.clip(a[..., :3] * light, 0, 1)
    c = c + (contrast - 1) * 4 * c * (1 - c) * (c - 0.42)
    grey = (c @ np.array([0.3, 0.55, 0.15]))[..., None]
    a[..., :3] = np.clip(grey + (c - grey) * sat, 0, 1)
    return g.Image.fromarray((a * 255 + 0.5).astype(np.uint8), 'RGBA')


def save(pic, name, quality):
    if os.environ.get('ROCK_MASTERS'):     # the picture without loss, to be saved again in another quality
        os.makedirs(os.environ['ROCK_MASTERS'], exist_ok=True)
        pic.save(os.path.join(os.environ['ROCK_MASTERS'], name + '.png'))
    path = os.path.join(g.SCRATCH or os.path.join(old.rig.ASSETS, 'geode'), name + '.webp')
    pic.save(path, 'WEBP', quality=quality, alpha_quality=40, method=6)    # the edge loses nothing one can see, a fifth of the bytes
    print('saved', path, os.path.getsize(path) // 1024, 'KB', flush=True)


QUALITY = {'common': 62, 'rare': 60, 'epic': 62, 'mythic': 56, 'half': 66, 'bowl': 66, 'golden': 62}
GRADE = {'golden': (1.08, 1.06, 1.08)}       # colour, contrast, light


def main(args):
    global QUICK, FINE
    if '--quick' in args:
        QUICK, FINE = True, 0.014
        old.QUICK, old.LITTLE = True, 0.02
        args = [a for a in args if a != '--quick']
    for a in args or [str(t) for t in SKIN]:
        t, _, k = a.partition(':')
        for kind in ([k] if k else KINDS):
            meta = {'outline': {}, 'fx': {}, 'half': {}, 'bowl': {}, 'trait': {}}
            shoot(int(t), kind, meta)
            if not QUICK:
                old.save_meta(meta)


if __name__ == '__main__':
    main(sys.argv[1:])
