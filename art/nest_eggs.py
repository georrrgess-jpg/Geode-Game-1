"""The nest of the bench and the five eggs that lie in it, one for each rarity of buddy.

    python art/nest_eggs.py [size] [samples] [only]   # writes src/assets/nest/
"""
import math
import random
import sys

import bpy
from mathutils import Vector

import rig

SIZE = int(sys.argv[1]) if len(sys.argv) > 1 else 288
SAMPLES = int(sys.argv[2]) if len(sys.argv) > 2 else 24
ONLY = sys.argv[3] if len(sys.argv) > 3 else ''

VIEW = 2.36


def stage():
    scene = rig.reset(view=VIEW, tilt=12)
    scene.cycles.adaptive_threshold = 0.04
    return scene


def egg_radius(z):
    """Half width at height z, -1 to 1: blunt below, slimmer above."""
    k = math.sqrt(max(0.0, 1 - z * z))
    return 0.76 * k * (1 - 0.16 * z)


def smooth(obj):
    for p in obj.data.polygons:
        p.use_smooth = True


def link(name, verts, faces, mat):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def shell(mat):
    rows, cols = 64, 96
    verts, faces = [], []
    for i in range(rows + 1):
        z = -math.cos(math.pi * i / rows)
        for j in range(cols):
            a = 2 * math.pi * j / cols
            verts.append((egg_radius(z) * math.cos(a), egg_radius(z) * math.sin(a), z))
    for i in range(rows):
        for j in range(cols):
            n = (j + 1) % cols
            faces.append((i * cols + j, i * cols + n, (i + 1) * cols + n, (i + 1) * cols + j))
    smooth(link('egg', verts, faces, mat))


