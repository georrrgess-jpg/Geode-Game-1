"""3D art for the opening film and title screen: src/assets/intro/*.webp.

    logo-a, logo-b   the two words of the logo on one shared canvas (bevelled gold and teal crystal)
    geode, veins     the warm sandstone geode of the story; veins is its glow alone, drawn additively
    half             one split half showing the agate rim and teal druse (mirrored in game)
    chip, heart      a splinter of shell, and the great crystal that floats out of the split
    mtn-far/mid/near the mountain at dusk in three planes
    cabin            the lit workshop on the home slope
    cloud            a band of sunset cloud
    ground, lip      where the geode is found: the earth mound, and the stones in front of it
    wall, window, shelf-a, shelf-b, lantern, bench   the workshop, in pieces the canvas composes
    smith-*          the little smith: stand, blink, up (arms raised) and cheer
    hammer           the brass clockwork hammer, large

    python art/intro.py [name ...]
"""
import math
import os
import random
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import numpy as np  # noqa: E402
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


def keyline(img, px=2.0, colour=rig.INK, strength=1.0):
    """The dark outline every sprite in the game wears."""
    k = int(px * 2) | 1
    grown = img.getchannel('A').filter(ImageFilter.MaxFilter(max(3, k))).filter(ImageFilter.GaussianBlur(0.7))
    base = Image.new('RGBA', img.size, (*colour, 0))
    base.putalpha(grown.point(lambda a: int(a * strength)))
    base.alpha_composite(img)
    return base


def bloom(img, amount=0.6, radius=0.02, threshold=185):
    import hammers_lib
    return hammers_lib.bloom(img, amount, radius, threshold)


