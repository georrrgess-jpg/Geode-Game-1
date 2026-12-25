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
from mathutils import Euler, Vector, noise  # noqa: E402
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
    'spring': dict(leaf=['#1E6E12', '#4FB01E', '#96E03A', '#E4FF8C'], under='#1C5A14', emit=0.16),
    'summer': dict(leaf=['#024A30', '#0A8A48', '#1FC060', '#8CF28A'], under='#04402A', emit=0.14),
    'autumn': dict(leaf=['#B42A08', '#F2740C', '#FFB416', '#FFF07A'], under='#7A2408', emit=0.16),
    'winter': dict(leaf=['#5E9CE0', '#B4DCFF', '#F0FAFF', '#FFFFFF'], under='#4A78C0', emit=0.1),
}
CLUMPS = [((0, 4, 26), 38), ((-35, -2, 10), 21), ((35, 0, 9), 21), ((-29, -7, 36), 22), ((30, -5, 37), 22), ((-9, -8, 53), 21),
          ((13, -8, 54), 20), ((-13, -21, 13), 21), ((16, -21, 18), 20), ((0, -22, 36), 18)]


def leaf_field(points, material, cols):
    """Every leaf of the crown in one mesh. points: (base, direction, normal, length, width, tone)."""
    bm = bmesh.new()
    vcols = []
    US, WS = (0.0, 0.22, 0.48, 0.76, 1.0), (0.12, 0.82, 1.0, 0.62, 0.03)
    for b, d, n, ln, wd, tone in points:
        s = d.cross(n).normalized()
        rows = []
        for u, w in zip(US, WS):
            row = []
            for v in (-1, 0, 1):
                q = b + d * (ln * u) + s * (wd * w * v) + n * (1.6 * math.sin(u * PI) + (0.9 if v else 0.0) * w)
                row.append(bm.verts.new(q * U))
                vcols.append(tones(cols, tone + 0.22 * (u - 0.4) + (0.1 if v == 0 else 0)))
            rows.append(row)
        for a, c in zip(rows, rows[1:]):
            for j in range(2):
                bm.faces.new((a[j], a[j + 1], c[j + 1], c[j]))
    obj = L.mesh_obj('leaves', bm, material, True)
    paint(obj.data, vcols)
    return obj


