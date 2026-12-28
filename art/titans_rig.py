"""The Titan pipeline: one Titan as living parts in one sheet, for src/titan/rig.ts.

TEN STEPS, with the time each took for the Rift Furnace (art/titan_magma.py, copy it and change the shapes):
 1. Units (5 min). Everything is in drawn units: the figure is 100 high, feet at (0, 0), y up in Python and down in the
    game; 10 sheet px are one unit. Write the joints down first (shoulder, elbow, wrist, neck), arms hanging straight.
 2. Block out all parts at once (20 min) with stone, shell, turned, slab, pipe, spike inside `with part(...)`. Legs are a
    part of their own: the body leans, the feet stay. The white of the eye is in the head; `eyes` are lids with a
    hole, so pupils (z below the lids) slide under them. A hand hangs, knuckles down: raised, it is right again.
 3. `render 0.25`, about 1 min for all 46 parts on a free machine. A contact sheet: is every part whole, no double line?
 4. Poses in <id>.ts (15 min), as moves from the resting place. Keep it in RIG_DRAFT=<folder> until the finals are in.
 5. `pack 0.25` then `poses`: the eleven poses in colour and in black at 100 px. Change SHAPES here, not surfaces.
    What made the difference: fists a fifth bigger, a head wider than the breast plates, shoulders as one clean dome.
 6. Surfaces (10 min). Three stones and metals apart in value, not only in hue: body dark, armour light, face its own.
    A glow() above strength 1.4 turns orange into lemon. Gold (#FFD23F) and red (#FF4A3D) belong to the signs.
 7. `render 1 <four parts>` at full size: head, blow, body, one plate. Look at 100 %: streaks, beads, flat bars.
 8. `render 1`: only what is missing in the folder is made, 8 to 30 s a part alone, a minute each when others render too.
    `twins 1` draws the cracked plates in a second. Delete a part's .json to make it again.
 9. `arena back 0.3`, mid, front: the middle stays a calm dark wall, FLOOR is where he stands. Then `arena back 1` ...
10. `pack 1` into the game, `poses`, `npx vitest run tests/registry.test.ts`, then see him move in the fight.

TWO RULES FOR ALL EIGHT BODIES:
 - A raised arm grows out of its shoulder. In windL, windR, both and stagger the upper arm turns outward and its joint
   moves out with it, so that at least a third of it shows between the shoulder plate and the forearm; the forearm's
   joint sits on the end of the upper arm, never above the plate. Check it in `poses`: cover the fist with a finger, and
   the arm must still lead back to the shoulder without a gap.
 - He stands on the floor. `feet` given to main() bakes the part `shadow`: a dark contact patch under each sole and a
   wide soft one round them. The lowest line of the soles is y 0, and y 0 is drawn on the arena's floor line, 82 % down.

What I would do differently: decide the sizes of the cells before modelling. The sheet was full twice; the blow hand, the
body, the crown and the lids take half of it. Two parts with the same picture share a cell (`same`). And begin with the
face: it carries the character, and every other part is judged beside it.
"""
import contextlib
import json
import math
import os
import random
import subprocess
import sys
import tempfile
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from PIL import Image, ImageChops, ImageDraw, ImageFilter  # noqa: E402

import rig  # noqa: E402
import titans_b as B  # noqa: E402
import titans_lib as T  # noqa: E402

U = T.V / 100       # world units in one drawn unit: the figure is 100 drawn units high, feet at (0, 0)
PX = 10             # sheet px in one drawn unit, for every cell
LINE = 4            # keyline in sheet px: about 2 px on the phone
SHEET = 2048
SCRATCH = os.environ.get('GEAR_SCRATCH', os.path.join(tempfile.gettempdir(), 'titan-rig'))
THREADS = int(os.environ.get('RIG_THREADS', '2'))
DRAFT = os.environ.get('RIG_DRAFT')  # a folder: sheet, meta file and poses are read and written there, not in the game
SHEETS = DRAFT or os.path.join(rig.ASSETS, 'titan')
BODIES = DRAFT or os.path.join(rig.ROOT, 'src', 'titan', 'bodies')
os.makedirs(SCRATCH, exist_ok=True)
if DRAFT:
    os.makedirs(DRAFT, exist_ok=True)

PARTS = {}          # name -> dict(joint, parent, z, cell, objs, glows, round)
ORDER = []
_now = []


# ---------------------------------------------------------------- parts

@contextlib.contextmanager
def part(name, joint, parent=None, z=0, cell=None, soft=False, line=LINE):
    """Everything made inside belongs to this part and is rendered without its neighbours.

    joint = (x, y) in drawn units, y UP from the feet, where the part turns. cell = the slot it is swapped into;
    a cell is built on the spot where its slot rests. soft = lamps from both sides, for limbs that turn far:
    light baked in from one side would come from below once the arm is up.
    """
    before = set(bpy.context.scene.objects)
    glows = len(T._glows)
    yield
    objs = [o for o in bpy.context.scene.objects if o not in before]
    PARTS[name] = dict(name=name, joint=joint, parent=parent, z=z, cell=cell, objs=objs, soft=soft, line=line, glows=T._glows[glows:])
    ORDER.append(name)


