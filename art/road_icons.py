"""The prizes that stand on the stops of the Journey, and the bases under them.

    python art/road_icons.py                      # everything -> src/assets/land/road_*.webp, base_*.webp
    python art/road_icons.py coins base_stone     # only these
    python art/road_icons.py 1_life1 3_life2       # small things that move over the lands, 160 px
    options: --quick (half the size, few samples), --out DIR

All pictures share one camera, so any prize fits any base. In every prize the point on the ground under
its middle is at (50 %, 71 %) of the picture; in every base the middle of the empty top is at (50 %, 40 %).
Lay one point on the other.
"""
import io
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402,I001
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from PIL import Image, ImageDraw, ImageFilter  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
from hammers_lib import U, V, ball, box, cyl, extrude, gear, group, jewel, lathe, metal, smooth_lathe, torus, tube  # noqa: E402

TAU = math.tau
TILT = 35.0
SIN, COS = math.sin(math.radians(TILT)), math.cos(math.radians(TILT))
FOOT, TOP = 0.71, 0.40
MARGIN, BELOW = 0.055, 0.08
THREADS = int(os.environ.get('ART_THREADS', '2'))
PRIZES, BASES, LIFE = {}, {}, {}


def prize(fn):
    PRIZES[fn.__name__] = fn
    return fn


def base(size):
    """size = width of the finished picture in px (three times its size on the road)."""
    def keep(fn):
        BASES[fn.__name__] = (fn, size)
        return fn
    return keep


def life(land, which):
    def keep(fn):
        LIFE[f'{land}_life{which}'] = fn
        return fn
    return keep


# ---------------------------------------------------------------- materials
class M:
    """Made anew for every scene, on first use."""

    MAKE = dict(
        gold=lambda: metal('#FFC02E', 0.2, coat=0.4), coinface=lambda: metal('#F09A18', 0.26, 'hammered', 0.15), pale=lambda: metal('#FFE28A', 0.14, coat=0.5),
        deep=lambda: metal('#C07A12', 0.34, 'hammered', 0.35), iron=lambda: metal('#5E6478', 0.36, 'hammered', 0.25),
        steel=lambda: metal('#AEB9C8', 0.24),
        wood=lambda: L.wood('#6A3518', '#B06A32', 'x', 0.7), woodz=lambda: L.wood('#6A3518', '#B06A32', 'z', 0.7),
        woody=lambda: L.wood('#6A3518', '#B06A32', 'y', 0.7),
        walnut=lambda: L.wood('#43200F', '#84471F', 'x', 0.7), walnutz=lambda: L.wood('#43200F', '#84471F', 'z', 0.7),
        walnuty=lambda: L.wood('#43200F', '#84471F', 'y', 0.7), night=lambda: rig.material('night', '#0B5A56', rough=0.7),
        leather=lambda: L.leather('#A85E2C'), hide=lambda: L.leather('#7A3F1E'),
        ruby=lambda: rig.material('velvet', '#B01838', rough=0.6, coat=0.1), felt=lambda: rig.material('felt', '#12857D', rough=0.65),
        dark=lambda: rig.material('dark', '#2A1710', rough=0.7), teal=lambda: rich('#04AC94'),
        cyan=lambda: rich('#0098DE'), garnet=lambda: rig.gem('garnet', '#D81848', 0.25),
        sapphire=lambda: rig.gem('sapphire', '#2A74F0', 0.2), amber=lambda: rig.gem('amber', '#FF9E1C', 0.25),
        emerald=lambda: rich('#10B85A', 0.2), ember=lambda: L.enamel('#F5761F', 0.16, 0.25),
        silk=lambda: rig.material('silk', '#1F9E94', rough=0.34, metal=0.25, coat=0.2),
        ribbon=lambda: rig.material('ribbon', '#D42A44', rough=0.4, metal=0.1, coat=0.3),
        hemp=lambda: L.bumped(rig.material('hemp', '#D8AE66', rough=0.75), 'brushed', 0.3),
        straw=lambda: rig.material('straw', '#E2B45C', rough=0.7), twig=lambda: rig.material('twig', '#9A6430', rough=0.75),
        flame=lambda: L.ember_glow('#FFD84A', '#FF6A08', 1.15), stone=lambda: stone('#A08E7E', '#BCAA98'),
        slate=lambda: stone('#6B5E5A', '#A09088'), marble=lambda: stone('#D8C8A8', '#F6EAD0', 0.3))

    def __init__(self):
        self.have = {}

    def __getattr__(self, k):
        if k not in self.have:
            self.have[k] = self.MAKE[k]()
        return self.have[k]


def rich(color, glow=0.24):
    """A gem that keeps its own colour under the bright sky."""
    return rig.material('rich', color, metal=0.12, rough=0.1, coat=0.35, emit=color, emit_strength=glow)


def stone(a, b, rough=0.62):
    return L.mottled(rig.material('stone', a, rough=rough, coat=0.1), a, b, scale=1.1, lo=0.42, hi=0.58)


def glass():
    """Clear glass that keeps its highlights and its edge, and lets the road show through."""
    m = bpy.data.materials.new('glass')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    out = next(x for x in n if x.type == 'OUTPUT_MATERIAL')
    clear, shine, mix, lw = (n.new(k) for k in ('ShaderNodeBsdfTransparent', 'ShaderNodeBsdfGlossy', 'ShaderNodeMixShader',
                                               'ShaderNodeLayerWeight'))
    shine.inputs['Roughness'].default_value = 0.05
    shine.inputs['Color'].default_value = rig.linear('#D6F4F6')
    lw.inputs['Blend'].default_value = 0.32
    scale = n.new('ShaderNodeMath')
    scale.operation = 'MULTIPLY_ADD'
    scale.inputs[1].default_value = 0.5
    scale.inputs[2].default_value = 0.06
    l.new(lw.outputs['Facing'], scale.inputs[0])
    l.new(scale.outputs[0], mix.inputs[0])
    l.new(clear.outputs[0], mix.inputs[1])
    l.new(shine.outputs[0], mix.inputs[2])
    l.new(mix.outputs[0], out.inputs['Surface'])
    return m


# ---------------------------------------------------------------- shared shapes
def coin(m, at, rot, r=17.0, gem=True, turn=0):
    """Thick brass gold, a milled edge, a cut gem in relief. Lies flat, face up, before rot."""
    pts = []
    for i in range(40):
        for f, k in ((0.0, 0.965), (0.5, 1.0)):
            a = (i + f) / 40 * TAU
            pts.append((r * k * math.cos(a), r * k * math.sin(a)))
    parts = [extrude(pts, r * 0.27, m.gold, bevel=0.5, rot=(-90, 0, 0)),
             torus(r * 0.84, r * 0.085, m.pale, at=(0, 0, r * 0.14)), cyl(r * 0.77, 0.3, m.coinface, at=(0, 0, r * 0.135), bevel=0)]
    if gem:
        parts.append(jewel(r * 0.42, r * 0.52, m.pale, at=(0, 0, r * 0.12), rot=(-90, 0, turn), sides=8, height=0.4))
    g = group(parts)
    g.location, g.rotation_euler = V(*at), tuple(math.radians(a) for a in rot)
    return g


def brilliant(r, mat, at, rot=(0, 0, 0), n=8):
    """A round brilliant standing on its point, table up; at is the point."""
    white, lite, dark = L._tone(mat, 1.0, 0.45), L._tone(mat, 1.0, 0.16), L._tone(mat, 0.4)
    bm = bmesh.new()

    def ring(k, z, off, c=n):
        return [bm.verts.new(V(r * k * math.cos((i + off) / c * TAU), r * k * math.sin((i + off) / c * TAU), r * z)) for i in range(c)]

    table, star, girdle, low = ring(0.56, 1.28, 0), ring(0.8, 1.16, 0.5), ring(1.0, 0.9, 0), ring(0.55, 0.42, 0.5)
    tip = bm.verts.new((0, 0, 0))
    faces = [(bm.faces.new(table), 0)]
    for i in range(n):
        j = (i + 1) % n
        faces += [(bm.faces.new((table[j], table[i], star[i])), 1 + i % 2), (bm.faces.new((table[i], star[i - 1], girdle[i])), (i * 3) % 4),
                  (bm.faces.new((table[i], girdle[i], star[i])), (i * 3 + 2) % 4), (bm.faces.new((star[i], girdle[i], girdle[j])), 1 + (i + 1) % 3),
                  (bm.faces.new((girdle[i], low[i], girdle[j])), 2 + i % 2), (bm.faces.new((girdle[i], low[i - 1], low[i])), (i % 3) + 1),
                  (bm.faces.new((low[i - 1], tip, low[i])), 3 if i % 2 else 2)]
    for f, k in faces:
        f.material_index = k
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    o = L.mesh_obj('brilliant', bm, lite, False, 0.25, 1)
    for x in (white, mat, dark):
        o.data.materials.append(x)
    return L.place(o, at, rot)


