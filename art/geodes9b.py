"""The rocks of places 6 to 9 for version 9: the blocks of art/geodes.py with real stone, real agate and real glass.

    python art/geodes9b.py 6 8                # everything of places 6 and 8
    python art/geodes9b.py 7:half 9:epic      # single pictures
    GEAR_SCRATCH=<folder> python art/geodes9b.py --quick 6:rare    # a small preview (--mid: a middling one)
    python art/geodes9b.py --join <file>      # merge: places 6 to 9 out of another branch's geodeMeta.ts

What is new: grain, pits and dust are worked out for each pixel, not for each corner of the mesh; the bands of the
agate come from a strip painted with hairlines; every crystal is a closed six-sided body of glass with bevelled
edges, coloured by how far the light runs through it, and a lamp stands in every hollow.
Shapes, places in the picture and src/render/geodeMeta.ts stay those of art/geodes.py. Afterwards:
python art/sprite_bounds.py and python3 tools/v8/rock-hearts.py.
"""
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import geodes as G  # noqa: E402
import geodes_lib as g  # noqa: E402
import geodes9_lib as m  # noqa: E402
import rig  # noqa: E402
from geodes_lib import TAU, Body, Paint, cells, col, fbm, fib, hit, lin, mix, noise, norm, planes, rot, smax, smin, smooth  # noqa: E402

THREADS = int(os.environ.get('ROCK_THREADS', '4'))
SIZE = 768
STEP = 0.0088


# ====================================================================== materials
class Web:
    """Shorthand for building shader nodes."""

    def __init__(self, name):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.N, self.L = self.m.node_tree.nodes, self.m.node_tree.links
        self.p = self.N['Principled BSDF']
        self.out = self.N['Material Output']
        self.where = self.N.new('ShaderNodeTexCoord').outputs['Object']

    def link(self, a, b):
        if isinstance(a, (int, float)):
            b.default_value = a
        elif isinstance(a, tuple):
            b.default_value = a
        else:
            self.L.new(a, b)

    def attr(self, name, out='Color'):
        a = self.N.new('ShaderNodeAttribute')
        a.attribute_name = name
        return a.outputs[out]

    def split(self, c):
        s = self.N.new('ShaderNodeSeparateColor')
        self.L.new(c, s.inputs[0])
        return s.outputs

    def math(self, op, a, b=0.0, c=0.0, clamp=False):
        n = self.N.new('ShaderNodeMath')
        n.operation, n.use_clamp = op, clamp
        for v, i in zip((a, b, c), n.inputs):
            self.link(v, i)
        return n.outputs[0]

    def fit(self, v, a, b, c=0.0, d=1.0):
        n = self.N.new('ShaderNodeMapRange')
        n.interpolation_type = 'SMOOTHSTEP'
        for key, x in zip(('Value', 'From Min', 'From Max', 'To Min', 'To Max'), (v, a, b, c, d)):
            self.link(x, n.inputs[key])
        return n.outputs['Result']

    def noise(self, scale, detail=3.0, rough=0.6, stretch=None, warp=0.0):
        n = self.N.new('ShaderNodeTexNoise')
        for key, x in (('Scale', scale), ('Detail', detail), ('Roughness', rough), ('Distortion', warp)):
            n.inputs[key].default_value = x
        w = self.where
        if stretch:
            s = self.N.new('ShaderNodeMapping')
            s.inputs['Scale'].default_value = stretch
            self.L.new(w, s.inputs['Vector'])
            w = s.outputs[0]
        self.L.new(w, n.inputs['Vector'])
        return n.outputs['Fac']

    def cells(self, scale, feature='F1'):
        n = self.N.new('ShaderNodeTexVoronoi')
        n.feature = feature
        n.inputs['Scale'].default_value = scale
        self.L.new(self.where, n.inputs['Vector'])
        return n.outputs['Distance'], self.split(n.outputs['Color'])[0] if feature == 'F1' else None

    def mix(self, t, a, b, mode='MIX'):
        n = self.N.new('ShaderNodeMix')
        n.data_type, n.blend_type = 'RGBA', mode
        self.link(t, n.inputs[0])
        for v, i in ((a, n.inputs[6]), (b, n.inputs[7])):
            self.link((*lin(col(v)), 1.0) if isinstance(v, str) else v, i)
        return n.outputs[2]

    def scale(self, c, k):
        n = self.N.new('ShaderNodeVectorMath')
        n.operation = 'SCALE'
        self.link(c, n.inputs[0]), self.link(k, n.inputs['Scale'])
        return n.outputs['Vector']

    def bump(self, height, strength, distance):
        n = self.N.new('ShaderNodeBump')
        n.inputs['Distance'].default_value = distance
        self.link(strength, n.inputs['Strength']), self.link(height, n.inputs['Height'])
        self.L.new(n.outputs['Normal'], self.p.inputs['Normal'])


# grain: how much the tone of the stone varies; fine: its sand; pit: (size, share of cells, depth); rise: height of the relief
STONE = {
    6: {'grain': 0.42, 'fine': 0.24, 'pit': (15.0, 0.16, 0.9), 'rise': 0.034, 'coat': 0.22, 'wet': 0.45, 'speck': None},
    7: {'grain': 0.12, 'fine': 0.05, 'pit': None, 'rise': 0.004, 'coat': 0.85, 'wet': 0.05, 'speck': None},
    8: {'grain': 0.22, 'fine': 0.12, 'pit': (13.0, 0.10, 0.5), 'rise': 0.011, 'coat': 0.40, 'wet': 0.20, 'speck': None},
    9: {'grain': 0.22, 'fine': 0.20, 'pit': (26.0, 0.34, 0.8), 'rise': 0.024, 'coat': 0.6, 'wet': 0.12, 'speck': None},
}


