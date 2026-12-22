"""The treasure chest, as frames of its lid swinging: src/assets/chest/<state>.webp.

They share one camera and one footing, so showing them one after another is the lid moving:
closed, peek (the lid hopping), ajar, swing, high, open and over (past open, before it settles).

    python art/chests.py [closed ajar open ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402
from PIL import Image, ImageChops, ImageDraw, ImageFilter  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
from hammers_lib import (U, V, ball, box, crystal, cyl, extrude, glow, group, jewel, metal, rivet,  # noqa: E402
                         set_gem, torus, tube)

SIZE = 384
ANGLES = dict(closed=0.0, peek=-7.0, ajar=-19.0, swing=-50.0, high=-82.0, open=-108.0, over=-122.0)
VIEW = 152
SCRATCH = os.environ.get('GEAR_SCRATCH', '/tmp/claude-0/s/834942362517/scratchpad/v3/gear')

W, D = 98, 58  # footprint
FLOOR, RIM = -49, -5  # bottom of the box and its mouth
R = D / 2  # the lid is a half barrel


class Mats:
    def __init__(self):
        self.gold = metal('#FFBE1E', 0.2, coat=0.4)
        self.pale = metal('#FFDF6E', 0.11, coat=0.5)
        self.deep = metal('#C9820E', 0.34, 'hammered', 0.4)
        self.wood = L.wood('#2C0D02', '#7E340A', axis='x', scale=0.8, rough=0.42)
        self.wood.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value = 0.15
        self.velvet = rig.material('velvet', '#0B5C60', rough=0.7, emit='#0B5C60', emit_strength=0.1)
        self.ruby = rig.gem('ruby', '#F0103C', glow=0.3)
        self.sapphire = rig.gem('sapphire', '#1668FF', glow=0.4)
        self.emerald = rig.gem('emerald', '#08D870', glow=0.35)
        self.amethyst = rig.gem('amethyst', '#A23CFF', glow=0.4)
        self.diamond = rig.gem('diamond', '#7FE6FF', glow=0.45)


def half_barrel(r, length, mat, centre, bevel=2.0, segs=28):
    """The top half of a cylinder lying along X."""
    bm = bmesh.new()
    ends = []
    for x in (-length / 2, length / 2):
        ends.append([bm.verts.new(V(x, r * math.cos(math.pi * i / segs), r * math.sin(math.pi * i / segs)))
                     for i in range(segs + 1)])
    a, b = ends
    for i in range(segs):
        bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    bm.faces.new((a[segs], a[0], b[0], b[segs]))
    bm.faces.new(list(reversed(a)))
    bm.faces.new(b)
    obj = L.mesh_obj('barrel', bm, mat, True, bevel)
    obj.location = V(*centre)
    return obj


def arc_points(r, x, centre_y, z0=0.0, n=13, a0=0.0, a1=math.pi):
    return [(x, centre_y + r * math.cos(a0 + (a1 - a0) * i / (n - 1)), z0 + r * math.sin(a0 + (a1 - a0) * i / (n - 1)))
            for i in range(n)]


def arc_strap(m, x, width, r, centre_y):
    """A gold band following the curve of the lid."""
    half_barrel(r, width, m.gold, (x, centre_y, 0), bevel=1.6)
    for edge in (-width / 2, width / 2):
        tube(arc_points(r, x + edge, centre_y), 1.3, m.pale)
    for a in (0.14, 0.33, 0.5, 0.67, 0.86):
        rivet(m.pale, (x, centre_y + (r + 0.6) * math.cos(math.pi * a), (r + 0.6) * math.sin(math.pi * a)), 2.2)


def curl(mat, x, y, zz, sx, sz, k=1.0):
    pts = [(0, 0), (7, 1), (10, 6), (7, 10), (3, 8), (4, 5), (6, 6)]
    tube([(x + sx * px * k, y, zz + sz * pz * k) for px, pz in pts], 1.15 * k, mat,
         radii=[1.2, 1.1, 1.0, 0.9, 0.8, 0.6, 0.4])


def lid(m):
    """Built around the hinge line (back edge of the mouth), lid shut."""
    def make():
        half_barrel(R, W - 4, m.wood, (0, -R, 0), bevel=2.4)
        # plank seams
        for a in (0.3, 0.5, 0.7):
            y, zz = -R + (R + 0.1) * math.cos(math.pi * a), (R + 0.1) * math.sin(math.pi * a)
            tube([(-W / 2 + 3, y, zz), (W / 2 - 3, y, zz)], 0.55, m.velvet)
        for x in (-29, 29):
            arc_strap(m, x, 10, R + 1.6, -R)
        for s in (-1, 1):
            x = s * (W / 2 - 3)
            half_barrel(R + 2.2, 8, m.gold, (x, -R, 0), bevel=2)
            for edge in (-4, 4):
                tube(arc_points(R + 2.3, x + edge, -R), 1.4, m.pale)
            # crest on each end of the barrel
            set_gem(7.5, 7.5, m.sapphire, m.pale, at=(s * (W / 2 + 1.6), -R, 11), rot=(0, 0, 90 * s), claws=4)
        # spine ridge and a jewel on the crown
        tube([(-W / 2 + 4, -R, R + 0.4), (W / 2 - 4, -R, R + 0.4)], 2.0, m.gold)
        for x, stone in ((-15, m.emerald), (15, m.amethyst), (-41, m.ruby), (41, m.ruby)):
            y, zz = -R - (R + 0.8) * 0.71, (R + 0.8) * 0.71
            set_gem(4.0, 4.0, stone, m.pale, at=(x, y, zz), rot=(-45, 0, 0), claws=4)
        for s in (-1, 1):
            curl(m.gold, s * 9, -D + 1.2, 6, s, 1, 0.95)
        # rim around the lid's mouth
        for y in (-1.5, -D + 1.5):
            box(W + 1, 6, 7, m.gold, at=(0, y, 2.5), bevel=1.8)
        for s in (-1, 1):
            box(7, D, 7, m.gold, at=(s * (W / 2 - 2.5), -R, 2.5), bevel=1.8)
        for i in range(9):
            rivet(m.pale, (-40 + i * 10, -D - 1.6, 2.5), 1.7)
        # hasp over the lock
        extrude([(-10, 8), (10, 8), (10, -3), (0, -9), (-10, -3)], 4, m.gold, at=(0, -D - 2.4, 3), bevel=1.4)
        rivet(m.pale, (0, -D - 4.8, 3), 2.6)
        # lining, seen when the lid stands open
        box(W - 14, D - 12, 2.5, m.velvet, at=(0, -R, -0.4), bevel=0.6)
        for y in (-7, -D + 7):
            tube([(-W / 2 + 9, y, -2.4), (W / 2 - 9, y, -2.4)], 1.5, m.pale)
        for s in (-1, 1):
            tube([(s * (W / 2 - 9), -7, -2.4), (s * (W / 2 - 9), -D + 7, -2.4)], 1.5, m.pale)
        jewel(8, 8, m.ruby, at=(0, -R, -3), rot=(90, 0, 0))
        torus(10, 1.6, m.pale, at=(0, -R, -2.6))

    return L.collect(make)


def base(m):
    h = RIM - FLOOR
    mid = (RIM + FLOOR) / 2
    box(W - 5, 7, h, m.wood, at=(0, -R + 4, mid), bevel=2)
    box(W - 5, 7, h, m.wood, at=(0, R - 4, mid), bevel=2)
    for s in (-1, 1):
        box(7, D - 6, h, m.wood, at=(s * (W / 2 - 6), 0, mid), bevel=2)
    box(W - 8, D - 8, 5, m.velvet, at=(0, 0, FLOOR + 3), bevel=1)
    for y in (-R + 0.6, R - 0.6):
        for dz in (15, 28):
            tube([(-W / 2 + 6, y, FLOOR + dz), (W / 2 - 6, y, FLOOR + dz)], 0.55, m.velvet)
    # top and bottom mouldings
    for zz, t in ((RIM - 2.0, 6), (FLOOR + 3.0, 7)):
        for s in (-1, 1):
            box(W + 2, 7, t, m.gold, at=(0, s * (R - 2.5), zz), bevel=2)
            box(7, D + 2, t, m.gold, at=(s * (W / 2 - 2.5), 0, zz), bevel=2)
        for i in range(9):
            if zz < RIM - 10 or i != 4:
                rivet(m.pale, (-40 + i * 10, -R - 6.4, zz), 1.8)
    # straps and corner posts
    for x in (-29, 29):
        for s in (-1, 1):
            box(8, 4, h, m.gold, at=(x, s * (R + 0.2), mid), bevel=1.6)
        for dz in (12, 21, 30):
            rivet(m.pale, (x, -R - 2.6, FLOOR + dz), 2.2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(8.5, 8.5, h + 1, m.gold, at=(sx * (W / 2 - 3), sy * (R - 3), mid), bevel=3)
            ball(6.4, m.deep, at=(sx * (W / 2 - 4), sy * (R - 4), FLOOR - 3), scale=(1, 1, 0.8))
            ball(4.4, m.pale, at=(sx * (W / 2 - 3), sy * (R - 3), RIM + 1))
        set_gem(3.6, 5.0, m.sapphire, m.pale, at=(sx * (W / 2 - 3), -R - 3.4, mid), claws=0)
        # end handles
        torus(10, 2.4, m.pale, at=(sx * (W / 2 + 1.5), 0, mid + 2), rot=(0, 90, 0), scale=(0.8, 1.2, 1))
        set_gem(5, 5, m.ruby, m.gold, at=(sx * (W / 2 - 0.5), 0, mid + 12), rot=(0, 0, 90 * sx), claws=0)
    # filigree on the front panels
    for s in (-1, 1):
        cx = s * 15.5
        for sx in (-1, 1):
            curl(m.gold, cx, -R - 1.4, FLOOR + 21, sx, 1, 0.8)
            curl(m.gold, cx, -R - 1.4, FLOOR + 20, sx, -1, 0.8)
        set_gem(3.2, 3.2, m.amethyst, m.pale, at=(cx, -R - 2, FLOOR + 20.5), claws=0)
    # the jewelled lock
    plate = [(-14, 13), (14, 13), (16, 0), (10, -11), (0, -17), (-10, -11), (-16, 0)]
    extrude(plate, 6, m.pale, at=(0, -R - 3, mid + 3), bevel=2.6)
    extrude([(x * 0.78, zz * 0.78) for x, zz in plate], 6, m.deep, at=(0, -R - 4.6, mid + 3), bevel=1.6)
    set_gem(8.6, 10.0, m.diamond, m.gold, at=(0, -R - 8, mid + 3.5), claws=4)
    for x, zz in ((-11.5, 12), (11.5, 12), (0, -11)):
        rivet(m.ruby, (x, -R - 7, mid + zz), 2.2)


def coin(m, at, rot, r=6.4):
    c = cyl(r, 2.3, m.gold, at=at, rot=rot, bevel=0.7, sides=24)
    t = torus(r * 0.62, 0.55, m.pale, at=(0, 0, 1.3))
    t.parent = c


def treasure(m, heap):
    """Coins and gems; heap = how high the pile rises above the mouth."""
    rnd = L.seeded(21)
    half_w, half_d = W / 2 - 13, R - 10
    # a gold bed, so no gap shows through the pile
    ball(1, m.deep, at=(0, 0, RIM - 9), scale=(half_w + 3, half_d + 2, 8 + heap * 0.7))
    for _ in range(190):
        x, y = rnd.uniform(-half_w, half_w), rnd.uniform(-half_d, half_d)
        dome = max(0.0, 1 - (x / (half_w + 6)) ** 2 - (y / (half_d + 8)) ** 2)
        coin(m, (x, y, RIM - 7 + dome * (heap + 5) + rnd.uniform(-1.5, 2.5)),
             (rnd.uniform(-32, 32), rnd.uniform(-32, 32), rnd.uniform(0, 360)))
    if heap > 6:
        for x, y, zz, rx, stone in ((-24, -8, 9, 7.5, m.ruby), (20, -10, 10, 8.0, m.emerald),
                                    (-4, -2, 17, 9.5, m.diamond), (31, 4, 5, 6.0, m.amethyst),
                                    (-34, 6, 2, 5.5, m.sapphire), (9, -17, 4, 5.5, m.amethyst)):
            jewel(rx, rx, stone, at=(x, y, RIM + zz), rot=(rnd.uniform(-35, -10), rnd.uniform(-20, 20), 0))
        for x, a, l, stone in ((14, 18, 25, m.sapphire), (-17, -24, 21, m.amethyst), (26, 34, 17, m.diamond)):
            crystal(l, 6, stone, at=(x, 8, RIM + 1), rot=(0, a, 0))
        # a string of pearls spilling over the front
        pearl = rig.material('pearl', '#FFF2F8', metal=0.3, rough=0.12, coat=1.0, emit='#FFE8F4', emit_strength=0.12)
        for i in range(13):
            t = i / 12
            ball(2.6, pearl, at=(14 + t * 22, -R - 1 - math.sin(t * math.pi) * 6, RIM + 4 - math.sin(t * math.pi) * 17),
                 detail=3)


def spill(img, at, size, tilt, strength):
    """Warm light pouring out of the mouth: a soft ellipse screened over the art."""
    mask = Image.new('L', img.size)
    w, h = size
    ImageDraw.Draw(mask).ellipse((at[0] - w / 2, at[1] - h / 2, at[0] + w / 2, at[1] + h / 2), fill=strength)
    mask = mask.rotate(-tilt, center=at).filter(ImageFilter.GaussianBlur(13))
    light = Image.new('RGBA', img.size, (255, 214, 82, 255))
    light.putalpha(mask)
    a = img.getchannel('A')
    lit = ImageChops.screen(img.convert('RGB'), Image.composite(light.convert('RGB'), Image.new('RGB', img.size), mask))
    out = lit.convert('RGBA')
    out.putalpha(a)
    under = light
    under.alpha_composite(out)
    return under


def chest(state):
    scene = rig.reset(view=VIEW * U, tilt=21.0)
    m = Mats()
    # a low front softbox, so the flat front gold reads yellow rather than reflecting the orange horizon
    rig._area((1.5, -6, -0.5), 62, (1.0, 0.95, 0.84), 4.0).name = 'front'
    angle = ANGLES[state]
    low = state in ('peek', 'ajar')  # only a crack of the hoard shows

    def body():
        base(m)
        if state != 'closed':
            treasure(m, 4 if low else 13)
        parts = lid(m)
        group(parts, at=(0, R, RIM), rot=(angle, 0, 0))
        if state != 'closed':
            shine = glow('#FFC02A', 2.6 if low else 1.1)
            box(W - 18, D - 18, 3, shine, at=(0, 0, RIM - 9), bevel=0.5)
            if low:
                # a bar of light in the gap under the lid
                tube([(-W / 2 + 10, -R + 8, RIM + 1.5), (W / 2 - 10, -R + 8, RIM + 1.5)], 1.5, glow('#FFE060', 2.6))
            lamp = bpy.data.lights.new('inner', 'POINT')
            lamp.energy = dict(peek=9, ajar=14, swing=22).get(state, 26)
            lamp.color = (1.0, 0.72, 0.25)
            lamp.shadow_soft_size = 0.4
            o = L.link(bpy.data.objects.new('inner', lamp))
            o.location = V(0, -6, RIM + (5 if low else 30))

    parts = L.collect(body)
    # the lamp is not an empty's child: it already sits over the mouth
    group([p for p in parts if p.type != 'LIGHT'], at=(0, 0, 0), rot=(0, 0, 17))
    for o in scene.collection.objects:
        if o.parent is None and o.type != 'CAMERA' and o.type != 'LIGHT':
            o.location.z += 1 * U
    post = None
    spills = dict(peek=(0.4, (190, 200), (232, 16), 4.0, 170), ajar=(0.5, (190, 196), (236, 30), 4.0, 215),
                  swing=(0.5, (202, 190), (224, 86), 4.0, 185), high=(0.45, (208, 196), (214, 92), 2.0, 150),
                  open=(0.4, (210, 214), (210, 62), 0.0, 120), over=(0.4, (212, 214), (206, 58), 0.0, 120))
    if state in spills:
        bloom, at, size, tilt, strength = spills[state]
        post = lambda img: spill(L.bloom(img, bloom, 0.022, 215), at, size, tilt, strength)  # noqa: E731
    path, img = L.finish('chest/' + state, SIZE, outline=1.8, quality=82, samples=40, post=post)
    print('CHEST', state, img.getchannel('A').point(lambda v: 255 if v > 120 else 0).getbbox(),
          os.path.getsize(path), flush=True)


if __name__ == '__main__':
    for s in sys.argv[1:] or list(ANGLES):
        chest(s)
    have = [os.path.join(rig.ASSETS, 'chest', n + '.webp') for n in ('closed', 'ajar', 'open')]
    L.sheet([p for p in have if os.path.exists(p)], os.path.join(SCRATCH, 'chests.png'), cell=384, cols=3)
