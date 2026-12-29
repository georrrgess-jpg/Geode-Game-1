"""The Vault of version 9: src/assets/vault/door9_*, room9_*, desk9_*.webp.

The door is a machine: every part that moves is a picture of its own. All door pictures are square, stand on
the same axis (their centre) and know their width as a share of the door's (src/vault/doorParts.ts).

    python art/vault9.py leaf ringa ...        finals
    DRAFT=1 python art/vault9.py leaf ...      quick look at half size, few samples, only into VAULT_SCRATCH
"""
import math
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402
from PIL import Image, ImageChops, ImageFilter  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
from hammers_lib import (U, V, ball, box, cyl, extrude, glow, lathe, torus, tube, worked, seeded, crystal)  # noqa: E402

DRAFT = bool(os.environ.get('DRAFT'))
SCRATCH = os.environ.get('VAULT_SCRATCH', os.path.join(tempfile.gettempdir(), 'vault9'))
ASSETS = os.path.join(rig.ASSETS, 'vault')
TAU = math.tau
# what the metal of the door reflects: a dark hall with one bright window of light, so that brass turns from umber to white
rig.SKIES['vault'] = [(0.0, '#3A2210'), (0.26, '#B98A52'), (0.4, '#4A3524'), (0.49, '#8E7A5E'), (0.56, '#FFF0CC'),
                      (0.66, '#FFFFFF'), (0.74, '#6E6458'), (0.88, '#E8EEF2'), (1.0, '#A9C4D8')]
cos, sin, rad = math.cos, math.sin, math.radians


# ---------------------------------------------------------------- materials
def turned(m, amount=0.75, grain=0.5):
    """Metal turned on a lathe: light runs over it in rays, fine rings show close up."""
    n, l, p = L._nodes(m)
    t = n.new('ShaderNodeTangent')
    t.direction_type, t.axis = 'RADIAL', 'Y'
    l.new(t.outputs[0], p.inputs['Tangent'])
    p.inputs['Anisotropic'].default_value = amount
    return m


def polar(m, spokes, waves, strength=0.5, swirl=0.0, dist=0.05):
    """Guilloche: an engine-turned pattern of rays crossing rings, cut into the metal under enamel."""
    n, l, p = L._nodes(m)
    c = n.new('ShaderNodeNewGeometry')
    s = n.new('ShaderNodeSeparateXYZ')
    l.new(c.outputs['Position'], s.inputs[0])

    def op(kind, a, b=None):
        k = n.new('ShaderNodeMath')
        k.operation = kind
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                k.inputs[i].default_value = v
            else:
                l.new(v, k.inputs[i])
        return k.outputs[0]

    ang = op('ARCTAN2', s.outputs['Z'], s.outputs['X'])
    r = op('SQRT', op('ADD', op('MULTIPLY', s.outputs['X'], s.outputs['X']), op('MULTIPLY', s.outputs['Z'], s.outputs['Z'])))
    a = op('SINE', op('ADD', op('MULTIPLY', ang, float(spokes)), op('MULTIPLY', r, swirl)))
    b = op('SINE', op('ADD', op('MULTIPLY', r, float(waves)), op('MULTIPLY', a, 1.1)))
    bump = n.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = strength
    bump.inputs['Distance'].default_value = dist
    l.new(b, bump.inputs['Height'])
    l.new(bump.outputs[0], p.inputs['Normal'])
    return m, b


def stone(color, density=1.0, ior=1.75):
    """A true gem: clear glass, coloured by the way light takes through it."""
    m = bpy.data.materials.new('stone')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']
    p.inputs['Base Color'].default_value = tuple(0.35 + 0.65 * c for c in rig.linear(color)[:3]) + (1,)
    p.inputs['Transmission Weight'].default_value = 1.0
    p.inputs['Roughness'].default_value = 0.0
    p.inputs['IOR'].default_value = ior
    p.inputs['Emission Color'].default_value = rig.linear(color)
    p.inputs['Emission Strength'].default_value = 0.22
    v = n.new('ShaderNodeVolumeAbsorption')
    v.inputs['Color'].default_value = rig.linear(color)
    v.inputs['Density'].default_value = 3.4 * density
    l.new(v.outputs[0], n['Material Output'].inputs['Volume'])
    return m


