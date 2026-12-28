"""Titan 4, the Grotto Heart, in living parts: an opera diva cut from one great geode. Steps: titans_rig.py.

    GEAR_SCRATCH=<folder> python art/titan_amethyst.py render 0.25          # everything small
    GEAR_SCRATCH=<folder> python art/titan_amethyst.py render 1 head crown  # finals, by name
    GEAR_SCRATCH=<folder> python art/titan_amethyst.py twins 1 ; ... pack 1 ; ... poses out.png
    GEAR_SCRATCH=<folder> python art/titan_amethyst.py arena back|mid|front|glow 1 ; ... trophy

Drawn units: 100 high, feet at (0, 0), y up here and down in the game.
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402
from PIL import Image, ImageChops, ImageDraw, ImageFilter  # noqa: E402

import rig  # noqa: E402
import titan_magma as M  # noqa: E402
import titans_b as B  # noqa: E402
import titans_lib as T  # noqa: E402
import titans_rig as R  # noqa: E402
from titans_rig import P, ball, cable, halo, inset, mirror, part, pipe, ring, rounded, shell, slab, spike, stand, stone, turned  # noqa: E402

VIOLET, PALE = '#9B4DE0', '#D9B6FF'
SHOULDER, ELBOW, WRIST = (20.0, 51.5), (28.9, 33.0), (32.4, 17.0)  # the right side; the left is its mirror
WAIST = (0, 29)


def clear(color, k):
    """Amethyst with soft lights: the studio's lamps would burn white squares into facets as smooth as T.gem's."""
    m = rig.material('a' + color, color, metal=0.0, rough=0.4, coat=0.0, emit=color, emit_strength=k)
    next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Specular IOR Level'].default_value = 0.3
    return m


def stuff():
    """Dull grey geode skin, polished agate where she is cut open, deep amethyst, gold only as thin as a mend."""
    skin = dict(rough=0.6, coat=0.12, mottle=0.6, scale=1.8, worn=0.5, bump=0.12)
    wax = dict(rough=0.24, coat=0.7, mottle=0.35, scale=2.2, worn=0.35)
    return dict(
        skin=B.cut('skin', '#6A6478', '#B3ACC0', '#3E394C', **skin),
        dark=B.cut('dark', '#453F54', '#8F88A0', '#262232', **skin),
        limb=B.cut('limb', '#7E778C', '#C6BFD0', '#544E64', rough=0.45, coat=0.3, mottle=0.5, scale=2.4, worn=0.5),
        face=B.cut('face', '#C3B8CE', '#F0E8F4', '#A294B4', rough=0.32, coat=0.55, mottle=0.4, scale=1.5, worn=0.4),
        cream=B.cut('cream', '#EADBCB', '#FFF8EC', '#C9B2A6', **wax),
        glove=B.cut('glove', '#B6B0CC', '#F1ECFA', '#8B80AC', **wax),
        agate=B.cut('agate', '#7B3BC0', '#C290F2', '#4C2184', **wax),
        lilac=B.cut('lilac', '#B79AD6', '#E6D4F6', '#8D6CB4', **wax),
        lid=B.cut('lid', '#8C62B4', '#CDAEE6', '#64408C', rough=0.34, coat=0.5, mottle=0.3, worn=0.4),
        moss=B.cut('moss', '#4C8A62', '#9CD08C', '#2C5A48', rough=0.9, coat=0, mottle=0.6, scale=5, bump=0.6),
        gold=rig.gold('mend', '#E0A84A', 0.26), brass=rig.gold('brass', '#F0AE38', 0.22),
        bright=B.cut('bright', '#C4BAB0', '#FFFAF0', '#7A6F69', rough=0.24, coat=0.4, metal=0.85, mottle=0.4, worn=0.7),
        deep=rig.material('deep', '#170A26', rough=0.7),
        gem=clear('#5F25AE', 0.24), mid=clear('#8A40D2', 0.26), pale=clear('#C9A8EC', 0.26), night=clear('#3F1A78', 0.2),
        teal=rig.material('drop', '#23BDB4', rough=0.05, coat=1.0, emit='#1FA8A4', emit_strength=0.35),
        plum=B.cut('plum', '#8C2F7C', '#D67CC4', '#5C1850', rough=0.2, coat=0.9, mottle=0.2),
        blush=rig.material('blush', '#C98AB4', rough=0.4, coat=0.4),
        white=rig.material('sclera', '#FFF6EA', rough=0.12, coat=1.0, emit='#FFE9D8', emit_strength=0.14))


# ---------------------------------------------------------------- the heart as a shape

def curve(t, full=1.0):
    """The outline of a heart, about -1..1 wide and -1.06..0.75 high; fuller below than on a playing card."""
    low = max(0.0, -math.cos(t))
    x = math.copysign(abs(math.sin(t)) ** (3 - 1.15 * full * low ** 0.7), math.sin(t))
    y = (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16
    if math.cos(t) > 0.55:  # the notch cut deeper: two great lobes
        y -= 0.15 * ((math.cos(t) - 0.55) / 0.45) ** 1.5
    return x, y * (1.24 if y > 0 else 1)


def heart_line(w, h, k=1.0, n=64, full=1.0):
    return [(x * w * k, y * h * k) for x, y in (curve(math.tau * (i + 0.5) / n, full) for i in range(n))]


def heart_solid(at, w, h, deep, mat, k=1.0, power=2.6, rough=0.0, seed=7, back=0.6, half=0, seg=120, rings=18, full=1.0):
    """A heart inflated like a cushion. rough = knocked about like a rock; half = -1 or 1 keeps one lobe with a cut face."""
    bm = bmesh.new()
    off = Vector((seed * 3.7, seed * 1.3, seed * 0.7))

    def place(x, y, z):
        p = Vector((x, y, z))
        if rough:
            q = p / 7 + off
            f = 1 + rough * (noise.noise(q) + 0.5 * noise.noise(q * 2.3) + 0.3 * noise.noise(q * 5))
            p = Vector((p.x * f, p.y * f, p.z * f))
        return bm.verts.new(p * R.U)
    grid = []
    for side in (1, -1):
        for i in (range(1, rings + 1) if side > 0 else range(rings - 1, 0, -1)):
            rho = math.sin(math.pi / 2 * i / rings)
            z = deep * (1 - rho ** power) ** (1 / power) * (1 if side > 0 else -back)
            grid.append([place(x * w * k * rho, y * h * k * rho, z) for x, y in (curve(math.tau * (j + 0.5) / seg, full) for j in range(seg))])
    front, behind = place(0, 0, deep), place(0, 0, -deep * back)
    for j in range(seg):
        n = (j + 1) % seg
        bm.faces.new((front, grid[0][j], grid[0][n]))
        bm.faces.new((behind, grid[-1][n], grid[-1][j]))
        for a, b in zip(grid, grid[1:]):
            bm.faces.new((a[j], b[j], b[n], a[n]))
    if half:
        cut = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(half * 0.25 * R.U, 0, 0), plane_no=(-half, 0, 0), clear_outer=True)
        bmesh.ops.holes_fill(bm, edges=[e for e in cut['geom_cut'] if isinstance(e, bmesh.types.BMEdge)], sides=0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return stand(B.add(bm, mat, smooth=True), *at)


def on(o, x, y, default=0.0):
    """How far to the camera the surface of o is at (x, y)."""
    bpy.context.view_layer.update()
    inv = o.matrix_world.inverted()
    a = inv @ P(x, y, 80)
    ok, p, *_ = o.ray_cast(a, (inv.to_3x3() @ -T.TOWARD).normalized(), depsgraph=bpy.context.evaluated_depsgraph_get())
    return ((o.matrix_world @ p) - P(x, y, 0)).dot(T.TOWARD) / R.U if ok else default


def mend(o, pts, m, r=0.34, seed=1):
    """A crack filled with gold, as broken porcelain is mended: thin, running over the surface of o."""
    rnd = random.Random(seed)
    out = []
    for a, b in zip(pts, pts[1:]):
        n = max(2, int(math.dist(a, b) / 1.3))
        out += [(a[0] + (b[0] - a[0]) * i / n + rnd.uniform(-0.25, 0.25), a[1] + (b[1] - a[1]) * i / n + rnd.uniform(-0.25, 0.25)) for i in range(n)]
    out.append(pts[-1])
    line = [(x, y, on(o, x, y, None)) for x, y in out]
    line = [q for q in line if q[2] is not None]
    if len(line) > 1:
        pipe([(x, y, d + 0.05) for x, y, d in line], r, m['gold'], [1.0 - 0.6 * i / len(line) for i in range(len(line))])


def cluster(m, at, lean, k, seed, n=5, mats=('gem', 'mid', 'pale')):
    """Amethyst growing out of a point, fanned round the direction lean."""
    rnd = random.Random(seed)
    a = math.atan2(lean[1], lean[0])
    for i in range(n):
        t = (0, 0.42, -0.42, 0.85, -0.85, 0.2, -0.2)[i]
        h = (1, 0.72, 0.66, 0.45, 0.42, 0.5, 0.5)[i] * k * rnd.uniform(0.92, 1.08)
        spike((at[0] - math.sin(a) * t * k * 0.2, at[1] + math.cos(a) * t * k * 0.2, at[2] + (i % 2) * 0.8 + (2 if i > 4 else 0)),
              (math.cos(a + t), math.sin(a + t), 0.25), h * 0.2, h, m[mats[i % len(mats)]], spin=rnd.uniform(0, 1))


# ---------------------------------------------------------------- gown and bodice

def gown_r(y):
    """Half the width of the bell at height y."""
    return 7.6 + 20.5 * max(0.0, min(1.0, (30 - y) / 28)) ** 1.35


def gown(m):
    """A bell of druse: rows of long crystals that break out of the outline, and a hem of points on the floor."""
    turned((0, 0, 0), [(5.6 + (gown_r(y) - 7.6) * 0.72, y) for y in (1.5, 5, 9, 13, 17, 21, 25, 29, 31)], m['dark'], (0, 1, 0), seg=64)
    rnd = random.Random(4)
    rows = ((27.4, 9, 11.5, 1.9, ('pale', 'lilac'), 0.6), (20.2, 13, 13.0, 2.2, ('mid', 'gem'), 0.86), (12.4, 17, 15.5, 2.4, ('gem', 'mid', 'night'), 1.05))
    for ri, (y, n, h, r, mats, out) in enumerate(rows):
        rr = gown_r(y)
        for i in range(n):
            a = -1.6 + 3.2 * i / (n - 1)
            hh = h * (1.12 if i % 2 else 0.84) * rnd.uniform(0.94, 1.06)
            spike((math.sin(a) * rr * 0.9, y, math.cos(a) * rr * 0.86 + (1.2 if i % 2 else 0)), (math.sin(a) * out, -1, math.cos(a) * out), r, hh,
                  m[mats[(i + ri) % len(mats)]], spin=rnd.uniform(0, 1), shoulder=0.42)
        # a band of banded agate holds each row
        for dy, t, mat in ((0.2, 1.25, 'skin'), (1.8, 0.7, 'cream')):
            pipe([(math.sin(a) * rr * 0.98, y + dy, math.cos(a) * rr * 0.92) for a in [-1.75 + 3.5 * j / 32 for j in range(33)]], t, m[mat])
    # the hem: a train of crystal that stands out and up at the sides
    for s in (-1, 1):
        for i, (x, y, lx, ly, h, r) in enumerate(((23, 2.6, 1.0, 0.1, 14, 2.7), (22, 3.4, 1.0, 0.5, 11.5, 2.3), (19, 1.8, 1.0, -0.02, 9, 2.6), (20, 5.6, 0.9, 0.95, 8.5, 1.8))):
            spike((s * x, y, 5 - 2 * i), (s * lx, ly, 0.3), r, h, m[('mid', 'pale', 'gem', 'night')[i]], spin=i, shoulder=0.55)
    for i in range(11):
        x = -22 + 4.4 * i
        z = 23 * math.sqrt(max(0, 1 - (x / 29) ** 2)) + 3
        spike((x, 1.2, z), (x * 0.03, 0.5, 1), 1.7, 5.0, m[('gem', 'pale', 'mid')[i % 3]], spin=i)
        stone(800 + i, (x + 2, 1.5, z - 0.5), (2.6, 1.6, 2.6), m['skin' if i % 3 else 'dark'], n=20, bevel=0.4)
    halo(0, 8, 24, VIOLET, 0.12)


def bodice(m):
    """The open geode under the armour: rough rim, bands of agate, a bed of small crystals and a dark hollow for the heart."""
    o = turned((0, 0, 0), [(6.2, 27.0), (6.4, 30), (9.4, 35), (13.8, 41), (16.8, 47), (17.6, 51), (15, 54.6), (7, 57), (4.4, 58), (4.0, 64), (0.1, 64.5)], m['skin'], (0, 1, 0), seg=64)
    o.matrix_world = o.matrix_world @ Matrix.Diagonal((1, 0.72, 1, 1))
    for y, r, t, mat in ((28.6, 6.5, 1.2, 'cream'), (30.3, 6.6, 0.8, 'agate')):
        pipe([(math.sin(a) * r, y, math.cos(a) * r * 0.75) for a in [-1.7 + 3.4 * j / 24 for j in range(25)]], t, m[mat])
    c = (0, 42.6)
    for k, d, mat in ((1.0, 11.4, 'dark'), (0.9, 12.3, 'cream'), (0.83, 12.9, 'agate'), (0.75, 13.4, 'lilac'), (0.68, 13.8, 'deep')):
        slab(heart_line(14.6, 13.6, k), (*c, d), 2.4, m[mat], bevel=0.35 if mat != 'deep' else 0)
    rnd = random.Random(9)
    line = heart_line(14.6, 13.6, 0.7, 30)
    for i, (x, y) in enumerate(line):  # druse round the hollow, pointing in
        v = Vector((-x, -y, 0)).normalized()
        spike((x, y + c[1], 14.2), (v.x, v.y, 0.8), 0.95 * rnd.uniform(0.8, 1.2), 3.4 * rnd.uniform(0.7, 1.2), m[('mid', 'pale', 'gem')[i % 3]], sides=5, spin=i)
    for s in (-1, 1):  # crystal beds where the sleeves were
        ball((s * SHOULDER[0], SHOULDER[1], 0), 5.6, m['agate'])
        cluster(m, (s * 21.5, 54, -2), (s * 0.5, 1), 15.5, 60 + s, 5)  # long enough to stand out behind the puffed sleeve, which turns with the arm
        cluster(m, (s * 6.4, 28.4, 6), (s * 1, -0.5), 8.5, 70 + s, 5)
    halo(0, 42, 11, VIOLET, 0.35)


LOBE = (15.6, 13.4)


def lobe(m, s):
    """One half of the great locket over her heart: skin, a band of cream agate, a polished cushion of amethyst."""
    at = (0, 42.6, 15.4)
    o = heart_solid(at, *LOBE, 5.2, m['skin'], rough=0.05, seed=11 + s, back=0.25, half=s)
    heart_solid((s * 0.5, 42.9, 17.6), *LOBE, 4.3, m['cream'], k=0.82, back=0.2, half=s)
    heart_solid((s * 0.7, 43.0, 18.8), *LOBE, 4.2, m['agate'], k=0.71, back=0.2, half=s)
    g = heart_solid((s * 0.9, 43.1, 20.0), *LOBE, 3.9, m['lilac'], k=0.6, back=0.2, half=s)
    heart_solid((s * 1.1, 43.2, 21.0), *LOBE, 3.7, m['gem'], k=0.51, back=0.2, half=s)
    mend(o, [(s * 12.6, 52.4), (s * 13.6, 47.5), (s * 12.0, 41.5)], m, 0.4, 3 + s)
    mend(g, [(s * 2.0, 36.6), (s * 3.6, 38.5), (s * 3.4, 41.2)], m, 0.34, 5)
    if s > 0:
        ball((0.6, 43.4, 22.6), 1.7, m['cream'], (1, 1, 0.8))
        ball((0.6, 43.4, 23.6), 1.0, m['teal'], (1, 1, 0.8))


def leaf(m, x, y, d, turn, long, w, mat, k=1.0, yaw=0.0):
    """A long leaf of stone, polished inside: skin, a line of cream, amethyst. Sleeves and overskirt are made of it."""
    shape = [(-w * 0.62, 2.5), (w * 0.62, 2.5), (w, -long * 0.4), (w * 0.72, -long * 0.78), (0, -long), (-w * 0.72, -long * 0.78), (-w, -long * 0.4)]
    slab(rounded(shape, 1.8), (x, y, d), 2.4, m[mat], bevel=0.9, turn=turn, yaw=yaw)
    slab(rounded(inset(shape, 1.1), 1.4), (x, y, d + 1.35), 0.9, m['cream'], bevel=0.35, turn=turn, yaw=yaw)
    slab(rounded(inset(shape, 1.7), 1.2), (x, y, d + 1.75), 0.9, m['agate'], bevel=0.35, turn=turn, yaw=yaw)
    a = math.radians(turn - 90)
    spike((x + math.cos(a) * (long - 1.0), y + math.sin(a) * (long - 1.0), d + 1), (math.cos(a), math.sin(a), 0.1), 1.3 * k, 4.6 * k, m['pale'], spin=long)
    return a


def pannier(m, s, seed):
    """Two leaves of stone over each hip: an overskirt with thickness, mended with gold."""
    x, y = s * 8.0, 27.6
    for turn, long, w, d, mat in ((s * 62, 20, 4.6, 16, 'dark'), (s * 34, 24, 6.0, 20, 'skin')):
        leaf(m, x, y, d, turn, long, w, mat, 1.1)
        a = math.radians(turn - 90)
        u, v = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        o = slab(rounded(inset([(-w * 0.62, 2.5), (w * 0.62, 2.5), (w, -long * 0.4), (w * 0.72, -long * 0.78), (0, -long), (-w * 0.72, -long * 0.78), (-w, -long * 0.4)], 2.9), 1.0),
                 (x, y, d + 2.2), 0.9, m['skin'], bevel=0.35, turn=turn)
        q = [Vector((x, y, 0)) + u * f * long + v * g * w for f, g in ((0.16, 0.2), (0.32, -0.16), (0.46, 0.12), (0.62, -0.1))]
        mend(o, [(p.x, p.y) for p in q], m, 0.42, seed)
    ball((x, y, 24), 2.3, m['cream'], (1, 1, 0.7))
    ball((x, y, 25.2), 1.5, m['teal'], (1, 1, 0.7))


def puff(m, s, seed):
    """A puffed sleeve of ribbed stone, gathered into its cuff. It is made along the upper arm and turns with it, so the arm always comes out of the cuff."""
    c = Vector((s * SHOULDER[0], SHOULDER[1], 4))
    ax = Vector((s * (ELBOW[0] - SHOULDER[0]), ELBOW[1] - SHOULDER[1], 0)).normalized()
    side = Vector((-ax.y, ax.x, 0)) * s  # to the outer side
    line = T.smooth([Vector((r, t, 0)) for r, t in ((0.4, -9.6), (4.6, -8.9), (8.4, -6.4), (10.3, -2.4), (10.2, 1.4), (8.4, 4.5), (5.8, 6.4))], 6)
    bm = bmesh.new()
    n = 108
    grid = []
    for q in line:
        k = max(0.0, min(1.0, (q.y + 9.6) / 5)) * (1 - 0.35 * max(0.0, (q.y - 2) / 5.4))
        row = []
        for j in range(n):
            a = math.tau * j / n
            rib = 1 - 0.15 * k * (1 - abs(math.cos(a * 4.5 + 0.4))) ** 1.6
            wob = 1 + 0.03 * noise.noise(Vector((math.cos(a) * 1.6 + seed, math.sin(a) * 1.6, q.y * 0.2)))
            row.append(bm.verts.new((math.cos(a) * q.x * rib * wob * R.U, math.sin(a) * q.x * rib * wob * R.U, q.y * R.U)))
        grid.append(row)
    for a, b in zip(grid, grid[1:]):
        for j in range(n):
            bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
    bm.faces.new(grid[0][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    axis = T.RIGHT * ax.x + T.UP * ax.y + T.TOWARD * ax.z
    o = T.aim(B.add(bm, m['skin'], smooth=True), P(*c), axis)
    for t, r, w, mat in ((6.2, 5.4, 1.0, 'agate'), (7.6, 5.2, 1.3, 'cream')):
        ring(tuple(c + ax * t), r, w, m[mat], tuple(ax))
    p = lambda t, w: tuple((c + ax * t + side * w).xy)
    mend(o, [p(-6.5, 1.5), p(-3.2, 3.4), p(-0.4, 1.6), p(3.4, 3.6), p(4.8, 2.6)], m, 0.42, seed)
    mend(o, [p(-3.2, 3.4), p(-2.2, 7.4)], m, 0.36, seed + 2)
    mend(o, [p(-0.4, 1.6), p(1.2, -3.0), p(4.0, -4.0)], m, 0.34, seed + 4)
    for w in (-3.6, 0, 3.6):  # buttons on the gathers
        q = p(5.1, w)
        ball((q[0], q[1], on(o, *q, 9.0)), 0.85, m['teal'], (1, 1, 0.7), seg=16)


# ---------------------------------------------------------------- head

HEAD, HC = (0, 57), (0, 74.5)     # where it turns; the middle of the heart
HW, HH = 28.5, 22.5
EYE = (10.0, 74.6, 6.3)


def head(m):
    """A heart-shaped geode sliced open: grey skin outside, rings of agate, and her powdered face where the hollow was."""
    o = heart_solid((*HC, 0), HW, HH, 13, m['skin'], rough=0.055, seed=5, power=3.4)
    rnd = random.Random(2)
    d = 10.6
    for k, dd, mat in ((0.86, 0, 'dark'), (0.83, 0.8, 'cream'), (0.79, 1.5, 'agate'), (0.755, 2.1, 'lilac'), (0.73, 2.6, 'cream')):
        slab(heart_line(HW, HH, k, 96), (*HC, d + dd), 2.6, m[mat], bevel=0.4)
    f = heart_solid((*HC, d + 2.2), HW, HH, 5.2, m['face'], k=0.70, power=3.0, back=0.3, full=1.25)
    # rough lumps, a few chips and a tuft of moss on the skin
    for i, (x, y, r) in enumerate(((-24.6, 82, 2.6), (24.8, 79, 2.4), (-20.5, 64.5, 2.2), (17.5, 61.5, 2.0), (-17, 93.8, 2.2), (12, 94.6, 2.0))):
        stone(820 + i, (x, y, 7), (r * 1.25, r, 3), m['dark' if i % 2 else 'skin'], n=20, bevel=0.4)
    for x, y, r in ((22.6, 87.2, 1.9), (20.2, 89.2, 1.5), (-9, 58.3, 1.2)):
        for j in range(5):
            a = j * 1.26
            ball((x + math.cos(a) * r * 0.7, y + math.sin(a) * r * 0.5, 9.5), r * 0.62, m['moss'], (1, 0.8, 0.8), seg=14)
    mend(o, [(-25.0, 74), (-23.4, 78), (-24.6, 83.5)], m, 0.42, 21)
    mend(o, [(15.4, 90.6), (18.8, 88), (20.8, 84.6)], m, 0.42, 22)
    mend(f, [(16.4, 84.0), (14.2, 83.4), (12.0, 85.8)], m, 0.32, 23)
    mend(f, [(-14.6, 67.0), (-12.4, 65.4), (-11.4, 62.8)], m, 0.32, 24)
    for s in (-1, 1):
        ex, ey, r = s * EYE[0], EYE[1], EYE[2]
        ball((ex, ey, on(f, ex, ey) - 3.6), r * 1.13, m['lid'], (1, 1, 0.8))
        ball((ex, ey, ED), r, m['white'])
        # rouge on the cheeks
        q = on(f, s * 13.2, 65.6)
        ball((s * 13.0, 65.6, q - 0.35), 2.7, m['blush'], (1.15, 0.72, 0.25))
        # the slice's studs: where the earrings hang
        ball((s * 21.6, 68.4, 8.5), 1.5, m['cream'], (1, 1, 0.7))
    stone(603, (0, 69.0, on(f, 0, 69)), (1.75, 2.5, 1.9), m['face'], n=26, square=0.8, bevel=0.5, taper=0.35)
    ball((7.2, 65.4, on(f, 7.2, 65.4)), 0.72, m['deep'], (1, 1, 0.5))   # the beauty spot
    # a widow's peak of small crystals under the notch
    for i, x in enumerate((-4.2, -2.1, 0, 2.1, 4.2)):
        spike((x, 81.0 + abs(x) * 0.9, 13.6), (x * 0.03, -1, 0.35), 1.0, 3.4 - abs(x) * 0.3, m['pale' if i % 2 else 'mid'], spin=i)


ED = 14.6  # the middle of the eyeballs, in depth


def crown(m):
    """Horns of amethyst on the outer shoulder of both lobes: how people have always known her."""
    for s in (-1, 1):
        for i, (dx, dy, lx, h, r, mat) in enumerate(((0, 0, 1.25, 16.5, 3.2, 'mid'), (1.6, -5, 2.6, 11.5, 2.4, 'pale'), (-2.0, 4.0, 0.9, 11, 2.2, 'gem'), (0.4, -9, 6, 8.0, 1.8, 'gem'))):
            spike((s * (24.0 + dx), 82.5 + dy, -3 + (i > 0) * 1.5), (s * lx, 1, 0.1), r, h, m[mat], spin=0.2 + i, shoulder=0.6)
        halo(s * 32, 88, 8, VIOLET, 0.2)


# where each stands, how far it leans, how tall: a comb across the notch, in front of the head, or the lobes hide the outer two
CREST = ((-8.5, 90.0, -0.62, 14.5), (-2.75, 85.6, -0.14, 18.5), (2.75, 85.6, 0.14, 18.5), (8.5, 90.0, 0.62, 14.5))


def crest(m, i, lit):
    """One of the four count-in crystals. Dark it is dusk; lit it is the palest thing on her."""
    x, y, lean, h = CREST[i]
    mat = T.gem('#DDB4FF', 0.62) if lit else T.gem('#5A3490', 0.12)
    axis = (lean, 1, 0.12)
    spike((x, y, 0), axis, 2.75, h, mat, spin=0.26 if i < 3 else 0.62, shoulder=0.7)  # turned so, the last one's tip catches no white light
    turned((x, y, 0), [(0.01, -1.7), (1.3, -1.5), (2.3, -0.5), (2.9, 1.2), (3.1, 2.4), (2.6, 2.6)], m['cream'], axis, seg=32)
    ring((x + lean * 0.4, y + 0.4, 0), 2.75, 0.5, m['agate'], axis)
    if lit:
        spike((x + lean * 3.4, y + 3.4, 0.9), axis, 1.0, h * 0.58, T.glow('#FFF4FF', 1.2), spin=0.26, shoulder=0.7)
        halo(x + lean * h * 0.6, y + h * 0.6, 6, '#D9A6FF', 0.45)


def pupils(m):
    for s in (-1, 1):
        at = (s * EYE[0], EYE[1])
        g = R.face(*at, ED)
        big = EYE[2] * R.U
        for half, k, mat in ((0.64, 1.01, T.paint('#073F44', 0.15, 1.0)), (0.55, 1.02, T.glow('#14B8A6', 0.55)), (0.31, 1.035, m['deep'])):
            T._disc(big * k, half, mat).matrix_world = g
        o = T._disc(big * 1.028, 0.28, T.glow('#8CF5E2', 0.75))
        o.matrix_world = g @ Matrix.Rotation(0.27, 4, 'X')
        for x, y, r in ((-1.5, 1.9, 1.05), (1.5, -1.5, 0.5)):
            ball((at[0] + x, at[1] + y, ED + 6.1), r, T.glow('#FFFFFF', 1.7), seg=16)


def lids(m, mood):
    """Painted lids with long lashes of stone. cut = where the upper lid ends, in radii over the middle."""
    r = EYE[2] * R.U
    line = T.line_mat()
    for s in (-1, 1):
        g = R.face(s * EYE[0], EYE[1], ED)
        cut, slant, by, bt = {'open': (0.5, -0.1, 9.6, -8), 'half': (0.06, -0.06, 9.2, -16), 'angry': (0.34, 0.4, 7.4, 22), 'hurt': (None, 0, 9.0, -26),
                              'dizzy': (0.66, -0.25, 10.2, -20), 'shut': (None, 0, 9.8, -14)}[mood]
        peep = mood == 'hurt' and s > 0  # she faints, but not without looking who is watching
        if peep:
            cut, slant, by, bt = 0.0, -0.1, 10.4, -10

        def at(x, y, k=1.12):
            return Vector((x * r, y * r, math.sqrt(max(0.05, 1 - min(0.95, x * x + y * y))) * r)) * k

        def draw(pts, w, k=1.12, radii=None):
            T.tube([at(x, y, k) for x, y in pts], w * r, line, radii).matrix_world = g

        def lash(x, y, ang, long=0.62):
            a = math.radians(ang)
            p = at(x, y, 1.1)
            q = [p + Vector((math.cos(a) * long * t, math.sin(a) * long * t + 0.16 * t * t, 0.12 * t)) * r for t in (0, 0.35, 0.7, 1)]
            T.tube(q, r * 0.1, line, [1.1, 1.0, 0.62, 0.08]).matrix_world = g

        if mood == 'dizzy':
            T.sphere((0, 0, 0), r * 1.02, m['white']).matrix_world = g
            draw([(math.cos(s * (t * 2.3 * math.tau + 0.6)) * 0.72 * t, math.sin(s * (t * 2.3 * math.tau + 0.6)) * 0.72 * t)
                  for t in (i / 60 for i in range(61))], 0.085, 1.04, [0.8 + 0.4 * i / 60 for i in range(61)])
        if cut is None:
            T.sphere((0, 0, 0), r * 1.1, m['lid']).matrix_world = g
            sag = -0.34 if mood == 'shut' else -0.2
            arc = [(x, sag - 0.3 * (1 - x * x) if mood == 'hurt' else sag + 0.42 * (1 - x * x)) for x in (-0.86, -0.6, -0.3, 0, 0.3, 0.6, 0.86)]
            draw(arc, 0.12, 1.13, [0.5, 0.9, 1.1, 1.2, 1.1, 0.9, 0.5])
            for x, a in ((0.86, 0), (0.62, -24), (0.34, -44)):
                y = sag - 0.3 * (1 - x * x) if mood == 'hurt' else sag + 0.42 * (1 - x * x)
                lash(s * x, y, a - 12 if s > 0 else 180 - a + 12, 0.5)
        else:
            lean = -s * slant
            T._dome(r * 1.1, m['lid'], keep_above=cut, slant=lean).matrix_world = g
            no, along = Vector((math.sin(lean), math.cos(lean))), Vector((math.cos(lean), -math.sin(lean)))
            half = math.sqrt(max(0.02, 1 - cut * cut))
            q = [no * cut + along * half * 0.97 * (i / 10 - 1) for i in range(21)]
            T.tube([Vector((v.x * r, v.y * r, math.sqrt(max(0, 1 - v.length_squared)) * r)) * 1.1 for v in q], r * 0.1, line).matrix_world = g
            for f, a in ((0.96, 14), (0.82, 34), (0.62, 54)):
                v = no * cut + along * half * f * s
                lash(v.x, v.y, a if s > 0 else 180 - a, 0.6 if f > 0.9 else 0.52)
            if peep:  # painted in, because the pupils are away while she is hurt
                for hf, k, mat in ((0.5, 1.01, T.paint('#073F44', 0.15, 1.0)), (0.42, 1.02, T.glow('#14B8A6', 0.55)), (0.24, 1.035, m['deep'])):
                    T._disc(r * k, hf, mat).matrix_world = g @ Matrix.Rotation(0.42, 4, 'X') @ Matrix.Rotation(-0.4, 4, 'Y')
        # brows: thin plucked arches of dark stone
        bx, byy = s * (EYE[0] + 0.9), EYE[1] + by
        t = math.radians(s * bt)
        pts = []
        for i in range(9):
            u = -1 + 2 * i / 8
            px, py = s * u * 6.4, 2.2 * (1 - (u - 0.15) ** 2) - 1.0
            pts.append((bx + px * math.cos(t) - py * math.sin(t), byy + px * math.sin(t) + py * math.cos(t), 17.6))
        pipe(pts, 1.15, m['dark'], [0.75, 1.0, 1.15, 1.2, 1.15, 1.0, 0.8, 0.55, 0.25])


MOUTH = (0, 62.2)


def mouth(m, mood):
    x, y = MOUTH
    d = 18.4
    if mood == 'shut':  # a pout: cupid's bow, one corner lifted, a full lower lip
        up = [(-5.4, 0.5), (-3.2, 1.6), (-1.2, 2.3), (0, 1.5), (1.2, 2.3), (3.2, 1.7), (5.6, 1.2), (3, 0.1), (0, -0.4), (-3, -0.2)]
        slab(rounded(up, 0.6), (x, y, d), 2.2, m['plum'], bevel=0.8)
        slab(rounded([(-4.2, 0.0), (0, -0.7), (4.4, 0.4), (2.8, -2.0), (0, -2.8), (-2.6, -2.1)], 1.0), (x, y, d + 0.1), 2.4, m['plum'], bevel=0.9)
        pipe([(x + a, y + b, d + 1.35) for a, b in ((-5.8, 0.6), (-3, -0.1), (0, -0.5), (3, 0.2), (6.2, 1.6))], 0.3, m['deep'], [0.5, 1, 1, 1, 0.5])
        return
    if mood == 'talk':
        w, up, low = 5.0, 1.9, 2.6
        rim = rounded([(-w, 0.4), (-w * 0.5, up), (0, up * 0.75), (w * 0.5, up), (w * 1.05, 1.0), (w * 0.6, -low), (-w * 0.55, -low)], 1.6, 5)
    elif mood == 'roar':  # high C: everything open
        w, up, low = 7.8, 3.9, 6.0
        rim = rounded([(-w, 1.4), (-w * 0.55, up), (0, up * 0.8), (w * 0.55, up), (w, 1.4), (w * 0.66, -low * 0.8), (0, -low), (-w * 0.66, -low * 0.8)], 2.6, 5)
    else:
        w, up, low = 3.5, 4.0, 4.6
        rim = [(math.cos(math.tau * i / 28) * w, -0.4 + math.sin(math.tau * i / 28) * (up if i < 14 else low)) for i in range(28)]
    slab(rim, (x, y, d), 1.0, m['deep'], bevel=0)
    if mood != 'o':
        k = 0.62 if mood == 'roar' else 0.55
        slab([(math.cos(math.tau * i / 24) * w * k, -low * 0.72 + math.sin(math.tau * i / 24) * low * (0.42 if mood == 'roar' else 0.36)) for i in range(24)],
             (x, y, d + 0.5), 0.7, rig.material('tongue', '#C2568E', rough=0.3, coat=0.8), bevel=0.3)
        tw = w * 0.62
        slab(rounded([(-tw, up * 0.72), (tw, up * 0.72), (tw * 0.86, up * 0.1), (-tw * 0.86, up * 0.1)], 0.5), (x, y, d + 0.7), 0.9, m['cream'], bevel=0.3)
        for i in range(1, 4):
            tx = x - tw + tw * 2 * i / 4
            pipe([(tx, y + up * 0.7, d + 1.2), (tx, y + up * 0.12, d + 1.2)], 0.12, m['deep'])
    else:
        halo(x, y, 4, VIOLET, 0.3)
    n = len(rim)
    pipe([(x + a, y + b, d + 0.7) for a, b in rim], 1.05 if mood != 'o' else 1.15, m['plum'], [1 + 0.25 * (b < 0) for a, b in rim], cyclic=True)


def earring(m):
    x, y = -21.6, 68.4
    ring((x, y - 1.4, 9.5), 1.5, 0.45, m['cream'], (1, 0, 0.5))
    ball((x, y - 3.8, 10), 1.5, m['teal'])
    turned((x, y - 5.0, 10), [(0.6, 0), (2.4, 0.4), (2.5, 1.6), (1.8, 2.6), (1.75, 5.0), (1.15, 7.8), (0.75, 11), (0.05, 13.4)], m['cream'], (0, -1, 0), seg=28)
    for h, r in ((1.2, 2.5), (4.4, 1.9), (7.4, 1.35)):
        ring((x, y - 5.0 - h, 10), r, 0.42, m['agate'], (0, 1, 0.15))


def strand(m):
    """Drops of grotto water on threads, falling behind her from the horn: a veil."""
    for j, (dx, n, r) in enumerate(((0, 9, 1.0), (3.4, 7, 0.9), (6.4, 5, 0.8))):
        x = -29.5 + dx
        pipe([(x, 84 - dx * 0.2, -9), (x, 84 - n * 4.0, -9)], 0.22, m['cream'])
        for i in range(n):
            y = 82 - 4.0 * i - j * 1.1
            turned((x, y, -9), [(0.01, -1.7 * r), (0.9 * r, -1.2 * r), (1.15 * r, -0.3 * r), (0.8 * r, 0.8 * r), (0.3 * r, 1.8 * r), (0.01, 2.4 * r)], m['teal' if i % 3 else 'pale'], (0, 1, 0), seg=20)


# ---------------------------------------------------------------- arms, hanging straight down

def upper(m, s):
    """A slim arm of pale stone with a spiral of agate let into it, long enough to be seen between the cuff and the elbow."""
    (x, y), (ex, ey) = SHOULDER, ELBOW
    x, ex = x * s, ex * s
    ax = Vector((ex - x, ey - y, 0)).normalized()
    side = Vector((ax.y, -ax.x, 0)) * s
    L = math.dist(SHOULDER, ELBOW)
    c = lambda t, w=0.0, d=0.0: tuple(Vector((x, y, 4 + t / L)) + ax * t + side * w + Vector((0, 0, d)))
    ball((x, y, 4), 4.9, m['limb'])
    o = cable([c(0), c(L * 0.33), c(L * 0.66), c(L)], 3.9, m['glove'], [1.16, 1.1, 0.98, 0.98])
    q = [c(t, w)[:2] for t, w in ((2.6, -2.6), (4.4, -0.4), (6.4, -1.2), (8.6, 1.4), (10.4, 1.0))]
    mend(o, q, m, 0.4, 50)
    for t, w, h in ((3.0, 2.0, 5.2), (4.6, 2.9, 4.0), (1.8, 3.0, 4.2)):  # a tuft of druse on the outer arm: bare when the sleeve has gone
        spike(c(t, w, 2), tuple(side * 0.8 + Vector((0, 0, 0.9)) - ax * 0.4), 1.2, h, m['mid' if h > 5 else 'pale'], spin=t)
    for t, r, w, mat in ((12.2, 3.95, 0.55, 'agate'), (13.6, 3.95, 0.85, 'agate'), (14.9, 3.95, 0.45, 'lilac')):
        ring(c(t), r, w, m[mat], tuple(ax))


def lower(m, s):
    """An opera glove: cream agate with its bands running round the arm; at the elbow a round jewel, the same from whichever side the arm comes."""
    (x, y), (wx, wy) = ELBOW, WRIST
    x, wx = x * s, wx * s
    ax = Vector((wx - x, wy - y, 0)).normalized()
    ball((x, y, 6), 4.5, m['glove'])
    ring((x, y, 8.4), 3.7, 0.95, m['agate'])
    ring((x, y, 9.6), 2.6, 0.6, m['cream'])
    ball((x, y, 9.4), 2.3, m['mid'], (1, 1, 0.75))
    ball((wx, wy, 8), 4.3, m['glove'])
    p = lambda t: tuple(Vector((x, y, 7)) + ax * t)
    L = math.dist(ELBOW, WRIST)
    turned((x, y, 7), [(3.4, 1.5), (4.5, 3.6), (5.1, 4.2), (5.2, 5.4), (5.1, 8), (4.5, 12), (4.1, L), (3.6, L + 1.6)], m['glove'], tuple(ax), seg=40)
    for t, r, w, mat in ((4.5, 5.0, 1.15, 'agate'), (6.4, 5.15, 0.65, 'lilac'), (12.6, 4.5, 0.8, 'agate'), (14.4, 4.3, 0.55, 'lilac')):
        ring(p(t), r, w, m[mat], tuple(ax))
    for i in range(3):  # buttons down the back of the glove
        q = p(7.9 + 1.75 * i)
        ball((q[0], q[1], q[2] + 5.0 - 0.2 * i), 0.7, m['teal'], (1, 1, 0.7), seg=16)


def banded(name, top, long, lean):
    """Agate in bands: arcs round a point above the leaf, deep violet at the top, pale at the tip, one vein of cream."""
    m = rig.material(name, '#7B3BC0', rough=0.26, coat=0.7)
    n, l, p = B.nodes_of(m)
    geo, far, sub = n.new('ShaderNodeNewGeometry'), n.new('ShaderNodeVectorMath'), n.new('ShaderNodeVectorMath')
    far.operation, sub.operation = 'LENGTH', 'SUBTRACT'
    off = 0.55 * long
    sub.inputs[1].default_value = P(top[0] - lean[0] * off, top[1] - lean[1] * off, top[2])
    l.new(geo.outputs['Position'], sub.inputs[0])
    l.new(sub.outputs['Vector'], far.inputs[0])
    wave = n.new('ShaderNodeTexNoise')
    wave.inputs['Scale'].default_value, wave.inputs['Detail'].default_value = 1.5, 2.0
    l.new(geo.outputs['Position'], wave.inputs['Vector'])
    fit = n.new('ShaderNodeMapRange')
    fit.inputs['From Min'].default_value, fit.inputs['From Max'].default_value = off * R.U, (off + long) * R.U
    l.new(far.outputs['Value'], fit.inputs['Value'])
    add = n.new('ShaderNodeMath')
    add.operation = 'MULTIPLY_ADD'
    add.inputs[1].default_value = 0.22
    l.new(wave.outputs['Fac'], add.inputs[0])
    l.new(fit.outputs['Result'], add.inputs[2])
    bands = B.ramp(n, [(0.0, '#2E1258'), (0.27, '#4A2088'), (0.40, '#7434BC'), (0.43, '#F2E2D2'), (0.465, '#F2E2D2'), (0.49, '#5A279C'), (0.60, '#8E48D4'),
                       (0.64, '#4E2290'), (0.70, '#6A30B0'), (0.73, '#CDA8F0'), (0.77, '#9450D8'), (0.92, '#B682EC'), (1.0, '#DCC2F8')])
    l.new(add.outputs['Value'], bands.inputs['Fac'])
    l.new(bands.outputs['Color'], p.inputs['Base Color'])
    return m


def sleeve(m, s):
    """The great hanging sleeve: three leaves falling from the elbow, behind the arm. Each has a thick rim, a bed of banded agate raised to a ridge, a mend."""
    x, y = ELBOW[0] * s, ELBOW[1]
    for i, (turn, long, w, d, mat) in enumerate(((-28, 19, 5.0, -4, 'dark'), (26, 20, 5.2, -4, 'dark'), (0, 23.5, 6.4, -1, 'skin'))):
        leaf(m, x, y, d, turn, long, w, mat)
        a = math.radians(turn - 90)
        u, v = Vector((math.cos(a), math.sin(a))), Vector((-math.sin(a), math.cos(a)))
        shape = [(-w * 0.62, 2.5), (w * 0.62, 2.5), (w, -long * 0.4), (w * 0.72, -long * 0.78), (0, -long), (-w * 0.72, -long * 0.78), (-w, -long * 0.4)]
        bed = [Vector((x, y)) - u * q + v * p for p, q in rounded(inset(shape, 2.3), 1.0)]

        def ridge(px, py):
            q = Vector((px - x, py - y))
            return d + 1.6 + 2.6 * max(0.0, 1 - math.hypot(q.dot(v), 0.5) / (w - 2.0)) * min(1.0, max(0.1, (long - 2.2 - q.dot(u)) / 6))
        o = shell([tuple(q) for q in bed], ridge, 0.8, banded('leaf%d%d' % (s, i), (x, y, d + 3), long, tuple(u)), bevel=0.3, step=0.8)
        at = lambda f, g: tuple(Vector((x, y)) + u * f * long + v * g * w)
        if i == 2:
            mend(o, [at(0.2, -0.44), at(0.33, -0.12), at(0.42, -0.2), at(0.55, 0.16), at(0.66, 0.08)], m, 0.36, 21)
            mend(o, [at(0.42, -0.2), at(0.52, -0.42)], m, 0.3, 23)
        for g in (-1, 1):  # a seam of tiny druse along the lower edges
            for f, e in ((0.5, 0.78), (0.62, 0.72), (0.74, 0.62), (0.85, 0.4)):
                q = at(f, g * e)
                spike((q[0], q[1], d + 2.4), (u.x - v.x * g * 0.2, u.y - v.y * g * 0.2, 1.1), 0.42, 1.5, m['pale'], sides=5, spin=f * 9)


def claw(m, tip, u, r, h):
    """A nail of amethyst, long and pointed."""
    spike(tuple(tip - u * r * 0.9 + Vector((0, 0, r * 0.35))), tuple(u), r, h, m['mid'], sides=6, shoulder=0.35)


def hand(m, s):
    """Open: the back of a gloved hand with long fingers. In every pose the hand speaks as much as the face."""
    x, y = WRIST[0] * s, WRIST[1]
    ball((x, y, 8), 4.2, m['glove'])
    stone(672, (x, y - 5.0, 9), (4.9, 4.6, 3.3), m['glove'], n=46, square=0.7, bevel=1.4, jitter=0.03, taper=-0.1)
    for i, (turn, long) in enumerate(((-14, 9.6), (-3, 11.2), (9, 10.4), (33, 8.8))):  # the little finger stands out as a lady holds it
        a = math.radians(turn)
        u = Vector((math.sin(a) * s, -math.cos(a), 0))
        n = Vector((math.cos(a) * s, math.sin(a), 0))
        q = Vector((x + (i - 1.5) * 2.5 * s, y - 7.8 + abs(i - 1.4) * 0.6, 9.6))
        pts = [q + u * long * t + n * bend + Vector((0, 0, lift)) for t, bend, lift in ((0, 0, 0), (0.36, 0.25, 0.9), (0.7, 0.15, 0.9), (1, -0.35, 0.2))]
        cable([tuple(p) for p in pts], 1.62, m['glove'], [1.1, 1.02, 0.86, 0.7])
        ball(tuple(q + u * 0.4 + Vector((0, 0, 1.5))), 0.75, m['agate'], (1.1, 0.8, 0.6), seg=14)
        claw(m, pts[-1], (pts[-1] - pts[-2]).normalized(), 1.0, 4.4)
    pts = [Vector(p) for p in ((x - s * 3.6, y - 3.6, 9.5), (x - s * 7.2, y - 6.2, 10.5), (x - s * 8.8, y - 10.4, 11))]
    cable([tuple(p) for p in pts], 1.65, m['glove'], [1.3, 1.0, 0.72])
    claw(m, pts[-1], (pts[-1] - pts[-2]).normalized(), 1.0, 3.8)
    ring((x, y - 4.8, 12.3), 2.0, 0.5, m['cream'])
    ball((x, y - 4.8, 12.3), 1.7, m['mid'], (1, 1, 0.6))


def fist(m, s):
    """Closed, and still dainty: thumb over the fingers, four bands of violet at the knuckles."""
    x, y = WRIST[0] * s, WRIST[1]
    ball((x, y, 8), 4.3, m['glove'])
    stone(671, (x, y - 6.4, 9), (7.0, 5.9, 5.4), m['glove'], n=50, square=0.68, bevel=1.5, jitter=0.03)
    for i in range(4):
        fx = x + (i - 1.5) * 3.3
        cable([(fx, y - 7.0, 14), (fx, y - 10.6, 14.6), (fx, y - 12.6, 11)], 1.7, m['glove'], [0.9, 1.05, 0.9])
        ball((fx, y - 6.6, 15.0), 1.05, m['agate'], (1, 1, 0.7), seg=16)
    cable([(x - s * 6.2, y - 5.0, 12), (x - s * 5.4, y - 10.4, 15), (x - s * 0.4, y - 11.8, 17)], 1.9, m['glove'], [1.1, 1.05, 0.7])
    ring((x, y - 3.4, 14.0), 1.8, 0.5, m['cream'])
    ball((x, y - 3.4, 14.0), 1.5, m['mid'], (1, 1, 0.6))


def blow(m):
    """The back of her hand, straight across the player's face: rings, cuff and claws of amethyst."""
    x, y = 0, 45
    turned((x, y - 27, -4), [(10.0, 0), (11.6, 1.5), (11.8, 7), (10.4, 9)], m['glove'], (0, 1, 0), seg=48)
    for h, r, t, mat in ((0.8, 11.4, 2.1, 'agate'), (4.4, 11.8, 1.2, 'lilac'), (7.4, 11.0, 1.2, 'cream')):
        ring((x, y - 27 + h, -4), r, t, m[mat], (0, 1, 0.12))
    stone(720, (x, y - 8.5, 0), (14.6, 11.6, 8.2), m['glove'], n=70, square=0.68, bevel=2.0, jitter=0.04, taper=-0.1)
    for i in range(4):
        a = math.radians((-16, -5, 6, 21)[i])
        L = (19, 22, 20.5, 16.5)[i]
        u = Vector((math.sin(a), math.cos(a), 0))
        q = Vector((x + (i - 1.5) * 7.3, y + 0.6 - abs(i - 1.4) * 1.1, 3.4))
        pts = [q, q + u * L * 0.38 + Vector((0, 0, 2.6)), q + u * L * 0.72 + Vector((0, 0, 2.2)), q + u * L]
        for j, (r0, r1) in enumerate(((4.1, 3.7), (3.65, 3.2), (3.1, 2.4))):  # three joints, each its own stone
            p0, p1 = pts[j], pts[j + 1]
            cable([tuple(p0 + (p1 - p0) * 0.06), tuple(p0 + (p1 - p0) * 0.5 + Vector((0, 0, 0.4))), tuple(p0 + (p1 - p0) * 0.97)], r0, m['glove'], [1, 1.03, r1 / r0])
        ball(tuple(q + u * 0.4 + Vector((0, 0, 3.2))), 2.5, m['agate'], (1.05, 0.9, 0.6))
        claw(m, pts[-1] + Vector((0, 0, 1.4)), (u + Vector((0, 0, 0.1))).normalized(), 2.5, 11)
        if i in (0, 1, 3):
            ring(tuple(q + u * L * 0.24 + Vector((0, 0, 1.6))), 4.0, 0.85, m['cream'], tuple(u))
    pts = [Vector(p) for p in ((x - 10, y - 15, 3), (x - 17.5, y - 10, 5), (x - 21, y - 0.5, 6))]
    cable([tuple(p) for p in pts], 3.9, m['glove'], [1.3, 1.05, 0.72])
    claw(m, pts[-1] + Vector((0, 0, 1.2)), (pts[-1] - pts[-2]).normalized(), 2.4, 9)
    b = (x, y - 9.0, 8.6)  # the brooch everybody remembers
    ring(b, 6.0, 1.1, m['cream'])
    M_gem(m, b, 5.2)
    for i in range(8):
        a = math.tau * i / 8
        ball((b[0] + 8.0 * math.cos(a), b[1] + 7.6 * math.sin(a), 8.0), 0.8, m['teal'], (1, 1, 0.7), seg=14)
    halo(x, y, 20, VIOLET, 0.12)


