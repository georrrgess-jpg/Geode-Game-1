"""The 48 crystal specimens: src/assets/crystal/<id>.webp (256px), and for the Epic and Mythic
ones a sharp src/assets/crystal/hero/<id>.webp (560px) for the discovery reveals. It also writes
src/render/crystalMeta.ts: where the tips of each specimen ended up, so the game's animated
glints land on real points of the stone.

Names, colours and shapes are read from src/data/catalog.ts, so there is one source of truth.

The gems are not lit like ordinary objects. Each facet emits its own painted tone (deep colour,
pure colour, pale, white), with a second layer of shards seen "through" the face, light pooled at
the root of the stone, flashes of a second colour and a thin glossy coat on top. The finish adds
bloom from the gem alone and glints on its points.

    python art/crystals.py [--hero] [--preview DIR] [id ...]
    python art/crystals.py --soften      lets glints that older renders cut at the edge taper out instead
"""
import colorsys
import json
import math
import os
import random
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import rig  # noqa: E402  (imports bpy, which provides mathutils)
import bpy  # noqa: E402
import bmesh  # noqa: E402
from bpy_extras.object_utils import world_to_camera_view  # noqa: E402
from mathutils import Euler, Vector  # noqa: E402
from PIL import Image, ImageChops, ImageDraw, ImageFilter  # noqa: E402
import hammers_lib as H  # noqa: E402
import icons_lib as L  # noqa: E402
from icons_lib import TAU  # noqa: E402

rad = math.radians
SLOT_RARITY = ['COMMON', 'COMMON', 'RARE', 'RARE', 'EPIC', 'MYTHIC']
# (dark, light) rock of each place, after MATERIALS in src/render/geodeShell.ts
STONE = [
    ('#5C647E', '#C3C9D4'), ('#27304A', '#7686A4'), ('#8A3C14', '#F0A344'), ('#2A1A45', '#7A5CA8'),
    ('#27497A', '#9CD0EE'), ('#0D0916', '#4C3C66'), ('#342826', '#8E7C74'), ('#171244', '#6450B4'),
]
BASE_Z = -0.6  # crystals grow from here
TIPS = []  # world positions of gem points, for glints


def catalog():
    src = open(os.path.join(rig.ROOT, 'src', 'data', 'catalog.ts'), encoding='utf-8').read()
    rows = re.findall(r"\['([^']+)', '(#[0-9A-Fa-f]{6})', '(#[0-9A-Fa-f]{6})', '([a-z]+)'\]", src)
    assert len(rows) % 6 == 0, len(rows)
    out = []
    for i, (name, color, color2, shape) in enumerate(rows):
        out.append(dict(id=re.sub(r'[^a-z0-9]+', '-', name.lower()), color=color, color2=color2, shape=shape,
                        tier=i // 6 + 1, slot=i % 6, rarity=SLOT_RARITY[i % 6], seed=i * 17 + 3))
    return out


# ---------- the painted gem ----------


def hsv(h, s, v):
    return L.hexs(colorsys.hsv_to_rgb(h % 1.0, max(0, min(1, s)), max(0, min(1, v))))


def split_hsv(color):
    return colorsys.rgb_to_hsv(*L.rgbf(color))


def is_pale(color):
    h, s, v = split_hsv(color)
    return s < 0.3 and v > 0.7


def palette(color, color2):
    """Six stops from the heart of the shadow to the hottest white, painterly: shadows drift in
    hue and stay saturated, lights drift towards the second colour."""
    h, s, v = split_hsv(color)
    h2, s2, v2 = split_hsv(color2)
    if is_pale(color):
        # white stones: icy blue-violet shadows so the facets read, never grey
        base_h = h if s > 0.08 else 0.6
        cool = 0.62 if 0.2 < base_h < 0.85 else 0.66
        return [hsv(cool + 0.02, 0.8, 0.34), hsv(cool, 0.62, 0.66), hsv(cool - 0.04, 0.4, 0.88),
                hsv(base_h if s > 0.08 else 0.56, 0.17, 0.98), hsv(h2 if s2 > 0.05 else 0.52, 0.09, 1.0), '#FFFFFF']
    # warm stones deepen towards red, cool ones towards blue-violet
    drift = -0.05 if (h < 0.17 or h > 0.9) else 0.045 if h < 0.72 else -0.02
    s = max(s, 0.62) if s > 0.3 else s
    deep = hsv(h + drift * 1.6, min(1, s + 0.25), 0.26 * max(v, 0.55) / 0.8)
    mid = hsv(h + drift, min(1, s + 0.18), 0.68 * max(v, 0.62))
    base = hsv(h, min(1, s + 0.08), min(1, v * 1.12 + 0.04))
    lift = h2 if s2 > 0.12 else h - drift
    light = hsv((h + lift) / 2 if abs(lift - h) < 0.4 else h, max(0.3, min(0.72, s * 0.74)), 1.0)
    pale = hsv(lift, 0.3, 1.0)
    return [deep, mid, base, light, pale, '#FFFFFF']


STOPS = (0.04, 0.24, 0.5, 0.76, 0.94, 1.08)


class Gem:
    """The material of one stone."""

    def __init__(self, name, color, color2, cells=3.4, amount=0.42, bands=0.0, fire=None, core=0.34, gloss=0.035,
                 lift=0.0):
        self.core = core
        stops = palette(color, color2)
        if fire is None:
            h, s, v = split_hsv(color)
            h2, s2, v2 = split_hsv(color2)
            if is_pale(color):
                fire = [hsv(0.93, 0.45, 1.0), hsv(0.5, 0.55, 1.0), hsv(0.13, 0.5, 1.0)]
            else:
                other = h2 if s2 > 0.2 and abs(h2 - h) > 0.04 else h + 0.11
                fire = [hsv(other, 0.75, 1.0), hsv(h - 0.09, 0.85, 1.0), hsv(other, 0.35, 1.0)]
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        n, l = nt.nodes, nt.links
        for node in list(n):
            n.remove(node)

        def new(kind, **kw):
            node = n.new(kind)
            for k, v in kw.items():
                setattr(node, k, v)
            return node

        def math_(op, a, b=None, c=None):
            node = new('ShaderNodeMath', operation=op)
            for i, val in enumerate((a, b, c)):
                if val is None:
                    continue
                if isinstance(val, (int, float)):
                    node.inputs[i].default_value = val
                else:
                    l.new(val, node.inputs[i])
            return node.outputs[0]

        def vmath(op, a, b=None, scale=None):
            node = new('ShaderNodeVectorMath', operation=op)
            l.new(a, node.inputs[0])
            if b is not None:
                if isinstance(b, tuple):
                    node.inputs[1].default_value = b
                else:
                    l.new(b, node.inputs[1])
            if scale is not None:
                node.inputs['Scale'].default_value = scale
            return node.outputs['Vector']

        coord = new('ShaderNodeTexCoord')
        pos = coord.outputs['Object']
        nrm = coord.outputs['Normal']

        def shards(scale, shift, stretch=(1.0, 1.0, 0.55)):
            # the point seen inside the stone: pushed back along the face's normal, so every facet
            # looks into a different part of the interior
            inner = vmath('SUBTRACT', pos, vmath('SCALE', nrm, scale=shift))
            inner = vmath('MULTIPLY', inner, stretch)
            vor = new('ShaderNodeTexVoronoi')
            vor.inputs['Scale'].default_value = scale
            l.new(inner, vor.inputs['Vector'])
            sep = new('ShaderNodeSeparateColor')
            l.new(vor.outputs['Color'], sep.inputs['Color'])
            return sep.outputs

        tone = new('ShaderNodeAttribute', attribute_name='tone').outputs['Fac']
        heart = new('ShaderNodeAttribute', attribute_name='core').outputs['Fac']
        a = shards(cells, 0.45)
        k = math_('ADD', tone, math_('MULTIPLY_ADD', a[0], amount, -amount / 2 + lift))
        k = math_('ADD', k, math_('MULTIPLY_ADD', heart, core, -core * 0.42))
        if bands:
            wave = new('ShaderNodeTexWave', wave_type='BANDS', bands_direction='Z')
            wave.inputs['Scale'].default_value = 1.25
            wave.inputs['Distortion'].default_value = 3.4
            wave.inputs['Detail'].default_value = 2.0
            tilted = new('ShaderNodeMapping')
            tilted.inputs['Rotation'].default_value = (0.0, 0.5, 0.0)
            l.new(pos, tilted.inputs['Vector'])
            l.new(tilted.outputs['Vector'], wave.inputs['Vector'])
            sharp = math_('GREATER_THAN', wave.outputs['Fac'], 0.56)
            k = math_('ADD', k, math_('MULTIPLY_ADD', sharp, bands, -bands / 2))

        ramp = new('ShaderNodeValToRGB')
        el = ramp.color_ramp.elements
        el[0].position, el[0].color = STOPS[0], rig.linear(stops[0])
        el[1].position, el[1].color = STOPS[-1] - 0.08, rig.linear(stops[-1])
        for p, col in zip(STOPS[1:-1], stops[1:-1]):
            el.new(p).color = rig.linear(col)
        l.new(k, ramp.inputs['Fac'])
        colour = ramp.outputs['Color']

        def blend(base, fac, col):
            mx = new('ShaderNodeMix', data_type='RGBA')
            l.new(fac, mx.inputs[0])
            l.new(base, mx.inputs[6])
            mx.inputs[7].default_value = rig.linear(col)
            return mx.outputs[2]

        # flashes of fire: a few shards throw back another colour
        b = shards(cells * 1.45, 0.8, (1.0, 1.0, 0.7))
        for lo, hi, col, strength in ((0.87, 0.94, fire[0], 0.82), (0.94, 0.98, fire[1], 0.82),
                                       (0.98, 1.1, fire[2], 0.9)):
            inside = math_('MULTIPLY', math_('GREATER_THAN', b[1], lo), math_('LESS_THAN', b[1], hi))
            colour = blend(colour, math_('MULTIPLY', inside, strength), col)
        # inner light: a warm bloom of the stone's own pale colour from the root
        glow = math_('MULTIPLY', math_('POWER', heart, 2.0), 0.4)
        colour = blend(colour, glow, stops[3])

        emit = new('ShaderNodeEmission')
        l.new(colour, emit.inputs['Color'])
        coat = new('ShaderNodeBsdfGlossy')
        coat.inputs['Color'].default_value = (gloss, gloss, gloss, 1)
        coat.inputs['Roughness'].default_value = 0.06
        add = new('ShaderNodeAddShader')
        l.new(emit.outputs[0], add.inputs[0])
        l.new(coat.outputs[0], add.inputs[1])
        out = new('ShaderNodeOutputMaterial')
        l.new(add.outputs[0], out.inputs['Surface'])
        self.mat = m


# contrast between neighbouring facets is what makes a cut stone glitter
JITTER = (-0.25, -0.12, 0.0, 0.1, 0.24)


def gem_obj(verts, faces, gem, loc=(0, 0, 0), rot=(0, 0, 0), seed=1, bev=0.014, core=None, tips=(), bias=0.0,
            spread=0.62, contrast=1.0):
    """A faceted gem. Edges are chamfered and the chamfers painted bright, so every ridge catches
    light; `core(v)` says how much inner light (0..1) reaches a vertex."""
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in verts]
    for f in faces:
        try:
            bm.faces.new([vs[i] for i in f])
        except ValueError:
            pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    edge_layer = bm.faces.layers.int.new('edge')
    if bev > 0:
        sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > rad(9)]
        res = bmesh.ops.bevel(bm, geom=sharp, offset=bev, offset_type='OFFSET', segments=1, affect='EDGES',
                              profile=0.5, clamp_overlap=True)
        for f in res['faces']:
            f[edge_layer] = 1
    bm.normal_update()
    zs = [v.co.z for v in bm.verts]
    lo, hi = min(zs), max(zs)
    if core is None:
        def core(v):
            h = (v.z - lo) / max(1e-6, hi - lo)
            return max(0.0, 1 - h * 1.55) ** 1.3 + max(0.0, h - 0.82) * 2.4
    me = bpy.data.meshes.new('gem')
    bm.to_mesh(me)
    bm.free()
    cores = [float(max(0.0, min(1.0, core(v.co)))) for v in me.vertices]
    attr = me.attributes.new('core', 'FLOAT', 'POINT')
    attr.data.foreach_set('value', cores)
    rnd = random.Random(seed)
    matrix = Euler(rot).to_matrix()
    edges = [d.value for d in me.attributes['edge'].data]
    values = []
    for poly, edge in zip(me.polygons, edges):
        nrm = (matrix @ poly.normal).normalized()
        lit = nrm.dot(L.LIGHT)
        k = 0.4 + bias + lit * spread * 0.5 + rnd.choice(JITTER) * contrast
        if edge:
            k = 0.66 + lit * 0.3 + rnd.uniform(-0.08, 0.1)
        values.append(max(0.03, min(1.05, k)))
    tone = me.attributes.new('tone', 'FLOAT', 'FACE')
    tone.data.foreach_set('value', values)
    for poly in me.polygons:
        poly.use_smooth = False
    me.materials.append(gem.mat)
    obj = bpy.data.objects.new('gem', me)
    obj.location = loc
    obj.rotation_euler = rot
    obj['gem'] = 1
    L.link(obj)
    world = matrix.to_4x4()
    world.translation = Vector(loc)
    for p in tips:
        TIPS.append(world @ Vector(p))
    return obj


