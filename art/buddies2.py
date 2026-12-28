"""Buddies of version 8, in parts: src/assets/buddy/<id>_<part>.webp and the scenes' pictures in buddyhatch/.

Everything is modelled once in its idle pose, feet at (0,0), 100 units tall, facing right. A part is then
rendered alone; `under` names those whose shadow falls on it. The boxes and joints go to src/buddy/cast/_boxes.ts.

    python art/buddies2.py black [id ...]         silhouettes, quick
    python art/buddies2.py look <id>              the whole figure, quick
    python art/buddies2.py parts <id> [part ...]  finals; `rest` for those not there yet
    python art/buddies2.py effects | trail | ghosts       the small extras of the tricks
    python art/buddies2.py hatch <id>             the pictures of the hatching scene
    python art/buddies2.py boxes                  writes _boxes.ts from what was rendered
"""
import contextlib
import json
import math
import os
import random
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Vector  # noqa: E402
from PIL import Image, ImageChops, ImageFilter  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import skins_lib as K  # noqa: E402
from hammers_lib import (U, ball, box, crystal, cyl, extrude, gear, glow, lathe, rivet, set_gem,  # noqa: E402
                         smooth_lathe, torus, tube, worked)

SCRATCH = os.environ.get('GEAR_SCRATCH', os.path.join(tempfile.gettempdir(), 'buddies'))
BOXES = os.path.join(rig.ROOT, 'art', 'buddies2.json')
PX = 4.48            # pixels to a unit: a figure of 448
VIEW = 170           # units across the camera
AT = (0, 0, -52)     # where the feet stand for the camera
TILT = 8.0


# ---------------------------------------------------------------- a figure in parts
class Figure:
    def __init__(self, turn):
        self.parts = {}
        self.points = {}
        self.turn = turn
        self.root = L.group([], at=AT, rot=(0, 0, turn))
        self.flat = L.group([], at=AT)

    def see(self, p, flat=False):
        """A point of the model as drawn units: x right, y down, feet at (0,0)."""
        a = 0 if flat else math.radians(self.turn)
        x, y, z = p
        wx, wy = x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a)
        t = math.radians(TILT)
        return round(wx, 2), round(-(z * math.cos(t) + wy * math.sin(t)), 2)

    @contextlib.contextmanager
    def part(self, name, joint, flat=False, under=()):
        """flat = faces the camera squarely, so it may turn; under = parts whose shadow falls on it. Never one
        that sits inside it: its joint would come out black."""
        before = set(bpy.context.scene.collection.objects)
        yield
        new = [o for o in bpy.context.scene.collection.objects if o not in before]
        for o in new:
            if o.parent is None:
                o.parent = self.flat if flat else self.root
        self.parts[name] = {'objs': new, 'joint': self.see(joint, flat), 'under': under}

    def point(self, name, p, flat=False):
        self.points[name] = self.see(p, flat)


def show(fig, name):
    """Only this part (or these) for the camera; the ones that shade it stay for the light."""
    mine = {name} if isinstance(name, str) else set(name)
    shade = fig.parts[name]['under'] if isinstance(name, str) else ()
    for n, part in fig.parts.items():
        for o in part['objs']:
            o.visible_camera = n in mine
            o.hide_render = n not in mine and n not in shade


def bounds(objs):
    bpy.context.view_layer.update()
    cam = bpy.context.scene.camera
    inv = cam.matrix_world.inverted()
    pts = [inv @ (o.matrix_world @ Vector(c)) for o in objs if o.type != 'EMPTY' for c in o.bound_box]
    return min(p.x for p in pts) / U, max(p.x for p in pts) / U, min(p.y for p in pts) / U, max(p.y for p in pts) / U


def shoot(objs, px, samples, pad=5):
    """The camera's picture cut to these objects, and the pixel its corner has in the whole frame."""
    scene = bpy.context.scene
    size = int(round(VIEW * px))
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.cycles.samples = samples
    x0, x1, y0, y1 = bounds(objs)
    x0, x1 = (max(0, min(1, (v + VIEW / 2) / VIEW)) for v in (x0 - pad, x1 + pad))
    y0, y1 = (max(0, min(1, (v + VIEW / 2) / VIEW)) for v in (y0 - pad, y1 + pad))
    r = scene.render
    r.use_border, r.use_crop_to_border = True, True
    r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = x0, x1, y0, y1
    with tempfile.TemporaryDirectory() as tmp:
        r.filepath = os.path.join(tmp, 'r.png')
        bpy.ops.render.render(write_still=True)
        img = Image.open(r.filepath).convert('RGBA')
        img.load()
    left = int(size * x0)
    top = size - int(size * y1)
    return img, left, top


def keyline(img, px=1.5, strength=0.92):
    a = img.getchannel('A')
    grown = a.filter(ImageFilter.MaxFilter(3))
    if px > 1.6:
        grown = grown.filter(ImageFilter.MaxFilter(3))
    grown = grown.filter(ImageFilter.GaussianBlur(0.6)).point(lambda v: int(min(255, v * 1.12) * strength))
    base = Image.new('RGBA', img.size, (*rig.INK, 0))
    base.putalpha(ImageChops.lighter(grown, a.point(lambda v: int(v * strength))))
    base.alpha_composite(img)
    return base


def feet(px):
    """The frame pixel of (0,0)."""
    size = int(round(VIEW * px))
    t = math.radians(TILT)
    return size / 2, size / 2 - AT[2] * math.cos(t) * px


def trim(img, left, top, px, margin=3):
    a = img.getchannel('A').point(lambda v: 255 if v > 6 else 0)
    b = a.getbbox()
    b = (b[0] - margin, b[1] - margin, b[2] + margin, b[3] + margin)
    cut = img.crop(b)
    fx, fy = feet(px)
    return cut, [round((left + b[0] - fx) / px, 2), round((top + b[1] - fy) / px, 2),
                 round((b[2] - b[0]) / px, 2), round((b[3] - b[1]) / px, 2)]


def save(img, name, quality=82):
    path = os.path.join(rig.ASSETS, name + '.webp')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, 'WEBP', quality=quality, alpha_quality=88, method=6)
    return os.path.getsize(path)


def start(turn):
    rig.reset(view=VIEW * U, tilt=TILT)
    # a soft light into the faces: they look a little away from the key
    rig._area((1.2, -6, 0.6), 85, (1.0, 0.95, 0.86), 2.6)
    return Figure(turn)


# ---------------------------------------------------------------- materials and small things
def copper():
    return worked('#A04018', '#F0824A', '#FFA26A', '#FFE0C0', metal=0.82, rough=0.27, coat=0.5, relief='hammered',
                  strength=0.10, wear=0.7, dirt=0.45)


def brass(rough=0.2, dirt=0.6):
    return worked('#7A4408', '#F2AE2E', '#FFD35C', '#FFF3C0', metal=1, rough=rough, coat=0.4, wear=0.8, dirt=dirt)


def steel():
    return worked('#4A5563', '#C4D0DC', '#EEF5FA', '#FFFFFF', metal=1, rough=0.16, coat=0.3, wear=0.5, dirt=0.5)


def hide(color, dark, light):
    return worked(dark, color, light, light, rough=0.55, coat=0.25, relief='pebble', strength=0.12, wear=0.4, dirt=0.6)


def enamel(color, dark, light, rough=0.14):
    return worked(dark, color, light, light, metal=0.05, rough=rough, coat=1.0, wear=0.25, dirt=0.4)


class Face:
    def __init__(self):
        self.ink = rig.material('ink', '#22100E', rough=0.16, coat=1.0)
        self.white = rig.material('white', '#FFFDF6', rough=0.12, coat=1.0, emit='#FFF6E4', emit_strength=0.22)
        self.spark = glow('#FFFFFF', 2.2)
        self.blush = rig.material('blush', '#FF7A5C', rough=0.6, emit='#FF6A50', emit_strength=0.12)
        self.tongue = rig.material('tongue', '#E8455A', rough=0.4, coat=0.5)

    @staticmethod
    def open(make):
        """Marks what belongs to an open eye: it is away when the shut one is rendered."""
        for o in L.collect(make):
            o['open'] = True

    @staticmethod
    def above(make):
        """Marks a rim or a band that lies over the lids: a lid half down must not carry a second one with it."""
        for o in L.collect(make):
            o['above'] = True

    def eye(self, *a, **kw):
        self.open(lambda: self._eye(*a, **kw))

    def _eye(self, x, y, z, rx, rz, iris, look=0.2):
        ball(1, self.ink, at=(x, y + 1.8, z), scale=(rx + 1.2, 4, rz + 1.2))
        ball(1, self.white, at=(x, y + 0.6, z), scale=(rx, 4, rz))
        px, pz = x + rx * look, z - rz * 0.04
        ball(1, iris, at=(px, y - 2.1, pz), scale=(rx * 0.76, 2.2, rz * 0.8))
        ball(1, self.ink, at=(px, y - 3.5, pz), scale=(rx * 0.5, 1.6, rz * 0.56))
        ball(rx * 0.27, self.spark, at=(px - rx * 0.3, y - 5.2, pz + rz * 0.34), detail=3)
        ball(rx * 0.13, self.spark, at=(px + rx * 0.3, y - 5.2, pz - rz * 0.32), detail=3)

    def lid(self, x, y, z, rx, rz, skin, lash=None, w=1.7):
        """Shut: one smiling line. The ball only says how much of the face to lay over the eye (see `shut`)."""
        ball(1, skin, at=(x, y - 1.2, z), scale=(rx + 1.5, 5, rz + 1.5))['over'] = True
        k = z - rz * 0.12
        tube([(x - rx * 0.95, y - 5.6, k - rz * 0.3), (x, y - 6.6, k + rz * 0.28), (x + rx * 0.95, y - 5.6, k - rz * 0.3)],
             w, lash or self.ink, radii=[0.55, 1.1, 0.55])

    def smile(self, x, y, z, w, r=1.1):
        tube([(x - w, y, z + 1.4), (x, y - 1.0, z - w * 0.45), (x + w, y, z + 1.4)], r, self.ink, radii=[0.6, 1.1, 0.6])

    def grin(self, x, y, z, w, h):
        pts = [(-w, h * 0.45), (w, h * 0.45), (w * 0.92, -h * 0.1), (w * 0.5, -h * 0.75), (0, -h), (-w * 0.5, -h * 0.75),
               (-w * 0.92, -h * 0.1)]
        extrude(pts, 3, self.ink, at=(x, y, z), bevel=1.0)
        ball(1, self.tongue, at=(x, y - 1.6, z - h * 0.55), scale=(w * 0.55, 1.4, h * 0.34))