def cushion(m_, w, d, h, at=(0, 0, 0), trim=None):
    """A plump square cushion with piping and corner tassels."""
    bm = bmesh.new()
    n = 40
    top, bot = [], []
    for i in range(n + 1):
        a, b = [], []
        for j in range(n + 1):
            u, v = i / n * 2 - 1, j / n * 2 - 1
            k = 1 - 0.1 * (1 - abs(u) ** 2) * abs(v) ** 6 - 0.1 * (1 - abs(v) ** 2) * abs(u) ** 6
            puff = ((1 - u ** 4) * (1 - v ** 4)) ** 0.5
            pts = V(u * w / 2 * k, v * d / 2 * k, 0)
            a.append(bm.verts.new(pts + V(0, 0, h * (0.5 + 0.5 * puff))))
            b.append(bm.verts.new(pts + V(0, 0, h * (0.5 - 0.5 * puff * 0.95))))
        top.append(a)
        bot.append(b)
    for i in range(n):
        for j in range(n):
            bm.faces.new((top[i][j], top[i + 1][j], top[i + 1][j + 1], top[i][j + 1]))
            bm.faces.new((bot[i][j], bot[i][j + 1], bot[i + 1][j + 1], bot[i + 1][j]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.0005)
    o = L.place(L.mesh_obj('cushion', bm, m_), at)
    if trim:
        pts = []
        for s in range(4):
            for t in range(8):
                u = t / 8 * 2 - 1
                x, y = ((u, -1), (1, u), (-u, 1), (-1, -u))[s]
                k = 1 - 0.1 * (1 - x * x) * abs(y) ** 6 - 0.1 * (1 - y * y) * abs(x) ** 6
                pts.append((at[0] + x * w / 2 * k, at[1] + y * d / 2 * k, at[2] + h * 0.5))
        tube(pts, 1.3, trim, closed=True)
        for x in (-1, 1):
            for y in (-1, 1):
                ball(3.2, trim, at=(at[0] + x * w / 2, at[1] + y * d / 2, at[2] + h * 0.5), detail=3)
    return o


def bow(m_, at, k=1.0, turn=0):
    parts = []
    for s in (-1, 1):
        parts.append(tube([(0, 0, 0), (s * 9, -2, 8), (s * 19, 0, 8), (s * 20, 0, 0), (s * 10, 2, -1), (0, 0, 0)], 3.4, m_))
        parts.append(tube([(0, 0, 0), (s * 7, -5, -2), (s * 13, -13, -3)], 3.0, m_, radii=[1, 1.1, 0.9]))
    parts.append(ball(5.2, m_, scale=(1.1, 0.9, 0.9)))
    g = group(parts)
    g.location, g.scale, g.rotation_euler = V(*at), (k, k, k), (0, 0, math.radians(turn))
    return g


# ---------------------------------------------------------------- prizes
@prize
def coins(m):
    """A small heap: three stacks and one coin leaning on them, its face to the player."""
    rs = random.Random(3)
    for x, y, n in ((-17, 9, 5), (19, 12, 7), (3, 26, 9)):
        for i in range(n):
            coin(m, (x + rs.uniform(-1.5, 1.5), y + rs.uniform(-1.5, 1.5), 2.5 + i * 4.8), (0, 0, rs.uniform(0, 90)), 16.5)
    coin(m, (-32, -12, 2.5), (0, 0, 20), 16.5)
    coin(m, (32, -13, 2.5), (0, 0, 50), 16.5)
    coin(m, (1, -11, 21), (66, 0, -4), 21)


@prize
def coins2(m):
    """An open sack, heaped with coins."""
    smooth_lathe([(24, 0), (39, 6), (45, 22), (41, 40), (30, 53), (27, 58), (33, 66), (37, 70), (33, 70.5), (26, 62)], m.leather)
    for a in range(9):  # folds at the neck
        t = a / 9 * TAU
        tube([(math.cos(t) * 42, math.sin(t) * 42, 38), (math.cos(t) * 31, math.sin(t) * 31, 53), (math.cos(t) * 37, math.sin(t) * 37, 69)],
             2.1, m.leather, radii=[0.3, 1, 1])
    tube([(math.cos(i / 16 * TAU) * 30.5, math.sin(i / 16 * TAU) * 30.5, 56) for i in range(16)], 2.6, m.hemp, closed=True)
    tube([(4, -31, 56), (10, -42, 50), (12, -47, 36)], 2.3, m.hemp)
    tube([(0, -31, 56), (-7, -41, 52), (-10, -46, 42)], 2.3, m.hemp)
    for x, z in ((12, 34), (-10, 40)):
        ball(3.6, m.gold, at=(x, -47, z))
    rs = random.Random(8)
    ball(1, m.deep, at=(0, 0, 64), scale=(29, 29, 13))
    for i in range(26):
        a, r = rs.uniform(0, TAU), 25 * math.sqrt(rs.random())
        coin(m, (math.cos(a) * r, math.sin(a) * r, 77 - r * 0.42 + rs.uniform(-1, 2)), (rs.uniform(-28, 38), rs.uniform(-28, 28), 0), 11.5)
    coin(m, (2, -8, 85), (52, 12, 0), 14)
    coin(m, (-40, -27, 2), (0, 0, 0), 13)
    coin(m, (41, -25, 2), (0, 0, 30), 13)
    coin(m, (38, -21, 6), (12, -14, 30), 13)
    jewel(12, 12, m.garnet, at=(0, -44, 24), rot=(-6, 0, 0), sides=8)
    torus(13, 2, m.gold, at=(0, -43, 24), rot=(84, 0, 0))


@prize
def gems(m):
    brilliant(29, m.cyan, (0, 14, 3), (20, 0, 0))
    brilliant(20, m.cyan, (-23, -14, 0), (20, -20, 10))
    brilliant(20, m.cyan, (24, -13, 0), (20, 20, 30))


@prize
def double(m):
    """Two coins bouncing on one spring."""
    cyl(34, 9, m.walnut, at=(0, 0, 4.5), bevel=2)
    torus(33, 2.6, m.gold, at=(0, 0, 9))
    cyl(25, 4, m.steel, at=(0, 0, 10.5))
    tube([(math.cos(i / 10 * TAU) * 17, math.sin(i / 10 * TAU) * 17, 13 + i * 0.98) for i in range(46)], 3.0, m.steel, res=6)
    cyl(23, 5, m.gold, at=(0, 0, 60), bevel=1.5)
    coin(m, (-14, 5, 83), (74, 0, 14), 24)
    coin(m, (15, -8, 81), (72, 0, -10), 24)


@prize
def power(m):
    """An anvil, and an arrow shooting up from it."""
    lathe([(38, 0), (38, 9), (34, 11)], m.walnut, sides=40, bevel=1.5)
    torus(37, 2, m.gold, at=(0, 0, 6))
    box(46, 30, 8, m.iron, at=(0, 0, 15), bevel=2.5)
    box(30, 21, 14, m.iron, at=(0, 0, 25), bevel=3, taper=(0.8, 0.8))
    box(56, 30, 15, m.iron, at=(5, 0, 39), bevel=3)
    o = lathe([(7.4, 0), (6.4, 10), (3.4, 22), (0.6, 28)], m.iron, at=(-22, 0, 41), rot=(0, -96, 0), sides=32)
    o.scale = (1, 1.7, 1)
    box(57, 31, 2.4, m.steel, at=(5, 0, 47), bevel=1)
    arrow = [(-8, 0), (8, 0), (8, 22), (20, 22), (0, 45), (-20, 22), (-8, 22)]
    extrude([(x * 1.24, (z - 20) * 1.18 + 20) for x, z in arrow], 9, m.gold, at=(3, -2, 55), bevel=2)
    extrude(arrow, 12, m.ember, at=(3, -2.5, 55), bevel=2.4)


@prize
def fortune(m):
    """A four-leaved clover under a glass dome."""
    lathe([(37, 0), (38, 4), (34, 10), (33, 13)], m.walnut, sides=56, bevel=1)
    torus(33, 2.6, m.gold, at=(0, 0, 13))
    cyl(31, 3, m.felt, at=(0, 0, 13.5))
    tube([(0, 0, 14), (3, 0, 28), (0, 0, 44)], 2.4, m.emerald, radii=[1.3, 1, 0.9])
    heart = []
    for i in range(40):
        t = i / 40 * TAU
        heart.append((16 * math.sin(t) ** 3 * 0.9, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t) + 17) * 0.9))
    for i in range(4):
        a = 45 + i * 90
        o = extrude(heart, 7, m.emerald, at=(0, -2, 53), rot=(0, a, 0), bevel=2.8)
        tube_ = tube([(math.sin(math.radians(a)) * 3, -5.6, 53 + math.cos(math.radians(a)) * 3),
                      (math.sin(math.radians(a)) * 17, -5.6, 53 + math.cos(math.radians(a)) * 17)], 0.9, m.pale)
        del o, tube_
    ball(4.6, m.gold, at=(0, -5.5, 53))
    g = glass()
    dome = lathe([(30.5, 15), (31, 52)] + [(31 * math.cos(t / 14 * math.pi / 2 * 0.97), 52 + 31 * math.sin(t / 14 * math.pi / 2)) for t in range(1, 15)], g, sides=72)
    bm = bmesh.new()
    bm.from_mesh(dome.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if len(f.verts) > 4], context='FACES_ONLY')
    bm.to_mesh(dome.data)
    ball(4, m.gold, at=(0, 0, 86))


@prize
def buddy(m):
    """A pouch full of cogs: what a Buddy eats."""
    smooth_lathe([(22, 0), (37, 5), (43, 20), (38, 36), (24, 48), (21, 52), (27, 59), (31, 63), (26, 63), (20, 56)], m.felt)
    for a in range(9):
        t = a / 9 * TAU
        tube([(math.cos(t) * 39, math.sin(t) * 39, 35), (math.cos(t) * 24, math.sin(t) * 24, 49), (math.cos(t) * 31, math.sin(t) * 31, 62)],
             1.8, m.felt, radii=[0.3, 1, 1])
    tube([(math.cos(i / 16 * TAU) * 24, math.sin(i / 16 * TAU) * 24, 50.5) for i in range(16)], 2.6, m.hemp, closed=True)
    gear(18, 9, 6, m.gold, at=(-10, 3, 73), rot=(-10, -14, 0), hub=m.pale)
    gear(14, 8, 6, m.steel, at=(15, 5, 70), rot=(-8, 20, 0), hub=m.steel)
    gear(10, 8, 5, m.deep, at=(6, -9, 66), rot=(-22, 6, 0), hub=m.gold)
    g = gear(21, 10, 6, m.gold, at=(0, -41, 23), rot=(-8, 9, 0), hub=m.pale)
    del g
    ball(7, m.cyan, at=(0, -44.5, 23), scale=(1, 0.6, 1), detail=2)
    gear(12, 8, 5, m.steel, at=(40, -26, 3), rot=(-90, 0, 12), hub=m.steel)


def a_chest(m_=None):
    import chests
    mm = m_ or chests.Mats()
    parts = L.collect(lambda: (chests.base(mm), group(chests.lid(mm), at=(0, chests.R, chests.RIM))))
    g = group(parts)
    return g, -(chests.FLOOR - 9) * U


@prize
def chest(m):
    g, up = a_chest()
    g.location.z = up
    g.rotation_euler.z = math.radians(16)


@prize
def chests(m):
    """Three: two side by side, one on top."""
    first, up = a_chest()
    kids = [o for o in bpy.context.scene.collection.objects if o.name in {c.name for c in first.children_recursive}]
    for at, turn, k in (((-33, 0, 0), 18, 0.62), ((35, 5, 0), 4, 0.62), ((2, 3, 53), 10, 0.66)):
        copies = {}
        root = L.link(bpy.data.objects.new('root', None))
        for o in kids:
            c = o.copy()  # shares its mesh with the first
            L.link(c)
            copies[o.name] = c
        for o in kids:
            c = copies[o.name]
            c.parent = copies.get(o.parent.name) if o.parent and o.parent.name in copies else root
        root.scale = (k, k, k)
        root.location = V(*at) + Vector((0, 0, up * k))
        root.rotation_euler.z = math.radians(turn)
    for o in kids + [first]:
        bpy.data.objects.remove(o)


@prize
def key(m):
    """The brass key, leaning in a small fork on a ruby cushion."""
    parts = [cyl(7.6, 62, m.gold, at=(0, 0, 35), bevel=1.5)]
    for z, r in ((47, 10), (61, 12), (68, 9.5)):
        parts.append(torus(r - 1.4, 3.3, m.pale if z == 61 else m.gold, at=(0, 0, z)))
    parts += [box(29, 11, 11.5, m.gold, at=(17, 0, 10), bevel=2), box(23, 11, 11.5, m.gold, at=(14, 0, 31), bevel=2),
              box(8, 12, 7, m.gold, at=(27.5, 0, 17.5), bevel=1.4)]
    for a in (90, 212, -32):
        x, z = math.cos(math.radians(a)) * 21, 93 + math.sin(math.radians(a)) * 21
        parts.append(torus(14, 7.2, m.gold, at=(x, 0, z), rot=(90, 0, 0)))
        parts.append(torus(14, 1.8, m.pale, at=(x, -6.8, z), rot=(90, 0, 0)))
    parts.append(cyl(17, 13, m.gold, at=(0, 0, 93), rot=(90, 0, 0), bevel=2))
    parts.append(L.set_gem(14, 14, m.garnet, m.pale, at=(0, -7, 93)))
    g = group(parts)
    g.rotation_euler = (math.radians(-14), math.radians(50), math.radians(-4))
    g.location = V(-47, -9, 19)
    cushion(m.ruby, 86, 54, 18, trim=m.gold)
    for s in (-1, 1):  # the fork that holds the shaft
        tube([(8, 6, 14), (8, 6, 34), (8 + s * 7, 4 + s * 2, 40), (8 + s * 12, 0, 52 + s * 9)], 2.8, m.pale)