def crystal(gem, x, z, length, width, lean=0.0, y=0.0, dl=0.0, seed=1, sides=6, tip=None, double=False, glint=True,
            spin=None):
    """A six-sided crystal growing from (x, z) with a two-stage faceted point. Positive lean
    tips it to the right."""
    rnd = random.Random(seed)
    tip = tip if tip is not None else min(length * 0.36, width * 1.75)
    spin = spin if spin is not None else -90 + rnd.uniform(-16, 16)
    half = 180 / sides
    verts, rings = [], []

    def ring(h, r, turn=0.0, wobble=0.04):
        start = len(verts)
        for i in range(sides):
            a = rad(spin + turn + i * 360 / sides)
            rr = r * rnd.uniform(1 - wobble, 1 + wobble)
            verts.append((math.cos(a) * rr, math.sin(a) * rr * 0.92, h + rnd.uniform(-wobble, wobble) * width))
        rings.append(list(range(start, start + sides)))

    if double:
        verts.append((0, 0, 0))
        ring(tip * 0.42, width * 0.6, half)
        ring(tip, width)
    else:
        ring(0, width * 0.74)
    ring(length - tip, width)
    ring(length - tip * 0.46, width * 0.6, half)
    verts.append((rnd.uniform(-0.14, 0.14) * width, -width * 0.1, length))
    apex = len(verts) - 1
    faces = []

    def stitch(a, b, offset):
        for i in range(sides):
            j = (i + 1) % sides
            if offset:  # ring b is turned half a step: triangles, so the point is finely cut
                faces.append([a[i], a[j], b[i]])
                faces.append([a[j], b[j], b[i]])
            else:
                faces.append([a[i], a[j], b[j], b[i]])

    base = 0
    if double:
        first = rings[0]
        faces += [[first[(i + 1) % sides], first[i], 0] for i in range(sides)]
        # ring 0 is turned, ring 1 is not
        for i in range(sides):
            j = (i + 1) % sides
            faces.append([first[i], rings[1][j], rings[1][i]])
            faces.append([first[i], first[j], rings[1][j]])
        base = 1
    else:
        faces.append(list(reversed(rings[0])))
    stitch(rings[base], rings[base + 1], False)
    stitch(rings[base + 1], rings[base + 2], True)
    last = rings[base + 2]
    faces += [[last[i], last[(i + 1) % sides], apex] for i in range(sides)]
    a = rad(lean)
    return gem_obj(verts, faces, gem, loc=(x, y, z), rot=(rad(dl), a, 0), seed=seed, bev=min(0.02, width * 0.06),
                   tips=[verts[apex]] if glint else ())


def brilliant(gem, outline, depth, y=0.0, seed=1, table=0.5, center=None, back=0.55, bev=0.011, rings=True,
              glint=(), rot=(0, 0, 0), loc=(0, 0, 0)):
    """A cut stone seen face on: girdle, a ring of star facets, the table and a fan across it."""
    n = len(outline)
    cx = center[0] if center else sum(p[0] for p in outline) / n
    cz = center[1] if center else sum(p[1] for p in outline) / n
    verts = [(x, y, z) for x, z in outline]  # 0..n-1 girdle
    mid = (1 + table) / 2
    for i in range(n):  # n..2n-1: star ring, turned half a step
        ax, az = outline[i]
        bx, bz = outline[(i + 1) % n]
        px, pz = (ax + bx) / 2, (az + bz) / 2
        verts.append((cx + (px - cx) * mid * 0.98, y - depth * 0.68, cz + (pz - cz) * mid * 0.98))
    for i in range(n):  # 2n..3n-1: the table
        px, pz = outline[i]
        verts.append((cx + (px - cx) * table, y - depth, cz + (pz - cz) * table))
    verts.append((cx - 0.03, y - depth * 1.16, cz + 0.04))  # 3n: table centre
    verts.append((cx, y + depth * back, cz))  # 3n+1: the culet behind
    faces = []
    for i in range(n):
        j = (i + 1) % n
        star, prev = n + i, n + (i - 1) % n
        faces += [[i, j, star], [i, star, 2 * n + i], [i, 2 * n + i, prev], [star, 2 * n + j, 2 * n + i],
                  [j, 2 * n + j, star], [2 * n + i, 2 * n + j, 3 * n], [j, i, 3 * n + 1]]

    def core(v):
        d = math.hypot(v.x - cx, v.z - (cz - 0.18))
        return max(0.0, 1 - d * 1.5)

    return gem_obj(verts, faces, gem, loc=loc, rot=rot, seed=seed, bev=bev, core=core,
                   tips=[verts[i] for i in glint], contrast=1.1)


def ridge_blade(gem, outline, ridge, depth, y=0.0, seed=1, bev=0.011, tips=()):
    """A flat stone with raised ridge points front and back; faces fan to the nearest ridge point."""
    n = len(outline)
    verts = [(x, y, z) for x, z in outline]
    faces = []
    for side in (-1, 1):
        start = len(verts)
        verts += [(x, y + side * depth, z) for x, z in ridge]
        near = [min(range(len(ridge)),
                    key=lambda k: (outline[i][0] - ridge[k][0]) ** 2 + (outline[i][1] - ridge[k][1]) ** 2)
                for i in range(n)]
        for i in range(n):
            j = (i + 1) % n
            faces.append([i, j, start + near[i]])
            if near[i] != near[j]:
                faces.append([j, start + near[j], start + near[i]])
    return gem_obj(verts, faces, gem, seed=seed, bev=bev, tips=[verts[i] for i in tips], contrast=1.05)


def spun(pts, x, z, angle):
    c, s = math.cos(rad(-angle)), math.sin(rad(-angle))
    return [(x + px * c - pz * s, z + px * s + pz * c) for px, pz in pts]


def jewels(c):
    """Main gem, a lighter companion and a deeper one."""
    col, col2 = c['color'], c['color2']
    h, s, v = split_hsv(col)
    pale = is_pale(col)
    banded = c['shape'] == 'nugget'
    main = Gem('a', col, col2, bands=0.34 if banded else 0.0, cells=3.0 if banded else 3.4,
               core=0.28 if pale else 0.4)
    if c['shape'] in ('shard', 'leaf', 'needle', 'prism', 'orb', 'star', 'heart', 'drop'):
        side_col = L.mix(col, col2, 0.55) if not pale else hsv(0.55, 0.3, 1.0)
    else:
        side_col = L.mix(col, col2, 0.4) if not pale else hsv(0.62, 0.24, 1.0)
    side = Gem('b', side_col, col2, core=0.34)
    deep_col = hsv(h - 0.03 if h < 0.17 or h > 0.9 else h + 0.05, min(1, s + 0.15), v * 0.74) if not pale \
        else hsv(0.66, 0.45, 0.88)
    deep = Gem('c', deep_col, col, core=0.3, lift=-0.03)
    return main, side, deep


