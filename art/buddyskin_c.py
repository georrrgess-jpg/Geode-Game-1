"""Buddy skins of team dress-c: whole new looks on the rigs of buddies that exist (joints, tip and foot line stay).

Built on buddies2.py. Boxes and joints go to src/buddy/skins/_boxesC.ts.

    python art/buddyskin_c.py look <id> [pixels to a unit]     the whole figure, quick
    python art/buddyskin_c.py parts <id> [part ...|rest]       finals
    python art/buddyskin_c.py extras <id> [name ...]           lights, trick and scene pictures
    python art/buddyskin_c.py still <id>
    python art/buddyskin_c.py boxes
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector, noise  # noqa: E402
from PIL import Image, ImageFilter  # noqa: E402

import buddies2 as B  # noqa: E402
import buddies4b as F  # noqa: E402
import buddies_run  # noqa: E402
import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import skins_lib as K  # noqa: E402
from buddies2 import Face, brass, enamel, limb, soft, start, star_points  # noqa: E402
from hammers_lib import (U, ball, box, crystal, cyl, extrude, gear, glow, lathe, rivet, set_gem,  # noqa: E402
                         smooth_lathe, torus, tube, worked)

B.PX = 5.2
plain_save = B.save
QUALITY = {'sun': 58, 'tailsL': 76, 'tailsR': 76}   # 230 KB a skin: the broad soft pieces pay for the faces


def save(img, name, quality=82):
    os.makedirs(os.path.join(B.SCRATCH, 'master'), exist_ok=True)
    img.save(os.path.join(B.SCRATCH, 'master', name.split('/')[-1] + '.png'))
    return plain_save(img, name, QUALITY.get(name.split('_')[-1], quality))


B.save = save


# ---------------------------------------------------------------- tools
def ease(a, b, x):
    k = max(0.0, min(1.0, (x - a) / (b - a)))
    return k * k * (3 - 2 * k)


def tones(stops, u):
    """A colour between (place, hex) stops, linear."""
    if u <= stops[0][0]:
        return K.lin(stops[0][1])
    for (a, ca), (b, cb) in zip(stops, stops[1:]):
        if u <= b:
            return mix(K.lin(ca), K.lin(cb), (u - a) / (b - a))
    return K.lin(stops[-1][1])


def mix(a, b, k):
    k = max(0.0, min(1.0, k))
    return tuple(a[i] + (b[i] - a[i]) * k for i in range(3)) + (1.0,)


def sculpt(make, mat, colour, voxel=1.0, relax=6, ruffle=0.0, comb=(1, 1, 0.22)):
    """Melts what `make` builds into one skin without seams and paints it by place: colour(point in units, normal).
    ruffle raises soft tufts on it, long along the axis where comb is small."""
    objs = [o for o in L.collect(make) if o.type in ('MESH', 'CURVE')]
    deps = bpy.context.evaluated_depsgraph_get()
    bpy.context.view_layer.update()
    deps.update()
    bm = bmesh.new()
    for o in objs:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(deps))
        me.transform(o.matrix_world)
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    for o in objs:
        bpy.data.objects.remove(o)
    me = bpy.data.meshes.new('sculpt')
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new('sculpt', me)
    L.link(obj)
    r = obj.modifiers.new('r', 'REMESH')
    r.mode, r.voxel_size, r.use_smooth_shade = 'VOXEL', voxel * U, True
    s = obj.modifiers.new('s', 'SMOOTH')
    s.factor, s.iterations = 0.5, relax
    deps = bpy.context.evaluated_depsgraph_get()
    deps.update()
    done = bpy.data.meshes.new_from_object(obj.evaluated_get(deps))
    bpy.data.objects.remove(obj)
    obj = bpy.data.objects.new('sculpt', done)
    L.link(obj)
    if ruffle:
        for v in done.vertices:
            p = v.co / U
            q = Vector((p.x * comb[0], p.y * comb[1], p.z * comb[2])) * 0.42
            v.co += v.normal * U * ruffle * (noise.noise(q) + 0.5 * noise.noise(q * 2.3))
        done.update()
    done.materials.clear()
    done.materials.append(mat)
    tint(obj, colour)
    done.polygons.foreach_set('use_smooth', [True] * len(done.polygons))
    return obj


def tint(obj, colour):
    me = obj.data
    a = me.color_attributes.get('col') or me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
    for i, v in enumerate(me.vertices):
        a.data[i].color = colour(v.co / U, v.normal)


def pelt(rough=0.5, emit=0.10, rim='#FFF0C0', fibre=0.5, scale=1.0, coat=0.12, vary=0.35, lean=(9, 9, 1.3)):
    """Painted fur: the vertex colour, combed fibres that change its value and its surface, light along the edges."""
    m = rig.material('pelt', '#888888', rough=rough, coat=coat)
    n, l, p = L._nodes(m)
    at = n.new('ShaderNodeAttribute')
    at.attribute_name = 'col'
    tex = n.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = 2.2 * scale
    tex.inputs['Detail'].default_value = 5
    tex.inputs['Distortion'].default_value = 0.35
    l.new(L._coords(n, l, lean), tex.inputs['Vector'])
    val = n.new('ShaderNodeMapRange')
    val.inputs['From Min'].default_value, val.inputs['From Max'].default_value = 0.3, 0.7
    val.inputs['To Min'].default_value, val.inputs['To Max'].default_value = 1 - vary, 1 + vary * 0.55
    l.new(tex.outputs['Fac'], val.inputs['Value'])
    mul = n.new('ShaderNodeVectorMath')
    mul.operation = 'SCALE'
    l.new(at.outputs['Color'], mul.inputs[0])
    l.new(val.outputs['Result'], mul.inputs['Scale'])
    base = mul.outputs[0]
    ao = n.new('ShaderNodeAmbientOcclusion')
    ao.samples = 4
    ao.inputs['Distance'].default_value = 5 * U
    deep = n.new('ShaderNodeMix')
    deep.data_type = 'RGBA'
    deep.blend_type = 'MULTIPLY'
    deep.inputs['Factor'].default_value = 1.0
    l.new(base, deep.inputs['A'])
    l.new(L._ramp(n, l, ao.outputs['AO'], (0.25, '#7A4438'), (0.85, '#FFFFFF')), deep.inputs['B'])
    base = deep.outputs['Result']
    l.new(base, p.inputs['Base Color'])
    lw = n.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.3
    pw = n.new('ShaderNodeMath')
    pw.operation = 'POWER'
    pw.inputs[1].default_value = 2.4
    l.new(lw.outputs['Facing'], pw.inputs[0])
    edge = n.new('ShaderNodeMix')
    edge.data_type = 'RGBA'
    l.new(pw.outputs[0], edge.inputs['Factor'])
    l.new(base, edge.inputs['A'])
    edge.inputs['B'].default_value = K.lin(rim)
    l.new(edge.outputs['Result'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = emit
    b = n.new('ShaderNodeBump')
    b.inputs['Strength'].default_value = fibre
    b.inputs['Distance'].default_value = 0.05
    l.new(tex.outputs['Fac'], b.inputs['Height'])
    l.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def lock(path, w, mat, stops, thick=0.55, n=22, shape=(0.45, 1.0, 0.86, 0.5, 0.03), power=1.25, sides=14, normal=(0, -1, 0)):
    """One lick of hair or fire: a keeled ribbon that swells and runs out into a point, coloured along its length."""
    o = K.loft(path, [w * k for k in shape], [w * thick * k for k in shape], mat, n=n, sides=sides, power=power, normal=normal,
               colors=['#FFFFFF'] * 5)
    me = o.data
    a = me.color_attributes['col']
    for i in range(len(me.vertices)):
        a.data[i].color = tones(stops, (i // sides) / (n - 1))
    return o


def on(obj, x, z, lift=0.0, back=60):
    """Where a line of sight from the front meets this sculpt."""
    ok, p, nr, _ = obj.ray_cast(Vector((x, -back, z)) * U, Vector((0, 1, 0)))
    if not ok:
        return None
    q = p / U + nr * lift
    return (q.x, q.y, q.z), nr


def draped(obj, points, lift=0.4, n=10):
    """A closed line in XZ laid over a sculpt, for rims."""
    out = []
    m = len(points)
    for i in range(m):
        a, b = points[i], points[(i + 1) % m]
        for k in range(n):
            x, z = a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n
            hit = on(obj, x, z, lift)
            if hit:
                out.append(hit[0])
    return out


def inside(points, x, z):
    c = False
    j = len(points) - 1
    for i in range(len(points)):
        (xi, zi), (xj, zj) = points[i], points[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi:
            c = not c
        j = i
    return c


def shell(obj, points, mat, lift=0.55):
    """A thin plate cut out of a sculpt's own front, for masks. Its ragged edge belongs under a rim."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.normal_update()
    bad = [f for f in bm.faces if f.normal.y > 0.12 or not inside(points, f.calc_center_median().x / U, f.calc_center_median().z / U)]
    bmesh.ops.delete(bm, geom=bad, context='FACES')
    for v in bm.verts:
        v.co += v.normal * lift * U
    me = bpy.data.meshes.new('shell')
    bm.to_mesh(me)
    bm.free()
    me.materials.clear()
    me.materials.append(mat)
    o = bpy.data.objects.new('shell', me)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return L.link(o) or o


