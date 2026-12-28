"""The geode chest in three grades, its padlocks, the round table it lands on and the prizes that leap out.

    python art/chests.py [--look] <name> ...

chest names     <grade>_<part>: grade walnut, silver, gold; part body, lid, half, open
lock names      lock, lockopen
stage names     table, room, cone, keylight
prize names     prize_coins, prize_gems, prize_key, prize_egg, prize_lamp, prize_bell, prize_case, prize_dust
thrown names    toss_coin, toss_edge, toss_sky, toss_ruby, toss_leaf, toss_violet: single pieces that fly out of the box
treasure        hoard: the heap in the open box, drawn over any <grade>_body (its front wall is cut out already)
old names       old: writes closed, peek, ajar, swing, high, open, over from the walnut parts and the hoard (run after them)
anchors         prints where locks, keyhole, hinge and foot lie, as fractions of the picture

All parts of a grade share one camera, so drawn over each other they are the chest. --look renders a
quarter size into the scratch folder and leaves src/assets alone.
"""
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import turntable as table  # noqa: E402
from hammers_lib import (U, V, ball, box, crystal, cyl, extrude, glow, group, jewel, rivet, set_gem,  # noqa: E402
                         smooth_lathe, torus, tube, worked)

LOOK = '--look' in sys.argv
SCRATCH = os.environ.get('GEAR_SCRATCH', table.SCRATCH)
TILT = 26.0  # everything that stands on the table is seen from here
YAW = 17.0


# ---------------------------------------------------------------- camera, render, finish
def studio(tilt=TILT, exposure=0.12):
    scene = rig.reset(view=4, tilt=tilt)
    scene.view_settings.exposure = exposure
    strip = rig._area((-1.2, -5.2, 5.4), 150, (1.0, 0.95, 0.86), 4.0)
    strip.data.shape, strip.data.size_y = 'RECTANGLE', 0.35
    return scene


def axes(tilt=TILT):
    a = math.radians(tilt)
    return Vector((1, 0, 0)), Vector((0, math.sin(a), math.cos(a)))


def aim(centre, view, tilt=TILT):
    """Put the camera so that `centre` (units, right and up on the picture plane) is the middle."""
    a = math.radians(tilt)
    right, up = axes(tilt)
    cam = bpy.context.scene.camera
    cam.data.ortho_scale = view * U
    cam.location = Vector((0, -10 * math.cos(a), 10 * math.sin(a))) + right * centre[0] * U + up * centre[1] * U


def flat(p, tilt=TILT, yaw=0.0):
    """Where a point in units lies on the picture plane, in units."""
    right, up = axes(tilt)
    v = Matrix.Rotation(math.radians(yaw), 3, 'Z') @ Vector(p)
    return v.dot(right), v.dot(up)


def bounds(tilt=TILT):
    """What the scene covers on the picture plane: left, bottom, right, top in units."""
    right, up = axes(tilt)
    deps = bpy.context.evaluated_depsgraph_get()
    xs, ys = [], []
    for o in bpy.context.scene.collection.objects:
        if o.type not in ('MESH', 'CURVE') or o.hide_render:
            continue
        e = o.evaluated_get(deps)
        me = e.to_mesh()
        for v in me.vertices:
            w = e.matrix_world @ v.co
            xs.append(w.dot(right) / U)
            ys.append(w.dot(up) / U)
        e.to_mesh_clear()
    return min(xs), min(ys), max(xs), max(ys)


def fit(size, tilt=TILT, side=0.062, below=0.085, above=0.062):
    """Aim so that everything in the scene stands inside the margins; returns centre and view."""
    w, h = size
    x0, y0, x1, y1 = bounds(tilt)
    view = max((x1 - x0) / (1 - 2 * side), (y1 - y0) / (1 - below - above) * w / h)
    high = view * h / w
    centre = ((x0 + x1) / 2, y0 - below * high + high / 2)
    aim(centre, view, tilt)
    return centre, view


def snap(size, samples=24):
    scene = bpy.context.scene
    k = 0.4 if LOOK else 1
    w, h = size
    scene.render.resolution_x, scene.render.resolution_y = int(w * k), int(h * k)
    scene.render.resolution_percentage = 100
    scene.cycles.samples = 8 if LOOK else samples
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.seed = 3
    scene.render.use_persistent_data = True
    path = os.path.join(SCRATCH, 'shot_%d.png' % os.getpid())
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = Image.open(path).convert('RGBA')
    img.load()
    os.remove(path)
    return img if img.size == (w, h) else img.resize((w, h), Image.LANCZOS)


def dress(img, line=2.0, sat=1.12, shine=0.0, shadow=None):
    """Colour, warm ink edge, glow and the shadow underneath. shadow = polygon or box in pixels."""
    a = img.getchannel('A')
    img = ImageEnhance.Color(img.convert('RGB')).enhance(sat)
    img.putalpha(a)
    if line:
        img = table.keyline(img, line)
    if shine:
        img = L.bloom(img, shine, 0.02, 225)
    if shadow:
        mask = Image.new('L', img.size, 0)
        d = ImageDraw.Draw(mask)
        if len(shadow) == 4 and not isinstance(shadow[0], tuple):
            d.ellipse(shadow, fill=130)
        else:
            d.polygon(shadow, fill=130)
        base = Image.new('RGBA', img.size, (*table.SHADOW, 0))
        base.putalpha(clear(mask.filter(ImageFilter.GaussianBlur(img.width * 0.016))))
        base.alpha_composite(img)
        img = base
    return img


def clear(mask, edge=3):
    """Nothing may touch the outermost pixels."""
    keep = Image.new('L', mask.size, 0)
    ImageDraw.Draw(keep).rectangle((edge, edge, mask.width - 1 - edge, mask.height - 1 - edge), fill=255)
    return ImageChops.multiply(mask, keep.filter(ImageFilter.GaussianBlur(1)))


def save(img, name, limit, quality=84, soft=88):
    out = os.path.join(SCRATCH, 'look') if LOOK else rig.ASSETS
    path = os.path.join(out, name + '.webp')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.putalpha(clear(img.getchannel('A'), 2))
    while True:
        img.save(path, 'WEBP', quality=quality, alpha_quality=soft, method=6)
        if os.path.getsize(path) <= limit or quality < 62:
            break
        quality -= 4
    print('WROTE', name, img.size, 'q', quality, os.path.getsize(path),
          img.getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox(), '%.0fs' % (time.time() - START), flush=True)


START = time.time()


# ---------------------------------------------------------------- materials
def walnut(k=1.0, grain='x', scale=0.9):
    return worked(shade('#3A1B0C', k), shade('#8A4A22', k), shade('#BC783C', k), edge=shade('#F0AE66', k), grain=grain,
                  rough=0.36, coat=0.5, strength=0.16, scale=scale)


def shade(c, k):
    return '#' + ''.join('%02X' % max(0, min(255, int(int(c[i:i + 2], 16) * k))) for i in (1, 3, 5))


def brass():
    return worked('#8E5414', '#F0A92E', '#FFCB5E', edge='#FFF4C8', metal=0.88, rough=0.24, relief='fine', strength=0.04)


def polished():
    return worked('#A8620C', '#FFC53F', '#FFDE8A', edge='#FFFBE0', metal=0.9, rough=0.15, strength=0, dirt=0.5)


def aged():
    """Old satin brass for the plainest chest: bright gold is kept for the gold one."""
    return worked('#3E2610', '#8E6428', '#B08440', edge='#E2BC74', metal=0.8, rough=0.42, relief='fine', strength=0.08, soot='#1E1006')


def aged_shine():
    return worked('#54330F', '#A87832', '#C89A50', edge='#F0D08E', metal=0.82, rough=0.34, strength=0, dirt=0.6)


def silver():
    return worked('#5A6A84', '#B4C4DC', '#DCE8F8', edge='#FFFFFF', metal=0.85, rough=0.24, relief='fine', strength=0.04,
                  soot='#141820')


def iron():
    return worked('#2C3444', '#56637C', '#7E8EAC', edge='#D8E4F6', metal=0.85, rough=0.34, relief='hammered', strength=0.6)


def felt(dark='#0A4F52', main='#12857D', light='#1FA598'):
    return worked(dark, main, light, rough=0.9, coat=0, wear=0, relief='fine', strength=0.22, dirt=0.5)


def hide(dark, main, light, edge=None):
    return worked(dark, main, light, edge=edge or light, rough=0.5, coat=0.3, relief='pebble', strength=0.3, wear=0.6)


def vary(o, seed):
    """Slide the grain, so that no two boards are cut from the same place."""
    r = L.seeded(seed)
    off = Vector((r.uniform(-9, 9), r.uniform(-9, 9), r.uniform(-9, 9)))
    o.data.transform(Matrix.Translation(off))
    o.location -= o.rotation_euler.to_matrix() @ off
    return o