class Mats:
    def __init__(self):
        self.brass = turned(worked('#7A5014', '#E8B44C', '#FFD27A', '#FFF8DC', metal=1, rough=0.24, coat=0.3, wear=0.9, dirt=0.85, relief='fine', strength=0.05))
        self.gold = worked('#8A5A14', '#FFCB50', '#FFDF86', '#FFFBEA', metal=1, rough=0.15, coat=0.4, wear=0.9, dirt=0.8, strength=0)
        self.pale = worked('#9A6A20', '#FFE39A', '#FFF0C4', '#FFFFFF', metal=1, rough=0.1, coat=0.5, wear=0.6, dirt=0.6, strength=0)
        self.copper = worked('#4E1E0A', '#C06A34', '#DD8A4C', '#FFD2A0', metal=1, rough=0.3, wear=0.9, dirt=0.9, relief='hammered', strength=0.12)
        self.steel = turned(worked('#101722', '#44546A', '#62748C', '#D9E8F6', metal=1, rough=0.3, coat=0.3, wear=0.95, dirt=0.7, soot='#05060A', relief='fine', strength=0.08), 0.6)
        self.gun = turned(worked('#0A0F1A', '#26344A', '#364860', '#A9C2DC', metal=1, rough=0.32, coat=0.35, wear=0.9, dirt=0.7, soot='#030408', relief='fine', strength=0.06), 0.6)
        self.bright = worked('#3A4452', '#B9C6D2', '#E4EEF5', '#FFFFFF', metal=1, rough=0.16, coat=0.3, wear=0.7, dirt=0.75, soot='#0A0D14', strength=0)
        self.black = rig.material('black', '#0B0A10', rough=0.5)
        e = rig.material('enamel', '#05684A', metal=0.8, rough=0.26, coat=0.45)
        self.enamel, wave = polar(e, 64, 46, 0.42)
        n, l, p = L._nodes(self.enamel)
        l.new(L._ramp(n, l, L_half(n, l, wave), (0.0, '#02533C'), (1.0, '#12B87C')), p.inputs['Base Color'])
        p.inputs['Coat Roughness'].default_value = 0.03
        b = rig.material('blue', '#0B1E4A', metal=0.8, rough=0.24, coat=1.0)
        self.blue, _ = polar(b, 48, 40, 0.4)
        self.ruby = stone('#FF1030')
        self.emerald = stone('#10E070')
        self.sapphire = stone('#0A6CFF')
        self.amber = stone('#FF9A10', 0.8)
        self.violet = stone('#A030FF')
        self.diamond = stone('#C8F0FF', 0.3, 2.2)


def L_half(n, l, sock):
    k = n.new('ShaderNodeMapRange')
    l.new(sock, k.inputs['Value'])
    k.inputs['From Min'].default_value = -1
    return k.outputs['Result']


# ---------------------------------------------------------------- shapes that face the camera
def dish(profile, mat, sides=128, at=(0, 0, 0)):
    """Rings of (radius, how far it stands towards us), open in the middle if the first radius is not 0."""
    bm = bmesh.new()
    rows = [[bm.verts.new(V(r * cos(TAU * i / sides), -y, r * sin(TAU * i / sides))) for i in range(sides)] for r, y in profile]
    if profile[0][0] < 0.01:
        bmesh.ops.pointmerge(bm, verts=rows[0], merge_co=rows[0][0].co)
        c = rows[0][0]
        for i in range(sides):
            bm.faces.new((c, rows[1][i], rows[1][(i + 1) % sides]))
        rows = rows[1:]
    for a, b in zip(rows, rows[1:]):
        for i in range(sides):
            bm.faces.new((a[i], a[(i + 1) % sides], b[(i + 1) % sides], b[i]))
    o = L.mesh_obj('dish', bm, mat, True, 0.35, 2)
    o.location = V(*at)
    return o


