"""Titan 8, the Fallen Star, in living parts: a puppy the size of a crater. See the steps at the top of titans_rig.py.

    GEAR_SCRATCH=<folder> python art/titan_meteor.py render 0.25          # everything small
    GEAR_SCRATCH=<folder> python art/titan_meteor.py render 1 head loose1 # finals, by name
    GEAR_SCRATCH=<folder> python art/titan_meteor.py twins 1 ; ... pack 1 ; ... poses out.png
    GEAR_SCRATCH=<folder> python art/titan_meteor.py arena back|mid|front|glow|shadows 1
    GEAR_SCRATCH=<folder> python art/titan_meteor.py trophy

Drawn units: 100 high, feet at (0, 0), y up here and down in the game. Head and body are two lumps of one star:
two points are ears, two are haunches, the fifth is the tail. The four paws hang on nothing.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402
from PIL import Image  # noqa: E402

import rig  # noqa: E402
import titans_b as B  # noqa: E402
import titans_lib as T  # noqa: E402
import titans_rig as R  # noqa: E402
from titans_rig import P, ball, halo, inset, mirror, part, pipe, ring, rounded, shell, slab, spike, stand, stone, turned  # noqa: E402

ICE, CYAN, AMBER = '#BFEFFF', '#22C8E8', '#E0801E'
U = R.U
O0, X1, Y1, D1 = (np.array(v) for v in (P(0, 0, 0), T.RIGHT * U, T.UP * U, T.TOWARD * U))


# ---------------------------------------------------------------- materials

def _math(n, l, op, a, b=None):
    m = n.new('ShaderNodeMath')
    m.operation = op
    for i, v in enumerate((a, b)):
        if v is None:
            continue
        if hasattr(v, 'is_output'):
            l.new(v, m.inputs[i])
        else:
            m.inputs[i].default_value = v
    return m.outputs[0]


def _plane(n, l):
    """Place in the picture, in units, whatever the depth."""
    pos = n.new('ShaderNodeNewGeometry').outputs['Position']
    out = []
    for axis in (T.RIGHT, T.UP):
        dot = n.new('ShaderNodeVectorMath')
        dot.operation = 'DOT_PRODUCT'
        dot.inputs[1].default_value = axis / U
        l.new(pos, dot.inputs[0])
        out.append(dot.outputs['Value'])
    return out


def laths(m, tint, wide=1.8, long=10.5, share=0.35, turns=(0.35, 0.35 + math.pi / 3, 0.35 - math.pi / 3), cover=0.78):
    """The pattern of iron crystals on a cut and polished face: a few broad laths that cross at sixty degrees, their ends
    cut along the next direction, icy and a little smoother than the steel between them."""
    n, l, p = B.nodes_of(m)
    x, y = _plane(n, l)
    src = p.inputs['Base Color'].links[0].from_socket
    shine = 0.0
    for i, a in enumerate(turns):
        c = _math(n, l, 'ADD', _math(n, l, 'MULTIPLY', x, math.cos(a) / wide), _math(n, l, 'MULTIPLY', y, math.sin(a) / wide))
        s = _math(n, l, 'ADD', _math(n, l, 'MULTIPLY', x, -math.sin(a) / long), _math(n, l, 'MULTIPLY', y, math.cos(a) / long))
        row, across = _math(n, l, 'FLOOR', c), _math(n, l, 'FRACT', c)
        s = _math(n, l, 'ADD', s, _math(n, l, 'MULTIPLY', across, wide / math.tan(math.pi / 3) / long))  # slanted ends
        one = n.new('ShaderNodeTexWhiteNoise')
        one.noise_dimensions = '1D'
        l.new(_math(n, l, 'ADD', row, i * 57.3), one.inputs['W'])
        s = _math(n, l, 'ADD', s, _math(n, l, 'MULTIPLY', one.outputs['Value'], 9.0))
        two = n.new('ShaderNodeTexWhiteNoise')
        two.noise_dimensions = '2D'
        v = n.new('ShaderNodeCombineXYZ')
        l.new(_math(n, l, 'ADD', row, i * 31.0), v.inputs[0])
        l.new(_math(n, l, 'FLOOR', s), v.inputs[1])
        l.new(v.outputs[0], two.inputs['Vector'])
        there = _math(n, l, 'GREATER_THAN', two.outputs['Value'], 1 - share)
        # soft sides, 0.15 units wide: hard ones flicker when he moves
        side = n.new('ShaderNodeMapRange')
        side.inputs['From Min'].default_value, side.inputs['From Max'].default_value = cover / 2, cover / 2 - 0.15 / wide
        l.new(_math(n, l, 'ABSOLUTE', _math(n, l, 'SUBTRACT', across, 0.5)), side.inputs['Value'])
        lath = _math(n, l, 'MULTIPLY', there, side.outputs['Result'])
        mix = n.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        l.new(_math(n, l, 'MULTIPLY', lath, (0.42, 0.3, 0.5)[i]), mix.inputs['Factor'])
        l.new(src, mix.inputs[6])
        mix.inputs[7].default_value = rig.linear(tint)
        src = mix.outputs[2]
        shine = _math(n, l, 'MAXIMUM', shine, lath)
    l.new(src, p.inputs['Base Color'])
    rough = p.inputs['Roughness']
    if not rough.links:
        l.new(_math(n, l, 'SUBTRACT', rough.default_value, _math(n, l, 'MULTIPLY', shine, 0.1)), rough)
    return m


def warm(m, spots, color='#D9701A', strength=0.55):
    """Still warm where it flew foremost: iron goes amber within r units of each place (x, y, d, r)."""
    n, l, p = B.nodes_of(m)
    pos = n.new('ShaderNodeNewGeometry').outputs['Position']
    heat = 0.0
    for x, y, d, r in spots:
        far = n.new('ShaderNodeVectorMath')
        far.operation = 'DISTANCE'
        far.inputs[1].default_value = P(x, y, d)
        l.new(pos, far.inputs[0])
        k = n.new('ShaderNodeMapRange')
        k.interpolation_type = 'SMOOTHSTEP'
        k.inputs['From Min'].default_value, k.inputs['From Max'].default_value = r * U * 0.35, r * U
        k.inputs['To Min'].default_value, k.inputs['To Max'].default_value = 1.0, 0.0
        l.new(far.outputs['Value'], k.inputs['Value'])
        heat = _math(n, l, 'MAXIMUM', heat, k.outputs['Result'])
    mix = n.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    l.new(_math(n, l, 'MULTIPLY', heat, 0.8), mix.inputs['Factor'])
    l.new(p.inputs['Base Color'].links[0].from_socket, mix.inputs[6])
    mix.inputs[7].default_value = rig.linear(color)
    l.new(mix.outputs[2], p.inputs['Base Color'])
    p.inputs['Emission Color'].default_value = rig.linear(color)
    l.new(_math(n, l, 'MULTIPLY', heat, strength), p.inputs['Emission Strength'])
    return m


def night(name, base='#0C2A48', mist='#1E86A8', k=1.0, scale=1.0):
    """Smoked glass with starlight behind it: mist in two blues and stars of two sizes. The stars are the only light."""
    m = rig.material(name, base, rough=0.08, coat=1.0)
    n, l, p = B.nodes_of(m)
    pos = n.new('ShaderNodeNewGeometry').outputs['Position']
    fog = n.new('ShaderNodeTexNoise')
    fog.inputs['Scale'].default_value, fog.inputs['Detail'].default_value = 1.9 * scale, 3.0
    l.new(pos, fog.inputs['Vector'])
    tone = B.ramp(n, [(0.36, '#050F20'), (0.5, base), (0.62, mist), (0.74, '#8FE6F2')])
    l.new(fog.outputs['Fac'], tone.inputs['Fac'])
    l.new(tone.outputs['Color'], p.inputs['Base Color'])
    glow = tone.outputs['Color']
    for size, thin, color in ((5.2, 0.13, '#E8FBFF'), (2.6, 0.075, '#FFFFFF')):
        cell = n.new('ShaderNodeTexVoronoi')
        cell.inputs['Scale'].default_value = size * scale
        l.new(pos, cell.inputs['Vector'])
        dot = n.new('ShaderNodeMapRange')
        dot.inputs['From Min'].default_value, dot.inputs['From Max'].default_value = thin * 0.6, thin
        dot.inputs['To Min'].default_value, dot.inputs['To Max'].default_value = 1.0, 0.0
        l.new(cell.outputs['Distance'], dot.inputs['Value'])
        mix = n.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        l.new(dot.outputs['Result'], mix.inputs['Factor'])
        l.new(glow, mix.inputs[6])
        mix.inputs[7].default_value = tuple(3.2 * v for v in rig.linear(color)[:3]) + (1,)
        glow = mix.outputs[2]
    l.new(glow, p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = 0.55 * k
    return m


def stuff():
    """Midnight iron, a glassy crust for armour, cut faces that show the iron's crystals, pale pebbles for paws and
    muzzle, and light of ice and amber. No violet anywhere."""
    iron = dict(rough=0.42, coat=0.35, metal=0.25, mottle=0.5, scale=1.6, worn=0.8)
    look = ('#31506F', '#A6D2E8', '#152438')
    steel = dict(rough=0.28, coat=0.7, metal=0.55, mottle=0.25, scale=1.0, worn=0.5)
    m = dict(
        head=warm(B.cut('m-head', *look, **iron), [(0, 200, 0, 1)]),
        body=warm(B.cut('m-body', *look, **iron), [(-40, 13, 2, 17), (40, 13, 2, 17)]),
        ear=warm(B.cut('m-ear', *look, **iron), [(-34, 103, 0, 13), (41, 83, 6, 11)]),
        iron=B.cut('m-iron', *look, **iron),
        # what flies must be seen against his dark iron and his pale muzzle: sky blue, with a broad warm cut
        chunk=B.cut('m-chunk', '#4C96C4', '#EAFAFF', '#1F527A', rough=0.34, coat=0.5, metal=0.05, mottle=0.6, scale=2.2, worn=0.9, glow=0.1),
        hot=warm(B.cut('m-hot', '#5A4A48', '#FFC48A', '#2A2024', **iron), [(4, 50, 6, 12)], '#E0741A', 0.6),
        crust=B.cut('m-crust', '#14283F', '#7FC0DC', '#0A1626', rough=0.2, coat=0.7, metal=0.2, mottle=0.45, scale=1.3, worn=0.7),
        face=laths(B.cut('m-face', '#5F86A6', '#D8F0FA', '#456A8A', **steel), '#A4DCF8'),
        # too small for crystals: three broad bands of polish
        inlay=laths(B.cut('m-inlay', '#5F86A6', '#D8F0FA', '#456A8A', **steel), '#A4DCF8', 3.4, 60, 1.0, (0.35,), 0.42),
        rim=B.cut('m-rim', '#8E4C16', '#D88E3C', '#54280A', rough=0.28, coat=0.5, metal=0.6, mottle=0.45, worn=0.5, glow=0.05),
        **{'bright-rim': B.cut('m-bright-rim', '#E2862A', '#FFC880', '#A8541A', rough=0.25, coat=0.6, metal=0.4, mottle=0.3, worn=0.5, glow=0.35)},
        pale=B.cut('m-pale', '#9DB6C6', '#F2FBFF', '#5F7B90', rough=0.38, coat=0.45, metal=0.05, mottle=0.45, scale=1.5, worn=0.6),
        muzzle=B.cut('m-muzzle', '#C6DBE6', '#FFFFFF', '#93AEBE', rough=0.36, coat=0.45, mottle=0.3, scale=1.4, glow=0.08),
        pad=night('m-pad', '#134A66', '#2AA6C0', 0.8, 1.5),
        night=night('m-night'),
        nose=rig.material('m-nose', '#0D1A2C', rough=0.08, coat=1.0),
        deep=T.paint('#0A1628', 0.4, 0.4),
        tongue=B.cut('m-tongue', '#E2794A', '#FFC8A0', '#B8552C', rough=0.22, coat=0.9, mottle=0.25, glow=0.12),
        ivory=rig.material('m-ivory', '#FFF1D2', rough=0.25, coat=0.7, emit='#FFE9C0', emit_strength=0.08),
        white=rig.material('sclera', '#FFF7E8', rough=0.12, coat=1.0, emit='#FFF3DC', emit_strength=0.16),
        star=T.glow('#D8F8FF', 1.5), ember=T.glow('#E88A2A', 1.0))
    m['tails'] = [B.cut('m-tail%d' % i, a, b, c, rough=0.1, coat=1.0, glow=0.1, mottle=0.45, scale=1.2) for i, (a, b, c) in enumerate(
        (('#1CB6D8', '#D9FFFF', '#0B6FA0'), ('#5FE0EE', '#FFFFFF', '#1AA0C6'), ('#0E7FA6', '#7CEAF6', '#07466E'), ('#E08A22', '#FFD08A', '#A85A10')))]
    return m


# ---------------------------------------------------------------- shapes

def lump(at, size, mat, points=(), dents=None, calm=(), pits=(), wob=0.05, seed=1, shrink=0.0, sub=6):
    """A star-lump of iron: a ball of three radii with blunt points pulled out of it (direction, units, how narrow),
    thumb-prints pressed in all over (number, width in radians, depth), none in the calm rounds (x, y, r), and pits
    through which what lies below can be seen (x, y, rx, ry, turn, depth)."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    d = np.array([v.co[:] for v in bm.verts])
    d /= np.linalg.norm(d, axis=1)[:, None]
    rng = np.random.default_rng(seed)
    base = 1 / np.sqrt(((d / np.array(size)) ** 2).sum(axis=1))
    r = base.copy()
    for _ in range(9):  # low waves: no two sides alike
        w, ph = rng.normal(size=3) * 1.7, rng.uniform(0, 6.3)
        r += base * wob / 2.2 * np.sin(d @ w + ph)
    for v, gain, k in points:
        v = np.array(v, float) / np.linalg.norm(v)
        r += gain * np.exp(k * (d @ v - 1))
    q = d * r[:, None] + np.array(at)
    if dents:
        n, wide, deep = dents
        cut = np.zeros(len(d))
        for i in range(n):
            z = 1 - 2 * (i + 0.5) / n
            a = i * 2.399963 + rng.uniform(-0.5, 0.5)
            c = np.array([math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z]) + rng.normal(size=3) * 0.12
            c /= np.linalg.norm(c)
            t = np.arccos(np.clip(d @ c, -1, 1)) / (wide * rng.uniform(0.6, 1.35))
            cut = np.minimum(cut, -deep * rng.uniform(0.6, 1.2) * np.clip(1 - t * t, 0, 1) ** 1.3)
        for x, y, rr in calm:
            t = np.hypot(q[:, 0] - x, q[:, 1] - y) / rr
            cut *= np.where(q[:, 2] > at[2], np.clip((t - 0.8) / 0.4, 0, 1), 1)
        r += cut
    for x, y, rx, ry, turn, deep in pits:
        a = math.radians(turn)
        u, v = q[:, 0] - x, q[:, 1] - y
        s, w = (u * math.cos(a) + v * math.sin(a)) / rx, (-u * math.sin(a) + v * math.cos(a)) / ry
        ang = np.arctan2(w, s)
        t = (np.abs(s) ** 3 + np.abs(w) ** 3) ** (1 / 3) / (1 + 0.07 * np.sin(ang * 5 + x) + 0.05 * np.sin(ang * 9 + y))
        k = np.clip((1.12 - t) / 0.16, 0, 1)
        lip = np.exp(-((t - 1.2) / 0.1) ** 2) * 0.7
        r += np.where(d[:, 2] > 0, -deep * k * k * (3 - 2 * k) + lip, 0)
    q = d * (r - shrink)[:, None] + np.array(at)
    w = O0 + q[:, :1] * X1 + q[:, 1:2] * Y1 + q[:, 2:] * D1
    for v, c in zip(bm.verts, w):
        v.co = c
    return B.add(bm, mat, smooth=True)


