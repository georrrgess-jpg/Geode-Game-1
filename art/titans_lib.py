"""What every Titan shares: the 768 frame, materials, weak-spot sockets, faces, cracks, the heart and the export.

A Titan script fills BUILD[tier] = build(state) and HEAD[tier] = head(), then calls main([tiers]):

    python art/titans_a.py <tier> [idle|hurt|broken|trophy ...] [--preview DIR]

Everything is placed in picture coordinates, the same ones src/titan/data.ts uses: u runs right and v
runs DOWN, both 0..1 of the frame. The third number, d, is world units towards the camera. P(u, v, d)
is the world point, hit(u, v) the surface seen there. One picture is V = 3 world units wide.
"""
import math
import os
import random
import re
import sys
import tempfile
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from PIL import Image, ImageDraw, ImageFilter, ImageFont  # noqa: E402

import rig  # noqa: E402
from dig import boulder, link, mesh_obj, point_light, round_stone  # noqa: E402,F401

TAU = math.tau
V = 3.0
TILT = 10.0
_A = math.radians(TILT)
RIGHT = Vector((1, 0, 0))
UP = Vector((0, math.sin(_A), math.cos(_A)))
TOWARD = Vector((0, -math.cos(_A), math.sin(_A)))
FACE = Matrix((RIGHT, UP, TOWARD)).transposed()  # local x right, y up, z at the camera

OUT = os.path.join(rig.ASSETS, 'titan')
STATES = ('idle', 'hurt', 'broken', 'trophy')
SAMPLES = int(os.environ.get('TITAN_SPP', '14'))  # the denoiser does the rest; 9 is enough on a busy machine
BUDGET = {'body': 110_000, 'trophy': 16_000}
LINE = '#1C1210'

BUILD = {}
HEAD = {}

_glows = []   # (u, v, radius, colour, strength): soft light added after the render
_keep = []    # (u, v, radius): where cracks may not run
_mats = {}


# ---------------------------------------------------------------- the frame

def P(u, v, d=0.0):
    """The world point at picture position (u, v), d units towards the camera."""
    return RIGHT * ((u - 0.5) * V) + UP * ((0.5 - v) * V) + TOWARD * d


def uvd(p):
    p = Vector(p)
    return p.dot(RIGHT) / V + 0.5, 0.5 - p.dot(UP) / V, p.dot(TOWARD)


def hit(u, v):
    """(d, normal) of the surface seen at (u, v), or None where the picture is empty."""
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    ok, at, n, *_ = bpy.context.scene.ray_cast(deps, P(u, v, 6.0), -TOWARD)
    if not ok:
        return None
    if n.dot(TOWARD) < 0:
        n = -n
    return at.dot(TOWARD), n


def depth(u, v, r=0.0, default=0.4):
    """The nearest surface within r of (u, v): what a flat decal has to clear."""
    spots = [(u, v)] + ([(u + math.cos(TAU * i / 6) * r, v + math.sin(TAU * i / 6) * r) for i in range(6)] if r else [])
    found = [h[0] for h in (hit(*s) for s in spots) if h]
    return max(found) if found else default


def begin():
    """An empty scene with the Titans' light: warm key from the upper left, cool rim on the right."""
    _glows.clear()
    _keep.clear()
    _mats.clear()
    scene = rig.reset(view=V, tilt=TILT)
    lights = [o for o in scene.objects if o.type == 'LIGHT']
    for o, energy, color in zip(lights, (860, 130, 1150, 200),
                                ((1.0, 0.92, 0.8), (0.6, 0.82, 1.0), (0.42, 0.8, 1.0), (1.0, 0.78, 0.5))):
        o.data.energy, o.data.color = energy, color
    bg = scene.world.node_tree.nodes['Background']
    bg.inputs['Strength'].default_value = 0.42
    for el in next(n for n in scene.world.node_tree.nodes if n.type == 'VALTORGB').color_ramp.elements:
        if el.position < 0.05:
            el.color = rig.linear('#1E4650')  # the floor bounce: teal, never purple
    return scene


def dim(key=1.0, rim=1.0, back=1.0):
    """Turn the key, the rim or the warm back light down for a body whose gloss burns out. Call it first in a build."""
    lights = [o for o in bpy.context.scene.objects if o.type == 'LIGHT']
    lights[0].data.energy *= key
    lights[2].data.energy *= rim
    lights[3].data.energy *= back


def put(o, u, v, d, turn=0.0, scale=None):
    """Stand an object in the face frame: its x right, y up, z at the camera, turned clockwise-negative."""
    o.matrix_world = Matrix.Translation(P(u, v, d)) @ FACE.to_4x4() @ Matrix.Rotation(turn, 4, 'Z')
    if scale:
        o.scale = scale
    return o


def aim(o, p, axis, spin=0.0):
    """Stand an object on world point p with its own z along axis."""
    q = Vector(axis).normalized().to_track_quat('Z', 'Y')
    o.matrix_world = Matrix.Translation(Vector(p)) @ q.to_matrix().to_4x4() @ Matrix.Rotation(spin, 4, 'Z')
    return o


# ---------------------------------------------------------------- materials