def engraved(rough=0.2, scale=1.0, tone=('#6A3606', '#EFA526', '#FFD766', '#FFF6CC')):
    """Gold with a cast body, fine chasing and a dark patina in the grooves."""
    return worked(*tone, metal=1, rough=rough, coat=0.45, relief='fine', strength=0.22, scale=scale, wear=1.0, dirt=0.85, reach=3.4)


# ---------------------------------------------------------------- solarfox: day and night in one small fox
HOT = [(0, '#7A0E0A'), (0.2, '#C8280A'), (0.45, '#F96A0C'), (0.72, '#FFAE1E'), (0.9, '#FFE070'), (1, '#FFFBE0')]
MASK = [(0, 1.4), (3.8, -3.8), (9.5, -7.0), (15.5, -6), (20.4, -1.2), (25.5, 1.6), (21.6, 5.2), (24.6, 11.4), (18.8, 11.8), (19, 18.4), (13, 15.6),
        (9.6, 20.6), (5.8, 15.4), (0, 23.4)]


def fox_paint(p, nr, low=-3.0):
    """Head: cream below, a warm gold brow, fire in between."""
    cream, gold, fire, deep = K.lin('#FFF3D6'), K.lin('#FFB52E'), K.lin('#FF7A10'), K.lin('#E24A08')
    c = mix(deep, fire, ease(18, 2, p.y))
    c = mix(c, gold, ease(6, 16, p.z) * 0.75)
    edge = low + 1.4 * math.sin(p.x * 0.9) - 0.10 * abs(p.x)
    return mix(cream, c, ease(edge - 1.6, edge + 1.6, p.z))


def cap(x, y, z, rx, ry, rz, down, mat, tilt=0):
    """The upper lid: the top of a ball down to an angle from its pole."""
    def fn(u, v):
        a, b = math.radians(down) * u, math.tau * v
        return (rx * math.sin(a) * math.cos(b), ry * math.sin(a) * math.sin(b), rz * math.cos(a)), None
    o = K.surface(14, 36, fn, mat, caps=False)
    return L.place(o, (x, y, z), (0, tilt, 0))


