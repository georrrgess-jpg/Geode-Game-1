"""Version 8 skins, lane 4, second half: moonmoth, compass, crystalorgan, chessrook, logcabin.

Same frame, pivot and light as art/skins.py. Every part the game moves is a render of its own on the
shared frame; skins_lib.export writes src/assets/skins/<id>_<part>.webp, the still and <id>.meta.ts.

    GEAR_SCRATCH=<folder> python art/skins8b.py [skin[:part] ...] [--quick] [--still] [--export]

--quick renders small previews and never touches the game's files; --still only puts the parts together;
--export writes what was rendered.
"""
import math
import os
import sys
from contextlib import contextmanager

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
from mathutils import Euler, Vector, noise  # noqa: E402
from PIL import Image  # noqa: E402

import hammers_lib as L  # noqa: E402
import skins_lib as K  # noqa: E402
from skins import head as plain_head  # noqa: E402
from skins_lib import *  # noqa: E402,F401,F403

SCRATCH = os.environ.get('GEAR_SCRATCH', '/tmp/skins8b')
FULL, SMALL = 832, 416
PI, TAU = math.pi, math.tau


def P(name, at=None, rot=0.0, k=1.0, flip=False):
    """A part of the still: where a loose one stands, or that a wing is mirrored."""
    return dict(name=name, at=at, rot=rot, k=k, flip=flip)


# ---------------------------------------------------------------- the workshop's materials
def walnut(axis='x', scale=1.0):
    return L.worked('#5C2F17', '#9C5A2A', '#D8924A', edge='#F0B878', rough=0.38, coat=0.5, grain=axis, scale=scale,
                    strength=0.12, wear=0.6, dirt=0.6)


def brass(relief=None, rough=0.22):
    return L.worked('#A8620C', '#E8A42C', '#FFC53F', edge='#FFF0B4', metal=1.0, rough=rough, coat=0.25, relief=relief,
                    strength=0.14 if relief else 0.0, wear=0.8, dirt=0.75)


@contextmanager
def head(rot, k=1.0):
    """The head-local space of art/skins.py, `k` times as large about the head's centre."""
    before = set(bpy.context.scene.collection.objects)
    with plain_head(rot=rot):
        yield
    for o in bpy.context.scene.collection.objects:
        if o not in before and o.type == 'EMPTY' and o.parent is None:
            o.scale = (k,) * 3


def flat_facets(obj):
    for poly in obj.data.polygons:
        poly.use_smooth = False
    return obj


def on_face(p, rot, k=1.0):
    """Where a point of a turned head lands on the design."""
    q = Euler(tuple(math.radians(a) for a in rot)).to_matrix() @ (Vector(p) * k)
    return round(q.x, 1), round(-80 - q.z, 1)


def grip(shaft, wrap, metal_, top=-60, r=5.4, pitch=4.6, rise=-31):
    """A turned haft, bound with a strip, with brass at both ends of the binding."""
    lathe([(r * 0.92, z(6)), (r * 1.02, z(-10)), (r, z(-34)), (r * 1.08, z(top))], shaft, sides=48)
    L.binding(z(0), z(rise), 6.6, 6.3, pitch, wrap)
    for y in (rise, 2):
        lathe([(6.2, z(y + 3)), (8.0, z(y + 2.4)), (8.6, z(y + 1.2)), (7.6, z(y)), (8.6, z(y - 1.2)), (8.0, z(y - 2.4)),
               (6.0, z(y - 3.2))], metal_, sides=56)


# ====================================================================== EPIC: moonmoth
TILT_M = (8, 0, 17)
SILK = ('#2E9C78', '#7ADBA6', '#C4F6CC', '#F2FFE6')


def _moth():
    silk = vcol(rough=0.2, coat=0.9, emit=0.16)
    return dict(brass=brass(), pale=L.worked('#A8843C', '#E8D49C', '#FFF4D0', metal=1.0, rough=0.2, wear=0.7, dirt=0.5),
                walnut=walnut('x'), silk=silk, plum=mat('#8C2F4E', rough=0.3, coat=0.8, emit='#8C2F4E', strength=0.1),
                fur=mat('#F6E4C4', rough=0.85))


def moonmoth_haft():
    m = _moth()
    grip(walnut('z'), leather('#2F8C70'), m['brass'])
    # leaf collar under the lantern
    lathe([(6, z(-60)), (11, z(-56)), (9, z(-52)), (6.4, z(-49))], m['brass'])
    for s in (-1, 1):
        scroll(s * 11.5, z(-51), 5.6, 1.1, m['brass'], depth=-3, radius=1.25, phase=PI / 2, hand=-s)
    # the pommel: a moonstone held in a crescent
    ball(5.6, fresnel('#4CC0A0', '#F4FFF0', emit=0.35, mid='#A8F0CC'), at=(0, -1, z(12.5)))
    n = 25
    tube([(8.2 * math.cos(math.radians(150 + 240 * i / (n - 1))), -1, z(12.5) + 8.2 * math.sin(math.radians(150 + 240 * i / (n - 1))))
          for i in range(n)], 1.9, m['brass'], radii=[0.25 + 0.95 * math.sin(PI * i / (n - 1)) for i in range(n)])