def hoop(r, w, mat, y=0.0, at=(0, 0)):
    return torus(r, w, mat, at=(at[0], -y, at[1]), rot=(90, 0, 0))


def around(n, r, fn, start=0.0):
    for i in range(n):
        a = start + TAU * i / n
        fn(i, cos(a) * r, sin(a) * r, a)


def beads(n, r, size, mat, y, start=0.0):
    around(n, r, lambda i, x, z, a: ball(size, mat, at=(x, -y, z), detail=3), start)


def rope(r, w, mat, y, turns=60):
    """Two strands laid round each other."""
    for k in (0, 1):
        pts = [((r + w * cos(turns * t + k * math.pi)) * cos(t), -y - w * sin(turns * t + k * math.pi), (r + w * cos(turns * t + k * math.pi)) * sin(t))
               for t in (TAU * i / (turns * 8) for i in range(turns * 8))]
        tube(pts, w, mat, closed=True, smooth=False, res=5)


def gem(rx, rz, mat, bezel, x, z, y=0.0, turn=0.0, sides=12, claws=6, foil='#FFF2D0'):
    """A brilliant in its setting: table, two rows of facets, pavilion, and a bright foil under it."""
    parts = []

    def make():
        h = min(rx, rz)
        bm = bmesh.new()

        def row(k, up, off):
            return [bm.verts.new(V(rx * k * cos(TAU * (i + off) / sides), -up * h, rz * k * sin(TAU * (i + off) / sides))) for i in range(sides)]
        table, mid, girdle = row(0.56, 0.62, 0.5), row(0.84, 0.42, 0), row(1.0, 0.06, 0.5)
        culet = bm.verts.new(V(0, 0.75 * h, 0))
        bm.faces.new(table)
        for i in range(sides):
            j = (i + 1) % sides
            for f in ((table[i], mid[j], table[j]), (table[i], mid[i], mid[j]), (mid[j], mid[i], girdle[i]), (mid[j], girdle[i], girdle[j]), (girdle[j], girdle[i], culet)):
                bm.faces.new(f)
        L.mesh_obj('gem', bm, mat, False)
        cyl(max(rx, rz) * 0.98, 0.6, glow(foil, 1.5, base=foil), at=(0, 0.95 * h, 0), rot=(90, 0, 0), bevel=0, sides=32)
        torus(rx + 0.9, 1.25, bezel, rot=(90, 0, 0), scale=(1, (rz + 0.9) / (rx + 0.9), 1))
        torus(rx + 2.4, 0.7, bezel, at=(0, 0.9, 0), rot=(90, 0, 0), scale=(1, (rz + 2.4) / (rx + 2.4), 1))
        for i in range(claws):
            a = TAU * (i + 0.5) / claws
            ball(0.95, bezel, at=((rx + 0.2) * cos(a), -0.3 * h, (rz + 0.2) * sin(a)), detail=3)
    parts = L.collect(make)
    return L.group(parts, at=(x, -y, z), rot=(0, -math.degrees(turn), 0))


def curl(cx, cz, a, size, way, mat, y, thick=1.0, turns=1.35):
    """An acanthus scroll: a stem that rolls itself up, with a bud in its eye."""
    pts, rr = [], []
    n = 26
    for i in range(n + 1):
        t = i / n
        r = size * (1 - t) ** 0.8 * 0.5 + 0.12 * size
        b = a + way * t * turns * TAU
        pts.append((cx + cos(b) * r, -y - 0.7 * sin(t * math.pi), cz + sin(b) * r))
        rr.append(0.55 + 0.75 * sin(math.pi * min(1, t * 1.15)))
    tube(pts, 1.05 * thick, mat, radii=rr)
    ball(1.7 * thick, mat, at=(cx, -y - 0.5, cz), detail=3)