def crown(season):
    spec = SEASONS[season]
    cols = [lin(c) for c in spec['leaf']]
    skin = vcol(rough=0.3, coat=0.6, emit=spec['emit'])
    under = mat(spec['under'], rough=0.7, emit=spec['under'], strength=0.25)
    R = seeded(12)
    light = Vector((-0.45, -0.5, 0.74)).normalized()
    pts, spots = [], []
    golden = PI * (3 - math.sqrt(5))
    with head(rot=(0, 0, 0)):
        for ci, (c, r) in enumerate(CLUMPS):
            c = Vector(c)
            ball(r * 0.93, under, at=tuple(c), detail=4)
            n_ = int(0.14 * r * r) + 26
            for i in range(n_):
                h = 1 - 2 * (i + 0.5) / n_
                a = golden * i
                rr = math.sqrt(1 - h * h)
                n = Vector((rr * math.cos(a), rr * math.sin(a), h))
                if n.y > 0.45:
                    continue
                q = c + n * r * R.uniform(0.92, 1.03)
                if any((q - Vector(c2)).length < r2 * 0.95 for cj, (c2, r2) in enumerate(CLUMPS) if cj != ci):
                    continue
                down = Vector((0, 0, -1)) - n * (-n.z)
                if down.length < 0.2:
                    down = Vector((-0.6, -0.8, 0))
                sway = n.cross(down.normalized())
                d = (down.normalized() * 0.85 + n * 0.5 + sway * R.uniform(-0.65, 0.65)).normalized()
                up = (n - d * n.dot(d)).normalized()
                lit = 0.4 + 0.3 * n.dot(light) + 0.0045 * (q.z - 18) + R.uniform(-0.13, 0.13)
                pts.append((q - d * 3.4, d, up, R.uniform(11.2, 14.4), R.uniform(4.0, 5.1), lit))
                if n.y < -0.45 and i % 7 == 4:
                    spots.append((q + n * 1.6, n))
        leaf_field(pts, skin, cols)
        # what hangs in the branches tells the season as clearly as the colour does
        kept = []
        for q, n in spots:
            if all((q - k[0]).length > 15 for k in kept):
                kept.append((q, n))
        if season == 'spring':
            petal = mat('#FF9ACC', rough=0.3, coat=0.7, emit='#FF6CB8', strength=0.35)
            petal2 = mat('#FFE4F2', rough=0.3, coat=0.7, emit='#FFC0E0', strength=0.35)
            heart = mat('#FFD83A', rough=0.4, emit='#FFC000', strength=0.6)
            for i, (q, n) in enumerate(kept):
                e1 = n.orthogonal().normalized()
                e2 = n.cross(e1)
                k = 1.0 if i % 3 else 1.3
                for j in range(5):
                    a = TAU * j / 5 + i
                    ball(2.5 * k, petal2 if i % 2 else petal, at=tuple(q + n * 1.2 + (e1 * math.cos(a) + e2 * math.sin(a)) * 2.7 * k),
                         scale=(1, 1, 1), detail=3)
                ball(1.7 * k, heart, at=tuple(q + n * 3.2), detail=3)
        elif season == 'summer':
            fruit = mat('#FFC21E', rough=0.1, coat=1.0, emit='#FFA800', strength=0.9)
            for i, (q, n) in enumerate(kept):
                ball(3.7 if i % 3 else 4.7, fruit, at=tuple(q + n * 1.4), detail=4)
        elif season == 'autumn':
            berry = mat('#E0102E', rough=0.1, coat=1.0, emit='#D00020', strength=0.35)
            for q, n in kept:
                for j in range(3):
                    a = TAU * j / 3 + q.x
                    ball(2.4, berry, at=tuple(q + n * 1.4 + Vector((math.cos(a) * 2.5, -0.5, math.sin(a) * 2.5))), detail=3)
        else:
            ice = fresnel('#2E9CFF', '#E8FAFF', emit=0.6)
            for i, (q, n) in enumerate(kept):
                L.crystal(11 if i % 2 else 8, 2.3, ice, at=(q.x, q.y - 1, q.z - 2), rot=(180, 0, 0))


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
    bark = noisy(mat('#9A8C7C', rough=0.6, coat=0.25), [(0.34, '#5E5248'), (0.5, '#A08E7A'), (0.66, '#E4D6BC')], scale=1.5,
                 stretch=(4.2, 4.2, 0.5), detail=5, distort=0.8, bump=0.7)
    sap = glow('#4CFFB4', 2.4)
    moss = noisy(mat('#4E9A2C', rough=0.9), [(0.4, '#2E7A1C'), (0.6, '#94D848')], scale=12, bump=0.8)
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
        # sap glows in the furrow between two roots
        b0 = a0 + PI / n
        tube([((d + 2.9) * math.cos(b0 + t * 2.0), (d + 2.9) * math.sin(b0 + t * 2.0) * 0.86, z(y)) for y, d, t in rows[2:8]], 1.15, sap,
             radii=[0.3, 0.8, 1, 1, 0.9, 0.4])
    # the seed
    ball(9.4, fresnel('#0FB878', '#E8FFF0', emit=1.2, mid='#4CF0A8'), at=(0, 0, z(11)), scale=(1, 1, 1.22), detail=5)
    # a root that strays, and moss in the crooks
    loft([(-9, -4, z(-52)), (-17, -5, z(-50)), (-21, -5, z(-43)), (-18, -5, z(-38))], [4.0, 3.2, 2.3, 0.9], [4.0, 3.2, 2.3, 0.9], bark, n=26, sides=16)
    loft([(9, -4, z(-46)), (16, -5, z(-46)), (20, -5, z(-40)), (18, -5, z(-35))], [3.6, 2.8, 2.0, 0.8], [3.6, 2.8, 2.0, 0.8], bark, n=26, sides=16)
    for x, y, h, r in ((-9, -9, -55, 3.6), (-5, -11, -57, 3.0), (10, -8, -49, 3.2), (3, -8.5, -2, 2.6), (6.5, -7.5, -4, 2.2)):
        ball(r, moss, at=(x, y, z(h)), scale=(1.1, 0.7, 0.8), detail=3)


