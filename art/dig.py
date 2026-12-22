"""Deep Dig art: src/assets/dig/*.webp (shaft walls, floor blocks and what shows in them, stairs, props, relic icons).
The bosses are in dig_bosses.py.

    python art/dig.py [walls|bosses|props|relics|mouth|tiles|peeks|stairs|cracks]

Walls are seen dead on and repeat vertically: every object is placed again one tile above and
below, and the back plane's noise is built from whole waves of the tile height.
"""
import math
import os
import random
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402  (needs bpy loaded first)
from mathutils import Vector, noise  # noqa: E402
from PIL import Image, ImageFilter  # noqa: E402

import rig  # noqa: E402

TAU = math.tau
OUT = os.path.join(rig.ASSETS, 'dig')


def link(obj, mat):
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def mesh_obj(bm, mat, loc=(0, 0, 0), smooth=False):
    mesh = bpy.data.meshes.new('m')
    for f in bm.faces:
        f.smooth = smooth
    bm.to_mesh(mesh)
    bm.free()
    obj = link(bpy.data.objects.new('m', mesh), mat)
    obj.location = loc
    return obj


def boulder(seed, r, mat, loc=(0, 0, 0), scale=(1, 1, 1), rough=0.28, sub=3, freq=1.5, cuts=7):
    """A faceted stone: a noisy icosphere with a few flats cleaved off it."""
    rnd = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    off = Vector((rnd.uniform(-9, 9), rnd.uniform(-9, 9), rnd.uniform(-9, 9)))
    planes = []
    for _ in range(cuts):
        n = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized()
        planes.append((n, rnd.uniform(0.74, 0.92)))
    for v in bm.verts:
        d = v.co.normalized()
        k = 1.0 + rough * noise.noise(d * freq + off) + rough * 0.4 * noise.noise(d * freq * 2.7 + off)
        p = d * k
        for n, h in planes:
            over = p.dot(n) - h
            if over > 0:
                p -= n * over
        v.co = p * r
    o = mesh_obj(bm, mat, loc)
    o.scale = scale
    o.rotation_euler = (rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3))
    return o


def shard(x, y, z, r, h, color, tilt=0.0, lean=0.0, sides=6, glow=0.5):
    """A pointed crystal prism standing on (x, y, z), leaning `tilt` in the XZ plane."""
    bm = bmesh.new()
    a = [bm.verts.new((math.cos(TAU * i / sides) * r, math.sin(TAU * i / sides) * r, 0)) for i in range(sides)]
    b = [bm.verts.new((math.cos(TAU * i / sides) * r * 1.05, math.sin(TAU * i / sides) * r * 1.05, h * 0.68))
         for i in range(sides)]
    tip = bm.verts.new((0, 0, h))
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((a[i], a[j], b[j], b[i]))
        bm.faces.new((b[i], b[j], tip))
    bm.faces.new(a[::-1])
    o = mesh_obj(bm, rig.material('c', color, metal=0.35, rough=0.08, coat=0.6, emit=color,
                                  emit_strength=glow), (x, y, z))
    o.rotation_euler = (lean, tilt, 0)
    return o


def cluster(seed, x, y, z, color, scale=1.0, n=4, aim=0.0, glow=0.5):
    rnd = random.Random(seed)
    for i in range(n):
        k = 1.0 if i == 0 else rnd.uniform(0.45, 0.75)
        t = aim + (0 if i == 0 else rnd.uniform(-0.8, 0.8))
        shard(x + (i and rnd.uniform(-0.09, 0.09)) * scale, y - i * 0.01, z + (i and rnd.uniform(-0.07, 0.07)) * scale,
              0.055 * scale * k, 0.34 * scale * k, color, tilt=t, lean=rnd.uniform(-0.25, 0.25), glow=glow)


def box(x, y, z, sx, sy, sz, mat, ry=0.0, bevel=0.025):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    o = mesh_obj(bm, mat, (x, y, z))
    o.rotation_euler = (0, ry, 0)
    mod = o.modifiers.new('b', 'BEVEL')
    mod.width, mod.segments = bevel, 3
    return o


def linear3(color):
    return rig.linear(color)[:3]


