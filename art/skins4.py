"""The fourth batch of Treasure Vault skins, two fists: src/assets/skins/*.webp and src/vault/skinMeta4.ts.

Same frame, light, finish and file layout as art/skins.py, whose exporter is reused as it stands.
Parts the game moves are separate renders; src/vault/skinArt.ts animates them.

    python art/skins4.py [skin[:part] ...] [--samples N] [--export-only] [--sheet PATH]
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
from skins import P, head, socket  # noqa: E402
from skins_lib import *  # noqa: E402,F401,F403

SCRATCH, RAW, OUT = base.SCRATCH, base.RAW, base.OUT
META_TS = os.path.join(rig.ROOT, 'src', 'vault', 'skinMeta4.ts')
PI, TAU = math.pi, math.tau


def round_tube(points, r, material, radii=None):
    """A tube with rounded ends: a sausage, not a pipe."""
    k = radii or [1.0] * len(points)
    tube(points, r, material, radii=k)
    ball(r * k[0], material, at=points[0], detail=4)
    ball(r * k[-1], material, at=points[-1], detail=4)


# ====================================================================== LEGENDARY: rocketfist
TILT_R = (9, 0, 15)


def _paintwork():
    """Fired enamel over metal: deep green, a darker green for the seams, brass, copper and oiled leather."""
    green = mat('#0A9450', metal=0.4, rough=0.16, coat=1.0, emit='#06904A', strength=0.16)
    deep = mat('#043A28', metal=0.5, rough=0.2, coat=1.0)
    brass = metal('#FFC24A', 0.2, coat=0.4)
    copper = metal('#E0713A', 0.22, coat=0.4)
    hide = L.worked('#3A1A0C', '#7A3E1C', '#B0683A', edge='#D89A5E', rough=0.55, coat=0.15, relief='pebble', strength=0.3, scale=1.2)
    return green, deep, brass, copper, hide


HULL = [(-23, 14.2), (-13, 18.0), (0, 20.4), (12, 20.2), (24, 17.4), (33, 13.6), (40, 11.0)]


def heated(profile, at=(0, 0, 0), lo=38.0, hi=54.0):
    """A copper bell that has been hot: straw, rose, violet and blue towards the mouth."""
    tint = [lin(c) for c in ('#E8803C', '#F2A046', '#E8604E', '#A04CB8', '#3C70E0', '#58C8E8')]
    line = spline([(r, 0, x) for r, x in profile], 60)

    def fn(u, v):
        q, a = line[min(59, int(round(u * 59)))], v * TAU
        k = max(0.0, min(0.999, (q.z - lo) / (hi - lo))) * 5
        i = int(k)
        c = tuple(tint[i][j] + (tint[i + 1][j] - tint[i][j]) * (k - i) for j in range(4))
        return (at[0] + q.z, at[1] + q.x * math.cos(a), at[2] + q.x * math.sin(a)), c

    return surface(60, 72, fn, vcol(rough=0.2, metal_=1.0, coat=0.5, emit=0.1), caps=False)


def rocketfist_head():
    green, deep, brass, copper, hide = _paintwork()
    n = 190
    line = spline([(x, 0, r) for x, r in HULL], n)

    def radius(x):
        return min(line, key=lambda q: abs(q.x - x)).z

    G, D = lin('#0A9C54'), lin('#045034')
    skin = vcol(rough=0.15, metal_=0.4, coat=1.0, emit=0.15)
    with head(rot=TILT_R):
        def hull(u, v):
            q = line[min(n - 1, int(round(u * (n - 1))))]
            x, r, a = q.x, q.z, v * TAU
            # a darker flute between the ribs of the tail
            c = D if 18.6 < x < 30 and (v * 12) % 1 < 0.5 or -11.6 < x < -10.4 else G
            return (x, r * math.cos(a), r * math.sin(a)), c

        surface(n, 144, hull, skin)
        # brass straps with rivets hold the shell together
        for x, w in ((-18.6, 4.2), (15.8, 3.2), (32.2, 3.4)):
            prof = [(radius(x - w / 2) - 0.6, x - w / 2), (radius(x - w / 2) + 1.0, x - w / 2 + 0.4),
                    (radius(x + w / 2) + 1.0, x + w / 2 - 0.4), (radius(x + w / 2) - 0.6, x + w / 2)]
            lathe(prof, brass, rot=(0, 90, 0))
            for d in range(-80, 81, 20):
                a, r = math.radians(d), radius(x) + 1.2
                ball(1.05, brass, at=(x, -r * math.cos(a), r * math.sin(a)), detail=3)
        # fins, swept back: enamel in a frame of brass
        fin = [(q.x, q.z) for q in spline([(11, 0, 15), (22, 0, 31), (35, 0, 40), (49, 0, 42)], 14) + spline([(48.4, 0, 39), (46, 0, 26), (39, 0, 9)], 8)]
        for s in (1, -1):
            k = 1.0 if s > 0 else 0.9
            out = [(x, z_ * s * k) for x, z_ in fin][::s]
            mx, mz = 30.0, 24.0 * s * k
            plate(out, 5.0, brass, bevel=1.4)
            plate([(mx + (x - mx) * 0.8, mz + (h - mz) * 0.82) for x, h in out], 6.6, green, bevel=1.0)
            for x, h in ((29, 20), (35, 27), (41, 34)):
                tube([(x - 5, -3.5, h * s * k + 2.5 * s), (x + 4.5, -3.5, h * s * k - 2.5 * s)], 0.7, brass)
        # the main bell and the strapped-on booster
        heated([(6.8, 38), (8.4, 41), (7.2, 43.5), (9.4, 47), (12.2, 53.5), (11, 54), (7, 47)])
        torus(12.0, 1.0, copper, at=(53.4, 0, 0), rot=(0, 90, 0))
        torus(8.2, 1.2, brass, at=(41.2, 0, 0), rot=(0, 90, 0))
        by, bz = -17.2, -10.5
        lathe([(0.4, 1), (3.4, 4), (5.6, 10), (6.1, 14)], brass, at=(0, by, bz), rot=(0, 90, 0))
        lathe([(6.1, 14), (6.3, 20), (6.2, 36), (5.4, 38.5)], copper, at=(0, by, bz), rot=(0, 90, 0))
        heated([(4.2, 38), (4.6, 40), (6.8, 46), (6.0, 46.4), (4, 41)], at=(0, by, bz), lo=37, hi=46.4)
        for x in (15.5, 25, 34.5):
            torus(6.3, 1.0, brass, at=(x, by, bz), rot=(0, 90, 0))
        # the porthole
        el = math.radians(17)
        nrm = Vector((0, -math.cos(el), math.sin(el)))
        c = nrm * 19.7 + Vector((-0.5, 0, 0))
        torus(8.7, 2.5, brass, at=tuple(c), rot=(90 - 17, 0, 0))
        torus(6.9, 0.8, copper, at=tuple(c + nrm * 1.6), rot=(90 - 17, 0, 0))
        ball(7.6, fresnel('#FF7A10', '#8A1E04', emit=1.0, metal_=0.0, mid='#F0560A'), at=tuple(c), scale=(1, 0.5, 1), rot=(-17, 0, 0), detail=5)
        ball(1.7, glow('#FFF4D8', 1.8), at=tuple(c + nrm * 3.6 + Vector((-3.0, 0, 3.0))), scale=(1.25, 0.4, 0.9), detail=3)
        for i in range(8):
            a = TAU * (i + 0.5) / 8
            e2 = Vector((0, math.sin(el), math.cos(el)))
            ball(1.0, copper, at=tuple(c + nrm * 2.2 + Vector((math.cos(a) * 8.9, 0, 0)) + e2 * math.sin(a) * 8.9), detail=2)
        # the collar and the leather bellows the fist rides on
        torus(13.9, 2.5, brass, at=(-23.4, 0, 0), rot=(0, 90, 0))
        for i in range(5):
            torus(9.8, 2.5, hide, at=(-26.4 - 3.4 * i, 0, 0), rot=(0, 90, 0))
        cyl(9, 22, hide, at=(-31, 0, 0), rot=(0, 90, 0))
        socket(brass, copper, r=8.6, top=-15, bottom=-28, at_x=0)


def rocketfist_fist():
    """The glove at the nose: four rolled fingers of enamel, the thumb over them, brass on every knuckle."""
    green, deep, brass, copper, hide = _paintwork()
    with head(rot=TILT_R):
        for zz, r in ((15.0, 5.3), (5.2, 5.5), (-4.8, 5.3), (-14.2, 4.8)):
            path = [(-32, 9, zz), (-51.5, 9.5, zz), (-58.4, -0.5, zz), (-53.5, -11.0, zz * 0.98), (-36, -12.6, zz * 0.94)]
            round_tube(path, r, green, radii=[1, 1.03, 1.06, 1.02, 0.95])
            # the knuckle: a brass shield bound over the finger where it strikes
            band = spline(path, 41)
            tube([tuple(q) for q in band[15:30]], r * 1.17, brass, radii=[0.86, 1.02] + [1.05] * 11 + [1.02, 0.86])
            ball(1.5, copper, at=tuple(band[27] + Vector((-1.5, -r * 1.12, 0))), detail=3)
        ball(1, deep, at=(-34, 0.5, 0), scale=(14.5, 15.0, 19.0), detail=5)
        box(20, 26, 35, green, at=(-34, 0.5, 0), bevel=9)
        box(22, 18, 37, deep, at=(-42.5, -0.5, 0.4), bevel=6)  # no daylight inside the fist
        thumb = [(-25, -9, 14), (-32, -16, 15), (-42.5, -20.5, 8.5), (-47.5, -20.8, -1.5)]
        round_tube(thumb, 6.0, green, radii=[1.25, 1.18, 1.04, 0.95])
        q = spline(thumb, 31)
        tube([tuple(p) for p in q[18:23]], 7.0, brass, radii=[0.95, 1, 1, 1, 0.95])
        torus(13.0, 4.5, green, at=(-22.8, 0, 0), rot=(0, 90, 0))
        torus(13.4, 1.5, brass, at=(-27.4, 0, 0), rot=(0, 90, 0), scale=(1.12, 1.12, 1))
        torus(16.6, 1.5, brass, at=(-20.8, 0, 0), rot=(0, 90, 0))
        for d in range(-70, 80, 28):
            a = math.radians(d)
            ball(1.3, brass, at=(-24.2, -17.2 * math.cos(a), 17.2 * math.sin(a)), detail=3)


def rocketfist_haft():
    """A grip of stitched leather between brass bands, three lamps for the countdown let into its front."""
    green, deep, brass, copper, hide = _paintwork()
    thread = mat('#F2D6A0', rough=0.6)
    cyl(7.4, 62, hide, at=(0, 0, z(-22)), bevel=0.5)
    L.binding(z(6), z(-50), 7.5, 7.5, 7.0, hide, lap=1.1)
    for y, r in ((-49.5, 9.2), (4.5, 9.6)):
        cyl(r, 6, brass, at=(0, 0, z(y)), bevel=1.2)
        for dy in (-3, 3):
            torus(r, 1.0, brass, at=(0, 0, z(y + dy * 0.85)))
        for d in range(-75, 80, 30):
            a = math.radians(d)
            ball(1.15, copper, at=(r * math.sin(a), -r * math.cos(a), z(y)), detail=3)
    # a brass strip down the front carries the lamps; the game lights them
    box(8.6, 5, 40, brass, at=(0, -6.6, z(-22)), bevel=1.6)
    box(6.0, 5.6, 37, deep, at=(0, -6.8, z(-22)), bevel=1.0)
    for y in (-33.2, -22, -10.8):
        ball(3.0, mat('#5A1808', rough=0.08, coat=1.0, emit='#7A2408', strength=0.35), at=(0, -9.8, z(y)), scale=(1, 0.7, 1), detail=4)
        torus(3.4, 1.0, brass, at=(0, -9.8, z(y)), rot=(90, 0, 0))
    for sx in (-1, 1):
        for i in range(11):
            y = -40 + i * 3.7
            tube([(sx * 5.3, -7.0, z(y)), (sx * 6.7, -5.4, z(y + 1.5))], 0.5, thread)
    # a copper fuel line, looped up the side
    tube(spline([(7, -5, z(8)), (11.4, -5, z(0)), (10.4, -6, z(-14)), (11.6, -5, z(-28)), (8, -4, z(-46))], 40), 1.7, copper)
    for y in (-3, -26):
        torus(2.2, 0.9, brass, at=(11.0, -5.2, z(y)))
    # the pommel: enamel in brass, with a ruby at its heart
    lathe([(8.6, z(7)), (11.6, z(9)), (11.8, z(16)), (10.6, z(18.6))], green)
    for y, r in ((8.2, 11.2), (17.4, 11.2)):
        torus(r, 1.4, brass, at=(0, 0, z(y)))
    lathe([(11, z(17.6)), (10.0, z(20.0)), (7.0, z(22.6)), (3, z(24.0)), (0.2, z(24.2))], brass)
    ball(3.4, fresnel('#8E0418', '#FFB0A0', emit=0.8, mid='#F02A2A'), at=(0, -11.2, z(12.8)), scale=(1, 0.6, 1), detail=4)
    torus(4.0, 1.1, brass, at=(0, -11.6, z(12.8)), rot=(90, 0, 0))


# ====================================================================== LEGENDARY: titanfist
TILT_T = (9, 0, 17)
# one stone for each Titan, in the order of the places they guard (src/titan/data.ts)
TITAN_COLORS = ['#1EE8A0', '#2E74FF', '#FF9A1E', '#B040FF', '#5CE4FF', '#FF3418', '#FF4CB0', '#A4FF2E']


def _titan():
    """Near-black basalt, chipped and dry, with a thin warm edge; old gold with dirt in its grooves; the molten gold inside."""
    stone = _basalt('#120D0A', '#1E1713', '#3A2D25')
    pale = _basalt('#2A1F18', '#4A392D', '#77604E')
    goldm = L.worked('#A8620C', '#F6B02C', '#FFD468', edge='#FFF4C4', metal=1.0, rough=0.2, coat=0.45, strength=0.06, wear=0.8, dirt=0.8, reach=2.6)
    groove = L.worked('#6A3206', '#A8600E', '#C87E1C', metal=1.0, rough=0.34, coat=0.2, strength=0.1, wear=0, dirt=0.6)
    melt = L.ember_glow('#FF7E10', '#B83000', 0.85)
    return stone, pale, goldm, groove, melt


def _basalt(dark, main, light):
    m = L.worked(dark, main, light, edge='#D9A878', rough=0.5, coat=0.0, relief='hammered', strength=1.0, scale=1.3, wear=0.55, dirt=0.75, reach=4.0)
    next(n for n in m.node_tree.nodes if n.type == 'BUMP').inputs['Distance'].default_value = 0.3  # chips, not dents
    # black stone that mirrors the bright sky turns to grey milk
    m.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.16
    return m


def lit(o, material, edge=None):
    """Bright warm bevels: the thin worn edges are what makes black stone readable when it is small."""
    name = 'hewn edge ' + material.name
    edge = edge or bpy.data.materials.get(name) or L.worked('#4A3222', '#77543A', '#A87C58', edge='#FFDCA8', rough=0.42, coat=0.0, strength=0.3, wear=0.9, dirt=0.75, reach=3.0, name=name)
    o.data.materials.append(edge)
    for m in o.modifiers:
        if m.type == 'BEVEL':
            m.material = 1
    return o


def block(sx, sy, sz, material, at=(0, 0, 0), rot=(0, 0, 0), seed=0, bevel=1.7, off=0.05):
    """A hewn block: a box whose corners are each a little out of true, with one crisp bevel."""
    R = seeded(seed + 40)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * sx + R.uniform(-off, off) * sx, v.co.y * sy + R.uniform(-off, off) * sy, v.co.z * sz + R.uniform(-off, off) * sz)) * U
    o = L.mesh_obj('block', bm, material, False, bevel, 1)
    o.location, o.rotation_euler = V(*at), tuple(math.radians(a) for a in rot)
    return lit(o, material) if material.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value < 0.5 else o


FINGER = [(-20, -21), (-35.4, -25.4), (-45, -25), (-55, -17.5), (-59, -6), (-58.4, 9), (-51, 16.5), (-20, 17)]
KNUCKLE = [(-47.5, -24.6), (-55.6, -18.4), (-59.9, -6.4), (-59.2, 9.4), (-51, 17.3), (-47.5, 17.3)]


def finger(h, back, w, material, seed=0, plan=FINGER):
    """One shut finger, cut like a column: flat to the rock, a broad chamfer for its jewel, a flat back to the camera."""
    R = seeded(seed + 60)
    bm = bmesh.new()
    rows = []
    for k in (-0.5, 0.5):
        rows.append([bm.verts.new(Vector((x + back + R.uniform(-0.7, 0.7), y + R.uniform(-0.6, 0.6), h + k * (w + R.uniform(-0.9, 0.5)))) * U) for x, y in plan])
    n = len(plan)
    bm.faces.new(rows[0])
    bm.faces.new(rows[1][::-1])
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((rows[0][j], rows[0][i], rows[1][i], rows[1][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = L.mesh_obj('finger', bm, material, False, 1.6, 1)
    return lit(o, material, None if plan is FINGER else mat('#FFCE4A', metal=0.9, rough=0.2, coat=0.4, emit='#FFB020', strength=0.16))


def limb(a, b, w, d, material, seed=0, bevel=1.9, taper=0.9, facing=(0, -1, 0)):
    """A hewn block from a to b, w wide and d deep, its broad side towards `facing`."""
    a, b = Vector(a), Vector(b)
    t = (b - a).normalized()
    f = (Vector(facing) - t * Vector(facing).dot(t)).normalized()
    o = block(w, d, (b - a).length, material, seed=seed, bevel=bevel, off=0.035)
    for v in o.data.vertices:
        if v.co.z > 0:
            v.co.x, v.co.y = v.co.x * taper, v.co.y * taper
    o.rotation_euler = Matrix((f.cross(t), -f, t)).transposed().to_euler()
    o.location = (a + b) / 2 * U
    return o


def cracks(runs):
    """Cracks cut into the stone, each (points, half width, seed[, wander]), with molten gold lying at the bottom.

    The points are (x, height) as the camera sees them. Every ray is cast before the first cut, or a branch
    that starts on a crack would lie at the bottom of it.
    """
    sc = bpy.context.scene
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    cuts = []
    for points, r, seed, *more in runs:
        R = seeded(seed + 9)
        wander = more[0] if more else 0.9
        path = []
        for (x0, h0), (x1, h1) in zip(points, points[1:]):
            n = max(2, round(math.hypot(x1 - x0, h1 - h0) / 3.0))
            for i in range(n):
                k = i / n
                j = (lambda: wander * R.uniform(-1, 1)) if path else (lambda: 0)
                path.append((x0 + (x1 - x0) * k + j(), h0 + (h1 - h0) * k + j()))
        path.append(points[-1])
        n = len(path)
        # broad where it starts, a hair where it ends, and uneven between
        wide = [r * max(0.16, (1.15 - i / (n - 1)) * R.uniform(0.7, 1.3)) for i in range(n)]
        run, last = [], None
        for (x, h), w in zip(path, wide):
            ok, hit, _, _, o, _ = sc.ray_cast(dg, V(x, -90, h), Vector((0, 1, 0)))
            y = hit.y / U if ok else None
            if run and (not ok or o.original != last or abs(y - run[-1][1]) > 4):
                cuts.append((last, run))
                run = []
            if ok:
                run.append((x, y, h, w))
                last = o.original
        cuts.append((last, run))
    wall = mat('#1C0803', rough=0.8, emit='#E03C00', strength=0.34)
    gold_ = bpy.data.materials.new('ember crack')
    gold_.use_nodes = True
    n_, l_, p_ = gold_.node_tree.nodes, gold_.node_tree.links, gold_.node_tree.nodes['Principled BSDF']
    at_ = n_.new('ShaderNodeAttribute')
    at_.attribute_name = 'col'
    l_.new(at_.outputs['Color'], p_.inputs['Emission Color'])
    p_.inputs['Emission Strength'].default_value = 1.0
    p_.inputs['Base Color'].default_value = (0.05, 0.01, 0, 1)
    for target, run in cuts:
        if len(run) < 2:
            continue
        side = []
        for i in range(len(run)):
            a, b = run[max(0, i - 1)], run[min(len(run) - 1, i + 1)]
            d = math.hypot(b[0] - a[0], b[2] - a[2]) or 1
            side.append((-(b[2] - a[2]) / d, (b[0] - a[0]) / d))
        # the cutter: a wedge, open to the front
        bm = bmesh.new()
        rows = []
        for (x, y, h, w), (sx, sz) in zip(run, side):
            rows.append([bm.verts.new(V(x + sx * w * k, y + dy, h + sz * w * k)) for k, dy in ((-1.6, -1.6), (1.6, -1.6), (0.8, 2.4), (-0.8, 2.4))])
        for a, b in zip(rows, rows[1:]):
            for i in range(4):
                bm.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]))
        bm.faces.new(rows[0])
        bm.faces.new(rows[-1][::-1])
        cutter = L.mesh_obj('cutter', bm, wall, False)
        cut = target.modifiers.new('crack', 'BOOLEAN')
        cut.operation, cut.solver, cut.use_self, cut.material_mode, cut.object = 'DIFFERENCE', 'EXACT', True, 'TRANSFER', cutter
        bpy.context.view_layer.update()
        done = bpy.data.meshes.new_from_object(target.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        target.modifiers.clear()
        target.data = done
        bpy.data.objects.remove(cutter)
        # the gold: pale in the middle, deep orange where it meets the wall
        bm = bmesh.new()
        cols, rows = [], []
        for (x, y, h, w), (sx, sz) in zip(run, side):
            rows.append([bm.verts.new(V(x + sx * w * k, y + dy, h + sz * w * k)) for k, dy in ((-1.15, 1.1), (-0.26, 0.7), (0.26, 0.7), (1.15, 1.1))])
            hot = min(1, 0.2 + w / 1.1)
            core = tuple(p + (q - p) * hot for p, q in zip(lin('#FF7A08'), lin('#FFCB4A')))
            cols += [lin('#C83000'), core, core, lin('#C83000')]
        for a, b in zip(rows, rows[1:]):
            for i in range(3):
                bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
        paint(L.mesh_obj('ember', bm, gold_, True).data, cols)


# height, how far the finger is drawn back, how thick it is
FINGERS = ((21.4, 1.8, 11.6), (7.2, -1.4, 11.6), (-6.9, -0.2, 11.4), (-20.6, 4.4, 10.8))
KNUCKLES = [(-50.6 + b, -24.8, h) for h, b, _ in FINGERS]
KNUCKLE_TURN = -30
CUFF_X, CUFF_R = 22.5, 23.4
CUFF_AT = (50, 6, -38)
CUFF = [(CUFF_X, -(CUFF_R + 1.6) * math.cos(math.radians(a)), (CUFF_R + 1.6) * math.sin(math.radians(a))) for a in CUFF_AT]
THUMB = (0.4, -32.2, 16.6)


def titanfist_head():
    """A Titan's fist, shut: four squared fingers with a jewel on each knuckle, the thumb across them, a gold cuff."""
    stone, pale, goldm, groove, melt = _titan()
    # flat faces of polished gold mirror one dull patch of sky: these are satin and a little lit from within
    shoe = L.worked('#B8680A', '#F6A00E', '#FFC23A', metal=0.94, rough=0.36, coat=0.0, relief='hammered', strength=0.35, scale=0.8, wear=0.6, dirt=0.8, reach=6.0)
    glow_ = shoe.node_tree.nodes['Principled BSDF'].inputs
    glow_['Emission Color'].default_value, glow_['Emission Strength'].default_value = lin('#F09A10'), 0.2
    jewels = [gem(c, 0.5) for c in TITAN_COLORS]
    with head(rot=TILT_T):
        # the gold that runs through the whole hand shows wherever two stones meet
        box(30, 24, 47, melt, at=(-34, -5, 0.2), bevel=4)
        block(40, 32, 51, stone, at=(-8, 3, 0.4), seed=1, bevel=1.8, off=0.03)
        for i, (h, back, w) in enumerate(FINGERS):
            finger(h, back, w, stone, seed=i)
            finger(h, back, w + 0.7, shoe, seed=i, plan=KNUCKLE)  # shod with gold where the blow lands
        # heel of the hand
        block(25, 17, 29, stone, at=(-5.5, -15.5, -11.5), rot=(0, 5, 0), seed=31, bevel=1.6)
        # the thumb: a root, a bent joint, a tip shod with gold, thick enough to throw a shadow on the fingers
        limb((13, -21.5, 15.6), (-9.5, -23.4, 17.2), 21, 18, pale, seed=33, bevel=2.4, taper=0.92)
        limb((-6.5, -28, 20.6), (-18.4, -29.4, 12.4), 18.5, 18.5, pale, seed=37, bevel=3.4, taper=0.94, facing=(-0.05, -1, 0.1))
        limb((-16.6, -28.4, 12.4), (-28.6, -29.4, -5), 15.6, 15, pale, seed=34, bevel=2.4, taper=0.94, facing=(-0.1, -1, 0.1))
        limb((-26, -29.4, -1.4), (-31.8, -29.8, -10.4), 16.4, 16.6, shoe, seed=36, bevel=2.6, taper=0.74, facing=(-0.1, -1, 0.1))
        cracks([([(-40, 26), (-37.4, 21), (-30, 21.5), (-24, 16)], 0.95, 1),
                ([(-39, -15), (-35, -20), (-28, -19), (-22, -25.6)], 0.85, 4),
                ([(-14, -1), (-9, -8), (-7, -14), (-11, -21), (-6, -28)], 1.25, 7), ([(-9, -8), (-3, -3), (2, -5), (7, -1)], 1.0, 8),
                ([(-7, -14), (1, -13), (7, -20)], 1.0, 9), ([(-11, -21), (-17, -19)], 0.7, 13)])
        # the cuff: two heavy rims, a sunk band with a key pattern, three stones
        bar(CUFF_X, CUFF_R - 2.2, 21, groove, sides=96, bevel=1)
        for sx in (-1, 1):
            bar(CUFF_X + sx * 9.6, CUFF_R + 1.4, 4.4, goldm, sides=96, bevel=1.6)
            torus(CUFF_R - 0.6, 1.3, goldm, at=(CUFF_X + sx * 6.6, 0, 0), rot=(0, 90, 0))
        for phi in (-80, -60, -16, 28, 72, 90):
            key = [(-4.4, -3.6), (-4.4, 2.8), (4.2, 2.8), (4.2, -1.6), (-0.8, -1.6), (-0.8, 0.6)]
            tube([L.around(CUFF_R - 1.6, CUFF_X + kx, phi + kz * 1.75) for kx, kz in key], 0.95, goldm, smooth=False)
        # where the arm broke off: columns of basalt with the gold still hot between them
        bar(33.4, 19.6, 4, melt, sides=48)
        R = seeded(4)
        for q in range(-3, 4):
            for s in range(-3, 4):
                cy_, cz_ = 8.7 * (q + s / 2), 7.55 * s
                d = math.hypot(cy_, cz_)
                if d < 20:
                    ln = 22 - 0.5 * d + R.uniform(-4, 4)
                    cyl(4.55, ln, pale if (q + 2 * s) % 3 == 0 else stone, at=(31.5 + ln / 2, cy_, cz_), rot=(0, 90, 0), sides=6, bevel=0.8, smooth=False)
        amber = fresnel('#C85A00', '#FFE88C', emit=0.8, mid='#FFA01A')
        for ln, r, at_, rot_ in ((17, 3.6, (36, -17, 8), (0, 78, 12)), (14, 3.2, (36, -19, -5), (0, 100, 14)), (13, 3.0, (36, -8, 17), (0, 62, 0)), (11, 2.6, (36, -10, -16), (0, 116, 0))):
            L.crystal(ln, r, amber, at=at_, rot=rot_)
        # eight stones, one won from each Titan
        for i, q in enumerate(KNUCKLES):
            w = FINGERS[i][2]
            plate([(w * 0.5 * a, w * 0.5 * b) for a, b in ((-0.62, -1), (0.62, -1), (1, -0.62), (1, 0.62), (0.62, 1), (-0.62, 1), (-1, 0.62), (-1, -0.62))], 6.4, goldm,
                  at=(q[0] + 1.6, q[1] + 2.8, q[2]), rot=(0, 0, KNUCKLE_TURN), bevel=1.2)
            L.set_gem(4.5, 4.5, jewels[i], goldm, at=q, rot=(0, 0, KNUCKLE_TURN), claws=4, sides=8)
        for i, (q, a) in enumerate(zip(CUFF, CUFF_AT)):
            L.set_gem(5.0, 5.0, jewels[4 + i], goldm, at=q, rot=(-a, 0, 0), claws=4, sides=8)
        L.set_gem(5.6, 5.6, jewels[7], goldm, at=THUMB, rot=(-6, 0, -12), claws=6, sides=8)


