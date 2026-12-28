"""Backdrops for places 1 to 4: Riverbank, Basalt Cliffs, Sandstone Canyon, Amethyst Grotto.

    python art/places_a.py 2 1                 # finished pictures -> src/assets/place/
    python art/places_a.py 2 --preview DIR     # small pngs, with stand-ins for the bench and the geode
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import places_lib as pl  # noqa: E402

from mathutils import Matrix, Vector  # noqa: E402

TAU = math.tau


def cloud(material, px, py, y, size, seed):
    """A flat-bottomed puff of toy cloud."""
    rnd = random.Random(seed)
    at = pl.at(px, py, y)
    for i in range(6):
        t = i / 5 * 2 - 1
        r = size * (0.62 - 0.36 * abs(t)) * rnd.uniform(0.85, 1.15)
        o = pl.ball(material, (at.x + t * size * 1.25, y + rnd.uniform(-0.3, 0.3), at.z + r * 0.42), r,
                    (1.25, 0.8, 0.8))
        o.visible_shadow = False


# ------------------------------------------------------------------ 2 Basalt Cliffs

def columns(stone, cap, box, r, top, seed, foot=-1.0, cap_from=0.35, jitter=0.12):
    """Packed hexagon columns. box = ((px0, px1), (y0, y1)); top(px, y) gives the picture row of each top."""
    rnd = random.Random(seed)
    (px0, px1), (y0, y1) = box
    row, y = 0, y0
    while y <= y1:
        px = px0 + (row % 2) * r * 0.866 * pl.PX
        while px <= px1:
            want = top(px, y)
            if want is not None:
                p = pl.at(px, want, y)
                h = p.z + rnd.uniform(-jitter, jitter) - foot
                if h > 0.1:
                    pl.prism(stone, (p.x, y, foot), h, r * 0.985, sides=6, tip=0, twist=math.pi / 6,
                             bevel=r * 0.15, foot=1.0)
                    if cap and rnd.random() > cap_from:
                        pl.prism(cap, (p.x, y, foot + h - 0.02), 0.07, r * 0.93, sides=6, tip=0,
                                 twist=math.pi / 6, bevel=0.03, foot=1.0)
            px += r * 1.732 * pl.PX
        y += r * 1.5
        row += 1


def lighthouse(px, py, y, s=1.0):
    """A small white lighthouse with a lit lamp; (px, py) is the middle of its foot, s = 1 is 1.75 tall."""
    white = pl.mat('plaster', ['#E9DCC8', '#FFF6E6', '#FFFFFF'], 2.0, 0.4, 0.08, coat=0.4)
    red = pl.mat('band', ['#D8442C', '#F0643A'], 2.0, 0.35, 0.05, coat=0.6)
    iron = pl.plain('#2F3A4E', 0.35, 0.5, 0.5)
    brass = pl.gold('#FFC347', 0.22)
    b = pl.at(px, py, y)

    def z(k):
        return b.z + k * s

    def rad(k):
        return (0.27 - 0.1 * k / 1.15) * s

    pl.cyl(pl.mat('foot', ['#6F7C92', '#98A6B8'], 3, 0.5, 0.2, coat=0.2), (b.x, y, z(-0.06)), 0.36 * s, 0.33 * s, 0.1 * s)
    edges = [0.0, 0.3, 0.56, 0.86, 1.12]
    for i, (a, c) in enumerate(zip(edges, edges[1:])):
        pl.cyl(red if i % 2 else white, (b.x, y, z(a)), rad(a), rad(c), (c - a) * s, 40, 0.0)
    pl.cyl(iron, (b.x, y, z(1.12)), 0.25 * s, 0.27 * s, 0.05 * s, 32, 0.012)
    for i in range(12):
        a = i / 12 * TAU
        q = (b.x + math.cos(a) * 0.245 * s, y + math.sin(a) * 0.245 * s)
        pl.rod(iron, (*q, z(1.16)), (*q, z(1.27)), 0.012 * s)
    pl.torus(iron, (b.x, y, z(1.27)), 0.245 * s, 0.014 * s)
    pl.cyl(pl.glow('#FFD77A', 5.0), (b.x, y, z(1.17)), 0.125 * s, 0.125 * s, 0.24 * s, 24, 0.0)
    for i in range(6):
        a = i / 6 * TAU + 0.3
        q = (b.x + math.cos(a) * 0.14 * s, y + math.sin(a) * 0.14 * s)
        pl.rod(brass, (*q, z(1.16)), (*q, z(1.42)), 0.014 * s)
    pl.cyl(red, (b.x, y, z(1.4)), 0.21 * s, 0.03 * s, 0.2 * s, 32, 0.01)
    pl.ball(brass, (b.x, y, z(1.62)), 0.045 * s)
    # door and two lit windows on the side the viewer sees
    pl.box(iron, (b.x + 0.02 * s, y - 0.25 * s, z(0.0)), (0.13 * s, 0.06 * s, 0.2 * s), bevel=0.02)
    lit = pl.glow('#FFC24A', 3.0)
    for k in (0.43, 0.94):
        pl.box(lit, (b.x + 0.02 * s, y - rad(k) + 0.01, z(k)), (0.07 * s, 0.05 * s, 0.1 * s), bevel=0.02)
    pl.point((b.x, y - 0.7, z(1.35)), '#FFB95A', 9, 0.2)


def cliffs():
    pl.reset(ambient=0.5, key=2.3, key_color=(1.0, 0.9, 0.76))  # a clear, windy evening by the sea
    basalt = pl.mat('basalt', ['#445666', '#5E7282', '#84969E'], 0.9, 0.3, 0.1, coat=0.7)
    shade = pl.mat('shade', ['#2B3A48', '#374857', '#4A5C6A'], 0.9, 0.6, 0.06)
    moss = pl.mat('rust', ['#8A4522', '#C26A30', '#E8A052'], 2.4, 0.6, 0.3)  # rust lichen on the caps
    sea = pl.mat('sea', ['#3C5A6C', '#5A7C8C', '#A8BEC4'], 1.6, 0.12, 0.5, coat=0.5, stretch=(0.35, 1.6, 1))
    foam = pl.rig.material('foam', '#F4F1E6', rough=0.5, emit='#E8EEF0', emit_strength=0.35)
    amber = pl.gem('#FFA31A', 0.6)
    pl.rim('#FFC48A', 2.6)
    pl.sky('#4C7088', '#B8C8C4', '#F2DDB4', [(700, 360, 260, '#FFF0CC'), (40, 380, 200, '#F6E4C0')], high='#7A9CAC')
    pl.awning('#FFF0D2', '#C4662C')
    puff = pl.mat('puff', ['#A9B4B8', '#E0DCD0', '#FFF4E0'], 0.7, 0.9, 0.0, emit=0.25)
    cloud(puff, 566, 214, 24, 0.5, 1)
    cloud(puff, 250, 190, 26, 0.36, 2)
    cloud(puff, 716, 268, 24, 0.36, 3)
    pl.ground(None, 3.55, 14.0, material=sea, lump=0.03)
    # the great stack behind the rock: columns that rise like organ pipes
    steps = [(196, 520), (222, 420), (250, 330), (290, 268), (340, 232), (400, 222), (470, 238), (520, 280), (556, 350), (590, 430), (612, 520)]

    def headland(px, y):
        for (ax, ay), (bx, by) in zip(steps, steps[1:]):
            if ax <= px <= bx:
                return ay + (by - ay) * (px - ax) / (bx - ax)
        return None

    columns(shade, None, ((196, 612), (9.0, 10.2)), 0.34, headland, 5, jitter=0.16)
    pl.haze('#A9BEC6', 7.0, 380, 560, 0.4)
    # the lighthouse stands on the nearest, highest steps, in the gap between the round buttons and the rock
    stand = [(-40, 330), (30, 348), (86, 376), (130, 386), (200, 390), (216, 436), (240, 520), (270, 590)]

    def stack(px, y):
        for (ax, ay), (bx, by) in zip(stand, stand[1:]):
            if px <= bx:
                return ay + (by - ay) * (px - ax) / (bx - ax) + (4.0 - y) * 28
        return None

    columns(basalt, moss, ((-40, 268), (3.0, 5.0)), 0.3, stack, 8, jitter=0.07)
    lighthouse(165, 388, 3.75, 1.16)
    pl.halo(165, 240, 90, '#FFC87A', 1.0, 0.5)
    low = [(590, 590), (616, 520), (646, 452), (684, 392), (726, 350), (770, 322), (860, 300)]

    def right(px, y):
        for (ax, ay), (bx, by) in zip(low, low[1:]):
            if ax <= px <= bx:
                return ay + (by - ay) * (px - ax) / (bx - ax) + (5.0 - y) * 26
        return None

    columns(basalt, moss, ((590, 850), (3.6, 5.4)), 0.3, right, 13, jitter=0.1)
    # hexagon pavement at the water's edge, running under the bench
    columns(basalt, moss, ((-40, 830), (-2.4, 1.6)), 0.42,
            lambda px, y: pl.pixel((0, y, pl.floor(y)))[1] - 6 - 26 * abs(px - 390) / 390, 21, cap_from=0.75,
            jitter=0.07)
    rnd = random.Random(4)
    for i in range(70):  # surf at the feet of the cliffs
        side = i % 3
        px = rnd.uniform(196, 268) if side == 0 else rnd.uniform(560, 640) if side == 1 else rnd.uniform(-10, 790)
        p = pl.on_floor(px, rnd.uniform(2.6, 4.4) if side == 2 else rnd.uniform(3.4, 4.6))
        pl.ball(foam, p, rnd.uniform(0.025, 0.06), (3.2, 1, 0.4), 2)
    with pl.front():
        # the two ends are cousins, not mirror images
        for px, foot, top, r in [(12, 712, 616, 0.32), (62, 716, 642, 0.27), (28, 724, 678, 0.27),
                                 (766, 712, 598, 0.33), (712, 716, 664, 0.28), (748, 724, 690, 0.26)]:
            a, b = pl.at(px, foot, -0.4 - r), pl.at(px, top, -0.4 - r)
            pl.prism(basalt, a, b.z - a.z, r, sides=6, tip=0, twist=math.pi / 6, bevel=0.045, foot=1.0)
            pl.prism(moss, (a.x, a.y, b.z - 0.03), 0.07, r * 0.94, sides=6, tip=0, twist=math.pi / 6, bevel=0.03,
                     foot=1.0)
        pl.cluster(amber, pl.at(104, 712, -0.9), 0.8, 30, 5, 0.2)
        pl.cluster(amber, pl.at(748, 688, -1.2), 0.42, 33, 4, 0.22)
        pl.rock(basalt, pl.at(130, 714, -1.1), 0.13, 40)
        pl.rock(basalt, pl.at(662, 713, -1.0), 0.15, 41, (1.2, 1, 0.8))
        # a starfish leaning on the stone
        star = pl.mat('star', ['#F2603A', '#FF8F5C'], 4, 0.4, 0.15, coat=0.4)
        c = pl.at(692, 692, -1.25)
        pl.ball(star, c, 0.075, (1, 0.6, 1))
        for i in range(5):
            a = i / 5 * TAU + math.pi / 2 + 0.2
            pl.rod(star, c, c + Vector((math.cos(a) * 0.17, 0, math.sin(a) * 0.17)), 0.068, 0.03, 14)
            pl.ball(star, c + Vector((math.cos(a) * 0.17, 0, math.sin(a) * 0.17)), 0.031, sub=2)


# ------------------------------------------------------------------ 1 Riverbank

def tree(bark, leaves, pos, h, seed):
    """A round toy tree: a stout trunk and a handful of leaf balls."""
    rnd = random.Random(seed)
    x, y, z = pos
    pl.cyl(bark, (x, y, z - 0.05), h * 0.08, h * 0.05, h * 0.5, 14, 0.0)
    pl.leafy(leaves, (x, y, z + h * 0.7), h * 0.31, seed)
    for i in range(5):
        a = i / 5 * TAU + rnd.random()
        pl.leafy(leaves, (x + math.cos(a) * h * 0.22, y + math.sin(a) * h * 0.2, z + h * rnd.uniform(0.5, 0.66)),
                 h * rnd.uniform(0.17, 0.22), seed + i + 1)


def reeds(blade, head, pos, h, seed, n=7, tails=3):
    """A clump of broad reed blades with a few brown cattails."""
    rnd = random.Random(seed)
    base = Vector(pos)
    for i in range(n):
        lean = (i / (n - 1) - 0.5) * 0.9 + rnd.uniform(-0.1, 0.1)
        k = h * rnd.uniform(0.6, 0.95)
        a = base + Vector((lean * 0.28 * h, rnd.uniform(-0.08, 0.08), -0.05))
        b = a + Vector((lean * 0.22 * k, 0, k * 0.55))
        c = b + Vector((lean * 0.5 * k, 0, k * 0.4))
        pl.rod(blade, a, b, 0.05 * h, 0.045 * h, 10)
        pl.ball(blade, b, 0.046 * h, sub=2)
        pl.rod(blade, b, c, 0.045 * h, 0.004, 10)
    for i in range(tails):
        lean = (i / max(1, tails - 1) - 0.5) * 0.5 + rnd.uniform(-0.05, 0.05)
        k = h * rnd.uniform(0.82, 1.0)
        a = base + Vector((lean * 0.3 * h, -0.1, 0))
        b = a + Vector((lean * 0.35 * k, 0, k))
        pl.rod(blade, a, b, 0.018 * h, None, 8)
        d = (b - a).normalized()
        pl.rod(head, b - d * 0.26 * h, b - d * 0.02 * h, 0.055 * h, None, 16, 0.02)


WHEEL = (-0.3, 0.2, 0.5)  # on the front of the mill: across, up, radius


def mill_wheel(at, r):
    """The big wheel, seen from the front."""
    rimwood = pl.mat('rimwood', ['#A85420', '#D98A40', '#F0B060'], 3.0, 0.35, 0.1, coat=0.5)
    dark = pl.mat('spoke', ['#5E3418', '#8A5228', '#A96A36'], 3.0, 0.45, 0.2, coat=0.35)
    brass = pl.gold('#FFC347', 0.22)
    wx, wy, wz = at
    for y in (wy - 0.1, wy + 0.1):
        pl.torus(rimwood, (wx, y, wz), r * 0.9, r * 0.075, True, 48)
    pl.torus(dark, (wx, wy - 0.1, wz), r * 0.5, r * 0.05, True, 40)
    for i in range(12):
        a = i / 12 * TAU + 0.13
        o = pl.box(rimwood, (0, 0, -0.14 * r), (0.11 * r, 0.27, 0.3 * r), bevel=0.012)
        o.matrix_world = (Matrix.Translation((wx + math.cos(a) * r * 0.97, wy, wz + math.sin(a) * r * 0.97))
                          @ Matrix.Rotation(math.pi / 2 - a, 4, 'Y'))
        if i % 2 == 0:
            pl.rod(dark, (wx, wy - 0.12, wz), (wx + math.cos(a) * r * 0.9, wy - 0.12, wz + math.sin(a) * r * 0.9),
                   0.06 * r, None, 12)
    pl.rod(dark, (wx, wy - 0.24, wz), (wx, wy + 0.2, wz), 0.15 * r, None, 24, 0.015)
    pl.rod(brass, (wx, wy - 0.28, wz), (wx, wy - 0.22, wz), 0.1 * r, None, 24, 0.015)


def mill(pos, turn=0.18, s=1.0):
    """The water mill: stone foot, honey planks, a shingled roof and a big wheel facing the viewer.
    In the game a second picture of the wheel turns on top of it."""
    stone = pl.mat('footing', ['#8C8F92', '#B7B2A6', '#D8CFBC'], 3.0, 0.55, 0.25, coat=0.15)
    plank = pl.mat('plank', ['#B9743A', '#DB9A52', '#F2BE74'], 2.2, 0.5, 0.15, coat=0.25, stretch=(0.5, 1, 4))
    dark = pl.mat('timber', ['#5E3418', '#8A5228', '#A96A36'], 3.0, 0.45, 0.2, coat=0.35)
    tiles = [pl.mat('t1', ['#C2432C', '#E0633A'], 3.0, 0.4, 0.1, coat=0.45),
             pl.mat('t2', ['#A93524', '#CF5433'], 3.0, 0.4, 0.1, coat=0.45)]
    lit = pl.glow('#FFC24A', 2.6)
    brass = pl.gold('#FFC347', 0.22)
    rnd = random.Random(2)
    with pl.group(pos, turn, s):
        for i in range(5):
            pl.box(stone, (-0.44 + i * 0.22, -0.4, -0.12), (0.225, 0.16, 0.3 + rnd.uniform(-0.02, 0.02)), bevel=0.05)
        pl.box(stone, (0, 0, -0.12), (1.04, 0.8, 0.27), bevel=0.05)
        for i in range(5):
            pl.box(plank, (0, 0, 0.14 + i * 0.125), (0.96, 0.74, 0.128), bevel=0.022)
        # gable: planks that narrow toward the ridge
        for i in range(5):
            pl.box(plank, (0, 0, 0.765 + i * 0.105), (0.94 - i * 0.18, 0.72, 0.108), bevel=0.02, taper=0.86)
        for x in (-0.47, 0.47):
            pl.box(dark, (x, -0.36, 0.12), (0.085, 0.085, 0.68), bevel=0.02)
        pl.box(dark, (0, -0.375, 0.73), (1.06, 0.085, 0.085), bevel=0.02)
        # roof: overlapping courses of shingles on both slopes
        slope = math.atan2(0.62, 0.6)
        for side in (-1, 1):
            for i in range(6):
                t = i / 6
                cx, cz = side * (0.66 - 0.6 * t), 0.67 + 0.63 * t
                for j in range(5):
                    y = -0.42 + 0.21 * j + (0.05 if i % 2 else -0.05)
                    o = pl.box(tiles[(i + j) % 2], (0, 0, -0.03), (0.17, 0.205, 0.055), bevel=0.02)
                    o.matrix_world = (Matrix.Translation((cx, y, cz + 0.05))
                                      @ Matrix.Rotation(side * (slope + 0.14), 4, 'Y'))
        pl.rod(dark, (0, -0.56, 1.335), (0, 0.5, 1.335), 0.055, None, 16, 0.015)
        for side in (-1, 1):  # barge boards
            pl.rod(dark, (side * 0.7, -0.5, 0.64), (0, -0.5, 1.32), 0.04, None, 12, 0.01)
        # chimney with two puffs of smoke
        pl.box(stone, (-0.36, 0.1, 0.95), (0.17, 0.17, 0.44), bevel=0.03)
        pl.box(stone, (-0.36, 0.1, 1.37), (0.22, 0.22, 0.07), bevel=0.02)
        # round window in the gable, a lit window and the door below
        pl.torus(dark, (0, -0.385, 0.985), 0.1, 0.028, True, 28)
        pl.ball(lit, (0, -0.37, 0.985), 0.1, (1, 0.3, 1))
        pl.box(dark, (-0.27, -0.385, 0.12), (0.25, 0.07, 0.42), bevel=0.02)
        pl.box(pl.mat('door', ['#2F8F6B', '#49B184'], 3, 0.4, 0.1, coat=0.4), (-0.27, -0.41, 0.12), (0.18, 0.06, 0.36),
               bevel=0.02)
        pl.ball(brass, (-0.21, -0.45, 0.3), 0.02)
        pl.box(dark, (0.04, -0.385, 0.36), (0.22, 0.05, 0.24), bevel=0.02)
        pl.box(lit, (0.04, -0.405, 0.385), (0.16, 0.04, 0.185), bevel=0.015)
        pl.box(dark, (0.04, -0.42, 0.385), (0.022, 0.03, 0.185), bevel=0.005)
        pl.lathe_disc(pl.plain('#22140C', 0.8), (WHEEL[0], -0.4, WHEEL[1]), WHEEL[2] * 0.98, 0.05)
        mill_wheel((WHEEL[0], -0.62, WHEEL[1]), WHEEL[2] * 0.93)  # a little smaller than the turning one that covers it
    b = Vector(pos)
    pl.point((b.x - 0.05 * s, b.y - 1.0, b.z + 0.55 * s), '#FFBE66', 5, 0.2)


def riverbank():
    pl.reset(ambient=0.42, key=2.4, key_color=(1.0, 0.84, 0.6))  # a warm evening, the sun low on the left
    grass = pl.mat('grass', ['#2F6B34', '#4F9440', '#86B84E'], 1.5, 0.65, 0.2, coat=0.1)
    wood1 = pl.mat('hill1', ['#5F8A6A', '#7DA070', '#A3B47A'], 0.8, 0.8, 0.05)
    wood2 = pl.mat('hill2', ['#1E4C38', '#2A6344', '#3D7A4C'], 0.8, 0.7, 0.05)
    water = pl.mat('water', ['#1E5F66', '#3C8A80', '#C9B46A'], 1.5, 0.12, 0.4, coat=0.5, stretch=(0.35, 1.6, 1))
    foam = pl.rig.material('foam', '#FFF6E0', rough=0.5, emit='#FFE9B8', emit_strength=0.35)
    stone = pl.mat('stone', ['#6E7468', '#948F7C', '#C0B394'], 2.6, 0.4, 0.15, coat=0.35)
    bark = pl.mat('bark', ['#5A331A', '#85522A'], 4, 0.6, 0.3)
    leaves = pl.mat('leaves', ['#2C6E3A', '#4C9440', '#9CBC4C'], 2.4, 0.55, 0.3, coat=0.15)
    gold_leaf = pl.mat('goldleaf', ['#8A7A2C', '#C49A38', '#F0C85A'], 2.4, 0.55, 0.3, coat=0.15)
    blade = pl.mat('blade', ['#4E9C35', '#86C945'], 2.0, 0.45, 0.05, coat=0.3)
    cat = pl.mat('cattail', ['#7A421D', '#A8652E'], 3.0, 0.55, 0.1, coat=0.2)
    pl.rim('#FFB45A', 3.2, -1)
    pl.sky('#3F7E8C', '#F2B862', '#FFD886', [(96, 330, 260, '#FFE7A6'), (70, 338, 60, '#FFF8DC')], high='#9DAE8C')
    pl.awning('#FFF1D2', '#4E9A44')
    puff = pl.mat('puff', ['#E8A878', '#FFD3A0', '#FFEBC8'], 0.7, 0.9, 0.0, emit=0.3)
    cloud(puff, 236, 214, 26, 0.36, 5)
    cloud(puff, 520, 196, 26, 0.42, 4)
    pl.ground(None, 3.5, 14.0, material=water, lump=0.02)
    pl.ridge(wood1, 12.0, [(-60, 352), (60, 356), (170, 330), (330, 250), (470, 236), (600, 262), (720, 290), (840, 280)],
             2.0, 0.1, 1)
    pl.haze('#FFC880', 11.0, 260, 470, 0.4)
    # the wooded hill behind the rock: the deep of the picture
    crown = [(130, 520), (180, 430), (230, 330), (290, 268), (340, 236), (420, 222), (500, 234), (580, 262), (660, 300),
             (740, 330), (840, 350)]
    pl.ridge(wood2, 9.0, crown, 1.6, 0.12, 4)
    rnd = random.Random(9)
    for i in range(170):
        k = rnd.random() * (len(crown) - 3) + 1
        (ax, ay), (bx, by) = crown[int(k)], crown[int(k) + 1]
        t = k % 1
        drop = (i / 170) ** 1.2 * 230
        r = rnd.uniform(0.26, 0.42)
        px, py = ax + (bx - ax) * t, ay + (by - ay) * t + drop + r * 62
        if py < 500:
            pl.leafy(wood2, pl.at(px, py, 7.9 - drop * 0.008), r, i, (1.15, 0.8, 0.9))
    pl.haze('#C9A860', 6.6, 420, 560, 0.24)
    # right bank: the mill, its wheel turned to the viewer; art/places_a.py wheel makes the turning one
    pl.ridge(grass, 5.2, [(462, 590), (494, 510), (522, 430), (561, 364), (635, 344), (840, 338)], 1.2, 0.05, 2)
    mill(pl.at(649, 346, 4.0), -0.1, 1.16)
    tree(bark, gold_leaf, pl.at(738, 326, 5.6), 1.5, 11)
    tree(bark, leaves, pl.at(545, 372, 5.6), 0.7, 17)
    fall = [pl.at(611, 374, 3.0), pl.at(608, 410, 2.7), pl.at(612, 466, 2.4), pl.at(616, 530, 2.2), pl.at(606, 600, 2.0)]
    pl.ribbon(water, fall, [0.12, 0.16, 0.2, 0.28, 0.36])
    for i in range(18):
        q = pl.at(611 + rnd.uniform(-42, 42), 380 + rnd.uniform(-7, 9), 2.85)
        pl.ball(foam, q, rnd.uniform(0.03, 0.075), sub=2)
    for i, (px, py, s) in enumerate([(562, 414, 0.15), (648, 408, 0.14), (656, 470, 0.18), (570, 486, 0.16), (712, 446, 0.16)]):
        pl.rock(stone, pl.at(px, py, 2.5), s, 70 + i, (1.2, 1, 0.8), 0.12, 5)
    # left: open water with the sun on it, a near bank with a willow and tall reeds
    for i in range(46):
        t = rnd.random()
        p = pl.at(70 + rnd.uniform(-1, 1) * (26 + 60 * t), 446 + 96 * t, 6.0 - 3 * t)
        pl.ball(foam, p, rnd.uniform(0.02, 0.05) * (0.8 + t), (4.2, 1, 0.3), 2)
    pl.ridge(grass, 3.4, [(-60, 474), (30, 482), (92, 506), (150, 546), (190, 600)], 1.0, 0.05, 6)
    tree(bark, leaves, pl.at(-6, 474, 3.4), 2.35, 23)
    for i in range(26):  # the willow's hanging strands
        px, top = 2 + (i * 37) % 118, 248 + (i * 53) % 50
        for j in range(6 + i % 5):
            pl.leafy(leaves if i % 3 else gold_leaf, pl.at(px + 3 * math.sin(j + i), top + j * 13, 2.6 + 0.1 * (i % 5)), 0.074 - 0.005 * j, i * 9 + j,
                     (0.8, 0.8, 1.3))
    for px, py, h, seed in [(112, 548, 1.18, 5), (160, 566, 0.8, 6), (70, 520, 0.9, 8), (742, 566, 0.62, 9)]:
        reeds(blade, cat, pl.at(px, py, 1.9), h, seed)
    pl.ridge(grass, -3.1, [(-60, 590), (140, 606), (390, 632), (640, 608), (840, 586)], 0.9, 0.05, 5)
    pl.shaft('#FFD98C', -160, 60, 330, 2.2, 0.26, 620)
    with pl.front():
        dew = pl.gem('#38DFF5', 0.4)
        pebble = [pl.mat('pb1', ['#7C8B97', '#A3B0B6'], 3, 0.3, 0.08, coat=0.6),
                  pl.mat('pb2', ['#C9A273', '#E8CA98'], 3, 0.3, 0.08, coat=0.6),
                  pl.mat('pb3', ['#5B8F94', '#86B8B4'], 3, 0.3, 0.08, coat=0.6)]
        reeds(blade, cat, pl.at(26, 712, -0.4), 1.2, 30, 8, 3)
        pl.cluster(dew, pl.at(90, 712, -0.8), 0.68, 40, 5, 0.22)
        pl.cluster(dew, pl.at(668, 713, -0.9), 0.4, 42, 4, 0.24)
        for i, (px, r) in enumerate([(8, 0.24), (54, 0.2), (116, 0.17), (76, 0.12), (132, 0.09),
                                     (768, 0.27), (716, 0.22), (742, 0.14), (690, 0.13), (650, 0.09)]):
            pl.ball(pebble[i % 3], pl.at(px, 712 - r * 40, -1.1 - 0.1 * (i % 5)), r, (1.2, 1, 0.72))
        # daisies on the right bank
        white = pl.mat('petal', ['#FFF4E2', '#FFFFFF'], 3, 0.45, 0.0, coat=0.2)
        heart = pl.mat('heart', ['#FFB52E', '#FFD35C'], 5, 0.45, 0.2, coat=0.3)
        for px, py, r in [(738, 608, 0.17), (768, 634, 0.15), (706, 642, 0.14)]:
            foot, c = pl.at(px + (738 - px) * 0.3, 706, -0.45), pl.at(px, py, -0.6)
            pl.rod(blade, foot, c, 0.03, 0.022, 12)
            for i in range(9):
                a = i / 9 * TAU + px
                pl.ball(white, c + Vector((math.cos(a) * r * 0.72, -0.02, math.sin(a) * r * 0.72)), r * 0.36, (1, 0.45, 1), 2)
            pl.ball(heart, c + Vector((0, -0.05, 0)), r * 0.42, (1, 0.7, 1))
        for px, py, turn in [(724, 676, -1), (756, 670, 1), (742, 654, 1)]:
            c = pl.at(px, py, -0.62)
            pl.rod(blade, c, c + Vector((turn * 0.2, 0, 0.12)), 0.055, 0.012, 14)
            pl.ball(blade, c, 0.056, sub=2)


# ------------------------------------------------------------------ 3 Sandstone Canyon

STRATA = ['#D9502B', '#F08B3E', '#E2632F', '#FFC476', '#EE7A38', '#C9432A', '#FFAE5C']


def strata(rough=0.5):
    return [pl.mat('strata', [c, c], 2.0, rough, 0.12, coat=0.2) for c in STRATA]


def mesa(tones, px, top, y, r, seed, foot=-0.6, taper=0.82, squash=0.8, layer=(0.2, 0.42)):
    """A tower of rounded rock layers, each its own colour; (px, top) is where its flat top lands."""
    rnd = random.Random(seed)
    peak = pl.at(px, top, y)
    z, k = foot, seed
    while z < peak.z - 0.04:
        h = min(rnd.uniform(*layer), peak.z - z)
        if peak.z - z - h < 0.1:
            h = peak.z - z
        t = (z - foot) / (peak.z - foot)
        size = r * (1 + (taper - 1) * t) * rnd.uniform(0.89, 1.06)
        bm = pl.bmesh.new()
        n = 40
        rings = []
        for lz, lk in ((0, 0.95), (0.12, 1.0), (0.88, 1.0), (1.0, 0.94)):
            ring = []
            for i in range(n):
                a = i / n * TAU
                wob = (1 + 0.13 * pl.noise.noise(Vector((math.cos(a) * 1.5 + seed, math.sin(a) * 1.5, z * 0.35)))
                       + 0.07 * pl.noise.noise(Vector((math.cos(a) * 4 + seed, math.sin(a) * 4, z * 0.8))))
                ring.append(bm.verts.new((peak.x + math.cos(a) * size * lk * wob,
                                          y + math.sin(a) * size * lk * wob * squash, z + h * lz)))
            rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            for i in range(n):
                bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        bm.faces.new(rings[-1])
        pl.obj('layer', bm, tones[k % len(tones)], bevel=0.02)
        z += h
        k += 1


def arch(material, px, foot, y, inner, outer, height, depth=0.34, seed=0):
    """A natural stone arch standing on row `foot`: inner and outer are half widths, height is the crown."""
    base = pl.at(px, foot, y)
    bm = pl.bmesh.new()
    n, m = 64, 20
    rows = []
    for i in range(n + 1):
        a = math.pi * i / n
        c, s = -math.cos(a), math.sin(a)
        # legs stay upright, the crown is flatter than a circle
        up = s ** 0.62
        i_x, i_z = c * inner * (1 + 0.1 * (1 - up)), up * (height - (outer - inner) * 0.92)
        o_x, o_z = c * outer * (1 + 0.12 * (1 - up)), up * height
        mid = Vector(((i_x + o_x) / 2, 0, (i_z + o_z) / 2))
        half = Vector(((o_x - i_x) / 2, 0, (o_z - i_z) / 2))
        row = []
        for j in range(m):
            b = j / m * TAU
            cb, sb = math.cos(b), math.sin(b)
            sx = math.copysign(abs(cb) ** 0.55, cb)
            sy = math.copysign(abs(sb) ** 0.55, sb)
            p = mid + half * sx
            z = p.z + base.z
            ledge = 0.05 * math.copysign(abs(math.sin(z * 8.5 + seed)) ** 0.5, math.sin(z * 8.5 + seed))
            lump = 1 + 0.04 * pl.noise.noise(Vector((p.x * 1.6 + seed, sy, p.z * 1.6)))
            row.append(bm.verts.new((base.x + p.x * lump + ledge * (1 if p.x > 0 else -1) * (0.3 + 0.7 * abs(sx)),
                                     y + sy * (depth + ledge * 0.6) * lump, base.z + p.z * (0.97 + 0.03 * lump))))
        rows.append(row)
    for i in range(n):
        for j in range(m):
            bm.faces.new((rows[i][j], rows[i][(j + 1) % m], rows[i + 1][(j + 1) % m], rows[i + 1][j]))
    pl.bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    pl.obj('arch', bm, material)


def palm(bark, leaf, pos, h, lean, seed, fronds=9):
    """A plump palm: ringed trunk, broad drooping fronds, a few nuts."""
    rnd = random.Random(seed)
    x, y, z = pos
    n = 9
    for i in range(n):
        t = i / n
        r = h * (0.075 - t * 0.03)
        pl.cyl(bark, (x + lean * t * t, y, z - 0.04 + h * t), r * 0.86, r * 1.1, h / n * 1.05, 16, 0.012)
    top = Vector((x + lean, y, z + h))
    for i in range(fronds):
        a = i / fronds * TAU + rnd.uniform(-0.15, 0.15)
        reach = h * rnd.uniform(0.46, 0.56)
        d = Vector((math.cos(a), math.sin(a) * 0.75, 0))
        pts = [top + Vector((0, 0, 0.0)), top + d * reach * 0.4 + Vector((0, 0, h * 0.15)),
               top + d * reach * 0.8 + Vector((0, 0, h * 0.04)), top + d * reach + Vector((0, 0, -h * 0.2))]
        o = pl.ribbon(leaf, pts, [h * 0.03, h * 0.095, h * 0.085, 0.004])
        # folded along the midrib, thick enough to catch a highlight
        for i2, v in enumerate(o.data.vertices):
            v.co.z -= h * 0.045 * (abs(i2 % 5 - 2) / 2) ** 1.4
        o.modifiers.new('thick', 'SOLIDIFY').thickness = h * 0.016
    nut = pl.mat('nut', ['#8A4A1E', '#C97C32'], 4, 0.35, 0.1, coat=0.5)
    for i in range(3):
        a = -math.pi / 2 + (i - 1) * 0.8
        pl.ball(nut, top + Vector((math.cos(a) * h * 0.07, math.sin(a) * h * 0.07, -h * 0.05)), h * 0.055)


def lanterns(path, colors, size=0.2, y=1.2):
    """Little paper lanterns on a rope that starts, sags and ends at the three picture points of `path`."""
    rope = pl.plain('#6B3D20', 0.6)
    brass = pl.gold('#FFC347', 0.22)
    pts = []
    (x0, y0), (xm, ym), (x1, y1) = path
    for i in range(33):
        t = i / 32
        pts.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + (ym - (y0 + y1) / 2) * 4 * t * (1 - t)))
    for a, b in zip(pts, pts[1:]):
        pl.rod(rope, pl.at(*a, y), pl.at(*b, y), 0.018, None, 8)
    for i, c in enumerate(colors):
        t = (i + 0.75) / (len(colors) + 0.5)
        px, py = pts[round(t * 32)]
        top = pl.at(px, py, y)
        r = size * (1.12 if i % 2 else 0.92)
        paper = pl.rig.material('paper', c, rough=0.45, coat=0.3, emit=c, emit_strength=0.85)
        z = top.z - 0.1 - r * 0.95
        pl.rod(rope, top, (top.x, y, top.z - 0.1), 0.012, None, 8)
        pl.ball(paper, (top.x, y, z), r, (1, 1, 0.92), 4)
        for k in (-0.55, 0.0, 0.55):
            pl.torus(brass, (top.x, y, z + k * r * 0.92), r * math.sqrt(1 - k * k) * 1.0, 0.009, seg=32)
        for k in (-1, 1):
            pl.cyl(brass, (top.x, y, z + k * r * 0.9 - 0.025), r * 0.42, r * 0.42, 0.05, 20, 0.012)
        pl.ball(brass, (top.x, y, z - r * 1.12), r * 0.13)
        pl.halo(px, py + (0.1 + r * 0.95) * 100, r * 260, c, y + 0.6, 0.16)


def canyon():
    pl.reset(ambient=0.42, key=2.4, key_color=(1.0, 0.86, 0.7))
    tones = strata()
    rose = [pl.mat('rose', [c, d], 1.6, 0.6, 0.15, coat=0.12) for c, d in
            (('#8A3F38', '#A5524A'), ('#B8705C', '#CC8870'), ('#9C4C44', '#B4645A'), ('#D29A7C', '#E8B898'), ('#A65A4E', '#BE7464'))]
    layers = pl.banded('layers', ['#A54C3E', '#C97A5C', '#B25C4A', '#E4AC84', '#BF6A52'], 0.95, 0.5, 0.2, 0.22)
    sand = pl.mat('sand', ['#B87A5C', '#D89A74', '#F0BE94'], 1.2, 0.75, 0.25, stretch=(0.5, 2.2, 1))
    wood = pl.mat('wood', ['#8A5228', '#BC7E44', '#E8B46C'], 3.0, 0.55, 0.2, coat=0.2)
    rope = pl.plain('#D9B27A', 0.7)
    leaf = pl.mat('leaf', ['#4C7A3C', '#7E9E4C', '#B8C468'], 2.0, 0.4, 0.05, coat=0.3)
    pl.rim('#FFD9A8', 2.4)
    # shade all round, one bright gap of sky
    pl.sky('#6FB4BC', '#FFE6B4', '#F8C48C', [(400, 190, 230, '#FFF8DC')], high='#CFE2CC')
    pl.awning('#FFE9BC', '#B8503C')
    pl.ground(None, 3.5, 13.0, material=sand, lump=0.05)
    # the gorge closes behind the rock, wall behind wall
    dusk = [pl.mat('dusk', [c, d], 1.0, 0.75, 0.06) for c, d in (('#6E3A3A', '#7E4644'), ('#7E4644', '#8E5450'), ('#623434', '#724040'))]
    for px, top, y, r, seed in [(300, 268, 11.0, 1.0, 2), (480, 282, 10.6, 1.0, 7), (390, 330, 9.6, 1.1, 4)]:
        mesa(dusk, px, top, y, r, seed, foot=1.0, taper=0.8, layer=(0.4, 0.7))
    pl.haze('#E0A088', 8.6, 300, 540, 0.3)
    # the two walls: undercut layers that lean in over the path
    for px, top, y, r, seed in [(-30, 120, 7.4, 1.25, 1), (26, 206, 7.0, 0.62, 3), (800, 120, 7.2, 1.2, 2), (704, 206, 6.8, 0.6, 5),
                                (268, 360, 6.8, 0.42, 9), (128, 404, 9.0, 0.4, 13), (176, 372, 9.6, 0.42, 14), (640, 326, 6.2, 0.46, 11)]:
        mesa(rose, px, top, y, r, seed, foot=0.4, taper=1.06 if top < 220 else 0.9, layer=(0.22, 0.46))
    # the landmark: a stone arch on the left, the hanging bridge from its shoulder to the other wall
    for px, top, y, r, seed in [(62, 448, 4.2, 0.66, 4), (194, 456, 4.0, 0.5, 0), (-10, 470, 3.8, 0.6, 6)]:
        mesa(tones, px, top, y, r, seed, layer=(0.16, 0.28), taper=0.94)
    arch(layers, 150, 442, 4.4, 0.46, 0.88, 2.2, 0.34, 1)
    pl.halo(150, 348, 120, '#FFD49C', 5.7, 0.22)
    pl.point(pl.at(150, 364, 5.3), '#FFD9A0', 10, 0.3)
    a, b, sag, y = (156, 208), (690, 206), 240, 4.6
    n, pts = 44, []
    for i in range(n + 1):
        t = i / n
        pts.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + (sag - (a[1] + b[1]) / 2) * 4 * t * (1 - t)))
    for i in range(n):
        p, q = pl.at(*pts[i], y), pl.at(*pts[i + 1], y)
        pl.box(wood, p, (0.118, 0.62, 0.075), bevel=0.014, tilt=0.06 * math.sin(i * 2.7))
        for d in (-0.25, 0.25):
            up = Vector((0, d, 0.34))
            pl.rod(rope, p + up, q + up, 0.03, None, 8)
            if i % 3 == 0:
                pl.rod(rope, p + Vector((0, d, 0)), p + up, 0.018, None, 6)
    for px, py in (a, b):
        for d in (-0.25, 0.25):
            pl.rod(wood, pl.at(px, py + 8, y + d), pl.at(px, py - 46, y + d), 0.05, 0.045, 12, 0.01)
    # right: low shelves, a dry tree and a path lantern
    for px, top, y2, r, seed in [(764, 420, 4.4, 0.72, 3), (668, 480, 4.0, 0.5, 6)]:
        mesa(tones, px, top, y2, r, seed, layer=(0.16, 0.28), taper=0.92)
    for px, py, r, seed in [(748, 408, 0.24, 1), (776, 398, 0.3, 2), (716, 418, 0.16, 3), (20, 456, 0.2, 5)]:
        pl.leafy(leaf, pl.at(px, py, 4.2), r, seed, (1.3, 1, 0.75))
    lanterns([(642, 366), (668, 366), (694, 366)], ['#FFA92E'], 0.12, 3.9)
    pl.shaft('#FFE8BC', 330, 470, 210, 6.0, 0.34, 560)
    pl.ridge(sand, -3.1, [(-60, 556), (110, 572), (210, 606), (390, 650), (570, 606), (670, 570), (840, 554)], 0.8, 0.05, 3)
    rnd = random.Random(3)
    for i in range(11):
        px = rnd.choice([rnd.uniform(-10, 210), rnd.uniform(570, 780)])
        pl.rock(tones[i % 7], pl.at(px, rnd.uniform(500, 566), 2.8), rnd.uniform(0.1, 0.19), 20 + i, (1.2, 1, 0.75), 0.12)
    with pl.front():
        jade = pl.gem('#17DB8C', 0.45)
        cactus = pl.mat('cactus', ['#1E8F4E', '#3DB862', '#86DC6A'], 3, 0.4, 0.1, coat=0.3)
        bloom = pl.glow('#FF6FA0', 0.4)
        for i, (px, top, r) in enumerate([(8, 624, 0.42), (64, 672, 0.3), (770, 606, 0.4), (716, 684, 0.34)]):
            y = -0.4 - 0.4 * (i % 2)
            z, k, peak = pl.at(0, 716, y).z, i, pl.at(0, top, y).z
            while z < peak - 0.05:
                h = min(0.2 if i < 2 else 0.24, peak - z)
                pl.cyl(tones[k % 7], (pl.at(px, 0, y).x, y, z), r * (1.0 if k % 2 else 0.92), r * 0.94, h, 24, 0.04)
                z += h
                k += 1
        c = pl.at(44, 670, -0.5)
        for j in range(9):  # barrel cactus: a ring of plump ribs
            a = j / 9 * TAU
            pl.ball(cactus, c + Vector((math.cos(a) * 0.085, math.sin(a) * 0.085, 0.1)), 0.15, (0.72, 0.72, 1.25))
        pl.ball(bloom, c + Vector((0, -0.05, 0.31)), 0.06, (1.2, 1.2, 0.8))
        pl.cluster(jade, pl.at(106, 714, -1.2), 0.76, 50, 5, 0.21)
        pl.cluster(jade, pl.at(664, 714, -1.3), 0.42, 52, 4, 0.22)
        pl.rock(tones[3], pl.at(134, 714, -1.4), 0.12, 60, (1.2, 1, 0.8), 0.12)
        pl.rock(tones[1], pl.at(690, 715, -1.4), 0.1, 61, (1.2, 1, 0.8), 0.12)
        # a paper lantern left on the low rock
        paper = pl.rig.material('paper', '#FFB02E', rough=0.45, coat=0.3, emit='#FFA928', emit_strength=0.9)
        brass = pl.gold('#FFC347', 0.22)
        c = pl.at(714, 665, -0.85)
        pl.ball(paper, c, 0.21, (1, 1, 0.95), 4)
        for k in (-0.55, 0.0, 0.55):
            pl.torus(brass, c + Vector((0, 0, k * 0.2)), 0.21 * math.sqrt(1 - k * k), 0.011, seg=32)
        for k in (-1, 1):
            pl.cyl(brass, c + Vector((0, 0, k * 0.19 - 0.03)), 0.095, 0.095, 0.06, 20, 0.012)
        pl.torus(brass, c + Vector((0, 0, 0.27)), 0.055, 0.012, True, 24)


# ------------------------------------------------------------------ 4 Amethyst Grotto

def crystal(name, deep, light, lit=0.45):
    """Facets that go from a deep heart to pale edges, lit a little from within."""
    m = pl.rig.material(name, deep, metal=0.25, rough=0.08, coat=0.9)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    face = nt.nodes.new('ShaderNodeLayerWeight')
    face.inputs['Blend'].default_value = 0.42
    ramp = pl._ramp(nt, [deep, light], 0.1, 0.95)
    nt.links.new(face.outputs['Facing'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], p.inputs['Base Color'])
    nt.links.new(ramp.outputs['Color'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = lit
    return m


def pillar(material, base, h, r, tilt=(0.0, 0.0), sides=7, twist=0.35):
    """A big cut crystal: straight sides, a shoulder of facets, then the point."""
    bm = pl.bmesh.new()
    rings = []
    for z, k, turn in ((0.0, 0.8, 0.0), (0.62, 1.0, 0.0), (0.82, 0.68, 0.5), (0.94, 0.3, 1.0)):
        rings.append([bm.verts.new((math.cos(twist + (i + turn * 0.5) / sides * TAU) * r * k,
                                    math.sin(twist + (i + turn * 0.5) / sides * TAU) * r * k, z * h))
                      for i in range(sides)])
    tip = bm.verts.new((r * 0.08, 0, h))
    for a, b in zip(rings, rings[1:]):
        for i in range(sides):
            j = (i + 1) % sides
            if a is rings[0]:
                bm.faces.new((a[i], a[j], b[j], b[i]))
            else:
                bm.faces.new((a[i], a[j], b[i]))
                bm.faces.new((a[j], b[j], b[i]))
    for i in range(sides):
        bm.faces.new((rings[-1][i], rings[-1][(i + 1) % sides], tip))
    m = Matrix.Translation(Vector(base)) @ Matrix.Rotation(tilt[0], 4, 'X') @ Matrix.Rotation(tilt[1], 4, 'Y')
    pl.bmesh.ops.transform(bm, matrix=m, verts=bm.verts[:])
    return pl.obj('pillar', bm, material, smooth=False, bevel=h * 0.012)


def stalactite(material, px, tip, y, r, seed):
    """A drooping stone cone that hangs from behind the awning down to row `tip`."""
    top, end = pl.at(px, 40, y), pl.at(px, tip, y)
    rnd = random.Random(seed)
    bm = pl.bmesh.new()
    rings, n = [], 20
    for k in range(13):
        t = k / 12
        rr = r * ((1 - t) ** 0.75 * (1 + 0.12 * math.sin(t * 17 + seed)) + 0.03)
        rings.append([bm.verts.new((top.x + math.cos(i / n * TAU) * rr * (1 + 0.12 * pl.noise.noise(
            Vector((math.cos(i / n * TAU) * 1.7, math.sin(i / n * TAU) * 1.7, seed + t * 2)))) + t * rnd.uniform(-0.01, 0.01),
            y + math.sin(i / n * TAU) * rr, top.z + (end.z - top.z) * t)) for i in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((b[i], b[(i + 1) % n], a[(i + 1) % n], a[i]))
    bm.faces.new(list(reversed(rings[-1])))
    pl.obj('stalactite', bm, material)


def mushroom(cap, stem, pos, h, lean=0.0):
    p = Vector(pos)
    pl.rod(stem, p, p + Vector((lean * h, 0, h)), h * 0.13, h * 0.1, 14)
    pl.ball(cap, p + Vector((lean * h, 0, h)), h * 0.46, (1, 1, 0.62))


def grotto():
    pl.reset(ambient=0.34, key=1.7, key_color=(1.0, 0.88, 0.68))
    stone = pl.mat('stone', ['#1C4A48', '#2C6A62', '#4F9480'], 1.1, 0.36, 0.2, coat=0.5)
    wall = pl.mat('wall', ['#1A4442', '#255A54', '#357468'], 0.8, 0.55, 0.12, coat=0.2)
    dim = pl.mat('dim', ['#1A4846', '#28625A', '#438470'], 1.2, 0.5, 0.2, coat=0.25)
    pool = pl.mat('pool', ['#0E4646', '#1A6660', '#47A48E'], 1.3, 0.08, 0.3, coat=0.6, stretch=(0.4, 1.5, 1))
    moss = pl.mat('moss', ['#3C7A34', '#6FA844', '#B4D25C'], 3.0, 0.75, 0.35, emit=0.05)
    violet = crystal('violet', '#7A1FE0', '#D9A2FF', 0.75)
    magenta = crystal('magenta', '#B428D0', '#FFB0F2', 0.7)
    aqua = crystal('aqua', '#0FA6A8', '#B8FFE8', 0.4)
    ivy = pl.mat('ivy', ['#3E8B3A', '#79B945', '#C0DE66'], 2.5, 0.55, 0.15, coat=0.2, emit=0.08)
    pl.rim('#7FE0C0', 1.6)
    pl.sky('#0E3A3A', '#123F3E', '#1C5A54', [(379, 360, 150, '#2F7A6A')])
    pl.awning('#EADFB8', '#1F8A78')
    rnd = random.Random(12)
    # walls of worn boulders that close round a tunnel: the lanterns show the way in
    for gy in range(9):
        for gx in range(13):
            px = -40 + gx * 72 + (gy % 2) * 36 + rnd.uniform(-14, 14)
            py = 70 + gy * 62 + rnd.uniform(-12, 12)
            off = math.hypot((px - 370) / 150, (py - 390) / 170)
            if off < 1:
                continue
            y = 11.5 - 4.6 * min(1.0, (off - 1) / 1.3)
            pl.rock(wall if gx % 3 else dim, pl.at(px, py, y + rnd.uniform(-0.4, 0.4)), rnd.uniform(0.56, 0.8), 100 + gy * 13 + gx,
                    (1.1, 0.75, 1), 0.14, 7)
    # one violet seam, high up on the right
    seam = [(566, 196), (600, 214), (640, 208), (678, 232), (716, 226), (752, 252)]
    for i, (px, py) in enumerate(seam):
        for j in range(3):
            h = 0.42 + 0.34 * ((i * 7 + j * 5) % 5) / 5
            pillar((violet, magenta, violet)[j], pl.at(px + (j - 1) * 13, py + 10, 5.8), h, h * 0.2,
                   (0.6 + 0.2 * j, (j - 1) * 0.6 + 0.1 * math.sin(i * 3)), 6)
    pl.halo(660, 214, 150, '#A85CFF', 5.2, 0.42)
    pl.point(pl.at(660, 250, 4.6), '#B070FF', 12, 0.4)
    # moss drapes from every ledge
    for px, top, n, seed in [(92, 140, 7, 1), (268, 122, 4, 2), (30, 330, 5, 3), (520, 132, 5, 4), (548, 126, 8, 5), (744, 320, 6, 6),
                             (62, 170, 4, 7), (700, 296, 4, 8)]:
        for i in range(n):
            pl.leafy(ivy, pl.at(px + 6 * math.sin(i * 1.7 + seed), top + i * 17, 5.2), 0.16 - 0.013 * i, seed * 9 + i, (1.1, 0.8, 1))
    for px, tip, y, r, seed in [(8, 260, 4.4, 0.42, 2), (268, 196, 6.4, 0.2, 3), (470, 186, 6.2, 0.24, 4), (786, 210, 4.2, 0.36, 7),
                                (436, 158, 6.8, 0.16, 8), (330, 170, 6.8, 0.16, 9)]:
        stalactite(stone if px < 300 else dim, px, tip, y, r, seed)
    pl.ground(None, 3.5, 13.0, material=pool, lump=0.02)
    # the lantern chain: six lamps on one chain that runs from beside the buttons into the depth
    iron = pl.plain('#3A2A1C', 0.5, 0.6)
    brass = pl.gold('#FFC347', 0.22)
    lit = pl.glow('#FFC65A', 5.0)
    chain = [(138, 194, 2.6, 0.26), (190, 232, 3.6, 0.21), (227, 264, 5.0, 0.16), (253, 290, 6.6, 0.12), (272, 310, 8.4, 0.09), (286, 324, 10.0, 0.07)]
    ends = [(40, 130, 2.0)] + [(px, py, y) for px, py, y, _ in chain]
    for (ax, ay, ad), (bx, by, bd) in zip(ends, ends[1:]):
        prev = None
        for i in range(9):
            t = i / 8
            q = pl.at(ax + (bx - ax) * t, ay + (by - ay) * t + 12 * math.sin(t * math.pi), ad + (bd - ad) * t)
            if prev is not None:
                pl.rod(iron, prev, q, 0.02, None, 6)
            prev = q
    for i, (px, py, y, r) in enumerate(chain):
        c = pl.at(px, py, y) - Vector((0, 0, r * 2.1))
        pl.rod(iron, c + Vector((0, 0, r * 1.5)), c + Vector((0, 0, r * 2.1)), r * 0.09, None, 8)
        pl.cyl(brass, c + Vector((0, 0, r * 0.8)), r * 0.98, r * 0.2, r * 0.7, 24, 0.012)
        pl.cyl(lit, c + Vector((0, 0, -r * 0.75)), r * 0.66, r * 0.66, r * 1.55, 24, 0.0)
        pl.cyl(brass, c + Vector((0, 0, -r * 1.05)), r * 0.9, r * 0.8, r * 0.34, 24, 0.012)
        for j in range(6):
            a = j / 6 * TAU + 0.3
            o = Vector((math.cos(a) * r * 0.74, math.sin(a) * r * 0.74, 0))
            pl.rod(brass, c + o + Vector((0, 0, -r * 0.8)), c + o + Vector((0, 0, r * 0.85)), r * 0.07, None, 8)
        x, z = pl.pixel(c)
        pl.halo(x, z, 260 * r + 26, '#FFB24A', y - 0.6, 0.62)
        pl.point(c + Vector((0.05, -r * 2.4, -r)), '#FFB95A', 90 * r * r + 3, 0.15)
    # ledges at both sides, thick with moss; toadstools instead of crystals
    for i, (px, py, y, s) in enumerate([(30, 500, 4.4, 0.95), (130, 520, 4.2, 0.72), (-20, 440, 4.6, 0.7), (90, 560, 3.4, 0.5), (190, 552, 3.4, 0.34)]):
        pl.rock(stone, pl.at(px, py, y), s, 200 + i, (1.2, 0.9, 0.95), 0.14, 8, 5)
    for i, (px, py, y, s) in enumerate([(738, 500, 5.0, 0.95), (644, 526, 4.8, 0.55), (800, 440, 5.2, 0.8), (720, 566, 4.0, 0.5)]):
        pl.rock(dim, pl.at(px, py, y), s, 230 + i, (1.2, 0.9, 0.9), 0.14, 8, 5)
    for px, py, r, seed in [(20, 414, 0.34, 3), (84, 442, 0.24, 4), (140, 466, 0.22, 5), (742, 420, 0.36, 6), (690, 456, 0.22, 7), (634, 484, 0.2, 8),
                            (778, 392, 0.26, 9), (184, 526, 0.16, 10)]:
        pl.leafy(moss, pl.at(px, py, 3.7), r, seed, (1.5, 1, 0.42))
    cap = pl.mat('capb', ['#1FC7A8', '#8FF5D4'], 3, 0.3, 0.05, coat=0.5, emit=0.5)
    stem = pl.plain('#D8F4E6', 0.5)
    for px, py, h, lean in [(110, 440, 0.36, -0.1), (134, 452, 0.24, 0.16), (704, 440, 0.4, 0.1), (726, 432, 0.26, -0.2), (660, 470, 0.22, 0.1)]:
        mushroom(cap, stem, pl.at(px, py, 3.4), h, lean)
    pl.haze('#245E58', 3.0, 440, 640, 0.18)
    pl.ridge(stone, -3.1, [(-60, 566), (110, 582), (250, 610), (390, 640), (540, 610), (670, 580), (840, 560)], 0.8, 0.1, 3)
    honey = crystal('honey', '#E07C14', '#FFE6A0', 0.6)  # lamp light, not the violet of the seam
    with pl.front():
        cap = pl.mat('cap', ['#1FC7C2', '#7FF5E4'], 3, 0.3, 0.05, coat=0.5, emit=0.45)
        stem = pl.plain('#D8F4E6', 0.5)
        for i, (px, py, y, size) in enumerate([(2, 676, 0.2, 0.54), (70, 712, -0.2, 0.32), (782, 660, 0.2, 0.56),
                                               (724, 704, -0.2, 0.36)]):
            pl.rock(stone, pl.at(px, py, y), size, 60 + i, (1.15, 0.95, 0.95), 0.14, 8, 5)
        for px, dx, h, r, ty, m in [(92, 0, 1.0, 0.17, 0.02, honey), (92, 0.18, 0.6, 0.12, 0.42, aqua),
                                    (92, -0.18, 0.62, 0.13, -0.4, honey), (92, 0.27, 0.34, 0.08, 0.7, aqua),
                                    (676, 0, 0.6, 0.13, -0.04, aqua), (676, 0.15, 0.38, 0.09, 0.4, honey),
                                    (676, -0.13, 0.36, 0.08, -0.5, aqua)]:
            pillar(m, pl.at(px, 712, -0.8) + Vector((dx, -0.02 * h, 0)), h, r, (0.12, ty), 6)
        for px, py, h, lean in [(40, 660, 0.3, -0.1), (58, 676, 0.2, 0.15), (24, 668, 0.17, -0.2),
                                (736, 672, 0.42, 0.08), (764, 660, 0.3, 0.2), (712, 684, 0.24, -0.2)]:
            mushroom(cap, stem, pl.at(px, py, -0.75), h, lean)
        pl.rock(stone, pl.at(132, 715, -1.2), 0.12, 70, (1.2, 1, 0.8), 0.12)
        pl.rock(stone, pl.at(646, 715, -1.2), 0.1, 71, (1.2, 1, 0.8), 0.12)


def wheel_picture():
    """The turning wheel of place 1: `<n>-life.webp`, 256 px, straight from the front, its light the same all round."""
    pl.reset(ambient=1.0, key=1.2, key_color=(1.0, 0.86, 0.66))

    def build():
        pl.lathe_disc(pl.plain('#22140C', 0.8), (0, 0.4, 0), 1.06, 0.05)
        mill_wheel((0, 0, 0), 1.0)

    pl.life_picture(1, build, 1.14)


PLACES = {1: riverbank, 2: cliffs, 3: canyon, 4: grotto}

if __name__ == '__main__':
    if sys.argv[1:] == ['wheel']:
        wheel_picture()
    else:
        pl.run(PLACES)
