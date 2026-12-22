"""3D art for the opening cinematic and title screen: src/assets/intro/*.webp.

    logo-a, logo-b   the two words of the logo on one shared canvas (bevelled gold and crystal)
    geode            the giant geode; also writes veins, its glow alone on black (drawn additively)
    half             one split half showing the agate rim and crystal cavity (mirrored in game)
    far              the depths of the cavern, soft and hazy
    wall, floor      rock planes with alpha, for parallax
    xtal-*           crystal clusters that light one by one
    chip             a splinter of shell for the burst
    heart            the great crystal that floats out of the split
    fore             an out-of-focus rock for the near plane
    hammer           the Cosmic Breaker, large

    python art/intro.py [name ...]
"""
import math
import os
import random
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
from mathutils import Matrix, Vector  # noqa: E402
from PIL import Image, ImageChops, ImageFilter  # noqa: E402

import rig  # noqa: E402

OUT = os.path.join(rig.ASSETS, 'intro')
FONT = os.path.join(rig.ROOT, 'node_modules', '@fontsource', 'lilita-one', 'files', 'lilita-one-latin-400-normal.woff')


# ====================================================================== helpers
def render_image(w, h, samples=48, transparent=True):
    scene = bpy.context.scene
    scene.cycles.samples = samples
    scene.render.film_transparent = transparent
    scene.render.resolution_x, scene.render.resolution_y = w, h
    with tempfile.TemporaryDirectory() as tmp:
        scene.render.filepath = os.path.join(tmp, 'r.png')
        bpy.ops.render.render(write_still=True)
        return Image.open(scene.render.filepath).convert('RGBA')


def save(img, name, quality=80, alpha_quality=88):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + '.webp')
    img.save(path, 'WEBP', quality=quality, alpha_quality=alpha_quality, method=6)
    print('INTRO', name, img.size, os.path.getsize(path), flush=True)


def keyline(img, px=2.0):
    """The dark outline every sprite in the game wears."""
    k = int(px * 2) | 1
    grown = img.getchannel('A').filter(ImageFilter.MaxFilter(max(3, k))).filter(ImageFilter.GaussianBlur(0.7))
    base = Image.new('RGBA', img.size, (*rig.INK, 0))
    base.putalpha(grown)
    base.alpha_composite(img)
    return base


def bloom(img, amount=0.6, radius=0.02, threshold=185):
    import hammers_lib
    return hammers_lib.bloom(img, amount, radius, threshold)


def obj_from(name, verts, faces, mat, smooth=False):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    mesh.update()
    if mat:
        mesh.materials.append(mat)
    for p in mesh.polygons:
        p.use_smooth = smooth
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def shard(base, direction, length, radius, mat, sides=6, tip=0.34, twist=0.0):
    """A faceted crystal growing from `base` along `direction`."""
    axis = Vector(direction).normalized()
    side = axis.orthogonal().normalized()
    other = axis.cross(side).normalized()
    verts = []
    for k, (at, r) in enumerate(((0.0, 0.82), (1.0 - tip, 1.0))):
        for i in range(sides):
            a = math.tau * i / sides + twist + (0.12 if k else 0)
            verts.append(Vector(base) + axis * (length * at) + (side * math.cos(a) + other * math.sin(a)) * radius * r)
    verts.append(Vector(base) + axis * length)
    faces = []
    for i in range(sides):
        j = (i + 1) % sides
        faces.append((i, j, sides + j, sides + i))
        faces.append((sides + i, sides + j, sides * 2))
    return obj_from('shard', verts, faces, mat)


def point_light(loc, energy, color, radius=0.5):
    light = bpy.data.lights.new('p', 'POINT')
    light.energy, light.color, light.shadow_soft_size = energy, color, radius
    ob = bpy.data.objects.new('p', light)
    ob.location = loc
    bpy.context.scene.collection.objects.link(ob)
    return ob


GEMS = {
    'cyan': ('#18C8FF', '#B6F6FF'),
    'violet': ('#8A34FF', '#D9A8FF'),
    'amber': ('#FF9A12', '#FFE27A'),
    'rose': ('#FF2E8E', '#FFB0D6'),
}


def gems(glow=0.55):
    return {k: (rig.gem(k, a, glow=glow), rig.gem(k + 'p', b, glow=glow * 1.25)) for k, (a, b) in GEMS.items()}


# ====================================================================== logo
def text_object(ch, size, font, offset, extrude, bevel, mat, at, rot):
    curve = bpy.data.curves.new('t', 'FONT')
    curve.body, curve.font, curve.size = ch, font, size
    curve.align_x = 'CENTER'
    curve.offset = offset - bevel
    curve.extrude = extrude
    curve.bevel_depth = bevel
    curve.bevel_resolution = 1  # flat chamfers catch the light like cut facets
    curve.resolution_u = 10
    curve.materials.append(mat)
    ob = bpy.data.objects.new('t', curve)
    ob.location = at
    # stand the glyph up in the XZ plane facing the camera, then tip it along the arch
    ob.rotation_euler = (Matrix.Rotation(rot, 3, 'Y') @ Matrix.Rotation(math.radians(90), 3, 'X')).to_euler()
    bpy.context.scene.collection.objects.link(ob)
    return ob


