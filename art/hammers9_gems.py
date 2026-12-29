"""The nine gem hammers of version 9. Their mechanisms are those of art/hammers_special.py; the metals, stones, hides, engraving
and what makes each its own person are from here. Used by art/hammers9.py, which renders them.
"""
import math

import bpy
from mathutils import Matrix

import rig
import hammers_lib as L
import hammers9_lib as N
import hammers_special as S
from hammers import along_x, bar, collar, grow, haft
from hammers9_lib import Etch, FACING, etched, stone, worked, wrap
from hammers_lib import U, V, ball, box, crystal, cyl, extrude, lathe, torus, tube

H = None            # art/hammers9.py, handed in by adopt()
_gem = rig.gem
THREAD = ['#C9A877', '#F6E4BE', '#FFF4DA']


def _known(name, color, glow=0.12):
    """rig.gem that remembers its colour, so that a setting can cut the stone from real glass."""
    m = _gem(name, color, glow)
    m['hex'] = color
    return m


def _set(rx, rz, mat, bezel, at, rot=(0, 0, 0), sides=10, claws=4):
    """hammers_lib.set_gem with a stone of glass over a lit foil, lifted clear of what it is set on."""
    color = mat.get('hex')
    if not color:
        g = L.set_gem(rx, rz, mat, bezel, at, rot, sides, claws)
        MADE.append(('set_gem', (rx,), dict(at=at), g))
        return g
    g = stone(rx, rz, color, bezel, at=(0, 0, 0), sides=min(sides, 8), claws=claws, power=1.8)
    for o in g.children:
        o.location.y -= min(rx, rz) * 0.30 * U
    MADE.append(('set_gem', (rx,), dict(at=at), g))
    return L.place(g, at, rot)


def _wound(z0, z1, r0, r1, pitch, mat, lap=1.1, sides=72):
    return wrap(z0, z1, r0, r1, pitch, mat, worked(*THREAD, rough=0.6, coat=0, wear=0, dirt=0.5))


def _face(x, r, mat, shine, points=0):
    H.face_plate(x - 0.2, r, mat, lambda e, m, q: e.rosace(m, m, q, points or 8), None, None, 0.9, 2.4)
    torus(r, 1.2, shine, at=(x - 0.6, 0, 0), rot=(0, 90, 0))


def adopt(main):
    """Give the workshop of version 8 the materials of version 9."""
    global H
    H = main
    rig.gem = _known
    L.worked = N.worked
    L.binding = _wound
    S.set_gem, S.struck_face, S.seam = _set, _face, lambda *a, **k: None
    S.gold, S.brass, S.silver, S.white_gold, S.black_iron = main.gold, main.brass, main.silver, main.white_gold, main.black_iron
    S.hide = main.hide
    _record()



# ---------------------------------------------------------------- taking a mechanism apart
MADE = []
FLAMES = []


def _record():
    """Remember what every shape of hammers_special was asked for, so that single parts can be found again."""
    for name in ('ball', 'box', 'bar', 'cyl', 'extrude', 'lathe', 'torus', 'tube', 'rings', 'plate'):
        make = getattr(S, name)

        def made(*a, _make=make, _name=name, **k):
            o = _make(*a, **k)
            MADE.append((_name, a, k, o))
            return o
        setattr(S, name, made)
    carve = L.carve

    def cut(obj, cutters):
        o = carve(obj, cutters)
        MADE.append(('carve', (), {}, o))
        return o
    L.carve = cut
    turned = L.smooth_lathe

    def smooth(points, *a, **k):
        o = turned(points, *a, **k)
        if k.get('sides') == 24:
            FLAMES.append(o)
        return o
    L.smooth_lathe = smooth


def find(name, test=lambda a, k: True):
    return [o for n, a, k, o in MADE if n == name and test(a, k)]


def paint(objs, mat):
    for o in objs:
        o.data.materials.clear()
        o.data.materials.append(mat)
        if o.type == 'MESH':
            for p in o.data.polygons:
                p.material_index = 0


def drop(objs):
    for o in objs:
        for q in (o, *o.children):
            q.hide_render = True
        o.scale = (0.001,) * 3


def built(name):
    MADE.clear()
    FLAMES.clear()
    S.HAMMERS[name]()


def inlay(w, h, draw, mat, line, field=None, depth=0.5, axes=('x', 'z'), soot='#140805', shade=0.9):
    """A flat drawing of w by h units let into a material."""
    e = Etch(w, h)
    draw(e, w / 2, h / 2)
    return etched(mat, e, ('plane', *axes, w, h), line, field, depth, shade, soot)