def blob(balls, mat, voxel=0.5, smooth=8, factor=0.6):
    """Balls (x, y, d, r) or (x, y, d, rx, ry, rd) grown together into one soft shape."""
    bm = bmesh.new()
    for b in balls:
        x, y, z, *r = b
        r = r * 3 if len(r) == 1 else r
        new = bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)['verts']
        for v in new:
            c = v.co
            v.co = P(x + c.x * r[0], y + c.y * r[1], z + c.z * r[2])
    o = B.add(bm, mat, smooth=True)
    m = o.modifiers.new('r', 'REMESH')
    m.mode, m.voxel_size, m.use_smooth_shade = 'VOXEL', voxel * U, True
    m = o.modifiers.new('s', 'SMOOTH')
    m.factor, m.iterations = factor, smooth
    return o


def dented(o, n, r, deep, seed=1, front=None):
    """Thumb-prints pressed into a finished shape. front = (x, y, r): a round that stays smooth."""
    bpy.context.view_layer.update()
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = bpy.data.meshes.new_from_object(e)
    k = len(mesh.vertices)
    q, no = np.empty(k * 3), np.empty(k * 3)
    mesh.vertices.foreach_get('co', q)
    mesh.vertices.foreach_get('normal', no)
    q, no = q.reshape(-1, 3), no.reshape(-1, 3)
    rng = np.random.default_rng(seed)
    cut = np.zeros(k)
    where = [q[rng.integers(k)]]
    for _ in range(n - 1):  # each as far from the others as it can be
        pool = q[rng.integers(0, k, 40)]
        where.append(pool[np.argmax(np.min(np.linalg.norm(pool[:, None] - np.array(where)[None], axis=2), axis=1))])
    for c in where:
        t = np.linalg.norm(q - c, axis=1) / (r * U * rng.uniform(0.75, 1.3))
        cut = np.minimum(cut, -deep * U * rng.uniform(0.6, 1.1) * np.clip(1 - t * t, 0, 1) ** 1.3)
    if front:
        t = np.hypot((q - O0) @ T.RIGHT / U - front[0], (q - O0) @ T.UP / U - front[1]) / front[2]
        cut *= np.clip((t - 0.8) / 0.4, 0, 1)
    mesh.vertices.foreach_set('co', (q + no * cut[:, None]).ravel())
    mesh.update()
    o.modifiers.clear()
    o.data = mesh
    return o


