"""Vault skins of version 10: Tide Pool, Lantern Keep, Jewel Peacock, Orrery.

  GEAR_SCRATCH=<folder> python art/skins10.py <id>[:part,part] [--px 416] [--samples 10] [--export]

Works as art/skins9.py does, which holds the machinery: one render a part, --export writes the files of the game.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import skins9 as M  # noqa: E402
from skins9 import *  # noqa: E402,F401,F403
from skins9 import P, side_lathe  # noqa: E402
from mathutils import Vector  # noqa: E402

PI, TAU = math.pi, math.tau
TURN = (9, 0, 17)


def brass(edge='#FFF2C0'):
    return L.worked('#8A5210', '#E8A836', '#FFD978', edge=edge, metal=0.92, rough=0.2, coat=0.5, relief='hammered', strength=0.05, soot='#3A1C08')


def on(o, at, out):
    """Stand an object that was made along +Z on a point, looking `out`."""
    o.location = Vector(at) * U
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector(out).to_track_quat('Z', 'Y')
    return o


# ====================================================================== RARE: tidepool
def tidepool_head():
    goldm = brass()
    stone = vcol(rough=0.6, coat=0.35, bump=0.35, bump_scale=9)
    tones = [lin(c) for c in ('#3A4660', '#66789A', '#9AACC4', '#C8D0D4')]
    moss = lin('#5CA83A')

    def tone(p, d):
        k = min(0.99, max(0, 0.5 + 0.7 * noise.noise(Vector(p) * 0.07) + 0.25 * d.z)) * 3
        c = mix(tones[int(k)], tones[int(k) + 1], k - int(k))
        return mix(c, moss, smooth(0.45, 0.8, d.z + 0.5 * noise.noise(Vector(p) * 0.12)) * 0.85)

    water = noisy(mat('#0AB4C8', rough=0.02, coat=1.0, emit='#0890B0', strength=0.35), [(0.36, '#0478A8'), (0.52, '#0CC0CC'), (0.66, '#7CF4E4')], scale=3.4, detail=2, distort=1.2, emit=0.4)
    sand = noisy(mat('#F0D49A', rough=0.8), [(0.4, '#D8B070'), (0.6, '#FFEBB8')], scale=12, bump=0.3)
    R = seeded(4)
    with head(rot=TURN):
        rock(43, 23, 22, stone, amp=0.13, freq=2.0, seed=3, flat=-37, colors=tone)
        # brass hoops hold the boulder, and a shell is set in the striking face
        for x, r in ((-34, 20.5), (34, 17)):
            torus(r, 2.0, goldm, at=(x, 0, 0), rot=(0, 90, 0))
        side_lathe([(0.1, 35), (18.6, 35), (19.6, 38), (18.6, 41), (15.6, 41.6), (0.1, 41)], goldm, sides=64)
        pearl = L.worked('#C88A8A', '#FFD8C8', '#FFF4EA', edge='#FFFFFF', metal=0.1, rough=0.25, coat=1.0, strength=0.02)
        for i in range(9):
            a = rad(-64 + 16 * i)
            loft([(-42.4, 0, -9), (-44.6, math.sin(a) * 8, -9 + math.cos(a) * 9), (-42.6, math.sin(a) * 14, -9 + math.cos(a) * 20)], [0.9, 2.3, 2.6], [0.8, 1.5, 0.6], pearl, n=14, sides=12, normal=(-1, 0, 0))
        # the pool: a rim of sand and pebbles about water that bulges like a lens
        ball(1, sand, at=(-2, -17.4, 1), scale=(24.5, 7.6, 14.2), detail=5)
        ball(1, water, at=(-2, -19.4, 1), scale=(21.5, 7.6, 11.4), detail=5)
        peb = [mat(c, rough=0.3, coat=0.8) for c in ('#F4F0E4', '#A8B4C8', '#F0A070', '#6A7C9C', '#F8D888')]
        for i in range(30):
            a = TAU * i / 30 + R.uniform(-0.06, 0.06)
            r = R.uniform(1.6, 2.7)
            ball(r, peb[i % 5], at=(-2 + 23.6 * math.cos(a), -21.4 + 2.6 * abs(math.cos(a)), 1 + 13.4 * math.sin(a)), scale=(1.2, 0.9, 0.9), detail=3)
        # what lives under water: a little fish and light on the ripples
        fish = mat('#FF8A1C', rough=0.2, coat=1.0, emit='#FF7A10', strength=0.4)
        ball(1, fish, at=(-9, -26.4, 0), scale=(4.6, 1.5, 2.6), detail=3)
        plate([(0, 0), (4.4, 2.6), (3.4, 0), (4.4, -2.6)], 0.8, fish, at=(-5.6, -26.8, 0), bevel=0.2)
        ball(0.6, mat('#101828', rough=0.1), at=(-11.6, -27.6, 0.8), detail=2)
        gleam = glow('#E8FFFF', 1.2)
        for x, q, w in ((-12, 6.6, 5), (-5, 8.6, 3), (3, -5.4, 4.6), (12, -2.8, 2.4)):
            tube([(x - w, -26.2 + 0.05 * (x * x) ** 0.5 * 0.4, q - 0.6), (x, -27.0, q), (x + w, -26.2 + 0.05 * abs(x) * 0.4, q - 0.5)], 0.42, gleam, radii=[0.1, 1, 0.1], res=3)
        # barnacles in families, and kelp over the shoulder
        shellm = noisy(mat('#EFE6D4', rough=0.6), [(0.4, '#B8A890'), (0.6, '#FFF8EC')], scale=8, bump=0.4)
        dark = mat('#2A2430', rough=0.9)
        for x, y, zz, r in ((24, -13, 12, 3.4), (29, -14, 7, 2.6), (22, -10, 16.4, 2.4), (-24, -16, -13, 3.2), (-19, -14, -16.4, 2.4), (-28, -13, -15, 2.2), (25, -17, -8, 2.6), (20, -16, -13, 3.2)):
            out = Vector((0.1 if x > 0 else -0.1, y, zz)).normalized()
            on(lathe([(r, 0), (r * 0.9, r * 0.6), (r * 0.5, r * 1.3), (r * 0.36, r * 1.15), (0.1, r * 0.8)], shellm, sides=14), (x, y, zz), out)
            on(cyl(r * 0.36, 0.5, dark, bevel=0), Vector((x, y, zz)) + out * r * 1.1, out)
        kelp = vcol(rough=0.25, coat=1.0, emit=0.05)
        for x0, sway, n in ((27, 4, 0), (31, -3, 1), (-26, -4, 2)):
            loft([(x0, 4, 20), (x0 + sway * 0.4, -10, 19), (x0 + sway, -20.5, 9 - n), (x0 + sway * 0.2, -22.6, -3), (x0 + sway * 1.1, -18, -13 - 3 * n), (x0 + sway * 0.4, -14, -23 - 2 * n)],
                 [2.2, 3.2, 3.0, 3.2, 2.6, 0.3], [0.5] * 6, kelp, n=50, sides=12, normal=(0, -1, 0.3), colors=['#0C5A2A', '#2C9A3A', '#8CD040', '#2C9A3A'],
                 cross=lambda u, a: (1 + 0.24 * math.sin(u * 44), 1))
        cyl(9.6, 13, stone, at=(0, 0, -22), bevel=1.6)
        torus(10, 1.7, goldm, at=(0, 0, -27))


def tidepool_haft():
    wood_ = L.worked('#6A4A34', '#B89878', '#E4CCA8', grain='z', rough=0.6, coat=0.15, relief='brushed')
    hemp = noisy(mat('#D8AC64', rough=0.8), [(0.35, '#9A6C30'), (0.55, '#DCB068'), (0.7, '#FFE0A0')], scale=9, bump=0.4)
    goldm = brass()
    haft(wood_, L.worked('#0A4A5C', '#148098', '#58C4CC', rough=0.5, coat=0.3, relief='pebble', strength=0.3), hemp, goldm, top=-58, r=6.4, ferrules=(-33, 2), wrap_to=-29)
    lathe([(6.6, z(4)), (9.4, z(6.5)), (10.2, z(10)), (8.6, z(14.6)), (4, z(17)), (0.1, z(17.6))], goldm)
    ball(4.6, L.worked('#D8B8C8', '#FFF0F4', '#FFFFFF', edge='#FFFFFF', metal=0.2, rough=0.12, coat=1.0, strength=0), at=(0, -8.6, z(10.4)), detail=5)
    rope(helix(z(-50), z(-38), 7.4, 3), hemp, coil=0.9, strand=0.9, pitch=8)


def tidepool_starfish():
    """An orange starfish, looking at the viewer."""
    skin_ = vcol(rough=0.45, coat=0.5, emit=0.12)
    dot = mat('#FFE8A8', rough=0.4, coat=0.6)
    for i in range(5):
        a = PI / 2 + TAU * i / 5
        c, s_ = math.cos(a), math.sin(a)
        b = 1.6 if i % 2 else -1.4
        loft([(0, 0, 0), (c * 7, -0.6, s_ * 7), (c * 13 - s_ * b, 0.6, s_ * 13 + c * b)], [4.6, 3.6, 1.2], [3.6, 2.8, 0.9], skin_, n=22, sides=20, colors=['#FF5A1C', '#FF7A24', '#FFB040'])
        for k in range(5):
            r = 2.4 + k * 2.2
            ball(0.85 - 0.09 * k, dot, at=(c * r - s_ * b * (r / 13) ** 2, -3.2 + k * 0.42, s_ * r + c * b * (r / 13) ** 2), detail=2)
    ball(1.2, dot, at=(0, -3.6, 0), detail=3)


def tidepool_anemone():
    foot = L.worked('#6A1450', '#C83A8A', '#FF8AC0', rough=0.4, coat=0.7, relief='pebble', strength=0.2)
    arm = vcol(rough=0.25, coat=1.0, emit=0.2, rim='#FFD8F0', rim_strength=0.3)
    lathe([(5.4, -9), (4.2, -5), (4.8, 0), (5.4, 1.6), (0.1, 2)], foot, sides=40)
    R = seeded(8)
    for ring_, n, reach, high in ((1, 11, 8.6, 5.5), (0.55, 9, 5.6, 9.5), (0.2, 4, 2.0, 11.5)):
        for i in range(n):
            a = TAU * (i + 0.5 * (n % 2)) / n + R.uniform(-0.1, 0.1)
            c, s_ = math.cos(a), math.sin(a)
            tip = (c * reach, s_ * reach, high + R.uniform(-1, 1))
            loft([(c * 4 * ring_, s_ * 4 * ring_, 1), (c * (reach * 0.7), s_ * reach * 0.7, high * 0.6), tip], [1.4, 1.15, 0.7], [1.4, 1.15, 0.7], arm, n=12, sides=10, colors=['#D82C8C', '#FF6CB4', '#FFC4E4'])
            ball(1.15, mat('#8CFFE0', rough=0.2, coat=1.0, emit='#4CF4D0', strength=0.5), at=tip, detail=2)


def tidepool_crab():
    red = L.worked('#A81C0C', '#F0401C', '#FF8A4A', edge='#FFD0A0', metal=0.0, rough=0.25, coat=1.0, relief='pebble', strength=0.12, dirt=0.3)
    white, ink = mat('#FFFDF6', rough=0.15, coat=1.0), mat('#141018', rough=0.05, coat=1.0)
    ball(1, red, at=(0, 0, 0), scale=(11.5, 8, 7), detail=5)
    ball(1, mat('#FFD8A8', rough=0.4, coat=0.5), at=(0, -2.6, -2.4), scale=(9, 6.2, 4.4), detail=4)
    tube([(-3, -8.6, -1.6), (0, -9.2, -2.6), (3, -8.6, -1.6)], 0.5, ink)
    for s_ in (-1, 1):
        tube([(s_ * 3.6, -3, 5), (s_ * 4.2, -4, 10)], 1.1, red)
        ball(3.1, white, at=(s_ * 4.3, -4.4, 11.6), detail=4)
        ball(1.8, ink, at=(s_ * 4.0, -6.6, 11.8), detail=4)
        ball(0.6, glow('#FFFFFF', 2), at=(s_ * 4.0 - 0.7, -8.2, 12.7), detail=2)
        # a raised claw
        tube([(s_ * 10, -2, 1), (s_ * 15.5, -3, 3), (s_ * 16, -4, 8)], 1.9, red)
        loft([(s_ * 16, -4, 7), (s_ * 18.4, -4.4, 12), (s_ * 15.6, -4.4, 18.4)], [3, 4.4, 0.5], [2.6, 3.2, 0.5], red, n=20, sides=18)
        loft([(s_ * 14.6, -4, 9), (s_ * 12, -4.6, 13), (s_ * 13.2, -4.6, 17)], [2, 2, 0.4], [1.8, 1.8, 0.4], red, n=16, sides=14)
        for k in range(3):
            tube([(s_ * 9.4, 0, -3 + k), (s_ * (14.5 - k), -1, -1.4 - k * 1.6), (s_ * (16.6 - k * 1.6), -1, -7 - k)], 1.0, red, radii=[1.2, 1, 0.4])


# ====================================================================== EPIC: lighthouse
def lighthouse_head():
    goldm = brass()
    rockm = vcol(rough=0.55, coat=0.3, bump=0.3, bump_scale=8)
    tones = [lin(c) for c in ('#1C2A48', '#3A5078', '#6E88AC', '#A8BCD0')]
    foam = lin('#F4FFFF')

    def tone(p, d):
        k = min(0.99, max(0, 0.45 + 0.8 * noise.noise(Vector(p) * 0.08) + 0.25 * d.z)) * 3
        return mix(tones[int(k)], tones[int(k) + 1], k - int(k))

    white = L.worked('#B8B4B0', '#FFF8EC', '#FFFFFF', edge='#FFFFFF', metal=0.0, rough=0.35, coat=0.7, strength=0.06, dirt=0.4, soot='#5A5048')
    red = L.worked('#8E0C10', '#E42420', '#FF6A4A', edge='#FFC0A0', metal=0.05, rough=0.25, coat=1.0, strength=0.04, dirt=0.4, soot='#3A0408')
    iron = L.worked('#1A2232', '#38465E', '#6A7C98', edge='#C8D8F0', metal=0.8, rough=0.3, coat=0.4, strength=0.05)
    lamp, warm = glow('#FFF4C0', 3.4), L.ember_glow('#FFE88A', '#FF9A1C', 1.6)
    with head(rot=TURN):
        # the reef is the hammer: rock between two bound ends, a sea running round its waist
        rock(38, 20, 17, rockm, amp=0.12, freq=2.0, seed=9, flat=-36, detail=3, smooth=False, colors=tone)
        # crags leaning on each other, cut flat, with turf on their heads
        G_ = seeded(6)
        for i in range(26):
            x = -26 + 54 * ((i * 0.618) % 1)
            a = G_.uniform(-0.5, 1.35)
            out = Vector((G_.uniform(-0.25, 0.25), -math.cos(a), math.sin(a)))
            c0 = tones[i % 4]
            o = rock(G_.uniform(6, 10), G_.uniform(5, 7), G_.uniform(5, 8), rockm, amp=0.3, freq=1.5, seed=20 + i, detail=2, smooth=False,
                     colors=lambda p, d, c0=c0: mix(mix(tones[0], c0, 0.75 + 0.25 * d.z), lin('#7CC040'), smooth(0.55, 0.8, d.z) * (1 if a > 0.7 else 0)))
            o.location = Vector((x, out.y * 15, out.z * 12 + 1)) * U
            o.rotation_euler = (0, G_.uniform(-0.3, 0.3), 0)
        side_lathe([(0.1, 31), (18, 31), (20.6, 32.4), (20.6, 36.6), (22, 37.6), (22, 41), (20, 43), (17, 43), (16, 41.6), (0.1, 41.6)], goldm, sides=72)
        enamel = L.enamel('#0C3C8C', 0.1, 0.12)
        side_lathe([(0.1, 41.8), (15.6, 41.8), (15.4, 42.4), (0.1, 42.8)], enamel, sides=64)
        for i in range(8):    # a compass star on the face
            a = TAU * i / 8
            ln = 13.6 if i % 2 == 0 else 8
            loft([(-42.8, 0, 0), (-44.4, math.cos(a) * 3, math.sin(a) * 3), (-43, math.cos(a) * ln, math.sin(a) * ln)], [0.8, 2.3, 0.1], [0.5, 1.1, 0.2], goldm, n=10, sides=8, normal=(-1, 0, 0))
        side_lathe([(0.1, -40), (13, -40), (16.6, -37), (16.6, -32), (0.1, -31)], goldm, sides=64)
        # waves: three curling ribbons of sea glass with white crests
        sea = vcol(rough=0.05, coat=1.0, emit=0.22, rim='#C8FFFF', rim_strength=0.35)
        for k, (y, base, amp, ph) in enumerate(((-17, -9, 5.4, 0.0), (-21, -13, 4.8, 1.7), (-23, -18, 3.6, 3.1))):
            def wave(u, v, y=y, base=base, amp=amp, ph=ph, k=k):
                x = -31 + 62 * u
                crest = base + amp * (0.5 + 0.5 * math.sin(u * TAU * 2.6 + ph)) ** 0.7 * 1.9
                q = crest * (1 - v) + (-7 - (14 + k) * math.sqrt(max(0.0, 1 - (x / 34) ** 2))) * v
                curl = -3.2 * math.sin(PI * min(1, v * 2.2)) - 2.0 * (1 - v)
                edge_ = math.sqrt(max(0.05, 1 - (x / 36) ** 2))
                c = mix(foam, mix(lin('#1CC4D8'), lin('#0A4CA0'), smooth(0.1, 0.9, v)), smooth(0.05, 0.16, v))
                return (x, y * edge_ + curl, q), c
            surface(90, 16, wave, sea, wrap=False, caps=False)
        for i in range(24):
            u = i / 23
            ball(0.9 + 0.8 * ((i * 7) % 5) / 5, mat('#FFFFFF', rough=0.3, coat=0.6, emit='#E8FFFF', strength=0.25), at=(-29 + 58 * u, -24.5 + 7 * (2 * u - 1) ** 2, -8 + 5 * math.sin(u * 16) + (i % 3)), detail=2)
        # the tower: red and white bands, a gallery, the lantern under its cap
        x0 = 3
        prof = [(12.6, 13), (11.2, 22), (10.0, 32), (9.2, 42), (8.8, 50)]
        for i, (a, b) in enumerate(zip(prof, prof[1:])):
            lathe([(0.1, a[1]), (a[0], a[1]), (b[0], b[1]), (0.1, b[1])], red if i % 2 == 0 else white, at=(x0, 0, 0), sides=64)
            torus(a[0] + 0.1, 0.55, goldm, at=(x0, 0, a[1]))
        lathe([(0.1, 49), (9, 49), (12.6, 51.5), (12.6, 53.4), (0.1, 53.4)], goldm, at=(x0, 0, 0), sides=64)
        for i in range(16):
            a = TAU * i / 16
            tube([(x0 + 12 * math.cos(a), 12 * math.sin(a), 53), (x0 + 12 * math.cos(a), 12 * math.sin(a), 58)], 0.42, iron, res=2)
        torus(12, 0.6, goldm, at=(x0, 0, 58))
        lathe([(0.1, 53), (6.6, 53), (6.9, 60), (6.6, 67), (0.1, 67)], lamp, at=(x0, 0, 0), sides=48)
        for i in range(8):
            a = TAU * (i + 0.5) / 8
            tube([(x0 + 7.2 * math.cos(a), 7.2 * math.sin(a), 53), (x0 + 7.2 * math.cos(a), 7.2 * math.sin(a), 67)], 0.6, iron, res=2)
        torus(7.3, 0.5, iron, at=(x0, 0, 60))
        lathe([(0.1, 66.4), (10, 66.4), (10.2, 67.8), (7.6, 71.4), (3.2, 74.4), (1.4, 76), (0.1, 76.4)], red, at=(x0, 0, 0), sides=48)
        torus(10, 0.7, goldm, at=(x0, 0, 67))
        ball(2.2, goldm, at=(x0, 0, 78), detail=4)
        tube([(x0, 0, 78), (x0, 0, 84)], 0.6, goldm, radii=[1, 0.2])
        for h, r in ((27, 10.6), (40, 9.4)):   # lit windows
            plate([(-1.7, -3), (1.7, -3), (1.7, 1.4), (0.9, 3), (-0.9, 3), (-1.7, 1.4)], 1.4, goldm, at=(x0 - 2, -r - 0.1, h), bevel=0.3)
            plate([(-1.1, -2.3), (1.1, -2.3), (1.1, 1), (0.5, 2.2), (-0.5, 2.2), (-1.1, 1)], 1.4, warm, at=(x0 - 2, -r - 0.8, h), bevel=0.1)
        # the keeper's cottage on the rock, and stairs up to the door
        box(13, 10, 9, white, at=(23, -5, 17), bevel=0.8)
        plate([(-8.4, 0), (8.4, 0), (5.4, 7), (-5.4, 7)], 13, red, at=(23, -5, 21.4), bevel=0.8)
        box(2.4, 2.4, 5, white, at=(27, -3, 29), bevel=0.4)
        for x in (20, 26):
            box(3, 1.2, 3.6, warm, at=(x, -10.2, 17.4), bevel=0.3)
            for w in ((3.8, 0.8, 0.7, 0, 2), (3.8, 0.8, 0.7, 0, -2)):
                box(w[0], w[1], w[2], goldm, at=(x, -10.6, 17.4 + w[4]), bevel=0.2)
        for i in range(6):
            box(6.4 - i * 0.3, 3, 1.5, iron if i % 2 else white, at=(-9 + i * 1.2, -17 + i * 1.1, 4 + i * 1.8), bevel=0.4)
        cyl(9.6, 12, iron, at=(0, 0, -21), bevel=1.6)
        torus(10, 1.7, goldm, at=(0, 0, -26))


def lighthouse_haft():
    goldm = brass()
    navy = L.worked('#0A1C40', '#1C3C78', '#4C78B8', rough=0.5, coat=0.3, relief='pebble', strength=0.35)
    white = noisy(mat('#F4ECDC', rough=0.7), [(0.35, '#C8B898'), (0.55, '#FFF8EA')], scale=9, bump=0.4)
    walnut = L.worked('#4A2410', '#9C5A2A', '#D8924A', grain='z', rough=0.38, coat=0.5, relief='brushed')
    haft(walnut, navy, white, goldm, top=-58, r=6.2, ferrules=(-33, 2), wrap_to=-29)
    lathe([(6.6, z(4)), (9.4, z(6.5)), (10.2, z(10)), (8.6, z(14.6)), (4, z(17)), (0.1, z(17.6))], goldm)
    set_stone(4.2, 4.8, fresnel('#C80C1C', '#FFD0C0', emit=0.45, rough=0.05, metal_=0.15, mid='#FF4A38'), goldm, at=(0, -9.8, z(10.4)), sides=10)
    rope(helix(z(-50), z(-39), 7.2, 3), white, coil=0.9, strand=0.9, pitch=8)


def lighthouse_gull():
    """Seen from the side, gliding to the left."""
    white = vcol(rough=0.5, coat=0.3, emit=0.15)
    ink = mat('#141824', rough=0.2)
    loft([(-8, 0, 1.6), (-5, 0, 2), (0, 0, 0), (7, 0, 0.4), (11, 0, 1)], [0.8, 2.3, 3, 1.6, 0.4], [0.8, 2.3, 3, 1.6, 0.8], white, n=30, sides=18, normal=(0, -1, 0), colors=['#FFFFFF', '#FFFFFF', '#E8F0F8'])
    loft([(-7.6, 0, 1.7), (-10.4, 0, 0.9)], [0.9, 0.1], [0.8, 0.1], mat('#FF9A1C', rough=0.3, coat=0.8), n=8, sides=10)
    ball(0.6, ink, at=(-6.2, -2.0, 2.6), detail=2)
    for s_, tone in ((1, 1), (-0.72, 0)):
        loft([(-1, -1, 1.6), (1 + 2 * s_, -1 - s_, 9), (5 + 5 * s_, 0, 14), (13 + 2 * s_, 0, 17 if s_ > 0 else 11)], [3.6, 3.2, 2.4, 0.2], [0.8, 0.6, 0.5, 0.2], white, n=30, sides=14,
             colors=['#FFFFFF', '#DCE8F4', '#9CB0C8', '#1C2438'])


# ====================================================================== LEGENDARY: peacock
def _pea():
    return dict(gold=brass(), blue=vcol(rough=0.12, coat=1.0, emit=0.12, metal_=0.35, rim='#7CE8FF', rim_strength=0.35),
                teal=fresnel('#006A6A', '#B8FFF0', emit=0.35, rough=0.05, metal_=0.2, mid='#10C8B0'),
                sapph=fresnel('#0818A0', '#A8D0FF', emit=0.4, rough=0.04, metal_=0.25, mid='#1C54F0'),
                emer=fresnel('#006428', '#C8FFD0', emit=0.35, rough=0.05, metal_=0.2, mid='#18C860'))


def peacock_head():
    m = _pea()
    goldm = m['gold']
    enamel = L.enamel('#062C7C', 0.1, 0.12)
    green = L.enamel('#046A5C', 0.1, 0.12)
    with head(rot=TURN):
        side_lathe([(0.1, -38), (12, -38), (17, -35), (17.6, -31), (15.6, -29), (15.6, 24), (18.6, 26), (21.6, 30), (21.6, 40), (19, 42.6), (16.4, 42.6), (15.4, 40.4), (0.1, 40.4)], goldm, sides=80)
        side_lathe([(16.1, -27), (16.6, -26), (16.6, 21), (16.1, 22)], enamel, sides=80)
        # scales like a breast of feathers, in two enamels, each with a gold lip
        for k in range(6):
            x = 19 - k * 8.4
            n = 13
            for i in range(n):
                a = TAU * (i + 0.5 * (k % 2)) / n
                c, s_ = math.cos(a), math.sin(a)
                if s_ > 0.5:
                    continue
                on_ = [(-x + 3.6, 16.8 * s_, 16.8 * c), (-x, 18.2 * s_, 18.2 * c), (-x - 5.4, 17.4 * s_, 17.4 * c)]
                nrm = (0, s_, c)
                loft(on_, [3.6, 4.6, 0.4], [0.5, 0.9, 0.3], goldm, n=12, sides=14, normal=nrm)
                loft([(p[0] + 0.7, p[1] + s_ * 0.7, p[2] + c * 0.7) for p in on_], [2.8, 3.6, 0.3], [0.5, 0.8, 0.2], enamel if (i + k) % 2 else green, n=12, sides=14, normal=nrm)
        o = jewel(14.6, 14.6, m['sapph'], at=(-41.4, 0, 0), rot=(0, 0, -90), sides=12, height=0.5)
        o.name = 'face'
        for i in range(12):
            a = TAU * i / 12
            ball(1.5, goldm, at=(-35, 21.8 * math.cos(a), 21.8 * math.sin(a)), detail=3)
        for i in range(10):
            a = TAU * (i + 0.5) / 10
            if math.sin(a) < 0.4:
                set_stone(2.0, 2.6, m['emer'], goldm, at=(-30.6, 0, 0) if False else (31.4, 17.8 * math.sin(a), 17.8 * math.cos(a)), sides=8)
        cyl(9.6, 13, goldm, at=(0, 0, -21), bevel=1.6)
        torus(10, 1.6, enamel, at=(0, 0, -25.6))


def peacock_bird():
    """Breast, neck and head, standing before the fan; looks to the left."""
    m = _pea()
    goldm = m['gold']
    with head(rot=(0, 0, 0)):
        loft([(17, -14, -11), (13, -21, -4), (8, -25, 6), (7, -23, 18), (3, -21, 30), (-3, -21, 38), (-10, -21.5, 38.5)], [5, 10.6, 11.4, 7.4, 5, 5.2, 2.6], [4, 9, 9.4, 6.6, 4.8, 5, 2.4], m['blue'], n=90, sides=40,
             colors=['#062070', '#0A34B0', '#1050E8', '#1470FF', '#10A0F0', '#1468F0', '#1050D8'], cross=lambda u, a: (1 + 0.03 * math.sin(u * 95) * math.sin(a * 9), 1 + 0.03 * math.sin(u * 95) * math.sin(a * 9)))
        loft([(-10, -21.6, 38.8), (-14.5, -22, 37.6), (-18.6, -22, 34.4)], [2.4, 1.9, 0.2], [2.2, 1.7, 0.2], goldm, n=16, sides=14)
        white, ink = mat('#FFFFFF', rough=0.1, coat=1.0), mat('#0A0A18', rough=0.05, coat=1.0)
        ball(1, white, at=(-5.6, -25.4, 39.4), scale=(3.6, 1.2, 2.6), detail=4)
        ball(1.9, ink, at=(-6.2, -26.2, 39.4), scale=(1, 0.6, 1.1), detail=4)
        ball(0.6, glow('#FFFFFF', 2.2), at=(-6.8, -27.4, 40.3), detail=2)
        tube([(-9.4, -25.2, 41.4), (-5.4, -26.4, 42.6), (-1.4, -25.4, 40.6)], 0.6, goldm)
        for i in range(5):    # the crown: gold wires with stones
            a = rad(56 + i * 17)
            top = (-1.5 + 15 * math.cos(a), -20 - 0.2 * i, 41 + 15 * math.sin(a))
            tube([(-2, -20.4, 42), top], 0.5, goldm)
            ball(2.0, (m['teal'], m['sapph'])[i % 2], at=top, scale=(0.9, 0.9, 1.25), detail=4)
        # a collar of stones, and a jewel on the breast
        torus(7.4, 1.0, goldm, at=(6.8, -23, 17), rot=(18, -12, 0))
        for x, zz, r in ((0.8, 15.4, 1.5), (4.2, 13.6, 1.8), (8.4, 13.4, 1.8), (12, 15, 1.5)):
            ball(r, m['emer'], at=(x, -31 + abs(x - 6) * 0.35, zz), detail=4)
        set_stone(4.2, 5.4, fresnel('#C8103C', '#FFD0D8', emit=0.45, rough=0.05, metal_=0.15, mid='#FF3C64'), goldm, at=(8.4, -35.4, 2.4), sides=10)
        # small wings of gold laid along the side
        for i in range(6):
            loft([(11 + i * 1.2, -29 + i * 1.3, 8 - i * 3.0), (20 + i, -26 + i, 5 - i * 3.0), (29 - i * 1.2, -20 + i * 0.6, -2 - i * 2.6)], [1.6, 2.6, 0.3], [0.7, 1, 0.2], goldm if i % 2 else m['teal'], n=18, sides=12)


def peacock_feather():
    """One feather of the fan, its foot at the middle of the frame, standing up 74 long."""
    m = _pea()
    goldm = m['gold']
    tube([(0, 0, 0), (0, 0, 60)], 0.9, goldm, radii=[1.3, 0.7])
    barb = vcol(rough=0.2, coat=0.8, emit=0.2, metal_=0.3, rim='#D8FFB0', rim_strength=0.3)
    for i in range(16):
        h = 14 + i * 2.7
        ln = 4.0 + i * 0.36
        for s_ in (-1, 1):
            loft([(0, 0.4, h), (s_ * ln * 0.6, 0.4, h + ln * 0.6), (s_ * ln, 0.6, h + ln * 1.5)], [1.0, 1.35, 0.2], [0.4, 0.5, 0.1], barb, n=10, sides=8, colors=['#0A7A50', '#1CC070', '#C8E840'])

    def drop(k, dy, material, depth):
        pts = []
        for i in range(48):
            a = TAU * i / 48
            r = 1 + 0.16 * math.cos(a - PI / 2) ** 3 * -1
            pts.append((10.4 * k * math.cos(a) * r, 13 * k * math.sin(a)))
        plate(pts, depth, material, at=(0, dy, 63), bevel=0.9 * k)

    drop(1.0, 0.0, goldm, 2.0)
    drop(0.87, -0.8, m['emer'], 2.4)
    drop(0.66, -1.8, goldm, 2.4)
    drop(0.56, -2.6, m['teal'], 2.4)
    o = jewel(4.4, 5.2, m['sapph'], at=(0, -3.4, 62), sides=12, height=0.6)
    o.name = 'eye'


def peacock_haft():
    m = _pea()
    ebony = L.worked('#101830', '#24345C', '#4C6494', grain='z', rough=0.3, coat=0.7, relief='brushed')
    hide = L.worked('#063C3C', '#0C7A74', '#3CC8B4', rough=0.45, coat=0.4, relief='pebble', strength=0.35)
    haft(ebony, hide, metal('#FFC848', 0.22), m['gold'], top=-58, r=6.2, ferrules=(-33, 2), wrap_to=-29)
    lathe([(6.6, z(4)), (9.4, z(6.5)), (10.4, z(10)), (8.6, z(14.6)), (4, z(17)), (0.1, z(17.6))], m['gold'])
    set_stone(4.4, 5.0, m['sapph'], m['gold'], at=(0, -9.8, z(10.4)), sides=10)
    for zz in (-52, -45, -38):
        torus(7.0, 0.8, m['gold'], at=(0, 0, z(zz)))
        ball(1.6, m['emer'], at=(0, -7.4, z(zz)), detail=4)


# ====================================================================== CELESTIAL: orrery
def orrery_head():
    goldm = brass()
    night = L.enamel('#0C1448', 0.1, 0.14)
    star = glow('#FFF2C0', 1.8)
    with head(rot=TURN):
        # two drums on a cradle, and between them the open place where the sun burns
        side_lathe([(0.1, 24), (8, 24), (11, 26), (17.6, 27.4), (20.4, 29.6), (20.4, 32), (18.8, 33), (18.8, 38), (21.4, 39.4), (21.4, 43), (19, 45), (15.8, 45), (15, 43.6), (0.1, 43.6)], goldm, sides=88)
        side_lathe([(18.9, 33.4), (19.4, 33.8), (19.4, 37.4), (18.9, 37.8)], night, sides=80)
        side_lathe([(0.1, 43.8), (14.8, 43.8), (14.6, 44.4), (0.1, 44.8)], night, sides=64)
        for i in range(12):
            a = TAU * i / 12
            ln = 13 if i % 3 == 0 else 8.6
            loft([(-44.6, 0, 0), (-46.2, math.cos(a) * 3, math.sin(a) * 3), (-45, math.cos(a) * ln, math.sin(a) * ln)], [0.6, 1.5, 0.1], [0.5, 1.0, 0.2], goldm, n=10, sides=8, normal=(-1, 0, 0))
            ball(0.9, star, at=(-35.6, 19.8 * math.cos(a), 19.8 * math.sin(a)), detail=2)
        ball(3.0, goldm, at=(-45.4, 0, 0), scale=(0.6, 1, 1), detail=4)
        side_lathe([(0.1, -46), (3, -45.4), (5, -43), (3.4, -41), (9, -40), (13.4, -37), (13.4, -31), (15, -30), (15, -27), (9, -25), (0.1, -25)], goldm, sides=72)
        side_lathe([(13.5, -36), (14, -35.6), (14, -32), (13.5, -31.6)], night, sides=72)
        for s_ in (-1, 1):   # the cradle under the sun
            tube([(-27, s_ * 6, -6), (-20, s_ * 9, -18), (0, s_ * 9, -24), (20, s_ * 9, -18), (27, s_ * 6, -5)], 1.7, goldm, res=5)
        cyl(8.6, 9, goldm, at=(0, 0, -25), bevel=1.4)
        torus(9.4, 1.5, night, at=(0, 0, -24))
        # clockwork at the foot of the cradle
        for x, r, n in ((-13, 7, 12), (13.6, 5.6, 10)):
            teeth = []
            for i in range(n * 4):
                a = TAU * i / (n * 4)
                q = r * (1.16 if i % 4 < 2 else 0.95)
                teeth.append((q * math.cos(a), q * math.sin(a)))
            plate(teeth, 2.0, goldm, at=(x, -11.4, -21), bevel=0.3)
            cyl(r * 0.34, 1.6, night, at=(x, -13, -21), rot=(90, 0, 0), bevel=0.4)


def orrery_sun():
    """The sun, with a crown of flames, about the middle of the frame."""
    fire = mat('#FFB020', rough=0.3, coat=0.6, emit='#FF9A10', strength=1.0)
    noisy(fire, [(0.32, '#FF6A08'), (0.47, '#FFA81C'), (0.6, '#FFE05C'), (0.72, '#FFFBD8')], scale=2.6, detail=5, distort=1.6, emit=1.15)
    goldm = brass()
    ball(15, fire, detail=5)
    for i in range(24):
        a = TAU * i / 24
        c, s_ = math.cos(a), math.sin(a)
        ln, w = (12, 2.6) if i % 2 == 0 else (7.6, 1.7)
        b = 2.0
        loft([(c * 14.4, 0, s_ * 14.4), (c * (15 + ln * 0.5) - s_ * b, 0, s_ * (15 + ln * 0.5) + c * b), (c * (15 + ln) + s_ * b * 0.4, 0, s_ * (15 + ln) - c * b * 0.4)], [w, w * 0.8, 0.15], [1.3, 1, 0.2],
             goldm if i % 2 else fire, n=16, sides=12)
    torus(15.2, 1.0, goldm, rot=(90, 0, 0))


def _ring(front):
    # deep polished gold with an enamel groove; a stone at every third hour
    goldm = L.worked('#A85C08', '#FFB020', '#FFD050', edge='#FFE890', metal=0.8, rough=0.26, coat=0.6, strength=0.0, dirt=0.3, soot='#5A2A08')
    night = mat('#1838C8', rough=0.12, coat=1.0, emit='#1C48F0', strength=0.35)
    for r, w, h, m_ in ((50, 1.8, 4.6, goldm), (51.7, 0.5, 1.7, night)):
        def fn(u, v, r=r, w=w, h=h):
            a = (PI if front else 0) + PI * u
            b = TAU * v
            q = r + w * math.copysign(abs(math.cos(b)) ** 0.6, math.cos(b))
            return (q * math.cos(a), q * math.sin(a), 0.5 * h * math.copysign(abs(math.sin(b)) ** 0.6, math.sin(b))), None
        o = surface(110, 16, fn, m_)
        o.rotation_euler = (rad(19), 0, 0)
    stone_ = mat('#6CC8FF', rough=0.05, coat=1.0, emit='#3CA8FF', strength=0.7)
    for i in range(6):
        a = (PI if front else 0) + PI * (i + 0.5) / 6
        c, s_ = 52.2 * math.cos(a), 52.2 * math.sin(a)
        at_ = Vector((c, s_ * math.cos(rad(19)), s_ * math.sin(rad(19))))
        ball(2.7, goldm, at=tuple(at_), detail=3)
        ball(1.8, stone_, at=tuple(at_ * 1.035), detail=3)


def orrery_ringf():
    _ring(True)


def orrery_ringb():
    _ring(False)


def orrery_blue():
    m = mat('#1C6CF0', rough=0.12, coat=1.0)
    noisy(m, [(0.4, '#0C3CC0'), (0.5, '#1C84F4'), (0.55, '#38C468'), (0.62, '#A8E060'), (0.7, '#FFFFFF')], scale=2.4, detail=5, distort=0.6, emit=0.18)
    ball(9, m, detail=5)
    torus(9.2, 0.5, brass(), rot=(70, 20, 0))


def orrery_red():
    m = mat('#E84A28', rough=0.2, coat=1.0)
    noisy(m, [(0.36, '#8E1C10'), (0.5, '#F05A2C'), (0.62, '#FFB070')], scale=2.6, stretch=(1, 1, 2.4), detail=5, distort=0.8, emit=0.18)
    ball(7.4, m, detail=5)


def orrery_ringed():
    m = mat('#F0C070', rough=0.2, coat=1.0)
    noisy(m, [(0.34, '#B86A9C'), (0.46, '#F0A4B8'), (0.56, '#FFE0B8'), (0.68, '#C88AE0')], scale=1.6, stretch=(0.3, 0.3, 5), detail=3, emit=0.18)
    ball(9.4, m, detail=5)
    ring_plate(circle(17.6, 72), circle(11.8, 72), 0.9, L.worked('#8E5AB8', '#E8B8F4', '#FFF0FF', edge='#FFFFFF', metal=0.5, rough=0.2, coat=0.8, strength=0.02), rot=(-66, 14, 0), bevel=0.2)


def orrery_haft():
    goldm = brass()
    night = L.worked('#0A1038', '#1C2C74', '#4C68C0', rough=0.4, coat=0.5, relief='pebble', strength=0.35)
    ebony = L.worked('#181028', '#38285C', '#685098', grain='z', rough=0.3, coat=0.7, relief='brushed')
    haft(ebony, night, metal('#FFC848', 0.22), goldm, top=-54, r=6.2, ferrules=(-33, 2), wrap_to=-29)
    lathe([(6.6, z(4)), (9.4, z(6.5)), (10.4, z(10)), (8.6, z(14.6)), (4, z(17)), (0.1, z(17.6))], goldm)
    ball(5, L.ember_glow('#FFF6C0', '#FF9A10', 1.6), at=(0, -8.4, z(10.4)), detail=4)
    torus(5.2, 0.9, goldm, at=(0, -9.4, z(10.4)), rot=(90, 0, 0))
    star = glow('#FFF6D0', 1.8)
    for i in range(7):
        a = rad(-90 + 34 * math.sin(i * 2.2))
        ball(0.8 if i % 2 else 1.2, star, at=(6.6 * math.cos(a), 6.6 * math.sin(a), z(-53 + i * 2.7)), detail=2)


M.SKINS.clear()
M.SKINS.update({
    'tidepool': dict(parts=['haft', 'head', 'starfish', 'anemone', 'crab'], loose=['starfish', 'anemone', 'crab'], bloom=0.1, face=42, part_px=dict(starfish=170, anemone=150, crab=230),
                     still=[P('haft'), P('crab', at=(8, -107), k=0.8), P('anemone', at=(-22, -108), k=1.0), P('head'), P('starfish', at=(22, -84), k=0.9)]),
    'lighthouse': dict(parts=['haft', 'head', 'gull'], loose=['gull'], bloom=0.2, face=44, part_px=dict(gull=150, head=560),
                       still=[P('haft'), P('head'), P('gull', at=(-34, -132), k=0.7)]),
    'peacock': dict(parts=['haft', 'head', 'bird', 'feather'], loose=['feather'], bloom=0.18, face=44, part_px=dict(feather=330),
                    still=[*(P('feather', at=(6, -84), rot=-78 + 156 * i / 10, k=0.94) for i in range(11)), P('haft'), P('head'), P('bird')]),
    'orrery': dict(parts=['haft', 'head', 'sun', 'ringb', 'ringf', 'blue', 'red', 'ringed'], loose=['sun', 'ringb', 'ringf', 'blue', 'red', 'ringed'], bloom=0.22, face=46,
                   part_px=dict(blue=130, red=110, ringed=190, sun=300, ringb=480, ringf=480),
                   still=[P('haft'), P('ringb', at=(0, -80)), P('head'), P('sun', at=(2, -82)), P('ringf', at=(0, -80)), P('blue', at=(-38, -72)), P('red', at=(30, -66)), P('ringed', at=(34, -96))]),
})
for _name, _made in list(globals().items()):
    if _name.split('_')[0] in M.SKINS and callable(_made):
        setattr(M, _name, _made)

if __name__ == '__main__':
    M.main()
