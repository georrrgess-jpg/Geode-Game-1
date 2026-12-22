"""UI kit ornaments: src/assets/kit/*.webp (gold frames, medallion, title plaque, gems).

Everything is seen dead on (tilt 0) in the XZ plane, -Y towards the camera. The 9-slice pieces
keep their rails straight and uniform so they can be stretched. The CSS that uses these numbers
is src/ui/kit.css; change a slice here and there together.

    python art/kit.py [name ...]
"""
import math
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402  (needs bpy loaded first)
from PIL import Image, ImageFilter  # noqa: E402

import rig  # noqa: E402

TAU = math.tau


def link(obj, mat):
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def tube(points, radius, mat, y=0.0, closed=True, taper=None):
    """A round rail along (x, z) points. taper: radius factor per point."""
    cu = bpy.data.curves.new('c', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 6
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY')
    sp.points.add(len(points) - 1)
    for i, (x, z) in enumerate(points):
        sp.points[i].co = (x, y, z, 1)
        if taper:
            sp.points[i].radius = taper[i]
    sp.use_cyclic_u = closed
    return link(bpy.data.objects.new('c', cu), mat)


def slab(points, depth, mat, y=0.0, bevel=0.03):
    """An extruded, bevelled plate with the outline `points` (x, z)."""
    mesh = bpy.data.meshes.new('p')
    bm = bmesh.new()
    front = [bm.verts.new((x, y - depth / 2, z)) for x, z in points]
    back = [bm.verts.new((x, y + depth / 2, z)) for x, z in points]
    bm.faces.new(front)
    bm.faces.new(back[::-1])
    n = len(points)
    for i in range(n):
        bm.faces.new((front[i], back[i], back[(i + 1) % n], front[(i + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = link(bpy.data.objects.new('p', mesh), mat)
    if bevel:
        mod = obj.modifiers.new('b', 'BEVEL')
        mod.width, mod.segments = bevel, 4
        mod.limit_method = 'ANGLE'
    return obj


def ball(x, z, r, mat, y=0.0, squash=1.0):
    mesh = bpy.data.meshes.new('s')
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=16, radius=r)
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(mesh)
    bm.free()
    obj = link(bpy.data.objects.new('s', mesh), mat)
    obj.location = (x, y, z)
    obj.scale = (1, squash, 1)
    return obj


def jewel(x, z, r, color, y=0.0, sides=8, tall=1.0, glow=0.22):
    """A faceted stone facing the camera: table, crown facets and a girdle."""
    mesh = bpy.data.meshes.new('g')
    bm = bmesh.new()

    def ring(k, depth, turn=0.0):
        return [bm.verts.new((x + math.cos(TAU * (i + turn) / sides) * r * k, y - depth * r,
                              z + math.sin(TAU * (i + turn) / sides) * r * k * tall)) for i in range(sides)]

    girdle, mid, table = ring(1.0, 0.0), ring(0.8, 0.36, 0.5), ring(0.46, 0.56)
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((girdle[i], girdle[j], mid[i]))
        bm.faces.new((girdle[j], mid[j], mid[i]))
        bm.faces.new((mid[i], table[j], table[i]))
        bm.faces.new((mid[i], mid[j], table[j]))
    bm.faces.new(table)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return link(bpy.data.objects.new('g', mesh), rig.gem('j', color, glow))


def rrect(half_w, half_h, r, cz=0.0, steps=10):
    pts = []
    for cx, czz, a0 in ((half_w - r, half_h - r, 0), (-half_w + r, half_h - r, 90),
                        (-half_w + r, -half_h + r, 180), (half_w - r, -half_h + r, 270)):
        for i in range(steps + 1):
            a = math.radians(a0 + 90 * i / steps)
            pts.append((cx + math.cos(a) * r, cz + czz + math.sin(a) * r))
    return pts


def spiral(cx, cz, r0, r1, a0, turns, n=40):
    pts, taper = [], []
    for i in range(n):
        t = i / (n - 1)
        a = a0 + turns * TAU * t
        r = r0 + (r1 - r0) * t
        pts.append((cx + math.cos(a) * r, cz + math.sin(a) * r))
        taper.append(1.0 - 0.6 * t)
    return pts, taper


def bezier(p0, p1, p2, p3, n=24):
    out = []
    for i in range(n):
        t = i / (n - 1)
        u = 1 - t
        out.append(tuple(u ** 3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t ** 3 * d
                         for a, b, c, d in zip(p0, p1, p2, p3)))
    return out


def gold():
    return rig.gold('g', '#FFC53A', 0.2)


def pale():
    return rig.gold('pg', '#FFE59A', 0.14)


def enamel(color='#063A40'):
    return rig.material('e', color, metal=0.0, rough=0.55, coat=0.06)


def save(name, w, h, span, outline=1.6, quality=86):
    """Render w x h pixels showing `span` world units across the longer side."""
    scene = bpy.context.scene
    scene.camera.data.ortho_scale = span
    scene.cycles.samples = 64
    scene.render.resolution_x, scene.render.resolution_y = w, h
    with tempfile.TemporaryDirectory() as tmp:
        scene.render.filepath = os.path.join(tmp, 'r.png')
        bpy.ops.render.render(write_still=True)
        img = Image.open(scene.render.filepath).convert('RGBA')
    if outline:
        grown = img.getchannel('A').filter(ImageFilter.MaxFilter(int(outline * 2) | 1)).filter(
            ImageFilter.GaussianBlur(0.6))
        base = Image.new('RGBA', img.size, (*rig.INK, 0))
        base.putalpha(grown)
        base.alpha_composite(img)
        img = base
    path = os.path.join(rig.ASSETS, 'kit', name + '.webp')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, 'WEBP', quality=quality, method=6)
    print(name, os.path.getsize(path))


# ---------------------------------------------------------------- pieces

def frame():
    """The sheet's gold frame: 256px, 9-slice at 72px. Ornate top corners, plain rails."""
    rig.reset(tilt=0)
    g, p, dark = gold(), pale(), enamel('#04262B')
    # 128 px = 1 unit; rails run past the bottom so the sheet's feet stay straight
    outer = rrect(0.94, 1.3, 0.2, cz=-0.36)
    tube(outer, 0.05, g)
    tube(rrect(0.875, 1.235, 0.15, cz=-0.36), 0.022, dark, y=0.02)
    tube(rrect(0.838, 1.198, 0.12, cz=-0.36), 0.017, p)
    for s in (-1, 1):
        cx, cz = s * 0.78, 0.78
        # a shield behind the stone, then two scrolls running out along the rails
        slab([(cx - 0.19, cz), (cx, cz + 0.19), (cx + 0.19, cz), (cx, cz - 0.19)], 0.08, g, y=-0.04, bevel=0.035)
        slab([(cx - 0.135, cz - 0.135), (cx + 0.135, cz - 0.135), (cx + 0.135, cz + 0.135),
              (cx - 0.135, cz + 0.135)], 0.07, p, y=-0.07, bevel=0.03)
        ball(cx, cz, 0.108, g, y=-0.1, squash=0.6)
        jewel(cx, cz, 0.082, '#FF7A1E', y=-0.17)
        for dx, dz in ((-s, 0), (0, -1)):
            tip = (cx + dx * 0.3, cz + dz * 0.3)
            ball(tip[0] + (0 if dx else s * 0.14), tip[1] + (0.14 if dx else 0), 0.034, p, y=-0.06)
            pts = [(cx + dx * 0.17, cz + dz * 0.17), (cx + dx * 0.36, cz + dz * 0.36)]
            tube(pts, 0.034, g, y=-0.05, closed=False, taper=[1.0, 0.3])
    save('frame', 256, 256, 2.0)


def panel():
    """Thin gold moulding for cards and panels: 128px, 9-slice at 40px."""
    rig.reset(tilt=0)
    g, p = gold(), pale()
    tube(rrect(0.9, 0.9, 0.3), 0.066, g)
    tube(rrect(0.78, 0.78, 0.21), 0.024, p)
    for sx in (-1, 1):
        for sz in (-1, 1):
            cx, cz = sx * 0.73, sz * 0.73
            ball(cx, cz, 0.13, g, y=-0.05, squash=0.6)
            jewel(cx, cz, 0.082, '#58E8FF', y=-0.15, sides=6)
    save('panel', 128, 128, 2.0, outline=1.4)


def medal():
    """The icon medallion: studded gold ring round a deep enamel dish. Centre stays calm."""
    rig.reset(tilt=0)
    g, p = gold(), pale()
    ring = [(math.cos(TAU * i / 96), math.sin(TAU * i / 96)) for i in range(96)]

    def at(r):
        return [(x * r, z * r) for x, z in ring]

    slab(at(0.82), 0.1, enamel('#07393F'), y=0.1, bevel=0.04)
    tube(at(0.83), 0.1, g)
    tube(at(0.715), 0.026, p, y=-0.05)
    for i in range(16):
        a = TAU * (i + 0.5) / 16
        ball(math.cos(a) * 0.83, math.sin(a) * 0.83, 0.036, p, y=-0.11)
    for i, color in enumerate(('#58E8FF', '#FF8A2A', '#58E8FF', '#FF8A2A')):
        a = TAU * i / 4 + TAU / 8
        x, z = math.cos(a) * 0.85, math.sin(a) * 0.85
        ball(x, z, 0.12, g, y=-0.08, squash=0.55)
        jewel(x, z, 0.082, color, y=-0.16, sides=6)
    save('medal', 176, 176, 2.02)


def plaque():
    """Title plate: 320 x 96, stretched between 64px end caps."""
    rig.reset(tilt=0)
    g, p = gold(), pale()

    def shape(half_w, half_h, point, notch):
        return [(-half_w - point, 0), (-half_w, half_h - notch), (-half_w + notch * 1.4, half_h),
                (half_w - notch * 1.4, half_h), (half_w, half_h - notch), (half_w + point, 0),
                (half_w, -half_h + notch), (half_w - notch * 1.4, -half_h), (-half_w + notch * 1.4, -half_h),
                (-half_w, -half_h + notch)]

    # 320 x 96 px over 2.0 units: 160 px a unit, so half height 0.27
    slab(shape(0.74, 0.262, 0.17, 0.085), 0.08, g, y=0.06, bevel=0.028)
    slab(shape(0.72, 0.205, 0.14, 0.06), 0.08, enamel('#0A5B5E'), y=0.0, bevel=0.022)
    tube(shape(0.702, 0.183, 0.118, 0.052), 0.01, p, y=-0.05)
    for s in (-1, 1):
        ball(s * 0.89, 0, 0.078, g, y=-0.03, squash=0.6)
        jewel(s * 0.89, 0, 0.052, '#58E8FF', y=-0.1, sides=6)
    save('plaque', 320, 96, 2.0)


def crest():
    """The winged jewel that crowns a sheet and the top bar: 256 x 96."""
    rig.reset(tilt=0)
    g, p = gold(), pale()
    for s in (-1, 1):
        for k, (lift, reach, r) in enumerate(((0.16, 0.95, 0.058), (-0.01, 0.76, 0.048), (-0.15, 0.55, 0.038))):
            pts = bezier((s * 0.12, -0.02 - k * 0.05), (s * 0.4, lift + 0.1 - k * 0.04),
                         (s * reach * 0.66, -0.16 - k * 0.04), (s * reach, lift))
            tube(pts, r, g if k != 1 else p, y=0.02 * k, closed=False,
                 taper=[1.0 - 0.82 * i / (len(pts) - 1) for i in range(len(pts))])
        ball(s * 0.3, -0.14, 0.05, p, y=-0.05)
    slab([(-0.27, 0), (0, 0.33), (0.27, 0), (0, -0.33)], 0.1, g, y=-0.06, bevel=0.045)
    slab([(-0.18, 0), (0, 0.23), (0.18, 0), (0, -0.23)], 0.08, p, y=-0.11, bevel=0.03)
    jewel(0, 0, 0.15, '#FF7A1E', y=-0.18, tall=1.25)
    save('crest', 256, 96, 2.05)


def gem():
    """A small cut stone for dividers, bar ends and empty states."""
    rig.reset(tilt=0)
    g = gold()
    slab([(-0.9, 0), (0, 0.9), (0.9, 0), (0, -0.9)], 0.16, g, y=0.1, bevel=0.07)
    jewel(0, 0, 0.58, '#4FE3FF', y=-0.1, sides=4, tall=1.0, glow=0.3)
    save('gem', 56, 56, 2.0, outline=1.2)


def close():
    """A ruby dome in a gold collar; the cross is drawn over it in the DOM."""
    rig.reset(tilt=0)
    g = gold()
    ring = [(math.cos(TAU * i / 72) * 0.8, math.sin(TAU * i / 72) * 0.8) for i in range(72)]
    tube(ring, 0.135, g)
    ball(0, 0, 0.74, rig.material('ruby', '#D81E4C', metal=0.35, rough=0.14, coat=0.8, emit='#C01040',
                                  emit_strength=0.18), y=0.12, squash=0.45)
    for i in range(4):
        a = TAU * i / 4
        ball(math.cos(a) * 0.8, math.sin(a) * 0.8, 0.075, pale(), y=-0.13)
    save('close', 112, 112, 2.04)


def wood():
    """Honey-wood planks behind the top bar, dock and sheet headers: 384 x 192, tiles both ways.

    Painted rather than rendered: every wave fits the tile a whole number of times, so it repeats
    without a seam."""
    import numpy as np
    w, h = 384, 192
    rng = np.random.default_rng(11)
    y, x = np.mgrid[0:h, 0:w].astype(float)
    u, v = x / w * TAU, y / h * TAU

    def waves(n, fx, fy, seed):
        r = np.random.default_rng(seed)
        out = np.zeros((h, w))
        for _ in range(n):
            a, b = r.integers(-fx, fx + 1), r.integers(-fy, fy + 1)
            out += np.sin(a * u + b * v + r.random() * TAU) / (1 + abs(a) * 0.6 + abs(b) * 0.04)
        return out / max(1e-6, np.abs(out).max())

    planks = 3
    ph = h // planks
    row = (y // ph).astype(int)
    base = np.array([(176, 104, 48), (190, 116, 54), (166, 96, 44)], float)[row]
    # long grain: lines that run with the plank and wander a little
    wander = waves(14, 4, 3, 3) * 5.0 + waves(10, 2, 1, 5) * 8.0
    grain = np.sin((y + wander + row * 17) / h * TAU * 34)
    fine = waves(60, 6, 70, 9)
    streak = waves(24, 3, 26, 21)
    tone = 1.0 + 0.085 * np.clip(grain, -1, 0.4) + 0.09 * fine + 0.09 * streak + 0.05 * waves(8, 2, 3, 31)
    img = base * tone[..., None]
    # seams: a dark groove with a lit edge under it, and one butt joint a plank
    local = (y % ph)
    img[local < 2] *= 0.48
    img[(local >= 2) & (local < 4)] *= 1.22
    img[local >= ph - 2] *= 0.8
    for i, jx in enumerate((70, 265, 170)):
        sel = (row == i) & (np.abs(x - jx) < 1.5)
        img[sel] *= 0.55
        img[(row == i) & (x >= jx + 1.5) & (x < jx + 3.5)] *= 1.18
    img += rng.normal(0, 2.2, (h, w))[..., None]
    path = os.path.join(rig.ASSETS, 'kit', 'wood.webp')
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), 'RGB').save(path, 'WEBP', quality=78, method=6)
    print('wood', os.path.getsize(path))


PIECES = {f.__name__: f for f in (frame, panel, medal, plaque, crest, gem, close, wood)}

if __name__ == '__main__':
    for name in sys.argv[1:] or PIECES:
        PIECES[name]()
