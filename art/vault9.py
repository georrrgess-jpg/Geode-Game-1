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
from PIL import Image, ImageChops, ImageDraw, ImageFilter  # noqa: E402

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
    p.inputs['Base Color'].default_value = tuple(0.12 + 0.88 * c for c in rig.linear(color)[:3]) + (1,)
    p.inputs['Transmission Weight'].default_value = 1.0
    p.inputs['Roughness'].default_value = 0.0
    p.inputs['IOR'].default_value = ior
    p.inputs['Emission Color'].default_value = rig.linear(color)
    p.inputs['Emission Strength'].default_value = 0.03
    v = n.new('ShaderNodeVolumeAbsorption')
    v.inputs['Color'].default_value = rig.linear(color)
    v.inputs['Density'].default_value = 7.0 * density
    l.new(v.outputs[0], n['Material Output'].inputs['Volume'])
    return m


class Mats:
    def __init__(self):
        self.brass = turned(worked('#7A5014', '#E8B44C', '#FFD27A', '#FFF8DC', metal=1, rough=0.24, coat=0.3, wear=0.9, dirt=0.85, relief='fine', strength=0.05))
        self.gold = worked('#8A5A14', '#FFCB50', '#FFDF86', '#FFFBEA', metal=1, rough=0.15, coat=0.4, wear=0.9, dirt=0.8, strength=0)
        self.bronze = turned(worked('#2E1A08', '#8A5A20', '#B07A34', '#FFDFA0', metal=1, rough=0.3, coat=0.3, wear=0.8, dirt=0.9, relief='fine', strength=0.05))
        self.pale = worked('#9A6A20', '#FFE39A', '#FFF0C4', '#FFFFFF', metal=1, rough=0.1, coat=0.5, wear=0.6, dirt=0.6, strength=0)
        self.copper = worked('#4E1E0A', '#C06A34', '#DD8A4C', '#FFD2A0', metal=1, rough=0.3, wear=0.9, dirt=0.9, relief='hammered', strength=0.12)
        self.steel = turned(worked('#101722', '#44546A', '#62748C', '#D9E8F6', metal=1, rough=0.3, coat=0.3, wear=0.95, dirt=0.7, soot='#05060A', relief='fine', strength=0.08), 0.6)
        self.gun = turned(worked('#0A0F1A', '#26344A', '#364860', '#A9C2DC', metal=1, rough=0.32, coat=0.35, wear=0.9, dirt=0.7, soot='#030408', relief='fine', strength=0.06), 0.6)
        self.bright = worked('#3A4452', '#B9C6D2', '#E4EEF5', '#FFFFFF', metal=1, rough=0.16, coat=0.3, wear=0.7, dirt=0.75, soot='#0A0D14', strength=0)
        self.black = rig.material('black', '#0B0A10', rough=0.5)
        e = rig.material('enamel', '#05684A', metal=0.8, rough=0.26, coat=0.45)
        self.enamel, wave = polar(e, 96, 7, 0.1)
        n, l, p = L._nodes(self.enamel)
        l.new(L._ramp(n, l, L_half(n, l, wave), (0.0, '#013526'), (1.0, '#046B4A')), p.inputs['Base Color'])
        p.inputs['Coat Roughness'].default_value = 0.03
        b = rig.material('blue', '#0B1E4A', metal=0.8, rough=0.24, coat=1.0)
        self.blue, _ = polar(b, 48, 40, 0.4)
        self.ruby = stone('#FF0A28')
        self.emerald = stone('#06E060')
        self.sapphire = stone('#0C48FF')
        self.amber = stone('#FFA310', 0.7)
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


def lit_foil(mat, foil, power):
    """Bright foil that also glows in the stone's own colour, so that its heart is never grey."""
    m = rig.material('foil', foil, metal=1.0, rough=0.05)
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Emission Color'].default_value = mat.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value
    p.inputs['Emission Strength'].default_value = power
    return m


