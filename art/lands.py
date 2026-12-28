"""The nine lands the Journey climbs through, its gate and its peak. (Its small life is in road_icons.py.)

    python art/lands.py 1 2 3            # src/assets/land/<n>_ground.webp, 780x1100
    python art/lands.py gate mist peak   # the bridge between two lands, the cloud under it, the summit
    options: --quick (a quarter of the size, few samples), --out DIR

One world unit is 100 px of the picture, so places are given in pixels of the finished picture: at(px, py).
The ground repeats exactly over its height: a land longer than one picture is laid end to end without a seam.
Nothing stands between x 200 and 580: there runs the road, drawn by the game.
"""
import io
import math
import os
import random
import sys
import types

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402,I001
import bmesh  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from PIL import Image, ImageChops, ImageEnhance, ImageFilter  # noqa: E402

import rig  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
TAU = math.tau
W, H, TILT = 780, 1100, 55.0
SIN, COS = math.sin(math.radians(TILT)), math.cos(math.radians(TILT))
PERIOD = H / 100 / SIN  # how much ground one picture shows from top to bottom
THREADS = int(os.environ.get('ART_THREADS', '2'))

# the island script draws all its islands when run: borrow its parts, not its last line
_src = open(os.path.join(HERE, 'map_islands.py'), encoding='utf-8').read().rstrip()
mi = types.ModuleType('mi')
mi.__file__ = os.path.join(HERE, 'map_islands.py')
exec(compile(_src[:-len('main()')] if _src.endswith('\nmain()') else _src, 'map_islands', 'exec'), mi.__dict__)
mat, rock, prism, cluster, cyl, ball, ribbon, torus = (mi.mat, mi.rock, mi.prism, mi.cluster, mi.cyl, mi.ball,
                                                       mi.ribbon, mi.torus)


# ---------------------------------------------------------------- numpy ground
def lin(h):
    return np.array(rig.linear(h)[:3])


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(X, Y, cell, seed):
    """Value noise 0..1 that repeats over PERIOD in Y."""
    ny = max(2, round(PERIOD / cell))
    v = np.random.RandomState(seed).rand(ny, 64)
    fy, fx = Y / PERIOD * ny, X / cell + 32
    iy, ix = np.floor(fy).astype(int), np.floor(fx).astype(int)
    ty, tx = fy - iy, fx - ix
    ty, tx = ty * ty * (3 - 2 * ty), tx * tx * (3 - 2 * tx)

    def g(j, i):
        return v[j % ny, i % 64]
    return ((g(iy, ix) * (1 - tx) + g(iy, ix + 1) * tx) * (1 - ty)
            + (g(iy + 1, ix) * (1 - tx) + g(iy + 1, ix + 1) * tx) * ty)


def fbm(X, Y, cell, seed, octaves=3):
    out, amp, tot = 0, 1.0, 0
    for o in range(octaves):
        out = out + amp * noise(X, Y, cell / 2 ** o, seed + o * 17)
        tot += amp
        amp *= 0.5
    return out / tot


def cells(X, Y, cell, seed):
    """Distance to the nearest cell edge and an id 0..1 per cell; repeats over PERIOD."""
    rs = np.random.RandomState(seed)
    ny = max(3, round(PERIOD / cell))
    ch = PERIOD / ny
    nx = int(11 / cell) + 2
    pts = []
    for j in range(ny):
        for i in range(nx):
            pts.append(((i + rs.uniform(0.1, 0.9) + (j % 2) * 0.5) * cell - 5.8,
                        (j + rs.uniform(0.1, 0.9)) * ch - PERIOD / 2, rs.rand()))
    d1 = np.full(X.shape, 1e9)
    d2, who = d1.copy(), d1 * 0
    for x, y, r in pts:
        dy = np.abs(Y - y) % PERIOD
        dy = np.minimum(dy, PERIOD - dy)
        d = np.hypot(X - x, dy)
        near = d < d1
        d2 = np.where(near, d1, np.minimum(d2, d))
        who = np.where(near, r, who)
        d1 = np.where(near, d, d1)
    return (d2 - d1) / 2, who


class Ground:
    """A height field with its own colours: soft, large patches, calm in the middle where the road runs."""

    def __init__(self, bank=0.1, lump=0.12, edge=1.66, wander=0.26, seed=1, step=0.032):
        # step: how fine the ground is; hard lines need 0.014
        self.step = step
        xs = np.arange(-4.7, 4.71, step)
        ys = np.linspace(-PERIOD * 0.72, PERIOD * 0.72, int(470 * 0.032 / step))
        self.X, self.Y = np.meshgrid(xs, ys)
        X, Y = self.X, self.Y
        self.wide = edge + wander * noise(X * 0 + np.sign(X) * 3, Y, 1.5, seed + 5)
        self.path = 1 - smooth(self.wide - 0.04, self.wide + 0.2, np.abs(X))
        self.out = smooth(self.wide + 0.1, 3.4, np.abs(X))
        self.Z = (1 - self.path) * bank + lump * self.out * (fbm(X, Y, 1.4, seed + 9) - 0.2)
        self.col = np.zeros(X.shape + (3,))
        self.glow = np.zeros(X.shape + (3,))
        self.rough = np.full(X.shape, 0.75)

    def base(self, dark, main, light, road, seed=1, cell=1.5, lo=0.4, hi=0.62):
        """road = the calm ground in the middle: the same ground, a good tenth darker."""
        f = fbm(self.X, self.Y, cell, seed)
        t = smooth(lo - 0.12, lo, f)[..., None]
        u = smooth(hi, hi + 0.09, f)[..., None]
        self.col = lin(dark) * (1 - t) + lin(main) * t
        self.col = self.col * (1 - u) + lin(light) * u
        m = self.path[..., None]
        soft = 0.94 + 0.13 * smooth(0.42, 0.6, fbm(self.X, self.Y, 1.7, seed + 3))[..., None]
        self.col = self.col * (1 - m) + lin(road) * soft * m
        # the bank throws a little shade on its foot
        rim = np.exp(-((np.abs(self.X) - self.wide - 0.02) / 0.09) ** 2)[..., None]
        self.col = self.col * (1 - 0.16 * rim)

    def paint(self, mask, color, rough=None, glow=None):
        m = np.clip(mask, 0, 1)[..., None]
        if color is not None:
            self.col = self.col * (1 - m) + lin(color) * m
        if rough is not None:
            self.rough = self.rough * (1 - m[..., 0]) + rough * m[..., 0]
        if glow is not None:
            self.glow = self.glow + m * lin(glow[0]) * glow[1]

    def z(self, x, y):
        rows = self.X.shape[0] - 1
        i = int(round((x + 4.7) / self.step))
        j = int(round((y + PERIOD * 0.72) / (PERIOD * 1.44) * rows))
        return float(self.Z[min(rows, max(0, j)), min(self.X.shape[1] - 1, max(0, i))])

    def build(self, coat=0.0):
        nr, nc = self.X.shape
        me = bpy.data.meshes.new('ground')
        co = np.stack([self.X, self.Y, self.Z], -1).reshape(-1, 3).astype(np.float32)
        idx = np.arange(nr * nc).reshape(nr, nc)
        quads = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1)
        n = (nr - 1) * (nc - 1)
        me.vertices.add(nr * nc)
        me.vertices.foreach_set('co', co.ravel())
        me.loops.add(n * 4)
        me.loops.foreach_set('vertex_index', quads.astype(np.int32))
        me.polygons.add(n)
        me.polygons.foreach_set('loop_start', np.arange(0, n * 4, 4, dtype=np.int32))
        me.update(calc_edges=True)
        me.polygons.foreach_set('use_smooth', np.ones(n, dtype=bool))
        for name, data in (('col', self.col), ('glow', self.glow),
                           ('rough', np.repeat(self.rough[..., None], 3, -1))):
            a = me.attributes.new(name, 'FLOAT_COLOR', 'POINT')
            a.data.foreach_set('color', np.concatenate([data, np.ones(data.shape[:2] + (1,))], -1)
                               .astype(np.float32).ravel())
        m = rig.material('ground', '#FFFFFF', coat=coat)
        nt = m.node_tree
        p = nt.nodes['Principled BSDF']
        for name, sock in (('col', 'Base Color'), ('glow', 'Emission Color'), ('rough', 'Roughness')):
            t = nt.nodes.new('ShaderNodeAttribute')
            t.attribute_name = name
            nt.links.new(t.outputs['Color'], p.inputs[sock])
        p.inputs['Emission Strength'].default_value = 1.0
        me.materials.append(m)
        bpy.context.scene.collection.objects.link(bpy.data.objects.new('ground', me))
        global GROUND
        GROUND = self
        return self


GROUND = None


def at(px, py, lift=0.0):
    x, y = (px - W / 2) / 100, (H / 2 - py) / 100 / SIN
    return (x, y, GROUND.z(x, y) + lift)


# ---------------------------------------------------------------- stage
def stage(w=W, h=H, exposure=0.0, fill=0.55, sun=3.5, cool=0.7):
    scene = rig.reset(view=max(w, h) / 100, tilt=TILT)
    for o in [o for o in scene.collection.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    cam = scene.camera
    cam.location = (0, -40 * COS, 40 * SIN)
    cam.data.clip_end = 200

    def lamp(direction, color, energy, angle):
        d = bpy.data.lights.new('sun', 'SUN')
        d.energy, d.color, d.angle = energy, rig.linear(color)[:3], math.radians(angle)
        o = bpy.data.objects.new('sun', d)
        o.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(o)

    lamp((1.0, -0.7, -1.6), '#FFEBCC', sun, 4)     # key from the upper left, as on the islands
    lamp((-1.0, -0.5, -0.7), '#8CD6FF', cool, 12)   # cool rim from the right
    bg = scene.world.node_tree.nodes['Background']
    bg.inputs['Strength'].default_value = fill
    scene.view_settings.exposure = exposure
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.max_bounces = 5
    scene.render.threads = THREADS
    return scene


def tint_sky(color, k=0.6):
    """Pull the light of the sky towards a colour: snow must not look like sand."""
    for e in (n for n in bpy.context.scene.world.node_tree.nodes if n.type == 'VALTORGB'):
        for s in e.color_ramp.elements:
            c = rig.linear(color)
            s.color = [s.color[i] * (1 - k) + c[i] * k for i in range(3)] + [1.0]


def take(w, h, samples, quick):
    scene = bpy.context.scene
    f = 0.5 if quick else 1
    scene.render.resolution_x, scene.render.resolution_y = int(w * f), int(h * f)
    scene.cycles.samples = 8 if quick else samples
    path = os.path.join(bpy.app.tempdir, 'r.png')
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return Image.open(path).convert('RGBA')


def calm(img):
    """The prizes lead: the land steps back a little in colour."""
    return ImageEnhance.Color(img.convert('RGB')).enhance(0.92)


def save(img, name, limit, out, q=86):
    """Best quality that stays inside the budget."""
    path = os.path.join(out or rig.ASSETS, name + '.webp')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    while True:
        b = io.BytesIO()
        img.save(b, 'WEBP', quality=q, method=6, alpha_quality=88)
        if b.tell() <= limit * 1024 or q < 30:
            break
        q -= 3
    open(path, 'wb').write(b.getvalue())
    print('wrote', name, img.size, 'q', q, b.tell(), flush=True)


# ---------------------------------------------------------------- props
def rod(m, a, b, r, r2=None, seg=12):
    a, b = Vector(a), Vector(b)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2,
                          depth=d.length)
    o = mi.obj('rod', bm, m)
    o.matrix_world = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    return o


def block(m, pos, size, turn=0.0, tilt=0.0, roll=0.0, bevel=0.03, taper=1.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = taper if v.co.z > 0 else 1
        v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2]))
    o = mi.obj('block', bm, m, bevel=bevel)
    o.matrix_world = (Matrix.Translation(pos) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X')
                      @ Matrix.Rotation(roll, 4, 'Y'))
    return o


def lathe(m, pos, profile, seg=36, turn=None):
    bm = bmesh.new()
    rings = [[bm.verts.new((math.cos(i / seg * TAU) * r, math.sin(i / seg * TAU) * r, z)) for i in range(seg)]
             for r, z in profile]
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    bm.faces.new(rings[-1])
    bm.faces.new(rings[0][::-1])
    o = mi.obj('lathe', bm, m)
    o.matrix_world = Matrix.Translation(pos) @ (turn or Matrix.Identity(4))
    return o


def slab(m, pos, rx, ry, h, seed=0, wob=0.16, n=48, bevel=0.03, k=0.93):
    """A flat piece with a wandering outline: ice shelf, pool, stepping stone."""
    rs = random.Random(seed)
    ph = [(rs.uniform(0, TAU), rs.uniform(0.4, 1) * wob / f, f) for f in (2, 3, 5)]
    bm = bmesh.new()
    lo, hi = [], []
    for i in range(n):
        a = i / n * TAU
        r = 1 + sum(w * math.sin(a * f + p) for p, w, f in ph)
        lo.append(bm.verts.new((pos[0] + math.cos(a) * rx * r, pos[1] + math.sin(a) * ry * r, pos[2])))
        hi.append(bm.verts.new((pos[0] + math.cos(a) * rx * r * k, pos[1] + math.sin(a) * ry * r * k, pos[2] + h)))
    for i in range(n):
        bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
    bm.faces.new(hi)
    return mi.obj('slab', bm, m, bevel=bevel)


