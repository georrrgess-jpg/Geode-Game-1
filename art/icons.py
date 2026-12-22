"""The HUD, nav, skill, trait and control icons: src/assets/icon/<name>.webp.

    python art/icons.py [name ...]

Volumes are domed (L.pillow), lit by the shared rig plus two coloured rims (L.studio), and
finished with edge light, bloom, an ink keyline and a soft drop shadow (L.finish).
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
OPTS = {}


def icon(*sparks, name=None, size=160, **opts):
    def add(fn):
        key = name or fn.__name__.replace('_', '-')
        ICONS[key] = fn
        OPTS[key] = dict(sparks=sparks, size=size, **opts)
        return fn
    return add


# ---------- materials ----------


def gold():
    return L.gold('#FFBE2C', 0.19, 0.07)


def pale_gold():
    return L.gold('#FFE27C', 0.13, 0.14)


def deep_gold():
    return L.gold('#E88A0E', 0.25, 0.05)


def steel():
    return L.silver('#93A6DA', 0.24)


def wood():
    return L.grain(L.mottled('wood', '#6E3210', '#C9803C', scale=3.0, rough=0.38, relief=0.3), 30, 0.22)


def stone(name='st', a='#54402F', b='#BBA48C'):
    return L.mottled(name, a, b, scale=3.6, rough=0.58, relief=1.0)


def enamel(color, glow=0.12):
    return L.candy(color, glow, 0.1, 0.18)


# ---------- shared parts ----------


def disc(r, depth, material, y=0.0, bev=0.06, seg=96, x=0.0, z=0.0):
    return L.lathe([(0, -depth / 2), (r - bev, -depth / 2), (r, -depth / 2 + bev), (r, depth / 2 - bev),
                    (r - bev, depth / 2), (0, depth / 2)], material, seg=seg, rot=FRONT, loc=(x, y, z))


def grouped(before, angle=0.0, axis='Y', move=(0, 0, 0), scale=1.0):
    objs = L.objects_since(before)
    if scale != 1.0:
        L.transform_all(objs, Matrix.Scale(scale, 4))
    if angle:
        L.turn(objs, angle, axis=axis)
    if move != (0, 0, 0):
        L.transform_all(objs, Matrix.Translation(move))
    return objs


def circle(r, cx=0.0, cz=0.0, n=48, sx=1.0, sz=1.0):
    return L.ngon(n, r, 0, cx, cz, sx, sz)


def heart_pts(size, cx=0.0, cz=0.0, n=56):
    """A heart with its point at (cx, cz), lobes upwards, `size` tall."""
    out = []
    for i in range(n):
        t = math.pi + i / n * TAU
        x = 16 * math.sin(t) ** 3
        z = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        out.append((cx + x / 29 * size, cz + (z + 17) / 29 * size))
    return out


def arc_pts(r, a0, a1, n=20, cx=0.0, cz=0.0):
    return [(cx + math.cos(rad(a0 + (a1 - a0) * i / n)) * r, cz + math.sin(rad(a0 + (a1 - a0) * i / n)) * r)
            for i in range(n + 1)]


def curve(start, *segments, steps=14):
    """Sample a chain of cubic beziers [(c1, c2, end), ...] into a polygon."""
    out, p0 = [], Vector(start)
    for c1, c2, end in segments:
        p1, p2, p3 = Vector(c1), Vector(c2), Vector(end)
        for i in range(steps):
            t = i / steps
            out.append(tuple(p0 * (1 - t) ** 3 + p1 * 3 * t * (1 - t) ** 2 + p2 * 3 * t * t * (1 - t) + p3 * t ** 3))
        p0 = p3
    return out


def gear_pts(teeth, outer, inner, cx=0.0, cz=0.0, spin=0.0):
    pts = []
    for i in range(teeth):
        base = i / teeth * TAU + spin
        step = TAU / teeth
        for frac, r in ((-0.3, inner), (-0.17, outer), (0.17, outer), (0.3, inner), (0.5, inner * 0.99)):
            pts.append((cx + math.cos(base + frac * step) * r, cz + math.sin(base + frac * step) * r))
    return pts


def stud(x, z, r, material, y):
    return L.ball((x, y, z), r, material)


def rimmed(pts, rim_mat, face_mat, inner_pts, y=0.0, depth=0.3, bulge=0.12, width=0.2):
    """A raised frame behind a domed face."""
    L.pillow(pts, depth, rim_mat, y=y, bulge=0.07, width=0.12)
    L.pillow(inner_pts, 0.1, face_mat, y=y - depth / 2 - 0.05, bulge=bulge, width=width)


def brilliant(x, z, s, color, y=-0.3, n=8, frame=True, glow=0.45):
    if frame:
        L.ring((x, y + 0.04, z), s * 1.08, s * 0.2, pale_gold())
    L.cut(L.ngon(n, s, rad(22.5), x, z), s * 0.72, L.gemmat(color, glow=glow), y=y, table=0.5, seed=int(s * 97) + n)


def shard_gem(x, z, s, color, y=-0.3, lean=0.0, glow=0.55):
    pts = [(0, s), (s * 0.6, 0), (0, -s), (-s * 0.6, 0)]
    c, sn = math.cos(lean), math.sin(lean)
    L.cut([(x + px * c - pz * sn, z + px * sn + pz * c) for px, pz in pts], s * 0.5, L.gemmat(color, glow=glow), y=y,
          table=0.42, seed=int(abs(x * 31 + z * 17)) + 3)


def coin_at(x, y, z, r, tilt=0.0, lean=0.0):
    before = L.names()
    disc(r, r * 0.24, deep_gold(), bev=r * 0.06)
    L.ring((0, -r * 0.13, 0), r * 0.84, r * 0.13, gold())
    disc(r * 0.38, r * 0.1, pale_gold(), y=-r * 0.14, bev=r * 0.03, seg=6)
    objs = L.objects_since(before)
    L.turn(objs, tilt, axis='X')
    L.turn(objs, lean, axis='Y')
    L.transform_all(objs, Matrix.Translation((x, y, z)))


def hammer(head_mat, band_mat, wood_mat, length=2.2, head_w=1.45, head_h=0.76, jewel=None, y=0.0):
    """Upright hammer centred on the origin: octagonal head, flared striking faces, wrapped grip."""
    before = L.names()
    top = length / 2
    hz = top - head_h * 0.36
    L.lathe([(0, -top), (0.15, -top), (0.18, -top + 0.12), (0.13, -top + 0.34), (0.155, hz - 0.2), (0, hz - 0.1)],
            wood_mat, seg=32, loc=(0, y, 0))
    wrap = L.mat('#9A2A2C', rough=0.45)
    for i in range(6):
        L.ring((0, y, -top + 0.26 + i * 0.11), 0.16, 0.048, wrap, rot=(rad(16), 0, 0))
    L.ring((0, y, -top + 0.93), 0.17, 0.055, band_mat, rot=(0, 0, 0))
    L.ball((0, y, -top - 0.05), 0.19, band_mat)
    L.ball((0, y - 0.17, -top - 0.05), 0.08, L.gemmat('#18D8C8', glow=0.6))
    half = head_h / 2
    octo = L.ngon(8, half * 1.08, rad(22.5))

    def barrel(x0, x1, scale, mat_, bev=0.05):
        v = [(x0, y + a * scale, hz + b * scale) for a, b in octo]
        v += [(x1, y + a * scale, hz + b * scale) for a, b in octo]
        f = [list(range(8)), [8 + i for i in reversed(range(8))]]
        f += [[i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i] for i in range(8)]
        L.mesh(v, f, mat_, bev=bev)

    w = head_w / 2
    barrel(-w, w, 1.0, head_mat, 0.08)
    for s in (-1, 1):
        barrel(s * (w - 0.04), s * (w + 0.13), 1.22, head_mat, 0.07)
        barrel(s * (w + 0.13), s * (w + 0.21), 1.0, band_mat, 0.04)
        barrel(s * (w * 0.5 - 0.06), s * (w * 0.5 + 0.08), 1.1, band_mat, 0.03)
    L.box((0, y, hz), (0.46, head_h * 0.98, head_h * 1.18), band_mat, bev=0.1)
    L.lathe([(0, 0), (0.14, 0.0), (0.1, 0.12), (0, 0.26)], band_mat, seg=8, loc=(0, y, hz + half * 1.1))
    if jewel:
        front = y - head_h * 0.52
        L.ring((0, front - 0.02, hz), 0.21, 0.05, pale_gold())
        L.cut(L.ngon(8, 0.19, rad(22), 0, hz), 0.15, jewel, y=front - 0.02, table=0.5, seed=4)
    return L.objects_since(before)


def burst(x, z, outer, inner, n, color, y, glow=1.0, spin=0.0):
    L.extrude(L.star_pts(n, outer, inner, rot=spin, cx=x, cz=z), 0.08, L.candy(color, glow, 0.3, 0.0), y=y, bev=0.02)


def crystal_mats():
    vio = L.jewel('cv', '#2C0A78', '#9438F5', '#D89BFF', glow=0.36, cells=2.5)
    blue = L.jewel('cb', '#0A2E86', '#1E9BFF', '#9FECFF', glow=0.36, cells=2.5)
    pink = L.jewel('cp', '#7A0848', '#FF3D92', '#FFC0DC', glow=0.36, cells=2.5)
    teal = L.jewel('ct', '#04506A', '#0FC8B4', '#8CFFE4', glow=0.36, cells=2.5)
    return vio, blue, pink, teal


# ---------- currency ----------


@icon((0.25, 0.22, 0.13), (0.78, 0.74, 0.07))
def coin():
    face = L.gold('#FFB012', 0.26, 0.05)
    recess = L.gold('#C25E00', 0.36, 0.0)
    rim, hi = L.gold('#FFC92E', 0.17, 0.06), pale_gold()
    before = L.names()
    disc(1.0, 0.36, deep_gold(), bev=0.07)
    for i in range(48):  # reeded edge
        a = i / 48 * TAU
        L.box((math.cos(a) * 0.995, 0.02, math.sin(a) * 0.995), (0.075, 0.34, 0.055), rim, bev=0.018, rot=(0, -a, 0))
    L.ring((0, -0.19, 0), 0.9, 0.125, rim)
    disc(0.79, 0.04, face, y=-0.19, bev=0.01)
    L.ring((0, -0.21, 0), 0.66, 0.05, hi)
    disc(0.62, 0.03, recess, y=-0.215, bev=0.01)
    for i in range(16):
        a = i / 16 * TAU
        L.ball((math.cos(a) * 0.775, -0.215, math.sin(a) * 0.775), 0.047, hi)
    # the raised gem emblem
    gemlike = L.jewel('coin', '#C86A00', '#FFC21E', '#FFF2A0', glow=0.32, metal=0.6, rough=0.08, cells=0.01,
                      amount=0.0)
    L.cut([(0, 0.58), (0.46, 0.04), (0, -0.58), (-0.46, 0.04)], 0.32, gemlike, y=-0.23, table=0.3, seed=2, back=0.0,
          bev=0.03, spread=1.3, jitter=0.1)
    for sx in (-1, 1):
        L.cut(L.ngon(4, 0.14, 0, sx * 0.45, -0.02, 0.6, 1.25), 0.1, hi, y=-0.23, table=0.1, seed=3, back=0.1)
    grouped(before, rad(-28), 'Z')
    L.turn(L.objects_since(before), rad(-8), axis='X')


@icon((0.28, 0.24, 0.14), (0.75, 0.3, 0.08), bounce=(190, 120, 255), bloom=0.15, rim=0.35, contrast=1.16,
      sat=1.3)
def gem():
    m = L.jewel('teal', '#021E52', '#007E9C', '#12E6BC', glow=0.14, metal=0.6, cells=2.4, amount=0.32,
                white='#B8FFEC')
    n = 8

    def ring3(r, z, off):
        return [(math.cos((i + off) / n * TAU - math.pi / 2) * r, math.sin((i + off) / n * TAU - math.pi / 2) * r, z)
                for i in range(n)]

    verts = ring3(0.62, 0.66, 0.5) + ring3(0.98, 0.42, 0.0) + ring3(1.18, 0.1, 0.5) + [(0, 0, -1.12)]
    faces = [list(range(n))]
    for i in range(n):
        j = (i + 1) % n
        faces += [[j, n + j, i], [i, n + j, n + i], [n + i, 2 * n + i, n + j], [n + j, 2 * n + i, 2 * n + j],
                  [2 * n + i, 3 * n, 2 * n + j]]

    def tone(k, c):
        a = math.atan2(c.x, -c.y)
        cell = int(math.floor((a + math.pi) / (TAU / 16)))
        if c.z > 0.62:
            return 0.66
        if c.z < 0.02:  # alternating pavilion fire
            return (0.78, 0.16, 0.48, 0.06)[cell % 4]
        return max(0.05, min(0.94, (0.9, 0.36, 0.62, 0.2)[cell % 4] + (k - 0.5) * 0.4))

    before = L.names()
    L.mesh(verts, faces, m, bev=0.022, bev_seg=1, seed=11, jitter=0.45, tone=tone)
    edge = L.candy('#C8FFF4', 0.7)
    girdle = ring3(1.175, 0.1, 0.5)
    L.tube(girdle, 0.018, edge, cyclic=True, smooth=False)
    L.tube(ring3(0.62, 0.66, 0.5), 0.014, edge, cyclic=True, smooth=False)
    grouped(before, rad(10), 'X')


@icon((0.22, 0.24, 0.1))
def xp():
    for s in (-1, 1):
        for i, (ang, ln, col) in enumerate([(38, 0.72, '#FFF2C0'), (14, 0.66, '#FFD45A'), (-10, 0.54, '#FFAE1E')]):
            c, sn = math.cos(rad(ang)) * s, math.sin(rad(ang))
            x0, z0 = s * 0.8, 0.14 - i * 0.26
            pts = [(x0 - sn * 0.0, z0 - 0.19), (x0 + c * ln, z0 + sn * ln - 0.02), (x0 + c * ln * 0.82, z0 + sn * ln + 0.14),
                   (x0, z0 + 0.2)]
            L.pillow(pts, 0.14, L.candy(col, 0.14, 0.14, 0.6), y=0.16 + i * 0.03, bulge=0.12, width=0.14)
    rim = L.gold('#FFC031', 0.17, 0.08)
    L.pillow(L.ngon(6, 1.2, rad(90)), 0.34, rim, bulge=0.1, width=0.16)
    L.extrude(L.ngon(6, 0.99, rad(90)), 0.06, L.mat('#06464A', rough=0.3), y=-0.27, bev=0.02)
    face = L.jewel('xpf', '#04514E', '#12B5A5', '#A8FFF0', glow=0.42, cells=2.2)
    L.cut(L.ngon(6, 0.93, rad(90)), 0.13, face, y=-0.3, table=0.8, seed=8, back=0.0)
    for x, z in L.ngon(6, 1.08, rad(90)):
        L.ball((x, -0.27, z), 0.085, pale_gold())
    L.text('XP', 0.98, deep_gold(), loc=(0.035, -0.44, -0.07), extrude_d=0.04, offset=0.038)
    L.text('XP', 0.98, L.candy('#FFF6D0', 0.75), loc=(0, -0.52, -0.02), extrude_d=0.05, offset=0.024)
    L.pillow(L.star_pts(5, 0.34, 0.16, cz=1.2), 0.12, L.candy('#FFE45A', 0.5), y=-0.3, bulge=0.12, width=0.1,
             step=0.03)


@icon((0.5, 0.4, 0.14), (0.2, 0.3, 0.07))
def shard():
    m = L.jewel('sh', '#2C0878', '#8A35F0', '#E0A8FF', glow=0.45, cells=2.4)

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

    pointed(1.34, 1.04, 0.47, 0.36, 0.0, m, 3)
    before = L.names()
    pointed(0.72, 0.72, 0.27, 0.32, -0.32, L.jewel('sg', '#B25000', '#FFB61E', '#FFF08A', glow=0.6), 6)
    grouped(before, rad(45))
    before = L.names()
    L.ring((0, 0, 0), 1.0, 0.045, pale_gold(), rot=(0, 0, 0))
    for a in (200, 335):
        L.ball((math.cos(rad(a)), math.sin(rad(a)), 0), 0.11, L.candy('#8FF4FF', 0.8))
    objs = L.objects_since(before)
    L.turn(objs, rad(22), axis='X')
    L.turn(objs, rad(-18), axis='Y')


# ---------- upgrades ----------


@icon((0.2, 0.26, 0.11), (0.8, 0.14, 0.06), bounce=(255, 170, 90))
def power():
    burst(-0.95, 0.66, 1.06, 0.42, 9, '#FF6A08', 0.55, 0.9, rad(8))
    burst(-0.95, 0.66, 0.78, 0.34, 9, '#FFE040', 0.45, 1.1, rad(28))
    group = hammer(steel(), gold(), wood(), length=2.35, head_w=1.36, head_h=0.84,
                   jewel=L.jewel('pw', '#8A0A10', '#FF2E1E', '#FFC04A', glow=0.8))
    L.turn(group, rad(-40))
    for x, z, s in [(-1.2, -0.12, 0.13), (-0.52, 1.18, 0.1)]:
        L.rock((x, -0.3, z), s, stone('chip'), seed=int(s * 91), rough=0.3, sub=1)


@icon((0.27, 0.2, 0.11), (0.76, 0.6, 0.07), bounce=(255, 230, 110))
def fortune():
    leaf = enamel('#11AE4C', 0.12)
    lit = enamel('#5FE06C', 0.22)
    vein = L.candy('#C6FFB0', 0.45)
    L.tube([(0, 0.15, -0.1), (0.1, 0.18, -0.72), (0.46, 0.15, -1.2), (0.82, 0.08, -1.22)], 0.11, enamel('#0C7F3E'))
    for k in range(4):
        before = L.names()
        L.pillow(heart_pts(1.14), 0.16, leaf, bulge=0.3, width=0.34)
        L.pillow(heart_pts(0.66, 0, 0.3), 0.06, lit, y=-0.31, bulge=0.14, width=0.22)
        L.tube([(0, -0.46, 0.05), (0.02, -0.53, 0.45), (0, -0.44, 0.82)], 0.028, vein, taper=[1.0, 0.8, 0.15])
        grouped(before, rad(45 + 90 * k))
    L.ring((0, -0.5, 0), 0.2, 0.075, gold())
    brilliant(0, 0, 0.17, '#FFC21E', y=-0.56, frame=False, glow=0.7)
    for x, z, s in [(-0.55, 0.62, 0.12), (0.7, -0.42, 0.085)]:
        L.ball((x, -0.58, z), s, L.candy('#D8FFF0', 0.55, 0.02, 0.6), scale=(1, 0.6, 1))


@icon((0.22, 0.3, 0.09), (0.84, 0.52, 0.05))
def buddy():
    """Pip's head: a golden gear-bug with a cream face, jeweller's goggles and two little mitts."""
    shell = L.gold('#FFB82A', 0.2, 0.09)
    deep = L.gold('#E4881A', 0.26, 0.06)
    pale = pale_gold()
    face = L.candy('#FFF0D6', 0.2, 0.25, 0.0)
    ink = L.candy('#1B1030', 0.0, 0.08)
    before = L.names()
    L.extrude(gear_pts(10, 1.22, 1.0), 0.36, deep, y=0.24, bev=0.09)
    L.ball((0, 0.1, 0), 1.0, shell, scale=(1.02, 0.72, 0.96))
    L.ball((0, -0.42, -0.1), 0.78, face, scale=(1.06, 0.52, 0.9))
    L.ring((0, -0.62, -0.1), 0.78, 0.085, pale)
    for s_ in (-1, 1):
        x = s_ * 0.32
        L.ball((x, -0.79, -0.04), 0.24, L.candy('#FFFFFF', 0.25), scale=(1, 0.45, 1.14))
        L.ball((x - s_ * 0.02, -0.89, -0.06), 0.175, L.candy('#0FB8A8', 0.3), scale=(1, 0.45, 1.12))
        L.ball((x - s_ * 0.02, -0.95, -0.06), 0.1, ink, scale=(1, 0.4, 1.15))
        L.ball((x - 0.08, -1.02, 0.03), 0.055, L.candy('#FFFFFF', 1.3))
        L.ball((x + 0.06, -1.0, -0.14), 0.026, L.candy('#FFFFFF', 1.3))
        L.ball((s_ * 0.53, -0.74, -0.34), 0.12, L.candy('#FF5C86', 0.4, 0.4), scale=(1.25, 0.35, 0.7))
        # goggles pushed up on the brow
        L.ring((s_ * 0.34, -0.74, 0.55), 0.23, 0.075, L.gold('#FFE68A', 0.12, 0.12), rot=(rad(72), 0, 0))
        L.ball((s_ * 0.34, -0.71, 0.55), 0.19, L.candy('#42E8FF', 0.55, 0.03, 0.5), scale=(1, 0.45, 0.92))
    L.tube([(-0.7, -0.45, 0.6), (0, -0.76, 0.57), (0.7, -0.45, 0.6)], 0.065, L.mat('#5A2A22', rough=0.4))
    L.tube([(-0.17, -0.89, -0.42), (0, -0.92, -0.54), (0.17, -0.89, -0.42)], 0.045, ink)
    L.tube([(0, 0, 0.9), (0.04, 0, 1.2)], 0.08, pale)
    L.ball((0.05, -0.1, 1.3), 0.19, L.candy('#4AF4FF', 1.0, 0.03))
    for s_ in (-1, 1):
        L.ball((s_ * 1.02, -0.5, -0.66), 0.27, shell, scale=(1, 0.85, 0.92))
        L.ring((s_ * 0.93, -0.45, -0.5), 0.17, 0.06, pale, rot=(rad(20), s_ * rad(40), 0))
    grouped(before, rad(-12), 'Z')


# ---------- nav ----------


@icon((0.76, 0.14, 0.08), (0.2, 0.3, 0.05))
def map():
    paper = L.grain(L.mat('#FBDF9E', rough=0.55), 24, 0.25)
    paper2 = L.grain(L.mat('#D7A55C', rough=0.55), 24, 0.25)
    xs = [-1.18, -0.4, 0.38, 1.16]
    ys = [0.0, -0.26, 0.08, -0.22]
    for i in range(3):
        lo, hi = -0.86 + (i % 2) * 0.16, 0.66 + ((i + 1) % 2) * 0.16
        v = [(xs[i], ys[i], lo), (xs[i + 1], ys[i + 1], -0.86 + ((i + 1) % 2) * 0.16),
             (xs[i + 1], ys[i + 1], 0.66 + (i % 2) * 0.16), (xs[i], ys[i], hi)]
        v += [(x, y + 0.13, z) for x, y, z in v]
        L.mesh(v, [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]],
               paper if i != 1 else paper2, bev=0.035)
    for x, s in ((-1.18, -1), (1.16, 1)):  # rolled edges
        y = 0.04 if s < 0 else -0.16
        L.tube([(x, y, -0.88), (x, y, 0.84)], 0.09, L.mat('#B8823C', rough=0.45), smooth=False)
        for z in (-0.92, 0.88):
            L.ball((x, y, z), 0.12, gold())
    sea = [(-1.06, 0.3), (-0.7, 0.52), (-0.44, 0.3), (-0.5, -0.02), (-0.74, 0.06), (-1.06, -0.12)]
    L.pillow(sea, 0.08, enamel('#17A6F0', 0.22), y=-0.16, bulge=0.08, width=0.16)
    wood_ = [(0.34, -0.2), (0.7, 0.04), (1.06, -0.16), (1.02, -0.62), (0.68, -0.72), (0.36, -0.52)]
    L.pillow(wood_, 0.1, enamel('#3FBE4C', 0.14), y=-0.18, bulge=0.12, width=0.2)
    for x, z, h in [(-0.26, 0.02, 0.66), (0.06, 0.04, 0.46)]:  # 3D mountains
        L.lathe([(0, 0), (h * 0.55, 0), (0, h)], L.candy('#9A6446', 0.06, 0.45), seg=7, smooth=False,
                loc=(x, -0.36, z))
        L.lathe([(0, h * 0.56), (h * 0.27, h * 0.56), (0, h * 1.04)], L.candy('#FFFFFF', 0.3), seg=7,
                smooth=False, loc=(x, -0.37, z))
    for x, z in [(0.6, -0.42), (0.84, -0.5), (0.74, -0.22)]:
        L.lathe([(0, 0), (0.14, 0), (0, 0.4)], enamel('#0E6E38'), seg=8, smooth=False, loc=(x, -0.36, z))
    for i, (x, z) in enumerate([(-0.78, -0.54), (-0.46, -0.42), (-0.14, -0.44), (0.14, -0.26)]):
        L.ball((x, -0.34, z), 0.11, enamel('#F0301C', 0.3))
    red = enamel('#FF2E2A', 0.2)
    pin = [(math.cos(a) * 0.62 + 0.42, math.sin(a) * 0.62 + 0.74) for a in [rad(d) for d in range(-40, 221, 10)]]
    pin.append((0.42, -0.34))
    L.pillow(pin, 0.26, red, y=-0.56, bulge=0.3, width=0.45)
    L.ring((0.42, -1.0, 0.76), 0.26, 0.08, pale_gold())
    L.ball((0.42, -0.98, 0.76), 0.23, L.candy('#FFF8E4', 0.55))


@icon((0.2, 0.18, 0.09), (0.84, 0.24, 0.07))
def hammers():
    """Two chunky jewelled mallets, crossed, big enough to read on the nav key."""
    ruby = L.jewel('hm', '#7A2408', '#FF6A1E', '#FFD0A8', glow=0.6)
    a = hammer(gold(), enamel('#E84A1C', 0.2), wood(), length=2.5, head_w=1.2, head_h=0.86, jewel=ruby, y=0.2)
    L.turn(a, rad(44))
    b = hammer(L.silver('#7FD8D8', 0.2), gold(), wood(), length=2.5, head_w=1.2, head_h=0.86,
               jewel=L.gemmat('#19E0E8', glow=0.7), y=-0.42)
    L.turn(b, rad(-44))
    L.pillow(L.star_pts(5, 0.44, 0.2, cz=-0.12), 0.14, L.candy('#FFE45A', 0.6), y=-0.95, bulge=0.18, width=0.14,
             step=0.03)


@icon((0.38, 0.14, 0.11), (0.82, 0.46, 0.07), (0.16, 0.5, 0.05), glow=((150, 90, 255), 0.55))
def crystals():
    vio, blue, pink, teal = crystal_mats()
    L.rock((0, 0.02, -0.96), 0.66, L.mottled('cr', '#4A3426', '#A98D74', scale=3.5, rough=0.6), seed=3, rough=0.18,
           sub=4, scale=(1.8, 1.0, 0.5))
    L.point_crystal((-0.5, 0.0, -0.78), 1.42, 0.33, blue, lean=rad(-32), seed=5, spin=0.45)
    L.point_crystal((0.5, 0.0, -0.78), 1.28, 0.32, pink, lean=rad(34), seed=9, spin=0.5)
    L.point_crystal((0.0, 0.12, -0.84), 2.2, 0.47, vio, lean=rad(2), seed=2, spin=0.42)
    L.point_crystal((-0.22, -0.46, -0.98), 0.78, 0.21, teal, lean=rad(-15), seed=12, spin=0.3)
    L.point_crystal((0.36, -0.42, -0.98), 0.62, 0.18, blue, lean=rad(21), seed=14, spin=0.3)
    L.point_crystal((-0.86, -0.18, -0.92), 0.56, 0.16, pink, lean=rad(-52), seed=18, spin=0.3)
    L.point_crystal((0.9, -0.14, -0.94), 0.5, 0.15, vio, lean=rad(56), seed=21, spin=0.3)
    for i, x in enumerate((-0.72, -0.05, 0.66)):
        L.ball((x, -0.72, -1.02 - (i % 2) * 0.08), 0.11, L.candy(('#7CF4FF', '#FFD24A', '#FF7AC0')[i], 0.7))


@icon((0.26, 0.26, 0.08))
def goals():
    red = enamel('#F0243A', 0.14)
    cream = L.candy('#FFF1D6', 0.14, 0.2)
    before = L.names()
    disc(1.1, 0.36, deep_gold(), bev=0.12)
    L.ring((0, -0.19, 0), 1.04, 0.11, gold())
    for i, r in enumerate((0.93, 0.68, 0.44, 0.21)):
        L.pillow(circle(r), 0.08, red if i % 2 == 0 else cream, y=-0.2 - i * 0.07, bulge=0.05, width=0.1,
                 step=0.06)
    for x, z in L.ngon(6, 1.05, rad(30)):
        L.ball((x, -0.27, z), 0.065, pale_gold())
    grouped(before, rad(16), 'Z')
    tip = Vector((0.02, -0.5, 0.0))
    d = Vector((0.62, -0.52, 0.6)).normalized()
    L.tube([tip, tip + d * 1.66], 0.085, wood(), smooth=False)
    L.tube([tip, tip + d * 0.22], 0.12, pale_gold(), smooth=False, taper=[0.2, 1.0])
    side = d.cross(Vector((0, 1, 0))).normalized()
    up = side.cross(d).normalized()
    feather = enamel('#12C8F0', 0.35)
    for s in (side, -side, up):
        a, b = tip + d * 1.08, tip + d * 1.72
        v = [a, b, b + s * 0.4 + d * 0.12, a + s * 0.4 + d * 0.12]
        v += [p + Vector((0, 0.06, 0)) for p in v]
        L.mesh(v, [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], feather,
               bev=0.025)
    burst(0.02, 0.0, 0.34, 0.1, 6, '#FFF2A0', -0.5, 1.2, rad(12))


@icon((0.2, 0.16, 0.11), (0.8, 0.7, 0.07), (0.84, 0.24, 0.05), glow=((60, 230, 200), 0.5))
def skills():
    """A skill crest: a teal enamel shield in gold, a big star on it and a chevron that says "up"."""
    def shield(k, cz=0.0):
        pts = curve((0, 1.16), ((0.36, 0.94), (0.72, 0.9), (1.06, 0.94)), ((1.14, 0.1), (0.9, -0.66), (0, -1.2)),
                    ((-0.9, -0.66), (-1.14, 0.1), (-1.06, 0.94)), ((-0.72, 0.9), (-0.36, 0.94), (0, 1.16)), steps=12)
        return [(x * k, z * k + cz) for x, z in pts]

    L.pillow(shield(1.08), 0.36, deep_gold(), bulge=0.08, width=0.14)
    L.pillow(shield(0.94), 0.14, gold(), y=-0.2, bulge=0.05, width=0.1)
    L.pillow(shield(0.79), 0.1, enamel('#0E9C92', 0.22), y=-0.3, bulge=0.14, width=0.34)
    L.pillow(L.star_pts(5, 0.7, 0.33, cz=0.2), 0.2, L.candy('#FFD83A', 0.5, 0.08, 0.35), y=-0.52, bulge=0.26,
             width=0.2, step=0.04)
    chevron = [(-0.5, -0.66), (0.0, -0.34), (0.5, -0.66), (0.5, -0.45), (0.0, -0.13), (-0.5, -0.45)]
    L.pillow(chevron, 0.14, L.candy('#5CF28C', 0.5, 0.1, 0.3), y=-0.55, bulge=0.1, width=0.08, step=0.03)
    for x, z in ((-0.8, 0.74), (0.8, 0.74), (0.0, -0.96)):
        L.ball((x, -0.34, z), 0.095, pale_gold())


@icon((0.2, 0.3, 0.1), (0.72, 0.72, 0.05))
def settings():
    """A steel cog with a jewel hub, and a small golden one meshed into it."""
    before = L.names()
    L.pillow(gear_pts(8, 1.14, 0.86, -0.22, 0.2), 0.4, L.silver('#9DB2F0', 0.22), bulge=0.1, width=0.12, crease=35)
    L.ring((-0.22, -0.32, 0.2), 0.6, 0.11, L.silver('#EEF3FF', 0.14))
    disc(0.46, 0.1, L.candy('#3A2478', 0.1), y=-0.3, x=-0.22, z=0.2, bev=0.03)
    L.ring((-0.22, -0.38, 0.2), 0.38, 0.08, gold())
    brilliant(-0.22, 0.2, 0.3, '#18B8FF', y=-0.42, frame=False, glow=0.6)
    L.pillow(gear_pts(7, 0.68, 0.49, 0.72, -0.72, 0.2), 0.28, gold(), y=-0.42, bulge=0.1, width=0.1, crease=35)
    L.ring((0.72, -0.66, -0.72), 0.25, 0.08, pale_gold())
    disc(0.17, 0.1, L.mat('#4A1E10', rough=0.5), y=-0.62, x=0.72, z=-0.72, bev=0.02)
    grouped(before, rad(-10), 'Z')


# ---------- rewards and states ----------


@icon((0.25, 0.24, 0.11), (0.7, 0.66, 0.07), size=192)
def chest():
    """Crimson and gold, lid thrown open on a heap of coins and jewels."""
    lac = L.grain(L.candy('#9A0C30', 0.1, 0.2), 7, 0.25)
    g, pale = gold(), pale_gold()
    before = L.names()
    L.box((0, 0, -0.66), (2.14, 1.2, 0.9), lac, bev=0.11)
    # the open lid, leaning back behind the heap: velvet inside, a thick gold rim
    arc = [(math.cos(rad(a)) * 1.11, 0.16 + math.sin(rad(a)) * 0.82) for a in range(180, -1, -9)]
    inner = L.names()
    L.extrude(arc, 0.3, lac, y=0.0, bev=0.08, smooth=True)
    L.pillow([(x * 0.86, 0.2 + (z - 0.16) * 0.78) for x, z in arc], 0.06, enamel('#5A0828', 0.08), y=-0.18,
             bulge=0.1, width=0.4)
    L.tube([(x, -0.2, z) for x, z in arc], 0.12, g)
    for a in (38, 90, 142):
        L.ball((math.cos(rad(a)) * 1.11, -0.32, 0.16 + math.sin(rad(a)) * 0.82), 0.09, pale)
    lid = L.objects_since(inner)
    L.turn(lid, rad(-16), pivot=(0, 0, 0.16), axis='X')
    L.transform_all(lid, Matrix.Translation((0, 0.56, 0.06)))
    # the treasure
    L.ball((0, 0.05, -0.3), 0.92, L.gold('#FFAE12', 0.34, 0.16), scale=(1.06, 0.52, 0.66))
    rnd = random.Random(7)
    for i in range(30):
        x = rnd.uniform(-0.88, 0.88)
        z = -0.12 + (1 - abs(x)) * rnd.uniform(0.05, 0.46)
        coin_at(x, rnd.uniform(-0.45, 0.2), z, rnd.uniform(0.17, 0.23), rad(rnd.uniform(-65, 15)),
                rad(rnd.uniform(-30, 30)))
    for x, z, s, c in [(-0.42, 0.34, 0.25, '#14D8F0'), (0.42, 0.26, 0.21, '#B84CFF'), (0.04, 0.6, 0.2, '#FF2E68'),
                       (-0.82, 0.02, 0.15, '#1EE07C')]:
        brilliant(x, z, s, c, y=-0.46, frame=False, glow=0.65)
    # gold furniture on the box
    for x in (-0.86, 0.86):
        L.box((x, -0.02, -0.66), (0.24, 1.28, 0.96), g, bev=0.05)
        for z in (-0.92, -0.62, -0.36):
            L.ball((x, -0.68, z), 0.07, pale)
    L.box((0, 0, -0.2), (2.28, 1.32, 0.2), g, bev=0.07)
    L.box((0, 0, -1.12), (2.28, 1.32, 0.18), g, bev=0.07)
    L.pillow([(-0.4, -0.08), (0.4, -0.08), (0.4, -0.6), (0, -0.92), (-0.4, -0.6)], 0.14, pale, y=-0.68, bulge=0.1,
             width=0.16)
    brilliant(0, -0.42, 0.21, '#2FD8F5', y=-0.86, frame=False)
    grouped(before, rad(-14), 'Z')


@icon((0.2, 0.42, 0.1), (0.82, 0.18, 0.08), (0.7, 0.72, 0.05), size=192, glow=((255, 210, 90), 0.7))
def gift():
    boxm = enamel('#0C8C84', 0.1)
    lid = enamel('#18B4A4', 0.14)
    rib = gold()
    before = L.names()
    L.box((0, 0, -0.66), (1.72, 1.14, 1.02), boxm, bev=0.13)
    L.box((0, -0.02, -0.66), (0.36, 1.24, 1.04), rib, bev=0.06)
    L.box((0, 0, -0.13), (1.6, 1.0, 0.06), L.candy('#FFF0A0', 2.0, 0.3, 0.0), bev=0.01)
    for x, z in [(-0.5, -0.48), (0.54, -0.82), (-0.5, -0.94), (0.54, -0.42)]:
        L.pillow(L.star_pts(4, 0.17, 0.06, cx=x, cz=z), 0.04, L.candy('#E4FFF8', 0.6), y=-0.6, bulge=0.04,
                 width=0.06, step=0.025)
    grouped(before, rad(-14), 'Z')
    for x, z, s, c in [(-0.62, 0.02, 0.19, '#14D8F0'), (0.02, 0.14, 0.23, '#FF3E82'), (0.64, 0.0, 0.17, '#1EE07C')]:
        shard_gem(x, z, s, c, y=-0.4, lean=-x * 0.5)
    before = L.names()  # the lid, tossed up
    L.box((0, 0, 0.5), (1.98, 1.32, 0.4), lid, bev=0.13)
    L.box((0, -0.02, 0.5), (0.38, 1.4, 0.45), rib, bev=0.07)
    for s in (-1, 1):
        loop = curve((0, 0.74), ((s * 0.16, 1.5), (s * 1.04, 1.56), (s * 0.92, 1.0)),
                     ((s * 0.84, 0.66), (s * 0.34, 0.66), (0, 0.74)), steps=12)
        L.tube([(x, -0.1, z) for x, z in loop], 0.135, rib, cyclic=True)
        L.tube([(s * 0.08, -0.6, 0.74), (s * 0.48, -0.82, 0.62), (s * 0.66, -0.8, 0.32)], 0.1, rib,
               taper=[1.0, 1.0, 0.7])
    L.ball((0, -0.16, 0.8), 0.24, rib)
    objs = grouped(before, rad(-14), 'Z')
    L.turn(objs, rad(13), pivot=(0, 0, 0.5), axis='Y')


@icon((0.76, 0.3, 0.08), (0.2, 0.74, 0.05))
def calendar():
    g = L.silver('#E2EBFF')
    for i in range(3):
        L.box((0.02 * (2 - i), 0.34 - i * 0.14, -0.14 - 0.06 * (2 - i)), (2.06, 0.14, 1.96),
              L.candy(('#C9A774', '#E6CFA2', '#FFF6E0')[i], 0.12, 0.3), bev=0.06)
    L.box((0, -0.02, 0.68), (2.2, 0.46, 0.6), enamel('#F0303E', 0.14), bev=0.18)
    for x in (-0.56, 0.56):
        L.ball((x, -0.27, 0.66), 0.14, L.mat('#3A0A18', rough=0.4))
        L.tube([(x, -0.26, 0.66), (x, -0.44, 0.94), (x, -0.26, 1.18), (x, 0.08, 1.2)], 0.11, g)
    L.pillow(L.star_pts(5, 0.74, 0.35, cx=0, cz=-0.38), 0.14, gold(), y=-0.2, bulge=0.26, width=0.22)
    L.pillow(L.star_pts(5, 0.42, 0.2, cx=0, cz=-0.38), 0.06, L.candy('#FFE45A', 0.6), y=-0.52, bulge=0.08,
             width=0.12)
    for i, x in enumerate((-0.76, -0.25, 0.25, 0.76)):
        for k, z in enumerate((0.14, -0.94)):
            done = (i + k * 4) < 3
            L.box((x, -0.1, z), (0.34, 0.12, 0.26), enamel('#22C85A' if done else '#8B5CF6', 0.22), bev=0.07)
    brilliant(0.86, -0.82, 0.36, '#14D8F0', y=-0.66, frame=True, glow=0.55)


@icon((0.24, 0.24, 0.11), (0.8, 0.7, 0.07))
def boost():
    disc(1.06, 0.36, gold(), bev=0.14)
    face = L.jewel('bf', '#081C8C', '#1B6CF5', '#6CD8FF', glow=0.36, cells=2.0, amount=0.25)
    L.cut(L.ngon(16, 0.88), 0.14, face, y=-0.2, table=0.72, seed=3, back=0.0)
    L.ring((0, -0.2, 0), 0.9, 0.07, pale_gold())
    for a in range(0, 360, 45):
        L.ball((math.cos(rad(a)) * 1.0, -0.2, math.sin(rad(a)) * 1.0), 0.075, pale_gold())
    bolt = [(0.3, 1.28), (-0.62, -0.1), (-0.1, -0.08), (-0.36, -1.28), (0.66, 0.2), (0.1, 0.2), (0.66, 1.28)]
    L.pillow(bolt, 0.24, deep_gold(), y=-0.46, bulge=0.06, width=0.1)
    for x, z, sz in [(-1.06, 0.82, 0.3), (1.08, -0.8, 0.24), (-0.96, -0.9, 0.15)]:
        burst(x, z, sz, sz * 0.24, 4, '#9CF6FF', -0.4, 1.6, rad(90))
    cx = sum(p[0] for p in bolt) / len(bolt)
    L.pillow([(cx + (x - cx) * 0.8, z * 0.87) for x, z in bolt], 0.1, L.candy('#FFE02E', 0.65, 0.08, 0.2), y=-0.64,
             bulge=0.16, width=0.18, step=0.035)


@icon((0.34, 0.6, 0.08), (0.8, 0.18, 0.06), glow=((255, 120, 30), 0.85), bounce=(255, 220, 90))
def fever():
    outer = curve((0.12, 1.36), ((0.2, 0.76), (0.56, 0.66), (0.72, 0.3)), ((0.86, 0.44), (0.9, 0.68), (0.84, 0.88)),
                  ((1.18, 0.48), (1.2, 0.0), (1.06, -0.36)), ((0.9, -0.94), (0.46, -1.18), (-0.02, -1.18)),
                  ((-0.58, -1.18), (-1.06, -0.82), (-1.06, -0.18)), ((-1.06, 0.3), (-0.86, 0.6), (-0.68, 0.94)),
                  ((-0.6, 0.56), (-0.52, 0.36), (-0.34, 0.26)), ((-0.56, 0.74), (-0.3, 1.1), (0.12, 1.36)))
    mid = curve((0.04, 0.68), ((0.1, 0.2), (0.7, 0.04), (0.7, -0.46)), ((0.7, -0.92), (0.38, -1.1), (0.0, -1.1)),
                ((-0.42, -1.1), (-0.72, -0.86), (-0.7, -0.46)), ((-0.68, -0.14), (-0.48, 0.0), (-0.38, 0.14)),
                ((-0.36, -0.08), (-0.26, -0.18), (-0.12, -0.2)), ((-0.32, 0.16), (-0.22, 0.48), (0.04, 0.68)))
    core = curve((0.0, 0.0), ((0.08, -0.32), (0.4, -0.44), (0.38, -0.72)), ((0.38, -0.96), (0.2, -1.04), (0, -1.04)),
                 ((-0.22, -1.04), (-0.4, -0.92), (-0.38, -0.68)), ((-0.36, -0.4), (-0.08, -0.32), (0.0, 0.0)))
    L.pillow(outer, 0.3, L.candy('#FF1E08', 0.5, 0.14), y=0.18, bulge=0.3, width=0.5)
    L.pillow(mid, 0.14, L.candy('#FF8A00', 0.8, 0.14), y=-0.24, bulge=0.26, width=0.42)
    L.pillow(core, 0.08, L.candy('#FFE850', 1.15, 0.14), y=-0.54, bulge=0.2, width=0.28)
    for x, z, s in [(-1.02, 0.86, 0.1), (0.62, 1.12, 0.085), (1.2, -0.72, 0.07)]:
        L.cut([(x, z + s * 1.5), (x + s, z), (x, z - s), (x - s, z)], s, L.candy('#FFC02E', 1.4), y=-0.1, table=0.4,
              seed=2)


@icon((0.24, 0.58, 0.09), (0.7, 0.14, 0.07))
def lock():
    L.tube([(-0.58, 0, 0.0), (-0.58, 0, 0.56), (-0.41, 0, 0.98), (0, 0, 1.16), (0.41, 0, 0.98), (0.58, 0, 0.56),
            (0.58, 0, 0.0)], 0.19, steel())
    for x in (-0.58, 0.58):
        L.ring((x, 0, 0.36), 0.22, 0.07, gold(), rot=(0, 0, 0))
    body = curve((0, 0.34), ((0.6, 0.34), (0.98, 0.34), (1.0, 0.04)), ((1.08, -0.56), (0.86, -1.2), (0, -1.26)),
                 ((-0.86, -1.2), (-1.08, -0.56), (-1.0, 0.04)), ((-0.98, 0.34), (-0.6, 0.34), (0, 0.34)))
    L.pillow(body, 0.42, L.gold('#FFB41E', 0.2, 0.07), bulge=0.18, width=0.3)
    L.ring((0, -0.4, -0.46), 0.5, 0.09, pale_gold())
    disc(0.45, 0.1, L.jewel('lk', '#2A0E66', '#6A2FD0', '#B48CFF', glow=0.3), y=-0.4, z=-0.46, seg=24)
    hole = L.candy('#FFF0B0', 0.8)
    disc(0.16, 0.1, hole, y=-0.47, z=-0.36)
    L.extrude([(-0.07, -0.4), (0.07, -0.4), (0.13, -0.74), (-0.13, -0.74)], 0.1, hole, y=-0.47, bev=0.02)
    for x, z in [(-0.72, 0.06), (0.72, 0.06), (-0.58, -0.94), (0.58, -0.94)]:
        L.ball((x, -0.38, z), 0.085, pale_gold())


@icon((0.76, 0.22, 0.1), bounce=(255, 240, 140))
def check():
    path = [(-0.86, -0.02), (-0.28, -0.56), (0.9, 0.62)]
    L.pillow(L.stroke(path, 0.8), 0.24, L.candy('#FFF8E4', 0.3, 0.2), y=0.12, bulge=0.1, width=0.14)
    L.pillow(L.stroke(path, 0.54), 0.14, enamel('#12C446', 0.22), y=-0.14, bulge=0.24, width=0.27, step=0.035)
    L.tube([(-0.82, -0.44, 0.06), (-0.3, -0.45, -0.42), (0.78, -0.44, 0.62)], 0.045, L.candy('#D4FFC0', 1.0),
           smooth=False, taper=[0.4, 1.0, 0.4])


@icon((0.3, 0.32, 0.11), (0.74, 0.68, 0.06))
def star():
    L.pillow(L.star_pts(5, 1.28, 0.66), 0.28, L.gold('#FF9E0C', 0.2, 0.09), bulge=0.12, width=0.14)
    face = L.jewel('sf', '#C25A00', '#FFB400', '#FFE96C', glow=0.36, metal=0.7, rough=0.1, cells=0.01, amount=0.0)

    def tone(k, c):
        a = math.atan2(c.z, c.x) - math.pi / 2
        return 0.86 if int(math.floor(a / (math.pi / 5))) % 2 else 0.5

    pts = L.star_pts(5, 1.02, 0.52)
    verts = [(x, -0.26, z) for x, z in pts] + [(0, -0.72, 0), (0, -0.2, 0)]
    faces = []
    for i in range(10):
        j = (i + 1) % 10
        faces += [[i, j, 10], [j, i, 11]]
    L.mesh(verts, faces, face, bev=0.022, bev_seg=1, seed=1, tone=tone)
    for x, z in L.star_pts(5, 1.12, 0.52)[::2]:
        L.ball((x, -0.22, z), 0.07, pale_gold())


@icon((0.2, 0.24, 0.11), (0.78, 0.18, 0.07))
def mastery_star():
    """A five-point star in a laurel, with a cyan heart: the mark past the level cap."""
    leaf = L.gold('#FFC93C', 0.2, 0.1)
    for s in (-1, 1):
        L.tube([(s * math.cos(rad(a)) * 1.13, 0.24, math.sin(rad(a)) * 1.13) for a in range(-88, 52, 20)], 0.06,
               deep_gold())
        for i in range(5):
            a = rad(-78 + i * 30)
            x, z = s * math.cos(a) * 1.14, math.sin(a) * 1.14
            along = a + rad(62)
            lean = along if s > 0 else math.pi - along
            c, sn = math.cos(lean), math.sin(lean)
            pts = [(t * 0.24, math.sin((t + 1) / 2 * math.pi) * 0.14) for t in (-1, -0.6, -0.2, 0.2, 0.6, 1)]
            pts += [(px, -pz) for px, pz in reversed(pts[1:-1])]
            L.pillow([(x + px * c - pz * sn, z + px * sn + pz * c) for px, pz in pts], 0.1, leaf, y=0.2, bulge=0.1,
                     width=0.12, step=0.04)
    L.pillow(L.star_pts(5, 1.04, 0.5, cz=0.06), 0.22, pale_gold(), bulge=0.14, width=0.18)
    L.pillow(L.star_pts(5, 0.74, 0.36, cz=0.06), 0.08, enamel('#6A2FE0', 0.25), y=-0.26, bulge=0.12, width=0.18)
    L.ring((0, -0.42, 0.06), 0.3, 0.07, gold())
    brilliant(0, 0.06, 0.27, '#20E8FF', y=-0.48, frame=False, glow=0.8)


def crystal_star(tier):
    frame = (L.gold('#C8682C', 0.27, 0.06), L.silver('#E4EEFF', 0.18), gold())[tier - 1]
    face = (('#A64A16', '#E8894A', '#FFC99A'), ('#5C6C9C', '#AFC0E4', '#F4F8FF'), ('#C25A00', '#FFB400', '#FFF08A'))[tier - 1]
    m = L.jewel('cs%d' % tier, *face, glow=0.36, metal=0.6, rough=0.1, cells=0.01, amount=0.0)
    L.pillow(L.star_pts(5, 1.3, 0.72), 0.28, frame, bulge=0.14, width=0.18)

    def tone(k, c):
        a = math.atan2(c.z, c.x) - math.pi / 2
        return 0.88 if int(math.floor(a / (math.pi / 5))) % 2 else 0.42

    pts = L.star_pts(5, 0.92, 0.5)
    verts = [(x, -0.28, z) for x, z in pts] + [(0, -0.7, 0), (0, -0.2, 0)]
    faces = []
    for i in range(10):
        j = (i + 1) % 10
        faces += [[i, j, 10], [j, i, 11]]
    L.mesh(verts, faces, m, bev=0.022, bev_seg=1, seed=tier, tone=tone)
    if tier == 3:
        brilliant(0, 0, 0.24, '#FF2E68', y=-0.7, frame=True)


@icon((0.28, 0.3, 0.09), name='cstar-1', size=96, line=4.2)
def cstar1():
    crystal_star(1)


@icon((0.28, 0.3, 0.12), name='cstar-2', size=96, line=4.2)
def cstar2():
    crystal_star(2)


@icon((0.28, 0.3, 0.13), (0.76, 0.66, 0.08), name='cstar-3', size=96, line=4.2)
def cstar3():
    crystal_star(3)


@icon((0.28, 0.24, 0.09))
def streak():
    """Rising combo chevrons under a spark."""
    cols = [('#FF1E52', 0.3), ('#FF8200', 0.4), ('#FFD21E', 0.55)]
    for i, (col, g) in enumerate(cols):
        z = -0.92 + i * 0.66
        w = 1.14 - i * 0.14
        pts = [(-w, z - 0.3), (0, z + 0.36), (w, z - 0.3), (w, z + 0.12), (0, z + 0.8), (-w, z + 0.12)]
        L.pillow(pts, 0.24, L.candy(col, g, 0.1, 0.25), y=-i * 0.16, bulge=0.18, width=0.2)
    flame = curve((0.06, 1.62), ((0.14, 1.2), (0.62, 1.04), (0.56, 0.6)), ((0.5, 0.2), (-0.5, 0.2), (-0.56, 0.6)),
                  ((-0.6, 0.9), (-0.4, 1.06), (-0.3, 1.24)), ((-0.24, 0.96), (-0.08, 0.98), (-0.1, 1.06)),
                  ((-0.16, 1.3), (-0.08, 1.5), (0.06, 1.62)), steps=10)
    L.pillow(flame, 0.2, L.candy('#FF3A06', 0.6, 0.14), y=-0.56, bulge=0.2, width=0.3)
    L.pillow([(x * 0.6, 0.38 + (z - 0.3) * 0.62) for x, z in flame], 0.1, L.candy('#FFD21E', 1.0), y=-0.86,
             bulge=0.14, width=0.22, step=0.035)
    for x, z, sz in [(-0.92, 0.9, 0.22), (0.96, 1.1, 0.18)]:
        burst(x, z, sz, sz * 0.26, 4, '#FFFFFF', -0.3, 1.4, rad(90))


@icon((0.26, 0.2, 0.11), (0.72, 0.5, 0.06), size=192)
def trophy():
    g = L.gold('#FFB81E', 0.16, 0.08)
    pale = pale_gold()
    L.lathe([(0, -0.34), (0.18, -0.32), (0.52, -0.08), (0.72, 0.34), (0.8, 0.88), (0.9, 1.02), (0.8, 1.08),
             (0.68, 0.92), (0.0, 0.84)], g)
    L.ring((0, 0, 1.02), 0.85, 0.085, pale, rot=(0, 0, 0))
    L.ring((0, 0, 0.12), 0.65, 0.055, pale, rot=(0, 0, 0))
    for s in (-1, 1):
        L.tube([(s * 0.72, 0, 0.9), (s * 1.24, 0, 0.92), (s * 1.24, 0, 0.36), (s * 0.82, 0, 0.1),
                (s * 0.48, 0, 0.02)], 0.115, g)
        L.ball((s * 1.14, 0, 0.98), 0.14, pale)
    L.lathe([(0, -0.82), (0.38, -0.8), (0.3, -0.68), (0.14, -0.6), (0.11, -0.4), (0.22, -0.33), (0, -0.3)], g)
    base = enamel('#6326C8', 0.1)
    L.lathe([(0, -1.26), (0.74, -1.26), (0.74, -1.12), (0.6, -1.08), (0.56, -0.82), (0, -0.82)], base, seg=8)
    L.ring((0, 0, -1.12), 0.72, 0.045, pale, rot=(0, 0, 0))
    L.box((0, -0.6, -0.98), (0.62, 0.12, 0.2), pale, bev=0.05)
    L.ring((0, -0.78, 0.48), 0.29, 0.06, pale)
    brilliant(0, 0.48, 0.27, '#F0204E', y=-0.82, frame=False)
    for x, z, s in [(-0.34, 1.16, 0.2), (0.3, 1.14, 0.17), (0.0, 1.28, 0.25)]:
        shard_gem(x, z, s, '#22D8FF' if x else '#B44CFF', y=-0.1, lean=-x * 0.6)


@icon((0.22, 0.34, 0.09), (0.78, 0.26, 0.07))
def crown():
    g = L.gold('#FFBA22', 0.17, 0.08)
    L.ball((0, 0.34, -0.06), 0.98, L.candy('#B80C38', 0.14, 0.4), scale=(1.02, 0.55, 0.92))
    pts = [(-1.02, -0.52), (1.02, -0.52), (1.28, 0.66), (0.56, 0.08), (0.0, 1.02), (-0.56, 0.08), (-1.28, 0.66)]
    L.pillow(pts, 0.3, g, y=-0.14, bulge=0.14, width=0.2)
    L.box((0, -0.14, -0.68), (2.24, 0.66, 0.4), deep_gold(), bev=0.14)
    for z in (-0.5, -0.9):
        L.tube([(-1.1, -0.42, z), (0, -0.55, z), (1.1, -0.42, z)], 0.065, pale_gold())
    for x, z, s in [(-1.3, 0.76, 0.19), (0.0, 1.14, 0.22), (1.3, 0.76, 0.19)]:
        L.ball((x, -0.16, z), s, pale_gold())
    brilliant(0, -0.08, 0.28, '#F0103C', y=-0.56)
    for x, c in [(-0.7, '#1E9BFF'), (0.0, '#B44CFF'), (0.7, '#10D890')]:
        brilliant(x, -0.7, 0.14, c, y=-0.54, n=6, frame=False)


@icon((0.74, 0.22, 0.09), (0.2, 0.2, 0.06), bounce=(190, 140, 255), glow=((255, 200, 90), 0.4))
def moon():
    outer = [(math.cos(rad(a)) * 1.16, math.sin(rad(a)) * 1.16) for a in range(58, 323, 6)]
    a0, a1 = Vector(outer[0]), Vector(outer[-1])
    cx = 0.56
    r0, r1 = a0 - Vector((cx, 0.06)), a1 - Vector((cx, 0.06))
    t0, t1 = math.atan2(r0.y, r0.x), math.atan2(r1.y, r1.x)
    if t1 > 0:
        t1 -= TAU
    if t0 < 0:
        t0 += TAU
    inner = []
    for i in range(1, 24):
        t = i / 24
        ang = (t1 + TAU) + (t0 - (t1 + TAU)) * t
        rr = r1.length + (r0.length - r1.length) * t
        inner.append((cx + math.cos(ang) * rr, 0.06 + math.sin(ang) * rr))
    before = L.names()
    L.pillow(outer + inner, 0.24, L.gold('#FFC431', 0.26, 0.16), bulge=0.28, width=0.34)
    crater = L.gold('#E88E10', 0.3, 0.08)
    for x, z, r in [(-0.72, -0.34, 0.15), (-0.62, 0.42, 0.1), (-0.3, -0.74, 0.09)]:
        L.ball((x, -0.34, z), r, crater, scale=(1, 0.3, 1))
    grouped(before, rad(16))
    L.pillow(L.star_pts(5, 0.42, 0.19, cx=0.66, cz=0.32), 0.1, L.candy('#FFFBE0', 0.75), y=-0.1, bulge=0.12,
             width=0.12, step=0.03)
    for x, z, s in [(0.34, -0.3, 0.19), (1.02, -0.18, 0.12)]:
        burst(x, z, s, s * 0.26, 4, '#BFF4FF', -0.2, 1.3, rad(90))


@icon((0.2, 0.22, 0.1), (0.84, 0.62, 0.05))
def workshop():
    wall = L.grain(L.candy('#FFE4B0', 0.1, 0.4), 16, 0.2)
    roof = enamel('#E82A36', 0.1)
    g = gold()
    L.box((0.58, 0.1, 0.62), (0.3, 0.4, 0.72), L.candy('#A8603C', 0.08, 0.5), bev=0.04)
    L.box((0.58, 0.1, 1.0), (0.4, 0.5, 0.14), g, bev=0.04)
    for x, z, r in [(0.66, 1.3, 0.17), (0.9, 1.46, 0.13)]:
        L.ball((x, 0.1, z), r, L.candy('#F4EEFF', 0.45, 0.6))
    L.box((0, 0, -0.56), (1.86, 0.92, 1.16), wall, bev=0.07)
    L.pillow([(-1.34, -0.06), (0, 1.14), (1.34, -0.06), (1.2, -0.18), (0, 0.84), (-1.2, -0.18)], 1.1, roof,
             bulge=0.1, width=0.1)
    L.extrude([(-1.16, -0.1), (0, 0.88), (1.16, -0.1)], 0.8, wall, y=0.04, bev=0.02)
    for s in (-1, 1):
        L.tube([(s * 1.32, -0.62, -0.08), (0, -0.62, 1.12)], 0.075, g, smooth=False)
    L.ball((0, -0.62, 1.16), 0.13, pale_gold())
    door = [(-0.3, -1.14), (0.3, -1.14), (0.3, -0.54), (0.22, -0.36), (0, -0.27), (-0.22, -0.36), (-0.3, -0.54)]
    L.pillow(door, 0.1, wood(), y=-0.49, bulge=0.07, width=0.12)
    L.tube([(x, -0.54, z) for x, z in door[1:]] + [(-0.3, -0.54, -1.14)], 0.045, g, smooth=False)
    L.ball((0.15, -0.63, -0.74), 0.065, pale_gold())
    pane = L.mat('#A8F8FF', emit='#4AD8FF', emit_strength=1.3, rough=0.15)
    for x in (-0.61, 0.61):
        L.box((x, -0.48, -0.46), (0.42, 0.1, 0.46), g, bev=0.04)
        L.box((x, -0.53, -0.46), (0.3, 0.06, 0.34), pane, bev=0.02)
        L.box((x, -0.57, -0.46), (0.045, 0.04, 0.34), g, bev=0.01)
    L.ring((0, -0.66, 0.4), 0.21, 0.055, pale_gold())
    brilliant(0, 0.4, 0.2, '#19C8E8', y=-0.68, frame=False)
    vio, blue, pink, _ = crystal_mats()
    L.point_crystal((-0.98, -0.5, -1.18), 0.66, 0.16, pink, lean=rad(-18), seed=4)
    L.point_crystal((-0.76, -0.56, -1.18), 0.4, 0.11, vio, lean=rad(16), seed=6)
    L.point_crystal((1.0, -0.5, -1.18), 0.52, 0.14, blue, lean=rad(20), seed=8)


@icon((0.62, 0.3, 0.1), (0.3, 0.76, 0.05), glow=((170, 90, 255), 0.55))
def geode():
    shell = stone('gs', '#54402F', '#BBA48C')
    rnd = random.Random(4)
    outline = []
    for i in range(18):
        a = i / 18 * TAU
        r = 1.14 * rnd.uniform(0.9, 1.08)
        outline.append((math.cos(a) * r, math.sin(a) * r * 0.94))
    before = L.names()
    L.extrude(outline, 0.7, shell, y=0.1, bev=0.17)
    L.rock((0, 0.34, 0), 1.04, shell, seed=9, rough=0.15, scale=(1.03, 0.6, 0.96))

    def scaled(k):
        return [(x * k, z * k) for x, z in outline]

    for k, y, col in ((0.84, -0.27, '#FFF3DC'), (0.76, -0.30, '#6AD8F0'), (0.71, -0.33, '#FFF3DC'),
                      (0.66, -0.36, '#20084A')):
        L.extrude(scaled(k), 0.08, L.candy(col, 0.16, 0.25, 0.0), y=y, bev=0.025)
    L.ball((0, -0.36, -0.05), 0.42, L.candy('#C45CFF', 1.6), scale=(1, 0.18, 0.95))
    m = L.jewel('gv', '#3A0C8C', '#A23CF5', '#EAB4FF', glow=0.5, cells=3.0)
    for i in range(12):
        a = i / 12 * TAU
        base = (math.cos(a) * 0.74, -0.45, math.sin(a) * 0.68)
        ln = rnd.uniform(0.4, 0.62)
        L.point_crystal(base, ln, ln * 0.36, m, lean=math.atan2(-math.cos(a), -math.sin(a)), seed=i)
    hot = L.jewel('gp', '#8A0A60', '#FF4DB0', '#FFD0EC', glow=0.6)
    for x, z, ln, lean in [(0.0, -0.34, 0.74, 0.0), (-0.22, -0.26, 0.5, -0.6), (0.24, -0.28, 0.46, 0.66)]:
        L.point_crystal((x, -0.6, z), ln, ln * 0.3, hot, lean=lean, seed=int(ln * 99))
    grouped(before, rad(-12), 'Z')


@icon((0.66, 0.5, 0.15), (0.22, 0.18, 0.07), glow=((255, 180, 60), 0.6))
def crack():
    """The hammer lands, the rock splits and light pours out."""
    shell = stone('rk', '#54402F', '#BFA88E')
    rnd = random.Random(11)
    seam = [(0.0, -0.06), (-0.16, -0.34), (0.08, -0.56), (-0.1, -0.84), (0.0, -1.16)]
    for s in (-1, 1):
        half = list(seam)
        half += [(s * math.sin(rad(a)) * 0.94, -0.6 - math.cos(rad(a)) * 0.6 * rnd.uniform(0.92, 1.08))
                 for a in range(20, 176, 22)]
        before = L.names()
        L.pillow(half, 0.34, shell, y=0.0, bulge=0.22, width=0.26, crease=30)
        for i in range(4):
            x, z = seam[i]
            L.point_crystal((x + s * 0.06, -0.36, z - 0.06), 0.36, 0.11, L.gemmat('#C040FF', glow=0.8),
                            lean=-s * rad(70 + i * 6), seed=i)
        objs = L.objects_since(before)
        L.turn(objs, s * rad(17), pivot=(0, 0, -1.16))
        L.transform_all(objs, Matrix.Translation((s * 0.06, 0, 0)))
    burst(0, -0.18, 0.92, 0.26, 9, '#FFB21E', 0.2, 1.2, rad(5))
    burst(0, -0.18, 0.56, 0.2, 9, '#FFF6B0', -0.1, 1.8, rad(25))
    group = hammer(steel(), gold(), wood(), length=1.8, head_w=0.96, head_h=0.64,
                   jewel=L.gemmat('#19C8E8', glow=0.5))
    L.turn(group, rad(132))
    L.transform_all(group, Matrix.Translation((0.56, -0.5, 0.54)))
    for x, z, s, c in [(-0.78, 0.36, 0.2, '#B44CFF'), (-1.08, -0.12, 0.13, '#1EC8FF'), (-0.36, 0.72, 0.13, '#FF4D9A')]:
        shard_gem(x, z, s, c, y=-0.5, lean=rad(30))


# ---------- skills ----------


@icon((0.26, 0.22, 0.09), name='skill-steady')
def skill_steady():
    """A timing dial with a wide golden zone."""
    disc(1.14, 0.3, gold(), bev=0.13)
    disc(0.94, 0.08, L.candy('#2A1650', 0.1, 0.2), y=-0.18, bev=0.02)
    L.ring((0, -0.2, 0), 0.96, 0.07, pale_gold())

    def wedge(a0, a1, color, glow, y, r=0.84):
        L.pillow([(0, -0.16)] + arc_pts(r, a0, a1, 18, 0, -0.16), 0.06, L.candy(color, glow, 0.12), y=y, bulge=0.06,
                 width=0.1)

    wedge(2, 178, '#F0303C', 0.2, -0.23)
    wedge(32, 148, '#17C84E', 0.28, -0.28)
    wedge(66, 114, '#FFDE1E', 0.75, -0.33)
    needle = [(-0.11, -0.16), (0.0, 0.78), (0.11, -0.16), (0.0, -0.4)]
    L.pillow(needle, 0.06, L.candy('#FFFFFF', 0.4), y=-0.46, bulge=0.1, width=0.09, step=0.03)
    disc(0.21, 0.14, gold(), y=-0.5, z=-0.16)
    brilliant(0, -0.16, 0.13, '#19C8E8', y=-0.58, frame=False)
    for x in (-0.5, 0.0, 0.5):
        L.ball((x, -0.24, -0.66), 0.09, pale_gold())


@icon((0.25, 0.3, 0.09), (0.8, 0.24, 0.1), name='skill-heavy', bounce=(255, 170, 90))
def skill_heavy():
    """A heavy anvil throwing sparks."""
    iron = L.silver('#6E7CB4', 0.24)
    lit = L.silver('#C4D0F4', 0.18)
    body = [(-1.34, 0.16), (-0.66, 0.2), (0.96, 0.2), (0.96, -0.1), (0.5, -0.22), (0.34, -0.52), (0.62, -0.84),
            (0.82, -0.9), (0.82, -1.14), (-0.66, -1.14), (-0.66, -0.9), (-0.44, -0.84), (-0.2, -0.52),
            (-0.34, -0.22), (-0.84, -0.14)]
    L.pillow(body, 0.6, iron, bulge=0.12, width=0.14)
    L.box((0.14, -0.02, 0.3), (1.76, 0.8, 0.2), lit, bev=0.07)
    L.box((0.08, -0.4, -1.04), (1.3, 0.12, 0.1), gold(), bev=0.03)
    burst(0.14, 0.54, 0.74, 0.18, 8, '#FF8A10', 0.1, 1.2, rad(0))
    burst(0.14, 0.54, 0.46, 0.14, 8, '#FFF08A', -0.3, 1.8, rad(22))
    for x, z, s in [(-0.82, 0.96, 0.13), (1.14, 0.84, 0.11), (-0.24, 1.26, 0.09), (0.7, 1.28, 0.08)]:
        shard_gem(x, z, s, '#FFB400', y=-0.2, lean=-x * 0.8, glow=1.0)
    brilliant(0.08, -0.56, 0.17, '#FF3020', y=-0.5, frame=True)


@icon((0.22, 0.2, 0.09), (0.8, 0.76, 0.08), name='skill-combo')
def skill_combo():
    """Two locked chain links, alight."""
    def link(cx, cz, angle, mat_, y):
        c, s = math.cos(angle), math.sin(angle)
        pts = []
        for i in range(28):
            a = i / 28 * TAU
            px = math.cos(a) * 0.4 + (0.34 if math.cos(a) > 0 else -0.34)
            pz = math.sin(a) * 0.4
            pts.append((cx + px * c - pz * s, y, cz + px * s + pz * c))
        L.tube(pts, 0.17, mat_, cyclic=True)

    burst(0, 0, 1.3, 0.62, 10, '#7A2CE8', 0.5, 0.5, rad(9))
    link(-0.36, -0.36, rad(45), gold(), 0.04)
    link(0.36, 0.36, rad(45), L.gold('#FF6A2A', 0.18, 0.14), -0.14)
    burst(0.02, 0.0, 0.34, 0.08, 4, '#FFFFFF', -0.5, 1.6, rad(90))
    for x, z, s in [(-0.76, 0.72, 0.17), (0.82, -0.66, 0.15)]:
        burst(x, z, s, s * 0.28, 4, '#FFE86A', -0.2, 1.6, rad(90))


@icon((0.7, 0.3, 0.09), name='skill-keen', glow=((255, 190, 60), 0.6))
def skill_keen():
    """A golden eye with a jewel for an iris."""
    almond = curve((-1.34, 0), ((-0.66, 0.92), (0.66, 0.92), (1.34, 0)), ((0.66, -0.92), (-0.66, -0.92), (-1.34, 0)),
                   steps=22)
    L.pillow(almond, 0.26, gold(), y=0.08, bulge=0.1, width=0.14)
    L.pillow([(x * 0.8, z * 0.74) for x, z in almond], 0.08, L.candy('#FFF8EC', 0.35, 0.15), y=-0.12, bulge=0.16,
             width=0.4)
    L.ring((0, -0.34, 0), 0.47, 0.085, deep_gold())
    L.cut(L.ngon(12, 0.45), 0.24, L.gemmat('#10A8F0', glow=0.6), y=-0.34, table=0.55, seed=5)
    L.ball((0, -0.58, 0), 0.19, L.candy('#12082C', 0.0, 0.05), scale=(1, 0.4, 1))
    L.ball((-0.13, -0.68, 0.13), 0.09, L.candy('#FFFFFF', 1.6), scale=(1, 0.5, 1))
    for a, ln in [(90, 0.36), (58, 0.3), (122, 0.3)]:
        d = (math.cos(rad(a)), math.sin(rad(a)))
        L.tube([(d[0] * 0.82, 0, d[1] * 0.72), (d[0] * (0.82 + ln), 0, d[1] * (0.72 + ln))], 0.09, gold(),
               smooth=False, taper=[1.0, 0.6])


@icon((0.3, 0.26, 0.1), name='skill-appraiser')
def skill_appraiser():
    """A jeweller's glass over a crystal."""
    vio, blue, pink, _ = crystal_mats()
    L.point_crystal((0.5, 0.5, -1.0), 1.7, 0.34, pink, lean=rad(30), seed=4)
    L.point_crystal((0.72, 0.4, -1.0), 0.9, 0.24, vio, lean=rad(62), seed=7)
    cx, cz, r = -0.18, 0.24, 0.84
    L.tube([(cx + 0.55, -0.2, cz - 0.55), (cx + 1.2, -0.2, cz - 1.2)], 0.19, wood(), smooth=False)
    L.ball((cx + 1.24, -0.2, cz - 1.24), 0.22, gold())
    L.ring((cx + 0.66, -0.2, cz - 0.66), 0.2, 0.08, gold(), rot=(0, rad(45), 0))
    disc(r - 0.06, 0.06, L.jewel('lens', '#0A3C90', '#2EA8F0', '#B8F4FF', glow=0.4, cells=1.2, amount=0.2), y=-0.16,
         x=cx, z=cz)
    shard_gem(cx + 0.04, cz - 0.02, 0.5, '#B840FF', y=-0.22, glow=0.75)
    L.ring((cx, -0.24, cz), r, 0.15, gold())
    L.ring((cx, -0.34, cz), r - 0.12, 0.045, pale_gold())
    L.tube([(cx + math.cos(rad(a)) * r * 0.66, -0.56, cz + math.sin(rad(a)) * r * 0.66) for a in (108, 138, 168)],
           0.055, L.candy('#FFFFFF', 1.4), taper=[0.2, 1.0, 0.2])


