"""Sculpting, material and finishing helpers for the Treasure Vault skins (art/skins.py).

Coordinates: "units" are the game's hammer design units (grip at 0,0, head centre at 0,-80 with
y down). In Blender X is right, Z is up and -Y faces the camera, so design (x, y) sits at model
(x, depth, CY - y). Every part is rendered on the same SPAN x SPAN frame and cropped afterwards,
so parts line up in the game without any hand-tuned offsets.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
from hammers_lib import U, V, ball, box, crystal, cyl, extrude, group, jewel, lathe, link, mesh_obj, torus, tube  # noqa: E402,F401

SPAN = 208          # units covered by the square render
CY = -62            # design y at the centre of the render
HZ = CY + 80        # model z of the head centre
PPU = 3.2           # pixels per unit
SIZE = int(SPAN * PPU)


def z(y):
    """Design-space y (down) to model height."""
    return CY - y


# ---------------------------------------------------------------- scene
def _world(scene):
    """What metal, glass and pearl reflect: dark floor, warm horizon, crisp softbox bands."""
    world = bpy.data.worlds.new('w2')
    scene.world = world
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    coord = nodes.new('ShaderNodeTexCoord')
    split = nodes.new('ShaderNodeSeparateXYZ')
    remap = nodes.new('ShaderNodeMapRange')
    ramp = nodes.new('ShaderNodeValToRGB')
    links.new(coord.outputs['Generated'], split.inputs[0])
    links.new(split.outputs['Z'], remap.inputs['Value'])
    remap.inputs['From Min'].default_value = -1.0
    remap.inputs['From Max'].default_value = 1.0
    links.new(remap.outputs['Result'], ramp.inputs['Fac'])
    stops = [(0.0, '#2A1A14'), (0.24, '#5A3420'), (0.36, '#E8904A'), (0.44, '#FFE2B0'), (0.49, '#4A3A4A'),
             (0.56, '#8A7A90'), (0.62, '#FFF6E6'), (0.69, '#6A88C0'), (0.82, '#A8C8FF'), (0.9, '#FFFFFF'),
             (1.0, '#7A98E0')]
    el = ramp.color_ramp.elements
    el[0].position, el[0].color = stops[0][0], rig.linear(stops[0][1])
    el[1].position, el[1].color = stops[-1][0], rig.linear(stops[-1][1])
    for pos, col in stops[1:-1]:
        el.new(pos).color = rig.linear(col)
    bg = nodes['Background']
    links.new(ramp.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 0.95


def scene(samples):
    sc = rig.reset(view=SPAN * U, tilt=0.0)
    for o in [o for o in sc.collection.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    rig._area((-4.5, -5, 4.5), 560, (1.0, 0.93, 0.82), 2.6)      # warm key
    rig._area((5, -3.5, 0.2), 130, (0.62, 0.76, 1.0), 4.0)       # cool fill
    rig._area((4, 3.5, 2.5), 520, (1.0, 0.72, 0.42), 1.6)        # amber rim
    rig._area((-4.5, 3, -1.5), 360, (0.42, 0.82, 1.0), 1.6)      # cyan rim
    rig._area((0.5, -6, -2.5), 45, (1.0, 0.86, 0.7), 5.0)        # bounce from the bench
    _world(sc)
    sc.cycles.samples = samples
    return sc


# ---------------------------------------------------------------- paths
def vec(p):
    return p if isinstance(p, Vector) else Vector(p)


def spline(ctrl, n):
    """Catmull-Rom through the control points, resampled to n evenly parameterised points."""
    pts = [vec(p) for p in ctrl]
    pts = [pts[0] * 2 - pts[1]] + pts + [pts[-1] * 2 - pts[-2]]
    segs = len(pts) - 3
    out = []
    for i in range(n):
        t = i / (n - 1) * segs
        k = min(int(t), segs - 1)
        u = t - k
        p0, p1, p2, p3 = pts[k:k + 4]
        out.append(0.5 * ((2 * p1) + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u
                          + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u))
    return out


def interp(vals, n):
    out = []
    for i in range(n):
        t = i / (n - 1) * (len(vals) - 1)
        k = min(int(t), len(vals) - 2)
        u = t - k
        a, b = vals[k], vals[k + 1]
        if isinstance(a, (int, float)):
            out.append(a + (b - a) * u)
        else:
            out.append(tuple(a[j] + (b[j] - a[j]) * u for j in range(len(a))))
    return out


def lin(c):
    return rig.linear(c)


def ramp(colors, n):
    """n linear RGBA colours blended through a list of hex colours."""
    return interp([lin(c) for c in colors], n)


def frames(pts, normal=(0, -1, 0)):
    """(tangent, side, up) along a path; `up` stays as close to `normal` as it can."""
    n0 = Vector(normal).normalized()
    out = []
    prev = n0
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        n = prev - t * prev.dot(t)
        pref = n0 - t * n0.dot(t)
        if pref.length > 0.35:
            n = pref
        if n.length < 1e-6:
            n = t.orthogonal()
        n.normalize()
        prev = n
        out.append((t, t.cross(n).normalized(), n))
    return out


def paint(obj_mesh, cols):
    a = obj_mesh.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
    for i, c in enumerate(cols):
        a.data[i].color = c


def loft(path, widths, thicks, mat, n=40, sides=20, power=1.0, normal=(0, -1, 0), colors=None,
         smooth=True, cross=None, subdiv=0):
    """A sculpted ribbon/body: elliptical (power 1) to knife-edged (power > 1) sections along a spline.

    widths/thicks are lists spread along the path, in units. colors is a list of hex along the
    path (for vertex-coloured materials). cross(u, a) -> (width factor, thick factor) bumps.
    """
    pts = spline(path, n)
    w = interp(widths, n)
    th = interp(thicks, n)
    cols = ramp(colors, n) if colors else None
    bm = bmesh.new()
    rings, vcols = [], []
    for i, ((t, s, u), p) in enumerate(zip(frames(pts, normal), pts)):
        ring = []
        for j in range(sides):
            a = math.tau * j / sides
            c, sn = math.cos(a), math.sin(a)
            cx = math.copysign(abs(c) ** power, c)
            cy = math.copysign(abs(sn) ** power, sn)
            fw, ft = cross(i / (n - 1), a) if cross else (1, 1)
            q = p + s * (cx * max(w[i], 0.05) * fw) + u * (cy * max(th[i], 0.05) * ft)
            ring.append(bm.verts.new(q * U))
            if cols:
                vcols.append(cols[i])
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for j in range(sides):
            k = (j + 1) % sides
            bm.faces.new((a[j], a[k], b[k], b[j]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    obj = mesh_obj('loft', bm, mat, smooth)
    if cols:
        paint(obj.data, vcols)
    if subdiv:
        m = obj.modifiers.new('sub', 'SUBSURF')
        m.levels = m.render_levels = subdiv
    return obj


def surface(nu, nv, fn, mat, wrap=True, smooth=True, caps=True):
    """A parametric surface: fn(u, v) -> (point in units, linear colour or None), u,v in 0..1."""
    bm = bmesh.new()
    rows, cols = [], []
    for i in range(nu):
        u = i / (nu - 1)
        row = []
        for j in range(nv):
            v = j / nv if wrap else j / (nv - 1)
            p, c = fn(u, v)
            row.append(bm.verts.new(Vector(p) * U))
            if c is not None:
                cols.append(c)
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for j in range(nv if wrap else nv - 1):
            k = (j + 1) % nv
            bm.faces.new((a[j], a[k], b[k], b[j]))
    if caps and wrap:
        bm.faces.new(list(reversed(rows[0])))
        bm.faces.new(rows[-1])
    obj = mesh_obj('surf', bm, mat, smooth)
    if cols:
        paint(obj.data, cols)
    return obj


def plate(outline, depth, mat, at=(0, 0, 0), rot=(0, 0, 0), bevel=1.0, taper=1.0):
    return extrude(outline, depth, mat, at=at, rot=rot, bevel=bevel, taper=taper)


def ring_plate(outer, inner, depth, mat, at=(0, 0, 0), rot=(0, 0, 0), bevel=0.8):
    """A flat ring between two outlines of equal length (XZ plane): gear rims, bezels."""
    bm = bmesh.new()
    n = len(outer)

    def vs(pts, y):
        return [bm.verts.new(V(px, y, pz)) for px, pz in pts]

    of, ob, inf, inb = vs(outer, -depth / 2), vs(outer, depth / 2), vs(inner, -depth / 2), vs(inner, depth / 2)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((of[i], of[j], inf[j], inf[i]))
        bm.faces.new((ob[j], ob[i], inb[i], inb[j]))
        bm.faces.new((of[j], of[i], ob[i], ob[j]))
        bm.faces.new((inf[i], inf[j], inb[j], inb[i]))
    obj = mesh_obj('ring', bm, mat, True, bevel)
    obj.location = V(*at)
    obj.rotation_euler = tuple(math.radians(a) for a in rot)
    return obj


def circle(r, n, phase=0.0):
    return [(r * math.cos(math.tau * i / n + phase), r * math.sin(math.tau * i / n + phase)) for i in range(n)]


def rope(path, mat, coil=1.5, strand=1.45, pitch=13.0, n=None, strands=3):
    """A twisted rope along a path."""
    dense = spline(path, 400)
    length = sum((b - a).length for a, b in zip(dense, dense[1:]))
    count = n or max(8, int(length * 0.9))
    pts = spline(path, count)
    fr = frames(pts)
    dist = 0.0
    lines = [[] for _ in range(strands)]
    for i, ((t, s, u), p) in enumerate(zip(fr, pts)):
        if i:
            dist += (p - pts[i - 1]).length
        for k in range(strands):
            a = math.tau * (dist / pitch + k / strands)
            lines[k].append(tuple(p + s * (math.cos(a) * coil) + u * (math.sin(a) * coil)))
    return [tube(line, strand, mat, res=3) for line in lines]


def helix(axis_from, axis_to, radius, turns, n=None, phase=0.0, axis='z', squash=1.0):
    """Control points of a coil. axis 'z': around the haft from height a to b; 'x': around a bar."""
    count = n or int(turns * 14) + 2
    out = []
    for i in range(count):
        k = i / (count - 1)
        a = math.tau * turns * k + phase
        h = axis_from + (axis_to - axis_from) * k
        r = radius(k) if callable(radius) else radius
        if axis == 'z':
            out.append((r * math.cos(a), r * math.sin(a) * squash, h))
        else:
            out.append((h, r * math.cos(a) * squash, r * math.sin(a)))
    return out


def rock(rx, ry, rz, mat, at=(0, 0, 0), rot=(0, 0, 0), amp=0.08, freq=1.6, seed=0, detail=5,
         smooth=True, flat=None, colors=None):
    """A displaced icosphere. flat = x below which the surface is planed off (a striking face)."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1)
    cols = []
    off = Vector((seed * 7.31, seed * 3.17, seed * 5.91))
    for v in bm.verts:
        d = v.co.normalized()
        k = 1 + amp * noise.noise(d * freq + off) + amp * 0.45 * noise.noise(d * freq * 2.7 + off)
        p = Vector((d.x * rx * k, d.y * ry * k, d.z * rz * k))
        if flat is not None and p.x < flat:
            p.x = flat + (p.x - flat) * 0.18
        v.co = p * U
        if colors:
            cols.append(colors(p, d))
    obj = mesh_obj('rock', bm, mat, smooth)
    if cols:
        paint(obj.data, cols)
    obj.location = V(*at)
    obj.rotation_euler = tuple(math.radians(a) for a in rot)
    return obj


