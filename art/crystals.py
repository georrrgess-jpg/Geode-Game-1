"""The 54 crystal specimens: src/assets/crystal/<id>.webp (256px), and for the Epic and Mythic
ones a sharp src/assets/crystal/hero/<id>.webp (560px) for the discovery reveals. It also writes
src/render/crystalMeta.ts: where the tips of each specimen ended up, so the game's animated
glints land on real points of the stone.

Names, colours and shapes are read from src/data/catalog.ts, so there is one source of truth.
The six of Coral Lagoon take their shapes from art/lagoon_more.py.

The gems are not lit like ordinary objects. Each facet carries one painted tone, lighter towards the
lamp and darker away from it, and lets a part of the light through: behind it one sees the back
facets of the same stone, bent as glass bends them. A thin coat takes the reflections of the workshop.
No glow, no aura: the cabinet and the stage draw their own light.

    python art/crystals.py [--preview DIR | --out DIR] [--part 0/2] [id ...]
    python art/crystals.py --soften      lets glints that older renders cut at the edge taper out instead
"""
import colorsys
import fcntl
import json
import math
import os
import random
import re
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import rig  # noqa: E402  (imports bpy, which provides mathutils)
import bpy  # noqa: E402
import numpy as np  # noqa: E402
import bmesh  # noqa: E402
from bpy_extras.object_utils import world_to_camera_view  # noqa: E402
from mathutils import Euler, Matrix, Vector  # noqa: E402
from PIL import Image, ImageChops, ImageDraw, ImageFilter  # noqa: E402
import icons_lib as L  # noqa: E402
from icons_lib import TAU  # noqa: E402