def rgb(hex_colour):
    h = hex_colour.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)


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
    'teal': ('#08BFA8', '#A8FFF0'),
    'amber': ('#FF9A12', '#FFE27A'),
    'rose': ('#FF3E78', '#FFB0C8'),
    'cyan': ('#18C8FF', '#B6F6FF'),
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
    rig.reset(view=3.9, tilt=-11.0)
    font = bpy.data.fonts.load(FONT)
    # dark walnut behind the letters, so they read against a warm sky or a teal wall
    deep = rig.material('deep', '#3A1A0C', metal=0.4, rough=0.3, coat=0.5, emit='#1E0A04', emit_strength=0.6)
    gold = rig.material('rim', '#FFC53A', metal=1.0, rough=0.14, coat=0.5, emit='#7A3A00', emit_strength=0.25)
    bronze = rig.material('bronze', '#8A2E12', metal=0.85, rough=0.22, coat=0.5, emit='#3A0E02', emit_strength=0.5)
    cream = rig.material('cream', '#FFF0C0', metal=0.85, rough=0.12, coat=0.6, emit='#7A5A20', emit_strength=0.3)
    geo = gems(0.45)
    rnd = random.Random(3)
    # a soft low light so the chamfers facing down still glow warm
    rig._area((0, -4, -3), 120, (1.0, 0.6, 0.35), 3.0)

    if which == 'a':
        crystal_face = face_material(
            'crystal', [(0.0, '#06606A'), (0.3, '#0E9C92'), (0.58, '#2CD8C0'), (0.82, '#B4FBE8'), (1.0, '#FFFFF4')],
            0.14, 0.82, metal=0.55, rough=0.09, facet=0.75, cells=6.5, emit=0.22)
        build_word('GEODE', 0.98, font, 0.0, 0.17, 0.14, crystal_face, gold, deep)
        for x, z, dx, dz, ln, key in (
            (-1.5, 0.3, -0.75, 0.66, 0.5, 'teal'), (-1.45, 0.24, -1.0, 0.15, 0.36, 'amber'), (-1.42, 0.36, -0.3, 1.0, 0.34, 'amber'),
            (1.5, 0.3, 0.75, 0.66, 0.5, 'amber'), (1.45, 0.24, 1.0, 0.15, 0.36, 'teal'), (1.42, 0.36, 0.3, 1.0, 0.34, 'teal'),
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


# ====================================================================== the geode
# The boulder and its split half are the game's own sculpt (art/geodes.py), rendered larger for the
# close-up. Stage 3 is the warm layered sandstone; its richest dressing pours out gold light.
HERO = 640
TIER = 3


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
        g.build_rock(TIER, 'mythic', {'fx': {}, 'outline': {}, 'half': {}})
        return f'{TIER}-mythic'

    img = _sculptor(job, emission)
    print('geode bbox', img.getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox(), img.size, flush=True)
    save(img, 'geode', quality=80, alpha_quality=80)
    em = emission[0]
    lit = Image.new('RGB', em.size)
    lit.paste(em.convert('RGB'), (0, 0), em.getchannel('A'))
    lit = lit.resize((320, 320), Image.LANCZOS)
    halo = lit.filter(ImageFilter.GaussianBlur(6)).point(lambda v: min(255, int(v * 1.5)))
    save(ImageChops.screen(lit, halo).convert('RGBA'), 'veins', quality=68)


def half():
    """One split half for the title screen: chiselled sandstone, polished agate and a deep teal druse.

    The stone is geodes.py's stage-3 rock; the cut face, the crystals and the lighting are richer than
    the game's small sprite, because this one is looked at close up and at rest.
    """
    import geodes as g
    size = 640
    rig.reset(view=2.6, tilt=12.0)
    scene = bpy.context.scene
    for ob in [o for o in scene.collection.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(ob)
    # warm key from high on one side, teal fill from below, two hot rims to cut the shape out
    rig._area((-3.6, -4.2, 4.6), 430, (1.0, 0.84, 0.64), 1.6)
    rig._area((4.2, -3.6, -0.6), 90, (0.45, 0.85, 1.0), 3.0)
    rig._area((-4.2, 2.2, 0.8), 260, (1.0, 0.46, 0.16), 1.2)
    rig._area((2.6, 3.0, 3.4), 420, (0.55, 0.95, 1.0), 1.2)
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.3

    turn = math.radians(-50)
    rot = np.array([[math.cos(turn), -math.sin(turn), 0], [math.sin(turn), math.cos(turn), 0], [0, 0, 1]])
    nrm = np.array([1.0, 0, 0])
    e1, e2 = np.array([0, 1.0, 0]), np.array([0, 0, 1.0])
    PHI, rows_n = g.PHI, 190
    phi = np.linspace(0, math.tau, PHI, endpoint=False)
    th = np.linspace(0.004, math.pi / 2, rows_n)
    ring = np.outer(np.cos(phi), e1) + np.outer(np.sin(phi), e2)
    d = g.normalize(np.concatenate([-nrm * math.cos(t) + ring * math.sin(t) for t in th]))
    p, paint = g.rock(TIER, d)

    def grid(rows, flip):
        out = []
        for r in range(rows - 1):
            for k in range(PHI):
                a, b = r * PHI + k, r * PHI + (k + 1) % PHI
                f = [a, b, b + PHI, a + PHI]
                out.append(f[::-1] if flip else f)
        return out

    # the shell: deeper colour, strata that catch the eye, gritty relief
    strata = np.sin(p[:, 2] * 15 + 2.6 * g.fbm(p, 1.8, 3, 9))
    paint.put(g.smooth(0.55, 0.9, strata) * 0.75, '#8E3A1C')
    paint.put(g.smooth(0.72, 0.95, -strata) * 0.8, '#FFD08A')
    paint.put(g.smooth(0.28, 0.6, g.fbm(p, 7.0, 3, 14)) * 0.7, '#6E2A18')
    paint.col = np.clip(paint.col ** 1.5 * np.array([0.98, 0.9, 0.9]), 0, 1)
    paint.rough = np.maximum(paint.rough, 0.46)
    paint.metal = np.minimum(paint.metal, 0.25)
    paint.emit = paint.emit * 0.4
    bumps, _, _, _ = g.voronoi(p, 9.0, 41)
    shell = p * (1 + (bumps - 0.45) * 0.05 + 0.022 * g.fbm(p, 6.0, 3, 43))[:, None]
    shell[-PHI:] = p[-PHI:]
    g.painted('shell', shell @ rot.T, grid(rows_n, False), paint,
              g.surface_material(grain=0.5, coat=0.22, emit=2.0, bump_scale=26.0))

    # the cut face: rind, bands of agate, a ragged quartz lip and a deep hollow
    edge = p[-PHI:].copy()
    edge[:, 0] = 0
    rind = paint.col[-PHI:]
    circle = np.stack([np.cos(phi), np.sin(phi), np.zeros(PHI)], 1)
    w1 = g.fbm(circle, 2.4, 4, 63)
    w2 = g.fbm(circle, 7.0, 3, 73)
    lobes = np.abs(np.sin(phi * 8 + 3 * g.fbm(circle, 1.7, 2, 78)))
    jag = np.abs(g.fbm(circle, 20, 2, 80))
    CAVE, DEEP = 0.6, 0.56
    bands = ((0.600, 0.668, '#FFF4E4', 0.16), (0.668, 0.692, '#0E8F86', 0.05), (0.692, 0.712, '#BFF5E8', 0.05),
             (0.712, 0.752, '#F29A1E', 0.08), (0.752, 0.768, '#FFF0CE', 0.04), (0.768, 0.822, '#D9561A', 0.03),
             (0.822, 0.838, '#FFD58A', 0.03), (0.838, 0.868, '#8C2C14', 0.0), (0.868, 0.884, '#FFE6B8', 0.02),
             (0.884, 0.912, '#4A1A10', 0.0))
    ks = np.concatenate([np.linspace(0.004, CAVE, 80), np.linspace(CAVE, 0.912, 300)[1:], np.linspace(0.912, 1.0, 24)[1:]])
    verts, cols, rough, metal, emit = [], [], [], [], []
    for k in ks:
        swell = g.smooth(0.45, CAVE, k) * (1 - g.smooth(0.9, 1.0, k))
        near = 1 - g.smooth(CAVE, 0.84, k)
        pts = edge * (k + (w1 * 0.05 + w2 * 0.016 * math.sin(k * 21) + lobes * 0.032 * near - 0.018) * swell)[:, None]
        grain = g.fbm(pts, 16, 3, 5)
        cloud = g.fbm(pts, 5.0, 3, 33)
        c = np.tile(g.col('#08262E'), (PHI, 1))
        r_, m_ = np.full(PHI, 0.06), np.full(PHI, 0.1)
        em = np.zeros((PHI, 3))
        depth = np.zeros(PHI)
        if k <= CAVE:
            t = k / CAVE
            depth[:] = DEEP * (1 - t ** 2.6)
            facets, _, ba, _ = g.voronoi(edge * k, 8.0, 6)
            depth = depth + (facets - 0.5) * 0.1 * (1 - t * 0.6)
            c = g.mix(g.col('#0B3C48'), g.col('#2FA89E'), g.smooth(0.3, 1.0, ba * 0.55 + t * 0.55))
            c = c * (1 + grain[:, None] * 0.5)
            em[:] = g.col('#FF9A28') * max(0.0, 1 - t * 1.7) ** 1.5 * 0.85
            r_[:], m_[:] = 0.14, 0.55
        elif k < 0.912:
            for lo, hi, hue, glow in bands:
                if lo <= k < hi:
                    mid = min(k - lo, hi - k) / (hi - lo)
                    c = np.tile(g.col(hue), (PHI, 1)) * (0.82 + 0.4 * mid)
                    c = c * (1 + grain[:, None] * 0.22 + cloud[:, None] * 0.42)
                    em = c * glow
                    depth[:] = 0.012 if mid < 0.14 else -0.006 * mid
            if k < 0.668:  # ragged points of quartz at the lip of the hollow
                depth = depth + (jag * 0.12) * (1 - g.smooth(CAVE, 0.668, k))
                c = c * (0.8 + jag[:, None] * 1.5)
        else:
            t = (k - 0.912) / 0.088
            c = np.clip(rind * (0.9 + 0.5 * t) + grain[:, None] * 0.34, 0, 1)
            r_[:], m_[:] = 0.5, 0.05
            depth[:] = -0.03 * math.sin(math.pi * min(1, t)) + grain * 0.02 * (1 - t)
            if k > 0.985:
                c = rind
        verts.append(pts - nrm * depth[:, None])
        cols.append(np.clip(c, 0, 1)), rough.append(r_), metal.append(m_), emit.append(em)
    verts = np.concatenate(verts)
    face = g.Paint(len(verts), '#000000')
    face.col = np.concatenate(cols)
    face.rough, face.metal, face.emit = np.concatenate(rough), np.concatenate(metal), np.concatenate(emit)
    g.painted('face', verts @ rot.T, grid(len(ks), False), face,
              g.surface_material(grain=0.08, coat=1.0, emit=2.0, coat_rough=0.015))

    # the druse: big points leaning in from the walls, smaller ones between, an amber heart
    x = g.Crystals(17)
    rs = x.rs
    shades = [('#056C78', '#9CFFF0'), ('#0A8FA8', '#D6FBFF'), ('#07806A', '#C4FFE4'), ('#0B5F86', '#A8ECFF')]

    def at(k, i):
        t = min(1.0, k / CAVE)
        return edge[i % PHI] * k - nrm * DEEP * (1 - t ** 2.6)

    def plant(k, i, ln, w, lean, jitter, deep, pale, glow, forward=0.62):
        inward = -g.normalize(edge[i % PHI])
        axis = g.normalize(nrm * (forward + rs.rand() * 0.3) + inward * lean + rs.normal(size=3) * jitter)
        x.add(rot @ (at(k, i) - nrm * 0.025), rot @ axis, ln, w, deep, pale, glow=glow, sides=6, tip=False)

    for i in range(330):
        k = math.sqrt(rs.rand()) * CAVE * 0.98
        deep, pale = shades[rs.randint(4)]
        plant(k, rs.randint(PHI), 0.04 + rs.rand() * 0.06, 0.012 + rs.rand() * 0.014, 0.4, 0.35, deep, pale, 0.07)
    for row, (k, count, ln, w, lean) in enumerate(((0.56, 17, 0.27, 0.062, 0.85), (0.41, 11, 0.27, 0.064, 0.55),
                                                   (0.25, 7, 0.22, 0.056, 0.35))):
        for i in range(count):
            j = int((i + rs.rand() * 0.6) / count * PHI)
            amber = row == 2 and i % 2 == 0
            deep, pale = ('#C85A00', '#FFF0B0') if amber else shades[(i + row) % 4]
            long = ln * (0.62 + rs.rand() * 0.6)
            plant(k, j, long, w * (0.7 + rs.rand() * 0.55), lean, 0.14, deep, pale, 0.18 if amber else 0.13)
    for i, (ln, w) in enumerate(((0.34, 0.085), (0.24, 0.062), (0.2, 0.055))):
        plant(0.02 + i * 0.07, int(PHI * (0.2 + i * 0.33)), ln, w, -0.1 if i else 0.0, 0.2,
              '#D86400' if i else '#067A86', '#FFF4C0' if i else '#E4FFFA', 0.14, forward=0.85)
    # a few points that have broken through the shell
    for phi0, th0, ln, deep, pale in ((2.2, 1.05, 0.3, '#067A86', '#C8FFF4'), (3.9, 0.95, 0.24, '#C85A00', '#FFE9A0'),
                                      (1.1, 0.8, 0.22, '#C0205C', '#FFC8DC')):
        dirn = g.normalize(-nrm * math.cos(th0) + (e1 * math.cos(phi0) + e2 * math.sin(phi0)) * math.sin(th0))
        base, _ = g.rock(TIER, dirn[None, :])
        x.cluster(rot @ (base[0] * 0.95), rot @ dirn, ln, ln * 0.24, deep, pale, 3, glow=0.12)
    x.build(rough=0.05, metal=0.4, bevel=0.006)

    for k, i, energy, colour in ((0.12, 0, 6.0, (1.0, 0.55, 0.15)), (0.34, PHI // 3, 4.0, (0.2, 1.0, 0.85)), (0.34, PHI * 5 // 6, 2.5, (0.55, 0.9, 1.0))):
        q = rot @ (at(k, i) + nrm * 0.16)
        point_light(tuple(q), energy, colour, 0.08)
    img = render_image(size, size, samples=64)
    img = bloom(keyline(img, 2.2), 0.34, 0.016, 205)
    a = np.array(img).astype(float)
    grey = (a[..., :3] @ np.array([0.3, 0.55, 0.15]))[..., None]
    rgb_ = grey + (a[..., :3] - grey) * 1.14
    a[..., :3] = np.clip(rgb_ + (rgb_ - 128) * 0.08, 0, 255)
    img = Image.fromarray((a + 0.5).astype(np.uint8), 'RGBA')
    print('half bbox', img.getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox(), img.size, flush=True)
    img = img.resize((480, 480), Image.LANCZOS)
    save(img, 'half', quality=84, alpha_quality=85)


def chip():
    """One splinter of the sandstone shell, thrown about when it breaks."""
    import geodes as g
    rig.reset(view=2.5, tilt=10.0)
    d, faces = g.sphere(6)
    rs = random.Random(77)
    radius = np.ones(len(d))
    for _ in range(14):
        n = Vector((rs.uniform(-1, 1), rs.uniform(-1, 1), rs.uniform(-1, 1))).normalized()
        dots = d @ np.array(n)
        radius = np.minimum(radius, np.where(dots > 0.35, rs.uniform(0.55, 0.95) / np.maximum(dots, 0.35), 9.0))
    base = d * radius[:, None]
    verts = base * (1 + 0.1 * g.fbm(base, 4.0, 3, 5))[:, None]
    paint = g.Paint(len(d), '#D8763C', rough=0.55, metal=0.05)
    band = np.sin(base[:, 2] * 11 + 2 * g.fbm(base, 2, 3, 9))
    paint.put(g.smooth(0.2, 0.7, band), '#F4B066')
    paint.put(g.smooth(0.55, 0.95, -band), '#8E3E28')
    paint.put(g.smooth(0.2, 0.5, g.fbm(base, 9, 3, 2)), '#FFDCA0')
    ob = g.painted('chip', verts, faces, paint, g.surface_material(grain=0.4, coat=0.2, emit=0.0))
    ob.scale = (1.0, 0.8, 0.82)
    save(keyline(render_image(112, 112, samples=28), 2.0), 'chip', quality=80)


def heart():
    """The great crystal inside the geode: a double-pointed star-stone with slivers around it."""
    rig.reset(view=2.7, tilt=8.0)
    core = rig.gem('core', '#14D8C8', glow=0.55)
    pale = rig.gem('corep', '#E0FFF4', glow=0.7)
    warm = rig.gem('corev', '#FFB429', glow=0.6)
    lean = (0.06, -0.04, 1.0)
    shard((0, 0, -0.06), lean, 1.3, 0.4, core, sides=6, tip=0.44, twist=0.3)
    shard((0, 0, -0.02), (-lean[0], -lean[1], -1.0), 1.02, 0.4, core, sides=6, tip=0.55, twist=0.3)
    for i, (dx, dz, ln) in enumerate(((-0.72, 0.62, 0.78), (0.74, 0.55, 0.7), (-0.82, -0.4, 0.6), (0.8, -0.48, 0.66))):
        root = Vector((dx * 0.2, 0.18, dz * 0.2))
        shard(root, (dx, 0.1, dz), ln, ln * 0.19, pale if i % 2 else warm, sides=6, tip=0.42, twist=i)
    point_light((0, -1.2, 0.1), 24, (0.8, 1.0, 0.9), 0.3)
    img = render_image(320, 320, samples=32)
    save(bloom(keyline(img, 2.0), 0.5, 0.035, 190), 'heart', quality=82)


# ====================================================================== the mountain at dusk
def suns(world_colour, world_strength, lights):
    """Replace the workshop rig's lights with a low dusk sun and a cool sky."""
    import workshops as ws
    ws.OUT = OUT
    scene = ws.reset(tilt=4.0, ambient=1.0, samples=24, rims=False)
    for ob in [o for o in scene.collection.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(ob)
    world = bpy.data.worlds.new('dusk')
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = rig.linear(world_colour)
    bg.inputs['Strength'].default_value = world_strength
    for direction, strength, colour in lights:
        ws.sun(direction, strength, colour, 0.06)
    return ws


def ridge(g, p, freq, octaves, seed):
    """Sharp-crested noise: what makes rock look like a mountain rather than a dune."""
    out = np.zeros(len(p))
    amp = 1.0
    total = 0.0
    for o in range(octaves):
        out += amp * (1 - np.abs(g.noise(p, freq * 2 ** o, seed + o * 5))) ** 2
        total += amp
        amp *= 0.5
    return out / total


def terrain(g, name, x0, x1, y0, y1, nx, ny, height, paint_fn):
    """A heightfield. height(x, y) -> z; paint_fn(points, slope) -> Paint."""
    xs, ys = np.meshgrid(np.linspace(x0, x1, nx + 1), np.linspace(y0, y1, ny + 1))
    zs = height(xs.ravel(), ys.ravel()).reshape(xs.shape)
    gy, gx = np.gradient(zs, (y1 - y0) / ny, (x1 - x0) / nx)
    p = np.stack([xs.ravel(), ys.ravel(), zs.ravel()], 1)
    slope = np.sqrt(gx ** 2 + gy ** 2).ravel()
    faces = []
    for j in range(ny):
        for i in range(nx):
            k = j * (nx + 1) + i
            faces.append((k, k + 1, k + nx + 2, k + nx + 1))
    paint = paint_fn(p, slope)
    g.painted(name, p, faces, paint, g.surface_material(grain=0.3, coat=0.0, emit=2.0, bump_scale=9.0))


def haze(img, colour, top, bottom):
    """Aerial perspective: tint towards the sky colour, more the lower the pixel."""
    a = np.array(img).astype(float)
    h = a.shape[0]
    k = np.linspace(0, 1, h)[:, None, None]
    amount = top + (bottom - top) * k ** 1.6
    a[..., :3] = a[..., :3] * (1 - amount) + rgb(colour) * amount
    return Image.fromarray((a + 0.5).astype(np.uint8), 'RGBA')


def pine_mesh(mat, trunk, seed):
    """A fir of stacked, ragged skirts, one unit tall."""
    rnd = random.Random(seed)
    verts, faces = [], []
    tiers, sides = 5, 11
    for t in range(tiers):
        base = 0.1 + t * 0.15
        top = base + 0.34 - t * 0.012
        r = 0.3 * (1 - t / (tiers + 0.6))
        start = len(verts)
        for i in range(sides):
            a = math.tau * i / sides + t * 0.7
            jag = 1.0 if i % 2 == 0 else 0.62
            verts.append((r * jag * math.cos(a) * rnd.uniform(0.85, 1.15), r * jag * math.sin(a), base - (0.05 if i % 2 == 0 else 0)))
        verts.append((0, 0, top))
        for i in range(sides):
            faces.append((start + i, start + (i + 1) % sides, start + sides))
    ob = obj_from('pine', verts, faces, mat)
    mesh = ob.data
    bpy.data.objects.remove(ob)
    return mesh


def plant(mesh, at, size, rnd):
    ob = bpy.data.objects.new('p', mesh)
    ob.location = at
    ob.scale = (size, size, size * rnd.uniform(0.9, 1.25))
    ob.rotation_euler = (0, rnd.uniform(-0.05, 0.05), rnd.uniform(0, math.tau))
    bpy.context.scene.collection.objects.link(ob)


def peaks(x, table, base):
    z = np.full(x.shape, base, float)
    for cx, h, w, pw in table:
        z = np.maximum(z, base + (h - base) * np.clip(1 - np.abs(x - cx) / w, 0, 1) ** pw)
    return z


def mtn_far():
    """The great peak, snow on its shoulders, rose where the sun still finds it."""
    suns('#5A78A8', 0.75, [((0.92, -0.35, 0.3), 3.6, (1.0, 0.56, 0.36)), ((-0.6, -0.7, 0.35), 0.5, (0.5, 0.66, 1.0))])
    import geodes as g

    def height(x, y):
        p = np.stack([x, y, np.zeros_like(x)], 1)
        warp = x + 0.35 * g.fbm(p, 0.7, 3, 3)
        z = peaks(warp, ((0.7, 4.3, 3.9, 1.25), (-2.7, 2.7, 2.5, 1.1), (-4.9, 2.2, 2.0, 1.0), (3.7, 2.5, 2.2, 1.1),
                         (5.5, 1.9, 1.8, 1.0)), 0.75)
        env = np.clip(1 - (np.abs(y) / 1.6) ** 1.25, 0, 1)
        rough = ridge(g, p, 0.95, 5, 21) - 0.55
        return np.maximum(0.0, z * env + rough * np.clip(z, 0, 3) * 0.55 * np.clip(env * 2, 0, 1)) + 0.02

    def paint(p, slope):
        pt = g.Paint(len(p), '#46586E', rough=0.8, metal=0.0)
        pt.put(g.smooth(-0.2, 0.4, g.fbm(p, 2.0, 4, 8)), '#5A6478')
        pt.put(g.smooth(0.0, 0.5, g.fbm(p * np.array([1, 1, 4.0]), 1.4, 4, 12)), '#33465C')
        line = p[:, 2] + 0.55 * g.fbm(p, 1.6, 4, 30) - 0.12 * slope
        pt.put(g.smooth(1.95, 2.25, line), '#F2E6E2', rough=0.5)
        return pt

    terrain(g, 'far', -6.2, 6.2, -1.7, 1.7, 620, 200, height, paint)
    cam_img = shoot_rect(-6.0, 6.0, 0.0, 4.9, 960)
    cam_img = haze(cam_img, '#D98A78', 0.04, 0.82)
    save(cam_img, 'mtn-far', quality=74, alpha_quality=80)


def shoot_rect(x0, x1, v0, v1, px):
    """Render the screen rectangle of the current (workshop-rig, orthographic) scene."""
    scene = bpy.context.scene
    cam = scene.camera
    w, h = x1 - x0, v1 - v0
    res = (px, max(1, round(px * h / w)))
    scene.render.resolution_x, scene.render.resolution_y = res
    cam.data.ortho_scale = max(w, h)
    q = cam.rotation_euler.to_matrix()
    base = cam.location.copy()
    cam.location = base + q @ Vector(((x0 + x1) / 2, (v0 + v1) / 2, 0))
    with tempfile.TemporaryDirectory() as tmp:
        scene.render.filepath = os.path.join(tmp, 'r.png')
        bpy.ops.render.render(write_still=True)
        img = Image.open(scene.render.filepath).convert('RGBA')
    cam.location = base
    return img


# The place the light is seen from below: a cleft in the middle ridge (world x, z).
GLINT = (0.95, 1.86)


def screen_v(y, z, tilt=4.0):
    a = math.radians(tilt)
    return z * math.cos(a) + y * math.sin(a)


def mtn_mid():
    """A forested shoulder with a rocky cleft where something shines."""
    suns('#3E6E8C', 0.8, [((0.9, -0.4, 0.34), 2.9, (1.0, 0.58, 0.32)), ((-0.6, -0.7, 0.3), 0.55, (0.36, 0.72, 0.9))])
    import geodes as g

    def height(x, y):
        p = np.stack([x, y, np.zeros_like(x)], 1)
        z = peaks(x + 0.3 * g.fbm(p, 0.8, 3, 41), ((GLINT[0] + 0.1, 2.55, 3.4, 1.0), (-3.6, 2.05, 2.6, 1.0), (4.6, 2.2, 2.4, 1.0)), 0.95)
        env = np.clip(1 - (np.abs(y) / 1.2) ** 1.5, 0, 1)
        rough = ridge(g, p, 1.3, 4, 51) - 0.55
        return np.maximum(0.0, (z + rough * 0.75) * env) + 0.02

    def paint(p, slope):
        pt = g.Paint(len(p), '#1E4A46', rough=0.85, metal=0.0)
        pt.put(g.smooth(-0.2, 0.4, g.fbm(p, 2.4, 4, 61)), '#2C5C48')
        rock = g.smooth(1.5, 2.6, slope + 0.6 * g.fbm(p, 3, 3, 64))
        pt.put(rock, '#6A5460')
        near = np.sqrt(((p[:, 0] - GLINT[0]) / 0.75) ** 2 + ((p[:, 2] - GLINT[1]) / 0.55) ** 2)
        pt.put(1 - g.smooth(0.7, 1.1, near + 0.25 * g.fbm(p, 4, 3, 66)), '#8A6A60')
        return pt

    terrain(g, 'mid', -6.2, 6.2, -1.3, 1.3, 620, 150, height, paint)
    rnd = random.Random(5)
    greens = [rig.material('fir' + str(i), c, rough=0.85) for i, c in enumerate(('#12403A', '#1A5042', '#0E3434'))]
    firs = [pine_mesh(greens[i % 3], None, 10 + i) for i in range(5)]
    spots = 0
    while spots < 640:
        x, y = rnd.uniform(-6, 6), rnd.uniform(-1.15, 0.35)
        z = float(height(np.array([x]), np.array([y]))[0])
        if ((x - GLINT[0]) / 0.75) ** 2 + ((z - GLINT[1]) / 0.65) ** 2 < 1 or z > 2.25 + rnd.random() * 0.3:
            continue
        spots += 1
        plant(rnd.choice(firs), (x, y, z - 0.04), rnd.uniform(0.2, 0.38), rnd)
    # the cleft: boulders leaning round a dark mouth, lit from within
    stone = rig.material('cleft', '#7A5A58', rough=0.8)
    dark = rig.material('mouth', '#1A0E14', rough=1.0)
    front = -0.75

    def boulder(x, z, r, y):
        d, faces = g.sphere(3)
        v = d * (1 + 0.3 * g.fbm(d, 1.8, 3, int(x * 37 + z * 11) % 40))[:, None] * r
        obj_from('b', v + np.array([x, y, z]), faces, stone)

    boulder(GLINT[0] - 0.36, GLINT[1] - 0.06, 0.24, front - 0.25)
    boulder(GLINT[0] + 0.36, GLINT[1] - 0.1, 0.27, front - 0.2)
    boulder(GLINT[0] - 0.12, GLINT[1] + 0.3, 0.2, front - 0.18)
    boulder(GLINT[0] + 0.2, GLINT[1] + 0.28, 0.18, front - 0.2)
    boulder(GLINT[0], GLINT[1] - 0.34, 0.24, front - 0.22)
    d, faces = g.sphere(3)
    obj_from('mouth', d * np.array([0.3, 0.1, 0.28]) + np.array([GLINT[0], front - 0.22, GLINT[1]]), faces, dark, True)
    for dx, dz, ln, lean, c in ((0.0, -0.14, 0.34, 0.0, '#8CFFE8'), (-0.13, -0.15, 0.22, -0.5, '#FFD860'), (0.13, -0.15, 0.24, 0.5, '#FFD860')):
        shard((GLINT[0] + dx, front - 0.42, GLINT[1] + dz), (lean, -0.1, 1), ln, ln * 0.2,
              rig.material('spark', c, rough=0.1, emit=c, emit_strength=2.2))
    point_light((GLINT[0], front - 0.8, GLINT[1]), 24, (0.6, 1.0, 0.8), 0.2)
    img = shoot_rect(-6.0, 6.0, 0.0, 3.3, 1024)
    img = haze(img, '#8E7480', 0.08, 0.34)
    print('glint frac', (GLINT[0] + 6) / 12, 1 - screen_v(front - 0.3, GLINT[1]) / 3.3, flush=True)
    save(bloom(img, 0.6, 0.008, 200), 'mtn-mid', quality=76, alpha_quality=80)


def cabin():
    """The workshop seen from across the valley: a log cabin with a shingled roof and lit windows.

    A picture of its own (not part of mtn-near) so it stays crisp on a phone.
    """
    ws = suns('#46688A', 0.75, [((0.75, -0.62, 0.5), 2.9, (1.0, 0.68, 0.44)), ((-0.85, -0.4, 0.28), 1.0, (0.4, 0.66, 1.0)),
                                ((0.7, 0.55, 0.45), 3.0, (1.0, 0.5, 0.26))])
    rnd = random.Random(12)
    W, D, H, base = 1.5, 1.05, 0.76, 0.12
    front, side = -D / 2, W / 2
    logs = [ws.wood('#5A2A10', '#A8541F', '#E08A44', along='x', fine=13),
            ws.wood('#4A210C', '#8E4218', '#C87436', along='x', fine=11)]
    cross = [ws.wood('#4A210C', '#96461A', '#CC7838', along='y', fine=12),
             ws.wood('#3E1C0A', '#7E3A14', '#B4642C', along='y', fine=10)]
    end = ws.mat('#E8B070', rough=0.6)
    heart = ws.mat('#A8602C', rough=0.6)
    beam = ws.wood('#2E1408', '#5C2C12', '#8E4C22', along='z', fine=10)
    plank = ws.wood('#8A4A1C', '#C47C38', '#EAA860', along='z', fine=18)
    trim = ws.mat('#FFE4B0', rough=0.45)
    tiles = [ws.mat(c, rough=0.5, coat=0.25) for c in ('#C23E22', '#A82E1C', '#D85A2C', '#8E2418')]
    teal = ws.mat('#12968A', rough=0.35, coat=0.4)
    stones = [ws.stone(a_, b_, c_, 7) for a_, b_, c_ in (('#3E3440', '#7A6670', '#B8A4A0'), ('#4A3A34', '#8E7264', '#C8AC94'))]
    glass = ws.mat('#FFC860', rough=0.25, emit='#FF9A18', es=1.5)
    frame = ws.mat('#3A1A0A', rough=0.6)
    brass = ws.gold()

    def disc(x, y, z, r, m, along='y'):
        sc = (1, 0.25, 1) if along == 'y' else (0.25, 1, 1)
        ws.ball(x, z, r, m, y, sc, 3)

    # footing of rounded river stones
    ws.box(0, base / 2, W * 0.98, base, ws.mat('#2A1C18'), y=0, d=D * 0.98, bevel=0.02)
    for i in range(12):
        x = -side + (i + 0.5) * W / 12
        ws.ball(x, base * 0.5, 0.085, stones[i % 2], front - 0.02 + rnd.uniform(-0.015, 0.015), (1.05, 0.7, 0.8), 3)
    for i in range(8):
        y = front + (i + 0.5) * D / 8
        ws.ball(side + 0.02, base * 0.5, 0.085, stones[(i + 1) % 2], y, (0.7, 1.05, 0.8), 3)

    # log walls, crossing at the corners
    ws.box(0, base + H / 2, W - 0.1, H, frame, y=0, d=D - 0.1, bevel=0.01)
    rows, rad = 7, H / 7 / 2
    for i in range(rows):
        z = base + rad + i * rad * 2
        ws.tube([(-side - 0.09, front, z), (side + 0.09, front, z)], rad * 1.04, logs[i % 2])
        for x in (-side - 0.092, side + 0.092):
            disc(x, front, z, rad * 0.98, end, 'x')
        ws.tube([(side, front - 0.09, z + rad), (side, D / 2 + 0.06, z + rad)], rad * 1.04, cross[i % 2])
        disc(side, front - 0.093, z + rad, rad * 0.98, end)
        disc(side, front - 0.1, z + rad, rad * 0.5, heart)

    # gables of upright boards
    peak = base + H + 0.66
    for y in (front + 0.02, D / 2 - 0.02):
        ws.prism([(-side, base + H), (side, base + H), (0, peak - 0.03)], plank, y, 0.04, 0.006)
    for i in range(-5, 6):
        x = i * 0.13
        top = base + H + (peak - 0.05 - base - H) * (1 - abs(x) / side)
        ws.box(x + 0.065, (base + H + top) / 2, 0.012, max(0.02, top - base - H), beam, y=front - 0.004, d=0.012, bevel=0.002)
    ws.tube([(-side - 0.05, front - 0.04, base + H + 0.03), (side + 0.05, front - 0.04, base + H + 0.03)], 0.04, beam)

    # the roof: rows of shingles down both slopes
    eave_x, eave_z = side + 0.2, base + H - 0.05
    slope = math.atan2(peak + 0.03 - eave_z, eave_x)
    length = math.hypot(eave_x, peak + 0.03 - eave_z)
    y0, y1 = front - 0.17, D / 2 + 0.14
    for sgn in (-1, 1):
        ws.box(sgn * eave_x / 2, (eave_z + peak + 0.03) / 2 - 0.025, length, 0.04, beam, y=(y0 + y1) / 2,
               d=y1 - y0 - 0.03, bevel=0.01, rot=sgn * slope)
        nrows = 8
        for r in range(nrows):
            t = (r + 0.5) / nrows   # 0 at the eave, 1 at the ridge
            x = sgn * eave_x * (1 - t)
            z = eave_z + (peak + 0.03 - eave_z) * t + 0.012
            y = y0 + (0.06 if r % 2 else 0.0)
            while y < y1 - 0.02:
                wide = min(rnd.uniform(0.11, 0.16), y1 - y)
                ws.box(x + sgn * math.sin(slope) * 0.016, z + math.cos(slope) * 0.016, length / nrows * 1.3, 0.032,
                       tiles[rnd.randrange(4)], y=y + wide / 2, d=wide - 0.012, bevel=0.01, rot=sgn * (slope - 0.07))
                y += wide
        # barge boards along the front gable
        ws.tube([(sgn * (eave_x + 0.02), y0, eave_z), (0, y0, peak + 0.05)], 0.036, trim)
        ws.ball(sgn * (eave_x + 0.02), eave_z, 0.05, brass, y0)
    ws.tube([(0, y0 - 0.02, peak + 0.075), (0, y1, peak + 0.075)], 0.05, beam)
    ws.ball(0, peak + 0.11, 0.055, brass, y0 - 0.02)
    ws.crystal(0, peak + 0.13, 0.09, 0.2, ws.gem('#3FF0DC', 1.4), y0 - 0.02)

    # chimney
    cx, cy = 0.46, 0.16
    for i in range(9):
        z = base + H + 0.12 + i * 0.082
        for j, dx in enumerate((-0.06, 0.06)):
            off = 0.025 if i % 2 else -0.025
            ws.box(cx + dx + off * (1 if j else -1) * 0.4, z, 0.125, 0.078, stones[(i + j) % 2], y=cy, d=0.22, bevel=0.022)
    chimney_top = base + H + 0.12 + 9 * 0.082
    ws.box(cx, chimney_top, 0.31, 0.06, stones[0], y=cy, d=0.29, bevel=0.015)
    ws.box(cx, chimney_top + 0.055, 0.13, 0.07, tiles[3], y=cy, d=0.13, bevel=0.015)

    def window(x, z, w, h, shutters=True):
        y = front - rad
        ws.box(x, z, w + 0.075, h + 0.075, trim, y=y - 0.005, d=0.045, bevel=0.012)
        ws.box(x, z, w, h, glass, y=y - 0.03, d=0.02, bevel=0.004)
        ws.box(x, z, 0.022, h, frame, y=y - 0.045, d=0.012, bevel=0.002)
        ws.box(x, z, w, 0.022, frame, y=y - 0.045, d=0.012, bevel=0.002)
        ws.box(x, z - h / 2 - 0.05, w + 0.13, 0.038, beam, y=y - 0.03, d=0.09, bevel=0.01)
        if shutters:
            for sgn in (-1, 1):
                sx = x + sgn * (w / 2 + 0.085)
                ws.box(sx, z, 0.085, h + 0.04, teal, y=y - 0.025, d=0.03, bevel=0.012)
                for k in (-0.3, 0, 0.3):
                    ws.box(sx, z + k * h, 0.062, 0.016, frame, y=y - 0.043, d=0.008, bevel=0.002)
        green = ws.mat('#2E7A38', rough=0.6)
        ws.foliage(x, z - h / 2 - 0.035, w * 0.42, green, y - 0.07, n=16, seed=int(x * 50) + 40, size=0.05)
        for i in range(5):
            ws.ball(x + (i - 2) * w * 0.2, z - h / 2 - 0.02 + rnd.uniform(-0.012, 0.018), 0.022,
                    ws.mat(('#FF6A5A', '#FFD060', '#FF9AC0')[i % 3], emit=('#FF6A5A', '#FFD060', '#FF9AC0')[i % 3], es=0.3),
                    y - 0.11)

    window(-0.46, base + 0.43, 0.27, 0.28)
    window(0.47, base + 0.43, 0.27, 0.28)

    # the arched door with its step
    y = front - rad
    ws.box(0, base + 0.24, 0.31, 0.48, trim, y=y, d=0.05, bevel=0.012)
    ws.ball(0, base + 0.48, 0.155, trim, y, (1, 0.17, 1))
    ws.box(0, base + 0.23, 0.24, 0.46, plank, y=y - 0.025, d=0.04, bevel=0.01)
    ws.ball(0, base + 0.46, 0.12, plank, y - 0.025, (1, 0.17, 1))
    for dx in (-0.04, 0.04):
        ws.box(dx, base + 0.24, 0.008, 0.44, frame, y=y - 0.047, d=0.006, bevel=0.001)
    for dz in (0.12, 0.34):
        ws.box(-0.02, base + dz, 0.19, 0.028, frame, y=y - 0.05, d=0.01, bevel=0.004)
    ws.ball(0.07, base + 0.24, 0.024, brass, y - 0.065)
    ws.ball(0, base + 0.47, 0.055, glass, y - 0.04, (1, 0.3, 1))
    ws.box(0, base - 0.025, 0.46, 0.06, stones[1], y=y - 0.09, d=0.18, bevel=0.022)
    ws.box(0, base - 0.085, 0.58, 0.06, stones[0], y=y - 0.16, d=0.18, bevel=0.022)

    # round window in the gable
    z = base + H + 0.27
    ws.ball(0, z, 0.115, glass, front - 0.01, (1, 0.25, 1))
    ws.tube([(0.125 * math.cos(math.tau * i / 24), front - 0.035, z + 0.125 * math.sin(math.tau * i / 24)) for i in range(24)],
            0.028, trim, closed=True)
    ws.box(0, z, 0.018, 0.23, frame, y=front - 0.045, d=0.012, bevel=0.002)
    ws.box(0, z, 0.23, 0.018, frame, y=front - 0.045, d=0.012, bevel=0.002)

    # a side window
    sx = side + rad
    ws.box(sx, base + 0.45, 0.045, 0.31, trim, y=0.04, d=0.33, bevel=0.012)
    ws.box(sx + 0.018, base + 0.45, 0.02, 0.24, glass, y=0.04, d=0.26, bevel=0.004)
    ws.box(sx + 0.03, base + 0.45, 0.012, 0.24, frame, y=0.04, d=0.022, bevel=0.002)
    ws.box(sx + 0.03, base + 0.45, 0.012, 0.022, frame, y=0.04, d=0.26, bevel=0.002)

    # lamp post, woodpile, barrel, shrubs and the stones that glow by the door
    lx, ly = -side - 0.2, front - 0.2
    ws.tube([(lx, ly, -0.02), (lx, ly, 0.66), (lx + 0.06, ly, 0.74), (lx + 0.16, ly, 0.72)], 0.024, beam)
    ws.box(lx + 0.16, 0.6, 0.095, 0.12, glass, y=ly, d=0.095, bevel=0.012)
    ws.prism([(lx + 0.09, 0.66), (lx + 0.23, 0.66), (lx + 0.16, 0.73)], brass, ly, 0.13, 0.008)
    ws.box(lx + 0.16, 0.53, 0.115, 0.022, brass, y=ly, d=0.115, bevel=0.005)
    for row, count in enumerate((4, 3, 2)):
        for i in range(count):
            px = side + 0.2 + row * 0.055 + i * 0.11
            pz = 0.06 + row * 0.095
            ws.tube([(px, -0.33, pz), (px, 0.12, pz)], 0.055, cross[(row + i) % 2])
            disc(px, -0.335, pz, 0.053, end)
            disc(px, -0.345, pz, 0.026, heart)
    ws.lathe(-side - 0.02, 0, [(0.01, 0), (0.1, 0), (0.125, 0.13), (0.1, 0.26), (0.01, 0.26)], plank, front - 0.14, 20)
    for hz in (0.06, 0.2):
        ws.lathe(-side - 0.02, hz, [(0.12, 0), (0.127, 0.01), (0.12, 0.025)], frame, front - 0.14, 20)
    greens = [ws.mat(c, rough=0.7) for c in ('#1F5A36', '#3E8A3C', '#154430')]
    for i, (px, py, pz, r) in enumerate(((-side - 0.34, 0.05, 0.12, 0.2), (-side - 0.22, -0.2, 0.06, 0.13), (side + 0.58, -0.1, 0.09, 0.17),
                                         (side + 0.3, 0.3, 0.14, 0.2), (-side - 0.1, 0.4, 0.2, 0.2))):
        ws.foliage(px, pz, r, greens[i % 3], py, n=46, seed=60 + i, size=0.09)
    for i, (px, c, ln) in enumerate(((0.25, '#2FE8D0', 0.2), (0.31, '#FFC030', 0.13), (-0.25, '#FF6A8A', 0.14), (-0.7, '#2FE8D0', 0.12))):
        ws.crystal(px, 0.0, ln * 0.4, ln, ws.gem(c, 0.9), front - 0.22, lean=(px > 0) * 0.3 - 0.15)

    # a low apron of earth and stepping stones, so it sits on the slope
    ws.ball(0.06, -0.14, 1.0, ws.stone('#14261C', '#24402A', '#3E5A34', 6), 0.0, (1.12, 0.82, 0.14), 5)
    for i, (px, py) in enumerate(((0.02, -0.82), (0.1, -0.98), (-0.02, -0.7))):
        ws.ball(px, -0.03 - i * 0.02, 0.075, stones[1], py, (1.4, 1.0, 0.3), 3)

    # turn the whole house to show its side
    turn = math.radians(-27)
    spin = Matrix.Rotation(turn, 4, 'Z')
    bpy.context.view_layer.update()
    for ob in bpy.context.scene.collection.objects:
        if ob.type in ('MESH', 'CURVE'):
            ob.matrix_world = spin @ ob.matrix_world

    def lamp(x, y, z, energy, radius=0.06):
        point_light(tuple(spin @ Vector((x, y, z))), energy, (1.0, 0.6, 0.22), radius)

    for x in (-0.46, 0.47):
        lamp(x, front - 0.32, base + 0.38, 3.4)
    lamp(0, front - 0.3, base + 0.56, 1.6)
    lamp(side + 0.3, 0.04, base + 0.4, 2.0)
    lamp(lx + 0.16, ly - 0.12, 0.6, 3.0)

    x0, x1, v0, v1 = -1.4, 1.5, -0.4, 2.1
    img = shoot_rect(x0, x1, v0, v1, 520)
    img = bloom(keyline(img, 1.8), 0.45, 0.016, 210)
    top = spin @ Vector((cx, cy, chimney_top + 0.09))
    foot = spin @ Vector((0, 0, 0))
    print('cabin chimney frac', (top.x - x0) / (x1 - x0), 1 - (screen_v(top.y, top.z, 4.0) - v0) / (v1 - v0),
          'foot', (foot.x - x0) / (x1 - x0), 1 - (screen_v(foot.y, foot.z, 4.0) - v0) / (v1 - v0), flush=True)
    print('cabin bbox', img.getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox(), img.size, flush=True)
    img = img.resize((440, round(440 * img.height / img.width)), Image.LANCZOS)
    save(img, 'cabin', quality=84, alpha_quality=85)


CABIN = (-1.85, -0.35)


def mtn_near():
    """The home slope: the lit workshop, the path up the mountain and tall firs."""
    ws = suns('#2E5668', 0.85, [((0.88, -0.45, 0.4), 1.9, (1.0, 0.55, 0.3)), ((-0.5, -0.75, 0.45), 0.7, (0.4, 0.66, 0.9))])
    import geodes as g

    def height(x, y):
        p = np.stack([x, y, np.zeros_like(x)], 1)
        z = peaks(x, ((-5.4, 1.5, 3.4, 0.9), (-1.85, 0.7, 2.4, 0.7), (5.0, 1.75, 4.2, 0.9)), 0.42)
        z = z + 0.14 * g.fbm(p, 1.2, 4, 71)
        front = np.clip((y + 1.4) / 1.4, 0, 1) ** 0.6
        back = np.clip((1.0 - y) / 0.5, 0, 1)
        return z * front * back + 0.02

    def path_x(z):
        return -1.85 + 1.5 * np.sin(np.clip(z, 0, 1) * 2.6) * np.clip(1 - z / 1.4, 0, 1) + (1 - np.clip(z / 0.75, 0, 1)) * 0.9

    def paint(p, slope):
        pt = g.Paint(len(p), '#25422C', rough=0.9, metal=0.0)
        pt.put(g.smooth(-0.1, 0.5, g.fbm(p, 2.6, 4, 81)), '#3A5A2E')
        pt.put(g.smooth(0.15, 0.6, g.fbm(p, 6.0, 3, 82)), '#1A3024')
        low = p[:, 2] + 0.4 * (p[:, 1] + 0.3)
        trail = (1 - g.smooth(0.13, 0.26, np.abs(p[:, 0] - path_x(low)) + 0.06 * g.fbm(p, 5, 3, 84))) * (p[:, 1] < -0.45)
        pt.put(trail, '#A06C42')
        return pt

    terrain(g, 'near', -6.2, 6.2, -1.45, 1.0, 560, 150, height, paint)
    cz = float(height(np.array([CABIN[0]]), np.array([CABIN[1]]))[0])
    point_light((CABIN[0], CABIN[1] - 0.6, cz + 0.45), 20, (1.0, 0.62, 0.26), 0.3)
    rnd = random.Random(9)
    greens = [rig.material('fir' + str(i), c, rough=0.85) for i, c in enumerate(('#0E2E28', '#153C2C', '#0A2626'))]
    firs = [pine_mesh(greens[i % 3], None, 30 + i) for i in range(6)]
    groups = ((-5.6, -3.0, 40, 0.55, 1.15), (2.5, 6.1, 66, 0.6, 1.35), (-3.3, -2.75, 6, 0.4, 0.7), (-0.75, 0.0, 5, 0.3, 0.55),
              (-6.0, 6.0, 90, 0.14, 0.3))
    for x0, x1, n, s0, s1 in groups:
        for _ in range(n):
            x, y = rnd.uniform(x0, x1), rnd.uniform(-1.0, 0.8)
            if abs(x - CABIN[0]) < 1.25 and y < 0.2:
                y = rnd.uniform(0.3, 0.8)
            z = float(height(np.array([x]), np.array([y]))[0])
            plant(rnd.choice(firs), (x, y, z - 0.06), rnd.uniform(s0, s1), rnd)
    # boulders by the path and a few wild crystals that hint at what the mountain holds
    stone = rig.material('rock', '#6A5A68', rough=0.8)
    for i in range(46):
        x, y = rnd.uniform(-6, 6), rnd.uniform(-1.25, -0.4)
        z = float(height(np.array([x]), np.array([y]))[0])
        d, faces = g.sphere(2)
        r = rnd.uniform(0.04, 0.13)
        obj_from('b', d * (1 + 0.35 * g.fbm(d, 2.0, 2, i))[:, None] * np.array([r, r, r * 0.72]) + np.array([x, y, z]), faces, stone)
    img = shoot_rect(-6.0, 6.0, -0.45, 2.75, 1024)
    img = haze(img, '#1C2430', 0.0, 0.55)
    print('cabin ground frac', (CABIN[0] + 6) / 12, 1 - (screen_v(CABIN[1] - 0.3, cz) + 0.45) / 3.2, flush=True)
    save(bloom(img, 0.7, 0.012, 190), 'mtn-near', quality=76, alpha_quality=80)


def cloud():
    """A long bank of sunset cloud, lit warm from beneath."""
    w, h = 768, 256
    rs = np.random.RandomState(4)

    def noise(cells_x, cells_y):
        base = Image.fromarray((rs.rand(cells_y, cells_x) * 255).astype(np.uint8), 'L')
        return np.array(base.resize((w, h), Image.BICUBIC)).astype(float) / 255

    n = noise(7, 5) * 0.5 + noise(16, 11) * 0.28 + noise(36, 24) * 0.15 + noise(80, 52) * 0.07
    yy, xx = np.mgrid[0:h, 0:w]
    u, v = xx / w, yy / h
    shape = np.zeros((h, w))
    for cx, cy, rx, ry, k in ((0.28, 0.52, 0.27, 0.2, 1.0), (0.52, 0.6, 0.36, 0.13, 0.9), (0.72, 0.42, 0.22, 0.19, 0.95),
                              (0.42, 0.34, 0.14, 0.13, 0.8), (0.82, 0.68, 0.16, 0.08, 0.7), (0.14, 0.7, 0.13, 0.07, 0.7)):
        shape = np.maximum(shape, k * np.clip(1 - ((u - cx) / rx) ** 2 - ((v - cy) / ry) ** 2, 0, 1))
    alpha = np.clip((shape * 1.5 + (n - 0.55) * 1.7) * 1.35 - 0.12, 0, 1)
    alpha *= np.clip((0.5 - np.abs(u - 0.5)) * 8, 0, 1) * np.clip((0.5 - np.abs(v - 0.5)) * 7, 0, 1)
    # light from below: brightest where the cloud thins towards its underside
    below = np.roll(alpha, -18, axis=0)
    lit = np.clip((alpha - below) * 2.4, 0, 1)
    col = rgb('#8A5A72') * (1 - v[..., None]) + rgb('#D9746A') * v[..., None]
    col = col * (1 - lit[..., None]) + rgb('#FFC27A') * lit[..., None]
    out = np.dstack([col, alpha * 235])
    img = Image.fromarray((out + 0.5).astype(np.uint8), 'RGBA').filter(ImageFilter.GaussianBlur(0.8))
    save(img, 'cloud', quality=60, alpha_quality=60)


# ====================================================================== where it is found
def ground(front):
    """An earth mound split open around the geode. `front` renders only what lies before it."""
    ws = suns('#4A6A8A', 0.75, [((0.85, -0.45, 0.5), 2.4, (1.0, 0.6, 0.34)), ((-0.6, -0.65, 0.5), 0.8, (0.45, 0.72, 0.95))])
    import geodes as g
    scene = bpy.context.scene
    a = math.radians(15.0)
    scene.camera.location = (0, -400 * math.cos(a), 400 * math.sin(a))
    scene.camera.rotation_euler = (math.radians(90) - a, 0, 0)

    def height(x, y):
        p = np.stack([x, y, np.zeros_like(x)], 1)
        mound = 1.5 * np.exp(-((x / 2.7) ** 2)) + 0.45 + 0.5 * np.clip((np.abs(x) - 2.6) / 2.5, 0, 1)
        hollow = 0.55 * np.exp(-((x / 1.0) ** 2) - ((y - 0.1) / 0.8) ** 2)
        front_edge = np.clip((y + 1.7) / 1.3, 0, 1) ** 0.7
        back = np.clip((1.7 - y) / 1.0, 0, 1)
        return np.maximum(0, (mound - hollow + 0.2 * g.fbm(p, 1.3, 4, 91) + 0.07 * g.fbm(p, 4.5, 3, 92)) * front_edge * back) + 0.02

    def paint(p, slope):
        pt = g.Paint(len(p), '#6A3E2A', rough=0.85, metal=0.0)
        pt.put(g.smooth(-0.2, 0.4, g.fbm(p, 2.2, 4, 93)), '#8A5434')
        pt.put(g.smooth(0.1, 0.55, g.fbm(p, 5.5, 3, 94)), '#46261E')
        turf = g.smooth(1.1, 1.7, np.abs(p[:, 0]) + 0.7 * g.fbm(p, 1.6, 3, 95))
        pt.put(turf, '#3C6030')
        pt.put(turf * g.smooth(0.0, 0.5, g.fbm(p, 6, 3, 96)), '#58803A')
        s, _, a_, _ = g.voronoi(p, 9, 14)
        pt.put((s < 0.3) & (a_ > 0.8), '#B08862')
        return pt

    rnd = random.Random(17)
    if not front:
        terrain(g, 'mound', -4.6, 4.6, -1.7, 1.7, 420, 170, height, paint)

    def stone(x, y, r, colour, squash=0.7, seed=0, lift=0.0):
        z = float(height(np.array([x]), np.array([y]))[0])
        d, faces = g.sphere(4)
        v = d * (1 + 0.28 * g.fbm(d, 1.7, 3, seed))[:, None] * np.array([r, r, r * squash])
        obj_from('st', v + np.array([x, y, z + r * 0.2 + lift]), faces, rig.material('st' + colour, colour, rough=0.75))

    blade = rig.material('blade', '#4E7A32', rough=0.7)
    blade2 = rig.material('blade2', '#86A23C', rough=0.7)

    def tuft(x, y, size):
        z = float(height(np.array([x]), np.array([y]))[0])
        for k in range(14):
            lean = rnd.uniform(-0.7, 0.7)
            ln = size * rnd.uniform(0.5, 1.0)
            shard((x + rnd.uniform(-0.1, 0.1), y + rnd.uniform(-0.1, 0.1), z - 0.04), (lean, rnd.uniform(-0.3, 0.3), 1), ln,
                  ln * 0.06, blade if k % 3 else blade2, sides=3, tip=0.8)

    if front:
        # the near edge of the hole: stones and grass that hide the foot of the rock
        for i, (x, r) in enumerate(((-1.55, 0.3), (-0.95, 0.24), (-0.42, 0.18), (0.12, 0.22), (0.62, 0.17), (1.08, 0.27), (1.7, 0.33))):
            stone(x, -0.95 + rnd.uniform(-0.1, 0.1), r, ('#9A6A50', '#7A5248', '#B08060')[i % 3], seed=i + 3)
        for x in (-2.3, -1.2, 1.35, 2.4):
            tuft(x, -1.15, 0.55)
        for i in range(30):
            stone(rnd.uniform(-2.2, 2.2), rnd.uniform(-1.45, -0.8), rnd.uniform(0.03, 0.08), '#B89070', seed=i)
    else:
        for i in range(46):
            x = rnd.choice((-1, 1)) * rnd.uniform(1.25, 4.3)
            stone(x, rnd.uniform(-1.0, 1.0), rnd.uniform(0.06, 0.24), ('#8A6458', '#6A4A44', '#A87C62')[i % 3], seed=i)
        for i in range(70):
            stone(rnd.uniform(-2.2, 2.2), rnd.uniform(-0.7, 0.9), rnd.uniform(0.025, 0.09), ('#A87C62', '#5A3A30')[i % 2], seed=i)
        for i in range(60):
            x = rnd.choice((-1, 1)) * rnd.uniform(1.5, 4.4)
            tuft(x, rnd.uniform(-0.9, 0.9), rnd.uniform(0.25, 0.55))
        # small crystals studding the broken earth
        geo = gems(0.55)
        for x, y, key, ln in ((-2.25, -0.55, 'teal', 0.62), (2.05, -0.35, 'amber', 0.55), (-1.45, 0.6, 'amber', 0.4),
                              (2.9, 0.1, 'rose', 0.42), (-3.3, 0.2, 'rose', 0.4)):
            z = float(height(np.array([x]), np.array([y]))[0])
            for k in range(5):
                lean = (k - 2) * 0.32 + rnd.uniform(-0.1, 0.1)
                shard((x + lean * 0.15, y, z - 0.06), (lean, -0.25, 1), ln * (1 - abs(k - 2) * 0.22), ln * 0.13,
                      geo[key][k % 2], twist=rnd.random())
    img = shoot_rect(-4.0, 4.0, -0.9, 3.0, 960)
    img = haze(img, '#1A1018', 0.0, 0.3)
    print('mound centre v-frac', 1 - (screen_v(0.0, float(height(np.array([0.0]), np.array([0.0]))[0]), 15.0) + 0.9) / 3.9, flush=True)
    save(keyline(img, 1.4, strength=0.7), 'lip' if front else 'ground', quality=74, alpha_quality=80)


# ====================================================================== the workshop
def workshop():
    import workshops as ws
    ws.OUT = OUT
    return ws


def wall():
    """Deep teal boards, lit from the lantern side, with honey beams."""
    ws = workshop()
    ws.reset(tilt=0, ambient=0.6, samples=24, key=2.2, rims=False)
    rnd = random.Random(8)
    boards = [ws.wood(a, b, c, along='z', fine=f, rough=0.5) for a, b, c, f in (
        ('#06383C', '#0E5A5A', '#17756E', 9), ('#08424A', '#12686A', '#1E8A7E', 11), ('#052F36', '#0B4C52', '#126460', 13))]
    brass = ws.gold('#D89A30', 0.35)
    n, total = 14, 9.0
    w = total / n
    for i in range(n):
        x = -total / 2 + w * (i + 0.5)
        ws.box(x, 4.5, w - 0.03, 9.6, boards[rnd.randrange(3)], y=-rnd.uniform(0, 0.03), d=0.2, bevel=0.05)
        for z in (7.55, 0.9):
            ws.nail(x + rnd.uniform(-0.05, 0.05), z, 0.035, brass, -0.14)
    ws.box(0, 4.5, total, 9.6, ws.mat('#021A1C', rough=0.9), y=0.18, d=0.1)
    ws.render('wall', -4.5, 4.5, 0.0, 9.0, 768, quality=66, opaque=True)


# the window's clear opening in its own units: x in [-1.5, 1.5], z from 0 to 2.3, then a half circle
def window():
    ws = workshop()
    ws.reset(tilt=0, ambient=0.6, samples=32, key=2.6)
    timber = ws.wood('#5A2408', '#AE5C1E', '#EC9C44', along='z', fine=13)
    across = ws.wood('#5A2408', '#B46420', '#F2A84C', along='x', fine=13)
    g = ws.gold('#FFC23A', 0.22)
    arch = [(1.5 * math.cos(math.pi * i / 36), 2.3 + 1.5 * math.sin(math.pi * i / 36)) for i in range(37)]
    opening = [(1.5, 0.0)] + arch + [(-1.5, 0.0)]

    def band(r0, r1, m, y, d):
        for i in range(12):
            a0, a1 = math.pi * i / 12, math.pi * (i + 1) / 12
            pts = [(r0 * math.cos(a0), 2.3 + r0 * math.sin(a0)), (r1 * math.cos(a0), 2.3 + r1 * math.sin(a0)),
                   (r1 * math.cos(a1), 2.3 + r1 * math.sin(a1)), (r0 * math.cos(a1), 2.3 + r0 * math.sin(a1))]
            ws.prism(pts, m, y, d, 0.035)

    band(1.5, 1.92, across, -0.1, 0.3)
    for side in (-1, 1):
        ws.box(side * 1.71, 1.15, 0.42, 2.3, timber, y=-0.1, d=0.3, bevel=0.07)
        ws.box(side * 1.71, 2.3, 0.54, 0.22, across, y=-0.3, d=0.2, bevel=0.06)
        ws.jewel(side * 1.71, 2.3, 0.07, '#2FE0C8', g, -0.44)
    closed = opening + [opening[0]]
    ws.flat_tube(closed, 0.055, g, -0.22, True)
    # glazing bars
    ws.flat_tube([(0, 0), (0, 3.8)], 0.042, timber, 0)
    ws.flat_tube([(-1.5, 2.3), (1.5, 2.3)], 0.052, across, -0.02)
    ws.flat_tube([(-1.5, 1.05), (1.5, 1.05)], 0.038, across, -0.01)
    ws.box(0, -0.18, 4.3, 0.36, across, y=-0.3, d=0.6, bevel=0.1)
    ws.box(0, -0.43, 3.9, 0.16, timber, y=-0.15, d=0.3, bevel=0.05)
    ws.box(0, -0.36, 4.1, 0.05, g, y=-0.55, d=0.06, bevel=0.015)
    for x in (-1.3, 0, 1.3):
        ws.jewel(x, -0.18, 0.08, '#FFB02E', g, -0.63)
    ws.render('window', -2.2, 2.2, -0.56, 4.4, 640, outline=1.4, quality=76)


def shelf_board(ws, width=2.4):
    board = ws.wood('#6A2C0A', '#C06C24', '#F6B058', along='x', fine=12)
    g = ws.gold('#FFC23A', 0.22)
    ws.box(0, -0.09, width, 0.18, board, y=0, d=0.7, bevel=0.06)
    ws.box(0, -0.17, width - 0.1, 0.035, g, y=-0.37, d=0.04, bevel=0.012)
    for x in (-width * 0.36, width * 0.36):
        ws.flat_tube([(x, -0.18), (x, -0.62), (x + 0.08, -0.5), (x + 0.3, -0.2)], 0.045, g, -0.18, False, True)


def shelf_a():
    ws = workshop()
    ws.reset(tilt=7, ambient=0.65, samples=32, key=2.6)
    shelf_board(ws)
    g = ws.gold('#FFC23A', 0.2)
    # a cluster of bright points, a jar of gems and a candle
    for x, h, w, lean, c in ((-0.66, 0.92, 0.3, 0.06, '#17CDB4'), (-0.92, 0.56, 0.22, -0.4, '#FFB429'),
                             (-0.4, 0.62, 0.22, 0.42, '#FF4C78'), (-0.66, 0.4, 0.18, 0.0, '#8CFFF0')):
        ws.crystal(x, 0.02, w, h, ws.gem(c, 0.75), y=-0.05, lean=lean)
    ws.lathe(-0.66, 0, [(0.01, 0), (0.42, 0.0), (0.4, 0.09), (0.01, 0.1)], ws.stone('#5A3A30', '#8A6458', '#B89078', 8), -0.02)
    glass = ws.mat('#D8FFF4', rough=0.04, trans=0.92)
    ws.lathe(0.22, 0, [(0.01, 0), (0.3, 0.0), (0.33, 0.1), (0.33, 0.55), (0.24, 0.66), (0.24, 0.72), (0.01, 0.72)], glass, -0.05)
    ws.lathe(0.22, 0.72, [(0.01, 0), (0.27, 0), (0.27, 0.1), (0.01, 0.12)], g, -0.05)
    rnd = random.Random(6)
    for i in range(22):
        ws.ball(0.22 + rnd.uniform(-0.2, 0.2), 0.07 + rnd.uniform(0, 0.3), 0.08,
                ws.gem(('#FF4C78', '#FFC53A', '#2FE0C8', '#4FB6FF')[i % 4], 0.55), -0.05 + rnd.uniform(-0.12, 0.12), sub=1)
    ws.candle(0.82, 0.0, 0.5, 0.13, -0.05)
    ws.ball(0.82, 0.62, 0.05, ws.glow_mat('#FFC860', 6.0), -0.06, (1, 1, 1.9), 3)
    point_light((0.82, -0.5, 0.72), 6, (1.0, 0.65, 0.3), 0.1)
    ws.render('shelf-a', -1.35, 1.35, -0.72, 1.18, 420, outline=1.4, quality=76)


def shelf_b():
    ws = workshop()
    ws.reset(tilt=7, ambient=0.65, samples=32, key=2.6)
    shelf_board(ws)
    g = ws.gold('#FFC23A', 0.2)
    x = -1.02
    for c, h, w in (('#A8301C', 0.78, 0.17), ('#0E7A74', 0.66, 0.2), ('#D89020', 0.72, 0.15)):
        cover = ws.mat(c, rough=0.45, coat=0.3)
        ws.box(x + w / 2, h / 2, w, h, cover, y=-0.02, d=0.5, bevel=0.035)
        for z in (h * 0.2, h * 0.8):
            ws.box(x + w / 2, z, w * 1.02, 0.035, g, y=-0.28, d=0.02, bevel=0.008)
        x += w + 0.03
    # a geode already opened, resting on a brass stand
    ws.lathe(0.02, 0, [(0.01, 0), (0.34, 0), (0.28, 0.08), (0.12, 0.13), (0.01, 0.13)], g, -0.05)
    rock = ws.stone('#6A2E1C', '#C06838', '#F0A060', 6)
    ws.rock(0.02, 0.46, 0.38, rock, -0.02, seed=9)
    ws.disc(0.02, 0.45, 0.29, ws.mat('#FFE8C0', rough=0.3), -0.36, 0.08)
    ws.disc(0.02, 0.45, 0.22, ws.mat('#3A1440', rough=0.3), -0.4, 0.04)
    for i in range(9):
        a = math.tau * i / 9
        ws.crystal(0.02 + math.cos(a) * 0.19, 0.45 + math.sin(a) * 0.19, 0.11, 0.17, ws.gem('#8CFFF0' if i % 2 else '#2FE0C8', 0.8),
                   y=-0.45, lean=a + math.pi / 2)
    leaves = ws.mat('#3C8A3A', rough=0.45, coat=0.3)
    ws.pot(0.78, 0.0, 0.42, 0.36, ws.stone('#9A3C1C', '#D86830', '#F89858', 14), -0.02)
    ws.foliage(0.78, 0.56, 0.24, leaves, -0.02, 40, 5, 0.17)
    ws.render('shelf-b', -1.35, 1.35, -0.72, 1.18, 420, outline=1.4, quality=76)


def lantern():
    ws = workshop()
    ws.reset(tilt=5, ambient=0.6, samples=32, key=2.4)
    g = ws.gold('#D9A23A', 0.22)
    for i in range(9):
        z = 3.0 - i * 0.17
        r = 0.09
        ws.tube([(r * math.cos(math.tau * k / 16) * (1 if i % 2 else 0.35), r * math.cos(math.tau * k / 16) * (0.35 if i % 2 else 1) * 0.3,
                  z + r * 1.25 * math.sin(math.tau * k / 16)) for k in range(16)], 0.022, g, True)
    ws.lathe(0, 1.02, [(0.62, 0), (0.56, 0.08), (0.34, 0.24), (0.14, 0.34), (0.08, 0.44), (0.01, 0.46)], g, 0, 6, False)
    glass = ws.mat('#FFE4A0', rough=0.1, emit='#FFB43C', es=2.2)
    ws.lathe(0, 0.0, [(0.3, 0), (0.46, 0.16), (0.52, 1.0), (0.01, 1.0)], glass, 0, 6, False)
    for k in range(6):
        a = math.tau * k / 6
        ws.tube([(0.31 * math.cos(a), 0.31 * math.sin(a), 0.0), (0.47 * math.cos(a), 0.47 * math.sin(a), 0.16),
                 (0.53 * math.cos(a), 0.53 * math.sin(a), 1.02)], 0.035, g)
    ws.lathe(0, -0.26, [(0.01, 0), (0.12, 0.02), (0.36, 0.14), (0.34, 0.26), (0.01, 0.28)], g, 0, 6, False)
    ws.ball(0, -0.34, 0.09, ws.gem('#2FE0C8', 0.6), 0)
    ws.render('lantern', -0.75, 0.75, -0.48, 3.15, 200, outline=1.4, quality=80)


def bench():
    ws = workshop()
    ws.reset(tilt=0, ambient=0.55, samples=24, key=2.5, rims=False)
    ws.periodic(lambda: ws.bench_make(1), ws.BT)
    ws.render('bench', -ws.BT / 2, ws.BT / 2, 0, 4.2, 1024, quality=66, opaque=True)


# ====================================================================== the little smith
# The second buddy's build, posed for the story: no chisel, and arms that can go up over its head.
SMITH_VIEW = 148
SMITH_Z = 62  # the sprite's middle, in character units above the feet


def smith(pose):
    import buddies as B
    import hammers_lib as L
    from hammers_lib import U, ball, box, cyl, gear, group, glow, lathe, metal, rivet, torus, tube
    up = pose in ('up', 'cheer')
    face = 'blink' if pose in ('blink', 'cheer') else 'idle'
    rig.reset(view=SMITH_VIEW * U, tilt=8.0)
    m = B.Mats()
    rig._area((0.5, -6, 0.5), 90, (1.0, 0.98, 0.92), 3.0)

    def build():
        blue = L.enamel('#0E8C86', rough=0.25, emit=0.05)
        navy = L.enamel('#0A5458', rough=0.35)
        copper = metal('#FF8E55', 0.22, 'grain', 0.08)
        brass = metal('#FFC94A', 0.15)
        steel = metal('#CFDCF2', 0.14)
        cream = L.enamel('#FFE2C4', rough=0.3, emit=0.08)
        boot = L.leather('#6B3218')
        lens = rig.gem('lens', '#3FE0FF', glow=0.5)
        iris = rig.gem('iris', '#1C8C8C', glow=0.4)
        for x in (-11, 11):
            ball(1, boot, at=(x, -5, 6), scale=(10, 13, 7))
            tube([(x * 0.8, 0, 22), (x, -1, 9)], 5.6, navy)
        lathe([(8, 17), (19, 20), (20, 30), (16, 41), (9, 45)], blue)
        box(22, 6, 14, navy, at=(0, -18, 33), bevel=2.6)
        for x in (-10, 10):
            rivet(brass, (x, -20.5, 40), 3.2)
            tube([(x, -18, 40), (x * 1.25, -10, 47)], 2.4, navy)
        gear(6, 8, 3, brass, at=(0, -22, 31))
        ball(1, cream, at=(0, -1, 66), scale=(27, 24, 23))
        for s in (-1, 1):
            gear(10, 8, 6, copper, at=(s * 29, 0, 64), rot=(0, 0, s * 90), hub=brass)
        ball(1, copper, at=(0, 2, 75), scale=(28, 25, 17))
        torus(25.5, 2.8, boot, at=(0, 0, 79), scale=(1.04, 0.98, 1))
        for x in (-10.5, 10.5):
            cyl(8.4, 6, brass, at=(x, -23, 81), rot=(78, 0, 0), bevel=1.6)
            ball(1, lens, at=(x, -26, 81), scale=(6.2, 2.4, 6.2))
            ball(1.8, m.spark, at=(x - 2.4, -29, 83.5), detail=3)
        tube([(-3, -25, 82), (3, -25, 82)], 1.8, brass)
        if not up:
            tube([(-4, 0, 90), (-9, 0, 97), (-2, 0, 101), (-7, 0, 107)], 1.5, steel)
            ball(4.6, glow('#FFB030', 2.4), at=(-7, 0, 108), detail=4)
        B.eye(m, -9.5, -26, 63, 7.6, 8.8, iris, face, boot, -1)
        B.eye(m, 10.5, -26, 63, 7.6, 8.8, iris, face, boot, 1)
        B.cheeks(m, (-17.5, 19), -22, 53)
        B.mouth(m, 1, -25.5, 53, 4.8, 'strike' if pose in ('cheer', 'up') else 'idle')
        if up:
            for s in (-1, 1):
                B.limb(blue, (s * 16, -6, 40), (s * 36, -12, 56), (s * 36, -12, 84), 4.8)
                ball(8.4, copper, at=(s * 35, -13, 90))
        else:
            for s in (-1, 1):
                B.limb(blue, (s * 16, -6, 39), (s * 28, -10, 31), (s * 29, -15, 23), 4.5)
                ball(6.6, copper, at=(s * 29, -16, 21.5))

    parts = L.collect(build)
    group(parts, at=(0, 0, -SMITH_Z), rot=(0, 0, 8))
    path, img = L.finish(f'intro/smith-{pose}', 360, outline=1.8, quality=80, samples=40,
                         post=lambda im: L.bloom(im, 0.3, 0.02, 205))
    a = math.radians(8)
    print('smith', pose, 'hand v-frac', 0.5 - ((90 - SMITH_Z) * math.cos(a) - 13 * math.sin(a)) / SMITH_VIEW,
          'feet v-frac', 0.5 - (0 - SMITH_Z) * math.cos(a) / SMITH_VIEW, os.path.getsize(path), flush=True)


def hammer():
    import hammers
    import hammers_lib as L
    rig.reset(view=160 * L.U, tilt=0.0)
    out = {}
    head = L.collect(lambda: out.update(hammers.brass()))
    hammers.group(head, at=(0, 0, hammers.HEAD_Z), rot=(11, 0, 22))
    hammers.handle(**out)
    img = render_image(440, 440, samples=44)
    save(L.bloom(keyline(img, 2.5), 0.35), 'hammer', quality=78, alpha_quality=85)


JOBS = {
    'logo-a': lambda: logo('a'),
    'logo-b': lambda: logo('b'),
    'geode': geode,
    'half': half,
    'chip': chip,
    'heart': heart,
    'mtn-far': mtn_far,
    'mtn-mid': mtn_mid,
    'mtn-near': mtn_near,
    'cabin': cabin,
    'cloud': cloud,
    'ground': lambda: ground(False),
    'lip': lambda: ground(True),
    'wall': wall,
    'window': window,
    'shelf-a': shelf_a,
    'shelf-b': shelf_b,
    'lantern': lantern,
    'bench': bench,
    'smith-stand': lambda: smith('stand'),
    'smith-blink': lambda: smith('blink'),
    'smith-up': lambda: smith('up'),
    'smith-cheer': lambda: smith('cheer'),
    'hammer': hammer,
}

if __name__ == '__main__':
    for job in sys.argv[1:] or list(JOBS):
        JOBS[job]()