def mitt(mat, at, r, side=1, cuff=None, cuff_rot=(0, 0, 0)):
    """A hand with a thumb and three soft fingers curled round something."""
    x, y, z = at
    ball(1, mat, at=at, scale=(r, r * 0.92, r))
    for i in range(3):
        ball(r * 0.44, mat, at=(x + side * r * 0.34, y - r * 0.62, z + r * (0.52 - i * 0.5)), scale=(1.25, 1, 1), detail=4)
    ball(r * 0.42, mat, at=(x - side * r * 0.45, y - r * 0.7, z + r * 0.42), scale=(0.95, 1, 1.3), rot=(0, side * 30, 0), detail=4)
    if cuff:
        torus(r * 0.82, r * 0.3, cuff, at=(x, y + r * 0.3, z), rot=cuff_rot)


def limb(mat, pts, r, joint=None):
    tube(pts, r, mat)
    if joint:
        for p in pts[1:-1]:
            ball(r * 1.45, joint, at=p, detail=4)
    ball(r * 1.3, joint or mat, at=pts[0], detail=4)


def hewn(rx, ry, rz, mat, at=(0, 0, 0), rot=(0, 0, 0), n=34, seed=1, bevel=1.5, rough=0.12):
    """A boulder a mason has rounded: flat faces with soft worn edges."""
    rnd = random.Random(seed)
    bm = bmesh.new()
    for i in range(n):
        k = 1 - 2 * (i + 0.5) / n
        a = i * 2.39996 + rnd.uniform(-0.35, 0.35)
        s = math.sqrt(1 - k * k)
        d = 1 + rnd.uniform(-rough, rough)
        bm.verts.new((rx * s * math.cos(a) * d * U, ry * s * math.sin(a) * d * U, rz * k * d * U))
    out = bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=[v for v in out['geom_interior'] if isinstance(v, bmesh.types.BMVert)], context='VERTS')
    obj = L.mesh_obj('hewn', bm, mat, True, bevel, 3)
    obj.modifiers['bevel'].angle_limit = math.radians(5)
    return L.place(obj, at, rot)