def M_gem(m, at, r):
    stand(M._cut_gem(r, r * 0.6, m['mid']), *at)
    ring(at, r * 1.02, r * 0.14, m['cream'])


def fan(m):
    """A slice of agate cut into blades, for when she feels faint. It opens with the pose."""
    x, y = WRIST[0], WRIST[1] - 9
    for i in range(7):
        a = -66 + 22 * i
        t = math.radians(a)
        for r0, r1, w0, w1, mat, d in ((2, 17.5, 1.2, 3.5, 'skin', 0), (4, 16.4, 1.2, 3.0, 'cream', 0.9), (9.4, 15.6, 1.9, 2.6, 'agate', 1.4), (12.4, 14.6, 1.9, 2.1, 'lilac', 1.9)):
            pts = [(-w0, r0), (w0, r0), (w1, r1), (0, r1 + 0.9), (-w1, r1)]
            slab(pts, (x, y, 14 + i * 0.5 + d), 0.9, m[mat], bevel=0.3, turn=-a)
        spike((x + math.sin(t) * 17.4, y + math.cos(t) * 17.4, 14 + i * 0.5), (math.sin(t), math.cos(t), 0), 0.9, 3.4, m['pale'], spin=i)
    ball((x, y, 19), 1.9, m['teal'], (1, 1, 0.7))