@icon((0.2, 0.2, 0.09), (0.7, 0.66, 0.07), name='skill-hunter')
def skill_hunter():
    """A jewelled treasure key."""
    g = gold()
    before = L.names()
    L.ring((0, 0, 0.72), 0.5, 0.17, g)
    for a in (90, 210, 330):
        L.ball((math.cos(rad(a)) * 0.68, 0, 0.72 + math.sin(rad(a)) * 0.68), 0.17, pale_gold())
    L.ring((0, -0.1, 0.72), 0.3, 0.07, pale_gold())
    brilliant(0, 0.72, 0.29, '#F0204E', y=-0.12, frame=False, glow=0.6)
    L.tube([(0, 0, 0.24), (0, 0, -1.22)], 0.15, g, smooth=False)
    for z in (0.14, -0.06):
        L.ring((0, 0, z), 0.18, 0.07, pale_gold(), rot=(0, 0, 0))
    L.box((0.34, 0, -0.8), (0.52, 0.22, 0.2), g, bev=0.05)
    L.box((0.42, 0, -1.14), (0.68, 0.22, 0.24), g, bev=0.05)
    L.ball((0, 0, -1.28), 0.18, pale_gold())
    grouped(before, rad(42))
    for x, z, s in [(0.72, 0.6, 0.2), (-0.86, 0.04, 0.13)]:
        burst(x, z, s, s * 0.26, 4, '#FFF6B0', -0.3, 1.6, rad(90))