def leaf(points, ridge, mat, thick=3.0, at=(0, 0, 0), rot=(0, 0, 0)):
    """A cut gem plate: an outline in XZ whose facets rise to a ridge line in front and behind."""
    bm = bmesh.new()
    rim = [bm.verts.new((x * U, 0, z * U)) for x, z in points]
    for side in (-1, 1):
        top = [bm.verts.new((x * U, side * thick * U, z * U)) for x, z in ridge]
        # every rim edge goes to the nearest ridge point; where that changes a triangle closes the gap
        near = [min(range(len(ridge)), key=lambda k: (ridge[k][0] - x) ** 2 + (ridge[k][1] - z) ** 2) for x, z in points]
        for i in range(len(points)):
            j = (i + 1) % len(points)
            bm.faces.new((rim[i], rim[j], top[near[i]]))
            if near[i] != near[j]:
                step = 1 if near[j] > near[i] else -1
                for k in range(near[i], near[j], step):
                    bm.faces.new((rim[j], top[k + step], top[k]))
    tones = mat if isinstance(mat, (list, tuple)) else [mat]
    obj = L.mesh_obj('leaf', bm, tones[0], False)
    for t in tones[1:]:
        obj.data.materials.append(t)
    # neighbouring facets never have the same value: that is what makes a flat plate read as cut glass
    for i, poly in enumerate(obj.data.polygons):
        poly.material_index = (i * 5 + i // 3) % len(tones)
    return L.place(obj, at, rot)


def star_points(r, inner, n=5, spin=0.0):
    return [(k * math.cos(math.pi / 2 + spin + i * math.pi / n), k * math.sin(math.pi / 2 + spin + i * math.pi / n))
            for i in range(n * 2) for k in (r if i % 2 == 0 else inner,)]


def soft(points, cuts=2):
    """Rounds the corners of an outline."""
    for _ in range(cuts):
        out = []
        for i, a in enumerate(points):
            b = points[(i + 1) % len(points)]
            out += [(a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25), (a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75)]
        points = out
    return points


# ---------------------------------------------------------------- pip: a round cog with a sprout of wire
def pip():
    f = start(20)
    fc = Face()
    cu, br = copper(), brass()
    pale = brass(0.14, 0.3)
    teal = enamel('#12857D', '#0A4F52', '#2CC4B0')
    dial = worked('#E9CFA0', '#FFF1D0', '#FFF8E4', '#FFFFFF', rough=0.2, coat=0.9, wear=0.2, dirt=0.35)
    boot = hide('#74381C', '#3A180A', '#B86E3C')
    iris = rig.gem('iris', '#14B8A0', glow=0.4)
    wire = brass(0.2, 0.2)
    with f.part('key', (-30, 16, 50)):
        limb(br, [(-22, 14, 50), (-38, 20, 50)], 2.6)
        for s in (-1, 1):
            torus(7.6, 2.7, br, at=(-43, 22, 50 + s * 8.4), rot=(90, 0, 30))
        ball(4, pale, at=(-42, 21, 50), detail=4)
    with f.part('sprout', (0, 0, 72)):
        cyl(7, 5, br, at=(0, 0, 75), bevel=1.5)
        for s, h, r in ((-1, 90, 7.5), (1, 97, 9)):
            pts = [(0, 0, 74), (s * 1.5, 0, 84), (s * 6, 0, h)]
            for i in range(10):
                a = -math.pi * (1 if s > 0 else 0) + (-s) * i * 0.62
                k = r * (1 - i / 12)
                pts.append((s * (6 + r) + k * math.cos(a), -i * 0.25, h + k * math.sin(a)))
            tube(pts[:2] + pts[2:], 2.1, cu if s > 0 else wire, radii=[1.25] * 3 + [1.1 - i * 0.045 for i in range(10)])
    with f.part('cog', (0, 6, 45), flat=True):
        pts = []
        for i in range(9):
            a = math.tau * i / 9 + 0.17
            for d, k in ((-0.255, 31), (-0.16, 41), (0.16, 41), (0.255, 31)):
                pts.append((k * math.cos(a + d), k * math.sin(a + d)))
        extrude(pts, 12, br, at=(0, 13, 45), bevel=2.6)
    for s, n in ((-1, 'legL'), (1, 'legR')):
        with f.part(n, (s * 12, 0, 20)):
            limb(cu, [(s * 11, 0, 22), (s * 12.5, -1, 9)], 4.6)
            ball(1, boot, at=(s * 13, -5, 6.4), scale=(9.6, 14, 7.6))
            extrude([(-9.6, 0), (9.6, 0), (9.6, 3), (-9.6, 3)], 24, br, at=(s * 13, -5, 0), bevel=1.2)
            torus(6.4, 2.2, pale, at=(s * 12.6, -1, 12.4))
            ball(1, br, at=(s * 13, -13.5, 5.2), scale=(6.6, 6.4, 5.4))
    with f.part('body', (0, 0, 24)):
        ball(30, cu, at=(0, 0, 45))
        # dungarees in teal enamel with a brass hem
        prof = [(math.cos(math.radians(a)) * 31.2, 45 + math.sin(math.radians(a)) * 31.2) for a in range(-88, -20, 6)]
        lathe(prof, teal)
        torus(30.0, 2.2, br, at=(0, 0, 35))
        for x in (-17, 17):
            rivet(pale, (x, -25.6, 34.6), 3.4)
        extrude(soft([(-8, 6), (8, 6), (7, -6), (-7, -6)], 2), 3, enamel('#0E6E68', '#083E40', '#2CC4B0'), at=(0, -28.6, 25.5), rot=(-34, 0, 0), bevel=1)
        # a clock's face is his face
        ball(1, dial, at=(0, -14.5, 53), scale=(24.5, 19, 20.5))
        fc.above(lambda: torus(1, 0.085, pale, at=(0, -21, 53), rot=(90, 0, 0), scale=(24.5, 20.6, 24)))
        for i in range(12):
            a = math.tau * i / 12
            if 3 * math.pi / 2 - 0.9 < a < 3 * math.pi / 2 + 0.9:
                continue
            x, z = 20.4 * math.cos(a), 17 * math.sin(a)
            fc.above(lambda: ball(1.3, teal, at=(x, -14.5 - 19 * math.sqrt(max(0.05, 1 - (x / 24.5) ** 2 - (z / 20.5) ** 2)), 53 + z), detail=3))
        fc.eye(-9.2, -31.5, 54.5, 7.9, 10.4, iris)
        fc.eye(10.4, -31.5, 54.5, 7.9, 10.4, iris)
        for x in (-17.5, 19):
            ball(1, fc.blush, at=(x, -29 if x < 0 else -28.6, 43.5), scale=(3.6, 1.6, 2.3))
        fc.smile(1, -33.6, 42, 4.6)
    skin = worked('#E9CFA0', '#FFE7BE', '#FFF1D0', '#FFFFFF', rough=0.3, coat=0.5, wear=0.1, dirt=0.2)
    with f.part('lids', (0, -31, 66)):
        fc.lid(-9.2, -31.5, 54.5, 7.9, 10.4, skin)
        fc.lid(10.4, -31.5, 54.5, 7.9, 10.4, skin)
    with f.part('grin', (1, -33, 43)):
        fc.grin(1, -34.5, 41, 6.4, 5.6)
    glove = hide('#F0C68A', '#B4753A', '#FFE6BE')
    with f.part('armL', (-27, -8, 40)):
        limb(cu, [(-26, -9, 41), (-36, -14, 33), (-37, -18, 24)], 3.9, br)
        mitt(glove, (-37, -20, 20), 7.2, 1, teal)
    with f.part('armR', (27, -8, 41)):
        limb(cu, [(26, -9, 41), (36, -14, 33), (45, -18, 38)], 3.9, br)
        torus(6, 2.2, teal, at=(43.5, -17.6, 37), rot=(0, 70, 0))
    walnut = worked('#4A2210', '#8A4A22', '#C07E44', '#E0A868', rough=0.34, coat=0.5, grain='z', wear=0.6)
    with f.part('hammer', (50, -20, 40)):
        lathe([(2.6, 2), (3.3, 6), (2.7, 30), (3.0, 52), (2.5, 84)], walnut, at=(50, -20, 0))
        lathe([(0.5, 0), (3.6, 0.5), (3.8, 4), (3.2, 7)], br, at=(50, -20, 0))
        box(11, 11, 12, br, at=(50, -20, 87), bevel=2.6)
        cyl(4.4, 8, pale, at=(58, -20, 87), rot=(0, 90, 0), bevel=1)
        cyl(7.4, 6, br, at=(64, -20, 87), rot=(0, 90, 0), bevel=2)
        extrude([(0, 5), (0, -5), (-15, -1.3), (-15, 1.3)], 9, br, at=(45, -20, 87), bevel=1.1)
        ball(3, pale, at=(50, -20, 94), detail=4)
        set_gem(3.2, 3.2, rig.gem('t', '#17C3A8', glow=0.5), pale, at=(50, -26, 87), claws=0)
    with f.part('hand', (50, -22, 40)):
        mitt(glove, (50, -24, 39), 7.4, -1)
    cap = hide('#B5472A', '#6A1E10', '#E8855A')
    with f.part('outfit', (0, 0, 70)):
        # an apprentice's cap, a size too big, worn on one side
        g = L.collect(lambda: (ball(1, cap, at=(0, 0, 5), scale=(24, 23, 9)), torus(20.5, 2.6, brass(0.3, 0.6), at=(0, 0, -0.5), scale=(1, 0.98, 1)),
                               ball(1, cap, at=(3, -18, -1.6), scale=(15, 12, 2.2)), ball(2.6, pale, at=(0, 0, 14), detail=4)))
        L.group(g, at=(-6, -4, 73), rot=(4, -14, 0))
    f.point('tip', (67, -20, 87))
    return f


# ---------------------------------------------------------------- sprocket: a lamp on a long neck, on one wheel
def sprocket():
    f = start(26)
    fc = Face()
    br = brass()
    pale = brass(0.13, 0.3)
    red = hide('#C22A2E', '#6E0F16', '#F0665A')
    dark = hide('#4A2414', '#241008', '#8A5230')
    lamp = L.ember_glow('#FFF3C8', '#FFB03A', 1.25)
    glove = hide('#FFF0D2', '#D4A870', '#FFFFFF')
    st, warm = L.metal('#D2DEEA', 0.15), L.metal('#FFC24A', 0.18)
    with f.part('armL', (-9, -2, 51)):
        limb(br, [(-9, -2, 51), (-20, -8, 42), (-25, -14, 33)], 2.5, pale)
        mitt(glove, (-26, -16, 29), 5.8, 1, red)
    with f.part('wheel', (0, 0, 13), flat=True):
        torus(10.6, 2.9, dark, at=(0, 0, 13), rot=(90, 0, 0))
        torus(8.2, 1.4, br, at=(0, -1, 13), rot=(90, 0, 0))
        for i in range(5):
            a = math.tau * i / 5 + 0.3
            tube([(0, -1, 13), (8.4 * math.cos(a), -1, 13 + 8.4 * math.sin(a))], 1.25, pale)
        cyl(3.4, 7, br, at=(0, -1, 13), rot=(90, 0, 0), bevel=1)
        for i in range(10):
            a = math.tau * i / 10
            ball(1.5, dark, at=(13.0 * math.cos(a), 0, 13 + 13.0 * math.sin(a)), detail=3)
    with f.part('body', (0, 0, 26), under=('head',)):
        for y in (-6, 6):
            limb(br, [(0, y, 13), (0, y, 24), (0, y * 0.4, 29)], 2.0)
        ball(2.8, pale, at=(0, -8, 13), detail=4)
        smooth_lathe([(3, 27), (8.5, 28.5), (10.5, 33), (7.0, 41), (8.6, 48), (10.5, 53), (6, 57), (3, 58)], red)
        torus(10.4, 1.5, br, at=(0, 0, 33))
        torus(7.2, 1.5, br, at=(0, 0, 41))
        torus(9.6, 1.6, br, at=(0, 0, 53.4))
        for z, r in ((37, 8.8), (45.4, 7.9), (49.6, 9.2)):
            rivet(pale, (0, -r, z), 1.5)
        # her apron, cut like petals
        for a in (-62, -20, 22, 64):
            r = math.radians(a)
            ball(1, red, at=(10 * math.sin(r), -10 * math.cos(r), 26.5), scale=(5.4, 2.2, 7.6), rot=(16, 0, a))
        for s in (-1, 1):
            ball(4.4, br, at=(s * 9.6, -1, 52), detail=4)
    with f.part('neck', (0, 0, 56)):
        path = [(0, 0, 55), (-7, 2, 62), (-7, 3, 71), (2, 3, 79)]
        tube(path, 2.6, br)
        pts = K.spline(path, 9)
        for p in pts[1:]:
            ball(3.7, pale, at=tuple(p), scale=(1, 1, 0.62), detail=4)
    # she looks to the rock, a quarter past us: that shows the bell of the lamp
    turned = dict(at=(3, 0, 83), rot=(6, 0, 27))

    def lamp_head():
        L.group(L.collect(lambda: (
            smooth_lathe([(3, -25), (6.6, -24.5), (8.6, -20), (9.0, -13), (12, -8), (17, -1), (21.4, 7), (22.6, 11), (20, 11), (16, 5)], red),
            torus(22.4, 2.1, pale, at=(0, 0, 11)), torus(9.2, 1.7, br, at=(0, 0, -14)), torus(8.4, 1.4, br, at=(0, 0, -20)),
            ball(4.6, br, at=(0, 0, -26), detail=4), ball(1, lamp, at=(0, 0, 7.6), scale=(20, 20, 6)))), rot=(90, 0, 0))
        torus(5.6, 1.5, br, at=(0, 9, 14.6), rot=(0, 90, 0))
        for x in (-8.2, 8.2):
            fc.open(lambda: (ball(1, fc.ink, at=(x, -13.2, 1), scale=(4.3, 2.2, 7.0)),
                             ball(1.7, fc.spark, at=(x - 1.3, -15.6, 4), detail=3)))
            s = -1 if x < 0 else 1
            fc.open(lambda: [tube([(x + s * 3.2, -14, 4.4 + k * 1.6), (x + s * (7.0 - k * 1.2), -14.2, 7.6 + k * 2.6)], 0.95, fc.ink,
                                  radii=[1.2, 0.5]) for k in (0, 1)])
        for x in (-13.6, 13.6):
            ball(1, fc.blush, at=(x, -11.6, -7), scale=(3.0, 1.2, 1.8))
        fc.smile(0, -13.8, -8, 3.2, 1.0)
        ball(1.6, fc.spark, at=(-12, -12, 11), scale=(1.8, 0.6, 1), rot=(0, 35, 0), detail=3)

    with f.part('head', (3, 0, 74)):
        L.group(L.collect(lamp_head), **turned)
    shut = glow('#FFE7A2', 0.92, base='#FFE7A2')
    with f.part('lids', (3, -15, 92)):
        def lids():
            for s in (-1, 1):
                x = s * 8.2
                fc.lid(x, -11.6, 1, 4.6, 7.4, shut, w=1.6)
                # her lashes come down with the lid, so the place they had above it is covered too
                ball(1, shut, at=(x + s * 5, -12.6, 7.4), scale=(3.6, 3, 4.8))['over'] = True
                tube([(x + s * 3.6, -17.4, -1.2), (x + s * 5.4, -17.2, -0.9), (x + s * 7.0, -17.0, 0.6)], 1.0, fc.ink, radii=[1.1, 0.9, 0.4])
        L.group(L.collect(lids), **turned)
    with f.part('grin', (8, -14, 76)):
        L.group(L.collect(lambda: fc.grin(0, -14, -8.4, 4.8, 4.6)), **turned)
    with f.part('armR', (9, -3, 51)):
        limb(br, [(9, -3, 51), (19, -10, 43), (30, -16, 46)], 2.5, pale)
        torus(4.6, 1.8, red, at=(29, -15.6, 45.6), rot=(0, 72, 0))
    for n, s in (('jawB', -1), ('jawA', 1)):
        with f.part(n, (36, -20, 47)):
            def jaw(s=s):
                extrude(soft([(-2.6, -3), (2.6, -3), (3.0, 14), (3.4 + 1.6 * s, 26), (2.4 * s + 1.2, 36), (1.2 * s, 47), (-1.6 + 1.4 * s, 34), (-3.0 + 1.4 * s, 14)], 1),
                        3.2, st if s > 0 else warm, bevel=0.9)
            L.group(L.collect(jaw), at=(36, -20 - s * 1.7, 47), rot=(0, 42 + s * 13, 0))
            if s > 0:
                cyl(4.6, 7, pale, at=(36, -20, 47), rot=(90, 0, 0), bevel=1.2)
    with f.part('hand', (36, -22, 46)):
        mitt(glove, (35, -24, 44), 6.0, -1)
    with f.part('outfit', (0, 0, 57)):
        # a tailor's tape for a scarf
        tape = worked('#C98A10', '#FFD24A', '#FFE27A', '#FFF6D0', rough=0.45, coat=0.3, wear=0.2, dirt=0.4)
        torus(7.6, 3.0, tape, at=(0, 0, 58.5), scale=(1.15, 1.1, 1))
        extrude([(-3, 0), (3, 0), (4.4, -22), (0.4, -25), (-3.6, -22)], 1.6, tape, at=(-6, -10.6, 57), rot=(-6, 6, 0), bevel=0.5)
        for i in range(5):
            tube([(-9 + i * 0.1, -12.4 + i * 0.4, 52 - i * 4), (-6.5 + i * 0.1, -12.6 + i * 0.4, 52 - i * 4)], 0.55, fc.ink)
    f.point('tip', (36 + 47 * math.sin(math.radians(42)), -20, 47 + 47 * math.cos(math.radians(42))))
    return f


# ---------------------------------------------------------------- golem: an arch of mossy stone, fists on the ground
def stone(scale=1.0):
    return worked('#4A443E', '#8C8676', '#AFA892', '#F0E8D0', rough=0.7, coat=0.08, wear=1.0, dirt=0.85, scale=scale, soot='#241C14')


def moss(at, rx, ry, seed, n=46, lift=4.0, mats=None):
    rnd = random.Random(seed)
    x0, y0, z0 = at
    for i in range(n):
        r, a = math.sqrt(rnd.random()), rnd.random() * math.tau
        x, y = rx * r * math.cos(a), ry * r * math.sin(a)
        z = -lift * 2.2 * r * r
        ball(rnd.uniform(3.2, 5.6) * (1 - 0.35 * r), rnd.choice(mats), at=(x0 + x, y0 + y, z0 + z), scale=(1.15, 1.1, 0.8), detail=3)


def golem():
    f = start(16)
    fc = Face()
    st, st2 = stone(), worked('#5E4E3C', '#A8987A', '#CDBF9E', '#FFF6DC', rough=0.7, coat=0.05, wear=0.9, dirt=0.85, soot='#2A2016')
    br = brass(0.26, 0.75)
    pale = brass(0.16, 0.3)
    greens = [worked('#24400E', c, l, l, rough=0.85, coat=0, relief='pebble', strength=0.3, wear=0.3, dirt=0.6)
              for c, l in (('#4E8A1E', '#8CC83C'), ('#3E7418', '#6EAE2C'), ('#6AA428', '#B4DE54'))]
    amber = L.ember_glow('#FFE884', '#FF8410', 1.5)
    hollow = rig.material('hollow', '#1E120C', rough=0.6)
    with f.part('bird', (-6, 14, 84)):
        blue = enamel('#2FA8E8', '#0C4E86', '#8CDCFF', 0.35)
        ball(1, blue, at=(-6, 14, 82), scale=(6.4, 6.4, 6.2))
        ball(1, rig.material('belly', '#FFE9C4', rough=0.6), at=(-5, 9.8, 80), scale=(4.2, 3.4, 4))
        ball(4.6, blue, at=(-4, 11, 88.4))
        extrude([(0, 1.5), (6, 0), (0, -1.5)], 2.4, pale, at=(-0.2, 8.6, 88), bevel=0.5)
        ball(1.1, fc.ink, at=(-3, 6.4, 89.4), detail=3)
        extrude([(0, 2), (0, -2), (-9, -4), (-10, 0)], 2, blue, at=(-11, 15, 82), bevel=0.6)
        extrude([(0, 0), (-2, 5), (2, 6)], 1.6, blue, at=(-5, 12, 92), bevel=0.4)
    for s, n in ((-1, 'legL'), (1, 'legR')):
        with f.part(n, (s * 12, -2, 20)):
            hewn(9, 10, 9, st2, at=(s * 12.5, -3, 14), n=20, seed=6 + s)
            box(19, 22, 7, br, at=(s * 13, -5, 3.6), bevel=2.6)
            for x in (-5, 0, 5):
                rivet(pale, (s * 13 + x, -16.4, 3.6), 1.3)
    with f.part('body', (0, 0, 22)):
        hewn(42, 27, 34, st, at=(0, 2, 50), n=52, seed=4, bevel=1.7, rough=0.05)
        # cracks of brass hold him together
        for pts in ([(-20, -21, 73), (-27, -19, 62), (-24, -23, 54), (-33, -16, 44)], [(27, -18.5, 63), (31, -17, 52), (27, -21, 43), (31, -16.5, 34)]):
            tube(pts, 1.7, pale, smooth=False)
        # the face: a deep slot under one heavy brow
        ball(1, hollow, at=(1, -19, 49), scale=(22, 9.5, 11.5))
        hewn(25, 8, 6.4, st2, at=(1, -23.5, 60.5), rot=(0, 0, 0), n=24, seed=9, rough=0.05)
        hewn(27, 9, 8.5, st, at=(1, -19.5, 33.6), n=26, seed=12, rough=0.05)
        tube([(-6, -28.4, 40.6), (1, -29, 39.4), (8, -28.4, 40.6)], 1.0, amber, radii=[0.5, 1, 0.5])
        for x in (-8, 10):
            fc.open(lambda: (ball(1, amber, at=(x, -27, 49.5), scale=(5.2, 2.6, 5.8)),
                             ball(1.5, fc.spark, at=(x - 1.4, -29.4, 51.6), detail=3)))
        torus(30, 2.7, br, at=(0, 1, 27.6), scale=(1.12, 0.86, 1))
        set_gem(5.4, 6, rig.gem('am', '#FF9A1E', glow=0.7), pale, at=(1, -28.5, 27), claws=4)
        moss((-3, 2, 83), 27, 17, 3, n=60, mats=greens)
        moss((-30, -6, 67), 9, 8, 5, n=14, mats=greens)
        moss((26, -10, 74), 9, 7, 8, n=14, mats=greens)
        # one flower that he is very careful with
        tube([(15, -8, 82), (17, -9, 91), (15, -10, 97)], 1.1, greens[0])
        petals = enamel('#FFF4DC', '#E0A070', '#FFFFFF', 0.4)
        for i in range(6):
            a = math.tau * i / 6
            ball(1, petals, at=(15 + 4.6 * math.cos(a), -12, 98 + 4.6 * math.sin(a)), scale=(3.0, 1.4, 3.0), detail=3)
        ball(2.6, enamel('#FFB820', '#A8620C', '#FFE27A', 0.4), at=(15, -13.4, 98), detail=3)
    with f.part('lids', (1, -28, 56.5)):
        for x in (-8, 10):
            fc.lid(x, -25.5, 49.5, 5.2, 5.8, hollow, amber, 1.7)
    with f.part('grin', (1, -28, 41.6)):
        fc.grin(1, -30, 40.4, 7, 4.4)
    for s, n in ((-1, 'armL'), (1, 'armR')):
        with f.part(n, (s * 38, -4, 60)):
            hewn(15, 15, 14, st2, at=(s * 42, -4, 60), n=26, seed=21 + s)
            hewn(10.5, 11, 15, st, at=(s * 48, -9, 41), n=24, seed=31 + s)
            torus(10.6, 2.6, br, at=(s * 48.6, -10, 28), rot=(0, 0, 0))
            box(27, 25, 23, br, at=(s * 49, -12, 14), bevel=7.5)
            for i in range(4):
                rivet(pale, (s * 49 - 9 + i * 6, -25.2, 9), 2.7)
            box(28, 9, 5, pale, at=(s * 49, -21, 18), bevel=1.8)
            moss((s * 42, -4, 72), 9, 8, 40 + s, n=16, mats=greens)
    with f.part('outfit', (0, 0, 30)):
        # a wreath of meadow flowers: the bird's idea
        for i in range(9):
            a = math.radians(-78 + i * 19.5)
            x, y, z = 33 * math.sin(a) - 2, -16 * math.cos(a) - 5, 76 - 6 * math.sin(a) ** 2 + (i % 2) * 1.6
            col = (('#FF6A5C', '#A82218', '#FFB4A0'), ('#FFD24A', '#B4720C', '#FFF0A8'), ('#5AB8FF', '#17599E', '#C4E6FF'))[i % 3]
            m = enamel(*col, 0.45)
            for k in range(5):
                q = math.tau * k / 5 + i
                ball(1, m, at=(x + 4.1 * math.cos(q), y - 3, z + 4.1 * math.sin(q)), scale=(3.1, 1.6, 3.1), detail=3)
            ball(2.2, enamel('#FFF4DC', '#C89040', '#FFFFFF', 0.5), at=(x, y - 4.8, z), detail=3)
            for s_ in (-1, 1):
                ball(1, greens[i % 3], at=(x + s_ * 6, y - 0.6, z - 3.4), scale=(4.2, 1.2, 2), rot=(0, s_ * 30, 0), detail=3)
    f.point('tip', (50, -14, 3))
    return f


# ---------------------------------------------------------------- sprite: a kite of four crystal wings
def sprite():
    f = start(12)
    fc = Face()
    glass = K.fresnel('#1C8FE0', '#D6F6FF', emit=0.38, rough=0.05, metal_=0.35, blend=0.5, mid='#4CC2FA')
    glass2 = K.fresnel('#1470C8', '#B8ECFF', emit=0.34, rough=0.05, metal_=0.35, blend=0.5, mid='#2FA6EE')
    skin = K.fresnel('#A4EBFA', '#FFFFFF', emit=0.42, rough=0.12, metal_=0.05, blend=0.4, mid='#CFF6FF')
    def cut(*pairs):
        return [K.fresnel(d, e, emit=0.42, rough=0.05, metal_=0.3, blend=0.45, mid=m) for d, m, e in pairs]
    panes = cut(('#1E94E8', '#3DB4F8', '#D8F6FF'), ('#62CCFA', '#8CE0FF', '#FFFFFF'), ('#0F6CC4', '#2590E0', '#A8E6FF'), ('#A6EAFF', '#C8F4FF', '#FFFFFF'))
    panes2 = cut(('#1268BC', '#2486D8', '#A8E0FF'), ('#2E9CE8', '#58BCF4', '#E0F8FF'), ('#0A4E98', '#1A6EC0', '#8CD0FA'), ('#6CCBF4', '#94DEFC', '#FFFFFF'))
    silver = worked('#5C7890', '#D6E6F0', '#FFFFFF', '#FFFFFF', metal=1, rough=0.14, coat=0.4, wear=0.4, dirt=0.4)
    gold = brass(0.14, 0.4)
    eye = rig.gem('iris', '#0E5FC0', glow=0.35)
    deep = rig.material('deep', '#08294E', rough=0.06, coat=1.0)
    upper = [(0, 0), (5, 17), (17, 36), (38, 52), (46, 46), (47, 30), (38, 14), (20, 1)]
    lower = [(0, 0), (15, 0), (30, -9), (37, -23), (31, -36), (17, -27), (5, -12)]
    for s, a, b in ((-1, 'wingA', 'wingC'), (1, 'wingB', 'wingD')):
        for n, pts, ridge, mat, z in ((b, lower, [(6, -5), (18, -13), (28, -24)], panes2, 38), (a, upper, [(7, 6), (22, 22), (37, 38)], panes, 46)):
            with f.part(n, (s * 5, 9, z)):
                y = 11 if n == a else 7
                leaf([(s * x, q) for x, q in pts], [(s * x, q) for x, q in ridge], mat, 7.0, at=(s * 4, y, z))
                tip = pts[4] if n != a else pts[3]
                tube([(s * 4, y - 3, z), (s * (4 + ridge[1][0]), y - 5.6, z + ridge[1][1]), (s * (4 + ridge[2][0]), y - 5.4, z + ridge[2][1])], 1.0, silver, radii=[1.3, 0.9, 0.3])
                ball(2.6, gold, at=(s * (4 + tip[0]), y - 0.5, z + tip[1]), detail=4)
    with f.part('armL', (-7, -2, 38)):
        limb(skin, [(-6, -3, 38), (-14, -8, 34), (-17, -14, 29)], 2.5)
        mitt(skin, (-18, -16, 26.5), 4.8)
    with f.part('body', (0, 0, 40)):
        smooth_lathe([(0.4, 11), (2.4, 15), (5.8, 24), (8.4, 32), (7.0, 39), (4, 43)], skin)
        for a in range(-90, 91, 45):
            r = math.radians(a)
            crystal(15, 4.2, glass if a % 90 == 0 else glass2, at=(6.4 * math.sin(r), -6.4 * math.cos(r), 36), rot=(-16 * math.cos(r), 180 - 16 * math.sin(r), 0), tip=0.55)
        torus(6.6, 1.5, gold, at=(0, 0, 38))
    with f.part('head', (0, 0, 42)):
        ball(1, skin, at=(0, -1, 58), scale=(21, 18.5, 18))
        # hair: one curl of crystal swept back
        for x, z, a, l, w, m in ((-15, 68, -46, 17, 5.4, glass2), (-8, 73, -26, 24, 6.4, glass), (2, 74, -6, 21, 6, glass2), (11, 72, 18, 15, 5, glass)):
            crystal(l, w, m, at=(x, 2, z), rot=(0, a, 0), tip=0.6)
        fc.above(lambda: (torus(17.6, 1.4, gold, at=(0, -1.6, 68.6), rot=(12, 0, 0), scale=(1.02, 0.98, 1)),
                          set_gem(3, 3.8, rig.gem('sun', '#FFC53F', glow=0.8), gold, at=(1, -19.4, 65.6), claws=0)))
        for x in (-8.6, 9.6):
            fc.open(lambda: (ball(1, deep, at=(x, -17.8, 57), scale=(6.6, 3.4, 8.8)),
                             ball(1, eye, at=(x, -19.6, 54), scale=(5.0, 2.4, 5.2)),
                             ball(2.1, fc.spark, at=(x - 2.0, -22, 60.6), detail=3),
                             ball(1.0, fc.spark, at=(x + 2.4, -22, 53), detail=3)))
        for x in (-15.4, 16.6):
            ball(1, rig.material('bl', '#FF9FB0', rough=0.5, emit='#FF90A8', emit_strength=0.25), at=(x, -14.4, 49.5), scale=(3.0, 1.3, 1.8))
        fc.smile(0.6, -19.4, 48.4, 2.8, 0.9)
    with f.part('lids', (0, -20, 66)):
        fc.lid(-8.6, -17, 57, 6.6, 8.8, skin, deep, 1.5)
        fc.lid(9.6, -17, 57, 6.6, 8.8, skin, deep, 1.5)
    with f.part('grin', (0.6, -20, 49)):
        fc.grin(0.6, -20, 47.4, 4, 4)
    light = L.ember_glow('#FFFFFF', '#FFC640', 1.5)
    with f.part('needle', (28, -18, 36)):
        def needle():
            crystal(50, 3.0, light, at=(0, 0, 4), sides=4, tip=0.75)
            crystal(12, 2.6, light, at=(0, 0, -3), rot=(180, 0, 0), sides=4, tip=0.7)
            torus(5.0, 1.5, gold, at=(0, 0, 5))
            for a in (0, 120, 240):
                r = math.radians(a)
                ball(1.9, rig.gem('s', '#2FB4F0', glow=0.6), at=(5 * math.cos(r), 5 * math.sin(r), 5), detail=3)
        L.group(L.collect(needle), at=(28, -18, 36), rot=(0, 38, 0))
    with f.part('armR', (7, -2, 38)):
        limb(skin, [(6, -3, 38), (16, -10, 34), (26, -16, 35)], 2.5)
    with f.part('hand', (28, -18, 36)):
        mitt(skin, (28, -19, 35.5), 4.9, -1)
    with f.part('outfit', (0, 0, 72)):
        # a flower bell for a hat
        bell = enamel('#FF8FA8', '#C03A62', '#FFD0DA', 0.3)
        def hat():
            smooth_lathe([(15.5, -3), (13, 0), (11, 6), (8, 12), (3, 16), (0.6, 17)], bell)
            for i in range(7):
                a = math.tau * i / 7
                ball(1, bell, at=(14 * math.cos(a), 14 * math.sin(a), -3), scale=(5, 5, 2.6), detail=4)
            tube([(0, 0, 16), (1, 0, 22), (6, 0, 25)], 1.5, enamel('#1FCB74', '#0A6A38', '#7AF0AC', 0.3), radii=[1.2, 1, 0.7])
        L.group(L.collect(hat), at=(-3, -2, 75), rot=(6, -12, 0))
    f.point('tip', (28 + 54 * math.sin(math.radians(38)), -18, 36 + 54 * math.cos(math.radians(38))))
    return f


# ---------------------------------------------------------------- automaton: a star on a dancer's body
def automaton():
    f = start(18)
    fc = Face()
    navy = enamel('#1B4A94', '#0C2450', '#3E7ED0', 0.16)
    night = rig.material('night', '#0A1C40', rough=0.3, coat=0.35)
    br = brass(0.17, 0.5)
    pale = brass(0.12, 0.25)
    ivory = worked('#D8BE94', '#FFF4DE', '#FFFFFF', '#FFFFFF', rough=0.3, coat=0.6, wear=0.1, dirt=0.35)
    light = glow('#FFD66E', 1.35)
    ruby = rig.gem('ruby', '#E5324A', glow=0.4)
    with f.part('tails', (0, 8, 44)):
        for s in (-1, 1):
            extrude(soft([(s * 2, 4), (s * 11, 3), (s * 17, -12), (s * 19, -30), (s * 12, -24), (s * 4, -16)], 2), 3, navy, at=(0, 9, 42), rot=(10, 0, 0), bevel=1.2)
            tube([(s * 11, 6.6, 44), (s * 16.6, 8, 30), (s * 18.2, 11, 14)], 1.1, br)
    with f.part('armL', (-10, -1, 55)):
        limb(navy, [(-10, -1, 55), (-22, -2, 49), (-30, -8, 57)], 3.1, br)
        mitt(ivory, (-32.5, -9.5, 60), 5.2, 1, br, (0, 40, 0))
    with f.part('legL', (-5, 0, 36)):
        # the free leg: bent, toe pointed
        limb(navy, [(-5, 0, 37), (-14, -6, 25), (-22, 2, 15)], 3.5, br)
        ball(1, br, at=(-26, 3, 10.6), scale=(3.8, 4.6, 7.8), rot=(0, 40, 0))
    with f.part('legR', (5, 0, 36)):
        limb(navy, [(5, 0, 37), (6, -1, 20), (5, 0, 8)], 3.6, br)
        ball(1, br, at=(6, -4, 4), scale=(5.0, 9.4, 4.4))
        torus(4.4, 1.3, pale, at=(5, 0, 9))
    with f.part('body', (0, 0, 38)):
        smooth_lathe([(5, 33), (9.5, 36), (8.0, 42), (10, 49), (12, 54), (8, 59), (3.4, 61)], navy)
        extrude(soft([(-5.4, 9), (5.4, 9), (3.4, -8), (0, -11), (-3.4, -8)], 2), 3, ivory, at=(0, -9.4, 50), rot=(-6, 0, 0), bevel=1)
        torus(8.4, 1.7, br, at=(0, 0, 41))
        for z in (45, 49.4):
            rivet(pale, (0, -11.8, z), 1.4)
        for s in (-1, 1):
            ball(1, br, at=(s * 11, -1, 56), scale=(5.4, 6, 4))
            for i in range(3):
                rivet(pale, (s * (9 + i * 2.4), -6.4 + i * 0.6, 53.6), 1.2)
            extrude([(0, 0), (s * 8, 4), (s * 8, -4)], 3, enamel('#E5324A', '#7A0F20', '#FF8A8A'), at=(0, -11.2, 58.6), bevel=1)
        set_gem(2.4, 2.4, ruby, pale, at=(0, -13.4, 58.6), claws=0)
        cyl(3.2, 7, br, at=(0, 0, 62), bevel=0.8)
    with f.part('head', (0, 0, 62)):
        extrude(soft(star_points(32, 14.6), 2), 12, br, at=(0, 0, 79), bevel=4.4)
        extrude(soft(star_points(26, 12.4), 2), 3, navy, at=(0, -6.4, 79), bevel=1.2)
        ball(1, night, at=(0, -4.6, 78), scale=(14.6, 7.4, 13.8))
        torus(1, 0.1, pale, at=(0, -7.2, 78), rot=(90, 0, 0), scale=(14.6, 13.8, 14))
        for i in range(5):
            a = math.pi / 2 + math.tau * i / 5
            rivet(pale, (22.5 * math.cos(a), -7.6, 79 + 22.5 * math.sin(a)), 1.7)
        for x in (-5.8, 6.8):
            fc.open(lambda: ball(1, light, at=(x, -11.8, 79.4), scale=(2.7, 1.6, 5.0)))
            tube([(x - 3.4, -12, 87), (x, -12.6, 88.6), (x + 3.4, -12, 87)], 0.75, pale, radii=[0.5, 1.1, 0.5])
        tube([(-2.4, -12.4, 71.4), (0.6, -12.8, 70), (3.6, -12.4, 71.4)], 0.85, light, radii=[0.5, 1.1, 0.5])
    with f.part('lids', (0, -13, 85)):
        for x in (-5.8, 6.8):
            fc.lid(x, -9.6, 79.4, 3.2, 5.0, night, light, 1.2)
    with f.part('grin', (0.6, -13, 71.6)):
        extrude(soft([(-4.4, 2), (4.4, 2), (3, -2.4), (0, -3.8), (-3, -2.4)], 2), 2, light, at=(0.6, -12.8, 70.8), bevel=0.6)
    with f.part('armR', (10, -1, 55)):
        limb(navy, [(10, -1, 55), (21, -7, 49), (31, -12, 53)], 3.1, br)
        torus(4.4, 1.5, br, at=(31, -12, 53), rot=(0, 65, 0))
    with f.part('baton', (36, -16, 55)):
        def baton():
            cyl(1.9, 44, navy, at=(0, 0, 16), bevel=0.5)
            for z0 in (-7, 37):
                lathe([(0.6, -3), (2.7, -2), (2.9, 2), (2.2, 4), (0.6, 4.4)], pale, at=(0, 0, z0))
            for z0 in (2, 6):
                torus(2.4, 0.8, br, at=(0, 0, z0))
        L.group(L.collect(baton), at=(36, -16, 55), rot=(0, 40, 0))
    with f.part('hand', (36, -18, 55)):
        mitt(ivory, (35.5, -19, 54), 5.4, -1)
    a = math.radians(40)
    tip = (36 + 40 * math.sin(a), -16, 55 + 40 * math.cos(a))
    with f.part('star', tip, flat=False):
        extrude(soft(star_points(7.4, 3.6), 1), 3.4, light, at=(tip[0], -20, tip[2] + 13), bevel=1.1)
    with f.part('outfit', (0, 0, 100)):
        # a top hat on the topmost point
        felt = hide('#1A3560', '#0A1830', '#3E6CA8')
        def hat():
            cyl(14, 2.6, felt, bevel=1.1)
            lathe([(8.6, 0), (9.0, 4), (9.8, 16), (9.6, 17.4), (4, 17.8)], felt)
            torus(9.2, 1.7, enamel('#E5324A', '#7A0F20', '#FF8A8A'), at=(0, 0, 3))
            set_gem(2, 2, rig.gem('g', '#FFC53F', glow=0.6), pale, at=(2, -10.4, 3.4), claws=0)
        L.group(L.collect(hat), at=(-4, -1, 99), rot=(8, -17, 0))
    f.point('tip', tip)
    return f


CAST = {'pip': pip, 'sprocket': sprocket, 'golem': golem, 'sprite': sprite, 'automaton': automaton}
EXTRA = {'outfit', 'lids', 'grin', 'bird'}


def whole(fig, px, samples, leave=EXTRA, line=1.5):
    """All parts but these, laid over one another as the game does it."""
    names = [n for n in fig.parts if n not in leave]
    size = int(round(VIEW * px))
    out = Image.new('RGBA', (size, size))
    for n in names:
        show(fig, n)
        img, left, top = shoot(fig.parts[n]['objs'], px, samples)
        img = keyline(img, line)
        layer = Image.new('RGBA', out.size)
        layer.paste(img, (left, top))
        out.alpha_composite(layer)
    return out


def black(ids):
    row = Image.new('RGB', (48 * 5 * 3 + 60, 3 * 60 + 60), '#C9B59A')
    for i, k in enumerate(ids):
        fig = CAST[k]()
        show(fig, {n for n in fig.parts if n not in EXTRA})
        img, left, top = shoot([o for n, p in fig.parts.items() if n not in EXTRA for o in p['objs']], 2.4, 4)
        a = img.getchannel('A')
        shape = Image.new('RGBA', img.size, (20, 10, 8, 255))
        shape.putalpha(a)
        b = a.getbbox()
        shape = shape.crop(b)
        k48 = 48 / max(shape.size)
        small = shape.resize((max(1, int(shape.width * k48)), max(1, int(shape.height * k48))), Image.LANCZOS)
        row.paste(small, (i * 156 + 10, 4), small)
        big = shape.resize((small.width * 3, small.height * 3), Image.LANCZOS)
        row.paste(big, (i * 156 + 4, 70), big)
    os.makedirs(SCRATCH, exist_ok=True)
    row.save(os.path.join(SCRATCH, 'black.png'))


# ---------------------------------------------------------------- finals
def note(name, box, joint=None, **more):
    """Several runs write the same notes: read, change, replace in one go."""
    import fcntl
    with open(BOXES + '.lock', 'w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        have = json.load(open(BOXES)) if os.path.exists(BOXES) else {}
        have[name] = {'box': box, **({'joint': list(joint)} if joint else {}), **more}
        with open(BOXES + '.new', 'w') as out:
            json.dump(have, out, indent=0, sort_keys=True)
        os.replace(BOXES + '.new', BOXES)


FACE = {'pip': 'body', 'sprocket': 'head', 'golem': 'body', 'sprite': 'head', 'automaton': 'head'}


def shut(who, fig, samples):
    """Shut eyes: the face itself without its open eyes, cut to a soft patch, and the lash line on it. Being the
    same face in the same light it has no edge, whatever stands beside the eye."""
    lids = fig.parts['lids']['objs']
    kids = [k for o in lids for k in [o, *o.children_recursive]]
    over = [o for o in kids if o.get('over')]
    host = {o for p in fig.parts[FACE[who]]['objs'] for o in [p, *p.children_recursive]}

    def see(who_, pad=9):
        for o in bpy.context.scene.collection.objects:
            if o.type not in ('MESH', 'CURVE'):
                continue  # the lamps stay on
            o.hide_render = o not in who_
            o.visible_camera = True
        return shoot(over, PX, samples, pad)
    lash = {o for o in kids if o not in over}
    img, left, top = see({o for o in host if not o.get('open')} | lash)
    mask = see(set(over))[0].getchannel('A').filter(ImageFilter.MaxFilter(11)).filter(ImageFilter.GaussianBlur(1.5))  # the open eye's own shade lies round it
    above = [k for o in host if o.get('above') for k in (o, *o.children_recursive)]
    if above:
        band = see(set(above))[0].getchannel('A').filter(ImageFilter.MaxFilter(11)).filter(ImageFilter.GaussianBlur(0.8))
        # but never so much of it that the open eye looks out
        eyes = see({o for o in host if o.get('open')})[0].getchannel('A').filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
        mask = ImageChops.lighter(ImageChops.subtract(mask, band), eyes)
    line = see(lash)[0].getchannel('A')
    img.putalpha(ImageChops.darker(img.getchannel('A'), ImageChops.lighter(mask, line)))
    return img, left, top


def done(who, n):
    return os.path.exists(BOXES) and f'{who}_{n}' in json.load(open(BOXES))


def finals(who, only=(), samples=22):
    fig = CAST[who]()
    note(f'{who}.points', None, points=fig.points)
    for n, part in fig.parts.items():
        if only and n not in only and not (only[0] == 'rest' and not done(who, n)):
            continue
        show(fig, n)
        if n == 'lids':
            cut, box_ = trim(*shut(who, fig, samples), PX)
        else:
            img, left, top = shoot(part['objs'], PX, samples)
            cut, box_ = trim(keyline(img), left, top, PX)
        size = save(cut, f'buddy/{who}_{n}')
        note(f'{who}_{n}', box_, part['joint'])
        print('PART', who, n, cut.size, size, flush=True)
    if not only or 'aura' in only or only[0] == 'rest':
        aura(who, fig)


def aura(who, fig):
    """The gold light a mastered buddy stands in: his own shape, grown and soft."""
    px = 1.6
    # not the arms and tools: they move, the light does not
    still = ('body', 'head', 'cog', 'leg', 'wing', 'neck', 'wheel', 'tails')
    names = [n for n in fig.parts if n.startswith(still)]
    show(fig, set(names))
    img, left, top = shoot([o for n in names for o in fig.parts[n]['objs']], px, 1, pad=26)
    a = img.getchannel('A')
    wide = a.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(3)).filter(ImageFilter.MaxFilter(7))
    halo = ImageChops.lighter(wide.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(12)).point(lambda v: int(v * 0.6)),
                              a.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(4)).point(lambda v: int(v * 0.85)))
    out = Image.new('RGBA', img.size, (255, 206, 84, 0))
    out.putalpha(halo)
    cut, box_ = trim(out, left, top, px, 1)
    save(cut, f'buddy/{who}_aura', 60)
    note(f'{who}_aura', box_, (0, 0))


