"""Vault skins of version 8, lane 4, first half: sunchariot, stormcrown, clocktower, chameleon.

Same frame, pivot and light as art/skins.py; pictures and measures go through skins_lib.export().
A part the game moves is a render of its own. Parts placed by the game ("loose") are modelled about
the middle of the frame, all others where they sit on the hammer.

    python art/skins8.py <skin>[:part,part] [--px 256] [--samples 8] [--export] [--sheet PATH]

Without --export it only renders into the scratch folder and lays the parts together on a sheet, so
a shape can be judged small first. --export uses the renders of the same --px.
"""
import contextlib
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import skins_lib as K  # noqa: E402
from hammers_lib import collect  # noqa: E402
from skins import head, socket  # noqa: E402
from skins_lib import *  # noqa: E402,F401,F403

SCRATCH = os.environ.get('GEAR_SCRATCH', '/tmp/skins8')
PI, TAU = math.pi, math.tau
FULL = 832          # pixels of the square frame for finals: 4 to a design unit


def polar(r, deg, y=0.0):
    a = math.radians(deg)
    return (r * math.cos(a), y, r * math.sin(a))


def upward(stops, low, high, rough=0.06, emit=0.6, metal_=0.25, rim='#FFFFFF', rim_at=0.55):
    """Cut glass coloured from foot to tip (design units along the object's own Z), pale at glancing angles."""
    m = mat('#888888', metal=metal_, rough=rough, coat=1.0)
    n, l, p = L._nodes(m)
    split = n.new('ShaderNodeSeparateXYZ')
    l.new(L._coords(n, l, (1, 1, 1)), split.inputs[0])
    span = n.new('ShaderNodeMapRange')
    span.inputs['From Min'].default_value, span.inputs['From Max'].default_value = low * U, high * U
    l.new(split.outputs['Z'], span.inputs['Value'])
    out = L._ramp(n, l, span.outputs['Result'], stops[0], stops[-1], *stops[1:-1])
    if rim:
        face = n.new('ShaderNodeLayerWeight')
        face.inputs['Blend'].default_value = 0.4
        out = L._mix(n, l, out, rim, L._ramp(n, l, face.outputs['Facing'], (0.25, 0.0), (1.0, rim_at)))
    l.new(out, p.inputs['Base Color'])
    l.new(out, p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = emit
    return m


def walnut(axis='x', scale=1.0):
    return L.worked('#4A2210', '#8E4E22', '#C4803E', edge='#E0A662', rough=0.34, coat=0.5, grain=axis, scale=scale)


def brass(rough=0.2):
    return L.worked('#A8620C', '#F2AE34', '#FFD468', edge='#FFF0B4', metal=1.0, rough=rough, coat=0.3, soot='#4A2206', dirt=0.6)


def held(top, bottom, r, wood_, wrap, cord, cap, ends=(-33, 2)):
    """The haft every skin of this lane shares: turned wood, a laced grip and metal at both ends."""
    haft(wood_, wrap, cord, cap, top=top, r=r, ferrules=ends)
    lathe([(4.6, z(4)), (9.0, z(7)), (9.6, z(10)), (8.0, z(13))], cap)


# ====================================================================== LEGENDARY: sunchariot
WHEEL_AT = (0, -84)
WHEEL_R = 31.0
FIRE = ['#FFF2A0', '#FFC021', '#FF8A10', '#F2480A']


def _sun():
    return dict(gold=brass(0.16), pale=metal('#FFE7A4', 0.14, coat=0.5), deep=metal('#C8741A', 0.26),
                red=L.worked('#7A0F12', '#C2241E', '#E2483A', edge='#FF8A66', rough=0.42, coat=0.35, relief='pebble', strength=0.12),
                wood=L.worked('#5A1C0C', '#9A3A18', '#C8642C', edge='#F0A05C', rough=0.3, coat=0.7, grain='x'),
                hot=glow('#FFD860', 2.6), ember=gem('#FF7A14', 0.9), ruby=gem('#F0202E', 0.5))


def tongue(material, base, tip, w, th=2.4, bend=6.0, colors=FIRE, n=16):
    """One flame: a leaf-shaped ribbon that bows to one side."""
    a, b = Vector(base), Vector(tip)
    side = (b - a).normalized().cross(Vector((0, 1, 0)))
    m1, m2 = a.lerp(b, 0.34) + side * bend, a.lerp(b, 0.7) + side * bend * 0.35
    return loft([a, m1, m2, b], [w * 0.7, w, w * 0.62, 0.12], [th, th * 1.1, th * 0.7, 0.12], material, n=n, sides=12,
                power=1.5, colors=colors)


def sunchariot_corona():
    """The burning rim: two rings of enamel flames, modelled about the middle."""
    lick = vcol(rough=0.2, coat=1.0, emit=0.5)
    n = 16
    for i in range(n):
        a = 360 * i / n
        long = i % 2 == 0
        tongue(lick, polar(28, a, 3 if long else 1), polar(52 if long else 43, a + (13 if long else 9), 3 if long else 1),
               6.6 if long else 4.8, bend=-2.6)


def sunchariot_wheel():
    """What turns: eight turned spokes, the hub and the sun on it. Alike after every eighth of a turn."""
    m = _sun()
    for i in range(8):
        g = group([lathe([(2.6, 6), (3.6, 8), (2.4, 10.5), (3.4, 14.5), (2.5, 19), (3.7, 22), (2.8, 26)], m['red'], sides=24),
                   torus(3.5, 0.95, m['pale'], at=(0, 0, 9)), torus(3.5, 0.95, m['pale'], at=(0, 0, 22))])
        g.rotation_euler = (0, TAU * i / 8 + PI / 8, 0)
        g.location = V(0, -3, 0)
    # a sun with eight rays in place of a hub cap
    cyl(9.6, 9, m['gold'], at=(0, -5, 0), rot=(90, 0, 0), bevel=2.4)
    for i in range(8):
        a = 360 * i / 8
        loft([polar(7, a, -10), polar(11, a, -9.4), polar(15.6, a, -7.4)], [3.0, 2.2, 0.2], [1.6, 1.3, 0.3], m['pale'], n=8, sides=10, power=1.4)
    torus(8.4, 1.3, m['deep'], at=(0, -9.8, 0), rot=(90, 0, 0))
    ball(6.8, m['ember'], at=(0, -9.6, 0), scale=(1, 0.75, 1))


def sunchariot_head():
    """The rim that stands still, on a lacquered hammer barrel with a sun-faced end."""
    m = _sun()
    with head(rot=(9, 0, 20)):
        along_x(lathe([(15.4, -40), (17.2, -30), (15.6, -18), (16.4, 0), (15.6, 18), (17.2, 30), (15.4, 40)], m['wood'], sides=64))
        for s in (-1, 1):
            bar(s * 42.5, 21.4, 9, m['gold'], bevel=2.6)
            torus(20.4, 1.5, m['pale'], at=(s * 37.4, 0, 0), rot=(0, 90, 0))
            torus(17.4, 1.2, m['deep'], at=(s * 31.6, 0, 0), rot=(0, 90, 0))
            for i in range(12):
                a = TAU * i / 12
                ball(1.5, m['pale'], at=(s * 42.5, 21.4 * math.cos(a), 21.4 * math.sin(a)), detail=3)
            # the striking end: a sun beaten into the metal
            bar(s * 49, 17.6, 5, m['red'] if s < 0 else m['gold'], bevel=1.6)
            torus(17.2, 1.5, m['pale'], at=(s * 51, 0, 0), rot=(0, 90, 0))
            for i in range(12):
                a = TAU * i / 12
                loft([(s * 51.6, 5 * math.cos(a), 5 * math.sin(a)), (s * 52, 10 * math.cos(a), 10 * math.sin(a)),
                      (s * 51.4, 15 * math.cos(a), 15 * math.sin(a))], [2.6, 1.9, 0.3], [1.0, 0.9, 0.3], m['pale'], n=6, sides=8,
                     normal=(s, 0, 0))
            ball(6.4, m['gold'], at=(s * 51.4, 0, 0), scale=(0.5, 1, 1))
    zz = z(WHEEL_AT[1])
    # the tyre: walnut felloes between two hoops of gold
    r = WHEEL_R
    ring_plate(circle(r, 96), circle(r - 6.4, 96), 11, m['wood'], at=(0, -20, zz), bevel=1.2)
    for rr, th, mt in ((r + 0.3, 2.5, m['gold']), (r - 6.6, 1.7, m['gold'])):
        torus(rr, th, mt, at=(0, -25, zz), rot=(90, 0, 0))
    for i in range(16):
        x, _, h = polar(r - 3.2, 360 * i / 16 + 11.25)
        ball(1.55, m['pale'], at=(x, -26, zz + h), detail=3)
    for i in range(4):
        x, _, h = polar(r - 1.2, 90 * i + 45)
        set_stone(3.4, 3.4, m['ruby'], m['pale'], (x, -28, zz + h), claws=0, sides=8)


def sunchariot_haft():
    m = _sun()
    held(-60, 2, 5.4, L.worked('#5A1C0C', '#9A3A18', '#C8642C', edge='#F0A05C', rough=0.3, coat=0.7, grain='z'),
         m['red'], leather('#FFC24A'), m['gold'])
    # the reins run down the haft
    for ph in (0, PI):
        tube(helix(z(-35), z(-52), 6.4, 1.3, phase=ph), 1.2, m['red'])
    lathe([(8, z(-46)), (11.6, z(-50)), (12.4, z(-55)), (10, z(-60)), (10, z(-66))], m['gold'])
    torus(12.4, 1.5, m['pale'], at=(0, 0, z(-54)))
    # a half sun for a pommel
    ball(8.4, m['ember'], at=(0, 0, z(17)), scale=(1, 1, 0.95))
    torus(8.8, 1.5, m['pale'], at=(0, 0, z(15)))
    for i in range(7):
        a = -90 + (i - 3) * 27
        x, _, h = polar(1, a)
        loft([(x * 8, -1, z(17) + h * 8), (x * 12, -1, z(17) + h * 12), (x * (16 if i % 2 else 14), -1, z(17) + h * (16 if i % 2 else 14))],
             [3.0, 2.2, 0.3], [2.2, 1.6, 0.3], m['gold'], n=8, sides=10, power=1.4)


HORSE = {'body': '#E89A2C'}


def _horse():
    return L.worked('#B06A20', '#F2BE66', '#FFE2A0', edge='#FFF6D8', metal=0.9, rough=0.26, coat=0.5, soot='#4A2006', dirt=0.55)


def leaping(make):
    """The horse is modelled level at the collar, then set on the shoulder of the wheel, nose to the sky."""
    objs = collect(make)
    k, up = 1.16, math.radians(-24)
    g = group(objs)
    foot = V(8, 0, z(-50))
    turn = Matrix.Rotation(up, 4, 'Y')
    g.matrix_world = Matrix.Translation(V(24, 0, z(-101))) @ turn @ Matrix.Scale(k, 4) @ Matrix.Translation(-foot)


def sunchariot_horse():
    leaping(_forehand)


def sunchariot_mane():
    leaping(_mane)


def _forehand():
    """The front half of a horse leaping to the right."""
    m = _sun()
    hide = _horse()

    def P3(x, y, d=0.0):
        return (x, -8 + d, z(y))

    # barrel, chest and the arch of the neck
    loft([P3(2, -50), P3(12, -51), P3(23, -49), P3(32, -45.5), P3(36, -44)], [7.5, 9, 9.8, 8.4, 3.4], [7, 8, 8.6, 7.4, 3], hide, n=26, sides=24)
    loft([P3(24, -46), P3(32, -54), P3(37, -62.5), P3(41, -68)], [10, 7.6, 5.6, 4.0], [7.4, 5.8, 4.4, 3.4], hide, n=24, sides=22)
    # the head: broad cheek, straight nose, soft muzzle
    loft([P3(38, -68), P3(43, -66.5), P3(49, -61.5), P3(54, -57), P3(56.4, -54.6)], [4.6, 5.9, 4.4, 4.0, 2.6], [3.6, 4.4, 3.3, 3.1, 2.0], hide, n=24, sides=20)
    for d in (-2.4, 2.6):
        loft([P3(39.4, -71, d), P3(38.4, -75, d), P3(39.4, -79, d)], [2.0, 1.8, 0.2], [1.2, 1.0, 0.2], hide, n=8, sides=10)
    ball(1.5, mat('#2A0E06', rough=0.1, coat=1.0), at=P3(44.6, -66.4, -4.2), detail=3)
    ball(0.7, mat('#5A2408'), at=P3(54.2, -57.4, -2.8), detail=2)
    # forelegs: one reaching, one folded
    for pts, d in (([(31, -43), (41, -42), (46.4, -37), (47.4, -30)], -4), ([(28, -42), (37, -32.6), (30, -26.4), (25.6, -28.6)], -1)):
        loft([P3(x, y, d) for x, y in pts], [5.2, 3.3, 2.4, 2.2], [4.4, 3.0, 2.2, 2.0], hide, n=20, sides=14)
        (x0, y0), (x1, y1) = pts[-2:]
        k = 4.2 / math.hypot(x1 - x0, y1 - y0)
        loft([P3(x1, y1, d), P3(x1 + (x1 - x0) * k, y1 + (y1 - y0) * k, d)], [2.4, 3.4], [2.4, 3.2], m['pale'], n=5, sides=14)
    # breast strap, bridle and rein in red leather
    tube([P3(20, -57, -7), P3(25.6, -50, -10.4), P3(29, -41, -8)], 1.7, m['red'])
    tube([P3(48.2, -66, -2.6), P3(48.6, -61.4, -4.6), P3(46.8, -57.6, -2.4)], 1.0, m['red'])
    tube([P3(43.4, -71.4, -2.6), P3(42.2, -66, -5.0), P3(42.8, -60.8, -3.6)], 1.0, m['red'])
    tube([P3(48.6, -60, -4.4), P3(36, -52.8, -10), P3(22, -52, -10.4), P3(6, -54, -9)], 1.0, m['red'])
    ball(1.7, m['pale'], at=P3(48.6, -60.6, -4.8), detail=3)
    set_stone(2.4, 2.4, m['ruby'], m['pale'], P3(27, -47.4, -10.2), claws=0, sides=8)


# root on the crest, angle, length, width and bow of each flame, from the poll down to the withers
LICKS = [(39.6, -71.6, 112, 12, 2.3, 1.6), (37.8, -70.0, 136, 21, 2.7, -2.6), (35.6, -67.4, 150, 14, 2.3, 1.8),
         (33.6, -64.6, 158, 27, 3.0, -3.4), (31.2, -61.6, 172, 16, 2.4, 2.0), (28.8, -58.6, 178, 24, 2.9, -3.0),
         (26.0, -55.6, 194, 12, 2.3, 1.6), (23.4, -53.4, 198, 17, 2.5, -2.0)]


def _mane():
    """Fire for a mane: a red crest along the neck from which slim flames of uneven length stream back, open at the tips."""
    lick = vcol(rough=0.24, coat=1.0, emit=0.2)
    loft([(40.4, -9, z(-71.6)), (35.4, -9.4, z(-65.6)), (29.6, -9.8, z(-58.6)), (22.4, -9.8, z(-52.4))], [1.2, 2.9, 3.4, 1.0], [1.4, 2.0, 2.2, 1.0],
         lick, n=22, sides=14, colors=['#C8300A', '#A81E08', '#B82808'])
    for i, (x, y, ang, ln, w, bow) in enumerate(LICKS):
        d = -10.2 - (1.2 if ln < 18 else 0.0) - i * 0.12
        out, side = Vector(polar(1, ang)), Vector(polar(1, ang + 90))
        root = Vector((x, d, z(y))) - out * 2.4
        loft([root, root + out * ln * 0.36 + side * bow, root + out * ln * 0.72 + side * bow * 0.4, root + out * (ln + 2.4) - side * bow * 2.3],
             [w * 0.9, w, w * 0.62, 0.12], [1.7, 1.8, 1.2, 0.12], lick, n=22, sides=12, power=1.3,
             colors=['#C02806', '#EE5A0C', '#FF8E14', '#FFB824', '#FFE48A'])


def sunchariot_ember():
    """A little wheel of fire, thrown by the blow."""
    m = _sun()
    torus(9, 2.4, m['gold'], rot=(90, 0, 0))
    for i in range(4):
        tube([polar(9, 45 * i), polar(-9, 45 * i)], 1.3, m['red'])
    ball(3.6, m['ember'], at=(0, -1.6, 0))


# ====================================================================== CELESTIAL: stormcrown
CROWN_Y = -117      # where the upper edge of the floating band sits
CROWN_RX, CROWN_RY = 50.0, 11.0
CROWN_FAN = 0.88    # how far the bolts at the two sides lean outward; stormcrown.ts has the same measures
DOME = 25.5         # radius of the glass


def _storm():
    return dict(glass=rig.material('dome', '#F2FAFF', rough=0.0, transmission=1.0, ior=1.03),
                white=L.worked('#7E8099', '#C9C6C4', '#F4EEE2', edge='#FFFFFF', metal=0.92, rough=0.27, coat=0.6, soot='#2A2A48', dirt=0.6),
                gold=L.worked('#94703A', '#DDBD82', '#F8E4B8', edge='#FFF6DC', metal=0.95, rough=0.24, coat=0.5, soot='#3E2A1C', dirt=0.5),
                enamel=L.enamel('#0C2272', 0.1, 0.1), deep=L.enamel('#07113C', 0.08, 0.08),
                star=glow('#DDF4FF', 2.4), core=glow('#EFFBFF', 4.5), halo=glow('#3FA4FF', 1.5),
                cut=vcol(rough=0.12, coat=0.3, emit=0.22), sky=vcol(rough=0.5, coat=0.0, emit=0.75),
                cloud=vcol(rough=0.75, coat=0.0, emit=0.14))


def _mix(a, b, k):
    k = min(1.0, max(0.0, k))
    return tuple(p + (q - p) * k for p, q in zip(a, b))


def _toned(c, k):
    return tuple(min(1.0, q * k) for q in c[:3])


def flat(faces, material, name='cut'):
    """Faces with corners and colours of their own, so that every facet keeps a hard edge: [(points, colours)]."""
    bm, cols = bmesh.new(), []
    for pts, colors in faces:
        bm.faces.new([bm.verts.new(V(*p)) for p in pts])
        cols.extend((*c[:3], 1.0) for c in colors)
    obj = mesh_obj(name, bm, material, False, 0.0, 0)
    paint(obj.data, cols)
    return obj


def splinter(material, a, b, w, d, tones=('#03208C', '#0A56E4', '#3CB0FF')):
    """One stroke of lightning as a long cut stone: white ground edges, deep sides, a pale table in front."""
    a, b = Vector((a[0], 0, a[1])), Vector((b[0], 0, b[1]))
    along = b - a
    side = Vector((along.z, 0, -along.x)).normalized()
    foot, mid, tip = (lin(t) for t in tones)
    white = lin('#F4FDFF')
    cuts = ((0.0, 0.05), (0.2, 1.0), (0.62, 0.74), (1.0, 0.02))
    shade = [foot, _mix(foot, mid, 0.7), _mix(mid, tip, 0.5), tip]

    def P(i, x, y):
        k, s = cuts[i]
        p = a + along * k + side * (x * w * s)
        return (p.x, -y * d * s, p.z)

    # from left to right: ground edge, side, table, side, ground edge; the left ones look at the light
    strips = ((-1, 0, -0.78, 0.36, 0.62, 0.62, 1), (-0.78, 0.36, -0.2, 1, 0.12, 0, 1.2), (-0.2, 1, 0.3, 0.92, 0.2, 0.2, 1),
              (0.3, 0.92, 0.82, 0.3, 0, 0.05, 0.55), (0.82, 0.3, 1, 0, 0.7, 0.7, 1))
    faces = []
    for i in range(3):
        lo, hi = shade[i], shade[i + 1]
        for x0, y0, x1, y1, c0, c1, tone in strips:
            faces.append(([P(i, x0, y0), P(i, x1, y1), P(i + 1, x1, y1), P(i + 1, x0, y0)],
                          [_mix(_toned(lo, tone), white, c0), _mix(_toned(lo, tone), white, c1),
                           _mix(_toned(hi, tone), white, c1), _mix(_toned(hi, tone), white, c0)]))
    return flat(faces, material)


def brilliant(r, tones, bezel, at=(0, 0, 0), tall=1.0, n=8, material=None):
    """A brilliant cut seen from above: every facet has a tone of its own, so it sparkles at any size."""
    material = material or vcol(rough=0.05, coat=1.0, emit=0.4)
    dark, mid, pale = (lin(t) for t in tones)
    white = lin('#FFFFFF')
    lights = (0.55, 0.75, 1.0, 1.0, 0.6, 0.2, 0.05, 0.15)    # by the way a facet looks, from the right round over the top

    def P(k, i, y):
        a = TAU * i / n
        return (r * k * math.cos(a), y, r * k * tall * math.sin(a))

    def tone(i):
        t = lights[(i * 8 // n) % 8]
        return _mix(dark, mid, t * 1.6) if t < 0.6 else _mix(mid, pale, (t - 0.5) * 1.6)

    faces = []
    for i in range(n):
        c = tone(i)
        c2 = _mix(c, white, 0.25)
        faces.append(([P(1, i, 0), P(1, i + 1, 0), P(0.56, i + 0.5, -0.5 * r)], [c, c, c2]))
        d = _mix(c, dark, 0.35)
        faces.append(([P(1, i, 0), P(0.56, i + 0.5, -0.5 * r), P(0.56, i - 0.5, -0.5 * r)], [d, c2, c2]))
        t = _mix(mid, pale, 0.9 if i in (2, 3, 4) else 0.15)
        faces.append(([P(0.56, i - 0.5, -0.5 * r), P(0.56, i + 0.5, -0.5 * r), (0, -0.52 * r, 0)], [t, t, _mix(mid, pale, 0.45)]))
    objs = [flat(faces, material)]
    if bezel:
        objs.append(torus(r * 1.08, max(0.8, r * 0.24), bezel, at=(0, 0.6, 0), rot=(90, 0, 0), scale=(1, tall, 1)))
    return group(objs, at=at)


SAPPHIRE = ('#010A44', '#0638C0', '#3F95FA')
DIAMOND = ('#3E66A8', '#A6CCF2', '#E4F2FF')


def spark_path(p0, p1, bends, reach, seed):
    """The way of a spark between two points."""
    R = seeded(seed)
    a, b = Vector(p0), Vector(p1)
    side = (b - a).cross(Vector((0, 1, 0))).normalized()
    return [a.lerp(b, i / bends) + side * (0 if i in (0, bends) else R.uniform(-reach, reach)) for i in range(bends + 1)]


def _bolt_line(m, pts, r):
    n = len(pts)
    thin = [1 - 0.75 * i / (n - 1) for i in range(n)]
    tube(pts, r, m['core'], radii=thin, smooth=False)
    tube([tuple(Vector(p) + Vector((0, 0.8, 0))) for p in pts], r * 1.7, m['halo'], radii=thin, smooth=False)


def storm_sky(m):
    """The night inside the glass, painted on a half drum: black-blue at the ends, burning where the bolt is."""
    from mathutils import noise
    night, blue, lit, hot = lin('#030818')[:3], lin('#0A2468')[:3], lin('#2C78E4')[:3], lin('#A6E0FF')[:3]
    r = DOME - 5

    def at_(u, v):
        x, a = -29 + 58 * u, math.radians(-50 + 160 * v)
        zz = r * math.sin(a)
        n = noise.fractal(Vector((x * 0.055, zz * 0.09, 3.1)), 1.0, 2.0, 5)
        c = _mix(night, blue, 0.45 + 0.8 * n)
        near = math.exp(-((x - 2) / 17) ** 2 - ((zz - 5) / 13) ** 2)
        c = _mix(c, lit, near * (0.62 + 0.9 * n))
        c = _mix(c, hot, max(0, near - 0.72) * 1.4)
        return (x, -r * math.cos(a), zz), (*c, 1.0)

    surface(110, 80, at_, m['sky'], wrap=False)


def puffy(m, spots, bright=1.0, shadow='#12265E', body='#6E9CE0', top='#D6E6FC', rim='#4CC4FF'):
    """A bank of cloud: many balls melted into one skin, white on its shoulders, blue below, with a rim of storm light."""
    dark, mid, pale, low = (lin(t)[:3] for t in (shadow, body, top, rim))
    y0, y1 = min(s[2] for s in spots) - 4, max(s[2] for s in spots) + 5
    bm = bmesh.new()
    for x, y, zz, r in spots:
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0,
                                   matrix=Matrix.Translation(V(x, y, zz)) @ Matrix.Diagonal((1.12 * r * U, 0.85 * r * U, 0.94 * r * U, 1.0)))
    lump = mesh_obj('lump', bm, m['cloud'], True)
    skin_ = lump.modifiers.new('melt', 'REMESH')
    skin_.mode, skin_.voxel_size, skin_.use_smooth_shade = 'VOXEL', 0.42 * U, True
    ease = lump.modifiers.new('ease', 'SMOOTH')
    ease.factor, ease.iterations = 0.5, 4
    melted = bpy.data.meshes.new_from_object(lump.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    lump.modifiers.clear()
    lump.data = melted
    if not melted.materials:
        melted.materials.append(m['cloud'])
    cols = []
    for v in melted.vertices:
        up, high = v.normal.z, (v.co.z / U - y0) / (y1 - y0)
        h = 0.6 * (up * 0.5 + 0.5) + 0.4 * high
        c = _mix(dark, mid, h * 2.0) if h < 0.5 else _mix(mid, pale, (h - 0.5) * 2.4)
        c = _mix(c, low, max(0.0, -up - 0.35) * 1.6 * max(0.0, 1 - high))
        cols.append((*_toned(c, bright), 1.0))
    paint(melted, cols)


def stormcrown_head():
    """A night storm under glass in a cradle of white gold and midnight enamel; its two ends are the faces."""
    m = _storm()
    g = DOME
    with head(rot=(11, 0, 20)):
        storm_sky(m)
        R = seeded(5)
        for i in range(34):
            x, a = R.uniform(-26, 26), math.radians(R.uniform(8, 66))
            ball(R.choice((0.32, 0.42, 0.7)), m['star'], at=(x, -(g - 4.6) * math.cos(a), (g - 4.6) * math.sin(a)), detail=2)
        # the bolt that lives in it, with its branches
        y = -(g - 3.0)
        main = [(-19, y + 5, 13), (-11, y + 1.5, 11), (-8, y + 1, 5.5), (0, y, 8.5), (3.5, y, 1.5), (11, y + 1, 4), (15, y + 1.5, -3), (22, y + 4, -5)]
        _bolt_line(m, main, 0.95)
        for i, end, seed in ((1, (-15, y + 2, -4), 3), (3, (5, y + 3, 18), 5), (4, (0, y + 1, -8), 8), (5, (20, y + 3, 12), 11)):
            _bolt_line(m, spark_path(main[i], end, 4, 1.8, seed), 0.5)
        # banks of cloud, lit by it
        bank = []
        for i in range(34):
            x = R.uniform(-27, 27)
            zz = -8 + 5.5 * abs(math.sin(x * 0.23 + 0.7)) + R.uniform(-4, 2.0)
            rr = R.uniform(2.6, 5.2)
            bank.append((x, -math.sqrt(max(40, (g - 3.8 - rr * 0.7) ** 2 - zz * zz)), zz, rr))
        for x, zz, rr in ((-25, 14, 4.2), (-21, 17, 4.6), (-26, 9, 3.2), (24, 15, 4.4), (19, 18, 4.2), (26, 10, 3.2), (15, 20, 3.0), (-15, 20, 3.2)):
            bank.append((x, -math.sqrt(max(1, (g - 4.5 - rr * 0.7) ** 2 - zz * zz * 0.9)), zz, rr))
        puffy(m, bank, bright=0.95, shadow='#0C1A50', body='#4C84D8', top='#D8F0FF', rim='#3C9CFF')
        # the glass and one clean window caught in it
        along_x(lathe([(g - 7, -31.4), (g - 1.8, -28), (g - 0.4, -14), (g, 0), (g - 0.4, 14), (g - 1.8, 28), (g - 7, 31.4)], m['glass'], sides=96))
        gleam = glow('#EAF7FF', 1.5)
        for x0, x1, a, w in ((-23, -11, 38, 1.3), (-23.4, -18, 30, 0.6), (15, 22, 38, 0.8)):
            a = math.radians(a)
            q = (-(g + 0.1) * math.cos(a), (g + 0.1) * math.sin(a))
            loft([(x0, *q), ((x0 + x1) / 2, *q), (x1, *q)], [w * 0.4, w, w * 0.4], [0.2, 0.25, 0.2], gleam, n=14, sides=10,
                 normal=(0, -math.cos(a), math.sin(a)))
        for x in (-27.6, 27.6):
            torus(g - 0.6, 1.9, m['gold'], at=(x, 0, 0), rot=(0, 90, 0))
        # the cradle: midnight enamel under a rail, with scrolls and beads
        lip = 0.42
        surface(40, 24, lambda u, v: ((-28 + 56 * u, -(g + 1.3) * math.cos(lip + (PI - 2 * lip) * v), -(g + 1.3) * math.sin(lip + (PI - 2 * lip) * v)), None),
                m['enamel'], wrap=False)
        rail = (-(g + 1.8) * math.cos(lip), -(g + 1.8) * math.sin(lip))
        tube([(-29, *rail), (0, rail[0] - 0.4, rail[1] - 1.8), (29, *rail)], 1.7, m['white'])
        for i in range(17):
            x = -24 + 3 * i
            ball(0.95, m['gold'], at=(x, rail[0] - 1.6, rail[1] - 1.7 * (1 - (x / 28) ** 2)), detail=3)
        for s in (-1, 1):
            scroll(s * 14, -17.4, 4.2, 1.3, m['gold'], depth=-22.6, radius=1.0, phase=PI / 2, hand=s)
            scroll(s * 22.6, -16.4, 3.0, 1.2, m['gold'], depth=-23.0, radius=0.85, phase=PI / 2, hand=-s)
        # the two faces
        for s in (-1, 1):
            bar(s * 34, 28.4, 9.5, m['white'], bevel=2.8)
            for x in (30.4, 37.6):
                torus(28.4, 1.35, m['gold'], at=(s * x, 0, 0), rot=(0, 90, 0))
            bar(s * 41.6, 24.0, 6, m['gold'], bevel=2.0)
            bar(s * 45.4, 21.0, 3.6, m['white'], bevel=1.4)
            bar(s * 47.0, 16.6, 2.6, m['deep'], bevel=0.9)
            torus(17.0, 1.4, m['gold'], at=(s * 47.6, 0, 0), rot=(0, 90, 0))
            star_ = [splinter(m['cut'], polar(1.5, 45 * i + 90)[::2], polar(15 if i % 2 == 0 else 9.5, 45 * i + 90)[::2], 2.7, 2.0) for i in range(8)]
            stone = brilliant(4.6, SAPPHIRE, m['gold'], at=(0, -1.6, 0), material=m['cut'])
            group([*star_, stone], at=(s * 48.2, 0, 0), rot=(0, 0, -90 if s < 0 else 90))
            for i in range(14):
                # studs round the drum, each looking outward; those behind are never seen
                a = TAU * (i + 0.5) / 14
                if math.cos(a) < -0.2:
                    continue
                stud = brilliant(2.7 if i % 2 else 1.9, SAPPHIRE if i % 2 else DIAMOND, m['gold'], material=m['cut'])
                stud.location = V(s * 34, -28.2 * math.cos(a), 28.2 * math.sin(a))
                stud.rotation_euler = (-a, 0, 0)
        # white gold curls take hold of the haft
        for s in (-1, 1):
            tube([(s * 8, -9, -30), (s * 17, -13, -32), (s * 25, -15, -28)], 2.4, m['white'], radii=[1.2, 1, 0.6])
            scroll(s * 24, -31.6, 5.0, 1.2, m['white'], depth=-15, radius=1.5, phase=PI / 2, hand=-s)


def _band(front):
    """Half of the crown's circlet, seen a little from above, modelled about the middle: white gold round a belt of
    midnight enamel, with a braid of gold wire and beaded rims. The near half carries the peak."""
    m = _storm()
    a0, a1 = (PI, TAU) if front else (0, PI)
    tall = 13.0

    def ring(r, h, n=48):
        out = []
        for i in range(n + 1):
            a = a0 + (a1 - a0) * i / n
            out.append(((CROWN_RX + r) * math.cos(a), (CROWN_RX + r) * math.sin(a), h(i / n) if callable(h) else h))
        return out

    def wall(u, v):
        a, b = a0 + (a1 - a0) * u, v * TAU
        rr = CROWN_RX + 1.5 * math.cos(b)
        return (rr * math.cos(a), rr * math.sin(a), tall / 2 * math.sin(b) - tall / 2), None

    def build():
        surface(80, 24, wall, m['enamel'], caps=True)
        for h, r in ((0.2, 2.0), (-tall, 2.2)):
            tube(ring(1.2, h), r, m['white'])
        for h in (-2.8, -tall + 3.0):
            tube(ring(2.0, h), 0.75, m['gold'])
        for ph in (0, PI):
            tube(ring(2.2, lambda k: -tall / 2 + 3.1 * math.sin(12 * PI * k + ph), 120), 0.62, m['gold'])
        for i in range(37):
            a = a0 + (a1 - a0) * (i + 0.5) / 37
            for h, r in ((1.0, 3.0), (-tall, 4.0)):
                ball(0.95, m['gold'], at=((CROWN_RX + r) * math.cos(a), (CROWN_RX + r) * math.sin(a), h), detail=3)
        # little points between the great bolts, all the way round
        for i in range(13):
            a = a0 + (a1 - a0) * i / 12
            if front and abs(i - 6) < 2:
                continue
            x, y = (CROWN_RX + 0.8) * math.cos(a), (CROWN_RX + 0.8) * math.sin(a)
            high = 7.4 if i % 2 == 0 else 4.6
            lathe([(2.0, 1), (1.3, high * 0.45), (0.4, high)], m['white'], at=(x, y, 0), sides=20)
            ball(1.5 if i % 2 == 0 else 1.0, m['gold'], at=(x, y, high), detail=3)
        if front:
            y = -(CROWN_RX + 2.6)
            for s in (-1, 1):
                # the peak: two sprays of white gold that meet over a pear of sapphire
                tube([(s * 17, y + 2.6, 0.6), (s * 12.5, y + 0.6, 6.4), (s * 7.4, y, 9.4), (s * 5.4, y, 15.4), (0, y, 24)], 1.8, m['white'],
                     radii=[0.7, 1, 1.05, 0.95, 0.5])
                scroll(s * 12.2, 3.6, 3.4, 1.25, m['gold'], depth=y - 0.4, radius=0.95, phase=PI / 2, hand=s)
                brilliant(1.9, DIAMOND, m['gold'], at=(s * 9.2, y - 1.4, 10.4), material=m['cut'])
            brilliant(5.0, SAPPHIRE, m['gold'], at=(0, y - 1.4, 7.6), tall=1.35, material=m['cut'])
            brilliant(2.3, DIAMOND, m['gold'], at=(0, y - 1.4, 18.0), material=m['cut'])
            ball(1.5, m['gold'], at=(0, y, 25), detail=3)

    group(collect(build), rot=(math.degrees(math.asin(CROWN_RY / CROWN_RX)), 0, 0))


def stormcrown_bandf():
    _band(True)


def stormcrown_bandb():
    _band(False)


def stormcrown_spike():
    """One point of the crown, standing on its foot at the middle of the frame: lightning cut in glass, three strokes and two sparks."""
    m = _storm()

    def glass():
        for a, b, w, d in (((-2.4, -3), (10.4, 27), 7.2, 6.0), ((-8.8, 12), (13.0, 46), 7.0, 6.0), ((-4.4, 30), (9.6, 67), 6.4, 5.4)):
            splinter(m['cut'], a, b, w, d)
        splinter(m['cut'], (4.0, 12), (18.0, 27), 2.5, 2.2).location = V(0, 0.6, 0)
        splinter(m['cut'], (-3.0, 30), (-14.4, 43), 2.3, 2.0).location = V(0, 0.6, 0)
        # the light runs through it
        tube([(0.0, -6.0, 2), (4.6, -6.4, 14.6), (-1.6, -6.4, 19.6), (5.4, -6.4, 33.4), (0.8, -5.8, 39), (7.6, -2.6, 58)], 0.8, m['core'],
             radii=[1, 1.1, 1.2, 1.1, 1, 0.3], smooth=False)

    group(collect(glass), rot=(0, -7, 0))      # upright on its foot, so both sides of the crown fan out alike
    lathe([(3.0, -3.4), (5.2, -0.6), (3.8, 2.4), (4.7, 4.6), (2.4, 7)], m['white'], sides=32)
    torus(4.4, 0.8, m['gold'], at=(0, 0, 1.2))


def stormcrown_jewel():
    """What runs round the band as the crown turns: a cut sapphire,"""
    m = _storm()
    brilliant(5.4, SAPPHIRE, m['gold'], tall=1.12, material=m['cut'])
    for i in range(4):
        a = TAU * (i + 0.5) / 4
        ball(1.15, m['white'], at=(6.3 * math.cos(a), -1.6, 6.9 * math.sin(a)), detail=3)


def stormcrown_diamond():
    """and between two of them a diamond."""
    m = _storm()
    brilliant(3.0, DIAMOND, m['white'], material=m['cut'])


def stormcrown_puff():
    m = _storm()
    R = seeded(21)
    spots = [(-22, 0, -1.5, 5.0), (-14, -1, 2.5, 7.6), (-4, -2, 5.0, 9.6), (7, -2, 4.0, 8.8), (16, -1, 1.0, 6.6), (23.5, 0, -2.0, 4.2)]
    for i in range(46):
        x = R.uniform(-23, 23)
        spots.append((x, -5 - R.random() * 4, -4.5 + 14 * math.cos(x * 0.062) * R.random(), R.uniform(1.7, 4.4)))
    puffy(m, spots)


def stormcrown_drop():
    """Rain that falls upward: round end first."""
    clear = fresnel('#1466C0', '#F2FDFF', emit=0.75, mid='#4CC4FF', metal_=0.3)
    lathe([(0.1, -10), (1.5, -5), (3.2, 0), (4.1, 3.4), (3.3, 6.6), (1.4, 8.2)], clear, sides=40)


def stormcrown_haft():
    """Midnight enamel in two spirals of white gold, from a jewelled collar down to a cut drop of the storm."""
    m = _storm()
    lathe([(7.0, z(0)), (7.4, z(-6)), (7.8, z(-18)), (7.0, z(-32)), (6.2, z(-50)), (6.4, z(-64))], m['enamel'])
    for ph in (0, PI):
        tube(helix(z(-46), z(-4), 7.4, 2.8, n=140, phase=ph), 1.15, m['white'] if ph else m['gold'])
    # stars in the enamel
    R = seeded(9)
    for i in range(22):
        a, y = R.uniform(PI * 1.1, PI * 1.9), R.uniform(-44, -6)
        ball(R.choice((0.4, 0.6)), m['star'], at=(7.3 * math.cos(a), 7.3 * math.sin(a), z(y)), detail=2)
    # the collar opens under the head like the foot of a chalice
    lathe([(7.4, z(-45)), (10.4, z(-47.6)), (9.0, z(-50)), (11.0, z(-53)), (14.6, z(-58)), (14.6, z(-64))], m['white'])
    for y, r in ((-46.8, 10.2), (-57.6, 14.6)):
        torus(r, 1.3, m['gold'], at=(0, 0, z(y)))
    brilliant(4.6, SAPPHIRE, m['gold'], at=(0, -12.4, z(-52.6)), material=m['cut'])
    for s in (-1, 1):
        brilliant(2.0, DIAMOND, m['gold'], at=(s * 8.2, -9.6, z(-53.4)), material=m['cut'])
    for y in (-24, -2):
        lathe([(7.8, z(y + 4)), (10.2, z(y + 2)), (9.5, z(y)), (10.2, z(y - 2)), (7.8, z(y - 4))], m['white'])
        torus(9.9, 0.95, m['gold'], at=(0, 0, z(y)))
    # the pommel: a great cut drop between two curls
    lathe([(7.0, z(8)), (10.6, z(6.5)), (12.4, z(3.5)), (8.8, z(0))], m['gold'])
    splinter(m['cut'], (0, z(5)), (0, z(25)), 9.6, 7.6)
    for s in (-1, 1):
        tube([(s * 10, -2, z(4)), (s * 14.4, -3, z(9)), (s * 11, -4, z(16)), (s * 6.4, -4.6, z(19))], 1.7, m['white'], radii=[1.1, 1.1, 0.8, 0.4])
    brilliant(2.8, DIAMOND, m['gold'], at=(0, -11.8, z(3.6)), material=m['cut'])


# ====================================================================== LEGENDARY: clocktower
DIAL_AT = (5, -81)
DIAL_R = 18.2


def _tower():
    return dict(stone=L.worked('#39404F', '#66708A', '#8D98B4', edge='#C4CEE4', rough=0.55, coat=0.12, wear=0.8, dirt=0.75, soot='#141826', relief='fine', strength=0.18),
                dark=L.worked('#232838', '#3E465C', '#59637E', edge='#94A0BC', rough=0.5, coat=0.15, soot='#10131E'),
                slate=[L.worked(a, b, c, edge='#B9C8F0', rough=0.36, coat=0.45, soot='#10142A') for a, b, c in
                       (('#1E2C58', '#30478A', '#4A66B0'), ('#1A264C', '#283C78', '#40599E'), ('#26366A', '#3C559C', '#5674C2'))],
                gold=brass(0.17), pale=metal('#FFE7A4', 0.14, coat=0.5),
                bronze=L.worked('#6A3010', '#B8682C', '#E2984E', edge='#FFD89A', metal=1.0, rough=0.24, coat=0.35, soot='#34120A', dirt=0.6),
                oak=walnut('x'), lamp=glow('#FFC24A', 2.6), unlit=mat('#2A2440', rough=0.12, coat=1.0),
                ivory=mat('#FFF1CC', rough=0.3, coat=0.8, emit='#FFDFA0', strength=0.12), ink=mat('#231A2C', rough=0.4),
                night=mat('#14235E', rough=0.1, coat=1.0, emit='#1C3488', strength=0.25))


def arch(w, h, n=9):
    """An arched opening, its sill at the origin."""
    top = h - w
    return [(-w, 0), (w, 0)] + [(w * math.cos(PI * i / n), top + w * math.sin(PI * i / n)) for i in range(n + 1)]


# windows on the tower wall, in head-local units: along the head, and up
WINDOWS = [(-26.2, 6.4), (-26.2, -10.8), (27.2, 6.4), (27.2, -10.8)]
LIT_AT_REST = {0, 3}


@contextlib.contextmanager
def sideways(x):
    objs = set(bpy.context.scene.collection.objects)
    yield
    group([o for o in bpy.context.scene.collection.objects if o not in objs and o.parent is None], at=(x, 0, 0))


def tower_turn():
    return head(rot=(8, 0, 18))


def _windows(which, lamp):
    m = _tower()
    for i, (x, zz) in enumerate(WINDOWS):
        if i in which:
            extrude(arch(3.1, 10.5), 1.4, lamp, at=(x, -19.6, zz - 3), bevel=0.3)
            tube([(x, -20.6, zz - 3), (x, -20.6, zz + 7)], 0.5, m['ink'])
            tube([(x - 3, -20.6, zz + 1.4), (x + 3, -20.6, zz + 1.4)], 0.5, m['ink'])


def clocktower_head():
    """A clock tower lying down: the great bell strikes, the spire is the pick."""
    m = _tower()
    with tower_turn():
        # the shaft of the tower, squared stone with quoins
        box(70, 38, 38, m['stone'], at=(0, 0, 0), bevel=2.4)
        for zz in (-18, 18):
            for i in range(7):
                k = 5.4 if i % 2 else 7.4
                box(9.0, k, k, m['dark'], at=(-29.4 + i * 9.8, -17.4, zz * 0.95), bevel=1.2)
        for x in (-36, 36):
            box(6, 43, 43, m['dark'], at=(x, 0, 0), bevel=2.0)
            q = [(x, a, b) for a, b in ((-21.6, -21.6), (-21.6, 21.6), (21.6, 21.6), (21.6, -21.6), (-21.6, -21.6))]
            tube(q, 1.3, m['gold'], smooth=False)
        _windows({0, 1, 2, 3} - LIT_AT_REST, m['unlit'])
        _windows(LIT_AT_REST, m['lamp'])
        for x, zz in WINDOWS:
            pts = arch(4.2, 11.8)
            tube([(x + a, -20.2, zz - 3.4 + b) for a, b in pts[1:] + pts[:1]], 1.05, m['gold'], smooth=False)
        # the spire: courses of blue slate, a gold ball and a vane at the tip
        n, x0, x1 = 6, 39, 68
        for i in range(n):
            u = i / n
            r0 = 20.5 * (1 - u) ** 1.12 + 2.0
            ln = (x1 - x0) / n
            c = cyl(r0 + 1.6, ln + 1.6, m['slate'][i % 3], at=(x0 + ln * (i + 0.5), 0, 0), rot=(0, 90, 0), sides=8, bevel=0.8,
                    r2=20.5 * (1 - (i + 1) / n) ** 1.12 + 1.8, smooth=False)
            c.rotation_euler = (math.radians(22.5), math.radians(90), 0)
        r0 = 20.5 * 0.5 ** 1.12 + 3.2
        tube([(x0 + (x1 - x0) * 0.5, r0 * math.cos(TAU * i / 8), r0 * math.sin(TAU * i / 8)) for i in range(9)], 1.0, m['gold'], smooth=False)
        lathe([(3.4, 0), (4.8, 2), (2.6, 4), (4.2, 7), (3.4, 9.6), (1.2, 12), (0.2, 19)], m['gold'], at=(x1 - 0.5, 0, 0), rot=(0, 90, 0), sides=32)
        # the great bell, mouth to the rock
        along_x(lathe([(9, 5), (10.6, 1), (13, -4), (16.4, -9), (20.8, -13), (23.4, -17), (23.6, -19.4), (20.4, -19.4), (17, -15), (4, -12)],
                      m['bronze'], sides=72)).location = V(-42, 0, 0)
        for x, r in ((-49.6, 16.2), (-52.4, 18.4)):
            torus(r, 0.9, m['pale'], at=(x, 0, 0), rot=(0, 90, 0))
        torus(22.6, 1.5, m['pale'], at=(-61, 0, 0), rot=(0, 90, 0))
        bar(-59, 20, 3, m['dark'], bevel=0.8)
        ball(8.2, m['gold'], at=(-61, 0, 0), scale=(0.6, 1, 1))
        torus(13.6, 1.1, m['bronze'], at=(-60.6, 0, 0), rot=(0, 90, 0))
        # the belfry on the roof side, where the ringers stand
        box(50, 24, 4.4, m['oak'], at=(0, -3, 21.4), bevel=1.4)
        box(53, 27, 2.2, m['gold'], at=(0, -3, 24.2), bevel=0.8)
        for i in range(9):
            box(3.6, 3.4, 4.6, m['stone'], at=(-24 + 6 * i, -15, 26.6), bevel=0.8) if i in (0, 1, 7, 8) else None
        socket(m['gold'], m['pale'], 10.5, -19, -30)
    # the dial faces the player squarely, so its hands run true
    x, zz = DIAL_AT[0], z(DIAL_AT[1])
    cyl(DIAL_R + 3.6, 9, m['gold'], at=(x, -24, zz), rot=(90, 0, 0), bevel=2.6)
    torus(DIAL_R + 1.6, 1.5, m['pale'], at=(x, -28.6, zz), rot=(90, 0, 0))
    cyl(DIAL_R, 2, m['ivory'], at=(x, -28.4, zz), rot=(90, 0, 0), bevel=0.4)
    cyl(DIAL_R * 0.60, 2, m['night'], at=(x, -29.2, zz), rot=(90, 0, 0), bevel=0.5)
    torus(DIAL_R * 0.62, 0.9, m['gold'], at=(x, -30, zz), rot=(90, 0, 0))
    for i in range(12):
        a = math.radians(90 - 30 * i)
        big = i % 3 == 0
        r0, r1 = DIAL_R * (0.70 if big else 0.76), DIAL_R * 0.92
        c, s = math.cos(a), math.sin(a)
        tube([(x + c * r0, -29.6, zz + s * r0), (x + c * r1, -29.6, zz + s * r1)], 1.5 if big else 0.9, m['ink'])
    R = seeded(4)
    for i in range(9):
        a, r = R.uniform(0, TAU), R.uniform(3, 11)
        ball(R.uniform(0.35, 0.75), m['pale'], at=(x + r * math.cos(a), -30.3, zz + r * math.sin(a)), detail=2)
    plate(star_outline(4.6, 1.7, n=8), 1.6, m['pale'], at=(x, -30.6, zz + DIAL_R * 1.0 + 1.6), bevel=0.4)


def clocktower_lit():
    """Every window alight, laid over the head at midnight."""
    with tower_turn():
        _windows({0, 1, 2, 3}, glow('#FFD870', 4.0))


def clocktower_arch():
    """The arch the little bell hangs in; stands behind the head."""
    with sideways(1):
        _belfry()


def _belfry():
    m = _tower()
    for s in (-1, 1):
        lathe([(2.6, 0), (3.2, 1.4), (1.9, 3), (1.7, 17), (2.6, 19), (2.4, 21)], m['stone'], at=(s * 11, -6, z(-103)), sides=24)
    box(29, 7, 3.4, m['oak'], at=(0, -6, z(-125)), bevel=1.2)
    extrude([(-16, 0), (16, 0), (10, 5.4), (0, 14), (-10, 5.4)], 8, m['slate'][0], at=(0, -6, z(-127)), bevel=1.0)
    tube([(-16.4, -10.6, z(-127)), (-10, -10.6, z(-132.6)), (0, -10.6, z(-141.4)), (10, -10.6, z(-132.6)), (16.4, -10.6, z(-127))], 1.1, m['gold'], smooth=False)
    ball(2.6, m['gold'], at=(0, -6, z(-144)), detail=3)


def clocktower_chime():
    """The bell itself, hung from the middle of the frame, so that it can swing."""
    m = _tower()
    lathe([(1.2, 0), (3.6, -1.4), (4.8, -5), (5.6, -10), (7.8, -14.4), (8.4, -17), (7.2, -17)], m['gold'], sides=48)
    torus(8.1, 0.7, m['pale'], at=(0, 0, -16.2))
    ball(1.9, m['bronze'], at=(0, 0, -18.4), detail=3)


def clocktower_ringer():
    """A bronze bell-ringer facing right, feet at the middle of the frame, mallet held up."""
    m = _tower()
    b, g, r_ = m['bronze'], m['gold'], leather('#A8262A')
    for x, y in ((-2.4, 1), (2.6, -1)):
        loft([(x, y, 1.6), (x * 0.9, y, 6), (x * 0.7, y, 10)], [1.9, 1.7, 2.2], [1.9, 1.7, 2.2], b, n=8, sides=14)
        ball(2.2, m['dark'], at=(x + 0.9, y - 0.4, 1.4), scale=(1.5, 1.1, 0.75), detail=3)
    lathe([(5.6, 8.6), (5.2, 11), (4.2, 14.4), (5.0, 19), (4.2, 22.4), (2.2, 24.4)], r_, sides=32)
    torus(4.4, 0.9, g, at=(0, 0, 14.2))
    for zz in (17, 20):
        ball(0.6, g, at=(1.0, -4.9, zz), detail=2)
    ball(4.4, b, at=(0.4, 0, 28), detail=4)
    ball(1.1, b, at=(4.6, -0.6, 27.6), detail=3)
    ball(0.62, m['ink'], at=(3.0, -3.5, 28.8), detail=2)
    tube([(1.6, -4.1, 25.8), (3.4, -3.5, 25.6), (4.6, -2.4, 26.4)], 0.8, m['pale'], radii=[0.4, 1, 0.4])
    lathe([(5.2, 30), (5.0, 31.2), (3.8, 31.6), (3.2, 36.2), (0.4, 37)], m['dark'], sides=32)
    torus(3.9, 0.6, g, at=(0, 0, 32))
    # both arms reach for the mallet
    for y in (-3.2, 3.0):
        loft([(0.4, y * 1.5, 20.6), (5.6, y * 1.5, 19.0), (10.4, y * 0.5, 22.6)], [2.0, 1.7, 1.5], [2.0, 1.7, 1.5], r_ if y < 0 else b, n=12, sides=12)
        ball(1.8, b, at=(10.8, y * 0.4, 23.0), detail=3)
    tube([(7.6, 0, 17.4), (15.6, 0, 33.4)], 1.0, m['oak'])
    g_ = group([cyl(3.0, 9.4, g, rot=(0, 90, 0), bevel=0.9), torus(3.0, 0.6, m['pale'], at=(-3.2, 0, 0), rot=(0, 90, 0)),
                torus(3.0, 0.6, m['pale'], at=(3.2, 0, 0), rot=(0, 90, 0))])
    g_.location = V(15.8, 0, 33.8)
    g_.rotation_euler = (0, math.radians(26.6), 0)


def clocktower_hand():
    """The hour hand, pointing up; stretched and slimmed it is the minute hand too."""
    m = _tower()
    extrude([(-0.8, -3), (0.8, -3), (1.0, 6), (2.6, 9), (0, 14.4), (-2.6, 9), (-1.0, 6)], 1.4, m['pale'], bevel=0.4)
    ball(2.2, m['gold'], at=(0, -0.8, 0), detail=3)


def clocktower_numeral():
    """XII, cast in gold: what the blow throws."""
    m = _tower()

    def stroke(a, b, w=1.7):
        tube([(a[0], 0, a[1]), (b[0], 0, b[1])], w, m['gold'])

    stroke((-13, -8), (-4.6, 8))
    stroke((-4.6, -8), (-13, 8), 1.3)
    stroke((1.2, -8), (1.2, 8))
    stroke((8.6, -8), (8.6, 8))
    for y in (-8.6, 8.6):
        tube([(-15.6, 0, y), (12, 0, y)], 1.0, m['pale'])


def clocktower_haft():
    m = _tower()
    oak = walnut('z')
    held(-60, 2, 5.4, oak, leather('#2A3A74'), leather('#E8B24C'), m['gold'])
    lathe([(8, z(-40)), (7.2, z(-43)), (7.2, z(-50)), (10.4, z(-55)), (10.4, z(-62))], m['stone'], sides=8)
    torus(8.8, 1.2, m['pale'], at=(0, 0, z(-40)))
    # the pendulum for a pommel
    lathe([(2.4, z(12)), (2.0, z(18))], m['gold'])
    cyl(9.6, 5, m['gold'], at=(0, 0, z(24)), rot=(90, 0, 0), bevel=1.8)
    torus(8.0, 1.0, m['pale'], at=(0, -2.6, z(24)), rot=(90, 0, 0))
    ball(5.2, m['night'], at=(0, -1.6, z(24)), scale=(1, 0.5, 1), detail=4)
    plate(star_outline(4.0, 1.5, n=4), 1.2, m['pale'], at=(0, -4.6, z(24)), bevel=0.3)


# ====================================================================== EPIC: chameleon
def holdout():
    """Cuts whatever stands behind it out of a part, so a tail can wind round a haft drawn on its own."""
    m = bpy.data.materials.new('hold')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    out = n.new('ShaderNodeOutputMaterial')
    l.new(n.new('ShaderNodeHoldout').outputs[0], out.inputs[0])
    return m


LOG = [(16.0, -39), (17.4, -34), (16.2, -20), (17.0, -4), (16.0, 12), (17.2, 28), (16.2, 39)]


def _log(material):
    along_x(lathe([(r, x) for r, x in LOG], material, sides=72))


def _branch():
    return dict(bark=L.worked('#4A2C18', '#8E5E34', '#C08E56', edge='#E8C48C', rough=0.6, coat=0.12, grain='z', scale=0.7, relief='fine', strength=0.4),
                heart=L.worked('#A06A34', '#E0B070', '#F4D49C', edge='#FFEBC0', rough=0.42, coat=0.35, grain='z', rings=True),
                gold=brass(0.18), pale=metal('#FFE7A4', 0.14, coat=0.5),
                leaf=vcol(rough=0.3, coat=0.8, emit=0.08))


def _leaf(x, y, d, ang, ln, w):
    dx, _, dz = polar(ln, ang)
    b = bpy.data.materials['leafy']
    return loft([(x, d, z(y)), (x + dx * 0.5, d - 2.2, z(y) + dz * 0.5 + 1.4), (x + dx, d - 0.6, z(y) + dz)], [w * 0.35, w, 0.15],
                [0.8, 1.2, 0.2], b, n=14, sides=12, power=1.3, colors=['#1E7A34', '#46B848', '#B6EC6A'])


def chameleon_head():
    """A branch cut into a hammer: sawn faces with their rings, bound in brass."""
    m = _branch()
    m['leaf'].name = 'leafy'
    with head(rot=(8, 0, 20)):
        _log(m['bark'])
        for s in (-1, 1):
            bar(s * 40.4, 19.0, 8, m['gold'], bevel=2.2)
            torus(18.8, 1.3, m['pale'], at=(s * 36.0, 0, 0), rot=(0, 90, 0))
            bar(s * 45.4, 16.4, 5, m['heart'], bevel=1.6)
            for i in range(10):
                a = TAU * i / 10
                ball(1.4, m['pale'], at=(s * 40.4, 19 * math.cos(a), 19 * math.sin(a)), detail=3)
        # a knot, a sawn-off twig
        torus(4.6, 1.6, m['bark'], at=(17, -15.6, 1), rot=(84, 0, 0), scale=(1.25, 1, 1))
        ball(3.8, m['heart'], at=(17, -15.0, 1), scale=(1.2, 0.35, 0.95))
        lathe([(4.6, 0), (3.8, 4), (3.6, 9)], m['bark'], at=(-22, -8, -13), rot=(150, 0, 0), sides=24)
        socket(m['gold'], m['pale'], 10, -14, -27)
    for q in ((-22, -62, -21, 196, 21, 5.6), (-21, -61, -23, 238, 17, 5.0), (-20, -63, -25, 158, 11, 3.6)):
        _leaf(*q)


def chameleon_haft():
    m = _branch()
    bark = L.worked('#3E2716', '#7A5230', '#A87C4C', edge='#D9B27A', rough=0.6, coat=0.12, grain='z', scale=0.8, relief='fine', strength=0.4)
    held(-60, 2, 5.6, bark, leather('#8A4A1E'), leather('#F0C878'), m['gold'])
    ball(7.6, m['heart'], at=(0, 0, z(17)), scale=(1, 1, 0.9))
    torus(7.7, 1.3, m['gold'], at=(0, 0, z(15)))


# the back from snout to rump, and the tail that goes on from it, in design points
SPINE = [(-20, -111), (-12, -115), (0, -117), (12, -113.5), (22, -106.5), (30, -100.5)]
TAIL_R = 9.6


def _tail():
    pts = [(14, -2, z(-111)), (23, -1.6, z(-105.4)), (32, -1, z(-100.6)), (43, -2, z(-97)), (53.5, -5, z(-83)), (50, -11, z(-65)), (34, -16, z(-54)), (15, -15, z(-51))]
    for i in range(20):
        a = -1.05 - TAU * 1.5 * i / 19
        pts.append((TAIL_R * math.cos(a), TAIL_R * math.sin(a), z(-50 + 13.5 * i / 19)))
    pts += [(-15, -10, z(-35)), (-25, -9, z(-37)), (-29.6, -9, z(-45)), (-24.6, -9.4, z(-52)), (-17.4, -10, z(-49)), (-18.6, -10.6, z(-43.4)), (-23, -11, z(-45))]
    n = len(pts)
    return pts, [6.4] + [max(1.5, 6.0 * (1 - i / n) ** 0.6) for i in range(1, n)]


def chameleon_skin():
    """Everything that changes colour, in greys: middle grey takes the tint, white stays a highlight."""
    hide = mat('#7C7C7C', rough=0.2, coat=1.0)
    n, l, p = L._nodes(hide)
    at = n.new('ShaderNodeAttribute')
    at.attribute_name = 'col'
    # enamel scales: small domes with dark seams
    cell = n.new('ShaderNodeTexVoronoi')
    cell.inputs['Scale'].default_value = 11.0
    l.new(L._coords(n, l, (1, 0.6, 1.25)), cell.inputs['Vector'])
    seam = L._ramp(n, l, cell.outputs['Distance'], (0.30, 1.0), (0.62, 0.42))
    l.new(L._mix(n, l, at.outputs['Color'], seam, 0.75, 'MULTIPLY'), p.inputs['Base Color'])
    b = n.new('ShaderNodeBump')
    b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = 0.55, 0.05
    b.invert = True
    l.new(cell.outputs['Distance'], b.inputs['Height'])
    l.new(b.outputs['Normal'], p.inputs['Normal'])
    G = ['#9A9A9A', '#D0D0D0', '#8C8C8C', '#C4C4C4', '#8A8A8A', '#C0C0C0']
    # trunk
    loft([(x, -2, z(y)) for x, y in SPINE], [8.6, 11.0, 11.8, 10.4, 7.4, 5.4], [7.0, 8.4, 8.8, 7.8, 6.0, 4.8], hide, n=60, sides=30, colors=G * 2)
    pts, radii = _tail()
    loft(pts, radii, radii, hide, n=230, sides=18, colors=(['#C4C4C4', '#8C8C8C'] * 11))
    # head: jaw, snout and the tall casque
    loft([(-14, -3, z(-112)), (-22, -4, z(-111)), (-32, -5, z(-107.5)), (-41, -5, z(-103.5)), (-46, -5, z(-102))], [9.2, 11.6, 8.8, 5.4, 2.0],
         [7.2, 8.2, 7.0, 5.0, 1.8], hide, n=36, sides=28, colors=['#C8C8C8', '#A8A8A8', '#C8C8C8', '#E0E0E0'])
    loft([(-30, -4, z(-113)), (-23, -3.4, z(-120)), (-14.5, -2.6, z(-128)), (-8, -2, z(-134))], [7.0, 8.4, 5.6, 0.6], [5.0, 4.6, 2.8, 0.5], hide,
         n=28, sides=22, colors=['#C0C0C0', '#989898', '#E4E4E4'])
    # legs, bent, with pincer feet closed on the branch
    for hip, knee, foot, d in (((-12, -109), (-19, -101), (-15, -94), -15.5), ((15, -108), (22, -100), (16, -92.5), -8.6)):
        loft([(hip[0], d + 1, z(hip[1])), (knee[0], d - 3, z(knee[1])), (foot[0], d - 5, z(foot[1]))], [5.2, 3.7, 3.0], [4.2, 3.3, 2.6], hide, n=22,
             sides=18, colors=['#A0A0A0', '#D0D0D0', '#A8A8A8'])
        for dx in (-4.4, 4.0):
            loft([(foot[0], d - 5, z(foot[1])), (foot[0] + dx, d - 7.5, z(foot[1] + 3.6)), (foot[0] + dx * 0.8, d - 6.6, z(foot[1] + 9))],
                 [2.8, 2.4, 1.2], [2.4, 2.0, 1.2], hide, n=12, sides=12, colors=['#B0B0B0', '#D8D8D8'])
    # eye turrets
    for x, y, d, r in ((-28.4, -113.6, -11.4, 7.6), (-35.0, -119.4, -1.5, 6.0)):
        ball(r, hide, at=(x, d, z(y)), scale=(1, 0.95, 1), detail=4)
        paint(bpy.context.scene.collection.objects[-1].data, [lin('#D6D6D6')] * len(bpy.context.scene.collection.objects[-1].data.vertices))
    # what the branch and the haft hide
    h = holdout()
    with head(rot=(8, 0, 20)):
        _log(h)
        bar(40.4, 19.0, 8, h)
        bar(-40.4, 19.0, 8, h)
    cyl(7.2, 40, h, at=(0, 0, z(-44)))


def chameleon_trim():
    """The goldsmith's work on it: crest, eye rings, smile and the studs along the flank."""
    m = _branch()
    line = spline([(x, -2, z(y)) for x, y in SPINE], 60)
    wide = interp([8.6, 11.0, 11.8, 10.4, 7.4, 5.4], 60)
    for i in range(6, 60, 5):
        t = (line[min(i + 1, 59)] - line[i - 1]).normalized()
        up = Vector((-t.z, 0, t.x))
        base_ = line[i] + up * (wide[i] - 1.2)
        k = 1.0 - 0.4 * i / 60
        crystal(7.6 * k, 2.3 * k, m['gold'], at=tuple(base_), rot=(0, math.degrees(math.atan2(up.x, up.z)) + 14, 0), tip=0.7)
    for x, y, d, r in ((-28.8, -113.4, -17.8, 4.1), (-35.4, -119.4, -6.4, 3.3)):
        torus(r, 1.0, m['pale'], at=(x, d, z(y)), rot=(90, 0, 0))
        ball(r, mat('#FFF3D2', rough=0.12, coat=1.0, emit='#FFE0A0', strength=0.15), at=(x, d + 0.9, z(y)), scale=(1, 0.5, 1), detail=4)
    # the smile
    tube([(-45.6, -8.4, z(-101.6)), (-38, -11.6, z(-101.2)), (-29, -12.8, z(-102.6)), (-22.6, -12.4, z(-106.6))], 0.85, mat('#3A2016', rough=0.4),
         radii=[0.8, 1, 1, 0.5])
    # a garland of studs along the casque and the flank
    tube([(-31, -9.6, z(-120.5)), (-22, -8.8, z(-124.5)), (-13, -6.4, z(-131))], 0.9, m['gold'], radii=[0.5, 1, 0.5])
    for x, y in ((-9, -114.5), (-1.5, -116.4), (6, -115.6), (13, -112), (19.6, -107.4)):
        ball(1.45, m['pale'], at=(x, -10.6 if x < 10 else -9.2, z(y)), scale=(1, 0.7, 1), detail=3)


def chameleon_pupil():
    ball(2.1, mat('#1E120E', rough=0.06, coat=1.0), scale=(1, 0.5, 1), detail=4)
    ball(0.7, glow('#FFFFFF', 2.0), at=(-0.8, -1.4, 0.8), detail=2)


def faceted(material, length, r, at=(0, 0, 0), lean=0.0, turn=12.0, tip=0.3, sides=6):
    """A quartz point whose every facet has a tone of its own, so it still reads as cut stone at the size of a leaf."""
    bm, cols = bmesh.new(), []
    tones = (0.62, 1.12, 0.84, 0.5, 0.5, 0.74)
    deep, mid, pale = lin('#5A1FC4'), lin('#B07CFF'), lin('#F6ECFF')

    def P(k, zz, i):
        a = TAU * i / sides + math.radians(turn)
        return V(r * k * math.cos(a), r * k * math.sin(a), zz)

    def face(points, colors, tone):
        bm.faces.new([bm.verts.new(q) for q in points])
        cols.extend([(*(min(1.0, c * tone) for c in col[:3]), 1.0) for col in colors])

    cut = length * (1 - tip)
    for i in range(sides):
        tone = tones[(i - 3) % sides]
        face([P(0.7, 0, i), P(0.7, 0, i + 1), P(1, cut, i + 1), P(1, cut, i)], [deep, deep, mid, mid], tone)
        face([P(1, cut, i), P(1, cut, i + 1), V(0.12 * r, 0, length)], [mid, mid, pale], 0.5 + 0.75 * tone)
    obj = mesh_obj('quartz', bm, material, False, 0.0, 0)
    paint(obj.data, cols)
    return L.place(obj, at, (0, lean, 0))


def chameleon_crystal():
    """What grows on the branch at a Perfect: violet quartz, modelled at twice its size."""
    ice = vcol(rough=0.07, coat=1.0, emit=0.42)
    faceted(ice, 38, 7.0, at=(0, 0, -17))
    faceted(ice, 19, 4.8, at=(4.6, -4, -17), lean=30, turn=30)
    faceted(ice, 14, 4.2, at=(-4.4, -4, -17), lean=-34, turn=0)
    faceted(ice, 9.5, 3.9, at=(0.8, -7, -17.4), lean=9, turn=22, tip=0.42)


def chameleon_splat():
    """A thick drop of wet enamel in flight, its tail and two stragglers behind it, in greys; the export dyes it."""
    wet = vcol(rough=0.12, coat=1.0)
    bm, cols = bmesh.new(), []
    n, rings = 96, 14
    # each run: direction, how far it reaches, how narrow it is
    runs = ((180, 1.55, 0.27), (-150, 0.5, 0.2), (112, 0.14, 0.45), (0, 0.10, 0.9))

    def reach(a):
        return 8.4 * (1 + sum(k * math.exp(-((math.remainder(a - math.radians(d), TAU)) / w) ** 2) for d, k, w in runs))

    grid = []
    for j in range(1, rings + 1):
        u = j / rings
        row = []
        for i in range(n):
            a = TAU * i / n
            q = reach(a) * u
            row.append(bm.verts.new(V(q * math.cos(a) + 5, -3.6 * (1 - u ** 3.2), q * math.sin(a))))
            cols.append(lin('#8A8A8A' if u < 0.8 else '#4E4E4E'))
        grid.append(row)
    mid = bm.verts.new(V(5, -3.7, 0))
    cols.append(lin('#949494'))
    for i in range(n):
        k = (i + 1) % n
        bm.faces.new((mid, grid[0][i], grid[0][k]))
        for a, b in zip(grid, grid[1:]):
            bm.faces.new((a[i], b[i], b[k], a[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = mesh_obj('splat', bm, wet, True)
    paint(obj.data, cols)
    for x, y, r in ((-19.4, 2.6, 1.6), (-9.4, -10.4, 1.9)):
        ball(r, wet, at=(x, -1, y), scale=(1.25, 0.7, 1), detail=4)
        o = bpy.context.scene.collection.objects[-1]
        paint(o.data, [lin('#8A8A8A')] * len(o.data.vertices))
    # the window of the workshop, caught in the wet
    shine_ = glow('#FFFFFF', 1.4)
    ball(1.0, shine_, at=(4.0, -4.0, 4.2), scale=(3.0, 0.3, 1.1), rot=(0, -14, 0), detail=3)


# the splash ships in the colours the coat shows off, so nothing is dyed while the rock breaks
SPLATS = {'green': '#22C065', 'amber': '#FFA81C', 'blue': '#2F86F0', 'rose': '#E8407C', 'violet': '#9B4DE0'}


# ====================================================================== the catalogue
def put(name, at=(0, 0), k=1.0, rot=0.0, flip=False):
    """One part on the still. `at` is a design point for a loose part, a shift for the others."""
    return (name, at, k, rot, flip)


def ringed(name, n, rx, ry, cx, cy, front, k=1.0, start=0.0, fan=0.0, near=0.08, wide=0.0):
    """Copies of a loose part on the near or the far half of a tipped ring."""
    out = []
    for i in range(n):
        a = TAU * i / n + start
        if (math.sin(a) > 0) == front:
            out.append(put(name, (cx + rx * math.cos(a), cy + ry * math.sin(a)), k * (1 - wide + near * math.sin(a) + wide * math.cos(a) ** 2) * (1 if i % 2 == 0 else 0.7), -math.degrees(fan * math.cos(a))))
    return sorted(out, key=lambda q: q[1][1])


SKINS = {
    'chameleon': dict(
        parts=['haft', 'head', 'skin', 'trim', 'pupil', 'crystal', 'splat'], loose=('pupil', 'crystal', *SPLATS), bloom=0, dyed={'splat': SPLATS}, tint={'skin': ('#22C065', '#12A2C0')},
        still=[put('haft'), put('head'), put('skin'), put('trim'), put('pupil', (-29.4, -113.4)), put('pupil', (-36, -119.8), 0.85)]),
    'clocktower': dict(
        parts=['haft', 'head', 'lit', 'arch', 'chime', 'ringer', 'hand', 'numeral'], loose=('chime', 'ringer', 'hand', 'numeral'), bloom=0.2, bare=('lit',),
        still=[put('haft'), put('arch'), put('chime', (1, -124)), put('head'), put('ringer', (-21, -103)), put('ringer', (23, -103), flip=True), put('lit'),
               put('hand', DIAL_AT, 1.0), put('hand', DIAL_AT, 1.2, 60)]),
    'stormcrown': dict(
        parts=['haft', 'head', 'bandf', 'bandb', 'spike', 'jewel', 'diamond', 'puff', 'drop'], bloom=0.25,
        loose=('bandf', 'bandb', 'spike', 'jewel', 'diamond', 'puff', 'drop'),
        still=[put('puff', (50, -56), 0.72), put('puff', (-50, -60), 0.66), put('haft'), put('head'),
               put('puff', (-34, -48), 0.86), put('puff', (31, -45), 0.92, flip=True), put('bandb', (0, CROWN_Y)),
               *ringed('spike', 8, CROWN_RX, CROWN_RY, 0, CROWN_Y, False, k=0.84, near=0.16, wide=0.2, fan=CROWN_FAN),
               *ringed('spike', 8, CROWN_RX, CROWN_RY, 0, CROWN_Y, True, k=0.84, near=0.16, wide=0.2, fan=CROWN_FAN), put('bandf', (0, CROWN_Y)),
               *[put('jewel', (s * 27, CROWN_Y + 16.0), 0.95) for s in (-1, 1)], put('jewel', (0, CROWN_Y + 18.2)),
               *[put('diamond', (s * 14, CROWN_Y + 17.6)) for s in (-1, 1)], *[put('diamond', (s * 39.6, CROWN_Y + 13.4), 0.9) for s in (-1, 1)]]),
    'sunchariot': dict(
        parts=['haft', 'head', 'wheel', 'corona', 'horse', 'mane', 'ember'], loose=('wheel', 'corona', 'ember'), bloom=0.2,
        still=[put('haft'), put('corona', WHEEL_AT), put('horse'), put('horse', flip=True), put('mane'), put('mane', flip=True), put('head'),
               put('wheel', WHEEL_AT)]),
}


def raw(skin, part, px):
    return os.path.join(SCRATCH, 'raw', str(px), f'{skin}_{part}.png')


def render_part(skin, part, px, samples):
    sc = scene(samples)
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.04
    globals()[f'{skin}_{part}']()
    sc.render.resolution_x = sc.render.resolution_y = px
    path = raw(skin, part, px)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def finished(skin, part, px):
    img = Image.open(raw(skin, part, px)).convert('RGBA')
    spec = SKINS[skin]
    if part in spec.get('bare', ()):
        return img
    return keylined(img, spec.get('bloom', 0)) if px > 500 else img


def tinted(img, colors):
    """What the game does to a grey part: one tint melting into the other from head to tail in the
    mid-tones, highlights stay white (canvas 'overlay')."""
    a, b = (overlaid(img, c) for c in colors)
    x0, _, x1, _ = img.getbbox()
    ramp_ = Image.new('L', (img.width, 1))
    ramp_.putdata([round(255 * min(1, max(0, (x - x0) / (x1 - x0)))) for x in range(img.width)])
    return Image.composite(b, a, ramp_.resize(img.size))


def overlaid(img, color):
    rgb = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    bands = img.convert('RGB').split()
    out = [b.point([round(255 * (2 * v / 255 * t if v < 128 else 1 - 2 * (1 - v / 255) * (1 - t))) for v in range(256)])
           for b, t in zip(bands, rgb)]
    return Image.merge('RGBA', (*out, img.getchannel('A')))


def composed(skin, px):
    """The whole skin at rest, from its parts."""
    spec = SKINS[skin]
    k = px / SPAN
    out = Image.new('RGBA', (px, px))
    mid = px / 2
    for name, (x, y), s, rot, flip in spec['still']:
        img = finished(skin, name, px)
        if name in spec.get('tint', {}):
            img = tinted(img, spec['tint'][name])
        if flip:
            img = img.transpose(Image.FLIP_LEFT_RIGHT)
        if name in spec.get('loose', ()):
            if s != 1:
                n = round(px * s)
                small = img.resize((n, n), Image.LANCZOS)
                img = Image.new('RGBA', (px, px))
                img.paste(small, ((px - n) // 2, (px - n) // 2))
            if rot:
                img = img.rotate(rot, Image.BICUBIC, center=(mid, mid))
            shift = (round(x * k), round((y - CY) * k))
        else:
            shift = (round(x * k), round(y * k))
        layer = Image.new('RGBA', (px, px))
        layer.paste(img, shift)
        out.alpha_composite(layer)
    return out


def look(path, names, px):
    """Each skin large, at 230 and 60 pixels, in grey and as a black shape, on wood."""
    w = max(px, 416)
    sheet_ = Image.new('RGB', ((w + 250) * len(names), w), (122, 74, 40))
    for i, n in enumerate(names):
        img = composed(n, px)
        x = i * (w + 250)
        big = img.resize((w, w), Image.LANCZOS)
        sheet_.paste(big, (x, 0), big)
        s = img.crop(img.getbbox())
        y = 6
        for size, how in ((200, 'c'), (90, 'g'), (60, 'c'), (60, 'b')):
            t = s.copy()
            t.thumbnail((size, size), Image.LANCZOS)
            a = t.getchannel('A')
            if how == 'g':
                t = t.convert('L').convert('RGBA')
            if how == 'b':
                t = Image.new('RGBA', t.size, (12, 8, 6))
            sheet_.paste(t.convert('RGB'), (x + w + 20, y), a)
            y += size + 2
        lum = img.convert('L').point(lambda v: 255 if v > 245 else 0)
        solid = sum(img.getchannel('A').histogram()[128:]) or 1
        lit = Image.new('L', img.size)
        lit.paste(lum, (0, 0), img.getchannel('A'))
        ImageDraw.Draw(sheet_).text((x + 4, 4), f'{n}  {100 * sum(lit.histogram()[200:]) / solid:.1f}% over 245', fill='white')
    sheet_.save(path)


def main():
    args, names, px, samples, out, ship = sys.argv[1:], [], 256, 8, os.path.join(SCRATCH, 'look.png'), False
    while args:
        a = args.pop(0)
        if a == '--px':
            px = int(args.pop(0))
        elif a == '--samples':
            samples = int(args.pop(0))
        elif a == '--sheet':
            out = args.pop(0)
        elif a == '--export':
            ship = True
        else:
            names.append(a)
    os.makedirs(SCRATCH, exist_ok=True)
    skins_ = []
    for n in names:
        skin, _, only = n.partition(':')
        skins_.append(skin)
        if only == 'none':
            continue
        for part in only.split(',') if only else SKINS[skin]['parts']:
            if not hasattr(sys.modules[__name__], f'{skin}_{part}'):
                raise SystemExit(f'no such part: {skin} {part}')
            render_part(skin, part, px, samples)
    if ship:
        for skin in skins_:
            spec = SKINS[skin]
            ready_ = {p: finished(skin, p, px) for p in spec['parts']}
            for grey, dyes in spec.get('dyed', {}).items():
                plain = ready_.pop(grey)
                ready_.update({name: overlaid(plain, color) for name, color in dyes.items()})
            K.export(skin, ready_, still=composed(skin, px), loose=spec.get('loose', ()),
                     quality=spec.get('quality', 80), face=spec.get('face'), part_px=spec.get('part_px'))
    look(out, skins_, px)


if __name__ == '__main__':
    main()
