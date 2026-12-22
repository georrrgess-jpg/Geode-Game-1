"""The daily gift as two layers that share one camera: src/assets/gift/{box,lid}.webp.

Drawn one over the other they are a closed present; lifting the lid layer off shows the glowing
inside of the box.

    python art/gift.py
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
from hammers_lib import U, V, ball, box, group, metal, torus, tube  # noqa: E402

SIZE = 384
VIEW = 158
SIDE = 76  # the box's footprint
FLOOR, MOUTH = -58, -6


def mats():
    return dict(
        paper=L.enamel('#A8073E', 0.16, emit=0.03),
        lid=L.enamel('#CE1450', 0.14, emit=0.03),
        gold=metal('#FFC52A', 0.18, coat=0.4),
        cream=L.enamel('#FFE9C4', 0.2, emit=0.12),
    )


def dots(m, half, zs, face):
    """Cream polka dots on the two faces the camera sees."""
    for i, z in enumerate(zs):
        for j, a in enumerate((-27, -16, 16, 27) if i % 2 == 0 else (-22, 22)):
            if face == 'front':
                ball(3.4, m['cream'], at=(a, -half - 0.2, z), scale=(1, 0.22, 1))
            else:
                ball(3.4, m['cream'], at=(half + 0.2, a, z), scale=(0.22, 1, 1))


def body(m):
    h = MOUTH - FLOOR
    mid = (MOUTH + FLOOR) / 2
    half = SIDE / 2
    box(SIDE, SIDE, h, m['paper'], at=(0, 0, mid), bevel=5)
    # ribbon down every face, and a gold foot
    box(15, SIDE + 2.4, h - 1, m['gold'], at=(0, 0, mid), bevel=1.4)
    box(SIDE + 2.4, 15, h - 1, m['gold'], at=(0, 0, mid), bevel=1.4)
    box(SIDE + 4, SIDE + 4, 7, m['gold'], at=(0, 0, FLOOR + 2), bevel=2.4)
    zs = (FLOOR + 15, FLOOR + 28, FLOOR + 40)
    dots(m, half, zs, 'front')
    dots(m, half, zs, 'side')
    inside(m)


def inside(m):
    """An open mouth, hidden while the lid is on: gold rim, dark lining and a heap of goodies."""
    half = SIDE / 2
    box(SIDE - 9, SIDE - 9, 1.5, L.enamel('#4A0420', 0.5, emit=0.05), at=(0, 0, MOUTH + 0.4), bevel=0.4)
    for s in (-1, 1):
        box(SIDE, 6, 6, m['gold'], at=(0, s * (half - 3), MOUTH + 1.5), bevel=2)
        box(6, SIDE, 6, m['gold'], at=(s * (half - 3), 0, MOUTH + 1.5), bevel=2)
    rnd = L.seeded(11)
    coin = metal('#FFC52A', 0.22, coat=0.5)
    stones = [L.enamel(c, 0.06, emit=0.35) for c in ('#19E0C8', '#2E9BFF', '#FF4FA8', '#8BE83C')]
    # coins heaped toward the middle, each at its own slant
    for i in range(46):
        x, y = rnd.uniform(-26, 26), rnd.uniform(-26, 26)
        lift = max(0, 1 - (x * x + y * y) / 900) * 8
        L.cyl(8.2, 2.6, coin, at=(x, y, MOUTH + 2 + lift + rnd.uniform(0, 1.5)),
              rot=(rnd.uniform(-34, 34), rnd.uniform(-34, 34), 0), bevel=0.9, sides=24)
    for i, (x, y) in enumerate(((-17, -10), (4, -19), (18, 2), (-4, 8), (-20, 16), (14, 19), (2, -3))):
        L.jewel(7.2, 7.2, stones[i % 4], at=(x, y, MOUTH + 10.5 + (i % 3)),
                rot=(rnd.uniform(-20, 20), rnd.uniform(-20, 20), rnd.uniform(0, 90)))


def lid(m):
    z = MOUTH + 8
    box(SIDE + 10, SIDE + 10, 18, m['lid'], at=(0, 0, z), bevel=5)
    box(16, SIDE + 12.4, 19, m['gold'], at=(0, 0, z), bevel=1.6)
    box(SIDE + 12.4, 16, 19, m['gold'], at=(0, 0, z), bevel=1.6)
    top = z + 9.5
    # the bow: two fat loops, two curling tails and a knot
    for s in (-1, 1):
        loop = []
        for i in range(24):
            a = i / 24 * math.tau
            reach = 17 + 17 * math.cos(a)
            loop.append((s * reach, -2 + math.sin(a * 2) * 2, top + 3 + math.sin(a) * 13 * (reach / 34) + reach * 0.34))
        tube(loop, 4.6, m['gold'], closed=True)
        tube([(s * 3, -6, top + 2), (s * 18, -18, top + 3), (s * 27, -32, top + 0.5), (s * 31, -44, top - 9)], 3.6,
             m['gold'], radii=[1.2, 1.1, 1.0, 0.75])
    ball(9.5, m['gold'], at=(0, -3, top + 6), scale=(1, 1, 0.9))


def shoot(name, build):
    scene = rig.reset(view=VIEW * U, tilt=24.0)
    rig._area((1.0, -6, -0.2), 26, (1.0, 0.95, 0.9), 4.0).name = 'front'
    m = mats()
    parts = L.collect(lambda: build(m))
    group(parts, at=(0, 0, 0), rot=(0, 0, 24))
    path, img = L.finish('gift/' + name, SIZE, outline=1.8, quality=82, samples=40,
                         post=lambda i: L.bloom(i, 0.2, 0.02, 240))
    print('GIFT', name, img.getchannel('A').point(lambda v: 255 if v > 120 else 0).getbbox(),
          os.path.getsize(path), flush=True)


if __name__ == '__main__':
    shoot('box', body)
    shoot('lid', lid)