def face_material(name, stops, z0, z1, metal, rough, facet, cells, coat=0.6, emit=0.1, crack=None):
    """A vertical gradient cut into facets: each voronoi cell tips the normal its own way."""
    m = rig.material(name, stops[0][1], metal=metal, rough=rough, coat=coat)
    nodes, links = m.node_tree.nodes, m.node_tree.links
    p = nodes['Principled BSDF']
    geo = nodes.new('ShaderNodeNewGeometry')
    split = nodes.new('ShaderNodeSeparateXYZ')
    links.new(geo.outputs['Position'], split.inputs[0])
    remap = nodes.new('ShaderNodeMapRange')
    remap.inputs['From Min'].default_value = z0
    remap.inputs['From Max'].default_value = z1
    links.new(split.outputs['Z'], remap.inputs['Value'])

    vor = nodes.new('ShaderNodeTexVoronoi')
    vor.inputs['Scale'].default_value = cells
    flat = nodes.new('ShaderNodeVectorMath')  # facets ignore depth, so they run down the chamfers too
    flat.operation = 'MULTIPLY'
    flat.inputs[1].default_value = (1.0, 0.0, 1.0)
    links.new(geo.outputs['Position'], flat.inputs[0])
    links.new(flat.outputs[0], vor.inputs['Vector'])
    tip = nodes.new('ShaderNodeVectorMath')
    tip.operation = 'SUBTRACT'
    links.new(vor.outputs['Color'], tip.inputs[0])
    tip.inputs[1].default_value = (0.5, 0.5, 0.5)
    amt = nodes.new('ShaderNodeVectorMath')
    amt.operation = 'SCALE'
    amt.inputs['Scale'].default_value = facet
    links.new(tip.outputs[0], amt.inputs[0])
    add = nodes.new('ShaderNodeVectorMath')
    add.operation = 'ADD'
    links.new(geo.outputs['Normal'], add.inputs[0])
    links.new(amt.outputs[0], add.inputs[1])
    nrm = nodes.new('ShaderNodeVectorMath')
    nrm.operation = 'NORMALIZE'
    links.new(add.outputs[0], nrm.inputs[0])
    links.new(nrm.outputs[0], p.inputs['Normal'])

    # the gradient, nudged per cell so neighbouring facets differ in tone
    sep = nodes.new('ShaderNodeSeparateColor')
    links.new(vor.outputs['Color'], sep.inputs[0])
    jitter = nodes.new('ShaderNodeMath')
    jitter.operation = 'MULTIPLY_ADD'
    jitter.inputs[1].default_value = 0.34
    jitter.inputs[2].default_value = -0.17
    links.new(sep.outputs[0], jitter.inputs[0])
    t = nodes.new('ShaderNodeMath')
    t.operation = 'ADD'
    links.new(remap.outputs['Result'], t.inputs[0])
    links.new(jitter.outputs[0], t.inputs[1])
    ramp = nodes.new('ShaderNodeValToRGB')
    els = ramp.color_ramp.elements
    els[0].position, els[0].color = stops[0][0], rig.linear(stops[0][1])
    els[1].position, els[1].color = stops[-1][0], rig.linear(stops[-1][1])
    for pos, c in stops[1:-1]:
        els.new(pos).color = rig.linear(c)
    links.new(t.outputs[0], ramp.inputs['Fac'])
    colour = ramp.outputs['Color']
    links.new(colour, p.inputs['Base Color'])
    links.new(colour, p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = emit

    if crack:
        z_mid, amp, freq, width = crack

        def math_node(op, a, b=None):
            n = nodes.new('ShaderNodeMath')
            n.operation = op
            for i, v in enumerate((a, b)):
                if v is None:
                    continue
                if isinstance(v, (int, float)):
                    n.inputs[i].default_value = v
                else:
                    links.new(v, n.inputs[i])
            return n.outputs[0]

        zig = math_node('PINGPONG', math_node('MULTIPLY', split.outputs['X'], freq), 1.0)
        zig2 = math_node('PINGPONG', math_node('MULTIPLY', split.outputs['X'], freq * 2.7), 1.0)
        line = math_node('ADD', math_node('MULTIPLY', zig, amp), math_node('MULTIPLY', zig2, amp * 0.35))
        line = math_node('ADD', line, math_node('MULTIPLY', split.outputs['X'], 0.035))
        d = math_node('ABSOLUTE', math_node('SUBTRACT', math_node('SUBTRACT', split.outputs['Z'], z_mid - amp * 0.7), line))
        core = math_node('LESS_THAN', d, width)
        lip = math_node('LESS_THAN', d, width * 2.3)
        dark = nodes.new('ShaderNodeMix')
        dark.data_type = 'RGBA'
        links.new(lip, dark.inputs['Factor'])
        links.new(colour, dark.inputs['A'])
        dark.inputs['B'].default_value = rig.linear('#3A1206')
        lit = nodes.new('ShaderNodeMix')
        lit.data_type = 'RGBA'
        links.new(core, lit.inputs['Factor'])
        links.new(dark.outputs['Result'], lit.inputs['A'])
        lit.inputs['B'].default_value = rig.linear('#FFFBE4')
        links.new(lit.outputs['Result'], p.inputs['Base Color'])
        links.new(lit.outputs['Result'], p.inputs['Emission Color'])
        links.new(math_node('ADD', math_node('MULTIPLY', core, 4.0), emit), p.inputs['Emission Strength'])
    return m


def build_word(word, size, font, cx, base_z, arch, face_mat, rim_mat, back_mat):
    probe = []
    for ch in word:
        ob = text_object(ch, size, font, 0.0, 0.0, 0.0, face_mat, (0, 0, 0), 0)
        probe.append(ob)
    bpy.context.view_layer.update()
    widths = [ob.dimensions.x for ob in probe]
    for ob in probe:
        bpy.data.objects.remove(ob)
    gap = size * 0.075
    total = sum(widths) + gap * (len(word) - 1)
    x = cx - total / 2
    for ch, w in zip(word, widths):
        mid = x + w / 2
        x += w + gap
        t = (mid - cx) / (total / 2)
        z = base_z + arch * (0.6 - t * t)
        rot = t * arch / total * 2.2  # letters lean with the arch
        text_object(ch, size, font, size * 0.078, 0.11, 0.016, back_mat, (mid, 0.2, z), rot)
        text_object(ch, size, font, size * 0.04, 0.12, 0.022, rim_mat, (mid, 0.02, z), rot)
        text_object(ch, size, font, 0.0, 0.085, size * 0.036, face_mat, (mid, -0.17, z), rot)


def logo(which):
    scene = rig.reset(view=3.9, tilt=-11.0)
    font = bpy.data.fonts.load(FONT)
    deep = rig.material('deep', '#24104E', metal=0.6, rough=0.3, coat=0.5, emit='#1A0838', emit_strength=0.6)
    gold = rig.material('rim', '#FFC53A', metal=1.0, rough=0.14, coat=0.5, emit='#7A3A00', emit_strength=0.25)
    bronze = rig.material('bronze', '#8A2E12', metal=0.85, rough=0.22, coat=0.5, emit='#3A0E02', emit_strength=0.5)
    cream = rig.material('cream', '#FFF0C0', metal=0.85, rough=0.12, coat=0.6, emit='#7A5A20', emit_strength=0.3)
    geo = gems(0.45)
    rnd = random.Random(3)
    # a soft low light so the chamfers facing down still glow warm
    rig._area((0, -4, -3), 120, (1.0, 0.6, 0.35), 3.0)

    if which == 'a':
        crystal_face = face_material(
            'crystal', [(0.0, '#6A2BE0'), (0.3, '#2E86F0'), (0.58, '#35D8FF'), (0.82, '#B8F6FF'), (1.0, '#FFFFFF')],
            0.14, 0.82, metal=0.55, rough=0.09, facet=0.75, cells=6.5, emit=0.22)
        build_word('GEODE', 0.98, font, 0.0, 0.17, 0.14, crystal_face, gold, deep)
        for x, z, dx, dz, ln, key in (
            (-1.5, 0.3, -0.75, 0.66, 0.5, 'cyan'), (-1.45, 0.24, -1.0, 0.15, 0.36, 'violet'), (-1.42, 0.36, -0.3, 1.0, 0.34, 'violet'),
            (1.5, 0.3, 0.75, 0.66, 0.5, 'violet'), (1.45, 0.24, 1.0, 0.15, 0.36, 'cyan'), (1.42, 0.36, 0.3, 1.0, 0.34, 'cyan'),
        ):
            shard((x, 0.34, z), (dx, -0.1, dz), ln, ln * 0.21, geo[key][rnd.randrange(2)], twist=rnd.random())
    else:
        gold_face = face_material(
            'goldface', [(0.0, '#E8480C'), (0.32, '#FF8A10'), (0.6, '#FFC41C'), (0.84, '#FFE766'), (1.0, '#FFFBD8')],
            -0.82, 0.0, metal=0.72, rough=0.15, facet=0.34, cells=4.2, emit=0.14, crack=(-0.42, 0.13, 4.3, 0.012))
        build_word('CRACK', 1.14, font, 0.0, -0.78, 0.05, gold_face, cream, bronze)
        for x, z, dx, dz, ln, key in (
            (-1.62, -0.6, -0.9, -0.35, 0.44, 'amber'), (-1.6, -0.5, -1.0, 0.4, 0.34, 'rose'), (-1.45, -0.72, -0.35, -1.0, 0.3, 'rose'),
            (1.62, -0.6, 0.9, -0.35, 0.44, 'rose'), (1.6, -0.5, 1.0, 0.4, 0.34, 'amber'), (1.45, -0.72, 0.35, -1.0, 0.3, 'amber'),
        ):
            shard((x, 0.34, z), (dx, -0.1, dz), ln, ln * 0.21, geo[key][rnd.randrange(2)], twist=rnd.random())
    img = render_image(960, 600, samples=56)
    img = bloom(keyline(img, 3.0), 0.22, 0.014, 215)
    save(img, 'logo-' + which, quality=82, alpha_quality=85)


# ====================================================================== the giant geode
# The boulder and its split half are the game's own sculpt (art/geodes.py: chiselled and layered
# stone, banded agate, a druse several crystals deep), rendered larger for the close-up.
HERO = 720


def _sculptor(job, keep_emission=None):
    """Run one of geodes.py's builders at hero size and hand back its picture."""
    import geodes
    real_assets, real_size, real_shoot = rig.ASSETS, geodes.SIZE, geodes.shoot

    def shoot(scene, tmp, name):
        img = real_shoot(scene, tmp, name)
        if name == 'b.png' and keep_emission is not None:
            keep_emission.append(img)
        return img

    with tempfile.TemporaryDirectory() as tmp:
        rig.ASSETS, geodes.SIZE, geodes.shoot = tmp, HERO, shoot
        try:
            sprite_name = job(geodes)
        finally:
            rig.ASSETS, geodes.SIZE, geodes.shoot = real_assets, real_size, real_shoot
        return Image.open(os.path.join(tmp, 'geode', sprite_name + '.webp')).convert('RGBA')


def geode():
    """The sleeping boulder, plus its glow alone on black (added over it to make it breathe)."""
    emission = []

    def job(g):
        g.build_rock(8, 'mythic', {'fx': {}, 'outline': {}, 'half': {}})
        return '8-mythic'

    img = _sculptor(job, emission)
    print('geode bbox', img.getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox(), flush=True)
    save(img, 'geode', quality=80, alpha_quality=80)
    em = emission[0]
    lit = Image.new('RGB', em.size)
    lit.paste(em.convert('RGB'), (0, 0), em.getchannel('A'))
    lit = lit.resize((360, 360), Image.LANCZOS)
    halo = lit.filter(ImageFilter.GaussianBlur(6)).point(lambda v: min(255, int(v * 1.5)))
    save(ImageChops.screen(lit, halo).convert('RGBA'), 'veins', quality=70)


def half():
    def job(g):
        g.build_half(8, {'fx': {}, 'outline': {}, 'half': {}})
        return '8-half'

    img = _sculptor(job)
    print('half bbox', img.getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox(), flush=True)
    save(img, 'half', quality=82, alpha_quality=80)


# ====================================================================== cavern planes
def fogged(mat, near, far, colour, most=0.92):
    """Mix a material towards the haze colour with distance from the camera."""
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    out = nodes['Material Output']
    surface = out.inputs['Surface'].links[0].from_socket
    cam = nodes.new('ShaderNodeCameraData')
    remap = nodes.new('ShaderNodeMapRange')
    remap.inputs['From Min'].default_value = near
    remap.inputs['From Max'].default_value = far
    remap.inputs['To Max'].default_value = most
    links.new(cam.outputs['View Distance'], remap.inputs['Value'])
    haze = nodes.new('ShaderNodeEmission')
    haze.inputs['Color'].default_value = rig.linear(colour)
    mix = nodes.new('ShaderNodeMixShader')
    links.new(remap.outputs['Result'], mix.inputs['Fac'])
    links.new(surface, mix.inputs[1])
    links.new(haze.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], out.inputs['Surface'])
    return mat


