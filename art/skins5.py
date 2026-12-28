"""Treasure Vault skins of version 8, lane 1: firstgem, worldheart and dawnbreaker (Primordial), eclipse and
nebulawhale (Celestial). Same frame and pivot as art/skins.py; the exporter is skins_lib.export.

    python art/skins5.py <skin>[:part] ... [--samples N] [--px N] [--export] [--look PATH]

One part a call takes well under a minute. A Primordial's vein is rendered a second time as light alone
(part 'xvein' from the scene of 'x'): white on nothing, so the game can send its own colours through it.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402
from PIL import Image, ImageChops, ImageDraw, ImageFilter  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
from skins import head  # noqa: E402
import skins_lib as K  # noqa: E402
from skins_lib import *  # noqa: E402,F401,F403

SCRATCH = os.environ.get('GEAR_SCRATCH', '/tmp/skins5')
RAW = os.path.join(SCRATCH, 'raw')
PI, TAU = math.pi, math.tau


# ====================================================================== shared matter
def shape_light(energy=1.0):
    """Black glass shows only what it reflects: a tall window from the left and a low amber one from the right."""
    rig._area((-3.4, -4.6, 1.6), 170 * energy, (1.0, 0.95, 0.86), 1.5)
    rig._area((3.6, -3.4, -1.4), 150 * energy, (1.0, 0.66, 0.34), 1.5)
    rig._area((1.6, -2.6, 4.6), 120 * energy, (0.7, 0.86, 1.0), 1.8)


def obsidian(vein=0.0, scale=1.7, rough=0.09, base='#1B1110', lift=0.03, seed=0.0, width=0.035):
    """Polished black volcanic glass; `vein` > 0 splits it with gold that glows from inside."""
    m = mat(base, metal=0.0, rough=rough, coat=1.0, emit='#5A2A1C', strength=lift, name='obsidian')
    nodes, links, p = m.node_tree.nodes, m.node_tree.links, m.node_tree.nodes['Principled BSDF']
    p.inputs['IOR'].default_value = 1.55
    if not vein:
        return m
    vec = L._coords(nodes, links, (1, 1, 1))
    n = nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 2.6
    n.inputs['Detail'].default_value = 4
    links.new(vec, n.inputs['Vector'])
    add = nodes.new('ShaderNodeVectorMath')
    add.operation = 'MULTIPLY_ADD'
    links.new(n.outputs['Color'], add.inputs[0])
    add.inputs[1].default_value = (0.34,) * 3
    links.new(vec, add.inputs[2])
    off = nodes.new('ShaderNodeVectorMath')
    links.new(add.outputs[0], off.inputs[0])
    off.inputs[1].default_value = (seed, seed * 1.7, seed * 0.6)
    v = nodes.new('ShaderNodeTexVoronoi')
    v.feature = 'DISTANCE_TO_EDGE'
    v.inputs['Scale'].default_value = scale
    links.new(off.outputs[0], v.inputs['Vector'])
    # the vein swells and thins to nothing along its way
    thick = nodes.new('ShaderNodeMapRange')
    n2 = nodes.new('ShaderNodeTexNoise')
    n2.inputs['Scale'].default_value = 1.5
    links.new(off.outputs[0], n2.inputs['Vector'])
    links.new(n2.outputs['Fac'], thick.inputs['Value'])
    thick.inputs['From Min'].default_value, thick.inputs['From Max'].default_value = 0.4, 0.68
    thick.inputs['To Min'].default_value, thick.inputs['To Max'].default_value = 0.0, width
    cut = nodes.new('ShaderNodeMapRange')
    links.new(v.outputs['Distance'], cut.inputs['Value'])
    links.new(thick.outputs[0], cut.inputs['From Max'])
    cut.inputs['From Min'].default_value = 0.0
    cut.inputs['To Min'].default_value, cut.inputs['To Max'].default_value = 1.0, 0.0
    cut.name = 'CRACK'
    mixer = nodes.new('ShaderNodeMix')
    mixer.data_type = 'RGBA'
    links.new(cut.outputs[0], mixer.inputs['Factor'])
    mixer.inputs['A'].default_value = lin(base)
    mixer.inputs['B'].default_value = lin('#FFB52E')
    links.new(mixer.outputs['Result'], p.inputs['Base Color'])
    em = nodes.new('ShaderNodeMix')
    em.data_type = 'RGBA'
    links.new(cut.outputs[0], em.inputs['Factor'])
    em.inputs['A'].default_value = tuple(c * lift for c in lin('#5A2A1C'))[:3] + (1,)
    em.inputs['B'].default_value = tuple(c * vein for c in lin('#FFA41C'))[:3] + (1,)
    links.new(em.outputs['Result'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = 1.0
    return m


def living(strength=1.5):
    """Inlaid living gold: the vein where it is a line of its own."""
    return mat('#FFB52E', metal=0.2, rough=0.3, coat=0.5, emit='#FFA41C', strength=strength, name='vein')


def white_gold(rough=0.16, relief=None):
    return metal('#FFE9BE', rough, relief, 0.12, 0.5)


def warm_gold(rough=0.18):
    return metal('#F6B93C', rough, None, 0.12, 0.5)


def only_veins():
    """Turn the scene into light alone: veins white, all else black but still in the way."""
    for m in bpy.data.materials:
        if not m.use_nodes:
            continue
        nodes, links = m.node_tree.nodes, m.node_tree.links
        out = next((n for n in nodes if n.type == 'OUTPUT_MATERIAL'), None)
        if not out:
            continue
        em = nodes.new('ShaderNodeEmission')
        em.inputs['Strength'].default_value = 1.0
        crack = nodes.get('CRACK')
        on = 1.0 if m.name.startswith('vein') else 0.0
        em.inputs['Color'].default_value = (on, on, on, 1)
        if crack:
            links.new(crack.outputs[0], em.inputs['Color'])
        links.new(em.outputs[0], out.inputs['Surface'])


def slab(poly, thick, face_mat, edge_mat, inset=0.93, bevel=0.9, out=0.0, inner=0.86):
    """A loose facet of a cut body whose middle is the origin: a thin plate with a bright bevelled edge."""
    pts = [Vector(p) for p in poly]
    mid = sum(pts, Vector()) / len(pts)
    n = (pts[1] - pts[0]).cross(pts[2] - pts[0]).normalized()
    if n.dot(mid) < 0:
        n = -n
        pts.reverse()
    top = [mid + (p - mid) * inset + n * out for p in pts]
    low = [mid + (p - mid) * inset * inner - n * thick + n * out for p in pts]
    bm = bmesh.new()
    a = [bm.verts.new(p * U) for p in top]
    b = [bm.verts.new(p * U) for p in low]
    bm.faces.new(a)
    bm.faces.new(list(reversed(b)))
    for i in range(len(a)):
        j = (i + 1) % len(a)
        bm.faces.new((a[i], b[i], b[j], a[j]))
    obj = mesh_obj('slab', bm, face_mat, False)
    obj.data.materials.append(edge_mat)
    m = obj.modifiers.new('bevel', 'BEVEL')
    m.width, m.segments, m.limit_method = bevel * U, 2, 'ANGLE'
    m.angle_limit = math.radians(25)
    m.material = 1
    return obj


def talon(path, widths, glass, edge, normal=(0, -1, 0), ridge=0.9, thick=0.72, n=48):
    """A sculpted claw: a knife-backed horn of glass with a line of metal along its back."""
    loft(path, widths, [w * thick for w in widths], glass, n=n, sides=28, power=1.12, normal=normal)
    pts = spline(path, n)
    fr = frames(pts, normal)
    w = interp(widths, n)
    line = [tuple(p + u * (w[i] * thick * 0.97)) for i, (p, (_, s, u)) in enumerate(zip(pts, fr))]
    tube(line[1:-1:2], ridge, edge, radii=[max(0.25, w[i] / max(widths)) for i in range(1, n - 1, 2)], res=4)


def night_haft(top=-58, r=7.4, winds=3.2, grip=True, wide=None):
    """A Primordial's handle: faceted black glass, living gold winding round it, white gold at both ends."""
    glass, wg, g, v = obsidian(0, lift=0.05), white_gold(), warm_gold(), living(1.7)
    prof = wide or (lambda k: r * (1.0 + 0.16 * math.cos(k * TAU)))
    n = 34
    shaft = lathe([(prof(i / (n - 1)), z(10) + (z(top) - z(10)) * i / (n - 1)) for i in range(n)], glass, sides=10)
    for f in shaft.data.polygons:
        f.use_smooth = False
    for ph in (0.0, PI):
        coil = helix(z(6), z(top + 3), lambda k: prof(0.08 + 0.86 * k) + 0.35, winds, phase=ph)
        m = len(coil)
        tube(coil, 1.1 if not ph else 0.7, v, radii=[0.55 + 0.45 * math.sin(PI * (i / (m - 1))) ** 0.5 for i in range(m)], res=4)
    for y, k in ((top + 2, 1.0), (7, 1.06)):
        lathe([(8.2 * k, z(y) - 4.4), (9.6 * k, z(y) - 2.6), (8.4 * k, z(y) - 1.2), (8.4 * k, z(y) + 1.2), (9.6 * k, z(y) + 2.6), (8.2 * k, z(y) + 4.4)], wg)
        torus(8.7 * k, 0.9, g, at=(0, 0, z(y)))
    return glass, wg, g, v