def painted(name, img, box_, joint, quality=70):
    save(img, f'buddy/{name}', quality)
    note(name, box_, joint)


def effects():
    """Small lights and dust for the tricks. At rest they hide behind the figure (see its live and trick)."""
    import numpy as np
    # pip: three stars going round a dizzy head
    f = start(0)
    star = glow('#FFE27A', 1.6)
    for i in range(4):
        a = math.tau * i / 4 + 0.4
        extrude(soft(star_points(6.4 if i % 2 else 5, 2.8), 1), 3, star, at=(20 * math.cos(a), 0, 6.5 * math.sin(a)), bevel=1)
        tube([(20 * math.cos(a - k), 0.6, 6.5 * math.sin(a - k)) for k in (0.3, 0.55, 0.85)], 1.1, star, radii=[1, 0.7, 0.2])
    L.group([o for o in bpy.context.scene.collection.objects if o.type != 'EMPTY' and o.parent is None and o.type in ('MESH', 'CURVE')], at=(0, 0, -7))
    objs = [o for o in bpy.context.scene.collection.objects if o.type in ('MESH', 'CURVE')]
    img, left, top = shoot(objs, 3, 16)
    cut, _ = trim(keyline(img, 1.2), left, top, 3)
    w, h = cut.width / 3, cut.height / 3
    painted('pip_dizzy', cut, [round(-w / 2, 2), round(-46 - h / 2, 2), round(w, 2), round(h, 2)], (0, -46))
    # golem: dust that jumps when he claps
    f = start(0)
    rnd = random.Random(4)
    puff = worked('#8A6A48', '#D9BE94', '#F2DEBA', '#FFFFFF', rough=0.95, coat=0, wear=0.1, dirt=0.5)
    for i in range(15):
        x = rnd.uniform(-26, 26)
        ball(rnd.uniform(5, 9) * (1 - abs(x) / 60), puff, at=(x, 0, rnd.uniform(0, 12) * (1 - abs(x) / 34)), detail=4)
    objs = [o for o in bpy.context.scene.collection.objects if o.type == 'MESH']
    img, left, top = shoot(objs, 3, 16)
    cut, _ = trim(keyline(img, 1.2, 0.5), left, top, 3)
    cut.putalpha(cut.getchannel('A').point(lambda v: int(v * 0.88)))
    w, h = cut.width / 3, cut.height / 3
    painted('golem_dust', cut, [round(-w / 2, 2), round(-48 - h / 2, 2), round(w, 2), round(h, 2)], (0, -48))
    # sprocket: the light her head throws on the rock
    n = 220
    y, x = np.mgrid[0:n, 0:n] / n
    along = x * 0.80 + y * 0.60
    off = np.abs(y * 0.80 - x * 0.60)
    cone = np.clip(1 - off / (0.10 + 0.34 * along), 0, 1) ** 0.8 * np.clip(1.05 - along, 0, 1) ** 1.3 * np.clip(along * 14, 0, 1)
    beam = np.dstack([np.full((n, n), 255), np.full((n, n), 226), np.full((n, n), 140), (cone * 165)]).astype('uint8')
    painted('sprocket_beam', Image.fromarray(beam, 'RGBA'), [12, -84, 76, 76], (12, -84), 55)
    trail()


