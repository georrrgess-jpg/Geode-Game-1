"""Shared stage for the rendered place backdrops: one camera, one light, one awning, one finish.

    import places_lib as pl
    pl.reset()
    pl.sky('#2B5D86', '#F2A65A', '#FFD9A0', glow=(640, 420, 180, '#FFE2A8'))
    pl.ground(['#3A4A63', '#5B6F8C'])
    pl.awning('#FFF1D6', '#E8962E')
    ...mid shapes, placed with pl.at(px, py, depth)...
    with pl.front():
        ...dressing for the bench ends...
    pl.render_back(2); pl.render_front(2); pl.check(2)

World: X right, Z up, -Y toward the viewer. The back picture is 780 x 840, y down; the front picture is
the bottom 260 rows of the same frame. The camera looks down 8 degrees, so a point `y` further away
also rises 0.139 y on screen: use at() instead of working that out by hand.
"""
import contextlib
import math
import os
import random
import sys
import tempfile
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402
from PIL import Image, ImageDraw, ImageFilter  # noqa: E402

import rig  # noqa: E402

W, H = 780, 840
FRONT_H = 260
PX = 100.0
TILT = math.radians(8)
COS, SIN = math.cos(TILT), math.sin(TILT)
PI, TAU = math.pi, math.tau
OUT = os.path.join(rig.ASSETS, 'place')

# On a 390 px phone rows 192 to 514 show between the canopy and the bench, on a tall one 111 to 581, and the
# rock (radius 150 to 195) stands at column 379, rows 403 to 492: the scenery lives in the two side columns
# and above row 240. The round buttons lie over columns 12 to 109 (rows 72 to 440) and 645 to 746 (rows 75 to 388),
# the hammer over 554 to 750 from row 370 down: a landmark stands between those and the rock, its middle near
# column 170 (rows 190 to 350) or 600 (rows 190 to 390). bgPlace.ts SPOTS holds where each one is.
ROCK = (379, 415, 490)
CLEAR = (150, 630)  # the front picture is empty between these columns
BACK_KB, FRONT_KB = 170, 45
CALM_SAT = 0.35

# How each room is finished: the grey the clearing behind the rock settles at (0..255) and its tint, the air
# that lies over what is far away and how thick, the mean value of the room round the clearing, and the landmark
# (middle, half width, half height), which the clearing leaves alone.
LOOKS = {
    1: dict(clear=(44, '#3F7A58'), air=('#B09A58', 0.14), mean=0.42, mark=(612, 300, 74, 110)),
    2: dict(clear=(48, '#4A6C88'), air=('#9CB2BE', 0.16), mean=0.44, mark=(162, 290, 44, 110)),
    3: dict(clear=(36, '#96504C'), air=('#E0A890', 0.12), mean=0.43, mark=(150, 320, 66, 110)),
    4: dict(clear=(42, '#38806E'), air=('#2F6E68', 0.14), mean=0.36, mark=(176, 270, 74, 74)),
    5: dict(clear=(44, '#2F7480'), air=('#4C8C98', 0.16), mean=0.40, mark=(134, 300, 62, 120)),
    6: dict(clear=(40, '#6A3C40'), air=('#A02A1E', 0.42), mean=0.36, mark=((163, 250, 78, 130), (628, 250, 62, 130)),
            light=('#FF6A20', 0.2, 580, 300), snap=0.6),
    7: dict(clear=(40, '#3A7A58'), air=('#2C5C4A', 0.1), mean=0.37, mark=(170, 278, 70, 76)),
    8: dict(clear=(38, '#30607C'), air=('#3E7FB4', 0.2), mean=0.38, mark=((618, 280, 66, 130), (138, 310, 58, 120), (236, 206, 36, 36)),
            light=('#4FB4E8', 0.26, 560, 300), snap=0.55),
    9: dict(clear=(42, '#2C7E88'), air=('#48A8A8', 0.24), mean=0.44, mark=(168, 270, 74, 110)),
}

lin = rig.linear
_target = {'front': False}
_groups = []
_floor = {'z': 3.4, 'far': 12.0}


# ------------------------------------------------------------------ stage