def pt(gem, x, z, length, width, lean=0.0, y=0.0, seed=1, **kw):
    return crystal(gem, x, z, length, width, lean=lean, y=y, seed=seed, **kw)


# ---------- the twelve shapes (x right, z up, front is -y) ----------


def s_point(c, m, side, deep):
    """A single great obelisk with two small attendants."""
    s = c['seed']
    z = BASE_Z - 0.12
    pt(deep, -0.34, z, 0.92, 0.2, lean=-34, y=0.08, seed=s + 1)
    pt(side, 0.38, z, 0.76, 0.19, lean=38, y=0.04, seed=s + 2)
    pt(m, 0.0, z - 0.04, 1.95, 0.44, lean=3, y=0.02, seed=s, spin=-100)
    pt(side, -0.3, z, 0.52, 0.14, lean=-12, y=-0.4, seed=s + 3)
    pt(m, 0.34, z, 0.34, 0.11, lean=24, y=-0.36, seed=s + 4, glint=False)


def s_cluster(c, m, side, deep):
    """A wide burst of many points: the broadest silhouette."""
    s = c['seed']
    spec = [(-74, 0.82, 0.14, 0.12, deep), (76, 0.8, 0.14, 0.12, deep), (-52, 1.12, 0.18, 0.16, side),
            (53, 1.04, 0.18, 0.14, deep), (-29, 1.36, 0.22, 0.14, m), (31, 1.3, 0.21, 0.18, side),
            (-8, 1.66, 0.27, 0.06, m), (13, 1.46, 0.22, -0.06, side), (-40, 0.7, 0.17, -0.3, m),
            (42, 0.62, 0.16, -0.3, m), (2, 0.66, 0.18, -0.4, side)]
    for i, (lean, ln, w, y, g) in enumerate(spec):
        pt(g, lean / 190, BASE_Z - 0.14, ln, w, lean=lean, y=y, seed=s + i, glint=i in (2, 3, 6, 7, 8))


def s_nugget(c, m, side, deep):
    """A great cushion brilliant: round, heavy and banded inside."""
    s = c['seed']
    cx, cz = 0.0, 0.2
    n = 10
    outline = []
    for i in range(n):
        a = rad(90) + i * TAU / n
        ca, sa = math.cos(a), math.sin(a)
        outline.append((cx + math.copysign(abs(ca) ** 0.78, ca) * 0.82, cz + math.copysign(abs(sa) ** 0.78, sa) * 0.72))
    pt(deep, -0.6, BASE_Z - 0.1, 0.72, 0.15, lean=-42, y=0.1, seed=s + 2)
    pt(deep, 0.62, BASE_Z - 0.1, 0.66, 0.14, lean=44, y=0.1, seed=s + 3)
    brilliant(m, outline, 0.36, y=0.0, seed=s, table=0.52, back=0.8, glint=(1, n - 2, 3))
    pt(side, 0.44, BASE_Z - 0.1, 0.56, 0.13, lean=30, y=-0.42, seed=s + 1)
    pt(side, -0.5, BASE_Z - 0.1, 0.36, 0.1, lean=-30, y=-0.42, seed=s + 4)


def s_prism(c, m, side, deep):
    """Two double-ended prisms crossed in the air."""
    s = c['seed']

    def lance(gem, cx, cz, length, width, lean, y, seed):
        a = rad(lean)
        x, z = cx - math.sin(a) * length / 2, cz - math.cos(a) * length / 2
        crystal(gem, x, z, length, width, lean=lean, y=y, seed=seed, double=True, tip=width * 1.9)

    lance(deep, -0.04, 0.3, 1.62, 0.21, -40, 0.22, s + 1)
    lance(side, 0.04, 0.3, 1.72, 0.22, 38, 0.06, s + 2)
    lance(m, 0.0, 0.36, 1.9, 0.33, 4, -0.2, s)
    pt(side, -0.42, BASE_Z - 0.14, 0.5, 0.12, lean=-34, y=-0.4, seed=s + 3)
    pt(m, 0.44, BASE_Z - 0.14, 0.44, 0.11, lean=36, y=-0.4, seed=s + 4)


def s_shard(c, m, side, deep):
    """Jagged blades swept one way, like a frozen flame."""
    s = c['seed']

    def blade(gem, x, z, ln, w, angle, bend, y, seed, glint=True):
        def bent(px, t):
            return (px * w + bend * t * t * ln * 0.34, t * ln)

        outline = [bent(-0.72, 0), bent(-1.02, 0.28), bent(-0.82, 0.56), bent(-0.42, 0.76), bent(0.12, 1.0),
                   bent(0.3, 0.74), bent(1.12, 0.62), bent(0.56, 0.52), bent(1.06, 0.27), bent(0.68, 0)]
        ridge = [bent(-0.04, 0.2), bent(-0.02, 0.46), bent(0.04, 0.72)]
        ridge_blade(gem, spun(outline, x, z, angle), spun(ridge, x, z, angle), w * 0.66, y=y, seed=seed,
                    tips=(4,) if glint else ())

    z = BASE_Z - 0.12
    blade(deep, -0.34, z, 1.12, 0.22, -40, 0.3, 0.2, s + 1)
    blade(side, 0.3, z, 1.5, 0.24, 22, 0.55, 0.14, s + 2)
    blade(m, -0.06, z, 1.96, 0.36, -4, 0.6, -0.04, s)
    blade(side, -0.4, z, 0.78, 0.17, -30, 0.2, -0.3, s + 3, False)
    blade(deep, 0.42, z, 0.64, 0.15, 46, 0.4, -0.28, s + 4, False)


def star_brilliant(gem, cx, cz, outer, inner, depth, y, seed, glint=()):
    pts = L.star_pts(5, outer, inner, math.pi / 2, cx, cz)
    verts = [(x, y, z) for x, z in pts]
    verts += [(cx + (x - cx) * 0.5, y - depth * 0.95, cz + (z - cz) * 0.5) for x, z in pts]
    verts += [(cx - 0.02, y - depth * 1.45, cz + 0.02), (cx, y + depth * 0.7, cz)]
    n = len(pts)
    faces = []
    for i in range(n):
        j = (i + 1) % n
        faces += [[i, j, n + j], [i, n + j, n + i], [n + i, n + j, 2 * n], [j, i, 2 * n + 1]]

    def core(v):
        return max(0.0, 1 - math.hypot(v.x - cx, v.z - cz) * 1.6)

    gem_obj(verts, faces, gem, seed=seed, bev=0.012, core=core, tips=[verts[i] for i in glint], contrast=1.1)


def s_star(c, m, side, deep):
    s = c['seed']
    z = BASE_Z - 0.1
    pt(deep, -0.34, z, 0.68, 0.16, lean=-38, y=0.12, seed=s + 1)
    pt(deep, 0.36, z, 0.62, 0.15, lean=40, y=0.12, seed=s + 2)
    pt(side, 0.0, z, 0.66, 0.17, y=0.18, seed=s + 3, glint=False)
    star_brilliant(m, 0.0, 0.36, 0.98, 0.45, 0.22, -0.05, s, glint=(0, 2, 8))
    core = Gem('core', c['color2'], L.mix(c['color2'], '#FFFFFF', 0.6), lift=0.2, core=0.5)
    star_brilliant(core, 0.0, 0.36, 0.38, 0.18, 0.13, -0.36, s + 5)
    pt(side, -0.2, z, 0.34, 0.1, lean=-18, y=-0.4, seed=s + 4)


def s_crown(c, m, side, deep):
    s = c['seed']
    z = -0.3
    for i, (x, ln, lean, w, g) in enumerate([(-0.55, 0.9, -28, 0.18, deep), (0.55, 0.9, 28, 0.18, deep),
                                              (-0.3, 1.18, -13, 0.2, side), (0.3, 1.18, 13, 0.2, side),
                                              (0.0, 1.5, 0, 0.26, m)]):
        pt(g, x, z, ln, w, lean=lean, y=0.1 if abs(x) > 0.4 else 0.0, seed=s + i)
    g = L.gold('#FFC22E', 0.16, 0.12)
    L.lathe([(0.5, -0.4), (0.72, -0.4), (0.78, -0.3), (0.76, -0.02), (0.82, 0.08), (0.72, 0.12), (0.5, 0.1)], g,
            seg=10, scale=(1, 0.62, 1), loc=(0, 0, BASE_Z + 0.34), smooth=False, bev=0.022)
    zz = BASE_Z + 0.19
    ruby = Gem('crown-jewel', c['color2'], '#FFFFFF', lift=0.05)
    brilliant(ruby, L.ngon(8, 0.18, rad(90), 0, zz), 0.1, y=-0.5, seed=s + 8, bev=0.006)
    for x in (-0.44, 0.44):
        brilliant(side, L.ngon(6, 0.12, rad(90), x, zz), 0.07, y=-0.43, seed=s + 9, bev=0.005)


def heart_pts(cx, cz, size, n=18):
    out = []
    for i in range(n):
        t = math.pi + i / n * TAU
        x = 16 * math.sin(t) ** 3
        z = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        out.append((cx + x / 16 * size, cz + z / 16 * size))
    return out


def s_heart(c, m, side, deep):
    s = c['seed']
    z = BASE_Z - 0.1
    pt(side, -0.46, z, 0.8, 0.17, lean=-50, y=0.16, seed=s + 1)
    pt(deep, 0.48, z, 0.72, 0.17, lean=52, y=0.16, seed=s + 2)
    brilliant(m, heart_pts(0, 0.32, 0.9, 16), 0.34, seed=s, table=0.54, center=(0, 0.34), back=0.75,
              glint=(10, 6, 13))
    pt(m, -0.28, z, 0.36, 0.11, lean=-22, y=-0.42, seed=s + 3, glint=False)
    pt(side, 0.3, z, 0.32, 0.1, lean=26, y=-0.4, seed=s + 4)


