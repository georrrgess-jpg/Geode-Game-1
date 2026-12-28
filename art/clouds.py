"""The clouds of the Journey: src/assets/land/cloud_*.webp (one pack, land-cloud), seen from the front.

    python art/clouds.py one two three     # puffs that rush past the camera, 480x240
    python art/clouds.py wall              # the wall that parts over a new place, 460x900, its right side is the edge
    python art/clouds.py bank              # a wide bank, 960x260, repeats sideways
    python art/clouds.py strip1 strip2     # the thin cloud over a seam on the map, with soft ends, 860x150
    python art/clouds.py 1 2 9             # map/fly_<n>, the place as the flight comes in on it, without its ink line
    python art/clouds.py cliff             # the flank of the mountain on the map, 150x600, repeats downwards
    options: --quick, --out DIR

Lit like the bench: a warm lamp from the upper left, cool light from the sky on the shaded side.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lands as L  # noqa: E402,I001
import bpy  # noqa: E402
import bmesh  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from PIL import Image, ImageEnhance, ImageFilter  # noqa: E402

rig = L.rig


def air(w, view=None):
    """One world unit is 100 px of the picture."""
    scene = rig.reset(view=view or w / 100, tilt=0)
    for o in [o for o in scene.collection.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    scene.camera.location, scene.camera.rotation_euler = (0, -30, 0), (math.radians(90), 0, 0)
    scene.camera.data.clip_end = 100
    for way, color, energy, soft in (((1.0, 0.75, -1.25), '#FFEAC6', 3.5, 20), ((-1, 0.5, 0.35), '#A9C4F5', 1.1, 40), ((0.1, 0.4, 1), '#E4B4CC', 0.6, 50)):
        d = bpy.data.lights.new('sun', 'SUN')
        d.energy, d.color, d.angle = energy, rig.linear(color)[:3], math.radians(soft)
        o = bpy.data.objects.new('sun', d)
        o.rotation_euler = Vector(way).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(o)
    bg = scene.world.node_tree.nodes['Background'].inputs
    bg['Strength'].default_value = 0.5
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.max_bounces = 5
    scene.render.threads = L.THREADS
    return scene


def heap(blobs, seed, voxel=0.03, buds=9, wrap=0.0, y=0.0, smooth=9):
    """Blobs (x, z, r, depth) grow buds, and the buds small ones; one skin over all of them."""
    rs = random.Random(seed)
    ball = bmesh.new()
    bmesh.ops.create_icosphere(ball, subdivisions=3, radius=1)
    ball.verts.ensure_lookup_table()
    round_ = np.array([v.co for v in ball.verts])
    faces = np.array([[v.index for v in f.verts] for f in ball.faces])
    ball.free()
    points = []

    def add(p, r, flat=0.9):
        for dx in ((0, -wrap, wrap) if wrap else (0,)):
            points.append(round_ * (1.06 * r, r, flat * r) + (p[0] + dx, p[1] + y, p[2]))

    for x, z, r, back in blobs:
        add((x, back, z), r)
        for _ in range(buds):
            # towards the camera and up: that is what is seen
            a, b = rs.uniform(-0.35, math.pi + 0.35), rs.uniform(-0.15, 1.15)
            d = Vector((math.cos(a) * math.cos(b), -math.sin(b), math.sin(a) * math.cos(b)))
            q = r * rs.uniform(0.46, 0.68)
            p = Vector((x, back, z)) + d * (r * 0.72)
            add(p, q)
            for _ in range(2):
                e = Vector((rs.uniform(-1, 1), rs.uniform(-1, 0.1), rs.uniform(-0.2, 1))).normalized()
                add(p + e * q * 0.62, q * rs.uniform(0.5, 0.62))
    me = bpy.data.meshes.new('cloud')
    me.from_pydata(np.concatenate(points).tolist(), [], np.concatenate([faces + i * len(round_) for i in range(len(points))]).tolist())
    me.materials.append(rig.material('cloud', '#FFFFFF', rough=1.0))
    o = bpy.data.objects.new('cloud', me)
    bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new('melt', 'REMESH')
    m.mode, m.voxel_size, m.use_smooth_shade = 'VOXEL', voxel, True
    o.modifiers.new('soft', 'SMOOTH').iterations = smooth
    return o


def soften(img, blur, hem=0.0):
    """A cloud has no hard rim: the edge fades a little inwards, the lower hem a good deal more."""
    a = img.getchannel('A')
    thin = a.filter(ImageFilter.GaussianBlur(blur))
    v = np.clip((np.asarray(thin).astype(float) - 96) / 159 * 1.12, 0, 1)
    v = np.minimum(v, np.asarray(a) / 255.0)
    if hem:
        y, x = np.mgrid[0:img.height, 0:img.width]
        x, y = x / img.width, y / img.height
        line = 1 - 0.05 - 0.05 * np.sin(x * 11 + 1) - 0.03 * np.sin(x * 23)
        v = v * L.smooth(0, hem, line - y)
    img.putalpha(Image.fromarray((v * 255).astype(np.uint8)))
    return img


PUFFS = dict(
    one=((-1.4, -0.5, 0.5, 0), (-0.6, -0.12, 0.72, 0.1), (0.45, 0.02, 0.74, 0), (1.35, -0.45, 0.54, 0.1), (0, -0.55, 0.52, -0.1)),
    two=((-1.45, -0.55, 0.45, 0), (-0.8, -0.28, 0.62, 0.1), (0.1, -0.3, 0.66, -0.1), (0.75, 0.05, 0.72, 0.1), (1.5, -0.5, 0.5, 0)),
    three=((-1.4, -0.4, 0.56, 0.1), (-0.6, -0.4, 0.6, -0.1), (-0.15, 0.08, 0.68, 0.2), (0.7, -0.35, 0.62, 0), (1.45, -0.55, 0.45, 0)))


def lift(img, k):
    """More light on all of it: small on the page, a shaded side would only look grey."""
    bright = Image.blend(img.convert('RGB'), Image.new('RGB', img.size, '#FFF8EC'), k).convert('RGBA')
    bright.putalpha(img.getchannel('A'))
    return bright


def puff(name, quick, out, seed):
    air(480)
    heap(PUFFS[name], seed)
    L.save(lift(soften(L.take(480, 240, 28, quick), 5, 0.16), 0.26), f'land/cloud_{name}', 15, out)


def one(quick, out):
    puff('one', quick, out, 3)


def two(quick, out):
    puff('two', quick, out, 8)


def three(quick, out):
    puff('three', quick, out, 21)


def wall(quick, out):
    air(460)
    rs = random.Random(4)
    back, front = [], []
    for i in range(9):
        z = 4.5 - i * 1.12
        front.append((-0.7 + 0.6 * (i % 2) + rs.uniform(-0.2, 0.25), z, rs.uniform(0.75, 0.95), 0))
        back.append((-1.0 + rs.uniform(-0.2, 0.2), z + 0.5, 1.1, 0.6))
        back.append((-1.9, z + rs.uniform(-0.2, 0.2), 1.15, 0.5))
    heap(back, 2, 0.045, 9)
    heap(front, 5, 0.04, 10)
    img = soften(L.take(460, 900, 24, quick), 5)
    # it fills the screen for a moment: its shaded side is lifted, so that the screen does not go grey
    L.save(lift(img, 0.36), 'land/cloud_wall', 34, out)


def row(n, width, z, r, seed, back=0.0):
    rs = random.Random(seed)
    return [(-width / 2 + width * (i + rs.uniform(0.3, 0.7)) / n, z + rs.uniform(-0.12, 0.16), r * rs.uniform(0.78, 1.25), back) for i in range(n)]


def bank(quick, out):
    air(960)
    heap(row(10, 9.6, 0.1, 0.62, 3, 1.4), 6, 0.04, 8, 9.6)
    heap(row(9, 9.6, -0.65, 0.62, 5, 0), 7, 0.04, 9, 9.6)
    L.save(soften(L.take(960, 260, 24, quick), 4, 0.22), 'land/cloud_bank', 32, out)


def strip(quick, out, name, seed):
    """Low and long: thick in some places, thin in others, gone at both ends."""
    air(860)
    rs = random.Random(seed)
    blobs = []
    for i in range(17):
        x = -3.75 + 7.5 * i / 16 + rs.uniform(-0.12, 0.12)
        thick = (0.62 + 0.38 * math.sin(i * 0.9 + seed)) * L.smooth(4.3, 2.6, abs(x))
        blobs.append((x, -0.2 + 0.18 * thick + rs.uniform(-0.05, 0.05), 0.2 + 0.24 * float(thick), rs.uniform(-0.2, 0.2)))
    heap(blobs, seed, 0.026, 8)
    img = soften(L.take(860, 150, 28, quick), 4, 0.24)
    a = np.asarray(img.getchannel('A')) * L.smooth(0, 0.16, 0.5 - np.abs(np.linspace(-0.5, 0.5, img.width)))[None]
    img = lift(img, 0.26)
    img.putalpha(Image.fromarray(a.astype(np.uint8)))
    L.save(img, f'land/cloud_{name}', 15, out)


def strip1(quick, out):
    strip(quick, out, 'strip1', 3)


def strip2(quick, out):
    strip(quick, out, 'strip2', 11)


def cliff(quick, out):
    """The flank of the mountain on the map, its left side: 72x300 on the page, repeats downwards, melts into the
    land on its right. Its colours are pale and grey: the page lays the colour of each land over it (map.css)."""
    air(150, 6.0)
    for o in bpy.context.scene.collection.objects:
        if o.type == 'LIGHT' and o.data.energy > 2:
            o.data.energy = 5.6
    tall = 6.0
    stone = [L.mat(f'stone{i}', c, 2.4, 0.62, 0.22) for i, c in enumerate((['#6E5A50', '#8E786A', '#B39C88'], ['#5F5350', '#83746E', '#A79689'], ['#7A6354', '#A08672', '#C4AB92']))]
    moss = L.mat('moss', ['#C9D2B4', '#E8EED6', '#FFFFF0'], 5, 0.85, 0.3)
    earth = L.mat('earth', ['#5A4538', '#6E5848'], 3, 0.8, 0.3)
    rs = random.Random(7)

    def again(fn, z):
        for dz in (-tall, 0, tall):
            if abs(z + dz) < tall / 2 + 1.3:
                fn(z + dz)

    n = 15
    for i in range(n):  # behind: one wall of broad stones, so that no hole is left between the round ones
        z = tall / 2 - tall * i / n
        k = i
        again(lambda q, k=k: L.rock(earth, (0.15 + 0.1 * math.sin(k * 2.1), 0.7, q), 0.55, 100 + k, (0.95, 0.5, 0.8), 0.2, 3), z)
    # (height, how far right, size, has it moss): big and small ones by turns, none under another in a row
    pile = ((2.72, -0.05, 0.52, 1), (2.2, -0.36, 0.3, 0), (1.86, 0.02, 0.44, 0), (1.5, -0.34, 0.36, 1), (0.94, -0.06, 0.56, 1), (0.42, -0.42, 0.26, 0),
            (0.16, 0.06, 0.4, 0), (-0.26, -0.28, 0.44, 1), (-0.72, 0.08, 0.36, 0), (-1.02, -0.36, 0.33, 0), (-1.5, -0.02, 0.54, 1), (-2.02, -0.4, 0.28, 1),
            (-2.3, -0.08, 0.4, 0), (-2.66, -0.42, 0.24, 0))
    for i, (z, x, r, green) in enumerate(pile):
        x += 0.1
        again(lambda q: L.rock(stone[i % 3], (x, 0.12 * (i % 3), q), r, 31 + i, (1.1, 0.8, 0.86), 0.24, 4), z)
        if green:  # a cushion over its upper side
            again(lambda q: L.rock(moss, (x - 0.02, 0.12 * (i % 3) - 0.08, q + r * 0.5), r * 0.8, 71 + i, (1.12, 0.92, 0.5), 0.3, 4), z)
            again(lambda q: L.rock(moss, (x + r * 0.42, 0.12 * (i % 3) - r * 0.5, q + r * 0.3), r * 0.36, 91 + i, (0.9, 0.7, 1.0), 0.3, 3), z)
        again(lambda q: L.rock(stone[(i + 1) % 3], (0.52 + 0.1 * math.sin(i * 1.7), 0.3, q - 0.15), r * 0.8, 57 + i, (1.1, 0.7, 0.85), 0.22, 3), z)
    img = L.take(150, 600, 28, quick)
    f_ = img.width / 150
    tile = Image.new('RGBA', (img.width, img.height * 3))  # the line round it has to go on over the joint
    for j in range(3):
        tile.paste(img, (0, j * img.height))
    img = L.outlined(tile, 2.6 * f_).crop((0, img.height, img.width, img.height * 2))
    a = np.asarray(img.getchannel('A')) * L.smooth(0, 0.42, 0.97 - np.linspace(0, 1, img.width))[None]
    # two files: the page multiplies the opaque one with the colour of the land and cuts it out with the other
    L.save(img.convert('RGB'), 'land/cloud_cliff', 20, out)
    cut = Image.new('RGBA', img.size, (0, 0, 0, 0))
    cut.putalpha(Image.fromarray(a.astype(np.uint8)))
    L.save(cut, 'land/cloud_rim', 8, out)


def isle(n, quick, out):
    """One place of the map as it is flown into: larger, and without the ink line of the map."""
    if n == 9:
        import lagoon
        lagoon.island(['--quick', '--out', bpy.app.tempdir])  # builds it, and takes a small picture nobody needs
    else:
        L.mi.PLACES[n - 1]()
    scene = bpy.context.scene
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.max_bounces = 5
    img = L.take(448, 448, 24, quick)
    alpha = img.getchannel('A')
    img = ImageEnhance.Contrast(ImageEnhance.Color(img.convert('RGB')).enhance(1.16)).enhance(1.06).convert('RGBA')
    img.putalpha(alpha)
    L.save(img, f'map/fly_{n}', 26, out)


if __name__ == '__main__':
    L.LANDS = []
    args = sys.argv[1:]
    out = None
    if '--out' in args:
        i = args.index('--out')
        out = args[i + 1]
        del args[i:i + 2]
    for a in [a for a in args if a != '--quick']:
        if a.isdigit():
            isle(int(a), '--quick' in args, out)
            continue
        globals()[a]('--quick' in args, out)