def trail():
    """Automaton: a comet's tail bent round the tip of the baton. Its head, round and soft, lies on the left,
    16 degrees before the turn is full; the star flies over it, clockwise (TAIL in automaton.ts)."""
    import numpy as np
    n = 200
    y, x = np.mgrid[0:n, 0:n] / n * 2 - 1
    r, a = np.hypot(x, y), (np.arctan2(y, x) + math.pi) / math.tau
    top = 1 - 16 / 360                       # where along the turn the head is
    k = np.clip(a / top, 0, 1)
    wide = 0.02 + 0.13 * k
    past = np.maximum(0, a - top) * math.tau * 0.74   # beyond it the ring closes like a ball
    off = np.hypot(r - 0.74, past) / wide
    ring = np.clip(1 - off, 0, 1) ** 0.9 * k ** 1.7
    tail = np.dstack([np.full((n, n), 255), np.full((n, n), 232), (np.full((n, n), 150)), ring * 235]).astype('uint8')
    tip = [63.64, -85.34]  # his baton's, as `parts automaton` notes it
    painted('automaton_trail', Image.fromarray(tail, 'RGBA'), [round(tip[0] - 17.6, 2), round(tip[1] - 17.6, 2), 35.2, 35.2], tip, 60)


def ghosts():
    """The sprite's after-images: her shape in plain light."""
    fig = sprite()
    names = [n for n in fig.parts if n not in EXTRA and n != 'needle']
    show(fig, set(names))
    img, left, top = shoot([o for n in names for o in fig.parts[n]['objs']], 1.8, 6)
    hue = Image.new('RGBA', img.size, (150, 232, 255, 255))
    out = Image.blend(img.convert('RGBA'), hue, 0.62)
    out.putalpha(img.getchannel('A').filter(ImageFilter.GaussianBlur(1)).point(lambda v: int(v * 0.6)))
    cut, box_ = trim(out, left, top, 1.8)
    for n in ('ghostA', 'ghostB'):
        painted(f'sprite_{n}', cut, box_, (0, -46), 50)


