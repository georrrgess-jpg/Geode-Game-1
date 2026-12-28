"""The third batch of Treasure Vault skins: src/assets/skins/*.webp and src/vault/skinMeta3.ts.

Same frame, light, finish and file layout as art/skins.py, whose exporter is reused as it stands.
Parts the game moves are separate renders; src/vault/skinArt.ts animates them.

    python art/skins3.py [skin[:part] ...] [--samples N] [--export-only] [--sheet PATH]
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402
from mathutils import Euler, Matrix, Vector, noise  # noqa: E402
from PIL import Image  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import skins as base  # noqa: E402
from skins import P, head  # noqa: E402
from skins_lib import *  # noqa: E402,F401,F403

SCRATCH, RAW, OUT = base.SCRATCH, base.RAW, base.OUT
META_TS = os.path.join(rig.ROOT, 'src', 'vault', 'skinMeta3.ts')
PI, TAU = math.pi, math.tau


def mix(a, b, k):
    k = max(0.0, min(1.0, k))
    return tuple(a[i] + (b[i] - a[i]) * k for i in range(4))


def smooth(lo, hi, x):
    k = max(0.0, min(1.0, (x - lo) / (hi - lo)))
    return k * k * (3 - 2 * k)


def tones(cols, k):
    """A linear colour from a list of them, k = 0..1."""
    k = max(0.0, min(0.9999, k)) * (len(cols) - 1)
    return mix(cols[int(k)], cols[int(k) + 1], k - int(k))


def sheen(rough=0.5, alpha=1.0):
    """Glass painted by the 'col' attribute: its alpha is how much of the pane is seen."""
    m = bpy.data.materials.new('pane')
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    for n in list(nodes):
        nodes.remove(n)
    out = nodes.new('ShaderNodeOutputMaterial')
    mix_ = nodes.new('ShaderNodeMixShader')
    clear = nodes.new('ShaderNodeBsdfTransparent')
    em = nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = 1.2
    at = nodes.new('ShaderNodeAttribute')
    at.attribute_name = 'col'
    links.new(at.outputs['Color'], em.inputs['Color'])
    links.new(at.outputs['Alpha'], mix_.inputs['Fac'])
    links.new(clear.outputs[0], mix_.inputs[1])
    links.new(em.outputs[0], mix_.inputs[2])
    links.new(mix_.outputs[0], out.inputs['Surface'])
    return m


# ====================================================================== CELESTIAL: worldtree
SEASONS = {
    # leaf: shadow to light; edge: the rim of cast metal round every leaf; gem: the fruit (deep, middle, light)
    'spring': dict(leaf=['#04380E', '#127A12', '#4EB80E', '#B4EC2C'], edge='#FFDA3C', under='#0E3A18', gem=('#A80A58', '#FF3C94', '#FFD0E8')),
    'summer': dict(leaf=['#012C22', '#006A40', '#04A858', '#4CEC8C'], edge='#FFD23C', under='#032E26', gem=('#C85A00', '#FFA814', '#FFF4B0')),
    'autumn': dict(leaf=['#701004', '#CC3604', '#FA7C04', '#FFC428'], edge='#FFEC84', under='#521408', gem=('#8E0220', '#EE1A3A', '#FFA8AC')),
    'winter': dict(leaf=['#123E94', '#2E7CE0', '#78BCFA', '#DCF2FF'], edge='#FFF8E4', under='#234A86', gem=('#0A32B0', '#2480FF', '#C4F4FF')),
}
# the masses of the crown: middle, half sizes. Air between them shows the boughs and the great fruit.
PADS = [((3, 3, 61), (27, 18, 13)), ((-33, 0, 44.5), (17.5, 15, 11.5)), ((35, 1, 42), (16.5, 15, 11)),
        ((-45, 0, 24), (10, 11, 6.5)), ((44, -2, 19), (9, 11, 7)), ((23, -11, 21), (11, 9, 5.5)), ((-20, -10, 20), (9, 7, 4.5))]
WT_HEAD = (7, 0, 20)


def white_gold(shine=0.2):
    """The metal of the World Tree, a little lit from within so it never goes grey."""
    return mat('#FFE0A0', metal=1.0, rough=0.2, coat=0.3, emit='#FFC860', strength=shine)


def old_bark(stretch=(4.2, 4.2, 0.5)):
    return noisy(mat('#6E4226', rough=0.5, coat=0.15), [(0.32, '#381608'), (0.5, '#84441A'), (0.68, '#D88A3E')], scale=1.5,
                 stretch=stretch, detail=5, distort=0.8, bump=0.8)


def leaf_field(points, material, cols, edge):
    """Every leaf of the crown in one mesh. points: (base, direction, normal, length, width, tone)."""
    bm = bmesh.new()
    vcols = []
    US, WS = (0.0, 0.2, 0.46, 0.74, 1.0), (0.12, 0.84, 1.0, 0.62, 0.03)
    for b, d, n, ln, wd, tone in points:
        s = d.cross(n).normalized()
        rows = []
        for u, w in zip(US, WS):
            row = []
            for v in (-1, -0.84, -0.78, 0, 0.78, 0.84, 1):
                rim = abs(v) > 0.8
                q = b + d * (ln * u) + s * (wd * w * v) + n * (1.7 * math.sin(u * PI) + (1.1 * abs(v)) * w + (0.5 if rim else 0))
                row.append(bm.verts.new(q * U))
                vcols.append(mix(edge, cols[2], max(0.0, 0.75 - tone)) if rim else tones(cols, tone + 0.24 * (u - 0.4) + (0.1 if v == 0 else 0)))
            rows.append(row)
        for a, c in zip(rows, rows[1:]):
            for j in range(6):
                bm.faces.new((a[j], a[j + 1], c[j + 1], c[j]))
    obj = L.mesh_obj('leaves', bm, material, True)
    paint(obj.data, vcols)
    return obj


def gem_fruit(q, r, stone, metal_, heart=None):
    """A cut stone hanging from a little cap of white gold."""
    q = Vector(q)
    prof = [(0.05, -1.25), (0.62, -0.62), (1.0, 0.05), (0.78, 0.5), (0.42, 0.72)]
    o = lathe([(a * r, h * r) for a, h in prof], stone, at=tuple(q), sides=8)
    for poly in o.data.polygons:
        poly.use_smooth = False
    o.rotation_euler = (math.radians(14), 0, math.radians(22))
    lathe([(0.62 * r, 0.5 * r), (0.6 * r, 0.8 * r), (0.2 * r, 1.05 * r), (0.12 * r, 1.4 * r)], metal_, at=tuple(q), sides=20)
    ball(0.16 * r, glow('#FFFFFF', 2.5), at=tuple(q + Vector((-0.36 * r, -0.86 * r, 0.16 * r))), scale=(1, 0.5, 1.5), detail=2)


def crown(season):
    spec = SEASONS[season]
    cols, edge = [lin(c) for c in spec['leaf']], lin(spec['edge'])
    skin = vcol(rough=0.4, coat=0.25, emit=0.2)
    under = mat(spec['under'], rough=0.7, emit=spec['under'], strength=0.3)
    bark, wg = old_bark(), white_gold()
    deep, mid, pale = spec['gem']
    stone = fresnel(deep, pale, emit=0.95, rough=0.05, metal_=0.35, blend=0.42, mid=mid)
    R = seeded(12)
    light = Vector((-0.5, -0.42, 0.76)).normalized()
    # the hammer: a log laid across the roots, with a face of white gold to the left
    with head(rot=WT_HEAD, at=(0, 0, 1.6)):
        def log(u, a):
            k = 1 + 0.05 * math.sin(a * 3 + u * 9) + 0.035 * math.sin(a * 7 - u * 16)
            return k, k

        o = loft([(-46, 0, 0), (-20, 0, 0), (6, 0, 1), (28, 0, 3), (40, 0, 6), (48, 0, 13)], [14.0, 13.6, 14.0, 12.4, 8.5, 3.0],
                 [14.0, 13.6, 14.0, 12.4, 8.5, 3.0], old_bark((0.5, 4.2, 4.2)), n=80, sides=40, cross=log)
        # white gold runs along the log and follows it up into the last twig
        for ph, w in ((-58, 1.1), (-22, 1.7), (16, 1.5), (52, 1.2)):
            pts = []
            for i in range(40):
                u = i / 39
                x = -36 + 84 * u
                r = 15.0 if x < 8 else 15.0 - 11.6 * ((x - 8) / 40) ** 1.7
                a = math.radians(ph + 24 * math.sin(u * 7 + ph))
                lift = max(0, x) * 0.09 + (0 if x < 28 else (x - 28) ** 2 * 0.022)
                pts.append((x, -r * math.cos(a), r * math.sin(a) + lift + 0.5))
            tube(pts, w, wg, radii=[1] * 28 + [1 - 0.06 * k for k in range(12)])
        # collar, neck and face
        for x, r, t in ((-33.5, 15.6, 1.7), (-37.6, 16.2, 2.4)):
            torus(r, t, wg, at=(x, 0, 0), rot=(0, 90, 0))
        bar(-43.6, 15.4, 11, wg, bevel=1.0)
        for i in range(8):
            a = TAU * i / 8
            ball(2.4, stone, at=(-43, -15.6 * math.cos(a), 15.6 * math.sin(a)), detail=3)
        lathe([(15.0, 0), (18.6, 2.4), (19.0, 8.5), (17.4, 10.6), (13.6, 11.2), (12.8, 10.0), (0.05, 10.0)], wg, at=(-48, 0, 0), rot=(0, -90, 0))
        torus(8.6, 0.7, wg, at=(-58.2, 0, 0), rot=(0, 90, 0))
        o = lathe([(6.8, 0), (5.2, 2.4), (0.05, 3.2)], stone, at=(-57.9, 0, 0), rot=(0, -90, 0), sides=8)
        for poly in o.data.polygons:
            poly.use_smooth = False
        # the socket the roots hold
        torus(11.6, 1.6, wg, at=(2, 0, -12.6))
    with head(rot=(0, 0, 0)):
        # boughs: each one ends inside its own mass of leaves
        boughs = [([(4, 3, 9), (0, 4, 24), (-5, 5, 38), (2, 5, 56)], 5.6), ([(-6, 2, 10), (-12, 3, 24), (-26, 3, 33), (-35, 2, 42)], 4.4),
                  ([(12, 2, 9), (17, 3, 22), (29, 4, 31), (38, 3, 40)], 4.6), ([(-22, 0, 10), (-31, 0, 16), (-43, 0, 21)], 2.6),
                  ([(34, 0, 6), (43, 0, 9), (49, 0, 15)], 2.6), ([(14, -4, 11), (18, -8, 15), (23, -10, 19)], 2.2),
                  ([(-10, -5, 11), (-15, -8, 14), (-19, -10, 17)], 2.0)]
        for path, r in boughs:
            loft(path, [r * 1.25, r, r * 0.8, r * 0.5], [r * 1.25, r, r * 0.8, r * 0.5], bark, n=36, sides=16)
            line = spline(path, 24)
            tube([(q.x - 0.2 * r, q.y - r * (1.18 - 0.6 * i / 23), q.z) for i, q in enumerate(line)], 0.85, wg)
        pts = []
        golden = PI * (3 - math.sqrt(5))
        for ci, (c, s) in enumerate(PADS):
            c = Vector(c)
            ball(1, under, at=tuple(c + Vector((0, 1, -1.5))), scale=tuple(v * 0.8 for v in s), detail=4)
            area = (s[0] * s[2] + s[0] * s[1] + s[1] * s[2]) / 3
            n_ = int(0.2 * area) + 20
            for i in range(n_):
                h = 1 - 2 * (i + 0.5) / n_
                a = golden * i + ci
                rr = math.sqrt(1 - h * h)
                e = Vector((rr * math.cos(a), rr * math.sin(a), h))
                if e.y > 0.5:
                    continue
                n = Vector((e.x / s[0], e.y / s[1], e.z / s[2])).normalized()
                q = c + Vector((e.x * s[0], e.y * s[1], e.z * s[2])) * R.uniform(0.88, 1.0)
                # leaves lie out and down over the edge of the mass, like tiles
                out = Vector((e.x, e.y * 0.6, -0.42 - 0.25 * h))
                d = out - n * out.dot(n) * 0.75
                if d.length < 0.2:
                    d = Vector((-0.6, -0.7, 0))
                d = (d.normalized() + n.cross(d.normalized()) * R.uniform(-0.45, 0.45)).normalized()
                up = (n - d * n.dot(d)).normalized()
                lit = 0.36 + 0.36 * n.dot(light) + 0.26 * h + R.uniform(-0.08, 0.08)
                k = 0.86 if s[0] < 16 else 1.0
                pts.append((q - d * 3.6, d, up, R.uniform(11.0, 13.6) * k, R.uniform(4.3, 5.3) * k, lit))
        leaf_field(pts, skin, cols, edge)
        # fruit in three sizes: the great one hangs in the open heart of the crown
        gem_fruit((3, -13, 34), 8.6, stone, wg)
        for q in ((-33, -17, 30.5), (40, -16, 28), (-10, -20, 52), (24, -18, 50.5)):
            gem_fruit(q, 4.9, stone, wg)
        for q in ((-50, -12, 15.5), (-26, -18, 47), (-45, -14, 41), (13, -20, 63), (-9, -17, 69), (45, -15, 40), (33, -19, 13), (49, -13, 11), (33, -18, 39)):
            gem_fruit(q, 3.0, stone, wg)
    # the orbit ring: it runs through the leaves, before them and behind them
    ring_ = []
    for i in range(96):
        a = TAU * i / 96
        q = Matrix.Rotation(math.radians(13), 3, 'Y') @ Matrix.Rotation(math.radians(27), 3, 'X') @ Vector((58.5 * math.cos(a), 40 * math.sin(a), 0))
        ring_.append(tuple(q + Vector((1, -2, 34 + HZ))))
    tube(ring_, 1.9, white_gold(0.3), closed=True)
    for i, r in ((57, 4.4), (86, 3.4), (70, 2.4)):
        ball(r, stone, at=ring_[i], detail=4)
        q = Vector(ring_[i])
        torus(r + 0.9, 0.8, wg, at=tuple(q), rot=(70, 25, 0))


def worldtree_head():
    crown('spring')


def worldtree_summer():
    crown('summer')


def worldtree_autumn():
    crown('autumn')


def worldtree_winter():
    crown('winter')


def worldtree_haft():
    """The roots wind down round each other, thin out into the grip and close on a seed of light."""
    bark, wg = old_bark(), white_gold()
    n = 5
    #        design y, distance from the axis, turn
    rows = [(-94, 36, 2.05), (-80, 27, 1.9), (-67, 15, 1.65), (-56, 7.4, 1.35), (-42, 4.9, 0.95), (-26, 4.2, 0.5), (-12, 4.5, 0.05),
            (-3, 7.6, -0.2), (6, 12.6, -0.36), (16, 12.6, -0.5), (24, 7.6, -0.6), (29, 9.6, -0.66), (31, 16, -0.7), (28, 20.5, -0.72)]
    rad = [3.6, 4.8, 5.8, 5.6, 4.6, 4.0, 3.9, 3.6, 2.9, 2.6, 2.7, 2.4, 1.7, 0.6]
    for k in range(n):
        a0 = TAU * k / n + 0.35
        path = [(d * math.cos(a0 + t * 2.0), d * math.sin(a0 + t * 2.0) * 0.86, z(y)) for y, d, t in rows]

        def lumpy(u, a, k=k):
            return (1 + 0.07 * math.sin(a * 4 + u * 11 + k) + 0.05 * math.sin(u * 40 + a * 2 + k),) * 2

        loft(path, rad, rad, bark, n=110, sides=22, cross=lumpy)
        # white gold lies in the furrow between two roots, and runs as a finer line along each back
        b0 = a0 + PI / n
        tube(spline([((d + 3.0) * math.cos(b0 + t * 2.0), (d + 3.0) * math.sin(b0 + t * 2.0) * 0.86, z(y)) for y, d, t in rows[2:8]], 60), 1.35, wg)
        ridge = [((d + r * 1.0) * math.cos(a0 + t * 2.0), (d + r * 1.0) * math.sin(a0 + t * 2.0) * 0.86, z(y))
                 for (y, d, t), r in zip(rows, rad)][2:13]
        tube(spline(ridge, 90), 0.75, wg)
    # two bands make the grip; the seed is a cut stone the roots have closed on
    for y, r in ((-45, 10.6), (-6, 9.4)):
        cyl(r, 4.6, wg, at=(0, 0, z(y)), bevel=1.2)
        for dy in (-2.6, 2.6):
            torus(r, 0.95, wg, at=(0, 0, z(y + dy)))
        for a in (-120, -90, -60):
            ball(1.25, fresnel('#0FB878', '#E8FFF0', emit=1.0, mid='#4CF0A8'), at=(r * math.cos(math.radians(a)), r * math.sin(math.radians(a)), z(y)), detail=3)
    seed = fresnel('#0A9A64', '#E8FFF0', emit=1.1, mid='#34E89C')
    o = lathe([(0.1, -13), (6.4, -7), (9.6, 0.5), (6.6, 7.5), (0.1, 12)], seed, at=(0, 0, z(11)), rot=(0, 0, 20), sides=8)
    for poly in o.data.polygons:
        poly.use_smooth = False
    # two roots that stray
    loft([(-9, -4, z(-54)), (-17, -5, z(-52)), (-21, -5, z(-45)), (-18, -5, z(-40))], [4.0, 3.2, 2.3, 0.9], [4.0, 3.2, 2.3, 0.9], bark, n=26, sides=16)
    loft([(9, -4, z(-52)), (16, -5, z(-52)), (20, -5, z(-46)), (18, -5, z(-41))], [3.6, 2.8, 2.0, 0.8], [3.6, 2.8, 2.0, 0.8], bark, n=26, sides=16)
    ball(1.9, wg, at=(-18, -5, z(-39)), detail=3)
    ball(1.7, wg, at=(18, -5, z(-40)), detail=3)


def _leaf(season):
    spec = SEASONS[season]
    c = spec['leaf']
    if season == 'winter':
        c = ['#2E78D8', '#5CA8F4', '#A4D6FF', '#E4F6FF']  # a single white leaf would be lost on a pale bench
    skin, rim = vcol(rough=0.25, coat=0.8, emit=0.2), white_gold(0.25)
    path, wide = [(0, 0, -13), (1.2, 0, -5), (0.8, 0, 5), (-1.5, 0, 14)], [1.0, 7.0, 6.2, 0.3]
    loft([(x, 0.8, h) for x, y, h in path], [w + 1.3 for w in wide], [0.8, 1.2, 1.0, 0.3], rim, n=30, sides=20)
    loft(path, wide, [0.8, 1.3, 1.1, 0.3], skin, n=30, sides=20, colors=[c[1], c[2], c[2], c[3]])
    tube([(0, -1.5, -17), (1.0, -1.8, -4), (-0.6, -1.4, 10)], 0.75, rim, radii=[1.2, 1, 0.4])


def worldtree_leaf0():
    _leaf('spring')


def worldtree_leaf1():
    _leaf('summer')


def worldtree_leaf2():
    _leaf('autumn')


def worldtree_leaf3():
    _leaf('winter')


# ====================================================================== LEGENDARY: sunscarab
def _faience():
    turq = vcol(rough=0.12, coat=1.0, emit=0.08)
    lapis = mat('#1238B0', metal=0.3, rough=0.14, coat=1.0, emit='#0A28A0', strength=0.12)
    goldm = gold(0.16, '#FFC22E')
    ruby = gem('#FF3A20', 0.4)
    sand = noisy(mat('#E8D6A8', rough=0.5, coat=0.3), [(0.35, '#CDB67E'), (0.6, '#FBEFCB')], scale=9, bump=0.25)
    return turq, lapis, goldm, ruby, sand


TURQ = [lin(c) for c in ('#046A78', '#06A0A4', '#18D2C4', '#90FFEA')]
TILT_S = (8, 0, 0)  # symmetrical, so one wing and one wing case serve both sides
CASE = dict(cz=-9, rx=37, ry=23, rz=33)


def case_at(lat, phi, lift=0.0):
    c = CASE
    return Vector(((c['rx'] + lift) * math.cos(lat) ** 0.8 * math.sin(phi), -(c['ry'] + lift) * math.cos(lat) ** 0.8 * math.cos(phi),
                   c['cz'] + (c['rz'] + lift) * math.sin(lat)))


def sunscarab_case():
    """The right wing case: glazed turquoise, combed with grooves, framed and inlaid with gold."""
    turq, lapis, goldm, ruby, sand = _faience()
    with head(rot=TILT_S):
        la0, la1, ph0, ph1 = -1.45, 0.68, 0.02, 1.62

        def fn(u, v):
            lat, phi = la0 + (la1 - la0) * u, ph0 + (ph1 - ph0) * v
            groove = 0.5 + 0.5 * math.cos(v * TAU * 5)
            q = case_at(lat, phi, -1.0 * (1 - groove) ** 3)
            k = 0.62 * groove ** 0.5 + 0.34 * smooth(-0.9, 0.6, lat) - 0.2 * smooth(0.75, 1.0, v) + 0.1 * noise.noise(q * 0.08)
            return tuple(q), tones(TURQ, k)

        o = surface(60, 110, fn, turq, wrap=False, caps=False)
        so = o.modifiers.new('thick', 'SOLIDIFY')
        so.thickness = 2.0 * U
        edge = [case_at(la0 + (la1 - la0) * i / 20, ph0, 0.6) for i in range(21)]
        edge += [case_at(la1, ph0 + (ph1 - ph0) * i / 14, 0.6) for i in range(1, 15)]
        edge += [case_at(la1 + (la0 - la1) * i / 20, ph1, 0.6) for i in range(1, 20)]
        tube([tuple(q) for q in edge], 1.5, goldm, closed=True)
        # an inlaid band of lapis and gold, and a red stone at the shoulder
        for lat, r in ((0.28, 1.05), (0.06, 1.05)):
            tube([tuple(case_at(lat - 0.12 * math.sin(i / 14 * PI), ph0 + (ph1 - ph0) * i / 14, 0.5)) for i in range(15)], r, goldm)
        for i in range(6):
            v = (i + 0.6) / 6.4
            phi = ph0 + (ph1 - ph0) * v
            q = case_at(0.17 - 0.12 * math.sin(v * PI), phi, 0.6)
            ball(2.6, lapis if i % 2 else ruby, at=tuple(q), scale=(1, 0.8, 1), detail=4)


def sunscarab_head():
    turq, lapis, goldm, ruby, sand = _faience()
    glaze = mat('#0CB8B4', rough=0.12, coat=1.0, emit='#0AA0A0', strength=0.1)
    with head(rot=TILT_S):
        # what the open cases show: a lapis back ringed with gold
        ball(1, lapis, at=(0, 0, -9), scale=(33, 17, 30), detail=6)
        for h, r in ((8, 1.3), (-2, 1.3), (-12, 1.3), (-22, 1.2), (-31, 1.0)):
            k = math.sqrt(max(0.05, 1 - ((h + 9) / 30) ** 2))
            torus(1, 0.045, goldm, at=(0, 0, h), scale=(33 * k, 17 * k, 24))
        set_stone(6.0, 7.6, ruby, goldm, at=(0, -17.5, -6))
        # the shield behind the head
        ball(1, glaze, at=(0, -1, 19), scale=(31.5, 18, 13.5), detail=6)
        torus(1, 0.05, goldm, at=(0, -1, 11.5), rot=(0, 0, 0), scale=(30, 18.6, 30))
        for x in (-19, 0, 19):
            ball(3.7 if x else 4.6, ruby if not x else lapis, at=(x, -17.6 + abs(x) * 0.26, 20.5), scale=(1, 0.6, 1), detail=4)
            torus(4.4 if x else 5.3, 0.9, goldm, at=(x, -17.2 + abs(x) * 0.26, 20.5), rot=(90, 0, x * 1.2))
        # the head: a golden spade with teeth, and two dark eyes
        ball(1, goldm, at=(0, -4, 32.5), scale=(16, 12, 8.5), detail=5)
        for i in range(5):
            a = math.radians(90 + (i - 2) * 27)
            cyl(3.4, 9, goldm, at=(13.5 * math.cos(a), -6, 32.5 + 8.4 * math.sin(a)), rot=(0, 90 - math.degrees(a), 0), r2=1.4, bevel=0.6)
        for s in (-1, 1):
            ball(4.0, mat('#0A1240', rough=0.05, coat=1.0), at=(s * 11.5, -11.5, 32), detail=4)
            ball(1.2, glow('#FFFFFF', 1.6), at=(s * 11.5 - 1.2, -15.2, 33.4), detail=2)
            # arms that hold up the sun
            tube([(s * 23, -8, 25), (s * 33, -9, 36), (s * 30, -10, 48), (s * 20, -11, 53)], 3.4, glaze, radii=[1.3, 1.1, 0.9, 0.6])
            ball(4.4, goldm, at=(s * 33, -9, 37.5), detail=4)
            for d in (-3.5, 1, 5.5):
                ball(1.7, goldm, at=(s * (32.6 - 0.25 * max(0.0, d + 3) ** 1.6), -12.2, 43 + d), detail=3)
            tube([(s * 21, -11, 52.6), (s * 16.5, -13, 52.6), (s * 13.5, -14, 50)], 2.0, goldm, radii=[1.2, 1, 0.5])
            # the legs it strikes with
            for (x0, h0), (x1, h1), (x2, h2), (x3, h3) in (((30, 6), (45, 11), (51.5, 1), (49, -7)), ((26, -22), (41, -23), (45, -36), (40, -43))):
                tube([(s * x0, -2, h0), (s * x1, -5, h1), (s * x2, -6, h2), (s * x3, -6, h3)], 3.3, glaze, radii=[1.4, 1.2, 0.95, 0.5])
                ball(4.3, goldm, at=(s * x1, -5, h1), detail=4)
                ball(2.6, goldm, at=(s * x2, -6, h2), detail=3)


def sunscarab_wing():
    """The right wing, spread: three tiers of feathers in lapis, turquoise and gold."""
    turq, lapis, goldm, ruby, sand = _faience()
    skin = vcol(rough=0.16, coat=0.9, emit=0.22)
    with head(rot=TILT_S):
        def tier(count, r0, r1, a0, a1, w, cols, y, root):
            for i in range(count):
                k = i / (count - 1)
                a = math.radians(a0 + (a1 - a0) * k)
                ln = r1 * (1 - 0.34 * k ** 1.3)
                d = Vector((math.cos(a), 0, math.sin(a)))
                b = Vector(root)
                pts = [tuple(b + d * (r0 + (ln - r0) * u) + Vector((0, y - 1.4 * i * 0.3, -3.5 * u * u * (1 + k)))) for u in (0, 0.35, 0.72, 1)]
                loft(pts, [w * 0.5, w, w * 1.08, w * 0.35], [0.9, 1.2, 1.1, 0.5], skin, n=30, sides=18, colors=cols)

        tier(9, 26, 80, 27, -44, 5.4, ['#0A2EA0', '#1550E0', '#28A8F0', '#FFD040'], 3, (6, 0, 6))
        tier(8, 16, 57, 26, -42, 5.0, ['#067C88', '#0CC0B8', '#5CF5DC', '#FFE070'], -1, (6, 0, 6))
        tier(6, 6, 37, 24, -40, 4.8, ['#D88A10', '#FFC22E', '#FFE88A', '#FFF8D0'], -5, (6, 0, 6))
        # the bone of the wing
        loft([(4, -8, 8), (26, -9, 20), (52, -8, 30.5), (76, -5, 38)], [5.4, 4.6, 3.4, 1.0], [4.4, 3.8, 3.0, 1.0], goldm, n=40, sides=20)
        for x, h in ((20, 17), (36, 24.6), (51, 30.4)):
            ball(2.4, ruby, at=(x, -13, h), detail=3)


def sunscarab_disc():
    turq, lapis, goldm, ruby, sand = _faience()
    fire = noisy(mat('#FFB81E', rough=0.12, coat=1.0), [(0.3, '#FF7A08'), (0.5, '#FFB81E'), (0.72, '#FFF08A')], scale=1.8, emit=0.85)
    ball(14, fire, scale=(1, 0.42, 1), detail=6)
    torus(15.2, 2.3, goldm, rot=(90, 0, 0))
    for i in range(16):
        a = TAU * i / 16
        ball(1.25, goldm if i % 2 else ruby, at=(15.2 * math.cos(a), -2.6, 15.2 * math.sin(a)), detail=3)


def sunscarab_haft():
    """A little column: sand-coloured drums, one band of glaze, an open lotus under the beetle."""
    turq, lapis, goldm, ruby, sand = _faience()
    glaze = mat('#0CB8B4', rough=0.12, coat=1.0, emit='#0AA0A0', strength=0.1)
    y = -44.0
    i = 0
    while y < 8:
        ln = 6.2
        band = i in (3, 4)
        m = glaze if band else sand
        r = 7.4 + 0.5 * math.sin(i * 0.8)
        lathe([(r - 1.6, z(y + ln)), (r - 0.3, z(y + ln - 0.7)), (r, z(y + ln / 2)), (r - 0.3, z(y + 0.7)), (r - 1.6, z(y))], m, sides=48)
        if i in (2, 4):
            torus(7.7, 1.0, goldm, at=(0, 0, z(y + ln)))
        y += ln
        i += 1
    skin = vcol(rough=0.2, coat=0.8, emit=0.12)
    for ring_, (count, ln, w) in enumerate(((8, 20, 5.4), (8, 15, 4.6))):
        for j in range(count):
            a = TAU * (j + 0.5 * ring_) / count
            d = Vector((math.cos(a), math.sin(a), 0))
            k = 1 + ring_ * 0.12
            pts = [tuple(d * r * k + Vector((0, 0, z(-39) + h * ln / 20))) for r, h in ((6, 0), (10, 7), (13.5, 14), (18, 20))]
            loft(pts, [w * 0.7, w, w * 0.85, 0.5], [1.4, 1.5, 1.2, 0.4], skin, n=24, sides=16, normal=tuple(d),
                 colors=['#046A78', '#0CB8B4', '#5CF5DC', '#FFE070'] if ring_ == 0 else ['#0A2EA0', '#1550E0', '#3C90FF', '#FFE070'])
    # the foot: a gold cap round a red stone
    lathe([(7.6, z(8)), (10.4, z(9.4)), (11.4, z(12.4)), (10, z(16)), (6, z(18.6)), (1, z(19.2))], goldm, sides=48)
    torus(10.9, 1.1, glaze, at=(0, 0, z(12.6)))
    ball(4.2, ruby, at=(0, -9.6, z(13.4)), scale=(1, 0.7, 1), detail=4)


# ====================================================================== EPIC: dragonfly
def _jade():
    enamel = vcol(rough=0.08, coat=1.0, emit=0.14)
    goldm = L.worked('#A8620C', '#F8B42E', '#FFD66C', edge='#FFF4C4', metal=1.0, rough=0.18, coat=0.45, strength=0.05, wear=0.7, dirt=0.75, reach=2.4)
    rose = gem('#FF1E6C', 0.42)
    return enamel, goldm, rose


EMERALD = [lin(c) for c in ('#003A28', '#007A48', '#06B870', '#7CF0B8')]
TEAL = [lin(c) for c in ('#003048', '#006E90', '#08B0CC', '#84ECFA')]
FLY_TILT = (7, 0, 15)


def dragonfly_head():
    """A jeweller's dragonfly seen from above: striking drum, cut eyes, enamelled back, a long ringed tail."""
    enamel, goldm, rose = _jade()

    def bead(x0, x1, r0, r1, cols, zz=0.0, yy=-4.0, belly=0.12, tone=0.0):
        """One enamelled link along the body, light on its shoulder, dark where it meets the gold."""
        def fn(u, v):
            a = v * TAU
            r = (r0 + (r1 - r0) * u) * (1 + belly * math.sin(PI * u))
            k = 0.4 + 0.3 * math.sin(a) + 0.18 * math.sin(PI * u) + tone
            return (x0 + (x1 - x0) * u, yy - r * math.cos(a), zz + r * math.sin(a)), tones(cols, k)
        return surface(24, 56, fn, enamel)

    def ring(x, r, w=1.5, zz=0.0, yy=-4.0):
        torus(r, w, goldm, at=(x, yy, zz), rot=(0, 90, 0))

    with head(rot=FLY_TILT):
        # the striking drum: a stepped gold collar round a cut emerald
        bar(-49.5, 13.4, 12, goldm, sides=72, bevel=1.6, yy=-4)
        for x, r, w in ((-55.4, 13.6, 1.9), (-51.6, 13.4, 0.8), (-44.2, 13.2, 1.5)):
            ring(x, r, w)
        bar(-41, 9.5, 8, goldm, sides=64, bevel=1.4, yy=-4, r2=8)
        L.jewel(11, 11, gem('#10C880', 0.45), at=(-56, -4, 0), rot=(0, 0, -90), sides=10, height=0.4)
        for i in range(12):
            a = TAU * i / 12
            ball(1.25, goldm, at=(-47.9, -4 - 13.6 * math.cos(a), 13.6 * math.sin(a)), detail=3)
        # great cut eyes in gold
        for s in (-1, 1):
            bm = bmesh.new()
            bmesh.ops.create_icosphere(bm, subdivisions=2, radius=10.8 * U)
            o = L.mesh_obj('eye', bm, rose, False)
            o.data.materials.append(L._tone(rose, 0.22))
            o.data.materials.append(L._tone(rose, 1.0, 0.62))
            for i, p in enumerate(o.data.polygons):
                p.material_index = (0, 1, 0, 2, 1, 0, 0, 1, 2, 0, 0)[(i * 7 + i // 5) % 11]
            o.location, o.rotation_euler = V(-35, -10, s * 12.4), (0.3, 0.5, 0.2)
            torus(10.9, 1.5, goldm, at=(-34.6, -8.4, s * 12.4), rot=(90 + s * 14, 0, -8))
        bead(-40, -27, 8, 9, TEAL, yy=-8)
        # the back: two shells of enamel in gold, a great stone between
        bead(-28, 7, 12.5, 11.5, EMERALD, belly=0.42)
        ring(-28, 12.4, 1.7)
        ring(7, 11.4, 1.7)
        for s in (-1, 1):
            tube([(-27, -14.6, s * 6.5), (-19, -17.0, s * 11.6), (-10, -17.4, s * 12.4), (0, -16.2, s * 10.4), (7, -13.4, s * 6)], 1.0, goldm, radii=[0.8, 1.2, 1.2, 1.1, 0.7])
            scroll(-22.6, s * 5.2, 3.2, 1.3, goldm, depth=-19.0, radius=0.75, phase=0, hand=s)
            scroll(1.6, s * 4.6, 3.0, 1.3, goldm, depth=-19.2, radius=0.75, phase=PI, hand=-s)
        set_stone(8.4, 7.4, rose, goldm, at=(-10.4, -21.4, 0), sides=10, claws=6)
        # the tail: links of teal and emerald by turns, a gold ring and three beads at every joint
        x, r = 7.0, 10.0
        for i in range(6):
            ln = 9.6 - i * 0.45
            zz = 0.0052 * max(0, x - 7) ** 1.7
            nz = 0.0052 * max(0, x + ln - 7) ** 1.7
            nr = r * 0.915
            bead(x + 0.6, x + ln, r, nr, TEAL if i % 2 == 0 else EMERALD, zz=(zz + nz) / 2, belly=0.16)
            ring(x + ln + 0.2, nr + 0.5, 1.45, zz=nz)
            for a in (-38, 0, 38):
                ball(1.35 - 0.08 * i, goldm, at=(x + ln * 0.5, -4 - (r * 1.12) * math.cos(math.radians(a)), (zz + nz) / 2 + r * 1.12 * math.sin(math.radians(a))), detail=3)
            x, r = x + ln, nr
        nz = 0.0052 * (x - 7) ** 1.7
        for s in (-1, 1):
            loft([(x, -5, nz + s * 2), (x + 5, -5, nz + s * 5.4), (x + 11, -5, nz + s * 4.6)], [2.8, 2.4, 0.3], [2.6, 2.2, 0.3], goldm, n=18, sides=14)
        ball(3.0, rose, at=(x + 2.4, -7, nz), detail=2)
        # gold legs hold the collar of the haft
        for lx, tx in ((-18, -9), (9, 9)):
            tube([(lx, -8, -13), (lx * 1.12, -13, -20.5), (tx, -13, -26)], 1.35, goldm, radii=[1.2, 1, 0.8])
        lathe([(6, -14), (9.6, -15), (10.2, -20), (9.0, -22), (9.0, -24.6), (10.6, -26), (10.6, -28), (8, -29)], goldm, at=(0, 0, 0), sides=64)


WINGS = {
    # leading edge out, trailing edge back: x, z from the head centre
    'fore': [(-23, 9), (-32, 27), (-42, 49), (-48, 65), (-48, 74), (-42, 77.6), (-33, 73), (-23.5, 58), (-15.5, 39), (-13.5, 21), (-16, 9)],
    'hind': [(-9, 9), (-4.5, 25), (4.5, 43), (14.5, 58), (24, 65), (32, 64.5), (35, 56), (31.5, 41), (22, 26), (11, 14.5), (2, 8)],
}


def _wing(name):
    """Stained glass: every cell its own pane, set in gold."""
    enamel, goldm, rose = _jade()
    ctrl = [Vector((x, 0, h)) for x, h in WINGS[name]]
    loop = spline([tuple(p) for p in ctrl] + [tuple(ctrl[0])], 700)
    root = (loop[0] + ctrl[-1]) * 0.5
    tip = max(ctrl, key=lambda p: (p - root).length)
    axis = (tip - root).normalized()
    side = Vector((axis.z, 0, -axis.x))
    ln = max((p - root).dot(axis) for p in loop)
    flat = [((p - root).dot(axis) / ln, (p - root).dot(side)) for p in loop]

    def inside(u, s):
        """A point u along the wing, s = -1..1 from its leading to its trailing edge."""
        u = max(0.03, min(0.992, u))
        cuts = [a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]) for a, b in zip(flat, flat[1:]) if (a[0] - u) * (b[0] - u) <= 0 and a[0] != b[0]]
        lo, hi = min(cuts), max(cuts)
        return root + axis * (ln * u) + side * (lo + (hi - lo) * (s + 1) / 2)

    R = seeded(3 if name == 'fore' else 8)
    pane = sheen()
    GREEN, SEA, SKY, VIOLET, W = (lin(q) for q in ('#06D880', '#00C4BC', '#18A4FF', '#B466FF', '#F0FFF8'))
    rows = [0.03, 0.17, 0.31, 0.44, 0.56, 0.68, 0.79, 0.9, 0.992]
    lanes = [-1, -0.58, 0.12, 1]
    slant = [0.0, 0.05, -0.02, -0.07]
    nodes_ = [[(u + (slant[j] + R.uniform(-0.012, 0.012) if 0 < i < len(rows) - 1 else 0), s + (R.uniform(-0.06, 0.06) if 0 < j < 3 else 0))
               for j, s in enumerate(lanes)] for i, u in enumerate(rows)]

    def corner(i, j, k, m):
        """Inside cell (i, j) at k along, m across."""
        a, b, c, d = nodes_[i][j], nodes_[i + 1][j], nodes_[i][j + 1], nodes_[i + 1][j + 1]
        return [(a[q] * (1 - k) + b[q] * k) * (1 - m) + (c[q] * (1 - k) + d[q] * k) * m for q in (0, 1)]

    with head(rot=(6, 0, 0)):
        bm = bmesh.new()
        vcols = []
        N = 7
        for i in range(len(rows) - 1):
            for j in range(3):
                u = (rows[i] + rows[i + 1]) / 2 + R.uniform(-0.1, 0.1) + 0.06 * (j - 1)
                tint = mix(mix(GREEN, SEA, smooth(0.05, 0.45, u)), mix(SKY, VIOLET, smooth(0.72, 1.0, u)), smooth(0.45, 0.85, u))
                tint = mix(tint, W, R.choice((0.0, 0.05, 0.16, 0.3)))
                grid = []
                for a in range(N + 1):
                    line = []
                    for b in range(N + 1):
                        k, m = a / N, b / N
                        p = inside(*corner(i, j, k, m))
                        line.append(bm.verts.new((p + Vector((0, -7, 0))) * U))
                        # each pane is deep at its foot and catches light along the upper edge
                        lit = max(0.0, 1 - m * 1.5) * (0.35 + 0.65 * k)
                        col = mix(mix(mix((0, 0, 0, 1), tint, 0.62), tint, 0.3 + 0.7 * k), W, 0.5 * lit ** 1.6)
                        vcols.append((col[0], col[1], col[2], 0.84 + 0.12 * lit))
                    grid.append(line)
                for a in range(N):
                    for b in range(N):
                        bm.faces.new((grid[a][b], grid[a + 1][b], grid[a + 1][b + 1], grid[a][b + 1]))
        paint(L.mesh_obj('pane', bm, pane, True).data, vcols)
        ink = mat('#2A130C', rough=0.9)
        edge = [(p.x, -7.4, p.z) for p in loop[:-1:20]]
        tube([(x, -5.4, h) for x, _, h in edge], 2.1, ink, closed=True)
        n = len(edge)
        # the leading edge is the stout one
        tube(edge, 1.35, goldm, closed=True, radii=[1.25 if i < n * 0.45 else 0.85 for i in range(n)])
        for j in (1, 2):
            pts = [inside(*corner(min(i, len(rows) - 2), j, 0.0 if i < len(rows) - 1 else 1.0, 0.0)) for i in range(len(rows))]
            tube([(p.x, -7.8, p.z) for p in pts], 0.8, goldm, radii=[1.3 - 0.09 * i for i in range(len(pts))])
        for i in range(1, len(rows) - 1):
            pts = [inside(*nodes_[i][j]) for j in range(4)]
            tube([(p.x, -7.7, p.z) for p in pts], 0.55, goldm, smooth=False)
        # the jewel by the tip that every dragonfly wears
        q = inside(0.845, -0.55)
        set_stone(3.0, 3.0, rose, goldm, at=(q.x, -9, q.z), sides=8, claws=0)


