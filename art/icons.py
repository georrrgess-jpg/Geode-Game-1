"""The HUD, nav and upgrade icons: src/assets/icon/<name>.webp (160px).

    python art/icons.py [name ...]
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

import rig  # noqa: E402
import icons_lib as L  # noqa: E402
from icons_lib import FRONT, TAU  # noqa: E402

rad = math.radians
ICONS = {}
SPARKS = {}


def icon(*sparks):
    def add(fn):
        ICONS[fn.__name__] = fn
        SPARKS[fn.__name__] = sparks
        return fn
    return add


# ---------- shared parts ----------


def disc(r, depth, material, y=0.0, bev=0.06, seg=96):
    return L.lathe([(0, -depth / 2), (r - bev, -depth / 2), (r, -depth / 2 + bev), (r, depth / 2 - bev),
                    (r - bev, depth / 2), (0, depth / 2)], material, seg=seg, rot=FRONT, loc=(0, y, 0))


def hammer(head_mat, band_mat, wood_mat, length=2.1, head_w=1.5, head_h=0.72, jewel_mat=None, y=0.0):
    """Upright hammer centred on the origin."""
    before = L.names()
    top = length / 2
    L.lathe([(0, -top), (0.16, -top), (0.19, -top + 0.12), (0.135, -top + 0.3), (0.15, top - 0.4), (0, top - 0.3)],
            wood_mat, seg=32, loc=(0, y, 0))
    wrap = L.mat('#7A2E1C', rough=0.55)
    for i in range(5):
        L.ring((0, y, -top + 0.3 + i * 0.13), 0.155, 0.045, wrap, rot=(rad(12), 0, 0))
    L.ring((0, y, -top + 0.07), 0.18, 0.07, band_mat, rot=(0, 0, 0))
    L.ball((0, y, -top - 0.03), 0.13, band_mat)
    hz = top - 0.28
    L.box((0, y, hz), (head_w, 0.62, head_h), head_mat, bev=0.13)
    for sx in (-1, 1):
        L.box((sx * head_w * 0.5, y, hz), (0.2, 0.74, head_h * 1.16), head_mat, bev=0.08)
        L.box((sx * head_w * 0.27, y, hz), (0.14, 0.68, head_h * 1.07), band_mat, bev=0.04)
    L.box((0, y, hz), (0.44, 0.7, head_h * 1.1), band_mat, bev=0.07)
    if jewel_mat:
        L.cut(L.ngon(8, 0.19, rad(22), 0, hz), 0.14, jewel_mat, y=y - 0.38, table=0.5, seed=4)
    return L.objects_since(before)


def wood():
    return L.grain(L.mottled('wood', '#7A3D14', '#C9813F', scale=3.0, rough=0.42, relief=0.25), 30, 0.2)


def steel_head():
    return L.grain(L.silver('#C7D3E8', 0.24), 18, 0.12, 0.02)


def cracked_rock(z=0.0, r=0.75, seed=5):
    return L.rock((0, 0, z), r, L.mottled('rk', '#5A4A78', '#A695BE', scale=3.2, rough=0.62), seed=seed, rough=0.2,
                  sub=4, scale=(1.12, 0.9, 0.86))


def curve(start, *segments, steps=12):
    """Sample a chain of cubic beziers [(c1, c2, end), ...] into a polygon."""
    out, p0 = [], Vector(start)
    for c1, c2, end in segments:
        p1, p2, p3 = Vector(c1), Vector(c2), Vector(end)
        for i in range(steps):
            t = i / steps
            out.append(tuple(p0 * (1 - t) ** 3 + p1 * 3 * t * (1 - t) ** 2 + p2 * 3 * t * t * (1 - t) + p3 * t ** 3))
        p0 = p3
    return out


# ---------- icons ----------


@icon((0.25, 0.24, 0.13), (0.77, 0.73, 0.07))
def coin():
    rim = L.gold('#FFC02E', 0.2, 0.08)
    face = L.gold('#FFAF1E', 0.3, 0.1)
    hi = L.gold('#FFDD66', 0.14, 0.14)
    before = L.names()
    disc(1.0, 0.24, face, bev=0.05)
    L.ring((0, -0.13, 0), 0.9, 0.11, rim)
    L.ring((0, -0.14, 0), 0.7, 0.028, hi)
    for i in range(28):
        a = i / 28 * TAU
        L.ball((math.cos(a) * 0.785, -0.13, math.sin(a) * 0.785), 0.033, hi)
    for i in range(72):  # reeded edge
        a = i / 72 * TAU
        L.box((math.cos(a) * 0.995, 0.01, math.sin(a) * 0.995), (0.05, 0.25, 0.04), rim, bev=0.012, rot=(0, -a, 0))
    # embossed gem emblem
    L.cut([(0, 0.6), (0.44, 0.04), (0, -0.6), (-0.44, 0.04)], 0.2, hi, y=-0.14, table=0.34, seed=2, back=0.1,
          bev=0.02)
    for sx in (-1, 1):
        L.cut(L.ngon(4, 0.15, 0, sx * 0.52, 0.02, 0.6, 1.2), 0.1, hi, y=-0.14, table=0.1, seed=3, back=0.1)
    group = L.objects_since(before)
    L.turn(group, rad(-24), axis='Z')
    L.turn(group, rad(-6), axis='X')


@icon((0.27, 0.25, 0.14), (0.74, 0.33, 0.08))
def gem():
    m = L.jewel('teal', '#02506A', '#00BCAE', '#3CF8D4', glow=0.2, metal=0.45, cells=2.6, amount=0.3,
                white='#D6FFF4')
    n = 8

    def circle(r, z, off):
        return [(math.cos((i + off) / n * TAU - math.pi / 2) * r, math.sin((i + off) / n * TAU - math.pi / 2) * r, z)
                for i in range(n)]

    verts = circle(0.6, 0.6, 0.0) + circle(0.98, 0.34, 0.5) + circle(1.15, 0.08, 0.0) + [(0, 0, -1.05)]
    faces = [list(range(n))]
    for i in range(n):
        j = (i + 1) % n
        faces += [[i, n + i, j], [j, n + i, n + j], [i, 2 * n + i, n + i], [n + i, 2 * n + j, n + j],
                  [n + i, 2 * n + i, 2 * n + j], [2 * n + i, 3 * n, 2 * n + j]]

    def tone(k, c):
        a = math.atan2(c.x, -c.y)
        if c.z > 0.55:
            return 0.74
        if c.z < 0.0:  # alternating pavilion bars
            return 0.66 if int((a + math.pi) / (TAU / 8) + 0.5) % 2 else 0.2
        return k + 0.02 + (0.22 if int((a + math.pi) / (TAU / 16)) % 3 == 0 else -0.12)

    L.mesh(verts, faces, m, bev=0.022, bev_seg=1, seed=11, jitter=0.5, tone=tone)


@icon((0.24, 0.3, 0.1))
def xp():
    rim = L.gold('#FFC93C', 0.18, 0.08)
    L.extrude(L.ngon(6, 1.15, rad(90)), 0.34, rim, bev=0.09)
    face = L.jewel('xpf', '#2A0F86', '#6A36F0', '#A98BFF', glow=0.35, cells=2.2)
    L.cut(L.ngon(6, 0.94, rad(90)), 0.1, face, y=-0.19, table=0.82, seed=8, back=0.0)
    L.text('XP', 0.92, L.candy('#FFF2C0', 0.6), loc=(0, -0.33, -0.02), extrude_d=0.05, offset=0.022)


@icon((0.23, 0.3, 0.11))
def power():
    group = hammer(steel_head(), L.gold(), wood(), length=2.3, head_w=1.45, head_h=0.78,
                   jewel_mat=L.jewel('pw', '#8A0A10', '#FF3A1E', '#FFB04A', glow=0.6))
    L.turn(group, rad(-38))
    burst = L.candy('#FFB21E', 0.8)
    for a, ln in ((155, 0.42), (125, 0.34), (185, 0.3)):
        d = Vector((math.cos(rad(a)), 0, math.sin(rad(a))))
        base = Vector((-0.62, -0.2, 0.55))
        L.tube([base + d * 0.55, base + d * (0.55 + ln)], 0.075, burst, smooth=False, taper=[0.3, 1.0])


@icon((0.3, 0.22, 0.1), (0.73, 0.62, 0.06))
def fortune():
    leaf = L.candy('#17B455', 0.1, 0.12, 0.3)
    hi = L.candy('#8CF08A', 0.35)
    heart = []
    for i in range(40):
        t = math.pi + i / 40 * TAU
        x = 16 * math.sin(t) ** 3
        z = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        heart.append((x / 30, (z + 17) / 30))  # point at the origin, lobes outwards
    for k in range(4):
        before = L.names()
        L.extrude(heart, 0.2, leaf, bev=0.09, smooth=True)
        L.tube([(0, -0.15, 0.08), (0.03, -0.16, 0.45), (0, -0.14, 0.78)], 0.028, hi, taper=[1.0, 0.8, 0.2])
        for s in (-1, 1):
            L.tube([(0, -0.15, 0.32), (s * 0.24, -0.14, 0.62)], 0.016, hi, taper=[1.0, 0.2])
        L.turn(L.objects_since(before), rad(45 + 90 * k))
    L.tube([(0, 0.1, 0), (0.12, 0.12, -0.62), (0.46, 0.1, -1.1), (0.72, 0.05, -1.14)], 0.085,
           L.candy('#0F8C46', 0.1))
    L.ball((0, -0.16, 0), 0.13, L.gold())


@icon((0.25, 0.3, 0.09))
def buddy():
    """Pip's head, like the first buddy sprite: a golden gear-bug with a cream face."""
    shell = L.gold('#FFBE34', 0.2, 0.09)
    deep = L.gold('#E8901C', 0.26, 0.06)
    pale = L.gold('#FFE58A', 0.14, 0.14)
    face = L.candy('#FFF0D6', 0.2, 0.25, 0.0)
    ink = L.candy('#1B1030', 0.0, 0.08)
    before = L.names()
    L.extrude(gear_pts(10, 1.2, 0.99), 0.34, deep, y=0.22, bev=0.07)
    L.ball((0, 0.1, 0), 1.0, shell, scale=(1.02, 0.72, 0.96))
    L.ball((0, -0.42, -0.08), 0.76, face, scale=(1.06, 0.52, 0.92))
    L.ring((0, -0.62, -0.08), 0.77, 0.075, pale)
    for s_ in (-1, 1):
        x = s_ * 0.31
        L.ball((x, -0.78, 0.04), 0.23, L.candy('#FFFFFF', 0.25), scale=(1, 0.45, 1.12))
        L.ball((x - s_ * 0.02, -0.87, 0.02), 0.165, L.candy('#12B59A', 0.25), scale=(1, 0.45, 1.12))
        L.ball((x - s_ * 0.02, -0.93, 0.02), 0.095, ink, scale=(1, 0.4, 1.15))
        L.ball((x - 0.07, -0.99, 0.1), 0.05, L.candy('#FFFFFF', 1.2))
        L.ball((s_ * 0.5, -0.74, -0.32), 0.12, L.candy('#FF6B8E', 0.35, 0.4), scale=(1.25, 0.35, 0.7))
    L.tube([(-0.16, -0.87, -0.37), (0, -0.89, -0.47), (0.16, -0.87, -0.37)], 0.04, ink)
    L.tube([(0, 0, 0.9), (0.04, 0, 1.18)], 0.075, pale)
    L.extrude(gear_pts(8, 0.34, 0.25), 0.18, pale, y=0.0, bev=0.035).location = (0.05, 0, 1.36)
    L.ball((0.05, -0.12, 1.36), 0.14, L.candy('#4AEFFF', 0.9), scale=(1, 0.5, 1))
    L.turn(L.objects_since(before), rad(-12), axis='Z')


