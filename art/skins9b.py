"""Four version 8 skins: geodeturtle, icebear (Epic), yarnball, milkchurn (Common).

Same frame, light and finish as art/skins.py; every part the game moves is a render of its own.
src/vault/skins/<id>.ts animates them. Pictures and measures are written by skins_lib.export().

    python art/skins9b.py [skin[:part] ...] [--samples N] [--ppu N] [--no-export] [--sheet PATH]
"""
import math
import os
import sys
import time
from contextlib import contextmanager

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402
from PIL import Image, ImageFilter  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import skins_lib as S  # noqa: E402
from skins_lib import *  # noqa: E402,F401,F403

SCRATCH = os.environ.get('SKIN_SCRATCH') or os.environ.get('GEAR_SCRATCH') or '/tmp/skins9b'
RAW = os.path.join(SCRATCH, 'raw')
PI, TAU = math.pi, math.tau
TILT = (11, 0, 22)


@contextmanager
def head(rot=TILT, at=(0, 0, 0)):
    """Everything made inside is head-local: turned a little and lifted onto the haft."""
    before = set(bpy.context.scene.collection.objects)
    yield
    new = [o for o in bpy.context.scene.collection.objects if o not in before and o.parent is None]
    group(new, at=(at[0], at[1], HZ + at[2]), rot=rot)


