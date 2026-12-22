"""The twelve rank badges: src/assets/rank/<1..12>.webp (208px).

The medal is always dead centre with a calm face, so the game can print the level over it.
Each rank adds to the one before it: rim metal, rivets, laurels, gems, wings, crown, halo, and past
the ninth a sun, a moon with orbiting stars, and a full crown of prismatic crystal.

    python art/ranks.py [number ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import rig  # noqa: E402
import icons_lib as L  # noqa: E402
from icons_lib import TAU  # noqa: E402

rad = math.radians

# hue and deep match RANKS in src/ui/text.ts
HUES = [
    ('#C9B8A8', '#76645A'), ('#E9A968', '#8E5224'), ('#C3D2EA', '#5C6C92'), ('#FFD559', '#B5720D'),
    ('#63E6B4', '#127A62'), ('#6CC4FF', '#2055B0'), ('#C98BFF', '#5B23A5'), ('#FF8AB4', '#A82062'),
    ('#8BF5FF', '#6A2FD0'), ('#7CF5C4', '#14667A'), ('#FFB27A', '#8A2A5C'), ('#FFF1B0', '#7A3FD6'),
]


def hexagon(r, cz=0.0):
    return L.ngon(6, r, rad(90), 0, cz)


def rim_metal(n):
    if n == 1:
        return L.mottled('stone', '#3A2C26', '#8C7668', scale=4.5, rough=0.55, relief=1.0)
    if n == 2:
        return L.gold('#D9813C', 0.26, 0.05)
    if n == 3:
        return L.silver('#D2DEF5', 0.2)
    if n == 9:
        return L.gold('#FFE08A', 0.14, 0.14)
    if n == 11:
        return L.gold('#FFC9A8', 0.14, 0.1)
    if n == 12:
        return L.gold('#FFF0C0', 0.1, 0.2)
    return L.gold('#FFC234', 0.18, 0.08)


def medal(n, r):
    hue, deep = HUES[n - 1]
    if n == 3:
        hue, deep = '#B4D0FF', '#3E5A9E'
    rim = rim_metal(n)
    L.pillow(hexagon(r), 0.34, rim, y=0.05, bulge=0.09, width=0.13, crease=40)
    if n >= 2:  # a bead at every half side and a bright inner lip
        lip = L.silver('#FFFFFF', 0.12) if n in (3, 11) else L.gold('#FFF0B0', 0.12, 0.1)
        L.tube([(x, -0.22, z) for x, z in hexagon(r * 0.845)], 0.028, lip, cyclic=True, smooth=False)
        pts = hexagon(r * 0.915)
        for i in range(6):
            (ax, az), (bx, bz) = pts[i], pts[(i + 1) % 6]
            L.ball(((ax + bx) / 2, -0.21, (az + bz) / 2), 0.04, lip)
    L.extrude(hexagon(r * 0.83), 0.1, L.mat(L.mix(deep, '#14081F', 0.5), rough=0.35, metal=0.3), y=-0.14, bev=0.03)
    if n == 1:
        face = L.mottled('face', '#2A1E1C', '#56443E', scale=3.0, rough=0.4, relief=0.4)
        L.cut(hexagon(r * 0.77), 0.14, face, y=-0.2, table=0.74, seed=1, back=0.0, bev=0.03)
    else:
        face = L.jewel('face%d' % n, L.mix(deep, '#10042A', 0.6), L.mix(deep, '#10042A', 0.12), L.mix(deep, hue, 0.55),
                       glow=0.08, metal=0.5, cells=2.0, amount=0.2, rough=0.14, white=hue)

        def tone(k, c):
            if c.y < -0.3 and abs(c.x) < r * 0.45 and abs(c.z) < r * 0.45:
                return 0.4
            return k - 0.08

        L.cut(hexagon(r * 0.77), 0.14, face, y=-0.2, table=0.7, seed=n * 3, back=0.0, offset=0.5, tone=tone,
              spread=0.9)


def rivets(r, mat_):
    for x, z in hexagon(r * 0.915):
        L.ball((x, -0.16, z), 0.062, mat_)


def jewel_at(x, z, s, color, y=-0.32, frame=None):
    frame = frame or L.gold('#FFDD70', 0.14, 0.1)
    L.extrude(L.ngon(6, s * 1.32, rad(90), x, z), 0.14, frame, y=y + 0.08, bev=0.045)
    L.cut(L.ngon(6, s, rad(90), x, z), s * 0.75, L.gemmat(color, glow=0.45), y=y - 0.02, table=0.48, seed=5)


def leaf(x, z, angle, length, width, mat_, y=0.14):
    pts = []
    for i in range(9):
        t = i / 8
        pts.append((t * length, math.sin(t * math.pi) ** 0.8 * width / 2))
    pts += [(px, -pz) for px, pz in reversed(pts[1:-1])]
    c, s = math.cos(angle), math.sin(angle)
    L.pillow([(x + px * c - pz * s, z + px * s + pz * c) for px, pz in pts], 0.08, mat_, y=y, bulge=width * 0.45,
             width=width * 0.45, step=0.042)


def laurel(r, mat_, count=5):
    for s in (-1, 1):
        stem = []
        for i in range(8):
            a = rad(-86 + i * 18)
            stem.append((s * math.cos(a) * r * 0.985, 0.16, math.sin(a) * r * 0.985 - 0.04))
        L.tube(stem, 0.04, mat_, taper=[1.2, 1.2, 1.1, 1.0, 0.9, 0.8, 0.6, 0.3])
        for i in range(count):
            a = rad(-72 + i * (112 / (count - 1)))
            x, z = s * math.cos(a) * r, math.sin(a) * r - 0.04
            for k, off in enumerate((38, 96)):  # a leaf either side of the stem
                ang = a + rad(off)
                leaf(x, z, ang if s > 0 else math.pi - ang, 0.44 - i * 0.025 - k * 0.1, 0.2, mat_,
                     y=0.12 + i * 0.01)


def wings(r, layers):
    """layers = [(material, count, length, lowest angle, highest angle, y)], back to front."""
    for mat_, count, length, lo, hi, y in layers:
        for s in (-1, 1):
            for i in range(count):
                t = i / max(1, count - 1)
                a = rad(lo + (hi - lo) * t)
                ln = length * (0.55 + 0.45 * t)
                x, z = s * r * 0.66, -0.12 + t * 0.36
                leaf(x, z, a if s > 0 else math.pi - a, ln, ln * 0.3, mat_, y=y - i * 0.012)


def crown(z, w, h, gems=1):
    g = L.gold('#FFC12C', 0.16, 0.1)
    pts = [(-w, z), (w, z), (w * 1.24, z + h), (w * 0.52, z + h * 0.45), (0, z + h * 1.28), (-w * 0.52, z + h * 0.45),
           (-w * 1.24, z + h)]
    L.extrude(pts, 0.26, g, y=-0.12, bev=0.04)
    L.box((0, -0.14, z), (w * 2.14, 0.34, h * 0.34), L.gold('#FFAE1A', 0.2), bev=0.05)
    for x, zz in [(-w * 1.24, z + h), (0, z + h * 1.28), (w * 1.24, z + h)]:
        L.ball((x, -0.12, zz + 0.05), 0.085, L.gold('#FFE68A', 0.12))
    for i, x in enumerate([0.0, -w * 0.58, w * 0.58][:gems]):
        L.cut(L.ngon(6, h * 0.2, 0, x, z + h * 0.3 if i == 0 else z), h * 0.16,
              L.gemmat('#F01F4E' if i == 0 else '#19C8E8', glow=0.5), y=-0.3, table=0.45, seed=4 + i)


def rays(count, inner, outer, mat_, width=0.14, y=0.4, phase=0.0):
    for i in range(count):
        a = i / count * TAU + phase
        length = outer if i % 2 == 0 else outer * 0.84
        d = (math.cos(a), math.sin(a))
        p = (-d[1] * width, d[0] * width)
        L.extrude([(d[0] * inner + p[0], d[1] * inner + p[1]), (d[0] * length, d[1] * length),
                   (d[0] * inner - p[0], d[1] * inner - p[1])], 0.08, mat_, y=y, bev=0.02)


def shard_at(x, z, s, color, y=-0.2):
    L.cut([(x, z + s), (x + s * 0.55, z), (x, z - s), (x - s * 0.55, z)], s * 0.45, L.gemmat(color, glow=0.55), y=y,
          table=0.4, seed=7)


def badge(n):
    gold = L.gold('#FFC93C', 0.2, 0.08)
    if n == 1:
        medal(1, 1.04)
        L.tube([(x, -0.22, z) for x, z in hexagon(1.04 * 0.845)], 0.035, L.gold('#B0926E', 0.34, 0.0), cyclic=True,
               smooth=False)
        for x, z, s in [(-0.5, -0.92, 0.2), (0.0, -1.08, 0.26), (0.52, -0.9, 0.17)]:
            L.rock((x, -0.2, z), s, L.mottled('p%d' % int(s * 100), '#8A7668', '#C9B8A8', scale=6, rough=0.55),
                   seed=int(s * 50), rough=0.12, sub=3, smooth=True)
        for x, z, a, c in [(-0.86, -0.82, -34, '#4AA8F0'), (0.84, -0.82, 34, '#F0A040'), (-0.26, -1.0, -8, '#A070E0')]:
            L.point_crystal((x, -0.14, z - 0.12), 0.5, 0.13, L.gemmat(c, glow=0.25), lean=rad(a), seed=int(abs(x * 90)))
    elif n == 2:
        medal(2, 1.04)
        rivets(1.04, L.gold('#FFB978', 0.18, 0.08))
        for s in (-1, 1):
            for i, (a, ln) in enumerate([(-8, 0.42), (-34, 0.36)]):
                ang = rad(a)
                leaf(s * 0.78, -0.3 - i * 0.2, ang if s > 0 else math.pi - ang, ln, 0.2, L.gold('#D9702A', 0.28))
        jewel_at(0, 1.04, 0.14, '#FF8A34', frame=L.gold('#FFB978', 0.18, 0.08))
        L.box((0, -0.24, -0.95), (0.74, 0.22, 0.24), L.gold('#C76E2E', 0.3), bev=0.08)
        for x in (-0.22, 0.0, 0.22):
            L.ball((x, -0.38, -0.95), 0.06, L.gold('#FFCB94', 0.18))
    elif n == 3:
        medal(3, 1.03)
        rivets(1.03, L.silver('#FFFFFF', 0.12))
        for s in (-1, 1):
            for i, (a, ln) in enumerate([(12, 0.46), (-12, 0.54), (-36, 0.44)]):
                ang = rad(a)
                leaf(s * 0.8, -0.2 - i * 0.18, ang if s > 0 else math.pi - ang, ln, 0.19, L.silver('#B9C8E8', 0.24))
        jewel_at(0, -1.02, 0.2, '#2E8BFF', frame=L.silver('#EAF1FF', 0.14))
        shard_at(0, 1.14, 0.25, '#9CC8FF', y=0.0)
    elif n == 4:
        medal(4, 1.0)
        rays(12, 0.8, 1.34, L.gold('#FFB02E', 0.24, 0.12), 0.1, y=0.5, phase=rad(15))
        shard_at(0, 1.14, 0.27, '#FFC83A', y=0.0)
        laurel(1.13, gold)
        rivets(1.0, L.gold('#FFF0B0', 0.12, 0.1))
        jewel_at(0, -1.02, 0.21, '#F0283C')
    elif n == 5:
        medal(5, 0.99)
        rays(12, 0.8, 1.42, L.gemmat('#10C884', glow=0.3), 0.13, y=0.5, phase=rad(15))
        laurel(1.16, gold, 6)
        jewel_at(0, -1.02, 0.21, '#12D98E')
        jewel_at(0, 1.02, 0.21, '#12D98E')
        for x in (-0.36, 0.36):
            shard_at(x, 1.1, 0.2, '#7CFFC8', y=-0.05)
    elif n == 6:
        medal(6, 0.98)
        rays(10, 0.8, 1.5, L.gemmat('#8FD0FF', glow=0.45), 0.11, y=0.52, phase=rad(18))
        wings(0.98, [(L.silver('#E4EEFF', 0.2), 4, 1.1, -16, 42, 0.18),
                     (L.gemmat('#2E8BFF', glow=0.3), 3, 0.74, -20, 24, 0.04)])
        for x, z, s in [(0, 1.24, 0.34), (-0.36, 1.08, 0.23), (0.36, 1.08, 0.23)]:
            shard_at(x, z, s, '#6CD8FF', y=0.0)
        jewel_at(0, -1.0, 0.22, '#1E9BFF')
        jewel_at(0, 0.96, 0.14, '#BDEBFF')
    elif n == 7:
        medal(7, 0.97)
        wings(0.97, [(gold, 6, 1.18, -20, 58, 0.22), (L.gemmat('#9B3DF5', glow=0.35), 4, 0.84, -24, 34, 0.06)])
        crown(0.93, 0.4, 0.4, gems=1)
        jewel_at(0, -1.0, 0.23, '#B44CFF')
        for s in (-1, 1):
            jewel_at(s * 0.86, -0.02, 0.11, '#E05BFF')
    elif n == 8:
        medal(8, 0.96)
        rays(12, 0.8, 1.66, L.gold('#FF9E2E', 0.2, 0.25), 0.15, y=0.45, phase=rad(15))
        wings(0.96, [(gold, 7, 1.24, -28, 60, 0.24), (L.gemmat('#FF2E74', glow=0.35), 5, 0.96, -32, 42, 0.08),
                     (L.gold('#FFEFB0', 0.14, 0.15), 3, 0.56, -30, 16, -0.04)])
        crown(0.9, 0.45, 0.46, gems=3)
        jewel_at(0, -1.0, 0.25, '#FF2E74')
        for s in (-1, 1):
            shard_at(s * 0.5, -1.12, 0.22, '#FF8AC0')
    elif n == 9:
        medal(9, 0.96)
        rays(16, 0.8, 1.82, L.mat('#C9FBFF', emit='#5FE8FF', emit_strength=1.1), 0.12, y=0.5)
        rays(16, 0.8, 1.42, L.mat('#F5C9FF', emit='#C45BFF', emit_strength=0.9), 0.12, y=0.42, phase=TAU / 32)
        wings(0.96, [(L.gemmat('#18D8FF', glow=0.5), 7, 1.34, -30, 64, 0.26),
                     (L.gemmat('#8B3DF5', glow=0.45), 6, 1.04, -34, 50, 0.1),
                     (L.gemmat('#FF3DB0', glow=0.45), 4, 0.72, -36, 30, -0.02),
                     (L.gold('#FFEFB0', 0.14, 0.2), 3, 0.46, -30, 14, -0.1)])
        L.ring((0, -0.06, 0), 1.08, 0.05, L.gold('#FFEFB0', 0.12, 0.2))
        crown(0.9, 0.48, 0.5, gems=3)
        jewel_at(0, -1.02, 0.27, '#27F0FF')
        for x, z, s, c in [(-1.28, 1.1, 0.2, '#FF6BD0'), (1.28, 1.1, 0.2, '#6CF0FF'), (-1.0, -1.18, 0.16, '#8BF5FF'),
                           (1.0, -1.18, 0.16, '#FF9AE0')]:
            shard_at(x, z, s, c)
    elif n == 10:  # aurora: a polar sky fanned out in green and teal light
        medal(10, 0.96)
        rays(20, 0.8, 1.92, L.candy('#14C8B0', 0.9, 0.3, 0.0), 0.13, y=0.55)
        rays(20, 0.8, 1.52, L.candy('#8CFFC0', 1.0, 0.3, 0.0), 0.1, y=0.48, phase=TAU / 40)
        wings(0.96, [(L.candy('#0E7AA0', 0.35, 0.15), 7, 1.42, -30, 70, 0.26),
                     (L.candy('#10D8A0', 0.5, 0.15), 6, 1.12, -34, 56, 0.1),
                     (L.candy('#8CFFD0', 0.55, 0.15), 5, 0.82, -36, 40, -0.02),
                     (L.gold('#FFF2C0', 0.12, 0.2), 3, 0.48, -30, 16, -0.1)])
        L.ring((0, -0.06, 0), 1.08, 0.06, L.gold('#FFD45A', 0.14, 0.15))
        crown(0.9, 0.5, 0.54, gems=3)
        jewel_at(0, -1.03, 0.29, '#14E8B0')
        for s in (-1, 1):
            jewel_at(s * 0.9, 0.0, 0.12, '#2ED8FF')
            shard_at(s * 0.52, -1.16, 0.23, '#8CFFC0')
    elif n == 11:  # astral: a moon cradle, an orbit of stars and rose crystal
        medal(11, 0.94)
        rays(8, 0.8, 1.98, L.candy('#FFE0C0', 1.0, 0.3, 0.0), 0.1, y=0.55)
        rays(8, 0.8, 1.5, L.candy('#FF9AB8', 0.9, 0.3, 0.0), 0.09, y=0.5, phase=TAU / 16)
        wings(0.94, [(L.candy('#8A1E78', 0.3, 0.15), 7, 1.46, -18, 72, 0.3),
                     (L.candy('#F0447A', 0.45, 0.15), 6, 1.12, -20, 54, 0.14),
                     (L.candy('#FFA862', 0.55, 0.15), 4, 0.76, -22, 30, 0.0)])
        moon = [(math.cos(rad(a)) * 1.34, math.sin(rad(a)) * 1.34 - 0.02) for a in range(200, 341, 7)]
        moon += [(math.cos(rad(a)) * 1.2, math.sin(rad(a)) * 0.98 - 0.02) for a in range(336, 203, -7)]
        L.pillow(moon, 0.14, L.silver('#E8EEFF', 0.14), y=-0.2, bulge=0.12, width=0.14)
        L.ring((0, -0.02, 0), 1.16, 0.035, L.gold('#FFE68A', 0.12, 0.3))
        crown(0.88, 0.4, 0.42, gems=1)
        puffy(0, 1.78, 0.36, L.candy('#FFF6C0', 0.9))
        jewel_at(0, -1.2, 0.27, '#FF5A8A', frame=L.silver('#FFFFFF', 0.12))
        for x, z, s in [(-1.3, 1.14, 0.2), (1.3, 1.14, 0.2), (-1.66, -0.5, 0.13), (1.66, -0.5, 0.13),
                        (-0.66, 1.52, 0.11), (0.66, 1.52, 0.11)]:
            puffy(x, z, s, L.candy('#FFF0A0', 1.0), points=4)
    else:  # the apex: the geomancer's full crown of crystal
        medal(12, 0.94)
        spectrum = ['#8A3CF0', '#FFC81E', '#C84CF0', '#18D8E8', '#6A4CFF', '#FFB01E', '#E84CE0', '#4CE0A0']
        for i in range(24):
            a = i / 24 * TAU + rad(90)
            out = 1.98 if i % 3 == 0 else 1.66 if i % 3 == 1 else 1.5
            m = L.gemmat(spectrum[i % 8], glow=0.3)
            L.point_crystal((math.cos(a) * 0.8, 0.45, math.sin(a) * 0.8), out - 0.8, 0.14, m,
                            lean=math.pi / 2 - a, seed=i, spin=0.3)
        wings(0.94, [(L.candy('#E8D8FF', 0.12, 0.1, 0.6), 7, 1.44, -28, 66, 0.22),
                     (L.gold('#FFB81E', 0.18, 0.06), 6, 1.1, -32, 52, 0.08),
                     (L.gemmat('#FF5AC8', glow=0.45), 4, 0.74, -34, 32, -0.04)])
        L.ring((0, -0.06, 0), 1.07, 0.07, L.gold('#FFFFFF', 0.1, 0.3))
        for i in range(16):
            a = i / 16 * TAU
            L.ball((math.cos(a) * 1.07, -0.14, math.sin(a) * 1.07), 0.055, L.candy(spectrum[i % 8], 0.9))
        crown(0.9, 0.55, 0.6, gems=3)
        jewel_at(0, 1.86, 0.19, '#20E8FF')
        jewel_at(0, -1.04, 0.31, '#FF2E9A')
        for s in (-1, 1):
            jewel_at(s * 0.52, -1.1, 0.15, '#20E8FF')
            puffy(s * 1.5, 1.44, 0.2, L.candy('#FFFFFF', 1.2), points=4)


def puffy(x, z, r, mat_, points=5):
    L.pillow(L.star_pts(points, r, r * (0.45 if points == 5 else 0.3), cx=x, cz=z), 0.08, mat_, y=-0.3,
             bulge=r * 0.35, width=r * 0.4, step=max(0.028, r * 0.14))


SPARKS = {
    1: [(0.36, 0.3, 0.05)], 2: [(0.33, 0.27, 0.07)], 3: [(0.31, 0.27, 0.09)], 4: [(0.3, 0.27, 0.09), (0.72, 0.74, 0.05)],
    5: [(0.3, 0.27, 0.09), (0.7, 0.18, 0.07)], 6: [(0.28, 0.25, 0.09), (0.76, 0.34, 0.07), (0.6, 0.14, 0.05)],
    7: [(0.27, 0.27, 0.09), (0.78, 0.3, 0.08), (0.6, 0.1, 0.06)],
    8: [(0.25, 0.25, 0.1), (0.8, 0.28, 0.08), (0.62, 0.1, 0.07), (0.2, 0.7, 0.06)],
    9: [(0.24, 0.24, 0.11), (0.82, 0.26, 0.09), (0.63, 0.08, 0.08), (0.16, 0.72, 0.07), (0.82, 0.74, 0.07)],
    10: [(0.28, 0.3, 0.11), (0.78, 0.24, 0.09), (0.62, 0.1, 0.07), (0.18, 0.68, 0.06)],
    11: [(0.3, 0.3, 0.11), (0.76, 0.22, 0.08), (0.14, 0.44, 0.06), (0.84, 0.66, 0.07)],
    12: [(0.28, 0.28, 0.13), (0.76, 0.24, 0.1), (0.62, 0.08, 0.08), (0.14, 0.62, 0.08), (0.84, 0.7, 0.08)],
}
VIEWS = [2.95, 2.9, 3.0, 3.1, 3.2, 3.4, 3.5, 3.6, 3.9, 4.05, 4.15, 4.25]
HALO = {4: ((255, 190, 60), 0.55), 5: ((60, 230, 160), 0.65), 6: ((90, 180, 255), 0.8), 7: ((190, 110, 255), 1.1),
        8: ((255, 120, 150), 1.3), 9: ((110, 220, 255), 1.5), 10: ((40, 236, 200), 1.6), 11: ((255, 120, 170), 1.6),
        12: ((236, 110, 255), 1.6)}


def main(wanted):
    for n in range(1, 13):
        if wanted and str(n) not in wanted:
            continue
        scene = rig.reset(view=VIEWS[n - 1], tilt=8)
        L.studio()
        scene.view_settings.exposure = -0.5
        scene.cycles.samples = 32
        badge(n)
        img = L.shoot(560)
        img = L.finish(img, 208, line=2.6, rim=0.55, bloom=0.3 if n == 12 else 0.4, crop=False, glow=HALO.get(n), sparks=SPARKS[n])
        L.save(img, 'rank/%d' % n, quality=72)
        print('rank', n, flush=True)


if __name__ == '__main__':
    main(sys.argv[1:])