GOLD = ('#E89A1E', '#FFD868', 0.92, 0.2)
SILVER = ('#C8D6E8', '#FFFFFF', 0.9, 0.2)


# ---------------------------------------------------------------- magnet: lightning caught between two poles
def magnet():
    built('magnet')
    drop([o for i, o in enumerate(find('cyl', lambda a, k: k.get('sides') == 5)) if i % 4])   # a thinner fur
    enamel = worked('#0A2A7A', '#1650C8', '#3C84F4', edge='#A8D0FF', metal=0.35, rough=0.16, coat=1.0, strength=0, wear=0.4, dirt=0.4, soot='#04103A')

    def bow(e, cx, cz):
        for r, w in ((13.0, 0.8), (22.8, 1.0)):
            e.line([(cx - 17, cz + r), (cx + 12, cz + r)] + [(cx + 12 + r * 1.06 * math.sin(t), cz + r * math.cos(t)) for t in [math.pi * i / 40 for i in range(41)]]
                   + [(cx - 17, cz - r)], w)
        n = 13    # sparks between the lines, thrown from pole to pole
        for i in range(n):
            t = math.pi * (i + 0.5) / n
            c, s = math.sin(t), math.cos(t)
            for r, k in ((15.5, 1.0), (20.6, 1.2)):
                e.dot(cx + 12 + r * 1.06 * c, cz + r * s, 0.7 * k)
        for s in (-1, 1):
            for x in (-14, -8.5, -3, 2.5, 8):
                for r in (15.5, 20.6):
                    e.dot(cx + x, cz + s * r, 0.8)
    outer, inner = [(-17, 24.4), (12, 24.4)], [(-17, 11.4), (12, 11.4)]
    for i in range(1, 33):
        a = math.pi / 2 - math.pi * i / 32
        outer.append((12 + 26 * math.cos(a), 24.4 * math.sin(a)))
        inner.append((12 + 13 * math.cos(a), 11.4 * math.sin(a)))
    outer.append((-17, -24.4)), inner.append((-17, -11.4))
    extrude(outer + inner[::-1], 23.6, inlay(90, 60, bow, enamel, GOLD, None, 0.6), bevel=0.8)
    pa, au = H.pale(), H.gold()
    # a bolt of gold on either pole, a ruby on every jaw
    bolt = [(-3.6, 5.8), (1.8, 5.8), (0.2, 1.3), (3.6, 1.3), (-2.4, -6.4), (-0.6, -0.9), (-3.8, -0.9)]
    for s in (-1, 1):
        for y in (-1, 1):
            extrude(bolt, 1.6, pa, at=(-31.4, y * 12.2, s * 17.8), bevel=0.35)
            stone(3.2, 3.6, '#FF2030', pa, at=(-20.5, y * 15.4, s * 17.8), rot=(0, 0, 0 if y < 0 else 180), claws=4, power=1.4)
    # the charge itself
    hot, blue = L.ember_glow('#FFFFFF', '#6FD8FF', 1.6), L.ember_glow('#C8F2FF', '#1E9CFF', 1.5)
    rnd = L.seeded(9)
    arcs = []
    for i in range(5):
        x, y = -40 + i * 3.6, (-7, 5, -9, 2, -4)[i]
        pts = [(x + rnd.uniform(-2.6, 2.6) * (0 < j < 6), y + rnd.uniform(-1.6, 1.6), 9.6 - 19.2 * j / 6) for j in range(7)]
        arcs.append(tube(pts, 0.95 if i % 2 else 1.3, hot if i % 2 == 0 else blue, smooth=False))
    S.MOVES.append(lambda f: [setattr(o, 'scale', (1, 1 if (f + i) % 3 else -1, 1 if (f + i) % 2 else -1)) for i, o in enumerate(arcs)])
    # the dial: mother of pearl with a rose of the winds
    pearl = rig.material('pearl', '#FFF6E8', rough=0.25, coat=1.0)

    def dial(e, m, q):
        for i in range(8):
            a, r = math.pi / 4 * i, 8.0 if i % 2 == 0 else 5.0
            e.poly([(m + r * math.cos(a), m + r * math.sin(a)), (m + 2 * math.cos(a + 0.6), m + 2 * math.sin(a + 0.6)), (m, m)])
        e.ring(m, m, 9.8, 0.6)
        for i in range(24):
            e.dot(m + 8.8 * math.cos(math.tau * i / 24), m + 8.8 * math.sin(math.tau * i / 24), 0.36)
    drop(find('box', lambda a, k: a[1] == 0.6))
    paint(find('cyl', lambda a, k: a[0] == 11.0), inlay(24, 24, dial, pearl, ('#1A50B8', '#3C8CF0', 0.3, 0.25), None, 0.2, ('x', 'y')))