@icon((0.5, 0.14, 0.11), (0.82, 0.36, 0.06), name='skill-scholar', glow=((120, 190, 255), 0.6))
def skill_scholar():
    """An open book, a star rising from it."""
    cover = enamel('#2A55D8', 0.12)
    page = L.candy('#FFF4DA', 0.22, 0.35, 0.0)
    for s in (-1, 1):
        base = curve((0, -0.62), ((s * 0.4, -0.3), (s * 0.9, -0.34), (s * 1.36, -0.46)),
                     ((s * 1.36, -0.7), (s * 1.36, -0.9), (s * 1.34, -1.06)),
                     ((s * 0.9, -0.94), (s * 0.4, -0.92), (0, -1.18)), ((0, -1.0), (0, -0.8), (0, -0.62)), steps=10)
        L.pillow(base, 0.3, cover, y=0.14, bulge=0.06, width=0.1)
        leaf = curve((0, -0.44), ((s * 0.36, -0.06), (s * 0.86, -0.1), (s * 1.24, -0.28)),
                     ((s * 1.24, -0.5), (s * 1.24, -0.66), (s * 1.24, -0.86)),
                     ((s * 0.86, -0.72), (s * 0.36, -0.72), (0, -1.0)), ((0, -0.8), (0, -0.6), (0, -0.44)), steps=10)
        L.pillow(leaf, 0.16, page, y=-0.14, bulge=0.1, width=0.2)
        for i in range(3):
            z = -0.36 - i * 0.15
            L.tube([(s * 0.24, -0.34, z - 0.06), (s * 0.62, -0.36, z + 0.06), (s * 1.04, -0.34, z - 0.02)], 0.024,
                   L.mat('#8A6AB0', rough=0.5))
    L.tube([(0, -0.3, -0.48), (0, -0.3, -1.16)], 0.06, gold(), smooth=False)
    L.pillow(L.star_pts(5, 0.66, 0.31, cz=0.52), 0.16, gold(), y=-0.1, bulge=0.2, width=0.18)
    L.pillow(L.star_pts(5, 0.38, 0.18, cz=0.52), 0.06, L.candy('#FFF07A', 0.9), y=-0.4, bulge=0.08, width=0.1,
             step=0.03)
    for x, z, s in [(-0.82, 0.28, 0.17), (0.86, 0.74, 0.19), (-0.56, 1.04, 0.12)]:
        burst(x, z, s, s * 0.26, 4, '#BFF4FF', -0.1, 1.6, rad(90))