def arms(x, y, d, r, turns, n, w, squash=0.72, lean=0.0):
    """The arms of a small galaxy: bright at the heart, thin at the ends, a few stars beside them."""
    for arm in range(n):
        at = lambda t, k=1.0: (x + math.cos(arm * math.tau / n + t * turns) * r * k * (0.12 + 0.88 * t),
                               y + math.sin(arm * math.tau / n + t * turns) * r * k * squash * (0.12 + 0.88 * t),
                               d - lean * math.sin(arm * math.tau / n + t * turns))
        ts = [i / 30 for i in range(31)]
        pipe([at(t) for t in ts], w, T.glow(('#8FE8FF', '#C8F4FF', '#FFD8A0')[arm % 3], 1.0), [1.0 - 0.94 * t for t in ts])
        for i in range(6):
            t = 0.25 + 0.13 * i
            ball(at(t, 1.2 if i % 2 else 0.8), w * (0.32 + 0.14 * (i % 3)), T.glow('#E8FBFF', 1.4), seg=12)


def along(path, n=14):
    """Balls along a bent line of (x, y, d, r)."""
    pts = T.smooth([Vector(p[:3]) for p in path], n)
    ts = np.linspace(0, len(path) - 1, len(pts))
    rr = np.interp(ts, range(len(path)), [p[3] for p in path])
    return [(*p, r) for p, r in zip(pts, rr)]


def skin(o):
    """The front of something built, as a function (x, y) -> d, to lay plates and stars on."""
    bpy.context.view_layer.update()
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = e.to_mesh()
    tree = BVHTree.FromPolygons([o.matrix_world @ v.co for v in mesh.vertices], [p.vertices[:] for p in mesh.polygons])
    e.to_mesh_clear()

    def f(x, y):
        hit = tree.ray_cast(P(x, y, 80), -T.TOWARD)[0]
        if hit is None:
            near = tree.find_nearest(P(x, y, 0))[0]
            return (near - P(0, 0, 0)).dot(T.TOWARD) / U
        return (hit - P(0, 0, 0)).dot(T.TOWARD) / U
    return f


def twinkle(x, y, d, r, mat, turn=0.0):
    slab([(a / U, b / U) for a, b in T.star(4, r * U, r * U * 0.36)], (x, y, d), 0.35, mat, bevel=0.08, turn=turn)


def freckles(f, places, m):
    for i, (x, y, r) in enumerate(places):
        if r > 0.8:
            twinkle(x, y, f(x, y) + 0.35, r, m['star'], turn=i * 23)
        else:
            ball((x, y, f(x, y) + 0.05), r, m['star'], (1, 1, 0.6), seg=12)


# ---------------------------------------------------------------- body: the two lower points and the chest

BODY = dict(at=(0, 31, 0), size=(25, 21, 20), points=(((-1, -0.62, 0.12), 15, 9), ((1, -0.62, 0.12), 15, 9)), wob=0.04, seed=4)
HEAD = dict(at=(0, 64, 0), size=(29.5, 23.5, 20), points=(((-1, -0.35, 0.3), 3.5, 8), ((1, -0.35, 0.3), 3.5, 8), ((-0.62, 1, 0), 3, 8), ((0.62, 1, 0), 3, 8)),
            wob=0.035, seed=8)
LOCKET = (0.0, 25.0)
_skins = {}


def surface(which):
    """The smooth lump without its dents: plates lie on that."""
    if which not in _skins:
        o = lump(mat=None, **{'body': BODY, 'head': HEAD}[which], sub=5)
        _skins[which] = skin(o)
        bpy.data.objects.remove(o)
    return _skins[which]


def body(m):
    f = surface('body')
    pits = [(s * 16.5, 33, 7.2, 9.5, -s * 14, 7) for s in (-1, 1)] + [(s * 29, 20, 6.0, 7.0, s * 24, 7) for s in (-1, 1)]
    lump(mat=m['body'], sub=7, dents=(70, 0.36, 2.0), calm=[(*LOCKET, 13)], pits=pits + [(*LOCKET, 8.6, 8.6, 0, 6)], **BODY)
    lump(mat=m['night'], shrink=3.1, sub=5, **BODY)
    # crystals of ice at the rims of the windows
    for s in (-1, 1):
        for i, (x, y, lx, ly, r, h) in enumerate(((11.6, 26, -0.1, 1, 1.5, 5), (14.4, 24.6, 0.05, 1, 2.0, 7.5), (17.6, 24.6, 0.25, 1, 1.6, 5.5),
                                                  (25.4, 15.6, 0.0, 1, 1.4, 4.5), (28.4, 14.4, 0.2, 1, 1.8, 6), (31.4, 15, 0.45, 1, 1.4, 4.5))):
            spike((s * x, y, f(s * x, y) - 1), (s * lx, ly, 0.45), r, h, T.gem(('#1E9CC4', '#8FE8F6', '#2FC4DC')[i % 3], 0.25), spin=i * 0.4)
    # the locket: a small galaxy behind his heart
    x, y = LOCKET
    d = f(x, y)
    ring((x, y, d + 0.4), 9.0, 1.15, m['rim'])
    slab(T.ngon(40, 8.6), (x, y, d - 1.2), 0.4, m['night'], bevel=0)
    arms(x, y, d - 0.2, 7.6, 4.2, 2, 0.95)
    ball((x, y, d - 0.2), 1.9, T.glow('#FFF0D0', 1.8), (1, 1, 0.6))
    halo(x, y, 8, '#8FE8FF', 0.45)
    freckles(f, [(s * a, b, r) for s in (-1, 1) for a, b, r in ((9.6, 14.4, 0.5), (14, 13.4, 1.1), (18.4, 16.2, 0.45), (23.2, 26.4, 0.9), (6, 38, 0.5))], m)


def door(m):
    """The lid of the locket: a cut face with a star set into it. Hinged on its left: made narrow it stands open."""
    x, y = LOCKET
    d = surface('body')(x, y) + 1.6
    turned((x, y, d), [(9.4, 0), (9.6, 0.8), (8.9, 1.7), (7.9, 1.9), (0.01, 2.0)], m['crust'], seg=56)
    slab(T.ngon(40, 7.6), (x, y, d + 2.0), 0.7, m['face'], bevel=0.3)
    ring((x, y, d + 1.9), 8.2, 0.5, m['rim'])
    star = [(a / U, b / U) for a, b in T.star(5, 5.6 * U, 2.9 * U)]
    slab(rounded(star, 1.1), (x, y, d + 2.5), 1.1, m['crust'], bevel=0.4)
    slab(rounded([(a * 0.68, b * 0.68) for a, b in star], 0.8), (x, y, d + 3.4), 0.7, m['night'], bevel=0.25)
    for dy in (-3.4, 3.4):
        pipe([(x - 9.3, y + dy - 1.3, d + 0.8), (x - 9.3, y + dy + 1.3, d + 0.8)], 1.2, m['rim'])


BREAST = [(9.4, 38.4), (13.4, 43.6), (21.4, 42.6), (25.4, 36.4), (24.4, 26.6), (18.6, 21.4), (12.6, 22.6), (11.4, 29.4)]
BROW = [(2.2, 84.4), (8.6, 87.0), (16.8, 85.6), (23.6, 80.0), (25.0, 74.6), (16.4, 77.4), (8.0, 76.2), (2.2, 77.0)]


def plate(m, shape, s, which, lift=1.0):
    """Crust that froze in flight: glassy blue-black, thick, amber along the edge, its middle cut and polished."""
    f = surface(which)
    out = rounded(mirror(shape, s), 2.4)
    shell(out, f, 2.8, m['rim'], bevel=0.8, lift=lift - 0.5)
    shell(rounded(inset(mirror(shape, s), 0.75), 2.2), f, 2.6, m['crust'], bevel=1.1, lift=lift + 0.5)

    def crust(x, y):  # its thickness is measured square to it: where he curves away it stands further out
        z = f(x, y)
        return z + 2.6 * min(2.2, math.sqrt(1 + ((f(x + 1, y) - f(x - 1, y)) / 2) ** 2 + ((f(x, y + 1) - f(x, y - 1)) / 2) ** 2))
    shell(rounded(inset(mirror(shape, s), 2.5), 1.4), crust, 0.9, m['face'], bevel=0.4, lift=lift + 0.3)


def haunch(m, s):
    """A cap over the lower point of the star, with a star of its own."""
    ax = Vector((s * 1, -0.42, 0.42)).normalized()
    c = Vector((s * 27.5, 18.6, 6.5))
    turned(tuple(c), [(11.2, -2.2), (12.0, -1.2), (11.9, 0.8), (10.6, 4.4), (7.4, 7.6), (3.4, 9.2), (0.01, 9.7)], m['crust'], tuple(ax), seg=56)
    ring(tuple(c - ax * 1.4), 11.8, 1.2, m['rim'], tuple(ax))
    # a polished band, and a star let into it on the side the player sees
    turned(tuple(c), [(11.4, 1.0), (12.3, 1.3), (11.9, 3.2), (10.9, 5.4), (9.8, 6.2), (9.0, 6.0)], m['face'], tuple(ax), seg=56)
    turned(tuple(c + ax * 9.0), [(3.2, -0.6), (3.0, 0.8), (2.2, 1.3), (0.01, 1.4)], m['rim'], tuple(ax), seg=24)
    ball(tuple(c + ax * 10.2), 1.9, T.gem('#2FC4DC', 0.4), (1, 1, 0.8))


# ---------------------------------------------------------------- head

NECK = (0, 47)
EYE = (12.2, 63.4, 9.0)
FRONT = 16.6   # depth of the middle of the eyes
MUZZLE = (0, 49.4)


