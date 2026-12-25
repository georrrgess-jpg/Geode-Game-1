"""The first four Titans: src/assets/titan/{1,2,3,4}[-hurt|-broken].webp and trophy-{1,2,3,4}.webp.

    python art/titans_a.py <tier> [idle|hurt|broken|trophy ...] [--preview DIR]

All states of a Titan are built from the same seeds, so the game can fade from one to the next.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import titans_lib as T  # noqa: E402  (loads bpy, which the next two need)
import bmesh  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402
from titans_lib import P, TAU, TOWARD, UP, V, boulder, mesh_obj, round_stone  # noqa: E402

UPRIGHT = Vector((0, 0, 1))


def mood_of(state):
    return {'idle': 'calm', 'hurt': 'hurt', 'broken': 'dazed'}[state]


# ---------------------------------------------------------------- 2, The Basalt Colossus

SLATE = dict(color='#40699A', dark='#1B355A', light='#9CC8EA', rough=0.32, coat=0.65, bump=0.12, scale=1.6, grain=0.4)
AMBER = '#FFA51E'


def slate():
    return T.rock('slate', **SLATE)


def slate_moss():
    return T.rock('slate moss', **{**SLATE, 'color': '#4A7096'}, top=('#74C93A', 0.6))


def slate_pale():
    return T.rock('slate pale', '#6C9AC6', '#3A618E', '#C4E2F6', rough=0.3, coat=0.65, bump=0.12, scale=1.6, grain=0.3)


def moss():
    return T.rock('moss', '#5DAE30', '#34701F', '#9FD850', rough=0.7, coat=0.05, bump=0.9, scale=7.0)


def slate_dark():
    return T.rock('slate dark', '#2B4766', '#142438', '#7BA3C4', rough=0.34, coat=0.6, bump=0.12, scale=1.6, grain=0.4)


def hex_plate(u, v, r, d=None, turn=0.0, mat=None):
    """A polished basalt hexagon on the body, the seat of a weak spot."""
    if d is None:
        d = T.depth(u, v, r * 0.5)
    T.plate(T.ngon(6, r * V * 1.12, turn), u, v, d + 0.02, 0.16, T.paint('#1B2438', 0.4, 0.4), bevel=0.05)
    return T.plate(T.ngon(6, r * V, turn), u, v, d + 0.06, 0.2, mat or slate(), bevel=0.05)


def bundle(cols, r, seed, mats, top=0.0, green=0.0):
    """Upright columns: cols = [(u, v top, v foot, d)], jittered so no two ends line up. green = the share with a moss cap."""
    rnd = random.Random(seed)
    out = []
    for u, v0, v1, d in cols:
        v0 += rnd.uniform(-1, 1) * top
        foot = P(u, v1, d)
        h = (v1 - v0) * V / math.cos(math.radians(T.TILT))
        rr = r * rnd.uniform(0.96, 1.05)
        out.append(T.prism(foot, UPRIGHT, rr, h, rnd.choice(mats), bevel=0.035, spin=0.0))
        if rnd.random() < green:
            T.prism(foot + UPRIGHT * (h - 0.035), UPRIGHT, rr * 1.03, 0.06, moss(), bevel=0.028)
    return out


def basalt_head(state, seed=20):
    """A bundle of columns for a skull, an underslung jaw and a brow like a ledge."""
    mood = mood_of(state)
    s, sm, dk, pale = slate(), slate_moss(), slate_dark(), slate_pale()
    droop = 0.012 if state == 'broken' else (0.006 if state == 'hurt' else 0.0)
    # the skull, columns of uneven height that end as a crown
    cols = [(0.5, 0.045, 0.34, 0.42), (0.435, 0.075, 0.34, 0.4), (0.565, 0.085, 0.34, 0.4), (0.385, 0.125, 0.32, 0.26),
            (0.615, 0.118, 0.32, 0.26), (0.47, 0.03, 0.3, 0.18), (0.535, 0.055, 0.3, 0.2)]
    bundle([(u, a + droop, b + droop, d) for u, a, b, d in cols], 0.118, seed, [s, sm], green=0.45)
    # the face block and jaw
    T.plate([(-0.29, 0.2), (0.29, 0.2), (0.31, 0.0), (0.24, -0.16), (-0.24, -0.16), (-0.31, 0.0)], 0.5, 0.255 + droop, 0.45, 0.34,
            dk, bevel=0.06)
    T.plate([(-0.36, 0.09), (-0.3, 0.17), (0.3, 0.17), (0.36, 0.09), (0.33, -0.13), (0.2, -0.21), (-0.2, -0.21), (-0.33, -0.13)],
            0.5, 0.37 + droop, 0.5, 0.42, pale, bevel=0.07)
    for i, x in enumerate((-0.24, 0.0, 0.24)):  # the chin is three column ends
        T.plate(T.ngon(6, 0.105, math.pi / 6), 0.5 + x / V, 0.42 + droop, 0.68, 0.14, s if i == 1 else pale, bevel=0.03)
    for side in (-1, 1):
        T.eye(0.5 + side * 0.054, 0.245 + droop, 0.046, '#FFE14A', mood, {'calm': dk, 'hurt': pale}.get(mood, s), side, lidded=0.3, slant=0.4, look=(0, -0.06), d=0.62)
    T.mouth(0.5, 0.345 + droop, 0.15, mood, tone='grumpy', d=0.74, teeth=2)
    # the brow: two leaning ledges of columns laid on their sides
    for side in (-1, 1):
        def ledge(size, side=side):
            o = T.plate([(-0.5, -0.36), (-0.42, 0.42), (0.44, 0.5), (0.5, -0.2), (0.1, -0.5)], 0.5, 0.5, 0, 1.0, pale, bevel=0.0)
            for vert in o.data.vertices:  # stand it up the way brow() expects: x along, z up
                x, y, z = vert.co
                vert.co = (x * -side if side < 0 else x, -z, y)
            o.modifiers.new('b', 'BEVEL').width = 0.09
            o.modifiers[-1].segments = 3
            return o
        T.brow(0.5 + side * 0.062, 0.182 + droop, 0.135, 0.056, s, mood, side, slant=0.3, d=0.78, make=ledge, thick=0.2)


def lighthouse(u, v, d, k, lit=True):
    """The tiny lamp on its shoulder: striped, with a brass gallery."""
    p = P(u, v, d)
    white, red = T.paint('#FFF6E4', 0.3), T.paint('#E4502E', 0.3)
    r = [0.115, 0.104, 0.093, 0.083, 0.074]
    for i in range(4):
        T.lathe(p + UPRIGHT * 0.09 * i * k, UPRIGHT, [(r[i] * k, 0), (r[i + 1] * k, 0.09 * k)], red if i % 2 else white)
    top = p + UPRIGHT * 0.36 * k
    T.lathe(top, UPRIGHT, [(0.1 * k, 0), (0.108 * k, 0.015 * k), (0.1 * k, 0.03 * k)], T.brass())
    T.lathe(top + UPRIGHT * 0.03 * k, UPRIGHT, [(0.055 * k, 0), (0.055 * k, 0.09 * k)],
            T.glow('#FFD36A', 2.6) if lit else T.paint('#6B5A3A', 0.3))
    for i in range(6):
        a = TAU * i / 6
        T.prism(top + Vector((math.cos(a) * 0.065 * k, math.sin(a) * 0.065 * k, 0.03 * k)), UPRIGHT, 0.008 * k, 0.09 * k, T.brass(),
                bevel=0)
    T.lathe(top + UPRIGHT * 0.12 * k, UPRIGHT, [(0.09 * k, 0), (0.085 * k, 0.015 * k), (0.012 * k, 0.1 * k)], red)
    T.sphere(top + UPRIGHT * 0.225 * k, 0.018 * k, T.brass(), seg=16)
    if lit:
        T._glows.append((u, v - 0.42 * k / V, 0.09 * k, '#FFC45A', 0.8))


def foam(seed, n=26, v=0.945):
    rnd = random.Random(seed)
    m = T.keep_mat('foam', lambda: T.rig.material('foam', '#F2FBFF', rough=0.35, coat=0.4, emit='#CFEFFF', emit_strength=0.12))
    sea = T.paint('#2FA9C4', 0.12, 1.0)
    for i in range(n):
        u = 0.09 + 0.82 * (i + rnd.uniform(-0.3, 0.3)) / (n - 1)
        edge = abs(u - 0.5) / 0.42
        k = rnd.uniform(0.045, 0.085) * (1.05 - 0.4 * edge)
        T.sphere(P(u, v - 0.012 * edge + rnd.uniform(-0.008, 0.012), 0.85 + rnd.uniform(-0.1, 0.1)), k, m, (1.2, 1, 0.85), seg=20)
    for i in range(12):
        u = 0.12 + 0.76 * i / 11
        T.sphere(P(u, v + 0.004, 0.72), 0.1, sea, (1.5, 1, 0.5), seg=20)


def basalt(state):
    s, sm, dk = slate(), slate_moss(), slate_dark()
    a = T.anchors(2)
    beaten = state == 'broken'
    part = 0.034 if beaten else 0.0

    # torso: a wedge of columns, wide under the arms and narrow at the hips; the front of it falls away when beaten
    cols = []
    for row, d in ((0, -0.35), (1, -0.1), (2, 0.14)):
        for i in range(-4, 5):
            x = (i + 0.5 * (row % 2)) * 0.06
            if abs(x) > 0.2:
                continue
            if beaten and row and abs(x) < 0.1:
                continue
            foot = 0.80 - 0.05 * row if abs(x) < 0.09 else (0.70 - 0.03 * row if abs(x) < 0.13 else 0.5)
            cols.append((0.5 + x + math.copysign(part, x) * (abs(x) > 0.01), 0.34, foot, d))
    bundle(cols, 0.112, 21, [s, dk, s], top=0.012)
    for side in (-1, 1):
        cx = 0.5 + side * (0.2 + part * 0.7)
        drop = 0.018 if beaten else 0.0
        # shoulders: two storeys of columns, tallest in the middle
        cols = []
        for dx, v0, v1, d in ((-0.085, 0.215, 0.40, 0.05), (-0.03, 0.165, 0.42, 0.12), (0.035, 0.135, 0.43, 0.1),
                              (0.1, 0.165, 0.42, 0.04), (0.16, 0.215, 0.40, 0.0), (0.215, 0.275, 0.385, 0.02),
                              (0.005, 0.19, 0.41, 0.28), (0.07, 0.205, 0.40, 0.27), (-0.06, 0.26, 0.38, 0.26),
                              (0.135, 0.25, 0.41, 0.2), (0.19, 0.31, 0.40, 0.17)):
            cols.append((cx + side * dx, v0 + drop, v1 + drop, d))
        bundle(cols, 0.115, 22 + side, [sm, s, sm], top=0.008, green=0.6)
        # forearm: heavy columns, thicker towards the wrist, and a fist planted on the ground
        ex = 0.5 + side * (0.31 + part * 0.5)
        for dx, v0, v1, d, r, m in ((0, 0.43, 0.76, 0.3, 0.2, s), (0.056, 0.46, 0.74, 0.12, 0.165, dk),
                                    (-0.05, 0.47, 0.74, 0.1, 0.15, dk)):
            T.prism(P(ex + side * (dx + 0.012), v1, d), UPRIGHT + Vector((side * -0.05, 0, 0)), r * 1.12, (v1 - v0) * V, m, bevel=0.05,
                    taper=0.84, spin=math.pi / 6 if m is s else 0)
        T.prism(P(ex - side * 0.012, 0.52, 0.08), UPRIGHT + Vector((side * -0.12, 0, 0)), 0.17, 0.5, dk, bevel=0.05)
        fx, fv = ex + side * 0.018, 0.80
        T.prism(P(fx, fv + 0.095, 0.34), UPRIGHT, 0.31, 0.5, dk, bevel=0.08, spin=0)
        for k in range(3):  # three thick fingers of column, knuckles forward
            kx, low = fx + (k - 1) * 0.063, abs(k - 1) * 0.008
            T.plate([(-0.088, -0.13), (-0.05, -0.17), (0.05, -0.17), (0.088, -0.13), (0.088, 0.09), (0.045, 0.16), (-0.045, 0.16),
                     (-0.088, 0.09)], kx, fv + 0.03 + low, 0.6, 0.36, s, bevel=0.05)
            T.plate(T.ngon(6, 0.085, 0, 0.95, 0.8), kx, fv + 0.004 + low, 0.79, 0.06, sm if k == 1 else s, bevel=0.03)
        T.plate([(-0.07, -0.15), (0.07, -0.15), (0.09, 0.05), (0.0, 0.15), (-0.09, 0.05)], fx - side * 0.108, fv + 0.012, 0.52, 0.3, s,
                bevel=0.045, turn=side * -0.35)
        # short legs with the knees forward and broad feet
        lx = 0.5 + side * (0.155 + part * 0.4)
        T.prism(P(lx, 0.94, 0.3), UPRIGHT, 0.225, 0.66, s, bevel=0.05, spin=math.pi / 6)
        T.prism(P(lx - side * 0.045, 0.93, 0.12), UPRIGHT, 0.18, 0.62, dk, bevel=0.05)
        T.prism(P(lx, 0.965, 0.46), UPRIGHT, 0.3, 0.2, dk, bevel=0.06, spin=0)
    bundle([(0.44, 0.68, 0.84, 0.08), (0.5, 0.67, 0.87, 0.16), (0.56, 0.68, 0.84, 0.08)], 0.115, 27, [dk], top=0.0)
    if not beaten:  # light in the joints: there is something alive behind the stone
        for x, v0, v1 in ((-0.05, 0.63, 0.73), (0.05, 0.64, 0.74), (-0.345, 0.6, 0.72), (0.345, 0.61, 0.73), (-0.29, 0.61, 0.71),
                          (0.29, 0.6, 0.7), (-0.235, 0.31, 0.38), (0.235, 0.31, 0.38)):
            T.seam([(0.5 + x, v0 + (v1 - v0) * i / 9) for i in range(10)], '#FF8A14', 0.015, k=1.1)
    basalt_head(state)
    lighthouse(0.80 + part, 0.215 + (0.018 if beaten else 0), 0.2, 0.86, lit=not beaten)
    # a few amber crystals on the other shoulder
    for dx, h, t in ((-0.035, 0.27, -0.4), (0.0, 0.4, -0.1), (0.035, 0.24, 0.3)):
        T.crystal(P(0.185 - part + dx, 0.215, 0.12), UPRIGHT + Vector((t, 0, 0)), 0.065, h, T.gem(AMBER, 0.4))
    # plates and weak spots
    for i, (x, y) in enumerate(a):
        if beaten:
            if i == 0:
                continue
            x += part * (0.4 if y > 0.4 else 1.0) * (1 if x > 0.5 else -1)
            y += 0.018 if y < 0.4 else 0
        hex_plate(x, y, 0.085 if i else 0.1, turn=math.pi / 6 if i else 0)
        T.socket(x, y, AMBER, state)
    if beaten:
        basalt_core()
    if state == 'hurt':
        for i, (x, y) in enumerate(a):
            T.cracks(x, y, AMBER, n=6, length=0.15, seed=i)
        T.chips(s, 61, 9)
    foam(28)


def basalt_core():
    """The open chest: a hollow lined with amber, the heart in front and the chest plate in two halves."""
    s = slate()
    hollow = T.glow('#7A3408', 0.5)
    T.plate(T.ngon(24, 0.44, 0, 0.8, 1.05), 0.5, 0.575, -0.02, 0.1, hollow, bevel=0)
    rnd = random.Random(210)
    for i in range(22):
        t = TAU * i / 22
        u, v = 0.5 + math.cos(t) * 0.112, 0.575 + math.sin(t) * 0.155
        inward = P(0.5, 0.575, 0) - P(u, v, 0)
        T.crystal(P(u, v, 0.08), inward.normalized() * 0.75 + TOWARD, 0.055 * rnd.uniform(0.8, 1.3), 0.24 * rnd.uniform(0.7, 1.2),
                  T.gem('#F07A12' if i % 3 else '#FFB03A', 0.34))
    T.heart(0.5, 0.57, 0.19, '#FFB52E', d=0.42)
    T._keep.append((0.5, 0.575, 0.13))  # cracks stay on the rock, never across the opening
    for side in (-1, 1):  # half a chest plate hangs on either side
        half = [(0, 0.31), (0.06, 0.12), (-0.03, -0.02), (0.05, -0.16), (0, -0.31), (0.16, -0.29), (0.3, 0), (0.16, 0.29)]
        T.plate([(x * side, y) for x, y in half], 0.5 + side * 0.112, 0.575, 0.42, 0.14, s, bevel=0.035, turn=side * -0.22)
        T.cracks(0.5 + side * 0.165, 0.565, AMBER, n=3, length=0.1, size=0.01, seed=11)
        T.cracks(0.5 + side * 0.04, 0.755, AMBER, n=3, length=0.08, size=0.01, seed=6)
    for u, v, r, t in ((0.43, 0.925, 0.1, 0.5), (0.565, 0.93, 0.09, -0.8), (0.5, 0.945, 0.07, 0.1)):  # fallen column ends
        T.prism(P(u, v, 0.95), Vector((math.cos(t), -0.5, 0.25)), r, 0.26, slate_dark(), bevel=0.03)


T.BUILD[2] = basalt
T.HEAD[2] = lambda: basalt_head('idle')


# ---------------------------------------------------------------- 1, The River Warden

RIVER = '#22CDEB'


def river_rock():
    return T.rock('river rock', '#7F979C', '#43585F', '#C3D6D6', rough=0.42, coat=0.35, bump=0.16, scale=1.3, top=('#5FAE34', 0.62), grain=0.6)


def river_dark():
    return T.rock('river dark', '#5A7178', '#2E4148', '#9DB6BA', rough=0.4, coat=0.45, bump=0.14, scale=1.5, grain=0.6)


def river_pale():
    return T.rock('river pale', '#D9CDB2', '#A6997F', '#FBF3DE', rough=0.34, coat=0.5, bump=0.08, scale=1.2, grain=0.35)


def water(k=0):
    c = ('#2BB9E2', '#7FE4F6', '#E9FCFF')[k]
    return T.keep_mat(('water', k), lambda: T.rig.material('water%d' % k, c, rough=0.06, coat=1.0, emit=c, emit_strength=0.12))


def moss_heap(spots, seed, k=1.0):
    """Soft clumps of moss lying on whatever is under them."""
    rnd = random.Random(seed)
    for i, (u, v, r) in enumerate(spots):
        h = T.hit(u, v)
        d = h[0] if h else -0.1
        boulder(seed * 40 + i, r * k, moss(), P(u, v, d - r * 0.25), (1.2, 0.9, 0.72 + rnd.uniform(-0.1, 0.1)), rough=0.4, sub=4, freq=2.4)


def frog(u, v, d, k, mood):
    """The Warden's lodger."""
    skin = T.paint('#8ED12C', 0.2, 1.0)
    belly = T.paint('#F0F2B0', 0.3, 0.6)
    dark = T.line_mat()
    T.sphere(P(u, v, d), 0.17 * k, skin, (1.12, 0.95, 0.82))
    T.sphere(P(u, v + 0.018 * k, d + 0.07 * k), 0.125 * k, belly, (1.05, 0.9, 0.72))
    for s in (-1, 1):
        T.sphere(P(u + s * 0.05 * k, v + 0.03 * k, d + 0.02), 0.085 * k, skin, (1.3, 1, 0.75), seg=24)
        T.sphere(P(u + s * 0.036 * k, v + 0.043 * k, d + 0.16 * k), 0.04 * k, skin, (1.3, 1.2, 0.6), seg=20)
        e = P(u + s * 0.028 * k, v - 0.046 * k, d + 0.05 * k)
        T.sphere(e, 0.066 * k, skin, seg=24)
        T.sphere(e + TOWARD * 0.03 * k + UP * 0.006, 0.05 * k, T.paint('#FFFBEA', 0.15, 1.0), seg=24)
        T.sphere(e + TOWARD * 0.072 * k + UP * 0.004, (0.027 if mood == 'calm' else 0.015) * k, dark, seg=16)
    m = {'calm': [(-0.03, -0.002), (0, 0.008), (0.03, -0.002)], 'hurt': [(-0.022, 0.012), (0, 0.003), (0.022, 0.012)],
         'dazed': [(-0.022, 0.009), (0, 0.004), (0.022, 0.009)]}[mood]
    T.rope([P(u + x * k, v - 0.004 * k + y * k, d + 0.172 * k) for x, y in m], 0.009 * k, dark)