def s_needle(c, m, side, deep):
    s = c['seed']
    spikes = [(-68, 0.96, 0.085), (70, 0.92, 0.085), (-49, 1.3, 0.105), (51, 1.24, 0.105), (-30, 1.56, 0.12),
              (32, 1.46, 0.115), (13, 1.72, 0.125), (-10, 2.02, 0.17)]
    for i, (a, ln, w) in enumerate(spikes):
        pt([deep, side, m][i % 3 if i < 7 else 2], a / 280, BASE_Z - 0.14, ln, w, lean=a, y=0.16 - i * 0.035,
           seed=s + i, tip=ln * 0.32, glint=i > 2)
    pt(side, -0.18, BASE_Z - 0.1, 0.8, 0.095, lean=-18, y=-0.36, seed=s + 9, tip=0.24)
    pt(m, 0.24, BASE_Z - 0.1, 0.62, 0.09, lean=34, y=-0.36, seed=s + 10, tip=0.2)


def claws(c, pts_list, radius=0.052):
    metal = L.gold('#FFC22E', 0.16, 0.12) if c['rarity'] in ('EPIC', 'MYTHIC') else L.silver('#E8EEFF', 0.18)
    for pts in pts_list:
        L.tube(pts, radius, metal, taper=[1.3, 1.0, 0.65, 0.3][:len(pts)])


def s_orb(c, m, side, deep):
    """A faceted globe with a second colour swirling inside, held by three claws."""
    s = c['seed']
    col, col2 = c['color'], c['color2']
    cx, cz, r = 0.0, 0.34, 0.74
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r)
    bm.verts.ensure_lookup_table()
    verts = [(v.co.x + cx, v.co.y * 0.9, v.co.z + cz) for v in bm.verts]
    faces = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    pale = is_pale(col)
    globe = Gem('globe', col, col2, cells=3.0, amount=0.6, core=0.3,
                fire=[hsv(0.92, 0.55, 1.0), hsv(0.5, 0.65, 1.0), hsv(0.12, 0.65, 1.0)] if pale or 'opal' in c['id']
                else None)

    def core(v):
        return max(0.0, 1 - math.hypot(v.x - cx - 0.16, v.z - cz + 0.22) * 1.55)

    obj = gem_obj(verts, faces, globe, seed=s, bev=0.008, core=core, contrast=0.85, spread=0.95)
    # a second colour swirling through the globe
    second = Gem('globe2', col2 if not pale else hsv(0.9, 0.22, 1.0), col, cells=3.4, amount=0.55, core=0.3)
    obj.data.materials.append(second.mat)
    for poly in obj.data.polygons:
        p = poly.center
        if math.sin(p.x * 4.2 + p.z * 5.6 + s) + math.sin(p.z * 3.1 - p.x * 2.0) * 0.7 > 0.55:
            poly.material_index = 1
    TIPS.append(Vector((cx - 0.3, -r * 0.8, cz + 0.34)))
    TIPS.append(Vector((cx + 0.38, -r * 0.7, cz - 0.12)))
    z = BASE_Z - 0.14
    for i, (x, y, lean, ln, g) in enumerate([(-0.5, -0.2, -38, 0.7, side), (0.5, -0.2, 40, 0.64, deep),
                                              (-0.68, 0.1, -54, 0.62, deep), (0.7, 0.1, 56, 0.58, side)]):
        pt(g, x, z, ln, 0.12, lean=lean, y=y, seed=s + i)
    claws(c, [[(-0.42, -0.3, -0.62), (-0.76, -0.4, -0.16), (-0.7, -0.45, 0.24), (-0.56, -0.5, 0.36)],
              [(0.42, -0.3, -0.62), (0.76, -0.4, -0.16), (0.7, -0.45, 0.24), (0.56, -0.5, 0.36)],
              [(0.0, -0.5, -0.66), (0.0, -0.76, -0.4), (0.0, -0.74, -0.2)]], 0.06)


def s_drop(c, m, side, deep):
    s = c['seed']
    profile = [(0.0, -0.64), (0.36, -0.56), (0.62, -0.32), (0.7, -0.02), (0.6, 0.32), (0.4, 0.66), (0.2, 0.98),
               (0.0, 1.34)]
    z0 = 0.16
    if c['id'] == 'pearl-drop':
        smooth = [(0, -0.64), (0.34, -0.57), (0.58, -0.37), (0.69, -0.08), (0.64, 0.22), (0.5, 0.5), (0.33, 0.76),
                  (0.18, 1.0), (0.07, 1.18), (0, 1.3)]
        pearl = L.mottled('pearl', '#FFA9CB', '#A9D4FF', scale=1.5, rough=0.1, metal=0.5, relief=0.02)
        ramp = pearl.node_tree.nodes['Color Ramp'].color_ramp.elements
        ramp[0].position, ramp[1].position = 0.34, 0.68
        ramp.new(0.5).color = rig.linear('#FFF0DC')
        p = pearl.node_tree.nodes['Principled BSDF']
        p.inputs['Coat Weight'].default_value = 1.0
        p.inputs['Emission Color'].default_value = rig.linear('#E8C8F8')
        p.inputs['Emission Strength'].default_value = 0.16
        L.lathe(smooth, pearl, loc=(0, 0, z0))['gem'] = 1
        cap = L.gold('#FFD054', 0.16, 0.1)
        L.lathe([(0, 1.08), (0.19, 1.06), (0.14, 1.22), (0.04, 1.4), (0, 1.42)], cap, loc=(0, 0, z0), seg=10,
                smooth=False, bev=0.01)
        L.ring((0, 0, z0 + 1.52), 0.09, 0.035, cap)
        TIPS.append(Vector((-0.26, -0.6, z0 + 0.2)))
    else:
        seg = 9
        verts, rings = [(0, 0, profile[0][1])], []
        for k, (r, z) in enumerate(profile[1:-1]):
            turn = (k % 2) * math.pi / seg
            start = len(verts)
            verts += [(math.cos(i * TAU / seg + turn - math.pi / 2) * r,
                       math.sin(i * TAU / seg + turn - math.pi / 2) * r * 0.78, z) for i in range(seg)]
            rings.append((list(range(start, start + seg)), k % 2))
        verts.append((0, 0, profile[-1][1]))
        top = len(verts) - 1
        faces = [[rings[0][0][(i + 1) % seg], rings[0][0][i], 0] for i in range(seg)]
        for (a, ta), (b, tb) in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % seg
                if ta == 0:
                    faces += [[a[i], a[j], b[i]], [a[j], b[j], b[i]]]
                else:
                    faces += [[a[i], b[j], b[i]], [a[i], a[j], b[j]]]
        last = rings[-1][0]
        faces += [[last[i], last[(i + 1) % seg], top] for i in range(seg)]

        def core(v):
            return max(0.0, 1 - math.hypot(v.x, v.z + 0.28) * 1.45)

        gem_obj(verts, faces, m, loc=(0, 0, z0), seed=s, bev=0.012, core=core, tips=[(0, 0, profile[-1][1])])
    z = BASE_Z - 0.12
    pt(side, -0.54, z, 0.72, 0.15, lean=-32, y=-0.05, seed=s + 1)
    pt(deep, 0.56, z, 0.62, 0.14, lean=36, y=-0.05, seed=s + 2)
    pt(side, 0.28, z, 0.32, 0.1, lean=16, y=-0.48, seed=s + 3)


def s_leaf(c, m, side, deep):
    s = c['seed']
    vein = L.candy(L.mix(c['color2'], '#FFFFFF', 0.35), 0.5)

    def leaf(gem, x, z, ln, w, angle, y, seed):
        right, left = [], []
        n = 9
        for i in range(n + 1):
            t = i / n
            wide = math.sin(math.pi * t ** 0.8) * w * (1.0 + (0.1 if i % 2 else -0.04))
            bend = math.sin(t * math.pi) * w * 0.16
            right.append((bend + wide, ln * t))
            left.append((bend - wide, ln * t))
        outline = right + list(reversed(left[1:-1]))
        ridge = [(math.sin(t * math.pi) * w * 0.16, ln * t) for t in (0.14, 0.32, 0.5, 0.68, 0.84)]
        ridge_blade(gem, spun(outline, x, z, angle), spun(ridge, x, z, angle), w * 0.38, y=y, seed=seed, tips=(n,))
        line = [(math.sin(t * math.pi) * w * 0.16, ln * t) for t in (0.02, 0.25, 0.5, 0.75, 0.95)]
        L.tube([(px, y - w * 0.4, pz) for px, pz in spun(line, x, z, angle)], w * 0.04, vein,
               taper=[1.4, 1.2, 1.0, 0.7, 0.2])

    z = BASE_Z - 0.12
    leaf(deep, -0.16, z, 1.28, 0.29, -50, 0.14, s + 1)
    leaf(side, 0.18, z, 1.14, 0.27, 56, 0.1, s + 2)
    leaf(m, 0.0, z, 1.92, 0.48, 9, -0.06, s)


SHAPES = dict(point=s_point, cluster=s_cluster, nugget=s_nugget, prism=s_prism, shard=s_shard, star=s_star,
              crown=s_crown, heart=s_heart, needle=s_needle, orb=s_orb, drop=s_drop, leaf=s_leaf)


# ---------- one of a kind ----------
# The catalog gives only twelve shape names to forty-eight stones, so the ones that looked alike
# each get a silhouette of their own here.


