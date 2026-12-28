"""Skins of version 8, lane 3: thunderram, jadelion, timeglass, coralcrown.

Same frame, light and finish as art/skins.py. Heads are modelled about their own centre with the
striking face towards -x; loose parts, which the game places itself, about the middle of the frame.

    python art/skins7.py <skin>[:part] ... [--preview] [--export] [--sheet PATH]

--preview renders at a third of the size with few samples and only makes a picture to judge.
--export writes the game's files from the renders at hand (all parts of a skin must be rendered).
"""
import math
import os
import sys
from contextlib import contextmanager

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
from mathutils import Euler, Vector, noise  # noqa: E402
from PIL import Image  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
from skins_lib import *  # noqa: E402,F401,F403
import skins_lib as K  # noqa: E402

SCRATCH = os.environ.get('GEAR_SCRATCH', os.path.join(os.environ.get('TMPDIR', '/tmp'), 'skins7'))
PI, TAU = math.pi, math.tau
FINAL, SMALL = 768, int(os.environ.get('SMALL', 300))


@contextmanager
def head(rot, at=(0, 0, 0)):
    """Everything made inside is head-local: turned a little and lifted onto the haft."""
    before = set(bpy.context.scene.collection.objects)
    yield
    new = [o for o in bpy.context.scene.collection.objects if o not in before and o.parent is None]
    group(new, at=(at[0], at[1], HZ + at[2]), rot=rot)


def on_design(p, rot):
    """Where a point of a turned head lands on the design."""
    q = Euler(tuple(math.radians(a) for a in rot)).to_matrix() @ Vector(p)
    return round(q.x, 1), round(-80 - q.z, 1)


def socket(body, trim, r=9.5, top=-12, bottom=-28):
    cyl(r, top - bottom, body, at=(0, 0, (top + bottom) / 2), bevel=1.6)
    torus(r + 0.4, 1.6, trim, at=(0, 0, bottom + 2))
    torus(r + 0.3, 1.0, trim, at=(0, 0, bottom + 6))


def snail(r, material, turns=1.7, thick=0.3, lift=0.55, hand=1):
    """A lock of wool or mane: a coil that climbs to its own middle, facing +z."""
    n = 30
    pts, w = [], []
    for i in range(n):
        k = i / (n - 1)
        a = hand * TAU * turns * k
        rr = r * (1 - 0.86 * k) * 0.76
        pts.append((rr * math.cos(a), rr * math.sin(a), r * lift * k))
        w.append(1.0 - 0.35 * k)
    return loft(pts, [r * thick * v for v in w], [r * thick * v for v in w], material, n=64, sides=10, normal=(0, 0, 1))


def facing(obj, at, direction, spin=0.0, scale=1.0):
    """A copy of obj at a point of the head, its +z turned to `direction`."""
    o = instance(obj, at, direction, scale=scale)
    o.rotation_quaternion = o.rotation_quaternion @ Euler((0, 0, spin)).to_quaternion()
    return o


def hidden(obj):
    """A master for copies: out of the picture."""
    obj.location = (90, 0, 0)
    return obj


# ====================================================================== LEGENDARY: thunderram
TILT_M = (8, 0, 20)


def _ram():
    bronze = L.worked('#3E2212', '#8E5A30', '#C98E50', edge='#F0C080', metal=1.0, rough=0.33, coat=0.25, relief='fine', strength=0.12, dirt=0.6, reach=4.0)
    wool = L.worked('#4A2A16', '#A06A38', '#D69C5A', edge='#FFD79A', metal=1.0, rough=0.3, coat=0.3, strength=0.0, dirt=0.75, reach=3.0)
    goldm = gold(0.17, '#FFC53F')
    pale = metal('#FFE6A0', 0.14, coat=0.5)
    dark = mat('#22100A', rough=0.5)
    return bronze, wool, goldm, pale, dark


def ram_horn(depth, k=0.9, mid=(6, 13), veins=None):
    """One great horn: up from the brow, back, under and forward again, its point turned out."""
    d = depth
    ctrl = [(-19, d * 0.5, 15), (-11, d * 0.8, 32), (7, d * 1.0, 42), (28, d * 1.08, 37), (41, d * 1.12, 17), (38, d * 1.2, -6),
            (20, d * 1.36, -20), (0, d * 1.52, -16), (-8, d * 1.66, 0), (-1, d * 1.86, 9)]
    ctrl = [(mid[0] + (x - mid[0]) * k, y, mid[1] + (q - mid[1]) * k) for x, y, q in ctrl]
    wide = [w * k for w in (12.6, 13.2, 12.8, 11.8, 10.4, 8.8, 7.0, 5.2, 3.6, 1.8)]
    deep = [w * 0.93 for w in wide]
    ridges = 25
    stone = vcol(rough=0.4, coat=0.35)
    cols = []
    for i in range(ridges):
        cols += ['#6E5236', '#D8C29A', '#FFF4DA', '#F2E2C0']

    def cross(u, a):
        v = (u * ridges) % 1.0
        r = 0.84 + 0.22 * math.sin(PI * min(1.0, v * 1.02)) ** 0.7
        return r * (1 + 0.1 * math.cos(a) ** 3), r

    loft(ctrl, wide, deep, stone, n=320, sides=30, colors=cols, cross=cross)
    if veins:
        # lightning that struck and stayed: a jagged seam of gold along the near side
        n = 40
        pts, fr = spline(ctrl, n), frames(spline(ctrl, n))
        w, t = interp(wide, n), interp(deep, n)
        line = []
        for i in range(3, 33):
            lean = (0.02, 0.4, -0.12, 0.26, -0.42, -0.02, 0.3, -0.26)[i % 8] * 1.1
            out = pts[i] + fr[i][1] * (w[i] * lean) + fr[i][2] * (t[i] * (1.02 * math.sqrt(1 - min(0.9, lean * lean))))
            line.append(tuple(out))
        tube(line, 1.15, veins, smooth=False, radii=[1.25 - 0.8 * i / len(line) for i in range(len(line))])
        for i in (6, 11, 16, 21):
            q = Vector(line[i])
            e = q + (fr[i + 3][1] * (0.55 * w[i]) + fr[i + 3][0] * 3) * (1 if i % 2 else -1)
            tube([tuple(q), tuple(q.lerp(e, 0.5) + fr[i + 3][0] * 1.6 + Vector((0, -0.7, 0))), tuple(e)], 0.75, veins, smooth=False, radii=[1, 0.8, 0.2])
    return ctrl