def solar_eye(fc, x, y, z, rx, rz, side):
    """An eclipse in each eye: a black pupil with the sun standing round it."""
    ball(1, fc.ink, at=(x, y + 1.4, z), scale=(rx + 0.6, 4, rz + 0.7), rot=(0, side * 8, 0))
    ball(1, rig.material('w', '#FFF7E2', rough=0.08, coat=1.0, emit='#FFE9B8', emit_strength=0.34), at=(x, y + 0.4, z), scale=(rx, 4, rz), rot=(0, side * 8, 0))
    px = x + 0.7
    iris = K.fresnel('#FFC22E', '#C83C04', emit=0.55, rough=0.06, metal_=0.0, blend=0.6, mid='#FF8A10')
    ball(1, iris, at=(px, y - 1.9, z - 0.3), scale=(rx * 0.88, 2.6, rz * 0.88))
    torus(1, 0.10, glow('#FFF0A0', 1.5), at=(px, y - 3.5, z - 0.3), rot=(90, 0, 0), scale=(rx * 0.61, rz * 0.65, 4))
    ball(1, rig.material('pupil', '#140608', rough=0.05, coat=1), at=(px, y - 3.3, z - 0.3), scale=(rx * 0.6, 1.9, rz * 0.64))
    ball(rx * 0.29, fc.spark, at=(px - rx * 0.30, y - 5.7, z + rz * 0.30), detail=3)
    ball(rx * 0.14, fc.spark, at=(px + rx * 0.30, y - 5.4, z - rz * 0.36), detail=3)
    # a soft lid of night over the top of it: calm, a little proud
    lidm = rig.material('lidn', '#1C1626', rough=0.16, coat=1.0)
    cap(x, y + 0.2, z, rx + 1.3, 6.4, rz + 1.4, 52, lidm, side * 12)
    tube([(x - side * rx * 0.92, y - 2.4, z + rz * 0.60), (x - side * rx * 0.35, y - 5.2, z + rz * 0.74), (x + side * rx * 0.45, y - 5.0, z + rz * 0.62), (x + side * rx * 1.05, y - 2.2, z + rz * 0.36), (x + side * rx * 1.75, y + 1.0, z + rz * 0.66)],
         0.95, glow('#FFB42E', 0.9), radii=[0.3, 0.9, 1.0, 0.9, 0.2])


def fox_skull(mat, awake=True):
    def form():
        ball(1, mat, at=(0, 0, 4.5), scale=(20.5, 17.5, 16.5))
        for s in (-1, 1):
            ball(1, mat, at=(s * 12.5, -5, -4.4), scale=(10.5, 9.5, 8.2))
            for x, z, dx, dz, w in ((17, 0, 15, 3, 5.4), (16, -5, 15, -4, 5.4), (12, -9, 11, -8, 4.8)):
                K.loft([(s * x * 0.8, -4, z), (s * (x + dx * 0.55), -3.4, z + dz * 0.3), (s * (x + dx), -2, z + dz)], [w, w * 0.8, 0.5], [w * 0.8, w * 0.6, 0.5], mat, n=14, sides=12)
        K.loft([(0, -8, -6), (0, -20, -7), (0, -29.5, -8)], [11.5, 8.4, 5.0], [8.8, 6.4, 4.2], mat, n=16, sides=20, normal=(0, 0, 1))
        for s in (-1, 1):
            ball(1, mat, at=(s * 4.0, -26, -10), scale=(5.4, 5.2, 4.4))
        # a tuft on the brow
        for x, dz, w in ((0, 9, 3.2), (-4, 6.4, 2.8), (4, 6, 2.8)):
            K.loft([(x, -4, 17), (x * 1.5, -7, 21), (x * 2.1 + 1.4, -8.5, 18 + dz)], [w, w * 0.8, 0.4], [w, w * 0.7, 0.4], mat, n=10, sides=10)
    return sculpt(form, mat, fox_paint, voxel=0.7, relax=5, ruffle=0.5)


def fox_front(fc, pel, gold, awake=True):
    skull = fox_skull(pel)
    night = worked('#07060E', '#17131F', '#2C2436', '#7A6A90', rough=0.13, coat=1.0, relief='fine', strength=0.05, wear=0.4, dirt=0.3, reach=2)
    line = MASK + [(-x, z) for x, z in reversed(MASK[1:-1])]
    fc.open(lambda: None)
    shell(skull, line, night, 0.55)
    rim = draped(skull, line, 0.75, 9)
    fc.above(lambda: tube(rim, 0.8, gold, closed=True, res=4))
    # the sun behind the moon, on her brow
    e = on(skull, 0, 13.6, 1.4)[0]
    disc = glow('#FFD04A', 2.2)
    for i in range(12):
        a = math.tau * i / 12
        k = 7.2 if i % 2 == 0 else 5.6
        cone = [(math.cos(a - 0.16) * 3.9, math.sin(a - 0.16) * 3.9), (math.cos(a) * k, math.sin(a) * k), (math.cos(a + 0.16) * 3.9, math.sin(a + 0.16) * 3.9)]
        extrude(cone, 1.1, gold, at=(e[0], e[1] - 0.4, e[2]), rot=(-24, 0, 0), bevel=0.2)
    torus(3.7, 0.75, disc, at=(e[0], e[1] - 0.9, e[2]), rot=(66, 0, 0))
    ball(1, fc.ink, at=(e[0], e[1] - 0.7, e[2]), scale=(3.4, 1.9, 3.4), rot=(-24, 0, 0))
    # nose, smile, whisker dots
    ball(1, fc.ink, at=(0, -33.4, -5.4), scale=(4.2, 2.8, 2.9), detail=5)
    ball(0.9, fc.spark, at=(-1.4, -36.0, -4.2), scale=(1.3, 0.6, 0.8), detail=3)
    tube([(-11.4, -22.4, -5.6), (-9.0, -27.0, -9.4), (-4.6, -31.6, -12.0), (0, -33.0, -10.2), (4.6, -31.6, -12.0), (9.0, -27.0, -9.4), (11.4, -22.4, -5.6)], 0.78, fc.ink, radii=[0.4, 0.9, 1, 0.9, 1, 0.9, 0.4])
    for s in (-1, 1):
        for i, (x, z) in enumerate(((5.6, -8.6), (7.6, -9.6), (6.2, -11.4))):
            h = on(skull, s * x, z, 0.1)
            if h:
                ball(0.55, fc.ink, at=h[0], detail=2)
        h = on(skull, s * 17.4, -9.6, 0.0)[0]
        ball(1, fc.blush, at=h, scale=(3.4, 1.0, 1.9), rot=(0, 0, s * 26), detail=4)
        if awake:
            solar_eye(fc, s * 11.2, -15.4, 4.0, 7.3, 9.4, s) if False else fc.open(lambda s=s: solar_eye(fc, s * 11.2, -15.4, 4.0, 7.3, 9.4, s))
        else:
            lash(fc, s)
    return skull


