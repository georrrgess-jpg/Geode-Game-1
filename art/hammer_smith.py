"""The smith's sledge that strikes in the upgrade scene (src/ui/evolve.ts): src/assets/hammer/shop_smith.webp, 420 px.

Seen from the side, a little from above. The middle of its striking face is at (90, 210), the haft goes to the right.

    python art/hammer_smith.py [--look out.webp]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402,F401  (must come before bmesh)
from mathutils import Matrix  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
from hammers_lib import U, ball, box, cyl, group, lathe, torus  # noqa: E402

SIZE = 420
PX = 160 / SIZE          # one pixel in units
FACE = (90 - 210) * PX   # the face, left of the middle of the picture


def drum(r, h, z, mat, r2=None, bevel=1.4):
    """An eight-sided ring of the head, a flat side to the camera."""
    o = cyl(r, h, mat, at=(0, 0, z), r2=r2, sides=8, bevel=bevel, smooth=False)
    o.data.transform(Matrix.Rotation(math.radians(22.5), 4, 'Z'))
    return o


def sledge():
    steel = L.worked('#27324A', '#4A5C7E', '#7288AE', edge='#D5E2F6', metal=0.85, rough=0.36, coat=0, relief='hammered',
                     strength=0.8, wear=0.9, dirt=0.6)
    bright = L.worked('#A9BEDD', '#DCE9FC', '#FFFFFF', metal=0.5, rough=0.3, coat=0.35, relief='brushed', strength=0.05)
    band = L.worked('#8E5414', '#E0A03A', '#FFCF70', edge='#FFF4C8', metal=0.88, rough=0.3, relief='fine', strength=0.05)
    ash = L.worked('#9A5A24', '#DDA05A', '#F8D08E', edge='#FFE7B8', grain='z', rough=0.4, coat=0.45, strength=0.12)
    hide = L.worked('#3A170A', '#7A3A1A', '#9C5228', edge='#DDA070', rough=0.55, coat=0.15, relief='pebble', strength=0.3)

    # the head stands on its face: a worn plate, a flare, the waist with the eye, a flare and the other face
    drum(17.2, 3.6, 1.8, bright, r2=18.6)
    drum(18.8, 8, 7.4, steel)
    drum(18.6, 6, 14.2, steel, r2=14.6)
    drum(14.6, 24, 28, steel)
    drum(14.6, 6, 42, steel, r2=18.2)
    drum(18.4, 7, 48.4, steel)
    drum(18.2, 3.4, 53.4, bright, r2=16.6)
    for z in (17.8, 38.2):
        torus(14.9, 1.1, band, at=(0, 0, z))
    # the cheek with a struck mark
    box(17, 4, 15, steel, at=(0, -12.8, 28), bevel=1.4)
    cyl(4.6, 2, band, at=(0, -15.2, 28), rot=(90, 0, 0), bevel=0.7)
    ball(2.6, bright, at=(0, -16.2, 28), scale=(1, 0.6, 1), detail=4)

    # the haft, built upright and laid down: its top end comes through the eye on the left
    def shaft():
        lathe([(4.6, 20), (4.8, 0), (4.6, -20), (5.0, -46), (5.9, -66), (5.6, -80), (7.0, -92), (6.4, -96), (3.0, -97.5)], ash, bevel=0.6)
        cyl(7.6, 5, band, at=(0, 0, -17), bevel=1.2)
        L.binding(-88, -52, 6.6, 5.9, 5.6, hide)
        torus(6.5, 1.1, band, at=(0, 0, -50.5))
        torus(6.9, 1.1, band, at=(0, 0, -89))
    group(L.collect(shaft), at=(0, 0, 28), rot=(0, -90, 0))


def build(out=None, samples=64):
    rig.reset(view=160 * U, tilt=12)
    group(L.collect(sledge), at=(FACE, 0, 0), rot=(0, 0, -14))
    if out:
        real, rig.ASSETS = rig.ASSETS, os.path.dirname(os.path.abspath(out))
        try:
            print(rig.render(os.path.splitext(os.path.basename(out))[0], SIZE, outline=1.6, samples=samples))
        finally:
            rig.ASSETS = real
    else:
        path, _ = L.finish('hammer/shop_smith', SIZE, outline=1.6, quality=82, samples=samples)
        print(path, os.path.getsize(path))


if __name__ == '__main__':
    build(sys.argv[2], 16) if sys.argv[1:2] == ['--look'] else build()
