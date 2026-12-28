"""The rock kit: stones as distance fields.

One block of stone per place is a function f(p): below zero inside, above zero outside. Everything the
game shows of it is cut from that same function: the whole rock, the cracked one, the floating plates of a
Mythic, the gold cast and the opened half. geodes.py holds the nine places; this file holds the tools.

World: x right, z up, the camera looks along +y from TILT degrees above. One unit is the rock's radius.
"""
import math
import os
import tempfile

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image, ImageFilter
from scipy import ndimage
from skimage import measure

import rig

TILT = math.radians(12.0)
VIEW = 2.6           # units across a picture
TOP = 1.55           # units above the rock's centre covered by it
FLOOR = 0.82         # the resting line, in units below the centre
UP = np.array([0.0, math.sin(TILT), math.cos(TILT)])      # screen-up in the world
TOCAM = np.array([0.0, -math.cos(TILT), math.sin(TILT)])
TAU = math.tau
SCRATCH = os.environ.get('GEAR_SCRATCH')                  # previews go here instead of src/assets


# ====================================================================== numbers
_perm = np.random.RandomState(7).permutation(256)
_PERM = np.concatenate([_perm, _perm, _perm])
_GRAD = np.array([(1, 1, 0), (-1, 1, 0), (1, -1, 0), (-1, -1, 0), (1, 0, 1), (-1, 0, 1), (1, 0, -1), (-1, 0, -1),
                  (0, 1, 1), (0, -1, 1), (0, 1, -1), (0, -1, -1), (1, 1, 0), (-1, 1, 0), (0, -1, 1), (0, -1, -1)],
                 np.float32)


def noise(p, freq=1.0, seed=0):
    q = p * freq + seed * 17.31
    i = np.floor(q).astype(np.int32)
    f = (q - i).astype(np.float32)
    i &= 255
    u = f * f * f * (f * (f * 6 - 15) + 10)
    out = np.zeros(len(p), np.float32)
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                g = _GRAD[_PERM[_PERM[_PERM[i[:, 0] + dx] + i[:, 1] + dy] + i[:, 2] + dz] & 15]
                v = g[:, 0] * (f[:, 0] - dx) + g[:, 1] * (f[:, 1] - dy) + g[:, 2] * (f[:, 2] - dz)
                w = (u[:, 0] if dx else 1 - u[:, 0]) * (u[:, 1] if dy else 1 - u[:, 1]) * (u[:, 2] if dz else 1 - u[:, 2])
                out += v * w
    return out


def fbm(p, freq=1.0, octaves=3, seed=0, gain=0.5):
    total, amp = 0, 1.0
    for o in range(octaves):
        total = total + amp * noise(p, freq * 2 ** o, seed + o * 3)
        amp *= gain
    return total


def cells(p, freq=1.0, seed=0, stretch=(1, 1, 1)):
    """Distance to the nearest and the second nearest seed, and a random 0..1 for the nearest."""
    q = p * np.array(stretch) * freq + seed * 9.7
    base = np.floor(q).astype(np.int64)
    f1, f2 = np.full(len(p), 9.0), np.full(len(p), 9.0)
    cid = np.zeros(len(p), np.int64)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = base + (dx, dy, dz)
                h = _PERM[_PERM[_PERM[c[:, 0] & 255] + (c[:, 1] & 255)] + (c[:, 2] & 255)]
                pt = c + np.stack([_PERM[h + 11], _PERM[h + 47], _PERM[h + 101]], 1) / 255.0
                d = np.sqrt(((q - pt) ** 2).sum(1))
                near = d < f1
                f2 = np.where(near, f1, np.minimum(f2, d))
                cid = np.where(near, h, cid)
                f1 = np.where(near, d, f1)
    return f1, f2, _PERM[cid + 191] / 255.0