def begin(bounce='#8A3410', key=1.0, rim=0.6, back=1.0):
    """The Titans' light with a bounce in the colour of the arena's floor."""
    PARTS.clear()
    ORDER.clear()
    scene = T.begin()
    T.dim(key, rim, back)
    for el in next(n for n in scene.world.node_tree.nodes if n.type == 'VALTORGB').color_ramp.elements:
        if el.position < 0.05:
            el.color = rig.linear(bounce)
    lamps = [o for o in scene.objects if o.type == 'LIGHT']
    # the second key, on only for `soft` parts: the mirror image of the first
    twin = rig._area((4.5, -4.5, 5.6), lamps[0].data.energy * 0.55, rig.linear('#FFEBCC')[:3], 1.8)
    low = rig._area((0, -5.5, -4.5), lamps[0].data.energy * 0.35, rig.linear('#FFD2A0')[:3], 3.0)
    begin.lamps = [(o, o.data.energy) for o in lamps]
    begin.twin = [(twin, twin.data.energy), (low, low.data.energy)]
    return scene


# ---------------------------------------------------------------- shapes, all in drawn units (x right, y up from the feet, d to the camera)

def P(x, y, d=0.0):
    return T.P(0.5 + x / 100, 1 - y / 100, d * U)


def face(x, y, d=0.0, turn=0.0, yaw=0.0, pitch=0.0):
    """The frame of the picture at a place: x right, y up, z to the player. Angles in degrees, turn counter-clockwise."""
    r = math.radians
    return (Matrix.Translation(P(x, y, d)) @ T.FACE.to_4x4() @ Matrix.Rotation(r(turn), 4, 'Z') @ Matrix.Rotation(r(yaw), 4, 'Y')
            @ Matrix.Rotation(r(pitch), 4, 'X'))


def stand(o, *at, **kw):
    o.matrix_world = face(*at, **kw)
    return o


def stone(seed, at, size, mat, n=40, square=0.72, bevel=1.0, jitter=0.1, taper=0.0, **kw):
    """A hewn block with rounded worn edges filling the box 2 x size. taper > 0 makes the top narrower."""
    pts = []
    for p in B.globe(seed, n, jitter):
        q = Vector([math.copysign(abs(c) ** square, c) for c in p])
        k = 1 - taper * q.y
        pts.append(Vector((q.x * size[0] * k, q.y * size[1], q.z * size[2] * k)) * U)
    o = B.hull(pts, mat, bevel * U, seg=2, angle=16)
    # a fine even skin, slightly smoothed: worn edges, and none of the streaks that long hull faces show under a bevel
    m = o.modifiers.new('r', 'REMESH')
    m.mode, m.voxel_size, m.use_smooth_shade = 'VOXEL', max(0.22, min(size) / 16) * U, True
    m = o.modifiers.new('s', 'SMOOTH')
    m.factor, m.iterations = 0.5, 5
    return stand(o, *at, **kw)


def slab(outline, at, thick, mat, bevel=0.6, **kw):
    """A flat piece facing the player, outline in units round its place."""
    o = T.plate([(x * U, y * U) for x, y in outline], 0.5, 0.5, 0, thick * U, mat, bevel=bevel * U)
    return stand(o, *at, **kw)


def ball(at, r, mat, scale=(1, 1, 1), seg=32, **kw):
    o = T.sphere((0, 0, 0), r * U, mat, seg=seg)
    o.matrix_world = face(*at, **kw) @ Matrix.Diagonal((*scale, 1))
    return o


def pipe(points, r, mat, radii=None, cyclic=False):
    return T.tube([P(*p) for p in points], r * U, mat, radii, cyclic)


def cable(points, r, mat, radii=None, n=8):
    return T.rope([P(*p) for p in points], r * U, mat, radii, n)


def turned(at, profile, mat, axis=(0, 0, 1), seg=48):
    """A lathe shape: profile [(radius, height)] in units, axis in the picture frame (x, y up, d)."""
    a = T.RIGHT * axis[0] + T.UP * axis[1] + T.TOWARD * axis[2]
    return T.lathe(P(*at), a, [(max(1e-5, r * U), h * U) for r, h in profile], mat, seg)


def ring(at, r, t, mat, axis=(0, 0, 1), a0=0.0, a1=math.tau):
    a = T.RIGHT * axis[0] + T.UP * axis[1] + T.TOWARD * axis[2]
    return T.torus(P(*at), a, r * U, t * U, mat, a0, a1)


def spike(at, axis, r, h, mat, sides=6, shoulder=0.62, spin=0.3):
    a = T.RIGHT * axis[0] + T.UP * axis[1] + T.TOWARD * axis[2]
    return T.crystal(P(*at), a, r * U, h * U, mat, sides, spin, 1.08, shoulder)


