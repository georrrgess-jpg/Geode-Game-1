"""The fourteen hammers: src/assets/hammer/<visual>.webp.

The sprite covers x -80..80, y -134..26 in the game's hammer design space (grip at 0,0,
head centre at 0,-80, striking face towards -x), so src/render/hammerRenderer.ts can slice
it into head, shaft and grip. Heads are modelled around their own centre and must stay
within -28 units below it; anything lower would be cut off by the slicing.

The five looks of the trusty hammer (version 8) are seen from the turntable's camera; `build()` below
is for the older ones.

    python art/hammers.py look wood          # quick preview into GEAR_SCRATCH
    python art/hammers.py bench wood         # src/assets/hammer/wood.webp
    python art/hammers.py dress              # src/assets/hammer/wood-dress.webp, the bands and the sign of the mallet
    python art/hammers.py turn wood          # src/assets/hammer/wood_turn.webp, 16 frames, goes on where it stopped
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402

from mathutils import Matrix  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import turntable as table  # noqa: E402
from hammers_lib import (U, V, ball, box, crystal, cyl, extrude, gear, glow, group, jewel, lathe, metal,  # noqa: E402
                         mottled, rivet, set_gem, torus, tube)

SIZE = 448
HEAD_Z = 26  # head centre above the image centre
SCRATCH = table.SCRATCH


def z(y):
    """Design-space y (down) to model height."""
    return -54 - y


def along_x(obj):
    """Point an object's local Z axis along +X."""
    obj.rotation_euler = (0, math.radians(90), 0)
    return obj


def bar(x, r, length, mat, sides=48, bevel=2.0, zz=0, r2=None):
    """A cylinder lying along the strike axis."""
    return cyl(r, length, mat, at=(x, 0, zz), rot=(0, 90, 0), sides=sides, bevel=bevel, r2=r2,
               smooth=sides > 16)


def studs(mat, pts, r=1.9):
    for p in pts:
        rivet(mat, p, r)


def ring_studs(mat, x, radius, n=8, r=1.8, phase=0.3):
    """Studs around a band on the strike axis."""
    for i in range(n):
        a = math.tau * i / n + phase
        rivet(mat, (x, radius * math.cos(a), radius * math.sin(a)), r)


# ---------------------------------------------------------------- handles
def handle(shaft, wrap, cord, cap, pommel='knob', stone=None, rings=None, spiral=None):
    cyl(5.2, z(-80) - z(2), shaft, at=(0, 0, (z(-80) + z(2)) / 2), bevel=0.5)
    if rings:
        for y in (-40, -48):
            torus(5.6, 1.1, rings, at=(0, 0, z(y)))
    if spiral:
        pts = [(5.7 * math.cos(i * 0.9), 5.7 * math.sin(i * 0.9), z(-33) + i * 0.62) for i in range(40)]
        tube(pts, 0.85, spiral)
    # leather grip with a crossed cord
    lathe([(6.2, z(1)), (7.0, z(-4)), (6.3, z(-14)), (6.8, z(-24)), (6.2, z(-29))], wrap)
    for sign in (1, -1):
        pts = []
        for i in range(56):
            a = sign * i * 0.55 + (0 if sign > 0 else math.pi)
            y = 0 - i * 0.52
            pts.append((7.0 * math.cos(a), 7.0 * math.sin(a), z(y)))
        tube(pts, 0.9, cord)
    for y in (-32, 2):
        cyl(8.2, 5.4, cap, at=(0, 0, z(y)), bevel=1.6)
        torus(8.4, 0.9, cap, at=(0, 0, z(y)))
    if pommel == 'spike':
        cyl(7.0, 4.5, cap, at=(0, 0, z(7)), bevel=1.2)
        cyl(0.6, 14, cap, at=(0, 0, z(16.5)), r2=5.8, sides=8, smooth=False, bevel=0.5)
    elif pommel == 'gem':
        lathe([(4.6, z(4)), (8.6, z(9)), (8.0, z(15)), (4.0, z(19)), (1.6, z(21))], cap)
        set_gem(4.6, 5.0, stone, cap, at=(0, -8.0, z(11.5)), claws=4)
    else:
        lathe([(5.0, z(4)), (9.0, z(9)), (9.2, z(14)), (6.0, z(19)), (2.0, z(21))], shaft)
        torus(9.2, 1.2, cap, at=(0, 0, z(11.5)))


def socket(mat, trim, r=9.5, top=-12, bottom=-27):
    """The eye of the head, where the haft goes in."""
    cyl(r, top - bottom, mat, at=(0, 0, (top + bottom) / 2), bevel=1.6)
    torus(r + 0.4, 1.5, trim, at=(0, 0, bottom + 2))


# ---------------------------------------------------------------- the trusty hammer (version 8)
# Heads are modelled round the origin, the haft runs down to z -97. The camera of art/turntable.py
# looks from 18 degrees above, so that lands where the game expects the foot of the grip.
OAK = ('#8A4416', '#DB8C40', '#FFC277')
WALNUT = ('#3A1B0C', '#7A4220', '#A9672F')
IRON = ('#3A4A6A', '#6F87B0', '#A3B8DC')


def haft(mat, r=5.0, top=6, belly=6.4, foot=7.6, end=-97):
    """A turned haft: slim under the head, a belly for the palm, a swell that stops the hand."""
    return lathe([(r, top), (r, -30), (r + 0.3, -46), (belly, -66), (belly - 0.5, -80), (foot, -91), (foot - 0.4, end + 2),
                  (foot - 2.2, end)], mat, bevel=0.8)


def grow(k):
    """Scale what is built so far (the head) about its middle; the haft comes after."""
    g = group([o for o in bpy.context.scene.collection.objects if o.parent is None and o.type in ('MESH', 'CURVE', 'EMPTY')])
    g.scale = (k, k, k)


def collar(mat, zz, r, h, lips=None):
    cyl(r, h, mat, at=(0, 0, zz), bevel=1.0)
    if lips:
        for s in (-1, 1):
            torus(r + 0.2, 0.9, lips, at=(0, 0, zz + s * h * 0.42))


def seam(mat, z0, z1, r, n, yaw=-62):
    """Cross stitches that close a leather grip, on the side the camera sees."""
    a0 = math.radians(yaw)
    for i in range(n):
        zz = z0 + (z1 - z0) * (i + 0.5) / n
        h = abs(z1 - z0) / n * 0.62
        for s in (-1, 1):
            pts = [((r + b) * math.cos(a0 + s * k), (r + b) * math.sin(a0 + s * k), zz + k * h / 0.24)
                   for k, b in ((-0.24, -0.1), (0, 0.75), (0.24, -0.1))]
            tube(pts, 0.55, mat)


def staple(mat, x, zz, r, length, tilt):
    """A flat copper staple bent over a drum: a bar with both legs driven in."""
    a = math.radians(tilt)
    pts = []
    for k in (-0.5, -0.47, -0.25, 0, 0.25, 0.47, 0.5):
        dx, dz = math.cos(a) * length * k, math.sin(a) * length * k
        px, pz = x + dx, zz + dz
        out = 1.7 if abs(k) < 0.49 else -2.5
        pts.append((px, -math.sqrt(max(1, r * r - pz * pz)) - out, pz))
    t = tube(pts, 2.6, mat)
    t.data.bevel_resolution = 6
    for q in (pts[1], pts[-2]):
        ball(3.4, mat, at=(q[0], q[1] + 0.3, q[2]), detail=4)


def rune_lines(r=24.9):
    """The sign of the mallet, a point with two wings, laid on the cheek of the barrel that the camera sees."""
    def on(x, q):
        return (x, -math.sqrt(r * r - q * q), q)
    lines = [[(-4, -13), (-4, 0), (-4, 14)], [(-13, 4.5), (-8.5, 9.5), (-4, 14), (0.5, 9.5), (5, 4.5)], [(-12, -9.5), (-8, -5.2), (-4, -1), (0, -5.2), (4, -9.5)]]
    return [[on(x, q) for x, q in line] for line in lines]