def pool(rx, ry, core='#FFF3BE', mid='#FFA824', edge='#7A2A06', strength=1.25):
    """Light lying in the bottom of something: white-gold in the middle, sinking to ember at the walls."""
    m = rig.material('pool', edge, rough=0.6)
    n, l, p = L._nodes(m)
    ball_ = n.new('ShaderNodeTexGradient')
    ball_.gradient_type = 'SPHERICAL'
    l.new(L._coords(n, l, (1 / (rx * U), 1 / (ry * U), 0)), ball_.inputs['Vector'])
    l.new(L._ramp(n, l, ball_.outputs['Fac'], (0.0, edge), (0.85, core), (0.4, mid)), p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = strength
    return m


def mint(color='#FFC02E'):
    """Fresh coins: bright even where they reflect the dark room."""
    return rig.material('mint', color, metal=0.85, rough=0.2, coat=0.4, emit='#FF9E12', emit_strength=0.2)


# ---------------------------------------------------------------- the chest
W, D = 104, 66
RIM = 54
RAD = D / 2  # the lid is a flattened half barrel
HIGH = 0.86
LOCKS = (-31, 0, 31)
LOCK_AT = [(x, -D / 2 - 6.5, RIM - 4.5) for x in LOCKS]
KEYHOLE = (0, -D / 2 - 5.2, 17.5)
CHEST = (640, 640)
ANGLES = dict(lid=0, peek=-8, ajar=-20, half=-52, high=-80, open=-101, over=-112)
# centre and view of the one camera all chest parts share (what `fit` gave for the gold one, wide open)
FRAME = ((0.0, 61.0), 202.0)


class Grade:
    def __init__(self, name):
        self.name = name
        gold = name == 'gold'
        self.metal = {'walnut': aged, 'silver': silver, 'gold': brass}[name]()
        self.shine = {'walnut': aged_shine, 'silver': silver, 'gold': polished}[name]()
        self.wood = walnut({'walnut': 1.05, 'silver': 0.62, 'gold': 0.8}[name])
        self.back = worked('#3A0A10', '#8E1424', '#B8283A', rough=0.4, coat=0.5, relief='fine', strength=0.1) if gold else \
            worked('#0A1C40', '#1C4488', '#3060B0', rough=0.4, coat=0.5, relief='fine', strength=0.1) if name == 'silver' else \
            worked('#1E0E06', '#4A2410', '#6A3818', rough=0.4, coat=0.5, relief='fine', strength=0.1)
        self.felt = felt('#5A0614', '#B4122C', '#DC3850') if gold else felt()
        self.big = rig.gem('big', '#1E62F0' if name == 'silver' else '#E81838', glow=0.4)
        self.small = rig.gem('small', '#6FE0FF' if name == 'silver' else '#17D8BE', glow=0.35)
        self.gold = gold
        self.silver = name == 'silver'


def arch(r, length, mat, x, bevel=1.4, a0=0.0, a1=180.0, thick=None, segs=30):
    """A bent bar over the lid: a slice of a hollow half barrel lying along X, round (y=-RAD, z=0)."""
    thick = thick or r * 0.5
    bm = bmesh.new()
    cuts = []
    for i in range(segs + 1):
        a = math.radians(a0 + (a1 - a0) * i / segs)
        ring = []
        for xx, rr in ((-length / 2, r), (length / 2, r), (length / 2, r - thick), (-length / 2, r - thick)):
            ring.append(bm.verts.new(V(xx, rr * math.cos(a), rr * math.sin(a) * HIGH)))
        cuts.append(ring)
    for a, b in zip(cuts, cuts[1:]):
        for k in range(4):
            bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
    bm.faces.new(cuts[0][::-1])
    bm.faces.new(cuts[-1])
    o = L.mesh_obj('arch', bm, mat, True, bevel)
    o.location = V(x, -RAD, 0)
    return o


def on_lid(x, deg, lift=0.0):
    a = math.radians(deg)
    return (x, -RAD + (RAD + lift) * math.cos(a), (RAD + lift) * math.sin(a) * HIGH)


def lid_parts(g):
    """Built round the hinge, the back edge of the mouth, and shut."""
    n = 7
    for i in range(n):  # staves
        s = arch(RAD - 0.4 + (i % 2) * 0.5, W - 8, g.wood, 0, 1.3, 180 * i / n + 0.8, 180 * (i + 1) / n - 0.8, thick=6, segs=6)
        vary(s, 40 + i)
    # the round ends
    for s in (-1, 1):
        arch(RAD - 3, 4, g.wood, s * (W / 2 - 6), 0.6, thick=RAD - 4)
        arch(RAD + 2.6, 8, g.metal, s * (W / 2 - 3.5), 1.6, thick=6)
        for e in (-1, 1):
            pts = [on_lid(s * (W / 2 - 3.5) + e * 3.6, 180 * i / 14, 2.4) for i in range(15)]
            tube(pts, 1.1, g.shine)
        if g.gold or g.silver:
            set_gem(7, 7, g.big if g.gold else g.small, g.shine, at=(s * (W / 2 - 1.6), -RAD, 12), rot=(0, 0, 90 * s))
        else:
            ball(5, g.shine, at=(s * (W / 2 - 2.4), -RAD, 11), scale=(0.5, 1, 1))
        for i in range(7):
            rivet(g.shine, on_lid(s * (W / 2 - 3.5), 12 + 26 * i, 2.8), 1.7)
    # bands over the crown, one to each side lock
    for x in (LOCKS[0], LOCKS[2]):
        w = 11 if not g.gold else 13
        arch(RAD + 1.8, w, g.metal, x, 1.4, thick=5)
        for e in (-1, 1):
            tube([on_lid(x + e * (w / 2 - 0.6), 180 * i / 14, 1.9) for i in range(15)], 1.0, g.shine)
        for d in (35, 60, 85, 110, 135, 160):
            rivet(g.shine, on_lid(x, d, 2.4), 2.0)
        if g.gold:
            for d in (128, 150):
                p = on_lid(x, d, 2.2)
                set_gem(3.4, 3.4, g.small, g.shine, at=p, rot=(d - 180, 0, 0), claws=0)
    if g.gold:  # a third band with stones, scrolls beside it, a crest on the crown
        arch(RAD + 1.8, 17, g.metal, 0, 1.4, 6, 166, thick=5)
        for e in (-1, 1):
            tube([on_lid(e * 7.9, 6 + 160 * i / 14, 1.9) for i in range(15)], 1.0, g.shine)
            for d in (118, 138):
                curls(g.shine, e * 12, on_lid(0, d, 0.6), e)
        set_gem(4.6, 4.6, g.small, g.shine, at=on_lid(0, 115, 2.2), rot=(115 - 180, 0, 0), claws=4)
        crest(g)
        tiara(g)
    if g.silver:
        for s in (-1, 1):
            curls(g.shine, s * 5, on_lid(0, 148, 1.4), s)
    # the frame round the mouth
    for y in (-2.5, -D + 2.5):
        box(W + 2, 6.5, 7, g.metal, at=(0, y, 2.4), bevel=1.8)
    for s in (-1, 1):
        box(7, D - 1, 7, g.metal, at=(s * (W / 2 - 2.6), -RAD, 2.4), bevel=1.8)
    tube([(-W / 2 + 1, -D - 0.9, 5.2), (W / 2 - 1, -D - 0.9, 5.2)], 0.9, g.shine)
    for x in (-45, -17, -11, 11, 17, 45):
        rivet(g.shine, (x, -D - 1.0, 2.4), 1.6)
    # a tongue over every staple, and the stone over the middle one
    for x in (LOCKS[0], LOCKS[2]):
        extrude([(-7, 12), (7, 12), (7, -2), (4.5, -5), (-4.5, -5), (-7, -2)], 3.6, g.shine, at=(x, -D - 2, 1.5), bevel=1.2)
    k = 1.16 if g.gold else 1.0
    extrude([(x * k, z * k) for x, z in ((-10, 13), (0, 18), (10, 13), (11, 2), (6, -5), (-6, -5), (-11, 2))], 4.4, g.shine,
            at=(0, -D - 2.6, 3), bevel=1.6)
    set_gem(6.4 * k, 7.0 * k, g.big, g.metal, at=(0, -D - 5.4, 9.4 * k), rot=(0, 0, 0), sides=10)
    # the lining: buttoned felt in a frame
    lining(g)


def lining(g):
    w, d = W - 17, D - 15
    bm = bmesh.new()
    nx, ny = 88, 52
    rows = []
    for j in range(ny + 1):
        row = []
        for i in range(nx + 1):
            x, y = (i / nx - 0.5) * w, (j / ny - 0.5) * d
            puff = abs(math.sin(math.pi * (x / 17 + y / 17))) * abs(math.sin(math.pi * (x / 17 - y / 17)))
            # flat towards the edge, so that the cushions do not swallow the trim
            puff *= min(1, (w / 2 - abs(x)) / 5, (d / 2 - abs(y)) / 5)
            row.append(bm.verts.new(V(x, y, -0.6 - 3.0 * max(0, puff) ** 0.6)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(nx):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    o = L.mesh_obj('lining', bm, g.felt, True)
    o.location = V(0, -RAD, -0.2)
    box(w, d, 2, g.felt, at=(0, -RAD, 1.2), bevel=0.3)
    for i in range(-5, 6):
        for j in range(-3, 4):
            x, y = (i + j) * 8.5, (i - j) * 8.5
            in_, off = (11, 17.5) if g.gold else (4, 12)
            if abs(x) < w / 2 - in_ and abs(y) < d / 2 - in_ and math.hypot(x, y) > off:
                ball(1.4, g.shine, at=(x, -RAD + y, -1.1), detail=3)
    for y in (-RAD - d / 2, -RAD + d / 2):
        tube([(-w / 2, y, -1.4), (w / 2, y, -1.4)], 1.4, g.shine)
    for s in (-1, 1):
        tube([(s * w / 2, -RAD - d / 2, -1.4), (s * w / 2, -RAD + d / 2, -1.4)], 1.4, g.shine)
    if not g.gold:
        set_gem(8.5, 8.5, g.big, g.shine, at=(0, -RAD, -3.0), rot=(90, 0, 0), sides=10)
        return
    # the gold chest: a broad jewelled frame, and the ruby in a sunburst
    for s in (-1, 1):
        box(w, 8.4, 3, g.shine, at=(0, -RAD + s * (d / 2 - 4), -2.2), bevel=1.1)
        box(8.4, d, 3, g.shine, at=(s * (w / 2 - 4), -RAD, -2.2), bevel=1.1)
        tube([(-w / 2 + 8.6, -RAD + s * (d / 2 - 8.6), -3), (w / 2 - 8.6, -RAD + s * (d / 2 - 8.6), -3)], 1.0, g.metal)
        tube([(s * (w / 2 - 8.6), -RAD - d / 2 + 8.6, -3), (s * (w / 2 - 8.6), -RAD + d / 2 - 8.6, -3)], 1.0, g.metal)
        for x in (-23, 0, 23):
            set_gem(3.3, 3.3, g.small, g.metal, at=(x, -RAD + s * (d / 2 - 4), -4.0), rot=(90, 0, 0), claws=0)
        set_gem(3.3, 3.3, g.small, g.metal, at=(s * (w / 2 - 4), -RAD, -4.0), rot=(90, 0, 0), claws=0)
        for q in (-1, 1):
            ball(3.4, g.metal, at=(s * (w / 2 - 4), -RAD + q * (d / 2 - 4), -3.4), scale=(1, 1, 0.7), detail=3)
    cyl(12.6, 1.6, g.metal, at=(0, -RAD, -3.0), sides=64, bevel=0.5)
    for i in range(16):
        a = math.tau * i / 16
        far = 17.4 if i % 2 == 0 else 14.6
        tube([(k * math.cos(a), -RAD + k * math.sin(a), -3.6) for k in (8, 11, far)], 2.4, g.shine, radii=[1.2, 1.1, 0.25])
    set_gem(9.6, 9.6, g.big, g.shine, at=(0, -RAD, -4.6), rot=(90, 0, 0), sides=10)


def curls(mat, dx, at, side):
    x, y, z = at
    tube([(x + dx, y, z), (x + dx + side * 6, y + 1.6, z + 2.6), (x + dx + side * 11, y + 0.4, z), (x + dx + side * 8, y - 1.6, z - 3),
          (x + dx + side * 5.5, y - 0.6, z - 1)], 1.1, mat, radii=[0.5, 1, 1.1, 0.9, 0.5])


def tiara(g):
    """A fan of points round the ruby on the front edge, leaning out: shut it crowns the lock, and it is what stands
    above the lid once that is thrown back and the crown on top is out of sight."""
    lean = 27.0
    rays = 7
    out = []
    for i in range(rays * 8 + 1):  # a scalloped shell
        a = math.radians(-84 + 168 * i / (rays * 8))
        lobe = abs(math.sin(math.pi * i / 8))
        k = (18.5 + 5.5 * math.cos(a)) * (0.80 + 0.20 * lobe ** 0.6)
        out.append((k * math.sin(a), k * math.cos(a)))
    out += [(7, -4), (-7, -4)]

    def make():
        extrude(out[::-1], 2.4, g.shine, bevel=0.8)
        tube([(x, -1.6, z) for x, z in out[:-2]], 1.0, g.shine)
        for i in range(rays):
            a = math.radians(-84 + 168 * (i + 0.5) / rays)
            k = 18.5 + 5.5 * math.cos(a)
            tube([(q * math.sin(a), -2.0, q * math.cos(a)) for q in (6, k * 0.6, k * 0.86)], 1.5, g.shine, radii=[0.6, 1.0, 0.8])
            ball(2.7 if i % 2 else 2.2, g.big if i % 2 else g.shine, at=(k * 1.03 * math.sin(a), -1, k * 1.03 * math.cos(a)), detail=3)
    group(L.collect(make), at=(0, -D - 3.2, 9), rot=(lean, 0, 0))


def crest(g):
    """A small crown standing on the gold lid: you know this chest by its outline."""
    top = RAD * HIGH + 1
    cyl(12, 4, g.shine, at=(0, -RAD, top + 1), bevel=1.4)
    torus(11.4, 1.5, g.shine, at=(0, -RAD, top + 3.4))
    for i in range(8):
        a = math.tau * (i + 0.5) / 8
        x, y = 10.6 * math.cos(a), 10.6 * math.sin(a)
        tube([(x, -RAD + y, top + 3), (x * 1.12, -RAD + y * 1.12, top + 8), (x * 1.3, -RAD + y * 1.3, top + 13)], 2.2, g.metal,
             radii=[1.3, 0.9, 0.45])
        ball(1.9, g.big if i % 2 else g.shine, at=(x * 1.32, -RAD + y * 1.32, top + 14.4), detail=3)
    ball(8.6, g.big, at=(0, -RAD, top + 5), scale=(1, 1, 0.95), detail=2)
    for p in bpy.context.scene.collection.objects[-1].data.polygons:
        p.use_smooth = False


def body_parts(g):
    h = RIM - 8
    base = 8
    # three boards a side with a groove between
    for i in range(3):
        z = base + h * (i + 0.5) / 3
        t = h / 3 - 0.7
        for s in (-1, 1):
            vary(box(W - 6, 6, t, g.wood, at=(0, s * (RAD - 4), z), bevel=1.3), i * 4 + s + 2)
            side = walnut(dict(walnut=1.0, silver=0.62, gold=0.8)[g.name], 'y') if i == 0 and s < 0 else SIDE.get(g.name)
            SIDE[g.name] = side
            vary(box(6, D - 8, t, side, at=(s * (W / 2 - 6), 0, z), bevel=1.3), i * 4 + s + 30)
    # inside: felt walls, a floor of light far down
    for s in (-1, 1):
        box(W - 14, 2, h - 2, g.felt, at=(0, s * (RAD - 7.6), base + h / 2), bevel=0.4)
        box(2, D - 14, h - 2, g.felt, at=(s * (W / 2 - 9.6), 0, base + h / 2), bevel=0.4)
    box(W - 14, D - 14, 2, pool(66, 40), at=(0, 0, RIM - 18), bevel=0.2)
    lamp = bpy.data.lights.new('inner', 'POINT')
    lamp.energy, lamp.color, lamp.shadow_soft_size = 7, (1.0, 0.72, 0.34), 0.3
    o = L.link(bpy.data.objects.new('inner', lamp))
    o.location = V(0, 0, RIM - 10)
    # mouldings
    for s in (-1, 1):
        box(W + 1, 7, 6, g.metal, at=(0, s * (RAD - 3), RIM - 3), bevel=1.8)
        box(7, D, 6, g.metal, at=(s * (W / 2 - 3), 0, RIM - 3), bevel=1.8)
        box(W + 5, 8, 8, g.metal, at=(0, s * (RAD - 2), base + 1), bevel=2.4)
        box(8, D + 4, 8, g.metal, at=(s * (W / 2 - 2), 0, base + 1), bevel=2.4)
    tube([(-W / 2 - 1, -RAD - 1.8, base + 5.4), (W / 2 + 1, -RAD - 1.8, base + 5.4)], 1.1, g.shine)
    for i in range(12):
        rivet(g.shine, (-44 + i * 8, -RAD - 2.4, base + 1), 1.5)
    # posts on the corners, feet under them
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(9, 9, h - 2, g.metal, at=(sx * (W / 2 - 3), sy * (RAD - 3), base + h / 2 - 1), bevel=2.6)
            ball(2.4, g.shine, at=(sx * (W / 2 - 3), sy * (RAD - 3), RIM - 0.4), scale=(1, 1, 0.5), detail=3)
            if g.gold:
                ball(8.4, g.shine, at=(sx * (W / 2 - 3), sy * (RAD - 3), 4.5), scale=(1.05, 1.05, 0.62))
                for k in (-1, 0, 1):
                    if sy < 0:
                        ball(3.2, g.shine, at=(sx * (W / 2 - 3) + k * 4.6, -RAD - 4 + abs(k), 2.6), detail=3)
            else:
                smooth_lathe([(0.1, 0), (5.2, 0.4), (7.2, 3.4), (5.8, 6.4), (4.4, 8)], g.shine, at=(sx * (W / 2 - 3), sy * (RAD - 3), 0), sides=40)
        for z in (16, 28, 40):
            rivet(g.shine, (sx * (W / 2 - 3), -RAD - 1.8, z), 1.9)
        # a ring to carry it by
        cyl(5.4, 3, g.metal, at=(sx * (W / 2 - 1), 0, 38), rot=(0, 90, 0), bevel=1)
        torus(8.4, 2.0, g.shine, at=(sx * (W / 2 + 2.2), 0, 30), rot=(0, 90 - sx * 8, 0))
        if g.silver:  # guards that climb the front in a point
            extrude([(0, 0), (-sx * 15, 0), (0, 22)], 2.4, g.metal, at=(sx * (W / 2 - 7), -RAD - 1.2, base + 4), bevel=0.8)
            rivet(g.small, (sx * (W / 2 - 11.5), -RAD - 2.6, base + 9), 2.2)
    # a plate of darker leather behind every lock, with its staple: locks read against it whatever the metal
    for x in LOCKS:
        side = x != 0
        w = 11.5 if side else 14.5
        pts = [(-w, 22), (w, 22), (w, 0), (w * 0.62, -7), (0, -10), (-w * 0.62, -7), (-w, 0)] if side else \
            [(-w, 22), (w, 22), (w, -6), (w * 0.86, -16), (0, -25), (-w * 0.86, -16), (-w, -6)]
        extrude([(a * 1.1, b * 1.06) for a, b in pts], 3, g.metal, at=(x, -RAD - 1.4, RIM - 24), bevel=1)
        extrude([(a * 0.92, b * 0.92) for a, b in pts], 3.4, g.back, at=(x, -RAD - 2.0, RIM - 24), bevel=0.9)
        torus(3.3, 1.35, g.shine, at=(x, -RAD - 5, RIM - 4.5), rot=(0, 90, 0))
    # the keyhole: a brass eye with a dark hole that can be lit
    x, y, z = KEYHOLE
    cyl(8.2, 2.6, g.shine, at=(x, y + 1.6, z), rot=(90, 0, 0), bevel=1)
    torus(7.4, 1.2, g.metal, at=(x, y + 0.2, z), rot=(90, 0, 0))
    dark = rig.material('hole', '#0C0503', rough=0.9)
    cyl(2.7, 1.2, dark, at=(x, y, z + 1.7), rot=(90, 0, 0), bevel=0.1)
    extrude([(-1.3, 1), (1.3, 1), (2.5, -5.2), (-2.5, -5.2)], 1.2, dark, at=(x, y, z), bevel=0.1)
    if g.gold:
        for s in (-1, 1):
            set_gem(4.0, 4.0, g.small, g.shine, at=(s * 17.6, -RAD - 1.6, 20), claws=4)
            for q in (-1, 1):
                tube([(s * 17.6, -RAD - 1.2, 20 + q * 6), (s * 14.2, -RAD - 1.4, 20 + q * 9), (s * 17.6, -RAD - 1.4, 20 + q * 13),
                      (s * 20.8, -RAD - 1.2, 20 + q * 10.5)], 1.0, g.shine, radii=[0.5, 1, 1, 0.5])


SIDE = {}


def chest(grade, part, look_all=False):
    studio()
    g = Grade(grade)
    parts = []
    if part == 'body' or look_all:
        parts += L.collect(lambda: body_parts(g))
    if part != 'body':
        lid = L.collect(lambda: lid_parts(g))
        hinge = group(lid, at=(0, RAD, RIM), rot=(ANGLES[part], 0, 0))
        parts.append(hinge)
        if part not in ('lid',):
            # the light below falls on the lining
            lamp = bpy.data.lights.new('under', 'POINT')
            lamp.energy, lamp.color, lamp.shadow_soft_size = 26, (1.0, 0.7, 0.3), 0.5
            o = L.link(bpy.data.objects.new('under', lamp))
            o.location = Matrix.Rotation(math.radians(YAW), 3, 'Z') @ V(0, -8, RIM + 2)
    group([p for p in parts if p.name != 'under'], rot=(0, 0, YAW))
    bpy.context.view_layer.update()
    if part == 'open' and grade == 'gold':
        print('WIDEST', bounds(), flush=True)
    aim(*FRAME)
    img = snap(CHEST)
    shadow = None
    if part == 'body':
        shadow = [px((x * 1.0 + 7, y, 0)) for x, y in ((-W / 2 - 5, -RAD - 5), (W / 2 + 5, -RAD - 5), (W / 2 + 8, RAD), (-W / 2, RAD))]
    img = dress(img, 2.2, shine=0.35 if part in ('body',) else 0.12, shadow=shadow)
    return img


def heap(x, y):
    """Height of the treasure in the box: under the rim at the walls, a hill towards the back."""
    u, v = x / 46, (y - 3) / 27
    return RIM - 6.5 + 13 * max(0.0, 1 - u * u) ** 0.8 * max(0.0, 1 - v * v) ** 0.8 + 1.4 * math.sin(x * 0.21 + 1) * math.cos(y * 0.17)


def hoard():
    """One heap for all three grades, seen past the front wall: the box holds it out of the picture."""
    studio()
    g = Grade('gold')
    top = L.collect(lambda: body_parts(g))
    walls = [o for o in bpy.context.scene.collection.objects if o.type in ('MESH', 'CURVE')]
    for o in walls:
        o.is_holdout = True
    r = L.seeded(21)
    m, s = mint('#F0960E'), mint()

    def penny(at, rot, k=8.0):
        # plainer than coin(): this small, its ember face would read as a hole
        group([cyl(k, 2.8, s, bevel=0.9, sides=40), torus(k * 0.84, 0.75, m, at=(0, 0, 1.4)), cyl(k * 0.76, 0.5, s, at=(0, 0, 1.4), bevel=0.1),
               jewel(k * 0.36, k * 0.5, m, at=(0, 0, 1.7), rot=(-90, 0, 0), sides=4, height=0.4)], at, rot)

    def things():
        # a bed of gold, so that no gap looks through the heap
        bm = bmesh.new()
        nx, ny = 60, 36
        rows = [[bm.verts.new(V((i / nx - 0.5) * 87, (j / ny - 0.5) * 50, heap((i / nx - 0.5) * 87, (j / ny - 0.5) * 50) - 1.6)) for i in range(nx + 1)]
                for j in range(ny + 1)]
        for a, b in zip(rows, rows[1:]):
            for i in range(nx):
                bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
        L.mesh_obj('bed', bm, L.bumped(rig.material('under', '#B8620A', metal=0.7, rough=0.4, emit='#C05A08', emit_strength=0.3), 'pebble', 0.6), True)
        spots = []
        for _ in range(4000):
            x, y = r.uniform(-39, 39), r.uniform(-21, 21)
            if all((x - a) ** 2 + (y - b) ** 2 > 7.0 ** 2 for a, b in spots):
                spots.append((x, y))
        for x, y in spots:
            e = 1.5
            sx, sy = (heap(x + e, y) - heap(x - e, y)) / (2 * e), (heap(x, y + e) - heap(x, y - e)) / (2 * e)
            tilt = (math.degrees(math.atan(sy)) + r.uniform(-4, 40), -math.degrees(math.atan(sx)) + r.uniform(-22, 22), r.uniform(0, 90))
            penny((x, y, heap(x, y) + r.uniform(-0.6, 1.4)), tilt)
        stones = ((-24, 6, 8.6, '#17D8BE'), (1, 9, 11.0, '#E81838'), (25, 7, 8.8, '#1E62F0'), (-9, -9, 6.6, '#FFA51E'), (15, -8, 7.2, '#17D8BE'),
                  (-34, -8, 5.6, '#1E62F0'), (36, -9, 5.4, '#E81838'))
        for i, (x, y, k, c) in enumerate(stones):
            big_gem(rig.gem('h%d' % i, c, glow=0.3), k, (x, y, heap(x, y) + k * 0.55), ((8, 26, 14, 30, -6, 20, 24)[i], (-34, 30, 26, -20, 24, 30, -30)[i], r.uniform(0, 45)))
        pearl = rig.material('pearl', '#FFF1DC', rough=0.16, coat=1, emit='#FFD9B0', emit_strength=0.14)
        for i in range(17):
            t = i / 16
            x, y = -27 + 25 * t, -4 - 11 * math.sin(math.pi * t) + 3 * t
            ball(2.0, pearl, at=(x, y, heap(x, y) + 2.6), detail=3)
    gold = L.collect(things)
    group(top + gold, rot=(0, 0, YAW))
    bpy.context.view_layer.update()
    aim(*FRAME)
    img = snap(CHEST, 32)
    # where the walls hide the heap no ink line may creep over them
    for o in walls:
        o.hide_render = True
    whole = snap(CHEST, 1).getchannel('A')
    hidden = ImageChops.subtract(whole, img.getchannel('A')).point(lambda v: 255 if v > 110 else 0)
    hidden = hidden.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(0.6))
    out = dress(img, 1.8, shine=0.2)
    out.putalpha(ImageChops.multiply(out.getchannel('A'), ImageChops.invert(hidden)))
    save(out, 'chest/hoard', 34_000)


def px(p, size=CHEST, frame=FRAME, yaw=YAW):
    """A point of the chest in pixels of its picture."""
    x, y = flat(p, TILT, yaw)
    (cx, cy), view = frame
    k = size[0] / view
    return (size[0] / 2 + (x - cx) * k, size[1] / 2 - (y - cy) * k)


def anchors():
    out = dict(lock_left=LOCK_AT[0], lock_mid=LOCK_AT[1], lock_right=LOCK_AT[2], keyhole=KEYHOLE, hinge=(0, RAD, RIM),
               hinge_left=(-W / 2, RAD, RIM), hinge_right=(W / 2, RAD, RIM), mouth=(0, 0, RIM), foot=(0, 0, 0),
               front_foot=(0, -RAD, 0))
    for k, p in out.items():
        x, y = px(p)
        print('ANCHOR %-12s %.4f %.4f' % (k, x / CHEST[0], y / CHEST[1]))
    print('LOCK SCALE: lock.webp is', LOCK_SHOWN / FRAME[1], 'of the chest picture wide')


# ---------------------------------------------------------------- the padlock
LOCK_VIEW = 40.0
LOCK_DROP = 9.5
LOCK_SHOWN = 34.0  # hung a little smaller than modelled, so the keyhole under the middle one stays free


def lock(is_open):
    """Its shackle hangs on the staple: the pivot is the top of the shackle's inner bow."""
    studio()
    metal, shine = brass(), polished()
    dark = worked('#241008', '#4A2412', '#6A3A1E', rough=0.4, coat=0.5)
    steel = silver()
    r = 5.0

    def make():
        w = 10.2
        out = [(-w, 3), (-w * 0.9, 8), (-w * 0.5, 10.4), (w * 0.5, 10.4), (w * 0.9, 8), (w, 3), (w * 0.94, -5), (w * 0.62, -9.6),
               (0, -11.6), (-w * 0.62, -9.6), (-w * 0.94, -5)]
        extrude(out, 9, shine, at=(0, 0, -17.5), bevel=2.2)
        extrude([(x * 0.76, z * 0.76) for x, z in out], 2, metal, at=(0, -4.8, -17.5), bevel=0.8)
        cyl(4.8, 1.6, dark, at=(0, -5.9, -17), rot=(90, 0, 0), bevel=0.5)
        hole = rig.material('h', '#080302', rough=1)
        cyl(1.6, 0.6, hole, at=(0, -6.8, -16), rot=(90, 0, 0), bevel=0)
        extrude([(-0.8, 0), (0.8, 0), (1.4, -3.6), (-1.4, -3.6)], 0.6, hole, at=(0, -6.8, -16.3), bevel=0)
        for s in (-1, 1):
            rivet(shine, (s * 7, -4.8, -10.8), 1.3)
        up = 5.5 if is_open else 0
        bow = [(-r, 0, -9), (-r, 0, -3 + up)] + [(-r * math.cos(math.pi * i / 8), 0, -3 + up + 5.6 * math.sin(math.pi * i / 8)) for i in range(1, 8)] \
            + [(r, 0, -3 + up)] + ([(r, 0, -3.5 + up)] if is_open else [(r, 0, -9)])
        arc = [tube(bow, 1.75, steel)]
        if is_open:  # it springs up and swings aside on its long leg
            hinge = group(arc, at=(-r, 0, 0), rot=(0, 0, -38))
            for o in arc:
                o.location.x += r * U
    parts = L.collect(make)
    group(parts, rot=(0, 0, YAW))
    aim((0, -LOCK_DROP), LOCK_VIEW)
    save(dress(snap((160, 160), 32), 1.6), 'chest/lockopen' if is_open else 'chest/lock', 14_000)


# ---------------------------------------------------------------- the table and its room
def hoop(profile, mat, sides=160, steps=6):
    """Revolve a closed outline: a ring with nothing across its middle."""
    pts = [profile[-1], *profile, profile[0], profile[1]]
    out = []
    for a, b, c, d in zip(pts, pts[1:], pts[2:], pts[3:]):
        for i in range(steps):
            t = i / steps
            out.append(tuple(0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t
                                    + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3) for k in (0, 1)))
    bm = bmesh.new()
    rings = [[bm.verts.new(V(r * math.cos(math.tau * i / sides), r * math.sin(math.tau * i / sides), z)) for i in range(sides)] for r, z in out]
    for a, b in zip(rings, rings[1:] + rings[:1]):
        for i in range(sides):
            bm.faces.new((a[i], a[(i + 1) % sides], b[(i + 1) % sides], b[i]))
    return L.mesh_obj('hoop', bm, mat, True)


def shrink(k):
    """Scale all shapes about the origin: wide things would stand among the lights instead of under them."""
    g = group([o for o in bpy.context.scene.collection.objects if o.parent is None and o.type not in ('CAMERA', 'LIGHT')])
    g.scale = (k, k, k)
    bpy.context.view_layer.update()


def table_top():
    """A round walnut table, brass rim, a ring of teal felt let into the middle."""
    studio(exposure=0.1)
    wood = walnut(0.92, 'x', 0.42)
    rim, shine = brass(), polished()
    r = 150
    # boards glued side by side, cut round
    n = 9
    step = 2 * r / n
    for i in range(n):
        y0, y1 = -r + i * step + 0.35, -r + (i + 1) * step - 0.35
        pts = []
        for y in [y0 + (y1 - y0) * k / 12 for k in range(13)]:
            pts.append((math.sqrt(max(0, (r - 4) ** 2 - y * y)), y))
        out = pts + [(-x, y) for x, y in reversed(pts)]
        bm = bmesh.new()
        top = [bm.verts.new(V(x, y, 0)) for x, y in out]
        low = [bm.verts.new(V(x, y, -8)) for x, y in out]
        bm.faces.new(top)
        bm.faces.new(low[::-1])
        for a in range(len(out)):
            b = (a + 1) % len(out)
            try:
                bm.faces.new((top[a], low[a], low[b], top[b]))
            except ValueError:
                pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        o = L.mesh_obj('board', bm, wood, True, 0.7)
        vary(o, 70 + i)
    # let in: a brass line and the felt
    f = felt('#0A4A4C', '#0D6260', '#107470')
    cyl(92, 1.2, f, at=(0, 0, 0.35), sides=128, bevel=0.3)
    torus(93, 1.8, shine, at=(0, 0, 0.6))
    torus(121, 0.9, rim, at=(0, 0, 0.1))
    for i in range(24):
        a = math.tau * (i + 0.5) / 24
        d = extrude([(0, 6), (3.2, 0), (0, -6), (-3.2, 0)], 1.4, rim, at=(107 * math.cos(a), 107 * math.sin(a), 0.2), bevel=0.3)
        d.rotation_euler = (math.radians(90), 0, a + math.pi / 2)
    # edge
    hoop([(r - 6, 0.4), (r - 5, 2.4), (r - 1, 3.2), (r + 2.4, 1.0), (r + 3, -4), (r + 0.5, -8), (r - 5, -8)], rim)
    smooth_lathe([(r - 3, -8), (r - 4, -11), (r - 8, -15), (r - 9, -24), (r - 8, -33), (r - 5, -37), (r - 7, -42), (r - 16, -46), (r - 40, -50)], walnut(0.8, 'z', 0.45), sides=160)
    torus(r - 5.4, 2.6, rim, at=(0, 0, -37.6))
    torus(r - 7.6, 1.2, shine, at=(0, 0, -13.6))
    for i in range(48):
        a = math.tau * (i + 0.5) / 48
        ball(2.3, shine, at=((r + 2.0) * math.cos(a), (r + 2.0) * math.sin(a), -3), detail=3)
    for i in range(16):
        a = math.tau * (i + 0.5) / 16
        g = set_gem(5.6, 7.0, rig.gem('s%d' % i, '#E81838' if i % 2 else '#17D8BE', glow=0.3), rim, at=((r - 7.4) * math.cos(a), (r - 7.4) * math.sin(a), -25), claws=4)
        g.rotation_euler = (0, 0, a + math.pi / 2)
    shrink(0.45)
    size = (768, 456)
    c, v = fit(size, side=0.03, below=0.07, above=0.05)
    c, v = (c[0] / 0.45, c[1] / 0.45), v / 0.45
    k = size[0] / v
    print('TABLE view', v, 'centre of the top', (size[0] / 2 + (0 - c[0]) * k) / size[0], (size[1] / 2 + c[1] * k) / size[1],
          'felt radius', 92 * k / size[0], 'x', 92 * math.sin(math.radians(TILT)) * k / size[1], 'chest scale', v / FRAME[1], flush=True)
    img = snap(size, 32)
    # one lamp from the upper left: the far right of the top falls away
    dark = Image.new('L', size, 0)
    d = ImageDraw.Draw(dark)
    d.ellipse((int(size[0] * -0.12), int(size[1] * -0.5), int(size[0] * 0.86), int(size[1] * 0.96)), fill=255)
    dark = dark.filter(ImageFilter.GaussianBlur(90)).point(lambda v_: 150 + v_ * 105 // 255)
    a = img.getchannel('A')
    img = ImageChops.multiply(img.convert('RGB'), Image.merge('RGB', (dark, dark.point(lambda q: int(q * 0.985)), dark.point(lambda q: int(q * 0.97)))))
    img.putalpha(a)
    box_ = (int(size[0] * 0.08), int(size[1] * 0.42), int(size[0] * 0.95), int(size[1] * 0.985))
    save(dress(img, 2.0, shadow=box_), 'chest/stage_table', 78_000)


def room():
    """Behind the table: a wall of dark buttoned felt between walnut posts, one lamp from the upper left."""
    scene = rig.reset(view=320 * U, tilt=0)
    for o in [o for o in scene.collection.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o, do_unlink=True)
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.10
    scene.render.film_transparent = False
    # buttoned wall
    w, h = 210, 330
    bm = bmesh.new()
    nx, ny = 300, 470
    rows = []
    for j in range(ny + 1):
        row = []
        for i in range(nx + 1):
            x, z = (i / nx - 0.5) * w, (j / ny - 0.5) * h
            puff = abs(math.sin(math.pi * (x / 44 + z / 56))) * abs(math.sin(math.pi * (x / 44 - z / 56)))
            row.append(bm.verts.new(V(x, -7 * puff ** 0.55, z)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(nx):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    L.mesh_obj('wall', bm, worked('#34180F', '#522A1B', '#643522', rough=0.85, coat=0, wear=0, relief='fine', strength=0.12), True)
    rim = brass()
    for i in range(-10, 11):
        for j in range(-10, 11):
            x, z = (i + j) * 22, (i - j) * 28
            if abs(x) < 100 and abs(z) < 165:
                ball(2.5, rim, at=(x, -1.2, z), detail=3)
    post = walnut(0.7, 'z', 0.5)
    for s in (-1, 1):
        box(16, 14, 340, post, at=(s * 88, -8, 0), bevel=2)
        box(3, 3, 340, rim, at=(s * 79, -13, 0), bevel=1)
        for z in (-110, 0, 110):
            set_gem(5, 5, rig.gem('w%d%d' % (s, z), '#17D8BE', glow=0.25), rim, at=(s * 88, -16, z))
    box(200, 18, 14, walnut(0.7, 'x', 0.5), at=(0, -10, 152), bevel=3)
    box(200, 3, 3, rim, at=(0, -19, 146), bevel=1)

    def lamp(at, energy, color, size, to=(0, 0, 0)):
        d = bpy.data.lights.new('l', 'AREA')
        d.energy, d.color, d.size = energy, rig.linear(color)[:3], size * U
        o = L.link(bpy.data.objects.new('l', d))
        o.location = V(*at)
        o.rotation_euler = (V(*to) - V(*at)).to_track_quat('-Z', 'Y').to_euler()
    lamp((-120, -150, 210), 600, '#FFD9A0', 30, (10, 0, -20))
    lamp((150, -120, -60), 26, '#8CD6FF', 80, (0, 0, -40))
    scene.camera.data.ortho_scale = 300 * U
    img = snap((512, 768), 24).convert('RGB')
    # quiet at the top where the title stands, dark at the foot where the buttons are
    fade = Image.new('L', (1, 768))
    for y in range(768):
        t = y / 767
        k = min(1, 0.42 + t * 1.9) if t < 0.3 else 1 if t < 0.62 else max(0.3, 1 - (t - 0.62) * 1.9)
        fade.putpixel((0, y), int(255 * k))
    f = fade.resize((512, 768))
    img = ImageChops.multiply(img, Image.merge('RGB', (f, f, f)))
    img = img.convert('RGBA')
    out = os.path.join(SCRATCH, 'look') if LOOK else rig.ASSETS
    path = os.path.join(out, 'chest', 'stage_room.webp')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.convert('RGB').save(path, 'WEBP', quality=74, method=6)
    print('WROTE stage_room', os.path.getsize(path), '%.0fs' % (time.time() - START), flush=True)


def cone():
    """Light rising out of the mouth: a soft cone, white-gold at the foot, gone before the edges."""
    w, h = 384, 480
    a = Image.new('L', (w // 2, h // 2), 0)
    p = a.load()
    for y in range(h // 2):
        t = 1 - y / (h / 2)  # 0 at the foot
        half = 0.20 + 0.27 * t
        for x in range(w // 2):
            u = (x / (w / 2) - 0.5) / half
            if abs(u) >= 1:
                continue
            side = (1 - u * u) ** 1.6
            ray = 0.8 + 0.2 * math.sin(u * 9 + 0.7) * math.sin(u * 23 + 2)
            foot = min(1, t / 0.07)
            p[x, y] = int(255 * side * ray * foot * (1 - t) ** 1.25)
    a = clear(a.resize((w, h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(3)))
    col = Image.new('RGB', (1, h))
    for y in range(h):
        t = 1 - y / h
        col.putpixel((0, y), (255, int(246 - 40 * t), int(200 - 110 * t)))
    img = col.resize((w, h)).convert('RGBA')
    img.putalpha(a)
    save(img, 'chest/light_cone', 16_000, 70)


def keylight():
    """The promise: light through the keyhole. Laid over the keyhole, centre on centre, twice as wide as the eye."""
    n = 192
    s = n * 4
    k = s / 44.0  # 44 units across
    hole = Image.new('L', (s, s), 0)
    d = ImageDraw.Draw(hole)
    c = s / 2
    d.ellipse((c - 2.7 * k, c - 4.3 * k, c + 2.7 * k, c + 1.1 * k), fill=255)
    d.polygon([(c - 1.4 * k, c), (c + 1.4 * k, c), (c + 2.6 * k, c + 4.9 * k), (c - 2.6 * k, c + 4.9 * k)], fill=255)
    rays = Image.new('L', (s, s), 0)
    d = ImageDraw.Draw(rays)
    for i in range(12):
        t = math.tau * (i + 0.5) / 12 + (0.09 if i % 2 else -0.07)
        r = k * (19 if i % 3 == 0 else 13)
        d.polygon([(c + math.cos(t) * r, c + math.sin(t) * r), (c + math.cos(t + 1.57) * 1.5 * k, c + math.sin(t + 1.57) * 1.5 * k),
                   (c + math.cos(t - 1.57) * 1.5 * k, c + math.sin(t - 1.57) * 1.5 * k)], fill=150)
    rays = rays.filter(ImageFilter.GaussianBlur(k * 0.9))
    halo = hole.filter(ImageFilter.GaussianBlur(k * 5)).point(lambda v: min(255, v * 5))
    near = hole.filter(ImageFilter.GaussianBlur(k * 1.2)).point(lambda v: min(255, v * 2))
    alpha = ImageChops.lighter(ImageChops.lighter(halo.point(lambda v: v * 6 // 10), rays), ImageChops.lighter(near.point(lambda v: v * 9 // 10), hole))
    img = Image.new('RGB', (s, s), (255, 190, 70))
    img.paste((255, 226, 130), mask=near)
    img.paste((255, 252, 228), mask=hole)
    img = img.convert('RGBA')
    img.putalpha(alpha)
    save(img.resize((n, n), Image.LANCZOS), 'chest/keylight', 9_000)


# ---------------------------------------------------------------- the prizes, as things
def coin(m, s, at, rot=(0, 0, 0), r=11.0):
    a = cyl(r, 3.4, s, bevel=1.0, sides=48)
    parts = [a]
    for z in (-1.8, 1.8):
        parts.append(torus(r * 0.8, 0.8, m, at=(0, 0, z)))
        # the face of icon/coin: an ember field with a gold crystal on it
        parts.append(cyl(r * 0.7, 0.5, rig.material('ember', '#D2560C', metal=0.4, rough=0.25, coat=0.6, emit='#D2560C', emit_strength=0.15),
                         at=(0, 0, z), bevel=0.1))
        parts.append(jewel(r * 0.34, r * 0.52, s, at=(0, 0, z * 1.14), rot=(-90 if z > 0 else 90, 0, 0), sides=4, height=0.4))
    return group(parts, at, rot)


def prize_coins():
    m, s = mint('#F0960E'), mint()
    r = L.seeded(5)
    for sx, sy, n in ((-14, 4, 5), (11, 9, 7), (3, -13, 3)):
        for i in range(n):
            coin(m, s, (sx + r.uniform(-1.3, 1.3), sy + r.uniform(-1.3, 1.3), 1.8 + i * 4.3), (r.uniform(-2, 2), r.uniform(-2, 2), r.uniform(0, 90)))
    coin(m, s, (-21, -13, 1.9))
    coin(m, s, (22, -11, 1.9), (0, 0, 30))
    coin(m, s, (-7, -21, 8.8), (62, 10, 12))
    coin(m, s, (25, -4, 10), (50, 34, 0))


def big_gem(mat, r, at, rot):
    """A brilliant on its side or standing: crown, girdle, pavilion."""
    bm = bmesh.new()
    n = 8

    def ring(k, z, off):
        return [bm.verts.new(V(r * k * math.cos(math.tau * (i + off) / n), r * k * math.sin(math.tau * (i + off) / n), z * r)) for i in range(n)]
    top, mid, gir = ring(0.55, 0.5, 0.5), ring(0.86, 0.32, 0.0), ring(1, 0.06, 0.5)
    low = ring(0.62, -0.42, 0.0)
    tip = bm.verts.new(V(0, 0, -0.92 * r))
    bm.faces.new(top)
    for i in range(n):
        j = (i + 1) % n
        for f in ((top[i], mid[j], top[j]), (top[i], mid[i], mid[j]), (mid[j], mid[i], gir[i]), (mid[j], gir[i], gir[j]),
                  (gir[i], low[i], low[j]), (gir[i], low[j], gir[j]), (low[i], tip, low[j])):
            bm.faces.new(f)
    o = L.mesh_obj('brilliant', bm, mat, False, 0.25, 1)
    o.data.materials.append(L._tone(mat, 0.3))
    o.data.materials.append(L._tone(mat, 1.0, 0.28))
    for i, p in enumerate(o.data.polygons):
        p.material_index = 2 if i == 0 else (0, 1, 2, 0, 1, 0, 1)[((i - 1) + (i - 1) // 7 * 3) % 7]
    return L.place(o, at, rot)


def prize_gems():
    teal = rig.gem('t', '#12B4E6', glow=0.24)  # the sky blue of icon/gem
    big_gem(teal, 17, (-10, 2, 14.5), (28, -24, 10))
    big_gem(teal, 14, (15, 6, 12), (34, 26, 40))
    big_gem(teal, 11, (5, -15, 9), (40, 6, 70))


def key_parts(m, s, stone):
    torus(9.5, 2.6, m, at=(0, 0, 34), rot=(90, 0, 0))
    for a in (0, 120, 240):
        t = math.radians(a + 90)
        torus(5.0, 1.8, s, at=(12.5 * math.cos(t), 0, 34 + 12.5 * math.sin(t)), rot=(90, 0, 0))
    set_gem(6, 6, stone, s, at=(0, -1.6, 34), claws=0)
    cyl(3.0, 42, m, at=(0, 0, 4), bevel=1)
    for z in (21, 17, -13):
        torus(3.4, 1.5, s, at=(0, 0, z))
    box(13, 3.6, 5, m, at=(7, 0, -9.5), bevel=1)
    box(9, 3.6, 4.4, m, at=(5.5, 0, -2.6), bevel=1)
    box(3.2, 3.6, 9, m, at=(12, 0, -8), bevel=1)
    ball(3.6, s, at=(0, 0, -17.5))


def prize_key():
    """Leaning back a little, standing on its bit: a key lying flat is only a line."""
    parts = L.collect(lambda: key_parts(mint('#F0960E'), mint(), rig.gem('t', '#10D0C0', glow=0.4)))
    group(parts, at=(0, 0, 21), rot=(-12, 34, -14))


def prize_egg():
    """A geode egg: speckled stone, a cracked window of crystal, a nest of brass straw."""
    stone = worked('#4A3A34', '#8E7466', '#C0A48E', edge='#EAD6BC', rough=0.55, coat=0.2, relief='hammered', strength=0.5, scale=0.8)
    gem = rig.gem('g', '#0FC9AE', glow=0.5)
    egg = ball(20, stone, at=(0, 0, 0), detail=5)
    for v in egg.data.vertices:
        z = v.co.z / (20 * U)
        v.co.x *= 1 - 0.16 * max(0, z)
        v.co.y *= 1 - 0.16 * max(0, z)
        v.co.z *= 1.26 if z > 0 else 1.0
    pts = [(-12, 7), (-7, 11), (-3, 9), (3, 16), (8, 10), (12, 10), (10, 1), (14, -5), (6, -8), (2, -12), (-3, -8), (-9, -10), (-10, -2), (-14, 1)]
    hole = extrude(pts, 22, None, at=(0, -18, 3), bevel=0)
    L.carve(egg, [hole])
    ball(15.5, worked('#062E30', '#0A5A54', '#0E8478', rough=0.3, coat=0.5, wear=0), at=(0, 1.5, 2))
    line = [(x * 1.02, -math.sqrt(max(1, 400 - x * x - (z + 3) ** 2 * 0.8)) - 0.3, z + 3) for x, z in pts]
    tube(line, 0.9, polished(), closed=True, smooth=False)
    r = L.seeded(3)
    for x, z, h, w, tx, tz in ((-1, -2, 17, 5.2, 4, 0), (4, 2, 14, 3.8, 20, -14), (-5, 1, 14, 3.6, -22, -10), (5, -5, 13, 3.6, 24, 16),
                               (-5, -6, 14, 4.0, -20, 14), (0, 4, 14, 3.4, 2, -24), (1, -8, 11, 3.0, 6, 24)):
        crystal(h, w, gem, at=(x, -6, z + 3), rot=(62 + tz, 0, tx))
    group(L.collect(lambda: None) + [o for o in bpy.context.scene.collection.objects if o.type in ('MESH', 'CURVE') and o.parent is None], at=(0, 0, 24), rot=(0, 5, 14))
    m, s = brass(), polished()
    for i in range(26):
        a = math.tau * i / 26 + r.uniform(-0.1, 0.1)
        rad = 17 + r.uniform(-1.5, 2.5)
        z = 3 + (i % 3) * 3.0
        tube([(rad * math.cos(a + d) * (1 + abs(d) * 0.1), rad * math.sin(a + d) * (1 + abs(d) * 0.1), z + d * r.uniform(-4, 4)) for d in (-0.6, -0.2, 0.2, 0.6)],
             1.7, m if i % 3 else s, radii=[0.4, 1, 1, 0.4])


def prize_lamp():
    """The boost lamp: a brass miner's lantern with an ember flame."""
    m, s = brass(), polished()
    smooth_lathe([(0.1, 0), (17, 0.2), (18.5, 2.5), (17, 5.4), (14, 7), (13.4, 10)], m)
    torus(13.6, 1.4, s, at=(0, 0, 10))
    glass = rig.material('glass', '#FF8A18', rough=0.08, coat=1, emit='#FF7A10', emit_strength=0.85)
    smooth_lathe([(10.5, 10), (14, 15), (15, 22), (13, 30), (10.5, 34)], glass)
    f = L.ember_glow('#FFFDE0', '#FFC02A', 2.4)
    smooth_lathe([(0.1, 11.5), (4, 13), (5.6, 17), (4, 23), (1.4, 28.5), (0.05, 31)], f, at=(-1.5, -13.0, 0.5))
    for i in range(4):
        a = math.radians(45 + 90 * i + 12)
        c, d = math.cos(a), math.sin(a)
        tube([(13.5 * c, 13.5 * d, 9), (16.8 * c, 16.8 * d, 22), (12 * c, 12 * d, 35)], 1.4, m)
    torus(15.9, 1.1, s, at=(0, 0, 22))
    smooth_lathe([(14, 34), (15, 35.5), (13.5, 38), (9, 42), (6, 45), (5, 48), (6, 49.5), (3, 52), (0.1, 52.6)], m)
    torus(14.2, 1.3, s, at=(0, 0, 35.4))
    torus(8.4, 1.6, s, at=(0, 0, 59), rot=(82, 0, 24))
    set_gem(3.2, 3.2, rig.gem('r', '#E81838', glow=0.4), s, at=(4.5, -17.6, 3.4), rot=(0, 0, 14), claws=0)


def prize_bell():
    m, s = brass(), polished()
    parts = L.collect(lambda: (
        smooth_lathe([(19, 0), (20.5, 1.2), (18.4, 5), (14.6, 10), (12.6, 18), (11.6, 25), (8, 30.5), (3, 32.4), (0.1, 32.6)], m),
        torus(19.4, 1.5, s, at=(0, 0, 1.6)), torus(14.0, 1.1, s, at=(0, 0, 12)), torus(12.1, 0.9, s, at=(0, 0, 22)),
        ball(4.6, s, at=(4, -4, -2.4)),
        smooth_lathe([(3.4, 32), (4.4, 34), (3.0, 36), (4.6, 42), (5.6, 49), (4.4, 55), (0.1, 57)], walnut(1.15, 'z')),
        torus(4.0, 1.3, s, at=(0, 0, 34.6)), ball(3.6, s, at=(0, 0, 57.6))))
    for i in range(6):
        a = math.tau * i / 6
        x = set_gem(2.8, 2.8, rig.gem('b%d' % i, '#E81838' if i % 2 else '#17D8BE', glow=0.35), s,
                    at=(14.0 * math.cos(a), 14.0 * math.sin(a), 16.6), claws=0)
        x.rotation_euler = (math.radians(-10), 0, a + math.pi / 2)
        parts.append(x)
    group(parts, at=(0, 0, 8.5), rot=(-8, 15, 0))


def prize_case():
    """The hammer's case: long, of red leather, a brass hammer set into its lid."""
    red = hide('#4A0A10', '#A01C2A', '#C43444', '#F08A80')
    m, s = brass(), polished()

    def make():
        box(66, 32, 13, red, at=(0, 0, 7), bevel=3)
        box(67, 33, 12, red, at=(0, 0, 20.4), bevel=4)
        for z in (12.6, 14.8):
            tube([(-33.4, -16.4, z), (33.4, -16.4, z)], 1.0, m)
            tube([(33.4, -16.4, z), (33.4, 16.4, z)], 1.0, m)
            tube([(-33.4, -16.4, z), (-33.4, 16.4, z)], 1.0, m)
        for sx in (-1, 1):
            for sy in (-1, 1):
                ball(5, m, at=(sx * 30.6, sy * 13.6, 23.4), scale=(1, 1, 0.8))
                ball(4.4, m, at=(sx * 30.8, sy * 13.8, 3.4))
            box(6, 3, 10, s, at=(sx * 17, -17, 14), bevel=1)
            rivet(m, (sx * 17, -18.8, 12), 1.5)
        tube([(-8, -17, 17), (-7, -21, 12), (7, -21, 12), (8, -17, 17)], 1.9, walnut(1.0))
        # the hammer on the lid
        box(9, 21, 3.4, s, at=(-13, 0, 27), bevel=1.2)
        for y in (-9.4, 9.4):
            box(11, 4, 4, m, at=(-13, y, 27), bevel=1.2)
        box(31, 4.6, 2.8, m, at=(7, 0, 26.8), bevel=1.2)
        ball(3.4, s, at=(23.4, 0, 27))
        jewel(3.4, 3.4, rig.gem('r', '#17D8BE', glow=0.5), at=(-13, 0, 28.4), rot=(-90, 0, 0))
    lying = group([group(L.collect(make), rot=(0, 0, 180))], rot=(76, 0, 0))
    group([lying], at=(0, 0, 17), rot=(0, 0, 20))


def prize_dust():
    """A pouch of gilding dust, spilling."""
    cloth = worked('#0A4F52', '#12857D', '#2CC4B0', rough=0.75, coat=0.1, wear=0, relief='fine', strength=0.18, dirt=0.6)
    m, s = brass(), polished()
    pouch(cloth, 21, 1.0)
    torus(8.6, 1.9, s, at=(0, 0, 33.4))
    tube([(6, -7, 33), (12, -14, 27), (13, -17, 20)], 1.2, s)
    tube([(3, -8, 33), (4, -17, 28), (1, -20, 21)], 1.2, s)
    for p in ((13, -17.6, 18), (1, -20.6, 19)):
        ball(2.6, m, at=p)
    dust = rig.material('dust', '#FFC83C', metal=0.7, rough=0.4, emit='#FFB020', emit_strength=0.35)
    r = L.seeded(9)
    smooth_lathe([(9, 36.6), (7.4, 41), (3, 44.4), (0.1, 45.4)], L.bumped(dust, 'pebble', 0.7))
    smooth_lathe([(13, 0), (9, 2.4), (4, 5.8), (0.1, 7)], dust, at=(20, -14, 0))
    for i in range(60):
        a, d = r.uniform(0, math.tau), r.uniform(2, 17) ** 1.0
        ball(r.uniform(0.7, 1.7), s, at=(20 + d * math.cos(a), -14 + d * 0.8 * math.sin(a), max(0.6, 7 - d * 0.7)), detail=2)
    set_gem(5, 5, rig.gem('r', '#E81838', glow=0.4), s, at=(-3, -20.4, 15), rot=(8, 0, -8))


def pouch(mat, r, k, folds=15):
    """A bag with a gathered neck."""
    bm = bmesh.new()
    prof = [(0.05, 0), (0.6, 0.3), (0.9, 2.5), (1.02, 8), (1.0, 14), (0.88, 21), (0.62, 28), (0.4, 32), (0.36, 33.6), (0.44, 36), (0.6, 39.5), (0.64, 40), (0.52, 38.5), (0.34, 34)]
    n = 150
    rings = []
    for q, z in prof:
        f = max(0, (z - 10) / 26)
        ring = []
        for i in range(n):
            a = math.tau * i / n
            w = 1 + 0.10 * min(1.2, f) * math.sin(folds * a + 1.3 * math.sin(3 * a)) + 0.02 * math.sin(3 * a + 1)
            ring.append(bm.verts.new(V(r * q * w * math.cos(a), r * q * w * math.sin(a), z * k)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    o = L.mesh_obj('pouch', bm, mat, True)
    m = o.modifiers.new('s', 'SUBSURF')
    m.levels = m.render_levels = 1
    return o


def foot_shadow(img, lean=5):
    """An ellipse under the part that touches the ground, leaning away from the lamp."""
    a = img.getchannel('A').point(lambda v: 255 if v > 120 else 0)
    y1 = a.getbbox()[3]
    x0, _, x1, _ = a.crop((0, int(y1 - img.height * 0.2), img.width, y1)).getbbox()
    k = img.width / 192
    return (x0 - 1 * k, y1 - (x1 - x0) * 0.42, min(img.width * 0.98, x1 + lean * 1.6 * k), y1 + 4 * k)


PRIZES = dict(coins=prize_coins, gems=prize_gems, key=prize_key, egg=prize_egg, lamp=prize_lamp, bell=prize_bell,
              case=prize_case, dust=prize_dust)


def prize(name):
    studio()
    PRIZES[name]()
    bpy.context.view_layer.update()
    fit((192, 192), side=0.075, below=0.095, above=0.075)
    img = snap((192, 192), 32)
    save(dress(img, 1.8, shine=0.15, shadow=foot_shadow(img)), 'chest/prize_' + name, 15_000)


def toss(name):
    """One coin or one stone in the air: no table under it, so no shadow."""
    studio()
    if name in ('coin', 'edge'):
        coin(mint('#F0960E'), mint(), (0, 0, 20), (52, 14, 10) if name == 'coin' else (22, 38, 0))
    else:
        tone = dict(sky='#12B4E6', ruby='#E8213F', leaf='#14C46A', violet='#9A3DF0')[name]
        big_gem(rig.gem(name, tone, glow=0.24), 13, (0, 0, 20), (30, -22, 12))
    bpy.context.view_layer.update()
    fit((96, 96), side=0.06, below=0.06, above=0.06)
    save(dress(snap((96, 96), 32), 1.8, shine=0.15), 'chest/toss_' + name, 6_000)


# ---------------------------------------------------------------- the old names
def old():
    """The seven frames older code shows one after another, laid together from the walnut parts."""
    here = os.path.join(SCRATCH, 'look') if LOOK else rig.ASSETS
    read = lambda n: Image.open(os.path.join(here, 'chest', n + '.webp')).convert('RGBA')  # noqa: E731
    body, lid, pad, gold = read('walnut_body'), read('walnut_lid'), read('lock'), read('hoard')
    side = lambda n: Image.open(os.path.join(SCRATCH, 'lids', n + '.png')).convert('RGBA')  # noqa: E731
    pad = pad.resize((round(CHEST[0] * LOCK_SHOWN / FRAME[1]),) * 2, Image.LANCZOS)

    def make(top, over, locked):
        img = Image.new('RGBA', CHEST, (0, 0, 0, 0))
        # while it is locked nothing of the heap shows
        full = () if top is lid or locked else (gold,)
        for layer in ((body, *full, top) if over else (top, body, *full)):
            img.alpha_composite(layer)
        if locked:
            for p in LOCK_AT:
                x, y = px(p)
                img.alpha_composite(pad, (round(x - pad.width / 2), round(y - pad.height * LOCK_PIVOT)))
        return img
    for name, top, over, locked in (('closed', lid, True, True), ('peek', side('peek'), True, True), ('ajar', side('ajar'), True, False),
                                    ('swing', read('walnut_half'), True, False), ('high', side('high'), True, False),
                                    ('open', read('walnut_open'), False, False), ('over', side('over'), False, False)):
        img = make(top, over, locked)
        # the foot of the old frames lay at 0.94 and their middle at 0.504
        x, y = px((0, 0, 0))
        half = OLD_SPAN / 2
        fx, fy = px((0, -RAD - 2, 0), CHEST)[0], img.getchannel('A').point(lambda v: 255 if v > 150 else 0).getbbox()[3]
        img = img.crop((round(x - half), round(fy - OLD_SPAN * 0.945), round(x + half), round(fy + OLD_SPAN * 0.055)))
        save(img.resize((384, 384), Image.LANCZOS), 'chest/' + name, 30_000)


LOCK_PIVOT = 0.5 - LOCK_DROP / LOCK_VIEW
OLD_SPAN = 564


def main(names):
    for name in names:
        if name == 'anchors':
            anchors()
        elif name in ('lock', 'lockopen'):
            lock(name == 'lockopen')
        elif name == 'table':
            table_top()
        elif name in ('room', 'cone', 'keylight', 'hoard', 'old'):
            globals()[name]()
        elif name.startswith('prize_'):
            prize(name[6:])
        elif name.startswith('toss_'):
            toss(name[5:])
        else:
            grade, part = name.split('_')
            img = chest(grade, part)
            if part in ('peek', 'ajar', 'high', 'over'):
                os.makedirs(os.path.join(SCRATCH, 'lids'), exist_ok=True)
                img.save(os.path.join(SCRATCH, 'lids', part + '.png'))
                print('LID', part, '%.0fs' % (time.time() - START), flush=True)
            else:
                save(img, 'chest/' + name, 66_000)


if __name__ == '__main__':
    main([a for a in sys.argv[1:] if not a.startswith('--')])