def gem(rx, rz, mat, bezel, x, z, y=0.0, turn=0.0, sides=8, claws=6, foil='#FFF2D0'):
    """A brilliant in its setting: table, two rows of facets, pavilion, and a bright foil under it."""
    parts = []

    def make():
        h = min(rx, rz)
        bm = bmesh.new()

        def row(k, up, off):
            return [bm.verts.new(V(rx * k * cos(TAU * (i + off) / sides), -up * h, rz * k * sin(TAU * (i + off) / sides))) for i in range(sides)]
        table, mid, girdle, sole = row(0.52, 0.5, 0.5), row(0.82, 0.32, 0), row(1.0, 0.0, 0.5), row(0.99, -0.06, 0.5)
        bm.faces.new(table)
        bm.faces.new(sole)
        for i in range(sides):
            j = (i + 1) % sides
            for f in ((table[i], mid[j], table[j]), (table[i], mid[i], mid[j]), (mid[j], mid[i], girdle[i]), (mid[j], girdle[i], girdle[j]), (girdle[i], sole[i], sole[j], girdle[j])):
                bm.faces.new(f)
        L.mesh_obj('gem', bm, mat, False)
        # under the clear crown a pavilion of bright foil: each facet catches another part of the hall
        bm = bmesh.new()
        n = sides * 2
        outer = [bm.verts.new(V(rx * 0.98 * cos(TAU * i / n), 0.08 * h, rz * 0.98 * sin(TAU * i / n))) for i in range(n)]
        inner = [bm.verts.new(V(rx * 0.5 * cos(TAU * (i + 0.5) / sides), (0.4 if i % 2 else 0.3) * h, rz * 0.5 * sin(TAU * (i + 0.5) / sides))) for i in range(sides)]
        culet = bm.verts.new(V(0.06 * rx, 0.5 * h, -0.05 * rz))
        for i in range(sides):
            a, b, c = outer[2 * i], outer[2 * i + 1], outer[(2 * i + 2) % n]
            p, q = inner[i - 1], inner[i]
            for k, f in enumerate(((a, b, q), (b, c, q), (a, q, p), (p, q, culet))):
                bm.faces.new(f).material_index = (0, 1, 2, i % 2)[k]
        o = L.mesh_obj('foil', bm, lit_foil(mat, foil, 1.0), False)
        for power in (0.1, 0.4):
            o.data.materials.append(lit_foil(mat, foil, power))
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


def lit(img, gain):
    """Brighter, and warm where it is brightest: what lies in the light behind the door."""
    a = img.getchannel('A')
    hot = [img.getchannel(c).point(lambda v, k=k: min(255, int(255 * (v / 255) ** 0.8 * gain * k))) for c, k in (('R', 1.0), ('G', 0.82), ('B', 0.66))]
    return L.bloom(Image.merge('RGBA', (*hot, a)), 0.7, 0.03, 200)


def clear(img, share, inside=0.0, outside=0.0):
    """Takes the soft shadow away nearer to the axis than `inside`, or farther than `outside`: the gap at the rim stays bright."""
    k = img.width / (200 * share)
    big = Image.new('L', (img.width * 2, img.height * 2), 255 if inside else 0)
    r = (inside or outside) * k * 2
    ImageDraw.Draw(big).ellipse([img.width - r, img.height - r, img.width + r, img.height + r], fill=0 if inside else 255)
    out = img.copy()
    out.putalpha(ImageChops.multiply(img.getchannel('A'), big.resize(img.size, Image.LANCZOS)))
    return out


def part(name, size, share, build, samples=24, line=1.4, shade=0.0, drop=0.0, quality=82, gain=1.0, **keep):
    """One part of the door: `share` = its picture's width over the door's (200 units)."""
    scene = studio(200 * share, samples)
    build(Mats())
    img = edge(snap(scene, size, size), line if not DRAFT else line / 2, shade, drop)
    if gain != 1:
        img = lit(img, gain)
    save(clear(img, share, **keep) if keep else img, 'door9_' + name, quality)


# ---------------------------------------------------------------- the door, from the outside in (radius 100)
def jamb(m):
    """The fixed ring in the wall: plain gunmetal with one lip of gold, and eight mouths that take the bolts."""
    dish([(104.6, -6), (104.6, 5), (105.4, 7), (107.5, 7.5), (108.5, 5.5), (110, 4.5), (119, 5.5), (120.5, 8), (124, 9), (126.5, 7), (127, -6)], m.gun, 160)
    hoop(106.2, 1.2, m.gold, 6.8)
    hoop(122.8, 1.5, m.bronze, 8.6)

    def mouth(i, x, z, a):
        d = -math.degrees(a)
        extrude([(-4, -9.5), (8, -11.5), (10.5, 0), (8, 11.5), (-4, 9.5)], 9, m.bronze, at=(cos(a) * 109, -5.5, sin(a) * 109), rot=(0, d, 0), bevel=1.8)
        extrude([(-6, -6), (3, -7), (5, 0), (3, 7), (-6, 6)], 4, m.steel, at=(cos(a) * 110, -10, sin(a) * 110), rot=(0, d, 0), bevel=1.2)
        ball(1.9, m.pale, at=(cos(a) * 110.5, -12, sin(a) * 110.5), detail=3)
    around(8, 110, mouth, rad(22.5))