def wood(dress=0):
    """dress 1: the copper bands of an early Power; 2: a sign cut in and filled with amber as well (and no staples)."""
    # a shade browner than the grip, so that the copper on it reads as metal
    oak = L.worked('#662F11', '#B66E2F', '#E8A55E', edge='#FFD9A0', grain='z', rings=True, rough=0.36, coat=0.5, strength=0.12, wear=0.6)
    ash = L.worked('#B98350', '#E2B47C', '#F7DAAC', grain='z', rough=0.36, coat=0.5, strength=0.08, scale=1.4)
    copper = L.worked('#E08A6C', '#FFC4AC', '#FFE8DE', edge='#FFF6F0', metal=1.0, rough=0.16, wear=0.8, dirt=0.15)
    hide = L.worked('#4A2412', '#8A4A24', '#A8643A', edge='#D99A66', rough=0.55, coat=0.15, relief='pebble', strength=0.3)
    thread = L.worked('#C9A877', '#F2DDB4', '#FFF0D0', rough=0.6, coat=0, wear=0, dirt=0.4)
    dark = rig.material('split', '#1E0D06', rough=0.8)
    head = along_x(lathe([(20.4, -36), (22.4, -33.5), (24.2, -20), (24.8, 0), (24.2, 20), (22.4, 33.5), (20.4, 36)], oak,
                         bevel=2.0, sides=96))
    if dress > 1:
        cuts = []
        for line in rune_lines():
            t = tube(line, 3.9, dark, res=6, smooth=False)
            bpy.context.view_layer.update()
            me = bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            cuts.append(L.link(bpy.data.objects.new('cut', me)))
            bpy.data.objects.remove(t, do_unlink=True)
            cuts[-1].data.materials.clear()
            cuts[-1].data.materials.append(dark)
        L.carve(head, cuts)
        amber = rig.material('amber', '#FF9A1E', rough=0.12, emit='#FF7A08', emit_strength=0.55, coat=1.0)
        for line in rune_lines():  # set in deep: a dark rim of burnt wood is left all round it
            tube([(x, y + 1.7, q) for x, y, q in line], 2.2, amber, res=6, smooth=False)
    # one split along the cheek, mended
    if dress < 2:
        line = [(-34, 3), (-26, 5.2), (-17, 2.6), (-8, 4.4), (0, 1.0), (7, 2.4)]
        cut = [(x, -math.sqrt(24.8 ** 2 - q * q) - 0.2 + abs(x) * 0.03, q) for x, q in line]
        groove = tube(cut, 2.6, dark, radii=[1.7, 1.6, 1.5, 1.3, 0.9, 0.1], res=4)
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(groove.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        solid = L.link(bpy.data.objects.new('cut', me))
        bpy.data.objects.remove(groove, do_unlink=True)
        solid.data.materials.clear()
        solid.data.materials.append(dark)
        L.carve(head, [solid])
        for x, q, a in ((-27, 4.8, 82), (-15.5, 3.4, 99), (-4.5, 3.0, 84)):
            if not (dress and x < -20):  # the front hoop holds that end now
                staple(copper, x, q, 24.6, 19, a)
    # a hoop at the back end, and a deep collar where the haft goes in
    along_x(lathe([(23.4, 24), (24.9, 24.6), (24.6, 31.4), (22.6, 32)], copper, bevel=0.5, sides=96))
    if dress:
        # two broad hoops, turned up at both lips, shrunk on and riveted
        for x0, x1, r in ((-33.2, -21.6, 23.9), (19.6, 32.4, 24.3)):
            m = (x0 + x1) / 2
            along_x(lathe([(r - 2.4, x0), (r + 2.0, x0 + 0.3), (r + 2.5, x0 + 1.5), (r + 1.5, x0 + 2.8), (r + 1.7, m), (r + 1.5, x1 - 2.8),
                           (r + 2.5, x1 - 1.5), (r + 2.0, x1 - 0.3), (r - 2.4, x1)], copper, bevel=0.4, sides=96))
            ring_studs(copper, m, r + 1.7, 12, 2.1, 0.13)
    # rope-tight iron-age joinery: haft through the head, wedge of dark wood, a copper pin
    wedge = L.worked(*WALNUT, grain='z', rough=0.4, coat=0.4)
    cyl(8.6, 6, ash, at=(0, 0, 25.6), bevel=1.4)
    box(12.5, 3.4, 9, wedge, at=(0, 0, 28), rot=(0, 0, 35), bevel=0.8, taper=(1.15, 1.3))
    cyl(10.2, 9, copper, at=(0, 0, -27), bevel=1.6)
    for zz in (-24.2, -30.8):
        torus(10.4, 1.4, copper, at=(0, 0, zz))
    for s in (-1, 1):
        cyl(2.5, 3, copper, at=(17 * s + 3, -21.6 + 2, -9 * s - 3), rot=(90, 0, 0), bevel=0.8) if s > 0 else None
    grow(1.045)
    haft(ash)
    L.binding(-86, -52, 7.2, 6.4, 6.8, hide)
    seam(thread, -84, -54, 7.6, 7)
    for zz in (-51, -87):
        torus(7.0 if zz > -60 else 8.0, 1.3, hide, at=(0, 0, zz))
    # a loop of cord to hang it by
    cyl(2.2, 17, copper, at=(0, 0, -93), rot=(90, 0, 20), bevel=0.6)


def iron():
    forged = L.worked(*IRON, edge='#E2ECFA', metal=0.85, rough=0.36, coat=0.0, relief='hammered', strength=1.0, wear=0.9,
                      dirt=0.6)
    bright = L.worked('#9DB6DC', '#CFE1FC', '#F2F8FF', metal=0.55, rough=0.34, coat=0.35, relief='brushed', strength=0.05)
    band = L.worked('#5A6A84', '#9DB0CC', '#C4D3EA', edge='#FFFFFF', metal=0.9, rough=0.32, relief='hammered', strength=0.25)
    oak = L.worked('#2A140A', '#5E331A', '#84502A', grain='z', rough=0.38, coat=0.5, strength=0.12)
    hide = L.worked('#143458', '#2A66A4', '#3E82C4', edge='#A6D0F2', rough=0.55, coat=0.15, relief='pebble', strength=0.3)
    stone = rig.gem('sapphire', '#2F86F0', glow=0.35)
    # the eye block, waisted, and a flared octagonal face worn bright by work
    box(31, 33, 37, forged, bevel=5)
    L.cyl(16.5, 13, forged, at=(-19, 0, 0), rot=(0, 90, 0), r2=14.5, sides=8, bevel=1.6, smooth=False).rotation_euler = (
        math.radians(22.5), math.radians(90), 0)
    for x, r, r2, d, m in ((-29.5, 23.5, 15, 10, forged), (-37.5, 23.5, 23.5, 7, forged), (-42.0, 21.5, 23.0, 3.4, bright)):
        o = cyl(r, d, m, at=(x, 0, 0), r2=r2, sides=8, bevel=1.5, smooth=False)
        o.rotation_euler = (0, math.radians(90), 0)
        o.data.transform(Matrix.Rotation(math.radians(22.5), 4, 'Z'))
    # the pick: a drooping beak, ground bright along its edge
    beak = [(12, 14), (24, 14.5), (36, 10), (46, 0), (51, -13), (52, -20), (46, -12), (37, -6), (26, -7), (12, -12)]
    extrude(beak, 17, forged, bevel=5)
    edge = [(38, 9.5), (46.4, 1), (51.8, -12.5), (53, -21.5), (49.5, -15.5), (44, -6), (38, 1)]
    extrude(edge, 8, bright, bevel=2.6)
    # straps over the eye, riveted, and the maker's stamp: a cut gem in a struck shield
    for zz in (14.6, -14.6):
        box(34.6, 36.6, 5.6, band, at=(0, 0, zz), bevel=1.6)
        for x in (-12.5, 12.5):
            ball(2.3, bright, at=(x, -18.4, zz), scale=(1, 0.7, 1), detail=3)
    stamp = [(0, 9.5), (7.5, 5.5), (7.5, -3), (0, -9.5), (-7.5, -3), (-7.5, 5.5)]
    extrude(stamp, 3.2, band, at=(0, -16.8, 0), bevel=1.0)
    jewel(5.0, 5.8, stone, at=(0, -18.4, 0), sides=6)
    # haft wedged through the top
    cyl(9.5, 5, band, at=(0, 0, 20), bevel=1.4)
    cyl(6.6, 6, oak, at=(0, 0, 23), bevel=1.2)
    box(10, 2.4, 6, bright, at=(0, 0, 25.6), rot=(0, 0, 30), bevel=0.7)
    collar(band, -24, 9.2, 9, bright)
    grow(1.065)
    haft(oak)
    cyl(8.0, 9, band, at=(0, 0, -92), bevel=1.6)
    torus(8.0, 1.0, bright, at=(0, 0, -88))
    L.binding(-86, -50, 7.0, 6.2, 5.6, hide)
    torus(6.9, 1.4, band, at=(0, 0, -49))
    ball(3.4, bright, at=(0, 0, -96.5), scale=(1, 1, 0.5), detail=3)


def leaf(mat, r, x, phi, heading, size):
    """A chased leaf lying on the curve of a drum: low at its edge, folded up along the midrib."""
    h = math.radians(heading)

    def on(along, across, lift):
        u = (along * math.cos(h) - across * math.sin(h)) * size
        w = (along * math.sin(h) + across * math.cos(h)) * size
        return V(*L.around(r, x + u, phi + math.degrees(w / r), lift))

    bm = bmesh.new()
    steps = [(0, 0.12, 0.7), (1.6, 2.1, 1.5), (3.8, 3.1, 2.0), (6.2, 2.6, 1.9), (8.4, 1.3, 1.4), (10.4, 0.08, 0.5)]
    rows = [[bm.verts.new(on(t, k * wide, lift)) for k, lift in
             ((-1, -0.6), (-0.96, 0.7), (-0.5, 0.75 * up + 0.3), (0, up + 0.5), (0.5, 0.75 * up + 0.3), (0.96, 0.7), (1, -0.6))]
            for t, wide, up in steps]
    for p, q in zip(rows, rows[1:]):
        for i in range(6):
            bm.faces.new((p[i], p[i + 1], q[i + 1], q[i]))
    return L.mesh_obj('leaf', bm, mat, True)


def vine(mat, shine, r, x0, x1, phi0, sway, turns, n, girth=1.2):
    """A vine chased round a drum: a wandering stem, a leaf at every bend, berries between."""
    def stem(t):
        return x0 + (x1 - x0) * t, phi0 + sway * math.sin(t * math.tau * turns)

    tube([L.around(r, *stem(i / 24), 0.5) for i in range(25)], girth, mat, res=4)
    for i in range(n):
        x, phi = stem((i + 0.6) / n)
        side = 1 if i % 2 else -1
        leaf(shine, r, x, phi, 62 * side, 1.0)
        bx, bp = x + 1.2, phi - side * 13
        tube([L.around(r, x, phi, 0.4), L.around(r, x + 2, phi - side * 7, 0.6), L.around(r, bx, bp, 0.6)], 0.65, mat, res=3)
        ball(1.7, shine, at=L.around(r, bx, bp, 0.9), detail=3)


def struck_face(x, r, mat, shine, points=0):
    """The striking face: a worn plate in a rim, with a ring (and rays) cut into it."""
    torus(r, 1.3, shine, at=(x, 0, 0), rot=(0, 90, 0))
    torus(r * 0.62, 0.8, shine, at=(x, 0, 0), rot=(0, 90, 0))
    cyl(r * 0.3, 1.6, shine, at=(x - 0.4, 0, 0), rot=(0, 90, 0), bevel=0.7)
    for i in range(points):
        a = math.tau * i / points
        c, q = math.cos(a), math.sin(a)
        tube([(x - 0.1, c * r * 0.34, q * r * 0.34), (x - 0.1, c * r * 0.58, q * r * 0.58)], 1.1, shine, radii=[1.2, 0.35], res=2)


def brass():
    cast = L.worked('#8E5414', '#F0AE40', '#FFCF70', edge='#FFF4C8', metal=0.88, rough=0.3, coat=0.2, strength=0.05,
                    relief='fine', wear=0.8, dirt=0.85, soot='#2A1206')
    ground = L.worked('#3C1E08', '#7C4A18', '#935E22', edge='#FFE09A', metal=1.0, rough=0.45, relief='pebble', strength=0.25,
                      dirt=0.85, soot='#1E0C04')
    shine = L.worked('#D8983A', '#FFD678', '#FFEBB0', edge='#FFF8DC', metal=0.88, rough=0.22, coat=0.3, strength=0)
    walnut = L.worked(*WALNUT, edge='#D8924A', grain='z', rough=0.38, coat=0.5, strength=0.1)
    hide = L.worked('#0E3B2A', '#1F6B49', '#2E8A5E', edge='#7CC79C', rough=0.5, coat=0.2, relief='pebble', strength=0.3)
    teal = rig.gem('teal', '#19CDB6', glow=0.3)
    # a round drum with a darker, chased field between two bright mouldings
    bar(-3, 18.0, 38, ground, sides=72, bevel=1.0)
    for x, r, d, m in ((-23.5, 22.4, 5, cast), (-29.5, 19.6, 9, cast), (-37.5, 23.8, 9, cast), (-43.2, 21.2, 3.6, shine),
                       (17.5, 22.0, 5, cast), (23, 16.4, 8, cast)):
        bar(x, r, d, m, sides=72, bevel=1.8)
    for x, r in ((-26.8, 20.4), (-20.4, 19.2), (14.4, 19.2), (20.6, 19.0)):
        torus(r, 1.1, shine, at=(x, 0, 0), rot=(0, 90, 0))
    # ball peen at the back
    along_x(L.smooth_lathe([(11, 25), (10.4, 28), (15.8, 32), (17.8, 37.5), (15.8, 43.5), (10, 47.7), (4.5, 49.2), (0.1, 49.6)], shine))
    torus(12.2, 1.6, cast, at=(27.5, 0, 0), rot=(0, 90, 0))
    for phi in (12, 78, 192, 282):
        vine(cast, shine, 18.0, -19, 12, phi, 11, 1.1, 4)
    struck_face(-45.2, 17.5, cast, shine)
    # two rivets with teal glass, either side of the eye
    for x in (-14.5, 8.5):
        cyl(5.4, 6, cast, at=(x, -16.2, -12.0), rot=(62, 0, 0), bevel=1.2)
        ball(4.1, teal, at=(x, -18.4, -13.2), scale=(1, 0.8, 1), detail=4)
        torus(4.4, 1.0, shine, at=(x, -18.1, -13.0), rot=(62, 0, 0))
    # stepped finial where the haft comes through
    L.smooth_lathe([(11.4, 17), (11.8, 20), (9.0, 22.4), (9.4, 24.6), (5.4, 27), (6.8, 30.4), (4.6, 33.8), (0.1, 35)], cast)
    torus(9.8, 0.9, shine, at=(0, 0, 23.6))
    collar(cast, -23.5, 9.6, 9, shine)
    grow(1.1)
    haft(walnut)
    L.binding(-85, -51, 7.0, 6.2, 5.8, hide)
    collar(cast, -48.5, 7.2, 5, shine)
    L.smooth_lathe([(2, -97.6), (6.4, -96.6), (8.9, -93), (9.2, -89), (7.6, -85.5)], cast)
    torus(8.8, 0.9, shine, at=(0, 0, -88.6))


def gold():
    au = L.worked('#A85C0A', '#FFBA2C', '#FFD65E', edge='#FFF6CC', metal=0.85, rough=0.27, coat=0.3, relief='fine', strength=0.04,
                  wear=0.85, dirt=0.85, soot='#3A1604')
    pale = L.worked('#E8AE40', '#FFE48C', '#FFF4C4', edge='#FFFFFF', metal=0.85, rough=0.2, coat=0.3, strength=0)
    core = L.worked('#2E1408', '#74401E', '#A5622E', grain='z', rings=True, rough=0.34, coat=0.6, strength=0.1, scale=1.2,
                    dirt=0.5)
    hide = L.worked('#5C0E12', '#A51F26', '#C63A3A', edge='#F08A78', rough=0.48, coat=0.25, relief='pebble', strength=0.3)
    ruby = rig.gem('ruby', '#E5203F', glow=0.35)
    # two flared mouths and a cage between them, cut open so the walnut core shows
    cage = along_x(lathe([(22.0, -26), (22.4, -22), (21.6, 0), (22.4, 22), (22.0, 26)], au, sides=96))
    arch = [(-6.2, -9.5), (6.2, -9.5), (6.2, 4)] + [(6.2 * math.cos(math.radians(a)), 4 + 6.2 * math.sin(math.radians(a)))
                                                   for a in range(15, 180, 15)] + [(-6.2, 4)]
    cuts, frames = [], []
    for x in (-15, 15):
        for back in (0, 180):
            cuts.append(extrude([(x + a, b) for a, b in arch], 16, au, at=(0, -22 if not back else 22, 0), bevel=0))
        frames.append([(x + a * 1.1, -math.sqrt(22.2 ** 2 - b * b * 1.1) - 0.1, b * 1.06) for a, b in arch])
    L.carve(cage, cuts)
    along_x(lathe([(18.6, -25), (18.6, 25)], core, sides=72))
    for f in frames:
        tube(f, 1.15, pale, closed=True, res=3)
    for s in (-1, 1):
        o = along_x(lathe([(18, 0), (22.5, 1), (22.8, 5), (20.6, 8.5), (21.4, 13), (25.6, 18), (26.2, 21), (24.6, 23), (21, 23.6)],
                          au, bevel=0.5, sides=72))
        if s < 0:
            o.rotation_euler = (0, math.radians(-90), 0)
        o.location = V(s * 24, 0, 0)
        torus(21.0, 1.3, pale, at=(s * 32.8, 0, 0), rot=(0, 90, 0))
        torus(22.8, 1.0, pale, at=(s * 26.5, 0, 0), rot=(0, 90, 0))
        bar(s * 47.6, 19.6, 2.4, pale, sides=72, bevel=0.9)
        for i in range(12):
            a = math.tau * (i + 0.5) / 12
            ball(2.3 if i % 2 else 1.7, ruby if i % 2 else pale, at=(s * 43.6, 25.6 * math.cos(a), 25.6 * math.sin(a)), detail=3)
    struck_face(-49.2, 16.5, au, pale, 10)
    # the ruby on the cheek, in a rope of gold
    cyl(9.6, 6, au, at=(0, -20.6, 0), rot=(90, 0, 0), bevel=1.4)
    set_gem(6.9, 8.2, ruby, pale, at=(0, -24.2, 0), sides=10, claws=4)
    # scrolls chased over the top of the barrel, a rope along each edge
    for phi in (52, 128, 232, 308):
        for q in (-1, 1):
            pts = []
            for i in range(26):
                a = i / 25 * 2.3 * math.pi
                k = 7.2 * (1 - i / 32)
                pts.append(L.around(21.8, q * (9.2 + k * math.cos(a)), phi + q * k * math.sin(a) * 2.6, 0.3))
            tube(pts, 1.0, pale, radii=[0.45 + 0.75 * i / 25 for i in range(26)], res=3)
            tube([L.around(21.8, q * 16.4, phi, 0.3), L.around(21.8, q * 20, phi + 8, 0.4), L.around(21.8, q * 21.6, phi + 18, 0.3)],
                 1.0, pale, radii=[1.1, 0.9, 0.4])
        jewel(2.7, 3.2, ruby, sides=8).matrix_world = Matrix.Translation(V(*L.around(21.8, 0, phi, 0.4))) @ \
            Matrix.Rotation(math.radians(-phi), 4, 'X')
    # the crown: a band and five points, a ruby on each
    L.smooth_lathe([(11, 19), (13, 21), (11.6, 23.6), (12.2, 25.6), (12.4, 27)], au)
    torus(12.4, 1.1, pale, at=(0, 0, 21.8))
    for i in range(7):
        a = math.tau * i / 7 + 0.35
        c, q = math.cos(a), math.sin(a)
        tip = 41
        tube([(12.0 * c, 12.0 * q, 24.5), (12.6 * c, 12.6 * q, 31), (14.4 * c, 14.4 * q, tip - 2.5)], 3.3, au, radii=[1.25, 0.85, 0.3])
        ball(2.3, ruby if i % 2 else pale, at=(14.6 * c, 14.6 * q, tip - 1.6), detail=3)
        ball(1.5, pale, at=(12.9 * math.cos(a + 0.45), 12.9 * math.sin(a + 0.45), 25.8), detail=3)
    ball(9.6, hide, at=(0, 0, 26), scale=(1, 1, 0.75), detail=4)
    collar(au, -25, 10.4, 9, pale)
    grow(1.02)
    haft(core)
    L.binding(-84, -51, 7.0, 6.2, 6.6, hide)
    pts = []
    for i in range(61):
        zz = -83 + i * 0.52
        a = -zz / 6.6 * math.tau + 0.3
        r = 7.5 - i * 0.012
        pts.append((r * math.cos(a), r * math.sin(a), zz))
    tube(pts, 0.75, pale, res=4)
    collar(au, -48, 7.6, 6, pale)
    lathe([(7.6, -83.5), (9.4, -86), (9.6, -91), (6.6, -95.6), (2.4, -97.4)], au, bevel=0.5)
    torus(9.4, 1.0, pale, at=(0, 0, -86.4))
    ball(3.0, ruby, at=(-3.6, -8.6, -90), detail=4)


def plasma():
    au = L.worked('#A85C0A', '#FFB62E', '#FFD262', edge='#FFF6CC', metal=0.85, rough=0.27, coat=0.3, strength=0, dirt=0.85,
                  soot='#2A1006')
    white = L.worked('#C8B48C', '#F2E6CC', '#FFFDF2', edge='#FFFFFF', metal=0.85, rough=0.24, coat=0.3, strength=0)
    ebon = L.worked('#1A0E08', '#4A2A1A', '#6E4228', edge='#B07A4C', grain='z', rough=0.3, coat=0.7, strength=0.1)
    teal = rig.gem('teal', '#1FD6C4', glow=0.5)
    coil = L.ember_glow('#B4FFF0', '#06B8A0', 1.25)
    heart = L.ember_glow('#FFFFFF', '#35E6CC', 1.3)
    deep = rig.material('deep', '#04282C', rough=0.6, emit='#0A8C84', emit_strength=0.28)
    glass = rig.material('glass', '#D6FFF6', rough=0.02, transmission=1.0, ior=1.18, coat=1.0)
    # end caps: a heavy face in front, a stepped cap behind; the drum swells between them like a lantern
    for x, r, d, m in ((-29.5, 18.6, 8, au), (-37.5, 22.0, 8, au), (-42.8, 19.6, 3, white),
                       (29, 18.6, 7, au), (34.4, 15, 5, au), (38.4, 11, 4, white)):
        bar(x, r, d, m, sides=72, bevel=1.7)
    struck_face(-44.4, 16.4, au, white, 6)
    for x, r in ((-25.4, 18.4), (25.4, 18.4), (-33.4, 18.2)):
        torus(r, 1.3, white, at=(x, 0, 0), rot=(0, 90, 0))
    along_x(lathe([(8, 40), (8.6, 43), (5.4, 46.5), (1, 48)], teal))
    # the glass drum and the light in it: a dark core carries three coils, a spark sits in the middle
    swell = [(17.4 + 9.2 * math.cos(math.pi / 2 * (i - 8) / 8), -25 + 50 * i / 16) for i in range(17)]
    drum = along_x(lathe(swell, glass, sides=96))
    drum.visible_shadow = False
    along_x(lathe([(7.5, -25), (6.0, -12), (5.0, 0), (6.0, 12), (7.5, 25)], deep))
    for x, r in ((-13.5, 13.4), (0, 16.2), (13.5, 13.4)):
        torus(r, 1.9, coil, at=(x, 0, 0), rot=(0, 90, 10))
        torus(r - 2.6, 1.0, au, at=(x, 0, 0), rot=(0, 90, 10))
        torus(6.6, 1.5, heart, at=(x, 0, 0), rot=(0, 90, 0))
    for a in range(45, 360, 90):
        t = math.radians(a)
        tube([(x, r * math.cos(t), r * math.sin(t)) for x, r in ((-25, 8), (-13.5, 11), (0, 13.6), (13.5, 11), (25, 8))], 0.75, white,
             res=4)
    # the cage: six ribs outside the glass, a claw at the middle of each
    for a in (0, 60, 120, 180, 240, 300):
        t = math.radians(a)
        y, q = math.cos(t), math.sin(t)
        tube([(x, (r + 0.6) * y, (r + 0.6) * q) for r, x in swell[::2]], 1.6, au, radii=[1.5, 1.1, 0.9, 0.85, 0.85, 0.85, 0.9, 1.1, 1.5],
             res=4)
        ball(2.7, white, at=(0, -27.4 * y, 27.4 * q), detail=3)
    # two horns of white gold hold a spark of teal above the drum
    for s in (-1, 1):
        tube([(s * 4, 0, 27), (s * 9.5, 0, 30), (s * 8.5, 0, 36), (s * 4, 0, 40)], 2.2, white, radii=[1.4, 1.2, 0.8, 0.25])
    lathe([(9, 24), (10, 27), (6, 30)], au, bevel=0.5)
    crystal(11, 3.8, teal, at=(0, 0, 28.5), tip=0.45)
    collar(au, -26, 10.0, 8, white)
    grow(0.98)
    haft(ebon)
    # no leather here: a fluted grip of black walnut, held by rings of white gold
    for i in range(12):
        t = math.tau * i / 12
        tube([(6.2 * math.cos(t), 6.2 * math.sin(t), -55), (7.0 * math.cos(t), 7.0 * math.sin(t), -68),
              (7.2 * math.cos(t), 7.2 * math.sin(t), -84)], 1.5, ebon, radii=[0.7, 1, 0.8], res=4)
    for zz, r in ((-34, 5.6), (-38, 5.7), (-42, 5.8), (-54, 7.2), (-69.5, 8.4), (-85, 8.3)):
        torus(r, 1.35, white, at=(0, 0, zz))
    lathe([(7.4, -86), (8.8, -89), (8.4, -93), (5, -96.6), (2, -97.4)], au, bevel=0.5)
    ball(3.2, teal, at=(-3.2, -7.8, -90.5), detail=4)


# ---------------------------------------------------------------- the special hammers
def magnet():
    chrome = metal('#DCE8FA', 0.1)
    navy = metal('#2458D8', 0.2, 'brushed', 0.1)
    copper = metal('#FF8A45', 0.22)
    red = L.enamel('#C4001E', rough=0.14, emit=0.02)
    gem = rig.gem('blue', '#1FA8FF', glow=0.7)
    spark = glow('#7FE6FF', 4.5)
    # a great horseshoe magnet arching over the dynamo
    outer, inner = [], []
    for i in range(25):
        a = math.pi - math.pi * i / 24
        outer.append((31 * math.cos(a), 17 + 34 * math.sin(a)))
        inner.append((15.5 * math.cos(a), 17 + 18 * math.sin(a)))
    extrude(outer + inner[::-1], 17, red, at=(0, 2, 0), bevel=4.5)
    tube([(-26, -8, 24), (-18, -8, 40), (0, -8, 46), (18, -8, 40), (26, -8, 24)], 1.0, chrome, radii=[.3, 1, 1, 1, .3])
    for s in (-1, 1):
        box(16.5, 19, 10, chrome, at=(s * 23.2, 2, 14), bevel=2.6)
        for zz in (11.5, 16.5):
            box(17.6, 20, 1.6, navy, at=(s * 23.2, 2, zz), bevel=0.6)
    # dynamo barrel wound with copper
    bar(0, 17, 52, navy, bevel=2)
    for x in (-18, -12.5, -7, 7, 12.5, 18):
        torus(18.0, 2.7, copper, at=(x, 0, 0), rot=(0, 90, 0))
    for s in (-1, 1):
        bar(s * 29, 20, 8, chrome, bevel=2.2)
        bar(s * 36.4, 23.5, 8, chrome, bevel=3.2)
        torus(19, 1.7, red, at=(s * 40.6, 0, 0), rot=(0, 90, 0))
        ring_studs(navy, s * 36.4, 23.6, 8, 2.0)
    bar(-41.4, 15, 2.4, navy, bevel=0.8)
    box(19, 40, 40, chrome, bevel=7)
    set_gem(8.4, 8.4, gem, navy, at=(0, -21.5, 0), claws=4)
    # arcing charge between the poles
    for pts in ([(-15, -9, 17), (-7, -10, 25), (-2, -10, 18), (5, -10, 29), (9, -10, 21), (15, -9, 17)],
                [(-13, -9, 27), (-6, -10, 33), (1, -10, 30), (7, -10, 35), (13, -9, 28)]):
        tube(pts, 1.05, spark, smooth=False)
    socket(navy, chrome, 10.5, -17, -27)
    return dict(shaft=chrome, wrap=L.leather('#1846B0'), cord=metal('#FF5468', 0.25), cap=red, pommel='gem',
                stone=gem, spiral=copper)


def feather(x, zz, angle, length, width, mat, depth=5, y=8):
    pts = [(0, -width * 0.35), (length * 0.55, -width * 0.6), (length * 0.9, -width * 0.3), (length, 0.6),
           (length * 0.82, width * 0.45), (length * 0.4, width * 0.55), (0, width * 0.4)]
    a = math.radians(angle)
    c, s = math.cos(a), math.sin(a)
    extrude([(px * c - pz * s, px * s + pz * c) for px, pz in pts], depth, mat, at=(x, y, zz), bevel=1.6)


def guard():
    au = metal('#FFC93A', 0.15, coat=0.5)
    pale = metal('#FFF0A8', 0.1)
    emerald = rig.gem('emerald', '#08D878', glow=0.4)
    jade = L.enamel('#0AA862', rough=0.1, emit=0.06)
    ivory = L.enamel('#DFFBEA', rough=0.18, emit=0.06)
    # wings sweeping out and up: gold flight feathers under ivory coverts
    for s in (-1, 1):
        for i, (ang, length) in enumerate(((68, 36), (50, 45), (32, 47), (14, 40), (-4, 30))):
            a = ang if s > 0 else 180 - ang
            x, zz = s * (17 - i), 17 - i * 4.5
            feather(x, zz, a, length, 11.5, au if i % 2 == 0 else pale, y=12 + i * 1.5)
            c, sn = math.cos(math.radians(a)), math.sin(math.radians(a))
            feather(x + c * 3, zz + sn * 3, a, length * 0.6, 7, ivory, depth=3.5, y=7 + i)
    bar(0, 17, 66, jade, sides=8, bevel=3)
    for s in (-1, 1):
        bar(s * 24, 19.5, 6, au, sides=8, bevel=1.6)
        bar(s * 36, 22.5, 10, au, sides=8, bevel=3)
        bar(s * 42.0, 18, 3, pale, sides=8, bevel=1)
        set_gem(7, 7, emerald, au, at=(s * 44.0, 0, 0), rot=(0, 0, 90 * s), claws=4)
    # the aegis shield
    def shield(k):
        pts = [(-20, 24), (0, 30), (20, 24), (19, 2), (13, -14), (0, -26), (-13, -14), (-19, 2)]
        return [(x * k, zz * k) for x, zz in pts]

    extrude(shield(1.0), 8, au, at=(0, -18, 0), bevel=2.8)
    extrude(shield(0.76), 8, jade, at=(0, -21.5, 0), bevel=2.4)
    set_gem(8.0, 10.5, emerald, pale, at=(0, -26.5, 1), claws=4)
    for x, zz in ((-16, 19), (16, 19), (0, 26), (0, -20)):
        rivet(pale, (x, -23, zz), 2.3)
    for s in (-1, 1):
        tube([(s * 11, -26, 17), (s * 13, -26, 4), (s * 8, -26, -10), (0, -26, -16)], 1.1, pale,
             radii=[1, 1, 0.8, 0.4])
    socket(au, pale, 10.5, -18, -27)
    return dict(shaft=L.wood('#C9B47C', '#FFF2CC', axis='z'), wrap=L.leather('#0C7C54'), cord=au, cap=au,
                pommel='gem', stone=emerald)


def fever():
    forge = metal('#7A2430', 0.32, 'hammered', 0.5)
    black = metal('#3A222C', 0.36, 'hammered', 0.35)
    bronze = metal('#FF9A2A', 0.24, 'grain', 0.15)
    horn = rig.material('horn', '#FFE4B0', rough=0.3, coat=0.8)
    L.mottled(horn, '#C98A58', '#FFF0CC', scale=5, stretch=(1, 1, 4))
    horn_tip = rig.material('horntip', '#5A2410', rough=0.25, coat=0.8)
    lava = glow('#FF7A10', 4.0)
    hot = glow('#FFE060', 5.0)
    fire = glow('#FF3A08', 3.0)
    # curved horns
    for s in (-1, 1):
        pts = [(s * 11, 3, 18), (s * 28, 3, 27), (s * 38, 2, 40), (s * 33, 0, 52)]
        tube(pts, 9.0, horn, radii=[1.0, 0.82, 0.5, 0.05])
        for i, r in ((0.22, 9.2), (0.45, 8.0)):
            x = s * (11 + 28 * i * 1.35)
            torus(r * 0.93, 1.5, bronze, at=(x, 3, 18 + 24 * i), rot=(0, s * (38 + 30 * i), 0))
        rivet(horn_tip, (s * 33.4, 0.2, 51.2), 1.6)
    body = [(-30, 20), (-14, 24), (14, 24), (30, 20), (39, 9), (39, -15), (29, -23), (-30, -23)]
    extrude(body, 37, forge, bevel=4.5)
    # fanged jaw at the striking end
    bar(-32, 24, 9, black, sides=8, bevel=2.6)
    for zz, y in ((15, -7), (0, -13), (-14, -7), (8, 8), (-7, 8)):
        cyl(5.4, 13, horn, at=(-42.0, y, zz), rot=(0, -90, 0), r2=0.3, bevel=0.3)
    bar(-37.0, 17, 2, lava, sides=8, bevel=0.5)
    bar(34, 21, 8, bronze, sides=8, bevel=2)
    for zz in (20.5, -20):
        box(62, 39, 6.5, bronze, at=(1, 0, zz), bevel=2)
        studs(black, [(x, -20.5, zz) for x in (-22, -8, 8, 22)], 2.0)
    # glowing eyes and furnace mouth
    for s in (-1, 1):
        extrude([(-7 * s, 2), (6 * s, 8), (7 * s, 2), (1 * s, -1)], 3, hot, at=(s * 11.5, -19.5, 7), bevel=0.5)
        tube([(s * 3, -21, 8), (s * 12, -22, 14), (s * 21, -20, 14)], 2.6, black, radii=[0.8, 1.2, 0.5])
    extrude([(-17, 1), (-9, -3), (0, -1), (9, -3), (17, 1), (13, -10), (0, -14), (-13, -10)], 3, lava,
            at=(0, -19.5, -2), bevel=0.5)
    for x in (-10, -3.5, 3.5, 10):
        cyl(2.6, 7, horn, at=(x, -21.5, -6), rot=(180, 0, 0), r2=0.2, bevel=0.2)
        cyl(2.2, 5, horn, at=(x + 3.2, -21.5, -13), r2=0.2, bevel=0.2)
    for pts in ([(-27, -19.5, 14), (-23, -19.5, 7), (-26, -19.5, 1), (-21, -19.5, -6), (-24, -19.5, -14)],
                [(27, -19.5, 13), (23, -19.5, 6), (28, -19.5, -1), (22, -19.5, -10), (26, -19.5, -16)],
                [(-6, -19.5, 16), (-2, -19.5, 11), (0, -19.5, 17), (5, -19.5, 13)]):
        tube(pts, 1.15, fire, smooth=False)
    socket(black, bronze, 10.5, -18, -27)
    return dict(shaft=metal('#54202A', 0.35, 'hammered', 0.3), wrap=L.leather('#E0560E'),
                cord=L.leather('#4A1018'), cap=bronze, pommel='spike', spiral=lava)


def prism():
    rose = metal('#F6A890', 0.13, coat=0.6)
    pale = metal('#FFDCCB', 0.09)
    stones = [rig.gem(n, c, glow=g) for n, c, g in (
        ('pink', '#FF2E9A', 0.4), ('rose', '#FF8AD0', 0.45), ('violet', '#9B4CFF', 0.45), ('sky', '#2FC8FF', 0.45),
        ('sun', '#FFD43A', 0.35), ('white', '#F4EEFF', 0.35))]
    rnd = L.seeded(11)

    def rainbow(obj):
        me = obj.data
        me.materials.clear()
        for s in stones:
            me.materials.append(s)
        for p in me.polygons:
            a = math.atan2(p.center.z, p.center.x)
            p.material_index = (int((a / math.tau + 1) * 10) + rnd.choice((0, 0, 1, 3))) % len(stones)
        return obj

    for s in (-1, 1):
        rainbow(crystal(20, 9, stones[0], at=(s * 10, 8, 26), rot=(0, s * 34, 0), sides=6, tip=0.45))
    rainbow(crystal(25, 11, stones[0], at=(0, 8, 29), sides=6, tip=0.45))
    # rose-gold striking caps
    for s in (-1, 1):
        bar(s * 33, 16, 12, rose, bevel=2)
        bar(s * 40, 21.5, 8, rose, sides=8, bevel=2.6)
        torus(17, 1.6, pale, at=(s * 44.2, 0, 0), rot=(0, 90, 0))
        set_gem(8.0, 8.0, stones[0], pale, at=(s * 44.6, 0, 0), rot=(0, 0, 90 * s), claws=4)
    # the great brilliant in its ring of claws
    cyl(29, 20, rose, at=(0, 4, 2), rot=(90, 0, 0), bevel=4)
    rainbow(jewel(30, 29, stones[0], at=(0, -10, 2), sides=10, height=0.6))
    torus(31, 3.6, rose, at=(0, -9, 2), rot=(90, 0, 0), scale=(1, 0.97, 1))
    for i in range(8):
        a = math.tau * (i + 0.5) / 8
        c, s = math.cos(a), math.sin(a)
        tube([(35 * c, -5, 2 + 33 * s), (32 * c, -15, 2 + 30 * s), (24 * c, -18, 2 + 23 * s)], 2.6, pale,
             radii=[1.2, 1.0, 0.35])
    for i in range(8):
        a = math.tau * i / 8
        rivet(stones[5], (31.4 * math.cos(a), -13.2, 2 + 30.4 * math.sin(a)), 2.0)
    socket(rose, pale, 10, -23, -27)
    return dict(shaft=metal('#F6A890', 0.2), wrap=L.leather('#8A1F62'), cord=pale, cap=rose, pommel='gem',
                stone=stones[0], spiral=glow('#FF6FC0', 1.2))


def lucky():
    au = metal('#FFC93A', 0.14, coat=0.5)
    pale = metal('#FFF0A8', 0.1)
    lacquer = L.enamel('#6A2CE0', rough=0.08, emit=0.05)
    L.mottled(lacquer, '#4A14B8', '#8E4CFF', scale=2.2)
    clover = L.enamel('#14D468', rough=0.08, emit=0.22)
    emerald = rig.gem('emerald', '#22F080', glow=0.4)
    amethyst = rig.gem('amethyst', '#B45CFF', glow=0.4)
    along_x(lathe([(17, -30), (19.5, -14), (17.5, 0), (19.5, 14), (17, 30)], lacquer, bevel=2))
    for s in (-1, 1):
        bar(s * 33, 25, 17, lacquer, bevel=4.5)
        for x in (s * 25, s * 40.6):
            torus(24.6, 2.3, au, at=(x, 0, 0), rot=(0, 90, 0))
        bar(s * 42.6, 19.5, 2.6, au, bevel=1)
        set_gem(9, 9, amethyst, pale, at=(s * 44.0, 0, 0), rot=(0, 0, 90 * s), claws=4)
        ring_studs(pale, s * 33, 25.4, 9, 1.9)
    # golden medallion with a four-leaf clover
    cyl(26, 7, au, at=(0, -19, 4), rot=(90, 0, 0), bevel=2.6)
    cyl(21.5, 3, lacquer, at=(0, -22.8, 4), rot=(90, 0, 0), bevel=1)
    torus(22, 1.8, pale, at=(0, -23.4, 4), rot=(90, 0, 0))
    heart = [(0, 1), (6, 3.5), (12, 9), (12, 14.5), (8, 18), (3.5, 17.5), (0, 13.5), (-3.5, 17.5), (-8, 18),
             (-12, 14.5), (-12, 9), (-6, 3.5)]
    for i in range(4):
        a = math.radians(45 + 90 * i)
        c, s = math.cos(a), math.sin(a)
        extrude([(x * c - y * s, x * s + y * c) for x, y in heart], 5, clover, at=(0, -25.4, 4), bevel=2.2)
        tube([(2 * -s, -29, 4 + 2 * c), (12 * -s, -28.6, 4 + 12 * c)], 0.8, pale, radii=[1.2, 0.4])
    set_gem(4.2, 4.2, emerald, pale, at=(0, -29, 4), claws=0)
    for i in range(12):
        a = math.tau * i / 12
        rivet(emerald if i % 3 == 0 else pale, (24 * math.cos(a), -23, 4 + 24 * math.sin(a)), 1.9)
    # little golden finial
    cyl(6, 6, au, at=(0, 0, 29), bevel=1.6)
    ball(6.5, pale, at=(0, 0, 37))
    set_gem(3, 3, emerald, au, at=(0, -6.5, 37), claws=0)
    socket(au, pale, 10.5, -17, -27)
    return dict(shaft=lacquer, wrap=L.leather('#14804C'), cord=au, cap=au, pommel='gem', stone=emerald,
                spiral=au)


def cosmic():
    au = metal('#FFCB3A', 0.14, coat=0.5)
    pale = metal('#FFF2B0', 0.08)
    cyan = rig.gem('cyan', '#10E4FF', glow=0.8)
    violet = rig.gem('violet', '#8A3CFF', glow=0.7)
    rock = metal('#241A5C', 0.26, 'hammered', 0.6)
    star = glow('#FFF6C8', 5.0)

    # a meteor with a galaxy swirling inside it
    galaxy = rig.material('galaxy', '#120A40', metal=0.0, rough=0.08, coat=1.0, emit='#3018A0', emit_strength=1.0)
    nodes, links, p = L._nodes(galaxy)
    noise = nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 1.7
    noise.inputs['Detail'].default_value = 9.0
    noise.inputs['Distortion'].default_value = 1.6
    links.new(L._coords(nodes, links, (1, 1, 1)), noise.inputs['Vector'])
    ramp = nodes.new('ShaderNodeValToRGB')
    els = ramp.color_ramp.elements
    els[0].position, els[0].color = 0.36, rig.linear('#0C0634')
    els[1].position, els[1].color = 0.72, rig.linear('#A8F4FF')
    for pos, col in ((0.46, '#2A1A9A'), (0.54, '#8A2CE8'), (0.61, '#FF4FC8')):
        els.new(pos).color = rig.linear(col)
    links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], p.inputs['Emission Color'])
    links.new(ramp.outputs['Color'], p.inputs['Base Color'])

    # crystal horns
    for x, zz, a, l, w, m in ((-17, 17, -34, 30, 8, cyan), (15, 19, 24, 34, 8.5, violet), (0, 22, -4, 26, 6, cyan),
                              (28, 10, 62, 22, 6, cyan)):
        crystal(l, w, m, at=(x, 5, zz), rot=(0, a, 0), tip=0.42)
    # meteor shell around the striking and trailing ends
    for s in (-1, 1):
        bar(s * 29, 20, 13, rock, sides=9, bevel=3)
        bar(s * 38, 23.5, 9, au, sides=8, bevel=2.6)
        bar(s * 43.2, 17, 2.4, rock, sides=8, bevel=0.8)
        set_gem(8, 8, cyan if s < 0 else violet, pale, at=(s * 44.6, 0, 0), rot=(0, 0, 90 * s), claws=4)
    ball(27, galaxy, at=(0, -3, 0), detail=6)
    # golden orbit rings
    torus(33, 2.1, au, at=(0, -3, 0), rot=(78, -18, 0))
    torus(29.5, 1.1, pale, at=(0, -3, 0), rot=(96, 30, 0), scale=(1, 0.9, 1))
    for x, zz, k in ((-10, 9, 2.0), (9, -6, 1.4), (13, 12, 1.0), (-14, -9, 0.9), (2, 16, 0.8)):
        d = math.sqrt(max(0, 27.4 ** 2 - x * x - zz * zz))
        ball(k, star, at=(x, -3 - d, zz), detail=3)
    pts = []
    for i in range(10):
        a = math.tau * i / 10 + math.pi / 2
        r = 9.5 if i % 2 == 0 else 3.8
        pts.append((r * math.cos(a), r * math.sin(a)))
    extrude(pts, 4, pale, at=(0, -31, 0), bevel=1.4, taper=0.82)
    set_gem(2.6, 2.6, cyan, au, at=(0, -34, 0), claws=0)
    socket(au, pale, 10.5, -22, -27)
    return dict(shaft=metal('#241A68', 0.2), wrap=L.leather('#23165A'), cord=au, cap=au, pommel='gem',
                stone=cyan, rings=glow('#3DF5FF', 3.0), spiral=pale)


