"""Treasure Vault skins of version 8, lane 3, second half: rosewindow, gargoyle, windmill, gramophone, cobbler.

Frame, light and exporter are those of skins_lib. Parts the game moves are separate renders; the
still is one picture of the whole skin, so its parts throw their shadows on each other.

    SKIN_SCRATCH=dir python art/skins7b.py look <skin> ...          small preview, everything together
    SKIN_SCRATCH=dir python art/skins7b.py final <skin>[:part] ...  the parts and the still ('whole')
    SKIN_SCRATCH=dir python art/skins7b.py export <skin> ...        webp files and <id>.meta.ts
"""
import math
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402
from contextlib import contextmanager  # noqa: E402
from mathutils import Euler, Vector, noise  # noqa: E402
from PIL import Image, ImageChops, ImageFilter  # noqa: E402

import skins_lib as K  # noqa: E402
import hammers_lib as L  # noqa: E402
from skins_lib import *  # noqa: E402,F401,F403

SCRATCH = os.environ.get('SKIN_SCRATCH') or os.path.join(tempfile.gettempdir(), 'skins7b')
PI, TAU = math.pi, math.tau
TILT = (11, 0, 22)
FINAL = 4 * SPAN     # finals are drawn finer than the old skins: heads fill the 512 px they may have


# ---------------------------------------------------------------- shared
@contextmanager
def head(rot=TILT, at=(0, 0, 0)):
    """Everything made inside is head-local: turned a little and lifted onto the haft."""
    before = set(bpy.context.scene.collection.objects)
    yield
    new = [o for o in bpy.context.scene.collection.objects if o not in before and o.parent is None]
    group(new, at=(at[0], at[1], HZ + at[2]), rot=rot)


def on_face(p, rot=TILT):
    """Where a head-local point lands on the design."""
    q = Euler(tuple(math.radians(a) for a in rot)).to_matrix() @ Vector(p)
    return round(q.x, 1), round(-80 - q.z, 1)


def clay(objs, material, voxel=0.9, smooth=6, factor=0.5):
    """Melt rough shapes into one sculpted body."""
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new()
    for o in objs:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(deps))
        me.transform(o.matrix_world)
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    for o in objs:
        bpy.data.objects.remove(o, do_unlink=True)
    obj = mesh_obj('clay', bm, material, True)
    m = obj.modifiers.new('re', 'REMESH')
    m.mode, m.voxel_size, m.use_smooth_shade = 'VOXEL', voxel * U, True
    if smooth:
        s = obj.modifiers.new('sm', 'SMOOTH')
        s.factor, s.iterations = factor, smooth
    return obj


def mossy(m, dark='#3E5A1E', light='#8DB23C', amount=0.5, scale=3.2):
    """Moss wherever the stone looks up, broken into cushions."""
    n, l = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']
    was = p.inputs['Base Color'].links[0].from_socket
    geo = n.new('ShaderNodeNewGeometry')
    split = n.new('ShaderNodeSeparateXYZ')
    l.new(geo.outputs['Normal'], split.inputs[0])
    tex = n.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = scale
    tex.inputs['Detail'].default_value = 5
    l.new(L._coords(n, l, (1, 1, 1)), tex.inputs['Vector'])
    add = n.new('ShaderNodeMath')
    add.operation = 'MULTIPLY_ADD'
    add.inputs[1].default_value = 0.42
    l.new(split.outputs['Z'], add.inputs[0])
    l.new(tex.outputs['Fac'], add.inputs[2])
    at_ = 1.12 - amount * 0.5
    mask = L._ramp(n, l, add.outputs[0], (at_ - 0.05, 0.0), (at_ + 0.05, 1.0))
    fine = n.new('ShaderNodeTexNoise')
    fine.inputs['Scale'].default_value = 22
    l.new(L._coords(n, l, (1, 1, 1)), fine.inputs['Vector'])
    green = L._ramp(n, l, fine.outputs['Fac'], (0.36, dark), (0.64, light))
    l.new(L._mix(n, l, was, green, mask), p.inputs['Base Color'])
    return m


def oak(axis='z'):
    return L.worked('#4A2812', '#9A6432', '#CF9A58', edge='#E8BC7C', rough=0.42, coat=0.35, grain=axis, scale=1.2, strength=0.25)


def walnut(axis='x'):
    return L.worked('#3A1A0C', '#8A4A20', '#B8702F', edge='#DDA05A', rough=0.3, coat=0.6, grain=axis, scale=1.1, strength=0.15)


def brass(rough=0.2):
    return L.worked('#8A5410', '#F2B23A', '#FFD676', edge='#FFF0B8', metal=1.0, rough=rough, coat=0.3, strength=0, soot='#4A2408', dirt=0.6)


def iron():
    return L.worked('#2A2830', '#6E6E7C', '#9A9CAC', edge='#E0E4F0', metal=0.9, rough=0.34, relief='hammered', strength=0.18, dirt=0.6)


def stone(dark, main, light, edge, rough=0.78, relief='fine', strength=0.14, dirt=0.6, soot='#241C22'):
    return L.worked(dark, main, light, edge=edge, rough=rough, coat=0.0, relief=relief, strength=strength, dirt=dirt, soot=soot)