def solid(gem, rings, seg=8, y=0.0, seed=1, flat=0.8, turn=0.0, loc=(0, 0, 0), rot=(0, 0, 0), tips=(), bev=0.011,
          center=(0, 0.3)):
    """A faceted body of revolution: (radius, z) rows from bottom to top; a zero radius is a point,
    a wide last or first row is closed flat."""
    verts, rows = [], []
    for k, (r, z) in enumerate(rings):
        start = len(verts)
        if r <= 0:
            verts.append((0, y, z))
            rows.append([start])
            continue
        half = (k % 2) * math.pi / seg + turn
        verts += [(math.cos(i * TAU / seg + half - math.pi / 2) * r,
                   y + math.sin(i * TAU / seg + half - math.pi / 2) * r * flat, z) for i in range(seg)]
        rows.append(list(range(start, start + seg)))
    faces = []
    for k in range(len(rows) - 1):
        a, b = rows[k], rows[k + 1]
        if len(a) == 1:
            faces += [[b[(i + 1) % seg], b[i], a[0]] for i in range(seg)]
        elif len(b) == 1:
            faces += [[a[i], a[(i + 1) % seg], b[0]] for i in range(seg)]
        else:
            for i in range(seg):
                j = (i + 1) % seg
                if k % 2 == 0:
                    faces += [[a[i], a[j], b[i]], [a[j], b[j], b[i]]]
                else:
                    faces += [[a[i], b[j], b[i]], [a[i], a[j], b[j]]]
    if len(rows[0]) > 1:
        faces.append(list(reversed(rows[0])))
    if len(rows[-1]) > 1:
        faces.append(list(rows[-1]))
    zs = [z for _, z in rings]
    mid = (min(zs) + max(zs)) / 2

    def core(v):
        return max(0.0, 1 - math.hypot(v.x - 0.08, v.z - (mid - 0.2)) * 1.5)

    return gem_obj(verts, faces, gem, loc=loc, rot=rot, seed=seed, bev=bev, core=core, tips=[verts[i] for i in tips],
                   contrast=1.1)


def chips_at(c, side, deep, spec):
    for i, (x, ln, lean, y) in enumerate(spec):
        pt(deep if i % 2 else side, x, BASE_Z - 0.12, ln, ln * 0.24, lean=lean, y=y, seed=c['seed'] + 20 + i)


def v_dew(c, m, side, deep):
    """One long prism lying across on the slant, hung with round drops of dew."""
    s = c['seed']
    a = 56
    length = 2.3
    x, z = -math.sin(rad(a)) * length / 2, 0.34 - math.cos(rad(a)) * length / 2
    crystal(m, x, z, length, 0.36, lean=a, y=-0.05, seed=s, double=True, tip=0.55)
    for i, (dx, dz, r) in enumerate([(-0.5, 0.86, 0.23), (0.62, -0.22, 0.17), (-0.82, 0.34, 0.11), (0.2, 1.28, 0.09)]):
        solid(side, [(0, -r), (r * 0.82, -r * 0.55), (r, 0), (r * 0.7, r * 0.6), (r * 0.25, r * 1.2), (0, r * 1.6)],
              seg=9, y=-0.2, seed=s + i, flat=0.9, loc=(dx, 0, dz), tips=())
    chips_at(c, side, deep, [(-0.3, 0.55, -16, -0.3), (0.34, 0.62, 22, -0.25)])


def v_emerald_cut(c, m, side, deep):
    """A tall step-cut block: eight straight sides and a broad table."""
    s = c['seed']
    w, h, cz, k = 0.6, 0.92, 0.38, 0.24
    outline = [(-w + k, cz + h), (-w, cz + h - k), (-w, cz), (-w, cz - h + k), (-w + k, cz - h), (w - k, cz - h),
               (w, cz - h + k), (w, cz), (w, cz + h - k), (w - k, cz + h)]
    brilliant(m, outline, 0.34, seed=s, table=0.6, back=0.7, glint=(0, 9, 7))
    chips_at(c, side, deep, [(-0.66, 0.86, -38, -0.1), (0.66, 0.7, 40, -0.05), (-0.3, 0.4, -12, -0.45),
                             (0.4, 0.34, 20, -0.45)])


def v_columns(c, m, side, deep):
    """Flat-topped six-sided columns standing together, like beryl grows."""
    s = c['seed']
    z = BASE_Z - 0.2
    for i, (x, height, r, y, lean, g) in enumerate([(-0.52, 1.25, 0.23, 0.12, -9, deep), (0.5, 1.02, 0.23, 0.08, 10, side),
                                                    (0.02, 1.86, 0.33, 0.0, 2, m), (-0.3, 0.72, 0.17, -0.38, -6, side),
                                                    (0.36, 0.52, 0.15, -0.4, 8, m)]):
        solid(g, [(r, 0), (r, height * 0.5), (r * 1.02, height - r * 0.3), (r * 0.74, height)], seg=6, y=0, seed=s + i,
              flat=0.92, turn=rad(9), loc=(x, y, z), rot=(0, rad(lean), 0), tips=(12,) if i < 3 else ())


def almond(x, z, length, width, angle, n=7):
    right = [(math.sin(math.pi * i / n) ** 0.9 * width, length * i / n) for i in range(n + 1)]
    left = [(-px, pz) for px, pz in reversed(right[1:-1])]
    return spun(right + left, x, z, angle)


def v_bloom(c, m, side, deep):
    """Three pointed petals cut as marquise stones, opened like an orchid."""
    s = c['seed']
    cx, cz = 0.0, 0.08
    for i, (angle, ln, w, g, y) in enumerate([(-68, 1.14, 0.34, side, 0.06), (68, 1.14, 0.34, side, 0.06),
                                              (0, 1.34, 0.42, m, -0.04), (-138, 0.8, 0.24, deep, 0.14),
                                              (138, 0.8, 0.24, deep, 0.14)]):
        o = almond(cx, cz, ln, w, angle)
        brilliant(g, o, 0.2, y=y, seed=s + i, table=0.46, bev=0.009, glint=(7,) if i < 3 else ())
    brilliant(Gem('heart', c['color2'], '#FFFFFF', lift=0.1), L.ngon(8, 0.23, rad(90), cx, cz), 0.16, y=-0.34,
              seed=s + 9, bev=0.006)


def v_octahedron(c, m, side, deep):
    """A great double pyramid, with two small ones floating beside it."""
    s = c['seed']
    solid(m, [(0, -0.72), (0.74, 0.34), (0, 1.56)], seg=4, seed=s, flat=0.85, turn=rad(28), tips=())
    TIPS.append(Vector((0, 0, 1.56)))
    TIPS.append(Vector((-0.55, -0.4, 0.34)))
    for i, (x, z, r) in enumerate([(-0.84, 0.9, 0.2), (0.86, 0.02, 0.24), (0.66, 1.18, 0.11)]):
        solid(side if i != 1 else deep, [(0, -r * 1.55), (r, 0), (0, r * 1.55)], seg=4, seed=s + i + 1,
              turn=rad(20 + i * 17), loc=(x, 0, z))
    chips_at(c, side, deep, [(-0.4, 0.5, -30, -0.2), (0.42, 0.42, 34, -0.2)])


def v_wings(c, m, side, deep):
    """A drop of fire between two great wings of blades."""
    s = c['seed']

    def feather(gem, x, z, ln, w, angle, y, seed):
        def bent(px, t):
            return (px * w + t ** 2.2 * ln * 0.66 * (1 if angle < 0 else -1), t * ln)

        steps = [(0.0, 0.55), (0.2, 0.92), (0.42, 1.0), (0.64, 0.8), (0.84, 0.48)]
        outline = [bent(-wide, t) for t, wide in steps] + [bent(0, 1.0)] + [bent(wide, t) for t, wide in reversed(steps)]
        ridge = [bent(0, t) for t in (0.18, 0.4, 0.62, 0.82)]
        ridge_blade(gem, spun(outline, x, z, angle), spun(ridge, x, z, angle), w * 0.55, y=y, seed=seed, tips=(5,))

    for d in (-1, 1):
        feather(deep, d * 0.26, -0.34, 2.0, 0.27, d * 66, 0.14, s + 2 + d)
        feather(side, d * 0.22, -0.56, 1.34, 0.22, d * 100, 0.04, s + 5 + d)
    solid(m, [(0, -0.6), (0.44, -0.4), (0.58, -0.02), (0.46, 0.5), (0.26, 1.04), (0, 1.66)], seg=9, y=-0.3, seed=s,
          flat=0.74, tips=())
    TIPS.append(Vector((0, -0.3, 1.66)))
    TIPS.append(Vector((-0.24, -0.6, -0.1)))


def v_trillion(c, m, side, deep):
    """A great three-cornered stone standing on its base."""
    s = c['seed']
    a, b, t = (-1.06, -0.4), (1.06, -0.4), (0.0, 1.46)
    outline = []
    for p, q in ((a, b), (b, t), (t, a)):
        for i in range(4):
            k = i / 4
            x, z = p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k
            bulge = math.sin(k * math.pi) * 0.1
            dx, dz = x, z - 0.22
            d = math.hypot(dx, dz) or 1
            outline.append((x + dx / d * bulge, z + dz / d * bulge))
    brilliant(m, outline, 0.38, seed=s, table=0.46, center=(0, 0.2), back=0.7, glint=(8, 0, 4))
    chips_at(c, side, deep, [(-0.7, 0.5, -52, -0.3), (0.72, 0.46, 54, -0.3), (0.0, 0.3, 4, -0.55)])


def v_diamond(c, m, side, deep):
    """The diamond every child draws, seen side on and floating: flat crown, long point below."""
    s = c['seed']
    solid(m, [(0, -0.62), (0.54, 0.02), (1.08, 0.68), (1.06, 0.76), (0.84, 1.04), (0.54, 1.26)], seg=10, seed=s,
          flat=0.7, turn=rad(8))
    for p in ((-1.0, -0.3, 0.72), (0.4, -0.3, 1.26), (0.0, -0.3, -0.6)):
        TIPS.append(Vector(p))
    for i, (x, z, r) in enumerate([(-0.98, 1.36, 0.14), (0.96, 0.0, 0.17), (1.02, 1.4, 0.09)]):
        solid(side, [(0, -r), (r, r * 0.25), (r * 0.6, r * 0.75)], seg=6, seed=s + i + 1, loc=(x, 0, z))
    chips_at(c, side, deep, [(-0.56, 0.5, -44, -0.15), (0.56, 0.5, 44, -0.15), (-0.2, 0.3, -12, -0.45),
                             (0.24, 0.26, 16, -0.45)])


