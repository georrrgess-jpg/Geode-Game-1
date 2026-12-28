"""The HUD, nav, skill, trait and control icons: src/assets/icon/<name>.webp.

    python art/icons.py [--preview folder] [name ...]

The version 8 set is the table SET below: one model each in icons_lib.py, the light of rig.py and L.finish8.
The functions marked @icon are the older set with the older finish, until they move into SET too.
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
from icons_lib import (  # noqa: E402
    FRONT, TAU, arc_pts, circle, curve, disc, gear_pts, grouped, heart_pts)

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


def brilliant(x, z, s, color, y=-0.3, n=8, frame=True, glow=0.45):
    if frame:
        L.ring((x, y + 0.04, z), s * 1.08, s * 0.2, pale_gold())
    L.cut(L.ngon(n, s, rad(22.5), x, z), s * 0.72, L.gemmat(color, glow=glow), y=y, table=0.5, seed=int(s * 97) + n)


def shard_gem(x, z, s, color, y=-0.3, lean=0.0, glow=0.55):
    pts = [(0, s), (s * 0.6, 0), (0, -s), (-s * 0.6, 0)]
    c, sn = math.cos(lean), math.sin(lean)
    L.cut([(x + px * c - pz * sn, z + px * sn + pz * c) for px, pz in pts], s * 0.5, L.gemmat(color, glow=glow), y=y,
          table=0.42, seed=int(abs(x * 31 + z * 17)) + 3)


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


# ---------- the older set: finished by icons-b ----------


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


# ---------- rewards and states ----------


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


# ---------- control glyphs ----------

GLYPH = dict(size=96, line=4.6, rim=0.45, bloom=0.1, sat=1.14, gloss=0.6, thick=0.045)


@icon(name='pin', **GLYPH)
def pin():
    pts = [(math.cos(a) * 0.82, math.sin(a) * 0.82 + 0.4) for a in [rad(d) for d in range(-38, 219, 8)]]
    pts.append((0, -1.3))
    L.pillow(pts, 0.34, enamel('#F5302A', 0.2), bulge=0.3, width=0.5)
    L.ring((0, -0.48, 0.42), 0.34, 0.085, pale_gold())
    L.ball((0, -0.45, 0.42), 0.3, L.candy('#FFF4DC', 0.45), scale=(1, 0.5, 1))


# ---------- version 8 ----------

# name: (model, size, mostly shown at, camera tilt, lean, sparks). Sizes are the shown size times 3, 192 at most.
SET = {
    'coin': (L.coin, 144, 34, 8, 0, ((0.27, 0.24, 0.09),)),
    'gem': (L.gem, 144, 34, 12, 0, ((0.3, 0.2, 0.09),)),
    'key': (L.key, 144, 34, 10, 42, ()),
    'map': (L.journey_map, 120, 38, 12, 0, ()),
    'hammers': (L.hammers, 120, 38, 10, 0, ()),
    'skills': (L.claw_gem, 120, 38, 12, 0, ((0.36, 0.2, 0.09),)),
    'crystals': (L.crystal_shelf, 120, 38, 10, 0, ((0.4, 0.2, 0.09),)),
    'goals': (L.medal, 120, 38, 8, 0, ()),
    'aim': (L.aim, 120, 34, 6, 0, ()),
    'chest': (L.chest, 192, 48, 20, 0, ()),
    'gift': (L.gift, 176, 48, 24, 0, ()),
    'lantern': (L.lantern, 144, 38, 10, 0, ()),
    'trophy': (L.trophy, 176, 48, 12, 0, ()),
    'star': (L.star, 144, 34, 0, 0, ()),
    'xp': (L.xp, 128, 32, 6, 0, ()),
    'boost': (L.boost, 128, 34, 6, 0, ()),
    'fever': (L.flame, 144, 38, 4, 0, ()),
    'streak': (L.streak, 128, 32, 6, 0, ()),
    'stamp': (L.stamp, 128, 32, 16, 0, ()),
    'power': (L.power, 144, 38, 10, 0, ()),
    'fortune': (L.fortune, 192, 64, 6, 0, ()),
    'buddy': (L.buddy, 144, 38, 10, 0, ()),
    'settings': (L.settings, 120, 34, 10, 0, ()),
    'info': (L.info, 96, 28, 4, 0, ()),
    'help': (L.help_mark, 96, 28, 4, 0, ()),
    'lock': (L.lock, 128, 32, 8, 0, ()),
    'shield': (L.shield, 120, 34, 0, 0, ()),
    'check': (L.check, 96, 28, 4, 0, ()),
    'close': (L.close, 96, 28, 4, 0, ()),
    'play': (L.play, 96, 28, 4, 0, ()),
    'replay': (L.replay, 96, 28, 4, 0, ()),
    'sound-on': (L.sound_on, 96, 28, 8, 0, ()),
    'sound-off': (L.sound_off, 96, 28, 8, 0, ()),
    'note': (L.note, 96, 28, 8, 0, ()),
    'note-off': (L.note_off, 96, 28, 8, 0, ()),
    'haptic': (L.haptic, 96, 28, 6, 0, ()),
}
LIMIT = 9000
FINISH = {'gem': {'form': 0.12}, 'crystals': {'form': 0.12}, 'skills': {'form': 0.4}}  # warm shade dulls blue and green stones


def draw(name, preview=None):
    model, size, shown, tilt, lean, sparks = SET[name]
    scene = rig.reset(view=3.8, tilt=tilt)
    scene.cycles.samples = 8 if preview else 24
    scene.cycles.adaptive_threshold = 0.04
    scene.view_settings.exposure = 0.22
    objs = model()
    if lean:
        L.turn(objs, rad(lean))
    img = L.finish8(L.shoot(size * (1 if preview else 2)), size, shown, sparks, **FINISH.get(name, {}))
    if preview:
        img.save(os.path.join(preview, name + '.png'))
    else:
        L.save_under(img, 'icon/' + name, LIMIT)
    print('icon', name, flush=True)


def main(wanted):
    preview = None
    if wanted and wanted[0] == '--preview':
        preview, wanted = wanted[1], wanted[2:]
        os.makedirs(preview, exist_ok=True)
    for name in SET:
        if not wanted or name in wanted:
            draw(name, preview)
    for name, fn in ICONS.items():
        if preview or name not in wanted:  # the older set only by name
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