def strip(tier):
    """The agate of the place, from the rind (left) to the hollow (right): broad clear bands with sheaves of hairlines between."""
    rs = np.random.RandomState(tier * 7 + 2)
    n = 2048
    row = np.zeros((n, 3))
    pal = [lin(col(c)) for c in BANDS[tier]]
    dark, light = pal[0], pal[-1]
    at, i = 0.0, 0
    edges = []
    while at < 1:
        broad = i % 3 == 0
        if broad:
            w = rs.uniform(0.07, 0.13)
            c = pal[1 + (i // 3) % (len(pal) - 2)]
            edges.append((at, at + w, c, c * rs.uniform(0.45, 0.7)))
            at += w
        else:
            for _ in range(rs.randint(2, 4)):
                w = rs.uniform(0.007, 0.018)
                c = pal[rs.randint(0, len(pal))] if rs.rand() < 0.62 else light
                edges.append((at, at + w, c, c))
                at += w
        i += 1
    t = (np.arange(n) + 0.5) / n
    for a, b, c0, c1 in edges:
        m = (t >= a) & (t < b)
        k = ((t[m] - a) / (b - a))[:, None]
        row[m] = c0 * (1 - k) + c1 * k
    skin_ = smooth(0.055, 0.035, t)[:, None]
    row = row * (1 - skin_) + dark * 0.35 * skin_
    white = smooth(0.86, 0.90, t)[:, None]          # the last band before the hollow is always milk quartz
    row = row * (1 - white) + (light * 0.5 + 0.5) * white
    img = bpy.data.images.new(f'agate{tier}', n, 2, float_buffer=True, is_data=True)
    px = np.ones((2, n, 4), np.float32)
    px[..., :3] = row
    img.pixels.foreach_set(px.ravel())
    img.pack()
    return img


def malachite():
    rs = np.random.RandomState(12)
    n, row, at = 2048, [], 0.0
    greens = [lin(col(c)) for c in ('#04442F', '#0A6B47', '#12905F', '#25B57C', '#5FE0A8', '#0D7D52')]
    while len(row) < n:
        c = greens[rs.randint(len(greens))]
        w = int(rs.uniform(8, 70))
        k = np.linspace(1.15, 0.72, w)[:, None]
        row += list(c * k)
        if rs.rand() < 0.5:
            row += [greens[0] * 0.4] * 5
    row = np.array(row[:n])
    img = bpy.data.images.new('malachite', n, 2, float_buffer=True, is_data=True)
    px = np.ones((2, n, 4), np.float32)
    px[..., :3] = row
    img.pixels.foreach_set(px.ravel())
    img.pack()
    return img


def stone(tier, glow=2.0):
    """The stone of a place. Attributes: col, pbr, emi as before; aga = (how far through the agate, how much cut face, how smooth the stone is kept)."""
    key = ('stone', tier, glow)
    if key in g._mats:
        return g._mats[key]
    s = STONE[tier]
    w = Web('stone')
    aga = w.split(w.attr('aga'))
    pbr = w.split(w.attr('pbr'))
    raw = w.math('SUBTRACT', w.math('SUBTRACT', 1.0, aga[1]), aga[2], clamp=True)
    raw = w.math('MULTIPLY', raw, w.fit(pbr[1], 0.5, 0.9, 1.0, 0.25 if tier == 7 else 0.5))   # metal keeps less relief
    big, sand = w.noise(11.0, 6.0, 0.62), w.noise(75.0, 2.0, 0.6)
    tone = w.math('MULTIPLY', w.fit(big, 0.33, 0.67, 1 - s['grain'], 1 + s['grain'] * 0.8), w.fit(sand, 0.3, 0.7, 1 - s['fine'], 1 + s['fine']))
    height = w.math('ADD', w.math('MULTIPLY', big, 1.0), w.math('MULTIPLY', sand, 0.16))
    if s['pit']:
        size, share, depth = s['pit']
        d, who = w.cells(size)
        some = w.math('LESS_THAN', who, share)
        hole = w.math('MULTIPLY', w.fit(d, 0.16, 0.36, 1.0, 0.0), some)
        height = w.math('SUBTRACT', height, w.math('MULTIPLY', hole, depth))
        tone = w.math('MULTIPLY', tone, w.fit(hole, 0.0, 1.0, 1.0, 0.58))
    ao = w.N.new('ShaderNodeAmbientOcclusion')
    ao.samples, ao.inputs['Distance'].default_value = 6, 0.22
    shade = w.fit(ao.outputs['AO'], 0.1, 0.85, 0.34, 1.0)
    tone = w.math('MULTIPLY', w.math('ADD', w.math('MULTIPLY', w.math('SUBTRACT', tone, 1.0), raw), 1.0), shade)
    base = w.attr('col')
    if s['speck']:  # grains of another mineral
        d, who = w.cells(58.0)
        grain = w.math('MULTIPLY', w.math('GREATER_THAN', who, 0.86), w.fit(d, 0.25, 0.4, 0.75, 0.0))
        base = w.mix(w.math('MULTIPLY', grain, raw), base, s['speck'])
    base = w.scale(base, tone)
    # the agate, with a little fibre across its bands
    tex = w.N.new('ShaderNodeTexImage')
    tex.image, tex.extension = strip(tier), 'EXTEND'
    at = w.N.new('ShaderNodeCombineXYZ')
    warp = w.math('MULTIPLY', w.math('SUBTRACT', w.noise(26.0, 3.0), 0.5), 0.045)
    w.link(w.math('ADD', aga[0], warp), at.inputs[0]), w.link(0.5, at.inputs[1])
    w.L.new(at.outputs[0], tex.inputs['Vector'])
    band = w.scale(tex.outputs['Color'], w.math('MULTIPLY', w.fit(w.noise(38.0, 4.0, 0.7), 0.3, 0.7, 0.84, 1.12), w.fit(ao.outputs['AO'], 0.1, 0.7, 0.6, 1.0)))
    if tier == 7:  # malachite, ring within ring, from a strip of its own
        mal = w.split(w.attr('mal'))
        two = w.N.new('ShaderNodeTexImage')
        two.image, two.extension = malachite(), 'REPEAT'
        on = w.N.new('ShaderNodeCombineXYZ')
        w.link(w.math('ADD', mal[0], w.math('MULTIPLY', w.math('SUBTRACT', w.noise(9.0, 4.0), 0.5), 0.030)), on.inputs[0]), w.link(0.5, on.inputs[1])
        w.L.new(on.outputs[0], two.inputs['Vector'])
        base = w.mix(mal[1], base, w.scale(two.outputs['Color'], tone))
    w.link(w.mix(aga[1], base, band), w.p.inputs['Base Color'])
    rough = w.math('ADD', pbr[0], w.math('MULTIPLY', w.math('SUBTRACT', big, 0.5), w.math('MULTIPLY', raw, s['wet'] * 2)))
    w.link(w.math('MAXIMUM', w.math('MULTIPLY', rough, w.math('SUBTRACT', 1.0, w.math('MULTIPLY', aga[1], 0.55))), 0.05), w.p.inputs['Roughness'])
    w.link(pbr[1], w.p.inputs['Metallic'])
    w.link(w.attr('emi'), w.p.inputs['Emission Color'])
    w.p.inputs['Emission Strength'].default_value = glow
    w.link(w.math('MAXIMUM', s['coat'], w.math('MULTIPLY', aga[1], 0.9)), w.p.inputs['Coat Weight'])
    w.p.inputs['Coat Roughness'].default_value = 0.07
    w.bump(height, w.math('MULTIPLY', raw, 1.0), s['rise'])
    g._mats[key] = w.m
    return w.m


def solid(grain=0.1, coat=0.3, glow=2.0, coat_rough=0.12, ao=True, bump=0.12):
    """Stands in for geodes_lib.surface on whatever is not stone: corals, iron, gold. Never quite smooth."""
    key = ('solid', grain, coat, glow, coat_rough, ao, bump)
    if key in g._mats:
        return g._mats[key]
    w = Web('solid')
    pbr = w.split(w.attr('pbr'))
    big, sand = w.noise(16.0, 5.0, 0.6), w.noise(90.0, 2.0)
    brushed = w.noise(30.0, 3.0, 0.6, (1.0, 1.0, 7.0))
    tone = w.math('MULTIPLY', w.fit(big, 0.32, 0.68, 0.84, 1.12), w.fit(sand, 0.3, 0.7, 0.93, 1.06))
    a = w.N.new('ShaderNodeAmbientOcclusion')
    a.samples, a.inputs['Distance'].default_value = 5, 0.12
    tone = w.math('MULTIPLY', tone, w.fit(a.outputs['AO'], 0.1, 0.85, 0.36, 1.0))
    w.link(w.scale(w.attr('col'), tone), w.p.inputs['Base Color'])
    rough = w.math('ADD', pbr[0], w.math('MULTIPLY', w.math('SUBTRACT', brushed, 0.5), 0.35))
    w.link(w.math('MAXIMUM', rough, 0.06), w.p.inputs['Roughness'])
    w.link(pbr[1], w.p.inputs['Metallic'])
    w.link(w.attr('emi'), w.p.inputs['Emission Color'])
    w.p.inputs['Emission Strength'].default_value = glow
    w.p.inputs['Coat Weight'].default_value, w.p.inputs['Coat Roughness'].default_value = coat, coat_rough
    w.bump(w.math('ADD', big, w.math('MULTIPLY', sand, 0.2)), 0.7, 0.010)
    g._mats[key] = w.m
    return w.m


def glass(deep, thick, milk=0.16, glow=1.0, ior=1.55):
    """thick: how far light runs before this colour is full, in radii. milk: how much of the body scatters, as cloudy quartz does."""
    key = ('glass', deep, thick, milk, glow, ior)
    if key in g._mats:
        return g._mats[key]
    w = Web('glass')
    tint, lines = w.attr('col'), w.attr('gro')
    p = w.p
    w.link(tint, p.inputs['Base Color'])
    p.inputs['Transmission Weight'].default_value = 1 - milk
    p.inputs['IOR'].default_value = ior
    cloud = w.noise(14.0, 4.0, 0.65)
    w.link(w.fit(cloud, 0.58, 0.8, 0.012, 0.12), p.inputs['Roughness'])     # veils of tiny bubbles
    w.link(w.attr('emi'), p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = glow
    # growth lines run across the faces of quartz
    n = w.N.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value, n.inputs['Detail'].default_value = 1.0, 3.0
    w.L.new(lines, n.inputs['Vector'])
    w.bump(n.outputs['Fac'], 0.35, 0.006)
    # light falls through a crystal and lands coloured on what is behind it
    clear = w.N.new('ShaderNodeBsdfTransparent')
    w.link(w.mix(0.25, tint, '#FFFFFF'), clear.inputs['Color'])
    path = w.N.new('ShaderNodeLightPath')
    both = w.N.new('ShaderNodeMixShader')
    w.link(w.math('MULTIPLY', path.outputs['Is Shadow Ray'], 0.85), both.inputs[0])
    w.L.new(p.outputs[0], both.inputs[1]), w.L.new(clear.outputs[0], both.inputs[2])
    w.L.new(both.outputs[0], w.out.inputs['Surface'])
    if thick:
        v = w.N.new('ShaderNodeVolumeAbsorption')
        v.inputs['Color'].default_value = (*lin(col(deep)), 1)
        v.inputs['Density'].default_value = 1 / thick
        w.L.new(v.outputs[0], w.out.inputs['Volume'])
    g._mats[key] = w.m
    return w.m


_mesh = g.mesh


def mesh(verts, faces, paint, mat, soft=True, normals=None):
    o = _mesh(verts, faces, paint, mat, soft, normals)
    for key, name in (('aga', 'aga'), ('gro', 'gro'), ('mal', 'mal')):
        data = getattr(paint, key, None)
        if data is not None:
            a = o.data.attributes.new(name, 'FLOAT_COLOR', 'POINT')
            rgba = np.ones((len(verts), 4), np.float32)
            rgba[:, :3] = data
            a.data.foreach_set('color', rgba.ravel())
    return o


class Glass:
    """Crystals as quartz grows them: six sides of unequal width, bevelled edges, a point that is never quite in the middle."""

    def __init__(self, seed=1):
        self.v, self.f, self.c, self.e, self.g, self.tips, self.feet = [], [], [], [], [], [], []
        self.rs = np.random.RandomState(seed)
        self.deep, self.wide = None, []

    def add(self, at, axis, length, width, deep, pale, glow=0.2, sides=6, point=1.5, tip=True, flat=1.0, waist=0.9):
        rs = self.rs
        u, v, w = g.basis(axis)
        at = np.asarray(at, float)
        self.deep = self.deep if self.deep is not None else deep
        self.wide.append(width)
        cap = min(length * 0.5, width * point)
        a = rs.rand() * TAU + (np.arange(6) + rs.uniform(-0.16, 0.16, 6)) * TAU / 6
        corner = np.stack([np.cos(a), np.sin(a) * flat], 1) * (width * rs.uniform(0.92, 1.08, 6))[:, None]
        bevel = 0.09
        ring = np.array([corner[i] * (1 - s) + corner[(i + s_) % 6] * s for i in range(6) for s, s_ in ((bevel, -1), (bevel, 1))])   # an even one starts a bevel
        off = np.array([rs.uniform(-0.3, 0.3), rs.uniform(-0.3, 0.3)]) * width
        slope = rs.uniform(-0.28, 0.28, 2)
        rows = [(-0.12 * length, waist, 0), (length - cap - 0.05 * width, 1.0, 1), (length - cap + 0.03 * width, 0.955, 1), (length - 0.06 * cap, 0.075, 0.1), (length, 0.0, 0)]
        s = len(self.v)
        dc, pc = lin(col(deep)), lin(col(pale))
        tintd, tintp = np.sqrt(np.clip(dc, 0, 1)) * 0.75 + 0.25 * pc, pc * 0.6 + 0.4   # the volume brings the depth of colour, the skin only a breath
        k0 = rs.uniform(0, 40)
        pts, tint, glows = [], [], []
        for z, r, lean in rows:
            lvl = np.clip(z / length, 0, 1)
            q = ring * r + off * (1 - r if z > length * 0.4 else 0)
            pts.append(at + np.outer(q[:, 0], u) + np.outer(q[:, 1], v) + np.outer(z + (q @ slope) * lean, w))
            tint.append(tintd * (1 - lvl) + tintp * lvl)
            glows.append((dc * (0.55 * (1 - lvl) ** 2 + 0.08) + pc * 0.42 * lvl ** 4) * glow)
        lamp_ = norm((-0.62, -0.5, 0.6))
        sheen = 0.48      # a face turned to the lamp carries its light even at the size of a phone

        def face(corners, k, more, edge=False):
            s = len(self.v)
            for j, i in corners:
                self.v.append(pts[j][i])
                self.c.append(tint[j] * k)
                self.e.append(glows[j] * k + (pc if edge else pc * 0.35 + dc * 0.65) * more)
                self.g.append((k0, 0, rows[j][0] / width * 5))
            self.f.append(list(range(s, s + len(corners))))

        for j in range(4):
            for i in range(12):
                i2 = (i + 1) % 12
                a_, b_, c_ = pts[j][i], pts[j][i2], pts[j + 1][i]
                lit = float(norm(np.cross(b_ - a_, c_ - a_)) @ lamp_)
                edge = i % 2 == 0 or j == 1           # the bevels: narrow, and always the brightest line of a crystal
                k = 1.0 if edge else 1.15 if lit > 0.4 else 0.70 if lit > -0.05 else 0.30
                face([(j, i), (j, i2), (j + 1, i2), (j + 1, i)], k, (0.9 if lit > 0 else 0.22) * glow if edge and j else sheen * max(0.0, lit) ** 1.5 * (0.35 if j == 0 else 1.0), edge)
        face([(0, i) for i in range(11, -1, -1)], 1.0, 0.0)
        face([(4, i) for i in range(12)], 1.0, 0.0)
        if tip:
            self.tips.append(at + w * length + u * off[0] + v * off[1])
        self.feet.append(at)

    def build(self, thick=None, milk=0.16, glow=1.7, ior=1.55, **_):
        if not self.v:
            return None
        paint = Paint(len(self.v), '#000000', 0.04, 0.0)
        # mesh() takes the colours as sRGB
        srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - 0.055)
        paint.col, paint.emit = srgb(np.clip(np.array(self.c), 0, 1)), srgb(np.clip(np.array(self.e), 0, 1))
        paint.gro = np.array(self.g)
        thick = thick or 1.9 * float(np.max(self.wide))
        deep = self.deep if isinstance(self.deep, str) else '#%02X%02X%02X' % tuple(int(255 * x) for x in np.clip(self.deep, 0, 1))
        return mesh(self.v, self.f, paint, glass(deep, round(thick, 3), milk, glow, ior), soft=False)


class Cut(m.Gems):
    """The crystals of places 1 to 5 (art/geodes9_lib.py): crisper than Glass, for hollows and crowns."""

    def build(self, glow=1.0, **_):
        return super().build(glow=glow)


def sugar(points, normals, size, deep, pale, seed=1, glow=0.34):
    """A crust of tiny points, each a closed three-sided spire: too small to look into, big enough to sparkle."""
    rs = np.random.RandomState(seed)
    n = len(points)
    if not n:
        return
    ax = norm(normals + rs.normal(size=(n, 3)) * 0.42)
    ref = norm(np.cross(ax, rs.normal(size=(n, 3))))
    side = np.cross(ax, ref)
    r = size * rs.uniform(0.55, 1.25, n)
    ln = r * rs.uniform(1.6, 3.0, n)
    v, tone = [], np.repeat(rs.uniform(0.0, 1.0, n)[:, None], 9, 1)
    for k in range(4):
        a = k * TAU / 4
        v.append(points - ax * r[:, None] * 0.4 + (ref * math.cos(a) + side * math.sin(a)) * r[:, None])
    for k in range(4):
        a = k * TAU / 4
        v.append(points + ax * (ln * 0.55)[:, None] + (ref * math.cos(a) + side * math.sin(a)) * r[:, None] * 0.92)
    v.append(points + ax * ln[:, None])
    v = np.stack(v, 1)
    f = []
    base = np.arange(n) * 9
    for i in range(4):
        j = (i + 1) % 4
        f += [np.stack([base + i, base + j, base + 4 + j], 1), np.stack([base + i, base + 4 + j, base + 4 + i], 1), np.stack([base + 4 + i, base + 4 + j, base + 8], 1)]
    paint = Paint(n * 9, '#FFFFFF', 0.08, 0.0)
    high = np.tile([0, 0, 0, 0, 0.6, 0.6, 0.6, 0.6, 1.0], n)
    paint.col = mix(np.tile(col(deep), (n * 9, 1)), col(pale), np.clip(high * 0.6 + tone.ravel() * 0.55, 0, 1))
    paint.emit = paint.col * glow
    return mesh(v.reshape(-1, 3), np.concatenate(f), paint, sparkle(), soft=False)


def sparkle():
    if 'sparkle' in g._mats:
        return g._mats['sparkle']
    w = Web('sparkle')
    w.link(w.attr('col'), w.p.inputs['Base Color'])
    w.link(w.attr('emi'), w.p.inputs['Emission Color'])
    w.p.inputs['Emission Strength'].default_value = 1.0
    w.p.inputs['Roughness'].default_value, w.p.inputs['Coat Weight'].default_value = 0.12, 1.0
    w.p.inputs['Coat Roughness'].default_value, w.p.inputs['Transmission Weight'].default_value = 0.03, 0.25
    g._mats['sparkle'] = w.m
    return w.m


def lamp(at, color, power, size=0.08):
    """A light inside the stone."""
    li = bpy.data.lights.new('in', 'POINT')
    li.energy, li.color, li.shadow_soft_size = power, tuple(lin(col(color))), size
    o = bpy.data.objects.new('in', li)
    o.location = np.asarray(at, float) + g.SHIFT
    bpy.context.scene.collection.objects.link(o)
    return o


def _emission_only():
    """What glows, alone: for the bloom."""
    scene = bpy.context.scene
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0
    for o in scene.collection.objects:
        if o.type == 'LIGHT':
            o.hide_render = True
    for m in bpy.data.materials:
        t = m.node_tree
        p = t.nodes.get('Principled BSDF') if t else None
        if not p:
            continue
        out = t.nodes['Material Output']
        for link in list(out.inputs['Volume'].links) + list(out.inputs['Surface'].links):
            t.links.remove(link)
        t.links.new(p.outputs[0], out.inputs['Surface'])
        for key, val in (('Base Color', (0, 0, 0, 1)), ('Metallic', 0.0), ('Roughness', 1.0), ('Coat Weight', 0.0), ('Specular IOR Level', 0.0), ('Transmission Weight', 0.0)):
            for link in list(p.inputs[key].links):
                t.links.remove(link)
            p.inputs[key].default_value = val
    scene.cycles.samples, scene.cycles.use_denoising, scene.cycles.max_bounces = 4, False, 0


_light_from = g.light_from


def light_from(kind):
    if kind != 'court':
        return _light_from(kind)
    # gold and polished stone want a bright hall round them, or they turn brown
    ramp = next(n for n in bpy.context.scene.world.node_tree.nodes if n.type == 'VALTORGB')
    for e, c in zip(ramp.color_ramp.elements, ['#7A4418', '#E8A24C', '#8A5426', '#C89058', '#FFE9BC', '#FFFFFF', '#C8A070', '#FFFAE6', '#E8E4D4']):
        e.color = (*lin(col(c)), 1)


g.light_from = light_from
_photograph = g.photograph


def photograph(name, **kw):
    """A last pull on the picture: deeper darks and purer colour, which soft light inside glass washes out."""
    pic = _photograph(name, **kw)
    a = np.asarray(pic).astype(float) / 255
    c = a[..., :3]
    c = c + 0.30 * (c * c * (3 - 2 * c) - c)
    grey = (c @ np.array([0.3, 0.55, 0.15]))[..., None]
    c = np.clip(grey + (c - grey) * 1.14, 0, 1)
    if name.endswith('golden'):  # metal is its contrast: the folds go down to brown, the lights burn out to white
        l0 = (c @ np.array([0.3, 0.55, 0.15]))[..., None]
        l1 = l0 ** 1.18
        l1 = l1 + 0.55 * (l1 * l1 * (3 - 2 * l1) - l1)
        c = np.clip(c * (l1 / np.maximum(l0, 1e-3)) ** 0.9, 0, 1)
        c = c + (1 - c) * np.clip((l0 - 0.72) / 0.28, 0, 1) ** 1.5 * 0.75
    pic = g.Image.fromarray((np.dstack([c, a[..., 3]]) * 255 + 0.5).astype(np.uint8), 'RGBA')
    path = os.path.join(g.SCRATCH or os.path.join(rig.ASSETS, 'geode'), name + '.webp')
    pic.save(path, 'WEBP', quality=kw.get('quality', 80), alpha_quality=80, method=6)
    print(name, os.path.getsize(path) // 1024, 'KB', flush=True)
    return pic


g.photograph = photograph
g.surface, g.mesh, g._emission_only = solid, mesh, _emission_only
G.Crystals = g.Crystals = Glass


# ====================================================================== the four stones
BANDS = {  # rind first, then the clear bands, the hairline white last
    6: ['#2A1512', '#F7941E', '#8A1C08', '#34100C', '#FFC65A', '#B8300A', '#FFF0C8'],
    7: ['#3A2408', '#0FA064', '#FFC22E', '#065238', '#3FE0A0', '#0A7A50', '#FFF8DC'],
    8: ['#1A2238', '#2E4E9C', '#7FD0F8', '#181E4A', '#7A5CD8', '#D8C4FF', '#F2FAFF'],
    9: ['#8A6A4C', '#FF7A66', '#FFC49A', '#0FA8A4', '#F04A48', '#7FE8D8', '#FFF8EC'],
}
_magma, _royal, _meteor, _reef = G.magma, G.royal, G.meteor, G.reef


def magma(p):
    # the crust is torn: each plate has a rim that curled up as it cooled, ropes of lava on its back and burst bubbles
    b = _magma(p)
    gap, who = G._crust(p)
    b = b - 0.016 * np.exp(-((gap - 0.21) / 0.05) ** 2)
    rope = np.sin(38 * (p @ norm((0.5, 0.2, 1.0))) + 7 * fbm(p, 1.7, 2, 101) + who * 20)
    b = b - 0.0045 * rope * smooth(0.25, 0.45, gap) * (who > 0.4)
    f1, _, one = cells(p, 6.5, 102)
    b = b + 0.026 * np.sqrt(np.clip(1 - (f1 / 0.36) ** 2, 0, 1)) * (one > 0.55)
    return b + 0.010 * fbm(p, 7.0, 3, 103)


def _slab(p):
    """Which face of the royal cut a point lies on, and how far from the next one."""
    d = np.stack([(p @ G.R7) @ n - h for n, h in zip(*G.F7)], 0)
    who = np.argmax(d, 0)
    two = np.partition(d, -2, axis=0)[-2:]
    return who, two[1] - two[0]


def royal(p, inlay=True):
    b = _royal(p, inlay)
    if inlay:
        _, near = _slab(p)
        b = b + 0.010 * np.exp(-((near - 0.026) / 0.007) ** 2)          # a graver's line along the gold
        b = b + 0.012 * np.exp(-((near - 0.078) / 0.008) ** 2)          # and a shadow gap where the marble is let in
    return b


def meteor(p):
    # the melt has been blown back from the nose in fine ridges
    b = _meteor(p)
    q = p @ G.R8
    a = np.arctan2(q[:, 2], q[:, 1])
    flow = np.abs(np.sin(9 * a + 5 * fbm(p, 1.5, 2, 111)))
    b = b - 0.007 * (1 - flow) ** 3 * smooth(-0.3, 0.4, fbm(p, 1.6, 2, 112) + 0.2)
    f1, f2, _ = cells(p + 0.05 * fbm(p, 3, 2, 113)[:, None], 3.4, 114)
    b = b + 0.016 * smooth(0.45, 0.0, f1) - 0.008 * smooth(0.12, 0.0, f2 - f1)
    return b + 0.008 * fbm(p, 9, 2, 115)


def _polyps(p):
    return cells(p + 0.02 * fbm(p, 5, 2, 121)[:, None], 11.0, 122)


def _pored(p):
    """Where the limestone is old coral."""
    return smooth(-0.02, 0.12, fbm(p, 1.7, 2, 123) + 0.05)


def reef(p):
    b = _reef(p)
    dome = np.linalg.norm(p - G.BRAIN[0], axis=1) - G.BRAIN[1]
    off = smooth(0.03, 0.06, dome)
    f1, f2, _ = _polyps(p)
    b = b + off * _pored(p) * (0.022 * smooth(0.34, 0.12, f1) - 0.008 * smooth(0.42, 0.34, f1) * smooth(0.28, 0.36, f1))
    return b + 0.012 * off * fbm(p, 6, 3, 124)


G.BLOCK.update({6: magma, 7: royal, 8: meteor, 9: reef})


def dust(paint, b, color, k, lo=0.45, hi=0.95):
    """What settles on a stone lies on top and in its hollows."""
    p = b.p
    paint.put(smooth(lo, hi, b.n[:, 2] + 0.35 * fbm(p, 3.4, 3, 131)) * k, color, rough=0.8)


def paint_magma(b):
    p = b.p
    gap, who = G._crust(p)
    flank = np.min([np.linalg.norm(p - np.array(at) - 0.12 * norm(lean), axis=1) - 1.45 * wide for at, lean, wide, _ in G.HORNS6], 0)
    gap = np.maximum(gap, 0.3 * smooth(0.06, -0.02, flank))
    paint = Paint(len(p), rough=0.55)
    paint.col = mix(np.tile(col('#231D20'), (len(p), 1)), col('#4A4046'), smooth(-0.35, 0.35, fbm(p, 2.6, 3, 141) + 0.5 * (who - 0.5)))
    paint.put(smooth(0.1, 0.3, fbm(p, 1.9, 2, 142)) * 0.5, '#5E3026')                       # iron red where it has rusted
    paint.put(smooth(0.18, 0.35, fbm(p, 2.4, 2, 143)) * 0.6, '#3C4866', rough=0.22)          # a blue bloom, glassy
    e = b.edge(0.026)
    paint.put(smooth(0.15, 0.7, e) * 0.75, '#C0A294')
    paint.put(smooth(0.1, 0.6, -e) * 0.85, '#140A0A')
    dust(paint, b, '#8C7C78', 0.4)
    # hot below, cooling to the crown: there only a thread is left in the seam
    deep = smooth(0.95, -0.75, p[:, 2] + 0.4 * fbm(p, 1.2, 2, 144))
    wide = 0.045 + 0.075 * deep
    open_ = smooth(-0.32, 0.12, fbm(p, 1.1, 2, 31) + 0.16 + 0.25 * deep)
    heat = (1 - smooth(wide * 0.3, wide, gap)) * open_
    scorch = (1 - smooth(wide, wide + 0.16, gap)) * open_
    paint.put(scorch * 0.8, '#6E1C0A')
    f1, f2, _ = cells(p + 0.05 * np.stack([fbm(p, 4, 2, s) for s in (145, 146, 147)], 1), 4.6, 148)
    thread = (1 - smooth(0.02, 0.075, f2 - f1)) * smooth(0.42, 0.12, gap) * open_ * smooth(-0.1, 0.3, fbm(p, 2, 1, 149) + 0.5 * deep)
    paint.put(thread, '#D03808')
    paint.put(heat, '#FF7A18', rough=0.6)
    glow = mix(mix(np.tile(col('#B81802'), (len(p), 1)), col('#FF5A08'), smooth(0.1, 0.55, heat)), col('#FFD860'), smooth(0.72, 1.0, heat))
    paint.emit = glow * np.maximum(heat ** 0.8, 0.0)[:, None] * 1.1
    paint.emit = np.maximum(paint.emit, col('#FF4A08') * (thread * 0.7)[:, None])
    paint.emit = np.maximum(paint.emit, col('#C82A04') * (scorch * 0.16 + 0.20 * smooth(-0.35, -0.95, b.n[:, 2]) * deep)[:, None])
    return paint


def paint_royal(b):
    p = b.p
    who, near = _slab(p)
    paint = Paint(len(p), rough=0.16)
    # malachite: rings around rings, in every green there is
    w = p + 0.10 * np.stack([fbm(p, 1.9, 3, s) for s in (41, 42, 43)], 1)
    eye = np.array([(-0.30, -0.7, 0.22), (0.42, -0.7, -0.36), (0.55, -0.4, 0.75), (-0.75, -0.3, -0.55), (0.0, 0.6, 0.0)])
    dist = np.min([np.linalg.norm(w - c, axis=1) for c in eye], 0)
    ring = dist * 9.5 + 0.8 * fbm(p, 1.3, 2, 44)
    paint.col[:] = col('#12905F')
    # every other slab is cream marble with smoky and golden veins
    cream = np.isin(who % 6, (1, 4)) & (who < 24)
    v = p + 0.2 * np.stack([fbm(p, 1.8, 3, s) for s in (51, 52, 53)], 1)
    smoke = np.abs(fbm(v, 2.2, 3, 54))
    pale = mix(np.tile(col('#FFFAEE'), (len(p), 1)), col('#F6E2C2'), smooth(-0.2, 0.4, fbm(v, 1.8, 2, 55)))
    pale = mix(pale, col('#A98F7C'), (1 - smooth(0.0, 0.05, smoke)) * 0.7)
    cream = cream & ((who // 6) % 1 == 0)
    paint.put(cream * 1.0, pale)
    vein = 1 - smooth(0.010, 0.024, np.abs(noise(p, 1.15, 47) + 0.25 * noise(p, 3.1, 48)))
    gold = np.maximum(1 - smooth(0.056, 0.066, near), vein * smooth(0.07, 0.12, near))
    cast = mix(np.tile(col('#FFD062'), (len(p), 1)), col('#FFB836'), smooth(-0.2, 0.3, fbm(p, 4, 2, 56)))
    paint.mal = np.stack([ring / 9.5, (1 - cream) * (1 - gold), np.zeros(len(p))], 1)
    paint.put(gold, cast, rough=0.24, metal=1.0)
    paint.put(np.exp(-((near - 0.026) / 0.006) ** 2) * 0.85, '#7A3C04')
    paint.put(np.exp(-((near - 0.076) / 0.009) ** 2) * 0.8, '#1C1204', rough=0.6, metal=0.0)
    return paint


def paint_meteor(b):
    p = b.p
    core = G._meteor_core(p)
    paint = Paint(len(p), rough=0.42, metal=0.35)
    n = fbm(p, 1.8, 3, 12)
    paint.col = mix(mix(np.tile(col('#27304E'), (len(p), 1)), col('#455A8C'), smooth(-0.3, 0.1, n)), col('#7488BC'), smooth(0.05, 0.45, n))
    paint.put(smooth(0.06, 0.3, fbm(p, 1.5, 2, 151)) * 0.5, '#5A3E8C')                      # heat colours, as on burnt steel
    paint.put(smooth(0.22, 0.4, fbm(p, 1.9, 2, 152)) * 0.35, '#B0764E', rough=0.4)
    pit = np.maximum(smooth(-0.05, -0.16, core), 0.7 * smooth(0.12, 0.4, G._dents(p)))
    paint.put(pit * 0.7, '#161C36', rough=0.6)
    e = b.edge(0.03)
    paint.put(smooth(0.12, 0.6, e) * 0.8, '#B4C8F0', rough=0.30, metal=0.4)                  # bare iron on the ridges
    paint.put(smooth(0.12, 0.7, -e) * 0.85, '#0A0E20')
    f1, f2, _ = cells(p + 0.08 * np.stack([fbm(p, 2.4, 2, s) for s in (51, 52, 53)], 1), 1.25, 23)
    some = smooth(-0.1, 0.2, fbm(p, 1.0, 1, 57) + 0.06)
    line = (1 - smooth(0.008, 0.045, f2 - f1)) * some
    paint.put((1 - smooth(0.03, 0.12, f2 - f1)) * some * 0.8, '#10183A')
    paint.put(line, '#9CE4FF', rough=0.2, metal=0.0, emit='#48C8FF', k=0.85)
    return paint


def paint_reef(b):
    p = b.p
    paint = Paint(len(p), rough=0.42)
    paint.col = G.two_tone(p, '#D8AC7C', '#F2D6A8', '#FFEFD0', 1.6, 18, 0.2)
    paint.put(smooth(0.05, 0.35, fbm(p, 2.3, 3, 161)) * 0.6, '#F2A98C')                      # pink crust algae
    f1, _, one = _polyps(p)
    old = _pored(p)
    paint.put(old * smooth(0.36, 0.20, f1) * 0.9, '#8E5A44')
    paint.put(old * smooth(0.30, 0.40, f1) * smooth(0.55, 0.42, f1) * 0.7, '#FFF8E6')
    hem = p[:, 2] + 0.30 + 0.30 * fbm(p, 1.9, 2, 61) + 0.10 * np.sin(np.arctan2(p[:, 0], -p[:, 1]) * 5) + 0.05 * fbm(p, 7, 2, 162)
    wet = smooth(0.30, 0.0, hem)
    paint.put(wet * 0.45, '#9A6A44', rough=0.12)                                              # the tide has just left it
    weed = smooth(0.03, -0.03, hem)
    green = mix(np.tile(col('#0C8C86'), (len(p), 1)), col('#30CFAE'), smooth(-0.25, 0.3, fbm(p, 5.5, 3, 163)))
    green = mix(green, col('#8CF0C4'), smooth(0.3, 0.16, f1) * 0.8)
    paint.put(weed, green, rough=0.18)
    paint.put(weed * smooth(-0.05, -0.45, hem) * 0.6, '#07505E')
    paint.put(smooth(0.035, 0.012, np.abs(hem - 0.035)) * 0.7, '#FFFFFF')                     # a line of salt
    G.wear(paint, b, '#FFFBEE', '#6A4430', 0.55, 0.03)
    dome = np.linalg.norm(p - G.BRAIN[0], axis=1) - G.BRAIN[1]
    on = 1 - smooth(0.03, 0.045, dome)
    paint.calm = on * 0.8
    m = G._maze(p)
    fine = 0.5 + 0.5 * np.sin(m * 26)
    paint.put(on, '#A81E30', rough=0.35)
    paint.put(on * smooth(-0.25, 0.2, m), '#F0553F')
    paint.put(on * smooth(0.25, 0.8, m), '#FFA184')
    paint.put(on * smooth(0.5, 1.0, m) * (0.55 + 0.45 * fine), '#FFE0C8')
    return paint


G.PAINT.update({6: paint_magma, 7: paint_royal, 8: paint_meteor, 9: paint_reef})
G.finish = stone


# ====================================================================== the finds
RARE, EPIC, FIRE = ('#0A6CFF', '#A4ECFF'), ('#8A0CF4', '#EEA0FF'), ('#FF9208', '#FFE478')
PALE = ('#18C4FF', '#F2FFFF')      # on the blue stone of the meteor
DRUSE = {6: ('#F64404', '#FFD060'), 7: ('#06B060', '#8CFFC4'), 8: ('#1484FF', '#A4F0FF'), 9: ('#FF3C68', '#FFB4A8')}
INNER = {6: '#FFB040', 7: '#9CFFB8', 8: '#8CD8FF', 9: '#FFB8A0'}


def make_common(tier, meta):
    b = Body(G.block(tier), STEP, soft=G.SOFT.get(tier, 0))
    g.mesh(b.p, b.f, skin(tier, b), stone(tier), normals=b.n)
    x = Glass(tier * 5)
    dress(tier, x)
    seen = g.project(b.p)
    meta['outline'][str(tier)] = g_flat(g.outline(seen))
    meta['fx'][f'{tier}-common'] = {'veins': [], 'tips': [], 'win': [], 'spots': G.spots(b)}


g_flat = G.flat


def skin(tier, b, points=None):
    paint = G.skin(tier, b, points)
    paint.aga = np.zeros((len(b.p), 3))
    paint.aga[:, 2] = getattr(paint, 'calm', 0)
    return paint


def cut_face(tier, paint, on, t):
    """on: where the stone is cut through; t: 0 at the rind, 1 where the hollow begins."""
    paint.aga = np.stack([np.clip(t, 0, 1), np.clip(on, 0, 1), paint.aga[:, 2] * (1 - np.clip(on, 0, 1))], 1)
    paint.rough = paint.rough * (1 - on) + 0.12 * on
    paint.metal = paint.metal * (1 - on)
    paint.emit = paint.emit * (1 - on)[:, None]


def line_hollow(tier, b, open_, look, inside, seed):
    """The druse as places 1 to 5 have it: two great crystals that still sparkle at the size of a thumb, then three sizes that
    point to the middle. open_: how far a point lies behind the cut, below zero = inside; look: which way the hollow opens."""
    deep, pale = DRUSE[tier]
    x = Cut(seed)
    rs = np.random.RandomState(seed)
    area = np.where(inside & (open_ < -0.03))[0]
    mid = b.p[area].mean(0)
    kept = []
    inner = area[open_[area] < -0.12]
    side = norm(np.cross(look, (0.0, 1.0, 0.0)) if abs(look[2]) > 0.7 else np.array([0, 0.45, -1.0]))
    for way, long, wide in ((side, 0.56, 0.118), (-side * 0.6 + norm(np.cross(side, look)), 0.44, 0.096)):
        i = inner[np.argmax((b.p[inner] - mid) @ norm(way - look * 0.55))]
        out = norm(norm(mid - b.p[i]) + look * 0.62)
        x.add(b.p[i] - out * 0.04, out, long, wide, np.clip(mix(col(deep), col(pale), 0.18) * 1.15, 0, 1), '#FFFFFF', glow=1.0, tip=False, point=1.5)
        kept.append((b.p[i], wide * 2.3))
    for width, apart, count, reach in ((0.080, 0.21, 11, 0.46), (0.055, 0.125, 34, 0.32), (0.034, 0.066, 130, 0.19), (0.017, 0.032, 500, 0.06)):
        pool = area if width < 0.03 else area[open_[area] < -0.05]
        for j in m.spread(b.p[pool], apart, count, rs, kept):
            i = pool[j]
            out = norm(b.n[i] * 0.55 + norm(mid - b.p[i]) * 0.55 + look * 0.25 + rs.normal(size=3) * 0.24)
            ln = min(reach * rs.uniform(0.7, 1.25), max(0.03, 0.09 - open_[i]) / max(0.25, float(out @ look)))
            if open_[i] > -0.16:        # near the cut nothing long: it would lie across the view as a dark bar
                ln = min(ln, 0.15)
            x.add(b.p[i] - b.n[i] * 0.02, out, ln + 0.02, min(width * rs.uniform(0.75, 1.2), ln * 0.42), np.clip(col(deep) * rs.uniform(0.7, 1.15), 0, 1), pale,
                  glow=0.6 if width > 0.03 else 0.35, tip=False, point=rs.uniform(1.2, 1.9))
    x.build()


def make_half(tier, meta):
    """The left half, its cut face turned to us."""
    G.whole_skin()
    f, deep = G.block(tier), G.depth_of(tier)
    turn = rot((0, 0, 1), math.radians(-40))
    wall = 0.25

    def ragged(p):
        return deep(p) + 0.028 * fbm(p, 2.4, 2, 33) + 0.012 * fbm(p, 7, 2, 34)

    b = Body(lambda p: smax(smax(f(p), p[:, 0], 0.010), -(wall - ragged(p)) * 0.9, 0.012), STEP, soft=G.SOFT.get(tier, 0) * 0.5)
    v = b.p @ turn.T
    low = (v @ g.UP).min()
    g.set_shift((-(v[:, 0].max() + v[:, 0].min()) / 2, 0, (-g.FLOOR * 0.985 - low) / g.UP[2]))
    paint = skin(tier, b)
    k, x0 = ragged(b.p), b.p[:, 0]
    on = smooth(-0.020, -0.006, x0) * smooth(wall + 0.012, wall - 0.002, k)
    hollow_paint(tier, paint, b, k, wall, on, np.clip(-x0 / 0.5, 0, 1))
    whole = b.p.copy()
    lining = (k > wall - 0.02) & (x0 < -0.03) & (deep(b.p) > wall * 0.8) & (b.n @ np.array([1.0, 0, 0]) > -0.5)
    n0 = b.n.copy()
    b.p, b.n = v, b.n @ turn.T
    way = turn @ np.array([1.0, 0, 0])
    g.mesh(v, b.f, paint, stone(tier), normals=b.n)
    line_hollow(tier, b, x0, way, lining, tier * 5 + 3)
    crust = np.where((np.abs(k - wall) < 0.035) & (x0 > -0.16) & (n0 @ np.array([1.0, 0, 0]) > -0.3) & (deep(whole) > wall * 0.7))[0]
    grow_sugar(tier, b, crust, way, 2600)
    lamp(turn @ np.array([-0.20, -0.02, 0.02]), INNER[tier], 14.0)

    def ring(at):
        out = []
        for a in np.arange(48) * TAU / 48:
            line = np.outer(np.linspace(0, 1.25, 160), (0, math.cos(a), math.sin(a)))
            far = np.where(ragged(line) > at)[0]
            out.append(line[far[-1]] if len(far) else line[0])
        return g_flat(g.project(np.array(out) @ turn.T))

    meta['half'][str(tier)] = {'face': ring(0.045), 'cave': ring(wall), 'mid': g_flat(g.project(np.array([[-0.18, 0, 0.0]]) @ turn.T)[0])}


def hollow_paint(tier, paint, b, k, wall, on, depth):
    deepc, pale = DRUSE[tier]
    cut_face(tier, paint, on, (k - 0.012) / (wall - 0.012))
    inside = smooth(wall - 0.004, wall + 0.012, k)
    dark = mix(np.tile(col(deepc) * 0.55 + col(pale) * 0.25, (len(k), 1)), col(deepc) * 0.6, smooth(0, 0.5, depth))
    paint.put(inside, dark, rough=0.25, metal=0.0)
    # the walls are deep, the very bottom is lit: that is what one looks for between the points
    paint.emit = mix(paint.emit, mix(dark * 0.25, col(INNER[tier]) * 0.75, smooth(0.6, 1.0, depth)), inside)


def grow_sugar(tier, b, where, way, n, hue=None, size=0.0095, seed=5):
    rs = np.random.RandomState(seed)
    if len(where) > n:
        where = rs.choice(where, n, False)
    deepc, pale = hue or DRUSE[tier]
    sugar(b.p[where], norm(b.n[where] + way * 0.5), size, col(deepc) * 0.5 + col(pale) * 0.5, mix(col(pale), np.ones(3), 0.75), seed)


def make_bowl(tier, meta):
    """The lower half in its place, its hollow open to the lamp."""
    f, deep = G.block(tier), G.depth_of(tier)
    tip = math.radians(15)
    up = np.array([0, -math.sin(tip), math.cos(tip)])
    back = np.array([0, math.cos(tip), math.sin(tip)])
    mid = np.array([0, 0, 0.04 / g.UP[2] - g.SHIFT[2]])     # the height the game parts it at: CUT in geodeShell.ts
    wall = 0.22

    def over(p):
        return (p - mid) @ up + 0.016 * fbm(p, 4.5, 2, 35)

    def ragged(p):
        return deep(p) + 0.028 * fbm(p, 2.4, 2, 33) + 0.012 * fbm(p, 7, 2, 34)

    b = Body(lambda p: smax(smax(f(p), over(p), 0.010), (ragged(p) - wall) * 0.9, 0.012), STEP, soft=G.SOFT.get(tier, 0) * 0.5)
    paint = skin(tier, b)
    k, h = ragged(b.p), over(b.p)
    on = smooth(-0.020, -0.006, h) * smooth(wall + 0.012, wall - 0.002, k)
    hollow_paint(tier, paint, b, k, wall, on, np.clip(-h / 0.42, 0, 1))
    g.mesh(b.p, b.f, paint, stone(tier), normals=b.n)
    lining = (k > wall - 0.02) & (h < -0.03) & (deep(b.p) > wall * 0.8) & (b.n @ up > -0.5) & (b.n @ g.TOCAM > -0.45)
    line_hollow(tier, b, h, up, lining, tier * 5 + 9)
    crust = np.where((np.abs(k - wall) < 0.035) & (h > -0.16) & (b.n @ up > -0.3))[0]
    grow_sugar(tier, b, crust, up, 2600)
    lamp(mid - up * 0.20, INNER[tier], 20.0)
    y = Glass(tier * 5)
    G.trim_below(tier, y, lambda p: (p - mid) @ up)

    def ring(inside):
        out = []
        for a in np.arange(48) * TAU / 48:
            line = mid + np.outer(np.linspace(0, 1.3, 260), math.cos(a) * np.array([1.0, 0, 0]) - math.sin(a) * back)
            far = np.where(inside(line))[0]
            out.append(line[far[-1]] if len(far) else line[0])
        out = np.array(out)
        for _ in range(2):
            out = (np.roll(out, 1, 0) + 2 * out + np.roll(out, -1, 0)) / 4
        return g_flat(g.project(out))

    meta['bowl'][str(tier)] = {'lip': ring(lambda p: f(p) < 0), 'cave': ring(lambda p: ragged(p) > wall), 'mid': g_flat(g.project(mid[None])[0])}


def dress(tier, x):
    G.trim(tier, x)


_trim = G.trim


def trim(tier, x, only=None):
    if tier != 7:
        return _trim(tier, x, only)
    # a stud on each corner of the table: by turns gold and ruby
    n, h = G.F7
    for i in range(8):
        a, b = 3 * i + 1, 3 * ((i + 1) % 8) + 1
        at = np.linalg.solve(np.array([n[a], n[b], (0, -1.0, 0)]), (h[a], h[b], 0.70))
        out = norm(np.array([at[0] * 0.5, -1.0, at[2] * 0.5]))
        at, out = G.R7 @ (at * 0.985), G.R7 @ out
        g.ball(at, 0.062, '#FFC850', rough=0.2, metal=1.0, axis=out, squash=0.55)
        if i % 2:
            g.ball(at + out * 0.022, 0.040, '#D0102C', rough=0.05, axis=out, squash=0.7, coat=1.0, emit=0.18)
        else:
            g.ball(at + out * 0.030, 0.026, '#FFE9A8', rough=0.12, metal=1.0, axis=out)


G.trim = trim


def branch(at, d, length, r, color, tip, rs, depth=None):
    """Stag coral: every arm forks unevenly, thins out, is studded with polyps and ends in a pale growing point."""
    if depth is None:
        length, r, depth = length * 0.86, r * 1.05, 4
    d = norm(d)
    side = norm(np.cross(d, (0, 1, 0.01)))
    bend = side * rs.uniform(-0.3, 0.3)
    pts = np.array([np.asarray(at) + d * length * t + bend * length * t * t for t in np.linspace(0, 1, 9)])
    hue = mix(col(color), col(tip), {4: 0.0, 3: 0.12, 2: 0.3, 1: 0.45}[depth])
    g.tube(pts, lambda t: r * (1 - 0.26 * t) * (1 + 0.05 * math.sin(t * 23)), hue, rough=0.38, tip=tip if depth == 1 else None, sides=14)
    g.ball(pts[-1], r * (0.80 if depth == 1 else 0.76), '#FFF4E6' if depth == 1 else hue, rough=0.35)
    u, v, w = g.basis(d)
    for i in range(int(length / 0.020)):
        t, a = rs.uniform(0.05, 0.95), rs.uniform(0, TAU)
        c = pts[0] + (pts[-1] - pts[0]) * t + bend * length * (t * t - t)
        g.ball(c + (u * math.cos(a) + v * math.sin(a)) * r * (0.97 - 0.26 * t), r * 0.17, mix(hue, col('#FFF0DC'), 0.55), rough=0.4)
    if depth > 1:
        for s in (-1, 1):
            nd = norm(d + side * s * rs.uniform(0.35, 0.72) + np.array([0, rs.uniform(-0.3, 0.2), 0.10]))
            branch(pts[-1] - d * r * 0.2, nd, length * rs.uniform(0.60, 0.84), r * 0.74, color, tip, rs, depth - 1)


G.branch = branch


def make_rare(tier, meta):
    """The stone has parted along a line of its own. Its walls show the agate, and blue quartz has grown across the gap."""
    how = G.CRACK[tier]
    f, deep, line = G.block(tier), G.depth_of(tier), how['line']
    wz, ww = np.array(how['wide']).T
    ww = np.where(ww > 0, ww * 1.15 + 0.022, 0)

    def side(p):
        return line(p) + 0.03 * fbm(p, 4.5, 2, 80 + tier) + 0.010 * fbm(p, 13, 2, 81)

    def gap(p):
        return np.interp(p[:, 2], wz, ww) - np.abs(side(p))

    hue = PALE if tier == 8 else RARE
    b = Body(lambda p: smax(f(p), gap(p), 0.010), STEP, soft=0.4)
    s, wide, k = np.sign(side(b.p)), gap(b.p), deep(b.p)
    paint = skin(tier, b)
    on = smooth(-0.008, -0.016, f(b.p)) * smooth(-0.03, -0.012, wide)
    cut_face(tier, paint, on, k / 0.17)
    heart = smooth(0.165, 0.185, k) * on
    paint.aga[:, 1] *= 1 - heart
    paint.put(heart, '#0A2E9C', rough=0.3, emit='#0A3AC8', k=0.35)
    lip = smooth(-0.19 if tier == 8 else -0.13, -0.03, wide) * (1 - on)               # burnt or bruised beside the break: the blue stands against it
    paint.put(lip * (0.95 if tier == 8 else 0.85 if tier == 6 else 0.45), '#070B1E' if tier != 9 else '#5A3A34', rough=0.6)
    paint.emit = paint.emit * (1 - lip * 0.85)[:, None]
    foot = np.array([how.get('foot', 0.0), 0, -0.9])

    def part(p, s):
        a = s * how['gape']
        c, d = np.cos(a), np.sin(a)
        q = p - foot
        return np.stack([q[:, 0] * c + q[:, 2] * d, q[:, 1], -q[:, 0] * d + q[:, 2] * c], 1) + foot

    where = part(b.p, s)
    g.mesh(where, b.f, paint, stone(tier), normals=b.n)
    G.trim_parted(tier, Glass(1), side, part, lambda p: gap(p) > -0.09)
    x, y = Cut(tier * 7 + 2), Cut(tier * 7 + 3)
    rs = x.rs
    walls = np.where((np.abs(wide) < 0.016) & (k > 0.05) & (k < 0.30) & (b.n @ g.TOCAM > -0.35))[0]
    rs.shuffle(walls)
    kept, girth = np.zeros((0, 3)), np.zeros(0)
    for size, apart, n in ((1.0, 0.135, 60), (0.62, 0.075, 150)):
        put = 0
        for i in walls:
            p = where[i]
            if put == n:
                break
            if len(kept) and np.min(np.sum((kept - p) ** 2, 1) / (0.5 * (girth + apart)) ** 2) < 1:
                continue
            put += 1
            kept, girth = np.vstack([kept, p]), np.append(girth, apart)
            room = float(np.interp(b.p[i, 2], wz, ww)) + 0.035
            out = norm(b.n[i] * rs.uniform(0.35, 0.8) + g.TOCAM * 0.55 + (0, 0, rs.uniform(0.0, 0.8)))
            y.add(p - out * 0.03, out, size * room * rs.uniform(1.7, 2.6) + 0.04, size * min(0.066, room * 0.5) * rs.uniform(0.8, 1.2), *hue, glow=0.6, tip=False, point=1.5)
    seen = g.project(where)
    ring = np.where((np.abs(wide) < 0.03) & (k > 0.03) & (k < 0.10) & (where[:, 1] < 0.25))[0]
    for (px, py), way, n, long in how['points']:
        root = where[ring[np.argmin(np.hypot(seen[ring, 0] - px, seen[ring, 1] - py))]]
        way = norm(np.array(way) * (1, 0.7, 1))
        u, v, w = g.basis(way)
        for j in range(n):
            a = j * 2.4 + tier
            off = 0 if j == 0 else 0.055 + 0.014 * j
            fan = u * math.cos(a) + v * math.sin(a)
            x.add(root + fan * off * 0.8 - w * 0.09, norm(w + fan * off * 4.6), long * (1.5 if j == 0 else rs.uniform(0.6, 1.1)) + 0.10,
                  0.088 if j == 0 else rs.uniform(0.044, 0.066), *hue, glow=0.65, tip=j < 3, point=1.7)
    more = 1.12 if tier == 8 else 1.0
    y.build(glow=1.0 * more, thick=0.11 * more, milk=0.08)
    x.build(glow=1.0 * more, thick=0.15 * more, milk=0.06)
    edge = np.where((np.abs(wide) < 0.012) & (k > 0.02) & (k < 0.09) & (b.n @ g.TOCAM > -0.1) & (np.interp(b.p[:, 2], wz, ww) > 0.035))[0]
    pts = np.random.RandomState(3).choice(edge, min(len(edge), 1500), False)
    sugar(where[pts], b.n[pts], 0.0095, '#5FA8FF', '#F2FBFF', tier)
    core = Body(lambda p: smax(0.24 - deep(p), np.abs(side(p)) - 0.12, 0.03), 0.03)
    glow = Paint(len(core.p), '#0A3FA8', 0.3)
    glow.emit[:] = col('#2A8CFF') * 0.8
    g.mesh(core.p, core.f, glow, solid(0.0, 0.2, 1.6))
    front = ring[where[ring, 1] < np.quantile(where[ring, 1], 0.6)]
    front = front[np.argsort(-where[front, 2])]
    course = [np.median(seen[part_], axis=0) for part_ in np.array_split(front, 11)]
    meta['fx'][f'{tier}-rare'] = {'veins': [g_flat(course)], 'tips': g_flat(g.project(np.array(x.tips))), 'win': [], 'spots': G.spots(b, 9)}


# the crown: which side of the stone it bursts from, how tall and how thick its points are, how pointed
CROWN = {6: (1, 0.80, 0.125, 1.7), 7: (0, 0.64, 0.125, 1.3), 8: (-1, 0.70, 0.135, 1.5), 9: (1, 0.76, 0.115, 1.6)}


def make_epic(tier, meta):
    """A pocket has burst open in the crown of the stone: shards of the shell stand round it, and amethyst grows out of it."""
    way, long, wide, point = CROWN[tier]
    f, deep = G.block(tier), G.depth_of(tier)
    lean = way * 0.62
    root = hit(f, (lean, -0.42, 1.0))
    axis = norm((way * 0.40, -0.16, 1.0))
    out = norm(root)
    bed = root - out * 0.10

    def mouth(p):
        """Below zero inside the pocket; its rim is broken in corners."""
        q = p - bed
        h = q @ out
        r = np.linalg.norm(q - np.outer(h, out), axis=1)
        f1, f2, one = cells(p, 5.0, 170 + tier)
        return np.sqrt(r * r + (np.minimum(h, 0) * 1.7) ** 2) - (0.27 + 0.10 * (one - 0.5) + 0.05 * fbm(p, 4, 2, 171))

    b = Body(lambda p: smax(f(p) - 0.030 * smooth(0.16, 0.0, np.abs(mouth(p))), -mouth(p), 0.010), STEP, soft=G.SOFT.get(tier, 0) * 0.6)
    paint = skin(tier, b)
    m, k = mouth(b.p), np.maximum(-f(b.p), 0)
    on = smooth(0.022, 0.008, m) * smooth(-0.016, -0.004, f(b.p))
    on = smooth(0.022, 0.008, m)
    cut_face(tier, paint, on, 0.05 + k / 0.13)
    paint.aga[:, 1] *= 1 - smooth(0.115, 0.135, k)
    paint.put(on * smooth(0.115, 0.135, k), '#5A12B0', rough=0.3, emit='#9A30FF', k=0.45)
    near = m + 0.05 * fbm(b.p, 5, 2, 91)
    paint.put(smooth(0.20, 0.02, near) * (1 - on) * 0.55, '#2A0A4C')
    f1, f2, _ = cells(b.p + 0.05 * fbm(b.p, 3, 2, 92)[:, None], 2.6, 40 + tier)
    vein = (1 - smooth(0.012, 0.05, f2 - f1)) * smooth(0.36, 0.06, near) * (1 - on)
    paint.put(vein, '#E2A8FF', emit='#A848FF', k=0.9)
    g.mesh(b.p, b.f, paint, stone(tier), normals=b.n)
    x, y = Cut(tier * 11 + 4), Cut(tier * 11 + 5)
    rs = np.random.RandomState(tier * 3 + 1)
    rows = [(0.0, 0.0, 1.0, 1.15), (-0.20, -0.05, 0.80, 0.86), (0.23, -0.02, 0.70, 0.95), (-0.42, 0.0, 0.52, 0.72), (0.46, -0.06, 0.50, 0.62),
            (-0.09, -0.34, 0.50, 0.78), (0.17, -0.38, 0.40, 0.66), (0.40, -0.32, 0.32, 0.55), (-0.36, -0.30, 0.36, 0.6), (0.08, 0.2, 0.62, 0.7)]
    for u, v, ln, w in rows:
        to = norm(axis + np.array([u * 1.2, v * 1.3, -abs(u) * 0.25]))
        at = bed + np.array([u * 0.42, v * 0.40 - 0.03, -abs(u) * 0.12])
        ln = ln * long * rs.uniform(0.94, 1.05) + 0.09
        x.add(at, to, ln, wide * w, *EPIC, glow=0.45, point=point)
    lining = np.where((np.abs(m) < 0.012) & (k > 0.03))[0]
    rs.shuffle(lining)
    kept = np.zeros((0, 3))
    for i in lining:
        p = b.p[i]
        if len(kept) == 70:
            break
        if len(kept) and np.min(np.sum((kept - p) ** 2, 1)) < 0.055 ** 2:
            continue
        kept = np.vstack([kept, p])
        to = norm(axis * 0.8 + b.n[i] * 0.4 + (p - bed) * 1.2 + rs.normal(size=3) * 0.2)
        y.add(p - to * 0.02, to, rs.uniform(0.10, 0.22), wide * rs.uniform(0.24, 0.42), *EPIC, glow=0.45, tip=False, point=1.5)
    y.build(glow=1.0, thick=0.10, milk=0.07)
    x.build(glow=1.0, thick=0.17, milk=0.05)
    rim = np.where((np.abs(m) < 0.03) & (k < 0.07) & (k > 0.004))[0]
    pts = np.random.RandomState(4).choice(rim, min(len(rim), 1300), False)
    sugar(b.p[pts], b.n[pts], 0.009, '#B060F0', '#FBEFFF', tier)
    lamp(bed + out * 0.10, '#C070FF', 7.0, 0.05)
    G.trim_clear(tier, Glass(1), root)
    tips = sorted(g.project(np.array(x.tips)).tolist(), key=lambda t: t[1])[:8]
    meta['fx'][f'{tier}-epic'] = {'veins': [], 'tips': g_flat(tips), 'win': [], 'spots': G.spots(b, 9)}


def make_mythic(tier, meta):
    """The shell has come apart into plates that float off a sun of golden quartz."""
    G.whole_skin()
    f, deep = G.block(tier), G.depth_of(tier)
    seeds = fib(15, 4 + tier, 0.16)
    gone = int(np.argmax(seeds @ norm((0.30, -1.0, 0.22))))

    def which(p):
        d = norm(p - (0, 0, -0.05)) + 0.07 * np.stack([fbm(p, 2.6, 2, s) for s in (95, 96, 97)], 1) + 0.02 * np.stack([fbm(p, 9, 2, s) for s in (98, 99, 100)], 1)
        dot = d @ seeds.T
        two = np.partition(dot, -2, axis=1)[:, -2:]
        return np.argmax(dot, 1), (two[:, 1] - two[:, 0]) * np.linalg.norm(p, axis=1) * 0.75

    def plates(p):
        who, wall = which(p)
        shell = smax(smax(f(p), deep(p) - 0.19, 0.016), 0.014 - wall, 0.012)
        return np.where(who == gone, np.maximum(shell, 0.03), shell)

    b = Body(plates, STEP, soft=G.SOFT.get(tier, 0) * 0.6)
    who, wall = which(b.p)
    paint = skin(tier, b)
    k = deep(b.p)
    cut_face(tier, paint, smooth(-0.012, -0.022, f(b.p)) * smooth(0.034, 0.022, wall), k / 0.17)
    under = smooth(0.165, 0.18, k)
    paint.aga[:, 1] *= 1 - under
    paint.put(under, '#D87010', rough=0.3, metal=0.0, emit='#FF9A20', k=0.22)
    rs = np.random.RandomState(tier + 50)
    off = np.array([s * rs.uniform(0.13, 0.19) + (0, 0, 0.05 + 0.14 * max(0, s[2])) for s in seeds])
    turn = [rot(norm(rs.normal(size=3)), rs.uniform(-0.13, 0.13)) for _ in seeds]
    small, out = 0.83, np.empty_like(b.p)      # so that the plates still fit into the picture
    for i in range(len(seeds)):
        m = who == i
        if m.any():
            mid = b.p[m].mean(0)
            out[m] = (((b.p[m] - mid) @ turn[i]) + mid) * small + off[i]
            b.n[m] = b.n[m] @ turn[i]
    lift = np.array([0, 0, 0.02])
    g.mesh(out + lift, b.f, paint, stone(tier), normals=b.n)
    edge = np.where((k > 0.15) & (k < 0.19) & (wall > 0.012))[0]
    pts = rs.choice(edge, min(len(edge), 1800), False)
    sugar((out + lift)[pts], b.n[pts], 0.0085, '#FFB040', '#FFF8DC', tier)
    d = fib(400, 3)
    heart = Paint(400, '#FFB020', 0.4)
    heart.emit[:] = col('#FFB63A')
    from scipy.spatial import ConvexHull
    hull = ConvexHull(d).simplices
    flip = np.einsum('ij,ij->i', np.cross(d[hull[:, 1]] - d[hull[:, 0]], d[hull[:, 2]] - d[hull[:, 0]]), d[hull[:, 0]]) < 0
    hull[flip] = hull[flip][:, ::-1]
    g.mesh(d * 0.27 + lift, hull, heart, solid(0.0, 0.0, 1.0))
    x = Cut(tier * 9)
    for i, d in enumerate(fib(54, 7, 0.16)):
        big = i % 4 == 0
        x.add(d * 0.20 + lift, norm(d + x.rs.normal(size=3) * 0.12), x.rs.uniform(0.44, 0.58) if big else x.rs.uniform(0.26, 0.40), x.rs.uniform(0.10, 0.13) if big else x.rs.uniform(0.055, 0.085),
              *FIRE, glow=0.75, tip=d[1] < 0, point=1.5)
    x.build(glow=1.1, thick=0.26, milk=0.12)
    y = Glass(tier)
    for i in range(9):
        a = i * 2.4 + 0.5
        c = np.array([math.cos(a) * rs.uniform(0.98, 1.12), rs.uniform(-0.4, 0.1), math.sin(a) * rs.uniform(0.72, 0.95) + 0.1])
        y.add(c, norm(rs.normal(size=3)), rs.uniform(0.09, 0.15), rs.uniform(0.028, 0.045), *FIRE, glow=0.5, point=1.4)
    y.build(glow=1.2, thick=0.12, milk=0.2)
    for at in ((0.25, -0.75, 0.2), (-0.45, -0.5, -0.45), (-0.3, -0.4, 0.65)):
        lamp(np.array(at) * 0.75, '#FFB850', 3.0, 0.1)
    mid = g.project((seeds[gone] * 0.5 + lift)[None])[0]
    meta['fx'][f'{tier}-mythic'] = {'veins': [], 'tips': g_flat(g.project(np.array(y.tips))), 'win': g_flat([mid[0], mid[1], 0.34, 0.32]), 'spots': G.spots(b, 9)}


def jewel(at, axis, r, deep, pale):
    """A brilliant: a closed body of glass, its pavilion behind it, a mirror of gold under it."""
    u, v, w = g.basis(axis)
    at = np.asarray(at, float)
    ring = lambda k, h, off, n=16: [at + (u * math.cos((i + off) * TAU / n) + v * math.sin((i + off) * TAU / n)) * r * k + w * r * h for i in range(n)]
    rows = [ring(0.05, -0.50, 0), ring(1.0, -0.04, 0), ring(1.0, 0.06, 0), ring(0.80, 0.34, 0.5), ring(0.54, 0.48, 0)]
    pts, faces, tone, own = [], [], [], []
    dc, pc = lin(col(deep)), lin(col(pale))

    def face(c, k):
        n = norm(np.cross(c[1] - c[0], c[2] - c[0]))
        lit = float(n @ norm((-0.62, -0.5, 0.6)))
        s = len(pts)
        pts.extend(c), faces.append(list(range(s, s + len(c))))
        flash = [0.25, 1.0, 0.45, 0.75][(len(faces) * 7) % 4]        # neighbours never shine alike: that is what a cut stone is
        tone.extend([(np.sqrt(dc) * 0.9 + pc * 0.1) * (0.35 + 0.8 * flash)] * len(c))
        own.extend([dc * (0.10 + 0.55 * flash) + pc * 0.85 * k * (flash > 0.7) * max(0, lit) ** 1.5] * len(c))

    for a, b_ in zip(rows, rows[1:]):
        for i in range(16):
            j = (i + 1) % 16
            face([a[i], a[j], b_[i]], 1), face([a[j], b_[j], b_[i]], 1)
    face(rows[0][::-1], 0)
    for i in range(8):       # the table, broken up by the star that is seen through it
        face([at + w * r * 0.48, rows[-1][i * 2], rows[-1][i * 2 + 1], rows[-1][(i * 2 + 2) % 16]], 0.9)
    paint = Paint(len(pts), '#000000', 0.03)
    srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - 0.055)
    paint.col, paint.emit, paint.gro = srgb(np.clip(np.array(tone), 0, 1)), srgb(np.clip(np.array(own), 0, 1)), np.zeros((len(pts), 3))
    mesh(pts, faces, paint, glass(deep, round(r * 1.6, 3), 0.04, 1.0, 1.75), soft=False)
    g.ball(at - w * r * 0.2, r * 1.02, '#FFD070', rough=0.2, metal=1.0, axis=w, squash=0.35)


G.jewel = jewel
_golden = G.make_golden


def make_golden(tier, meta):
    """Poured gold, as in art/geodes.py, on the new stone: struck, scratched and dark in its folds."""
    real = g.surface
    g.surface = lambda *a, **k: gold_on(tier)
    try:
        _golden(tier, meta)
    finally:
        g.surface = real


def gold_on(tier):
    key = ('gold', tier)
    if key in g._mats:
        return g._mats[key]
    w = Web('gold')
    pbr = w.split(w.attr('pbr'))
    big, sand, scratch = w.noise(8.0, 6.0, 0.6), w.noise(70.0, 2.0), w.noise(12.0, 4.0, 0.7, (1.0, 1.0, 9.0), 1.0)
    d, _ = w.cells(9.0)
    ao = w.N.new('ShaderNodeAmbientOcclusion')
    ao.samples, ao.inputs['Distance'].default_value = 6, 0.2
    old = w.fit(ao.outputs['AO'], 0.25, 0.9, 1.0, 0.0)
    tone = w.scale(w.attr('col'), w.fit(big, 0.32, 0.68, 0.86, 1.10))
    w.link(w.mix(w.math('MULTIPLY', old, 0.72), tone, '#5A2408'), w.p.inputs['Base Color'])
    rough = w.math('ADD', w.math('ADD', pbr[0], w.math('MULTIPLY', w.math('SUBTRACT', scratch, 0.5), 0.4)), w.math('MULTIPLY', old, 0.2))
    w.link(w.math('MAXIMUM', rough, 0.07), w.p.inputs['Roughness'])
    w.link(pbr[1], w.p.inputs['Metallic'])
    w.link(w.attr('emi'), w.p.inputs['Emission Color'])
    w.p.inputs['Emission Strength'].default_value = 2.0
    w.p.inputs['Coat Weight'].default_value = 0.25
    height = w.math('ADD', w.math('MULTIPLY', w.fit(d, 0.0, 0.7), 0.22), w.math('ADD', w.math('MULTIPLY', big, 0.5), w.math('MULTIPLY', sand, 0.07)))
    w.bump(height, 0.75, 0.016)
    g._mats[key] = w.m
    return w.m


def make_scars(tier, meta):
    """Three wounds, one for each blow: a chip knocked out of the stone, down through its bands to the druse."""
    f, deep = G.block(tier), G.depth_of(tier)
    places = []
    for (x, y), r in G.SCARS:
        start = np.array([x - g.SHIFT[0], 0, -y / g.UP[2] - g.SHIFT[2]])
        ray = start + np.outer(np.linspace(1.6, -0.6, 500), g.TOCAM)
        places.append((ray[int(np.argmax(f(ray) < 0))], *g.basis(g.TOCAM), r))

    def wound(p, i):
        at, u, v, w, r = places[i]
        q = p - at
        a, b, c = q @ u, q @ v, q @ w
        f1, _, one = cells(p, 7.0, 180 + i)
        return (np.sqrt((a / r) ** 2 + (b / (r * 0.82)) ** 2 + (c / (r * 0.70)) ** 2) * (1 + 0.45 * fbm(p, 4.2, 2, 70 + i) + 0.16 * (one - 0.5)) - 1) * r * 0.6

    def hurt(p):
        d = f(p)
        for i in range(3):
            d = smax(d, -wound(p, i), 0.010)
        return d

    b = Body(hurt, STEP, soft=G.SOFT.get(tier, 0) * 0.6)
    paint = skin(tier, b)
    below = np.maximum(-f(b.p), 0)
    chips = np.array([wound(b.p, i) for i in range(3)])
    chip = chips.min(0)
    on = smooth(0.014, 0.003, chip) * smooth(0.004, 0.012, below)
    cut_face(tier, paint, on, 0.05 + below / 0.10)
    deepc, pale = DRUSE[tier]
    core = on * smooth(0.090, 0.104, below)
    paint.aga[:, 1] *= 1 - core
    paint.put(core, deepc, rough=0.3, emit=deepc, k=0.35)
    g.mesh(b.p, b.f, paint, stone(tier), normals=b.n)
    dress(tier, Glass(1))
    floor = np.where((below > 0.080) & (chip < 0.004))[0]
    rs = np.random.RandomState(tier)
    x = Glass(tier + 60)
    kept = np.zeros((0, 3))
    rs.shuffle(floor)
    for i in floor:
        p = b.p[i]
        if len(kept) and np.min(np.sum((kept - p) ** 2, 1)) < 0.05 ** 2:
            continue
        kept = np.vstack([kept, p])
        to = norm(b.n[i] + rs.normal(size=3) * 0.3)
        x.add(p - to * 0.01, to, rs.uniform(0.05, 0.10), rs.uniform(0.018, 0.034), deepc, pale, glow=0.4, tip=False)
    x.build(glow=1.2, thick=0.10, milk=0.18)
    masks = [g.project(b.p[(chips[i] < 0.03) & (b.n @ g.TOCAM > -0.2)]) for i in range(3)]
    pic = g.photograph(f'{tier}-hurt', bloom=0.3, ink=0, rim=0)
    whole, size = np.asarray(pic).astype(float), pic.width
    folder = g.SCRATCH or os.path.join(rig.ASSETS, 'geode')
    os.remove(os.path.join(folder, f'{tier}-hurt.webp'))
    nd = g.ndimage
    for i, pts in enumerate(masks):
        m = np.zeros((size, size))
        px = ((pts + (g.VIEW / 2, g.TOP)) / g.VIEW * size).astype(int)
        px = px[(px >= 0).all(1) & (px < size).all(1)]
        m[px[:, 1], px[:, 0]] = 1
        s_ = size / 640
        m = nd.binary_closing(m, iterations=max(1, int(4 * s_)))
        m = nd.gaussian_filter(nd.binary_dilation(m, iterations=max(1, int(3 * s_))).astype(float), 1.6 * s_)
        out = whole.copy()
        out[..., 3] *= np.clip(m * 1.2 - 0.1, 0, 1)
        out[out[..., 3] < 1] = 0
        g.Image.fromarray(out.astype(np.uint8), 'RGBA').save(os.path.join(folder, f'{tier}-scar{i + 1}.webp'), 'WEBP', quality=76, alpha_quality=80, method=6)


for name in ('common', 'rare', 'epic', 'mythic', 'golden', 'half', 'bowl', 'scars'):
    setattr(G, f'make_{name}', globals()[f'make_{name}'])


# ====================================================================== running it
def shoot(tier, kind, meta, size, samples):
    G.HOLES4, G.BORED = list(G.ALL_HOLES[0]), list(G.ALL_HOLES[1])
    G._depths.clear()
    scene = g.stage(size, samples, THREADS)
    c = scene.cycles
    c.max_bounces, c.transmission_bounces, c.glossy_bounces, c.diffuse_bounces, c.transparent_max_bounces, c.volume_bounces = 9, 8, 3, 2, 6, 0
    c.sample_clamp_indirect, c.caustics_refractive, c.caustics_reflective = 6.0, False, False
    c.adaptive_threshold = 0.03
    if kind in ('golden', 'studded'):
        g.light_from('gold')
    elif tier == 8:
        g.light_from('night')
    elif tier == 7:
        g.light_from('court')
    G.settle(tier)
    getattr(G, f'make_{kind}')(tier, meta)
    if kind == 'scars':
        return
    bloom = {'common': 0.4 if tier in (6, 8) else 0.0, 'rare': 0.85 if tier == 8 else 0.6, 'epic': 0.45, 'mythic': 0.5}.get(kind, 0.0)
    g.photograph(f'{tier}-{kind}', bloom=bloom, quality=QUALITY.get(kind, 77), ink=6.5 if kind == 'golden' else 4.0, bright=1.05 if kind in ('half', 'bowl') and tier in (6, 8) else 1.0)


QUALITY = {'golden': 74}



def join(other):
    """Take places 6 to 9 from another copy of geodeMeta.ts into the one here: two branches write its single line."""
    import json
    import re
    found = json.loads(re.search(r'= (\{.*\});', open(other).read(), re.S).group(1))
    mine = lambda d: {k: v for k, v in d.items() if k[0] in '6789'}
    fresh = {key: mine(found[key]) for key in ('outline', 'fx', 'half', 'bowl')}
    G.save_meta({**fresh, 'trait': {key: mine(found['trait'][key]) for key in ('gems', 'armor')}})


def main(args):
    global STEP
    if args[:1] == ['--join']:
        return join(args[1])
    size, samples = SIZE, 28
    if '--quick' in args:
        size, samples, STEP, G.QUICK = 320, 14, 0.016, True
    if '--mid' in args:
        size, samples, STEP, G.QUICK = 640, 20, 0.0105, True
    G.LITTLE = STEP
    for a in [a for a in args if not a.startswith('--')]:
        t, _, k = a.partition(':')
        for kind in [k] if k else G.KINDS:
            meta = {'outline': {}, 'fx': {}, 'half': {}, 'bowl': {}, 'trait': {}}
            shoot(int(t), kind, meta, size, samples)
            if not G.QUICK:
                G.save_meta(meta)


if __name__ == '__main__':
    main(sys.argv[1:])
