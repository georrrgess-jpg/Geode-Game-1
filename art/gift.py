"""The seven parcels of the daily gift, and the plank they stand on.

    python art/gift.py [--look] <n>[_closed|_open|_lid] ... | 6_gems | shelf | old


1 linen and rope, 2 green leather with a buckle, 3 a round hat box, 4 teal felt with brass corners and a
pointed lid, 5 a red leather tube, 6 a glass jar in a wooden cradle, 7 a small safe with a wheel.
The three pictures of a day share one camera: _open with _lid over it is the parcel with its string off.
6_gems is the jar's filling as a layer over 6_open, so that the prize does not vanish with the string.
old: gift/box and gift/lid, the names older code draws, cut from day 2.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from PIL import Image, ImageChops, ImageFilter  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import chests as C  # noqa: E402
from chests import brass, felt, hide, iron, polished, silver, vary, walnut  # noqa: E402
from hammers_lib import U, V, ball, box, crystal, cyl, extrude, group, rivet, set_gem, smooth_lathe, torus, tube, worked  # noqa: E402

SIZE = (384, 384)
RUBY, TEAL, BLUE, AMBER = '#E81838', '#17D8BE', '#1E62F0', '#FFA51E'


def gem(color, glow=0.4):
    return rig.gem('g' + color, color, glow=glow)


def warm(at, energy=5, name='inner'):
    """The light inside: modest, so an emptied parcel on the shelf looks merely open."""
    d = bpy.data.lights.new(name, 'POINT')
    d.energy, d.color, d.shadow_soft_size = energy, (1.0, 0.72, 0.34), 0.25
    o = L.link(bpy.data.objects.new(name, d))
    o.location = V(*at)


def bed(rx, ry=None):
    return C.pool(rx, ry or rx, '#FFD878', '#E07A14', '#5A1E06', 1.0)


def stitches(mat, pts, step=4.2, r=0.62):
    """Stitches along a run of straight lines."""
    for a, b in zip(pts, pts[1:]):
        a, b = Vector(a), Vector(b)
        n = max(1, int((b - a).length / step))
        for i in range(n):
            p, q = a.lerp(b, (i + 0.2) / n), a.lerp(b, (i + 0.75) / n)
            tube([tuple(p), tuple(q)], r, mat)


def rope(points, r, mats, closed=False, turns=0.5):
    """Three strands wound round each other. points in units."""
    pts = [Vector(p) for p in points]
    if closed:
        pts.append(pts[0])
    dense = []
    for a, b in zip(pts, pts[1:]):
        n = max(1, int((b - a).length / (r * 0.9)))
        dense += [a.lerp(b, i / n) for i in range(n)]
    dense.append(pts[-1])
    walked = 0.0
    strands = [[], [], []]
    for i, p in enumerate(dense):
        q = dense[min(i + 1, len(dense) - 1)] - dense[max(i - 1, 0)]
        q.normalize()
        side = q.cross(Vector((0.13, 0.31, 0.94)))
        side.normalize()
        other = q.cross(side)
        if i:
            walked += (p - dense[i - 1]).length
        for k in range(3):
            a = walked / r * turns + math.tau * k / 3
            strands[k].append(tuple(p + (side * math.cos(a) + other * math.sin(a)) * r * 0.55))
    for s, m in zip(strands, mats * 3):
        tube(s, r * 0.62, m, res=2)


def hemp():
    return [worked('#6E4218', '#C48A3C', '#E8B866', rough=0.7, coat=0.05, relief='fine', strength=0.3, wear=0)]


# ---------------------------------------------------------------- 1: linen and rope
def bundle(mat, prof, r, n=180, folds=17, start=20.0, amp=0.10):
    bm = bmesh.new()
    rings = []
    for q, z in prof:
        f = min(1.0, max(0.0, (z - start) / 16))
        ring = []
        for i in range(n):
            a = math.tau * i / n
            soft = (abs(math.cos(a)) ** 5 + abs(math.sin(a)) ** 5) ** (-1 / 5) if z < start + 12 else 1.0
            sq = 1 + (soft - 1) * 0.8 * (1 - f)
            w = 1 + amp * f * math.sin(folds * a + 1.6 * math.sin(3 * a)) + 0.012 * math.sin(5 * a + z * 0.3)
            ring.append(bm.verts.new(V(r * q * w * sq * math.cos(a), r * q * w * sq * math.sin(a), z)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    o = L.mesh_obj('bundle', bm, mat, True)
    m = o.modifiers.new('s', 'SOLIDIFY')
    m.thickness, m.offset = 0.9 * U, -1
    return o


def linen():
    return worked('#A8875C', '#E8D2A6', '#FFF0CC', edge='#FFF8E4', rough=0.85, coat=0, relief='fine', strength=0.35, wear=0.3, dirt=0.55, soot='#5A3416')


BELLY = [(0.05, 0), (0.75, 0.2), (0.96, 3), (1.0, 12), (0.99, 24), (0.93, 32)]


def belly_rope(hem):
    ring = [(math.cos(math.tau * i / 48), math.sin(math.tau * i / 48)) for i in range(48)]
    for z in (15.5, 20):
        pts = []
        for x, y in ring:
            s = (abs(x) ** 5 + abs(y) ** 5) ** (-1 / 5)
            k = 30.6 * (1 + (s - 1) * 0.8) + 0.9
            pts.append((x * k, y * k, z))
        rope(pts, 2.5, hem, True)


def day1(part):
    cloth, hem = linen(), hemp()
    if part != 'lid':
        prof = BELLY
        if part == 'open':
            # the cloth folded down over itself round an open mouth, no wider than the shut sack: the lid covers it all
            prof = BELLY[:4] + [(0.98, 23), (0.93, 28), (0.94, 33), (0.97, 33.6), (1.0, 31), (1.0, 26.5), (1.01, 31), (0.975, 34.6), (0.91, 35.4), (0.84, 32), (0.82, 26), (0.81, 18)]
        bundle(cloth, prof, 30, start=24, amp=0.045, folds=13)
        if part == 'open':
            cyl(25, 2, bed(28), at=(0, 0, 24))
            warm((0, 0, 37), 4)
        belly_rope(hem)
    else:
        # all the cloth above the rope lifts off; the rope itself only hides the lower edge, so the seam lies under it
        bundle(cloth, [(0.98, 17), *BELLY[4:]], 30, start=24, amp=0.045, folds=13)
        for o in L.collect(lambda: belly_rope(hem)):
            o.is_holdout = True
    if part != 'open':
        # the gathered top: shoulders, neck, ruffle
        prof = [(1.0, 30.5), (0.97, 35), (0.84, 41), (0.56, 46), (0.33, 49), (0.29, 51.5), (0.36, 54.5), (0.58, 60), (0.74, 66), (0.66, 65.4), (0.5, 60), (0.24, 54), (0.05, 53)]
        bundle(cloth, prof, 30, start=33, amp=0.12)
    if part == 'closed':
        pts = [(10.4 * math.cos(math.tau * i / 28), 10.4 * math.sin(math.tau * i / 28), 50.4) for i in range(28)]
        rope(pts, 2.5, hem, True)
        rope([(p[0] * 1.04, p[1] * 1.04, 53.0) for p in pts], 2.0, hem, True)
        # a bow of two loops, two ends, and the seal
        for s in (-1, 1):
            loop = [(s * (17 + 15 * math.cos(a)), -20 - 3 * math.sin(a), 52 + 9 * math.sin(a) * (0.5 + 0.5 * abs(math.cos(a / 2))) - 2) for a in [math.tau * i / 22 for i in range(22)]]
            rope(loop, 2.5, hem, True)
            rope([(s * 2, -16, 49), (s * 9, -23, 43), (s * 12, -30, 36), (s * 14, -33.5, 27)], 2.0, hem)
        seal(gem(RUBY), (0, -21, 50), 7)


def seal(stone, at, r, rot=(0, 0, 0)):
    """A gem on a brass seal: the same on every parcel."""
    m, s = brass(), polished()
    def make():
        n = 12
        extrude([(r * 1.5 * (1 if i % 2 else 0.9) * math.cos(math.tau * i / (2 * n)), r * 1.5 * (1 if i % 2 else 0.9) * math.sin(math.tau * i / (2 * n)))
                 for i in range(2 * n)], 3, m, bevel=0.9)
        set_gem(r * 0.9, r * 0.9, stone, s, at=(0, -1.8, 0), sides=10)
    return group(L.collect(make), at, rot)


# ---------------------------------------------------------------- 2: green leather with a buckle
def green():
    return hide('#063A22', '#12874C', '#28AE68', '#8CF0B4')


def day2(part):
    lea, m, s = green(), brass(), polished()
    dark = hide('#2A1208', '#6E3616', '#935022', '#D8924A')
    thread = rig.material('thread', '#FFE9B4', rough=0.6)
    w, d, h = 78, 54, 34
    if part != 'lid':
        for k in (-1, 1):
            box(w, 5, h, lea, at=(0, k * (d / 2 - 2.5), h / 2 + 2), bevel=2.2)
            box(5, d - 3, h, lea, at=(k * (w / 2 - 2.5), 0, h / 2 + 2), bevel=2.2)
        box(w - 6, d - 6, 3, bed(46, 32) if part == 'open' else lea, at=(0, 0, h - 9), bevel=0.4)
        inner = felt('#5A2A10', '#B8702E', '#D8924A')
        if part == 'open':
            for k in (-1, 1):
                box(w - 9, 1.6, h - 3, inner, at=(0, k * (d / 2 - 5.4), h / 2 + 1.6), bevel=0.4)
                box(1.6, d - 9, h - 3, inner, at=(k * (w / 2 - 5.4), 0, h / 2 + 1.6), bevel=0.4)
            warm((0, 0, h + 3), 4)
        y = -d / 2 - 0.5
        stitches(thread, [(-w / 2 + 4, y, h - 3), (-w / 2 + 4, y, 6), (w / 2 - 4, y, 6), (w / 2 - 4, y, h - 3)])
        for k in (-1, 1):
            for q in (-1, 1):
                ball(6.2, m, at=(k * (w / 2 - 3.4), q * (d / 2 - 3.4), 5), scale=(1, 1, 0.9))
        for x in (-22, 22):  # straps up the front
            box(9, 2.6, h - 1, dark, at=(x, y - 0.6, h / 2 + 2), bevel=1)
            if part == 'open':
                for z in (12, 19, 26):
                    rivet(s, (x, y - 2, z), 0.9)
    if part != 'open':
        z0 = h + 1
        # a domed lid
        box(w + 5, d + 5, 15, lea, at=(0, 0, z0 + 7.5), bevel=6, taper=(0.93, 0.9))
        y = -d / 2 - 2.6
        stitches(thread, [(-w / 2 - 0.4, y - 0.3, z0 + 2.6), (w / 2 + 0.4, y - 0.3, z0 + 2.6)])
        for k in (-1, 1):
            for q in (-1, 1):
                ball(6.4, m, at=(k * (w / 2 - 2.4), q * (d / 2 - 2.4), z0 + 9), scale=(1, 1, 0.95))
        for x in (-22, 22):
            strap = [(d / 2 + 3, z0 + 3), (d / 2 - 1, z0 + 13.4), (d / 2 - 8, z0 + 16.2), (-d / 2 + 8, z0 + 16.2), (-d / 2 + 1, z0 + 13.4), (-d / 2 - 3.6, z0 + 3)]
            ribbon(strap, 9, 2.4, dark, x)
        # carrying handle
        tube([(-12, 0, z0 + 15), (-10, 0, z0 + 21), (0, 0, z0 + 23.4), (10, 0, z0 + 21), (12, 0, z0 + 15)], 2.5, dark, radii=[0.8, 1, 1.25, 1, 0.8])
        for x in (-12, 12):
            torus(3.2, 1.2, s, at=(x, 0, z0 + 15.8), rot=(90, 0, 0))
    if part == 'closed':
        y = -d / 2 - 3.8
        for x in (-22, 22):  # the straps come down and are buckled
            box(8.4, 2.4, 25, dark, at=(x, y, h - 9), bevel=1)
            box(13, 2.6, 2.6, s, at=(x, y - 1.6, h - 5), bevel=0.9)
            box(13, 2.6, 2.6, s, at=(x, y - 1.6, h - 16), bevel=0.9)
            for q in (-1, 1):
                box(2.6, 2.6, 13.6, s, at=(x + q * 5.4, y - 1.6, h - 10.5), bevel=0.9)
            box(1.8, 2, 9, m, at=(x, y - 2.8, h - 9.5), bevel=0.6)
        seal(gem(TEAL), (0, y + 1.4, h - 7), 8)


def ribbon(path, width, thick, mat, x):
    """A strap of leather lying along a path in the YZ plane."""
    bm = bmesh.new()
    pts = [Vector((0, y, z)) for y, z in path]
    dense = []
    ext = [pts[0], *pts, pts[-1]]
    for a, b, c, d in zip(ext, ext[1:], ext[2:], ext[3:]):
        for i in range(6):
            t = i / 6
            dense.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    dense.append(pts[-1])
    rows = []
    for i, p in enumerate(dense):
        t = dense[min(i + 1, len(dense) - 1)] - dense[max(0, i - 1)]
        t.normalize()
        n = Vector((0, t.z, -t.y))
        if n.z < 0 and abs(n.z) > 0.3:
            n = -n
        rows.append([bm.verts.new(Vector((sx * width / 2, *(p + n * o)[1:])) * U) for sx, o in ((-1, 0), (1, 0), (1, thick), (-1, thick))])
    for a, b in zip(rows, rows[1:]):
        for k in range(4):
            bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
    bm.faces.new(rows[0][::-1])
    bm.faces.new(rows[-1])
    o = L.mesh_obj('ribbon', bm, mat, True, 0.7)
    o.location = V(x, 0, 0)
    return o


# ---------------------------------------------------------------- 3: a round hat box in walnut veneer
def staves(mats, r, z0, h, n=20, thick=4, skip=0.6):
    """Veneer in upright strips, light and dark in turn."""
    for i in range(n):
        a0, a1 = math.tau * i / n + math.radians(skip), math.tau * (i + 1) / n - math.radians(skip)
        bm = bmesh.new()
        rows = []
        for k in range(5):
            a = a0 + (a1 - a0) * k / 4
            rows.append([bm.verts.new(V(rr * math.cos(a), rr * math.sin(a), z)) for rr, z in ((r, z0), (r, z0 + h), (r - thick, z0 + h), (r - thick, z0))])
        for a, b in zip(rows, rows[1:]):
            for k in range(4):
                bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
        bm.faces.new(rows[0][::-1])
        bm.faces.new(rows[-1])
        vary(L.mesh_obj('stave', bm, mats[i % len(mats)], True, 0.5), 200 + i)


def day3(part):
    m, s = brass(), polished()
    woods = [walnut(1.0, 'z'), walnut(1.35, 'z')]
    silk = worked('#5C0A14', '#C01E34', '#E8485C', edge='#FF9AA4', rough=0.35, coat=0.4, wear=0.3, strength=0.05)
    r, h = 41, 36
    if part != 'lid':
        cyl(r - 1, 3, walnut(0.7), at=(0, 0, 2.5))
        staves(woods, r, 3, h)
        C.hoop([(r - 1, 1), (r + 2, 1), (r + 2.4, 4), (r + 1.4, 7), (r - 1, 7)], m)
        C.hoop([(r - 4.6, h), (r + 0.8, h), (r + 0.8, h + 3.4), (r - 4.6, h + 3.4)], m)
        if part == 'open':
            C.hoop([(r - 5.6, 6), (r - 4, 6), (r - 4, h + 2.6), (r - 5.6, h + 2.6)], felt())
            cyl(r - 5, 2, bed(38), at=(0, 0, h - 14))
            warm((0, 0, h + 4), 5)
    if part != 'open':
        z = h + 1.6
        C.hoop([(r + 0.4, z), (r + 4, z), (r + 4.4, z + 6), (r + 3.6, z + 11), (r - 2, z + 12), (r - 2, z)], woods[0])
        C.hoop([(r + 2.6, z - 0.4), (r + 5.2, z - 0.4), (r + 5.2, z + 3), (r + 2.6, z + 3)], m)
        torus(r + 2.4, 1.5, m, at=(0, 0, z + 11.6))
        # the top: a star of veneer wedges
        n = 16
        for i in range(n):
            bm = bmesh.new()
            a0, a1 = math.tau * i / n, math.tau * (i + 1) / n
            vs = [(0, 0)] + [((r + 1) * math.cos(a0 + (a1 - a0) * k / 4), (r + 1) * math.sin(a0 + (a1 - a0) * k / 4)) for k in range(5)]
            top = [bm.verts.new(V(x, y, z + 11 + 5.5 * (1 - math.hypot(x, y) / (r + 1)))) for x, y in vs]
            low = [bm.verts.new(V(x, y, z + 6)) for x, y in vs]
            bm.faces.new(top)
            bm.faces.new(low[::-1])
            for k in range(6):
                bm.faces.new((top[k], low[k], low[(k + 1) % 6], top[(k + 1) % 6]))
            o = L.mesh_obj('wedge', bm, [walnut(0.85, 'x'), walnut(1.35, 'x')][i % 2], True, 0.4)
            vary(o, 300 + i)
        smooth_lathe([(9, z + 14.6), (9.4, z + 16), (6, z + 17.6), (3.4, z + 19.6), (4.4, z + 21.6), (0.1, z + 22)], m)
        big = ball(7, gem(AMBER, 0.35), at=(0, 0, z + 26), detail=2)
        for p in big.data.polygons:
            p.use_smooth = False
        torus(5.6, 1.1, s, at=(0, 0, z + 22.4))
    if part == 'closed':
        # a silk band tied round it, with a rosette
        C.hoop([(r + 0.2, 14), (r + 1.8, 14.4), (r + 2.0, 19), (r + 1.8, 23.6), (r + 0.2, 24)], silk)
        x, y = 0, -r - 3
        for i in range(12):
            a = math.tau * i / 12
            extrude([(-4.4, 0), (-3.2, 11.5), (0, 13), (3.2, 11.5), (4.4, 0)], 1.8, silk, at=(x, y - (i % 2) * 1.0, 19), rot=(0, math.degrees(a), 0), bevel=0.7)
        for q in (-1, 1):
            extrude([(-4, 0), (4, 0), (5, -15.5), (0, -12.5), (-5, -15.5)], 1.6, silk, at=(x + q * 5, y + 0.6, 17), rot=(0, -q * 16, 0), bevel=0.5)
        seal(gem(AMBER), (x, y - 2.4, 19), 5.4)


# ---------------------------------------------------------------- 4: teal felt with brass corners and a pointed lid
def day4(part):
    f, m, s = felt(), brass(), polished()
    thread = rig.material('thread', '#BFF4EA', rough=0.6)
    w, h = 58, 44
    if part != 'lid':
        for k in (-1, 1):
            box(w, 5, h, f, at=(0, k * (w / 2 - 2.5), h / 2 + 5), bevel=2)
            box(5, w - 4, h, f, at=(k * (w / 2 - 2.5), 0, h / 2 + 5), bevel=2)
        y = -w / 2 - 0.6
        b = w / 2 - 8
        for turn in (0, -90):  # stitched all round, a brass flower on the side towards us
            o = L.collect(lambda: stitches(thread, [(-b, y, 14), (b, y, 14), (b, y, h - 1), (-b, y, h - 1), (-b, y, 14)]))
            group(o, rot=(0, 0, turn))
        for i in range(4):
            a = math.radians(45 + 90 * i)
            ball(4.6, m, at=(5 * math.cos(a), y, 24 + 5 * math.sin(a)), scale=(1, 0.35, 1), detail=4)
        set_gem(3.4, 3.4, gem(BLUE), s, at=(0, y - 1.4, 24), claws=0)
        for k in (-1, 1):
            for q in (-1, 1):
                cx, cy = k * (w / 2 - 1), q * (w / 2 - 1)
                box(7, 7, h - 1, m, at=(cx, cy, h / 2 + 4), bevel=2.4)
                ball(3, s, at=(cx, cy, h + 6), scale=(1, 1, 0.6), detail=3)
                smooth_lathe([(0.1, 0), (4.4, 0.4), (5.8, 3), (4.6, 6)], s, at=(cx, cy, 0), sides=36)
                for z in (12, 26, 40):
                    rivet(s, (cx, cy - 3.6, z), 1.4)
        box(w - 2, w + 3, 5, m, at=(0, 0, 7.4), bevel=1.6)
        box(w + 3, w - 2, 5, m, at=(0, 0, 7.4), bevel=1.6)
        if part == 'open':
            for k in (-1, 1):
                box(w - 2, 5.6, 4, m, at=(0, k * (w / 2 - 2.6), h + 4), bevel=1.3)
                box(5.6, w - 2, 4, m, at=(k * (w / 2 - 2.6), 0, h + 4), bevel=1.3)
                red = worked('#4A0A14', '#A01C30', '#C83A4C', rough=0.9, coat=0, wear=0, relief='fine', strength=0.15)
                box(w - 9, 1.4, h - 4, red, at=(0, k * (w / 2 - 5.4), h / 2 + 5), bevel=0.3)
                box(1.4, w - 9, h - 4, red, at=(k * (w / 2 - 5.4), 0, h / 2 + 5), bevel=0.3)
            box(w - 8, w - 8, 2, bed(34), at=(0, 0, h - 11), bevel=0.3)
            warm((0, 0, h + 5), 4)
    if part != 'open':
        z = h + 6
        box(w + 6, w + 6, 7, m, at=(0, 0, z + 3), bevel=2.2)
        # the pointed roof, felt between four brass ribs
        a, b, top = w / 2 + 1, 4.5, 27
        bm = bmesh.new()
        n = 8
        rows = []
        for j in range(n + 1):
            t = j / n
            k = a + (b - a) * (t ** 0.72)
            rows.append([bm.verts.new(V(x * k, y * k, z + 6 + top * t)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        for p, q in zip(rows, rows[1:]):
            for i in range(4):
                bm.faces.new((p[i], p[(i + 1) % 4], q[(i + 1) % 4], q[i]))
        L.mesh_obj('roof', bm, f, True, 0.3)
        for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            tube([(x * (a + (b - a) * ((j / 8) ** 0.72)), y * (a + (b - a) * ((j / 8) ** 0.72)), z + 6 + top * j / 8) for j in range(9)], 2.0, m)
        smooth_lathe([(6.4, z + 32), (7.4, z + 34), (4.6, z + 36.4), (3.4, z + 38.4), (0.1, z + 39)], s)
        # finial: a pointed stone in a claw
        crystal(13, 6.2, gem(BLUE), at=(0, 0, z + 37), tip=0.5)
        torus(5.4, 1.2, s, at=(0, 0, z + 38))
        for i in range(5):
            rivet(s, (-24 + 12 * i, -w / 2 - 3.2, z + 3), 1.5)
    if part == 'closed':
        # a brass hasp holds it shut
        y = -w / 2 - 3.6
        extrude([(-8, 8), (8, 8), (8, -4), (0, -11), (-8, -4)], 3, s, at=(0, y, h + 2), bevel=1.2)
        seal(gem(BLUE), (0, y - 1.4, h + 1.5), 6)


# ---------------------------------------------------------------- 5: a red leather tube
def day5(part):
    """It lies on two walnut rests, its mouth towards us: standing, it looks like a tankard."""
    lea, m, s = hide('#4A0A10', '#B01E2C', '#D23C48', '#FF9A8C'), brass(), polished()
    dark = hide('#2A1208', '#6E3616', '#935022', '#D8924A')
    thread = rig.material('thread', '#FFE9B4', rough=0.6)
    r, h = 17, 84
    front = -math.pi / 2  # before it is laid down, this side of the tube ends up facing us

    def standing():
        if part != 'lid':
            C.hoop([(r - 4, 4), (r, 4), (r, h), (r - 4, h)], lea, steps=1)
            cyl(r - 1, 3, lea, at=(0, 0, 5))
            smooth_lathe([(0.1, -9), (6, -8.6), (7, -6.4), (14, -4.4), (r + 1, 0), (r + 3, 4), (r + 2.6, 13), (r + 3.2, 14.6)], m)
            torus(r + 2.4, 1.6, s, at=(0, 0, 15))
            torus(r + 2.4, 1.2, s, at=(0, 0, 4.6))
            torus(r + 0.6, 1.8, m, at=(0, 0, h - 1.4))
            torus(r - 1.6, 2.0, s, at=(0, 0, h + 0.4))
            for z in (25, 60):
                C.hoop([(r - 0.2, z - 4), (r + 1.6, z - 4), (r + 1.6, z + 4), (r - 0.2, z + 4)], dark, steps=1)
                for k in (-1, 1):
                    torus(r + 1.2, 0.55, thread, at=(0, 0, z + k * 2.8))
            for a in (-0.72, 0.62):  # two rows of stitches along the leather
                c, d = math.cos(front + a), math.sin(front + a)
                stitches(thread, [((r + 0.3) * c, (r + 0.3) * d, 31), ((r + 0.3) * c, (r + 0.3) * d, 54.5)])
            # the maker's mark
            extrude([(0, 10), (3, 3.4), (8, 0), (3, -3.4), (0, -10), (-3, -3.4), (-8, 0), (-3, 3.4)], 2, m, at=(0, -r - 0.6, 42.5), bevel=0.8)
            set_gem(3.4, 3.4, gem(TEAL), s, at=(0, -r - 2.2, 42.5), claws=0)
            if part == 'open':
                C.hoop([(r - 5.2, 50), (r - 3.8, 50), (r - 3.8, h - 1), (r - 5.2, h - 1)], felt(), steps=1)
                cyl(r - 4, 2, bed(15), at=(0, 0, h - 6.5))
                warm((0, 0, h - 4), 1.6)
        if part != 'open':
            z = h - 4
            C.hoop([(r - 1, z), (r + 3.6, z), (r + 3.6, z + 13), (r - 1, z + 13)], lea, steps=1)
            torus(r + 3.2, 1.7, m, at=(0, 0, z + 1.2))
            smooth_lathe([(r + 4.4, z + 12), (r + 4.8, z + 14.4), (r + 3, z + 17), (r - 4, z + 19.6), (r - 7, z + 19.2), (9, z + 20), (0.1, z + 20)], m)
            torus(r + 4, 1.3, s, at=(0, 0, z + 12.6))
            torus(r - 5, 1.2, s, at=(0, 0, z + 20))
            for i in range(12):
                a = math.tau * i / 12
                rivet(s, ((r + 3.8) * math.cos(a), (r + 3.8) * math.sin(a), z + 7), 1.6)
                if i % 2:
                    rivet(s, ((r - 9) * math.cos(a), (r - 9) * math.sin(a), z + 20), 1.3)
            set_gem(7, 7, gem(RUBY), s, at=(0, 0, z + 21), rot=(-90, 0, 0), sides=10)
        if part == 'closed':  # a strap over the lid, held by the seal
            box(10, 2.8, 30, dark, at=(0, -r - 5, h - 9), bevel=1)
            seal(gem(RUBY), (0, -r - 6.4, h - 14), 6.4)
    lying = group(L.collect(standing), rot=(0, 90, 0))
    lying.location = V(-45, 0, 27)
    if part != 'lid':
        w = walnut(1.0, 'y')
        for x in (-19, 19):
            pts = [(-25, 0), (25, 0), (24, 5), (21, 9), (19, 15)] + [(18.4 * math.cos(a), 27 + 19 * math.sin(a)) for a in [math.radians(-38 - 104 * i / 10) for i in range(11)]] + [(-19, 15), (-21, 9), (-24, 5)]
            extrude(pts, 7, w, at=(x, 0, 0), rot=(0, 0, 90), bevel=1.4)
            for k in (-1, 1):
                ball(2.2, s, at=(x + 3.7, k * 18, 6))
        for y in (-15, 15):
            cyl(2.6, 40, walnut(1.2, 'z'), at=(0, y, 5), rot=(0, 90, 0), bevel=0.8)


# ---------------------------------------------------------------- 6: a glass jar in a wooden cradle
def glass():
    """Clear in the middle, bright at the rim: it must read without anything behind it."""
    m = bpy.data.materials.new('glass')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    out = n['Material Output']
    see = n.new('ShaderNodeBsdfTransparent')
    see.inputs['Color'].default_value = rig.linear('#F2FFFC')
    sheen = n['Principled BSDF']
    sheen.inputs['Base Color'].default_value = rig.linear('#BFF4EA')
    sheen.inputs['Roughness'].default_value = 0.03
    sheen.inputs['Coat Weight'].default_value = 1
    sheen.inputs['Emission Color'].default_value = rig.linear('#9FEEE0')
    sheen.inputs['Emission Strength'].default_value = 0.12
    lw = n.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.36
    fac = L._ramp(n, l, lw.outputs['Facing'], (0.0, 0.03), (0.95, 0.9), (0.5, 0.10))
    mix = n.new('ShaderNodeMixShader')
    l.new(fac, mix.inputs[0])
    l.new(see.outputs[0], mix.inputs[1])
    l.new(sheen.outputs[0], mix.inputs[2])
    l.new(mix.outputs[0], out.inputs['Surface'])
    return m


def day6(part):
    m, s, g = brass(), polished(), glass()
    if part != 'lid':
        w1, w2 = walnut(1.0, 'x'), walnut(1.2, 'z')
        # cradle: two crossed trestles and a ring
        C.hoop([(24, 9), (31, 9), (32.4, 12), (31, 16), (25.6, 16), (24, 13)], w1)
        torus(31.4, 1.3, m, at=(0, 0, 12.4))
        for i in range(4):
            a = math.radians(45 + 90 * i)
            c, d = math.cos(a), math.sin(a)
            leg = tube([(30 * c, 30 * d, 26), (32.5 * c, 32.5 * d, 17), (31 * c, 31 * d, 9), (36 * c, 36 * d, 2.6)], 4.2, w2, radii=[0.7, 1.05, 0.95, 1.1])
            ball(4.8, m, at=(36 * c, 36 * d, 2.8), scale=(1.1, 1.1, 0.62))
            ball(3.4, m, at=(29.6 * c, 29.6 * d, 27.4))
        # the jar
        smooth_lathe([(0.1, 9.5), (14, 10), (25, 15), (31, 26), (32, 37), (28, 48), (19, 56.5), (16.6, 61), (17, 64), (18.4, 66), (18.2, 68), (16, 68.4), (15.4, 65), (15.4, 60),
                      (18, 55.6), (26.6, 47), (30.6, 37), (29.6, 26.4), (24, 16.4), (13.6, 11.6), (0.1, 11.2)], g, sides=96)
        torus(17.6, 1.4, m, at=(0, 0, 59.6))
        if part in ('closed', 'full'):
            r = L.seeded(4)
            cols = [gem(c, 0.6) for c in (TEAL, RUBY, AMBER, BLUE)]
            for i, (x, y, z) in enumerate(((-13, -10, 19), (3, -16, 19), (15, -5, 20), (-2, 2, 19), (-16, 4, 21), (10, 10, 20), (-7, -12, 30), (9, -11, 31), (0, -2, 32), (-13, 3, 32), (13, 5, 32),
                                           (-3, -9, 41), (7, 1, 42), (-8, 4, 42))):
                C.big_gem(cols[(i * 3 + i // 4) % 4], 8.2, (x, y, z), (r.uniform(-60, 60), r.uniform(-60, 60), r.uniform(0, 90)))
            warm((0, -10, 48), 5)
        else:
            cyl(24, 1.6, bed(25), at=(0, 0, 15.4), sides=64)
            warm((0, 0, 30), 1.6)
    if part not in ('open', 'full'):
        cork = worked('#7A4A20', '#C98E50', '#E8B878', rough=0.8, coat=0, relief='pebble', strength=0.5, wear=0.2)
        cyl(15, 9, cork, at=(0, 0, 65), bevel=1)
        smooth_lathe([(18.6, 69), (20.4, 70.4), (20.2, 74), (17, 77), (9, 79.6), (5, 81), (4.4, 83), (0.1, 83.4)], m)
        torus(20, 1.2, s, at=(0, 0, 70.6))
        b = ball(6.6, gem(TEAL), at=(0, 0, 87.4), detail=2)
        for p in b.data.polygons:
            p.use_smooth = False
        torus(5.2, 1.2, s, at=(0, 0, 83.6))
        cap = worked('#5C0A14', '#C01E34', '#E8485C', rough=0.6, coat=0.1, wear=0.2, strength=0.05)
        if part == 'closed':
            # a cloth cap over the cork, tied down
            bundle(cap, [(0.1, 78), (0.55, 77.4), (0.98, 74), (1.03, 68), (0.95, 63), (1.1, 58.5), (1.32, 54.5), (1.24, 55)], 20, start=-20, amp=0.06, folds=15)
            hem = hemp()
            rope([(20 * math.cos(math.tau * i / 30), 20 * math.sin(math.tau * i / 30), 63) for i in range(30)], 1.9, hem, True)
            seal(gem(TEAL), (3, -23, 62), 5.6, (0, 0, 7))
        else:
            bundle(cap, [(0.1, 78), (0.55, 77.4), (0.98, 74), (1.03, 68), (0.95, 63), (1.1, 58.5), (1.32, 54.5), (1.24, 55)], 20, start=-20, amp=0.06, folds=15)


# ---------------------------------------------------------------- 7: the safe
def day7(part):
    steel = worked('#1D3258', '#254475', '#2A4C80', edge='#BFD8F8', metal=0.45, rough=0.3, relief='fine', strength=0.06, coat=0.6)
    m, s, w = brass(), polished(), silver()
    sx, sy, h = 74, 56, 74
    z0 = 6
    if part != 'lid':
        t = 7
        box(sx, sy, t, steel, at=(0, 0, z0 + t / 2), bevel=2.4)
        box(sx, sy, t, steel, at=(0, 0, z0 + h - t / 2), bevel=2.4)
        for k in (-1, 1):
            box(t, sy, h - 2, steel, at=(k * (sx / 2 - t / 2), 0, z0 + h / 2), bevel=2.4)
            for q in (-1, 1):
                smooth_lathe([(0.1, 0), (6, 0.4), (7.4, 3.4), (5.8, 7)], m, at=(k * (sx / 2 - 6), q * (sy / 2 - 6), 0), sides=36)
                for z in (z0 + 3, z0 + h - 3):
                    ball(6.6, m, at=(k * (sx / 2 - 2.6), q * (sy / 2 - 2.6), z), scale=(1, 1, 0.95))
        box(sx - 4, 5, h - 4, steel, at=(0, sy / 2 - 3, z0 + h / 2), bevel=1)
        # brass frame round the door
        for z in (z0 + 4, z0 + h - 4):
            box(sx - 12, 4, 5, m, at=(0, -sy / 2, z), bevel=1.4)
        for k in (-1, 1):
            box(5, 4, h - 6, m, at=(k * (sx / 2 - 4.6), -sy / 2, z0 + h / 2), bevel=1.4)
            for z in (16, 34, 52, 70):
                rivet(s, (k * (sx / 2 - 4.6), -sy / 2 - 2.2, z), 1.5)
        # a crest and a handle on the roof
        tube([(-13, -6, z0 + h - 1), (-11, -6, z0 + h + 6), (0, -6, z0 + h + 8), (11, -6, z0 + h + 6), (13, -6, z0 + h - 1)], 2.6, m)
        for k in (-13, 13):
            cyl(4.4, 2, s, at=(k, -6, z0 + h + 0.6))
        if part == 'open':
            velvet = worked('#5C0A14', '#B01C30', '#D23C4C', rough=0.9, coat=0, wear=0, relief='fine', strength=0.15)
            box(sx - 13, 1.4, h - 14, velvet, at=(0, sy / 2 - 6.4, z0 + h / 2), bevel=0.3)
            for k in (-1, 1):
                box(1.4, sy - 8, h - 14, velvet, at=(k * (sx / 2 - 7.8), -1, z0 + h / 2), bevel=0.3)
            box(sx - 14, sy - 10, 1.6, velvet, at=(0, -1, z0 + 7.6), bevel=0.3)
            box(sx - 15, sy - 16, 3, walnut(1.1), at=(0, 3, z0 + 36), bevel=0.8)
            box(sx - 15, 1.6, 4, m, at=(0, 3 - (sy - 16) / 2, z0 + 36), bevel=0.5)
            warm((0, -8, z0 + 58), 3)
            warm((0, -12, z0 + 26), 3)
            for k in (-1, 1):  # hinges stay
                cyl(2.6, 11, s, at=(-sx / 2 + 4.6, -sy / 2 - 3.4, z0 + h / 2 + k * 21), bevel=0.8)
    if part != 'open':
        y = -sy / 2 - 1.5
        dw, dh = sx - 15, h - 14
        zc = z0 + h / 2
        box(dw, 7, dh, steel, at=(0, y, zc), bevel=2.6)
        for z in (-1, 1):
            tube([(-dw / 2 + 5, y - 3.8, zc + z * (dh / 2 - 5)), (dw / 2 - 5, y - 3.8, zc + z * (dh / 2 - 5))], 1.1, m)
            tube([(z * (dw / 2 - 5), y - 3.8, zc - dh / 2 + 5), (z * (dw / 2 - 5), y - 3.8, zc + dh / 2 - 5)], 1.1, m)
            for q in (-1, 1):
                rivet(s, (z * (dw / 2 - 5), y - 4, zc + q * (dh / 2 - 5)), 2.4)
        # the dial and the wheel
        cyl(22, 3, m, at=(0, y - 4, zc), rot=(90, 0, 0), bevel=1)
        cyl(19.4, 1.4, worked('#0E0805', '#2A1710', '#3C2418', rough=0.4, coat=0.6, strength=0.03), at=(0, y - 5.6, zc), rot=(90, 0, 0), bevel=0.4)
        for i in range(24):
            a = math.tau * i / 24
            box(0.8, 0.8, 3.2 if i % 6 == 0 else 1.8, s, at=(17.2 * math.sin(a), y - 6.4, zc + 17.2 * math.cos(a)), rot=(0, math.degrees(a), 0), bevel=0.1)
        torus(13, 2.2, s, at=(0, y - 12, zc), rot=(90, 0, 0))
        cyl(3, 9, m, at=(0, y - 9, zc), rot=(90, 0, 0), bevel=0.6)
        for i in range(5):
            a = math.tau * i / 5 + 0.3
            tube([(0, y - 12, zc), (17 * math.sin(a), y - 12, zc + 17 * math.cos(a))], 1.4, s)
            ball(3.1, m, at=(18 * math.sin(a), y - 12, zc + 18 * math.cos(a)), detail=4)
        set_gem(4.0, 4.0, gem(RUBY), s, at=(0, y - 14, zc), claws=0)
        for k in (-1, 1):
            box(9, 3, 7, m, at=(-dw / 2 + 2, y - 3, zc + k * 21), bevel=1)
            if part == 'closed':
                cyl(2.6, 11, s, at=(-sx / 2 + 4.6, -sy / 2 - 3.4, zc + k * 21), bevel=0.8)


YAWS = {1: 14, 2: 22, 3: 0, 4: 27, 5: -36, 6: 10, 7: 17}
DAYS = {1: day1, 2: day2, 3: day3, 4: day4, 5: day5, 6: day6, 7: day7}
# centre and view of each day's camera: what C.fit gives for the closed parcel, asked once per run
_FRAMES = {}


def build(day, part):
    C.studio(exposure=0.14)
    parts = L.collect(lambda: DAYS[day](part))
    group(parts, rot=(0, 0, YAWS[day]))
    bpy.context.view_layer.update()


def frame(day):
    """Both the shut parcel and the open one stand inside the margins; the foot is always at the same height."""
    if day not in _FRAMES:
        build(day, 'closed')
        a = C.bounds()
        build(day, 'open')
        b = C.bounds()
        x0, y0, x1, y1 = min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3])
        view = max((x1 - x0) / 0.876, (y1 - y0) / 0.853)
        _FRAMES[day] = (((x0 + x1) / 2, y0 - 0.085 * view + view / 2), view)
        (cx, cy), v = _FRAMES[day]
        lid = {1: (0, 0, 40), 2: (0, 27, 35), 3: (0, 0, 38), 4: (0, 0, 49), 5: (39, 0, 27), 6: (0, 0, 68), 7: (-32.4, -31.4, 43)}[day]
        mouth = {1: (0, 0, 36), 2: (0, 0, 36), 3: (0, 0, 38), 4: (0, 0, 49), 5: (39, 0, 27), 6: (0, 0, 68), 7: (0, -28, 40)}[day]
        out = []
        for p in (lid, mouth, (0, 0, 0)):
            x, y = C.flat(p, C.TILT, YAWS[day])
            out.append('%.3f %.3f' % (0.5 + (x - cx) / v, 0.5 - (y - cy) / v))
        print('ANCHOR day', day, 'hinge', out[0], 'mouth', out[1], 'foot', out[2], 'units wide %.1f' % v, flush=True)
    return _FRAMES[day]


def shoot(day, part):
    f = frame(day)
    build(day, part)
    C.aim(*f)
    img = C.snap(SIZE, 32)
    raw = img.copy()
    img = C.dress(img, 2.0, shine=0.15, shadow=C.foot_shadow(img, 6) if part != 'lid' else None)
    if (day, part) == (1, 'lid'):
        # cloth on cloth has no ink between: the line stays only where the lid is the outline of the sack
        build(1, 'open')
        C.aim(*f)
        sack = C.snap(SIZE, 1).getchannel('A').filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1))
        img.putalpha(Image.composite(raw.getchannel('A'), img.getchannel('A'), sack))
    # glass is all half-clear edges, and the jar's gems are a fourth picture within the day's 60 KB
    jar = day == 6 and part != 'lid'
    C.save(img, 'gift/%d_%s' % (day, part), 21_000 if jar else 24_000, soft=60 if jar else 88)


def jar_gems():
    """What the full jar shows and the empty one does not, cut out: laid over 6_open it is the full, open jar."""
    f = frame(6)
    shots = {}
    for part in ('full', 'open'):
        build(6, part)
        C.aim(*f)
        shots[part] = C.dress(C.snap(SIZE, 32), 2.0, shine=0.15)
    # only the inside of the jar, between its neck and the cradle
    page = lambda im: Image.alpha_composite(Image.new('RGBA', SIZE, (60, 32, 20, 255)), im).convert('RGB')  # noqa: E731
    diff = ImageChops.difference(page(shots['full']), page(shots['open']))
    r_, g_, b_ = diff.split()
    mask = ImageChops.lighter(ImageChops.lighter(r_, g_), b_).point(lambda v: 255 if v > 26 else 0)
    mask = mask.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(7)).filter(ImageFilter.GaussianBlur(1.2))
    img = shots['full']
    img.putalpha(ImageChops.multiply(img.getchannel('A'), mask))
    C.save(img, 'gift/6_gems', 14_000)


def shelf():
    """The plank for the week: walnut with a brass lip on two carved brackets."""
    C.studio(tilt=C.TILT, exposure=0.1)
    m, s = brass(), polished()
    for i in range(3):
        vary(box(360, 14.4, 7, walnut(1.0, 'x', 0.6), at=(0, -15 + i * 15, 0), bevel=1), 500 + i)
    box(364, 4, 10, m, at=(0, -24, -0.6), bevel=1.6)
    tube([(-181, -26.2, 2.4), (181, -26.2, 2.4)], 1.0, s)
    for k in (-1, 1):
        box(5, 50, 10.4, m, at=(k * 181, 0, -0.6), bevel=1.6)
    for i in range(7):
        x = -156 + 52 * i
        set_gem(3.4, 3.4, gem(RUBY if i == 6 else TEAL, 0.3), s, at=(x, -26.4, -1), claws=0)
        for q in (-13, 13):
            rivet(s, (x + q, -26.4, -1), 1.3)
    for k in (-1, 1):
        extrude([(-8, 0), (8, 0), (7, -8), (3, -16), (0, -20), (-3, -16), (-7, -8)], 14, walnut(0.9, 'z'), at=(k * 130, -14, -5), bevel=2)
        ball(3.6, m, at=(k * 130, -14, -26))
    size = (768, 128)
    C.shrink(0.3)
    c, v = C.fit(size, side=0.012, below=0.09, above=0.04)
    print('SHELF view', v, flush=True)
    C.save(C.dress(C.snap(size, 32), 2.0), 'gift/shelf', 30_000)


def old():
    """gift/box and gift/lid stood on 0.975 of their height: day 2, moved down."""
    here = os.path.join(C.SCRATCH, 'look') if C.LOOK else rig.ASSETS
    for name, src in (('box', '2_open'), ('lid', '2_lid')):
        img = Image.open(os.path.join(here, 'gift', src + '.webp')).convert('RGBA')
        page = Image.new('RGBA', SIZE, (0, 0, 0, 0))
        page.paste(img, (0, 20))
        page.putalpha(C.clear(page.getchannel('A'), 9))  # the shadow runs out before the edge
        C.save(page, 'gift/' + name, 24_000)


if __name__ == '__main__':
    for a in [a for a in sys.argv[1:] if not a.startswith('--')]:
        if a in ('shelf', 'old'):
            globals()[a]()
        elif a == '6_gems':
            jar_gems()
        else:
            day, _, part = a.partition('_')
            for p in ([part] if part else ['closed', 'open', 'lid']):
                shoot(int(day), p)
