"""First light, the Primordial's opening: src/assets/scene/primordial_*.webp.

    python art/scene_primordial.py cave|pillars|gem|gem1|frame|foot|facets|vein [quick] [keep]

`quick` renders a quarter of the size with few samples into the scratch folder only; `keep` grades the
last render again instead of making a new one. The gem's sheet
resumes: frames already in the scratch folder are kept. facets also writes where the gem's plates lie
(src/vault/scenes/primordial.meta.ts), so run it again when the gem's shape or its camera changes.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector, noise  # noqa: E402
from PIL import Image, ImageChops, ImageDraw, ImageFilter  # noqa: E402

import rig  # noqa: E402

SCRATCH = os.environ.get('GEAR_SCRATCH', '/tmp/scene-primordial')
OUT = os.path.join(rig.ASSETS, 'scene')
META = os.path.join(rig.ROOT, 'src', 'vault', 'scenes', 'primordial.meta.ts')
QUICK = 'quick' in sys.argv
os.makedirs(SCRATCH, exist_ok=True)
os.makedirs(OUT, exist_ok=True)

# the eight hues, in the order the gem opens: red, ember, gold, green, teal, blue, violet, rose
HUES = ['#FF4A3D', '#FF8A2B', '#FFC93F', '#4BE07A', '#2FD8C8', '#3F9DFF', '#A66BFF', '#FF6FAE']


# ---------------------------------------------------------------- tools
def scene_of(w, h, samples, opaque=False):
    s = bpy.context.scene
    q = 0.34 if QUICK else 1
    s.render.resolution_x, s.render.resolution_y = int(w * q), int(h * q)
    s.cycles.samples = 10 if QUICK else samples
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.04
    s.cycles.max_bounces = 4
    s.render.use_persistent_data = True
    s.render.film_transparent = not opaque
    s.render.threads = 3
    return s


def shoot(name):
    s = bpy.context.scene
    path = os.path.join(SCRATCH, name + ('_q' if QUICK else '') + '.png')
    if 'keep' not in sys.argv or not os.path.exists(path):
        s.render.filepath = path
        bpy.ops.render.render(write_still=True)
    return Image.open(path).convert('RGBA')


def save(img, name, quality):
    if QUICK:
        img.save(os.path.join(SCRATCH, name + '_look.png'))
        return
    path = os.path.join(OUT, 'primordial_' + name + '.webp')
    img.save(path, 'WEBP', quality=quality, method=6, alpha_quality=88)
    print(name, img.size, os.path.getsize(path) // 1000, 'KB')


def mesh(name, verts, faces, mat, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.materials.append(mat)
    if smooth:
        me.shade_smooth()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def lamp(kind, at, energy, color, size=1.0, to=None):
    d = bpy.data.lights.new('l', kind)
    d.energy, d.color = energy, rig.linear(color)[:3]
    if kind == 'AREA':
        d.size = size
    else:
        d.shadow_soft_size = size
    o = bpy.data.objects.new('l', d)
    o.location = at
    if to is not None:
        o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def bloom(img, amount, radius, floor):
    """Light spills over its edge: brighter than `floor` is blurred and added."""
    rgb = img.convert('RGB')
    hot = rgb.point(lambda v: max(0, v - floor) * 255 // (255 - floor))
    a = hot.filter(ImageFilter.GaussianBlur(radius * img.width))
    b = hot.filter(ImageFilter.GaussianBlur(radius * img.width * 0.3))
    glow = ImageChops.add(a, b).point(lambda v: int(v * amount))
    return ImageChops.screen(rgb, glow)


def crystal_mesh(name, mat, sides=6, tip=0.34):
    """A six-sided point, one unit high, standing on the origin."""
    v = [(math.cos(math.tau * i / sides) * 0.16, math.sin(math.tau * i / sides) * 0.16, 0) for i in range(sides)]
    v += [(x * 0.92, y * 0.92, 1 - tip) for x, y, _ in v] + [(0.02, 0.01, 1)]
    n = sides
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [(n + i, n + (i + 1) % n, 2 * n) for i in range(n)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    me.materials.append(mat)
    return me


def stand(me, at, direction, height, width=None, spin=0.0):
    o = bpy.data.objects.new(me.name, me)
    o.location = at
    o.rotation_mode = 'QUATERNION'
    q = Vector(direction).to_track_quat('Z', 'Y')
    o.rotation_quaternion = q
    w = height * (width or 1)
    o.scale = (w, w, height)
    bpy.context.scene.collection.objects.link(o)
    return o


# ---------------------------------------------------------------- obsidian
def obsidian(name, vein=1.0, scale=0.5, width=0.018, glow=5.0, coord='Object', rough=0.16, base='#0D0807'):
    """Black glass with living gold in its cracks."""
    m = rig.material(name, base, metal=0.0, rough=rough, coat=0.7)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    p.inputs['Coat Roughness'].default_value = 0.08
    tc = nt.nodes.new('ShaderNodeTexCoord')
    warp = nt.nodes.new('ShaderNodeTexNoise')
    warp.inputs['Scale'].default_value = scale * 1.7
    warp.inputs['Detail'].default_value = 3
    mix = nt.nodes.new('ShaderNodeMixRGB')
    mix.blend_type = 'ADD'
    mix.inputs[0].default_value = 0.55 / scale * 0.5
    vo = nt.nodes.new('ShaderNodeTexVoronoi')
    vo.feature = 'DISTANCE_TO_EDGE'
    vo.inputs['Scale'].default_value = scale
    nt.links.new(tc.outputs[coord], warp.inputs['Vector'])
    nt.links.new(tc.outputs[coord], mix.inputs[1])
    nt.links.new(warp.outputs['Color'], mix.inputs[2])
    nt.links.new(mix.outputs[0], vo.inputs['Vector'])
    # only part of the cracks carry gold: a slow noise says where
    where = nt.nodes.new('ShaderNodeTexNoise')
    where.inputs['Scale'].default_value = scale * 0.9
    nt.links.new(tc.outputs[coord], where.inputs['Vector'])
    thin = nt.nodes.new('ShaderNodeMapRange')
    thin.inputs['From Min'].default_value = 0.0
    thin.inputs['From Max'].default_value = width
    thin.inputs['To Min'].default_value = 1.0
    thin.inputs['To Max'].default_value = 0.0
    nt.links.new(vo.outputs['Distance'], thin.inputs['Value'])
    lot = nt.nodes.new('ShaderNodeMapRange')
    lot.inputs['From Min'].default_value = 0.5
    lot.inputs['From Max'].default_value = 0.52
    nt.links.new(where.outputs['Fac'], lot.inputs['Value'])
    mul = nt.nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    nt.links.new(thin.outputs['Result'], mul.inputs[0])
    nt.links.new(lot.outputs['Result'], mul.inputs[1])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = rig.linear('#FF3A12')
    ramp.color_ramp.elements[1].color = rig.linear('#FFD36A')
    nt.links.new(mul.outputs[0], ramp.inputs['Fac'])
    amt = nt.nodes.new('ShaderNodeMath')
    amt.operation = 'MULTIPLY'
    amt.inputs[1].default_value = glow * vein
    nt.links.new(mul.outputs[0], amt.inputs[0])
    nt.links.new(ramp.outputs['Color'], p.inputs['Emission Color'])
    nt.links.new(amt.outputs[0], p.inputs['Emission Strength'])
    # glass breaks in shells: long shallow waves, so no face is a flat mirror
    shell = nt.nodes.new('ShaderNodeTexNoise')
    shell.inputs['Scale'].default_value = scale * 2.6
    shell.inputs['Detail'].default_value = 1
    dent = nt.nodes.new('ShaderNodeBump')
    dent.inputs['Strength'].default_value = 0.5
    dent.inputs['Distance'].default_value = 0.35
    nt.links.new(tc.outputs[coord], shell.inputs['Vector'])
    nt.links.new(shell.outputs['Fac'], dent.inputs['Height'])
    nt.links.new(dent.outputs['Normal'], p.inputs['Normal'])
    nt.links.new(dent.outputs['Normal'], p.inputs['Coat Normal'])
    return m


# ---------------------------------------------------------------- the cavern
CW, CH = 832, 1280


def river_x(y):
    return math.sin(y * 0.085 + 0.6) * (1.5 + y * 0.055) * 1.25 * (1 - 0.72 * min(1, max(0, y / 130)))


def cave():
    """Looking down the length of the mountain's heart: a river of light far below, crystals on every wall."""
    rig.reset()
    sc = scene_of(CW, CH, 40, opaque=True)
    for o in list(sc.collection.objects):
        if o.type == 'LIGHT':
            bpy.data.objects.remove(o)
    bg = sc.world.node_tree.nodes['Background']
    for l in list(sc.world.node_tree.links):
        if l.to_node == bg:
            sc.world.node_tree.links.remove(l)
    bg.inputs['Color'].default_value = rig.linear('#241410')
    bg.inputs['Strength'].default_value = 0.16
    cam = sc.camera
    cam.data.type = 'PERSP'
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.angle = math.radians(66)
    cam.data.clip_end = 400
    cam.location = (0, -14, 9)
    cam.rotation_euler = (math.radians(80), 0, 0)

    rnd = random.Random(8)
    rock = rig.material('rock', '#2B1C18', rough=0.5, coat=0.25)
    nt = rock.node_tree
    bump = nt.nodes.new('ShaderNodeBump')
    tex = nt.nodes.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = 1.4
    tex.inputs['Detail'].default_value = 5
    bump.inputs['Strength'].default_value = 0.5
    nt.links.new(tex.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], nt.nodes['Principled BSDF'].inputs['Normal'])

    # the hall: a great tube of faceted rock, split at the bottom by the river's gorge
    rows, cols = 170, 120

    def wall(u, k):
        y = -16 + u * u * 150 + u * 20
        a = -math.pi / 2 + math.tau * k / cols
        n = noise.multi_fractal(Vector((math.cos(a) * 2.2, math.sin(a) * 2.2, y * 0.10)), 1.0, 2.1, 5)
        r = noise.ridged_multi_fractal(Vector((math.cos(a) * 1.3 + 7, math.sin(a) * 1.3, y * 0.055)), 0.9, 2.0, 4, 1.0, 2.0)
        rx = 21 + 2.4 * n - 4.6 * r + 0.05 * y
        rz = 27 + 3 * n - 5.5 * r + 0.03 * y
        # ribs of rock across the hall, each a dark frame round what lies behind it
        beat = ((y + 6) % 27) / 27 - 0.5
        rib = 1 - 0.3 * math.exp(-(beat / 0.13) ** 2) * (0.75 + 0.5 * noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, y // 27))))
        rib = 1 - (1 - rib) * min(1, max(0, (math.sin(a) + 0.75) * 2))  # none across the river
        rx, rz = rx * rib, rz * (rib * 0.7 + 0.3)
        x = math.cos(a) * rx
        z = math.sin(a) * rz + 2
        return Vector((x + river_x(y) * 0.35, y, z))

    grid = [[wall(i / (rows - 1), k) for k in range(cols)] for i in range(rows)]
    verts = [tuple(p) for row in grid for p in row]
    faces = [(i * cols + k, i * cols + (k + 1) % cols, (i + 1) * cols + (k + 1) % cols, (i + 1) * cols + k)
             for i in range(rows - 1) for k in range(cols)]
    mesh('hall', verts, faces, rock)

    # terraces on both sides of the gorge
    def terrace(side):
        vs, fs = [], []
        ny, nx = 110, 26
        for i in range(ny):
            u = i / (ny - 1)
            y = -14 + u * u * 150 + u * 14
            for k in range(nx):
                v = k / (nx - 1)
                x0 = river_x(y) + side * (1.5 + 0.035 * y + 0.5 * noise.noise(Vector((side * 9, y * 0.35, 0))))
                x = x0 + side * v * 25
                step = math.floor(v * 4.2 + 0.9 * noise.noise(Vector((x * 0.16, y * 0.14, side)))) / 4.2
                z = -19 + 17 * max(0, step) ** 1.15 + 0.7 * noise.noise(Vector((x * 0.5, y * 0.5, 3)))
                if k == 0:
                    z = -23
                vs.append((x, y, z))
        for i in range(ny - 1):
            for k in range(nx - 1):
                q = (i * nx + k, i * nx + k + 1, (i + 1) * nx + k + 1, (i + 1) * nx + k)
                fs.append(q if side > 0 else q[::-1])
        mesh('terrace', vs, fs, rock)
        return vs, nx, ny

    land = [terrace(-1), terrace(1)]

    # the river of light
    light = rig.material('river', '#FFB23A', emit='#FF9A24', emit_strength=3.2)
    lt = light.node_tree
    wave = lt.nodes.new('ShaderNodeTexNoise')
    wave.inputs['Scale'].default_value = 0.8
    wave.inputs['Detail'].default_value = 4
    wave.inputs['Distortion'].default_value = 1.6
    ramp = lt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.36, rig.linear('#FF4A08')
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.66, rig.linear('#FFDC8A')
    tc = lt.nodes.new('ShaderNodeTexCoord')
    mp = lt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1.2, 0.22, 0.1)
    lt.links.new(tc.outputs['Object'], mp.inputs[0])
    lt.links.new(mp.outputs[0], wave.inputs['Vector'])
    lt.links.new(wave.outputs['Fac'], ramp.inputs['Fac'])
    lt.links.new(ramp.outputs['Color'], lt.nodes['Principled BSDF'].inputs['Emission Color'])
    bank = lt.nodes.new('ShaderNodeAttribute')
    bank.attribute_name = 'bank'
    force = lt.nodes.new('ShaderNodeMath')
    force.operation = 'MULTIPLY'
    force.inputs[1].default_value = 2.3
    lt.links.new(bank.outputs['Fac'], force.inputs[0])
    lt.links.new(force.outputs[0], lt.nodes['Principled BSDF'].inputs['Emission Strength'])
    vs, fs = [], []
    n = 140
    for i in range(n):
        u = i / (n - 1)
        y = -16 + u * u * 160 + u * 14
        w = 1.9 + 0.035 * y
        vs += [(river_x(y) + w * q, y, -19.8) for q in (-1, -0.62, 0, 0.62, 1)]
        if i:
            fs += [(5 * i - 5 + k, 5 * i - 4 + k, 5 * i + 1 + k, 5 * i + k) for k in range(4)]
    # the hall ends in a fall of light that feeds the river
    fall = len(vs)
    for i in range(30):
        z, w = -20 + 52 * i / 29, 7.5 - 3.2 * i / 29
        vs += [(river_x(148) + w * q + 0.6 * math.sin(i * 0.7 + q * 2), 148 - 2.5 * (1 - i / 29) ** 3, z) for q in (-1, -0.62, 0, 0.62, 1)]
        if i:
            fs += [(fall + 5 * i - 5 + k, fall + 5 * i - 4 + k, fall + 5 * i + 1 + k, fall + 5 * i + k) for k in range(4)]
    flow = mesh('river', vs, fs, light)
    tone = flow.data.attributes.new('bank', 'FLOAT', 'POINT')
    for i, t in enumerate(tone.data):
        t.value = (0.1, 0.6, 1, 0.6, 0.1)[i % 5]

    # crystal fields: gem colours, dark until the gem lights them
    mats = []
    for i, c in enumerate(HUES + ['#FFB24A', '#FFD9A0', '#C9502A', '#E8A040']):
        m = rig.material('c%d' % i, c, metal=0.35, rough=0.12, coat=0.6, emit=c, emit_strength=0.1)
        mats.append(crystal_mesh('cr%d' % i, m))
    count = 16000
    # fields of one colour family next to each other read better than confetti
    def kind(p):
        v = noise.noise(Vector((p.x * 0.05 + 4, p.y * 0.035, p.z * 0.05))) * 0.5 + 0.5
        k = int(v * 13 + rnd.uniform(-0.45, 0.45)) % 8
        return mats[k] if rnd.random() < 0.8 else mats[8 + rnd.randrange(4)]

    def cluster(p, up, size):
        rich = noise.noise(Vector((p.x * 0.11, p.y * 0.075 + 9, p.z * 0.11)))
        if rich < -0.1 + rnd.uniform(-0.14, 0.14):
            return
        size *= 0.75 + 1.1 * max(0, rich)
        for j in range(rnd.randrange(3, 7)):
            d = (up + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * 0.55).normalized()
            off = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * size * 0.3
            stand(kind(p), p + off - d * size * 0.12, d, size * rnd.uniform(0.45, 1.25), rnd.uniform(0.8, 1.35))

    for _ in range(count // 5):
        vs, nx, ny = land[rnd.randrange(2)]
        i, k = rnd.randrange(3, ny), min(nx - 1, int(rnd.random() ** 1.2 * (nx - 1)) + 1)
        p = Vector(vs[i * nx + k])
        cluster(p, Vector((0, -0.12, 1)), (0.75 + 0.012 * p.y) * rnd.choice((0.4, 0.5, 0.7, 0.9, 1.2, 2.0)))
    for _ in range(count // 5):
        i, k = rnd.randrange(4, rows), rnd.randrange(cols)
        p = grid[i][k]
        if p.z < -10:
            continue
        inward = Vector((-p.x * 0.8, -4, -p.z * 0.7)).normalized()
        if p.z > 9:
            inward = Vector((-p.x * 0.05, -0.05, -1))  # those of the roof hang
        cluster(p + inward * 0.2, inward, (0.95 + 0.012 * p.y) * rnd.choice((0.4, 0.5, 0.7, 0.9, 1.2, 1.9)))
    # great points along the gorge, to give the eye steps into the depth
    for i, y in enumerate((6, 13, 22, 33, 47, 64, 84)):
        for side in (-1, 1):
            x = river_x(y) + side * (4.4 + 0.05 * y + rnd.uniform(0, 2.2))
            for j in range(5):
                h = (2.8 + 0.03 * y) * (1.5 - 0.24 * j) * rnd.uniform(0.85, 1.15)
                stand(mats[(i * 2 + (side > 0) * 3) % 8], (x + rnd.uniform(-1, 1) * 0.9, y + rnd.uniform(-1, 1), -18.5),
                      (side * rnd.uniform(0.05, 0.45), rnd.uniform(-0.3, 0.2), 1), h, 0.95)

    # light: the river below, a burning end to the hall, and a breath of cold from above
    for y in (2, 14, 28, 46, 70, 100):
        lamp('POINT', (river_x(y), y, -15), 900 + 55 * y, '#FFA23C', 1.6)
    lamp('AREA', (river_x(140), 138, 4), 42000, '#FFB050', 14, to=(0, 40, 0))
    lamp('AREA', (0, 6, 17), 3000, '#5FB8D8', 9, to=(0, 26, -8))
    lamp('AREA', (0, -22, 14), 1500, '#FFCF9A', 10, to=(0, 14, -2))
    bpy.ops.mesh.primitive_plane_add(size=160, location=(0, 156, 0), rotation=(math.radians(90), 0, 0))
    bpy.context.object.data.materials.append(rock)

    img = shoot('cave').convert('RGB')
    # depth as warm haze: the far end glows, the near rock stays black
    depth = bpy.data.materials.new('depth')
    depth.use_nodes = True
    dn = depth.node_tree
    dn.nodes.clear()
    out, em = dn.nodes.new('ShaderNodeOutputMaterial'), dn.nodes.new('ShaderNodeEmission')
    cd, mr = dn.nodes.new('ShaderNodeCameraData'), dn.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Max'].default_value = 165
    dn.links.new(cd.outputs['View Z Depth'], mr.inputs['Value'])
    dn.links.new(mr.outputs['Result'], em.inputs['Color'])
    dn.links.new(em.outputs[0], out.inputs[0])
    bpy.context.view_layer.material_override = depth
    sc.cycles.samples = 4
    sc.view_settings.view_transform = 'Raw'
    z = np.asarray(shoot('cave_depth').convert('L'), np.float32) / 255
    z = np.asarray(Image.fromarray((z * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(img.width * 0.004)), np.float32) / 255
    a = np.asarray(img, np.float32) / 255
    hazy = np.array([1.0, 0.56, 0.2], np.float32)
    k = (z ** 1.7)[..., None] * 0.5
    h, w = z.shape
    yy, xx = np.mgrid[0:h, 0:w] / np.array([h, w], np.float32)[:, None, None]
    # the light keeps its colour: what is near white leans to deep gold
    top = a.max(2, keepdims=True)
    burn = np.clip((top - 0.72) / 0.28, 0, 1) * np.clip(1 - 2.2 * np.abs(a[..., :1] - 0.98), 0, 1)
    a = a * (1 - burn * np.array([0.0, 0.2, 0.42], np.float32))
    a = 1 - (1 - a) * (1 - hazy * k)
    look = Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8'))
    look = bloom(look, 0.34, 0.018, 190)
    a = np.asarray(look, np.float32) / 255
    # dark towards the edges, so it is a place seen from the dark
    v = np.clip(1.32 - 1.0 * (((xx - 0.5) / 0.72) ** 2 + ((yy - 0.56) / 0.72) ** 2), 0.12, 1)[..., None]
    a = a * v
    a = np.clip(a, 0, 1) ** np.array([1.02, 1.1, 1.14])
    save(Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')), 'cave', 88)


# ---------------------------------------------------------------- the near pillars
def basalt(at, r, z0, z1, mat, rnd, sides=6, lean=0.0):
    """One column with a broken top, its sides slightly out of true."""
    a0 = rnd.uniform(0, 1)
    ring = [(math.cos(math.tau * (i + a0) / sides) * r * rnd.uniform(0.86, 1.1),
             math.sin(math.tau * (i + a0) / sides) * r * rnd.uniform(0.86, 1.1)) for i in range(sides)]
    levels = [z0]
    while levels[-1] < z1 - r * 1.2:
        levels.append(min(z1, levels[-1] + r * rnd.uniform(1.6, 4.2)))
    levels[-1] = z1
    vs, fs = [], []
    for z in levels:
        s = rnd.uniform(0.93, 1.05)
        dx, dy = rnd.uniform(-0.05, 0.05) * r, rnd.uniform(-0.05, 0.05) * r
        tilt = rnd.uniform(-0.3, 0.3) * r if z in (z0, z1) else 0
        vs += [(at[0] + x * s + dx + lean * z, at[1] + y * s + dy, z + tilt * x / r) for x, y in ring]
    for i in range(len(levels) - 1):
        for k in range(sides):
            j = (k + 1) % sides
            fs.append((i * sides + k, i * sides + j, (i + 1) * sides + j, (i + 1) * sides + k))
    t = (len(levels) - 1) * sides
    fs += [tuple(range(sides - 1, -1, -1)), tuple(range(t, t + sides))]
    o = mesh('col', vs, fs, mat)
    b = o.modifiers.new('b', 'BEVEL')
    b.width, b.segments = r * 0.07, 2
    return o


def pillars():
    """Two bundles of obsidian columns and the broken arch between them, seen from inside the dark."""
    H = 12.8
    rig.reset(view=H, tilt=2)
    sc = scene_of(CW, CH, 40)
    for o in list(sc.collection.objects):
        if o.type == 'LIGHT':
            bpy.data.objects.remove(o)
    sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.2
    rnd = random.Random(21)
    mats = [obsidian('ob%d' % i, 1.0, 0.5, 0.014, 4.2, rough=r) for i, r in enumerate((0.1, 0.18, 0.26))]
    tops = []
    for s in (-1, 1):
        # thick at the foot and at the head, waisted between them, standing at the picture's edge
        for i in range(26):
            d = rnd.random()
            x = s * (4.4 - 2.0 * d + rnd.uniform(-0.1, 0.1))
            y = 0.9 - 1.9 * d + rnd.uniform(-0.5, 0.5)
            foot = -7.2
            top = 7.2 if d < 0.42 else -7.2 + (1.05 - d) * rnd.uniform(6, 13)
            if d >= 0.42 and rnd.random() < 0.45:
                foot, top = 7.2 - (1.1 - d) * rnd.uniform(5, 11), 7.3
            if foot < -7 and top < 5 and abs(x) < 4.1:
                tops.append((x, y, top))
            basalt((x, y), rnd.uniform(0.34, 0.56), foot, top, mats[rnd.randrange(3)], rnd, rnd.choice((5, 6, 6)))
        # steps of broken columns at the foot
        for i in range(9):
            x = s * (4.2 - rnd.uniform(0.6, 2.5))
            basalt((x, rnd.uniform(-1.6, 0)), rnd.uniform(0.3, 0.5), -7.2, -6.4 + (abs(x) - 1.6) * rnd.uniform(0.5, 1.3), mats[rnd.randrange(3)], rnd)
    # the arch hangs from above
    for i in range(34):
        x = -4.4 + 8.8 * i / 33 + rnd.uniform(-0.12, 0.12)
        low = 6.1 - 0.13 * x * x + rnd.uniform(-0.55, 0.45) if abs(x) > 0.2 else 5.4
        low = min(5.9, low)
        basalt((x, rnd.uniform(-1.2, 0.9)), rnd.uniform(0.3, 0.52), low, 7.4, mats[rnd.randrange(3)], rnd)
    # gems grown on the broken tops catch the river's light
    grown = [crystal_mesh('pc%d' % i, rig.material('p%d' % i, c, metal=0.35, rough=0.08, coat=0.7, emit=c, emit_strength=0.35)) for i, c in enumerate(HUES)]
    for n, (x, y, z) in enumerate(tops):
        for j in range(rnd.randrange(3, 6)):
            stand(grown[(n * 3 + (j == 1)) % 8], (x + rnd.uniform(-0.16, 0.16), y - 0.2 + rnd.uniform(-0.1, 0.1), z - 0.12),
                  (rnd.uniform(-0.55, 0.55), rnd.uniform(-0.5, 0), 1), rnd.uniform(0.35, 1.0), 1.0)
    # the river below and behind, a cool line from above, and just enough from the front to read the facets
    lamp('AREA', (0, 2.0, -9), 2600, '#FF9A3A', 5, to=(0, 0, 0))
    lamp('AREA', (0, 6, -1), 900, '#FFC070', 4, to=(0, -1, 0))
    lamp('AREA', (-2.5, -8, 5), 900, '#BFE4F2', 7, to=(0, 0, 0))
    lamp('AREA', (0, -9, -6), 420, '#FF9A50', 3, to=(0, 0, 0))
    img = shoot('pillars')
    lit = bloom(img, 0.5, 0.012, 190).convert('RGBA')
    lit.putalpha(img.getchannel('A'))
    save(lit, 'pillars', 88)


# ---------------------------------------------------------------- the gem
TILT = 12.0
VIEW = 2.24
DROP = -0.2  # what the camera looks at, so the gem fills its square
# (radius, height) from the table to the point: eight sides all the way round
STEPS = [(0.46, 0.52), (0.7, 0.4), (0.94, 0.16), (1.0, 0.02), (0.86, -0.2), (0.5, -0.64), (0.0, -1.16)]


def corner(r, z, k, turn=0.0):
    a = -math.pi / 2 + math.tau * k / 8 + turn
    return Vector((math.cos(a) * r, math.sin(a) * r, z))


def hall_light():
    """What black glass mirrors: the hall painted all round it, crisp. Fields of crystals in the eight hues,
    long gleams, the river's glow below and the fall of light behind. Nothing in it is brighter than the paper."""
    W, H = 4096, 2048
    path = os.path.join(SCRATCH, 'hall_light.png')
    rnd = random.Random(31)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    v, u = 1 - yy / H, xx / W  # v 0 below, 1 above; u 0.25 is the side of the eye, 0.75 the far side
    low = np.clip(1 - v / 0.42, 0, 1) ** 1.6
    a = np.zeros((H, W, 3), np.float32) + np.array([10, 6, 6], np.float32)
    a += low[..., None] * np.array([60, 20, 7], np.float32)
    # a slow swell of cool grey over the front, warm below: the large tables are never empty
    swell = np.clip(0.5 + 0.5 * np.sin(u * math.tau * 5 + 3 * v) * np.cos(v * 13 + 1.3 * np.sin(u * math.tau * 2)), 0, 1) ** 2
    a += (swell * np.clip((v - 0.3) * 3, 0, 1))[..., None] * np.array([62, 52, 58], np.float32)
    a += (swell * np.clip((0.42 - v) * 4, 0, 1))[..., None] * np.array([40, 18, 14], np.float32)
    # great soft boxes, each fading to one side, so a facet is never one flat tone
    for bu, bv, ru, rv, col in ((0.12, 0.72, 0.085, 0.16, (168, 134, 104)), (0.4, 0.68, 0.06, 0.2, (96, 130, 160)), (0.28, 0.93, 0.14, 0.05, (170, 146, 116)),
                                (0.75, 0.6, 0.12, 0.2, (150, 62, 16)), (0.95, 0.42, 0.05, 0.16, (170, 54, 24)), (0.55, 0.4, 0.05, 0.16, (110, 50, 130)),
                                (0.25, 0.3, 0.1, 0.1, (92, 40, 20))):
        du, dv = (u - bu + 0.5) % 1 - 0.5, v - bv
        inside = np.clip((1 - np.abs(du) / ru) * 14, 0, 1) * np.clip((1 - np.abs(dv) / rv) * 14, 0, 1)
        a += (inside * (0.3 + 0.7 * np.clip(0.5 + du / ru * 0.5, 0, 1)))[..., None] * np.array(col, np.float32)
    img = Image.fromarray(np.clip(a, 0, 255).astype('uint8'))
    d = ImageDraw.Draw(img)
    for i in range(46):
        u0, v0 = rnd.random(), rnd.betavariate(1.6, 1.9)
        k = int(u0 * 16) % 8
        wide = 1 / max(0.25, math.sin(math.pi * v0))
        for j in range(rnd.randrange(4, 10)):
            c = [int(HUES[(k + rnd.choice((0, 0, 0, 1, 7))) % 8][q:q + 2], 16) for q in (1, 3, 5)]
            x, y = u0 * W + rnd.gauss(0, 80) * wide, (1 - v0) * H + rnd.gauss(0, 60)
            t, long, w = rnd.uniform(0, math.tau), rnd.uniform(70, 230), rnd.uniform(18, 46)
            ax, ay = math.cos(t), math.sin(t)
            at = lambda f, g: (x + (ax * f - ay * g) * wide, y + ay * f + ax * g)
            tone = rnd.uniform(0.55, 1)
            for poly, m in ((((0, -w), (long * 0.7, -w), (long, 0), (0, 0)), 0.95), (((0, 0), (long, 0), (long * 0.7, w), (0, w)), 0.42)):
                d.polygon([at(*q) for q in poly], fill=tuple(int(q * m * tone) for q in c))
            d.line([at(0, -w), at(long * 0.7, -w), at(long, 0)], fill=tuple(int(min(255, q * 0.5 + 130) * tone) for q in c), width=5)
    # clean gleams
    for u0, v0, lean, long, w, c in ((0.1, 0.62, 0.35, 620, 26, '#FFF1D6'), (0.13, 0.6, 0.35, 560, 9, '#FFE3B4'), (0.42, 0.66, -0.3, 560, 18, '#E2F2FF'),
                                     (0.3, 0.84, 1.45, 900, 15, '#FFF1D6'), (0.22, 0.2, 1.2, 700, 13, '#FFC67A'), (0.33, 0.33, -0.7, 500, 11, '#FFC67A'),
                                     (0.62, 0.55, 0.1, 700, 22, '#FFD08A'), (0.88, 0.58, -0.1, 700, 22, '#FFD08A'), (0.02, 0.36, 0.2, 520, 14, '#FF9A5A'), (0.5, 0.3, -0.2, 520, 14, '#FF9A5A')):
        x, y = u0 * W, (1 - v0) * H
        dx, dy = math.sin(lean) * long / 2, math.cos(lean) * long / 2
        d.polygon([(x - dx - w, y + dy), (x - dx + w, y + dy), (x + dx + w, y - dy), (x + dx - w, y - dy)], fill=c)
    img.save(path)
    return path


def gem_scene(px):
    rig.reset(view=VIEW, tilt=TILT)
    sc = scene_of(px, px, 40)
    if QUICK:
        sc.render.resolution_x = sc.render.resolution_y = min(px, 420)
    for o in list(sc.collection.objects):
        if o.type == 'LIGHT':
            bpy.data.objects.remove(o)
    cam = sc.camera
    cam.location.z += DROP
    m = rig.material('glass', '#040202', metal=0.0, rough=0.02, coat=0.0)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    p.inputs['IOR'].default_value = 2.6
    # every plate is cut into small facets. They live in the normals only: the plates stay plane, so the
    # outline and the polygons the game opens it along are exact
    at = nt.nodes.new('ShaderNodeAttribute')
    at.attribute_name = 'cut'
    turn = nt.nodes.new('ShaderNodeVectorTransform')
    turn.vector_type, turn.convert_from, turn.convert_to = 'NORMAL', 'OBJECT', 'WORLD'
    nt.links.new(at.outputs['Vector'], turn.inputs[0])
    nt.links.new(turn.outputs[0], p.inputs['Normal'])

    vs, fs, tilts, hair = [], [], [], []
    rnd = random.Random(5)

    def facet(pts, mid, nrm, tilt, bulge):
        first = len(vs)
        vs.extend(tuple(q) for q in pts)
        fs.append(tuple(range(first, first + len(pts))))
        own = sum(pts, Vector()) / len(pts)
        lean = (own - mid) * tilt + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * 0.09
        for q in pts:
            t = nrm + lean + (q - own) * bulge
            tilts.append(t.normalized())

    def cut(pts, tilt=0.9):
        """One plate as a jeweller cuts it: a table in the middle, stars on its sides, kites to the corners."""
        n = len(pts)
        mid = sum(pts, Vector()) / n
        nrm = (pts[1] - pts[0]).cross(pts[-1] - pts[0]).normalized()
        if nrm.dot(mid - Vector((0, 0, -0.2))) < 0:
            nrm = -nrm
        half = [(pts[i] + pts[(i + 1) % n]) / 2 for i in range(n)]
        inner = [mid + (q - mid) * 0.54 for q in pts]
        for i in range(n):
            j = (i + 1) % n
            facet([half[i], inner[j], inner[i]], mid, nrm, tilt, 0.24)
            facet([pts[i], half[i], inner[i]], mid, nrm, tilt * 1.15, 0.24)
            facet([half[i], pts[j], inner[j]], mid, nrm, tilt * 1.15, 0.24)
            hair.extend([(pts[i], inner[i]), (half[i], inner[i]), (half[i], inner[j]), (inner[i], inner[j])])
        facet(inner, mid, nrm, 0, 0.6)

    n = len(STEPS) - 1
    for k in range(8):
        for i in range(n - 1):
            (r0, z0), (r1, z1) = STEPS[i], STEPS[i + 1]
            quad = [corner(r0, z0, k), corner(r1, z1, k), corner(r1, z1, k + 1), corner(r0, z0, k + 1)]
            cut(quad, 1.5 if i in (2, 3) else 1.05)
        cut([corner(*STEPS[n - 1], k), corner(0, STEPS[n][1], k), corner(*STEPS[n - 1], k + 1)], 0.8)
    cut([corner(*STEPS[0], k) for k in range(8)], 0.35)
    gem = mesh('gem', vs, fs, m)
    layer = gem.data.attributes.new('cut', 'FLOAT_VECTOR', 'CORNER')
    for i, t in enumerate(tilts):
        layer.data[i].vector = t
    # living gold runs along the eight edges and round the girdle, a hair of light along every facet
    gold = rig.material('vein', '#FFC24A', metal=1.0, rough=0.25, emit='#FFB040', emit_strength=0.75)
    thread = rig.material('thread', '#6A4A30', metal=1.0, rough=0.3, emit='#FF9A4A', emit_strength=0.10)

    def wire(points, r_, closed=False, mat=gold):
        cu = bpy.data.curves.new('w', 'CURVE')
        cu.dimensions, cu.bevel_depth, cu.bevel_resolution = '3D', r_, 2
        sp = cu.splines.new('POLY')
        sp.points.add(len(points) - 1)
        for q, v in zip(sp.points, points):
            q.co = (*v, 1)
        sp.use_cyclic_u = closed
        cu.materials.append(mat)
        o = bpy.data.objects.new('w', cu)
        sc.collection.objects.link(o)
        o.parent = gem

    for k in range(8):
        wire([corner(r_, z, k) for r_, z in STEPS], 0.0078)
    wire([corner(*STEPS[0], k) for k in range(8)], 0.009, True)
    wire([corner(*STEPS[2], k) for k in range(8)], 0.006, True)
    wire([corner(*STEPS[4], k) for k in range(8)], 0.006, True)
    if px > 300:
        for q, w_ in hair:
            wire([q, w_], 0.0011, False, thread)
    nodes, links = sc.world.node_tree.nodes, sc.world.node_tree.links
    bg = nodes['Background']
    for l in list(links):
        if l.to_node == bg:
            links.remove(l)
    env = nodes.new('ShaderNodeTexEnvironment')
    env.image = bpy.data.images.load(hall_light())
    links.new(env.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 2.1
    return sc, gem


FRAMES = 25


def gem():
    """25 frames of one eighth of a turn; the last is the picture gem1 shows large."""
    sc, g = gem_scene(204)
    frames = range(0, FRAMES, 8) if QUICK else range(FRAMES)
    tiles = []
    for i in frames:
        name = 'gem_%02d' % i
        path = os.path.join(SCRATCH, name + ('_q' if QUICK else '') + '.png')
        if not os.path.exists(path) or QUICK:
            g.rotation_euler[2] = -math.tau / 8 * (1 - i / (FRAMES - 1))
            shoot(name)
        tiles.append(Image.open(path).convert('RGBA'))
    sheet = Image.new('RGBA', (1024, 1024))
    for i, t in enumerate(tiles):
        sheet.paste(t, (i % 5 * 204, i // 5 * 204))
    save(sheet, 'gem', 84)


def gem1():
    sc, _ = gem_scene(960)
    sc.cycles.samples = 16 if QUICK else 48
    img = shoot('gem1')
    lit = bloom(img, 0.22, 0.012, 205).convert('RGBA')  # the gold and the gleams breathe a little
    lit.putalpha(img.getchannel('A'))
    save(lit, 'gem1', 84)


# ---------------------------------------------------------------- the frame of the skin
CELL = 256


def seats():
    """The nine splinters of the ring as src/vault/scenes/_shards.ts sets them (seat() there), each about the middle of its box."""
    def hsh(n):
        q = math.sin(n * 127.1 + 311.7) * 43758.5453
        return q - math.floor(q)
    out = []
    for n in range(9):
        mid = -math.pi / 2 + n / 9 * math.tau
        a0, a1 = mid - math.pi / 9 + 0.02, mid + math.pi / 9 - 0.02
        point = 204 if n == 0 else 160 if n in (4, 5) else 158 + 8 * hsh(n * 3.7) if n % 2 else 184
        tip = mid + (0 if n == 0 else (hsh(n * 9.1) - 0.5) * 0.2)
        p = [(math.cos(a) * r, math.sin(a) * r) for a, r in ((a0, 112), (a0 + 0.03, 140), (tip, point), (a1 - 0.03, 137), (a1, 112), (mid, 106))]
        # in the middle of its cell by its box, as the game cuts it out
        cx, cy = ((max(q[k] for q in p) + min(q[k] for q in p)) / 2 for k in (0, 1))
        out.append([(x - cx, y - cy) for x, y in p])
    return out


def inset(poly, d):
    """The polygon (y down, clockwise on the screen) with every side moved inward by d."""
    n = len(poly)
    out = []
    for i in range(n):
        (ax, ay), (bx, by), (cx, cy) = poly[i - 1], poly[i], poly[(i + 1) % n]
        e0, e1 = Vector((bx - ax, by - ay)).normalized(), Vector((cx - bx, cy - by)).normalized()
        n0, n1 = Vector((-e0.y, e0.x)), Vector((-e1.y, e1.x))
        m = n0 + n1
        k = d / max(0.35, m.dot(n0) / m.length) / m.length
        out.append((bx + m.x * k, by + m.y * k))
    return out


def frame():
    """Nine splinters of obsidian, cut like stones and set in gold: three by three cells of 128 design px."""
    span = 3 * 128
    rig.reset(view=span / 40, tilt=0)
    sc = scene_of(CELL * 3, CELL * 3, 40)
    if QUICK:
        sc.render.resolution_x = sc.render.resolution_y = CELL * 3
    for o in list(sc.collection.objects):
        if o.type == 'LIGHT':
            bpy.data.objects.remove(o)
    cam = sc.camera
    cam.location, cam.rotation_euler = (0, 0, 20), (0, 0, 0)
    glass = rig.material('glass', '#040202', rough=0.03)
    g = glass.node_tree
    p = g.nodes['Principled BSDF']
    p.inputs['IOR'].default_value = 2.3
    # shells in the glass: its reflections bend
    tc, no, bu = g.nodes.new('ShaderNodeTexCoord'), g.nodes.new('ShaderNodeTexNoise'), g.nodes.new('ShaderNodeBump')
    no.inputs['Scale'].default_value, no.inputs['Detail'].default_value = 0.9, 1
    bu.inputs['Strength'].default_value, bu.inputs['Distance'].default_value = 0.35, 0.5
    g.links.new(tc.outputs['Object'], no.inputs['Vector'])
    g.links.new(no.outputs['Fac'], bu.inputs['Height'])
    g.links.new(bu.outputs['Normal'], p.inputs['Normal'])
    gold = rig.material('gold', '#FFBE45', metal=1.0, rough=0.24, emit='#D87A16', emit_strength=0.3)
    dark = rig.material('groove', '#040100', rough=0.8)
    rnd = random.Random(3)

    for n, poly in enumerate(seats()):
        ox, oy = (n % 3 - 1) * 128, (1 - n // 3) * 128
        put = lambda ring, z: [((ox + x) / 40, (oy - y) / 40, z / 40) for x, y in ring]
        def shell(levels, mat, cap=True, name='s'):
            vs, fs = [], []
            for ring, z in levels:
                vs += put(ring, z)
            for i in range(len(levels) - 1):
                for k in range(6):
                    j = (k + 1) % 6
                    fs.append((i * 6 + k, (i + 1) * 6 + k, (i + 1) * 6 + j, i * 6 + j))
            if cap:
                t = (len(levels) - 1) * 6
                fs.append(tuple(range(t, t + 6)))
            o = mesh(name, vs, fs, mat)
            bpy.context.view_layer.objects.active = o
            o.select_set(True)
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.mesh.normals_make_consistent(inside=False)
            bpy.ops.object.mode_set(mode='OBJECT')
            o.select_set(False)
            return o
        # the setting: a rounded band of gold with a bead inside, then a dark groove, then the stone
        band = shell([(inset(poly, -0.6), -6), (inset(poly, -0.6), 2), (inset(poly, 0.7), 4.2), (inset(poly, 2.4), 5.0), (inset(poly, 3.7), 4.2), (inset(poly, 4.3), 1.0), (inset(poly, 4.35), -2)], gold, False, 'band')
        b = band.modifiers.new('b', 'BEVEL')
        b.width, b.segments = 0.018, 3
        shell([(inset(poly, 4.2), 0.4), (inset(poly, 7), -0.4)], dark)
        # the stone: steep slopes, a waist, and a table that is not quite level
        outer, waist, table = inset(poly, 5.4), inset(poly, 11.5), inset(poly, 18.5)
        vs = put(outer, 1.0) + put(waist, 7.5) + put(table, 11)
        tilt = (rnd.uniform(-0.05, 0.05), rnd.uniform(-0.05, 0.05))
        cx = sum(v[0] for v in vs[12:]) / 6
        cy = sum(v[1] for v in vs[12:]) / 6
        vs = vs[:12] + [(x, y, z + (x - cx) * tilt[0] + (y - cy) * tilt[1]) for x, y, z in vs[12:]]
        fs = []
        for k in range(6):
            j = (k + 1) % 6
            fs += [(k, j, 6 + k), (j, 6 + j, 6 + k), (6 + k, 6 + j, 12 + j), (6 + k, 12 + j, 12 + k)]
        # the table is broken once across: two planes meet in a ridge
        r_ = rnd.choice((0, 1, 2))
        vs[12 + r_] = (*vs[12 + r_][:2], vs[12 + r_][2] + 0.05)
        vs[12 + r_ + 3] = (*vs[12 + r_ + 3][:2], vs[12 + r_ + 3][2] + 0.05)
        ring = [12 + (r_ + q) % 6 for q in range(6)]
        fs += [tuple(ring[:4]), (ring[3], ring[4], ring[5], ring[0])]
        o = mesh('stone', vs, fs, glass)
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode='OBJECT')
        o.select_set(False)
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments, b.limit_method, b.angle_limit = 0.012, 2, 'ANGLE', math.radians(4)
        # claws of gold on the points
        for x, y in (inset(poly, 3.4)[2], inset(poly, 2.8)[0], inset(poly, 2.8)[4]):
            bpy.ops.mesh.primitive_uv_sphere_add(radius=0.085, location=((ox + x) / 40, (oy - y) / 40, 0.12), segments=20, ring_count=12)
            bpy.context.object.data.materials.append(gold)
            bpy.context.object.data.shade_smooth()

    # the room they mirror, straight above them: warm key upper left, cool rim on the right, the eight hues low all round
    W, H = 2048, 1024
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    th = math.pi * yy / H  # 0 above
    ph = (xx / W - 0.5) * math.tau
    d = np.stack([np.sin(th) * np.cos(ph), -np.sin(th) * np.sin(ph), np.cos(th)], -1)
    a = np.zeros((H, W, 3), np.float32) + np.array([7, 5, 6], np.float32)

    def patch(at, half, col, soft=0.03):
        at = np.array(at, np.float32) / np.linalg.norm(at)
        ang = np.arccos(np.clip(d @ at, -1, 1))
        return np.clip((half - ang) / soft, 0, 1)[..., None] * np.array(col, np.float32)
    hue = [np.array([int(c[q:q + 2], 16) for q in (1, 3, 5)], np.float32) for c in HUES]
    for i, c in enumerate(hue):
        t = math.tau * i / 8 + 0.3
        a += patch((math.cos(t), math.sin(t), 0.62), 0.24, c * 0.5, 0.16)
    a += patch((-0.62, 0.72, 0.75), 0.30, (250, 226, 190), 0.06)
    a += patch((-0.2, 0.28, 0.95), 0.085, (190, 172, 150), 0.10)
    a += patch((0.16, -0.12, 0.98), 0.1, (70, 52, 60), 0.12)
    a += patch((0.85, 0.35, 0.8), 0.16, (150, 200, 240), 0.05)
    a += patch((0.3, -0.9, 0.55), 0.3, (170, 74, 22), 0.2)
    # a window bar across the key light, so its picture in the glass is a picture
    a[(np.abs(d[..., 0] * 0.75 + d[..., 1] * 0.66 - 0.02) < 0.012) & (d[..., 2] > 0.2)] *= 0.3
    path = os.path.join(SCRATCH, 'frame_light.png')
    Image.fromarray(np.clip(a, 0, 255).astype('uint8')).save(path)
    nodes, links = sc.world.node_tree.nodes, sc.world.node_tree.links
    bg = nodes['Background']
    for l in list(links):
        if l.to_node == bg:
            links.remove(l)
    env = nodes.new('ShaderNodeTexEnvironment')
    env.image = bpy.data.images.load(path)
    links.new(env.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 2.1
    lamp('AREA', (-9, 9, 9), 5200, '#FFE8C8', 4, to=(0, 0, 0))
    lamp('AREA', (5, -9, 6), 1700, '#FFB04A', 1.6, to=(0, 0, 0))
    img = shoot('frame')
    lit = bloom(img, 0.25, 0.006, 215).convert('RGBA')
    lit.putalpha(img.getchannel('A'))
    save(lit, 'frame', 86)


# ---------------------------------------------------------------- the light inside, plate by plate
def foot():
    """What the skin stands on: a mass of broken obsidian, cut level, gold melted into its rim and its cracks.
    One sheet of 480 by 720 for 240 by 360 design px: the stone above, and below it only the light in its veins, for the
    game to let breathe. The middle of the level top lies at (240, 208) of the upper half (src/vault/scenes/stage.ts)."""
    rig.reset(view=6, tilt=13)
    sc = scene_of(480, 360, 48)
    top = 1.05
    # the middle of the top is 28 px under the middle of the picture
    sc.camera.data.shift_y = 0
    a = math.radians(13)
    drop = 28 / 80 + top * math.cos(a)
    sc.camera.location = Vector(sc.camera.location) + Vector((0, math.sin(a), math.cos(a))) * drop
    for o in sc.collection.objects:  # black glass mirrors every lamp: they stay low
        if o.type == 'LIGHT':
            o.data.energy *= 0.3
    rnd = random.Random(11)
    black = obsidian('mass', scale=0.62, width=0.026, glow=6, rough=0.13, base='#060304')
    edge = obsidian('splinter', vein=0.7, scale=0.7, width=0.016, rough=0.1, base='#0A0508')
    for m in (black, edge):
        nodes = m.node_tree.nodes
        nodes['Principled BSDF'].inputs['Coat Weight'].default_value = 0.35
        for q in nodes:
            if q.type == 'BUMP':
                q.inputs['Strength'].default_value = 0.14
            elif q.type == 'MAP_RANGE' and abs(q.inputs['From Min'].default_value - 0.5) < 1e-6:
                q.inputs['From Min'].default_value, q.inputs['From Max'].default_value = 0.42, 0.46
    sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value *= 0.2
    gold = rig.material('gold', '#FFBE45', metal=1.0, rough=0.2, emit='#D87A16', emit_strength=0.25)
    n = 11
    turn = [(i + rnd.uniform(-0.22, 0.22)) / n * math.tau for i in range(n)]
    cut = [rnd.uniform(0.9, 1.06) for _ in range(n)]

    def ring(r, z, wild=0.0):
        return [(math.cos(t) * r * c, math.sin(t) * r * c, z + rnd.uniform(-wild, wild)) for t, c in zip(turn, cut)]
    rings = [ring(2.0, -0.3), ring(2.2, 0.16, 0.14), ring(2.04, 0.62, 0.16), ring(1.86, top - 0.09), ring(1.80, top)]
    # every second corner juts out: broad faces that meet in edges, each with its own light
    for k in range(0, n, 2):
        for q, by in ((1, 1.12), (2, 1.09)):
            x, y, z = rings[q][k]
            rings[q][k] = (x * by, y * by, z)
    # nothing under the ground is seen
    hold = bpy.data.materials.new('hold')
    hold.use_nodes = True
    out = hold.node_tree.nodes.new('ShaderNodeHoldout')
    hold.node_tree.links.new(out.outputs[0], hold.node_tree.nodes['Material Output'].inputs['Surface'])
    ground = [(math.cos(i / 48 * math.tau) * 9, math.sin(i / 48 * math.tau) * 9, 0) for i in range(48)]
    mesh('ground', ground, [tuple(range(48))], hold)
    vs = [v for r in rings for v in r]
    fs = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(4) for k in range(n)]
    fs.append(tuple(range(4 * n, 5 * n)))
    o = mesh('mass', vs, fs, black)
    b = o.modifiers.new('b', 'BEVEL')
    b.width, b.segments = 0.03, 2
    # the level top: a gold line set in along the edge, and a round one where the skin stands
    def wire(points, r):
        cu = bpy.data.curves.new('wire', 'CURVE')
        cu.dimensions, cu.bevel_depth, cu.bevel_resolution = '3D', r, 4
        sp = cu.splines.new('POLY')
        sp.points.add(len(points) - 1)
        for q, v in zip(sp.points, points):
            q.co = (*v, 1)
        sp.use_cyclic_u = True
        cu.materials.append(gold)
        w = bpy.data.objects.new('wire', cu)
        bpy.context.scene.collection.objects.link(w)
    wire([(x, y, top - 0.035) for x, y, _ in ring(1.85, top)], 0.052)
    wire([(math.cos(i / 48 * math.tau) * 0.92, math.sin(i / 48 * math.tau) * 0.92, top + 0.005) for i in range(48)], 0.024)
    # splinters stand all round its foot, leaning out; behind they rise over it like a crown
    shapes = [crystal_mesh('sp%d' % i, edge, sides, tip) for i, (sides, tip) in enumerate(((5, 0.45), (6, 0.36), (4, 0.6)))]
    for k in range(26):
        t = (k + rnd.uniform(-0.35, 0.35)) / 26 * math.tau
        back = max(0.0, math.sin(t))
        side = abs(math.cos(t))
        big = k % 2 == 0
        high = (rnd.uniform(0.85, 1.05) if big else rnd.uniform(0.5, 0.7)) + (0.35 + 1.25 * back ** 0.6) * side * (1 if big else 0.55)
        lean = rnd.uniform(0.22, 0.42) + 0.3 * side
        r = 2.02 if big else 2.2
        stand(shapes[rnd.randrange(3)], (math.cos(t) * r, math.sin(t) * r, -0.3), (math.cos(t) * lean, math.sin(t) * lean, 1), high, rnd.uniform(1.7, 2.3) / high ** 0.7, rnd.random())
    # a few points of the setting: gold claws hold the top
    for k in (1, 3, 5, 7, 9):
        t = turn[k]
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.1, location=(math.cos(t) * 1.84 * cut[k], math.sin(t) * 1.84 * cut[k], top - 0.02), segments=20, ring_count=12)
        bpy.context.object.data.materials.append(gold)
        bpy.context.object.data.shade_smooth()
    lamp('AREA', (-5, -4, 5), 420, '#FFE2B8', 1.4, to=(0, 0, 0.8))
    lamp('AREA', (6, 1.5, 3), 150, '#8CC8FF', 2.2, to=(0, 0, 0.6))
    lamp('AREA', (-3, 5, 3), 520, '#C78CFF', 1.2, to=(0, 0, 0.8))
    lamp('AREA', (0, -6, 0.4), 120, '#FF8A2B', 3, to=(0, 0, 0.5))
    img = shoot('foot')
    # the same again with every lamp out: what is left is the light in the veins
    for o in list(sc.collection.objects):
        if o.type == 'LIGHT':
            bpy.data.objects.remove(o)
    sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0
    p = gold.node_tree.nodes['Principled BSDF']
    p.inputs['Emission Strength'].default_value = 0
    fire = shoot('foot_fire').convert('RGB')
    glow = ImageChops.add(fire, ImageChops.add(fire.filter(ImageFilter.GaussianBlur(3)), fire.filter(ImageFilter.GaussianBlur(10))))
    lit = ImageChops.screen(img.convert('RGB'), fire.filter(ImageFilter.GaussianBlur(4)).point(lambda v: v // 3)).convert('RGBA')
    lit.putalpha(img.getchannel('A'))
    ink = Image.new('RGBA', img.size, (26, 10, 5, 0))
    ink.putalpha(img.getchannel('A').filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(0.7)))
    ink.alpha_composite(lit)
    arr = np.asarray(glow).astype(np.float32)
    strong = arr.max(-1)
    light = np.dstack([np.clip(arr / np.maximum(strong, 1)[..., None] * 255, 0, 255), strong]).astype('uint8')
    w, h = img.size
    sheet = Image.new('RGBA', (w, h * 2))
    sheet.paste(ink, (0, 0))
    sheet.paste(Image.fromarray(light, 'RGBA'), (0, h))
    save(sheet, 'foot', 84)


def flat(p):
    """A point of the gem in the square of its picture, 0 to 1, y down."""
    t = math.radians(TILT)
    x = p.x / VIEW
    up = ((p.z - DROP) * math.cos(t) + p.y * math.sin(t)) / VIEW
    return (0.5 + x, 0.5 - up)


# the camera looks at z = 0 from a raised place; DROP moved it straight down with the camera
def plates():
    """The eight plates that open, in opening order: from the left round over the crown, then below."""
    out = []
    crown, keel = STEPS[:4], STEPS[3:]
    for band, sectors in ((crown, (6, 7, 0, 1)), (keel, (1, 0, 7, 6))):
        for k in sectors:
            left = [corner(r, z, k) for r, z in band]
            right = [corner(r, z, k + 1) for r, z in band]
            if band is keel:
                right = right[:-1]
            out.append([flat(v) for v in left] + [flat(v) for v in reversed(right)])
    return out


def facets():
    """White fire behind each plate: a crystal lattice, brightest towards the heart. Tinted by the game."""
    rng = np.random.default_rng(5)
    S = 256
    sheet = np.zeros((512, 1024), np.float32)
    boxes = []
    polys = plates()
    heart = np.array([0.5, 0.47])
    for i, poly in enumerate(polys):
        xs, ys = [p[0] for p in poly], [p[1] for p in poly]
        side = max(max(xs) - min(xs), max(ys) - min(ys)) * 1.1
        cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
        x0, y0 = cx - side / 2, cy - side / 2
        boxes.append((x0, y0, side))
        yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) / S
        gx, gy = x0 + xx * side, y0 + yy * side
        d = np.hypot(gx - heart[0], gy - heart[1])
        # two lattices of shards, each shard with its own brightness and a bright rim
        val = np.zeros((S, S), np.float32)
        for cells, amount in ((0.075, 0.62), (0.032, 0.38)):
            pts = rng.uniform([x0 - 0.1, y0 - 0.1], [x0 + side + 0.1, y0 + side + 0.1], (int((side + 0.2) ** 2 / cells ** 2), 2))
            tone = rng.uniform(0.25, 1, len(pts))
            dist = np.stack([np.hypot((gx - q[0]) * 1.25, gy - q[1]) for q in pts])
            near = np.argpartition(dist, 1, axis=0)[:2]
            d0 = np.take_along_axis(dist, near[:1], 0)[0]
            d1 = np.take_along_axis(dist, near[1:2], 0)[0]
            first = np.where(d0 < d1, near[0], near[1])
            edge = np.clip(1 - np.abs(d1 - d0) / (cells * 0.09), 0, 1)
            val += amount * np.clip(tone[first] * 0.8 + edge * 0.45, 0, 1)
        fall = np.clip(1.25 - d * 1.7, 0.3, 1.1)
        val = np.clip(val * fall + np.clip(0.42 - d * 1.5, 0, 1), 0, 1)
        mask = Image.new('L', (S * 2, S * 2))
        ImageDraw.Draw(mask).polygon([((px - x0) / side * S * 2, (py - y0) / side * S * 2) for px, py in poly], fill=255)
        mask = np.asarray(mask.resize((S, S), Image.LANCZOS), np.float32) / 255
        sheet[i // 4 * S:(i // 4 + 1) * S, i % 4 * S:(i % 4 + 1) * S] = val * mask
    a = (np.clip(sheet, 0, 1) * 255).astype('uint8')
    img = Image.merge('RGBA', [Image.new('L', (1024, 512), 255)] * 3 + [Image.fromarray(a)])
    save(img, 'facets', 80)
    if not QUICK:
        num = lambda v: ('%.4f' % v).rstrip('0').rstrip('.')
        rows = ',\n'.join('  { at: [%s], poly: [%s] }' % (', '.join(num(v) for v in b),
                          ', '.join(num(v) for p in poly for v in p)) for b, poly in zip(boxes, polys))
        with open(META, 'w') as f:
            f.write('/** Written by art/scene_primordial.py: the eight plates of the gem in the square of its picture, 0 to 1. `at`: x, y and side of its cell of light. */\n'
                    'export const PLATES: ReadonlyArray<{ at: readonly [number, number, number]; poly: readonly number[] }> = [\n' + rows + ',\n];\n')


# ---------------------------------------------------------------- the vein
def vein():
    """A branching crack of fire that grows from the lower left corner. White; the game gives it its colour."""
    rnd = random.Random(12)
    S = 1024
    core, wide = Image.new('L', (S, S)), Image.new('L', (S, S))
    dc, dw = ImageDraw.Draw(core), ImageDraw.Draw(wide)

    def grow(x, y, a, width, length, level):
        home = a
        step = 26
        for i in range(int(length / step)):
            k = 1 - i * step / length
            a = home + (a - home) * 0.55 + rnd.uniform(-0.62, 0.62)
            nx, ny = x + math.cos(a) * step, y + math.sin(a) * step
            if not (24 < nx < S - 24 and 24 < ny < S - 24):
                return
            w = max(1.6, width * (0.3 + 0.7 * k) * rnd.uniform(0.7, 1.25))
            dc.line((x, y, nx, ny), fill=255, width=int(round(w)))
            dc.ellipse((nx - w / 2, ny - w / 2, nx + w / 2, ny + w / 2), fill=255)
            dw.line((x, y, nx, ny), fill=int(110 + 120 * k), width=int(w * 3.4))
            x, y = nx, ny
            if level < 3 and rnd.random() < (0.34, 0.26, 0.14)[level]:
                side = rnd.choice((-1, 1))
                grow(x, y, home + side * rnd.uniform(0.55, 1.05), w * 0.62, length * k * rnd.uniform(0.35, 0.6), level + 1)

    grow(28, S - 28, -math.pi / 4, 15, S * 1.3, 0)
    grow(28, S - 28, -math.pi / 2 + 0.16, 10, S * 0.78, 1)
    grow(28, S - 28, -0.16, 10, S * 0.78, 1)
    glow = wide.filter(ImageFilter.GaussianBlur(17)).point(lambda v: int(v * 0.62))
    a = ImageChops.lighter(core.filter(ImageFilter.GaussianBlur(1.1)), glow).resize((512, 512), Image.LANCZOS)
    save(Image.merge('RGBA', [Image.new('L', a.size, 255)] * 3 + [a]), 'vein', 80)


if __name__ == '__main__':
    for job in [a for a in sys.argv[1:] if a not in ('quick', 'keep')]:
        globals()[job]()