@prize
def skillrow(m):
    """A six-sided case, open, with a row of three gems."""
    hexa = [(math.cos((i + 0.5) / 6 * TAU), math.sin((i + 0.5) / 6 * TAU)) for i in range(6)]

    def hx(r, d, mat, y, bevel=1.5, sx=1.16):
        return extrude([(x * r * sx, z * r) for x, z in hexa], d, mat, at=(0, y, 0), bevel=bevel)
    parts = [hx(46, 12, m.walnut, 0, 2.5), hx(42, 4, m.gold, -6.5), hx(37.5, 3, m.dark, -8.2, 0.5), hx(36.5, 3, m.felt, -8.8, 0.5)]
    for x, mat, r in ((-25, m.teal, 10.5), (0, m.sapphire, 13), (25, m.amber, 10.5)):
        parts.append(L.set_gem(r, r * 1.12, mat, m.pale, at=(x, -11, 0), sides=8))
    for i in range(6):
        a = (i + 0.5) / 6 * TAU
        parts.append(ball(3, m.pale, at=(math.cos(a) * 46 * 1.12, -6, math.sin(a) * 44), detail=3))
    g = group(parts)
    g.rotation_euler = (math.radians(-24), 0, math.radians(-8))
    g.location = V(0, 2, 42)
    box(60, 24, 7, m.walnut, at=(0, 6, 3.5), rot=(0, 0, -8), bevel=2)
    for s in (-1, 1):
        ball(4, m.gold, at=(s * 26, -7 - s * 3.6, 6))


def lit_from_within(color, core, at, spread, glow):
    """A gem with a light in its heart. The light is seen through the facets: each one shifts it by the way it faces,
    as cut stone does, without the noise of real refraction at this size."""
    m = rig.material('lit', color, metal=0.12, rough=0.08, coat=0.5, emit=core, emit_strength=1)
    n, l = m.node_tree.nodes, m.node_tree.links
    geo = n.new('ShaderNodeNewGeometry')

    def vec(op, a, b=None, k=None):
        o = n.new('ShaderNodeVectorMath')
        o.operation = op
        l.new(a, o.inputs[0])
        if b is not None and not isinstance(b, (tuple, Vector)):
            l.new(b, o.inputs[1])
        elif b is not None:
            o.inputs[1].default_value = b
        if k is not None:
            o.inputs['Scale'].default_value = k
        return o.outputs
    off = vec('ADD', vec('SUBTRACT', geo.outputs['Position'], V(*at))[0], vec('SCALE', geo.outputs['True Normal'], k=0.13)[0])[0]
    # only what lies across the line of sight counts
    eye = Vector((0, -COS, SIN))
    flat = vec('SUBTRACT', off, vec('PROJECT', off, eye)[0])[0]
    far = vec('LENGTH', flat)['Value']
    ramp = n.new('ShaderNodeMapRange')
    ramp.interpolation_type = 'SMOOTHERSTEP'
    ramp.inputs['From Min'].default_value, ramp.inputs['From Max'].default_value = spread * U, 0
    ramp.inputs['To Min'].default_value, ramp.inputs['To Max'].default_value = 0.05, glow
    l.new(far, ramp.inputs['Value'])
    l.new(ramp.outputs['Result'], n['Principled BSDF'].inputs['Emission Strength'])
    return m


