"""Modelling and finishing helpers shared by the hammer, chest and buddy renders.

Shapes are given in "units" (converted by U to Blender world units). X is right, Z is up and
-Y faces the camera. Every builder returns the new object.
"""
import math
import os
import random
import tempfile

import bpy  # noqa: I001  (must come before bmesh)
import bmesh
from mathutils import Matrix, Vector
from PIL import Image, ImageChops, ImageFilter

import rig

U = 1 / 40


def V(x, y, z):
    return Vector((x * U, y * U, z * U))


# ---------------------------------------------------------------- objects
def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def mesh_obj(name, bm, mat, smooth=True, bevel=0.0, segments=3):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = link(bpy.data.objects.new(name, me))
    if mat:
        me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = smooth
    if bevel:
        m = obj.modifiers.new('bevel', 'BEVEL')
        m.width = bevel * U
        m.segments = segments
        m.limit_method = 'ANGLE'
        m.angle_limit = math.radians(32)
        m.harden_normals = smooth
    return obj


def place(obj, at=(0, 0, 0), rot=(0, 0, 0), scale=None):
    obj.location = V(*at)
    obj.rotation_euler = tuple(math.radians(a) for a in rot)
    if scale:
        obj.scale = scale
    return obj


def box(sx, sy, sz, mat, at=(0, 0, 0), rot=(0, 0, 0), bevel=2.0, taper=None):
    """taper = (top_x, top_y) scale of the top face."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co.x *= sx * U
        v.co.y *= sy * U
        v.co.z *= sz * U
        if taper and v.co.z > 0:
            v.co.x *= taper[0]
            v.co.y *= taper[1]
    return place(mesh_obj('box', bm, mat, True, min(bevel, min(sx, sy, sz) * 0.45)), at, rot)


def cyl(r, depth, mat, at=(0, 0, 0), rot=(0, 0, 0), bevel=1.0, r2=None, sides=48, smooth=True):
    """A (truncated) cylinder along local Z."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=r * U,
                          radius2=(r if r2 is None else r2) * U, depth=depth * U)
    return place(mesh_obj('cyl', bm, mat, smooth, min(bevel, depth * 0.4, r * 0.45)), at, rot)


def ball(r, mat, at=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), detail=5):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=r * U)
    return place(mesh_obj('ball', bm, mat), at, rot, scale)


def extrude(points, depth, mat, at=(0, 0, 0), rot=(0, 0, 0), bevel=1.5, taper=1.0):
    """A plate from an outline in the XZ plane, `depth` thick. taper scales the front face."""
    bm = bmesh.new()
    front = [bm.verts.new(Vector((x * taper * U, -depth / 2 * U, z * taper * U))) for x, z in points]
    back = [bm.verts.new(Vector((x * U, depth / 2 * U, z * U))) for x, z in points]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    n = len(points)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], back[i], back[j], front[j]))
    return place(mesh_obj('plate', bm, mat, True, bevel), at, rot)