def flat_world(colour, strength=1.0):
    world = bpy.data.worlds.new('flat')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = rig.linear(colour)
    bg.inputs['Strength'].default_value = strength
    bpy.context.scene.world = world


def stone_material(name, coat=0.2, emit=2.0):
    """The sculptor's painted-and-grained surface, with occlusion baked into its crevices."""
    import geodes
    m = geodes.surface_material(grain=0.42, coat=coat, emit=emit, bump_scale=26.0, coat_rough=0.18)
    m.name = name
    nodes, links = m.node_tree.nodes, m.node_tree.links
    p = nodes['Principled BSDF']
    source = p.inputs['Base Color'].links[0].from_socket
    ao = nodes.new('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value = 0.55
    ao.samples = 8
    shade = nodes.new('ShaderNodeMath')
    shade.operation = 'POWER'
    shade.inputs[1].default_value = 1.7
    links.new(ao.outputs['AO'], shade.inputs[0])
    mul = nodes.new('ShaderNodeVectorMath')
    mul.operation = 'SCALE'
    links.new(source, mul.inputs[0])
    links.new(shade.outputs[0], mul.inputs['Scale'])
    links.new(mul.outputs['Vector'], p.inputs['Base Color'])
    return m


STONES = [('#2A1858', '#4A2E86', '#170C34'), ('#1E2660', '#3A4C96', '#10123A'), ('#43206A', '#6E389A', '#22103E')]


def stone_mesh(seed, mat, sub=6, tint=0, strata=6.5, cut=0.82):
    """A boulder with cut faces, layered beds, cracks, pits and mineral flecks."""
    import geodes as g
    d, faces = g.sphere(sub)
    rs = random.Random(seed)
    import numpy as np
    radius = np.ones(len(d))
    for _ in range(16):  # planes that shear the lump into ledges and crisp ridges
        n = Vector((rs.uniform(-1, 1), rs.uniform(-1, 1), rs.uniform(-1, 1))).normalized()
        dots = d @ np.array(n)
        cut_at = rs.uniform(cut, 0.99)
        radius = np.minimum(radius, np.where(dots > 0.35, cut_at / np.maximum(dots, 0.35), 9.0))
    base = d * radius[:, None]
    disp = 0.2 * g.fbm(d, 1.3, 3, seed) + 0.055 * g.fbm(base, 4.5, 4, seed + 7) + 0.014 * g.fbm(base, 15, 2, seed + 9)
    bed = base[:, 2] * 0.95 + base[:, 0] * 0.22 + 0.16 * g.fbm(base, 1.9, 3, seed + 3)
    t = bed * strata
    layer = np.floor(t).astype(np.int64)
    frac = t - layer
    groove = 1 - g.smooth(0.0, 0.16, np.minimum(frac, 1 - frac))
    tone = np.random.RandomState(seed).rand(64)[(layer + 32) % 64]
    disp = disp + (tone - 0.5) * 0.07 - groove * 0.038
    f1, f2, a, _ = g.voronoi(base + 0.12 * g.fbm(base, 3.0, 3, seed + 5)[:, None], 2.4, seed % 50)
    crack = 1 - g.smooth(0.0, 0.075, f2 - f1)
    disp = disp + (a - 0.5) * 0.09 - crack * 0.05
    pf, _, pa, _ = g.voronoi(base, 9.0, seed % 31 + 2)
    pit = (1 - g.smooth(0.12, 0.3, pf)) * (pa > 0.76)
    disp = disp - pit * 0.03
    verts = base * (1 + disp)[:, None]

    mid, light, dark = STONES[tint]
    paint = g.Paint(len(d), mid, rough=0.52, metal=0.12)
    paint.put(g.smooth(0.3, 0.95, tone), light, rough=0.38)
    paint.put(g.smooth(0.55, 0.95, 1 - tone), dark, rough=0.66)
    paint.put(g.smooth(0.05, 0.5, g.fbm(base, 5.5, 4, seed + 11)) * 0.55, light)
    paint.put(groove * 0.75, dark, rough=0.7)
    paint.put(crack * 0.85, '#0A0620', rough=0.8)
    paint.put(pit * 0.7, '#0C0724')
    paint.put(g.smooth(0.82, 1.0, frac) * 0.5, '#9A82D8', rough=0.3)
    s1, _, sa, _ = g.voronoi(base, 24, seed % 17 + 4)
    paint.put((s1 < 0.3) & (sa > 0.86), '#C9B8FF', rough=0.1, metal=0.8)
    paint.put((s1 < 0.28) & (sa < 0.05), '#FFD27A', rough=0.15, metal=0.9)
    ob = g.painted('stone', verts, faces, paint, mat)
    mesh = ob.data
    bpy.data.objects.remove(ob)
    return mesh


def stones(count, mat, sub=6, seed=0):
    return [stone_mesh(seed + i * 7, mat, sub=sub, tint=i % len(STONES)) for i in range(count)]


def place(mesh, at, size, rnd, squash=(1, 1, 1), upright=True):
    """An instance of a stone: many boulders for the price of a few."""
    ob = bpy.data.objects.new('s', mesh)
    ob.location = at
    ob.scale = (size * squash[0], size * squash[1], size * squash[2])
    tilt = 0.35 if upright else math.pi
    ob.rotation_euler = (rnd.uniform(-tilt, tilt), rnd.uniform(-tilt, tilt), rnd.uniform(0, math.tau))
    bpy.context.scene.collection.objects.link(ob)
    return ob


def druse(root, out, count, length, mats, rnd, spread=0.7):
    """A crowd of points around a root: a few proud ones and many small."""
    out = Vector(out).normalized()
    for k in range(count):
        jitter = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * spread
        big = k == 0
        ln = length * (1.0 if big else rnd.uniform(0.25, 0.7))
        offset = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * length * (0.0 if big else 0.28)
        shard(Vector(root) + offset, out + (Vector() if big else jitter), ln, ln * (0.15 if big else 0.17), mats[k % len(mats)],
              twist=rnd.random())


def grade(img, gamma=1.3, gain=1.04, shadow=(8, 3, 30), saturation=1.12):
    """Deeper shadows leaning to indigo, richer colour, highlights left to shine."""
    import numpy as np
    a = np.array(img.convert('RGBA')).astype(float)
    rgb = a[..., :3] / 255
    lum = rgb @ np.array([0.3, 0.55, 0.15])
    curve = np.clip(lum, 0, 1) ** gamma * gain
    keep = np.clip((lum - 0.55) / 0.35, 0, 1)
    out_l = curve * (1 - keep) + lum * keep
    rgb = rgb * (out_l / np.maximum(lum, 1e-3))[..., None]
    grey = (rgb @ np.array([0.3, 0.55, 0.15]))[..., None]
    rgb = grey + (rgb - grey) * saturation
    rgb = rgb + (np.array(shadow) / 255) * np.clip(1 - out_l * 2.6, 0, 1)[..., None]
    a[..., :3] = np.clip(rgb, 0, 1) * 255
    return Image.fromarray((a + 0.5).astype(np.uint8), 'RGBA')


def far():
    scene = rig.reset()
    for ob in [o for o in scene.collection.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(ob)
    cam = scene.camera
    cam.data.type = 'PERSP'
    cam.data.lens = 32
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.sensor_height = 36
    cam.location = (0, -10, 0.6)
    cam.rotation_euler = (math.radians(90), 0, 0)
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = 10.5
    cam.data.dof.aperture_fstop = 0.55
    flat_world('#140A3E', 0.35)
    rnd = random.Random(12)
    haze = '#241056'
    mat = fogged(stone_material('far-stone'), 11, 29, haze, 0.86)
    rocks = stones(9, mat, sub=6, seed=100)
    geo = {k: (fogged(rig.gem(k, a, glow=1.5), 11, 34, haze, 0.72), fogged(rig.gem(k + 'p', b, glow=2.0), 11, 34, haze, 0.72))
           for k, (a, b) in GEMS.items()}
    # an arched tunnel of boulders marching away from the camera, rubble packed between them
    for ring in range(9):
        y = -2.0 + ring * 2.0
        rx, rz = 4.3 - ring * 0.14, 6.6 - ring * 0.2
        n = 17
        for i in range(n):
            a = math.tau * (i + (ring % 2) * 0.5) / n + rnd.uniform(-0.1, 0.1)
            at = Vector((math.cos(a) * rx * rnd.uniform(0.9, 1.25), y + rnd.uniform(-0.7, 0.7),
                         math.sin(a) * rz * rnd.uniform(0.9, 1.2) + 0.4))
            size = rnd.uniform(0.75, 1.5)
            place(rnd.choice(rocks), at, size, rnd)
            inward = (Vector((0, y - 1.5, 0.4)) - at).normalized()
            for _ in range(2):
                place(rnd.choice(rocks), at + inward * size * 0.6 + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1),
                      rnd.uniform(-1, 1))) * size * 0.6, size * rnd.uniform(0.16, 0.34), rnd, upright=False)
            if rnd.random() < 0.22:
                key = rnd.choice(['cyan', 'violet', 'violet', 'rose', 'amber'])
                root = at + inward * size * 0.88
                druse(root, inward, rnd.randrange(8, 14), rnd.uniform(0.7, 1.3), geo[key], rnd)
                if rnd.random() < 0.6:
                    point_light(root + inward * 0.8, 40, rig.linear(GEMS[key][0])[:3], 0.3)
    # stalactites
    dripstone = fogged(stone_material('drip'), 11, 29, haze, 0.86)
    for i in range(22):
        x, y = rnd.uniform(-4, 4), rnd.uniform(1, 13)
        top, ln, w = 6.8 - y * 0.12, rnd.uniform(1.2, 3.4), rnd.uniform(0.16, 0.36)
        for k in range(6):
            t = k / 6
            place(rocks[(i + k) % len(rocks)], (x + rnd.uniform(-0.05, 0.05), y, top - ln * t), w * (1 - t * 0.8), rnd,
                  squash=(1, 1, 2.1))
    # the far wall, and the glow that hides behind it
    for i in range(170):
        a = rnd.uniform(0, math.tau)
        r = 1.0 + rnd.random() * 4.8
        place(rnd.choice(rocks), (math.cos(a) * r, 17 + rnd.uniform(-1.4, 1.4), math.sin(a) * r * 1.4 - 0.4),
              rnd.uniform(0.7, 1.9), rnd)
    ember = rig.material('ember', '#000000', rough=1.0, emit='#4A1668', emit_strength=0.6)
    obj_from('back', [(-14, 21, -16), (14, 21, -16), (14, 21, 16), (-14, 21, 16)], [(0, 1, 2, 3)], ember)
    point_light((0, 14, 0.0), 2600, (1.0, 0.5, 0.66), 1.0)
    point_light((0, 9, -2.8), 380, (1.0, 0.6, 0.25), 0.6)
    point_light((-2.6, 3, 4.4), 520, (0.3, 0.6, 1.0), 0.5)
    point_light((3.0, -1, 1.4), 260, (0.75, 0.3, 1.0), 0.5)
    point_light((-2.4, -3, -1.0), 120, (1.0, 0.55, 0.35), 0.5)
    point_light((0, -5, 2.4), 110, (0.5, 0.45, 1.0), 1.0)
    img = render_image(640, 960, samples=40, transparent=False)
    img = grade(bloom(img, 0.55, 0.016, 165), gamma=1.22, gain=1.06)
    save(img, 'far', quality=74)