def leaf(m):
    """The door's plate: a wide calm field of dark emerald enamel with four great stones in it."""
    dish([(59, -6), (59, 3), (61, 4), (96, 0.5), (98, -6)], m.enamel, 192)
    dish([(58.2, -6), (58.2, 4), (59, 6.4), (61.6, 6.8), (63, 5), (63.6, 2)], m.gold, 160)
    hoop(83.4, 0.6, m.gold, 2.2)
    stones = (m.ruby, m.sapphire)

    def rosette(i, x, z, a):
        dish([(8.6, 1.4), (10, 2.4), (12, 2.4), (13, 1), (13, -3)], m.brass, 72, at=(x, -2.4, z))
        around(16, 1, lambda j, px, pz, b: petal(x + px * 8.6, z + pz * 8.6, b, 3.6, 1.7, m.pale, 5), a)
        gem(8, 8, stones[i % 2], m.gold, x, z, 6.4, turn=a)
        for s in (-1, 1):
            petal(cos(a + s * 0.19) * 73, sin(a + s * 0.19) * 73, a + s * (math.pi / 2 + 0.1), 8, 2.4, m.gold, 3.4)
    around(4, 73, rosette)


def rim(m):
    """The dark bronze that holds the leaf together, and the eight clamps the bolts run through."""
    dish([(85.5, -4), (85.5, 3), (86.5, 5), (88.5, 5.5), (89.5, 4), (90, 3.2), (93.4, 3.2), (94, 4.6), (96, 6.6), (98.6, 6), (100, 3.5), (100.6, -4)], m.bronze, 192)
    dish([(89.8, 3.4), (93.6, 3.4)], m.gun, 192)
    hoop(86.6, 0.6, m.gold, 5.2)

    def clamp(i, x, z, a):
        d = -math.degrees(a)
        extrude([(-4.6, -8), (4.6, -9), (6, 0), (4.6, 9), (-4.6, 8), (-6, 0)], 7, m.bronze, at=(cos(a) * 75, -6, sin(a) * 75), rot=(0, d, 0), bevel=1.6)
        extrude([(-3, -4.4), (3, -4.8), (3, 4.8), (-3, 4.4)], 2, m.gun, at=(cos(a) * 75, -10, sin(a) * 75), rot=(0, d, 0), bevel=0.6)
        extrude([(-5, -7), (5, -7.6), (7, 0), (5, 7.6), (-5, 7)], 5, m.brass, at=(cos(a) * 92, -6.6, sin(a) * 92), rot=(0, d, 0), bevel=1.5)
        ball(1.8, m.pale, at=(cos(a) * 92, -10, sin(a) * 92), detail=3)
    around(8, 75, clamp, rad(22.5))


def bolt(m):
    """One bolt, lying to the right: its bar, its collar, its head."""
    cyl(4.1, 44, m.bright, rot=(0, 90, 0), bevel=0.8)
    cyl(4.4, 5, m.bright, at=(22.5, 0, 0), rot=(0, 90, 0), r2=3, bevel=0.8)
    for x in (-21, -13, 9, 12):
        torus(4.2, 0.9, m.gold, at=(x, 0, 0), rot=(0, 90, 0))
    cyl(5.2, 5, m.brass, at=(-17, 0, 0), rot=(0, 90, 0), bevel=1)


def ringa(m):
    """The first turning ring: a wide band of plain dark steel, its teeth black against the light in the seam round it."""
    dish([(37.6, -3), (37.6, 4), (38.4, 5), (40.2, 5), (41, 3.4), (50.6, 3.0), (51.4, 4.2), (53.2, 4.2), (54.2, 3), (54.4, -3)], m.steel, 192)
    around(40, 54.6, lambda i, x, z, a: extrude([(-1.4, -1.9), (2.2, -1.2), (2.2, 1.2), (-1.4, 1.9)], 5, m.gun, at=(x, -0.6, z), rot=(0, -math.degrees(a), 0), bevel=0.4))
    hoop(39.4, 0.8, m.gold, 5.2)

    def rivet(i, x, z, a):
        if i % 2:
            ball(1.5, m.gold, at=(x, -3.4, z), detail=3)
            return
        dish([(0, 2.2), (3, 2.2), (4, 1), (4.2, -2)], m.brass, 40, at=(x, -2.4, z))
        around(3, 1.35, lambda j, px, pz, b: ball(0.9, m.pale, at=(x + px, -5.2, z + pz), detail=3), a)
    around(12, 45.8, rivet)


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