def lash(fc, s):
    x, y, z, rx = s * 11.2, -20.6, 1.6, 7.3
    tube([(x - rx * 0.95, y + 1.4, z + 1.2), (x, y - 1.0, z - 2.4), (x + rx * 0.95, y + 1.4, z + 1.2)], 1.0, glow('#FFC23A', 1.5), radii=[0.45, 1.1, 0.45])


def solar_ear(s, pel, fire, gold):
    lock([(s * 11, 3, 11), (s * 17, 3, 22), (s * 21, 4, 33), (s * 25, 5, 46)], 11.5, pel, [(0, '#FF7A10'), (0.45, '#FF6408'), (0.66, '#B02A08'), (0.8, '#2A0E12'), (1, '#120810')], thick=0.42, n=34, sides=20, shape=(0.86, 1, 0.78, 0.44, 0.04), power=1.1)
    lock([(s * 12, -2.6, 14), (s * 16.6, -2.4, 22), (s * 20, -1.4, 30), (s * 22.6, 0.6, 38)], 7.0, fire, [(0, '#FFF6CC'), (0.4, '#FFD558'), (0.8, '#FF8A1C'), (1, '#E8500A')], thick=0.3, n=20, shape=(0.8, 1, 0.76, 0.42, 0.03))
    for i, (dx, h, w) in enumerate(((-2.8, 13, 2.6), (1.2, 17, 2.9), (4.6, 12, 2.4))):
        lock([(s * (12 + dx), -5, 11), (s * (13.6 + dx * 1.2), -6, 11 + h * 0.55), (s * (16.4 + dx * 1.3), -4.6, 11 + h)], w, pel, [(0, '#FFF3D6'), (1, '#FFE2A0')], n=12)
    if s > 0:
        torus(3.4, 0.85, gold, at=(27.0, -1.0, 27), rot=(80, 0, 40))
        ball(1.5, rig.gem('dr', '#FFB02A', glow=0.8), at=(27.6, -1.6, 23.0), scale=(1, 1, 1.35), detail=3)
    else:
        for z, k in ((30, 1), (34, 0.86)):
            torus(1, 0.10, gold, at=(s * (8.6 + z * 0.36), 3.6, z), rot=(0, s * 22, 0), scale=(8.6 * k, 4.4 * k, 9))


def plume(path, w, mat, stops, n, seed, reach=1.0, core=0.62):
    """A tail that burns: a body of fire and licks that leave it on both sides, longer towards its middle."""
    rnd = random.Random(seed)
    pts = K.spline(path, 60)
    fr = K.frames(pts)
    lock(path, w, mat, stops, thick=core, n=44, sides=22, shape=(0.34, 0.8, 1.0, 0.94, 0.62, 0.03), power=1.05)
    for i in range(n):
        u = 0.10 + 0.80 * i / (n - 1)
        k = int(u * 59)
        t, s, up = fr[k]
        side = 1 if i % 2 else -1
        wide = w * (0.55 + 0.45 * math.sin(min(1, u * 1.15) * math.pi)) * 0.86
        ln = w * reach * (0.9 + 0.75 * math.sin(u * math.pi)) * rnd.uniform(0.85, 1.2)
        s2 = s * side
        a = pts[k] + s2 * wide * 0.35 - up * rnd.uniform(-1.5, 2.5)
        b = a + s2 * wide * 0.62 + t * ln * 0.42
        c = b + s2 * ln * 0.10 + t * ln * 0.55
        d = c + s2 * ln * 0.34 * rnd.uniform(0.6, 1.3) + t * ln * 0.5
        shift = [(q, h) for q, h in stops]
        at = lambda v, u=u: (v - u * 0.86) / 0.34   # noqa: E731  a lick starts in the colour of its root and runs ahead
        own = [(at(q), h) for q, h in shift]
        lock([tuple(a), tuple(b), tuple(c), tuple(d)], w * rnd.uniform(0.34, 0.46), mat, own, thick=0.6, n=18, normal=(0, -1, 0))
    # bright veins on its face
    for i in range(5):
        u0 = 0.14 + 0.14 * i
        off = rnd.uniform(-0.42, 0.42)
        q = []
        for j in range(5):
            k = min(59, int((u0 + 0.075 * j) * 59))
            t, s, up = fr[k]
            q.append(tuple(pts[k] + s * w * off * (1 - 0.1 * j) - Vector((0, 1, 0)) * w * core * 0.9))
        own = [((v - u0 * 0.86 - 0.12) / 0.3, h) for v, h in stops]
        lock(q, w * 0.24, mat, own, thick=0.5, n=14)