def bulge(cx, cy, cd, rx, ry, rd, power=2.4):
    """The front of a big soft body as a function (x, y) -> d, to lay plates and rivets on."""
    def f(x, y):
        k = 1 - abs((x - cx) / rx) ** power - abs((y - cy) / ry) ** power
        return cd + rd * max(0.0, k) ** (1 / power)
    return f


def shell(outline, surface, thick, mat, bevel=0.5, step=1.6, lift=0.0):
    """A bent plate with thickness: the outline (absolute units) laid over surface(x, y)."""
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x, y, 0)) for x, y in outline])
    xs, ys = [p[0] for p in outline], [p[1] for p in outline]
    for lo, hi, no in ((min(xs), max(xs), (1, 0, 0)), (min(ys), max(ys), (0, 1, 0))):
        c = lo + step
        while c < hi:
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=Vector(no) * c, plane_no=no)
            c += step
    for v in bm.verts:
        x, y = v.co.x, v.co.y
        v.co = P(x, y, surface(x, y) + lift)
    bm.normal_update()
    if sum((f.normal.dot(T.TOWARD) for f in bm.faces)) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new('shell')
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    o = bpy.data.objects.new('shell', mesh)
    bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new('s', 'SOLIDIFY')
    m.thickness, m.offset, m.use_even_offset = thick * U, 1.0, False
    m = o.modifiers.new('b', 'BEVEL')
    m.width, m.segments, m.limit_method, m.angle_limit = bevel * U, 3, 'ANGLE', math.radians(50)
    o.modifiers.new('w', 'WEIGHTED_NORMAL').keep_sharp = True
    return o


def inset(outline, k):
    """The outline moved k units inwards, for seams and rivets."""
    n = len(outline)
    area = sum(outline[i][0] * outline[(i + 1) % n][1] - outline[(i + 1) % n][0] * outline[i][1] for i in range(n))
    s = 1 if area > 0 else -1
    out = []
    for i in range(n):
        a, b, c = Vector(outline[i - 1]), Vector(outline[i]), Vector(outline[(i + 1) % n])
        e, f = (b - a).normalized(), (c - b).normalized()
        m = (Vector((-e.y, e.x)) + Vector((-f.y, f.x))) * s
        m = m.normalized() / max(0.5, m.length / 2) if m.length > 1e-6 else Vector((0, 0))
        out.append(tuple(b + m * k))
    return out


def rounded(points, r=1.5, n=4):
    """A polygon with round corners."""
    out = []
    for i, p in enumerate(points):
        a, b, c = Vector(points[i - 1]), Vector(p), Vector(points[(i + 1) % len(points)])
        k = min(r, (a - b).length * 0.45, (c - b).length * 0.45)
        p0, p1 = b + (a - b).normalized() * k, b + (c - b).normalized() * k
        out += [tuple(p0 * (1 - t) ** 2 + b * 2 * t * (1 - t) + p1 * t * t) for t in (i / n for i in range(n + 1))]
    return out


def rivets(points, r, mat, surface=None, lift=0.0):
    for q in points:
        x, y = q[:2]
        d = surface(x, y) if surface else q[2]
        ball((x, y, d + lift), r, mat, (1, 1, 0.7), seg=16)


def mirror(points, s):
    return [(p[0] * s, *p[1:]) for p in points]


# ---------------------------------------------------------------- pictures

def _bounds(objs):
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    lo, hi = [1e9, 1e9], [-1e9, -1e9]
    for o in objs:
        if o.type not in ('MESH', 'CURVE') or o.hide_render:
            continue
        e = o.evaluated_get(deps)
        mesh = e.to_mesh()
        co = np.empty(len(mesh.vertices) * 3, np.float32)
        mesh.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3) @ np.array(o.matrix_world.to_3x3().transposed()) + np.array(o.matrix_world.translation)
        x, y = co @ np.array(T.RIGHT) / U, co @ np.array(T.UP) / U + 50
        lo = [min(lo[0], x.min()), min(lo[1], y.min())]
        hi = [max(hi[0], x.max()), max(hi[1], y.max())]
        e.to_mesh_clear()
    return lo + hi