# ---------------------------------------------------------------- the chamber (same units, the door's axis at 0, 0)
def slate(tone=1.0):
    def k(c):
        return '#%02X%02X%02X' % tuple(min(255, int(int(c[i:i + 2], 16) * tone)) for i in (1, 3, 5))
    return worked(k('#182830'), k('#3C5560'), k('#5F7C82'), k('#B5CCC4'), rough=0.62, coat=0.12, relief='pebble', strength=0.3, wear=0.9, dirt=0.9, soot='#070A0D', reach=7)


def lamp(at, power, color=(1.0, 0.56, 0.2), size=0.25):
    d = bpy.data.lights.new('l', 'POINT')
    d.energy, d.color, d.shadow_soft_size = power, color, size
    o = L.link(bpy.data.objects.new('l', d))
    o.location = V(*at)


def wedge(r0, r1, a0, a1, depth, mat, y, bevel=1.4):
    n = 6
    pts = [(cos(a0 + (a1 - a0) * i / n) * r1, sin(a0 + (a1 - a0) * i / n) * r1) for i in range(n + 1)]
    pts += [(cos(a1 + (a0 - a1) * i / n) * r0, sin(a1 + (a0 - a1) * i / n) * r0) for i in range(n + 1)]
    return extrude(pts, depth, mat, at=(0, -y, 0), bevel=bevel)


def heap(m, rnd, cx, cz, wide, high, y, coins, stones):
    """Gold poured on the floor: coins in a mound, stones and a few crystals on it."""
    coin = L.metal('#FFC53A', 0.18, coat=0.4)
    old = L.metal('#E09A28', 0.26, coat=0.3)
    jew = [m.ruby, m.emerald, m.sapphire, m.violet, m.amber]
    for i in range(coins):
        u = max(-1, min(1, rnd.gauss(0, 0.5)))
        top = high * (1 - u * u) ** 1.2
        t = rnd.random() ** 0.6
        cyl(4.4, 1.3, coin if i % 3 else old, at=(cx + u * wide, -y - 14 * (1 - t) + rnd.uniform(-3, 3), cz + top * t),
            rot=(rnd.uniform(5, 75), rnd.uniform(-35, 35), rnd.uniform(-40, 40)), bevel=0.35, sides=24)
    for i in range(stones):
        u = rnd.uniform(-0.75, 0.75)
        s = rnd.uniform(3.6, 6.4)
        gem(s, s * rnd.uniform(1, 1.25), jew[i % 5], m.gold, cx + u * wide, cz + high * (1 - u * u) * rnd.uniform(0.45, 0.95), y + 15, turn=rnd.uniform(-0.6, 0.6), claws=0)


def back(m):
    """The wall the door is let into, and to both sides niches full of finds."""
    rnd = seeded(11)
    tones = [slate(t) for t in (0.8, 0.95, 1.1, 1.0)]
    box(760, 4, 600, rig.material('mortar', '#0A0E11', rough=1.0), at=(0, 30, -40), bevel=0)
    for row in range(-9, 8):
        z = row * 34 + 6
        x = -380 + (row % 2) * 24
        while x < 380:
            w = rnd.uniform(44, 74)
            cx = x + w / 2
            niche = 200 - w / 2 < abs(cx) < 316 + w / 2 and -120 < z < 120
            if not niche and math.hypot(cx, z) > 122:
                box(w - 2.4, 12, 31.6, tones[rnd.randrange(4)], at=(cx, 20 + rnd.uniform(-1.5, 1.5), z), bevel=3.4)
            x += w
    # the collar round the door: carved wedges, every other one with a leaf and a stud
    n = 24
    for i in range(n):
        a0, a1 = TAU * (i + 0.03) / n, TAU * (i + 0.97) / n
        am = (a0 + a1) / 2
        wedge(128, 158, a0, a1, 16, tones[1 + i % 3], -4, 2.2)
        c, s = cos(am), sin(am)
        if i % 2:
            petal(c * 133, s * 133, am, 20, 5.2, tones[2], 12, 2.4)
            for k in (-1, 1):
                petal(c * 135, s * 135, am + k * 0.6, 13, 3.4, tones[2], 11.6, 1.8)
        else:
            dish([(0, 2.4), (5, 2.4), (6.6, 1), (6.8, -2)], m.brass, 40, at=(c * 143, -12, s * 143))
            gem(3.2, 3.2, m.emerald, m.gold, c * 143, s * 143, 15.4, sides=10, claws=4)
    hoop(160, 2.2, m.brass, 6)
    hoop(129.6, 1.6, m.brass, 13)
    # niches
    jew = [m.ruby, m.emerald, m.sapphire, m.violet, m.amber]
    for s in (-1, 1):
        box(104, 4, 250, rig.material('deep', '#0C1A1A', rough=0.9), at=(s * 258, 27, 0), bevel=0)
        for z in (-120, -44, 32, 108):
            box(112, 26, 6, L.wood('#2A1208', '#7A4320', axis='x', scale=0.6, rough=0.35), at=(s * 258, 10, z), bevel=1.4)
            box(112, 2.4, 3, m.brass, at=(s * 258, -4, z), bevel=0.8)
        for z in (-117, -41, 35):
            for k in range(4):
                x = s * (218 + k * 26)
                j = jew[rnd.randrange(5)]
                if rnd.random() < 0.6:
                    for q in range(4):
                        crystal(rnd.uniform(16, 40), rnd.uniform(3.4, 6), j, at=(x + rnd.uniform(-6, 6), 8, z), rot=(rnd.uniform(-8, 12), rnd.uniform(-28, 28), 0))
                else:
                    lathe([(9, 0), (9, 2), (4, 4), (3, 10), (6, 13), (6, 14)], m.brass, at=(x, 6, z), sides=32)
                    gem(9, 11, j, m.gold, x, z + 25, -2, claws=4)
            lamp((s * 258, -6, z + 62), 40)
        for x in (s * 200, s * 316):
            box(9, 22, 262, m.brass, at=(x, 6, 0), bevel=2.6)
    # flagstones and what lies on them
    box(760, 160, 8, slate(0.8), at=(0, -50, -176), bevel=1)
    for s in (-1, 1):
        heap(m, rnd, s * 214, -172, 96, 62, 20, 170, 9)
        lamp((s * 172, -46, 168), 420)
        lamp((s * 150, -60, -110), 260)
    lamp((0, -80, 190), 260, (1.0, 0.74, 0.42), 0.6)
    # the gold behind the door lights the collar from the gap at its rim
    around(10, 126, lambda i, x, z, a: lamp((x, -10, z), 16, (1.0, 0.6, 0.2), 0.1))