# ====================================================================== PRIMORDIAL: firstgem
# a brilliant on its side: the table is the striking face, then crown, girdle, pavilion and point
GEM_RINGS = [(-45, 25, 0), (-16, 42.5, 0.5), (22, 27, 0), (54, 2.6, 0)]
GEM_FRAMES, GEM_FOLD = 8, 6
TILT5 = (9, 0, 24)


def gem_shell(turn=0.0):
    glass = obsidian(0.0, rough=0.12, base='#0C0605', lift=0.008)
    # flat panes mirror a whole lamp at once: less of a mirror keeps every one of them black
    p = glass.node_tree.nodes['Principled BSDF']
    p.inputs['Coat Weight'].default_value, p.inputs['IOR'].default_value = 0.22, 1.32
    edge = metal('#FFDD96', 0.2)
    edge.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = lin('#FFB040')
    edge.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0.35
    n = GEM_FOLD
    rings = [[(x, r * math.cos(TAU * (i + o) / n + turn), r * math.sin(TAU * (i + o) / n + turn)) for i in range(n)] for x, r, o in GEM_RINGS]
    polys = [rings[0], rings[-1]]
    for (A, a), (B, b) in zip(zip(GEM_RINGS, rings), list(zip(GEM_RINGS, rings))[1:]):
        for i in range(n):
            j = (i + 1) % n
            if A[2] == B[2]:
                polys.append([a[i], a[j], b[j], b[i]])
            elif A[2] < B[2]:
                polys += [[a[i], a[j], b[i]], [a[j], b[j], b[i]]]
            else:
                polys += [[a[i], b[j], b[i]], [a[i], a[j], b[j]]]
    for poly in polys:
        slab(poly, 4.2, glass, edge, inset=0.925, bevel=0.75)
    # nothing is drawn inside: through the seams the game's own light is seen
    m = bpy.data.materials.new('hole')
    m.use_nodes = True
    nodes = m.node_tree.nodes
    m.node_tree.links.new(nodes.new('ShaderNodeHoldout').outputs[0], nodes['Material Output'].inputs['Surface'])
    bm = bmesh.new()
    for ring in rings:
        for q in ring:
            bm.verts.new(Vector(q) * 0.87 * U)
    bmesh.ops.convex_hull(bm, input=list(bm.verts))
    mesh_obj('core', bm, m, False)


def firstgem_gem(frame=0):
    shape_light()
    with head(rot=TILT5):
        gem_shell(frame / GEM_FRAMES * TAU / GEM_FOLD)


def _claw(side):
    glass, wg, v = obsidian(1.5, 1.25, lift=0.05, seed=side * 3.0, width=0.03), white_gold(), living(1.6)
    shape_light()
    with head(rot=(6, 0, 8)):
        if side > 0:
            talon([(2, 6, -47), (26, 14, -46), (51, 12, -31), (62, 6, -2), (54, 0, 30), (30, -8, 50)], [8, 11.5, 11.5, 9.6, 6.4, 0.5], glass, wg)
            talon([(44, 12, -38), (62, 12, -38), (75, 8, -25), (79, 4, -8)], [5.6, 5.6, 3.8, 0.4], glass, wg, ridge=0.7)
        else:
            talon([(-2, 4, -47), (-22, 4, -50), (-42, -2, -47), (-59, -12, -30)], [8, 10, 7.6, 0.5], glass, wg)
            talon([(-14, 10, -52), (-28, 8, -60), (-42, 2, -61), (-54, -4, -53)], [4.6, 5, 3.6, 0.4], glass, wg, ridge=0.7)


def firstgem_clawr():
    _claw(1)


def firstgem_clawl():
    _claw(-1)


def firstgem_haft():
    shape_light()
    glass, wg, g, v = night_haft(top=-40)
    # the socket the claws grow from
    lathe([(8.6, z(-38)), (12.5, z(-32.5) + 0), (13.5, z(-36)), (9, z(-42))], glass, sides=10)
    ball(9.5, glass, at=(0, 0, z(-35)), scale=(1.15, 1, 0.75))
    torus(10.6, 1.3, wg, at=(0, 0, z(-35)))
    # pommel: a raw black point in a white-gold crown
    crystal(21, 7.4, glass, at=(0, 0, z(11)), rot=(180, 0, 0), sides=6, tip=0.62)
    for i in range(6):
        a = TAU * i / 6 + 0.3
        tube([(8.6 * math.cos(a), 8.6 * math.sin(a), z(9)), (8.4 * math.cos(a), 8.4 * math.sin(a), z(14)), (5.4 * math.cos(a), 5.4 * math.sin(a), z(19))], 1.2, wg, radii=[1.2, 1, 0.3], res=4)


def firstgem_halo():
    """Twelve splinters of the same stone, standing behind it like a sun's rays."""
    shape_light()
    glass, edge, v = obsidian(0.0, rough=0.08, base='#241514', lift=0.07), white_gold(), living(1.5)
    for i in range(12):
        a = TAU * i / 12
        big = i % 2 == 0
        r0, r1, w = (53, 77, 9.0) if big else (54, 66, 6.3)
        d, s = Vector((math.cos(a), 0, math.sin(a))), Vector((-math.sin(a), 0, math.cos(a)))
        m = r0 + (r1 - r0) * 0.3
        base = Vector((0, 0, 0))
        outline = [d * r0, d * m + s * w, d * r1, d * m - s * w]
        apex = d * (m + 1) + Vector((0, -5.4, 0))
        back = d * (m + 1) + Vector((0, 4, 0))
        bm = bmesh.new()
        o = [bm.verts.new((q + base) * U) for q in outline]
        f, b = bm.verts.new(apex * U), bm.verts.new(back * U)
        for j in range(4):
            bm.faces.new((o[j], o[(j + 1) % 4], f))
            bm.faces.new((o[(j + 1) % 4], o[j], b))
        obj = mesh_obj('splinter', bm, glass, False)
        tube([tuple(q) for q in outline], 0.85, edge, closed=True, smooth=False, res=1)
        if big:
            tube([tuple(d * (r0 - 0.5) + Vector((0, -2, 0))), tuple(d * (r0 + 8) + Vector((0, -5.2, 0)))], 0.8, v, res=1)
        del obj


def firstgem_mote():
    shape_light()
    wg = white_gold()
    g = jewel(7.5, 9.5, obsidian(0.0, base='#2A1614', lift=0.1), sides=6, height=0.8)
    torus(7.7, 0.9, wg, rot=(90, 0, 0), scale=(1, 9.7 / 7.7, 1))
    del g


def firstgem_shard():
    """One long splinter of the stone, alone: what a blow throws out."""
    shape_light()
    glass, edge = obsidian(0.0, rough=0.08, base='#160C0A', lift=0.03), white_gold()
    outline = [Vector((0, 0, 17)), Vector((6.6, 0, 3.4)), Vector((1.2, 0, -14)), Vector((-5.8, 0, 1.2))]
    bm = bmesh.new()
    o = [bm.verts.new(q * U) for q in outline]
    f, b = bm.verts.new(Vector((0.9, -4.6, 2.4)) * U), bm.verts.new(Vector((0, 3, 2)) * U)
    for j in range(4):
        bm.faces.new((o[j], o[(j + 1) % 4], f))
        bm.faces.new((o[(j + 1) % 4], o[j], b))
    mesh_obj('splinter', bm, glass, False)
    tube([tuple(q) for q in outline], 0.9, edge, closed=True, smooth=False, res=1)


# ====================================================================== PRIMORDIAL: worldheart
TILT_M = (9, 0, 14)


def prism(low, high, z0, z1, material, bevel=0.5):
    """A block between two outlines of equal length lying in the ground plane."""
    bm = bmesh.new()
    a = [bm.verts.new(V(x, y, z0)) for x, y in low]
    b = [bm.verts.new(V(x, y, z1)) for x, y in high]
    bm.faces.new(list(reversed(a)))
    bm.faces.new(b)
    for i in range(len(a)):
        j = (i + 1) % len(a)
        bm.faces.new((a[i], a[j], b[j], b[i]))
    return mesh_obj('prism', bm, material, False, bevel, 2)