rad = math.radians
SLOT_RARITY = ['COMMON', 'COMMON', 'RARE', 'RARE', 'EPIC', 'MYTHIC']
# (dark, main, light, worn edge) rock of each place: duller and darker than any gem that stands on it
STONE = [
    ('#4E443C', '#857868', '#B0A28C', '#D8CBB2'), ('#28303E', '#546174', '#8492A2', '#B4C0CA'),
    ('#7A3412', '#BC6A2E', '#DE9A54', '#F6CB90'), ('#2C1B48', '#5A3F84', '#8C70B6', '#BBA4DA'),
    ('#234468', '#5288AE', '#92C2DA', '#D2ECF6'), ('#1C1412', '#40302C', '#6C544C', '#A08478'),
    ('#352722', '#6E5648', '#9C8270', '#CBB49C'), ('#18203A', '#36456A', '#62769E', '#98AACC'),
    ('#5E4C3A', '#A08464', '#CCB48E', '#EEDDBC'),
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
        # white stones: cool steel-blue shadows so the facets read, neither grey nor violet
        if s > 0.13:  # a clearly tinted pale stone keeps its hue in the shade
            return [hsv(h, 0.62, 0.42), hsv(h, 0.46, 0.7), hsv(h, 0.32, 0.92), hsv(h, 0.2, 1.0), hsv(h, 0.09, 1.0), '#FFFFFF']
        base_h = h if s > 0.08 and 0.4 < h < 0.64 else 0.57
        return [hsv(0.59, 0.66, 0.36), hsv(0.58, 0.46, 0.62), hsv(base_h, 0.27, 0.85),
                hsv(base_h, 0.11, 0.97), hsv(h2 if s2 > 0.05 else 0.1, 0.06, 1.0), '#FFFFFF']
    # warm stones deepen towards red, cool ones towards blue
    drift = -0.045 if (h < 0.17 or h > 0.9) else 0.04 if h < 0.6 else 0.015 if h < 0.72 else -0.015
    s = max(s, 0.62) if s > 0.3 else s
    deep = hsv(h + drift * 1.6, min(1, s + 0.22), 0.34 * max(v, 0.6) / 0.8)
    mid = hsv(h + drift, min(1, s + 0.16), 0.7 * max(v, 0.66))
    base = hsv(h, min(1, s + 0.06), min(1, v * 1.12 + 0.04))
    lift = h2 if s2 > 0.12 else h - drift
    light = hsv((h + lift) / 2 if abs(lift - h) < 0.12 else h - drift * 0.4, max(0.3, min(0.66, s * 0.7)), 1.0)
    pale = hsv(lift if abs(lift - h) < 0.2 else h - drift, 0.24, 1.0)
    return [deep, mid, base, light, pale, '#FFFFFF']


STOPS = (0.0, 0.26, 0.56, 0.8, 0.94, 1.08)


class Gem:
    """The material of one stone: a painted tone for each facet, and the back facets seen through it."""

    def __init__(self, name, color, color2, core=0.26, lift=0.0, clear=0.34, gloss=1.0, stops=None, stops2=None, rough=0.09, sided=0.0,
                 **_older):
        # (art/heart.py still names the settings of the older material: they mean nothing here)
        # `stops2` is a second colour of the same stone; the point attribute 'blend' says where it reigns
        # `sided` (0..1) gives every facet of a pale stone a plain place: the light side, the middle or the dark side
        self.sided = sided
        stops = stops or palette(color, color2)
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

        def painted(attribute):
            tone = new('ShaderNodeAttribute', attribute_name=attribute).outputs['Fac']
            heart = new('ShaderNodeAttribute', attribute_name='core').outputs['Fac']
            k = math_('ADD', tone, math_('MULTIPLY_ADD', heart, core, lift - core * 0.3))

            def coloured(six):
                ramp = new('ShaderNodeValToRGB')
                el = ramp.color_ramp.elements
                el[0].position, el[0].color = STOPS[0], rig.linear(six[0])
                el[1].position, el[1].color = 1.0, rig.linear(six[-1])
                for p, col in zip(STOPS[1:-1], six[1:-1]):
                    el.new(p).color = rig.linear(col)
                l.new(k, ramp.inputs['Fac'])
                emit = new('ShaderNodeEmission')
                l.new(ramp.outputs['Color'], emit.inputs['Color'])
                return emit.outputs[0]

            if not stops2:
                return coloured(stops)
            return mix(new('ShaderNodeAttribute', attribute_name='blend').outputs['Fac'], coloured(stops), coloured(stops2))

        def mix(fac, a, b):
            node = new('ShaderNodeMixShader')
            if isinstance(fac, float):
                node.inputs[0].default_value = fac
            else:
                l.new(fac, node.inputs[0])
            l.new(a, node.inputs[1])
            l.new(b, node.inputs[2])
            return node.outputs[0]

        bend = new('ShaderNodeBsdfRefraction')
        bend.inputs['IOR'].default_value = 1.42
        bend.inputs['Roughness'].default_value = 0.0
        front = mix(clear, painted('tone'), bend.outputs[0])
        coat = new('ShaderNodeBsdfGlossy')
        coat.inputs['Color'].default_value = (gloss, gloss, gloss, 1)
        coat.inputs['Roughness'].default_value = rough
        edge = new('ShaderNodeFresnel')
        edge.inputs['IOR'].default_value = 1.38
        front = mix(edge.outputs[0], front, coat.outputs[0])
        behind = new('ShaderNodeNewGeometry').outputs['Backfacing']
        out = new('ShaderNodeOutputMaterial')
        l.new(mix(behind, front, painted('back')), out.inputs['Surface'])
        self.mat = m


# neighbours differ a little, but the light decides: one light side, one dark side
JITTER = (-0.13, -0.05, 0.0, 0.06, 0.12)


def refine(me, size, f):
    """Cuts a mesh until no edge is longer than `size` and paints `core` and `blend` on its points."""
    bm = bmesh.new()
    bm.from_mesh(me)
    for _ in range(12):
        bmesh.ops.triangulate(bm, faces=[p for p in bm.faces if len(p.verts) > 3])
        long_ = [e for e in bm.edges if e.calc_length() > size]
        if not long_:
            break
        bmesh.ops.subdivide_edges(bm, edges=long_, cuts=1)
    bmesh.ops.triangulate(bm, faces=[p for p in bm.faces if len(p.verts) > 3])
    bm.normal_update()
    points, normals = np.array([v.co[:] for v in bm.verts]), np.array([v.normal[:] for v in bm.verts])
    bm.to_mesh(me)
    bm.free()
    for name_, data in zip(('core', 'blend'), f(points, normals)):
        layer = me.attributes.get(name_) or me.attributes.new(name_, 'FLOAT', 'POINT')
        layer.data.foreach_set('value', np.asarray(data, dtype=np.float32))


def smooth(a, b, x):
    q = np.clip((x - a) / (b - a), 0, 1)
    return q * q * (3 - 2 * q)


def cleaved(planes, room=2.4):
    """What is left of a block when every plane (nx, ny, nz, distance) has cut its part away: few faces, large and crisp."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=room * 2)
    for nx, ny, nz, far in planes:
        nrm = Vector((nx, ny, nz)).normalized()
        res = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=nrm * far, plane_no=nrm, clear_outer=True)
        cut = [e for e in res['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
        if cut:
            bmesh.ops.holes_fill(bm, edges=cut)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.004)
    bm.verts.index_update()
    verts, faces = [v.co[:] for v in bm.verts], [[v.index for v in p.verts] for p in bm.faces]
    bm.free()
    return verts, faces


def gem_obj(verts, faces, gem, loc=(0, 0, 0), rot=(0, 0, 0), seed=1, bev=0.014, core=None, tips=(), bias=0.0,
            spread=1.0, contrast=1.0, paint=None, ridge=0.6, fine=None):
    """A faceted gem. Edges are chamfered and the chamfers painted bright, so every ridge catches
    light; `core(v)` says how much inner light (0..1) reaches a vertex; `paint(center, normal, tone)`
    may set the tone of a facet itself. `fine=(size, f)` cuts the facets into small pieces, each keeping its facet's tone,
    and f(points, normals) returns what `core` (may be negative) and `blend` are at every point: veins, bands, bubbles."""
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
    values, behind = [], []
    for poly, edge in zip(me.polygons, edges):
        nrm = (matrix @ poly.normal).normalized()
        lit = nrm.dot(L.LIGHT)
        k = 0.29 + bias + lit * spread * 0.62 + rnd.choice(JITTER) * contrast
        if gem.sided:
            k += (0.56 - 0.5 * nrm.x + 0.18 * nrm.z + rnd.choice(JITTER) * 0.35 - k) * gem.sided
        if paint:
            k = paint(poly.center, nrm, k)
        if edge:
            k = ridge + lit * 0.4
        values.append(max(0.03, min(1.02, k)))
        # what the front facets see through the stone: broad patches, light gathered low on the right
        far = 0.4 + 0.34 * nrm.dot(Vector((0.6, 0.3, -0.7))) + rnd.choice((-0.24, -0.08, 0.1, 0.26))
        behind.append(0.62 if edge else max(0.05, min(0.95, far)))
    for name_, data in (('tone', values), ('back', behind)):
        layer = me.attributes.new(name_, 'FLOAT', 'FACE')
        layer.data.foreach_set('value', data)
    if fine:
        refine(me, *fine)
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


def brilliant(gem, outline, depth, y=0.0, seed=1, table=0.5, center=None, back=0.55, bev=0.009, rings=True,
              glint=(), rot=(0, 0, 0), loc=(0, 0, 0)):
    """A cut stone seen face on: girdle, a ring of star facets, the table and a fan across it."""
    n = len(outline)
    if max(p[0] for p in outline) - min(p[0] for p in outline) < 0.45:
        bev = 0.0  # on a small stone bright edges would leave nothing of its colour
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
                   tips=[verts[i] for i in glint], spread=1.6, bias=-0.27, contrast=1.5,
                   ridge=0.46)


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
    return gem_obj(verts, faces, gem, seed=seed, bev=bev, tips=[verts[i] for i in tips], spread=1.3,
                   bias=-0.14)


def spun(pts, x, z, angle):
    c, s = math.cos(rad(-angle)), math.sin(rad(-angle))
    return [(x + px * c - pz * s, z + px * s + pz * c) for px, pz in pts]


OWN_STOPS = {
    'smoky-quartz': ['#23160F', '#543C2E', '#8D7060', '#BFA693', '#EADBCB', '#FFFFFF'],
    'charred-glass': ['#0C080A', '#241C20', '#463C44', '#857C86', '#DDD2D2', '#FFFFFF'],
    'sovereign-prism': ['#5A2600', '#A85E00', '#EDA600', '#FFD02E', '#FFEE9A', '#FFFFFF'],
    'ember-flint': ['#240A06', '#5E1C0C', '#B23C14', '#F07A2C', '#FFC680', '#FFFFFF'],
    'dust-fragment': ['#262048', '#524A8C', '#8A7EC2', '#BDB2EA', '#E8E2FF', '#FFFFFF'],
    'starlight-opal': ['#4A4E9C', '#8792DA', '#B8C6F6', '#E8EEFF', '#FFFFFF', '#FFFFFF'],
    'chalk-quartz': ['#3C4C6C', '#7890B4', '#B2C4DA', '#EEF1F2', '#FFFEFA', '#FFFFFF'],
    'ice-shard': ['#12568E', '#2F92CE', '#7CCEF2', '#D2F3FF', '#FAFEFF', '#FFFFFF'],
}
SIDED = {'chalk-quartz': 0.85, 'ice-shard': 0.85}  # how plainly the facets of a pale stone take sides


def jewels(c):
    """Main gem, a lighter companion and a deeper one."""
    col, col2 = c['color'], c['color2']
    h, s, v = split_hsv(col)
    pale = is_pale(col)
    main = Gem('a', col, col2, core=0.2 if pale else 0.28, stops=OWN_STOPS.get(c['id']), sided=SIDED.get(c['id'], 0.0))
    if c['shape'] in ('shard', 'leaf', 'needle', 'prism', 'orb', 'star', 'heart', 'drop'):
        side_col = L.mix(col, col2, 0.55) if not pale else hsv(0.55, 0.24, 0.98)
    else:
        side_col = L.mix(col, col2, 0.4) if not pale else hsv(0.57, 0.18, 0.98)
    side = Gem('b', side_col, col2, sided=SIDED.get(c['id'], 0.0))
    deep_col = hsv(h - 0.03 if h < 0.17 or h > 0.9 else h + 0.05, min(1, s + 0.15), v * 0.74) if not pale \
        else hsv(0.58, 0.36, 0.86)
    deep = Gem('c', deep_col, col, lift=-0.03, sided=SIDED.get(c['id'], 0.0))
    if c['id'] == 'charred-glass':  # black glass with a splinter that still glows
        side, deep = Gem('b', '#F2661A', '#FFD08A'), main
    elif c['id'] == 'sovereign-prism':
        side = deep = Gem('b', '#7C46F0', '#D9C2FF')
    elif c['id'] in OWN_STOPS and not pale:
        side, deep = main, Gem('c', col, col2, lift=-0.1, stops=OWN_STOPS[c['id']])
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

    gem_obj(verts, faces, gem, seed=seed, bev=0.012, core=core, tips=[verts[i] for i in glint], spread=1.45, bias=-0.2)


def v_starlight(c, m, side, deep):
    """A star of opal: each plane catches another pale colour of the night."""
    s = c['seed']
    cz = 0.42
    rose = Gem('rose', '#F6CFE2', '#FFF4FA', stops=['#7C4E78', '#C485BE', '#F0A0D6', '#FFC2EA', '#FFE4F6', '#FFFFFF'])
    sky = Gem('sky', '#A9DCF2', '#F0FDFF', stops=['#1E5A8C', '#4E9CDC', '#7CCBFA', '#AEE4FF', '#DDF5FF', '#FFFFFF'])
    star = star_cut(m, rays(5, (1.08,), 0.5), 0, cz, 0.4, -0.02, s, glint=(0, 2, 8))
    for g in (rose, sky):
        star.data.materials.append(g.mat)
    for poly in star.data.polygons:
        a = math.degrees(math.atan2(poly.center.z - cz, poly.center.x)) % 360
        poly.material_index = int((a + 18) // 36) % 3
    star_cut(Gem('white', '#F2FAFF', '#FFFFFF', lift=0.04, core=0.1, clear=0.1), rays(5, (0.42,), 0.2, 270), 0, cz, 0.16, -0.36, s + 2)
    pt(side, -0.42, BASE_Z - 0.1, 0.66, 0.16, lean=-38, y=0.1, seed=s + 3)
    pt(deep, 0.44, BASE_Z - 0.1, 0.6, 0.15, lean=40, y=0.1, seed=s + 4)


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
    coronet(c, s, [(0.0, 0.17, c['color2'], -0.52), (-0.46, 0.11, '#5C8CFF', -0.44), (0.46, 0.11, '#5C8CFF', -0.44)])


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
    globe = Gem('globe', col, col2, core=0.3)

    def core(v):
        return max(0.0, 1 - math.hypot(v.x - cx - 0.16, v.z - cz + 0.22) * 1.55)

    obj = gem_obj(verts, faces, globe, seed=s, bev=0.008, core=core)
    # a second colour swirling through the globe
    second = Gem('globe2', col2 if not pale else hsv(0.9, 0.22, 1.0), col, core=0.3)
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
              [(0.0, -0.5, -0.66), (0.0, -0.76, -0.4), (0.0, -0.74, -0.2)]], 0.07)


def s_drop(c, m, side, deep):
    s = c['seed']
    profile = [(0.0, -0.64), (0.36, -0.56), (0.62, -0.32), (0.7, -0.02), (0.6, 0.32), (0.4, 0.66), (0.2, 0.98),
               (0.0, 1.34)]
    z0 = 0.16
    if c['id'] == 'pearl-drop':
        smooth = [(0, -0.64), (0.34, -0.57), (0.58, -0.37), (0.69, -0.08), (0.64, 0.22), (0.5, 0.5), (0.33, 0.76),
                  (0.18, 1.0), (0.07, 1.18), (0, 1.3)]
        pearl = L.mottled('pearl', '#F7BFCB', '#BFDDF2', scale=1.5, rough=0.1, metal=0.5, relief=0.02)
        ramp = pearl.node_tree.nodes['Color Ramp'].color_ramp.elements
        ramp[0].position, ramp[1].position = 0.34, 0.68
        ramp.new(0.5).color = rig.linear('#FFF0DC')
        p = pearl.node_tree.nodes['Principled BSDF']
        p.inputs['Coat Weight'].default_value = 1.0
        p.inputs['Emission Color'].default_value = rig.linear('#F2D8C8')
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
          center=(0, 0.3), ridge=0.6):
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
                   spread=1.15, ridge=ridge)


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


def marquise(gem, x, z, length, width, angle, y, seed, thick=0.5, glint=False):
    """A pointed petal of two clear planes meeting in one ridge."""
    ridge = spun([(0.0, length * q) for q in (0.2, 0.5, 0.8)], x, z, angle)
    return ridge_blade(gem, almond(x, z, length, width, angle), ridge, width * thick, y=y, seed=seed, bev=0.012, tips=(7,) if glint else ())


def v_bloom(c, m, side, deep):
    """Three pointed petals cut as marquise stones, opened like an orchid."""
    s = c['seed']
    cx, cz = 0.0, -0.1  # the two lower petals stand on the rock
    seat(0.0, 0.08, -0.62, 0.66, 0.36)
    for i, (angle, ln, w, g, y) in enumerate([(-68, 1.14, 0.34, side, 0.06), (68, 1.14, 0.34, side, 0.06),
                                              (0, 1.34, 0.42, m, -0.04), (-138, 0.8, 0.24, deep, 0.14),
                                              (138, 0.8, 0.24, deep, 0.14)]):
        marquise(g, cx, cz, ln, w * 1.08, angle, y, s + i, glint=i < 3)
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
    a, b, t = (-1.06, -0.64), (1.06, -0.64), (0.0, 1.22)
    seat(0.0, -0.06, -0.62, 0.8, 0.42)
    outline = []
    for p, q in ((a, b), (b, t), (t, a)):
        for i in range(4):
            k = i / 4
            x, z = p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k
            bulge = math.sin(k * math.pi) * 0.1
            dx, dz = x, z + 0.02
            d = math.hypot(dx, dz) or 1
            outline.append((x + dx / d * bulge, z + dz / d * bulge))
    brilliant(m, outline, 0.38, seed=s, table=0.46, center=(0, -0.04), back=0.7, glint=(8, 0, 4))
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
    """The sceptre of the vault: a broad waisted pillar, gold above and violet below as ametrine grows,
    with a stepped crown, in a tilted ring of crown metal."""
    s = c['seed']
    gold_stops, violet_stops = OWN_STOPS['sovereign-prism'], ['#2A0A66', '#5420B8', '#8A48F0', '#C07CFF', '#F0C8FF', '#FFFFFF']
    stone = Gem('sceptre', c['color'], c['color2'], core=0.2, clear=0.3, stops=gold_stops, stops2=violet_stops)
    # (radius, height) of the steps, each turned half a step against the last, so that the planes are long triangles
    steps = [(0.36, -0.74), (0.66, -0.26), (0.53, 0.34), (0.74, 0.98), (0.47, 1.36), (0.0, 1.86)]
    seg, verts, rows = 6, [], []
    for q, (r, z) in enumerate(steps[:-1]):
        rows.append(list(range(len(verts), len(verts) + seg)))
        for i in range(seg):
            a = rad(-90 + 9) + (i + (q % 2) / 2) * TAU / seg
            verts.append((math.cos(a) * r, math.sin(a) * r * 0.86, z))
    verts.append((0.0, -0.02, steps[-1][1]))
    faces = [list(reversed(rows[0]))] + [[rows[-1][i], rows[-1][(i + 1) % seg], len(verts) - 1] for i in range(seg)]
    for q in range(len(rows) - 1):
        a, b = rows[q], rows[q + 1]
        for i in range(seg):
            j = (i + 1) % seg
            faces += [[a[i], a[j], b[i]], [a[j], b[j], b[i]]] if q % 2 == 0 else [[a[i], b[j], b[i]], [a[i], a[j], b[j]]]
    rnd = random.Random(s)

    def cutlight(p, nrm, k):  # one light side, one middle, one deep side; the crown catches more
        return 0.5 - 0.6 * nrm.x + 0.42 * nrm.z + rnd.choice((-0.07, 0.0, 0.07))

    def heart(v):
        return max(0.0, 1 - math.hypot((v.x - 0.05) * 1.3, (v.z - 0.72) * 0.9) * 1.3)

    obj = gem_obj(verts, faces, stone, seed=s, bev=0.013, paint=cutlight, core=heart, ridge=0.66)
    blend = obj.data.attributes.new('blend', 'FLOAT', 'POINT')
    blend.data.foreach_set('value', [max(0.0, min(1.0, (0.5 + 0.3 * v.co.x - v.co.z) / 0.4)) for v in obj.data.vertices])
    TIPS.extend([Vector((0, -0.05, 1.86)), Vector((-0.64, -0.3, 0.98))])
    gold = L.brass(0.18)
    violet = Gem('violet', c['color2'], '#E4D4FF')
    turns = [i * TAU / 40 for i in range(41)]
    L.tube([(math.cos(a) * 1.0, math.sin(a) * 0.72, 0.4 + math.cos(a) * 0.36) for a in turns], 0.055, gold)
    for i, a in enumerate((0.15, 2.5, 3.75, 5.3)):
        x, y, z = math.cos(a) * 1.0, math.sin(a) * 0.72, 0.4 + math.cos(a) * 0.36
        solid(violet, [(0, -0.26), (0.17, 0), (0, 0.26)], seg=6, seed=s + i + 1, loc=(x, y - 0.02, z))
    amber = Gem('amber', '#FFB400', '#FFF0B0', stops=gold_stops)
    chips_at(c, amber, amber, [(-0.56, 0.62, -30, -0.2), (0.58, 0.54, 32, -0.2), (-0.3, 0.36, -14, -0.46), (0.34, 0.3, 18, -0.46)])
    TIPS.extend([Vector((-1.0, 0, 0.04)), Vector((1.0, 0, 0.76))])


def v_oval(c, m, side, deep):
    """A wide domed oval, set low and broad."""
    s = c['seed']
    outline = [(math.cos(i * TAU / 14) * 1.08, 0.04 + math.sin(i * TAU / 14) * 0.62) for i in range(14)]
    brilliant(m, outline, 0.44, seed=s, table=0.48, back=0.7, glint=(5, 1))
    chips_at(c, side, deep, [(-0.8, 0.42, -58, -0.3), (0.8, 0.4, 60, -0.3)])


def v_boulder(c, m, side, deep):
    """A polished lump of jasper in a few large planes: moss green, darker moss in soft veins, one band of warm brown."""
    s = c['seed']
    moss = Gem('moss', c['color'], c['color2'], core=0.5, clear=0.05, gloss=0.8, rough=0.14, sided=0.7,
               stops=['#16260E', '#36561E', '#6A9434', '#A2C858', '#DDF0A4', '#FFFFFF'],
               stops2=['#38180A', '#7C3C14', '#C07428', '#E8AC5C', '#FBE2B0', '#FFFFFF'])

    def pattern(p, n):
        x, y, z = p.T
        u = x + 0.16 * np.sin(z * 2.9 + y * 2) + 0.05 * np.sin(z * 9 + x * 5)
        w = z + 0.15 * np.sin(x * 3.3 + 1 + y * 2) + 0.045 * np.sin(x * 10 - z * 4)
        veins = np.zeros(len(p))
        for a_, far, wide, strong in ((1.0, 0.62, 0.05, 1.0), (0.5, -0.34, 0.038, 0.8), (1.9, 0.0, 0.034, 0.75), (2.5, -0.66, 0.045, 0.9)):
            q = np.abs(u * math.cos(a_) + w * math.sin(a_) - far) / (wide * (1 + 0.5 * np.sin(u * 4 + w * 3 + a_)))
            veins = np.maximum(veins, strong * (1 - smooth(0.55, 1.9, q)))
        across = w * 0.86 + u * 0.5 - 0.42
        band = 1 - smooth(0.13, 0.165, np.abs(across))
        rim = np.exp(-((np.abs(across) - 0.185) / 0.026) ** 2)  # a pale seam on either side of the brown
        stripe = np.exp(-((across + 0.02) / 0.03) ** 2)
        return 0.3 - 0.5 * veins * (1 - band) + 0.36 * rim - 0.34 * stripe * band, band

    for i, (loc, planes) in enumerate([
            ((0.2, 0.06, 0.1), [(-1, -0.2, 0.42, 0.5), (1, -0.24, 0.16, 0.56), (0.55, -0.2, 1, 1.06), (-0.4, -0.3, 1, 1.13), (-0.42, -1, 0.3, 0.52),
                                (0.7, -1, 0.12, 0.54), (0.1, -0.7, 1, 1.04), (0, 0, -1, 0.72), (0, 1, 0, 0.5)]),
            ((-0.42, 0.0, -0.1), [(-1, -0.1, 0.16, 0.52), (-0.7, -0.3, 1, 0.58), (0.2, -0.3, 1, 0.62), (1, -0.2, 0.5, 0.62), (-0.62, -1, 0.2, 0.6),
                                  (0.3, -1, 0.42, 0.6), (-1, 0, -0.8, 0.68), (0, 0, -1, 0.52), (0, 1, 0, 0.4)]),
            ((0.56, -0.08, -0.22), [(1, -0.1, 0.3, 0.44), (0.4, -0.3, 1, 0.42), (-1, -0.2, 0.7, 0.5), (0.62, -1, 0.24, 0.48), (-0.4, -1, 0.3, 0.52),
                                    (1, 0, -0.7, 0.5), (0, 0, -1, 0.4), (0, 1, 0, 0.4)])]):
        verts, faces = cleaved(planes)
        at = np.array(loc)
        gem_obj(verts, faces, moss, loc=loc, seed=s + i, bev=0.024, contrast=0.5, ridge=0.4, fine=(0.034, lambda p, n, at=at: pattern(p + at, n)))
    TIPS.extend([Vector((0.1, -0.4, 1.1)), Vector((-0.7, -0.4, 0.34)), Vector((0.8, -0.4, 0.06))])
    chips_at(c, side, deep, [(-0.84, 0.46, -34, -0.35), (0.86, 0.34, 40, -0.4)])


def v_arrowhead(c, m, side, deep):
    """A knapped flint arrowhead, barbed, standing on its tang."""
    s = c['seed']
    outline = [(-0.17, -0.62), (-0.26, -0.2), (-0.82, -0.44), (-0.8, 0.0), (-0.72, 0.38), (-0.56, 0.78), (-0.32, 1.2), (0.0, 1.6),
               (0.3, 1.22), (0.58, 0.8), (0.7, 0.4), (0.82, 0.02), (0.78, -0.42), (0.26, -0.2), (0.19, -0.62)]
    ridge_blade(m, outline, [(0, -0.34), (-0.05, 0.1), (0.05, 0.6), (-0.02, 1.12)], 0.3, seed=s, tips=(7, 2, 12))
    chips_at(c, side, deep, [(-0.62, 0.46, -44, -0.25), (0.6, 0.6, 36, -0.2), (0.34, 0.28, 18, -0.42)])


def v_fragments(c, m, side, deep):
    """Three broken pieces of star dust hanging apart in the air, each with a spark still alight in it."""
    s = c['seed']
    glow = ['#7A3A8C', '#D46AA8', '#FFA98C', '#FFD98A', '#FFF6D0', '#FFFFFF']
    dust = Gem('dust', c['color'], c['color2'], core=0.62, clear=0.12, sided=0.75, stops=OWN_STOPS[c['id']], stops2=glow)
    for i, (cx, cz, size, turn) in enumerate([(-0.34, 0.34, 0.62, 14), (0.62, 1.0, 0.37, -28), (0.7, -0.08, 0.36, 58)]):
        rnd = random.Random(s + i * 5)
        planes = []
        for k in range(6):  # the rim: six uneven sides
            a = rad(k * 60 + rnd.uniform(-14, 14))
            planes.append((math.cos(a), rnd.uniform(-0.25, 0.1), math.sin(a), size * rnd.uniform(0.78, 1.0)))
        # the front: a table a little off the middle and three planes falling away from it
        planes += [(-0.16, -1, 0.12, size * 0.5), (-0.75, -1, 0.5, size * 0.62), (0.8, -1, 0.1, size * 0.62), (0.0, -1, -0.9, size * 0.64), (0, 1, 0, size * 0.45)]
        verts, faces = cleaved(planes)

        def spark(p, n, size=size):
            d = np.hypot(p[:, 0] - 0.08 * size, p[:, 2] + 0.06 * size) / size
            lit = np.exp(-(d / 0.17) ** 2) + 0.4 * np.exp(-(d / 0.42) ** 2)
            return 0.3 + lit * 0.62, smooth(0.12, 0.75, lit)

        gem_obj(verts, faces, dust, loc=(cx, -0.02 * i, cz), rot=(0, rad(turn), 0), seed=s + i, bev=0.014, contrast=0.6, ridge=0.6, fine=(0.04, spark))
        TIPS.append(Vector((cx - 0.3 * size, -0.4, cz + 0.7 * size)))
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


# ---------- version 8: shapes that no other stone of the shelf shares ----------


def rhomb(gem, gilt, at, size, tall, turn, seed, gilded=(), nod=17, wide=1.0):
    """A cleavage rhomb of calcite: three clear planes to the eye, the edges behind shining through, some front edges gilded.
    `gilded` names edges by their two corners, each a sum of 1 (right), 2 (back) and 4 (up)."""
    skew = rad(104)  # calcite always breaks at nearly this angle
    a, b = Vector((wide, 0, 0)), Vector((math.cos(skew), math.sin(skew), 0))
    up = Vector((-0.27, 0.0, 1)) * tall
    turned = Matrix.Rotation(rad(nod), 3, 'X') @ Matrix.Rotation(rad(turn), 3, 'Z')
    base_ = Matrix.Rotation(rad(nod), 3, 'X')
    corner = [Vector(at) + turned @ ((a * ((i & 1) - 0.5) + b * ((i >> 1 & 1) - 0.5)) * size) + base_ @ (up * (i >> 2 & 1) * size) for i in range(8)]
    faces = [[0, 1, 5, 4], [1, 3, 7, 5], [3, 2, 6, 7], [2, 0, 4, 6], [4, 5, 7, 6], [1, 0, 2, 3]]
    low, high = min(v.z for v in corner), max(v.z for v in corner)
    mid = sum(corner, Vector()) / 8

    def seen(p):  # as the camera has it: across and up
        p = np.atleast_2d(np.array(p))
        return np.stack([p[:, 0], p[:, 2] * math.cos(rad(12)) + p[:, 1] * math.sin(rad(12))], 1)

    def away(p, i, j, k):  # how far a point lies, as seen, from the edge between two corners
        q0, q1 = seen(mid + (corner[i] - mid) * k)[0], seen(mid + (corner[j] - mid) * k)[0]
        e = q1 - q0
        return np.hypot(*(p - q0 - np.clip((p - q0) @ e / (e @ e), 0, 1)[:, None] * e).T)

    def planes(p, nrm, k):
        return 0.92 if nrm.z > 0.6 else 0.64 if nrm.x < 0 else 0.2

    def inner(p, n):  # light gathers in the depth of the stone; the edges behind shine through, thickened by the glass
        s2 = seen(p)
        h = (p[:, 2] - low) / (high - low)
        q = 0.12 + 0.6 * np.clip(0.5 - h, 0, 1) + 0.05 * np.sin(p[:, 0] * 7 / size + p[:, 2] * 5 / size + seed)
        for i, j in ((2, 0), (2, 3), (2, 6)):
            d = away(s2, i, j, 0.93) / size
            q += 0.26 * np.exp(-(d / 0.017) ** 2) + 0.07 * np.exp(-(d / 0.07) ** 2)
        behind = seen(mid + (corner[2] - mid) * 0.93)[0]
        q += 0.09 * (s2[:, 0] > behind[0]) - 0.05
        grain = (s2[:, 1] + 0.27 * s2[:, 0]) / size + 0.21 * seed  # a cleavage seam lies along the grain
        q += 0.16 * np.exp(-((grain % 0.7 - 0.35) / 0.012) ** 2)
        for i, j in gilded:  # the gold throws a thin shade
            q -= 0.34 * np.exp(-(away(s2, i, j, 1.0) / 0.05) ** 2)
        return q, np.zeros(len(p))

    gem_obj([v[:] for v in corner], faces, gem, seed=seed, bev=0.012 * size + 0.006, paint=planes, ridge=0.82, fine=(0.034, inner))
    for i, j in gilded:
        L.tube([mid + (corner[k] - mid) * 1.004 for k in (i, j)], 0.031, gilt, smooth=False)
    return corner


def v_giltstair(c, m, side, deep):
    """Clear honey rhombs of calcite grown into a small stair, some of their edges gilded."""
    s = c['seed']
    honey = Gem('honey', '#F2B84A', '#FFF0C0', core=1.0, lift=0.18, clear=0.14, stops=['#7C3A08', '#C67C24', '#F3BC5C', '#FFE4A2', '#FFF8E0', '#FFFFFF'])
    cream = Gem('cream', '#F6D691', '#FFF9E6', core=1.0, lift=0.18, clear=0.14, stops=['#8A4A14', '#D29444', '#F6D088', '#FFEFC6', '#FFFCF0', '#FFFFFF'])
    leaf = L.gold('#FFAE00', 0.16, 0.35)
    seat(0.0, -0.05, BASE_Z + 0.03, 0.92, 0.5)
    # (corner 1 is the one towards the eye)
    rhomb(cream, leaf, (-0.12, 0.2, -0.78), 0.84, 1.46, 40, s + 1, gilded=((4, 5), (5, 7), (1, 5)), wide=1.12)
    rhomb(honey, leaf, (-0.3, 0.32, 0.18), 0.5, 1.86, 44, s + 2, gilded=((4, 5), (5, 7)))
    rhomb(honey, leaf, (0.58, 0.04, -0.72), 0.7, 0.98, 37, s, gilded=((4, 5), (5, 7)), wide=1.2)
    rhomb(honey, leaf, (-0.68, -0.2, -0.7), 0.46, 1.1, 43, s + 5, gilded=((4, 5), (5, 7)))
    rhomb(cream, leaf, (0.1, -0.52, -0.74), 0.34, 0.9, 39, s + 3)
    TIPS.extend([Vector((-0.5, 0.1, 1.12)), Vector((0.5, -0.3, -0.02)), Vector((-0.8, -0.1, 0.42))])


def v_honey(c, m, side, deep):
    """A piece of honeycomb with one great drop running down over it."""
    s = c['seed']
    wax = Gem('wax', '#C9720E', '#FFC04E', core=0.1, lift=-0.08, clear=0.2)
    cellar = Gem('cell', '#A84808', '#FF9A2A', core=0.2, lift=-0.16, clear=0.2)
    r, step = 0.36, 0.36 * math.sqrt(3)
    for row, (z, xs) in enumerate([(1.18, (-0.5, 0.5)), (0.64, (-1.0, 0.0, 1.0)), (0.1, (-1.5, -0.5, 0.5, 1.5)), (-0.44, (-1.0, 0.0, 1.0))]):
        for j, q in enumerate(xs):
            x = q * step * 0.98
            outer, inner = L.ngon(6, r, rad(90), x, z), L.ngon(6, r * 0.7, rad(90), x, z)
            n = 6
            verts = [(a, 0.18, b) for a, b in outer] + [(a, -0.16, b) for a, b in outer] + \
                    [(a, -0.16, b) for a, b in inner] + [(a, 0.1, b) for a, b in inner]
            faces = []
            for i in range(n):
                k = (i + 1) % n
                faces += [[i, k, n + k, n + i], [n + i, n + k, 2 * n + k, 2 * n + i], [2 * n + i, 2 * n + k, 3 * n + k, 3 * n + i],
                          [3 * n + i, 3 * n + k, k, i]]
            gem_obj(verts, faces, wax, seed=s + row * 5 + j, bev=0.018, contrast=0.4, tips=[verts[n]] if row == 1 and j != 1 else ())
            brilliant(cellar if (row + j) % 3 else m, L.ngon(6, r * 0.72, rad(90), x, z), 0.08, y=0.06, seed=s + row * 7 + j, table=0.5, bev=0.006)
    honey = Gem('honey', '#FFC42E', '#FFF3B8', core=0.4, clear=0.3)
    solid(honey, [(0, -0.72), (0.3, -0.64), (0.48, -0.4), (0.52, -0.12), (0.42, 0.24), (0.27, 0.62), (0.16, 1.0), (0.13, 1.36), (0.2, 1.5),
                  (0, 1.58)], seg=10, y=-0.42, seed=s, flat=0.8, tips=())
    TIPS.append(Vector((-0.2, -0.8, -0.02)))
    TIPS.append(Vector((0.0, -0.5, 1.5)))


def blade_disc(gem, at, along, normal, r, long_, seed, thick=0.055, glint=False):
    """A flat round blade of gypsum with a thin rim. It reaches from `at` along `along`, its flat side facing `normal`."""
    a = Vector(along).normalized()
    nrm = Vector(normal)
    nrm = (nrm - a * nrm.dot(a)).normalized()
    b = nrm.cross(a)
    n = 11
    rnd = random.Random(seed)
    ring_ = []
    for i in range(n):
        q = i * TAU / n
        k = rnd.uniform(0.93, 1.05)
        ring_.append((math.cos(q) * long_ * k, math.sin(q) * r * k))
    mid = Vector(at)
    verts = [mid + (a * u + b * v) * 0.86 + nrm * thick for u, v in ring_] + [mid + (a * u + b * v) * 0.86 - nrm * thick for u, v in ring_] + \
            [mid + a * u + b * v for u, v in ring_]
    faces = [list(range(n)), list(reversed(range(n, 2 * n)))]
    for i in range(n):
        j = (i + 1) % n
        faces += [[i, 2 * n + i, 2 * n + j, j], [n + j, 2 * n + j, 2 * n + i, n + i]]
    return gem_obj(verts, faces, gem, seed=seed, bev=0.0, spread=1.25, bias=-0.04, contrast=0.6,
                   tips=[verts[2 * n]] if glint else (),
                   core=lambda v: max(0.0, 1 - (v - Vector((0, 0, 0.3))).length * 1.25))


def v_desert_rose(c, m, side, deep):
    """A true desert rose: flat sandy blades that cross each other round one centre."""
    s = c['seed']
    tones = [Gem(n_, a, b, core=-0.34, clear=0.05, gloss=0.35, lift=-0.13) for n_, a, b in
             (('sand', '#DD9A6C', '#FFE6C8'), ('clay', '#C66E4E', '#FFD0AE'), ('blush', '#E8B890', '#FFF1DC'))]
    rnd = random.Random(s)
    centre = Vector((0, 0.05, 0.3))
    k = 0
    # outer blades like petals, half turned to the eye; inner ones stand steeper and cross in front
    for n, far, r, long_, front, twist in ((11, 0.66, 0.4, 0.46, 0.0, 44), (9, 0.5, 0.4, 0.42, 0.4, 52), (6, 0.32, 0.36, 0.36, 0.9, 58)):
        for i in range(n):
            a = rad(360 / n * (i + 0.35 * k) + rnd.uniform(-9, 9))
            out_ = Vector((math.sin(a), -front, math.cos(a))).normalized()
            around = Vector((math.cos(a), 0, -math.sin(a)))
            tw = rad(twist + rnd.uniform(-30, 22)) * (1 if rnd.random() < 0.72 else -1)
            nrm = around * math.sin(tw) + Vector((0, -1, 0)) * math.cos(tw)
            blade_disc(tones[(i + k) % 3], centre + out_ * far, out_, nrm, r, long_, s + k * 20 + i, glint=k == 0)
        k += 1


def v_needle(c, m, side, deep):
    """One tall fine needle, almost white, with a short one on either side."""
    s = c['seed']
    white = Gem('ice', '#E9F8FF', '#BFF0FF', core=0.16, sided=0.9, stops=['#1C4C72', '#4A93BE', '#A6DCF2', '#F2FCFF', '#FFFFFF', '#FFFFFF'])
    blue = Gem('ice2', '#BFEAFF', '#FFFFFF', core=0.16, sided=0.9, stops=['#154A78', '#2F86BC', '#74C6EA', '#C0ECFF', '#F2FCFF', '#FFFFFF'])
    z = BASE_Z - 0.16
    pt(blue, -0.2, z, 1.24, 0.17, lean=-15, y=0.06, seed=s + 1, tip=0.5)
    pt(blue, 0.22, z, 0.94, 0.15, lean=19, y=0.02, seed=s + 2, tip=0.42)
    pt(white, 0.0, z, 2.62, 0.25, y=-0.06, seed=s, tip=1.0, spin=-104)


def v_pulsar(c, m, side, deep):
    """A ring of spikes round a glowing core."""
    s = c['seed']
    cz = 0.42
    n = 14
    for i in range(n):
        a = i * 360 / n
        long_ = i % 2 == 0
        r0 = 0.52
        x, z = math.sin(rad(a)) * r0, cz + math.cos(rad(a)) * r0
        crystal(m if long_ else side, x, z, 0.62 if long_ else 0.4, 0.125 if long_ else 0.1, lean=a, y=0.04, seed=s + i,
                tip=0.42 if long_ else 0.26, glint=long_, sides=5)
    ring_mat = L.enamelled('#1C5FA8', 0.1)
    L.ring((0, 0.04, cz), 0.56, 0.07, ring_mat)
    core_gem = Gem('core', '#FF3FCB', '#FFD0F4', core=0.3, lift=0.04, clear=0.25)
    solid(core_gem, [(0, -0.36), (0.22, -0.29), (0.34, -0.1), (0.34, 0.1), (0.22, 0.29), (0, 0.36)], seg=8, y=-0.1, seed=s + 40, flat=1.0,
          loc=(0, 0, cz), center=(0, 0))
    TIPS.append(Vector((-0.12, -0.44, cz + 0.16)))
    chips_at(c, side, deep, [(-0.3, 0.44, -34, -0.3), (0.32, 0.38, 36, -0.3)])


def plate(gem, outline, y0, y1, seed=1, bev=0.016, tips=(), **kw):
    """A flat polished slice from y0 (back) to y1 (front)."""
    n = len(outline)
    verts = [(x, y0, z) for x, z in outline] + [(x, y1, z) for x, z in outline]
    faces = [list(range(n)), list(reversed(range(n, 2 * n)))]
    faces += [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
    return gem_obj(verts, faces, gem, seed=seed, bev=bev, contrast=0.4, tips=[verts[n + i] for i in tips],
                   core=lambda v: 0.0, **kw)


def v_agate(c, m, side, deep):
    """An agate cut open: ring within ring of brown and cream, clear quartz in the middle."""
    s = c['seed']
    rnd = random.Random(s)
    n = 14
    wob = [rnd.uniform(0.9, 1.08) for _ in range(n)]

    def ring_at(k, sharp):
        return [(0.16 * (1 - k) + math.cos(i * TAU / n + 0.2) * (1.04 + 0.14 * math.sin(i * TAU / n)) * k * (1 + (wob[i] - 1) * sharp),
                 0.22 - 0.1 * (1 - k) + math.sin(i * TAU / n + 0.2) * 0.84 * k * (1 + (wob[i] - 1) * sharp))
                for i in range(n)]

    bands = [('#6B3E26', 1), ('#FFFFFF', 0), ('#C98246', 1), ('#FFFFFF', 0), ('#8FA6B4', 1), ('#FFFFFF', 0)]
    cream = ['#8A5C3C', '#C79A6C', '#EBCFA6', '#FAEBD2', '#FFF8EC', '#FFFFFF']
    for i, (a, stone_) in enumerate(bands):
        k = (1.0, 0.91, 0.84, 0.68, 0.6, 0.5)[i]
        plate(Gem(f'band{i}', a, L.mix(a, '#FFFFFF', 0.6), core=0.0, clear=0.1, stops=None if stone_ else cream),
              ring_at(k, 1 + i * 0.5), 0.24 - i * 0.02, -0.12 - 0.035 * i, seed=s + i, tips=(5, 1) if i == 0 else (), bias=-0.2)
    quartz = Gem('quartz', '#DCE8EE', '#FFFFFF')
    brilliant(quartz, ring_at(0.42, 1.6)[::2], 0.16, y=-0.3, seed=s + 9, table=0.4)
    TIPS.append(Vector((0.02, -0.45, 0.3)))


def v_tiger(c, m, side, deep):
    """A domed almond of golden brown with the bright slit of a cat's eye, set in brass."""
    s = c['seed']
    cz, w, h = 0.14, 1.08, 0.68
    n = 200
    shell = []
    for i in range(n):
        a = i * TAU / n
        shell.append((math.copysign(abs(math.cos(a)) ** 1.0, math.cos(a)) * w, cz + math.copysign(abs(math.sin(a)) ** 1.35, math.sin(a)) * h))
    rows = [(math.cos(q * math.pi / 100), 0.5 * math.sin(q * math.pi / 100)) for q in range(49)]
    verts = [(x * k, -y, cz + (z - cz) * k) for k, y in rows for x, z in shell]
    verts += [(0, -0.5, cz), (0, 0.2, cz)]
    faces = []
    for r in range(len(rows) - 1):
        for i in range(n):
            j = (i + 1) % n
            faces.append([r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i])
    last = (len(rows) - 1) * n
    faces += [[last + i, last + (i + 1) % n, len(verts) - 2] for i in range(n)] + [[(i + 1) % n, i, len(verts) - 1] for i in range(n)]
    eye = Gem('eye', '#C8741A', '#FFD777', core=0.0, clear=0.0, stops=['#3A1606', '#8A420E', '#CC7A1A', '#F7B43A', '#FFE48E', '#FFFFFF'])

    def fibres(p, nrm, k):
        slit = math.exp(-((p.x + 0.03) / 0.13) ** 2) * (1 - 0.5 * abs(p.z - cz) / h)
        weave = 0.07 * math.sin(p.z * 21 + math.sin(p.x * 5) * 1.4) + 0.05 * math.sin(p.z * 47 + math.sin(p.x * 9) * 2)

        k = 0.29 + 0.62 * nrm.dot(L.LIGHT)  # without the jitter of a cut stone
        return 0.22 + 0.36 * k + weave * (1 - slit) + 0.6 * slit - 0.3 * math.exp(-((abs(p.x + 0.03) - 0.34) / 0.16) ** 2)

    gem_obj(verts, faces, eye, seed=s, bev=0.0, paint=fibres, core=lambda v: 0.0)
    L.tube([(x * 1.02, 0.02, cz + (z - cz) * 1.02) for x, z in shell], 0.09, L.brass(0.2), cyclic=True)
    TIPS.extend([Vector((-0.02, -0.5, cz + 0.34)), Vector((-0.96, -0.1, cz)), Vector((0.96, -0.1, cz))])


def garnet_ball(gem, x, y, z, r, rot, seed, glint=False):
    """A trapezohedron: twenty-four kites, the round shape garnets grow in."""
    verts, at = [], {}
    for sx in (-1, 0, 1):
        for sy in (-1, 0, 1):
            for sz in (-1, 0, 1):
                n = abs(sx) + abs(sy) + abs(sz)
                if n:
                    at[(sx, sy, sz)] = len(verts)
                    verts.append(tuple(q * r * (0, 1.08, 0.72, 0.54)[n] for q in (sx, sy, sz)))
    faces = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                x_, y_, z_ = (sx, 0, 0), (0, sy, 0), (0, 0, sz)
                xy, yz, xz, all_ = (sx, sy, 0), (0, sy, sz), (sx, 0, sz), (sx, sy, sz)
                faces += [[at[x_], at[xy], at[all_], at[xz]], [at[y_], at[yz], at[all_], at[xy]], [at[z_], at[xz], at[all_], at[yz]]]
    return gem_obj(verts, faces, gem, loc=(x, y, z), rot=rot, seed=seed, bev=0.022 * r, contrast=1.3, spread=1.15, bias=-0.08,
                   core=lambda v: max(0.0, 1 - (v - Vector((0.3, -0.3, -0.5)) * r).length / r * 0.9),
                   tips=[verts[at[(0, 0, 1)]], verts[at[(0, -1, 0)]]] if glint else ())


def v_garnet(c, m, side, deep):
    """Three garnets as they grow in the rock: round, heavy, twelve-sided."""
    s = c['seed']
    m = Gem('red', c['color'], c['color2'], lift=-0.12)
    side = Gem('red2', '#D41F3C', c['color2'], lift=-0.08)
    crag(place_rock(c), 0.0, 0.16, -0.86, 1.0, 0.56, 0.5, 10, s + 5)  # the mother rock they are still bedded in
    seat(0.0, -0.1, -0.62, 0.8, 0.5)
    garnet_ball(deep, -0.66, -0.12, -0.3, 0.46, (-0.3, 0.3, -0.2), s + 1, True)
    garnet_ball(side, 0.7, -0.16, -0.34, 0.42, (-0.1, -0.35, 0.25), s + 2, True)
    garnet_ball(m, 0.02, -0.04, 0.22, 0.88, (0.16, 0.1, 0.62), s + 3, True)


def v_lilac(c, m, side, deep):
    """A panicle of short points, closing upwards like a lilac in flower."""
    s = c['seed']
    rnd = random.Random(s)
    z0 = BASE_Z + 0.12
    k = 0
    for row, (z, r, n) in enumerate([(0.0, 0.5, 7), (0.32, 0.46, 7), (0.64, 0.38, 6), (0.94, 0.28, 5), (1.22, 0.16, 3)]):
        for i in range(n):
            t = (i / (n - 1) * 2 - 1) if n > 1 else 0
            lean = t * (92 - row * 12) + rnd.uniform(-5, 5)
            pt((m, side, deep)[(i + row) % 3], t * r * 0.62, z0 + z - abs(t) * 0.06, 0.62 - row * 0.045, 0.165 - row * 0.008, lean=lean,
               y=-0.34 + 0.44 * abs(t) + row * 0.05, dl=32 * (1 - abs(t)), seed=s + k, glint=abs(t) == 1 and row in (1, 3), tip=0.24)
            k += 1
    pt(m, 0.0, z0 + 1.26, 0.72, 0.17, seed=s + 60, y=0.0, tip=0.34)
    pt(deep, 0.0, z0 - 0.3, 1.5, 0.3, seed=s + 61, y=0.12, glint=False)


def v_spire(c, m, side, deep):
    """A green tower: one tall point with a ring of others pressed against it, stepping up to the top like a cathedral."""
    s = c['seed']
    z = BASE_Z - 0.14
    dark = Gem('dark', '#0B7F50', '#4FE39A', lift=-0.05)
    m = Gem('green', c['color'], c['color2'], lift=-0.12)
    side = Gem('leaf', '#1FC47E', c['color2'], lift=-0.06)
    pt(m, 0.0, z, 2.62, 0.3, y=0.08, seed=s, tip=0.9, spin=-100)
    for i, (x, ln, w, y, g) in enumerate([(-0.36, 1.86, 0.22, 0.06, dark), (0.36, 1.62, 0.22, 0.04, dark), (-0.62, 1.2, 0.19, 0.0, side),
                                          (0.63, 1.0, 0.19, -0.02, m), (-0.17, 1.2, 0.2, -0.26, side), (0.2, 0.92, 0.19, -0.3, dark),
                                          (-0.46, 0.66, 0.16, -0.34, m), (0.46, 0.52, 0.15, -0.36, side)]):
        pt(g, x, z, ln, w, lean=x * 3, y=y, seed=s + i + 1, tip=w * 2.4, glint=i in (0, 1, 2, 3))


def coronet(c, s, stones, z=0.0):
    """The gold band of a crown with three stones on it."""
    L.lathe([(0.5, -0.4), (0.78, -0.4), (0.84, -0.3), (0.8, -0.12), (0.88, -0.02), (0.78, 0.02), (0.5, 0.0)], L.brass(0.2),
            seg=12, scale=(1, 0.62, 1), loc=(0, 0, BASE_Z + 0.34 + z), smooth=False, bev=0.022)
    zz = BASE_Z + 0.17 + z
    for x, r, col, y in stones:
        L.ring((x, y + 0.05, zz), r * 1.08, 0.03, L.pale_brass())
        brilliant(Gem('set' + col, col, '#FFFFFF', lift=0.04), L.ngon(8, r, rad(22), x, zz), r * 0.5, y=y, seed=s + 8, bev=0.006)


def v_solar(c, m, side, deep):
    """The sun as a crown: a round golden stone in a wheel of flames."""
    s = c['seed']
    cx, cz = 0.0, 0.42
    flame = Gem('flame', '#FF5A0A', '#FFB53A', core=0.2, lift=-0.04)
    for i in range(13):
        a = -126 + i * 21
        long_ = i % 2 == 0
        marquise(m if long_ else flame, cx + math.sin(rad(a)) * 0.34, cz + math.cos(rad(a)) * 0.34, 1.16 if long_ else 0.84,
                 0.21 if long_ else 0.18, a, 0.1 if long_ else 0.02, s + i, glint=long_)
    L.ring((cx, -0.08, cz), 0.56, 0.07, L.brass(0.2))
    brilliant(Gem('sun', '#FFB400', '#FFF0A0', core=0.3), L.ngon(12, 0.54, rad(15), cx, cz), 0.3, y=-0.1, seed=s + 30, table=0.5)
    TIPS.append(Vector((-0.2, -0.4, cz + 0.2)))
    coronet(c, s, [(0.0, 0.17, '#E5324A', -0.52), (-0.46, 0.11, '#FF8A1A', -0.44), (0.46, 0.11, '#FF8A1A', -0.44)], z=-0.08)


def v_dusk(c, m, side, deep):
    """A high violet stone between two sickle blades, dusk between two horns of the moon."""
    s = c['seed']
    rose = Gem('rose', '#F04FC4', '#FFD9F4', core=0.4)
    z = -0.3
    for d in (-1, 1):
        for k, (g, reach, top, w, y) in enumerate([(deep, 0.98, 1.36, 0.25, 0.14), (rose, 0.6, 0.86, 0.17, 0.0)]):
            n = 7
            out_, in_, mid = [], [], []
            for i in range(n):
                t = i / (n - 1)
                bx = d * (0.3 + reach * 0.62 * math.sin(t * math.pi * 0.62) - (0.0 if t < 0.6 else (t - 0.6) * 0.35))
                bz = z + top * t
                q = w * (1 - t) ** 0.7
                out_.append((bx + d * q, bz - q * 0.5))
                in_.append((bx - d * q * 0.7, bz + q * 0.3))
                if 0 < i < n - 1:
                    mid.append((bx, bz))
            ridge_blade(g, out_ + in_[-2::-1], mid, w * 0.6, y=y, seed=s + k * 3 + d, tips=(n - 1,))
    pear = [(0, 1.56), (0.17, 1.2), (0.35, 0.86), (0.46, 0.5), (0.42, 0.14), (0.25, -0.12), (0, -0.22), (-0.25, -0.12), (-0.42, 0.14), (-0.46, 0.5),
            (-0.35, 0.86), (-0.17, 1.2)]
    brilliant(m, pear, 0.3, y=-0.16, seed=s, table=0.5, center=(0, 0.46), glint=(0, 9))
    coronet(c, s, [(0.0, 0.17, '#FF4FC0', -0.52), (-0.46, 0.11, '#B06CFF', -0.44), (0.46, 0.11, '#B06CFF', -0.44)])


def v_geode(c, m, side, deep):
    """A geode broken open: a rim of rock, a gilded line, and violet points crowding inwards."""
    s = c['seed']
    rnd = random.Random(s)
    cz, n = 0.42, 16
    wob = [rnd.uniform(0.94, 1.08) for _ in range(n)]

    def loop(k, y, w=1.0):
        return [(math.cos(i * TAU / n) * 1.02 * k * (1 + (wob[i] - 1) * w), y, cz + math.sin(i * TAU / n) * 0.98 * k * (1 + (wob[i] - 1) * w)) for i in range(n)]

    rock_ = place_rock(c)
    rows = [loop(0.5, 0.62), loop(0.94, 0.4), loop(1.06, 0.02), loop(0.98, -0.2), loop(0.85, -0.24)]
    verts = [p for r in rows for p in r]
    faces = [[a * n + i, a * n + (i + 1) % n, (a + 1) * n + (i + 1) % n, (a + 1) * n + i] for a in range(len(rows) - 1) for i in range(n)]
    faces.append(list(reversed(range(n))))
    L.mesh(verts, faces, rock_, bev=0.02)
    L.tube([(x, -0.25, z) for x, _, z in loop(0.84, 0)], 0.05, L.brass(0.2), cyclic=True)
    pale = Gem('rim', '#E6CCFF', '#FFFFFF', core=0.1)
    rows = [loop(0.84, -0.22), loop(0.74, -0.1), loop(0.66, 0.3)]
    verts = [p for r in rows for p in r] + [(0, 0.34, cz)]
    faces = [[a * n + i, a * n + (i + 1) % n, (a + 1) * n + (i + 1) % n, (a + 1) * n + i] for a in range(2) for i in range(n)]
    faces += [[2 * n + i, 2 * n + (i + 1) % n, 3 * n] for i in range(n)]
    hollow = Gem('hollow', '#5A1FA8', '#C89BFF', core=0.0, clear=0.0, lift=-0.1)
    gem_obj(verts, faces, hollow, seed=s, bev=0.0, core=lambda v: 0.0)
    for i in range(13):
        a = i * 360 / 13 + rnd.uniform(-5, 5)
        x, z = math.sin(rad(a)) * 0.78, cz + math.cos(rad(a)) * 0.75
        crystal((side, m, pale)[i % 3], x, z, rnd.uniform(0.42, 0.56), 0.14, lean=a + 180, y=0.0, dl=0, seed=s + i, tip=0.24, glint=i in (2, 10))
    for i, (x, z, ln, w, lean, dl) in enumerate([(-0.24, 0.12, 0.72, 0.19, -14, 62), (0.26, 0.2, 0.66, 0.18, 16, 58), (0.0, -0.2, 0.7, 0.17, 4, 44),
                                                 (0.02, 0.36, 0.86, 0.22, 2, 66)]):
        pt((m, side, m, pale)[i], x, cz + z - 0.2, ln, w, lean=lean, y=0.24, dl=dl, seed=s + 30 + i, tip=0.3)


def v_opal_egg(c, m, side, deep):
    """An upright egg of milk-white opal in three silver claws, broad planes of rose and sky inside."""
    s = c['seed']
    cz = 0.3
    # milk alone is white on white: the shade of the egg is a true colour, rose, sky or lilac
    tints = [Gem('milk', '#DCEBF2', '#FFFFFF', core=0.1, sided=0.8, clear=0.2, stops=['#4A5A9C', '#8C9CD6', '#C0CDF0', '#E8EEFB', '#FFFFFF', '#FFFFFF']),
             Gem('rose', '#F6CFE2', '#FFF4FA', core=0.1, sided=0.8, clear=0.2, stops=['#8E4A7E', '#D07EB0', '#F6B2D2', '#FFDCEA', '#FFF4F9', '#FFFFFF']),
             Gem('sky', '#A9DCF2', '#F0FDFF', core=0.1, sided=0.8, clear=0.2, stops=['#1A5E8C', '#3FA6CE', '#80D8E8', '#C2F4F2', '#EEFFFC', '#FFFFFF'])]
    o = solid(tints[0], [(0, -0.86), (0.5, -0.66), (0.76, -0.12), (0.66, 0.46), (0.36, 0.9), (0, 1.08)], seg=7, seed=s, flat=0.9, loc=(0, 0, cz), bev=0.012, ridge=0.42)
    for g in tints[1:]:
        o.data.materials.append(g.mat)
    for poly in o.data.polygons:
        p = poly.center
        q = math.sin(p.x * 3.0 + p.z * 2.6 + 0.6)
        poly.material_index = 1 if q > 0.35 else 2 if q < -0.4 else 0
    claws(c, [[(-0.34, -0.34, -0.66), (-0.7, -0.44, -0.3), (-0.74, -0.46, 0.1), (-0.6, -0.5, 0.32)],
              [(0.34, -0.34, -0.66), (0.7, -0.44, -0.3), (0.74, -0.46, 0.1), (0.6, -0.5, 0.32)],
              [(0.0, -0.5, -0.7), (0.0, -0.76, -0.42), (0.0, -0.78, -0.14)]], 0.072)
    TIPS.extend([Vector((-0.3, -0.6, cz + 0.5)), Vector((0.36, -0.6, cz - 0.1)), Vector((0, 0, cz + 1.08))])


def v_aurora(c, m, side, deep):
    """A curtain of northern light: tall panes side by side in a wave, green running into violet."""
    s = c['seed']
    n = 9
    for i in range(n):
        t = i / (n - 1)
        hue = 0.44 + 0.31 * t
        g = Gem(f'pane{i}', hsv(hue, 0.62, 0.95), hsv(hue + 0.03, 0.2, 1.0), core=0.3)
        x = -0.98 + 1.96 * t
        y = 0.2 * math.sin(t * TAU * 1.15)
        top = 1.16 + 0.44 * math.sin(t * math.pi * 1.9 + 0.5) + 0.16 * (i % 2) + 0.2 * t
        w = 0.145
        slope = 0.16 * (1 if i % 2 else -1)
        yaw = rad(38) * math.cos(t * TAU * 1.15)
        verts = [(-w, -0.09, 0), (w, -0.09, 0), (w, 0.09, 0), (-w, 0.09, 0), (-w, -0.09, top - slope), (w, -0.09, top + slope), (w, 0.09, top + slope),
                 (-w, 0.09, top - slope), (0, -0.13, top + 0.16)]
        faces = [[3, 2, 1, 0], [0, 1, 5, 8, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 8, 7], [8, 5, 6], [8, 6, 7]]
        gem_obj(verts, faces, g, loc=(x, y, BASE_Z - 0.1), rot=(0, rad(-7 + 14 * t), yaw), seed=s + i, bev=0.014, contrast=0.8,
                tips=[verts[8]] if i in (1, 4, 7, 8) else ())


def v_moon_quartz(c, m, side, deep):
    """A stout crystal pointed at both ends, balanced upright, a small full moon at its foot."""
    s = c['seed']
    a = 17
    ln = 2.16
    crystal(m, -math.sin(rad(a)) * ln / 2 - 0.12, 0.36 - math.cos(rad(a)) * ln / 2, ln, 0.52, lean=a, y=0.04, seed=s, double=True, tip=0.7, spin=-100)
    o = [(0.66 + math.cos(i * TAU / 12) * 0.34, -0.3 + math.sin(i * TAU / 12) * 0.34) for i in range(12)]
    brilliant(Gem('moonlet', '#F3E7C6', '#FFFFFF', core=0.3), o, 0.24, y=-0.3, seed=s + 3, table=0.5, glint=(2,))
    pt(deep, -0.56, BASE_Z - 0.12, 0.66, 0.17, lean=-26, y=-0.12, seed=s + 4)


def star_cut(gem, pts, cx, cz, depth, y, seed, glint=()):
    """A star seen face on: every arm one light and one dark plane, as on a compass."""
    n = len(pts)
    verts = [(cx + x, y, cz + z) for x, z in pts] + [(cx, y - depth, cz), (cx, y + depth, cz)]
    faces = []
    for i in range(n):
        j = (i + 1) % n
        faces += [[i, j, n], [j, i, n + 1]]
    return gem_obj(verts, faces, gem, seed=seed, bev=0.014, spread=1.4, bias=-0.2, contrast=0.4, tips=[verts[i] for i in glint],
                   core=lambda v: max(0.0, 1 - math.hypot(v.x - cx, v.z - cz) * 1.6))


def rays(n, radii, inner, start=90):
    out = []
    for i in range(n):
        a = rad(start) - i * TAU / n
        r = radii[i % len(radii)]
        out += [(math.cos(a) * r, math.sin(a) * r), (math.cos(a - math.pi / n) * inner, math.sin(a - math.pi / n) * inner)]
    return out


def v_nova(c, m, side, deep):
    """The polar star: eight arms, four long and four short, bursting from a white heart."""
    s = c['seed']
    cz = 0.52
    star_cut(deep, rays(8, (0.86,), 0.4, 90 + 22.5), 0, cz, 0.12, 0.12, s + 1)
    star_cut(m, rays(8, (1.22, 0.84), 0.44), 0, cz, 0.38, -0.04, s, glint=(0, 4, 12, 2, 14))
    star_cut(Gem('white', '#E8FCFF', '#FFFFFF', lift=0.1), rays(8, (0.44, 0.3), 0.16), 0, cz, 0.16, -0.3, s + 2)
    pt(side, -0.42, BASE_Z - 0.1, 0.52, 0.14, lean=-34, y=0.0, seed=s + 3)
    pt(side, 0.42, BASE_Z - 0.1, 0.46, 0.13, lean=36, y=0.0, seed=s + 4)


def moon(c, x, z, r, seed):
    """A small round gem that circles a greater one."""
    gem = Gem('moon', '#FFC94A', '#FFF3C4', core=0.3) if x < 0 else Gem('moon2', '#FF7FD0', '#FFE0F6', core=0.3)
    solid(gem, [(0, -r), (r * 0.8, -r * 0.62), (r, 0), (r * 0.8, r * 0.62), (0, r)], seg=7, seed=seed, loc=(x, 0, z), flat=1.0, bev=0.0)


def v_galaxy(c, m, side, deep):
    """A spiral of stars: two great arms, violet and cyan, turning round a shining heart."""
    s = c['seed']
    cz = 0.5
    cyan = Gem('arm', '#1FCDEB', '#D8FBFF', core=0.3)
    for arm, (g, start) in enumerate([(m, 20), (cyan, 200), (deep, 110), (Gem('arm2', '#D94FE0', '#FFD6FB', core=0.3), 290)]):
        big = arm < 2
        n = 11
        outer, inner, mid = [], [], []
        for i in range(n):
            t = i / (n - 1)
            a = rad(start + t * (205 if big else 120))
            r = 0.3 + (0.86 if big else 0.52) * t ** 0.85
            w = (0.4 if big else 0.22) * math.sin(math.pi * min(1, 0.16 + t * 0.84)) ** 0.75 if i < n - 1 else 0.0
            ca, sa = math.cos(a), math.sin(a)
            outer.append((ca * (r + w * 0.6), cz + sa * (r + w * 0.6) * 0.96))
            inner.append((ca * (r - w * 0.6), cz + sa * (r - w * 0.6) * 0.96))
            if 0 < i < n - 1 and i % 2:
                mid.append((ca * r, cz + sa * r * 0.96))
        ridge_blade(g, outer + inner[-2::-1], mid, 0.17 if big else 0.1, y=0.0 if big else 0.12, seed=s + arm, tips=(n - 1,))
    brilliant(Gem('heart', '#FFF3C8', '#FFFFFF', core=0.5, lift=0.12), L.ngon(9, 0.32, rad(90), 0, cz), 0.26, y=-0.16, seed=s + 9, table=0.46)
    TIPS.append(Vector((-0.1, -0.4, cz + 0.12)))
    for x, z, r in [(-0.98, 1.24, 0.1), (1.0, 1.34, 0.08), (-1.06, -0.12, 0.07)]:  # moons, not stars: a picture has one star at most
        moon(c, x, z, r * 1.25, s + 20)


VARIANTS = {
    'dew-prism': v_dew, 'sun-topaz': v_emerald_cut, 'mint-beryl': v_columns, 'orchid-prism': v_bloom,
    'cryo-sapphire': v_octahedron, 'phoenix-ruby': v_wings, 'imperial-topaz': v_trillion, 'void-diamond': v_diamond,
    'sovereign-prism': v_obelisk, 'tiger-eye': v_tiger, 'moss-jasper': v_boulder, 'ember-flint': v_arrowhead,
    'dust-fragment': v_fragments, 'royal-amethyst': v_cathedral, 'ice-shard': v_ice, 'charred-glass': v_pane,
    'nebula-shard': v_crescent, 'gilt-calcite': v_giltstair, 'honey-calcite': v_honey, 'desert-rose': v_desert_rose,
    'diamond-needle': v_needle, 'pulsar-crystal': v_pulsar, 'pebble-agate': v_agate, 'magma-garnet': v_garnet,
    'lilac-cluster': v_lilac, 'emerald-spire': v_spire, 'solar-crown': v_solar, 'dusk-sovereign': v_dusk,
    'violet-geode': v_geode, 'milky-opal': v_opal_egg, 'boreal-opal': v_aurora, 'moon-quartz': v_moon_quartz,
    'arctic-nova': v_nova, 'galaxy-soul': v_galaxy, 'starlight-opal': v_starlight,
    'smoky-quartz': v_twins, 'plum-quartz': v_stubs, 'glacier-quartz': v_stair,
}


# ---------- bases ----------


def place_rock(c):
    """The rock of the crystal's own place: two quiet tones and worn edges, no fine noise."""
    dark, main_, light, edge = STONE[c['tier'] - 1]
    return L._worked('place-rock', dark, main_, light, edge=edge, rough=0.6, coat=0.06, strength=0.1, scale=0.8, dirt=0.9,
                     soot=L.mix(dark, '#1C0E08', 0.6), reach=6.0, lift=0.05)


def crag(mat_, x, y, zz, w, d, h, n, seed):
    """One flat-topped piece of rock in clear planes, standing on zz."""
    r = random.Random(seed)
    rows = []
    for k, up in ((0.86, 0.0), (1.0, 0.3), (0.94, 0.72), (0.72, 1.0)):
        rows.append([(x + math.cos(i * TAU / n + 0.3) * w * k * r.uniform(0.9, 1.06), y + math.sin(i * TAU / n + 0.3) * d * k * r.uniform(0.9, 1.06),
                      zz + h * up + (r.uniform(-0.05, 0.05) * h if 0 < up < 1 else 0)) for i in range(n)])
    verts = [p for row in rows for p in row]
    faces = [[a * n + i, a * n + (i + 1) % n, (a + 1) * n + (i + 1) % n, (a + 1) * n + i] for a in range(3) for i in range(n)]
    faces += [list(reversed(range(n))), list(range(3 * n, 4 * n))]
    L.mesh(verts, faces, mat_, bev=0.03)


def seat(x, y, z, rx, ry, strength=0.8):
    """The soft dark patch where a heavy stone rests on its rock (gems shine by themselves and shade nothing)."""
    mat_ = bpy.data.materials.new('seat')
    mat_.use_nodes = True
    n, l = mat_.node_tree.nodes, mat_.node_tree.links
    n.clear()
    out, both = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeMixShader')
    dark, none = n.new('ShaderNodeEmission'), n.new('ShaderNodeBsdfTransparent')
    dark.inputs['Color'].default_value = rig.linear('#1C0E08')
    fade = n.new('ShaderNodeAttribute')
    fade.attribute_name = 'fade'
    for a, b in ((fade.outputs['Fac'], both.inputs[0]), (none.outputs[0], both.inputs[1]), (dark.outputs[0], both.inputs[2]),
                 (both.outputs[0], out.inputs['Surface'])):
        l.new(a, b)
    k, rows = 32, ((0.0, 1.0), (0.6, 1.0), (0.8, 0.5), (1.0, 0.0))
    verts = [(x + math.cos(i * TAU / k) * rx * q, y + math.sin(i * TAU / k) * ry * q, z) for q, _ in rows[1:] for i in range(k)] + [(x, y, z)]
    faces = [[r * k + i, (r + 1) * k + i, (r + 1) * k + (i + 1) % k, r * k + (i + 1) % k] for r in range(2) for i in range(k)]
    faces += [[3 * k, i, (i + 1) % k] for i in range(k)]
    obj = L.mesh(verts, faces, mat_, bev=0)
    layer = obj.data.attributes.new('fade', 'FLOAT', 'POINT')
    layer.data.foreach_set('value', [strength * f for _, f in rows[1:] for _ in range(k)] + [strength])


def boulder(c, z=-0.8, wide=0.96, high=0.34, deep=0.66, small=True):
    """A low flat-topped rock, cut in clear planes."""
    mat_, rnd = place_rock(c), random.Random(c['seed'])
    crag(mat_, 0, 0.02, z - high * 0.5, wide, deep, high, 11, c['seed'])
    if small:
        side_ = rnd.choice((-1, 1))
        crag(mat_, side_ * wide * 0.74, -0.36, z - high * 0.5, 0.27, 0.2, high * 0.62, 7, c['seed'] + 1)
        crag(mat_, -side_ * wide * 0.86, -0.3, z - high * 0.5, 0.17, 0.14, high * 0.42, 6, c['seed'] + 2)


def plinth(profile, mat_, seg=8, bev=0.03, sy=0.66):
    L.lathe(profile, mat_, seg=seg, scale=(1, sy, 1), smooth=False, bev=bev)


def base_jewel(name, color, outline, depth, y, seed=4):
    brilliant(Gem(name, color, '#FFFFFF', lift=0.02), outline, depth, y=y, seed=seed, bev=0.005, table=0.46)


def stud_color(c):
    """The stone's own hue for the gems set in its stand; violet only where the crystal is violet."""
    h, s, v = split_hsv(c['color'] if not is_pale(c['color']) else c['color2'])
    return hsv(h, max(0.72, s), max(0.85, v)) if s > 0.12 else '#4FC3F7'


def base(c, m, side):
    """The ladder of rarity: bare rock, rock in a steel band, carved walnut, a gold throne."""
    rarity = c['rarity']
    if rarity == 'COMMON':
        boulder(c, z=-0.76, wide=0.94, high=0.36)
    elif rarity == 'RARE':
        boulder(c, z=-0.78, wide=0.9, high=0.3, small=False)
        steel = L.iron(0.24)
        plinth([(0, -1.14), (0.96, -1.14), (1.02, -1.06), (1.02, -0.93), (0.95, -0.87), (0.8, -0.87), (0, -0.9)], steel, seg=16)
        for a in (-152, -118, -62, -28):
            L.ball((math.cos(rad(a)) * 1.03, math.sin(rad(a)) * 1.03 * 0.66, -1.0), 0.05, L.brass(0.2))
        L.extrude([(0, -0.82), (0.2, -1.0), (0, -1.18), (-0.2, -1.0)], 0.06, L.brass(0.2), y=-0.68, bev=0.02)
        base_jewel('bj', '#2F86F0', [(0, -0.86), (0.145, -1.0), (0, -1.14), (-0.145, -1.0)], 0.09, -0.75)
    elif rarity == 'EPIC':
        walnut, trim = L.walnut('x'), L.brass(0.2)
        plinth([(0, -1.18), (1.02, -1.18), (1.05, -1.06), (0.9, -0.94), (0.84, -0.72), (0, -0.68)], walnut, seg=8, bev=0.03)
        plinth([(0.98, -1.15), (1.1, -1.12), (1.1, -1.05), (0.98, -1.01)], trim, seg=8, bev=0.012)
        plinth([(0.8, -0.78), (0.93, -0.73), (0.93, -0.66), (0.8, -0.61), (0.6, -0.63)], trim, seg=8, bev=0.012)
        for x, y in ((-0.72, -0.5), (0.72, -0.5), (-0.4, -0.66), (0.4, -0.66)):
            L.ball((x, y, -0.92), 0.055, L.brass(0.2))
        L.extrude(L.ngon(6, 0.225, rad(90), 0.0, -0.92), 0.08, trim, y=-0.66, bev=0.025)
        base_jewel('ej', stud_color(c), L.ngon(6, 0.165, rad(90), 0.0, -0.92), 0.12, -0.75)
    else:
        before = L.names()
        gold, pale = L.brass(0.18), L.pale_brass()
        velvet = L.candy('#8A1230', 0.08, 0.4)
        plinth([(0, -1.22), (1.06, -1.22), (1.12, -1.11), (0.98, -1.04), (0.88, -0.97), (0, -0.97)], gold, seg=14)
        plinth([(0, -0.97), (0.8, -0.97), (0.76, -0.86), (0.8, -0.76), (0, -0.74)], velvet, seg=14)
        plinth([(0.7, -0.8), (0.95, -0.76), (0.99, -0.65), (0.86, -0.6), (0.6, -0.62)], gold, seg=14)
        for i in range(13):
            a = rad(180 + i * 15)
            L.ball((math.cos(a) * 1.05, math.sin(a) * 1.05 * 0.66, -1.1), 0.046, pale)
        stud = stud_color(c)
        for x, size, col, y in [(0.0, 0.19, '#F0264E', -0.66), (-0.48, 0.12, stud, -0.6), (0.48, 0.12, stud, -0.6)]:
            L.extrude(L.ngon(8, size * 1.32, rad(22), x, -0.87), 0.1, pale, y=y + 0.1, bev=0.03)
            base_jewel('mj' + col + str(x), col, L.ngon(8, size, rad(22), x, -0.87), size * 0.7, y + 0.02, seed=5)
        # gilded wings rise on either side: the Mythic silhouette
        for d in (-1, 1):
            for k, (reach, top, thick) in enumerate([(1.44, 0.42, 0.095), (1.32, 0.0, 0.08), (1.16, -0.36, 0.066)]):
                L.tube([(d * 0.74, 0.12, -0.74 - k * 0.03), (d * (reach - 0.2), 0.12, -0.62 + k * 0.02),
                        (d * reach, 0.12, -0.32 - k * 0.1), (d * (reach - 0.05), 0.12, top)], thick,
                       pale if k == 1 else gold, taper=[1.3, 1.1, 0.72, 0.1])
            L.ball((d * 0.78, -0.12, -0.7), 0.11, pale)
        # the stand steps back a little, so that the gem fills it
        q = 0.74
        L.transform_all(L.objects_since(before), Matrix.Translation((0, 0, -0.6 * (1 - q))) @ Matrix.Scale(q, 4))


# ---------- finishing ----------


def project(scene, size):
    """The gem tips in render pixels."""
    scene.render.resolution_x = scene.render.resolution_y = size  # the camera frames by it
    bpy.context.view_layer.update()
    out = []
    for p in TIPS:
        v = world_to_camera_view(scene, scene.camera, p)
        out.append((v.x * size, (1 - v.y) * size))
    return out


def mask_pass(scene, size):
    """The same view with the gems white and everything else black."""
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
    exposure, scene.view_settings.exposure = scene.view_settings.exposure, 0.0
    img = L.shoot(size).convert('L')
    scene.view_settings.exposure = exposure
    return img


def fit(img, size, margin):
    """Crop to the model and stand it on the bottom of the square; returns the mapping too."""
    box_ = img.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()
    if min(box_[0], box_[1], img.width - box_[2], img.height - box_[3]) < 2:
        raise ValueError('the model reaches the edge of the view and would be cut')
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


def finish(img, mask, points, c, size, model=1.0):
    """Fit, warm and cool edge light, ink, at most one glint: one hand with the icons (icons_lib.finish8)."""
    k = size / 256
    mythic = c['rarity'] == 'MYTHIC'
    place, at = fit(img, size * 2, round((12 if mythic else 8) * k * 2))
    img, mask = place(img), place(mask)
    points = [tuple(v / 2 for v in at(p)) for p in points]
    s = size * 2
    a = img.getchannel('A')
    img = L.grade(img, sat=1.16, contrast=1.1, bright=1.0)
    rgb = img.convert('RGB')
    # the side away from the lamp falls into shade: warm on the stand, a deeper tone of its own on the gem
    low = Image.linear_gradient('L').rotate(-28, Image.BICUBIC, expand=False).resize((s, s))
    low = ImageChops.multiply(low.point(lambda v: max(0, int((v - 120) * 1.5))), a)
    stand = ImageChops.multiply(low, ImageChops.invert(mask)).point(lambda v: int(v * 0.6))
    rgb = Image.composite(ImageChops.multiply(rgb, Image.new('RGB', rgb.size, (184, 108, 62))), rgb, stand)
    d = max(2, round(s / 110))
    for dx, col, q in ((d, (255, 244, 222), 0.42), (-d, (150, 214, 255), 0.22)):
        lit = ImageChops.subtract(a, ImageChops.offset(a, dx, dx)).filter(ImageFilter.GaussianBlur(d * 0.4))
        rgb = ImageChops.screen(rgb, L._tint(ImageChops.multiply(lit, a), col, q))
    # polish: the brightest planes of the gem spill a little light, in the gem's own colour
    hot = Image.composite(rgb, Image.new('RGB', rgb.size, (0, 0, 0)),
                          ImageChops.multiply(rgb.convert('L').point(lambda v: max(0, min(255, (v - 200) * 5))), mask))
    rgb = ImageChops.screen(rgb, hot.filter(ImageFilter.GaussianBlur(s * 0.014)).point(lambda v: int(v * 0.22)))
    rgb.putalpha(a)
    ink = 3.4 * k * 2 if size <= 256 else 5.2 * 2  # what 1.25 and 2 px on the screen come to
    grown = a.filter(ImageFilter.GaussianBlur(ink * 0.62)).point(lambda v: max(0, min(255, int((v - 14) * 7))))
    line = Image.new('RGBA', (s, s), (*rig.INK, 0))
    line.putalpha(ImageChops.lighter(grown, a).point(lambda v: int(v * 0.94)))
    line.alpha_composite(rgb)
    img = line
    # seat the glints just inside their points, not floating off them
    mx = sum(p[0] for p in points) / max(1, len(points))
    my = sum(p[1] for p in points) / max(1, len(points))
    points = [(x + (mx - x) * 0.07, y + (my - y) * 0.07) for x, y in points]
    chosen = pick(points, 5, size * 0.17, size)
    # one star at most, none on a Common, each at another point; all other twinkling is done by the game
    if chosen and c['rarity'] != 'COMMON':
        x, y = chosen[c['seed'] % min(3, len(chosen))]
        r = size * dict(RARE=0.05, EPIC=0.06, MYTHIC=0.066)[c['rarity']]
        r = min(r, (min(x, size - x, size - y) - 5 * k) / 0.75, y - 5 * k)
        if r > size * 0.03:
            L.sparkle(img, x / size, y / size, r / size, color=(255, 246, 224))
    img = img.resize((size, size), Image.LANCZOS)
    return img.filter(ImageFilter.UnsharpMask(radius=0.8 * k, percent=50, threshold=1)), chosen


def save_fit(img, name, limit, best):
    """The best quality whose file stays under `limit` bytes."""
    for q in range(best, 44, -4):
        path = L.save(img, name, quality=q, alpha_quality=80)
        if os.path.getsize(path) <= limit:
            return


def render(c, preview=None):
    """One specimen in both its sizes, from one shot, so they are framed alike."""
    TIPS.clear()
    hero = c['rarity'] in HERO_RARITIES
    shot = 340 if preview else 800 if hero else 620
    scene = rig.reset(view=4.7, tilt=12)
    scene.cycles.samples = 8 if preview else 24
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.max_bounces = 6
    scene.view_settings.exposure = 0.1
    m, side, deep = jewels(c)
    base(c, m, side)
    before = L.names()
    VARIANTS.get(c['id'], SHAPES[c['shape']])(c, m, side, deep)
    if c['rarity'] == 'MYTHIC':  # the jewel is larger than its throne
        bpy.context.view_layer.update()
        grow = Matrix.Translation((0, 0, -0.64)) @ Matrix.Scale(1.18, 4) @ Matrix.Translation((0, 0, 0.58))
        L.transform_all(L.objects_since(before), grow)
        TIPS[:] = [grow @ Vector(p) for p in TIPS]
    points = project(scene, shot)
    img = L.shoot(shot)
    mask = ImageChops.multiply(mask_pass(scene, shot), img.getchannel('A'))
    small, chosen = finish(img, mask, points, c, 256)
    if preview:
        small.save(os.path.join(preview, c['id'] + '.png'))
        return []
    save_fit(small, 'crystal/' + c['id'], 19000, 84)
    if hero:
        save_fit(finish(img, mask, points, c, HERO_SIZE)[0], 'crystal/hero/' + c['id'], 56000, 78)
    return [[round(x / 256 * 2 - 1, 3), round(y / 256 * 2 - 1, 3)] for x, y in chosen]


META = os.path.join(rig.ROOT, 'src', 'render', 'crystalMeta.ts')


def write_meta(tips):
    """Merge the tips just measured into src/render/crystalMeta.ts; two processes may write by turns."""
    with open(os.path.join(tempfile.gettempdir(), 'crystal-meta.lock'), 'w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        merge_meta(tips)


def merge_meta(tips):
    have = {}
    if os.path.exists(META):
        found = re.search(r'= (\{.*\});', open(META, encoding='utf-8').read(), re.S)
        if found:
            have = json.loads(found.group(1))
    have.update(tips)
    body = json.dumps(have, separators=(',', ':'), sort_keys=True)
    with open(META, 'w', encoding='utf-8') as f:
        f.write('/** Written by art/crystals.py and its followers: the points of each specimen, in [-1, 1] sprite units. */\n'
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


def main(wanted, preview=None, part=(0, 1)):
    import lagoon_more
    lagoon_more.crystal_shapes(sys.modules[__name__])
    rows = [c for c in catalog() if not wanted or c['id'] in wanted]
    for c in rows[part[0]::part[1]]:
        tips = render(c, preview=preview)
        if not preview:
            write_meta({c['id']: tips})
        print('crystal', c['id'], flush=True)


if __name__ == '__main__':
    args = sys.argv[1:]
    options = {}
    for flag in ('--preview', '--part', '--out'):
        if flag in args:
            at_ = args.index(flag)
            options[flag] = args[at_ + 1]
            del args[at_:at_ + 2]
    if '--preview' in options:
        os.makedirs(options['--preview'], exist_ok=True)
    if '--out' in options:  # a whole set can be made aside and copied in at once
        rig.ASSETS = options['--out']
        META = os.path.join(rig.ASSETS, 'crystalMeta.ts')
        os.makedirs(rig.ASSETS, exist_ok=True)
    if '--soften' in args:
        soften()
        sys.exit()
    main(args, preview=options.get('--preview'), part=tuple(int(v) for v in options.get('--part', '0/1').split('/')))