def v_obelisk(c, m, side, deep):
    """A tall four-sided needle of gold threaded through a tilted ring of crown metal."""
    s = c['seed']
    solid(m, [(0.34, -0.64), (0.27, 1.0), (0, 1.66)], seg=4, seed=s, flat=0.92, turn=rad(45 + 12), tips=())
    TIPS.append(Vector((0, -0.1, 1.66)))
    gold = L.gold('#FFC22E', 0.16, 0.12)
    ring = [(math.cos(a) * 0.86, math.sin(a) * 0.5, 0.42 + math.cos(a) * 0.34)
            for a in [i * TAU / 40 for i in range(41)]]
    L.tube(ring, 0.06, gold)
    for i, a in enumerate((0.15, 2.25, 3.9, 5.2)):
        x, y, z = math.cos(a) * 0.86, math.sin(a) * 0.5, 0.42 + math.cos(a) * 0.34
        solid(side if i % 2 else deep, [(0, -0.2), (0.13, 0), (0, 0.2)], seg=6, seed=s + i + 1, loc=(x, y - 0.02, z))
    TIPS.append(Vector((-0.86, 0, 0.08)))
    TIPS.append(Vector((0.86, 0, 0.76)))


def v_oval(c, m, side, deep):
    """A wide domed oval, set low and broad."""
    s = c['seed']
    outline = [(math.cos(i * TAU / 14) * 1.08, 0.04 + math.sin(i * TAU / 14) * 0.62) for i in range(14)]
    brilliant(m, outline, 0.44, seed=s, table=0.48, back=0.7, glint=(5, 1))
    chips_at(c, side, deep, [(-0.8, 0.42, -58, -0.3), (0.8, 0.4, 60, -0.3)])


def v_boulder(c, m, side, deep):
    """A lumpy tumbled stone cut in odd flats, taller on one shoulder."""
    s = c['seed']
    outline = [(-0.82, -0.52), (-0.94, 0.02), (-0.72, 0.5), (-0.36, 0.56), (-0.14, 1.08), (0.28, 1.3), (0.66, 1.02),
               (0.7, 0.5), (0.96, 0.14), (0.88, -0.42), (0.36, -0.6), (-0.3, -0.58)]
    brilliant(m, outline, 0.42, seed=s, table=0.56, back=0.7, glint=(5, 2))
    chips_at(c, side, deep, [(-0.7, 0.62, -30, -0.35), (0.6, 0.38, 46, -0.42)])


def v_arrowhead(c, m, side, deep):
    """A knapped flint arrowhead, barbed, standing on its tang."""
    s = c['seed']
    outline = [(-0.2, -0.56), (-0.24, -0.1), (-0.86, -0.3), (-0.66, 0.24), (-0.72, 0.4), (-0.44, 0.72), (-0.42, 0.9),
               (0.0, 1.56), (0.4, 0.94), (0.46, 0.74), (0.72, 0.42), (0.64, 0.22), (0.86, -0.3), (0.24, -0.1),
               (0.2, -0.56)]
    ridge_blade(m, outline, [(0, -0.3), (0, 0.16), (-0.04, 0.6), (0.02, 1.04)], 0.26, seed=s, tips=(7, 2, 12))
    chips_at(c, side, deep, [(-0.62, 0.46, -44, -0.25), (0.6, 0.6, 36, -0.2), (0.34, 0.28, 18, -0.42)])


def v_fragments(c, m, side, deep):
    """Three broken pieces hanging apart in the air."""
    s = c['seed']
    for i, (g, cx, cz, rx, rz, turn, n) in enumerate([(m, -0.24, 0.3, 0.62, 0.72, 14, 6), (side, 0.66, 0.96, 0.34, 0.42, -28, 5),
                                                      (deep, 0.6, -0.14, 0.44, 0.34, 40, 5)]):
        rnd = random.Random(s + i)
        pts = [(math.cos(k * TAU / n) * rx * rnd.uniform(0.72, 1.18), math.sin(k * TAU / n) * rz * rnd.uniform(0.72, 1.18))
               for k in range(n)]
        brilliant(g, spun(pts, cx, cz, turn), 0.24 if i == 0 else 0.16, y=-0.02 * i, seed=s + i, table=0.5,
                  back=0.8, glint=(1,))
    for i, (x, z, r) in enumerate([(-0.86, 1.14, 0.12), (0.1, 1.34, 0.08), (-0.9, -0.12, 0.09)]):
        solid(side, [(0, -r), (r, 0), (0, r * 1.3)], seg=3, seed=s + 7 + i, loc=(x, 0, z))


def v_cathedral(c, m, side, deep):
    """A tight wall of amethyst points, tall in the middle, like a split geode's floor."""
    s = c['seed']
    z = BASE_Z - 0.16
    for i, (x, ln, w, y, lean, g) in enumerate([
            (-0.82, 0.74, 0.17, 0.04, -12, deep), (-0.55, 1.16, 0.19, 0.12, -6, side), (-0.26, 1.52, 0.21, 0.14, -2, deep),
            (0.04, 1.96, 0.26, 0.06, 0, m), (0.34, 1.42, 0.21, 0.12, 4, side), (0.62, 1.04, 0.19, 0.1, 8, deep),
            (0.86, 0.66, 0.16, 0.02, 14, side), (-0.42, 0.72, 0.17, -0.34, -8, m), (0.3, 0.84, 0.18, -0.34, 7, m),
            (-0.03, 0.46, 0.16, -0.5, -3, side)]):
        pt(g, x, z, ln, w, lean=lean, y=y, seed=s + i, glint=i in (1, 3, 4, 8))


def v_ice(c, m, side, deep):
    """A tall sword of ice crossed by shorter ones, like one arm of a snowflake."""
    s = c['seed']

    def lance(gem, cx, cz, length, width, angle, y, seed, glint=True):
        a = rad(angle)
        crystal(gem, cx - math.sin(a) * length / 2, cz - math.cos(a) * length / 2, length, width, lean=angle, y=y,
                seed=seed, double=True, tip=width * 2.6, glint=glint)

    lance(m, 0.0, 0.52, 2.34, 0.24, 0, -0.1, s)
    lance(side, 0.0, 0.66, 1.72, 0.14, 62, 0.04, s + 1)
    lance(side, 0.0, 0.66, 1.72, 0.14, -62, 0.06, s + 2)
    for i, (d, z) in enumerate([(-1, 1.24), (1, 1.24)]):
        lance(deep, d * 0.2, z, 0.5, 0.075, d * 48, 0.0, s + 3 + i, False)
    chips_at(c, side, deep, [(-0.44, 0.52, -26, -0.3), (0.46, 0.44, 30, -0.3)])


def v_pane(c, m, side, deep):
    """Broken dark glass: two flat jagged panes leaning on each other."""
    s = c['seed']
    big = [(-0.72, -0.6), (-0.98, 0.1), (-0.56, 0.2), (-0.7, 1.42), (-0.16, 0.86), (0.06, 1.08), (0.16, 0.3),
           (0.46, -0.6)]
    ridge_blade(m, big, [(-0.44, -0.16), (-0.42, 0.34), (-0.36, 0.82)], 0.15, seed=s, tips=(3, 5))
    small = [(0.1, -0.6), (0.3, 0.14), (0.16, 0.5), (0.94, 0.94), (0.7, 0.36), (1.02, 0.08), (0.84, -0.6)]
    ridge_blade(side, small, [(0.5, -0.2), (0.52, 0.24)], 0.14, y=-0.24, seed=s + 1, tips=(3,))
    chips_at(c, side, deep, [(-0.72, 0.4, -54, -0.34), (0.2, 0.34, 8, -0.5)])


def v_crescent(c, m, side, deep):
    """A curved blade like a new moon, cradling a spark."""
    s = c['seed']
    n = 11
    outer, inner, ridge = [], [], []
    for i in range(n):
        a = rad(62 + i / (n - 1) * 262)
        thick = math.sin(i / (n - 1) * math.pi) ** 0.8
        outer.append((math.cos(a) * 1.04, 0.42 + math.sin(a) * 1.04))
        inner.append((math.cos(a) * (1.0 - 0.56 * thick) + 0.06 * thick, 0.42 + math.sin(a) * (1.0 - 0.56 * thick)))
    for i in (1, 3, 5, 7, 9):
        ridge.append(((outer[i][0] + inner[i][0]) / 2, (outer[i][1] + inner[i][1]) / 2))
    ridge_blade(m, outer + list(reversed(inner[1:-1])), ridge, 0.26, seed=s, tips=(0, n - 1, 4))
    core = Gem('core', c['color2'], '#FFFFFF', lift=0.16, core=0.5)
    brilliant(core, L.star_pts(4, 0.4, 0.14, math.pi / 2, 0.2, 0.52), 0.14, y=-0.2, seed=s + 5, bev=0.006, glint=(0,))
    chips_at(c, side, deep, [(-0.3, 0.42, -20, -0.3), (0.4, 0.5, 28, -0.25)])


def v_twins(c, m, side, deep):
    """Two great points grown apart from one root, a broad V."""
    s = c['seed']
    z = BASE_Z - 0.14
    pt(m, -0.1, z, 1.86, 0.34, lean=-27, y=0.0, seed=s)
    pt(side, 0.12, z, 1.56, 0.32, lean=31, y=0.04, seed=s + 1)
    pt(deep, -0.5, z, 0.5, 0.15, lean=-56, y=-0.2, seed=s + 2)
    pt(deep, 0.56, z, 0.46, 0.14, lean=58, y=-0.2, seed=s + 3)
    pt(side, 0.0, z, 0.44, 0.14, lean=2, y=-0.46, seed=s + 4)


def v_stubs(c, m, side, deep):
    """Three short, very thick points shoulder to shoulder."""
    s = c['seed']
    z = BASE_Z - 0.14
    pt(deep, -0.56, z, 0.98, 0.34, lean=-22, y=0.1, seed=s + 1, tip=0.42)
    pt(side, 0.58, z, 1.14, 0.34, lean=20, y=0.08, seed=s + 2, tip=0.42)
    pt(m, -0.02, z, 1.44, 0.5, lean=-3, y=-0.12, seed=s, tip=0.56)
    pt(side, -0.36, z, 0.4, 0.14, lean=-20, y=-0.56, seed=s + 3)