def _sun(direction, strength, color, angle=0.2):
    light = bpy.data.lights.new('sun', 'SUN')
    light.energy, light.color, light.angle = strength, color, angle
    o = bpy.data.objects.new('sun', light)
    o.rotation_euler = Vector(direction).normalized().to_track_quat('Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def reset(samples=24, ambient=0.55, key=2.6, key_color=(1.0, 0.93, 0.82)):
    """Empty scene, camera framing the whole picture, warm key from the upper left, soft fill."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    cam = bpy.data.cameras.new('cam')
    cam.type, cam.ortho_scale, cam.clip_end = 'ORTHO', H / PX, 400
    o = bpy.data.objects.new('cam', cam)
    o.rotation_euler = (PI / 2 - TILT, 0, 0)
    scene.collection.objects.link(o)
    scene.camera = o
    _aim(H / 2)
    rig._studio(scene)
    nodes = scene.world.node_tree.nodes
    # the studio's violet floor would tint every shadow: a warm grey keeps purple out of the places
    nodes['Color Ramp'].color_ramp.elements[0].color = lin('#6E6258')
    nodes['Background'].inputs['Strength'].default_value = ambient
    _sun((-0.62, -0.6, 0.62), key, key_color, 0.25)
    _sun((0.8, -0.6, 0.1), key * 0.22, (0.66, 0.78, 1.0), 0.8)
    _sun((0.75, 0.55, 0.45), key * 0.3, (1.0, 0.72, 0.42), 0.15)  # rim that parts mid from far
    scene.collection.children.link(bpy.data.collections.new('front'))
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.cycles.transparent_max_bounces = 32  # one for every haze, halo and shaft a ray crosses
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = int(os.environ.get('PLACES_THREADS', 2))
    scene.cycles.use_adaptive_sampling, scene.cycles.adaptive_threshold = True, 0.04
    scene.render.use_persistent_data = True
    scene.view_settings.view_transform = 'Standard'
    _target['front'] = False
    _floor.update(z=3.4, far=12.0)
    return scene


def _aim(row):
    """Centre the camera on a picture row."""
    q = bpy.context.scene.camera.rotation_euler.to_matrix()
    bpy.context.scene.camera.location = q @ Vector((0, (H - row) / PX, 80))


def at(px, py, y=0.0):
    """The world point at depth `y` that lands on picture pixel (px, py)."""
    return Vector(((px - W / 2) / PX, y, ((H - py) / PX - y * SIN) / COS))


def pixel(p):
    """Where a world point lands in the picture."""
    return p[0] * PX + W / 2, H - (p[2] * COS + p[1] * SIN) * PX


def floor(y):
    """Height of the ground at depth `y`: flat far away, rolling down to the bottom of the picture."""
    far = _floor['far']
    t = min(1.0, max(0.0, (y + 2.0) / (far + 2.0)))
    rise = _floor['z'] * (1 - (1 - t) ** 4)
    return (rise - y * SIN) / COS


def on_floor(px, y):
    """A point on the ground at picture column `px` and depth `y`."""
    return Vector(((px - W / 2) / PX, y, floor(y)))


@contextlib.contextmanager
def front():
    """Everything built inside belongs to the front picture only."""
    _target['front'] = True
    try:
        yield
    finally:
        _target['front'] = False


@contextlib.contextmanager
def group(pos=(0, 0, 0), turn=0.0, scale=1.0):
    """Build a thing around the origin, then stand it at `pos`: everything made inside moves together."""
    made = []
    _groups.append(made)
    try:
        yield made
    finally:
        _groups.remove(made)
    m = (Matrix.Translation(Vector(pos)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(scale, 4))
    for o in made:
        o.matrix_world = m @ o.matrix_basis


def link(o):
    """Put an object into the scene (or into the front dressing, inside `with front():`)."""
    for made in _groups:
        made.append(o)
    home = bpy.data.collections['front'] if _target['front'] else bpy.context.scene.collection
    home.objects.link(o)
    return o


def to_front(o):
    """Move an object that some other helper linked elsewhere into the front dressing."""
    for c in list(o.users_collection):
        c.objects.unlink(o)
    bpy.data.collections['front'].objects.link(o)
    return o


# ------------------------------------------------------------------ materials

def mat(name, colors, scale=3.0, rough=0.6, bump=0.25, metal=0.0, coat=0.0, emit=0.0, stretch=(1, 1, 1),
        detail=3.0):
    """A softly mottled surface: noise through a colour ramp, with a matching bump."""
    m = rig.material(name, colors[0], metal=metal, rough=rough, coat=coat)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    mapping = nt.nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = stretch
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = scale
    nz.inputs['Detail'].default_value = detail
    ramp = _ramp(nt, colors, 0.34, 0.68)
    fine = nt.nodes.new('ShaderNodeTexNoise')
    fine.inputs['Scale'].default_value = scale * 3
    fine.inputs['Detail'].default_value = 2
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = bump
    bp.inputs['Distance'].default_value = 0.12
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


def _ramp(nt, colors, lo=0.0, hi=1.0, constant=False):
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    if constant:
        ramp.color_ramp.interpolation = 'CONSTANT'
    el = ramp.color_ramp.elements
    n = len(colors)
    step = (hi - lo) / (n if constant else max(1, n - 1))
    el[0].position, el[0].color = lo, lin(colors[0])
    el[1].position, el[1].color = lo + step * (n - 1), lin(colors[-1])
    for i in range(1, n - 1):
        el.new(lo + step * i).color = lin(colors[i])
    return ramp


def banded(name, colors, band=1.0, rough=0.6, coat=0.1, wobble=0.35, soft=False):
    """Horizontal layers, `band` world units for one run of all colours, wobbled a little."""
    m = rig.material(name, colors[0], rough=rough, coat=coat)
    nt = m.node_tree
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 0.9
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    add = nt.nodes.new('ShaderNodeMath')
    add.operation = 'MULTIPLY_ADD'
    add.inputs[1].default_value = wobble
    mul = nt.nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    mul.inputs[1].default_value = 1 / band
    frac = nt.nodes.new('ShaderNodeMath')
    frac.operation = 'FRACT'
    ramp = _ramp(nt, colors + colors[:1] if soft else colors, constant=not soft)
    nt.links.new(geo.outputs['Position'], sep.inputs[0])
    nt.links.new(geo.outputs['Position'], nz.inputs['Vector'])
    nt.links.new(nz.outputs['Fac'], add.inputs[0])
    nt.links.new(sep.outputs['Z'], add.inputs[2])
    nt.links.new(add.outputs[0], mul.inputs[0])
    nt.links.new(mul.outputs[0], frac.inputs[0])
    nt.links.new(frac.outputs[0], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    return m


def plain(color, rough=0.45, metal=0.0, coat=0.2):
    return rig.material('plain', color, metal=metal, rough=rough, coat=coat)


def gem(color, glow=0.35):
    return rig.gem('gem', color, glow)


def gold(color='#FFC23A', rough=0.2):
    return rig.gold('gold', color, rough)


def glow(color, strength=3.0):
    return rig.material('glow', color, rough=0.4, emit=color, emit_strength=strength)


def _window_plate(name, y, x0=-9.0, x1=9.0, z0=-9.0, z1=16.0):
    """A card facing the viewer that only the camera sees; its shader reads picture coordinates."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], [], [(0, 1, 2, 3)])
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.visible_diffuse = o.visible_glossy = o.visible_shadow = o.visible_transmission = False
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    me.materials.append(m)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(nt.nodes.new('ShaderNodeTexCoord').outputs['Window'], sep.inputs[0])
    return o, nt, sep, out


def _math(nt, op, a, b=None, c=None):
    n = nt.nodes.new('ShaderNodeMath')
    n.operation = op
    for i, v in enumerate((a, b, c)):
        if v is None:
            continue
        if isinstance(v, (int, float)):
            n.inputs[i].default_value = v
        else:
            nt.links.new(v, n.inputs[i])
    return n.outputs[0]


def sky(top, mid, low, glow=None, high=None):
    """Gradient backplate far behind everything: `top` at row 90, `mid` at 320, `low` at the horizon.

    `high` is an optional stop at row 200, for skies whose top and middle would blend into mud.
    glow = (px, py, radius_px, color), or a list of those: soft suns, moons, shafts of light."""
    card, nt, sep, out = _window_plate('sky', 40.0)
    card.visible_glossy = True  # water and wet stone mirror it
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation = 'EASE'
    el = ramp.color_ramp.elements
    el[0].position, el[0].color = 1 - 520 / H, lin(low)
    el[1].position, el[1].color = 1 - 90 / H, lin(top)
    el.new(1 - 320 / H).color = lin(mid)
    if high:
        el.new(1 - 200 / H).color = lin(high)
    nt.links.new(sep.outputs['Y'], ramp.inputs['Fac'])
    color = ramp.outputs['Color']
    for px, py, radius, tint in ([glow] if isinstance(glow, tuple) else glow or []):
        dx = _math(nt, 'MULTIPLY', _math(nt, 'SUBTRACT', sep.outputs['X'], px / W), W / radius)
        dy = _math(nt, 'MULTIPLY', _math(nt, 'SUBTRACT', sep.outputs['Y'], 1 - py / H), H / radius)
        d2 = _math(nt, 'ADD', _math(nt, 'MULTIPLY', dx, dx), _math(nt, 'MULTIPLY', dy, dy))
        fac = _math(nt, 'POWER', 2.718, _math(nt, 'MULTIPLY', d2, -2.2))
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        nt.links.new(fac, mix.inputs['Factor'])
        nt.links.new(color, mix.inputs['A'])
        mix.inputs['B'].default_value = lin(tint)
        color = mix.outputs['Result']
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(color, em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs['Surface'])


def haze(color, y, top, bottom, strength=0.5):
    """A veil of air at depth `y`: nothing above picture row `top`, `strength` from row `bottom` down.

    Two or three of these between the far, mid and near bands are what gives the picture its depth."""
    _, nt, sep, out = _window_plate('haze', y)
    span = nt.nodes.new('ShaderNodeMapRange')
    span.interpolation_type = 'SMOOTHSTEP'
    nt.links.new(sep.outputs['Y'], span.inputs['Value'])
    span.inputs['From Min'].default_value = 1 - top / H
    span.inputs['From Max'].default_value = 1 - bottom / H
    span.inputs['To Min'].default_value = 0.0
    span.inputs['To Max'].default_value = strength
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = lin(color)
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(span.outputs['Result'], mix.inputs[0])
    nt.links.new(nt.nodes.new('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])


def shaft(color, x0, x1, slant=220, y=1.5, strength=0.35, bottom=560):
    """A slanting beam of light from under the awning, between columns x0 and x1 at the top."""
    _, nt, sep, out = _window_plate('shaft', y)
    row = _math(nt, 'MULTIPLY', _math(nt, 'SUBTRACT', 1.0, sep.outputs['Y']), H)
    col = _math(nt, 'SUBTRACT', _math(nt, 'MULTIPLY', sep.outputs['X'], W),
                _math(nt, 'MULTIPLY', row, slant / bottom))
    u = _math(nt, 'DIVIDE', _math(nt, 'SUBTRACT', col, (x0 + x1) / 2), (x1 - x0) / 2)
    across = _math(nt, 'POWER', 2.718, _math(nt, 'MULTIPLY', _math(nt, 'MULTIPLY', u, u), -2.0))
    down = _math(nt, 'MAXIMUM', _math(nt, 'SUBTRACT', 1.0, _math(nt, 'DIVIDE', row, bottom)), 0.0)
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = lin(color)
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(_math(nt, 'MULTIPLY', _math(nt, 'MULTIPLY', across, down), strength), mix.inputs[0])
    nt.links.new(nt.nodes.new('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])


def halo(px, py, radius, color, y=-0.3, strength=0.5):
    """A soft round glow laid over the picture at depth `y`: lit lamps, crystals, a low sun."""
    _, nt, sep, out = _window_plate('halo', y)
    dx = _math(nt, 'MULTIPLY', _math(nt, 'SUBTRACT', sep.outputs['X'], px / W), W / radius)
    dy = _math(nt, 'MULTIPLY', _math(nt, 'SUBTRACT', sep.outputs['Y'], 1 - py / H), H / radius)
    d2 = _math(nt, 'ADD', _math(nt, 'MULTIPLY', dx, dx), _math(nt, 'MULTIPLY', dy, dy))
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = lin(color)
    nt.links.new(_math(nt, 'MULTIPLY', _math(nt, 'POWER', 2.718, _math(nt, 'MULTIPLY', d2, -3.0)), strength),
                 em.inputs['Strength'])
    add = nt.nodes.new('ShaderNodeAddShader')
    nt.links.new(nt.nodes.new('ShaderNodeBsdfTransparent').outputs[0], add.inputs[0])
    nt.links.new(em.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs['Surface'])


def rim(color, strength=1.5, side=1):
    """An extra coloured edge light from behind: side 1 = from the right, -1 = from the left."""
    return _sun((0.85 * side, 0.45, 0.3), strength, lin(color)[:3], 0.15)


# ------------------------------------------------------------------ meshes

def obj(name, bm, material, smooth=True, bevel=0.0, sharp=42):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for poly in me.polygons:
            poly.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(sharp))
    o = bpy.data.objects.new(name, me)
    me.materials.append(material)
    if bevel:
        mod = o.modifiers.new('bv', 'BEVEL')
        mod.width, mod.segments, mod.limit_method = bevel, 3, 'ANGLE'
    return link(o)


def rock(material, pos=(0, 0, 0), size=0.3, seed=0, squash=(1, 1, 0.8), rough=0.2, facets=9, sub=4):
    """A chunky toy boulder: a lumpy ball with a few flat faces."""
    rnd = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    cuts = [(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.4, 1))).normalized(),
             rnd.uniform(0.66, 0.9)) for _ in range(facets)]
    off = Vector((rnd.uniform(0, 50), rnd.uniform(0, 50), rnd.uniform(0, 50)))
    for v in bm.verts:
        d = v.co.normalized()
        p = d * (1.0 + rough * noise.fractal(d * 1.4 + off, 1.2, 2.0, 2))
        for n, lim in cuts:
            over = p.dot(n) - lim
            if over > 0:
                p -= n * over * 0.88
        v.co = Vector((p.x * squash[0], p.y * squash[1], p.z * squash[2])) * size + Vector(pos)
    return obj('rock', bm, material)


def prism(material, base=(0, 0, 0), height=1.0, radius=0.2, tilt=(0.0, 0.0), sides=6, tip=0.32, twist=0.0,
          bevel=0.02, foot=0.86):
    """A pointed crystal, or a basalt column with tip=0, standing on `base`."""
    bm = bmesh.new()
    body = height * (1 - tip)
    turn = [twist + i / sides * TAU for i in range(sides)]
    low = [bm.verts.new((math.cos(a) * radius * foot, math.sin(a) * radius * foot, 0)) for a in turn]
    high = [bm.verts.new((math.cos(a) * radius, math.sin(a) * radius, body)) for a in turn]
    for i in range(sides):
        bm.faces.new((low[i], low[(i + 1) % sides], high[(i + 1) % sides], high[i]))
    if tip:
        point = bm.verts.new((0, 0, height))
        for i in range(sides):
            bm.faces.new((high[i], high[(i + 1) % sides], point))
    else:
        bm.faces.new(high)
    turned = Matrix.Rotation(tilt[0], 4, 'X') @ Matrix.Rotation(tilt[1], 4, 'Y')
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(base)) @ turned, verts=bm.verts[:])
    return obj('prism', bm, material, smooth=False, bevel=bevel)