def instance(obj, at, direction=None, up=(0, 0, 1), scale=1.0, rot=None):
    """A linked copy of obj, its local +Z turned to `direction`."""
    o = obj.copy()
    link(o)
    o.location = Vector(at) * U
    if direction is not None:
        o.rotation_mode = 'QUATERNION'
        o.rotation_quaternion = Vector(direction).to_track_quat('Z', 'Y')
    if rot is not None:
        o.rotation_euler = tuple(math.radians(a) for a in rot)
    o.scale = (scale,) * 3
    return o


def turned(objs, at=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    g = group(objs, at=at, rot=rot)
    g.scale = (scale,) * 3
    return g


def mirrored(objs):
    """Mirror top-level objects left to right."""
    g = group(objs)
    g.scale = (-1, 1, 1)
    return g


def along_x(obj):
    obj.rotation_euler = (0, math.radians(90), 0)
    return obj


def bar(x, r, length, mat, sides=48, bevel=2.0, zz=0, r2=None, yy=0):
    """A cylinder lying along the strike axis."""
    return cyl(r, length, mat, at=(x, yy, zz), rot=(0, 90, 0), sides=sides, bevel=bevel, r2=r2, smooth=sides > 16)


def seeded(n):
    return random.Random(n)


# ---------------------------------------------------------------- materials
def mat(color, metal=0.0, rough=0.4, coat=0.0, emit=None, strength=0.0, name='m'):
    return rig.material(name, color, metal=metal, rough=rough, coat=coat, emit=emit, emit_strength=strength)


def metal(color, rough=0.22, relief=None, strength=0.18, coat=0.3):
    return L.metal(color, rough, relief, strength, coat)


def gold(rough=0.18, color='#F4B83C', relief=None, strength=0.14):
    return metal(color, rough, relief, strength, 0.45)


def glow(color, strength=3.0, base=None):
    return L.glow(color, strength, base)


def gem(color, glow_=0.25, rough=0.05):
    return rig.material('gem', color, metal=0.55, rough=rough, coat=0.8, emit=color, emit_strength=glow_)


def _nodes(m):
    return m.node_tree.nodes, m.node_tree.links, m.node_tree.nodes['Principled BSDF']


def _ramp_node(nodes, stops):
    r = nodes.new('ShaderNodeValToRGB')
    el = r.color_ramp.elements
    el[0].position, el[0].color = stops[0][0], lin(stops[0][1])
    el[1].position, el[1].color = stops[-1][0], lin(stops[-1][1])
    for pos, col in stops[1:-1]:
        el.new(pos).color = lin(col)
    return r


def noisy(m, stops, scale=2.0, stretch=(1, 1, 1), detail=6.0, distort=0.0, emit=0.0, bump=0.0, bump_dist=0.06):
    """Base colour (and optionally glow and relief) driven by stretched noise through colour stops."""
    nodes, links, p = _nodes(m)
    tex = nodes.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = scale
    tex.inputs['Detail'].default_value = detail
    tex.inputs['Distortion'].default_value = distort
    links.new(L._coords(nodes, links, stretch), tex.inputs['Vector'])
    r = _ramp_node(nodes, stops)
    links.new(tex.outputs['Fac'], r.inputs['Fac'])
    links.new(r.outputs['Color'], p.inputs['Base Color'])
    if emit:
        links.new(r.outputs['Color'], p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = emit
    if bump:
        b = nodes.new('ShaderNodeBump')
        b.inputs['Strength'].default_value = bump
        b.inputs['Distance'].default_value = bump_dist
        links.new(tex.outputs['Fac'], b.inputs['Height'])
        links.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def grain(dark, mid, light, axis='x', scale=1.0, rough=0.46, coat=0.2, bump=0.5):
    """Wood with real grooves running along an axis."""
    s = {'x': (0.28, 5.0, 5.0), 'y': (5.0, 0.28, 5.0), 'z': (5.0, 5.0, 0.28)}[axis]
    s = tuple(v * scale for v in s)
    m = mat(mid, rough=rough, coat=coat)
    return noisy(m, [(0.36, dark), (0.5, mid), (0.62, light)], scale=1.25, stretch=s, detail=4, distort=0.7, bump=bump)


def vcol(rough=0.3, metal_=0.0, coat=0.6, emit=0.0, rim=None, rim_strength=1.0, bump=0.0, bump_scale=14.0):
    """Material coloured by the 'col' vertex attribute; rim = a glancing-angle light colour."""
    m = mat('#888888', metal=metal_, rough=rough, coat=coat)
    nodes, links, p = _nodes(m)
    at = nodes.new('ShaderNodeAttribute')
    at.attribute_name = 'col'
    links.new(at.outputs['Color'], p.inputs['Base Color'])
    out = at.outputs['Color']
    if rim:
        lw = nodes.new('ShaderNodeLayerWeight')
        lw.inputs['Blend'].default_value = 0.35
        power = nodes.new('ShaderNodeMath')
        power.operation = 'POWER'
        power.inputs[1].default_value = 2.2
        links.new(lw.outputs['Facing'], power.inputs[0])
        mix = nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        links.new(power.outputs[0], mix.inputs['Factor'])
        links.new(out, mix.inputs['A'])
        mix.inputs['B'].default_value = lin(rim)
        out = mix.outputs['Result']
        emit = emit or 0.5 * rim_strength
    if emit:
        links.new(out, p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = emit
    if bump:
        tex = nodes.new('ShaderNodeTexVoronoi')
        tex.inputs['Scale'].default_value = bump_scale
        links.new(L._coords(nodes, links, (1, 1, 1)), tex.inputs['Vector'])
        b = nodes.new('ShaderNodeBump')
        b.inputs['Strength'].default_value = bump
        b.inputs['Distance'].default_value = 0.05
        links.new(tex.outputs['Distance'], b.inputs['Height'])
        links.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def fresnel(deep, edge, emit=0.6, rough=0.04, metal_=0.25, blend=0.45, mid=None):
    """Glassy candy: deep colour face on, bright at the edges, glossy."""
    m = mat(deep, metal=metal_, rough=rough, coat=1.0)
    nodes, links, p = _nodes(m)
    lw = nodes.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = blend
    stops = [(0.0, deep), (1.0, edge)] if mid is None else [(0.0, deep), (0.45, mid), (1.0, edge)]
    r = _ramp_node(nodes, stops)
    links.new(lw.outputs['Facing'], r.inputs['Fac'])
    links.new(r.outputs['Color'], p.inputs['Base Color'])
    links.new(r.outputs['Color'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = emit
    return m


def leather(color):
    return L.leather(color)


def gingham(a, b, c, pitch=6.0):
    """Red-and-cream check, driven by two square waves in object space."""
    m = mat(b, rough=0.6, coat=0.1)
    nodes, links, p = _nodes(m)
    coord = nodes.new('ShaderNodeTexCoord')
    split = nodes.new('ShaderNodeSeparateXYZ')
    links.new(coord.outputs['Object'], split.inputs[0])

    def square(socket):
        mul = nodes.new('ShaderNodeMath')
        mul.operation = 'MULTIPLY'
        mul.inputs[1].default_value = math.pi / (pitch * U)
        links.new(socket, mul.inputs[0])
        sine = nodes.new('ShaderNodeMath')
        sine.operation = 'SINE'
        links.new(mul.outputs[0], sine.inputs[0])
        gt = nodes.new('ShaderNodeMath')
        gt.operation = 'GREATER_THAN'
        gt.inputs[1].default_value = 0.0
        links.new(sine.outputs[0], gt.inputs[0])
        return gt.outputs[0]

    add = nodes.new('ShaderNodeMath')
    add.operation = 'ADD'
    links.new(square(split.outputs['X']), add.inputs[0])
    links.new(square(split.outputs['Z']), add.inputs[1])
    half = nodes.new('ShaderNodeMath')
    half.operation = 'MULTIPLY'
    half.inputs[1].default_value = 0.5
    links.new(add.outputs[0], half.inputs[0])
    r = _ramp_node(nodes, [(0.0, b), (0.5, c), (1.0, a)])
    r.color_ramp.interpolation = 'CONSTANT'
    el = r.color_ramp.elements
    el[1].position, el[2].position = 0.25, 0.75
    links.new(half.outputs[0], r.inputs['Fac'])
    links.new(r.outputs['Color'], p.inputs['Base Color'])
    return m


# ---------------------------------------------------------------- shared parts
def haft(shaft, wrap, cord, cap, pommel=None, top=-76, r=5.2, ferrules=(-33, 2), wrap_from=1, wrap_to=-29,
         crisscross=True, shaft_obj=True):
    """A turned handle with a corded grip, matching the hammers' proportions (grip at 0,0)."""
    if shaft_obj:
        cyl(r, z(top) - z(2), shaft, at=(0, 0, (z(top) + z(2)) / 2), bevel=0.5)
    n = 6
    prof = []
    for i in range(n):
        y = wrap_from + (wrap_to - wrap_from) * i / (n - 1)
        prof.append((6.9 if i % 2 else 6.3, z(y)))
    lathe(prof, wrap)
    if crisscross:
        for sign in (1, -1):
            pts = []
            for i in range(56):
                a = sign * i * 0.55 + (0 if sign > 0 else math.pi)
                y = wrap_from - 1 - i * (wrap_from - wrap_to - 2) / 55
                pts.append((7.1 * math.cos(a), 7.1 * math.sin(a), z(y)))
            tube(pts, 0.85, cord)
    for y in ferrules:
        cyl(8.1, 5.0, cap, at=(0, 0, z(y)), bevel=1.5)
        torus(8.3, 0.9, cap, at=(0, 0, z(y) + 2.4))
        torus(8.3, 0.9, cap, at=(0, 0, z(y) - 2.4))
    if pommel:
        pommel()


def set_stone(rx, rz, stone, bezel, at, rot=(0, 0, 0), sides=10, claws=4):
    return L.set_gem(rx, rz, stone, bezel, at=at, rot=rot, sides=sides, claws=claws)


def star_outline(r0, r1, n=5, spin=0.0):
    pts = []
    for i in range(n * 2):
        a = math.tau * i / (n * 2) + math.pi / 2 + spin
        r = r0 if i % 2 == 0 else r1
        pts.append((r * math.cos(a), r * math.sin(a)))
    return pts


def scroll(x, zz, r, turns, mat_, depth=0.0, radius=1.2, phase=0.0, hand=1):
    """A filigree curl."""
    pts, radii = [], []
    n = int(turns * 16) + 2
    for i in range(n):
        k = i / (n - 1)
        a = phase + hand * math.tau * turns * k
        rr = r * (1 - 0.78 * k)
        pts.append((x + rr * math.cos(a), depth, zz + rr * math.sin(a)))
        radii.append(1.0 - 0.55 * k)
    t = tube(pts, radius, mat_, radii=radii)
    ball(radius * 1.15, mat_, at=pts[-1], detail=3)
    return t


# ---------------------------------------------------------------- export
# One skin at a time: skins/<id>_<part>.webp, the menu's still skins/stills_<id>.webp, and the
# measures as src/vault/skins/<id>.meta.ts. The skin's own code, <id>.ts, is written by hand and
# never touched here.
SKINS_OUT = os.path.join(rig.ASSETS, 'skins')
META_DIR = os.path.join(rig.ROOT, 'src', 'vault', 'skins')
STILL_PX = 320
PART_PX = 512       # the longest side a part may have; 640 for two parts of a Primordial


def _side(img):
    """Pixels per design unit: a render of any size shows the same SPAN x SPAN frame."""
    if img.width != img.height:
        raise ValueError(f'a part must be rendered on the square frame, not {img.size}')
    return img.width / SPAN


def _bbox(img):
    box_ = img.getchannel('A').point(lambda v: 255 if v > 5 else 0).getbbox()
    if not box_:
        raise ValueError('an empty part')
    x0, y0, x1, y1 = box_
    return max(0, x0 - 1), max(0, y0 - 1), min(img.width, x1 + 1), min(img.height, y1 + 1)


def keylined(img, bloom=0.0):
    """The raw render with its baked glow and the warm keyline every skin has."""
    from PIL import Image, ImageFilter
    if bloom:
        img = L.bloom(img, bloom, radius=0.015, threshold=196)
    grown = img.getchannel('A').point(lambda v: 255 if v > 150 else 0)
    grown = grown.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(0.7)).point(lambda v: int(v * 0.92))
    base = Image.new('RGBA', img.size, (42, 19, 12, 0))
    base.putalpha(grown)
    base.alpha_composite(img)
    return base


def _save(img, path, quality):
    img.save(path, 'WEBP', quality=quality, alpha_quality=88, method=6)
    return os.path.getsize(path)


def export(skin, parts, still=None, loose=(), quality=80, face=None, part_px=None, out=SKINS_OUT, meta_dir=META_DIR):
    """Write a skin's pictures and measures; returns the measures.

    parts     {name: finished RGBA render on the full square frame}, the solid ones called 'head' or 'body'
    still     the whole skin as RGBA on the same frame; by default the parts that are not loose, in order
    loose     names of parts modelled about the middle of the frame, which the game places itself
    face      how far the striking face reaches left of the head centre; measured on the head when left out
    part_px   {name: longest side} for parts that may be larger or should be smaller than PART_PX
    """
    from PIL import Image
    os.makedirs(out, exist_ok=True)
    os.makedirs(meta_dir, exist_ok=True)
    meta = {'parts': {}}
    main = parts.get('head') or parts['body']
    k = _side(main)
    if face is None:
        # the widest solid point to the left, in the band where the hammer strikes
        top, low = (int((y - CY + SPAN / 2) * k) for y in (-92, -68))
        hit = main.getchannel('A').point(lambda v: 255 if v > 170 else 0).crop((0, top, main.width // 2, low)).getbbox()
        face = SPAN / 2 - hit[0] / k if hit else 46
    meta['face'] = round(face, 1)
    total = 0
    for part, img in parts.items():
        k = _side(img)
        x0, y0, x1, y1 = box_ = _bbox(img)
        if min(x0, y0) <= 0 or x1 >= img.width or y1 >= img.height:
            print('CUT', skin, part, 'reaches the edge of its render', flush=True)
        middle = 0 if part in loose else CY
        meta['parts'][part] = [round(x0 / k - SPAN / 2, 2), round(y0 / k - SPAN / 2 + middle, 2),
                               round((x1 - x0) / k, 2), round((y1 - y0) / k, 2)]
        crop = img.crop(box_)
        most = (part_px or {}).get(part, PART_PX)
        if max(crop.size) > most:
            s = most / max(crop.size)
            crop = crop.resize((round(crop.width * s), round(crop.height * s)), Image.LANCZOS)
        total += _save(crop, os.path.join(out, f'{skin}_{part}.webp'), quality)
    if still is None:
        still = Image.new('RGBA', main.size, (0, 0, 0, 0))
        for part, img in parts.items():
            if part not in loose:
                still.alpha_composite(img.resize(main.size, Image.LANCZOS) if img.size != main.size else img)
    k = _side(still)
    x0, y0, x1, y1 = box_ = _bbox(still)
    meta['view'] = [round((x0 + x1) / 2 / k - SPAN / 2, 1), round((y0 + y1) / 2 / k + CY - SPAN / 2, 1),
                    round(max(x1 - x0, y1 - y0) / k, 1)]
    # the still: 5.5 % free on every side, 8 % below
    crop = still.crop(box_)
    s = min(0.89 * STILL_PX / crop.width, 0.865 * STILL_PX / crop.height)
    crop = crop.resize((max(1, round(crop.width * s)), max(1, round(crop.height * s))), Image.LANCZOS)
    square = Image.new('RGBA', (STILL_PX, STILL_PX), (0, 0, 0, 0))
    square.paste(crop, ((STILL_PX - crop.width) // 2, round(0.055 * STILL_PX + (0.865 * STILL_PX - crop.height) / 2)))
    shown = _save(square, os.path.join(out, f'stills_{skin}.webp'), quality)
    write_meta(skin, meta, meta_dir)
    print('SIZE', skin, 'parts', total, 'still', shown, 'face', meta['face'], flush=True)
    return meta


def write_meta(skin, meta, meta_dir=META_DIR):
    """src/vault/skins/<id>.meta.ts, which src/vault/skins/_kit.ts finds by itself."""
    lines = ['// Written by art/skins_lib.py: where each rendered part sits, in hammer design units.',
             "import type { SkinMeta } from './_kit';", '', 'export default {',
             f"  face: {meta['face']}, view: {list(meta['view'])},", '  parts: {']
    lines += [f'    {part}: {list(box_)},' for part, box_ in meta['parts'].items()]
    lines += ['  },', '} satisfies SkinMeta;']
    with open(os.path.join(meta_dir, f'{skin}.meta.ts'), 'w') as f:
        f.write('\n'.join(lines) + '\n')