def thunderram_head():
    bronze, wool, goldm, pale, dark = _ram()
    with head(TILT_M):
        for o in L.collect(lambda: ram_horn(9, 0.84)):
            o.location = V(-12, 4, 5)
        # shoulders: a drum of bronze wool with a gold band, so the back end is a hammer's too
        bar(20, 17.5, 42, bronze, bevel=4)
        lock = hidden(snail(6.2, wool))
        back = hidden(snail(6.2, wool, hand=-1))
        R = seeded(4)
        for i, x in enumerate((-4, 5.5, 15, 24.5, 32)):
            for j in range(15):
                a = TAU * (j + 0.5 * (i % 2)) / 15
                d = Vector((0, math.cos(a), math.sin(a)))
                if d.y > 0.5:
                    continue
                facing(lock if (i + j) % 2 else back, (x + R.uniform(-1, 1), d.y * 17.6, d.z * 17.6), d, spin=R.uniform(0, 6), scale=R.uniform(0.95, 1.12))
        bar(41.5, 19.5, 7, goldm, bevel=2)
        torus(19.6, 1.5, pale, at=(38, 0, 0), rot=(0, 90, 0))
        bar(46.5, 15.5, 6, bronze, bevel=2)
        # the skull, bowed for the charge: the brow leads, the muzzle is tucked in
        loft([(4, 0, 7), (-14, 0, 11), (-27, 0, 6), (-34, 0, -7), (-37, 0, -20), (-38, 0, -30), (-37.6, 0, -34)],
             [15, 18, 17.4, 14.2, 10.8, 9.6, 6], [15, 17.5, 16.4, 13, 10, 9, 5.6], bronze, n=60, sides=40)
        # cheek and jaw
        ball(13, bronze, at=(-20, -4.6, -6), scale=(1.0, 0.86, 1.15))
        for j, x in enumerate((-41, -39.6, -37.6)):
            tube([(x - 2.4, -9.6 + j * 0.3, -10 - j * 4.4), (x + 2, -12.6 + j, -9 - j * 4.4), (x + 6, -12.8 + j, -6.6 - j * 4.4)], 0.8, wool, radii=[0.3, 1, 0.3])
        loft([(-18, -2, -14), (-26, -1, -26), (-31, 0, -35), (-34, 0, -38)], [9, 7.4, 6.2, 3], [10, 8.4, 7, 3.4], bronze, n=30, sides=24)
        # nostril, mouth
        for y in (-6.2,):
            loft([(-45.5, y, -26), (-44.5, y - 1.4, -29), (-41.5, y - 1.8, -29.5)], [2.0, 2.6, 0.6], [1.6, 2.0, 0.6], dark, n=12, sides=10)
            tube([(-48, y + 0.6, -24.5), (-46, y - 2.2, -23.6), (-42, y - 3, -26)], 1.2, bronze, radii=[0.5, 1.1, 0.5])
        tube([(-45, -4, -34.6), (-39, -8.2, -33), (-32, -9, -30), (-27, -9.4, -25)], 0.9, dark, radii=[0.8, 1, 0.9, 0.3])
        # wool on the poll and a beard
        for x, y, zz, s in ((-22, -5, 26, 1.0), (-28, -6, 22, 0.9), (-18, -13, 21, 0.9), (-24, 4, 26, 1.0), (-14, -2, 29, 1.05)):
            facing(lock, (x, y, zz), (x * 0.03, -0.55, 0.7), spin=x, scale=s)
        for x, zz, s in ((-28, -39, 0.8), (-24, -35, 0.9), (-20, -29, 0.95)):
            facing(lock, (x, -6, zz), (-0.1, -1, -0.3), spin=zz, scale=s)
        # the brow plate he strikes with
        shield = [(-15, 11), (-13, 17), (-5, 19), (5, 19), (13, 17), (15, 11), (12.4, -4), (6, -15), (0, -19), (-6, -15), (-12.4, -4)]
        plate(shield, 7, goldm, at=(-45, 0, 2), rot=(0, 8, -90), bevel=2.4, taper=0.86)
        plate([(x * 0.7, q * 0.72) for x, q in shield], 5, bronze, at=(-47.6, 0, 2), rot=(0, 8, -90), bevel=1.2, taper=0.9)
        bolt_ = [(2, 12), (-6.5, -1), (-1.4, -1), (-4, -12), (6.5, 3), (1.2, 3), (5, 12)]
        plate(bolt_, 4, glow('#FFE27A', 1.5, '#FFC53F'), at=(-50, 0, 2), rot=(0, 8, -90), bevel=0.8)
        # the eye, deep under a heavy brow
        ball(6, dark, at=(-29, -13.2, 3.4), scale=(1.2, 0.62, 0.95))
        ball(4.9, glow('#FFC83C', 1.7, '#FFB01E'), at=(-29.6, -14.6, 3), scale=(1.15, 0.6, 0.84))
        ball(1.7, dark, at=(-31, -17.4, 3), scale=(1.9, 0.5, 0.75), detail=3)
        ball(0.95, glow('#FFFFFF', 2.2), at=(-32.6, -18, 4.6), detail=2)
        loft([(-41, -10, 3.4), (-33, -16.4, 9.2), (-24, -17.6, 10), (-17, -16, 6)], [1.4, 3.4, 3.2, 0.8], [2, 3.4, 3, 0.8], wool, n=26, sides=14)
        loft([(-37, -14, -1.4), (-30, -16.6, -2.6), (-22, -16, -0.4)], [0.6, 1.7, 0.6], [0.6, 1.5, 0.6], bronze, n=16, sides=12)
        # the collar his bell hangs from
        socket(bronze, goldm, 11.5, -14, -30)


def thunderram_horn():
    """The near horn: it jolts on its own at the blow."""
    bronze, wool, goldm, pale, dark = _ram()
    with head(TILT_M):
        ctrl = ram_horn(-14, veins=glow('#FFB41E', 1.05, '#FFB92E'))
        # shod with gold at root and point
        for i, size, t in ((0, 11.4, 2.5), (9, 2.0, 0.9)):
            q = Vector(ctrl[i]).lerp(Vector(ctrl[1 if i == 0 else 8]), 0.24)
            o = torus(size, t, goldm, at=tuple(q))
            o.rotation_mode = 'QUATERNION'
            o.rotation_quaternion = (Vector(ctrl[1]) - Vector(ctrl[0]) if i == 0 else Vector(ctrl[9]) - Vector(ctrl[8])).to_track_quat('Z', 'Y')
        ball(3.1, gem('#FFB62E', 0.6), at=ctrl[-1], scale=(1, 1, 1.3), rot=(30, 20, 0), detail=2)


def thunderram_ear():
    bronze, wool, goldm, pale, dark = _ram()
    with head(TILT_M):
        loft([(4, -21, 2), (13, -24, 5), (22, -26, 4), (29, -26, 0)], [3, 6.2, 5.4, 0.4], [2.6, 2.6, 2.0, 0.4], bronze, n=30, sides=20)
        loft([(8, -24, 3), (15, -26.6, 4.6), (22, -28, 3.4), (26, -27.6, 1)], [1.2, 3.4, 2.8, 0.3], [1, 1.4, 1, 0.3], mat('#6E3420', rough=0.55), n=24, sides=14)


def thunderram_bell():
    bronze, wool, goldm, pale, dark = _ram()
    with head(TILT_M):
        y = -17
        torus(3.4, 1.2, pale, at=(0, y, -22), rot=(90, 0, 0))
        lathe([(1, -24), (4.4, -25), (6.6, -28), (7.6, -34), (9.2, -39), (11.4, -42.4), (11.2, -44.2), (9, -44)], goldm, at=(0, y, 0))
        torus(7.4, 0.8, pale, at=(0, y, -32.6))
        torus(10.4, 1.0, pale, at=(0, y, -41))
        plate([(1.2, 5), (-3, -0.5), (-0.6, -0.5), (-1.8, -5), (3, 1.2), (0.6, 1.2), (2.4, 5)], 1.6, dark, at=(0, y - 8.0, -36), rot=(-12, 0, 0), bevel=0.3)
        ball(3.4, bronze, at=(0, y, -45.6))


def thunderram_haft():
    bronze, wool, goldm, pale, dark = _ram()
    walnut = L.wood('#5C2F17', '#A8652F', axis='z')
    with_stone = gem('#FFB62E', 0.5)

    def pommel():
        lathe([(8, z(5)), (10.4, z(7)), (11, z(11)), (9, z(16)), (4, z(19.5)), (1, z(20))], goldm)
        torus(10.6, 1.2, pale, at=(0, 0, z(7.4)))
        set_stone(4.6, 4.6, with_stone, pale, (0, -10.4, z(11.6)), rot=(10, 0, 0))

    haft(walnut, leather('#5A2A18'), goldm, goldm, pommel)
    # a bolt inlaid in the shaft above the grip
    lathe([(8.6, z(-50)), (9.4, z(-47)), (8.6, z(-44))], goldm)
    plate([(1.4, 5), (-2.8, -0.4), (-0.6, -0.4), (-1.8, -5), (2.8, 0.8), (0.6, 0.8), (2.4, 5)], 2, glow('#FFE27A', 1.6, '#FFC53F'), at=(0, -5.4, z(-39.4)), bevel=0.3)


def thunderram_cloud():
    """Loose: a small thunderhead. Billows piled on a level base, storm violet below, the last sun on
    top, and one bolt of the horn's gold laid into its brow."""
    base = -12.5
    tones = [Vector(lin(h)[:3]) for h in ('#15102C', '#2C2450', '#574D80', '#A98A88', '#F2BE6C', '#FFE7A8')]
    stone = vcol(rough=0.62, coat=0.12, emit=0.05, rim='#FFCB6A', rim_strength=0.35)
    # x, depth, height, radius: towers behind, a shelf of middling heads, small ones breaking off in front
    puffs = ((-5, 5, 4.2, 11.4), (9.5, 4, 0.5, 9.6), (-15.5, 3, -4, 8.4), (3.6, 1, 8.4, 6.0), (-11, 1, 8.4, 5.4), (19, 1, -4.6, 7.0),
             (-22.6, 0, -8, 5.0), (25.4, -1, -8.8, 3.9), (-7.5, -6, -5.8, 7.4), (6.6, -7, -6.6, 6.8), (15, -6, -8.4, 4.8), (-17, -6, -9, 4.6),
             (13.6, -2, 7.6, 3.8), (-1.2, -9, -9.6, 4.0))
    for i, (x, y, zz, r) in enumerate(puffs):
        def col(q, d, zz=zz):
            # high in the cloud and turned to the sun: both make it gold
            k = 0.5 * (q.z + zz - base) / 28 + 0.34 * (d.z * 0.8 - d.x * 0.35 - d.y * 0.1) + 0.17
            k = max(0.0, min(0.999, k)) * (len(tones) - 1)
            return (*tones[int(k)].lerp(tones[int(k) + 1], k % 1.0), 1)
        o = rock(r * 1.06, r * 0.85, r, stone, at=(x, y, zz), amp=0.17, freq=2.3, seed=i + 1, detail=5, colors=col)
        for v in o.data.vertices:
            low = v.co.z / U + zz - base - 1.6 * math.sin(x * 0.21 + 1)
            if low < 0:
                v.co.z -= low * 0.72 * U
    goldm = glow('#FFD466', 0.55, '#FFC53F')
    bolt_ = [(2.2, 8.4), (-3.4, -0.6), (-0.5, -0.6), (-2.6, -8.6), (3.6, 1.5), (0.7, 1.5), (4.2, 8.4)]
    plate([(x * 1.32 - 0.15, q * 1.13) for x, q in bolt_], 1.6, mat('#120C26', rough=0.6), at=(-0.4, -12.7, -3.6), rot=(-12, 0, 0), bevel=0.3)
    plate(bolt_, 2.2, goldm, at=(-0.4, -13.2, -3.6), rot=(-12, 0, 0), bevel=0.5)