def stitches(points, mat_, r=0.6, dash=2.2, gap=1.5):
    """Thread along a path of points."""
    pts = spline(points, 160)
    acc, on, run = 0.0, True, [pts[0]]
    for a, b in zip(pts, pts[1:]):
        acc += (b - a).length
        if on:
            run.append(b)
        if acc > (dash if on else gap):
            if on and len(run) > 1:
                tube([tuple(run[0]), tuple(run[len(run) // 2]), tuple(run[-1])], r, mat_, res=3)
            on, acc, run = not on, 0.0, [b]


# ====================================================================== EPIC: rosewindow
HUES = ['#FF2A3C', '#FF7A12', '#FFC814', '#58D82A', '#10C8A0', '#1EA8FF', '#2A55F0', '#B03CF0']
ROSE_Z = 5
ROSE_K = 1.16


def pane_glass(color, lit=0.85):
    """Stained glass with daylight behind it."""
    m = mat(color, metal=0.5, rough=0.07, coat=0.9, emit=color, strength=lit * 0.55)
    n, l, p = K._nodes(m)
    tex = n.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = 4.5
    tex.inputs['Detail'].default_value = 2
    tex.inputs['Distortion'].default_value = 1.2
    l.new(L._coords(n, l, (1, 1, 1)), tex.inputs['Vector'])
    c = lin(color)
    deep = [v * 0.5 for v in c[:3]] + [1]
    pale = [v * 0.86 + 0.12 for v in c[:3]] + [1]
    r = n.new('ShaderNodeValToRGB')
    e = r.color_ramp.elements
    e[0].position, e[0].color = 0.28, deep
    e[1].position, e[1].color = 0.78, pale
    e.new(0.5).color = c
    l.new(tex.outputs['Fac'], r.inputs['Fac'])
    p.inputs['Base Color'].default_value = [v * 0.85 for v in c[:3]] + [1]
    l.new(r.outputs['Color'], p.inputs['Emission Color'])
    b = n.new('ShaderNodeBump')
    b.inputs['Strength'].default_value = 0.8  # hand-blown: every pane catches the light its own way
    b.inputs['Distance'].default_value = 0.16
    l.new(tex.outputs['Fac'], b.inputs['Height'])
    l.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def petal_outline(grow=0.0):
    """One light of the rose, pointing along +X from the middle."""
    pts = [(9.2 - grow, -1.3 - grow * 0.6)]
    for i in range(6):
        k = i / 5
        pts.append((10.5 + 5.5 * k, -(2.0 + 3.0 * k ** 0.8) - grow))
    for i in range(1, 9):
        a = -PI / 2 + PI * i / 9
        pts.append((16 + (5.0 + grow) * math.cos(a), (5.0 + grow) * math.sin(a)))
    pts += [(x, -y) for x, y in reversed(pts[:7])]
    return pts


def spun(pts, a):
    c, s = math.cos(a), math.sin(a)
    return [(x * c - y * s, x * s + y * c) for x, y in pts]


def rose_glass(y=-13.5, lit=0.85, zz=ROSE_Z):
    """All seventeen panes, as one tuple of objects."""
    out = []
    for i, hue in enumerate(HUES):
        a = TAU * i / 8 + PI / 8
        out.append(plate(spun(petal_outline(), a), 3.0, pane_glass(hue, lit), at=(0, y, zz), bevel=1.1))
        b = a + PI / 8
        out.append(cyl(3.5, 3.0, pane_glass(HUES[(i + 4) % 8], lit), at=(23.6 * math.cos(b), y, zz + 23.6 * math.sin(b)), rot=(90, 0, 0), bevel=1.0))
    out.append(jewel(6.4, 6.4, gem('#FF5A9E', 0.5), at=(0, y - 1.5, zz), sides=8))
    return out


def rosewindow_head(glass=True):
    pale = stone('#8C8276', '#BEB2A2', '#D6CCBC', '#FFF8E8', soot='#3A2A2A', dirt=0.85, strength=0.3)
    warm = stone('#5E5862', '#8A8490', '#A49EA8', '#E6E0E4', soot='#241C28', dirt=0.85, strength=0.3)
    dark = pane_glass('#1C2C9A', 0.35)
    ir, br = iron(), brass()
    with head():
        # the block and its two striking ends, stepped like the foot of a pillar
        box(90, 27, 34, warm, at=(0, 0, 0), bevel=2.4)
        for s in (-1, 1):
            box(8, 34, 43, pale, at=(s * 42, 0, 0), bevel=2.2)
            box(5, 38, 48, pale, at=(s * 48, 0, 0), bevel=2.0)
            box(5, 34, 43, warm, at=(s * 52.5, 0, 0), bevel=2.0)
            # iron strap with rivets
            box(4.6, 29.2, 36.2, ir, at=(s * 36.6, 0, 0), bevel=0.9)
            for zz in (-13, 0, 13):
                ball(1.5, ir, at=(s * 36.6, -15, zz), detail=3)
            # a lancet light sunk in each end, seen on the left
            # pinnacles with leaves and a brass tip
            box(9, 9, 9, pale, at=(s * 45, -9, 28), bevel=1.0)
            box(11, 11, 2.4, pale, at=(s * 45, -9, 33.4), bevel=0.8)
            cyl(5.2, 17, warm, at=(s * 45, -9, 42.5), r2=0.7, sides=4, rot=(0, 0, 45), bevel=0.4, smooth=False)
            for zz, r in ((37.5, 4.4), (42, 3.1), (46.4, 2.0)):
                for d in (-1, 1):
                    ball(1.25, pale, at=(s * 45 + d * r, -10.5, zz), scale=(1.2, 0.9, 0.8), detail=3)
            ball(2.0, br, at=(s * 45, -9, 51.8), detail=4)
        # the round frame, cut deep: larger than the block that carries it
        def window():
            lathe([(33.5, -11), (33.5, 11), (35.6, 13), (36.2, 16), (34.8, 18.6), (32.4, 19.4), (31.4, 18.2), (31.2, 16.6),
                   (29.6, 16.4), (28.6, 15), (28.2, 9.5)], pale, at=(0, 0, ROSE_Z), rot=(90, 0, 0), sides=96)
            cyl(28.4, 1.2, dark, at=(0, -10.4, ROSE_Z), rot=(90, 0, 0), bevel=0.1)
            joint = mat('#40343A', rough=0.9)
            for i in range(16):  # the stones of the arch
                a = TAU * (i + 0.5) / 16
                c_, s_ = math.cos(a), math.sin(a)
                tube([(k * c_, y, ROSE_Z + k * s_) for k, y in ((33.4, -8), (35.7, -13.4), (36.1, -16), (34.6, -18.8), (32.6, -19.3))], 0.42, joint, res=3)
            for i in range(24):  # beads in the hollow of the frame
                a = TAU * i / 24
                ball(1.25, br, at=(31.9 * math.cos(a), -19.2, ROSE_Z + 31.9 * math.sin(a)), detail=3)
            # tracery
            for i in range(8):
                a = TAU * i / 8 + PI / 8
                tube([(x, -15.2, ROSE_Z + y) for x, y in spun(petal_outline(0.75), a)], 1.05, pale, closed=True, res=4)
                b = a + PI / 8
                torus(4.4, 0.95, pale, at=(23.6 * math.cos(b), -15.2, ROSE_Z + 23.6 * math.sin(b)), rot=(90, 0, 0))
            torus(8.0, 1.2, br, at=(0, -15.6, ROSE_Z), rot=(90, 0, 0))
            torus(28.2, 1.1, pale, at=(0, -15, ROSE_Z), rot=(90, 0, 0))
            if glass:
                rose_glass()
        turned(L.collect(window), at=(0, 2, 0), scale=ROSE_K)
        # a leaf finial over the rose
        up = ROSE_Z + 6
        cyl(3.4, 5, pale, at=(0, -8, up + 37), bevel=1)
        for dx, ln in ((-7.5, 6.5), (0, 13), (7.5, 6.5)):
            loft([(dx * 0.2, -8, up + 38), (dx * 0.8, -9.5, up + 38 + ln * 0.6), (dx * 1.15, -9, up + 38 + ln)],
                 [1.6, 3.4, 0.5], [1.4, 2.0, 0.5], pale, n=14, sides=14)
        ball(2.3, br, at=(0, -11, up + 40), detail=4)
        # the light in the striking face
        lancet = [(-6, -13), (6, -13), (6, 4), (3.6, 10), (0, 14), (-3.6, 10), (-6, 4)]
        plate([(x, y) for x, y in lancet], 2.4, pane_glass('#2A6BF0', 0.5), at=(-55, 0, 0), rot=(0, 0, 90), bevel=0.8)
        tube([(-55.6, x, y) for x, y in lancet], 1.1, br, closed=True, smooth=False)
        cyl(9.6, 14, ir, at=(0, 0, -21), bevel=1.6)
        torus(10.0, 1.5, br, at=(0, 0, -26.5))


def rosewindow_haft():
    ir, br = iron(), brass()

    def pommel():
        lathe([(7, z(6)), (8.4, z(8)), (7.4, z(10.5)), (3, z(11))], ir)
        ball(6.0, pane_glass('#2A7BFF', 0.45), at=(0, 0, z(15.5)), detail=5)
        for i in range(6):
            a = TAU * i / 6 + 0.26
            tube([(3 * math.cos(a), 3 * math.sin(a), z(10)), (6.6 * math.cos(a), 6.6 * math.sin(a), z(15.5)),
                  (1.4 * math.cos(a), 1.4 * math.sin(a), z(22))], 0.85, ir)
        ball(2.1, br, at=(0, 0, z(22.4)), detail=4)

    haft(oak(), leather('#4A2A5E'), mat('#D9B676', rough=0.6), ir, pommel=pommel)
    for y in (-40, -58):
        cyl(5.9, 3.0, ir, at=(0, 0, z(y)), bevel=0.8)


def rosewindow_lit():
    """The panes alone, blazing: laid over the head to make them glow."""
    rosewindow_head(glass=False)
    hold = list(bpy.context.scene.collection.objects)
    with head():
        turned(L.collect(rose_glass, -13.5, 1.3), at=(0, 2, 0), scale=ROSE_K)
    for o in hold:
        if o.type in ('MESH', 'CURVE'):
            o.is_holdout = True


def rosewindow_light():
    """The coloured light the window throws, seen square on."""
    for i, hue in enumerate(HUES):
        a = TAU * i / 8 + PI / 8
        g = glow(hue, 1.0, '#000000')
        plate([(x * 3.1, y * 3.1) for x, y in spun(petal_outline(-0.3), a)], 1, g, bevel=0)
        b = a + PI / 8
        cyl(3.7 * 3.1, 1, glow(HUES[(i + 4) % 8], 1.0, '#000000'), at=(23.6 * 3.1 * math.cos(b), 0, 23.6 * 3.1 * math.sin(b)), rot=(90, 0, 0), bevel=0)
    cyl(6.6 * 3.1, 1, glow('#FF7AB0', 1.0, '#000000'), rot=(90, 0, 0), bevel=0)


def rosewindow_pane():
    pts = [(x - 15, y) for x, y in petal_outline()]
    plate([(x * 1.8, y * 1.8) for x, y in pts], 4, pane_glass('#FFD040', 0.6), rot=(18, 30, 20), bevel=1.4)


# ====================================================================== EPIC: gargoyle
TILT_G = (10, 0, 17)


def slate():
    return stone('#465070', '#7C88A6', '#9CA8C2', '#E2EAF8', rough=0.72, dirt=0.7, soot='#1E2030', strength=0.2)


def lead():
    return L.worked('#3C4250', '#78808E', '#9CA6B4', edge='#D8E0EA', metal=0.85, rough=0.42, strength=0, dirt=0.6)


# his neck, where the head turns, and the hinge of the jaw (head-local)
GH = Vector((-3, -13, 42))


def gargoyle_wing(s, spread=False):
    """Folded for the still. The game gets the wing stretched out and folds it by turning it edge on."""
    sl = mossy(slate(), amount=0.35)
    web = stone('#3E4660', '#66708C', '#8590AC', '#B8C2D8', rough=0.75, soot='#1A1C2C')
    with head(TILT_G):
        root = (s * 9 + 5, 9, 33)
        if spread:
            elbow, wrist = (s * 23 + 5, 12, 55), (s * 40 + 5, 10, 70)
            tips = [(s * 66 + 5, 9, 58), (s * 60 + 5, 11, 37), (s * 43 + 5, 13, 23)]
            claw, base = [(s * 43 + 5, 7, 77), (s * 41 + 5, 5, 83)], (s * 12 + 5, 11, 22)
        else:
            elbow, wrist = (s * 24 + 5, 12, 60), (s * 33 + 5, 10, 66)
            tips = [(s * 47 + 5, 10, 42), (s * 38 + 5, 12, 27), (s * 26 + 5, 13, 19)]
            claw, base = [(s * 36 + 5, 7, 73), (s * 33.5 + 5, 5, 78)], (s * 10 + 5, 11, 24)
        loft([root, elbow, wrist], [4.2, 3.2, 2.6], [4.0, 3.0, 2.6], sl, n=22, sides=14)
        loft([wrist, *claw], [2.3, 1.6, 0.2], [2.3, 1.6, 0.2], sl, n=12, sides=12)
        for t in tips:
            mid = tuple((wrist[k] + t[k]) / 2 + (s * (0.6 if spread else 2.6) if k == 0 else 0) for k in range(3))
            loft([wrist, mid, t], [2.4, 1.7, 0.4], [2.4, 1.7, 0.4], sl, n=18, sides=12)
        # skin between the fingers, scalloped below
        rays_ = [*tips, base]
        for a, b in zip(rays_, rays_[1:]):
            def skin(u, v, a=a, b=b):
                k = v
                sag = 1 - 0.2 * math.sin(PI * k)
                end = [a[j] + (b[j] - a[j]) * k for j in range(3)]
                org = [wrist[j] + ((elbow[j] - wrist[j]) * (0.0 if b is not rays_[-1] else k)) for j in range(3)]
                p = [org[j] + (end[j] - org[j]) * u * sag for j in range(3)]
                p[1] += 2.2 * math.sin(PI * k) * math.sin(PI * u)
                return tuple(p), None
            o = surface(16, 14, skin, web, wrap=False)
            m = o.modifiers.new('t', 'SOLIDIFY')
            m.thickness = 1.5 * U


def gargoyle_wingl():
    gargoyle_wing(-1, True)


def gargoyle_wingr():
    gargoyle_wing(1, True)


def gargoyle_foldl():
    gargoyle_wing(-1)


def gargoyle_foldr():
    gargoyle_wing(1)


def gargoyle_head():
    block = mossy(slate(), amount=0.62)
    body = mossy(slate(), amount=0.4)
    deep = stone('#2C3040', '#454C62', '#58617A', '#8D98B4', soot='#10121C')
    pb, br = lead(), brass()
    with head(TILT_G):
        box(80, 34, 25, block, at=(1, 0, -5), bevel=2.0)
        box(84, 38, 5, block, at=(1, 0, 9.5), bevel=1.6)
        box(84, 37, 4, block, at=(1, 0, -18), bevel=1.4)
        for s in (-1, 1):
            box(7, 40, 40, block, at=(1 + s * 42, 0, -3), bevel=2.0)
            box(5, 34, 34, deep, at=(1 + s * 47, 0, -3), bevel=1.8)
        # pointed blind arches along the front, a gem in the middle one
        for x in (-29, -14.5, 0, 14.5, 29):
            arch = [(-5.2, -8), (5.2, -8), (5.2, 0), (3.4, 4.6), (0, 7.6), (-3.4, 4.6), (-5.2, 0)]
            plate(arch, 1.6, deep, at=(1 + x, -17.0, -5), bevel=0.3)
            tube([(1 + x + a, -17.8, -5 + b) for a, b in arch], 1.0, block, closed=True, smooth=False)
            if x == 0:
                L.set_gem(3.0, 4.0, gem('#B05CF5', 0.45), br, at=(1, -18.6, -6))
            else:
                torus(2.0, 0.7, block, at=(1 + x, -18, 0.2), rot=(90, 0, 0))
        for zz, x in ((9.5, -34), (9.5, 36)):
            ball(1.6, br, at=(x, -19.4, zz), detail=3)
        # him: haunches, belly, arms, melted into one stone
        lumps = [ball(13.5, body, at=(5, 2, 25), scale=(1.05, 0.9, 1.1), detail=4),
                 ball(11, body, at=(5, -1, 35), scale=(1.15, 0.85, 0.8), detail=4)]
        for s in (-1, 1):
            lumps.append(ball(9.5, body, at=(5 + s * 15, -5, 21.5), scale=(0.85, 1.15, 1.1), detail=4))
            lumps.append(loft([(5 + s * 17, -10, 18), (5 + s * 18.5, -17, 15)], [5.4, 5.6], [4.2, 3.2], body, n=8, sides=14))
            for d in (-3.8, 0, 3.8):  # toes over the edge
                lumps.append(loft([(5 + s * 18.5 + d, -17, 15), (5 + s * 18.5 + d * 1.15, -21.5, 14), (5 + s * 18.5 + d * 1.2, -22, 8.5)],
                                  [2.4, 2.3, 0.7], [2.4, 2.3, 0.7], body, n=10, sides=10))
            lumps.append(loft([(5 + s * 11, -2, 37), (5 + s * 13.5, -11, 28), (5 + s * 6.5, -16.5, 16)],
                              [5.2, 4.0, 4.0], [5.2, 4.0, 3.6], body, n=16, sides=14))
            for d in (-3, 0, 3):
                lumps.append(loft([(5 + s * 6.5 + d, -16, 15.5), (5 + s * 6.5 + d * 1.1, -20.8, 13.6), (5 + s * 6.5 + d * 1.1, -21.6, 9)],
                                  [2.0, 2.0, 0.6], [2.0, 2.0, 0.6], body, n=10, sides=10))
        clay(lumps, body, voxel=0.75, smooth=5)
        for i, zz in enumerate((20.5, 24.5, 28.5)):  # belly plates
            tube([(5 - 6 + i * 0.4, -10.4, zz), (5, -12.6 + i * 0.2, zz - 1.2), (5 + 6 - i * 0.4, -10.4, zz)], 0.7, deep, radii=[0.3, 1, 0.3])
        # the lead gutter: a collar with a lip and one spout
        lathe([(9.2, -34), (9.6, -30), (11.4, -27), (14.6, -23.5), (15.6, -20.5), (14.6, -20)], pb)
        torus(15.0, 1.2, pb, at=(0, 0, -20.8))
        loft([(10, -8, -26), (17, -13, -26.5), (22, -16.5, -30)], [3.6, 3.4, 4.2], [3.4, 3.2, 3.6], pb, n=12, sides=18)
        ball(3.0, mat('#14161E', rough=0.8), at=(22.6, -17.2, -31), scale=(1, 0.8, 0.8), detail=3)


def _his(objs_fn):
    with head(TILT_G):
        for o in [group(L.collect(objs_fn), at=tuple(GH), rot=(8, 0, -13))]:
            o.scale = (1.12,) * 3


def gargoyle_face():
    body = mossy(slate(), amount=0.4)
    deep = mat('#161826', rough=0.8)
    tusk = stone('#B0A890', '#E8E0C8', '#F6F0DE', '#FFFDF0', rough=0.45, soot='#6A5A48')

    def make():
        lumps = [ball(12, body, at=(0, 0, 4), scale=(1.12, 0.95, 0.95), detail=4),
                 ball(8.5, body, at=(0, -8, -1.5), scale=(1.25, 0.85, 0.62), detail=4),       # muzzle
                 ball(3.8, body, at=(0, -14.6, 2.0), scale=(1.35, 0.8, 0.85), detail=4),      # nose
                 loft([(-12.5, -7.4, 10.6), (-6, -12.2, 8.0), (0, -13.0, 5.4), (6, -12.2, 8.0), (12.5, -7.4, 10.6)],
                      [2.2, 3.1, 2.4, 3.1, 2.2], [2.6, 3.0, 2.6, 3.0, 2.6], body, n=26, sides=14)]   # a frown in stone
        for s in (-1, 1):
            lumps.append(ball(5.0, body, at=(s * 9.6, -7.2, -1.6), scale=(0.95, 0.9, 0.9), detail=4))
            lumps.append(loft([(s * 9, 0, 6), (s * 19, 1, 11.5), (s * 29, 3, 16)], [6.0, 5.0, 0.3], [2.6, 1.9, 0.3], body, n=18, sides=16))
            lumps.append(loft([(s * 6.5, -2, 13), (s * 9.5, -2.6, 20), (s * 8.0, -5, 26)], [3.4, 2.4, 0.3], [3.4, 2.4, 0.3], body, n=16, sides=12))
        clay(lumps, body, voxel=0.62, smooth=4)
        for s in (-1, 1):
            # ears hollowed, horns ringed
            loft([(s * 13, -2.0, 7.6), (s * 19, -1.4, 11), (s * 25, 0.4, 14)], [2.2, 2.6, 0.2], [0.9, 0.9, 0.2], mat('#5A4A62', rough=0.8), n=12, sides=12)
            ball(3.7, deep, at=(s * 5.9, -10.6, 4.6), scale=(1.15, 0.7, 0.85), detail=4)
            ball(2.7, glow('#FFB01E', 1.6, '#5A2A00'), at=(s * 5.8, -12.0, 4.2), scale=(1.15, 0.6, 0.85), detail=4)
            ball(1.1, mat('#2A0E04', rough=0.3, coat=1.0), at=(s * 5.2 - 0.4, -13.5, 4.1), scale=(0.7, 0.5, 1.25), detail=3)
            ball(1.0, deep, at=(s * 1.9, -17.2, 1.4), scale=(0.9, 0.6, 0.8), detail=3)
            # the mouth turns down
        tube([(-9.0, -12.6, -7.4), (-5, -15.0, -5.4), (0, -15.6, -4.8), (5, -15.0, -5.4), (9.0, -12.6, -7.4)], 0.9, deep, radii=[0.4, 1, 1, 1, 0.4])
        for s in (-1, 1):
            loft([(s * 3.0, -15.0, -5.0), (s * 3.0, -15.6, -7.6)], [1.1, 0.2], [0.9, 0.2], tusk, n=6, sides=10)
    _his(make)


def gargoyle_jaw():
    body = slate()
    tusk = stone('#B0A890', '#E8E0C8', '#F6F0DE', '#FFFDF0', rough=0.45, soot='#6A5A48')

    def make():
        clay([loft([(-10.4, -5, -4.6), (-7.5, -12.4, -8.4), (0, -15.4, -9.0), (7.5, -12.4, -8.4), (10.4, -5, -4.6)],
                   [2.6, 3.4, 3.8, 3.4, 2.6], [2.8, 3.4, 3.4, 3.4, 2.8], body, n=26, sides=14),
              ball(6.5, body, at=(0, -8, -9), scale=(1.3, 1, 0.5), detail=4)], body, voxel=0.62, smooth=3)
        ball(7.2, mat('#2A1018', rough=0.9), at=(0, -8.4, -4.6), scale=(1.12, 0.86, 0.62), detail=4)
        ball(3.6, mat('#A8485A', rough=0.4, coat=0.5), at=(0, -13.4, -5.8), scale=(1.2, 0.8, 0.4), detail=4)
        for s in (-1, 1):
            loft([(s * 7.0, -13.4, -7.0), (s * 7.7, -15.0, -2.6), (s * 7.2, -15.0, 0.6)], [1.9, 1.5, 0.2], [1.7, 1.4, 0.2], tusk, n=12, sides=12)
    _his(make)


def gargoyle_haft():
    pb, br = lead(), brass()

    def pommel():
        lathe([(6.6, z(5)), (9.2, z(7.5)), (9.2, z(10.5)), (6.0, z(13)), (3.4, z(14))], slate())
        L.set_gem(4.2, 5.2, gem('#B05CF5', 0.4), br, at=(0, -4.8, z(18.5)))
        ball(5.2, slate(), at=(0, 0.6, z(18.5)), detail=4)

    haft(oak(), leather('#33384C'), mat('#A8B0C4', rough=0.5), pb, pommel=pommel)
    # a stem of ivy that has climbed the haft
    vine = mat('#5A4A22', rough=0.7)
    tube(helix(z(-34), z(-54), 6.0, 1.3, phase=-2.6), 0.9, vine)
    leaf = L.worked('#2E5A18', '#5E9A2A', '#90C444', edge='#C8E878', rough=0.4, coat=0.4, strength=0, dirt=0.3)
    for x, y, r in ((-5, -50, 20), (4.8, -44, -40), (-3.0, -39, 50)):
        plate([(0, -5), (4, -2.4), (3.0, 0.4), (4.4, 3.4), (1.6, 3.4), (0, 6.4), (-1.6, 3.4), (-4.4, 3.4), (-3.0, 0.4), (-4, -2.4)],
              1.0, leaf, at=(x, -7.2, z(y)), rot=(10, r, 0), bevel=0.4)


def gargoyle_chip():
    m = slate()
    plate([(-15, -6), (-4, -12), (12, -8), (17, 3), (5, 12), (-11, 9)], 7, m, rot=(24, 0, 34), bevel=1.6)


# ====================================================================== RARE: windmill
TILT_W = (9, 0, 24)
HUB = Vector((1, -30, 6))


def whitewash(axis='x'):
    return L.worked('#D2CDBE', '#FBF8EE', '#FFFFFF', edge='#D0A878', rough=0.6, coat=0.05, grain=axis, scale=1.0, strength=0.25, wear=0.5, dirt=0.5, soot='#7A6048', reach=3.0)


def blue_paint(axis='x'):
    return L.worked('#22456A', '#3F78B0', '#6AA4D4', edge='#D0E4F4', rough=0.42, coat=0.3, grain=axis, strength=0.2, soot='#12202E')


def windmill_head():
    white, blue, br, ir = whitewash(), blue_paint(), brass(), iron()
    gran = stone('#7E7468', '#B4A896', '#CEC4B2', '#F2EADC', soot='#3A2E26', strength=0.25)
    wal = walnut('x')
    with head(TILT_W):
        # clapboards, each lapping the one below
        for i in range(8):
            w = 56 - i * 0.5
            box(w, 40 - i * 0.3, 5.7, white, at=(1, 0, -18.4 + i * 4.9), rot=(0, 0, 0), bevel=0.8, taper=(0.978, 0.962))
        for s in (-1, 1):
            box(4.4, 42, 41, blue, at=(1 + s * 27, 0, -1), bevel=1.0)
        # the gable front in upright boards, and a curved shingle roof
        gable = [(-27, 0), (27, 0), (22, 11), (12, 20), (0, 25.5), (-12, 20), (-22, 11)]
        plate(gable, 38, whitewash('z'), at=(1, 0, 19), bevel=0.6)
        for k in range(-4, 5):
            hgt = 25 - abs(k) * 4.6
            tube([(1 + k * 5.4, -19.6, 19.4), (1 + k * 5.4, -19.6, 19 + hgt)], 0.4, mat('#8A8478', rough=0.8))
        curve_ = [(31.5, -3), (28, 7.5), (22.5, 15), (13, 24), (0, 30)]
        for s in (-1, 1):
            dense = spline([(x, 0, y) for x, y in curve_], 8)
            for j, (a, b) in enumerate(zip(dense, dense[1:])):
                mid = (a + b) / 2
                ang = math.degrees(math.atan2(b.z - a.z, -(b.x - a.x)))
                for q in range(6):
                    box((b - a).length + 3.4, 8.2, 2.7, blue, at=(1 + s * mid.x, -20.5 + q * 8.2 + (0.0 if j % 2 else 1.0), 19 + mid.z + 0.4),
                        rot=(0, s * (ang + 7), 0), bevel=0.7)
        box(7, 50, 5, blue, at=(1, 0, 49), bevel=1.6)
        # a lit window left and right of the shaft, a round one under the gable
        for x in (-16.5, 18.5):
            box(9, 2, 12, glow('#FFC24A', 1.1, '#8A4A10'), at=(x, -19.8, -8), bevel=0.4)
            for q in ((x, -14.6, 11.4, 2.0), (x, -1.4, 11.4, 2.0)):
                box(q[2], 3, q[3], blue, at=(q[0], -20.6, q[1]), bevel=0.5)
            for d in (-5, 0, 5):
                box(1.7 if d else 1.1, 3, 13, blue, at=(x + d, -20.6, -8), bevel=0.4)
            box(9, 2.6, 1.1, blue, at=(x, -20.6, -8), bevel=0.3)
        # the millstone is the face: grooved, hooped in iron
        bar(-32, 13, 12, wal, bevel=1.0)
        torus(13.2, 1.5, br, at=(-31, 0, 0), rot=(0, 90, 0))
        bar(-44, 24.5, 14, gran, bevel=2.4, sides=72)
        torus(24.6, 1.6, ir, at=(-41.5, 0, 0), rot=(0, 90, 0))
        torus(24.6, 1.6, ir, at=(-46.5, 0, 0), rot=(0, 90, 0))
        groove = mat('#5A4C40', rough=0.9)
        for i in range(10):
            a = TAU * i / 10
            tube([(-51.1, 7 * math.cos(a), 7 * math.sin(a)), (-51.2, 14 * math.cos(a + 0.22), 14 * math.sin(a + 0.22)),
                  (-51.0, 21.5 * math.cos(a + 0.3), 21.5 * math.sin(a + 0.3))], 0.9, groove)
        bar(-51.4, 6.2, 3.4, br, bevel=0.9)
        # a wooden cog behind
        bar(33, 9, 12, wal, bevel=1.0)
        g = L.gear(18, 12, 7, wal, at=(40, 0, 0), rot=(0, 0, 90), hub=br)
        # the sail shaft
        cyl(5.4, 14, br, at=(HUB.x, -24, HUB.z), rot=(90, 0, 0), bevel=1.2)
        socket_ = 9.8
        cyl(socket_, 11, br, at=(0, 0, -25.5), bevel=1.6)
        torus(socket_ + 0.4, 1.4, br, at=(0, 0, -29.6))


def windmill_sails():
    """Four lattice sails, square to the camera and centred: the game turns them."""
    wood_, cloth, br = walnut('z'), None, brass()
    cloth = L.worked('#CFC2A4', '#F6EEDA', '#FFFAEE', rough=0.75, relief='fine', strength=0.12, dirt=0.25, wear=0, soot='#A08860')
    blue = mat('#3F86C8', rough=0.6)
    for i in range(4):
        def arm():
            loft([(0, 0, 3), (0, 0, 24), (0, 0, 45)], [2.2, 1.7, 1.2], [2.0, 1.5, 1.1], wood_, n=14, sides=10, power=0.7)
            for x in (6.0, 12.0):
                box(1.2, 1.2, 31, wood_, at=(x, -0.2, 28), bevel=0.3)
            for q in range(7):
                box(14.4, 1.2, 1.2, wood_, at=(6.0, -0.4, 12.6 + q * 5.15), bevel=0.3)
            box(4.2, 1.0, 31, wood_, at=(-3.0, 0.2, 28), bevel=0.3)

            def sail(u, v):
                x, zz = 1.6 + 11.6 * v, 13.4 + 29.4 * u
                return (x, -0.7 - 2.6 * math.sin(PI * v) * math.sin(PI * u), zz), None
            o = surface(16, 10, sail, cloth, wrap=False)
            m = o.modifiers.new('t', 'SOLIDIFY')
            m.thickness = 0.8 * U
            box(11, 1.4, 3.0, blue, at=(7, 0.6, 41.0), bevel=0.4)
            box(11, 1.4, 2.0, blue, at=(7, 0.6, 15.4), bevel=0.4)
        turned(L.collect(arm), rot=(0, 38 + 90 * i, 0), scale=1.12)
    cyl(6.4, 6, br, at=(0, -1, 0), rot=(90, 0, 0), bevel=1.6)
    torus(6.2, 1.1, br, at=(0, -4, 0), rot=(90, 0, 0))
    jewel(4.0, 4.0, gem('#2F86F0', 0.4), at=(0, -4.6, 0), sides=8)


def windmill_vane():
    # rounder and deeper than the fittings: a flat bird would give the key light back as one plain yellow
    br = L.worked('#6E3A08', '#D98E22', '#F2B84A', edge='#FFE7A4', metal=1.0, rough=0.23, coat=0.25, strength=0, soot='#3A1804', dirt=0.75)
    cut = mat('#4A2206', metal=0.6, rough=0.6)
    with head(TILT_W):
        x, y = 1, -2
        cyl(1.1, 16, br, at=(x, y, 57), bevel=0.3)
        ball(3.0, br, at=(x, y, 52.5), detail=4)
        tube([(x - 16, y, 63), (x + 15, y, 63)], 1.15, br)
        # arrow and flight: ridged like a cut gem, so each half has its own light
        for up in (1, -1):
            loft([(x - 25, y - 0.6, 63), (x - 19.5, y - 0.2, 63 + up * 1.7), (x - 13.6, y, 63 + up * 3.0)], [0.2, 1.9, 3.1], [0.5, 1.5, 1.3], br, n=14, sides=20)
            for i in range(3):
                loft([(x + 9.5 + i * 3.6, y - 0.4, 63 + up * 0.4), (x + 12.2 + i * 3.6, y - 0.6, 63 + up * 3.4), (x + 14.4 + i * 3.6, y - 0.4, 63 + up * 6.2)],
                     [1.5, 2.1, 0.5], [1.3, 1.2, 0.4], br, n=14, sides=16)

        def at_(a, b, d=0.0):
            return (x + a, y - d, 64 + b)

        # the cockerel, beaten out of sheet: breast, neck, sickle feathers, comb
        with_ = dict(n=26, sides=24)
        loft([at_(0.2, -0.6), at_(0.3, 1.6)], [1.7, 2.6], [1.5, 1.9], br, n=8, sides=20)
        loft([at_(-5.6, 9.4), at_(-3.2, 5.8, 0.4), at_(1.4, 4.6, 0.6), at_(6.2, 6.6, 0.4), at_(8.8, 9.2)], [2.2, 4.2, 5.0, 3.8, 1.8], [1.6, 2.7, 3.1, 2.4, 1.4], br, **with_)
        loft([at_(-2.6, 5.4, 0.3), at_(-5.0, 9.6, 0.5), at_(-5.2, 13.0, 0.5), at_(-5.6, 15.6, 0.4)], [4.4, 3.4, 2.5, 2.3], [2.4, 2.4, 2.1, 1.9], br, **with_)
        ball(2.7, br, at=at_(-6.0, 15.6, 0.5), scale=(1.05, 0.8, 0.95), detail=4)
        loft([at_(-7.8, 15.6, 0.5), at_(-11.4, 14.6, 0.3)], [1.35, 0.15], [1.1, 0.15], br, n=8, sides=16)
        for a, b, r in ((-7.6, 18.6, 1.15), (-5.6, 19.6, 1.35), (-3.6, 18.7, 1.15)):
            loft([at_(-5.8, 16.4, 0.3), at_(a, b, 0.3)], [1.3, r * 0.75], [1.0, 0.8], br, n=8, sides=16)
        loft([at_(-7.4, 13.8, 0.9), at_(-7.9, 11.4, 1.0)], [0.7, 1.15], [0.7, 0.9], br, n=8, sides=14)
        for top, tip, r in (((10.4, 15.0), (6.4, 20.2), 1.9), ((14.2, 14.4), (12.4, 21.4), 2.0), ((16.4, 11.4), (17.8, 18.2), 1.9), ((15.4, 7.6), (20.2, 12.0), 1.7)):
            loft([at_(6.0, 7.4, 0.2), at_((6 + top[0]) / 2 + 1.2, (7.4 + top[1]) / 2 - 0.6, 0.5), at_(*top, 0.5), at_(*tip, 0.2)], [2.2, 2.3, r, 0.2], [1.3, 1.6, 1.4, 0.2], br, **with_)
        # a wing laid over the body, its feathers cut in with a graver
        loft([at_(-2.6, 7.0, 2.4), at_(1.8, 5.4, 3.4), at_(7.4, 7.6, 2.4)], [1.6, 2.9, 0.3], [0.8, 1.2, 0.3], br, **with_)
        for i in range(3):
            tube([at_(0.0 + i * 1.7, 7.2 - i * 0.2, 4.0), at_(1.5 + i * 1.7, 5.7, 4.5 - i * 0.25), at_(3.4 + i * 1.3, 5.2 + i * 0.5, 4.1 - i * 0.35)], 0.28, cut)
        ball(0.95, gem('#E5324A', 0.4), at=at_(-6.4, 16.2, 2.6), detail=3)


def windmill_haft():
    br = brass()

    def pommel():
        cyl(8.6, 5.5, stone('#7E7468', '#B4A896', '#CEC4B2', '#F2EADC', soot='#3A2E26'), at=(0, 0, z(8.8)), bevel=1.6)
        torus(8.6, 0.9, br, at=(0, 0, z(8.8)))
        ball(3.6, br, at=(0, 0, z(13)), detail=4)

    haft(oak(), leather('#2F5E8C'), mat('#F0E6D0', rough=0.6), br, pommel=pommel)


def windmill_grain():
    """An ear's worth: one plump grain."""
    m = L.worked('#A86A18', '#E8AE3C', '#FFD878', edge='#FFF0B8', rough=0.35, coat=0.5, strength=0, dirt=0.3)
    loft([(-13, 0, 0), (-4, 0, 0.6), (6, 0, 0.4), (14, 0, 0)], [1.0, 7.4, 6.8, 0.6], [1.0, 6.4, 6.0, 0.6], m, n=30, sides=22)
    loft([(-9, -5.6, 0.4), (0, -7.0, 0.8), (9, -5.2, 0.4)], [0.2, 0.9, 0.2], [0.2, 0.6, 0.2], mat('#8A5010', rough=0.6), n=14, sides=10)


# ====================================================================== RARE: gramophone
TILT_P = (17, 0, 20)
THROAT = Vector((25, 11, 17))
DISC = Vector((-7, -2, 20.6))


def gramophone_head():
    wal, br = walnut('x'), brass()
    dark = walnut('x')
    with head(TILT_P):
        box(78, 42, 26, wal, at=(1, 0, -3), bevel=1.6)
        box(84, 48, 4.4, dark, at=(1, 0, -17), bevel=1.6)
        box(82, 46, 3.4, dark, at=(1, 0, 10.6), bevel=1.4)
        box(76, 40, 3.4, dark, at=(1, 0, 13.6), bevel=1.2)
        for sx in (-1, 1):  # brass corners and feet
            for zz in (-13.2, 8.2):
                ball(2.6, br, at=(1 + sx * 38.6, -21, zz), scale=(1, 1, 1), detail=4)
            tube([(1 + sx * 38.8, -21, -13), (1 + sx * 38.8, -21, 8)], 1.4, br)
        # front: a sunk panel with scrolls about a sapphire
        plate([(-28, -8), (28, -8), (28, 8), (-28, 8)], 1.4, walnut('z'), at=(1, -21, -3), bevel=0.4)
        tube([(1 - 28, -21.8, -11), (1 + 28, -21.8, -11), (1 + 28, -21.8, 5), (1 - 28, -21.8, 5)], 0.9, br, closed=True, smooth=False)
        for s in (-1, 1):
            scroll(1 + s * 12.5, -2.0, 5.4, 1.5, br, depth=-22.4, radius=1.0, phase=PI if s > 0 else 0, hand=s)
            scroll(1 + s * 21.5, -4.4, 3.4, 1.3, br, depth=-22.4, radius=0.8, phase=0 if s > 0 else PI, hand=-s)
        L.set_gem(5.2, 5.2, gem('#2F86F0', 0.4), br, at=(1, -23, -3))
        # the striking face
        bar(-41, 15.5, 5, dark, zz=-3, bevel=1.2)
        bar(-46, 17.5, 8, br, zz=-3, bevel=2.2, sides=64)
        torus(12.5, 1.1, brass(0.3), at=(-50, 0, -3), rot=(0, 90, 0))
        bar(-49.6, 5.0, 3.0, gem('#2F86F0', 0.3), zz=-3, bevel=1.4)
        # the winding shaft on the other end
        bar(43, 4.6, 6, br, zz=-2, bevel=1.0)
        # platter
        cyl(5, 4, br, at=(DISC.x, DISC.y, 16), bevel=0.8)
        cyl(25.5, 2.4, br, at=(DISC.x, DISC.y, 17.6), bevel=0.8, sides=72)
        cyl(9.6, 10, br, at=(0, 0, -23), bevel=1.6)
        torus(10.0, 1.5, br, at=(0, 0, -27))


def disc_model():
    """A shellac disc about its own centre, lying in the XY plane, face up."""
    shellac = mat('#1E1216', rough=0.24, coat=0.9)
    n, l, p = K._nodes(shellac)
    ring_ = lathe([(26.0, -1), (26.4, 0), (25.8, 0.9), (0.2, 0.9)], shellac, sides=96)
    parts = [ring_]
    for r in (23.6, 21.4, 19.2, 17, 14.8, 12.6, 10.8):
        parts.append(torus(r, 0.32, mat('#4A2E34', rough=0.2, coat=1.0), at=(0, 0, 0.85)))
    parts.append(cyl(8.8, 0.8, mat('#D8343E', rough=0.45, coat=0.4), at=(0, 0, 1.2), bevel=0.2))
    parts.append(torus(6.9, 0.35, brass(), at=(0, 0, 1.7)))
    for a in (0, 180):  # marks that make the turning visible
        parts.append(box(4.4, 1.6, 0.5, mat('#FFE9B8', rough=0.5), at=(4.6 * math.cos(math.radians(a)), 4.6 * math.sin(math.radians(a)), 1.7), bevel=0.2))
    # a wedge of light on the grooves
    parts.append(ball(1.7, brass(), at=(0, 0, 1.8), detail=4))
    return parts


def gramophone_disc():
    """Seen square from above; the game lays it down and spins it."""
    turned(disc_model(), rot=(90, 0, 0))


def gramophone_horn():
    br = brass(0.16)
    inner = L.worked('#8A3A08', '#F0A030', '#FFD070', edge='#FFF0B8', metal=1.0, rough=0.2, coat=0.4, strength=0, dirt=0.75, soot='#3A1206', reach=16)
    with head(TILT_P):
        # neck
        t = Vector(THROAT)
        cyl(5.6, 5, br, at=tuple(t), bevel=1.2)
        path = [tuple(t), (28, 13, 31), (26, 13.5, 45), (17, 9.6, 51)]
        tube(path, 3.4, br, radii=[1, 1.0, 1.15, 1.4])
        for k in (path[1], path[2]):
            ball(4.5, br, at=k, scale=(1, 1, 0.5), detail=4)
        # the bell, a morning glory of ten petals, looking left and at the player
        c = Vector((-9, -9, 56))
        axis = (c - Vector((18, 10, 51))).normalized()
        length = (c - Vector((18, 10, 51))).length
        quat = axis.to_track_quat('Z', 'Y')
        prof = [(0.0, 4.6), (0.18, 5.6), (0.38, 7.6), (0.56, 11.0), (0.72, 16.0), (0.86, 22.4), (0.95, 27.2), (1.0, 30.0)]
        flow = spline([(r, 0, k * length) for k, r in prof], 40)

        def bell(off, skin):
            def f(u, v):
                q = flow[min(39, int(round(u * 39)))]
                a = v * TAU
                w = 0.5 + 0.5 * math.cos(a * 10)
                rr = q.x * (1 + 0.075 * (w - 0.5) * u ** 1.5) + off
                zz = q.z - 3.2 * u ** 6 * (1 - w)
                p = quat @ Vector((rr * math.cos(a), rr * math.sin(a), zz)) + Vector((18, 10, 51))
                return tuple(p), None
            return surface(40, 160, f, skin, caps=False)
        bell(0.7, br)
        bell(-0.3, inner)
        # a dark throat and the rolled rim
        o = ball(5.4, mat('#2A0C04', rough=0.9), at=tuple(Vector((18, 10, 51)) + axis * length * 0.12), detail=4)
        rim = []
        for i in range(120):
            a = TAU * i / 120
            w = 0.5 + 0.5 * math.cos(a * 10)
            rr = 30.0 * (1 + 0.075 * (w - 0.5)) + 0.2
            rim.append(tuple(quat @ Vector((rr * math.cos(a), rr * math.sin(a), length - 3.2 * (1 - w))) + Vector((18, 10, 51))))
        tube(rim, 1.25, br, closed=True, res=2)
        for i in range(10):  # a seam in every fold
            a = TAU * (i + 0.5) / 10
            seam = []
            for j in (12, 20, 28, 34, 38):
                q = flow[j]
                u = j / 39
                rr = q.x * (1 - 0.0375 * u ** 1.5) - 0.7
                seam.append(tuple(quat @ Vector((rr * math.cos(a), rr * math.sin(a), q.z - 3.2 * u ** 6)) + Vector((18, 10, 51))))
            tube(seam, 0.55, br, radii=[0.3, 0.7, 1, 1, 1])
        # tone arm and needle
        tube([(25, 9, 23), (18, -6, 25.5), (11, -12, 24.5)], 1.7, br, radii=[1.2, 1, 1])
        cyl(4.2, 3.2, br, at=(9.6, -13.4, 24.4), rot=(66, 0, 30), bevel=0.8)
        tube([(9.4, -14, 23), (8.6, -15, 21.6)], 0.6, iron())


def gramophone_crank():
    br, wal = brass(), walnut('z')
    with head(TILT_P):
        tube([(44, 0, -2), (49, 0, -2), (50.5, 0, -8), (50.5, 0, -16)], 1.7, br)
        ball(2.6, br, at=(50.5, 0, -16.5), detail=4)
        lathe([(1.8, 0), (3.2, 2), (3.4, 6), (2.6, 9.5), (0.6, 10.4)], wal, at=(52, 0, -16.5), rot=(0, 90, 0))


def gramophone_haft():
    br = brass()

    def pommel():
        lathe([(6.6, z(5.5)), (8.8, z(8)), (8.8, z(10)), (5.6, z(12)), (3.6, z(13))], br)
        lathe([(3.6, z(13)), (6.8, z(17)), (7.6, z(20)), (6.4, z(23)), (0.4, z(24))], walnut('z'))

    haft(walnut('z'), leather('#1E3E78'), mat('#F2C050', metal=1.0, rough=0.3), br, pommel=pommel)
    for y in (-42, -60):
        torus(5.6, 1.2, br, at=(0, 0, z(y)))


def gramophone_note():
    br = brass(0.18)
    ball(9.5, br, at=(-6, 0, -16), scale=(1.25, 0.72, 0.9), rot=(0, -22, 0), detail=5)
    tube([(4.6, 0, -13), (4.6, 0, 22)], 2.1, br)
    loft([(4.6, 0, 22), (12, 0, 14), (17, 0, 6), (13, 0, -2)], [4.4, 4.0, 2.8, 0.3], [2.0, 1.8, 1.4, 0.3], br, n=22, sides=14, power=0.8)


# ====================================================================== COMMON: cobbler
TILT_C = (8, 0, 16)
HINGE = Vector((-9, 0, -19))


def boot_leather(dark='#4A2412', main='#7E4320', light='#B8733C', edge='#DDA268'):
    m = L.worked(dark, main, light, edge=edge, rough=0.48, coat=0.3, relief='pebble', strength=0.12, wear=0.6, dirt=0.65, soot='#241008', scale=1.0)
    return m


def cobbler_head():
    hide, thread, br = boot_leather(), mat('#F2D8A4', rough=0.7), brass()
    dark = boot_leather('#2E150A', '#5E3018', '#7C4524', '#A87044')
    red = mat('#D8303A', rough=0.55, coat=0.2)
    with head(TILT_C):
        # foot, instep and leg melted together; years of walking have creased the ankle
        def sag(u, a):
            return math.sin(u * 30 + 1.6 * math.sin(a + 0.6)) * max(0.0, 1 - abs(u - 0.42) / 0.36)
        foot = loft([(-41, 0, -8), (-34, 0, -5), (-22, 0, -2.5), (-8, 0, 1), (8, 0, 2), (20, 0, -2), (27.5, 0, -6)],
                    [9.0, 12.0, 14.6, 17.5, 18.0, 17.0, 13.0], [11.0, 15.6, 17.0, 14.6, 13.6, 13.4, 9.0], hide, n=80, sides=40, normal=(0, -1, 0),
                    cross=lambda u, a: (1 + 0.035 * math.sin(u * 74) * max(0.0, 1 - abs(u - 0.42) / 0.14),) * 2)
        leg = loft([(7, 0, -2), (8.5, 0, 14), (10.5, 0, 28), (12, 0, 42)], [18.5, 17.5, 17.2, 18.0], [13.0, 13.0, 13.8, 15.0], hide, n=70, sides=40,
                   cross=lambda u, a: (1 + 0.045 * sag(u, a), 1 + 0.06 * sag(u, a)))
        cut = box(120, 60, 24, hide, at=(0, 0, -29.5), bevel=0.2)
        o = clay([foot, leg], hide, voxel=0.8, smooth=5)
        bpy.context.view_layer.update()
        m = o.modifiers.new('flat', 'BOOLEAN')   # a flat underside for the sole
        m.operation, m.solver, m.object = 'DIFFERENCE', 'FLOAT', cut
        cut.hide_render = True
        for f in o.data.polygons:
            f.use_smooth = True
        # welt, and under it the gap the sole flaps from
        def rim(k, zz):
            pts = [(-42, 0), (-38, 10.6), (-26, 16), (-10, 14.6), (6, 12.6), (20, 12.6), (27, 7), (28.5, 0)]
            full = pts + [(x, -y) for x, y in reversed(pts[1:-1])]
            return [(x * 1.0 + 0, y * k, zz) for x, y in full]
        tube(rim(1.02, -16.6), 1.9, dark, closed=True)
        stitches([p for p in rim(1.1, -14.7) if p[1] <= 0.1 and p[0] < 24][::-1], thread, r=0.65, dash=2.4, gap=1.6)
        # heel stack: lifts of leather, dull at the cut edge, so the cool rim light finds nothing to shine on
        for i in range(5):
            lift = L.worked('#2A1208', '#6E3A1A' if i % 2 else '#54290F', '#92582A', edge='#C08848', rough=0.82, coat=0.0, relief='fine', strength=0.2, dirt=0.5)
            lift.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.12
            k = 1 - 0.018 * i
            plate([(-9 * k, -1.15), (9 * k, -1.15), (9 * k, 1.15), (-9 * k, 1.15)], 25 * k, lift, at=(19.5, 0, -18.2 - 2.35 * i), bevel=0.45)
        shade = box(1, 34, 16, dark, at=(4.5, 4, -25))   # stands in the cyan rim light, unseen
        shade.visible_camera = shade.visible_glossy = shade.visible_diffuse = False
        # a steel toe, riveted
        toe = loft([(-46.5, 0, -8.4), (-40, 0, -6.4), (-31, 0, -4.8)], [8.6, 12.6, 14.0], [10.4, 15.6, 17.2], iron(), n=24, sides=40, power=0.96)
        cut2 = box(60, 60, 20, hide, at=(-40, 0, -27.0), bevel=0.2)
        m = toe.modifiers.new('flat', 'BOOLEAN')
        m.operation, m.solver, m.object = 'DIFFERENCE', 'EXACT', cut2
        cut2.hide_render = True
        for d in (12, 42, 72, 102):
            a = math.radians(d)
            ball(1.35, br, at=(-32.6, -17.0 * math.cos(a), -4.8 + 13.8 * math.sin(a)), detail=3)
        # facing with eyelets and red laces, on the instep that looks at us
        rows = [((-10, -13.0, 12.5), (-5.5, -15.0, 9.6)), ((-7.0, -12.0, 19.0), (-1.4, -14.4, 16.2)), ((-5.2, -11.0, 26), (1.2, -14.2, 24)),
                ((-5.0, -11.0, 33), (1.6, -14.8, 31.6))]
        # tongue
        loft([(-9.5, -1, 10), (-7.0, -1, 22), (-5.0, -1, 34), (-6.0, -1, 43), (-9.5, -1, 49)], [2.4, 3.0, 3.2, 2.8, 1.8], [9, 9.6, 10.4, 10.4, 8.6], boot_leather('#5A2A12', '#A8622E', '#CC8648', '#ECBC80'), n=24, sides=20)
        for a, b in rows:
            for q in (b,):
                torus(1.9, 0.75, br, at=q, rot=(90, 0, -18))
        for i, (a, b) in enumerate(rows):
            tube([(a[0] - 3.6, a[1] + 8, a[2] + 2.6), (a[0] - 1.0, a[1] - 1.8, a[2] + 0.8), (b[0], b[1] - 1.2, b[2])], 1.35, red)
            if i < 3:
                c = rows[i + 1][0]
                tube([(b[0], b[1] - 0.6, b[2]), ((b[0] + c[0]) / 2 - 1.4, (b[1] + c[1]) / 2 - 3.0, (b[2] + c[2]) / 2 + 0.4), (c[0] - 3.2, c[1] + 4, c[2] + 1.8)], 1.35, red)
        # the bow
        k = Vector((-1.5, -17.2, 35.6))
        for s, dz in ((-1, 6), (1, 4)):
            tube([tuple(k), (k.x + s * 6, k.y - 1.6, k.z + dz), (k.x + s * 10.5, k.y - 0.6, k.z + dz * 0.3), (k.x + s * 6, k.y - 0.4, k.z - 2.0), tuple(k)], 1.35, red)
            tube([tuple(k), (k.x + s * 3.4, k.y - 1.0, k.z - 6), (k.x + s * 5.6, k.y - 0.4, k.z - 12 - s)], 1.25, red)
            ball(1.5, br, at=(k.x + s * 5.7, k.y - 0.4, k.z - 12.6 - s), scale=(0.8, 0.8, 1.5), detail=3)
        ball(2.3, red, at=tuple(k), detail=3)
        # cuff, folded over; seams; a patch
        cuff = [(12.2 + 18.4 * math.cos(TAU * i / 28), 15.6 * math.sin(TAU * i / 28), 41.5 + 1.2 * math.cos(TAU * i / 28)) for i in range(28)]
        tube(cuff, 2.9, dark, closed=True)
        stitches([(-3.6, -8, 37), (6, -14.4, 36.8), (16, -15.2, 37), (27, -8.6, 37.4)], thread, r=0.6)
        stitches([(24.4, -9.6, 33), (21.6, -11.4, 24), (21.0, -11.6, 14), (21.4, -11.2, 4), (22.0, -11.4, -8)], thread, r=0.6)
        patch = [(-7, -6), (6.4, -7), (7.4, 5.6), (-6, 6.8)]
        plate(patch, 2.2, boot_leather('#6A4A2A', '#C09058', '#DCB07A', '#F6DDB0'), at=(13.0, -13.9, 14), rot=(3, 0, 10), bevel=0.7)
        ring_ = patch + [patch[0]]
        for a, b in zip(ring_, ring_[1:]):
            ax, bx = [Vector((q[0] * 0.82, 0, q[1] * 0.82)) for q in (a, b)]
            for j in range(4):
                p0, p1 = ax.lerp(bx, (j + 0.2) / 4), ax.lerp(bx, (j + 0.75) / 4)
                c_, s_ = math.cos(math.radians(10)), math.sin(math.radians(10))
                f = lambda p: (13.0 + p.x * c_, -15.4 + p.x * s_, 14 + p.z)
                tube([f(p0), f((p0 + p1) / 2), f(p1)], 0.55, thread)
        # the wooden last looks out of the top, nailed fast
        last = oak('z')
        lathe([(13.5, 34), (13.5, 44), (12.0, 48), (7.2, 50.5), (5.2, 54), (6.8, 58), (6.6, 61), (4.0, 63), (0.4, 63.4)], last, at=(12, 0, 0), sides=48)
        torus(5.6, 1.2, br, at=(12, 0, 53.4))


def cobbler_sole():
    tan = L.worked('#6A3E1E', '#B47A44', '#D29C62', edge='#F0C890', rough=0.5, coat=0.15, grain='x', strength=0.2, dirt=0.5)
    ir = iron()
    out = [(-44, 0), (-39.5, 11), (-27, 16.8), (-12, 15.4), (-6, 14.6)]
    full = out + [(x, -y) for x, y in reversed(out[1:])] + []
    with head(TILT_C):
        # an XZ outline turned flat
        plate([(x, y) for x, y in full], 4.4, tan, at=(0, 0, -20.6), rot=(90, 0, 0), bevel=1.2)
        for x, y in ((-40.5, -4), (-36, -10.4), (-28, -14), (-19, -14), (-40.5, 4), (-11, -12.6)):
            cyl(0.9, 4.6, ir, at=(x, y, -17.0), r2=0.25, bevel=0.1, sides=16)


def cobbler_haft():
    br, ok = brass(), oak()

    def pommel():
        lathe([(6.6, z(5)), (7.8, z(8)), (7.4, z(13)), (5.0, z(16)), (0.6, z(17))], ok)

    haft(ok, boot_leather(), mat('#F2D8A4', rough=0.7), br, pommel=pommel)
    lathe([(6.6, z(-44)), (9.6, z(-48)), (10.6, z(-53)), (10.6, z(-60))], ok)
    torus(10.5, 1.2, br, at=(0, 0, z(-54)))


def cobbler_scrap():
    hide = boot_leather()
    plate([(-14, -7), (2, -11), (15, -4), (11, 8), (-4, 10), (-13, 5)], 3.4, hide, rot=(20, 0, 26), bevel=1.0)
    stitches([(-10, -4, -4), (2, -4.6, -7), (11, -3.0, -2)], mat('#F2D8A4', rough=0.7), r=0.8)


def cobbler_nail():
    ir = L.worked('#8A5410', '#F2B23A', '#FFD676', edge='#FFF0B8', metal=1.0, rough=0.25, strength=0, dirt=0.4)
    def make():
        cyl(6.5, 3, ir, at=(0, 0, 15), bevel=1.0)
        cyl(0.7, 28, ir, at=(0, 0, 0), r2=2.6, bevel=0.1, sides=12)
    group(L.collect(make), rot=(12, 38, 0))


# ---------------------------------------------------------------- table
# parts in drawing order; loose ones are modelled about their own middle. seat: where a loose part belongs on the head
SKINS = {
    'rosewindow': dict(parts=['haft', 'head', 'lit', 'light', 'pane'], loose=['light', 'pane'], only=['haft', 'head'], bloom=0.35,
                       px={'light': 256, 'pane': 72, 'lit': 300}),
    'gargoyle': dict(parts=['haft', 'wingl', 'wingr', 'head', 'jaw', 'face', 'chip'], loose=['chip'],
                     only=['haft', 'foldl', 'foldr', 'head', 'jaw', 'face'], bloom=0.25, px={'chip': 72}),
    'windmill': dict(parts=['haft', 'vane', 'head', 'sails', 'grain'], loose=['sails', 'grain'], only=['haft', 'vane', 'head'],
                     seat={'sails': (tuple(HUB), TILT_W, (0, 0, 0))}, px={'grain': 56}),
    'gramophone': dict(parts=['haft', 'crank', 'head', 'disc', 'horn', 'note'], loose=['disc', 'note'], only=['haft', 'crank', 'head', 'horn'],
                       seat={'disc': (tuple(DISC), TILT_P, (-90, 0, 0))}, px={'note': 96, 'disc': 200}),
    'cobbler': dict(parts=['haft', 'sole', 'head', 'scrap', 'nail'], loose=['scrap', 'nail'], only=['haft', 'sole', 'head'],
                    px={'scrap': 72, 'nail': 64}),
}


def build(skin, part):
    globals()[f'{skin}_{part}']()


def build_whole(skin):
    spec = SKINS[skin]
    for part in spec['only']:
        build(skin, part)
    for part, (at_, tilt, turn) in spec.get('seat', {}).items():
        inner = turned(L.collect(build, skin, part), rot=turn)
        spin = group([inner], at=at_)
        group([spin], at=(0, 0, HZ), rot=tilt)


def shoot(name, size, samples, fn, *args):
    sc = scene(samples)
    sc.cycles.adaptive_threshold = 0.04
    fn(*args)
    sc.render.resolution_x = sc.render.resolution_y = size
    os.makedirs(os.path.join(SCRATCH, 'raw'), exist_ok=True)
    sc.render.filepath = os.path.join(SCRATCH, 'raw', name + '.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name, flush=True)
    return sc.render.filepath


def raw(skin, part):
    return Image.open(os.path.join(SCRATCH, 'raw', f'{skin}_{part}.png')).convert('RGBA')


def finish(skin, part):
    img = raw(skin, part)
    if (skin, part) == ('rosewindow', 'light'):
        return img.filter(ImageFilter.GaussianBlur(6))  # light on a bench has soft edges and no outline
    if (skin, part) == ('rosewindow', 'lit'):
        return img.filter(ImageFilter.GaussianBlur(1.2))
    return keylined(img, SKINS[skin].get('bloom', 0))


def main():
    mode, names = sys.argv[1], sys.argv[2:] or list(SKINS)
    for name in names:
        skin, _, part = name.partition(':')
        spec = SKINS[skin]
        if mode == 'look':
            shoot(f'{skin}_look', 520, 8, build_whole, skin) if not part else shoot(f'{skin}_look_{part}', 300, 8, build, skin, part)
        elif mode == 'final':
            for p in [part] if part else [*spec['parts'], 'whole']:
                shoot(f'{skin}_{p}', FINAL, 24, *((build_whole, skin) if p == 'whole' else (build, skin, p)))
        elif mode == 'export':
            export(skin, {p: finish(skin, p) for p in spec['parts']}, still=finish(skin, 'whole'), loose=spec['loose'],
                   part_px=spec.get('px'), quality=spec.get('quality', 85))


if __name__ == '__main__':
    main()