@icon((0.74, 0.2, 0.08))
def map():
    paper = L.grain(L.mat('#F7DCA4', rough=0.6), 24, 0.25)
    paper2 = L.grain(L.mat('#D9AE6C', rough=0.6), 24, 0.25)
    xs = [-1.15, -0.39, 0.37, 1.13]
    ys = [0.0, -0.24, 0.06, -0.2]
    for i in range(3):
        v = [(xs[i], ys[i], -0.82 + (i % 2) * 0.12), (xs[i + 1], ys[i + 1], -0.82 + ((i + 1) % 2) * 0.12),
             (xs[i + 1], ys[i + 1], 0.66 + ((i + 1) % 2) * 0.12), (xs[i], ys[i], 0.66 + (i % 2) * 0.12)]
        v += [(x, y + 0.11, z) for x, y, z in v]
        L.mesh(v, [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]],
               paper if i != 1 else paper2, bev=0.03)
    # lake, meadow, mountain and pines
    lake = [(-1.02, 0.42), (-0.72, 0.52), (-0.5, 0.34), (-0.56, 0.08), (-0.8, 0.12), (-1.04, 0.02)]
    L.extrude(lake, 0.1, L.candy('#1FA8E8', 0.15), y=-0.13, bev=0.04, smooth=True)
    meadow = [(0.42, -0.12), (0.72, 0.0), (1.02, -0.2), (0.98, -0.56), (0.7, -0.66), (0.44, -0.46)]
    L.extrude(meadow, 0.1, L.candy('#4CC25A', 0.1, 0.35), y=-0.14, bev=0.04, smooth=True)
    for x, z, h in [(-0.2, 0.18, 0.46), (0.02, 0.14, 0.34)]:
        L.extrude([(x - h * 0.55, z), (x, z + h), (x + h * 0.55, z)], 0.12, L.candy('#A06A45', 0.05, 0.5),
                  y=-0.3, bev=0.03)
        L.extrude([(x - h * 0.22, z + h * 0.6), (x, z + h), (x + h * 0.22, z + h * 0.6), (x, z + h * 0.68)], 0.06,
                  L.candy('#FFFFFF', 0.2), y=-0.38, bev=0.01)
    for x, z in [(0.68, -0.34), (0.86, -0.44)]:
        L.extrude([(x - 0.11, z), (x, z + 0.3), (x + 0.11, z)], 0.1, L.candy('#127A40', 0.1), y=-0.26, bev=0.03)
    for i, (x, z) in enumerate([(-0.78, -0.48), (-0.55, -0.36), (-0.34, -0.3), (-0.12, -0.36), (0.07, -0.24),
                                (0.17, -0.05)]):
        L.ball((x, -0.31, z), 0.062, L.candy('#D8402A', 0.2))
    red = L.candy('#F0392E', 0.14, 0.1)
    pin = [(math.cos(a) * 0.36 + 0.42, math.sin(a) * 0.36 + 0.62) for a in
           [rad(d) for d in range(-40, 221, 13)]] + [(0.42, -0.04)]
    L.extrude(pin, 0.24, red, y=-0.42, bev=0.09, smooth=True)
    L.ball((0.42, -0.55, 0.62), 0.15, L.candy('#FFF4DC', 0.3))