def dragonfly_fore():
    _wing('fore')


def dragonfly_hind():
    _wing('hind')


def _sprig(points, widths, enamel, goldm):
    """An enamelled leaf with a gold rib."""
    loft(points, widths, [w * 0.3 + 0.2 for w in widths], enamel, n=30, sides=18, colors=['#00603C', '#0CA868', '#5CECA8'])
    mid = spline(points, 9)
    tube([(p.x, p.y - 1.5, p.z) for p in mid[:-1]], 0.55, goldm, radii=[1.3 - 0.1 * i for i in range(8)])


def dragonfly_haft():
    """Polished cane with gold at every joint, a grip of silk cord and a tassel."""
    enamel, goldm, rose = _jade()
    cane = L.worked('#8A4408', '#D07C1C', '#F2AC44', edge='#FFDC90', rough=0.2, coat=0.9, grain='z', strength=0.12, wear=0.4, dirt=0.5)
    silk = mat('#E01E62', rough=0.32, coat=0.4, emit='#C01050', strength=0.1)
    silk_d = mat('#A80E48', rough=0.4, coat=0.3)
    joints = [-86, -41, -23, 1, 17]
    for a, b in zip(joints, joints[1:]):
        lathe([(7.2 + 1.5 * abs(2 * i / 12 - 1) ** 5, z(b) + 0.7 + (z(a) - z(b) - 1.4) * i / 12) for i in range(13)], cane, sides=56)
    for y in joints[1:-1]:
        lathe([(7, z(y + 3)), (9.0, z(y + 2.6)), (8.4, z(y + 1.2)), (9.8, z(y)), (8.4, z(y - 1.2)), (9.0, z(y - 2.6)), (7, z(y - 3))], goldm, sides=56)
    # silk cord wound between two joints, a gold thread crossing it
    for i in range(9):
        torus(7.8, 1.3, silk if i % 4 else silk_d, at=(0, 0, z(-19.2 + i * 2.1)))
    for sign in (1, -1):
        pts = []
        for i in range(34):
            a = sign * i * 0.42 + (0 if sign > 0 else PI)
            pts.append((9.2 * math.cos(a), 9.2 * math.sin(a), z(-19.6 + i * 17.6 / 33)))
        tube(pts, 0.6, goldm)
    lathe([(7.4, z(14.6)), (9.8, z(15.4)), (10.2, z(17.4)), (8.6, z(19.0)), (4.4, z(20.6)), (0.8, z(21))], goldm, sides=56)
    # a tassel on the right
    tube([(6, -8, z(-3)), (13, -9, z(-4)), (15.6, -9, z(1))], 1.0, silk)
    ball(2.7, goldm, at=(15.8, -9, z(2.4)), detail=4)
    for i in range(5):
        t = i - 2
        tube([(15.8 + t * 0.6, -9 - (i % 2), z(4)), (16 + t * 1.2, -9 - (i % 2), z(9)), (16.4 + t * 1.5, -9, z(15 - abs(t)))], 1.05, silk if i % 2 == 0 else silk_d)


