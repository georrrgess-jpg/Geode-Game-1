"""The room of the title and of the film's second half: the player's own workshop, in layers.

    TITLE_PREVIEW=1 python art/title.py room     # a small, quick look into GEAR_SCRATCH
    python art/title.py room bench wide wide-bench

Every picture of a set is taken by the same camera, so the layers lie exactly on one another:
room (its window is a hole onto the place the player works in) and bench (from the table's back
edge down). `wide` is the same room built for a screen lying on its side.
X right, Z up, -Y towards the viewer; Z = 0 is the lower edge of the picture in the plane of the wall.
The numbers printed at the end are the ones src/intro/room.ts holds.
"""
import math
import os
import random
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
from bpy_extras.object_utils import world_to_camera_view  # noqa: E402
from PIL import Image, ImageDraw, ImageFilter  # noqa: E402

import rig  # noqa: E402
import workshops as ws  # noqa: E402

OUT = os.path.join(rig.ASSETS, 'intro')
SCRATCH = os.environ.get('GEAR_SCRATCH', '/tmp/gear')
PREVIEW = bool(os.environ.get('TITLE_PREVIEW'))
FAR, EYE = 14.0, 6.9      # the camera: distance from the wall, height
TOP, DEEP = 3.45, 4.3     # the table: height of its top, depth from the wall

WALNUT = ('#4A2412', '#8E4F24', '#C98645')
PALE = ('#6A3414', '#B86E30', '#F0AE62')
DARK = ('#2C150C', '#5C2F17', '#8A4C26')


class Set:
    """One shape of the room: the size of the view and where the window stands in it."""

    def __init__(self, w, h, px, cx, half, sill, head, name):
        self.w, self.h, self.px, self.cx, self.half, self.sill, self.head, self.name = w, h, px, cx, half, sill, head, name


UPRIGHT = Set(5.4, 9.6, 1080, 0.0, 1.86, 3.74, 5.86, '')
WIDE = Set(16.0, 8.0, 1760, 3.6, 2.55, 3.8, 6.15, 'wide-')