# ---------------------------------------------------------------- Deep Dig hammers
def drill():
    steel = metal('#C4CEE0', 0.18, coat=0.4)
    gun = metal('#3C465E', 0.34, 'hammered', 0.3)
    orange = L.enamel('#FF8A0A', rough=0.12, emit=0.08)
    brass_m = metal('#FFC24A', 0.2, coat=0.4)
    lamp = glow('#FFF2A0', 4.0)
    amber = rig.gem('amber', '#FFB000', glow=0.8)

    def cone(x0, x1, r0, r1, mat):
        return cyl(r0, abs(x1 - x0), mat, at=((x0 + x1) / 2, 0, 0), rot=(0, -90, 0), r2=r1, sides=48, bevel=0.6)

    # the great fluted bit, biting towards -x
    cone(-24, -60, 20.5, 1.2, steel)
    for phase in (0, math.tau / 2):
        pts, radii = [], []
        for i in range(60):
            k = i / 59
            a = phase + k * math.tau * 1.9
            r = 21.0 * (1 - k) + 2.2 * k
            pts.append((-24 - 34 * k, r * math.cos(a), r * math.sin(a)))
            radii.append(1.0 - 0.6 * k)
        tube(pts, 3.4, brass_m, radii=radii)
    bar(-22, 24, 6, gun, bevel=1.8)
    ring_studs(brass_m, -22, 24.2, 10, 2.0)
    # motor housing
    bar(0, 20, 40, orange, bevel=3)
    for x in (-11, 11):
        torus(20.4, 2.2, gun, at=(x, 0, 0), rot=(0, 90, 0))
    for x in (-6, 0, 6):
        box(2.6, 2, 15, gun, at=(x, -20, -5), bevel=0.8)
    bar(24, 23, 9, gun, bevel=2.6)
    ring_studs(brass_m, 24, 23.4, 8, 2.1)
    bar(33, 15, 10, steel, bevel=2)
    gear(14, 9, 5, brass_m, at=(43, 0, 0), rot=(0, 0, 90))
    for x in (13, 25):
        cyl(3.8, 17, steel, at=(x, 2, 25), bevel=1)
        torus(3.9, 1.3, gun, at=(x, 2, 33.5))
    # the miner's lamp
    cyl(9.5, 8, brass_m, at=(-9, -8, 24), rot=(90, 0, 0), bevel=2)
    ball(7.0, lamp, at=(-9, -12.5, 24), scale=(1, 0.55, 1))
    torus(8.0, 1.5, gun, at=(-9, -12.6, 24), rot=(90, 0, 0))
    set_gem(7.2, 7.2, amber, brass_m, at=(3, -21.5, 4), claws=4)
    socket(gun, brass_m, 10.5, -16, -27)
    return dict(shaft=steel, wrap=L.leather('#4A3A2A'), cord=metal('#FF9A1A', 0.25), cap=brass_m, pommel='gem',
                stone=amber, rings=orange)