# ====================================================================== LEGENDARY: jadelion
TILT_J = (10, 0, 18)
FACE_AT, FACE_TURN = (-14, -8, 46), -36
BALL_AT = (-33, -7, 18.2)


def _jade():
    jade = L.worked('#0B5A3A', '#1F9E66', '#5CD89A', edge='#C8FFDC', rough=0.16, coat=1.0, strength=0.0, dirt=0.7, soot='#04301F', reach=4.0, wear=0.85)
    deep = L.worked('#04301F', '#0B6440', '#1C9A64', edge='#7CE6B0', rough=0.18, coat=1.0, strength=0.0, dirt=0.75, soot='#02241A', reach=3.0, wear=0.8)
    for m, e in ((jade, 0.07), (deep, 0.05)):
        p = m.node_tree.nodes['Principled BSDF']
        p.inputs['Emission Color'].default_value = lin('#3CE08C')
        p.inputs['Emission Strength'].default_value = e
        p.inputs['Subsurface Weight'].default_value = 0.0
    lacquer = L.worked('#6A0A10', '#C81A20', '#E8323A', edge='#FF8A6A', rough=0.12, coat=1.0, strength=0.0, dirt=0.5, soot='#2A0206')
    goldm = gold(0.17, '#FFC53F')
    pale = metal('#FFE6A0', 0.14, coat=0.5)
    return jade, deep, lacquer, goldm, pale


def paw(x, y, zz, m, claw, k=1.0):
    ball(6.4 * k, m, at=(x, y, zz), scale=(1.25, 1.05, 0.8))
    for j in (-1, 0, 1):
        ball(2.9 * k, m, at=(x - 5.6 * k + abs(j) * 0.8, y + j * 3.7 * k - 1.0, zz - 1.0), scale=(1.15, 0.9, 1), detail=4)
        ball(1.1 * k, claw, at=(x - 8.4 * k + abs(j) * 0.8, y + j * 3.7 * k - 1.2, zz - 2.2), detail=3)


def jadelion_head():
    jade, deep, lacquer, goldm, pale = _jade()
    ruby = gem('#E5324A', 0.35)
    with head(TILT_J):
        # the block: red lacquer in a gold mount
        box(80, 37, 25, lacquer, at=(0, 0, -7), bevel=3)
        box(75, 31.5, 2.4, lacquer, at=(0, 0, 7.3), bevel=0.8)
        for zz in (5.4, -19.4):
            box(85, 41, 4, goldm, at=(0, 0, zz), bevel=1.6)
        for s in (-1, 1):
            box(8, 41.5, 27, goldm, at=(s * 38, 0, -7), bevel=2.4)
        box(6, 34, 24, pale, at=(-44, 0, -7), bevel=2.4)
        box(5, 24, 15, lacquer, at=(-46.4, 0, -7), bevel=2)
        set_stone(5.2, 5.2, ruby, goldm, (-49.4, 0, -7), rot=(0, 0, -90), sides=10)
        box(6, 32, 22, pale, at=(43, 0, -7), bevel=2.4)
        # a carved panel: cloud scrolls about a jade disc
        for s in (-1, 1):
            scroll(s * 20, -8, 6.6, 1.5, goldm, depth=-19.2, radius=1.25, phase=PI / 2, hand=-s)
            scroll(s * 30.5, -5.6, 3.6, 1.2, goldm, depth=-19.2, radius=0.95, phase=PI / 2, hand=s)
        torus(7.6, 1.7, goldm, at=(0, -19.4, -7), rot=(90, 0, 0))
        torus(4.6, 2.2, jade, at=(0, -19.8, -7), rot=(90, 0, 0))
        # the lion, sitting, his weight on the haunch
        loft([(33, 2, 17), (24, 1, 25), (10, 0, 30), (-3, -1, 32), (-12, -2, 30)], [10, 14.5, 13, 13, 9], [10, 13, 12, 12.6, 9], jade, n=50, sides=32)
        ball(12.4, jade, at=(25, -10, 17.5), scale=(1.15, 0.7, 1.1), rot=(0, -18, 0))
        paw(14, -15, 11.6, jade, pale)
        loft([(-2, -9, 30), (-3, -13, 19), (-5, -15, 11)], [7.4, 5.8, 5.2], [6.6, 5.4, 5], jade, n=24, sides=20)
        paw(-9, -15.5, 11.4, jade, pale)
        # curls at the elbow and hip, a saddle cloth of gold
        lock = hidden(snail(5, deep))
        for q, d, s in (((2, -16, 22), (0.2, -1, 0.1), 0.9), ((31, -18, 22), (0.2, -1, 0.2), 1.1), ((24, -18.6, 14), (0, -1, 0), 0.9)):
            facing(lock, q, d, spin=q[0], scale=s)
        for i in range(6):
            ball(2.4 - i * 0.12, deep, at=(34 - i * 6.0, 0.5, 35.5 + math.sin(i * 0.55) * 7.5), scale=(1.3, 1, 1), detail=4)
        # the tail: three flames
        for tip, mid, w in (((50, 4, 60), (52, 4, 38), 5.4), ((36, 5, 62), (42, 5, 44), 4.6), ((61, 4, 46), (54, 4, 32), 4.2)):
            loft([(33, 3, 20), mid, tip], [4, w, 0.3], [4, w * 0.8, 0.3], deep, n=30, sides=18)
        facing(lock, (41, -4, 26), (0.1, -1, 0.1), scale=1.25)
        socket(lacquer, goldm, 11, -21, -33)


@contextmanager
def lion_face():
    """His head is modelled looking straight at us and then turned to the strike."""
    with head(TILT_J):
        g = []
        before = set(bpy.context.scene.collection.objects)
        yield
        g = [o for o in bpy.context.scene.collection.objects if o not in before and o.parent is None]
        group(g, at=FACE_AT, rot=(0, 0, FACE_TURN)).scale = (1.1,) * 3


def jadelion_mane():
    jade, deep, lacquer, goldm, pale = _jade()
    with lion_face():
        lock, back = hidden(snail(6.4, deep)), hidden(snail(6.4, deep, hand=-1))
        ball(18, deep, at=(0, 6, 0), scale=(1.12, 0.8, 1.08))
        for ring, (r, y, n, s, dy) in enumerate(((22.5, 0, 13, 1.12, -0.75), (19.5, 9, 11, 1.1, 0.1))):
            for i in range(n):
                a = TAU * (i + 0.5 * ring) / n + PI / 2
                c, q = math.cos(a), math.sin(a)
                facing(lock if i % 2 else back, (c * r * 1.04, y, q * r), (c, dy, q), spin=a, scale=s)