def titanfist_vein():
    """Only the molten gold of the head, cut out by everything that stands before it: the game lets it breathe."""
    titanfist_head()
    hole = bpy.data.materials.new('hole')
    hole.use_nodes = True
    nodes = hole.node_tree.nodes
    out = next(n for n in nodes if n.type == 'OUTPUT_MATERIAL')
    hole.node_tree.links.new(nodes.new('ShaderNodeHoldout').outputs[0], out.inputs['Surface'])
    for o in bpy.context.scene.objects:
        for i, m in enumerate(getattr(o.data, 'materials', None) or []):
            if m and not m.name.startswith('ember'):
                o.data.materials[i] = hole


def embered(head_, vein):
    """The finished head and vein, from their raw renders: heat round the cracks, on the head for good and in the vein to breathe.

    Black stone takes too little light from the gold to show it when it is small. Gold and gems, bright already, keep their colour.
    """
    from PIL import ImageChops, ImageFilter
    k = head_.width / SPAN
    body, line = head_.getchannel('A'), vein.getchannel('A')
    near, far = (line.filter(ImageFilter.GaussianBlur(r * k)) for r in (0.9, 2.6))
    heat = ImageChops.multiply(ImageChops.lighter(near.point(lambda v: v * 0.62), far.point(lambda v: min(255, v * 1.1) * 0.55)), body)
    r, g, b, _ = head_.split()
    dark = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: max(0, 255 - v * 1.5))
    lit_ = ImageChops.multiply(heat, dark)
    warm = [ImageChops.screen(c, lit_.point(lambda v, q=q: v * q)) for c, q in ((r, 0.85), (g, 0.27), (b, 0.03))]
    glow_ = Image.new('RGBA', vein.size, (255, 96, 8, 0))
    glow_.putalpha(heat)
    glow_.alpha_composite(vein)
    return Image.merge('RGBA', (*warm, body)), glow_