def terraces(cx, cy, z0, r, tall, steps, seed, glass, line, light, lean=(0, 0), flat=0.72, power=0.85):
    """A stepped peak: every terrace edged with living gold, with windows lit in its walls."""
    R = seeded(seed)
    n = 9
    wob = [(TAU * (i + R.uniform(-0.28, 0.28)) / n, R.uniform(0.78, 1.2)) for i in range(n)]

    def outline(k, shift):
        return [(cx + lean[0] * shift + k * r * w * math.cos(a), cy + lean[1] * shift + k * r * w * math.sin(a) * flat) for a, w in wob]

    for i in range(steps):
        u, v = i / steps, (i + 1) / steps
        k0 = (1 - u) ** power
        k1 = k0 - (k0 - (1 - v) ** power) * 0.35 - 0.02
        za, zb = z0 + tall * u, z0 + tall * v
        prism(outline(k0, u), outline(k1, u), za, zb, glass, bevel=0.7)
        tube([(x, y, zb) for x, y in outline(k1, u)], 0.62, line, closed=True, smooth=False, res=1)
        for q in range(n):
            (x0, y0), (x1, y1) = outline(k0, u)[q], outline(k0, u)[(q + 1) % n]
            if (y0 + y1) / 2 > cy or i == steps - 1:
                continue
            for h in (0.3, 0.68):
                if R.random() < 0.62:
                    zz = za + (zb - za) * R.uniform(0.35, 0.55)
                    box(1.0, 1.4, 1.7, light, at=(x0 + (x1 - x0) * h, y0 + (y1 - y0) * h, zz), bevel=0.2)
    x, y = cx + lean[0], cy + lean[1]
    crystal(tall * 0.24, r * 0.17, glass, at=(x, y, z0 + tall - 1), sides=5, tip=0.8)


def worldheart_head():
    shape_light()
    glass = obsidian(1.2, 1.3, lift=0.05, seed=5.0, width=0.02)
    plain = obsidian(0, lift=0.05)
    line, light, wg, g = living(1.5), glow('#FFE2A0', 3.0), white_gold(), warm_gold()
    R = seeded(4)
    with head(rot=TILT_M):
        # peaks of the broken mountain
        terraces(6, 6, 18, 31, 50, 6, 13, glass, line, light, lean=(5, 0))
        terraces(-25, 0, 14, 21, 30, 4, 8, glass, line, light, lean=(-5, -2))
        terraces(38, 2, 10, 23, 36, 5, 5, glass, line, light, lean=(6, 0))
        terraces(57, 6, -4, 15, 24, 4, 11, glass, line, light, lean=(4, 0))
        # the boulders round the cave
        for i in range(17):
            a = TAU * i / 17 + 0.1
            r = 7.6 + R.uniform(-1, 3.2)
            rock(r * 1.22, r, r, glass, at=(6 + 34 * math.cos(a), -7 + R.uniform(-2, 2), -6 + 29 * math.sin(a)),
                 rot=(R.uniform(0, 90), R.uniform(0, 90), R.uniform(0, 90)), amp=0.5, freq=1.1, seed=i, detail=2, smooth=False)
        # its flanks and its hanging foot
        for x, y, zz, rx, rz, sd in ((-32, 6, -4, 19, 20, 31), (44, 6, -8, 22, 19, 32), (6, 12, -34, 26, 13, 34), (-14, 2, -36, 14, 11, 35), (28, 2, -35, 15, 10, 36)):
            rock(rx, 15, rz, glass, at=(x, y, zz), amp=0.42, freq=1.2, seed=sd, detail=2, smooth=False)
        # the cave's glowing back wall
        cave = mat('#3A0A04', rough=0.6, emit='#D83A08', strength=0.55)
        ball(1, cave, at=(6, 12, -6), scale=(33, 10, 28))
        # the cliff that strikes
        bar(-49, 20.5, 14, plain, sides=9, bevel=1.6, zz=-7, yy=-2)
        bar(-57, 22.5, 6, wg, sides=48, bevel=1.8, zz=-7, yy=-2)
        bar(-61, 19.5, 5, plain, sides=9, bevel=1.4, zz=-7, yy=-2)
        torus(21.4, 1.5, g, at=(-53, -2, -7), rot=(0, 90, 0))
        torus(11, 1.0, line, at=(-63.4, -2, -7), rot=(0, 90, 0))


def _ribs(side):
    shape_light()
    glass, wg = obsidian(0, lift=0.07), white_gold()
    with head(rot=TILT_M):
        s = side
        for i, zz in enumerate((13, 1.5, -10.5, -22)):
            wide = (29, 34, 33, 25)[i]
            reach = (14, 17, 16.5, 13)[i]
            talon([(6 + s * wide, -4, zz + 5), (6 + s * wide * 0.93, -19, zz + 3), (6 + s * wide * 0.62, -29, zz - 0.5), (6 + s * reach, -30, zz - 5)],
                  [5.4, 5.2, 4.0, 0.5], glass, wg, normal=(0, -0.45, 1), ridge=0.65, thick=0.85)


def worldheart_ribl():
    _ribs(-1)


def worldheart_ribr():
    _ribs(1)


def worldheart_heart():
    """Molten gold in the shape of a heart, a crust of black still breaking on it."""
    shape_light(0.6)
    skin = mat('#FF9A20', rough=0.22, coat=1.0)
    noisy(skin, [(0.3, '#3A0A04'), (0.4, '#C22A04'), (0.5, '#FF7A10'), (0.6, '#FFC238'), (0.72, '#FFF0A8')], scale=1.9, distort=0.9, detail=3, emit=0.85, bump=0.35, bump_dist=0.09)
    tubes = mat('#B8380A', rough=0.25, coat=1.0, emit='#E85A08', strength=0.5)

    def fn(u, v):
        t = TAU * v
        lat = PI * (u - 0.5)
        x = 16 * math.sin(t) ** 3
        zz = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        k = math.cos(lat)
        k = k ** 0.62
        return (x * k * 1.08, 12 * math.sin(lat), (zz + 1.5) * k * 1.02 + 0.4), None

    g = group([surface(40, 90, fn, skin)], rot=(0, 9, -12))
    del g
    for pts, r in (([(-3, 3, 9), (-3, 2, 17), (-10, 0, 21.5)], 3.3), ([(4, 4, 9), (5, 2, 18), (11, 0, 21)], 2.6)):
        tube(pts, r, tubes, radii=[1.1, 1, 0.8])
        torus(r * 0.95, 0.9, white_gold(), at=pts[-1], rot=(0, 62 if pts[-1][0] > 0 else -62, 0))


def worldheart_haft():
    shape_light()
    glass, wg, g, v = obsidian(1.3, 1.6, lift=0.05, seed=9.0, width=0.026), white_gold(), warm_gold(), living(1.8)
    # three roots wound into a handle, and a river of gold between them
    for i in range(3):
        ph = TAU * i / 3 + 0.4
        path = []
        for q in range(9):
            k = q / 8
            a = ph + k * 3.4
            r = 4.2 + 3.4 * max(0, k - 0.82) / 0.18 + 4.5 * max(0, 0.16 - k) / 0.16
            path.append((r * math.cos(a), r * math.sin(a) * 0.9, z(16) + (z(-46) - z(16)) * k))
        foot = path[0]
        loft([(foot[0] * 1.9, foot[1] * 1.8, foot[2] - 2)] + path, [1.2, 5.0, 4.7, 4.6, 4.5, 4.6, 4.8, 5.6, 7.0], [1.2, 5.0, 4.7, 4.6, 4.5, 4.6, 4.8, 5.6, 7.0], glass, n=60, sides=14)
    river = [(2.5, -9.2, z(-44)), (-3.2, -9.6, z(-34)), (3.0, -9.4, z(-23)), (-2.8, -9.4, z(-12)), (2.4, -9.6, z(0)), (-1, -9.6, z(9)), (0.5, -7, z(16))]
    tube(river, 1.5, v, radii=[1.2, 0.8, 1.0, 0.8, 1.05, 0.85, 0.3])
    for y in (-37, 5):
        lathe([(9.8, z(y) - 3.6), (11.4, z(y) - 1.8), (10.2, z(y)), (11.4, z(y) + 1.8), (9.8, z(y) + 3.6)], wg)
        torus(10.4, 0.9, g, at=(0, 0, z(y)))