@prize
def point(m):
    """One teal gem in a claw: a skill point."""
    lathe([(25, 0), (25, 4), (18, 8), (11, 12), (9, 18)], m.gold, sides=48, bevel=1)
    torus(22, 2, m.pale, at=(0, 0, 6))
    for i in range(6):
        a = (i + 0.5) / 6 * TAU
        c, s = math.cos(a), math.sin(a)
        tube([(c * 7, s * 7, 16), (c * 21, s * 21, 24), (c * 26, s * 26, 37), (c * 23, s * 23, 45)], 2.7, m.gold, radii=[1.2, 1.1, 1, 0.7])
    tones = [lit_from_within(c, '#6CFFE4', (0, 0, 46), 23, g * 1.25) for c, g in
             (('#0A5F5C', 0.75), ('#0F877E', 0.95), ('#043E42', 0.55), ('#1FAE9E', 0.95))]
    bm = bmesh.new()

    def ring(r, z, off=0.0):
        return [bm.verts.new(V(r * math.cos((i + off) / 6 * TAU), r * math.sin((i + off) / 6 * TAU), z)) for i in range(6)]
    foot, belt, girdle, crown = ring(8, 17), ring(26, 41), ring(26, 60), ring(16.5, 77, 0.5)
    tip = bm.verts.new(V(0, 0, 92))
    for i in range(6):
        j = (i + 1) % 6
        for f, k in (((foot[i], foot[j], belt[j], belt[i]), (2, 0, 1)[i % 3]), ((belt[i], belt[j], girdle[j], girdle[i]), (0, 1, 2)[(i + 1) % 3]),
                     ((girdle[i], girdle[j], crown[i]), (3, 0, 1)[i % 3]), ((girdle[j], crown[j], crown[i]), (0, 2, 1)[i % 3]),
                     ((crown[i], crown[j], tip), (1, 3, 0)[i % 3])):
            bm.faces.new(f).material_index = k
    bm.faces.new(foot[::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    o = L.mesh_obj('point', bm, tones[0], False, 0.6, 2)
    for x in tones[1:]:
        o.data.materials.append(x)
    o.rotation_euler.z = math.radians(12)
    # one hard glint
    glint = rig.material('glint', '#FFFFFF', emit='#FFFFFF', emit_strength=1.2)
    star = [(math.cos(i / 8 * TAU) * (5.5 if i % 2 == 0 else 1.3), math.sin(i / 8 * TAU) * (5.5 if i % 2 == 0 else 1.3)) for i in range(8)]
    extrude(star, 0.6, glint, at=(-11, -26, 72), rot=(-35, 0, 0), bevel=0)


@prize
def hammer(m):
    """Something hammer-shaped under a silk cloth, on a cushion."""
    cushion(m.ruby, 74, 56, 13, trim=m.gold)
    pole = cyl(6.8, 98, m.walnutz, at=(0, 0, 58))
    lathe([(15, 11), (14, 15), (9.5, 18), (8.5, 23)], m.gold, sides=40, bevel=0.8)
    for z in (27, 33.5, 40):  # the grip
        torus(6.6, 1.9, m.pale, at=(0, 0, z))
    torus(7.6, 3.4, m.gold, at=(0, 0, 73))
    head = cyl(18, 60, m.gold, at=(0, 0, 111), rot=(0, 90, 0), bevel=3)
    ends = [cyl(23, 13, m.gold, at=(s * 37, 0, 111), rot=(0, 90, 0), bevel=3.5) for s in (-1, 1)]
    for s in (-1, 1):
        torus(22, 2.2, m.pale, at=(s * 31.5, 0, 111), rot=(0, 90, 0))
    bpy.context.view_layer.update()
    n = 84
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=n, y_segments=n, size=1)
    for v in bm.verts:
        # starts gathered, so it falls in folds
        x, y = v.co.x, v.co.y
        v.co = Matrix.Rotation(0.16, 3, 'Z') @ V(x * 37, y * 59 * (1 - 0.3 * x * x), 3.6 * math.sin(x * 13 + y * 1.5) + 2 * math.sin(x * 7 - y * 2)) + V(0, -1.5, 136)
    cloth = L.mesh_obj('cloth', bm, m.silk)
    mod = cloth.modifiers.new('cloth', 'CLOTH')
    st = mod.settings
    st.quality, st.mass, st.tension_stiffness, st.bending_stiffness = 10, 0.3, 60, 0.12
    mod.collision_settings.distance_min = 0.02
    floor = box(200, 200, 2, m.dark, at=(0, 0, -1))
    solid = [head, *ends, pole, floor] + [o for o in bpy.data.objects if o.name.startswith('cushion')]
    for o in solid:
        o.modifiers.new('hit', 'COLLISION')
        o.collision.thickness_outer = 0.03
        o.collision.cloth_friction = 60
    scene = bpy.context.scene
    scene.frame_end = 60
    mod.point_cache.frame_end = 60
    for f in range(1, 61):
        scene.frame_set(f)
    deps = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(cloth.evaluated_get(deps))
    cloth.modifiers.clear()
    cloth.data = me
    for p in me.polygons:
        p.use_smooth = True
    thick = cloth.modifiers.new('thick', 'SOLIDIFY')
    thick.thickness = 0.03
    # a golden hem
    bm = bmesh.new()
    bm.from_mesh(me)
    rim = {v.index for v in bm.verts if v.is_boundary}
    near = {f.index for f in bm.faces if any(v.index in rim for v in f.verts)}
    near |= {f.index for f in bm.faces if any(g.index in near for e in f.edges for g in e.link_faces)}
    bm.free()
    me.materials.append(m.gold)
    for p in me.polygons:
        if p.index in near:
            p.material_index = 1
    for o in solid:
        o.modifiers.clear()
    for o in list(scene.collection.objects):
        if o.type not in ('CAMERA', 'LIGHT'):
            o.matrix_world = Matrix.Rotation(-0.3, 4, 'Z') @ o.matrix_world
    bpy.data.objects.remove(floor)


@prize
def skin(m):
    """An open case with a gold hammer lying in it, a bow on its corner."""
    w, d = 104, 58  # the tray lies on a slant, the lid stands behind it
    parts = [box(w, d, 6, m.walnut, at=(0, 0, 3), bevel=1.5), box(w - 8, d - 8, 2, m.night, at=(0, 0, 7), bevel=0)]
    for s in (-1, 1):
        parts += [box(w, 6, 17, m.walnut, at=(0, s * (d / 2 - 3), 8.5), bevel=1.8), box(6, d, 17, m.walnuty, at=(s * (w / 2 - 3), 0, 8.5), bevel=1.8),
                  box(w - 3, 2.6, 2.6, m.gold, at=(0, s * (d / 2 - 3), 17), bevel=0.8), box(2.6, d - 3, 2.6, m.gold, at=(s * (w / 2 - 3), 0, 17), bevel=0.8)]
        for y in (-1, 1):
            parts.append(box(13, 13, 11, m.gold, at=(s * (w / 2 - 5.5), y * (d / 2 - 5.5), 6), bevel=2.5))
    # the hammer: haft from the near left, head at the far right
    tool = [cyl(5.6, 74, m.gold, at=(-9, 0, 0), rot=(0, 90, 0), bevel=1), ball(7.4, m.pale, at=(-47, 0, 0))]
    tool += [torus(5.9, 1.8, m.pale, at=(x, 0, 0), rot=(0, 90, 0)) for x in (-38, -31, -24, 15)]
    tool += [cyl(12, 32, m.gold, at=(27, 0, 0), rot=(90, 0, 0), bevel=1.5)]
    for s in (-1, 1):
        tool += [cyl(15.5, 10, m.gold, at=(27, s * 19, 0), rot=(90, 0, 0), bevel=2.5), torus(13.6, 1.8, m.pale, at=(27, s * 13.4, 0), rot=(90, 0, 0))]
    tool.append(L.set_gem(6, 6, m.garnet, m.pale, at=(27, 0, 11.5), rot=(-90, 0, 0)))
    h = group(tool)
    h.location, h.rotation_euler = V(-1, 0, 22), (0, 0, math.radians(21))
    parts.append(h)
    # the lid, seen from inside
    hi = 44

    def pane(k, depth, mat, y, bevel):
        r = 9
        pts = []
        for cx, cz, a0 in ((w / 2 - k - r, hi - k - r, 0), (-(w / 2 - k - r), hi - k - r, 90)):
            pts += [(cx + r * math.cos(math.radians(a0 + i * 15)), cz + r * math.sin(math.radians(a0 + i * 15))) for i in range(7)]
        return extrude(pts + [(-(w / 2 - k), k), (w / 2 - k, k)], depth, mat, at=(0, y, 0), bevel=bevel)
    lid = group([pane(0, 9, m.walnut, 0, 2), pane(3.4, 2.4, m.gold, -4.6, 0.8), pane(6, 2.4, m.night, -5.2, 0.5)]
                + [cyl(2.6, 15, m.gold, at=(x, -3, 0), rot=(0, 90, 0)) for x in (-32, 32)])
    lid.location, lid.rotation_euler = V(0, d / 2 + 1, 16), (math.radians(-37), 0, 0)
    parts.append(lid)
    # a ribbon round the near right corner only
    parts += [box(9, 7.6, 18.6, m.ribbon, at=(27, -d / 2 + 3, 8.8), bevel=0.8), bow(m.ribbon, (27, -d / 2 - 4, 13), 0.82)]
    g = group(parts)
    g.rotation_euler = (math.radians(22), 0, math.radians(-13))
    g.location = V(0, 5, 13)
    box(70, 9, 22, m.walnut, at=(3, 19, 11), rot=(0, 0, -13), bevel=2)


@prize
def egg(m):
    """A geode egg in its nest, one crack already glowing."""
    rs = random.Random(5)
    for i in range(70):
        a = rs.uniform(0, TAU)
        r, z = 32 + rs.uniform(-5, 6), rs.uniform(4, 20)
        span = rs.uniform(0.5, 1.0)
        pts = [(math.cos(a + span * t) * (r + 2 * math.sin(t * 5)), math.sin(a + span * t) * r, z + rs.uniform(-3, 3)) for t in (-0.5, -0.17, 0.17, 0.5)]
        tube(pts, rs.uniform(1.3, 2.3), m.straw if i % 3 else m.twig, radii=[0.4, 1, 1, 0.4], res=5)
    cyl(29, 5, m.twig, at=(0, 0, 4))
    prof = []
    for i in range(25):
        t = i / 24 * math.pi
        z = -math.cos(t)
        prof.append((max(0.1, math.sin(t) * 27 * (1 - 0.13 * z)), 45 + z * 36))
    shell = L.mottled(rig.material('shell', '#6B8E94', rough=0.45, coat=0.4), '#3E6A78', '#8FB8B4', scale=1.3, lo=0.4, hi=0.6)
    o = lathe(prof, shell, sides=72)
    jag = rig.material('jag', '#7FF4FF', rough=0.3, emit='#38DDF6', emit_strength=1.5)

    def on(a, z, lift=0.4):
        r = math.sin(math.acos(max(-1, min(1, (z - 45) / 36)))) * 27 * (1 - 0.13 * (z - 45) / 36) + lift
        return (math.cos(a) * r, math.sin(a) * r, z)
    zig = [(-2.55, 62), (-2.3, 54), (-2.05, 63), (-1.8, 53), (-1.5, 62), (-1.25, 52), (-0.95, 60), (-0.7, 54)]
    tube([on(a, z) for a, z in zig], 1.7, jag, radii=[0.3, 1, 1.2, 1.5, 1.5, 1.2, 1, 0.3], smooth=False)
    tube([on(-1.8, 53), on(-1.9, 44), on(-1.72, 38)], 1.3, jag, radii=[1.2, 1, 0.3], smooth=False)
    for a, z, s in ((-1.1, 34, 7), (-2.1, 34, 5.4), (-1.55, 74, 5.4), (-0.75, 42, 4.4), (-2.5, 47, 4.4)):
        p = on(a, z, -1)
        q = jewel(s, s * 1.15, m.cyan, at=p, rot=(0, 0, math.degrees(a) + 90), sides=6)
        t = torus(s, 1.3, m.gold, at=p, rot=(90, 0, math.degrees(a) + 90), scale=(1, 1.15, 1))
        del q, t
    del o


@prize
def bench(m):
    """A small workbench with its tools."""
    for x in (-37, 37):
        for y in (-17, 17):
            box(9, 9, 40, m.walnutz, at=(x, y, 20), bevel=1.6)
            box(10.5, 10.5, 5, m.gold, at=(x, y, 2.5), bevel=1)
    box(80, 32, 5, m.walnut, at=(0, 0, 12), bevel=1.4)
    box(66, 31, 14, m.walnut, at=(0, 0, 33), bevel=1.4)
    for x in (-17, 17):
        box(29, 3, 10, m.wood, at=(x, -17, 33), bevel=1)
        ball(2.8, m.gold, at=(x, -19.5, 33))
    for i in range(3):
        box(98, 14.6, 8, m.wood, at=(0, -15 + i * 15, 44), bevel=1.6)
    box(99, 3, 5, m.gold, at=(0, -23, 44), bevel=1)
    for x in (-42, 0, 42):
        L.rivet(m.pale, (x, -24.6, 44), 1.8)
    # vice, a rock being worked, a hammer, a shelf with a lamp
    lathe([(15, 0), (15, 3), (12, 5)], m.gold, at=(-3, -3, 48), sides=32)
    r = ball(12.5, m.slate, at=(-3, -3, 60), detail=2, scale=(1.05, 0.95, 0.88))
    r.data.shade_flat()
    for i in range(5):
        a = i / 5 * TAU
        L.crystal(12 if i else 15, 3.5, m.cyan, at=(-3 + math.cos(a) * 3.5, -7 + math.sin(a) * 2.5, 65), rot=(math.degrees(math.sin(a)) * -0.4 + 12, math.degrees(math.cos(a)) * 0.4, 0))
    g = group([cyl(2.6, 32, m.walnutz, at=(0, 0, 0)), cyl(6.5, 20, m.gold, at=(0, 0, 17), rot=(0, 90, 0), bevel=1.4)])
    g.location, g.rotation_euler = V(28, -7, 53), (math.radians(90), math.radians(-14), math.radians(24))
    cyl(3, 52, m.gold, at=(-36, 12, 74))
    tube([(-36, 12, 98), (-34, 8, 107), (-25, 2, 107), (-22, 0, 100)], 2.4, m.gold)
    lathe([(14, 0), (12, 5), (4, 13), (2.5, 15)], m.felt, at=(-22, 0, 86), sides=40)
    ball(6, L.glow('#FFD778', 2.4), at=(-22, 0, 86))
    lathe([(9, 0), (9, 1.5), (5, 3)], m.gold, at=(-36, 12, 48), sides=28)


# The five benches a player can earn (src/data/catalog.ts ERAS 1 to 5): one set of feet, each with its own wood or
# stone and one thing at the back that gives it its own outline. The woods are those of art/workshops.py.
def _bench_wood(dark, light, axis='x'):
    return L.wood(dark, light, axis, 0.7)


def _bench_marble(a, b):
    return L.mottled(rig.material('slab', a, rough=0.2, coat=0.6), a, b, scale=1.5, lo=0.44, hi=0.56)


def _bench_body(m, top, front, face, knob, trim, cabinet):
    """Planks on four legs, or a slab on a cabinet; the top ends at 48."""
    if cabinet:
        box(90, 36, 34, front, at=(0, 0, 23), bevel=1.6)
        box(94, 40, 6, trim, at=(0, 0, 3), bevel=1.2)
        for x in (-22, 22):
            for z, h in ((30, 13), (14, 11)):
                box(40, 3, h + 2.4, trim, at=(x, -18, z), bevel=0.8)
                box(37, 4, h, face, at=(x, -18.6, z), bevel=0.8)
                knob(x, z)
        box(102, 46, 8, top, at=(0, 0, 44), bevel=2)
        box(103, 47, 2.4, trim, at=(0, 0, 40), bevel=0.8)
    else:
        for x in (-37, 37):
            for y in (-17, 17):
                box(10, 10, 40, front, at=(x, y, 20), bevel=1.6)
                box(11.5, 11.5, 5, trim, at=(x, y, 2.5), bevel=1)
        box(80, 32, 5, front, at=(0, 0, 12), bevel=1.4)
        box(66, 31, 14, front, at=(0, 0, 33), bevel=1.4)
        for x in (-17, 17):
            box(29, 3, 11, face, at=(x, -17, 33), bevel=1)
            knob(x, 33)
        for i in range(3):
            box(100, 15, 8, top, at=(0, -15.4 + i * 15.4, 44), bevel=1.6)
        box(101, 3, 5, trim, at=(0, -23.6, 44), bevel=1)


def _worked_rock(m, x=0, y=-4, k=1.0, gem=None):
    lathe([(15 * k, 0), (15 * k, 3), (12 * k, 5)], m.gold, at=(x, y, 48), sides=32)
    r = ball(13 * k, m.slate, at=(x, y, 48 + 12 * k), detail=2, scale=(1.05, 0.95, 0.88))
    r.data.shade_flat()
    for i in range(5):
        a = i / 5 * TAU
        L.crystal((15 if i else 19) * k, 4.4 * k, gem or m.cyan, at=(x + math.cos(a) * 3.8 * k, y - 4 * k + math.sin(a) * 2.6 * k, 48 + 17 * k),
                  rot=(math.degrees(math.sin(a)) * -0.4 + 12, math.degrees(math.cos(a)) * 0.4, 0))


def _bench_hammer(m, x, y, turn=24, k=1.0):
    g = group([cyl(2.8 * k, 34 * k, m.walnutz, at=(0, 0, 0)), cyl(7 * k, 21 * k, m.gold, at=(0, 0, 17 * k), rot=(0, 90, 0), bevel=1.4)])
    g.location, g.rotation_euler = V(x, y, 48 + 6 * k), (math.radians(90), math.radians(-14), math.radians(turn))


@prize
def bench1(m):
    """Oak Workbench: light oak, iron knobs, a vice and a few trusty tools."""
    oak, front = _bench_wood('#A8621C', '#ECAA54'), _bench_wood('#7A3410', '#B8622A', 'z')
    _bench_body(m, oak, front, _bench_wood('#8A3E14', '#CC7634'), lambda x, z: ball(3.2, m.steel, at=(x, -20, z)), m.iron, False)
    _worked_rock(m, 4, -2)
    _bench_hammer(m, 35, -8)
    box(16, 14, 12, m.iron, at=(-36, -14, 53), bevel=1.6)
    box(5, 18, 18, m.steel, at=(-29, -14, 57), bevel=1.4)
    box(5, 18, 18, m.steel, at=(-43, -14, 57), bevel=1.4)
    cyl(2, 26, m.gold, at=(-36, -24, 53), rot=(0, 90, 0))
    lathe([(8, 0), (9, 14), (8.4, 14), (7, 2)], m.leather, at=(-22, 14, 48), sides=28)
    for x, h, mat_ in ((-25, 24, m.steel), (-20, 30, m.gold), (-17, 22, m.garnet)):
        cyl(1.9, h, m.walnutz, at=(x, 14, 48 + h / 2 + 4))
        ball(3.6, mat_, at=(x, 14, 48 + h + 6), scale=(0.8, 0.8, 1.3))


@prize
def bench2(m):
    """Brass Pegboard: red wood, brass, a board of tools behind it and a desk lamp."""
    red, front = _bench_wood('#7E2C0C', '#D0682C'), _bench_wood('#481408', '#8C3216', 'z')
    _bench_body(m, red, front, _bench_wood('#581A0A', '#A03C1A'),
                lambda x, z: tube([(x - 6, -19, z + 1.5), (x - 4, -22, z - 2), (x + 4, -22, z - 2), (x + 6, -19, z + 1.5)], 1.5, m.gold), m.gold, False)
    box(96, 4, 50, m.gold, at=(0, 21, 74), bevel=1.6)
    box(89, 4, 43, m.felt, at=(0, 19.4, 74), bevel=1)
    for x in (-36, -12, 12, 36):
        for z in (60, 88):
            ball(1.7, m.pale, at=(x, 17, z))
    g = group([cyl(2.6, 26, m.woodz), cyl(6, 17, m.steel, at=(0, 0, 13), rot=(0, 90, 0), bevel=1.2)])
    g.location, g.rotation_euler = V(-26, 14, 75), (0, math.radians(10), 0)
    tube([(-4, 14, 90), (-8, 14, 80), (-4, 14, 70), (2, 14, 62)], 1.8, m.steel)
    tube([(-4, 14, 90), (2, 14, 80), (-3, 14, 70), (-9, 14, 62)], 1.8, m.steel)
    torus(7, 1.8, m.pale, at=(18, 14, 84), rot=(90, 0, 0))
    _worked_rock(m, -4, -6)
    _bench_hammer(m, -34, -10, 160, 0.9)
    cyl(2.6, 40, m.gold, at=(38, 6, 68))
    tube([(38, 6, 87), (36, 2, 96), (28, -3, 97), (24, -5, 91)], 2.4, m.gold)
    lathe([(14, 0), (12, 5), (4, 13), (2.5, 15)], m.ruby, at=(24, -5, 77), sides=40)
    ball(6, L.glow('#FFD778', 2.4), at=(24, -5, 77))
    lathe([(9, 0), (9, 1.5), (5, 3)], m.gold, at=(38, 6, 48), sides=28)


@prize
def bench3(m):
    """Velvet Jeweler Mat: mahogany and gold, gem knobs, a red mat with teal corners, a great loupe."""
    top, front = _bench_wood('#5C160E', '#A83C22'), _bench_wood('#36080A', '#78201A')
    gems = iter((m.teal, m.teal, m.ember, m.ember))
    _bench_body(m, top, front, _bench_wood('#4A0E0C', '#8E2A1E'), lambda x, z: L.set_gem(3.6, 3.6, next(gems), m.pale, at=(x, -21, z)), m.gold, True)
    box(74, 36, 2.6, m.gold, at=(0, -2, 48.6), bevel=1)
    box(70, 32, 3, m.ruby, at=(0, -2, 49.4), bevel=1)
    for x in (-31, 31):
        for y in (-14, 10):
            ball(3.4, m.gold, at=(x, y, 51))
    brilliant(15, m.cyan, at=(-2, -4, 50))
    brilliant(7, m.garnet, at=(-22, -10, 50))
    brilliant(7, m.emerald, at=(17, -12, 50))
    lathe([(11, 0), (11, 2), (5, 5), (3, 8)], m.gold, at=(38, 8, 48), sides=32)
    tube([(38, 8, 54), (40, 8, 74), (32, 4, 90), (20, 0, 94)], 2.6, m.gold)
    torus(15, 2.8, m.gold, at=(8, -2, 92), rot=(68, 0, 0))
    cyl(13.6, 1.6, glass(), at=(8, -2, 92), rot=(68, 0, 0), bevel=0)
    lathe([(10, 0), (13, 8), (12, 16), (6, 20), (6, 24), (9, 26)], m.gold, at=(-38, 8, 48), sides=36)
    for a, mat_ in ((-14, m.garnet), (8, m.amber), (26, m.sapphire)):
        L.crystal(20, 4.6, mat_, at=(-38, 8, 70), rot=(8, a, 0))


@prize
def bench4(m):
    """Sunlit Conservatory: a pale marble slab on green drawers, an arched window with leaves behind it."""
    green = rig.material('sage', '#1C8C5C', rough=0.3, coat=0.6)
    _bench_body(m, _bench_marble('#F4E4C2', '#D8BC8C'), rig.material('deepsage', '#0A5A3C', rough=0.35, coat=0.5), green,
                lambda x, z: tube([(x - 7, -20, z + 1.5), (x - 4, -23, z - 2), (x + 4, -23, z - 2), (x + 7, -20, z + 1.5)], 1.5, m.gold), m.gold, True)
    arch = [(-34, 0), (-34, 30)] + [(34 * math.cos(math.radians(a)), 30 + 30 * math.sin(math.radians(a))) for a in range(170, 0, -10)] + [(34, 30), (34, 0)]
    sky = L.glow('#BDEBFF', 0.75, '#BDEBFF')
    extrude(arch, 3, sky, at=(0, 20, 48), bevel=0.4)
    tube([(x, 18, 48 + z) for x, z in arch], 3, m.gold)
    for a in (45, 90, 135):
        tube([(0, 17.6, 78), (34 * math.cos(math.radians(a)), 17.6, 78 + 30 * math.sin(math.radians(a)))], 1.6, m.gold)
    tube([(-34, 17.6, 78), (34, 17.6, 78)], 1.8, m.gold)
    tube([(0, 17.6, 48), (0, 17.6, 78)], 1.6, m.gold)
    leaf = rig.material('leaf', '#2FA84C', rough=0.4, coat=0.4)
    lathe([(8, 0), (11, 13), (12.5, 13), (12.5, 16), (9, 16)], rig.material('clay', '#D8703A', rough=0.6), at=(36, 2, 48), sides=36)
    for i in range(9):
        a, up = i / 9 * TAU, 16 + (i % 3) * 7
        ball(8, leaf, at=(36 + math.cos(a) * 9, 2 + math.sin(a) * 7, 60 + up), scale=(1, 0.8, 1.05), detail=3)
    tube([(-34, 15, 50), (-40, 14, 66), (-33, 14, 82), (-38, 14, 98), (-26, 14, 110)], 1.6, leaf)
    for i, (x, z) in enumerate(((-42, 60), (-34, 70), (-42, 80), (-31, 90), (-40, 101), (-25, 112), (-33, 107))):
        ball(5.4, leaf, at=(x, 12, z), scale=(1.2, 0.5, 0.9), rot=(0, i * 40, 0), detail=3)
    _worked_rock(m, -6, -8, 0.95, m.amber)


@prize
def bench5(m):
    """Crystal Grand Hall: sea-green marble and gold, great crystals standing behind it like organ pipes."""
    _bench_body(m, _bench_marble('#12766E', '#3CB0A0'), rig.material('sea', '#063A42', rough=0.3, coat=0.6),
                rig.material('sea2', '#0C5C62', rough=0.28, coat=0.6), lambda x, z: L.set_gem(4, 4, m.amber if x < 0 else m.garnet, m.pale, at=(x, -21, z)), m.gold, True)
    box(96, 14, 10, m.gold, at=(0, 15, 53), bevel=2)
    for x, h, w, mat_, a in ((-36, 40, 8, m.cyan, -12), (-20, 56, 9.5, m.teal, -6), (0, 74, 12, m.cyan, 0), (20, 56, 9.5, m.amber, 6), (36, 40, 8, m.cyan, 12)):
        L.crystal(h, w, mat_, at=(x, 14, 56), rot=(0, a, 0))
    lathe([(13, 0), (13, 3), (7, 6), (6, 11), (10, 14)], m.gold, at=(0, -8, 48), sides=36)
    brilliant(13, m.garnet, at=(0, -8, 58))
    for x in (-36, 36):
        lathe([(7, 0), (7, 2), (3, 5), (3, 12), (6, 14)], m.gold, at=(x, -10, 48), sides=28)
        ball(6.4, L.glow('#FFE2A0', 2.0), at=(x, -10, 68))


SMALL = {f'bench{i}': 232 for i in range(1, 6)}  # shown 80 to 88 px wide


@prize
def title(m):
    """A golden laurel wreath on a cushion."""
    cushion(m.felt, 88, 74, 26, trim=m.gold)
    parts = []
    for s in (-1, 1):
        n = 9
        for i in range(n):
            t = i / (n - 1)
            a = math.radians(-82 + 158 * t)
            x, z = s * math.cos(a) * 30, math.sin(a) * 32
            for side in (-1, 1):
                k = 1 - 0.35 * t
                leaf = [(0, 0), (4.6, 5), (5.2, 11), (3, 18), (0, 23), (-3, 18), (-5.2, 11), (-4.6, 5)]
                d = math.degrees(a) + 90 + side * 36
                o = extrude([(u * k, v * k) for u, v in leaf], 2.6, m.gold if side > 0 else m.pale, at=(x, -side * 1.2, z), rot=(side * 12, s * (90 - d), 0), bevel=0.9)
                parts.append(o)
        parts.append(tube([(s * math.cos(math.radians(-88 + 164 * i / 10)) * 30, 0, math.sin(math.radians(-88 + 164 * i / 10)) * 32) for i in range(11)],
                          1.7, m.deep))
    parts.append(L.set_gem(7.5, 7.5, m.garnet, m.pale, at=(0, -4, -33)))
    for s in (-1, 1):
        parts.append(tube([(0, 0, -33), (s * 9, -2, -40), (s * 17, -3, -42)], 3, m.ribbon, radii=[1, 1.1, 0.8]))
    g = group(parts)
    g.rotation_euler = (math.radians(-28), 0, 0)
    g.location = V(0, 4, 60)


@prize
def fever(m):
    """The golden bell of a fever, in its frame."""
    box(82, 30, 7, m.walnut, at=(0, 0, 3.5), bevel=2)
    for s in (-1, 1):
        box(8, 11, 78, m.walnutz, at=(s * 36, 0, 44), bevel=2)
        ball(5.4, m.gold, at=(s * 36, 0, 87))
        box(9.5, 12.5, 5, m.gold, at=(s * 36, 0, 10), bevel=1)
    tube([(-36, 0, 78), (-18, 0, 86), (0, 0, 88), (18, 0, 86), (36, 0, 78)], 4.4, m.walnut)
    g = group([smooth_lathe([(28, 0), (27, 3), (22, 9), (18, 22), (15.5, 36), (10, 45), (3, 48)], m.gold, at=(0, 0, 0)),
               torus(27.2, 2.6, m.pale, at=(0, 0, 1.5)), torus(17.4, 1.6, m.pale, at=(0, 0, 26)), ball(6.6, m.deep, at=(0, 0, -4)),
               torus(5, 2, m.pale, at=(0, 0, 52), rot=(90, 0, 0)),
               extrude([(0, 14), (5, 8), (6.4, 1), (3.5, -4), (0, -5.5), (-3.5, -4), (-6.4, 1), (-3.4, 5), (-2, 9)], 3, m.ember, at=(0, -21, 15), rot=(-14, 0, 0), bevel=0.8)])
    g.location = V(0, 0, 28)
    g.rotation_euler.y = math.radians(-11)


@prize
def boost(m):
    """An oil lamp, its wick alight."""
    smooth_lathe([(20, 0), (19, 4), (8, 9), (8, 13), (22, 19), (33, 29), (31, 39), (18, 46), (15, 47)], m.gold)
    torus(32, 1.8, m.pale, at=(0, 0, 31))
    tube([(24, 0, 28), (38, 0, 32), (47, 0, 42), (55, 0, 51)], 8, m.gold, radii=[1.4, 1.05, 0.8, 0.95])
    torus(7.4, 2, m.pale, at=(55, 0, 52), rot=(0, 34, 0))
    tube([(-28, 0, 36), (-44, 0, 44), (-50, 0, 30), (-42, 0, 18), (-27, 0, 23)], 3.4, m.gold)
    smooth_lathe([(16, 47), (15, 51), (7, 56), (3, 58), (4, 60)], m.gold)
    ball(5, m.sapphire, at=(0, 0, 63), detail=1)
    for i in range(3):
        a = -90 + (i - 1) * 46
        x, y = math.cos(math.radians(a)), math.sin(math.radians(a))
        L.set_gem(5.6 if i == 1 else 4.4, 5.6 if i == 1 else 4.4, (m.sapphire, m.garnet, m.sapphire)[i], m.pale, at=(x * 32, y * 32, 32), rot=(0, 0, a + 90), sides=8)
    o = smooth_lathe([(0.5, 0), (7, 5), (9, 13), (6, 23), (2.4, 33), (0.3, 40)], m.flame, at=(57, 0, 53))
    for v in o.data.vertices:
        v.co.x += 0.0035 * (v.co.z / U) ** 1.35 * -0.5
    for ob in list(bpy.context.scene.collection.objects):
        if ob.parent is None and ob.type not in ('CAMERA', 'LIGHT'):
            ob.location.x -= 6 * U


# ---------------------------------------------------------------- bases, empty on top; z = 0 is the top
@base(192)
def stone_(m):
    o = lathe([(44, -26), (49, -22), (50, -10), (47, -3), (41, 0), (38, 0.4), (36, -1.6), (4, -1.6)], m.stone, sides=40, bevel=1)
    rs = random.Random(4)
    for v in o.data.vertices:  # worn by feet: not quite round
        a = math.atan2(v.co.y, v.co.x)
        k = 1 + 0.025 * math.sin(a * 3 + 1) + 0.02 * math.sin(a * 7 + 2) + rs.uniform(-0.004, 0.004)
        v.co.x *= k
        v.co.y *= k


@base(204)
def brass(m):
    g = group([box(78, 78, 18, m.deep, at=(0, 0, -13), bevel=4), box(82, 82, 7, m.gold, at=(0, 0, -5), bevel=2.6),
               box(66, 66, 3, m.pale, at=(0, 0, -1.6), bevel=1.2), box(60, 60, 3, metal('#FFC648', 0.5, 'hammered', 0.2), at=(0, 0, -1.0), bevel=0.8)]
              + [L.rivet(m.pale, (x * 36.5, y * 36.5, -1.4), 2.8) for x in (-1, 1) for y in (-1, 1)])
    g.rotation_euler.z = math.radians(45)


@base(216)
def crate(m):
    parts = [box(76, 60, 38, m.dark, at=(0, 0, -21), bevel=1)]
    for i in range(5):
        parts.append(box(80, 11.6, 5, m.wood, at=(0, -24.4 + i * 12.2, -2.5), bevel=1.2))
    for z in (-12, -24, -36):
        parts.append(box(78, 4, 11, m.wood, at=(0, -30.5, z), bevel=1.2))
        parts.append(box(4, 60, 11, m.woody, at=(39.5, 0, z), bevel=1.2))
        parts.append(box(4, 60, 11, m.woody, at=(-39.5, 0, z), bevel=1.2))
    for x in (-37, 37):
        for y in (-30, 30):
            parts.append(box(9, 9, 42, m.gold, at=(x, y, -21.5), bevel=1.6))
            parts.append(L.rivet(m.pale, (x, y - 5, -9), 1.8))
            parts.append(L.rivet(m.pale, (x, y - 5, -34), 1.8))
    g = group(parts)
    g.rotation_euler.z = math.radians(-24)


@base(216)
def hexagon(m):
    pts = [(math.cos(i / 6 * TAU), math.sin(i / 6 * TAU)) for i in range(6)]

    def hx(r, d, mat, z, bev=1.5):
        return extrude([(x * r, y * r) for x, y in pts], d, mat, at=(0, 0, z), rot=(-90, 0, 0), bevel=bev)
    tile = rig.material('tile', '#12857D', rough=0.22, coat=1.0)
    hx(46, 24, m.felt, -14, 2)
    hx(49, 6, m.gold, -24, 2)
    hx(50, 7, m.gold, -4, 2.2)
    hx(42, 3, m.pale, -1.2, 1)
    hx(39.5, 3, tile, -0.8, 0.8)
    for i in range(6):
        a = (i + 0.5) / 6 * TAU
        if math.sin(a) < 0.1:
            jewel(4.6, 5.4, m.teal, at=(math.cos(a) * 40.5, math.sin(a) * 40.5, -14), rot=(0, 0, math.degrees(a) + 90), sides=6)


@base(288)
def pedestal(m):
    lathe([(50, -36), (50, -29), (46, -26), (41, -23)], m.walnut, sides=72, bevel=1.4)
    lathe([(39, -24), (38, -14), (40, -8)], m.felt, sides=72)
    lathe([(41, -11), (48, -8), (49, -3), (46, 0), (38, 0)], m.walnut, sides=72, bevel=1.2)
    torus(47.5, 2.4, m.gold, at=(0, 0, -4))
    torus(47.4, 2.4, m.gold, at=(0, 0, -27))
    torus(36.5, 2, m.pale, at=(0, 0, -0.4))
    cyl(35.5, 2, m.ruby, at=(0, 0, -0.8), bevel=0.6, sides=72)
    for i in range(7):
        a = math.radians(-90 + (i - 3) * 27)
        x, y = math.cos(a), math.sin(a)
        L.set_gem(4, 4, m.amber if i % 2 else m.garnet, m.pale, at=(x * 39.4, y * 39.4, -16), rot=(0, 0, math.degrees(a) + 90), sides=8, claws=0)


@base(330)
def crown(m):
    """The crown among them: marble steps, a band of gold leaves and points."""
    lathe([(50, -40), (50, -33), (47, -31)], m.marble, sides=80, bevel=1.2)
    lathe([(45, -32), (45, -26), (42, -24)], m.marble, sides=80, bevel=1.2)
    torus(48.6, 1.9, m.gold, at=(0, 0, -32))
    lathe([(39, -25), (38.5, -10), (43, -6), (44.5, -2), (42, 0), (35, 0)], m.gold, sides=80)
    cyl(34.5, 2, m.ruby, at=(0, 0, -0.8), bevel=0.6, sides=72)
    torus(35.5, 1.9, m.pale, at=(0, 0, -0.2))
    for i in range(12):
        a = i / 12 * TAU + TAU / 24
        x, y, d = math.cos(a), math.sin(a), math.degrees(a) + 90
        leaf = [(-6, -9), (6, -9), (6.6, 1), (0, 12), (-6.6, 1)]
        if y < 0.35:
            extrude(leaf, 3, m.pale, at=(x * 42.5, y * 42.5, -14), rot=(6, 0, d), bevel=1)
            jewel(3.4, 4.2, m.emerald if i % 2 else m.garnet, at=(x * 44.4, y * 44.4, -14.5), rot=(0, 0, d), sides=8)
            ball(2.4, m.pale, at=(x * 43.2, y * 43.2, -1.6), detail=3)


# ---------------------------------------------------------------- life of the lands: the game moves them, so nothing here is blurred
def eyes(m, at, r=3.2, gap=9, white=True):
    for s in (-1, 1):
        x, y, z = at[0] + s * gap / 2, at[1], at[2]
        if white:
            ball(r, plain('#FFF8EC'), at=(x, y, z), detail=3)
        ball(r * (0.62 if white else 1), plain('#1E1210', 0.15), at=(x, y - r * (0.62 if white else 0), z), detail=3)
        ball(r * 0.24, L.glow('#FFFFFF', 1.0), at=(x - r * 0.25, y - r * 1.15, z + r * 0.35), detail=2)


def plain(c, rough=0.45, coat=0.2):
    return rig.material('plain', c, rough=rough, coat=coat)


def wing(pts, mat, at, rot, depth=2.0):
    return extrude(pts, depth, mat, at=at, rot=rot, bevel=0.7)


@life(1, 1)
def boat(m):
    n = 18
    for k, z, mat in ((1.0, 0, m.wood), (1.05, 9.5, m.gold)):
        pts = []
        for i in range(n * 2):
            t = (i / n) if i < n else (2 - i / n)
            u = t * 2 - 1
            pts.append((u * 40 * k, (1 if i < n else -1) * 16 * k * (1 - abs(u) ** 2.3)))
        if z == 0:
            bm = bmesh.new()
            lo, hi = [bm.verts.new(V(x * 0.72, y * 0.5, 0)) for x, y in pts], [bm.verts.new(V(x, y, 14 + 6 * abs(x / 40) ** 2)) for x, y in pts]
            inn, bot = [bm.verts.new(V(x * 0.93, y * 0.86, 14 + 6 * abs(x / 40) ** 2)) for x, y in pts], [bm.verts.new(V(x * 0.66, y * 0.42, 5)) for x, y in pts]
            for a, b in ((lo, hi), (hi, inn), (inn, bot)):
                for i in range(len(pts)):
                    j = (i + 1) % len(pts)
                    if (a[i].co - a[j].co).length > 1e-5:
                        bm.faces.new((a[i], a[j], b[j], b[i]))
            bm.faces.new(bot)
            bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.0008)
            L.mesh_obj('hull', bm, mat, True)
        else:
            tube([(x, y, 14.6 + 6 * abs(x / 42) ** 2) for x, y in pts if abs(x) < 41.5], 1.6, mat, closed=True)
    cyl(1.9, 62, m.walnutz, at=(3, 0, 38))
    extrude([(0, 0), (30, 3), (19, 24), (0, 47)], 1.6, plain('#FFF0D2', 0.7), at=(6, 0, 19), rot=(0, 0, -16), bevel=0.4)
    extrude([(0, 0), (-21, 2), (0, 38)], 1.6, m.ribbon, at=(0.5, 0, 19), rot=(0, 0, 12), bevel=0.4)
    extrude([(0, 0), (12, 4), (0, 8)], 1.4, m.ribbon, at=(4, 0, 64), bevel=0.3)