def vein_dull(points, radius, mat):
    """A round strand of one material: roots, lava, the lines of a constellation."""
    cu = bpy.data.curves.new('s', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 4
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY')
    sp.points.add(len(points) - 1)
    for i, p in enumerate(points):
        sp.points[i].co = (*p, 1)
    return link(bpy.data.objects.new('s', cu), mat)


def vein(points, radius, color, strength=3.0):
    cu = bpy.data.curves.new('v', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 3
    sp = cu.splines.new('POLY')
    sp.points.add(len(points) - 1)
    for i, p in enumerate(points):
        sp.points[i].co = (*p, 1)
        sp.points[i].radius = 1.0 - 0.6 * abs(i / (len(points) - 1) - 0.5) * 2
    return link(bpy.data.objects.new('v', cu), rig.material('v', color, emit=color, emit_strength=strength))


def point_light(x, y, z, color, energy, size=0.2):
    light = bpy.data.lights.new('p', 'POINT')
    light.energy, light.color, light.shadow_soft_size = energy, color, size
    obj = bpy.data.objects.new('p', light)
    obj.location = (x, y, z)
    bpy.context.scene.collection.objects.link(obj)


def shoot(name, w, h, span, outline=0.0, quality=82, samples=40, transparent=True):
    scene = bpy.context.scene
    scene.camera.data.ortho_scale = span
    scene.cycles.samples = samples
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.render.film_transparent = transparent
    with tempfile.TemporaryDirectory() as tmp:
        scene.render.filepath = os.path.join(tmp, 'r.png')
        bpy.ops.render.render(write_still=True)
        img = Image.open(scene.render.filepath).convert('RGBA')
    if outline:
        grown = img.getchannel('A').filter(ImageFilter.MaxFilter(int(outline * 2) | 1)).filter(
            ImageFilter.GaussianBlur(0.6))
        base = Image.new('RGBA', img.size, (*rig.INK, 0))
        base.putalpha(grown)
        base.alpha_composite(img)
        img = base
    if not transparent:
        img = img.convert('RGB')
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + '.webp')
    img.save(path, 'WEBP', quality=quality, method=6)
    print(name, os.path.getsize(path), flush=True)


# ---------------------------------------------------------------- shaft walls

TILE_W, TILE_H = 2.25, 4.0

MOODS = {
    'soil': dict(back='#4A2A1C', dim='#2C170F', glint=['#FFC24A', '#FFA42E'], lamp=(1.0, 0.66, 0.32),
                 rock=[('#9A6238', '#5E3820'), ('#AE7646', '#6E452A'), ('#7E4C30', '#4C2C1C')]),
    'crystal': dict(back='#143450', dim='#0A1C30', glint=['#35F2E0', '#59B8FF', '#B58CFF'], lamp=(0.45, 0.85, 1.0),
                    rock=[('#2C6C80', '#163C50'), ('#3A7E88', '#1E4A58'), ('#2A5270', '#152E48')]),
    'magma': dict(back='#2E1012', dim='#180608', glint=['#FF5A14', '#FFB020'], lamp=(1.0, 0.42, 0.14),
                  rock=[('#54302E', '#2E1819'), ('#66382E', '#38201C'), ('#40262C', '#241418')]),
    'abyss': dict(back='#1C1244', dim='#0C0724', glint=['#FF7BE0', '#8FD8FF', '#FFE58A'], lamp=(0.72, 0.45, 1.0),
                  rock=[('#45308A', '#241A52'), ('#563C9C', '#2E2062'), ('#32286E', '#1A1442')]),
}


def back_plane(color, dim):
    nx, nz = 46, 120
    bm = bmesh.new()
    rows = []
    for j in range(nz + 1):
        z = -TILE_H + 2 * TILE_H * j / nz
        a = TAU * z / TILE_H
        row = []
        for i in range(nx + 1):
            x = -1.5 + 3.0 * i / nx
            d = noise.noise(Vector((x * 1.9, math.cos(a) * 1.3, math.sin(a) * 1.3)))
            d2 = noise.noise(Vector((x * 4.6 + 9, math.cos(a) * 2.8, math.sin(a) * 2.8)))
            # recessed in the middle, bulging towards the sides
            row.append(bm.verts.new((x, 0.95 - 0.2 * d - 0.07 * d2 - 0.35 * min(1, abs(x)) ** 3, z)))
        rows.append(row)
    for j in range(nz):
        for i in range(nx):
            bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
    mesh_obj(bm, stone('back', color, dim, rough=0.85, coat=0.0, bump=0.25), smooth=True)


def thrice(fn):
    """Everything is placed again a tile above and below, so the picture repeats."""
    for k in (-TILE_H, 0.0, TILE_H):
        fn(k)


def timber(name='timber'):
    """Honey wood with the grain running along the longest side."""
    m = rig.material(name, '#A8672F', rough=0.5, coat=0.2)
    n, l = m.node_tree.nodes, m.node_tree.links
    coord = n.new('ShaderNodeTexCoord')
    stretch = n.new('ShaderNodeMapping')
    stretch.inputs['Scale'].default_value = (1.6, 9.0, 9.0)
    l.new(coord.outputs['Object'], stretch.inputs['Vector'])
    grain = n.new('ShaderNodeTexNoise')
    grain.inputs['Scale'].default_value = 1.6
    grain.inputs['Detail'].default_value = 3.0
    l.new(stretch.outputs['Vector'], grain.inputs['Vector'])
    ramp = n.new('ShaderNodeValToRGB')
    el = ramp.color_ramp.elements
    el[0].position, el[0].color = 0.36, rig.linear('#6E3B1A')
    el[1].position, el[1].color = 0.64, rig.linear('#C4813C')
    l.new(grain.outputs['Fac'], ramp.inputs['Fac'])
    l.new(ramp.outputs['Color'], n['Principled BSDF'].inputs['Base Color'])
    return m


def beam(x, z, length, thick, mat, angle=0.0, y=0.0):
    """A squared log: `length` along its own X, turned `angle` in the picture."""
    o = box(x, y, z, length, thick, thick, mat, ry=angle, bevel=thick * 0.3)
    return o


def lantern(x, z, k, glow, energy=16):
    """A brass lantern on a short chain, with its own pool of light."""
    brass = rig.gold('brass', '#D89A3C', 0.32)
    z += k
    for i in range(5):
        t = torus(x, -0.3, z + 0.27 + i * 0.075, 0.035, 0.009, brass, tilt=math.radians(90))
        t.rotation_euler = (math.radians(90), 0, math.radians(70 * (i % 2)))
    ball(x, z + 0.17, 0.075, brass, y=-0.3, sz=0.55)
    box(x, -0.3, z + 0.14, 0.2, 0.2, 0.045, brass, bevel=0.018)
    box(x, -0.3, z - 0.15, 0.19, 0.19, 0.055, brass, bevel=0.022)
    ball(x, z - 0.2, 0.035, brass, y=-0.3)
    ball(x, z - 0.005, 0.085, rig.material('flame', '#FFD58A', emit='#FFB84A', emit_strength=3.4), y=-0.3, sz=1.45)
    for dx in (-0.085, 0.0, 0.085):
        box(x + dx, -0.4 if dx == 0 else -0.33, z - 0.005, 0.016, 0.016, 0.28, brass, bevel=0.005)
    point_light(x, -0.55, z, glow, energy, 0.12)


def gems(rnd, x, y, z, color, size, lean, k):
    """A fan of clean crystals growing out of the wall towards the shaft."""
    n = 4 if size > 0.8 else 3
    for i in range(n):
        t = lean + (0 if i == 0 else (i - n / 2) * 0.42 + 0.15)
        s = size * (1.0 if i == 0 else 0.62 + 0.1 * (i % 2))
        shard(x, y - 0.05 * i, z + k - 0.03 * i, 0.075 * s, 0.42 * s, color, tilt=t, lean=0.18, glow=0.16)


def wall(mood):
    m = MOODS[mood]
    rig.reset(tilt=0)
    rnd = random.Random(sum(map(ord, mood)) + 7)
    back_plane(m['back'], m['dim'])
    mats = [stone('r%d' % i, c, d, rough=0.66, coat=0.08, bump=0.3) for i, (c, d) in enumerate(m['rock'])]

    # ledges of rock low in the back face, so the middle is not a flat sheet
    for i in range(9):
        z = -TILE_H / 2 + TILE_H * (i + rnd.uniform(0.2, 0.8)) / 9
        x, r, seed = rnd.uniform(-0.55, 0.55), rnd.uniform(0.11, 0.2), rnd.randrange(10 ** 6)
        mat = mats[-1]
        # a knot of three, so no ledge reads as a single smooth shape
        for j, (dx, dz, s) in enumerate(((0.0, 0.0, 1.0), (0.17, -0.05, 0.62), (-0.15, 0.04, 0.5))):
            thrice(lambda k: round_stone(seed + j, r * s, mat, (x + dx, 0.9 - 0.02 * j, z + k + dz), (1.15, 0.55, 0.8),
                                         rough=0.24, sub=4))
    for _ in range(30):
        x, z = rnd.uniform(-0.75, 0.75), rnd.uniform(-TILE_H / 2, TILE_H / 2)
        r, seed, mat = rnd.uniform(0.025, 0.06), rnd.randrange(10 ** 6), rnd.choice(mats)
        thrice(lambda k: round_stone(seed, r, mat, (x, 0.74, z + k), (1, 0.7, 0.9), rough=0.2, sub=3))

    # the two sides of the shaft
    for side in (-1, 1):
        sizes = []
        total = 0.0
        while total < TILE_H - 0.3:
            sizes.append(rnd.uniform(0.25, 0.4))
            total += sizes[-1] * 1.5
        fit_ = TILE_H / total
        z = -TILE_H / 2
        for r in sizes:
            h = r * 1.5 * fit_
            x = side * rnd.uniform(1.06, 1.16)
            seed, mat = rnd.randrange(10 ** 6), rnd.choice(mats)
            zc = z + h / 2
            thrice(lambda k: round_stone(seed, r, mat, (x, rnd.random() * 0 + 0.15, zc + k), (1.0, 0.8, 0.86 * fit_),
                                         rough=0.14, cuts=11))
            seed2, mat2 = rnd.randrange(10 ** 6), rnd.choice(mats)
            x2 = side * rnd.uniform(0.86, 0.94)
            thrice(lambda k: round_stone(seed2, r * 0.56, mat2, (x2, 0.46, z + k), (1.0, 0.8, 0.9), rough=0.16, sub=4))
            z += h

    if mood == 'soil':
        wood = timber()
        iron = rig.material('strap', '#7F8899', metal=0.85, rough=0.42)
        brass = rig.gold('rivet', '#D89A3C', 0.3)

        def frame(k):
            zz = 1.12 + k
            beam(0, zz, 2.4, 0.19, wood, angle=0.018, y=-0.05)
            for s in (-1, 1):
                beam(s * 0.93, zz - 1.0, 1.82, 0.15, wood, angle=math.pi / 2 + s * 0.02, y=0.06)
                beam(s * 0.74, zz - 0.3, 0.55, 0.1, wood, angle=-s * 0.8, y=-0.02)
                box(s * 0.93, -0.15, zz - s * 0.017, 0.2, 0.05, 0.25, iron, bevel=0.015)
                for dz in (-0.07, 0.07):
                    ball(s * 0.93, zz + dz - s * 0.017, 0.022, brass, y=-0.19)
        thrice(frame)
        # nuggets in the rock and roots hanging off the beam
        for i in range(8):
            s = -1 if i % 2 else 1
            x, z = s * rnd.uniform(0.78, 0.9), rnd.uniform(-TILE_H / 2, TILE_H / 2)
            gold_ = rnd.choice(m['glint'])
            size, lean = rnd.uniform(0.42, 0.66), -s * rnd.uniform(0.6, 1.2)
            thrice(lambda k: gems(rnd, x, -0.02, z, gold_, size, lean, k))
        root = rig.material('root', '#7A4A2A', rough=0.7)
        for x0, n in ((-0.55, 0), (-0.42, 1), (0.6, 2), (0.3, 3)):
            pts = [(x0 + 0.04 * math.sin(i * 1.3 + n), 0.3, 1.05 - i * (0.07 + 0.01 * n)) for i in range(7)]
            thrice(lambda k: vein_dull([(p[0], p[1], p[2] + k) for p in pts], 0.016, root))
        hang = ((-0.7, 0.62), (0.7, -0.95))
    elif mood == 'crystal':
        for i in range(10):
            s = -1 if i % 2 else 1
            x, z = s * rnd.uniform(0.82, 0.98), -TILE_H / 2 + TILE_H * (i + rnd.uniform(0.2, 0.8)) / 10
            color = m['glint'][i % len(m['glint'])]
            size, lean = (1.45 if i % 3 == 0 else 0.85), -s * rnd.uniform(0.75, 1.15)
            thrice(lambda k: gems(rnd, x, -0.02, z, color, size, lean, k))
            thrice(lambda k: round_stone(900 + i, 0.11, mats[0], (x + s * 0.04, -0.02, z + k - 0.03), (1.3, 0.8, 0.8),
                                         rough=0.2, sub=3))
            thrice(lambda k: point_light(x - s * 0.12, -0.4, z + k + 0.1, linear3(color), 2.2 * size, 0.25))
        hang = ((0.68, 1.15), (-0.68, -0.8))
    elif mood == 'magma':
        core = rig.material('core', '#FFE27A', emit='#FFC93A', emit_strength=2.6)
        flow = rig.material('flow', '#FF5A12', emit='#FF4A0C', emit_strength=1.7)
        for x0, amp, waves, wide in ((-0.74, 0.045, 3, 0.06), (0.8, 0.035, 4, 0.038), (0.34, 0.06, 2, 0.02)):
            y = 0.5 if abs(x0) > 0.5 else 0.72
            pts = []
            for i in range(241):
                z = -1.5 * TILE_H + 3.0 * TILE_H * i / 240
                a = TAU * z / TILE_H
                pts.append((x0 + amp * math.sin(a * waves) + amp * 0.6 * math.sin(a * (waves * 2 + 1)), y, z))
            vein_dull(pts, wide, flow)
            vein_dull([(p[0], p[1] - wide * 0.8, p[2]) for p in pts], wide * 0.42, core)
            for j in range(3):
                z = -TILE_H / 2 + TILE_H * (j + 0.4) / 3 + x0 * 0.3
                thrice(lambda k: point_light(x0, 0.0, z + k, (1.0, 0.36, 0.05), 5.0, 0.2))
        # obsidian spikes, hot at the tips
        for i in range(10):
            s = -1 if i % 2 else 1
            x, z = s * rnd.uniform(0.9, 1.02), -TILE_H / 2 + TILE_H * (i + rnd.uniform(0.2, 0.8)) / 10
            size, lean = rnd.uniform(0.7, 1.25), -s * rnd.uniform(0.8, 1.3)
            for d, (scale, color, glow) in enumerate(((1.0, '#4A2630', 0.03), (0.5, '#FF7A18', 0.7))):
                off = 0.2 * size * d
                thrice(lambda k: shard(x + math.sin(lean) * off, -0.05 - 0.09 * d, z + k + math.cos(lean) * off,
                                       0.085 * size * scale, 0.48 * size * scale, color, tilt=lean, glow=glow))
        for i in range(36):
            x, z, r = rnd.uniform(-0.85, 0.85), rnd.uniform(-TILE_H / 2, TILE_H / 2), rnd.choice((0.007, 0.01, 0.014))
            thrice(lambda k: ball(x, z + k, r, core, y=-0.2))
        hang = ((-0.62, 1.3), (0.62, -0.62))
    else:
        star = rig.material('star', '#FFFFFF', emit='#FFFFFF', emit_strength=3.4)
        gold_ = rig.material('sg', '#FFDF8A', emit='#FFC84A', emit_strength=1.1)
        for _ in range(60):
            x, z = rnd.uniform(-0.8, 0.8), rnd.uniform(-TILE_H / 2, TILE_H / 2)
            r = rnd.choice((0.005, 0.005, 0.008, 0.012))
            thrice(lambda k: ball(x, z + k, r, star, y=0.55))
        for i in range(8):
            s = -1 if i % 2 else 1
            x, z = s * rnd.uniform(0.8, 0.96), -TILE_H / 2 + TILE_H * (i + rnd.uniform(0.2, 0.8)) / 8
            color = m['glint'][i % len(m['glint'])]
            size, lean = (1.2 if i % 3 == 0 else 0.7), -s * rnd.uniform(0.7, 1.2)
            thrice(lambda k: gems(rnd, x, -0.02, z, color, size, lean, k))
            thrice(lambda k: point_light(x - s * 0.12, -0.4, z + k + 0.1, linear3(color), 1.8 * size, 0.25))

        def constellation(k, pts):
            for i, (x, z) in enumerate(pts):
                o = poly(star_pts(4, 0.075 if i % 2 == 0 else 0.05, 0.02), 0.03, gold_, y=0.5, bevel=0.006)
                o.location = (x, 0.5, z + k)
            vein_dull([(x, 0.56, z + k) for x, z in pts], 0.004, gold_)
        for pts in (((-0.62, 1.5), (-0.34, 1.22), (-0.45, 0.86), (-0.16, 0.62)),
                    ((0.6, -0.2), (0.36, -0.52), (0.58, -0.86), (0.3, -1.2), (0.5, -1.44))):
            thrice(lambda k: constellation(k, pts))
        hang = ((0.7, 0.55), (-0.7, -1.25))
    for x, z in hang:
        thrice(lambda k: lantern(x, z, k, (1.0, 0.62, 0.24), 13))

    lc = m['lamp']
    thrice(lambda k: (point_light(-0.5, -0.6, k + 1.7, lc, 9), point_light(0.55, -0.6, k - 0.3, lc, 8)))
    # the studio lights are tuned for icons: a wall wants them lower
    for o in bpy.context.scene.objects:
        if o.type == 'LIGHT' and o.data.type == 'AREA':
            o.data.energy *= 0.55
    scene = bpy.context.scene
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.3
    h = 1200
    shoot('wall-' + mood, int(h * TILE_W / TILE_H), h, TILE_H, quality=76, samples=28, transparent=False)


def walls():
    for mood in MOODS:
        wall(mood)


# ---------------------------------------------------------------- stone


def stone(name, color, dark, rough=0.3, coat=0.5, bump=0.6):
    """Polished mottled stone: two tones blotched by noise, a grain bump and a clear coat."""
    m = rig.material(name, color, metal=0.12, rough=rough, coat=coat)
    n, l = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']
    coord = n.new('ShaderNodeTexCoord')
    blot = n.new('ShaderNodeTexNoise')
    blot.inputs['Scale'].default_value = 2.1
    blot.inputs['Detail'].default_value = 5.0
    l.new(coord.outputs['Object'], blot.inputs['Vector'])
    ramp = n.new('ShaderNodeValToRGB')
    el = ramp.color_ramp.elements
    el[0].position, el[0].color = 0.38, rig.linear(dark)
    el[1].position, el[1].color = 0.66, rig.linear(color)
    hi = el.new(0.8)
    base = rig.linear(color)
    hi.color = (min(1, base[0] * 1.9 + 0.04), min(1, base[1] * 1.9 + 0.04), min(1, base[2] * 1.9 + 0.04), 1)
    l.new(blot.outputs['Fac'], ramp.inputs['Fac'])
    l.new(ramp.outputs['Color'], p.inputs['Base Color'])
    vor = n.new('ShaderNodeTexVoronoi')
    vor.inputs['Scale'].default_value = 5.5
    l.new(coord.outputs['Object'], vor.inputs['Vector'])
    b = n.new('ShaderNodeBump')
    b.inputs['Strength'].default_value = bump
    b.inputs['Distance'].default_value = 0.14
    l.new(vor.outputs['Distance'], b.inputs['Height'])
    l.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def round_stone(seed, r, mat, loc=(0, 0, 0), scale=(1, 1, 1), rough=0.2, cuts=9, freq=1.3, sub=5):
    """A boulder with broad polished faces and soft edges."""
    o = boulder(seed, r, mat, loc, scale, rough=rough, sub=sub, freq=freq, cuts=cuts)
    for poly_ in o.data.polygons:
        poly_.use_smooth = True
    mod = o.modifiers.new('s', 'SMOOTH')
    mod.factor, mod.iterations = 0.5, 4
    o.rotation_euler = (0, 0, 0)
    return o


def glow_mat(color, k=5.0):
    return rig.material('g' + color, '#FFFFFF', emit=color, emit_strength=k)


def torus(x, y, z, r, t, mat, tilt=0.0, spin=0.0):
    cu = bpy.data.curves.new('t', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = t
    cu.bevel_resolution = 6
    sp = cu.splines.new('POLY')
    n = 64
    sp.points.add(n - 1)
    for i in range(n):
        a = TAU * i / n
        sp.points[i].co = (math.cos(a) * r, math.sin(a) * r, 0, 1)
    sp.use_cyclic_u = True
    o = link(bpy.data.objects.new('t', cu), mat)
    o.location = (x, y, z)
    o.rotation_euler = (tilt, spin, 0)
    return o


# ---------------------------------------------------------------- the blocks of the floor

# soil (one hit), stone (two), hard rock (three): told apart by build as much as by colour
TILES = {
    'soil': dict(soil=['#A8653A', '#7A4526', '#C98A52'], stone=['#B89A78', '#A08466', '#CDB08A'], stoneGap='#5A3A28',
                 hard=['#5E4A46', '#43332F'], metal='#C9A05A', pebble=['#D9B88C', '#8E6A50'], pit='#3A2214'),
    'crystal': dict(soil=['#3E7C78', '#2A5A60', '#5AA79A'], stone=['#7FA9B8', '#64909F', '#9CC3CC'], stoneGap='#1E3A48',
                    hard=['#2F4866', '#203450'], metal='#9FD8E0', pebble=['#BDF0E8', '#4A8A90'], pit='#102A36'),
    'magma': dict(soil=['#8A3E2C', '#5E261C', '#B0583A'], stone=['#8C6A64', '#72544F', '#A8847A'], stoneGap='#2E1412',
                  hard=['#3A2A30', '#271C22'], metal='#FF8A2A', pebble=['#E8A070', '#5A2A22'], pit='#2A0E0C'),
    'abyss': dict(soil=['#4A4FA0', '#323676', '#6A70C0'], stone=['#8A86B8', '#6E6A9E', '#A8A4D0'], stoneGap='#201C48',
                  hard=['#2C2458', '#1E1842'], metal='#FFD36A', pebble=['#C8C4FF', '#4A4490'], pit='#141036'),
}


def slab(seed, mat, size=1.9, depth=0.7, y=0.0, bevel=0.22, rough=0.07, freq=1.7, cuts=40):
    """A square block seen face on: a subdivided cube with a lumpy front."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    off = Vector((seed * 0.37 % 7, seed * 0.91 % 5, seed * 0.53 % 9))
    half = size / 2
    for v in bm.verts:
        v.co.x *= size
        v.co.z *= size
        v.co.y *= depth
        # round the corners of the square
        cx = max(0.0, abs(v.co.x) - (half - bevel))
        cz = max(0.0, abs(v.co.z) - (half - bevel))
        d = math.hypot(cx, cz)
        if d > bevel:
            k = bevel / d
            v.co.x = math.copysign(half - bevel + cx * k, v.co.x)
            v.co.z = math.copysign(half - bevel + cz * k, v.co.z)
        if v.co.y < 0:
            edge = max(abs(v.co.x), abs(v.co.z)) / half
            v.co.y *= 1 - 0.55 * max(0.0, edge - 0.7) / 0.3
            v.co.y -= rough * noise.noise(Vector((v.co.x * freq, v.co.z * freq, 0)) + off) \
                + rough * 0.45 * noise.noise(Vector((v.co.x * freq * 3.1, v.co.z * freq * 3.1, 2)) + off)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_obj(bm, mat, (0, y, 0), smooth=True)


def tile_shot(name, size=152, samples=24):
    shoot('tile-' + name, size, size, 2.02, outline=0.0, quality=78, samples=samples)


def tile_reset():
    rig.reset(view=2.02, tilt=7)
    for o in bpy.context.scene.objects:
        if o.type == 'LIGHT':
            o.data.energy *= 0.8
    bpy.context.scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.7


def soil_tile(mood, n):
    t = TILES[mood]
    tile_reset()
    rnd = random.Random(sum(map(ord, mood)) + 7 * n)
    mat = stone('soil', t['soil'][0], t['soil'][1], rough=0.85, coat=0.0, bump=1.0)
    slab(rnd.randrange(1000), mat, rough=0.13, freq=2.2)
    clods = stone('clod', t['soil'][2], t['soil'][0], rough=0.8, coat=0.0, bump=0.8)
    pebbles = [rig.material('p%d' % i, c, rough=0.45, coat=0.2) for i, c in enumerate(t['pebble'])]
    spots = []
    for i in range(26):
        for _ in range(20):
            x, z = rnd.uniform(-0.75, 0.75), rnd.uniform(-0.75, 0.75)
            if all((x - a) ** 2 + (z - b) ** 2 > 0.07 for a, b in spots):
                break
        spots.append((x, z))
        big = i < 4
        m = pebbles[i % 2] if i % 5 == 0 else clods
        boulder(rnd.randrange(10 ** 6), rnd.uniform(0.13, 0.2) if big else rnd.uniform(0.05, 0.11), m,
                (x, -0.37 - (0.03 if big else 0.0), z), (1, 0.55, 0.85), rough=0.3, sub=3, cuts=6)
    tile_shot('%s-0-%d' % (mood, n))


def stone_tile(mood, n):
    t = TILES[mood]
    tile_reset()
    rnd = random.Random(sum(map(ord, mood)) + 31 * n + 3)
    gap = rig.material('gap', t['stoneGap'], rough=0.9)
    slab(rnd.randrange(1000), gap, depth=0.4, rough=0.02, cuts=10)
    mats = [stone('s%d' % i, c, t['stone'][(i + 1) % 3], rough=0.55, coat=0.15, bump=0.45)
            for i, c in enumerate(t['stone'])]
    # fitted cobbles: a few big ones in two layouts
    layout = [
        [(-0.42, 0.44, 0.5, 0.44), (0.5, 0.5, 0.4, 0.38), (-0.52, -0.42, 0.38, 0.46), (0.36, -0.28, 0.52, 0.5),
         (0.0, -0.78, 0.3, 0.16), (0.03, 0.05, 0.16, 0.18)],
        [(-0.5, 0.36, 0.4, 0.52), (0.36, 0.5, 0.54, 0.38), (-0.36, -0.5, 0.54, 0.38), (0.54, -0.33, 0.37, 0.52),
         (0.04, 0.0, 0.22, 0.2), (-0.72, -0.05, 0.14, 0.14)],
    ][n]
    for i, (x, z, sx, sz) in enumerate(layout):
        o = boulder(rnd.randrange(10 ** 6), 1.0, mats[i % 3], (x, -0.22, z), (sx, 0.34, sz), rough=0.16, sub=4, cuts=10)
        o.rotation_euler = (0, rnd.uniform(-0.2, 0.2), 0)
        for poly_ in o.data.polygons:
            poly_.use_smooth = True
        mod = o.modifiers.new('s', 'SMOOTH')
        mod.factor, mod.iterations = 0.5, 3
    tile_shot('%s-1-%d' % (mood, n))


def hard_tile(mood, n):
    t = TILES[mood]
    tile_reset()
    rnd = random.Random(sum(map(ord, mood)) + 57 * n + 9)
    body = stone('hard', t['hard'][0], t['hard'][1], rough=0.34, coat=0.45, bump=0.5)
    slab(rnd.randrange(1000), rig.material('dk', t['hard'][1], rough=0.6), depth=0.45, rough=0.02, cuts=8)
    # one massive faceted stone
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    for v in bm.verts:
        d = v.co.normalized()
        k = max(abs(d.x), abs(d.z), abs(d.y) * 1.25)
        p = d / k * 0.82
        p *= 1 + rnd.uniform(-0.09, 0.09)
        v.co = Vector((p.x, p.y * 0.55, p.z))
    o = mesh_obj(bm, body, (0, -0.2, 0))
    mod = o.modifiers.new('b', 'BEVEL')
    mod.width, mod.segments, mod.limit_method = 0.035, 2, 'ANGLE'
    metal = rig.gold('band', t['metal'], 0.28) if mood != 'magma' else rig.material(
        'hot', t['metal'], emit=t['metal'], emit_strength=2.2)
    # iron corners with rivets: this one takes three hits
    iron = rig.steel('iron', '#8D8A92', 0.3)
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(sx * 0.72, -0.62, sz * 0.72, 0.34, 0.16, 0.12, iron, ry=sx * sz * math.radians(45), bevel=0.04)
            orb(sx * 0.72, -0.72, sz * 0.72, 0.075, metal)
    if mood == 'magma':
        for k in range(2):
            pts = []
            x, z = rnd.uniform(-0.5, 0.5), 0.6
            for s_ in range(6):
                pts.append((x, -0.72, z))
                x += rnd.uniform(-0.22, 0.22)
                z -= 0.24
            vein(pts, 0.022, t['metal'], 2.4)
    else:
        for i in range(5):
            x, z = rnd.uniform(-0.45, 0.45), rnd.uniform(-0.45, 0.45)
            boulder(rnd.randrange(10 ** 6), rnd.uniform(0.04, 0.085), metal, (x, -0.64, z), (1, 0.5, 1), sub=1, cuts=4)
    tile_shot('%s-2-%d' % (mood, n))


def pit_tile(mood):
    t = TILES[mood]
    tile_reset()
    rnd = random.Random(sum(map(ord, mood)) + 401)
    floor_ = stone('pit', t['pit'], t['pit'], rough=0.95, coat=0.0, bump=0.9)
    slab(rnd.randrange(1000), floor_, size=2.06, depth=0.3, bevel=0.05, rough=0.06, freq=2.0, cuts=24)
    grit = stone('grit', t['soil'][1], t['pit'], rough=0.9, coat=0.0)
    for i in range(11):
        x, z = rnd.uniform(-0.8, 0.8), rnd.uniform(-0.85, -0.35) if i % 3 else rnd.uniform(-0.7, 0.7)
        boulder(rnd.randrange(10 ** 6), rnd.uniform(0.035, 0.1), grit, (x, -0.17, z), (1, 0.5, 0.75), sub=2, cuts=5)
    for o in bpy.context.scene.objects:
        if o.type == 'LIGHT':
            o.data.energy *= 0.45
    tile_shot('pit-%s' % mood, 144, 20)


def tiles(*only):
    for mood in TILES:
        if only and mood not in only:
            continue
        for n in range(2):
            soil_tile(mood, n)
            stone_tile(mood, n)
            hard_tile(mood, n)
        pit_tile(mood)


# ---------------------------------------------------------------- what shows in a block

CRYSTAL_TINTS = ['#FFB01E', '#2FE6D0', '#FF5E8A', '#4FA8FF', '#7CE860', '#FF7A2F']


def peek(name, size=136, samples=28):
    shoot('peek-' + name, size, size, 2.0, outline=2.2, quality=82, samples=samples)


def peek_crystal(i):
    rig.reset(view=2.0, tilt=8)
    c = CRYSTAL_TINTS[i]
    rnd = random.Random(70 + i)
    for k, (x, z, r, h, tilt) in enumerate(((0.02, -0.5, 0.25, 1.22, 0.04), (-0.3, -0.46, 0.18, 0.82, -0.62),
                                             (0.34, -0.48, 0.17, 0.78, 0.66), (-0.08, -0.55, 0.13, 0.5, -1.25),
                                             (0.14, -0.55, 0.12, 0.46, 1.3))):
        shard(x, -0.2 - k * 0.05, z, r, h * rnd.uniform(0.92, 1.05), c, tilt=tilt, lean=rnd.uniform(-0.15, 0.15), glow=0.07)
    dark = rig.material('seat', '#3A2A30', rough=0.7)
    for k in range(5):
        boulder(80 + k, 0.17, dark, (-0.46 + k * 0.23, -0.35, -0.55), (1.1, 0.8, 0.7), sub=2)
    point_light(-0.8, -1.6, 0.9, (1, 0.95, 0.9), 34, 0.15)
    point_light(0.9, -1.0, -0.2, (1, 1, 1), 12, 0.1)
    peek('crystal-%d' % i)


def peek_coins():
    rig.reset(view=2.0, tilt=8)
    g = gold()
    for k, (x, z, ry, r) in enumerate(((-0.24, -0.16, -0.3, 0.44), (0.3, 0.16, 0.25, 0.4), (0.18, -0.38, 0.05, 0.34))):
        pts = [(math.cos(TAU * i / 36) * r, math.sin(TAU * i / 36) * r) for i in range(36)]
        o = poly(pts, 0.15, g, y=-0.1 * k - 0.1, bevel=0.035)
        o.location = (x, 0, z)
        o.rotation_euler = (0, ry, 0)
        st = poly(star_pts(5, r * 0.55, r * 0.24), 0.08, rig.gold('pg', '#FFE59A', 0.14), y=-0.1 * k - 0.2, bevel=0.015)
        st.location = (x, 0, z)
        st.rotation_euler = (0, ry, 0)
    point_light(-0.8, -1.6, 0.9, (1, 0.95, 0.85), 16, 0.3)
    peek('coins')


def peek_ore():
    rig.reset(view=2.0, tilt=8)
    lead = rig.material('ore', '#5F6E9A', metal=0.85, rough=0.24, coat=0.3)
    silver = rig.steel('silver', '#D6E4FF', 0.2)
    for k, (x, z, r, m) in enumerate(((-0.24, -0.1, 0.42, lead), (0.3, 0.2, 0.33, silver), (0.26, -0.34, 0.3, lead),
                                      (-0.3, 0.38, 0.2, silver))):
        boulder(11 + k * 5, r, m, (x, -0.2 - k * 0.05, z), rough=0.2, sub=2, cuts=14)
    point_light(-0.9, -1.6, 0.9, (1, 0.95, 0.9), 18, 0.3)
    peek('ore')


def peek_gem():
    rig.reset(view=2.0, tilt=8)
    poly([(-0.36, 0.55), (0.36, 0.55), (0.72, 0.16), (0, -0.66), (-0.72, 0.16)], 0.34, gem('#14C8AE', 0.04), bevel=0.26)
    poly([(-0.2, 0.34), (0.2, 0.34), (0.4, 0.14), (0, -0.26), (-0.4, 0.14)], 0.2, gem('#8CFFEA', 0.2), y=-0.22,
         bevel=0.09)
    point_light(-0.7, -1.4, 0.8, (1, 1, 1), 16, 0.2)
    peek('gem')


def peek_tnt():
    rig.reset(view=2.0, tilt=8)
    red = rig.material('red', '#E5342C', rough=0.35, coat=0.45)
    cap = rig.material('cap', '#8E1A16', rough=0.4, coat=0.3)
    for k, x in enumerate((-0.36, 0.0, 0.36)):
        y = -0.1 - (0.16 if k == 1 else 0)
        box(x, y, -0.14, 0.33, 0.33, 1.14, red, bevel=0.15)
        box(x, y, 0.47, 0.25, 0.25, 0.1, cap, bevel=0.05)
    band = rig.material('band', '#3A2A22', rough=0.5)
    for z in (0.14, -0.44):
        box(0, -0.2, z, 1.16, 0.5, 0.15, band, bevel=0.05)
    box(0, -0.48, -0.15, 0.46, 0.06, 0.3, rig.material('tag', '#FFF1CC', rough=0.5), bevel=0.03)
    for i, x in enumerate((-0.13, 0.0, 0.13)):
        box(x, -0.53, -0.15, 0.06, 0.03, 0.18, cap, bevel=0.01)
    vein([(0.0, -0.3, 0.5), (0.04, -0.3, 0.7), (0.24, -0.32, 0.8), (0.44, -0.34, 0.74)], 0.03, '#C9A06A', 0.4)
    poly(star_pts(7, 0.27, 0.1), 0.14, gem('#FFC21E', 2.6), y=-0.4, bevel=0.02).location = (0.5, -0.4, 0.74)
    point_light(0.5, -0.9, 0.75, (1.0, 0.6, 0.15), 10, 0.1)
    peek('tnt')


def peek_swings():
    """A brass oil flask: more swings."""
    rig.reset(view=2.0, tilt=8)
    brass = rig.gold('brass', '#FFB93A', 0.22)
    glass = rig.material('oil', '#1FD6A8', metal=0.2, rough=0.06, coat=0.8, emit='#14C89A', emit_strength=0.55)
    ball(0, -0.18, 0.52, glass, sx=1.0, sz=0.92)
    ring(0, -0.18, 0.54, 0.075, brass, y=-0.1)
    box(0, -0.05, 0.42, 0.3, 0.3, 0.34, brass, bevel=0.07)
    box(0, -0.05, 0.66, 0.42, 0.36, 0.13, brass, bevel=0.05)
    box(0, -0.05, 0.82, 0.2, 0.2, 0.22, wood(), bevel=0.07)
    white = glow_mat('#FFFFFF', 2.2)
    for x, z, sx, sz in ((0, -0.18, 0.34, 0.09), (0, -0.18, 0.09, 0.34)):
        box(x, -0.74, z, sx, 0.06, sz, white, bevel=0.03)
    point_light(-0.8, -1.5, 0.8, (1, 0.95, 0.85), 15, 0.3)
    peek('swings')


def peek_chest():
    rig.reset(view=2.0, tilt=14)
    body = rig.material('w', '#9A4E22', rough=0.45, coat=0.25)
    g = gold()
    box(0, 0, -0.28, 1.34, 0.72, 0.62, body, bevel=0.09)
    lid = [(-0.67, 0.03), (-0.67, 0.22), (-0.55, 0.42), (-0.3, 0.52), (0.3, 0.52), (0.55, 0.42), (0.67, 0.22), (0.67, 0.03)]
    poly(lid, 0.72, body, bevel=0.07)
    for x in (-0.5, 0.5):
        box(x, -0.03, -0.28, 0.16, 0.78, 0.66, g, bevel=0.03)
        box(x, -0.03, 0.26, 0.16, 0.78, 0.46, g, bevel=0.03)
    box(0, -0.4, -0.02, 1.38, 0.07, 0.11, g, bevel=0.02)
    box(0, -0.45, -0.1, 0.3, 0.1, 0.34, g, bevel=0.06)
    ball(0, -0.1, 0.07, rig.material('k', '#2A1408', rough=0.6), y=-0.52)
    point_light(-0.8, -1.5, 0.9, (1, 0.9, 0.75), 18, 0.3)
    point_light(0, -0.9, 0.0, (1, 0.75, 0.25), 6, 0.1)
    peek('chest')


def stairs():
    """Stone steps going down into warm light."""
    rig.reset(view=2.02, tilt=0)
    scene = bpy.context.scene
    dark = stone('d', '#6E4A34', '#45291C', rough=0.7, coat=0.05)
    slab(5, rig.material('hole', '#160804', rough=1.0), depth=0.2, y=0.5, rough=0.0, cuts=4, size=2.06, bevel=0.05)
    # the frame of the hole
    for x in (-0.86, 0.86):
        box(x, -0.1, 0, 0.3, 0.5, 2.02, dark, bevel=0.1)
    box(0, -0.1, 0.86, 1.46, 0.5, 0.3, dark, bevel=0.1)
    # steps, nearer at the bottom, sinking and narrowing towards the top
    cols = ['#F0D2A0', '#D2A874', '#AA7E52', '#7E5638', '#543626']
    for i, c in enumerate(cols):
        w = 1.44 - i * 0.13
        z = -0.82 + i * 0.36
        m = stone('st%d' % i, c, c, rough=0.6, coat=0.1, bump=0.3)
        box(0, -0.28 + i * 0.12, z, w, 0.3, 0.2, m, bevel=0.05)
        box(0, -0.14 + i * 0.12, z + 0.16, w - 0.1, 0.2, 0.16, rig.material('r%d' % i, '#2A150C', rough=0.9), bevel=0.02)
    point_light(0, 0.05, 0.75, (1.0, 0.55, 0.15), 30, 0.25)
    for o in scene.objects:
        if o.type == 'LIGHT' and o.data.type == 'AREA':
            o.data.energy *= 0.55
    shoot('stairs', 144, 144, 2.02, outline=0.0, quality=82, samples=32)


def cracks():
    """Damage laid over a block: dark fissures with a lit lower lip."""
    from PIL import ImageDraw
    size = 152 * 3
    for level in (1, 2):
        rnd = random.Random(5)
        img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
        dark = ImageDraw.Draw(img)
        lit = Image.new('RGBA', (size, size), (0, 0, 0, 0))
        hi = ImageDraw.Draw(lit)
        cx, cy = size * 0.48, size * 0.44
        arms = 3 if level == 1 else 6
        for a in range(arms):
            ang = a * TAU / arms + rnd.uniform(-0.4, 0.4) + (0.5 if a >= 3 else 0)
            x, y = cx, cy
            pts = [(x, y)]
            steps = 4 if level == 1 else 6
            for _ in range(steps):
                ang += rnd.uniform(-0.7, 0.7)
                step = size * rnd.uniform(0.06, 0.1)
                x += math.cos(ang) * step
                y += math.sin(ang) * step
                pts.append((x, y))
            for i in range(len(pts) - 1):
                w = int((12 if level == 2 else 9) * (1 - i / len(pts)) + 2)
                hi.line([(pts[i][0] + 3, pts[i][1] + 6), (pts[i + 1][0] + 3, pts[i + 1][1] + 6)], fill=(255, 236, 200, 150), width=w)
                dark.line([pts[i], pts[i + 1]], fill=(24, 10, 6, 235), width=w)
                dark.ellipse([pts[i + 1][0] - w / 2, pts[i + 1][1] - w / 2, pts[i + 1][0] + w / 2, pts[i + 1][1] + w / 2], fill=(24, 10, 6, 235))
        if level == 2:  # a few bites out of it
            for bx, by, r in ((0.2, 0.22, 0.05), (0.78, 0.72, 0.062), (0.74, 0.19, 0.035)):
                pts = [(bx * size + math.cos(TAU * i / 8) * r * size * rnd.uniform(0.5, 1.2),
                        by * size + math.sin(TAU * i / 8) * r * size * rnd.uniform(0.5, 1.2)) for i in range(8)]
                hi.polygon([(p[0] + 3, p[1] + 7) for p in pts], fill=(255, 236, 200, 150))
                dark.polygon(pts, fill=(24, 10, 6, 215))
        lit.alpha_composite(img)
        out = lit.resize((152, 152), Image.LANCZOS)
        out.save(os.path.join(OUT, 'crack-%d.webp' % level), 'WEBP', quality=80, method=6)
        print('crack', level)


def peeks(*only):
    fns = {'coins': peek_coins, 'ore': peek_ore, 'gem': peek_gem, 'tnt': peek_tnt, 'swings': peek_swings,
           'chest': peek_chest}
    for name, fn in fns.items():
        if not only or name in only:
            fn()
    if not only or 'crystal' in only:
        for i in range(len(CRYSTAL_TINTS)):
            peek_crystal(i)


# ---------------------------------------------------------------- props

def icon(name, size=96, span=2.4, outline=2.0):
    shoot(name, size, size, span, outline=outline, quality=84, samples=32)


def poly(points, depth, mat, y=0.0, bevel=0.06):
    bm = bmesh.new()
    front = [bm.verts.new((x, y - depth / 2, z)) for x, z in points]
    back = [bm.verts.new((x, y + depth / 2, z)) for x, z in points]
    bm.faces.new(front)
    bm.faces.new(back[::-1])
    n = len(points)
    for i in range(n):
        bm.faces.new((front[i], back[i], back[(i + 1) % n], front[(i + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj(bm, mat)
    mod = o.modifiers.new('b', 'BEVEL')
    mod.width, mod.segments, mod.limit_method = bevel, 4, 'ANGLE'
    return o


def ball(x, z, r, mat, y=0.0, sx=1.0, sz=1.0):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=18, radius=r)
    o = mesh_obj(bm, mat, (x, y, z), smooth=True)
    o.scale = (sx, 1, sz)
    return o


def ring(x, z, r, t, mat, y=0.0, a0=0.0, a1=TAU):
    cu = bpy.data.curves.new('c', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = t
    cu.bevel_resolution = 6
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY')
    n = 48
    sp.points.add(n)
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n
        sp.points[i].co = (x + math.cos(a) * r, y, z + math.sin(a) * r, 1)
    return link(bpy.data.objects.new('c', cu), mat)


def heart_pts(s=1.0, cz=0.0):
    pts = []
    for i in range(48):
        t = TAU * i / 48
        pts.append((16 * math.sin(t) ** 3 / 17 * s,
                    (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 17 * s + cz))
    return pts


def star_pts(n, r0, r1, a=math.pi / 2):
    return [(math.cos(a + i * math.pi / n) * (r0 if i % 2 == 0 else r1),
             math.sin(a + i * math.pi / n) * (r0 if i % 2 == 0 else r1)) for i in range(n * 2)]


def gem(color, glow=0.25):
    return rig.material('g' + color, color, metal=0.4, rough=0.08, coat=0.7, emit=color, emit_strength=glow)


def gold():
    return rig.gold('g', '#FFC53A', 0.2)


def steel():
    return rig.steel('s', '#C6D2E8', 0.22)


def wood():
    return rig.material('w', '#B0682E', rough=0.45, coat=0.2)


def pickaxe():
    # handle up the middle, a curved steel head across the top
    box(0, 0, -0.18, 0.2, 0.18, 1.75, wood(), bevel=0.07)
    pts = []
    for i in range(17):
        t = -1 + i / 8
        pts.append((t * 1.0, 0.82 - 0.46 * t * t))
    low = []
    for i in range(16, -1, -1):
        t = -1 + i / 8
        low.append((t * 1.0, 0.82 - 0.46 * t * t - (0.3 * (1 - abs(t) ** 1.4) + 0.01)))
    poly(pts + low[1:-1], 0.22, steel(), bevel=0.05)
    box(0, -0.02, 0.66, 0.34, 0.32, 0.36, gold(), bevel=0.08)
    box(0, -0.02, -0.98, 0.26, 0.24, 0.2, gold(), bevel=0.07)


def ore():
    dark = rig.material('d', '#5B5A78', rough=0.45, coat=0.3)
    main = boulder(7, 0.82, dark, (0, 0, -0.12), (1.1, 0.9, 0.95), rough=0.25, sub=3, cuts=12)
    for i, (p, nm) in enumerate(surface_points(main, 3, 5)):
        stud(p, nm, 0.14, 0.5, ['#3FE6FF', '#7CF2C8'][i % 2], 0.7)
    cluster(4, 0.1, -0.5, 0.3, '#5FEBFF', 2.6, n=4, glow=0.6)


def heart():
    poly(heart_pts(1.0), 0.45, gem('#FF3D64', 0.22), bevel=0.2)


def chunk(seed, color):
    rig.reset(tilt=10)
    boulder(seed, 0.95, rig.material('c', color, rough=0.45, coat=0.25), rough=0.35, sub=2, cuts=10)
    icon('chunk-%d' % seed, 72, 2.4)


def props():
    for name, fn, size in (('pick', pickaxe, 240), ('ore', ore, 96), ('heart', heart, 72)):
        rig.reset(tilt=10)
        fn()
        icon(name, size, 2.4)
    for i, c in enumerate(('#C9C3D8', '#ADA6C4', '#DAD4E4')):
        chunk(i + 1, c)


# ---------------------------------------------------------------- relic emblems

def r_drop():
    pts = [(math.cos(a) * 0.62, math.sin(a) * 0.62 - 0.3) for a in [math.pi * (1 + i / 20) for i in range(21)]]
    pts += [(0.55, 0.0), (0.0, 1.0), (-0.55, 0.0)]
    poly(pts, 0.5, gem('#3FC8FF'), bevel=0.2)


def r_flame():
    poly([(0, 1.05), (0.28, 0.45), (0.55, 0.62), (0.75, 0.0), (0.62, -0.58), (0.0, -0.88), (-0.62, -0.58),
          (-0.72, 0.02), (-0.4, 0.4), (-0.3, 0.15)], 0.4, gem('#FF6A14', 0.45), bevel=0.14)
    poly([(0.02, 0.35), (0.32, -0.18), (0.27, -0.55), (0.0, -0.7), (-0.3, -0.52), (-0.32, -0.15)], 0.3,
         gem('#FFD23F', 1.0), y=-0.25, bevel=0.1)


def r_bolt():
    poly([(0.18, 1.0), (-0.6, -0.08), (-0.08, -0.08), (-0.28, -1.0), (0.62, 0.22), (0.1, 0.22), (0.52, 1.0)], 0.35,
         gem('#FFD21E', 0.55), bevel=0.09)


def r_eye():
    pts = [(-1.0 + i * 0.125, 0.55 * math.sin(math.pi * i / 16)) for i in range(17)]
    pts += [(1.0 - i * 0.125, -0.55 * math.sin(math.pi * i / 16)) for i in range(1, 16)]
    poly(pts, 0.3, rig.material('w', '#FFF4DC', rough=0.25, coat=0.5), bevel=0.08)
    ball(0, 0, 0.4, gem('#8B4DFF', 0.3), y=-0.14, sx=1, sz=1)
    ball(0, 0, 0.17, rig.material('p', '#140828', rough=0.1, coat=1), y=-0.5)
    ball(0.12, 0.13, 0.07, rig.material('h', '#FFFFFF', emit='#FFFFFF', emit_strength=2), y=-0.66)
    ring(0, 0.0, 1.0, 0.07, gold(), y=-0.05, a0=math.pi * 0.16, a1=math.pi * 0.84)


def r_shield():
    pts = [(-0.8, 0.75), (0, 0.95), (0.8, 0.75), (0.72, -0.15), (0.0, -0.95), (-0.72, -0.15)]
    poly(pts, 0.3, gold(), bevel=0.1)
    poly([(x * 0.7, z * 0.7 + 0.04) for x, z in pts], 0.2, gem('#2E8CFF'), y=-0.2, bevel=0.07)
    poly(star_pts(4, 0.34, 0.11), 0.16, rig.material('w', '#FFF4DC', rough=0.2, coat=0.6), y=-0.36, bevel=0.03)


def r_clover():
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        pts = heart_pts(0.56, 0)
        rot = a - math.pi / 2
        out = []
        for x, z in pts:
            z2 = z + 0.55
            out.append((x * math.cos(rot) - z2 * math.sin(rot), x * math.sin(rot) + z2 * math.cos(rot)))
        poly(out, 0.3, gem('#2FD46A', 0.2), y=-0.02 * k, bevel=0.1)
    ball(0, 0, 0.16, gold(), y=-0.24)


def r_hourglass():
    g = gold()
    for z in (0.92, -0.92):
        box(0, 0, z, 1.35, 0.6, 0.18, g, bevel=0.07)
    for x in (-0.58, 0.58):
        box(x, 0, 0, 0.11, 0.11, 1.75, g)
    glass = gem('#9FE8FF', 0.2)
    poly([(-0.46, 0.8), (0.46, 0.8), (0.07, 0.0), (-0.07, 0.0)], 0.4, glass, bevel=0.1)
    poly([(-0.07, 0.0), (0.07, 0.0), (0.46, -0.8), (-0.46, -0.8)], 0.4, glass, bevel=0.1)
    poly([(-0.28, 0.5), (0.28, 0.5), (0.0, 0.08)], 0.2, gem('#FFC22A', 0.7), y=-0.22, bevel=0.03)
    poly([(-0.36, -0.75), (0.36, -0.75), (0.0, -0.3)], 0.2, gem('#FFC22A', 0.7), y=-0.22, bevel=0.03)


def r_bomb():
    ball(-0.08, -0.14, 0.72, rig.material('b', '#3A3560', metal=0.5, rough=0.18, coat=0.8))
    box(0.35, -0.1, 0.45, 0.4, 0.4, 0.3, steel(), ry=0.7, bevel=0.08)
    ring(0.72, 0.5, 0.26, 0.055, wood(), a0=math.pi * 0.35, a1=math.pi * 1.05)
    poly(star_pts(6, 0.32, 0.12), 0.2, gem('#FFB01E', 2.0), y=-0.3, bevel=0.03).location = (0.82, -0.3, 0.76)


def r_magnet():
    red = gem('#FF3D50', 0.12)
    ring(0, 0.05, 0.62, 0.22, red, a0=math.pi, a1=TAU)
    for x in (-0.62, 0.62):
        box(x, 0, 0.32, 0.44, 0.44, 0.55, red, bevel=0.05)
        box(x, 0, 0.77, 0.45, 0.45, 0.34, steel(), bevel=0.05)


def r_crown():
    poly([(-0.85, -0.6), (-0.95, 0.55), (-0.45, 0.08), (0, 0.85), (0.45, 0.08), (0.95, 0.55), (0.85, -0.6)], 0.4, gold(),
         bevel=0.08)
    for x, z in ((-0.95, 0.62), (0, 0.93), (0.95, 0.62)):
        ball(x, z, 0.14, gold())
    for x, c in ((-0.45, '#3FC8FF'), (0, '#FF4F9A'), (0.45, '#7CF29C')):
        ball(x, -0.3, 0.15, gem(c, 0.35), y=-0.22)


def r_gem():
    top = [(-0.48, 0.7), (0.48, 0.7), (0.95, 0.18), (0, -0.95), (-0.95, 0.18)]
    poly(top, 0.4, gem('#B44DFF', 0.25), bevel=0.2)
    poly([(-0.3, 0.42), (0.3, 0.42), (0.55, 0.15), (0, -0.35), (-0.55, 0.15)], 0.2, gem('#D79BFF', 0.5), y=-0.26,
         bevel=0.07)


def r_skull():
    bone = rig.material('bone', '#F4EBD4', rough=0.35, coat=0.4)
    ball(0, 0.18, 0.72, bone)
    box(0, -0.02, -0.5, 0.82, 0.7, 0.5, bone, bevel=0.15)
    hole = rig.material('h', '#24123C', rough=0.6)
    for x in (-0.28, 0.28):
        ball(x, 0.1, 0.2, hole, y=-0.6)
        ball(x, 0.1, 0.07, gem('#FF4FD8', 3.0), y=-0.8)
    poly([(-0.1, -0.24), (0.1, -0.24), (0, -0.04)], 0.2, hole, y=-0.66, bevel=0.02)
    for x in (-0.2, 0, 0.2):
        box(x, -0.38, -0.55, 0.05, 0.1, 0.25, hole, bevel=0.01)


def r_feather():
    pts = [(-0.62, -0.62), (-0.55, 0.05), (-0.22, 0.55), (0.3, 0.9), (0.85, 0.98), (0.7, 0.55), (0.82, 0.45),
           (0.45, 0.05), (0.55, -0.02), (0.05, -0.4)]
    poly(pts, 0.2, gem('#22D3C5', 0.22), bevel=0.07)
    ring(0.95, -0.95, 1.6, 0.05, gold(), y=-0.16, a0=math.pi * 0.62, a1=math.pi * 0.9)
    box(-0.72, -0.1, -0.75, 0.09, 0.09, 0.5, gold(), ry=0.75)


def r_cog():
    pts = []
    n = 9
    for i in range(n):
        a = TAU * i / n
        for da, r in ((-0.2, 0.7), (-0.12, 0.98), (0.12, 0.98), (0.2, 0.7)):
            pts.append((math.cos(a + da) * r, math.sin(a + da) * r))
    poly(pts, 0.34, gold(), bevel=0.06)
    ring(0, 0, 0.36, 0.09, steel(), y=-0.2)
    ball(0, 0, 0.2, gem('#FF7A2F', 0.6), y=-0.16)


def r_star():
    poly(star_pts(5, 1.02, 0.46), 0.36, gem('#FFC93C', 0.35), bevel=0.14)
    ball(0, 0, 0.2, gem('#FFF4B0', 1.2), y=-0.18)


def r_hammer():
    box(0.1, 0.05, -0.28, 0.2, 0.2, 1.4, wood(), ry=0.62, bevel=0.07)
    head = box(-0.26, -0.05, 0.36, 1.25, 0.52, 0.6, steel(), ry=0.62, bevel=0.13)
    del head
    box(-0.26, -0.08, 0.36, 0.28, 0.6, 0.66, gold(), ry=0.62, bevel=0.06)


def r_coin():
    ring(0, 0, 0.78, 0.16, gold())
    poly([(math.cos(TAU * i / 40) * 0.74, math.sin(TAU * i / 40) * 0.74) for i in range(40)], 0.2, gold(), bevel=0.04)
    poly(star_pts(5, 0.45, 0.2), 0.16, rig.gold('pg', '#FFE59A', 0.14), y=-0.18, bevel=0.04)


def r_rope():
    rope = rig.material('rope', '#D9A45C', rough=0.6, coat=0.1)
    for i, r in enumerate((0.82, 0.6, 0.4)):
        ring(0.0, 0.04 * i, r, 0.12, rope, y=-0.04 * i)
    box(0.55, -0.15, -0.55, 0.3, 0.3, 0.5, gold(), ry=-0.8, bevel=0.08)


def r_scales():
    g = gold()
    box(0, 0, -0.12, 0.14, 0.14, 1.5, g)
    box(0, 0, -0.88, 0.9, 0.5, 0.18, g, bevel=0.07)
    box(0, -0.05, 0.62, 1.75, 0.14, 0.13, g)
    ball(0, 0.68, 0.17, gem('#FF4F9A', 0.35), y=-0.12)
    for s, c in ((-1, '#3FE6FF'), (1, '#7CF29C')):
        for dx in (-0.3, 0.3):
            link_pts = [(s * 0.78, 0.62), (s * 0.78 + dx, -0.02)]
            poly([(link_pts[0][0] - 0.025, link_pts[0][1]), (link_pts[0][0] + 0.025, link_pts[0][1]),
                  (link_pts[1][0] + 0.025, link_pts[1][1]), (link_pts[1][0] - 0.025, link_pts[1][1])], 0.05, g, bevel=0)
        poly([(s * 0.78 - 0.4, 0.0), (s * 0.78 + 0.4, 0.0), (s * 0.78 + 0.22, -0.26), (s * 0.78 - 0.22, -0.26)], 0.4, g)
        ball(s * 0.78, 0.1, 0.17, gem(c, 0.4), y=-0.1)


RELICS = {
    'drop': r_drop, 'flame': r_flame, 'bolt': r_bolt, 'eye': r_eye, 'shield': r_shield, 'clover': r_clover,
    'hourglass': r_hourglass, 'bomb': r_bomb, 'magnet': r_magnet, 'crown': r_crown, 'gem': r_gem, 'skull': r_skull,
    'feather': r_feather, 'cog': r_cog, 'star': r_star, 'hammer': r_hammer, 'coin': r_coin, 'rope': r_rope,
    'heart': heart, 'scales': r_scales,
}


def relics(*only):
    for name, fn in RELICS.items():
        if only and name not in only:
            continue
        rig.reset(tilt=8)
        fn()
        icon('relic-' + name, 112, 2.4)


# ---------------------------------------------------------------- the camp's mine mouth

def mouth():
    rig.reset(tilt=10)
    rnd = random.Random(11)
    mats = [stone('r%d' % i, c, d, rough=0.6, coat=0.15, bump=0.8) for i, (c, d) in
            enumerate((('#9A6842', '#6A422A'), ('#B08055', '#7E5436'), ('#7E5238', '#4E3022'), ('#C49A6E', '#8A6444')))]
    # an arch of boulders round a dark opening
    for i in range(17):
        a = math.pi * (i / 16)
        for r, size in ((1.45, 0.42), (1.95, 0.36)):
            x = math.cos(a) * r + rnd.uniform(-0.07, 0.07)
            z = math.sin(a) * r * 0.86 - 0.55 + rnd.uniform(-0.07, 0.07)
            if r > 1.5 and (i % 2):
                continue
            boulder(rnd.randrange(10 ** 6), size * rnd.uniform(0.85, 1.15), rnd.choice(mats), (x, rnd.uniform(0, 0.3), z), sub=4)
    poly([(-1.3, -0.95)] + [(math.cos(math.pi * (1 - i / 20)) * 1.3, math.sin(math.pi * (1 - i / 20)) * 1.12 - 0.55)
                            for i in range(21)] + [(1.3, -0.95)], 0.1,
         rig.material('hole', '#1C0C06', rough=1.0), y=0.55, bevel=0)
    w = wood()
    for s in (-1, 1):
        box(s * 1.02, -0.3, -0.28, 0.24, 0.26, 1.45, w, ry=s * 0.04, bevel=0.06)
        box(s * 0.72, -0.33, 0.26, 0.15, 0.18, 0.7, w, ry=s * 0.78, bevel=0.04)
    box(0, -0.36, 0.5, 2.55, 0.3, 0.27, w, ry=0.015, bevel=0.07)
    for s in (-1, 1):
        box(s * 1.02, -0.55, 0.5, 0.3, 0.06, 0.34, steel(), bevel=0.015)
    # rails running into the dark
    iron = rig.steel('iron', '#AEB8CC', 0.3)
    for s in (-1, 1):
        vein_pts = [(s * 0.55, -1.2, -1.13), (s * 0.22, 0.45, -0.72)]
        cu = bpy.data.curves.new('rail', 'CURVE')
        cu.dimensions = '3D'
        cu.bevel_depth = 0.04
        sp = cu.splines.new('POLY')
        sp.points.add(1)
        for i, p in enumerate(vein_pts):
            sp.points[i].co = (*p, 1)
        link(bpy.data.objects.new('rail', cu), iron)
    for i in range(5):
        t = i / 5
        box(0, -1.15 + t * 1.5, -1.17 + t * 0.4, 1.35 - t * 0.6, 0.16, 0.08, w, bevel=0.02)
    for s in (-1, 1):
        cluster(40 + s, s * 1.72, -0.5, -0.95, '#2FE6C8' if s < 0 else '#FFB01E', 2.3, n=5, aim=s * 0.35, glow=0.8)
        # hanging lanterns in brass cages
        ball(s * 0.72, 0.0, 0.12, rig.material('l', '#FFC04A', emit='#FF9A1E', emit_strength=3), y=-0.55, sz=1.25)
        box(s * 0.72, -0.55, 0.23, 0.02, 0.02, 0.18, steel(), bevel=0.004)
        brass = rig.gold('lb', '#D89A34', 0.3)
        box(s * 0.72, -0.55, 0.16, 0.26, 0.24, 0.07, brass, bevel=0.025)
        box(s * 0.72, -0.55, -0.18, 0.24, 0.22, 0.06, brass, bevel=0.02)
        for dx in (-0.11, 0.11):
            box(s * 0.72 + dx, -0.68, -0.01, 0.022, 0.022, 0.32, brass, bevel=0.004)
        point_light(s * 0.72, -0.9, 0.02, (1.0, 0.6, 0.2), 12)
    point_light(0, 0.2, -0.3, (1.0, 0.45, 0.1), 6)
    shoot('mouth', 600, 368, 4.95, outline=2.0, quality=80, samples=36)


if __name__ == '__main__':
    what = sys.argv[1:] or ['walls', 'bosses', 'props', 'relics', 'mouth', 'tiles', 'peeks', 'stairs', 'cracks']
    with_names = {'relics': relics, 'tiles': tiles, 'peeks': peeks}
    if what[0] == 'bosses':
        import dig_bosses
        dig_bosses.main(what[1:])
    elif what[0] in with_names:
        with_names[what[0]](*what[1:])
    else:
        for part in what:
            if part.startswith('wall-'):
                wall(part[5:])
            else:
                if part == 'bosses':
                    import dig_bosses
                    dig_bosses.main()
                    continue
                {'walls': walls, 'props': props, 'relics': relics, 'mouth': mouth, 'tiles': tiles,
                 'peeks': peeks, 'stairs': stairs, 'cracks': cracks}[part]()