def worldheart_stone():
    shape_light()
    rock(6, 6, 5.4, obsidian(1.8, 3.2, lift=0.08, seed=2.0, width=0.05), amp=0.5, freq=1.1, seed=3, detail=2, smooth=False)


# ====================================================================== PRIMORDIAL: dawnbreaker
TILT_D = (6, 0, 16)
SAG = 9.5       # how low the shut lid hangs


def dawnbreaker_head():
    shape_light()
    glass, plain, wg, g, v = obsidian(1.6, 1.7, lift=0.05, seed=3.0), obsidian(0, lift=0.05), white_gold(), warm_gold(), living(1.6)
    with head(rot=TILT_D):
        # the socket of the eye: a deep ring, open in the middle
        cross = [(27.5, -12), (30, -15), (34.5, -14), (38, -8), (38.5, 0), (36, 8), (28, 9)]
        pr = [(r, h) for r, h in cross]
        bm = bmesh.new()
        n = 72
        rings = [[bm.verts.new(V(r * math.cos(TAU * i / n), h, r * math.sin(TAU * i / n))) for i in range(n)] for r, h in pr]
        for a, b in zip(rings, rings[1:] + rings[:1]):
            for i in range(n):
                j = (i + 1) % n
                bm.faces.new((a[i], a[j], b[j], b[i]))
        mesh_obj('socket', bm, glass, True, 0.6)
        torus(27.8, 1.7, wg, at=(0, -13, 0), rot=(90, 0, 0))
        torus(36.8, 1.1, wg, at=(0, -10, 0), rot=(90, 0, 0))
        for i in range(24):
            a = TAU * i / 24
            ball(1.25 if i % 3 else 2.1, g if i % 3 else wg, at=(32.4 * math.cos(a), -15.4, 32.4 * math.sin(a)), detail=3)
        # the face, and a beak behind for balance
        bar(-42, 19, 16, plain, sides=10, bevel=1.4)
        bar(-52, 22, 7, wg, bevel=2)
        bar(-57, 18.5, 5, plain, sides=10, bevel=1.4)
        torus(10.5, 1.1, v, at=(-59.4, 0, 0), rot=(0, 90, 0))
        torus(19.6, 1.3, g, at=(-46, 0, 0), rot=(0, 90, 0))
        talon([(32, 0, 0), (46, 0, 1), (58, 0, -3), (69, 0, -12)], [15, 12.5, 8, 0.5], plain, wg, thick=0.9)
        torus(14.6, 1.7, wg, at=(38.5, 0, 0), rot=(0, 90, 0))
        # collar
        lathe([(9, -52), (12, -48), (10, -44), (13, -38), (16, -34)], plain, sides=12)
        torus(11.8, 1.4, wg, at=(0, 0, -46))


def dawnbreaker_dawn():
    """What the eye has been keeping: a sun half over the edge of the world."""
    def disc(u, v):
        a = TAU * v
        r = 28.2 * u
        x, zz = r * math.cos(a), r * math.sin(a)
        d = math.hypot(x, zz + 6)
        k = max(0.0, 1 - d / 34)
        beam = 0.5 + 0.5 * math.cos(16 * math.atan2(zz + 6, x))
        cols = [lin('#8A1430'), lin('#E8402A'), lin('#FF8A24'), lin('#FFCF52'), lin('#FFF6D4')]
        c = K.interp(cols, 101)[int(max(0, min(1, k * 1.15 + 0.1 * beam * k)) * 100)]
        if zz < -6 - 0.004 * x * x:
            q = max(0.0, min(1.0, 1 - abs(x) / 24))
            sea = K.interp([lin('#2A0A14'), lin('#8A2418'), lin('#FFB040')], 101)
            c = sea[int(100 * max(0, min(1, q * (0.55 + 0.45 * math.sin(zz * 2.1)))))]
        return (x, 0, zz), tuple(c)
    m = bpy.data.materials.new('light')
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    em, attr = nodes.new('ShaderNodeEmission'), nodes.new('ShaderNodeAttribute')
    attr.attribute_name = 'col'
    links.new(attr.outputs['Color'], em.inputs['Color'])
    links.new(em.outputs[0], nodes['Material Output'].inputs['Surface'])
    with head(rot=TILT_D):
        surface(70, 160, disc, m, caps=False)


def _lid(s):
    shape_light()
    glass, wg, v = obsidian(1.5, 1.5, lift=0.06, seed=7.0 + s, width=0.03), white_gold(), living(1.6)
    with head(rot=TILT_D):
        def dome(u, q):
            a = PI * q
            r = 27.6 * u
            x, zz = r * math.cos(a), r * math.sin(a) * s
            # the edge of the lid sags like a real one
            zz = zz * 1.0 - SAG * (1 - (x / 27.6) ** 2) * (1 - abs(zz) / 27.6)
            return (x, -11.5 * math.sqrt(max(0, 1 - u * u)) - 2, zz), None
        surface(40, 60, dome, glass, wrap=False, caps=False)
        edge = [(27.6 * math.cos(PI * i / 24), -11.5 * math.sqrt(max(0, 1 - math.cos(PI * i / 24) ** 2)) - 2.6,
                 -SAG * (1 - math.cos(PI * i / 24) ** 2)) for i in range(25)]
        tube(edge, 1.5 if s > 0 else 1.0, wg, radii=[0.5 + 0.5 * math.sin(PI * i / 24) for i in range(25)], res=3)
        if s > 0:
            # lashes at the corners only (a full row of them reads as teeth), and the sign of what sleeps in it
            for i in range(3):
                for m in (1, -1):
                    a = PI * (0.07 + 0.085 * i)
                    c, q = m * math.cos(a), math.sin(a)
                    x, y, h = 27.0 * c, -11.5 * q - 3, -SAG * q * q
                    tube([(x, y, h), (x + 1.5 * m, y - 3, h - 4.5), (x + 6.5 * m, y - 3, h - 7.5 + i * 0.8)], 1.15, wg, radii=[1.1, 0.85, 0.12], res=5)

            def on(x, zz):
                return (x, -11.5 * math.sqrt(max(0, 1 - (x * x + zz * zz) / 762)) - 2.6, zz)
            tube([on(6.5 * math.cos(PI * i / 10), 1.5 + 6.5 * math.sin(PI * i / 10)) for i in range(11)], 0.95, v, res=3)
            for i in range(7):
                a = PI * (i + 0.5) / 7
                r1 = 17.5 if i % 2 else 13.5
                tube([on(r * math.cos(a), 1.5 + r * math.sin(a)) for r in (9.6, (9.6 + r1) / 2, r1)], 0.95, v, radii=[1, 0.9, 0.25], res=3)


def dawnbreaker_lidup():
    _lid(1)


def dawnbreaker_lidlow():
    _lid(-1)


def dawnbreaker_feather():
    """One blade, rooted at the middle of its frame and pointing up; the game sets eighteen of them."""
    shape_light()
    glass, wg, v = obsidian(0, rough=0.07, base='#231413', lift=0.06), white_gold(), living(1.7)
    line = [(0, 0, 0), (0.5, 0, 16), (0.2, 0, 34), (-1.6, 0, 52)]
    loft(line, [2.0, 6.4, 7.4, 0.3], [1.2, 2.4, 2.2, 0.3], glass, n=44, sides=24, power=1.35)
    pts, w = spline(line, 44), interp([2.0, 6.4, 7.4, 0.3], 44)
    for s in (1, -1):
        tube([tuple(p + Vector((s * w[i] * 0.98, -0.3, 0))) for i, p in enumerate(pts)][1::3], 0.75, wg, radii=None, res=3)
        for i in range(8, 38, 6):
            q = pts[i]
            tube([(q.x, -2.6, q.z), (q.x + s * w[i] * 0.72, -1.2, q.z + 5.2)], 0.62, v, res=1)
    tube([tuple(p + Vector((0, -2.5, 0))) for p in pts][2:38:4], 1.15, v, radii=[1.0, 1.0, 0.95, 0.9, 0.8, 0.7, 0.55, 0.4, 0.2], res=3)


def dawnbreaker_haft():
    shape_light()
    wg = white_gold()
    night_haft(top=-40, r=7.0, winds=2.0)
    star = glow('#FFF6E0', 3.4)
    R = seeded(9)
    for i in range(34):
        a, y = R.uniform(-PI * 0.95, -0.05), R.uniform(-34, 2)
        ball(R.choice([0.45, 0.6, 0.95]), star, at=(7.7 * math.cos(a), 7.7 * math.sin(a), z(y)), detail=2)
    # the spear's point
    glass = obsidian(1.2, 2.0, lift=0.06, seed=4.0)
    crystal(27, 8.6, glass, at=(0, 0, z(9)), rot=(180, 0, 0), sides=4, tip=0.78)
    for s in (1, -1):
        talon([(s * 7, 0, z(8)), (s * 14, 0, z(9)), (s * 17, 0, z(3))], [3.4, 3.0, 0.4], glass, wg, ridge=0.6)