@life(1, 2)
def dragonfly(m):
    body = metal('#12A79A', 0.25)
    tube([(0, 24, 30), (0, 0, 31), (0, -38, 27)], 3.2, body, radii=[1.5, 1.1, 0.6])
    ball(7.5, body, at=(0, 22, 31), scale=(1, 1.3, 1))
    ball(6, body, at=(0, 33, 32))
    for s in (-1, 1):
        ball(4.6, m.garnet, at=(s * 4.4, 36, 34), detail=3)
        for y, a, l in ((26, 14, 44), (17, -14, 38)):
            w = [(0, -2), (l * 0.5, -5), (l * 0.92, -5), (l, 0), (l * 0.9, 5), (l * 0.4, 4), (0, 2)]
            extrude([(x * s, z) for x, z in w], 1.0, plain('#BFF2F4', 0.15, 1.0), at=(s * 4, y, 36), rot=(-90, 0, a * s), bevel=0.3)


@life(2, 1)
def gull(m):
    white, grey, tip = plain('#FBF8F0'), plain('#92A8BC'), plain('#38424E')
    ball(11, white, at=(0, 0, 30), scale=(0.95, 1.9, 0.9), rot=(8, 0, 0))
    ball(7.6, white, at=(0, -21, 36))
    eyes(m, (0, -27, 38.5), 1.7, 6.8, False)
    lathe([(2.6, 0), (2, 6), (0.3, 12)], m.ember, at=(0, -27, 35.5), rot=(98, 0, 0), sides=20)
    extrude([(-4, 0), (4, 0), (8, 14), (-8, 14)], 2, grey, at=(0, 17, 29), rot=(-90, 0, 0), bevel=0.6)
    for s in (-1, 1):
        inner = [(0, -8), (24, -9), (24, 8), (0, 9)]
        outer = [(0, -9), (26, -2), (27, 2), (0, 8)]
        extrude([(x * s, z) for x, z in inner], 2.4, grey, at=(s * 7, -2, 35), rot=(-90, -24 * s, 0), bevel=0.8)
        extrude([(x * s, z) for x, z in outer], 2.2, grey, at=(s * 28, -2, 44.5), rot=(-90, 12 * s, 0), bevel=0.8)
        extrude([(x * s, z) for x, z in ((15, -4.8), (26.8, -1.6), (27.4, 2.2), (15, 5))], 3, tip, at=(s * 28, -2, 44.5), rot=(-90, 12 * s, 0), bevel=0.8)