def solarfox():
    f = start(15)
    fc = Face()
    pel = pelt()
    fire = K.vcol(rough=0.3, coat=0.5, emit=0.26, rim='#FFE48A', bump=0.0)
    gold, pale = engraved(), brass(0.12, 0.3)
    ember = rig.gem('sun', '#FF9A1C', glow=1.0)
    sock = lambda p, top: mix(K.lin('#1C1018'), K.lin('#FF7A10'), ease(top - 3, top + 4, p.z + 1.3 * math.sin(p.x * 1.4 + p.y)))  # noqa: E731
    with f.part('sun', (2, 20, 86), flat=True):
        cx, cz = 2, 86
        K.ring_plate(K.circle(30.5, 72), K.circle(23.6, 72), 2.6, gold, at=(cx, 20, cz), bevel=0.8)
        torus(29.4, 0.7, pale, at=(cx, 18.4, cz), rot=(90, 0, 0))
        torus(24.6, 0.9, glow('#FFD04A', 2.4), at=(cx, 18.2, cz), rot=(90, 0, 0))
        for i in range(32):
            a = math.tau * i / 32
            p = (cx + 27.1 * math.cos(a), 18.6, cz + 27.1 * math.sin(a))
            if i % 4 == 0:
                ball(1.9, ember, at=p, scale=(1, 0.6, 1), detail=4)
            else:
                ball(0.8, pale, at=p, detail=2)
        for i in range(16):
            a = math.tau * (i + 0.5) / 16
            r1 = 43 if i % 2 == 0 else 38.5
            bend = 0.13 if i % 2 else 0
            q = [(cx + r * math.cos(a + bend * math.sin(k)), 20, cz + r * math.sin(a + bend * math.sin(k))) for r, k in ((29, 0), (29 + (r1 - 29) * 0.35, 1.6), (29 + (r1 - 29) * 0.7, 4.4), (r1, 5))]
            lock(q, 4.6 if i % 2 == 0 else 3.6, gold if i % 2 == 0 else fire, [(0, '#FF7A10'), (0.5, '#FFB62A'), (1, '#FFF2B0')], thick=0.36, n=12, shape=(1, 0.86, 0.58, 0.32, 0.03))
    with f.part('tailsL', (-8, 14, 12), flat=True):
        plume([(6, 26, 13), (-22, 25, 8), (-39, 25, 22), (-44, 24, 44), (-40, 23, 66), (-48, 22, 86), (-43, 21, 102)], 13.2, fire, HOT, 15, 3)
        plume([(-12, 21, 11), (-34, 20, 9), (-52, 20, 19), (-60, 19, 36), (-57, 18, 50)], 7.4, fire, HOT, 9, 9, 1.05)
    with f.part('tailsR', (10, 14, 12), flat=True):
        plume([(8, 22, 10), (26, 22, 5), (43, 21, 14), (52, 20, 34), (47, 19, 52), (52, 18, 68)], 11.4, fire, HOT, 13, 5)
        plume([(16, 18, 8), (34, 17, 5), (51, 16, 10), (62, 16, 22), (63, 15, 33)], 6.0, fire, HOT, 8, 11, 1.05)
    with f.part('body', (0, 4, 12)):
        def torso():
            K.loft([(0, 10, 5), (0, 8, 20), (0, 3, 38), (1, -1, 57)], [19, 19.5, 14.5, 9], [17, 16, 12.5, 8.6], pel, n=20, sides=24)
            for s in (-1, 1):
                ball(1, pel, at=(s * 15.5, 2, 15), scale=(11.5, 14, 13))
                ball(1, pel, at=(s * 17.4, -13, 4.4), scale=(6.6, 11, 4.6))

        def coat(p, nr):
            c = mix(K.lin('#D8420A'), K.lin('#FF8A16'), ease(4, 34, p.z))
            c = mix(c, K.lin('#FFF0CE'), ease(9.5, 6.5, abs(p.x - 0.5) + 0.8 * math.sin(p.z * 0.8)) * ease(4, -3, p.y))
            return mix(c, sock(p, 5.6), ease(-6, -10, p.y) * ease(12, 9, p.z) * ease(7, 9, abs(p.x)))
        sculpt(torso, pel, coat, voxel=0.8, relax=6, ruffle=0.9)
        for s in (-1, 1):
            for k in (-1, 0, 1):
                ball(1, pel, at=(s * 17.6 + k * 3.9, -22.4 + abs(k) * 1.4, 3.7), scale=(2.5, 3.4, 3.2), detail=4)
                tint(bpy.context.scene.collection.objects[-1], lambda p, nr: K.lin('#20121A'))
            # a sun on each thigh, inlaid
            for i in range(9):
                a = math.radians(-60 + i * 38)
                x, z = s * (21.0 + 5.6 * math.cos(a)), 18 + 6.4 * math.sin(a)
                x2, z2 = s * (21.0 + 8.4 * math.cos(a)), 18 + 9.4 * math.sin(a)
    for s, n in ((-1, 'legL'), (1, 'legR')):
        with f.part(n, (s * 7, -12, 32)):
            def leg(s=s):
                K.loft([(s * 6.6, -9, 38), (s * 7.4, -13, 23), (s * 7.6, -14, 9), (s * 7.8, -15, 4)], [6.4, 5.2, 4.3, 5.2], [6.6, 5.4, 4.6, 5.4], pel, n=16, sides=18)
                ball(1, pel, at=(s * 7.9, -18.6, 4.2), scale=(6.0, 7.6, 4.5))
                for k in (-1, 0, 1):
                    ball(1, pel, at=(s * 7.9 + k * 3.5, -24.4 + abs(k) * 1.4, 3.6), scale=(2.4, 3.0, 3.1), detail=4)
            o = sculpt(leg, pel, lambda p, nr: sock(p, 18), voxel=0.55, relax=3, ruffle=0.35)
            for k in (-0.5, 0.5):
                x = s * 7.9 + k * 3.5
                tube([(x, -26.3, 5.2), (x, -24.6, 7.2)], 0.5, glow('#FF8A1E', 1.4), radii=[1, 0.3])
            lathe([(5.2, -2.6), (6.0, -2.2), (5.6, -1), (5.5, 1), (6.0, 2.2), (5.2, 2.6)], gold, at=(s * 7.6, -13.8, 13))
            for i in range(7):
                a = math.radians(-90 + (i - 3) * 30)
                x, y = s * 7.6 + 5.7 * math.cos(a), -13.8 + 5.7 * math.sin(a)
                extrude([(-1.5, 0), (0, 4.6), (1.5, 0)], 0.9, gold, at=(x, y, 15.2), rot=(0, 0, math.degrees(a) + 90), bevel=0.2)
            ball(1.9, ember, at=(s * 7.6, -19.7, 13), scale=(1, 0.7, 1), detail=4)
    with f.part('neckruff', (1, -4, 58)):
        cream = [(0, '#FF9A1E'), (0.25, '#FFC65A'), (0.6, '#FFF0C6'), (1, '#FFFFF4')]
        rnd = random.Random(6)
        for z, r, l, n_, w in ((46, 13.4, 24, 9, 5.0), (52, 14.2, 22, 9, 5.2), (58, 12.6, 17, 8, 4.6), (62, 10.4, 12, 7, 4.0)):
            for i in range(n_):
                q = -100 + (i + (0.5 if z in (52, 62) else 0)) * 200 / (n_ - 0.5)
                a = math.radians(q)
                ll = l * (0.70 + 0.30 * math.cos(a)) * rnd.uniform(0.9, 1.1)
                d = Vector((math.sin(a), -math.cos(a), 0))
                p0 = Vector((1, 0, z)) + d * r * 0.7
                tip = rnd.uniform(-2.4, 2.4)
                lock([tuple(p0), tuple(p0 + d * r * 0.42 - Vector((0, 0, ll * 0.3))), tuple(p0 + d * r * 0.5 - Vector((tip * 0.3, 0, ll * 0.7))), tuple(p0 + d * r * 0.72 - Vector((tip, 0, ll)))],
                     w, pel, cream, thick=0.6, n=16, normal=tuple(d))
    H = dict(at=(2, -6, 68), rot=(4, 0, -3))
    for s, n in ((-1, 'headearL'), (1, 'headearR')):
        with f.part(n, (2 + s * 14, -3, 82)):
            L.group(L.collect(lambda s=s: solar_ear(s, pel, fire, gold)), **H)
    with f.part('head', (2, -2, 56)):
        L.group(L.collect(lambda: fox_front(fc, pel, gold)), **H)
    black = worked('#07060E', '#17131F', '#2C2436', '#7A6A90', rough=0.13, coat=1.0, wear=0.0, dirt=0.0)
    with f.part('lids', (2, -26, 80)):
        def shut():
            for s in (-1, 1):
                ball(1, black, at=(s * 11.2, -16.6, 4), scale=(8.8, 5, 10.9))['over'] = True
                lash(fc, s)
        L.group(L.collect(shut), **H)
    with f.part('grin', (2, -36, 56)):
        L.group(L.collect(lambda: fc.grin(0, -32.0, -14.6, 5.4, 5.0)), **H)
    with f.part('outfit', (0, 0, 54)):
        # a night-blue stole with the day's sun on its clasp
        silk = worked('#0E1540', '#26348E', '#4C62D0', '#A8B8FF', rough=0.4, coat=0.4, relief='fine', strength=0.12, wear=0.3, dirt=0.7)

        def stole():
            torus(1, 0.2, silk, at=(1, -1, 55), rot=(8, 0, 0), scale=(13.2, 12.6, 14))
            for s in (-1, 1):
                K.loft([(1 + s * 2, -15, 53), (1 + s * 9, -18, 44), (1 + s * 12, -20, 32), (1 + s * 11, -20, 24)], [3, 4.6, 5.2, 5.4], [1.6, 1.5, 1.2, 0.9], silk, n=18)
                K.loft([(1 + s * 11.1, -20.4, 26), (1 + s * 11, -20.4, 24)], [5.7, 5.7], [1.3, 1.3], gold, n=4)
                for x, z in ((9.4, 43), (11.4, 36), (11.8, 30)):
                    extrude(star_points(1.5, 0.6, 4), 0.6, pale, at=(1 + s * x, -20.8, z), bevel=0.1)
            for i in range(12):
                a = math.tau * i / 12
                k = 8.4 if i % 2 == 0 else 6.8
                extrude([(4 * math.cos(a - 0.2), 4 * math.sin(a - 0.2)), (k * math.cos(a), k * math.sin(a)), (4 * math.cos(a + 0.2), 4 * math.sin(a + 0.2))], 1.2, gold, at=(1, -18.4, 50.6), bevel=0.2)
            set_gem(4.4, 4.4, ember, pale, at=(1, -18.8, 50.6), claws=0)
        L.group(L.collect(stole), at=(0.4, -6, -3)).scale = (0.9,) * 3
    f.point('tip', (52, 16, 70), flat=True)
    return f