@icon((0.2, 0.2, 0.09), (0.8, 0.26, 0.07))
def hammers():
    a = hammer(L.gold('#FFC02E', 0.2), L.candy('#7B3FE4', 0.2), wood(), length=2.35, head_w=1.25, head_h=0.68,
               y=0.22)
    L.turn(a, rad(43))
    b = hammer(steel_head(), L.gold(), wood(), length=2.35, head_w=1.25, head_h=0.68,
               jewel_mat=L.gemmat('#19C8E8', glow=0.45), y=-0.22)
    L.turn(b, rad(-43))


@icon((0.42, 0.2, 0.11), (0.8, 0.45, 0.06))
def crystals():
    L.rock((0, 0, -0.95), 0.62, L.mottled('cr', '#4A3566', '#8D74A8', scale=3.5, rough=0.65), seed=3, rough=0.16,
           sub=4, scale=(1.75, 1.0, 0.55))
    vio = L.jewel('cv', '#2C0A78', '#9438F5', '#D89BFF', glow=0.32, cells=2.5)
    blue = L.jewel('cb', '#0A2E86', '#1E9BFF', '#8FE4FF', glow=0.32, cells=2.5)
    pink = L.jewel('cp', '#7A0848', '#FF3D92', '#FFB0D8', glow=0.32, cells=2.5)
    L.point_crystal((-0.48, 0.0, -0.75), 1.3, 0.3, blue, lean=rad(-33), seed=5, spin=0.45)
    L.point_crystal((0.48, 0.0, -0.75), 1.15, 0.29, pink, lean=rad(35), seed=9, spin=0.5)
    L.point_crystal((0.0, 0.1, -0.8), 2.0, 0.42, vio, lean=rad(2), seed=2, spin=0.42)
    L.point_crystal((-0.18, -0.45, -0.95), 0.62, 0.17, pink, lean=rad(-14), seed=12, spin=0.3)
    L.point_crystal((0.34, -0.4, -0.95), 0.52, 0.15, blue, lean=rad(20), seed=14, spin=0.3)