# ---------------------------------------------------------------- guard: a shield that shines
def guard():
    built('guard')
    ag, au, pa = H.silver(), H.gold(), H.pale()
    green = worked('#00502C', '#0A9C58', '#2CE08C', edge='#B0FFD8', metal=0.4, rough=0.14, coat=1.0, strength=0, wear=0, dirt=0.4, soot='#01201A')

    def field(e, cx, cz):
        # rays from the boss, a scroll in every quarter
        for i in range(48):
            a = math.tau * (i + 0.5) / 48
            e.line([(cx + 12 * math.cos(a), cz + 7 + 12 * math.sin(a)), (cx + 40 * math.cos(a), cz + 7 + 40 * math.sin(a))], 0.35, 120, 0.8)
        for s in (-1, 1):
            e.spiral(cx + s * 10.6, cz + 20.4, 4.6, math.pi / 2 * (1 + s), 1.25, s, 1.5, 0.9, 3, 1.4)
            e.spiral(cx + s * 9.2, cz - 5.4, 5.0, math.pi / 2 * (1 + s), 1.25, -s, 1.5, 0.9, 3, 1.4)
            e.leaf(cx + s * 3.2, cz - 11, -math.pi / 2, 9, 3.2)
    mat = inlay(60, 80, field, green, GOLD, None, 0.7, soot='#02180E')
    deep = [o for n, a, k, o in MADE if n == 'plate' and a[1] in (1.4, 3.0)]
    paint(deep, mat)

    def knots(e, m, q):
        e.braid(0, 2 * m, q - 3.4, q + 3.4, 5, 1.7)
        for y in (q - 5.4, q + 5.4):
            e.line([(0, y), (2 * m, y)], 0.9)
    band = lambda axes: inlay(39, 13, knots, ag, GOLD, ('#3A4A66', '#5C7090', 0.85, 0.4), 0.6, axes)
    for x in (-39.4, 37.6):
        w = 7.4 if x < 0 else 4.4
        h = 33 if x < 0 else 30
        for y in (-1, 1):
            o = box(h, 1.6, w, band(('x', 'z')), at=(x, y * (19.6 if x < 0 else 18.1), 0), rot=(0, 90, 0), bevel=0.5)
        box(h, 1.6, w, band(('x', 'z')), at=(x, 0, 19.6 if x < 0 else 18.1), rot=(90, 0, 90), bevel=0.5)
    # studs of emerald down the block, a small crown of lilies on the rim of the shield
    for y in (-1, 1):
        t = 0 if y < 0 else 180
        for i in (-1, 0, 1):
            x, q = i * 9.0, 31.4 - abs(i) * 3.4
            ball(2.9 - abs(i) * 0.4, pa, at=(x, y * 27.6, q + 1.4), detail=4)
        stone(4.0, 4.4, '#18F090', pa, at=(0, y * 29.4, 31.6), rot=(0, 0, t), claws=4, power=1.4)