def head(m):
    f = surface('head')
    pits = [(s * 14.2, 81.4, 8.6, 4.0, -s * 14, 6.5) for s in (-1, 1)]
    lump(mat=m['head'], sub=7, dents=(64, 0.36, 2.2), calm=[(s * EYE[0], EYE[1], 10.5) for s in (-1, 1)] + [(*MUZZLE, 11)], pits=pits, **HEAD)
    lump(mat=m['night'], shrink=2.9, sub=5, **HEAD)
    # one eye wears a patch, as a puppy's does
    star = [(a / U - EYE[0] - 0.8, b / U + EYE[1] - 0.6) for a, b in T.star(5, 17.4 * U, 11.6 * U, math.pi / 2 + 0.2)]
    shell(rounded(star, 4.2, 5), f, 1.3, m['pale'], bevel=0.6, step=1.2, lift=-0.2)
    for s in (-1, 1):
        ball((s * EYE[0], EYE[1], FRONT - 1.6), EYE[2] * 1.13, m['deep'], (1, 1, 0.8))
        ball((s * EYE[0], EYE[1], FRONT), EYE[2], m['white'])
    x, y = MUZZLE
    snout = blob([(x, y - 0.6, 13, 13.4, 9.4, 8.6), (x - 6, y + 0.4, 15.5, 8.4, 7.4, 7), (x + 6, y + 0.4, 15.5, 8.4, 7.4, 7), (x, y + 5, 14, 6.4, 5.4, 6.4)], m['muzzle'])
    g = skin(snout)
    # the nose, and the line below it
    blob([(-2.4, y + 6.6, 22, 3.2, 2.6, 2.4), (2.4, y + 6.6, 22, 3.2, 2.6, 2.4), (0, y + 5.0, 22, 2.6, 2.4, 2.4)], m['nose'], voxel=0.3)
    ball((-2.6, y + 7.9, 24.2), 1.0, T.glow('#E8FBFF', 1.3), (1.3, 0.7, 0.4), seg=16)
    pipe([(0, y + 3.2, 23.2), (0, y + 0.6, 22.9)], 0.42, m['deep'])
    for s in (-1, 1):
        for a, b, r in ((9.2, 1.2, 0.55), (11.2, -1.4, 0.5), (8.6, -2.6, 0.45)):
            ball((s * a, y + b, g(s * a, y + b)), r, T.paint('#3C6A88', 0.3), (1, 1, 0.6), seg=12)
    freckles(f, [(25.4, 57.6, 0.5), (22.6, 53, 1.3), (18.8, 50.0, 0.5), (-23.6, 49.6, 1.0), (-19.4, 47.6, 0.45), (0.2, 70.8, 1.4), (2.8, 74, 0.45), (-2.4, 73.2, 0.4),
                 (26.6, 70, 0.7)], m)
    # a tuft of ice crystals between the ears
    for i, (dx, lx, h, r) in enumerate(((-3.4, -0.42, 7, 1.7), (3.4, 0.46, 7.5, 1.7), (0.2, 0.06, 11, 2.3))):
        spike((dx, 85.6, 2 + i), (lx, 1, 0.1), r, h, T.gem(('#2FC4DC', '#1E9CC4', '#8FE8F6')[i], 0.3), spin=i)


def ear(m, s):
    """A blunt point of the star. The right one has never learned to stand up."""
    if s < 0:
        path = [(-12, 72, -4, 12.4), (-19, 81.5, -3, 10.6), (-26.5, 91.5, -2, 7.4), (-32.5, 100, -1, 4.2)]
        inner = [(-17.6, 79, 3.4, 7.2), (-23.6, 87.6, 3.0, 5.6), (-29.2, 95.4, 2.2, 2.6)]
    else:
        path = [(12, 72, -4, 12.4), (20, 81.5, -3, 10.6), (28.5, 90, -2, 7.8), (35.8, 92, 3, 5.8), (39.4, 84.6, 6, 3.6)]
        inner = [(18.4, 78.8, 3.4, 7.2), (25.6, 86.2, 3.4, 5.4), (31.4, 89.4, 3.6, 2.6)]
    o = blob([(x, y, d, r, r, r * 0.72) for x, y, d, r in along(path)], m['ear'], smooth=6)
    dented(o, 30, 5.4, 1.5, 14 + s)
    blob([(x, y, d, r, r, r * 0.55) for x, y, d, r in along(inner)], m['pad'], voxel=0.35, smooth=6)
    halo(*path[-1][:2], 8, AMBER, 0.3)


def pupils(m):
    for s in (-1, 1):
        at = (s * EYE[0], EYE[1])
        g = R.face(*at, FRONT)
        big = EYE[2] * U
        for half, k, mat in ((0.74, 1.01, T.paint('#06405E', 0.15, 1.0)), (0.65, 1.018, T.glow('#18C4E4', 0.7)), (0.42, 1.035, T.paint('#07101E', 0.4, 0.0))):
            T._disc(big * k, half, mat).matrix_world = g
        o = T._disc(big * 1.027, 0.4, T.glow('#9AF2FF', 0.8))
        o.matrix_world = g @ Matrix.Rotation(0.27, 4, 'X')
        for x, y, r in ((-2.0, 2.5, 1.45), (2.0, -1.9, 0.65)):
            ball((at[0] + x, at[1] + y, FRONT + 7.7), r, T.glow('#FFFFFF', 1.7), seg=16)


def lids(m, mood):
    """Only what lies over the ball. cut = where the upper lid ends, in radii over the middle."""
    r = EYE[2] * U
    cut, slant, by, bt, bw = {'open': (0.84, 0.0, 11.6, -8, 4.2), 'half': (0.42, -0.08, 9.6, -10, 4.4), 'angry': (0.6, 0.2, 10.0, 16, 4.6), 'hurt': (None, 0, 10.4, -22, 4.4),
                              'dizzy': (0.88, -0.25, 12.0, -20, 4.2), 'shut': (None, 0, 11.8, -14, 4.4), 'sly': (0.42, 0.1, 9.8, 8, 4.6)}[mood]
    line = T.line_mat()
    for s in (-1, 1):
        g = R.face(s * EYE[0], EYE[1], FRONT)
        lid = m['pale'] if s < 0 else m['iron']  # the lid on the patch is pale too

        def on(x, y, k=1.12):
            return Vector((x * r, y * r, math.sqrt(max(0.05, 1 - x * x - y * y)) * r)) * k

        def draw(pts, w, k=1.12, radii=None):
            o = T.tube([on(x, y, k) for x, y in pts], w * r, line, radii)
            o.matrix_world = g

        lift, one = 0.0, cut
        if mood == 'sly' and s > 0:
            one, lift = 0.8, 2.4
        if mood == 'dizzy':
            T.sphere((0, 0, 0), r * 1.02, m['white']).matrix_world = g
            draw([(math.cos(s * (t * 2.3 * math.tau + 0.6)) * 0.72 * t, math.sin(s * (t * 2.3 * math.tau + 0.6)) * 0.72 * t)
                  for t in (i / 60 for i in range(61))], 0.085, 1.04, [0.8 + 0.4 * i / 60 for i in range(61)])
        if one is None:
            T.sphere((0, 0, 0), r * 1.08, lid).matrix_world = g
            if mood == 'hurt':  # > <
                draw([(s * (0.66 - 1.1 * t), 0.42 * (1 - t)) for t in (i / 8 for i in range(9))] + [(s * (-0.44 + 1.1 * t), -0.42 * t) for t in (i / 8 for i in range(9))], 0.12, 1.12)
            else:  # two happy arches
                draw([(0.74 * t, 0.31 - 0.55 * t * t) for t in (i / 8 - 1 for i in range(17))], 0.13, 1.13, [1.15 - 0.6 * abs(i / 8 - 1) ** 2 for i in range(17)])
        else:
            lean = -s * slant
            T._dome(r * 1.09, lid, keep_above=one, slant=lean).matrix_world = g
            no, al = Vector((math.sin(lean), math.cos(lean))), Vector((math.cos(lean), -math.sin(lean)))
            half = math.sqrt(max(0.02, 1 - one * one))
            q = [no * one + al * half * 0.97 * (i / 10 - 1) for i in range(21)]
            o = T.tube([Vector((v.x * r, v.y * r, math.sqrt(max(0, 1 - v.length_squared)) * r)) * 1.1 for v in q], r * 0.06, line)
            o.matrix_world = g
            T._dome(r * 1.07, lid, keep_below={'half': -0.62, 'angry': -0.6, 'sly': -0.6}.get(mood, -0.84), slant=-lean * 0.4).matrix_world = g
        # brows: two pebbles of ice, all his feelings are in them
        stone(812, (s * (EYE[0] + 0.4), EYE[1] + by + lift, FRONT + 4.5), (bw, 1.7, 2.0), m['muzzle'], n=30, square=0.8, bevel=0.6, turn=s * bt, jitter=0.05)


LIPS = (0, 46.6)


