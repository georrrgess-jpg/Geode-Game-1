"""The nine special hammers of version 8, their turntables and the parts that forging adds.

    python art/hammers_special.py look cosmic            # quick preview into GEAR_SCRATCH
    python art/hammers_special.py bench cosmic           # src/assets/hammer/cosmic.webp
    python art/hammers_special.py turn cosmic            # src/assets/hammer/cosmic_turn.webp, goes on where it stopped
    python art/hammers_special.py forge cosmic           # src/assets/hammer/cosmic_forge.webp: three cells of 448

Light, camera and scale are those of art/turntable.py. Heads are modelled round the origin with the striking
face towards -X; the haft runs down to z -97. A builder may add functions to MOVES: each is called with the
frame number before that frame is rendered, so what moves inside a hammer moves while it is turned.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402
from PIL import Image  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import turntable as table  # noqa: E402
from hammers import along_x, bar, collar, grow, haft, seam, struck_face  # noqa: E402
from hammers_lib import U, V, ball, box, crystal, cyl, extrude, jewel, lathe, set_gem, torus, tube  # noqa: E402

MOVES = []
FACING = -28.0   # turn a part by this about Z and it looks at the camera when the hammer is at rest


# ---------------------------------------------------------------- materials
def gold():
    return L.worked('#A85C0A', '#FFBA2C', '#FFD65E', edge='#FFF3C0', metal=0.85, rough=0.27, coat=0.3, relief='fine',
                    strength=0.04, wear=0.8, dirt=0.85, soot='#3A1604')


def brass():
    return L.worked('#8E5414', '#EBA83C', '#FFCB6A', edge='#FFF0C0', metal=0.88, rough=0.29, coat=0.2, strength=0.05,
                    relief='fine', wear=0.8, dirt=0.85, soot='#2A1206')


def silver():
    return L.worked('#68788E', '#B4C2D4', '#DCE6F0', edge='#FFFFFF', metal=0.85, rough=0.27, coat=0.3, strength=0.04,
                    relief='fine', wear=0.8, dirt=0.8, soot='#1A1E28')


def white_gold():
    return L.worked('#B49C70', '#EBDDBE', '#FFF8E6', edge='#FFFFFF', metal=0.85, rough=0.25, coat=0.3, strength=0, dirt=0.8,
                    soot='#2C1A0C')


def black_iron():
    return L.worked('#241F21', '#4E4547', '#6E6262', edge='#C0A898', metal=0.75, rough=0.42, relief='hammered', strength=0.7,
                    wear=0.85, dirt=0.6, soot='#0C0706')


def hide(dark, main, light, edge):
    return L.worked(dark, main, light, edge=edge, rough=0.52, coat=0.18, relief='pebble', strength=0.3)


def timber(dark, main, light, edge=None, **kw):
    kw = {**dict(grain='z', rough=0.36, coat=0.5, strength=0.12), **kw}
    return L.worked(dark, main, light, edge=edge, **kw)


def clear(color='#EAFBFF', ior=1.18):
    return rig.material('glass', color, rough=0.02, transmission=1.0, ior=ior, coat=1.0)


def unlit(color, strength=1.0):
    """Only its own colour, whatever light falls on it: for light that is seen through glass."""
    return rig.material('light', '#000000', rough=1.0, emit=color, emit_strength=strength)


# ---------------------------------------------------------------- shapes
def rings(rows, mat, smooth=True, cap=True, bevel=0.0):
    """A skin over closed rings of points."""
    bm = bmesh.new()
    vs = [[bm.verts.new(V(*p)) for p in row] for row in rows]
    n = len(rows[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if cap:
        bm.faces.new(vs[0][::-1])
        bm.faces.new(vs[-1])
    return L.mesh_obj('skin', bm, mat, smooth, bevel)


def spin(obj, axis, per_frame, start=0.0):
    """Turn obj about its own axis a little in every frame."""
    base = obj.rotation_euler.to_matrix().to_4x4()
    at, scale = obj.location.copy(), obj.scale.copy()

    def move(frame):
        obj.matrix_basis = Matrix.Translation(at) @ base @ Matrix.Rotation(math.radians(start + per_frame * frame), 4, axis) \
            @ Matrix.Diagonal((*scale, 1))
    MOVES.append(move)
    return obj


def coil(mat, z0, z1, r0, r1, turns, girth, x=lambda zz: 0.0):
    pts = []
    n = int(turns * 12)
    for i in range(n + 1):
        t = i / n
        zz, r, a = z0 + (z1 - z0) * t, r0 + (r1 - r0) * t, t * turns * math.tau
        pts.append((x(zz) + r * math.cos(a), r * math.sin(a), zz))
    return tube(pts, girth, mat, res=3)


def ngon(r, sides, turn=0.0, squash=1.0):
    return [(r * math.cos(math.tau * i / sides + turn), r * squash * math.sin(math.tau * i / sides + turn)) for i in range(sides)]


def pommel(mat, trim, stone=None):
    lathe([(7.4, -85.5), (8.8, -88.5), (8.6, -93), (5.4, -96.6), (2.2, -97.4)], mat, bevel=0.5)
    torus(8.6, 0.9, trim, at=(0, 0, -88))
    if stone:
        ball(3.2, stone, at=(-3.9, -7.4, -91), detail=4)


def barn_star(outer, inner, depth, mat, edge=2.5, n=5, turn=90.0, bevel=0.9):
    """A star with a ridge down every point, flat facets on both sides."""
    bm = bmesh.new()
    rim = []
    for i in range(n * 2):
        a = math.radians(turn) + math.pi * i / n
        r = inner if i % 2 else outer
        rim.append((r * math.cos(a), r * math.sin(a)))
    front = [bm.verts.new(V(x, -edge, q)) for x, q in rim]
    back = [bm.verts.new(V(x, edge, q)) for x, q in rim]
    mid = bm.verts.new(V(0, -depth, 0)), bm.verts.new(V(0, depth, 0))
    for i in range(n * 2):
        j = (i + 1) % (n * 2)
        bm.faces.new((front[i], front[j], mid[0]))
        bm.faces.new((back[j], back[i], mid[1]))
        bm.faces.new((front[j], front[i], back[i], back[j]))
    return L.mesh_obj('star', bm, mat, False, bevel, 2)


# ---------------------------------------------------------------- cosmic: an orrery you can swing
def cosmic():
    au, pale = brass(), white_gold()
    night = L.worked('#102C5C', '#17397A', '#2458A6', edge='#6C9CE0', rough=0.16, coat=1.0, strength=0, wear=0.35, dirt=0.4,
                     soot='#081430')
    iron = L.worked('#1E2838', '#3A485E', '#56677F', edge='#C4D4EA', metal=0.85, rough=0.34, relief='brushed', strength=0.08)
    grip = hide('#0C1E40', '#1C4078', '#2A5698', '#7FA8E0')
    star = L.glow('#FFE7A0', 1.0)
    stones = [rig.gem('amber', '#FFA51E', glow=0.35), rig.gem('sea', '#1FD6C4', glow=0.35), rig.gem('ruby', '#F0304A', glow=0.35),
              rig.gem('sky', '#5CC4FF', glow=0.4)]
    # the globe: midnight enamel, gold stars set in it, a few joined into figures
    ball(22.5, night, detail=6)
    rnd = L.seeded(12)

    def on(lon, lat, r=22.6):
        a, b = math.radians(lon - 118), math.radians(lat)   # 0 looks at the camera
        return (r * math.cos(b) * math.cos(a), r * math.cos(b) * math.sin(a), r * math.sin(b))

    for _ in range(46):
        ball(rnd.choice((0.55, 0.7, 0.95)), star, at=on(rnd.uniform(-180, 180), math.degrees(math.asin(rnd.uniform(-0.8, 0.95)))), detail=2)
    for figure in ([(-34, 38), (-20, 46), (-4, 40), (8, 26), (24, 30), (36, 18)], [(-30, -2), (-14, 8), (2, 2), (-6, -14), (-24, -16), (-30, -2)],
                   [(20, 0), (34, -8), (44, 4), (58, 0)], [(110, 30), (130, 10), (150, 24), (175, 5)]):
        for p, q in zip(figure, figure[1:]):
            tube([on(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) for t in (0, 0.5, 1)], 0.38, au, res=3)
        for p in figure:
            ball(1.25, star, at=on(*p, 22.9), detail=3)
    # axle: a heavy face in front, a set stone behind
    for x, r, d, m in ((-27, 6.5, 14, iron), (-34.6, 12, 5, au), (-39, 18.0, 6, au), (-43.4, 18.8, 4.4, night), (-46.6, 17.2, 3, au),
                       (26, 5.5, 12, iron), (33.6, 9.5, 5, au)):
        bar(x, r, d, m, sides=72, bevel=1.5)
    for x, r in ((-36.2, 13.6), (-41.4, 18.3), (35.6, 9.6)):
        torus(r, 1.1, pale, at=(x, 0, 0), rot=(0, 90, 0))
    face = barn_star(13.6, 4.8, 2.6, pale, edge=0.4, n=8, turn=0, bevel=0.3)
    face.rotation_euler, face.location = (0, 0, math.radians(-90)), V(-48.0, 0, 0)
    torus(15.2, 1.0, pale, at=(-48.1, 0, 0), rot=(0, 90, 0))
    set_gem(6.8, 6.8, stones[3], pale, at=(38.0, 0, 0), rot=(0, 0, 90), sides=10, claws=6)
    # the bow that holds the globe, with a step at the pole
    torus(25.4, 1.6, au, rot=(0, 90, 0), scale=(1, 1, 1.5))
    lathe([(5.6, 23), (6.0, 25.4), (3.8, 27), (4.4, 29.4), (2.2, 32), (0.2, 33)], au, bevel=0.3)
    # three rings with their planets; each turns a third while the hammer turns once
    for r, tilt, girth, planets in ((29.0, (48, 16, 0), 1.25, ((-70, 0, 4.0), (120, 1, 3.2))), (32.6, (20, -30, 0), 1.35, ((-128, 1, 4.6), (18, 3, 3.6))),
                                    (36.0, (4, 20, 0), 1.45, ((-52, 2, 5.4), (100, 0, 4.0)))):
        hoop = [torus(r, girth, au, scale=(1, 1, 1.35))]
        for i in range(24):
            a = math.tau * i / 24
            hoop.append(ball(0.75, pale, at=((r + girth) * math.cos(a), (r + girth) * math.sin(a), 0), detail=2))
        for lon, k, size in planets:
            a = math.radians(lon)
            at = (r * math.cos(a), r * math.sin(a), 0)
            hoop.append(ball(size, stones[k], at=at, detail=4))
            hoop.append(torus(size * 1.0, 0.8, pale, at=at, rot=(0, 0, 0)))
        spin(L.group(hoop, rot=tilt), 'Z', 8, -64)
    collar(au, -25.5, 8.6, 8, pale)
    grow(1.0)
    haft(iron, r=4.6)
    for zz in (-33, -36.5, -40):
        torus(5.0, 0.9, pale, at=(0, 0, zz))
    collar(au, -47, 7.2, 5, pale)
    L.binding(-85, -50, 7.2, 6.4, 7.2, grip)
    seam(pale, -83, -53, 7.8, 6)
    pommel(au, pale, stones[1])


# ---------------------------------------------------------------- starfall: a star of iron that fell
def meteor():
    """Etched meteoric iron: three sets of pale laths crossing at sixty degrees."""
    m = rig.material('meteor', '#2C3240', metal=0.8, rough=0.3, coat=0.25)
    n, l, p = L._nodes(m)
    total = None
    for k, ang in enumerate((8, 68, 128)):
        coord = n.new('ShaderNodeTexCoord')
        turn = n.new('ShaderNodeMapping')
        turn.inputs['Rotation'].default_value = (math.radians(12 * k), math.radians(ang), math.radians(14 - 9 * k))
        l.new(coord.outputs['Object'], turn.inputs['Vector'])
        wave = n.new('ShaderNodeTexWave')
        wave.wave_type, wave.bands_direction = 'BANDS', 'X'
        wave.inputs['Scale'].default_value = 1.9 + 0.4 * k
        wave.inputs['Distortion'].default_value = 0.5
        l.new(turn.outputs['Vector'], wave.inputs['Vector'])
        # laths come and go
        patch = n.new('ShaderNodeTexNoise')
        patch.inputs['Scale'].default_value = 3.0 + k
        l.new(turn.outputs['Vector'], patch.inputs['Vector'])
        lath = L._mix(n, l, L._ramp(n, l, wave.outputs['Fac'], (0.84, 0.0), (0.93, 1.0)),
                      L._ramp(n, l, patch.outputs['Fac'], (0.50, 0.0), (0.60, 1.0)), 1.0, 'MULTIPLY')
        total = lath if total is None else L._mix(n, l, total, lath, 1.0, 'LIGHTEN')
    tone = n.new('ShaderNodeTexNoise')
    tone.inputs['Scale'].default_value = 1.6
    l.new(L._coords(n, l, (1, 1, 1)), tone.inputs['Vector'])
    base = L._ramp(n, l, tone.outputs['Fac'], (0.35, '#2B3346'), (0.65, '#5A6A88'))
    l.new(L._mix(n, l, base, L._mix(n, l, base, '#C4D0E6', 0.7), total), p.inputs['Base Color'])
    bump = n.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.25
    bump.inputs['Distance'].default_value = 0.04
    l.new(total, bump.inputs['Height'])
    l.new(bump.outputs['Normal'], p.inputs['Normal'])
    return m


def starfall():
    au, pale, iron = gold(), white_gold(), meteor()
    walnut = timber('#3A1B0C', '#74401E', '#A5622E', '#D8924A')
    ice = rig.material('diamond', '#D4ECFF', metal=0.2, rough=0.04, coat=1.0, emit='#7FB8E8', emit_strength=0.22)
    # the star itself, with gold run into the valleys between its points
    star = barn_star(40, 18.5, 23, iron, edge=4.5, turn=90)
    star.location = V(5, 0, -1.5)
    for i in range(5):
        a = math.radians(126 + 72 * i)
        for s in (-1, 1):
            x, q = 18.6 * math.cos(a), 18.6 * math.sin(a)
            tube([(5 + x * k, s * (4.6 + (23 - 4.6) * (1 - k) + 0.1), -1.5 + q * k) for k in (1.0, 0.66, 0.34)], 1.15, au, radii=[1.4, 1.0, 0.5])
            ball(2.5, au, at=(5 + x, s * 5.0, -1.5 + q), scale=(1, 0.8, 1), detail=3)
        # a gold wire round the outline
        b, c = math.radians(90 + 72 * i), math.radians(162 + 72 * i)
        tube([(5 + 40.2 * math.cos(b), 0, -1.5 + 40.2 * math.sin(b)), (5 + 18.8 * math.cos(a), 0, -1.5 + 18.8 * math.sin(a)),
              (5 + 40.2 * math.cos(c), 0, -1.5 + 40.2 * math.sin(c))], 1.5, au, smooth=False)
    for s in (-1, 1):
        cyl(9.4, 4, au, at=(5, s * 20.4, -1.5), rot=(90, 0, 0), bevel=1.2)
        g = set_gem(6.2, 6.2, ice, pale, at=(5, s * 23, -1.5), rot=(0, 0, 0 if s < 0 else 180), sides=10, claws=5)
        for i in range(10):
            a = math.tau * i / 10
            ball(0.95, pale, at=(5 + 8.6 * math.cos(a), s * 22.4, -1.5 + 8.6 * math.sin(a)), detail=2)
        if s < 0:
            MOVES.append(lambda f, g=g: setattr(g, 'rotation_euler', (0, math.radians(f * 5), 0)))
    # the face: a block of the same iron nailed into gold
    for x, r, d, m, sides in ((-29.5, 13.5, 9, au, 8), (-37.5, 19.6, 9, iron, 8), (-43.4, 18.2, 3.6, au, 8), (-45.8, 15.4, 2.4, iron, 8)):
        o = cyl(r, d, m, at=(x, 0, 0), sides=sides, bevel=1.4, smooth=False)
        o.rotation_euler = (0, math.radians(90), 0)
        o.data.transform(Matrix.Rotation(math.radians(22.5), 4, 'Z'))
    for i in range(8):
        a = math.tau * (i + 0.5) / 8
        ball(2.0, au, at=(-37.5, 18.6 * math.cos(a), 18.6 * math.sin(a)), detail=3)
    collar(au, -25.5, 9.0, 9, pale)
    grow(1.0)
    haft(walnut)
    # white gold runs down the neck and carries the trail: seven stones, each smaller than the last
    lathe([(6.4, -30), (6.0, -40), (6.6, -49)], pale)
    c, s = math.sin(math.radians(FACING)), -math.cos(math.radians(FACING))
    for i, zz in enumerate((-34, -40.5, -46.5)):
        r = 3.1 - i * 0.35
        set_gem(r, r, ice, au, at=(c * 6.6, s * 6.6, zz), rot=(0, 0, FACING), sides=8, claws=0)
    collar(au, -50.5, 7.6, 4.4, pale)
    tube([(c * 7.0 * 1.0, s * 7.0, -54), (c * 7.6, s * 7.6, -66), (c * 7.6, s * 7.6, -84)], 2.0, pale, radii=[1.0, 1.0, 0.7])
    for i in range(5):
        r = 1.9 - i * 0.2
        jewel(r, r, ice, at=(c * 9.4, s * 9.4, -57 - i * 6.2), rot=(0, 0, FACING), sides=8)
    pommel(au, pale, ice)


# ---------------------------------------------------------------- ember: lava rock in iron claws
def lava_rock(seed=(3.1, 7.7, 1.9)):
    """A lump of basalt plates. The gaps between the plates glow, and the glow wanders."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=6, radius=1.0)
    layer = bm.verts.layers.float.new('gap')
    off = Vector(seed)
    for v in bm.verts:
        d = v.co.normalized()
        # a rounded block, longer along the strike
        k = (abs(d.x) ** 3.4 + abs(d.y) ** 3.4 + abs(d.z) ** 3.4) ** (-1 / 3.4)
        p = Vector((d.x * k * 34, d.y * k * 23, d.z * k * 23.5))
        near, _ = noise.voronoi(p * 0.068 + off)
        gap = near[1] - near[0]
        deep = max(0.0, 1 - gap / 0.13)
        lump = noise.noise(p * 0.05 + off) * 3.4 + noise.noise(p * 0.21) * 1.0
        v[layer] = deep
        v.co = (p + d * (lump - 3.6 * deep ** 0.7 + 1.3)) * U
    m = rig.material('lava', '#2A2220', rough=0.72)
    n, l, p = L._nodes(m)
    attr = n.new('ShaderNodeAttribute')
    attr.attribute_name = 'gap'
    tone = n.new('ShaderNodeTexNoise')
    tone.inputs['Scale'].default_value = 5.0
    l.new(L._coords(n, l, (1, 1, 1)), tone.inputs['Vector'])
    stone = L._ramp(n, l, tone.outputs['Fac'], (0.32, '#2A2220'), (0.7, '#6B5850'))
    l.new(L._mix(n, l, stone, '#3A0E04', attr.outputs['Fac']), p.inputs['Base Color'])
    wander = n.new('ShaderNodeTexNoise')
    wander.noise_dimensions = '4D'
    wander.inputs['Scale'].default_value = 2.0
    l.new(L._coords(n, l, (1, 1, 1)), wander.inputs['Vector'])
    power = L._mix(n, l, L._ramp(n, l, attr.outputs['Fac'], (0.12, 0.0), (0.75, 1.0)),
                   L._ramp(n, l, wander.outputs['Fac'], (0.3, 0.45), (0.62, 1.0)), 1.0, 'MULTIPLY')
    l.new(L._ramp(n, l, power, (0.05, '#000000'), (1.0, '#FFD24A'), (0.35, '#D42E04'), (0.68, '#FF7A12')), p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = 1.9
    bump = n.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.35
    bump.inputs['Distance'].default_value = 0.05
    l.new(tone.outputs['Fac'], bump.inputs['Height'])
    l.new(bump.outputs['Normal'], p.inputs['Normal'])
    MOVES.append(lambda f: setattr(wander.inputs['W'], 'default_value', 1.3 + f * 0.085))
    return L.mesh_obj('rock', bm, m, True)


def talon(pts, mat, girth, tip=0.12):
    n = len(pts) - 1
    return tube(pts, girth, mat, radii=[1.25 - (1.25 - tip) * (i / n) ** 1.5 for i in range(n + 1)], res=6)


def ember():
    iron = black_iron()
    bright = L.worked('#6A5A54', '#A8948A', '#CDB8AC', edge='#FFF0E0', metal=0.85, rough=0.34, relief='brushed', strength=0.08)
    basalt = L.worked('#2C2624', '#554A46', '#75665F', edge='#B09A8C', rough=0.62, relief='fine', strength=0.4, wear=0.8)
    grip = hide('#1C1412', '#3A2A24', '#4E3A32', '#A07A64')
    hot = L.ember_glow('#FF9A24', '#E83A08', 1.0)
    lava_rock()
    # the face: an iron plate worn bright, sat into the rock
    for x, r, d, m in ((-35.4, 19.0, 9, iron), (-41.8, 20.8, 6, iron), (-45.6, 18.4, 2.8, bright)):
        bar(x, r, d, m, sides=40, bevel=1.5)
    torus(11, 1.2, hot, at=(-47.0, 0, 0), rot=(0, 90, 0))
    for i in range(6):
        a = math.tau * (i + 0.5) / 6
        ball(2.2, bright, at=(-41.8, 20.4 * math.cos(a), 20.4 * math.sin(a)), detail=3)
    # claws come up from the collar and round the back, and close over the rock
    for y in (-1, 1):
        for x, top in ((-17, 5), (2, 13), (20, 6)):
            talon([(x * 0.3, y * 7, -27), (x * 0.75, y * 17, -27.5), (x * 0.95, y * 26.5, -19), (x, y * 29.6, -5), (x * 0.96, y * 27.2, top)], iron, 4.6, 0.08)
            ball(2.2, bright, at=(x * 0.97, y * 32.4, -11), detail=3)
    for i in range(5):
        t = math.radians(90 + 72 * i)
        c, q = math.cos(t), math.sin(t)
        talon([(41, c * 7, q * 7), (41.5, c * 17, q * 17), (36, c * 25.5, q * 25.5), (27, c * 28.4, q * 28.4), (16, c * 26.2, q * 26.2)], iron, 4.4, 0.08)
    bar(41, 10.5, 6, iron, sides=40, bevel=1.6)
    bar(44.8, 6.4, 4, bright, sides=40, bevel=1.6)
    # what is melted runs out under the face and hangs there
    tube([(-25, -19, -15), (-26, -20.5, -20), (-26, -20, -23.5)], 2.6, hot, radii=[1.5, 1.0, 0.65])
    drop = L.smooth_lathe([(0.1, 5.4), (1.4, 3), (2.9, -0.6), (2.2, -3.0), (0.1, -4.0)], hot, at=(-26, -20, -25.5))
    MOVES.append(lambda f: setattr(drop, 'scale', (1.0, 1.0, 0.85 + 0.03 * f)))
    collar(iron, -26, 10.6, 9, bright)
    grow(0.98)
    # basalt columns, one on the other
    for i, (z0, z1, r, turn) in enumerate(((-28, -39, 7.0, 0.1), (-39, -50, 6.7, 0.5), (-50, -90, 6.2, 0.2))):
        rings([[(x, y, z0) for x, y in ngon(r, 6, turn)], [(x, y, z1) for x, y in ngon(r + (0.5 if i < 2 else 0), 6, turn)]], basalt,
              smooth=False, bevel=0.8)
    for zz in (-39.2, -50.2):
        torus(6.6, 0.9, hot, at=(0, 0, zz))
    L.binding(-86, -54, 7.6, 7.0, 6.2, grip)
    seam(L.glow('#FF7A20', 0.9), -83, -57, 8.2, 6)
    collar(iron, -52.4, 7.9, 4, bright)
    lathe([(8, -84.5), (9.4, -88), (8.6, -92), (4.5, -97), (0.8, -99)], iron, bevel=0.5)
    ball(3.2, hot, at=(-3.9, -7.6, -89.6), detail=4)


# ---------------------------------------------------------------- magnet: a horseshoe between brass jaws
def magnet():
    blued = L.worked('#16294A', '#2F5590', '#4A7CC0', edge='#D6E8FF', metal=0.75, rough=0.24, coat=0.4, relief='brushed', strength=0.06,
                     wear=0.85, dirt=0.6, soot='#0A1222')
    red = L.worked('#8C0A14', '#D81C2A', '#F03C40', edge='#FF9C8C', rough=0.16, coat=1.0, strength=0, wear=0.5, dirt=0.6, soot='#3A0408')
    au, pale = brass(), white_gold()
    steel = silver()
    copper = L.worked('#A84E22', '#F08A50', '#FFBC90', edge='#FFE4D0', metal=0.9, rough=0.22, strength=0, dirt=0.8)
    cream = rig.material('dial', '#FFF1D2', rough=0.4, coat=0.6)
    filing = L.worked('#3A4050', '#8C98AC', '#C8D2E0', metal=0.8, rough=0.35, strength=0, wear=0, dirt=0.5)
    dark = rig.material('ink', '#2A1B14', rough=0.5)
    # the horseshoe lies on its side: both poles strike, the bow is at the back
    outer, inner = [(-24, 25), (12, 25)], [(-24, 10.6), (12, 10.6)]
    for i in range(1, 25):
        a = math.pi / 2 - math.pi * i / 24
        outer.append((12 + 27 * math.cos(a), 25 * math.sin(a)))
        inner.append((12 + 12.2 * math.cos(a), 10.6 * math.sin(a)))
    outer.append((-24, -25))
    inner.append((-24, -10.6))
    extrude(outer + inner[::-1], 22, blued, bevel=4.4, )
    # a red line inlaid along the middle of the bow, front and back
    for y in (-11.3, 11.3):
        tube([(-20, y, 17.8), (0, y, 17.8), (12, y, 17.8)] + [(12 + 19.6 * math.cos(a), y, 17.8 * math.sin(a)) for a in
             [math.pi / 2 - math.pi * i / 8 for i in range(1, 8)]] + [(12, y, -17.8), (0, y, -17.8), (-20, y, -17.8)], 1.5, red, res=6)
    # poles in red enamel, shoes of steel
    for s in (-1, 1):
        box(17, 23.5, 16.4, red, at=(-31, 0, s * 17.8), bevel=3.4)
        box(5.5, 25, 18.4, steel, at=(-41.6, 0, s * 17.8), bevel=2.0)
        # brass jaws
        box(7, 27, 19.6, au, at=(-20.5, 0, s * 17.8), bevel=2.2)
        for y in (-14, 14):
            for q in (-5, 5):
                ball(1.8, pale, at=(-20.5, y, s * 17.8 + q), detail=3)
    # fur of iron filings, along the lines from pole to pole
    rnd = L.seeded(4)
    for i in range(150):
        y = rnd.uniform(-10, 10)
        x = rnd.uniform(-43.5, -25)
        s = rnd.choice((-1, 1))
        z0 = s * (9.2 if x > -39 else 8.8)
        ln = rnd.uniform(4.5, 8.6) * (1.12 if x < -34 else 0.9)
        lean = rnd.uniform(-1.6, 1.6) - (x + 34) * 0.12
        o = cyl(0.62, ln, filing, r2=0.1, sides=5, bevel=0, smooth=False)
        d = Vector((lean, rnd.uniform(-1.6, 1.6), -s * ln)).normalized()
        o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
        o.location = V(x, y, z0) + d * (ln * 0.4 * U)
    for i in range(70):   # and standing out from the shoes
        s = rnd.choice((-1, 1))
        y, q = rnd.uniform(-10, 10), s * 17.8 + rnd.uniform(-7, 7)
        ln = rnd.uniform(3, 5.6)
        o = cyl(0.6, ln, filing, r2=0.1, sides=5, bevel=0, smooth=False)
        d = Vector((-1, y * 0.03 + rnd.uniform(-0.25, 0.25), (q - s * 26) * 0.05)).normalized()
        o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
        o.location = V(-44, y, q) + d * (ln * 0.4 * U)
    # the housing in the bow, a compass on each cheek
    bar(1, 10.4, 26, steel, sides=48, bevel=1.5)
    cyl(9, 26, steel, at=(3, 0, -8), bevel=1)
    for s in (-1, 1):
        rot = (90 * -s, 0, 0)
        cyl(13.4, 7, au, at=(2, s * 12.6, 0), rot=rot, bevel=1.5)
        cyl(11.0, 0.8, cream, at=(2, s * 16.1, 0), rot=rot, bevel=0.2)
        torus(12.0, 1.35, pale, at=(2, s * 16.2, 0), rot=(90, 0, 0))
        for i in range(8):
            a = math.tau * i / 8
            box(0.9 if i % 2 else 1.5, 0.6, 2.2 if i % 2 else 3.2, dark, at=(2 + 8.8 * math.sin(a), s * 16.6, 8.8 * math.cos(a)), rot=(0, math.degrees(a), 0), bevel=0.1)
        needle = L.group([extrude([(0, 9.2), (2.3, 0), (-2.3, 0)], 1.3, red, bevel=0.2), extrude([(0, -9.2), (2.3, 0), (-2.3, 0)], 1.3, blued, bevel=0.2),
                          ball(1.7, pale, at=(0, s * 0.6, 0), detail=3)], at=(2, s * 17.6, 0))
        # it hangs behind the turn and swings past
        MOVES.append(lambda f, o=needle: setattr(o, 'rotation_euler', (0, math.radians(38 - (f - 8) * 7.5 + 9 * math.sin(f * 0.9)), 0)))
    # clamp for the haft
    box(21, 25, 7, au, at=(3, 0, -25), bevel=1.8)
    collar(au, -30, 9.0, 6, pale)
    grow(1.0)
    haft(timber('#3A1B0C', '#74401E', '#A5622E', '#D8924A'))
    coil(copper, -34, -49, 6.0, 6.2, 8.5, 1.05)
    grip = hide('#4A1512', '#8C2A22', '#A83A2E', '#E89478')
    L.binding(-85, -52, 7.2, 6.4, 6.6, grip)
    seam(L.worked('#C9A877', '#F2DDB4', '#FFF0D0', rough=0.6, coat=0, wear=0, dirt=0.4), -83, -55, 7.8, 6)
    collar(au, -50.5, 7.4, 4, pale)
    pommel(au, pale, red)


# ---------------------------------------------------------------- prism: a beam of light, split
SPECTRUM = ('#FF3B3B', '#FF9A1E', '#FFE23A', '#2EE06A', '#22B8FF', '#5A62F0')


def prism():
    au, pale = brass(), white_gold()
    walnut = L.worked('#3A1B0C', '#7A4220', '#A9672F', edge='#D8924A', grain='x', rings=True, rough=0.34, coat=0.55, strength=0.1)
    ash = timber('#B98350', '#E6BC86', '#F9DFB4', scale=1.3)
    glass = clear('#F2FFFF', 1.14)
    # the block is the prism of the textbook: three sides, standing on one of them
    top, left, right = (1, 32.5), (-30, -21), (33, -21)
    corners = [top, right, left]
    half = 17.0
    block = extrude([left, right, top], half * 2, glass, bevel=1.6)
    block.visible_shadow = False
    for y in (-half, half):
        tube([(x, y, q) for x, q in corners], 1.9, au, closed=True, smooth=False)
        for x, q in corners:
            ball(3.0, pale, at=(x, y, q), detail=3)
    for x, q in corners:
        tube([(x, -half, q), (x, half, q)], 1.9, au, smooth=False)
        box(5.4, 9, 5.4, au, at=(x * 0.985, 0, q * 0.985), rot=(0, 45, 0), bevel=1.2)
    # white light comes in from the face and fans out into six
    x0, z0 = -14.5, 3.0
    bar(-22, 1.5, 15, unlit('#FFF6DC', 1.2), sides=16, bevel=0, zz=z0)

    def reach(a):
        """How far a ray goes before it meets the right or the lower side."""
        c, q = math.cos(a), math.sin(a)
        nx, nz = top[1] - right[1], right[0] - top[0]
        d = (nx * (right[0] - x0) + nz * (right[1] - z0)) / (nx * c + nz * q)
        if q < 0:
            d = min(d, (left[1] + 1.5 - z0) / q)
        return d * 0.965

    fan = [math.radians(33 - i * 13.0) for i in range(7)]
    for i, col in enumerate(SPECTRUM):
        a0, a1 = fan[i], fan[i + 1]
        edge = [(reach(a) * math.cos(a), reach(a) * math.sin(a)) for a in (a0, a0 * 0.67 + a1 * 0.33, a0 * 0.33 + a1 * 0.67, a1 + 0.012)]
        extrude([(0, 0.5 - i * 0.17), *edge, (0, 0.5 - (i + 1) * 0.17)], 7, unlit(col, 0.92), at=(x0, 0, z0), bevel=0)
        mid = (a0 + a1) / 2
        far = reach(mid)
        for q in (0.0, 0.5):   # brighter beads slide outward in every band
            bead = ball(1.5, unlit('#FFFBE8', 1.0), scale=(2.2, 0.4, 0.62), rot=(0, -math.degrees(mid), 0), detail=3)

            def slide(f, o=bead, k0=q + i * 0.17, mid=mid, far=far):
                k = 0.26 + 0.62 * ((k0 + f / 16) % 1.0)
                o.location = V(x0 + far * k * math.cos(mid), -4.0, z0 + far * k * math.sin(mid))
                o.scale = (2.2 * k + 0.4, 0.4, 0.25 + 0.7 * k)
            MOVES.append(slide)
    # a walnut face in brass hoops, let into the left side
    along_x(lathe([(9, -14), (12.5, -21), (13.5, -28), (19, -30.5), (21.4, -34), (21.8, -44), (19.8, -46)], walnut, bevel=0.6))
    for x, r in ((-20.4, 12.6), (-28.4, 14.8), (-34.6, 21.8), (-43, 22.0)):
        torus(r, 1.5, au, at=(x, 0, 0), rot=(0, 90, 0), scale=(1, 1, 1.4))
    struck_face(-46.4, 15.5, au, pale)
    # a small counterweight on the right
    along_x(lathe([(7, 18), (9.4, 26), (11.6, 29), (11.8, 36), (9.4, 38.6)], walnut, at=(0, 0, 0), bevel=0.6))
    for o in (torus(11.6, 1.4, au, at=(30, 0, 0), rot=(0, 90, 0)), torus(11.8, 1.3, au, at=(36.4, 0, 0), rot=(0, 90, 0))):
        o.scale = (1, 1, 1.2)
    along_x(L.smooth_lathe([(6, 38), (6.4, 40), (3.6, 42), (0.1, 43.4)], au))
    box(34, 30, 5, au, at=(1, 0, -23.6), bevel=1.6)
    collar(au, -28.5, 9.2, 6, pale)
    grow(1.02)
    haft(ash, top=-24)
    # glass beads on the neck, in the order of the bands
    for i, zz in enumerate((-34, -40.6, -47.2)):
        for k in (0, 1):
            ball(7.2, rig.gem('bead', SPECTRUM[i * 2 + k], glow=0.2), at=(0, 0, zz + 1.6 - 3.3 * k), scale=(1, 1, 0.27), detail=4)
        torus(6.0, 0.9, au, at=(0, 0, zz - 3.3))
    # carved facets for the hand
    for i in range(9):
        a = math.tau * i / 9
        tube([(6.0 * math.cos(a), 6.0 * math.sin(a), -54), (6.6 * math.cos(a + 0.35), 6.6 * math.sin(a + 0.35), -68), (6.9 * math.cos(a + 0.7), 6.9 * math.sin(a + 0.7), -85)],
             1.7, ash, radii=[0.6, 1, 0.8])
    collar(au, -52, 7.0, 3.6, pale)
    pommel(au, pale, rig.gem('bead', '#22B8FF', glow=0.3))


# ---------------------------------------------------------------- guard: a shield round an oak block
def kite(k, bow=9.0, cols=17):
    """Points of a kite shield, wrapped round the block: rows of (x, y, z) from the top edge to the tip."""
    rows = []
    for j in range(25):
        t = j / 24
        zz = 31 - 60 * t
        half = 24 * (1 - max(0, (t - 0.3) / 0.7) ** 2.0)
        lift = 0
        rows.append([(x * half * k, bow * (x * half * k / 24) ** 2, 1 + (zz - 1) * k + lift * (1 - t) + (3.0 * (1 - abs(x)) * (1 - t) ** 3 * k)) for x in [i / (cols // 2) - 1 for i in range(cols)]])
    return rows


def plate(rows, thick, mat, y, bevel=0.8):
    bm = bmesh.new()
    f = [[bm.verts.new(V(a, y + b, c)) for a, b, c in r] for r in rows]
    g = [[bm.verts.new(V(a, y + b + thick, c)) for a, b, c in r] for r in rows]
    m, n = len(rows), len(rows[0])
    for j in range(m - 1):
        for i in range(n - 1):
            bm.faces.new((f[j][i], f[j + 1][i], f[j + 1][i + 1], f[j][i + 1]))
            bm.faces.new((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]))
        bm.faces.new((f[j][0], g[j][0], g[j + 1][0], f[j + 1][0]))
        bm.faces.new((f[j][n - 1], f[j + 1][n - 1], g[j + 1][n - 1], g[j][n - 1]))
    for i in range(n - 1):
        bm.faces.new((f[0][i], f[0][i + 1], g[0][i + 1], g[0][i]))
        bm.faces.new((f[-1][i], g[-1][i], g[-1][i + 1], f[-1][i + 1]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0008)
    return L.mesh_obj('plate', bm, mat, True, bevel, 2)


def edge_of(rows):
    return [r[0] for r in rows[:-1]] + [rows[-1][0]] + [r[-1] for r in reversed(rows[:-1])] + list(reversed(rows[0]))[1:-1]


def guard():
    ag, au = silver(), gold()
    oak = L.worked('#5A2C12', '#A56430', '#D8955A', edge='#F2C48C', grain='x', rings=True, rough=0.38, coat=0.45, strength=0.12)
    green = L.worked('#05603A', '#0E9C5C', '#22C87C', edge='#A0F0C8', rough=0.14, coat=1.0, strength=0, wear=0.4, dirt=0.5, soot='#03301C')
    deep = L.worked('#043A26', '#086A42', '#0C8654', rough=0.18, coat=1.0, strength=0, wear=0, dirt=0.5, soot='#021C12')
    emerald = rig.gem('emerald', '#14E08A', glow=0.4)
    lining = hide('#3E1C0C', '#7A4022', '#94552E', '#CF9464')
    box(74, 31, 31, oak, bevel=4.5)
    # iron-shod ends
    for x, w, h in ((-31, 7, 34), (-39.4, 10, 39), (-45, 3, 34), (31, 7, 34), (37.6, 6, 36)):
        box(w, h, h, ag, at=(x, 0, 0), bevel=2.0 if w > 4 else 1.0)
    for x in (-31, 31):
        for q in (-11, 11):
            ball(1.9, au, at=(x, -17.4, q), detail=3)
            ball(1.9, au, at=(x, q, 17.4), detail=3)
    box(1.6, 27, 27, green, at=(-46.4, 0, 0), bevel=0.6)
    tube([(-46.8, y, q) for y, q in ((-13.8, -13.8), (13.8, -13.8), (13.8, 13.8), (-13.8, 13.8))], 1.1, au, closed=True, smooth=False)
    extrude([(0, 11), (3.0, 3.0), (11, 0), (3.0, -3.0), (0, -11), (-3.0, -3.0), (-11, 0), (-3.0, 3.0)], 2.4, au, at=(-47.6, 0, 0), rot=(0, 0, 90), bevel=0.7)
    for s in (-1, 1):
        before = set(bpy.context.scene.collection.objects)
        y = -26
        whole, field = kite(1.0), kite(0.83)
        plate(whole, 3.4, ag, y)
        plate(kite(0.9), 1.6, lining, y + 2.6, bevel=0.4)
        plate(field, 3.0, green, y - 1.3, bevel=0.5)
        rim = [(a, y + b + 0.2, c) for a, b, c in edge_of(whole)]
        tube(rim, 1.9, ag, closed=True, res=3)
        tube([(a, y - 1.6 + b, c) for a, b, c in edge_of(field)], 0.75, au, closed=True, res=3)
        # quarters in a deeper green, a cross of silver, a stone where they meet
        q1 = [[(p[0], p[1], p[2]) for p in r[9:]] for r in kite(0.78)[:10]]
        q2 = [[(p[0], p[1], p[2]) for p in r[:8]] for r in kite(0.78)[12:]]
        for q in (q1, q2):
            plate(q, 1.4, deep, y - 2.0, bevel=0.3)
        tube([(0, y - 1.8, 28), (0, y - 1.8, 0), (0, y - 1.0, -23)], 1.7, ag, radii=[1, 1.1, 0.5])
        tube([(x * 20.6, y - 1.8 + 9 * (x * 20.6 / 24) ** 2, 7) for x in (-1, -0.5, 0, 0.5, 1)], 1.7, ag)
        cyl(9.4, 3, ag, at=(0, y - 2.6, 7), rot=(90, 0, 0), bevel=1.0)
        set_gem(6.2, 6.6, emerald, au, at=(0, y - 4.8, 7), sides=10, claws=4)
        for j in (1, 6, 11, 16, 20):
            for e in (0, -1):
                a, b, c = kite(0.915)[j][e]
                ball(1.5, au, at=(a, y + b - 0.4, c), detail=3)
        if s > 0:
            new = [o for o in bpy.context.scene.collection.objects if o not in before and o.parent is None]
            L.group(new, rot=(0, 0, 180))
    collar(ag, -26, 10, 10, au)
    grow(1.0)
    # carved oak: a twist, then a lion's foot
    pale_oak = timber('#7A421C', '#C08248', '#E8B074', '#FFDCA8')
    rows = []
    for j in range(60):
        t = j / 59
        zz = -28 - 58 * t
        r = 5.6 + 1.5 * math.sin(t * math.pi) ** 1.2
        rows.append([((r + 0.95 * abs(math.sin(2.5 * a + t * 7.5)) ** 0.8) * math.cos(a), (r + 0.95 * abs(math.sin(2.5 * a + t * 7.5)) ** 0.8) * math.sin(a), zz)
                     for a in [math.tau * i / 70 for i in range(70)]])
    rings(rows, pale_oak)
    collar(ag, -51, 8.0, 5, au)
    collar(ag, -82.5, 7.8, 3.4, au)
    foot = [ball(7.8, pale_oak, at=(0, 0, -89), scale=(1, 1, 0.8)), ball(8.4, pale_oak, at=(0, -2.4, -92.4), scale=(1.05, 1.0, 0.56))]
    for i, a in enumerate((-46, -16, 16, 46)):
        x, y = 8.2 * math.sin(math.radians(a)), -2.4 - 8.2 * math.cos(math.radians(a))
        foot.append(ball(3.5, pale_oak, at=(x, y, -92.6), scale=(0.95, 1.1, 1.0), detail=4))
        foot.append(ball(1.3, ag, at=(x * 1.32, y * 1.24, -94.6), scale=(0.9, 1.5, 0.9), detail=3))
    L.group(foot, rot=(0, 0, FACING * 0.6))


# ---------------------------------------------------------------- fever: a small furnace
def fever():
    iron, au = black_iron(), brass()
    pale = white_gold()
    copper = L.worked('#8A3A18', '#D8733C', '#F6A472', edge='#FFDCC0', metal=0.9, rough=0.26, strength=0.05, relief='fine', dirt=0.8)
    char = L.worked('#17100E', '#33241E', '#4C362C', edge='#8E6A54', grain='z', rough=0.6, coat=0.15, strength=0.5, wear=0.7)
    leather = hide('#4A1C0C', '#9A4A20', '#BC6630', '#F0A870')
    walnut = timber('#7A421C', '#B97838', '#DCA05C', '#FFD9A0')
    dark = rig.material('dark', '#1A0A06', rough=0.8, emit='#7A1C02', emit_strength=0.35)
    # the pot: a squat iron barrel, open in front
    pot = along_x(lathe([(19, -27), (22.6, -23), (24.4, -8), (24.4, 6), (22.6, 18), (18, 22)], iron, bevel=1.0, sides=80))
    mouth = extrude([(x * 1.16, q) for x, q in ngon(14.8, 28, 0, 0.95)], 30, iron, at=(-3, -20, 0), bevel=0)
    L.carve(pot, [mouth])
    along_x(lathe([(19, -20), (20.5, -4), (19, 16)], dark))
    # behind the mica: coals and flames
    coal = L.worked('#1E0E0A', '#3E1E14', '#5A2A1A', rough=0.8, strength=0.4, relief='fine', dirt=0)
    rnd = L.seeded(3)
    for i in range(13):
        ball(rnd.uniform(2.6, 3.8), coal if i % 3 else L.ember_glow('#FFC04A', '#E03A06', 1.5), at=(-16 + i * 2.2, -20.4 + rnd.uniform(-0.6, 0.8), -9.6 + rnd.uniform(-1, 1.6)), scale=(1, 0.7, 0.85), detail=3)
    for layer, (col, hi, wide, y, power) in enumerate((('#D93A08', 25, 9.5, -18.6, 1.1), ('#FF8A12', 18.5, 7.2, -20.2, 1.15), ('#FFD860', 11, 4.4, -21.6, 1.15))):
        for i in range(4):
            x = -13.6 + i * 7 + (1.0 if layer == 1 else 0)
            f = L.smooth_lathe([(wide * 0.42, 0), (wide * 0.62, hi * 0.18), (wide * 0.5, hi * 0.42), (wide * 0.24, hi * 0.72), (0.05, hi)], unlit(col, power), at=(x, y, -12.5), sides=24)
            ph = i * 2.1 + layer

            def lick(fr, o=f, ph=ph, i=i):
                k = math.tau * fr / 16
                o.scale = (1, 0.3, (0.95, 0.7, 1.0, 0.62)[i] * (1 + 0.2 * math.sin(k * 2 + ph) + 0.1 * math.sin(k * 5 + ph * 2)))
                o.rotation_euler = (0, math.radians(9 * math.sin(k * 2 + ph * 1.7)), 0)
            MOVES.append(lick)
    # the window: brass frame, mica, two bars
    for x, q, ln in ((-13.4, 6.4, 6.0), (-10.4, 8.6, 3.0)):   # glints on the mica
        tube([(x - ln * 0.3, -25.6, q - ln * 0.6), (x + ln * 0.5, -25.6, q + ln * 0.4)], 0.6, unlit('#FFF0CC', 0.9), radii=[0.4, 1])
    frame = [(-3 + x * 1.16, -23.4 - (1.2 if abs(q) < 8 else 0.4), q) for x, q in ngon(15.6, 28, 0, 0.96)]
    tube(frame, 2.2, au, closed=True, res=3)
    for x in (-9.4, 3.4):
        tube([(x, -24.8, 13.4), (x, -26.4, 0), (x, -24.8, -13.4)], 0.8, iron)
    for i in range(8):
        a = math.tau * (i + 0.5) / 8
        ball(1.6, pale, at=(-3 + 18.2 * math.cos(a), -24.6 + 2.0 * abs(math.sin(a)), 15.0 * math.sin(a)), detail=3)
    for x in (-24.6, 19.6):
        torus(22.0 if x < 0 else 20.6, 1.9, copper, at=(x, 0, 0), rot=(0, 90, 0), scale=(1, 1, 1.3))
    # the face: a heavy door
    for x, r, d, m in ((-30, 17, 8, iron), (-37.4, 22.4, 8, iron), (-42.8, 20.4, 3.6, au), (-45.2, 16.8, 2.4, iron)):
        bar(x, r, d, m, sides=64, bevel=1.7)
    for zz, h in ((-8, 8), (0, 12.4), (8, 8)):   # the draught holes of the door
        box(1.4, h * 2, 3.6, L.ember_glow('#FFC24A', '#F0500A', 1.0), at=(-46.0, 0, zz), bevel=0.6)
    torus(14.6, 1.0, au, at=(-46.4, 0, 0), rot=(0, 90, 0))
    for i in range(8):
        a = math.tau * i / 8
        ball(1.9, au, at=(-37.4, 22.4 * math.cos(a), 22.4 * math.sin(a)), detail=3)
    # chimney, a little askew, with a hat
    lathe([(8.6, 0), (8.8, 2.4), (6.4, 4), (5.6, 13), (7.6, 14), (7.8, 17.5), (5.4, 18)], iron, at=(-8, 0, 21.5), rot=(0, -4, 0), bevel=0.4)
    torus(6.0, 0.9, copper, at=(-8.6, 0, 29.6), rot=(0, -4, 0))
    ball(5.6, unlit('#FF7A14', 0.9), at=(-9.2, 0, 38.8), scale=(1, 1, 0.24), detail=4)
    # bellows on the back
    bar(24.5, 8, 6, au, sides=40, bevel=1.4)
    def board(x, w, h):
        return extrude([(p * w, q * h) for p, q in [(math.copysign(abs(math.cos(t)) ** 0.8, math.cos(t)), math.copysign(abs(math.sin(t)) ** 0.8, math.sin(t))) for t in [math.tau * i / 28 for i in range(28)]]],
                       3.4, walnut, at=(x, 0, 0), rot=(0, 0, 90), bevel=1.0)
    board(28.4, 17.0, 20.0)
    last = board(46, 17.0, 20.0)
    folds = []
    for i in range(4):
        x = 31.8 + i * 3.9
        o = rings([[(dx, r * 0.86 * math.cos(t), r * math.sin(t)) for t in [math.tau * j / 56 for j in range(56)]] for dx, r in
                   ((-1.9, 11.5), (-0.5, 17.2), (0.5, 17.2), (1.9, 11.5))], leather, cap=False)
        o.location = V(x, 0, 0)
        folds.append((o, x))
    bar(37, 9, 14, leather, sides=40, bevel=0)

    def pump(f):
        k = 0.92 + 0.08 * math.cos(math.tau * f / 16)
        last.location.x = (31 + 15 * k) * U
        for o, x in folds:
            o.location.x = (31 + (x - 31) * k) * U
    MOVES.append(pump)
    lathe([(10.6, -30), (10.8, -26), (12.4, -22), (9, -19)], iron, bevel=0.6)
    collar(au, -28, 10.4, 6, pale)
    grow(0.98)
    haft(char, belly=7.0)
    # embers still alive in the cracks of the charred wood
    hot = L.glow('#FF6A14', 1.1)
    for a, z0, w in ((-118, -56, 1), (-92, -70, -1), (-150, -66, 1), (-70, -58, 1), (40, -60, -1), (110, -68, 1)):
        pts = []
        for i in range(6):
            t = math.radians(a + w * (0, 7, 2, 11, 6, 13)[i])
            zz = z0 - i * 3
            r = 6.75 + 0.6 * math.sin((-zz - 50) / 34 * math.pi)
            pts.append((r * math.cos(t), r * math.sin(t), zz))
        tube(pts, 0.75, hot, radii=[0.2, 1, 0.9, 1.1, 0.8, 0.2], res=3)
    lathe([(7.0, -31), (7.8, -34), (6.6, -40), (7.2, -46), (8.2, -49), (7.0, -51)], au, bevel=0.5)
    for zz in (-35, -47.5):
        torus(7.7, 1.0, pale, at=(0, 0, zz))
    pommel(iron, copper, hot)


# ---------------------------------------------------------------- lucky: a press that prints clovers
def clover(r, deep=0.55, n=96):
    """Outline of a four-leaf clover with a notch in every leaf, as (y, z)."""
    pts = []
    for i in range(n):
        a = math.tau * i / n
        lobe = abs(math.sin(2 * a)) ** 0.62
        notch = 0.12 * math.exp(-((((a % (math.pi / 2)) - math.pi / 4) / 0.17) ** 2))
        k = r * (1 - deep + deep * lobe - notch)
        pts.append((k * math.cos(a), k * math.sin(a)))
    return pts


def nail(mat, at, rot, size=1.0):
    """A horseshoe nail: a flat wedge of a shank and a big square head."""
    s = size
    return L.group([box(8.4 * s, 6.4 * s, 5 * s, mat, at=(0, 0, 0), bevel=1.2, taper=(0.72, 0.72)),
                    box(4.4 * s, 3.4 * s, 9 * s, mat, at=(0, 0, -6.4 * s), rot=(180, 0, 0), bevel=0.7, taper=(0.6, 0.6))], at=at, rot=rot)


def lucky():
    au, pale = gold(), white_gold()
    jade = L.worked('#0A6A3E', '#1FAE68', '#52D894', edge='#C8FFE0', rough=0.2, coat=1.0, strength=0, wear=0.55, dirt=0.65, soot='#04351E', scale=0.8)
    cherry = timber('#6A1E10', '#B4482A', '#DC7448', '#FFB48C')
    dark = rig.material('dark', '#0A2A18', rough=0.7)
    vein = L.worked('#E0B040', '#FFDC7C', '#FFEFB8', metal=0.7, rough=0.3, strength=0, wear=0, dirt=0)
    # the press: a clover all the way through, gold where it is gripped
    def slab(x0, x1, r, mat, bevel=1.6):
        return rings([[(x0, y, q) for y, q in clover(r)], [(x1, y, q) for y, q in clover(r)]], mat, True, True, bevel)
    slab(-44.5, -36, 27.5, jade, 2.6)
    slab(-37, -33.6, 29.5, au, 1.2)
    bar(-29, 16.5, 10, jade, sides=64, bevel=1)
    bar(-23.5, 21.6, 5, au, sides=80, bevel=1.4)
    for i in range(4):   # a vein down the middle of every leaf
        a = math.pi / 4 + math.pi / 2 * i
        c, q = math.cos(a), math.sin(a)
        tube([(-44.6, 5 * c, 5 * q), (-45.0, 13 * c, 13 * q), (-44.6, 20.5 * c, 20.5 * q)], 1.1, vein, radii=[1.3, 1.0, 0.4], res=3)
        for w in (-0.42, 0.42):
            tube([(-44.8, 11 * c, 11 * q), (-44.6, 17.6 * math.cos(a + w * 0.8), 17.6 * math.sin(a + w * 0.8))], 0.9, vein, radii=[1.0, 0.35], res=3)
    cyl(6.2, 3.4, au, at=(-45.4, 0, 0), rot=(0, 90, 0), bevel=1.0)
    ball(3.6, rig.gem('emerald', '#14E08A', glow=0.4), at=(-47.2, 0, 0), scale=(0.7, 1, 1), detail=4)
    bar(23.5, 21.6, 5, au, sides=80, bevel=1.4)
    bar(28.5, 14.5, 8, jade, sides=64, bevel=1)
    slab(31.6, 34.4, 21.8, au, 1.0)
    slab(33.6, 41, 20.2, jade, 2.2)
    bar(42, 5, 3, au, bevel=0.9)
    # the middle: a gold drum with a window, coins stacked behind it
    drum = along_x(lathe([(20.4, -18), (21.2, -15), (21.2, 15), (20.4, 18)], au, sides=88, bevel=0.6))
    hole = [box(24, 22, 25, au, at=(0, s * 20, 0), bevel=0) for s in (-1, 1)]
    L.carve(drum, hole)
    along_x(lathe([(12, -17), (12, 17)], dark))
    for x in (-19.6, 19.6):
        torus(20.6, 1.4, pale, at=(x, 0, 0), rot=(0, 90, 0))
    # what lies inside the drum sees little light: the coins bring a little of their own
    mint = rig.material('coin', '#FFC23A', metal=0.35, rough=0.32, coat=0.5, emit='#FFAA1E', emit_strength=0.4)
    coins = []
    for s in (-1, 1):
        for i, (x, q, lift) in enumerate(((-5.6, -4.6, 0), (5.4, -5.0, 1.0), (0.2, 4.4, 2.4))):
            coin = L.group([cyl(7.8, 2.2, mint, rot=(90, 0, 0), bevel=0.6, sides=40), torus(6.0, 0.8, pale, at=(0, s * 1.1, 0), rot=(90, 0, 0)),
                            ball(2.6, jade, at=(0, s * 1.0, 0), scale=(1, 0.5, 1), detail=3)], at=(x, s * (14.4 + lift), q), rot=(s * -14, 0, 0))
            coins.append((coin, x, q, s))
        # a real pane only greys the coins at this size: two glints say glass
        for x, q, ln in ((-7.2, 6.8, 5.4), (-4.6, 8.0, 2.6)):
            tube([(x - ln * 0.6, s * 21.6, q - ln * 0.6), (x + ln * 0.4, s * 21.6, q + ln * 0.4)], 0.55, unlit('#FFF8E4', 0.9), radii=[0.4, 1])
        fr = [(x, s * 21.0 - s * (abs(q) / 12.5) ** 2 * 1.0, q) for x, q in
              ((-12, 12.5), (0, 12.5), (12, 12.5), (12, 0), (12, -12.5), (0, -12.5), (-12, -12.5), (-12, 0))]
        tube(fr, 1.7, pale, closed=True, smooth=False)
        for x, q in ((-12, 12.5), (12, 12.5), (12, -12.5), (-12, -12.5)):
            ball(2.4, au, at=(x, s * 20.6, q), detail=3)

    def tilt(f):
        k = math.sin((f - 4) / 16 * math.tau)
        for o, x, q, s in coins:
            o.location.x = (x + k * (1.2 + 0.1 * q)) * U
            o.rotation_euler = (math.radians(s * -14), math.radians(k * 14), 0)
    MOVES.append(tilt)
    # two horseshoe nails driven through the top hold it shut
    nail(au, (-8.6, 0, 30.5), (0, -16, 0), 1.25)
    nail(au, (8.6, 0, 30.5), (0, 16, 0), 1.25)
    box(28, 11, 4, pale, at=(0, 0, 20.6), bevel=1.2)
    collar(au, -25.5, 9.6, 8, pale)
    grow(1.02)
    # bent cherry wood: grown, not turned
    bow = lambda zz: 3.6 * math.sin((zz + 28) / 66 * math.tau * 0.98)
    rows = []
    for j in range(64):
        t = j / 63
        zz = -26 - 70 * t
        r = (5.3 + 2.0 * math.sin(min(1, max(0, (t - 0.25) / 0.7)) * math.pi)) * (1 + (0.12 if t > 0.94 else 0))
        rows.append([(bow(zz) + (r + 0.35 * math.sin(3 * a + t * 5)) * math.cos(a), (r + 0.35 * math.sin(3 * a + t * 5)) * math.sin(a), zz) for a in [math.tau * i / 48 for i in range(48)]])
    rings(rows, cherry, bevel=1.0)
    for zz, ang in ((-44, -100), (-66, -140)):   # where a twig was
        a = math.radians(ang)
        r = 6.4
        o = cyl(3.0, 4.4, cherry, at=(bow(zz) + r * math.cos(a), r * math.sin(a), zz), r2=2.4, bevel=0.6)
        o.rotation_euler = Vector((math.cos(a), math.sin(a), 0.5)).to_track_quat('Z', 'Y').to_euler()
        o2 = cyl(1.9, 5.0, timber('#8A3A1C', '#E8A070', '#FFC898'), at=o.location / U, bevel=0.3)
        o2.rotation_euler = o.rotation_euler
    thread = hide('#0C4A2C', '#1F8A54', '#34A86C', '#A0E8C0')
    pts = [(bow(-56 - i * 0.29) + 7.0 * math.cos(i * 0.6), 7.0 * math.sin(i * 0.6), -56 - i * 0.29) for i in range(84)]
    tube(pts, 1.75, thread, res=3)
    collar(au, -94.6, 6.8, 4, pale)
    # a coin on a ring at the end
    c = L.group([cyl(5.6, 1.8, au, rot=(90, 0, 0), bevel=0.5), torus(4.4, 0.6, pale, at=(0, -1, 0), rot=(90, 0, 0)), box(2.6, 3, 2.6, pale, bevel=0.4)], at=(-9.4, -5.6, -89), rot=(0, 0, FACING))
    MOVES.append(lambda f: setattr(c, 'rotation_euler', (0, math.radians(8 * math.sin(f / 16 * math.tau)), math.radians(FACING))))


# ---------------------------------------------------------------- drill: three cutters on a gearbox
def drill():
    steel = L.worked('#46566E', '#8FA4BE', '#C4D4E6', edge='#FFFFFF', metal=0.85, rough=0.26, coat=0.3, relief='brushed', strength=0.06, dirt=0.85, soot='#10151E')
    dark = L.worked('#1E2632', '#3C4858', '#566478', edge='#B8C8DC', metal=0.8, rough=0.36, relief='fine', strength=0.08)
    ochre = L.worked('#9A5406', '#E08E14', '#F6AC2E', edge='#FFE3A0', rough=0.2, coat=0.9, strength=0, wear=0.7, dirt=0.7, soot='#3A1C04')
    au, pale = brass(), white_gold()
    oil = rig.gem('oil', '#FF9A14', glow=0.55)
    glass = clear('#FFF2D8')
    canvas = L.worked('#8A7450', '#C8B084', '#E4D0A4', edge='#FFF0CC', rough=0.75, coat=0, relief='pebble', strength=0.35, scale=1.4, wear=0.5)
    # the bit: a cone with three lips wound round it
    rows = []
    n, tall = 120, 60
    for j in range(tall + 1):
        t = j / tall
        x = -17 - 32.5 * t
        r = 20.5 * (1 - t) ** 0.82 + 0.5
        row = []
        for i in range(n):
            a = math.tau * i / n
            f = (3 * a / math.tau + t * 3.3) % 1.0
            k = 0.74 + 0.36 * f ** 1.5 if f < 0.86 else 1.10 - 0.36 * (f - 0.86) / 0.14
            row.append((r * k * math.cos(a), r * k * math.sin(a), x))
        rows.append(row)
    bit = rings(rows, steel, bevel=0)
    bit.rotation_euler = (0, 0, 0)
    bit.data.transform(Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    # cutting edges ground bright
    parts = [bit]
    bright = L.worked('#E0A030', '#FFD36A', '#FFEAA8', edge='#FFFFFF', metal=0.85, rough=0.2, strength=0, wear=0, dirt=0.4)
    for c in range(3):
        pts, rad = [], []
        for j in range(22):
            t = j / 21
            f = 0.86
            a = (f + c - t * 3.3) / 3 * math.tau
            r = (20.5 * (1 - t) ** 0.82 + 0.5) * 1.10
            pts.append((-17 - 32.5 * t, r * math.cos(a), r * math.sin(a)))
            rad.append(1.1 - 0.7 * t)
        parts.append(tube(pts, 1.25, bright, radii=rad, res=4))
    spin(L.group(parts), 'X', 120 / 16)
    # chuck
    for x, r, d, m in ((-14.5, 21.5, 6, au), (-9.6, 23.4, 5, dark)):
        bar(x, r, d, m, sides=72, bevel=1.4)
    for i in range(16):
        a = math.tau * i / 16
        box(4.4, 2.6, 2.6, au, at=(-9.6, 23.4 * math.cos(a), 23.4 * math.sin(a)), rot=(math.degrees(a), 0, 0), bevel=0.6)
    # the gearbox: ochre enamel, bolted lids, a gauge glass full of oil
    box(28, 36, 38, ochre, at=(7.5, 0, 0), bevel=6)
    for zz in (-15.4, 15.4):
        box(29.4, 37.4, 3.4, dark, at=(7.5, 0, zz), bevel=1.1)
    for s in (-1, 1):
        cyl(11.6, 4, dark, at=(7.5, s * 18.4, 0), rot=(90, 0, 0), bevel=1.0)
        cyl(9.4, 3, rig.material('back', '#3A1E08', rough=0.6), at=(7.5, s * 19.6, 0), rot=(90, 0, 0), bevel=0.3)
        lens = ball(9.2, glass, at=(7.5, s * 20.6, 0), scale=(1, 0.42, 1))
        lens.visible_shadow = False
        # oil in the lower half: it stays level
        half = extrude([(9.0 * math.cos(math.radians(a)), 9.0 * math.sin(math.radians(a))) for a in range(182, 359, 8)], 2.6, oil, at=(7.5, s * 21.2, -0.4), bevel=0.4)
        MOVES.append(lambda f, o=half, s=s: setattr(o, 'rotation_euler', (0, math.radians(12 * math.sin((f - 2) / 16 * math.tau)), 0)))
        torus(10.2, 1.7, au, at=(7.5, s * 20.8, 0), rot=(90, 0, 0))
        for i in range(6):
            a = math.tau * (i + 0.5) / 6
            cyl(1.7, 2.2, pale, at=(7.5 + 13.6 * math.cos(a), s * 18.8, 12.4 * math.sin(a)), rot=(90, 0, 0), sides=6, smooth=False, bevel=0.3)
    # cooling ribs and the crank at the back
    for i in range(4):
        bar(24 + i * 3.5, 17.6 - i * 1.5, 2.0, steel, sides=64, bevel=0.6)
    bar(29, 9.6, 14, dark, sides=48, bevel=0.6)
    bar(36.4, 7.2, 5, au, sides=48, bevel=1.2)
    crank = L.group([cyl(3.2, 17, steel, at=(0, 0, 7.5), bevel=1.0), ball(4.6, steel, at=(0, 0, 0), detail=4), bar(3, 2.6, 7, steel, bevel=0.6, zz=15.6), ball(4.6, ochre, at=(5.6, 0, 15.6), detail=4)], at=(38.2, 0, 0), rot=(-38, 0, 0))
    spin(crank, 'X', 360 / 16)
    # oil cap and pipe on top
    lathe([(5.6, 17), (6.0, 20), (4.0, 21.4), (4.2, 26), (5.6, 27), (5.4, 30.4), (3.0, 31.4)], au, at=(13, 0, 0), bevel=0.4)
    tube([(13, 0, 24), (4, -1, 29), (-6, -2, 28), (-9.6, -2, 21)], 1.9, pale)
    collar(dark, -24, 9.8, 10, au)
    grow(1.02)
    haft(dark, r=5.2)
    for zz in (-33, -37, -41):
        torus(5.8, 1.2, steel, at=(0, 0, zz))
    collar(ochre, -47, 7.6, 7, au)
    L.binding(-86, -52, 7.4, 6.8, 5.2, canvas)
    seam(hide('#6A2A08', '#C8641A', '#E8883A', '#FFC890'), -84, -54, 8.0, 7)
    lathe([(8, -85), (9.2, -88), (9.0, -93), (6.4, -96.6), (2.4, -97.4)], dark, bevel=0.5)
    torus(9.0, 1.1, au, at=(0, 0, -87.6))
    ball(3.0, oil, at=(-3.9, -7.6, -91), detail=4)


HAMMERS = dict(cosmic=cosmic, starfall=starfall, ember=ember, magnet=magnet, prism=prism, guard=guard, fever=fever, lucky=lucky, drill=drill)
GLOW = dict(cosmic=0.15, starfall=0.0, ember=0.28, magnet=0.0, prism=0.22, guard=0.0, fever=0.4, lucky=0.0, drill=0.12)


# ---------------------------------------------------------------- what forging adds
def band(metal, trim, stone, zz, r, x=0.0, sides=0):
    """Step I: a deep collar with one great stone on the side the player sees."""
    prof = [(r - 2.4, -6.6), (r, -5.6), (r - 0.7, 0), (r, 5.6), (r - 2.4, 6.6)]
    lathe(prof, metal, at=(x, 0, zz), sides=sides or 64, bevel=0.4)
    for s in (-1, 1):
        torus(r, 1.15, trim, at=(x, 0, zz + s * 5.2))
    a = math.radians(FACING)
    set_gem(5.0, 5.0, stone, trim, at=(x + (r + 0.6) * math.sin(a), -(r + 0.6) * math.cos(a), zz), rot=(0, 0, FACING), sides=10, claws=4)
    for w in (-62, 62):
        b = math.radians(FACING + w)
        ball(1.9, stone, at=(x + r * math.sin(b), -r * math.cos(b), zz), detail=3)


def lattice(trim, stone, z0, z1, r, x=lambda zz: 0.0):
    """Step II on the haft: two threads of metal wound against each other, a stone where they cross."""
    for sign in (1, -1):
        pts = []
        for i in range(49):
            t = i / 48
            a = math.radians(-90 + FACING) + sign * t * math.tau * 1.5
            zz = z0 + (z1 - z0) * t
            pts.append((x(zz) + r * math.cos(a), r * math.sin(a), zz))
        tube(pts, 1.15, trim, res=3)
    for i in range(4):
        t = i / 3
        a = math.radians(-90 + FACING)
        zz = z0 + (z1 - z0) * t
        jewel(2.7, 3.1, stone, at=(x(zz) + (r + 0.8) * math.cos(a), (r + 0.8) * math.sin(a), zz), rot=(0, 0, FACING), sides=8)


def teeth(trim, x, r, n=12, long=2.6, wide=3.2, phase=0.0):
    """Step II on the face: a ring of ground points."""
    torus(r, 1.9, trim, at=(x + 1.6, 0, 0), rot=(0, 90, 0))
    for i in range(n):
        a = math.tau * (i + phase) / n
        o = cyl(wide, long * 2, trim, r2=0.15, sides=4, bevel=0.25, smooth=False, at=(x + 1 - long * 0.5, r * math.cos(a), r * math.sin(a)))
        o.rotation_euler = Vector((-1, 0.5 * math.cos(a), 0.5 * math.sin(a))).to_track_quat('Z', 'Y').to_euler()


def ray(mat, at, angle, long, wide, thick=3.0, y=0.0):
    """A flat blade in the plane of the head, pointing `angle` degrees up from +X."""
    a = math.radians(angle)
    c, s = math.cos(a), math.sin(a)
    pts = [(0, -wide / 2), (long * 0.3, -wide * 0.62), (long, 0), (long * 0.3, wide * 0.62), (0, wide / 2)]
    return extrude([(p * c - q * s, p * s + q * c) for p, q in pts], thick, mat, at=(at[0], y, at[1]), bevel=0.9)


def crest_cosmic(au, pale, st):
    # half a sun rises behind the globe
    for i in range(9):
        a = 26 + 16 * i
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        ray(au if i % 2 == 0 else pale, (31 * c, 31 * s - 1.5), a, 14 if i % 2 == 0 else 9.5, 7.4, y=8)
    tube([(32.6 * math.cos(math.radians(a)), 8, 32.6 * math.sin(math.radians(a)) - 1.5) for a in range(18, 164, 6)], 2.4, au, res=3)
    for a in (42, 90, 138):
        set_gem(3.6, 3.6, st, pale, at=(32.6 * math.cos(math.radians(a)), 5.6, 32.6 * math.sin(math.radians(a)) - 1.5), sides=8, claws=0)


def crest_starfall(au, pale, st):
    # rays burst out between the points
    for i in range(5):
        a = 126 + 72 * i
        for w, long in ((-15, 20), (15, 20), (0, 27)):
            if i in (2,):    # the haft is there
                continue
            c, s = math.cos(math.radians(a + w)), math.sin(math.radians(a + w))
            ray(au if w == 0 else pale, (5 + 17 * c, 17 * s - 1.5), a + w * 0.55, long, 7.4, y=1)
        if i != 2:
            c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
            set_gem(3.2, 3.2, st, pale, at=(5 + 24 * c, -3.4, 24 * s - 1.5), sides=8, claws=0)


def crest_ember(au, pale, st):
    for x, y, ln, r, lean, m in ((-24, 0, 18, 5.4, -30, st), (-12, -3, 21.5, 6.0, -14, au), (1, 0, 25, 6.8, 0, st), (14, -3, 21.5, 6.0, 14, au), (26, 0, 18, 5.4, 30, st)):
        crystal(ln, r, m, at=(x, y, 19.5 - abs(x) * 0.07), rot=(0, lean, 0), tip=0.55)
    tube([(-24, -9, 19), (-12, -11, 22.6), (0, -11.6, 23.6), (12, -11, 22.6), (24, -9, 19)], 2.2, au)


def crest_magnet(au, pale, st):
    # a second, golden magnet stands up on the first, copper fins lead down its back
    o, n = [], []
    for i in range(17):
        a = math.pi + math.pi * i / 16
        o.append((14 * math.cos(a), 11 * math.sin(a)))
        n.append((7 * math.cos(a), 5 * math.sin(a)))
    extrude([(-14, 3), *o, (14, 3), (7, 3), *n[::-1], (-7, 3)], 10, au, at=(-3, 0, 32.5), bevel=2.0)
    for s in (-1, 1):
        box(8.4, 11, 6.4, st, at=(-3 + s * 10.5, 0, 38.6), bevel=1.6)
        ball(2.2, pale, at=(-3 + s * 10.5, -5.6, 32.5), detail=3)
    tube([(-8, 0, 40), (-5.5, 0, 37), (-3.5, 0, 39.4), (-1, 0, 36.4), (2, 0, 39.6)], 0.9, L.glow('#9FE4FF', 1.1), smooth=False)
    for i in range(5):
        a = 64 - i * 25
        c, q = math.cos(math.radians(a)), math.sin(math.radians(a))
        ray(au if i % 2 else pale, (12 + 24 * c, 23 * q), a, 13 - i * 0.8, 9, 5)


def crest_prism(au, pale, st):
    # one piece: a brass fan stands on the ridge behind the glass and holds six cut stones in the order of the bands
    cx, cz, r = 1, 9.4, 23.2
    at = lambda deg, k: (cx + k * math.cos(math.radians(deg)), cz + k * math.sin(math.radians(deg)))
    turns = [90 + (2.5 - i) * 25.5 for i in range(6)]
    tall = [4.4, 5.6, 6.8, 6.8, 5.6, 4.4]
    edge = []
    for i in range(61):   # the outer edge swells round every stone
        deg = 90 + 80 * (1 - i / 30)
        edge.append(at(deg, r + 1.6 + 1.5 * math.cos(math.radians((deg - 90) / 25.5 * 360 + 180))))
    extrude([(cx - 6, cz), *edge, (cx + 6, cz)], 4.6, au, at=(0, 3, 0), bevel=1.0)
    tube([(x, 0.4, z) for x, z in (at(90 + 78 * (1 - i / 15), r - 6.4) for i in range(31))], 1.3, pale, res=3)
    for deg in (turns[i] + turns[i + 1] for i in range(5)):   # ribs run down between the stones
        (x0, z0), (x1, z1) = at(deg / 2, 11), at(deg / 2, r + 0.6)
        tube([(x0, 0.4, z0), (x1, 0.4, z1)], 1.0, pale, radii=[0.7, 1.1])
        ball(1.7, pale, at=(x1, 0, z1), detail=3)
    for deg in (90 + 82, 90 - 82):   # the fan ends in two knobs that rest on the necks to either side
        x, z = at(deg, r - 2.6)
        ball(3.6, pale, at=(x, 0.5, z), detail=4)
    for deg, hi, col in zip(turns, tall, SPECTRUM):
        x, z = at(deg, r + hi * 0.42)
        set_gem(4.5, hi, rig.gem('cut', col, glow=0.3), au, at=(x, -0.6, z), rot=(0, 90 - deg, 0), sides=8, claws=4)


def crest_guard(au, pale, st):
    # wings of gold sweep up from behind the shield
    for s in (-1, 1):
        for i, (a, ln) in enumerate(((76, 26), (56, 32), (36, 34), (17, 30))):
            ray(au if i % 2 == 0 else pale, (s * (13 + i * 2.6), 18 - i * 1.6), a if s > 0 else 180 - a, ln, 11, 3.4, y=-6 + i * 1.8)
        ball(4.6, au, at=(s * 15, -8, 18), detail=4)
    set_gem(5, 5, st, au, at=(0, -8, 35), sides=8, claws=4)


def flame(at, high, wide, sway, hot):
    """A tongue of fire with volume: a curling orange body, and a yellow core that shows on the side the player sees."""
    x, y, z = at
    path = lambda k, dy: [(x + sway * w * k, y + dy, z + high * h * k) for w, h in ((0, 0), (-0.28, 0.24), (-0.1, 0.55), (0.55, 0.84), (1.0, 1.0))]
    tube(path(1.0, 0), wide, hot[0], radii=[0.72, 1.0, 0.72, 0.3, 0.03], res=8)
    tube(path(0.74, -wide * 0.72), wide * 0.56, hot[1], radii=[0.8, 1.0, 0.76, 0.34, 0.03], res=8)


def crest_fever(au, pale, st):
    # a copper brazier in a brass saddle behind the chimney, and a fire of three tongues in it
    copper = L.worked('#8A3A18', '#D8733C', '#F6A472', edge='#FFDCC0', metal=0.9, rough=0.26, strength=0.05, relief='fine', dirt=0.8)
    hot = (L.ember_glow('#FF7A12', '#D42A02', 0.95), L.ember_glow('#FFF2A8', '#FFB820', 1.0))
    x, z = 14.2, 22.6
    lathe([(11.6, -7.0), (11.2, -2.0), (10.6, 0.6), (6.6, 2.0), (6.0, 3.0), (10.0, 4.6), (12.6, 7.2), (13.2, 9.4), (11.2, 9.6), (9.4, 7.4)], copper, at=(x, 0, z), bevel=0.4)
    torus(10.5, 1.4, au, at=(x, 0, z + 0.4))
    torus(13.0, 1.6, au, at=(x, 0, z + 9.2))
    for i in range(10):   # studs of the rim between the tongues
        a = math.tau * (i + 0.5) / 10
        ball(1.8, pale, at=(x + 13.2 * math.cos(a), 13.2 * math.sin(a), z + 10.6), detail=3)
    a = math.radians(FACING)
    set_gem(3.4, 3.4, st, pale, at=(x + 11.4 * math.sin(a), -11.4 * math.cos(a), z + 5.2), rot=(0, 0, FACING), sides=8, claws=0)
    flame((x - 7.0, 1.0, z + 8.2), 10.6, 5.0, -4.2, hot)
    flame((x + 7.6, 1.0, z + 8.2), 11.4, 5.4, 6.4, hot)
    flame((x + 0.4, -3.0, z + 8.0), 14.0, 6.6, 3.0, hot)
    # a crown of brass for the mouth of the chimney
    lathe([(8.2, -3.0), (9.4, -2.4), (9.4, 1.8), (8.4, 2.4)], au, at=(-9.0, 0, 37.0), rot=(0, -4, 0), bevel=0.3)
    for i in range(8):
        a = math.radians(FACING - 90) + math.tau * i / 8
        px, py = -9.2 + 9.0 * math.cos(a), 9.0 * math.sin(a)
        cyl(3.9, 5.6, au, r2=0.3, sides=4, bevel=0.3, smooth=False, at=(px, py, 40.4), rot=(0, 0, math.degrees(math.atan2(py, px + 9.2))))
        ball(1.15, pale, at=(px, py, 43.2), detail=3)


def crest_lucky(au, pale, st):
    extrude(clover(20.5), 5.5, au, at=(0, -9.5, 28.6), bevel=1.6)
    extrude(clover(15.6), 5.5, st, at=(0, -11.4, 28.6), bevel=1.6)
    set_gem(3.6, 3.6, rig.gem('ruby', '#E5203F', glow=0.35), pale, at=(0, -15.2, 28.6), sides=8, claws=0)
    for s in (-1, 1):   # a sprig to either side
        for a, ln in ((62, 15), (30, 17)):
            ray(au if a > 40 else pale, (s * 14, 20.5), a if s > 0 else 180 - a, ln, 7, y=-3)


def crest_drill(au, pale, st):
    L.gear(19, 14, 6, au, at=(2, 0, 25), hub=pale)
    set_gem(5.4, 5.4, st, pale, at=(2, -5.4, 25), sides=8, claws=4)
    for x, h in ((-15, 8), (19, 8)):
        crystal(h + 4, 3.2, st, at=(x, 0, 19), rot=(0, x * 1.2, 0), tip=0.5)


BOW = lambda zz: 3.6 * math.sin((zz + 28) / 66 * math.tau * 0.98)   # the bent haft of `lucky`
# stone, collar (height, radius, middle, sides), haft (top, bottom, radius), face (x, radius, points)
FORGE = dict(
    cosmic=('#F0304A', (-37.5, 9.8, 0, 0), (-55, -81, 8.0), (-48.2, 16.6, 12), crest_cosmic),
    starfall=('#7FD4FF', (-38.5, 10.4, 0, 0), (-56, -80, 8.2), (-47.0, 14.2, 8), crest_starfall),
    ember=('#FF7A1E', (-39.0, 10.4, 0, 6), (-58, -81, 8.4), (-47.2, 15.6, 12), crest_ember),
    magnet=('#E8202E', (-40.5, 10.0, 0, 0), (-57, -81, 8.0), None, crest_magnet),
    prism=('#FF5AA0', (-34.5, 10.6, 0, 0), (-58, -81, 8.6), (-47.0, 19.0, 12), crest_prism),
    guard=('#14E08A', (-41.0, 11.0, 0, 8), (-57, -78, 8.8), None, crest_guard),
    fever=('#FF8A1E', (-40.0, 10.8, 0, 0), (-56, -81, 8.0), (-46.4, 18.6, 14), crest_fever),
    lucky=('#14E08A', (-36.5, 10.4, 2.4, 0), (-56, -80, 8.8), None, crest_lucky),
    drill=('#FF9A14', (-37.5, 10.4, 0, 8), (-56, -82, 8.4), None, crest_drill),
)


def forge_parts(name):
    """Three functions that build the parts of steps I, II and III on a staged hammer."""
    stone, (zz, r, x, sides), (z0, z1, hr), face, crest = FORGE[name]
    au, pale, st = gold(), white_gold(), rig.gem('forged', stone, glow=0.4)

    def one():
        band(au, pale, st, zz, r, x, sides)

    def two():
        lattice(pale if name in ('guard', 'fever', 'drill') else au, st, z0, z1, hr, BOW if name == 'lucky' else lambda q: 0.0)
        if face:
            teeth(pale, *face)
        elif name == 'magnet':
            for s in (-1, 1):
                for y in (-8, 0, 8):
                    for q in (-5, 5):
                        o = cyl(3.0, 8, pale, r2=0.2, sides=4, bevel=0.3, smooth=False, at=(-47, y, s * 17.8 + q))
                        o.rotation_euler = (0, math.radians(-90), 0)
        elif name == 'guard':
            for y in (-1, 1):
                for q in (-1, 1):
                    box(8, 9.5, 9.5, au, at=(-43.4, y * 16.8, q * 16.8), bevel=1.8)
                    o = cyl(4.2, 6, pale, r2=0.3, sides=4, bevel=0.4, smooth=False, at=(-49.0, y * 16.4, q * 16.4))
                    o.rotation_euler = (0, math.radians(-90), 0)
        elif name == 'lucky':
            # a raised line round every leaf, a ground point in the heart of each
            tube([(-45.0, y, q) for y, q in clover(23.5)[::2]], 1.5, pale, closed=True, res=3)
            for i in range(4):
                a = math.tau * (i + 0.5) / 4
                o = cyl(3.4, 6, pale, r2=0.3, sides=4, bevel=0.4, smooth=False, at=(-46.6, 13 * math.cos(a), 13 * math.sin(a)))
                o.rotation_euler = (0, math.radians(-90), 0)
        else:   # drill: a bright ring of side cutters behind the bit
            teeth(pale, -18.4, 21.4, 14, 3.4, 3.4)

    return one, two, lambda: crest(au, pale, st)


def forge(name, size=448, samples=40, out=None):
    """The parts alone, cut where the hammer stands in front of them, in three cells of one sheet."""
    root = staged(name)
    scene = bpy.context.scene.collection.objects
    known = set(scene)
    steps = []
    for make in forge_parts(name):
        tops = L.collect(make)
        for o in tops:
            o.parent = root
        steps.append([o for o in scene if o not in known])
        known = set(scene)
    parts = [o for step in steps for o in step]
    for o in scene:
        if o not in parts and o.type in ('MESH', 'CURVE'):
            o.is_holdout = True
    page = Image.new('RGBA', (size * 3, size), (0, 0, 0, 0))
    for i, step in enumerate(steps):
        for j, other in enumerate(steps):
            for o in other:
                o.hide_render = j > i
                o.is_holdout = j < i
        img = frame(root, table.REST, (size, size), samples)
        a = img.getchannel('A')
        img = table.ImageEnhance.Color(img.convert('RGB')).enhance(1.12)
        img.putalpha(a)
        img = table.keyline(img, 1.5, 0.85)
        page.paste(img, (i * size, 0))
        print('FORGE', name, 'I' * (i + 1), 'bounds %', [round(v / size * 100, 1) for v in a.point(lambda v: 255 if v > 8 else 0).getbbox() or (0,)], flush=True)
    out = out or os.path.join(rig.ASSETS, 'hammer', name + '_forge.webp')
    for quality in (84, 76, 68, 60):
        page.save(out, 'WEBP', quality=quality, alpha_quality=85, method=6)
        if os.path.getsize(out) <= 120_000:
            break
    print('FORGE', name, 'quality', quality, os.path.getsize(out), flush=True)


# ---------------------------------------------------------------- rendering
def staged(name):
    MOVES.clear()
    return table.stage(HAMMERS[name])


def frame(root, i, size, samples):
    for move in MOVES:
        move(i)
    return table.shoot(root, i, size, samples)


def turn(name, frames):
    folder = table.frames_dir(name)
    os.makedirs(folder, exist_ok=True)
    root = None
    for i in frames:
        path = os.path.join(folder, '%02d.png' % i)
        if os.path.exists(path):
            continue
        root = root or staged(name)
        frame(root, i, (table.W, table.H), 24).save(path)
        print('FRAME', name, i, flush=True)
    return table.sheet(name, GLOW[name])


def rim(img, px, strength=0.62):
    """The lamp's line along the upper left edge (#FFF2C4), so that a dark hammer stands out on a dark bench."""
    from PIL import ImageChops, ImageFilter
    a = img.getchannel('A')
    inside = a.filter(ImageFilter.MinFilter(3))
    away = ImageChops.offset(a, px, px).filter(ImageFilter.GaussianBlur(px * 0.35))
    line = ImageChops.multiply(ImageChops.subtract(inside, away), a).filter(ImageFilter.GaussianBlur(0.7))
    light = Image.new('RGBA', img.size, (255, 242, 196, 0))
    light.putalpha(ImageChops.multiply(line.point(lambda v: int(v * strength)), a))
    out = img.copy()
    out.alpha_composite(light)
    return out


def bench(name, size=448, samples=48, out=None, at=table.REST):
    """turntable.bench, with the moving parts of a hammer in their place."""
    shot = frame(staged(name), at, (size, size), samples)
    img = table._dress(rim(shot, max(2, round(size / 110))), GLOW[name], False)
    out = out or os.path.join(rig.ASSETS, 'hammer', name + '.webp')
    img.save(out, 'WEBP', quality=84, alpha_quality=90, method=6)
    k = size / table.SPAN
    alpha = img.getchannel('A')
    seen = alpha.point(lambda v: 255 if v > 8 else 0).getbbox()
    solid = alpha.point(lambda v: 255 if v > 160 else 0).crop((0, int((54 - 12) * k), size // 2, int((54 + 12) * k))).getbbox()
    grey = img.convert('RGB').convert('L')
    lit = sum(1 for g, v in zip(grey.get_flattened_data(), alpha.get_flattened_data()) if v > 200 and g > 245)
    area = sum(1 for v in alpha.get_flattened_data() if v > 200)
    print('BENCH', name, 'bounds %', [round(v / size * 100, 1) for v in seen], 'face %.1f' % (80 - solid[0] / k),
          'above 245: %.1f %%' % (100 * lit / area), os.path.getsize(out), flush=True)
    return img


def main(args):
    job, names = args[0], args[1:]
    frames = range(table.FRAMES)
    if '--frames' in names:
        i = names.index('--frames')
        lo, hi = names[i + 1].split('-')
        frames = range(int(lo), int(hi) + 1)
        del names[i:i + 2]
    for name in names or HAMMERS:
        if job == 'turn':
            turn(name, frames)
        elif job == 'look':
            os.makedirs(table.SCRATCH, exist_ok=True)
            bench(name, 336, 10, os.path.join(table.SCRATCH, 'look_%s.webp' % name))
        elif job == 'forge':
            forge(name)
        elif job == 'forgelook':
            forge(name, 336, 10, os.path.join(table.SCRATCH, 'flook_%s.webp' % name))
        else:
            bench(name)


if __name__ == '__main__':
    main(sys.argv[1:])