def titanfist_haft():
    """A column of basalt in gold, a leather grip, a heavy foot with an amber."""
    stone, pale, goldm, groove, melt = _titan()
    hide = L.worked('#5A1A0C', '#96381A', '#BC5A2C', edge='#E8A060', rough=0.55, coat=0.15, relief='pebble', strength=0.25, wear=0.7, dirt=0.7)
    # the collar under the fist
    lathe([(8, z(-58)), (13.4, z(-57)), (14, z(-54.6)), (12.6, z(-52.6)), (11.6, z(-50)), (12.6, z(-48.4)), (12.6, z(-46.4)), (9, z(-45.4))], goldm, sides=72)
    cyl(10.6, 14, stone, at=(0, 0, z(-39.5)), rot=(0, 0, 14), sides=6, bevel=1.3, smooth=False)
    cracks([([(-7, z(-46)), (-3, z(-41)), (-6, z(-33))], 1.0, 21, 0.6), ([(-3, z(-41)), (3, z(-37)), (8, z(-43))], 0.9, 22, 0.6)])
    for y in (-31.5, 3.5):
        lathe([(8, z(y + 3)), (10.6, z(y + 2.4)), (11.4, z(y)), (10.6, z(y - 2.4)), (8, z(y - 3))], goldm, sides=64)
    L.binding(z(1.5), z(-29.5), 8.4, 9.0, 5.2, hide)
    for sign in (1, -1):
        pts = []
        for i in range(56):
            a = sign * i * 0.4 + (0 if sign > 0 else PI)
            pts.append((9.9 * math.cos(a), 9.9 * math.sin(a), z(0.4 - i * 28.8 / 55)))
        tube(pts, 0.8, goldm)
    cyl(9.6, 6, stone, at=(0, 0, z(9)), rot=(0, 0, 14), sides=6, bevel=1.0, smooth=False)
    lathe([(8, z(10.6)), (12.6, z(11.4)), (14, z(14)), (13.2, z(18)), (8.6, z(22.6)), (3, z(24)), (0.6, z(24.2))], goldm, sides=72)
    torus(13.7, 1.1, goldm, at=(0, 0, z(12.6)))
    L.set_gem(4.8, 4.8, gem('#FF9A1E', 0.55), goldm, at=(0, -13.2, z(17)), rot=(14, 0, 0), sides=8)