@icon((0.3, 0.34, 0.1), name='skill-fever', glow=((255, 100, 40), 0.85), bounce=(255, 200, 80))
def skill_fever():
    """A heart set in flame."""
    flame = curve((0.06, 1.34), ((0.24, 0.9), (0.66, 0.84), (0.72, 0.5)), ((0.94, 0.62), (1.02, 0.86), (0.98, 1.02)),
                  ((1.32, 0.6), (1.4, -0.3), (0.82, -0.86)), ((0.34, -1.24), (-0.34, -1.24), (-0.82, -0.86)),
                  ((-1.4, -0.3), (-1.32, 0.6), (-0.9, 1.06)), ((-0.9, 0.82), (-0.78, 0.6), (-0.62, 0.52)),
                  ((-0.68, 0.96), (-0.24, 0.98), (0.06, 1.34)))
    L.pillow(flame, 0.24, L.candy('#FF5A06', 0.65, 0.16), y=0.3, bulge=0.22, width=0.4)
    L.pillow([(x * 0.76, z * 0.76 - 0.12) for x, z in flame], 0.1, L.candy('#FFC218', 0.9), y=0.02, bulge=0.16,
             width=0.34)
    L.pillow(heart_pts(1.5, 0, -1.02), 0.24, enamel('#E80C3C', 0.24), y=-0.24, bulge=0.36, width=0.46)
    L.tube([(x, -0.68, z) for x, z in [(-0.52, -0.02), (-0.44, 0.2), (-0.24, 0.26)]], 0.075,
           L.candy('#FFD8E4', 0.9), taper=[0.3, 1.0, 0.4])