def reeds(seed, places):
    """Cattails and blades that stand up behind the head like a crown."""
    rnd = random.Random(seed)
    stalk, blade, head = T.paint('#7DB53A', 0.4, 0.4), T.paint('#4E9A34', 0.35, 0.5), T.rock('cattail', '#9A5A2A', '#6A3818', rough=0.7,
                                                                                             coat=0.1, bump=0.5, scale=9.0)
    for u, v0, v1, lean, tail in places:
        d = -0.2 + rnd.uniform(-0.1, 0.1)
        pts = [P(u + lean * t * t, v0 + (v1 - v0) * t, d) for t in (0, 0.35, 0.7, 1.0)]
        if tail:
            T.rope(pts, 0.018, stalk)
            axis = (pts[3] - pts[2]).normalized()
            T.rope([pts[3] - axis * 0.2, pts[3] - axis * 0.12, pts[3] - axis * 0.05], 0.052, head)
            T.rope([pts[3] - axis * 0.02, pts[3] + axis * 0.03], 0.013, stalk)
        else:
            T.rope(pts, 0.042, blade, [0.9, 1.0, 0.6, 0.08])


def beard(state, parted=0.0):
    """Water that falls from the lip to the pool: broad ropes of it, light on top of dark."""
    rnd = random.Random(12)
    k = 0.012 if state == 'hurt' else 0.0
    for i, (u0, u1, v1, r, m) in enumerate((
            (0.37, 0.345, 0.84, 0.085, 0), (0.60, 0.665, 0.86, 0.085, 0), (0.42, 0.40, 0.93, 0.1, 0), (0.555, 0.60, 0.93, 0.1, 0),
            (0.485, 0.50, 0.95, 0.12, 0), (0.395, 0.372, 0.89, 0.045, 1), (0.45, 0.445, 0.94, 0.055, 1), (0.52, 0.55, 0.94, 0.05, 1),
            (0.58, 0.635, 0.9, 0.045, 1), (0.47, 0.475, 0.92, 0.022, 2), (0.41, 0.385, 0.87, 0.02, 2), (0.545, 0.58, 0.9, 0.02, 2))):
        d0 = 0.92 + (0.05, 0.12, 0.15)[m]
        pts = []
        for j in range(5):
            t = j / 4
            wave = math.sin(t * 5 + i) * 0.007 + (k * math.sin(i * 2.1) if j else 0)
            pts.append(P(u0 + (u1 - u0) * t + wave, 0.695 + (v1 - 0.695) * t, d0 + 0.1 * math.sin(t * 2.4) - 0.05 * abs(u0 - 0.48) * 10))
        T.rope(pts, r, water(m), [0.75, 1.0, 1.0, 0.9, 0.55])
    for s in (-1, 1):  # the moustache: two streams that part under the nose
        out = [(0.485 + s * 0.02, 0.567), (0.485 + s * 0.07, 0.572), (0.485 + s * 0.13, 0.602), (0.485 + s * 0.165, 0.665)]
        T.rope([P(u, v, 1.02 - 0.35 * abs(u - 0.485)) for u, v in out], 0.058, water(1), [0.7, 1.0, 0.95, 0.25])
        T.rope([P(u, v - 0.006, 1.075 - 0.35 * abs(u - 0.485)) for u, v in out[:3]], 0.016, water(2), [0.6, 1.0, 0.4])
    white = T.keep_mat('foam', lambda: T.rig.material('foam', '#F2FBFF', rough=0.35, coat=0.4, emit='#CFEFFF', emit_strength=0.12))
    for i in range(20):
        u = 0.335 + 0.345 * i / 19
        T.sphere(P(u, 0.945 + rnd.uniform(-0.01, 0.008), 1.0), rnd.uniform(0.04, 0.075), white, (1.15, 1, 0.8), seg=20)