def cluster(material, pos=(0, 0, 0), scale=0.5, seed=0, count=6, fat=0.2):
    """A tall crystal with a ring of smaller ones leaning away from it."""
    rnd = random.Random(seed)
    out = [prism(material, pos, scale, scale * fat, (rnd.uniform(-0.1, 0.1), rnd.uniform(-0.1, 0.1)),
                 bevel=scale * 0.02)]
    for i in range(count):
        a = i / count * TAU + rnd.uniform(-0.3, 0.3)
        lean, h = rnd.uniform(0.35, 0.8), scale * rnd.uniform(0.42, 0.72)
        out.append(prism(material, (pos[0] + math.cos(a) * scale * 0.18, pos[1] + math.sin(a) * scale * 0.18,
                                    pos[2] - 0.02), h, h * fat, (-math.sin(a) * lean, math.cos(a) * lean),
                         bevel=h * 0.02))
    return out


def cyl(material, pos=(0, 0, 0), r1=0.2, r2=0.2, depth=0.4, seg=32, bevel=0.02):
    """A cylinder or cone standing on `pos`: r1 at the foot, r2 at the top."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=depth)
    bmesh.ops.translate(bm, verts=bm.verts[:], vec=Vector(pos) + Vector((0, 0, depth / 2)))
    return obj('cyl', bm, material, bevel=bevel)


def rod(material, a, b, r=0.04, r2=None, seg=12, bevel=0.0):
    """A round bar from point a to point b."""
    a, b = Vector(a), Vector(b)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2,
                          depth=d.length)
    m = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts[:])
    return obj('rod', bm, material, bevel=bevel)


def ball(material, pos=(0, 0, 0), r=0.2, squash=(1, 1, 1), sub=3):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    for v in bm.verts:
        v.co = Vector((v.co.x * squash[0], v.co.y * squash[1], v.co.z * squash[2])) + Vector(pos)
    return obj('ball', bm, material)


def box(material, pos=(0, 0, 0), size=(1, 1, 1), turn=0.0, bevel=0.03, taper=1.0, tilt=0.0):
    """A bevelled block standing on `pos`. turn = about Z, tilt = about Y, taper = width of the top."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        k = taper if v.co.z > 0 else 1.0
        v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, (v.co.z + 0.5) * size[2]))
    m = Matrix.Translation(Vector(pos)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'Y')
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts[:])
    return obj('box', bm, material, bevel=bevel)


