"""Buddy skins of version 10: the Jade Temple Guardian (golem) and the Honey Queen (sprite), with the tools of buddyskin_a.py.

    python art/buddyskin_e.py look <id> | parts <id> [part ...] | still <id> | effects [id] | scene <id> [name ...] | boxes

Afterwards four pictures of honeysprite are saved again, smaller (WEBP quality: still 74, halo 48, needle 70, head 70),
so that a skin stays under 180 KB.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import buddyskin_a as A  # noqa: E402
from buddyskin_a import *  # noqa: E402,F401,F403
from buddyskin_a import (B, Face, K, L, R, ball, block, box, crystal, cut_gem, cyl, enamel, extrude, faceted, glow, gold, lathe, leaf, light_ring, limb,  # noqa: E402
                         mitt, petal, polish, rig, smooth_lathe, soft, start, stone, tones, torus, tube)


# ---------------------------------------------------------------- the guardian of the jade temple (golem)
def jade(k=0):
    """Polished nephrite: milky clouds in the green, light just under the skin."""
    c = (('#0B5A3C', '#1C8E5E', '#3FBF86', '#A6F0C8'), ('#06402C', '#127048', '#2A9C6A', '#7ADCA8'), ('#2C9C70', '#58C898', '#8CE6BC', '#DCFFEE'))[k]
    m = K.noisy(rig.material('jade', c[1], rough=0.16, coat=1.0), [(0.28, c[0]), (0.46, c[1]), (0.62, c[2]), (0.82, c[3])], scale=1.3, detail=5, distort=1.4, emit=0.13, bump=0.05)
    return m


def curl(x, z, y, r, s, mat, w=1.0, turns=1.45, a0=0.0):
    """A scroll of gold wire, wound inwards."""
    n = 26
    pts = []
    for i in range(n):
        t = i / (n - 1)
        a = a0 + t * turns * math.tau
        q = r * (1 - 0.86 * t)
        pts.append((x + s * q * math.cos(a), y, z + q * math.sin(a)))
    tube(pts, w, mat, radii=[0.45 + 0.75 * min(1, 2.6 * i / n) for i in range(n)])
    ball(w * 1.6, mat, at=pts[-1], detail=3)


def lotus(open_, mats, au, r=1.0):
    """open_ 0: a bud. 1: flat and wide, a pearl of light in its heart."""
    if open_ > 0.5:
        smooth_lathe([(1, 0), (5.4 * r, 1), (6.6 * r, 5 * r), (5.6 * r, 7.6 * r), (0.2, 8 * r)], au)
        ball(4.4 * r, mats[4], at=(0, -1.5, 11 * r), detail=4)
        for i in range(12):
            q = math.tau * i / 12
            tube([(5.6 * r * math.cos(q), 5.6 * r * math.sin(q), 6 * r), (7.6 * r * math.cos(q), 7.6 * r * math.sin(q), 12 * r)], 0.5 * r, au, radii=[0.8, 1.6])
        rows = ((8, 24, 7.4, 0.95, 0.25, 0), (8, 25, 7.0, 0.62, 0.20, 1), (7, 23, 6.2, 0.30, 0.12, 2))
    else:
        rows = ((6, 21, 7.0, 0.42, -0.26, 0), (5, 24, 7.4, 0.26, -0.24, 1), (4, 25, 7.0, 0.10, -0.12, 2))
    for ring, (n, long, wide, lean, flare, m) in enumerate(rows):
        for i in range(n):
            petal((5.0 if open_ > 0.5 else 2.0) * r, 360 * i / n + ring * 24 + 8, long * r, wide * r, mats[m], lean, flare, cup=0.34, n=11, thick=0.8 * r)


def lotus_mats():
    return [K.fresnel(d, e, emit=0.24, rough=0.2, metal_=0.0, blend=0.42, mid=m) for d, m, e in
            (('#C42C74', '#FF86B4', '#FFE6F0'), ('#E85A94', '#FFB2CF', '#FFFFFF'), ('#FF8CB8', '#FFD8E6', '#FFFFFF'))] + [None, L.ember_glow('#FFFBE0', '#FFC23A', 1.5)]


def jadegolem():
    f = start(16)
    fc = Face()
    au, pol = gold(0.18, 0.85), polish()
    j, dark_j, pale_j = jade(0), jade(1), jade(2)
    red = enamel('#D8323A', '#6A0A16', '#FF8C86', 0.25)
    pearl_ = tones('#FFC23A', '#B05A00', '#FFF4C0', 0.7)
    hollow = rig.material('hollow', '#04231A', rough=0.4, coat=0.6)
    eye = L.ember_glow('#FFE88A', '#FF9A12', 1.0)
    ink = rig.material('inkeye', '#3A1404', rough=0.08, coat=1.0)
    pink = lotus_mats()
    with f.part('disc', (0, 20, 69), flat=True):
        # the moon gate he guards: a ring of jade held in gold, with clouds round it
        q = [math.tau * i / 96 for i in range(96)]
        K.ring_plate([(43 * math.cos(a), 43 * math.sin(a)) for a in q], [(30 * math.cos(a), 30 * math.sin(a)) for a in q], 5, dark_j, at=(0, 21, 69), bevel=1.2)
        for r, w in ((43.4, 1.7), (30, 1.5)):
            torus(r, w, au, at=(0, 18.4, 69), rot=(90, 0, 0))
        for i in range(12):
            a = math.tau * i / 12
            x, z = 36.6 * math.sin(a), 69 + 36.6 * math.cos(a)
            if i % 3 == 0:
                stone(3.4, 3.4, pearl_, pol, (x, 16.8, z), claws=4)
            else:
                curl(x, z, 17.6, 4.4, 1 if i % 2 else -1, pol, 0.8, 1.3, a)
        for i in range(8):
            a = math.tau * (i + 0.5) / 8
            extrude(soft([(-5, 0), (-4.4, 4), (0, 9), (4.4, 4), (5, 0)], 2), 2.4, pol, at=(44 * math.sin(a), 21, 69 + 44 * math.cos(a)), rot=(0, math.degrees(a), 0), bevel=0.7)
    for s, n in ((-1, 'legL'), (1, 'legR')):
        with f.part(n, (s * 12, -2, 20)):
            box(19, 19, 17, dark_j, at=(s * 13, -3, 13), bevel=6)
            torus(10.6, 1.5, au, at=(s * 13, -3.4, 10.6), scale=(1, 1, 1))
            box(24, 28, 9, j, at=(s * 13.6, -6, 4.6), bevel=4)
            for i in (-1, 0, 1):
                ball(1, pol, at=(s * 13.6 + i * 7, -19.6, 3.8), scale=(2.9, 2.2, 3.0), detail=3)
    with f.part('body', (0, 0, 22)):
        # one great smooth stone, wide in the belly, with a roof for a hat
        box(78, 54, 50, j, at=(0, 0, 44), bevel=19)
        torus(1, 0.05, au, at=(0, 0, 27.6), scale=(38.4, 26.6, 30))
        for s in (-1, 1):
            # clouds of gold wire on cheeks and belly
            curl(s * 30, 60.5, -24.2, 5.4, s, au, 0.9, 1.5, 0.4)
            curl(s * 23.4, 32.0, -26.0, 5.6, -s, au, 0.95, 1.5, 2.2)
            curl(s * 33.6, 38.5, -21.8, 4.2, s, au, 0.8, 1.4, 4.0)
            tube([(s * 34.6, -20, 55), (s * 37.4, -17, 49), (s * 36, -19.4, 43)], 0.8, au)
        # the brim of the roof: swept up at the corners, tiles in rows
        box(66, 48, 4.6, red, at=(0, 0, 70), bevel=1.6)
        for z, w, h_, m in ((73.4, 45, 10, dark_j), (83.0, 29, 7.6, dark_j)):
            pts = []
            for i in range(25):
                t = i / 24 * 2 - 1
                pts.append((t * w, 7.4 * abs(t) ** 3.2))
            for i in range(24, -1, -1):
                t = i / 24 * 2 - 1
                pts.append((t * w * 0.62, h_ + 0.4 * abs(t)))
            extrude(pts, 44 if w > 40 else 32, m, at=(0, 0, z - 2), bevel=1.0)
            front = -23.4 if w > 40 else -17.4
            tube([(t / 12 * w, front, z - 2.2 + 7.4 * abs(t / 12) ** 3.2) for t in range(-12, 13)], 1.5, au)
            for t in range(-7, 8):
                q_ = t / 7.6
                tube([(q_ * w, front, z - 0.6 + 7.4 * abs(q_) ** 3.2), (q_ * w * 0.63, front + 0.4, z - 1.8 + h_)], 1.15, j)
                ball(1.45, pol, at=(q_ * w, front - 1.2, z - 1.4 + 7.4 * abs(q_) ** 3.2), detail=3)
            for s in (-1, 1):
                curl(s * (w + 1.6), z + 9.0, front, 3.6, -s, pol, 1.0, 1.2, -1.2)
        box(38, 34, 3, au, at=(0, 0, 81), bevel=1)
        lathe([(11.4, 88), (13, 89.6), (11.2, 92.2), (7.4, 93)], au)
        # face
        for x in (-10.6, 12.6):
            fc.above(lambda: torus(1, 0.12, au, at=(x, -26.6, 52), rot=(90, 0, 0), scale=(9.4, 10.2, 10)))
            ball(1, hollow, at=(x, -25.4, 52), scale=(9.0, 3.4, 9.8))
            fc.open(lambda: (ball(1, eye, at=(x, -27.4, 51.8), scale=(7.4, 2.6, 8.2)),
                             ball(1, ink, at=(x + 0.8, -29.4, 51.2), scale=(4.4, 1.5, 5.4)),
                             ball(2.1, fc.spark, at=(x - 1.4, -31, 54.6), detail=3),
                             ball(0.95, fc.spark, at=(x + 2.8, -30.9, 49.0), detail=3)))
        fc.above(lambda: [curl(1 + s * 13.5, 65.2, -27.4, 4.2, -s, pol, 1.25, 1.1, 3.6) or tube([(1 + s * 4, -28.2, 62.2), (1 + s * 9, -28.4, 64.6), (1 + s * 16, -27.4, 66.4)], 1.5, pol, radii=[0.6, 1.1, 1]) for s in (-1, 1)])
        stone(2.7, 3.5, pearl_, pol, (1, -27.4, 65.4), claws=0)
        ball(1, pale_j, at=(1, -28.4, 46.2), scale=(3.6, 2.6, 2.5))
        blush = rig.material('bl', '#FF9A8C', rough=0.5, emit='#FF7A6E', emit_strength=0.3)
        for x in (-20.6, 22.8):
            ball(1, blush, at=(x, -26.0, 42.6), scale=(3.9, 1.3, 2.4))
        tube([(-6.4, -27.9, 40.8), (-3, -28.4, 38.6), (1, -28.6, 37.8), (5, -28.4, 38.6), (8.4, -27.9, 40.8)], 1.25, hollow, radii=[0.6, 1, 1.1, 1, 0.6])
        for x in (-4.6, 6.6):
            crystal(4.6, 1.4, rig.material('tusk', '#FFF6DE', rough=0.2, coat=0.8), at=(x, -28.8, 38.6), rot=(6, 0, 0), sides=6, tip=0.8)
    with f.part('lids', (1, -27, 61)):
        for x in (-10.6, 12.6):
            fc.lid(x, -24.4, 52, 7.6, 8.4, dark_j, pol, 1.6)
    with f.part('grin', (1, -28, 41)):
        fc.grin(1, -29.2, 39.4, 7.4, 4.8)
    for s, n in ((-1, 'armL'), (1, 'armR')):
        with f.part(n, (s * 38, -4, 60)):
            ball(1, j, at=(s * 43, -5, 60), scale=(14.5, 14, 13.4))
            torus(12.2, 1.6, au, at=(s * 45, -5, 53.4), rot=(0, s * 14, 0))
            curl(s * 44, 62.2, -19.6, 5.4, s, pol, 0.95, 1.5, 0.6)
            box(18, 18, 24, dark_j, at=(s * 48.5, -10, 39), bevel=7)
            lathe([(10.4, -7), (12.8, -5.4), (12.0, 0), (13.4, 5.6), (11.4, 7.2)], au, at=(s * 49, -11, 30.6))
            for i in (-1, 0, 1):
                stone(2.2, 2.9, pearl_ if i == 0 else [red], pol, (s * 49 + i * 7.4, -24.2 + 2.4 * abs(i), 30.8), rot=(0, 0, i * 34), claws=0)
            box(28, 26, 22, j, at=(s * 49, -12, 13.4), bevel=8.5)
            for i in range(4):
                x = s * 49 - 9.6 + i * 6.4
                box(6.0, 6.4, 10, pale_j, at=(x, -24.4, 10.6), bevel=2.8)
    with f.part('outfit', (0, -20, 30)):
        # a sash of red silk with a seal and two tassels
        tube([(-31, -22.0, 34.0), (-18, -28.0, 30.2), (0, -29.6, 28.6), (18, -28.0, 30.2), (31, -22.0, 34.0)], 2.9, red, radii=[0.7, 1, 1.1, 1, 0.7])
        for i in range(-3, 4):
            if i:
                ball(1.7, pol, at=(i * 7.4, -31.4 + abs(i) * 0.9, 28.8 + abs(i) * 0.62), detail=3)
        cyl(7.4, 3, au, at=(0, -31.6, 27.6), rot=(90, 0, 0), bevel=1)
        stone(4.4, 4.4, tones('#22C482', '#04583A', '#C8FFE4', 0.5), pol, (0, -34, 27.6), claws=4)
        for s in (-1, 1):
            tube([(s * 6.6, -31.6, 25), (s * 8.4, -32, 20.4)], 0.8, au)
            ball(2.0, pol, at=(s * 8.4, -32, 19.6), detail=3)
            lathe([(1.4, 0), (2.4, -3), (3.0, -10), (0.3, -10.4)], red, at=(s * 8.4, -32, 19))
    with f.part('bud', (0, 0, 91)):
        L.group(L.collect(lambda: lotus(0, pink, au, 0.92)), at=(0, -2, 91))
    with f.part('bloom', (0, 0, 91)):
        L.group(L.collect(lambda: lotus(1, pink, au, 1.0)), at=(0, -2, 90), rot=(16, 0, 0))
    f.point('tip', (50, -14, 3))
    return f


# ---------------------------------------------------------------- the honey queen (sprite)
def hexagon(r, k=1.0):
    return [(r * math.sin(math.tau * i / 6), k * r * math.cos(math.tau * i / 6)) for i in range(6)]


def inside(x, z, pts):
    hit = False
    for (x0, z0), (x1, z1) in zip(pts, pts[1:] + pts[:1]):
        if (z0 > z) != (z1 > z) and x < (x1 - x0) * (z - z0) / (z1 - z0) + x0:
            hit = not hit
    return hit


def bee(way):
    au = enamel('#FFB81E', '#A85A00', '#FFE88A', 0.3)
    ink = rig.material('beeink', '#3A1A0A', rough=0.3, coat=0.8)
    white = rig.material('beewing', '#FFF6DC', rough=0.1, coat=1.0, emit='#FFEFC0', emit_strength=0.5)
    w = way
    ball(1, au, at=(0, 0, 0), scale=(7.2, 5.6, 5.8))
    for x in (-3.4, 0.6):
        torus(1, 0.2, ink, at=(-w * (-x), 0, 0), rot=(0, 90, 0), scale=(5.3, 5.2, 5.4))
    crystal(4.4, 1.3, ink, at=(-w * 6.6, 0, 0), rot=(0, -w * 90, 0), sides=6, tip=0.9)
    ball(4.3, au, at=(w * 7.0, -1, 1.2), detail=4)
    ball(1.4, ink, at=(w * 8.4, -4.6, 1.9), scale=(1, 0.7, 1.35), detail=3)
    ball(0.5, white, at=(w * 8.0, -5.7, 2.8), detail=2)
    for q in (0, 1):
        tube([(w * (7.6 + q * 1.4), -1, 4.8), (w * (8.8 + q * 2), -1.4, 8)], 0.45, ink)
        ball(0.9, ink, at=(w * (8.8 + q * 2), -1.4, 8.4), detail=2)
        ball(1, white, at=(-w * (1.2 + q * 3.4), -1.4 - q, 8.6 - q * 1.2), scale=(3.4, 0.9, 5.6), rot=(0, -w * (18 + q * 26), 0))


def honeysprite():
    f = start(12)
    fc = Face()
    au, pol = gold(0.16, 0.7), polish()
    glass = [cut_gem(c, d, e, g, ior=1.5, rough=0.02) for c, d, e, g in
             (('#C85A00', '#6A2200', '#FF9C28', 0.42), ('#F28A0A', '#A04400', '#FFC860', 0.46), ('#FFAE24', '#D86C00', '#FFE8A0', 0.5), ('#FFD064', '#F09410', '#FFFFFF', 0.54), ('#FFE8A8', '#FFB838', '#FFFFFF', 0.58))]
    honey = cut_gem('#FFA412', '#B04A00', '#FFE48A', 0.55, ior=1.45)
    wax = enamel('#FFD26A', '#C87812', '#FFF4C4', 0.25)
    cream = K.fresnel('#FFC868', '#FFFFFF', emit=0.3, rough=0.25, metal_=0.0, blend=0.42, mid='#FFF0C8')
    skin = K.noisy(rig.material('skin', '#FFE6CC', rough=0.22, coat=0.8, emit='#FFE0C4', emit_strength=0.24), [(0.3, '#FFD8B8'), (0.55, '#FFE9D2'), (0.75, '#FFF6E8')], scale=1.0, detail=2)
    skin.node_tree.nodes['Principled BSDF'].inputs['Subsurface Weight'].default_value = 0.0
    hair = K.noisy(rig.material('hair', '#8A3C10', rough=0.24, coat=0.7), [(0.32, '#3A1204'), (0.47, '#6E2A08'), (0.58, '#A04A12'), (0.70, '#E08A34')], scale=1.5, stretch=(5.5, 5.5, 0.7), detail=3, distort=0.5, emit=0.10, bump=0.4)
    iris = rig.gem('iris', '#F08A0A', glow=0.6)
    deep = rig.material('deep', '#3A1204', rough=0.06, coat=1.0)
    ruby = tones('#FF5A1E', '#A01400', '#FFC890', 0.55)
    up = [(0, 0), (3, 14), (9, 31), (19, 46), (32, 56), (43, 57), (50, 49), (50, 37), (43, 24), (28, 11)]
    lo = [(0, 0), (16, 2), (32, -3), (42, -13), (42, -25), (33, -33), (20, -30), (8, -16)]
    for s, a, b in ((-1, 'wingA', 'wingC'), (1, 'wingB', 'wingD')):
        for n, pts, z, y, r in ((b, lo, 38, 7, 5.6), (a, up, 46, 11, 6.2)):
            with f.part(n, (s * 5, 9, z)):
                line = soft(pts, 2)
                far = 74 if n == a else 54
                extrude([(s * x, q) for x, q in line], 0.9, glass[1], at=(s * 4, y + 2.4, z), bevel=0.2)
                dx, dz = r * math.sqrt(3), r * 1.5
                for row_ in range(-8, 13):
                    for col in range(-1, 9):
                        x, q = col * dx + (row_ % 2) * dx / 2, row_ * dz
                        if not inside(x, q, line):
                            continue
                        tone = max(0, min(4, int(math.hypot(x, q) / far * 5 + ((row_ * 7 + col * 3) % 5 - 2) * 0.3)))
                        # each cell is a cut stone in its own cup of gold
                        g = L.jewel(r * 0.86, r * 0.86, glass[tone], at=(s * (4 + x), y - 0.4, z + q), sides=6)
                        faceted(g, [glass[tone], glass[max(0, tone - 1)], glass[min(4, tone + 1)]], (0,))
                        tube([(s * (4 + x + hx), y - 0.6, z + q + hz) for hx, hz in hexagon(r)], 0.55, pol, closed=True, smooth=False)
                tube([(s * (4 + x), y, z + q) for x, q in line], 1.25, au, closed=True)
                for i in ((3, 4, 5, 6) if n == a else (3, 4, 5)):
                    x, q = pts[i]
                    # honey gathers at the edge
                    ball(1, honey, at=(s * (4 + x * 0.98), y - 1.4, z + q * 0.98 - 1), scale=(2.0, 1.8, 2.8))
    with f.part('outfit', (0, 6, 44)):
        # a collar of open cells, like a comb held up behind her
        for i in range(7):
            a = math.radians(-66 + i * 22)
            r = 30 - 1.2 * abs(i - 3)
            c = (r * math.sin(a), 9, 52 + r * math.cos(a))
            L.group(L.collect(lambda: (extrude(hexagon(8.4), 3, au, bevel=0.8), extrude(hexagon(6.4), 4.4, glass[2 + i % 2], bevel=1.4))), at=c, rot=(0, math.degrees(a), 0))
            ball(1.8, pol, at=(41 * math.sin(a), 8, 52 + 41 * math.cos(a)), detail=3)
    with f.part('armL', (-7, -2, 38)):
        limb(skin, [(-6, -3, 38), (-14, -8, 34), (-17, -14, 29)], 2.4)
        ball(1, cream, at=(-8, -4, 38.4), scale=(5.4, 5, 4.6))
        torus(3.0, 1.0, au, at=(-16.4, -12.4, 30.4), rot=(40, -30, 0))
        mitt(skin, (-18, -16, 26.5), 4.6)
    with f.part('body', (0, 0, 40)):
        # the gown: a bell of comb, honey running down over its hem
        prof = [(5.0, 36), (8.6, 32), (13.2, 26), (17.8, 19), (21.6, 11.4), (22.4, 8.6), (19, 8)]
        smooth_lathe(prof, wax)

        def skirt(z):
            for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
                if z1 <= z <= z0:
                    return r0 + (r1 - r0) * (z0 - z) / (z0 - z1)
            return 22
        for k_, (z, n, h) in enumerate(((31.4, 10, 2.7), (26.6, 13, 3.15), (21.2, 15, 3.6), (15.2, 17, 4.1))):
            for i in range(n):
                a = math.tau * (i + 0.5 * (k_ % 2)) / n
                if math.cos(a) < -0.25:
                    continue
                rr = skirt(z) + 0.3
                c = (rr * math.sin(a), -rr * math.cos(a), z)
                L.group(L.collect(lambda: (extrude(hexagon(h), 1.8, au, bevel=0.4), extrude(hexagon(h * 0.72), 2.8, (glass[1], glass[2], glass[3], honey)[(i * 3 + k_) % 4], bevel=0.7))),
                        at=c, rot=(-34, 0, math.degrees(a)))
        torus(21.6, 2.2, honey, at=(0, 0, 10))
        for i in range(17):
            a = math.tau * i / 17
            if math.cos(a) < -0.3:
                continue
            long = (3.0, 7.6, 4.6, 9.4, 5.6)[i % 5]
            x, y = 22.4 * math.sin(a), -22.4 * math.cos(a)
            tube([(x, y, 10.6), (x, y, 10 - long * 0.6), (x, y, 9 - long)], 1.5, honey, radii=[1.5, 0.8, 1.1])
            ball(2.0, honey, at=(x, y, 8.4 - long), detail=3)
        smooth_lathe([(5.4, 33), (6.0, 35.6), (7.8, 39), (7.2, 42), (4.2, 45)], cream)
        torus(6.4, 1.4, au, at=(0, 0, 35.6))
        stone(2.8, 3.2, ruby, pol, (0.4, -8.0, 35.8), claws=4)
        torus(4.6, 0.9, pol, at=(0, -0.4, 43.6))
    with f.part('head', (0, 0, 42)):
        ball(1, skin, at=(0, -1, 58), scale=(20.6, 18.5, 17.6))
        ball(1, hair, at=(0, 3.6, 60.4), scale=(22.4, 19.4, 19.4), rot=(-6, 0, 0))
        # hair wound up like a hive
        for i, (z, r) in enumerate(((78.4, 12.0), (84.0, 10.2), (89.0, 7.6), (93.0, 4.4))):
            torus(r, 3.7, hair, at=(0, 3, z), rot=(-4 + i * 2, 5 if i % 2 else -5, 0))
        ball(4.4, hair, at=(0, 3, 95.4))
        for s in (-1, 1):
            K.loft([(1.5, -15.5, 76.5), (s * 8 + 1, -18.6, 73.0), (s * 16.4, -14.6, 65.5), (s * 21.2, -8.4, 55)], [2.0, 5.2, 4.8, 1.2], [1.6, 2.6, 2.6, 1.0], hair, n=26, sides=14)
            K.loft([(1.5, -12, 78), (s * 9, -14.6, 76.6), (s * 18.6, -9.6, 68), (s * 22.6, -3, 56)], [2.0, 5.4, 5.4, 1.4], [1.6, 2.4, 2.4, 1.0], hair, n=26, sides=14)
            ball(1, honey, at=(s * 19.6, -13.4, 47.8), scale=(2.1, 2.0, 3.4))
            ball(1.4, pol, at=(s * 19.6, -13.4, 51.4), detail=3)
            tube([(s * 5, -8, 83), (s * 9.4, -13, 95), (s * 16, -15, 102), (s * 21, -15, 102.6)], 1.0, deep, radii=[1.2, 1, 0.8, 0.8])
            ball(3.2, L.ember_glow('#FFF2B0', '#FFA81E', 1.2), at=(s * 21.6, -15, 102.4), detail=4)

        def tiara():
            torus(20.2, 1.35, au, at=(0, -1.4, 0), rot=(8, 0, 0), scale=(1.02, 1.0, 1))
            for i in range(-3, 4):
                a = math.radians(i * 20)
                h = 5.6 - abs(i) * 0.6
                x, y = 20.6 * math.sin(a), -20.4 * math.cos(a) - 1.4
                L.group(L.collect(lambda: (extrude(hexagon(h), 2, au, bevel=0.5), extrude(hexagon(h * 0.7), 3.2, ruby[0] if i == 0 else glass[3], bevel=0.8), ball(1.3, pol, at=(0, 0, h + 1.2), detail=3))),
                        at=(x, y, 5.4 - abs(i) * 0.5), rot=(0, 0, math.degrees(a)))
        fc.above(lambda: L.group(L.collect(tiara), at=(0.6, 0, 71.4), rot=(4, 0, 0)))
        for x, s in ((-8.6, -1), (9.6, 1)):
            fc.open(lambda: (ball(1, deep, at=(x, -17.6, 56.6), scale=(6.6, 3.4, 8.6)),
                             ball(1, iris, at=(x, -19.4, 54), scale=(5.1, 2.4, 5.4)),
                             ball(2.2, fc.spark, at=(x - 2.0, -22, 60.0), detail=3),
                             ball(1.1, fc.spark, at=(x + 2.4, -22, 52.6), detail=3),
                             [tube([(x + s * (4.6 + q * 0.5), -18.6, 61.4 - q * 2.3), (x + s * (7.4 + q), -18.0, 63.4 - q * 1.6), (x + s * (9.6 + q * 0.7), -16.8, 65.8 - q * 2.0)], 0.95, deep, radii=[1.3, 0.9, 0.35]) for q in (0, 1)]))
        blush = rig.material('bl', '#FF9A6C', rough=0.5, emit='#FF8450', emit_strength=0.3)
        for x in (-14.6, 15.8):
            ball(1, blush, at=(x, -14.8, 49.0), scale=(3.0, 1.3, 1.8))
        lips = rig.material('lips', '#D8481E', rough=0.2, coat=0.8, emit='#D8481E', emit_strength=0.15)
        tube([(-2.4, -19.2, 48.2), (0.6, -19.8, 46.7), (3.6, -19.2, 48.2)], 1.05, lips, radii=[0.5, 1.15, 0.5])
    with f.part('lids', (0, -20, 65.6)):
        for x, s in ((-8.6, -1), (9.6, 1)):
            fc.lid(x, -16.8, 56.6, 6.6, 8.6, skin, deep, 1.5)
            ball(1, skin, at=(x + s * 7.0, -16.4, 62.6), scale=(4.4, 3, 4.6))['over'] = True
            tube([(x + s * 4.6, -22.0, 54.0), (x + s * 7.2, -21.0, 53.4), (x + s * 9.0, -20.0, 54.4)], 0.9, deep, radii=[1.1, 0.8, 0.3])
    with f.part('grin', (0.6, -20, 48.6)):
        fc.grin(0.6, -20.2, 46.8, 4, 4)
    with f.part('needle', (28, -18, 36)):
        def dipper():
            # her sceptre is a honey dipper, and it is never quite empty
            lathe([(1.7, -12), (2.2, -8), (1.5, -3), (1.4, 26), (2.0, 28)], pol)
            ball(3.0, honey, at=(0, 0, -13), detail=4)
            for i in range(6):
                torus(5.4 - 0.62 * abs(i - 2.4), 1.7, au, at=(0, 0, 29.6 + i * 3.7))
            ball(1, honey, at=(0, 0, 39), scale=(5.4, 5.4, 11.6))
            for a, h in ((-60, 7), (20, 11), (110, 5)):
                q = math.radians(a)
                x, y = 6.2 * math.sin(q), -6.2 * math.cos(q)
                tube([(x, y, 34), (x, y, 30 - h * 0.5), (x, y, 28 - h)], 1.2, honey, radii=[1.4, 0.7, 1.2])
            crystal(7, 2.4, glass[4], at=(0, 0, 49), sides=6, tip=0.6)
        L.group(L.collect(dipper), at=(28, -18, 36), rot=(0, 38, 0))
    with f.part('armR', (7, -2, 38)):
        limb(skin, [(6, -3, 38), (16, -10, 34), (26, -16, 35)], 2.4)
        ball(1, cream, at=(8, -4.6, 38.4), scale=(5.4, 5, 4.6))
        torus(3.0, 1.0, au, at=(23, -14.4, 34.6), rot=(0, 70, 0))
    with f.part('hand', (28, -18, 36)):
        mitt(skin, (28, -19, 35.5), 4.7, -1)
    for n, x, way in (('beeA', -46, 1), ('beeB', 46, -1)):
        with f.part(n, (x, -26, 84), flat=True):
            L.group(L.collect(lambda: bee(way)), at=(x, -26, 84))
    f.point('tip', (28 + 54 * math.sin(math.radians(38)), -18, 36 + 54 * math.cos(math.radians(38))))
    return f


# ---------------------------------------------------------------- light and scenes
def fx_jadegolem():
    def ring(d, m, k):
        for n, r, w in ((8, 60, 1.3), (8, 44, 1.0)):
            for i in range(n):
                a = math.tau * (i + (0.5 if r == 44 else 0)) / n - math.pi / 2
                for s in (-1, 1):
                    pts = []
                    for j in range(25):
                        t = j / 24
                        q = r * (0.46 + 0.54 * t)
                        b = a + s * 0.36 * math.sin(math.pi * t ** 0.8) * (1 - 0.25 * t)
                        pts.append((m + q * k * math.cos(b), m + q * k * math.sin(b)))
                    d.line(pts, fill=255 if r > 50 else 200, width=max(1, int(w * k)), joint='curve')
        for r, w in ((20, 1.0), (25, 0.5), (63.5, 0.6)):
            d.ellipse([m - r * k, m - r * k, m + r * k, m + r * k], outline=230, width=max(1, int(w * k)))
    light_ring('jadegolem_halo', (0, -70), 66, ring, '#2EE6A0', 1.3)


def fx_honeysprite():
    def comb(d, m, k):
        r = 9.2
        for row_ in range(-4, 5):
            for col in range(-4, 5):
                x, z = (col + (row_ % 2) / 2) * r * math.sqrt(3), row_ * r * 1.5
                q = math.hypot(x, z)
                if not 14 < q < 47:
                    continue
                pts = [(m + (x + a) * k, m + (z + b) * k) for a, b in hexagon(r * 0.86)]
                d.line(pts + pts[:2], fill=int(255 - 3 * abs(q - 30)), width=int((1.3 if q < 36 else 0.8) * k), joint='curve')
        for i in range(6):
            a = math.tau * i / 6
            d.ellipse([m + 52 * k * math.cos(a) - 1.4 * k, m + 52 * k * math.sin(a) - 1.4 * k, m + 52 * k * math.cos(a) + 1.4 * k, m + 52 * k * math.sin(a) + 1.4 * k], fill=255)
    light_ring('honeysprite_halo', (0, -52), 56, comb, '#FFAE1E', 1.35)


def scene_jadegolem(which):
    L.group(L.collect(lambda: lotus(1, lotus_mats(), gold(), 1.0)), at=(0, 0, 0), rot=(18, 0, 0))


def scene_honeysprite(which):
    # a great cell of the comb, closed with wax; `which` tells the cup from its lid
    au = gold(0.2, 0.8)
    if which == 'xlid':
        wax = K.noisy(rig.material('waxlid', '#FFD070', rough=0.4, coat=0.5), [(0.3, '#E89A28'), (0.5, '#FFC858'), (0.72, '#FFEBAE')], scale=2.2, detail=4, emit=0.2, bump=0.3)
        extrude(soft(hexagon(27), 1), 5, wax, at=(0, -3, 0), bevel=2.4)
        extrude(soft(hexagon(19), 1), 5, wax, at=(0, -5.4, 0), bevel=2.0)
        extrude(hexagon(8), 5, au, at=(0, -8, 0), bevel=1.4)
        stone(4, 4, tones('#FF9A12', '#B04A00', '#FFF0B0', 0.8), polish(), (0, -11.6, 0), claws=0)
        return
    q = hexagon(34)
    extrude(hexagon(34), 8, enamel('#C8700A', '#5A2400', '#FFB83E', 0.2), at=(0, 5, 0), bevel=1.6)
    extrude(hexagon(27), 3, L.ember_glow('#FFF0A8', '#FF9A12', 1.0), at=(0, 0.6, 0), bevel=0.4)
    tube([(x, -0.6, z) for x, z in q], 3.2, au, closed=True, smooth=False)
    tube([(x * 0.82, -0.4, z * 0.82) for x, z in q], 1.4, polish(), closed=True, smooth=False)
    for x, z in q:
        ball(4.2, polish(), at=(x, -1, z))


CAST = {'jadegolem': jadegolem, 'honeysprite': honeysprite}
# his portrait shows the lotus open
B.EXTRA = {*B.EXTRA, 'bud'}
B.FACE.update({'jadegolem': 'body', 'honeysprite': 'head'})
A.CAST.clear()
A.CAST.update(CAST)
A.SCENE.clear()
A.SCENE.update({'jadegolem': (scene_jadegolem, ('xlotus',), 3.4), 'honeysprite': (scene_honeysprite, ('xcell', 'xlid'), 3.2)})
FX = {'jadegolem': fx_jadegolem, 'honeysprite': fx_honeysprite}

if __name__ == '__main__':
    what, args = sys.argv[1], sys.argv[2:]
    B.BOXES = os.path.join(rig.ROOT, 'art', 'buddyskin_e.json')
    os.makedirs(B.SCRATCH, exist_ok=True)
    if what == 'effects':
        for who in args or FX:
            FX[who]()
    elif what == 'scene':
        A.scene(args[0], args[1:])
    elif what == 'look':
        A.look(args[0], float(os.environ.get('LOOK', 2.6)))
    else:
        B.PX = {'jadegolem': 3.95, 'honeysprite': 4.3}.get(args[0] if args else '', 4.4)
        R.run('buddyskin_e', '../skins/_boxesE', CAST, {}, None)