def jadelion_face():
    jade, deep, lacquer, goldm, pale = _jade()
    ivory = mat('#FFF1D2', rough=0.25, coat=0.6)
    mouth = mat('#7A0E18', rough=0.5)
    tongue = mat('#E8404A', rough=0.3, coat=0.8)
    with lion_face():
        ball(16.5, jade, scale=(1.1, 0.95, 0.98))
        # cheeks, muzzle, a broad flat nose
        for s in (-1, 1):
            ball(7.6, jade, at=(s * 6.6, -14.5, -4), scale=(1.05, 0.95, 0.82))
            ball(5.6, jade, at=(s * 13.2, -8, -5), scale=(0.9, 1, 1))
            tube([(s * 2, -22.8, -4.6), (s * 7, -21.6, -7.6), (s * 13, -15.6, -5.2), (s * 15.5, -11.5, -1)], 1.15, deep, radii=[0.8, 1.1, 1, 0.3])
            for j in range(3):
                ball(0.85, deep, at=(s * (5.4 + j * 2.3), -21.7 + j * 0.9, -3.4 + (j % 2) * 2.2), detail=2)
        ball(4.6, goldm, at=(0, -21, 0.6), scale=(1.35, 0.8, 0.86))
        for s in (-1, 1):
            ball(3.3, goldm, at=(s * 4.6, -20.4, -0.4), scale=(1, 0.8, 0.9), detail=4)
            ball(1.5, mouth, at=(s * 4.6, -23.2, -0.6), scale=(1.1, 0.5, 0.7), detail=3)
        # the open laugh
        ball(9.6, mouth, at=(0, -9.5, -9.4), scale=(1.12, 1, 0.8))
        loft([(-11, -9, -10), (-8, -16, -14.4), (0, -18.6, -15.8), (8, -16, -14.4), (11, -9, -10)], [2.6, 3.4, 3.8, 3.4, 2.6], [2.4, 3, 3.2, 3, 2.4], jade, n=40, sides=16, normal=(0, 0, 1))
        ball(5, tongue, at=(0, -15.6, -11.4), scale=(1.05, 1, 0.5), rot=(12, 0, 0))
        for s in (-1, 1):
            loft([(s * 6.6, -19.4, -8), (s * 6.9, -19.8, -13)], [1.9, 0.2], [1.7, 0.2], ivory, n=8, sides=12)
            loft([(s * 8.2, -15.6, -13), (s * 8.4, -15.9, -8.4)], [1.6, 0.2], [1.5, 0.2], ivory, n=8, sides=12)
            for j in (0.9, 2.9):
                box(1.8, 1.4, 2.0, ivory, at=(s * j, -20.4, -8.4), bevel=0.4)
        # beard: three locks under the chin
        lock = hidden(snail(4.6, deep))
        for x, zz, s in ((-7, -19.4, 0.9), (0, -21.6, 1.1), (7, -19.4, 0.9)):
            facing(lock, (x, -11.5, zz), (x * 0.02, -1, -0.25), spin=x, scale=s)
        # eyes: round, gold-rimmed, wide awake
        for s in (-1, 1):
            ball(5.6, ivory, at=(s * 7.6, -13, 6.4), scale=(1, 0.8, 1))
            torus(5.7, 1.0, goldm, at=(s * 7.6, -13.8, 6.4), rot=(90, 0, s * 14))
            ball(3.3, mat('#2A130C', rough=0.05, coat=1.0), at=(s * 6.8, -16.5, 6), scale=(1, 0.5, 1.05), detail=4)
            ball(0.95, glow('#FFFFFF', 2.4), at=(s * 6.8 - 1.2, -18.2, 7.5), detail=2)
            # brows like flames
            loft([(s * 2.6, -17, 11.2), (s * 7, -16.6, 14.6), (s * 13.6, -11.6, 14.8), (s * 18, -7.4, 19)], [1.6, 3.2, 2.8, 0.3], [1.6, 2.6, 2.2, 0.3], deep, n=26, sides=14)
            # ears
            loft([(s * 13, -3, 11), (s * 18.4, -4, 16.4), (s * 23, -4, 17)], [4.8, 4.8, 0.4], [3, 2.6, 0.4], jade, n=20, sides=16)
        # a gold jewel on the brow
        set_stone(3.4, 3.4, gem('#E5324A', 0.45), goldm, (0, -14.6, 16), rot=(-24, 0, 0), sides=8)


def jadelion_lid():
    """The eyelid of the wink, over his near eye."""
    jade, deep, lacquer, goldm, pale = _jade()
    with lion_face():
        ball(6.2, jade, at=(7.6, -13.4, 6.4), scale=(1.04, 0.92, 1.04))
        tube([(2.8, -17.8, 5), (7.6, -19.8, 3), (12.6, -17, 5.4)], 1.35, mat('#052418', rough=0.4), radii=[0.5, 1.1, 0.5])


def jadelion_paw():
    """The far paw on the ball: it lifts to let the ball go."""
    jade, deep, lacquer, goldm, pale = _jade()
    with head(TILT_J):
        x, y, zz = BALL_AT
        loft([(-10, -4, 32), (-20, -6, 33), (-27, -7.5, 30.4)], [7, 5.8, 5.2], [6.6, 5.6, 5], jade, n=24, sides=20)
        paw(-30, -8, 29, jade, pale, 0.92)


def jadelion_ball():
    """Loose: a pierced gold ball with a ruby in it."""
    jade, deep, lacquer, goldm, pale = _jade()
    ball(9.4, gold(0.2, '#F0A828'))
    for i in range(6):
        a = TAU * i / 6
        c = Vector((math.cos(a) * 0.72, -0.62, math.sin(a) * 0.72)).normalized() * 9.4
        o = torus(2.6, 0.8, pale, at=tuple(c))
        o.rotation_mode = 'QUATERNION'
        o.rotation_quaternion = c.to_track_quat('Z', 'Y')
    torus(9.6, 0.8, pale, rot=(90, 0, 0))
    set_stone(4.2, 4.2, gem('#E5324A', 0.5), pale, (0, -8.8, 0), sides=10)


def jadelion_haft():
    jade, deep, lacquer, goldm, pale = _jade()
    walnut = L.wood('#4A2210', '#8E4E26', axis='z')

    def pommel():
        lathe([(8, z(5)), (10.2, z(7)), (9.4, z(10)), (7, z(11.6))], goldm)
        torus(6.6, 3.1, jade, at=(0, 0, z(18.4)), rot=(90, 0, 0))
        ball(2.2, gem('#E5324A', 0.4), at=(0, -1, z(18.4)), detail=3)

    haft(walnut, leather('#8E1A1C'), goldm, goldm, pommel)
    torus(7.4, 2.6, jade, at=(0, 0, z(-42)))
    for y in (-46, -38):
        torus(6.4, 1.3, goldm, at=(0, 0, z(y)))


# ====================================================================== CELESTIAL: timeglass
TILT_G = (8, 0, 13)
BULB_X, BULB_R = 25.0, 20.5


def clear_glass(strength=1.0):
    """A clear shell: only its shine and its edge show, the rest lets the world inside through."""
    m = bpy.data.materials.new('clear')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    out = n['Material Output']
    n.remove(n['Principled BSDF'])
    through, shine, mix = n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeBsdfGlossy'), n.new('ShaderNodeMixShader')
    shine.inputs['Roughness'].default_value = 0.05
    shine.inputs['Color'].default_value = lin('#FFF4E0')
    lw = n.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.35
    r = n.new('ShaderNodeMapRange')
    l.new(lw.outputs['Facing'], r.inputs['Value'])
    r.inputs['From Min'].default_value, r.inputs['From Max'].default_value = 0.25, 1.0
    r.inputs['To Min'].default_value, r.inputs['To Max'].default_value = 0.0, 0.85 * strength
    r.interpolation_type = 'SMOOTHSTEP'
    l.new(r.outputs['Result'], mix.inputs[0])
    l.new(through.outputs[0], mix.inputs[1])
    l.new(shine.outputs[0], mix.inputs[2])
    l.new(mix.outputs[0], out.inputs['Surface'])
    return m


def _time():
    white = metal('#FFE4AE', 0.16, coat=0.5)       # warm white gold: rims and collars
    goldm = gold(0.17, '#FFBC3A')                  # brass: the body
    enamel = L.worked('#4A0C08', '#A02014', '#D8482C', edge='#FFB08C', metal=0.35, rough=0.18, coat=1.0, strength=0.0, dirt=0.5, soot='#260604')
    star = fresnel('#C81A10', '#FFF0D8', emit=0.5, mid='#FF6A3C')
    return white, goldm, enamel, star


def bowl(stops):
    """The far half of a globe, painted with a sky."""
    m = vcol(rough=0.35, coat=0.6, emit=0.42)

    def sky(u, v):
        a, b = v * TAU, u * PI / 2
        p = (BULB_R * math.sin(b + 1e-3) * math.cos(a), BULB_R * math.cos(b), BULB_R * math.sin(b + 1e-3) * math.sin(a))
        k = max(0.0, min(0.999, p[2] / BULB_R * 0.5 + 0.5)) * (len(stops) - 1)
        i = int(k)
        c, d = lin(stops[i]), lin(stops[i + 1])
        return p, tuple(c[j] + (d[j] - c[j]) * (k - i) for j in range(4))

    surface(40, 64, sky, m, caps=False)


def globe_shell(white):
    ball(BULB_R, clear_glass(), detail=6)