def mouth(m, mood):
    x, y = LIPS
    d = 23.6
    line = T.line_mat()
    if mood == 'shut':  # the W of a dog's smile, turned up at the ends
        pts = [(-8.4, 2.2), (-7.4, 0.2), (-4.8, -1.2), (-2.2, -0.6), (0, 1.8), (2.2, -0.6), (4.8, -1.2), (7.4, 0.2), (8.4, 2.2)]
        T.rope([P(x + a, y + b, d - 0.03 * a * a) for a, b in pts], 0.78 * U, line, [0.5, 0.9, 1.1, 1, 0.9, 1, 1.1, 0.9, 0.5], n=6)
        return
    w, up, low = {'talk': (6.4, 1.2, 5.0), 'roar': (9.4, 2.6, 8.4), 'o': (7.0, 2.0, 7.2), 'ball': (9.2, 3.4, 9.6)}[mood]
    top = [(-w, up), (-w * 0.6, up * 0.35), (-w * 0.28, up * 0.1), (0, up * 0.75), (w * 0.28, up * 0.1), (w * 0.6, up * 0.35), (w, up)]
    if mood == 'ball':  # seen large with something in it: a lip that swings, not a zigzag
        top = [tuple(p)[:2] for p in T.smooth([Vector((a, b, 0)) for a, b in ((-w, up), (-w * 0.72, 1.7), (-w * 0.36, 1.2), (0, 2.6), (w * 0.36, 1.2), (w * 0.72, 1.7), (w, up))], 5)]
    bottom = [(math.cos(a) * w * 0.97, up * 0.6 + math.sin(a) * low) for a in np.linspace(-0.12, -math.pi + 0.12, 15)]
    rim = rounded(top + bottom, 0.8, 3)
    slab(rim, (x, y, d), 1.0, T.paint('#3A1A16', 0.4, 0.4), bevel=0)
    # tongue inside; the end that hangs out is a part of its own and swings
    ball((x, y + up * 0.6 - low * 0.72, d + 0.8), w * 0.62, m['tongue'], (1, 0.5, 0.12))
    pipe([(x + a, y + b, d + 0.8) for a, b in rim], 0.75, line, cyclic=True)
    if mood in ('roar', 'talk', 'o'):
        for t in (-0.66, 0.66):  # two milk teeth
            h = 3.0 if mood == 'roar' else 2.2
            slab(rounded([(-1.6, 0.3), (-0.7, -h), (0.7, -h), (1.6, 0.3)], 0.7, 3), (x + t * w, y + up * 0.3, d + 1.2), 1.2, m['ivory'], bevel=0.35)
    if mood == 'ball':  # caught: a small round chunk between the jaws, dark mouth all round it, the lip and two teeth over its top
        lump((x, y - 1.5, d + 2.5), (5.7, 4.8, 4.4), m['chunk'], dents=(22, 0.55, 0.6), wob=0.03, seed=31, sub=5)
        turned((x + 1.5, y - 2.6, d + 6.0), [(2.5, 0), (2.6, 0.6), (2.2, 0.9), (0.01, 0.95)], m['bright-rim'], (0.3, -0.3, 1), seg=7)
        turned((x + 1.5, y - 2.6, d + 6.35), [(1.9, 0), (1.9, 0.6), (1.7, 0.8), (0.01, 0.85)], m['inlay'], (0.3, -0.3, 1), seg=7)
        pipe([(x + a, y + b, d + 7.6) for a, b in top], 0.75, line)
        for t in (-1, 1):
            slab(rounded([(-1.5, 0.3), (-0.6, -2.7), (0.6, -2.7), (1.5, 0.3)], 0.6, 3), (x + t * w * 0.5, y + up * 0.32, d + 7), 1.2, m['ivory'], bevel=0.35)


def tongue(m):
    x, y = 1.6, 41.6
    blob([(a, b, c, r, r, 1.35) for a, b, c, r in along([(x, y + 0.8, 24, 3.0), (x + 0.2, y - 2.6, 24.8, 3.4), (x + 0.6, y - 5.6, 25, 3.9), (x + 0.9, y - 7.6, 24.8, 3.5)])],
         m['tongue'], voxel=0.3)
    pipe([(x + 0.1, y - 0.6, 25.4), (x + 0.3, y - 3.4, 26.0), (x + 0.6, y - 6.4, 26.1)], 0.32, T.paint('#9C4418', 0.4), [0.6, 1.1, 0.5])


# ---------------------------------------------------------------- the tail: a comet's, in three that swing after each other

def lick(m, path, k, n=16):
    pts = T.smooth([Vector(p[:3]) for p in path], n)
    rr = np.interp(np.linspace(0, len(path) - 1, len(pts)), range(len(path)), [p[3] for p in path])
    ball(path[0][:3], path[0][3], m['tails'][k])
    return pipe([tuple(p) for p in pts], 1.0, m['tails'][k], list(rr))


TAIL = ((15, 37), (33, 45), (42, 63))


def tail(m, i):
    if i == 0:
        lick(m, [(12, 34, -6, 6.6), (22, 36, -6, 7.6), (32, 43, -6, 6.6), (38, 52, -5, 3.4), (39, 60, -4, 0.2)], 0)
        lick(m, [(13, 39, -4, 5), (23, 42, -3, 5.4), (31, 50, -3, 3.6), (33, 60, -3, 0.2)], 1)
        lick(m, [(14, 30, -3, 4), (26, 31, -2, 4.6), (37, 37, -2, 3.4), (45, 46, -2, 0.2)], 2)
        lick(m, [(16, 36.4, 1.5, 1.2), (24, 38, 2.4, 1.7), (31.5, 44.6, 2.2, 1.2), (35, 52, 0, 0.1)], 3)
    elif i == 1:
        lick(m, [(33, 45, -8, 6.0), (39, 53, -8, 6.6), (43, 64, -8, 5.2), (43, 75, -7, 2.4), (40, 82, -6, 0.2)], 1)
        lick(m, [(30, 48, -10, 4.8), (34, 58, -10, 5.2), (35, 70, -10, 3.2), (32, 79, -10, 0.2)], 0)
        lick(m, [(37, 45, -6, 4), (45, 55, -5, 4.4), (49, 67, -5, 2.6), (49, 77, -5, 0.2)], 2)
        lick(m, [(36, 48, -1, 1.0), (41.4, 58, -1.4, 1.6), (43, 69, -3, 1.0), (42, 77, -4, 0.1)], 3)
    else:
        lick(m, [(42, 62, -12, 5.0), (45, 72, -12, 5.0), (43.5, 83, -12, 3.6), (38, 91, -11, 1.8), (31, 95, -10, 0.2)], 0)
        lick(m, [(39, 64, -14, 4), (40, 74, -14, 4), (37, 83, -14, 2.4), (31, 88, -14, 0.2)], 2)
        lick(m, [(45, 63, -10, 3.4), (49, 73, -10, 3.4), (48.5, 84, -10, 2.2), (45, 94, -10, 0.2)], 1)
        twinkle(36.6, 97.5, 0, 2.4, m['star'], 10)
        twinkle(47.6, 90, 0, 1.5, m['ember'], 30)


# ---------------------------------------------------------------- paws

PAW = (33.5, 25.5)
FOOT = (20.5, 6.8)


def paw_back(m, x, y, k=1.0):
    """The back of a paw: a pebble with four toes at its lower edge and a cuff of crust."""
    toes = [(x + (i - 1.5) * 4.5 * k, y - (4.9 - 0.7 * abs(i - 1.5)) * k, 8 * k, 3.15 * k, 3.9 * k, 4.4 * k) for i in range(4)]
    blob([(x, y + 1.2 * k, 0, 9.6 * k, 7.6 * k, 7.6 * k), (x, y - 2.5 * k, 3 * k, 9.2 * k, 5.4 * k, 6.5 * k)], m['pale'], smooth=6)
    for t in toes:
        blob([t], m['muzzle'], voxel=0.4, smooth=4)
        ball((t[0], t[1] - 2.9 * k, t[2] + 3.2 * k), 1.0 * k, m['nose'], (1, 1.1, 0.8), seg=16)
    lath = rounded([(-4.4, -2.4), (4.4, -2.4), (5.4, 2.4), (-5.4, 2.4)], 1.4)
    slab([(a * k, b * k) for a, b in inset(lath, -0.8)], (x, y + 3.4 * k, 7.0 * k), 1.0, m['rim'], bevel=0.4, pitch=-22)
    slab([(a * k, b * k) for a, b in lath], (x, y + 3.4 * k, 7.8 * k), 1.2, m['inlay'], bevel=0.4, pitch=-22)


def paw_front(m, x, y, k=1.0):
    """The inside: four toe pads and one big one, soft glass with stars in it. Toes up."""
    blob([(x, y, 0, 9.6 * k, 8.4 * k, 6.4 * k), (x, y + 2 * k, 1, 9.4 * k, 6 * k, 5.6 * k)], m['pale'], smooth=6, voxel=0.5 * max(1, k * 0.6))
    for i in range(4):
        a = math.radians((-46, -16, 16, 46)[i])
        tx, ty = x + math.sin(a) * 9.6 * k, y + (math.cos(a) * 10.2 - 0.6) * k
        blob([(tx, ty, 2 * k, 3.7 * k, 4.3 * k, 4.2 * k)], m['muzzle'], voxel=0.4 * max(1, k * 0.6), smooth=4)
        ball((tx + math.sin(a) * 0.3 * k, ty + 0.3 * k, 5.0 * k), 2.1 * k, m['pad'], (1, 1.15, 0.65))
    blob([(x, y + 1.0 * k, 5.4 * k, 4.4 * k, 3.4 * k, 2.4 * k), (x - 3.2 * k, y - 1.6 * k, 5.2 * k, 3.0 * k, 2.8 * k, 2.2 * k), (x + 3.2 * k, y - 1.6 * k, 5.2 * k, 3.0 * k, 2.8 * k, 2.2 * k)],
         m['pad'], voxel=0.35 * max(1, k * 0.6), smooth=6)


