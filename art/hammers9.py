"""The hammers of version 9: engraved, inlaid, worn and polished. Same frame, pivot and names as art/hammers.py had.

    python art/hammers9.py look gold iron        # quick previews into GEAR_SCRATCH
    python art/hammers9.py bench gold            # src/assets/hammer/gold.webp, 640
    python art/hammers9.py turn gold --frames 0-7   # frames, then the sheet of 16 once all are there
    python art/hammers9.py dress                 # src/assets/hammer/wood-dress.webp
    python art/hammers9.py forge magnet          # src/assets/hammer/magnet_forge.webp

SMITH_THREADS sets the threads of one render. Heads are modelled round the origin, the striking face towards -X; the haft
runs down to z -97. Frames are kept in GEAR_SCRATCH/turn, so a render that was stopped goes on where it was.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
from mathutils import Matrix  # noqa: E402
from PIL import Image, ImageChops, ImageFilter  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import turntable as table  # noqa: E402
import hammers9_lib as N  # noqa: E402
from hammers import along_x, bar, collar, grow, haft, rune_lines  # noqa: E402
from hammers9_lib import Etch, FACING, etched, stone, worked, wrap  # noqa: E402
from hammers_lib import U, V, ball, box, crystal, cyl, extrude, lathe, torus, tube  # noqa: E402

STILL = 640
table.W, table.H = 432, 576


# ---------------------------------------------------------------- metals, woods, hides
def gold(**k):
    return worked('#B8680C', '#FFB62A', '#FFD25C', edge='#FFF6C8', metal=0.88, rough=0.27, coat=0.2, relief='fine', strength=0.03,
                  wear=0.9, dirt=0.7, soot='#5A2404', **k)


def pale():
    return worked('#C08828', '#FFD774', '#FFEDB4', edge='#FFFFFF', metal=0.95, rough=0.16, coat=0.3, strength=0, dirt=0.7, soot='#6A3408')


def brass(**k):
    return worked('#8E5414', '#E2A03A', '#F6C468', edge='#FFF0BC', metal=0.9, rough=0.3, coat=0.15, strength=0.04, relief='fine',
                  wear=0.9, dirt=0.8, soot='#3A1A06', **k)


def white_gold():
    return worked('#A48E68', '#EADCC0', '#FFF9EA', edge='#FFFFFF', metal=0.95, rough=0.18, coat=0.3, strength=0, dirt=0.88, soot='#2A1A10')


def silver(**k):
    return worked('#7090C0', '#B8D0F2', '#E2EEFF', edge='#FFFFFF', metal=0.72, rough=0.28, coat=0.2, strength=0.03, relief='fine',
                  wear=0.9, dirt=0.9, soot='#0E1420', **k)


def copper():
    return worked('#C8745A', '#FFB296', '#FFDCCB', edge='#FFF6EE', metal=0.9, rough=0.2, coat=0.2, strength=0.03, relief='fine', wear=0.9, dirt=0.85, soot='#34100A')


def black_iron():
    return worked('#1C181A', '#453C3E', '#645656', edge='#D8B8A4', metal=0.85, rough=0.36, relief='hammered', strength=0.7, wear=0.95, dirt=0.75, soot='#080404')


def hide(dark, main, light, edge):
    return worked(dark, main, light, edge=edge, rough=0.46, coat=0.22, relief='pebble', strength=0.45, wear=0.8, dirt=0.9, soot='#120604')


def timber(dark, main, light, edge=None, **k):
    return worked(dark, main, light, edge=edge, **{**dict(grain='z', rough=0.33, coat=0.55, strength=0.16, dirt=0.85), **k})


def thread(c=('#C9A877', '#F6E4BE', '#FFF4DA')):
    return worked(*c, rough=0.6, coat=0, wear=0, dirt=0.5)


def guilloche(dark, main, light, how, rays=54, waves=9, sway=0.35):
    """Engine-turned metal under clear enamel: fine waves that shimmer."""
    m = rig.material('enamel', main, metal=0.55, rough=0.26, coat=1.0)
    n, l, p = L._nodes(m)
    sep = n.new('ShaderNodeSeparateXYZ')
    l.new(N._uv(n, l, how), sep.inputs[0])
    M = lambda *a: N._math(n, l, *a)
    bend = M('SINE', M('MULTIPLY', sep.outputs[0], waves * math.tau))
    k = M('SINE', M('MULTIPLY', M('MULTIPLY_ADD', bend, sway / rays, sep.outputs[1]), rays * math.tau))
    k = M('MULTIPLY_ADD', k, 0.5, 0.5)
    l.new(L._ramp(n, l, k, (0.1, dark), (0.95, light), (0.55, main)), p.inputs['Base Color'])
    b = n.new('ShaderNodeBump')
    b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = 0.6, 0.010
    l.new(k, b.inputs['Height'])
    l.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def face_plate(x, r, mat, art_fn, line=None, field=None, depth=-0.5, thick=2.4, sides=96, soot='#1A0A05'):
    """The striking face: a disc with a drawing turned to the front. art_fn(etch, middle, r) draws."""
    e = Etch(2 * r + 2, 2 * r + 2)
    art_fn(e, r + 1, r)
    o = cyl(r, thick, etched(mat, e, ('plane', 'y', 'x', 2 * r + 2, 2 * r + 2), line, field, depth, soot=soot), at=(x, 0, 0), rot=(0, 90, 0),
            sides=sides, bevel=0.8)
    return o


def chased(profile, mat, draw, line=None, field=None, depth=0.6, at=0.0, sides=96, bevel=0.5, r=None, shade=0.9, soot='#1A0A05'):
    """A turned piece along the strike axis, its skin drawn on by draw(etch, length, round)."""
    lo, hi = min(p[1] for p in profile), max(p[1] for p in profile)
    r = r or max(p[0] for p in profile)
    far = max(abs(lo), abs(hi)) * 2
    e = Etch(far, r * math.tau, True)
    draw(e, far, r * math.tau)
    return along_x(lathe(profile, etched(mat, e, ('drum', far), line, field, depth, shade, soot), bevel=bevel, sides=sides))


def cuff(profile, mat, draw, line=None, field=None, depth=0.5, sides=72, bevel=0.4, soot='#1A0A05'):
    """The same for a piece round the haft."""
    lo, hi = min(p[1] for p in profile), max(p[1] for p in profile)
    r = max(p[0] for p in profile)
    e = Etch(r * math.tau, hi - lo)
    draw(e, r * math.tau, hi - lo)
    return lathe(profile, etched(mat, e, ('upright', lo, hi), line, field, depth, soot=soot), bevel=bevel, sides=sides)


def screws(mat, x, r, n, size=1.9, phase=0.5):
    for i in range(n):
        a = math.tau * (i + phase) / n
        ball(size, mat, at=(x, r * math.cos(a), r * math.sin(a)), scale=(1, 1, 1), detail=3)


def to_camera(r, zz, x=0.0):
    a = math.radians(FACING)
    return dict(at=(x + r * math.sin(a), -r * math.cos(a), zz), rot=(0, 0, FACING))


# ---------------------------------------------------------------- 1 the oak mallet
def wood(dress=0):
    """dress 1: the copper hoops of an early Power; 2: an amber sign in the middle of the frieze as well."""
    oak = timber('#6E3410', '#C67A34', '#F2B264', '#FFE4B4', rings=True, wear=0.8, scale=0.9)
    ash = timber('#A8703C', '#E2B078', '#FBE0B0', '#FFF2D4', scale=1.4)
    cop, hid, th = copper(), hide('#3C1A0C', '#7E3E1C', '#A05A30', '#E0A470'), thread()
    leafy = worked('#2C6A1C', '#5CB032', '#9CDC58', edge='#E0FFA8', rough=0.32, coat=0.6, strength=0.1, wear=0.7, dirt=0.6, soot='#123008')
    # heavy ends, turned with a step, and between them a frieze of oak leaves cut out of the darker heart
    along_x(lathe([(19.6, -36.6), (22.2, -34.6), (24.0, -30), (24.9, -22), (25.2, -18.4), (24.4, -17.4), (22, -17.4)], oak, bevel=0.9, sides=112))
    along_x(lathe([(22, 17.4), (24.4, 17.4), (25.2, 18.4), (24.9, 22), (24.0, 30), (22.2, 34.6), (19.6, 36.6)], oak, bevel=0.9, sides=112))

    def frieze(e, w, h):
        m = w / 2
        for x in (m - 16.2, m + 16.2):
            e.line([(x, 0), (x, h)], 1.0)
        for k in range(3):
            y = h * (0.54 + k / 3)
            if dress > 1 and k == 0:
                continue
            e.line([(m - 13, y - 9), (m - 5, y - 2), (m + 4, y + 1), (m + 13, y + 9)], 1.7, 255, 1.0)
            e.oakleaf(m - 6, y - 3, 2.2, 18, 14.5)
            e.oakleaf(m - 1, y - 2, -0.9, 18, 14)
            e.oakleaf(m + 5, y + 2, 1.85, 17.5, 14)
            e.acorn(m + 8.6, y - 3.2, -0.5, 4.0)
            e.acorn(m - 11.0, y - 14.5, -2.0, 3.8)
            e.acorn(m + 11, y + 15, 1.2, 3.6)
            for x, q in ((-13, 14), (10, -16), (-5, -19), (1, 22), (13, 3)):
                e.dot(m + x, y + q, 0.9)
    grain = worked('#5A2A10', '#A05C28', '#C07A3C', edge='#FFD79C', rough=0.45, coat=0.35, grain='z', strength=0.16, wear=0.4, dirt=0.7)
    chased([(23.0, -17.6), (23.7, -10), (23.9, 0), (23.7, 10), (23.0, 17.6)], grain, frieze,
           ('#E09A4C', '#FFCF86', 0.0, 0.32), ('#4A200C', '#7A3E1A', 0.0, 0.6), 1.5, r=23.6, shade=0.95)
    # a copper hoop at the back with a drawn zigzag; the front end is bare, it is for hitting
    zig = lambda e, w, h: ([e.line([(w / 2 + 25.4 + (4.4 if i % 2 else 0), h * i / 56), (w / 2 + 25.4 + (0 if i % 2 else 4.4), h * (i + 1) / 56)], 0.8) for i in range(56)])
    chased([(23.6, 22.8), (25.8, 23.2), (26.0, 24.2), (25.3, 25), (25.2, 30), (25.7, 30.9), (25.4, 32), (22.8, 32.4)], cop, zig, None, None, -0.5)
    screws(cop, 27.6, 24.9, 10, 1.7)
    if dress:
        chased([(22.4, -33.2), (24.6, -32.8), (25.1, -31.6), (24.4, -30.6), (25.2, -24), (26.2, -23), (26.0, -21.8), (24, -21.2)], cop,
               lambda e, w, h: e.rope(w / 2 - 30, w / 2 - 25, 0, h, 3.0, 1.0), None, None, -0.6)
        screws(cop, -27.4, 24.7, 12, 2.1, 0.1)
        torus(24.3, 1.5, cop, at=(17.4, 0, 0), rot=(0, 90, 0))
        torus(24.3, 1.5, cop, at=(-17.4, 0, 0), rot=(0, 90, 0))
    if dress > 1:
        amber = rig.material('amber', '#FF9A1E', rough=0.06, emit='#FF6A08', emit_strength=0.42, coat=1.0)
        for line in rune_lines(24.4):
            tube([(x + 3, y, q + 1.5) for x, y, q in line], 2.3, amber, res=6, smooth=False)
            tube([(x + 3, y + 1.4, q + 1.5) for x, y, q in line], 3.3, cop, res=6, smooth=False)
    # the haft comes through the head, wedged, and still wants to grow
    lathe([(9.4, 23), (9.8, 24.4), (9.0, 26.6), (7.6, 28.6), (6.8, 29.0)], ash, bevel=0.7)
    torus(9.9, 1.2, cop, at=(0, 0, 24.6))
    box(11.5, 2.6, 5, timber('#2A1208', '#5E301A', '#844A2A'), at=(0, 0, 29.4), rot=(0, 0, 28), bevel=0.8, taper=(1.05, 1.2))
    if True:
        tube([(3.4, -1.4, 28), (5.6, -2.0, 32), (6.2, -2.4, 35.5)], 1.15, leafy, radii=[1.2, 1, 0.7])
        for ang, tilt, size in ((-34, 16, 1.0), (152, 10, 0.86)):
            leaf3(leafy, (6.0, -2.4, 34.8), ang, tilt, 15.5 * size, 9.6 * size)
    lathe([(8.6, -23.6), (10.8, -24.4), (11.0, -26), (9.6, -27), (9.4, -31), (10.4, -32), (10.0, -33.6), (6.2, -34)], cop, bevel=0.4)
    screws2(cop, -29, 9.6, 8, 1.2)
    grow(1.04)
    haft(ash)
    wrap(-85, -52, 7.3, 6.5, 6.6, hid, th)
    for zz, r in ((-51, 7.0), (-86.6, 8.1)):
        torus(r, 1.4, hid, at=(0, 0, zz))
        torus(r + 0.3, 0.6, th, at=(0, 0, zz + (1.6 if zz > -60 else -1.6)))
    cyl(2.3, 17, cop, at=(0, 0, -92), rot=(90, 0, 24), bevel=0.6)


def screws2(mat, zz, r, n, size, phase=0.5):
    for i in range(n):
        a = math.tau * (i + phase) / n
        ball(size, mat, at=(r * math.cos(a), r * math.sin(a), zz), detail=3)


def leaf3(mat, at, ang, tilt, long, wide):
    """A living leaf: folded along the rib, the tip hanging a little."""
    import bmesh
    bm = bmesh.new()
    rows = []
    for i in range(13):
        t = i / 12
        hw = wide / 2 * math.sin(math.pi * t ** 0.8) ** 0.75 + 0.05
        sag = math.sin(t * 2.4) * long * 0.22
        rows.append([bm.verts.new(V(long * t, q * hw, sag + abs(q) * hw * 0.42 + 0.25 * math.sin(t * 28) * abs(q))) for q in (-1, -0.5, 0, 0.5, 1)])
    for a, b in zip(rows, rows[1:]):
        for i in range(4):
            bm.faces.new((a[i], b[i], b[i + 1], a[i + 1]))
    o = L.mesh_obj('leaf', bm, mat, True)
    s = o.modifiers.new('thick', 'SOLIDIFY')
    s.thickness = 0.5 * U
    return L.place(o, at, (0, -tilt, ang))


# ---------------------------------------------------------------- 2 the iron pick
def iron():
    dam = N.damascus()
    fine = N.damascus(scale=7.6, twist=6.0)
    steel, br, pa = silver(), brass(), pale()
    ebony = timber('#1E0D06', '#502A16', '#7C4826', '#C8885A')
    hid, th = hide('#0E2A4C', '#1E5594', '#3478BE', '#A8D4F8'), thread(('#9CB0C8', '#DCE8F6', '#FFFFFF'))
    # the block of the eye, waisted into neck and beak
    box(30, 33, 36, dam, bevel=5)
    o = cyl(16.8, 13, dam, at=(-19, 0, 0), r2=14.2, sides=8, bevel=1.4, smooth=False)
    o.rotation_euler = (math.radians(22.5), math.radians(90), 0)
    for x, r, r2, d, m in ((-29.2, 23.8, 15, 10, dam), (-36.6, 24.2, 24.2, 5.6, dam), (-40.4, 22.4, 23.8, 2.8, br)):
        o = cyl(r, d, m, at=(x, 0, 0), r2=r2, sides=8, bevel=1.2, smooth=False)
        o.rotation_euler = (0, math.radians(90), 0)
        o.data.transform(Matrix.Rotation(math.radians(22.5), 4, 'Z'))

    def star(e, m, r):
        pts = [(m + r * 0.86 * math.cos(math.radians(22.5 + 45 * i)), m + r * 0.86 * math.sin(math.radians(22.5 + 45 * i))) for i in range(8)]
        e.line(pts, 1.0, closed=True)
        for i in range(8):
            a = math.radians(45 * i)
            e.poly([(m + r * 0.70 * math.cos(a), m + r * 0.70 * math.sin(a)), (m + r * 0.25 * math.cos(a + 0.4), m + r * 0.25 * math.sin(a + 0.4)), (m, m)])
        e.ring(m, m, r * 0.25, 1.0)
        e.dot(m, m, r * 0.12)
    f = face_plate(-43.0, 21.8, worked('#7FA2D8', '#B4D0F6', '#DCEBFF', edge='#FFFFFF', metal=0.66, rough=0.3, relief='brushed', strength=0.04), star,
                   None, None, -0.55, 3.2, 8, '#0E1828')
    f.data.transform(Matrix.Rotation(math.radians(22.5), 4, 'Z'))
    f.data.materials[0].node_tree  # noqa: B018
    # the beak: folded steel, its edge ground white, a line of brass let into its side
    beak = [(12, 14.5), (24, 15), (36, 10.5), (46, 0.5), (51, -13), (52, -20), (46, -12), (37, -6), (26, -7.5), (12, -12.5)]
    extrude(beak, 17, fine, bevel=4.6)
    extrude([(38.5, 9.6), (46.6, 1), (52, -12.5), (53, -22.5), (49.4, -15.5), (44, -6), (38.5, 1)], 7.4, steel, bevel=2.4)
    for y in (-8.7, 8.7):
        tube([(17, y, 8.6), (25, y, 9.4), (33, y, 5.4), (39, y * 0.9, -0.6)], 1.15, br, radii=[1, 1.1, 0.9, 0.25])
        tube([(17, y, -6.6), (24, y, -3.4), (30, y, 0.4), (28.6, y, 4.0), (25.2, y, 2.6)], 0.95, br, radii=[1, 1, 0.9, 0.8, 0.9])
        ball(1.9, br, at=(25.8, y, 2.4), detail=3)

    # straps with a braid of brass
    def braid(e, w, h):
        e.braid(0, w, h / 2 - 2.0, h / 2 + 2.0, 6, 1.15)
        for y in (0.7, h - 0.7):
            e.line([(0, y), (w, y)], 0.6)
    for zz in (15.0, -15.0):
        e = Etch(36, 7)
        braid(e, 36, 7)
        box(34.6, 36.8, 6.8, etched(silver(), e, ('plane', 'x', 'z', 36, 7), ('#C88A2C', '#FFD27A', 0.95, 0.2), ('#33507E', '#5678AE', 0.8, 0.42), 0.5), at=(0, 0, zz), bevel=1.3)
        for x in (-14.6, 14.6):
            ball(2.5, pa, at=(x, -18.6, zz), scale=(1, 0.7, 1), detail=3)
    # the seal: sapphire in a rose of brass
    oct8 = lambda r: [(r * math.cos(math.radians(22.5 + 45 * i)), r * math.sin(math.radians(22.5 + 45 * i))) for i in range(8)]
    for s in (-1, 1):
        extrude(oct8(12.6), 4, br, at=(0, s * 16.8, 0), bevel=1.0)
        extrude(oct8(10.6), 4, fine, at=(0, s * 17.6, 0), bevel=0.7)
        for i in range(8):
            a = math.radians(45 * i + 22.5)
            ball(1.15, pa, at=(10.0 * math.cos(a), s * 19.6, 10.0 * math.sin(a)), detail=3)
        stone(7.0, 7.0, '#38A0FF', pa, at=(0, s * 22.6, 0), rot=(0, 0, 0 if s < 0 else 180), claws=4, power=1.5)
    # crown nut where the haft comes through
    lathe([(11, 18), (11.6, 19.6), (9.6, 21.4), (9.8, 23), (7.0, 24.6)], br, bevel=0.4)
    cyl(6.8, 5, steel, at=(0, 0, 25.4), sides=6, smooth=False, bevel=1.0)
    ball(2.6, pa, at=(0, 0, 28), scale=(1, 1, 0.6), detail=3)
    cuff([(9.0, -18), (9.8, -19), (9.8, -30), (9.0, -31.2), (6, -31.4)], steel, lambda e, w, h: e.braid(0, w, h * 0.36, h * 0.74, 10, 1.1),
         ('#C88A2C', '#FFD27A', 0.95, 0.2), None, 0.5)
    for zz in (-20.0, -30.4):
        torus(10.0, 0.95, pa, at=(0, 0, zz))
    grow(1.065)
    haft(ebony)
    wrap(-85, -51, 7.1, 6.3, 6.0, hid, th)
    collar(br, -49, 7.2, 4.6, pa)
    lathe([(7.6, -85.6), (9.0, -87), (9.2, -91), (7.4, -95), (3.0, -97.6), (1, -98)], steel, bevel=0.4)
    torus(9.0, 1.0, pa, at=(0, 0, -87.4))
    stone(2.7, 2.7, '#1F7BFF', pa, **to_camera(10.5, -91.0), claws=0, power=1.3)


# ---------------------------------------------------------------- 3 the brass drum
def brazen():
    br, pa = brass(), worked('#C8882C', '#FFD680', '#FFEBB6', edge='#FFFDF0', metal=0.9, rough=0.18, coat=0.3, strength=0, dirt=0.75, soot='#4A2408')
    walnut = timber('#2E1408', '#74401E', '#A8682F', '#E8AC6C')
    hid, th = hide('#0A3226', '#1A6E4C', '#2E9468', '#98E4BC'), thread(('#C09848', '#F4DC98', '#FFF2CC'))
    sea = '#18D8C0'

    # the drum: a vine of brass on sea-green patina
    def vines(e, w, h):
        m = w / 2
        for x in (m - 18.6, m + 14.6):
            e.line([(x, 0), (x, h)], 1.0)
            e.beads(x + (2.4 if x < m else -2.4), 0, x + (2.4 if x < m else -2.4), h, 3.2, 0.75)
        for k in range(6):
            y, s = h * (0.5 + k / 6), 1 if k % 2 else -1
            if k == 0:
                for u in (-1, 1):
                    e.spiral(m - 11.4, y + u * 10.6, 5.0, 0.2 * u, 1.25, u, 1.5, 0.9, 3, 1.3)
                    e.spiral(m + 7.4, y + u * 10.6, 5.0, math.pi - 0.2 * u, 1.25, -u, 1.5, 0.9, 3, 1.3)
                continue
            e.spiral(m - 7.6, y + s, 6.8, 0.1, 1.35, s, 1.7, 1.0, 4, 1.7)
            e.spiral(m + 4.6, y - s * 7, 5.8, math.pi, 1.3, s, 1.6, 0.9, 4, 1.5)
            e.leaf(m - 2, y + s * 9, 1.2 * s, 8, 3.6)
    patina = worked('#063A38', '#0E6460', '#1C8C80', edge='#58C8B4', rough=0.42, coat=0.35, strength=0.1, relief='fine', wear=0, dirt=0.5, soot='#021C1C')
    chased([(19.6, -20.6), (20.0, -10), (20.2, -2), (20.0, 8), (19.6, 16.6)], patina, vines, ('#D8982E', '#FFD274', 0.95, 0.22), None, 1.2, r=20, soot='#02201E')
    # heavy mouldings: reeds, a rope, a broad polished lip
    chased([(17, -20), (23.0, -20.4), (23.8, -22.4), (22.6, -25), (19.8, -26.6), (19.4, -30.4), (22.4, -32.6), (24.8, -34.6), (25.4, -38), (24.8, -41.4), (22.6, -43), (17, -43.2)], br,
           lambda e, w, h: e.rope(w / 2 - 40.4, w / 2 - 35.4, 0, h, 3.4, 1.2), None, None, -0.7, r=24, sides=112)
    chased([(17, 16), (22.0, 16.4), (22.8, 18.4), (21.4, 20.8), (17.4, 22.6), (14.4, 24.4), (13.6, 27)], br, lambda e, w, h: e.beads(w / 2 + 18.4, 0, w / 2 + 18.4, h, 3.4, 1.0),
           None, None, 0.7, r=22)
    for x, r in ((-27.0, 19.8), (-30.2, 19.8), (-20.6, 23.2), (16.2, 22.2)):
        torus(r, 1.0, pa, at=(x, 0, 0), rot=(0, 90, 0))
    face_plate(-43.6, 21.6, br, lambda e, m, r: e.rosace(m, m, r, 8), ('#F6C050', '#FFE49C', 0.92, 0.2), ('#8C5414', '#B47420', 0.9, 0.42), 0.9, 2.6)
    # the ball of the peen, mirror bright, a collar of leaves holds it
    along_x(L.smooth_lathe([(11.6, 26), (11.0, 28.6), (15.8, 32), (18.4, 37.5), (16.6, 43.5), (10.8, 47.7), (4.5, 49.4), (0.1, 49.8)], pa))
    for i in range(10):
        a = math.tau * i / 10
        c, q = math.cos(a), math.sin(a)
        tube([(27, 12.0 * c, 12.0 * q), (31, 15.6 * c, 15.6 * q), (35.4, 18.6 * c, 18.6 * q), (38.4, 18.9 * c, 18.9 * q)], 2.4, br, radii=[1.1, 1.3, 1.0, 0.3])
    torus(12.4, 1.8, br, at=(27.0, 0, 0), rot=(0, 90, 0))
    # a compass rose on the cheek, sea glass in its middle
    rose = [(k * math.cos(math.radians(a)), k * math.sin(math.radians(a))) for a, k in ((22.5 * i, (14.6, 6.4, 10.4, 6.4)[i % 4]) for i in range(16))]
    for s in (-1, 1):
        g = [cyl(10.4, 4, br, at=(0, s * 19.0, 0), rot=(90, 0, 0), bevel=1.0), extrude(rose, 2.6, pa, at=(0, s * 21.6, 0), bevel=0.7),
             stone(6.4, 6.4, sea, pa, at=(0, s * 25.7, 0), rot=(0, 0, 0 if s < 0 else 180), claws=4, power=1.9), torus(10.6, 0.9, pa, at=(0, s * 21.0, 0), rot=(90, 0, 0))]
        L.group(g, at=(-2.0, 0, 0))
    # stepped finial with a stone of its own
    L.smooth_lathe([(12.0, 17), (12.6, 19.4), (9.6, 21.6), (10.2, 24), (6.0, 26), (5.4, 27.6), (6.6, 29)], br)
    torus(10.4, 1.0, pa, at=(0, 0, 23.0))
    for i in range(8):
        a = math.tau * i / 8
        tube([(5.6 * math.cos(a), 5.6 * math.sin(a), 27.4), (7.0 * math.cos(a), 7.0 * math.sin(a), 30.4), (5.0 * math.cos(a), 5.0 * math.sin(a), 33.8)], 1.2, pa, radii=[1.2, 1, 0.4], res=4)
    ball(5.0, rig.gem('sea', '#1FE0C8', glow=0.4), at=(0, 0, 32), scale=(1, 1, 1.05), detail=2)
    cuff([(9.4, -18), (11.0, -19), (11.2, -21), (9.6, -22.6), (9.4, -28), (10.6, -29.6), (10.2, -31), (6, -31.4)], br,
         lambda e, w, h: e.rope(0, w, h * 0.24, h * 0.62, 3.2, 1.1), None, None, -0.6)
    grow(1.08)
    haft(walnut)
    for zz in (-37.4, -41):
        torus(5.7, 1.0, pa, at=(0, 0, zz))
    wrap(-85, -51.5, 7.1, 6.3, 6.2, hid, th)
    collar(br, -49, 7.4, 5, pa)
    cuff([(2, -98), (6.6, -96.6), (9.2, -93), (9.6, -89), (8.0, -85.4)], br, lambda e, w, h: e.rope(0, w, h * 0.12, h * 0.66, 4.4, 1.3), None, None, -0.8)
    torus(9.2, 1.0, pa, at=(0, 0, -87.4))


# ---------------------------------------------------------------- 4 the golden mallet
def golden():
    au, pa = gold(), pale()
    core = timber('#260E06', '#642E16', '#985228', '#E8A062', scale=1.2)
    hid, th = hide('#4C060C', '#A0141E', '#CC3034', '#FFA08C'), thread(('#D8A040', '#FFDE8C', '#FFF2C4'))
    pearl = rig.material('pearl', '#FFF1E0', rough=0.16, coat=1.0, metal=0.1, emit='#FFD8C0', emit_strength=0.10)
    red = '#FF1238'
    # the drum: ruby enamel over engine-turned gold, a scroll of gold standing on it
    def scrolls(e, w, h):
        m = w / 2
        for x in (m - 24, m + 24):
            e.line([(x, 0), (x, h)], 1.2)
        n = 6
        for k in range(n):   # three waves round the drum, laid across it
            y = h * (0.5 + k / n)
            s = 1 if k % 2 else -1
            if k == 0:       # a wreath leaves room for the great ruby
                for q in (-1, 1):
                    for u in (-1, 1):
                        e.spiral(m + q * 17.0, y + u * 9.0, 6.6, math.pi / 2 * (1 - q) + 0.2 * u, 1.3, q * u, 1.7, 1.0, 4, 1.6)
                        e.leaf(m + q * 11.5, y + u * 3.0, math.pi / 2 * (1 - q) - 0.0, 10.5, 4.6, True, 0)
                continue
            e.spiral(m - 10.5, y + s * 1.2, 9.4, 0.1, 1.45, s, 1.8, 1.0, 5, 2.0)
            e.spiral(m + 10.5, y - s * 1.2, 9.4, math.pi + 0.1, 1.45, s, 1.8, 1.0, 5, 2.0)
            e.dot(m, y, 2.0)
            for q in (-1, 1):
                e.leaf(m, y, math.pi / 2 * q, 9, 4.2, True, 0)
                e.dot(m + q * 21.4, y + h / n / 2, 1.1)
                e.dot(m + q * 21.4, y, 1.1)
    enamel = guilloche('#5C0010', '#C00A24', '#FF4A50', ('drum', 52), 60, 7)
    chased([(21.6, -26), (22.0, -20), (22.4, 0), (22.0, 20), (21.6, 26)], enamel, scrolls, ('#E89A1E', '#FFD45E', 0.96, 0.2), None, 1.3, r=22, shade=0.95, soot='#2A0208')

    # flared mouths with a chased band, a string of pearls and rubies round the lip
    def flutes(e, w, h):
        for s in (-1, 1):
            for i in range(28):
                y = h * (i + 0.5) / 28
                e.leaf(w / 2 + s * 34.0, y, 0 if s > 0 else math.pi, 6.4, 3.6, False, 0)
            e.line([(w / 2 + s * 33.0, 0), (w / 2 + s * 33.0, h)], 0.7)
    for s in (-1, 1):
        prof = [(20, 23.4), (24.6, 24.2), (25.0, 26.4), (24.0, 28.6), (21.6, 30), (21.0, 34), (22.4, 38), (25.6, 41), (26.8, 43.4), (26.4, 46), (24.4, 47.4), (18, 47.6)]
        chased([(r, s * x) for r, x in (prof if s > 0 else prof)], au, flutes, None, None, 0.7, r=24, sides=112, shade=0.7)
        torus(24.6, 1.2, pa, at=(s * 26.0, 0, 0), rot=(0, 90, 0))
        torus(21.4, 1.0, pa, at=(s * 30.4, 0, 0), rot=(0, 90, 0))
        for i in range(16):
            a = math.tau * (i + 0.5) / 16
            y, q = 26.4 * math.cos(a), 26.4 * math.sin(a)
            if i % 2:
                ball(2.3, pearl, at=(s * 44.2, y, q), detail=4)
            else:
                ball(2.5, rig.gem('ruby', '#F01030', glow=0.35), at=(s * 44.2, y, q), detail=2)
                torus(2.3, 0.7, pa, at=(s * 44.2, y * 1.01, q * 1.01), rot=(math.degrees(a) + 90, 0, 0))
    face_plate(-48.2, 22.6, au, lambda e, m, r: e.rosace(m, m, r, 10), ('#FFC84E', '#FFE9A4', 0.95, 0.17), ('#B4640E', '#DC8E22', 0.9, 0.4), 0.9, 2.4)
    torus(22.6, 1.3, pa, at=(-48.4, 0, 0), rot=(0, 90, 0))
    face_plate(47.6, 20, au, lambda e, m, r: e.rosace(m, m, r, 8), None, None, 0.7, 2.0)
    # the great ruby on the cheek, wreathed
    for s in (-1, 1):
        cyl(12.4, 5, au, at=(0, s * 20.4, 0), rot=(90, 0, 0), bevel=1.2)
        torus(12.0, 1.2, pa, at=(0, s * 22.8, 0), rot=(90, 0, 0))
        stone(8.6, 9.6, red, pa, at=(0, s * 26.4, 0), rot=(0, 0, 0 if s < 0 else 180), sides=10, claws=6, power=1.35, halo=20)
    # the crown
    L.smooth_lathe([(12.6, 19), (14.2, 20.6), (13.4, 22.2), (12.8, 23.4), (12.8, 27.2), (13.6, 28.4), (13.2, 29.4)], au)
    torus(13.9, 1.1, pa, at=(0, 0, 21.0))
    torus(13.4, 0.9, pa, at=(0, 0, 28.6))
    for i in range(10):
        a = math.tau * i / 10
        (stone(1.7, 1.7, red, pa, at=(13.2 * math.cos(a), 13.2 * math.sin(a), 25.2), rot=(0, 0, math.degrees(a) + 90), sides=6, claws=0, power=1.3) if i % 2 == 0
         else ball(1.7, pearl, at=(13.2 * math.cos(a), 13.2 * math.sin(a), 25.2), detail=3))
    ball(11.4, hide('#5A0812', '#B01826', '#D83A40', '#FF9C8C'), at=(0, 0, 28), scale=(1, 1, 0.72), detail=5)
    for i in range(5):
        a = math.tau * i / 5 + 0.35
        c, q = math.cos(a), math.sin(a)
        tube([(13.0 * c, 13.0 * q, 27), (14.4 * c, 14.4 * q, 33), (15.4 * c, 15.4 * q, 39.0)], 3.4, pa, radii=[1.35, 1.0, 0.45])
        ball(2.7, pearl, at=(15.5 * c, 15.5 * q, 40.4), detail=4)
        b = a + math.pi / 5
        tube([(13.0 * math.cos(b), 13.0 * math.sin(b), 28), (13.6 * math.cos(b), 13.6 * math.sin(b), 32)], 1.7, au, radii=[1.2, 0.5])
        ball(1.3, pa, at=(13.7 * math.cos(b), 13.7 * math.sin(b), 32.8), detail=3)
    cuff([(9.6, -22), (12.2, -23), (12.4, -25), (10.2, -26.4), (9.8, -31), (11.0, -32.4), (10.4, -34), (6, -34.4)], au,
         lambda e, w, h: e.beads(0, h * 0.42, w, h * 0.42, 3.4, 1.05), None, None, 0.6)
    grow(1.0)
    haft(core)
    for zz in (-37, -40.4, -43.8):
        torus(5.7, 1.0, pa, at=(0, 0, zz))
    wrap(-84, -51.5, 7.1, 6.3, 6.6, hid, th)
    collar(au, -49, 7.8, 5.4, pa)
    cuff([(7.4, -84), (9.6, -85.6), (10.0, -89), (9.2, -92.6), (6.2, -96.2), (2.4, -97.6)][::-1], au,
         lambda e, w, h: [e.leaf(w * (i + 0.5) / 12, 1.0, math.pi / 2, h * 0.62, w / 14, True, 0) for i in range(12)], None, None, 0.8)
    torus(9.7, 1.1, pa, at=(0, 0, -85.8))
    stone(3.4, 3.4, red, pa, **to_camera(11.3, -89.8), claws=0, power=1.3)


# ---------------------------------------------------------------- 5 the captured star
def plasma():
    au, wg = gold(), white_gold()
    ebon = timber('#120806', '#3E2016', '#643A24', '#C08E64', rough=0.26, coat=0.8)
    ice, sea = '#9CF4FF', '#22E6D4'
    hot, coil = L.ember_glow('#FFFFFF', '#4CF0DC', 1.5), L.ember_glow('#D8FFF8', '#08CDB6', 1.5)
    glass = rig.material('glass', '#E4FFFA', rough=0.0, transmission=1.0, ior=1.14, coat=1.0)
    violet = guilloche('#1C1450', '#3A34A8', '#7C86F0', ('drum', 90), 46, 12)

    # caps of white gold: night-blue enamel under a net of scrolls, diamonds round the lip
    def net(e, w, h):
        for s in (-1, 1):
            m = w / 2 + s * 30.6
            for x in (m - 3.7, m + 3.7):
                e.line([(x, 0), (x, h)], 0.9)
            for i in range(14):
                y = h * (i + 0.5) / 14
                e.spiral(m, y, 3.0, 0 if i % 2 else math.pi, 1.1, 1 if i % 2 else -1, 1.1, 0.8, 0, 1.0)
    for s in (-1, 1):
        chased([(16, s * 25.6), (19.4, s * 26.0), (20.4, s * 28), (20.6, s * 33), (19.6, s * 35.2), (16, s * 35.4)], violet, net, ('#D6C49C', '#FFF6DE', 0.95, 0.18), None, 0.9, r=20.4,
               soot='#080620')
        for x, r in ((25.6, 20.2), (35.6, 20.6)):
            torus(r, 1.5, wg, at=(s * x, 0, 0), rot=(0, 90, 0))
    along_x(lathe([(18, -34.6), (22.6, -35.4), (24.2, -37.4), (24.2, -40.8), (22.8, -42.8), (18, -43.2)], wg, bevel=0.4, sides=112))
    for i in range(14):
        a = math.tau * (i + 0.5) / 14
        g = stone(2.3, 2.3, ice, au, at=(0, 0, 0), sides=6, claws=0, power=1.0)
        g.matrix_world = Matrix.Translation(V(-39.1, 25.4 * math.cos(a), 25.4 * math.sin(a))) @ Matrix.Rotation(a + math.pi, 4, 'X')
    face_plate(-43.8, 21.4, wg, lambda e, m, r: e.rosace(m, m, r, 12, 0.34), ('#E8D6AC', '#FFF8E4', 0.95, 0.17), ('#221A66', '#3C38A0', 0.6, 0.35), 0.9, 2.6, soot='#0C0828')
    g = stone(5.2, 5.2, sea, wg, at=(-47.4, 0, 0), rot=(0, 0, -90), claws=6, power=1.4)
    along_x(lathe([(14, 35), (15, 37), (11.4, 39.6), (10.6, 42)], wg, bevel=0.4))
    stone(8.2, 8.2, sea, wg, at=(43.0, 0, 0), rot=(0, 0, 90), claws=6, power=1.3)

    # the lantern: a great crystal burns on its axis, light winds round it
    swell = [(17.8 + 8.6 * math.cos(math.pi / 2 * (i - 8) / 8), -25 + 50 * i / 16) for i in range(17)]
    drum = along_x(lathe(swell, glass, sides=112))
    drum.visible_shadow = False
    core = rig.material('core', '#0AA8B8', rough=0.12, coat=1.0, emit='#10C8E0', emit_strength=0.55, metal=0.2)
    core2 = rig.material('core2', '#B8FFF4', rough=0.1, coat=1.0, emit='#A8FFF0', emit_strength=0.85)
    for s in (-1, 1):
        o = crystal(23, 8.6, core, at=(s * -0.6, 0, 0), rot=(0, 90 * s, 0), tip=0.5)
        o.data.materials.append(core2)
        for i, q in enumerate(o.data.polygons):
            q.material_index = 1 if i % 3 == 1 else 0
    for i, (a, x) in enumerate(((20, -9), (95, 7), (165, -5), (235, 10), (300, 2))):
        t = math.radians(a)
        o = crystal(9, 2.9, core2 if i % 2 else core, at=(x, 5 * math.cos(t), 5 * math.sin(t)), rot=(math.degrees(math.pi / 2 - t) * -1 + 0, 0, 0), tip=0.5)
        o.rotation_euler = (L.Vector((0.25 if x > 0 else -0.25, math.cos(t), math.sin(t)))).to_track_quat('Z', 'Y').to_euler()
    cyan, rose = L.ember_glow('#C8FBFF', '#0CC4F0', 1.25), L.ember_glow('#F0C8FF', '#A02CFF', 1.35)
    for turn, mat in ((0, cyan), (math.pi, rose)):
        pts = []
        for i in range(97):
            t = i / 96
            a, r = t * math.tau * 2.2 + turn, 9.5 + 9.6 * math.sin(math.pi * t) ** 0.8
            pts.append((-23 + 46 * t, r * math.cos(a), r * math.sin(a)))
        tube(pts, 1.3, mat, res=3)
        for k in range(8):
            ball(1.4 if k % 2 else 2.1, hot, at=pts[7 + k * 11], detail=3)
    # the far wall of the lantern is deep indigo, seen from inside only: light needs a night to shine in
    m = rig.material('night', '#000000', rough=1.0)
    n, l, p = L._nodes(m)
    dust = n.new('ShaderNodeTexVoronoi')
    dust.inputs['Scale'].default_value = 9.0
    l.new(L._coords(n, l, (1, 1, 1)), dust.inputs['Vector'])
    l.new(L._ramp(n, l, dust.outputs['Distance'], (0.05, '#E8F0FF'), (0.13, '#160A4A')), p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = 1.0
    geo, clear, mix = n.new('ShaderNodeNewGeometry'), n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeMixShader')
    l.new(geo.outputs['Backfacing'], mix.inputs[0])
    l.new(clear.outputs[0], mix.inputs[1])
    l.new(p.outputs[0], mix.inputs[2])
    l.new(mix.outputs[0], n['Material Output'].inputs['Surface'])
    wall = along_x(lathe([(r - 1.3, x) for r, x in swell], m, sides=96))
    wall.visible_shadow = False
    # the cage: ribs that meet in small stars, a hoop round the waist
    for a in range(0, 360, 60):
        t = math.radians(a + 30)
        y, q = math.cos(t), math.sin(t)
        tube([(x, (r + 0.7) * y, (r + 0.7) * q) for r, x in swell[::2]], 1.7, wg, radii=[1.7, 1.2, 0.95, 0.8, 0.75, 0.8, 0.95, 1.2, 1.7], res=4)
        o = L.jewel(3.0, 3.0, rig.gem('ice', '#A8F6FF', glow=0.35), sides=6)
        o.matrix_world = Matrix.Translation(V(0, 27.4 * y, 27.4 * q)) @ Matrix.Rotation(t + math.pi, 4, 'X')
    torus(27.0, 0.9, wg, rot=(0, 90, 0))
    # a claw of white gold lifts a splinter of the same light
    lathe([(10.4, 24), (11.2, 26.4), (7.4, 28.6), (6.8, 30)], wg, bevel=0.4)
    for i in range(4):
        t = math.tau * i / 4 + 0.5
        c, q = math.cos(t), math.sin(t)
        tube([(5 * c, 5 * q, 28), (9.4 * c, 9.4 * q, 31.6), (8.0 * c, 8.0 * q, 38), (4.6 * c, 4.6 * q, 41.4)], 1.9, wg, radii=[1.3, 1.2, 0.8, 0.25])
    for s, z0 in ((1, 35.4), (-1, 35.8)):
        o = crystal(8.6 if s > 0 else 6.4, 4.4, core, at=(0, 0, z0), rot=(0 if s > 0 else 180, 0, 0), tip=0.62)
        o.data.materials.append(core2)
        for i, q in enumerate(o.data.polygons):
            q.material_index = i % 2
    cuff([(9, -22), (11.6, -23), (11.8, -25.4), (9.6, -27), (9.2, -31.6), (10.4, -33), (9.8, -34.6), (6, -35)], wg, lambda e, w, h: e.beads(0, h * 0.46, w, h * 0.46, 3.2, 0.95), None, None, 0.6)
    grow(0.98)
    haft(ebon)
    # no leather: ebony fluted for the hand, a thread of light in every second flute
    for i in range(12):
        t = math.tau * i / 12
        on = lambda r, zz: (r * math.cos(t), r * math.sin(t), zz)
        tube([on(6.0, -53), on(6.9, -68), on(7.1, -85)], 1.6, ebon, radii=[0.7, 1, 0.8], res=4)
        if i % 2:
            u = t + math.tau / 24
            tube([(7.4 * math.cos(u), 7.4 * math.sin(u), -56), (8.0 * math.cos(u), 8.0 * math.sin(u), -67), (8.1 * math.cos(u), 8.1 * math.sin(u), -83)], 0.62, coil, res=4)
    for zz, r in ((-38, 5.8), (-41.6, 5.9), (-45.2, 6.0), (-52.4, 7.6), (-69.5, 8.7), (-85.4, 8.6)):
        torus(r, 1.4, wg, at=(0, 0, zz))
    lathe([(7.6, -86), (9.4, -88.6), (9.0, -92.6), (5.6, -96.4), (2, -97.6)], wg, bevel=0.5)
    stone(3.4, 3.4, sea, au, **to_camera(10.9, -90.4), claws=0, power=1.4)


import hammers9_gems as G  # noqa: E402
import hammers_special as S  # noqa: E402

G.adopt(sys.modules[__name__])
HAMMERS = dict(wood=wood, iron=iron, brass=brazen, gold=golden, plasma=plasma, **G.HAMMERS)
DIM = {plasma, *(G.HAMMERS[n] for n in ('prism', 'drill'))}   # behind their glass is the dark of the workshop, not its lamps
GLOW = dict(wood=0.0, iron=0.0, brass=0.0, gold=0.0, plasma=0.3, cosmic=0.15, ember=0.28, prism=0.22, fever=0.35, drill=0.1)
MOVES = S.MOVES


# ---------------------------------------------------------------- rendering
def staged(build):
    MOVES.clear()
    root = table.stage(build)
    N.studio()
    if build in DIM:
        bpy.context.scene.world.cycles_visibility.transmission = False
    return root


def frame(root, i, size, samples):
    for move in MOVES:
        move(i)
    return N.develop(table.shoot(root, i, size, samples))


def trim(img, glow, foot=False):
    a = img.getchannel('A')
    img = table.ImageEnhance.Color(img.convert('RGB')).enhance(1.10)
    img.putalpha(a)
    img = table.keyline(img, 1.8 * img.height / 512, 0.92)
    if glow:
        img = L.bloom(img, glow)
    return table.grounded(img) if foot else img


def bench(name, size=STILL, samples=28, out=None):
    img = trim(frame(staged(HAMMERS[name]), table.REST, (size, size), samples), GLOW.get(name, 0))
    out = out or os.path.join(rig.ASSETS, 'hammer', name + '.webp')
    img.save(out, 'WEBP', quality=86, alpha_quality=90, method=6)
    k = size / table.SPAN
    alpha = img.getchannel('A')
    solid = alpha.point(lambda v: 255 if v > 160 else 0).crop((0, int((54 - 12) * k), size // 2, int((54 + 12) * k))).getbbox()
    print('BENCH', name, [round(v / size * 100, 1) for v in alpha.point(lambda v: 255 if v > 8 else 0).getbbox()], 'face %.1f' % (80 - solid[0] / k),
          os.path.getsize(out), flush=True)


def turn(name, frames, samples=20):
    folder = table.frames_dir(name)
    os.makedirs(folder, exist_ok=True)
    root = None
    for i in frames:
        path = os.path.join(folder, '%02d.png' % i)
        if os.path.exists(path):
            continue
        root = root or staged(HAMMERS[name])
        frame(root, i, (table.W, table.H), samples).save(path + '.tmp', 'PNG')
        os.replace(path + '.tmp', path)
    sheet(name)


SHEET = (384, 512)    # a frame in the game: what the stage of the Hammers page shows; rendered larger and brought down, it is crisper


def sheet(name, limit=230_000):
    paths = [os.path.join(table.frames_dir(name), '%02d.png' % i) for i in range(table.FRAMES)]
    if not all(os.path.exists(p) for p in paths):
        return
    w, h = SHEET
    page = Image.new('RGBA', (w * 4, h * 4), (0, 0, 0, 0))
    for i, p in enumerate(paths):
        page.paste(trim(Image.open(p).convert('RGBA'), GLOW.get(name, 0), True).resize(SHEET, Image.LANCZOS), (i % 4 * w, i // 4 * h))
    out = os.path.join(rig.ASSETS, 'hammer', name + '_turn.webp')
    # a fine alpha keeps soft glows free of steps; the busiest hammers need the weight for their colours
    for quality, alpha in [(q, 70) for q in range(80, 39, -4)] + [(q, 40) for q in range(44, 19, -4)]:
        page.save(out, 'WEBP', quality=quality, alpha_quality=alpha, method=6)
        if os.path.getsize(out) <= limit:
            break
    print('SHEET', name, 'quality', quality, alpha, os.path.getsize(out), flush=True)


def dress(samples=28):
    """hammer/wood-dress.webp: two cells of 480x360, what hoops and sign change on the mallet, cut from its picture of 672 at (96, 42)."""
    size = (672, 672)
    plain, *worn = [trim(frame(staged(lambda k=k: wood(k)), table.REST, size, samples), 0) for k in (0, 1, 2)]
    page = Image.new('RGBA', (960, 360), (0, 0, 0, 0))
    for i, img in enumerate(worn):
        r, g, b, a = ImageChops.difference(img, plain).split()
        far = ImageChops.lighter(ImageChops.lighter(r, g), ImageChops.lighter(b, a)).filter(ImageFilter.MedianFilter(5))
        mask = far.point(lambda v: 255 if v > 46 else 0).filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.GaussianBlur(2.2))
        cell = img.copy()
        cell.putalpha(ImageChops.multiply(img.getchannel('A'), mask))
        page.paste(cell.crop((96, 42, 576, 402)), (i * 480, 0))
    out = os.path.join(rig.ASSETS, 'hammer', 'wood-dress.webp')
    page.save(out, 'WEBP', quality=84, alpha_quality=88, method=6)
    print('DRESS', os.path.getsize(out), flush=True)


def forge(name, size=512, samples=24):
    """hammer/<name>_forge.webp: what steps I, II and III add, each cut where the hammer stands in front of it, in three cells."""
    root = staged(HAMMERS[name])
    scene = bpy.context.scene.collection.objects
    known, steps = set(scene), []
    for make in S.forge_parts(name):
        for o in L.collect(make):
            o.parent = root
        steps.append([o for o in scene if o not in known])
        known = set(scene)
    parts = {o for step in steps for o in step}
    for o in scene:
        if o not in parts and o.type in ('MESH', 'CURVE'):
            o.is_holdout = True
    page = Image.new('RGBA', (size * 3, size), (0, 0, 0, 0))
    for i in range(3):
        for j, other in enumerate(steps):
            for o in other:
                o.hide_render, o.is_holdout = j > i, j < i
        page.paste(trim(frame(root, table.REST, (size, size), samples), 0), (i * size, 0))
    out = os.path.join(rig.ASSETS, 'hammer', name + '_forge.webp')
    page.save(out, 'WEBP', quality=84, alpha_quality=85, method=6)
    print('FORGE', name, os.path.getsize(out), flush=True)


def main(args):
    job, names = args[0], args[1:]
    if job == 'dress':
        return dress()
    frames = range(table.FRAMES)
    if '--frames' in names:
        i = names.index('--frames')
        lo, hi = names[i + 1].split('-')
        frames = range(int(lo), int(hi) + 1)
        del names[i:i + 2]
    for name in names or HAMMERS:
        if job == 'turn':
            turn(name, frames)
        elif job == 'forge':
            forge(name)
        elif job == 'look':
            os.makedirs(table.SCRATCH, exist_ok=True)
            bench(name, 448, 12, os.path.join(table.SCRATCH, 'look_%s.webp' % name))
        else:
            bench(name)


if __name__ == '__main__':
    main(sys.argv[1:])