# ---------------------------------------------------------------- the heart, and small things

def beating(m, k, glow, out=False):
    """The clear amethyst. Three sizes, brighter as it swells."""
    c = (0, 42.6)
    T.heart(0.5 + c[0] / 100, 1 - (c[1] - 0.6) / 100, 0.17 * k, '#B266F5' if not out else '#B873FA', d=18 * R.U, strength=glow, halo=1.5)


def flower(m):
    for i in range(7):
        a = math.tau * i / 7
        spike((0, 45, 0), (math.cos(a), math.sin(a), 0.35), 1.3, 5.2, m[('pale', 'mid')[i % 2]], spin=i)
    ball((0, 45, 2), 1.5, m['cream'])


def chip(m):
    stone(900, (0, 45, 0), (2.6, 2.0, 2.0), m['skin'], n=16, square=0.9, bevel=0.3)
    spike((0.4, 45.6, 1), (0.5, 1, 0.3), 1.0, 3.6, m['mid'])


def note(m):
    """A drop of sound: what she throws when she sings."""
    ball((-1.5, 43, 0), 2.2, m['mid'], (1.2, 0.9, 0.7), turn=20)
    pipe([(0.7, 43.6, 0), (0.7, 51, 0)], 0.55, m['mid'])
    pipe([(0.7, 51, 0), (2.6, 49.6, 0), (3.4, 47.4, 0)], 0.7, m['mid'], [1.2, 0.9, 0.3])
    halo(0, 46, 5, VIOLET, 0.5)