# ---------------------------------------------------------------- lights and scene pictures
def model(name, make, joint=(0, 0), px=None, line=1.5, quality=80, samples=24, turn=0, at=(0, 0)):
    """A picture of its own, its origin at `at`."""
    px = px or B.PX
    f = start(turn)
    f.root.location = f.flat.location = (0, 0, 0)
    with f.part('x', (0, 0, 0)):
        make()
    B.show(f, 'x')
    img, left, top = B.shoot(f.parts['x']['objs'], px, samples)
    img = B.keyline(img, line) if line else img
    b = img.getchannel('A').point(lambda v: 255 if v > 6 else 0).getbbox()
    size = B.VIEW * px / 2
    cut = img.crop((b[0] - 2, b[1] - 2, b[2] + 2, b[3] + 2))
    n = B.save(cut, f'buddy/{name}', quality)
    B.note(name, [round(at[0] + (left + b[0] - 2 - size) / px, 2), round(at[1] + (top + b[1] - 2 - size) / px, 2), round(cut.width / px, 2), round(cut.height / px, 2)], joint)
    print('MODEL', name, cut.size, n, flush=True)


def paint(name, rgba, w, h, joint=(0, 0), at=(0, 0), quality=66):
    img = Image.fromarray(np.clip(rgba, 0, 255).astype('uint8'), 'RGBA')
    B.painted(name, img, [round(at[0] - w / 2, 2), round(at[1] - h / 2, 2), w, h], joint, quality)
    print('PAINT', name, img.size, flush=True)