def dragonfly_leaf():
    enamel, goldm, rose = _jade()
    _sprig([(0, 0, -17), (1.5, 0, -6), (0.8, 0, 6), (-2, 0, 18)], [0.7, 5.0, 4.2, 0.2], vcol(rough=0.12, coat=1.0, emit=0.18), goldm)


# ====================================================================== RARE: boombox
TILT_B = (6, 0, 25)
CONES = [(-23, -15.4, -5), (25, -15.4, -5)]


def _hifi():
    walnut = L.worked('#642E10', '#B06226', '#E09A48', edge='#F4C47C', rough=0.34, coat=0.45, grain='x', rings=True, strength=0.12)
    teal = L.worked('#0A5C58', '#17A195', '#34C6B4', edge='#E8C070', metal=0.2, rough=0.16, coat=1.0, wear=0.5, strength=0.03)
    brass = L.worked('#8A4E0C', '#E8A934', '#FFD774', edge='#FFF0BC', metal=1.0, rough=0.2, coat=0.35, soot='#3A1A08', strength=0.05)
    dark = mat('#1E0F0A', rough=0.4, coat=0.2)
    cloth = L.worked('#3C100E', '#8E2A20', '#B4452F', edge='#D4714A', rough=0.7, coat=0.0, relief='pebble', strength=0.5, scale=1.6)
    paper = mat('#F2DFB4', rough=0.4, coat=0.4)
    weave = L.worked('#A87A3C', '#E2C080', '#F4DDA8', edge='#FFF0CC', rough=0.75, coat=0.0, relief='pebble', strength=0.5, scale=1.6)
    sapphire = fresnel('#0F4FC0', '#7CC0FF', emit=0.25, mid='#2478EA')
    return walnut, teal, brass, dark, cloth, paper, weave, sapphire