def wall():
    """The left side of the cave: layered rock down the whole edge with druses leaning in."""
    scene = rig.reset(view=9.0, tilt=0.0)
    for ob in [o for o in scene.collection.objects if o.type == 'LIGHT']:
        ob.data.energy *= 0.55
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.35
    rnd = random.Random(31)
    rocks = stones(8, stone_material('wall-stone', coat=0.3), sub=6, seed=300)
    width, height = 3.0, 9.0
    for i in range(30):
        z = -height / 2 + (i / 29) * height + rnd.uniform(-0.15, 0.15)
        bulge = 0.55 + 0.9 * abs(z / height) ** 1.4 * 2
        x = -width / 2 + rnd.uniform(-0.5, 0.05) + bulge * 0.34
        size = rnd.uniform(0.42, 0.74)
        place(rnd.choice(rocks), (x, rnd.uniform(-0.5, 0.5), z), size, rnd, squash=(0.95, 0.95, 1.05))
        place(rnd.choice(rocks), (-width / 2 - 0.2, 0.7, z + 0.2), 0.95, rnd)
        for _ in range(3):
            place(rnd.choice(rocks), (x + rnd.uniform(0.1, 0.55), -0.45 + rnd.uniform(-0.2, 0.2), z + rnd.uniform(-0.3, 0.3)),
                  rnd.uniform(0.07, 0.17), rnd, upright=False)
    geo = gems(0.42)
    for z, key, n, ln in ((2.9, 'cyan', 13, 1.15), (0.55, 'violet', 16, 1.45), (-1.7, 'rose', 11, 0.9), (-3.3, 'amber', 13, 1.1)):
        root = Vector((-width / 2 + 0.5, -0.55, z))
        druse(root, (1.0, -0.45, 0.25), n, ln, geo[key], rnd, spread=0.8)
        point_light(root + Vector((0.7, -0.8, 0.25)), 26, rig.linear(GEMS[key][0])[:3], 0.2)
    rig._area((5, -1, 2), 300, (1.0, 0.45, 0.75), 2.0)
    rig._area((-1, -4, 5), 170, (0.6, 0.7, 1.0), 1.5)
    img = render_image(384, 1152, samples=32)
    save(grade(bloom(keyline(img, 1.8), 0.4, 0.028, 195), gamma=1.15), 'wall', quality=72, alpha_quality=78)