# ---------------------------------------------------------------- everything, by name

SAME = {'loose4': dict(of='loose3', at=(21.6, 68.4), parent='head', z=51), 'loose6': dict(of='loose5', at=(29.5, 84), parent='head', z=11)}
CRACKS = {'plate%d' % i: 'crack%d' % i for i in range(1, 7)}
SLOTS = {'eyes': 'eyesOpen', 'mouth': 'mouthShut', 'handL': 'openL', 'handR': 'openR', 'beat': 'heartS',
         **{'crest%d' % i: 'crest%dOff' % i for i in range(1, 5)}}


def build():
    R.begin(bounce='#24505A', key=0.92, rim=0.42)
    m = stuff()
    with part('legs', (0, 0), None, 18):
        gown(m)
    with part('body', WAIST, None, 20):
        bodice(m)
    for i, (n, k, g) in enumerate((('S', 0.84, 0.22), ('M', 0.95, 0.32), ('L', 1.08, 0.46))):
        with part('heart' + n, (0, 42.6), 'body', 22, cell='beat', line=2):
            beating(m, k, g)
    for n, s in ((1, -1), (2, 1)):
        with part('plate%d' % n, (s * 13.4, 44), 'body', 27):  # the joint is the hinge: turned or made narrow it opens like a door
            lobe(m, s)
    for n, s in ((5, -1), (6, 1)):
        with part('plate%d' % n, (s * 9, 29), 'body', 24):
            pannier(m, s, 80 + n)
    for n, s in ((3, -1), (4, 1)):
        with part('plate%d' % n, (s * SHOULDER[0], SHOULDER[1]), 'armUpL' if s < 0 else 'armUpR', 44, soft=True):  # it turns with the arm
            puff(m, s, 640 + n)
    with part('head', HEAD, 'body', 50):
        head(m)
        crown(m)  # rigid, so one picture with the head: she has many parts, and a frame may draw 32
    for i in range(4):
        for lit in (False, True):
            with part('crest%d%s' % (i + 1, 'On' if lit else 'Off'), CREST[i][:2], 'head', 51, cell='crest%d' % (i + 1), line=3):
                crest(m, i, lit)
    with part('pupils', (0, EYE[1]), 'head', 52, line=0):
        pupils(m)
    for mood in ('open', 'half', 'angry', 'hurt', 'dizzy', 'shut'):
        with part('eyes' + mood.capitalize(), (0, EYE[1]), 'head', 53, cell='eyes', line=2):
            lids(m, mood)
    for mood in ('shut', 'talk', 'roar', 'o'):
        with part('mouth' + mood.capitalize(), MOUTH, 'head', 54, cell='mouth', line=2):
            mouth(m, mood)
    for side, s in (('L', -1), ('R', 1)):
        with part('armUp' + side, (s * SHOULDER[0], SHOULDER[1]), 'body', 40, soft=True):
            upper(m, s)
        with part('armLow' + side, (s * ELBOW[0], ELBOW[1]), 'armUp' + side, 62, soft=True):
            lower(m, s)
        with part('open' + side, (s * WRIST[0], WRIST[1]), 'armLow' + side, 64, cell='hand' + side, soft=True):
            hand(m, s)
        with part('fist' + side, (s * WRIST[0], WRIST[1]), 'armLow' + side, 64, cell='hand' + side, soft=True):
            fist(m, s)
        with part('loose%d' % (1 if s < 0 else 2), (s * ELBOW[0], ELBOW[1]), 'armUp' + side, 38, soft=True):  # behind the arm: the elbow must stay in sight
            sleeve(m, s)
    with part('fan', (WRIST[0], WRIST[1] - 9), 'handR', 63, soft=True):
        fan(m)
    with part('loose3', (-21.6, 68.4), 'head', 51, line=3):
        earring(m)
    with part('loose5', (-29.5, 84), 'head', 11, line=2):
        strand(m)
    with part('blow', (0, 45), None, 90, soft=True):
        blow(m)
    for state in ('Whole', 'Cracked', 'Open'):
        with part('core' + state, (0, 45), None, 95, cell='core', line=3):
            M.core(m, state.lower())
    with part('heart', (0, 42.6), None, 92, cell='prop'):
        beating(m, 1.5, 0.4, True)
    with part('flower', (0, 45), None, 92, cell='prop', line=3):
        flower(m)
    with part('chip', (0, 45), None, 92, cell='prop', line=3):
        chip(m)
    with part('note', (0, 45), None, 92, cell='prop', line=3):
        note(m)