def ember():
    basalt = metal('#2A1D24', 0.55, 'hammered', 0.9)
    iron = metal('#4A3840', 0.32, 'hammered', 0.35)
    gold = metal('#FF9E30', 0.22, coat=0.4)
    lava = glow('#FF6A00', 4.2)
    hot = glow('#FFD040', 5.0)
    ruby = rig.gem('ruby', '#FF2A10', glow=0.9)
    rnd = L.seeded(5)

    # a slab of cooled magma, broad at both faces
    body = [(-36, 25), (-13, 20), (12, 24), (36, 27), (41, 6), (37, -22), (12, -20), (-14, -24), (-37, -22), (-42, 2)]
    extrude(body, 38, basalt, bevel=5.5)
    # molten seams
    for pts, r in (([(-33, -20, 17), (-22, -20, 7), (-26, -20, -3), (-15, -20, -12), (-17, -20, -21)], 2.1),
                   ([(-22, -20, 7), (-9, -20, 10), (-4, -20, 21)], 1.5),
                   ([(33, -20, 22), (21, -20, 10), (27, -20, -2), (16, -20, -10), (20, -20, -19)], 2.1),
                   ([(21, -20, 10), (10, -20, 4)], 1.4),
                   ([(-15, -20, -12), (-4, -20, -16), (4, -20, -21)], 1.4)):
        tube(pts, r, lava, radii=[1.0, 1.1, 0.9, 0.8, 0.45][:len(pts)], smooth=False)
    # iron jaws on both faces
    for s in (-1, 1):
        bar(s * 38, 25, 10, iron, sides=8, bevel=3)
        torus(20, 2.0, lava, at=(s * 43.4, 0, 0), rot=(0, 90, 0))
        bar(s * 44, 16, 4, iron, sides=8, bevel=1.4)
        ring_studs(gold, s * 38, 25.2, 8, 2.2)
    # the burning heart
    torus(13.5, 3.4, gold, at=(0, -20.5, 2), rot=(90, 0, 0))
    ball(11, lava, at=(0, -19, 2), scale=(1, 0.6, 1))
    ball(6, hot, at=(0, -24, 2), scale=(1, 0.6, 1))
    for i in range(8):
        a = math.tau * i / 8
        tube([(14 * math.cos(a), -21, 2 + 14 * math.sin(a)), (21 * math.cos(a), -20, 2 + 21 * math.sin(a))], 2.4, gold,
             radii=[1.1, 0.2])
    # crown of fire crystals
    for x, a, l, w in ((-24, -34, 20, 6), (-11, -15, 29, 7.5), (4, 3, 33, 8.5), (18, 20, 27, 7), (29, 40, 18, 5.5)):
        crystal(l, w, ruby if abs(x) > 15 or rnd.random() > 2 else lava, at=(x, 2, 19), rot=(0, a, 0), tip=0.5)
    for x, a, l in ((-5, -8, 20), (11, 14, 18)):
        crystal(l, 4.5, hot, at=(x, -10, 20), rot=(0, a, 0), tip=0.6)
    socket(iron, gold, 11, -17, -27)
    return dict(shaft=metal('#2E2026', 0.4, 'hammered', 0.4), wrap=L.leather('#9A1E0A'), cord=gold, cap=iron,
                pommel='spike', spiral=lava)