def shoot(name, k=1.0, samples=32):
    """Render one part at k times its size in the sheet. Returns (picture, joint in its px)."""
    p = PARTS[name]
    scene = bpy.context.scene
    lamps = {o for o, _ in begin.lamps + begin.twin}
    for o in scene.objects:
        if o.type != 'CAMERA' and o not in lamps:
            o.hide_render = o not in p['objs'] or o.name.startswith('cutter')
    # a limb that turns gets the same light from every side
    for i, (o, e) in enumerate(begin.lamps):
        o.data.energy = e * ((0.62, 0.8, 0.5, 0.8)[i] if p['soft'] else 1)
    for o, e in begin.twin:
        o.data.energy = e if p['soft'] else 0
    x0, y0, x1, y1 = _bounds(p['objs'])
    pad = 1.3
    x0, y0, x1, y1 = x0 - pad, y0 - pad, x1 + pad, y1 + pad
    scale = PX * k
    w, h = math.ceil((x1 - x0) * scale), math.ceil((y1 - y0) * scale)
    cx, cy = x0 + w / scale / 2, y1 - h / scale / 2
    cam = scene.camera
    cam.data.ortho_scale = max(w, h) / scale * U
    cam.location = P(cx, cy, 0) + T.TOWARD * 10
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling, scene.cycles.adaptive_threshold = True, 0.03
    scene.cycles.max_bounces, scene.cycles.sample_clamp_indirect = 5, 4.0
    scene.render.threads_mode, scene.render.threads = 'FIXED', THREADS
    with tempfile.TemporaryDirectory() as tmp:
        scene.render.filepath = os.path.join(tmp, 'r.png')
        bpy.ops.render.render(write_still=True)
        img = Image.open(scene.render.filepath).convert('RGBA')
    img = finish(img, p, k, x0, y1)
    return img, ((p['joint'][0] - x0) * scale, (y1 - p['joint'][1]) * scale)