def pebble_face(state, blink=0.16):
    mood = mood_of(state)
    lid = T.rock('river lid', '#A9A48F', '#7C7966', '#D9D3BC', rough=0.35, coat=0.6, bump=0.08, scale=2.0)
    for side, u, v in ((-1, 0.358, 0.452), (1, 0.612, 0.448)):
        T.eye(u, v, 0.058, '#17A79C', mood, river_pale() if mood == 'hurt' else lid, side, lidded=blink, slant=-0.12, look=(0, -0.16), proud=0.42)
        T.brow(u + side * 0.008, v - 0.083, 0.155, 0.05, moss(), mood, side, slant=0.05, seed=31, thick=0.3)
    T.mouth(0.485, 0.63, 0.13, mood, tone='kind', teeth=0, d=1.06, inside='#5A2020')


def pebble(state):
    a = T.anchors(1)
    beaten = state == 'broken'
    shell, dark, pale = river_rock(), river_dark(), river_pale()
    T.dim(rim=0.62)  # its wet flank faces the rim light and burnt out white
    part = 0.03 if beaten else 0.0
    # the old boulder it lives in, and the smooth face of it
    back = round_stone(1101, 1.0, shell, P(0.5, 0.50, -0.3), (1.32, 1.0, 1.2), rough=0.14, cuts=9, sub=6)
    face = round_stone(1102, 1.0, pale, P(0.487, 0.575, 0.2), (0.99, 0.78, 0.99), rough=0.06, cuts=2, sub=6)
    if beaten:
        T.spread([back], 0.045, 0.545, 0.08, 0.6)
        gap = [(0.34, -0.1), (0.36, 0.09), (0.33, 0.15), (0.395, 0.205), (0.375, 0.255), (0.45, 0.295), (0.47, 0.37), (0.525, 0.32),
               (0.62, 0.31), (0.675, 0.255), (0.65, 0.195), (0.72, 0.14), (0.70, 0.07), (0.75, -0.1)]
        inside = T.paint('#0B4F6E', 0.3, 0.7)
        T.rift([back, face], gap, -0.5, inside)
        T.plate([((u - 0.55) * V, (0.2 - v) * V) for u, v in ((0.34, 0.24), (0.42, 0.19), (0.66, 0.19), (0.74, 0.23), (0.7, 0.32), (0.5, 0.36))],
                0.55, 0.2, -0.45, 0.1, inside, bevel=0)
    for i, (u, v, r) in enumerate(((0.1, 0.62, 0.2), (0.9, 0.52, 0.19), (0.13, 0.42, 0.13), (0.88, 0.36, 0.12))):  # plates of the shell
        round_stone(1110 + i, r, dark, P(u, v, 0.15), (1, 0.8, 1), rough=0.12, sub=4)
    # feet
    for side in (-1, 1):
        round_stone(1120 + side, 0.27, dark, P(0.5 + side * 0.235, 0.9, 0.55), (1.15, 1.1, 0.66), rough=0.1, sub=5)
        for k in range(3):
            round_stone(1130 + k, 0.085, pale, P(0.5 + side * 0.235 + (k - 1) * 0.055, 0.925, 0.83), (1, 0.9, 0.8), rough=0.06, sub=3)
    # stubby arms: the left hand on the belly, the right one lifted beside the cheek
    for side, pts, radii, hand in (
            (-1, [(0.09, 0.66, 0.25), (0.14, 0.75, 0.6), (0.26, 0.785, 0.85)], [0.85, 1.0, 0.95], a[6]),
            (1, [(0.895, 0.54, 0.2), (0.905, 0.63, 0.4), (0.875, 0.71, 0.62), (0.79, 0.645, 0.85)], [0.85, 0.92, 1.0, 0.95], a[4])):
        T.rope([P(*q) for q in pts], 0.19, shell, radii)  # both start inside the shoulder stone
        round_stone(1140 + side, 0.255, dark, P(*hand, 0.86), (1.04, 0.8, 0.98), rough=0.07, sub=5)
        for k in range(3):
            t = (k - 1) * 0.62 + (1.15 if side < 0 else math.pi - 0.5)
            round_stone(1150 + k, 0.115, pale, P(hand[0] + math.cos(t) * 0.082, hand[1] - math.sin(t) * 0.082, 0.9), (1, 0.9, 0.95),
                        rough=0.06, sub=3)
    # a nose worn round by the water, with a jewel of river crystal in it
    round_stone(1160, 0.25, dark, P(0.48, 0.505, 0.86), (1.0, 0.7, 0.96), rough=0.06, sub=5)
    pebble_face(state)
    beard(state)
    # a bead of stone clasps the beard
    round_stone(1170, 0.235, dark, P(0.55, 0.80, 1.02), (1.0, 0.7, 0.98), rough=0.07, sub=5)
    # moss on the crown, reeds behind it and a frog on top
    rim = [(0.18, 0.27, 0.15), (0.225, 0.215, 0.18), (0.3, 0.165, 0.2), (0.36, 0.13, 0.2), (0.415, 0.115, 0.19), (0.48, 0.105, 0.2),
           (0.55, 0.115, 0.21), (0.62, 0.125, 0.2), (0.68, 0.145, 0.2), (0.765, 0.185, 0.19), (0.815, 0.235, 0.17), (0.86, 0.29, 0.12),
           (0.34, 0.225, 0.13), (0.585, 0.19, 0.14), (0.14, 0.33, 0.1), (0.79, 0.31, 0.1)]
    if beaten:
        rim = [(u + (part if u > 0.585 else -part), v + 0.01, r) for u, v, r in rim if not 0.41 < u < 0.7]
    moss_heap(rim, 1180)
    crown = [(0.24, 0.2, 0.06, -0.05, True), (0.29, 0.16, 0.05, -0.05, False), (0.335, 0.15, 0.03, -0.015, True), (0.385, 0.13, 0.055, 0.01, False),
             (0.44, 0.13, 0.035, -0.02, False), (0.7, 0.15, 0.04, 0.03, True), (0.745, 0.17, 0.065, 0.05, False),
             (0.785, 0.2, 0.05, 0.055, True), (0.19, 0.25, 0.13, -0.05, False), (0.83, 0.25, 0.13, 0.05, False)]
    if beaten:
        crown = [(u + (part if u > 0.585 else -part), a_, b_ + 0.01, k, t) for u, a_, b_, k, t in crown if not 0.41 < u < 0.72]
    reeds(1190, crown)
    if beaten:
        frog(0.27, 0.125, 0.55, 0.95, 'dazed')
        rnd = random.Random(1195)
        for i, (u, v) in enumerate(((0.345, 0.185), (0.39, 0.22), (0.385, 0.265), (0.45, 0.305), (0.475, 0.34), (0.535, 0.325), (0.61, 0.315),
                                    (0.665, 0.265), (0.665, 0.215), (0.71, 0.18), (0.43, 0.2), (0.62, 0.2), (0.5, 0.29), (0.575, 0.29))):
            to = P(0.54, 0.12, 0) - P(u, v, 0)
            T.crystal(P(u, v, 0.05), to.normalized() * 0.8 + TOWARD * 0.5, 0.06 * rnd.uniform(0.8, 1.25), 0.27 * rnd.uniform(0.8, 1.2),
                      T.gem('#128FC4' if i % 3 else '#5CD8F2', 0.22))
        T.heart(0.538, 0.185, 0.225, '#4DE6FA', d=0.75)
        T._keep.append((0.54, 0.19, 0.12))  # cracks stay on the rock, never across the opening
        for u, v in ((0.375, 0.258), (0.47, 0.372), (0.69, 0.262), (0.395, 0.21)):
            T.cracks(u, v, RIVER, n=4, length=0.09, size=0.01, seed=5)
    else:
        frog(0.585, 0.082, 0.45, 1.0, mood_of(state))
    for i, (x, y) in enumerate(a):
        if beaten and i < 2:
            if i == 0:
                T.socket(x + 0.055, y + 0.02, RIVER, state)
            continue
        T.socket(x - (part if beaten and i == 2 else 0), y, RIVER, state)
    if state == 'hurt':
        for i, (x, y) in enumerate(a):
            T.cracks(x, y, RIVER, n=6, length=0.15, seed=i + 10)
        T.chips(dark, 62, 9, [(0.06, 0.3), (0.13, 0.13), (0.03, 0.47), (0.95, 0.22), (0.965, 0.42), (0.42, 0.055), (0.88, 0.09), (0.94, 0.82), (0.055, 0.85)])


