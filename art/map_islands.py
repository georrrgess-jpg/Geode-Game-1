"""The places on the Journey, each seated on a low piece of its own ground. (The ninth is in art/lagoon.py.)

    python art/map_islands.py            # all eight -> src/assets/map/1..8.webp
    python art/map_islands.py 3 6        # only these
    python art/map_islands.py 3 --quick --out /some/dir   # a small preview, elsewhere
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rig  # noqa: E402

import bmesh  # noqa: E402
import bpy  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402

TAU = math.tau


# ---------- materials ----------

def mat(name, colors, scale=3.0, rough=0.6, bump=0.25, metal=0.0, coat=0.0, detail=6.0, stretch=(1, 1, 1),
        emit=0.0):
    """A mottled surface: noise through a colour ramp, with a matching bump."""
    m = rig.material(name, colors[0], metal=metal, rough=rough, coat=coat)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    mapping = nt.nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = stretch
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = scale
    nz.inputs['Detail'].default_value = detail
    nz.inputs['Roughness'].default_value = 0.62
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    el = ramp.color_ramp.elements
    n = len(colors)
    lo, hi = 0.34, 0.68
    el[0].position, el[0].color = lo, rig.linear(colors[0])
    el[1].position, el[1].color = hi, rig.linear(colors[-1])
    for i in range(1, n - 1):
        el.new(lo + (hi - lo) * i / (n - 1)).color = rig.linear(colors[i])
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = bump
    bp.inputs['Distance'].default_value = 0.12
    fine = nt.nodes.new('ShaderNodeTexNoise')
    fine.inputs['Scale'].default_value = scale * 5
    fine.inputs['Detail'].default_value = 4
    nt.links.new(geo.outputs['Position'], mapping.inputs['Vector'])
    nt.links.new(mapping.outputs['Vector'], nz.inputs['Vector'])
    nt.links.new(mapping.outputs['Vector'], fine.inputs['Vector'])
    nt.links.new(nz.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], p.inputs['Base Color'])
    nt.links.new(fine.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], p.inputs['Normal'])
    if emit:
        nt.links.new(ramp.outputs['Color'], p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = emit
    return m


def banded(name, colors, band=7.0, rough=0.7):
    """Sediment layers: colour chosen by height, wobbled a little."""
    m = rig.material(name, colors[0], rough=rough)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 2.2
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    add = nt.nodes.new('ShaderNodeMath')
    add.operation = 'MULTIPLY_ADD'
    add.inputs[1].default_value = 0.22
    mul = nt.nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    mul.inputs[1].default_value = band / 2
    frac = nt.nodes.new('ShaderNodeMath')
    frac.operation = 'FRACT'
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation = 'CONSTANT'
    el = ramp.color_ramp.elements
    el[0].position, el[0].color = 0.0, rig.linear(colors[0])
    el[1].position, el[1].color = 1 / len(colors), rig.linear(colors[1])
    for i in range(2, len(colors)):
        el.new(i / len(colors)).color = rig.linear(colors[i])
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = 0.35
    bp.inputs['Distance'].default_value = 0.1
    fine = nt.nodes.new('ShaderNodeTexNoise')
    fine.inputs['Scale'].default_value = 14
    nt.links.new(geo.outputs['Position'], sep.inputs[0])
    nt.links.new(geo.outputs['Position'], nz.inputs['Vector'])
    nt.links.new(geo.outputs['Position'], fine.inputs['Vector'])
    nt.links.new(nz.outputs['Fac'], add.inputs[0])
    nt.links.new(sep.outputs['Z'], add.inputs[2])
    nt.links.new(add.outputs[0], mul.inputs[0])
    nt.links.new(mul.outputs[0], frac.inputs[0])
    nt.links.new(frac.outputs[0], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], p.inputs['Base Color'])
    nt.links.new(fine.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], p.inputs['Normal'])
    return m


def cracked(name, crust, hot, scale=3.2, strength=5.0, width=0.07):
    """Dark crust split by glowing seams."""
    m = rig.material(name, crust, rough=0.55)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 3.0
    warp = nt.nodes.new('ShaderNodeVectorMath')
    warp.operation = 'MULTIPLY_ADD'
    warp.inputs[1].default_value = (0.3, 0.3, 0.3)
    vor = nt.nodes.new('ShaderNodeTexVoronoi')
    vor.feature = 'DISTANCE_TO_EDGE'
    vor.inputs['Scale'].default_value = scale
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    el = ramp.color_ramp.elements
    el[0].position, el[0].color = 0.0, (1, 1, 1, 1)
    el[1].position, el[1].color = width, (0, 0, 0, 1)
    colour = nt.nodes.new('ShaderNodeValToRGB')
    c = colour.color_ramp.elements
    c[0].position, c[0].color = 0.0, rig.linear('#C41A00')
    c[1].position, c[1].color = 1.0, rig.linear(hot)
    c.new(0.55).color = rig.linear('#FF6A00')
    mul = nt.nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    mul.inputs[1].default_value = strength
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = 0.6
    bp.inputs['Distance'].default_value = 0.1
    nt.links.new(geo.outputs['Position'], nz.inputs['Vector'])
    nt.links.new(nz.outputs['Color'], warp.inputs[0])
    nt.links.new(geo.outputs['Position'], warp.inputs[2])
    nt.links.new(warp.outputs[0], vor.inputs['Vector'])
    nt.links.new(vor.outputs['Distance'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], colour.inputs['Fac'])
    nt.links.new(colour.outputs['Color'], p.inputs['Emission Color'])
    nt.links.new(ramp.outputs['Color'], mul.inputs[0])
    nt.links.new(mul.outputs[0], p.inputs['Emission Strength'])
    nt.links.new(vor.outputs['Distance'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], p.inputs['Normal'])
    return m


def glowing(name, color, strength=2.5):
    return rig.material(name, color, rough=0.3, emit=color, emit_strength=strength)


# ---------- meshes ----------

def obj(name, bm, material, smooth=True, bevel=0.0):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for poly in me.polygons:
            poly.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(42))
    o = bpy.data.objects.new(name, me)
    me.materials.append(material)
    bpy.context.scene.collection.objects.link(o)
    if bevel:
        mod = o.modifiers.new('bv', 'BEVEL')
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = 'ANGLE'
    return o


def rock(material, pos, size, seed=0, squash=(1, 1, 0.75), rough=0.32, sub=4):
    """A weathered boulder: a displaced icosphere with a few flat fracture faces."""
    rnd = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    cuts = [(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.4, 1))).normalized(),
             rnd.uniform(0.66, 0.9)) for _ in range(9)]
    off = Vector((rnd.uniform(0, 50), rnd.uniform(0, 50), rnd.uniform(0, 50)))
    for v in bm.verts:
        d = v.co.normalized()
        r = 1.0 + rough * noise.fractal(d * 1.7 + off, 0.9, 2.0, 4)
        p = d * r
        for n, lim in cuts:
            over = p.dot(n) - lim
            if over > 0:
                p -= n * over * 0.92
        v.co = Vector((p.x * squash[0], p.y * squash[1], p.z * squash[2])) * size + Vector(pos)
    return obj('rock', bm, material)


def outline_radius(a, radius, seed):
    return radius * (1.0 + 0.1 * noise.noise(Vector((math.cos(a) * 1.6 + seed, math.sin(a) * 1.6, seed * 0.7)))
                     + 0.05 * noise.noise(Vector((math.cos(a) * 5 + seed, math.sin(a) * 5, 3.1))))


def island(top, side, under, seed, radius=1.18, lump=0.05, height=None):
    """The floating slab: a textured cap, a rocky flank and a tapering root."""
    n = 96
    # cap
    bm = bmesh.new()
    rings = 14
    grid = []
    centre = bm.verts.new((0, 0, lump * 0.5 + (height(0, 0) if height else 0)))
    for i in range(1, rings + 1):
        f = i / rings
        ring = []
        for j in range(n):
            a = j / n * TAU
            r = outline_radius(a, radius, seed) * f
            x, y = math.cos(a) * r, math.sin(a) * r
            z = lump * noise.fractal(Vector((x * 2.2 + seed, y * 2.2, 0)), 1.0, 2.0, 4) * (1 - f ** 6)
            z += lump * 0.5 * (1 - f * f) + (height(x, y) if height else 0)
            if i == rings:
                z = -0.02
            ring.append(bm.verts.new((x, y, z)))
        grid.append(ring)
    for j in range(n):
        bm.faces.new((centre, grid[0][j], grid[0][(j + 1) % n]))
        for i in range(rings - 1):
            bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][(j + 1) % n], grid[i][(j + 1) % n]))
    bm.normal_update()
    obj('cap', bm, top)
    # lip and flank
    levels = [(-0.02, 1.0), (-0.07, 1.035), (-0.14, 0.985), (-0.24, 0.93), (-0.33, 0.95), (-0.42, 0.84),
              (-0.52, 0.72), (-0.62, 0.66), (-0.72, 0.47), (-0.84, 0.36), (-0.94, 0.19), (-1.03, 0.07)]

    def flank(rows, material, name):
        bm = bmesh.new()
        made = []
        for z, k in rows:
            ring = []
            for j in range(n):
                a = j / n * TAU
                r = outline_radius(a, radius, seed) * k
                jag = 0.0 if z > -0.05 else 0.11 * noise.fractal(
                    Vector((math.cos(a) * 4 + seed, math.sin(a) * 4, z * 6)), 0.8, 2.1, 4)
                drop = 0.0 if z > -0.1 else 0.08 * noise.noise(Vector((math.cos(a) * 7, math.sin(a) * 7, seed + z)))
                ring.append(bm.verts.new((math.cos(a) * (r + jag), math.sin(a) * (r + jag), z + drop)))
            made.append(ring)
        for i in range(len(made) - 1):
            for j in range(n):
                bm.faces.new((made[i][j], made[i + 1][j], made[i + 1][(j + 1) % n], made[i][(j + 1) % n]))
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)
        bm.normal_update()
        off = Vector((seed * 3.1, seed * 1.7, seed))
        for v in bm.verts:
            if v.co.z < -0.06:
                v.co += v.normal * 0.055 * noise.fractal(v.co * 4.5 + off, 0.7, 2.0, 4)
        bm.normal_update()
        obj(name, bm, material)

    flank(levels[:4], side, 'lip')
    flank(levels[3:], under, 'root')
    rnd = random.Random(seed)
    for i in range(12):
        a = -math.pi * (0.04 + 0.92 * i / 11)
        z = rnd.uniform(-0.5, -0.16)
        r = outline_radius(a, radius, seed) * (0.9 + z * 0.35)
        rock(under if i % 3 else side, (math.cos(a) * r, math.sin(a) * r, z), rnd.uniform(0.07, 0.15), seed + i,
             (1, 1, 1.25))
    for i in range(4):
        rock(under, (rnd.uniform(-0.9, 0.9), rnd.uniform(-0.5, 0.2), rnd.uniform(-1.02, -0.82)),
             rnd.uniform(0.04, 0.085), seed + 40 + i)


def prism(material, base, height, radius, tilt=(0.0, 0.0), sides=6, tip=0.32, twist=0.0, bevel=0.012):
    """A pointed crystal or a basalt column (tip=0), standing on `base`."""
    bm = bmesh.new()
    body = height * (1 - tip)
    low = [bm.verts.new((math.cos(twist + i / sides * TAU) * radius * 0.86,
                         math.sin(twist + i / sides * TAU) * radius * 0.86, 0)) for i in range(sides)]
    high = [bm.verts.new((math.cos(twist + i / sides * TAU) * radius,
                          math.sin(twist + i / sides * TAU) * radius, body)) for i in range(sides)]
    for i in range(sides):
        bm.faces.new((low[i], low[(i + 1) % sides], high[(i + 1) % sides], high[i]))
    if tip:
        point = bm.verts.new((0, 0, height))
        for i in range(sides):
            bm.faces.new((high[i], high[(i + 1) % sides], point))
    else:
        bm.faces.new(high)
    rot = Matrix.Rotation(tilt[0], 4, 'X') @ Matrix.Rotation(tilt[1], 4, 'Y')
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(base)) @ rot, verts=bm.verts[:])
    bm.normal_update()
    return obj('prism', bm, material, smooth=False, bevel=bevel)


def cluster(material, pos, scale, seed, count=6):
    rnd = random.Random(seed)
    prism(material, pos, scale, scale * 0.2, (rnd.uniform(-0.1, 0.1), rnd.uniform(-0.1, 0.1)))
    for i in range(count):
        a = i / count * TAU + rnd.uniform(-0.3, 0.3)
        lean = rnd.uniform(0.35, 0.8)
        h = scale * rnd.uniform(0.42, 0.72)
        prism(material, (pos[0] + math.cos(a) * scale * 0.18, pos[1] + math.sin(a) * scale * 0.18, pos[2] - 0.02),
              h, h * 0.2, (-math.sin(a) * lean, math.cos(a) * lean))


def cyl(material, pos, r1, r2, depth, seg=32, bevel=0.012):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=depth)
    bmesh.ops.translate(bm, verts=bm.verts[:], vec=Vector(pos) + Vector((0, 0, depth / 2)))
    bm.normal_update()
    return obj('cyl', bm, material, bevel=bevel)


def ball(material, pos, r, squash=(1, 1, 1), sub=3):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    for v in bm.verts:
        v.co = Vector((v.co.x * squash[0], v.co.y * squash[1], v.co.z * squash[2])) + Vector(pos)
    return obj('ball', bm, material)


def leafy(material, pos, r, seed):
    """A clump of foliage."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1.0)
    off = Vector((seed, seed * 2, seed * 3))
    for v in bm.verts:
        d = v.co.normalized()
        k = 1.0 + 0.28 * noise.noise(d * 4.5 + off) + 0.12 * noise.noise(d * 11 + off)
        v.co = d * r * k + Vector(pos)
    return obj('leaf', bm, material)