def boombox_head():
    """A walnut case with an enamelled front, brass all round and a sapphire on the aerial."""
    walnut, teal, brass, dark, cloth, paper, weave, sapphire = _hifi()
    with head(rot=TILT_B):
        box(90, 27, 52, walnut, bevel=6)
        box(80, 4, 42.5, teal, at=(0, -12.4, 0), bevel=5)
        # a brass wire lets the enamel into the wood
        edge = []
        for cx, cz, a0 in ((35.5, 16.8, 0), (-35.5, 16.8, 90), (-35.5, -16.8, 180), (35.5, -16.8, 270)):
            edge += [(cx + 5 * math.cos(math.radians(a0 + k)), -14.0, cz + 5 * math.sin(math.radians(a0 + k))) for k in (0, 45, 90)]
        tube(edge, 0.95, brass, closed=True)
        for x in (-42.6, 42.6):
            for h in (-22.8, 22.8):
                ball(1.7, brass, at=(x, -12.9, h), detail=3)
        for x, y, h in CONES:
            cyl(17.6, 3.4, dark, at=(x, y + 1.2, h), rot=(90, 0, 0), bevel=1.2)
            torus(16.8, 1.9, brass, at=(x, y - 0.6, h), rot=(90, 0, 0))
            for i in range(6):
                a = TAU * (i + 0.5) / 6
                ball(1.05, dark, at=(x + 16.8 * math.cos(a), y - 2.4, h + 16.8 * math.sin(a)), detail=2)
        # the deck: window, two reels, a cassette with a label
        box(15.5, 4, 20, brass, at=(1, -14.4, -5.6), bevel=2.2)
        box(12.5, 3, 16.4, dark, at=(1, -15.9, -5.6), bevel=1.6)
        box(10.6, 1.6, 9.8, paper, at=(1, -17.3, -3.4), bevel=1.0)
        for x in (-1.4, 3.4):
            torus(1.7, 0.6, brass, at=(x, -18.5, -3.2), rot=(90, 0, 0))
        for i, c in enumerate((cloth, brass, brass)):
            box(3.0, 2.2, 2.4, c, at=(-3 + i * 4, -17.4, -11.2), bevel=0.6)
        # the dark display the game lights up, dials either side
        box(43, 3.4, 11, brass, at=(1, -14.2, 16), bevel=2.4)
        box(40, 2.8, 8.4, dark, at=(1, -15.6, 16), bevel=1.6)
        for x in (-32, 34):
            L.gear(5.6, 18, 5, brass, at=(x, -15.6, 16), rot=(0, 0, 0))
            cyl(4.0, 5.4, walnut, at=(x, -16.4, 16), rot=(90, 0, 0), bevel=1.0)
            box(1.1, 1, 4, brass, at=(x, -19.2, 17.4), bevel=0.4)
        # the end that strikes: one big bass speaker, cloth in a brass hoop
        cyl(22.4, 5, brass, at=(-45.5, 0, 0), rot=(0, 90, 0), bevel=1.6)
        lathe([(20.4, 0), (20.0, 2.6), (17.4, 3.6), (15, 2.0), (6.6, -2.0), (6.2, -1.6)], cloth, at=(-47.6, 0, 0), rot=(0, -90, 0))
        lathe([(6.8, -2.0), (6.2, -0.6), (4.6, 1.4), (0.4, 2.6)], brass, at=(-47.6, 0, 0), rot=(0, -90, 0))
        torus(17.8, 1.7, brass, at=(-50.4, 0, 0), rot=(0, 90, 0))
        # handle, keys along the top, aerial
        tube([(-33, 0, 24), (-33, 0, 37), (-26, 0, 43), (0, 0, 44), (26, 0, 43), (33, 0, 37), (33, 0, 24)], 3.3, brass)
        for x in (-33, 33):
            lathe([(6.6, 24), (6.4, 27.4), (4.4, 29.2), (3.4, 31)], brass, at=(x, 0, 0), sides=32)
        lathe([(4.2, -17.5), (5.3, -15), (5.7, 0), (5.3, 15), (4.2, 17.5)], walnut, at=(0, 0, 43.8), rot=(0, 90, 0))
        for x in (-17.2, 17.2):
            torus(4.9, 1.2, brass, at=(x, 0, 43.8), rot=(0, 90, 0))
        for i, c in enumerate((brass, paper, paper, paper)):
            box(7, 7, 4.5, c, at=(-13.5 + i * 9, -4, 27.4), bevel=1.4)
        base_, tip = Vector((40, 6, 25)), Vector((57, 6, 73))
        ball(4.2, brass, at=tuple(base_), detail=4)
        for a, b, r in ((0, 0.45, 1.7), (0.4, 0.75, 1.25), (0.7, 1.0, 0.85)):
            tube([tuple(base_.lerp(tip, a)), tuple(base_.lerp(tip, b))], r, brass)
        ball(3.4, sapphire, at=tuple(tip), detail=4)
        # the collar the haft goes into
        lathe([(10.4, -25), (11.4, -28), (9.8, -33), (7.4, -35)], brass, sides=48)