@contextmanager
def placed(at=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    """The same for something that sits on the head."""
    before = set(bpy.context.scene.collection.objects)
    yield
    new = [o for o in bpy.context.scene.collection.objects if o not in before and o.parent is None]
    group(new, at=at, rot=rot).scale = (scale,) * 3


def smooth(lo, hi, x):
    k = max(0.0, min(1.0, (x - lo) / (hi - lo)))
    return k * k * (3 - 2 * k)


def mix(a, b, k):
    return tuple(a[i] + (b[i] - a[i]) * k for i in range(len(a)))


def fuse(objs, material, voxel=0.9, rounds=10):
    """Melt several solids into one skin."""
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


def along(material, stops, length, emit=0.2, axis='Z', offset=0.0):
    """Colour that runs along the object's own axis: a crystal dark at the root and clear at the tip."""
    n, l = material.node_tree.nodes, material.node_tree.links
    p = n['Principled BSDF']
    coord, split, k = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeMapRange')
    l.new(coord.outputs['Object'], split.inputs[0])
    l.new(split.outputs[axis], k.inputs['Value'])
    k.inputs['From Min'].default_value, k.inputs['From Max'].default_value = offset * U, (offset + length) * U
    r = S._ramp_node(n, stops)
    l.new(k.outputs['Result'], r.inputs['Fac'])
    l.new(r.outputs['Color'], p.inputs['Base Color'])
    if emit:
        l.new(r.outputs['Color'], p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = emit
    return material


def tufts(points, cols, material, size=(1.2, 2.2), seed=1, flat=0.7):
    """Moss, snow or foam: many small soft balls melted together by eye. points = [(place, outward)]."""
    R = seeded(seed)
    bm = bmesh.new()
    paint_ = []
    for p, d in points:
        r = R.uniform(*size)
        c = mix(lin(cols[0]), lin(cols[-1]), R.random()) if len(cols) == 2 else lin(R.choice(cols))
        turn = Vector(d).to_track_quat('Z', 'Y').to_matrix().to_4x4()
        m = Matrix.Translation(Vector(p) * U) @ turn @ Matrix.Diagonal((r * U, r * U, r * flat * U, 1))
        new = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1, matrix=m)['verts']
        paint_ += [c] * len(new)
    obj = mesh_obj('tufts', bm, material, True)
    paint(obj.data, paint_)
    return obj


def walnut(axis='x', scale=1.0):
    return L.worked('#5C2F17', '#9C5A2A', '#D8924A', edge='#E8AE6C', rough=0.36, coat=0.5, grain=axis, rings=True, strength=0.18, scale=scale)


def ash(axis='z', scale=1.0):
    return L.worked('#A8713A', '#D9A866', '#F2CE92', edge='#FBE3B4', rough=0.4, coat=0.4, grain=axis, rings=True, strength=0.18, scale=scale)


def brass(rough=0.22):
    return L.worked('#A8620C', '#F2B238', '#FFD877', edge='#FFF0B4', metal=1.0, rough=rough, coat=0.35, strength=0.05, wear=0.7)


# ====================================================================== EPIC: geodeturtle
SHELL_AT = Vector((6, 0, 1))
SHELL_R = Vector((43, 33, 42))
MOUTH = Vector((-0.06, -0.86, 0.46)).normalized()     # where the geode opens: to the player and a little up
MOUTH_U = MOUTH.orthogonal().normalized()
MOUTH_U = Vector((1, 0, 0)).cross(MOUTH).normalized()
MOUTH_V = MOUTH.cross(MOUTH_U).normalized()
OPEN = math.radians(46)


def shell_place(d):
    """A direction to the turtle's outline: a dome, flat below."""
    p = Vector((d.x * SHELL_R.x, d.y * SHELL_R.y, d.z * SHELL_R.z))
    if p.z < -12:
        p.z = -12 + (p.z + 12) * 0.35
    return p


def shell_axes(a):
    return MOUTH_U * math.cos(a) + MOUTH_V * math.sin(a)


def bowl(q, a):
    """A point of the hollow: q 0 at the bottom, 1 at the rim."""
    side = shell_axes(a)
    d = MOUTH * (math.cos(OPEN) - 0.62 * (1 - q ** 2.4)) + side * (math.sin(OPEN) * q)
    return Vector((d.x * SHELL_R.x, d.y * SHELL_R.y, d.z * SHELL_R.z))


def quartz(length, lit=False):
    m = mat('#FFFFFF', metal=0.12, rough=0.05, coat=1.0)
    stops = [(0.0, '#4A0630'), (0.34, '#B81E62'), (0.7, '#F56A9C'), (1.0, '#FFD0D4')]
    if lit:
        stops = [(0.0, '#E0186A'), (0.4, '#FF5C98'), (0.8, '#FFB49A'), (1.0, '#FFE2B8')]
    return along(m, stops, length, emit=0.75 if lit else 0.10)


def shell_crystals(group_=None):
    R = seeded(12)
    spots = [(0.0, 0.0, 40, 8.2)]
    spots += [(0.38, i * TAU / 6 + 0.35, 25 + R.uniform(-8, 6), 5.6 + R.uniform(-1, .8)) for i in range(6)]
    spots += [(0.62, i * TAU / 10, 18 + R.uniform(-6, 6), 4.2 + R.uniform(-.8, .8)) for i in range(10)]
    spots += [(0.82, i * TAU / 15 + 0.2, 10 + R.uniform(-2, 4), 3.2) for i in range(15)]
    for i, (q, a, ln, r) in enumerate(spots):
        if group_ is not None and i % 3 != group_:
            stone = mat('#000000')
        else:
            stone = quartz(ln, group_ is not None)
        side = shell_axes(a)
        d = (MOUTH + side * q * 0.75 + Vector((R.uniform(-.1, .1), R.uniform(-.1, .1), R.uniform(-.1, .1)))).normalized()
        p = SHELL_AT + bowl(q, a) - d * 3
        c = crystal(ln, r, stone, tip=0.3)
        c.location = p * U
        c.rotation_mode = 'QUATERNION'
        c.rotation_quaternion = d.to_track_quat('Z', 'Y')
        c.is_holdout = group_ is not None and i % 3 != group_


def turtle_shell(holdout=False):
    stone = vcol(rough=0.62, coat=0.12, bump=0.16, bump_scale=9)
    ca, cb = lin('#6A503A'), lin('#C29C6C')
    seams, bands = lin('#2C1C12'), [(0.80, '#8C2456'), (0.855, '#F7C9CC'), (0.90, '#FFF3E6'), (0.935, '#E79AA8'), (0.965, '#FBE8D4'), (1.0, '#8A6C50')]
    # the horny plates: seams where two cell centres are equally near
    R = seeded(4)
    cells = [Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
             for e, n_, o in ((0.12, 11, 0.1), (0.62, 8, 0.4), (1.12, 5, 0.0)) for a in [TAU * i / n_ + o for i in range(n_)]]

    def crust(u, v):
        a = v * TAU
        if u < 0.36:                                    # the hollow, its walls lined with druse
            q = u / 0.36 * 0.8
            p = bowl(q, a)
            n = noise.noise(p * 0.5)
            return SHELL_AT + p + MOUTH * n * 2.4, mix(lin('#3E0A26'), lin('#B02A62'), max(0, min(1, q * 0.8 + n)))
        if u < 0.52:                                    # the cut edge, banded like agate
            q = 0.8 + (u - 0.36) / 0.16 * 0.2
            wob = 0.012 * math.sin(a * 5 + 1) + 0.010 * math.sin(a * 9)
            p = bowl(q, a) + MOUTH * 1.4 * math.sin((q - 0.8) / 0.2 * PI)
            col = bands[-1][1]
            for edge, c in bands:
                if q + wob < edge:
                    col = c
                    break
            return SHELL_AT + p, lin(col)
        k = (u - 0.52) / 0.48
        th = OPEN + (PI - OPEN) * k
        d = MOUTH * math.cos(th) + shell_axes(a) * math.sin(th)
        near = sorted((d - c).length for c in cells)
        seam = smooth(0.015, 0.13, near[1] - near[0]) if d.z > -0.1 else 1.0
        n = noise.noise(d * 3.1) * 0.5 + 0.5
        p = shell_place(d) * (1 + 0.10 * (seam - 1) + 0.03 * noise.noise(d * 4) + 0.05 * smooth(0.10, 0.4, near[1] - near[0]))
        return SHELL_AT + p, mix(seams, mix(ca, cb, 0.25 + 0.6 * n), 0.15 + 0.85 * seam)

    o = surface(190, 200, crust, stone, caps=False)
    o.is_holdout = holdout


def geodeturtle_head():
    gold_, dark = brass(), metal('#6A4420', 0.4)
    with head():
        turtle_shell()
        shell_crystals()
        # moss on the back of the dome, creeping down between the plates
        R = seeded(8)
        moss = []
        for i in range(2600):
            e, a = R.uniform(0.0, 1.35), R.uniform(0, TAU)
            d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
            away = d.angle(MOUTH) - OPEN
            if away < 0.05 or noise.noise(d * 2.3 + Vector((3, 1, 7))) + 0.35 * d.z - 0.10 < 0.17:
                continue
            moss.append((SHELL_AT + shell_place(d) * 1.035, d))
        tufts(moss, ['#4E7C1A', '#A8D03C'], vcol(rough=0.8, coat=0.0, bump=0.2, bump_scale=30), size=(1.1, 2.3), flat=0.75)
        for e, a, r in ((1.0, 2.3, 2.2), (0.8, 0.75, 2.6), (1.25, 1.5, 1.9)):   # small white flowers
            d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
            c = SHELL_AT + shell_place(d) * 1.09
            for k in range(5):
                b = TAU * k / 5
                ball(r, mat('#FFF6EC', rough=0.6), at=(c.x + r * 1.15 * math.cos(b), c.y - 1, c.z + r * 1.15 * math.sin(b)), scale=(1, .5, 1), detail=3)
            ball(r * 0.85, mat('#FFC53F', rough=0.4, emit='#FFB020', strength=0.2), at=(c.x, c.y - 2.0, c.z), detail=3)
        # the shell's brass hem, riveted
        rim = [(SHELL_AT.x + 44.5 * math.cos(TAU * i / 60), 34.2 * math.sin(TAU * i / 60), -11) for i in range(60)]
        tube(rim, 2.7, gold_, closed=True, res=3)
        for i in range(26):
            a = TAU * (i + .5) / 26
            ball(1.35, metal('#FFE08A', 0.2), at=(SHELL_AT.x + 46.6 * math.cos(a), 36.2 * math.sin(a), -11), detail=3)
        # the door he looks out of is the striking face: a thick brass bell with a dark throat
        with placed(at=(-41, 0, -2), scale=1.18):
            bar(4, 16.5, 12, gold_, bevel=2)
            along_x(lathe([(15.5, -9), (18.2, -8.4), (20.4, -5.5), (20.6, -2), (18.4, 1.5), (17, 4)][::-1], gold_, sides=80))
            torus(17.6, 2.7, gold_, at=(-9, 0, 0), rot=(0, 90, 0))
            bar(-8.0, 15.2, 2, mat('#1D0F0A', rough=0.9), bevel=0.2)
            for i in range(10):
                a = TAU * i / 10
                ball(1.7, metal('#C87A2C', 0.25), at=(-4, 20.6 * math.cos(a), 20.6 * math.sin(a)), detail=3)
        # saddle strap and collar
        cyl(13, 7, gold_, at=(0, 0, -20), bevel=2)
        cyl(10, 12, gold_, at=(0, 0, -26), bevel=1.6)
        torus(10.6, 1.5, gold_, at=(0, 0, -31))
        torus(10.2, 0.8, dark, at=(0, 0, -27.6))


def turtle_skin():
    return vcol(rough=0.42, coat=0.45, bump=0.12, bump_scale=22)


def turtle_leg(at, lean, seed):
    """A stump with moss on the knee and three blunt nails."""
    x, y, zz = at
    skin = turtle_skin()

    def leg(u, v):
        a = v * TAU
        r = 8.6 - 1.6 * u + 2.6 * smooth(0.62, 1, u)
        if u > 0.95:
            r *= 1 - 0.5 * (u - 0.95) / 0.05
        n = noise.noise(Vector((math.cos(a) * 1.4, math.sin(a) * 1.4, u * 3 + seed)))
        spot = smooth(0.12, 0.3, n)
        p = (x + lean * u + r * math.cos(a), y + r * 0.92 * math.sin(a), zz - 25 * u)
        return p, mix(lin('#4C8038'), lin('#B4C860'), spot)
    surface(40, 40, leg, skin)
    for k in (-1, 0, 1):
        a = math.radians(250 + k * 34 - 12)
        ball(2.7, mat('#F0DDB0', rough=0.35, coat=0.6), at=(x + lean + 8.4 * math.cos(a), y + 8.2 * math.sin(a), zz - 23.4), scale=(0.9, 0.9, 1.1), detail=3)
    R = seeded(seed)
    pts = []
    for i in range(130):
        a, h = R.uniform(0, TAU), abs(R.gauss(0, 5.5))
        d = Vector((math.cos(a), math.sin(a), 0.4))
        pts.append(((x + lean * h / 25 + 8.6 * math.cos(a), y + 8.0 * math.sin(a), zz - h - 1), d))
    tufts(pts, ['#4E7C1A', '#A8D03C'], vcol(rough=0.8, coat=0.0), size=(1.2, 2.3), seed=seed)


def geodeturtle_fore():
    with head():
        turtle_leg((-21, -17, -14), -5, 3)


def geodeturtle_hind():
    with head():
        turtle_leg((29, -15, -14), 5, 5)
        loft([(43, 2, -13), (51, 0, -17), (58, -1, -15)], [5, 3.2, 0.6], [4.4, 2.8, 0.6], turtle_skin(), n=24, sides=18,
             colors=['#4C8038', '#7FA648', '#B4C860'])


NECK = [(-38, 0, -6), (-52, -2, -2), (-62, -4, 6)]
FACE_AT, FACE_ROT = (-65, -5, 13), (0, -4, 24)


def turtle_eye(side, closed=False):
    """Seen from his own side of things: he looks along -x."""
    at = Vector((-5.4, side * 9.4, 4.2))
    out = Vector((-0.42, side * 0.9, 0.16)).normalized()
    if closed:
        lid = mat('#8DB04A', rough=0.4, coat=0.5)
        ball(5.0, lid, at=at, scale=(1, 0.86, 1), detail=5)
        t = Vector((-1, side * -0.42, 0)).normalized()
        arc = [tuple(at + out * 4.75 + t * k * 3.6 + Vector((0, 0, -1.4 - 1.2 * (1 - k * k)))) for k in (-1, -.5, 0, .5, 1)]
        tube(arc, 0.7, mat('#26381A', rough=0.5))
        return
    ball(5.0, mat('#1B0F0C', rough=0.04, coat=1.0), at=at, scale=(1, 0.8, 1.04), detail=5)
    iris = torus(3.2, 0.75, mat('#F0A020', rough=0.2, emit='#F09010', strength=0.5), at=(0, 0, 0))
    iris.rotation_mode = 'QUATERNION'
    iris.rotation_quaternion = out.to_track_quat('Z', 'Y')
    iris.location = (at + out * 2.55) * U
    ball(1.65, glow('#FFFFFF', 1.3), at=at + out * 4.1 + Vector((-0.4, 0, 2.2)), detail=3)
    ball(0.8, glow('#FFFFFF', 0.9), at=at + out * 4.4 + Vector((0.9, 0, -1.9)), detail=3)


def geodeturtle_face():
    skin = turtle_skin()
    with head():
        loft(NECK, [9.5, 9.2, 8.6], [9.5, 9.2, 8.6], skin, n=40, sides=32, colors=['#3C6A30', '#5E9440', '#6FA648'],
             cross=lambda u, a: (1 + 0.035 * math.sin(u * 42), 1 + 0.035 * math.sin(u * 42)))
        with placed(at=FACE_AT, rot=FACE_ROT):
            def skull(p, d):
                n = noise.noise(d * 3.4 + Vector((2, 5, 1)))
                base = mix(lin('#5E9440'), lin('#93BC4C'), smooth(-0.3, 0.7, d.z * 0.4 + n * 0.8))
                return mix(base, lin('#E6DE90'), smooth(-0.1, -0.55, d.z) * 0.9)
            rock(14.5, 12.6, 12.2, skin, at=(0, 0, 0), amp=0.0, colors=skull)
            rock(9.6, 9.8, 7.6, skin, at=(-8.4, 0, -2.2), amp=0.0, colors=skull)
            # beak, smile, nostrils, cheeks
            beak = mat('#EBD68C', rough=0.35, coat=0.6)
            loft([(-14, 0, 0.6), (-18.4, 0, -0.6), (-19.4, 0, -3.8)], [6.2, 4.4, 1.0], [2.8, 2.4, 0.9], beak, n=20, sides=20, normal=(-1, 0, .4))
            smile = [(-17.9, 0, -4.6), (-15.6, -5.6, -4.7), (-10.5, -9.2, -3.2), (-6.4, -10.8, 0.2)]
            tube(smile, 0.8, mat('#2A3A18', rough=0.6), radii=[1, 1, 1, .5])
            tube([(x, -y, h) for x, y, h in smile], 0.8, mat('#2A3A18', rough=0.6), radii=[1, 1, 1, .5])
            for s in (-1, 1):
                ball(0.8, mat('#2A3A18'), at=(-18.6, s * 1.8, 0.4), detail=2)
                ball(3.0, mat('#F08A7A', rough=0.5), at=(-7.4, s * 9.6, -4.0), scale=(1, .5, .72), rot=(0, 0, s * -18), detail=4)
                turtle_eye(s)
            # a cap of moss, with one sprout
            R = seeded(21)
            pts = []
            for i in range(230):
                a, q = R.uniform(0, TAU), R.random() ** .5 * 0.78
                d = Vector((math.cos(a) * q + 0.28, math.sin(a) * q, 1)).normalized()
                pts.append(((d.x * 14.4, d.y * 12.6, d.z * 12.2), d))
            tufts(pts, ['#4E7C1A', '#A8D03C'], vcol(rough=0.8, coat=0.0), size=(1.3, 2.4), seed=9)
            leaf = mat('#8CD03C', rough=0.35, coat=0.6, emit='#5CA818', strength=0.12)
            tube([(4, 0, 12), (4, 0, 17), (2.5, 0, 20.5)], 0.75, leaf)
            for s in (-1, 1):
                loft([(2.5, 0, 20), (2.5 + s * 4, -1, 23.4), (2.5 + s * 8.6, -1, 24)], [0.6, 2.9, 0.3], [0.5, 0.8, 0.3], leaf, n=16, sides=12)


def geodeturtle_lids():
    with head():
        with placed(at=FACE_AT, rot=FACE_ROT):
            for s in (-1,):
                turtle_eye(s, True)


def _lit(k):
    with head():
        turtle_shell(True)
        shell_crystals(k)


def geodeturtle_lit0():
    _lit(0)


def geodeturtle_lit1():
    _lit(1)


def geodeturtle_lit2():
    _lit(2)


def geodeturtle_shard():
    crystal(26, 6.2, quartz(26), at=(0, 0, -13), rot=(0, 0, 12))


def geodeturtle_haft():
    gold_ = brass()
    haft(walnut('z'), leather('#4C6E2A'), leather('#E8CFA0'), gold_)
    torus(6.0, 1.3, gold_, at=(0, 0, z(-44)))
    lathe([(5.4, z(4)), (8.6, z(8)), (9.4, z(12)), (7.4, z(16)), (5, z(18))], gold_)
    # a rose quartz point held in claws
    crystal(15, 5.6, quartz(15), at=(0, 0, z(15)), rot=(180, 0, 10), tip=0.6)
    for i in range(4):
        a = TAU * i / 4 + 0.75
        tube([(7.2 * math.cos(a), 7.2 * math.sin(a), z(14)), (6.9 * math.cos(a), 6.9 * math.sin(a), z(19)), (4.6 * math.cos(a), 4.6 * math.sin(a), z(24))],
             1.3, gold_, radii=[1.2, 1, .6])


# ====================================================================== EPIC: icebear
DRUM_Z, DRUM_R = -4, 23


def ice_mat():
    m = fresnel('#0F5FA8', '#C6F2FF', emit=0.28, rough=0.07, metal_=0.1, blend=0.42, mid='#3FB0E8')
    return S.L.bumped(m, 'hammered', 0.12, 0.8)


def silver(rough=0.24):
    return L.worked('#5E7488', '#C4D2DE', '#E6EEF2', edge='#FFFFFF', metal=1.0, rough=rough, coat=0.3, strength=0.05, wear=0.5)


def stone_mat():
    """Pale stone, warm where it is worn and blue-grey in the hollows."""
    return L.worked('#8FA2B4', '#C6CDCE', '#DAD9D0', edge='#ECE6D6', rough=0.5, coat=0.18, relief='pebble', strength=0.10, scale=0.55,
                    wear=0.4, dirt=0.62, soot='#4E6A8C', reach=7.0)


def icebear_head():
    ice, trim, gold_ = ice_mat(), silver(), brass()
    R = seeded(3)
    with head():
        with placed(at=(0, 0, DRUM_Z)):
            bar(0, DRUM_R, 78, ice, bevel=2.5, sides=64)
            # cracks inside the ice
            white = mat('#E8FBFF', rough=0.3, emit='#C8F4FF', strength=0.35)
            for i in range(11):
                x, phi = R.uniform(-28, 28), R.uniform(-60, 75)
                pts = []
                for k in range(5):
                    pts.append(L.around(DRUM_R, x, phi, 0.1))
                    x += R.uniform(-6, 6)
                    phi += R.uniform(6, 20)
                tube(pts, 0.38, white, radii=[.2, 1, .7, .9, .1], smooth=False)
            for x in (-30, 30):
                bar(x, DRUM_R + 2.2, 9, trim, bevel=1.6, sides=64)
                torus(DRUM_R + 2.4, 1.3, gold_, at=(x - 4.2, 0, 0), rot=(0, 90, 0))
                torus(DRUM_R + 2.4, 1.3, gold_, at=(x + 4.2, 0, 0), rot=(0, 90, 0))
                for i in range(16):
                    ball(1.6, gold_, at=L.around(DRUM_R + 2.2, x, i * 22.5 + 8), detail=3)
            # both ends are ice again, the near one carved with a snow star
            bar(-41, DRUM_R - 2, 10, ice, bevel=3, sides=64)
            bar(41, DRUM_R - 3, 8, ice, bevel=3, sides=64)
            torus(DRUM_R - 6.5, 1.0, trim, at=(-46, 0, 0), rot=(0, 90, 0))
            for i in range(6):
                a = TAU * i / 6
                d = Vector((0, math.cos(a), math.sin(a)))
                s = Vector((0, -math.sin(a), math.cos(a)))
                tube([(-46.4, 0, 0), tuple(d * 13 + Vector((-46.4, 0, 0)))], 1.1, white)
                for q in (6.5, 10):
                    for w in (-1, 1):
                        tube([tuple(d * q + Vector((-46.4, 0, 0))), tuple(d * (q + 3) + s * w * 3 + Vector((-46.4, 0, 0)))], 0.8, white)
            # snow the bear has trodden down
            pts = []
            for i in range(900):
                x, phi = R.uniform(-25, 25), 90 + R.gauss(0, 17)
                p = L.around(DRUM_R, x, phi, -0.4)
                pts.append((p, Vector((0, p[1], p[2]))))
            tufts(pts, ['#CFE4F2', '#F2F6F6'], vcol(rough=0.7, coat=0.0), size=(1.4, 3.0), flat=0.6)
            # icicles under the hoops
            for x, r, ln in ((-24, 2.6, 13), (-19, 2.0, 8), (24, 2.4, 11), (18.6, 1.7, 7), (13.5, 1.5, 5), (-14, 1.6, 5)):
                loft([(x, -9, -20), (x, -9, -20 - ln * .5), (x, -9, -21 - ln)], [r, r * .62, .15], [r, r * .62, .15], ice, n=14, sides=14)
        cyl(10.5, 10, trim, at=(0, 0, -28), bevel=1.6)
        torus(11, 1.6, gold_, at=(0, 0, -32))
        torus(11, 1.0, gold_, at=(0, 0, -25))


BEAR_Z = DRUM_Z + DRUM_R        # his feet
BEAR_FACE, BEAR_TURN = (-21, -7, BEAR_Z + 33), (0, -2, 34)


def icebear_bear():
    st = stone_mat()
    with head():
        with placed(at=(0, 0, BEAR_Z)):
            parts = [ball(18, st, at=(8, 0, 23), scale=(1.22, 0.94, 0.95)), ball(15.5, st, at=(-9, -1, 25), scale=(1.05, 0.98, 1.05)),
                     ball(11, st, at=(-17, -4, 30)), ball(3.4, st, at=(31, 0, 28))]
            for x, y, r in ((18.5, -9.5, 7.6), (18, 10, 7.4), (-11, 9, 7.6)):
                parts.append(cyl(r, 20, st, at=(x, y, 11), bevel=2))
                if x > 0:
                    parts.append(ball(12.4, st, at=(x - 1, y * .82, 19), scale=(1, .84, 1.1)))
                parts.append(ball(r * 1.06, st, at=(x - 2.4, y - .6, 5), scale=(1.18, 1, .72)))
            hide = fuse(parts, st)
            bpy.context.view_layer.update()
            # the mason's mark: spirals cut into shoulder and haunch, filled with ice
            inlay = mat('#4FB4E6', rough=.12, coat=1, emit='#2F96DC', strength=.25)
            deps = bpy.context.evaluated_depsgraph_get()
            pts = []
            for i in range(60):
                k = i / 59
                a, q = TAU * 2.1 * k + 2.2, 8.2 * (1 - .84 * k)
                x, h = 17.5 + q * math.cos(a), 24 + q * math.sin(a)
                hit, place_, _, _ = hide.evaluated_get(deps).ray_cast(Vector((x, -60, h)) * U, Vector((0, 1, 0)))
                if hit:
                    pts.append(tuple(place_ / U))
            tube(pts, .95, inlay, radii=[.4] + [1] * (len(pts) - 2) + [.8], res=3)
            claw = mat('#4C6480', rough=0.3, coat=0.7)
            for x, y in ((18.5, -9.5), (-11, 9)):
                for k in (-1, 0, 1):
                    ball(1.5, claw, at=(x - 11.4 + abs(k) * 1.2, y - 1 + k * 3.6, 3.6), scale=(1.3, .8, .9), detail=3)
            # scarf: two turns of red wool
            wool = scarf_mat()
            for i, (r, h, t) in enumerate(((13.6, 26.5, 4.6), (12.4, 31.0, 4.0))):
                ring = [(-17 + r * 1.02 * math.cos(TAU * k / 24) - i * 1.5, -4 + r * math.sin(TAU * k / 24), h + 3.4 * math.cos(TAU * k / 24)) for k in range(24)]
                tube(ring, t, wool, closed=True, res=4)


def scarf_mat():
    m = L.worked('#7E1220', '#D8283C', '#F0565A', edge='#FF9A8C', rough=0.75, coat=0.0, relief='pebble', strength=0.55, scale=1.3, wear=0.5, dirt=0.7,
                 soot='#4A0A14')
    return m


def icebear_scarf():
    """The loose end, hanging from the knot at the neck."""
    wool, cream = scarf_mat(), mat('#FFF0D4', rough=0.8)
    with head():
        with placed(at=(-10, -18, BEAR_Z + 23)):
            ball(5.4, wool, scale=(1, .8, 1))
            path = [(0, -1, -1), (3, -3.5, -9), (8, -4.5, -17), (11, -4.5, -25)]
            loft(path, [3.6, 5.4, 6.2, 6.4], [2.4, 1.9, 1.8, 1.7], wool, n=40, sides=20, power=.8)
            for k in (0.62, 0.8):
                p = spline(path, 101)[int(k * 100)]
                q = spline(path, 101)[int(k * 100) + 3]
                loft([tuple(p), tuple(q)], [6.6, 6.6], [2.2, 2.2], cream, n=6, sides=20, power=.8)
            for i in range(6):
                x = 5.6 + i * 2.1
                tube([(x, -4.5, -25.5 + i * .5), (x + .6, -4.8, -29 + i * .5), (x + .3, -4.6, -32 + i * .5)], 0.95, cream if i % 2 else wool)


def icebear_paw():
    """The near foreleg, which can lift and slap."""
    st = stone_mat()
    with head():
        with placed(at=(-13, -13, BEAR_Z)):
            fuse([ball(9.6, st, at=(1, 1, 20), scale=(1, .9, 1.05)), cyl(8.0, 18, st, at=(0, 0, 11), bevel=2),
                  ball(8.8, st, at=(-2.6, -.6, 5.2), scale=(1.18, 1, .74))], st)
            for k in (-1, 0, 1):
                ball(1.7, mat('#4C6480', rough=0.3, coat=0.7), at=(-12.0 + abs(k) * 1.2, -1.2 + k * 3.8, 4.0), scale=(1.3, .8, .9), detail=3)


def _bear_face(roar=False):
    st = stone_mat()
    ink = mat('#17222E', rough=0.08, coat=1.0)
    with head():
        with placed(at=BEAR_FACE, rot=(BEAR_TURN[0], 14 if roar else BEAR_TURN[1], BEAR_TURN[2])):
            parts = [ball(15.5, st, scale=(1.0, 1.06, .96)), ball(8.6, st, at=(-12, 0, -3.0 + (1.6 if roar else 0)), scale=(1.12, 1.02, .8)),
                     ball(8, st, at=(-3, -8.6, -5)), ball(8, st, at=(-3, 8.6, -5))]
            for s in (-1, 1):
                parts.append(ball(5.2, st, at=(3, s * 11.6, 12.4), scale=(.62, 1, 1)))
            if roar:
                parts.append(loft([(-1, 0, -11), (-8, 0, -18.5), (-16, 0, -21)], [8.6, 7.2, 4.8], [4, 3, 2.2], st, n=20, sides=22, normal=(0, 0, 1)))
            fuse(parts, st)
            for s in (-1, 1):
                ball(3.0, mat('#7FA6C4', rough=0.6), at=(0.6, s * 11.8, 12.4), scale=(.4, 1, 1), rot=(0, 0, 0), detail=4)
            ball(4.0, ink, at=(-21.2, 0, 0.6 + (1.8 if roar else 0)), scale=(.7, 1.12, .82), detail=4)
            ball(0.9, glow('#FFFFFF', 1.0), at=(-23.4, -1.6, 2.6 + (1.8 if roar else 0)), detail=3)
            for s in (-1, 1):
                p = Vector((-12.6, s * 7.4, 4.6))
                if roar:                    # eyes screwed shut
                    tube([tuple(p + Vector((0, s * 3.2, 1.4))), tuple(p + Vector((-1.6, 0, -.6))), tuple(p + Vector((-1.2, s * -2.6, -1.6)))], 1.0, ink)
                else:
                    ball(2.7, ink, at=p, scale=(.8, 1, 1.18), detail=4)
                    ball(0.9, glow('#FFFFFF', 1.4), at=p + Vector((-2.0, -.7, 1.4)), detail=3)
            if roar:
                ball(8.0, mat('#5A1424', rough=0.6), at=(-12.4, 0, -10.6), scale=(1.1, .9, .94), detail=4)
                ball(4.6, mat('#F0707A', rough=0.3, coat=.8), at=(-15.0, 0, -15.6), scale=(1.25, .95, .5), detail=4)
                for s in (-1, 1):
                    loft([(-18.4, s * 3.8, -5.6), (-18.7, s * 3.7, -10.8)], [1.7, .2], [1.7, .2], mat('#FFF8E8', rough=.2, coat=1), n=8, sides=10)
                    loft([(-18.2, s * 3.4, -19.0), (-18.8, s * 3.4, -15.0)], [1.2, .2], [1.2, .2], mat('#FFF8E8', rough=.2, coat=1), n=8, sides=10)
            else:
                for s in (-1, 1):
                    tube([(-21.0, 0, -4.6), (-19.4, s * 3.4, -6.6), (-15.6, s * 6.0, -5.4)], 0.75, ink, radii=[1, 1, .4])
                tube([(-21.4, 0, -1.6), (-21.0, 0, -4.8)], 0.7, ink)


def icebear_face():
    _bear_face()


def icebear_roar():
    _bear_face(True)


def icebear_shard():
    crystal(26, 6.0, along(mat('#FFFFFF', metal=.1, rough=.05, coat=1), [(0, '#0F5FA8'), (.45, '#48B8F0'), (1, '#E6FAFF')], 26, emit=.2), at=(0, 0, -13), rot=(0, 0, 12))


def icebear_haft():
    trim, gold_ = silver(), brass()
    pale = L.worked('#6E5A48', '#B49A7C', '#D8C4A4', edge='#EEDFC4', rough=0.45, coat=0.35, grain='z', rings=True, strength=.2)
    haft(pale, leather('#2A5C8C'), leather('#EAF4F8'), trim)
    torus(6.0, 1.3, gold_, at=(0, 0, z(-44)))
    lathe([(5.4, z(4)), (8.8, z(8)), (9.4, z(12)), (7.6, z(16)), (5, z(17.6))], trim)
    torus(9.5, 1.1, gold_, at=(0, 0, z(11.6)))
    jewel(7.2, 7.2, gem('#2FA6F0', .3), at=(0, -2.6, z(22)), sides=8)
    torus(7.8, 1.7, gold_, at=(0, 0, z(22)), rot=(90, 0, 0))


# ====================================================================== COMMON: yarnball
YARN_AT, YARN_R = Vector((3, 0, 1)), 32


def yarn_mat():
    m = vcol(rough=0.82, coat=0.0)
    return m


def strand(points, r, material, dark, light, twist=5.0, start=0.0):
    """Two-ply wool: the section is a figure of eight that turns along the thread."""
    n, sides = len(points), 10
    bm = bmesh.new()
    rows, cols = [], []
    dist = start
    for i, p in enumerate(points):
        t = (points[min(i + 1, n - 1)] - points[max(i - 1, 0)]).normalized()
        up = (p - YARN_AT).normalized()
        s = t.cross(up).normalized()
        up = s.cross(t)
        if i:
            dist += (p - points[i - 1]).length
        row = []
        for j in range(sides):
            a = TAU * j / sides
            f = abs(math.cos(a - dist / twist * PI))
            rr = r * (0.72 + 0.36 * f)
            row.append(bm.verts.new((p + s * math.cos(a) * rr + up * math.sin(a) * rr) * U))
            cols.append(mix(dark, light, f ** 1.5))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for j in range(sides):
            k = (j + 1) % sides
            bm.faces.new((a[j], a[k], b[k], b[j]))
    bm.faces.new(rows[0][::-1])
    bm.faces.new(rows[-1])
    o = mesh_obj('strand', bm, material, True)
    paint(o.data, cols)
    return o


def needle(a, b, wood_, knob, cap):
    d = Vector(b) - Vector(a)
    tube([a, tuple(Vector(a) + d * .07), tuple(Vector(a) + d * .5), b], 1.8, wood_, radii=[.2, .95, 1, 1])
    k = ball(4.4, knob, at=b, detail=4)
    k.rotation_mode = 'QUATERNION'
    k.rotation_quaternion = d.to_track_quat('Z', 'Y')
    c = cyl(2.5, 3.4, cap, at=tuple(Vector(b) - d.normalized() * 4.6), bevel=.6)
    c.rotation_mode = 'QUATERNION'
    c.rotation_quaternion = d.to_track_quat('Z', 'Y')


def yarnball_head():
    wood_, gold_, yarn = walnut('x'), brass(), yarn_mat()
    R = seeded(17)
    with head(rot=(12, 0, 20)):
        # the mallet: its two ends look out of the wool
        along_x(lathe([(17, -50), (19.6, -48.6), (20.6, -45), (20.2, -34), (17.5, -26), (17.5, 26), (19.6, 34), (20.2, 41), (19.2, 44.6), (17, 46)], wood_, sides=80))
        for x in (-37.5, 38):
            bar(x, 21.4, 4.6, gold_, bevel=1.4, sides=64)
        ball(YARN_R - 1.2, mat('#7E0F1C', rough=.9), at=YARN_AT)
        dark, light = lin('#8E1020'), lin('#F04848')
        # bands of thread laid over one another in ever new directions
        axes = [((0, .1, 1), 0), ((1, .3, .5), 0), ((.35, 1, .3), 0), ((-.7, .5, .8), 0), ((.8, .6, -.5), 0), ((.1, .75, -.7), 0),
                ((.55, .15, 1), 1), ((-.95, .25, .55), 1), ((.12, .95, .62), 1), ((.75, -.2, .7), 2)]
        for i, (ax, layer) in enumerate(axes):
            ax = Vector(ax).normalized()
            e1 = ax.orthogonal().normalized()
            e2 = ax.cross(e1)
            lines = 9 if layer < 2 else 7
            shade = R.uniform(0.82, 1.0)
            for k in range(lines):
                off = (k - (lines - 1) / 2) * 3.35
                rr = YARN_R + .4 + layer * 2.1
                q = math.sqrt(max(1, rr * rr - off * off))
                pts = [YARN_AT + ax * off + (e1 * math.cos(TAU * j / 110) + e2 * math.sin(TAU * j / 110)) * q * (1 + .008 * math.sin(j * .35 + k * 2 + i))
                       for j in range(111)]
                strand(pts, 1.95, yarn, tuple(c * shade for c in dark), tuple(c * shade for c in light), start=R.uniform(0, 9))
        # two needles, crossed behind and through
        bamboo = L.worked('#B9803C', '#E8BE74', '#F8DDA0', edge='#FFF0C8', rough=.35, coat=.5, wear=.3)
        needle((31, -27, -37), (-19, 10, 54), bamboo, mat('#0E8C82', rough=.15, coat=1), gold_)
        needle((-25, -28, -36), (31, 8, 50), bamboo, mat('#FFC53F', rough=.15, coat=1), gold_)
        cyl(9.4, 14, wood_, at=(0, 0, -32), bevel=1.6)
        torus(9.8, 1.6, gold_, at=(0, 0, -38))


def yarnball_ball():
    """A small one, thrown about at the blow."""
    global YARN_AT
    keep, YARN_AT = YARN_AT, Vector((0, 0, 0))
    yarn = yarn_mat()
    dark, light = lin('#8E1020'), lin('#F04848')
    ball(10.5, mat('#7E0F1C', rough=.9))
    for i, ax in enumerate(((0, .1, 1), (1, .3, .5), (.35, 1, .3), (-.7, .5, .8), (.55, -.25, 1))):
        ax = Vector(ax).normalized()
        e1 = ax.orthogonal().normalized()
        e2 = ax.cross(e1)
        for k in range(4):
            off = (k - 1.5) * 3.3
            q = math.sqrt(11.4 ** 2 - off * off) + (i > 3) * 1.4
            strand([ax * off + (e1 * math.cos(TAU * j / 50) + e2 * math.sin(TAU * j / 50)) * q for j in range(51)], 1.9, yarn, dark, light, twist=4)
    YARN_AT = keep


def yarnball_haft():
    gold_ = brass()
    red = mat('#C22434', rough=.85)
    haft(walnut('z'), red, mat('#FFE6C0', rough=.8), gold_, crisscross=False)
    for i in range(12):                       # the grip is wound with wool too
        torus(7.2, 1.35, red if i % 4 else mat('#FFE6C0', rough=.8), at=(0, 0, z(-1.5 - i * 2.4)))
    lathe([(5.2, z(4)), (8.4, z(8)), (9.6, z(13)), (8.0, z(18)), (3, z(21))], walnut('z'))
    torus(9.7, 1.0, gold_, at=(0, 0, z(12.6)))


# ====================================================================== COMMON: milkchurn
def tin():
    return L.worked('#747A80', '#A6ACB0', '#C6CACA', edge='#F2F0E8', metal=.94, rough=.27, coat=.15, relief='hammered', strength=.035, scale=.35, wear=.5, dirt=.5,
                    soot='#3A3432', name='tin')


def tin_lights():
    """Two tall softboxes and a cool rim that only the tin sees: brass, milk and wood keep the light of the other skins."""
    lit = bpy.data.collections.new('tin')
    for o in bpy.context.scene.objects:
        if o.type == 'MESH' and any(m and m.name.startswith('tin') for m in o.data.materials):
            lit.objects.link(o)
    for at_, energy, colour, wide, tall in (((-2.6, -5.2, 2.2), 80, (1.0, .97, .92), .6, 4.5), ((3.6, -4.2, 2.2), 78, (.72, .86, 1.0), .6, 4.5),
                                            ((4.6, 1.6, 2.6), 200, (.62, .84, 1.0), 1.0, 4.0), ((-4.6, 1.4, 2.4), 160, (.70, .88, 1.0), 1.0, 4.0),
                                            ((.6, -4.5, -3.0), 45, (1.0, .66, .30), 2.5, 1.0)):
        o = rig._area(at_, energy, colour, 1.0)
        o.data.shape, o.data.size, o.data.size_y = 'RECTANGLE', wide, tall
        o.light_linking.receiver_collection = lit


CHURN = [(23, -36), (27.4, -35), (28.6, -32), (28.4, -14), (28.2, 6), (27.4, 14), (23.4, 22), (17.4, 28), (15.4, 31.5), (15.2, 37), (18.6, 41), (19.6, 42.6)]


def churn_body(material):
    pts = spline([(r, 0, h) for r, h in CHURN], 130)
    # where bare tin shows: on the shoulder, under it, and beside the foot
    dents = [(math.radians(-142), 20, 7, 3.8), (math.radians(-94), 20.5, 5.5, 3.2), (math.radians(-128), -26, 6.5, 3.6), (math.radians(-76), -25.5, 5.5, 3.2),
             (math.radians(-122), 8.6, 5, 2.6)]

    def side(u, v):
        p = pts[min(129, int(round(u * 129)))]
        a, r, h = v * TAU, p.x, p.z
        for da, dh, w, deep in dents:
            gap = (a - da + PI) % TAU - PI
            d = math.hypot(gap * 28, h - dh) / w
            if d < 1:
                r -= deep * (1 - d * d) ** 2
        r += .12 * math.sin(a * 7 + h * .3)
        return (r * math.cos(a), r * math.sin(a), h), None
    return surface(130, 180, side, material)


def milk():
    return mat('#EEE4D0', rough=.14, coat=1.0, emit='#FFEFD4', strength=.10)


def milkchurn_head():
    t, gold_, dark = tin(), brass(), metal('#5C5148', .45)
    with head(rot=(12, 0, 18), at=(4, 0, 4)):
        churn_body(t)
        # brass hoops, and a painted band
        for h, r in ((-31, 28.8), (13.5, 28.2)):
            torus(r, 2.1, gold_, at=(0, 0, h))
        blue = L.worked('#0A5A5C', '#14988E', '#34CDB8', rough=.26, coat=.8, edge='#A9B4B6', wear=.55, strength=.05)
        lathe([(28.55, -21), (29.3, -20.2), (29.3, 3.2), (28.55, 4)], blue, sides=90)
        torus(17.6, 1.7, gold_, at=(0, 0, 30.6))
        # full to the brim: seen when the lid hops
        lathe([(16, 38), (17.6, 40.4), (12, 41.6), (.1, 42)], milk(), sides=72)
        # ears to carry it by
        for s, y in ((1, 4), (-1, 6)):
            tube([(s * 26, y, 11), (s * 34, y, 14), (s * 36, y, 24), (s * 28, y, 31), (s * 16, y, 31)], 2.7, t)
            ball(4.0, t, at=(s * 26.4, y, 10.6), scale=(.7, 1, 1.2))
        # maker's badge: a drop of milk on brass
        with placed(at=(0, -29.4, -8.4)):
            torus(9.4, 1.6, gold_, rot=(90, 0, 0))
            cyl(9.2, 2.4, gold_, rot=(90, 0, 0), bevel=.6)
            drop = [(4.3 * math.sin(TAU * i / 40) * (math.sin(TAU * i / 80) ** 1.3), -.8 + 5.6 * math.cos(TAU * i / 40)) for i in range(40)]
            plate(drop, 2.4, milk(), at=(0, -2, 0), bevel=.9)
        # what ran over: tongues of different length, melted into one thick rim
        prof = [p for p in spline([(r, 0, h) for r, h in CHURN], 130)][::-1]
        wet = [torus(18.2, 2.7, milk(), at=(0, 0, 38.6))]
        for deg, ln, w in ((-152, 11, 2.4), (-128, 30, 3.0), (-104, 15, 2.5), (-80, 40, 3.3), (-56, 13, 2.4), (-33, 26, 2.9), (-8, 10, 2.3)):
            a = math.radians(deg)
            out_, run, path = Vector((math.cos(a), math.sin(a), 0)), 0, []
            for p, q in zip(prof, prof[1:]):
                run += (q - p).length
                if 2 < run < ln:
                    path.append(tuple(out_ * (q.x + 1.3) + Vector((0, 0, q.z))))
            path = path[::max(1, len(path) // 7)]
            wet.append(loft(path, [w * 1.7, w * 1.35, w * 1.1, w * 1.1, w * 1.25], [2.6, 2.3, 2.3, 2.5, 2.9], milk(), n=40, sides=18, normal=tuple(out_)))
            wet.append(ball(w * 1.42, milk(), at=Vector(path[-1]), scale=(.9, .9, 1.15), detail=4))
        fuse(wet, milk(), voxel=.55, rounds=9)
        # the striking boss, turned from ash with a brass tyre
        with placed(at=(-28, 0, -9)):
            bar(-3, 13, 14, dark, bevel=1.4)
            along_x(lathe([(14, -20), (17.4, -19), (18.4, -16.6), (18.4, -8), (16, -5)], ash('x'), sides=72))
            torus(18.2, 1.8, gold_, at=(-9.4, 0, 0), rot=(0, 90, 0))
            for i in range(8):
                ball(1.3, metal('#FFE08A', .2), at=(-9.4, 19.6 * math.cos(TAU * i / 8 + .3), 19.6 * math.sin(TAU * i / 8 + .3)), detail=3)
        cyl(11, 9, dark, at=(-4, 0, -38), bevel=1.6)
        torus(11.4, 1.6, gold_, at=(-4, 0, -42))
    tin_lights()


def milkchurn_lid():
    gold_, dark = brass(.2), metal('#7A4410', .4)
    with head(rot=(12, 0, 18), at=(4, 0, 4)):
        lathe([(19.6, 41.6), (21.2, 42.2), (21.8, 44), (21.2, 45.8), (18, 47), (13, 50.4), (8, 52.4), (4.4, 53.2), (.1, 53.4)], gold_, sides=80)
        torus(15.6, .9, dark, at=(0, 0, 48.6))
        cyl(3.6, 4, gold_, at=(0, 0, 54.4), bevel=1)
        torus(6.2, 2.1, gold_, at=(0, 0, 61), rot=(90, 0, -18))


def milkchurn_haft():
    gold_ = brass()
    haft(ash('z', 1.2), leather('#8A4A22'), leather('#F0D8A8'), gold_)
    torus(6.0, 1.2, gold_, at=(0, 0, z(-40)))
    lathe([(5.2, z(4)), (8.2, z(8)), (9.4, z(13)), (8.0, z(18)), (3, z(21))], ash('z', 1.2))
    torus(9.5, 1.0, gold_, at=(0, 0, z(12.8)))


# ====================================================================== the catalogue
# order = as drawn from back to front; loose parts are placed by the game
SKINS = {
    'geodeturtle': dict(parts=['haft', 'hind', 'fore', 'head', 'lit0', 'lit1', 'lit2', 'face', 'lids', 'shard'], bloom=.2, loose=['shard'],
                        still=['haft', 'hind', 'fore', 'head', 'face'], bare=['lit0', 'lit1', 'lit2']),
    'icebear': dict(parts=['haft', 'head', 'bear', 'paw', 'scarf', 'face', 'roar', 'shard'], bloom=.16, loose=['shard'],
                    still=['haft', 'head', 'bear', 'paw', 'scarf', 'face']),
    'yarnball': dict(parts=['haft', 'head', 'ball'], loose=['ball'], still=['haft', 'head']),
    'milkchurn': dict(parts=['haft', 'head', 'lid'], still=['haft', 'head', 'lid']),
}


def raw(skin, part):
    return os.path.join(RAW, f'{skin}_{part}.png')


def render_part(skin, part, samples, ppu):
    t = time.time()
    sc = scene(samples)
    sc.cycles.use_adaptive_sampling, sc.cycles.adaptive_threshold = True, .04
    globals()[f'{skin}_{part}']()
    sc.render.resolution_x = sc.render.resolution_y = int(SPAN * ppu)
    os.makedirs(RAW, exist_ok=True)
    sc.render.filepath = raw(skin, part)
    bpy.ops.render.render(write_still=True)
    print('RENDERED', skin, part, round(time.time() - t, 1), flush=True)


def finished(skin, part):
    """Baked glow and the warm keyline, whatever the size of the render."""
    img = Image.open(raw(skin, part)).convert('RGBA')
    if part in SKINS[skin].get('bare', ()):
        return img
    if SKINS[skin].get('bloom'):
        img = L.bloom(img, SKINS[skin]['bloom'], radius=.015, threshold=196)
    px = max(3, int(img.width / SPAN * .62 * 2) | 1)
    grown = img.getchannel('A').point(lambda v: 255 if v > 150 else 0).filter(ImageFilter.MaxFilter(px)).filter(ImageFilter.GaussianBlur(.8))
    base = Image.new('RGBA', img.size, (42, 19, 12, 0))
    base.putalpha(grown.point(lambda v: int(v * .92)))
    base.alpha_composite(img)
    return base


def still_of(skin):
    imgs = [finished(skin, p) for p in SKINS[skin]['still']]
    out = Image.new('RGBA', imgs[0].size, (0, 0, 0, 0))
    for i in imgs:
        out.alpha_composite(i)
    return out


def main():
    args, samples, ppu, export_, sheet_, names = sys.argv[1:], 24, 4.2, True, None, []
    while args:
        a = args.pop(0)
        if a == '--samples':
            samples = int(args.pop(0))
        elif a == '--ppu':
            ppu = float(args.pop(0))
        elif a == '--no-export':
            export_ = False
        elif a == '--export-only':
            samples = 0
        elif a == '--sheet':
            sheet_ = args.pop(0)
        else:
            names.append(a)
    for n in names or list(SKINS):
        skin, _, part = n.partition(':')
        for p in ([part] if part else SKINS[skin]['parts']):
            if samples:
                render_part(skin, p, samples, ppu)
    skins = list(dict.fromkeys(n.partition(':')[0] for n in names or SKINS))
    for skin in skins:
        spec = SKINS[skin]
        if export_ and all(os.path.exists(raw(skin, p)) for p in spec['parts']):
            S.export(skin, {p: finished(skin, p) for p in spec['parts']}, still=still_of(skin), loose=spec.get('loose', ()), quality=spec.get('quality', 80))
    if sheet_:
        cell = Image.new('RGB', (560 * len(skins), 560), (92, 47, 23))
        for i, skin in enumerate(skins):
            if all(os.path.exists(raw(skin, p)) for p in SKINS[skin]['still']):
                im = still_of(skin).resize((560, 560), Image.LANCZOS)
                cell.paste(im, (560 * i, 0), im)
        cell.save(sheet_)


if __name__ == '__main__':
    main()