# ---------------------------------------------------------------- the pictures of the hatching scenes
def egg_profile(r, h, steps=26, lo=0.0, hi=1.0):
    out = []
    for i in range(steps + 1):
        k = lo + (hi - lo) * i / steps
        a = -math.pi / 2 + math.pi * k
        t = math.sin(a)
        wide = r * math.cos(a) * (1 - 0.15 * t)
        out.append((max(0.05, wide), h / 2 + h / 2 * t))
    return out


def on_egg(r, h, phi, k, lift=0.0):
    a = -math.pi / 2 + math.pi * k
    w = (r + lift) * math.cos(a) * (1 - 0.15 * math.sin(a))
    p = math.radians(phi)
    return (w * math.sin(p), -w * math.cos(p), h / 2 + (h / 2 + lift) * math.sin(a))


ER, EH = 36, 94   # every egg: how wide and how tall


def shot(name, make, px=4.4, turn=0, samples=20, line=1.5, group_='buddyhatch', quality=78, up=0):
    """up = lifted so far for the camera, which sees only 33 units below the feet."""
    f = start(turn)
    f.root.location.z += up * U
    with f.part('x', (0, 0, 0)):
        make()
    show(f, 'x')
    img, left, top = shoot(f.parts['x']['objs'], px, samples)
    cut, box_ = trim(keyline(img, line), left, top, px)
    box_[1] = round(box_[1] + up * math.cos(math.radians(TILT)), 2)
    size = save(cut, f'{group_}/{name}', quality)
    note(name, box_)
    print('HATCH', name, cut.size, size, flush=True)