def rock(name, color, dark, light=None, rough=0.42, coat=0.35, bump=0.35, scale=2.0, top=None, bands=None, grain=0.0):
    """Glossy toy stone: blotched in two tones, worn light on its edges and dark in its joints.

    top = (colour, amount 0..1) lays moss, snow or sand on whatever faces up.
    bands = (colour, colour, ... ) paints level strata instead of blotches. grain 0..1 peppers it like granite.
    """
    key = (name, color, dark)
    if key in _mats:
        return _mats[key]
    m = rig.material(name, color, metal=0.05, rough=rough, coat=coat)
    n, l = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']

    def mix(a, b, fac, mode='MIX'):
        x = n.new('ShaderNodeMix')
        x.data_type, x.blend_type = 'RGBA', mode
        for socket_, val in ((x.inputs[6], a), (x.inputs[7], b), (x.inputs[0], fac)):
            if hasattr(val, 'is_output'):
                l.new(val, socket_)
            else:
                socket_.default_value = val
        return x.outputs[2]

    def ramp(src, *stops):
        r = n.new('ShaderNodeValToRGB')
        el = r.color_ramp.elements
        el[0].position, el[0].color = stops[0]
        el[1].position, el[1].color = stops[-1]
        for pos, col in stops[1:-1]:
            el.new(pos).color = col
        l.new(src, r.inputs['Fac'])
        return r.outputs['Color']

    geo = n.new('ShaderNodeNewGeometry')
    coord = n.new('ShaderNodeTexCoord')
    blot = n.new('ShaderNodeTexNoise')
    blot.inputs['Scale'].default_value = scale
    blot.inputs['Detail'].default_value = 4.0
    l.new(coord.outputs['Object'], blot.inputs['Vector'])
    lo, mid = rig.linear(dark), rig.linear(color)
    hi = rig.linear(light) if light else tuple(min(1, c * 1.7 + 0.03) for c in mid[:3]) + (1.0,)
    if bands:
        sep = n.new('ShaderNodeSeparateXYZ')
        l.new(geo.outputs['Position'], sep.inputs[0])
        warp = n.new('ShaderNodeMath')
        warp.operation = 'MULTIPLY_ADD'
        l.new(blot.outputs['Fac'], warp.inputs[0])
        warp.inputs[1].default_value = 0.22
        l.new(sep.outputs['Z'], warp.inputs[2])
        frac = n.new('ShaderNodeMath')
        frac.operation = 'FRACT'
        times = n.new('ShaderNodeMath')
        times.operation = 'MULTIPLY'
        l.new(warp.outputs[0], times.inputs[0])
        times.inputs[1].default_value = 1.9
        l.new(times.outputs[0], frac.inputs[0])
        k = len(bands)
        r = n.new('ShaderNodeValToRGB')
        r.color_ramp.interpolation = 'EASE'
        el = r.color_ramp.elements
        el[0].position, el[0].color = 0.0, rig.linear(bands[0])
        el[1].position, el[1].color = 1.0, rig.linear(bands[0])
        for i, c in enumerate(bands):
            a, b = i / k, (i + 1) / k
            for pos in (a + 0.03, b - 0.03):
                el.new(pos).color = rig.linear(c)
        l.new(frac.outputs[0], r.inputs['Fac'])
        base = r.outputs['Color']
    else:
        base = ramp(blot.outputs['Fac'], (0.34, lo), (0.56, mid), (0.78, hi))
    if top:
        up = n.new('ShaderNodeSeparateXYZ')
        l.new(geo.outputs['Normal'], up.inputs[0])
        fine = n.new('ShaderNodeTexNoise')
        fine.inputs['Scale'].default_value = scale * 3.2
        l.new(coord.outputs['Object'], fine.inputs['Vector'])
        add = n.new('ShaderNodeMath')
        add.operation = 'MULTIPLY_ADD'
        l.new(fine.outputs['Fac'], add.inputs[0])
        add.inputs[1].default_value = 0.7
        l.new(up.outputs['Z'], add.inputs[2])
        fit = n.new('ShaderNodeMath')  # a ramp reads 0..1, the sum runs to 1.7
        fit.operation = 'MULTIPLY'
        fit.inputs[1].default_value = 1 / 1.7
        l.new(add.outputs[0], fit.inputs[0])
        edge = (1.35 - top[1] * 0.75) / 1.7
        base = mix(base, rig.linear(top[0]), ramp(fit.outputs[0], (max(0.0, edge - 0.03), (0, 0, 0, 1)),
                                                  (min(1.0, edge + 0.03), (1, 1, 1, 1))))
    if grain:
        fine = n.new('ShaderNodeTexNoise')
        fine.inputs['Scale'].default_value = 26.0
        fine.inputs['Detail'].default_value = 3.0
        l.new(coord.outputs['Object'], fine.inputs['Vector'])
        base = mix(base, ramp(fine.outputs['Fac'], (0.36, (0.42, 0.42, 0.46, 1)), (0.46, (0.92, 0.92, 0.92, 1)), (0.6, (1, 1, 1, 1))),
                   grain, 'MULTIPLY')
        base = mix(base, hi, ramp(fine.outputs['Fac'], (0.62, (0, 0, 0, 1)), (0.7, (grain * 0.8,) * 3 + (1,))))
    worn = ramp(geo.outputs['Pointiness'], (0.5, (0, 0, 0, 1)), (0.6, (0.55, 0.55, 0.55, 1)))
    base = mix(base, hi, worn)
    ao = n.new('ShaderNodeAmbientOcclusion')
    ao.samples = 2
    ao.inputs['Distance'].default_value = 0.22
    shade = ramp(ao.outputs['AO'], (0.15, (0.3, 0.3, 0.34, 1)), (0.8, (1, 1, 1, 1)))
    base = mix(base, shade, 1.0, 'MULTIPLY')
    l.new(base, p.inputs['Base Color'])
    if bump:
        vor = n.new('ShaderNodeTexVoronoi')
        vor.inputs['Scale'].default_value = scale * 2.4
        l.new(coord.outputs['Object'], vor.inputs['Vector'])
        b = n.new('ShaderNodeBump')
        b.inputs['Strength'].default_value = bump
        b.inputs['Distance'].default_value = 0.1
        l.new(vor.outputs['Distance'], b.inputs['Height'])
        l.new(b.outputs['Normal'], p.inputs['Normal'])
    _mats[key] = m
    return m


def keep_mat(key, make):
    if key not in _mats:
        _mats[key] = make()
    return _mats[key]


def paint(color, rough=0.3, coat=0.6, metal=0.0):
    return keep_mat(('paint', color, rough), lambda: rig.material('p' + color, color, metal=metal, rough=rough, coat=coat))


def glow(color, k=2.0):
    return keep_mat(('glow', color, k), lambda: rig.material('g' + color, color, emit=color, emit_strength=k))


def gem(color, k=0.3):
    """Crystal that keeps its facets: the glow is low and the reflections do the rest."""
    return keep_mat(('gem', color, k), lambda: rig.material('c' + color, color, metal=0.3, rough=0.07, coat=0.8,
                                                            emit=color, emit_strength=k))


def brass():
    return keep_mat('brass', lambda: rig.gold('brass', '#E8A93C', 0.24))


def line_mat():
    return keep_mat('line', lambda: rig.material('line', LINE, rough=0.45, coat=0.3))


def tint(color, k):
    """A colour mixed towards white (k > 0) or black (k < 0)."""
    h = color.lstrip('#')
    c = [int(h[i:i + 2], 16) for i in (0, 2, 4)]
    t = 255 if k > 0 else 0
    return '#' + ''.join('%02X' % round(x + (t - x) * abs(k)) for x in c)


# ---------------------------------------------------------------- shapes