def sides(p, freq, seed, left):
    """The cells again, dealt out to two sides by where their seeds lie: how much nearer the left ones are.
    Zero runs along the borders between the two groups."""
    q = p * freq + seed * 9.7
    base = np.floor(q).astype(np.int64)
    a, b = np.full(len(p), 9.0), np.full(len(p), 9.0)
    for dx in (-2, -1, 0, 1, 2):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = base + (dx, dy, dz)
                h = _PERM[_PERM[_PERM[c[:, 0] & 255] + (c[:, 1] & 255)] + (c[:, 2] & 255)]
                pt = c + np.stack([_PERM[h + 11], _PERM[h + 47], _PERM[h + 101]], 1) / 255.0
                d = np.sqrt(((q - pt) ** 2).sum(1))
                on = left((pt - seed * 9.7) / freq)
                a, b = np.where(on, np.minimum(a, d), a), np.where(on, b, np.minimum(b, d))
    return (a - b) / freq


def smooth(a, b, x):
    t = np.clip((np.asarray(x) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def norm(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def col(c):
    if not isinstance(c, str):
        return np.asarray(c, float)
    h = c.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def mix(a, b, t):
    t = np.asarray(t, float)
    return a * (1 - t[..., None]) + b * t[..., None] if t.ndim else a * (1 - t) + b * t


def lin(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def basis(axis):
    w = norm(axis)
    ref = np.array([0.0, 0.0, 1.0]) if abs(w[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
    u = norm(np.cross(ref, w))
    return u, np.cross(w, u), w


def rot(axis, angle):
    u, v, w = basis(axis)
    b = np.stack([u, v, w])
    c, s = math.cos(angle), math.sin(angle)
    return b.T @ np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.0]]) @ b


def fib(n, seed=0, jitter=0.0):
    """n directions spread evenly over the ball."""
    rs = np.random.RandomState(seed)
    i = np.arange(n) + 0.5
    z = 1 - 2 * i / n
    a = i * 2.399963 + seed
    d = np.stack([np.cos(a) * np.sqrt(1 - z * z), np.sin(a) * np.sqrt(1 - z * z), z], 1)
    return norm(d + rs.normal(size=d.shape) * jitter)


def ellipsoid(p, r, e=2.0):
    """A rounded block: e = 2 is an egg, more is boxier."""
    q = np.abs(p) / np.asarray(r)
    k = (q ** e).sum(1) ** (1 / e)
    return (k - 1) * min(r) * 0.95


def planes(p, normals, offsets, k):
    """The solid behind all these planes, its edges rounded by k."""
    d = p @ normals[0] - offsets[0]
    for n, h in zip(normals[1:], offsets[1:]):
        d = smax(d, p @ n - h, k)
    return d


# ====================================================================== from field to mesh
class Body:
    """A meshed field, with what the painter wants to know about each point of its skin."""

    def __init__(self, fn, h=0.0125, lo=(-1.2, -1.05, -1.0), hi=(1.2, 1.0, 1.2), soft=0.0):
        lo, hi = np.array(lo), np.array(hi)
        big = 4
        n = np.ceil((hi - lo) / (h * big)).astype(int) + 1
        axes = [lo[i] + np.arange(n[i]) * h * big for i in range(3)]
        g = np.stack(np.meshgrid(*axes, indexing='ij'), -1).reshape(-1, 3)
        coarse = fn(g).reshape(n).astype(np.float32)
        full = (n - 1) * big + 1
        grid = coarse
        for ax in range(3):  # straight-line upsampling, one axis at a time
            idx = np.arange(full[ax]) / big
            i0 = np.minimum(idx.astype(int), n[ax] - 2)
            t = (idx - i0).astype(np.float32).reshape([-1 if i == ax else 1 for i in range(3)])
            grid = np.take(grid, i0, ax) * (1 - t) + np.take(grid, i0 + 1, ax) * t
        near = np.argwhere(np.abs(grid) < 0.075)
        for part in np.array_split(near, max(1, len(near) // 400_000)):
            grid[part[:, 0], part[:, 1], part[:, 2]] = fn(lo + part * h)
        if soft:  # soft cells of blur round off what is finer than the grid, or a steep edge comes out as a saw
            grid = ndimage.gaussian_filter(grid, soft)
        self.fn, self.h, self.lo, self.grid = fn, h, lo, grid
        v, f, _, _ = measure.marching_cubes(grid, 0.0, spacing=(h, h, h), allow_degenerate=False)
        self.p = v + lo
        self.f = f
        calm = ndimage.gaussian_filter(grid, 0.9 + 0.7 * min(1, soft))
        look = lambda q: ndimage.map_coordinates(calm, ((q - lo) / h).T, order=1, mode='nearest')
        gr = np.stack([look(self.p + e) - look(self.p - e) for e in np.eye(3) * h * 1.5], 1)
        self.n = norm(gr)

    def at(self, p):
        return ndimage.map_coordinates(self.grid, ((p - self.lo) / self.h).T, order=1, mode='nearest')

    def edge(self, r):
        """Above zero on edges that stick out, below zero in grooves; about -1..1."""
        inner = (self.at(self.p - self.n * r) + r) / r
        outer = (r - self.at(self.p + self.n * r)) / r
        return np.clip(inner, 0, 1.2) - np.clip(outer, 0, 1.2)


def hit(fn, d, centre=(0, 0, 0), far=1.7):
    """Where the ray from outside towards the centre meets the stone."""
    d, centre = norm(d), np.asarray(centre, float)
    t = np.linspace(far, 0.0, 420)
    v = fn(centre + np.outer(t, d))
    i = int(np.argmax(v < 0))
    return centre + d * t[i]


class Paint:
    """Colour, roughness, metal and glow for each point (sRGB until upload)."""

    def __init__(self, n, color='#808080', rough=0.45, metal=0.0):
        self.col = np.tile(col(color), (n, 1))
        self.rough, self.metal, self.emit = np.full(n, rough), np.full(n, metal), np.zeros((n, 3))

    def put(self, m, color=None, rough=None, metal=None, emit=None, k=1.0):
        m = np.clip(m, 0, 1).astype(float)
        if color is not None:
            self.col = mix(self.col, col(color), m)
        if rough is not None:
            self.rough = self.rough * (1 - m) + rough * m
        if metal is not None:
            self.metal = self.metal * (1 - m) + metal * m
        if emit is not None:
            self.emit = np.maximum(self.emit, col(emit) * (m * k)[:, None])


# ====================================================================== Blender side
_mats = {}


def surface(grain=0.1, coat=0.3, glow=2.0, coat_rough=0.12, ao=True, bump=0.12):
    """One material for everything painted: the attributes carry the colours, this adds the finish."""
    key = (grain, coat, glow, coat_rough, ao, bump)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new('surf')
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    p = N['Principled BSDF']

    def attr(name):
        a = N.new('ShaderNodeAttribute')
        a.attribute_name = name
        return a.outputs['Color']

    coord = N.new('ShaderNodeTexCoord')
    fine = N.new('ShaderNodeTexNoise')
    fine.inputs['Scale'].default_value, fine.inputs['Detail'].default_value = 9.0, 2.0
    L.new(coord.outputs['Object'], fine.inputs['Vector'])
    fit = N.new('ShaderNodeMapRange')
    fit.inputs['From Min'].default_value, fit.inputs['From Max'].default_value = 0.35, 0.65
    fit.inputs['To Min'].default_value, fit.inputs['To Max'].default_value = 1 - grain, 1 + grain
    L.new(fine.outputs['Fac'], fit.inputs['Value'])
    shade = fit.outputs['Result']
    if ao:
        a = N.new('ShaderNodeAmbientOcclusion')
        a.samples, a.inputs['Distance'].default_value = 4, 0.2
        r = N.new('ShaderNodeMapRange')
        r.inputs['From Min'].default_value, r.inputs['From Max'].default_value = 0.1, 0.8
        r.inputs['To Min'].default_value, r.inputs['To Max'].default_value = 0.42, 1.0
        L.new(a.outputs['AO'], r.inputs['Value'])
        times = N.new('ShaderNodeMath')
        times.operation = 'MULTIPLY'
        L.new(shade, times.inputs[0]), L.new(r.outputs['Result'], times.inputs[1])
        shade = times.outputs[0]
    mult = N.new('ShaderNodeVectorMath')
    mult.operation = 'SCALE'
    L.new(attr('col'), mult.inputs[0]), L.new(shade, mult.inputs['Scale'])
    L.new(mult.outputs['Vector'], p.inputs['Base Color'])
    sep = N.new('ShaderNodeSeparateColor')
    L.new(attr('pbr'), sep.inputs[0])
    L.new(sep.outputs['Red'], p.inputs['Roughness']), L.new(sep.outputs['Green'], p.inputs['Metallic'])
    L.new(attr('emi'), p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = glow
    p.inputs['Coat Weight'].default_value, p.inputs['Coat Roughness'].default_value = coat, coat_rough
    if bump:
        b = N.new('ShaderNodeBump')
        b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = bump, 0.05
        L.new(fine.outputs['Fac'], b.inputs['Height'])
        L.new(b.outputs['Normal'], p.inputs['Normal'])
    _mats[key] = m
    return m


SHIFT = np.zeros(3)   # moves the block onto the resting line; every mesh gets it


def mesh(verts, faces, paint, mat, soft=True, normals=None):
    """normals: those of the field. The mesh's own ripple with its grid, and polished metal shows every ripple."""
    me = bpy.data.meshes.new('m')
    verts = np.asarray(verts, np.float32) + SHIFT.astype(np.float32)
    faces = np.asarray(faces, np.int32) if not isinstance(faces, list) else faces
    if isinstance(faces, np.ndarray):
        k = faces.shape[1]
        me.vertices.add(len(verts)), me.vertices.foreach_set('co', verts.ravel())
        me.loops.add(faces.size), me.loops.foreach_set('vertex_index', faces.ravel())
        me.polygons.add(len(faces)), me.polygons.foreach_set('loop_start', np.arange(len(faces)) * k)
        me.polygons.foreach_set('loop_total', np.full(len(faces), k))
    else:
        me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update(calc_edges=True)
    pbr = np.stack([paint.rough, paint.metal, np.zeros(len(verts))], 1)
    for key, data in (('col', lin(paint.col)), ('pbr', pbr), ('emi', lin(paint.emit))):
        a = me.attributes.new(key, 'FLOAT_COLOR', 'POINT')
        rgba = np.ones((len(verts), 4), np.float32)
        rgba[:, :3] = data
        a.data.foreach_set('color', rgba.ravel())
    me.polygons.foreach_set('use_smooth', np.full(len(me.polygons), soft))
    if normals is not None:
        me.normals_split_custom_set_from_vertices(np.asarray(normals, np.float32))
    me.materials.append(mat)
    obj = bpy.data.objects.new('m', me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def ball(centre, r, color, rough=0.3, metal=0.0, axis=(0, 0, 1), squash=1.0, emit=0.0, coat=0.6, lump=0.0, seed=1):
    lat, lon = 18, 28
    th, ph = np.linspace(0, math.pi, lat), np.linspace(0, TAU, lon, endpoint=False)
    d = np.stack([np.outer(np.sin(th), np.cos(ph)), np.outer(np.sin(th), np.sin(ph)), np.outer(np.cos(th), np.ones(lon))], -1).reshape(-1, 3)
    rr = r * (1 + lump * fbm(d, 1.8, 2, seed)) if lump else np.full(len(d), r)
    u, v, w = basis(axis)
    pts = (d[:, :1] * u + d[:, 1:2] * v + d[:, 2:] * w * squash) * rr[:, None] + np.asarray(centre)
    faces = [[i * lon + j, i * lon + (j + 1) % lon, (i + 1) * lon + (j + 1) % lon, (i + 1) * lon + j] for i in range(lat - 1) for j in range(lon)]
    paint = Paint(len(pts), color, rough, metal)
    paint.emit[:] = col(color) * emit
    return mesh(pts, np.array(faces)[:, ::-1], paint, surface(0.05, coat, bump=0.0))


def tube(points, radius, color, rough=0.2, metal=0.0, sides=12, emit=0.0, coat=0.5, tip=None):
    """A round rod along points. radius: a number or a function of 0..1. tip: colour at its far end."""
    pts = np.asarray(points, float)
    n = len(pts)
    t = np.linspace(0, 1, n)
    r = np.array([radius(x) for x in t]) if callable(radius) else np.full(n, radius)
    ref = None
    verts = []
    for i in range(n):
        w = norm(pts[min(n - 1, i + 1)] - pts[max(0, i - 1)])
        ref = basis(w)[0] if ref is None else norm(ref - w * (ref @ w))
        v = np.cross(w, ref)
        a = np.arange(sides) * TAU / sides
        verts.append(pts[i] + (np.outer(np.cos(a), ref) + np.outer(np.sin(a), v)) * r[i])
    verts = np.concatenate(verts + [pts[:1], pts[-1:]])
    faces = [[i * sides + s, i * sides + (s + 1) % sides, (i + 1) * sides + (s + 1) % sides, (i + 1) * sides + s] for i in range(n - 1) for s in range(sides)]
    faces += [[n * sides, (s + 1) % sides, s] for s in range(sides)]
    faces += [[n * sides + 1, (n - 1) * sides + s, (n - 1) * sides + (s + 1) % sides] for s in range(sides)]
    paint = Paint(len(verts), color, rough, metal)
    if tip is not None:
        k = np.concatenate([np.repeat(t, sides), [0, 1]])
        paint.put(smooth(0.35, 1.0, k), tip)
    paint.emit = paint.col * emit
    return mesh(verts, faces, paint, surface(0.04, coat, bump=0.0))


class Crystals:
    """Cut points in one mesh. Each face has its own flat value, so a point reads as cut, not as a cone."""

    def __init__(self, seed=1):
        self.v, self.f, self.c, self.e, self.tips = [], [], [], [], []
        self.rs = np.random.RandomState(seed)

    def _face(self, pts, colors, emits):
        s = len(self.v)
        self.v += pts
        self.c += colors
        self.e += emits
        self.f.append(list(range(s, s + len(pts))))

    def add(self, at, axis, length, width, deep, pale, glow=0.2, sides=6, point=1.7, tip=True, flat=1.0, waist=0.86):
        """point: height of the pointed end in widths. flat < 1 makes a blade. waist < 1 narrows the foot."""
        u, v, w = basis(axis)
        rs = self.rs
        at = np.asarray(at, float)
        spin = rs.rand() * TAU
        cap = min(length * 0.6, width * point)
        ang = spin + (np.arange(sides) + rs.uniform(-0.12, 0.12, sides)) * TAU / sides
        rad = width * rs.uniform(0.86, 1.12, sides)
        side = (np.outer(np.cos(ang) * rad, u) + np.outer(np.sin(ang) * rad * flat, v))
        foot = at - w * 0.12 * length + side * waist
        neck = at + w * (length - cap) + side + np.outer(rs.uniform(-0.1, 0.1, sides) * cap, w)
        apex = at + w * length + u * width * rs.uniform(-0.25, 0.25)
        dc, pc = col(deep), col(pale)
        # the lamp stands at the upper left: a face looks lit or shaded by where it points, in three values
        for i in range(sides):
            j = (i + 1) % sides
            n = norm(np.cross(foot[j] - foot[i], neck[i] - foot[i]))
            lit = float(n @ norm((-0.62, -0.5, 0.6)))
            k = (1.28 if lit > 0.45 else 0.98 if lit > -0.05 else 0.66) * rs.uniform(0.94, 1.06)
            low, high = np.clip(dc * k, 0, 1), np.clip(mix(dc, pc, 0.42) * k, 0, 1)
            self._face([foot[i], foot[j], neck[j], neck[i]], [low, low, high, high], [dc * glow * 0.6] * 2 + [dc * glow] * 2)
            k2 = min(1.35, k * 1.18)
            a, b = np.clip(mix(dc, pc, 0.55) * k2, 0, 1), np.clip(mix(dc, pc, 0.9) * k2, 0, 1)
            self._face([neck[i], neck[j], apex], [a, a, b], [dc * glow] * 2 + [pc * glow * 0.7])
        if tip:
            self.tips.append(apex)

    def cluster(self, at, axis, length, width, deep, pale, n, glow=0.2, spread=0.7, **kw):
        u, v, w = basis(axis)
        self.add(at, w, length, width, deep, pale, glow, **kw)
        for i in range(n - 1):
            a = i * TAU / max(1, n - 1) + self.rs.rand() * 0.7
            s = u * math.cos(a) + v * math.sin(a)
            k = self.rs.uniform(0.38, 0.72)
            self.add(np.asarray(at) + s * width * 0.9, norm(w + s * spread * self.rs.uniform(0.6, 1.2)), length * k,
                     width * (0.42 + k * 0.45), deep, pale, glow, **{**kw, 'tip': False})

    def build(self, metal=0.25, rough=0.09, coat=0.8, glow=1.7):
        if not self.v:
            return None
        paint = Paint(len(self.v), '#000000', rough, metal)
        paint.col, paint.emit = np.array(self.c), np.array(self.e)
        obj = mesh(self.v, self.f, paint, surface(0.0, coat, glow, 0.04, ao=False, bump=0.0), soft=False)
        return obj


def project(p):
    """World points (before SHIFT) to picture units: x right, y down, origin at the rock's centre."""
    p = np.atleast_2d(p) + SHIFT
    return np.stack([p[:, 0], -(p @ UP)], 1)


def outline(pts2, count=56):
    ang = np.arctan2(pts2[:, 1], pts2[:, 0])
    best = np.zeros(count)
    np.maximum.at(best, ((ang + math.pi) / TAU * count).astype(int) % count, np.hypot(pts2[:, 0], pts2[:, 1]))
    a = (np.arange(count) + 0.5) / count * TAU - math.pi
    return np.stack([np.cos(a) * best, np.sin(a) * best], 1)


# ====================================================================== the photograph
def stage(size, samples=24, threads=2):
    global SHIFT
    _mats.clear()
    SHIFT = np.zeros(3)
    scene = rig.reset(view=VIEW, tilt=math.degrees(TILT))
    cam = scene.camera
    cam.location = Vector(cam.location) + Vector(UP) * (TOP - VIEW / 2)
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.threads = threads
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.max_bounces = 5
    return scene


def light_from(kind):
    """The room a stone is lit by, where the workshop's own does not suit it. Ice stands on snow: walnut and lamp
    light mirrored in it turn to brown patches. The iron from the sky keeps
    its midnight blue the same way. Gold wants a warm ceiling, or its top goes khaki."""
    sky = {'snow': ['#2C64B4', '#7CBEF2', '#3A78C4', '#8CC4F0', '#E4F4FF', '#FFF8EA', '#7FA8D8', '#E2F0FF', '#B4D8F4'],
           'night': ['#1E3158', '#4A78B4', '#2A4474', '#6A94C4', '#FFE6C0', '#FFF2D8', '#5E80AE', '#D2E4F6', '#A4C6E4'],
           'gold': ['#5A2408', '#F0A040', '#5E2A0C', '#B06A28', '#FFE6A8', '#FFFFFF', '#B06C2C', '#FFFAE6', '#FFD98C']}[kind]
    ramp = next(n for n in bpy.context.scene.world.node_tree.nodes if n.type == 'VALTORGB')
    for e, c in zip(ramp.color_ramp.elements, sky):
        e.color = (*lin(col(c)), 1)
    if kind != 'gold':
        for o in bpy.context.scene.collection.objects:
            if o.type == 'LIGHT' and o.location.z < 1.5:
                o.data.color = lin(col('#8CC8FF' if o.location.z < 0 else '#CFE6FF'))


def set_shift(v):
    global SHIFT
    SHIFT = np.asarray(v, float)


def _shot(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return Image.open(path).convert('RGBA')


def _emission_only():
    scene = bpy.context.scene
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0
    for o in scene.collection.objects:
        if o.type == 'LIGHT':
            o.hide_render = True
    for m in bpy.data.materials:
        p = m.node_tree.nodes.get('Principled BSDF') if m.use_nodes else None
        if not p:
            continue
        for key, val in (('Base Color', (0, 0, 0, 1)), ('Metallic', 0.0), ('Roughness', 1.0), ('Coat Weight', 0.0), ('Specular IOR Level', 0.0)):
            for link in list(p.inputs[key].links):
                m.node_tree.links.remove(link)
            p.inputs[key].default_value = val
    scene.cycles.samples, scene.cycles.use_denoising, scene.cycles.max_bounces = 4, False, 0


def photograph(name, bloom=0.0, quality=80, ink=4.0, rim=3.0, crop=None, keep=None, bright=1.0):
    """Render, add the warm edge, the ink line and the bloom of whatever glows, and save as geode/<name>.

    ink and rim are pixels in a 640 px picture. crop scales the saved picture down to that many pixels.
    """
    scene = bpy.context.scene
    size = scene.render.resolution_x
    s = size / 640
    with tempfile.TemporaryDirectory() as tmp:
        img = _shot(os.path.join(tmp, 'a.png'))
        glow = None
        if bloom > 0:
            _emission_only()
            glow = np.asarray(_shot(os.path.join(tmp, 'b.png'))).astype(float) / 255
    a = np.asarray(img).astype(float) / 255
    rgb, al = a[..., :3] * bright, a[..., 3]
    if rim:
        # the edge that looks to the lamp: inside the shape here, outside it a few pixels up and left
        d = rim * s
        moved = ndimage.shift(ndimage.gaussian_filter(al, 0.7 * s), (d * 0.8, d * 0.75), order=1)
        lit = np.clip(al - moved, 0, 1)[..., None] * 0.62
        rgb = 1 - (1 - np.clip(rgb, 0, 1)) * (1 - lit * col('#FFE2AE'))
    if ink:
        k = max(3, int(round(ink * s)) * 2 + 1)
        r = k // 2
        yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
        ring = ndimage.grey_dilation(al, footprint=xx * xx + yy * yy <= r * r + 0.5)
        ring = ndimage.gaussian_filter(ring, 0.6) * 0.9
        out = al + ring * (1 - al)
        rgb = (rgb * al[..., None] + np.array(rig.INK) / 255 * (ring * (1 - al))[..., None]) / np.maximum(out, 1e-4)[..., None]
        al = out
    if glow is not None:
        e = glow[..., :3] * glow[..., 3:]
        e = e * smooth(0.1, 0.6, e.max(2))[..., None]
        halo = sum(np.stack([ndimage.gaussian_filter(e[..., c], w * s) for c in range(3)], -1) * f for w, f in ((16, 1.2), (5, 0.5)))
        halo = np.clip(halo * bloom, 0, 1)
        pm = 1 - (1 - rgb * al[..., None]) * (1 - halo)
        out = np.clip(al + np.clip(halo.max(2) * 1.1, 0, 1) * (1 - al), 0, 1)
        rgb, al = pm / np.maximum(out, 1e-4)[..., None], out
    yy, xx = np.mgrid[0:size, 0:size]
    border = np.minimum(np.minimum(xx, size - 1 - xx), np.minimum(yy, size - 1 - yy)).astype(float)
    al = al * smooth(2, 12 * s, border)
    if keep is not None:
        al = al * keep
    rgb = np.clip(rgb, 0, 1)
    grey = (rgb @ np.array([0.3, 0.55, 0.15]))[..., None]
    rgb = np.clip(grey + (rgb - grey) * 1.12, 0, 1)
    rgb[al < 1 / 255] = 0
    pic = Image.fromarray((np.dstack([rgb, al]) * 255 + 0.5).astype(np.uint8), 'RGBA')
    if crop and crop != size:
        pic = pic.resize((crop, crop), Image.LANCZOS)
    folder = SCRATCH if SCRATCH else os.path.join(rig.ASSETS, 'geode')
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, name + '.webp')
    pic.save(path, 'WEBP', quality=quality, alpha_quality=80, method=6)
    print('wrote', path, os.path.getsize(path) // 1024, 'KB', flush=True)
    return pic