def tube(points, r, mat, closed=False):
    curve = bpy.data.curves.new('tube', 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = r
    curve.bevel_resolution = 4
    line = curve.splines.new('POLY')
    line.points.add(len(points) - 1)
    for p, v in zip(line.points, points):
        p.co = (*v, 1)
    line.use_cyclic_u = closed
    obj = bpy.data.objects.new('tube', curve)
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def on(a, z, out=0.0):
    """A point on the shell: a = 0 faces the camera."""
    r = egg_radius(z) + out
    return (r * math.sin(a), -r * math.cos(a), z)


def hoop(z, r, mat, wave=0.0, n=0):
    tube([on(a, z + wave * math.sin(n * a), 0.01) for a in (2 * math.pi * i / 160 for i in range(160))], r, mat, True)


def ball(at, r, mat, flat=1.0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, radius=r, location=at)
    o = bpy.context.object
    o.scale = (1, flat, 1)
    o.data.materials.append(mat)
    smooth(o)
    return o


def cut_gem(a, z, r, mat, setting):
    """A round brilliant in a bezel, facing outward."""
    at = Vector(on(a, z, 0.02))
    out = Vector((math.sin(a), -math.cos(a), 0.25 * z)).normalized()
    turn = out.to_track_quat('Z', 'Y').to_euler()
    n = 8
    verts = [(0.62 * r * math.cos(2 * math.pi * i / n), 0.62 * r * math.sin(2 * math.pi * i / n), 0.42 * r) for i in range(n)]
    verts += [(r * math.cos(2 * math.pi * (i + 0.5) / n), r * math.sin(2 * math.pi * (i + 0.5) / n), 0.02) for i in range(n)]
    faces = [tuple(range(n))]
    for i in range(n):
        j = (i + 1) % n
        faces += [(i, n + i, j), (n + i, n + j, j)]
    g = link('gem', verts, faces, mat)
    g.location, g.rotation_euler = at, turn
    bpy.ops.mesh.primitive_torus_add(location=at, rotation=turn, major_radius=r * 1.06, minor_radius=r * 0.2, major_segments=40, minor_segments=12)
    t = bpy.context.object
    t.data.materials.append(setting)
    smooth(t)


def common():
    speck = rig.material('speck', '#8A5A30', rough=0.5, coat=0.3)
    copper = rig.material('copper', '#D98246', metal=1, rough=0.24)
    shell(rig.material('cream', '#F1DDB4', rough=0.32, coat=0.6))
    rnd = random.Random(4)
    for _ in range(26):
        z = rnd.uniform(-0.75, 0.88)
        if -0.27 < z < 0.02:
            continue
        ball(on(rnd.uniform(-1.6, 1.6), z, -0.012), rnd.uniform(0.028, 0.07), speck, 0.6)
    hoop(-0.12, 0.05, copper)


def rare():
    steel = rig.steel(color='#D5DEEA', rough=0.2)
    shell(rig.material('blue', '#1E74E0', metal=0.25, rough=0.2, coat=1.0))
    pale = rig.material('pale', '#8FCBFF', rough=0.25, coat=0.6)
    for z in (0.5, -0.56):
        hoop(z, 0.026, pale, 0.05, 9)
    for z in (0.02, -0.22):
        hoop(z, 0.036, steel)
    for i in range(-3, 4):
        if i:
            ball(on(i * 0.5, -0.1, 0.0), 0.05, steel)
    cut_gem(0, -0.1, 0.19, rig.gem('sapphire', '#2F86F0', 0.3), steel)


def epic():
    silver = rig.steel(color='#EADFF2', rough=0.18)
    violet = rig.gem('amethyst', '#C56BFF', 0.35)
    shell(rig.material('plum', '#8A35D6', metal=0.25, rough=0.2, coat=1.0))
    for side in (-1, 1):
        for k in (0.35, 1.05):
            tube([on(side * (k + 0.24 * math.sin(3.4 * z + k)), z, 0.012) for z in (-0.82 + 1.66 * i / 60 for i in range(61))], 0.024, silver)
    for a, z in ((-0.62, 0.42), (0.62, 0.42), (-0.7, -0.5), (0.7, -0.5)):
        cut_gem(a, z, 0.09, violet, silver)
    cut_gem(0, 0.0, 0.2, violet, silver)


def legendary():
    gold = rig.gold()
    ruby = rig.gem('ruby', '#F0304A', 0.35)
    shell(rig.material('sun', '#FFB62E', metal=0.75, rough=0.2, coat=0.8))
    for i in range(12):
        a = i * math.pi / 6 + math.pi / 12
        tube([on(a, z, 0.01) for z in (-0.8 + 1.6 * i / 40 for i in range(41))], 0.022, gold)
    for z in (0.16, -0.24):
        hoop(z, 0.045, gold)
    for i in (-2, -1, 1, 2):
        cut_gem(i * 0.56, -0.04, 0.085, ruby, gold)
    cut_gem(0, -0.04, 0.2, ruby, gold)
    ball((0, 0, 1.02), 0.09, ruby)


def celestial():
    gold = rig.gold(color='#FFF0C4', rough=0.14)
    star = rig.gem('star', '#6FE4FF', 0.5)
    shell(rig.material('night', '#14408E', metal=0.4, rough=0.14, coat=1.0))
    rnd = random.Random(9)
    white = rig.material('white', '#FFFFFF', emit='#E8FBFF', emit_strength=1.4)
    for _ in range(34):
        ball(on(rnd.uniform(-1.5, 1.5), rnd.uniform(-0.8, 0.9), -0.005), rnd.uniform(0.012, 0.03), white)
    ring = [Vector((1.0 * math.cos(t), 1.0 * math.sin(t), 0.34 * math.cos(t) - 0.02)) for t in (2 * math.pi * i / 160 for i in range(160))]
    tube(ring, 0.034, gold, True)
    cut_gem(0, 0.1, 0.2, star, gold)
    ball((-0.72, -0.68, -0.27), 0.085, star)


def nest(front):
    """A bowl of woven copper wire and straw. front: only the half before the egg."""
    rnd = random.Random(11)
    mats = [rig.material(f's{i}', c, metal=m, rough=r) for i, (c, m, r) in enumerate(
        [('#D79A4A', 0, 0.55), ('#B87430', 0, 0.55), ('#8A5222', 0, 0.6), ('#E08A4A', 1, 0.26), ('#EDBE72', 0, 0.55)])]
    for layer in range(74):
        k = layer / 73
        z0 = -0.93 + 0.47 * k + rnd.uniform(-0.02, 0.02)
        r0 = 0.52 + 0.47 * math.sin(k * 1.5) + rnd.uniform(-0.035, 0.035)
        start, sweep = rnd.uniform(0, 6.28), rnd.uniform(1.6, 3.2)
        p1, p2 = rnd.uniform(0, 6), rnd.uniform(0, 6)
        pts = []
        for i in range(46):
            a = start + sweep * i / 45
            r = r0 + 0.045 * math.sin(7 * a + p1)
            pts.append((r * math.cos(a), r * math.sin(a), z0 + 0.045 * math.sin(6 * a + p2)))
        runs, run = [], []
        for p in pts:
            if (p[1] < 0.06) == front or not front:
                run.append(p)
            elif run:
                runs.append(run)
                run = []
        runs.append(run)
        for run in runs:
            if len(run) > 2:
                tube(run, rnd.uniform(0.021, 0.036), rnd.choice(mats))
    if not front:
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.86, location=(0, 0.02, -0.52))
        o = bpy.context.object
        o.scale = (1, 1, 0.46)
        o.data.materials.append(rig.material('dark', '#3A1D0C', rough=0.8))


JOBS = {
    'common': common, 'rare': rare, 'epic': epic, 'legendary': legendary, 'celestial': celestial,
    'back': lambda: nest(False), 'front': lambda: nest(True),
}
for name, build in JOBS.items():
    if ONLY and name not in ONLY.split(','):
        continue
    stage()
    build()
    print(rig.render(f'nest/egg_{name}', SIZE, outline=2.0 * SIZE / 288, samples=SAMPLES))