def prism(p, axis, r, h, mat, sides=6, taper=1.0, bevel=0.03, spin=0.0):
    """A straight column standing on world point p along axis."""
    bm = bmesh.new()
    lo = [bm.verts.new((math.cos(TAU * i / sides) * r, math.sin(TAU * i / sides) * r, 0)) for i in range(sides)]
    hi = [bm.verts.new((math.cos(TAU * i / sides) * r * taper, math.sin(TAU * i / sides) * r * taper, h))
          for i in range(sides)]
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    bm.faces.new(lo[::-1])
    bm.faces.new(hi)
    o = mesh_obj(bm, mat)
    if bevel:
        mod = o.modifiers.new('b', 'BEVEL')
        mod.width, mod.segments, mod.limit_method = bevel, 3, 'ANGLE'
        for f in o.data.polygons:
            f.use_smooth = True
        o.modifiers.new('n', 'WEIGHTED_NORMAL')
    return aim(o, p, axis, spin)


def crystal(p, axis, r, h, mat, sides=6, spin=0.3, waist=1.08, shoulder=0.66):
    """A pointed crystal standing on world point p along axis."""
    bm = bmesh.new()
    lo = [bm.verts.new((math.cos(TAU * i / sides) * r * 0.86, math.sin(TAU * i / sides) * r * 0.86, 0)) for i in range(sides)]
    hi = [bm.verts.new((math.cos(TAU * i / sides) * r * waist, math.sin(TAU * i / sides) * r * waist, h * shoulder))
          for i in range(sides)]
    tip = bm.verts.new((r * 0.12, r * 0.08, h))
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
        bm.faces.new((hi[i], hi[j], tip))
    bm.faces.new(lo[::-1])
    return aim(mesh_obj(bm, mat), p, axis, spin)


def sphere(p, r, mat, scale=(1, 1, 1), seg=40):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2 + 2, radius=r)
    o = mesh_obj(bm, mat, p, smooth=True)
    o.scale = scale
    return o


