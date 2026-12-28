"""The four Deep Dig bosses, each in the poses the screen plays: src/assets/dig/boss-<mood>[-pose].webp.

    python art/dig_bosses.py [soil|crystal|magma|abyss] [pose ...]

idle is the plain name; blink (or shut, for the Star Eye), hurt and down are reactions; the Tremor also
raises its fists before it drops rubble. Every pose of one creature is built from the same seeds, so only
the face and limbs change between frames. The eyes are the Titans' kind: a ball in a rimmed socket, a glass
iris, one glint and heavy lids. A beaten one shuts its eyes and tips over.

    BOSS_SCRATCH=dir   keep the raw renders there (then `pack` alone saves them again, no render)
    BOSS_DRAFT=dir     quarter-size drafts into dir, src/assets is left alone
"""
import math
import os
import random
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from PIL import Image, ImageFilter  # noqa: E402

import rig  # noqa: E402
import icons_lib as L  # noqa: E402
import titans_lib as T  # noqa: E402
from dig import (TAU, ball, boulder, glow_mat, link, mesh_obj, point_light, poly, round_stone, shard,  # noqa: E402
                 star_pts, stone)

POSES = {
    'soil': ('idle', 'blink', 'hurt', 'down'),
    'crystal': ('idle', 'blink', 'hurt', 'down'),
    'magma': ('idle', 'blink', 'hurt', 'down', 'raise'),
    'abyss': ('idle', 'shut', 'hurt', 'down'),
}


# ---------------------------------------------------------------- face parts

def flat(o, k):
    o.scale = (o.scale[0], k, o.scale[2])
    return o