def blow(m):
    """The paw straight at the player: a boop from something that weighs as much as a hill."""
    x, y, k = 0, 41, 2.45
    paw_front(m, x, y, k)
    turned((x, y - 2, -14), [(17, 0), (21, 2), (22.6, 7), (21, 11), (17, 11)], m['crust'], seg=40)
    ring((x, y - 2, -5), 21.6, 1.5, m['rim'])
    for i, (a, b, r) in enumerate(((-15, 4, 1.2), (15.4, -5, 1.4), (-13, -12, 0.9), (12, 10, 0.9))):
        twinkle(x + a, y + b, 15 - 0.02 * a * a, r, m['star'], i * 20)


# ---------------------------------------------------------------- targets, what he throws, loose bits, the break

def core(m, state):
    """A gold crystal in a brass claw, as on every Titan: gold belongs to it alone."""
    x, y = 0, 45
    brass, bright = T.brass(), B.cut('m-bright', '#F6EBDC', '#FFFFFF', '#C9A98C', rough=0.24, coat=0.7, metal=0.1, mottle=0.35)
    turned((x, y, 0), [(8.4, 0), (8.6, 2), (7.6, 3.4), (6.4, 3.2), (6.0, 1.8), (0.01, 1.6)], brass)
    for i in range(6):
        a = math.tau * (i + 0.5) / 6
        ball((x + 7.6 * math.cos(a), y + 7.6 * math.sin(a), 3.2), 1.0, bright, seg=16)
    gold, pale = T.gem('#FFB81E', 0.2), T.gem('#FFE27A', 0.7)
    if state == 'open':
        slab(T.ngon(24, 5.9), (x, y, 2.4), 0.4, T.glow('#FFE9A0', 1.6), bevel=0)
        for i in range(6):
            a = math.tau * i / 6
            spike((x + 4.6 * math.cos(a), y + 4.6 * math.sin(a), 2), (math.cos(a), math.sin(a), 0.7), 1.5, 5, gold if i % 2 else pale, spin=i)
        halo(x, y, 9, '#FFE27A', 0.8)
        return
    bm = bmesh.new()
    row = lambda r, z, off: [bm.verts.new((math.cos(math.tau * (i + off) / 8) * r * U, math.sin(math.tau * (i + off) / 8) * r * U, z * U)) for i in range(8)]
    a, b, c = row(6.3, 0, 0), row(5.3, 2.7, 0.5), row(3.15, 4.4, 0)
    for i in range(8):
        j = (i + 1) % 8
        for f in ((a[i], a[j], b[i]), (a[j], b[j], b[i]), (b[i], c[j], c[i]), (b[i], b[j], c[j])):
            bm.faces.new(f)
    bm.faces.new(c)
    stand(B.add(bm, gold), x, y, 3)
    if state == 'cracked':
        for pts in (((-4.5, 3), (-1.8, 1.4), (-0.6, 2.2), (0.8, -0.4), (3.2, -1), (4.6, -3.4)), ((0.8, -0.4), (-0.4, -2.4), (0.3, -4.6)), ((-0.6, 2.2), (0.6, 4.8))):
            pipe([(x + a, y + b, 7.7 - 0.05 * (a * a + b * b)) for a, b in pts], 0.55, m['deep'])
            pipe([(x + a, y + b, 8.2 - 0.05 * (a * a + b * b)) for a, b in pts], 0.24, T.glow('#FFFBE8', 2.4))
    halo(x, y, 9, '#FFB62E', 0.35)


def chunk(m, turn, hot=False):
    """A piece of himself, as he throws it. Eight pictures make one turn; the cut face comes round once."""
    before = set(bpy.context.scene.objects)
    c = (0, 45, 0)
    lump(c, (7.2, 6.3, 6.4), m['hot' if hot else 'chunk'], points=(((1, 0.5, 0.2), 1.2, 6), ((-0.8, -0.7, 0.3), 1.2, 6), ((-0.4, 0.8, -0.6), 1.0, 6)),
         dents=(30, 0.5, 1.0), pits=(), wob=0.1, seed=12, sub=5)
    ax = Vector((0.35, 0.2, 1)).normalized()
    turned(tuple(Vector(c) + ax * 5.0), [(5.0, 0), (5.1, 0.9), (4.5, 1.4), (0.01, 1.45)], m['bright-rim'], tuple(ax), seg=7)
    turned(tuple(Vector(c) + ax * 5.7), [(3.7, 0), (3.7, 0.9), (3.4, 1.2), (0.01, 1.25)], m['face'], tuple(ax), seg=7)
    turned((-4.2, 47, -4.4), [(3.0, 0), (3.0, 1.0), (0.01, 1.2)], m['face'], (-0.7, 0.35, -0.7), seg=6)
    if not hot:
        for v in ((-0.8, 0.1, 0.6), (0.2, -0.9, 0.5), (0.9, -0.2, -0.4), (-0.2, 0.3, -1)):
            u = Vector(v).normalized() * 6.5
            ball((u.x, 45 + u.y, u.z), 0.55, m['star'], seg=12)
        halo(3.5, 48, 7, AMBER, 0.3)
    else:
        halo(0, 45, 9, '#F08A24', 0.5)
    pivot = R.face(0, 45, 0)
    spin = pivot @ Matrix.Rotation(turn, 4, Vector((0.25, 1, 0)).normalized()) @ pivot.inverted()
    bpy.context.view_layer.update()
    for o in bpy.context.scene.objects:
        if o not in before:
            o.matrix_world = spin @ o.matrix_world


def heart(m):
    """Behind the locket: the crystal of the place, and round it the light of a small galaxy."""
    arms(0, 45, -4, 16, 3.6, 3, 1.3, 0.5, 3)
    spike((0, 34, 0), (0, 1, 0.1), 4.9, 22, T.gem('#35C8E8', 0.35), spin=0.3)
    spike((0, 35.4, -1), (-0.34, 1, 0.1), 3.4, 15, T.gem('#1E9CC4', 0.3), spin=0.9)
    spike((0, 35.4, -1), (0.36, 1, 0.1), 3.4, 14, T.gem('#8FE8F6', 0.3), spin=1.4)
    for i in range(6):
        stone(870 + i, (-6 + 2.4 * i, 34.4, 3 + i % 2), (2.2, 1.7, 2.2), m['iron'], n=16, bevel=0.4)
    halo(0, 45, 14, '#8FE8FF', 0.4)


# ---------------------------------------------------------------- everything, by name

# four paws, one picture; the right paws' cells point to the left ones in meteor.ts
SAME = {'handR': dict(of='fistL', at=PAW, parent=None, z=62), 'footL': dict(of='fistL', at=(-FOOT[0], FOOT[1]), parent=None, z=32),
        'footR': dict(of='fistL', at=FOOT, parent=None, z=33),
        # the piece he brings back: it waits behind his head until his habit lays it on the floor
        'handBall': dict(of='chunk1', at=(0, 62), parent='head', z=45)}
CRACKS = {'plate%d' % i: 'crack%d' % i for i in range(1, 7)}
SLOTS = {'eyes': 'eyesOpen', 'mouth': 'mouthShut', 'handL': 'fistL'}


def build():
    R.begin(bounce='#0E3A4A', key=1.0, rim=0.3)
    m = stuff()
    _skins.clear()
    with part('body', (0, 16), None, 20):
        body(m)
    with part('door', (LOCKET[0] - 9.3, LOCKET[1]), 'body', 24):
        door(m)
    for n, s in ((1, -1), (2, 1)):
        with part('plate%d' % n, (s * 18, 33), 'body', 26):
            plate(m, BREAST, s, 'body')
    for n, s in ((3, -1), (4, 1)):
        with part('plate%d' % n, (s * 28, 18.5), 'body', 28):
            haunch(m, s)
    with part('head', NECK, 'body', 50):
        head(m)
    for n, s in ((5, -1), (6, 1)):
        with part('plate%d' % n, (s * 14, 81), 'head', 52):
            plate(m, BROW, s, 'head', 0.6)
    with part('loose1', (-16, 76), 'head', 47, soft=True):
        ear(m, -1)
    with part('loose2', (16, 76), 'head', 47, soft=True):
        ear(m, 1)
    for i in range(3):
        with part('loose%d' % (3 + i), TAIL[i], ('body', 'loose3', 'loose4')[i], 12 - i, line=3, soft=True):
            tail(m, i)
    with part('pupils', (0, EYE[1]), 'head', 53, line=0):
        pupils(m)
    for mood in ('open', 'half', 'angry', 'hurt', 'dizzy', 'shut', 'sly'):
        with part('eyes' + mood.capitalize(), (0, EYE[1]), 'head', 54, cell='eyes', line=2):
            lids(m, mood)
    for mood in ('shut', 'talk', 'roar', 'o', 'ball'):
        with part('mouth' + mood.capitalize(), LIPS, 'head', 55, cell='mouth', line=0 if mood == 'shut' else 2):
            mouth(m, mood)
    with part('loose6', (1.6, 41.8), 'head', 56, line=3):
        tongue(m)
    with part('fistL', (-PAW[0], PAW[1]), None, 62, cell='handL', soft=True):
        paw_back(m, -PAW[0], PAW[1])
    with part('palmL', (-PAW[0], PAW[1]), None, 62, cell='handL', soft=True):  # not 'handL': pack keeps no cell with the name of its slot
        paw_front(m, -PAW[0], PAW[1])
    with part('blow', (0, 45), None, 90, soft=True):
        blow(m)
    for state in ('Whole', 'Cracked', 'Open'):
        with part('core' + state, (0, 45), None, 95, cell='core', line=3):
            core(m, state.lower())
    for i in range(8):
        with part('chunk%d' % (i + 1), (0, 45), None, 92, cell='prop', soft=True, line=3):
            chunk(m, math.tau * i / 8)
    with part('chunkHot', (0, 45), None, 92, cell='prop', soft=True, line=3):
        chunk(m, 0.4, True)
    with part('heart', (0, 45), None, 92, cell='prop'):
        heart(m)
    with part('spark', (0, 45), None, 92, cell='prop', line=0):
        twinkle(0, 45, 0, 2.6, m['star'])
        halo(0, 45, 3.4, '#8FE8FF', 0.7)


