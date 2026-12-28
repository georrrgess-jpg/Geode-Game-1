"""The Deep Dig's camp: the mouth of the mine, and the shaft lying on its side with its stops.

    python art/dig_camp.py [mouth] [way]          DIG_OUT=<folder> DIG_PART=0.25 for a small preview

mouth  dig/camp.webp      390 x 236 on the phone. The beam leaves room for five lanterns, the plank on the right for words
way    dig/way-<mood>.webp  one stop of the way, 76 x 64; each repeats sideways, the timber prop hides the seam
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

import dig  # noqa: E402
import rig  # noqa: E402

PART = float(os.environ.get('DIG_PART', 1))
if os.environ.get('DIG_OUT'):
    dig.OUT = os.environ['DIG_OUT']


def shoot(name, w, h, span, quality):
    bpy.context.scene.cycles.use_adaptive_sampling = True
    bpy.context.scene.cycles.adaptive_threshold = 0.04
    dig.shoot(name, int(w * PART), int(h * PART), span, quality=quality, samples=8 if PART < 1 else 24, transparent=False)


def dim_studio(k, sky):
    scene = bpy.context.scene
    for o in scene.objects:
        if o.type == 'LIGHT' and o.data.type == 'AREA':
            o.data.energy *= k
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = sky


def rail(points, r, mat):
    dig.vein_dull(points, r, mat)


def mouth():
    rig.reset(tilt=7)
    rnd = random.Random(23)
    wood = dig.timber()
    iron = rig.material('strap', '#7F8899', metal=0.9, rough=0.36)
    brass = rig.gold('brass', '#F0B040', 0.24)
    rock = [dig.stone('r%d' % i, c, d, rough=0.5, coat=0.25, bump=0.4) for i, (c, d) in enumerate(
        (('#A06A40', '#5E3820'), ('#B98350', '#7A5030'), ('#84543A', '#4E3022'), ('#C89C68', '#8A6040')))]
    dark = rig.material('dark', '#1A0B05', rough=1.0)
    dig.box(0, 3.4, 0, 7, 0.1, 5, dark, bevel=0)

    # the hillside: big boulders outside the opening, smaller ones filling between
    for ring_, (n, r0, size, y) in enumerate(((13, 1.86, 0.5, 0.25), (15, 2.3, 0.56, 0.6), (17, 2.8, 0.66, 1.0), (19, 3.5, 0.8, 1.4))):
        for i in range(n):
            a = math.pi * (1.12 - 1.24 * i / (n - 1))
            x, z = math.cos(a) * r0 * 1.06, math.sin(a) * r0 * 0.98 - 0.52
            dig.round_stone(rnd.randrange(10 ** 6), size * rnd.uniform(0.86, 1.14), rnd.choice(rock),
                            (x + rnd.uniform(-0.05, 0.05), y, z), (1.0, 0.8, 0.9), rough=0.16, cuts=12)
    for i in range(16):
        s = -1 if i % 2 else 1
        dig.round_stone(rnd.randrange(10 ** 6), rnd.uniform(0.1, 0.2), rnd.choice(rock),
                        (s * rnd.uniform(1.25, 2.5), -0.8 - rnd.random() * 0.5, -1.22 - rnd.random() * 0.2), (1.2, 0.8, 0.8))

    # the shaft going down: three frames, each smaller, darker and further in; something blue shines at its end
    dig.box(0, 3.2, -0.3, 1.2, 0.05, 1.4, rig.material('deep', '#0F6A6C', rough=0.9), bevel=0)
    dig.point_light(0, 2.75, -0.2, (0.3, 0.95, 0.9), 20, 0.3)
    for k, y in ((0.74, 1.0), (0.52, 1.9), (0.34, 2.7)):
        for s in (-1, 1):
            dig.beam(s * 1.22 * k, -0.42 + 0.1 * k, 2.0 * k, 0.26 * k, wood, angle=math.pi / 2 - s * 0.05, y=y)
            for j in range(5):
                dig.round_stone(rnd.randrange(10 ** 6), 0.27 * k, rock[2], (s * (1.5 * k), y + 0.3, -0.42 + (j - 2) * 0.42 * k), (0.9, 1, 1), sub=4)
        dig.beam(0, -0.42 + 1.12 * k, 2.8 * k, 0.28 * k, wood, angle=0.01, y=y - 0.05)
        for j in range(6):
            dig.round_stone(rnd.randrange(10 ** 6), 0.25 * k, rock[0], ((j - 2.5) * 0.5 * k, y + 0.3, -0.42 + 1.4 * k), (1, 1, 0.9), sub=4)
        dig.point_light(-0.5 * k, y - 0.5, 0.0, (1.0, 0.56, 0.2), 15 * k, 0.2)

    # the great frame, wide enough for five lanterns
    dig.beam(0, 1.02, 3.56, 0.3, wood, angle=0.0, y=-0.5)
    for s in (-1, 1):
        dig.beam(s * 1.4, -0.25, 2.5, 0.28, wood, angle=math.pi / 2 - s * 0.03, y=-0.36)
        dig.beam(s * 1.16, 0.7, 0.62, 0.15, wood, angle=s * 0.82, y=-0.44)
        dig.box(s * 1.42, -0.68, 1.02, 0.36, 0.07, 0.36, iron, bevel=0.03)
        for dx, dz in ((-0.11, -0.11), (0.11, 0.11), (-0.11, 0.11), (0.11, -0.11)):
            dig.ball(s * 1.42 + dx, 1.02 + dz, 0.035, brass, y=-0.73)
    # a hook for each lantern
    for i in range(5):
        dig.torus((i - 2) * 0.46, -0.6, 0.85, 0.045, 0.016, brass, tilt=math.radians(90))

    # the ground and the track
    dig.box(0, 0.6, -1.62, 7, 4.4, 0.5, dig.stone('ground', '#8A5A34', '#4E2E1A', rough=0.85, coat=0.0, bump=0.8), bevel=0.05)
    steel = rig.steel('rail', '#C6D0E0', 0.24)
    for i in range(8):
        y = -2.2 + i * 0.55
        dig.box(0, y, -1.35, 1.36 - 0.075 * i, 0.2, 0.1, wood, bevel=0.03)
    for s in (-1, 1):
        rail([(s * 0.52, -2.6, -1.27), (s * 0.3, 1.9, -1.2)], 0.045, steel)

    # the cart, full of what waits below
    shell = rig.material('cart', '#2F8F8A', metal=0.75, rough=0.32, coat=0.5)
    cz = -0.74
    pts = [(-0.56, 0.3), (0.56, 0.3), (0.43, -0.28), (-0.43, -0.28)]
    dig.poly([(x, z + cz) for x, z in pts], 0.72, shell, y=-1.2, bevel=0.05)
    dig.box(0, -1.2, cz + 0.31, 1.24, 0.82, 0.1, brass, bevel=0.035)
    dig.box(0, -1.2, cz - 0.3, 0.94, 0.78, 0.08, brass, bevel=0.03)
    for x in (-0.36, 0.0, 0.36):
        dig.box(x, -1.58, cz, 0.07, 0.05, 0.56, brass, bevel=0.015)
        for z in (0.2, -0.2):
            dig.ball(x, cz + z, 0.032, iron, y=-1.61)
    for x in (-0.32, 0.32):
        o = dig.torus(x, -1.62, cz - 0.42, 0.115, 0.045, iron, tilt=math.radians(90))
        dig.ball(x, cz - 0.42, 0.06, brass, y=-1.64)
    for i, (x, y, r) in enumerate(((-0.34, -1.25, 0.2), (0.0, -1.35, 0.22), (0.34, -1.25, 0.2), (-0.15, -1.0, 0.24), (0.18, -1.0, 0.24))):
        dig.round_stone(70 + i, r, rock[i % 4], (x, y, cz + 0.36), (1, 1, 0.8), sub=4)
    dig.cluster(3, -0.27, -1.3, cz + 0.36, '#FFB01E', 1.75, n=5, aim=-0.45, glow=0.26)
    dig.cluster(5, 0.28, -1.3, cz + 0.36, '#FF3D7A', 1.7, n=5, aim=0.48, glow=0.26)
    dig.cluster(8, 0.0, -1.2, cz + 0.42, '#22D8CC', 1.95, n=6, aim=0.02, glow=0.3)
    dig.point_light(0, -2.0, cz + 0.8, (1.0, 0.8, 0.5), 9, 0.3)

    # crystals in the hillside, a plank for the record
    dig.cluster(41, -1.98, -0.75, -1.02, '#1FCDB4', 2.7, n=6, aim=-0.2, glow=0.22)
    dig.cluster(42, 2.25, -0.75, -1.12, '#FFA81E', 2.2, n=6, aim=0.3, glow=0.22)
    dig.box(1.93, -0.8, -0.55, 0.12, 0.12, 1.5, wood, bevel=0.03)
    dig.box(1.93, -0.95, -0.18, 1.06, 0.1, 0.62, wood, ry=0.0, bevel=0.05)
    for dx in (-0.45, 0.45):
        dig.ball(1.93 + dx, 0.02, 0.035, brass, y=-1.02)
        dig.ball(1.93 + dx, -0.38, 0.035, brass, y=-1.02)
    # a pickaxe leaning on the rocks
    before = set(bpy.data.objects)
    dig.pickaxe()
    lean = bpy.data.objects.new('lean', None)
    bpy.context.scene.collection.objects.link(lean)
    for o in set(bpy.data.objects) - before - {lean}:
        o.parent = lean
    lean.location, lean.rotation_euler, lean.scale = (-1.95, -1.0, -0.25), (0, 0.42, 0), (0.5, 0.5, 0.5)

    # lantern light from under the beam, warm on everything near the mouth
    for x in (-0.9, 0.0, 0.9):
        dig.point_light(x, -1.15, 0.5, (1.0, 0.6, 0.24), 36, 0.2)
    dig.point_light(1.7, -1.9, 0.5, (1.0, 0.7, 0.4), 22, 0.3)
    dig.point_light(-1.8, -1.9, 0.2, (1.0, 0.7, 0.4), 16, 0.3)
    dim_studio(0.36, 0.16)
    shoot('camp', 1170, 708, 5.0, 80)


W, H = 1.216, 1.024


def way(mood):
    m = dig.MOODS[mood]
    rig.reset(tilt=0)
    rnd = random.Random(sum(map(ord, mood)))
    mats = [dig.stone('r%d' % i, c, d, rough=0.5, coat=0.2, bump=0.3) for i, (c, d) in enumerate(m['rock'])]

    def along(fn):
        for k in (-W, 0.0, W):
            fn(k)
    dig.box(0, 1.2, 0, 4, 0.1, 2, dig.stone('back', m['back'], m['dim'], rough=0.9, coat=0.0, bump=0.3), bevel=0)
    for side in (-1, 1):
        n = 5
        for i in range(n):
            x, r, seed, mat = -W / 2 + W * (i + 0.5) / n, rnd.uniform(0.17, 0.21), rnd.randrange(10 ** 6), rnd.choice(mats)
            z = side * rnd.uniform(0.47, 0.53)
            along(lambda k: dig.round_stone(seed, r, mat, (x + k, 0.2, z), (1, 0.8, 0.8), rough=0.14, cuts=11, sub=4))
    if mood == 'magma':
        flow = rig.material('flow', '#FF5A12', emit='#FF4A0C', emit_strength=2.0)
        dig.vein_dull([(-2 + i * 0.05, 0.6, -0.27 + 0.03 * math.sin(math.tau * (-2 + i * 0.05) / W * 2)) for i in range(81)], 0.035, flow)
    color = m['glint'][0]
    along(lambda k: dig.gems(rnd, k - 0.36, -0.05, -0.4, color, 0.62, -0.3, 0))
    along(lambda k: dig.point_light(k - 0.33, -0.5, -0.2, dig.linear3(color), 0.8, 0.2))
    wood = dig.timber()
    along(lambda k: dig.beam(k + W / 2, 0.0, 0.92, 0.085, wood, angle=math.pi / 2, y=-0.12))
    along(lambda k: dig.beam(k + W / 2, 0.39, 0.24, 0.07, wood, y=-0.16))
    steel = rig.steel('rail', '#C6D0E0', 0.24)
    along(lambda k: [dig.box(k - W / 2 + W * (i + 0.5) / 6, -0.3, -0.375, 0.09, 0.2, 0.05, wood, bevel=0.012) for i in range(6)])
    dig.vein_dull([(-2, -0.42, -0.335), (2, -0.42, -0.335)], 0.02, steel)
    along(lambda k: dig.point_light(k, -0.7, 0.25, m['lamp'], 5, 0.2))
    dim_studio(0.55, 0.3)
    shoot('way-' + mood, 228, 192, W, 78)


if __name__ == '__main__':
    what = sys.argv[1:] or ['mouth', 'way']
    if 'mouth' in what:
        mouth()
    if 'way' in what:
        for mood_ in dig.MOODS:
            way(mood_)