def floor():
    """A rock shelf across the whole width; the geode rests on it and the buddy stands on it."""
    import geodes as g
    import numpy as np
    scene = rig.reset(view=8.0, tilt=17.0)
    for ob in [o for o in scene.collection.objects if o.type == 'LIGHT']:
        ob.data.energy *= 0.42
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.35
    rnd = random.Random(44)
    mat = stone_material('floor-stone', coat=0.35)
    # the walking surface: flagstones with sunk joints, grit and a few glowing seams
    nx, ny = 460, 150
    xs, ys = np.meshgrid(np.linspace(-4.6, 4.6, nx + 1), np.linspace(-1.1, 1.5, ny + 1))
    p = np.stack([xs.ravel(), ys.ravel(), np.zeros(xs.size)], 1)
    warp = 0.16 * g.fbm(p, 2.0, 3, 5)[:, None]
    f1, f2, a, _ = g.voronoi(p + warp, 1.7, 9, (1, 1.6, 1))
    joint = 1 - g.smooth(0.0, 0.11, f2 - f1)
    z = 0.11 * g.fbm(p, 1.1, 4, 3) + 0.035 * g.fbm(p, 4.5, 4, 6) + 0.012 * g.fbm(p, 17, 2, 8) + (a - 0.5) * 0.1 - joint * 0.075
    z = z + np.maximum(0, np.abs(p[:, 0]) - 2.0) * 0.24 + np.maximum(0, p[:, 1] - 0.7) * 0.18
    p[:, 2] = z
    faces = []
    for j in range(ny):
        for i in range(nx):
            k = j * (nx + 1) + i
            faces.append((k, k + 1, k + nx + 2, k + nx + 1))
    paint = g.Paint(len(p), '#2E1A5E', rough=0.45, metal=0.15)
    paint.put(g.smooth(0.55, 0.95, a), '#46287E', rough=0.34)
    paint.put(g.smooth(0.6, 0.95, 1 - a), '#1C0F40', rough=0.6)
    paint.put(g.smooth(0.05, 0.45, g.fbm(p, 6, 4, 12)) * 0.6, '#5C3A94')
    paint.put(joint * 0.9, '#080418', rough=0.8)
    seam = joint * g.smooth(0.12, 0.34, g.fbm(p, 0.9, 3, 15))
    paint.put(seam, '#7A40FF', emit='#7A30E8', strength=0.9)
    s1, _, sa, _ = g.voronoi(p, 22, 4)
    paint.put((s1 < 0.3) & (sa > 0.87), '#C4B0FF', rough=0.1, metal=0.8)
    g.painted('ground', p, faces, paint, mat)
    rocks = stones(8, mat, sub=6, seed=500)
    for i in range(36):
        x = -4.4 + 8.8 * i / 35
        lift = max(0, abs(x) - 2) * 0.22
        place(rnd.choice(rocks), (x, -1.04 + rnd.uniform(-0.1, 0.12), -0.34 + lift), rnd.uniform(0.3, 0.5), rnd,
              squash=(1.1, 0.8, 0.92))
        place(rnd.choice(rocks), (x + 0.15, -0.82, -1.25), rnd.uniform(0.5, 0.75), rnd)
        for _ in range(2):
            place(rnd.choice(rocks), (x + rnd.uniform(-0.2, 0.2), -1.35, -0.55 + lift + rnd.uniform(-0.3, 0.25)),
                  rnd.uniform(0.06, 0.16), rnd, upright=False)
    for i in range(90):
        x = rnd.choice([-1, 1]) * rnd.uniform(1.1, 4.3)
        place(rnd.choice(rocks), (x, rnd.uniform(-0.95, 0.9), 0.06 + max(0, abs(x) - 2) * 0.24), rnd.uniform(0.025, 0.12), rnd,
              squash=(1, 1, 0.7), upright=False)
    obj_from('under', [(-5, -0.9, -3), (5, -0.9, -3), (5, -0.9, 0.0), (-5, -0.9, 0.0)], [(0, 1, 2, 3)],
             rig.material('under', '#12082C', rough=0.8))
    geo = gems(0.5)
    for x, key, ln in ((-3.45, 'cyan', 0.8), (-2.75, 'violet', 0.46), (2.9, 'amber', 0.5), (3.55, 'rose', 0.75)):
        root = (x, -0.5, 0.06 + max(0, abs(x) - 2) * 0.24)
        druse(root, (0, -0.25, 1.0), 14, ln, geo[key], rnd, spread=0.9)
        point_light((x * 0.93, -0.8, root[2] + 0.45), 9, rig.linear(GEMS[key][0])[:3], 0.15)
    rig._area((0, 3, 1.5), 80, (1.0, 0.5, 0.45), 1.2)
    point_light((0.3, -0.1, 1.1), 16, (0.9, 0.5, 0.95), 0.3)
    img = render_image(1024, 512, samples=32)
    bbox = img.getchannel('A').getbbox()
    print('floor bbox', bbox, flush=True)
    img = img.crop((0, bbox[1], 1024, min(512, bbox[1] + 311)))
    save(grade(bloom(keyline(img, 1.8), 0.35, 0.012, 200), gamma=1.15), 'floor', quality=72, alpha_quality=78)