def half_ground(height, colours, seed, amp=2.0):
    """A soft hill that fills the globe from below, its surface seen from a little above."""
    m = vcol(rough=0.6, coat=0.1, emit=0.1)
    r = BULB_R * 0.965

    def hill(u, v):
        a = v * TAU
        if u < 0.55:
            q = u / 0.55
            rim = math.sqrt(r * r - height * height)
            x, y = math.cos(a) * rim * q, math.sin(a) * rim * q
            zz = height + amp * noise.noise(Vector((x * 0.1 + seed, y * 0.1, 0))) * (1 - q ** 4)
        else:
            q = (u - 0.55) / 0.45
            b0 = math.asin(height / r)
            b = b0 + (-PI / 2 + 0.002 - b0) * q
            x, y, zz = math.cos(a) * r * math.cos(b), math.sin(a) * r * math.cos(b), r * math.sin(b)
        k = max(0.0, min(1.0, 0.5 + 0.9 * noise.noise(Vector((x * 0.13, y * 0.13 + seed, zz * 0.13)))))
        c, d = lin(colours[0]), lin(colours[1])
        return (x, y, zz), tuple(c[j] + (d[j] - c[j]) * k for j in range(4))

    surface(60, 72, hill, m, caps=False)


def cottage(x, y, zz, wall, roof, pane, k=1.0):
    box(6 * k, 5 * k, 5 * k, wall, at=(x, y, zz + 2.4 * k), bevel=0.4)
    plate([(-4.4 * k, 0), (4.4 * k, 0), (0, 4.4 * k)], 6.4 * k, roof, at=(x, y, zz + 4.8 * k), bevel=0.5)
    box(1.8 * k, 0.6, 2.2 * k, pane, at=(x - 0.2, y - 2.7 * k, zz + 2.2 * k), bevel=0.2)
    box(1.3 * k, 1.3 * k, 3.6 * k, roof, at=(x + 2 * k, y, zz + 8 * k), bevel=0.2)


def timeglass_day():
    """Loose: a morning, small enough to hold."""
    white, goldm, enamel, star = _time()
    bowl(['#FFFCEC', '#FFF2C0', '#FFDE90', '#FFC064', '#FA9648'])
    half_ground(-5.5, ('#4FB83C', '#A8E05A'), 3)
    ball(5.2, glow('#FFB81E', 0.85, '#FFB010'), at=(6, -2, 7.4))
    for i in range(10):
        a = TAU * i / 10
        c = Vector((math.cos(a), 0, math.sin(a)))
        p = Vector((6, -2, 7.4))
        loft([tuple(p + c * 6.4), tuple(p + c * 9)], [1.1, 0.1], [0.7, 0.1], glow('#FFB81E', 0.95, '#FFC020'), n=4, sides=8)
    puff = mat('#FFFFFF', rough=0.8, emit='#FFF6E8', strength=0.25)
    for x, y, zz, r in ((-9, -8, 5, 2.8), (-6, -9, 6.4, 3.2), (-2.6, -8.4, 5, 2.5), (8, -12, -0.6, 1.8), (10.2, -11.6, 0, 1.5)):
        ball(r, puff, at=(x, y, zz), scale=(1.15, 0.9, 0.85), detail=4)
    cottage(-3.4, -8, -5.4, mat('#FFF1D8', rough=0.6), mat('#E0482A', rough=0.5), mat('#7A4420', rough=0.5))
    trunk, leaf = mat('#7A4420', rough=0.7), noisy(mat('#2FA84A', rough=0.6), [(0.4, '#1E8A3C'), (0.62, '#7AD84E')], scale=6)
    for x, y, h in ((5.6, -9, 1.0), (9.6, -6, 0.8), (-10.4, -5, 0.8)):
        cyl(0.8 * h, 4 * h, trunk, at=(x, y, -5 + h))
        ball(3.1 * h, leaf, at=(x, y, 0.4 * h - 0.8), scale=(1, 1, 1.15), detail=3)
    tube([(-3, -11.4, -5.4), (-1, -14.4, -7), (3, -16.4, -8.4)], 1.0, mat('#F0D8A0', rough=0.7), radii=[0.7, 1, 1.3])
    globe_shell(white)


def timeglass_night():
    """Loose: the same hour on the other side of the world."""
    white, goldm, enamel, star = _time()
    bowl(['#F0A070', '#A85A84', '#46307C', '#1E1850', '#0C0A2E'])
    half_ground(-5.5, ('#1A3A44', '#33686A'), 8)
    moonm = glow('#FFF3C8', 1.15, '#FFE9B0')
    pts = [(6.2 * math.cos(a), 6.2 * math.sin(a)) for a in [math.radians(50 + 260 * i / 40) for i in range(41)]]
    pts += [(3.0 + 5.0 * math.cos(a), 5.0 * math.sin(a)) for a in [math.radians(282 - 204 * i / 34) for i in range(1, 34)]]
    plate(pts, 2.4, moonm, at=(-5.4, -4, 7.4), rot=(0, 18, 0), bevel=0.7)
    R = seeded(12)
    for x, zz, r in ((7, 11, 1.5), (3, 6, 0.8), (11, 5, 1.0), (1, 14, 0.9), (12.6, 0, 0.7), (-13, 1, 0.8), (6, 1, 0.6), (-4, -0.6, 0.6)):
        plate(star_outline(r * 1.6, r * 0.7, 5), 0.6, glow('#FFF6D0', 1.0), at=(x, -2 - R.random() * 2, zz), bevel=0.1)
    cottage(4, -8, -5.4, mat('#7A5A94', rough=0.6), mat('#34184C', rough=0.5), glow('#FFC23C', 2.4), 1.05)
    pine = mat('#0E4A5C', rough=0.6)
    for x, y, h in ((-6, -9, 1.0), (-10.4, -6, 0.85), (-2.4, -11, 0.7), (11.4, -6, 0.8)):
        for j in range(3):
            cyl(3.4 * h * (1 - j * 0.24), 3.6 * h, pine, at=(x, y, -4.4 + j * 2.2 * h), r2=0.3, sides=14)
    globe_shell(white)


def cap(side, white, goldm, enamel, star):
    """An end of the glass: the faces that strike."""
    s = side
    bar(s * 47, 27.5, 5, goldm, sides=72, bevel=1.7)
    torus(27.2, 1.9, white, at=(s * 44.4, 0, 0), rot=(0, 90, 0))
    bar(s * 51.4, 24, 4.6, enamel, sides=72, bevel=1.4)
    torus(24, 1.6, white, at=(s * 53.4, 0, 0), rot=(0, 90, 0))
    for i in range(12):
        a = TAU * i / 12
        long = 3.6 if i % 3 == 0 else 1.9
        box(1.6, 1.6, long, goldm, at=(s * 54, 19.5 * math.cos(a), 19.5 * math.sin(a)), rot=(math.degrees(a) - 90, 0, 0), bevel=0.3)
    reach_ = [14 if i % 4 == 0 else 8 if i % 4 == 2 else 4 for i in range(16)]
    pts = [(math.sin(TAU * i / 16) * q, math.cos(TAU * i / 16) * q) for i, q in enumerate(reach_)]
    plate(pts, 2.4, goldm, at=(s * 54.6, 0, 0), rot=(0, 0, 90), bevel=0.6)
    ball(4.8, star, at=(s * 55.6, 0, 0), scale=(0.6, 1, 1))


def timeglass_ring():
    """Loose: the year, a wheel of brass inlaid with garnet enamel, between white gold rims. The sun and the moon ride on it."""
    white, goldm, enamel, star = _time()
    n = 96
    r = 55.0
    ring_plate(circle(r + 3.4, n), circle(r - 3.4, n), 3, L.worked('#7A4408', '#D8922A', '#F4BC50', edge='#FFE6A0', metal=1.0, rough=0.3, coat=0.3, soot='#4A2404', strength=0.1, relief='brushed'), bevel=0.5)
    ring_plate(circle(r + 1.9, n), circle(r - 1.9, n), 3, enamel, at=(0, -0.7, 0), bevel=0.3)
    torus(r + 3.8, 1.3, white, rot=(90, 0, 0))
    torus(r - 3.8, 1.1, white, rot=(90, 0, 0))
    for i in range(12):
        a = TAU * i / 12
        at_ = (r * math.cos(a), -2, r * math.sin(a))
        if i % 3 == 0:
            ball(4.6, white, at=(at_[0], -0.6, at_[2]), scale=(1, 0.5, 1), detail=4)
            ball(2.9, star, at=(at_[0], -2.4, at_[2]), scale=(1, 0.6, 1), detail=2)
        else:
            plate(star_outline(3.0, 1.2, 5, spin=a - PI / 2), 1.6, goldm, at=at_, bevel=0.3)
    for i in range(60):
        if i % 5:
            a = TAU * i / 60
            ball(0.6, white, at=(r * math.cos(a), -1.8, r * math.sin(a)), detail=2)