def torus(major, minor, mat, at=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    bm = bmesh.new()
    n, k = 64, 16
    rings = []
    for i in range(n):
        a = math.tau * i / n
        ring = []
        for j in range(k):
            b = math.tau * j / k
            r = major + minor * math.cos(b)
            ring.append(bm.verts.new(V(r * math.cos(a), r * math.sin(a), minor * math.sin(b))))
        rings.append(ring)
    for i in range(n):
        for j in range(k):
            bm.faces.new((rings[i][j], rings[(i + 1) % n][j], rings[(i + 1) % n][(j + 1) % k], rings[i][(j + 1) % k]))
    return place(mesh_obj('torus', bm, mat), at, rot, scale)


def tube(points, radius, mat, radii=None, closed=False, smooth=True, res=12):
    """A round tube through points (units). radii = per-point thickness factor."""
    curve = bpy.data.curves.new('t', 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = radius * U
    curve.bevel_resolution = 6
    curve.use_fill_caps = True
    curve.resolution_u = res
    s = curve.splines.new('BEZIER')
    s.bezier_points.add(len(points) - 1)
    for i, p in enumerate(points):
        bp = s.bezier_points[i]
        bp.co = V(*p)
        bp.handle_left_type = bp.handle_right_type = 'AUTO' if smooth else 'VECTOR'
        bp.radius = radii[i] if radii else 1.0
    s.use_cyclic_u = closed
    obj = link(bpy.data.objects.new('t', curve))
    curve.materials.append(mat)
    return obj


def lathe(profile, mat, at=(0, 0, 0), rot=(0, 0, 0), sides=64, bevel=0.0):
    """Revolve a [(radius, z), ...] profile about local Z."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        rings.append([bm.verts.new(V(r * math.cos(math.tau * i / sides), r * math.sin(math.tau * i / sides), z))
                      for i in range(sides)])
    for a, b in zip(rings, rings[1:]):
        for i in range(sides):
            bm.faces.new((a[i], a[(i + 1) % sides], b[(i + 1) % sides], b[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    return place(mesh_obj('lathe', bm, mat, True, bevel), at, rot)


def jewel(rx, rz, mat, at=(0, 0, 0), rot=(0, 0, 0), sides=8, height=0.55):
    """A faceted cut stone facing the camera (-Y)."""
    bm = bmesh.new()
    h = min(rx, rz) * height * 1.35

    def ring(k, y, off):
        return [bm.verts.new(V(rx * k * math.cos(math.tau * (i + off) / sides), y,
                               rz * k * math.sin(math.tau * (i + off) / sides))) for i in range(sides)]

    table = ring(0.52, -h, 0.5)
    mid = ring(0.83, -h * 0.66, 0.0)
    girdle = ring(1.0, 0.0, 0.5)
    culet = bm.verts.new(V(0, h * 0.9, 0))
    bm.faces.new(table)
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((table[i], mid[j], table[j]))
        bm.faces.new((table[i], mid[i], mid[j]))
        bm.faces.new((mid[j], mid[i], girdle[i]))
        bm.faces.new((mid[j], girdle[i], girdle[j]))
        bm.faces.new((girdle[j], girdle[i], culet))
    obj = place(mesh_obj('jewel', bm, mat, False), at, rot)
    if len(obj.data.materials) == 1 and mat.node_tree.nodes.get('Principled BSDF'):
        # alternate deep and bright facets so a small stone still reads as cut
        obj.data.materials.append(_tone(mat, 0.3))
        obj.data.materials.append(_tone(mat, 1.0, 0.55))
        for i, p in enumerate(obj.data.polygons):
            if i == 0:
                continue
            k = (i - 1) % 5
            side = (i - 1) // 5
            p.material_index = (0, 1, 2, 1, 0)[(k + side * 2) % 5]
    return obj


def _tone(mat, scale, white=0.0):
    m = mat.copy()
    p = m.node_tree.nodes['Principled BSDF']
    for key in ('Base Color', 'Emission Color'):
        c = list(p.inputs[key].default_value)
        p.inputs[key].default_value = [c[i] * scale * (1 - white) + white for i in range(3)] + [1.0]
    return m


def set_gem(rx, rz, stone, bezel, at, rot=(0, 0, 0), sides=10, claws=4):
    """A cut stone in a metal bezel with little claws."""
    g = group([torus(rx + 1.2, 1.7, bezel, rot=(90, 0, 0), scale=(1, (rz + 1.2) / (rx + 1.2), 1)),
               jewel(rx, rz, stone, at=(0, -0.6, 0), sides=sides)])
    for i in range(claws):
        a = math.tau * (i + 0.5) / claws
        c = ball(1.5, bezel, at=((rx + 0.6) * math.cos(a), -2.0, (rz + 0.6) * math.sin(a)), detail=3)
        c.parent = g
    g.location = V(*at)
    g.rotation_euler = tuple(math.radians(x) for x in rot)
    return g


def crystal(length, r, mat, at=(0, 0, 0), rot=(0, 0, 0), sides=6, tip=0.34):
    """A hexagonal crystal point growing along local Z from its base."""
    bm = bmesh.new()

    def ring(k, z):
        return [bm.verts.new(V(r * k * math.cos(math.tau * i / sides), r * k * math.sin(math.tau * i / sides), z))
                for i in range(sides)]

    a = ring(0.72, 0)
    b = ring(1.0, length * (1 - tip))
    top = bm.verts.new(V(0, 0, length))
    bm.faces.new(list(reversed(a)))
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((a[i], a[j], b[j], b[i]))
        bm.faces.new((b[i], b[j], top))
    return place(mesh_obj('crystal', bm, mat, False, 0.35, 2), at, rot)


def gear(r, teeth, depth, mat, at=(0, 0, 0), rot=(0, 0, 0), hub=None):
    pts = []
    for i in range(teeth):
        a = math.tau * i / teeth
        for f, k in ((0.0, 0.8), (0.18, 1.0), (0.45, 1.0), (0.63, 0.8)):
            b = a + f * math.tau / teeth
            pts.append((r * k * math.cos(b), r * k * math.sin(b)))
    parts = [extrude(pts, depth, mat, bevel=0.8)]
    parts.append(torus(r * 0.52, r * 0.09, hub or mat, at=(0, -depth / 2, 0), rot=(90, 0, 0)))
    parts.append(ball(r * 0.2, hub or mat, at=(0, -depth / 2, 0), detail=3))
    g = group(parts)
    g.location = V(*at)
    g.rotation_euler = tuple(math.radians(x) for x in rot)
    return g


def rivet(mat, at, r=1.9):
    return ball(r, mat, at=at, detail=3)


def group(objs, at=(0, 0, 0), rot=(0, 0, 0)):
    """Parent objs to a new empty at the origin, then move the empty."""
    empty = link(bpy.data.objects.new('g', None))
    for o in objs:
        o.parent = empty
    return place(empty, at, rot)


def collect(fn, *args, **kw):
    """Run fn and return the top-level objects it created."""
    before = set(bpy.context.scene.collection.objects)
    fn(*args, **kw)
    return [o for o in bpy.context.scene.collection.objects if o not in before and o.parent is None]


# ---------------------------------------------------------------- materials
def _nodes(m):
    return m.node_tree.nodes, m.node_tree.links, m.node_tree.nodes['Principled BSDF']


def _coords(nodes, links, scale):
    coord = nodes.new('ShaderNodeTexCoord')
    mapping = nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = scale
    links.new(coord.outputs['Object'], mapping.inputs['Vector'])
    return mapping.outputs['Vector']


def bumped(m, kind='grain', strength=0.25, scale=1.0):
    """Surface relief: grain (fine), hammered (dimples), brushed (streaks), pebble (leather)."""
    nodes, links, p = _nodes(m)
    if kind in ('hammered', 'pebble'):
        tex = nodes.new('ShaderNodeTexVoronoi')
        vec = _coords(nodes, links, (scale,) * 3)
        tex.inputs['Scale'].default_value = 7.0 if kind == 'hammered' else 26.0
        out = tex.outputs['Distance']
    else:
        tex = nodes.new('ShaderNodeTexNoise')
        vec = _coords(nodes, links, (scale, scale, scale * (12 if kind == 'brushed' else 1)))
        tex.inputs['Scale'].default_value = 3.0 if kind == 'brushed' else 11.0
        tex.inputs['Detail'].default_value = 5.0
        out = tex.outputs['Fac']
    links.new(vec, tex.inputs['Vector'])
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = strength
    bump.inputs['Distance'].default_value = 0.08
    links.new(out, bump.inputs['Height'])
    links.new(bump.outputs['Normal'], p.inputs['Normal'])
    return m


def mottled(m, dark, light, scale=2.0, stretch=(1, 1, 1), lo=0.35, hi=0.65):
    """Two-tone colour variation so large surfaces are never one flat colour."""
    nodes, links, p = _nodes(m)
    noise = nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = scale
    noise.inputs['Detail'].default_value = 6.0
    links.new(_coords(nodes, links, stretch), noise.inputs['Vector'])
    ramp = nodes.new('ShaderNodeValToRGB')
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = lo, rig.linear(dark)
    e[1].position, e[1].color = hi, rig.linear(light)
    links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], p.inputs['Base Color'])
    return m


def metal(color, rough=0.25, relief=None, strength=0.2, coat=0.3, name='metal'):
    m = rig.material(name, color, metal=1.0, rough=rough, coat=coat)
    return bumped(m, relief, strength) if relief else m


def wood(dark, light, axis='x', scale=1.0, rough=0.38):
    """Grain running along the given axis."""
    m = rig.material('wood', light, rough=rough, coat=0.5)
    stretch = {'x': (0.5, 4.5, 4.5), 'y': (4.5, 0.5, 4.5), 'z': (4.5, 4.5, 0.5)}[axis]
    stretch = tuple(s * scale for s in stretch)
    mottled(m, dark, light, scale=1.4, stretch=stretch, lo=0.4, hi=0.6)
    return bumped(m, 'brushed' if axis == 'z' else 'grain', 0.15)


def leather(color, rough=0.5):
    return bumped(rig.material('leather', color, rough=rough, coat=0.25), 'pebble', 0.35)


def enamel(color, rough=0.12, emit=0.04):
    return rig.material('enamel', color, metal=0.15, rough=rough, coat=1.0, emit=color, emit_strength=emit)


def glow(color, strength=3.0, base=None):
    return rig.material('glow', base or color, rough=0.3, emit=color, emit_strength=strength)


# ---------------------------------------------------------------- render + finishing
def bloom(img, amount=0.8, radius=0.018, threshold=190):
    """Soft halo around the brightest, most saturated pixels (baked emissive glow)."""
    r, g, b, a = img.split()
    rgb = Image.merge('RGB', (r, g, b))
    hi = ImageChops.lighter(ImageChops.lighter(r, g), b)
    lo = ImageChops.darker(ImageChops.darker(r, g), b)
    mask = ImageChops.multiply(hi.point(lambda v: max(0, v - threshold) * 255 // (256 - threshold)),
                               ImageChops.subtract(hi, lo).point(lambda v: min(255, v * 2)))
    mask = ImageChops.multiply(mask, a)
    halo = Image.composite(rgb, Image.new('RGB', img.size), mask)
    halo = halo.filter(ImageFilter.GaussianBlur(img.size[0] * radius))
    halo = halo.point(lambda v: min(255, int(v * 2.2 * amount)))
    hr, hg, hb = halo.split()
    ha = ImageChops.lighter(ImageChops.lighter(hr, hg), hb)
    # screen the halo over the art, and let it spill softly past the silhouette
    lit = ImageChops.screen(rgb, halo)
    spill = Image.new('RGBA', img.size, (0, 0, 0, 0))
    norm = [ImageChops.multiply(c, Image.new('L', img.size, 255)) for c in (hr, hg, hb)]
    spill_rgb = Image.merge('RGB', norm).point(lambda v: min(255, v * 2))
    spill.paste(spill_rgb, (0, 0))
    spill.putalpha(ha.point(lambda v: int(v * 0.85)))
    top = lit.convert('RGBA')
    top.putalpha(a)
    spill.alpha_composite(top)
    return spill


def finish(name, size, outline=1.6, quality=82, samples=56, post=None):
    """rig.render, with an optional PIL pass before the sprite is written."""
    real = rig.ASSETS
    with tempfile.TemporaryDirectory() as tmp:
        rig.ASSETS = tmp
        try:
            path = rig.render('r', size, outline=outline, quality=100, samples=samples)
        finally:
            rig.ASSETS = real
        img = Image.open(path).convert('RGBA')
    if post:
        img = post(img)
    out = os.path.join(real, name + '.webp')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    img.save(out, 'WEBP', quality=quality, alpha_quality=90, method=6)
    return out, img


def sheet(paths, out, cell=224, cols=4, bg=((46, 30, 92), (96, 62, 160))):
    """Contact sheet on a dark-to-bright backdrop for eyeballing sprites."""
    rows = (len(paths) + cols - 1) // cols
    w, h = cols * cell, rows * cell
    grad = Image.new('RGBA', (1, h))
    for y in range(h):
        k = y / max(1, h - 1)
        grad.putpixel((0, y), tuple(int(bg[0][i] + (bg[1][i] - bg[0][i]) * k) for i in range(3)) + (255,))
    canvas = grad.resize((w, h))
    for i, p in enumerate(paths):
        im = Image.open(p).convert('RGBA').resize((cell, cell), Image.LANCZOS)
        canvas.alpha_composite(im, ((i % cols) * cell, (i // cols) * cell))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    canvas.convert('RGB').save(out)
    return out


def seeded(n=7):
    return random.Random(n)


# ---------------------------------------------------------------- worked materials (version 8)
def _ramp(nodes, links, fac, *stops):
    r = nodes.new('ShaderNodeValToRGB')
    e = r.color_ramp.elements
    for i, (pos, col) in enumerate(stops):
        s = e[i] if i < 2 else e.new(pos)
        s.position = pos
        s.color = rig.linear(col) if isinstance(col, str) else (col, col, col, 1)
    links.new(fac, r.inputs['Fac'])
    return r.outputs['Color']


def _mix(nodes, links, a, b, fac=1.0, mode='MIX'):
    m = nodes.new('ShaderNodeMixRGB')
    m.blend_type = mode
    for sock, val in ((m.inputs[0], fac), (m.inputs[1], a), (m.inputs[2], b)):
        if isinstance(val, bpy.types.NodeSocket):
            links.new(val, sock)
        else:
            sock.default_value = rig.linear(val) if isinstance(val, str) else val
    return m.outputs[0]


def worked(dark, main, light, edge=None, metal=0.0, rough=0.3, coat=0.3, grain=None, rings=False, relief=None,
           strength=0.2, scale=1.0, wear=0.75, dirt=0.75, soot='#1C0D07', reach=5.0, name='worked'):
    """A surface somebody made and used: three tones, worn bright edges, dirt in the grooves.

    grain = the object axis wood fibres run along; rings adds the year rings, which show as lines
    along the piece and as circles on its cut ends. relief = 'hammered', 'pebble', 'brushed' or 'fine'.
    Textures sit in object space, so nothing swims when the piece turns.
    """
    m = rig.material(name, main, metal=metal, rough=rough, coat=coat)
    n, l, p = _nodes(m)
    geo = n.new('ShaderNodeNewGeometry')
    if grain:
        long, cross = 0.35 * scale, 5.0 * scale
        stretch = tuple(long if a == grain else cross for a in 'xyz')
    else:
        stretch = (2.2 * scale,) * 3
    noise = n.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 1.6
    noise.inputs['Detail'].default_value = 5.0
    l.new(_coords(n, l, stretch), noise.inputs['Vector'])
    base = _ramp(n, l, noise.outputs['Fac'], (0.3, dark if grain else main), (0.72, light), (0.5, main))
    height = noise.outputs['Fac']
    if rings:
        wave = n.new('ShaderNodeTexWave')
        wave.wave_type, wave.rings_direction = 'RINGS', grain.upper()
        wave.inputs['Scale'].default_value = 3.0 * scale
        wave.inputs['Distortion'].default_value = 2.2
        wave.inputs['Detail'].default_value = 2.0
        wave.inputs['Detail Scale'].default_value = 0.8
        l.new(_coords(n, l, tuple(0.16 if a == grain else 1.0 for a in 'xyz')), wave.inputs['Vector'])
        base = _mix(n, l, base, _ramp(n, l, wave.outputs['Fac'], (0.05, dark), (0.45, '#FFFFFF')), 0.62, 'MULTIPLY')
        height = wave.outputs['Fac']
    if relief in ('hammered', 'pebble'):
        tex = n.new('ShaderNodeTexVoronoi')
        tex.feature = 'SMOOTH_F1'
        tex.inputs['Scale'].default_value = (5.5 if relief == 'hammered' else 24.0) * scale
        l.new(_coords(n, l, (1, 1, 1)), tex.inputs['Vector'])
        height = tex.outputs['Distance']
    elif relief:
        tex = n.new('ShaderNodeTexNoise')
        tex.inputs['Scale'].default_value = 14.0 * scale
        tex.inputs['Detail'].default_value = 4.0
        l.new(_coords(n, l, (1, 1, 9) if relief == 'brushed' else (1, 1, 1)), tex.inputs['Vector'])
        height = tex.outputs['Fac']
    # dirt gathers where the surface sees little sky, wear shows where the normal turns quickly
    ao = n.new('ShaderNodeAmbientOcclusion')
    ao.samples = 4
    ao.inputs['Distance'].default_value = reach * U
    open_ = _ramp(n, l, ao.outputs['AO'], (0.35, 0.0), (0.92, 1.0))
    if wear:
        round_ = n.new('ShaderNodeBevel')
        round_.samples = 4
        round_.inputs['Radius'].default_value = 1.1 * U
        dot = n.new('ShaderNodeVectorMath')
        dot.operation = 'DOT_PRODUCT'
        l.new(round_.outputs['Normal'], dot.inputs[0])
        l.new(geo.outputs['Normal'], dot.inputs[1])
        rub = _ramp(n, l, dot.outputs['Value'], (0.80, wear), (0.985, 0.0))
        base = _mix(n, l, base, edge or light, _mix(n, l, rub, open_, 1.0, 'MULTIPLY'))
    if dirt:
        base = _mix(n, l, _mix(n, l, base, soot, dirt), base, open_)
        # grooves are dull as well as dark
        r = n.new('ShaderNodeMapRange')
        l.new(open_, r.inputs['Value'])
        r.inputs['To Min'].default_value = min(1.0, rough + 0.35)
        r.inputs['To Max'].default_value = rough
        l.new(r.outputs['Result'], p.inputs['Roughness'])
    l.new(base, p.inputs['Base Color'])
    if strength:
        b = n.new('ShaderNodeBump')
        b.inputs['Strength'].default_value = strength
        b.inputs['Distance'].default_value = 0.08
        l.new(height, b.inputs['Height'])
        l.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def binding(z0, z1, r0, r1, pitch, mat, lap=0.9, sides=72):
    """A strip wound up a haft from z0 to z1, each turn lapping the one below."""
    bm = bmesh.new()
    rows = max(12, int(abs(z1 - z0) * 3.2))
    grid = []
    for j in range(rows + 1):
        t = j / rows
        zz = z0 + (z1 - z0) * t
        ring = []
        for i in range(sides):
            f = (zz / pitch + i / sides) % 1.0
            swell = lap * (min(1.0, f * 6) * (1 - 0.75 * f)) * min(1.0, t * 14, (1 - t) * 14)
            r = r0 + (r1 - r0) * t + swell
            a = math.tau * i / sides
            ring.append(bm.verts.new(V(r * math.cos(a), r * math.sin(a), zz)))
        grid.append(ring)
    for a, b in zip(grid, grid[1:]):
        for i in range(sides):
            k = (i + 1) % sides
            bm.faces.new((a[i], a[k], b[k], b[i]))
    bm.faces.new(grid[0][::-1])
    bm.faces.new(grid[-1])
    return mesh_obj('binding', bm, mat, True)


def carve(obj, cutters):
    """Cut pieces out of obj. The cutters are removed."""
    for c in cutters:
        m = obj.modifiers.new('cut', 'BOOLEAN')
        m.operation, m.solver, m.object = 'DIFFERENCE', 'EXACT', c
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    obj.modifiers.clear()
    obj.data = me
    for c in cutters:
        bpy.data.objects.remove(c, do_unlink=True)
    b = obj.modifiers.new('bevel', 'BEVEL')
    b.width, b.segments, b.limit_method, b.angle_limit = 0.8 * U, 3, 'ANGLE', math.radians(38)
    b.harden_normals = True
    for poly in me.polygons:
        poly.use_smooth = True
    return obj


def around(r, x, phi, lift=0.0):
    """A point on a drum lying along X: phi 0 faces the camera, 90 is the top."""
    a = math.radians(phi)
    return (x, -(r + lift) * math.cos(a), (r + lift) * math.sin(a))


def ember_glow(core, edge, strength=2.0):
    """Something lit from inside: white-hot where you look straight at it, its own colour at the rim."""
    m = rig.material('ember', edge, rough=0.3)
    n, l, p = _nodes(m)
    lw = n.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.5
    l.new(_ramp(n, l, lw.outputs['Facing'], (0.12, core), (0.7, edge)), p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = strength
    return m


def smooth_lathe(points, mat, at=(0, 0, 0), rot=(0, 0, 0), sides=72, steps=6):
    """A lathe whose profile is a flowing curve through the points instead of straight runs."""
    pts = [points[0], *points, points[-1]]
    out = []
    for a, b, c, d in zip(pts, pts[1:], pts[2:], pts[3:]):
        for i in range(steps):
            t = i / steps
            out.append(tuple(0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t
                                    + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3) for k in (0, 1)))
    out.append(points[-1])
    return lathe([(max(0.05, r), zz) for r, zz in out], mat, at, rot, sides)