@icon((0.24, 0.3, 0.09), name='skill-trainer')
def skill_trainer():
    """Pip's gear head with a rising arrow: helpers that work faster."""
    shell = L.gold('#FFB82A', 0.2, 0.09)
    before = L.names()
    L.extrude(gear_pts(9, 1.0, 0.8), 0.32, L.gold('#E4881A', 0.26, 0.06), y=0.2, bev=0.08)
    L.ball((0, 0.05, 0), 0.8, shell, scale=(1.02, 0.7, 0.96))
    L.ball((0, -0.3, -0.06), 0.62, L.candy('#FFF0D6', 0.2, 0.25, 0.0), scale=(1.06, 0.55, 0.9))
    L.ring((0, -0.5, -0.06), 0.62, 0.07, pale_gold())
    ink = L.candy('#1B1030', 0.0, 0.08)
    for s in (-1, 1):
        L.ball((s * 0.26, -0.66, 0.02), 0.16, ink, scale=(1, 0.4, 1.2))
        L.ball((s * 0.26 - 0.06, -0.76, 0.1), 0.052, L.candy('#FFFFFF', 1.4))
    L.tube([(-0.16, -0.68, -0.26), (0, -0.7, -0.36), (0.16, -0.68, -0.26)], 0.04, ink)
    grouped(before, move=(-0.3, 0, 0.3))
    arrow = [(0.66, 0.36), (1.34, -0.4), (0.94, -0.4), (0.94, -1.14), (0.38, -1.14), (0.38, -0.4), (-0.02, -0.4)]
    L.pillow(arrow, 0.24, L.candy('#FFF8E4', 0.3, 0.2), y=-0.62, bulge=0.06, width=0.1)
    cx, cz = 0.66, -0.42
    L.pillow([(cx + (x - cx) * 0.74, cz + (z - cz) * 0.82) for x, z in arrow], 0.1, enamel('#12C446', 0.3), y=-0.8,
             bulge=0.14, width=0.16, step=0.035)