def finish(img, p, k, x0, y1):
    """Soft light from what glows, a little more colour and contrast, and the part's own warm keyline."""
    w, h = img.size
    a = np.asarray(img).astype(np.float32) / 255
    rgb, al = a[..., :3], a[..., 3:]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32) / (PX * k)
    for u, v, r, color, s in p['glows']:
        gx, gy, r = (u - 0.5) * 100 - x0, y1 - (1 - v) * 100, r * 100
        fall = np.exp(-((xx - gx) ** 2 + (yy - gy) ** 2) / (r * r) * 3.2)[..., None] * s * 0.55
        c = np.array([int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
        rgb = 1 - (1 - rgb) * (1 - fall * c)
    grey = rgb.mean(axis=2, keepdims=True)
    rgb = np.clip(grey + (rgb - grey) * 1.12, 0, 1)
    rgb = rgb + (rgb * rgb * (3 - 2 * rgb) - rgb) * 0.3
    # fire goes amber, never lemon: where red leads, green stays below it unless blue rises too (white heat, highlights)
    warm = rgb[..., 0] >= rgb[..., 1] * 0.98
    rgb[..., 1] = np.where(warm, np.minimum(rgb[..., 1], 0.7 * rgb[..., 0] + 0.5 * rgb[..., 2]), rgb[..., 1])
    img = Image.fromarray((np.concatenate([rgb, al], axis=2) * 255 + 0.5).astype(np.uint8), 'RGBA')
    if not p['line']:
        return img
    n = max(1, round(p['line'] * k))
    grown = img.getchannel('A').filter(ImageFilter.MaxFilter(n * 2 + 1)).filter(ImageFilter.GaussianBlur(0.8 * max(0.5, k)))
    base = Image.new('RGBA', img.size, (*rig.INK, 0))
    base.putalpha(grown)
    base.alpha_composite(img)
    return base


def halo(u_x, u_y, r, color, s):
    """Soft light laid over the part being built, after the render: place and radius in units."""
    T._glows.append((0.5 + u_x / 100, 1 - u_y / 100, r / 100, color, s))


def crack(img, seed, u=1.0, hot='#FFA02A', n=3):
    """The cracked twin of a plate: dark splits with the fire only inside, one corner gone. Drawn on the picture:
    at 100 px on the phone a line cut in stone and a line drawn with a lit lower lip look the same."""
    rnd = random.Random(seed)
    w, h = img.size
    big = 2
    al = img.getchannel('A')
    dark, core, lip = (Image.new('L', (w * big, h * big), 0) for _ in range(3))
    dd, dc, dl = ImageDraw.Draw(dark), ImageDraw.Draw(core), ImageDraw.Draw(lip)
    box = al.getbbox()
    c = ((box[0] + box[2]) / 2 + rnd.uniform(-0.1, 0.1) * w, (box[1] + box[3]) / 2 + rnd.uniform(-0.1, 0.1) * h)

    def walk(x, y, a, length, width):
        pts = [(x, y)]
        while length > 0:
            a += rnd.uniform(-0.7, 0.7)
            step = rnd.uniform(9, 17) * u
            x, y = x + math.cos(a) * step, y + math.sin(a) * step
            pts.append((x, y))
            length -= step
            if len(pts) > 3 and width > 5 * u and rnd.random() < 0.3:
                walk(x, y, a + rnd.choice((-1, 1)) * rnd.uniform(0.7, 1.2), length * 0.55, width * 0.6)
        m = len(pts) - 1
        for i in range(m):
            t = width * (1 - 0.75 * i / m)
            for d, off, tw in ((dd, 0, t), (dl, t * 0.45, t * 0.8), (dc, 0, t * 0.42)):
                q = [((px + off * 0.4) * big, (py + off) * big) for px, py in pts[i:i + 2]]
                d.line(q, fill=255, width=max(1, round(tw * big)))
                r = tw * big / 2
                d.ellipse((q[1][0] - r, q[1][1] - r, q[1][0] + r, q[1][1] + r), fill=255)

    a0 = rnd.uniform(0, math.tau)
    for i in range(n):
        walk(*c, a0 + math.tau * i / n + rnd.uniform(-0.3, 0.3), max(w, h) * rnd.uniform(0.5, 0.75), 11 * u)
    inside = al.filter(ImageFilter.MinFilter(7))
    out = img.copy()
    for layer, color, k in ((lip, '#F0C8A0', 0.55), (dark, '#1A0B06', 1.0), (core, hot, 1.0)):
        m = ImageChops.multiply(layer.resize((w, h), Image.LANCZOS), inside).point(lambda v, k=k: int(v * k))
        out.paste(Image.new('RGBA', img.size, color), (0, 0), m)
    glow = core.resize((w, h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(7)).point(lambda v: int(v * 0.5))
    out.paste(Image.new('RGBA', img.size, '#F5761F'), (0, 0), ImageChops.multiply(glow, inside))
    out.putalpha(al)
    return out


# ---------------------------------------------------------------- the working folder: every part is a png beside its joint, so a run resumes

def folder(tid, k):
    d = os.path.join(SCRATCH, '%s-%d' % (tid, round(k * 100)))
    os.makedirs(d, exist_ok=True)
    return d


def run(tid, names, k, samples):
    d = folder(tid, k)
    book = {}
    for name in names or [n for n in ORDER if not os.path.exists(os.path.join(d, n + '.json'))]:  # without names: what is missing
        t0 = time.time()
        img, joint = shoot(name, k, samples)
        img.save(os.path.join(d, name + '.png'))
        p = PARTS[name]
        book[name] = dict(joint=[round(float(j), 2) for j in joint], at=p['joint'], parent=p['parent'], z=p['z'], cell=p['cell'])
        with open(os.path.join(d, name + '.json'), 'w') as f:
            json.dump(book[name], f)
        print('%-12s %4d x %4d  %.1f s' % (name, *img.size, time.time() - t0), flush=True)


def load(tid, k):
    d = folder(tid, k)
    out = {}
    for f in sorted(os.listdir(d)):
        if f.endswith('.json'):
            with open(os.path.join(d, f)) as fh:
                out[f[:-5]] = json.load(fh)
            out[f[:-5]]['img'] = Image.open(os.path.join(d, f[:-5] + '.png')).convert('RGBA')
    return out


def twin(tid, k, pairs, seed=5, **kw):
    """Make the cracked twins: pairs = {'plate1': 'crack1', ...}."""
    d = folder(tid, k)
    for i, (a, b) in enumerate(pairs.items()):
        crack(Image.open(os.path.join(d, a + '.png')).convert('RGBA'), seed + i * 7, k, **kw).save(os.path.join(d, b + '.png'))
        with open(os.path.join(d, a + '.json')) as f:
            m = json.load(f)
        m['cell'], m['parent'] = a, None
        with open(os.path.join(d, b + '.json'), 'w') as f:
            json.dump(m, f)


def shadow(tid, k, feet, wide=66, high=15, half=2.0):
    """The weight on the floor as a part `shadow`: a dark contact patch under each foot and one wide soft one.

    feet = [(x, width, y), ...] in drawn units. It is all blur, so it is kept at half the size: idleA has to say
    shadow: [0, 0, 0, 2, 2]. The rig moves it half as far as the body leans.
    """
    s = PX * k / half
    w, h = round(wide * s), round(high * s)
    mask = Image.new('L', (w, h), 0)

    def oval(cx, cy, rx, ry, blur, dark):
        nonlocal mask
        one = Image.new('L', (w, h), 0)
        ImageDraw.Draw(one).ellipse([w / 2 + (cx - rx) * s, h / 2 + (cy - ry) * s, w / 2 + (cx + rx) * s, h / 2 + (cy + ry) * s], fill=dark)
        mask = ImageChops.screen(mask, one.filter(ImageFilter.GaussianBlur(blur * s)))
    oval(0, 0, wide * 0.4, high * 0.24, 1.9, 150)
    for x, r, y in feet:
        oval(x, y, r, 1.5, 0.75, 235)
    img = Image.new('RGBA', (w, h), (14, 6, 8, 0))
    img.putalpha(mask)
    d = folder(tid, k)
    img.save(os.path.join(d, 'shadow.png'))
    with open(os.path.join(d, 'shadow.json'), 'w') as f:
        json.dump(dict(joint=[w / 2, h / 2], at=(0, 0), parent=None, z=2, cell=None), f)


# ---------------------------------------------------------------- the sheet and its meta file

def pack(tid, slots, same=None, k=1.0, size=SHEET, budget=400_000, gap=3):
    """All parts in one sheet and src/titan/bodies/<tid>.meta.ts beside it. slots = {'eyes': 'eyesOpen', ...}: a slot is an
    entry in the body whose picture is that cell until another one is called."""
    all_ = load(tid, k)
    for p in all_.values():  # cut to what is seen; the joint moves with it
        box = p['img'].getchannel('A').point(lambda v: 255 if v > 3 else 0).getbbox()
        p['img'] = p['img'].crop(box)
        p['joint'] = [p['joint'][0] - box[0], p['joint'][1] - box[1]]
        if k != 1:  # a draft: blown up, so the poses can be judged before the finals
            p['img'] = p['img'].resize([round(v / k) for v in p['img'].size], Image.BICUBIC)
            p['joint'] = [v / k for v in p['joint']]
    # largest first into the free rectangle where the least is left over (max rects): holes beside tall cells get filled
    free, spots, used = [(0, 0, size, size)], {}, 0
    for name in sorted(all_, key=lambda n: (-max(all_[n]['img'].size), n)):
        w, h = (s + gap for s in all_[name]['img'].size)
        fits = [(min(fw - w, fh - h), fy, fx) for fx, fy, fw, fh in free if fw >= w and fh >= h]
        if not fits:
            sys.exit('THE SHEET IS FULL at %s: render less or smaller' % name)
        _, y, x = min(fits)
        left = []
        for fx, fy, fw, fh in free:
            if x >= fx + fw or x + w <= fx or y >= fy + fh or y + h <= fy:
                left.append((fx, fy, fw, fh))
                continue
            for r in ((fx, fy, x - fx, fh), (x + w, fy, fx + fw - x - w, fh), (fx, fy, fw, y - fy), (fx, y + h, fw, fy + fh - y - h)):
                if r[2] > 8 and r[3] > 8:
                    left.append(r)
        left = list(dict.fromkeys(left))
        free = [a for a in left if not any(a != b and a[0] >= b[0] and a[1] >= b[1] and a[0] + a[2] <= b[0] + b[2] and a[1] + a[3] <= b[1] + b[3]
                                           for b in left)]
        spots[name], used = (x, y), max(used, y + h)
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    for name, (x, y) in spots.items():
        img.paste(all_[name]['img'], (x, y))
    path = os.path.join(SHEETS, tid + '_rig.webp')
    q = 90
    while True:
        img.save(path, 'WEBP', quality=q, method=6, alpha_quality=80)
        n = os.path.getsize(path)
        if n <= budget or q < 40:
            break
        q -= 3
    print('sheet %s: %d bytes, q%d, %d cells, %d of %d px high' % (tid, n, q, len(all_), used, size))

    def cell(name):
        p, (x, y) = all_[name], spots[name]
        w, h = p['img'].size
        return 'box: [%d, %d, %d, %d], joint: [%d, %d]' % (x, y, w, h, round(x + p['joint'][0]), round(y + p['joint'][1]))

    body = {n: p for n, p in all_.items() if not p['cell']}
    for slot, rest in slots.items():
        body[slot], spots[slot], all_[slot] = all_[rest], spots[rest], all_[rest]
    for n, d in (same or {}).items():  # a part that shows another one's picture
        body[n], spots[n], all_[n] = dict(all_[d['of']], at=d['at'], parent=d['parent'], z=d['z']), spots[d['of']], all_[d['of']]
    cells = [n for n in sorted(all_) if n not in body]
    order = []
    while len(order) < len(body):  # a parent stands before its children
        for n in sorted(body, key=lambda n: body[n]['z']):
            if n not in order and (body[n]['parent'] is None or body[n]['parent'] in order):
                order.append(n)
    num = lambda v: ('%.1f' % (v + 0.0)).rstrip('0').rstrip('.').replace('-0', '0') if abs(v) < 0.05 else ('%.1f' % v).rstrip('0').rstrip('.')
    lines = ['/** Written by art/titans_rig.py: do not edit. Boxes and joints in sheet px, %d px a drawn unit. */' % PX,
             "import type { TitanBody, TitanPart } from '../bodyTypes';", '',
             'export const PARTS: readonly TitanPart[] = [']
    for n in order:
        par = body[n]['parent']
        lines.append("  { name: '%s', %s, parent: %s, z: %d }," % (n, cell(n), "'%s'" % par if par else 'null', body[n]['z']))
    lines += ['];', '', "export const CELLS: TitanBody['cells'] = {"]
    lines += ['  %s: { %s },' % (n, cell(n)) for n in cells]
    lines += ['};', '', '/** Where each part rests: its joint from the joint of its parent, drawn units, y down. */',
              'export const REST = {']
    for n in order:
        x, y = body[n]['at']
        par = body[n]['parent']
        px, py = body[par]['at'] if par else (0, 0)
        lines.append('  %s: [%s, %s, 0],' % (n, num(x - px), num(py - y)))
    lines += ['} as const;', '']
    with open(os.path.join(BODIES, tid + '.meta.ts'), 'w') as f:
        f.write('\n'.join(lines))
    return n


# ---------------------------------------------------------------- the arena

ARENA = (1024, 1792)   # px; 100 x 175 units with x from -50 to 50 and y up from the lower edge
FLOOR = 31.5           # where the Titan stands: 82 % down


def footing(img):
    """The shadow where his feet touch the floor. The feet never move, so it can be part of the picture."""
    w, h = img.size
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = (xx / w - 0.5) * 100, (1 - yy / h) * 175 - FLOOR
    k = np.clip(np.exp(-((x / 27) ** 4 + (y / 4.2) ** 2)) * 0.72, 0, 1)[..., None]
    a = np.asarray(img).astype(np.float32).copy()
    a[..., :3] = a[..., :3] * (1 - k) + np.array([20, 10, 6], np.float32) * k
    return Image.fromarray(a.round().astype(np.uint8), img.mode)


def layer(tid, name, k=1.0, samples=24, soft=0.0, budget=54_000, room=None, line=0, stand_on=False):
    """One layer of the arena from everything in the scene. room = (top, middle, bottom) colours fills it behind the
    render (the back layer); without it the layer keeps its alpha. stand_on lays his shadow on the floor."""
    scene = bpy.context.scene
    for o, _ in begin.twin:
        o.data.energy = 0
    w, h = (round(v * k) for v in ARENA)
    cam = scene.camera
    cam.data.ortho_scale = 175 * U
    cam.data.clip_end = 200
    cam.location = P(0, 87.5, 0) + T.TOWARD * 20
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.cycles.samples, scene.cycles.use_adaptive_sampling, scene.cycles.adaptive_threshold = samples, True, 0.05
    scene.cycles.max_bounces, scene.cycles.sample_clamp_indirect = 3, 3.0
    scene.render.threads_mode, scene.render.threads = 'FIXED', THREADS
    with tempfile.TemporaryDirectory() as tmp:
        scene.render.filepath = os.path.join(tmp, 'r.png')
        bpy.ops.render.render(write_still=True)
        img = Image.open(scene.render.filepath).convert('RGBA')
    img = finish(img, dict(glows=[(u, v + 0.75, r, c, s) for u, v, r, c, s in T._glows], line=line), 1.024 * k, -50, 175)
    if room:
        rows = np.linspace(0, 1, h)[:, None]
        cols = np.array([[int(c[i:i + 2], 16) for i in (1, 3, 5)] for c in room], float)
        grad = np.stack([np.interp(rows[:, 0], np.linspace(0, 1, len(room)), cols[:, i]) for i in range(3)], axis=1)
        base = Image.fromarray(np.repeat(grad[:, None, :], w, axis=1).round().astype(np.uint8), 'RGB').convert('RGBA')
        base.alpha_composite(img)
        img = base.convert('RGB')
    if stand_on:
        img = footing(img)
    if soft:
        img = img.filter(ImageFilter.GaussianBlur(soft * k))
    if k < 1:
        path = os.path.join(SCRATCH, '%s_%s.png' % (tid, name))
        img.save(path)
        print(path)
        return
    path = os.path.join(SHEETS, '%s_%s.webp' % (tid, name))
    q = 86
    while True:
        img.save(path, 'WEBP', quality=q, method=6, alpha_quality=70)
        if os.path.getsize(path) <= budget or q < 35:
            break
        q -= 4
    print(path, img.size, os.path.getsize(path), 'q%d' % q)


# ---------------------------------------------------------------- the pose sheet

POSES = ('idleA', 'idleB', 'windL', 'windR', 'hitL', 'hitR', 'both', 'breath', 'stagger', 'dizzy', 'laugh')
FACES = {  # what the fight shows with each pose
    'idleA': ('eyesOpen', 'mouthShut'), 'idleB': ('eyesHalf', 'mouthTalk'), 'windL': ('eyesAngry', 'mouthShut'), 'windR': ('eyesAngry', 'mouthShut'),
    'hitL': ('eyesAngry', 'mouthRoar'), 'hitR': ('eyesAngry', 'mouthRoar'), 'both': ('eyesAngry', 'mouthRoar'), 'breath': ('eyesHalf', 'mouthO'),
    'stagger': ('eyesHurt', 'mouthRoar'), 'dizzy': ('eyesDizzy', 'mouthTalk'), 'laugh': ('eyesShut', 'mouthRoar')}
SEEING = ('eyesOpen', 'eyesHalf', 'eyesAngry', 'eyesSly')


def body_of(tid):
    """The body as the game reads it, poses included."""
    src = os.path.join(BODIES, tid)
    with tempfile.TemporaryDirectory() as tmp:
        for ext in ('.ts', '.meta.ts'):  # node wants the ending in an import
            with open(src + ext) as f:
                text = f.read().replace("from './%s.meta'" % tid, "from './%s.meta.ts'" % tid)
            with open(os.path.join(tmp, tid + ext), 'w') as f:
                f.write(text)
        out = subprocess.run(['node', '--experimental-strip-types', '--no-warnings', '-e',
                              "import('%s/%s.ts').then(m => console.log(JSON.stringify(m.default)))" % (tmp, tid)],
                             capture_output=True, text=True)
    if out.returncode:
        sys.exit(out.stderr)
    return json.loads(out.stdout)


def draw(body, sheet, pose, k, swap=None, black=False, size=(150, 140), hide=()):
    """One pose at k px a unit, as src/titan/rig.ts draws it."""
    img = Image.new('RGBA', (round(size[0] * k), round(size[1] * k)), (0, 0, 0, 0))
    root = np.array([[1, 0, size[0] / 2], [0, 1, size[1] - 12], [0, 0, 1]], float)
    swap = dict(swap or {})
    eyes, mouth = FACES[pose]
    swap.setdefault('eyes', eyes)
    swap.setdefault('mouth', mouth)
    rest, now = body['poses']['idleA'], body['poses'][pose]
    world, todo = {}, []
    for p in body['parts']:
        n = p['name']
        dx, dy, turn, *s = now.get(n) or rest.get(n) or (0, 0, 0)
        sx, sy = (list(s) + [1, 1])[:2] if s else (1, 1)
        a = math.radians(turn)
        m = (world[p['parent']] if p['parent'] else root) @ np.array([[math.cos(a), -math.sin(a), dx], [math.sin(a), math.cos(a), dy], [0, 0, 1]])
        world[n] = m
        if n in hide or (n == 'blow' and pose not in ('hitL', 'hitR')) or (n == 'pupils' and swap['eyes'] not in SEEING):
            continue
        c = body['cells'].get(swap.get(n, ''), p)
        todo.append((p['z'], len(todo), c, m @ np.diag([sx, sy, 1])))
    for _, _, c, m in sorted(todo, key=lambda t: t[:2]):
        x, y, w, h = c['box']
        jx, jy = c['joint'][0] - x, c['joint'][1] - y
        f = np.diag([k, k, 1]) @ m @ np.diag([1 / PX, 1 / PX, 1]) @ np.array([[1, 0, -jx], [0, 1, -jy], [0, 0, 1]])
        inv = np.linalg.inv(f)
        pic = sheet.crop((x, y, x + w, y + h))
        img.alpha_composite(pic.convert('RGBa').transform(img.size, Image.AFFINE, tuple(inv[:2].ravel()), Image.BICUBIC).convert('RGBA'))
    if black:
        a = img.getchannel('A')
        img = Image.new('RGBA', img.size, (0, 0, 0, 0))
        img.putalpha(a)
    return img


def pose_sheet(tid, out, k=3.0, cols=4, room=(46, 56, 64)):
    """The eleven poses in colour, and below them in black at 100 px."""
    body = body_of(tid)
    sheet = Image.open(os.path.join(SHEETS, tid + '_rig.webp')).convert('RGBA')
    pics = [draw(body, sheet, p, k) for p in POSES]
    w, h = pics[0].size
    for p, a in zip(POSES, pics):  # a phone shows about 90 units across: nothing may reach further
        b = a.getbbox()
        print('%-8s x %4.0f to %3.0f, up to %3.0f' % (p, b[0] / k - 75, b[2] / k - 75, 128 - b[1] / k))
    small = [draw(body, sheet, p, 1.0, black=True) for p in POSES]
    sw, sh = small[0].size
    rows = -(-len(pics) // cols)
    big = Image.new('RGB', (cols * w, rows * h + 2 * sh), room)
    d = ImageDraw.Draw(big)
    for i, (p, a) in enumerate(zip(POSES, pics)):
        big.paste(a, (i % cols * w, i // cols * h), a)
        d.text((i % cols * w + 6, i // cols * h + 4), p, fill='white')
    d.rectangle((0, rows * h, big.width, big.height), fill=(200, 196, 188))
    per = max(1, big.width // sw)
    for i, a in enumerate(small):
        big.paste(a, (i % per * sw, rows * h + i // per * sh), a)
    big.save(out)
    print(out, big.size)


def main(tid, build, slots, cracks=None, same=None, argv=None, feet=()):
    """python art/titan_<id>.py render 0.25 [names] | twins 1 | pack 1 | poses [out.png]"""
    argv = argv or sys.argv[1:]
    job = argv[0] if argv else 'render'
    k = float(argv[1]) if len(argv) > 1 and job != 'poses' else 1.0
    if job == 'render':
        build()
        run(tid, [n for n in argv[2:] if n in PARTS], k, int(os.environ.get('RIG_SPP', '20')) if k >= 0.9 else 10)
    if job in ('render', 'twins') and cracks:
        have = {a: b for a, b in cracks.items() if os.path.exists(os.path.join(folder(tid, k), a + '.png'))}
        twin(tid, k, have)
    if job == 'pack':
        if feet:
            shadow(tid, k, feet)
        pack(tid, slots, same, k)
    if job == 'poses':
        pose_sheet(tid, argv[1] if len(argv) > 1 else os.path.join(SCRATCH, tid + '-poses.png'))