def timeglass_rear():
    """What stands behind the globes: the far cap and the far posts."""
    white, goldm, enamel, star = _time()
    with head(TILT_G):
        cap(1, white, goldm, enamel, star)
        for a in (40, -40):
            y, zz = 24.5 * math.cos(math.radians(a)), 24.5 * math.sin(math.radians(a))
            tube([(-44, y, zz), (44, y, zz)], 1.6, goldm)


def timeglass_head():
    white, goldm, enamel, star = _time()
    with head(TILT_G):
        cap(-1, white, goldm, enamel, star)
        # turned posts above and below
        for zz, y in ((25.2, -3), (-25.2, -3)):
            prof = [(1.7, -44), (2.7, -41), (1.8, -38), (2.1, -21), (3.4, -12), (2.3, -8.6), (3.8, -4.4), (4.8, 0), (3.8, 4.4), (2.3, 8.6), (3.4, 12), (2.1, 21), (1.8, 38), (2.7, 41), (1.7, 44)]
            L.smooth_lathe(prof, goldm, at=(0, y, zz), rot=(0, 90, 0))
            for x in (-30, -12, 12, 30):
                torus(3.0, 0.9, white, at=(x, y, zz), rot=(0, 90, 0))
        # the hourglass itself: two bulbs drawn out to one throat
        L.smooth_lathe([(21.6, -44), (22.8, -36), (23.0, -26), (20.4, -15), (13, -7.4), (6, -3), (3.6, 0), (6, 3), (13, 7.4), (20.4, 15), (23.0, 26), (22.8, 36), (21.6, 44)],
                       clear_glass(1.0), rot=(0, 90, 0), sides=96, steps=8)
        # window light on each bulb, drawn as a glint and not left to chance
        for x in (-30, 20):
            loft([(x - 5, -13.6, 16.4), (x - 1, -11.6, 18.6), (x + 4, -10.6, 19.6)], [0.3, 0.85, 0.3], [0.3, 0.4, 0.3], glow('#FFFFFF', 0.95), n=20, sides=10)
        # gold leading along the glass, so its shape is read before the worlds inside it
        for s in (-1, 1):
            for up in (-1, 1):
                tube([(s * x, -2, up * q) for x, q in ((5, 5.4), (8, 8.6), (13, 13.6), (20, 20.8), (27, 23.4), (36, 23.4), (43, 22.2))], 1.1, goldm)
        # the throat: a white gold ring and a ruby
        torus(6.8, 2.6, white, rot=(0, 90, 0))
        for s in (-1, 1):
            torus(6.6, 1.0, goldm, at=(s * 3, 0, 0), rot=(0, 90, 0))
        for zz in (8, -8):
            L.smooth_lathe([(2.6, 0), (1.6, 5), (2.4, 11), (1.8, 16)], white, at=(0, -3, zz), rot=(0 if zz > 0 else 180, 0, 0))
        torus(9.4, 1.5, goldm, at=(0, -8.6, 0), rot=(90, 0, 0))
        for i in range(8):
            a = TAU * i / 8
            c = Vector((math.cos(a), 0, math.sin(a)))
            ln = 16.5 if i % 2 == 0 else 13
            loft([tuple(Vector((0, -8.6, 0)) + c * 9), tuple(Vector((0, -8.2, 0)) + c * ln)], [2.4, 0.15], [1.6, 0.15], white, n=6, sides=10)
        set_stone(6.6, 6.6, gem('#FF3A22', 0.4), white, (0, -9.8, 0), sides=12, claws=4)
        # the same above and below: the game turns the glass over at every blow
        for up in (-1, 1):
            plate(star_outline(7.4, 3.0, 5, spin=0 if up > 0 else PI), 3.4, goldm, at=(0, -3 if up > 0 else -11, up * 33.5), bevel=0.9)
            ball(2.0, star, at=(0, -5.4 if up > 0 else -13.4, up * 33.5), detail=3)


def timeglass_haft():
    white, goldm, enamel, star = _time()

    def pommel():
        lathe([(8, z(5)), (10, z(7)), (8.6, z(10)), (4.6, z(12))], white)
        # a little hourglass of its own
        L.smooth_lathe([(6.6, z(12.4)), (6.2, z(14.6)), (1.6, z(18.6)), (6.2, z(22.6)), (6.6, z(24.6))], star)
        lathe([(7.6, z(24)), (8, z(26)), (5, z(28)), (1, z(28.6))], goldm)
        torus(7.4, 1.2, goldm, at=(0, 0, z(12.4)))

    with head(TILT_G):
        socket(enamel, white, 10, -26, -39)
    walnut = L.wood('#4A2412', '#9C5A2A', axis='z')
    haft(walnut, leather('#9C2414'), goldm, white, pommel)
    for i in range(5):
        plate(star_outline(2.2 - i * 0.22, 0.9, 4), 1.2, glow('#FFF3C8', 1.4, '#FFE08A'), at=(0, -5.6, z(-37.6 - i * 2.9)), bevel=0.2)
    lathe([(7.6, z(-52.5)), (9, z(-50)), (7.6, z(-47.8))], goldm)


def timeglass_sun():
    """Loose: the sun that circles the glass."""
    goldm = gold(0.2, '#FFC02A')
    ball(6.6, glow('#FFB81E', 1.0, '#FFAE10'))
    for i in range(12):
        a = TAU * i / 12
        k = 13 if i % 2 == 0 else 10.4
        c = Vector((math.cos(a), 0, math.sin(a)))
        loft([tuple(c * 7.4), tuple(c * k)], [2.0, 0.15], [1.3, 0.15], goldm, n=6, sides=10)
    torus(6.9, 1.1, goldm, rot=(90, 0, 0))
    for s in (-1, 1):
        ball(0.8, mat('#7A3A08', rough=0.4), at=(s * 2.2, -6.2, 1), detail=2)
    tube([(-2.2, -6.2, -1.6), (0, -6.6, -2.8), (2.2, -6.2, -1.6)], 0.45, mat('#7A3A08', rough=0.4))


def timeglass_moon():
    """Loose: and the moon, on the far side of the same path."""
    m = noisy(mat('#FFF4E0', rough=0.35, coat=0.6, emit='#FFE8C0', strength=0.22), [(0.4, '#E0C4A4'), (0.62, '#FFFAF0')], scale=4)
    pts = [(9.4 * math.cos(a), 9.4 * math.sin(a)) for a in [math.radians(50 + 260 * i / 40) for i in range(41)]]
    pts += [(4.6 + 7.6 * math.cos(a), 7.6 * math.sin(a)) for a in [math.radians(282 - 204 * i / 34) for i in range(1, 34)]]
    plate(pts, 5, m, bevel=1.7)
    ball(1.6, glow('#FFFFFF', 1.6), at=(5.4, -1, 1), detail=3)
    plate(star_outline(4.0, 1.5, 5), 2, gold(0.2, '#FFD66A'), at=(5.2, -2, 0.6), bevel=0.4)


# ====================================================================== EPIC: coralcrown
TILT_C = (9, 0, 16)


def _reef():
    brass = L.worked('#7A4A12', '#C98A2E', '#F2C25A', edge='#FFF0B4', metal=1.0, rough=0.24, coat=0.3, relief='fine', strength=0.14, dirt=0.85, soot='#0E4A44', reach=6.0)
    pale = metal('#FFE2A0', 0.17, coat=0.5)
    coral = L.worked('#A81E3A', '#F0484E', '#FF7A5E', edge='#FFD0B0', rough=0.5, coat=0.25, relief='pebble', strength=0.28, dirt=0.55, soot='#5A0A2A', scale=1.0)
    teal = L.worked('#06504E', '#12928A', '#30CDB8', edge='#A8FFE8', rough=0.4, coat=0.4, relief='pebble', strength=0.2, dirt=0.6, soot='#04302E')
    tip = mat('#FFCFAE', rough=0.35, coat=0.6, emit='#FF9A78', strength=0.3)
    return brass, pale, coral, teal, tip