def _leaf(season):
    skin = vcol(rough=0.25, coat=0.8, emit=0.25)
    c = SEASONS[season]['leaf']
    if season == 'winter':
        c = ['#2E78D8', '#5CA8F4', '#A4D6FF', '#E4F6FF']  # a single white leaf would be lost on a pale bench
    loft([(0, 0, -13), (1.2, 0, -5), (0.8, 0, 5), (-1.5, 0, 14)], [1.0, 7.0, 6.2, 0.3], [0.8, 1.3, 1.1, 0.3], skin, n=30, sides=20,
         colors=[c[1], c[2], c[2], c[3]])
    tube([(0, -1.5, -17), (1.0, -1.8, -4), (-0.6, -1.4, 10)], 0.7, mat(c[3], rough=0.4, emit=c[3], strength=0.3), radii=[1.2, 1, 0.4])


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
    jade = vcol(rough=0.1, coat=1.0, emit=0.16)
    goldm = gold(0.16, '#FFD04A')
    eye = fresnel('#02503C', '#A8FFE0', emit=0.5, mid='#0CC48C')
    rose = gem('#FF4A8C', 0.45)
    return jade, goldm, eye, rose


JADE = [lin(c) for c in ('#02583E', '#06945E', '#1CCB84', '#A4FFD0')]


def dragonfly_head():
    """Seen from above: great eyes to the strike, a jewelled back, a long ringed tail."""
    jade, goldm, eye, rose = _jade()

    def blob(at, sc, tone=0.0, stripe=0.0):
        def fn(u, v):
            t, a = max(0.01, min(0.99, u)) * PI, v * TAU
            d = Vector((-math.cos(t), math.sin(t) * math.cos(a), math.sin(t) * math.sin(a)))
            k = 0.42 + 0.3 * d.z - 0.22 * d.y + tone + 0.1 * noise.noise(d * 2.2) + stripe * (0.5 + 0.5 * math.cos(d.x * 16))
            return (at[0] + d.x * sc[0], at[1] + d.y * sc[1], at[2] + d.z * sc[2]), tones(JADE, k)
        return surface(50, 60, fn, jade)

    with head(rot=(6, 0, 0)):
        # tail: seven beads, each with a collar of gold
        x, r = 5.0, 8.6
        for i in range(7):
            ln = 6.6 - i * 0.12
            blob((x + ln, -4 - 0.25 * i, 0.012 * (x + 5) ** 1.35 * 0.6), (ln * 1.12, r, r), 0.06 * (i % 2))
            torus(r * 0.9, 1.6, goldm, at=(x + 0.2, -4 - 0.25 * i, 0.012 * (x + 0) ** 1.35 * 0.6), rot=(0, 90, 0))
            x += ln * 1.12
            r *= 0.94 if i < 5 else 1.02
        for s in (-1, 1):
            loft([(x + 3, -6, 2.6), (x + 9, -6, 2.6 + s * 4), (x + 15, -6, 2.6 + s * 4.4)], [2.4, 1.9, 0.3], [2.4, 1.9, 0.3], goldm, n=14, sides=12)
        # chest
        blob((-14, -4, 0), (21, 15, 16.5), 0.04)
        blob((-27, -5, 0), (9.5, 11, 11.5), 0.0)
        torus(11.0, 1.4, goldm, at=(-30.5, -5, 0), rot=(0, 90, 0))
        torus(9.4, 1.5, goldm, at=(4.6, -4, 0), rot=(0, 90, 0))
        set_stone(8.4, 6.2, rose, goldm, at=(-14, -19.5, 0), rot=(0, 0, 0), sides=12, claws=4)
        for s in (-1, 1):
            tube([(-27, -14.4, s * 5), (-17, -16.6, s * 9.4), (-5, -15.6, s * 8.6), (2, -12.6, s * 4)], 0.95, goldm, radii=[0.6, 1, 1, 0.5])
            for px in (-22, -5):
                ball(1.7, rose, at=(px, -16.6, s * 9.2), detail=3)
        # face and eyes
        blob((-40, -5, 0), (9.5, 9, 10), 0.18)
        for s in (-1, 1):
            ball(9.6, eye, at=(-41.5, -7.5, s * 8.4), scale=(1.04, 1, 1), detail=5)
            ball(2.2, glow('#FFFFFF', 1.8), at=(-44.8, -15.6, s * 8.4 + 3.4), detail=3)
            tube([(-48, -6, s * 2.6), (-53, -6, s * 6), (-57, -6, s * 6.6)], 0.9, goldm, radii=[1.2, 0.8, 0.4])
        ball(4.2, goldm, at=(-49.2, -6, 0), scale=(0.8, 1, 1), detail=4)
        # six fine legs folded round the cane
        for lx in (-23, -13, -3):
            for s in (-1, 1):
                k = 1 if lx < -8 else 0.9
                tube([(lx, -4, s * 10), (lx + 3, -8, s * 19 * k), (lx * 0.55 + 2, -10, s * 25 * k)], 1.15, goldm, radii=[1.2, 1, 0.5])