def bush(m, px, py, r, seed, lumps=4):
    rs = random.Random(seed)
    x, y, z = at(px, py)
    mi.leafy(m, (x, y, z + r * 0.5), r, seed)
    for i in range(lumps):
        a = i / lumps * TAU + rs.random()
        mi.leafy(m, (x + math.cos(a) * r * 0.8, y + math.sin(a) * r * 0.7, z + r * 0.3), r * rs.uniform(0.5, 0.7),
                 seed + i + 1)


def blade_tuft(m, px, py, h, seed, n=9, spread=0.5, width=0.035):
    """Grass, reeds or kelp: tapering blades that lean outward."""
    rs = random.Random(seed)
    x, y, z = at(px, py)
    for i in range(n):
        a, l = rs.uniform(0, TAU), rs.uniform(0.1, spread)
        k = h * rs.uniform(0.6, 1.0)
        bx, by = x + math.cos(a) * 0.08, y + math.sin(a) * 0.08
        dx, dy = math.cos(a) * l * k, math.sin(a) * l * k
        # three sides, so a blade shows from every direction
        pts = [(0, 0, 0), (dx * 0.35, dy * 0.35, k * 0.55), (dx, dy, k)]
        for p, q, r1, r2 in ((pts[0], pts[1], width, width * 0.8), (pts[1], pts[2], width * 0.8, 0.002)):
            rod(m, (bx + p[0], by + p[1], z + p[2]), (bx + q[0], by + q[1], z + q[2]), r1, r2, 5)


def rope(m, a, b, sag=0.15, r=0.03, n=8):
    a, b = Vector(a), Vector(b)
    pts = [a.lerp(b, i / n) - Vector((0, 0, sag * 4 * (i / n) * (1 - i / n))) for i in range(n + 1)]
    for p, q in zip(pts, pts[1:]):
        rod(m, p, q, r, seg=8)


def chain(m, a, b, sag=0.25, size=0.11):
    a, b = Vector(a), Vector(b)
    n = max(3, int((b - a).length / (size * 1.55)))
    pts = [a.lerp(b, i / n) - Vector((0, 0, sag * 4 * (i / n) * (1 - i / n))) for i in range(n + 1)]
    for i, (p, q) in enumerate(zip(pts, pts[1:])):
        o = torus(m, (0, 0, 0), size, size * 0.3)
        d = (q - p).to_track_quat('X', 'Z').to_matrix().to_4x4()
        o.matrix_world = (Matrix.Translation((p + q) / 2) @ d @ Matrix.Rotation(math.pi / 2 * (i % 2) + 0.5, 4, 'X')
                          @ Matrix.Diagonal((1.25, 0.8, 1, 1)))


def post(m, cap, px, py, h, r=0.09):
    x, y, z = at(px, py)
    cyl(m, (x, y, z - 0.05), r * 1.1, r * 0.9, h, 14, 0.02)
    cyl(cap, (x, y, z + h - 0.06), r * 1.25, r * 1.1, 0.09, 14, 0.02)
    return (x, y, z + h * 0.78)


def pebbles(m, spots, seed=0):
    for i, (px, py, r) in enumerate(spots):
        rock(m, at(px, py, r * 0.25), r, seed + i, (1.1, 0.95, 0.72), 0.22, 3)


def small_chest(px, py, k, turn, wood, brass, stone):
    x, y, z = at(px, py)
    before = set(bpy.data.objects)
    block(wood, (0, 0, 0.2), (0.86, 0.54, 0.4), bevel=0.04)
    o = cyl(wood, (0, 0, -0.42), 0.27, 0.27, 0.84, 28, 0.02)
    o.matrix_world = Matrix.Translation((0, 0, 0.42)) @ Matrix.Rotation(math.pi / 2, 4, 'Y')
    for dx in (-0.3, 0.3):
        o = cyl(brass, (0, 0, -0.06), 0.295, 0.295, 0.12, 28, 0.02)
        o.matrix_world = Matrix.Translation((dx, 0, 0.42)) @ Matrix.Rotation(math.pi / 2, 4, 'Y')
        block(brass, (dx, 0, 0.2), (0.12, 0.59, 0.42), bevel=0.02)
    block(brass, (0, 0, 0.42), (0.92, 0.6, 0.07), bevel=0.02)
    block(brass, (0, 0, 0.04), (0.92, 0.6, 0.08), bevel=0.02)
    ball(stone, (0, -0.31, 0.36), 0.085)
    bpy.context.view_layer.update()
    m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(k, 4)
    for o in set(bpy.data.objects) - before:
        o.matrix_world = m @ o.matrix_world