# ---------------------------------------------------------------- the arena: his crater at night

def land(f, x0, x1, y0, y1, mat, nx=220, ny=200):
    """Ground as a height f(x, back) in units over the floor he stands on; `back` runs away from the player."""
    xs, ys = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(y0, y1, ny))
    h = f(xs, ys)
    o = np.array(P(0, R.FLOOR, 0))
    co = o + np.stack([xs, ys, h], axis=2).reshape(-1, 3) * U
    k = np.arange(nx * ny).reshape(ny, nx)
    quads = np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[1:, :-1]], axis=2).reshape(-1, 4)
    mesh = bpy.data.meshes.new('land')
    mesh.from_pydata(co.tolist(), [], quads.tolist())
    mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    mesh.materials.append(mat)
    ob = bpy.data.objects.new('land', mesh)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def waves(seed, wide, n=14):
    rng = np.random.default_rng(seed)
    rows = [(rng.normal(size=2) / wide * 2.4, rng.uniform(0, 6.3)) for _ in range(n)]
    return lambda x, y: sum(np.sin(x * w[0] + y * w[1] + p) for w, p in rows) / math.sqrt(n)


def rgba(rgb, a, path, **kw):
    Image.fromarray(np.dstack([rgb, a * 255]).round().clip(0, 255).astype(np.uint8), 'RGBA').save(path, 'WEBP', method=6, **kw)
    print(path, os.path.getsize(path))


def plain(x, y, low=waves(3, 60), fine=waves(4, 14)):
    """The plain he fell on: hills at the edges, and the furrow he drew from the horizon to here."""
    t = (y - 40) / 180
    q = (x - (-6 + 30 * t + 6 * np.sin(t * 3))) / (13 - 7 * t)
    furrow = -9 * np.exp(-(q ** 4)) + 5.5 * np.exp(-((np.abs(q) - 1.35) / 0.3) ** 2) * (1 + 0.25 * fine(x * 2, y))
    hills = (34 * np.clip(np.abs(x) / 50 - 0.32, 0, 1) ** 1.3 * np.clip((y - 90) / 90, 0, 1) * (1 + 0.35 * low(x, y))
             + 3 * np.clip((y - 170) / 40, 0, 1) * (1 + low(x * 2, y)))
    return low(x, y) * 0.8 + fine(x, y) * 0.35 + hills + furrow * np.clip((214 - y) / 30, 0, 1)


def dawn():
    """The last phase: one warm line along the edge of the world. Light only, to be laid over with 'lighter'."""
    w, h = 384, 672
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = (xx / w - 0.5) * 100, (1 - yy / h) * 175
    gx, gy = np.meshgrid(x[0], np.linspace(20, 232, 260))
    tilt = math.radians(10)
    ridge = (R.FLOOR + gy * math.sin(tilt) + plain(gx, gy) * math.cos(tilt)).max(axis=0)[None, :]
    line = np.exp(-((y - ridge) / 1.0) ** 2) * 0.8
    sky = np.where(y > ridge, np.exp(-(y - ridge) / 10), np.exp(-(ridge - y) / 1.6)) * 0.42
    a = np.clip((line + sky) * (0.5 + 0.5 * np.exp(-((x - 14) / 34) ** 2)), 0, 0.85)
    rgba(np.stack([np.full_like(a, 238), 122 + 50 * a, 52 + 40 * a], axis=2), a, os.path.join(R.SHEETS, 'meteor_glow.webp'), quality=80)


def shadows():
    """All eight on the horizon, for the last picture after the last fight. The outlines come from what each Titan looks
    like in the game now; run it again when one of them has a new body."""
    img = Image.new('L', (1024, 160), 0)
    order = (3, 5, 1, 7, 8, 6, 2, 4)
    tall = {1: 104, 2: 96, 3: 118, 4: 100, 5: 128, 6: 122, 7: 124, 8: 116}
    ids = {1: 'pebble', 2: 'basalt', 3: 'sandstone', 4: 'amethyst', 5: 'frost', 6: 'magma', 7: 'royal', 8: 'meteor'}
    for i, tier in enumerate(order):
        sheet = os.path.join(rig.ASSETS, 'titan', ids[tier] + '_rig.webp')
        try:
            pic = R.draw(R.body_of(ids[tier]), Image.open(sheet).convert('RGBA'), 'idleB' if tier == 8 else 'idleA', 4)
        except (OSError, SystemExit):
            pic = Image.open(os.path.join(rig.ASSETS, 'titan', '%d.webp' % tier)).convert('RGBA')
        a = pic.getchannel('A').point(lambda v: 255 if v > 90 else 0)
        a = a.crop(a.getbbox())
        k = min(tall[tier] / a.height, 132 / a.width)
        a = a.resize((round(a.width * k), round(a.height * k)), Image.LANCZOS)
        x = round(64 + 128 * i - a.width / 2)
        img.paste(255, (x, 148 - a.height), a)
    a = np.asarray(img).astype(np.float32) / 255
    yy, xx = np.mgrid[0:160, 0:1024].astype(np.float32)
    ground = 143 + 3 * np.sin(xx / 70) + 1.6 * np.sin(xx / 23 + 1)
    a = np.maximum(a, np.clip(yy - ground, 0, 1))
    # a thread of dawn on every upper edge, dark blue-green below
    lit = np.clip(a - np.roll(a, 3, axis=0), 0, 1) * a
    lit[:3] = 0
    rgb = np.array([10, 30, 40], np.float32) + lit[..., None] * np.array([190, 100, 40], np.float32)
    rgba(rgb, a * np.clip((160 - yy) / 8, 0, 1), os.path.join(R.SHEETS, 'meteor_shadows.webp'), quality=84, alpha_quality=80)