WINGS = {
    # leading edge out, trailing edge back: x, z from the head centre
    'fore': [(-23, 9), (-31, 27), (-41, 49), (-47.5, 66), (-47, 75), (-41, 78), (-33, 72), (-25, 57), (-18, 38), (-15.5, 20), (-17, 9)],
    'hind': [(-9, 9), (-4, 25), (5, 43), (15, 58), (24, 65), (32, 64.5), (34.5, 56), (30, 42), (20, 27), (9, 15), (1, 8)],
}


def _wing(name):
    jade, goldm, eye, rose = _jade()
    ctrl = [Vector((x, 0, h)) for x, h in WINGS[name]]
    loop = spline([tuple(p) for p in ctrl] + [tuple(ctrl[0])], 120)
    root = (loop[0] + ctrl[-1]) * 0.5
    c = sum(ctrl, Vector((0, 0, 0))) / len(ctrl)
    tip = max(ctrl, key=lambda p: (p - root).length)
    axis = (tip - root).normalized()
    side = Vector((axis.z, 0, -axis.x))
    ln = (tip - root).length
    pane = sheen()
    A, B, C_, W = (lin(q) for q in ('#1CFFA0', '#12B4FF', '#B84CFF', '#E8FFF8'))

    def shade(q, edge):
        """Clear glass with a milky rim and soft bands of colour, brightest near the tip."""
        u = (q - root).dot(axis) / ln
        s = (q - root).dot(side)
        col = mix(mix(A, B, smooth(0.15, 0.7, u)), C_, 0.7 * smooth(0.62, 1.0, u))
        band = smooth(0.8, 1.0, math.sin(u * 7.4 + s * 0.13 + 0.8))
        col = mix(col, W, 0.65 * band + 0.55 * edge ** 3)
        return (col[0], col[1], col[2], min(0.92, 0.46 + 0.26 * band + 0.36 * edge ** 2.4 + 0.06 * u))

    with head(rot=(6, 0, 0)):
        bm = bmesh.new()
        rings, vcols = [], []
        rows = 14
        for i in range(rows + 1):
            k = i / rows
            ring_ = []
            for p in loop[:-1]:
                q = c + (p - c) * max(0.002, k)
                ring_.append(bm.verts.new((q + Vector((0, -7 + 0.5 * math.sin(k * 9), 0))) * U))
                vcols.append(shade(q, k))
            rings.append(ring_)
        for a, b in zip(rings, rings[1:]):
            for j in range(len(a)):
                j2 = (j + 1) % len(a)
                bm.faces.new((a[j], a[j2], b[j2], b[j]))
        paint(L.mesh_obj('pane', bm, pane, True).data, vcols)
        vein = mat('#0FA070', metal=0.4, rough=0.15, coat=1.0, emit='#0C9060', strength=0.35)
        tube([(p.x, -7.4, p.z) for p in loop[:-1:4]], 1.15, vein, closed=True)

        def inside(u, s):
            """A point u along the wing, s = -1..1 from its leading to its trailing edge."""
            base_ = root + axis * (ln * u)
            hits = sorted((p - base_).dot(side) for p in loop if abs((p - base_).dot(axis)) < ln * 0.03)
            if not hits:
                return base_
            return base_ + side * (hits[0] + (hits[-1] - hits[0]) * (s + 1) / 2)

        for s in (-0.45, 0.12, 0.6):
            pts = [inside(0.05 + 0.88 * i / 12, s) for i in range(13)]
            tube([(p.x, -7.6, p.z) for p in pts], 0.55, vein, radii=[1.5 - i * 0.09 for i in range(13)])
        for i in range(8):
            u = 0.2 + i * 0.095
            a, b = inside(u, -1), inside(u + 0.05 * (1 if i % 2 else -1), 1)
            tube([(a.x, -7.6, a.z), ((a.x + b.x) / 2, -7.6, (a.z + b.z) / 2 + 1), (b.x, -7.6, b.z)], 0.34, vein)
        # the coloured cell by the tip that every dragonfly wears
        p, q = inside(0.8, -0.9), inside(0.91, -0.78)
        tube([(p.x, -8, p.z), (q.x, -8, q.z)], 2.3, rose, radii=[0.9, 1.0])