def cluster(key, seed):
    rig.reset(view=2.6, tilt=10.0)
    rnd = random.Random(seed)
    rocks = stones(3, stone_material('base', coat=0.35), sub=5, seed=seed * 11)
    geo = gems(0.4)
    for i, (x, s) in enumerate(((-0.45, 0.36), (0.05, 0.46), (0.5, 0.32), (-0.1, 0.27))):
        place(rocks[i % 3], (x, 0.12 if i < 3 else -0.3, -0.82), s, rnd, squash=(1.1, 0.9, 0.68))
    for i in range(14):
        place(rocks[i % 3], (rnd.uniform(-0.8, 0.8), rnd.uniform(-0.55, 0.0), -0.98), rnd.uniform(0.04, 0.11), rnd,
              upright=False)
    spikes = [(0.0, 1.62, 0.0), (-0.36, 1.15, -0.5), (0.4, 1.02, 0.52), (-0.55, 0.7, -0.95), (0.6, 0.66, 1.0), (0.12, 0.66, 0.2),
              (-0.2, 0.5, -0.15)]
    for k, (x, ln, lean) in enumerate(spikes):
        y = 0.0 if k < 5 else -0.36
        shard((x * 0.6, y, -0.78), (math.sin(lean * 0.75) + rnd.uniform(-0.05, 0.05), -0.12 - (0.25 if k >= 5 else 0),
                                    math.cos(lean * 0.75)), ln, 0.12 + ln * 0.1, geo[key][k % 2], twist=rnd.random())
    for k in range(26):  # small points crowding the foot
        x = rnd.uniform(-0.62, 0.62)
        ln = rnd.uniform(0.14, 0.36)
        shard((x, rnd.uniform(-0.42, -0.1), -0.82), (x * 0.9 + rnd.uniform(-0.3, 0.3), -0.35, 1.0), ln, ln * 0.19,
              geo[key][k % 2], twist=rnd.random())
    point_light((0, -0.9, -0.2), 16, rig.linear(GEMS[key][1])[:3], 0.3)
    img = render_image(320, 320, samples=36)
    save(bloom(keyline(img, 2.0), 0.55, 0.03, 190), 'xtal-' + key, quality=80)