# ====================================================================== CELESTIAL: eclipse
TILT_E = (5, 0, 18)


def star_glass(deep, edge, emit=0.35, mid=None):
    return fresnel(deep, edge, emit=emit, rough=0.05, metal_=0.1, blend=0.42, mid=mid)


def platinum(rough=0.17, relief=None):
    """White gold as Celestial wears it: pale and warm, so that the blue in the sky it mirrors never turns it to steel."""
    return metal('#FFE3B0', rough, relief, 0.12, 0.5)


def star_haft(body, winding, stone, top=-44, bottom=6):
    """A shaft of its own colour wound with fine metal, a great stone at the end."""
    wg, g = platinum(), warm_gold()
    n = 30
    lathe([(6.6 + 1.0 * math.cos(TAU * i / (n - 1)), z(bottom) + (z(top) - z(bottom)) * i / (n - 1)) for i in range(n)], body)
    for ph in (0, PI):
        tube(helix(z(bottom - 5), z(top + 6), 7.5, 1.6, phase=ph), 0.95, winding, res=4)
    for y in (top + 3, bottom - 2):
        lathe([(8.2, z(y) - 4.2), (9.8, z(y) - 2.4), (8.6, z(y) - 1), (8.6, z(y) + 1), (9.8, z(y) + 2.4), (8.2, z(y) + 4.2)], wg)
        torus(8.9, 0.8, g, at=(0, 0, z(y)))
    set_stone(8.2, 8.2, stone, wg, at=(0, -1.5, z(bottom + 11)), sides=10, claws=6)
    ball(8.2, wg, at=(0, 2, z(bottom + 11)))
    for s in (1, -1):
        scroll(s * 10.5, z(bottom + 10), 5.5, 1.1, wg, depth=0, radius=1.15, phase=PI if s > 0 else 0, hand=s)
    return wg, g


def eclipse_head():
    wg, g, glass = platinum(), warm_gold(), star_glass('#2A0C05', '#FFA63C', 0.4, '#A8340A')
    ink = mat('#1C110C', rough=0.4, coat=0.6)
    with head(rot=TILT_E):
        # the astrolabe's limb, engraved in degrees
        torus(45, 3.5, wg, rot=(90, 0, 0))
        torus(38.4, 1.1, g, at=(0, -1.6, 0), rot=(90, 0, 0))
        ring_plate(circle(43, 96), circle(38.6, 96), 3.4, ink, bevel=0.3)
        for i in range(48):
            a = TAU * i / 48
            big = i % 4 == 0
            box(0.9 if big else 0.6, 1.2, 3.4 if big else 2.2, wg, at=(40.9 * math.cos(a), -2.2, 40.9 * math.sin(a)), rot=(0, 90 - math.degrees(a), 0), bevel=0.2)
        for i in range(8):
            a = TAU * (i + 0.5) / 8
            set_stone(2.5, 2.5, gem('#FF6414', 0.6), wg, at=(45 * math.cos(a), -3.2, 45 * math.sin(a)), sides=8, claws=0)
        # the ring it hangs from, with a crown
        torus(6.2, 1.7, wg, at=(0, 0, 53), rot=(90, 0, 0))
        for s in (1, -1):
            scroll(s * 9.5, 50, 6.5, 1.0, wg, depth=0, radius=1.2, phase=PI if s > 0 else 0, hand=-s)
        # the face, and its counterweight
        bar(-51, 17, 12, glass, sides=48)
        bar(-59, 20.5, 6.4, wg, bevel=2)
        bar(-63, 15, 3.4, star_glass('#1E0A06', '#FF7A1E', 0.25), bevel=1.2)
        plate(star_outline(11.5, 4.6, 8), 2, g, at=(-65.4, 0, 0), rot=(0, 0, 90), bevel=0.6)
        torus(17.4, 1.3, g, at=(-54.6, 0, 0), rot=(0, 90, 0))
        bar(50, 9.5, 8, wg, bevel=2)
        ball(8.6, glass, at=(59, 0, 0))
        torus(8.4, 1.1, g, at=(55, 0, 0), rot=(0, 90, 0))
        lathe([(8.6, -58), (12.5, -54), (9.5, -50), (13, -46.5), (8, -43)], wg)


def eclipse_sun():
    """A cut crystal that holds a white-hot sun."""
    m = fresnel('#FFF6CC', '#FF5206', emit=0.7, rough=0.05, metal_=0.0, blend=0.5, mid='#FFA41E')
    with head(rot=TILT_E):
        jewel(28.5, 28.5, m, sides=16, height=0.34)
        torus(28.8, 1.0, platinum(), rot=(90, 0, 0))


def eclipse_moon():
    R = seeded(6)
    pits = []
    while len(pits) < 22:
        a, b = R.uniform(-1.2, 1.2), R.uniform(-1.2, 1.2)
        d = Vector((math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b)))
        if all((d - q).length > (w + v) * 0.95 for q, v in pits for w in (0.12,)):
            pits.append((d, R.choice([0.12, 0.16, 0.2, 0.3])))

    def fn(u, v):
        a, b = PI * u, TAU * v
        d = Vector((math.cos(a), math.sin(a) * math.cos(b), math.sin(a) * math.sin(b)))
        h = 0.0
        for q, w in pits:
            e = (d - q).length / w
            if e < 1.3:
                h += (-0.05 * (1 - e * e) if e < 0.86 else 0.03 * (1 - abs(e - 1) / 0.3)) * w * 5
        r = 27.4 * (1 + h * 0.75 + 0.006 * noise.noise(d * 6))
        c = K.interp([lin('#0E0705'), lin('#20120D'), lin('#4A2A1C')], 101)[int(100 * max(0, min(1, 0.5 + h * 6 + 0.5 * noise.noise(d * 2.2))))]
        return (d.x * r, d.y * r * 0.45, d.z * r), tuple(c)
    skin = vcol(rough=0.45, coat=0.4, rim='#FF7A1C', rim_strength=0.9)
    with head(rot=TILT_E):
        surface(150, 220, fn, skin)


def eclipse_petal():
    """One glass petal of the corona, rooted at the middle of its frame and pointing up."""
    glass, wg = vcol(rough=0.12, coat=0.6, emit=0.7, rim='#FF9A28', rim_strength=0.5), platinum()
    line = [(0, 0, 24), (0, 0, 36), (0, 0, 52), (0, 0, 69)]
    w = [4, 10.5, 9, 0.4]
    loft(line, w, [2.2, 4.6, 3.8, 0.3], glass, n=44, sides=28, power=1.3, colors=['#FF8A1C', '#FF5E04', '#FF3C00', '#FF4800', '#FF8C14'])
    pts, wide = spline(line, 44), interp(w, 44)
    for s in (1, -1):
        tube([tuple(p + Vector((s * wide[i] * 0.97, -0.4, 0))) for i, p in enumerate(pts)][::3], 0.7, wg, res=3)
    tube([(0, -2.4, 28), (0, -3, 42), (0, -1.6, 62)], 0.6, wg, radii=[1, 0.9, 0.2])
    ball(1.7, gem('#FFF2C0', 0.8), at=(0, -2.4, 46), detail=3)


def eclipse_arm():
    """The pointer that walks round the degrees, a star at one end and a crescent at the other."""
    wg, g = platinum(), warm_gold()
    for s in (1, -1):
        tube([(0, 0, s * 26), (0, 0, s * 37)], 1.5, wg, radii=[1.3, 0.8])
    plate([(x, y + 39.5) for x, y in star_outline(7.4, 2.9, 4)], 2.6, g, bevel=0.7)
    pts = [(6.2 * math.cos(a), 6.2 * math.sin(a) - 39) for a in [PI * (0.12 + 0.76 * i / 14) + PI for i in range(15)]]
    pts += [(4.6 * math.cos(a), 4.6 * math.sin(a) - 37) for a in [PI * (0.88 - 0.76 * i / 14) + PI for i in range(15)]]
    plate(pts, 2.4, g, bevel=0.5)


def eclipse_haft():
    star_haft(leather('#1D1310'), warm_gold(), gem('#FF5A10', 0.55), top=-28)
    for y in (-17.6, -9.4):
        ball(1.5, glow('#FF7A1C', 1.6), at=(0, -7.4, z(y)), detail=3)


