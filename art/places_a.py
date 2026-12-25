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
    pl.reset(ambient=0.6, key=3.1, key_color=(1.0, 0.88, 0.7))  # the last hour before sunset
    basalt = pl.mat('basalt', ['#2B4D78', '#3F6890', '#5C8AB2'], 0.9, 0.26, 0.1, coat=0.8)
    shade = pl.mat('shade', ['#3A5877', '#4A6C8B', '#5E82A0'], 0.9, 0.6, 0.06)
    moss = pl.mat('moss', ['#2C8268', '#4FB07E', '#A5DE8E'], 3.0, 0.7, 0.3)
    sea = pl.mat('sea', ['#1E5470', '#2F7388', '#5C97A0'], 1.6, 0.14, 0.5, coat=0.5, stretch=(0.35, 1.6, 1))
    foam = pl.rig.material('foam', '#FFF1DC', rough=0.5, emit='#FFD9A6', emit_strength=0.3)
    amber = pl.gem('#FFA31A', 0.6)
    pl.rim('#FF8E2E', 5.0)
    pl.sky('#3F93B8', '#FFA45C', '#FFCB74', [(640, 446, 240, '#FFC45E'), (640, 446, 62, '#FFF9E2')], high='#EFA48C')
    pl.awning('#FFF0D2', '#F0982C')
    puff = pl.mat('puff', ['#F3A878', '#FFD2A4', '#FFE9CC'], 0.7, 0.9, 0.0, emit=0.25)
    cloud(puff, 462, 188, 24, 0.5, 1)
    cloud(puff, 300, 176, 26, 0.36, 2)
    cloud(puff, 742, 292, 24, 0.42, 3)
    pl.ground(None, 3.55, 14.0, material=sea, lump=0.03)
    # far headland, a row of soft blue columns stepping down to the sea behind the geode
    steps = [(-60, 190), (235, 206), (300, 236), (390, 212), (470, 236), (535, 272), (575, 322), (605, 390), (630, 520)]

    def headland(px, y):
        for (ax, ay), (bx, by) in zip(steps, steps[1:]):
            if px <= bx:
                return ay + (by - ay) * (px - ax) / (bx - ax)
        return None

    columns(shade, None, ((-40, 628), (9.0, 10.2)), 0.36, headland, 5, jitter=0.14)
    pl.haze('#7FA6B4', 7.0, 330, 540, 0.4)
    pl.halo(648, 440, 170, '#FF9A3A', 8.5, 0.5)
    pl.halo(648, 520, 60, '#FFC46A', 6.0, 0.8)
    # the lighthouse stands on the nearest, highest steps
    stand = [(-40, 215), (40, 250), (78, 330), (112, 372), (232, 372), (262, 440), (300, 520), (330, 580)]

    def stack(px, y):
        for (ax, ay), (bx, by) in zip(stand, stand[1:]):
            if px <= bx:
                if 112 <= px <= 232:
                    return 372 + (4.0 - y) * 26
                return ay + (by - ay) * (px - ax) / (bx - ax) + (4.0 - y) * 30
        return None

    columns(basalt, moss, ((-40, 325), (3.0, 5.0)), 0.33, stack, 8, jitter=0.06)
    lighthouse(172, 388, 3.75, 1.1)
    pl.halo(172, 250, 95, '#FFB65A', 1.0, 0.55)
    low = [(655, 560), (675, 500), (705, 430), (745, 360), (800, 318), (860, 305)]

    def right(px, y):
        for (ax, ay), (bx, by) in zip(low, low[1:]):
            if ax <= px <= bx:
                return ay + (by - ay) * (px - ax) / (bx - ax) + (5.0 - y) * 26
        return None

    columns(basalt, moss, ((655, 840), (3.6, 5.4)), 0.33, right, 13, jitter=0.08)
    pl.haze('#E2A06C', 2.7, 440, 620, 0.2)
    # hexagon pavement at the water's edge, running under the bench
    columns(basalt, moss, ((-40, 830), (-2.4, 2.2)), 0.42,
            lambda px, y: pl.pixel((0, y, pl.floor(y)))[1] - 14 - 26 * abs(px - 390) / 390, 21, cap_from=0.75,
            jitter=0.07)
    rnd = random.Random(4)
    for i in range(26):
        px = rnd.uniform(-10, 790)
        p = pl.on_floor(px, rnd.uniform(2.4, 3.4))
        pl.ball(foam, p, rnd.uniform(0.04, 0.09), (2.4, 1, 0.5), 2)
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


