"""The four Deep Dig bosses, each in the poses the screen plays: src/assets/dig/boss-<mood>[-pose].webp.

    python art/dig_bosses.py [soil|crystal|magma|abyss] [pose ...]

idle is the plain name; blink (or shut, for the Star Eye), hurt and down are reactions; the Tremor also
raises its fists before it drops rubble. Every pose of one creature is built from the same seeds, so only
the face and limbs change between frames.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Vector  # noqa: E402

import rig  # noqa: E402
from dig import (TAU, ball, boulder, glow_mat, link, mesh_obj, point_light, poly, round_stone, shard,  # noqa: E402
                 shoot, star_pts, stone)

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


def cap(x, y, z, r, mat, above=None, below=None):
    """Part of a shell round an eyeball: an eyelid. Heights are in radii from the middle."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=26, radius=r)
    if above is not None:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, above * r),
                               plane_no=(0, 0, 1), clear_inner=True)
    if below is not None:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, below * r),
                               plane_no=(0, 0, 1), clear_outer=True)
    o = mesh_obj(bm, mat, (x, y, z), smooth=True)
    mod = o.modifiers.new('t', 'SOLIDIFY')
    mod.thickness = r * 0.07
    return o


def dark():
    return rig.material('line', '#1A0A06', rough=0.55)


def white():
    return glow_mat('#FFFFFF', 1.6)