def starfall():
    silver = metal('#E8EEFF', 0.1, coat=0.6)
    au = metal('#FFD24A', 0.13, coat=0.5)
    night = L.enamel('#1A2478', rough=0.06, emit=0.1)
    L.mottled(night, '#0C1048', '#3A2CB0', scale=2.6)
    ice = rig.gem('ice', '#9CD8FF', glow=0.75)
    rose = rig.gem('star', '#FF9AE0', glow=0.7)
    white = glow('#FFFDE8', 4.5)

    def star(r0, r1, n=5, spin=0.0):
        pts = []
        for i in range(n * 2):
            a = math.tau * i / (n * 2) + math.pi / 2 + spin
            r = r0 if i % 2 == 0 else r1
            pts.append((r * math.cos(a), r * math.sin(a)))
        return pts

    # a midnight barrel between a silver striking face and a comet tail
    bar(0, 17, 54, night, bevel=2.4)
    for x in (-24, 24):
        torus(17.6, 2.2, au, at=(x, 0, 0), rot=(0, 90, 0))
    bar(-32, 21, 11, silver, sides=10, bevel=3)
    bar(-40, 24.5, 6, au, sides=10, bevel=2)
    set_gem(10, 10, ice, silver, at=(-44, 0, 0), rot=(0, 0, -90), claws=5)
    bar(30, 20, 8, silver, sides=10, bevel=2.4)
    for i, (zz, l, w) in enumerate(((13, 27, 6.5), (1, 34, 7.5), (-11, 24, 6))):
        crystal(l, w, ice if i != 1 else rose, at=(31, 1, zz), rot=(0, 90 - zz * 1.4, 0), tip=0.7)
    # the fallen star
    extrude(star(35, 16), 12, au, at=(0, -17, 4), bevel=3.2, taper=0.9)
    extrude(star(26, 12), 8, silver, at=(0, -24, 4), bevel=2.6, taper=0.82)
    set_gem(9.5, 9.5, rose, au, at=(0, -30, 4), claws=5)
    for i in range(5):
        a = math.tau * i / 5 + math.pi / 2
        ball(2.6, white, at=(31 * math.cos(a), -24, 4 + 31 * math.sin(a)), detail=3)
    # a halo ring and two little companions
    torus(36, 1.4, silver, at=(0, -6, 3), rot=(80, 24, 0), scale=(1.1, 0.78, 1))
    for x, zz, r in ((-30, 34, 7), (27, 33, 5.5)):
        extrude(star(r, r * 0.42), 3.5, white, at=(x, -6, zz), bevel=1)
    socket(silver, au, 10.5, -17, -27)
    return dict(shaft=silver, wrap=L.leather('#1E2478'), cord=au, cap=au, pommel='gem', stone=rose, rings=au,
                spiral=glow('#8FD0FF', 2.0))