@life(2, 2)
def crab(m):
    shell, belly = plain('#E8502E', 0.3, 0.7), plain('#FFB27A', 0.4)
    ball(21, shell, at=(0, 0, 17), scale=(1.2, 0.85, 0.62))
    ball(17, belly, at=(0, -4, 13), scale=(1.15, 0.85, 0.5))
    for x, y, r in ((-9, -2, 3), (4, 5, 3.6), (12, -3, 2.4)):
        ball(r, belly, at=(x, y, 29.4 - abs(x) * 0.18), scale=(1.2, 1, 0.4), detail=3)
    for s in (-1, 1):
        tube([(s * 7, -12, 22), (s * 8, -14, 35)], 1.9, shell)
        ball(4.6, plain('#FFF8EC'), at=(s * 8, -14, 38), detail=3)
        ball(2.8, plain('#1E1210', 0.15), at=(s * 8, -17, 38.4), detail=3)
        for i in range(3):
            tube([(s * 20, -4 + i * 8, 13), (s * 32, -7 + i * 9, 16), (s * 37, -9 + i * 9, 1)], 2.6, shell, radii=[1.2, 1, 0.5])
        tube([(s * 19, -10, 17), (s * 31, -17, 20), (s * 33, -18, 30)], 3.2, shell)
        extrude([(x * s, z) for x, z in ((-5, 0), (5, 0), (9, 9), (6, 20), (2, 11), (-1, 11), (-5, 19), (-9, 8))], 7, shell, at=(s * 33, -18, 30), rot=(-8, 0, 0), bevel=2)