# ---------- rock traits ----------


def pebble(r=0.95, seed=6, colors=('#54402F', '#BBA48C'), scale=(1.06, 0.8, 0.94), y=0.1):
    return L.rock((0, y, 0), r, stone('pb%d' % seed, *colors), seed=seed, rough=0.14, sub=4, scale=scale)


@icon((0.3, 0.26, 0.1), (0.72, 0.7, 0.07), name='trait-studded')
def trait_studded():
    pebble(1.02, 6)
    for x, z, s, c in [(-0.42, 0.34, 0.36, '#10D8F0'), (0.46, 0.08, 0.32, '#FF2E78'), (-0.16, -0.52, 0.28, '#1EE07C'),
                       (0.34, 0.64, 0.18, '#FFB400'), (-0.74, -0.2, 0.17, '#B44CFF'), (0.56, -0.54, 0.16, '#FFB400')]:
        brilliant(x, z, s, c, y=-0.9 + abs(x) * 0.2, n=8, frame=True, glow=0.65)


@icon((0.74, 0.16, 0.09), name='trait-volatile', glow=((255, 80, 20), 0.95), bounce=(255, 190, 60))
def trait_volatile():
    pebble(0.98, 8, ('#5A1626', '#C8483C'))
    lava = L.candy('#FF7A0A', 2.0, 0.3, 0.0)
    hot = L.candy('#FFE45A', 2.4, 0.3, 0.0)
    cracks = [[(0.04, 0.86), (-0.12, 0.42), (0.14, 0.12), (-0.08, -0.28), (0.1, -0.56), (-0.04, -0.9)],
              [(0.14, 0.12), (0.48, 0.2), (0.62, -0.02), (0.92, 0.0)],
              [(-0.08, -0.28), (-0.46, -0.16), (-0.62, -0.42), (-0.9, -0.42)],
              [(-0.12, 0.42), (-0.46, 0.38), (-0.64, 0.56)]]
    for path in cracks:
        pts = [(x, -0.62 - 0.3 * math.sqrt(max(0.0, 1 - x * x - z * z)), z) for x, z in path]
        L.tube(pts, 0.072, lava, smooth=False, taper=[0.3] + [1.3, 0.7, 1.1, 0.8][:len(pts) - 2] + [0.15])
        L.tube([(x, y - 0.05, z) for x, y, z in pts], 0.028, hot, smooth=False)
    L.tube([(0.2, -0.3, 0.8), (0.34, -0.3, 1.18), (0.62, -0.3, 1.28)], 0.075, L.mat('#D8B070', rough=0.6))
    burst(0.72, 1.28, 0.42, 0.11, 7, '#FFB01E', -0.4, 1.5)
    burst(0.72, 1.28, 0.22, 0.08, 7, '#FFF8C0', -0.5, 2.4, rad(26))