HAMMERS = dict(wood=wood, iron=iron, brass=brass, gold=gold, plasma=plasma, magnet=magnet, guard=guard,
               fever=fever, prism=prism, lucky=lucky, cosmic=cosmic,
               drill=drill, ember=ember, starfall=starfall)

# which hammers get a baked halo around their glowing parts
BLOOM = dict(iron=0.35, plasma=0.42, magnet=0.3, fever=0.6, prism=0.22, cosmic=0.45, guard=0.18, lucky=0.18,
             drill=0.2, ember=0.55, starfall=0.45)


def build(name):
    rig.reset(view=160 * U, tilt=0.0, sky='violet')
    out = {}
    head = L.collect(lambda: out.update(HAMMERS[name]()))
    group(head, at=(0, 0, HEAD_Z), rot=(11, 0, 22))
    handle(**out)
    faces = {}

    def post(img):
        # how far the striking end reaches left of the head centre, in design units
        a = img.getchannel('A').point(lambda v: 255 if v > 160 else 0)
        row = SIZE / 160
        band = a.crop((0, int((54 - 12) * row), SIZE // 2, int((54 + 12) * row)))
        bbox = band.getbbox()
        faces['face'] = 80 - bbox[0] / row if bbox else 0
        top = a.getbbox()
        faces['bounds'] = tuple(round(v / row) for v in top)
        k = BLOOM.get(name, 0)
        return L.bloom(img, k) if k else img

    path, _ = L.finish('hammer/' + name, SIZE, outline=2.0, quality=80, post=post)
    print('HAMMER', name, 'face %.1f' % faces['face'], 'bounds', faces['bounds'], os.path.getsize(path), flush=True)
    return path


def dress(samples=40, out=None):
    """hammer/wood-dress.webp: what the mallet looks like with its bands, and with the sign too. Two cells of 320x240, each only
    what differs from wood.webp, cut from its picture at (64, 28)."""
    from PIL import Image, ImageChops, ImageFilter
    size = (448, 448)
    plain, *worn = [table._dress(table.shoot(table.stage(lambda k=k: wood(k)), table.REST, size, samples), 0.25 if k > 1 else 0, False) for k in (0, 1, 2)]
    page = Image.new('RGBA', (640, 240), (0, 0, 0, 0))
    for i, img in enumerate(worn):
        r, g, b, a = ImageChops.difference(img, plain).split()
        far = ImageChops.lighter(ImageChops.lighter(r, g), ImageChops.lighter(b, a)).filter(ImageFilter.MedianFilter(5))
        mask = far.point(lambda v: 255 if v > 16 else 0).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(1.6))
        cell = img.copy()
        cell.putalpha(ImageChops.multiply(img.getchannel('A'), mask))
        print('DRESS', i + 1, cell.getchannel('A').getbbox(), flush=True)
        page.paste(cell.crop((64, 28, 384, 268)), (i * 320, 0))
    out = out or os.path.join(rig.ASSETS, 'hammer', 'wood-dress.webp')
    page.save(out, 'WEBP', quality=84, alpha_quality=88, method=6)
    print('wrote', out, os.path.getsize(out), flush=True)


TRUSTY = ('wood', 'iron', 'brass', 'gold', 'plasma')
GLOW = dict(plasma=0.3)


def main(args):
    """hammers.py [look|bench|turn] name ... [--frames 0-7]"""
    job = args.pop(0) if args and args[0] in ('look', 'bench', 'turn', 'dress') else 'bench'
    if job == 'dress':
        return dress()
    frames = range(16)
    if '--frames' in args:
        i = args.index('--frames')
        lo, hi = args[i + 1].split('-')
        frames = range(int(lo), int(hi) + 1)
        del args[i:i + 2]
    for n in args or TRUSTY:
        if n not in TRUSTY:
            build(n)
        elif job == 'turn':
            table.turn(HAMMERS[n], n, frames, GLOW.get(n, 0))
        elif job == 'look':
            os.makedirs(SCRATCH, exist_ok=True)
            table.bench(HAMMERS[n], n, GLOW.get(n, 0), size=448, samples=12, out=os.path.join(SCRATCH, 'look_%s.webp' % n))
        else:
            table.bench(HAMMERS[n], n, GLOW.get(n, 0))


if __name__ == '__main__':
    main(sys.argv[1:])