def column(m, x, tone):
    """Fluted brass between carved capitals, a vine of gold wound up it."""
    flutes = 14
    prof = [(15.5, -128), (15.5, 104)]
    lathe(prof, m.steel, at=(x, 0, 0), sides=64)
    for i in range(flutes):
        a = TAU * i / flutes
        if sin(a) < 0.35:
            tube([(x + cos(a) * 15.2, sin(a) * 15.2, -126), (x + cos(a) * 15.2, sin(a) * 15.2, 102)], 1.9, m.brass, smooth=False)
    pts = [(x + cos(t) * 18, sin(t) * 18, -122 + 220 * t / (3.5 * TAU)) for t in (3.5 * TAU * i / 150 for i in range(151))]
    tube(pts, 1.5, m.gold)
    for i in range(0, 150, 9):
        px, py, pz = pts[i]
        if py < 4:
            petal(px, pz, 0.9 if i % 2 else 2.4, 9, 2.6, m.gold, -py + 1, 1.2)
    for z, r in ((-128, 21), (-120, 18), (100, 18), (105, 20)):
        torus(r, 2.6, m.brass, at=(x, 0, z))
    # base
    lathe([(24, -150), (24, -140), (22, -137), (22, -132), (19, -129)], tone, at=(x, 0, 0), bevel=0.8)
    box(54, 54, 22, tone, at=(x, 0, -160), bevel=2.4)
    dish([(0, 2), (7.4, 2), (8.6, 0.6), (8.8, -2)], m.brass, 40, at=(x, -28, -160))
    gem(5, 5, m.ruby, m.gold, x, -160, 31.5, claws=6)
    # capital: two rows of leaves, a slab, a stone
    lathe([(17, 106), (19, 116), (26, 128), (27, 132)], m.brass, at=(x, 0, 0), sides=48)
    for row, (r, z, ln) in enumerate(((17.5, 107, 13), (20, 116, 14))):
        for i in range(-3, 4):
            a = rad(-90 + i * 26 + row * 13)
            tube([(x + cos(a) * r, sin(a) * r, z), (x + cos(a) * (r + 3), sin(a) * (r + 3), z + ln * 0.6), (x + cos(a) * (r + 7.5), sin(a) * (r + 7.5), z + ln * 0.92), (x + cos(a) * (r + 8.5), sin(a) * (r + 8.5), z + ln * 0.62)], 2.5, m.gold, radii=[1.2, 1.25, 0.9, 0.4])
    box(62, 58, 9, tone, at=(x, 0, 136), bevel=2)
    box(65, 60, 2.6, m.brass, at=(x, 0, 142), bevel=0.8)


