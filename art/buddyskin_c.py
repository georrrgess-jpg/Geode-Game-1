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
from buddies2 import Face, brass, enamel, hide, limb, mitt, soft, start, star_points  # noqa: E402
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


# ---------------------------------------------------------------- stormwing: a thunderbird with the weather in his chest
def feather_mesh(l, w, mat, stops, curl=0.16, thick=0.22, quill=None):
    """One plume along +Z from its root, its back to +Y; to be laid out by `lay_feathers`."""
    o = K.loft([(0, 0, 0), (0, -curl * l * 0.55, l * 0.35), (0, -curl * l * 0.7, l * 0.7), (0, -curl * l * 0.2, l)], [w * 0.5, w, w * 0.92, w * 0.10], [w * thick, w * thick * 1.1, w * thick * 0.8, 0.12], mat,
               n=12, sides=12, power=1.12, colors=['#FFFFFF'] * 4)
    a = o.data.color_attributes['col']
    for i in range(len(o.data.vertices)):
        a.data[i].color = tones(stops, (i // 12) / 11)
    if quill:
        k = tube([(0, -curl * l * 0.55 - w * thick * 1.05, l * 0.3), (0, -curl * l * 0.72 - w * thick * 0.9, l * 0.66), (0, -curl * l * 0.3 - 0.2, l * 0.95)], 0.32, quill, radii=[1.2, 1, 0.3], res=4)
        k.parent = o
    return o


def lay_feathers(meshes, centre, radii, rows, keep, scale=1.0, lift=10, seed=1, tilt=0.0):
    """Plumes in rows over an egg, tips down, each row over the one below. rows = (latitude in degrees, how many round, size)."""
    from mathutils import Matrix
    rnd = random.Random(seed)
    out = []
    c, rad = Vector(centre), Vector(radii)
    for j, (lat, count, size) in enumerate(rows):
        for i in range(count):
            lon = 360 * (i + 0.5 * (j % 2)) / count - 180
            la, lo = math.radians(lat), math.radians(lon)
            p = Vector((math.cos(la) * math.sin(lo), -math.cos(la) * math.cos(lo), math.sin(la)))
            n = Vector((p.x / rad.x, p.y / rad.y, p.z / rad.z)).normalized()
            q = c + Vector((p.x * rad.x, p.y * rad.y, p.z * rad.z))
            if not keep(q, n):
                continue
            down = Vector((0, 0, -1))
            t = (down - n * down.dot(n)).normalized()
            t = (t * math.cos(math.radians(lift)) + n * math.sin(math.radians(lift))).normalized()
            side = t.cross(-n).normalized() * -1
            y = t.cross(side).normalized()
            side = y.cross(t).normalized()
            m = Matrix((side, y, t)).transposed().to_4x4()
            src = meshes(q, rnd) if callable(meshes) else meshes[rnd.randrange(len(meshes))]
            o = src.copy()
            L.link(o)
            o.matrix_world = Matrix.Translation(q * U) @ m @ Matrix.Diagonal((size * scale, size * scale, size * scale * rnd.uniform(0.94, 1.08), 1))
            for kid in src.children:
                k = kid.copy()
                L.link(k)
                k.parent = o
            out.append(o)
    return out


def drop(objs):
    for o in objs:
        for k in list(o.children):
            bpy.data.objects.remove(k)
        bpy.data.objects.remove(o)


BOLT = [(-1.6, 20), (5.4, 21), (2.2, 11.6), (7.2, 12.2), (-3.2, -7), (-0.4, 6.0), (-5.6, 5.2)]


def zigzag(l, w, n=5, lean=0.0, seed=1):
    """A jagged stroke as an outline, thick at its root and sharp at its end."""
    rnd = random.Random(seed)
    left, right = [], []
    for i in range(n + 1):
        u = i / n
        x = (0 if i in (0, n) else (1 if i % 2 else -1) * w * rnd.uniform(0.8, 1.3)) + lean * u * l
        t = w * 0.55 * (1 - u) ** 0.8 + 0.12
        left.append((x - t, l * u))
        right.append((x + t, l * u))
    return left + right[::-1]


def storm_feather(n, cu, pane, vein, dark):
    """A flight feather: a pane of storm-blue glass in a copper frame."""
    out = [(-2.8, -3), (2.8, -3), (5.6, n * 0.26), (8.0, n * 0.62), (6.8, n * 0.84), (1.2, n + 3), (-3.6, n * 0.90), (-6.6, n * 0.66), (-5.4, n * 0.28)]
    out = soft(out, 2)
    o = extrude(out, 2.6, pane, bevel=0.9)
    tint(o, lambda p, nr: tones([(0, '#0B1540'), (0.34, '#14347F'), (0.7, '#2272CC'), (1, '#6FD4F8')], p.z / n + 0.06 * math.sin(p.x * 1.3)))
    tube([(x, -0.2, z) for x, z in out], 1.05, cu, closed=True, res=4)
    tube([(0, -1.8, -1), (0.4, -2.2, n * 0.5), (0.9, -1.8, n * 0.98)], 0.9, cu, radii=[1.5, 1, 0.4])
    for k in (0.24, 0.38, 0.52, 0.66, 0.79):
        for s in (-1, 1):
            w = (6.6 if s > 0 else 5.6) * (0.75 + 0.35 * math.sin(k * math.pi))
            tube([(0.3, -1.9, n * k), (s * w * 0.6, -1.8, n * (k + 0.035)), (s * w, -1.0, n * (k + 0.10))], 0.42, cu, radii=[1.1, 1, 0.7])
    lathe([(0.5, -1.2), (3.4, -1), (3.9, 0.4), (2.4, 1.6), (0.4, 1.9)], cu, at=(0, -1.8, 0), rot=(90, 0, 0))
    del vein, dark


def storm_palette():
    cu = worked('#5A1E0C', '#D9723A', '#FFA870', '#FFE4C8', metal=1.0, rough=0.2, coat=0.45, relief='hammered', strength=0.10, scale=2.2, wear=1.0, dirt=0.85, reach=3.6)
    pale = worked('#8A3A18', '#F2995E', '#FFC89A', '#FFF2E0', metal=1.0, rough=0.13, coat=0.5, wear=0.8, dirt=0.5)
    down = pelt(rough=0.42, emit=0.10, rim='#BFE4FF', fibre=0.45, coat=0.3, vary=0.3)
    pane = K.vcol(rough=0.05, metal_=0.35, coat=1.0, emit=0.26, rim='#C8F4FF')
    spark = glow('#D6FBFF', 2.6)
    return cu, pale, down, pane, spark


def storm_eye(fc, x, y, z, r, cu, pale, spark, side):
    cyl(r + 2.2, 7, cu, at=(x, y + 2.6, z), rot=(90, 0, 0), bevel=1.7)
    fc.above(lambda: torus(r + 0.6, 1.5, pale, at=(x, y - 0.8, z), rot=(90, 0, 0)))
    for i in range(8):
        a = math.tau * (i + 0.5) / 8
        fc.above(lambda a=a: rivet(pale, (x + (r + 2.1) * math.cos(a), y + 0.4, z + (r + 2.1) * math.sin(a)), 0.95))

    # what is seen when it is shut: a dome of blue down, hidden behind the lens
    ball(1, K.fresnel('#1C3F92', '#5FA4E6', emit=0.14, rough=0.38, metal_=0.0, blend=0.4), at=(x, y + 0.2, z), scale=(r * 0.98, 4.0, r * 0.98))

    def lens():
        ball(1, rig.material('w', '#F2FBFF', rough=0.07, coat=1.0, emit='#CFEFFF', emit_strength=0.3), at=(x, y, z), scale=(r, 4.2, r))
        px = x + 0.8
        iris = K.fresnel('#4FF0FF', '#1530A8', emit=0.75, rough=0.05, metal_=0.0, blend=0.55, mid='#2A9CFF')
        ball(1, iris, at=(px, y - 2.0, z), scale=(r * 0.80, 2.9, r * 0.80))
        torus(1, 0.09, spark, at=(px, y - 3.7, z), rot=(90, 0, 0), scale=(r * 0.58, r * 0.58, 4))
        ball(1, rig.material('pupil', '#070A1E', rough=0.05, coat=1), at=(px, y - 3.4, z), scale=(r * 0.54, 2.1, r * 0.57))
        ball(r * 0.24, fc.spark, at=(px - r * 0.27, y - 6.0, z + r * 0.32), detail=3)
        ball(r * 0.11, fc.spark, at=(px + r * 0.28, y - 5.7, z - r * 0.30), detail=3)
    fc.open(lens)


def cloud_form(puffs, mat, low, high, voxel=1.0, stops=((0, '#4A5C9A'), (0.35, '#8FA6D6'), (0.7, '#DCE8FA'), (1, '#FFFFFF'))):
    return sculpt(lambda: [ball(1, mat, at=(x, y, z), scale=(r, r * 0.9, r * 0.86), detail=4) for x, y, z, r in puffs], mat,
                  lambda p, nr: tones(stops, 0.55 * (p.z - low) / (high - low) + 0.45 * (0.5 + 0.5 * nr.z)), voxel=voxel, relax=4)


def stormwing():
    f = start(13)
    fc = Face()
    cu, pale, down, pane, spark = storm_palette()
    navy = [(0, '#0C163C'), (0.45, '#1C3A86'), (0.85, '#3C78CC'), (1, '#8CC6F4')]
    mid = [(0, '#101E4C'), (0.45, '#27509E'), (0.85, '#4E94DE'), (1, '#B4E0FA')]
    mist = [(0, '#5A74AC'), (0.5, '#A8C2E4'), (1, '#F4FAFF')]
    for s, side in ((-1, 'A'), (1, 'B')):
        for i, (a, n) in enumerate(((104, 52), (122, 55), (140, 51), (158, 44))):
            place = dict(at=(s * 23, 8 - i * 1.2, 55), rot=(0, s * a, 0))
            with f.part(f'wing{side}{i + 1}', (s * 23, 6, 55), flat=True):
                g = L.group(L.collect(lambda: storm_feather(n, cu, pane, None, None)), **place)
                g.scale = (s, 1, 1)
            if i < 3:
                with f.part(f'zap{side}{i + 1}', (s * 23, 6, 55), flat=True):
                    def bolt(i=i, n=n, s=s):
                        z = zigzag(n * 0.86, 2.7, 6, 0.02, 11 + i + (s > 0) * 5)
                        extrude(z, 0.8, spark, at=(0, -3.4, n * 0.06), bevel=0.2)
                        rnd = random.Random(i + 7 * (s > 0))
                        for k in (0.34, 0.56, 0.72):
                            q = zigzag(n * 0.2, 1.0, 3, 0, int(k * 100))
                            extrude(q, 0.7, spark, at=(0, -3.3, n * k), rot=(0, rnd.choice((-1, 1)) * 38, 0), bevel=0.15)
                    L.group(L.collect(bolt), **place)
    with f.part('legL', (-9, -2, 16)):
        def shank():
            K.loft([(-9, 0, 22), (-10, -2, 14), (-10, -3, 8.6)], [8.6, 7.4, 4.4], [8.6, 7.4, 4.4], down, n=12)
        sculpt(shank, down, lambda p, nr: tones(navy, 1 - (p.z - 8) / 16), voxel=0.7, relax=3, ruffle=0.9)
        torus(4.8, 1.5, cu, at=(-10, -3, 8.6))
        for a in (-40, 0, 40):
            r = math.radians(a)
            pts = [(-10, -4, 6.4), (-10 + 7 * math.sin(r), -4 - 7 * math.cos(r), 5.0), (-10 + 12.4 * math.sin(r), -4 - 12.4 * math.cos(r), 2.6)]
            tube(pts, 2.9, cu, radii=[1.1, 1.15, 0.85])
            for k in (0.4, 0.66):
                torus(3.1, 0.6, pale, at=(-10 + 12.4 * k * math.sin(r), -4 - 12.4 * k * math.cos(r), 5.8 - 2.6 * k), rot=(72, 0, a))
            K.loft([tuple(Vector(pts[2]) + Vector((0, 0, 0.6))), (-10 + 15.4 * math.sin(r), -4 - 15.4 * math.cos(r), 2.8), (-10 + 17.6 * math.sin(r), -4 - 17.6 * math.cos(r), 0.2)], [2.2, 1.7, 0.2], [2.2, 1.7, 0.2], fc.ink, n=10)
    with f.part('body', (0, 0, 22)):
        ball(1, down, at=(0, 0, 38), scale=(24.5, 22, 25))
        tint(bpy.context.scene.collection.objects[-1], lambda p, nr: K.lin('#0E1A44'))
        small = [feather_mesh(12.5, 5.0, down, st, quill=None) for st in (navy, mid, navy, mid)]
        pal = [feather_mesh(12.5, 5.0, down, mist)]
        rows = [(-58, 12, 0.9), (-40, 16, 0.95), (-23, 18, 1.0), (-7, 19, 1.0), (9, 19, 1.0), (25, 18, 0.95), (42, 15, 0.9), (60, 10, 0.8)]

        def pick(q, rnd):
            return pal[0] if abs(q.x) < 15.5 + 0.20 * (q.z - 38) and q.y < 0 and rnd.random() < 0.93 else small[rnd.randrange(4)]
        lay_feathers(pick, (0, 0, 38), (24.4, 22, 24.6), rows, lambda q, n: q.y < 9 and math.hypot(q.x, (q.z - 36)) > 11.5 or (q.y < 9 and q.y > 0), lift=13, seed=3)
        drop(small + pal)
        # the port hole his weather lives behind
        L.group(L.collect(lambda: (lathe([(10.6, -2.4), (13.4, -2.2), (14.2, 0.2), (13.0, 2.4), (11.0, 2.8), (10.4, 1.4)], cu),
                                   lathe([(0.2, -2.0), (10.8, -2.0), (10.8, -1.4), (0.2, -1.6)], rig.material('deep', '#0A1236', rough=0.25, coat=1, emit='#16307E', emit_strength=0.5)),
                                   [rivet(pale, (12.7 * math.cos(math.tau * i / 10), 12.7 * math.sin(math.tau * i / 10), 2.4), 1.25) for i in range(10)])), at=(0, -24.5, 36), rot=(90, 0, 0))
        for s in (-1, 1):
            # shoulders of beaten copper
            ball(1, cu, at=(s * 22.5, 1, 55), scale=(6.6, 8, 7.4))
            torus(1, 0.12, pale, at=(s * 24.4, -1, 54.6), rot=(0, 90, s * 20), scale=(7.2, 7.6, 8))
            rivet(pale, (s * 26.0, -5.4, 56), 2)
    with f.part('swirl', (0, -27.4, 36), flat=True):
        c = f.root.matrix_world.inverted()
        del c
        a = math.radians(13)
        cx, cy = 24.9 * math.sin(a) * 1.0, -24.9 * math.cos(a)
        fluff = pelt(rough=0.6, emit=0.35, rim='#D8F0FF', fibre=0.2, coat=0.1, vary=0.15)
        cyl(10.4, 0.6, K.fresnel('#0E2468', '#2E9CE8', emit=0.45, rough=0.2, blend=0.3), at=(cx, cy + 1.0, 36), rot=(90, 0, 0), bevel=0.1)
        for arm in range(3):
            q = []
            for i in range(26):
                u = i / 25
                th = arm * math.tau / 3 + 4.4 * u
                rr = 0.8 + 8.4 * u
                q.append((cx + rr * math.cos(th), cy + 0.2 + 0.3 * math.sin(i * 1.9), 36 + rr * math.sin(th)))
            K.loft(q, [0.5, 1.5, 2.1, 2.0, 1.3, 0.1], [0.4, 1.1, 1.5, 1.4, 0.9, 0.1], fluff, n=60, sides=14, colors=['#FFFFFF', '#E4F2FF', '#B4D4F8', '#7FB0EE', '#4C8CE0'],
                   cross=lambda u, a: (1 + 0.16 * math.sin(u * 46), 1 + 0.16 * math.sin(u * 46)))
        ball(1.7, spark, at=(cx, cy - 1.6, 36), detail=4)
        f.swirl = (cx, cy, 36)
    f.parts['swirl']['joint'] = f.see((cx, cy, 36), True)
    with f.part('zapC', (cx, cy, 36), flat=True):
        L.group(L.collect(lambda: [extrude(zigzag(l, 1.9, 4, 0, sd), 0.8, spark, rot=(0, r, 0), bevel=0.2) for l, r, sd in ((9.6, 20, 3), (9.4, 150, 5), (9.2, 262, 8))]), at=(cx, cy - 3.0, 36))
    with f.part('cloud', (0, 0, 58)):
        rnd = random.Random(4)
        puffs = []
        for i in range(17):
            a = math.tau * i / 17
            r = rnd.uniform(6.0, 8.4)
            puffs.append((21 * math.sin(a), -17.5 * math.cos(a) - 1, 56.5 + rnd.uniform(-2.4, 2.4) - 2 * math.cos(a), r))
        cloud_form(puffs, pelt(rough=0.75, emit=0.16, rim='#FFFFFF', fibre=0.12, coat=0.0, vary=0.08, lean=(1, 1, 1)), 46, 66, voxel=0.8)
    with f.part('head', (0, 0, 62)):
        ball(1, down, at=(0, 0, 76), scale=(26.5, 22.5, 19.6))
        tint(bpy.context.scene.collection.objects[-1], lambda p, nr: mix(K.lin('#16296A'), K.lin('#0C163C'), ease(-6, 8, p.y)))
        cap = [feather_mesh(10.5, 4.4, down, st) for st in (navy, mid, mid)]
        lay_feathers(cap, (0, 0, 76), (26.4, 22.4, 19.4), [(-20, 20, 0.85), (-2, 22, 0.95), (14, 22, 1), (30, 20, 1), (46, 16, 1), (62, 11, 0.95), (78, 6, 0.9)], lambda q, n: q.y < 8 and not (q.y < -8 and q.z < 86 and abs(q.x) < 25), lift=15, seed=8)
        drop(cap)
        # the pale mask of an owl, one ring of plumes round each eye
        ring = [feather_mesh(8.6, 3.4, down, mist), feather_mesh(8.6, 3.4, down, [(0, '#48629C'), (0.5, '#8EB0DC'), (1, '#E6F4FF')])]
        for s in (-1, 1):
            for j, (rad, n, k) in enumerate(((14.6, 17, 1.0), (11.6, 14, 0.9))):
                for i in range(n):
                    a = math.tau * (i + 0.5 * j) / n
                    if s * math.cos(a) < -0.72 and abs(math.sin(a)) < 0.6:
                        continue
                    o = ring[(i + j) % 2].copy()
                    L.link(o)
                    o.location = Vector((s * 12.2 + rad * 0.62 * math.cos(a), -17.4 - 1.6 * j + 0.012 * (rad * math.cos(a)) ** 2, 75 + rad * 0.62 * math.sin(a))) * U
                    o.rotation_euler = (math.radians(4), math.pi / 2 - a, 0)
                    o.scale = (k,) * 3
        drop(ring)
        for s in (-1, 1):
            storm_eye(fc, s * 12.2, -23.6, 75, 11.4, cu, pale, spark, s)
            # a brow that means business, and is not very good at it
            fc.above(lambda s=s: lock([(s * 3.0, -28.6, 80.4), (s * 10, -29.4, 87.4), (s * 20, -25.0, 91.2), (s * 30, -15, 97)], 4.0, down, [(0, '#0C163C'), (0.5, '#1C3A86'), (1, '#7FC0F4')], thick=0.62, n=22, shape=(0.42, 0.95, 1.0, 0.7, 0.04)))
            # horns: two strokes of lightning, cast in copper with live edges
            L.group(L.collect(lambda s=s: (extrude([(s * x * 1.12, z * 1.34) for x, z in BOLT], 3.6, cu, bevel=0.9),
                                           extrude([(s * (0.4 + (x - 0.4) * 0.52) * 1.12, 8 + (z - 8) * 0.72 * 1.34) for x, z in BOLT], 4.6, K.fresnel('#1FA8FF', '#D8FBFF', emit=0.55, rough=0.04, metal_=0.1, blend=0.42, mid='#5CE0FF'), bevel=0.7))),
                    at=(s * 17.5, -3, 96), rot=(-6, s * 24, 0))
            for k, (dx, l, lean) in enumerate(((-5.5, 15, 8), (5.4, 14, 44))):
                a = math.radians(lean)
                bx = s * (15.5 + dx)
                lock([(bx, -6, 88), (bx + s * l * 0.5 * math.sin(a), -6, 88 + l * 0.55), (bx + s * l * math.sin(a) + s * 2, -3, 88 + l)], 4.4, down, navy, thick=0.5, n=14)
        L.group(L.collect(lambda: (K.loft([(0, 4, 9), (0, -5.4, 5), (0, -8.6, -2), (0, -5.0, -10.5)], [4.2, 6.2, 4.6, 0.4], [3.6, 5.4, 4.4, 0.4], pale, power=1.15),
                                   [ball(1, fc.ink, at=(s * 3.2, -6.4, 4.6), scale=(1.1, 0.8, 0.7), rot=(0, s * 30, 0), detail=3) for s in (-1, 1)])), at=(0, -24, 68))
        for x in (-23, 24):
            ball(1, fc.blush, at=(x, -18.0, 63.8), scale=(3.2, 1.6, 2.0))
    with f.part('lids', (0, -24, 88)):
        skin = K.fresnel('#1C3A86', '#4E94DE', emit=0.12, rough=0.4, metal_=0.0)
        for s in (-1, 1):
            ball(1, skin, at=(s * 12.2, -24.6, 75), scale=(11.8, 5, 11.8))['over'] = True
            x, y, z, rx = s * 12.2, -28.8, 72.6, 8.4
            tube([(x - rx * 0.95, y + 1.4, z + 1.4), (x, y - 1.0, z - 2.6), (x + rx * 0.95, y + 1.4, z + 1.4)], 1.1, glow('#9CF4FF', 1.6), radii=[0.45, 1.1, 0.45])
    with f.part('grin', (0, -28, 62)):
        ball(1, fc.ink, at=(0, -26, 57.8), scale=(5.4, 3, 4.8))
        ball(1, fc.tongue, at=(0, -28.2, 56.8), scale=(3.4, 1.6, 2.7))
        L.group(L.collect(lambda: K.loft([(-5.0, 0, 1), (-3.2, -2, -3.8), (0, -3, -5.4), (3.2, -2, -3.8), (5.0, 0, 1)], [0.7, 1.5, 1.9, 1.5, 0.7], [1, 1.4, 1.6, 1.4, 1], pale)), at=(0, -27, 57.0))
    with f.part('legR', (10, -4, 17)):
        def thigh():
            K.loft([(8.6, -1, 16.5), (17, -7, 12), (24.5, -11, 10.8)], [9.0, 7.6, 4.4], [9.0, 7.6, 4.4], down, n=14)
        sculpt(thigh, down, lambda p, nr: tones(navy, (p.x - 4) / 20), voxel=0.7, relax=3, ruffle=0.9, comb=(0.22, 1, 1))
        torus(4.8, 1.6, cu, at=(24, -11, 10.6), rot=(0, 80, -20))
        tube([(24, -11, 10.6), (31, -15, 12.6), (39, -18, 20)], 3.0, cu)
        for x, y, z, r in ((27.6, -13, 11.4, 60), (34.6, -16.4, 15.6, 45), (36.8, -17.2, 18, 45)):
            torus(3.2, 0.7, pale, at=(x, y, z), rot=(0, r, -20))
        ball(3.8, pale, at=(31, -15, 12.6), detail=4)
    ang = 50
    ax, ay, az = 42, -21, 22

    def rod():
        lathe([(0.5, -17), (3.4, -16.6), (4.4, -14), (3.0, -11), (3.0, 6), (4.4, 7.4), (4.8, 10), (3.0, 12), (0.4, 12.4)], cu)
        for i in range(9):
            torus(3.3, 0.85, pale if i % 2 else cu, at=(0, 0, -9 + i * 1.75))
        ball(2.8, glow('#7FF0FF', 1.8), at=(0, 0, -17.6), detail=4)
        # a fork that holds the stroke
        for s in (-1, 1):
            tube([(s * 1.5, 0, 11), (s * 6.4, 0, 14), (s * 7.0, 0, 21), (s * 5.0, 0, 26)], 1.35, cu, radii=[1.2, 1.2, 1, 0.5])
            ball(1.7, pale, at=(s * 4.9, 0, 26.4), detail=3)
        stroke = [(-2.2, 12), (3.2, 12), (4.6, 23.5), (1.2, 22.6), (5.8, 32), (0.4, 41), (0.6, 32.6), (-3.6, 33.6), (-1.8, 24), (-5.2, 24.6)]
        extrude(stroke, 3.0, K.fresnel('#2FB8FF', '#1450E0', emit=0.75, rough=0.05, metal_=0.1, blend=0.4), bevel=0.8)
        extrude([(0.3 + (x - 0.3) * 0.5, 26 + (z - 26) * 0.74) for x, z in stroke], 3.8, glow('#B8F6FF', 1.2), bevel=0.4)
    with f.part('chisel', (ax, ay, az)):
        L.group(L.collect(rod), at=(ax, ay, az), rot=(0, ang, 0))
    with f.part('claw', (39, -19, 20)):
        for k, (dx, dz) in enumerate(((-3.4, 4.0), (0.6, 0.6), (4.4, -3.0))):
            tube([(38 + dx * 0.4, -19, 20 + dz * 0.4), (40 + dx, -26, 23.6 + dz), (44 + dx, -27.4, 22.6 + dz), (46.6 + dx, -24, 18.6 + dz)], 2.5, cu, radii=[1.1, 1.15, 1.05, 0.8])
            crystal(5, 1.8, fc.ink, at=(46.2 + dx, -24.6, 19 + dz), rot=(-20, 150, 0), sides=10, tip=0.8)
        ball(4.4, cu, at=(39, -19, 19), detail=4)
    with f.part('outfit', (0, 0, 58)):
        # a flyer's scarf the colour of the last light before a storm
        silk = worked('#5C0E1E', '#D8283A', '#FF6A62', '#FFC0A8', rough=0.42, coat=0.3, relief='fine', strength=0.14, wear=0.3, dirt=0.7)
        torus(1, 0.20, silk, at=(0, -1, 57.6), rot=(6, 0, 0), scale=(23, 20.6, 22))
        torus(1, 0.13, silk, at=(0, -1.6, 61.4), rot=(9, 3, 0), scale=(21.4, 19.4, 22))
        K.loft([(-15, -17, 57), (-30, -17, 54), (-44, -12, 60), (-60, -8, 55)], [5, 6.4, 7.4, 8.4], [2.4, 1.6, 1.4, 0.8], silk, n=30, normal=(0, -1, 0), cross=lambda u, a: (1, 1 + 0.5 * math.sin(u * 14)))
        K.loft([(-14, -18, 55), (-26, -19, 46), (-38, -15, 46), (-50, -11, 39)], [4.4, 5.6, 6.4, 7.0], [2.2, 1.5, 1.3, 0.8], silk, n=30, normal=(0, -1, 0), cross=lambda u, a: (1, 1 + 0.5 * math.sin(u * 12 + 2)))
        ball(1, silk, at=(-14, -18, 57), scale=(5.4, 4.4, 5.0), detail=4)
        set_gem(3.2, 3.2, rig.gem('st', '#4FE8FF', glow=0.7), pale, at=(-14, -22.4, 57), claws=0)
    q = math.radians(ang)
    f.point('tip', (ax + 40 * math.sin(q), ay, az + 40 * math.cos(q)))
    return f


def jagged(size, strokes, colour, halo, px=6, soft_=2.2):
    """Lightning by hand: strokes = lists of (x, y, width) in units; a white core in its own light."""
    from PIL import ImageDraw
    w, h = size
    q = 3
    core = Image.new('L', (w * px * q, h * px * q))
    d = ImageDraw.Draw(core)
    for st in strokes:
        for (x0, y0, w0), (x1, y1, w1) in zip(st, st[1:]):
            for k in range(24):
                u = k / 23
                x, y, rr = x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, (w0 + (w1 - w0) * u) / 2
                d.ellipse([(x - rr) * px * q, (y - rr) * px * q, (x + rr) * px * q, (y + rr) * px * q], fill=255)
    core = np.asarray(core.resize((w * px, h * px), Image.LANCZOS), float) / 255
    im = Image.fromarray((core * 255).astype('uint8'))
    g1 = np.asarray(im.filter(ImageFilter.GaussianBlur(px * soft_ * 0.35)), float) / 255
    g2 = np.asarray(im.filter(ImageFilter.GaussianBlur(px * soft_)), float) / 255
    a = np.clip(core + g1 * 0.9 + g2 * 1.1, 0, 1)
    k = np.clip(core * 1.2 + g1 * 0.4, 0, 1)[..., None]
    col = rgb(halo) * (1 - k) + rgb(colour) * k
    return np.dstack([col, a * 255])


def storm_extras(only=()):
    want = lambda n: not only or n in only  # noqa: E731
    if want('arc'):
        rnd = random.Random(12)
        st = [[(8 + 44 * i / 9, 22 - 13 * math.sin(math.pi * i / 9) + (0 if i in (0, 9) else rnd.uniform(-4, 4)), 0.7 + 0.8 * math.sin(math.pi * i / 9)) for i in range(10)],
              [(8 + 44 * i / 7, 22 - 4 * math.sin(math.pi * i / 7) + (0 if i in (0, 7) else rnd.uniform(-3, 3)), 0.6) for i in range(8)]]
        paint('stormwing_arc', jagged((60, 30), st, '#FFFFFF', '#49C8FF', soft_=1.6), 60, 30, (1, -117), (1, -119), 60)
    if want('rain'):
        n = [(3, 1), (9, 8), (14, 2), (20, 10), (26, 4), (5, 14), (17, 17), (24, 18), (11, 21)]
        paint('stormwing_rain', jagged((30, 28), [[(x, y, 0.3), (x - 0.7, y + 4.4, 1.7)] for x, y in n], '#E8F8FF', '#58A8F0', px=5, soft_=0.5), 30, 28, (0, -118), (0, -118), 60)
    fluff = lambda: pelt(rough=0.8, emit=0.14, rim='#FFFFFF', fibre=0.10, coat=0.0, vary=0.08, lean=(1, 1, 1))  # noqa: E731
    if want('puff'):
        model('stormwing_puff', lambda: cloud_form([(-11, 0, 0, 7), (-3, -2, 4, 9), (7, 0, 2.4, 8), (14, 1, -1, 5.6), (2, -4, -2, 8), (-7, -3, -3, 6), (9, -4, -3, 6)], fluff(), -9, 13, 0.6,
                                                   ((0, '#33406E'), (0.4, '#6478AC'), (0.75, '#B4C6E6'), (1, '#F4F8FF'))), (0, -138), at=(0, -138))
    if want('bank'):
        def bank():
            rnd = random.Random(21)
            p = [(-88 + 176 * i / 23, rnd.uniform(-4, 8), 5 * math.sin(i * 1.1) + rnd.uniform(-3, 6), rnd.uniform(9, 16)) for i in range(24)]
            p += [(-80 + 160 * i / 15, -8, -13 + rnd.uniform(-3, 3), rnd.uniform(10, 14)) for i in range(16)]
            q = [(x * 0.84, y * 0.8, z * 0.8, rr * 0.8) for x, y, z, rr in p]
            cloud_form(q, fluff(), -24, 20, 1.4, ((0, '#141C44'), (0.35, '#33467E'), (0.7, '#7D95C8'), (1, '#E2ECFC')))
        model('stormwing_bank', bank, px=3.2, line=0, quality=70)
    if want('shade'):
        have = json.load(open(B.BOXES))
        k = 2.4
        big = Image.new('RGBA', (int(180 * k), int(170 * k)))
        ox, oy = 90 * k, 150 * k
        wide = (1.12, 1.0, 0.86, 0.7)
        names = [f'wing{s_}{i + 1}' for s_ in 'AB' for i in range(4)] + ['legL', 'body', 'cloud', 'head']
        for n in names:
            b = have[f'stormwing_{n}']
            img = Image.open(os.path.join(rig.ASSETS, 'buddy', f'stormwing_{n}.webp')).convert('RGBA')
            img = img.resize((max(1, round(b['box'][2] * k)), max(1, round(b['box'][3] * k))), Image.LANCZOS)
            lay = Image.new('RGBA', big.size)
            lay.paste(img, (round(ox + b['box'][0] * k), round(oy + b['box'][1] * k)))
            if n.startswith('wing'):
                sign = -1 if n[4] == 'A' else 1
                turn = -sign * wide[int(n[5]) - 1]
                lay = lay.rotate(-math.degrees(turn), Image.BICUBIC, center=(ox + b['joint'][0] * k, oy + b['joint'][1] * k))
            big.alpha_composite(lay)
        a = np.asarray(big.getchannel('A').filter(ImageFilter.GaussianBlur(1.0)), float)
        inner = np.asarray(big.getchannel('A').filter(ImageFilter.GaussianBlur(5)), float) / 255
        edge = np.clip((1 - inner) * 2.2, 0, 1)[..., None]
        col = rgb('#0A1030') * (1 - edge) + rgb('#5FA8F0') * edge
        img = Image.fromarray(np.dstack([col, a]).astype('uint8'), 'RGBA')
        bb = img.getchannel('A').getbbox()
        B.painted('stormwing_shade', img.crop(bb), [round((bb[0] - ox) / k, 2), round((bb[1] - oy) / k, 2), round((bb[2] - bb[0]) / k, 2), round((bb[3] - bb[1]) / k, 2)], (0, 0), 50)


# ---------------------------------------------------------------- aurorakit: an otter of clear ice with the northern lights for a tail
LIGHTS_ = [(0, '#EFFFF4'), (0.10, '#8CFFC8'), (0.30, '#2CE8A4'), (0.52, '#1FB8E0'), (0.74, '#6A62F4'), (0.90, '#C04CE8'), (1, '#FF62B8')]


def aurora_ice(deep=(('#082A6C', 0.30), ('#0E5CB4', 0.44), ('#16B8A8', 0.54), ('#52F0B0', 0.62), ('#5A54E0', 0.74)), rim='#F2FFFF', mid='#5CC8F2', emit=0.42, scale=1.0, rough=0.035):
    """Clear ice with a light shut in it: hues that drift in its heart, pale and cold where one looks along the surface."""
    m = rig.material('ice', '#2A9CE0', metal=0.12, rough=rough, coat=1.0)
    n, l, p = L._nodes(m)
    tex = n.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = 0.85 * scale
    tex.inputs['Detail'].default_value = 2.5
    tex.inputs['Distortion'].default_value = 1.6
    geo = n.new('ShaderNodeNewGeometry')
    l.new(geo.outputs['Position'], tex.inputs['Vector'])
    heart = L._ramp(n, l, tex.outputs['Fac'], *((a, c) for c, a in deep))
    lw = n.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.42
    ring = L._ramp(n, l, lw.outputs['Facing'], (0.0, '#000000'), (0.34, '#3A3A3A'), (0.70, '#C0C0C0'), (0.95, '#FFFFFF'))
    ice = L._ramp(n, l, lw.outputs['Facing'], (0.35, mid), (0.85, rim))
    out = L._mix(n, l, heart, ice, ring)
    # fine cracks and bubbles inside
    vor = n.new('ShaderNodeTexVoronoi')
    vor.feature = 'DISTANCE_TO_EDGE'
    vor.inputs['Scale'].default_value = 1.7 * scale
    l.new(geo.outputs['Position'], vor.inputs['Vector'])
    crack = L._ramp(n, l, vor.outputs['Distance'], (0.0, '#4A4A4A'), (0.02, '#000000'))
    out = L._mix(n, l, out, '#E6FFFF', crack)
    l.new(out, p.inputs['Base Color'])
    l.new(out, p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = emit
    return m


def veil_mat():
    """Light that hangs in the air: colour and strength from the vertices, no surface to speak of."""
    m = rig.material('veil', '#FFFFFF', rough=0.4, coat=0.2)
    n, l, p = L._nodes(m)
    at = n.new('ShaderNodeAttribute')
    at.attribute_name = 'col'
    l.new(at.outputs['Color'], p.inputs['Base Color'])
    l.new(at.outputs['Color'], p.inputs['Emission Color'])
    l.new(at.outputs['Alpha'], p.inputs['Alpha'])
    p.inputs['Emission Strength'].default_value = 0.72
    return m


def ribbon(path, high, mat, seed=1, lean=(0, 0, 1), folds=5.0, first=0.0, cord=None, nu=130, nv=16, out=0.0):
    """One curtain of the northern lights along a path: a bright hem, rays that stand on it and fade."""
    rnd = random.Random(seed)
    ph = [rnd.uniform(0, 6.3) for _ in range(6)]
    pts = K.spline(path, nu)
    fr = K.frames(pts)
    up0 = Vector(lean).normalized()
    bm = bmesh.new()
    rows, cols = [], []
    for i, p in enumerate(pts):
        u = i / (nu - 1)
        t, s, _ = fr[i]
        nrm = Vector((-t.z, 0, t.x))
        if nrm.dot(up0) < 0:
            nrm = -nrm
        d = (up0 * (1 - out) + nrm * out).normalized()
        env = math.sin(min(1, u * 1.25 + 0.06) * math.pi * 0.5) * (1 - ease(0.90, 1.0, u)) * ease(0.0, 0.10, u)
        ray = 0.72 + 0.16 * math.sin(u * 37 + ph[0]) + 0.13 * math.sin(u * 71 + ph[1]) + 0.10 * math.sin(u * 131 + ph[2])
        h = high * env * (0.86 + 0.22 * math.sin(u * 9 + ph[3])) * (0.8 + 0.25 * ray)
        fold = 3.4 * math.sin(u * folds * math.tau + ph[4])
        row = []
        for j in range(nv):
            v = j / (nv - 1)
            q = Vector(p) + d * (h * v) + Vector((0, fold * (0.35 + 0.65 * v), 0))
            row.append(bm.verts.new(q * U))
            lit = 0.72 + 0.28 * math.cos(u * folds * math.tau + ph[4] + 1.2)
            c = tones(LIGHTS_, min(1, v * 0.86 + first + 0.12 * math.sin(u * 5 + ph[5])))
            streak = 0.62 + 0.38 * math.sin(u * 71 + ph[1]) * math.sin(u * 37 + ph[0])
            a = (1 - v) ** 0.85 * (1 - v * 0.55 * (1 - streak)) * min(1, env * 3)
            cols.append((c[0] * lit, c[1] * lit, c[2] * lit, max(0, min(1, a))))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for j in range(nv - 1):
            bm.faces.new((a[j], b[j], b[j + 1], a[j + 1]))
    o = L.mesh_obj('veil', bm, mat, True)
    K.paint(o.data, cols)
    if cord:
        hem = [tuple(Vector(p) + Vector((0, 3.4 * math.sin(i / (nu - 1) * folds * math.tau + ph[4]) * 0.35 - 0.6, 0))) for i, p in enumerate(pts)]
        c = K.loft(hem[::3], [0.4, 1.7, 2.0, 1.6, 0.9, 0.1], [0.4, 1.7, 2.0, 1.6, 0.9, 0.1], cord, n=90, sides=12, colors=['#1FB8E0', '#2CE8A4', '#9CFFD4', '#EFFFF4', '#8CFFC8', '#FFFFFF'])
        del c
    return o


def flake(r, mat, at=(0, 0, 0), rot=(0, 0, 0), w=0.55):
    """A six-armed snow star."""
    def arms():
        for i in range(6):
            a = math.tau * i / 6 + math.pi / 2
            d = Vector((math.cos(a), 0, math.sin(a)))
            tube([(0, 0, 0), tuple(d * r)], w, mat, radii=[1.3, 0.7], res=4)
            for k, ln in ((0.45, 0.34), (0.72, 0.24)):
                for s_ in (-1, 1):
                    b = a + s_ * 0.95
                    tube([tuple(d * r * k), tuple(d * r * k + Vector((math.cos(b), 0, math.sin(b))) * r * ln)], w * 0.8, mat, radii=[1, 0.6], res=4)
        ball(w * 2.2, mat, detail=3)
    return L.group(L.collect(arms), at=at, rot=rot)


def aurora_eye(fc, x, y, z, rx, rz):
    ball(1, rig.material('rim', '#0B1E4C', rough=0.12, coat=1.0), at=(x, y + 1.6, z), scale=(rx + 1.0, 4, rz + 1.1))
    ball(1, fc.white, at=(x, y + 0.5, z), scale=(rx, 4, rz))
    px = x + rx * 0.10

    def paint_(p, nr):
        k = 0.5 + 0.5 * p.z
        return tones([(0, '#7CFFC4'), (0.35, '#22D8C0'), (0.65, '#2A86F0'), (1, '#5A34C8')], k)
    o = ball(1, K.vcol(rough=0.05, metal_=0.0, coat=1.0, emit=0.62), at=(px, y - 2.0, z - 0.2), scale=(rx * 0.93, 2.5, rz * 0.90), detail=5)
    b = max(abs(v.co.z) for v in o.data.vertices)
    tint(o, lambda p, nr: paint_(p * (U / b), nr))
    ball(1, rig.material('pupil', '#07102E', rough=0.05, coat=1), at=(px, y - 3.4, z - 0.2), scale=(rx * 0.60, 1.8, rz * 0.62))
    ball(rx * 0.29, fc.spark, at=(px - rx * 0.30, y - 5.4, z + rz * 0.32), detail=3)
    ball(rx * 0.14, fc.spark, at=(px + rx * 0.30, y - 5.1, z - rz * 0.34), detail=3)


def aurorakit():
    f = start(8)
    fc = Face()
    ice = aurora_ice()
    pale = aurora_ice((('#1C6CC8', 0.32), ('#3CB4E8', 0.46), ('#6CF0D0', 0.58), ('#8C8CF8', 0.72)), emit=0.46, scale=1.5)
    snow = pelt(rough=0.62, emit=0.13, rim='#D6F4FF', fibre=0.4, coat=0.12, vary=0.12, lean=(5, 5, 1.2))
    white = [(0, '#7CBCF0'), (0.45, '#C6E8FF'), (1, '#F0FAFF')]
    silver = worked('#4E5E86', '#C2D2EC', '#F0F7FF', '#FFFFFF', metal=1.0, rough=0.13, coat=0.4, wear=0.8, dirt=0.7)
    frost = rig.material('frost', '#F4FDFF', rough=0.5, emit='#C8F2FF', emit_strength=0.35)
    pad = K.fresnel('#FF7CC4', '#FFD4F0', emit=0.4, rough=0.2, metal_=0.0)
    gems = [rig.gem(f'g{i}', c, glow=0.75) for i, c in enumerate(('#2CF0A0', '#27C8F8', '#8A62FF', '#FF62C4'))]
    with f.part('floe', (0, 0, 2)):
        rnd = random.Random(12)
        pts = [(54 * k * math.cos(a), 23 * k * math.sin(a)) for a, k in ((math.tau * i / 17, 1 + rnd.uniform(-0.08, 0.08)) for i in range(17))]
        L.group([extrude(pts, 6.4, aurora_ice((('#061C54', 0.34), ('#0C4CA0', 0.48), ('#14A8A0', 0.58), ('#4A48D0', 0.72)), emit=0.34, scale=1.3), bevel=1.6)], at=(-2, 0, 2.0), rot=(90, 0, 0))
        # snow lies on it, and lights are frozen into its edge
        L.group([extrude(soft([(x * 0.90 + 1.5 * math.sin(i * 2.2), y * 0.84) for i, (x, y) in enumerate(pts)], 2), 2.0, frost, bevel=0.9)], at=(-2, 0, 5.4), rot=(90, 0, 0))
        for i, (x, y, h, r, g) in enumerate(((-49, -7, 11, 3.6, 2), (-54, 0, 16, 4.2, 1), (-45, 3, 9, 3, 0), (45, -8, 9, 3.2, 0), (50, -4, 13, 3.6, 1), (47, 4, 8, 3, 3))):
            crystal(h, r, gems[g] if i % 3 == 0 else pale, at=(x, y, 4), rot=(6, x * 0.42, 0), tip=0.6)
    cord = K.vcol(rough=0.12, metal_=0.1, coat=1.0, emit=0.85)
    veil = veil_mat()
    with f.part('ribC', (-34, 6, 20), flat=True):
        ribbon([(-30, 10, 18), (-48, 10, 13), (-63, 10, 22), (-67, 10, 40), (-56, 10, 52)], 14, veil, 5, (-0.5, 0, 1), 3.4, 0.30, cord, out=0.55)
    with f.part('ribA', (-34, 6, 20), flat=True):
        ribbon([(-28, 8, 17), (-46, 8, 18), (-57, 8, 33), (-54, 8, 54), (-40, 8, 68), (-24, 8, 82), (-28, 8, 98)], 24, veil, 2, (-0.55, 0, 0.8), 4.6, 0.0, cord, out=0.6)
    with f.part('ribB', (-34, 6, 20), flat=True):
        ribbon([(-28, 6, 19), (-42, 6, 26), (-46, 6, 42), (-34, 6, 54), (-18, 6, 60), (-10, 6, 74)], 17, veil, 9, (-0.4, 0, 1), 3.6, 0.42, cord, out=0.5)
    for n, x, y, z in (('footL', -40, 6, 38), ('footR', -31, -14, 33)):
        with f.part(n, (x + 5, y, z - 14)):
            def foot():
                K.loft([(x + 8, y, z - 17), (x + 2, y - 1, z - 6), (x, y - 1, z)], [7.4, 6.6, 7.0], [7, 6, 5.4], ice, n=14)
                ball(1, ice, at=(x, y - 1.5, z + 3), scale=(9.6, 5.2, 10), rot=(0, -14, 0))
                for k in (-1, 0, 1):
                    ball(1, ice, at=(x + k * 5.8 - 1.8, y - 2, z + 11 - abs(k) * 2.2), scale=(3.6, 3.8, 4.6), detail=4)
            sculpt(foot, ice, lambda p, nr: (1, 1, 1, 1), voxel=0.6, relax=3)
            for k in (-1, 0, 1):
                ball(1, pad, at=(x + k * 5.6 - 1.8, y - 5.4, z + 10.8 - abs(k) * 2.2), scale=(2.0, 1.2, 2.4), detail=4)
            ball(1, pad, at=(x - 0.4, y - 6.2, z + 1.8), scale=(5.0, 1.8, 4.2), detail=4)
            torus(6.8, 1.5, silver, at=(x + 3.6, y - 0.6, z - 7.6), rot=(4, -22, 0))
    with f.part('body', (-6, 0, 16)):
        def trunk():
            K.loft([(-40, 2, 21), (-24, 1, 18.8), (-4, 0, 18.6), (14, -1, 23), (28, -2, 36)], [8, 15.4, 15.8, 15.6, 14.8, 12], [8, 15, 16.6, 16, 14, 12], ice, n=60, sides=32)
            ball(1, ice, at=(29, -2, 38), scale=(13.4, 12.4, 12))
            ball(1, ice, at=(-36, 1, 21), scale=(12, 12.8, 12))
        sculpt(trunk, ice, lambda p, nr: (1, 1, 1, 1), voxel=0.8, relax=5)

        def belly():
            K.loft([(-32, -6, 25), (-20, -8.4, 25), (-2, -9, 25), (13, -9.4, 29), (26, -9, 41)], [3, 8.6, 10, 10, 9, 6], [4, 9.0, 10.4, 10.2, 9, 6], snow, n=50, sides=28)
        sculpt(belly, snow, lambda p, nr: tones(white, 0.5 + 0.6 * nr.z - 0.1 * nr.y), voxel=0.7, relax=5, ruffle=0.7, comb=(0.25, 1, 1))
        # snow stars grown on his flank
        for x, z, r in ((-26, 10.5, 5.4), (-6, 7.6, 4.2), (12, 13, 5.0)):
            flake(r, frost, at=(x, -16.2, z), rot=(20, x, 0), w=0.5)
        # a necklace of snow
        rnd = random.Random(3)
        for i in range(17):
            a = math.radians(-100 + i * 12.5)
            d = Vector((math.sin(a), -math.cos(a), 0))
            c = Vector((30, -2, 45))
            ln = rnd.uniform(9, 14)
            lock([tuple(c + d * 9), tuple(c + d * 14 + Vector((0, 0, -ln * 0.35))), tuple(c + d * 16.5 + Vector((0, 0, -ln)))], 4.4, snow, [(0, '#FFFFFF'), (0.6, '#EAF8FF'), (1, '#A4DCF8')], thick=0.6, n=12, normal=tuple(d))
    with f.part('armL', (14, -8, 33)):
        def arm():
            K.loft([(17, -14, 30), (8, -21, 33), (-3, -21, 33)], [5.6, 5.0, 5.4], [5.6, 5.0, 5.4], ice, n=14)
            ball(1, ice, at=(-5, -21.4, 33), scale=(6.8, 5.8, 6.4))
            for k in (-1, 0, 1):
                ball(2.9, ice, at=(-10, -23, 33 + k * 3.8), detail=4)
        sculpt(arm, ice, lambda p, nr: (1, 1, 1, 1), voxel=0.55, relax=3)
        torus(6.0, 1.3, silver, at=(1.4, -21.2, 33), rot=(0, 90, 0))
    hx, hy, hz = 31, -8, 58
    with f.part('head', (30, -2, 40)):
        def skull():
            ball(1, ice, at=(hx, hy, hz), scale=(24.5, 20, 21))
            for s_ in (-1, 1):
                ball(1, ice, at=(hx + s_ * 20, hy + 3, hz + 13.8), scale=(7.0, 4.6, 7.2), detail=4)
        sculpt(skull, ice, lambda p, nr: (1, 1, 1, 1), voxel=0.7, relax=5)
        for s_ in (-1, 1):
            ball(1, pad, at=(hx + s_ * 20.6, hy - 1.0, hz + 14.0), scale=(3.8, 1.8, 4.2), detail=4)

        def mask():
            ball(1, snow, at=(hx, hy - 6.4, hz - 5), scale=(20.4, 15, 14.0))
            for s_ in (-1, 1):
                ball(1, snow, at=(hx + s_ * 9.6, hy - 9.6, hz + 5.4), scale=(9.6, 9.8, 10.6))
                ball(1, snow, at=(hx + s_ * 5, hy - 18.4, hz - 7.8), scale=(7.4, 6.2, 6.0))
                for dz, ln, a in ((0, 11, -4), (-6, 13, 14), (-12, 11, 34)):
                    r = math.radians(a)
                    K.loft([(hx + s_ * 14, hy - 7, hz + dz), (hx + s_ * 20, hy - 6, hz + dz - 1), (hx + s_ * (19 + ln * math.cos(r)), hy - 3, hz + dz - ln * math.sin(r))], [5.4, 4.4, 0.4], [4.6, 3.4, 0.4], snow, n=12, sides=12)
        sculpt(mask, snow, lambda p, nr: tones(white, 0.55 + 0.45 * nr.z - 0.16 * nr.y - 0.02 * max(0, abs(p.x - hx) - 20) * 1.2), voxel=0.6, relax=4, ruffle=0.35)
        ball(1, rig.material('nose', '#123070', rough=0.08, coat=1.0), at=(hx, hy - 24.6, hz - 3.2), scale=(4.6, 3.1, 3.4))
        ball(0.9, fc.spark, at=(hx - 1.4, hy - 27.4, hz - 1.8), scale=(1.5, 0.6, 0.9), detail=3)
        for s_ in (-1, 1):
            fc.open(lambda s_=s_: aurora_eye(fc, hx + s_ * 9.8, hy - 18.8, hz + 5.4, 7.5, 9.6))
            ball(1, fc.blush, at=(hx + s_ * 16.4, hy - 17.0, hz - 7.0), scale=(3.6, 1.6, 2.2))
            fc.above(lambda s_=s_: tube([(hx + s_ * 3.4, hy - 20.4, hz + 15.4), (hx + s_ * 9, hy - 19.6, hz + 17.4), (hx + s_ * 16.0, hy - 16.6, hz + 14.6)], 1.5, rig.material('brow', '#F4FCFF', rough=0.3, coat=0.6), radii=[0.5, 1.1, 0.4]))
            for k in (-1, 0, 1):
                tube([(hx + s_ * 9, hy - 23.6, hz - 7.4 + k * 1.8), (hx + s_ * 18, hy - 22, hz - 6.4 + k * 4.2), (hx + s_ * 28, hy - 18, hz - 7.4 + k * 6.6)], 0.5, silver, radii=[1.2, 0.9, 0.3])
        tube([(hx - 9.4, hy - 23.2, hz - 7.2), (hx - 7.2, hy - 24.6, hz - 10.8), (hx - 3.4, hy - 25.6, hz - 12.8), (hx, hy - 25.6, hz - 11.0), (hx + 3.4, hy - 25.6, hz - 12.8), (hx + 7.2, hy - 24.6, hz - 10.8), (hx + 9.4, hy - 23.2, hz - 7.2)],
             1.0, fc.ink, radii=[0.5, 0.9, 1, 0.9, 1, 0.9, 0.5])
        # a crown the frost made: seven spires in the colours of the lights, on a silver band
        band = [(hx + 21.4 * math.sin(math.radians(a)), hy + 2 - 17.4 * math.cos(math.radians(a)) * 0.52, hz + 9.4 + 9.6 * math.cos(math.radians(a))) for a in range(-78, 79, 13)]
        tube(band, 1.35, silver, res=5)
        for i, (a, n, r) in enumerate(((-54, 11, 2.9), (-36, 16, 3.5), (-18, 21, 4.0), (0, 28, 4.8), (18, 21, 4.0), (36, 16, 3.5), (54, 11, 2.9))):
            q = math.radians(a)
            b = (hx + 21.0 * math.sin(q), hy + 2 - 17.0 * math.cos(q) * 0.52, hz + 9.6 + 9.8 * math.cos(q))
            crystal(n, r, aurora_ice(((('#0FA888', 0.35), ('#3CF0AC', 0.55), ('#C8FFE4', 0.7)), (('#1480D8', 0.35), ('#3CC8F8', 0.55), ('#C8F4FF', 0.7)), (('#4430C0', 0.35), ('#8A6CFF', 0.55), ('#F0C0FF', 0.7)), (('#4430C0', 0.35), ('#8A6CFF', 0.55), ('#F0C0FF', 0.7)))[abs(i - 3)], emit=0.6, scale=3), at=b, rot=(-4, a * 0.92, 0), sides=6, tip=0.6)
            ball(1.7, silver, at=(b[0], b[1] - 2.6, b[2] - 0.6), detail=4)
        flake(6.0, silver, at=(hx, hy - 10.4, hz + 20.4), rot=(-20, 0, 0), w=0.75)
        ball(1.9, gems[1], at=(hx, hy - 11.8, hz + 20.4), detail=4)
    with f.part('lids', (31, -28, 72)):
        for s_ in (-1, 1):
            fc.lid(hx + s_ * 9.8, hy - 18.8, hz + 5.4, 7.5, 9.6, snow, rig.material('lash', '#17408C', rough=0.2, coat=1))
    with f.part('grin', (31, -32, 48)):
        fc.grin(hx, hy - 26.0, hz - 13, 5.8, 5.2)
        for s_ in (-1, 1):
            box(2.4, 1.6, 2.6, fc.white, at=(hx + s_ * 1.4, hy - 28.0, hz - 11.6), bevel=0.5)
    with f.part('armR', (42, -8, 38)):
        sculpt(lambda: K.loft([(39, -6, 32), (50, -15, 26), (59, -21, 32)], [6.2, 5.2, 5.0], [6.2, 5.2, 5.0], ice, n=16), ice, lambda p, nr: (1, 1, 1, 1), voxel=0.6, relax=2)
        torus(6.0, 1.3, silver, at=(56, -19.4, 29.4), rot=(0, 40, -30))
    ang = 34
    ax, ay, az = 60, -23, 36
    with f.part('icicle', (ax, ay, az)):
        def wand():
            blade = [(-3.2, 4), (3.2, 4), (4.4, 16), (3.4, 31), (0, 42.5), (-3.4, 31), (-4.4, 16)]
            o = B.leaf(blade, [(0, 8), (0, 36)], aurora_ice((('#0E7CC8', 0.32), ('#2CE8B0', 0.46), ('#9CFFE0', 0.56), ('#7A62F8', 0.7)), emit=0.6, scale=2.2), 2.8)
            del o
            tube([(0, -3.2, 7), (0, -3.6, 20), (0, -2.0, 40)], 0.6, frost, radii=[1.2, 1, 0.2])
            lathe([(0.4, -14), (2.2, -13), (2.6, -10), (2.0, -6), (2.4, 0), (3.6, 2.4), (3.0, 4.4)], silver)
            ball(3.0, gems[2], at=(0, 0, -14.6), detail=4)
            for s_ in (-1, 1):
                tube([(0, 0, 3), (s_ * 5.4, 0, 2.6), (s_ * 8.4, 0, 5.8), (s_ * 7.4, 0, 9.6)], 1.25, silver, radii=[1.3, 1.1, 0.9, 0.3])
            flake(4.0, silver, at=(0, -3.2, 4.0), w=0.6)
            ball(1.5, gems[0], at=(0, -4.4, 4.0), detail=4)
        L.group(L.collect(wand), at=(ax, ay, az), rot=(0, ang, 0))
    with f.part('hand', (59, -23, 34)):
        def paw_():
            ball(1, ice, at=(59.6, -24, 34.6), scale=(6.8, 6.2, 6.6))
            for k in range(3):
                ball(3.0, ice, at=(62.4 - k * 1.4, -29, 38 - k * 3.8), scale=(1.3, 1, 1), detail=4)
        sculpt(paw_, ice, lambda p, nr: (1, 1, 1, 1), voxel=0.5, relax=2)
    with f.part('outfit', (31, -6, 42)):
        # a scarf in the last colour of the lights, knitted with snow stars
        wool = worked('#7A1458', '#E8469C', '#FF8CC8', '#FFD0EA', rough=0.85, coat=0, relief='pebble', strength=0.4, wear=0.2, dirt=0.6)
        torus(1, 0.26, wool, at=(31, -5, 40), rot=(16, 0, 0), scale=(15.4, 13.4, 15))
        K.loft([(22, -17, 38), (14, -20, 34), (6, -21.6, 26), (3, -20, 15)], [4.6, 5.6, 6.2, 6.6], [2.6, 2.2, 1.8, 1.6], wool, n=24, normal=(0, -1, 0))
        for x, y, z in ((13, -22.8, 33), (6.6, -24.0, 24.6)):
            flake(3.4, frost, at=(x, y, z), rot=(0, 20, 0), w=0.5)
        for i in range(6):
            tube([(-2 + i * 2.4, -20, 14.6), (-2.6 + i * 2.5, -20, 9.6)], 0.9, frost, radii=[1, 0.6])
        ball(1, wool, at=(22, -17.6, 38.4), scale=(5.4, 4.2, 5.4), detail=4)
    q = math.radians(ang)
    f.point('tip', (ax + 44 * math.sin(q), ay, az + 44 * math.cos(q)))
    return f


def aurora_extras(only=()):
    want = lambda n: not only or n in only  # noqa: E731
    if want('star'):
        model('aurorakit_star', lambda: (flake(9.5, rig.material('snow', '#F2FCFF', rough=0.35, emit='#BDF0FF', emit_strength=0.45, coat=0.6), w=0.95),
                                         ball(1.9, rig.gem('g', '#2CF0C0', glow=1.0), at=(0, -1.2, 0), detail=4)), (34, -100), at=(34, -100))
    if want('arch'):
        # the lights as a bow behind him: a hem that waves, rays on it
        w, h = 178, 118
        x, y = grid(w * 3, h * 3)
        x, y = (x + 1) * w / 2, (y + 1) * h / 2
        a = np.arctan2(108 - y, x - w / 2)
        r = np.hypot((x - w / 2) * 0.92, 108 - y)
        hem = 66 + 2.6 * np.sin(a * 9) + 1.4 * np.sin(a * 17 + 1)
        v = (r - hem) / (24 + 5 * np.sin(a * 13 + 2) + 4 * np.sin(a * 31))
        ray = 0.68 + 0.20 * np.sin(a * 47) + 0.14 * np.sin(a * 83 + 1)
        body = np.where(v >= 0, np.clip(1 - v, 0, 1) ** 1.1 * ray, np.exp(-(v * 11) ** 2))
        ends = np.clip(np.sin(np.clip(a, 0, np.pi)) * 2.4 - 0.25, 0, 1)
        line_ = np.exp(-((r - hem) / 1.3) ** 2)
        t = np.clip(v * 0.9 + 0.1, 0, 1)
        col = np.zeros(x.shape + (3,))
        st = [(k, np.array(rgb(c), float)) for k, c in LIGHTS_]
        for (k0, c0), (k1, c1) in zip(st, st[1:]):
            m = (t >= k0) & (t <= k1)
            f_ = ((t - k0) / (k1 - k0))[..., None]
            col[m] = (c0 * (1 - f_) + c1 * f_)[m]
        col = col * (1 - 0.8 * line_[..., None]) + 255 * 0.8 * line_[..., None]
        al = np.clip(body * 0.92 + line_ * 0.8, 0, 1) * ends
        paint('aurorakit_arch', np.dstack([col, al * 255]), w, h, (0, -10), (2, -70), 70)
    if want('shard'):
        model('aurorakit_shard', lambda: crystal(18, 5, aurora_ice((('#1480D8', 0.35), ('#3CE8C8', 0.5), ('#D8FFF4', 0.66)), emit=0.6, scale=3), at=(0, 0, -9), rot=(-8, 0, 0), tip=0.5))
    if want('berg'):
        def berg():
            big = aurora_ice((('#0A3C8C', 0.30), ('#1488C8', 0.44), ('#34E0B8', 0.56), ('#7C74F0', 0.72)), emit=0.42, scale=0.9)
            rnd = random.Random(7)
            for x, y, h, r, lean in ((0, 0, 92, 21, 0), (-20, 2, 66, 14, -11), (21, 1, 72, 14, 10), (-33, -3, 42, 10, -22), (35, -2, 46, 10, 22), (-12, -12, 40, 9, -7), (13, -13, 34, 9, 9), (-46, -4, 22, 7, -34), (48, -4, 24, 7, 34)):
                crystal(h, r, big, at=(x, y, -3), rot=(rnd.uniform(-3, 5), lean, 0), sides=6, tip=0.72)
            snow = rig.material('drift', '#EAF8FF', rough=0.6, emit='#9CD8FF', emit_strength=0.25)
            for i in range(13):
                ball(1, snow, at=(-54 + i * 9, -10 + rnd.uniform(-3, 3), 0), scale=(rnd.uniform(8, 12), 7, rnd.uniform(3, 6)))
        model('aurorakit_berg', berg, (0, 0), px=4.0, quality=74, at=(0, 0))


# ---------------------------------------------------------------- lanternmoth: a moth whose body is a paper lantern
def moth_wing(outline, colour, mat, at, mirror=1, dome=5.0, turn=0, nu=220, nv=60, flute=0.7):
    """A wing as a fan of points from its root to a smooth outline. colour(x, z, r, u) in the wing's own units, r 0 root to 1 edge."""
    ring = K.spline([(x, 0, z) for x, z in outline], nu)
    bm = bmesh.new()
    rows, cols = [], []
    for i, e in enumerate(ring):
        u = i / (nu - 1)
        line = []
        for j in range(nv):
            r = (j / (nv - 1)) ** 0.85
            x, z = e[0] * r, e[2] * r
            y = -dome * math.sin(r * math.pi * 0.8) + flute * r * math.sin(u * 60)
            line.append(bm.verts.new((x * mirror * U, y * U, z * U)))
            c = colour(x, z, r, u)
            cols.append((*c[:3], 1.0))
        rows.append(line)
    for a, b in zip(rows, rows[1:]):
        for j in range(nv - 1):
            q = (a[j], b[j], b[j + 1], a[j + 1])
            bm.faces.new(q if mirror > 0 else q[::-1])
    o = L.mesh_obj('mothwing', bm, mat, True)
    K.paint(o.data, cols)
    o.modifiers.new('thick', 'SOLIDIFY').thickness = 1.1 * U
    return L.group([o], at=at, rot=(0, turn, 0))


def ringed(d, stops):
    return tones(stops, min(1, max(0, d)))


UP_WING = [(0, 5), (9, 18), (24, 33), (41, 43), (55, 46), (60, 40), (56, 30), (53, 20), (46, 10), (34, 3), (18, -3), (0, -5)]
LOW_WING = [(0, 5), (16, 5), (31, 1), (39, -8), (37, -19), (29, -26), (24, -33), (25, -42), (20, -47), (15, -40), (13, -30), (8, -20), (0, -6)]


def up_colour(x, z, r, u):
    a = math.atan2(z, x)
    base = tones([(0, '#FFE2A0'), (0.16, '#FF9A3C'), (0.40, '#D8345C'), (0.66, '#7A2AA0'), (0.86, '#2E1C78'), (1, '#160E48')], r)
    vein = max(0, math.cos(a * 27)) ** 14 * ease(0.12, 0.3, r) * (1 - ease(0.8, 0.86, r))
    base = mix(base, rgb1('#FFC46C'), vein * 0.55)
    wave = abs(r - 0.735 - 0.022 * math.sin(a * 26))
    base = mix(base, rgb1('#FFD87C'), 1 - ease(0.012, 0.030, wave))
    pearl = max(0, math.cos(a * 34)) ** 3 * (1 - ease(0.018, 0.040, abs(r - 0.90)))
    base = mix(base, rgb1('#FFE9B0'), ease(0.35, 0.6, pearl))
    base = mix(base, rgb1('#FFB84A'), ease(0.972, 0.985, r))
    d = math.hypot(x - 36, z - 25.5) / 10.5
    if d < 1.12:
        eye = ringed(d, [(0, '#FFFFFF'), (0.16, '#FFF4B8'), (0.40, '#FFC03C'), (0.50, '#E8481C'), (0.56, '#1A0C40'), (0.76, '#1A0C40'), (0.80, '#FFE08C'), (0.94, '#FFC45C'), (1, '#40207C')])
        base = mix(eye, base, ease(1.0, 1.10, d))
    return base


def low_colour(x, z, r, u):
    a = math.atan2(z, x)
    base = tones([(0, '#FFD07C'), (0.2, '#FF7A38'), (0.46, '#C42C64'), (0.72, '#66269A'), (0.9, '#26186C'), (1, '#160E48')], r)
    vein = max(0, math.cos(a * 25)) ** 14 * ease(0.15, 0.3, r) * (1 - ease(0.78, 0.84, r))
    base = mix(base, rgb1('#FFB45C'), vein * 0.5)
    base = mix(base, rgb1('#FFD87C'), 1 - ease(0.014, 0.034, abs(r - 0.76 - 0.022 * math.sin(a * 24))))
    base = mix(base, rgb1('#FFB84A'), ease(0.965, 0.982, r))
    d = math.hypot(x - 25, z + 11) / 7.4
    if d < 1.12:
        eye = ringed(d, [(0, '#FFFFFF'), (0.2, '#FFF0A8'), (0.45, '#FFB030'), (0.56, '#1A0C40'), (0.76, '#1A0C40'), (0.82, '#FFDC84'), (0.95, '#FFC45C'), (1, '#40207C')])
        base = mix(eye, base, ease(1.0, 1.10, d))
    return base


def rgb1(c):
    return tones([(0, c), (1, c)], 0)


def paper_lantern(cx, cz, rx, rz, pleats, art=None, lit=1.0, squash=1.0, stops=None):
    """Oiled paper on bamboo hoops with a flame behind it: brightest low in the middle, reddish at its ends."""
    stops = stops or [(0, '#8E2410'), (0.18, '#E0601C'), (0.42, '#FFA838'), (0.68, '#FFD878'), (1, '#FFF8D8')]
    m = K.vcol(rough=0.42, metal_=0.0, coat=0.35, emit=0.62 * lit)

    def f(u, v):
        a = u * math.tau
        w = v * 2 - 1
        r = rx * (1 - abs(w) ** 2.6) ** 0.5 * 0.80 + rx * 0.20 + (0.030 * rx) * (abs(math.sin(v * pleats * math.pi)) - 0.5)
        x, y, z = r * math.sin(a), -r * math.cos(a) * squash, cz + rz * w
        k = math.exp(-(((x / rx) / 0.72) ** 2 + ((w + 0.12) / 0.70) ** 2)) * (1 if y < 0 else 0.6)
        c = tones(stops, k * 0.95 * (0.86 + 0.14 * abs(math.sin(v * pleats * math.pi))))
        if art and y < 0:
            q = art(x / rx, w)
            if q:
                c = mix(c, rgb1(q[0]), q[1])
        return (cx + x, y, z), c
    return K.surface(300, pleats * 15, f, m, caps=False)


def blossom(r, at, rot=(0, 0, 0), tone='#FFB0C8', gold=None):
    pink = K.fresnel('#FF6E9C', '#FFE4EE', emit=0.38, rough=0.4, metal_=0.0)

    def petals():
        for i in range(5):
            a = i / 5 * math.tau + 0.3
            ball(1, pink, at=(math.cos(a) * r * 0.58, 0, math.sin(a) * r * 0.58), scale=(r * 0.52, r * 0.2, r * 0.44), rot=(0, -math.degrees(a), 0), detail=3)
        ball(r * 0.26, gold or rig.material('pistil', '#FFD040', rough=0.3, emit='#FFB820', emit_strength=0.5), at=(0, -r * 0.24, 0), detail=3)
    return L.group(L.collect(petals), at=at, rot=rot)


def moth_eye(fc, x, y, z, rx, rz):
    ball(1, rig.material('rim', '#1C0A2E', rough=0.1, coat=1.0), at=(x, y + 1.0, z), scale=(rx + 0.8, 4, rz + 0.8))
    o = ball(1, K.vcol(rough=0.04, metal_=0.0, coat=1.0, emit=1.0), at=(x, y - 0.6, z), scale=(rx, 3.6, rz), detail=5)
    b = max(abs(v.co.z) for v in o.data.vertices)

    def paint_(p, nr):
        p = p * (U / b)
        k = p.z
        rim_ = math.hypot(p.x, p.z)
        c = tones([(0, '#FFE070'), (0.20, '#FF9A30'), (0.38, '#E8386C'), (0.56, '#6A1C84'), (0.74, '#220A40'), (1, '#12062A')], 0.5 + 0.5 * k)
        return mix(c, rgb1('#0E0424'), ease(0.86, 0.98, rim_) * 0.8)
    tint(o, paint_)
    ball(rx * 0.32, fc.spark, at=(x - rx * 0.30, y - 4.0, z + rz * 0.36), detail=3)
    ball(rx * 0.15, fc.spark, at=(x + rx * 0.32, y - 3.9, z - rz * 0.22), detail=3)


def lanternmoth():
    f = start(18)
    fc = Face()
    lac = enamel('#C81E30', '#5A0A18', '#FF7A6A', 0.10)
    gold = engraved() if callable(globals().get('engraved')) else brass(0.12, 0.3)
    silk = K.vcol(rough=0.36, metal_=0.12, coat=0.5, emit=0.34)
    down = pelt(rough=0.8, emit=0.07, rim='#FFF4DC', fibre=0.5, coat=0.04, vary=0.12, lean=(1.2, 1.2, 5))
    cream = [(0, '#A85C30'), (0.30, '#E0A060'), (0.62, '#F8D8A4'), (1, '#FFF4DC')]
    plum = [(0, '#6A1E5C'), (0.4, '#B83A74'), (1, '#FFA68C')]
    cord = hide('#D8283C', '#6E0C1C', '#FF8A7C')
    iris = None  # noqa: F841
    for s, n in ((-1, 'wingC'), (1, 'wingD')):
        with f.part(n, (s * 7, 10, 45), flat=True):
            moth_wing(LOW_WING, low_colour, silk, (s * 6, 13, 46), s)
    for s, n in ((-1, 'wingA'), (1, 'wingB')):
        with f.part(n, (s * 7, 8, 49), flat=True):
            moth_wing(UP_WING, up_colour, silk, (s * 6, 10, 48), s, turn=0)
            for i in range(5):
                a = math.radians(38 + i * 14 - 26)
                d = (math.cos(a) * s, math.sin(a))
                lock([(s * 6, 5, 48), (s * 6 + d[0] * 9, 3, 48 + d[1] * 9), (s * 6 + d[0] * 17, 5, 48 + d[1] * 17)], 4.4, down, cream[::-1], thick=0.5, n=10)

    def tassel(x, y, z, k=1.0):
        ball(2.8 * k, gold, at=(x, y, z), detail=4)
        torus(2.2 * k, 0.8 * k, gold, at=(x, y, z - 3.0 * k))
        for i in range(14):
            a = i / 14 * math.tau
            tube([(x + 1.4 * k * math.cos(a), y + 1.4 * k * math.sin(a), z - 3 * k), (x + 2.8 * k * math.cos(a), y + 2.8 * k * math.sin(a), z - 9 * k), (x + 2.5 * k * math.cos(a), y + 2.5 * k * math.sin(a), z - 17 * k)], 0.85 * k, cord, radii=[1, 1, 0.6], res=4)
    with f.part('tassel', (0, 0, 9)):
        tube([(0, 0, 10), (0, 0, 5)], 1.0, cord)
        tassel(0, 0, 4.4, 0.72)
    with f.part('body', (0, 0, 30)):
        def art(x, w):
            # a full moon and a branch before it, brushed on the paper
            d = math.hypot(x - 0.06, (w - 0.02) * 1.18)
            if abs(d - 0.40) < 0.028:
                return '#C8301C', 0.9
            br_ = abs(w + 0.30 - 0.55 * x + 0.12 * math.sin(x * 7))
            if br_ < 0.05 * (1.1 - x) and -0.62 < x < 0.42:
                return '#5A1424', 0.92
            for bx, bw, br in ((-0.40, -0.40, 0.15), (-0.10, -0.24, 0.13), (0.22, -0.04, 0.16), (0.40, 0.14, 0.10), (-0.22, -0.55, 0.09)):
                q = math.hypot(x - bx, (w - bw) * 1.18)
                an = math.atan2(w - bw, x - bx)
                if q < br * (0.72 + 0.28 * abs(math.cos(an * 2.5))):
                    return ('#FFE070', 1.0) if q < br * 0.25 else ('#E0244C', 0.95)
            return None
        paper_lantern(0, 29, 19.5, 18.5, 11, art, 1.0)
        for z, r in ((46.6, 11.5), (11.4, 10.5)):
            lathe([(r - 3, -2.4), (r, -2.2), (r + 1.0, 0), (r, 2.2), (r - 3, 2.4)], lac, at=(0, 0, z))
            torus(r + 0.7, 0.8, gold, at=(0, 0, z + 2.0))
            torus(r + 0.7, 0.8, gold, at=(0, 0, z - 2.0))
        lathe([(0.2, -4), (4, -3.4), (8, -1), (8.4, 0.6)], gold, at=(0, 0, 9.6))
        # a deep ruff of down where paper meets moth
        rnd = random.Random(4)
        for ring, (n, r0, ln, z, w) in enumerate(((22, 13, 15, 56, 6.4), (18, 11, 12, 59, 6.0))):
            for i in range(n):
                a = i / n * math.tau + ring * 0.17
                d = Vector((math.sin(a), -math.cos(a) * 0.86, 0))
                c = Vector((0, 0, z))
                q = ln * rnd.uniform(0.85, 1.12)
                lock([tuple(c + d * (r0 - 6)), tuple(c + d * (r0 + 1.5) + Vector((0, 0, -q * 0.30))), tuple(c + d * (r0 + 3.4) + Vector((0, 0, -q * 0.72))), tuple(c + d * (r0 + 2.6) + Vector((0, 0, -q)))], w, down,
                     [(0, '#FFF6E0'), (0.45, '#FFDCA4'), (1, '#D8804C')], thick=0.8, n=14, normal=tuple(d))
    with f.part('armL', (-13, -2, 52)):
        def arm():
            K.loft([(-13, -4, 50), (-22, -9, 43), (-26, -15, 35)], [5.0, 4.4, 4.6], [5.0, 4.4, 4.6], down, n=16)
            ball(1, down, at=(-26.6, -16, 31), scale=(5.8, 5.2, 5.8))
            ball(2.4, down, at=(-22.6, -19, 32), detail=4)
        sculpt(arm, down, lambda p, nr: tones(cream, 0.45 + 0.5 * nr.z + 0.012 * (p.z - 30)), voxel=0.55, relax=3, ruffle=0.5, comb=(1, 1, 0.3))
        torus(5.0, 1.5, gold, at=(-25.6, -13.4, 37.4), rot=(24, -14, 0))
    hx, hz = 0.4, 73
    with f.part('feelers', (0, -4, 88)):
        for s in (-1, 1):
            p = K.spline([(s * 8.2, -9, 88.0), (s * 8.4, -8, 91), (s * 10, -7, 97), (s * 17, -9, 103), (s * 28, -10, 103.5), (s * 34, -10, 98)], 40)
            tube([tuple(q) for q in p[::3]], 1.1, gold, radii=[1.5] + [1.1] * 12 + [0.6])
            for i in range(7, 39):
                u = (i - 3) / 36
                q = Vector(p[i])
                t = (Vector(p[min(39, i + 1)]) - Vector(p[i - 1])).normalized()
                nrm = Vector((-t.z, 0, t.x)) * s
                ln = 8.6 * math.sin(math.pi * min(1, u * 1.02) ** 0.85) + 1.2
                for side in (-1, 1):
                    d = (nrm * side * 0.9 + t * 0.55).normalized()
                    lock([tuple(q), tuple(q + d * ln * 0.55 + Vector((0, 0.4, 0))), tuple(q + d * ln)], 1.25, silk, [(0, '#FFE0A0'), (0.45, '#FF9A48'), (1, '#D8305C')], thick=0.5, n=6)
    with f.part('head', (0, 0, 60)):
        def skull():
            ball(1, down, at=(hx, -1, hz), scale=(23, 18.6, 18.4))
            for s in (-1, 1):
                for a, ln in ((-24, 8), (-2, 9.6), (20, 8)):
                    r = math.radians(a)
                    K.loft([(hx + s * 15, -3, hz - 6 + a * 0.12), (hx + s * 21, -2.4, hz - 7 + a * 0.26), (hx + s * (21 + ln * math.cos(r)), 0, hz - 9 + a * 0.3 + ln * math.sin(r))], [6.4, 5.4, 0.5], [5, 4, 0.5], down, n=12, sides=12)
            for x, ln, a in ((-6, 9, -30), (0, 13, -4), (6.4, 9, 26)):
                r = math.radians(a)
                K.loft([(hx + x * 0.7, -6, hz + 13), (hx + x + 0.35 * ln * math.sin(r), -10, hz + 17 + ln * 0.4), (hx + x + ln * math.sin(r), -11, hz + 16.4 + ln)], [5.4, 4.0, 0.4], [4.6, 3.0, 0.4], down, n=12, sides=12)

        def tone(p, nr):
            k = 0.52 + 0.42 * nr.z - 0.10 * nr.y
            c = tones(cream, k)
            # a mask: rose on the crown, light round the eyes
            crown = ease(hz + 9, hz + 21, p.z + 0.012 * (p.x - hx) ** 2)
            c = mix(c, tones(plum, 0.5 + 0.5 * nr.z), crown * 0.92)
            tip_ = ease(21, 29, abs(p.x - hx))
            return mix(c, rgb1('#F09058'), tip_ * 0.8)
        sculpt(skull, down, tone, voxel=0.6, relax=4, ruffle=0.55, comb=(1, 1, 0.3))
        for s in (-1, 1):
            fc.open(lambda s=s: moth_eye(fc, hx + s * 9.6, -16.4, hz - 1, 8.0, 10.2))
            ball(1, fc.blush, at=(hx + s * 16.6, -13.6, hz - 10.4), scale=(3.4, 1.6, 2.2))
            fc.above(lambda s=s: tube([(hx + s * 5.4, -18.0, hz + 11.6), (hx + s * 9.6, -18.0, hz + 13.4), (hx + s * 13.8, -16.4, hz + 11.8)], 1.1, rig.material('brow', '#7A2450', rough=0.4), radii=[0.6, 1.1, 0.5]))
        ball(1, rig.material('nose', '#8A2A4C', rough=0.15, coat=1.0), at=(hx, -20.4, hz - 7.0), scale=(2.4, 1.6, 1.7), detail=4)
        fc.smile(hx, -19.6, hz - 10.8, 4.6, 1.0)
        # a golden moon on his brow
        L.group(L.collect(lambda: B.leaf([(math.cos(math.radians(a)) * 5.2, math.sin(math.radians(a)) * 5.2) for a in range(130, 411, 14)] + [(math.cos(math.radians(a)) * 4.1, 1.9 + math.sin(math.radians(a)) * 4.1) for a in range(400, 139, -14)], [(0, -4), (0, -3.6)], gold, 1.6)), at=(hx, -18.6, hz + 14.6), rot=(-24, 0, 0))
    with f.part('lids', (0, -17, 82)):
        lidm = pelt(rough=0.7, emit=0.16, rim='#FFF4DC', fibre=0.3, coat=0.04, vary=0.08, lean=(1, 1, 3))
        for s in (-1, 1):
            fc.lid(hx + s * 9.6, -16.8, hz - 1, 8.0, 10.2, lidm, rig.material('lash', '#5A1440', rough=0.3, coat=0.6))
    with f.part('grin', (0.6, -19, 62)):
        fc.grin(hx, -20.2, hz - 11.8, 5.2, 5.0)
    # the staff: a bough in flower, bent like the old lamplighter's hook
    tilt = 9
    hand = (33, -17, 46)
    hook = (17.4, 0, 42.4)
    a = math.radians(tilt)
    hang = (hand[0] + hook[0] * math.cos(a) + hook[2] * math.sin(a), hand[1], hand[2] - hook[0] * math.sin(a) + hook[2] * math.cos(a))
    with f.part('armR', (13, -2, 52)):
        def arm2():
            K.loft([(13, -4, 50), (22, -10, 44), (31, -15.6, 45)], [5.0, 4.4, 4.6], [5.0, 4.4, 4.6], down, n=16)
        sculpt(arm2, down, lambda p, nr: tones(cream, 0.45 + 0.5 * nr.z), voxel=0.55, relax=3, ruffle=0.5, comb=(0.3, 1, 1))
        torus(4.9, 1.5, gold, at=(27.6, -13.8, 44.6), rot=(0, 72, 20))
    with f.part('pole', hand):
        bark = worked('#2A1420', '#6A3440', '#A8606A', '#E0A098', rough=0.45, coat=0.4, grain='z', wear=0.7, dirt=0.6)

        def pole():
            tube([(0.6, 0, -40), (-0.8, 0, -24), (0.8, 0, -8), (-0.6, 0, 8), (0.8, 0, 22), (0, 0, 36), (1.6, 0, 47), (7, 0, 53), (13.4, 0, 52), (17.4, 0, 46), (17.4, 0, 43)], 2.5, bark, radii=[0.8, 1.05, 0.95, 1.1, 1, 1.1, 1, 0.9, 0.8, 0.6, 0.4])
            for z, q in ((-30, 1.5), (-14, -1.6), (15, 1.7), (30, -1.6)):
                ball(1.9, bark, at=(q, -0.8, z), detail=3)
            lathe([(0.4, -44), (2.6, -43), (3.2, -39), (2.8, -35)], gold)
            for z in (13, 17):
                torus(2.9, 0.9, gold, at=(0, 0, z))
            tube([(0, -1, 26), (-5, -2, 32), (-10, -2, 34), (-13, -2, 39)], 1.3, bark, radii=[1.2, 1, 0.7, 0.4])
            tube([(3, -1, 50), (0, -2, 57), (-4, -2, 60)], 1.2, bark, radii=[1.1, 0.8, 0.4])
            for x, y, z, r in ((-10, -4, 35.6, 4.4), (-13.6, -3, 41, 3.4), (-3.4, -4, 61, 4.2), (4.6, -4, 52.4, 4.8), (12, -3.6, 54.4, 3.6), (1.4, -3.6, 38, 3.6)):
                blossom(r, (x, y, z), (10, x * 9, 0))
        at_group_(pole, hand, (0, tilt, 0))
    with f.part('lantern', hang):
        def small():
            torus(2.6, 0.8, gold, at=(0, 0, -2.4), rot=(90, 0, 0))
            tube([(0, 0, -4), (0, 0, -9)], 0.9, cord)
            lathe([(0.8, -8), (3.4, -8.6), (6.6, -10.6), (6.8, -12.4)], lac)
            torus(6.6, 0.8, gold, at=(0, 0, -12.2))

            def star_(x, w):
                d = math.hypot(x, w * 0.9)
                an = math.atan2(w, x)
                return ('#D02034', 0.92) if d < 0.46 * (0.60 + 0.40 * abs(math.cos(an * 2.5 + 0.78))) and d > 0.12 else None
            paper_lantern(0, -22.4, 12.4, 10.2, 7, star_, 1.35, stops=[(0, '#C84414'), (0.2, '#FF8A28'), (0.45, '#FFC04C'), (0.7, '#FFE898'), (1, '#FFFDEC')])
            lathe([(6.8, -32), (6.6, -34), (3.4, -35.6), (0.4, -36)], lac)
            torus(6.6, 0.8, gold, at=(0, 0, -32.2))
            tassel(0, 0, -37, 0.42)
        at_group_(small, hang)
    with f.part('hand', hand):
        def paw_():
            ball(1, down, at=(hand[0] - 0.4, hand[1] - 1.4, hand[2] - 0.6), scale=(6.0, 5.4, 6.0))
            for k in range(3):
                ball(2.5, down, at=(hand[0] + 2.6, hand[1] - 5.4, hand[2] + 2.8 - k * 3.5), detail=4)
        sculpt(paw_, down, lambda p, nr: tones(cream, 0.5 + 0.5 * nr.z), voxel=0.5, relax=2, ruffle=0.4)
    with f.part('outfit', (0, -4, 54)):
        # a festival scarf, night blue with gold moons, and a bell
        navy = worked('#101A54', '#3048B4', '#6C8CF0', '#C8D8FF', rough=0.5, coat=0.3, wear=0.2, dirt=0.5)
        torus(1, 0.27, navy, at=(0, -1, 53), rot=(8, 0, 0), scale=(17.4, 15.2, 13))
        for s, ln in ((-1, 25), (1, 19)):
            K.loft([(s * 2, -18.4, 50), (s * 6, -21.4, 44), (s * 9, -21.8, 44 - ln * 0.5), (s * 11.4, -20.6, 44 - ln)], [3.2, 5.0, 5.8, 6.4], [2.2, 1.8, 1.5, 1.3], navy, n=22, normal=(0, -1, 0))
            for k in (0.32, 0.66):
                torus(1.9, 0.6, gold, at=(s * (6.6 + 4.4 * k), -23.6, 44 - ln * k), rot=(90, 0, 0))
        ball(4.6, gold, at=(0, -20.4, 49.6), detail=4)
        box(5.4, 1.6, 1.0, rig.material('slit', '#3A1408', rough=0.5), at=(0, -24.0, 48.4), bevel=0.4)
        torus(4.5, 0.6, gold, at=(0, -20.4, 50.4))
    f.point('tip', (hang[0] + 11, hang[1], hang[2] - 34))
    f.point('hang', hang)
    return f


def at_group_(fn, at, rot=(0, 0, 0)):
    return L.group(L.collect(fn), at=at, rot=rot)


def moth_extras(only=()):
    want = lambda n: not only or n in only  # noqa: E731
    if any(want(n) for n in ('flyA', 'flyB', 'flyC', 'flyD', 'flyE', 'glow', 'haloA')):
        x, y = grid(72)
        d = np.hypot(x, y)
        a = np.clip(np.exp(-(d / 0.40) ** 2) * 0.62 + np.exp(-(d / 0.13) ** 2) * 1.0, 0, 1) * np.clip((1 - d) * 4, 0, 1)
        k = np.clip(np.exp(-(d / 0.17) ** 2) * 1.3, 0, 1)[..., None]
        col = rgb('#FFB02C') * (1 - k) + rgb('#FFFCE0') * k
        fly = np.dstack([col, a * 255])
        for n, at in zip('ABCDE', ((-46, -96), (22, -116), (-60, -40), (44, -70), (-30, -14))):
            if want('fly' + n):
                paint('lanternmoth_fly' + n, fly, 17, 17, at, at, 50)
        for n, at, size_, tint_ in (('glow', (-18, -29), 104, '#FF9A2E'), ('haloA', None, 74, '#FFC04A')):
            if want(n):
                x, y = grid(120)
                d = np.hypot(x, y)
                al = np.clip(1 - d, 0, 1) ** 2.0 * 0.72
                c = np.broadcast_to(rgb(tint_), al.shape + (3,))
                hx_, hy_ = buddies_run.noted('lanternmoth', 'hang') if hasattr(buddies_run, 'noted') else json.load(open(B.BOXES))['lanternmoth_lantern']['joint']
                paint('lanternmoth_' + n, np.dstack([c, al * 255]), size_, size_, at or (hx_, hy_), at or (hx_, hy_ + 22), 40)
    if want('cocoon'):
        def big():
            lac = enamel('#C81E30', '#5A0A18', '#FF7A6A', 0.10)
            gold = engraved()

            def art(x, w):
                d = math.hypot(x, w * 1.12)
                return ('#C8301C', 0.85) if abs(d - 0.66) < 0.018 or abs(d - 0.71) < 0.008 else None
            paper_lantern(0, 46, 33, 36, 15, art, 0.9)
            for z, r in ((81, 19), (11, 18)):
                lathe([(r - 6, -3.4), (r, -3.2), (r + 1.4, 0), (r, 3.2), (r - 6, 3.4)], lac, at=(0, 0, z))
                torus(r + 0.9, 1.0, gold, at=(0, 0, z + 2.8))
                torus(r + 0.9, 1.0, gold, at=(0, 0, z - 2.8))
            torus(5, 1.4, gold, at=(0, 0, 90), rot=(90, 0, 0))
        model('lanternmoth_cocoon', big, (0, -90), px=4.2, quality=76)
    if want('sky'):
        model('lanternmoth_sky', lambda: (paper_lantern(0, 0, 9, 11.5, 6, None, 1.35, stops=[(0, '#D04A18'), (0.25, '#FF8A28'), (0.5, '#FFC04C'), (0.75, '#FFE898'), (1, '#FFFDEC')]),
                                          lathe([(3, -1), (6.6, -0.6), (6.6, 0.8), (3, 1.2)], enamel('#C81E30', '#5A0A18', '#FF7A6A', 0.10), at=(0, 0, -11.4))), px=4.5, line=0.6)
    if want('bough'):
        def bough():
            bark = worked('#22101E', '#54283A', '#8E505E', '#D08E90', rough=0.45, coat=0.3, grain='x', wear=0.6, dirt=0.6)
            tube([(-94, 0, 30), (-66, 0, 21), (-40, 0, 23), (-14, 0, 12), (10, 0, 13), (30, 0, 5)], 4.4, bark, radii=[1.5, 1.2, 1.0, 0.8, 0.6, 0.25])
            tube([(-60, 0, 21), (-46, 1, 8), (-34, 1, 4), (-26, 1, -6)], 2.4, bark, radii=[1.2, 1, 0.7, 0.3])
            tube([(-36, 0, 22), (-22, 0, 31), (-6, 0, 33), (4, 0, 40)], 2.2, bark, radii=[1.2, 1, 0.7, 0.3])
            rnd = random.Random(5)
            for x, z in ((-78, 30), (-70, 18), (-56, 27), (-46, 12), (-38, 28), (-33, 2), (-25, -7), (-20, 34), (-14, 18), (-4, 34), (5, 41), (4, 9), (14, 17), (22, 6), (31, 4), (-88, 24), (-52, 4), (-28, 25)):
                blossom(rnd.uniform(4.4, 7.2), (x, -4 - rnd.random() * 2, z + rnd.uniform(-2, 2)), (rnd.uniform(-10, 25), rnd.uniform(0, 70), 0))
        model('lanternmoth_bough', bough, (-90, -26), px=3.4, line=0.7, quality=70)


# ---------------------------------------------------------------- nutcracker: the Grand Marshal of a clockwork parade
def nutcracker():
    f = start(18)
    fc = Face()
    red = enamel('#C4162A', '#5A0614', '#FF6A5C', 0.10)
    deep = enamel('#1E2C74', '#0A1034', '#5C78E0', 0.12)
    white = worked('#CDBB9C', '#FFF6E4', '#FFFFFF', '#FFFFFF', rough=0.24, coat=0.8, wear=0.1, dirt=0.3)
    jet = rig.material('jet', '#14101E', rough=0.06, coat=1.0)
    gold = engraved()
    pale = brass(0.10, 0.2)
    wood = worked('#C87A48', '#FFC898', '#FFDCB8', '#FFF0DC', rough=0.24, coat=0.9, wear=0.1, dirt=0.2)
    rose = rig.material('rose', '#F2525A', rough=0.25, coat=0.9)
    green = rig.gem('green', '#1FD88A', glow=0.7)
    ruby = rig.gem('ruby', '#FF2C54', glow=0.7)
    wool = pelt(rough=0.6, emit=0.10, rim='#FFFFFF', fibre=0.6, coat=0.15, vary=0.10, lean=(1.4, 1.4, 5))
    snow = [(0, '#FFFFFF'), (0.6, '#FBF6FA'), (1, '#CFD2F0')]

    with f.part('cape', (0, 8, 56)):
        # a short cape, midnight outside, crimson within
        for s in (-1, 1):
            def leaf_(u, v, s=s):
                a = math.radians(12 + 86 * u) * s
                r = 11 + 15 * v ** 0.9 + 1.5 * math.sin(u * 13) * v
                return (r * math.sin(a), 6 + r * 0.42 * math.cos(a), 58 - 37 * v - 5 * math.sin(u * math.pi) * v), None
            K.surface(40, 24, leaf_, deep, wrap=False, caps=False)
            tube([leaf_(k / 30, 1.0)[0] for k in range(31)], 1.1, gold)
            tube([leaf_(1.0, k / 16)[0] for k in range(17)], 1.0, gold)
    with f.part('armL', (-10, -1, 55)):
        limb(red, [(-10, -1, 54), (-23, -4, 47), (-28, -10, 56)], 4.1, red)
        lathe([(4.2, -3), (5.8, -2.6), (6.0, 2.4), (4.4, 3)], white, at=(-28.0, -10, 56), rot=(24, 0, 0))
        torus(5.9, 0.8, gold, at=(-28.0, -9.4, 54.2), rot=(24, 0, 0))
        mitt(white, (-28.6, -12, 62.4), 5.4, 1)
    for n, s in (('legL', -1), ('legR', 1)):
        with f.part(n, (s * 5, 0, 36)):
            if s < 0:
                # the marching knee
                pts, ank, toe, rot = [(-6, 0, 37), (-14, -10, 29), (-15, -4, 15)], (-15, -5, 14), (-17, -10, 7.4), (0, -8, 0)
            else:
                pts, ank, toe, rot = [(6, 0, 37), (6.6, -1, 21), (6, 0, 12)], (6, 0, 13), (7, -5, 4.6), (0, 0, 0)
            K.loft([(pts[0][0], pts[0][1], pts[0][2] + 1), tuple((Vector(pts[0]) + Vector(pts[1])) / 2), pts[1], pts[2]], [5.6, 5.4, 5.0, 4.4], [5.6, 5.4, 5.2, 4.4], white, n=40, sides=24)

            def boot():
                lathe([(4.6, -6), (5.2, -2), (6.0, 6), (6.6, 9), (5.6, 9.4)], jet)
                torus(6.3, 0.9, gold, at=(0, 0, 8.8))
                ball(1, jet, at=(0.6, -4.6, -7.4), scale=(6.0, 10.0, 5.0))
                box(11.4, 18, 2.2, gold, at=(0.6, -4.2, -11.6), bevel=0.9)
                ball(1.7, ruby, at=(0, -6.4, 7.8), detail=4)
            L.group(L.collect(boot), at=(ank[0], ank[1], ank[2]), rot=rot)
    with f.part('body', (0, 0, 38)):
        lathe([(4, 33), (12.4, 33.4), (13.6, 35), (11.4, 41), (12.6, 48), (14.4, 54), (12, 59), (5, 62)], red)
        torus(13.2, 0.9, gold, at=(0, 0, 34.8))
        lathe([(11.8, -2.0), (12.6, -1.8), (12.6, 1.8), (11.8, 2.0)], white, at=(0, 0, 41))
        box(7.4, 2.4, 6.0, gold, at=(0, -12.8, 41), bevel=1.0)
        set_gem(1.9, 1.9, green, pale, at=(0, -14.6, 41), claws=0)
        # frogging: three braids that meet at gold buttons
        for i, z in enumerate((46.0, 50.4, 54.8)):
            w = 7.0 + i * 1.7
            r = 12.2 + i * 0.9
            for s in (-1, 1):
                tube([(s * 1.4, -r - 0.9, z), (s * w * 0.6, -r - 0.2, z + 0.9), (s * w, -r + 2.4, z + 0.5), (s * w * 1.04, -r + 2.4, z - 1.5), (s * w * 0.62, -r - 0.1, z - 0.9), (s * 1.4, -r - 0.8, z - 0.5)], 0.72, gold)
                ball(1.35, gold, at=(s * w * 1.05, -r + 2.0, z - 0.4), detail=4)
            ball(1.9, gold, at=(0, -r - 1.4, z), detail=4)
        lathe([(6, 58), (9.4, 59), (9.6, 63), (7, 64)], deep)
        torus(9.6, 0.8, gold, at=(0, 0, 60.4))
    with f.part('epaulets', (0, 0, 56)):
        # epaulettes with their fringe
        for s in (-1, 1):
            ball(1, gold, at=(s * 13.4, -1, 57.6), scale=(7.0, 7.4, 3.2), rot=(0, s * 14, 0))
            torus(6.2, 1.3, gold, at=(s * 14.0, -1, 56.6), rot=(0, s * 14, 0))
            for i in range(13):
                a = math.radians(-190 + i * 200 / 12) if s > 0 else math.radians(-170 - i * 200 / 12 + 180)
                x, y = s * 14.0 + 6.4 * math.cos(a), -1 + 6.4 * math.sin(a)
                tube([(x, y, 56), (x + s * 0.8, y * 1.04, 50.6)], 0.95, gold, radii=[1, 1.15], res=4)
    hz = 76
    with f.part('head', (0, 0, 62)):
        lathe([(5, 61.4), (14.6, 62), (17.4, 65), (18.2, 74), (17.6, 85), (15, 89), (3, 90)], wood)
        # the mouth is a dark slot with an upper row of teeth
        box(17.6, 3, 11.4, rig.material('maw', '#4A0A1C', rough=0.5), at=(0.4, -17.2, 64.0), bevel=0.8)
        for i in range(6):
            box(2.6, 1.6, 3.2, white, at=(0.4 + (i - 2.5) * 2.75, -18.8, 67.2), bevel=0.5)
        # wig: three rolls on each side
        for s in (-1, 1):
            for i, (z, r) in enumerate(((82, 5.2), (74.4, 5.8), (66.2, 5.4))):
                def roll(r=r):
                    pts = [(math.cos(t * 0.52) * r * (1 - t / 17), 0, math.sin(t * 0.52) * r * (1 - t / 17)) for t in range(0, 15)]
                    for y in (-3.2, 0, 3.2):
                        lock([(x, y - 0.12 * k, z_) for k, (x, _, z_) in enumerate(pts)], 2.9, wool, snow[::-1], thick=0.9, n=40, shape=(0.8, 1, 1, 0.9, 0.5))
                L.group(L.collect(roll), at=(s * (19.0 + (1.2 if i == 1 else 0)), -6, z), rot=(0, 0 if s > 0 else 180, 0))
        for x, s in ((-7.4, -1), (8.6, 1)):
            fc.eye(x, -15.8, 77.6, 6.0, 7.8, rig.gem('iris', '#1E8CF0', glow=0.6))
            fc.above(lambda x=x, s=s: lock([(x - s * 5.6, -20.4, 87.0), (x, -21.0, 89.4), (x + s * 7.2, -18.4, 86.0)], 2.6, wool, snow, thick=0.8, n=16, shape=(0.6, 1, 1, 0.7, 0.05)))
            ball(1, rose, at=(x + s * 6.2, -15.0, 69.2), scale=(3.8, 2.2, 3.6))
        ball(1, wood, at=(0.6, -21.4, 73.2), scale=(3.4, 4.2, 3.4))
        ball(1, rose, at=(0.6, -24.2, 72.6), scale=(2.4, 1.6, 2.2))
        # the moustache of a marshal
        for s in (-1, 1):
            for k in range(3):
                lock([(0.6 + s * 0.6, -22.0 + k * 0.3, 69.6 - k * 0.7), (0.6 + s * 7, -22.6 + k * 0.4, 68.0 - k * 1.3), (0.6 + s * 13.5, -19.6, 68.6 - k * 0.7), (0.6 + s * 18.0, -17.4, 73.4 - k * 1.2), (0.6 + s * 15.8, -18.2, 76.2 - k * 2.4)], 3.0, wool, snow, thick=0.8, n=24, shape=(0.5, 1, 1, 0.6, 0.05))
        # the shako
        lathe([(16.4, 0), (17.0, 0.6), (15.6, 9), (16.6, 19), (18.6, 23.4), (18.2, 24.6), (3, 25.6)], deep, at=(0, 0, 88))
        for z, r in ((90.2, 17.2), (109.6, 18.6)):
            torus(r, 1.35, gold, at=(0, 0, z))
        for s in (-1, 1):
            tube([(s * 16.4, -2, 107.4), (s * 11.6, -13.4, 101.6), (s * 4.6, -18.2, 98.2), (0, -19.2, 97.4)], 1.15, white)
            tube([(s * 16.6, -2, 109.0), (s * 12.4, -13.4, 105), (s * 6.4, -18.0, 102.6)], 0.8, gold)
        ball(1, jet, at=(0, -13.4, 89.4), scale=(15.6, 10.6, 2.6), rot=(16, 0, 0))
        tube([(-15.4, -12.6, 90.4), (-9.4, -20.6, 88.4), (0, -23.6, 87.4), (9.4, -20.6, 88.4), (15.4, -12.6, 90.4)], 0.9, gold)

        def badge():
            for i in range(16):
                a = i / 16 * math.tau
                ln = 9.2 if i % 2 == 0 else 6.8
                lock([(0, 0, 0), (math.cos(a) * ln * 0.6, 0, math.sin(a) * ln * 0.6), (math.cos(a) * ln, 0, math.sin(a) * ln)], 2.2, gold, [(0, '#FFFFFF'), (1, '#FFFFFF')], thick=0.6, n=8)
            set_gem(3.6, 4.4, ruby, pale, at=(0, -1.6, 0), claws=0)
        L.group(L.collect(badge), at=(0, -18.4, 100.6), rot=(-3, 0, 0))
    with f.part('jaw', (0.4, -18, 62)):
        # the lever of the jaw: chin, lower teeth, and the beard that hangs on it
        box(16.4, 5.0, 6.4, wood, at=(0.4, -18.4, 60.8), bevel=2.0)
        for i in range(6):
            box(2.6, 1.6, 2.8, white, at=(0.4 + (i - 2.5) * 2.7, -20.2, 63.6), bevel=0.5)
        for i in range(9):
            u = (i - 4) / 4
            ln = 15.5 * (1 - 0.55 * abs(u) ** 1.4)
            lock([(0.4 + u * 6.8, -20.6, 60.4), (0.4 + u * 8.4, -23.2, 60 - ln * 0.4), (0.4 + u * 6.6, -23.0, 60 - ln * 0.8), (0.4 + u * 4.2 + (1.5 if i % 2 else -1.0), -21.4, 60 - ln)], 3.7, wool, snow, thick=0.8, n=20, shape=(0.55, 1, 0.9, 0.55, 0.04))
    with f.part('plume', (0, 0, 112)):
        rnd = random.Random(8)
        fire = [(0, '#6A0414'), (0.36, '#B80C28'), (0.66, '#E8283C'), (0.88, '#FF8A6A'), (1, '#FFF0D8')]
        for layer, (n, high, wide, y, w) in enumerate(((13, 23, 16, 2, 3.5), (12, 18.5, 13, -1.4, 3.2), (9, 13, 9, -4.2, 2.8))):
            for i in range(n):
                u = (i / (n - 1)) * 2 - 1
                h = high * (1 - 0.42 * abs(u) ** 1.6) * rnd.uniform(0.94, 1.08)
                x = u * wide
                curl = 3.6 * (1 if u >= 0 else -1) * (0.5 + abs(u))
                lock([(u * 1.4, y, 110), (x * 0.55, y - 0.6, 110 + h * 0.42), (x * 0.92, y - 1.0, 110 + h * 0.80), (x + curl * 0.6, y - 1.6, 110 + h * 0.98), (x + curl * 1.5, y - 2.4, 110 + h * 0.90)], w, wool, fire, thick=0.62, n=26, shape=(0.4, 0.95, 1, 0.7, 0.06))
        lathe([(1.6, 0), (3.6, 0.8), (4.4, 3.6), (3.0, 6)], gold, at=(0, -3, 108.6))
        set_gem(2.0, 2.0, green, pale, at=(0, -7.6, 111.8), claws=0)
    with f.part('lids', (0, -13, 85)):
        lash = rig.material('lash', '#5A2412', rough=0.2, coat=1.0)
        for x in (-7.4, 8.6):
            fc.lid(x, -15.8, 77.6, 6.0, 7.8, wood, lash)
    with f.part('armR', (10, -1, 55)):
        limb(red, [(10, -1, 54), (21, -7, 48), (30, -12, 53)], 4.1, red)
        lathe([(4.2, -3), (5.8, -2.6), (6.0, 2.4), (4.4, 3)], white, at=(30.4, -12.4, 53.4), rot=(0, 62, -20))
        torus(5.9, 0.8, gold, at=(29.0, -12, 52.6), rot=(0, 62, -20))
    a = math.radians(40)
    tip = (36 + 40 * math.sin(a), -16, 55 + 40 * math.cos(a))
    with f.part('baton', (36, -16, 55)):
        def mace():
            cyl(1.9, 42, white, at=(0, 0, 15), bevel=0.5)
            K.loft([(2.1 * math.cos(k * 0.62), 2.1 * math.sin(k * 0.62), -4 + k * 0.62) for k in range(61)], [0.75] * 4, [0.75] * 4, red, n=220, sides=8)
            ball(4.0, gold, at=(0, 0, -9), detail=4)
            torus(2.8, 0.9, gold, at=(0, 0, -5))
            lathe([(1.8, 30), (3.6, 32), (2.8, 34), (4.8, 36.4), (5.4, 38.4), (4.0, 39.4)], gold)
        L.group(L.collect(mace), at=(36, -16, 55), rot=(0, 40, 0))
        for s in (-1, 1):
            tube([(36 + 30 * math.sin(a), -18, 55 + 30 * math.cos(a)), (36 + 30 * math.sin(a) + 3 + s * 2, -19, 55 + 30 * math.cos(a) - 9), (36 + 30 * math.sin(a) + 2 + s * 4, -18, 55 + 30 * math.cos(a) - 16)], 1.0, gold)
            ball(1.8, ruby, at=(36 + 30 * math.sin(a) + 2 + s * 4, -18, 55 + 30 * math.cos(a) - 18), detail=4)
    with f.part('nut', tip, flat=False):
        L.group(L.collect(lambda: walnut_(8.8, leaf_gold(), pale)), at=(tip[0] + 3.2, -17, tip[2] + 4.4), rot=(0, 40, 0))
    with f.part('hand', (36, -18, 55)):
        mitt(white, (35.5, -19, 54), 5.6, -1)
    with f.part('outfit', (0, -14, 50)):
        # the sash of the great order, and its star
        silk = K.vcol(rough=0.32, metal_=0.1, coat=0.5, emit=0.14)
        K.loft([(-12.4, -7.4, 57), (-7, -15.2, 52), (0, -17.4, 46.6), (7.4, -14.6, 41), (12.4, -7.4, 36.4)], [3.4, 3.8, 4.0, 3.8, 3.4], [0.8] * 5, silk, n=40, normal=(0, -1, 0), colors=['#1FA874', '#38E0A0', '#1FA874'])

        def order():
            extrude(soft(star_points(8.2, 4.0), 1), 2.2, gold, bevel=0.8)
            set_gem(2.8, 2.8, rig.gem('b', '#2C9CFF', glow=0.8), pale, at=(0, -2.0, 0), claws=0)
        L.group(L.collect(order), at=(6.8, -18.2, 40.6), rot=(0, 10, 0))
    f.point('tip', tip)
    return f


def leaf_gold():
    return worked('#A8620C', '#FFC23A', '#FFE58A', '#FFFFFF', metal=0.75, rough=0.16, coat=0.8, wear=0.9, dirt=0.6)


def walnut_(r, gold, pale):
    """A walnut of gold: two halves, a seam, furrows."""
    def f(u, v):
        a, b = u * math.tau, v * math.pi
        x, y, z = math.sin(b) * math.cos(a), math.sin(b) * math.sin(a), math.cos(b)
        q = noise.noise(Vector((x * 2.4, y * 2.4, z * 1.5)) * 1.3)
        w = noise.noise(Vector((x * 5, y * 5, z * 2.6)))
        k = 1 - 0.11 * abs(math.sin(q * 11)) ** 0.5 - 0.03 * w + 0.10 * math.exp(-(x / 0.10) ** 2) + 0.10 * max(0, z) ** 8
        return (x * r * 0.94 * k, y * r * 0.94 * k, z * r * 1.10 * k), None
    K.surface(120, 70, f, gold, caps=False)


def march_extras(only=()):
    want = lambda n: not only or n in only  # noqa: E731
    for i, n in enumerate('ABCDEF'):
        if want('leaf' + n):
            at = ((-52, -120), (-30, -136), (-4, -128), (22, -140), (44, -122), (60, -104))[i]

            def leaf_(i=i):
                rnd = random.Random(40 + i)
                pts = [(4.6 * math.cos(a) * rnd.uniform(0.75, 1.15), 3.6 * math.sin(a) * rnd.uniform(0.75, 1.15)) for a in (k / 7 * math.tau for k in range(7))]
                o = extrude(pts, 0.7, leaf_gold(), bevel=0.2, rot=(14 * (i - 2), 10, i * 25))
                return o
            model('nutcracker_leaf' + n, leaf_, at, line=0.5, px=4, at=at)
    if want('shell'):
        def shell_():
            g = leaf_gold()

            def f(u, v):
                a, b = u * math.pi + math.pi / 2, v * math.pi
                x, y, z = math.sin(b) * math.cos(a), math.sin(b) * math.sin(a), math.cos(b)
                q = noise.noise(Vector((x * 2.4, y * 2.4, z * 1.5)) * 1.3)
                w = noise.noise(Vector((x * 6, y * 6, z * 3)))
                k = 1 - 0.10 * abs(math.sin(q * 11)) ** 0.5 - 0.03 * w + 0.07 * math.exp(-(x / 0.07) ** 2) + 0.10 * max(0, z) ** 8
                return (x * 42 * k, y * 42 * k, z * 49 * k), None
            K.surface(120, 110, f, g, wrap=False, caps=False)
        model('nutcracker_shell', shell_, (0, 0), px=3.8, quality=74, at=(0, -50))
    if want('lamp'):
        def lamp():
            g = engraved()
            lathe([(0.8, 20), (1.6, 14), (4.4, 10), (2.0, 5), (6.6, 0), (2.4, -5), (3.6, -8), (0.4, -11)], g)
            for i in range(7):
                a = math.radians(-90 + (i - 3) * 38)
                x, y = 27 * math.cos(a), 10 * math.sin(a)
                sx = (i - 3) / 3
                x = sx * 29
                y = -10 * (1 - sx * sx)
                tube([(0, 0, 1), (x * 0.5, y, -6), (x, y, -1), (x, y, 3)], 1.1, g, radii=[1.4, 1.1, 1, 0.8])
                lathe([(0.4, -1), (3.2, 0), (3.4, 1)], g, at=(x, y, 3))
                cyl(1.3, 6, rig.material('wax', '#FFF6E0', rough=0.4), at=(x, y, 7), bevel=0.3)
                ball(1, glow('#FFD25A', 2.2, base='#FFF3C0'), at=(x, y, 13), scale=(1.7, 1.7, 3.0), detail=3)
                L.jewel(1.6, 2.6, rig.gem('drop', '#BFE8FF', glow=0.5), at=(x * 0.55, y - 2, -11), rot=(0, 0, 0), sides=6)
        model('nutcracker_lamp', lamp, (0, -20), px=4, line=0.6)


# ---------------------------------------------------------------- conductor: a clockwork maestro in red lacquer, a horn on his back
def conductor():
    f = start(18)
    fc = Face()
    red = enamel('#C81428', '#5A0614', '#FF6A5C', 0.12)
    wine = enamel('#7A0C22', '#34040E', '#E04A54', 0.10)
    white = worked('#CDBB9C', '#FFF6E4', '#FFFFFF', '#FFFFFF', rough=0.24, coat=0.8, wear=0.1, dirt=0.3)
    jet = rig.material('jet', '#1A1018', rough=0.06, coat=1.0)
    gold = engraved()
    pale = brass(0.10, 0.2)
    skin = worked('#A8641A', '#F2B64A', '#FFDC8C', '#FFF8DC', metal=0.8, rough=0.15, coat=0.8, wear=0.5, dirt=0.4)
    teal = rig.gem('teal', '#19D8C0', glow=0.7)
    wool = pelt(rough=0.3, emit=0.16, rim='#FFFFFF', fibre=0.5, coat=0.7, vary=0.08, lean=(1.4, 1.4, 5))
    hair = [(0, '#8A4410'), (0.3, '#E89A2C'), (0.62, '#FFE09A'), (1, '#FFFDF0')]
    with f.part('horn', (-12, 12, 60)):
        # a gramophone horn grows out of his back: eight lacquered petals with brass between them
        def bell():
            def cone(u, v):
                a = u * math.tau
                k = abs(math.sin(a * 4)) ** 0.7
                r = 3.4 + 23.5 * v ** 2.5 * (0.90 + 0.12 * k)
                return (r * math.cos(a), r * math.sin(a), 38 * v ** 0.85 + 1.8 * k * v ** 3), None
            K.surface(192, 40, cone, red, caps=False)
            for i in range(8):
                a = i * math.pi / 4
                tube([((3.6 + 21.4 * v ** 2.5) * math.cos(a), (3.6 + 21.4 * v ** 2.5) * math.sin(a), 38 * v ** 0.85) for v in (0, .3, .5, .7, .85, .95, 1)], 0.95, gold)
            tube([cone(k / 96, 1.0)[0] for k in range(97)], 1.4, gold)
            ball(6.5, glow('#FFC24A', 0.9, base='#FFE9A8'), at=(0, 0, 5), detail=4)
        L.group(L.collect(bell), at=(-24, 13, 80), rot=(56, -30, 0)).scale = (1.22, 1.22, 1.22)
        tube([(-6, 11, 46), (-12, 16, 54), (-19, 17, 66), (-24, 14, 80)], 3.4, gold, radii=[1, 1, 1.05, 1.15])
        for z in (56, 66):
            torus(4.4, 1.0, pale, at=(-13 - (z - 56) * 0.2, 16.6, z), rot=(0, -12, 0))
    with f.part('tails', (0, 6, 42)):
        # the two tails of the coat, brass hem and lining
        for s in (-1, 1):
            def tail_(u, v, s=s):
                w = 10.5 * (1 - 0.72 * v ** 2.2)
                return (s * (2.2 + w * u + 9 * v ** 1.5), 7 + 6 * v + 2 * math.sin(u * 3.1), 45 - 35 * v + 3 * u * v), None
            K.surface(24, 30, tail_, red, wrap=False, caps=False)
            tube([tail_(0, k / 20)[0] for k in range(21)] + [tail_(k / 8, 1)[0] for k in range(1, 9)] + [tail_(1, 1 - k / 20)[0] for k in range(21)], 1.05, gold)
    with f.part('armL', (-10, -1, 55)):
        limb(red, [(-10, -1, 54), (-23, -4, 47), (-29, -10, 57)], 4.3, red)
        lathe([(4.4, -3), (6.2, -2.6), (6.4, 2.4), (4.6, 3)], white, at=(-29.0, -10, 57), rot=(24, 0, 0))
        torus(6.2, 0.9, gold, at=(-29.0, -9.4, 55), rot=(24, 0, 0))
        mitt(white, (-29.6, -12, 63.6), 5.7, 1)
    for n, s in (('legL', -1), ('legR', 1)):
        with f.part(n, (s * 5, 0, 36)):
            pts = [(s * 5.6, 0, 37), (s * 7.0, -1, 22), (s * 7.4, 0, 11)]
            K.loft([pts[0], (s * 6.2, -0.6, 30), pts[1], pts[2]], [5.6, 5.4, 5.0, 4.4], [5.6, 5.4, 5.2, 4.4], wine, n=40, sides=24)
            tube([(s * 11.0, -1, 34), (s * 12.0, -2, 22), (s * 11.6, -1, 11)], 0.8, gold)
            ball(1, gold, at=(pts[1][0], -3.6, 22), scale=(4.4, 3.4, 4.4))

            def shoe():
                lathe([(4.8, -4), (5.4, 0), (5.6, 3), (4.6, 3.6)], white)
                ball(1, jet, at=(0.6, -4.6, -5.2), scale=(6.4, 10.4, 5.2))
                box(12, 18.6, 2.2, gold, at=(0.6, -4.2, -9.4), bevel=0.9)
                box(5, 2, 3.6, gold, at=(0.6, -11, -1.6), rot=(-34, 0, 0), bevel=0.8)
            L.group(L.collect(shoe), at=(pts[2][0], 0, 11), rot=(0, 0, s * 10))
    with f.part('body', (0, 0, 38)):
        lathe([(4, 33), (12.0, 33.4), (13.0, 35), (11.6, 41), (12.8, 48), (14.6, 54), (12, 59), (5, 62)], red)
        # shirt front with a small round window on his works
        K.loft([(0, -9.0, 58), (0, -12.6, 51), (0, -11.4, 42), (0, -11.4, 37)], [6.4, 7.6, 5.2, 1.2], [3.4, 3.2, 2.6, 1], white, n=40, normal=(0, -1, 0))
        for s in (-1, 1):
            K.loft([(s * 4.6, -12.0, 60), (s * 9.0, -13.0, 53), (s * 6.6, -13.8, 45), (s * 2.6, -13.6, 37)], [2.4, 4.4, 3.4, 1.4], [1.0, 1.2, 1.2, 0.9], wine, n=36, normal=(0, -1, 0))
            tube([(s * 5.8, -13.6, 59), (s * 12.2, -12.2, 52.6), (s * 9.4, -13.8, 45), (s * 3.4, -14.8, 36.6)], 0.8, gold)
            for z in (41, 36.6):
                ball(1.6, gold, at=(s * 7.4, -12.4, z), detail=4)
        gear(5.0, 10, 1.8, gold, at=(0, -15.4, 46.6))
        ball(2.0, teal, at=(0, -16.6, 46.6), detail=4)
        torus(12.9, 1.0, gold, at=(0, 0, 34.6))
        lathe([(6, 58), (8.6, 59), (8.2, 64), (6, 64.4)], white)
    hz = 78
    with f.part('head', (0, 0, 62)):
        ball(1, skin, at=(0, -1, hz), scale=(19.4, 18.4, 18.0))
        lathe([(10, 0), (12, 1), (11, 3)], gold, at=(0, 0, 60.6))
        for s in (-1, 1):
            # ears are little brass horns
            lathe([(1.6, 0), (2.2, 4), (5.6, 7.4), (6.2, 7.8), (4.6, 7.2), (1.4, 4.4)], gold, at=(s * 17.6, 0, 76), rot=(0, s * 84, 0))
        rnd = random.Random(5)
        # a maestro's mane: locks of drawn brass thrown up and back
        for layer, (n, y, h, w) in enumerate(((15, 8, 25, 5.4), (12, 3, 21, 5.0), (9, -2, 16, 4.6))):
            for i in range(n):
                u = (i / (n - 1)) * 2 - 1
                a = u * (1.62 - layer * 0.36) + 0.06 * layer
                q = Vector((math.sin(a), 0, math.cos(a)))
                b = Vector((0, y, hz + 1)) + Vector((q.x * 17.4, 0, q.z * (15.4 + layer * 0.9)))
                ln = h * rnd.uniform(0.74, 1.2) * (1 - 0.25 * abs(u))
                c = Vector((q.z, 0, -q.x)) * (0.85 if u > -0.3 else -0.7)
                lock([tuple(b - q * 3), tuple(b + q * ln * 0.45 + Vector((0, -1.4, 0))), tuple(b + q * ln * 0.85 + c * ln * 0.36), tuple(b + q * ln + c * ln * 0.95)], w, wool, hair, thick=0.8, n=30, shape=(0.7, 1, 0.8, 0.45, 0.03))
        for x, s in ((-7.6, -1), (8.2, 1)):
            fc.eye(x, -15.6, hz + 0.6, 6.4, 8.2, rig.gem('iris', '#12B8A8', glow=0.6))
            fc.above(lambda x=x, s=s: lock([(x - s * 6.4, -20.2, hz + 10.0), (x, -21.0, hz + 13.4), (x + s * 8.6, -17.2, hz + 11.2)], 3.0, wool, hair[::-1], thick=0.8, n=16, shape=(0.6, 1, 1, 0.7, 0.05)))
            ball(1, fc.blush, at=(x + s * 6.6, -14.6, hz - 7.6), scale=(3.6, 2.0, 2.4))
        torus(8.6, 1.0, gold, at=(8.2, -20.6, hz + 0.6), rot=(90, 0, 8), scale=(1, 1.12, 1))
        tube([(16.6, -18, hz - 2), (18.6, -14, hz - 12), (15, -10, hz - 20)], 0.55, gold)
        ball(1, gold, at=(0.4, -20.6, hz - 4.4), scale=(3.2, 3.6, 2.8))
        for s in (-1, 1):
            for k in range(2):
                lock([(0.4 + s * 0.4, -20.8, hz - 7.4 - k), (0.4 + s * 5.2, -21.4, hz - 8.8 - k), (0.4 + s * 10.4, -18.6, hz - 7.0 - k), (0.4 + s * 12.6, -16.8, hz - 3.0 - k)], 2.7, wool, hair, thick=0.8, n=20, shape=(0.6, 1, 1, 0.6, 0.05))
    with f.part('lids', (0, -13, hz + 8)):
        for x in (-7.6, 8.2):
            fc.lid(x, -15.6, hz + 0.6, 6.4, 8.2, skin, rig.material('lash', '#5A2412', rough=0.2, coat=1.0))
    with f.part('grin', (0, -18, hz - 9)):
        fc.grin(0.4, -20.4, hz - 13.0, 5.4, 4.4)
    with f.part('armR', (10, -1, 55)):
        limb(red, [(10, -1, 54), (21, -7, 48), (30, -12, 53)], 4.3, red)
        lathe([(4.4, -3), (6.2, -2.6), (6.4, 2.4), (4.6, 3)], white, at=(30.4, -12.4, 53.4), rot=(0, 62, -20))
        torus(6.2, 0.9, gold, at=(29.0, -12, 52.6), rot=(0, 62, -20))
    a = math.radians(40)
    tip = (36 + 40 * math.sin(a), -16, 55 + 40 * math.cos(a))
    with f.part('baton', (36, -16, 55)):
        def stick():
            lathe([(0.4, -13), (3.4, -11.6), (4.2, -8.4), (3.0, -4.6), (1.8, -1), (2.4, 4), (1.6, 7)], red)
            torus(2.3, 0.9, gold, at=(0, 0, 5.4))
            tube([(0, 0, 5), (0, 0, 24), (0, 0, 40)], 1.35, white, radii=[1.15, 1, 0.7])
            ball(2.8, teal, at=(0, 0, 40.6), detail=4)
            torus(2.0, 0.8, gold, at=(0, 0, 38.0))
            # a treble clef's curl of brass winds round the stick
            K.loft([((2.6 - k * 0.02) * math.cos(k * 0.6), (2.6 - k * 0.02) * math.sin(k * 0.6), 8 + k * 0.46) for k in range(50)], [0.6] * 4, [0.6] * 4, gold, n=180, sides=8)
        L.group(L.collect(stick), at=(36, -16, 55), rot=(0, 40, 0))
    with f.part('hand', (36, -18, 55)):
        mitt(white, (35.5, -19, 54), 5.9, -1)
    with f.part('outfit', (0, -14, 58)):
        # a great bow tie
        for s in (-1, 1):
            K.loft([(s * 1.4, -17.4, 58.6), (s * 5.4, -18.0, 58.8), (s * 11.4, -15.8, 59)], [1.8, 3.6, 5.2], [1.6, 2.2, 1.6], jet, n=20, normal=(0, -1, 0))
            tube([(s * 11.6, -16.6, 63.8), (s * 12.4, -16.4, 59), (s * 11.6, -16.6, 54.2)], 0.7, gold)
        set_gem(2.6, 2.6, teal, pale, at=(0, -19.6, 58.8), claws=0)
    f.point('tip', tip)
    return f


NOTES = {'noteA': ((-34, -112), 1), 'noteB': ((2, -132), 2), 'noteC': ((38, -118), 3)}


def conductor_extras(only=()):
    def note(kind):
        g = engraved(0.14)

        def head(x):
            ball(1, g, at=(x, 0, -6), scale=(5.4, 3.0, 4.2), rot=(0, -22, 0))
        if kind == 2:
            head(-7), head(8)
            for x in (-2.6, 12.4):
                tube([(x, 0, -5), (x, 0, 13)], 1.25, g)
            box(17, 3.4, 4.4, g, at=(4.9, 0, 12.6), bevel=1.2)
        else:
            head(-2)
            tube([(2.4, 0, -5), (2.4, 0, 14)], 1.25, g)
            K.loft([(2.4, 0, 14), (6.4, 0, 8), (10, 0, 4), (8.4, 0, -2)], [1.0, 2.6, 2.0, 0.3], [1.2, 1.6, 1.3, 0.3], g, n=20)
            if kind == 3:
                K.loft([(2.4, 0, 9), (6.4, 0, 3.6), (9.4, 0, 0), (8, 0, -5)], [0.9, 2.2, 1.6, 0.3], [1.2, 1.5, 1.2, 0.3], g, n=20)
    for n, (at, kind) in NOTES.items():
        if not only or n in only:
            model('conductor_' + n, lambda kind=kind: note(kind), at, line=0.8, px=4, at=at)


# ---------------------------------------------------------------- blossomkit: an otter in cherry blossom, a paper lantern on his tail
def blossomkit():
    f = start(8)
    fc = Face()
    fur = pelt(rough=0.55, emit=0.16, rim='#FFE8F2', fibre=0.45, coat=0.12, vary=0.12, lean=(5, 5, 1.2))
    pink = [(0, '#D8487E'), (0.4, '#FF8AB4'), (0.75, '#FFB8D2'), (1, '#FFE2EC')]
    cream = [(0, '#F2A8C4'), (0.45, '#FFE4EC'), (1, '#FFFFFF')]
    gold = engraved()
    bark = worked('#4A2230', '#8A4A50', '#C07A70', '#E8B0A0', rough=0.5, coat=0.3, wear=0.4, dirt=0.7)
    pad = K.fresnel('#FF5C94', '#FFD4E4', emit=0.35, rough=0.25, metal_=0.0)
    leaf = K.fresnel('#4FA83C', '#D8F4A0', emit=0.2, rough=0.4, metal_=0.0)

    def coat(p, nr):
        return tones(pink, 0.52 + 0.34 * nr.z - 0.16 * nr.y)
    with f.part('floe', (0, 0, 2)):
        # an old bough in flower
        K.loft([(-58, 2, 6), (-34, 0, 3.4), (0, -2, 4.6), (30, 0, 3.4), (54, 2, 8)], [2.6, 5.2, 6.0, 5.0, 2.2], [3, 6.6, 7.4, 6, 2.2], bark, n=70, sides=24)
        tube([(38, 0, 5), (50, -4, 13), (56, -4, 21)], 1.9, bark, radii=[1.2, 0.9, 0.5])
        tube([(-44, 0, 6), (-57, -4, 13), (-64, -5, 11)], 1.8, bark, radii=[1.2, 0.8, 0.4])
        rnd = random.Random(4)
        for x, y, z, r in ((-60, -7, 12, 6.0), (-49, -8, 8.6, 7.4), (-37, -9, 5.2, 6.2), (-20, -10, 3.6, 5.2), (22, -9, 4.4, 5.6), (36, -8, 6.0, 7.4), (47, -7, 12, 6.6), (56, -7, 21, 5.8), (53, -5, 6, 5.6), (-28, -9, 8.6, 4.6)):
            blossom(r, (x, y, z), (rnd.uniform(-20, 5), rnd.uniform(-40, 40), rnd.uniform(-20, 20)))
        for x, z, a in ((-53, 15, -40), (42, 14, 30), (51, 25, 10), (-42, 12, 20), (28, 9, 40)):
            ball(1, leaf, at=(x, -4, z), scale=(2.6, 1, 5.4), rot=(0, a, 0), detail=3)
    tail_path = [(-26, 6, 18), (-44, 7, 15), (-58, 7, 26), (-59, 7, 46), (-48, 7, 64), (-34, 7, 74)]
    with f.part('tail', (-34, 6, 20)):
        def brush():
            K.loft(tail_path, [10, 12, 14, 14.5, 12, 5], [9, 10, 11, 11, 9, 4], fur, n=70, sides=26)
            rnd = random.Random(9)
            for i in range(5):
                p = Vector(tail_path[4])
                K.loft([tuple(p + Vector((rnd.uniform(-6, 6), -3, 0))), tuple(p + Vector((8 + i * 1.4, -4, 9 - i * 4))), tuple(p + Vector((17 + i, -3, 17 - i * 6.4)))], [6, 4.4, 0.6], [5, 3.6, 0.5], fur, n=14, sides=12)

        def bands(p, nr):
            # white and pink in rings, softly
            d = math.atan2(p.z - 40, p.x + 28)
            k = 0.5 + 0.5 * math.sin(d * 7.5)
            k = ease(0.35, 0.65, k)
            return mix(tones(pink, 0.5 + 0.3 * nr.z - 0.2 * nr.y), tones(cream, 0.6 + 0.3 * nr.z - 0.2 * nr.y), k)
        sculpt(brush, fur, bands, voxel=0.8, relax=5, ruffle=1.0, comb=(0.6, 1, 0.6))
        for x, z, r in ((-58, 36, 5.4), (-45, 18, 4.6)):
            blossom(r, (x, -5.6, z), (0, 20, 0))
        tube([(-33, 2, 76), (-24, 0, 81), (-14, 0, 82), (-9, 0, 78)], 1.5, bark, radii=[1.2, 1, 0.8, 0.7])
    with f.part('lantern', (-9, 0, 78)):
        # paper with one spray of blossom painted on it
        def art(x, w):
            for cx, cw, r in ((-0.34, 0.12, 0.24), (0.2, -0.22, 0.28), (0.42, 0.34, 0.18)):
                d = math.hypot(x - cx, (w - cw) * 1.25)
                a = math.atan2(w - cw, x - cx)
                if d < r * (0.72 + 0.28 * abs(math.cos(a * 2.5))):
                    return ('#FFE070' if d < r * 0.26 else '#F0508C', 0.85)
            return None
        tube([(-9, 0, 78), (-9, 0, 73)], 0.7, gold)
        paper_lantern(-9, 60, 11.5, 11.6, 6, art, 1.15, 1.0, [(0, '#E0487C'), (0.2, '#FF8EA8'), (0.45, '#FFC8B0'), (0.7, '#FFE8B8'), (1, '#FFFBE4')])
        for z in (71.6, 48.4):
            lathe([(3.2, -1.2), (6.0, -0.8), (6.0, 0.8), (3.2, 1.2)], gold, at=(-9, 0, z))
        tube([(-9, 0, 48), (-9, 0, 43)], 0.8, gold)
        for k in range(-2, 3):
            tube([(-9, -0.5, 43.6), (-9 + k * 0.9, -0.6, 38), (-9 + k * 1.3, -0.4, 34)], 0.75, pad, radii=[1, 1.1, 0.8])
        ball(2.0, gold, at=(-9, -0.4, 43.4), detail=4)
    for n, x, y, z in (('footL', -40, 6, 38), ('footR', -31, -14, 33)):
        with f.part(n, (x + 5, y, z - 14)):
            def foot():
                K.loft([(x + 8, y, z - 17), (x + 2, y - 1, z - 6), (x, y - 1, z)], [7.4, 6.6, 7.0], [7, 6, 5.4], fur, n=14)
                ball(1, fur, at=(x, y - 1.5, z + 3), scale=(9.6, 5.2, 10), rot=(0, -14, 0))
                for k in (-1, 0, 1):
                    ball(1, fur, at=(x + k * 5.8 - 1.8, y - 2, z + 11 - abs(k) * 2.2), scale=(3.6, 3.8, 4.6), detail=4)
            sculpt(foot, fur, coat, voxel=0.6, relax=3)
            for k in (-1, 0, 1):
                ball(1, pad, at=(x + k * 5.6 - 1.8, y - 5.4, z + 10.8 - abs(k) * 2.2), scale=(2.0, 1.2, 2.4), detail=4)
            ball(1, pad, at=(x - 0.4, y - 6.2, z + 1.8), scale=(5.0, 1.8, 4.2), detail=4)
    with f.part('body', (-6, 0, 16)):
        def trunk():
            K.loft([(-40, 2, 21), (-24, 1, 18.8), (-4, 0, 18.6), (14, -1, 23), (28, -2, 36)], [8, 15.4, 15.8, 15.6, 14.8, 12], [8, 15, 16.6, 16, 14, 12], fur, n=60, sides=32)
            ball(1, fur, at=(29, -2, 38), scale=(13.4, 12.4, 12))
            ball(1, fur, at=(-36, 1, 21), scale=(12, 12.8, 12))
        sculpt(trunk, fur, coat, voxel=0.8, relax=5, ruffle=0.7, comb=(0.25, 1, 1))

        def belly():
            K.loft([(-32, -6, 25), (-20, -8.4, 25), (-2, -9, 25), (13, -9.4, 29), (26, -9, 41)], [3, 8.6, 10, 10, 9, 6], [4, 9.0, 10.4, 10.2, 9, 6], fur, n=50, sides=28)
        sculpt(belly, fur, lambda p, nr: tones(cream, 0.6 + 0.5 * nr.z - 0.1 * nr.y), voxel=0.7, relax=5, ruffle=0.7, comb=(0.25, 1, 1))
        for x, z, r in ((-27, 10.0, 5.0), (-8, 7.4, 4.0), (10, 11.6, 4.6)):
            blossom(r, (x, -16.4, z), (24, x, 0))
        rnd = random.Random(3)
        for i in range(17):
            a = math.radians(-100 + i * 12.5)
            d = Vector((math.sin(a), -math.cos(a), 0))
            c = Vector((30, -2, 45))
            ln = rnd.uniform(9, 14)
            lock([tuple(c + d * 9), tuple(c + d * 14 + Vector((0, 0, -ln * 0.35))), tuple(c + d * 16.5 + Vector((0, 0, -ln)))], 5.4, fur, [(0, '#FFFFFF'), (0.6, '#FFF0F4'), (1, '#FFB4CC')], thick=0.6, n=12, normal=tuple(d))
    with f.part('armL', (14, -8, 33)):
        def arm():
            K.loft([(17, -14, 30), (8, -21, 33), (-3, -21, 33)], [5.6, 5.0, 5.4], [5.6, 5.0, 5.4], fur, n=14)
            ball(1, fur, at=(-5, -21.4, 33), scale=(6.8, 5.8, 6.4))
            for k in (-1, 0, 1):
                ball(2.9, fur, at=(-10, -23, 33 + k * 3.8), detail=4)
        sculpt(arm, fur, coat, voxel=0.55, relax=3)
    hx, hy, hz = 31, -8, 58
    with f.part('head', (30, -2, 40)):
        def skull():
            ball(1, fur, at=(hx, hy, hz), scale=(24.5, 20, 21))
            for s_ in (-1, 1):
                ball(1, fur, at=(hx + s_ * 20, hy + 3, hz + 13.8), scale=(7.4, 4.8, 7.6), detail=4)
        sculpt(skull, fur, coat, voxel=0.7, relax=5, ruffle=0.35)
        for s_ in (-1, 1):
            ball(1, pad, at=(hx + s_ * 20.6, hy - 1.2, hz + 14.0), scale=(4.0, 1.8, 4.4), detail=4)

        def mask():
            ball(1, fur, at=(hx, hy - 6.4, hz - 5), scale=(20.4, 15, 14.0))
            for s_ in (-1, 1):
                ball(1, fur, at=(hx + s_ * 9.6, hy - 9.6, hz + 5.4), scale=(9.6, 9.8, 10.6))
                ball(1, fur, at=(hx + s_ * 5, hy - 18.4, hz - 7.8), scale=(7.4, 6.2, 6.0))
                for dz, ln, a in ((0, 11, -4), (-6, 13, 14), (-12, 11, 34)):
                    r = math.radians(a)
                    K.loft([(hx + s_ * 14, hy - 7, hz + dz), (hx + s_ * 20, hy - 6, hz + dz - 1), (hx + s_ * (19 + ln * math.cos(r)), hy - 3, hz + dz - ln * math.sin(r))], [5.4, 4.4, 0.4], [4.6, 3.4, 0.4], fur, n=12, sides=12)
        sculpt(mask, fur, lambda p, nr: tones(cream, 0.72 + 0.36 * nr.z - 0.14 * nr.y - 0.02 * max(0, abs(p.x - hx) - 20) * 1.2), voxel=0.6, relax=4, ruffle=0.35)
        ball(1, rig.material('nose', '#8A1C48', rough=0.08, coat=1.0), at=(hx, hy - 24.6, hz - 3.2), scale=(4.6, 3.1, 3.4))
        ball(0.9, fc.spark, at=(hx - 1.4, hy - 27.4, hz - 1.8), scale=(1.5, 0.6, 0.9), detail=3)
        iris = rig.gem('iris', '#E0327C', glow=0.55)
        for s_ in (-1, 1):
            fc.eye(hx + s_ * 9.8, hy - 18.8, hz + 5.4, 7.5, 9.6, iris)
            ball(1, fc.blush, at=(hx + s_ * 16.4, hy - 17.0, hz - 7.0), scale=(3.8, 1.6, 2.4))
            fc.above(lambda s_=s_: tube([(hx + s_ * 3.4, hy - 20.4, hz + 15.4), (hx + s_ * 9, hy - 19.6, hz + 17.4), (hx + s_ * 16.0, hy - 16.6, hz + 14.6)], 1.5, rig.material('brow', '#C8407C', rough=0.3, coat=0.6), radii=[0.5, 1.1, 0.4]))
        tube([(hx - 9.4, hy - 23.2, hz - 7.2), (hx - 7.2, hy - 24.6, hz - 10.8), (hx - 3.4, hy - 25.6, hz - 12.8), (hx, hy - 25.6, hz - 11.0), (hx + 3.4, hy - 25.6, hz - 12.8), (hx + 7.2, hy - 24.6, hz - 10.8), (hx + 9.4, hy - 23.2, hz - 7.2)],
             1.0, fc.ink, radii=[0.5, 0.9, 1, 0.9, 1, 0.9, 0.5])
        # a wreath of blossom, twigs and new leaves
        tube([(hx + 21.4 * math.sin(math.radians(a)), hy + 2 - 9 * math.cos(math.radians(a)), hz + 10.4 + 9.6 * math.cos(math.radians(a))) for a in range(-84, 85, 14)], 1.6, bark)
        for a, r, up in ((-76, 5.4, 0), (-50, 7.4, 1), (-24, 6.2, 1.5), (4, 9.4, 3), (32, 6.4, 1.6), (56, 7.6, 1), (80, 5.2, 0)):
            q = math.radians(a)
            blossom(r, (hx + 21.6 * math.sin(q), hy - 1 - 10 * math.cos(q), hz + 11 + up + 9.8 * math.cos(q)), (-12, a * 0.5, a * 0.3))
        for a, t in ((-63, -30), (-37, -12), (-12, -28), (19, 26), (45, 20), (69, 40)):
            q = math.radians(a)
            ball(1, leaf, at=(hx + 23 * math.sin(q), hy - 3 * math.cos(q), hz + 18 + 9.6 * math.cos(q)), scale=(2.8, 1.1, 6.4), rot=(0, a * 0.6 + t * 0.5, 0), detail=3)
    with f.part('lids', (31, -28, 72)):
        for s_ in (-1, 1):
            fc.lid(hx + s_ * 9.8, hy - 18.8, hz + 5.4, 7.5, 9.6, rig.material('lid', '#FFD6E4', rough=0.5, emit='#FFB0CC', emit_strength=0.2), rig.material('lash', '#7A1C48', rough=0.2, coat=1))
    with f.part('grin', (31, -32, 48)):
        fc.grin(hx, hy - 26.0, hz - 13, 5.8, 5.2)
        for s_ in (-1, 1):
            box(2.4, 1.6, 2.6, fc.white, at=(hx + s_ * 1.4, hy - 28.0, hz - 11.6), bevel=0.5)
    with f.part('armR', (42, -8, 38)):
        sculpt(lambda: K.loft([(39, -6, 32), (50, -15, 26), (59, -21, 32)], [6.2, 5.2, 5.0], [6.2, 5.2, 5.0], fur, n=16), fur, coat, voxel=0.6, relax=2)
    ang = 34
    ax, ay, az = 60, -23, 36
    with f.part('icicle', (ax, ay, az)):
        def twig():
            tube([(0, 0, -14), (0.6, 0, 6), (-0.8, 0, 22), (0, 0, 41)], 1.7, bark, radii=[1.4, 1.2, 0.9, 0.4])
            for x, z, dx, dz in ((0, 12, -7, 8), (0, 20, 8, 8), (-0.6, 28, -6, 7)):
                tube([(x, 0, z), (x + dx * 0.6, -0.6, z + dz * 0.5), (x + dx, -1, z + dz)], 1.0, bark, radii=[1.1, 0.8, 0.5])
            for x, z, r in ((-7.6, 20, 5.6), (8.6, 28.6, 6.2), (-7, 35.6, 5.0), (0.6, 41, 5.8), (1.8, 14, 4.4)):
                blossom(r, (x, -3, z), (0, x * 4, 0))
            for x, z, a in ((4.6, 21, 50), (-4, 28, -50), (4, 35, 40)):
                ball(1, leaf, at=(x, -1, z), scale=(1.8, 0.8, 4.0), rot=(0, a, 0), detail=3)
            torus(2.3, 0.9, gold, at=(0.4, 0, 4))
            tube([(0.4, -2.6, 4), (4, -3, -2), (3, -3, -9)], 0.9, pad)
        L.group(L.collect(twig), at=(ax, ay, az), rot=(0, ang, 0))
    with f.part('hand', (59, -23, 34)):
        def paw_():
            ball(1, fur, at=(59.6, -24, 34.6), scale=(6.8, 6.2, 6.6))
            for k in range(3):
                ball(3.0, fur, at=(62.4 - k * 1.4, -29, 38 - k * 3.8), scale=(1.3, 1, 1), detail=4)
        sculpt(paw_, fur, coat, voxel=0.5, relax=2)
    with f.part('outfit', (31, -6, 42)):
        # a festival cord with two gold bells
        cord = worked('#8A1238', '#E0305C', '#FF7C98', '#FFD0DC', rough=0.5, coat=0.3, relief='pebble', strength=0.4, wear=0.2, dirt=0.6)
        torus(1, 0.17, cord, at=(31, -5, 40), rot=(16, 0, 0), scale=(16.4, 14.4, 16))
        for x, z in ((21, 33), (29, 30.4)):
            ball(4.3, gold, at=(x, -21.6, z), detail=5)
            tube([(x - 2.6, -25.2, z - 1.4), (x + 2.6, -25.2, z - 1.4)], 0.6, rig.material('slot', '#4A1808', rough=0.4))
        for s_ in (-1, 1):
            torus(3.6, 1.2, cord, at=(25 + s_ * 4.4, -21, 38.4), rot=(90, s_ * 24, 0), scale=(1.3, 1, 1))
        ball(2.2, cord, at=(25, -22.6, 37.6), detail=4)
    q = math.radians(ang)
    f.point('tip', (ax + 44 * math.sin(q), ay, az + 44 * math.cos(q)))
    return f


PETALS = {'petalA': (-30, -118), 'petalB': (0, -130), 'petalC': (30, -118)}


def blossom_extras(only=()):
    want = lambda n: not only or n in only  # noqa: E731
    for i, (n, at) in enumerate(PETALS.items()):
        if want(n):
            def petal(i=i):
                m = K.fresnel(('#FF6E9C', '#FF9CBC', '#FFC4D6')[i], '#FFF4F8', emit=0.42, rough=0.4, metal_=0.0)
                pts = soft([(0, -7), (4.6, -2), (5.6, 3.6), (3, 7), (0.2, 5), (-2.8, 7.2), (-5.4, 3.6), (-4.4, -2)], 2)
                extrude(pts, 0.9, m, bevel=0.35, rot=((-10, 28, 46)[i], (0, 24, -14)[i], 0))
            model('blossomkit_' + n, petal, at, line=0.5, px=4, at=at)
    if want('bloom'):
        model('blossomkit_bloom', lambda: blossom(22, (0, 0, 0)), (0, -60), px=4, line=1.0, at=(0, -60))


CAST = {'solarfox': solarfox, 'stormwing': stormwing, 'aurorakit': aurorakit, 'lanternmoth': lanternmoth, 'nutcracker': nutcracker,
        'conductor': conductor, 'blossomkit': blossomkit}
EXTRAS = {'solarfox': solar_extras, 'stormwing': storm_extras, 'aurorakit': aurora_extras, 'lanternmoth': moth_extras, 'nutcracker': march_extras,
          'conductor': conductor_extras, 'blossomkit': blossom_extras}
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
        part = n.split('_')[1]
        img = Image.open(m if os.path.exists(m) else f).convert('RGBA').copy()
        k = next((v for a, v in FINER.items() if part.startswith(a)), 1)
        imgs[f] = (part, img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS) if k != 1 else img)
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


# many of a kind, or seen in motion only: a little coarser
FINER = {'shell': 0.85, 'cocoon': 0.85, 'rib': 0.75, 'arch': 0.8, 'berg': 0.9, 'wing': 0.84, 'zap': 0.7, 'outfit': 0.86, 'still': 0.86}
SOFT = {'flyA', 'flyB', 'flyC', 'flyD', 'flyE', 'glow', 'haloA', 'ribA', 'ribB', 'ribC', 'arch', 'shade', 'bank', 'aura', 'glowL', 'glowR', 'halo', 'corona', 'dawn', 'disc'}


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


NOW = ['']
plain_show, plain_line = B.show, B.keyline


def show(fig, name):
    NOW[0] = name if isinstance(name, str) else ''
    plain_show(fig, name)


def keyline(img, *a, **kw):
    """Lightning has no ink round it: its own light instead."""
    if NOW[0].startswith('rib'):
        # light has no edge; its hem glows a little into the air
        al = np.asarray(img.getchannel('A'), float)
        wide = np.asarray(img.filter(ImageFilter.GaussianBlur(B.PX * 1.4)).getchannel('A'), float) * 0.55
        soft_ = np.asarray(img.convert('RGBa').filter(ImageFilter.GaussianBlur(B.PX * 1.4)).convert('RGBA'), float)
        k = np.clip(al / np.maximum(1, np.maximum(al, wide)), 0, 1)[..., None]
        rgb_ = soft_[..., :3] * (1 - k) + np.asarray(img, float)[..., :3] * k
        return Image.fromarray(np.dstack([rgb_, np.maximum(al, wide)]).astype('uint8'), 'RGBA')
    if not NOW[0].startswith('zap'):
        return plain_line(img, *a, **kw)
    al = img.getchannel('A')
    k = B.PX
    soft_ = np.maximum(np.asarray(al.filter(ImageFilter.GaussianBlur(k * 0.5)), float) * 0.95, np.asarray(al.filter(ImageFilter.GaussianBlur(k * 1.3)), float) * 1.0)
    out = Image.new('RGBA', img.size, (72, 190, 255, 0))
    out.putalpha(Image.fromarray(np.clip(soft_, 0, 255).astype('uint8')))
    white = Image.new('RGBA', img.size, (244, 254, 255, 255))
    white.putalpha(al)
    out.alpha_composite(white)
    return out


B.show, B.keyline = show, keyline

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
