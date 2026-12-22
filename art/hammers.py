"""The fourteen hammers: src/assets/hammer/<visual>.webp.

The sprite covers x -80..80, y -134..26 in the game's hammer design space (grip at 0,0,
head centre at 0,-80, striking face towards -x), so src/render/hammerRenderer.ts can slice
it into head, shaft and grip. Heads are modelled around their own centre and must stay
within -28 units below it; anything lower would be cut off by the slicing.

    python art/hammers.py [name ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
from hammers_lib import (U, V, ball, box, crystal, cyl, extrude, gear, glow, group, jewel, lathe, metal,  # noqa: E402
                         mottled, rivet, set_gem, torus, tube)

SIZE = 448
HEAD_Z = 26  # head centre above the image centre
SCRATCH = os.environ.get('GEAR_SCRATCH', '/tmp/claude-0/s/834942362517/scratchpad/v3/gear')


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


# ---------------------------------------------------------------- level tiers
def wood():
    oak = L.wood('#8A4A1E', '#E8A45C', axis='z', scale=0.9, rough=0.34)
    end = L.wood('#B0702F', '#F6C883', axis='z', scale=0.7, rough=0.4)
    dark = L.wood('#5C3214', '#9A5C2A', axis='z', scale=1.2)
    iron = metal('#8C92A6', 0.34, 'hammered', 0.28)
    nail = metal('#D6DCEA', 0.2)
    along_x(lathe([(19.0, -34), (22.0, -20), (23.4, 0), (22.0, 20), (19.0, 34)], oak, bevel=2.4))
    for x in (-21, 21):
        bar(x, 23.4, 9.5, iron, bevel=1.8)
        for e in (-4.6, 4.6):
            torus(23.4, 1.2, iron, at=(x + e, 0, 0), rot=(0, 90, 0))
        ring_studs(nail, x, 23.8, 10, 2.2)
    for x, s in ((-34.6, -1), (34.6, 1)):
        bar(x, 17.6, 2.4, end, bevel=0.9)
        for k in (13.0, 8.0, 3.4):
            torus(k, 0.75, dark, at=(x + s * 1.2, 0, 0), rot=(0, 90, 0))
    # carved sun medallion
    cyl(11.5, 3, dark, at=(0, -23, 0), rot=(90, 0, 0), bevel=1.2)
    gold = metal('#E2A548', 0.3, 'hammered', 0.15)
    torus(11.4, 1.5, gold, at=(0, -24.4, 0), rot=(90, 0, 0))
    ball(3.8, gold, at=(0, -24.6, 0), scale=(1, 0.6, 1))
    for i in range(8):
        a = math.tau * i / 8
        tube([(5.4 * math.cos(a), -25, 5.4 * math.sin(a)), (9.0 * math.cos(a), -24.6, 9.0 * math.sin(a))], 1.0, gold,
             radii=[1.2, 0.5])
    # wedge peg with a sprig still growing from it
    box(13, 12, 8, dark, at=(0, 0, 26), bevel=2)
    green = rig.material('leaf', '#56C93C', rough=0.35, coat=0.8, emit='#2F9E2A', emit_strength=0.12)
    vein = rig.material('vein', '#B8F27A', rough=0.4)
    tube([(2, -2, 28), (4, -3, 36), (8, -3, 40)], 1.3, rig.material('stem', '#3F8F33', rough=0.5))
    for base, ang, size in (((8, -3, 40), 28, 17), ((5, -3, 36), 150, 13)):
        a = math.radians(ang)
        pts = [(size * t, size * 0.34 * math.sin(math.pi * t)) for t in (0, 0.2, 0.45, 0.72, 1.0)]
        pts += [(size * t, -size * 0.34 * math.sin(math.pi * t)) for t in (0.72, 0.45, 0.2)]
        c, s = math.cos(a), math.sin(a)
        extrude([(x * c - y * s, x * s + y * c) for x, y in pts], 2.2, green, at=base, bevel=0.9)
        tube([(base[0], base[1] - 1.6, base[2]),
              (base[0] + c * size * 0.8, base[1] - 1.6, base[2] + s * size * 0.8)], 0.5, vein)
    socket(iron, nail, 9.5, -17, -27)
    return dict(shaft=L.wood('#7A4218', '#C98A48', axis='z'), wrap=L.leather('#8A4E2C'),
                cord=L.leather('#E0B276'), cap=iron, pommel='knob')


def iron():
    black = metal('#2C3454', 0.36, 'hammered', 0.55)
    steel = metal('#C4D2EA', 0.2, 'brushed', 0.14)
    bright = metal('#EEF5FF', 0.12)
    blue = rig.gem('sapphire', '#1F8CFF', glow=0.5)
    rune = glow('#6FD0FF', 3.2)
    box(34, 34, 42, black, bevel=5.5)
    # striking head: an octagonal neck and a flared, polished face
    bar(-24, 17.5, 16, black, sides=8, bevel=2.2)
    bar(-32, 22, 5, steel, sides=8, bevel=1.6)
    bar(-39, 23.5, 10, black, sides=8, bevel=2.6)
    bar(-44.4, 22, 3.2, bright, sides=8, bevel=1.0)
    # back pick: a hooked beak with a honed edge
    beak = [(14, 17), (26, 19), (37, 14), (46, 2), (51, -22), (42, -10), (33, -4), (24, -6), (14, -12)]
    extrude(beak, 15, steel, bevel=4.2)
    tube([(20, -8.5, 10), (32, -8.5, 9), (41, -8.5, 1), (47, -8, -13)], 1.1, bright, radii=[1, 1, 0.7, 0.25])
    bar(19, 14, 7, steel, sides=8, bevel=1.4)
    # spear point on top
    cyl(12, 5, steel, at=(0, 0, 22.5), sides=8, smooth=False, bevel=1.2)
    cyl(8.5, 25, steel, at=(0, 0, 37), r2=0.4, sides=4, smooth=False, bevel=0.8, rot=(0, 0, 45))
    # riveted straps and a set sapphire
    for zz in (15.5, -15.5):
        box(38, 37, 7, steel, at=(0, 0, zz), bevel=2.2)
        studs(bright, [(x, -19, zz) for x in (-13, 0, 13)], 2.1)
    set_gem(8.0, 9.0, blue, bright, at=(0, -18.5, 0), claws=4)
    for s in (-1, 1):
        tube([(s * 12.5, -17.8, 8), (s * 15, -17.8, 3), (s * 12.5, -17.8, -2), (s * 15, -17.8, -8)], 0.8, rune,
             smooth=False)
    socket(black, steel, 10, -18, -27)
    return dict(shaft=L.wood('#5A2E14', '#9C5E30', axis='z'), wrap=L.leather('#27365E'),
                cord=L.leather('#C8354C'), cap=steel, pommel='spike')


def brass():
    br = metal('#E9B147', 0.24, 'brushed', 0.12)
    polished = metal('#FFD987', 0.14)
    copper = metal('#E4794A', 0.24, 'hammered', 0.18)
    dark = metal('#8A5A22', 0.4, 'grain', 0.2)
    teal = rig.gem('teal', '#12D6BE', glow=0.45)
    cream = rig.material('dial', '#FFF4D4', rough=0.25, coat=1.0, emit='#FFF4D4', emit_strength=0.25)
    ink = rig.material('ink', '#2A1C10', rough=0.5)
    red = L.enamel('#E5263F', emit=0.3)
    # turning cogs behind the head
    gear(19, 12, 7, copper, at=(15, 17, 22), hub=polished)
    gear(12, 9, 6, br, at=(-17, 16, 24), hub=copper, rot=(0, 14, 0))
    box(42, 36, 42, br, bevel=7)
    for zz in (17.5, -17.5):
        box(45, 39, 8, copper, at=(0, 0, zz), bevel=2.4)
        studs(polished, [(x, -20, zz) for x in (-15, -5, 5, 15)], 2.0)
    # striking piston
    bar(-24, 15, 8, copper, bevel=1.6)
    bar(-31, 21, 8, br, bevel=2.2)
    bar(-39, 23.5, 9, br, bevel=3.0)
    bar(-44, 20, 2.6, polished, bevel=1.0)
    ring_studs(polished, -39, 23.6, 9, 2.0)
    # rear boiler
    bar(26, 16, 10, copper, bevel=2)
    ball(17, br, at=(32, 0, 0), scale=(0.75, 1, 1))
    for x in (23, 31):
        torus(16.6, 1.5, polished, at=(x, 0, 0), rot=(0, 90, 0))
    rivet(polished, (45.5, 0, 0), 3.4)
    # exhaust stack
    tube([(27, 3, 13), (37, 3, 20), (38, 2, 34), (38, 0, 40)], 5.0, copper)
    cyl(8, 6, polished, at=(38, 0, 42), bevel=1.6)
    cyl(5.4, 1, ink, at=(38, 0, 45.3), bevel=0.3)
    # pressure gauge
    gear(18, 16, 4, dark, at=(0, -19.5, 0), hub=dark)
    cyl(14, 4, cream, at=(0, -22, 0), rot=(90, 0, 0), bevel=0.8)
    torus(14.2, 2.2, polished, at=(0, -24, 0), rot=(90, 0, 0))
    for i in range(7):
        a = math.radians(215 - i * 250 / 6)
        c, s = math.cos(a), math.sin(a)
        tube([(8.6 * c, -24.6, 8.6 * s), (11.4 * c, -24.6, 11.4 * s)], 0.65, red if i > 4 else ink)
    tube([(-2, -25.4, -2), (7.5, -25.4, 6.5)], 1.25, red, radii=[1.3, 0.4])
    rivet(ink, (0, -25.6, 0), 2.4)
    # a pipe with a teal lamp on top
    tube([(-14, -8, 20), (-15, -9, 29), (-5, -9, 33), (3, -7, 26), (4, -6, 20)], 2.4, polished)
    set_gem(5.0, 5.0, teal, polished, at=(-5, -12, 33), claws=4)
    socket(copper, polished, 10.5, -18, -27)
    return dict(shaft=L.wood('#4E1F16', '#9E4A30', axis='z'), wrap=L.leather('#12756A'),
                cord=metal('#E9B147', 0.25), cap=br, pommel='gem', stone=teal)


def octagon(w, h, cut):
    return [(-w + cut, h), (w - cut, h), (w, h - cut), (w, -h + cut), (w - cut, -h), (-w + cut, -h),
            (-w, -h + cut), (-w, h - cut)]


def gold():
    au = metal('#FFC22E', 0.15, coat=0.5)
    deep = metal('#D98E12', 0.3, 'hammered', 0.3)
    pale = metal('#FFE58A', 0.1, coat=0.6)
    ruby = rig.gem('ruby', '#E00838', glow=0.18)
    sapphire = rig.gem('sapphire', '#1C6BFF', glow=0.4)
    diamond = rig.gem('diamond', '#D8F4FF', glow=0.35)
    velvet = rig.material('velvet', '#B0143A', rough=0.55, coat=0.2, emit='#B0143A', emit_strength=0.1)
    # crown
    crown = [(-20, 0), (-25, 24), (-14, 13), (-8, 27), (0, 17), (0, 27), (0, 17), (8, 27), (14, 13), (25, 24), (20, 0)]
    crown = [(-20, 0), (-26, 23), (-13, 12), (-8, 25), (-4, 13), (0, 28), (4, 13), (8, 25), (13, 12), (26, 23), (20, 0)]
    crown = [(x, zz * 0.82) for x, zz in crown]
    extrude(crown, 11, au, at=(0, 2, 24), bevel=2.0)
    for x, h in ((-26, 24), (-8, 26), (0, 29.5), (8, 26), (26, 24)):
        ball(3.4 if x else 3.8, pale if x else ruby, at=(x, 2, 24 + h * 0.82))
    box(44, 17, 6.5, pale, at=(0, 1, 26.5), bevel=2)
    for x, m in ((-14, sapphire), (0, ruby), (14, sapphire)):
        set_gem(3.4, 3.0, m, au, at=(x, -8.6, 26.5), claws=0)
    extrude(octagon(27, 25, 9), 38, au, bevel=4.5)
    extrude(octagon(22, 20, 7), 41, deep, bevel=1.5)
    for s in (-1, 1):
        bar(s * 28, 24, 6, pale, sides=8, bevel=1.6)
        bar(s * 36, 28.0 if s < 0 else 27, 13, au, sides=8, bevel=4.0)
        torus(25.0, 1.9, pale, at=(s * 42.6, 0, 0), rot=(0, 90, 0))
        bar(s * 43.6, 19, 3.6, deep, sides=8, bevel=1.0)
        set_gem(10.0, 10.0, ruby if s < 0 else sapphire, pale, at=(s * 46.0, 0, 0), rot=(0, 0, 90 * s), claws=4)
        for zz in (12, -12):
            set_gem(3.1, 3.1, diamond, pale, at=(s * 36, -27.0, zz), claws=0)
    # central ruby in scrollwork
    cyl(17, 4, velvet, at=(0, -21, 0), rot=(90, 0, 0), bevel=1.2)
    set_gem(11.5, 14.0, ruby, pale, at=(0, -23.5, 0), claws=4)
    for sx in (-1, 1):
        for sz in (-1, 1):
            tube([(sx * 4, -23, sz * 18.5), (sx * 13, -23, sz * 19), (sx * 20, -23, sz * 13), (sx * 19, -23, sz * 7),
                  (sx * 15, -23, sz * 9), (sx * 16.5, -23, sz * 13)], 1.55, pale, radii=[0.7, 1, 1.1, 0.9, 0.7, 0.4])
        rivet(diamond, (sx * 18.5, -23, 0), 2.6)
    socket(au, pale, 11, -20, -27)
    return dict(shaft=metal('#FFC22E', 0.2), wrap=L.leather('#B0143A'), cord=pale, cap=au, pommel='gem',
                stone=ruby, spiral=pale)


def plasma():
    cyan = rig.gem('cyan', '#00BEEB', glow=0.3)
    violet = rig.gem('violet', '#6E22E8', glow=0.3)
    magenta = rig.gem('magenta', '#E81CB4', glow=0.3)
    titan = metal('#2E2266', 0.24, 'brushed', 0.14)
    edge = metal('#C9B6FF', 0.14)
    gild = metal('#FFCE48', 0.14, coat=0.5)
    chrome = metal('#E8F2FF', 0.08)
    core = glow('#8FFBFF', 3.2)
    socket_dark = rig.material('void', '#140C38', rough=0.2, coat=1.0)
    halo = glow('#B060FF', 2.4)
    # an energy halo and a crown of shards behind the living crystal
    torus(37, 2.4, edge, at=(0, 12, 8), rot=(90, 0, 0))
    torus(37, 0.9, halo, at=(0, 9, 8), rot=(90, 0, 0))
    for a, l, w, m in ((0, 33, 9.0, cyan), (-27, 29, 7.5, magenta), (27, 29, 7.5, violet), (-52, 23, 6, violet),
                       (52, 23, 6, cyan)):
        base = (13 * math.sin(math.radians(a)), 9, 14 + 8 * math.cos(math.radians(a)))
        crystal(l, w, m, at=base, rot=(0, a, 0), sides=6, tip=0.4)
    # two great points: cyan strikes, violet trails
    crystal(45, 23, cyan, at=(-9, 0, 0), rot=(0, -90, 0), tip=0.42)
    crystal(43, 22, violet, at=(9, 0, 0), rot=(0, 90, 0), tip=0.42)
    for s in (-1, 1):
        for a in (58, 122):
            crystal(17, 5, magenta, at=(s * 24, -4, 14 if a == 58 else -14), rot=(0, s * a, 0), tip=0.45)
    box(20, 36, 42, titan, bevel=5)
    for s in (-1, 1):
        extrude([(-19, s * 28), (19, s * 28), (16, s * 18), (8, s * 14), (-8, s * 14), (-16, s * 18)], 40, titan,
                bevel=3.4)
        box(34, 43, 4.5, gild, at=(0, 0, s * 24.5), bevel=1.4)
        studs(chrome, [(x, -22.5, s * 24.5) for x in (-11, 0, 11)], 1.9)
        for sx in (-1, 1):
            tube([(sx * 13, -19, s * 23), (sx * 25, -23, s * 17), (sx * 29, -23, s * 6)], 3.2, gild,
                 radii=[1.2, 0.9, 0.15])
    # caged core
    cyl(14.5, 6, socket_dark, at=(0, -20, 0), rot=(90, 0, 0), bevel=1.4)
    torus(14.5, 2.8, gild, at=(0, -23, 0), rot=(90, 0, 0))
    ball(7.6, core, at=(0, -22.5, 0), scale=(1, 0.7, 1))
    torus(10.6, 0.8, chrome, at=(0, -24.5, 0), rot=(64, 24, 0))
    torus(10.6, 0.8, chrome, at=(0, -24.5, 0), rot=(112, -30, 0))
    for i in range(4):
        a = math.tau * (i + 0.5) / 4
        rivet(magenta, (14.5 * math.cos(a), -25.5, 14.5 * math.sin(a)), 2.6)
    socket(titan, gild, 10, -23, -27)
    return dict(shaft=metal('#3A2C80', 0.22), wrap=L.leather('#1C1250'), cord=glow('#2FD8FF', 0.9),
                cap=gild, pommel='gem', stone=cyan, rings=core)


# ---------------------------------------------------------------- legendary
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
    rig.reset(view=160 * U, tilt=0.0)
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


if __name__ == '__main__':
    wanted = sys.argv[1:] or list(HAMMERS)
    for n in wanted:
        build(n)
    have = [os.path.join(rig.ASSETS, 'hammer', n + '.webp') for n in HAMMERS]
    L.sheet([p for p in have if os.path.exists(p)], os.path.join(SCRATCH, 'hammers.png'), cell=336, cols=4)