def front(m):
    """The portal between us and the door: two columns, a carved arch, gold at their feet."""
    rnd = seeded(23)
    tone, light_ = slate(1.15), slate(1.35)
    for s in (-1, 1):
        column(m, s * 163, tone)
    # the arch: wedges with acanthus, brass beads on both edges
    n = 15
    for i in range(n):
        a0, a1 = rad(24 + 132 * (i + 0.03) / n), rad(24 + 132 * (i + 0.97) / n)
        am = (a0 + a1) / 2
        if i == n // 2:
            continue
        wedge(150, 180, a0, a1, 34, tone if i % 2 else light_, 0, 2)
        c, s = cos(am), sin(am)
        way = 1 if am < math.pi / 2 else -1
        petal(c * 154, s * 154, am + 0.35 * way, 20, 5, m.gold, 17, 2.4)
        curl(c * 170, s * 170, am + math.pi, 11, way, m.gold, 18, 1.0)
    for r, w in ((149.5, 1.9), (180.5, 2.2)):
        tube([(cos(t) * r, -17, sin(t) * r) for t in (rad(22 + 136 * i / 60) for i in range(61))], w, m.brass)
    # over the arch: a wall with a cornice
    k = 40
    pts = [(cos(rad(14 + 152 * i / k)) * 179, sin(rad(14 + 152 * i / k)) * 179) for i in range(k + 1)]
    extrude([*pts, (-196, 44), (-196, 236), (196, 236), (196, 44)], 20, tone, at=(0, 6, 0), bevel=1.5)
    box(404, 44, 9, light_, at=(0, 0, 232), bevel=2.4)
    box(410, 46, 3, m.brass, at=(0, 0, 226), bevel=0.9)
    for s in (-1, 1):
        dish([(0, 3), (13, 3), (15, 1), (15.4, -3)], m.brass, 64, at=(s * 160, -6, 192))
        around(10, 1, lambda i, px, pz, a: petal(s * 160 + px * 8, 192 + pz * 8, a, 9, 3, m.gold, 9), 0)
        gem(8, 8, m.sapphire, m.gold, s * 160, 192, 13, claws=6)
    # keystone
    extrude([(-15, -27), (15, -27), (21, 22), (-21, 22)], 44, light_, at=(0, 0, 166), bevel=3)
    extrude([(-11, -21), (11, -21), (15, 16), (-15, 16)], 5, m.brass, at=(0, -24, 167), bevel=1.6)
    gem(9.5, 12, m.emerald, m.gold, 0, 166, 32, sides=14, claws=6)
    for s in (-1, 1):
        curl(s * 28, 158, math.pi / 2, 17, -s, m.gold, 18, 1.5)
        heap(m, rnd, s * 150, -178, 62, 46, 34, 260, 9)
    lamp((-120, -110, 60), 200, (1.0, 0.8, 0.5), 0.5)
    lamp((120, -110, 60), 110, (1.0, 0.8, 0.5), 0.5)
    lamp((0, -20, -20), 240, (1.0, 0.7, 0.3), 0.6)


# ---------------------------------------------------------------- the desk below: frames that the page stretches (border-image)
def slab(w, h, r):
    pts = []
    for cx, cz, a in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        pts += [(cx + cos(rad(a + 90 * i / 8)) * r, cz + sin(rad(a + 90 * i / 8)) * r) for i in range(9)]
    return pts


def loop(w, h, r, thick, mat, y):
    tube([(x, -y, z) for x, z in slab(w, h, r)], thick, mat, closed=True, smooth=False)


def panel(m):
    """The desk: walnut, a moulding of brass, wine-red felt let into it, a leaf of brass on each corner."""
    walnut = worked('#2A1208', '#6A3718', '#8E5226', '#C48A50', rough=0.3, coat=0.7, grain='x', wear=0.8, scale=0.6)
    felt = worked('#20060E', '#3E0C1A', '#4C1222', rough=0.95, coat=0.0, relief='fine', strength=0.35, wear=0, dirt=0.75, soot='#0C0206', reach=16, scale=2)
    extrude(slab(236, 236, 16), 8, walnut, at=(0, 2, 0), bevel=2.4)
    extrude(slab(212, 212, 10), 3, felt, at=(0, -2.6, 0), bevel=0.2)
    loop(235, 235, 16, 1.5, m.brass, 1)
    loop(213, 213, 10, 2.1, m.brass, 3.6)
    loop(208, 208, 8, 0.5, m.gold, 4.4)
    for sx in (-1, 1):
        for sz in (-1, 1):
            c = math.atan2(sz, sx)
            x, z = sx * 103, sz * 103
            dish([(0, 3), (8, 3), (9.6, 1), (10, -3)], m.brass, 48, at=(x, -5, z))
            gem(4.4, 4.4, m.emerald, m.gold, x, z, 9.4, claws=6)
            for d in (-1, 1):
                b = math.atan2(-sz, 0) if d > 0 else math.atan2(0, -sx)
                petal(x + cos(b) * 8, z + sin(b) * 8, b, 17, 3.6, m.gold, 5.4, 1.6)
                petal(x + cos(c + d * 0.6) * 5, z + sin(c + d * 0.6) * 5, c + d * 0.6, 9, 2.6, m.gold, 5.4, 1.4)