# ====================================================================== CELESTIAL: nebulawhale
TILT_W = (6, 0, 12)
WHALE = [(-52, 0, 3), (-38, 0, 5), (-18, 0, 5), (4, 0, 1), (24, 0, -3), (40, 0, 2), (52, 0, 14)]
GIRTH = [19, 24.5, 26, 23, 15, 8.4, 5.0]


def galaxy(q, d, belly=True):
    """Colour of the whale's glass: plum night, a rose nebula along the flank and a teal one before and behind it."""
    arm = q.z * 0.055 - 0.028 * q.x + 1.1 * noise.noise(q * 0.028) + 0.3
    band = math.exp(-(arm * 1.35) ** 2)
    gas = 0.5 + 0.5 * noise.noise(q * 0.075 + Vector((3, 1, 7)))
    k = max(0.0, min(1.0, band * (0.35 + 0.9 * gas)))
    c = K.interp([lin('#2C0736'), lin('#5E1464'), lin('#C4267E'), lin('#FF78B4'), lin('#FFE6F0')], 101)[int(k * 100)]
    teal = max(0.0, min(1.0, 0.32 + 1.9 * noise.noise(q * 0.036 + Vector((11, 4, 2))))) ** 1.3 * (1 - 0.8 * k)
    sea = K.interp([lin('#0A6A78'), lin('#1CD0C0'), lin('#C8FFF0')], 101)[int(100 * gas * teal)]
    c = tuple(c[i] + (sea[i] - c[i]) * teal for i in range(4))
    if belly and d.z < -0.42:
        u = min(1.0, (-0.42 - d.z) / 0.3)
        groove = 0.5 + 0.5 * math.cos(math.atan2(d.y, d.z) * 34)
        pale = K.interp([lin('#D87AA8'), lin('#FFECF0')], 101)[int(100 * groove)]
        c = tuple(c[i] + (pale[i] - c[i]) * u * 0.85 for i in range(4))
    return c


def whale_skin():
    return vcol(rough=0.08, coat=1.0, emit=0.34, rim='#FFB4DC', rim_strength=0.5)


def nebulawhale_head():
    skin, wg, g = whale_skin(), platinum(), warm_gold()
    star = glow('#FFF6F0', 3.2)
    n, m = 90, 96
    pts, w = spline(WHALE, n), interp(GIRTH, n)
    fr = frames(pts)
    R = seeded(5)
    with head(rot=TILT_W):
        def fn(u, v):
            i = min(n - 1, int(round(u * (n - 1))))
            t, s, up = fr[i]
            a = TAU * v
            d = s * math.cos(a) + up * math.sin(a)
            r = w[i] * (min(1.0, (i / 6.0 + 0.12)) ** 0.42 if i < 6 else 1)
            low = d.z < 0 and u < 0.42
            r *= 1 - (0.16 * (0.42 - u) / 0.42 * -d.z if low else 0)       # the narrow jaw under the great brow
            q = pts[i] + d * r
            return tuple(q), tuple(galaxy(q, d))
        surface(n, m, fn, skin)
        # stars set in the glass
        for _ in range(64):
            i = R.randrange(8, n - 6)
            a = R.uniform(-PI, 0)
            t, s, up = fr[i]
            d = s * math.cos(a) + up * abs(math.sin(a))
            if d.y > -0.15 or d.z < -0.35:
                continue
            ball(R.choice([0.4, 0.5, 0.7, 1.1]), star, at=tuple(pts[i] + d * (w[i] + 0.1)), detail=2)
        # mouth, eye and brow
        tube([(-54, -10, -9), (-44, -21.5, -11), (-32, -23.8, -10.5), (-22, -23.6, -6.5)], 0.95, wg, radii=[0.6, 1, 1, 0.3], res=5)
        ball(5.4, wg, at=(-25, -23.6, 1.5), scale=(1.1, 0.4, 1))
        ball(4.4, mat('#1E0820', rough=0.05, coat=1.0, emit='#0C8C88', strength=0.2), at=(-25.2, -25.2, 1.4), scale=(1.1, 0.45, 1))
        ball(1.35, star, at=(-26.8, -27.4, 3.2), detail=3)
        ball(0.7, star, at=(-23.6, -27.4, 0), detail=3)
        tube([(-32, -23, 6.6), (-25, -25, 9.4), (-18, -24.6, 7.0)], 1.0, wg, radii=[0.3, 1, 0.3], res=4)
        # the brow that strikes
        bar(-55, 19.5, 9, wg, bevel=2.6, zz=3)
        bar(-61, 16.8, 4, star_glass('#4A1050', '#FF8CC4', 0.25), bevel=1.4, zz=3)
        plate(star_outline(11.5, 4.4, 5), 2, g, at=(-63.4, 0, 3), rot=(0, 0, 90), bevel=0.6)
        torus(17.6, 1.4, g, at=(-59.2, 0, 3), rot=(0, 90, 0))
        torus(20.6, 1.2, g, at=(-51, 0, 3), rot=(0, 90, 0))
        # a small fin low on the back
        loft([(16, 0, 14), (25, 0, 19), (32, 0, 20)], [5.5, 4, 0.4], [2.4, 1.8, 0.3], skin, colors=['#C04A98', '#FFB4D8', '#FFF0F6'], normal=(0, -1, 0))


def nebulawhale_tail():
    skin, wg = whale_skin(), platinum()
    with head(rot=TILT_W):
        loft([(47, 0, 9), (54, 0, 17), (59, 0, 28)], [6.2, 5.0, 5.2], [6.0, 4.8, 3.2], skin, colors=['#6E1A70', '#C04A98', '#FF9CCC'])
        torus(6.4, 1.5, wg, at=(51, 0, 13), rot=(0, 42, 0))
        for path, wd in (([(58, 0, 24), (48, -6, 38), (36, -9, 45), (27, -9, 43)], [5, 10, 7.5, 0.4]), ([(60, 0, 24), (70, -4, 34), (78, -6, 37), (84, -6, 32)], [5, 9.5, 6.5, 0.4])):
            loft(path, wd, [3, 2.6, 1.6, 0.3], skin, n=44, sides=24, power=1.2, colors=['#D0649C', '#F8AECC', '#FFE0E6', '#FFFAF4'])
            q = spline(path, 44)
            fr, ww = frames(q), interp(wd, 44)
            tube([tuple(a + f[2] * (0.6) + f[1] * ww[i] * 0.95) for i, (a, f) in enumerate(zip(q, fr))][2::4], 0.6, wg, res=3)


def nebulawhale_fin():
    skin, wg = whale_skin(), platinum()
    with head(rot=TILT_W):
        path = [(-8, -20, -12), (-4, -30, -24), (6, -33, -37), (19, -31, -44)]
        wd = [5.5, 9, 7, 0.4]
        loft(path, wd, [3.4, 2.6, 1.7, 0.3], skin, n=44, sides=24, power=1.2, colors=['#A83C84', '#EE92BC', '#FFD8E2', '#FFFAF4'])
        q = spline(path, 44)
        fr, ww = frames(q), interp(wd, 44)
        tube([tuple(a + f[2] * 0.6 + f[1] * ww[i] * 0.95) for i, (a, f) in enumerate(zip(q, fr))][2::4], 0.6, wg, res=3)


def _hoop(near):
    """The ring it swims through: the half behind the whale, or the half before it."""
    wg, g, ink = platinum(), warm_gold(), star_glass('#0A5C64', '#7CF4E0', 0.4)
    pts, inner = [], []
    for i in range(33):
        a = PI * i / 32 + (0 if near else PI)
        # local ring in the y-z plane; its near side is where y < 0
        pts.append((0, -36 * math.sin(a), 36 * math.cos(a)))
        inner.append((0, -33.4 * math.sin(a), 33.4 * math.cos(a)))
    made = [tube(pts, 3.4, wg, res=4), tube([(3.0, y * 1.04, zz * 1.04) for _, y, zz in pts], 0.9, g, res=4),
            tube([(-3.0, y * 1.04, zz * 1.04) for _, y, zz in pts], 0.9, g, res=4), tube(inner, 1.4, ink, res=4)]
    for i in range(1, 7):
        a = PI * i / 7 + (0 if near else PI)
        q = (0, -39.4 * math.sin(a), 39.4 * math.cos(a))
        made.append(ball(2.0, gem('#1CD8C4', 0.5), at=q, detail=3))
    for zz in (36, -36):
        made.append(ball(4.6, wg, at=(0, 0, zz)))
    o = group(made)
    group([o], at=(4, 0, HZ - 1), rot=(8, 6, 58))


def nebulawhale_ringback():
    _hoop(False)