@life(3, 1)
def tumbleweed(m):
    rs = random.Random(3)
    for i in range(46):
        q = Matrix.Rotation(rs.uniform(0, TAU), 3, 'X') @ Matrix.Rotation(rs.uniform(0, TAU), 3, 'Y') @ Matrix.Rotation(rs.uniform(0, TAU), 3, 'Z')
        r, span = rs.uniform(17, 27), rs.uniform(1.6, 3.2)
        pts = [q @ Vector((math.cos(span * t) * r, math.sin(span * t) * r, rs.uniform(-4, 4))) for t in (-0.5, -0.2, 0.1, 0.5)]
        tube([(p.x, p.y, p.z + 28) for p in pts], rs.uniform(1.0, 1.7), (m.straw, m.twig, m.hemp)[i % 3], radii=[0.5, 1, 1, 0.3], res=6)


@life(3, 2)
def lizard(m):
    skin, spot = plain('#2FA07A'), plain('#F6C24A')
    path = [(-30, 22, 5), (-24, 30, 5), (-10, 26, 6), (0, 10, 7), (0, -10, 8), (4, -24, 9)]
    tube(path, 6.4, skin, radii=[0.12, 0.35, 0.65, 1.15, 1.2, 0.85])
    ball(8.4, skin, at=(5, -31, 10), scale=(1, 1.25, 0.8))
    for s in (-1, 1):
        ball(3, spot, at=(5 + s * 5.4, -33, 14), detail=3)
        ball(1.8, plain('#1E1210', 0.15), at=(5 + s * 6.6, -34.6, 14.8), detail=3)
        for y, d in ((6, 1), (-14, -1)):
            tube([(0, y, 7), (s * 13, y + d * 5, 6), (s * 17, y - 7, 1.5)], 2.3, skin, radii=[1.2, 1, 0.8])
            ball(3, spot, at=(s * 17, y - 8, 1.6), scale=(1.1, 1.3, 0.5), detail=3)
    for x, y, z in ((0, 13, 14.6), (0, 3, 15.8), (0, -8, 16), (2, -18, 15)):
        ball(2.6, spot, at=(x, y, z), scale=(1.3, 1, 0.5), detail=3)


@life(4, 1)
def bat(m):
    fur, skin = plain('#5A3A86', 0.7), plain('#C06AD8', 0.4)
    ball(13, fur, at=(0, 0, 30), scale=(1, 0.95, 1.08))
    eyes(m, (0, -11, 33), 3.6, 10)
    for s in (-1, 1):
        lathe([(5.4, 0), (4.4, 6), (0.4, 15)], fur, at=(s * 7.6, 0, 40), rot=(0, s * 18, 0), sides=20)
        lathe([(3.2, 0), (2.6, 5), (0.3, 11)], skin, at=(s * 7.6, -2.4, 40.5), rot=(6, s * 18, 0), sides=20)
        w = [(0, 7), (17, 18), (37, 16), (44, 2), (36, 4.5), (31, -6), (24, 0), (17, -8), (10, -1), (0, -5)]
        extrude([(x * s, z) for x, z in w], 2, skin, at=(s * 9, 2, 31), rot=(0, 0, s * 14), bevel=0.6)
        for q in ((17, 18), (37, 16)):
            tube([(s * 9, 0.5, 34), (s * (9 + q[0]), 0.5 + q[0] * 0.24, 31 + q[1])], 1.7, fur)
        tube([(s * (9 + 17), 4.5, 49), (s * (9 + 31), 8, 25)], 1.2, fur)
        lathe([(1.2, 0), (0.2, 4)], plain('#FFF8EC'), at=(s * 2.8, -12.6, 26), rot=(180, 0, 0), sides=10)


@life(4, 2)
def moth(m):
    glow_ = rig.material('glow', '#6FF0E4', rough=0.3, emit='#38D8D0', emit_strength=0.6)
    pale = plain('#EBDCFF', 0.6)
    ball(6, pale, at=(0, 0, 30), scale=(0.9, 0.9, 2.1))
    ball(6, pale, at=(0, -2, 44))
    eyes(m, (0, -6.6, 45), 1.9, 6, False)
    for s in (-1, 1):
        extrude([(x * s, z) for x, z in ((0, 0), (12, 15), (28, 21), (31, 12), (24, 0), (8, -5))], 2, glow_, at=(s * 4, 0, 35), rot=(0, 0, 12 * s), bevel=0.8)
        extrude([(x * s, z) for x, z in ((0, 0), (18, -2), (21, -13), (11, -20), (3, -10))], 2, m.sapphire, at=(s * 4, 1, 32), rot=(0, 0, 12 * s), bevel=0.8)
        ball(4, pale, at=(s * 24, -4, 47), scale=(1, 0.4, 1), detail=3)
        tube([(s * 2, -3, 49), (s * 6, -5, 56), (s * 11, -5, 59)], 0.9, m.gold)


@life(5, 1)
def snowflake(m):
    ice = rich('#8FDCF8', 0.35)
    parts = []
    for i in range(6):
        a = i / 6 * TAU
        p = lambda r, off=0.0: (math.sin(a) * r + math.cos(a) * off, 0, 34 + math.cos(a) * r - math.sin(a) * off)  # noqa: E731,B023
        parts.append(tube([p(4), p(30)], 2.7, ice, smooth=False))
        parts.append(jewel(4.6, 4.6, ice, at=p(31), sides=6))
        for r, l in ((14, 7), (22, 6)):
            for s in (-1, 1):
                parts.append(tube([p(r), p(r + l * 0.8, s * l)], 2.0, ice, smooth=False))
    jewel(8, 8, m.cyan, at=(0, -1, 34), sides=6)


@life(5, 2)
def penguin(m):
    navy, white = plain('#2A4C74'), plain('#F8FAFA')
    ball(18, navy, at=(0, 0, 25), scale=(1, 0.9, 1.3))
    ball(15.6, white, at=(0, -4.6, 22), scale=(0.95, 0.85, 1.25))
    ball(12.6, navy, at=(0, 0, 50))
    for s in (-1, 1):
        ball(6.4, white, at=(s * 4.6, -7.4, 49), scale=(1, 0.75, 1.1))
        ball(8, navy, at=(s * 18, 0, 27), scale=(0.35, 0.8, 1.8), rot=(0, -24 * s, 0))
        ball(6.4, m.ember, at=(s * 7, -9, 2.4), scale=(1, 1.4, 0.42))
    eyes(m, (0, -12.6, 51), 1.9, 9, False)
    lathe([(3, 0), (0.3, 8)], m.ember, at=(0, -11.6, 46.6), rot=(98, 0, 0), sides=16)
    torus(12.4, 3.6, m.ribbon, at=(0, -0.6, 39.6), rot=(4, 0, 0))
    extrude([(-4, 0), (4, 0), (5, -15), (-5, -15)], 3, m.ribbon, at=(9, -14, 38), rot=(-8, 0, 16), bevel=0.8)


@life(6, 1)
def ember(m):
    core = smooth_lathe([(0.5, 0), (10, 5), (14, 15), (10, 29), (4, 41), (0.4, 52)], m.flame, at=(0, 0, 6))
    for v in core.data.vertices:
        z = v.co.z / U
        v.co.x += (math.sin(z * 0.11) * 5 * (z / 52) - 0.0) * U
    r_ = ball(8.4, m.slate, at=(0, -2, 10), detail=2)
    r_.data.shade_flat()
    for x, z, k in ((-17, 30, 2.8), (16, 40, 2.2), (-9, 54, 1.8), (19, 20, 1.8)):
        ball(k, m.flame, at=(x, 0, z), detail=3)


@life(6, 2)
def salamander(m):
    """A lizard of the lava, spots glowing."""
    dark, hot = plain('#4A2A2C'), rig.material('hot', '#FF9A28', rough=0.3, emit='#FF7A10', emit_strength=0.9)
    tube([(30, 24, 6), (22, 31, 6), (8, 26, 7), (0, 8, 8), (0, -10, 8.5), (-4, -24, 9)], 7, dark, radii=[0.15, 0.45, 0.75, 1.15, 1.2, 0.85])
    ball(9.6, dark, at=(-5, -31, 10), scale=(1.1, 1.15, 0.78))
    for s in (-1, 1):
        ball(3.2, hot, at=(-5 + s * 6, -33, 14.6), detail=3)
        for y, d in ((6, 1), (-14, -1)):
            tube([(0, y, 8), (s * 14, y + d * 5, 6), (s * 18, y - 7, 2)], 2.7, dark, radii=[1.2, 1, 0.9])
    for x, y, z, k in ((0, 12, 16, 3.4), (0, 0, 17.2, 4), (0, -12, 17.4, 3.4), (4, 23, 13, 2.6), (15, 29, 10.6, 2)):
        ball(k, hot, at=(x, y, z), scale=(1.4, 1, 0.5), detail=3)


@life(7, 1)
def flag(m):
    cyl(2, 72, m.gold, at=(-20, 0, 36))
    ball(4, m.gold, at=(-20, 0, 74))
    lathe([(9, 0), (9, 3), (3, 6)], m.gold, at=(-20, 0, 0), sides=32)
    for mat, k, dy in ((m.gold, 1.0, 0.0), (plain('#0F8A56', 0.6), 0.84, -0.9)):
        bm = bmesh.new()
        rows = []
        for i in range(25):
            t = i / 24
            half = (13 - 3.4 * t) * k + (1 - k) * 2
            x = -18 + 46 * t * (0.5 + 0.5 * k) + (1 - k) * 10
            notch = 9 * max(0, (t - 0.8) / 0.2)
            rows.append([bm.verts.new(V(x - (notch * (1 - abs(j / 3 - 1)) if t > 0.8 else 0), 4 * math.sin(t * 7) * t + dy, 55 + (j / 3 - 1) * half - 2 * t)) for j in range(7)])
        for a, b in zip(rows, rows[1:]):
            for j in range(6):
                bm.faces.new((a[j], b[j], b[j + 1], a[j + 1]))
        o = L.mesh_obj('flag', bm, mat)
        o.modifiers.new('s', 'SOLIDIFY').thickness = 0.8 * U
    jewel(5.6, 6.4, m.amber, at=(-4, -3, 55), sides=8)


