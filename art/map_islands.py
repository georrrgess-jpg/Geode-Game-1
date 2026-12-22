"""The eight places on the Map, one floating island each.

    python art/map_islands.py            # all eight -> src/assets/map/1..8.webp
    python art/map_islands.py 3 6        # only these
    python art/map_islands.py 3 --out /some/dir   # preview renders elsewhere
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


# ---------- the eight places ----------

def riverbank():
    grass = mat('grass', ['#2F8F35', '#55C23C', '#A6E24A'], 3.4, 0.75, 0.5)
    soil = mat('soil', ['#7A4A28', '#B4793F'], 5, 0.8, 0.5)
    stone = mat('stone', ['#6F7C8E', '#9DACBC', '#C9D4DC'], 4, 0.55, 0.4)
    water = mat('water', ['#0F86D8', '#21B8EE', '#7FE3FF'], 2.6, 0.08, 0.18, coat=0.6, stretch=(2.4, 1, 1))
    foam = rig.material('foam', '#F2FDFF', rough=0.5, emit='#CFF4FF', emit_strength=0.35)
    sand = mat('sand', ['#D9B56C', '#F6DC97'], 6, 0.8, 0.3)
    bark = mat('bark', ['#5B3418', '#8A5526'], 8, 0.8, 0.6, stretch=(3, 3, 0.6))
    leaves = mat('leaves', ['#1E8A3A', '#45C141', '#C4EE4C'], 6, 0.6, 0.6)
    island(grass, soil, stone, 1)
    path = [(-0.55, 0.95, 0.06), (-0.12, 0.45, 0.062), (0.2, 0.08, 0.062), (0.02, -0.45, 0.062), (0.22, -0.9, 0.055),
            (0.28, -1.2, -0.03)]
    ribbon(sand, path, [0.2, 0.25, 0.3, 0.27, 0.27, 0.24], -0.008)
    ribbon(water, path, [0.12, 0.15, 0.2, 0.18, 0.19, 0.17], 0.012)
    ribbon(water, [(0.28, -1.19, 0.0), (0.3, -1.27, -0.2), (0.31, -1.27, -0.55), (0.32, -1.24, -0.95)],
           [0.17, 0.16, 0.13, 0.08])
    rnd = random.Random(3)
    for i in range(34):
        ball(foam, (0.31 + rnd.uniform(-0.2, 0.2), -1.27 + rnd.uniform(-0.08, 0.06), rnd.uniform(-1.02, -0.8)),
             rnd.uniform(0.015, 0.05), sub=2)
    tree(bark, leaves, (-0.66, 0.15, 0.04), 0.92, 4)
    tree(bark, leaves, (-0.36, 0.62, 0.04), 0.7, 9)
    tree(bark, leaves, (0.72, 0.45, 0.04), 0.8, 14)
    tree(bark, leaves, (0.88, -0.02, 0.04), 0.52, 19)
    for i, (x, y, s) in enumerate([(-0.35, -0.55, 0.17), (-0.17, -0.7, 0.1), (0.48, -0.3, 0.13), (0.35, -0.62, 0.08),
                                   (0.45, 0.2, 0.09), (-0.8, -0.35, 0.12)]):
        rock(stone, (x, y, 0.06), s, 30 + i)
    geode_gem = rig.gem('dew', '#38E1FF', 0.35)
    cluster(geode_gem, (-0.56, -0.62, 0.02), 0.3, 5, 4)
    cluster(rig.gem('honey', '#FFC93C', 0.3), (0.68, -0.55, 0.02), 0.24, 7, 4)
    petals = [glowing('p1', '#FFF3A0', 0.3), glowing('p2', '#FF7FB0', 0.3), glowing('p3', '#FFFFFF', 0.25)]
    for i, (x, y) in enumerate(scatter(rnd, 60, 1.0, [(0.1, 0.0, 0.36), (0.1, -0.7, 0.3), (-0.2, 0.5, 0.25)])):
        ball(petals[i % 3], (x, y, 0.085), 0.022, (1, 1, 0.6), 2)


def cliffs():
    moss = mat('moss', ['#2E5E66', '#41817E', '#83BFA0'], 4, 0.7, 0.5)
    basalt = mat('basalt', ['#2E3A52', '#4B5C7A', '#7C8FAD'], 6, 0.42, 0.45)
    dark = mat('dark', ['#232B40', '#475470'], 5, 0.5, 0.5)
    sea = mat('sea', ['#0B5C9E', '#1293C9', '#6FE0E8'], 3, 0.08, 0.3, coat=0.6)
    foam = rig.material('foam', '#EFFDFF', rough=0.5, emit='#CDEFFF', emit_strength=0.3)
    amber = rig.gem('amber', '#FFA31A', 0.55)
    island(sea, dark, dark, 2)
    rnd = random.Random(11)

    def stack(cx, cy, rows, peak, r=0.12):
        for gx in range(-rows, rows + 1):
            for gy in range(-rows, rows + 1):
                x = cx + (gx + (gy % 2) * 0.5) * r * 1.72
                y = cy + gy * r * 1.5
                d = math.hypot(x - cx, y - cy) / (rows * r * 1.75)
                if d > 1.05:
                    continue
                h = max(0.08, peak * (1 - d * 0.75) + rnd.uniform(-0.12, 0.12))
                prism(basalt, (x, y, -0.02), h, r * 0.99, sides=6, tip=0, twist=math.pi / 6, bevel=0.016)
                if h > peak * 0.55:
                    prism(moss, (x, y, h - 0.025), 0.04, r * 0.93, sides=6, tip=0, twist=math.pi / 6)

    stack(-0.48, 0.3, 3, 0.92)
    stack(0.62, 0.2, 2, 0.62, 0.11)
    stack(0.0, -0.62, 1, 0.22, 0.11)
    torus(foam, (-0.48, 0.3, 0.02), 0.62, 0.03, 0.6, 1.5, 3)
    torus(foam, (0.62, 0.2, 0.02), 0.4, 0.028, 0.6, 1.5, 9)
    for i, (x, y) in enumerate(scatter(rnd, 46, 1.08, [(-0.48, 0.3, 0.55), (0.62, 0.2, 0.33)])):
        ball(foam, (x, y, 0.04), rnd.uniform(0.012, 0.03), (1.6, 1, 0.5), 2)
    cluster(amber, (0.12, -0.12, 0.02), 0.62, 21, 6)
    cluster(amber, (-0.72, -0.5, 0.02), 0.32, 22, 4)
    cluster(amber, (-0.45, 0.24, 0.9), 0.3, 23, 4)
    cluster(amber, (0.8, -0.45, 0.02), 0.26, 24, 4)
    light((0.1, -0.45, 0.35), '#FFB347', 9)


def canyon():
    sand = mat('sand', ['#E2873A', '#F4AE55', '#FFD585'], 2.6, 0.85, 0.35, stretch=(1, 2.6, 1))
    layers = banded('layers', ['#B9452B', '#E06A32', '#F59B45', '#C9522E', '#FFC978'], 6.4)
    deep = banded('deep', ['#7E2F2C', '#A8442F', '#C9622F', '#8E3A2C'], 7.0)
    cactus = mat('cactus', ['#13803F', '#2FB455', '#8BE06A'], 9, 0.5, 0.35)
    water = mat('water', ['#06A99B', '#19D3BE', '#9CF7E4'], 3, 0.07, 0.15, coat=0.6)
    leaves = mat('leaves', ['#0F9A52', '#3CCB57', '#B7EE52'], 7, 0.55, 0.4)
    bark = mat('bark', ['#8A5A2B', '#C08A48'], 10, 0.8, 0.6)
    jade = rig.gem('jade', '#14E08A', 0.4)
    island(sand, layers, deep, 3)

    def mesa(cx, cy, r, h, seed):
        z = -0.02
        rnd = random.Random(seed)
        tiers = [(1.0, 0.92, 0.42), (0.84, 0.76, 0.34), (0.66, 0.62, 0.24)]
        for k0, k1, part in tiers:
            o = cyl(layers, (cx + rnd.uniform(-0.03, 0.03), cy, z), r * k0, r * k1, h * part, 40, 0.02)
            for v in o.data.vertices:
                a = math.atan2(v.co.y - cy, v.co.x - cx)
                wob = 1 + 0.16 * noise.noise(Vector((math.cos(a) * 3 + seed, math.sin(a) * 3, v.co.z * 2)))
                v.co.x = cx + (v.co.x - cx) * wob
                v.co.y = cy + (v.co.y - cy) * wob
            z += h * part

    mesa(-0.58, 0.34, 0.42, 1.0, 4)
    mesa(0.6, 0.4, 0.34, 0.72, 8)
    mesa(0.9, -0.1, 0.17, 0.36, 12)
    # a stone arch between the mesas
    pts = 15
    for i in range(pts):
        a = math.pi * i / (pts - 1)
        rock(layers, (0.02 - math.cos(a) * 0.3, 0.72, math.sin(a) * 0.46 + 0.02), 0.105 - 0.03 * math.sin(a), 60 + i,
             (1, 1, 1))
    cyl(water, (0.12, -0.36, 0.035), 0.43, 0.43, 0.02, 56)
    torus(mat('bank', ['#C9772F', '#F1B25C'], 8, 0.8, 0.5), (0.12, -0.36, 0.045), 0.45, 0.04, 0.7, 0.9, 5)

    def palm(x, y, h, lean, seed):
        for i in range(9):
            t = i / 9
            cyl(bark, (x + lean * t * t, y, 0.02 + h * t * 0.95), 0.052 - t * 0.02, 0.043 - t * 0.016, h / 8, 10)
        top = (x + lean, y, 0.02 + h)
        rnd = random.Random(seed)
        for i in range(8):
            a = i / 8 * TAU + rnd.uniform(-0.2, 0.2)
            ex, ey = math.cos(a), math.sin(a)
            ribbon(leaves, [top, (top[0] + ex * 0.17, top[1] + ey * 0.17, top[2] + 0.09),
                            (top[0] + ex * 0.4, top[1] + ey * 0.4, top[2] - 0.12)], [0.035, 0.09, 0.006])
        ball(mat('nut', ['#7A4A1E', '#B9772F'], 12, 0.6, 0.3), (top[0], top[1] - 0.05, top[2] - 0.02), 0.055)

    palm(-0.36, -0.42, 0.78, -0.2, 3)
    palm(0.6, -0.36, 0.56, 0.18, 5)
    for x, y, h in [(-0.82, -0.25, 0.4), (0.3, 0.18, 0.28)]:
        cyl(cactus, (x, y, 0), 0.075, 0.07, h, 14)
        ball(cactus, (x, y, h), 0.07)
        for side, at in ((-1, 0.45), (1, 0.62)):
            ball(cactus, (x + side * 0.09, y, h * at), 0.047, (2.1, 1, 1))
            cyl(cactus, (x + side * 0.15, y, h * at), 0.043, 0.04, h * 0.3, 10)
            ball(cactus, (x + side * 0.15, y, h * at + h * 0.3), 0.04)
    cluster(jade, (-0.55, -0.7, 0.01), 0.38, 31, 5)
    cluster(jade, (0.45, -0.78, 0.01), 0.26, 32, 4)
    rnd = random.Random(8)
    for i, (x, y) in enumerate(scatter(rnd, 18, 1.02, [(0.12, -0.36, 0.55), (-0.58, 0.34, 0.45), (0.6, 0.4, 0.38)])):
        rock(layers, (x, y, 0.04), rnd.uniform(0.03, 0.07), 80 + i)


def grotto():
    floor = mat('floor', ['#35225C', '#573A8C', '#8E65C4'], 4, 0.6, 0.5)
    stone = mat('stone', ['#3B2A62', '#5D4590', '#8F74C0'], 4.5, 0.5, 0.6)
    under = mat('under', ['#241640', '#4B3275'], 5, 0.6, 0.6)
    violet = rig.gem('violet', '#A53BFF', 0.55)
    pink = rig.gem('pink', '#FF4FD8', 0.65)
    lilac = rig.gem('lilac', '#C79BFF', 0.45)
    pool = glowing('pool', '#B44CFF', 1.0)
    island(floor, stone, under, 4)
    # the cave: a horseshoe of boulders around a split geode wall
    rnd = random.Random(17)
    for i in range(19):
        a = math.pi * i / 18
        x, y = math.cos(a) * 0.82, 0.18 + math.sin(a) * 0.55
        h = math.sin(a) * 0.5
        rock(stone, (x, y, 0.12 + h * 0.3), 0.24 + h * 0.1, 100 + i, (1, 1, 1.2))
        if 0.15 < a < 2.99:
            rock(stone, (x * 0.86, y + 0.04, 0.34 + h * 0.85), 0.18 + h * 0.08, 140 + i, (1.1, 1, 1))
    for i in range(16):
        a = math.pi * (i + 0.5) / 16
        x, z = math.cos(a) * 0.52, 0.1 + math.sin(a) * 0.62
        h = rnd.uniform(0.2, 0.34)
        prism(violet if i % 3 else pink, (x, 0.45, z), h, h * 0.24,
              (math.radians(20), -math.atan2(math.cos(a), math.sin(a)) * -1 + math.pi))
    cluster(violet, (0.0, 0.2, 0.02), 0.82, 41, 7)
    cluster(pink, (-0.52, -0.2, 0.02), 0.5, 42, 5)
    cluster(lilac, (0.55, -0.12, 0.02), 0.56, 43, 5)
    cluster(violet, (0.42, -0.72, 0.02), 0.28, 44, 4)
    cluster(lilac, (-0.72, -0.62, 0.02), 0.24, 45, 4)
    cluster(pink, (-0.82, 0.55, 0.45), 0.32, 46, 4)
    cluster(violet, (0.82, 0.5, 0.45), 0.36, 47, 4)
    cyl(pool, (-0.12, -0.62, 0.03), 0.27, 0.27, 0.02, 40)
    torus(stone, (-0.12, -0.62, 0.05), 0.29, 0.045, 0.9, 1.2, 2)
    for i, (x, y) in enumerate(scatter(rnd, 22, 1.0, [(-0.12, -0.62, 0.35), (0.0, 0.2, 0.4)])):
        ball(pink if i % 2 else lilac, (x, y, 0.07), rnd.uniform(0.012, 0.028), sub=1)
    light((0, -0.1, 0.55), '#D36BFF', 26)


def frozen():
    snow = mat('snow', ['#B9DCF5', '#E6F5FF', '#FFFFFF'], 3, 0.45, 0.3, coat=0.2)
    ice = mat('ice', ['#4FB6E8', '#8ADBF7', '#D2F6FF'], 4, 0.12, 0.35, coat=0.8)
    rockm = mat('rockm', ['#2F4C73', '#4C78A3', '#85B4D6'], 5, 0.4, 0.5)
    crystal = rig.gem('cryo', '#19D8FF', 0.45)
    deep = rig.gem('sapph', '#2E7BF6', 0.45)
    pale = rig.gem('pale', '#BDF2FF', 0.35)
    leaves = mat('leaves', ['#12506B', '#1D7A80', '#45AFA0'], 9, 0.7, 0.4)
    bark = mat('bark', ['#4A3226', '#7A5438'], 8, 0.8, 0.5)
    island(snow, ice, rockm, 5, lump=0.09)
    rnd = random.Random(23)
    for i in range(34):
        a = math.radians(rnd.uniform(5, 355))
        z = -0.07
        r = outline_radius(a, 1.18, 5) * 1.02
        h = rnd.uniform(0.1, 0.34)
        cyl(pale if i % 3 else crystal, (math.cos(a) * r, math.sin(a) * r, z - h), 0.003, h * 0.14, h, 6, 0)
    # the mountain and its cave mouth
    for i, (x, y, z, s) in enumerate([(-0.05, 0.5, 0.2, 0.45), (-0.45, 0.42, 0.1, 0.32), (0.42, 0.45, 0.14, 0.36),
                                      (-0.02, 0.55, 0.62, 0.3), (-0.05, 0.57, 0.92, 0.17)]):
        rock(rockm, (x, y, z), s, 200 + i, (1, 0.9, 1.15), 0.3, 5)
        rock(snow, (x, y + 0.02, z + s * 0.62), s * 0.7, 220 + i, (1.05, 0.95, 0.5), 0.22)
    cyl(glowing('mouth', '#35E6FF', 2.2), (0, 0, 0), 0.19, 0.19, 0.02, 32).matrix_world = (
        Matrix.Translation((-0.02, 0.05, 0.17)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    torus_pts = 11
    for i in range(torus_pts):
        a = math.pi * i / (torus_pts - 1)
        rock(ice, (-0.02 - math.cos(a) * 0.25, 0.03, 0.14 + math.sin(a) * 0.26), 0.085, 240 + i, (1, 1, 1))
    cluster(crystal, (-0.62, -0.18, 0.04), 0.66, 51, 6)
    cluster(deep, (0.68, -0.22, 0.04), 0.54, 52, 5)
    cluster(pale, (0.1, -0.72, 0.04), 0.36, 53, 5)
    pine(bark, leaves, snow, (0.84, 0.28, 0.02), 0.68, 1)
    pine(bark, leaves, snow, (-0.9, 0.22, 0.02), 0.58, 2)
    pine(bark, leaves, snow, (-0.3, -0.72, 0.02), 0.4, 3)
    cyl(ice, (0.32, -0.34, 0.05), 0.28, 0.28, 0.02, 40)
    for i, (x, y) in enumerate(scatter(rnd, 16, 1.0, [(0.32, -0.34, 0.35), (-0.02, 0.4, 0.55)])):
        rock(snow, (x, y, 0.04), rnd.uniform(0.04, 0.085), 260 + i)
    light((-0.02, -0.25, 0.25), '#4FE8FF', 10)


def magma():
    crust = cracked('crust', '#2B1A1E', '#FFD23F', 2.6, 6.0, 0.075)
    stone = mat('stone', ['#2A1E2C', '#4A3040', '#6E4650'], 5, 0.38, 0.6)
    under = cracked('under', '#1E1219', '#FFB000', 3.4, 4.0, 0.045)
    lava = cracked('lava', '#D93A00', '#FFF07A', 5.0, 7.0, 0.3)
    hot = glowing('hot', '#FF6A00', 4.0)
    ruby = rig.gem('ruby', '#FF1F4B', 0.55)
    ember = rig.gem('ember', '#FF8A00', 0.75)
    obsidian = rig.material('obs', '#241826', metal=0.3, rough=0.12, coat=1.0)
    island(crust, stone, under, 6)
    # the volcano
    n, rings = 64, 16
    bm = bmesh.new()
    made = []
    for i in range(rings + 1):
        t = i / rings
        r = 0.7 * (1 - t) ** 1.35 + 0.17
        z = -0.02 + 0.92 * t
        ring = []
        for j in range(n):
            a = j / n * TAU
            k = 1 + 0.2 * noise.fractal(Vector((math.cos(a) * 3, math.sin(a) * 3, t * 3)), 0.8, 2.0, 4)
            ring.append(bm.verts.new((-0.1 + math.cos(a) * r * k, 0.34 + math.sin(a) * r * k, z)))
        made.append(ring)
    for i in range(rings):
        for j in range(n):
            bm.faces.new((made[i][j], made[i][(j + 1) % n], made[i + 1][(j + 1) % n], made[i + 1][j]))
    bm.normal_update()
    obj('volcano', bm, stone)
    cyl(lava, (-0.1, 0.34, 0.86), 0.17, 0.17, 0.03, 32)
    torus(stone, (-0.1, 0.34, 0.9), 0.19, 0.045, 1.0, 1.1, 4)
    for side, end in ((-0.11, (-0.45, -0.34)), (0.14, (0.32, -0.3))):
        ribbon(lava, [(-0.1 + side, 0.2, 0.93), (-0.1 + side * 1.5, 0.05, 0.62), (-0.1 + side * 2.0, -0.12, 0.34),
                      (end[0], end[1], 0.09)], [0.05, 0.055, 0.065, 0.09], 0.02)
    cyl(lava, (0.02, -0.55, 0.035), 0.4, 0.4, 0.02, 40)
    torus(stone, (0.02, -0.55, 0.05), 0.43, 0.065, 0.9, 1.4, 8)
    rnd = random.Random(31)
    for i in range(26):
        ball(hot, (-0.1 + rnd.gauss(0, 0.17), 0.3 + rnd.gauss(0, 0.1), rnd.uniform(1.0, 1.36)),
             rnd.uniform(0.012, 0.032), sub=2)
    for x, y, h in [(-0.82, 0.05, 0.56), (-0.68, 0.22, 0.34), (0.8, 0.2, 0.66), (0.66, 0.02, 0.36), (0.9, -0.12, 0.3)]:
        prism(obsidian, (x, y, -0.02), h, h * 0.2, (rnd.uniform(-0.12, 0.12), rnd.uniform(-0.2, 0.2)), 5, 0.45)
    cluster(ruby, (-0.66, -0.42, 0.03), 0.46, 61, 5)
    cluster(ember, (0.66, -0.45, 0.03), 0.42, 62, 5)
    for i, (x, y) in enumerate(scatter(rnd, 15, 1.0, [(0.02, -0.55, 0.52), (-0.1, 0.34, 0.7)])):
        rock(stone, (x, y, 0.04), rnd.uniform(0.045, 0.095), 300 + i)
    light((0.0, -0.55, 0.3), '#FF7A1A', 14)
    light((-0.1, 0.25, 1.15), '#FF8A2A', 9)


def vault():
    marble = mat('marble', ['#D9CBE8', '#FFF6E8', '#FFFFFF'], 2.2, 0.18, 0.08, coat=0.6)
    tile = mat('tile', ['#B9A0DA', '#E9DCF7', '#FFF4DC'], 3.0, 0.2, 0.12, coat=0.5)
    base = mat('base', ['#6B4A8E', '#9B77B8', '#C9A6CF'], 4, 0.45, 0.45)
    under = mat('under', ['#4A3167', '#7B5A95'], 5, 0.55, 0.6)
    gold = rig.gold('gold', '#FFC83A', 0.2)
    red = mat('carpet', ['#A50F3A', '#E01E4E'], 14, 0.7, 0.4)
    sapphire = rig.gem('sapphire', '#2F62FF', 0.45)
    topaz = rig.gem('topaz', '#FF9A2E', 0.45)
    leaves = mat('leaves', ['#14804A', '#35B856', '#A8E45A'], 8, 0.5, 0.4)
    island(tile, gold, base, 7, lump=0.02)
    torus(gold, (0, 0, 0.03), 1.06, 0.035, 0.8)
    for i, (w, z) in enumerate([(0.74, 0.0), (0.66, 0.09), (0.58, 0.18)]):
        cyl(marble, (0, 0.3, z), w, w, 0.09, 64, 0.016)
    ribbon(red, [(0, -1.1, 0.07), (0, -0.6, 0.07), (0, -0.45, 0.075)], [0.17, 0.17, 0.17])
    for i, z in enumerate([0.095, 0.185, 0.275]):
        ribbon(red, [(0, -0.45 + i * 0.09, z), (0, -0.26 + i * 0.08, z)], [0.15, 0.15])
    cyl(rig.material('door', '#3A1E5C', rough=0.35, metal=0.4), (0, 0.3, 0.27), 0.27, 0.27, 0.5, 32)
    for i in range(10):
        a = i / 10 * TAU + TAU / 20
        x, y = math.cos(a) * 0.45, 0.3 + math.sin(a) * 0.45
        cyl(gold, (x, y, 0.27), 0.07, 0.07, 0.05, 20)
        cyl(marble, (x, y, 0.31), 0.046, 0.04, 0.46, 20)
        cyl(gold, (x, y, 0.75), 0.04, 0.072, 0.06, 20)
    cyl(marble, (0, 0.3, 0.81), 0.57, 0.57, 0.09, 64, 0.014)
    cyl(gold, (0, 0.3, 0.9), 0.54, 0.5, 0.05, 64, 0.01)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=32, radius=0.46)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.001], context='VERTS')
    bmesh.ops.translate(bm, verts=bm.verts[:], vec=(0, 0.3, 0.94))
    bm.normal_update()
    obj('dome', bm, gold)
    for i in range(16):
        a = i / 16 * TAU
        for k in range(1, 9):
            b = k / 9 * math.pi / 2
            ball(rig.gold('rib', '#FFE08A', 0.14), (math.cos(a) * math.cos(b) * 0.462,
                 0.3 + math.sin(a) * math.cos(b) * 0.462, 0.94 + math.sin(b) * 0.462), 0.017, sub=2)
    cyl(gold, (0, 0.3, 1.39), 0.06, 0.02, 0.1, 20)
    prism(topaz, (0, 0.3, 1.46), 0.2, 0.065)
    coins(gold, (-0.62, -0.32, 0.02), 110, 0.13, 3)
    coins(gold, (0.66, -0.3, 0.02), 90, 0.12, 9)
    coins(gold, (0.36, -0.68, 0.02), 26, 0.08, 12)
    cluster(sapphire, (-0.6, -0.34, 0.16), 0.3, 71, 4)
    cluster(topaz, (0.66, -0.3, 0.14), 0.28, 72, 4)
    for side in (-1, 1):
        cyl(gold, (side * 0.86, 0.28, 0.0), 0.11, 0.13, 0.15, 24)
        leafy(leaves, (side * 0.86, 0.28, 0.3), 0.15, 5 + side)
        leafy(leaves, (side * 0.86, 0.28, 0.46), 0.09, 9 + side)
        cyl(gold, (side * 0.3, -0.72, 0.0), 0.03, 0.022, 0.34, 14)
        prism(sapphire, (side * 0.3, -0.72, 0.34), 0.18, 0.05)
    light((0, -0.2, 0.5), '#C38BFF', 6)


def crater():
    dust = mat('dust', ['#2A2262', '#453B9A', '#7566C8'], 3.6, 0.65, 0.6)
    rim = mat('rim', ['#352B73', '#5F50AE', '#9C8ADD'], 5, 0.55, 0.6)
    under = mat('under', ['#171142', '#38297A'], 5, 0.6, 0.6)
    meteor = cracked('meteor', '#2C1D52', '#9FF6FF', 3.4, 7.0, 0.07)
    nodes = meteor.node_tree.nodes
    for node in nodes:
        if node.type == 'VALTORGB' and len(node.color_ramp.elements) == 3:
            els = node.color_ramp.elements
            els[0].color, els[1].color, els[2].color = (rig.linear('#6A1FD0'), rig.linear('#FF4FD8'),
                                                        rig.linear('#9FF6FF'))
    violet = rig.gem('violet', '#8B3BFF', 0.6)
    cyan = rig.gem('cyan', '#2FF0FF', 0.6)
    magenta = rig.gem('magenta', '#FF4FD8', 0.6)
    star = glowing('star', '#EAF6FF', 3.0)

    def bowl(x, y):
        d = math.hypot(x, y - 0.05)
        return -0.0 if d > 0.72 else -0.02 * (1 - (d / 0.72) ** 2)

    island(dust, rim, under, 8, height=bowl)
    torus(rim, (0, 0.02, 0.02), 0.66, 0.13, 0.9, 1.3, 6)
    rnd = random.Random(41)
    for i in range(24):
        a = i / 24 * TAU + rnd.uniform(-0.1, 0.1)
        rock(rim, (math.cos(a) * 0.7, 0.02 + math.sin(a) * 0.7, 0.07), rnd.uniform(0.07, 0.15), 400 + i)
    cyl(glowing('pool', '#7C3AED', 0.9), (0, 0.02, 0.04), 0.52, 0.52, 0.02, 48)
    rock(meteor, (0.0, 0.08, 0.52), 0.4, 77, (1, 1, 1), 0.3, 5)
    # a comet tail streaming up and away
    tail = [glowing('t1', '#FF5FE0', 2.0), glowing('t2', '#7DF3FF', 2.6), glowing('t3', '#B07CFF', 2.0)]
    lean = math.atan2(0.75, 0.6)
    for i in range(16):
        off = rnd.gauss(0, 0.1)
        start = Vector((0.16 + off * 0.75, rnd.uniform(-0.05, 0.3), 0.72 - off))
        streak = cyl(tail[i % 3], (0, 0, 0), rnd.uniform(0.025, 0.055), 0.002, rnd.uniform(0.4, 0.95) - abs(off), 8, 0)
        streak.matrix_world = Matrix.Translation(start) @ Matrix.Rotation(lean, 4, 'Y')
    for i in range(24):
        t = rnd.random()
        ball(tail[i % 3], (0.3 + t * 0.7 + rnd.gauss(0, 0.07), 0.1, 0.84 + t * 0.56 + rnd.gauss(0, 0.07)),
             0.022 * (1 - t) + 0.006, sub=2)
    cluster(cyan, (-0.82, -0.28, 0.02), 0.5, 81, 5)
    cluster(magenta, (0.82, -0.3, 0.02), 0.42, 82, 5)
    cluster(violet, (-0.6, 0.66, 0.02), 0.52, 83, 5)
    cluster(violet, (0.2, -0.86, 0.02), 0.3, 84, 4)
    for x, y, z, s in [(-0.82, 0.1, 0.86, 0.1), (0.86, 0.0, 0.62, 0.07), (-0.55, -0.1, 1.18, 0.055)]:
        rock(rim, (x, y, z), s, int(s * 1000), (1, 1, 1))
        prism(cyan if x < -0.7 else magenta, (x, y, z + s * 0.5), s * 1.6, s * 0.34)
    for i in range(16):
        x, z = rnd.uniform(-1.2, 1.2), rnd.uniform(0.35, 1.45)
        if abs(x) < 0.55 and z < 1.0:
            continue
        s = rnd.uniform(0.012, 0.022)
        ball(star, (x, 0.5, z), s, (0.35, 0.35, 2.6), 1)
        ball(star, (x, 0.5, z), s, (2.6, 0.35, 0.35), 1)
    light((0, -0.5, 0.6), '#B45CFF', 14)


PLACES = [riverbank, cliffs, canyon, grotto, frozen, magma, vault, crater]


def build(index):
    rig.reset(view={6: 2.92, 7: 3.08}.get(index, 2.82), tilt=27)
    scene = bpy.context.scene
    if index in (5, 7):
        scene.view_settings.exposure = -0.22  # pale places must keep their detail
    # frame a little above the ground so roots and towers both fit
    scene.camera.location.z += {1: -0.09, 7: 0.14}.get(index, 0.02)
    PLACES[index - 1]()


def main():
    args = sys.argv[1:]
    out = None
    if '--out' in args:
        i = args.index('--out')
        out = args[i + 1]
        del args[i:i + 2]
    if out:
        rig.ASSETS = out
    for index in [int(a) for a in args] or range(1, 9):
        build(index)
        path = rig.render(f'map/{index}', 384, outline=1.2, quality=82, samples=48)
        print('wrote', path, os.path.getsize(path))


main()