@icon((0.26, 0.24, 0.1), name='trait-armored')
def trait_armored():
    pebble(0.96, 4)
    iron = L.silver('#8E9CC8', 0.24)
    lit = L.silver('#D4DEFA', 0.18)
    before = L.names()
    for ang in (rad(34), rad(-34)):
        inner = L.names()
        L.tube([(-1.04, -0.3, 0), (-0.6, -0.86, 0), (0, -1.0, 0), (0.6, -0.86, 0), (1.04, -0.3, 0)], 0.17, iron)
        L.turn(L.objects_since(inner), ang)
    shield = curve((0, 0.56), ((0.24, 0.42), (0.42, 0.44), (0.54, 0.4)), ((0.56, -0.08), (0.36, -0.4), (0, -0.62)),
                   ((-0.36, -0.4), (-0.56, -0.08), (-0.54, 0.4)), ((-0.42, 0.44), (-0.24, 0.42), (0, 0.56)))
    L.pillow(shield, 0.12, gold(), y=-1.12, bulge=0.08, width=0.1)
    L.pillow([(x * 0.76, z * 0.76) for x, z in shield], 0.08, lit, y=-1.22, bulge=0.14, width=0.26, step=0.035)
    L.ball((0, -1.4, -0.02), 0.15, gold())
    for ang in (34, -34, 146, -146):
        x, z = math.cos(rad(ang)) * 0.86, math.sin(rad(ang)) * 0.86
        L.ball((x, -0.86, z), 0.13, lit)
    del before