def grow(R, p, d, ln, r, level, m, tip, deep=2, spread=0.62):
    """A branch of coral, forking as it goes."""
    e = p + d * ln
    mid_ = p + d * ln * 0.5 + Vector((R.uniform(-1.6, 1.6), R.uniform(-1, 1), R.uniform(-1, 1)))
    loft([tuple(p), tuple(mid_), tuple(e)], [r, r * 0.8, r * 0.7], [r, r * 0.8, r * 0.7], m, n=14, sides=14,
         cross=lambda u, a: (1 + 0.06 * math.sin(a * 3 + u * 11),) * 2)
    ball(r * 0.72, tip if level >= deep else m, at=tuple(e), detail=3)
    if level < deep:
        for s in ((-1, 1) if level else (-1, 0.1, 1)):
            a = s * spread * R.uniform(0.8, 1.15)
            nd = Vector((d.x * math.cos(a) - d.z * math.sin(a), d.y + R.uniform(-0.3, 0.15), d.x * math.sin(a) + d.z * math.cos(a))).normalized()
            grow(R, p + d * ln * R.uniform(0.8, 0.98), nd, ln * R.uniform(0.6, 0.76), r * 0.74, level + 1, m, tip, deep, spread)


def coralcrown_head():
    brass, pale, coral, teal, tip = _reef()
    with head(TILT_C):
        # the anchor: a crown, two arms, and a fluke on each that ends in a flat face
        for s in (-1, 1):
            loft([(0, 0, 0), (s * 16, 0, 1.6), (s * 30, 0, 0.6), (s * 41, 0, -1)], [12, 11, 10.6, 12.4], [12, 11, 10.6, 12.4], brass, n=40, sides=36, normal=(0, -1, 0))
            bar(s * 44, 16.5, 7, brass, bevel=2.2)
            torus(16.4, 1.4, pale, at=(s * 41, 0, 0), rot=(0, 90, 0))
            bar(s * 48.6, 13, 4, pale, bevel=1.4)
            # the fluke: a broad barb, swept down and in
            plate([(s * 47, -8), (s * 50, -20), (s * 39, -40), (s * 30, -24), (s * 34, -10)][::s], 9, brass, bevel=2.2)
            tube([(s * 40.6, -4.8, -12), (s * 41, -5.4, -24), (s * 39.4, -4.8, -36)], 1.5, pale, radii=[0.6, 1.2, 0.5])
        for x in (-18, 18):
            torus(12.2, 2.0, pale, at=(x, 0, 1.4), rot=(0, 90, 0))
        # shells and weed that came with it
        R = seeded(8)
        for x, a, r in ((-31, 38, 3.0), (-27, 66, 2.2), (30, 30, 2.8), (33, 58, 2.1), (26, 8, 2.0), (-34, 8, 1.9)):
            d = Vector((0, -math.cos(math.radians(a)), math.sin(math.radians(a))))
            b0 = Vector((x, 0, 0)) + d * 10.4
            loft([tuple(b0), tuple(b0 + d * r * 1.3)], [r, r * 0.5], [r, r * 0.5], mat('#F2E4C8', rough=0.6), n=6, sides=10)
            ball(r * 0.36, mat('#3A2A24', rough=0.8), at=tuple(b0 + d * r * 1.3), detail=2)
        # reef rock over the crown, holding everything together
        for x, y, zz, r_ in ((-17, 0, 9.5, 9), (-5, -3, 12.5, 11), (9, -2, 12.5, 11), (20, 1, 9, 9), (2, 3, 15, 10)):
            rock(r_ * 1.1, r_, r_ * 0.8, teal, at=(x, y, zz), amp=0.3, freq=2.4, seed=int(x + 40), detail=5)
        for x, y, zz, r in ((-19, -8, 11, 4.4), (19, -9, 10, 4.8), (-9, -12, 14, 3.4), (10, -12.6, 13, 3.6)):
            ball(r, coral, at=(x, y, zz), scale=(1.1, 0.9, 0.9), detail=4)
        # an open shell for the pearl, on the front of the crown
        for i in range(9):
            a = math.radians(14 + 19 * i)
            c, q = math.cos(a), math.sin(a)
            loft([(0, -11, -3), (c * 8, -14, -3 + q * 8), (c * 14, -15.6, -3 + q * 14)], [1.4, 2.5, 2.3], [1.2, 1.7, 1.0], pale, n=12, sides=12)
        loft([(-12, -13, -5), (0, -17, -9.4), (12, -13, -5)], [2, 4, 2], [3, 5, 3], pale, n=20, sides=16, normal=(0, 0, 1))
        socket(brass, pale, 11, -10, -30)


def coralcrown_crown():
    """The coral itself: it glows and shivers."""
    brass, pale, coral, teal, tip = _reef()
    with head(TILT_C):
        # a sea fan behind, then the red coral, thick at the foot and lit at the tips
        R = seeded(33)
        for x, dx in ((-13, -0.5), (12, 0.5), (0, 0.05)):
            grow(R, Vector((x, 9, 12)), Vector((dx, 0.1, 1)).normalized(), 17, 2.7, 0, teal, mat('#B8FFEC', rough=0.35, emit='#40F0D0', strength=0.5), 3, 0.5)
        R = seeded(21)
        for x, d, ln, r in ((-1, (0.0, 0, 1), 20, 6.4), (-20, (-0.55, -0.05, 1), 15, 5.4), (20, (0.55, -0.05, 1), 15.5, 5.4), (-10, (-0.16, -0.2, 1), 10, 4.0), (10, (0.2, -0.2, 1), 10.5, 4.0)):
            grow(R, Vector((x, -1, 12)), Vector(d).normalized(), ln, r, 0 if ln > 12 else 1, coral, tip)
        # brain and tube corals at the foot
        for x, y, zz, h in ((-9, -8, 15, 9), (-5.6, -9, 14, 6.4), (8, -8, 15, 8), (11.4, -9, 13, 5.6), (-12, -7, 13, 5.6)):
            loft([(x, y, zz), (x * 1.06, y - 0.6, zz + h)], [2.2, 2.9], [2.2, 2.9], teal, n=10, sides=14)
            torus(2.5, 0.9, mat('#C8FFF0', rough=0.3, emit='#30E0C0', strength=0.4), at=(x * 1.06, y - 0.6, zz + h))


def coralcrown_pearl():
    """Loose: the pearl in its shell."""
    m = vcol(rough=0.08, metal_=0.35, coat=1.0, emit=0.2, rim='#A8FFF4')

    def surf(u, v):
        a, b = v * TAU, (u - 0.5) * PI
        p = Vector((math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b)))
        n = noise.noise(p * 1.6 + Vector((3, 1, 2)))
        c = Vector(lin('#FFF4EC')[:3]).lerp(Vector(lin('#FFB8C8')[:3]), max(0, min(1, n * 2 + 0.1))).lerp(Vector(lin('#A0F0E8')[:3]), max(0, min(1, -n * 2)))
        return tuple(p * 8.2), (*c, 1)

    surface(40, 48, surf, m)
    ball(1.6, glow('#FFFFFF', 1.6), at=(-3, -7.2, 3.4), scale=(1.2, 0.3, 0.8), detail=3)


def coralcrown_anemone():
    """Loose: an anemone seen a little from above; it closes at the blow."""
    foot = mat('#0E7E86', rough=0.4, coat=0.5)
    arm = vcol(rough=0.35, coat=0.5, emit=0.16)
    lathe([(6, -9), (5, -5), (6.4, -1), (5.6, 0.6)], foot)
    R = seeded(5)
    for ring, (n, far, up) in enumerate(((13, 12.4, 5.5), (9, 7.6, 9.4), (5, 3.2, 11.6))):
        for i in range(n):
            a = TAU * (i + 0.4 * ring) / n
            c, s = math.cos(a), math.sin(a)
            f = far * R.uniform(0.92, 1.08)
            loft([(c * 3.4, s * 3, 0), (c * f * 0.75, s * f * 0.5, up * 0.72), (c * f, s * f * 0.62, up)], [1.7, 1.5, 1.1], [1.7, 1.5, 1.1], arm, n=16, sides=12,
                 colors=['#0FA0A0', '#40E0C8', '#C8FFF0'])
            ball(1.45, mat('#FF9AD0', rough=0.3, coat=0.6, emit='#FF5AA8', strength=0.3), at=(c * f, s * f * 0.62, up), detail=3)