# ---------------------------------------------------------------- fever: a furnace with a fire opal
def fever():
    built('fever')
    iron, pa = H.black_iron(), H.pale()
    cop = worked('#A8441A', '#E87C3C', '#FFB070', edge='#FFE6C4', metal=0.9, rough=0.22, strength=0, dirt=0.8, soot='#3A0E04')
    e = Etch(60, 24.4 * math.tau, True)
    h = e.h
    for x in (30 - 23, 30 + 14.6):
        e.line([(x, 0), (x, h)], 1.0)
    for k in range(5):     # tongues of copper lick over the pot
        y = h * (0.74 + (k - 1) / 5)
        if k == 0:
            continue
        for s, x0 in ((1, 9), (-1, 43)):
            for d, ln in ((0, 15), (8.4, 11), (-8.4, 11)):
                e.leaf(x0, y + d, 0 if s > 0 else math.pi, ln, 7, True, 0.5 * s)
            e.spiral(x0 + s * 16, y + 13, 4.4, 0, 1.2, s, 1.5, 0.9, 2, 1.3)
    # scarlet stove enamel, and a chamber whose walls glow with the heat
    scarlet = worked('#8E0A08', '#E0200E', '#FF4A22', edge='#FFC08A', metal=0.15, rough=0.16, coat=1.0, strength=0.03, dirt=0.6, soot='#3A0204')
    paint(find('carve'), etched(scarlet, e, ('drum', 60), ('#FFB040', '#FFE6A0', 0.95, 0.2), None, 0.7, 0.9, '#3A0204'))
    for o in H.bpy.data.objects:
        if o.type == 'MESH' and any(k.material and k.material.name.startswith('dark') for k in o.material_slots):
            paint([o], L.ember_glow('#8E1604', '#3A0402', 1.0))
    # the fire: tongues that curl, white at the coals and red at their tips
    drop(FLAMES)
    m = rig.material('fire', '#000000', rough=1.0)
    n, l, p = L._nodes(m)
    sep = n.new('ShaderNodeSeparateXYZ')
    l.new(L._coords(n, l, (1, 1, 1)), sep.inputs[0])
    up = N._math(n, l, 'MULTIPLY_ADD', sep.outputs[2], 1 / (24 * U), 0.0)
    l.new(L._ramp(n, l, up, (0.0, '#FFFBD0'), (0.95, '#FF3A06'), (0.30, '#FFE040'), (0.62, '#FF9410')), p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = 1.35
    S.MOVES[:] = [mv for mv in S.MOVES if mv.__name__ != 'lick']
    for i, (x, high, wide, sway, y) in enumerate(((-13, 15, 3.0, -2.6, -19.6), (-8.4, 23, 3.8, 3.0, -18.6), (-2.6, 28, 4.6, -3.4, -18.0), (3.6, 22, 3.8, 3.4, -18.8), (8.2, 14, 2.8, 2.0, -19.8),
                                                  (-5.4, 11, 2.7, -1.8, -21.4), (1.0, 12, 2.9, 2.0, -21.4))):
        o = tube([(0, 0, 0), (-0.35 * sway, 0, high * 0.25), (0.15 * sway, 0, high * 0.55), (1.0 * sway, 0, high * 0.8), (0.5 * sway, 0, high)], wide, m,
                 radii=[0.75, 1.0, 0.62, 0.26, 0.02], res=8)
        o.location = V(x, y, -11.5)

        def flicker(f, o=o, i=i):
            k = math.tau * f / 16
            o.scale = (1, 0.35, 0.92 + 0.12 * math.sin(2 * k + i * 2.1) + 0.05 * math.sin(5 * k + i))
            o.rotation_euler = (0, math.radians(6 * math.sin(2 * k + i * 1.7)), 0)
        S.MOVES.append(flicker)
    # a wreath of flames in copper round the window, fire opals between
    for i in range(16):
        a = math.tau * i / 16
        c, s = math.cos(a), math.sin(a)
        y = -22.2 + 3.4 * abs(s) ** 2.2
        if i % 4 == 2:
            stone(2.3, 2.3, '#FF7A10', pa, at=(-3 + 20.4 * c, y - 2.4, 19.6 * s), claws=0, sides=6, power=1.6)
        else:
            tube([(-3 + 17.6 * c, y - 1.2, 16.4 * s), (-3 + 20.4 * c - 1.2 * s, y - 1.0, 19.4 * s + 1.2 * c), (-3 + 23.6 * c + 0.8 * s, y + 0.8, 22.4 * s - 0.8 * c)], 2.2, cop, radii=[1.3, 1.0, 0.1], res=5)
    for o in find('bar', lambda a, k: a[0] == -37.4):
        fire = Etch(60, 90)
        paint([o], iron)
    for i in range(8):
        a = math.tau * (i + 0.5) / 8
        g = stone(2.5, 2.5, '#FF7A10', pa, at=(0, 0, 0), sides=6, claws=0, power=1.6)
        g.matrix_world = Matrix.Translation(V(-37.4, 23.8 * math.cos(a), 23.8 * math.sin(a))) @ Matrix.Rotation(a + math.pi, 4, 'X')


# ---------------------------------------------------------------- prism: light, taken apart
def prism():
    built('prism')
    au, pa = H.gold(), H.pale()
    # one seamless fan instead of six flat bands
    drop([o for n, a, k, o in MADE if n == 'extrude' and k.get('at') == (-14.5, 0, 3.0)])
    drop(find('ball', lambda a, k: a[0] == 1.5 and k.get('scale') == (2.2, 0.4, 0.62)))
    S.MOVES.clear()
    m = rig.material('spectrum', '#000000', rough=1.0)
    n, l, p = L._nodes(m)
    sep = n.new('ShaderNodeSeparateXYZ')
    l.new(L._coords(n, l, (1, 1, 1)), sep.inputs[0])
    ang = N._math(n, l, 'ARCTAN2', sep.outputs[2], sep.outputs[0])
    lo, hi = math.radians(-46), math.radians(34)
    k = N._math(n, l, 'MULTIPLY_ADD', ang, 1 / (hi - lo), -lo / (hi - lo))
    ramp = n.new('ShaderNodeValToRGB')
    el = ramp.color_ramp.elements
    stops = [(0.0, '#7A2CFF'), (0.18, '#2E4CFF'), (0.35, '#12B4FF'), (0.52, '#1EE67A'), (0.68, '#FFE630'), (0.84, '#FF8A1A'), (1.0, '#FF2848')]
    el[0].position, el[0].color = 0.0, rig.linear(stops[0][1])
    el[1].position, el[1].color = 1.0, rig.linear(stops[-1][1])
    for q, c in stops[1:-1]:
        el.new(q).color = rig.linear(c)
    l.new(k, ramp.inputs['Fac'])
    ray = n.new('ShaderNodeTexNoise')      # finer rays, and a ripple that runs outward
    ray.noise_dimensions = '2D'
    ray.inputs['Scale'].default_value = 1.0
    far = N._math(n, l, 'SQRT', N._math(n, l, 'ADD', N._math(n, l, 'POWER', sep.outputs[0], 2.0), N._math(n, l, 'POWER', sep.outputs[2], 2.0)))
    shift = n.new('ShaderNodeMath')
    shift.operation = 'ADD'
    l.new(N._math(n, l, 'MULTIPLY', far, 1.6), shift.inputs[0])
    join = n.new('ShaderNodeCombineXYZ')
    l.new(N._math(n, l, 'MULTIPLY', ang, 34.0), join.inputs[0])
    l.new(shift.outputs[0], join.inputs[1])
    l.new(join.outputs[0], ray.inputs['Vector'])
    S.MOVES.append(lambda f: setattr(shift.inputs[1], 'default_value', -f * 0.16))
    white = L._ramp(n, l, ray.outputs['Fac'], (0.50, 0.0), (0.78, 0.6))
    l.new(L._mix(n, l, ramp.outputs[0], '#FFFFFF', white), p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = 1.05
    x0, z0 = -14.5, 3.0
    fan = extrude([(0, 0.8), (22.9, 15.4), (45.0, -21.5), (21.0, -21.7), (0, -0.8)], 6, m, at=(x0, 0, z0), bevel=0)
    # keep it inside the glass: the upper edge runs along the right side
    fan.scale = (0.97, 1, 0.97)
    ball(3.4, S.unlit('#FFFFFF', 1.3), at=(x0, 0, z0), detail=4)
    # the frame: engraved gold, a cut stone at every corner of the front
    top, left, right = (1, 32.5), (-30, -21), (33, -21)
    for y in (-1, 1):
        for (a, b) in ((top, left), (left, right), (right, top)):
            dx, dz = b[0] - a[0], b[1] - a[1]
            ln = math.hypot(dx, dz)
            e = Etch(ln, 5)
            e.rope(4, ln - 4, 1.2, 3.8, 3.4, 1.1)
            box(ln, 2.4, 4.6, etched(au, e, ('plane', 'x', 'z', ln, 5), None, None, -0.5, soot='#4A1E04'), at=((a[0] + b[0]) / 2, y * 17.6, (a[1] + b[1]) / 2),
                rot=(0, -math.degrees(math.atan2(dz, dx)), 0), bevel=0.8)
        for (x, q), col in zip((top, left, right), ('#FF3C5C', '#3C7CFF', '#28E88A')):
            stone(3.6, 3.6, col, pa, at=(x, y * 20.6, q), rot=(0, 0, 0 if y < 0 else 180), claws=4, power=3.0)
    # stars of gold let into the walnut
    for x, r in ((-39, 22.0), (33, 11.9)):
        for i in range(10):
            a = math.tau * i / 10
            ball(1.5 if r > 15 else 1.1, pa, at=(x, r * math.cos(a), r * math.sin(a)), detail=3)


# ---------------------------------------------------------------- lucky: clovers without end
def lucky():
    built('lucky')
    au, pa = H.gold(), H.pale()
    e = Etch(44, 21.2 * math.tau, True)
    h = e.h
    for x in (22 - 17, 22 + 17):
        e.beads(x, 0, x, h, 2.6, 0.7)
    for k in range(10):
        y = h * (0.5 + k / 10)
        if k in (0, 1, 9, 5, 4, 6):
            for s in (-1, 1):      # beside the windows there is room for a stem
                e.leaf(22 + s * 14.6, y, math.pi / 2, 6, 2.6)
            continue
        cx, cy = 22, y
        for i in range(4):
            a = math.pi / 4 + math.pi / 2 * i
            for w in (-0.36, 0.36):
                e.dot(cx + 4.4 * math.cos(a + w), cy + 4.4 * math.sin(a + w), 2.1)
            e.line([(cx + 1.5 * math.cos(a), cy + 1.5 * math.sin(a)), (cx + 4.6 * math.cos(a), cy + 4.6 * math.sin(a))], 0.7, 0)
        for s in (-1, 1):
            e.leaf(cx + s * 9.0, cy - 5, math.pi / 2 - s * 0.2, 9, 3.4)
    paint(find('carve'), etched(au, e, ('drum', 44), ('#FFD868', '#FFF0B4', 0.92, 0.18), ('#0A7A40', '#1CB864', 0.35, 0.2), 0.9, 0.9, '#02301A'))
    # jade with light in it
    jade = worked('#0A8A48', '#22C872', '#7CF4AC', edge='#E0FFEC', rough=0.14, coat=1.0, strength=0, wear=0.7, dirt=0.55, soot='#04402A', scale=0.7)
    p = jade.node_tree.nodes['Principled BSDF']
    p.inputs['Emission Color'].default_value, p.inputs['Emission Strength'].default_value = rig.linear('#18C868'), 0.12
    big = [o for n, a, k, o in MADE if n == 'rings' and len(a[0]) == 2 and a[0][0][0][0] in (-44.5, 33.6)]
    paint(big, jade)
    for i in range(4):    # dew on the leaves
        a = math.pi / 4 + math.pi / 2 * i
        ball(1.7, rig.material('dew', '#F4FFFA', rough=0.02, coat=1.0, metal=0.2, emit='#BFFFE0', emit_strength=0.25), at=(-45.2, 18.6 * math.cos(a + 0.24), 18.6 * math.sin(a + 0.24)), detail=4)
    for y in (-1, 1):
        for x in (-12, 12):
            stone(2.6, 2.6, '#18F090', pa, at=(x, y * 24.4, 12.5), rot=(0, 0, 0 if y < 0 else 180), sides=6, claws=0, power=1.5)


# ---------------------------------------------------------------- cosmic: a sky one can hold
def cosmic():
    built('cosmic')
    au, pa = H.gold(), H.pale()
    m = rig.material('sky', '#0C1C58', rough=0.10, coat=1.0, metal=0.1)
    n, l, p = L._nodes(m)
    swirl = n.new('ShaderNodeTexNoise')
    swirl.inputs['Scale'].default_value, swirl.inputs['Detail'].default_value = 2.1, 8.0
    swirl.inputs['Distortion'].default_value = 1.1
    l.new(L._coords(n, l, (1, 1, 1.5)), swirl.inputs['Vector'])
    hue = n.new('ShaderNodeTexNoise')
    hue.inputs['Scale'].default_value = 1.3
    l.new(L._coords(n, l, (1, 1, 1)), hue.inputs['Vector'])
    cloud = L._ramp(n, l, hue.outputs['Fac'], (0.36, '#1E7CFF'), (0.64, '#E83CC8'), (0.5, '#7A48FF'))
    # the milky way runs round the globe at a slant
    sep = n.new('ShaderNodeSeparateXYZ')
    l.new(L._coords(n, l, (1 / (22.5 * U),) * 3), sep.inputs[0])
    off = N._math(n, l, 'ABSOLUTE', N._math(n, l, 'ADD', N._math(n, l, 'MULTIPLY', sep.outputs[2], 0.86), N._math(n, l, 'MULTIPLY', sep.outputs[0], -0.5)))
    way = L._ramp(n, l, off, (0.0, 1.0), (0.55, 0.25))
    k = L._mix(n, l, L._ramp(n, l, swirl.outputs['Fac'], (0.42, 0.0), (0.72, 1.0)), way, 1.0, 'MULTIPLY')
    dust = n.new('ShaderNodeTexVoronoi')
    dust.inputs['Scale'].default_value = 15.0
    l.new(L._coords(n, l, (1, 1, 1)), dust.inputs['Vector'])
    star = L._ramp(n, l, dust.outputs['Distance'], (0.06, 1.0), (0.13, 0.0))
    sky = L._mix(n, l, '#04103C', cloud, k)
    l.new(L._mix(n, l, sky, '#FFFFFF', star), p.inputs['Emission Color'])
    l.new(L._mix(n, l, '#0A1A5C', cloud, k), p.inputs['Base Color'])
    p.inputs['Emission Strength'].default_value = 0.62
    paint(find('ball', lambda a, k: a[0] == 22.5), m)
    # engraved bow, a heavier face of enamel and stars
    face = H.guilloche('#0A1450', '#1C3CB0', '#5C8CFF', ('plane', 'y', 'x', 38, 38), 30, 5)

    def stars(e, m0, r):
        e.ring(m0, m0, r * 0.93, 1.1)
        for i in range(16):
            a = math.tau * i / 16
            q = r * (0.80 if i % 2 == 0 else 0.5)
            e.poly([(m0 + q * math.cos(a), m0 + q * math.sin(a)), (m0 + r * 0.24 * math.cos(a + 0.196), m0 + r * 0.24 * math.sin(a + 0.196)), (m0, m0), (m0 + r * 0.24 * math.cos(a - 0.196), m0 + r * 0.24 * math.sin(a - 0.196))])
            if i % 2:
                e.dot(m0 + r * 0.74 * math.cos(a), m0 + r * 0.74 * math.sin(a), 0.8)
    H.face_plate(-48.4, 18.4, face, stars, GOLD, None, 0.8, 2.4, soot='#040A30')
    torus(18.6, 1.3, pa, at=(-48.6, 0, 0), rot=(0, 90, 0))
    stone(3.4, 3.4, '#7CD8FF', pa, at=(-51.2, 0, 0), rot=(0, 0, -90), claws=0, power=1.5)
    H.chased([(6.4, 22.6), (7.4, 24), (5.2, 25.6)], au, lambda e, w, h: None)
    lathe([(7.0, 21.6), (8.0, 23.4), (6.0, 25.4), (6.4, 27)], au, bevel=0.4)
    crystal(9.5, 3.8, _gem('sky', '#4CB0FF', 0.45), at=(0, 0, 28), tip=0.7)


# ---------------------------------------------------------------- drill: diamonds on every edge
def drill():
    built('drill')
    au, pa = H.gold(), H.pale()

    def lines(e, cx, cz):
        for r in (17.4, 15.6):
            e.line([(cx + a * (r - 4.6), cz + b * r * 0.80) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 1.0 if r > 16 else 0.5, closed=True)
        for a in (-1, 1):
            for b in (-1, 1):
                e.spiral(cx + a * 9.4, cz + b * 9.4, 2.7, 0, 1.0, a * b, 1.1, 0.8, 0, 0.9)
    red = worked('#8C1408', '#E03A14', '#FF6A2A', edge='#FFC89C', metal=0.3, rough=0.16, coat=1.0, strength=0, wear=0.8, dirt=0.6, soot='#2A0604')
    gear = [o for n, a, k, o in MADE if n == 'box' and a[0] == 28]
    paint(gear, inlay(60, 60, lines, red, GOLD, None, 0.5, soot='#2A0604'))
    for o in find('ball', lambda a, k: a[0] == 4.6):
        paint([o], red)
    # diamonds along the lips of the bit
    ice = rig.gem('ice', '#BFEFFF', glow=0.55)
    studs = []
    for c in range(3):
        for j in range(8):
            t = 0.05 + j * 0.115
            a = (0.86 + c - t * 3.3) / 3 * math.tau
            r = (20.5 * (1 - t) ** 0.82 + 0.5) * 1.10 + 0.5
            o = L.jewel(2.7 - 1.5 * t, 2.7 - 1.5 * t, ice, sides=6, height=0.8)
            o.matrix_world = Matrix.Translation(V(-17 - 32.5 * t, r * math.cos(a), r * math.sin(a))) @ Matrix.Rotation(a + math.pi, 4, 'X')
            studs.append(o)
    bpy.context.view_layer.update()
    S.spin(L.group(studs), 'X', 120 / 16)
    # the chuck: a ring of chevrons
    H.chased([(20, -18), (22.6, -17.4), (23.2, -15.6), (23.0, -13), (21, -12.4)], au,
             lambda e, w, h: [e.line([(w / 2 - 17, h * i / 26), (w / 2 - 15, h * (i + 0.5) / 26), (w / 2 - 13, h * i / 26)], 1.0) for i in range(26)], None, None, -0.6)


# ---------------------------------------------------------------- ember: the claw that holds the mountain's heart
def ember():
    built('ember')
    claw = worked('#4A1E0C', '#A85A28', '#E09048', edge='#FFE8B4', metal=0.9, rough=0.26, coat=0.3, strength=0.05, relief='fine', wear=0.95, dirt=0.8, soot='#1A0602')
    paint(find('tube', lambda a, k: a[1] in (4.6, 4.4)), claw)
    paint(find('ball', lambda a, k: a[0] == 2.2), H.pale())
    # basalt glass between the cracks, and more fire in them
    for o in bpy.context.scene.collection.objects:
        if o.name.startswith('rock') and o.type == 'MESH':
            p = o.data.materials[0].node_tree.nodes['Principled BSDF']
            p.inputs['Roughness'].default_value = 0.30
            p.inputs['Coat Weight'].default_value = 0.7
            p.inputs['Emission Strength'].default_value = 2.6
    iron = worked('#3A1A0E', '#7A4022', '#A8602E', edge='#FFD8A0', metal=0.9, rough=0.32, coat=0.2, strength=0, wear=0.9, dirt=0.8, soot='#140402')

    def sun(e, m, r):
        e.ring(m, m, r * 0.93, 1.1)
        e.ring(m, m, r * 0.40, 1.3)
        for i in range(12):
            a = math.tau * i / 12
            e.leaf(m + r * 0.46 * math.cos(a), m + r * 0.46 * math.sin(a), a, r * (0.42 if i % 2 else 0.32), r * 0.22, False, 0.45)
        for i in range(6):
            a = math.tau * i / 6
            e.dot(m + r * 0.2 * math.cos(a), m + r * 0.2 * math.sin(a), 1.0)
    drop(find('torus', lambda a, k: k.get('at') == (-47.0, 0, 0)))
    o = H.face_plate(-46.4, 19.6, iron, sun, ('#FF8A1C', '#FFD45C', 0.2, 0.35), None, -0.6, 2.6, soot='#180602')
    # the lines of the face glow like the cracks
    m = o.data.materials[0]
    n, l, p = L._nodes(m)
    tex = next(q for q in n if q.type == 'TEX_IMAGE')
    split = n.new('ShaderNodeSeparateColor')
    l.new(tex.outputs[0], split.inputs[0])
    p.inputs['Emission Color'].default_value = rig.linear('#FF7A14')
    l.new(N._math(n, l, 'MULTIPLY', split.outputs[0], 1.5), p.inputs['Emission Strength'])
    torus(19.8, 1.5, claw, at=(-46.6, 0, 0), rot=(0, 90, 0))
    stone(3.6, 3.6, '#FF6A10', H.pale(), **H.to_camera(12.6, -26), claws=4, power=1.6)


# ---------------------------------------------------------------- starfall: a star that has not gone out
def starfall():
    iron = N.damascus('#101C5C', '#5E86F0', edge='#E6F0FF', scale=8.5, twist=9.0, rough=0.22)
    old, S.meteor = S.meteor, lambda: iron
    built('starfall')
    S.meteor = old
    pa, ice = H.pale(), '#8CDCFF'
    glow = L.ember_glow('#D8F0FF', '#5CA8FF', 1.1)
    drop(find('set_gem', lambda a, k: a[0] == 6.2))
    for i in range(5):    # light runs along the ridge of every point and ends in a stone
        a = math.radians(90 + 72 * i)
        c, q = math.cos(a), math.sin(a)
        for y in (-1, 1):
            on = lambda k: (5 + 40 * k * c, y * (4.5 + 18.5 * (1 - k) + 0.7), -1.5 + 40 * k * q)
            if i != 1:
                tube([on(0.40), on(0.66), on(0.93)], 1.15, glow, radii=[1.2, 0.8, 0.25])
            if i not in (2, 3):
                x, _, zz = on(0.92)
                stone(2.7, 2.7, ice, pa, at=(x, y * 8.0, zz), rot=(0, 0, 0 if y < 0 else 180), sides=6, claws=0, power=2.2)
    for s in (-1, 1):     # the heart, larger, in a corona
        rays = [((15.4 if i % 2 == 0 else 9.6) * math.cos(math.pi * i / 10), (15.4 if i % 2 == 0 else 9.6) * math.sin(math.pi * i / 10)) for i in range(20)]
        extrude(rays, 2.2, pa, at=(5, s * 20.6, -1.5), bevel=0.5)
        stone(8.4, 8.4, ice, pa, at=(5, s * 27.6, -1.5), rot=(0, 0, 0 if s < 0 else 180), sides=10, claws=5, power=1.15, halo=18)
    H.face_plate(-47.4, 15.0, iron, lambda e, m, r: e.rosace(m, m, r, 8), GOLD, None, 0.8, 2.0, soot='#0A1238')


HAMMERS = dict(magnet=magnet, guard=guard, fever=fever, prism=prism, lucky=lucky, cosmic=cosmic, drill=drill, ember=ember, starfall=starfall)