def arena(name, k):
    if name == 'glow':
        return dawn()
    if name == 'shadows':
        return shadows()
    R.begin(bounce='#0C3440', key=0.5, rim=0.35)
    m = stuff()
    dull = dict(rough=0.6, coat=0.12, mottle=0.55, scale=0.7, worn=0.45)
    m['far'] = B.cut('far', '#1C4652', '#3F7C88', '#0E2832', **dull)
    m['sand'] = B.cut('sand', '#235662', '#5B9CA6', '#113440', **dull)
    m['near'] = B.cut('near', '#1B3440', '#5D8A98', '#0A1A22', **dull)
    glass = B.cut('glass', '#0F3A4C', '#58B4C8', '#071C28', rough=0.15, coat=0.9, mottle=0.5, scale=1.0, worn=0.9)
    rnd = random.Random({'back': 21, 'mid': 22, 'front': 24}[name])
    if name == 'back':
        # the plain he fell on, the ring of hills behind it, and the furrow he drew from the horizon to here
        land(plain, -90, 90, 20, 232, m['far'], 300, 320)
        for i in range(9):  # what is still warm in it
            t = 0.1 + i * 0.1
            x, y = -6 + 30 * t + 6 * math.sin(t * 3), 40 + 180 * t
            py = R.FLOOR + y * math.sin(math.radians(10)) - 4
            if i < 6:
                ball((x + rnd.uniform(-4, 4), py + rnd.uniform(-1, 1), -y * 0.98 + 14), 0.8 - 0.1 * i, T.glow('#C8701E', 0.7), (1.6 + i % 3, 0.4, 1), seg=12)
            halo(x, py + 2, 9 - 0.6 * i, AMBER, 0.16)
        # the observatory on its hill, dark tonight
        for s, x, r in ((-1, -36, 5.4), (-1, -27.5, 2.6)):
            y = 91 if r > 4 else 85.5
            turned((x, y, -170), [(r * 0.92, -9), (r * 0.92, 0), (r * 1.08, 0.2), (r * 1.08, 1)] + [(r * math.cos(a), 1 + r * math.sin(a)) for a in np.linspace(0, 1.56, 9)], m['far'], (0, 1, 0.17))
        slab([(-0.5, 0), (0.5, 0), (0.5, 4.6), (-0.5, 4.6)], (-34.6, 92.2, -160), 0.4, T.glow('#E8B060', 0.8), bevel=0.05, turn=-14)
        # stars: many at the edges, few where he stands
        for i in range(120):
            x, y = rnd.uniform(-50, 50), rnd.uniform(78, 175)
            if abs(x) < 30 and y < 140 and rnd.random() < 0.85:
                continue
            ball((x, y, -260), rnd.choice((0.22, 0.28, 0.4)), T.glow('#CFF2FF' if i % 5 else '#FFE2B0', rnd.choice((0.6, 0.9, 1.3))), seg=8)
        for x, y, r in ((-39, 152, 2.2), (34, 163, 2.6), (43, 128, 1.7), (-22, 168, 1.5)):
            twinkle(x, y, -258, r, T.glow('#D8F8FF', 1.0))
        halo(-40, 140, 34, '#1F7F94', 0.26)
        halo(44, 118, 30, '#1F7F94', 0.24)
        halo(8, 76, 30, '#2A8FA0', 0.2)
        R.layer('meteor', 'back', k, soft=0.9, budget=44_000, room=('#061A28', '#0C303E', '#155060', '#0E3440', '#0A2630'))
    elif name == 'mid':
        # the crater's floor, melted once, with his paw prints all round; splinters of its glassy rim on both sides
        low, fine = waves(7, 34), waves(8, 7)
        prints = [(rnd.uniform(-46, 46), rnd.uniform(-46, 40), rnd.uniform(4.4, 6), rnd.uniform(-0.6, 0.6)) for _ in range(26)]
        prints = [p for i, p in enumerate(prints) if all(math.hypot(p[0] - q[0], (p[1] - q[1]) * 0.4) > 12 for q in prints[:i])]

        def floor(x, y):
            h = low(x, y) * 0.5 + fine(x, y) * 0.16
            r = np.hypot(x / 60, (y + 6) / 74)
            h += 5.5 * np.exp(-((r - 1.0) / 0.07) ** 2) + np.clip(r - 1.02, 0, 1) * -30 * (y < -20)
            h += 1.0 * np.exp(-((r - 0.62) / 0.03) ** 2)
            for px, py, pr, a in prints:
                u, v = (x - px) * math.cos(a) + (y - py) * 0.36 * math.sin(a), -(x - px) * math.sin(a) + (y - py) * 0.36 * math.cos(a)
                for cx, cy, cr in ((0, 0, 1), (-1.15, 1.05, 0.42), (-0.42, 1.5, 0.45), (0.42, 1.5, 0.45), (1.15, 1.05, 0.42)):
                    t = np.hypot(u - cx * pr * 0.62, v - cy * pr * 0.62) / (cr * pr * 0.62)
                    h = h - 3.0 * np.clip(1 - t ** 3, 0, 1) + 0.7 * np.exp(-((t - 1.15) / 0.16) ** 2)
            return h
        land(floor, -80, 80, -200, 78, m['sand'], 360, 420)
        for s in (-1, 1):
            for i, (x, y, h, r, lean) in enumerate(((47, 42, 34, 6.4, 0.24), (39.5, 40, 22, 4.8, 0.34), (52, 38, 24, 6, 0.5), (34, 38.5, 11, 3.2, 0.5), (45, 33, 15, 4.4, 0.55), (50, 28, 11, 4, 0.7))):
                spike((s * x, y - 3, 12 - i * -6), (s * lean, 1, 0.12), r, h + rnd.uniform(-2, 2), glass, sides=5, spin=i * 0.7 + s, shoulder=0.72)
            B.lamp(P(s * 40, 44, 46), (0.45, 0.85, 1), 9, 0.4)
            halo(s * 46, 50, 16, '#2A9FB4', 0.2)
        R.layer('meteor', 'mid', k, budget=52_000, stand_on=True)
    else:
        # what the astronomers left behind when he came down: a telescope on its side, a sphere of brass rings
        brass = B.cut('old-brass', '#A8702A', '#F0C478', '#5E380E', rough=0.28, coat=0.5, metal=0.8, mottle=0.5, scale=1.2, worn=0.7)
        wood = B.cut('old-wood', '#7A4424', '#C98A50', '#3E2010', rough=0.42, coat=0.4, mottle=0.5, worn=0.5)
        a = Vector((0.86, 0.46, 0.3)).normalized()
        c = Vector((-46, 9, 24))
        turned(tuple(c), [(5.0, 0), (5.2, 0.6), (5.2, 9), (4.6, 9.4), (4.6, 13), (5.8, 13.4), (5.8, 23), (6.6, 23.4), (6.8, 27), (6.0, 27.4), (5.4, 27), (5.2, 25)], brass, tuple(a), seg=48)
        for h, r in ((9.2, 5.2), (13.2, 5.9), (23.2, 6.5)):
            ring(tuple(c + a * h), r, 0.6, m['crust'], tuple(a))
        turned(tuple(c + a * 25.4), [(5.2, 0), (4.0, 0.7), (2, 1.1), (0.01, 1.2)], m['night'], tuple(a), seg=40)
        for x, y, lx, ly in ((-31, 13, 0.75, -0.85), (-34, 12, -0.1, -1), (-40, 10, -0.7, -0.7)):
            pipe([(x, y, 16), (x + lx * 15, y + ly * 15, 14)], 1.15, wood)
        c = (36, 12, 18)
        ring(c, 11, 0.8, brass, (0.25, 0.2, 1))
        ring(c, 10.4, 0.7, brass, (0.9, 0.3, 0.45))
        ring(c, 10.4, 0.7, brass, (-0.2, 0.95, 0.4))
        pipe([(c[0] - 11, c[1] - 6.4, c[2]), (c[0] + 11.6, c[1] + 7, c[2])], 0.5, brass)
        ball(c, 4.0, m['night'])
        ring(c, 6.4, 0.35, brass, (0.3, 0.8, 0.5))
        for s in (-1, 1):
            for i, (x, y, r) in enumerate(((53, 6, 11), (43, -3, 8), (55, 24, 6), (31, -4, 6), (22, -5, 4.4))):
                o = stone(400 + i + 20 * (s > 0), (s * x, y, 2 + i), (r, r * 0.8, r * 0.9), m['near'], n=30, square=0.85, bevel=1.0)
                del o
            for i in range(4):
                spike((s * (24 + i * 7 + rnd.uniform(-2, 2)), -1, 20 + i), (s * rnd.uniform(-0.2, 0.6), 1, 0.2), rnd.uniform(1.2, 2.4), rnd.uniform(4, 9), glass, sides=5, spin=i)
            B.lamp(P(s * 30, 14, 48), (0.55, 0.9, 1), 8, 0.4)
        R.layer('meteor', 'front', k, budget=44_000)


# ---------------------------------------------------------------- the trophy: a bust of bronze on a stone

def trophy(size=192):
    """His head in bronze, only the eyes and the points still ice and amber."""
    R.begin(bounce='#6B3A1E', key=1.0, rim=0.5)
    m = stuff()
    _skins.clear()
    bronze = dict(rough=0.3, coat=0.4, metal=0.85, mottle=0.5, scale=1.4, worn=0.9)
    m['head'] = m['ear'] = m['iron'] = B.cut('bronze', '#9A5E2A', '#F2C080', '#4A2610', **bronze)
    m['pale'] = m['muzzle'] = m['face'] = B.cut('bronze-pale', '#C98E4C', '#FFE0AC', '#7A4A20', **bronze)
    m['crust'] = B.cut('bronze-dark', '#5C341A', '#C88A4A', '#2C160A', **bronze)
    m['rim'] = B.cut('bronze-rim', '#E0A24E', '#FFE6B0', '#8E5A22', **bronze)
    keep = set(bpy.context.scene.objects)
    head(m)
    pupils(m)
    lids(m, 'open')
    mouth(m, 'shut')
    tongue(m)
    ear(m, -1)
    ear(m, 1)
    for s in (-1, 1):
        plate(m, BROW, s, 'head', 0.6)
    T._glows.clear()
    grey = B.cut('plinth', '#8D8478', '#DCD2C2', '#575046', rough=0.55, coat=0.15, mottle=0.5, scale=1.6, worn=0.6)
    turned((0, 17, 0), [(25, 0), (26, 1.4), (26, 7), (24.6, 8.4), (20.6, 9.4), (19.4, 12), (19, 19), (20.4, 21), (20.4, 23.4), (19, 24.4), (0.01, 24.6)], grey, (0, 1, 0.0), seg=72)
    ring((0, 27.2, 0), 21.4, 1.1, m['rim'], (0, 1, 0.0))
    twinkle(0, 22, 27.2, 3.2, m['rim'])
    objs = [o for o in bpy.context.scene.objects if o not in keep]
    R.PARTS['trophy'] = dict(name='trophy', joint=(0, 0), parent=None, z=0, cell=None, objs=objs, soft=False, line=0, glows=[])
    img, _ = R.shoot('trophy', 0.6, 40)
    img = img.crop(img.getbbox())
    # margins: 5.5 % on every side and 8 % below; the ink line as on the other trophies
    k = min(size * 0.88 / img.width, size * 0.855 / img.height)
    img = img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(img, ((size - img.width) // 2, round(size * 0.92) - img.height))
    from PIL import ImageFilter
    ink = Image.new('RGBA', out.size, (*rig.INK, 0))
    ink.putalpha(out.getchannel('A').filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(0.7)))
    ink.alpha_composite(out)
    path = os.path.join(R.SHEETS, 'trophy-8.webp')
    ink.save(path, 'WEBP', quality=88, method=6)
    print(path, os.path.getsize(path), ink.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox())


def cold_crack(img, seed, u=1.0, crack=R.crack, **kw):
    """The Furnace's cracks with red and blue changed places: ice light in them instead of fire."""
    flip = lambda i: Image.merge('RGBA', [i.split()[k] for k in (2, 1, 0, 3)])  # noqa: E731
    return flip(crack(flip(img), seed, u, hot='#FFE88F', **kw))


R.crack = cold_crack

if __name__ == '__main__':
    if sys.argv[1:2] == ['arena']:
        arena(sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 1.0)
        sys.exit()
    if sys.argv[1:2] == ['trophy']:
        trophy()
        sys.exit()
    R.main('meteor', build, SLOTS, CRACKS, SAME)