@life(7, 2)
def lantern(m):
    """A paper lantern that floats through the vault."""
    paper = rig.material('paper', '#FFD98A', rough=0.6, emit='#FFB84A', emit_strength=0.45)
    smooth_lathe([(12, 6), (16, 14), (18, 32), (17, 48), (11, 56)], paper)
    for a in range(8):
        t = a / 8 * TAU
        tube([(math.cos(t) * r, math.sin(t) * r, z) for r, z in ((12, 6), (16.4, 14), (18.4, 32), (17.4, 48), (11, 56))], 0.8, m.gold)
    for z, r in ((14, 16.4), (48, 17.2)):
        torus(r, 1.6, plain('#0F8A56'), at=(0, 0, z))
    for z, r in ((5, 12.5), (57, 11.5)):
        cyl(r, 5, m.gold, at=(0, 0, z), bevel=1)
    torus(5, 1.4, m.gold, at=(0, 0, 64), rot=(90, 0, 0))
    tube([(0, 0, 2), (0, 0, -9)], 1.2, m.gold)
    ball(4, m.emerald, at=(0, 0, -10), detail=2)


@life(8, 1)
def star(m):
    gold_ = rig.material('star', '#FFD45A', metal=0.5, rough=0.22, coat=0.6, emit='#FFB82A', emit_strength=0.35)
    bm = bmesh.new()
    pts = []
    for i in range(10):
        a, r = i / 10 * TAU, (31 if i % 2 == 0 else 14.5)
        pts.append(bm.verts.new(V(math.sin(a) * r, 0, 34 + math.cos(a) * r)))
    f, b = bm.verts.new(V(0, -10, 34)), bm.verts.new(V(0, 10, 34))
    for i in range(10):
        bm.faces.new((pts[i], pts[(i + 1) % 10], f))
        bm.faces.new((pts[(i + 1) % 10], pts[i], b))
    o = L.mesh_obj('star', bm, gold_, False, 1.6, 2)
    o.rotation_euler.x = math.radians(-20)


@life(8, 2)
def comet(m):
    rock_ = ball(12, plain('#3A4A86', 0.5), at=(-16, 0, 20), detail=2)
    rock_.data.shade_flat()
    for r, l, c, e, y in ((10.5, 58, '#2A9CF0', 0.35, 3), (7, 46, '#7CE6FF', 0.6, -2), (3.6, 32, '#F4FDFF', 0.7, -6)):
        o = lathe([(r, 0), (r * 0.86, l * 0.3), (r * 0.4, l * 0.72), (0.3, l)], rig.material('tail', c, rough=0.4, emit=c, emit_strength=e), at=(-14, y, 22), rot=(0, 48, 0), sides=28)
        del o
    for x, y, z, s in ((-20, -10, 24, 3.6), (-11, -11, 15, 2.8)):
        jewel(s, s, m.cyan, at=(x, y, z), sides=6)


@life(9, 1)
def fish(m):
    body, stripe = plain('#FF8A3A', 0.25, 0.8), plain('#FFF4E0', 0.3, 0.6)
    fin = plain('#E8503A', 0.35, 0.6)
    ball(17, body, at=(-3, 0, 28), scale=(1.35, 0.62, 1))
    for x, r in ((-9, 16.4), (8, 14.6)):
        torus(r * 0.99, 2.3, stripe, at=(x, 0, 28), rot=(0, 90, 0), scale=(1, 0.62, 1))
    extrude([(0, 0), (16, 14), (13, 0), (16, -14)], 4, fin, at=(18, 0, 28), bevel=1.6)
    extrude([(-12, 0), (-2, 13), (12, 8), (13, 0)], 3.4, fin, at=(-2, 0, 41), bevel=1.4)
    extrude([(0, 0), (12, -9), (3, -10)], 3, fin, at=(0, -9, 24), rot=(20, 0, 0), bevel=1.2)
    ball(4.6, plain('#FFFFFF'), at=(-15, -8, 33), detail=3)
    ball(2.9, plain('#1E1210', 0.15), at=(-16.4, -11, 33.4), detail=3)
    ball(1.0, L.glow('#FFFFFF', 1.0), at=(-17.4, -13.4, 35), detail=2)


@life(9, 2)
def jelly(m):
    bell, frill = rig.material('bell', '#F08AC0', rough=0.18, coat=1.0, emit='#F070B0', emit_strength=0.2), plain('#FFD6EA', 0.4)
    smooth_lathe([(20, 34), (23, 38), (21, 48), (12, 58), (0.4, 61)], bell)
    for i in range(14):
        a = i / 14 * TAU
        ball(4.3, frill, at=(math.cos(a) * 19.4, math.sin(a) * 19.4, 34), detail=3)
    for i in range(7):
        a = i / 7 * TAU + 0.3
        c, s = math.cos(a), math.sin(a)
        tube([(c * 12, s * 12, 34), (c * 15 + 4, s * 13, 22), (c * 11 - 3, s * 12, 11), (c * 13 + 3, s * 12, 0)], 2.1, frill if i % 2 else bell, radii=[1.2, 1, 0.8, 0.3])
    for a in (-120, -90, -58):
        t = math.radians(a)
        ball(2.6, frill, at=(math.cos(t) * 17.5, math.sin(t) * 17.5, 49), scale=(1, 0.5, 1), detail=3)
    eyes(m, (0, -21.8, 41), 2.2, 11, False)


# ---------------------------------------------------------------- one camera for all
def points():
    deps = bpy.context.evaluated_depsgraph_get()
    for o in bpy.context.scene.collection.objects:
        if o.type in ('MESH', 'CURVE'):
            e = o.evaluated_get(deps)
            me = e.to_mesh()
            for v in me.vertices:
                yield o.matrix_world @ v.co
            e.to_mesh_clear()


def shoot(name, quick, out):
    standing = name in PRIZES
    small = name in LIFE
    fn, size = (PRIZES[name], SMALL.get(name, 280)) if standing else (LIFE[name], 160) if small else BASES[{'stone': 'stone_'}.get(name[5:], name[5:])]
    scene = rig.reset(view=3, tilt=TILT)
    scene.view_settings.exposure = 0.16  # the prizes lead, the land steps back
    fn(M())
    bpy.context.view_layer.update()
    pts = [(p.x, p.y * SIN + p.z * COS, p.x, p.y, p.z) for p in points()]
    left, right = min(p[0] for p in pts), max(p[0] for p in pts)
    low, high = min(p[1] for p in pts), max(p[1] for p in pts)
    line = 0.02  # room for the outline
    if standing:
        ground = [p for p in pts if p[4] < 7 * U]
        gx0, gx1 = min(p[2] for p in ground), max(p[2] for p in ground)
        gy0, gy1 = min(p[3] for p in ground), max(p[3] for p in ground)
        mid = (gx0 + gx1) / 2, (gy0 + gy1) / 2
        anchor_x, anchor_y, ay = (left + right) / 2, 0.0, FOOT
        left, right = min(left, mid[0] - (gx1 - gx0) * 0.545), max(right, mid[0] + (gx1 - gx0) * 0.585)
        low = min(low, (mid[1] - (gy1 - gy0) * 0.56) * SIN)
    else:
        anchor_x, anchor_y, ay = 0.0, 0.0, TOP
    if small:
        anchor_x, anchor_y, ay = (left + right) / 2, (low + high) / 2, 0.5
    side = 1 - 2 * (MARGIN + line)
    view = max((right - left) / side, 2 * (right - anchor_x) / side, 2 * (anchor_x - left) / side, (high - anchor_y) / (ay - MARGIN - line),
               (anchor_y - low) / (1 - BELOW - line - ay))
    cam = scene.camera
    cam.data.ortho_scale = view
    aim = Vector((anchor_x, 0, 0)) + Vector((0, SIN, COS)) * ((ay - 0.5) * view + anchor_y)
    cam.location = aim + Vector((0, -COS, SIN)) * 10
    f = 0.5 if quick else 1
    px = int(size * f)
    scene.render.resolution_x = scene.render.resolution_y = px
    scene.cycles.samples = 10 if quick else 36
    scene.cycles.adaptive_threshold = 0.04
    scene.render.threads = THREADS
    path = os.path.join(bpy.app.tempdir, 'r.png')
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = Image.open(path).convert('RGBA')
    ink = 2.6 * f if small else 4.4 * f * min(1, size / 250) if standing or size > 250 else 3.6 * f
    k = max(3, int(ink) | 1)
    a = img.getchannel('A').filter(ImageFilter.MaxFilter(k)).filter(ImageFilter.GaussianBlur(0.7)).point(lambda v: int(v * 0.9))
    done = Image.new('RGBA', img.size)
    if standing:
        shade = Image.new('L', img.size)
        to = lambda x, y: ((x - anchor_x) / view * px + px / 2, ay * px - y * SIN / view * px)  # noqa: E731
        x0, y0 = to(mid[0] - (gx1 - gx0) * 0.54, mid[1] + (gy1 - gy0) * 0.52)
        x1, y1 = to(mid[0] + (gx1 - gx0) * 0.58, mid[1] - (gy1 - gy0) * 0.56)
        ImageDraw.Draw(shade).ellipse((x0, y0, x1, y1), fill=125)
        shade = shade.filter(ImageFilter.GaussianBlur(px * 0.014))
        done.paste((38, 18, 8, 255), (0, 0, px, px), None)
        done.putalpha(shade)
    line_ = Image.new('RGBA', img.size, (*rig.INK, 0))
    line_.putalpha(a)
    done.alpha_composite(line_)
    done.alpha_composite(img)
    # nothing may touch the edge
    al = done.getchannel('A')
    clear = Image.new('L', img.size)
    clear.paste(al.crop((2, 2, px - 2, px - 2)), (2, 2))
    done.putalpha(clear)
    file = os.path.join(out or rig.ASSETS, 'land', ('road_' if standing else '') + name + '.webp')
    os.makedirs(os.path.dirname(file), exist_ok=True)
    q = 88
    while True:
        b = io.BytesIO()
        done.save(b, 'WEBP', quality=q, method=6, alpha_quality=90)
        if b.tell() < 14 * 1024 or q < 40:
            break
        q -= 3
    open(file, 'wb').write(b.getvalue())
    print('wrote', name, done.size, 'q', q, b.tell(), 'box', done.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox(),
          'edge', max(al.crop((0, 0, px, 2)).getextrema()[1], al.crop((0, px - 2, px, px)).getextrema()[1]), flush=True)


def main():
    args = sys.argv[1:]
    out = None
    if '--out' in args:
        i = args.index('--out')
        out = args[i + 1]
        del args[i:i + 2]
    quick = '--quick' in args
    names = [a for a in args if a != '--quick'] or list(PRIZES) + list(LIFE) + ['base_' + b.rstrip('_') for b in BASES]
    for n in names:
        if n == 'icon':  # icon/boost: double coins is this one thing on every page, small ones too
            pic = Image.open(os.path.join(rig.ASSETS, 'land', 'road_double.webp')).convert('RGBA')
            pic = pic.crop(pic.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox())
            k = 122 / max(pic.size)
            pic = pic.resize((round(pic.width * k), round(pic.height * k)), Image.LANCZOS)
            page = Image.new('RGBA', (128, 128), (0, 0, 0, 0))
            page.paste(pic, ((128 - pic.width) // 2, (128 - pic.height) // 2))
            page.save(os.path.join(rig.ASSETS, 'icon', 'boost.webp'), 'WEBP', quality=86, method=6)
            continue
        shoot(n, quick, out)


if __name__ == '__main__':
    main()