def moonmoth_head():
    m = _moth()
    light = mat('#FFE9A8', rough=0.12, coat=1.0)
    nodes, links, p = L._nodes(light)
    lw = nodes.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.42
    r = K._ramp_node(nodes, [(0.0, '#FFCE62'), (0.3, '#F8A028'), (0.62, '#CC6212'), (1.0, '#8C3408')])
    links.new(lw.outputs['Facing'], r.inputs['Fac'])
    links.new(r.outputs['Color'], p.inputs['Base Color'])
    links.new(r.outputs['Color'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = 0.5
    dark = L.worked('#7C4408', '#C8841C', '#F0B43C', edge='#FFE8A8', metal=1.0, rough=0.24, wear=0.8, dirt=0.7)
    with head(rot=TILT_M):
        bar(0, 15.4, 48, light, bevel=2)
        for s in (-1, 1):
            lathe([(9, 0), (17.6, 0.6), (18.6, 2.2), (18.6, 4.2), (16.8, 5.4), (15.6, 6.4)], m['brass'], at=(s * 20.5, 0, 0),
                  rot=(0, s * 90, 0))
        for i in range(10):
            a = TAU * (i + 0.5) / 10
            tube([(-21, 17.0 * math.sin(a), 17.0 * math.cos(a)), (0, 18.2 * math.sin(a), 18.2 * math.cos(a)),
                  (21, 17.0 * math.sin(a), 17.0 * math.cos(a))], 1.35, dark)
        for x in (-10.5, 10.5):
            torus(17.4, 1.2, dark, at=(x, 0, 0), rot=(0, 90, 0))
        # the wooden striking heads, hooped
        for s, ln in ((-1, 23), (1, 15)):
            x0 = s * 25
            lathe([(15.4, 0), (18.2, 1.2), (19.6, ln * 0.45), (19.2, ln - 1.4), (17.4, ln)], m['walnut'], at=(x0, 0, 0),
                  rot=(0, s * 90, 0), sides=72)
            torus(19.6, 1.7, m['brass'], at=(x0 + s * ln * 0.78, 0, 0), rot=(0, 90, 0))
        lathe([(0.2, 0), (13.5, 0), (15.2, 1.0), (13.0, 2.0), (0.2, 2.6)], m['brass'], at=(-47.4, 0, 0), rot=(0, -90, 0))
        crescent = [(9 * math.cos(math.radians(t)), 9 * math.sin(math.radians(t))) for t in range(60, 301, 12)]
        crescent += [(3.4 + 6.9 * math.cos(math.radians(t)), 6.9 * math.sin(math.radians(t))) for t in range(290, 69, -12)]
        plate(crescent, 1.6, m['pale'], at=(-50.4, 0, 0), rot=(0, 0, -90), bevel=0.5)
        cyl(9.6, 14, m['brass'], at=(0, 0, -21), bevel=1.6)


def moonmoth_moth():
    """Body, head and feelers: she sits on top of the lamp and looks at the player."""
    m = _moth()
    fur, amber = m['fur'], mat('#38160C', rough=0.05, coat=1.0)
    with head(rot=(6, 0, 0)):
        def body_(u, v):
            a = v * TAU
            r = (2.6 + 5.4 * math.sin(PI * min(1, u * 0.62 + 0.12)) ** 0.8) * (1 - 0.45 * u ** 3)
            seam = abs(math.sin(u * PI * 5.0)) ** 0.5
            r *= 0.86 + 0.14 * seam
            tuft = 0.5 * noise.noise(Vector((math.cos(a) * 3, u * 16, math.sin(a) * 3)))
            c = mix_(lin('#C08C50'), lin('#FBE8C8'), seam)
            return (math.cos(a) * (r + tuft), -17 - 2 * math.sin(PI * u) + math.sin(a) * (r + tuft) * 0.9, 36 - 24 * u), c
        surface(60, 40, body_, vcol(rough=0.8, coat=0.1, emit=0.1))
        # the ruff of the thorax: overlapping tufts
        R = seeded(3)
        for i in range(46):
            a, h = R.uniform(0, PI), R.uniform(0, 1)
            x, y = math.cos(a) * 8.0, -17 - math.sin(a) * 7.4
            d = Vector((math.cos(a), -math.sin(a) * 0.9, -0.9))
            p0 = Vector((x * 0.8, y + 1.5, 37 - h * 9))
            loft([p0, p0 + d * 2.4, p0 + d * 4.6 + Vector((0, 0, -1.2))], [1.5, 1.7, 0.1], [0.9, 1.0, 0.1], fur, n=8, sides=8)
        ball(5.6, fur, at=(0, -18.5, 42), scale=(1.1, 1, 0.95))
        for s in (-1, 1):
            ball(2.7, amber, at=(s * 3.6, -22.4, 42.6), detail=4)
            ball(0.75, glow('#FFFFFF', 2.0), at=(s * 3.6 - 0.9, -24.8, 43.9), detail=2)
            # feather feelers: a quill with a comb on both sides
            quill = spline([(s * 2.4, -19, 46), (s * 8, -20, 52), (s * 16, -20, 55), (s * 24, -20, 54)], 26)
            tube([tuple(q) for q in quill], 0.8, m['brass'], radii=[1.3 - 0.9 * i / 25 for i in range(26)])
            for i in range(2, 25):
                k = math.sin(PI * (i + 1) / 27) ** 0.7
                t = (quill[min(25, i + 1)] - quill[i - 1]).normalized()
                n_ = Vector((-t.z, 0, t.x))
                for q in (-1, 1):
                    e = quill[i] + n_ * q * 5.4 * k + t * 2.4
                    tube([tuple(quill[i]), tuple((quill[i] + e) / 2 + t * 0.5), tuple(e)], 0.42, m['pale'], radii=[1.2, 1, 0.5], res=3)
            for h0 in (24, 17):
                tube([(s * 6, -20, h0), (s * 12, -22, h0 - 2), (s * 13.5, -20, h0 - 8)], 0.95, m['brass'], radii=[1.2, 1, 0.6], res=6)


def mix_(a, b, k):
    k = max(0.0, min(1.0, k))
    return tuple(a[i] + (b[i] - a[i]) * k for i in range(len(a)))


def _wing(lead, trail, depth, spot, spot_r, veins, name):
    m = _moth()
    n = 90
    A, B = spline(lead, n), spline(trail, n)
    cols = [lin(c) for c in SILK]

    def at_(u, v):
        i = min(n - 1, int(round(u * (n - 1))))
        # a soft scallop along the open edge, silk hung between its ribs
        ripple = 1.1 * math.sin(v * PI) * math.sin(u * 19)
        q = A[i].lerp(B[i], v)
        return Vector((q.x, depth - 2.6 * math.sin(v * PI) - 4 * math.sin(u * PI) + ripple * 0.5, q.z))

    def fn(u, v):
        p = at_(u, v)
        w = noise.noise(Vector((p.x * 0.09, 3.0, p.z * 0.09)))
        k = 0.35 + 1.5 * v + 0.5 * w + 0.8 * u
        # a darker band parallel to the open edge, the way luna moths wear it
        band = math.exp(-((v - 0.74) / 0.05) ** 2)
        k = max(0.0, min(2.999, k - 1.5 * band))
        c = mix_(cols[int(k)], cols[min(3, int(k) + 1)], k - int(k))
        d = math.hypot(p.x - spot[0], p.z - spot[1])
        if d < spot_r * 1.7:
            c = mix_(lin('#FFF0A8'), c, max(0, (d - spot_r * 1.25) / (spot_r * 0.45)))
        return tuple(p), c
    surface(110, 60, fn, m['silk'], wrap=False)
    edge = [at_(i / 23, 0) for i in range(24)]
    tube([tuple(p + Vector((0, -0.6, 0))) for p in edge], 1.5, m['plum'], radii=[1.4 - 0.95 * i / 23 for i in range(24)], res=6)
    hem = [at_(i / 39, 1) for i in range(40)]
    tube([tuple(p) for p in hem], 0.75, m['brass'], res=6)
    for u0, u1 in veins:
        line = [at_(u0 + (u1 - u0) * (i / 9) ** 0.8, 0.02 + 0.96 * i / 9) for i in range(10)]
        tube([tuple(p + Vector((0, -0.4, 0))) for p in line], 0.62, m['pale'], radii=[1.4 - 0.9 * i / 9 for i in range(10)], res=5)
    x, h = spot
    y = depth - 7.6
    torus(spot_r * 1.05, spot_r * 0.24, m['brass'], at=(x, y, h), rot=(90, 0, 0))
    jewel(spot_r, spot_r, gem('#3A62D8', 0.25), at=(x, y - 0.4, h), sides=8)


def moonmoth_fore():
    with head(rot=(6, 0, 0)):
        _wing([(-4, 0, 36), (-17, 0, 56), (-35, 0, 69), (-52, 0, 72), (-60, 0, 66)],
              [(-3, 0, 22), (-15, 0, 23), (-30, 0, 30), (-44, 0, 40), (-59.4, 0, 64)],
              6, (-34, 50), 4.4, [(0.05, 0.12), (0.1, 0.32), (0.18, 0.5), (0.3, 0.66), (0.48, 0.8), (0.68, 0.92)], 'fore')


def moonmoth_hind():
    """The long tail streams down past the end of the lantern."""
    with head(rot=(6, 0, 0)):
        _wing([(-4, 0, 28), (-26, 0, 30), (-45, 0, 22), (-52, 0, 2), (-47, 0, -20), (-41, 0, -36), (-47, 0, -50), (-50, 0, -56)],
              [(-3, 0, 18), (-10, 0, 8), (-20, 0, 0), (-32, 0, -8), (-36, 0, -20), (-31, 0, -38), (-37, 0, -53), (-49, 0, -57)],
              12, (-38, 14), 3.6, [(0.04, 0.1), (0.1, 0.24), (0.2, 0.36), (0.32, 0.46), (0.42, 0.6), (0.5, 0.86)], 'hind')


def moonmoth_scale():
    """One scale of her wings, a sliver of green glass."""
    g = fresnel('#3CC48C', '#FFFFFF', emit=0.35, mid='#A8F4C4')
    flat_facets(plate([(0, -9), (4.6, -3), (5.6, 4), (2.6, 9), (0, 7.4), (-2.6, 9), (-5.6, 4), (-4.6, -3)], 2.4, g, bevel=0.8, taper=0.7))


def moonmoth_shard():
    """Moonstone: six of these grow from the rock at a Perfect."""
    q = fresnel('#38B48C', '#FFFFFF', emit=0.35, mid='#9CF0C8')
    crystal(34, 5.6, q, at=(0, 0, -17), rot=(0, 0, 16), tip=0.4)
    crystal(19, 3.6, q, at=(4.4, -2, -17), rot=(0, 24, 30), tip=0.4)


# ====================================================================== RARE: compass
TILT_C = (7, 0, 14)
DIAL = (1, -21.4, 1)
BIG_C, BIG_O, BIG_L = 1.18, 1.16, 1.15   # these three heads are modelled small


def teak(axis='x'):
    return L.worked('#6A3010', '#B0662A', '#E4A05A', edge='#FFD098', rough=0.38, coat=0.5, grain=axis, scale=0.8,
                    strength=0.12, wear=0.7, dirt=0.6)


def hemp():
    return noisy(mat('#D8B070', rough=0.75), [(0.34, '#94682E'), (0.52, '#D0A45C'), (0.7, '#F4D89C')], scale=8, bump=0.3)


def compass_haft():
    b = brass()
    grip(teak('z'), leather('#1E4C94'), b, rise=-33)
    for i in range(4):
        rope(helix(z(-47) + i * 2.9, z(-47) + i * 2.9 + 0.1, 7.6, 1, n=24), hemp(), coil=0.85, strand=0.95, pitch=7)
    # the pommel: a ship's eye
    ball(5.4, b, at=(0, 0, z(9)), scale=(1, 1, 0.8))
    torus(7.2, 2.2, b, at=(0, 0, z(15.4)), rot=(90, 0, 0))


def compass_head():
    b, tk, hm = brass(), teak('x'), hemp()
    navy = mat('#123C86', rough=0.15, coat=1.0, emit='#123C86', strength=0.12)
    cream = mat('#FFF1D0', rough=0.35, coat=0.6, emit='#FFE8B8', strength=0.08)
    ruby = mat('#D02A34', rough=0.15, coat=1.0, emit='#D02A34', strength=0.1)
    with head(rot=TILT_C, k=BIG_C):
        box(80, 34, 40, tk, bevel=5)
        # brass shoes at both ends, the left one is the striking face
        for s in (-1, 1):
            box(9, 37, 43, b, at=(s * 37, 0, 0), bevel=3)
            for y in (-13, 13):
                for h in (-15, 15):
                    L.rivet(b, (s * 41.8, y, h), 1.9)
            for h in (-15, 15):
                L.rivet(b, (s * 37, -18.8, h), 1.7)
        cyl(14.5, 6, b, at=(-43.5, 0, 0), rot=(0, 90, 0), bevel=1.8)
        cyl(10.5, 3, navy, at=(-46.4, 0, 0), rot=(0, 90, 0), bevel=1.0)
        torus(10.8, 1.0, b, at=(-47.6, 0, 0), rot=(0, 90, 0))
        # rope laid round the block
        for x in (-28.6, 29.6):
            loop = [(x, -19.4, -17), (x, -19.6, 0), (x, -19.4, 17), (x, -14, 22.2), (x, 0, 22.6), (x, 14, 22.2)]
            for d in (0, 3.2):
                rope([(p[0] + d - 1.6, p[1], p[2]) for p in loop], hm, coil=0.9, strand=1.0, pitch=7)
        # the compass itself: a deep brass bowl
        dx, dy, dz = DIAL
        lathe([(20, -8), (25.5, -7), (27.4, -3), (27.4, 1.6), (26.2, 3.6), (24.0, 4.2), (22.8, 2.4), (22.4, -1)], b,
              at=(dx, dy + 3.6, dz), rot=(90, 0, 0), sides=96)
        for i in range(24):
            a = TAU * i / 24
            ball(1.15, b, at=(dx + 27.2 * math.cos(a), dy + 3.4, dz + 27.2 * math.sin(a)), detail=2)
        cyl(22.8, 2, navy, at=(dx, dy + 2.4, dz), rot=(90, 0, 0), bevel=0.2)
        cyl(17.0, 1, cream, at=(dx, dy + 1.4, dz), rot=(90, 0, 0), bevel=0.2)
        torus(17.2, 0.7, b, at=(dx, dy + 1.0, dz), rot=(90, 0, 0))
        for i in range(32):
            a = TAU * i / 32
            big = i % 4 == 0
            box(1.5 if big else 0.7, 0.9, 3.4 if big else 2.0, cream, at=(dx + 19.9 * math.sin(a), dy + 1.0, dz + 19.9 * math.cos(a)),
                rot=(0, math.degrees(a), 0), bevel=0.2)
        for ln, w, spin, m1, m2 in ((10.6, 2.6, PI / 4, hm, tk), (15.4, 3.4, 0, navy, b)):
            for i in range(4):
                a = spin + i * PI / 2
                t, s_ = Vector((math.sin(a), 0, math.cos(a))), Vector((math.cos(a), 0, -math.sin(a)))
                for q, mm in ((1, m1), (-1, m2)):
                    tri = [Vector((0, 0, 0)), t * ln, (t + s_ * q) * w]
                    plate([(p.x, p.z) for p in tri], 1.0, mm, at=(dx, dy + (0.6 if spin else 0.1), dz), bevel=0.12)
        # crown, bow ring and the hinge of the lid
        cyl(4.4, 5, b, at=(dx, dy + 5, dz + 28), bevel=1.2)
        for i in range(10):
            a = TAU * i / 10
            cyl(0.6, 4.2, b, at=(dx + 4.4 * math.cos(a), dy + 5 + 4.4 * math.sin(a), dz + 28), bevel=0.2, sides=8)
        torus(7.6, 1.7, b, at=(dx, dy + 5, dz + 37.4), rot=(90, 0, 0))
        jewel(2.6, 2.6, gem('#2F86F0', 0.3), at=(dx, dy - 0.6, dz + 28), sides=8)
        ball(0.1, ruby)
        cyl(9.6, 10, b, at=(0, 0, -23), bevel=1.6)


def compass_needle():
    ruby = L.worked('#8C1420', '#E5324A', '#FF7A80', edge='#FFD0C8', rough=0.15, coat=1.0, wear=0.6, dirt=0.4)
    steel = L.worked('#1C3C7C', '#3F78D0', '#9CC8FF', edge='#FFFFFF', metal=0.6, rough=0.2, coat=0.8, wear=0.7, dirt=0.3)
    b = brass()
    for s, m1 in ((-1, ruby), (1, steel)):
        for q in (-1, 1):
            obj = plate([(0, 0), (0, q * 3.9), (s * 17.5, 0)], 2.4, m1, bevel=0.3, rot=(q * -14, 0, 0))
            obj.location.y -= 0.01
    lathe([(3.6, 0), (3.6, 1.6), (2.4, 3.0), (0.2, 3.6)], b, at=(0, -1.0, 0), rot=(90, 0, 0), sides=32)


def compass_rose():
    """The wind rose that opens on the bench under the blow."""
    b = brass()
    navy = mat('#1B57B8', rough=0.15, coat=1.0, emit='#1B57B8', strength=0.35)
    cream = mat('#FFF1D0', rough=0.35, coat=0.6, emit='#FFE8B8', strength=0.3)
    for ln, w, spin, m1, m2 in ((31, 7, PI / 4, cream, b), (45, 8.6, 0, navy, b)):
        for i in range(4):
            a = spin + i * PI / 2
            t, s_ = Vector((math.sin(a), 0, math.cos(a))), Vector((math.cos(a), 0, -math.sin(a)))
            for q, mm in ((1, m1), (-1, m2)):
                tri = [Vector((0, 0, 0)), t * ln, (t + s_ * q) * w]
                plate([(p.x, p.z) for p in tri], 2.0, mm, at=(0, 0.8 if spin else 0, 0), bevel=0.4)
    torus(25, 1.5, b, at=(0, 2, 0), rot=(90, 0, 0))
    torus(35, 1.0, cream, at=(0, 2, 0), rot=(90, 0, 0))
    lathe([(5, 0), (5, 2), (3, 4), (0.2, 4.6)], b, at=(0, -1, 0), rot=(90, 0, 0), sides=32)


# ====================================================================== EPIC: crystalorgan
TILT_O = (7, 0, 14)
PIPES = [(-29, 36), (-20, 43), (-10.6, 51), (0, 59), (10.6, 51), (20, 43), (29, 36)]
PIPE_TALL = 59.0


def crystalorgan_haft():
    b, w = brass(), walnut('z')
    grip(w, leather('#7C2A34'), b, rise=-30, top=-58)
    ivory = mat('#FFF4DC', rough=0.2, coat=0.9, emit='#FFE8C0', strength=0.06)
    ebony = mat('#33231C', rough=0.18, coat=1.0)
    # two keys are the collar
    box(8.4, 7, 19, ivory, at=(-4.4, -6, z(-45)), bevel=1.6)
    box(8.4, 7, 19, ivory, at=(4.4, -6, z(-45)), bevel=1.6)
    box(5.2, 5, 11.5, ebony, at=(0, -10.4, z(-48.6)), bevel=1.3)
    for y in (-34.6, -55.4):
        box(21, 17, 2.6, b, at=(0, -1, z(y)), bevel=1.0)
    ball(6.2, fresnel('#88B4E0', '#FFFFFF', emit=0.4, mid='#E4F4FF'), at=(0, 0, z(12)), detail=2)
    flat_facets(bpy.context.scene.collection.objects[-1])
    torus(5.6, 1.5, b, at=(0, 0, z(8)))
    torus(3.2, 1.2, b, at=(0, 0, z(17.4)))


def crystalorgan_head():
    b, w, wz = brass(), walnut('x'), walnut('z')
    ivory = mat('#FFF4DC', rough=0.2, coat=0.9, emit='#FFE8C0', strength=0.06)
    ebony = mat('#33231C', rough=0.18, coat=1.0)
    felt = mat('#8C1F2C', rough=0.75)
    with head(rot=TILT_O, k=BIG_O):
        box(76, 34, 31, w, at=(0, 0, -5), bevel=3.4)
        box(82, 38, 5, wz, at=(0, 0, 11), bevel=1.8)
        box(82, 38, 4, w, at=(0, 0, -19), bevel=1.6)
        for h in (8.0, -16.2):
            box(78, 36, 1.4, b, at=(0, 0, h), bevel=0.5)
        # the rail that holds the pipes, rising with them
        rail = [(x, -7.4, 12.5 + t * 0.30) for x, t in PIPES]
        tube([(-37, -6, 13), *rail, (37, -6, 13)], 1.7, b)
        # a pierced screen of scrolls between case and pipes
        for s in (-1, 1):
            scroll(s * 33, 20, 6.4, 1.2, b, depth=-9, radius=1.3, phase=PI / 2 if s < 0 else PI / 2, hand=s)
            set_stone(3.6, 4.6, gem('#9B4DE0', 0.3), b, (1 + s * 35.4, -17.6, -4), sides=8, claws=4)
            # posts with finials at both ends
            lathe([(4.2, 0), (3.2, 3), (3.0, 16), (4.4, 18), (3.0, 20), (0.3, 27)], wz, at=(s * 37.5, 2, 12), sides=32)
            ball(2.6, b, at=(s * 37.5, 2, 40), detail=3)
        # the manual: ivory and ebony in a walnut cheek
        box(58, 6, 12, ebony, at=(1, -16.8, -4), bevel=1.2)
        for i in range(11):
            box(4.7, 9, 9.6, ivory, at=(1 + (i - 5) * 5.05, -19.4, -4.2), rot=(14, 0, 0), bevel=0.8)
        for i in (0, 1, 3, 4, 5, 7, 8):
            box(2.7, 7, 5.4, ebony, at=(1 + (i - 4.5) * 5.05, -23.0, -1.0), rot=(14, 0, 0), bevel=0.7)
        for s in (-1, 1):
            box(4, 13, 14, wz, at=(1 + s * 30.6, -19, -4), bevel=1.4)
            for h in (0, -8):
                cyl(1.9, 4, b, at=(1 + s * 30.6, -26.5, h), rot=(90, 0, 0), bevel=0.6, sides=24)
        # the striking face: a walnut drum hooped in brass with a pad of felt
        bar(-42, 15.4, 12, w, bevel=1.4, zz=-4)
        torus(15.6, 1.9, b, at=(-45.6, 0, -4), rot=(0, 90, 0))
        bar(-48.4, 13.6, 4, felt, bevel=1.6, zz=-4)
        for i in range(12):
            a = TAU * i / 12
            ball(0.9, b, at=(-50.4, 11.8 * math.cos(a), -4 + 11.8 * math.sin(a)), detail=2)
        lathe([(12, 0), (13, 2), (8, 4), (3, 7), (0.4, 9)], b, at=(38, 0, -4), rot=(0, 90, 0), sides=48)


def crystalorgan_pipe():
    """The tallest pipe about its own middle; the others are the same one, smaller."""
    b = brass()
    q = L.worked('#4C80C0', '#84B8E8', '#D4ECFF', edge='#FFFFFF', rough=0.06, coat=1.0, strength=0.0, wear=0.5, dirt=0.0, scale=0.5)
    nodes, links, p = L._nodes(q)
    lw = nodes.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.5
    r = K._ramp_node(nodes, [(0.0, '#2C64B0'), (0.45, '#5CA4E4'), (1.0, '#E4F6FF')])
    links.new(lw.outputs['Facing'], r.inputs['Fac'])
    links.new(r.outputs['Color'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = 0.3
    half = PIPE_TALL / 2
    crystal(PIPE_TALL * 0.985, 6.0, q, at=(0, 0, -half), rot=(0, 0, 18), tip=0.17)
    # a second, inner crystal gives the glass depth
    crystal(PIPE_TALL * 0.7, 2.2, glow('#BCE4FF', 0.7), at=(0, -4.2, -half + 14), rot=(0, 0, 18), tip=0.3)
    for h in (0.24, 0.80):
        cyl(6.7, 2.4, b, at=(0, 0, -half + PIPE_TALL * h), sides=6, bevel=0.6, rot=(0, 0, 18), smooth=False)
    # the mouth it speaks through
    plate([(-3, 0), (3, 0), (2.4, 4.4), (0, 6.6), (-2.4, 4.4)], 1.6, b, at=(0, -5.9, -half + 17.6), bevel=0.4)
    plate([(-1.9, 0.9), (1.9, 0.9), (1.4, 3.6), (0, 4.8), (-1.4, 3.6)], 1.2, mat('#3A2430', rough=0.5), at=(0, -6.7, -half + 17.6), bevel=0.2)


def crystalorgan_note():
    """A quaver cast in brass with a head of quartz."""
    b = brass()
    g = fresnel('#6CA4E0', '#FFFFFF', emit=0.4, mid='#D8EEFF')
    for x in (-9, 9):
        flat_facets(ball(5.6, g, at=(x, 0, -11), scale=(1.2, 0.8, 0.9), rot=(0, -20, 0), detail=2))
        tube([(x + 5.4, 0, -10), (x + 5.4, 0, 12 + (x > 0) * 2)], 1.3, b)
    plate([(-4.6, 7), (15.4, 10), (15.4, 16.4), (-4.6, 13.4)], 3, b, bevel=0.8)


# ====================================================================== RARE: chessrook
TILT_R = (8, 0, 18)


def _chess():
    ebony = L.worked('#33190F', '#543425', '#865A3C', edge='#D8A478', rough=0.24, coat=0.9, grain='z', scale=0.9, strength=0.05,
                     wear=0.55, dirt=0.35)
    box_ = L.worked('#C08C4C', '#ECCB90', '#FFEBC4', edge='#FFF8E4', rough=0.3, coat=0.7, grain='z', scale=0.8, strength=0.06,
                    wear=0.5, dirt=0.5)
    return ebony, box_, brass(), mat('#12857D', rough=0.8)


def turned_(profile, material, at=(0, 0, 0), sides=96):
    """A lathe lying along the strike axis: (radius, x)."""
    return lathe(profile, material, at=at, rot=(0, 90, 0), sides=sides)


def chessrook_head():
    ebony, cream, b, felt = _chess()
    with head(rot=TILT_R):
        # felt, foot, waist
        turned_([(19.6, -50.6), (21.0, -50), (21.4, -47)], felt)
        turned_([(20.6, -49.8), (22.8, -49.4), (23.6, -46)], ebony)
        for i in range(28):
            a = TAU * i / 28
            box(0.5, 1.9, 0.7, cream, at=(-50.8, 17.6 * math.cos(a), 17.6 * math.sin(a)), rot=(math.degrees(a) + 90, 0, 0), bevel=0.2)
        turned_([(0.3, -52), (6.4, -51.6), (7.4, -50.8), (7.4, -49)], b, sides=48)
        turned_([(0.3, -52.8), (4.4, -52.4), (4.8, -51)], cream, sides=48)
        turned_([(23.6, -46.6), (25.4, -45.4), (25.6, -41), (24.6, -38.6), (22.4, -37.4)], b)
        turned_([(24.0, -38), (25.0, -35.4), (24.4, -32.4), (21.4, -29.6), (18.4, -27)], ebony)
        turned_([(18.6, -28.2), (20.2, -27), (20.2, -24.6), (18.2, -23.4)], cream)
        turned_([(18.6, -24.4), (17.0, -20), (15.6, -12), (15.4, 0), (16.2, 8), (18.0, 14)], ebony)
        turned_([(17.6, 12.4), (21.4, 13.4), (22.2, 15.4), (21.4, 17.4), (18.6, 18.4)], b)
        turned_([(18.6, 17.6), (22.6, 19.4), (23.4, 21.6), (22.4, 24)], cream)
        # the battlements, cut out of the solid
        crown = turned_([(21.4, 23), (22.6, 26), (23.0, 47), (22.0, 48.4), (15.4, 48.4), (15.0, 47), (15.0, 32), (0.5, 31.6), (0.5, 23)], ebony, sides=64)
        cut = [box(16, 60, 7.6, ebony, at=(43.6, 0, 0), rot=(60 * i + 0, 0, 0), bevel=0) for i in range(3)]
        for c in cut:
            c.modifiers.clear()
        bpy.context.view_layer.update()
        L.carve(crown, cut)
        # chequers inlaid round the tower's crown
        n = 24
        for i in range(n):
            a = TAU * i / n
            for row in range(2):
                if (i + row) % 2:
                    continue
                box(3.6, 5.6, 1.4, cream, at=(27.6 + row * 3.8, 22.5 * math.sin(a), 22.5 * math.cos(a)), rot=(-math.degrees(a), 0, 0), bevel=0.4)
        # the collar the haft goes into, with one sapphire
        cyl(9.8, 14, b, at=(0, 0, -17), bevel=1.8)
        torus(10.2, 1.5, b, at=(0, 0, -22.6))
        torus(15.9, 1.4, b, at=(-6.6, 0, 0), rot=(0, 90, 0))
        torus(15.9, 1.4, b, at=(6.6, 0, 0), rot=(0, 90, 0))
        set_stone(4.8, 5.4, gem('#2F86F0', 0.25), b, (0, -16.4, 0), sides=8, claws=4)


def chessrook_haft():
    ebony, cream, b, felt = _chess()
    grip(cream, leather('#5A2E20'), b, rise=-31)
    for y in (-50, -39):
        lathe([(6, z(y + 2)), (7.4, z(y + 1.2)), (7.4, z(y - 1.2)), (6, z(y - 2))], ebony)
    # the pommel is a pawn's head
    lathe([(6, z(4)), (7.6, z(6.4)), (5, z(8.4)), (4.6, z(9.4))], ebony)
    ball(7.0, ebony, at=(0, 0, z(14.6)))
    torus(5.6, 1.0, b, at=(0, 0, z(9.6)))


def _pawn(wood_, trim):
    b = brass()
    lathe([(11.2, -20), (12.4, -18.6), (12.2, -15.4), (10.4, -13.4), (10.0, -12)], wood_, sides=64)
    torus(9.8, 1.1, b, at=(0, 0, -12))
    lathe([(9.2, -12), (6.4, -7), (4.8, 0), (4.4, 5), (5.0, 6)], wood_, sides=64)
    lathe([(4.6, 4.6), (8.2, 6.2), (8.0, 7.8), (4.6, 9)], trim, sides=64)
    ball(7.6, wood_, at=(0, 0, 14))
    cyl(11, 1.4, mat('#12857D', rough=0.8), at=(0, 0, -20.6), bevel=0.4)


def chessrook_pawn():
    ebony, cream, b, felt = _chess()
    _pawn(cream, ebony)


def chessrook_dark():
    ebony, cream, b, felt = _chess()
    _pawn(ebony, cream)


# ====================================================================== COMMON: logcabin
TILT_L = (9, 0, 24)
WINDOW = (11, -21.0, -1.5)


def _cabin():
    pine = [L.worked('#8A4E20', c1, c2, edge='#FFE0A8', rough=0.55, coat=0.15, grain='x', scale=1.0, strength=0.5, wear=0.5, dirt=0.8)
            for c1, c2 in (('#D08A44', '#F0B870'), ('#BC7434', '#E0A058'), ('#DC9C54', '#F8CC88'))]
    ends = L.worked('#A8662C', '#F0C480', '#FFE4B0', edge='#FFF0CC', rough=0.5, grain='x', rings=True, scale=1.6, strength=0.2, wear=0.3, dirt=0.5)
    bark = noisy(mat('#6B4426', rough=0.8), [(0.36, '#3E2414'), (0.52, '#74492A'), (0.68, '#A87848')], scale=2.4, stretch=(4, 4, 0.7), bump=0.7, bump_dist=0.12)
    stone = L.worked('#6E665E', '#A89C90', '#CFC4B6', edge='#F0E8DC', rough=0.7, coat=0.05, strength=0.2, wear=0.6, dirt=0.8)
    iron = L.worked('#3A3432', '#6C6460', '#A09890', edge='#E0D8D0', metal=1.0, rough=0.36, wear=0.8, dirt=0.6)
    return pine, ends, bark, stone, iron


def log(p, q, r, wood_, end, caps=True):
    """A peeled log between two points, a little crooked, with sawn ends."""
    a, b = Vector(p), Vector(q)
    d = (b - a).normalized()
    mid = (a + b) / 2 + Vector((0, 0, 0.35))
    ax = 'x'
    ln = (b - a).length
    # modelled along x so the grain runs with it, then turned
    prof = [(r * 0.9, -ln / 2), (r, -ln / 2 + 0.8), (r * 1.04, -ln * 0.2), (r * 0.98, ln * 0.2), (r, ln / 2 - 0.8), (r * 0.9, ln / 2)]
    bm = []
    n, sides = 14, 20
    def fn(u, v):
        x = (u - 0.5) * ln
        rr = interp([t[0] for t in prof], 101)[int(u * 100)]
        rr *= 1 + 0.05 * noise.noise(Vector((x * 0.1 + a.x + a.z, v * 5, a.z)))
        return (x, rr * math.cos(v * TAU), rr * math.sin(v * TAU)), None
    body_ = surface(n, sides, fn, wood_)
    parts = [body_]
    if caps:
        for s in (-1, 1):
            parts.append(cyl(r * 0.86, 0.8, end, at=(s * (ln / 2 + 0.1), 0, 0), rot=(0, 90, 0), bevel=0.2, sides=24))
    g = group(parts)
    g.rotation_mode = 'QUATERNION'
    g.rotation_quaternion = d.to_track_quat('X', 'Z')
    g.location = mid * U
    return g


def _window(panes):
    x, y, h = WINDOW
    for i in (-1, 1):
        for j in (-1, 1):
            box(5.4, 1.4, 5.4, panes, at=(x + i * 3.5, y + 0.6, h + j * 3.5), bevel=0.5)


def logcabin_body():
    pine, ends, bark, stone, iron = _cabin()
    R = seeded(11)
    shingles = [L.worked('#5C2F17', c1, c2, edge='#E8B078', rough=0.6, coat=0.1, grain='z', scale=1.2, strength=0.4, wear=0.7, dirt=0.7)
                for c1, c2 in (('#8C4A2A', '#B46C40'), ('#7A3E26', '#A05C38'), ('#9C5832', '#C47E4C'))]
    moss = noisy(mat('#6FA83C', rough=0.9), [(0.3, '#34581E'), (0.55, '#5E8C34'), (0.75, '#98BC54')], scale=7, bump=0.8)
    door = L.worked('#0A4F52', '#12857D', '#2CC4B0', edge='#A8F0E0', rough=0.4, coat=0.4, grain='z', scale=1.4, strength=0.3, wear=0.7, dirt=0.6)
    with head(rot=TILT_L, k=BIG_L):
        hx, hy, r = 30, 16, 4.1
        # walls: long logs front and back, cross logs on the gables, laid in turn
        for i in range(5):
            h = -19 + i * 7.6
            for s in (-1, 1):
                if s < 0 or i > 3:
                    log((-hx - 5, s * hy, h), (hx + 5, s * hy, h), r, pine[i % 3], ends)
                log((s * hx, -hy - 5, h + 3.8), (s * hx, hy + 5, h + 3.8), r, pine[(i + 1) % 3], ends)
        box(56, 30, 40, mat('#5A3218', rough=0.8), at=(0, 0, 0), bevel=1)
        # gables: upright boards
        for s in (-1, 1):
            plate([(-19, 14), (19, 14), (0, 36)], 3, pine[1], at=(s * 30, 0, 0), rot=(0, 0, 90), bevel=0.6)
        # the butt of a great log is the striking face
        bar(-41, 15.0, 22, bark, bevel=1.4, zz=0)
        cyl(14.0, 2, ends, at=(-52.0, 0, 0), rot=(0, 90, 0), bevel=0.6)
        torus(15.2, 1.7, iron, at=(-47.2, 0, 0), rot=(0, 90, 0))
        # roof
        ridge, eave, ey = 39.0, 13.5, 24.5
        slope = math.degrees(math.atan2(ridge - eave, ey))
        rows, cols = 5, 10
        for s in (-1, 1):
            box(77, math.hypot(ey, ridge - eave), 2, shingles[1], at=(0, s * ey / 2, (ridge + eave) / 2 - 1.2), rot=(s * -slope, 0, 0), bevel=0.6)
            if s > 0:
                continue
            for j in range(rows):
                k = (j + 0.5) / rows
                for i in range(cols + 1):
                    w = 7.2 + R.uniform(-0.5, 0.5)
                    x = -38 + (i + (0.5 if j % 2 else 0)) * 7.4
                    if x > 38.5:
                        continue
                    box(w, 8.4, 1.8, R.choice(shingles), at=(x, s * ey * (k + 0.03), ridge - (ridge - eave) * k + 1.4),
                        rot=(s * -slope + 5, R.uniform(-3, 3), R.uniform(-3, 3)), bevel=0.6)
        log((-40, 0, ridge + 1.6), (40, 0, ridge + 1.6), 2.5, pine[0], ends)
        for i, (x, k, s_) in enumerate(((-27, 0.78, 5), (-21, 0.88, 4), (30, 0.3, 4.6), (24, 0.16, 3.6), (-3, 0.94, 3.4))):
            rock(s_ * 1.5, s_ * 0.9, s_ * 0.62, moss, at=(x, -ey * k - 1, ridge - (ridge - eave) * k + 1.6), rot=(slope, 0, 0), amp=0.35, freq=2.6, seed=i, detail=4)
        # chimney of field stones
        cx, cy = 19, 5
        for j in range(8):
            for i in range(4):
                a = TAU * (i + 0.5 * (j % 2)) / 4 + 0.4
                rock(4.6, 4.3, 3.3, stone, at=(cx + 4.4 * math.cos(a), cy + 4.4 * math.sin(a), 27 + j * 4.3), amp=0.22, freq=1.7, seed=j * 4 + i, detail=3)
        cyl(8.6, 3, stone, at=(cx, cy, 61), bevel=1.0, sides=12)
        cyl(5, 4, mat('#2A1710', rough=0.9), at=(cx, cy, 61.4), bevel=0.4)
        # door and window
        box(14, 3, 25, pine[2], at=(-12, -19.6, -9.5), bevel=0.8)
        box(11, 3, 22.5, door, at=(-12, -20.8, -10), bevel=0.8)
        for h in (-3, -17):
            box(9, 1, 1.8, iron, at=(-13, -22.6, h), bevel=0.4)
        ball(1.3, brass(), at=(-8.4, -23.2, -10.5), detail=3)
        x, y, h = WINDOW
        box(18.4, 3, 18.4, pine[2], at=(x, y + 1.4, h), bevel=0.9)
        _window(mat('#4A2C22', rough=0.12, coat=1.0))
        box(20.4, 5, 2.4, pine[0], at=(x, y, h - 9.6), bevel=0.7)
        for i in range(5):
            ball(1.9, moss, at=(x - 7.6 + i * 3.8, y - 1.4, h - 7.4), detail=3)
        for i, c in enumerate(('#E5324A', '#FFC53F', '#E5324A')):
            ball(1.3, mat(c, rough=0.4), at=(x - 6 + i * 5.6, y - 3, h - 6.4), detail=2)
        cyl(9.5, 9, iron, at=(0, 0, -26), bevel=1.6)
    # a rough branch for a haft, lashed at the grip
    def limb(u, v):
        y = -56 + 70 * u
        a = v * TAU
        k = 6.2 + 0.7 * math.sin(u * 9) + 1.5 * max(0, u - 0.86) * 7
        k += 0.5 * noise.noise(Vector((math.cos(a) * 1.6, math.sin(a) * 1.6, u * 5)))
        return (0.9 * math.sin(u * 7) + k * math.cos(a), k * math.sin(a), z(y)), None
    surface(70, 36, limb, bark)
    cyl(6.9, 1.4, ends, at=(0.6, 0, z(14.2)), bevel=0.5)
    tube([(4, -3, z(-22)), (9, -5, z(-27)), (12, -5, z(-34))], 2.2, bark, radii=[1.3, 1, 0.8])
    cyl(1.7, 0.8, ends, at=(12.4, -5, z(-34.8)), rot=(0, 20, 0), bevel=0.2)
    for i in range(6):
        rope(helix(z(-13) + i * 2.7, z(-13) + i * 2.7 + 0.1, 7.3, 1, n=24), hemp(), coil=0.8, strand=0.95, pitch=7)
    leaf = vcol(rough=0.4, coat=0.4, emit=0.1)
    loft([(12, -6, z(-34)), (17, -8, z(-37)), (23, -8, z(-34))], [0.5, 3.4, 0.2], [0.5, 0.7, 0.2], leaf, n=18, sides=14, colors=['#4C8C28', '#7CB83C', '#C4E474'])


def logcabin_lit():
    """Only the four panes, as they look with somebody at home."""
    with head(rot=TILT_L, k=BIG_L):
        _window(L.ember_glow('#FFF0A8', '#FF9A28', 1.15))


def logcabin_shingle():
    w = L.worked('#5C2F17', '#8C4A2A', '#C47E4C', edge='#E8B078', rough=0.6, coat=0.1, grain='z', scale=1.2, strength=0.4)
    box(8, 2.4, 11, w, rot=(16, 0, 0), bevel=0.8)


# ---------------------------------------------------------------- the catalogue, in drawing order
def _organ_pipes():
    out = []
    for x, tall in PIPES:
        k = tall / PIPE_TALL
        px, py = on_face((x, 2, 7 + tall / 2), TILT_O, BIG_O)
        out.append(P('pipe', at=(px, py), k=k * BIG_O))
    return out


SKINS = {
    'moonmoth': dict(parts=['haft', 'hind', 'fore', 'head', 'moth', 'scale', 'shard'], loose={'scale', 'shard'}, bloom=0.22,
                     still=[P('hind'), P('hind', flip=True), P('fore'), P('fore', flip=True), P('haft'), P('head'), P('moth')]),
    'compass': dict(parts=['haft', 'head', 'needle', 'rose'], loose={'needle', 'rose'}, bloom=0.12,
                    still=[P('haft'), P('head'), P('needle', at=on_face((DIAL[0], DIAL[1] - 2, DIAL[2]), TILT_C, BIG_C), rot=-14, k=BIG_C)]),
    'crystalorgan': dict(parts=['haft', 'head', 'pipe', 'note'], loose={'pipe', 'note'}, bloom=0.2,
                         still=[P('haft'), *_organ_pipes(), P('head')]),
    'chessrook': dict(parts=['haft', 'head', 'pawn', 'dark'], loose={'pawn', 'dark'}, bloom=0.1, still=[P('haft'), P('head')]),
    'logcabin': dict(parts=['body', 'lit', 'shingle'], loose={'shingle'}, bloom=0.12, still=[P('body'), P('lit')]),
}


def raw_path(skin, part, quick):
    return os.path.join(SCRATCH, 'quick' if quick else 'raw', f'{skin}_{part}.png')


def render_part(skin, part, quick):
    sc = scene(8 if quick else 24)
    sc.cycles.adaptive_threshold = 0.04
    globals()[f'{skin}_{part}']()
    sc.render.resolution_x = sc.render.resolution_y = SMALL if quick else FULL
    sc.render.filepath = raw_path(skin, part, quick)
    bpy.ops.render.render(write_still=True)


def finished(skin, part, quick):
    return keylined(Image.open(raw_path(skin, part, quick)).convert('RGBA'), SKINS[skin].get('bloom', 0.0))


def compose(skin, quick):
    side = SMALL if quick else FULL
    k = side / SPAN
    out = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    for p in SKINS[skin]['still']:
        if not os.path.exists(raw_path(skin, p['name'], quick)):
            continue
        img = finished(skin, p['name'], quick)
        if p['flip']:
            img = img.transpose(Image.FLIP_LEFT_RIGHT)
        if p['at']:
            # turned and scaled about the middle of the frame, then moved to its place on the design
            x, y = (p['at'][0] + SPAN / 2) * k, (p['at'][1] - CY + SPAN / 2) * k
            img = img.rotate(p['rot'], Image.BICUBIC)
            w = round(side * p['k'])
            img = img.resize((w, w), Image.LANCZOS)
            layer = Image.new('RGBA', out.size, (0, 0, 0, 0))
            layer.paste(img, (round(x - w / 2), round(y - w / 2)))
            img = layer
        out.alpha_composite(img)
    return out


def main():
    args = sys.argv[1:]
    quick, write = '--quick' in args, '--export' in args
    names = [a for a in args if not a.startswith('--')] or list(SKINS)
    os.makedirs(os.path.dirname(raw_path('x', 'x', quick)), exist_ok=True)
    skins = []
    for n in names:
        skin, _, part = n.partition(':')
        if skin not in skins:
            skins.append(skin)
        if not write and '--still' not in args:
            for p in part.split(',') if part else SKINS[skin]['parts']:
                render_part(skin, p, quick)
                print('RENDERED', skin, p, flush=True)
    for skin in skins:
        still = compose(skin, quick)
        still.save(os.path.join(SCRATCH, f'{skin}.png'))
        if write:
            spec = SKINS[skin]
            K.export(skin, {p: finished(skin, p, False) for p in spec['parts']}, still=still, loose=spec['loose'],
                     quality=spec.get('quality', 88), part_px=spec.get('part_px'), face=spec.get('face'))


if __name__ == '__main__':
    main()