def eye(x, y, z, r, iris, state, lid, lidded=0.0, side=0, look=(0.0, -0.04)):
    """One eye in `state`: open, shut, hurt (screwed up) or down (crossed out)."""
    line = dark()
    if state == 'shut':
        ball(x, z, r * 1.02, lid, y=y)
        arc(x, y - r * 1.02, z + r * 0.18, r * 0.66, r * 0.42, math.pi * 1.12, math.pi * 1.88, r * 0.1, line)
        return
    if state == 'hurt':
        ball(x, z, r * 1.02, lid, y=y)
        d = -side if side else 1
        front = y - r * 1.08
        stroke([(x - d * r * 0.55, front, z + r * 0.42), (x + d * r * 0.42, front - r * 0.04, z),
                (x - d * r * 0.55, front, z - r * 0.42)], r * 0.13, line)
        return
    sclera = rig.material('sclera', '#FFF6E6', rough=0.18, coat=0.8, emit='#FFF6E6', emit_strength=0.12)
    ball(x, z, r, sclera, y=y)
    front = y - r
    if state == 'down':
        for s in (-1, 1):
            stroke([(x - r * 0.45, front - 0.02, z + s * r * 0.45), (x + r * 0.45, front - 0.02, z - s * r * 0.45)],
                   r * 0.13, line)
        return
    ix, iz = x + look[0] * r, z + look[1] * r
    flat(ball(ix, iz, r * 0.6, glow_mat(iris, 1.15), y=front + r * 0.12), 0.35)
    flat(ball(ix, iz, r * 0.34, line, y=front - r * 0.06), 0.3)
    ball(ix - r * 0.2, iz + r * 0.24, r * 0.14, white(), y=front - r * 0.14)
    ball(ix + r * 0.18, iz - r * 0.2, r * 0.065, white(), y=front - r * 0.14)
    if lidded:
        cap(x, y, z, r * 1.07, lid, above=lidded)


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
    """A mossy, one-eyed boulder with floating stone fists."""
    rnd = random.Random(4101)
    body = stone('body', '#BC834E', '#7C4E30', rough=0.66, coat=0.1, bump=0.3)
    deep = stone('deep', '#80502F', '#523220', rough=0.72, coat=0.05, bump=0.3)
    pale = stone('pale', '#D8AD78', '#A87C50', rough=0.6, coat=0.1, bump=0.5)
    moss = stone('moss', '#83C23C', '#47781F', rough=0.75, coat=0.0, bump=1.0)
    sag = -0.06 if pose == 'down' else 0.0
    round_stone(41, 0.92, body, (0, 0, -0.14 + sag), (1.08, 0.82, 0.95), rough=0.16, cuts=8)
    # stones set into its hide
    for i, (x, z, r) in enumerate(((-0.66, -0.34, 0.17), (0.68, -0.22, 0.14), (0.5, -0.66, 0.12),
                                   (-0.46, -0.72, 0.1), (-0.72, 0.16, 0.1))):
        y = ground(x, z + sag)
        boulder(200 + i, r, pale if i % 2 else deep, (x, y + r * 0.25, z + sag), (1, 0.55, 0.85), rough=0.2, sub=3)
    # a cap of moss with a sprout
    for i in range(44):
        a = rnd.uniform(0.14, 0.86) * math.pi
        x = math.cos(a) * rnd.uniform(0.45, 0.93)
        z = -0.14 + math.sin(a) * rnd.uniform(0.76, 0.93) + sag
        boulder(300 + i, rnd.uniform(0.1, 0.2), moss, (x, rnd.uniform(-0.62, 0.05), z), (1.15, 0.9, 0.62), rough=0.35, sub=3)
    droop = 0.5 if pose == 'down' else 0.0
    stroke([(0.05, -0.2, 0.68 + sag), (0.08 + droop * 0.2, -0.24, 0.98 - droop * 0.2 + sag)], 0.035, moss)
    for s, tilt in ((-1, 0.5), (1, -0.35)):
        leaf = ball(0.08 + droop * 0.2 + s * 0.16, 1.02 - droop * (0.34 if s > 0 else 0.2) + sag, 0.15, moss,
                    y=-0.24, sx=1.25, sz=0.5)
        leaf.rotation_euler = (0, tilt + droop * s, 0)
    for s in (-1, 1):
        shard(s * 0.62, 0.05, 0.3 + sag, 0.17, 0.62, '#FFB31E', tilt=s * 0.72, glow=0.16)
        shard(s * 0.76, 0.0, 0.18 + sag, 0.1, 0.36, '#FFC94A', tilt=s * 1.15, glow=0.16)
    # the one great eye, under a heavy brow
    state = {'idle': 'open', 'blink': 'shut'}.get(pose, pose)
    eye(0, -0.66, 0.14 + sag, 0.4, '#FF9D14', state, deep, look=(0, -0.08))
    brow_z = {'idle': 0.6, 'blink': 0.55, 'hurt': 0.56, 'down': 0.66}[pose] + sag
    for s in (-1, 1):
        slant = {'idle': -0.36, 'blink': -0.3, 'hurt': -0.55, 'down': 0.3}[pose]
        b = boulder(17, 0.25, deep, (s * 0.27, -0.97, brow_z - slant * 0.06), (1.2, 0.55, 0.3), rough=0.14, sub=4)
        b.rotation_euler = (0, s * slant, 0)
    # mouth and tusks
    line, z = dark(), -0.46 + sag
    y = ground(0, z) - 0.02
    if pose in ('idle', 'blink'):
        arc(0, y - 0.03, z + 0.2, 0.46, 0.3, math.pi * 1.2, math.pi * 1.8, 0.055, line)
        for s in (-1, 1):
            shard(s * 0.25, y - 0.06, z - 0.07, 0.075, 0.24, '#FFF0CE', tilt=s * 0.15, sides=8, glow=0.1)
    elif pose == 'hurt':
        stroke([(-0.36, y - 0.04, z - 0.06), (-0.18, y - 0.07, z + 0.05), (0, y - 0.08, z - 0.07),
                (0.18, y - 0.07, z + 0.05), (0.36, y - 0.04, z - 0.06)], 0.05, line)
    else:
        flat(ball(0, z - 0.06, 0.2, line, y=y, sx=1.15, sz=0.9), 0.3)
        flat(ball(0.07, z - 0.22, 0.13, rig.material('tongue', '#E0605A', rough=0.3, coat=0.6), y=y - 0.08,
                  sz=1.25), 0.4)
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
    else:
        for i, (x, z) in enumerate(((-0.55, 1.05), (0.1, 1.24), (0.72, 1.0))):
            o = poly(star_pts(5, 0.17, 0.075), 0.08, glow_mat('#FFD23F', 1.2), y=-0.8, bevel=0.02)
            o.location = (x, -0.8, z)


# ---------------------------------------------------------------- The Iron Shell