def grid(n, m=None):
    m = m or n
    y, x = np.mgrid[0:m, 0:n]
    return (x + 0.5) / n * 2 - 1, (y + 0.5) / m * 2 - 1


def rgb(c):
    return np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float)


def blend(stops, u):
    """numpy: colours along (place, hex) stops."""
    xs = [a for a, _ in stops]
    cs = np.array([rgb(c) for _, c in stops])
    return np.dstack([np.interp(u, xs, cs[:, i]) for i in range(3)])


def solar_extras(only=()):
    want = lambda n: not only or n in only  # noqa: E731
    if want('halo'):
        x, y = grid(200)
        r = np.hypot(x, y)
        a = np.clip(1 - r, 0, 1) ** 1.5 * 200
        paint('solarfox_halo', np.dstack([blend([(0, '#FFE69A'), (0.5, '#FFB03C'), (1, '#FF6A14')], r), a]), 124, 124, (2, -88), (2, -88), 50)
    if want('corona'):
        # streamers of a total eclipse: thin rays of many lengths out of a bright ring, darkness in the middle
        n = 440
        x, y = grid(n)
        r, th = np.hypot(x, y), np.arctan2(y, x)
        rnd = np.random.RandomState(5)
        ray = np.zeros_like(r)
        for k, w in ((3, 0.30), (5, 0.26), (9, 0.24), (17, 0.18), (31, 0.14), (53, 0.10)):
            ray += w * np.sin(k * th + rnd.uniform(0, 6.3) + 0.9 * np.sin(2 * th + rnd.uniform(0, 6)) + r * rnd.uniform(-1.4, 1.4))
        ln = 0.34 + 0.24 * np.clip(ray + 0.45, 0, 1.4)
        out = np.clip((r - 0.40) / ln, 0, 1)
        a = np.where(r < 0.40, 0, (1 - out) ** 1.7) * np.clip((1 - r) / 0.12, 0, 1)
        ring = np.exp(-((r - 0.415) / 0.02) ** 2)
        a = np.maximum(a * 0.95, ring) * np.clip((r - 0.385) / 0.02, 0, 1)
        paint('solarfox_corona', np.dstack([blend([(0, '#FFFFFF'), (0.12, '#FFF3C0'), (0.4, '#FFC04A'), (0.75, '#FF7A20'), (1, '#E23A10')], out), a * 255]), 200, 200, quality=44)
    if want('dawn'):
        # half a sun on the edge of the rock, its rays in two lengths
        w, h = 420, 230
        y, x = np.mgrid[0:h, 0:w]
        x, y = (x + 0.5 - w / 2) / (w / 2), (h - 14 - y) / (w / 2)
        r, th = np.hypot(x, y), np.arctan2(y, x)
        k = th / math.pi * 15
        saw = np.abs((k % 1) - 0.5) * 2
        long = np.where(np.floor(k) % 2 == 0, 0.98, 0.74)
        body = np.clip((0.40 - r) / 0.02, 0, 1)
        edge = np.clip(1 - (r - 0.44) / (long - 0.44), 0, 1)
        rays = np.clip((edge * 0.86 - saw) / 0.10, 0, 1) * (r > 0.45) * np.clip((r - 0.45) / 0.02, 0, 1)
        glowing = np.clip(1 - r / 0.9, 0, 1) ** 1.6 * 0.6
        a = np.maximum(np.maximum(body, rays), glowing) * np.clip(y / 0.03 + 0.4, 0, 1)
        col = blend([(0, '#FFFDE8'), (0.26, '#FFE98A'), (0.40, '#FFC02E'), (0.6, '#FF8E1C'), (1, '#F2480E')], r)
        paint('solarfox_dawn', np.dstack([col, a * 255]), 84, 46, (0, 0), (0, -20.2), 72)
    if want('disc'):
        n = 330
        x, y = grid(n)
        r = np.hypot(x, y)
        z = np.sqrt(np.clip(1 - r * r, 0, 1))
        g = np.zeros_like(r)
        rnd = np.random.RandomState(2)
        for k in range(26):
            d = rnd.normal(size=3)
            d /= np.linalg.norm(d)
            q = rnd.uniform(9, 34)
            g += np.sin(q * (d[0] * x + d[1] * y + d[2] * z) + rnd.uniform(0, 6) + 2.0 * np.sin(5 * x + k) * np.sin(6 * y + k)) / 26 * 2.6
        u = np.clip(0.62 * r ** 2.2 + 0.30 * g + 0.10, 0, 1)
        col = blend([(0, '#FFFBD8'), (0.25, '#FFE166'), (0.5, '#FFB21E'), (0.78, '#FB6F0E'), (1, '#C42E06')], u)
        paint('solarfox_disc', np.dstack([col, np.clip((0.985 - r) / 0.012, 0, 1) * 255]), 80, 80, quality=58)
    if want('orb'):
        def orb():
            m = K.noisy(K.mat('#FFB02A', rough=0.3, coat=0.6), [(0.3, '#FF5A08'), (0.5, '#FFAE24'), (0.66, '#FFF0A0')], scale=4.2, detail=4, distort=1.6, emit=0.9)
            K.rock(7, 7, 7, m, amp=0.03, freq=2.0, detail=5)
            fire = K.vcol(rough=0.3, coat=0.4, emit=0.7, rim='#FFF6C8')
            for i in range(11):
                a = math.tau * i / 11
                k = 12.6 if i % 2 else 10.8
                q = [(r * math.cos(a + b), 1.0, r * math.sin(a + b)) for r, b in ((5.4, 0), (7.6, 0.05), (9.4, 0.22), (k, 0.52))]
                lock(q, 2.9, fire, [(0, '#FF6A0C'), (0.5, '#FFB02A'), (1, '#FFF4B8')], thick=0.6, n=12, shape=(1, 0.95, 0.7, 0.4, 0.04))
        model('solarfox_orb', orb, (54, -86), at=(54, -86))
    if want('moon'):
        def moon():
            rnd = random.Random(8)
            holes = []
            for _ in range(46):
                d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized()
                holes.append((d, rnd.choice((0.08, 0.1, 0.14, 0.2, 0.28))))
            o = K.rock(39, 39, 39, worked('#0A0A16', '#1C1C30', '#33334E', '#8A88B8', rough=0.75, coat=0.1, relief='pebble', strength=0.3, wear=0.8, dirt=0.6), amp=0.02, detail=7)
            for v in o.data.vertices:
                d = v.co.normalized()
                k = 0
                for c, rr in holes:
                    q = (d - c).length / rr
                    if q < 1.3:
                        k += rr * (-0.10 * (1 - min(1, q) ** 4) + 0.055 * math.exp(-((q - 1) / 0.13) ** 2))
                v.co *= 1 + k * 1.5
        model('solarfox_moon', moon, px=3.7, line=0, quality=74)
    if want('eyes'):
        def eyes():
            fc = Face()

            def both_():
                for s in (-1, 1):
                    solar_eye(fc, s * 11.2, -15.4, 4.0, 7.3, 9.4, s)
            L.group(L.collect(both_), at=(0, 0, 0), rot=(4, 0, -3))
        model('solarfox_eyes', eyes, turn=15, px=4.4)