def lathe_disc(material, pos, r, thick=0.05, seg=48):
    """A flat round plate facing the viewer."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=thick)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(pos)) @ Matrix.Rotation(PI / 2, 4, 'X'), verts=bm.verts[:])
    return obj('plate', bm, material)


def torus(material, pos=(0, 0, 0), major=0.5, minor=0.1, upright=False, seg=48, arc=TAU, start=0.0):
    """A ring lying flat, or standing and facing the viewer with upright=True."""
    bm = bmesh.new()
    nv = 14
    closed = arc >= TAU - 1e-4
    rows = []
    for i in range(seg if closed else seg + 1):
        a = start + i / seg * arc
        row = []
        for j in range(nv):
            b = j / nv * TAU
            d = major + math.cos(b) * minor
            p = (math.cos(a) * d, math.sin(a) * d, math.sin(b) * minor)
            if upright:
                p = (p[0], p[2], p[1])
            row.append(bm.verts.new(Vector(p) + Vector(pos)))
        rows.append(row)
    for i in range(len(rows) if closed else len(rows) - 1):
        n = rows[(i + 1) % len(rows)]
        for j in range(nv):
            bm.faces.new((rows[i][j], n[j], n[(j + 1) % nv], rows[i][(j + 1) % nv]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return obj('torus', bm, material)


def leafy(material, pos=(0, 0, 0), r=0.4, seed=0, squash=(1, 1, 1)):
    """A clump of foliage."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
    off = Vector((seed * 1.3, seed * 2.1, seed * 3.7))
    for v in bm.verts:
        d = v.co.normalized()
        k = 1.0 + 0.3 * noise.noise(d * 3.2 + off) + 0.1 * noise.noise(d * 8 + off)
        v.co = Vector((d.x * squash[0], d.y * squash[1], d.z * squash[2])) * r * k + Vector(pos)
    return obj('leaf', bm, material, sharp=179)