def mill(pos, turn=0.18, s=1.0):
    """The water mill: stone foot, honey planks, a shingled roof and a big wheel facing the viewer."""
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
        # the wheel
        rimwood = pl.mat('rimwood', ['#CC611C', '#F0923C'], 3.0, 0.35, 0.08, coat=0.5)
        wx, wy, wz, r = 0.45, -0.62, 0.24, 0.45
        for y in (wy - 0.09, wy + 0.09):
            pl.torus(rimwood, (wx, y, wz), r * 0.93, 0.04, True, 40)
        pl.torus(dark, (wx, wy - 0.09, wz), r * 0.55, 0.024, True, 32)
        for i in range(12):
            a = i / 12 * TAU + 0.13
            o = pl.box(rimwood, (0, 0, -0.06), (0.05, 0.25, 0.13), bevel=0.012)
            o.matrix_world = (Matrix.Translation((wx + math.cos(a) * r, wy, wz + math.sin(a) * r))
                              @ Matrix.Rotation(math.pi / 2 - a, 4, 'Y'))
            if i % 2 == 0:
                pl.rod(dark, (wx, wy - 0.09, wz), (wx + math.cos(a) * r * 0.93, wy - 0.09, wz + math.sin(a) * r * 0.93),
                       0.028, None, 10)
        pl.rod(dark, (wx, wy - 0.2, wz), (wx, 0, wz), 0.07, None, 20, 0.015)
        pl.rod(brass, (wx, wy - 0.23, wz), (wx, wy - 0.18, wz), 0.05, None, 20, 0.015)
    b = Vector(pos)
    pl.point((b.x - 0.05 * s, b.y - 1.0, b.z + 0.55 * s), '#FFBE66', 5, 0.2)