def pebble_head():
    river, pale, dark = river_rock(), river_pale(), river_dark()
    round_stone(1101, 1.0, river, P(0.5, 0.44, -0.2), (1.12, 0.9, 0.98), rough=0.1, cuts=5, sub=6)
    round_stone(1102, 1.0, pale, P(0.487, 0.535, 0.25), (0.93, 0.75, 0.75), rough=0.06, cuts=2, sub=6)
    round_stone(1160, 0.25, dark, P(0.48, 0.505, 0.86), (1.0, 0.7, 0.96), rough=0.06, sub=5)
    pebble_face('idle')
    T.socket(0.48, 0.5, RIVER, 'idle')
    for s in (-1, 1):
        out = [(0.485 + s * 0.02, 0.567), (0.485 + s * 0.07, 0.572), (0.485 + s * 0.13, 0.602), (0.485 + s * 0.165, 0.665)]
        T.rope([P(u, v, 1.02 - 0.35 * abs(u - 0.485)) for u, v in out], 0.058, water(1), [0.7, 1.0, 0.95, 0.25])
    for u0, u1, r, m in ((0.40, 0.385, 0.09, 0), (0.57, 0.585, 0.09, 0), (0.485, 0.485, 0.12, 0), (0.44, 0.435, 0.045, 1), (0.53, 0.54, 0.045, 1)):
        T.rope([P(u0, 0.68, 0.95 + m * 0.08), P((u0 + u1) / 2, 0.75, 1.0 + m * 0.08), P(u1, 0.82, 0.92 + m * 0.08)], r, water(m), [0.8, 1.0, 0.5])
    moss_heap([(0.2, 0.31, 0.16), (0.27, 0.24, 0.18), (0.35, 0.185, 0.2), (0.44, 0.165, 0.2), (0.53, 0.165, 0.2), (0.62, 0.18, 0.2),
               (0.71, 0.22, 0.19), (0.79, 0.29, 0.16)], 1180)
    frog(0.56, 0.115, 0.4, 1.25, 'calm')