def stroke(pts, radius, mat):
    """A round line through 3D points."""
    cu = bpy.data.curves.new('s', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 5
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY')
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (*p, 1)
    o = link(bpy.data.objects.new('s', cu), mat)
    for end in (pts[0], pts[-1]):
        ball(end[0], end[2], radius, mat, y=end[1])
    return o


def arc(x, y, z, rx, rz, a0, a1, radius, mat, n=20):
    pts = [(x + math.cos(a0 + (a1 - a0) * i / n) * rx, y, z + math.sin(a0 + (a1 - a0) * i / n) * rz)
           for i in range(n + 1)]
    return stroke(pts, radius, mat)


def dark():
    return rig.material('line', '#1A0A06', rough=0.55)


def iris_mat(color, r):
    """Coloured glass seen into: a dark ring, fibres, and light gathered low in it. r = the disc's radius."""
    key = 'iris%s%.3f' % (color, r)
    if key in bpy.data.materials:
        return bpy.data.materials[key]
    m = rig.material(key, color, rough=0.2, coat=0.25, emit=color, emit_strength=0.5)
    n, l = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']

    def math_(op, a, b):
        q = n.new('ShaderNodeMath')
        q.operation = op
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                q.inputs[i].default_value = v
            else:
                l.new(v, q.inputs[i])
        return q.outputs[0]

    coord = n.new('ShaderNodeTexCoord')
    flat_ = n.new('ShaderNodeVectorMath')
    flat_.operation = 'MULTIPLY'
    flat_.inputs[1].default_value = (1 / r, 1 / r, 0)
    l.new(coord.outputs['Object'], flat_.inputs[0])
    size = n.new('ShaderNodeVectorMath')
    size.operation = 'LENGTH'
    l.new(flat_.outputs[0], size.inputs[0])
    way = n.new('ShaderNodeVectorMath')
    way.operation = 'NORMALIZE'
    l.new(flat_.outputs[0], way.inputs[0])
    fibre = n.new('ShaderNodeTexNoise')
    fibre.inputs['Scale'].default_value = 5.0
    fibre.inputs['Detail'].default_value = 1.0
    l.new(way.outputs[0], fibre.inputs['Vector'])
    axes = n.new('ShaderNodeSeparateXYZ')
    l.new(flat_.outputs[0], axes.inputs[0])
    # 0 = the dark ring, 1 = the brightest glass
    light = math_('SUBTRACT', math_('MULTIPLY', fibre.outputs['Fac'], 0.5), math_('MULTIPLY', axes.outputs['Y'], 0.42))
    edge = math_('MULTIPLY', math_('POWER', size.outputs['Value'], 6.0), 0.95)
    ramp = n.new('ShaderNodeValToRGB')
    el = ramp.color_ramp.elements
    el[0].position, el[0].color = 0.0, T_linear(color, -0.72)
    el[1].position, el[1].color = 0.38, T_linear(color, -0.12)
    hi = el.new(0.72)
    hi.color = T_linear(color, 0.5)
    l.new(math_('ADD', math_('SUBTRACT', light, edge), 0.12), ramp.inputs['Fac'])
    for key in ('Base Color', 'Emission Color'):
        l.new(ramp.outputs['Color'], p.inputs[key])
    return m


def T_linear(color, k):
    return rig.linear(T.tint(color, k))


def eye(x, y, z, r, iris, state, lid, rim, side=0, lidded=0.4, slant=0.0, look=(0.0, -0.06), low=-0.72,
        ball_='#F3E9D6', small=1.0, line=None, seat=1.0, pupil='round', under=None):
    """One eye facing the player, r = radius of the ball.

    state: open, wide (startled), shut (a blink), hurt (screwed up) or down (beaten: shut and drooping).
    lid and rim are the body's materials; lidded = where the upper lid ends, in radii over the middle;
    under is the lower lid's material; slant leans that edge towards the nose (side -1 or 1). seat scales the socket's collar.
    """
    base = Matrix.Translation((x, y, z)) @ T.FACE.to_4x4()
    line = line or dark()
    s = side or 1

    def set_(o, m=Matrix.Identity(4)):
        o.matrix_world = base @ m @ Matrix.Diagonal((*o.scale, 1))
        return o

    def on(px, py, k=1.1):
        return Vector((px, py, math.sqrt(max(0.02, 1 - px * px - py * py)))) * r * k

    def draw(pts, w, mat=line, k=1.1, radii=None):
        return set_(T.tube(T.smooth([on(px, py, k) for px, py in pts], 6), w * r, mat, radii))

    # the socket: a dark well and a collar of the body's stuff standing round it
    set_(T.sphere((0, 0, 0), r * 1.17, dark(), (1, 1, 0.5)), Matrix.Translation((0, 0, -r * 0.1)))
    ring = [Vector((math.cos(TAU * i / 48) * r * 1.2 * seat, math.sin(TAU * i / 48) * r * 1.2 * seat, r * 0.12)) for i in range(48)]
    set_(T.tube(ring, r * 0.15, rim, [1 + 0.18 * math.sin(i * 1.7) * math.sin(i * 0.6) for i in range(48)], cyclic=True))
    if state in ('shut', 'down', 'hurt'):
        set_(T.sphere((0, 0, 0), r * 1.07, under or lid))
        if state == 'hurt':
            # squeezed: the lids meet in a slope, folds run out of the corner
            draw([(-s * 0.76, -0.2), (-s * 0.3, -0.12), (s * 0.2, 0.0), (s * 0.78, 0.22)], 0.15, k=1.13)
            set_(T._dome(r * 1.14, lid, keep_above=0.0, slant=-s * 0.27), Matrix.Translation((0, r * 0.05, 0)))
            draw([(-s * 0.6, 0.3), (-s * 0.1, 0.34), (s * 0.44, 0.52)], 0.06, k=1.15)
            draw([(s * 0.66, -0.12), (s * 0.3, -0.3), (-s * 0.1, -0.4)], 0.06, k=1.08)
        else:
            # the upper lid comes down over the lower one; nodding it forward bends its edge into a smile
            level = -0.12 if state == 'shut' else -0.2
            nod = Matrix.Rotation(0.34, 4, 'X') @ Matrix.Rotation(-s * 0.12 if side and state == 'down' else 0, 4, 'Z')
            set_(T._dome(r * 1.13, lid, keep_above=level), nod)
            wide = math.sqrt(1 - level * level) * 0.99

            def edge(t, k=1.13, down=0.0):
                return Vector((t * wide, level - down, math.sqrt(max(0, 1 - level * level - (t * wide) ** 2)))) * r * k

            n = 24
            set_(T.tube([edge(2 * i / n - 1) for i in range(n + 1)], r * 0.105, line,
                        [0.45 + 0.65 * math.sin(math.pi * i / n) for i in range(n + 1)]), nod)
            for t in (-0.62, -0.22, 0.22, 0.62):  # lashes
                set_(T.tube([edge(t), edge(t * 1.12, 1.16, 0.12), edge(t * 1.3, 1.2, 0.2)], 0.07 * r, line, [1.1, 0.8, 0.3]), nod)
            draw([(-0.6, 0.44), (0, 0.6), (0.6, 0.44)], 0.035, k=1.125)  # the fold over the ball
        return
    white = 'sclera' + ball_
    set_(T.sphere((0, 0, 0), r, bpy.data.materials.get(white) or
                  rig.material(white, ball_, rough=0.22, coat=0.35, emit=ball_, emit_strength=0.06)))
    if state == 'wide':
        lidded, slant, small, low = 0.8, 0.0, small * 0.72, -0.84
    gaze = Matrix.Rotation(-look[1], 4, 'X') @ Matrix.Rotation(look[0], 4, 'Y')
    half = 0.76 * small
    ink = rig.material('ink', '#120A10', rough=0.25, coat=0.15)
    set_(T._disc(r * 1.006, half, ink), gaze)
    set_(T._disc(r * 1.016, half * 0.88, iris_mat(iris, r * 1.016 * math.sin(half * 0.88))), gaze)
    set_(T._disc(r * 1.028, half * (0.42 if pupil == 'round' else 0.36), ink), gaze)
    if pupil == 'star':  # four points grow out of the round pupil
        for i in range(4):
            a = TAU * i / 4
            k = math.sin(half * (0.7 if i % 2 else 0.6))
            m = set_(T.tube([on(math.cos(a) * k * t, math.sin(a) * k * t, 1.026) for t in (0.3, 0.55, 0.8, 1)], r * 0.13, ink,
                            [1.3, 0.75, 0.35, 0.05]), gaze)
            m.name = 'point'
    set_(T.sphere((0, 0, 0), r * 0.15, glow_mat('#FFFFFF', 1.7), (1, 1, 0.5)),
         Matrix.Translation(on(look[0] - 0.27 * small, look[1] + 0.3 * small, 1.03)))
    # each lid's edge is a level cut nodded away from the middle, so that it arches
    lean = -s * slant
    for up, level, w, k, mat, edge in ((True, lidded - 0.17, 0.08, 1.13, lid, line), (False, low + 0.17, 0.05, 1.09, under or lid, under or lid)):
        nod = Matrix.Rotation(-0.22 if up else 0.22, 4, 'X')
        if up:
            nod = Matrix.Rotation(-lean, 4, 'Z') @ nod
        set_(T._dome(r * k, mat, **{'keep_above' if up else 'keep_below': level}), nod)
        wide = math.sqrt(1 - level * level)
        pts = [Vector((math.sin(a) * wide, level, math.cos(a) * wide)) * r * k for a in (math.pi * (i / 24 - 0.5) for i in range(25))]
        set_(T.tube(pts, r * w, edge, [0.35 + 0.65 * math.sin(math.pi * i / 24) for i in range(25)]), nod)


def vein(pts, w, mat, lift=0.012):
    """A crack that follows the surface at (x, z) points, thick in the middle and fine at its ends."""
    fine = T.smooth([Vector((x, 0, z)) for x, z in pts], 3)
    n = len(fine) - 1
    return T.tube([(p.x, ground(p.x, p.z) - lift, p.z) for p in fine], w, mat,
                  [0.25 + 1.0 * math.sin(math.pi * min(1, i / n * 0.9 + 0.08)) for i in range(n + 1)])


def tip(before, angle, x=0.0, z=0.0):
    """Tilt everything built since `before` round the point (x, z) of the picture: the beaten pose."""
    bpy.context.view_layer.update()
    at = Matrix.Translation((x, 0, z))
    turn = at @ Matrix.Rotation(angle, 4, 'Y') @ at.inverted()
    for o in set(bpy.context.scene.objects) - before:
        o.matrix_world = turn @ o.matrix_world
    bpy.context.view_layer.update()


def here():
    return set(bpy.context.scene.objects)


def fang(x, y, z, r, h, mat):
    """A cone standing on (x, y, z); a negative height hangs it."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=r, radius2=r * 0.08, depth=abs(h))
    o = mesh_obj(bm, mat, (x, y, z + h / 2))
    if h < 0:
        o.rotation_euler = (math.pi, 0, 0)
    return o


def ground(x, z):
    """The front surface of whatever stands at (x, z)."""
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    hit, at, *_ = bpy.context.scene.ray_cast(deps, Vector((x, -6, z)), Vector((0, 1, 0)))
    return at.y if hit else -0.5


def studio():
    rig.reset(view=3.0, tilt=10)
    for o in bpy.context.scene.objects:
        if o.type == 'LIGHT':
            o.data.energy *= 0.82
    bpy.context.scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.75


# ---------------------------------------------------------------- The Drifter

def drifter(pose):
    """A mossy, one-eyed boulder in a lost miner's helmet and scarf, with floating stone fists."""
    rnd = random.Random(4101)
    body = stone('body', '#BC834E', '#7C4E30', rough=0.66, coat=0.1, bump=0.3)
    deep = stone('deep', '#80502F', '#523220', rough=0.72, coat=0.05, bump=0.3)
    pale = stone('pale', '#D8AD78', '#A87C50', rough=0.6, coat=0.1, bump=0.5)
    hood = stone('hood', '#D29C62', '#9C6A40', rough=0.55, coat=0.2, bump=0.3)
    moss = stone('moss', '#83C23C', '#47781F', rough=0.75, coat=0.0, bump=1.0)
    sag = -0.06 if pose == 'down' else 0.0
    start = here()
    round_stone(41, 0.92, body, (0, 0, -0.14 + sag), (1.08, 0.82, 0.95), rough=0.16, cuts=8)
    # stones set into its hide
    for i, (x, z, r) in enumerate(((-0.66, -0.34, 0.17), (0.68, -0.22, 0.14), (0.5, -0.66, 0.12),
                                   (-0.46, -0.72, 0.1), (-0.72, 0.16, 0.1))):
        y = ground(x, z + sag)
        boulder(200 + i, r, pale if i % 2 else deep, (x, y + r * 0.25, z + sag), (1, 0.55, 0.85), rough=0.2, sub=3)
    # amber in the cracks of its hide
    amber = rig.material('amber', '#FFA51E', rough=0.15, coat=0.8, emit='#FF8A0E', emit_strength=0.1 if pose == 'down' else 0.7)
    for pts in (((-0.86, -0.1), (-0.7, -0.08), (-0.6, -0.18), (-0.47, -0.14)), ((0.84, 0.0), (0.66, -0.04), (0.58, 0.06)),
                ((0.8, -0.46), (0.68, -0.42), (0.62, -0.52)), ((-0.3, -0.82), (-0.24, -0.72), (-0.12, -0.74))):
        vein([(x, z + sag) for x, z in pts], 0.024, amber)
    # a cap of moss with a sprout
    for i in range(44):
        a = rnd.uniform(0.14, 0.86) * math.pi
        x = math.cos(a) * rnd.uniform(0.45, 0.93)
        z = -0.14 + math.sin(a) * rnd.uniform(0.76, 0.93) + sag
        boulder(300 + i, rnd.uniform(0.1, 0.2), moss, (x, rnd.uniform(-0.62, 0.05), z), (1.15, 0.9, 0.62), rough=0.35, sub=3)
    droop = 0.5 if pose == 'down' else 0.0
    stroke([(0.05, -0.2, 0.68 + sag), (0.08 + droop * 0.2, -0.24, 1.18 - droop * 0.3 + sag)], 0.035, moss)
    for s, tilt in ((-1, 0.5), (1, -0.35)):
        leaf = ball(0.08 + droop * 0.2 + s * 0.16, 1.2 - droop * (0.4 if s > 0 else 0.26) + sag, 0.15, moss,
                    y=-0.24, sx=1.25, sz=0.5)
        leaf.rotation_euler = (0, tilt + droop * s, 0)
    for s in (-1, 1):
        shard(s * 0.62, 0.05, 0.3 + sag, 0.17, 0.62, '#FFB31E', tilt=s * 0.72, glow=0.16)
        shard(s * 0.76, 0.0, 0.18 + sag, 0.1, 0.36, '#FFC94A', tilt=s * 1.15, glow=0.16)
    # the helmet somebody lost down here: the sprout has grown through it
    brass = rig.material('hat', '#F2B544', metal=0.75, rough=0.26, coat=0.6)
    band = rig.material('hatband', '#A8621C', metal=0.6, rough=0.34, coat=0.4)
    hop, cant = {'idle': (0, -0.1), 'blink': (-0.02, -0.1), 'hurt': (0.17, 0.12), 'down': (0.02, 0.34)}[pose]
    hat = here()
    top = 0.62 + sag + hop
    L.lathe([(0.0, 0.42), (0.12, 0.42), (0.3, 0.36), (0.46, 0.22), (0.54, 0.0), (0.7, -0.05), (0.7, -0.1), (0.0, -0.1)], brass, seg=40,
            loc=(0, -0.42, top))
    L.lathe([(0.545, 0.0), (0.575, 0.0), (0.56, 0.09), (0.53, 0.09)], band, seg=40, loc=(0, -0.42, top))
    L.lathe([(0.0, 0.05), (0.09, 0.03), (0.09, -0.03), (0.0, -0.05)], band, seg=20, loc=(0, -0.42, top + 0.42))
    # its lamp still burns, until the creature is beaten
    glass = rig.material('lamp', '#FFF2B0' if pose != 'down' else '#6A5A48', rough=0.1, coat=1.0, emit='#FFE27A',
                         emit_strength=2.6 if pose != 'down' else 0.0)
    L.ring((0, -1.0, top + 0.13), 0.15, 0.045, band)
    flat(ball(0, top + 0.13, 0.14, glass, y=-0.98), 0.45)
    tip(hat, cant, 0, top)
    # and the scarf that came with it
    red = stone('scarf', '#E23B34', '#9C1C22', rough=0.8, coat=0.0, bump=0.5)
    stroke([(math.sin(a) * 0.86, -0.08 - math.cos(a) * 0.76, -0.8 + sag + 0.16 * abs(math.sin(a)) ** 2) for a in
            [k * 0.2 - 1.4 for k in range(15)]], 0.115, red)
    dot = rig.material('dot', '#FFE7B0', rough=0.6)
    for a in (-1.0, -0.62, -0.25, 0.12, 0.72, 1.06):
        flat(ball(math.sin(a) * 0.93, -0.79 + sag + 0.16 * math.sin(a) ** 2, 0.042, dot, y=-0.09 - math.cos(a) * 0.86), 0.5)
    ball(0.34, -0.86 + sag, 0.13, red, y=-0.86)
    for dx, turn_ in ((0.3, -0.25), (0.52, 0.35)):
        end = ball(dx, -1.06 + sag, 0.13, red, y=-0.84, sx=0.75, sz=1.6)
        end.rotation_euler = (0, -turn_, 0)
    # the one great eye, under a heavy brow
    state = {'idle': 'open', 'blink': 'shut', 'hurt': 'wide'}.get(pose, pose)
    eye(0, -0.62, 0.12 + sag, 0.37, '#FF9410', state, hood, deep, under=body, lidded=0.5, look=(0, -0.1))
    brow_z = {'idle': 0.56, 'blink': 0.52, 'hurt': 0.68, 'down': 0.6}[pose] + sag
    for s in (-1, 1):
        slant = {'idle': -0.36, 'blink': -0.3, 'hurt': 0.22, 'down': 0.3}[pose]
        b = boulder(17, 0.25, deep, (s * 0.27, -0.97, brow_z - slant * 0.06), (1.2, 0.55, 0.3), rough=0.14, sub=4)
        b.rotation_euler = (0, s * slant, 0)
    # mouth and tusks
    line, z = dark(), -0.46 + sag
    y = ground(0, z) - 0.02
    if pose in ('idle', 'blink'):
        # a wide grin, with gold where a tooth is gone
        flat(ball(0, z + 0.03, 0.2, line, y=y, sx=2.3, sz=0.75), 0.3)
        flat(ball(0, z - 0.03, 0.13, rig.material('maw', '#A8432E', rough=0.4, coat=0.4), y=y - 0.045, sx=1.9, sz=0.5), 0.3)
        for i, x in enumerate((-0.32, -0.12, 0.12, 0.32)):
            shard(x, y - 0.1, z - 0.1 + abs(x) * 0.12, 0.085 if abs(x) > 0.2 else 0.06, 0.27 if abs(x) > 0.2 else 0.15,
                  '#FFC22E' if i == 2 else '#FFF0CE', tilt=x * 0.4, sides=8, glow=0.12)
    elif pose == 'hurt':  # a yelp
        flat(ball(0, z - 0.06, 0.2, line, y=y, sx=1.25, sz=0.95), 0.3)
        flat(ball(0, z - 0.14, 0.12, rig.material('maw', '#A8432E', rough=0.4, coat=0.4), y=y - 0.05, sx=1.2, sz=0.6), 0.3)
        for s in (-1, 1):
            shard(s * 0.2, y - 0.08, z - 0.2, 0.06, 0.17, '#FFF0CE', tilt=s * 0.15, sides=8, glow=0.1)
    else:
        arc(0, y - 0.03, z - 0.28, 0.3, 0.2, math.pi * 0.2, math.pi * 0.8, 0.05, line)
        for s in (-1, 1):
            shard(s * 0.2, y - 0.06, z - 0.14, 0.07, 0.2, '#FFF0CE', tilt=s * 0.3, sides=8, glow=0.05)
        tip(start, 0.2, 0, -0.3)
    # fists that float beside it
    for s in (-1, 1):
        fz = {'idle': -0.42, 'blink': -0.42, 'hurt': -0.1, 'down': -0.98}[pose]
        fx = s * {'idle': 1.14, 'blink': 1.14, 'hurt': 1.2, 'down': 1.05}[pose]
        round_stone(60 + s, 0.3, body, (fx, -0.55, fz), (1.0, 0.85, 0.92), rough=0.16, sub=4)
        for k in range(3):
            round_stone(64 + k, 0.1, pale, (fx - s * 0.13 + s * k * 0.13, -0.8, fz - 0.14), (1, 0.8, 1.15),
                        rough=0.1, sub=3)
    # stones that circle it
    if pose != 'down':
        for i, (x, z, r) in enumerate(((-1.18, 0.55, 0.16), (1.2, 0.42, 0.19), (0.82, 1.08, 0.11), (-0.9, 1.0, 0.09))):
            k = 1.08 if pose == 'hurt' else 1.0
            round_stone(70 + i, r, deep, (x * k, -0.2, z * k), rough=0.25, sub=3)
            shard(x * k, -0.3 - r, z * k - 0.04, r * 0.3, r * 1.1, '#FFC53A', tilt=x * 0.5, glow=0.3)


# ---------------------------------------------------------------- The Iron Shell

def plate(x, z, r, iron, gold, turn=0.0):
    """A riveted hexagon bolted onto the shell."""
    y = ground(x, z)
    pts = [(math.cos(TAU * i / 6 + turn) * r, math.sin(TAU * i / 6 + turn) * r) for i in range(6)]
    o = poly(pts, 0.16, iron, bevel=0.05)
    o.location = (x, y - 0.0, z)
    inner = poly([(a * 0.6, b * 0.6) for a, b in pts], 0.1, BAND(), bevel=0.03)
    inner.location = (x, y - 0.07, z)
    # a cut stone in a brass seat
    T.torus((x, y - 0.13, z), T.TOWARD, r * 0.27, r * 0.075, gold)
    gem = T.sphere((x, y - 0.12, z), r * 0.25, rig.material('stud', '#1FD8C6', rough=0.08, coat=1.0, emit='#14B8AE', emit_strength=0.35),
                   (1, 0.7, 1), seg=10)
    for f in gem.data.polygons:
        f.use_smooth = False
    for i in range(6):
        a = TAU * i / 6 + turn
        ball(x + math.cos(a) * r * 0.76, z + math.sin(a) * r * 0.76, r * 0.085, gold, y=y - 0.09)


def BAND():
    return bpy.data.materials.get('band') or rig.material('band', '#73879C', metal=0.85, rough=0.4, coat=0.2)


def claw(s, x, z, shell, iron, gold, openness, tilt):
    """A pincer: a knuckle and two hooked jaws, tipped `tilt` radians from upright."""
    outline = [(0.02, 0.02), (-0.24, 0.05), (-0.37, 0.24), (-0.33, 0.45), (-0.13, 0.62), (-0.17, 0.43),
               (-0.15, 0.29), (-0.06, 0.2), (0.04, 0.17)]
    for side, size, y in ((1, 1.0, -0.7), (-1, 0.84, -0.76)):
        a = tilt + side * openness
        pts = []
        for px, pz in outline:
            px, pz = px * side * size * s * s, pz * size
            pts.append((x + px * math.cos(a) - pz * math.sin(a), z + px * math.sin(a) + pz * math.cos(a)))
        if side < 0:
            pts = pts[::-1]
        poly(pts, 0.2, iron, y=y, bevel=0.05)
    round_stone(90 + s, 0.29, shell, (x, -0.66, z), (1.0, 0.9, 0.92), rough=0.08, sub=4)
    ball(x, z, 0.09, gold, y=-0.99)


def iron_shell(pose):
    """A crab under a dome of bolted iron, crystals growing out of the top."""
    shell = stone('shell', '#2F9C9A', '#175A66', rough=0.45, coat=0.3, bump=0.55)
    deep = stone('deep', '#1E6470', '#0D343E', rough=0.55, coat=0.1, bump=0.5)
    hood = stone('hood', '#5CCFC2', '#2A8A8C', rough=0.4, coat=0.35, bump=0.35)
    iron = rig.material('iron', '#A9BACB', metal=0.85, rough=0.34, coat=0.3)
    band = BAND()
    gold = rig.gold('riv', '#FFC53A', 0.22)
    low = -0.12 if pose == 'down' else (-0.05 if pose == 'hurt' else 0.0)
    start = here()
    for i, (x, z, t, h, c) in enumerate(((-0.72, 0.5, -0.62, 0.62, '#2FE6D0'), (-0.32, 0.72, -0.22, 0.74, '#7FB6FF'),
                                         (0.12, 0.8, 0.08, 0.66, '#41F5E3'), (0.52, 0.66, 0.34, 0.72, '#7FB6FF'),
                                         (0.86, 0.38, 0.8, 0.52, '#2FE6D0'))):
        shard(x, 0.12, z - 0.12 + low, 0.17, h, c, tilt=t, lean=-0.1, glow=0.12)
    round_stone(17, 0.98, shell, (0, 0.05, 0.12 + low), (1.22, 0.78, 0.76), rough=0.07, cuts=4)
    for x, z, r, turn in ((0.0, 0.45, 0.33, 0.0), (-0.62, 0.3, 0.27, 0.3), (0.62, 0.3, 0.27, -0.3)):
        plate(x, z + low, r, iron, gold, turn)
    # grooves worn into the dome
    for pts in (((-1.0, 0.16), (-0.86, 0.32), (-0.88, 0.5)), ((-0.36, 0.56), (-0.3, 0.7), (-0.38, 0.8)),
                ((0.36, 0.58), (0.32, 0.72), (0.42, 0.8)), ((1.0, 0.18), (0.88, 0.3), (0.9, 0.46)), ((-0.3, 0.12), (-0.2, 0.22), (-0.26, 0.32))):
        vein([(x, z + low) for x, z in pts], 0.022, deep, lift=0.004)
    # the rim of the shell
    rim = []
    for i in range(21):
        x = -1.14 + 2.28 * i / 20
        rim.append((x, -0.82 + 0.34 * (x / 1.14) ** 2, -0.06 - 0.12 * (x / 1.14) ** 2 + low))
    stroke(rim, 0.12, band)
    T.tube([(x, y - 0.03, z + 0.115) for x, y, z in rim], 0.028, gold)
    T.tube([(x, y - 0.03, z - 0.105) for x, y, z in rim], 0.024, gold)
    for i in (2, 6, 10, 14, 18):
        x, y, z = rim[i]
        ball(x, z, 0.055, gold, y=y - 0.11)
    # the face underneath
    round_stone(33, 0.6, deep, (0, -0.1, -0.45 + low), (1.2, 0.85, 0.72), rough=0.08, cuts=4)
    state = {'idle': 'open', 'blink': 'shut'}.get(pose, pose)
    for s in (-1, 1):
        eye(s * 0.31, -0.72, -0.39 + low, 0.225, '#10C4C8', state, hood, band, under=shell, side=s, lidded=0.34, slant=0.36,
            look=(-s * 0.08, -0.1))
    line, z = dark(), -0.66 + low
    y = -0.66
    if pose in ('idle', 'blink'):
        arc(0, y - 0.03, z - 0.1, 0.2, 0.13, math.pi * 0.22, math.pi * 0.78, 0.035, line)
    elif pose == 'hurt':
        flat(ball(0, z, 0.11, line, y=y, sz=1.1), 0.3)
    else:
        arc(0, y - 0.03, z - 0.1, 0.15, 0.1, math.pi * 0.2, math.pi * 0.8, 0.032, line)
        tip(start, -0.15, 0, -0.5)
    openness = {'idle': 0.2, 'blink': 0.2, 'hurt': -0.05, 'down': 0.45}[pose]
    for s in (-1, 1):
        cx = s * {'idle': 1.02, 'blink': 1.02, 'hurt': 0.9, 'down': 0.9}[pose]
        cz = {'idle': -0.55, 'blink': -0.55, 'hurt': -0.4, 'down': -0.74}[pose]
        tilt = s * {'idle': -0.12, 'blink': -0.12, 'hurt': 0.45, 'down': -1.5}[pose]
        claw(s, cx, cz, shell, iron, gold, openness, tilt)
        # legs
        for k in range(2):
            x0 = s * (0.6 - k * 0.24)
            stroke([(x0, -0.3, -0.7 + low), (x0 + s * 0.16, -0.4, -1.0 + low * 0.3),
                    (x0 + s * 0.14, -0.4, -1.16)], 0.085, band)


# ---------------------------------------------------------------- The Tremor

def tremor(pose):
    """A basalt brute with a furnace in its mouth and fists like anvils."""
    rnd = random.Random(2305)
    rock = stone('rock', '#6A4548', '#3A2328', rough=0.6, coat=0.12, bump=0.9)
    deep = stone('deep', '#452C32', '#241418', rough=0.65, coat=0.08, bump=0.8)
    hood = stone('hood', '#8A5E5C', '#553438', rough=0.55, coat=0.2, bump=0.5)
    hot_k = 0.35 if pose == 'down' else 2.6
    hot = rig.material('hot', '#FF7A14', emit='#FF6A0E', emit_strength=hot_k)
    bright = rig.material('bright', '#FFD24A', emit='#FFB81E', emit_strength=hot_k * 0.9)
    low = -0.1 if pose == 'down' else (0.06 if pose == 'raise' else 0.0)
    start = here()
    # a crown of obsidian, alight at the tips
    for i in range(9):
        a = math.pi * (0.04 + i * 0.92 / 8)
        big = i % 2 == 0
        x, z = math.cos(a) * 0.7, 0.12 + math.sin(a) * 0.66 + low
        h = (0.66 if big else 0.42) * (0.75 if pose == 'down' else 1.0)
        shard(x, 0.12, z, 0.17 if big else 0.13, h, '#3A2028', tilt=math.pi / 2 - a, glow=0.02)
        shard(x + math.cos(a) * h * 0.55, 0.02, z + math.sin(a) * h * 0.55, 0.075 if big else 0.055, h * 0.52,
              '#FF7A18', tilt=math.pi / 2 - a, glow=0.1 if pose == 'down' else 0.75)
    round_stone(23, 0.86, rock, (0, 0, -0.06 + low), (1.08, 0.82, 1.0), rough=0.17, cuts=14)
    for s in (-1, 1):
        round_stone(52 + s, 0.36, deep, (s * 0.82, -0.05, 0.3 + low), (1.0, 0.9, 0.85), rough=0.2, sub=4)
    # fissures with fire in them
    for pts in (((-0.62, 0.04), (-0.52, -0.16), (-0.65, -0.34), (-0.53, -0.56)), ((-0.65, -0.34), (-0.74, -0.42), (-0.76, -0.52)),
                ((0.66, 0.08), (0.54, -0.14), (0.68, -0.38), (0.6, -0.54)), ((0.54, -0.14), (0.46, -0.2), (0.47, -0.3)),
                ((-0.14, 0.74), (-0.02, 0.62), (-0.1, 0.5)), ((-0.02, 0.62), (0.1, 0.6), (0.16, 0.66)),
                ((0.34, -0.7), (0.2, -0.82))):
        vein([(x, z + low) for x, z in pts], 0.032, hot)
    # chips knocked out of the hide
    for i, (x, z, k) in enumerate(((-0.42, 0.62, 0.09), (0.42, 0.58, 0.1), (0.8, -0.24, 0.08), (-0.8, -0.2, 0.09), (0.42, -0.66, 0.08))):
        boulder(610 + i, k, deep, (x, ground(x, z + low) + k * 0.2, z + low), (1.2, 0.6, 0.8), sub=2)
    # embers in iron sockets, under a heavy brow
    line = dark()
    iron = rig.material('iron', '#5A4A4C', metal=0.85, rough=0.38, coat=0.3)
    state = {'idle': 'open', 'raise': 'wide', 'blink': 'shut'}.get(pose, pose)
    seats = [ground(s * 0.3, 0.17 + low) for s in (-1, 1)]
    for s, y in zip((-1, 1), seats):
        eye(s * 0.3, y + 0.03, 0.17 + low, 0.195, '#FF5A0A', state, hood, iron, under=rock, side=s, lidded=0.3, slant=0.42,
            look=(-s * 0.08, -0.12), ball_='#FFDF9E', small=1.0 if pose != 'raise' else 1.25, line=hot if pose in ('blink', 'hurt', 'down') else None)
        brow = boulder(58, 0.27, deep, (s * 0.32, -0.92, 0.45 + low + (0.05 if pose == 'raise' else 0)),
                       (1.35, 0.6, 0.45), rough=0.2, sub=4)
        brow.rotation_euler = (0, s * (0.12 if pose == 'down' else -0.34), 0)
    # the furnace
    z = -0.3 + low
    y = ground(0, z) - 0.02
    open_h = {'idle': 0.62, 'blink': 0.62, 'hurt': 0.95, 'down': 0.34, 'raise': 1.0}[pose]
    wide = {'idle': 1.55, 'blink': 1.55, 'hurt': 0.9, 'down': 1.3, 'raise': 1.4}[pose]
    flat(ball(0, z, 0.33, line, y=y + 0.02, sx=wide, sz=open_h), 0.3)
    flat(ball(0, z - 0.02, 0.26, hot, y=y - 0.04, sx=wide, sz=open_h * 0.92), 0.3)
    flat(ball(0, z - 0.09 * open_h, 0.14, bright, y=y - 0.1, sx=wide, sz=open_h * 0.7), 0.3)
    tooth = rig.material('tooth', '#E9D3BC', rough=0.45, coat=0.3)
    half = 0.33 * open_h
    wx = wide / 1.5
    for i, x in enumerate((-0.33, -0.11, 0.11, 0.33)):
        x *= wx
        edge = math.sqrt(max(0.05, 1 - (x / (0.34 * wide)) ** 2))
        fang(x, y - 0.14, z + half * edge + 0.05, 0.085, -(0.12 + 0.08 * open_h), tooth)
        if i < 3:
            x += 0.11 * wx
            edge = math.sqrt(max(0.05, 1 - (x / (0.34 * wide)) ** 2))
            fang(x, y - 0.14, z - half * edge - 0.05, 0.075, 0.1 + 0.07 * open_h, tooth)
    # chin
    round_stone(55, 0.2, rock, (0, -0.6, -0.78 + low - (0.06 if open_h > 0.9 else 0)),
                (1.9, 0.9, 0.55), rough=0.15, sub=4)
    if pose == 'down':
        tip(start, 0.17, 0, -0.4)
    else:
        point_light(0, -1.5, z, (1.0, 0.4, 0.06), 12, 0.2)
    # fists
    for s in (-1, 1):
        fx = s * {'idle': 1.04, 'blink': 1.04, 'hurt': 1.16, 'down': 1.08, 'raise': 0.98}[pose]
        fz = {'idle': -0.62, 'blink': -0.62, 'hurt': -0.28, 'down': -0.94, 'raise': 0.78}[pose]
        if pose == 'raise':
            stroke([(s * 0.8, -0.15, 0.2), (s * 1.12, -0.3, 0.4), (s * 1.02, -0.45, 0.68)], 0.2, deep)
        round_stone(50 + s, 0.4, rock, (fx, -0.56, fz), (0.96, 0.85, 0.9), rough=0.18, sub=4, cuts=12)
        for k in range(3):
            round_stone(75 + k, 0.125, deep, (fx + s * (k - 1.1) * 0.19, -0.9, fz - 0.13 + (0.3 if pose == 'raise' else 0)),
                        (1, 0.8, 1.2), rough=0.14, sub=3)
        vein([(fx - 0.22, fz + 0.16), (fx - 0.04, fz + 0.06), (fx + 0.06, fz + 0.14), (fx + 0.2, fz + 0.1)], 0.024, hot)
    if pose in ('raise', 'hurt'):
        for i in range(7):
            x = rnd.uniform(-1.3, 1.3)
            boulder(400 + i, rnd.uniform(0.05, 0.1), deep, (x, -0.7, rnd.uniform(1.0, 1.36)), sub=2)


# ---------------------------------------------------------------- The Star Eye

def ring3d(r, t, mat, tilt, spin, z=0.0, y=0.0, a0=0.0, a1=TAU):
    """A hoop round the creature, tipped towards the viewer and turned."""
    n = 80
    pts = []
    ct, st, cs, ss = math.cos(tilt), math.sin(tilt), math.cos(spin), math.sin(spin)
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n
        x, d, h = math.cos(a) * r, math.sin(a) * r, 0.0
        d, h = d * ct - h * st, d * st + h * ct
        x, h = x * cs - h * ss, x * ss + h * cs
        pts.append((x, y + d, z + h))
    stroke(pts, t, mat)
    return pts


def star(x, y, z, r, mat, points=4, turn=0.0, depth=0.09):
    o = poly(star_pts(points, r, r * 0.4), depth, mat, bevel=0.02)
    o.location = (x, y, z)
    o.rotation_euler = (0, turn, 0)
    return o


def star_eye(pose):
    """The one amethyst of the deep, shut in night-blue stone and held in an orrery of dark brass."""
    lid = stone('lid', '#33509E', '#141F50', rough=0.42, coat=0.35, bump=0.16)
    deep = stone('deep', '#22356F', '#0D1538', rough=0.5, coat=0.2, bump=0.5)
    gold = rig.gold('hoop', '#B9812C', 0.26)
    pale = rig.gold('pale', '#E0AC4C', 0.2)
    down = pose == 'down'
    low = -0.06 if down else 0.0
    r, cy, cz = 0.74, -0.02, 0.04 + low
    start = here()
    # wings of ice-blue crystal
    k = 0.72 if down else (1.03 if pose == 'hurt' else 1.0)
    for s in (-1, 1):
        for x, z, w, h, c, t, fold in ((0.56, 0.28, 0.18, 0.84, '#3F7FE0', 0.95, 0.6), (0.6, 0.02, 0.14, 0.68, '#7FC0F0', 1.5, 0.45),
                                       (0.56, -0.24, 0.11, 0.52, '#2F62C4', 2.1, 0.3)):
            shard(s * x, 0.2, cz + z, w, h * k, c, tilt=s * (t + (fold if down else 0)), glow=0.1)
    # the ball itself, bound with brass
    iris = '#8E3BEA'
    state = {'idle': 'open', 'hurt': 'wide'}.get(pose, pose)
    eye(0, cy, cz, r * 0.93, iris, state, lid, gold, under=deep, lidded=0.44, low=-0.62, look=(0, -0.04), ball_='#9DB3E2', seat=0.97,
        small=0.92 if pose != 'hurt' else 1.05, pupil='star', line=gold if pose in ('shut', 'down') else None)
    face = Matrix.Translation((0, cy, cz)) @ T.FACE.to_4x4()
    for a in ([0.22, 0.36, 0.5, 0.64, 0.78] if pose != 'hurt' else [0.38, 0.5, 0.62]):  # rivets along the brow
        a *= math.pi
        d = Vector((math.cos(a) * 0.86, math.sin(a) * 0.86, 0.5))
        T.sphere(face @ (d * r * 1.055), 0.032, pale, seg=16)
    if down:
        tip(start, 0.24, 0, cz)
    # the orrery: whole in every picture, so it never reaches further than 1.33 from the middle
    tilt = math.radians(68 if not down else 78)
    pts = ring3d(1.12, 0.055, gold, tilt, math.radians(-16 if not down else -34), z=cz - (0.04 if down else 0))
    ring3d(1.03, 0.018, pale, tilt, math.radians(-16 if not down else -34), z=cz - (0.04 if down else 0))
    for i in (6, 30, 52, 70):
        x, y, z = pts[i]
        T.torus((x, y - 0.03, z), T.TOWARD, 0.085, 0.03, pale)
        T.sphere((x, y - 0.04, z), 0.075, rig.material('sapphire', '#2E6FE0', rough=0.08, coat=1.0, emit='#1E50C0', emit_strength=0.25))
    if not down:
        for i, (x, z, rr) in enumerate(((-1.08, 0.94, 0.13), (1.12, 0.84, 0.11), (-1.04, -0.9, 0.1), (1.06, -0.92, 0.13))):
            star(x, -0.4, z, rr, pale, turn=(i - 1.5) * 0.2)
    for i in range(5):
        x = -0.66 + i * 0.33
        boulder(500 + i, 0.12 + 0.04 * (i % 2), deep, (x, -0.3, -1.05 - 0.08 * (i % 2)), (1.2, 0.9, 0.7), sub=3)
    point_light(0, -1.9, -0.6, (0.5, 0.68, 1.0), 12, 0.3)


BUILD = {'soil': drifter, 'crystal': iron_shell, 'magma': tremor, 'abyss': star_eye}


# world units across the picture: enough that nothing touches its edge in any pose
SPAN = {'soil': 3.1, 'crystal': 3.12, 'magma': 3.14, 'abyss': 3.0}
QUALITY = 80


def render(mood, pose, folder, size, samples):
    studio()
    if mood == 'magma':
        # the cold rim lamps leave a blue smear on dark lava
        for o in bpy.context.scene.objects:
            if o.type == 'LIGHT' and o.data.color[2] > o.data.color[0]:
                o.data.color = (1.0, 0.66, 0.42)
    BUILD[mood](pose)
    point_light(-1.0, -1.9, 1.1, (1.0, 0.95, 0.85), 20, 0.35)
    scene = bpy.context.scene
    scene.camera.data.ortho_scale = SPAN[mood]
    scene.cycles.samples = samples
    scene.cycles.adaptive_threshold = 0.04
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.filepath = os.path.join(folder, file_name(mood, pose) + '.png')
    bpy.ops.render.render(write_still=True)
    print(mood, pose, Image.open(scene.render.filepath).getbbox(), flush=True)


def file_name(mood, pose):
    return 'boss-' + mood + ('' if pose == 'idle' else '-' + pose)


def pack(mood, pose, folder):
    """The dark line round the figure, then the file the game loads."""
    name = file_name(mood, pose)
    img = Image.open(os.path.join(folder, name + '.png')).convert('RGBA')
    grown = img.getchannel('A').filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(0.6))
    base = Image.new('RGBA', img.size, (*rig.INK, 0))
    base.putalpha(grown)
    base.alpha_composite(img)
    path = os.path.join(rig.ASSETS, 'dig', name + '.webp')
    base.save(path, 'WEBP', quality=QUALITY, method=6)
    print(name, os.path.getsize(path), flush=True)


def main(args=()):
    moods = [a for a in args if a in POSES] or list(POSES)
    poses = [a for a in args if a not in POSES and a != 'pack']
    jobs = [(m, p) for m in moods for p in POSES[m] if not poses or p in poses]
    draft = os.environ.get('BOSS_DRAFT')
    with tempfile.TemporaryDirectory() as tmp:
        folder = draft or os.environ.get('BOSS_SCRATCH') or tmp
        os.makedirs(folder, exist_ok=True)
        for job in jobs:
            if 'pack' not in args:
                render(*job, folder, 192 if draft else 384, 8 if draft else 32)
            if not draft:
                pack(*job, folder)


if __name__ == '__main__':
    main(sys.argv[1:])