def cushion():
    felt = worked('#06393C', '#12857D', '#1FA394', '#5FE0CC', rough=0.85, coat=0, relief='pebble', strength=0.35, wear=0.3, dirt=0.7)
    br, pale = brass(), brass(0.14, 0.3)

    def pillow(u, v):
        a, b = u * math.tau, (v - 0.5) * math.pi
        sq = 5.0
        c, s_ = math.cos(a), math.sin(a)
        r = (abs(c) ** sq + abs(s_) ** sq) ** (-1 / sq)
        x, y = 60 * r * c * math.cos(b) ** 0.5, 46 * r * s_ * math.cos(b) ** 0.5
        z = 15 + 13 * math.sin(b) - (9 * math.exp(-(x * x + y * y) / 700) if b > 0 else 0)
        return (x, y, z), None
    K.surface(72, 30, pillow, felt)
    rim = [(pillow(i / 60, 0.5)[0]) for i in range(60)]
    tube([(x * 1.01, y * 1.01, z) for x, y, z in rim], 2.0, br, closed=True)
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * 59, sy * 45
            ball(4.4, pale, at=(x, y, 15), detail=4)
            lathe([(2.4, 0), (4.4, -4), (4.8, -11), (0.5, -11.6)], hide('#E8A72E', '#8A5210', '#FFE08A'), at=(x + sx * 2, y, 12))


def hatch_pip(which):
    cu, br, pale = copper(), brass(), brass(0.14, 0.3)
    teal = enamel('#12857D', '#0A4F52', '#2CC4B0')
    dial = worked('#E9CFA0', '#FFF1D0', '#FFF8E4', '#FFFFFF', rough=0.2, coat=0.9, wear=0.2, dirt=0.35)
    ink = rig.material('ink', '#22100E', rough=0.2, coat=1.0)
    if which == 'ring':
        pts = []
        for i in range(12):
            a = math.tau * i / 12
            for d, k in ((-0.2, 40), (-0.12, 51), (0.12, 51), (0.2, 40)):
                pts.append((k * math.cos(a + d), k * math.sin(a + d)))
        extrude(pts, 11, br, bevel=2.4)
    elif which == 'open':
        ball(42, cu)
        prof = [(math.cos(math.radians(a)) * 43, math.sin(math.radians(a)) * 43) for a in range(-88, -30, 5)]
        lathe(prof, teal)
        torus(37, 2.4, br, at=(0, 0, -22))
        for a in range(-160, 0, 24):
            rivet(pale, (39.4 * math.cos(math.radians(a)), 39.4 * math.sin(math.radians(a)), -22), 2)
        torus(27, 3.6, br, at=(0, -31.5, 3), rot=(90, 0, 0))
        ball(1, rig.material('hollow', '#1C0D07', rough=0.8), at=(0, -29, 3), scale=(27, 15.4, 27))
        # works inside
        gear(13, 10, 3, br, at=(-9, -45, 10), hub=pale)
        gear(9, 8, 3, cu, at=(10, -45.6, -4), hub=pale)
        gear(6, 8, 3, pale, at=(11, -45.8, 13), hub=br)
        cyl(6, 7, br, at=(0, 0, 43), bevel=1.4)
        torus(5, 1.7, pale, at=(0, 0, 51), rot=(90, 0, 0))
    else:
        cyl(28, 5, br, rot=(90, 0, 0), bevel=2)
        ball(1, dial, at=(0, -1.6, 0), scale=(24, 5, 24))
        for i in range(12):
            a = math.tau * i / 12
            tube([(20 * math.cos(a), -5.2, 20 * math.sin(a)), ((16.6 if i % 3 == 0 else 18) * math.cos(a), -5.6, (16.6 if i % 3 == 0 else 18) * math.sin(a))], 1.0, teal)
        tube([(0, -8, 0), (-7, -8, 9)], 1.6, ink, radii=[1, 0.6])
        tube([(0, -8, 0), (10, -8, 12)], 1.2, ink, radii=[1, 0.6])
        ball(3, pale, at=(0, -7.6, 0), detail=4)
        ball(2.4, pale, at=(-29, 0, 0), detail=4)


def hatch_sprocket(which):
    red, br, pale = hide('#C22A2E', '#6E0F16', '#F0665A'), brass(), brass(0.13, 0.3)
    if which == 'screw':
        crystal(15, 3.4, br, at=(0, 0, -4), rot=(180, 0, 0), sides=12, tip=0.4)
        for i in range(4):
            torus(3.6 - i * 0.35, 0.9, pale, at=(0, 0, -6 - i * 2.8), rot=(8, 0, 0))
        cyl(8, 5, br, bevel=2.2)
        box(12, 2.4, 2, rig.material('slot', '#3A1C08', rough=0.6), at=(0, 0, 2.4), bevel=0.4)
        return
    if which == 'duster':
        lathe([(1.4, -26), (2.6, -24), (2.0, -10), (2.8, 0)], worked('#4A2210', '#8A4A22', '#C07E44', '#E0A868', grain='z', wear=0.6))
        lathe([(3, -2), (4.4, 0), (4.2, 4)], pale)
        soft_ = enamel('#FFF4DC', '#D8A870', '#FFFFFF', 0.6)
        rnd = random.Random(3)
        for i in range(34):
            a, k = rnd.random() * math.tau, rnd.random()
            r = 9.5 * math.sin(math.pi * (0.15 + 0.8 * k))
            ball(1, soft_, at=(r * math.cos(a), r * math.sin(a), 5 + 24 * k), scale=(4.2, 4.2, 6), rot=(0, 25 * math.cos(a), 0), detail=3)
        return
    lo, hi = (0.0, 0.64) if which == 'base' else (0.655, 1.0)
    lathe(egg_profile(ER, EH, 30, lo, hi), red if which == 'base' else br)
    cut = egg_profile(ER, EH, 100)
    r, z = cut[64]
    if which == 'base':
        torus(r - 0.6, 2.6, br, at=(0, 0, z))
        cyl(r - 2, 1.5, rig.material('hollow', '#1E0E08', rough=0.8), at=(0, 0, z + 1.4))
        torus(ER * 1.02, 1.9, br, at=(0, 0, cut[34][1]))
        for a in range(-70, 71, 28):
            rivet(pale, on_egg(ER, EH, a, 0.22, 0.6), 2.4)
        # a seam sewn by a careful hand
        for i in range(11):
            k = 0.40 + i * 0.02
            p, q = on_egg(ER, EH, -3, k, 0.5), on_egg(ER, EH, 3, k + 0.008, 0.5)
            tube([p, q], 0.7, pale)
        set_gem(6, 6, rig.gem('l', '#FFC53F', glow=0.7), pale, at=(0, -ER - 1.6, cut[27][1]), claws=0)
    else:
        torus(cut[66][0], 2.4, pale, at=(0, 0, cut[66][1]))
        for a in range(-60, 61, 24):
            tube([on_egg(ER, EH, a, k / 100, 0.3) for k in range(70, 98, 6)], 0.9, pale)
        ball(5, pale, at=(0, 0, EH + 3), detail=4)
        torus(4.6, 1.4, br, at=(0, 0, EH + 10), rot=(90, 0, 0))


