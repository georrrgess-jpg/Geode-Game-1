"""The Epic opening: a stone that something alive is breaking out of. Used by src/vault/scenes/epic.ts.

    python art/scene_epic.py halfL|halfR|cluster|corner|glow [--look]

halfL/R  epic_half*    512x512, broken halves with a banded wall and a druse, open towards each other
cluster  epic_cluster  512x512, 3x2 single crystals, foot of each at 94 % of its cell
corner   epic_corner   384x384, a clump growing out of the upper left corner of the screen
glow     epic_glow     256x256, soft light with rays, painted, to be added
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from PIL import Image, ImageEnhance, ImageFilter  # noqa: E402

import rig  # noqa: E402
import geodes as G  # noqa: E402
import scene_front as F  # noqa: E402
import hammers_lib as L  # noqa: E402
import turntable as table  # noqa: E402
from geodes import Crystals, Paint, col, fbm, mix, normalize, painted, smooth, surface_material, voronoi  # noqa: E402

OUT = os.path.join(rig.ASSETS, 'scene')
LOOK = '--look' in sys.argv
TILT = 14.0
TURN = math.radians(50)   # how far a broken face is turned towards the player


def shot(w, h, samples=24, k=0.5):
    scene = bpy.context.scene
    k = k if LOOK else 1
    scene.render.resolution_x, scene.render.resolution_y = int(w * k), int(h * k)
    scene.cycles.samples = 10 if LOOK else samples
    scene.cycles.adaptive_threshold = 0.04
    scene.render.use_persistent_data = True
    path = os.path.join(table.SCRATCH, 'scene_%d.png' % os.getpid())
    os.makedirs(table.SCRATCH, exist_ok=True)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = Image.open(path)
    img.load()
    os.remove(path)
    return img if img.size == (w, h) else img.resize((w, h), Image.LANCZOS)


def write(img, name, limit, quality=84):
    if img.mode == 'RGBA':  # nothing may touch the edge of its own file
        a = np.array(img)
        a[:2, :, 3] = a[-2:, :, 3] = a[:, :2, 3] = a[:, -2:, 3] = 0
        img = Image.fromarray(a)
    folder = os.path.join(table.SCRATCH, 'look') if LOOK else OUT
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, name + '.webp')
    while True:
        img.save(path, 'WEBP', quality=quality, alpha_quality=88, method=6)
        if os.path.getsize(path) <= limit or quality < 58:
            break
        quality -= 5
    print('WROTE', path, img.size, 'quality', quality, os.path.getsize(path), flush=True)


def dress(img, colour=1.14, glow=0.0, px=2.0, radius=0.02):
    alpha = img.getchannel('A')
    img = ImageEnhance.Color(img.convert('RGB')).enhance(colour)
    img.putalpha(alpha)
    img = table.keyline(img, px)
    return L.bloom(img, glow, radius=radius, threshold=170) if glow else img


# ---------------------------------------------------------------- the stone
def stone(d, seed=0):
    """The stone that rolled in (art/scene_front.py), without its seam. A seed gives another side of it."""
    if seed:
        k = math.radians(seed * 67)
        q = d @ np.array([[1, 0, 0], [0, math.cos(k), -math.sin(k)], [0, math.sin(k), math.cos(k)]])
    else:
        q = d
    r = F.body(q)
    p0 = q * r[:, None]
    lumps, pit, ridge = F.relief(q, p0)
    paint = Paint(len(d), '#8B8C93', rough=0.55)
    paint.put(smooth(-0.1, 0.35, fbm(p0, 1.8, 3, 21)), '#64656F')
    paint.put(smooth(0.05, 0.4, fbm(p0, 2.7, 3, 14)), '#A79F96')
    paint.put(smooth(0.008, 0.035, lumps) * 0.75, '#CFC8BE')
    paint.put((1 - smooth(0.0, 0.06, ridge)) * 0.85, '#3A3438')
    paint.put(pit * 0.8, '#454046')
    return d * (r + lumps)[:, None], paint


def scene_for(view, lift=0.0):
    scene = rig.reset(view=view, tilt=TILT)
    a = math.radians(TILT)
    up = Vector((0, math.sin(a), math.cos(a)))
    scene.camera.location = Vector(scene.camera.location) + up * lift
    scene.view_settings.exposure = 0.15
    return scene


def grid(rows, n):
    return [[r * n + s, r * n + (s + 1) % n, (r + 1) * n + (s + 1) % n, (r + 1) * n + s] for r in range(rows - 1) for s in range(n)]


BANDS = [('#F4E9FF', 0.040, 0.16), ('#7A35C0', 0.014, 0.1), ('#C79AF2', 0.032, 0.1), ('#4A1A86', 0.018, 0.04), ('#EBD8FF', 0.012, 0.08),
         ('#8E4BD0', 0.026, 0.04), ('#C9B4C4', 0.016, 0.02), ('#6B4A6E', 0.018, 0.0), ('#E8DCD0', 0.012, 0.0), ('#97877C', 0.024, 0.0)]
CAVE = 0.66


def half(side):
    """side -1: the left half, open to the right."""
    seed = 1 if side < 0 else 4
    scene_for(2.3)
    n = 380
    nrm = np.array([-side, 0.0, 0.0])
    turn = TURN * side
    rot = np.array([[math.cos(turn), -math.sin(turn), 0], [math.sin(turn), math.cos(turn), 0], [0, 0, 1]])
    phi = np.linspace(0, math.tau, n, endpoint=False)
    ring = np.outer(np.cos(phi), [0, 1.0, 0]) + np.outer(np.sin(phi), [0, 0, 1.0])
    th = np.linspace(0.004, math.pi / 2, 130)
    d = normalize(np.concatenate([-nrm * math.cos(t) + ring * math.sin(t) for t in th]))
    p, paint = stone(d, seed % 3)
    circle = np.stack([np.cos(phi), np.sin(phi), np.zeros(n)], 1)
    # broken, not sawn: the edge steps in and out, and the wall follows it
    f1, f2, a, _ = voronoi(circle, 2.6, seed + 2)
    jag = (a - 0.5) * 0.17 + fbm(circle, 6.0, 3, seed + 3) * 0.12
    ease = smooth(0.62, 1.0, np.repeat(th / (math.pi / 2), n))
    p = p + np.outer(np.tile(jag, len(th)) * ease, nrm)
    faces = grid(len(th), n)
    painted('shell', p @ rot.T, faces, paint, surface_material(grain=0.3, coat=0.18, emit=2.0), True)

    edge = p[-n:].copy()
    flat = edge.copy()
    flat[:, 0] = 0
    wob = fbm(circle, 2.4, 4, seed + 60) * 0.05 + np.abs(np.sin(phi * 7 + 3 * fbm(circle, 1.7, 2, seed + 7))) * 0.03
    ks = np.concatenate([np.linspace(0.004, CAVE, 70), np.linspace(CAVE, 0.90, 150)[1:], np.linspace(0.90, 1.0, 14)[1:]])
    verts, cols, rough, emit = [], [], [], []
    rind = paint.col[-n:]
    for k in ks:
        pts = flat * (k + wob * smooth(0.45, CAVE, k) * (1 - smooth(0.88, 1.0, k)))[:, None]
        cloud = fbm(pts, 5.0, 3, seed + 30)
        rise = jag * (smooth(0.55, 1.0, k))
        em = np.zeros((n, 3))
        if k <= CAVE:
            t = k / CAVE
            depth = 0.62 * (1 - t ** 3.2)
            c = np.tile(mix(col('#B05CF5')[None], col('#2A0A4C')[None], np.array([smooth(0.2, 1.0, t)])), (n, 1))
            em[:] = col('#A648FF') * (0.5 * (1 - t) ** 1.2 + 0.02)
            ro = 0.25
        elif k < 0.9:
            u, c, g = CAVE, col(BANDS[-1][0]), 0.0
            scale = (0.9 - CAVE) / sum(b[1] for b in BANDS)
            for hexa, wide, glow in BANDS:
                if k < u + wide * scale:
                    c, g = col(hexa), glow
                    break
                u += wide * scale
            c = np.tile(c, (n, 1)) * (0.94 + cloud[:, None] * 0.4)
            em = c * g
            depth, ro = 0.0, 0.1
        else:
            c, depth, ro = np.clip(rind * 1.18 + 0.05, 0, 1), -0.02 * math.sin(math.pi * (k - 0.9) / 0.1), 0.5
        verts.append(pts + np.outer(rise - depth, nrm))
        cols.append(np.clip(c, 0, 1)), rough.append(np.full(n, ro)), emit.append(em)
    face = Paint(len(ks) * n, '#000000')
    face.col, face.rough, face.emit = np.concatenate(cols), np.concatenate(rough), np.concatenate(emit)
    painted('face', np.concatenate(verts) @ rot.T, grid(len(ks), n), face, surface_material(grain=0.08, coat=0.9, emit=2.2, coat_rough=0.03), True)

    # the druse: a fringe of points leaning in from the wall and proud ones standing out of the heart
    x = Crystals(seed)
    rs = x.rs
    shades = [('#2C0868', '#A85AF4'), ('#4A129A', '#E9C8FF'), ('#1C0448', '#7A2CD6'), ('#5E1CB8', '#FFFFFF')]

    def plant(k, i, ln, w, lean, jitter, glow):
        q = flat[i % n] * k
        base = q - nrm * 0.62 * (1 - min(1.0, k / CAVE) ** 3.2) + nrm * jag[i % n] * smooth(0.55, 1, k)
        inward = -normalize(flat[i % n]) if k > 0.02 else np.zeros(3)
        axis = normalize(nrm * (0.75 + rs.rand() * 0.3) + inward * (lean * k / CAVE) + rs.normal(size=3) * jitter)
        deep, pale = shades[rs.randint(4)]
        x.add(rot @ (base - axis * 0.03), rot @ axis, ln, w, deep, pale, glow=glow, sides=6, tip=False)

    for i in range(230):
        plant(math.sqrt(rs.rand()) * CAVE * 0.98, rs.randint(n), 0.09 + rs.rand() * 0.07, 0.03 + rs.rand() * 0.02, 0.8, 0.25, 0.07)
    for k, count, ln, w in [(0.62, 24, 0.2, 0.062), (0.5, 16, 0.27, 0.078), (0.32, 9, 0.34, 0.09), (0.12, 4, 0.42, 0.1)]:
        for i in range(count):
            plant(k * (0.93 + rs.rand() * 0.1), int((i + rs.rand() * 0.6) / count * n), ln * (0.65 + rs.rand() * 0.7), w * (0.75 + rs.rand() * 0.5), 0.8, 0.12, 0.13)
    x.build('druse', metal=0.45, rough=0.05, bevel=0.005)
    inner = bpy.data.lights.new('in', 'POINT')
    inner.energy, inner.color, inner.shadow_soft_size = 18, rig.linear('#B05CF5')[:3], 0.1
    o = L.link(bpy.data.objects.new('in', inner))
    o.location = Vector(rot @ (nrm * 0.12))
    img = dress(shot(512, 512), glow=0.16)
    write(img, 'epic_half' + ('L' if side < 0 else 'R'), 100_000)


# ---------------------------------------------------------------- crystals
def amethyst():
    """Deep at the foot, clear at the tip, and every facet its own value, as in a cut stone."""
    out = []
    for foot, low, high, tip, inner in [('#1A0440', '#4A129A', '#7A32CC', '#B47AF0', 0.10), ('#2A0A5E', '#7022CE', '#A95AF2', '#E2BCFF', 0.16),
                                        ('#4A1896', '#A04CF0', '#D8A6FF', '#FFFFFF', 0.22)]:
        m = rig.material('ame', '#9A44EE', metal=0.35, rough=0.05, coat=1.0)
        n, l, p = L._nodes(m)
        co = n.new('ShaderNodeTexCoord')
        sep = n.new('ShaderNodeSeparateXYZ')
        l.new(co.outputs['Generated'], sep.inputs[0])
        ramp = L._ramp(n, l, sep.outputs['Z'], (0.0, foot), (1.0, tip), (0.3, low), (0.7, high))
        l.new(ramp, p.inputs['Base Color'])
        l.new(ramp, p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = inner
        out.append(m)
    return out


def crystal(ln, r, mat, at, rot, seed, tip=None):
    """Six uneven sides and a point that is off centre, with steps along its flanks."""
    import bmesh
    rs = np.random.RandomState(seed)
    bm = bmesh.new()
    radii = 0.82 + rs.rand(6) * 0.36
    tip = tip or 0.26 + rs.rand() * 0.14
    lean = (rs.rand(2) - 0.5) * r * 0.7
    cuts = (rs.rand(6) - 0.5) * 0.12

    def ring(k, zs):
        return [bm.verts.new(L.V(r * k * radii[i] * math.cos(math.tau * i / 6), r * k * radii[i] * math.sin(math.tau * i / 6), zs[i])) for i in range(6)]
    a, b = ring(0.7, [0] * 6), ring(1.0, [ln * (1 - tip + c) for c in cuts])
    top = bm.verts.new(L.V(lean[0], lean[1], ln))
    bm.faces.new(a[::-1])
    for i in range(6):
        j = (i + 1) % 6
        bm.faces.new((a[i], a[j], b[j], b[i]))
        bm.faces.new((b[i], b[j], top))
    o = L.mesh_obj('crystal', bm, mat[1], False, min(0.6, r * 0.05), 2)
    o.data.materials.append(mat[0])
    o.data.materials.append(mat[2])
    for f in o.data.polygons:
        turn = math.atan2(f.normal.y, f.normal.x)
        i = int((turn + math.pi) / math.tau * 6 + seed) % 6
        up = f.normal.z > 0.15
        f.material_index = ((2, 0, 1, 2, 1, 0) if up else (0, 2, 1, 0, 1, 2))[i]
    return L.place(o, at, rot)


def cluster():
    page = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
    spec = [(104, 21, 0), (90, 17, 1), (78, 23, 2), (104, 13, 3), (66, 18, 4), (52, 21, 5)]
    for c, (ln, r, i) in enumerate(spec):
        scene = scene_for(1)
        scene.camera.data.ortho_scale = 128 * L.U
        m = amethyst()
        crystal(ln, r, m, (0, 0, -57), (0, 0, 17 * i), 40 + i)
        if i != 3:
            crystal(ln * 0.45, r * 0.6, m, (r * 0.95 * (1 if i % 2 else -1), -4, -57), (0, 13 * (1 if i % 2 else -1), 20), 60 + i)
        # cells are 170 wide and 256 high
        img = dress(shot(256, 256, k=1), glow=0.12, px=1.8).crop((43, 0, 213, 256))
        page.paste(img, ((c % 3) * 171, (c // 3) * 256))
    write(page, 'epic_cluster', 90_000)


def corner():
    """Grown out of the upper left corner: long ones along the diagonal, short ones along both edges."""
    scene = scene_for(1)
    scene.camera.data.ortho_scale = 128 * L.U
    m = amethyst()
    rs = np.random.RandomState(5)
    for i, (x, zz, ang, ln, r) in enumerate([
            (-58, 58, 135, 104, 15), (-52, 64, 118, 78, 12), (-66, 50, 153, 80, 13), (-30, 68, 106, 62, 12), (-68, 30, 166, 58, 11),
            (-10, 70, 98, 42, 9.5), (-70, 8, 174, 40, 9.5), (12, 71, 92, 27, 8), (-71, -14, 179, 26, 8), (-44, 62, 128, 60, 10), (-60, 40, 142, 58, 10),
            (30, 72, 90, 18, 6.5), (-72, -32, 180, 17, 6.5)]):
        crystal(ln, r, m, (x, 8 + (i % 3) * 8, zz), (0, ang, 0), 80 + i)
    img = dress(shot(384, 384), glow=0.12, px=2.0)
    a = np.array(img)
    folder = 'epic_corner'
    # this one is meant to run off the picture: only the inner sides must be clear
    path = os.path.join(table.SCRATCH, 'look' if LOOK else 'x')
    os.makedirs(path, exist_ok=True)
    write(Image.fromarray(a), folder, 60_000)


def glow():
    s = 256
    yy, xx = np.mgrid[0:s, 0:s].astype(float)
    x, y = (xx - 127.5) / 127.5, (yy - 127.5) / 127.5
    r, a = np.hypot(x, y), np.arctan2(y, x)
    rs = np.random.RandomState(3)
    ray = np.zeros_like(r)
    for i in range(17):
        c, w = rs.rand() * math.tau, 0.05 + rs.rand() * 0.11
        q = np.angle(np.exp(1j * (a - c)))
        ray += np.exp(-(q / w) ** 2) * (0.4 + rs.rand() * 0.6)
    soft = np.clip(1 - r, 0, 1)
    v = 0.75 * soft ** 2.4 + 0.55 * np.clip(ray, 0, 1.2) * soft ** 1.5 * smooth(0.02, 0.3, r)
    v = np.clip(v, 0, 1)
    c = mix(col('#8A2EF0')[None], col('#F6E4FF')[None], np.clip(v.ravel() * 1.1, 0, 1)).reshape(s, s, 3)
    write(Image.fromarray((np.dstack([c, v]) * 255).astype(np.uint8), 'RGBA'), 'epic_glow', 30_000)


if __name__ == '__main__':
    for name in [a for a in sys.argv[1:] if not a.startswith('--')]:
        {'halfL': lambda: half(-1), 'halfR': lambda: half(1), 'cluster': cluster, 'corner': corner, 'glow': glow}[name]()
