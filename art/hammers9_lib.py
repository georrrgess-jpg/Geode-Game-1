"""What version 9 adds to the hammers' workshop (art/hammers9.py): drawn engravings that become relief, patina and
inlay in the metal, damascened steel, cut stones of real glass, wound and stitched leather, and a studio with more dark in it.

Lengths are the "units" of hammers_lib. An engraving is drawn flat with PIL (`Etch`), saved beside the frames and laid on a
surface by a map: ('drum', length) round a lathe that was turned with along_x, ('upright', z0, z1) round a haft, or
('plane', a, b, width, height) for two of the object's own axes. Its red channel is the line, green its height, blue the
dark that gathers beside it.
"""
import math
import os
import random

import bpy
from mathutils import Vector
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

import rig
import hammers_lib as L
import turntable as table
from hammers_lib import U, V

PX = 11          # pixels of an engraving to one unit
FACING = -28.0
_made = [0]


# ---------------------------------------------------------------- drawing
class Etch:
    """A flat drawing in units, origin at the lower left. `wrap` repeats it over the upper and lower edge."""

    def __init__(self, w, h, wrap=False):
        self.w, self.h, self.wrap = w, h, wrap
        self.img = Image.new('L', (max(2, round(w * PX)), max(2, round(h * PX))), 0)
        self.d = ImageDraw.Draw(self.img)

    def _at(self, x, y):
        return x * PX, (self.h - y) * PX

    def _off(self):
        return (0, self.h, -self.h) if self.wrap else (0,)

    def dot(self, x, y, r, v=255):
        for o in self._off():
            px, py = self._at(x, y + o)
            self.d.ellipse((px - r * PX, py - r * PX, px + r * PX, py + r * PX), fill=v)

    def ring(self, x, y, r, w, v=255):
        self.dot(x, y, r + w / 2, v)
        self.dot(x, y, r - w / 2, 0 if v else 255)

    def poly(self, pts, v=255):
        for o in self._off():
            self.d.polygon([self._at(x, y + o) for x, y in pts], fill=v)

    def line(self, pts, w, v=255, w1=None, closed=False):
        """A stroke through the points, tapering from w to w1."""
        w1 = w if w1 is None else w1
        if closed:
            pts = [*pts, pts[0]]
        n = len(pts) - 1
        for i, (a, b) in enumerate(zip(pts, pts[1:])):
            steps = max(1, int(math.dist(a, b) * PX / 2.5))
            for k in range(steps + 1):
                t = k / steps
                r = (w + (w1 - w) * (i + t) / n) / 2
                self.dot(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, r, v)

    def leaf(self, x, y, ang, long, wide, rib=True, curl=0.25, v=255):
        c, s = math.cos(ang), math.sin(ang)
        a, b, mid = [], [], []
        for i in range(15):
            t = i / 14
            hw = wide / 2 * math.sin(math.pi * t ** 0.75) ** 0.8
            px, py = long * t, curl * long * t * t
            a.append((x + px * c - (py + hw) * s, y + px * s + (py + hw) * c))
            b.append((x + px * c - (py - hw) * s, y + px * s + (py - hw) * c))
            mid.append((x + px * c - py * s, y + px * s + py * c))
        self.poly(a + b[::-1], v)
        if rib:
            self.line(mid[1:11], 0.45, 0 if v else 255, 0.2)

    def spiral(self, x, y, r, start, turns, turn=1, w=1.5, w1=0.7, leaves=5, bud=1.5):
        """A scroll that winds inwards, leaflets on its outer side and a bud in its eye."""
        pts, n = [], int(26 * turns)
        for i in range(n + 1):
            t = i / n
            rr = r * (1 - 0.78 * t ** 0.85)
            a = start + turn * t * turns * math.tau
            pts.append((x + rr * math.cos(a), y + rr * math.sin(a)))
        self.line(pts, w, 255, w1)
        self.dot(*pts[-1], bud)
        for k in range(leaves):
            i = int(n * (0.08 + 0.5 * k / max(1, leaves)))
            p, q = pts[i], pts[i + 1]
            a = math.atan2(q[1] - p[1], q[0] - p[0]) - turn * 0.75
            self.leaf(*p, a, r * (0.62 - 0.05 * k), r * 0.3, r > 5, turn * 0.35)
        return pts

    def rinceau(self, x0, x1, y0, y1, waves, w=1.5, flip=1):
        """A running scroll between two edges: a wandering stem with a spiral in every hollow."""
        h, m = y1 - y0, (y0 + y1) / 2
        half = (x1 - x0) / waves
        amp = h * 0.36
        self.line([(x0 + (x1 - x0) * i / 120, m + flip * amp * math.sin(math.pi * waves * i / 120)) for i in range(121)], w)
        for i in range(waves):
            s = flip * (1 if i % 2 == 0 else -1)
            r = min(half * 0.40, h * 0.40)
            self.spiral(x0 + (i + 0.54) * half, m - s * h * 0.07, r, math.pi * (0.92 if s > 0 else 1.08), 1.35, -s, w * 0.95, w * 0.6,
                        4, r * 0.24)
            for side, k in ((1, 0.16), (-1, 0.95)):
                x = x0 + (i + k) * half
                y = m + s * amp * math.sin(math.pi * k)
                self.leaf(x, y, (math.pi / 2 - 0.7) * s * side + (0 if side > 0 else 0.2), h * 0.24, h * 0.11, h > 14, 0.3 * s)

    def rope(self, x0, x1, y0, y1, pitch=2.6, w=1.1):
        """A roll of slanting strokes from edge to edge along the longer side."""
        if x1 - x0 > y1 - y0:
            n = max(1, round((x1 - x0) / pitch))
            for i in range(n):
                x = x0 + (i + 0.5) * (x1 - x0) / n
                self.line([(x - pitch * 0.42, y0), (x + pitch * 0.42, y1)], w)
        else:
            n = max(1, round((y1 - y0) / pitch))
            for i in range(n):
                y = y0 + (i + 0.5) * (y1 - y0) / n
                self.line([(x0, y - pitch * 0.42), (x1, y + pitch * 0.42)], w)

    def beads(self, x0, y0, x1, y1, pitch, r):
        n = max(1, round(math.dist((x0, y0), (x1, y1)) / pitch))
        for i in range(n):
            t = (i + 0.5) / n
            self.dot(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r)

    def braid(self, x0, x1, y0, y1, waves, w=2.0, strands=2):
        """Knotwork: strands that pass over and under each other."""
        m, amp = (y0 + y1) / 2, (y1 - y0) / 2 - w / 2
        f = lambda k, x: m + amp * math.sin(math.pi * waves * (x - x0) / (x1 - x0) + math.tau * k / strands)
        n = waves * 24
        for part in range(waves * 2):
            for k in sorted(range(strands), key=lambda k: (k + part // 2) % strands):
                pts = [(x0 + (x1 - x0) * i / n, f(k, x0 + (x1 - x0) * i / n)) for i in range(part * 12 - 1, part * 12 + 14)]
                pts = [p for p in pts if x0 - 0.01 <= p[0] <= x1 + 0.01]
                if len(pts) > 1:
                    self.line(pts, w + 1.5, 0)
                    self.line(pts, w)

    def rosace(self, x, y, r, petals=8, inner=0.3):
        """A turned rose for a striking face."""
        self.ring(x, y, r * 0.95, r * 0.05)
        self.ring(x, y, r * 0.80, r * 0.035)
        for i in range(petals):
            a = math.tau * i / petals
            self.leaf(x + r * inner * 0.9 * math.cos(a), y + r * inner * 0.9 * math.sin(a), a, r * 0.5, r * 0.27, True, 0)
            b = a + math.pi / petals
            self.line([(x + r * inner * math.cos(b), y + r * inner * math.sin(b)), (x + r * 0.62 * math.cos(b), y + r * 0.62 * math.sin(b))], r * 0.045)
            self.dot(x + r * 0.69 * math.cos(b), y + r * 0.69 * math.sin(b), r * 0.045)
        for i in range(petals * 4):
            a = math.tau * i / petals / 4
            self.dot(x + r * 0.875 * math.cos(a), y + r * 0.875 * math.sin(a), r * 0.028)
        self.ring(x, y, r * inner * 0.8, r * 0.05)

    def oakleaf(self, x, y, ang, long, wide, bend=0.15):
        c, s = math.cos(ang), math.sin(ang)

        def on(t, q):
            px, py = long * t, bend * long * math.sin(t * math.pi) + q
            return x + px * c - py * s, y + px * s + py * c
        up, low = [], []
        for i in range(61):
            t = i / 60
            hw = wide / 2 * (math.sin(math.pi * min(1, t ** 0.8 * 0.95 + 0.04)) ** 0.6) * (0.52 + 0.48 * abs(math.sin(t * math.pi * 3.5 + 0.35)) ** 0.7)
            up.append(on(t, hw))
            low.append(on(t, -hw))
        self.poly(up + low[::-1])
        self.line([on(i / 10, 0) for i in range(-2, 10)], 0.9, 0, 0.35)
        for t in (0.2, 0.42, 0.66):
            for q in (-1, 1):
                self.line([on(t, 0), on(t + 0.13, q * wide * 0.3)], 0.5, 0, 0.25)

    def acorn(self, x, y, ang, r):
        c, s = math.cos(ang), math.sin(ang)
        on = lambda a, b: (x + a * c - b * s, y + a * s + b * c)
        self.poly([on(r * 1.75 * math.sin(t) ** 1.0 if t < math.pi / 2 else r * 1.75, 0) if False else on(r * 1.6 * math.sin(t), r * 0.82 * math.cos(t)) for t in
                   [math.pi * i / 20 for i in range(21)]])
        self.line([on(0.1, -r * 0.95), on(0.1, r * 0.95)], 0.5, 0)
        self.poly([on(-r * 0.75 * math.sin(t), r * 1.05 * math.cos(t)) for t in [math.pi * i / 20 for i in range(21)]])
        for b in (-0.5, 0, 0.5):
            self.dot(*on(-r * 0.32, r * b), 0.28, 0)

    def texture(self, soft=0.32, halo=0.55):
        """The three channels as an image of the scene."""
        mask = self.img.filter(ImageFilter.GaussianBlur(0.8))
        high = self.img.filter(ImageFilter.GaussianBlur(soft * PX))
        grown = self.img.filter(ImageFilter.MaxFilter(int(halo * PX) * 2 + 1)).filter(ImageFilter.GaussianBlur(halo * PX * 0.4))
        side = ImageChops.subtract(grown, mask)
        folder = os.path.join(table.SCRATCH, 'etch')
        os.makedirs(folder, exist_ok=True)
        _made[0] += 1
        path = os.path.join(folder, '%d_%d.png' % (os.getpid(), _made[0]))
        Image.merge('RGB', (mask, high, side)).save(path)
        tex = bpy.data.images.load(path)
        tex.colorspace_settings.name = 'Non-Color'
        return tex


# ---------------------------------------------------------------- nodes
def _math(n, l, op, a, b=0.0, c=0.0):
    m = n.new('ShaderNodeMath')
    m.operation = op
    for s, v in zip(m.inputs, (a, b, c)):
        if isinstance(v, bpy.types.NodeSocket):
            l.new(v, s)
        else:
            s.default_value = v
    return m.outputs[0]


def _uv(n, l, how):
    coord = n.new('ShaderNodeTexCoord')
    sep = n.new('ShaderNodeSeparateXYZ')
    l.new(coord.outputs['Object'], sep.inputs[0])
    x, y, z = sep.outputs
    if how[0] == 'drum':
        u = _math(n, l, 'MULTIPLY_ADD', z, 1 / (how[1] * U), 0.5)
        v = _math(n, l, 'MULTIPLY_ADD', _math(n, l, 'ARCTAN2', y, x), -1 / math.tau, 0.25)
    elif how[0] == 'upright':
        u = _math(n, l, 'MULTIPLY_ADD', _math(n, l, 'ARCTAN2', y, x), 1 / math.tau, 0.75 - FACING / 360)
        v = _math(n, l, 'MULTIPLY_ADD', z, 1 / ((how[2] - how[1]) * U), -how[1] / (how[2] - how[1]))
    else:
        axes = dict(x=x, y=y, z=z)
        u = _math(n, l, 'MULTIPLY_ADD', axes[how[1]], 1 / (how[3] * U), 0.5)
        v = _math(n, l, 'MULTIPLY_ADD', axes[how[2]], 1 / (how[4] * U), 0.5)
    join = n.new('ShaderNodeCombineXYZ')
    l.new(u, join.inputs[0])
    l.new(v, join.inputs[1])
    return join.outputs[0]


def _into(l, p, key):
    s = p.inputs[key]
    return s.links[0].from_socket if s.is_linked else s.default_value


def etched(m, art, how, line=None, field=None, depth=0.5, shade=0.85, soot='#1A0A05', tile=False):
    """Lay a drawing on a material. line/field = (colour, light colour, metal, rough) of the drawing and of what lies
    between it, None to leave the material as it is. depth in units, positive stands up, negative is cut in."""
    m = m.copy()   # the plain metal is used elsewhere too
    n, l, p = L._nodes(m)
    tex = n.new('ShaderNodeTexImage')
    tex.image = art.texture()
    tex.interpolation = 'Cubic'
    tex.extension = 'REPEAT' if tile or how[0] != 'plane' else 'CLIP'
    l.new(_uv(n, l, how), tex.inputs['Vector'])
    rgb = n.new('ShaderNodeSeparateColor')
    l.new(tex.outputs['Color'], rgb.inputs[0])
    mask, high, side = rgb.outputs
    base, metal, rough = (_into(l, p, k) for k in ('Base Color', 'Metallic', 'Roughness'))
    if isinstance(base, bpy.types.bpy_prop_array):
        base = tuple(base)
    tone = n.new('ShaderNodeTexNoise')
    tone.inputs['Scale'].default_value = 7.0
    tone.inputs['Detail'].default_value = 4.0
    l.new(L._coords(n, l, (1, 1, 1)), tone.inputs['Vector'])
    for part, fac in ((field, _math(n, l, 'SUBTRACT', 1.0, mask)), (line, mask)):
        if not part:
            continue
        col = L._ramp(n, l, tone.outputs['Fac'], (0.36, part[0]), (0.64, part[1]))
        base = L._mix(n, l, base, col, fac)
        # metal and dullness go with the colour
        metal = _math(n, l, 'ADD', _math(n, l, 'MULTIPLY', metal, _math(n, l, 'SUBTRACT', 1.0, fac)), _math(n, l, 'MULTIPLY', part[2], fac))
        rough = _math(n, l, 'ADD', _math(n, l, 'MULTIPLY', rough, _math(n, l, 'SUBTRACT', 1.0, fac)), _math(n, l, 'MULTIPLY', part[3], fac))
    dark = _math(n, l, 'MULTIPLY', side if depth > 0 or line else high, shade * 0.8)
    l.new(L._mix(n, l, base, soot, dark), p.inputs['Base Color'])
    for key, v in (('Metallic', metal), ('Roughness', rough)):
        if isinstance(v, bpy.types.NodeSocket):
            l.new(v, p.inputs[key])
    bump = n.new('ShaderNodeBump')
    bump.invert = depth < 0
    bump.inputs['Strength'].default_value = 1.0
    bump.inputs['Distance'].default_value = abs(depth) * U
    l.new(high, bump.inputs['Height'])
    before = _into(l, p, 'Normal')
    if isinstance(before, bpy.types.NodeSocket):
        l.new(before, bump.inputs['Normal'])
    l.new(bump.outputs['Normal'], p.inputs['Normal'])
    return m


_plain_worked = L.worked
_binding = L.binding


def worked(*a, **kw):
    """hammers_lib.worked with the traces of use: hands have polished it here and dulled it there, fine scratches run over it."""
    if (kw.get('metal') or 0) > 0.3:
        kw = {**kw, 'dirt': kw.get('dirt', 0.75) * 0.8, 'reach': kw.get('reach', 3.2)}
    m = _plain_worked(*a, **kw)
    n, l, p = L._nodes(m)
    if (kw.get('metal') or 0) < 0.3 and not kw.get('grain'):
        return m
    smudge = n.new('ShaderNodeTexNoise')
    smudge.inputs['Scale'].default_value = 4.5
    smudge.inputs['Detail'].default_value = 6.0
    smudge.inputs['Roughness'].default_value = 0.65
    l.new(L._coords(n, l, (1, 1, 1)), smudge.inputs['Vector'])
    rough = _into(l, p, 'Roughness')
    k = n.new('ShaderNodeMapRange')
    l.new(smudge.outputs['Fac'], k.inputs['Value'])
    k.inputs['From Min'].default_value, k.inputs['From Max'].default_value = 0.35, 0.65
    k.inputs['To Min'].default_value, k.inputs['To Max'].default_value = 0.72, 1.45
    l.new(_math(n, l, 'MULTIPLY', rough, k.outputs[0]), p.inputs['Roughness'])
    if kw.get('grain'):
        # pores: short dark lines along the fibre
        g = kw['grain']
        pore = n.new('ShaderNodeTexNoise')
        pore.inputs['Scale'].default_value = 9.0
        pore.inputs['Detail'].default_value = 3.0
        l.new(L._coords(n, l, tuple(0.55 if q == g else 7.0 for q in 'xyz')), pore.inputs['Vector'])
        dark = L._ramp(n, l, pore.outputs['Fac'], (0.36, 0.72), (0.47, 0.0))
        l.new(L._mix(n, l, _into(l, p, 'Base Color'), a[0], dark), p.inputs['Base Color'])
        high, dist = pore.outputs['Fac'], 0.012
    else:
        scratch = n.new('ShaderNodeTexNoise')
        scratch.inputs['Scale'].default_value = 10.0
        scratch.inputs['Detail'].default_value = 2.0
        l.new(L._coords(n, l, (0.7, 9.0, 5.0)), scratch.inputs['Vector'])
        high, dist = scratch.outputs['Fac'], 0.0035
    b = n.new('ShaderNodeBump')
    b.inputs['Strength'].default_value = 0.6
    b.inputs['Distance'].default_value = dist
    l.new(high, b.inputs['Height'])
    before = _into(l, p, 'Normal')
    if isinstance(before, bpy.types.NodeSocket):
        l.new(before, b.inputs['Normal'])
    l.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def damascus(dark='#1E4484', light='#7FA8E2', edge='#EAF4FF', scale=6.4, twist=5.0, rough=0.3):
    """Steel folded and drawn out many times: dark and bright layers that flow like water."""
    m = worked(dark, light, light, edge=edge, metal=0.62, rough=rough, coat=0.35, strength=0, wear=0.95, dirt=0.7, soot='#0A1020')
    n, l, p = L._nodes(m)
    warp = n.new('ShaderNodeTexNoise')
    warp.inputs['Scale'].default_value = 1.7
    warp.inputs['Detail'].default_value = 1.5
    l.new(L._coords(n, l, (1, 1, 1)), warp.inputs['Vector'])
    push = n.new('ShaderNodeVectorMath')
    push.operation = 'MULTIPLY_ADD'
    l.new(warp.outputs['Color'], push.inputs[0])
    push.inputs[1].default_value = (0.36,) * 3
    l.new(L._coords(n, l, (0.35, 1, 1)), push.inputs[2])
    wave = n.new('ShaderNodeTexWave')
    wave.wave_type, wave.bands_direction = 'BANDS', 'DIAGONAL'
    wave.inputs['Scale'].default_value = scale
    wave.inputs['Distortion'].default_value = twist
    wave.inputs['Detail'].default_value = 1.0
    wave.inputs['Detail Scale'].default_value = 0.6
    l.new(push.outputs[0], wave.inputs['Vector'])
    band = L._ramp(n, l, wave.outputs['Fac'], (0.28, 1.0), (0.62, 0.0))
    # under the wear and the dirt that worked() already laid down
    l.new(L._mix(n, l, _into(l, p, 'Base Color'), dark, _math(n, l, 'MULTIPLY', band, 0.62)), p.inputs['Base Color'])
    b = n.new('ShaderNodeBump')
    b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = 0.5, 0.006
    l.new(wave.outputs['Fac'], b.inputs['Height'])
    before = _into(l, p, 'Normal')
    if isinstance(before, bpy.types.NodeSocket):
        l.new(before, b.inputs['Normal'])
    l.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


# ---------------------------------------------------------------- stones
def gemglass(color, deep=1.0, ior=1.52):
    """Glass that takes its colour from its depth."""
    m = rig.material('stone', '#FFFFFF', rough=0.0, transmission=1.0, ior=ior)
    n, l, p = L._nodes(m)
    vol = n.new('ShaderNodeVolumeAbsorption')
    vol.inputs['Color'].default_value = rig.linear(color)
    vol.inputs['Density'].default_value = 4.5 * deep
    l.new(vol.outputs[0], n['Material Output'].inputs['Volume'])
    return m


def foil(color, power=1.0, r=6.0):
    """What a jeweller lays under a stone: here it is lit, so that the stone burns from inside. Brightest low on the right,
    where light that fell in at the upper left comes out again."""
    m = rig.material('foil', '#000000', rough=1.0)
    n, l, p = L._nodes(m)
    c = rig.linear(color)
    pale = tuple(min(1.0, v * 0.55 + 0.45) for v in c[:3]) + (1,)
    cell = n.new('ShaderNodeTexVoronoi')
    cell.inputs['Scale'].default_value = 3.0 / (r * U)
    l.new(L._coords(n, l, (1, 1, 1)), cell.inputs['Vector'])
    grey = n.new('ShaderNodeSeparateColor')
    l.new(cell.outputs['Color'], grey.inputs[0])
    sep = n.new('ShaderNodeSeparateXYZ')
    l.new(L._coords(n, l, (1 / (r * U),) * 3), sep.inputs[0])
    lean = _math(n, l, 'ADD', _math(n, l, 'MULTIPLY', sep.outputs[0], 0.28), _math(n, l, 'MULTIPLY', sep.outputs[2], -0.34))
    lit = _math(n, l, 'ADD', _math(n, l, 'MULTIPLY_ADD', grey.outputs[0], 0.80, 0.02), lean)
    ramp = n.new('ShaderNodeValToRGB')
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.10, tuple(v * 0.22 for v in c[:3]) + (1,)
    e[1].position, e[1].color = 0.92, pale
    e.new(0.5).color = c
    l.new(lit, ramp.inputs['Fac'])
    l.new(ramp.outputs[0], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = power * 1.25
    return m


def stone_mesh(rx, rz, mat, sides=8, height=0.62, cut='round'):
    """A brilliant facing -Y: table, stars, kites, girdle and pavilion."""
    import bmesh
    bm = bmesh.new()
    h = min(rx, rz) * height

    def ring(k, y, off, n=sides):
        pts = []
        for i in range(n):
            a = math.tau * (i + off) / n
            c, s = math.cos(a), math.sin(a)
            q = 1.0
            if cut == 'cushion':
                q = (abs(c) ** 3.2 + abs(s) ** 3.2) ** (-1 / 3.2)
            elif cut == 'drop':
                q = 1.0 if s < 0 else 1 + 0.42 * s ** 5
                c = c * (1 if s < 0 else 1 - 0.42 * s ** 1.6)
            pts.append(bm.verts.new(V(rx * k * c * q, y, rz * k * s * q)))
        return pts
    top, star = ring(0.56, -h, 0.5), ring(0.82, -h * 0.62, 0.0)
    girdle = ring(1.0, 0.0, 0.0, sides * 2)
    low = ring(1.0, h * 0.06, 0.0, sides * 2)
    deep = ring(0.5, h * 0.34, 0.5)
    culet = bm.verts.new(V(0, h * 0.52, 0))
    bm.faces.new(top)
    for i in range(sides):
        j = (i + 1) % sides
        g = 2 * sides
        bm.faces.new((top[i], star[j], top[j]))
        bm.faces.new((top[i], star[i], star[j])) if False else None
        a, b, c = girdle[2 * i], girdle[(2 * i + 1) % g], girdle[(2 * i + 2) % g]
        bm.faces.new((star[i], a, b))
        bm.faces.new((star[i], b, top[i]))
        bm.faces.new((top[i], b, star[j]))
        bm.faces.new((star[j], b, c))
        la, lb, lc = low[2 * i], low[(2 * i + 1) % g], low[(2 * i + 2) % g]
        bm.faces.new((a, la, lb, b))
        bm.faces.new((b, lb, lc, c))
        bm.faces.new((la, deep[i], lb))
        bm.faces.new((lb, deep[i], lc))
        bm.faces.new((deep[i], deep[j], lc))
        bm.faces.new((deep[i], culet, deep[j]))
    return L.mesh_obj('stone', bm, mat, False)


def stone(rx, rz, color, bezel, at, rot=(0, 0, 0), sides=8, claws=6, power=1.15, cut='round', deep=1.0, trim=None, halo=0):
    """A stone in its setting: seat, bezel, claws, and with halo a ring of that many small beads."""
    r = min(rx, rz)
    shape = (1, 1, 1)
    k = (rz + 0.6) / (rx + 0.6)
    parts = [stone_mesh(rx, rz, gemglass(color, deep * 7.0 / max(5.0, r)), sides, cut=cut)]
    back = L.cyl(1.0, 0.4, foil(color, power, r), at=(0, r * 0.36, 0), rot=(90, 0, 0), bevel=0)
    back.scale = (rx * 1.04, rz * 1.04, 1)
    wall = L.torus(rx + 0.55, 1.15 if r > 3 else 0.8, bezel, at=(0, 0.35, 0), rot=(90, 0, 0), scale=(1, k, 1.5))
    parts += [back, wall]
    if cut == 'drop':
        bpy.data.objects.remove(wall, do_unlink=True)
        parts.pop()
        pts = []
        for i in range(28):
            a = math.tau * i / 28
            c, s = math.cos(a), math.sin(a)
            q = 1.0 if s < 0 else 1 + 0.42 * s ** 5
            c *= 1 if s < 0 else 1 - 0.42 * s ** 1.6
            pts.append(((rx + 0.6) * c * q, 0.2, (rz + 0.6) * s * q))
        parts.append(L.tube(pts, 1.1, bezel, closed=True, res=2))
    for i in range(claws):
        a = math.tau * (i + 0.5) / claws
        c, s = math.cos(a), math.sin(a)
        q = (abs(c) ** 3.2 + abs(s) ** 3.2) ** (-1 / 3.2) if cut == 'cushion' else 1.0
        w = 0.8 + 0.055 * r
        parts.append(L.tube([((rx + 1.0) * c * q, 0.4, (rz + 1.0) * s * q), ((rx + 0.7) * c * q, -r * 0.22, (rz + 0.7) * s * q),
                             ((rx - 0.7) * c * q, -r * 0.40, (rz - 0.7) * s * q)], w, trim or bezel, radii=[1.15, 1.1, 0.8], res=3))
    for i in range(halo):
        a = math.tau * i / halo
        parts.append(L.ball(math.pi * (r + 2.6) / halo * 0.78, trim or bezel, at=((rx + 2.5) * math.cos(a), 0.1, (rz + 2.5) * math.sin(a)), detail=3))
    return L.group(parts, at=at, rot=rot)


# ---------------------------------------------------------------- hides and hafts
def wrap(z0, z1, r0, r1, pitch, hide, thread, lap=1.1):
    """Leather wound up a haft, a row of stitches along the lap of every turn."""
    _binding(z0, z1, r0, r1, pitch, hide, lap=lap)
    turns = abs(z1 - z0) / pitch
    n = int(turns * 9)
    parts = []
    for i in range(1, n):
        t0, t1 = (i - 0.30) / n, (i + 0.30) / n
        pts = []
        for t, b in ((t0, 0.25), ((t0 + t1) / 2, 0.62), (t1, 0.25)):
            zz = z0 + (z1 - z0) * t
            # where the lap of the binding is highest: f = 0.2 of a turn
            a = (0.30 - zz / pitch) * math.tau
            r = r0 + (r1 - r0) * t + lap * 0.86 + b
            pts.append((r * math.cos(a), r * math.sin(a), zz))
        parts.append(L.tube(pts, 0.46, thread, radii=[0.7, 1, 0.7], res=2))
    return parts


# ---------------------------------------------------------------- studio
SKY = [(0.0, '#6A3A1E'), (0.24, '#E08A44'), (0.37, '#7E4A28'), (0.46, '#4E2C1A'), (0.53, '#A87848'), (0.59, '#FFE6B8'), (0.70, '#FFF8E8'),
       (0.76, '#A8886A'), (0.85, '#6A6468'), (0.93, '#DCE4EA'), (1.0, '#F2F6F8')]


def studio():
    """The light of version 9 on a stage of turntable.stage: more dark for metal to mirror, a warm rim from the right."""
    rig.SKIES['smith'] = SKY
    scene = bpy.context.scene
    old = scene.world
    rig._studio(scene, 'smith')
    bpy.data.worlds.remove(old)
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.95
    scene.world.cycles_visibility.transmission = True
    for o in list(scene.collection.objects):
        if o.type != 'LIGHT':
            continue
        x, y, zz = o.location
        d = o.data
        if d.shape == 'RECTANGLE':
            d.energy = 170
        elif x < -4:
            d.energy, d.size = 900, 1.3
        elif x > 4 and y < 0:
            d.energy = 95
        elif x > 4:
            d.energy, d.size = 780, 1.5
            d.color = rig.linear('#FFC68A')[:3]
        else:
            d.energy = 70
    scene.view_settings.exposure = 0.42
    scene.cycles.max_bounces = 12
    scene.cycles.transmission_bounces = 10
    scene.cycles.caustics_refractive = False
    scene.cycles.sample_clamp_indirect = 4.0
    scene.render.threads = int(os.environ.get('SMITH_THREADS', '2'))
    # colour in the denoiser's hands stays crisp with these two to go by
    scene.cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    return scene


def develop(img):
    """The last hand: deeper shadows, a little more bite, crisp edges."""
    a = img.getchannel('A')
    rgb = img.convert('RGB')
    rgb = rgb.point([min(255, max(0, round(255 * ((v / 255) + 0.10 * math.sin((v / 255 - 0.5) * math.tau) * 0.5)))) for v in range(256)] * 3)
    rgb = rgb.filter(ImageFilter.UnsharpMask(radius=max(1.0, img.height / 420), percent=75, threshold=2))
    rgb.putalpha(a)
    return rgb