T.BUILD[1] = pebble
T.HEAD[1] = pebble_head


# ---------------------------------------------------------------- 3, The Canyon Sphinx Stone

JADE = '#16C784'
STRATA = ('#D8602F', '#EE9A52', '#B8432A', '#F6C98A', '#DE7038')


def strata():
    return T.rock('strata', '#D8602F', '#B8432A', '#FFD9A0', rough=0.42, coat=0.35, bump=0.18, scale=1.7, bands=STRATA, grain=0.4)


def sand(k=0):
    """Plain layers: 0 red, 1 cream, 2 the pale stone of the face, 3 deep red."""
    c = (('#D65A2E', '#A93C22', '#F79A66'), ('#F6CE92', '#D9A05E', '#FFEBC4'), ('#F0A966', '#D27E42', '#FFD9A6'),
         ('#A83A25', '#7A2418', '#D8683E'))[k]
    return T.rock('sand%d' % k, *c, rough=0.4, coat=0.4, bump=0.12, scale=1.8, grain=0.35)


def jade_leaf(p0, p1, sag, w, mat):
    """One palm frond: a bent rib with leaflets on both sides."""
    a, b = Vector(p0), Vector(p1)
    pts = [a.lerp(b, t) + UPRIGHT * (sag * 4 * t * (1 - t)) for t in [i / 9 for i in range(10)]]
    T.tube(pts, 0.018, mat, [1.2 - i * 0.09 for i in range(10)])
    side = (b - a).cross(TOWARD).normalized()
    for i in range(1, 10):
        t = i / 9
        long = w * math.sin(math.pi * min(1, 0.18 + t * 0.86)) + 0.03
        ahead = (pts[i] - pts[i - 1]).normalized()
        for s in (-1, 1):
            tip = pts[i] + side * s * long + ahead * long * 0.75 - UPRIGHT * long * 0.35
            T.rope([pts[i], pts[i].lerp(tip, 0.5) + UPRIGHT * long * 0.12, tip], 0.036, mat, [0.55, 1.0, 0.06], n=4)


def palms(u, v, side, d, k=1.0):
    green = T.paint('#46A83A', 0.35, 0.6)
    deep = T.paint('#2C8038', 0.4, 0.5)
    for i, (a, r) in enumerate(((0.15, 0.2), (0.62, 0.23), (1.12, 0.24), (1.62, 0.2))):
        t = a if side > 0 else math.pi - a
        jade_leaf(P(u, v, d - 0.02 * i), P(u + math.cos(t) * r * k, v - math.sin(t) * r * k, d + 0.1), 0.12 * k, 0.17 * k, green if i % 2 else deep)


def lantern(p, k, lit):
    """A paper-small brass lantern on the garland."""
    p = Vector(p)
    T.lathe(p - UPRIGHT * 0.12 * k, UPRIGHT, [(0.03 * k, 0), (0.06 * k, 0.02 * k), (0.06 * k, 0.035 * k)], T.brass(), 24)
    T.lathe(p - UPRIGHT * 0.09 * k, UPRIGHT, [(0.05 * k, 0), (0.068 * k, 0.04 * k), (0.068 * k, 0.07 * k), (0.05 * k, 0.11 * k)],
            T.glow('#FFB83A', 1.25) if lit else T.paint('#8A6A3C', 0.4), 24)
    T.lathe(p + UPRIGHT * 0.015 * k, UPRIGHT, [(0.066 * k, 0), (0.05 * k, 0.03 * k), (0.015 * k, 0.06 * k)], T.brass(), 24)
    if lit:
        u, v, _ = T.uvd(p)
        T._glows.append((u, v, 0.04 * k, '#FFA62E', 0.5))


def sphinx_head(state, seed=30):
    mood = mood_of(state)
    beaten = state == 'broken'
    red, cream, pale, deep = sand(0), sand(1), sand(2), sand(3)
    # the headdress: level stripes of rock with straight sides and a flat top, and a striped panel down each cheek
    outline = [(0.082, 0.15), (0.1, 0.185), (0.135, 0.214), (0.2, 0.242), (0.29, 0.275), (0.37, 0.302), (0.43, 0.312), (0.48, 0.29)]

    def wide(v):
        for (v0, w0), (v1, w1) in zip(outline, outline[1:]):
            if v <= v1:
                return w0 + (w1 - w0) * (v - v0) / (v1 - v0)
        return outline[-1][1]

    n = 14
    rows = [0.082 + (0.48 - 0.082) * i / n for i in range(n + 1)]
    for i, (v0, v1) in enumerate(zip(rows, rows[1:])):
        lo, hi, t = wide(v1) * V, wide(v0) * V, (v1 - v0) * V
        prof = [(lo * 0.965, 0), (lo, t * 0.1), (hi, t * 0.92), (hi * 0.965, t)]
        if i == 0:
            prof += [(hi * 0.8, t * 1.25), (0.001, t * 1.5)]
        o = T.lathe(P(0.5, v1, -0.08), UPRIGHT, prof, (deep, cream)[i % 2], 72)
        o.scale = (1, 0.6, 1.02)
    swing = 0.02 if beaten else 0.0
    for s in (-1, 1):
        for i in range(7):
            v, k = 0.445 + i * 0.0285, i / 6
            half = (0.05 - 0.014 * k) * V
            T.plate([(-half, -0.043), (half, -0.043), (half * 1.03, 0.043), (-half * 1.03, 0.043)], 0.5 + s * (0.217 - 0.02 * k + swing * k), v, 0.5 + 0.09 * k, 0.26,
                    (cream, deep)[i % 2], bevel=0.028)
        T.plate([(-0.115, -0.022), (0.115, -0.022), (0.115, 0.022), (-0.115, 0.022)], 0.5 + s * (0.197 + swing), 0.6365, 0.6, 0.28, T.brass(), bevel=0.02)
    # ears that stand through it
    for s in (-1, 1):
        for size, m, d in ((1.0, pale, 0.18), (0.6, deep, 0.29)):
            T.plate([(x * s * size, y * size) for x, y in ((-0.17, -0.2), (0.17, -0.2), (0.14, 0.06), (0.05, 0.27), (-0.04, 0.24))], 0.5 + s * 0.158, 0.118 + (0.012 if size < 1 else 0), d, 0.16, m, bevel=0.05,
                    turn=s * -0.22)
    # the face: a wide cat's mask, muzzle, chin
    round_stone(1301, 1.0, pale, P(0.5, 0.325, 0.12), (0.69, 0.62, 0.55), rough=0.05, cuts=2, sub=6)
    for s in (-1, 1):
        round_stone(1302 + s, 0.27, pale, P(0.5 + s * 0.135, 0.385, 0.42), (1.05, 0.9, 0.86), rough=0.05, cuts=2, sub=5)  # cheeks
        round_stone(1305 + s, 0.17, cream, P(0.5 + s * 0.043, 0.418, 0.74), (1.05, 0.9, 0.78), rough=0.03, cuts=1, sub=5)  # muzzle
    round_stone(1308, 0.13, cream, P(0.5, 0.468, 0.76), (1.15, 0.9, 0.7), rough=0.03, cuts=1, sub=5)
    round_stone(1309, 0.16, pale, P(0.5, 0.335, 0.66), (0.48, 0.8, 1.3), rough=0.03, cuts=1, sub=5)  # bridge of the nose
    T.plate([(-0.085, 0.045), (0.085, 0.045), (0.05, -0.03), (0.0, -0.06), (-0.05, -0.03)], 0.5, 0.388, 0.9, 0.1, T.paint('#7A2A22', 0.2, 1.0), bevel=0.03)
    # eyes with a painted line that runs out to the temple
    for s in (-1, 1):
        if mood != 'hurt':
            T.rope([P(0.5 + s * 0.13, 0.29, 0.76), P(0.5 + s * 0.168, 0.293, 0.72), P(0.5 + s * 0.2, 0.276, 0.66)], 0.022, T.line_mat(), [1.1, 0.9, 0.3])
        T.eye(0.5 + s * 0.088, 0.29, 0.056, JADE, mood, cream if mood == 'hurt' else red, s, lidded=0.3, slant=0.16, look=(0, -0.08), d=0.66)
        T.brow(0.5 + s * 0.098, 0.218, 0.13, 0.034, deep, mood, s, slant=0.24, d=0.86, seed=1320, thick=0.16)
    T.mouth(0.5, 0.443, 0.1, mood, tone='proud', teeth=0, d=0.9, inside='#5A1A18', lip=0.009)
    # carved whiskers, swept down so they stay clear of the weak spots in the cheeks
    for s in (-1, 1):
        for k in (0, 1):
            T.rope([P(0.5 + s * 0.072, 0.434 + k * 0.012, 0.88), P(0.5 + s * 0.112, 0.456 + k * 0.016, 0.86), P(0.5 + s * 0.15, 0.466 + k * 0.022, 0.8)],
                   0.0085, cream, [1, 0.9, 0.3], n=4)
    # a brass band where the headdress meets the brow
    band = [(0.5 + 0.226 * math.sin(t), 0.323 - 0.186 * math.cos(t)) for t in [(-1.5 + 3.0 * i / 24) for i in range(25)]]
    T.tube([P(u, v, 0.36 - 0.1 * abs(u - 0.5) / 0.226) for u, v in band], 0.032, T.brass())
    # lanterns on a thin string that sags down either edge of the headdress
    for s in (-1, 1):
        line = [(0.5 + s * x, v) for x, v in ((0.2, 0.15), (0.236, 0.225), (0.262, 0.31), (0.292, 0.41))]
        string = []
        for q in T.smooth([P(u, v) for u, v in line], 5):
            u, v, _ = T.uvd(q)
            h = T.hit(u, v)
            string.append(P(u, v, (h[0] if h else 0.0) + 0.05))
        T.tube(string, 0.011, T.paint('#6A2C18', 0.5, 0.2))
        for i, at in enumerate((4, 9, 14)):
            lantern(string[at] + TOWARD * 0.07 - UPRIGHT * 0.05, 0.92, not beaten or i == 1)