def petal(x, z, a, ln, wd, mat, y, lift=1.0):
    """A leaf lying on the ground, pointing along a, with a ridge down its middle."""
    bm = bmesh.new()
    n, rows = 9, []
    for i in range(n + 1):
        t = i / n
        w = wd * sin(math.pi * t ** 0.75) * (1 - 0.15 * t)
        h = lift * sin(math.pi * min(1, t * 0.8 + 0.12))
        row = []
        for s, k in ((-1, 0.0), (-0.5, 0.75), (0, 1.35), (0.5, 0.75), (1, 0.0)):
            u, v = t * ln, s * w
            row.append(bm.verts.new(V(x + cos(a) * u - sin(a) * v, -y - h * k, z + sin(a) * u + cos(a) * v)))
        rows.append(row)
    for p, q in zip(rows, rows[1:]):
        for i in range(4):
            bm.faces.new((p[i], p[i + 1], q[i + 1], q[i]))
    o = L.mesh_obj('petal', bm, mat, True)
    s = o.modifiers.new('s', 'SOLIDIFY')
    s.thickness = 0.5 * U
    return o


# ---------------------------------------------------------------- the camera
def studio(view, samples, tilt=0.0, dim=1.0):
    scene = rig.reset(view=view * U, tilt=tilt, sky='vault')
    rig._area((-2.2, -7, 3.0), 95, (1.0, 0.95, 0.86), 2.4)
    rig._area((3.4, -6, -2.6), 36, (1.0, 0.72, 0.42), 2.0)
    for o in scene.collection.objects:
        if o.type == 'LIGHT':
            o.data.energy *= dim
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.72 * dim
    c = scene.cycles
    c.samples = 10 if DRAFT else int(os.environ.get('SAMPLES', samples))
    c.use_adaptive_sampling, c.adaptive_threshold = True, 0.04
    c.max_bounces, c.transmission_bounces, c.glossy_bounces, c.diffuse_bounces = 7, 6, 3, 2
    c.caustics_refractive = c.caustics_reflective = False
    return scene


def save(img, name, quality, opaque=False):
    os.makedirs(SCRATCH, exist_ok=True)
    img.save(os.path.join(SCRATCH, name + '.png'))
    if not DRAFT:
        path = os.path.join(ASSETS, name + '.webp')
        (img.convert('RGB') if opaque else img).save(path, 'WEBP', quality=quality, method=6, **({} if opaque else {'alpha_quality': 88}))
        print(name, img.size, os.path.getsize(path), flush=True)


def snap(scene, w, h, opaque=False):
    k = 0.5 if DRAFT else 1
    scene.render.resolution_x, scene.render.resolution_y = int(w * k), int(h * k)
    scene.render.film_transparent = not opaque
    with tempfile.TemporaryDirectory() as tmp:
        scene.render.filepath = os.path.join(tmp, 'r.png')
        bpy.ops.render.render(write_still=True)
        return Image.open(scene.render.filepath).convert('RGBA')


def edge(img, line, shade=0.0, drop=0.0):
    """The dark contour, and a soft shadow on what lies below (shade: how dark, drop: how far down in px)."""
    a = img.getchannel('A')
    out = Image.new('RGBA', img.size, (16, 7, 4, 0))
    m = a.filter(ImageFilter.MaxFilter(max(3, int(line * 2) | 1))).filter(ImageFilter.GaussianBlur(0.6)) if line else a
    if shade:
        s = a.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(img.width * 0.012)).point(lambda v: int(v * shade))
        m = ImageChops.lighter(m, ImageChops.offset(s, 0, int(drop)))
    out.putalpha(m)
    out.alpha_composite(img)
    return out


def part(name, size, share, build, samples=24, line=1.4, shade=0.0, drop=0.0, quality=82):
    """One part of the door: `share` = its picture's width over the door's (200 units)."""
    scene = studio(200 * share, samples)
    build(Mats())
    save(edge(snap(scene, size, size), line if not DRAFT else line / 2, shade, drop), 'door9_' + name, quality)