def coralcrown_fish():
    """Loose: the lodger, swimming to the left."""
    body_ = vcol(rough=0.22, coat=0.9, emit=0.1)
    O, W, D = lin('#FF9A1E'), lin('#FFF6E4'), lin('#143A5A')

    def skin(u, v):
        x = -9 + 17 * u
        h = 5.4 * math.sin(PI * min(1, u * 0.9 + 0.06)) ** 0.75
        a = v * TAU
        c = O
        for at_ in (0.3, 0.64):
            e = abs(u - at_ + 0.02 * math.cos(a))
            c = W if e < 0.05 else D if e < 0.072 else c
        return (x, 0.62 * h * math.cos(a), h * math.sin(a)), c

    surface(90, 48, skin, body_)
    fin = vcol(rough=0.3, coat=0.8, emit=0.15)
    for tip, w in (((14.6, 0, 6), 3.2), ((14.6, 0, -6), 3.2)):
        loft([(6.6, 0, 0), (11, 0, tip[2] * 0.55), tip], [1.2, w, 0.6], [0.8, 0.7, 0.3], fin, n=16, sides=12, colors=['#FF9A1E', '#FFB84A', '#143A5A'])
    loft([(-3, 0, 4.4), (1, 0, 8), (6, 0, 7)], [1, 2.8, 0.4], [0.7, 0.6, 0.3], fin, n=16, sides=10, colors=['#FF9A1E', '#FFC860', '#143A5A'])
    loft([(-2, -3.4, -1), (2, -5, -2.4), (4.6, -5, -1.4)], [0.8, 2, 0.6], [0.6, 0.6, 0.3], fin, n=12, sides=10, colors=['#FF9A1E', '#FFC860', '#143A5A'])
    ball(2.1, mat('#FFFFFF', rough=0.1, coat=1.0), at=(-6, -2.2, 1.4), scale=(1, 0.5, 1), detail=4)
    ball(1.25, mat('#10202A', rough=0.05, coat=1.0), at=(-6.4, -3.1, 1.4), scale=(1, 0.5, 1), detail=3)
    ball(0.42, glow('#FFFFFF', 2), at=(-6.9, -3.8, 2), detail=2)


def coralcrown_haft():
    brass, pale, coral, teal, tip = _reef()
    oak = L.wood('#4E2A14', '#A06A38', axis='z')

    def pommel():
        # the anchor's ring, with a turn of rope
        lathe([(7.6, z(5)), (8.8, z(7)), (6, z(10)), (4.4, z(12))], brass)
        torus(6.6, 2.3, brass, at=(0, 0, z(17.6)), rot=(90, 0, 0))

    haft(oak, leather('#0E5E5C'), pale, brass, pommel)
    hemp = noisy(mat('#C9A063', rough=0.8), [(0.35, '#8E6530'), (0.55, '#C99E58'), (0.7, '#EBCB88')], scale=9, bump=0.4)
    rope(helix(z(-37), z(-46), 6.6, 3), hemp, coil=1.0, strand=1.35, pitch=9)
    # one shoot of coral climbs the shaft
    R = seeded(2)
    grow(R, Vector((6.6, -4, z(-36))), Vector((0.8, -0.1, 0.7)).normalized(), 6, 2.2, 1, coral, tip)


# ====================================================================== assembly
def P(part, at=None, rot=0.0, k=1.0):
    return part, at, rot, k


SKINS = {
    'thunderram': dict(parts=['haft', 'head', 'ear', 'horn', 'bell', 'cloud'], loose=['cloud'], bloom=0.2,
                       still=[P('cloud', (42, -36), 0, 0.74), P('haft'), P('head'), P('ear'), P('horn'), P('bell'), P('cloud', (-40, -30), 0, 0.62)]),
    'jadelion': dict(parts=['haft', 'head', 'mane', 'face', 'ball', 'paw', 'lid'], loose=['ball'], bloom=0.14,
                     still=[P('haft'), P('head'), P('ball', on_design(BALL_AT, TILT_J)), P('paw'), P('mane'), P('face')]),
}
SKINS.update({
    'timeglass': dict(quality=81, parts=['ring', 'haft', 'rear', 'head', 'day', 'night', 'sun', 'moon'], loose=['ring', 'day', 'night', 'sun', 'moon'], bloom=0.16,
                      still=[P('ring', (0, -80), 0, 1), P('moon', (39, -119), 0, 1), P('sun', (-39, -119), 0, 1), P('rear'), P('haft'), P('day', on_design((-BULB_X, 0, 0), TILT_G)),
                             P('night', on_design((BULB_X, 0, 0), TILT_G)), P('head')]),
    'coralcrown': dict(parts=['haft', 'head', 'crown', 'pearl', 'anemone', 'fish'], loose=['pearl', 'anemone', 'fish'], bloom=0.12,
                       still=[P('haft'), P('crown'), P('head'), P('pearl', on_design((0, -17, 2), TILT_C)), P('anemone', on_design((-24, -8, 16), TILT_C), -14, 0.8),
                              P('anemone', on_design((25, -9, 15), TILT_C), 14, 0.68), P('fish', (28, -132), 0, 0.95)]),
})


def raw(skin, part, small):
    return os.path.join(SCRATCH, 'small' if small else 'raw', f'{skin}_{part}.png')


def render_part(skin, part, small):
    sc = scene(8 if small else 24)
    sc.cycles.adaptive_threshold = 0.04
    sc.cycles.use_adaptive_sampling = True
    globals()[f'{skin}_{part}']()
    sc.render.resolution_x = sc.render.resolution_y = SMALL if small else FINAL
    sc.render.filepath = raw(skin, part, small)
    os.makedirs(os.path.dirname(sc.render.filepath), exist_ok=True)
    bpy.ops.render.render(write_still=True)


def finished(skin, part, small):
    img = Image.open(raw(skin, part, small)).convert('RGBA')
    return img if small else keylined(img, SKINS[skin].get('bloom', 0))


def stamp(canvas, img, at, rot, k):
    """A loose part put on the frame the way the game does it."""
    s = canvas.width / SPAN
    cut = img.crop(img.getchannel('A').getbbox())
    cx, cy = (v / 2 for v in img.size)
    box_ = img.getchannel('A').getbbox()
    off = Vector(((box_[0] + box_[2]) / 2 - cx, (box_[1] + box_[3]) / 2 - cy)) * k
    cut = cut.resize((max(1, round(cut.width * k)), max(1, round(cut.height * k))), Image.LANCZOS).rotate(-rot, Image.BICUBIC, expand=True)
    x = (at[0] + SPAN / 2) * s + off.x - cut.width / 2
    y = (at[1] - CY + SPAN / 2) * s + off.y - cut.height / 2
    layer = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
    layer.paste(cut, (round(x), round(y)))
    canvas.alpha_composite(layer)


def assembled(skin, small):
    spec = SKINS[skin]
    pics = {p: finished(skin, p, small) for p in spec['parts'] if os.path.exists(raw(skin, p, small))}
    canvas = Image.new('RGBA', next(iter(pics.values())).size, (0, 0, 0, 0))
    for part, at, rot, k in spec.get('still') or [P(p) for p in spec['parts'] if p not in spec['loose']]:
        if part not in pics:
            continue
        if at is None and rot == 0:
            canvas.alpha_composite(pics[part])
        else:
            stamp(canvas, pics[part], at or (0, CY), rot, k)
    return canvas, pics


def look(skins, path, small):
    """Each skin large, at 86 and 60 px, on wood; and in grey."""
    big = 640
    sheet = Image.new('RGB', (big * len(skins), big + 110), (110, 66, 38))
    for i, s in enumerate(skins):
        img = assembled(s, small)[0]
        a = img.resize((big, big), Image.LANCZOS)
        sheet.paste(a, (i * big, 0), a)
        cut = img.crop(img.getchannel('A').getbbox())
        x = i * big + 20
        for px in (100, 86, 60):
            k = px / max(cut.size)
            t = cut.resize((round(cut.width * k), round(cut.height * k)), Image.LANCZOS)
            sheet.paste(t, (x, big), t)
            grey = Image.merge('RGBA', (*(t.convert('L'),) * 3, t.getchannel('A')))
            sheet.paste(grey, (x + 110, big), grey)
            x += 215
    sheet.save(path)


def main():
    args = sys.argv[1:]
    small, write = '--preview' in args, '--export' in args
    path = args[args.index('--sheet') + 1] if '--sheet' in args else os.path.join(SCRATCH, 'sheet.png')
    names = [a for a in args if not a.startswith('--') and a != path]
    os.makedirs(SCRATCH, exist_ok=True)
    skins = []
    for n in names:
        skin, _, part = n.partition(':')
        if skin not in skins:
            skins.append(skin)
        for p in part.split(',') if part else ([] if write else SKINS[skin]['parts']):
            render_part(skin, p, small)
            print('RENDERED', skin, p, flush=True)
    if write:
        for s in skins:
            still, pics = assembled(s, False)
            K.export(s, pics, still=still, loose=SKINS[s]['loose'], quality=SKINS[s].get('quality', 88), face=SKINS[s].get('face'),
                     part_px=SKINS[s].get('part_px'))
    look(skins, path, small)


if __name__ == '__main__':
    main()