def boombox_cone():
    """One speaker cone, cloth round a sapphire: the game swells it to the beat."""
    walnut, teal, brass, dark, cloth, paper, weave, sapphire = _hifi()
    with head(rot=TILT_B, at=(0, 0, -HZ)):
        lathe([(15.6, 0), (15.3, 1.6), (13.6, 2.6), (12.0, 1.4), (5.4, -2.6)], weave, rot=(90, 0, 0))
        torus(14.6, 1.0, brass, at=(0, -1.9, 0), rot=(90, 0, 0))
        torus(9.6, 0.5, brass, at=(0, 0.3, 0), rot=(90, 0, 0))
        torus(5.7, 1.2, brass, at=(0, 0.4, 0), rot=(90, 0, 0))
        ball(5.3, sapphire, at=(0, 0.4, 0), scale=(1, 0.7, 1), detail=5)


def boombox_note():
    brass = _hifi()[2]
    for x, h in ((-7, -8), (8, -5)):
        ball(5.4, brass, at=(x, 0, h), scale=(1.15, 0.7, 0.86), rot=(0, 20, 0), detail=4)
        tube([(x + 4.8, 0, h + 1), (x + 4.8, 0, h + 20)], 1.3, brass)
    loft([(-2.8, 0, 12), (12.8, 0, 15)], [2.6, 2.6], [1.6, 1.6], brass, n=8, sides=14)