def after(k):
    """What is drawn from finished pictures: violet cracks on the twins, and the lights for the dark phase (half size, additive)."""
    d = R.folder('amethyst', k)
    for i, (a, b) in enumerate(CRACKS.items()):
        src = Image.open(os.path.join(d, a + '.png')).convert('RGBA')
        img = R.crack(src, 31 + i * 7, k, hot='#FFC860')
        # the shared drawing knows only fire: turn its orange to violet where it drew
        old, new = np.asarray(src).astype(float), np.asarray(img).astype(float)
        w = np.clip(np.abs(new - old)[..., :3].max(axis=2, keepdims=True) / 60, 0, 1)
        cool = np.dstack([new[..., 0] * 0.86, new[..., 2] * 0.35 + new[..., 1] * 0.42, new[..., 0]])
        new[..., :3] = new[..., :3] * (1 - w) + cool * w
        Image.fromarray(new.round().astype(np.uint8), 'RGBA').save(os.path.join(d, b + '.png'))
        with open(os.path.join(d, a + '.json')) as f:
            j = json.load(f)
        j['cell'], j['parent'] = a, None
        with open(os.path.join(d, b + '.json'), 'w') as f:
            json.dump(j, f)
    # the hands' lights are round, for they are laid on where the hand is, whichever way it is turned
    n = round(130 * k)
    yy, xx = np.mgrid[0:n, 0:n] / (n / 2) - 1
    rr = np.hypot(xx, yy)
    ray = 0.5 + 0.5 * np.cos(np.arctan2(yy, xx) * 6)
    lum = np.clip(np.exp(-(rr / 0.42) ** 2) * 0.8 + np.exp(-(rr / 0.2) ** 2) * 0.35 + ray ** 6 * np.exp(-(rr / 0.55) ** 2) * 0.22, 0, 1) * np.clip((1 - rr) * 4, 0, 1)
    hue = np.array([154, 80, 245], float) + (255 - np.array([154, 80, 245], float)) * np.clip(np.exp(-(rr / 0.26) ** 2), 0, 1)[..., None] * 0.6
    hand_ = Image.fromarray(np.dstack([hue, lum * 255]).round().astype(np.uint8), 'RGBA')
    for b in ('glowHandL', 'glowHandR'):
        hand_.save(os.path.join(d, b + '.png'))
        with open(os.path.join(d, b + '.json'), 'w') as f:
            json.dump(dict(joint=[n / 2, n / 2], at=[0, 45], parent=None, z=95, cell='prop'), f)
    src = Image.open(os.path.join(d, 'heartL.png')).convert('RGBA')
    with open(os.path.join(d, 'heartL.json')) as f:
        j = json.load(f)
    pad = round(48 * k)
    big = Image.new('RGBA', (src.width + 2 * pad, src.height + 2 * pad))
    big.paste(src, (pad, pad))
    al = big.getchannel('A')
    soft = np.asarray(al.filter(ImageFilter.GaussianBlur(20 * k))).astype(float) / 255
    rim = np.asarray(ImageChops.subtract(al, al.filter(ImageFilter.GaussianBlur(7 * k)))).astype(float) / 255
    lit = np.asarray(big.convert('L')).astype(float) / 255 * np.asarray(al) / 255
    h, w = soft.shape
    yy, xx = np.mgrid[0:h, 0:w]
    fade = np.clip(np.minimum.reduce([xx, yy, w - 1 - xx, h - 1 - yy]) / pad, 0, 1) ** 1.5
    c = np.array([166, 80, 245], float)
    rgb = c + (255 - c) * np.clip(rim * 1.1 + lit * 0.2, 0, 1)[..., None] * 0.5
    out = Image.fromarray(np.dstack([rgb, np.clip((soft * 0.6 + rim * 0.9 + lit * 0.3) * fade, 0, 1) * 255]).round().astype(np.uint8), 'RGBA')
    out.resize((w // 2, h // 2), Image.LANCZOS).save(os.path.join(d, 'glowHeart.png'))
    j.update(joint=[(v + pad) / 2 for v in j['joint']], cell='prop', parent=None)
    with open(os.path.join(d, 'glowHeart.json'), 'w') as f:
        json.dump(j, f)


def trophy(preview=None):
    """The shelf's bust: her face in bronze, her skin in stone, the crystals cast with it. 192 px."""
    def bust():
        T.dim(key=0.95, rim=0.55, back=0.6)
        m = stuff()
        bronze = B.cut('bronze', '#B9763A', '#FFD79A', '#6B3A1C', rough=0.34, coat=0.3, metal=0.7, mottle=0.45, worn=0.7)
        dark = B.cut('bronze dark', '#7A4726', '#D59A5C', '#3E2214', rough=0.38, coat=0.2, metal=0.7, mottle=0.5, worn=0.6)
        light = B.cut('bronze light', '#D79A52', '#FFE7B8', '#8E5A2C', rough=0.28, coat=0.3, metal=0.8, mottle=0.3, worn=0.6)
        rock = B.cut('bust stone', '#7C7480', '#CFC8D2', '#4A4350', rough=0.6, coat=0.1, mottle=0.5, worn=0.5)
        m.update(face=bronze, skin=rock, dark=dark, cream=light, agate=dark, lilac=bronze, lid=dark, plum=dark, blush=bronze, white=light, teal=light, moss=rock,
                 gem=dark, mid=light, pale=bronze, night=dark, gold=light)
        head(m)
        for i, (x, lean, h) in enumerate(((-4.3, -0.22, 18.5), (-1.55, -0.07, 22), (1.55, 0.07, 22), (4.3, 0.22, 18.5))):  # without the horns, so that the face is as large as the shelf allows
            spike((x, 80, -2), (lean, 1, 0.12), 2.5, h, m['mid' if i % 2 else 'pale'], spin=0.26, shoulder=0.72)
        lids(m, 'half')
        for s in (-1, 1):
            T._disc(EYE[2] * R.U * 1.03, 0.34, m['deep']).matrix_world = R.face(s * EYE[0], EYE[1], ED) @ Matrix.Rotation(0.12, 4, 'X')
        mouth(m, 'shut')
    T.HEAD[4] = bust
    path = T.render(4, 'trophy', preview)
    if not preview:
        img = Image.open(path).convert('RGBA').resize((192, 192), Image.LANCZOS)
        img.save(path, 'WEBP', quality=88, method=6, alpha_quality=90)
        print(path, os.path.getsize(path))


# ---------------------------------------------------------------- the arena: a grotto built like an opera house

LIGHTS = [(-45, 11, 5.6), (-35, 6.6, 4.4), (-25.5, 4.6, 3.8), (-16, 3.6, 3.4), (-6, 3.0, 3.1), (4, 3.2, 3.2), (14, 3.4, 3.3), (24, 4.8, 3.9), (34.5, 6.8, 4.5), (45.5, 11.5, 5.8)]


def mushroom(m, x, y, r, d):
    """A footlight: a cap that glows from below."""
    cable([(x + r * 0.2, y - r * 2.6, d), (x + r * 0.1, y - r, d), (x, y, d)], r * 0.3, m['stem'], [1.3, 1, 0.8])
    turned((x, y - r * 0.15, d), [(r * 0.2, 0), (r * 0.98, -0.02 * r), (r * 1.02, r * 0.1), (r * 0.9, r * 0.42), (r * 0.55, r * 0.72), (0.01, r * 0.82)], m['cap'], (0, 1, 0.16), seg=40)
    turned((x, y - r * 0.24, d), [(r * 0.3, -r * 0.2), (r * 0.92, 0), (r * 0.92, 0.06 * r), (0.1, 0.08 * r)], m['gill'], (0, 1, 0.16), seg=40)
    for a, b, k in ((-0.45, 0.42, 0.13), (0.1, 0.56, 0.17), (0.5, 0.34, 0.11)):
        ball((x + a * r, y + b * r, d + r * 0.72), r * k, m['spot'], (1, 0.8, 0.5), seg=14)


def glow_layer():
    """The footlights' light: pulses on the beat, and is the only lamp of the dark phase. Small, because it is soft."""
    w, h = 384, 672
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = (xx / w - 0.5) * 100, (1 - yy / h) * 175
    dark = 1 - np.clip(np.exp(-np.maximum(0, y - 12) / 17) * 0.4, 0, 1)
    for lx, ly, r in LIGHTS:
        d2 = (x - lx) ** 2 + ((y - ly) * 1.1) ** 2
        dark *= 1 - 0.75 * np.exp(-d2 / (r * r * 1.5))
        dark *= 1 - 0.32 * np.exp(-((x - lx * 1.05) ** 2 / (r * r * 5) + (y - ly - 13) ** 2 / 340))
    a = np.clip(1 - dark, 0, 0.85) * 0.75
    a *= np.clip((95 - y) / 60, 0, 1)
    rgb = np.stack([70 + 110 * a, 215 + 30 * a, 175 + 40 * a], axis=2)
    path = os.path.join(R.SHEETS, 'amethyst_glow.webp')
    Image.fromarray(np.dstack([rgb, a * 255]).round().astype(np.uint8), 'RGBA').save(path, 'WEBP', quality=80, method=6)
    print(path, os.path.getsize(path))


def balcony(m, s, x, y, w, d, seed):
    """A box of the opera: a rounded parapet of stone, small crystals along it, a dark door with a lamp behind."""
    up = (0, 1, 0)
    c = (s * x, y, d)
    slab(rounded([(-w * 0.62, 0), (w * 0.62, 0), (w * 0.62, 11), (w * 0.3, 16), (-w * 0.3, 16), (-w * 0.62, 11)], 2.5), (c[0], y + 1, d - 3), 3, m['hollow'], bevel=0.4)
    turned(c, [(w * 0.4, -8), (w * 0.7, -4.5), (w * 0.98, -1), (w, 0), (w, 4.4), (w * 1.04, 4.6), (w * 1.04, 6), (w * 0.9, 6)], m['col'], up, seg=40)
    for i in range(7):
        a = -1.2 + 0.4 * i
        q = (c[0] + math.sin(a) * w * 0.98, y + 1.6, d + math.cos(a) * w * 0.98)
        ball(q, 1.15, m['lamp'] if i % 3 == 0 else m['teal'], (1, 1.3, 0.6), seg=14)
    for i in range(3):
        spike((c[0] + (i - 1) * w * 0.5, y - 5, d + w * 0.5), ((i - 1) * 0.2, -1, 0), 1.5, 6.5 - abs(i - 1) * 2, m['far'], spin=i)
    halo(c[0], y + 6, w * 1.2, '#4FE0C0', 0.18)


def arena(name, k):
    if name == 'glow':
        return glow_layer()
    R.begin(bounce='#1C4A44', key=0.42, rim=0.26)
    m = stuff()
    cool = dict(rough=0.62, coat=0.1, mottle=0.6, scale=0.8, worn=0.5)
    mossy = dict(rough=0.75, coat=0.05, mottle=0.7, scale=1.1, worn=0.3, bump=0.3)
    m['wall'] = B.cut('wall', '#1E3F40', '#3F6C66', '#0F2324', **cool)
    m['col'] = B.cut('col', '#2C5A58', '#6A9C90', '#15302F', **cool)
    m['cloth'] = B.cut('cloth', '#1C4642', '#55897C', '#0C2422', **cool)
    m['near'] = B.cut('near', '#1D3A36', '#588A74', '#0B1A18', **mossy)
    m['pave'] = B.cut('pave', '#3E5E5A', '#8DAEA2', '#1D3533', rough=0.4, coat=0.35, mottle=0.5, scale=0.9, worn=0.5)
    m['line'] = B.cut('inlay', '#93A89C', '#D5E2D4', '#5F7A70', rough=0.4, coat=0.4, mottle=0.4)
    m['green'] = B.cut('green', '#3F8058', '#97CE8C', '#1F4E3A', **mossy)
    m['far'] = rig.material('far', '#2E8F88', rough=0.3, coat=0.4, emit='#2E8F88', emit_strength=0.16)
    m['hollow'] = rig.material('hollow', '#071614', rough=0.9)
    m['lamp'] = T.glow('#8CF0D2', 0.9)
    m['stem'] = B.cut('stem', '#B9CFC0', '#EDF7EC', '#7E9C90', rough=0.5, coat=0.3)
    m['cap'] = B.cut('cap', '#2FA394', '#A6F2DC', '#14645E', rough=0.3, coat=0.6, mottle=0.4, glow=0.35)
    m['gill'], m['spot'] = T.glow('#C6FFE8', 1.3), T.glow('#D8FFF0', 0.8)
    rnd = random.Random({'back': 5, 'mid': 6, 'front': 9}[name])
    if name == 'back':
        # the cave's wall bends round a dark stage; three rows of boxes rise at the sides
        for i in range(21):
            x = -52 + i * 5.2
            a = abs(x) / 52
            tall = 26 + 22 * a + rnd.uniform(-7, 7)
            turned((x + rnd.uniform(-1, 1), 24, -48 + 14 * a), [(5.4, 0), (4.6, tall * 0.35), (3.3, tall * 0.7), (2.0, tall * 0.92), (0.6, tall)], m['wall'], (0, 1, 0), seg=18)
            h = 40 - 26 * (1 - a) + rnd.uniform(-5, 9)
            turned((x + rnd.uniform(-1, 1), 180, -40 + 12 * a), [(4.4, 0), (3.4, h * 0.4), (1.9, h * 0.75), (0.3, h)], m['wall'], (0, -1, 0), seg=16)
        # the arch over the stage: ribs of stone with a crystal as its keystone
        for i in range(21):
            t = math.radians(-6 + 192 * i / 20)
            stone(300 + i, (math.cos(t) * 35, 92 + math.sin(t) * 50, -44), (4.6, 4.0, 5), m['col'], n=24, square=0.66, bevel=0.8, turn=math.degrees(t) + 90)
        for i, l in enumerate((-0.5, 0, 0.5)):
            spike((l * 7, 139, -38), (l * 0.7, -1, 0.1), 2.6, 13 - abs(l) * 8, m['far'], spin=i)
        for s in (-1, 1):
            for i, (x, y, w, d) in enumerate(((31.5, 70, 7.0, -34), (32.5, 95, 7.0, -33), (46, 60, 9.5, -24), (47, 116, 9, -20))):
                balcony(m, s, x, y, w, d, i)
            B.lamp(P(s * 42, 72, 4), (0.35, 1, 0.8), 14, 0.5)
            B.lamp(P(s * 42, 126, 4), (0.35, 1, 0.8), 10, 0.5)
        R.layer('amethyst', 'back', k, soft=1.5, budget=50_000, room=('#0B1D1D', '#122C2B', '#16302C'))
    elif name == 'mid':
        # a round stage of banded stone
        up = Vector((0, 0, 1))
        c = P(0, R.FLOOR - 3, -8)
        T.lathe(c - up * 9 * R.U, up, [(r * R.U, h * R.U) for r, h in ((56, 0), (60, 4), (60, 8), (58.5, 9))], m['pave'], 96)
        for r0, mat, lift in ((52, 'line', 0.3), (49.5, 'near', 0.5), (46, 'line', 0.7), (44, 'pave', 0.9)):
            T.lathe(c + up * 0.02 * R.U, up, [(r0 * R.U, 0), (r0 * R.U, lift * R.U)], m[mat], 96)
        for i in range(28):
            a = math.tau * i / 28
            B.orb(c + Vector((math.cos(a) * 55.6, math.sin(a) * 55.6, 0.2)) * R.U, 1.2 * R.U, m['teal'], (1, 1, 0.6))
        # the curtain: folds of flowstone drawn aside and tied
        for s in (-1, 1):
            n = 11
            for i in range(n):
                u = i / (n - 1)
                top, tie, foot = 56 - 45 * u, 55 - 13.5 * u, 57 - 19 * u
                z = -6 + 10 * u + (1.8 if i % 2 else 0)
                pts = [(s * top, 182, z), (s * (top * 0.94 + tie * 0.06 + 1.5 * u), 150, z), (s * (top * 0.45 + tie * 0.55), 116, z), (s * tie, 86, z + 2), (s * (tie * 0.6 + foot * 0.4), 66, z), (s * foot, 38 - 3 * u, z)]
                cable(pts, 3.5, m['cloth'], [1.15, 1.1, 0.95, 0.62, 0.9, 1.1])
                if i == n - 1:  # the hem with its drops
                    q = [(px - s * 3.2, py, pz + 1.4) for px, py, pz in pts]
                    cable(q, 0.9, m['line'], [1, 1, 1, 0.8, 1, 1])
                    sm = T.smooth([Vector(p) for p in q], 6)
                    for j in range(3, len(sm) - 2, 2):
                        spike((sm[j].x - s * 0.6, sm[j].y, sm[j].z + 0.5), (-s * 0.35, -1, 0), 1.0, 4.2, m['far'], spin=j)
            ring((s * 48.6, 86, 3), 8.4, 1.7, m['line'], (s * 0.2, 1, 0.45))
            ball((s * 42.4, 84.4, 10), 2.3, m['teal'], (1, 1, 0.8))
            for i, (x, y, r) in enumerate(((50, 33, 5.5), (43, 31, 4), (54, 40, 5))):
                stone(360 + i, (s * x, y, 6 + i * 3), (r, r * 0.7, r), m['near'], n=30, square=0.8, bevel=0.9)
                for j in range(4):
                    ball((s * x + rnd.uniform(-1, 1) * r * 0.6, y + r * 0.62, 6 + i * 3 + r * 0.4), r * 0.34, m['green'], (1.3, 0.6, 1), seg=14)
            B.lamp(P(s * 34, 34, 34), (0.45, 1, 0.82), 8, 0.4)
        # the still pool round the stage
        water = rig.material('water', '#0C4B4A', rough=0.08, coat=1.0, emit='#0C4B4A', emit_strength=0.12)
        T.lathe(P(0, 15, 0), up, [(130 * R.U, 0), (130 * R.U, 0.2 * R.U)], water, 96)
        R.layer('amethyst', 'mid', k, budget=54_000, stand_on=True)
    else:
        for i, (x, y, r) in enumerate(LIGHTS):
            mushroom(m, x, y, r, 22 + (i % 2) * 3)
            halo(x, y - r * 0.4, r * 2.2, '#8CF5D8', 0.4)
            if i in (0, 1, 8, 9):
                s = -1 if x < 0 else 1
                mushroom(m, x - s * r * 1.25, y - r * 0.9, r * 0.45, 30)
        for i in range(17):
            x = -50 + 6.25 * i
            y = -3.4 + 7.0 * (abs(x) / 50) ** 2.4
            stone(470 + i, (x, y + rnd.uniform(-0.7, 0.7), 16), (4.8, 3.6, 4), m['near'], n=22, bevel=0.6)
            for j in range(3):
                ball((x + rnd.uniform(-3, 3), y + 2.6 + rnd.uniform(-0.5, 0.6), 18), rnd.uniform(1.0, 1.7), m['green'], (1.4, 0.7, 1), seg=14)
        for s in (-1, 1):  # hanging stones in the upper corners, wet at their ends
            for i, (x, h, r) in enumerate(((49, 34, 5.5), (41.5, 20, 4.2), (35, 11, 3.2), (54, 50, 5))):
                turned((s * x, 178, 20 + i), [(r, 0), (r * 0.74, h * 0.4), (r * 0.42, h * 0.75), (0.4, h)], m['near'], (0, -1, 0), seg=18)
                ball((s * x, 178 - h - 0.6, 20 + i), 0.9, m['teal'], (1, 1.4, 1), seg=14)
        R.layer('amethyst', 'front', k, budget=44_000)


if __name__ == '__main__':
    job = sys.argv[1]
    if job == 'twins':
        after(float(sys.argv[2]))
    elif job == 'trophy':
        trophy(*sys.argv[2:3])
    elif job == 'arena':
        arena(sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 1.0)
    else:
        R.main('amethyst', build, SLOTS, None, SAME)