def tree(bark, leaves, pos, h, seed):
    x, y, z = pos
    cyl(bark, (x, y, z - 0.03), h * 0.09, h * 0.05, h * 0.5, 10)
    rnd = random.Random(seed)
    leafy(leaves, (x, y, z + h * 0.68), h * 0.3, seed)
    for i in range(4):
        a = i / 4 * TAU + rnd.random()
        leafy(leaves, (x + math.cos(a) * h * 0.2, y + math.sin(a) * h * 0.2, z + h * rnd.uniform(0.5, 0.68)),
              h * 0.19, seed + i + 1)


def pine(bark, leaves, snow, pos, h, seed):
    x, y, z = pos
    cyl(bark, (x, y, z - 0.03), h * 0.07, h * 0.04, h * 0.3, 8)
    for i in range(4):
        r = h * (0.3 - i * 0.055)
        base = z + h * (0.2 + i * 0.18)
        cyl(leaves, (x, y, base), r, 0.004, h * 0.32, 14)
        if snow:
            cyl(snow, (x, y, base + h * 0.14), r * 0.6, 0.004, h * 0.19, 14)


def ribbon(material, points, widths, lift=0.0):
    """A flat strip through `points` (water, paths, lava flows)."""
    bm = bmesh.new()
    rows = []
    steps = 10
    pts, ws = [], []
    for i in range(len(points) - 1):
        p0, p1 = points[max(0, i - 1)], points[i]
        p2, p3 = points[i + 1], points[min(len(points) - 1, i + 2)]
        for s in range(steps):
            t = s / steps
            v = [0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t
                        + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t) for k in range(3)]
            pts.append(Vector(v))
            ws.append(widths[i] * (1 - t) + widths[i + 1] * t)
    pts.append(Vector(points[-1]))
    ws.append(widths[-1])
    for i, p in enumerate(pts):
        d = (pts[min(len(pts) - 1, i + 1)] - pts[max(0, i - 1)])
        side = Vector((-d.y, d.x, 0))
        if side.length < 1e-4:
            side = Vector((1, 0, 0))
        side.normalize()
        row = [bm.verts.new(p + side * ws[i] * k + Vector((0, 0, lift))) for k in (-1, -0.5, 0, 0.5, 1)]
        rows.append(row)
    for i in range(len(rows) - 1):
        for k in range(4):
            bm.faces.new((rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]))
    bm.normal_update()
    return obj('ribbon', bm, material)