def titanfist_chip():
    stone, pale, goldm, groove, melt = _titan()
    rock(9, 7, 7.6, pale, amp=0.42, freq=1.5, seed=11, detail=1, smooth=False)
    cracks([([(-7, 2), (-2, -1), (1, 2.5), (6, 0)], 1.1, 3)])


# ====================================================================== assembly
# loose chips hang about the great fist (skinArt.ts, CHIPS, places them again)
CHIPS = [P('chip', at=(-46, -123), k=0.62, rot=20), P('chip', at=(-6, -128), k=0.8, rot=115), P('chip', at=(40, -120), k=0.52, rot=200)]
SKINS = {
    'rocketfist': dict(parts=['haft', 'head', 'fist'], bloom=0.18),
    # 'vein' is light laid over the head: no keyline, and it is not in the still
    # head and vein pass through embered() before skins_lib.export()
    'titanfist': dict(parts=['haft', 'head', 'vein', 'chip'], bloom=0.24, still=[*CHIPS, P('haft'), P('head')]),
}
SPRITES = {'chip'}
# the part that lands the blow, where it is not the head itself, and how far it shoots out (skinArt.ts, PUNCH)
FACE = {'rocketfist': ('fist', 9)}

# the exporter of art/skins.py looks its tables up by name: give it these
base.SKINS, base.SPRITES, base.IN_PLACE = SKINS, SPRITES, set()