@icon((0.3, 0.28, 0.08))
def goals():
    red = L.candy('#EE3440', 0.14, 0.12)
    cream = L.candy('#FFF1D6', 0.12, 0.2)
    disc(1.05, 0.3, red, bev=0.1)
    L.ring((0, -0.13, 0), 1.03, 0.07, L.gold())
    for i, r in enumerate((0.8, 0.58, 0.36, 0.17)):
        disc(r, 0.08, cream if i % 2 == 0 else red, y=-0.17 - i * 0.055, bev=0.03)
    tip = Vector((0.0, -0.4, 0.0))
    d = Vector((0.66, -0.55, 0.6)).normalized()
    L.tube([tip, tip + d * 1.55], 0.07, L.gold('#FFC93C'), smooth=False)
    side = d.cross(Vector((0, 1, 0))).normalized()
    feather = L.candy('#19C6E6', 0.3)
    for s in (side, -side):
        a, b = tip + d * 1.0, tip + d * 1.62
        v = [a, b, b + s * 0.33 + d * 0.06, a + s * 0.33 + d * 0.06]
        v += [p + Vector((0, 0.07, 0)) for p in v]
        L.mesh(v, [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], feather,
               bev=0.025)


def gear_pts(teeth, outer, inner):
    pts = []
    for i in range(teeth):
        base = i / teeth * TAU
        step = TAU / teeth
        for frac, r in ((-0.3, inner), (-0.17, outer), (0.17, outer), (0.3, inner), (0.5, inner * 0.99)):
            pts.append((math.cos(base + frac * step) * r, math.sin(base + frac * step) * r))
    return pts


@icon((0.28, 0.26, 0.09))
def settings():
    before = L.names()
    L.extrude(gear_pts(8, 1.12, 0.84), 0.42, L.silver('#A9C4FF', 0.24), bev=0.07)
    L.ring((0, -0.23, 0), 0.55, 0.11, L.silver('#E4EEFF', 0.16))
    L.ring((0, -0.23, 0), 0.34, 0.1, L.gold())
    disc(0.24, 0.14, L.jewel('st', '#08406E', '#1EA0F0', '#9CE8FF', glow=0.4), y=-0.22, seg=12)
    L.turn(L.objects_since(before), rad(-10), axis='Z')


@icon((0.22, 0.45, 0.09), (0.8, 0.2, 0.07))
def gift():
    boxm = L.candy('#8B3BF0', 0.12, 0.14)
    lid = L.candy('#A451FF', 0.14, 0.12)
    rib = L.gold('#FFC93C', 0.18, 0.1)
    before = L.names()
    L.box((0, 0, -0.45), (1.75, 1.1, 1.1), boxm, bev=0.1)
    L.box((0, 0, 0.24), (1.98, 1.28, 0.42), lid, bev=0.11)
    L.box((0, -0.02, -0.45), (0.34, 1.18, 1.12), rib, bev=0.05)
    L.box((0, -0.02, 0.25), (0.36, 1.36, 0.47), rib, bev=0.06)
    for s in (-1, 1):
        L.tube([(0, -0.1, 0.5), (s * 0.38, -0.12, 1.02), (s * 0.78, -0.1, 0.92), (s * 0.66, -0.1, 0.58),
                (s * 0.06, -0.1, 0.5)], 0.13, rib)
        L.tube([(s * 0.08, -0.5, 0.5), (s * 0.42, -0.72, 0.42), (s * 0.62, -0.7, 0.14)], 0.09, rib,
               taper=[1.0, 1.0, 0.7])
    L.ball((0, -0.16, 0.56), 0.21, rib)
    for i, (x, z) in enumerate([(-0.55, -0.3), (0.55, -0.62), (-0.52, -0.75), (0.55, -0.14)]):
        L.cut(L.star_pts(4, 0.14, 0.055, cx=x, cz=z), 0.04, L.candy('#FFE9FF', 0.5), y=-0.57, table=0.4, seed=i)
    L.turn(L.objects_since(before), rad(-14), axis='Z')