def v_stair(c, m, side, deep):
    """A stair of points climbing to one side, the tallest at the end."""
    s = c['seed']
    z = BASE_Z - 0.14
    for i, (x, ln, w, y, lean) in enumerate([(-0.78, 0.58, 0.17, -0.24, -8), (-0.44, 0.9, 0.2, -0.1, -2),
                                             (-0.06, 1.24, 0.23, 0.0, 3), (0.36, 1.62, 0.27, 0.06, 8),
                                             (0.78, 2.04, 0.3, 0.1, 13)]):
        pt([side, deep, m, side, m][i], x, z, ln, w, lean=lean, y=y, seed=s + i)


VARIANTS = {
    'dew-prism': v_dew, 'sun-topaz': v_emerald_cut, 'mint-beryl': v_columns, 'orchid-prism': v_bloom,
    'cryo-sapphire': v_octahedron, 'phoenix-ruby': v_wings, 'imperial-topaz': v_trillion, 'void-diamond': v_diamond,
    'sovereign-prism': v_obelisk, 'tiger-eye': v_oval, 'moss-jasper': v_boulder, 'ember-flint': v_arrowhead,
    'dust-fragment': v_fragments, 'royal-amethyst': v_cathedral, 'ice-shard': v_ice, 'charred-glass': v_pane,
    'nebula-shard': v_crescent, 'smoky-quartz': v_twins, 'plum-quartz': v_stubs, 'glacier-quartz': v_stair,
}


# ---------- bases ----------


def stone_mound(c):
    dark, light = STONE[c['tier'] - 1]
    rock = L.mottled('base', dark, light, scale=3.6, rough=0.6, relief=0.9)
    L.rock((0, 0.02, -0.78), 0.48, rock, seed=c['seed'], rough=0.15, sub=4, scale=(1.6, 1.14, 0.48))
    rnd = random.Random(c['seed'])
    for x in (-0.7, 0.66):
        L.rock((x, -0.28, -0.92), rnd.uniform(0.12, 0.18), rock, seed=c['seed'] + int(x * 10), rough=0.18, sub=3)


def plinth(profile, mat_, seg=8, bev=0.03, sy=0.66):
    L.lathe(profile, mat_, seg=seg, scale=(1, sy, 1), smooth=False, bev=bev)


def base_jewel(name, color, outline, depth, y, seed=4):
    brilliant(Gem(name, color, '#FFFFFF', lift=0.06), outline, depth, y=y, seed=seed, bev=0.005, table=0.46)


def base(c, m, side):
    rarity, s = c['rarity'], c['seed']
    if rarity == 'COMMON':
        stone_mound(c)
        for x, ln, lean in [(-0.6, 0.26, -30), (0.56, 0.22, 34)]:
            pt(side, x, -0.74, ln, ln * 0.3, lean=lean, y=-0.42, seed=s + 30, glint=False)
    elif rarity == 'RARE':
        stone_mound(c)
        blue = L.silver('#7FB8FF', 0.16)
        plinth([(0, -1.12), (0.94, -1.12), (1.0, -1.03), (0.92, -0.88), (0.82, -0.86), (0, -0.86)], blue, seg=12)
        base_jewel('bj', '#1E8CFF', [(0, -0.82), (0.17, -0.99), (0, -1.16), (-0.17, -0.99)], 0.1, -0.68)
        for x, ln, lean in [(-0.66, 0.34, -36), (0.64, 0.3, 40)]:
            pt(side, x, -0.82, ln, ln * 0.28, lean=lean, y=-0.4, seed=s + 30, glint=False)
    elif rarity == 'EPIC':
        # walnut with one amethyst stud: violet belongs to the stone, not to the furniture
        walnut = H.wood('#5C2F17', '#C07A3C', axis='x', scale=1.5, rough=0.3)
        trim = L.gold('#FFCB45', 0.16, 0.1)
        plinth([(0, -1.18), (1.0, -1.18), (1.03, -1.05), (0.88, -0.93), (0.82, -0.7), (0, -0.66)], walnut,
               seg=6, bev=0.035)
        plinth([(0.98, -1.12), (1.07, -1.07), (0.98, -1.0)], trim, seg=6, bev=0.012)
        plinth([(0.8, -0.76), (0.9, -0.7), (0.8, -0.63), (0.6, -0.63)], trim, seg=6, bev=0.012)
        L.extrude(L.ngon(6, 0.225, rad(90), 0.0, -0.9), 0.08, trim, y=-0.62, bev=0.025)
        base_jewel('ej', '#A63CFF', L.ngon(6, 0.165, rad(90), 0.0, -0.9), 0.13, -0.72)
        for x, ln, lean in [(-0.66, 0.42, -40), (0.66, 0.38, 44)]:
            pt(side, x, -0.7, ln, ln * 0.27, lean=lean, y=-0.32, seed=s + 30, glint=False)
    else:
        gold = L.gold('#FFB816', 0.16, 0.1)
        pale = L.gold('#FFE58A', 0.12, 0.16)
        velvet = L.candy('#96103F', 0.12, 0.35)
        plinth([(0, -1.22), (1.04, -1.22), (1.09, -1.11), (0.96, -1.05), (0.86, -0.98), (0, -0.98)], gold, seg=10)
        plinth([(0, -0.98), (0.76, -0.98), (0.7, -0.86), (0.76, -0.76), (0, -0.74)], velvet, seg=10)
        plinth([(0.68, -0.8), (0.93, -0.76), (0.97, -0.65), (0.84, -0.61), (0.6, -0.63)], gold, seg=10)
        for i in range(13):
            a = rad(180 + i * 15)
            L.ball((math.cos(a) * 1.02, math.sin(a) * 1.02 * 0.66, -1.1), 0.042, pale)
        for x, size, col, y in [(0.0, 0.19, '#FF1F62', -0.64), (-0.48, 0.11, '#14D8F5', -0.58),
                                (0.48, 0.11, '#19E08A', -0.58)]:
            L.extrude(L.ngon(6, size * 1.32, rad(90), x, -0.88), 0.1, pale, y=y + 0.1, bev=0.03)
            base_jewel('mj' + col, col, L.ngon(6, size, rad(90), x, -0.88), size * 0.8, y + 0.02, seed=5)
        # great gilded wings rise on either side: the Mythic silhouette
        for d in (-1, 1):
            for k, (reach, top, thick) in enumerate([(1.42, 0.5, 0.085), (1.3, 0.04, 0.072), (1.12, -0.36, 0.06)]):
                L.tube([(d * 0.74, 0.12, -0.74 - k * 0.03), (d * (reach - 0.2), 0.12, -0.6 + k * 0.02),
                        (d * reach, 0.12, -0.3 - k * 0.1), (d * (reach - 0.03), 0.12, top)], thick,
                       pale if k == 1 else gold, taper=[1.3, 1.1, 0.7, 0.08])
            L.ball((d * 0.76, -0.1, -0.7), 0.11, pale)
        # floating splinters
        for x, z, size in [(-0.92, 0.86, 0.19), (0.94, 0.78, 0.17), (-0.62, 1.3, 0.11), (0.66, 1.28, 0.12)]:
            brilliant(side, [(x, z + size * 1.15), (x + size * 0.56, z), (x, z - size * 1.15), (x - size * 0.56, z)],
                      size * 0.4, y=-0.1, seed=s + int(x * 20), table=0.4, bev=0.006, glint=(0,))


# ---------- finishing ----------

AURA = dict(COMMON=(0.022, 0.42), RARE=(0.03, 0.6), EPIC=(0.038, 0.8), MYTHIC=(0.046, 0.92))


def project(scene, size):
    """The gem tips in render pixels."""
    bpy.context.view_layer.update()
    out = []
    for p in TIPS:
        v = world_to_camera_view(scene, scene.camera, p)
        out.append((v.x * size, (1 - v.y) * size))
    return out


def mask_pass(scene, size):
    """The same scene with the gems white and everything else black."""
    white = bpy.data.materials.new('mask-white')
    black = bpy.data.materials.new('mask-black')
    for mat_, col in ((white, 1.0), (black, 0.0)):
        mat_.use_nodes = True
        n, l = mat_.node_tree.nodes, mat_.node_tree.links
        e = n.new('ShaderNodeEmission')
        e.inputs['Color'].default_value = (col, col, col, 1)
        l.new(e.outputs[0], n['Material Output'].inputs['Surface'])
    for obj in scene.collection.objects:
        data = getattr(obj, 'data', None)
        if obj.type not in ('MESH', 'CURVE') or data is None:
            continue
        for i in range(len(data.materials)):
            data.materials[i] = white if obj.get('gem') else black
    scene.cycles.samples = 3
    scene.cycles.use_denoising = False
    return L.shoot(size).convert('L')


def fit(img, size, margin):
    """Crop to the model and stand it on the bottom of the square; returns the mapping too."""
    box_ = img.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()
    w, h = box_[2] - box_[0], box_[3] - box_[1]
    room = size - 2 * margin
    k = min(room / w, room / h)
    nw, nh = max(1, round(w * k)), max(1, round(h * k))
    x, y = (size - nw) // 2, size - margin - nh

    def place(source):
        out = Image.new(source.mode, (size, size), 0 if source.mode == 'L' else (0, 0, 0, 0))
        out.paste(source.crop(box_).resize((nw, nh), Image.LANCZOS), (x, y))
        return out

    return place, lambda p: (x + (p[0] - box_[0]) * k, y + (p[1] - box_[1]) * k)


