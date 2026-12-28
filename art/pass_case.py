"""The season's picture on the pass: src/assets/pass/case.webp. A leather map case with brass ends, a strap and a
rolled map looking out of it.

    python art/pass_case.py [preview]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
from hammers_lib import U, ball, box, cyl, group, jewel, metal, torus, tube  # noqa: E402

R = 19


def ring_of_stitches(z, mat, r, n=30):
    for i in range(n):
        a = i / n * math.tau
        ball(1.5, mat, at=(math.cos(a) * r, math.sin(a) * r, z), scale=(0.8, 0.8, 0.5), detail=2)


def build():
    hide = L.leather('#C4602A', 0.45)
    dark = L.leather('#5A2610', 0.55)
    brass = metal('#FFC040', 0.2, coat=0.4)
    paper = L.enamel('#FFEFC8', 0.6, emit=0.05)
    old = L.enamel('#E3BE82', 0.65, emit=0.03)
    thread = L.enamel('#FFE2A6', 0.5, emit=0.05)
    teal = L.enamel('#14A596', 0.08, emit=0.25)
    red = L.enamel('#E5324A', 0.2, emit=0.1)
    # the tube stands upright here; the whole group is leaned over at the end
    cyl(R, 118, hide, at=(0, 0, 0), bevel=3)
    for z in (-54, 54):
        cyl(R + 3.2, 17, brass, at=(0, 0, z), bevel=3.2)
        torus(R + 3.4, 1.7, brass, at=(0, 0, z - math.copysign(8.5, z)))
    for a in range(-150, 151, 30):
        for z in (-54, 54):
            t = math.radians(a - 90)
            ball(2.3, brass, at=(math.cos(t) * (R + 3.4), math.sin(t) * (R + 3.4), z), detail=3)
    for z in (-41, 41):
        ring_of_stitches(z, thread, R + 0.4)
    # two belts, each with a buckle
    for z in (-24, 24):
        cyl(R + 1.8, 9, dark, at=(0, 0, z), bevel=1.4)
        y = -(R + 3.2)
        for dz in (-6.4, 6.4):
            box(15, 3.4, 2.8, brass, at=(1, y, z + dz), bevel=1.2)
        for dx in (-6, 8):
            box(2.8, 3.4, 15, brass, at=(dx, y, z), bevel=1.2)
        box(9, 2.4, 1.8, brass, at=(3, y - 0.6, z), bevel=0.8)
    # the seal in the middle of the tube
    cyl(12.5, 4, brass, at=(0, -(R + 1.6), 0), rot=(90, 0, 0), bevel=1.4)
    jewel(9, 9, teal, at=(0, -(R + 4), 0), rot=(0, 0, 0), sides=8)
    # the map: a roll in the open top, its corner turned out
    cyl(R - 1, 2, dark, at=(0, 0, 62.6), bevel=0.4)
    cyl(13, 46, paper, at=(0, 0, 73), bevel=0.8)
    torus(12.8, 1.2, old, at=(0, 0, 96))
    cyl(9.4, 1.5, old, at=(0, 0, 96), bevel=0.3)
    torus(6.5, 1.1, paper, at=(0, 0, 97))
    cyl(4, 1.8, dark, at=(0, 0, 97), bevel=0.3)
    # a dotted way to a red cross, on the side that is seen
    for i, (a, z) in enumerate(((-128, 71), (-116, 74), (-104, 74), (-92, 77), (-80, 82))):
        t = math.radians(a)
        ball(1.7, dark, at=(math.cos(t) * 13.1, math.sin(t) * 13.1, z), detail=2)
    for turn in (45, -45):
        t = math.radians(-68)
        box(9, 1.4, 2.6, red, at=(math.cos(t) * 13.4, math.sin(t) * 13.4, 88), rot=(0, turn, 22), bevel=0.6)
    # the strap swings from one end to the other
    tube([(R + 4, 4, 50), (R + 17, 2, 22), (R + 31, -4, -8), (R + 36, -8, -34), (R + 26, -8, -54), (R + 13, -4, -58), (R + 5, 0, -50)], 2.3, dark)
    for z in (-52, 52):
        torus(4.4, 1.5, brass, at=(R + 5, 4, z), rot=(90, 0, 0))


if __name__ == '__main__':
    preview = 'preview' in sys.argv
    rig.reset(view=166 * U, tilt=16.0)
    parts = L.collect(build)
    group(parts, at=(-13, 0, -4), rot=(8, 42, -6))
    path, img = L.finish('pass/case', 96 if preview else 288, outline=0.8 if preview else 1.6, quality=84, samples=8 if preview else 28)
    print('PASS', img.getchannel('A').point(lambda v: 255 if v > 120 else 0).getbbox(), os.path.getsize(path), flush=True)