def nebulawhale_ringfront():
    _hoop(True)


def nebulawhale_haft():
    rose = metal('#F2A488', 0.2, None, 0.12, 0.5)
    wg, _ = star_haft(star_glass('#4A1050', '#F07CC0', 0.3, '#8A2A84'), rose, gem('#14D0BC', 0.5), top=-40)
    lathe([(8.6, z(-38)), (12, z(-41)), (9.4, z(-44)), (7, z(-47))], wg, at=(1, 0, 0))


def nebulawhale_star():
    plate(star_outline(7.4, 3.0, 5), 3.0, gem('#FFC4DE', 0.6), bevel=0.8)


# ====================================================================== the run
SKINS = {
    'firstgem': dict(parts=['halo', 'clawl', 'haft', 'haftvein', 'gem', 'clawr', 'clawrvein', 'mote', 'shard'], loose=['halo', 'mote', 'shard'],
                     still=['halo', '*sun', 'haft', 'clawl', 'gem', '*core', 'clawr'], bloom=0.35, face=47, deep=0.5,
                     px=dict(head=330, gem=330, halo=560, haft=300, clawl=330, clawr=440, mote=72, shard=130)),
    'worldheart': dict(parts=['haft', 'haftvein', 'head', 'headvein', 'heart', 'ribl', 'ribr', 'stone'], loose=['heart', 'stone'],
                       still=['haft', 'head', 'heart', 'ribl', 'ribr'], bloom=0.35, face=62, deep=0.5, quality=84, px=dict(head=640, haft=300, stone=64), lift=dict(heart=(2.5, -7)), grow=dict(heart=1.16)),
    'dawnbreaker': dict(parts=['haft', 'haftvein', 'head', 'headvein', 'dawn', 'lidup', 'lidlow', 'feather', 'feathervein'], loose=['feather', 'feathervein'],
                        still=['*wings', 'haft', 'dawn', 'lidlow', 'lidup', 'head'], bloom=0.3, face=59, deep=0.5, quality=84, px=dict(head=560, haft=300, feather=200)),
    'eclipse': dict(parts=['haft', 'head', 'petal', 'sun', 'moon', 'arm'], loose=['petal', 'arm'],
                    still=['*corona', 'haft', 'sun', 'arm', 'moon', 'head'], bloom=0.16, face=65, quality=85, px=dict(head=512, haft=260, petal=150, sun=210, moon=210, arm=280), nudge=dict(moon=(6.5, 4))),
    'nebulawhale': dict(parts=['ringback', 'haft', 'head', 'tail', 'fin', 'ringfront', 'star'], loose=['star'],
                        still=['ringback', 'haft', 'tail', 'head', 'ringfront', 'fin'], bloom=0.24, face=63, quality=86, px=dict(head=512, haft=260, ringback=260, ringfront=260, star=48)),
}
WINGS = [(9, 1.0), (20, 1.02), (31, 1.02), (42, 0.99), (53, 0.94), (64, 0.87), (75, 0.79), (86, 0.7), (97, 0.6)]
# one turn in steps: a real spin in space, as part0, part1 and so on
TURNS = {('firstgem', 'gem'): GEM_FRAMES}


def render_one(skin, part, frame, samples, px):
    sc = scene(samples)
    vein = part.endswith('vein')
    fn = globals()[f'{skin}_{part[:-4] if vein else part}']
    fn(frame) if (skin, part) in TURNS else fn()
    if vein:
        only_veins()
    sc.render.resolution_x = sc.render.resolution_y = px
    path = raw(skin, part, frame)
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('RENDERED', skin, part, frame, flush=True)


def raw(skin, part, frame=0):
    os.makedirs(RAW, exist_ok=True)
    return os.path.join(RAW, f'{skin}_{part}_{frame}.png')


def finished(skin, part, frame=0):
    img = Image.open(raw(skin, part, frame)).convert('RGBA')
    if part.endswith('vein'):
        lum = ImageChops.multiply(img.convert('L'), img.getchannel('A'))
        soft_ = lum.filter(ImageFilter.GaussianBlur(img.width / 160)).point(lambda v: min(255, int(v * 0.9)))
        w = Image.new('RGBA', img.size, (255, 255, 255, 0))
        w.putalpha(ImageChops.lighter(lum, soft_))
        return w
    deep = SKINS[skin].get('deep')
    if deep and part not in ('heart', 'dawn'):
        # polished black: the middle tones go down, highlights and gold stay where they are
        r, g, b, a = img.split()
        top = ImageChops.lighter(ImageChops.lighter(r, g), b)
        low = ImageChops.darker(ImageChops.darker(r, g), b)
        gild = ImageChops.subtract(top, low).point(lambda v: min(255, max(0, (v - 70) * 3)))       # saturated: metal and vein
        curve = [int(v * min(1.0, deep + (1 - deep) * (v / 205) ** 1.6)) for v in range(256)]
        dark = Image.merge('RGBA', (r.point(curve), g.point(curve), b.point(curve), a))
        img = Image.composite(img, dark, gild)
        img.putalpha(a)
    if (skin, part) in TURNS:
        # a pane that catches a whole lamp goes white as it turns: calm the broad lights, leave the thin edges
        a = img.getchannel('A')
        broad = img.convert('L').point(lambda v: 255 if v > 84 else 0).filter(ImageFilter.MinFilter(15)).filter(ImageFilter.MaxFilter(21)).filter(ImageFilter.GaussianBlur(3))
        calm = [int(v if v < 60 else 60 + (v - 60) * 0.22) for v in range(256)]
        r, g, b, _ = img.split()
        img = Image.composite(Image.merge('RGBA', (r.point(calm), g.point(calm), b.point(calm), a)), img, broad)
        img.putalpha(a)
        # keyline round the outside only: the seams stay open for the light behind them
        solid = img.getchannel('A').point(lambda v: 255 if v > 150 else 0)
        r = img.width // 60 * 2 + 1
        shape = solid.filter(ImageFilter.MaxFilter(r)).filter(ImageFilter.MinFilter(r))
        shape = ImageChops.lighter(shape, solid)
        rim = ImageChops.subtract(shape.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(0.7)), shape.filter(ImageFilter.MinFilter(3)))
        base = Image.new('RGBA', img.size, (42, 19, 12, 0))
        base.putalpha(rim.point(lambda v: int(v * 0.92)))
        base.alpha_composite(img)
        return base
    return K.keylined(img, SKINS[skin].get('bloom', 0))


def sun(size, r=26, col=((255, 250, 225), (255, 196, 70), (255, 96, 30))):
    """The light in the first gem, for the still only: the game draws its own."""
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    k = size / SPAN
    cx, cy = size / 2, size / 2 + (-80 - CY) * k
    for i in range(60):
        u = 1 - i / 59
        rr = r * k * (0.25 + 1.1 * u)
        c = tuple(int(col[0][j] + (col[1 if u < 0.5 else 2][j] - col[0][j]) * min(1, u * 1.6)) for j in range(3))
        ImageDraw.Draw(img).ellipse((cx - rr * 1.25, cy - rr, cx + rr * 1.25, cy + rr), fill=c + (255 if u < 0.7 else int(255 * (1 - u) / 0.3),))
    return img.filter(ImageFilter.GaussianBlur(size / 90))


HUES = ['#FF4A3D', '#FF9A1F', '#FFE14A', '#4DEA7A', '#2EE6E0', '#4A9BFF', '#A56BFF', '#FF62B8']     # as in _primordial.ts


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def dyed(vein_, step=3):
    """A vein with the colours the game sends through it, stopped at one moment."""
    box_ = K._bbox(vein_)
    x0, y0, x1, y1 = box_
    ramp_ = Image.new('RGB', (1, vein_.height))
    line = [c for i, h in enumerate(HUES) for c in ((h, '#FFF3D0') if i % 2 else ('#FFB42E', h))]
    stops = [rgb(line[(i - 2 * step) % 16]) for i in range(17)]
    for y in range(vein_.height):
        t = 16 * max(0.0, min(0.9999, (y1 - y) / max(1, y1 - y0)))
        a, b, k = stops[int(t)], stops[int(t) + 1], t % 1
        ramp_.putpixel((0, y), tuple(int(a[j] + (b[j] - a[j]) * k) for j in range(3)))
    out = ramp_.resize(vein_.size).convert('RGBA')
    out.putalpha(vein_.getchannel('A'))
    return out