def torus(material, pos, major, minor, squash=1.0, jag=0.0, seed=0):
    bm = bmesh.new()
    nu, nv = 80, 18
    rows = []
    for i in range(nu):
        a = i / nu * TAU
        row = []
        for j in range(nv):
            b = j / nv * TAU
            r = minor * (1 + jag * noise.fractal(Vector((math.cos(a) * 3 + seed, math.sin(a) * 3, b)), 0.8, 2.0, 4))
            d = major + math.cos(b) * r
            row.append(bm.verts.new((pos[0] + math.cos(a) * d, pos[1] + math.sin(a) * d,
                                     pos[2] + math.sin(b) * r * squash)))
        rows.append(row)
    for i in range(nu):
        for j in range(nv):
            bm.faces.new((rows[i][j], rows[(i + 1) % nu][j], rows[(i + 1) % nu][(j + 1) % nv], rows[i][(j + 1) % nv]))
    bm.normal_update()
    return obj('torus', bm, material)


def scatter(rnd, count, radius=1.0, avoid=()):
    """Random ground points that keep clear of the (x, y, r) discs in `avoid`."""
    out = []
    for _ in range(count * 30):
        if len(out) >= count:
            break
        a, d = rnd.random() * TAU, math.sqrt(rnd.random()) * radius
        x, y = math.cos(a) * d, math.sin(a) * d
        if all((x - ax) ** 2 + (y - ay) ** 2 > ar * ar for ax, ay, ar in avoid):
            out.append((x, y))
    return out


def coins(material, pos, count, spread, seed):
    rnd = random.Random(seed)
    for i in range(count):
        x = rnd.gauss(0, spread)
        y = rnd.gauss(0, spread * 0.8)
        z = max(0.0, 0.2 * (1 - (x * x + y * y) / (spread * spread * 4)))
        o = cyl(material, (0, 0, -0.008), 0.05, 0.05, 0.016, 20, bevel=0.004)
        o.location = (pos[0] + x, pos[1] + y, pos[2] + z * rnd.random() + 0.02)
        o.rotation_euler = (rnd.uniform(-0.5, 0.5), rnd.uniform(-0.5, 0.5), rnd.random() * TAU)


def light(pos, color, energy, radius=0.2):
    lamp = bpy.data.lights.new('p', 'POINT')
    lamp.energy, lamp.color, lamp.shadow_soft_size = energy, rig.linear(color)[:3], radius
    o = bpy.data.objects.new('p', lamp)
    o.location = pos
    bpy.context.scene.collection.objects.link(o)


# ---------- the nine places, seated on the ground (version 8) ----------
# Everything above is also used by art/lands.py: leave it as it is. New parts for the places go here.

TILT, VIEW = 35.0, 3.03   # how the picture is taken
BASE_Z, BASE_Y = -0.22, 0.63  # the foot of every place lies this deep, its middle at this height of the picture
BYTES = {1: 25354, 2: 20412, 3: 22556, 4: 19910, 5: 19790, 6: 25558, 7: 23786, 8: 29624, 9: 26168}  # no file may grow


def soft(name, colors, rough=0.6, scale=1.5, coat=0.0, bump=0.04, stretch=(1, 1, 1), metal=0.0, emit=0.0):
    """Two or three tones in large calm patches; no grain."""
    return mat(name, colors, scale, rough, bump, metal, coat, 0.6, stretch, emit)


def lit(name, colors, rough=0.6, coat=0.0):
    """Pale on top, deep below: leaves, moss and snow painted with a broad brush."""
    m = rig.material(name, colors[0], rough=rough, coat=coat)
    nt = m.node_tree
    geo, sep = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    el = ramp.color_ramp.elements
    el[0].position, el[0].color = 0.0, rig.linear(colors[0])
    el[1].position, el[1].color = 0.92, rig.linear(colors[-1])
    for i in range(1, len(colors) - 1):
        el.new(0.86 * i / (len(colors) - 1)).color = rig.linear(colors[i])
    nt.links.new(geo.outputs['Normal'], sep.inputs[0])
    nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    return m


def disc(m, z0, z1, r0, r1, seed=0, wob=0.018, at=(0, 0), ry=1.0, bevel=0.03, n=72):
    """A layer of ground: a round slab whose edge wanders a little. The same seed gives the same edge."""
    rs = random.Random(seed)
    ph = [(rs.uniform(0, TAU), rs.uniform(0.5, 1) * wob, f) for f in (2, 3, 5)]
    bm = bmesh.new()
    lo, hi = [], []
    for i in range(n):
        a = i / n * TAU
        k = 1 + sum(w * math.sin(a * f + p) for p, w, f in ph)
        x, y = math.cos(a) * k, math.sin(a) * k * ry
        lo.append(bm.verts.new((at[0] + x * r0, at[1] + y * r0, z0)))
        hi.append(bm.verts.new((at[0] + x * r1, at[1] + y * r1, z1)))
    for i in range(n):
        bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
    bm.faces.new(hi)
    return obj('disc', bm, m, bevel=bevel)


def stone_at(m, x, y, z, size, seed, squash=(1.1, 0.95, 0.8)):
    """A worn boulder with a few broad faces."""
    return rock(m, (x, y, z), size, seed, squash, 0.1, 4)


def rim_stones(m, spots, z=-0.15, radius=1.14):
    """Boulders half sunk in the edge: (degrees, size)."""
    for i, (deg, s) in enumerate(spots):
        a = math.radians(deg)
        stone_at(m, math.cos(a) * radius, math.sin(a) * radius, z, s, 500 + i * 7)


def bar(m, a, b, r0, r1=None, seg=16, bevel=0.0):
    a, b = Vector(a), Vector(b)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r0, radius2=r0 if r1 is None else r1, depth=d.length)
    o = obj('bar', bm, m, bevel=bevel)
    o.matrix_world = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    return o


def crown(leaves, pos, r, seed, lumps=7):
    """Foliage as a few big round tufts."""
    rs = random.Random(seed)
    x, y, z = pos
    ball(leaves, pos, r * 0.8, sub=4)
    for i in range(lumps):
        a = i / lumps * TAU + rs.uniform(-0.2, 0.2)
        k = r * rs.uniform(0.4, 0.6)
        ball(leaves, (x + math.cos(a) * r * 0.62, y + math.sin(a) * r * 0.62, z + r * rs.uniform(-0.36, 0.2)), k, (1, 1, 0.86), 4)
    ball(leaves, (x - r * 0.12, y - r * 0.1, z + r * 0.52), r * 0.62, (1, 1, 0.8), 4)


def round_tree(bark, leaves, x, y, h, seed):
    bar(bark, (x, y, -0.03), (x, y, h * 0.6), h * 0.085, h * 0.06)
    crown(leaves, (x, y, h * 0.72), h * 0.31, seed)


def fir(bark, leaves, snow, x, y, h):
    bar(bark, (x, y, -0.03), (x, y, h * 0.3), h * 0.07)
    for i in range(3):
        r, z = h * (0.3 - i * 0.075), h * (0.16 + i * 0.24)
        cyl(leaves, (x, y, z), r, 0.01, h * 0.42, 20, 0.02)
        cyl(snow, (x, y, z + h * 0.17), r * 0.64, 0.01, h * 0.27, 20, 0.02)


