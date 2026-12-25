"""The cart mole: src/assets/critter/mole-0..2.webp (192 x 160, walking to the right) and cart.webp (160 x 128).

The same finish as the buddies. Feet and wheels stand near the bottom edge (see src/render/fxMole.ts).

    python art/critter.py [mole-0 mole-1 mole-2 cart]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402,F401  (must come before bmesh)
from PIL import Image  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
from hammers_lib import U, ball, box, cyl, glow, group, metal, rivet, torus, tube  # noqa: E402

SCRATCH = os.environ.get('GEAR_SCRATCH', '/tmp/claude-0/s/834942362517/scratchpad/v7/radiant')
SIZES = {'cart': (160, 128)}


def fur(color, dark, light):
    return L.mottled(rig.material('fur', color, rough=0.55, coat=0.15), dark, light, scale=3.0)


def mole(step):
    """step -1, 0, 1: which foot leads. He faces +x and leans into his load."""
    brown = fur('#8A5530', '#6B3D20', '#A9703F')
    belly = fur('#E9C08C', '#DDAE78', '#F6D8A8')
    pink = rig.material('pink', '#FF7F96', rough=0.28, coat=1.0, emit='#FF7F96', emit_strength=0.18)
    ink = rig.material('ink', '#1C1430', rough=0.2, coat=1.0)
    spark = glow('#FFFFFF', 2.0)
    green = L.enamel('#17A866', rough=0.22, emit=0.08)
    deep = L.enamel('#0B6B43', rough=0.3, emit=0.05)
    brass = metal('#FFC23A', 0.18, coat=0.6)
    lamp = glow('#FFF2B0', 3.2)
    red = L.enamel('#E5383C', rough=0.3, emit=0.08)
    bob = 0 if step else 2.4

    def body():
        # feet: big pink paddles, one forward and one back
        for side, depth in ((1, -13), (-1, 9)):
            fx = side * step * 19 - 4
            up = 5 if side * step < 0 else 0
            ball(1, pink, at=(fx + 5, depth, 5 + up), scale=(13, 9, 6), rot=(0, -8 if up else 0, 0))
            tube([(-3, depth * 0.8, 22), (fx, depth, 9 + up)], 6.5, brown)
        # tail
        tube([(-30, 6, 25), (-42, 5, 25 + step * 3), (-51, 4, 33 + step * 4)], 3.2, pink, radii=[1.1, 0.8, 0.35])
        ball(1, brown, at=(-4, 0, 37 + bob), scale=(31, 27, 30), rot=(0, 14, 0))
        ball(1, belly, at=(5, -9, 32 + bob), scale=(23, 20, 21), rot=(0, 14, 0))
        # scarf
        torus(20.5, 5, red, at=(5, -1, 53 + bob), rot=(0, 20, 0))
        tube([(-12, -14, 56 + bob), (-26, -14, 53 + bob + step * 2), (-37, -12, 58 + bob + step * 4)], 4.8, red, radii=[1, 1.0, 0.45])
        # head, with a long soft snout
        ball(1, brown, at=(9, -2, 69 + bob), scale=(25, 23, 22))
        ball(1, belly, at=(27, -6, 63 + bob), scale=(16, 14, 11.5), rot=(0, -6, 0))
        ball(7.4, pink, at=(43, -8, 67 + bob), detail=5)
        ball(2, spark, at=(41, -14.4, 70.5 + bob), detail=3)
        # a wide smile under the snout
        tube([(20, -18, 57 + bob), (27, -20.4, 54.4 + bob), (35, -18, 57.5 + bob)], 1.3, ink, radii=[0.6, 1.1, 0.6])
        for x, y in ((13, -24), (28, -21)):
            ball(1, ink, at=(x, y, 74 + bob), scale=(4.6, 3, 6.2))
            ball(1.7, spark, at=(x - 1.2, y - 3.2, 77 + bob), detail=3)
        ball(1, pink, at=(7, -23.6, 64 + bob), scale=(4.4, 1.5, 2.8))
        for s in (-1, 1):
            ball(1, brown, at=(-9, s * 17 - 3, 82 + bob), scale=(6, 4, 7))
        # the miner's cap and its lamp
        ball(1, green, at=(6, -2, 82 + bob), scale=(26, 24, 18), rot=(0, 7, 0))
        torus(1, 0.1, deep, at=(8, -3, 81 + bob), rot=(0, 7, 0), scale=(27, 25, 27))
        ball(1, deep, at=(31, -5, 79 + bob), scale=(13, 17, 3.2), rot=(0, 9, 0))
        tube([(-18, -4, 87 + bob), (-6, -8, 98.5 + bob), (12, -8, 100 + bob), (26, -6, 90 + bob)], 2.3, deep)
        cyl(10, 9, brass, at=(24, -17, 91 + bob), rot=(62, 0, 38), bevel=1.6)
        ball(1, lamp, at=(27, -22, 92.5 + bob), scale=(7.4, 5, 7.4))
        # both arms out to the handle
        for y, z in ((-19, 47), (12, 47)):
            tube([(4, y, z + bob), (22, y - 2, z - 6 + bob), (42, y - 3, 44)], 5.6, brown)
            ball(1, pink, at=(45, y - 4, 44), scale=(8, 7, 6.6))

    group(L.collect(body), at=(-1, 0, -51), rot=(0, 0, -12))


def cart():
    oak = L.wood('#7A3E14', '#D9954C', axis='x')
    iron = metal('#8FA3B8', 0.24, 'hammered', 0.12, coat=0.5)
    brass = metal('#FFC23A', 0.18, coat=0.6)
    dark = rig.material('dark', '#241019', rough=0.6)

    def body():
        for z, w in ((24, 43), (36, 47.5), (48, 52)):
            box(w * 2, 44, 11.4, oak, at=(0, 0, z), bevel=2.6)
        # the open top: a dark bed inside a bright rim
        ball(1, dark, at=(0, 0, 54), scale=(49, 20, 1.5))
        tube([(-54, -23, 55), (54, -23, 55), (54, 23, 55), (-54, 23, 55)], 3.6, brass, closed=True, smooth=False)
        for x in (-32, 32):
            box(8, 47, 38, iron, at=(x, 0, 36), bevel=1.6)
            for z in (24, 47):
                rivet(brass, (x, -24.4, z), 2.6)
        box(84, 34, 6, iron, at=(0, 0, 16), bevel=2)
        for x in (-29, 29):
            for y in (-21, 21):
                cyl(14.5, 7, iron, at=(x, y, 14.5), rot=(90, 0, 0), bevel=1.8)
                torus(11, 1.6, dark, at=(x, y - 3.8, 14.5), rot=(90, 0, 0))
                ball(1, brass, at=(x, y - 4.4, 14.5), scale=(4.6, 3, 4.6))
        # the handle he pushes
        tube([(-50, -14, 44), (-63, -14, 49), (-64, -14, 58)], 3, iron)

    group(L.collect(body), at=(4, 0, -36), rot=(0, 0, -7))


def build(name):
    wide, tall = SIZES.get(name, (192, 160))
    view = 134 if name == 'cart' else 136
    rig.reset(view=view * U, tilt=9.0)
    rig._area((0.5, -6, 0.5), 90, (1.0, 0.98, 0.92), 3.0)
    if name == 'cart':
        cart()
    else:
        mole((0, 1, -1)[int(name[-1])])
    path, img = L.finish(f'critter/{name}', wide, outline=1.8, quality=80, samples=44,
                         post=lambda im: L.bloom(im, 0.3, 0.02, 205))
    # the render is square: keep the band he stands in
    box_ = img.getchannel('A').point(lambda v: 255 if v > 90 else 0).getbbox()
    top = 4 if name == 'cart' else 16  # the same for every step, or he would hop
    img = img.crop((0, top, wide, top + tall))
    img.save(path, 'WEBP', quality=80, method=6)
    print('CRITTER', name, box_, 'crop', top, os.path.getsize(path), flush=True)


if __name__ == '__main__':
    names = sys.argv[1:] or ['mole-0', 'mole-1', 'mole-2', 'cart']
    for n in names:
        build(n)
    have = [os.path.join(rig.ASSETS, 'critter', f'{n}.webp') for n in ('mole-0', 'mole-1', 'mole-2', 'cart')]
    sheet = Image.new('RGBA', (780, 170), '#c98b52')
    for i, p in enumerate(p for p in have if os.path.exists(p)):
        im = Image.open(p).convert('RGBA')
        sheet.alpha_composite(im, (i * 195, 165 - im.height))
    sheet.convert('RGB').save(os.path.join(SCRATCH, 'critter.png'))