def dragonfly_fore():
    _wing('fore')


def dragonfly_hind():
    _wing('hind')


def _bamboo():
    cane = noisy(mat('#A8D848', rough=0.2, coat=0.8, emit='#8CC030', strength=0.08), [(0.32, '#7CB82A'), (0.55, '#B0DE50'), (0.75, '#E4F48C')], scale=1.0,
                 stretch=(3.5, 3.5, 0.35), detail=3)
    node = mat('#5C9422', rough=0.35, coat=0.5)
    silk = mat('#F03A7C', rough=0.35, coat=0.5, emit='#D01858', strength=0.12)
    return cane, node, silk


def dragonfly_haft():
    cane, node, silk = _bamboo()
    joints = [-86, -56, -30, -6, 17]
    for a, b in zip(joints, joints[1:]):
        n = 9
        prof = []
        for i in range(n):
            u = i / (n - 1)
            r = 6.6 + 1.5 * abs(2 * u - 1) ** 5
            prof.append((r, z(b) + 0.7 + (z(a) - z(b) - 1.4) * u))
        lathe(prof, cane, sides=48)
    for y in joints[1:-1]:
        torus(7.4, 1.35, node, at=(0, 0, z(y)))
        torus(7.7, 0.6, cane, at=(0, 0, z(y) - 1.8))
    lathe([(7.4, z(17)), (7.0, z(19.4)), (4.4, z(19.8)), (4.0, z(17))], node, sides=40)
    # silk binding with a tail of ribbon
    for i in range(6):
        torus(7.7, 1.25, silk, at=(0, 0, z(-22 + i * 2.2)))
    ball(3.6, silk, at=(4.5, -7, z(-16)), detail=4)
    for pts in ([(5, -7, z(-15)), (12, -8, z(-9)), (12, -8, z(0)), (17, -8, z(7))], [(5, -7, z(-15)), (15, -8, z(-13)), (19, -8, z(-5)), (25, -8, z(-3))]):
        loft(pts, [1.0, 2.6, 2.8, 2.2], [0.7, 0.7, 0.7, 0.5], silk, n=30, sides=14)
    # a sprig from the second joint
    skin = vcol(rough=0.22, coat=0.8, emit=0.14)
    tube([(-5, -3, z(-29)), (-11, -4, z(-36)), (-15, -5, z(-39))], 1.3, node, radii=[1.2, 1, 0.7])
    for tipx, tipy in ((-31, -51), (-37, -37), (-27, -25)):
        a, b = Vector((-14, -5, z(-38))), Vector((tipx, -7, z(tipy)))
        m = (a + b) / 2 + Vector((0, -1, 3))
        loft([tuple(a), tuple(m), tuple(b)], [0.8, 3.7, 0.2], [0.6, 0.9, 0.2], skin, n=26, sides=16, colors=['#2C8A24', '#6CCB38', '#D0F47C'])