def on_face(p, rot):
    """Where a point of a turned head lands on the design."""
    q = Euler(tuple(math.radians(a) for a in rot)).to_matrix() @ Vector(p)
    return round(q.x, 1), round(-80 - q.z, 1)


def reach(skin, part):
    """How far a part's striking face lies left of the head centre (the exporter's own measure)."""
    band = base.finished(skin, part).getchannel('A').point(lambda v: 255 if v > 170 else 0)
    (x0, y0), (x1, y1) = base.to_px(-SPAN / 2, -92), base.to_px(0, -68)
    hit = band.crop((0, int(y0), int(x1), int(y1))).getbbox()
    return round(SPAN / 2 - hit[0] / PPU, 1)


def render_part(skin, part, samples):
    sc = scene(samples)
    globals()[f'{skin}_{part}']()
    sc.render.resolution_x = sc.render.resolution_y = SIZE
    os.makedirs(RAW, exist_ok=True)
    sc.render.filepath = os.path.join(RAW, f'{skin}_{part}.png')
    bpy.ops.render.render(write_still=True)


def write_meta(meta):
    lines = ['// Written by art/skins4.py: the same facts as skinMeta.ts, for the fourth batch of skins.',
             "import type { SkinMeta } from './skinMeta';", '',
             'export const SKIN_META_4: Record<string, SkinMeta> = {']
    for skin, m in meta.items():
        parts = ', '.join(f'{p}: {json.dumps(b)}' for p, b in m['parts'].items())
        lines.append(f'  {skin}: {{ face: {m["face"]}, view: {json.dumps(m["view"])}, parts: {{ {parts} }} }},')
    lines.append('};')
    with open(META_TS, 'w') as f:
        f.write('\n'.join(lines) + '\n')


def main():
    args = sys.argv[1:]
    samples, export_only, sheet_path, names = 24, False, os.path.join(SCRATCH, 'sheet4.png'), []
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
    print('JEWELS', [on_face(q, TILT_T) for q in KNUCKLES + CUFF + [THUMB]], 'NOZZLES',
          [on_face(q, TILT_R) for q in ((54, 0, 0), (46, -17.2, -10.5))], flush=True)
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
            if skin in FACE:
                part, shot = FACE[skin]
                meta[skin]['face'] = round(reach(skin, part) + shot, 1)
            size = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)
                       if f == f'{skin}.webp' or f.startswith(f'{skin}_'))
            print('SIZE', skin, size, 'face', meta[skin]['face'], flush=True)
    write_meta(meta)
    base.sheet(sheet_path, list(meta), cols=2)


if __name__ == '__main__':
    main()