def crag(m, pos, r, h, seed, cap=None, top=0.0, sides=9, bend=1.25, snowline=0.55):
    """A mountain in broad faces. top > 0 leaves an open mouth, cap paints everything above the snowline."""
    rs = random.Random(seed)
    k = [[rs.uniform(0.86, 1.12) for _ in range(sides)] for _ in range(4)]
    turn = rs.uniform(0, TAU)

    def point(j, t, grow=0.0):
        f = t * 3
        i = min(2, int(f))
        w = k[i][j] * (1 - f + i) + k[i + 1][j] * (f - i)
        d = (top + (r - top) * (1 - t) ** bend) * w + grow
        a = turn + (j + 0.3 * (t * 3 % 1)) / sides * TAU
        return pos[0] + math.cos(a) * d, pos[1] + math.sin(a) * d, pos[2] + h * t + grow * 0.6

    def skin(material, heights, grow):
        bm = bmesh.new()
        rows = [[bm.verts.new(point(j, t(j) if callable(t) else t, grow)) for j in range(sides)] for t in heights]
        for a, b in zip(rows, rows[1:]):
            for j in range(sides):
                bm.faces.new((a[j], a[(j + 1) % sides], b[(j + 1) % sides], b[j]))
        if top < 0.02 or grow:
            bm.faces.new(rows[-1])
        obj('crag', bm, material, smooth=False, bevel=0.02)

    skin(m, (0, 0.33, 0.66, 1.0), 0.0)
    if cap:
        skin(cap, (lambda j: snowline + (0.16 if j % 2 else -0.05), 0.84, 1.0), 0.025)


def palm_tree(bark, leaves, nut, x, y, h, lean, seed, k=1.0):
    n = 8
    for i in range(n):
        t = i / n
        cyl(bark, (x + lean * t ** 1.5, y, -0.02 + h * t), (0.066 - t * 0.02) * k, (0.052 - t * 0.02) * k, h / n * 1.2, 14, 0.01)
    top = Vector((x + lean, y, h))
    rs = random.Random(seed)
    for i in range(8):
        a = i / 8 * TAU + rs.uniform(-0.12, 0.12)
        e = Vector((math.cos(a), math.sin(a), 0)) * k
        # each leaf is a ridge with two falling sides
        bm = bmesh.new()
        rows = []
        for s in range(9):
            t = s / 8
            w = 0.115 * k * math.sin(math.pi * min(1, 0.12 + t * 0.9)) ** 0.8
            c = top + e * 0.5 * t + Vector((0, 0, k * (0.34 * t - 0.6 * t * t)))
            side = Vector((-math.sin(a), math.cos(a), 0)) * w
            rows.append([bm.verts.new(c - side - Vector((0, 0, w * 0.45))), bm.verts.new(c), bm.verts.new(c + side - Vector((0, 0, w * 0.45)))])
        for p, q in zip(rows, rows[1:]):
            for j in range(2):
                bm.faces.new((p[j], p[j + 1], q[j + 1], q[j]))
        obj('leaf', bm, leaves, smooth=False)
    for d in (-1, 1):
        ball(nut, (top.x + d * 0.05 * k, top.y - 0.06 * k, top.z - 0.04 * k), 0.055 * k)