def riverbank():
    pl.reset(ambient=0.62, key=2.9, key_color=(1.0, 0.89, 0.72))
    grass = pl.mat('grass', ['#4FA23A', '#7CC548', '#B4E25E'], 1.5, 0.65, 0.2, coat=0.1)
    wood1 = pl.mat('hill1', ['#5C9C80', '#74B08C', '#8CC498'], 0.8, 0.8, 0.05)
    wood2 = pl.mat('hill2', ['#2C6A3C', '#3A7E44', '#4F944C'], 0.8, 0.7, 0.05)
    water = pl.mat('water', ['#237FA6', '#38A2C0', '#7ACFD8'], 1.5, 0.16, 0.4, coat=0.4, stretch=(0.35, 1.6, 1))
    foam = pl.rig.material('foam', '#FFFFFF', rough=0.5, emit='#E8FBFF', emit_strength=0.3)
    stone = pl.mat('stone', ['#8D99A3', '#B4BCBF', '#DAD9CF'], 2.6, 0.4, 0.15, coat=0.35)
    bark = pl.mat('bark', ['#6B3F20', '#99602F'], 4, 0.6, 0.3)
    leaves = pl.mat('leaves', ['#3E9A40', '#66BE48', '#A6DD55'], 2.4, 0.55, 0.3, coat=0.15)
    blade = pl.mat('blade', ['#4E9C35', '#86C945'], 2.0, 0.45, 0.05, coat=0.3)
    cat = pl.mat('cattail', ['#7A421D', '#A8652E'], 3.0, 0.55, 0.1, coat=0.2)
    sand = pl.mat('sand', ['#DDBB7C', '#F3DCA0'], 2.0, 0.7, 0.2)
    pl.sky('#3FA6E6', '#FFD2A6', '#FFE2B8', [(10, 340, 200, '#FFEFB4')], high='#86CBEA')
    pl.awning('#FFF6E0', '#6DBB45')
    puff = pl.mat('puff', ['#FFD9BE', '#FFF0DE', '#FFFFFF'], 0.7, 0.9, 0.0, emit=0.3)
    cloud(puff, 470, 168, 26, 0.5, 4)
    cloud(puff, 285, 196, 26, 0.36, 5)
    cloud(puff, 706, 232, 26, 0.4, 6)
    pl.ground(None, 3.5, 14.0, material=water, lump=0.02)
    pl.ridge(wood1, 12.0, [(-60, 330), (60, 322), (220, 300), (330, 262), (470, 250), (600, 292), (720, 330), (840, 316)],
             2.0, 0.1, 1)
    pl.haze('#FFD9AE', 11.0, 260, 470, 0.4)
    # the wooded hill behind the geode is deep and even, so the finish has nothing to darken there
    crown = [(-60, 500), (40, 400), (120, 322), (200, 284), (270, 262), (340, 236), (420, 222), (500, 238), (560, 288),
             (612, 362), (680, 440), (740, 500)]
    pl.ridge(wood2, 9.0, crown, 1.6, 0.12, 4)
    rnd = random.Random(9)
    for i in range(150):
        k = rnd.random() * (len(crown) - 3) + 1
        (ax, ay), (bx, by) = crown[int(k)], crown[int(k) + 1]
        t = k % 1
        drop = (i / 150) ** 1.2 * 230
        r = rnd.uniform(0.26, 0.42)
        px, py = ax + (bx - ax) * t, ay + (by - ay) * t + drop + r * 62
        if py < 500:
            pl.ball(wood2, pl.at(px, py, 7.9 - drop * 0.008), r, (1, 0.8, 1.05))
    pl.haze('#7FB59A', 6.6, 400, 560, 0.3)
    # left bank with the mill, right bank with its trees
    pl.ridge(grass, 5.2, [(-60, 398), (60, 388), (184, 397), (226, 424), (262, 500), (292, 580)], 1.2, 0.05, 2)
    mill(pl.at(144, 392, 4.0), 0.16, 1.16)
    pl.ridge(grass, 5.4, [(530, 580), (572, 508), (640, 452), (730, 428), (840, 418)], 1.2, 0.05, 7)
    tree(bark, leaves, pl.at(704, 452, 5.0), 1.75, 3)
    tree(bark, leaves, pl.at(778, 446, 4.7), 1.35, 11)
    tree(bark, leaves, pl.at(628, 470, 5.2), 0.95, 17)
    tree(bark, leaves, pl.at(26, 398, 5.6), 1.5, 23)
    # the tail race runs from the wheel down to the river
    fall = [pl.at(212, 402, 3.0), pl.at(202, 440, 2.7), pl.at(178, 482, 2.5), pl.at(146, 530, 2.3), pl.at(138, 575, 2.0)]
    pl.ribbon(water, fall, [0.1, 0.13, 0.17, 0.24, 0.32])
    for i in range(16):
        q = pl.at(210 + rnd.uniform(-34, 36), 408 + rnd.uniform(-7, 8), 2.85)
        pl.ball(foam, q, rnd.uniform(0.03, 0.075), sub=2)
    for i, (px, py, s) in enumerate([(232, 452, 0.13), (164, 438, 0.12), (222, 502, 0.16), (128, 484, 0.13),
                                     (200, 540, 0.14), (92, 522, 0.16)]):
        pl.rock(stone, pl.at(px, py, 2.5), s, 70 + i, (1.2, 1, 0.8), 0.12, 5)
    # stepping stones over the bend
    for i, (px, y, r) in enumerate([(300, 2.9, 0.27), (372, 2.7, 0.31), (452, 2.7, 0.29), (528, 2.9, 0.31), (596, 3.1, 0.25)]):
        p = pl.on_floor(px, y)
        pl.cyl(stone, (p.x, p.y, p.z - 0.1), r * 1.05, r, 0.26, 32, 0.08)
        pl.torus(foam, (p.x, p.y, p.z + 0.02), r * 1.1, 0.02)
    # near bank
    pl.ridge(sand, 1.4, [(-60, 566), (120, 582), (390, 606), (650, 584), (840, 560)], 0.9, 0.04, 3)
    pl.ridge(grass, -3.1, [(-60, 590), (140, 606), (390, 632), (640, 608), (840, 586)], 0.9, 0.05, 5)
    petals = [pl.glow('#FFF3A0', 0.35), pl.glow('#FF9FBF', 0.35), pl.glow('#FFFFFF', 0.3)]
    for i in range(34):
        px = rnd.choice([rnd.uniform(0, 130), rnd.uniform(650, 780)])
        pl.ball(petals[i % 3], pl.at(px, rnd.uniform(430, 505) + (24 if px > 390 else 0), 3.6 if px < 390 else 3.8),
                0.035, (1, 1, 0.8), 2)
    for px, py, h, seed in [(66, 560, 0.62, 5), (724, 556, 0.6, 6), (642, 566, 0.42, 7)]:
        reeds(blade, cat, pl.at(px, py, 1.9), h, seed)
    pl.shaft('#FFF1C4', -120, 120, 300, 2.2, 0.16, 600)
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
            lump = 1 + 0.1 * pl.noise.noise(Vector((p.x * 1.6 + seed, sy, p.z * 1.6)))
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
    pl.reset(ambient=0.62, key=3.0, key_color=(1.0, 0.9, 0.74))
    tones = strata()
    layers = pl.banded('layers', ['#DB5429', '#EE8238', '#E4662F', '#F9AE5C', '#EC7836'], 0.95, 0.5, 0.2, 0.22)
    soft = pl.banded('soft', ['#E07A4C', '#EC9A60', '#E48A54', '#F2B276'], 1.2, 0.7, 0.0, 0.25)
    sand = pl.mat('sand', ['#EFA24E', '#F9BE6C', '#FFDB94'], 1.2, 0.75, 0.25, stretch=(0.5, 2.2, 1))
    water = pl.mat('water', ['#0FA7A0', '#2CCBBB', '#A5F3DF'], 2.0, 0.08, 0.2, coat=0.6, stretch=(0.5, 1.6, 1))
    leaf = pl.mat('leaf', ['#1F9A55', '#48C15C', '#A2E35A'], 2.0, 0.4, 0.05, coat=0.35)
    bark = pl.mat('bark', ['#A8693A', '#D29A5C'], 3, 0.6, 0.2, coat=0.1)
    pl.sky('#1FA3B4', '#FFE2A0', '#FFC06C', [(40, 330, 220, '#FFF3C0')], high='#8ED8C4')
    pl.awning('#FFE9BC', '#22AE84')
    puff = pl.mat('puff', ['#FFE3BC', '#FFF6E4', '#FFFFFF'], 0.7, 0.9, 0.0, emit=0.3)
    cloud(puff, 706, 262, 26, 0.36, 6)
    # a jade pool fills the middle ground, so the ground behind the geode is deep and calm by itself
    pool = pl.mat('pool', ['#17666C', '#227C7C', '#359A92'], 1.2, 0.22, 0.3, coat=0.2, stretch=(0.4, 1.4, 1))
    pl.ground(None, 3.5, 13.0, material=pool, lump=0.02)
    pl.ridge(sand, 4.4, [(-60, 500), (90, 498), (190, 510), (262, 560), (300, 640)], 1.0, 0.05, 3)
    pl.ridge(sand, 4.4, [(500, 640), (548, 560), (610, 510), (700, 500), (840, 500)], 1.0, 0.05, 6)
    pl.ridge(sand, -3.1, [(-60, 556), (110, 572), (210, 606), (390, 650), (570, 606), (670, 570), (840, 554)], 0.8, 0.05, 3)
    # far mesas in cool shade: the calm shape behind the geode, each with a sunlit cap
    cool = [pl.mat('cool', [c, c], 1.0, 0.75, 0.05) for c in ('#2F7078', '#3A7F86', '#296870', '#468E92', '#34777E')]
    for px, top, y, r, seed in [(410, 218, 11.0, 1.05, 2), (282, 256, 10.4, 0.8, 7), (522, 270, 10.2, 0.78, 4)]:
        mesa(cool, px, top + 13, y, r, seed, foot=1.2, taper=0.86, layer=(0.38, 0.62))
        mesa([soft], px, top, y, r * 0.88, seed, foot=pl.at(px, top + 14, y).z, taper=0.97)
    pl.haze('#7DB3A8', 8.0, 380, 540, 0.25)
    # the far arch on the right, hazy
    arch(soft, 690, 500, 7.0, 0.55, 1.12, 2.15, 0.5, 5)
    mesa([soft], 800, 262, 7.6, 0.6, 3)
    pl.halo(690, 440, 190, '#FFC27A', 5.6, 0.3)
    # left tower, then the ledge that carries the oasis arch
    mesa(tones, -6, 150, 5.0, 0.8, 1)
    for px, top, y, r, seed in [(120, 398, 4.6, 1.15, 2), (232, 408, 4.4, 0.72, 5), (20, 420, 3.6, 0.7, 4), (150, 470, 3.4, 0.9, 0)]:
        mesa(tones, px, top, y, r, seed, layer=(0.18, 0.3), taper=0.95)
    arch(layers, 172, 402, 4.1, 0.5, 0.93, 1.92, 0.3, 1)
    # the oasis behind it, lit from inside so the arch reads as a doorway to something green
    oasis = pl.mat('oasis', ['#2FAE5E', '#5CD068', '#B4EE66'], 2.0, 0.4, 0.05, coat=0.35, emit=0.32)
    back = pl.at(172, 398, 5.6)
    pl.halo(172, 335, 110, '#FFF0A8', 6.4, 0.6)
    for dx, dz, r, seed in [(-0.4, 0.16, 0.27, 1), (0.38, 0.14, 0.3, 2), (0.08, 0.1, 0.22, 3), (-0.16, 0.12, 0.2, 4)]:
        pl.leafy(oasis, back + Vector((dx, 0.3, dz)), r, seed)
    pl.cyl(water, pl.at(172, 402, 4.5) - Vector((0, 0, 0.1)), 0.42, 0.42, 0.12, 40)
    palm(bark, oasis, pl.at(158, 398, 4.7), 0.92, 0.12, 5, 8)
    lanterns([(140, 262), (172, 262), (204, 262)], ['#FFA92E'], 0.11, 3.9)  # the warm light in the landmark
    pl.point(pl.at(176, 350, 3.4), '#FFC46A', 5, 0.2)
    pl.point(pl.at(172, 330, 4.3), '#FFE9A8', 14, 0.3)
    # right: a low shelf with a palm
    for px, top, y, r, seed in [(770, 452, 3.8, 0.75, 3), (688, 498, 3.4, 0.62, 6)]:
        mesa(tones, px, top, y, r, seed, layer=(0.16, 0.28), taper=0.92)
    palm(bark, leaf, pl.at(742, 452, 3.6), 1.2, -0.2, 8)
    lanterns([(226, 92), (388, 160), (550, 92)], ['#FFB13A', '#2FCF97', '#FF7A3E', '#FFC845'], 0.19)
    rnd = random.Random(3)
    for i in range(9):
        px = rnd.choice([rnd.uniform(-10, 210), rnd.uniform(580, 780)])
        pl.rock(tones[i % 7], pl.at(px, rnd.uniform(536, 566), 2.8), rnd.uniform(0.1, 0.19), 20 + i, (1.2, 1, 0.75), 0.12)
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
    pl.reset(ambient=0.5, key=2.6, key_color=(1.0, 0.88, 0.68))
    stone = pl.mat('stone', ['#14606F', '#1E8791', '#4DBDB2'], 1.1, 0.36, 0.2, coat=0.5)
    wall = pl.mat('wall', ['#1B6470', '#25808A', '#38A39E'], 0.8, 0.55, 0.12, coat=0.2)
    dim = pl.mat('dim', ['#155866', '#1E7882', '#33A09C'], 1.2, 0.5, 0.2, coat=0.25)
    pool = pl.mat('pool', ['#0C5A66', '#14808A', '#3DB9B4'], 1.3, 0.1, 0.35, coat=0.6, stretch=(0.4, 1.5, 1))
    moss = pl.mat('moss', ['#2F9468', '#63C27C'], 3.0, 0.7, 0.2)
    violet = crystal('violet', '#7A1FE0', '#D9A2FF', 0.5)
    magenta = crystal('magenta', '#C81FC0', '#FFB0F2', 0.45)
    aqua = crystal('aqua', '#0FA6C8', '#B8FBFF', 0.45)
    pl.sky('#1C5F66', '#2A7475', '#1E5F68', [(330, 178, 300, '#7FD2B4'), (326, 170, 170, '#FFD26E'), (318, 160, 74, '#FFF3C4')])
    pl.awning('#1FA7A0', '#8E55D9')
    rnd = random.Random(12)
    # the back wall, left open where the daylight falls in
    for gy in range(7):
        for gx in range(11):
            px = -40 + gx * 86 + (gy % 2) * 40 + rnd.uniform(-14, 14)
            py = 70 + gy * 76 + rnd.uniform(-12, 12)
            size = rnd.uniform(0.62, 0.86)
            if math.hypot((px - 330) / 128, (py - 176) / 104) < 1:
                continue
            pl.rock(wall, pl.at(px, py, 9.2 + rnd.uniform(-0.4, 0.4)), size, 100 + gy * 11 + gx, (1.1, 0.75, 1), 0.14, 7)
    # crystals growing out of the wall, small and far, between the awning and the geode
    for px, py, h, tilt, m in [(476, 226, 0.62, 0.35, aqua), (500, 236, 0.44, 0.75, violet), (456, 236, 0.4, -0.1, aqua),
                               (214, 214, 0.42, -0.3, aqua), (232, 222, 0.32, 0.25, violet), (742, 330, 0.5, -0.5, aqua),
                               (560, 330, 0.4, 0.5, violet), (540, 338, 0.3, 0.05, aqua)]:
        pillar(m, pl.at(px, py, 8.1), h, h * 0.2, (0.25, tilt), 6)
    pl.halo(480, 200, 80, '#4FE3F0', 7.6, 0.16)
    pl.haze('#2C7A7C', 7.2, 270, 480, 0.45)
    pl.shaft('#FFDC8C', 190, 330, 210, 6.2, 0.55, 600)
    ivy = pl.mat('ivy', ['#3E9B4A', '#79C955', '#B6E86A'], 2.5, 0.5, 0.1, coat=0.2, emit=0.12)
    for px, top, n, seed in [(262, 118, 5, 1), (292, 108, 3, 2), (366, 104, 6, 3), (396, 112, 3, 4)]:
        for i in range(n):
            pl.leafy(ivy, pl.at(px + 5 * math.sin(i * 1.7 + seed), top + i * 17, 7.8), 0.13 - 0.013 * i, seed * 9 + i,
                     (1.1, 0.8, 1))
    for px, tip, y, r, seed in [(62, 232, 4.8, 0.3, 1), (8, 330, 4.4, 0.42, 2), (244, 196, 5.4, 0.2, 3),
                                (462, 206, 5.2, 0.24, 4), (516, 168, 5.6, 0.2, 5), (742, 262, 4.6, 0.3, 6),
                                (786, 372, 4.2, 0.36, 7), (436, 150, 5.8, 0.16, 8)]:
        stalactite(stone if px < 300 else dim, px, tip, y, r, seed)
    pl.ground(None, 3.5, 13.0, material=pool, lump=0.02)
    # left ledge with the pillar
    for i, (px, py, y, s) in enumerate([(40, 470, 4.4, 0.95), (160, 478, 4.2, 0.92), (258, 512, 4.0, 0.6), (-20, 440, 4.6, 0.8),
                                        (90, 548, 3.4, 0.55), (206, 560, 3.2, 0.42), (10, 566, 3.2, 0.5)]):
        pl.rock(stone, pl.at(px, py, y), s, 200 + i, (1.2, 0.9, 0.95), 0.14, 8, 5)
    pl.leafy(moss, pl.at(36, 398, 3.9), 0.28, 3, (1.5, 1, 0.4))
    pl.leafy(moss, pl.at(272, 462, 3.6), 0.2, 4, (1.5, 1, 0.4))
    pillar(violet, pl.at(166, 414, 3.8), 2.02, 0.4, (0.03, 0.05))
    for px, py, h, r, tx, ty, m in [(112, 412, 1.05, 0.2, 0.1, -0.42, violet), (226, 414, 1.12, 0.21, 0.1, 0.4, magenta),
                                    (140, 420, 0.7, 0.15, 0.35, -0.2, magenta), (198, 422, 0.62, 0.14, 0.4, 0.22, violet),
                                    (84, 418, 0.55, 0.12, 0.2, -0.7, aqua), (250, 424, 0.5, 0.11, 0.2, 0.75, aqua)]:
        pillar(m, pl.at(px, py, 3.55), h, r, (tx, ty), 6)
    pl.halo(166, 330, 150, '#A24DFF', 5.2, 0.35)
    pl.point(pl.at(170, 380, 3.0), '#C27BFF', 8, 0.3)
    # a miner's lantern left at its foot
    brass = pl.gold('#FFC347', 0.22)
    foot = pl.at(168, 430, 2.9)
    pl.cyl(brass, foot, 0.115, 0.1, 0.05, 24, 0.012)
    pl.cyl(pl.glow('#FFC85A', 4.5), foot + Vector((0, 0, 0.05)), 0.075, 0.075, 0.17, 20, 0.0)
    for i in range(4):
        a = i / 4 * TAU + 0.6
        q = foot + Vector((math.cos(a) * 0.09, math.sin(a) * 0.09, 0.04))
        pl.rod(brass, q, q + Vector((0, 0, 0.19)), 0.011)
    pl.cyl(brass, foot + Vector((0, 0, 0.22)), 0.12, 0.04, 0.08, 24, 0.012)
    pl.torus(brass, foot + Vector((0, 0, 0.34)), 0.06, 0.012, True, 24)
    pl.halo(168, 412, 90, '#FFB347', 2.6, 0.5)
    pl.point(foot + Vector((0.05, -0.5, 0.2)), '#FFB95A', 6, 0.1)
    # right ledge, further back and quieter
    for i, (px, py, y, s) in enumerate([(738, 500, 5.4, 0.8), (654, 530, 5.2, 0.5), (800, 470, 5.6, 0.7), (720, 566, 4.0, 0.5),
                                        (796, 560, 3.8, 0.55)]):
        pl.rock(dim, pl.at(px, py, y), s, 230 + i, (1.2, 0.9, 0.9), 0.14, 8, 5)
    for px, py, h, r, tx, ty, m in [(720, 452, 1.15, 0.24, 0.05, -0.08, violet), (676, 474, 0.72, 0.16, 0.1, -0.4, magenta),
                                    (764, 452, 0.85, 0.18, 0.1, 0.34, aqua), (640, 494, 0.4, 0.1, 0.1, -0.5, aqua)]:
        pillar(m, pl.at(px, py, 5.0), h, r, (tx, ty), 6)
    pl.halo(716, 420, 120, '#8F4BE8', 6.4, 0.25)
    pl.haze('#2B7E84', 3.0, 440, 640, 0.18)
    pl.ridge(stone, -3.1, [(-60, 566), (110, 582), (250, 610), (390, 640), (540, 610), (670, 580), (840, 560)], 0.8, 0.1, 3)
    with pl.front():
        cap = pl.mat('cap', ['#1FC7C2', '#7FF5E4'], 3, 0.3, 0.05, coat=0.5, emit=0.45)
        stem = pl.plain('#D8F4E6', 0.5)
        for i, (px, py, y, size) in enumerate([(2, 676, 0.2, 0.54), (70, 712, -0.2, 0.32), (782, 660, 0.2, 0.56),
                                               (724, 704, -0.2, 0.36)]):
            pl.rock(stone, pl.at(px, py, y), size, 60 + i, (1.15, 0.95, 0.95), 0.14, 8, 5)
        for px, dx, h, r, ty, m in [(92, 0, 1.0, 0.17, 0.02, violet), (92, 0.18, 0.6, 0.12, 0.42, magenta),
                                    (92, -0.18, 0.62, 0.13, -0.4, violet), (92, 0.27, 0.34, 0.08, 0.7, aqua),
                                    (676, 0, 0.6, 0.13, -0.04, aqua), (676, 0.15, 0.38, 0.09, 0.4, violet),
                                    (676, -0.13, 0.36, 0.08, -0.5, aqua)]:
            pillar(m, pl.at(px, 712, -0.8) + Vector((dx, -0.02 * h, 0)), h, r, (0.12, ty), 6)
        for px, py, h, lean in [(40, 660, 0.3, -0.1), (58, 676, 0.2, 0.15), (24, 668, 0.17, -0.2),
                                (736, 672, 0.42, 0.08), (764, 660, 0.3, 0.2), (712, 684, 0.24, -0.2)]:
            mushroom(cap, stem, pl.at(px, py, -0.75), h, lean)
        pl.rock(stone, pl.at(132, 715, -1.2), 0.12, 70, (1.2, 1, 0.8), 0.12)
        pl.rock(stone, pl.at(646, 715, -1.2), 0.1, 71, (1.2, 1, 0.8), 0.12)


PLACES = {1: riverbank, 2: cliffs, 3: canyon, 4: grotto}

if __name__ == '__main__':
    pl.run(PLACES)