def tube(points, radius, mat, radii=None, cyclic=False):
    """A round line through world points; radii scales it point by point."""
    cu = bpy.data.curves.new('s', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 5
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY')
    sp.points.add(len(points) - 1)
    for i, p in enumerate(points):
        sp.points[i].co = (*p, 1)
        sp.points[i].radius = radii[i] if radii else 1.0
    sp.use_cyclic_u = cyclic
    return link(bpy.data.objects.new('s', cu), mat)


def rope(points, radius, mat, radii=None, n=8):
    """tube through a smooth curve, with round ends."""
    pts = smooth(points, n)
    rr = None
    if radii:
        rr = [radii[min(len(radii) - 1, int(i / n))] * (1 - (i % n) / n)
              + radii[min(len(radii) - 1, int(i / n) + 1)] * ((i % n) / n) for i in range(len(pts))]
    o = tube(pts, radius, mat, rr)
    for i in (0, -1):
        sphere(pts[i], radius * (rr[i] if rr else 1.0), mat, seg=16)
    return o


def smooth(points, n=8):
    """A Catmull-Rom curve through the points."""
    pts = [Vector(p) for p in points]
    ext = [pts[0] * 2 - pts[1]] + pts + [pts[-1] * 2 - pts[-2]]
    out = []
    for i in range(1, len(ext) - 2):
        a, b, c, d = ext[i - 1:i + 3]
        for k in range(n):
            t = k / n
            out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(pts[-1])
    return out


def torus(p, axis, r, t, mat, a0=0.0, a1=TAU, spin=0.0):
    """A ring, or a piece of one, lying round world point p."""
    n = max(8, int(64 * abs(a1 - a0) / TAU))
    full = abs(a1 - a0 - TAU) < 1e-6
    pts = [(math.cos(a0 + (a1 - a0) * i / n) * r, math.sin(a0 + (a1 - a0) * i / n) * r, 0) for i in range(n + (0 if full else 1))]
    return aim(tube(pts, t, mat, cyclic=full), p, axis, spin)


def lathe(p, axis, profile, mat, seg=48):
    """A turned shape: profile is [(radius, height), ...] from the bottom up."""
    bm = bmesh.new()
    rings = [[bm.verts.new((math.cos(TAU * i / seg) * r, math.sin(TAU * i / seg) * r, h)) for i in range(seg)]
             for r, h in profile]
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    return aim(mesh_obj(bm, mat, smooth=True), p, axis)


def plate(outline, u, v, d, thick, mat, bevel=0.02, turn=0.0):
    """A flat shape facing the camera. outline is in world units round (u, v), x right and y up."""
    bm = bmesh.new()
    front = [bm.verts.new((x, y, thick / 2)) for x, y in outline]
    back = [bm.verts.new((x, y, -thick / 2)) for x, y in outline]
    bm.faces.new(front)
    bm.faces.new(back[::-1])
    n = len(outline)
    for i in range(n):
        bm.faces.new((front[i], back[i], back[(i + 1) % n], front[(i + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj(bm, mat)
    if bevel:
        mod = o.modifiers.new('b', 'BEVEL')
        mod.width, mod.segments, mod.limit_method = bevel, 3, 'ANGLE'
    return put(o, u, v, d, turn)


def ngon(n, r, turn=0.0, sx=1.0, sy=1.0):
    return [(math.cos(TAU * i / n + turn) * r * sx, math.sin(TAU * i / n + turn) * r * sy) for i in range(n)]


def star(n, r0, r1, a=math.pi / 2):
    return [(math.cos(a + i * math.pi / n) * (r1 if i % 2 else r0), math.sin(a + i * math.pi / n) * (r1 if i % 2 else r0))
            for i in range(n * 2)]


def drape(uv, lift=0.0, default=None):
    """Picture points laid on whatever surface is seen there. Stops where the surface ends or jumps."""
    out, last = [], None
    for u, v in uv:
        h = hit(u, v)
        if h is None or (last is not None and abs(h[0] - last) > 0.24):
            if default is None:
                break
            d = default if last is None else last
        else:
            d = h[0]
        last = d
        out.append(P(u, v, d + lift))
    return out


# ---------------------------------------------------------------- weak spots

def _hot(color):
    return tint(color, 0.35)


def socket(x, y, color, state, size=0.11, follow=0.45, lift=0.0, seed=None):
    """A weak spot: a brass-collared jewel mount full of crystal, set into the surface seen at (x, y).

    idle holds glowing crystal, hurt is cracked and brighter, broken is empty and dark. The middle always
    projects onto (x, y). follow = how far it turns with the surface instead of facing the player.
    """
    rnd = random.Random(seed if seed is not None else int(x * 1000) * 1009 + int(y * 1000))
    r = size * V / 2
    h = hit(x, y)
    if h is None:
        print('SOCKET OFF THE BODY at', x, y, flush=True)
        h = (0.3, TOWARD)
    # the shallowest spot under the rim decides, so no half of the mount sinks in
    near = [k[0] for k in (hit(x + math.cos(TAU * i / 8) * size * 0.4, y + math.sin(TAU * i / 8) * size * 0.4)
                           for i in range(8)) if k]
    near = [k for k in near if abs(k - h[0]) < r * 1.2]
    n = (TOWARD * (1 - follow) + h[1] * follow).normalized()
    c = P(x, y, max([h[0]] + [h[0] + (k - h[0]) * 0.6 for k in near]) + r * 0.2 + lift)  # the dish stands clear of the body
    side = n.orthogonal().normalized()
    other = n.cross(side)
    iron = paint('#26303A', 0.38, 0.5, 0.6)
    lathe(c - n * r * 0.9, n, [(r * 1.1, 0), (r * 1.12, r * 0.92), (r * 1.04, r * 1.02), (r * 0.84, r * 1.04),
                               (r * 0.8, r * 0.84), (r * 0.5, r * 0.74), (0.001, r * 0.7)], iron)
    if state == 'idle':
        torus(c + n * r * 0.1, n, r * 0.9, r * 0.14, brass())
        lugs = range(6)
    elif state == 'hurt':
        for i in range(3):
            a = TAU * i / 3 + rnd.uniform(-0.2, 0.2)
            off = (side * math.cos(a + 1) + other * math.sin(a + 1)) * r * 0.06
            torus(c + off + n * r * rnd.uniform(0.06, 0.16), n, r * 0.9, r * 0.14, brass(), a0=a + 0.14, a1=a + TAU / 3 - 0.14,
                  spin=0)
        lugs = (0, 2, 3, 5)
    else:
        for i in range(2):
            a = TAU * i / 2 + rnd.uniform(-0.4, 0.4)
            torus(c + n * r * 0.08, n, r * 0.9, r * 0.13, brass(), a0=a + 0.3, a1=a + math.pi - 0.45)
        lugs = (1, 4)
    q = n.to_track_quat('Z', 'Y')
    for i in lugs:
        a = TAU * (i + 0.5) / 6
        sphere(c + q @ Vector((math.cos(a) * r * 0.92, math.sin(a) * r * 0.92, r * 0.2)), r * 0.15, brass(), seg=16)
    dish = {'idle': glow(tint(color, -0.45), 0.55), 'hurt': glow(color, 1.6), 'broken': paint('#0C0E12', 0.7, 0.0)}[state]
    lathe(c - n * r * 0.13, n, [(r * 0.8, 0), (r * 0.78, r * 0.04), (0.001, r * 0.05)], dish)
    if state == 'broken':
        dull = paint(tint('#4A5058', 0.0), 0.35, 0.4)
        for i in range(4):
            a = TAU * i / 4 + rnd.uniform(-0.5, 0.5)
            b = q @ Vector((math.cos(a) * r * 0.5, math.sin(a) * r * 0.5, -r * 0.15))
            prism(c + b, n + (q @ Vector((math.cos(a), math.sin(a), 0))) * 0.4, r * 0.16, r * rnd.uniform(0.2, 0.36), dull,
                  bevel=0.004)
    else:
        big = gem(color if state == 'idle' else _hot(color), 0.3 if state == 'idle' else 1.0)
        small = gem(tint(color, -0.14) if state == 'idle' else color, 0.22 if state == 'idle' else 0.85)
        pale = gem(tint(color, 0.4), 0.3 if state == 'idle' else 1.0)
        # a cluster that grows up out of the dish, so its crystals show their sides and not only their tips
        lean = n * 0.8 + UP * 0.6
        for ox, oy, rr, hh, tx, ty, m in ((-0.42, 0.24, 0.2, 0.72, -0.5, 0.3, small), (0.42, 0.24, 0.2, 0.68, 0.5, 0.3, small),
                                          (0.0, 0.34, 0.22, 0.7, 0.05, 0.5, pale), (0.0, -0.22, 0.33, 1.18, 0.04, 0.0, big),
                                          (-0.4, -0.2, 0.23, 0.8, -0.55, -0.1, big), (0.4, -0.2, 0.23, 0.74, 0.55, -0.1, small),
                                          (-0.2, -0.5, 0.2, 0.56, -0.25, -0.5, small), (0.24, -0.5, 0.19, 0.5, 0.3, -0.5, pale)):
            wob = rnd.uniform(-0.12, 0.12)
            base = c + RIGHT * ox * r + (UP - n * UP.dot(n)).normalized() * oy * r - n * r * 0.14
            crystal(base, lean + RIGHT * (tx + wob) + UP * ty * 0.6, r * rr, r * hh * rnd.uniform(0.92, 1.08), m, spin=rnd.uniform(0, 1))
        _glows.append((x, y, size * (1.15 if state == 'idle' else 1.7), color, 0.34 if state == 'idle' else 0.62))
    _keep.append((x, y, size * 0.6))
    return c, n


def cracks(x, y, color, n=5, length=0.13, size=0.11, seed=0, width=0.013):
    """Glowing cracks that run over the body from the weak spot at (x, y). Call it after faces and sockets."""
    rnd = random.Random(seed + int(x * 997) + int(y * 991) * 31)
    runs = []

    def walk(u, v, a, left, wide):
        uv = [(u, v)]
        step = 0.017
        while left > 0:
            a += rnd.uniform(-0.75, 0.75)
            u, v = u + math.cos(a) * step, v + math.sin(a) * step
            if any(math.hypot(u - ku, v - kv) < kr for ku, kv, kr in _keep if math.hypot(ku - x, kv - y) > 0.01):
                break
            uv.append((u, v))
            left -= step
            if len(uv) > 3 and rnd.random() < 0.2 and wide > 0.6:
                walk(u, v, a + rnd.choice((-1, 1)) * rnd.uniform(0.6, 1.1), left * 0.6, wide * 0.6)
        if len(uv) > 2:
            runs.append((uv, wide))

    start = rnd.uniform(0, TAU)
    for i in range(n):
        a = start + TAU * i / n + rnd.uniform(-0.25, 0.25)
        walk(x + math.cos(a) * size * 0.5, y + math.sin(a) * size * 0.5, a, length * rnd.uniform(0.7, 1.15), 1.0)
    laid = []
    for uv, wide in runs:
        pts = drape(uv, 0.004)
        if len(pts) > 2:
            laid.append((pts, wide))
    for pts, wide in laid:
        k = len(pts) - 1
        taper = [wide * (1 - 0.8 * i / k) for i in range(k + 1)]
        tube([p - TOWARD * 0.006 for p in pts], width * 1.9, line_mat(), taper)
        tube([p + TOWARD * 0.008 for p in pts], width, glow(_hot(color), 2.2), taper)


def chips(mat, seed, n=9, where=None):
    """Bits knocked off the rim. where = [(u, v)] or they fly from the outline."""
    rnd = random.Random(seed)
    for i in range(n):
        if where:
            u, v = where[i % len(where)]
        else:
            a = TAU * (i + rnd.uniform(-0.3, 0.3)) / n
            u, v = 0.5 + math.cos(a) * 0.45, 0.47 + math.sin(a) * 0.44
            v = min(v, 0.9)
        boulder(seed * 50 + i, rnd.uniform(0.035, 0.075), mat, P(min(0.955, max(0.045, u)), min(0.955, max(0.045, v)), 0.7),
                (1, 1, rnd.uniform(0.7, 1)), sub=2)


# ---------------------------------------------------------------- faces

def _dome(r, mat, keep_above=None, keep_below=None, slant=0.0):
    """Part of a shell in the face frame: a lid. Heights are in radii, slant turns the cut."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=32, radius=r)
    no = Vector((math.sin(slant), math.cos(slant), 0))
    for level, inner in ((keep_above, True), (keep_below, False)):
        if level is not None:
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=no * level * r, plane_no=no,
                                   clear_inner=inner, clear_outer=not inner)
    return mesh_obj(bm, mat, smooth=True)


def _disc(r, half, mat):
    """The round patch of a ball of radius r within `half` radians of its front."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=64, radius=r)
    z = math.cos(half) * r
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z), plane_no=(0, 0, 1), clear_inner=True)
    return mesh_obj(bm, mat, smooth=True)


def eye(u, v, r, iris, mood, lid, side=0, lidded=0.35, slant=0.25, look=(0.0, -0.1), proud=0.5, d=None, ring=True):
    """A big glossy eye at (u, v), r = radius in picture widths (0.035 is the least the brief allows).

    mood calm looks at the player, hurt is squeezed shut, dazed is a spiral ('star' for star eyes).
    lid is the material round it. side -1 is the eye on the left of the picture, 1 the right: the slant of
    the lid (radians, positive = grumpy) leans towards the nose. lidded = where the upper lid cuts, in
    radii above the middle (1 = wide open, 0 = half shut).
    """
    big = r * V
    if d is None:
        d = depth(u, v) + big * (proud - 0.5)
    base = Matrix.Translation(P(u, v, d)) @ FACE.to_4x4()
    line = line_mat()
    _keep.append((u, v, r * 1.5))

    def set_(o, m=Matrix.Identity(4)):
        o.matrix_world = base @ m
        return o

    def on(x, y, up=1.0):
        return Vector((x * big, y * big, math.sqrt(max(0.05, 1 - x * x - y * y)) * big * up))

    def draw(pts, w, mat, k=1.09, radii=None):
        o = tube([on(x, y, 1) * k for x, y in pts], w * big, mat, radii)
        for i in (0, -1):
            b = sphere((0, 0, 0), w * big * (radii[i] if radii else 1), mat, seg=16)
            set_(b, Matrix.Translation(on(*pts[i]) * k))
        return set_(o)

    if ring:  # a dark seat, so the eye reads against any stone
        o = sphere((0, 0, 0), big * 1.13, line)
        set_(o, Matrix.Translation((0, 0, -big * 0.3)))
    s = side or 1
    if mood == 'hurt':
        set_(sphere((0, 0, 0), big * 1.04, lid))
        draw([(s * 0.62, 0.42), (s * 0.12, 0.2), (-s * 0.46, -0.06), (s * 0.12, -0.28), (s * 0.62, -0.46)], 0.13, line)
        return
    white = keep_mat('sclera', lambda: rig.material('sclera', '#FFF7E8', rough=0.12, coat=1.0, emit='#FFF3DC', emit_strength=0.16))
    set_(sphere((0, 0, 0), big, white))
    if mood in ('dazed', 'star'):
        if mood == 'star':
            o = plate(star(5, big * 0.72, big * 0.34), 0, 0, 0, big * 0.2, glow('#FFC62E', 0.9), bevel=big * 0.05)
            set_(o, Matrix.Translation((0, 0, big * 0.98)))
        else:
            turns, k = 2.35, 60
            pts = []
            for i in range(k + 1):
                t = i / k
                a = s * (t * turns * TAU + 0.6)
                pts.append((math.cos(a) * 0.68 * t, math.sin(a) * 0.68 * t))
            draw(pts, 0.075, line, k=1.0, radii=[0.8 + 0.4 * i / k for i in range(k + 1)])
        lo = _dome(big * 1.06, lid, keep_above=0.62, slant=-s * 0.18)
        set_(lo)
        return
    gaze = Matrix.Rotation(-look[1] * 1.0, 4, 'X') @ Matrix.Rotation(look[0] * 1.0, 4, 'Y')
    set_(_disc(big * 1.006, 0.74, paint(tint(iris, -0.62), 0.15, 1.0)), gaze)
    set_(_disc(big * 1.012, 0.64, glow(iris, 0.62)), gaze)
    lower = _disc(big * 1.016, 0.34, glow(tint(iris, 0.42), 0.75))
    set_(lower, gaze @ Matrix.Rotation(0.27, 4, 'X'))
    set_(_disc(big * 1.024, 0.36, keep_mat('pupil', lambda: rig.material('pupil', '#0B0705', rough=0.06, coat=1.0))), gaze)
    shine = glow('#FFFFFF', 1.7)
    for x, y, k in ((-0.24, 0.3, 0.165), (0.25, -0.22, 0.075)):
        b = sphere((0, 0, 0), big * k, shine, scale=(1, 1, 0.4), seg=20)
        b.scale = (1, 1, 1)
        set_(b, Matrix.Translation(on(x + look[0] * 0.5, y + look[1] * 0.5) * 1.0))
    if lidded is not None and lidded < 1:
        lean = s * slant
        set_(_dome(big * 1.09, lid, keep_above=lidded, slant=-lean))
        # the lash line along the cut
        no, along = Vector((math.sin(-lean), math.cos(-lean))), Vector((math.cos(-lean), -math.sin(-lean)))
        half = math.sqrt(max(0.02, 1 - lidded * lidded))
        pts = [no * lidded + along * half * 0.97 * (i / 10 - 1) for i in range(21)]
        o = tube([Vector((q.x * big, q.y * big, math.sqrt(max(0, 1 - q.length_squared)) * big)) * 1.1 for q in pts], big * 0.055, line)
        set_(o)
    set_(_dome(big * 1.07, lid, keep_below=-0.76))


SLANT = {'calm': 0.0, 'hurt': 0.1, 'dazed': -0.62, 'star': -0.62}


def brow(u, v, w, h, mat, mood, side, slant=0.32, d=None, seed=17, thick=None, make=None):
    """A heavy brow, w x h in picture widths. Leans to the nose when calm, lifts in the middle when dazed.

    make(world size vector) may return any object of about 1 unit across to use instead of a stone.
    """
    a = slant + SLANT[mood]
    v = v + {'calm': 0.0, 'hurt': 0.0, 'dazed': -h * 0.45, 'star': -h * 0.45}[mood]
    if d is None:
        d = depth(u, v) + 0.06
    deep = thick if thick is not None else h * V * 1.1
    _keep.extend((u + k * w * 0.27, v, w * 0.25) for k in (-1, 1))  # no crack runs over a brow
    if make:
        o = make((w * V, h * V, deep))
    else:
        o = round_stone(seed + side, 0.5, mat, (0, 0, 0), rough=0.12, cuts=6, sub=4)
    # the stone's own axes: x along the brow, z up, y in depth
    o.matrix_world = (Matrix.Translation(P(u, v, d)) @ FACE.to_4x4() @ Matrix.Rotation(side * a, 4, 'Z')
                      @ Matrix.Rotation(-math.pi / 2, 4, 'X')
                      @ Matrix.Diagonal((w * V, deep, h * V, 1)))
    return o


def _blob(pts, n=6):
    return [(p.x, p.y) for p in smooth([Vector((x, y, 0)) for x, y in pts], n)]


def mouth(u, v, w, mood, stone=None, inside='#5A1420', tongue='#E8685E', teeth=2, d=None, tone='grumpy', lip=0.011):
    """A mouth centred on (u, v), w wide in picture widths.

    calm is a closed line with two blunt teeth of `stone` (tone 'grumpy' turns the corners down, 'proud' is
    level with one corner up, 'kind' is a small smile). hurt is wide open, dazed a crooked smile with
    the tongue out.
    """
    big = w * V
    if d is None:
        d = depth(u, v, w * 0.4)
    line = line_mat()
    d += 0.02
    _keep.append((u, v, w * 0.55))
    ivory = keep_mat('ivory', lambda: rig.material('ivory', '#FFF1D2', rough=0.25, coat=0.7, emit='#FFE9C0', emit_strength=0.08))

    def seam(pts, radii):
        rope([Vector((x * big, y * big, 0)) for x, y in pts], lip * V, line, radii)

    def seat(fn):
        before = set(bpy.context.scene.objects)
        fn()
        for o in set(bpy.context.scene.objects) - before:
            o.matrix_world = Matrix.Translation(P(u, v, d)) @ FACE.to_4x4() @ o.matrix_basis

    def tooth(x, y, tw, th, down):
        s = -1 if down else 1
        pts = _blob([(-tw / 2, 0), (-tw * 0.46, s * th * 0.6), (-tw * 0.1, s * th), (tw * 0.22, s * th * 0.94),
                     (tw * 0.48, s * th * 0.5), (tw / 2, 0)], 4)
        o = plate(pts, 0.5, 0.5, 0, 0.07, ivory, bevel=0.015)
        o.matrix_world = Matrix.Translation((x, y, 0.035))

    if mood == 'calm':
        shape = {'grumpy': [(-0.5, -0.13), (-0.27, 0.02), (0, 0.06), (0.27, 0.02), (0.5, -0.13)],
                 'proud': [(-0.5, -0.05), (-0.25, 0.0), (0.05, 0.0), (0.3, 0.03), (0.5, 0.14)],
                 'kind': [(-0.5, 0.13), (-0.27, -0.03), (0, -0.09), (0.27, -0.03), (0.5, 0.13)]}[tone]

        def calm():
            seam(shape, [0.8, 1.05, 1.15, 1.05, 0.8])
            if teeth:
                pts = smooth([Vector((x, y, 0)) for x, y in shape], 8)
                for x in ((-0.3, 0.3) if teeth == 2 else (-0.24,)):
                    q = min(pts, key=lambda p, x=x: abs(p.x - x))
                    tooth(q.x * big, q.y * big, big * 0.15, big * 0.17, False)
        seat(calm)
    elif mood == 'hurt':
        rim = _blob([(-0.46, 0.1), (-0.3, 0.24), (0, 0.27), (0.3, 0.24), (0.46, 0.1), (0.38, -0.2), (0.16, -0.33),
                     (-0.16, -0.33), (-0.38, -0.2), (-0.46, 0.1)], 5)

        def hurt():
            pts = [(x * big, y * big) for x, y in rim[:-1]]
            o = plate(pts, 0.5, 0.5, 0, 0.03, paint(inside, 0.4, 0.4), bevel=0)
            o.matrix_world = Matrix.Identity(4)
            tube([Vector((x, y, 0.02)) for x, y in pts], lip * V * 1.1, line, cyclic=True)
            t = sphere((0, 0, 0), big * 0.2, paint(tongue, 0.25, 0.8))
            t.matrix_world = Matrix.Translation((0, -big * 0.19, 0.012)) @ Matrix.Diagonal((1.15, 0.6, 0.12, 1))
            for x in (-0.24, -0.08, 0.08, 0.24):
                tooth(x * big, big * 0.235, big * 0.15, big * 0.13, True)
        seat(hurt)
    else:
        top = [(-0.5, 0.02), (-0.25, -0.02), (0, -0.06), (0.25, 0.02), (0.5, 0.2)]
        low = [(0.42, 0.0), (0.22, -0.24), (-0.06, -0.27), (-0.32, -0.14), (-0.5, 0.02)]

        def dazed():
            pts = [(x * big, y * big) for x, y in _blob(top, 6)[:-1] + _blob([top[-1]] + low, 6)[:-1]]
            o = plate(pts, 0.5, 0.5, 0, 0.03, paint(inside, 0.4, 0.4), bevel=0)
            o.matrix_world = Matrix.Identity(4)
            tube([Vector((x, y, 0.02)) for x, y in pts], lip * V, line, cyclic=True)
            t = sphere((0, 0, 0), big * 0.17, paint(tongue, 0.25, 0.8))
            t.matrix_world = Matrix.Translation((big * 0.12, -big * 0.24, 0.05)) @ Matrix.Diagonal((0.95, 1.05, 0.3, 1))
            tooth(-0.2 * big, -0.03 * big, big * 0.16, big * 0.13, True)
        seat(dazed)


# ---------------------------------------------------------------- the heart, splits and the plinth

def heart(u, v, size, color, d=None, turn=0.0, strength=0.24, halo=2.1):
    """The great crystal heart: a cut gem, `size` wide in picture widths, that lights its surroundings."""
    if d is None:
        d = depth(u, v) + 0.1
    s = size * V / 2
    ring_ = []
    n = 18
    for i in range(n):
        t = TAU * i / n + 1e-4
        ring_.append((16 * math.sin(t) ** 3 / 16 * s, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t)
                                                      - math.cos(4 * t) + 2.4) / 16 * s))
    bm = bmesh.new()
    rim = [bm.verts.new((x, y, 0)) for x, y in ring_]
    front = [bm.verts.new((x * 0.55, y * 0.55 + s * 0.03, s * 0.46)) for x, y in ring_]
    back = bm.verts.new((0, 0, -s * 0.5))
    mid = bm.verts.new((0, 0, s * 0.5))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((rim[j], rim[i], front[i]))
        bm.faces.new((rim[j], front[i], front[j]))
        bm.faces.new((front[j], front[i], mid))
        bm.faces.new((rim[i], rim[j], back))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = put(mesh_obj(bm, gem(color, strength)), u, v, d, turn)
    red, green, blue = rig.linear(tint(color, 0.15))[:3]
    p = P(u, v, d + s * 0.9)
    point_light(p.x, p.y, p.z, (red, green, blue), 26 * s, 0.25)
    _glows.append((u, v, size * halo * 0.62, color, 0.5))
    glint(u - size * 0.24, v - size * 0.2, size * 0.2, d + s * 0.7)
    glint(u + size * 0.3, v + size * 0.06, size * 0.11, d + s * 0.7)
    return o


def glint(u, v, r, d):
    """A four-point sparkle."""
    return plate(star(4, r * V, r * V * 0.16), u, v, d, 0.01, glow('#FFFFFF', 2.2), bevel=0)


def rift(objs, outline, d_back, lining, d_front=3.0):
    """Cut a split into the bodies. outline = picture points round the gap; its walls take `lining`."""
    k = len(outline)
    bm = bmesh.new()
    a = [bm.verts.new(P(u, v, d_front)) for u, v in outline]
    b = [bm.verts.new(P(u, v, d_back)) for u, v in outline]
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for i in range(k):
        bm.faces.new((a[i], b[i], b[(i + 1) % k], a[(i + 1) % k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    cutter = mesh_obj(bm, lining)
    cutter.hide_render = True
    cutter.hide_viewport = True
    for o in objs:
        mod = o.modifiers.new('rift', 'BOOLEAN')
        mod.operation, mod.object, mod.solver = 'DIFFERENCE', cutter, 'EXACT'
        mod.material_mode = 'TRANSFER'
    return cutter


def spread(objs, amount, seam=0.5, top=0.1, foot=0.9):
    """Push the two halves apart round picture column `seam`: most at `top`, nothing at `foot`. Call it before rift."""
    bpy.context.view_layer.update()
    for o in objs:
        m, inv = o.matrix_world.copy(), o.matrix_world.inverted()
        for vert in o.data.vertices:
            p = m @ vert.co
            u, v, _ = uvd(p)
            k = min(1.0, max(0.0, (foot - v) / (foot - top)))
            side = max(-1.0, min(1.0, (u - seam) / 0.06))
            p.x += side * amount * V * k
            vert.co = inv @ p


def seam(uv, color, width=0.012, k=1.6, lift=0.0):
    """A line of light lying in the surface: the glow inside a living stone."""
    pts = drape(uv, lift)
    if len(pts) > 2:
        n = len(pts) - 1
        tube(pts, width, glow(color, k), [0.25 + 0.75 * math.sin(math.pi * i / n) for i in range(n + 1)])


def crystals_along(points, color, seed, r=0.05, h=0.2, inward=(0.5, 0.5), k=0.5, d=None, every=1):
    """Small crystals round a split, leaning at picture point `inward`."""
    rnd = random.Random(seed)
    for u, v in points[::every]:
        dd = d if d is not None else depth(u, v)
        to = P(inward[0], inward[1], 0) - P(u, v, 0)
        axis = to.normalized() * rnd.uniform(0.5, 1.1) + TOWARD * rnd.uniform(0.6, 1.0) + UP * rnd.uniform(-0.2, 0.3)
        z = rnd.uniform(0.65, 1.2)
        crystal(P(u, v, dd - 0.04), axis, r * z, h * z, gem(color if rnd.random() < 0.65 else tint(color, 0.3), k),
                spin=rnd.uniform(0, 1))


def dizzy(u, v, w, n=3, r=0.026, d=1.0, tip=0.35):
    """Little gold stars going round a beaten head."""
    for i in range(n):
        a = TAU * i / n + 0.5
        plate(star(5, r * V, r * V * 0.46), u + math.cos(a) * w / 2, v + math.sin(a) * w / 2 * tip, d + math.sin(a) * 0.2, 0.06,
              glow('#FFC62E', 0.85), bevel=0.012, turn=0.2 * math.cos(a * 2))


def plinth(top_v=0.8, r=0.98):
    """The round brass and teal stand of a trophy. Its top is at picture height top_v."""
    teal = paint('#1F8E8C', 0.2, 1.0)
    p = P(0.5, top_v, 0)
    up = Vector((0, 0, 1))
    for prof, mat in (([(r * 1.0, -0.5), (r * 1.02, -0.44), (r * 1.02, -0.36), (r * 0.94, -0.33)], brass()),
                      ([(r * 0.9, -0.34), (r * 0.86, -0.2), (r * 0.86, -0.12), (r * 0.88, -0.1)], teal),
                      ([(r * 0.93, -0.12), (r * 0.96, -0.08), (r * 0.94, -0.02), (r * 0.86, 0.0)], brass())):
        lathe(p, up, prof, mat, 72)
    for i in range(9):
        a = math.pi + math.pi * (i + 0.5) / 9
        sphere(p + Vector((math.cos(a) * r * 0.87, math.sin(a) * r * 0.87, -0.22)), 0.045, brass(), seg=16)


# ---------------------------------------------------------------- pictures

def anchors(tier):
    """The frozen weak spots, read from the game's own table so they cannot drift apart."""
    with open(os.path.join(rig.ROOT, 'src', 'titan', 'data.ts'), encoding='utf8') as f:
        src = f.read()
    row = re.search(r'tier: %d, id:.*?anchors: \[(.*?)\]\]' % tier, src, re.S).group(1)
    return [(float(a), float(b)) for a, b in re.findall(r'\[?([\d.]+), ([\d.]+)', row)]


def _finish(img, state):
    """Soft light round everything that glows, a little more colour, and the game's dark keyline."""
    n = img.width
    a = np.asarray(img).astype(np.float32) / 255
    rgb, al = a[..., :3], a[..., 3:]
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n
    for u, v, r, color, k in _glows:
        d2 = ((xx - u) ** 2 + (yy - v) ** 2) / (r * r)
        fall = np.exp(-d2 * 3.2)[..., None] * k * 0.55
        c = np.array([int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
        rgb = 1 - (1 - rgb) * (1 - fall * c)
    grey = rgb.mean(axis=2, keepdims=True)
    rgb = np.clip(grey + (rgb - grey) * 1.12, 0, 1)
    rgb = rgb + (rgb * rgb * (3 - 2 * rgb) - rgb) * 0.35  # a gentle contrast curve
    img = Image.fromarray((np.concatenate([rgb, al], axis=2) * 255 + 0.5).astype(np.uint8), 'RGBA')
    k = max(3, int(n * (0.0085 if state != 'trophy' else 0.016)) | 1)
    grown = img.getchannel('A').filter(ImageFilter.MaxFilter(k)).filter(ImageFilter.GaussianBlur(0.7))
    base = Image.new('RGBA', img.size, (*rig.INK, 0))
    base.putalpha(grown)
    base.alpha_composite(img)
    return base


def _shoot(size, samples):
    scene = bpy.context.scene
    scene.cycles.samples = samples
    scene.render.threads = 4
    scene.cycles.use_adaptive_sampling, scene.cycles.adaptive_threshold = True, 0.03
    scene.cycles.max_bounces = 5
    scene.cycles.transmission_bounces = 2
    scene.cycles.sample_clamp_indirect = 4.0
    scene.render.resolution_x = scene.render.resolution_y = size
    with tempfile.TemporaryDirectory() as tmp:
        scene.render.filepath = os.path.join(tmp, 'r.png')
        bpy.ops.render.render(write_still=True)
        return Image.open(scene.render.filepath).convert('RGBA')


def _fit(objs, box):
    """Scale and move what was built so it fills box = (u0, v0, u1, v1), standing on its floor."""
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    pts = []
    for o in objs:
        if o.type in ('MESH', 'CURVE') and not o.hide_render:
            e = o.evaluated_get(deps)
            mesh = e.to_mesh()
            step = max(1, len(mesh.vertices) // 400)
            pts += [uvd(e.matrix_world @ mesh.vertices[i].co) for i in range(0, len(mesh.vertices), step)]
            e.to_mesh_clear()
    lo = [min(p[i] for p in pts) for i in range(3)]
    hi = [max(p[i] for p in pts) for i in range(3)]
    s = min((box[2] - box[0]) / (hi[0] - lo[0]), (box[3] - box[1]) / (hi[1] - lo[1]))
    from_ = P((lo[0] + hi[0]) / 2, hi[1], (lo[2] + hi[2]) / 2)
    to = P((box[0] + box[2]) / 2, box[3], 0)
    m = Matrix.Translation(to) @ Matrix.Scale(s, 4) @ Matrix.Translation(-from_)
    for o in objs:
        o.matrix_world = m @ o.matrix_world
    return m, s


def render(tier, state, preview=None):
    """Build one picture and save it: into the game, or as a small png into the folder `preview`."""
    t0 = time.time()
    begin()
    if state == 'trophy':
        before = set(bpy.context.scene.objects)
        HEAD[tier]()
        _, s = _fit([o for o in bpy.context.scene.objects if o not in before], (0.08, 0.04, 0.92, 0.79))
        _glows.clear()
        plinth(0.76, 0.93)
    else:
        BUILD[tier](state)
    if preview:
        img = _finish(_shoot(192 if state == 'trophy' else 384, 10), state)
        os.makedirs(preview, exist_ok=True)
        path = os.path.join(preview, '%d-%s.png' % (tier, state))
        img.save(path)
        if state == 'idle':
            overlay_anchors(tier, path)
        size = os.path.getsize(path)
        q = 0
    else:
        img = _finish(_shoot(256 if state == 'trophy' else 768, 32 if state == 'trophy' else SAMPLES), state)
        os.makedirs(OUT, exist_ok=True)
        name = 'trophy-%d' % tier if state == 'trophy' else str(tier) + ('' if state == 'idle' else '-' + state)
        path = os.path.join(OUT, name + '.webp')
        q = 90
        while True:
            img.save(path, 'WEBP', quality=q, method=6, alpha_quality=90)
            size = os.path.getsize(path)
            if size <= BUDGET['trophy' if state == 'trophy' else 'body'] or q <= 50:
                break
            q -= 4
    b = img.getchannel('A').point(lambda x: 255 if x > 20 else 0).getbbox()
    w = img.width
    print('%d %s  %.0f s  %d bytes  q%d  margins left %.3f top %.3f right %.3f bottom %.3f' % (
        tier, state, time.time() - t0, size, q, b[0] / w, b[1] / w, 1 - b[2] / w, 1 - b[3] / w), flush=True)
    return path


def overlay_anchors(tier, path=None):
    """Numbered circles at the anchors over a preview, next to it as <name>-anchors.png."""
    path = path or os.path.join(OUT, '%d.webp' % tier)
    img = Image.open(path).convert('RGBA')
    n = max(img.width, 768)
    img = img.resize((n, n))
    bg = Image.new('RGBA', img.size, (96, 104, 112, 255))
    bg.alpha_composite(img)
    draw = ImageDraw.Draw(bg)
    font = ImageFont.load_default(size=n // 28)
    for i, (x, y) in enumerate(anchors(tier)):
        r = 0.055 * n
        draw.ellipse((x * n - r, y * n - r, x * n + r, y * n + r), outline=(255, 40, 120, 255), width=max(2, n // 220))
        draw.text((x * n + r * 0.75, y * n - r * 1.3), str(i), fill=(255, 255, 255, 255), font=font, stroke_width=3, stroke_fill=(0, 0, 0, 255))
    out = os.path.splitext(path)[0] + '-anchors.png'
    if not path.endswith('.png'):
        out = os.path.join(tempfile.gettempdir(), 'titan-%d-anchors.png' % tier)
    bg.convert('RGB').save(out)
    return out


def main(tiers, args):
    preview = None
    if '--preview' in args:
        i = args.index('--preview')
        preview = args[i + 1]
        args = args[:i] + args[i + 2:]
    want = [int(a) for a in args if a.isdigit()] or list(tiers)
    states = [a for a in args if a in STATES] or list(STATES)
    for tier in want:
        for state in states:
            render(tier, state, preview)
