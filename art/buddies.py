"""The five buddies: src/assets/buddy/<form>-<idle|blink|strike>.webp.

Feet centre at (0,0), about 100 units tall, facing +x. The sprite covers x -65..75 and
z -16..124 (see src/render/buddyArt.ts). The strike pose puts the tool tip near (54, 30).

    python art/buddies.py [form ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402,F401  (must come before bmesh)

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
from hammers_lib import (U, ball, box, crystal, cyl, extrude, gear, glow, group, jewel, lathe, metal,  # noqa: E402
                         rivet, set_gem, torus, tube)

SIZE = 256
VIEW = 140
CENTRE_X = 5
SCRATCH = os.environ.get('GEAR_SCRATCH', '/tmp/claude-0/s/834942362517/scratchpad/v3/gear')
TURN = 20  # degrees the body turns towards +x


class Mats:
    def __init__(self):
        self.ink = rig.material('ink', '#1C1430', rough=0.25, coat=1.0)
        self.white = rig.material('white', '#FFFFFF', rough=0.1, coat=1.0, emit='#FFFFFF', emit_strength=0.35)
        self.spark = glow('#FFFFFF', 2.0)
        self.blush = rig.material('blush', '#FF6B8A', rough=0.4, emit='#FF6B8A', emit_strength=0.2)


def eye(m, x, y, z, rx, rz, iris, pose, lid=None, side=1):
    """A big glossy eye whose front sits at depth y."""
    if pose == 'blink':
        tube([(x - rx, y - 2, z - rz * 0.25), (x, y - 3.5, z + rz * 0.55), (x + rx, y - 2, z - rz * 0.25)], 1.9,
             m.ink, radii=[0.6, 1.1, 0.6])
        return
    ball(1, m.ink, at=(x, y + 2.4, z), scale=(rx + 1.3, 4, rz + 1.3))
    ball(1, m.white, at=(x, y + 1.2, z), scale=(rx, 4, rz))
    px, pz = x + rx * 0.16, z - rz * 0.06
    ball(1, iris, at=(px, y - 1.7, pz), scale=(rx * 0.74, 2.2, rz * 0.76))
    ball(1, m.ink, at=(px, y - 3.2, pz - rz * 0.04), scale=(rx * 0.42, 1.6, rz * 0.46))
    ball(rx * 0.27, m.spark, at=(px - rx * 0.28, y - 4.8, pz + rz * 0.34), detail=3)
    ball(rx * 0.12, m.spark, at=(px + rx * 0.26, y - 4.8, pz - rz * 0.28), detail=3)
    if pose == 'strike' and lid:
        # determined brows cutting across the top
        tube([(x - rx - 1, y - 5, z + rz * (1.0 if side < 0 else 0.55)),
              (x + rx + 1, y - 5, z + rz * (0.55 if side < 0 else 1.0))], 2.5, lid)


def mouth(m, x, y, z, w, pose):
    if pose == 'strike':
        ball(1, m.ink, at=(x, y + 0.6, z - 1), scale=(w * 0.75, 2.4, w * 0.8))
        ball(1, m.blush, at=(x, y - 1.3, z - 1 - w * 0.34), scale=(w * 0.45, 1.2, w * 0.28))
    else:
        tube([(x - w, y, z + 1), (x, y - 1.2, z - w * 0.55), (x + w, y, z + 1)], 1.15, m.ink, radii=[0.6, 1.1, 0.6])


def cheeks(m, xs, y, z):
    for x in xs:
        ball(1, m.blush, at=(x, y, z), scale=(4.2, 1.4, 2.4))


def limb(mat, a, b, c, r):
    tube([a, b, c], r, mat)
    ball(r * 1.15, mat, at=a, detail=3)


def chisel(at, angle, handle, collar, blade, length=1.0, head=None):
    """A chisel gripped at `at`, pointing along `angle` degrees (0 = +x, anticlockwise)."""
    def make():
        tube([(-9, 0, 0), (11 * length, 0, 0)], 3.6, handle)
        ball(4.6, collar, at=(-10, 0, 0), detail=3)
        cyl(5.0, 5, collar, at=(13 * length, 0, 0), rot=(0, 90, 0), bevel=1.2)
        x0 = 15 * length
        extrude([(x0, -3.6), (x0 + 9 * length, -4.4), (x0 + 19 * length, 0), (x0 + 9 * length, 4.4), (x0, 3.6)], 5,
                blade, bevel=1.4)
        if head:
            head(x0)

    parts = L.collect(make)
    return group(parts, at=at, rot=(0, -angle, 0))


def tool_pose(pose, shoulder, reach=1.0):
    """(elbow, hand, angle) for the working arm."""
    sx, sy, sz = shoulder
    if pose == 'strike':
        return (sx + 6 * reach, sy - 9, sz - 8), (30, -30, 36), -10
    return (sx + 7 * reach, sy - 7, sz - 11), (sx + 12 * reach, -28, sz - 6), 46


# ---------------------------------------------------------------- the five
def pip(m, pose):
    gold = metal('#FFB928', 0.2, 'grain', 0.08, coat=0.6)
    deep = metal('#D67F12', 0.3, 'hammered', 0.2)
    pale = metal('#FFE48A', 0.12)
    cream = L.enamel('#FFF0CC', rough=0.2, emit=0.1)
    red = L.enamel('#E5213C', rough=0.25, emit=0.1)
    boot = L.leather('#A8461E')
    iris = rig.gem('iris', '#12C9A8', glow=0.45)
    for x in (-15, 14):
        ball(1, boot, at=(x, -5, 7), scale=(12, 14, 8))
        torus(8, 1.6, pale, at=(x, -3, 13))
    gear(34, 12, 9, deep, at=(-3, 16, 44), hub=gold)
    ball(31, gold, at=(0, 0, 42))
    ball(1, cream, at=(0, -19, 45), scale=(24, 15, 21))
    torus(1, 0.05, pale, at=(0, -26, 45), rot=(90, 0, 0), scale=(24, 21, 24))
    for x, z in ((-24, 58), (-27, 38), (24, 58), (-10, 69)):
        rivet(pale, (x, -math.sqrt(max(0, 31 ** 2 - x * x - (z - 42) ** 2)) - 0.5, z), 2.4)
    # scarf
    torus(25.5, 4.6, red, at=(0, -1, 25))
    tube([(-21, -18, 25), (-33, -18, 19), (-41, -14, 22 if pose != 'strike' else 30)], 4.6, red, radii=[1.1, 0.9, 0.35])
    eye(m, -9, -33, 50, 8, 9.6, iris, pose, deep, -1)
    eye(m, 11.5, -33, 50, 8, 9.6, iris, pose, deep, 1)
    cheeks(m, (-18, 20), -32.5, 38)
    mouth(m, 1.5, -35, 37, 5, pose)
    # cog sprout
    tube([(0, -2, 71), (-2, -2, 82), (1, -2, 88)], 2.2, deep)
    gear(10, 8, 5, pale, at=(1, -3, 95), hub=deep)
    ball(4, glow('#5CFFB8', 2.6), at=(1, -7.5, 95), detail=4)
    # off hand
    limb(deep, (-27, -6, 38), (-37, -12, 32), (-38, -16, 26), 4)
    ball(7, gold, at=(-38, -17, 26))
    elbow, hand, ang = tool_pose(pose, (23, -14, 34))
    limb(deep, (23, -14, 34), elbow, hand, 4.2)
    chisel(hand, ang, L.wood('#7A3E14', '#D9954C', axis='x'), pale, metal('#E4EEFF', 0.1))
    ball(8, gold, at=(hand[0], hand[1] - 2, hand[2]))


def sprocket(m, pose):
    blue = L.enamel('#2461E0', rough=0.25, emit=0.05)
    navy = L.enamel('#16389A', rough=0.35)
    copper = metal('#FF8E55', 0.22, 'grain', 0.08)
    brass = metal('#FFC94A', 0.15)
    steel = metal('#CFDCF2', 0.14)
    cream = L.enamel('#FFE2C4', rough=0.3, emit=0.08)
    boot = L.leather('#6B3218')
    lens = rig.gem('lens', '#3FE0FF', glow=0.5)
    iris = rig.gem('iris', '#2A7CFF', glow=0.4)
    for x in (-11, 11):
        ball(1, boot, at=(x, -5, 6), scale=(10, 13, 7))
        tube([(x * 0.8, 0, 22), (x, -1, 9)], 5.6, navy)
    # overalls
    lathe([(8, 17), (19, 20), (20, 30), (16, 41), (9, 45)], blue)
    box(22, 6, 14, navy, at=(0, -18, 33), bevel=2.6)
    for x in (-10, 10):
        rivet(brass, (x, -20.5, 40), 3.2)
        tube([(x, -18, 40), (x * 1.25, -10, 47)], 2.4, navy)
    gear(6, 8, 3, brass, at=(0, -22, 31))
    # head
    ball(1, cream, at=(0, -1, 66), scale=(27, 24, 23))
    for s in (-1, 1):
        gear(10, 8, 6, copper, at=(s * 29, 0, 64), rot=(0, 0, s * 90), hub=brass)
    # leather cap, goggles pushed up
    ball(1, copper, at=(0, 2, 75), scale=(28, 25, 17))
    torus(25.5, 2.8, boot, at=(0, 0, 79), scale=(1.04, 0.98, 1))
    for x in (-10.5, 10.5):
        cyl(8.4, 6, brass, at=(x, -23, 81), rot=(78, 0, 0), bevel=1.6)
        ball(1, lens, at=(x, -26, 81), scale=(6.2, 2.4, 6.2))
        ball(1.8, m.spark, at=(x - 2.4, -29, 83.5), detail=3)
    tube([(-3, -25, 82), (3, -25, 82)], 1.8, brass)
    # a sprung antenna
    tube([(-4, 0, 90), (-9, 0, 97), (-2, 0, 101), (-7, 0, 107)], 1.5, steel)
    ball(4.6, glow('#FFB030', 2.4), at=(-7, 0, 108), detail=4)
    eye(m, -9.5, -26, 63, 7.6, 8.8, iris, pose, boot, -1)
    eye(m, 10.5, -26, 63, 7.6, 8.8, iris, pose, boot, 1)
    cheeks(m, (-17.5, 19), -22, 53)
    mouth(m, 1, -25.5, 53, 4.8, pose)
    limb(blue, (-16, -4, 38), (-28, -10, 30), (-30, -15, 22), 4.4)
    ball(6.4, copper, at=(-30, -16, 21))
    elbow, hand, ang = tool_pose(pose, (16, -12, 37))
    limb(blue, (16, -12, 37), elbow, hand, 4.6)

    def collar_gear(x0):
        gear(6.5, 8, 4, brass, at=(x0 - 1, -3, 0), hub=copper)

    chisel(hand, ang, copper, brass, steel, head=collar_gear)
    ball(7.4, copper, at=(hand[0], hand[1] - 2, hand[2]))


def golem(m, pose):
    brass = metal('#D98F1C', 0.26, 'hammered', 0.35)
    dark = metal('#A8641A', 0.34, 'hammered', 0.3)
    pale = metal('#FFD87A', 0.14)
    iron = metal('#6E78A0', 0.3, 'grain', 0.2)
    crimson = L.enamel('#C8123C', rough=0.18, emit=0.06)
    core = glow('#FF5200', 2.2)
    eyes = glow('#FFE94A', 3.6)
    visor = rig.material('visor', '#24102A', rough=0.15, coat=1.0)
    for x in (-18, 17):
        box(22, 26, 16, dark, at=(x, -3, 8), bevel=6)
        box(24, 28, 5, pale, at=(x, -3, 4), bevel=1.8)
    box(42, 30, 16, iron, at=(0, 0, 22), bevel=5)
    box(58, 38, 34, brass, at=(0, 0, 45), bevel=12, taper=(1.06, 1.0))
    # furnace core
    cyl(14, 6, dark, at=(0, -19, 45), rot=(90, 0, 0), bevel=1.6)
    ball(1, core, at=(0, -20.5, 45), scale=(10, 5, 10))
    torus(13.5, 2.8, pale, at=(0, -22.5, 45), rot=(90, 0, 0))
    for x in (-5, 0, 5):
        tube([(x, -27, 34), (x, -27, 56)], 1.3, dark)
    for x, z in ((-23, 56), (23, 56), (-22, 33), (22, 33)):
        rivet(pale, (x, -19.5, z), 3)
    # crimson pauldrons
    for s in (-1, 1):
        ball(1, crimson, at=(s * 33, -1, 58), scale=(15, 16, 13))
        torus(14.6, 2.0, pale, at=(s * 33, -1, 55), scale=(1, 1.08, 1))
        rivet(pale, (s * 35, -16, 61), 3)
    # head
    box(34, 30, 25, brass, at=(1, -2, 76), bevel=9)
    box(29, 5, 13, visor, at=(2, -17, 74), bevel=2.2)
    for x, s in ((-5, -1), (9, 1)):
        if pose == 'blink':
            tube([(x - 4.4, -21, 72), (x, -22, 77), (x + 4.4, -21, 72)], 1.7, eyes)
        else:
            ball(1, eyes, at=(x, -19.5, 74), scale=(4.6, 2, 4.8 if pose != 'strike' else 3.4))
            if pose == 'strike':
                tube([(x - 5, -23, 74 + (7 if s < 0 else 3)), (x + 5, -23, 74 + (3 if s < 0 else 7))], 2.2, dark)
    for x in (-4, 2, 8):
        tube([(x, -18, 65), (x, -18, 68)], 1.0, visor)
    lathe([(16, 88), (13, 93), (6, 96)], crimson, at=(1, -1, 0))
    cyl(4.5, 8, pale, at=(1, -1, 98), bevel=1.4)
    crystal(13, 5.5, rig.gem('amber', '#FFB010', glow=0.5), at=(1, -1, 99))
    # great fists
    limb(iron, (-34, -4, 50), (-45, -10, 38), (-43, -14, 27), 6.5)
    box(19, 19, 19, brass, at=(-43, -15, 22), bevel=7)
    elbow, hand, ang = tool_pose(pose, (33, -14, 50), 0.6)
    limb(iron, (33, -14, 50), elbow, hand, 6.8)

    def maul_head(x0):
        box(13, 14, 21, iron, at=(x0 - 2, 0, 0), bevel=3)
        box(15, 16, 4, pale, at=(x0 - 2, 0, 0), bevel=1)

    chisel(hand, ang, dark, pale, metal('#DDE8FF', 0.12), length=0.95, head=maul_head)
    box(15, 15, 16, brass, at=(hand[0], hand[1] - 3, hand[2]), bevel=6)


def sprite_form(m, pose):
    skin = rig.material('skin', '#9CFFF0', metal=0.25, rough=0.18, coat=1.0, emit='#2FD8D0', emit_strength=0.16)
    teal = rig.gem('teal', '#10C8D8', glow=0.3)
    deep = rig.gem('deep', '#2868E8', glow=0.3)
    violet = rig.gem('violet', '#9A4CFF', glow=0.4)
    pink = rig.gem('pink', '#FF4CB8', glow=0.4)
    wing = rig.material('wing', '#C8A8FF', metal=0.5, rough=0.08, coat=1.0, emit='#8A5CFF', emit_strength=0.55)
    wing2 = rig.material('wing2', '#A8F4FF', metal=0.5, rough=0.08, coat=1.0, emit='#20C8F0', emit_strength=0.55)
    silver = metal('#EAF4FF', 0.1)
    gold = metal('#FFD45A', 0.14)
    iris = rig.gem('iris', '#B83CFF', glow=0.5)
    spread = 12 if pose == 'strike' else 0
    upper = [(0, 0), (8, 16), (20, 26), (34, 28), (32, 14), (20, 2), (8, -3)]
    lower = [(0, 0), (16, -1), (26, -12), (22, -20), (10, -15)]
    for s in (-1, 1):
        for pts, mat, z, tilt in ((upper, wing, 50, spread), (lower, wing2, 44, -spread)):
            a = math.radians(tilt)
            c, sn = math.cos(a), math.sin(a)
            shape = [(s * (x * c - y * sn), x * sn + y * c) for x, y in pts]
            extrude(shape, 2.4, mat, at=(s * 14, 13, z), bevel=0.9)
            tube([(s * 14, 11, z)] + [(s * 14 + px, 11, z + pz) for px, pz in shape[2:4]], 0.8, silver)
    # gown of crystal shards
    for a in range(0, 360, 45):
        r = math.radians(a + 12)
        crystal(25, 6.4, teal if a % 90 == 0 else deep, at=(8 * math.cos(r), 8 * math.sin(r), 36),
                rot=(math.degrees(math.sin(r)) * 0.55, 180 - math.degrees(math.cos(r)) * 0.55, 0), tip=0.5)
    lathe([(9, 28), (13, 34), (10, 44), (6, 47)], skin)
    set_gem(4.4, 5.2, pink, gold, at=(1, -14, 38), claws=4)
    # head with crystal hair
    ball(1, skin, at=(0, -1, 66), scale=(25, 22, 22))
    for x, z, a, l, w, mat in ((0, 84, 0, 24, 7.5, violet), (-12, 80, -34, 22, 7, teal), (12, 80, 34, 22, 7, teal),
                               (-21, 71, -66, 17, 6, violet), (21, 71, 66, 17, 6, pink), (-6, 84, -15, 18, 6, pink)):
        crystal(l, w, mat, at=(x, 2, z), rot=(0, a, 0), tip=0.45)
    torus(21, 1.4, gold, at=(0, -3, 79), rot=(14, 0, 0), scale=(1.06, 1, 1))
    set_gem(3.4, 4.2, pink, gold, at=(0, -23, 81.5), claws=0)
    eye(m, -9.5, -24, 64, 8, 9.6, iris, pose, deep, -1)
    eye(m, 10.5, -24, 64, 8, 9.6, iris, pose, deep, 1)
    cheeks(m, (-17.5, 19), -20, 54)
    mouth(m, 1, -23, 53, 4.4, pose)
    limb(skin, (-10, -6, 42), (-21, -10, 37), (-25, -14, 31), 3)
    ball(5, skin, at=(-25, -15, 31))
    elbow, hand, ang = tool_pose(pose, (10, -10, 42), 1.3)
    limb(skin, (10, -10, 42), elbow, hand, 3.2)

    def wand_head(x0):
        for dz, l in ((0, 1.0), (4, 0.6), (-4, 0.6)):
            crystal(17 * l, 4.6 * l, violet if dz else pink, at=(x0 - 2, -1, dz), rot=(0, 90 - dz * 7, 0))

    chisel(hand, ang, silver, gold, wing2, length=0.9, head=wand_head)
    ball(5.4, skin, at=(hand[0], hand[1] - 2, hand[2]))


def star_points(r, inner, n=5):
    return [(k * math.cos(math.pi / 2 + i * math.pi / n), k * math.sin(math.pi / 2 + i * math.pi / n))
            for i in range(n * 2) for k in (r if i % 2 == 0 else inner,)]


def automaton(m, pose):
    night = L.enamel('#2A1C8C', rough=0.1, emit=0.06)
    gold = metal('#FFC93A', 0.13, coat=0.6)
    pale = metal('#FFF0A0', 0.08)
    visor = rig.material('visor', '#0A0826', rough=0.06, coat=1.0)
    cape = L.enamel('#7A22D8', rough=0.3, emit=0.1)
    eyes = glow('#4FF4FF', 4.0)
    cyan = rig.gem('cyan', '#10E0FF', glow=0.7)
    star = glow('#FFF4B0', 2.8)
    # cape and halo
    extrude([(-20, 48), (20, 48), (31, 8), (18, 13), (9, 5), (0, 12), (-9, 5), (-18, 13), (-37, 9)], 5, cape,
            at=(0, 16, 0), bevel=2)
    torus(34, 1.8, gold, at=(0, 14, 70), rot=(90, 0, 0))
    for i in range(8):
        a = math.tau * (i + 0.5) / 8
        extrude(star_points(5.5, 2.2, 4), 3, pale, at=(34 * math.cos(a), 12, 70 + 34 * math.sin(a)), bevel=0.8)
    for x in (-11, 11):
        box(16, 21, 11, night, at=(x, -3, 6), bevel=4.5)
        box(17, 22, 3.6, gold, at=(x, -3, 3), bevel=1.2)
        tube([(x * 0.8, 0, 24), (x, -2, 11)], 4.6, gold)
    lathe([(9, 20), (16, 26), (21, 40), (17, 48), (8, 51)], night)
    torus(16.6, 2.6, gold, at=(0, 0, 26))
    extrude(star_points(13, 5.6), 5, gold, at=(0, -20.5, 39), bevel=1.6)
    set_gem(4.6, 4.6, cyan, pale, at=(0, -24, 39), claws=0)
    for s in (-1, 1):
        ball(1, gold, at=(s * 20, -1, 47), scale=(10, 11, 8.5))
    # helm with a glowing visor
    ball(1, night, at=(0, -1, 70), scale=(27, 24, 22))
    ball(1, visor, at=(1, -12.5, 68), scale=(22, 15, 14.5))
    torus(1, 0.075, gold, at=(1, -18.5, 68), rot=(90, 0, 0), scale=(22.5, 15, 22.5))
    for s in (-1, 1):
        cyl(7.5, 6, gold, at=(s * 26.5, -1, 68), rot=(0, 90, 0), bevel=1.6)
        set_gem(3.6, 3.6, cyan, pale, at=(s * 30, -1, 68), rot=(0, 0, 90 * s), claws=0)
    for x, s in ((-7, -1), (10, 1)):
        if pose == 'blink':
            tube([(x - 5, -29.5, 66), (x, -30.5, 72), (x + 5, -29.5, 66)], 1.8, eyes)
        else:
            ball(1, eyes, at=(x, -27, 68.5), scale=(4.4, 2.4, 6.4 if pose != 'strike' else 4.0))
            ball(1.3, m.spark, at=(x - 1.4, -29.8, 71), detail=3)
            if pose == 'strike':
                tube([(x - 6, -29, 68 + (9 if s < 0 else 4)), (x + 6, -29, 68 + (4 if s < 0 else 9))], 1.8, gold)
    extrude(star_points(11, 4.8), 5, pale, at=(0, -8, 98), bevel=1.4)
    ball(3.2, star, at=(0, -12, 98), detail=4)
    limb(night, (-19, -4, 44), (-29, -10, 36), (-31, -15, 28), 4)
    ball(6.6, gold, at=(-31, -16, 27))
    elbow, hand, ang = tool_pose(pose, (18, -12, 44))
    limb(night, (18, -12, 44), elbow, hand, 4.2)

    def star_head(x0):
        extrude(star_points(10, 4.4), 4, pale, at=(x0 + 3, -3, 0), rot=(0, 18, 0), bevel=1.2)
        ball(3, star, at=(x0 + 3, -6, 0), detail=4)

    chisel(hand, ang, night, gold, cyan, head=star_head)
    ball(7.4, gold, at=(hand[0], hand[1] - 2, hand[2]))


FORMS = [pip, sprocket, golem, sprite_form, automaton]
POSES = ('idle', 'blink', 'strike')


def build(form, pose):
    rig.reset(view=VIEW * U, tilt=8.0)
    m = Mats()
    rig._area((0.5, -6, 0.5), 90, (1.0, 0.98, 0.92), 3.0)
    parts = L.collect(FORMS[form], m, pose)
    group(parts, at=(-CENTRE_X, 0, -54), rot=(0, 0, TURN))
    path, img = L.finish(f'buddy/{form}-{pose}', SIZE, outline=1.6, quality=80, samples=44,
                         post=lambda im: L.bloom(im, 0.3, 0.02, 205))
    print('BUDDY', form, pose, img.getchannel('A').point(lambda v: 255 if v > 120 else 0).getbbox(),
          os.path.getsize(path), flush=True)


if __name__ == '__main__':
    for f in [int(a) for a in sys.argv[1:]] or range(5):
        for p in POSES:
            build(f, p)
    have = [os.path.join(rig.ASSETS, 'buddy', f'{f}-{p}.webp') for f in range(5) for p in POSES]
    L.sheet([p for p in have if os.path.exists(p)], os.path.join(SCRATCH, 'buddies.png'), cell=256, cols=3)