def stage(s, samples):
    scene = ws.reset(tilt=0, ambient=0.34, samples=samples, key=0.0, rims=False)
    for ob in [o for o in scene.collection.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(ob)
    cam = scene.camera
    cam.data.type = 'PERSP'
    cam.data.sensor_fit = 'HORIZONTAL'
    cam.data.sensor_width = 36
    cam.data.lens = 36 * FAR / s.w
    cam.data.shift_y = (s.h / 2 - EYE) / s.w
    cam.location = (0, -FAR, EYE)
    cam.rotation_euler = (math.radians(90), 0, 0)
    scene.view_settings.exposure = 0.12
    scene.cycles.adaptive_threshold = 0.05
    scene.cycles.max_bounces = 4
    # the lamp of the workshop, upper left, and its softer answer from the right; day from the window behind
    key = rig._area((s.cx - 4.2, -6.0, 11.0), 1150, rig.linear('#FFE0B0')[:3], 2.2)
    aim(key, (s.cx, -0.5, 4.6))
    fill = rig._area((s.cx + 6.0, -7.5, 5.0), 170, rig.linear('#FFC890')[:3], 5.0)
    aim(fill, (s.cx, -0.5, 4.0))
    day = rig._area((s.cx, 3.2, 6.6), 420, rig.linear('#BFE6FF')[:3], 3.4)
    aim(day, (s.cx, -3.5, TOP))
    day.visible_glossy = False  # or its square shape lies mirrored on the table
    return scene


def aim(light, at):
    light.rotation_euler = (Vector(at) - light.location).to_track_quat('-Z', 'Y').to_euler()


def shoot(s, name, rows=None, limit=160_000, opaque=False, post=None):
    """Render the set, or only the band of it from rows[0] to rows[1] (shares of the height)."""
    scene = bpy.context.scene
    k = 0.42 if PREVIEW else 1.0
    r = scene.render
    r.resolution_x, r.resolution_y = round(s.px * k), round(s.px * k * s.h / s.w)
    if rows:
        r.use_border = r.use_crop_to_border = True
        r.border_min_x, r.border_max_x = 0, 1
        r.border_min_y, r.border_max_y = 1 - rows[1], 1 - rows[0]
    with tempfile.TemporaryDirectory() as tmp:
        r.filepath = os.path.join(tmp, 'r.png')
        bpy.ops.render.render(write_still=True)
        img = Image.open(r.filepath).convert('RGBA')
    if post:
        img = post(img)
    os.makedirs(os.path.join(SCRATCH, 'title'), exist_ok=True)
    img.save(os.path.join(SCRATCH, 'title', f'{s.name}{name}.png'))
    if PREVIEW:
        return img
    save(img.convert('RGB') if opaque else img, 'title_' + s.name + name, limit)
    return img


def save(img, name, limit, start=84):
    path = os.path.join(OUT, name + '.webp')
    for quality in range(start, 40, -5):
        img.save(path, 'WEBP', quality=quality, alpha_quality=80, method=6)
        if os.path.getsize(path) <= limit:
            break
    print('wrote', name, img.size, 'quality', quality, os.path.getsize(path), flush=True)


def seen(s, label, x, y, z):
    """Where a point of the room lands in the picture, as shares of its width and height."""
    bpy.context.view_layer.update()
    scene = bpy.context.scene
    keep = scene.render.resolution_x, scene.render.resolution_y
    scene.render.resolution_x, scene.render.resolution_y = 1000, round(1000 * s.h / s.w)
    v = world_to_camera_view(scene, scene.camera, Vector((x, y, z)))
    scene.render.resolution_x, scene.render.resolution_y = keep
    print('SEEN', s.name or 'tall', label, round(v.x, 4), round(1 - v.y, 4), flush=True)


# ------------------------------------------------------------------ the far layer

def boards(s, brass):
    """Walnut boards with a rounded face, a few of them lighter, pinned with brass."""
    rnd = random.Random(4)
    woods = [ws.wood(*c, along='z', fine=f, rough=0.38, coat=0.5) for c, f in
             ((DARK, 7), (('#34190D', '#6B381C', '#9C5A2A'), 9), (('#2A140B', '#532A15', '#7E4522'), 8))]
    n = round(s.w * 1.25 / 0.62)
    # nothing shines through the joints
    behind = ws.mat('#1E0E07', rough=0.95)
    for x, z, w, h in ((s.cx, (s.head + s.h + 1.8) / 2, s.w * 3, s.h + 1.8 - s.head), (s.cx, s.sill / 2, s.w * 3, s.sill),
                       (s.cx - s.half - 0.1 - s.w, s.h / 2, s.w * 2, s.h * 1.4), (s.cx + s.half + 0.1 + s.w, s.h / 2, s.w * 2, s.h * 1.4)):
        ws.box(x, z, w, h, behind, y=0.32, d=0.05, bevel=0.0)
    x0 = -n * 0.62 / 2
    for i in range(n):
        x = x0 + 0.62 * (i + 0.5)
        m = woods[rnd.randrange(3)]
        inside = abs(x - s.cx) < s.half + 0.31
        spans = [(s.head, s.h + 1.6), (0, s.sill)] if inside else [(0, s.h + 1.6)]
        for a, b in spans:
            ws.box(x, (a + b) / 2, 0.6, b - a, m, y=0.12 - rnd.uniform(0, 0.03), d=0.22, bevel=0.06)
        for z in (s.head + 1.05,):
            ws.nail(x, z, 0.045, brass, -0.02)


def window(s, brass):
    timber = ws.wood(*WALNUT, along='z', fine=9, rough=0.36, coat=0.5)
    across = ws.wood(*WALNUT, along='x', fine=9, rough=0.36, coat=0.5)
    cx, a = s.cx, s.half
    for side in (-1, 1):
        ws.box(cx + side * (a + 0.13), (s.sill + s.head) / 2, 0.3, s.head - s.sill + 0.3, timber, y=-0.08, d=0.5, bevel=0.07)
        ws.box(cx + side * (a - 0.03), (s.sill + s.head) / 2, 0.05, s.head - s.sill, brass, y=-0.2, d=0.12, bevel=0.015)
    ws.box(cx, s.head + 0.04, 2 * a + 0.5, 0.22, across, y=-0.1, d=0.5, bevel=0.07)
    # one slim bar and a sash pushed up: the window stands open
    ws.box(cx, s.head - 0.2, 2 * a, 0.14, across, y=0.0, d=0.12, bevel=0.03)
    ws.box(cx, s.head - 0.3, 2 * a - 0.02, 0.04, brass, y=-0.05, d=0.08, bevel=0.012)
    # the sill, deep enough for things to stand on
    ws.box(cx, s.sill - 0.06, 2 * a + 0.7, 0.2, across, y=-0.35, d=0.9, bevel=0.07)
    ws.box(cx, s.sill - 0.19, 2 * a + 0.5, 0.06, brass, y=-0.6, d=0.1, bevel=0.02)


def plant(x, z, y):
    ws.pot(x, z, 0.42, 0.36, ws.stone('#8A3216', '#D06430', '#F6A062', 9), y)
    ws.lathe(x, z + 0.27, [(0.235, 0), (0.25, 0.03), (0.235, 0.06)], ws.gold('#FFC53F', 0.22), y)
    leaves = [ws.mat(c, rough=0.35, coat=0.4) for c in ('#1F8A4A', '#35B064', '#7ACB5A')]
    for i, m in enumerate(leaves):
        ws.foliage(x, z + 0.58, 0.26, m, y - 0.03 * i, 22, 5 + i, 0.19)


def books(x, z, y, seed, n=3):
    rnd = random.Random(seed)
    g = ws.gold('#FFC53F', 0.22)
    for i in range(n):
        w, h = rnd.uniform(0.13, 0.19), rnd.uniform(0.56, 0.78)
        c = ('#0E5F62', '#A83A08', '#1D4E8C', '#8A1F2C')[(i + seed) % 4]
        ws.box(x + w / 2, z + h / 2, w, h, ws.mat(c, rough=0.45, coat=0.3), y=y, d=0.46, bevel=0.035)
        for k in (0.2, 0.8):
            ws.box(x + w / 2, z + h * k, w * 1.03, 0.035, g, y=y - 0.235, d=0.02, bevel=0.008)
        x += w + 0.02


def cups(s):
    """Where the five best crystals stand on the shelf, and the place kept for the last one."""
    step = (2 * s.half + 0.1) / 6
    return [s.cx - s.half - 0.05 + step * (i + 0.5) for i in range(6)]


SHELF_UP = 0.62  # the shelf's board over the head of the window


def shelf(s, brass):
    across = ws.wood(*PALE, along='x', fine=9, rough=0.36, coat=0.5)
    z = s.head + SHELF_UP
    ws.box(s.cx, z - 0.1, 2 * s.half + 0.62, 0.2, across, y=-0.38, d=0.86, bevel=0.07)
    ws.box(s.cx, z - 0.2, 2 * s.half + 0.5, 0.055, brass, y=-0.78, d=0.06, bevel=0.02)
    for side in (-1, 1):
        x = s.cx + side * (s.half - 0.05)
        ws.tube([(x, -0.62, z - 0.2), (x, -0.42, z - 0.34), (x, -0.16, z - 0.5), (x, -0.08, z - 0.62)], 0.05, brass, False, True)
    felt = ws.velvet('#0A4F52', '#12857D', '#2CC4B0')
    xs = cups(s)
    for i, x in enumerate(xs):
        last = i == 5
        r = 0.19 if not last else 0.235
        ws.lathe(x, z, [(0.01, 0), (r, 0), (r, 0.03), (r * 0.55, 0.07), (r * 0.62, 0.11), (r * 0.98, 0.15), (r * 0.98, 0.18), (r * 0.8, 0.18)], brass, -0.46)
        ws.lathe(x, z + 0.165, [(0.01, 0.02), (r * 0.8, 0.0)], ws.mat('#2A1710', rough=0.9) if last else felt, -0.46)
        if last:
            for k in range(6):
                a = math.tau * k / 6 + 0.3
                ws.ball(x + math.cos(a) * r, z + 0.165, 0.034, ws.gem('#2CC4B0', 0.7), -0.46 + math.sin(a) * r, sub=3)


def lamp(x, z, y, brass):
    """A small brass lamp on an arm; the light it stands for is the key."""
    ws.tube([(x, 0.0, z + 0.55), (x, y * 0.6, z + 0.75), (x, y, z + 0.52)], 0.035, brass, False, True)
    ws.lathe(x, z + 0.2, [(0.34, 0), (0.31, 0.08), (0.14, 0.24), (0.08, 0.34), (0.01, 0.36)], brass, y)
    ws.ball(x, z + 0.16, 0.13, ws.glow_mat('#FFD890', 9.0), y, (1, 1, 1.15), 4)
    ws.point((x, y - 0.25, z + 0.05), 34, (1.0, 0.72, 0.36), 0.15)


def tools(x, z):
    steel = rig.steel('st', '#C8CED6', 0.24)
    handle = ws.wood(*PALE, along='z', fine=10, rough=0.38, coat=0.5)
    brass = ws.gold('#FFC53F', 0.22)
    ws.box(x, z + 0.42, 1.5, 0.12, ws.wood(*WALNUT, along='x', fine=9), y=-0.1, d=0.16, bevel=0.04)
    for i, kind in enumerate(('chisel', 'hammer', 'saw')):
        px = x - 0.5 + i * 0.5
        ws.nail(px, z + 0.42, 0.05, brass, -0.22)
        if kind == 'chisel':
            ws.chisel(px, z + 0.3, steel, handle)
        elif kind == 'hammer':
            ws.hung_hammer(px, z + 0.3, steel, handle)
        else:
            ws.saw(px, z + 0.1, steel, handle)


def room(s):
    stage(s, 10 if PREVIEW else 20)
    brass = ws.gold('#FFC53F', 0.22)
    boards(s, brass)
    beam = ws.wood(*WALNUT, along='x', fine=8, rough=0.38, coat=0.5)
    # the ceiling: one heavy beam across, brass straps on it
    ws.box(0, s.h - 0.02, s.w * 1.3, 0.62, beam, y=-0.6, d=1.0, bevel=0.1)
    for x in ((-s.w * 0.3, s.w * 0.3) if s is UPRIGHT else (-6, -2, 2, 6)):
        ws.box(x, s.h - 0.02, 0.22, 0.66, brass, y=-0.62, d=1.04, bevel=0.03)
    window(s, brass)
    shelf(s, brass)
    a = s.half
    plant(s.cx + a - 0.12, s.sill + 0.04, -0.42)
    lamp(s.cx - a - 0.22 if s is UPRIGHT else s.cx - a - 0.75, s.head - 0.2, -0.75, brass)
    if s is WIDE:
        tools(-2.4, 4.75)
        tools(-6.4, 4.75)
        plant(-4.7, TOP, -0.4)
    for i, x in enumerate(cups(s)):
        seen(s, f'cup{i}', x, -0.46, s.head + SHELF_UP + 0.17)
    seen(s, 'hole-a', s.cx - a, 0.0, s.head)
    seen(s, 'hole-b', s.cx + a, 0.0, s.sill)
    return shoot(s, 'room', limit=190_000 if s is WIDE else 160_000, post=grade)


def grade(img):
    """Quiet, darker upper corners, so that the logo stands out before the wall."""
    w, h = img.size
    a = img.getchannel('A')
    shade = Image.new('L', (w // 4, h // 4), 0)
    d = ImageDraw.Draw(shade)
    for y in range(h // 4):
        k = y / (h / 4)
        d.line((0, y, w, y), fill=int(120 * max(0.0, 1 - k / 0.3) ** 1.2))
    dark = Image.new('RGB', (w, h), (30, 12, 6))
    out = Image.composite(dark, img.convert('RGB'), shade.resize((w, h), Image.BILINEAR))
    out.putalpha(a)
    return out


# ------------------------------------------------------------------ the near layer

def bench(s):
    stage(s, 10 if PREVIEW else 24)
    brass = ws.gold('#FFC53F', 0.2)
    top = [ws.wood(*c, along='x', fine=5, rough=0.34, coat=0.5) for c in
           (PALE, ('#62300F', '#AC6428', '#E6A257'), ('#70391A', '#C27A38', '#F4B66C'))]
    front = ws.wood(*WALNUT, along='x', fine=7, rough=0.38, coat=0.5)
    panel = ws.wood('#5A2C14', '#A45E2A', '#DC9850', along='x', fine=7, rough=0.36, coat=0.5)
    wide = s.w * 0.86
    n = 5
    for i in range(n):
        y = -DEEP + DEEP / n * (i + 0.5)
        ws.box(0, TOP - 0.12, wide, 0.24, top[i % 3], y=y, d=DEEP / n - 0.025, bevel=0.035)
    # the front edge: a rounded walnut lip with a brass rail let into it
    ws.box(0, TOP - 0.14, wide, 0.34, front, y=-DEEP - 0.08, d=0.24, bevel=0.1)
    ws.box(0, TOP - 0.13, wide, 0.09, brass, y=-DEEP - 0.2, d=0.06, bevel=0.03)
    ws.box(0, 0.6, wide, 5.0, ws.wood(*DARK, along='x', fine=7), y=-DEEP + 0.35, d=0.2, bevel=0.02)
    # drawers
    count = 2 if s is UPRIGHT else 6
    each = (3.86 if s is UPRIGHT else 11.4) / count
    for row, (z, h) in enumerate(((2.42, 0.98), (1.24, 1.16))):
        for i in range(count):
            x = -each * count / 2 + each * (i + 0.5)
            ws.box(x, z, each - 0.1, h, front, y=-DEEP + 0.12, d=0.24, bevel=0.06)
            ws.box(x, z, each - 0.34, h - 0.24, panel, y=-DEEP + 0.02, d=0.14, bevel=0.05)
            ws.flat_tube([(x - 0.24, z + 0.08), (x - 0.2, z - 0.08), (x + 0.2, z - 0.08), (x + 0.24, z + 0.08)], 0.034, brass, -DEEP - 0.12, False, True)
            for q in (-1, 1):
                ws.nail(x + q * 0.24, z + 0.08, 0.055, brass, -DEEP - 0.08)
                ws.nail(x + q * (each / 2 - 0.11), z + h / 2 - 0.11, 0.035, brass, -DEEP - 0.01)
    # the round leather pad the stones are broken on
    y = -1.95
    pad = 1.5 if s is UPRIGHT else 1.75
    ws.lathe(s.cx, TOP, [(0.01, 0.05), (pad, 0.05), (pad + 0.04, 0.02), (pad + 0.04, 0)], ws.velvet('#083F42', '#0F706B', '#1FA393'), y, 72)
    ws.lathe(s.cx, TOP, [(pad, 0), (pad, 0.075), (pad + 0.05, 0.095), (pad + 0.1, 0.075), (pad + 0.1, 0)], brass, y, 72)
    for k in range(24):
        t = math.tau * k / 24
        ws.ball(s.cx + math.cos(t) * (pad - 0.1), TOP + 0.05, 0.02, brass, y + math.sin(t) * (pad - 0.1), sub=2)
    # things that live here, at the back corners
    left = -1.92 if s is UPRIGHT else s.cx - 3.4
    books(left - 0.3, TOP, -0.35, 1, 3)
    jar(left + 0.46, TOP, -0.42, brass)
    right = 1.95 if s is UPRIGHT else s.cx + 3.3
    ws.candle(right, TOP, 0.36, 0.11, -0.6)
    ws.ball(right, TOP + 0.44, 0.05, ws.glow_mat('#FFC860', 7.0), -0.6, (1, 1, 1.9), 3)
    if s is WIDE:
        books(-6.2, TOP, -0.6, 2, 4)
        jar(-1.2, TOP, -0.7, brass)
        ws.rock(-3.7, TOP + 0.24, 0.32, ws.stone('#5A4A44', '#94806F', '#D2BFA2', 5), -0.8, seed=5)
    seen(s, 'pad', s.cx, y, TOP + 0.05)
    seen(s, 'pad-right', s.cx + pad, y, TOP + 0.05)
    seen(s, 'top-back', s.cx, 0, TOP)
    seen(s, 'lip', s.cx, -DEEP - 0.2, TOP)
    from_row = 0.535 if s is UPRIGHT else 0.46
    img = shoot(s, 'bench', rows=(from_row, 1.0), limit=120_000)
    print('ROWS', from_row, img.size, flush=True)
    return img


def jar(x, z, y, brass):
    glass = ws.mat('#E8FFF8', rough=0.03, trans=0.94)
    ws.lathe(x, z, [(0.01, 0), (0.25, 0.0), (0.28, 0.08), (0.28, 0.46), (0.21, 0.55), (0.21, 0.6)], glass, y)
    ws.lathe(x, z + 0.58, [(0.01, 0.1), (0.2, 0.1), (0.24, 0.07), (0.24, 0), (0.01, 0)], brass, y)
    rnd = random.Random(6)
    for i in range(20):
        ws.ball(x + rnd.uniform(-0.17, 0.17), z + 0.07 + rnd.uniform(0, 0.3), 0.07,
                ws.gem(('#E5324A', '#FFC53F', '#2CC4B0', '#2F86F0')[i % 4], 0.5), y + rnd.uniform(-0.14, 0.12), sub=1)


JOBS = {
    'room': lambda: room(UPRIGHT), 'bench': lambda: bench(UPRIGHT),
    'wide': lambda: room(WIDE), 'wide-bench': lambda: bench(WIDE),
}

if __name__ == '__main__':
    for job in sys.argv[1:] or list(JOBS):
        JOBS[job]()