@icon((0.25, 0.26, 0.11), (0.76, 0.72, 0.07))
def boost():
    disc(1.08, 0.34, L.gold(), bev=0.12)
    face = L.jewel('bf', '#082A8C', '#1B7CF5', '#63C8FF', glow=0.3, cells=2.0, amount=0.25)
    L.cut(L.ngon(16, 0.9), 0.14, face, y=-0.19, table=0.72, seed=3, back=0.0)
    bolt = [(0.26, 1.12), (-0.56, -0.08), (-0.08, -0.08), (-0.3, -1.14), (0.6, 0.18), (0.08, 0.18), (0.56, 1.12)]
    L.extrude(bolt, 0.26, L.candy('#FFD82E', 0.45, 0.1, 0.4), y=-0.5, bev=0.07)


@icon((0.34, 0.63, 0.08))
def fever():
    outer = curve((0.12, 1.3), ((0.2, 0.72), (0.56, 0.62), (0.7, 0.3)), ((0.82, 0.42), (0.84, 0.66), (0.8, 0.82)),
                  ((1.12, 0.46), (1.14, 0.0), (1.02, -0.36)), ((0.86, -0.92), (0.44, -1.16), (-0.02, -1.16)),
                  ((-0.56, -1.16), (-1.02, -0.8), (-1.02, -0.18)), ((-1.02, 0.28), (-0.82, 0.56), (-0.66, 0.86)),
                  ((-0.6, 0.52), (-0.52, 0.34), (-0.34, 0.24)), ((-0.54, 0.7), (-0.3, 1.04), (0.12, 1.3)))
    mid = curve((0.02, 0.62), ((0.1, 0.18), (0.66, 0.02), (0.66, -0.46)), ((0.66, -0.9), (0.36, -1.08), (0.0, -1.08)),
                ((-0.4, -1.08), (-0.68, -0.84), (-0.66, -0.46)), ((-0.64, -0.16), (-0.46, -0.02), (-0.36, 0.1)),
                ((-0.34, -0.1), (-0.24, -0.18), (-0.12, -0.2)), ((-0.3, 0.14), (-0.22, 0.44), (0.02, 0.62)))
    core = curve((0.0, -0.04), ((0.08, -0.34), (0.38, -0.46), (0.36, -0.72)), ((0.36, -0.94), (0.2, -1.02), (0, -1.02)),
                 ((-0.22, -1.02), (-0.38, -0.9), (-0.36, -0.68)), ((-0.34, -0.42), (-0.08, -0.34), (0.0, -0.04)))
    L.extrude(outer, 0.42, L.candy('#FF2D0E', 0.45, 0.16), y=0.15, bev=0.14, smooth=True)
    L.extrude(mid, 0.3, L.candy('#FF9100', 0.7, 0.16), y=-0.16, bev=0.12, smooth=True)
    L.extrude(core, 0.22, L.candy('#FFE650', 0.95, 0.16), y=-0.42, bev=0.09, smooth=True)


@icon((0.26, 0.55, 0.09))
def lock():
    steel = L.silver('#CDD8EE', 0.2)
    L.tube([(-0.55, 0, 0.0), (-0.55, 0, 0.55), (-0.39, 0, 0.93), (0, 0, 1.1), (0.39, 0, 0.93), (0.55, 0, 0.55),
            (0.55, 0, 0.0)], 0.17, steel)
    L.box((0, 0, -0.45), (1.85, 0.62, 1.45), L.gold('#FFBF2A', 0.22), bev=0.24)
    L.box((0, -0.31, -0.45), (1.45, 0.1, 1.08), L.gold('#FFD75E', 0.28), bev=0.16)
    dark = L.mat('#2A1638', rough=0.5)
    disc(0.2, 0.1, dark, y=-0.37, bev=0.02).location.z = -0.33
    L.extrude([(-0.08, -0.4), (0.08, -0.4), (0.14, -0.8), (-0.14, -0.8)], 0.1, dark, y=-0.37, bev=0.02)
    for x in (-0.55, 0.55):
        for z in (0.0, -0.9):
            L.ball((x, -0.35, z), 0.07, L.gold('#FFE9A0', 0.15))


@icon((0.72, 0.24, 0.1))
def check():
    pts = [(-1.1, 0.02), (-0.66, 0.46), (-0.3, 0.1), (0.72, 1.02), (1.16, 0.56), (-0.3, -0.86)]
    L.extrude(pts, 0.44, L.candy('#19C451', 0.2, 0.1, 0.25), bev=0.15)
    L.tube([(-0.78, -0.25, 0.14), (-0.32, -0.26, -0.3), (0.66, -0.25, 0.64)], 0.055, L.candy('#C8FFC0', 0.8),
           smooth=False, taper=[0.5, 1.0, 0.4])


def puffy_star(outer, inner, depth, material, y=0.0, seed=1, n=5, **kw):
    pts = L.star_pts(n, outer, inner)
    verts = [(x, y, z) for x, z in pts] + [(0, y - depth, 0), (0, y + depth * 0.5, 0)]
    m = len(pts)
    faces = []
    for i in range(m):
        j = (i + 1) % m
        faces += [[i, j, m], [j, i, m + 1]]
    return L.mesh(verts, faces, material, bev=0.02, bev_seg=1, seed=seed, **kw)