def fox_lights(who, fig):
    F.fox_glow(who, fig)


CAST = {'solarfox': solarfox}
EXTRAS = {'solarfox': solar_extras}
LIGHTS = {'solarfox': fox_lights}
B.CAST = CAST
B.FACE = {k: 'head' for k in CAST}


# ---------------------------------------------------------------- runs
def squeeze(who, most=228_000):
    """All pictures of a skin again from their masters, as good as the weight allows: soft lights cheap, the face dear."""
    import glob
    import io
    files = sorted(glob.glob(os.path.join(rig.ASSETS, 'buddy', who + '_*.webp')))
    imgs = {}
    for f in files:
        n = os.path.basename(f)[:-5]
        m = os.path.join(B.SCRATCH, 'master', n + '.png')
        imgs[f] = (n.split('_')[1], Image.open(m if os.path.exists(m) else f).convert('RGBA').copy())
    for q in range(84, 40, -3):
        out = {}
        for f, (n, img) in imgs.items():
            off = 8 if n in ('head', 'lids') else 0 if n not in SOFT else -30
            buf = io.BytesIO()
            img.save(buf, 'WEBP', quality=max(30, min(88, q + off)), alpha_quality=80, method=6)
            out[f] = buf.getvalue()
        total = sum(map(len, out.values()))
        if total <= most:
            break
    for f, b in out.items():
        open(f, 'wb').write(b)
    print('SQUEEZED', who, 'quality', q, 'bytes', total, flush=True)


SOFT = {'aura', 'glowL', 'glowR', 'halo', 'corona', 'dawn', 'disc'}


def look(who, px=3.0, *only):
    """The figure as the game lays it together, large and at 60 px on the bench."""
    fig = CAST[who]()
    names = [n for n in fig.parts if n not in B.EXTRA and n != 'outfit' and (not only or n in only)]
    big = B.whole(fig, px, 10, [n for n in fig.parts if n not in names], 1.5)
    out = Image.new('RGBA', (big.width + 170, big.height), '#8A5A3AFF')
    out.alpha_composite(big)
    k = big.getbbox()
    small = big.crop(k)
    for i, h in enumerate((60, 110)):
        t = small.resize((max(1, round(small.width * h / small.height)), h), Image.LANCZOS)
        out.alpha_composite(t, (out.width - t.width - 10, 30 + i * 100))
    os.makedirs(B.SCRATCH, exist_ok=True)
    out.convert('RGB').save(os.path.join(B.SCRATCH, f'look_{who}.png'))


if __name__ == '__main__':
    B.BOXES = os.path.join(rig.ROOT, 'art', 'buddyskin_c.json')
    reset = rig.reset

    def reset_(*a, **kw):
        sc = reset(*a, **kw)
        sc.render.threads = int(os.environ.get('THREADS', '4'))
        sc.cycles.use_adaptive_sampling = True
        sc.cycles.adaptive_threshold = 0.04
        return sc
    rig.reset = reset_
    what, args = sys.argv[1], sys.argv[2:]
    if what == 'look':
        look(args[0], float(args[1]) if len(args) > 1 else 3.0, *args[2:])
    elif what == 'parts':
        plain = B.aura
        B.aura = lambda who, fig: LIGHTS.get(who, plain)(who, fig)
        B.finals(args[0], args[1:], 24)
    elif what == 'extras':
        EXTRAS[args[0]](args[1:])
    elif what == 'squeeze':
        squeeze(args[0])
    elif what == 'still':
        buddies_run.still(args[0])
    elif what == 'boxes':
        buddies_run.boxes('buddyskin_c', '../skins/_boxesC')