def plate(x, z, r, iron, gold, turn=0.0):
    """A riveted hexagon bolted onto the shell."""
    y = ground(x, z)
    pts = [(math.cos(TAU * i / 6 + turn) * r, math.sin(TAU * i / 6 + turn) * r) for i in range(6)]
    o = poly(pts, 0.16, iron, bevel=0.05)
    o.location = (x, y - 0.0, z)
    ball(x, z, r * 0.2, gold, y=y - 0.12)
    for i in range(6):
        a = TAU * i / 6 + turn
        ball(x + math.cos(a) * r * 0.7, z + math.sin(a) * r * 0.7, r * 0.075, gold, y=y - 0.09)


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
    iron = rig.material('iron', '#A9BACB', metal=0.85, rough=0.34, coat=0.3)
    band = rig.material('band', '#73879C', metal=0.85, rough=0.4, coat=0.2)
    gold = rig.gold('riv', '#FFC53A', 0.22)
    low = -0.12 if pose == 'down' else (-0.05 if pose == 'hurt' else 0.0)
    for i, (x, z, t, h, c) in enumerate(((-0.72, 0.5, -0.62, 0.62, '#2FE6D0'), (-0.32, 0.72, -0.22, 0.74, '#7FB6FF'),
                                         (0.12, 0.8, 0.08, 0.66, '#41F5E3'), (0.52, 0.66, 0.34, 0.72, '#7FB6FF'),
                                         (0.86, 0.38, 0.8, 0.52, '#2FE6D0'))):
        shard(x, 0.12, z - 0.12 + low, 0.17, h, c, tilt=t, lean=-0.1, glow=0.12)
    round_stone(17, 0.98, shell, (0, 0.05, 0.12 + low), (1.22, 0.78, 0.76), rough=0.07, cuts=4)
    for x, z, r, turn in ((0.0, 0.45, 0.33, 0.0), (-0.62, 0.3, 0.27, 0.3), (0.62, 0.3, 0.27, -0.3)):
        plate(x, z + low, r, iron, gold, turn)
    # the rim of the shell
    rim = []
    for i in range(21):
        x = -1.14 + 2.28 * i / 20
        rim.append((x, -0.82 + 0.34 * (x / 1.14) ** 2, -0.06 - 0.12 * (x / 1.14) ** 2 + low))
    stroke(rim, 0.12, band)
    for i in (2, 6, 10, 14, 18):
        x, y, z = rim[i]
        ball(x, z, 0.055, gold, y=y - 0.11)
    # the face underneath
    round_stone(33, 0.6, deep, (0, -0.1, -0.45 + low), (1.2, 0.85, 0.72), rough=0.08, cuts=4)
    state = {'idle': 'open', 'blink': 'shut'}.get(pose, pose)
    for s in (-1, 1):
        eye(s * 0.3, -0.74, -0.34 + low, 0.23, '#14D8C8', state, shell, lidded=0.42 if pose == 'idle' else 0.0, side=s,
            look=(-s * 0.1, -0.1))
        if pose == 'idle':
            stroke([(s * 0.08, -1.02, -0.16 + low), (s * 0.52, -1.0, -0.06 + low)], 0.045, band)
    line, z = dark(), -0.66 + low
    y = -0.66
    if pose in ('idle', 'blink'):
        arc(0, y - 0.03, z - 0.1, 0.2, 0.13, math.pi * 0.22, math.pi * 0.78, 0.035, line)
    elif pose == 'hurt':
        flat(ball(0, z, 0.11, line, y=y, sz=1.1), 0.3)
    else:
        stroke([(-0.2, y - 0.04, z - 0.04), (-0.07, y - 0.05, z + 0.03), (0.07, y - 0.05, z - 0.04),
                (0.2, y - 0.04, z + 0.03)], 0.03, line)
    openness = {'idle': 0.2, 'blink': 0.2, 'hurt': -0.05, 'down': 0.45}[pose]
    for s in (-1, 1):
        cx = s * {'idle': 1.04, 'blink': 1.04, 'hurt': 0.9, 'down': 0.9}[pose]
        cz = {'idle': -0.55, 'blink': -0.55, 'hurt': -0.4, 'down': -0.74}[pose]
        tilt = s * {'idle': -0.12, 'blink': -0.12, 'hurt': 0.45, 'down': -1.5}[pose]
        claw(s, cx, cz, shell, iron, gold, openness, tilt)
        # legs
        for k in range(2):
            x0 = s * (0.6 - k * 0.24)
            stroke([(x0, -0.3, -0.7 + low), (x0 + s * 0.16, -0.4, -1.0 + low * 0.3),
                    (x0 + s * 0.14, -0.4, -1.16)], 0.085, band)
    if pose == 'down':
        for x, z in ((-0.5, 1.18), (0.2, 1.3), (0.78, 1.02)):
            o = poly(star_pts(5, 0.15, 0.065), 0.08, glow_mat('#FFD23F', 1.2), y=-0.8, bevel=0.02)
            o.location = (x, -0.8, z)


# ---------------------------------------------------------------- The Tremor