def hatch_golem(which):
    st, st2 = stone(), worked('#5E4E3C', '#A8987A', '#CDBF9E', '#FFF6DC', rough=0.7, coat=0.05, wear=0.9, dirt=0.85)
    greens = [worked('#24400E', c, l, l, rough=0.85, coat=0, relief='pebble', strength=0.3, wear=0.3, dirt=0.6)
              for c, l in (('#4E8A1E', '#8CC83C'), ('#3E7418', '#6EAE2C'), ('#6AA428', '#B4DE54'))]
    if which == 'chip':
        hewn(9, 6, 7, st2, n=16, seed=5)
        moss((0, 0, 7), 5, 4, 3, n=8, lift=2, mats=greens)
        return
    hewn(ER + 2, ER - 4, EH / 2, st, at=(0, 0, EH / 2), n=54, seed=7, bevel=1.8, rough=0.04)
    pale = brass(0.16, 0.3)
    tube([on_egg(ER + 2, EH, a, k, -0.6) for a, k in ((-34, 0.70), (-18, 0.62), (-26, 0.53), (-8, 0.45), (-14, 0.36))], 1.7, pale, smooth=False)
    tube([on_egg(ER + 2, EH, a, k, -0.6) for a, k in ((38, 0.42), (28, 0.34), (36, 0.27))], 1.6, pale, smooth=False)
    moss((0, 0, EH - 1), 21, 19, 3, n=56, lift=7, mats=greens)
    moss((-27, -14, EH * 0.62), 8, 7, 5, n=12, mats=greens)
    moss((24, -20, EH * 0.36), 8, 6, 9, n=12, mats=greens)
    tube([(9, -10, EH - 2), (11, -11, EH + 5), (9, -12, EH + 9)], 1.1, greens[0])
    ball(1, enamel('#FFF4DC', '#E0A070', '#FFFFFF', 0.4), at=(9, -12, EH + 11.6), scale=(3, 3, 4))


def hatch_sprite(which):
    if which == 'shell':
        m = K.noisy(K.mat('#8CC8E4', rough=0.32, coat=0.7), [(0.38, '#4E9CC8'), (0.52, '#8ACBE8'), (0.66, '#D8F2FA')], scale=1.3, detail=3, distort=0.8, bump=0.12)
        lathe(egg_profile(ER, EH, 34), m)
        sp = enamel('#2F86C8', '#0C4E86', '#6ABDF0', 0.4)
        rnd = random.Random(8)
        for i in range(26):
            ball(rnd.uniform(1.2, 2.8), sp, at=on_egg(ER, EH, rnd.uniform(-80, 80), rnd.uniform(0.12, 0.9), -0.5), scale=(1, 0.5, 1), detail=3)
        return
    if which == 'glass':
        g = K.fresnel('#1C8FE0', '#E4FAFF', emit=0.4, rough=0.04, metal_=0.35, blend=0.5, mid='#4CC2FA')
        bm = bmesh.new()
        rows = [(0.02, 6, 0), (0.16, 8, 0.5), (0.36, 8, 0), (0.58, 8, 0.5), (0.78, 8, 0), (0.94, 6, 0.5)]
        for k, n, off in rows:
            for i in range(n):
                bm.verts.new(L.V(*on_egg(ER + 1.5, EH + 2, (i + off) * 360 / n, k)))
        bmesh.ops.convex_hull(bm, input=bm.verts)
        L.mesh_obj('g', bm, g, False)
        return
    light = glow('#FFFFFF', 2.0, base='#BDF2FF')
    for path in (((-60, 0.5), (-38, 0.60), (-16, 0.52), (4, 0.62), (24, 0.54), (48, 0.62)), ((4, 0.62), (-4, 0.74), (10, 0.84)),
                 ((-16, 0.52), (-22, 0.38), (-6, 0.28), (-12, 0.17)), ((24, 0.54), (32, 0.42), (20, 0.32), (30, 0.22)), ((-38, 0.6), (-44, 0.72), (-30, 0.82))):
        tube([on_egg(ER, EH, a, k, 0.4) for a, k in path], 1.25, light, smooth=False, radii=[1.2 - 0.9 * i / len(path) for i in range(len(path))])


def hatch_automaton(which):
    navy, br, pale = enamel('#1B4A94', '#0C2450', '#3E7ED0'), brass(0.17), brass(0.12, 0.25)
    paper = worked('#D8A860', '#FFE9BC', '#FFF6DC', '#FFFFFF', rough=0.7, coat=0.1, wear=0.2, dirt=0.4)
    paper2 = enamel('#28559A', '#0C2142', '#5A92DA', 0.5)
    if which in ('rib', 'ribB'):
        # one gore of the lantern, hinged at its foot: drawn eight times it is the open flower
        prof = egg_profile(ER, EH, 24)
        half = [(r * math.sin(math.radians(22.5)), z) for r, z in prof]
        # shown flat to the light, so the paper has to be darker than on the round lantern
        sheet, mark = (worked('#B07A34', '#EFC27C', '#FFDDA0', '#FFF0C8', rough=0.8, coat=0, wear=0.3, dirt=0.5), paper2)
        if which == 'ribB':
            sheet, mark = navy, pale
        extrude([(x, z) for x, z in half] + [(-x, z) for x, z in reversed(half)], 2, sheet, bevel=0.6)
        tube([(0, -1.6, z) for r, z in prof[1:-1:4]], 1.1, br)
        for k in (0.36, 0.62):
            extrude(soft(star_points(5.4 if k < 0.5 else 4, 2.2), 1), 1.4, mark, at=(0, -2.6, EH * k), bevel=0.4)
        return
    if which == 'stage':
        lathe([(46, 0), (47, 2), (46, 6), (44, 7)], navy)
        torus(46, 1.9, br, at=(0, 0, 6.6))
        torus(47.4, 1.6, br, at=(0, 0, 1.4))
        cyl(43, 2, worked('#5C2F17', '#9C5A2A', '#C88444', '#E8B878', grain='x', rough=0.3, coat=0.7, wear=0.4), at=(0, 0, 7.4), bevel=0.6)
        for a in range(-72, 73, 24):
            r = math.radians(a)
            cyl(4, 3, br, at=(45 * math.sin(r), -45 * math.cos(r), 9), bevel=0.8)
            ball(3.0, glow('#FFE9A6', 2.0), at=(45 * math.sin(r), -45 * math.cos(r), 11.6), detail=3)
        return
    for i in range(8):
        a = i * 45 + 22.5
        lathe_ = K.surface(9, 40, lambda u, v, a=a: (on_egg(ER * (1 + 0.055 * math.sin(math.pi * u)), EH, a - 22.5 + 45 * u, 0.02 + 0.96 * v), None),
                           paper if i % 2 == 0 else paper2, wrap=False, caps=False)
        del lathe_
        tube([on_egg(ER, EH, a - 22.5, 0.03 + 0.94 * k / 9, 0.4) for k in range(10)], 1.2, br)
    for ph in (0, -45, 45):
        x, y, z = on_egg(ER, EH, ph, 0.5, 1.8)
        extrude(soft(star_points(7, 3.2), 1), 2, br if ph else paper2, at=(x, y, z), rot=(0, 0, ph), bevel=0.6)
    lathe([(9, 0), (11, 2), (9, 5), (6, 6)], br, at=(0, 0, EH - 3))
    torus(5, 1.5, pale, at=(0, 0, EH + 8), rot=(90, 0, 0))
    lathe([(6, 0), (13, 1), (14, 4), (10, 6)], br)


HATCH = {'pip': (hatch_pip, ('open', 'door', 'ring')), 'sprocket': (hatch_sprocket, ('base', 'lid', 'screw', 'duster')),
         'golem': (hatch_golem, ('egg', 'chip')), 'sprite': (hatch_sprite, ('shell', 'glass', 'cracks')),
         'automaton': (hatch_automaton, ('lantern', 'rib', 'ribB', 'stage'))}


def hatch(who, only=()):
    if who == 'stage':
        shot('stage_cushion', cushion, px=4.0, samples=20)
        return
    make, names = HATCH[who]
    for n in names:
        if not only or n in only:
            shot(f'{who}_{n}', lambda n=n: make(n), px=3.7, line=0 if n == 'cracks' else 1.4, up=52 if who == 'pip' else 0)


def boxes():
    have = json.load(open(BOXES))
    lines = ['/** Written by art/buddies2.py: where each picture lies and turns, in drawn units (feet at 0,0, 100 tall). */',
             'type Box = readonly [number, number, number, number];',
             'export const BOX: Readonly<Record<string, Box>> = {']
    lines += [f"  {k}: [{', '.join(map(str, v['box']))}]," for k, v in sorted(have.items()) if v.get('box')]
    lines += ['};', 'export const JOINT: Readonly<Record<string, readonly [number, number]>> = {']
    lines += [f"  {k}: [{v['joint'][0]}, {v['joint'][1]}]," for k, v in sorted(have.items()) if v.get('joint')]
    lines += ['};', '/** Where the business end of the tool is at rest. */', 'export const TIP: Readonly<Record<string, readonly [number, number]>> = {']
    lines += [f"  {k.split('.')[0]}: [{v['points']['tip'][0]}, {v['points']['tip'][1]}]," for k, v in sorted(have.items()) if v.get('points')]
    lines += ['};', '']
    open(os.path.join(rig.ROOT, 'src', 'buddy', 'cast', '_boxes.ts'), 'w').write('\n'.join(lines))


if __name__ == '__main__':
    what, args = sys.argv[1], sys.argv[2:]
    os.makedirs(SCRATCH, exist_ok=True)
    if what == 'black':
        black(args or list(CAST))
    elif what == 'look':
        for k in args:
            fig = CAST[k]()
            whole(fig, 4.48, 12).save(os.path.join(SCRATCH, f'look_{k}.png'))
    elif what == 'parts':
        finals(args[0], args[1:])
    elif what == 'effects':
        effects()
    elif what == 'trail':
        trail()
    elif what == 'ghosts':
        ghosts()
    elif what == 'hatch':
        hatch(args[0], args[1:])
    elif what == 'boxes':
        boxes()