# ---------------------------------------------------------------- the nine lands
def riverbank():
    stage(sun=3.3)
    tint_sky('#CFE6E8', 0.45)
    g = Ground(seed=1, bank=0.1)
    g.base('#3E9A36', '#5DBB40', '#8CCF4C', '#4A9A38', 4)
    # the brook bows in from the right edge and leaves it again
    mid = 3.05 + 1.9 * np.clip(np.abs(g.Y - 1.1) / 4.3, 0, 2) ** 3 + 0.12 * np.sin(g.Y * 1.7)
    d = np.abs(g.X - mid)
    g.paint(1 - smooth(0.66, 0.78, d), '#E9CB86')
    g.Z -= 0.3 * (1 - smooth(0.42, 0.72, d))
    pond = np.hypot((g.X + 3.65) / 0.85, (g.Y + 3.3) / 1.05) + 0.12 * (fbm(g.X, g.Y, 0.8, 5) - 0.5)
    g.paint(1 - smooth(1.02, 1.14, pond), '#E9CB86')
    g.Z -= 0.3 * (1 - smooth(0.8, 1.05, pond))
    g.build()
    stone = mat('stone', ['#7E8A92', '#A3AFB4', '#C6CFD0'], 2.0, 0.6, 0.15)
    leaves = mat('leaves', ['#1F8A38', '#43B441', '#A4DC4A'], 4, 0.6, 0.3)
    willow = mat('willow', ['#4E9E2E', '#86C63C', '#C8E85C'], 3, 0.6, 0.2)
    bark = mat('bark', ['#5B3418', '#8A5526'], 5, 0.8, 0.4, stretch=(3, 3, 0.6))
    wood = mat('wood', ['#6E3C1C', '#A8662F', '#C98A48'], 3, 0.6, 0.25, stretch=(1, 4, 4))
    water = mat('water', ['#1787C9', '#27B2E4', '#5BD0F2'], 1.3, 0.1, 0.1, coat=0.6, stretch=(1.4, 0.7, 1))
    foam = rig.material('foam', '#EAFBFF', rough=0.5)
    reed = mat('reed', ['#4E8A2A', '#8EBB3E'], 4, 0.6, 0.1)
    tail = rig.material('tail', '#7A3F1A', rough=0.7)
    ys = [y * 0.1 for y in range(-62, 63)]
    pts = [(3.05 + 1.9 * min(2, abs(y - 1.1) / 4.3) ** 3 + 0.12 * math.sin(y * 1.7), y, 0) for y in ys]
    pts = [p for p in pts if p[0] < 5.6]
    ribbon(water, pts[::4], [0.72] * len(pts[::4]), 0.02)
    slab(water, (-3.65, -3.3, 0.0), 1.0, 1.2, 0.03, 4, 0.1)
    # mill
    x, y, z = at(716, 300)
    house = mat('plaster', ['#E2C89A', '#F4E3BE'], 2, 0.8, 0.15)
    block(stone, (x + 0.35, y + 0.5, z + 0.25), (1.5, 1.2, 0.8), -0.15, bevel=0.06)
    block(house, (x + 0.35, y + 0.5, z + 0.95), (1.4, 1.1, 0.75), -0.15, bevel=0.04)
    roof = mat('roof', ['#B5472A', '#D96B34'], 3, 0.6, 0.2)
    for s in (-1, 1):
        for row in range(5):
            t = row / 5
            block(roof, (x + 0.35, y + 0.5 + s * (0.76 - t * 0.72), z + 1.32 + t * 0.62), (1.72 - 0.0 * t, 0.3, 0.09), -0.15,
                  -s * 0.72, bevel=0.03)
    block(wood, (x + 0.35, y + 0.5, z + 1.98), (1.78, 0.14, 0.14), -0.15)
    block(rig.material('pane', '#FFD36B', rough=0.3, emit='#FFC24A', emit_strength=0.7), (x + 0.75, y - 0.12, z + 1.0),
          (0.3, 0.05, 0.34), -0.15)
    paddle = mat('paddle', ['#9A5E30', '#D9A05C'], 3, 0.6, 0.2)
    wx, wy, wz = x - 0.14, y - 0.95, z + 0.5
    before = set(bpy.data.objects)
    for dy in (-0.14, 0.14):
        o = torus(wood, (0, 0, 0), 0.74, 0.06)
        o.matrix_world = Matrix.Translation((0, dy, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
        o = torus(wood, (0, 0, 0), 0.34, 0.045)
        o.matrix_world = Matrix.Translation((0, dy, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    for i in range(10):
        a = i / 10 * TAU
        r = Matrix.Rotation(-a, 4, 'Y')
        o = block(paddle, (0, 0, 0), (0.07, 0.46, 0.24), bevel=0.012)
        o.matrix_world = r @ Matrix.Translation((0, 0, 0.78)) @ Matrix.Rotation(0.4, 4, 'X')
        if i % 2 == 0:
            for dy in (-0.14, 0.14):
                rod(wood, r @ Vector((0, dy, 0)), r @ Vector((0, dy, 0.72)), 0.05)
    rod(rig.gold('hub', '#E0A030', 0.3), (0, -0.24, 0), (0, 0.5, 0), 0.12)
    bpy.context.view_layer.update()
    for o in set(bpy.data.objects) - before:
        o.matrix_world = Matrix.Translation((wx, wy, wz)) @ Matrix.Rotation(-0.35, 4, 'Z') @ o.matrix_world
    rs = random.Random(4)
    for i in range(16):
        ball(foam, (wx + rs.gauss(0.05, 0.3), wy - 0.12 + rs.gauss(0, 0.14), 0.06), rs.uniform(0.04, 0.09), (1, 1, 0.6), 2)
    # stepping stones through the brook
    for i, (px, py) in enumerate([(612, 612), (650, 590), (692, 598), (735, 578)]):
        xx, yy, _ = at(px, py)
        slab(stone, (xx, yy, -0.05), 0.2, 0.19, 0.24, i, 0.12, 24, 0.05)
    # willow
    x, y, z = at(82, 330)
    cyl(bark, (x, y, z - 0.05), 0.24, 0.15, 1.3, 14)
    mi.leafy(willow, (x, y, z + 1.6), 0.8, 5)
    for i in range(3):
        a = i / 3 * TAU + 0.4
        mi.leafy(willow, (x + math.cos(a) * 0.5, y + math.sin(a) * 0.45, z + 1.45), 0.55, 6 + i)
    for i in range(46):  # strings of leaves hang all round the crown
        a, r0 = i / 46 * TAU + rs.uniform(-0.05, 0.05), rs.uniform(0.86, 1.14)
        c, k, drop = math.cos(a), math.sin(a), rs.uniform(0.7, 1.25)
        for j in range(9):
            t = j / 8
            o = ball(willow, (0, 0, 0), 0.085 * (1 - 0.55 * t), (0.8, 0.8, 1.5), 2)
            o.location = (x + c * r0 * (0.86 + 0.2 * math.sin(min(1, t * 2) * math.pi / 2)), y + k * r0 * 0.9 * (0.86 + 0.2 * math.sin(min(1, t * 2) * math.pi / 2)),
                          z + 1.72 - 0.1 * t - drop * t ** 1.3)
    # reeds
    for i, (px, py, h) in enumerate([(150, 800, 0.85), (165, 850, 0.6), (30, 740, 0.8), (596, 452, 0.7), (604, 700, 0.8),
                                     (640, 742, 0.6), (120, 930, 0.7)]):
        blade_tuft(reed, px, py, h, 30 + i, 10, 0.4)
        x, y, z = at(px, py)
        for k in range(3):
            a = rs.uniform(0, TAU)
            tx, ty, tz = x + math.cos(a) * 0.14, y + math.sin(a) * 0.12, z + h * rs.uniform(0.8, 1.05)
            rod(reed, (x, y, z), (tx, ty, tz), 0.018)
            rod(tail, (tx, ty, tz - 0.05), (tx, ty, tz + 0.2), 0.05, 0.045, 10)
    lily = rig.material('lily', '#3FA648', rough=0.5)
    for i, (px, py, r) in enumerate([(40, 800, 0.17), (90, 840, 0.13), (52, 862, 0.12), (700, 480, 0.12)]):
        xx, yy, _ = at(px, py)
        slab(lily, (xx, yy, 0.03), r, r, 0.03, i, 0.05, 20, 0.01)
        if i % 2 == 0:
            for k in range(6):
                a = k / 6 * TAU
                ball(rig.material('lotus', '#FFB2CF', rough=0.4), (xx + math.cos(a) * 0.06, yy + math.sin(a) * 0.06, 0.1), 0.05, (1, 1, 1.2), 2)
    pebbles(stone, [(178, 470, 0.2), (150, 496, 0.12), (186, 700, 0.13), (600, 180, 0.17), (632, 200, 0.1),
                    (596, 880, 0.24), (640, 900, 0.14), (24, 560, 0.26), (60, 590, 0.15), (178, 952, 0.12)], 40)
    bush(leaves, 40, 180, 0.42, 3)
    bush(leaves, 148, 575, 0.3, 9)
    bush(leaves, 740, 830, 0.5, 14)
    bush(leaves, 690, 940, 0.3, 19)
    bush(leaves, 640, 150, 0.26, 23)
    cluster(rig.gem('dew', '#2BC9EE', 0.2), at(66, 640, -0.02), 0.62, 5, 5)
    cluster(rig.gem('honey', '#F7B32C', 0.2), at(628, 850, -0.02), 0.5, 7, 4)
    petals = [rig.material('p%d' % i, c, rough=0.5) for i, c in enumerate(('#FFE98A', '#FF8DB4', '#FFFFFF'))]
    for i in range(46):
        side = rs.choice((0, 1))
        px, py = (rs.uniform(8, 185), rs.uniform(110, 990))
        px = px if side == 0 else 780 - px * 0.9
        x, y, z = at(px, py)
        if z > 0.08:
            ball(petals[i % 3], (x, y, z + 0.03), 0.05, (1, 1, 0.55), 2)


def cliffs():
    stage(sun=3.4, exposure=0.1)
    tint_sky('#BFD8EE', 0.5)
    g = Ground(seed=12, bank=0.1)
    g.base('#33526A', '#446A7E', '#6C9A8C', '#3F6072', 14)
    bay = np.hypot((g.X - 4.3) / 1.95, (g.Y + 2.9) / 2.1) + 0.14 * (fbm(g.X, g.Y, 0.9, 3) - 0.5)
    g.paint(1 - smooth(0.95, 1.06, bay), '#A9D5DC')
    g.Z -= 0.35 * (1 - smooth(0.85, 1.05, bay))
    cove = np.hypot((g.X + 4.4) / 1.6, (g.Y - 0.2) / 1.5) + 0.14 * (fbm(g.X, g.Y, 0.9, 8) - 0.5)
    g.paint(1 - smooth(0.95, 1.06, cove), '#A9D5DC')
    g.Z -= 0.35 * (1 - smooth(0.85, 1.05, cove))
    g.build()
    basalt = mat('basalt', ['#36475F', '#4F6580', '#7088A2'], 2.2, 0.5, 0.15)
    top = mat('top', ['#5C7690', '#7F9BB0'], 2.2, 0.55, 0.12)
    moss = mat('moss', ['#3E8464', '#6BB57C', '#A6D68C'], 3, 0.7, 0.2)
    sea = mat('sea', ['#0C6FAE', '#1A9BCB', '#4CC6DE'], 1.3, 0.1, 0.12, coat=0.6)
    foam = rig.material('foam', '#EAF8FB', rough=0.5)
    wood = mat('wood', ['#7A4A28', '#B07A44'], 3, 0.7, 0.2, stretch=(4, 4, 1))
    hemp = mat('hemp', ['#C79A58', '#EBCB8C'], 9, 0.8, 0.2)
    amber = rig.gem('amber', '#FF9F1A', 0.3)
    slab(sea, (4.3, -2.9, -0.1), 1.95, 2.1, 0.03, 5, 0.05, 64)
    slab(sea, (-4.4, 0.2, -0.1), 1.6, 1.5, 0.03, 9, 0.05, 64)
    rs = random.Random(3)
    tops = []

    def stack(px, py, rows, peak, r=0.27, lean=(0, 0)):
        cx, cy, _ = at(px, py)
        for gx in range(-rows, rows + 1):
            for gy in range(-rows, rows + 1):
                x = cx + (gx + (gy % 2) * 0.5) * r * 1.76
                y = cy + gy * r * 1.53
                d = math.hypot(x - cx - lean[0], y - cy - lean[1]) / (rows * r * 1.75)
                if d > 1.08 or 1.93 - r > abs(x):
                    continue
                h = max(0.16, peak * (1 - d * 0.82) + rs.uniform(-0.14, 0.14))
                z = min(0.0, GROUND.z(x, y)) - 0.05
                prism(basalt, (x, y, z), h, r * 0.99, tip=0, twist=math.pi / 6, bevel=0.035)
                green = rs.random() < 0.42
                prism(moss if green else top, (x, y, z + h - 0.03), 0.07, r * 0.9, tip=0, twist=math.pi / 6, bevel=0.02)
                tops.append((h, x, y, z + h + 0.04))

    stack(70, 290, 3, 1.75, lean=(-0.3, 0.3))
    stack(745, 420, 3, 1.55, lean=(0.3, 0.3))
    stack(66, 860, 3, 1.35, lean=(-0.35, 0.2))
    stack(735, 960, 2, 0.8, 0.24)
    stack(652, 200, 1, 0.45, 0.24)
    stack(730, 730, 1, 0.55, 0.24)
    stack(40, 560, 1, 0.5, 0.24)

    def nest(x, y, z, k=1.0, eggs=3):
        for i in range(3):
            o = torus(hemp, (x, y, z + 0.04 + i * 0.045), (0.2 - i * 0.012 + 0.02 * i) * k, 0.045 * k, 0.8, 0.5, i)
        for i in range(eggs):
            a = i / 3 * TAU
            ball(rig.material('egg', '#DDF1EC', rough=0.35), (x + math.cos(a) * 0.08, y + math.sin(a) * 0.08, z + 0.1),
                 0.075, (1, 1, 1.25))

    def gull(x, y, z, turn, k=1.0):
        white = rig.material('gull', '#F6F4EE', rough=0.5)
        grey = rig.material('wing', '#8FA5B8', rough=0.5)
        before = set(bpy.data.objects)
        ball(white, (0, 0, 0.2), 0.17, (0.85, 1.35, 0.85))
        ball(white, (0, -0.2, 0.4), 0.11)
        for s in (-1, 1):
            ball(grey, (s * 0.12, 0.07, 0.23), 0.14, (0.5, 1.5, 0.7))
            ball(rig.material('eye', '#241812', rough=0.2), (s * 0.06, -0.28, 0.43), 0.022, sub=2)
            rod(rig.material('leg', '#F29A2E'), (s * 0.06, 0, 0), (s * 0.06, 0, 0.12), 0.018)
        rod(rig.material('beak', '#F29A2E', rough=0.4), (0, -0.28, 0.39), (0, -0.44, 0.35), 0.04, 0.008)
        bpy.context.view_layer.update()
        for o in set(bpy.data.objects) - before:
            o.matrix_world = (Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(k, 4)
                              @ o.matrix_world)

    tops.sort(reverse=True)
    left = [t for t in tops if -3.7 < t[1] < 0]
    right = [t for t in tops if 0 < t[1] < 3.7]
    nest(*left[0][1:])
    gull(left[2][1], left[2][2], left[2][3], 0.7, 1.25)
    nest(*right[0][1:])
    gull(right[1][1], right[1][2], right[1][3], -0.6, 1.25)
    # the rope rail runs along both sides of the road
    for px, ys in ((196, (430, 540, 650, 760)), (584, (560, 670, 780, 890)), (196, (130, 215)), (584, (130, 230, 330))):
        tips = [post(wood, wood, px + (6 if i % 2 else -4), py, 0.62, 0.075) for i, py in enumerate(ys)]
        for a, b in zip(tips, tips[1:]):
            rope(hemp, a, b, 0.13, 0.034)
    for i, (px, py, s) in enumerate([(158, 470, 0.6), (620, 610, 0.72), (150, 960, 0.45), (626, 860, 0.4), (30, 440, 0.5)]):
        cluster(amber, at(px, py, -0.02), s, 21 + i, 5)
    pebbles(basalt, [(170, 610, 0.17), (140, 690, 0.12), (604, 480, 0.15), (612, 940, 0.16), (176, 330, 0.12), (600, 270, 0.1)], 60)
    for i, (px, py) in enumerate([(170, 720), (150, 540), (608, 520), (616, 330), (176, 900), (640, 820), (172, 160)]):
        blade_tuft(moss, px, py, 0.32, 70 + i, 8, 0.7, 0.035)
    for i in range(26):
        x, y = rs.uniform(2.9, 4.0), rs.uniform(-4.6, -1.1)
        ball(foam, (x, y, -0.02), rs.uniform(0.02, 0.05), (2.2, 1, 0.4), 2)


def canyon():
    stage(sun=3.1)
    tint_sky('#F0DDC0', 0.35)
    g = Ground(seed=23, bank=0.1)
    g.base('#C9702F', '#E0934A', '#F0B468', '#C67E3C', 24, 1.7)
    # wind-drawn bands beside the road
    wave = np.sin(g.Y * TAU * 9 / PERIOD + 1.2 * np.sin(g.X * 1.1) + 2.4 * fbm(g.X, g.Y, 2.2, 31))
    g.paint(smooth(0.75, 0.97, wave) * (1 - g.path) * 0.4, '#F4C27C')
    g.build()
    layers = mi.banded('layers', ['#B4482C', '#D5682F', '#EC9446', '#C5552E', '#F6C076'], 4.4)
    red = mat('red', ['#B65230', '#D9763C', '#EDA158'], 2.4, 0.8, 0.2)
    wood = mat('wood', ['#74431F', '#B27A42'], 3, 0.7, 0.2, stretch=(4, 4, 1))
    dry = mat('dry', ['#8E6A2C', '#C9A24E'], 4, 0.8, 0.2)
    cactus = mat('cactus', ['#1F7F44', '#3DAE58', '#86D070'], 4, 0.5, 0.2)
    jade = rig.gem('jade', '#12CE80', 0.2)
    noise3 = mi.noise

    def mesa(px, py, r, h, seed, tiers=3):
        cx, cy, z = at(px, py, -0.05)
        rs = random.Random(seed)
        for t in range(tiers):
            k0 = 1 - t * 0.2
            part = h * (0.46, 0.33, 0.21)[t]
            o = cyl(layers, (cx + rs.uniform(-0.04, 0.04), cy, z), r * k0, r * (k0 - 0.09), part, 72, 0.05)
            for v in o.data.vertices:
                a = math.atan2(v.co.y - cy, v.co.x - cx)
                w = 1 + 0.2 * noise3.noise(Vector((math.cos(a) * 2 + seed, math.sin(a) * 2, t * 0.6)))
                v.co.x, v.co.y = cx + (v.co.x - cx) * w, cy + (v.co.y - cy) * w
            z += part
        return cx, cy, z

    mesa(26, 330, 0.95, 1.5, 4)
    mesa(772, 300, 1.15, 1.9, 8)
    mesa(740, 800, 0.72, 1.0, 12, 2)
    mesa(10, 960, 0.8, 0.8, 15, 2)
    # the arch stands at the left like a gate to nowhere
    ax, ay, az = at(100, 690)
    for i in range(19):
        a = math.pi * i / 18
        s = 0.3 + 0.12 * abs(math.cos(a)) ** 2
        rock(layers, (ax - math.cos(a) * 0.72, ay, az + math.sin(a) * 1.35), s, 60 + i, (1.05, 1.05, 1.0), 0.16, 4)
    # ladder against the right mesa
    lx, ly, lz = at(664, 420)
    for s in (-1, 1):
        rod(wood, (lx + s * 0.17, ly, lz - 0.05), (lx + s * 0.13 + 0.36, ly + 0.75, lz + 1.5), 0.045)
    for i in range(7):
        t = 0.1 + i * 0.13
        c = Vector((lx + 0.36 * t, ly + 0.75 * t, lz + 1.55 * t))
        rod(wood, c - Vector((0.18, 0, 0)), c + Vector((0.18, 0, 0)), 0.032)
    # painted jars
    paints = [('#C5472E', '#F6DFB0'), ('#1E8C8E', '#F6DFB0'), ('#E9B23C', '#A33A28')]

    def jar(px, py, k, i):
        c, band = paints[i % 3]
        body = rig.material('jar%d' % i, c, rough=0.4, coat=0.3)
        stripe = rig.material('band%d' % i, band, rough=0.45)
        prof = [(0.12, 0), (0.24, 0.14), (0.3, 0.32), (0.26, 0.48), (0.14, 0.58), (0.13, 0.64), (0.19, 0.7)]
        p = at(px, py)
        lathe(body, p, [(r * k, z * k) for r, z in prof] + [(0.15 * k, 0.7 * k), (0.1 * k, 0.6 * k)])
        for z, r in ((0.22, 0.278), (0.42, 0.283)):
            torus(stripe, (p[0], p[1], p[2] + z * k), r * k, 0.026 * k)
        for a in range(8):
            t = a / 8 * TAU
            ball(stripe, (p[0] + math.cos(t) * 0.297 * k, p[1] + math.sin(t) * 0.297 * k, p[2] + 0.32 * k), 0.036 * k, sub=2)

    jar(620, 560, 1.15, 0)
    jar(664, 540, 0.85, 1)
    jar(652, 588, 0.75, 2)
    jar(170, 440, 0.9, 1)
    jar(140, 462, 0.7, 0)

    def dead_bush(px, py, h, seed):
        rs = random.Random(seed)
        p = Vector(at(px, py))
        for _ in range(9):
            a, l = rs.uniform(0, TAU), rs.uniform(0.35, 0.8)
            q = p + Vector((math.cos(a) * l * h * 0.6, math.sin(a) * l * h * 0.6, h * rs.uniform(0.4, 0.65)))
            rod(dry, p, q, 0.035 * h + 0.008, 0.02, 6)
            for _ in range(3):
                b = a + rs.uniform(-0.8, 0.8)
                rod(dry, q, q + Vector((math.cos(b) * h * 0.3, math.sin(b) * h * 0.3, h * rs.uniform(0.1, 0.4))), 0.02, 0.006, 5)

    for i, (px, py, h) in enumerate([(160, 210, 0.7), (612, 690, 0.75), (175, 850, 0.8), (720, 610, 0.6), (606, 170, 0.55)]):
        dead_bush(px, py, h, i)

    def cact(px, py, h):
        x, y, z = at(px, py, -0.03)
        r = h * 0.16
        cyl(cactus, (x, y, z), r, r * 0.94, h, 18)
        ball(cactus, (x, y, z + h), r * 0.95)
        for s, k in ((-1, 0.42), (1, 0.6)):
            rod(cactus, (x, y, z + h * k), (x + s * r * 2.1, y, z + h * k), r * 0.58)
            ball(cactus, (x + s * r * 2.1, y, z + h * k), r * 0.6)
            cyl(cactus, (x + s * r * 2.1, y, z + h * k), r * 0.58, r * 0.54, h * 0.28, 14)
            ball(cactus, (x + s * r * 2.1, y, z + h * k + h * 0.28), r * 0.55)
        ball(rig.material('bloom', '#FF6F91', rough=0.5), (x, y, z + h + r * 0.85), r * 0.5, (1, 1, 0.7), 2)

    cact(130, 570, 0.85)
    cact(630, 900, 1.1)
    cact(700, 930, 0.7)
    cluster(jade, at(66, 480, -0.02), 0.6, 31, 5)
    cluster(jade, at(676, 700, -0.02), 0.5, 32, 5)
    pebbles(red, [(184, 330, 0.15), (150, 370, 0.24), (600, 330, 0.18), (604, 470, 0.12), (190, 640, 0.13), (180, 770, 0.2),
                  (596, 800, 0.2), (590, 990, 0.14), (120, 900, 0.16), (110, 150, 0.2), (700, 160, 0.18), (168, 960, 0.11)], 80)


def lantern(px, py, wood, brass, lamp, h=1.15, side=1):
    x, y, z = at(px, py)
    cyl(wood, (x, y, z - 0.05), 0.075, 0.06, h, 12, 0.015)
    rod(wood, (x, y, z + h - 0.08), (x + side * 0.42, y, z + h + 0.06), 0.045)
    rod(brass, (x + side * 0.36, y, z + h + 0.02), (x + side * 0.36, y, z + h - 0.12), 0.018)
    lx, lz = x + side * 0.36, z + h - 0.44
    lathe(brass, (lx, y, lz + 0.26), [(0.19, 0), (0.16, 0.05), (0.05, 0.12), (0.02, 0.15)], 20)
    cyl(brass, (lx, y, lz - 0.05), 0.17, 0.17, 0.06, 20)
    ball(lamp, (lx, y, lz + 0.13), 0.145, (0.9, 0.9, 1.1))
    for i in range(4):
        a = i / 4 * TAU + 0.6
        rod(brass, (lx + math.cos(a) * 0.15, y + math.sin(a) * 0.15, lz), (lx + math.cos(a) * 0.15, y + math.sin(a) * 0.15, lz + 0.28), 0.016)


def grotto():
    stage(sun=2.7, fill=0.6)
    tint_sky('#B99AE0', 0.55)
    g = Ground(seed=34, bank=0.1)
    g.base('#432E6B', '#59408A', '#7355A8', '#46316F', 35)
    # violet light lies on the ground round the big clumps
    for px, py, r in ((70, 300, 1.3), (730, 560, 1.3), (60, 850, 1.1), (736, 940, 0.9)):
        x, y = (px - 390) / 100, (550 - py) / 100 / SIN
        g.paint(np.exp(-(np.hypot(g.X - x, g.Y - y) / r) ** 2) * (1 - g.path) * 0.55, '#A152E0')
    g.build()
    stone = mat('stone', ['#4B3878', '#69529C', '#8C74BE'], 2.0, 0.6, 0.2)
    violet, pink, lilac = rig.gem('violet', '#9A35F2', 0.35), rig.gem('pink', '#EE48C8', 0.35), rig.gem('lilac', '#B88CFA', 0.3)
    wood = mat('wood', ['#6B3E22', '#A46C3A'], 3, 0.6, 0.2, stretch=(4, 4, 1))
    brass = rig.gold('brass', '#E8A93A', 0.25)
    iron = rig.material('iron', '#6A6F88', metal=1.0, rough=0.35)
    lamp = rig.material('lamp', '#FFD978', rough=0.3, emit='#FFC04A', emit_strength=2.2)
    # boulders wall the cave in at both edges
    rs = random.Random(8)
    for side in (0, 1):
        for i, py in enumerate((150, 240, 430, 520, 690, 780, 980)):
            px = rs.uniform(-20, 26)
            rock(stone, at(px if side == 0 else 780 - px, py + rs.uniform(-20, 20), 0.12), rs.uniform(0.42, 0.66),
                 100 + i + side * 20, (1, 1, 1.1), 0.24)
    for i, (px, py, s, m) in enumerate([(74, 320, 1.55, violet), (728, 590, 1.6, violet), (146, 356, 0.8, pink),
                                        (660, 622, 0.85, pink), (62, 880, 1.25, pink), (738, 960, 1.0, lilac),
                                        (132, 906, 0.7, lilac), (720, 220, 0.95, lilac), (620, 420, 0.5, pink),
                                        (170, 170, 0.55, violet), (176, 960, 0.4, violet), (602, 900, 0.55, violet)]):
        cluster(m, at(px, py, -0.04), s, 41 + i, 7 if s > 1 else 5)
    lantern(186, 470, wood, brass, lamp, 1.15, -1)
    lantern(598, 300, wood, brass, lamp, 1.15, 1)
    lantern(596, 780, wood, brass, lamp, 1.1, 1)
    # rails come out of the left wall and end at the road; a cart full of amethyst stands on them
    a, b = Vector(at(-20, 726)), Vector(at(178, 640))
    d = (b - a).normalized()
    n = Vector((-d.y, d.x, 0)).normalized()
    for s in (-0.24, 0.24):
        rod(iron, a + n * s + Vector((0, 0, 0.09)), b + n * s + Vector((0, 0, 0.09)), 0.035)
    turn = math.atan2(d.y, d.x)
    for i in range(8):
        c = a.lerp(b, 0.05 + i / 8)
        block(wood, c + Vector((0, 0, 0.03)), (0.13, 0.74, 0.07), turn)
    c = a.lerp(b, 0.6)
    body = block(wood, c + Vector((0, 0, 0.52)), (0.82, 0.56, 0.44), turn, bevel=0.04)
    for v in body.data.vertices:
        if v.co.z > 0:
            v.co.x *= 1.22
            v.co.y *= 1.18
    for z, k in ((0.32, 1.02), (0.74, 1.24)):
        block(iron, c + Vector((0, 0, z)), (0.84 * k, 0.6 * k * 0.97, 0.07), turn, bevel=0.02)
    block(wood, c + Vector((0, 0, 0.75)), (0.84, 0.54, 0.08), turn)
    for sx in (-0.26, 0.26):
        for sy in (-0.3, 0.3):
            w = c + d * sx + n * sy + Vector((0, 0, 0.18))
            rod(iron, w - n * 0.045, w + n * 0.045, 0.16, seg=24)
            rod(brass, w - n * 0.06, w + n * 0.06, 0.05, seg=16)
    for i in range(9):
        q = c + d * rs.uniform(-0.3, 0.3) + n * rs.uniform(-0.17, 0.17) + Vector((0, 0, 0.72))
        prism((violet, pink, lilac)[i % 3], q, rs.uniform(0.3, 0.52), 0.1, (rs.uniform(-0.5, 0.5), rs.uniform(-0.5, 0.5)))
    # glowing caps
    cap = rig.material('cap', '#48D8E0', rough=0.35, emit='#30C8E0', emit_strength=0.5)
    stem = rig.material('stem', '#D8CCF0', rough=0.6)
    for px, py, k in [(170, 780, 1), (150, 800, 0.7), (612, 520, 1), (632, 536, 0.65), (640, 170, 0.8), (150, 560, 0.8), (610, 690, 0.7)]:
        x, y, z = at(px, py)
        cyl(stem, (x, y, z), 0.06 * k, 0.045 * k, 0.24 * k, 10)
        lathe(cap, (x, y, z + 0.2 * k), [(0.19 * k, 0), (0.18 * k, 0.05 * k), (0.13 * k, 0.13 * k), (0.05 * k, 0.18 * k), (0.01, 0.19 * k)], 24)
        for a in (0.4, 2.2, 4.3):
            ball(stem, (x + math.cos(a) * 0.12 * k, y + math.sin(a) * 0.12 * k, z + 0.33 * k), 0.025 * k, sub=2)
    pebbles(stone, [(178, 250, 0.15), (184, 580, 0.13), (596, 200, 0.17), (600, 640, 0.13), (640, 860, 0.14), (160, 700, 0.1)], 60)


def frozen():
    stage(sun=2.5, fill=0.5, exposure=-0.12)
    tint_sky('#BFDDF5', 0.8)
    g = Ground(seed=45, bank=0.12, lump=0.2)
    g.base('#9FC6E2', '#BAD8EB', '#D8EAF4', '#96BCD8', 46)
    pond = np.hypot((g.X + 3.1) / 0.9, (g.Y - 0.35) / 0.95) + 0.1 * (fbm(g.X, g.Y, 0.8, 5) - 0.5)
    g.Z -= 0.12 * (1 - smooth(0.9, 1.1, pond))
    g.build(coat=0.1)
    ice = mat('ice', ['#4FAEDF', '#7CCBEE', '#B4E6F8'], 1.6, 0.14, 0.12, coat=0.8)
    deepice = mat('deepice', ['#2F8CCB', '#58B4E2', '#8AD4F0'], 1.6, 0.14, 0.12, coat=0.8)
    snow = mat('snow', ['#D3E6F2', '#ECF5FA'], 2, 0.55, 0.1)
    rockm = mat('rockm', ['#456E96', '#6A94B8', '#93B8D2'], 2, 0.55, 0.2)
    fir = mat('fir', ['#175A78', '#237C8E', '#3E9FA2'], 5, 0.7, 0.3)
    bark = mat('bark', ['#4A3226', '#7A5438'], 5, 0.8, 0.3)
    wood = mat('wood', ['#8A4524', '#C47A3C'], 3, 0.5, 0.2, stretch=(1, 4, 4))
    brass = rig.gold('brass', '#E8A93A', 0.25)
    cryo, sapph = rig.gem('cryo', '#1FC3EE', 0.25), rig.gem('sapph', '#2E78EE', 0.25)

    def shelf(px, py, r, steps, seed, h=0.3):
        """Terraces of ice, each with a pad of snow, stepping up to the edge of the picture."""
        x, y, z = at(px, py, -0.08)
        out = -1 if px < 390 else 1
        for i in range(steps):
            k = 1 - i * 0.24
            cx, cy = x + out * i * r * 0.2, y + i * r * 0.16
            slab(deepice if i % 2 == 0 else ice, (cx, cy, z), r * k, r * 0.9 * k, h, seed + i, 0.18, 40, 0.05, 0.95)
            z += h
            slab(snow, (cx + out * 0.04, cy + 0.05, z - 0.02), r * k * 0.86, r * 0.78 * k, 0.07, seed + i, 0.18, 40, 0.04, 0.9)
        rs = random.Random(seed)
        for i in range(7):  # icicles hang from the lowest lip
            a = -math.pi * (0.12 + 0.76 * i / 6)
            ix, iy = x + math.cos(a) * r * 0.99, y + math.sin(a) * r * 0.9
            cyl(ice, (ix, iy, at(px, py)[2] - 0.06), 0.01, 0.055, rs.uniform(0.16, 0.26), 8, 0)
        return z

    shelf(24, 300, 1.3, 4, 3, 0.36)
    shelf(770, 520, 1.35, 4, 9, 0.38)
    shelf(26, 930, 1.05, 3, 15, 0.32)
    shelf(764, 930, 0.95, 2, 21, 0.3)
    slab(ice, (-3.1, 0.35, 0.02), 0.8, 0.85, 0.05, 6, 0.1, 48, 0.02)
    crack = rig.material('crack', '#EAF8FF', rough=0.4)
    for p, q in (((-3.6, 0.5), (-3.0, 0.2)), ((-3.0, 0.2), (-2.6, 0.4)), ((-3.0, 0.2), (-2.9, -0.3))):
        rod(crack, (*p, 0.071), (*q, 0.071), 0.012, seg=6)

    def firs(px, py, h, seed):
        x, y, z = at(px, py)
        cyl(bark, (x, y, z - 0.05), h * 0.07, h * 0.05, h * 0.3, 10)
        for i in range(4):
            r, b = h * (0.33 - i * 0.066), z + h * (0.16 + i * 0.19)
            for m, k, dz in ((fir, 1.0, 0.0), (snow, 0.8, h * 0.105)):
                o = cyl(m, (x, y, b + dz), r * k, 0.01, h * (0.34 if m is fir else 0.25), 28, 0)
                for v in o.data.vertices:  # a scalloped skirt instead of a plain cone
                    d = math.hypot(v.co.x - x, v.co.y - y)
                    if d > 0.05:
                        a = math.atan2(v.co.y - y, v.co.x - x)
                        f = 1 + (0.1 if m is fir else 0.2) * math.cos(a * 7 + i + seed)
                        v.co.x, v.co.y = x + (v.co.x - x) * f, y + (v.co.y - y) * f
        ball(snow, (x, y, z + h * 1.04), h * 0.045)

    for i, (px, py, h) in enumerate([(160, 455, 1.35), (22, 620, 1.0), (640, 300, 1.5), (716, 250, 1.1), (180, 760, 0.9),
                                     (740, 730, 1.35), (630, 760, 0.8), (166, 190, 0.8), (664, 1000, 0.7)]):
        firs(px, py, h, i)
    # the sledge, loaded with a crate and a blanket
    x, y, z = at(664, 660)
    before = set(bpy.data.objects)
    for s in (-0.3, 0.3):
        pts = [(-0.75, s, 0.06), (0.6, s, 0.06), (0.86, s, 0.16), (0.95, s, 0.38), (0.82, s, 0.48)]
        for p, q in zip(pts, pts[1:]):
            rod(brass, p, q, 0.035)
            ball(brass, q, 0.035, sub=2)
        for t in (-0.5, 0.0, 0.45):
            rod(wood, (t, s, 0.06), (t, s, 0.28), 0.035)
    for i in range(4):
        block(wood, (-0.05, -0.31 + i * 0.207, 0.3), (1.35, 0.18, 0.06), bevel=0.02)
    red = mat('blanket', ['#A62A2E', '#D9463C'], 3, 0.8, 0.1)
    block(wood, (-0.32, 0.02, 0.54), (0.52, 0.48, 0.42), 0.1, bevel=0.03)
    block(brass, (-0.32, 0.02, 0.54), (0.1, 0.5, 0.44), 0.1, bevel=0.01)
    o = cyl(red, (0, 0, -0.27), 0.17, 0.17, 0.54, 24, 0.04)
    o.matrix_world = Matrix.Translation((0.3, 0, 0.49)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    bpy.context.view_layer.update()
    for o in set(bpy.data.objects) - before:
        o.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(-0.5, 4, 'Z') @ Matrix.Scale(0.92, 4) @ o.matrix_world
    for i, (px, py, s, m) in enumerate([(176, 370, 0.7, cryo), (606, 470, 0.75, sapph), (150, 880, 0.75, cryo),
                                        (650, 880, 0.5, cryo), (60, 700, 0.6, sapph), (610, 200, 0.5, cryo)]):
        cluster(m, at(px, py, -0.03), s, 51 + i, 5)
    pebbles(snow, [(184, 280, 0.17), (596, 380, 0.2), (180, 620, 0.2), (600, 560, 0.14), (120, 660, 0.14), (596, 860, 0.18), (190, 990, 0.14)], 80)
    pebbles(rockm, [(130, 130, 0.2), (700, 160, 0.22), (608, 610, 0.13), (184, 690, 0.12)], 90)


def magma():
    stage(sun=2.9, fill=0.5)
    tint_sky('#D89070', 0.35)
    g = Ground(seed=56, bank=0.12, lump=0.22, step=0.018)
    g.base('#33272D', '#463439', '#5C4343', '#372A2F', 57)
    edge, who = cells(g.X, g.Y, 0.95, 5)
    away = smooth(0.16, 0.5, np.abs(g.X) - g.wide)
    lakes = [np.hypot((g.X - cx) / rx, (g.Y - cy) / ry) + 0.16 * (fbm(g.X, g.Y, 0.9, 3) - 0.5)
             for cx, cy, rx, ry in ((4.1, 1.7, 1.55, 1.5), (-4.2, -3.6, 1.5, 1.35))]
    away *= smooth(1.12, 1.3, np.minimum(*lakes))
    wide = 0.004 + 0.036 * away * smooth(0.42, 0.62, fbm(g.X, g.Y, 1.6, 12))
    crack = (1 - smooth(wide * 0.6, wide * 1.5 + 0.01, edge)) * away * smooth(0.006, 0.018, wide)
    g.col *= (0.86 + 0.28 * who * (1 - g.path))[..., None]
    g.paint((1 - smooth(0.02, 0.2, edge)) * away * 0.5, '#7A2A14')
    g.paint(crack, '#E8600E', glow=('#F04A06', 0.6))
    g.paint((1 - smooth(wide * 0.2, wide * 0.7, edge)) * away * smooth(0.02, 0.03, wide), '#FFA52E', glow=('#FF9020', 0.5))
    g.Z -= 0.08 * (1 - smooth(0.0, 0.14, edge)) * away
    for lake in lakes:
        g.Z += 0.14 * np.exp(-((lake - 1.08) / 0.09) ** 2) - 0.4 * (1 - smooth(0.85, 1.05, lake))
        g.paint(np.exp(-((lake - 1.12) / 0.1) ** 2) * 0.7, '#241A1F')
        hot = 1 - smooth(0.9, 1.02, lake)
        g.paint(hot, '#F2600C', glow=('#F04A06', 0.75))
        g.paint(hot * smooth(0.5, 0.58, fbm(g.X, g.Y, 0.75, 21)), '#FFB52E', glow=('#FFA020', 0.55))
        float_, _ = cells(g.X, g.Y, 0.6, 9)
        g.paint(hot * smooth(0.1, 0.13, float_) * (fbm(g.X, g.Y, 0.9, 40) > 0.52), '#3A2226', glow=('#000000', 0))
    g.build()
    stone = mat('stone', ['#3A2C34', '#574148', '#7A5C5C'], 2, 0.55, 0.2)
    iron = rig.material('iron', '#7C7F92', metal=1.0, rough=0.36)
    dark = rig.material('dark', '#4A4652', metal=1.0, rough=0.4)
    brass = rig.gold('brass', '#E8A030', 0.28)
    obsidian = rig.material('obs', '#2C2230', metal=0.3, rough=0.14, coat=1.0)
    ruby, ember = rig.gem('ruby', '#F0203E', 0.3), rig.gem('ember', '#FF8A10', 0.4)
    hot = rig.material('hot', '#FF8A1E', rough=0.4, emit='#FF6A08', emit_strength=0.8)
    # a small cone smokes at the left edge
    x, y, z = at(48, 330, -0.1)
    o = lathe(stone, (x, y, z), [(1.15, 0), (0.9, 0.3), (0.62, 0.75), (0.42, 1.2), (0.36, 1.42), (0.27, 1.45), (0.22, 1.3)], 56)
    for v in o.data.vertices:
        a = math.atan2(v.co.y, v.co.x)
        k = 1 + 0.16 * mi.noise.fractal(Vector((math.cos(a) * 2.4, math.sin(a) * 2.4, v.co.z * 1.4)), 0.8, 2.0, 3)
        v.co.x *= k
        v.co.y *= k
    cyl(hot, (x, y, z + 1.3), 0.25, 0.25, 0.04, 28)
    ribbon(hot, [(x + 0.1, y - 0.24, z + 1.46), (x + 0.2, y - 0.5, z + 1.1), (x + 0.36, y - 0.72, z + 0.6), (x + 0.56, y - 1.05, z + 0.17)],
           [0.06, 0.08, 0.09, 0.15], 0.06)
    # iron posts with chains guard the road
    for px, ys, h in ((192, (450, 590, 730), 0.8), (590, (180, 320, 460), 0.8), (590, (690, 820, 950), 0.8)):
        tips = []
        for py in ys:
            x, y, z = at(px, py)
            block(dark, (x, y, z + 0.06), (0.34, 0.34, 0.16), 0.2, bevel=0.03)
            cyl(dark, (x, y, z), 0.1, 0.075, h, 10, 0.02)
            ball(brass, (x, y, z + h + 0.05), 0.105)
            tips.append((x, y, z + h * 0.8))
        for a, b in zip(tips, tips[1:]):
            chain(iron, a, b, 0.2, 0.105)
    rs = random.Random(5)
    for i, (px, py, h) in enumerate([(60, 520, 1.1), (100, 545, 0.7), (736, 560, 1.25), (690, 585, 0.75), (760, 610, 0.8), (150, 200, 0.7),
                                     (640, 890, 0.8), (690, 960, 1.05), (24, 640, 0.8), (140, 960, 0.6)]):
        prism(obsidian, at(px, py, -0.05), h, h * 0.21, (rs.uniform(-0.2, 0.2), rs.uniform(-0.25, 0.25)), 5, 0.42, bevel=0.02)
    cluster(ruby, at(140, 650, -0.03), 0.8, 61, 6)
    cluster(ember, at(664, 700, -0.03), 0.85, 62, 6)
    cluster(ruby, at(640, 560, -0.03), 0.55, 63, 5)
    cluster(ember, at(178, 860, -0.03), 0.5, 64, 5)
    pebbles(stone, [(170, 380, 0.2), (30, 700, 0.36), (180, 520, 0.13), (606, 400, 0.12), (640, 210, 0.22), (740, 770, 0.4), (720, 860, 0.25),
                    (190, 960, 0.16), (100, 130, 0.25), (700, 140, 0.24), (600, 640, 0.15)], 70)


def vault():
    stage(sun=2.7, fill=0.5, exposure=-0.05)
    tint_sky('#E4E0C8', 0.5)
    g = Ground(seed=67, bank=0.12, lump=0.0, edge=1.78, wander=0.0, step=0.0125)
    g.base('#0B5A44', '#0E6B4F', '#137A58', '#C2B08C', 68, 1.2)
    n = 6
    # paving: marble slabs in the middle, green marble with gold inlay beside it
    v = (g.Y / PERIOD * n) % 1.0
    line = lambda d, w: 1 - smooth(w * 0.6, w, d)  # noqa: E731
    cell = PERIOD / n
    dy = np.minimum(v, 1 - v) * cell
    g.paint(line(dy, 0.035) * g.path, '#A08C64')
    g.paint(line(np.abs(g.X), 0.03) * g.path * 0.0, '#A08C64')
    ax = np.abs(g.X)
    gold_ = np.zeros_like(ax)
    gold_ = np.maximum(gold_, line(np.abs(ax - 1.98), 0.075))
    u = (ax - 2.98) / 0.86
    w = (v - 0.5) * 2
    dia = np.abs(u) + np.abs(w)
    out = (ax > 2.06)
    gold_ = np.maximum(gold_, line(np.abs(dia - 1.0) * 0.62, 0.035) * out * (ax < 3.9))
    gold_ = np.maximum(gold_, line(np.abs(dia - 0.34) * 0.62, 0.028) * out)
    gold_ = np.maximum(gold_, line(np.abs(ax - 3.9), 0.05))
    g.paint((dia < 0.32) * out * 1.0, '#D8C69A')
    g.paint(((dia > 1.0) & out & (ax < 3.9)) * 0.75, '#D8C69A')
    g.paint(gold_, '#F0B436', rough=0.25)
    g.rough = np.where(gold_ > 0.5, 0.25, 0.4)
    g.build(coat=0.2)
    marble = mat('marble', ['#D9CDB4', '#F0E7D2', '#FBF5E6'], 1.6, 0.3, 0.05, coat=0.3)
    green = mat('green', ['#0B6B45', '#12875A'], 3, 0.8, 0.1)
    brass = rig.gold('brass', '#F0B030', 0.22)
    wood = mat('wood', ['#5C2F17', '#9C5A2A'], 3, 0.45, 0.15, stretch=(1, 4, 4))
    leaves = mat('leaves', ['#1C8448', '#39AE52', '#8CD25A'], 5, 0.6, 0.3)
    emerald, topaz = rig.gem('emerald', '#14C878', 0.25), rig.gem('topaz', '#FF9A2E', 0.25)

    def column(px, py, h):
        x, y, z = at(px, py)
        block(marble, (x, y, z + 0.08), (0.62, 0.62, 0.18), bevel=0.03)
        torus(brass, (x, y, z + 0.2), 0.24, 0.05)
        o = cyl(marble, (x, y, z + 0.15), 0.22, 0.19, h, 48, 0.0)
        for vv in o.data.vertices:
            a = math.atan2(vv.co.y - y, vv.co.x - x)
            k = 1 - 0.07 * max(0, math.cos(a * 12))
            vv.co.x, vv.co.y = x + (vv.co.x - x) * k, y + (vv.co.y - y) * k
        torus(brass, (x, y, z + h + 0.12), 0.21, 0.05)
        block(marble, (x, y, z + h + 0.24), (0.6, 0.6, 0.18), bevel=0.03)
        ball(emerald, (x, y, z + h + 0.46), 0.17, sub=1)

    for px, py, h in ((44, 330, 1.7), (736, 330, 1.7), (44, 890, 1.7), (736, 890, 1.7)):
        column(px, py, h)

    def banner(px, py, h=1.75):
        x, y, z = at(px, py)
        cyl(brass, (x, y, z), 0.15, 0.1, 0.08, 20)
        cyl(brass, (x, y, z), 0.045, 0.04, h, 14)
        ball(brass, (x, y, z + h + 0.06), 0.085)
        rod(brass, (x - 0.4, y - 0.03, z + h - 0.1), (x + 0.4, y - 0.03, z + h - 0.1), 0.032)
        for s in (-1, 1):
            ball(brass, (x + s * 0.4, y - 0.03, z + h - 0.1), 0.05)
        for m, k, lift in ((brass, 1.0, 0.0), (green, 0.84, -0.022)):
            bm = bmesh.new()
            rows = []
            for i in range(13):
                t = i / 12
                row = []
                for j in range(9):
                    s = j / 8 * 2 - 1
                    tail = (0.24 * abs(s) if i == 12 else 0)
                    zz = z + h - 0.12 - (1.1 * t * (0.5 + 0.5 * k)) - tail * 0.7 + (1 - k) * 0.12
                    yy = y - 0.07 + lift - 0.05 * math.sin(t * 5 + s * 1.5) * t
                    row.append(bm.verts.new((x + s * 0.34 * k, yy, zz)))
                rows.append(row)
            for r1, r2 in zip(rows, rows[1:]):
                for j in range(8):
                    bm.faces.new((r1[j], r2[j], r2[j + 1], r1[j + 1]))
            mi.obj('banner', bm, m)
        prism(topaz, (x, y - 0.16, z + h - 0.78), 0.3, 0.09, tip=0.5)

    for px, py in ((164, 330), (616, 330), (164, 890), (616, 890)):
        banner(px, py)
    small_chest(92, 600, 1.35, 0.35, wood, brass, emerald)
    small_chest(696, 636, 1.35, -0.35, wood, brass, emerald)
    small_chest(690, 166, 0.95, -0.3, wood, brass, emerald)
    rs = random.Random(4)
    for cx, cy, n_, sp in ((60, 668, 36, 0.22), (660, 716, 40, 0.24), (150, 690, 12, 0.14), (624, 206, 14, 0.13)):
        x, y, z = at(cx, cy)
        for i in range(n_):
            dx, dy_ = rs.gauss(0, sp), rs.gauss(0, sp * 0.8)
            o = cyl(brass, (0, 0, -0.018), 0.095, 0.095, 0.036, 20, bevel=0.008)
            o.location = (x + dx, y + dy_, z + 0.03 + max(0, 0.3 - math.hypot(dx, dy_)) * rs.random())
            o.rotation_euler = (rs.uniform(-0.45, 0.45), rs.uniform(-0.45, 0.45), 0)

    def topiary(px, py, k=1.0):
        x, y, z = at(px, py)
        lathe(marble, (x, y, z), [(0.2 * k, 0), (0.17 * k, 0.05), (0.27 * k, 0.24 * k), (0.31 * k, 0.32 * k), (0.31 * k, 0.37 * k)], 32)
        torus(brass, (x, y, z + 0.34 * k), 0.3 * k, 0.035 * k)
        mi.leafy(leaves, (x, y, z + 0.62 * k), 0.34 * k, 5)
        mi.leafy(leaves, (x, y, z + 1.03 * k), 0.22 * k, 9)

    topiary(180, 480)
    topiary(600, 480)
    topiary(40, 170, 0.9)
    topiary(180, 780, 0.85)
    topiary(740, 790, 0.95)
    topiary(600, 1000, 0.7)
    topiary(180, 1000, 0.7)
    cluster(emerald, at(36, 470, -0.03), 0.7, 71, 5)
    cluster(topaz, at(742, 490, -0.03), 0.7, 72, 5)


def crater():
    stage(sun=3.0, fill=0.55)
    tint_sky('#8FA8E8', 0.5)
    g = Ground(seed=78, bank=0.1, lump=0.18)
    g.base('#1C2A5C', '#263A78', '#3A5298', '#1E2E62', 79)
    # long glassy furrows, all ploughed from the same side of the sky
    rs = random.Random(6)
    for x0, y0, l, w in ((-3.2, 3.4, 1.5, 0.2), (3.1, 1.4, 1.7, 0.24), (-3.0, -1.4, 1.5, 0.2), (3.3, -4.3, 1.3, 0.2), (3.4, 4.6, 1.1, 0.15),
                         (-3.5, -4.6, 1.0, 0.15)):
        dx, dy_ = math.cos(0.95), math.sin(0.95)
        t = np.clip((g.X - x0) * dx + (g.Y - y0) * dy_, -l / 2, l / 2)
        d = np.hypot(g.X - x0 - t * dx, g.Y - y0 - t * dy_)
        k = w * (0.65 + 0.5 * (0.5 - t / l))
        f = 1 - smooth(k * 0.6, k, d)
        keep = 1 - g.path
        g.Z += (0.12 * np.exp(-((d - k * 1.15) / 0.07) ** 2) - 0.16 * f) * keep
        g.paint(np.exp(-((d - k * 1.15) / 0.08) ** 2) * 0.6 * keep, '#5E78BE')
        g.paint(f * keep, '#1C8FC8', rough=0.08, glow=('#1486D0', 0.35))
        g.paint((1 - smooth(k * 0.15, k * 0.5, d)) * keep, '#7CE8F4', rough=0.08, glow=('#40C8F0', 0.35))
    for px, py, r in ((110, 610, 0.62), (690, 640, 0.75), (60, 200, 0.55), (150, 860, 0.34), (720, 240, 0.36)):
        x, y = (px - 390) / 100, (550 - py) / 100 / SIN
        d = np.hypot(g.X - x, g.Y - y) + 0.1 * r * (fbm(g.X, g.Y, 0.5, 4) - 0.5)
        g.Z += 0.17 * r / 0.6 * np.exp(-((d - r) / (0.16 * r + 0.04)) ** 2) - 0.24 * (1 - smooth(r * 0.5, r, d))
        g.paint(np.exp(-((d - r) / (0.2 * r)) ** 2) * 0.55, '#6D86CC')
        g.paint((1 - smooth(r * 0.6, r * 0.9, d)) * 0.7, '#16224E')
    g.build()
    dust = mat('dust', ['#33467E', '#4C64A4', '#7088C6'], 2, 0.6, 0.2)
    meteor = mi.cracked('meteor', '#2A2F5A', '#9FF6FF', 2.4, 1.7, 0.08)
    for node in meteor.node_tree.nodes:
        if node.type == 'VALTORGB' and len(node.color_ramp.elements) == 3:
            for e, c in zip(node.color_ramp.elements, ('#1A66C8', '#2FC4F0', '#C8FBFF')):
                e.color = rig.linear(c)
    brass = rig.gold('brass', '#EBAA38', 0.22)
    dark = rig.material('dark', '#3A3340', metal=1.0, rough=0.35)
    wood = mat('wood', ['#5C2F17', '#9C5A2A'], 3, 0.45, 0.15, stretch=(4, 4, 1))
    glass = rig.material('glass', '#8FE8FF', rough=0.05, metal=0.3, coat=1.0, emit='#48C4F0', emit_strength=0.5)
    cyan, rose = rig.gem('cyan', '#26D2F0', 0.35), rig.gem('rose', '#F05AA8', 0.3)

    def telescope(px, py, k, turn):
        x, y, z = at(px, py)
        before = set(bpy.data.objects)
        for i in range(3):
            a = i / 3 * TAU + 0.4
            rod(wood, (0, 0, 0.85), (math.cos(a) * 0.46, math.sin(a) * 0.46, 0), 0.05, 0.04)
            ball(brass, (math.cos(a) * 0.46, math.sin(a) * 0.46, 0.03), 0.055)
        cyl(brass, (0, 0, 0.8), 0.13, 0.1, 0.16, 20)
        d = Vector((0.62, -0.42, 0.62)).normalized()
        c = Vector((0, 0, 1.08))
        p = lambda t: c + d * t  # noqa: E731
        rod(dark, p(-0.62), p(0.3), 0.13, 0.17, 28)
        rod(brass, p(-0.9), p(-0.5), 0.085, 0.1, 24)
        rod(brass, p(-0.98), p(-0.9), 0.12, 0.1, 24)
        rod(brass, p(-0.12), p(0.02), 0.175, 0.18, 28)
        rod(dark, p(0.28), p(0.78), 0.21, 0.23, 28)
        rod(brass, p(0.24), p(0.34), 0.225, 0.235, 28)
        rod(brass, p(0.72), p(0.84), 0.26, 0.26, 28)
        rod(glass, p(0.83), p(0.86), 0.21, 0.2, 28)
        bpy.context.view_layer.update()
        for o in set(bpy.data.objects) - before:
            o.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(k, 4) @ o.matrix_world

    telescope(90, 450, 1.25, 0.0)
    telescope(694, 900, 1.25, -1.2)
    telescope(664, 372, 0.85, -1.5)
    for i, (px, py, r) in enumerate([(110, 612, 0.4), (688, 640, 0.5), (60, 206, 0.34), (720, 242, 0.2), (152, 866, 0.18)]):
        rock(meteor, at(px, py, r * 0.55), r, 77 + i, (1, 1, 0.95), 0.24, 5)
    for i, (px, py, s, m) in enumerate([(34, 330, 0.9, cyan), (740, 470, 0.95, cyan), (160, 700, 0.6, rose), (40, 780, 0.85, cyan),
                                        (612, 780, 0.6, rose), (170, 300, 0.45, cyan), (640, 170, 0.5, cyan), (120, 960, 0.55, rose),
                                        (612, 520, 0.4, cyan)]):
        cluster(m, at(px, py, -0.03), s, 81 + i, 5)
    pebbles(dust, [(184, 540, 0.15), (30, 560, 0.3), (180, 420, 0.12), (600, 420, 0.18), (742, 380, 0.3), (760, 780, 0.32), (606, 900, 0.14),
                   (184, 780, 0.16), (20, 900, 0.36), (180, 160, 0.17), (610, 990, 0.16), (752, 1000, 0.25)], 70)


def lagoon():
    stage(sun=2.9, fill=0.55)
    tint_sky('#C6EAE6', 0.6)
    g = Ground(seed=89, bank=0.1, lump=0.2)
    g.base('#58A79C', '#78BCA8', '#A8CFB0', '#5DA69C', 90)
    # wide ripples in the sand
    wave = np.sin(g.Y * TAU * 12 / PERIOD + 1.1 * np.sin(g.X * 1.4) + 3.0 * fbm(g.X, g.Y, 1.8, 31))
    g.paint(smooth(0.55, 0.95, wave) * (1 - g.path) * 0.32, '#C6DEBE')
    g.Z += 0.02 * wave * (1 - g.path)
    g.build()
    stone = mat('stone', ['#4F8D8C', '#76AFA6', '#A6CFBC'], 2, 0.6, 0.2)
    pink = mat('pink', ['#D9405A', '#F0686C'], 3, 0.4, 0.1, coat=0.3)
    rose = mat('rose', ['#FF9C8C', '#FFC8B6'], 3, 0.4, 0.05, coat=0.3)
    sun = mat('sunny', ['#EE8A30', '#F8B450'], 3, 0.4, 0.1, coat=0.3)
    cream = mat('cream', ['#F0D8B0', '#FFF0D4'], 3, 0.4, 0.05, coat=0.3)
    lilac = mat('brain', ['#C24C9A', '#EE86BE'], 3, 0.5, 0.1)
    kelp = mat('kelp', ['#2B8A56', '#5CB860'], 4, 0.6, 0.1)
    wood = mat('wood', ['#6B4128', '#9A6A42'], 3, 0.65, 0.2, stretch=(1, 4, 4))
    pale = mat('pale', ['#8E6440', '#BD8E5E'], 3, 0.65, 0.2, stretch=(1, 4, 4))
    brass = rig.gold('brass', '#E8AC3C', 0.25)
    teal = rig.gem('teal', '#12CFC8', 0.25)

    def tree(m, tip, px, py, h, seed, depth=4, thick=0.1):
        rs = random.Random(seed)

        def go(p, a, l, r, k):
            q = p + Vector((math.sin(a) * l, rs.uniform(-0.25, 0.12) * l, math.cos(a) * l))
            mm = m if k > 1 else tip
            rod(mm, p, q, r, r * 0.86, 12)
            ball(mm, q, r * (0.87 if k > 1 else 1.08))
            if k > 1:
                for d in (-1, 1):
                    go(q, a + d * rs.uniform(0.32, 0.62), l * rs.uniform(0.72, 0.88), r * 0.82, k - 1)
        go(Vector(at(px, py, -0.04)), 0.0, h * 0.34, h * thick, depth)

    for i, a in enumerate([(pink, rose, 66, 330, 1.75), (sun, cream, 724, 330, 1.6), (pink, rose, 640, 700, 1.0), (sun, cream, 152, 420, 0.95),
                           (sun, cream, 48, 930, 1.4), (pink, rose, 742, 960, 1.35), (pink, rose, 166, 200, 0.8)]):
        tree(*a, 4 + i * 3)

    def brain(px, py, r, m, seed):
        x, y, z = at(px, py, -0.03)
        o = ball(m, (0, 0, 0), r, (1.1, 1, 0.8), 6)
        for v in o.data.vertices:
            d = v.co.normalized()
            v.co *= 1 + 0.09 * math.sin(26 * mi.noise.noise(d * 1.7 + Vector((seed, 0, 0))) + 5 * d.x)
        o.location = (x, y, z + r * 0.35)

    brain(166, 500, 0.32, lilac, 3)
    brain(614, 430, 0.36, lilac, 8)
    brain(28, 480, 0.5, sun, 5)
    brain(676, 760, 0.3, sun, 7)

    def shell(px, py, r, m, turn, tilt=0.75):
        """A scallop: ribs fanned from the hinge."""
        x, y, z = at(px, py)
        bm = bmesh.new()
        cols, rows = 40, 10
        grid = []
        for j in range(rows + 1):
            t = j / rows
            row = []
            for i in range(cols + 1):
                a = (i / cols - 0.5) * 2.5
                rr = r * t * (1 + 0.05 * math.cos(i / cols * TAU * 9))
                hump = 0.42 * r * math.sin(min(1, t * 1.02) * math.pi * 0.82) * math.cos(a * 0.55) + 0.05 * r * t * math.cos(i / cols * TAU * 9)
                row.append(bm.verts.new((math.sin(a) * rr, math.cos(a) * rr, hump)))
            grid.append(row)
        for j in range(rows):
            for i in range(cols):
                bm.faces.new((grid[j][i], grid[j + 1][i], grid[j + 1][i + 1], grid[j][i + 1]))
        o = mi.obj('shell', bm, m)
        o.matrix_world = Matrix.Translation((x, y, z + 0.04)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X')
        ball(m, (x, y, z + 0.05), r * 0.17)

    shell(180, 760, 0.42, cream, 0.3)
    shell(604, 590, 0.4, rose, -0.4)
    shell(616, 900, 0.34, cream, 0.2)
    shell(120, 566, 0.3, rose, 0.5)
    shell(612, 190, 0.36, cream, -0.2)

    def starfish(px, py, r, m, turn):
        x, y, z = at(px, py)
        for i in range(5):
            a = i / 5 * TAU + turn
            rod(m, (x, y, z + 0.05), (x + math.cos(a) * r, y + math.sin(a) * r, z + 0.03), r * 0.3, r * 0.12, 12)
            ball(m, (x + math.cos(a) * r, y + math.sin(a) * r, z + 0.03), r * 0.12)
            for t in (0.3, 0.6):
                ball(cream, (x + math.cos(a) * r * t, y + math.sin(a) * r * t, z + 0.05 + r * (0.3 - 0.18 * t)), r * 0.06, sub=2)
        ball(m, (x, y, z + 0.05), r * 0.34)

    starfish(148, 640, 0.27, sun, 0.3)
    starfish(604, 510, 0.22, pink, 0.9)
    starfish(700, 830, 0.3, sun, 0.1)
    # the sunken boat lies on its side at the right, a coral growing through its planks
    x, y, z = at(706, 570)
    before = set(bpy.data.objects)
    L, n = 1.35, 26

    def hull(t, a, k=1.0):
        w = 0.62 * (1 - abs(t) ** 2.4) ** 0.8 * k + 0.015
        d = 0.56 * (1 - 0.35 * abs(t) ** 3) * k
        return Vector((t * L, math.sin(a) * w, -math.cos(a) * d + 0.2 * t * t))

    rows = 7
    for r_ in range(rows):
        for gap in (0, 1):
            t0, t1 = ((-0.98, 0.98) if gap == 0 else (0, 0))
            if t1 == t0:
                continue
            a0 = -1.5 + 3.0 * r_ / rows
            a1 = a0 + 3.0 / rows * 0.97
            bm = bmesh.new()
            hole = (0.12, 0.62) if r_ == 1 else ((-0.6, -0.25) if r_ == 5 else None)
            faces = []
            for i in range(n + 1):
                t = t0 + (t1 - t0) * i / n
                faces.append([bm.verts.new(hull(t, a, k)) for a, k in ((a0, 1.0), (a1, 1.0), (a1, 0.93), (a0, 0.93))])
            for i in range(n):
                t = t0 + (t1 - t0) * (i + 0.5) / n
                if hole and hole[0] < t < hole[1]:
                    continue
                for j in range(4):
                    k = (j + 1) % 4
                    bm.faces.new((faces[i][j], faces[i + 1][j], faces[i + 1][k], faces[i][k]))
            mi.obj('plank', bm, wood if r_ % 2 else pale, smooth=False)
    for s in (-1, 1):
        pts = [hull(-0.98 + 1.96 * i / 16, s * 1.52, 1.02) for i in range(17)]
        for p, q in zip(pts, pts[1:]):
            rod(brass, p, q, 0.04)
    for t in (-0.45, 0.1, 0.55):
        w = hull(t, 1.4).y
        block(pale, (t * L, 0, -0.1 + 0.2 * t * t), (0.2, w * 2, 0.06), bevel=0.02)
    for t in (-0.7, -0.35, 0, 0.35, 0.7):
        pts = [hull(t, -1.45 + 2.9 * i / 8, 0.92) for i in range(9)]
        for p, q in zip(pts, pts[1:]):
            rod(wood, p, q, 0.035)
    bpy.context.view_layer.update()
    for o in set(bpy.data.objects) - before:
        o.matrix_world = (Matrix.Translation((x - 0.05, y, z + 0.36)) @ Matrix.Rotation(1.0, 4, 'Z') @ Matrix.Scale(0.85, 4) @ Matrix.Rotation(0.5, 4, 'X')
                          @ Matrix.Rotation(0.16, 4, 'Y') @ o.matrix_world)
    for i, (px, py, h) in enumerate([(20, 640, 1.2), (120, 330, 0.9), (764, 700, 1.2), (180, 900, 0.8), (600, 320, 0.7), (640, 960, 0.8),
                                     (90, 760, 1.0), (700, 200, 0.9)]):
        blade_tuft(kelp, px, py, h, 30 + i, 9, 0.35, 0.055)
    for i, (px, py, r) in enumerate([(30, 230, 0.42), (756, 240, 0.4), (10, 800, 0.5), (184, 600, 0.14), (596, 660, 0.14), (770, 860, 0.4), (170, 980, 0.18),
                                     (598, 270, 0.13), (184, 340, 0.13)]):
        rock(stone, at(px, py, r * 0.25), r, 50 + i, (1.1, 0.95, 0.8), 0.22)
    cluster(teal, at(110, 850, -0.03), 0.7, 31, 5)
    cluster(teal, at(650, 260, -0.03), 0.55, 32, 5)


def gate(quick, out):
    """A rope bridge from land to land. The empty sign faces the player and is centred at (390, 74), 300x76 px."""
    w, h = 780, 220
    stage(w, h, sun=3.3)

    def g(px, py, z=0.0):
        return Vector(((px - w / 2) / 100, (h / 2 - py) / 100 / SIN, z))

    wood = mat('wood', ['#7A431F', '#A8662F', '#C98A48'], 2.4, 0.5, 0.2, stretch=(1, 4, 4))
    pole = mat('pole', ['#5C2F17', '#8E5028', '#B8763C'], 2.4, 0.5, 0.2, stretch=(4, 4, 1))
    board = mat('board', ['#9C5A2A', '#B87438', '#CE8E4C'], 1.8, 0.42, 0.12, stretch=(0.7, 4, 4), coat=0.4)
    hemp = mat('hemp', ['#C09050', '#E8C888'], 9, 0.8, 0.2)
    brass = rig.gold('brass', '#F0B436', 0.24)
    ruby = rig.gem('teal', '#12C8B0', 0.25)
    n = 9
    for i in range(n):
        t = i / (n - 1)
        py = 24 + 172 * t
        sag = -0.22 * 4 * t * (1 - t)
        block(wood, g(390 + (3 if i % 2 else -3), py, sag), (2.0, 0.235, 0.09), 0.012 * (1 if i % 3 else -2), bevel=0.03)
        for s in (-1, 1):
            ball(brass, g(390 + s * 86, py, sag + 0.05), 0.03, sub=2)
    for s in (-1, 1):
        ends = []
        for py in (72, 194):
            p = g(390 + s * 112, py, -0.12)
            cyl(pole, p, 0.085, 0.07, 0.86, 14, 0.02)
            ball(brass, p + Vector((0, 0, 0.88)), 0.085)
            ends.append(p + Vector((0, 0, 0.72)))
        rope(hemp, *ends, 0.16, 0.036, 12)
        rope(hemp, ends[0] - Vector((0, 0, 0.55)), ends[1] - Vector((0, 0, 0.55)), 0.2, 0.03, 12)
        for k in range(1, 7):
            t = k / 7
            q = ends[0].lerp(ends[1], t)
            rod(hemp, q - Vector((0, 0, 0.16 * 4 * t * (1 - t))), q - Vector((0, 0, 0.55 + 0.2 * 4 * t * (1 - t))), 0.018, seg=6)
    for s in (-1, 1):
        p = g(390 + s * 186, 192, -0.1)
        cyl(pole, p, 0.17, 0.13, 1.78, 18, 0.03)
        for z in (0.1, 1.56):
            cyl(brass, p + Vector((0, 0, z)), 0.18 - z * 0.012, 0.18 - z * 0.014, 0.1, 24, 0.02)
        ball(brass, p + Vector((0, 0, 1.86)), 0.15)
        rock(mat('foot', ['#7A6A62', '#A8968A'], 2, 0.7, 0.2), p + Vector((s * 0.16, -0.02, 0.04)), 0.2, 5 + s, (1, 0.8, 0.7), 0.2, 3)
        rope(hemp, p + Vector((0, 0, 1.2)), g(390 + s * 372, 150, 0.42), 0.22, 0.036, 12)
        rope(hemp, p + Vector((0, 0, 0.7)), g(390 + s * 372, 150, 0.16), 0.16, 0.03, 12)
        q = g(390 + s * 366, 150, -0.1)
        cyl(pole, q, 0.09, 0.075, 0.7, 14, 0.02)
        ball(brass, q + Vector((0, 0, 0.72)), 0.08)
    c = g(390, 74, 0.0) + Vector((0, -COS, SIN)) * 3.0  # lifted towards the camera, in front of everything
    face = Matrix.Translation(c) @ Matrix.Rotation(-math.radians(TILT), 4, 'X')
    before = set(bpy.data.objects)

    def plate(m, sx, sz, y, depth, bev):
        pts = []
        for i in range(48):
            a = (i + 0.5) / 48 * TAU
            ca, sa = math.cos(a), math.sin(a)
            pts.append((math.copysign(abs(ca) ** 0.32, ca) * sx, math.copysign(abs(sa) ** 0.32, sa) * sz))
        bm = bmesh.new()
        f = [bm.verts.new((x, y, z)) for x, z in pts]
        b = [bm.verts.new((x, y + depth, z)) for x, z in pts]
        bm.faces.new(f)
        bm.faces.new(b[::-1])
        for i in range(48):
            j = (i + 1) % 48
            bm.faces.new((f[j], f[i], b[i], b[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        mi.obj('plate', bm, m, bevel=bev)

    plate(brass, 1.58, 0.44, 0.0, 0.1, 0.03)
    plate(pole, 1.5, 0.37, -0.05, 0.1, 0.03)
    plate(board, 1.44, 0.315, -0.07, 0.1, 0.02)
    for s in (-1, 1):
        ball(brass, (s * 1.62, -0.03, 0), 0.14)
        ball(ruby, (s * 1.62, -0.12, 0), 0.085, sub=1)
        rod(hemp, (s * 1.62, 0.02, 0), (s * 1.86, 0.05, -0.24), 0.045)
    bpy.context.view_layer.update()
    for o in set(bpy.data.objects) - before:
        o.matrix_world = face @ o.matrix_world
    img = take(w, h, 32, quick)
    save(outlined(img, 2.6 if not quick else 1.3), 'land/gate', 40, out)


def outlined(img, px):
    k = max(3, int(px * 2) | 1)
    grown = img.getchannel('A').filter(ImageFilter.MaxFilter(k)).filter(ImageFilter.GaussianBlur(0.7)).point(lambda v: int(v * 0.9))
    base = Image.new('RGBA', img.size, (*rig.INK, 0))
    base.putalpha(grown)
    base.alpha_composite(img)
    return base


def peak(quick, out):
    """The top of the mountain: the Great Geode, half open, with light inside."""
    global GROUND
    w, h, tilt = 780, 700, 30.0
    scene = stage(w, h, sun=3.2, fill=0.5)
    t = math.radians(tilt)
    aim = Vector((0, 0.3, 2.98))
    scene.camera.data.ortho_scale = 8.5  # room for the sky above the geode
    scene.camera.location = aim + Vector((0, -math.cos(t), math.sin(t))) * 40
    scene.camera.rotation_euler = (math.radians(90) - t, 0, 0)
    tint_sky('#E8D8C8', 0.3)
    xs, ys = np.arange(-4.9, 4.91, 0.035), np.arange(-7.5, 5.0, 0.035)
    X, Y = np.meshgrid(xs, ys)
    f = lambda c, s, o=4: fbm(X, Y, c, s, o)  # noqa: E731

    def cone(cx, cy, z, slope):
        d = np.hypot(X - cx, Y - cy)
        crag = 1 - np.abs(f(1.3, int(cx * 10) + 70, 5) * 2 - 1) * 2.4
        return z - slope * d ** 0.92 + 1.15 * (crag - 0.62) * np.clip(d / 0.8, 0, 1)
    base = 2.0 - 0.5 * np.clip(np.hypot(X * 0.72, Y - 0.6) - 1.7, 0, 9) ** 1.05
    Z = base
    for c in ((-3.2, 1.9, 4.5, 1.5), (3.3, 1.7, 3.95, 1.45), (-1.9, 3.0, 4.0, 1.5), (2.0, 3.1, 4.4, 1.55), (-4.6, 0.2, 2.7, 1.2), (4.7, -0.2, 2.4, 1.2)):
        Z = np.maximum(Z, cone(*c))
    # terraces: worn steps instead of a smooth heap
    step = 0.42
    plain = Z
    q = Z / step + 0.8 * f(1.6, 9, 2)
    rise = q - np.floor(q)
    Z = (np.floor(q) + smooth(0.78, 1.0, rise)) * step * 0.9 + Z * 0.1
    high = smooth(2.0, 2.5, plain)
    Z = Z * (1 - high) + plain * high
    road = np.exp(-(np.abs(X - 0.18 * np.sin(Y * 1.3)) / 0.62) ** 6) * (1 - smooth(-1.0, -0.4, Y))
    gz, gx = np.gradient(Z, 0.035)
    flat = 1 / np.sqrt(1 + gx ** 2 + gz ** 2)
    rockc = lin('#5E4C50') * (1 - smooth(0.4, 0.62, f(1.2, 21)))[..., None] + lin('#87706A') * smooth(0.4, 0.62, f(1.2, 21))[..., None]
    low = (1 - smooth(2.05, 2.35, plain)) * (1 - smooth(0.0, 0.12, plain - base))
    grass = np.maximum(low, smooth(0.62, 0.72, flat) * (1 - smooth(2.4, 2.6, Z)) * (1 - smooth(0.0, 0.12, plain - base)))
    riser = low * smooth(0.74, 0.79, rise)  # two clean tones: green tops, warm stone fronts
    snow = smooth(3.0, 3.25, Z + 1.1 * (f(0.7, 33) - 0.5) + 0.5 * (flat - 0.5))
    col = rockc
    for m, c in ((grass, '#5BA96A'), (riser, '#B07C54'), (road, '#C9A268'), (snow, '#F2F6F8')):
        col = col * (1 - m[..., None]) + lin(c) * m[..., None]
    shape = types.SimpleNamespace(X=X, Y=Y, Z=Z, col=col, glow=np.zeros(X.shape + (3,)), rough=np.full(X.shape, 0.7))
    Ground.build(shape)

    stone = mat('shell', ['#5A3A2C', '#8A5C40', '#B4825A'], 1.8, 0.6, 0.35)
    gold = rig.gold('gold', '#FFC53F', 0.22)
    cream = rig.material('cream', '#FFF0D0', rough=0.3, coat=0.5)
    tealm = rig.material('tealm', '#12A090', rough=0.25, coat=0.6)
    inner = rig.material('inner', '#0A4A4E', rough=0.4, emit='#0C8F8A', emit_strength=0.2)
    gems = [rig.gem('a', '#FFB62E', 0.5), rig.gem('b', '#22D6C4', 0.45), rig.gem('c', '#3FB4FF', 0.45), rig.gem('d', '#FF5A7A', 0.4),
            rig.gem('e', '#FFD25A', 0.45)]
    lining = [rig.gem('l%d' % i, c, g_) for i, (c, g_) in enumerate((('#0FA898', 0.3), ('#1FC4DC', 0.34), ('#6ADCF6', 0.4), ('#FFB62E', 0.4)))]
    rs = random.Random(12)
    R = 1.5

    def half(matrix, seed, heart):
        before = set(bpy.data.objects)
        bm = bmesh.new()
        n, k = 96, 28
        off = Vector((seed, 0, 0))

        def r_at(d):
            return R * (1 + 0.14 * mi.noise.fractal(d * 1.6 + off, 0.9, 2.0, 3)) if d.z < 0 else R * (1 + 0.14 * mi.noise.fractal(Vector((d.x, d.y, 0)).normalized() * 1.6 + off, 0.9, 2.0, 3))
        outer = []
        for j in range(k):
            b = math.pi / 2 * j / (k - 0.5)
            outer.append([bm.verts.new((d := Vector((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), -math.sin(b)))) * r_at(d))
                          for a in (i / n * TAU for i in range(n))])
        for r1, r2 in zip(outer, outer[1:]):
            for i in range(n):
                bm.faces.new((r1[i], r2[i], r2[(i + 1) % n], r1[(i + 1) % n]))
        bm.faces.new(outer[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        mi.obj('shell', bm, stone)
        # bands of agate round the mouth
        for m, k0, k1, z0, z1 in ((stone, 1.0, 0.95, 0, 0.03), (gold, 0.95, 0.9, 0.03, 0.05), (cream, 0.9, 0.84, 0.05, 0.03), (tealm, 0.84, 0.78, 0.03, -0.02),
                                  (inner, 0.78, 0.0, -0.02, -0.7)):
            bm = bmesh.new()
            rows = []
            many = 1 if k1 > 0 else 10
            for s in range(many + 1):
                u = s / many
                kk = k0 + (k1 - k0) * u if many == 1 else k0 * math.cos(u * math.pi / 2)
                z = z0 + (z1 - z0) * (u if many == 1 else math.sin(u * math.pi / 2))
                rows.append([bm.verts.new((math.cos(a) * r_at(Vector((math.cos(a), math.sin(a), 0))) * kk + 0.0,
                                           math.sin(a) * r_at(Vector((math.cos(a), math.sin(a), 0))) * kk, z * R)) for a in (i / n * TAU for i in range(n))])
            for r1, r2 in zip(rows, rows[1:]):
                for i in range(n):
                    bm.faces.new((r1[i], r1[(i + 1) % n], r2[(i + 1) % n], r2[i]))
            mi.obj('band', bm, m)
        for i in range(230):
            a, b = rs.uniform(0, TAU), math.asin(rs.uniform(0.05, 0.99))
            d = Vector((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), -math.sin(b)))
            p = Vector((d.x * 0.78, d.y * 0.78, d.z * 0.68)) * R
            l = rs.uniform(0.42, 0.8)
            # deep teal at the rim, clear sky blue further in, a little gold between
            m = lining[3] if i % 11 == 0 else lining[0 if b < 0.35 else 1 if b < 0.8 else 2]
            o = prism(m, (0, 0, -0.08), l, l * 0.23, bevel=0.02)
            o.matrix_world = Matrix.Translation(p) @ (Vector((rs.uniform(-0.6, 0.6), rs.uniform(-0.6, 0.6), 0.75)) - d).to_track_quat('Z', 'Y').to_matrix().to_4x4()
        if heart:
            for i in range(9):
                a = i / 9 * TAU
                lean = 0 if i == 0 else 0.42
                l = 2.2 if i == 0 else rs.uniform(1.1, 1.6)
                o = prism(gems[4] if i % 2 == 0 else gems[0], (0, 0, 0), l, l * 0.17, (-math.sin(a) * lean, math.cos(a) * lean))
                o.location = (math.cos(a) * (0.0 if i == 0 else 0.26), math.sin(a) * (0.0 if i == 0 else 0.26), -0.6 * R)
        bpy.context.view_layer.update()
        for o in set(bpy.data.objects) - before:
            o.matrix_world = matrix @ o.matrix_world

    centre = Vector((0, -0.1, 2.62))
    half(Matrix.Translation(centre) @ Matrix.Rotation(math.radians(24), 4, 'X'), 3, True)
    half(Matrix.Translation(centre + Vector((0.0, 1.0, 1.98))) @ Matrix.Rotation(math.radians(106), 4, 'X') @ Matrix.Rotation(0.12, 4, 'Y'), 9, False)
    mi.light(centre + Vector((0, -0.2, 1.0)), '#FFD890', 60, 0.5)
    mi.light(centre + Vector((0, -1.2, 2.3)), '#FFE6B0', 50, 0.6)
    mi.light(centre + Vector((0, -2.6, -0.2)), '#FFB040', 30, 0.6)
    # steps up to it, and crystals that grew out of the summit
    pave = mat('pave', ['#B9925C', '#DDBB80'], 2, 0.6, 0.15)
    gy = lambda y: float(Z[int(round((y + 7.5) / 0.035)), int(round((0.18 * math.sin(y * 1.3) + 4.9) / 0.035))])  # noqa: E731
    for i in range(12):
        y = -1.75 - i * 0.36
        slab(pave, (0.18 * math.sin(y * 1.3), y, gy(y) - 0.04), 0.56, 0.17, 0.15, i, 0.06, 32, 0.03)
    for x, y, s, g_ in ((-2.35, -0.5, 1.0, 0), (2.35, -0.6, 0.9, 3), (-2.7, -1.8, 0.6, 2), (2.5, -2.0, 0.62, 1), (-1.5, -2.1, 0.5, 3), (1.5, -1.9, 0.45, 0)):
        z = float(Z[int(round((y + 7.5) / 0.035)), int(round((x + 4.9) / 0.035))])
        cluster(gems[g_], (x, y, z - 0.05), s, int(s * 100), 6)
    img = take(w, h, 32, quick)
    f_ = img.width / w
    # the light spills out over the rock
    a = img.getchannel('A')
    glow = Image.new('L', img.size)
    from PIL import ImageDraw
    cx, cy = 390 * f_, 350 * f_
    ImageDraw.Draw(glow).ellipse((cx - 150 * f_, cy - 100 * f_, cx + 150 * f_, cy + 85 * f_), fill=80)
    glow = glow.filter(ImageFilter.GaussianBlur(60 * f_))
    lit = ImageChops.screen(img.convert('RGB'), Image.composite(Image.new('RGB', img.size, (255, 196, 96)), Image.new('RGB', img.size), glow))
    done = sky(img.width, img.height, f_).convert('RGBA')
    lit.putalpha(a)
    done.alpha_composite(lit)
    # the foot stands in cloud, and only the cloud fades out
    bank = clouds(w, h, quick)
    done.alpha_composite(bank)
    save(melt_away(done, f_, 75, 30), 'land/peak', 74, out)


def melt_away(img, f_, soft, wave):
    """The lower edge fades out along a wandering line, never a ruler."""
    y, x = np.mgrid[0:img.height, 0:img.width] / f_
    t = x / 780 * TAU  # whole waves only: left and right end meet
    line = img.height / f_ - 3 - wave * (0.5 + 0.28 * np.sin(t * 3 + 1) + 0.22 * np.sin(t * 7 + 2.4))
    img.putalpha(Image.fromarray((np.asarray(img.getchannel('A')) * smooth(0, soft, line - y)).astype(np.uint8)))
    return img


def mist(quick, out):
    """The cloud that lies over the seam between two lands, under the bridge. Opaque over its middle."""
    img = clouds(780, 180, quick, 7.8, ((0.92, 0.3, 14, 1.8), (0.6, 0.36, 13, 0.9), (0.2, 0.42, 12, 0)), 1.0)
    save(melt_away(img, img.width / 780, 46, 22), 'land/mist', 20, out)


def sky(w, h, f_):
    """Gold at the horizon, soft blue above, a few long clouds and faint rays from the geode."""
    y, x = np.mgrid[0:h, 0:w] / f_
    t = smooth(0, 330, y)[..., None]
    col = srgb('#5FB2DE') * (1 - t) + srgb('#FFDFA0') * t
    cloud = 0
    for cx, cy, rx, ry in ((70, 62, 130, 17), (150, 44, 74, 17), (20, 84, 90, 12), (655, 40, 120, 15), (725, 26, 80, 17), (590, 58, 66, 9)):
        d = np.hypot((x - cx) / rx, (y - cy) / (ry * np.where(y > cy, 0.55, 1.25)))
        cloud = np.maximum(cloud, 1 - smooth(0.55, 1.05, d + 0.1 * np.sin(x / 13 + cx) + 0.06 * np.sin(x / 5.3)))
    a = np.arctan2(y - 240, x - 390)
    ray = smooth(0.35, 0.95, np.sin(a * 17 + 0.9) * 0.6 + np.sin(a * 29) * 0.4 + 0.25) * smooth(560, 120, np.hypot(x - 390, y - 240))
    col = col + (srgb('#FFF3CC') - col) * (0.34 * ray)[..., None]
    col = col + (srgb('#FFF8EA') - col) * (0.8 * cloud)[..., None]
    return Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8))


def srgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def clouds(w, h, quick, view=8.5, rows=((0.94, 0.4, 13, 1.8), (0.62, 0.46, 12, 0.9), (0.28, 0.52, 11, 0)), middle=0.5):
    """A bank of round clouds. rows = (height over the lower edge, size, how many, how far back);
    middle = how high it reaches in the middle: half at the summit, where the steps come out of it."""
    scene = rig.reset(view=view, tilt=0)
    for o in [o for o in scene.collection.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    scene.camera.location, scene.camera.rotation_euler = (0, -30, 0), (math.radians(90), 0, 0)
    scene.camera.data.clip_end = 100
    for way, color, energy in (((1.0, 0.9, -1.7), '#FFF0D6', 2.6), ((-1, 0.6, 0.6), '#B9D2FF', 0.7)):
        d = bpy.data.lights.new('sun', 'SUN')
        d.energy, d.color, d.angle = energy, rig.linear(color)[:3], math.radians(25)
        o = bpy.data.objects.new('sun', d)
        o.rotation_euler = Vector(way).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(o)
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6
    white = rig.material('cloud', '#FFFFFF', rough=1.0)
    rs = random.Random(5)
    foot = -h / w * view / 2
    for up, size, n, away in rows:
        bm = bmesh.new()  # one row is one skin, so the puffs melt into each other
        for i in range(n):
            x = -4.8 + 9.6 * (i + rs.uniform(0.25, 0.75)) / n
            side = middle + (1 - middle) * float(smooth(0.5, 2.8, abs(x)))
            r = size * rs.uniform(0.8, 1.25)
            z = foot + up * side + rs.uniform(-0.08, 0.1)
            puffs = [(x, z, r, 1.45)] + [(x + math.cos(t) * r * 1.15, z + math.sin(t) * r * 0.55, r * rs.uniform(0.42, 0.6), 1.1)
                                         for t in (rs.uniform(0.2, 0.9), rs.uniform(1.2, 1.9), rs.uniform(2.2, 2.9))]
            for px, pz, pr, wide in puffs:
                bmesh.ops.create_icosphere(bm, subdivisions=3, radius=pr, matrix=Matrix.Translation((px, away, pz)) @ Matrix.Diagonal((wide, 1, 0.8, 1)))
        o = mi.obj('bank', bm, white)
        o.modifiers.clear()
        melt = o.modifiers.new('melt', 'REMESH')
        melt.mode, melt.voxel_size, melt.use_smooth_shade = 'VOXEL', 0.035, True
        o.modifiers.new('soft', 'SMOOTH').iterations = 4
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.max_bounces = 4
    scene.render.threads = THREADS
    return take(w, h, 24, quick)


LANDS = [riverbank, cliffs, canyon, grotto, frozen, magma, vault, crater, lagoon]


def main():
    args = sys.argv[1:]
    out = None
    if '--out' in args:
        i = args.index('--out')
        out = args[i + 1]
        del args[i:i + 2]
    quick = '--quick' in args
    for a in [a for a in args if a != '--quick']:
        if a.isdigit():
            LANDS[int(a) - 1]()
            save(calm(take(W, H, 24, quick)), f'land/{a}_ground', 70, out)
        else:
            globals()[a](quick, out)


if __name__ == '__main__':
    main()