def tray(m):
    """A shallow tray of brass lined with emerald velvet: the keys lie in it."""
    velvet = worked('#03201A', '#0A4436', '#0E5A46', rough=0.9, coat=0.0, relief='fine', strength=0.3, wear=0, dirt=0.85, soot='#010C08', reach=14, scale=2)
    extrude(slab(234, 94, 14), 3, velvet, at=(0, 4, 0), bevel=0.2)
    for wd, hh, rr, t, mat, y in ((233, 93, 15, 3.0, m.brass, 0), (226, 86, 12, 1.0, m.gold, 1.6), (237.4, 97.4, 16, 0.9, m.gold, 0)):
        loop(wd, hh, rr, t, mat, y)
    for sx in (-1, 1):
        for sz in (-1, 1):
            ball(2.6, m.pale, at=(sx * 112, -2.4, sz * 42), detail=4)


def medal(m):
    """A round seat of brass for a button: a cup of dark enamel under a rim with beads."""
    dish([(0, 0), (34, 0), (37, 1.5), (39, 5.4), (43, 6.4), (47, 5), (48.5, 1), (48.6, -5)], m.brass, 128)
    dish([(0, 0.4), (34.6, 0.4)], m.enamel, 128)
    rope(43, 1.2, m.gold, 7, 46)
    hoop(37.4, 1.0, m.pale, 4.6)
    for i in range(4):
        a = rad(45 + 90 * i)
        gem(2.6, 2.6, m.ruby, m.gold, cos(a) * 43, sin(a) * 43, 9.4, sides=8, claws=4)


def desk(name, w, h, view, build, quality=80):
    scene = studio(view, 24, dim=0.8)
    build(Mats())
    save(edge(snap(scene, w, h), 1.2), 'desk9_' + name, quality)


def chamber(name, w, h, wide, cz, build, opaque, quality, dim, samples=16):
    """A picture of the room: `wide` units across, its middle cz units above the door's axis."""
    scene = studio(max(wide, wide * h / w), samples, dim=dim)
    scene.cycles.adaptive_threshold = 0.08
    build(Mats())
    scene.camera.location.z += cz * U
    img = snap(scene, w, h, opaque)
    save(img if opaque else edge(img, 1.2, 0.5, 5), 'room9_' + name, quality, opaque)