@icon((0.3, 0.33, 0.1), (0.73, 0.7, 0.06))
def star():
    L.extrude(L.star_pts(5, 1.22, 0.62), 0.28, L.gold('#FFB01E', 0.2, 0.1), bev=0.09)
    face = L.jewel('sf', '#C25A00', '#FFB400', '#FFE35C', glow=0.3, metal=0.75, rough=0.12, cells=0.01, amount=0.0)

    def tone(k, c):
        a = math.atan2(c.z, c.x) - math.pi / 2
        return 0.82 if int(math.floor(a / (math.pi / 5))) % 2 else 0.5

    puffy_star(0.98, 0.5, 0.36, face, y=-0.17, tone=tone)


@icon((0.3, 0.3, 0.08))
def streak():
    """Rising combo chevrons with a spark."""
    cols = [('#FF2E5E', 0.34), ('#FF8A10', 0.42), ('#FFD62E', 0.55)]
    for i, (col, g) in enumerate(cols):
        z = -0.82 + i * 0.66
        w = 1.12 - i * 0.14
        pts = [(-w, z - 0.28), (0, z + 0.38), (w, z - 0.28), (w, z + 0.12), (0, z + 0.8), (-w, z + 0.12)]
        L.extrude(pts, 0.34, L.candy(col, g, 0.14, 0.3), y=-i * 0.12, bev=0.09)


@icon((0.3, 0.24, 0.11), (0.7, 0.5, 0.06))
def trophy():
    g = L.gold('#FFC12C', 0.18, 0.08)
    L.lathe([(0, -0.34), (0.16, -0.32), (0.48, -0.06), (0.68, 0.34), (0.76, 0.86), (0.84, 1.0), (0.74, 1.04),
             (0.64, 0.9), (0.0, 0.82)], g)
    L.ring((0, 0, 0.99), 0.79, 0.075, L.gold('#FFE070', 0.14), rot=(0, 0, 0))
    for s in (-1, 1):
        L.tube([(s * 0.68, 0, 0.86), (s * 1.14, 0, 0.82), (s * 1.08, 0, 0.3), (s * 0.5, 0, 0.0)], 0.105, g)
    L.lathe([(0, -0.82), (0.36, -0.8), (0.3, -0.68), (0.13, -0.6), (0.1, -0.4), (0.19, -0.33), (0, -0.3)], g)
    base = L.candy('#6B2FC0', 0.1, 0.12)
    L.lathe([(0, -1.2), (0.66, -1.2), (0.66, -1.12), (0.52, -0.82), (0, -0.82)], base, seg=8)
    L.box((0, -0.55, -1.02), (0.55, 0.1, 0.19), g, bev=0.04)
    puffy_star(0.3, 0.13, 0.14, L.candy('#FFF3B0', 0.4), y=-0.74, seed=2).location.z = 0.45


@icon((0.64, 0.34, 0.14), (0.24, 0.2, 0.07))
def crack():
    a = cracked_rock(-0.55, 0.72, 7)
    a.scale = (1, 1, 1)
    glow = L.mat('#FFE066', emit='#FFC21E', emit_strength=2.6, rough=0.4)
    path = [(0.1, -0.72, 0.1), (-0.08, -0.77, -0.24), (0.14, -0.8, -0.48), (-0.04, -0.78, -0.76),
            (0.08, -0.7, -1.02)]
    L.tube(path, 0.075, glow, smooth=False, taper=[1.2, 1.0, 0.9, 0.7, 0.2])
    L.tube([path[1], (-0.4, -0.72, -0.36), (-0.6, -0.66, -0.3)], 0.045, glow, smooth=False, taper=[1, 0.7, 0.2])
    L.tube([path[2], (0.44, -0.72, -0.62), (0.66, -0.64, -0.62)], 0.045, glow, smooth=False, taper=[1, 0.7, 0.2])
    group = hammer(steel_head(), L.gold(), wood(), length=1.75, head_w=1.02, head_h=0.6,
                   jewel_mat=L.gemmat('#19C8E8', glow=0.45))
    L.turn(group, rad(128))
    L.transform_all(group, Matrix.Translation((0.5, -0.2, 0.55)))
    for x, z, s, c in [(-0.66, 0.42, 0.2, '#B44CFF'), (-0.98, -0.02, 0.13, '#1EC8FF'), (-0.3, 0.72, 0.12, '#FF4D9A')]:
        L.cut([(x, z + s), (x + s * 0.72, z), (x, z - s), (x - s * 0.72, z)], s * 0.5, L.gemmat(c, glow=0.5),
              y=-0.5, table=0.4, seed=3)


# ---------- extras used by icons.ts ----------