def tremor(pose):
    """A basalt brute with a furnace in its mouth and fists like anvils."""
    rnd = random.Random(2305)
    rock = stone('rock', '#6A4548', '#3A2328', rough=0.6, coat=0.12, bump=0.9)
    deep = stone('deep', '#452C32', '#241418', rough=0.65, coat=0.08, bump=0.8)
    hot_k = 0.35 if pose == 'down' else 2.6
    hot = rig.material('hot', '#FF7A14', emit='#FF6A0E', emit_strength=hot_k)
    bright = rig.material('bright', '#FFD24A', emit='#FFB81E', emit_strength=hot_k * 0.9)
    low = -0.1 if pose == 'down' else (0.06 if pose == 'raise' else 0.0)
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
    for pts in (((-0.62, 0.02), (-0.5, -0.18), (-0.66, -0.34), (-0.52, -0.56)),
                ((0.66, 0.06), (0.52, -0.14), (0.68, -0.4)),
                ((-0.14, 0.72), (-0.02, 0.6), (-0.1, 0.5)),
                ((0.34, -0.7), (0.2, -0.82))):
        stroke([(x, ground(x, z + low) - 0.012, z + low) for x, z in pts], 0.028, hot)
    # eyes: two slits of fire under a heavy brow
    line = dark()
    for s in (-1, 1):
        x, z = s * 0.3, 0.2 + low
        y = ground(x, z) - 0.03
        flat(ball(x, z, 0.19, line, y=y + 0.02, sx=1.2, sz=0.85), 0.3)
        if pose in ('idle', 'raise'):
            o = flat(ball(x, z - 0.01, 0.135, bright, y=y - 0.04, sx=1.3, sz=0.72), 0.3)
            o.rotation_euler = (0, s * -0.26, 0)
            flat(ball(x - s * 0.02, z - 0.02, 0.05, line, y=y - 0.1, sx=0.6, sz=1.3), 0.3)
        elif pose == 'blink':
            arc(x, y - 0.05, z + 0.06, 0.15, 0.1, math.pi * 1.15, math.pi * 1.85, 0.032, hot)
        elif pose == 'hurt':
            stroke([(x + s * 0.13, y - 0.07, z + 0.09), (x - s * 0.09, y - 0.09, z),
                    (x + s * 0.13, y - 0.07, z - 0.09)], 0.038, bright)
        else:
            for k in (-1, 1):
                stroke([(x - 0.11, y - 0.07, z + k * 0.11), (x + 0.11, y - 0.07, z - k * 0.11)], 0.034,
                       rig.material('ash', '#C9B0A8', rough=0.6))
        brow = boulder(58, 0.27, deep, (s * 0.32, -0.92, 0.44 + low + (0.04 if pose == 'raise' else 0)),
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
    if pose != 'down':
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
        stroke([(fx - 0.2, -0.93, fz + 0.14), (fx, -0.97, fz + 0.05), (fx + 0.18, -0.92, fz + 0.13)], 0.022, hot)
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
    """A great eye with a star for a pupil, held in a golden orrery."""
    rnd = random.Random(6106)
    lid = stone('lid', '#6A4CC0', '#34206E', rough=0.5, coat=0.25, bump=0.55)
    gold = rig.gold('hoop', '#FFC53A', 0.2)
    pale = rig.gold('pale', '#FFE59A', 0.16)
    glow = glow_mat('#FFE58A', 1.3)
    dim = pose == 'down'
    low = -0.14 if dim else 0.0
    r, cy, cz = 0.74, -0.02, 0.04 + low
    # violet crystal wings
    for s in (-1, 1):
        k = 0.7 if dim else (1.08 if pose == 'hurt' else 1.0)
        shard(s * 0.56, 0.2, cz + 0.28, 0.18, 0.88 * k, '#C85CFF', tilt=s * (0.95 + (0.6 if dim else 0)), glow=0.18)
        shard(s * 0.6, 0.22, cz + 0.02, 0.14, 0.72 * k, '#7FB6FF', tilt=s * (1.5 + (0.45 if dim else 0)), glow=0.18)
        shard(s * 0.56, 0.2, cz - 0.24, 0.11, 0.54 * k, '#FF6FD8', tilt=s * (2.1 + (0.3 if dim else 0)), glow=0.18)
    tilt = math.radians(68 if not dim else 84)
    pts = ring3d(1.14, 0.055, gold, tilt, math.radians(-16 if not dim else -30), z=cz - (0.3 if dim else 0))
    for i in (6, 30, 52, 70):
        x, y, z = pts[i]
        star(x, y - 0.06, z, 0.17, pale, turn=i)
    if pose == 'idle':
        sclera = rig.material('sclera', '#FBF2FF', rough=0.14, coat=0.9, emit='#E9D8FF', emit_strength=0.14)
        ball(0, cz, r, sclera, y=cy)
        front = cy - r
        flat(ball(0, cz - 0.02, r * 0.58, rig.material('rim', '#3A1670', rough=0.2, coat=0.8), y=front + 0.09), 0.32)
        flat(ball(0, cz - 0.02, r * 0.5, glow_mat('#B44DFF', 1.5), y=front + 0.02), 0.3)
        flat(ball(0, cz - 0.02, r * 0.34, glow_mat('#FF9BF0', 1.2), y=front - 0.05), 0.28)
        star(0, front - 0.14, cz - 0.02, r * 0.38, dark(), points=4, depth=0.05)
        ball(-0.17, cz + 0.19, 0.085, white(), y=front - 0.17)
        ball(0.14, cz - 0.2, 0.04, white(), y=front - 0.17)
        cap(0, cy, cz, r * 1.07, lid, above=0.56)
        cap(0, cy, cz, r * 1.06, lid, below=-0.7)
    elif pose == 'hurt':
        sclera = rig.material('sore', '#FFD6E2', rough=0.16, coat=0.9, emit='#FF9AB4', emit_strength=0.2)
        ball(0, cz, r, sclera, y=cy)
        front = cy - r
        flat(ball(0, cz, r * 0.3, glow_mat('#B44DFF', 1.5), y=front + 0.02), 0.3)
        star(0, front - 0.12, cz, r * 0.22, dark(), points=4, depth=0.05)
        ball(-0.1, cz + 0.1, 0.05, white(), y=front - 0.14)
        for s in (-1, 1):
            stroke([(s * 0.62, -0.5, cz + 0.02), (s * 0.45, -0.62, cz - 0.03)], 0.018, glow_mat('#FF4A6A', 1.0))
        cap(0, cy, cz, r * 1.07, lid, above=0.24)
        cap(0, cy, cz, r * 1.06, lid, below=-0.3)
    else:
        ball(0, cz, r, lid, y=cy)
        front = cy - r
        if pose == 'shut':
            arc(0, front - 0.02, cz + 0.2, 0.56, 0.36, math.pi * 1.14, math.pi * 1.86, 0.05, gold)
            for i in range(5):
                a = math.pi * (1.26 + i * 0.12)
                x, z = math.cos(a) * 0.56, cz + 0.2 + math.sin(a) * 0.36
                stroke([(x, front + 0.02, z), (x * 1.18, front + 0.02, z - 0.14)], 0.028, gold)
            star(0, front - 0.03, cz + 0.34, 0.11, glow)
        else:
            for s in (-1, 1):
                for k in (-1, 1):
                    stroke([(s * 0.27 - 0.13, front + 0.03, cz + 0.08 + k * 0.13),
                            (s * 0.27 + 0.13, front + 0.03, cz + 0.08 - k * 0.13)], 0.042,
                           rig.material('ash', '#D9CCF4', rough=0.5))
            arc(0, front + 0.06, cz - 0.42, 0.2, 0.12, math.pi * 0.2, math.pi * 0.8, 0.032, dark())
    if not dim:
        for x, z, rr in ((-1.1, 0.96, 0.15), (1.16, 0.84, 0.12), (-1.06, -0.9, 0.11), (1.08, -0.94, 0.16),
                         (0.05, 1.22, 0.1)):
            star(x, -0.4, z, rr, glow, turn=rnd.uniform(-0.4, 0.4))
    else:
        for x, z in ((-0.52, 1.02), (0.16, 1.2), (0.74, 0.96)):
            star(x, -0.8, z, 0.17, glow_mat('#FFD23F', 1.2), points=5)
    for i in range(5):
        x = -0.66 + i * 0.33
        boulder(500 + i, 0.12 + 0.04 * (i % 2), lid, (x, -0.3, -1.05 - 0.08 * (i % 2)), (1.2, 0.9, 0.7), sub=3)
    point_light(0, -1.9, -0.6, (0.75, 0.45, 1.0), 14, 0.3)


BUILD = {'soil': drifter, 'crystal': iron_shell, 'magma': tremor, 'abyss': star_eye}


def render(mood, pose):
    studio()
    BUILD[mood](pose)
    point_light(-1.0, -1.9, 1.1, (1.0, 0.95, 0.85), 20, 0.35)
    name = 'boss-' + mood + ('' if pose == 'idle' else '-' + pose)
    shoot(name, 384, 384, 3.0, outline=2.0, quality=80, samples=32)


def main(args=()):
    moods = [a for a in args if a in POSES] or list(POSES)
    poses = [a for a in args if a not in POSES]
    for mood in moods:
        for pose in POSES[mood]:
            if not poses or pose in poses:
                render(mood, pose)


if __name__ == '__main__':
    main(sys.argv[1:])