# ---------------------------------------------------------------- the door, from the outside in (radius 100)
def jamb(m):
    """The fixed ring in the wall: gunmetal, a brass lip, eight mouths that take the bolts."""
    dish([(104.6, -6), (104.6, 5), (105.4, 7), (107.5, 7.5), (108.5, 5.5), (110, 4.5), (119, 5.5), (120.5, 8), (124, 9), (126.5, 7), (127, -6)], m.gun, 160)
    hoop(106.2, 1.5, m.gold, 6.6)
    hoop(123.4, 2.0, m.brass, 8.4)
    rope(119.4, 0.75, m.gold, 7.2, 130)

    def mouth(i, x, z, a):
        d = -math.degrees(a)
        extrude([(-4, -9.5), (8, -11.5), (10.5, 0), (8, 11.5), (-4, 9.5)], 9, m.brass, at=(cos(a) * 109, -5.5, sin(a) * 109), rot=(0, d, 0), bevel=1.6)
        extrude([(-6, -6), (3, -7), (5, 0), (3, 7), (-6, 6)], 4, m.steel, at=(cos(a) * 110, -10, sin(a) * 110), rot=(0, d, 0), bevel=1.0)
        gem(2.9, 2.9, m.ruby if i % 2 else m.emerald, m.gold, cos(a) * 110.5, sin(a) * 110.5, 13, sides=8, claws=4)
        for s in (-1, 1):
            b = a + s * 0.13
            ball(1.7, m.pale, at=(cos(b) * 114, -7, sin(b) * 114), detail=3)
    around(8, 110, mouth, rad(22.5))

    def between(i, x, z, a):
        for s in (-1, 1):
            curl(cos(a + s * 0.075) * 114, sin(a + s * 0.075) * 114, a + math.pi, 7.5, s, m.gold, 6, 0.85)
            petal(cos(a + s * 0.12) * 113.4, sin(a + s * 0.12) * 113.4, a + s * (math.pi / 2 + 0.05), 10, 2.2, m.gold, 5.5)
        ball(2.3, m.pale, at=(cos(a) * 114, -7, sin(a) * 114), detail=3)
    around(8, 114, between)


def leaf(m):
    """The door's plate: engine-turned emerald enamel, eight great stones between leaves of gold."""
    dish([(60, -6), (60, 3), (62, 4), (96, 0.5), (98, -6)], m.enamel, 192)
    dish([(58.2, -6), (58.2, 4), (59.2, 7), (62, 7.6), (64, 5.5), (64.6, 2)], m.brass, 160)
    beads(72, 61.4, 0.95, m.pale, 7.5)
    hoop(86.6, 0.8, m.gold, 2.4)
    stones = (m.ruby, m.amber, m.sapphire, m.amber)

    def rosette(i, x, z, a):
        big = i % 2 == 0
        k = 1 if big else 0.8
        dish([(0, 2), (9.2 * k, 2), (10 * k, 1), (10 * k, -3)], m.copper, 64, at=(x, -2.4, z))
        around(12, 1, lambda j, px, pz, b: petal(x + px * 6.5 * k, z + pz * 6.5 * k, b, 5.4 * k, 1.9 * k, m.gold, 4), a)
        gem(6 * k, 6 * k, stones[i % 4], m.gold, x, z, 6.4, turn=a)
        for s in (-1, 1):
            b = a + s * 0.215
            curl(cos(b) * 79, sin(b) * 79, a + math.pi / 2 * s + math.pi, 8.5, -s, m.gold, 3.6, 0.8)
            curl(cos(b) * 69.6, sin(b) * 69.6, a + math.pi / 2 * s + math.pi, 6, s, m.gold, 4.2, 0.66)
            petal(cos(b) * 82, sin(b) * 82, a + s * 1.1, 6.5, 1.5, m.pale, 3)
    around(8, 75, rosette)