@icon((0.26, 0.26, 0.1), (0.66, 0.68, 0.06))
def chest():
    """A small, chunky cousin of the big treasure chest: crimson wood, gold straps, jewels."""
    lac = L.grain(L.candy('#8E0A2C', 0.1, 0.22), 7, 0.25)
    g = L.gold('#FFC52E', 0.18, 0.1)
    pale = L.gold('#FFE88A', 0.12, 0.14)
    before = L.names()
    L.box((0, 0, -0.5), (2.1, 1.2, 0.98), lac, bev=0.09)
    arc = [(math.cos(rad(a)) * 1.05, 0.04 + math.sin(rad(a)) * 0.76) for a in range(180, -1, -10)]
    L.extrude(arc, 1.2, lac, bev=0.07, smooth=True)
    for x in (-0.86, 0.0, 0.86):  # straps running over the domed lid
        top = 0.04 + 0.76 * math.sqrt(max(0.0, 1 - (x / 1.05) ** 2))
        hi = max(top, 0.5) if x else top
        L.extrude([(x - 0.13, -1.02), (x + 0.13, -1.02), (x + 0.13, hi), (x, hi + 0.07), (x - 0.13, hi)], 1.3, g,
                  bev=0.05)
    L.tube([(x, -0.63, z) for x, z in arc[::2]], 0.085, g)
    L.box((0, 0, 0.03), (2.24, 1.32, 0.22), g, bev=0.06)
    L.box((0, 0, -0.98), (2.24, 1.32, 0.18), g, bev=0.06)
    for x in (-0.86, 0.86):
        for z in (-0.72, -0.28, 0.28):
            L.ball((x, -0.68, z), 0.065, pale)
    L.extrude([(-0.4, 0.3), (0.4, 0.3), (0.4, -0.24), (0, -0.56), (-0.4, -0.24)], 0.16, pale, y=-0.7, bev=0.07)
    L.cut(L.ngon(8, 0.25, rad(22), 0, -0.04), 0.18, L.gemmat('#2FD8F5', glow=0.55), y=-0.82, table=0.5, seed=4)
    for x, col in ((-0.44, '#F0103C'), (0.44, '#08D870')):
        L.cut(L.ngon(6, 0.13, 0, x, 0.42), 0.1, L.gemmat(col, glow=0.5), y=-0.66, table=0.5, seed=5)
        L.cut(L.ngon(6, 0.12, 0, x, -0.5), 0.1, L.gemmat('#A23CFF', glow=0.5), y=-0.66, table=0.5, seed=6)
    L.turn(L.objects_since(before), rad(-16), axis='Z')


@icon((0.62, 0.32, 0.09))
def geode():
    shell = L.mottled('gs', '#4E3E6E', '#B29CC0', scale=4.2, rough=0.62, relief=0.9)
    rnd = random.Random(4)
    outline = []
    for i in range(18):
        a = i / 18 * TAU
        r = 1.1 * rnd.uniform(0.9, 1.08)
        outline.append((math.cos(a) * r, math.sin(a) * r * 0.94))
    L.extrude(outline, 0.72, shell, y=0.1, bev=0.16)
    L.rock((0, 0.3, 0), 1.0, shell, seed=9, rough=0.14, scale=(1.03, 0.55, 0.96))
    inner = [(x * 0.76, z * 0.76) for x, z in outline]
    L.extrude([(x * 1.08, z * 1.08) for x, z in inner], 0.1, L.mat('#FFF1DA', rough=0.35), y=-0.28, bev=0.03)
    L.extrude(inner, 0.1, L.mat('#2A0A52', rough=0.3), y=-0.33, bev=0.02)
    m = L.jewel('gv', '#3A0C8C', '#A23CF5', '#E5A8FF', glow=0.45, cells=3.0)
    for i in range(13):
        a = i / 13 * TAU
        base = (math.cos(a) * 0.82, -0.42, math.sin(a) * 0.76)
        ln = rnd.uniform(0.38, 0.62)
        L.point_crystal(base, ln, ln * 0.33, m, lean=math.atan2(-math.cos(a), -math.sin(a)), seed=i)
    for x, z, ln, lean in [(0.0, -0.3, 0.6, 0.0), (-0.2, -0.22, 0.42, -0.6), (0.22, -0.24, 0.4, 0.65)]:
        L.point_crystal((x, -0.5, z), ln, ln * 0.3, L.jewel('gp', '#8A0A60', '#FF4DB0', '#FFC0E8', glow=0.5),
                        lean=lean, seed=int(ln * 99))


@icon((0.5, 0.42, 0.14))
def shard():
    m = L.jewel('sh', '#2C0878', '#8A35F0', '#D49CFF', glow=0.4, cells=2.4)

    def pointed(long, short, width, depth, y, mat_, seed):
        pts = []
        for i in range(8):
            a = i / 8 * TAU + math.pi / 2
            r = width if i % 2 else (long if i % 4 == 0 else short)
            pts.append((math.cos(a) * r, math.sin(a) * r))
        verts = [(x, y, z) for x, z in pts] + [(0, y - depth, 0), (0, y + depth, 0)]
        faces = []
        for i in range(8):
            j = (i + 1) % 8
            faces += [[i, j, 8], [j, i, 9]]
        L.mesh(verts, faces, mat_, bev=0.02, bev_seg=1, seed=seed, jitter=0.6)

    pointed(1.3, 1.02, 0.46, 0.34, 0.0, m, 3)
    before = L.names()
    pointed(0.7, 0.7, 0.26, 0.3, -0.3, L.jewel('sg', '#B25000', '#FFB61E', '#FFE97A', glow=0.5), 6)
    L.turn(L.objects_since(before), rad(45))