def chip():
    """One splinter of the shell, thrown about when it breaks."""
    rig.reset(view=2.5, tilt=10.0)
    mesh = stone_mesh(77, stone_material('chip', coat=0.5), sub=6, tint=2, cut=0.62)
    ob = place(mesh, (0, 0, 0), 1.0, random.Random(4))
    ob.scale = (1.0, 0.8, 0.82)
    img = render_image(128, 128, samples=32)
    save(keyline(img, 2.0), 'chip', quality=80)


def heart():
    """The great crystal inside the geode: a double-pointed star-stone with slivers around it."""
    rig.reset(view=2.7, tilt=8.0)
    core = rig.gem('core', '#26C6FF', glow=0.55)
    pale = rig.gem('corep', '#C8F8FF', glow=0.7)
    violet = rig.gem('corev', '#9A4CFF', glow=0.6)
    lean = (0.06, -0.04, 1.0)
    shard((0, 0, -0.06), lean, 1.3, 0.4, core, sides=6, tip=0.44, twist=0.3)
    shard((0, 0, -0.02), (-lean[0], -lean[1], -1.0), 1.02, 0.4, violet, sides=6, tip=0.55, twist=0.3)
    for i, (dx, dz, ln) in enumerate(((-0.72, 0.62, 0.78), (0.74, 0.55, 0.7), (-0.82, -0.4, 0.6), (0.8, -0.48, 0.66))):
        root = Vector((dx * 0.2, 0.18, dz * 0.2))
        shard(root, (dx, 0.1, dz), ln, ln * 0.19, pale if i % 2 else violet, sides=6, tip=0.42, twist=i)
    point_light((0, -1.2, 0.1), 24, (0.6, 0.9, 1.0), 0.3)
    img = render_image(340, 340, samples=32)
    save(bloom(keyline(img, 2.0), 0.5, 0.035, 190), 'heart', quality=82)