def opal(img):
    """The fire inside the black, for the still."""
    k = img.width / SPAN
    cx, cy = img.width / 2, img.width / 2 + (-80 - CY) * k
    fire = Image.new('RGB', img.size)
    for x, y, c in ((-24, 8, 0), (2, -12, 4), (26, 6, 6), (4, 16, 1), (-14, -14, 5)):
        ImageDraw.Draw(fire).ellipse((cx + (x - 15) * k, cy + (y - 12) * k, cx + (x + 15) * k, cy + (y + 12) * k), fill=tuple(int(v * 0.3) for v in rgb(HUES[c])))
    fire = fire.filter(ImageFilter.GaussianBlur(9 * k))
    out = ImageChops.add(img.convert('RGB'), fire).convert('RGBA')
    out.putalpha(img.getchannel('A'))
    return out


def core(img):
    """The sun in the middle of the gem, as firstgem.ts draws it: a pale heart, a gold ring, four thin blades."""
    k = img.width / SPAN
    cx, cy = img.width / 2 - 4 * k, img.width / 2 + (-80 - CY) * k
    r = 7.8 * k
    light = Image.new('RGB', img.size)

    def add(rx, ry, colour, blur):
        nonlocal light
        one = Image.new('RGB', img.size)
        ImageDraw.Draw(one).ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=colour)
        light = ImageChops.add(light, one.filter(ImageFilter.GaussianBlur(blur)))
    add(r * 1.7, r * 1.7, (150, 84, 14), r * 0.75)
    add(r * 2.7, r * 0.12, (255, 226, 150), r * 0.13)
    add(r * 0.12, r * 2.7, (255, 226, 150), r * 0.13)
    add(r * 0.8, r * 0.8, (255, 236, 190), r * 0.24)
    out = ImageChops.add(img.convert('RGB'), light).convert('RGBA')
    out.putalpha(img.getchannel('A'))
    ImageDraw.Draw(out).ellipse((cx - r * 1.08, cy - r * 1.08, cx + r * 1.08, cy + r * 1.08), outline=(255, 190, 64, 255), width=max(2, round(1.7 * k)))
    return out


def haloed(img):
    """A Primordial's light hugs the black, so it is found on any ground at any size."""
    k = img.width / SPAN
    a = img.getchannel('A').point(lambda v: 255 if v > 128 else 0)
    near = a.filter(ImageFilter.GaussianBlur(2.6 * k)).point(lambda v: min(255, int(v * 1.5)))
    cx, cy = img.width / 2, img.width / 2 + (-80 - CY) * k
    small = Image.new('RGB', (96, 96))
    for y in range(96):
        for x in range(96):
            t = (math.atan2(y * img.width / 96 - cy, x * img.width / 96 - cx) / TAU % 1) * 8
            p, q, u = rgb(HUES[int(t) % 8]), rgb(HUES[(int(t) + 1) % 8]), t % 1
            small.putpixel((x, y), tuple(int((p[j] + (q[j] - p[j]) * u) * 0.8 + (255, 200, 90)[j] * 0.2) for j in range(3)))
    glow_ = small.resize(img.size, Image.BICUBIC).convert('RGBA')
    glow_.putalpha(near)
    glow_.alpha_composite(img)
    return glow_


def still_of(skin, get):
    spec = SKINS[skin]
    first = get(next(p for p in spec['still'] if p[0] != '*'))
    out = Image.new('RGBA', first.size, (0, 0, 0, 0))
    for part in spec['still']:
        if part == '*sun':
            layer = sun(first.width)
        elif part == '*core':
            out = core(out)
            continue
        elif part == '*corona':
            layer = Image.new('RGBA', first.size, (0, 0, 0, 0))
            f = get('petal')
            for i in range(8):
                q = f.rotate(-45 * i, Image.BICUBIC)
                layer.paste(q, (0, round((-80 - CY) * first.width / SPAN)), q)
        elif part == '*wings':
            layer = Image.new('RGBA', first.size, (0, 0, 0, 0))
            k = first.width / SPAN
            f0, veins = get('feather'), get('feathervein')
            for n, (deg, size) in reversed(list(enumerate(WINGS))):
                for s in (1, -1):
                    f = f0.copy()
                    tint = Image.new('RGBA', f.size, rgb(HUES[(n + (0 if s > 0 else 7)) % 8]) + (0,))
                    tint.putalpha(veins.resize(f.size).getchannel('A'))
                    f.alpha_composite(tint)
                    q = f.resize((round(f.width * size),) * 2, Image.LANCZOS)
                    if s < 0:
                        q = q.transpose(Image.FLIP_LEFT_RIGHT)
                    q = q.rotate(-s * deg, Image.BICUBIC)
                    a = math.radians(s * deg)
                    x, y = first.width / 2 + 30 * k * math.sin(a), first.width / 2 + (-80 - CY) * k - 30 * k * math.cos(a)
                    layer.paste(q, (round(x - q.width / 2), round(y - q.height / 2)), q)
        else:
            layer = get(part)
            if part + 'vein' in spec['parts']:
                layer = layer.copy()
                layer.alpha_composite(dyed(get(part + 'vein').resize(layer.size)))
            if (skin, part) in TURNS:
                layer = opal(layer)
            if layer.size != first.size:
                layer = layer.resize(first.size, Image.LANCZOS)
            if part in spec['loose']:
                g_ = spec.get('grow', {}).get(part, 1)
                if g_ != 1:
                    d = round(layer.width * (1 - 1 / g_) / 2)
                    layer = layer.crop((d, d, layer.width - d, layer.width - d)).resize(layer.size, Image.LANCZOS)
                lifted = Image.new('RGBA', first.size, (0, 0, 0, 0))
                dx, dz = spec.get('lift', {}).get(part, (0, 0))
                k = first.width / SPAN
                lifted.paste(layer, (round(dx * k), round((-80 - CY - dz) * k)))
                layer = lifted
        if part in spec.get('nudge', {}):
            dx, dz = spec['nudge'][part]
            layer = ImageChops.offset(layer, round(dx * layer.width / SPAN), round(-dz * layer.width / SPAN))
        out.alpha_composite(layer)
    if spec.get('deep'):
        out = haloed(out)
    return out


def export_skin(skin):
    """Loose parts are modelled round the head's middle; the exporter wants them round the frame's."""
    spec = SKINS[skin]
    parts = {}
    for part in spec['parts']:
        n = TURNS.get((skin, part))
        for f in range(n or 1):
            parts[(f'{part}{f}' if f else 'head') if n else part] = finished(skin, part, f)
    most = {p: spec.get('px', {}).get(p.rstrip('0123456789'), 512 if not p.endswith('vein') else 320) for p in parts}
    # the head measure is taken on the still, where the face stands
    still = still_of(skin, lambda q: finished(skin, q))
    K.export(skin, parts, still=still, loose=spec['loose'], quality=spec.get('quality', 74), face=spec['face'], part_px=most)


def main():
    args = sys.argv[1:]
    samples, px, names, look, export_ = 20, int(SPAN * 4), [], None, False
    i = 0
    while i < len(args):
        a = args[i]
        if a == '--samples':
            samples, i = int(args[i + 1]), i + 1
        elif a == '--px':
            px, i = int(args[i + 1]), i + 1
        elif a == '--look':
            look, i = args[i + 1], i + 1
        elif a == '--export':
            export_ = True
        else:
            names.append(a)
        i += 1
    skins = []
    for n in names:
        skin, _, part = n.partition(':')
        skins.append(skin)
        if look and not part:
            continue
        part, _, frame = part.partition('#')
        for p in ([part] if part else SKINS[skin]['parts']):
            if export_ and not part:
                break
            count = TURNS.get((skin, p), 1)
            for f in ([int(frame)] if frame else range(count)):
                render_one(skin, p, f, samples, px)
    if look:
        still = still_of(skins[0], lambda p: finished(skins[0], p))
        side = 620
        board = Image.new('RGB', (side + 300, side), (120, 72, 40))
        ImageDraw.Draw(board).rectangle((side, 0, side + 300, side), fill=(42, 23, 16))
        big = still.resize((side, side), Image.LANCZOS)
        board.paste(big, (0, 0), big)
        s2 = still.resize((230, 230), Image.LANCZOS)
        board.paste(s2, (side + 35, 20), s2)
        s3 = still.resize((86, 86), Image.LANCZOS)
        board.paste(s3, (side + 30, 300), s3)
        ImageDraw.Draw(board).rectangle((side + 150, 290, side + 260, 400), fill=(120, 72, 40))
        board.paste(s3, (side + 160, 300), s3)
        g = s2.convert('LA').convert('RGBA')
        board.paste(g, (side + 35, 395), g)
        board.save(look)
    if export_:
        for skin in dict.fromkeys(skins):
            export_skin(skin)


if __name__ == '__main__':
    main()