def boombox_haft():
    """Walnut bound in oxblood leather, down to the brass plug it all runs from."""
    walnut, teal, brass, dark, cloth, paper, weave, sapphire = _hifi()
    hide = L.worked('#46190A', '#984018', '#C4662C', edge='#E49C58', rough=0.55, coat=0.12, relief='pebble', strength=0.3, soot='#1C0905', reach=3.0)
    cyl(5.6, 58, walnut, at=(0, 0, z(-26)), bevel=0.8)
    L.binding(z(-1), z(-44), 6.7, 6.3, 6.4, hide, lap=1.3)
    for y in (-45.6, -0.4):
        torus(6.7, 1.7, brass, at=(0, 0, z(y)))
    lathe([(5.6, z(0.4)), (8.2, z(1.8)), (8.8, z(5)), (7.9, z(13.4)), (6.6, z(15.8))], teal, sides=48)
    for y in (2.6, 13.6):
        torus(8.3 - (y - 2) * 0.05, 0.9, brass, at=(0, 0, z(y)))
    lathe([(5.6, z(15.6)), (5.8, z(18)), (4.0, z(18.6)), (4.0, z(27.4)), (4.6, z(28)), (4.6, z(29.4)), (3.0, z(31)), (4.0, z(33)), (0.6, z(37))], brass, sides=40)
    torus(4.1, 0.8, dark, at=(0, 0, z(22)))