def daylight(sky, amount=0.45, sun=3.3, fill=0.55, exposure=0.0):
    """The light of the painted lands, turned a little to the front so that standing things show their faces."""
    scene = rig.reset(view=VIEW, tilt=TILT)
    for o in [o for o in scene.collection.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    for direction, color, energy, angle in (((1.0, 0.45, -1.5), '#FFEBCC', sun, 6), ((-1.0, -0.2, -0.6), '#8CD6FF', 0.8, 12)):
        d = bpy.data.lights.new('sun', 'SUN')
        d.energy, d.color, d.angle = energy, rig.linear(color)[:3], math.radians(angle)
        o = bpy.data.objects.new('sun', d)
        o.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(o)
    nodes = scene.world.node_tree.nodes
    nodes['Background'].inputs['Strength'].default_value = fill
    for e in (n for n in nodes if n.type == 'VALTORGB'):
        for s in e.color_ramp.elements:
            s.color = [s.color[i] * (1 - amount) + rig.linear(sky)[i] * amount for i in range(3)] + [1.0]
    scene.view_settings.exposure = exposure
    a = math.radians(TILT)
    up = Vector((0, math.sin(a), math.cos(a)))
    scene.camera.location = Vector((0, 0, BASE_Z)) + up * (BASE_Y - 0.5) * VIEW + Vector((0, -math.cos(a), math.sin(a))) * 10
    return scene


def riverbank():
    daylight('#CFE6E8', exposure=0.1)
    grass = soft('grass', ['#46A93A', '#63C443', '#93D64E'], 0.7, 1.3)
    soil = soft('soil', ['#80502C', '#A86E3A'], 0.8)
    stone = soft('stone', ['#87929A', '#AAB4B8', '#CDD4D2'], 0.6, 2.0)
    water = soft('water', ['#1787D4', '#27B4EC', '#62D6F6'], 0.1, 1.4, 0.6)
    foam = rig.material('foam', '#E4F6FA', rough=0.5)
    sand = soft('sand', ['#E2BE74', '#F3D793'], 0.8)
    bark = soft('bark', ['#6A3D1E', '#8F5A2C'], 0.7)
    wood = soft('wood', ['#9C5A2A', '#C98444'], 0.55, 3.0)
    leaves = lit('leaves', ['#157A34', '#35AE3F', '#A6DE4C'])
    disc(soil, BASE_Z, -0.05, 1.26, 1.24, 1)
    disc(grass, -0.09, 0.0, 1.24, 1.21, 1, bevel=0.045)
    rim_stones(stone, [(200, 0.17), (217, 0.11), (236, 0.14), (315, 0.15), (332, 0.1), (351, 0.15), (172, 0.12)], -0.13)
    path = [(-0.42, 1.12, 0), (-0.2, 0.62, 0), (0.14, 0.2, 0), (-0.02, -0.3, 0), (0.2, -0.78, 0), (0.28, -1.17, 0)]
    ribbon(sand, path, [0.24, 0.27, 0.31, 0.31, 0.32, 0.29], 0.008)
    ribbon(water, path, [0.16, 0.19, 0.23, 0.23, 0.24, 0.22], 0.02)
    # over the edge and into a puddle at its foot
    ribbon(water, [(0.28, -1.16, 0.021), (0.29, -1.25, -0.01), (0.295, -1.29, -0.1), (0.3, -1.3, BASE_Z)], [0.22, 0.21, 0.2, 0.2])
    disc(water, BASE_Z, BASE_Z + 0.02, 0.32, 0.31, 7, 0.05, (0.3, -1.36), 0.4, 0.008)
    for i, (x, y, r) in enumerate([(0.14, -1.36, 0.06), (0.25, -1.39, 0.075), (0.38, -1.385, 0.065), (0.47, -1.35, 0.05)]):
        ball(foam, (x, y, BASE_Z + 0.03), r, (1.1, 1, 0.75))
    # a plank bridge
    arch = [(0.01 + x, 0.13 - 0.55 * x * x) for x in (-0.36, -0.18, 0.0, 0.18, 0.36)]
    for x, z in arch:
        o = cyl(wood, (0, 0, -0.17), 0.12, 0.12, 0.34, 4, 0.016)
        o.matrix_world = (Matrix.Translation((x, -0.28, z)) @ Matrix.Rotation((x - 0.01) * 1.0, 4, 'Y') @ Matrix.Diagonal((1, 1, 0.4, 1))
                          @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Rotation(math.pi / 4, 4, 'Z'))
    for y in (-0.44, -0.13):
        for (x0, z0), (x1, z1) in zip(arch, arch[1:]):
            bar(bark, (x0, y, z0 + 0.15), (x1, y, z1 + 0.15), 0.025)
        for x, z in arch[::2]:
            bar(bark, (x, y, z), (x, y, z + 0.18), 0.032)
    round_tree(bark, leaves, -0.7, 0.32, 1.36, 4)
    round_tree(bark, leaves, 0.6, 0.56, 1.2, 14)
    round_tree(bark, leaves, 0.92, 0.04, 0.72, 19)
    for x, y, s in ((-0.45, -0.62, 0.15), (0.62, -0.66, 0.12), (-0.62, -0.5, 0.09)):
        stone_at(stone, x, y, 0.04, s, int(s * 1000))
    cluster(rig.gem('dew', '#19C6EE', 0.25), (-0.84, -0.42, -0.01), 0.36, 5, 4)
    cluster(rig.gem('honey', '#FFB92E', 0.22), (0.86, -0.5, -0.01), 0.32, 7, 4)
    petals = [soft('p1', ['#FFE27A', '#FFE27A']), soft('p2', ['#FF8FB4', '#FF8FB4']), soft('p3', ['#FFF6E4', '#FFF6E4'])]
    for i, (x, y) in enumerate([(-0.3, -0.92), (-0.62, -0.84), (0.5, 0.02), (0.72, -0.2), (-0.45, 0.02), (-1.0, 0.0), (0.12, 0.88), (0.3, 0.72)]):
        ball(petals[i % 3], (x, y, 0.025), 0.036, (1, 1, 0.6))


def cliffs():
    daylight('#C8D8DE', 0.4, 3.5, exposure=0.1)
    tones = [soft('b%d' % i, c, 0.5, 1.6) for i, c in enumerate((['#566884', '#677C9A'], ['#697F9E', '#8096B2'], ['#4A5A74', '#5A6C88']))]
    moss = lit('moss', ['#3E7A5C', '#5B9E6C', '#8CC98A'])
    sea = soft('sea', ['#0C84CC', '#1CA8E0', '#58D2EC'], 0.1, 1.5, 0.6)
    foam = rig.material('foam', '#DDF1F4', rough=0.5)
    amber = rig.gem('amber', '#FFB222', 0.3)
    rnd = random.Random(11)

    def column(x, y, h, r, green=False):
        prism(tones[rnd.randrange(3)], (x, y, BASE_Z), h - BASE_Z, r, sides=6, tip=0, twist=math.pi / 6, bevel=0.02)
        if green:
            prism(moss, (x, y, h - 0.02), 0.05, r * 0.96, sides=6, tip=0, twist=math.pi / 6, bevel=0.02)

    disc(tones[2], BASE_Z, -0.06, 1.1, 1.1, 2, 0.0)
    disc(sea, -0.07, -0.03, 1.1, 1.1, 2, 0.0, bevel=0)
    # the edge is a ring of low columns
    n = 26
    for i in range(n):
        a = i / n * TAU
        back = max(0.0, math.sin(a))
        column(math.cos(a) * 1.13, math.sin(a) * 1.13, (-0.02, 0.05, -0.05, 0.02)[i % 4] + back * 0.2, 0.138, i % 4 == 1)

    def stack(cx, cy, rows, peak, r):
        for gx in range(-rows, rows + 1):
            for gy in range(-rows, rows + 1):
                x, y = cx + (gx + (gy % 2) * 0.5) * r * 1.74, cy + gy * r * 1.5
                d = math.hypot(x - cx, y - cy) / (rows * r * 1.75)
                if d > 1.05 or math.hypot(x, y) > 1.12:
                    continue
                h = max(0.1, peak * (1 - d * 0.72) + rnd.uniform(-0.1, 0.1))
                column(x, y, h, r, h > peak * 0.5)

    stack(-0.42, 0.44, 2, 1.24, 0.155)
    stack(0.66, 0.42, 1, 0.72, 0.155)
    disc(foam, -0.04, -0.022, 0.6, 0.59, 3, 0.05, (-0.42, 0.36), 0.95, 0)
    disc(foam, -0.04, -0.022, 0.38, 0.37, 9, 0.05, (0.66, 0.34), 0.95, 0)
    cluster(amber, (0.2, -0.32, -0.04), 0.74, 21, 6)
    cluster(amber, (-0.62, -0.62, -0.04), 0.42, 22, 4)
    cluster(amber, (0.76, -0.48, -0.04), 0.36, 24, 4)
    for x, y, r in ((-0.18, -0.78, 0.13), (0.42, -0.76, 0.1), (-0.9, -0.3, 0.1)):
        disc(foam, -0.04, -0.024, r, r, int(r * 100), 0.06, (x, y), 0.45, 0)


def canyon():
    daylight('#F2E2C8', 0.4, 3.3, exposure=0.06)
    sand = soft('sand', ['#EDA24E', '#F8BF6C', '#FFD890'], 0.8, 1.2)
    red = soft('red', ['#B4472A', '#C95C32'], 0.7)
    rust = soft('rust', ['#D9713A', '#E98A48'], 0.7)
    cream = soft('cream', ['#F6C684', '#FFDCA2'], 0.7)
    bands = [red, rust, cream, rust, red, cream]
    cactus = lit('cactus', ['#11743C', '#2BA352', '#7ED668'], 0.5)
    leaves = lit('leaves', ['#13854A', '#35B656', '#A2DE50'], 0.5)
    bark = soft('bark', ['#8E5A2A', '#BC8446'], 0.7, 4)
    nut = soft('nut', ['#7A4A1E', '#A06428'], 0.5)
    water = soft('water', ['#06A99B', '#19CDBA', '#6EE8D4'], 0.1, 1.6, 0.6)
    jade = rig.gem('jade', '#14D884', 0.2)
    disc(red, BASE_Z, -0.14, 1.26, 1.25, 3)
    disc(cream, -0.15, -0.095, 1.22, 1.22, 3, bevel=0.01)
    disc(rust, -0.1, -0.04, 1.24, 1.23, 3, bevel=0.01)
    disc(sand, -0.05, 0.0, 1.23, 1.2, 3)

    def mesa(cx, cy, r, h, seed, n=6):
        z = -0.02
        for i in range(n):
            t = i / n
            k = 1 - 0.34 * t - (0.05 if i % 2 else 0)
            dz = h / n
            disc(bands[(i + seed) % 6], z, z + dz * 1.04, r * k, r * (k - 0.03), seed * 9 + i // 2, 0.05, (cx, cy), 0.9, 0.02, 40)
            z += dz
        disc(sand, z - 0.01, z + 0.03, r * 0.66, r * 0.6, seed * 9 + 2, 0.05, (cx, cy), 0.9, 0.015, 40)

    mesa(-0.62, 0.44, 0.44, 1.2, 4, 7)
    mesa(0.66, 0.46, 0.38, 0.86, 8, 5)
    # a stone arch between them
    for i in range(9):
        a = math.pi * i / 8
        o = rock(bands[i % 3], (0, 0, 0), 0.12, 60 + i, (1, 1, 1), 0.06)
        o.location = (0.05 - math.cos(a) * 0.27, 0.66, math.sin(a) * 0.52 + 0.04)
    disc(red, 0.0, 0.03, 0.5, 0.48, 5, 0.04, (0.12, -0.42), 0.8, 0.012)
    disc(water, 0.02, 0.036, 0.42, 0.42, 5, 0.04, (0.12, -0.42), 0.8, 0)
    palm_tree(bark, leaves, nut, -0.5, -0.38, 0.84, -0.16, 3)
    palm_tree(bark, leaves, nut, 0.76, -0.3, 0.6, 0.12, 5, 0.85)
    x, y, h = -0.94, -0.3, 0.46
    bar(cactus, (x, y, -0.02), (x, y, h), 0.085, 0.08)
    ball(cactus, (x, y, h), 0.08)
    for s, t in ((-1, 0.42), (1, 0.6)):
        bar(cactus, (x, y, h * t), (x + s * 0.15, y, h * t), 0.045)
        bar(cactus, (x + s * 0.15, y, h * t), (x + s * 0.15, y, h * t + 0.15), 0.045)
        ball(cactus, (x + s * 0.15, y, h * t), 0.045)
        ball(cactus, (x + s * 0.15, y, h * t + 0.15), 0.045)
    cluster(jade, (-0.46, -0.84, -0.01), 0.4, 31, 5)
    cluster(jade, (0.72, -0.76, -0.01), 0.3, 32, 4)
    for x, y, s in ((0.98, -0.52, 0.1), (-0.14, -1.0, 0.07), (0.14, 0.2, 0.08), (0.36, -1.0, 0.06)):
        stone_at(rust, x, y, 0.03, s, int(s * 1000))


def grotto():
    daylight('#DCCFD2', 0.4, 3.9, 0.6, 0.12)
    floor = soft('floor', ['#6E6466', '#857874', '#9C8E86'], 0.65, 1.3)
    stone = soft('stone', ['#847A80', '#A29699', '#C2B6B2'], 0.6, 1.6)
    dark = soft('dark', ['#5B525C', '#716771'], 0.65)
    hollow = rig.material('hollow', '#3A2348', rough=0.6)
    violet = rig.gem('violet', '#9B3DF0', 0.28)
    pink = rig.gem('pink', '#E060E8', 0.28)
    lilac = rig.gem('lilac', '#C39BFF', 0.24)
    disc(dark, BASE_Z, -0.08, 1.26, 1.23, 4)
    disc(floor, -0.1, 0.0, 1.22, 1.19, 4)
    rim_stones(stone, [(196, 0.15), (240, 0.17), (308, 0.16), (344, 0.15)], -0.13)
    # the cave: a dome of boulders split open in front
    for i in range(9):
        a = math.pi * i / 8
        x, up = math.cos(a), math.sin(a)
        s = (0.36, 0.3, 0.38, 0.3, 0.4, 0.31, 0.37, 0.3, 0.36)[i]
        rock(stone, (x * 0.82, 0.36 + 0.05 * (i % 2), 0.1 + up * 0.86), s, 100 + i, (1, 1, 1), 0.05, 4)
        rock(dark, (x * 0.6, 0.72, 0.12 + up * 0.62), 0.42, 140 + i, (1, 0.9, 1), 0.05, 4)
    cluster(lilac, (-0.68, 0.34, 0.86), 0.34, 46, 4)
    cluster(violet, (0.5, 0.36, 1.12), 0.36, 47, 4)
    ball(hollow, (0, 0.62, 0.3), 0.68, (1, 0.35, 0.95), 4)
    for i in range(9):
        a = math.pi * (i + 0.5) / 9
        c, s = math.cos(a), math.sin(a)
        base = Vector((c * 0.6, 0.34, 0.14 + s * 0.66))
        bar(violet if i % 2 else pink, base, base + Vector((-c, -0.35, -s)) * 0.3, 0.1, 0.0, 6)
    cluster(violet, (0.0, 0.12, -0.02), 0.94, 41, 7)
    cluster(pink, (-0.62, -0.26, -0.02), 0.52, 42, 5)
    cluster(lilac, (0.64, -0.2, -0.02), 0.58, 43, 5)
    cluster(violet, (0.56, -0.8, -0.02), 0.34, 44, 4)
    disc(stone, -0.01, 0.05, 0.36, 0.33, 6, 0.04, (-0.16, -0.7), 0.8, 0.02)
    disc(soft('pool', ['#7C4BD8', '#A77CF4'], 0.08, 2.0, 0.6, emit=0.25), 0.03, 0.055, 0.27, 0.27, 6, 0.04, (-0.16, -0.7), 0.8, 0)


def frozen():
    daylight('#D3E6F6', 0.6, 3.0, 0.52, -0.16)
    snow = lit('snow', ['#A2C8E4', '#C4DFF1', '#E2F0F8'], 0.5)
    ice = soft('ice', ['#4DB2E4', '#74CBF0', '#A6E2F8'], 0.12, 1.5, 0.7)
    slate = soft('slate', ['#456486', '#5C7FA3'], 0.55)
    crystal = rig.gem('cryo', '#16C8F2', 0.25)
    deep = rig.gem('sapph', '#2E76F0', 0.25)
    leaves = lit('leaves', ['#12525C', '#1F7A72', '#3FA088'])
    bark = soft('bark', ['#5A3A26', '#7A5438'])
    disc(ice, BASE_Z, -0.06, 1.25, 1.21, 5, bevel=0.04)
    disc(snow, -0.09, 0.0, 1.25, 1.21, 5, bevel=0.045)
    # the snow hangs over the shelf in soft lobes
    rs = random.Random(23)
    for i in range(12):
        a = math.radians(188 + i * 14.9)
        s = rs.uniform(0.09, 0.17)
        ball(snow, (math.cos(a) * 1.12, math.sin(a) * 1.12, -0.07), s, (1.2, 0.9, 0.62))
    crag(slate, (0.02, 0.5, -0.03), 0.72, 1.42, 7, snow, snowline=0.5)
    crag(slate, (-0.52, 0.42, -0.03), 0.46, 0.8, 3, snow, snowline=0.5)
    crag(slate, (0.56, 0.44, -0.03), 0.5, 0.92, 12, snow, snowline=0.5)
    # the cave mouth
    glow = rig.material('mouth', '#0E5A8C', rough=0.3, emit='#2FC8F4', emit_strength=0.9)
    ball(glow, (0.0, -0.06, 0.12), 0.26, (1, 0.35, 1.15), 4)
    for i in range(9):
        a = math.pi * i / 8
        stone_at(ice, -math.cos(a) * 0.29, -0.1, 0.05 + math.sin(a) * 0.36, 0.105, 240 + i, (1, 1, 1))
    cluster(crystal, (-0.62, -0.3, -0.02), 0.66, 51, 6)
    cluster(deep, (0.6, -0.36, -0.02), 0.52, 52, 5)
    fir(bark, leaves, snow, 0.95, 0.1, 0.72)
    fir(bark, leaves, snow, -0.98, 0.12, 0.64)
    fir(bark, leaves, snow, -0.34, -0.78, 0.44)
    disc(ice, 0.0, 0.015, 0.33, 0.32, 8, 0.05, (0.22, -0.78), 0.62, 0.006)


def magma():
    daylight('#E6D2C4', 0.4, 4.0, 0.65, 0.16)
    top = soft('top', ['#6E5850', '#86695E'], 0.55, 1.4)
    stone = soft('stone', ['#5C4844', '#7A605A'], 0.5, 1.6)
    dark = soft('dark', ['#3E3233', '#52423F'], 0.55)
    lava = soft('lava', ['#F04A08', '#FF7A14', '#FFB02E'], 0.35, 2.2, emit=0.75)
    core = soft('core', ['#FFA022', '#FFD04A'], 0.35, 2.2, emit=0.8)
    ember = rig.gem('ember', '#FF8A00', 0.35)
    ruby = rig.gem('ruby', '#F0244A', 0.25)
    obsidian = rig.material('obs', '#8A7078', metal=0.3, rough=0.2, coat=0.8)
    disc(dark, BASE_Z, -0.15, 1.26, 1.24, 6)
    disc(lava, -0.16, -0.08, 1.215, 1.215, 6, bevel=0)
    disc(top, -0.09, 0.0, 1.23, 1.18, 6)
    rim_stones(stone, [(196, 0.15), (226, 0.15), (318, 0.16), (344, 0.14)], -0.13)
    crag(stone, (-0.02, 0.36, -0.03), 0.86, 1.16, 5, top=0.24, sides=11, bend=1.5)
    disc(lava, 1.02, 1.06, 0.23, 0.22, 4, 0.02, (-0.02, 0.36), bevel=0)
    disc(core, 1.05, 1.075, 0.14, 0.13, 4, 0.04, (-0.02, 0.33), bevel=0)
    for m, k, lift in ((lava, 1.0, 0.0), (core, 0.45, 0.018)):
        ribbon(m, [(0.0, 0.2, 1.1 + lift), (0.02, 0.06, 0.86 + lift), (0.0, -0.12, 0.46 + lift), (0.03, -0.32, 0.2 + lift), (0.08, -0.56, 0.05 + lift)],
               [0.12 * k, 0.12 * k, 0.14 * k, 0.17 * k, 0.24 * k])
        # glowing cracks in the ground
        for a, b, c_ in (((-0.3, -0.62), (-0.52, -0.84), (-0.68, -0.96)), ((0.46, -0.72), (0.68, -0.86), (0.76, -0.9)), ((-0.36, -0.5), (-0.7, -0.3), (-1.08, -0.3)),
                         ((0.42, -0.5), (0.72, -0.26), (1.1, -0.2))):
            ribbon(m, [(*a, 0.006 + lift * 0.4), (*b, 0.006 + lift * 0.4), (*c_, 0.006 + lift * 0.4)], [0.045 * k, 0.035 * k, 0.012 * k])
        # the pool runs over the edge
        disc(m, 0.0, 0.02 + lift * 0.6, 0.48 * (1 if m is lava else 0.72), 0.47 * (1 if m is lava else 0.7), 8, 0.05, (0.08, -0.72), 0.62, 0)
        ribbon(m, [(0.1, -0.9, 0.022 + lift * 0.6), (0.13, -1.17, 0.018 + lift * 0.6), (0.135, -1.27, -0.05), (0.14, -1.3, BASE_Z)],
               [0.2 * k, 0.16 * k, 0.14 * k, 0.14 * k], 0.004 if m is core else 0.0)
    disc(lava, BASE_Z, BASE_Z + 0.02, 0.26, 0.25, 7, 0.05, (0.14, -1.34), 0.4, 0)
    for x, y, h, t in ((-0.92, 0.12, 0.62, -0.1), (0.9, 0.2, 0.72, 0.12), (0.7, 0.04, 0.42, -0.08)):
        prism(obsidian, (x, y, -0.03), h, h * 0.2, (0.05, t), 5, 0.45, bevel=0.015)
    cluster(ruby, (-0.68, -0.52, -0.02), 0.5, 61, 5)
    cluster(ember, (0.74, -0.48, -0.02), 0.46, 62, 5)
    for x, y, z, r in ((-0.12, 0.3, 1.22, 0.05), (0.1, 0.34, 1.3, 0.038), (0.0, 0.3, 1.4, 0.03), (0.2, 0.3, 1.18, 0.028), (-0.24, 0.3, 1.36, 0.024)):
        ball(core, (x, y, z), r)


def vault():
    daylight('#F0E8DC', 0.45, 3.1, 0.52, 0.0)
    marble = soft('marble', ['#E6D9BE', '#F4E9D0', '#FBF3E0'], 0.3, 1.2, 0.3)
    shade = soft('shade', ['#CDB88E', '#DFCCA4'], 0.4, 1.2, 0.2)
    gold = rig.gold('gold', '#F6B22E', 0.24)
    pale = rig.gold('pale', '#FFDC82', 0.2)
    red = soft('carpet', ['#B01838', '#CC2A48'], 0.65, 3)
    green = rig.material('door', '#0F6B47', rough=0.4, coat=0.3)
    sapphire = rig.gem('sapphire', '#2A6CF0', 0.22)
    ruby = rig.gem('ruby', '#E5324A', 0.22)
    leaves = lit('leaves', ['#12703C', '#2FA24C', '#94D658'])
    disc(shade, BASE_Z, -0.12, 1.27, 1.27, 0, 0, bevel=0.02)
    disc(gold, -0.13, -0.09, 1.215, 1.215, 0, 0, bevel=0.01)
    disc(marble, -0.1, 0.0, 1.2, 1.2, 0, 0, bevel=0.025)
    torus(gold, (0, 0, 0.0), 1.06, 0.022, 0.5)
    for w, z in ((0.82, 0.0), (0.72, 0.09)):
        cyl(marble, (0, 0.34, z), w, w, 0.09, 72, 0.02)
    floor = 0.18
    ribbon(red, [(0, -1.2, 0.0), (0, -0.8, 0.0), (0, -0.485, 0.0)], [0.17] * 3, 0.014)
    ribbon(red, [(0, -1.19, 0.014), (0, -1.215, -0.02), (0, -1.225, -0.1)], [0.17] * 3)
    ribbon(red, [(0, -0.48, 0.012), (0, -0.49, 0.1), (0, -0.44, 0.104), (0, -0.385, 0.104)], [0.17] * 4)
    ribbon(red, [(0, -0.38, 0.1), (0, -0.392, 0.19), (0, -0.3, 0.194), (0, 0.0, 0.194)], [0.17] * 4)
    cyl(shade, (0, 0.38, floor), 0.36, 0.36, 0.56, 40)
    door = cyl(gold, (0, 0, 0), 0.17, 0.17, 0.05, 40, 0.01)
    door.matrix_world = Matrix.Translation((0, 0.05, floor + 0.3)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    door = cyl(green, (0, 0, 0), 0.125, 0.125, 0.08, 40, 0.01)
    door.matrix_world = Matrix.Translation((0, 0.05, floor + 0.3)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    for i in range(8):
        a = i / 8 * TAU + TAU / 16
        x, y = math.cos(a) * 0.56, 0.34 + math.sin(a) * 0.56
        cyl(gold, (x, y, floor), 0.095, 0.09, 0.06, 24)
        cyl(marble, (x, y, floor + 0.05), 0.068, 0.058, 0.52, 24)
        cyl(gold, (x, y, floor + 0.54), 0.06, 0.095, 0.07, 24)
    z = floor + 0.6
    cyl(marble, (0, 0.34, z), 0.69, 0.69, 0.1, 72, 0.02)
    cyl(gold, (0, 0.34, z + 0.09), 0.62, 0.59, 0.05, 72, 0.012)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=32, radius=0.54)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.001], context='VERTS')
    for v in bm.verts:
        v.co = Vector((v.co.x, v.co.y + 0.34, v.co.z * 0.86 + z + 0.13))
    bm.normal_update()
    obj('dome', bm, gold)
    for i in range(10):
        a = (i + 0.5) / 10 * TAU
        pts = []
        for k in range(11):
            b = k / 11 * math.pi / 2
            pts.append(Vector((math.cos(a) * math.cos(b) * 0.545, 0.34 + math.sin(a) * math.cos(b) * 0.545, z + 0.13 + math.sin(b) * 0.545 * 0.86)))
        for p, q in zip(pts, pts[1:]):
            bar(pale, p, q, 0.018, seg=8)
    cyl(gold, (0, 0.34, z + 0.57), 0.09, 0.05, 0.08, 24)
    ball(ruby, (0, 0.34, z + 0.7), 0.08, sub=1)
    rnd = random.Random(3)
    for cx, cy, count, sp in ((-0.66, -0.46, 26, 0.13), (0.68, -0.44, 24, 0.12)):
        ball(gold, (cx, cy, -0.02), 0.2, (1.1, 0.9, 0.62))
        for i in range(count):
            x, y = rnd.gauss(0, sp), rnd.gauss(0, sp * 0.8)
            o = cyl(pale if i % 3 == 0 else gold, (0, 0, -0.014), 0.075, 0.075, 0.028, 24, 0.006)
            o.location = (cx + x, cy + y, 0.02 + max(0, 0.13 - (x * x + y * y) * 3))
            o.rotation_euler = (rnd.uniform(-0.4, 0.4), rnd.uniform(-0.4, 0.4), 0)
    cluster(sapphire, (-0.68, -0.42, 0.08), 0.34, 71, 4)
    cluster(ruby, (0.7, -0.4, 0.08), 0.3, 72, 4)
    for s in (-1, 1):
        cyl(gold, (s * 0.96, 0.24, 0), 0.1, 0.14, 0.17, 28)
        crown(leaves, (s * 0.96, 0.24, 0.32), 0.17, 5)
        crown(leaves, (s * 0.96, 0.24, 0.55), 0.11, 9)


def crater():
    daylight('#A8BCE8', 0.5, 4.0, 0.65, 0.2)
    dust = soft('dust', ['#3F5698', '#5069AE', '#6782C2'], 0.65, 1.3)
    rim = soft('rim', ['#4C64A8', '#6C86C8', '#90A8DC'], 0.6, 1.7)
    night = soft('night', ['#22305F', '#2F4078'], 0.6)
    ice = soft('ice', ['#1C94D4', '#38BCEC', '#8CE4F6'], 0.08, 1.8, 0.7, emit=0.3)
    body = soft('body', ['#4A5C94', '#7488C0'], 0.45, 1.8)
    glow = rig.material('vein', '#7CE8F6', rough=0.3, emit='#5CDCF4', emit_strength=0.9)
    cyan = rig.gem('cyan', '#22CCF0', 0.28)
    sun = rig.material('sun', '#FFC53F', metal=0.2, rough=0.25, coat=0.4, emit='#FFA21A', emit_strength=0.25)
    tail = [soft('t%d' % i, [c, c], 0.4, emit=e) for i, (c, e) in enumerate((('#FFC23A', 0.7), ('#BDF2FA', 0.7), ('#FF9A2E', 0.7)))]
    disc(night, BASE_Z, -0.09, 1.26, 1.23, 8)
    disc(dust, -0.11, 0.0, 1.23, 1.19, 8)
    rim_stones(rim, [(192, 0.17), (214, 0.12), (238, 0.15), (264, 0.11), (292, 0.14), (318, 0.17), (344, 0.14)], -0.13)
    # the wall of the crater and the ice in it
    for i in range(17):
        a = i / 17 * TAU + 0.1
        stone_at(rim, math.cos(a) * 0.74, math.sin(a) * 0.7, 0.03, 0.19 + 0.03 * math.sin(i * 2.4), 400 + i, (1.15, 1.05, 0.85))
    disc(ice, 0.0, 0.06, 0.64, 0.64, 4, 0.02, bevel=0)
    # the fallen star: chiselled rock, its cracks full of light
    c, r = Vector((0.0, 0.08, 0.5)), 0.47
    ball(glow, c, r * 0.86, sub=4)
    rs = random.Random(9)
    seeds = [Vector((math.cos(i * 2.39996) * math.sqrt(1 - z * z), math.sin(i * 2.39996) * math.sqrt(1 - z * z), z))
             for i, z in ((i, 1 - 2 * (i + 0.5) / 13) for i in range(13))]
    seeds = [(s + Vector((rs.uniform(-0.36, 0.36), rs.uniform(-0.36, 0.36), rs.uniform(-0.36, 0.36)))).normalized() for s in seeds]
    for i, s in enumerate(seeds):  # one plate for every seed: the part of the ball that is nearest to it
        deep = (0.99, 0.91, 0.95)[i % 3]
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=4, radius=r * 1.06)
        for o in seeds:
            if o is not s:
                n = (o - s).normalized()
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(s + o) * r * 0.5 - n * 0.022, plane_no=n, clear_outer=True)
        for v in bm.verts:
            over = v.co.dot(s) - r * deep
            if over > 0:
                v.co -= s * over
            v.co += c
        bm.normal_update()
        obj('plate', bm, body, bevel=0.012)
    # its tail: long flames, ice inside and gold outside, all from behind the stone
    d = Vector((0.62, 0.12, 0.78)).normalized()
    across = Vector((0.78, 0, -0.62))
    for k, w, ln, m in ((0.0, 0.26, 1.02, 1), (0.2, 0.17, 0.86, 0), (-0.2, 0.17, 0.84, 0), (0.34, 0.11, 0.66, 2), (-0.34, 0.11, 0.62, 2)):
        a = c + across * k + Vector((0, 0.16, 0)) + d * 0.1
        bar(tail[m], a, a + d * ln - across * k * 0.25, w, 0.0, 14)
    cluster(cyan, (-0.92, -0.2, -0.02), 0.56, 81, 5)
    cluster(cyan, (0.94, -0.14, -0.02), 0.46, 82, 5)
    cluster(cyan, (-0.3, -0.98, -0.02), 0.32, 84, 4)

    def star(x, y, z, s):
        bm = bmesh.new()
        ring = [bm.verts.new((math.sin(i * math.pi / 5) * s * (0.46 if i % 2 else 1), 0, math.cos(i * math.pi / 5) * s * (0.46 if i % 2 else 1))) for i in range(10)]
        front, back = bm.verts.new((0, -s * 0.34, 0)), bm.verts.new((0, s * 0.34, 0))
        for i in range(10):
            bm.faces.new((ring[i], ring[(i + 1) % 10], front))
            bm.faces.new((ring[(i + 1) % 10], ring[i], back))
        bm.normal_update()
        obj('star', bm, sun, smooth=False).matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(-0.3, 4, 'X') @ Matrix.Rotation(0.2, 4, 'Y')

    star(0.5, -0.92, 0.1, 0.17)
    star(-0.62, 0.7, 0.42, 0.13)