def shard(u, v, d, r, seed):
    """A slab of the broken belly beside the opening at (0.5, 0.665): thick, its inner end lifted to show the pale break."""
    rnd = random.Random(seed)
    inward = Vector(((0.5 - u) * V, (v - 0.665) * V, 0)).normalized()
    along = Vector((-inward.y, inward.x, 0))
    pts = []
    for a, b in ((-0.24, -0.15), (0.24, -0.15), (0.27, 0.03), (0.13, 0.1), (0.05, 0.2), (-0.07, 0.1), (-0.25, 0.06)):
        q = (along * a * rnd.uniform(0.88, 1.1) + inward * b * rnd.uniform(0.85, 1.15)) * r
        pts.append((q.x, q.y))
    o = T.plate(pts, u, v, d, 0.17, strata(), bevel=0.022)
    o.data.materials.append(sand(1))
    for f in o.data.polygons:
        f.material_index = 0 if f.normal.z > 0.5 else 1
    lift = Matrix.Rotation(0.62, 4, inward.cross(Vector((0, 0, 1))))
    o.matrix_world = o.matrix_world @ lift
    return o


def sphinx(state):
    a = T.anchors(3)
    beaten = state == 'broken'
    layered, red, cream, pale, deep = strata(), sand(0), sand(1), sand(2), sand(3)
    # haunches and the back, then the chest and the shoulders
    for s in (-1, 1):
        round_stone(1330 + s, 0.52, layered, P(0.5 + s * 0.285, 0.745, -0.45), (0.98, 1.0, 0.93), rough=0.08, cuts=4, sub=5)
        palms(0.5 + s * 0.3, 0.6, s, -0.75, 0.84)
    chest = round_stone(1331, 1.0, layered, P(0.5, 0.70, -0.12), (0.92, 0.78, 0.76), rough=0.06, cuts=4, sub=6)
    sh = [round_stone(1334 + s, 0.45, layered, P(0.5 + s * 0.29, 0.655, 0.12), (0.96, 1.0, 1.12), rough=0.07, cuts=4, sub=5) for s in (-1, 1)]
    if beaten:
        T.spread([chest] + sh, 0.045, 0.5, 0.5, 0.95)
        gap = [(0.41, 0.40), (0.425, 0.50), (0.375, 0.55), (0.40, 0.61), (0.35, 0.67), (0.395, 0.72), (0.415, 0.785), (0.47, 0.80), (0.49, 0.87),
               (0.53, 0.81), (0.585, 0.795), (0.60, 0.73), (0.65, 0.675), (0.605, 0.61), (0.635, 0.55), (0.58, 0.50), (0.59, 0.40)]
        T.rift([chest], gap, -0.05, T.paint('#0C5A40', 0.3, 0.7))
    # forelegs that come forward, and the paws
    for s in (-1, 1):
        x = 0.5 + s * 0.225
        T.rope([P(0.5 + s * 0.27, 0.72, 0.3), P(x, 0.80, 0.55), P(x, 0.862, 0.85)], 0.235, red, [0.95, 1.0, 1.0])
        T.torus(P(x + s * 0.004, 0.80, 0.62), TOWARD * 0.75 - UPRIGHT * 0.5, 0.232, 0.04, T.brass())
        round_stone(1340 + s, 0.3, pale, P(x, 0.885, 0.95), (1.08, 0.95, 0.66), rough=0.04, cuts=1, sub=5)
        for k in range(4):
            u = x + (k - 1.5) * 0.047
            round_stone(1345 + k, 0.092, cream, P(u, 0.905 + (0.0 if k in (1, 2) else -0.008), 1.2), (0.92, 0.95, 1.05), rough=0.03, cuts=1, sub=4)
            T.sphere(P(u, 0.93, 1.27), 0.022, T.paint('#7A2A22', 0.2, 1.0), (1, 1, 1.3), seg=16)
    # the tail comes round and stands up on the right
    T.rope([P(0.86, 0.80, -0.5), P(0.925, 0.74, -0.45), P(0.94, 0.62, -0.4), P(0.905, 0.52, -0.4), P(0.925, 0.44, -0.4)], 0.09, red, [1.0, 1.0, 0.9, 0.85, 0.8])
    round_stone(1350, 0.125, deep, P(0.928, 0.425, -0.4), (0.9, 0.9, 1.35), rough=0.1, cuts=3, sub=4)
    # a carved stone between the paws
    if beaten:
        for s in (-1, 1):
            T.plate([(x * s, y) for x, y in ((0.02, -0.2), (0.26, -0.2), (0.25, 0.08), (0.12, 0.16), (0.06, 0.04))], 0.5 + s * 0.008, 0.88, 0.62, 0.3, cream,
                    bevel=0.035, turn=s * -0.16)
    else:
        T.plate([(-0.27, -0.27), (0.27, -0.27), (0.25, 0.12), (0.16, 0.24), (-0.16, 0.24), (-0.25, 0.12)], 0.5, 0.845, 0.62, 0.3, cream, bevel=0.045)
        T.plate([(-0.31, -0.05), (0.31, -0.05), (0.31, 0.05), (-0.31, 0.05)], 0.5, 0.94, 0.66, 0.4, deep, bevel=0.03)
    # a broad collar of layers under the chin
    if not beaten:
        for k, (r, m) in enumerate(((0.205, deep), (0.178, cream), (0.15, red))):
            T.plate(T.ngon(40, r * V, 0, 0.92, 0.66), 0.5, 0.555, 0.6 + 0.05 * k, 0.12, m, bevel=0.03)
    sphinx_head(state)
    # jade growing at its feet, and drifted sand
    for u, v, h, t in ((0.1, 0.93, 0.36, -0.2), (0.135, 0.94, 0.24, 0.35), (0.078, 0.94, 0.2, -0.5), (0.915, 0.93, 0.3, 0.2), (0.88, 0.94, 0.2, -0.3)):
        T.crystal(P(u, v, 0.5), UPRIGHT + Vector((t, 0, 0)), 0.065, h, T.gem(JADE, 0.3))
    rnd = random.Random(1360)
    for i in range(18):
        T.sphere(P(0.1 + 0.8 * i / 17, 0.952 + rnd.uniform(-0.004, 0.006), 0.55 + rnd.uniform(-0.1, 0.1)), rnd.uniform(0.08, 0.12), sand(1), (1.6, 1, 0.42), seg=20)
    if beaten:
        dark = T.paint('#0A4A36', 0.3, 0.7)
        T.plate(T.ngon(24, 0.36, 0, 0.88, 1.2), 0.5, 0.655, -0.1, 0.1, dark, bevel=0)
        for i in range(20):
            t = TAU * i / 20
            u, v = 0.5 + math.cos(t) * 0.1, 0.655 + math.sin(t) * 0.125
            inward = P(0.5, 0.655, 0) - P(u, v, 0)
            T.crystal(P(u, v, 0.1), inward.normalized() * 0.75 + TOWARD, 0.055 * rnd.uniform(0.8, 1.3), 0.23 * rnd.uniform(0.7, 1.2),
                      T.gem('#0D9A66' if i % 3 else '#58E8AE', 0.24))
        T.heart(0.5, 0.645, 0.195, '#3CF0A8', d=0.6)
        T._keep.append((0.5, 0.655, 0.14))  # cracks stay on the rock, never across the opening
        for i, (side, turn, r) in enumerate(((1, 0.62, 1.0), (1, -0.02, 1.12), (1, -0.72, 1.0), (-1, 0.55, 1.05), (-1, -0.1, 1.05), (-1, -0.8, 1.05))):
            shard(0.5 + side * math.cos(turn) * 0.162, 0.665 - math.sin(turn) * 0.17, 0.6 - 0.06 * (turn > 0.3), r, 1370 + i)
        shard(0.5, 0.862, 0.6, 0.85, 1377)
        for u, v in ((0.235, 0.7), (0.765, 0.7)):
            T.cracks(u, v, JADE, n=4, length=0.1, size=0.01, seed=5)
    for i, (x, y) in enumerate(a):
        if beaten:
            if i in (4, 6):
                continue
            if i in (3, 5):
                x += 0.03 * (1 if x > 0.5 else -1)
        T.socket(x, y, JADE, state)
    if state == 'hurt':
        for i, (x, y) in enumerate(a):
            T.cracks(x, y, JADE, n=6, length=0.15, seed=i + 20)
        T.chips(red, 63, 9, [(0.08, 0.5), (0.16, 0.2), (0.24, 0.07), (0.77, 0.07), (0.85, 0.2), (0.9, 0.35), (0.04, 0.72), (0.12, 0.36), (0.965, 0.8)])