def ribbon(material, points, widths, steps=10):
    """A flat strip lying through `points` (water, paths, lava, leaves)."""
    bm = bmesh.new()
    pts, ws = [], []
    for i in range(len(points) - 1):
        p0, p1 = points[max(0, i - 1)], points[i]
        p2, p3 = points[i + 1], points[min(len(points) - 1, i + 2)]
        for s in range(steps):
            t = s / steps
            pts.append(Vector([0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t
                                      + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t
                                      + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t) for k in range(3)]))
            ws.append(widths[i] * (1 - t) + widths[i + 1] * t)
    pts.append(Vector(points[-1]))
    ws.append(widths[-1])
    rows = []
    for i, p in enumerate(pts):
        d = pts[min(len(pts) - 1, i + 1)] - pts[max(0, i - 1)]
        side = Vector((-d.y, d.x, 0))
        side = side.normalized() if side.length > 1e-4 else Vector((1, 0, 0))
        rows.append([bm.verts.new(p + side * ws[i] * k) for k in (-1, -0.5, 0, 0.5, 1)])
    for i in range(len(rows) - 1):
        for k in range(4):
            bm.faces.new((rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return obj('ribbon', bm, material)


def ridge(material, y, rows, depth=1.5, lump=0.0, seed=0):
    """A soft band of land whose skyline passes through picture points `rows` = [(px, py), ...]."""
    bm = bmesh.new()
    n, back = 90, 5
    x0, x1 = rows[0][0], rows[-1][0]
    grid = []
    for i in range(n + 1):
        px = x0 + (x1 - x0) * i / n
        for (ax, ay), (bx, by) in zip(rows, rows[1:]):
            if px <= bx:
                t = (px - ax) / max(1e-6, bx - ax)
                t = t * t * (3 - 2 * t)
                py = ay + (by - ay) * t
                break
        top = at(px, py, y)
        top.z += lump * noise.noise(Vector((px * 0.02 + seed, seed, 0)))
        line = []
        for k in range(back + 1):
            a = k / back * PI / 2
            line.append(bm.verts.new((top.x, y - math.sin(a) * depth, top.z - (1 - math.cos(a)) * depth)))
        line.append(bm.verts.new((top.x, y - depth, top.z - 12)))
        grid.append(line)
    for i in range(n):
        for k in range(back + 1):
            bm.faces.new((grid[i][k], grid[i][k + 1], grid[i + 1][k + 1], grid[i + 1][k]))
    return obj('ridge', bm, material)


def point(pos, color, energy, radius=0.2):
    lamp = bpy.data.lights.new('p', 'POINT')
    lamp.energy, lamp.color, lamp.shadow_soft_size = energy, lin(color)[:3], radius
    o = bpy.data.objects.new('p', lamp)
    o.location = pos
    return link(o)


# ------------------------------------------------------------------ shared parts

def awning(c1, c2, rail='#C8963A'):
    """The striped canvas every place hangs over the bench: rows 0..110, one shape, two colours."""
    n, w, sub = 12, W / 12 / PX, 10
    cloth = [mat('cloth1', [c1, c1], 1.0, 0.55, 0.05, coat=0.25), mat('cloth2', [c2, c2], 1.0, 0.5, 0.05, coat=0.25)]
    metal = rig.gold('rail', rail, 0.2)
    parts = []
    for i in range(-1, n + 1):
        x0 = -W / 2 / PX + i * w
        # canopy panel: slopes toward the viewer and bellies out between its seams
        bm = bmesh.new()
        rows = []
        for r in range(9):
            t = r / 8
            row = []
            for k in range(sub + 1):
                u = k / sub
                belly = math.sin(u * PI) ** 0.7 * 0.13
                p = at(0, -14 + 82 * t, 1.6 - 2.4 * t - belly - 0.25 * math.sin(t * PI))
                row.append(bm.verts.new((x0 + u * w, p.y, p.z)))
            rows.append(row)
        for r in range(8):
            for k in range(sub):
                bm.faces.new((rows[r][k], rows[r + 1][k], rows[r + 1][k + 1], rows[r][k + 1]))
        parts.append(obj('canopy', bm, cloth[i % 2]))
        # hanging scallop
        bm = bmesh.new()
        rows, hem = [], []
        for r in range(9):
            t = r / 8
            row = []
            for k in range(sub * 2 + 1):
                u = k / (sub * 2)
                drop = 72 + (15 + 21 * math.sqrt(max(0.0, 1 - (2 * u - 1) ** 2))) * t
                p = at(0, drop, -0.86 - 0.07 * math.sin(u * PI) * (0.4 + t))
                row.append(bm.verts.new((x0 + u * w, p.y, p.z)))
                if r == 8:
                    hem.append(Vector((x0 + u * w, p.y - 0.01, p.z)))
            rows.append(row)
        for r in range(8):
            for k in range(sub * 2):
                bm.faces.new((rows[r][k], rows[r + 1][k], rows[r + 1][k + 1], rows[r][k + 1]))
        parts.append(obj('scallop', bm, cloth[i % 2]))
        for a, b in zip(hem, hem[1:]):
            parts.append(rod(metal, a, b, 0.022, seg=8))
    bar = at(0, 72, -0.98)
    parts.append(rod(metal, (-5, bar.y, bar.z), (5, bar.y, bar.z), 0.07, seg=24))
    for i in range(n + 1):
        x = -W / 2 / PX + i * w
        parts.append(rod(metal, (x - 0.045, bar.y, bar.z), (x + 0.045, bar.y, bar.z), 0.1, seg=24, bevel=0.02))
    for o in parts:
        # the canvas hangs near the viewer: its real shadow would fall across the landmark
        o.visible_shadow = False
        for poly in o.data.polygons:
            poly.use_smooth = True
    # a soft shade under it instead, painted on a card just behind the canvas
    _, nt, sep, out = _window_plate('shade', 1.75)
    span = nt.nodes.new('ShaderNodeMapRange')
    span.interpolation_type = 'SMOOTHSTEP'
    nt.links.new(sep.outputs['Y'], span.inputs['Value'])
    span.inputs['From Min'].default_value = 1 - 205 / H
    span.inputs['From Max'].default_value = 1 - 95 / H
    # tinted glass rather than dark paint: it deepens the sky's own colour instead of greying it
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    nt.links.new(span.outputs['Result'], mix.inputs['Factor'])
    mix.inputs['A'].default_value = (1, 1, 1, 1)
    mix.inputs['B'].default_value = lin('#ACA4A6')
    clear = nt.nodes.new('ShaderNodeBsdfTransparent')
    nt.links.new(mix.outputs['Result'], clear.inputs['Color'])
    nt.links.new(clear.outputs[0], out.inputs['Surface'])


def ground(colors, z=3.4, far=12.0, material=None, lump=0.05):
    """Ground from the floor line (row 840 - 100 z, at depth `far`) down to the bottom of the picture."""
    _floor.update(z=z, far=far)
    m = material or mat('ground', colors, 1.4, 0.7, 0.3, stretch=(1, 0.6, 1))
    bm = bmesh.new()
    nx, ny = 70, 60
    grid = []
    for j in range(ny + 1):
        y = far + (-3.0 - far) * j / ny
        edge = min(1.0, j / 6)
        row = []
        for i in range(nx + 1):
            x = -5.5 + 11 * i / nx
            row.append(bm.verts.new((x, y, floor(y) + lump * edge * noise.fractal(Vector((x, y, 3.0)), 1.0, 2.0, 3))))
        grid.append(row)
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((grid[j][i], grid[j + 1][i], grid[j + 1][i + 1], grid[j][i + 1]))
    return obj('ground', bm, m)


def scatter(make, n, box, seed, scale=(0.7, 1.3)):
    """Stand n copies of make() on the ground inside box = ((x0, x1), (y0, y1)), world units.

    make() builds one object (or a list of them) around the origin and returns it."""
    rnd = random.Random(seed)
    out = []
    for _ in range(n):
        x, y = rnd.uniform(*box[0]), rnd.uniform(*box[1])
        m = (Matrix.Translation((x, y, floor(y))) @ Matrix.Rotation(rnd.random() * TAU, 4, 'Z')
             @ Matrix.Scale(rnd.uniform(*scale), 4))
        made = make()
        for o in made if isinstance(made, (list, tuple)) else [made]:
            o.matrix_world = m @ o.matrix_world
            out.append(o)
    return out


# ------------------------------------------------------------------ finish

def _smooth(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def _clearing(w, h):
    """1 behind the rock wherever a screen may put it, 0 from 380 px out."""
    k = w / W
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xx, yy = (xx + 0.5) / k, (yy + 0.5) / k
    cx, y0, y1 = ROCK
    up = np.maximum(y0 - yy, 0)
    d = np.hypot(xx - cx, np.maximum(up, np.maximum(yy - y1, 0)))
    # upward it ends sooner: over the crown of the rock the sky may be bright again
    return d, 1 - _smooth((d - 180) / (205 - 95 * _smooth(up / np.maximum(d, 1) * 1.1)))


def _spared(w, h, mark):
    """1 on the landmark, 0 a little way round it: it stands beside the rock and keeps its light."""
    if not mark:
        return 0.0
    k = w / W
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    marks = mark if isinstance(mark[0], tuple) else (mark,)
    return np.max([1 - _smooth((np.hypot(((xx + 0.5) / k - x) / rx, ((yy + 0.5) / k - y) / ry) - 0.85) / 0.5)
                   for x, y, rx, ry in marks], axis=0)


def _grey(a):
    return a @ np.array([0.299, 0.587, 0.114], np.float32)


def _sv(a):
    hi, lo = a.max(-1), a.min(-1)
    return float(np.mean((hi - lo) / np.maximum(hi, 1e-4))), float(np.mean(hi))


def _blur(a, r):
    a = np.clip(a, 0, 1)
    return np.asarray(Image.fromarray((a * 255 + 0.5).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255


def grade(img, depth, look):
    """The shared finish: air and softness with distance, a gentle bloom, one mean value for all rooms, and the
    clearing: the scene itself goes deep and even behind the rock instead of vanishing in a patch of fog."""
    img = img.convert('RGB')
    w, h = img.size
    k = w / W
    a = np.asarray(img, np.float32) / 255
    far = _smooth((depth - 5.0) / 5.0)[..., None]
    tone, thick = look['air']
    a = a + (np.array(lin(tone)[:3], np.float32) ** (1 / 2.2) - a) * far * thick
    d, m = _clearing(w, h)
    m = m * (1 - _spared(w, h, look.get('mark')))
    # one soft lens: the far layer is out of focus, and so is everything in the middle
    lens = np.maximum(far[..., 0], 0.75 * m)[..., None]
    a = a + (_blur(a, 2.6 * k) - a) * lens
    a = 1 - (1 - a) * (1 - _blur(np.clip((a.max(-1, keepdims=True) - 0.68) / 0.32, 0, 1) * a, 14 * k) * 0.42)
    # the room round the clearing, above the bench line, comes to its mean by a curve that keeps black and white
    yy = (np.arange(h) + 0.5) / k
    seen = (m < 0.15) & ((yy > 130) & (yy < 580))[:, None]
    bend = 1.0
    for _ in range(5):
        v = float((np.clip(a, 0, 1).max(-1)[seen] ** bend).mean())
        bend *= math.log(look['mean']) / math.log(max(0.02, min(0.98, v)))
    a = np.clip(a, 0, 1) ** bend
    # bending the curve down makes colours shout: give back what it added
    a = np.clip(_grey(a)[..., None] + (a - _grey(a)[..., None]) * min(1.1, bend ** -0.35), 0, 1)
    if 'snap' in look:  # shapes stand out from their surroundings: the tones round each edge are pulled apart
        a = np.clip(a + (a - _blur(a, 16 * k)) * look['snap'], 0, 1)
    if 'light' in look:  # what lies below lights the air and the walls: strongest at `row`, gone `reach` above it
        ink, power, row, reach = look['light']
        up = np.clip(1 - np.abs(yy - row) / reach, 0, 1)[:, None, None] ** 1.3
        glow_ = np.array(lin(ink)[:3], np.float32) ** (1 / 2.2) * up * power
        a = 1 - (1 - a) * (1 - glow_ * (0.35 + 0.65 * _grey(a)[..., None] / max(0.05, look['mean'])).clip(0, 1.2))
        a = np.clip(a, 0, 1)
    near = _blur(a, 42 * k)
    want, tint = look['clear']
    tint = np.array(lin(tint)[:3], np.float32) ** (1 / 2.2)
    flat = tint * (want / 255 / _grey(tint))
    scale = np.clip(want / 255 / np.maximum(_grey(near), 0.02), 0.15, 1.6)[..., None]
    q = near * scale + (a - near) * np.minimum(scale, 1) * 0.7
    q = np.clip(q + (flat - q) * 0.34, 0, 1)
    # quiet colour too: nothing behind the rock is more saturated than CALM_SAT
    top = q.max(-1, keepdims=True)
    q = top - (top - q) * np.minimum(1, CALM_SAT / np.maximum((top - q.min(-1, keepdims=True)) / np.maximum(top, 0.01), 0.01))
    a = a + (q - a) * m[..., None]
    r = np.hypot((np.arange(w) + 0.5) / w - 0.5, ((np.arange(h) + 0.5) / h - 0.46)[:, None])
    a *= (1 - 0.16 * _smooth((r - 0.42) / 0.3))[..., None]
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))


CARDS = ('sky', 'haze', 'halo', 'shaft', 'shade', 'card', 'beam')


def _depth(w, h):
    """World depth of what each pixel shows; cards of light and air do not count, and the sky is far."""
    scene = bpy.context.scene
    m = bpy.data.materials.new('depth')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(nt.nodes.new('ShaderNodeNewGeometry').outputs['Position'], sep.inputs[0])
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(_math(nt, 'MULTIPLY', _math(nt, 'ADD', sep.outputs['Y'], 4.0), 1 / 20), em.inputs['Color'])
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    hidden = [o for o in scene.objects if o.name.split('.')[0] in CARDS and not o.hide_render]
    for o in hidden:
        o.hide_render = True
    layer = bpy.context.view_layer
    layer.material_override, scene.render.film_transparent, scene.cycles.use_denoising = m, True, False
    img = _shoot(w, h, 4)
    layer.material_override, scene.render.film_transparent, scene.cycles.use_denoising = None, False, True
    for o in hidden:
        o.hide_render = False
    a = np.asarray(img, np.float32) / 255
    v = np.where(a[..., 0] <= 0.04045, a[..., 0] / 12.92, ((a[..., 0] + 0.055) / 1.055) ** 2.4) * 20 - 4
    return np.where(a[..., 3] > 0.5, v, 16.0)


def _shoot(w, h, samples):
    scene = bpy.context.scene
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.cycles.samples = samples
    with tempfile.TemporaryDirectory() as tmp:
        png = os.path.join(tmp, 'r.png')
        scene.render.filepath = png
        bpy.ops.render.render(write_still=True)
        return Image.open(png).convert('RGBA')


def _export(img, path, limit_kb, **kw):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    quality = 90
    while True:
        img.save(path, 'WEBP', quality=quality, method=6, **kw)
        if os.path.getsize(path) <= limit_kb * 1000 or quality <= 40:
            break
        quality -= 4
    print(f'wrote {path} {img.size} q{quality} {os.path.getsize(path) / 1000:.1f} KB', flush=True)


def _show(want_front):
    kids = set(bpy.data.collections['front'].all_objects)
    for o in bpy.context.scene.objects:
        if o.type not in ('CAMERA',) and not (o.type == 'LIGHT' and o.data.type == 'SUN'):
            o.hide_render = (o in kids) != want_front


def mock(img):
    """What a 390 px phone shows of it, with grey stand-ins for the rock and the bench."""
    k = img.width / W
    img = img.convert('RGB').copy()
    d = ImageDraw.Draw(img)
    d.rectangle([0, 514 * k, img.width, img.height], fill='#8A5A34')
    d.ellipse([(379 - 178) * k, (428 - 170) * k, (379 + 178) * k, (428 + 158) * k], fill='#A39C92')
    return img


def render_back(tier, preview=None):
    """The whole scene without the front dressing. preview=DIR writes small pngs there instead."""
    scene = bpy.context.scene
    _show(False)
    scene.render.film_transparent = False
    scene.camera.data.ortho_scale = H / PX
    _aim(H / 2)
    t = time.time()
    w, h = (W // 2, H // 2) if preview else (W, H)
    raw = _shoot(w, h, 10 if preview else scene.cycles.samples)
    depth = _depth(w, h)
    # raw and depth are kept, so that the finish can be tuned without rendering again
    keep = preview or os.environ.get('GEAR_SCRATCH') or tempfile.gettempdir()
    os.makedirs(keep, exist_ok=True)
    np.savez_compressed(os.path.join(keep, f'{tier}-{"small" if preview else "raw"}.npz'), rgb=np.asarray(raw.convert('RGB')), depth=depth.astype(np.float16))
    finish_back(tier, raw, depth, preview)
    print(f'place {tier} back {time.time() - t:.0f} s', flush=True)


def finish_back(tier, raw, depth, preview=None):
    img = grade(raw, depth, LOOKS[tier])
    if preview:
        img.save(os.path.join(preview, f'{tier}-back.png'))
        mock(img).save(os.path.join(preview, f'{tier}-mock.png'))
    else:
        _export(img, os.path.join(OUT, f'{tier}-back.webp'), BACK_KB)
    return img


def refinish(tier, preview=None):
    """Only the finish again, from what the last render left behind."""
    keep = preview or os.environ.get('GEAR_SCRATCH') or tempfile.gettempdir()
    z = np.load(os.path.join(keep, f'{tier}-{"small" if preview else "raw"}.npz'))
    finish_back(tier, Image.fromarray(z['rgb']), z['depth'].astype(np.float32), preview)


def _contact(w):
    """Soft dark pools where the front objects meet the ground."""
    k = w / W
    im = Image.new('L', (w, round(FRONT_H * k)), 0)
    d = ImageDraw.Draw(im)
    for o in bpy.data.collections['front'].all_objects:
        if o.type != 'MESH':
            continue
        pts = [pixel(o.matrix_world @ Vector(c)) for c in o.bound_box]
        x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts)
        foot = max(p[1] for p in pts) - (H - FRONT_H)
        rx, ry = (x1 - x0) * 0.55, max(5, (x1 - x0) * 0.13)
        if rx < 6 or foot < 20:
            continue
        cx = (x0 + x1) / 2
        d.ellipse([(cx - rx) * k, (foot - ry * 1.4) * k, (cx + rx) * k, (foot + ry * 0.7) * k], fill=150)
    return im.filter(ImageFilter.GaussianBlur(6 * k))


def render_front(tier, preview=None):
    """Only the front dressing, on a clear film, with contact shadows: the bottom 260 rows."""
    scene = bpy.context.scene
    _show(True)
    scene.render.film_transparent = True
    scene.camera.data.ortho_scale = W / PX
    _aim(H - FRONT_H / 2)
    t = time.time()
    w = W // 2 if preview else W
    raw = _shoot(w, w * FRONT_H // W, 12 if preview else scene.cycles.samples)
    img = Image.new('RGBA', raw.size, (24, 14, 8, 0))
    img.putalpha(_contact(w))
    img.alpha_composite(raw)
    a = np.asarray(img).copy()
    xx = (np.arange(raw.width) + 0.5) * W / raw.width
    keep = 1 - _smooth((np.minimum(xx - (CLEAR[0] - 16), (CLEAR[1] + 16) - xx) + 0.0) / 14)
    a[..., 3] = (a[..., 3] * keep[None, :]).astype(np.uint8)
    a[a[..., 3] < 3] = 0
    img = Image.fromarray(a)
    if preview:
        os.makedirs(preview, exist_ok=True)
        img.save(os.path.join(preview, f'{tier}-front.png'))
        back = os.path.join(preview, f'{tier}-back.png')
        if os.path.exists(back):
            both = mock(Image.open(back)).convert('RGBA')
            both.alpha_composite(img, (0, both.height - img.height))
            both.convert('RGB').save(os.path.join(preview, f'{tier}-mock.png'))
    else:
        _export(img, os.path.join(OUT, f'{tier}-front.webp'), FRONT_KB, alpha_quality=90, exact=False)
    print(f'place {tier} front {time.time() - t:.0f} s', flush=True)
    return img


def life_picture(tier, build, half, size=256):
    """Something of a place that moves by itself: built round the origin, seen straight from the front on a clear film."""
    scene = bpy.context.scene
    build()
    cam = scene.camera
    cam.rotation_euler, cam.location, cam.data.ortho_scale = (PI / 2, 0, 0), (0, -30, 0), half * 2
    scene.render.film_transparent = True
    img = _shoot(size, size, 32)
    _export(img, os.path.join(OUT, f'{tier}-life.webp'), 40, alpha_quality=90, exact=False)
    return img


def check(tier):
    """Measure the finished files. Exits non-zero when one breaks the shared rules."""
    bad = []
    path = os.path.join(OUT, f'{tier}-back.webp')
    img = Image.open(path)
    kb = os.path.getsize(path) / 1000
    a = np.asarray(img.convert('RGB'), np.float32) / 255
    d, m = _clearing(*img.size)
    ring = _grey(a)[(d > 150) & (d < 215)] * 255
    sat, _ = _sv(a[d < 215])
    rows = np.arange(img.height)[:, None]
    _, val = _sv(a[(m < 0.15) & (rows > 130) & (rows < 580)])
    print(f'place {tier}: back {img.size} {kb:.1f} KB | clearing grey {ring.mean():.0f} (95 % below '
          f'{np.percentile(ring, 95):.0f}) sat {sat:.2f} | room value {val:.2f}')
    if img.size != (W, H) or kb > BACK_KB:
        bad.append('back size')
    if np.percentile(ring, 95) > 75:
        bad.append('clearing not deep')
    if sat > 0.4:
        bad.append('clearing saturation')
    if not 0.25 <= val <= 0.45:
        bad.append('room value')
    path = os.path.join(OUT, f'{tier}-front.webp')
    img = Image.open(path).convert('RGBA')
    kb = os.path.getsize(path) / 1000
    alpha = np.asarray(img)[..., 3]
    mid = int(alpha[:, CLEAR[0]:CLEAR[1]].max())
    print(f'place {tier}: front {img.size} {kb:.1f} KB | alpha between {CLEAR[0]} and {CLEAR[1]}: {mid}')
    if img.size != (W, FRONT_H) or kb > FRONT_KB:
        bad.append('front size')
    if mid:
        bad.append('front not clear in the middle')
    print(f'place {tier}:', 'OK' if not bad else 'FAILED ' + ', '.join(bad), flush=True)
    if bad:
        sys.exit(1)


def run(places, argv=None):
    """The command line both place scripts share: `<script>.py 2 1`, `<script>.py 2 --preview DIR`,
    plus --back or --front for one of the two pictures, --finish to only grade again and --check to only measure."""
    args = list(sys.argv[1:] if argv is None else argv)
    preview = None
    if '--preview' in args:
        i = args.index('--preview')
        preview = args[i + 1]
        del args[i:i + 2]
    flags = {a for a in args if a.startswith('--')}
    tiers = [int(a) for a in args if not a.startswith('--')] or sorted(places)
    for tier in tiers:
        if '--finish' in flags:
            refinish(tier, preview)
        elif '--check' not in flags:
            reset()
            places[tier]()
            if '--front' not in flags:
                render_back(tier, preview)
            if '--back' not in flags:
                render_front(tier, preview)
        if not preview and not flags - {'--check', '--finish'}:
            check(tier)