def dragonfly_leaf():
    skin = vcol(rough=0.22, coat=0.8, emit=0.2)
    loft([(0, 0, -17), (1.5, 0, -6), (0.8, 0, 6), (-2, 0, 18)], [0.7, 4.6, 3.8, 0.2], [0.6, 1.1, 0.9, 0.2], skin, n=30, sides=16,
         colors=['#2C8A24', '#5CC434', '#A0E454', '#DCF88C'])


# ====================================================================== RARE: boombox
TILT_B = (6, 0, 25)
CONES = [(-23, -15.4, -5), (25, -15.4, -5)]


def _hifi():
    pink = vcol(rough=0.12, coat=1.0, emit=0.1)
    hot = enamel_('#FF2A92')
    teal = enamel_('#0CC4B8')
    chrome = metal('#E8F0F6', 0.1, None, 0.1, 0.6)
    dark = mat('#1C1838', rough=0.25, coat=0.8)
    cream = mat('#FFF6E2', rough=0.2, coat=0.9, emit='#FFF0D0', strength=0.08)
    lemon = mat('#FFE22E', rough=0.15, coat=1.0, emit='#FFD000', strength=0.2)
    return pink, hot, teal, chrome, dark, cream, lemon


def enamel_(color):
    return mat(color, rough=0.12, coat=1.0, emit=color, strength=0.1)


def boombox_head():
    pink, hot, teal, chrome, dark, cream, lemon = _hifi()
    with head(rot=TILT_B):
        box(90, 27, 52, hot, bevel=8)
        box(84, 4, 46, teal, at=(0, -12.4, 0), bevel=5)
        # chrome strip round the front, as on a car
        for h in (-23.6, 23.6):
            tube([(-38, -14.2, h), (0, -14.6, h), (38, -14.2, h)], 0.9, chrome)
        for x, y, h in CONES:
            cyl(17.6, 3.4, cream, at=(x, y + 1.2, h), rot=(90, 0, 0), bevel=1.2)
            torus(16.6, 1.5, chrome, at=(x, y - 0.6, h), rot=(90, 0, 0))
            for i in range(6):
                a = TAU * (i + 0.5) / 6
                ball(1.0, dark, at=(x + 16.6 * math.cos(a), y - 2.0, h + 16.6 * math.sin(a)), detail=2)
        # the deck: window, two reels, a cassette with a label
        box(15.5, 4, 20, chrome, at=(1, -14.4, -5.6), bevel=2.2)
        box(12.5, 3, 16.4, dark, at=(1, -15.9, -5.6), bevel=1.6)
        box(10.6, 1.6, 9.8, lemon, at=(1, -17.3, -3.4), bevel=1.0)
        for x in (-1.4, 3.4):
            torus(1.7, 0.6, cream, at=(x, -18.5, -3.2), rot=(90, 0, 0))
        for i, c in enumerate((hot, cream, cream)):
            box(3.0, 2.2, 2.4, c, at=(-3 + i * 4, -17.4, -11.2), bevel=0.6)
        # the dark display the game lights up, dials either side
        box(43, 3.4, 11, chrome, at=(1, -14.2, 16), bevel=2.4)
        box(40, 2.8, 8.4, dark, at=(1, -15.6, 16), bevel=1.6)
        for x in (-32, 34):
            cyl(5.4, 5, chrome, at=(x, -15.6, 16), rot=(90, 0, 0), bevel=1.2)
            cyl(4.2, 5.4, lemon if x > 0 else hot, at=(x, -16.4, 16), rot=(90, 0, 0), bevel=1.0)
            box(1.1, 1, 4, cream, at=(x, -19.2, 17.4), bevel=0.4)
        # the end that strikes: one big bass speaker
        cyl(22.4, 5, chrome, at=(-45.5, 0, 0), rot=(0, 90, 0), bevel=1.6)
        lathe([(20.4, 0), (20.0, 2.6), (17.4, 3.6), (15, 2.0), (6.6, -2.0), (6.2, -1.6), (4.6, 1.2), (0.4, 2.4)], teal, at=(-47.6, 0, 0), rot=(0, -90, 0))
        torus(17.8, 1.6, lemon, at=(-50.4, 0, 0), rot=(0, 90, 0))
        # handle, buttons along the top, aerial
        tube([(-33, 0, 24), (-33, 0, 37), (-26, 0, 43), (0, 0, 44), (26, 0, 43), (33, 0, 37), (33, 0, 24)], 3.6, teal)
        cyl(5.2, 35, cream, at=(0, 0, 43.8), rot=(0, 90, 0), bevel=2.2)
        for x in (-11, 0, 11):
            torus(5.3, 0.9, hot, at=(x, 0, 43.8), rot=(0, 90, 0))
        for i, c in enumerate((lemon, cream, teal, cream)):
            box(7, 7, 4.5, c, at=(-13.5 + i * 9, -4, 27.4), bevel=1.4)
        base_, tip = Vector((40, 6, 25)), Vector((57, 6, 73))
        ball(4.2, chrome, at=tuple(base_), detail=4)
        for a, b, r in ((0, 0.45, 1.7), (0.4, 0.75, 1.25), (0.7, 1.0, 0.85)):
            tube([tuple(base_.lerp(tip, a)), tuple(base_.lerp(tip, b))], r, chrome)
        ball(3.4, hot, at=tuple(tip), detail=4)
        # rubber feet and the cable's collar
        lathe([(10.4, -25), (11.4, -28), (9.8, -33), (7.4, -35)], chrome, sides=48)