def sphinx_bust():
    T.plate([(-0.66, 0.3), (0.66, 0.3), (0.58, -0.3), (-0.58, -0.3)], 0.5, 0.548, 0.05, 0.9, strata(), bevel=0.1)
    for k, (r, m) in enumerate(((0.2, sand(3)), (0.172, sand(1)), (0.143, sand(0)))):
        T.plate(T.ngon(40, r * V, 0, 0.92, 0.58), 0.5, 0.52, 0.52 + 0.05 * k, 0.12, m, bevel=0.03)
    sphinx_head('idle')
    for x, y in T.anchors(3)[:3]:
        T.socket(x, y, JADE, 'idle')


T.BUILD[3] = sphinx
T.HEAD[3] = sphinx_bust


# ---------------------------------------------------------------- 4, The Grotto Heart

VIOLET = '#A94CFF'
HEART_V, HEART_K, HEART_W = 0.494, 0.435, 0.415  # where the heart outline sits in the picture


def teal_rock():
    return T.rock('grotto', '#22787C', '#0C3A44', '#7FD8CC', rough=0.4, coat=0.42, bump=0.22, scale=1.5, grain=0.4)


def teal_dark():
    return T.rock('grotto dark', '#165259', '#08262F', '#57B4AE', rough=0.32, coat=0.7, bump=0.22, scale=1.8)


def teal_mid():
    return T.rock('grotto mid', '#2F8F8E', '#155058', '#93E4D8', rough=0.4, coat=0.42, bump=0.18, scale=1.8, grain=0.35)


def teal_pale():
    return T.rock('grotto pale', '#3E9E9C', '#1E666C', '#A6EADF', rough=0.3, coat=0.7, bump=0.15, scale=1.8)


def heart_uv(t, k=1.0):
    """A point of the body's outline (t runs from the notch round the right lobe), k of the way out."""
    low = max(0.0, -math.cos(t))  # the lower half is fuller than a playing-card heart: it has to carry a belly
    x = math.copysign(abs(math.sin(t)) ** (3 - 1.75 * low ** 0.6), math.sin(t))
    y = (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16
    y *= 1 - 0.1 * low
    return 0.5 + x * HEART_W * k, HEART_V - y * HEART_K * k


def heart_stone(mat, deep=0.72, seed=7, rings=26, seg=150):
    """The body: a heart inflated like a cushion, then knocked about like a rock."""
    rnd = random.Random(seed)
    off = Vector((rnd.uniform(-9, 9), rnd.uniform(-9, 9), rnd.uniform(-9, 9)))
    bm = bmesh.new()
    cuts = []
    for _ in range(16):
        n = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(0.25, 1.0))).normalized()
        cuts.append(n)

    def place(x, y, z):
        p = Vector((x, y, z))
        q = p * 1.1 + off
        k = 1 + 0.07 * noise.noise(q) + 0.03 * noise.noise(q * 2.7)
        return p * k

    layers = []
    for side in (1, -1):
        rows = []
        for i in range(rings + 1):
            a = math.pi / 2 * i / rings
            rho, z = math.sin(a), math.cos(a) * deep * side
            row = []
            for j in range(seg):
                u, v = heart_uv(TAU * (j + 0.5) / seg, rho ** 0.92 if rho > 0 else 0)
                row.append(((u - 0.5) * V, (0.5 - v) * V, z))
            rows.append(row)
        layers.append(rows)
    grid = []
    for rows, last in ((layers[0], True), (layers[1][:-1][::-1], False)):
        for row in (rows[1:] if last else rows[:-1]):
            grid.append([bm.verts.new(place(*p)) for p in row])
    mid = (0.5 - HEART_V) * V
    front, back = bm.verts.new(place(0, mid, deep)), bm.verts.new(place(0, mid, -deep))
    for j in range(seg):
        k = (j + 1) % seg
        bm.faces.new((front, grid[0][j], grid[0][k]))
        bm.faces.new((back, grid[-1][k], grid[-1][j]))
        for a, b in zip(grid, grid[1:]):
            bm.faces.new((a[j], b[j], b[k], a[k]))
    # a few broad flats, so it is a stone and not a balloon
    for n in cuts:
        far = max(vert.co.dot(n) for vert in bm.verts)
        level = far * rnd.uniform(0.9, 0.955)
        for vert in bm.verts:
            over = vert.co.dot(n) - level
            if over > 0:
                vert.co -= n * over * 0.85
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj(bm, mat, smooth=True)
    o.matrix_world = T.FACE.to_4x4()
    return o


def violet_cluster(u, v, d, aim, k, seed, glow=0.34):
    """Amethyst growing out of the body, fanned round the direction aim = (right, up)."""
    rnd = random.Random(seed)
    main = T.RIGHT * aim[0] + UP * aim[1] + TOWARD * 0.35
    across = main.cross(TOWARD).normalized()
    for i, (t, h, r) in enumerate(((0, 1.0, 0.24), (-0.55, 0.66, 0.19), (0.5, 0.72, 0.2), (-0.95, 0.4, 0.15), (0.95, 0.44, 0.15), (0.18, 0.56, 0.17))):
        c = (VIOLET, '#C98BFF', '#8A35E8')[i % 3]
        T.crystal(P(u, v, d + 0.04 * (i % 2) + (0.1 if i == 5 else 0)) + across * t * 0.1 * k, main.normalized() + across * t * 0.75, r * 0.34 * k,
                  h * 0.44 * k * rnd.uniform(0.92, 1.08), T.gem(c, glow), spin=rnd.uniform(0, 1))


def drop(u, v, d, k):
    """A bead of grotto water."""
    T.lathe(P(u, v, d), UPRIGHT, [(0.001, -0.05 * k), (0.03 * k, -0.043 * k), (0.047 * k, -0.018 * k), (0.047 * k, 0.008 * k), (0.032 * k, 0.045 * k),
                                 (0.014 * k, 0.085 * k), (0.001, 0.125 * k)],
            T.keep_mat('drop', lambda: T.rig.material('drop', '#2ED9CF', rough=0.04, coat=1.0, emit='#22C9C4', emit_strength=0.3)), 28)


def grotto_face(state):
    mood = mood_of(state)
    lid = teal_pale() if mood != 'calm' else teal_dark()
    for s in (-1, 1):
        T.eye(0.5 + s * 0.13, 0.535, 0.077, '#12BFA8', mood, lid, s, lidded=0.42, slant=0.2, look=(0, -0.02), proud=0.34)
        T.brow(0.5 + s * 0.136, 0.435, 0.145, 0.044, teal_pale(), mood, s, slant=0.2, seed=41, thick=0.22)
        # a shy blush
        h = T.hit(0.5 + s * 0.235, 0.612)
        if h:
            b = T.sphere((0, 0, 0), 0.1, T.paint('#E88A98', 0.35, 0.6), seg=24)
            T.aim(b, P(0.5 + s * 0.235, 0.612, h[0] - 0.012), h[1])
            b.scale = (1.25, 0.8, 0.22)
    T.mouth(0.5, 0.62, 0.112, mood, tone='proud', teeth=1, lip=0.01)