PLACES = [riverbank, cliffs, canyon, grotto, frozen, magma, vault, crater]


def shoot(index, out=None, quick=False, samples=32):
    """Take the picture: warm ink line, clean edge, no larger a file than it was."""
    import io
    from PIL import Image, ImageEnhance, ImageFilter
    scene = bpy.context.scene
    px = 192 if quick else 384
    scene.render.resolution_x = scene.render.resolution_y = px
    scene.cycles.samples = 8 if quick else samples
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.max_bounces = 5
    file = os.path.join(bpy.app.tempdir, 'r.png')
    scene.render.filepath = file
    bpy.ops.render.render(write_still=True)
    img = Image.open(file).convert('RGBA')
    alpha = img.getchannel('A')  # the places lead, the land steps back: a little more colour than the light gives
    img = ImageEnhance.Contrast(ImageEnhance.Color(img.convert('RGB')).enhance(1.16)).enhance(1.06).convert('RGBA')
    img.putalpha(alpha)
    line = img.getchannel('A').filter(ImageFilter.MaxFilter(5 if quick else 9)).filter(ImageFilter.GaussianBlur(0.7)).point(lambda v: int(v * 0.9))
    done = Image.new('RGBA', img.size, (*rig.INK, 0))
    done.putalpha(line)
    done.alpha_composite(img)
    box = done.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    free = [round(v / px * 100, 1) for v in (box[0], box[1], px - box[2], px - box[3])]
    path = os.path.join(out or rig.ASSETS, *([] if out else ['map']), f'{index}.webp')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    q = 88
    while True:
        b = io.BytesIO()
        done.save(b, 'WEBP', quality=q, method=6, alpha_quality=90)
        if b.tell() <= BYTES[index] or q < 40:
            break
        q -= 2
    open(path, 'wb').write(b.getvalue())
    print('wrote', path, b.tell(), 'q', q, 'free % left top right bottom', free, 'SHORT OF ROOM' if min(free) < 5.4 else '', flush=True)


def main():
    args = sys.argv[1:]
    quick = '--quick' in args
    out = None
    if '--out' in args:
        i = args.index('--out')
        out = args[i + 1]
        del args[i:i + 2]
    for index in [int(a) for a in args if a != '--quick'] or range(1, 9):
        PLACES[index - 1]()
        shoot(index, out, quick)


main()