def boombox_cone():
    """One speaker cone: the game swells it to the beat."""
    pink, hot, teal, chrome, dark, cream, lemon = _hifi()
    with head(rot=TILT_B, at=(0, 0, -HZ)):
        lathe([(15.6, 0), (15.3, 1.6), (13.6, 2.6), (12.0, 1.4), (5.4, -2.6)], hot, rot=(90, 0, 0))
        torus(14.0, 1.3, dark, at=(0, -1.8, 0), rot=(90, 0, 0))
        for r in (11.0, 8.6):
            torus(r, 0.35, lemon, at=(0, -0.2 + (11 - r) * 0.35, 0), rot=(90, 0, 0))
        ball(5.9, chrome, at=(0, 0.6, 0), scale=(1, 0.62, 1), detail=5)


def boombox_note():
    pink, hot, teal, chrome, dark, cream, lemon = _hifi()
    for x, h in ((-7, -8), (8, -5)):
        ball(5.4, lemon, at=(x, 0, h), scale=(1.15, 0.7, 0.86), rot=(0, 20, 0), detail=4)
        tube([(x + 4.8, 0, h + 1), (x + 4.8, 0, h + 20)], 1.3, lemon)
    loft([(-2.8, 0, 12), (12.8, 0, 15)], [2.6, 2.6], [1.6, 1.6], lemon, n=8, sides=14)


def boombox_haft():
    """A coiled cable, stretched over a teal rod, down to its chrome plug."""
    pink, hot, teal, chrome, dark, cream, lemon = _hifi()
    cyl(4.6, 58, teal, at=(0, 0, z(-26)), bevel=0.8)
    tube(helix(z(-47), z(1), 6.0, 10.5, n=210), 2.15, hot, res=3)
    lathe([(5.6, z(1)), (8.4, z(2.4)), (8.8, z(6)), (7.8, z(14)), (6.6, z(16))], dark, sides=48)
    for y in (6.4, 9, 11.6):
        torus(8.2 - (y - 6) * 0.1, 0.9, hot, at=(0, 0, z(y)))
    lathe([(5.6, z(15.6)), (5.8, z(18)), (4.0, z(18.6)), (4.0, z(27.4)), (4.6, z(28)), (4.6, z(29.4)), (3.0, z(31)), (4.0, z(33)), (0.6, z(37))], chrome, sides=40)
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