def fore():
    """Near rock in a corner, far out of focus."""
    rig.reset(view=3.0, tilt=0.0)
    rocks = stones(3, stone_material('near', coat=0.4), sub=5, seed=900)
    for i, (at, s) in enumerate((((-1.2, 0, -1.25), 0.85), ((-0.35, 0.1, -1.45), 0.65), ((-1.45, 0.2, -0.35), 0.5),
                                  ((0.45, 0.2, -1.6), 0.5))):
        place(rocks[i % 3], at, s, random.Random(70 + i))
    geo = gems(0.55)
    rnd = random.Random(70)
    for k, (ln, ang, key) in enumerate(((1.35, 1.0, 'violet'), (0.9, 0.55, 'cyan'), (0.75, 1.4, 'violet'))):
        shard((-1.0, -0.5, -0.95), (math.cos(ang), -0.2, math.sin(ang)), ln, ln * 0.17, geo[key][k % 2], twist=rnd.random())
    img = render_image(320, 320, samples=24)
    save(img.filter(ImageFilter.GaussianBlur(5.5)), 'fore', quality=60, alpha_quality=60)


def hammer():
    import hammers
    import hammers_lib as L
    rig.reset(view=160 * L.U, tilt=0.0)
    out = {}
    head = L.collect(lambda: out.update(hammers.cosmic()))
    hammers.group(head, at=(0, 0, hammers.HEAD_Z), rot=(11, 0, 22))
    hammers.handle(**out)
    img = render_image(576, 576, samples=48)
    save(L.bloom(keyline(img, 2.5), 0.45), 'hammer', quality=78, alpha_quality=85)


JOBS = {
    'logo-a': lambda: logo('a'),
    'logo-b': lambda: logo('b'),
    'geode': geode,
    'half': half,
    'far': far,
    'wall': wall,
    'floor': floor,
    'xtal-cyan': lambda: cluster('cyan', 3),
    'xtal-violet': lambda: cluster('violet', 8),
    'xtal-amber': lambda: cluster('amber', 13),
    'xtal-rose': lambda: cluster('rose', 17),
    'heart': heart,
    'chip': chip,
    'fore': fore,
    'hammer': hammer,
}

if __name__ == '__main__':
    for job in sys.argv[1:] or list(JOBS):
        JOBS[job]()