def grotto_arms():
    """Folded high, so the face looks over them."""
    rock, pale, dark = teal_mid(), teal_pale(), teal_dark()
    for s in (-1, 1):
        round_stone(1440 + s, 0.235, rock, P(0.5 + s * 0.362, 0.615, 0.3), (0.95, 0.95, 1.1), rough=0.1, cuts=4, sub=5)
        T.rope([P(0.5 + s * 0.372, 0.65, 0.4), P(0.5 + s * 0.38, 0.72, 0.55), P(0.5 + s * 0.345, 0.782, 0.68)], 0.17, rock, [0.95, 1.05, 1.15])
        round_stone(1442 + s, 0.21, dark, P(0.5 + s * 0.355, 0.785, 0.62), (1.0, 0.95, 0.92), rough=0.12, cuts=5, sub=5)  # elbow
    # the arm on the right of the picture lies behind, the other one in front
    for s, lift in ((1, 0.0), (-1, 0.13)):
        T.rope([P(0.5 + s * 0.345, 0.785, 0.7), P(0.5 + s * 0.24, 0.768, 0.86 + lift), P(0.5 + s * 0.12, 0.747, 0.92 + lift), P(0.5 + s * 0.02, 0.728, 0.9 + lift)],
               0.185, rock, [1.08, 1.08, 1.0, 0.86])
    T.torus(P(0.455, 0.735, 1.03), P(0.6, 0.71, 0) - P(0.4, 0.75, 0), 0.165, 0.035, T.brass())
    round_stone(1446, 0.215, pale, P(0.508, 0.722, 1.04), (1.0, 0.85, 0.92), rough=0.05, cuts=2, sub=5)
    for k in range(3):
        round_stone(1450 + k, 0.092, pale, P(0.55 - 0.004 * k, 0.69 + k * 0.034, 1.13), (1.25, 0.9, 0.8), rough=0.04, cuts=1, sub=4)


def grotto(state):
    a = T.anchors(4)
    beaten = state == 'broken'
    rock, dark, pale = teal_rock(), teal_dark(), teal_pale()
    T.dim(key=0.85, rim=0.7, back=0.4)  # wet dark stone mirrors both lights and burnt out white at the edges
    lean = 0.028 if beaten else 0.0
    body = heart_stone(rock)
    if beaten:
        T.spread([body], lean, 0.5, 0.2, 0.62)
        gap = [(0.36, 0.05), (0.405, 0.24), (0.375, 0.3), (0.43, 0.345), (0.405, 0.4), (0.465, 0.44), (0.475, 0.51), (0.515, 0.46), (0.585, 0.43),
               (0.565, 0.375), (0.62, 0.32), (0.59, 0.26), (0.64, 0.05)]
        T.rift([body], gap, -0.28, T.paint('#3A1470', 0.3, 0.7))
    # crystal growing out of it: two great horns, and clusters along the sides
    for s in (-1, 1):
        x = 0.5 + s * (0.262 + lean)
        axis = T.RIGHT * s * 0.5 + UP + TOWARD * 0.1
        T.crystal(P(x, 0.24, 0.02), axis, 0.15, 0.7, T.gem(VIOLET, 0.36), spin=0.2, shoulder=0.6)
        T.crystal(P(x + s * 0.045, 0.24, 0.1), axis + T.RIGHT * s * 0.55, 0.095, 0.46, T.gem('#C98BFF', 0.36), spin=0.7)
        T.crystal(P(x - s * 0.04, 0.22, 0.1), axis - T.RIGHT * s * 0.42, 0.085, 0.4, T.gem('#8A35E8', 0.36), spin=0.4)
        T.crystal(P(x + s * 0.01, 0.24, 0.22), axis + TOWARD * 0.3, 0.075, 0.34, T.gem('#C98BFF', 0.36), spin=0.1)
        T._glows.append((x + s * 0.03, 0.13, 0.1, VIOLET, 0.22))
        violet_cluster(0.5 + s * (0.378 + lean * 0.5), 0.385, -0.05, (s, 0.8), 0.74, 1460 + s)
        violet_cluster(0.5 + s * 0.245, 0.862, 0.1, (s * 0.95, 0.1), 0.85, 1464 + s)
        # feet
        round_stone(1470 + s, 0.2, dark, P(0.5 + s * 0.095, 0.918, 0.35), (1.15, 1.1, 0.72), rough=0.08, cuts=2, sub=5)
        for k in range(3):
            round_stone(1474 + k, 0.068, pale, P(0.5 + s * 0.095 + (k - 1) * 0.045, 0.932, 0.56), (1, 0.9, 0.85), rough=0.05, cuts=1, sub=3)
    if not beaten:
        violet_cluster(0.5, 0.36, -0.15, (0, 1), 0.72, 1468)
    grotto_face(state)
    grotto_arms()
    pool = T.keep_mat('pool', lambda: T.rig.material('pool', '#1FB7B8', rough=0.05, coat=1.0, emit='#18A4A8', emit_strength=0.18))
    for r, d, m in ((0.30, 0.0, pool), (0.2, 0.02, T.paint('#6FEDE0', 0.06, 1.0)), (0.185, 0.03, pool)):
        o = T.lathe(P(0.5, 0.95, 0.1) + UPRIGHT * d, UPRIGHT, [(r * V * 0.98, -0.03), (r * V, 0.0), (r * V * 0.97, 0.018)], m, 72)
        o.scale = (1, 0.42, 1)
    for u, v, k in ((0.145, 0.60, 1.2), (0.855, 0.66, 1.0), (0.31, 0.875, 1.1), (0.705, 0.89, 0.85), (0.2, 0.9, 0.8), (0.79, 0.93, 0.7)):
        drop(u, v, 0.7, k)
    if beaten:
        rnd = random.Random(1490)
        T.plate([((u - 0.5) * V, (0.3 - v) * V) for u, v in ((0.36, 0.33), (0.42, 0.27), (0.58, 0.27), (0.64, 0.33), (0.6, 0.45), (0.5, 0.52), (0.4, 0.45))],
                0.5, 0.3, -0.24, 0.08, T.paint('#3A1470', 0.3, 0.7), bevel=0)
        for i, (u, v) in enumerate(((0.385, 0.28), (0.4, 0.325), (0.42, 0.365), (0.42, 0.41), (0.465, 0.45), (0.5, 0.48), (0.54, 0.45), (0.58, 0.405),
                                    (0.585, 0.36), (0.605, 0.32), (0.61, 0.275), (0.455, 0.4), (0.545, 0.4))):
            to = P(0.5, 0.3, 0) - P(u, v, 0)
            T.crystal(P(u, v, 0.1), to.normalized() * 0.8 + TOWARD * 0.6, 0.058 * rnd.uniform(0.8, 1.25), 0.25 * rnd.uniform(0.8, 1.2),
                      T.gem('#7A2BD6' if i % 3 else '#C58BFF', 0.24))
        T.heart(0.5, 0.315, 0.225, '#D08BFF', d=0.72)
        T._keep.append((0.5, 0.34, 0.115))  # cracks stay on the rock, never across the opening
        for u, v in ((0.378, 0.35), (0.622, 0.352)):
            T.cracks(u, v, VIOLET, n=4, length=0.11, size=0.01, seed=5)
    for i, (x, y) in enumerate(a):
        if beaten:
            if i == 2:
                continue
            x += (lean if i < 2 else lean * 0.4 if i < 5 else 0) * (1 if x > 0.5 else -1)
        T.socket(x, y, VIOLET, state)
    if state == 'hurt':
        for i, (x, y) in enumerate(a):
            T.cracks(x, y, VIOLET, n=6, length=0.14, seed=i + 30)
        T.chips(dark, 64, 9, [(0.05, 0.3), (0.42, 0.1), (0.58, 0.07), (0.95, 0.28), (0.04, 0.56), (0.96, 0.52), (0.1, 0.78), (0.9, 0.8), (0.5, 0.2)])


def grotto_head():
    T.dim(key=0.85, rim=0.7, back=0.4)
    heart_stone(teal_rock())
    for s in (-1, 1):
        x = 0.5 + s * 0.262
        axis = T.RIGHT * s * 0.5 + UP + TOWARD * 0.1
        T.crystal(P(x, 0.24, 0.02), axis, 0.15, 0.7, T.gem(VIOLET, 0.36), spin=0.2, shoulder=0.6)
        T.crystal(P(x + s * 0.045, 0.24, 0.1), axis + T.RIGHT * s * 0.55, 0.095, 0.46, T.gem('#C98BFF', 0.36), spin=0.7)
        T.crystal(P(x - s * 0.04, 0.22, 0.1), axis - T.RIGHT * s * 0.42, 0.085, 0.4, T.gem('#8A35E8', 0.36), spin=0.4)
    violet_cluster(0.5, 0.36, -0.15, (0, 1), 0.72, 1468)
    grotto_face('idle')
    T.socket(0.5, 0.42, VIOLET, 'idle')


T.BUILD[4] = grotto
T.HEAD[4] = grotto_head


if __name__ == '__main__':
    T.main((2, 1, 3, 4), sys.argv[1:])