@icon((0.28, 0.14, 0.09), (0.76, 0.2, 0.09), name='trait-twin', glow=((90, 190, 255), 0.6))
def trait_twin():
    vio, blue, pink, teal = crystal_mats()
    L.rock((0, 0.02, -0.86), 0.64, stone('tw'), seed=13, rough=0.16, sub=4, scale=(1.7, 1.0, 0.62))
    L.point_crystal((-0.34, -0.06, -0.76), 1.95, 0.42, blue, lean=rad(-19), seed=3, spin=0.45)
    L.point_crystal((0.34, -0.06, -0.76), 1.95, 0.42, pink, lean=rad(19), seed=3, spin=0.6)
    L.point_crystal((-0.84, -0.2, -0.82), 0.6, 0.18, teal, lean=rad(-50), seed=9)
    L.point_crystal((0.84, -0.2, -0.82), 0.6, 0.18, vio, lean=rad(50), seed=11)
    L.ring((0, -0.72, -0.66), 0.26, 0.07, gold())
    brilliant(0, -0.66, 0.22, '#FFB400', y=-0.76, frame=False, glow=0.7)


# ---------- deep dig ----------


@icon((0.2, 0.28, 0.11), (0.8, 0.62, 0.07), glow=((255, 190, 60), 0.85), bounce=(255, 210, 110), size=176)
def lantern():
    """A brass miner's lantern with a live flame: one fills every few cracks and pays for a Deep Dig."""
    brass, dark, pale = gold(), deep_gold(), pale_gold()
    L.ring((0, 0.1, 1.16), 0.42, 0.085, brass)  # carry ring
    L.lathe([(0, 0.62), (0.78, 0.62), (0.7, 0.8), (0.34, 1.02), (0.16, 1.14), (0, 1.16)], brass, seg=48)
    L.lathe([(0, 0.5), (0.82, 0.5), (0.86, 0.6), (0.82, 0.68), (0, 0.68)], dark, seg=48)
    # the glass: a glowing amber chimney with a flame standing in front of it
    L.lathe([(0, -0.72), (0.5, -0.72), (0.68, -0.4), (0.7, 0.0), (0.56, 0.42), (0.44, 0.52), (0, 0.52)],
            L.candy('#FF9A0E', 0.85, 0.05), seg=48)
    flame = curve((0.04, 0.4), ((0.1, 0.08), (0.42, -0.04), (0.42, -0.3)), ((0.42, -0.56), (0.22, -0.66), (0, -0.66)),
                  ((-0.22, -0.66), (-0.42, -0.56), (-0.4, -0.3)), ((-0.38, -0.04), (-0.04, 0.06), (0.04, 0.4)))
    L.pillow(flame, 0.06, L.candy('#FFE23A', 1.2, 0.1), y=-0.74, bulge=0.12, width=0.2, step=0.035)
    L.pillow([(x * 0.55, z * 0.55 - 0.24) for x, z in flame], 0.05, L.candy('#FFFBE0', 1.8, 0.1), y=-0.9,
             bulge=0.08, width=0.12, step=0.025)
    for x, y in ((-0.66, -0.36), (0.66, -0.36)):  # cage bars
        L.tube([(x * 0.9, y, -0.74), (x * 1.16, y - 0.06, -0.1), (x * 0.8, y, 0.56)], 0.085, brass)
    L.lathe([(0, -1.14), (0.82, -1.14), (0.9, -1.02), (0.78, -0.9), (0.62, -0.72), (0, -0.72)], brass, seg=48)
    L.ring((0, 0, -0.74), 0.62, 0.075, pale, rot=(0, 0, 0))
    L.ring((0, 0, 0.52), 0.6, 0.065, pale, rot=(0, 0, 0))
    brilliant(0, -0.95, 0.15, '#19E0E8', y=-0.92, frame=True, glow=0.7)


# ---------- control glyphs ----------

GLYPH = dict(size=96, line=4.6, rim=0.45, bloom=0.1, sat=1.14, gloss=0.6, thick=0.045)


def cream():
    return L.candy('#FFE6AE', 0.12, 0.12, 0.05)


def button_disc(color, r=1.22):
    disc(r, 0.3, gold(), bev=0.13)
    L.pillow(circle(r * 0.83), 0.08, enamel(color, 0.2), y=-0.17, bulge=0.14, width=0.4, step=0.06)


def glyph_stroke(path, width, mat_=None, y=0.0, bulge=0.2):
    L.pillow(L.stroke(path, width), 0.2, mat_ or cream(), y=y, bulge=bulge, width=width * 0.5, step=width * 0.09)


@icon(name='close', **GLYPH)
def close():
    x = [(-0.74, 0.74), (-0.3, 0), (-0.74, -0.74)]
    del x
    a, b = 0.34, 0.86
    pts = [(-b, b - a), (-b + a, b), (0, a), (b - a, b), (b, b - a), (a, 0), (b, -b + a), (b - a, -b), (0, -a),
           (-b + a, -b), (-b, -b + a), (-a, 0)]
    L.pillow(pts, 0.34, cream(), bulge=0.26, width=0.26)


@icon(name='help', **dict(GLYPH, size=128))
def help_():
    button_disc('#0E9C92')
    hook = [(-0.38, 0.3), (-0.33, 0.55), (-0.08, 0.68), (0.2, 0.64), (0.38, 0.44), (0.35, 0.2), (0.12, 0.02),
            (0.02, -0.12), (0.02, -0.26)]
    glyph_stroke(hook, 0.27, y=-0.44, bulge=0.14)
    L.pillow(circle(0.18, 0.02, -0.62), 0.18, cream(), y=-0.44, bulge=0.16, width=0.18, step=0.03)


@icon(name='info', **dict(GLYPH, size=128))
def info():
    button_disc('#1786F0')
    glyph_stroke([(0, 0.12), (0, -0.55)], 0.34, y=-0.44, bulge=0.14)
    L.pillow(circle(0.21, 0, 0.55), 0.18, cream(), y=-0.44, bulge=0.18, width=0.2, step=0.03)


@icon(name='play', **GLYPH)
def play():
    pts = curve((-0.6, 0.9), ((-0.6, 1.08), (-0.42, 1.1), (-0.28, 1.02)), ((0.2, 0.74), (0.66, 0.46), (0.92, 0.18)),
                ((1.02, 0.06), (1.02, -0.06), (0.92, -0.18)), ((0.66, -0.46), (0.2, -0.74), (-0.28, -1.02)),
                ((-0.42, -1.1), (-0.6, -1.08), (-0.6, -0.9)), ((-0.6, -0.3), (-0.6, 0.3), (-0.6, 0.9)), steps=8)
    L.pillow(pts, 0.34, cream(), bulge=0.3, width=0.45)


def speaker():
    horn = [(-1.2, 0.36), (-0.72, 0.36), (-0.04, 0.96), (0.14, 0.9), (0.14, -0.9), (-0.04, -0.96), (-0.72, -0.36),
            (-1.2, -0.36)]
    L.pillow(horn, 0.34, cream(), bulge=0.24, width=0.3)
    L.box((-0.72, -0.14, 0), (0.14, 0.56, 0.82), gold(), bev=0.04)


@icon(name='sound-on', **GLYPH)
def sound_on():
    speaker()
    cyan = enamel('#22C8FF', 0.55)
    for r in (0.6, 1.04):
        L.pillow(L.stroke(arc_pts(r, -46, 46, 14, 0.06, 0), 0.23), 0.18, cyan, y=-0.05, bulge=0.12, width=0.11,
                 step=0.028)


@icon(name='sound-off', **GLYPH)
def sound_off():
    speaker()
    red = enamel('#FF3A3A', 0.35)
    for a, b in (((0.46, 0.4), (1.24, -0.4)), ((0.46, -0.4), (1.24, 0.4))):
        glyph_stroke([a, b], 0.27, red, y=-0.1 - (a[1] > 0) * 0.04, bulge=0.14)


def quavers():
    pink = enamel('#C44CFF', 0.3)
    glyph_stroke([(-0.42, -0.58), (-0.42, 0.72)], 0.23, pink, y=0.04, bulge=0.1)
    glyph_stroke([(0.74, -0.32), (0.74, 0.98)], 0.23, pink, y=0.04, bulge=0.1)
    L.pillow([(-0.52, 0.56), (0.84, 0.84), (0.84, 1.16), (-0.52, 0.88)], 0.26, pink, bulge=0.12, width=0.14)
    for cx, cz in ((-0.74, -0.66), (0.42, -0.4)):
        pts = []
        for i in range(36):
            a = i / 36 * TAU
            px, pz = math.cos(a) * 0.45, math.sin(a) * 0.34
            c, s = math.cos(rad(24)), math.sin(rad(24))
            pts.append((cx + px * c - pz * s, cz + px * s + pz * c))
        L.pillow(pts, 0.24, pink, y=-0.08, bulge=0.26, width=0.32)


@icon(name='note', **GLYPH)
def note():
    quavers()


@icon(name='note-off', **GLYPH)
def note_off():
    quavers()
    glyph_stroke([(-1.02, 0.92), (1.02, -0.92)], 0.3, cream(), y=-0.34, bulge=0.1)
    glyph_stroke([(-0.98, 0.88), (0.98, -0.88)], 0.17, enamel('#FF3A3A', 0.35), y=-0.54, bulge=0.1)


@icon(name='haptic', **GLYPH)
def haptic():
    before = L.names()
    L.box((0, 0, 0), (0.98, 0.34, 1.9), cream(), bev=0.2)
    L.box((0, -0.18, 0.06), (0.72, 0.06, 1.34), enamel('#5A2AD0', 0.35), bev=0.03)
    L.ball((0, -0.19, -0.76), 0.1, gold(), scale=(1, 0.5, 1))
    brilliant(0, 0.06, 0.24, '#20E8FF', y=-0.24, frame=False, glow=0.8)
    grouped(before, rad(-12))
    cyan = enamel('#22C8FF', 0.55)
    for s in (-1, 1):
        for k, h in ((0.82, 0.46), (1.14, 0.28)):
            glyph_stroke([(s * k, h), (s * (k + 0.1), 0), (s * k, -h)], 0.17, cyan, bulge=0.08)


@icon(name='replay', **GLYPH)
def replay():
    green = enamel('#19C855', 0.3)
    glyph_stroke(arc_pts(0.8, 115, -175, 36), 0.36, green, bulge=0.16)
    a = rad(115)
    cx, cz = math.cos(a) * 0.8, math.sin(a) * 0.8
    t = (-math.sin(a), math.cos(a))  # pointing back around the ring
    n = (math.cos(a), math.sin(a))
    head = [(cx + t[0] * 0.62, cz + t[1] * 0.62), (cx + n[0] * 0.46 - t[0] * 0.04, cz + n[1] * 0.46 - t[1] * 0.04),
            (cx - n[0] * 0.46 - t[0] * 0.04, cz - n[1] * 0.46 - t[1] * 0.04)]
    L.pillow(head, 0.26, green, y=-0.06, bulge=0.16, width=0.2)


@icon(name='pin', **GLYPH)
def pin():
    pts = [(math.cos(a) * 0.82, math.sin(a) * 0.82 + 0.4) for a in [rad(d) for d in range(-38, 219, 8)]]
    pts.append((0, -1.3))
    L.pillow(pts, 0.34, enamel('#F5302A', 0.2), bulge=0.3, width=0.5)
    L.ring((0, -0.48, 0.42), 0.34, 0.085, pale_gold())
    L.ball((0, -0.45, 0.42), 0.3, L.candy('#FFF4DC', 0.45), scale=(1, 0.5, 1))


def main(wanted):
    for name, fn in ICONS.items():
        if wanted and name not in wanted:
            continue
        opt = dict(OPTS[name])
        size = opt.pop('size')
        scene = rig.reset(view=3.8, tilt=12)
        L.studio()
        scene.view_settings.exposure = -0.26
        scene.cycles.samples = 48
        fn()
        size = int(size * 1.1)
        img = L.shoot(int(size * 2.6))
        opt = {'gloss': 0.85, 'thick': 0.022, 'margin': 3, 'sat': 1.24, 'contrast': 1.13, **opt}
        img = L.finish(img, size, **opt)
        L.save(img, 'icon/' + name, quality=78, alpha_quality=84)
        print('icon', name, flush=True)


if __name__ == '__main__':
    main(sys.argv[1:])