def hoard(m):
    """What lies behind the door: a deep heap of thick coins with big cut stones, a goblet and a crown, lit from within."""
    rnd = seeded(5)
    gold, old, deep = L.metal('#FFBE3A', 0.2, coat=0.4), L.metal('#D98E22', 0.28, coat=0.3), L.metal('#8A4A12', 0.4)
    dish([(0, 0), (70, 0)], rig.material('hollow', '#1A0A04', rough=1.0), 64, at=(0, 34, 0))

    def coin(x, y, z, size, mat, tip, lean, spin):
        def make():
            dish([(0, 1.5), (3.9, 1.5), (4.3, 2.1), (5.0, 2.1), (5.3, 1.6), (5.3, -1.6), (5.0, -2.1), (0, -2.1)], mat, 36)
            pts = [(cos(TAU * k / 10 + 1.57) * (2.7 if k % 2 == 0 else 1.25), sin(TAU * k / 10 + 1.57) * (2.7 if k % 2 == 0 else 1.25)) for k in range(10)]
            extrude(pts, 0.8, mat, at=(0, -1.7, 0), bevel=0.2)
        parts = L.collect(make)
        o = L.group(parts, at=(x, y, z), rot=(tip, spin, lean))
        o.scale = (size, size, size)
    # from the back to the front the coins grow brighter; none stands upright, each leans on those below it
    for layer, (n, y, mats) in enumerate(((70, 24, (deep, old)), (70, 14, (old, gold, deep)), (58, 5, (gold, old, gold)))):
        for i in range(n):
            a = i * 2.39996 + layer
            r = 67 * math.sqrt((i + 0.5) / n)
            coin(cos(a) * r + rnd.uniform(-3, 3), y + rnd.uniform(-3, 3), sin(a) * r + rnd.uniform(-3, 3), rnd.uniform(1.3, 1.65), mats[i % len(mats)],
                 rnd.uniform(-52, 12), rnd.uniform(-34, 34), rnd.uniform(0, 72))
    jew = (m.ruby, m.sapphire, m.emerald, m.violet, m.ruby, m.emerald, m.amber, m.sapphire)
    for i in range(13):
        a, r = i * 2.39996 + 0.5, 60 * math.sqrt((i + 0.9) / 13)
        k = rnd.uniform(7.5, 10.5)
        gem(k, k * rnd.uniform(1, 1.25), jew[i % 8], m.gold, cos(a) * r, sin(a) * r, 9, turn=rnd.random() * 3, sides=8, claws=4)
    # the crown, tipped back, and the goblet lying across
    def crown():
        lathe([(15, -4), (16, -3), (16, 3), (15, 4)], m.gold, sides=64)
        for k in range(8):
            a = TAU * k / 8
            c, s_ = cos(a) * 15.6, sin(a) * 15.6
            extrude([(-4.6, 3), (4.6, 3), (0, 16)], 1.6, m.gold, at=(c, s_, 0), rot=(0, 0, 90 + math.degrees(a)), bevel=0.5)
            ball(2.1, m.pale, at=(c, s_, 17.4), detail=3)
            ball(1.9, m.ruby if k % 2 else m.sapphire, at=(cos(a) * 16.6, sin(a) * 16.6, 0), detail=3)
    L.group(L.collect(crown), at=(-24, -20, 24), rot=(24, -14, 0))

    def goblet():
        lathe([(0.1, -20), (9, -20), (9.4, -18.6), (3, -16), (2, -12), (3.6, -9), (2, -6), (4, -3), (10, 2), (12, 9), (12.6, 18), (13.4, 18.6), (12, 18.6), (11, 9), (0.1, 3)], m.gold, sides=64)
        around(8, 11.6, lambda i, x, z, a: ball(1.9, (m.emerald, m.ruby)[i % 2], at=(x, z, 8), detail=3))
    L.group(L.collect(goblet), at=(27, -16, -25), rot=(24, 52, 0))
    lamp((4, -60, 10), 95, (1, 0.74, 0.36), 0.5)
    lamp((-30, 10, -20), 60, (1, 0.5, 0.15), 0.3)
    lamp((34, 10, 30), 60, (1, 0.5, 0.15), 0.3)


PARTS = dict(
    jamb=(1000, 1.30, jamb, dict(shade=0.45, drop=6, inside=104.3)),
    leaf=(800, 1.02, leaf, dict(line=0)),
    rim=(820, 1.04, rim, dict(shade=0.5, drop=4, outside=101.1)),
    bolt=(200, 0.27, bolt, dict(shade=0.45, line=1.2)),
    ringa=(480, 0.62, ringa, dict(shade=0.15, line=1.0)),
    ringb=(320, 0.40, ringb, dict(shade=0.45, line=1.0)),
    core=(200, 0.23, core, dict(line=0.8)),
    wheel=(400, 0.48, wheel, dict(shade=0.5, line=1.2)),
    keyhole=(150, 0.155, keyhole, dict(shade=0.45, line=1.0)),
    hoard=(480, 0.68, hoard, dict(line=0, quality=80)),
)

ROOMS = dict(
    back=(1400, 1073, 700, -8, back, True, 74, 0.34),
    front=(1200, 1260, 400, 30, front, False, 78, 0.6),
)

def gems(m):
    dish([(0, 0), (90, 0)], m.gun)
    for i, j in enumerate((m.ruby, m.emerald, m.sapphire, m.amber, m.violet, m.diamond)):
        gem(6, 6, j, m.gold, -45 + i * 18, 14, 6)
        gem(6, 7.5, j, m.gold, -45 + i * 18, -14, 6, claws=4, turn=0.3)


DESK = dict(
    gems=(900, 500, 110, gems),
    panel=(480, 480, 240, panel),
    tray=(480, 200, 240, tray),
    medal=(260, 260, 100, medal),
)

if __name__ == '__main__':
    for job in sys.argv[1:] or [*PARTS, *ROOMS, *DESK]:
        if job in DESK:
            desk(job, *DESK[job])
            continue
        if job in ROOMS:
            chamber(job, *ROOMS[job])
            continue
        size, share, fn, kw = PARTS[job]
        part(job, size, share, fn, **kw)