@icon((0.26, 0.4, 0.09), (0.74, 0.3, 0.07))
def crown():
    g = L.gold('#FFC12C', 0.18, 0.08)
    pts = [(-1.0, -0.5), (1.0, -0.5), (1.2, 0.62), (0.56, 0.1), (0.0, 0.96), (-0.56, 0.1), (-1.2, 0.62)]
    L.extrude(pts, 0.5, g, bev=0.07)
    L.box((0, 0, -0.62), (2.16, 0.64, 0.34), L.gold('#FFAA16', 0.22), bev=0.1)
    for x, z in [(-1.2, 0.68), (0.0, 1.04), (1.2, 0.68)]:
        L.ball((x, 0, z), 0.17, L.gold('#FFE27A', 0.14))
    L.cut(L.ngon(8, 0.27, rad(22), 0, -0.08), 0.2, L.gemmat('#F0203C', glow=0.45), y=-0.3, table=0.5, seed=4)
    for x, c in [(-0.68, '#1E9BFF'), (0.68, '#14D09A')]:
        L.cut(L.ngon(6, 0.14, 0, x, -0.62), 0.12, L.gemmat(c, glow=0.45), y=-0.36, table=0.5, seed=5)
    L.cut(L.ngon(6, 0.15, 0, 0, -0.62), 0.12, L.gemmat('#B44CFF', glow=0.45), y=-0.36, table=0.5, seed=8)


@icon((0.74, 0.3, 0.07))
def calendar():
    g = L.silver('#D8E2F5')
    L.box((0, 0.05, -0.12), (2.05, 0.4, 2.0), L.candy('#FFF4DC', 0.12, 0.3), bev=0.17)
    L.box((0, -0.04, 0.66), (2.15, 0.48, 0.55), L.candy('#F03A45', 0.14), bev=0.16)
    for x in (-0.52, 0.52):
        L.tube([(x, -0.2, 0.62), (x, -0.36, 0.9), (x, -0.22, 1.12), (x, 0.05, 1.14)], 0.1, g)
    puffy_star(0.66, 0.3, 0.24, L.gold('#FFB81E', 0.2, 0.15), y=-0.2, seed=2).location.z = -0.4


@icon((0.3, 0.3, 0.09))
def workshop():
    wall = L.grain(L.candy('#FFE8BC', 0.1, 0.4), 16, 0.2)
    roof = L.candy('#E8393A', 0.1, 0.18)
    g = L.gold()
    L.box((0, 0, -0.5), (1.75, 0.9, 1.2), wall, bev=0.06)
    L.extrude([(-1.22, 0.0), (0, 1.08), (1.22, 0.0)], 1.12, roof, bev=0.1)
    for s in (-1, 1):
        L.tube([(s * 1.22, -0.58, 0.0), (0, -0.58, 1.08)], 0.08, g, smooth=False)
    door = [(-0.28, -1.1), (0.28, -1.1), (0.28, -0.52), (0.2, -0.36), (0, -0.28), (-0.2, -0.36), (-0.28, -0.52)]
    L.extrude(door, 0.12, wood(), y=-0.47, bev=0.035)
    L.ball((0.14, -0.55, -0.7), 0.055, g)
    pane = L.mat('#7FF0FF', emit='#4AD8FF', emit_strength=0.9, rough=0.15)
    for x in (-0.57, 0.57):
        L.box((x, -0.47, -0.42), (0.36, 0.1, 0.4), g, bev=0.04)
        L.box((x, -0.52, -0.42), (0.27, 0.06, 0.31), pane, bev=0.02)
    L.cut(L.ngon(6, 0.2, rad(90), 0, 0.42), 0.14, L.gemmat('#19C8E8', glow=0.5), y=-0.6, table=0.5, seed=3)


@icon((0.72, 0.34, 0.1))
def moon():
    outer = [(math.cos(rad(a)) * 1.1, math.sin(rad(a)) * 1.1) for a in range(62, 319, 8)]
    a0, a1 = Vector(outer[0]), Vector(outer[-1])
    cx = 0.52
    r0, r1 = a0 - Vector((cx, 0.06)), a1 - Vector((cx, 0.06))
    t0, t1 = math.atan2(r0.y, r0.x), math.atan2(r1.y, r1.x)
    if t1 > 0:
        t1 -= TAU
    if t0 < 0:
        t0 += TAU
    inner = []
    for i in range(1, 22):
        t = i / 22
        ang = (t1 + TAU) + (t0 - (t1 + TAU)) * t
        rr = r1.length + (r0.length - r1.length) * t
        inner.append((cx + math.cos(ang) * rr, 0.06 + math.sin(ang) * rr))
    before = L.names()
    L.extrude(outer + inner, 0.4, L.gold('#FFC93C', 0.24, 0.14), bev=0.12)
    L.turn(L.objects_since(before), rad(18))
    puffy_star(0.34, 0.14, 0.16, L.candy('#FFFFFF', 0.6), seed=2).location = (0.62, -0.1, 0.3)


def main(wanted):
    for name, fn in ICONS.items():
        if wanted and name not in wanted:
            continue
        rig.reset(view=3.2, tilt=12).view_settings.exposure = -0.22
        fn()
        img = L.shoot(384)
        img = L.fit(img, 160, 6)
        img = L.grade(img, sat=1.2, contrast=1.1, bright=1.0)
        img = L.keyline(img, 3.4)
        for x, y, r in SPARKS[name]:
            L.sparkle(img, x, y, r)
        L.save(img, 'icon/' + name)
        print('icon', name, flush=True)


if __name__ == '__main__':
    main(sys.argv[1:])