def glint(img, x, y, r, tint):
    """A sharp six-point glint: a long upright and level spike, two short diagonals, a hot core."""
    s = 4
    half = int(r * 1.5) + 4
    box_ = half * 2 * s
    layer = Image.new('L', (box_, box_), 0)
    d = ImageDraw.Draw(layer)
    c = half * s
    rr = r * s
    t = rr * 0.085
    for dx, dy, length, alpha in ((0, 1, 1.0, 255), (1, 0, 0.82, 255), (0.707, 0.707, 0.42, 190),
                                  (-0.707, 0.707, 0.42, 190)):
        L_ = rr * length
        px, py = -dy * t, dx * t
        d.polygon([(c + dx * L_, c + dy * L_), (c + px, c + py), (c - dx * L_, c - dy * L_), (c - px, c - py)],
                  fill=alpha)
    d.ellipse([c - t * 2.1, c - t * 2.1, c + t * 2.1, c + t * 2.1], fill=255)
    layer = layer.resize((half * 2, half * 2), Image.LANCZOS)
    soft = layer.filter(ImageFilter.GaussianBlur(r * 0.2)).point(lambda v: min(255, int(v * 1.8)))
    core = Image.new('L', layer.size, 0)
    ImageDraw.Draw(core).ellipse([half - r * 0.3, half - r * 0.3, half + r * 0.3, half + r * 0.3], fill=200)
    soft = ImageChops.lighter(soft, core.filter(ImageFilter.GaussianBlur(r * 0.22)))
    at = (int(round(x - half)), int(round(y - half)))
    for mask, col in ((soft, tint), (layer, (255, 255, 255))):
        stamp = Image.new('RGBA', layer.size, (*col, 0))
        stamp.putalpha(mask)
        full = Image.new('RGBA', img.size, (0, 0, 0, 0))
        full.paste(stamp, at)
        img.alpha_composite(full)


def pick(points, count, gap, size):
    """Up to `count` tips, the highest first, spread apart and away from the edges."""
    chosen = []
    for x, y in sorted(points, key=lambda p: p[1] + abs(p[0] - size / 2) * 0.15):
        if not (size * 0.07 < x < size * 0.93 and size * 0.05 < y < size * 0.86):
            continue
        if all(math.hypot(x - px, y - py) > gap for px, py in chosen):
            chosen.append((x, y))
        if len(chosen) >= count:
            break
    return chosen


HERO_SIZE = 560
HERO_RARITIES = ('EPIC', 'MYTHIC')


def render(c, size=256, folder='crystal/', quality=80, preview=None):
    """One specimen. Every pixel measure scales with `size`, so both sizes are framed alike."""
    k = size / 256
    TIPS.clear()
    scene = rig.reset(view=3.9, tilt=12)
    scene.cycles.samples = 14
    m, side, deep = jewels(c)
    base(c, m, side)
    VARIANTS.get(c['id'], SHAPES[c['shape']])(c, m, side, deep)
    mythic = c['rarity'] == 'MYTHIC'
    big = round(size * (1.3 if size <= 256 else 1.15))
    points = project(scene, big)
    img = L.shoot(big)
    mask = mask_pass(scene, big)

    place, at = fit(img, size, round((12 if mythic else 8) * k))
    img, mask = place(img), place(mask)
    points = [at(p) for p in points]
    alpha = img.getchannel('A')
    mask = ImageChops.multiply(mask.point(lambda v: min(255, int(v * 1.15))), alpha)
    img = L.grade(img, sat=1.14, contrast=1.1, bright=1.0)
    rgb = img.convert('RGB')
    # light spilling from the gem itself: bloom over the stone and its setting
    lit = Image.composite(rgb, Image.new('RGB', rgb.size, (0, 0, 0)), mask)
    bloom = lit.filter(ImageFilter.GaussianBlur(size * 0.022))
    rgb = ImageChops.screen(rgb, bloom.point(lambda v: int(v * 0.16)))
    hot = lit.convert('L').point(lambda v: max(0, min(255, (v - 232) * 6)))
    hot = hot.filter(ImageFilter.GaussianBlur(size * 0.012))
    rgb = ImageChops.screen(rgb, Image.composite(Image.new('RGB', rgb.size, (235, 240, 255)),
                                                 Image.new('RGB', rgb.size, (0, 0, 0)), hot))
    rgb = rgb.filter(ImageFilter.UnsharpMask(radius=1.1 * k, percent=60, threshold=2))
    rgb.putalpha(alpha)
    # a deep keyline in the stone's own hue instead of black ink
    h, s, v = split_hsv(c['color'])
    ink = tuple(int(x * 255) for x in colorsys.hsv_to_rgb(h, min(0.75, s + 0.2), 0.2))
    grown = alpha.filter(ImageFilter.MaxFilter(int(2.2 * k * 2) | 1 if k > 1 else 3)).filter(
        ImageFilter.GaussianBlur(0.8 * k))
    under = Image.new('RGBA', img.size, (*ink, 0))
    under.putalpha(grown)
    under.alpha_composite(rgb)
    img = under
    # the aura: the gem's own colour glowing around it, stronger the rarer it is
    radius, strength = AURA[c['rarity']]
    tint = L.rgbf(hsv(h, max(0.55, s) if s > 0.15 else 0.35, 1.0))
    tint = tuple(int(x * 255) for x in tint)
    if mythic:
        tint = (255, 190, 40)
    elif c['rarity'] == 'EPIC':
        tint = (196, 96, 255)
    glow = mask.filter(ImageFilter.MaxFilter(int(5 * k) | 1)).filter(ImageFilter.GaussianBlur(size * radius))
    edge = Image.new('L', img.size, 0)
    margin = int(size * 0.02)
    ImageDraw.Draw(edge).rectangle([margin, margin, size - margin, size - margin], fill=255)
    glow = ImageChops.multiply(glow.point(lambda v: min(255, int(v * strength * 1.25))),
                               edge.filter(ImageFilter.GaussianBlur(size * 0.022)))
    base_ = Image.new('RGBA', img.size, (*tint, 0))
    base_.putalpha(glow)
    base_.alpha_composite(img)
    img = base_
    count = dict(COMMON=2, RARE=2, EPIC=3, MYTHIC=4)[c['rarity']]
    # seat the glints just inside their points, not floating off them
    mx = sum(p[0] for p in points) / max(1, len(points))
    my = sum(p[1] for p in points) / max(1, len(points))
    points = [(x + (mx - x) * 0.07, y + (my - y) * 0.07) for x, y in points]
    chosen = pick(points, 5, size * 0.17, size)
    pale_tint = tuple(int(x * 255) for x in L.rgbf(hsv(h, 0.25, 1.0)))
    for i, (x, y) in enumerate(chosen[:count]):
        # a spike that would reach the edge of the picture is made shorter, then moved down: never cut
        r = size * (0.1, 0.066, 0.052, 0.045)[i]
        room = min(x, size - x) - 3 * k
        r = min(r, max(size * 0.04, room / 0.9), max(size * 0.062, (y - 3 * k) / 1.15))
        glint(img, x, max(y, r * 1.15 + 3 * k), r, pale_tint)
    if preview:
        img.save(os.path.join(preview, c['id'] + '.webp'), 'WEBP', quality=90)
    else:
        L.save(img, folder + c['id'], quality=quality)
    return [[round(x / size * 2 - 1, 3), round(y / size * 2 - 1, 3)] for x, y in chosen]


META = os.path.join(rig.ROOT, 'src', 'render', 'crystalMeta.ts')


def write_meta(tips):
    """Merge the tips just measured into src/render/crystalMeta.ts."""
    have = {}
    if os.path.exists(META):
        found = re.search(r'= (\{.*\});', open(META, encoding='utf-8').read(), re.S)
        if found:
            have = json.loads(found.group(1))
    have.update(tips)
    body = json.dumps(have, separators=(',', ':'), sort_keys=True)
    with open(META, 'w', encoding='utf-8') as f:
        f.write('/** Written by art/crystals.py: the points of each specimen, in [-1, 1] sprite units. */\n'
                f'export const CRYSTAL_TIPS: Readonly<Record<string, ReadonlyArray<readonly [number, number]>>> = '
                f'{body};\n')


def soften():
    """Pictures whose glint runs into an edge: their outer pixels fade. Rendering them anew places it inside."""
    for folder in ('crystal', 'crystal/hero'):
        for name in sorted(os.listdir(os.path.join(rig.ASSETS, folder))):
            path = os.path.join(rig.ASSETS, folder, name)
            if not name.endswith('.webp') or name.startswith('cabinet_'):
                continue
            img = Image.open(path).convert('RGBA')
            w, h = img.size
            alpha = img.getchannel('A')
            edge = max(max(alpha.crop(box_).tobytes()) for box_ in ((0, 0, w, 2), (0, 0, 2, h), (w - 2, 0, w, h)))
            if edge <= 20:
                continue
            n = round(w * 0.055)
            veil = Image.new('L', img.size, 255)
            d = ImageDraw.Draw(veil)
            for i in range(n):
                t = i / n
                d.rectangle([i, i, w - 1 - i, h], outline=int(255 * t * t * (3 - 2 * t)))
            d.rectangle([n, h - 4, w - 1 - n, h], fill=255)
            img.putalpha(ImageChops.multiply(alpha, veil))
            img.save(path, 'WEBP', quality=80 if w <= 256 else 70, method=6, alpha_quality=90)
            print('softened', folder, name, edge, flush=True)


def main(wanted, heroes_only=False, preview=None):
    tips = {}
    for c in catalog():
        if wanted and c['id'] not in wanted:
            continue
        if not heroes_only:
            tips[c['id']] = render(c, preview=preview)
            if not preview:
                write_meta(tips)
        if c['rarity'] in HERO_RARITIES and not preview:
            render(c, HERO_SIZE, 'crystal/hero/', 70)
        print('crystal', c['id'], flush=True)


if __name__ == '__main__':
    args = sys.argv[1:]
    preview = None
    if '--preview' in args:
        i = args.index('--preview')
        preview = args[i + 1]
        del args[i:i + 2]
        os.makedirs(preview, exist_ok=True)
    if '--soften' in args:
        soften()
        sys.exit()
    main([a for a in args if a != '--hero'], heroes_only='--hero' in args, preview=preview)