def rim(m):
    """The brass that holds the leaf together, and the eight clamps the bolts run through."""
    dish([(85.5, -4), (85.5, 3), (86.5, 5), (88.5, 5.5), (89.5, 4), (90, 3.2), (93.4, 3.2), (94, 4.6), (96, 6.6), (98.6, 6), (100, 3.5), (100.6, -4)], m.brass, 192)
    rope(91.7, 0.72, m.gold, 4.2, 110)
    beads(96, 87.4, 0.72, m.pale, 5.6)

    def clamp(i, x, z, a):
        d = -math.degrees(a)
        extrude([(-4.6, -8), (4.6, -9), (6, 0), (4.6, 9), (-4.6, 8), (-6, 0)], 7, m.brass, at=(cos(a) * 75, -6, sin(a) * 75), rot=(0, d, 0), bevel=1.4)
        extrude([(-3, -4.4), (3, -4.8), (3, 4.8), (-3, 4.4)], 2, m.gun, at=(cos(a) * 75, -10, sin(a) * 75), rot=(0, d, 0), bevel=0.6)
        for s in (-1, 1):
            ball(1.35, m.pale, at=(cos(a) * 75 - sin(a) * 6.8 * s, -9.8, sin(a) * 75 + cos(a) * 6.8 * s), detail=3)
        extrude([(-5, -7), (5, -7.6), (7, 0), (5, 7.6), (-5, 7)], 5, m.gold, at=(cos(a) * 92, -6.6, sin(a) * 92), rot=(0, d, 0), bevel=1.3)
        gem(2.7, 3.6, m.emerald, m.pale, cos(a) * 92, sin(a) * 92, 10, turn=a, sides=8, claws=4)
    around(8, 75, clamp, rad(22.5))


def bolt(m):
    """One bolt, lying to the right: its bar, its collar, its head."""
    cyl(4.1, 44, m.bright, rot=(0, 90, 0), bevel=0.8)
    cyl(4.4, 5, m.bright, at=(22.5, 0, 0), rot=(0, 90, 0), r2=3, bevel=0.8)
    for x in (-21, -13, 9, 12):
        torus(4.2, 0.9, m.gold, at=(x, 0, 0), rot=(0, 90, 0))
    cyl(5.2, 5, m.brass, at=(-17, 0, 0), rot=(0, 90, 0), bevel=1)