def rubberduck_body():
    rubber = mat('#FFE60F', rough=0.2, coat=0.9, emit='#FFD800', strength=0.12)
    beak = mat('#FF7A12', rough=0.18, coat=0.9, emit='#FF5A00', strength=0.12)
    ink = mat('#141020', rough=0.05, coat=1.0)
    white = mat('#FFFFFF', rough=0.12, coat=1.0, emit='#FFFFFF', strength=0.08)
    blue = mat('#1E7CF0', rough=0.12, coat=1.0, emit='#0A60E0', strength=0.1)
    with head(rot=(7, 0, 16)):
        body = loft([(-31, 0, -13), (-24, 0, -15), (-8, 0, -20), (12, 0, -20), (29, 0, -13), (41, 0, 0), (49, 0, 13)],
                    [6, 17, 26, 27, 21, 10.5, 1.6], [6, 17, 25, 26, 20, 10, 1.6], rubber, n=60, sides=40)
        neck = ball(17.5, rubber, at=(-16, 0, 1), scale=(1, 1, 1.1))
        skull = ball(23.5, rubber, at=(-20, 0, 21), scale=(1.03, 0.98, 1))
        fuse([body, neck, skull], rubber)
        # a curl of feathers on the crown
        for d, ln in ((-7, 9), (0, 13), (7, 9)):
            loft([(-19, 0, 41), (-17 + d * 0.5, 0, 46), (-12 + d, 0, 44 + ln * 0.7)], [3.4, 3.0, 0.7], [3.2, 2.8, 0.7], rubber, n=18, sides=16)
        # wings pressed into the sides
        for s in (-1, 1):
            loft([(-10, s * 24, -13), (4, s * 28.5, -15), (19, s * 25, -9), (31, s * 19, 2)], [6, 13, 10.5, 1.4], [3, 5, 4.4, 1.2], rubber,
                 n=40, sides=26, normal=(0, s, 0))
            tube([(6, s * 32.6, -22), (15, s * 30.4, -18), (22, s * 27, -12)], 0.9, mat('#E8B800', rough=0.3), radii=[0.4, 1, 0.4])
        # a smiling beak
        loft([(-38, 0, 15.6), (-45, 0, 15.6), (-52, 0, 15.2), (-57, 0, 16.6)], [11.5, 11.5, 9.0, 3.0], [4.2, 3.7, 2.8, 1.4], beak, n=36, sides=30, normal=(0, 0, 1))
        loft([(-38, 0, 10), (-45, 0, 9.4), (-51, 0, 10.4)], [9.4, 8.6, 3.0], [3.6, 3.0, 1.2], beak, n=26, sides=28, normal=(0, 0, 1))
        for s in (-1,):  # the far eye would only show as a bump on the brow
            ball(6.6, white, at=(-31.5, s * 16.4, 27), scale=(0.72, 0.66, 1.05), rot=(0, 0, s * -32), detail=5)
            ball(4.9, ink, at=(-33.6, s * 18.6, 26.6), scale=(0.72, 0.62, 1.05), rot=(0, 0, s * -32), detail=5)
            ball(1.6, glow('#FFFFFF', 1.6), at=(-35.6, s * 21.2, 29.6), detail=3)
            ball(4.0, mat('#FF9A3C', rough=0.3, emit='#FF7A20', strength=0.2), at=(-24.5, s * 21.8, 15.6), scale=(1, 0.35, 0.72), rot=(0, 0, s * -14), detail=4)
        # suds where the brush handle goes in
        R = seeded(6)
        for i in range(22):
            a = TAU * i / 11 + (0.3 if i > 10 else 0)
            q = 13.5 if i > 10 else 10
            ball(R.uniform(4.2, 6.6), white, at=(2 + q * math.cos(a), q * math.sin(a), -45 - (0 if i > 10 else 5)), detail=4)
        for x, y, h, r in ((-14, -14, -40, 4.4), (17, -13, -41, 5.0), (21, -9, -36.5, 3.2)):
            ball(r, white, at=(x, y, h), detail=4)
    # the handle of a bath brush, striped like a deckchair
    band = vcol(rough=0.1, coat=1.0, emit=0.1)
    bl, wh = lin('#1470F0'), lin('#FFFFFF')

    def stick(u, v):
        a, y = v * TAU, -32 + 40 * u
        r = 6.4 + 1.2 * smooth(0.4, 1, u)
        return (r * math.cos(a), r * math.sin(a), z(y)), bl if ((y + 32) / 6.7) % 2 < 1 else wh

    surface(240, 48, stick, band)
    lathe([(7.4, z(7.4)), (9.4, z(9)), (9.4, z(12)), (7.2, z(13.6))], blue, sides=48)
    torus(8.2, 3.4, blue, at=(0, 0, z(22.5)), rot=(90, 0, 0))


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