# ====================================================================== COMMON: rubberduck
def fuse(objs, material, voxel=1.1, rounds=14):
    """Melt several solids into one skin, the way moulded rubber has no seams."""
    bpy.context.view_layer.update()
    bm = bmesh.new()
    for o in objs:
        me = o.data.copy()
        me.transform(o.matrix_world)
        bm.from_mesh(me)
        bpy.data.objects.remove(o)
    out = L.mesh_obj('fused', bm, material, True)
    m = out.modifiers.new('re', 'REMESH')
    m.mode, m.voxel_size, m.use_smooth_shade = 'VOXEL', voxel * U, True
    s = out.modifiers.new('sm', 'SMOOTH')
    s.factor, s.iterations = 0.5, rounds
    return out


def cut_in(m):
    """Darken a worked material by its 'col' attribute: paint left behind in carved lines."""
    nodes, links = m.node_tree.nodes, m.node_tree.links
    p = nodes['Principled BSDF']
    at = nodes.new('ShaderNodeAttribute')
    at.attribute_name = 'col'
    was = p.inputs['Base Color'].links[0].from_socket
    links.new(L._mix(nodes, links, was, at.outputs['Color'], 1.0, 'MULTIPLY'), p.inputs['Base Color'])
    return m


def scales(x, y, w, h):
    """Overlapping feathers, tips to the right: 0 on a feather, 1 in the line round it."""
    best = 0.0
    r = h * 1.25
    for row in range(int(x // h) - 2, int(x // h) + 2):  # the row nearer the head lies on top
        off = w / 2 if row % 2 else 0.0
        k = round((y - off) / w)
        d = r - math.hypot(x - row * h, (y - off - k * w) * h * 2.2 / w)
        if d > 0:
            best = 1 - smooth(0.25, 1.35, d)
            break
    return best


def rubberduck_body():
    """A decoy carved from one block and lacquered: the feathers are cut, not moulded."""
    def lacquer(dark, main, light, axis='x', **kw):
        return L.worked(dark, main, light, edge='#F6D79A', rough=0.24, coat=0.85, grain=axis, strength=0.08, soot='#5A2A0A',
                        **{'wear': 0.5, 'dirt': 0.6, 'reach': 4.0, 'rings': True, **kw})

    honey = cut_in(lacquer('#F2C25A', '#FBBC26', '#FFDA5C', scale=0.9))
    bill = lacquer('#B24406', '#E4660A', '#F28C24', rings=False)
    walnut = L.worked('#50240C', '#9A541E', '#CC8436', edge='#E6AE62', rough=0.36, coat=0.3, grain='z', strength=0.12)
    brass = L.worked('#7E4A10', '#D29A38', '#EFC66C', edge='#FBE6B0', metal=1.0, rough=0.26, coat=0.3, soot='#3A1A08', strength=0.06)
    bead = mat('#160C08', rough=0.05, coat=1.0)
    line = Vector((0.40, 0.20, 0.06))  # what is left of the colour in a cut

    with head(rot=(7, 0, 16)):
        body = loft([(-31, 0, -13), (-24, 0, -15), (-8, 0, -20), (12, 0, -20), (29, 0, -13), (41, 0, 0), (49, 0, 13)],
                    [6, 17, 26, 27, 21, 10.5, 1.6], [6, 17, 25, 26, 20, 10, 1.6], honey, n=60, sides=40)
        neck = ball(17.5, honey, at=(-16, 0, 1), scale=(1, 1, 1.1))
        skull = ball(23.5, honey, at=(-20, 0, 21), scale=(1.03, 0.98, 1))
        block = fuse([body, neck, skull], honey, voxel=0.62, rounds=26)
        me = bpy.data.meshes.new_from_object(block.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        block.modifiers.clear()
        block.data = me
        cols = []
        normals = [v.normal.copy() for v in me.vertices]  # read first: moving a point makes Blender count them all again
        for v, out in zip(me.vertices, normals):
            q = v.co / U
            # breast feathers fade out towards the back, the tail has three long cuts
            on = smooth(-37, -30, q.x) * (1 - smooth(-15, -5, q.x)) * smooth(-37, -30, q.z) * (1 - smooth(-9, -3, q.z))
            g = on * scales(q.x + 40, q.z, 8.6, 6.4)
            along = smooth(30, 35, q.x) * (1 - smooth(46, 48, q.x))
            mid = (q.x - 29) * 1.13 - 15
            for d in (-5.0, 0.6, 6.0):
                g = max(g, along * (1 - smooth(0.3, 1.0, abs(q.z - mid - d * (49 - q.x) / 16))))
            v.co -= out * (0.9 * g * U)
            cols.append((*(Vector((1, 1, 1)).lerp(line, g * 0.85)), 1))
        paint(me, cols)
        # a curl of feathers on the crown
        for d, ln in ((-7, 9), (0, 13), (7, 9)):
            o = loft([(-19, 0, 41), (-17 + d * 0.5, 0, 46), (-12 + d, 0, 44 + ln * 0.7)], [3.4, 3.0, 0.7], [3.2, 2.8, 0.7], honey, n=18, sides=16,
                     colors=['#FFFFFF', '#FFFFFF'])
        # wings in relief: small feathers at the shoulder, four long ones behind
        for s in (-1, 1):
            path = spline([(-10, s * 23.4, -13), (4, s * 28, -15), (19, s * 24.6, -9), (31, s * 18.6, 2)], 101)
            wide, thick = interp([6, 13, 10.5, 1.4], 101), interp([3, 5, 4.4, 1.2], 101)

            def wing(u, v):
                a = v * TAU
                i = min(100, int(u * 100 + 0.5))
                p, w = path[i], wide[i]
                t = path[min(100, i + 1)] - path[max(0, i - 1)]
                up = Vector((-t.z, 0, t.x)).normalized()
                k = math.cos(a)
                g = (1 - smooth(0.40, 0.47, u)) * scales(u * 46 + 3, k * w, 7.6, 6.2)
                for e in (-0.52, 0.0, 0.52):
                    g = max(g, smooth(0.44, 0.5, u) * (1 - smooth(0.4, 1.15, abs(k - e) * w)))
                g = max(g, 1 - smooth(0.5, 1.4, abs(u - 0.45 + 0.05 * k * k) * 46)) * smooth(0.05, 0.14, 1 - abs(k))
                g *= smooth(0.0, 0.08, u) * (1 - smooth(0.93, 1.0, u))
                q = p + up * (w * k) + Vector((0, 1, 0)) * (thick[i] * math.sin(a) - (s * 1.0 * g if s * math.sin(a) > 0 else 0))
                return tuple(q), (*(Vector((1, 1, 1)).lerp(line, g * 0.85)), 1)

            surface(220, 200, wing, honey)
        # the bill, in orange lacquer
        loft([(-38, 0, 15.6), (-45, 0, 15.6), (-52, 0, 15.2), (-57, 0, 16.6)], [11.5, 11.5, 9.0, 3.0], [4.2, 3.7, 2.8, 1.4], bill, n=36, sides=30, normal=(0, 0, 1))
        loft([(-38, 0, 10), (-45, 0, 9.4), (-51, 0, 10.4)], [9.4, 8.6, 3.0], [3.6, 3.0, 1.2], bill, n=26, sides=28, normal=(0, 0, 1))
        ball(0.9, bead, at=(-46.5, -6.4, 18.4), detail=3)
        # a glass eye set in brass; the far one would only show as a bump on the brow
        torus(5.2, 1.0, brass, at=(-32.0, -17.4, 27), rot=(90, 0, -34), scale=(0.86, 1.05, 1))
        ball(4.9, bead, at=(-32.0, -17.2, 27), scale=(0.86, 0.6, 1.05), rot=(0, 0, -34), detail=5)
        ball(1.4, glow('#FFF6E4', 1.4), at=(-34.0, -20.2, 29.4), detail=3)
        # a brass ring for a collar
        torus(19.2, 2.4, brass, at=(-16.8, 0, 2.0), rot=(0, 8, 0))
        # the turned cup it stands on
        lathe([(9, -34), (13.6, -37), (16.6, -40.4), (17.2, -43), (15.2, -46.4), (11.4, -49.6), (8.4, -54)], walnut, at=(2, 0, 0), sides=64)
        torus(16.6, 1.6, brass, at=(2, 0, -42.4))
    # the haft: turned walnut, brass at both ends and a ring to hang it by
    lathe([(6.6, z(-34)), (6.4, z(-30)), (7.6, z(-27)), (7.6, z(-25.6)), (6.0, z(-22)), (6.2, z(-14)), (7.4, z(-5)), (7.7, z(0)), (7.0, z(5)), (6.4, z(8))],
          walnut, sides=56)
    torus(6.9, 1.1, brass, at=(0, 0, z(-29.4)))
    lathe([(7.4, z(6.4)), (9.2, z(8)), (9.4, z(9.6)), (9.2, z(11.6)), (7.2, z(13.6)), (4, z(15))], brass, sides=48)
    torus(8.2, 3.2, brass, at=(0, 0, z(22.5)), rot=(90, 0, 0))


# ====================================================================== the catalogue
SKINS = {
    'worldtree': dict(parts=['haft', 'head', 'summer', 'autumn', 'winter', 'leaf0', 'leaf1', 'leaf2', 'leaf3'], bloom=0.26, quality=72,
                      still=[P('haft'), P('head')]),
    'sunscarab': dict(parts=['haft', 'head', 'case', 'wing', 'disc'], bloom=0.26, quality=78,
                      still=[P('wing', mirror=True), P('wing'), P('haft'), P('disc', at=(0, -132)), P('head'), P('case', mirror=True), P('case')]),
    'dragonfly': dict(parts=['haft', 'head', 'fore', 'hind', 'leaf'], bloom=0.24,
                      still=[P('haft'), P('hind'), P('fore'), P('head')]),
    'boombox': dict(parts=['haft', 'head', 'cone', 'note'], bloom=0.18, still=[P('haft'), P('head')]),
    'rubberduck': dict(parts=['body']),
}

# parts the game places itself: modelled about the middle of the frame
SPRITES = {'leaf', 'leaf0', 'leaf1', 'leaf2', 'leaf3', 'disc', 'cone', 'note', 'bubble'}
# glass laid over other parts: a dark keyline round every vein would smother it
BARE = {('dragonfly', 'fore'), ('dragonfly', 'hind')}

# the exporter of art/skins.py looks its tables up by name: give it these
base.SKINS, base.SPRITES, base.IN_PLACE = SKINS, SPRITES, set()
_finished = base.finished


def finished(skin, part):
    if (skin, part) in BARE:
        return Image.open(os.path.join(RAW, f'{skin}_{part}.png')).convert('RGBA')
    return _finished(skin, part)


_stamp = base.stamp


def stamp(canvas, img, flip=None, **kw):
    """Also `flip`: a part mirrored top to bottom about a design height (the lower wings)."""
    if flip is None:
        return _stamp(canvas, img, **kw)
    turned_ = img.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    axis = int(round(2 * base.to_px(0, flip)[1] - SIZE))
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    layer.paste(turned_, (0, axis))
    canvas.alpha_composite(layer)


base.finished, base.stamp = finished, stamp


def on_face(p, rot):
    """Where a point of a turned head lands on the design."""
    q = Euler(tuple(math.radians(a) for a in rot)).to_matrix() @ Vector(p)
    return round(q.x, 2), round(-80 - q.z, 2)


SKINS['boombox']['still'] += [P('cone', at=on_face(c, TILT_B)) for c in CONES]
SKINS['dragonfly']['still'][1:1] = [P('hind', flip=-80), P('fore', flip=-80)]


def render_part(skin, part, samples):
    sc = scene(samples)
    globals()[f'{skin}_{part}']()
    sc.render.resolution_x = sc.render.resolution_y = SIZE
    os.makedirs(RAW, exist_ok=True)
    sc.render.filepath = os.path.join(RAW, f'{skin}_{part}.png')
    bpy.ops.render.render(write_still=True)


def write_meta(meta):
    lines = ['// Written by art/skins3.py: the same facts as skinMeta.ts, for the third batch of skins.',
             "import type { SkinMeta } from './skinMeta';", '',
             'export const SKIN_META_3: Record<string, SkinMeta> = {']
    for skin, m in meta.items():
        parts = ', '.join(f'{p}: {json.dumps(b)}' for p, b in m['parts'].items())
        lines.append(f'  {skin}: {{ face: {m["face"]}, view: {json.dumps(m["view"])}, parts: {{ {parts} }} }},')
    lines.append('};')
    with open(META_TS, 'w') as f:
        f.write('\n'.join(lines) + '\n')


def main():
    args = sys.argv[1:]
    samples, export_only, sheet_path, names = 56, False, os.path.join(SCRATCH, 'sheet.png'), []
    i = 0
    while i < len(args):
        a = args[i]
        if a == '--samples':
            samples, i = int(args[i + 1]), i + 1
        elif a == '--export-only':
            export_only = True
        elif a == '--sheet':
            sheet_path, i = args[i + 1], i + 1
        else:
            names.append(a)
        i += 1
    os.makedirs(SCRATCH, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    if not export_only:
        for n in names or list(SKINS):
            skin, _, part = n.partition(':')
            for p in ([part] if part else SKINS[skin]['parts']):
                render_part(skin, p, samples)
                print('RENDERED', skin, p, flush=True)
    meta = {}
    for skin, spec in SKINS.items():
        if all(os.path.exists(os.path.join(RAW, f'{skin}_{p}.png')) for p in spec['parts']):
            meta[skin] = base.export(skin, spec.get('quality', 80))
            size = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)
                       if f == f'{skin}.webp' or f.startswith(f'{skin}_'))
            print('SIZE', skin, size, 'face', meta[skin]['face'], flush=True)
    write_meta(meta)
    base.sheet(sheet_path, list(meta), cols=3)


if __name__ == '__main__':
    main()