def ringa(m):
    """The first turning ring: gunmetal pierced like a rose window, so that the light behind it shows."""
    dish([(51.8, -3), (51.8, 3.6), (53, 4.6), (55, 4.6), (56.4, 3.4), (56.6, -3)], m.steel, 160)
    dish([(37.6, -3), (37.6, 4), (38.4, 5), (40.6, 5), (41.4, 3.6), (41.6, -3)], m.steel, 128)
    around(40, 56.4, lambda i, x, z, a: extrude([(-1.2, -1.7), (1.6, -1.1), (1.6, 1.1), (-1.2, 1.7)], 5, m.steel, at=(x, -0.6, z), rot=(0, -math.degrees(a), 0), bevel=0.4))
    hoop(54, 0.55, m.gold, 5)
    hoop(39.5, 0.55, m.gold, 5.4)

    def arch(i, x, z, a):
        d = -math.degrees(a)
        w = TAU / 16
        box(11, 4, 2.6, m.gun, at=(cos(a) * 46.6, -1.6, sin(a) * 46.6), rot=(0, d, 0), bevel=0.7)
        tube([(cos(a) * r, -4, sin(a) * r) for r in (41, 46.5, 52)], 0.5, m.gold, smooth=False)
        # a pointed arch between two bars, a drop of gold hanging in it
        tube([(cos(a + w * t) * r, -2.4, sin(a + w * t) * r) for t, r in ((0.08, 45), (0.16, 49), (0.34, 50.8), (0.5, 51.8))], 1.0, m.steel)
        tube([(cos(a + w * (1 - t)) * r, -2.4, sin(a + w * (1 - t)) * r) for t, r in ((0.08, 45), (0.16, 49), (0.34, 50.8), (0.5, 51.8))], 1.0, m.steel)
        ball(1.35, m.gold, at=(cos(a + w / 2) * 48.6, -3, sin(a + w / 2) * 48.6), detail=3)
        if i % 2 == 0:
            gem(2.9, 2.9, (m.sapphire, m.ruby)[i // 2 % 2], m.gold, cos(a) * 46.6, sin(a) * 46.6, 5, sides=10, claws=4)
        else:
            around(6, 2.2, lambda j, px, pz, b: ball(0.95, m.gold, at=(cos(a) * 46.6 + px, -4.6, sin(a) * 46.6 + pz), detail=3))
            ball(1.3, m.pale, at=(cos(a) * 46.6, -5, sin(a) * 46.6), detail=3)
    around(16, 46.6, arch)


def ringb(m):
    """The second ring, turning against the first: a brass dial with cut signs on midnight blue."""
    dish([(22.5, -3), (22.5, 3), (23.6, 4), (25.6, 4), (26.2, 2.6), (32.2, 2.6), (32.8, 4), (35, 4.4), (36, 3.4), (36.2, -3)], m.brass, 128)
    dish([(26.2, 2.75), (32.2, 2.75)], m.blue, 128)
    around(24, 36.4, lambda i, x, z, a: ball(0.95, m.gold, at=(x, -1.6, z), detail=3))

    def sign(i, x, z, a):
        # twelve signs: gem cuts and mountain marks, laid in gold
        if i % 3 == 0:
            gem(2.3, 2.3, m.amber, m.pale, x, z, 4.4, sides=8, claws=4)
            return
        t = [[(-1.7, 0), (0, 2.2), (1.7, 0), (0, -2.2)], [(-1.9, -1.6), (1.9, -1.6), (0, 1.9)], [(-1.6, -1.6), (1.6, -1.6), (1.6, 1.6), (-1.6, 1.6)], [(-2, 0), (-1, 1.7), (1, 1.7), (2, 0), (1, -1.7), (-1, -1.7)]][i % 4]
        c, s = cos(a - math.pi / 2), sin(a - math.pi / 2)
        tube([(x + px * c - pz * s, -3.2, z + px * s + pz * c) for px, pz in t], 0.42, m.pale, closed=True, smooth=False)
    around(12, 29.2, sign, rad(90))
    around(12, 1, lambda i, x, z, a: tube([(x * 27, -3, z * 27), (x * 31.4, -3, z * 31.4)], 0.32, m.gold, smooth=False), rad(75))


def core(m):
    """The still heart under the wheel: a sun cut into brass."""
    dish([(0, 2), (12, 2.4), (18.6, 0.8), (19.4, 1.8), (20.6, 1.8), (21.2, 0), (21.2, -3)], m.copper, 96)
    around(24, 1, lambda i, x, z, a: petal(x * 8, z * 8, a, 10.2 if i % 2 == 0 else 7.6, 1.15, m.gold, 1.4, 0.8))
    hoop(20, 0.9, m.gold, 2)


def wheel(m):
    """The hand wheel: six turned spokes, grips of dark wood and stones in the hub."""
    wood = worked('#2A0E06', '#6E2C14', '#9A4A22', '#D88A50', rough=0.25, coat=0.9, grain='z', wear=0.5)
    hoop(26.4, 2.7, m.brass, 0)
    hoop(26.4, 0.7, m.gold, 2.9)

    def spoke(i, x, z, a):
        d = 90 - math.degrees(a)
        lathe([(1.6, 8), (2.4, 9), (2.4, 10.5), (1.5, 11.6), (2.1, 17), (1.5, 21.6), (2.6, 23), (2.6, 24.6)], m.gold, rot=(0, d, 0), sides=24)
        lathe([(3.1, 24), (3.6, 26.4), (3.1, 28.8), (2.0, 29.6), (1.9, 30.4)], m.pale, rot=(0, d, 0), sides=28)
        lathe([(1.9, 30), (2.8, 31.4), (3.2, 34.6), (2.6, 37.6), (1.8, 38.4)], wood, rot=(0, d, 0), sides=28)
        ball(2.7, m.gold, at=(x * 39.6, 0, z * 39.6))
        ball(1.1, m.pale, at=(x * 26.4, -3.2, z * 26.4), detail=3)
        for s in (-1, 1):
            b = a + s * rad(30)
            if s > 0:
                petal(cos(b) * 23.6, sin(b) * 23.6, b + math.pi, 6.5, 2.0, m.gold, 0.4)
                ball(1.3, m.pale, at=(cos(b) * 26.4, -2.6, sin(b) * 26.4), detail=3)
    around(6, 1, spoke, rad(90))
    dish([(7, -3), (7, 3), (8.4, 4.6), (11.4, 4.2), (12.6, 2.4), (13, -3)], m.brass, 72)
    around(6, 10.3, lambda i, x, z, a: gem(1.5, 1.5, m.emerald, m.pale, x, z, 5, sides=8, claws=0), rad(60))


def keyhole(m):
    """The escutcheon: what the key turns in."""
    dish([(9.4, 3), (10.2, 4.8), (12.2, 4.8), (13.4, 2.6), (13.8, -3)], m.gold, 72)
    dish([(0, 3.1), (9.6, 3.1)], m.gun, 72)
    beads(24, 11.2, 0.6, m.pale, 5)
    hole = rig.material('hole', '#040206', rough=1.0)
    # the hole as one outline: a round head over a widening foot
    pts = [(3.9 * cos(t), 2.0 + 3.9 * sin(t)) for t in (rad(-62 + 304 * i / 28) for i in range(29))]
    pts += [(-3.5, -7.2), (3.5, -7.2)]
    extrude(pts, 1.2, hole, at=(0, -3.6, 0), bevel=0.05)
    tube([(x, -4.4, z) for x, z in pts], 0.55, m.pale, closed=True, smooth=False)


def hoard(m):
    """What shines behind the door: coins and stones heaped up, seen only through the gaps."""
    rnd = seeded(5)
    coin = L.metal('#FFC02C', 0.2, coat=0.4)
    gems = [m.ruby, m.emerald, m.sapphire, m.violet, m.amber]
    for _ in range(620):
        a, r = rnd.uniform(0, TAU), 66 * math.sqrt(rnd.random())
        cyl(5, 1.3, coin, at=(cos(a) * r, 8 + rnd.uniform(-4, 6), sin(a) * r), rot=(90 + rnd.uniform(-50, 50), 0, rnd.uniform(-50, 50)), bevel=0.4, sides=20)
    for i in range(34):
        a, r = rnd.uniform(0, TAU), rnd.uniform(18, 60)
        s = rnd.uniform(3.4, 6.5)
        gem(s, s, gems[i % 5], m.gold, cos(a) * r, sin(a) * r, 2, turn=rnd.random(), claws=0)
    glow_ = bpy.data.lights.new('l', 'POINT')
    glow_.energy, glow_.color, glow_.shadow_soft_size = 160, (1, 0.74, 0.34), 0.4
    o = L.link(bpy.data.objects.new('l', glow_))
    o.location = V(0, -34, 0)


PARTS = dict(
    jamb=(1000, 1.30, jamb, dict(shade=0.3, drop=6)),
    leaf=(800, 1.02, leaf, dict(line=0)),
    rim=(820, 1.04, rim, dict(shade=0.5, drop=4)),
    bolt=(200, 0.27, bolt, dict(shade=0.45, line=1.2)),
    ringa=(480, 0.62, ringa, dict(shade=0.45, line=1.0)),
    ringb=(320, 0.40, ringb, dict(shade=0.45, line=1.0)),
    core=(200, 0.23, core, dict(line=0.8)),
    wheel=(400, 0.48, wheel, dict(shade=0.5, line=1.2)),
    keyhole=(150, 0.155, keyhole, dict(shade=0.45, line=1.0)),
    hoard=(480, 0.68, hoard, dict(line=0, quality=74)),
)

if __name__ == '__main__':
    for job in sys.argv[1:] or list(PARTS):
        size, share, fn, kw = PARTS[job]
        part(job, size, share, fn, **kw)
