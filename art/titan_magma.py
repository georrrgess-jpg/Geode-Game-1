"""Titan 6, the Rift Furnace, in living parts. See the steps at the top of titans_rig.py.

    GEAR_SCRATCH=<folder> python art/titan_magma.py render 0.25          # everything small
    GEAR_SCRATCH=<folder> python art/titan_magma.py render 1 head crown  # finals, by name
    GEAR_SCRATCH=<folder> python art/titan_magma.py twins 1 ; ... pack 1 ; ... poses out.png
    GEAR_SCRATCH=<folder> python art/titan_magma.py arena back|mid|front|glow 1 ; ... trophy

Drawn units: 100 high, feet at (0, 0), y up here and down in the game.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from PIL import Image  # noqa: E402

import rig  # noqa: E402
import titans_b as B  # noqa: E402
import titans_lib as T  # noqa: E402
import titans_rig as R  # noqa: E402
from titans_rig import (P, ball, cable, halo, inset, mirror, part, pipe, ring, rivets, rounded, shell, slab, spike, stand,  # noqa: E402
                        stone, turned)

EMBER, SEAM = '#F5761F', '#FFB62E'
SHOULDER, ELBOW, WRIST = (25.5, 58.0), (30.0, 41.0), (31.5, 25.5)  # the right side; the left is its mirror
TORSO = R.bulge(0, 37, 2, 27.5, 27.5, 22, 2.6)
JAW = R.bulge(0, 60.5, 4, 18.5, 10.5, 15, 3.2)


def stuff():
    """Black basalt with worn brown edges, riveted iron, fire in the joints, brass for what he is proud of."""
    rock = dict(rough=0.46, coat=0.22, mottle=0.55, scale=1.7, worn=0.7)
    return dict(
        rock=B.cut('rock', '#4A342C', '#B98A6C', '#22140F', **rock),
        dark=B.cut('dark', '#2A1C18', '#7E5A48', '#140C0A', **rock),
        vein=B.seam_glow(B.cut('vein', '#3B2A25', '#A87C62', '#1C110E', **rock), '#FF6A10', scale=1.5, width=0.034, strength=3.4, keep=0.75),
        iron=B.cut('iron', '#8D8783', '#FFF2E2', '#4A4340', rough=0.36, coat=0.35, metal=0.55, mottle=0.5, scale=1.4, worn=0.85),
        black=B.cut('black', '#4A4340', '#C2B2A4', '#26201E', rough=0.4, coat=0.3, metal=0.6, mottle=0.4, worn=0.8),
        bright=B.cut('bright', '#C4BAB0', '#FFFAF0', '#7A6F69', rough=0.24, coat=0.4, metal=0.85, mottle=0.4, worn=0.7),
        brass=rig.gold('brass', '#F0AE38', 0.22),
        lava=B.fire('lava', 1.15),
        tip=T.glow('#FF8A1E', 1.15), hot=T.glow('#FFA428', 1.4), ember=T.glow('#F5661A', 1.2), deep=rig.material('deep', '#1A0A06', rough=0.8),
        crystal=T.gem('#F5661A', 0.42), pale=T.gem('#FF9A2A', 0.5), gem=T.gem('#E0481A', 0.32),
        smoke=B.cut('smoke', '#CFC4BC', '#F6EEE6', '#8E827C', rough=0.9, coat=0.0, mottle=0.4, glow=0.08),
        # the face is ash-grey stone, cooler and lighter than the body, so eyes and mouth read from afar
        face=B.seam_glow(B.cut('face', '#5C5A5C', '#C9C2BC', '#343234', rough=0.44, coat=0.25, mottle=0.45, scale=1.5, worn=0.65),
                         '#FF6A10', scale=1.1, width=0.022, strength=2.6, keep=0.5, hush=(0.5, 0.26, 0.125)),
        glare=B.cut('glare', '#B8622E', '#FFC48A', '#6E3216', rough=0.4, coat=0.3, metal=0.3, mottle=0.5, worn=0.5, glow=0.3),
        lid=B.cut('lid', '#85807F', '#DAD2CA', '#565050', rough=0.42, coat=0.25, mottle=0.3, worn=0.6),
        white=rig.material('sclera', '#FFF4DC', rough=0.12, coat=1.0, emit='#FFE9C0', emit_strength=0.14))


# ---------------------------------------------------------------- body

def arch(w, h, r=None, n=12):
    """A furnace mouth: flat below, round above, its middle at (0, 0)."""
    r = r or w / 2
    pts = [(-w / 2, -h / 2), (w / 2, -h / 2)]
    return pts + [(math.cos(math.pi * i / n) * w / 2, h / 2 - r + math.sin(math.pi * i / n) * r) for i in range(n + 1)]


DOOR = (0.0, 31.5)


def legs(m):
    stone(619, (0, 15, 0), (20, 7, 13), m['dark'], n=40, square=0.7)
    for s in (-1, 1):  # like anvils
        stone(622 + s, (s * 12, 12, 1), (9.5, 9, 10), m['dark'], square=0.7)
        stone(624 + s, (s * 13.5, 5.2, 6), (12, 5.4, 14), m['rock'], square=0.62, bevel=1.3, taper=0.1)
        slab(rounded([(-8.5, -3.6), (8.5, -3.6), (6.8, 3.2), (-6.8, 3.2)], 1.5), (s * 14, 5, 20.4), 1.8, m['iron'], bevel=0.7)
        rivets([(s * 14 + x, 5.2, 21.6) for x in (-5, 0, 5)], 0.9, m['brass'])


def body(m):
    # a barrel of basalt over a fire; the crystal of the place shows wherever a plate has gone
    stone(620, (0, 37, 0), (27, 26, 20), m['dark'], n=70, square=0.66, bevel=1.6, jitter=0.05, taper=0.06)
    for s in (-1, 1):
        # shoulder sockets: fire under the cap
        ball((s * 23, 58, 0), 7.5, m['lava'])
        # beds of crystal under the breast and flank plates, growing up and out as in an open geode
        for i, (x, y, r, h, lx, ly) in enumerate(((7, 47.5, 2.6, 8, -0.12, 1), (12, 46, 3.5, 13, 0.1, 1), (18, 45, 3.2, 11, 0.45, 1), (22, 46, 2.5, 7, 0.35, 1),
                                                  (9.5, 45.5, 2.2, 6, 0.1, 0.9), (15.5, 43.6, 2.6, 7, 0.3, 0.9),
                                                  (19.5, 23, 3.0, 10, 0.15, 1), (23.4, 23.5, 2.6, 8, 0.15, 1), (17.8, 21.5, 2.0, 6, -0.1, 1), (21.6, 20.8, 2.3, 6, 0.3, 0.9))):
            d = TORSO(x, y) - 1.5
            spike((s * x, y, d + (3 if i in (4, 5, 8, 9) else 0)), (s * lx, ly, 0.34), r, h, m[('crystal', 'pale', 'gem')[i % 3]], spin=i * 0.4)
        for i, (x, y) in enumerate(((6, 45.4), (11, 43.6), (16.6, 41.6), (22.6, 43), (17.4, 19.2), (22, 18.8))):
            stone(740 + i, (s * x, y, TORSO(x, y) + 0.8), (3.2, 1.8, 2.2), m['rock'], n=20, bevel=0.4)
    # the fire door's opening: brass-riveted iron arch, coals and flames inside
    x, y = DOOR
    f = TORSO(0, y)
    slab(arch(27, 26), (x, y, f + 0.5), 4, m['iron'], bevel=1.0)
    slab(arch(21.4, 20.4), (x, y, f + 2.1), 1.4, m['deep'], bevel=0)
    slab(arch(20.4, 19.4), (x, y, f + 2.9), 0.4, m['lava'], bevel=0)
    rnd = random.Random(3)
    for i in range(6):  # flames
        fx, h = -7.5 + 3 * i, 8 + 5 * math.sin(i * 1.9) ** 2
        flame((x + fx, y - 6, f + 4), 2.2, h, m['ember'], sway=rnd.uniform(-1, 1))
        flame((x + fx + 0.7, y - 6.4, f + 5), 1.4, h * 0.62, m['hot'], sway=rnd.uniform(-1, 1))
    for i in range(9):
        stone(700 + i, (x - 8.4 + 2.1 * i, y - 8.2 + rnd.uniform(0, 1.4), f + 4.6), (1.7, 1.5, 1.5), m['vein' if i % 2 else 'dark'], n=16, bevel=0.3)
    outer = arch(24.2, 23.2)
    for i, (px, py) in enumerate(outer):
        ball((x + px, y + py, f + 2.7), 1.05, m['brass'], (1, 1, 0.7), seg=16)
    ring((x, y + 13.2, f + 2), 2.1, 0.8, m['brass'])  # the keystone, where his fire once was lit
    ball((x, y + 13.2, f + 2.4), 1.6, m['pale'], (1, 1, 0.6))
    # a belt of iron
    pipe([(27.6 * math.sin(a), 16.4, 22 * math.cos(a) - 1) for a in [-1.6 + 3.2 * i / 24 for i in range(25)]], 1.9, m['iron'])
    halo(x, y - 2, 15, EMBER, 0.5)


def flame(at, r, h, mat, sway=0.0):
    pts = [(at[0] + sway * math.sin(t * 2.6) * h * 0.16, at[1] + h * t, at[2]) for t in (0, 0.2, 0.42, 0.65, 0.85, 1)]
    return pipe(pts, r, mat, [0.75, 1.0, 0.86, 0.55, 0.26, 0.04])


def door(m):
    """A grate of bars that read as ribs. It turns on its left hinge: made narrow it stands open."""
    x, y = DOOR
    f = TORSO(0, y) + 5
    out = arch(24, 23)
    pipe([(x + a, y + b, f) for a, b in out], 1.5, m['iron'], cyclic=True)
    for i in range(5):
        bx = -7.6 + 3.8 * i
        top = 11.5 - 12 + math.sqrt(max(0, 144 - bx * bx))
        pipe([(x + bx, y - 11, f + 0.2), (x + bx, y + top, f + 0.2)], 1.05, m['black'])
    slab(rounded([(-11.6, -1.4), (11.6, -1.4), (11.6, 1.4), (-11.6, 1.4)], 0.6), (x, y - 1.5, f + 1.1), 1.5, m['iron'], bevel=0.4)
    rivets([(x + a, y - 1.5, f + 2.1) for a in (-9.4, -5.6, 5.6, 9.4)], 0.75, m['brass'])
    ring((x + 7.6, y - 4.2, f + 2.4), 2.3, 0.62, m['brass'], axis=(0, 0.3, 1))  # the handle
    ball((x + 7.6, y - 1.5, f + 2.2), 1.1, m['brass'])
    for dy in (-6, 5):
        pipe([(x - 12.6, y + dy - 1.8, f), (x - 12.6, y + dy + 1.8, f)], 1.5, m['brass'])


CHEST = [(1.2, 47.2), (6.5, 46.4), (11, 43.4), (14.6, 38.7), (24.4, 40.7), (25.6, 48), (22.5, 57), (15, 62.2), (6, 63.2), (1.2, 62.4)]
FLANK = [(15.6, 36.4), (25.0, 38.4), (26.6, 30), (25.2, 20.8), (15.6, 19.2)]


def plate(m, n, shape, s, seed):
    """Riveted iron over a rim of basalt: thick enough to be seen when it falls."""
    out = rounded(mirror(shape, s), 2.2)
    surf = lambda x, y: TORSO(x * 0.94, y * 0.94 + 38 * 0.06) + 2.4
    shell(out, surf, 2.6, m['iron'], bevel=0.9)
    inner = rounded(inset(mirror(shape, s), 3.1), 1.6)
    shell(inner, surf, 1.2, m['vein' if n in (1, 6) else 'rock'], bevel=0.5, lift=2.4)
    pts = inset(mirror(shape, s), 1.55)
    rivets([p for i, p in enumerate(pts) if i % 2 == 0 or len(pts) < 7], 0.95, m['brass'], surf, 2.7)


def pauldron(m, s, seed):
    """The shoulder cap: a dome of basalt under a riveted iron band, with a worn horn of ember."""
    x, y = s * 27.0, 59.0
    ax = Vector((s * 0.36, 1, 0.12)).normalized()
    turned((x, y, 3), [(12.4, -4.2), (13.0, -3.2), (12.8, -0.6), (11.4, 3.4), (8.4, 6.8), (4.4, 8.8), (0.01, 9.6)], m['iron'], tuple(ax), seg=56)
    c = Vector((x, y, 3)) + ax * -3.0
    ring(tuple(c), 12.9, 1.7, m['black'], tuple(ax))
    side = Vector((ax.y, -ax.x, 0)).normalized()
    out = side.cross(ax)
    out = out if out.z > 0 else -out
    rivets([tuple(c + (side * math.sin(a) + out * math.cos(a)) * 14.4) for a in (-1.25, -0.75, -0.25, 0.25, 0.75, 1.25)], 1.05, m['brass'])
    # a ridge of basalt with the fire coming through
    for i, a in enumerate((-46, -10, 26)):
        v = (ax * math.cos(math.radians(a)) + side * s * math.sin(math.radians(a))).normalized()
        q = Vector((x, y, 6)) + v * 8.6
        stone(seed + i, tuple(q), (3.7, 3.0, 4.2), m['rock'], n=24, square=0.75, bevel=0.8, turn=-math.degrees(math.atan2(v.x, v.y)))
        spike(tuple(q + v * 1.4), tuple(v), 2.1 - 0.15 * i, 6.6 - 0.7 * i, m['crystal'], spin=i)


def chimney(m, s):
    x, y = s * 20.5, 62
    ax = (s * 0.16, 1, 0)
    turned((x, y, -6), [(4.6, 0), (4.5, 12), (4.2, 17), (4.7, 17.4), (4.9, 19.4), (4.2, 19.6), (3.4, 19.6), (3.3, 17)], m['black'], ax)
    u = Vector(ax).normalized()
    for h, r in ((7.5, 4.7), (12.5, 4.6)):
        ring((x + u.x * h, y + u.y * h, -6), r, 0.75, m['brass'], ax)
    q = u * 19.4
    ring((x + q.x, y + q.y, -6), 4.4, 1.15, m['brass'], ax)
    ball((x + q.x * 0.96, y + q.y * 0.96, -6), 3.4, m['hot'], (1, 0.5, 1))


# ---------------------------------------------------------------- head

HEAD = (0, 56)
EYE = (8.5, 75.0, 5.9)


def head(m):
    stone(601, (0, 71.5, 0), (20.6, 14.4, 15.5), m['face'], n=64, square=0.62, bevel=1.9, jitter=0.04, taper=0.08)
    # the bucket of a jaw: iron, wider than the skull, riveted round the rim
    stone(603, (0, 59.2, 3.5), (20.8, 8.4, 15.5), m['iron'], n=60, square=0.56, bevel=1.7, jitter=0.03, taper=-0.06)
    rim = [(20.9 * math.sin(a), 66.6, 3.5 + 15.6 * math.cos(a) ** 0.8 if math.cos(a) > 0 else 3.5) for a in [-1.5 + 3 * i / 24 for i in range(25)]]
    pipe(rim, 1.35, m['black'])
    rivets([(q[0], q[1], q[2] + 1.0) for q in rim[2:-1:4] if abs(q[0]) > 10], 0.9, m['brass'])
    for s in (-1, 1):
        out = rounded([(s * 13.6, 66), (s * 17.4, 66), (s * 16.6, 52.6), (s * 12.8, 52.2)], 0.8)
        shell(out, lambda x, y: JAW(x, y * 0.6 + 24) + 0.2, 1.3, m['black'], bevel=0.4)
        rivets([(s * 15.4, 62.6), (s * 14.8, 55)], 0.85, m['brass'], lambda x, y: JAW(x, y * 0.6 + 24), 1.9)
        # cheeks of rock over the jaw hinge, a brass bolt for an ear
        stone(605 + s, (s * 18.6, 71, 5), (3.6, 7.8, 8), m['rock'], n=28, square=0.7, bevel=1.0, turn=-s * 6)
        turned((s * 20.6, 63.5, 4), [(3.6, 0), (3.6, 1.6), (2.6, 2.4), (1.7, 2.6), (1.7, 3.8), (0.01, 4.1)], m['brass'], (s, 0, 0.55), seg=6)
        # sockets and the whites; lids and pupils are other parts
        d = 13.4
        ball((s * EYE[0], EYE[1], d - 1.4), EYE[2] * 1.16, m['deep'], (1, 1, 0.8))
        ball((s * EYE[0], EYE[1], d), EYE[2], m['white'])
    # a nose guard of iron with two slits that glow
    slab(rounded([(-2.2, 4.6), (2.2, 4.6), (4.6, -2.6), (-4.6, -2.6)], 1.0), (0, 68.6, 16.6), 4.2, m['iron'], bevel=1.1)
    for s in (-1, 1):
        slab(rounded([(-0.5, -1.6), (0.5, -1.6), (0.5, 1.6), (-0.5, 1.6)], 0.4), (s * 1.6, 68.2, 18.8), 0.5, m['hot'], bevel=0.1, turn=s * 14)
    ball((0, 71.6, 18.8), 0.8, m['brass'], (1, 1, 0.7), seg=16)


def crown(m):
    """Hair of fire: ember horns that grow out of black shards. A hothead, seen from the other side of the hall."""
    for i, (a, h, r) in enumerate(((-62, 10, 2.9), (-40, 14.5, 3.4), (-18, 18, 3.9), (5, 21, 4.2), (27, 17.5, 3.8), (48, 13, 3.3), (68, 9, 2.7))):
        t = math.radians(a)
        x, y = math.sin(t) * 15.6, 74 + math.cos(t) * 9.4
        lean = (math.sin(t) * 0.95 + 0.1, 1.0, 0)
        u = Vector(lean).normalized()
        spike((x, y, -2 - i % 2), lean, r * 1.25, h * 0.62, m['dark'], sides=5, spin=i, shoulder=0.72)
        # a curled lick of fire glass out of each shard
        n = 9
        pts = []
        for k in range(n):
            q = k / (n - 1)
            bend = math.sin(q * 2.2) * h * 0.14 * (1 if a >= 0 else -1)
            pts.append((x + u.x * h * (0.25 + q * 0.95) + bend, y + u.y * h * (0.25 + q * 0.95), -1 - i % 2))
        pipe(pts, r * 0.98, m['crystal'], [0.8, 1.0, 1.02, 0.94, 0.8, 0.62, 0.43, 0.24, 0.03])
        pipe([(px + 0.2, py - h * 0.06, r * 0.75) for px, py, _ in pts], r * 0.5, m['tip'], [0.6, 0.95, 1, 0.9, 0.7, 0.5, 0.3, 0.12, 0.02])
    halo(0, 90, 17, EMBER, 0.2)


VENT = (0, 84.6)


def vent(m, lit=False):
    x, y = VENT
    d = 13.5
    turned((x, y, d), [(4.7, -2), (4.7, 1.2), (4.0, 2.0), (3.4, 2.0), (3.2, 1.0), (0.01, 0.9)], m['brass'], (0, 0.3, 1), seg=40)
    for i in (-1, 0, 1):
        slab(rounded([(-2.5 + abs(i) * 0.5, -0.5), (2.5 - abs(i) * 0.5, -0.5), (2.5 - abs(i) * 0.5, 0.5), (-2.5 + abs(i) * 0.5, 0.5)], 0.45),
             (x, y + i * 1.75 + 0.3, d + 1.9), 0.5, m['hot' if lit else 'deep'], bevel=0.1, pitch=-16)
    for i in range(6):
        a = math.tau * (i + 0.5) / 6
        ball((x + 4.0 * math.cos(a), y + 3.9 * math.sin(a), d + 2.1), 0.55, m['bright'], seg=12)
    if lit:  # white-hot and tall: the only thing on him that is nearly white
        for dx, r, h, mat in ((-2.2, 2.0, 9, 'ember'), (2.3, 1.9, 8, 'ember'), (0, 3.0, 14, 'ember'), (0.2, 1.9, 10.5, 'hot')):
            flame((x + dx, y - 0.5, d + (6 if mat == 'hot' else 4)), r, h, m[mat], sway=0.6 if dx < 1 else -0.7)
        flame((x + 0.2, y, d + 8), 1.1, 7, T.glow('#FFF6D8', 2.2), sway=0.5)
        halo(x, y + 4, 9, SEAM, 0.8)


def pupils(m):
    for s in (-1, 1):
        at = (s * EYE[0], EYE[1])
        g = R.face(*at, 13.4)
        big = EYE[2] * R.U
        for half, k, mat in ((0.62, 1.01, T.paint('#5A1E06', 0.15, 1.0)), (0.53, 1.02, T.glow('#FFA51E', 0.75)), (0.3, 1.035, m['deep'])):
            T._disc(big * k, half, mat).matrix_world = g
        o = T._disc(big * 1.028, 0.28, T.glow('#FFD774', 0.9))
        o.matrix_world = g @ Matrix.Rotation(0.27, 4, 'X')
        for x, y, r in ((-1.35, 1.7, 0.95), (1.4, -1.3, 0.42)):
            ball((at[0] + x, at[1] + y, 19.1), r, T.glow('#FFFFFF', 1.7), seg=16)


def lids(m, mood):
    """Only what lies over the ball. cut = where the upper lid ends, in radii over the middle."""
    r = EYE[2] * R.U
    cut, slant, by, bt = {'open': (0.56, 0.12, 7.2, 9), 'half': (0.14, 0.05, 5.4, 4), 'angry': (0.3, 0.42, 5.2, 24), 'hurt': (None, 0, 6.4, -20),
                          'dizzy': (0.7, -0.3, 8.0, -16), 'shut': (None, 0, 7.4, -12)}[mood]
    line = T.line_mat()
    for s in (-1, 1):
        g = R.face(s * EYE[0], EYE[1], 13.4)

        def on(x, y, k=1.12):
            return Vector((x * r, y * r, math.sqrt(max(0.05, 1 - x * x - y * y)) * r)) * k

        def draw(pts, w, k=1.12, radii=None):
            o = T.tube([on(x, y, k) for x, y in pts], w * r, line, radii)
            o.matrix_world = g

        if mood == 'dizzy':
            T.sphere((0, 0, 0), r * 1.02, m['white']).matrix_world = g
            draw([(math.cos(s * (t * 2.3 * math.tau + 0.6)) * 0.7 * t, math.sin(s * (t * 2.3 * math.tau + 0.6)) * 0.7 * t)
                  for t in (i / 60 for i in range(61))], 0.085, 1.04, [0.8 + 0.4 * i / 60 for i in range(61)])
        if cut is None:
            T.sphere((0, 0, 0), r * 1.1, m['lid']).matrix_world = g
            if mood == 'hurt':  # squeezed shut: the crease climbs to the nose, a tear of slag at the corner
                draw([(-s * 0.72, 0.3), (-s * 0.2, 0.02), (s * 0.35, -0.16), (s * 0.78, -0.2)], 0.17, 1.14, [0.7, 1.1, 1.1, 0.6])
                draw([(-s * 0.62, -0.18), (-s * 0.1, -0.3), (s * 0.4, -0.42)], 0.07, 1.14, [0.5, 1, 0.4])
                ball((s * (EYE[0] + 5.0), EYE[1] - 3.2, 18), 1.3, m['hot'], (0.8, 1.3, 0.7))
            else:  # laughing: two arches
                draw([(-0.74, -0.24), (-0.42, 0.12), (0, 0.27), (0.42, 0.12), (0.74, -0.24)], 0.17, 1.14, [0.6, 1.1, 1.2, 1.1, 0.6])
        else:
            lean = -s * slant * 1.0
            T._dome(r * 1.1, m['lid'], keep_above=cut, slant=lean).matrix_world = g
            no, along = Vector((math.sin(lean), math.cos(lean))), Vector((math.cos(lean), -math.sin(lean)))
            half = math.sqrt(max(0.02, 1 - cut * cut))
            q = [no * cut + along * half * 0.97 * (i / 10 - 1) for i in range(21)]
            o = T.tube([Vector((v.x * r, v.y * r, math.sqrt(max(0, 1 - v.length_squared)) * r)) * 1.1 for v in q], r * 0.07, line)
            o.matrix_world = g
            T._dome(r * 1.08, m['lid'], keep_below={'half': -0.5, 'angry': -0.55}.get(mood, -0.74), slant=-lean * 0.4).matrix_world = g
        # the brow: a bar of iron-hard rock with a glowing chip
        stone(612, (s * (EYE[0] + 0.6), EYE[1] + by, 18.4), (7.2, 2.5, 3.0), m['dark'], n=26, square=0.6, bevel=0.8, turn=s * bt, taper=0.1)


MOUTH = (0, 59.4)


def tooth(x, y, w, h, m, d, down=True, mat='bright'):
    s = -1 if down else 1
    slab(rounded([(-w / 2, 0), (-w * 0.42, s * h), (w * 0.42, s * h), (w / 2, 0)], 0.55, 3), (x, y, d), 1.8, m[mat], bevel=0.35)


def mouth(m, mood):
    x, y = MOUTH
    d = 19.6
    if mood == 'shut':  # a grille of clenched teeth, turned down at the ends, fire between them
        n, w, h = 14, 10.6, 2.5
        curl = lambda t: -1.6 * t * t
        xs = [-1 + 2 * i / n for i in range(n + 1)]
        full = lambda t: math.sqrt(max(0.0, 1 - abs(t) ** 6))
        out = [(t * w, h * full(t) + curl(t)) for t in xs] + [(t * w, -h * full(t) + curl(t)) for t in reversed(xs[1:-1])]
        slab(out, (x, y, d), 1.6, m['ember'], bevel=0.1)
        for i in range(5):
            t = -0.72 + 0.36 * i
            slab(rounded([(-1.55, -2.3), (1.55, -2.3), (1.55, 2.3), (-1.55, 2.3)], 0.6), (x + t * w, y + curl(t), d + 1.2), 1.6, m['bright'], bevel=0.45,
                 turn=-t * 14)
        pipe([(x + a, y + b, d + 1) for a, b in out], 1.05, m['black'], cyclic=True)
        return
    w, up, low = {'talk': (8.2, 2.6, 3.4), 'roar': (11.2, 4.6, 6.8), 'o': (4.0, 3.7, 3.7)}[mood]
    if mood == 'o':
        # the whole jaw blown up like a bellows, glowing at its cheeks
        ball((x, y + 0.4, d - 9.5), 10.6, m['glare'], (1.78, 0.96, 1.0))
        for s in (-1, 1):
            rivets([(x + s * 12, y + 5.4, d - 3.2), (x + s * 14, y + 0.4, d - 2.6), (x + s * 12, y - 4.6, d - 3.2)], 0.9, m['brass'])
        turned((x, y, d + 0.4), [(5.2, 0), (5.0, 2.5), (4.2, 4), (3.1, 4), (2.8, 2.4), (0.01, 2.2)], m['black'])
        slab(T.ngon(24, 2.7), (x, y, d + 2.9), 0.4, m['hot'], bevel=0)
        halo(x, y, 6, SEAM, 0.5)
        return
    side = 0.45 if mood == 'roar' else 0.1
    rim = rounded([(-w, side * up), (-w * 0.55, up), (w * 0.55, up), (w, side * up), (w * 0.72, -low), (-w * 0.72, -low)], 3.0, 5)
    slab(rim, (x, y, d), 1.2, m['deep'], bevel=0)
    # the throat is a furnace: dark at the lips, fire below
    k = 0.8
    slab([(a * k, min(b * k, low * 0.1) - low * 0.12) for a, b in rim], (x, y, d + 0.7), 0.3, m['lava'], bevel=0)
    flames = 5 if mood == 'roar' else 3
    for i in range(flames):
        t = -1 + 2 * i / (flames - 1)
        flame((x + t * w * 0.5, y - low * 0.78, d + 1.0), 1.5, low * (0.95 - 0.35 * abs(t)), m['hot' if i % 2 else 'ember'], sway=t)
    pipe([(x + a, y + b, d + 0.9) for a, b in rim], 1.2, m['black'], cyclic=True)
    for i in range(4):
        t = -0.6 + 0.4 * i
        tooth(x + t * w, y + up - 0.5, w * 0.34, up * (0.62 if mood == 'roar' else 0.72), m, d + 1.7, True)
    if mood == 'roar':
        for t in (-0.52, 0.52):
            tooth(x + t * w, y - low + 0.6, w * 0.32, 3.6, m, d + 1.7, False)
        halo(x, y - 2, 10, EMBER, 0.6)


# ---------------------------------------------------------------- arms, hanging straight down

def upper(m, s):
    (x, y), (ex, ey) = SHOULDER, ELBOW
    x, ex = x * s, ex * s
    stone(645, (x, y, 4), (8.0, 7.6, 7.0), m['rock'], n=34, square=0.85, bevel=1.0)
    ball((ex, ey, 6), 6.2, m['lava'])
    mid = ((x + ex) / 2, (y + ey) / 2, 5)
    turn = math.degrees(math.atan2(ex - x, y - ey))
    stone(642 + s, mid, (7.6, 9.4, 8.4), m['vein' if s > 0 else 'rock'], n=44, square=0.72, bevel=1.4, turn=turn)
    ax = Vector((ex - x, ey - y, 0)).normalized()
    c = Vector(mid) + ax * 2.4
    ring(tuple(c), 8.0, 1.5, m['iron'], tuple(ax))
    n = Vector((-ax.y, ax.x, 0)) * s
    rivets([tuple(c + n * 9.2 * math.sin(a) + Vector((0, 0, 9.4 * math.cos(a)))) for a in (-0.75, 0, 0.75)], 0.9, m['brass'])


def lower(m, s):
    """A gauntlet that widens to the fist: the arm of somebody who carries anvils."""
    (x, y), (wx, wy) = ELBOW, WRIST
    x, wx = x * s, wx * s
    stone(646, (x, y, 7), (7.0, 6.6, 6.4), m['vein'], n=34, square=0.85, bevel=1.0)
    ball((wx, wy, 10), 6.6, m['lava'])
    ax = Vector((wx - x, wy - y, 0)).normalized()
    top = Vector((x, y, 9)) + ax * 2.5
    turned(tuple(top), [(5.8, 0), (7.4, 0.8), (8.6, 7), (9.6, 13.2), (8.8, 14.2), (7, 14.2)], m['black'], tuple(ax), seg=9)
    for h, r, t in ((1.6, 7.8, 1.3), (12.6, 9.7, 1.6)):
        ring(tuple(top + ax * h), r, t, m['iron'], tuple(ax))
    n = Vector((-ax.y, ax.x, 0)) * s
    rivets([tuple(top + ax * 12.6 + n * 10.6 * math.sin(a) + Vector((0, 0, 11.2 * math.cos(a)))) for a in (-0.9, -0.3, 0.3, 0.9)], 1.0, m['brass'])
    # a window of fire in the gauntlet
    c = top + ax * 6.8
    slab(rounded([(-2.3, -3.4), (2.3, -3.4), (2.3, 3.4), (-2.3, 3.4)], 1.4), (c.x, c.y, c.z + 7.9), 1.6, m['brass'], bevel=0.5,
         turn=math.degrees(math.atan2(wx - x, y - wy)))
    slab(rounded([(-1.35, -2.5), (1.35, -2.5), (1.35, 2.5), (-1.35, 2.5)], 1.0), (c.x, c.y, c.z + 8.9), 0.5, m['hot'], bevel=0.1,
         turn=math.degrees(math.atan2(wx - x, y - wy)))


def fist(m, s):
    """An anvil of a fist, the back of the hand to the player: worn bright knuckles at its lower edge."""
    x, y = WRIST[0] * s, WRIST[1] - 10.4
    stone(647, (WRIST[0] * s, WRIST[1], 10), (6.6, 6.2, 6.2), m['rock'], n=34, square=0.85, bevel=1.0)
    stone(671, (x, y + 0.6, 11), (12.8, 9.4, 10), m['vein'], n=52, square=0.6, bevel=1.7, jitter=0.05, taper=-0.06)
    for i in range(4):
        fx = x + (i - 1.5) * 6.1
        stone(680 + i, (fx, y - 7.2, 14.5), (3.05, 5.0, 7), m['rock'], n=26, square=0.68, bevel=0.9)
        stone(690 + i, (fx, y - 5.0, 21.4), (2.7, 2.9, 2.2), m['bright'], n=26, square=0.66, bevel=0.7)
    stone(676, (x - s * 11.4, y - 1.8, 16), (3.5, 7.2, 5), m['rock'], n=26, square=0.7, bevel=1.0, turn=-s * 16)
    cable([(x - 9.4, y + 2.0, 20.6), (x - 5, y + 3.0, 21.8), (x, y + 3.4, 22), (x + 5, y + 3.0, 21.8), (x + 9.4, y + 2.0, 20.6)], 1.25, m['iron'])
    rivets([(x + a, y + 3.2 - 0.008 * a * a, 22.9) for a in (-6, 0, 6)], 0.9, m['brass'])


def hand(m, s):
    """Open and flat, fingers spread: a laugh, a stop, a push."""
    x, y = WRIST[0] * s, WRIST[1] - 8.6
    stone(647, (WRIST[0] * s, WRIST[1], 10), (6.6, 6.2, 6.2), m['rock'], n=34, square=0.85, bevel=1.0)
    stone(672, (x, y + 0.6, 11), (9.4, 7.8, 6.4), m['rock'], n=46, square=0.64, bevel=1.4, jitter=0.05)
    slab(rounded([(-5.6, -4), (5.6, -4), (6.4, 3.6), (-6.4, 3.6)], 2), (x, y + 0.8, 16.6), 1.6, m['iron'], bevel=0.6)
    rivets([(x + a, y + b, 17.7) for a in (-4, 4) for b in (-2, 3)], 0.8, m['brass'])
    for i in range(4):
        a = math.radians(-24 + 16 * i)
        q = Vector((x + (i - 1.5) * 4.7, y - 6.4, 11))
        u = Vector((math.sin(a), -math.cos(a), 0))
        for j, (h, r) in enumerate(((3.0, 2.7), (7.8, 2.35))):
            c = q + u * h
            stone(684 + i * 3 + j, tuple(c), (r, 3.1, r * 1.3), m['rock' if j == 0 else 'dark'], n=22, square=0.72, bevel=0.7, turn=math.degrees(a))
        stone(698 + i, tuple(q + u * 5.4 + Vector((0, 0, 2.6))), (1.7, 1.4, 1.4), m['bright'], n=18, bevel=0.4)
    a = math.radians(-s * 62)
    u = Vector((math.sin(a), -math.cos(a), 0))
    c = Vector((x - s * 8, y - 0.6, 12)) + u * 3.6
    stone(677, tuple(c), (2.8, 5.0, 3.4), m['rock'], n=24, square=0.72, bevel=0.8, turn=math.degrees(a))


def blow(m):
    """The fist straight at the player."""
    x, y = 0, 45
    turned((x, y - 2, -16), [(18, 0), (20, 3), (21.2, 9), (20, 12), (16, 12)], m['black'], seg=12)
    ring((x, y - 2, -6), 20.8, 2.6, m['iron'])
    rivets([(x + 21 * math.cos(a), y - 2 + 21 * math.sin(a), -3.4) for a in [math.tau * i / 12 for i in range(12)]], 1.5, m['brass'])
    stone(720, (x, y + 1, 0), (25, 20, 13), m['vein'], n=70, square=0.55, bevel=2.2, jitter=0.04)
    for i in range(4):
        fx = x + (i - 1.5) * 12
        dy = (0, 1.6, 1.2, -0.8)[i]
        stone(724 + i, (fx, y + 9.6 + dy, 13), (5.7, 7.2, 8), m['rock'], n=38, square=0.62, bevel=1.4)
        stone(730 + i, (fx, y + 10.4 + dy, 20.6), (4.9, 5.0, 3.2), m['bright'], n=36, square=0.66, bevel=1.1)
        stone(736 + i, (fx, y - 4.4 + dy * 0.5, 14.5), (5.4, 6.4, 7), m['rock'], n=34, square=0.64, bevel=1.3)
    stone(742, (x + 3.5, y - 13.6, 16), (14.5, 5.4, 7.5), m['rock'], n=40, square=0.64, bevel=1.4, turn=5)
    stone(743, (x - 9.5, y - 13.0, 21.5), (4.6, 3.8, 3.2), m['bright'], n=30, square=0.7, bevel=0.9, turn=5)
    halo(x, y, 26, EMBER, 0.2)


# ---------------------------------------------------------------- targets, loose bits, the break

def core(m, state):
    """A gold crystal in a brass claw: what the player may hit. Gold belongs to it alone."""
    x, y = 0, 45
    turned((x, y, 0), [(8.4, 0), (8.6, 2), (7.6, 3.4), (6.4, 3.2), (6.0, 1.8), (0.01, 1.6)], m['brass'])
    for i in range(6):
        a = math.tau * (i + 0.5) / 6
        ball((x + 7.6 * math.cos(a), y + 7.6 * math.sin(a), 3.2), 1.0, m['bright'], seg=16)
    gold, pale = T.gem('#FFB81E', 0.2), T.gem('#FFE27A', 0.7)
    if state == 'open':
        slab(T.ngon(24, 5.9), (x, y, 2.4), 0.4, T.glow('#FFE9A0', 1.6), bevel=0)
        for i in range(6):
            a = math.tau * i / 6
            spike((x + 4.6 * math.cos(a), y + 4.6 * math.sin(a), 2), (math.cos(a), math.sin(a), 0.7), 1.5, 5, gold if i % 2 else pale, spin=i)
        halo(x, y, 9, '#FFE27A', 0.8)
        return
    o = R.stand(_cut_gem(6.3, 4.4, gold), x, y, 3)
    if state == 'cracked':
        for pts in (((-4.5, 3), (-1.8, 1.4), (-0.6, 2.2), (0.8, -0.4), (3.2, -1), (4.6, -3.4)), ((0.8, -0.4), (-0.4, -2.4), (0.3, -4.6)), ((-0.6, 2.2), (0.6, 4.8))):
            pipe([(x + a, y + b, 7.7 - 0.05 * (a * a + b * b)) for a, b in pts], 0.55, m['deep'], None)
            pipe([(x + a, y + b, 8.2 - 0.05 * (a * a + b * b)) for a, b in pts], 0.24, T.glow('#FFFBE8', 2.4), None)
    halo(x, y, 9, SEAM, 0.35)
    return o


def _cut_gem(r, h, mat, n=8):
    import bmesh
    bm = bmesh.new()
    ring_ = lambda rr, z, off: [bm.verts.new((math.cos(math.tau * (i + off) / n) * rr * R.U, math.sin(math.tau * (i + off) / n) * rr * R.U, z * R.U)) for i in range(n)]
    a, b, c = ring_(r, 0, 0), ring_(r * 0.84, h * 0.62, 0.5), ring_(r * 0.5, h, 0)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], a[j], b[i]))
        bm.faces.new((a[j], b[j], b[i]))
        bm.faces.new((b[i], c[j], c[i]))
        bm.faces.new((b[i], b[j], c[j]))
    bm.faces.new(c)
    return B.add(bm, mat)


def smoke(m, s):
    x, y = s * 24, 82
    for i, (dx, dy, r) in enumerate(((0, 2, 3.2), (s * 1.8, 5.6, 4.2), (s * 0.4, 9.6, 3.4), (s * 2.6, 12.6, 2.3), (s * 1.2, 15.2, 1.3))):
        for k in range(5):
            a = k * 1.26 + i
            ball((x + dx + math.cos(a) * r * 0.55, y + dy + math.sin(a) * r * 0.45, -6 + k * 0.4), r * 0.68, m['smoke'], seg=20)


def shovel(m):
    x, y = 22.5, 19
    for i in range(3):
        ring((x, y - 1.6 - i * 2.4, 22), 1.5, 0.5, m['bright'], (1, 0, 0.35) if i % 2 else (0.35, 0, 1))
    top = y - 8
    pipe([(x, top, 22), (x, top - 4, 22)], 0.95, B.cut('ash', '#9C5A2A', '#D8924A', '#5C2F17', rough=0.4, coat=0.5, worn=0.5))
    ring((x, top + 0.2, 22), 1.7, 0.6, m['brass'])
    blade = rounded([(-3.4, 0), (3.4, 0), (3.6, -3.6), (2.2, -6), (-2.2, -6), (-3.6, -3.6)], 1.1)
    slab(blade, (x, top - 3.4, 22), 1.0, m['iron'], bevel=0.4)


def coal(m):
    stone(760, (0, 45, 0), (6.5, 5.6, 6), m['vein'], n=26, square=0.8, bevel=0.8)
    for i in range(5):
        a = math.tau * i / 5 + 0.4
        flame((math.cos(a) * 5, 46 + math.sin(a) * 3.4, -3 + 6 * (math.sin(a) < 0)), 1.6, 6.5, m['ember' if i % 2 else 'hot'], sway=math.cos(a))
    halo(0, 46, 9, EMBER, 0.5)


def heart(m):
    """The crystal of the place, for the moment the belly stands open."""
    for i, (x, h, r, lean) in enumerate(((-6.5, 15, 3.6, -0.42), (6.8, 14, 3.4, 0.45), (-3.2, 20, 4.2, -0.18), (3.6, 19, 4.0, 0.2), (0, 25, 5.4, 0.0))):
        spike((x, 34, i * 1.2), (lean, 1, 0.12), r, h, T.gem('#F5661A' if i < 4 else '#FF9A2A', 0.22), spin=0.3 + i * 0.2)
    for i in range(7):
        stone(770 + i, (-9 + 3 * i, 33.4, 3 + i % 2), (2.4, 2.0, 2.4), m['dark'], n=16, bevel=0.4)
    halo(0, 46, 13, SEAM, 0.4)


def spark(m):
    ball((0, 45, 0), 0.9, T.glow('#FF9A2A', 1.2), (1, 1.7, 1))
    halo(0, 45, 2, SEAM, 0.8)


# ---------------------------------------------------------------- everything, by name

SAME = {'loose2': dict(of='loose1', at=(24, 82), parent='chimneyR', z=9)}
CRACKS = {'plate%d' % i: 'crack%d' % i for i in range(1, 7)}

SLOTS = {'eyes': 'eyesOpen', 'mouth': 'mouthShut', 'vent': 'ventOff', 'handL': 'fistL', 'handR': 'fistR'}


def build():
    R.begin(bounce='#A8420F', key=1.0, rim=0.55)
    m = stuff()
    with part('legs', (0, 0), None, 18):
        legs(m)
    with part('body', (0, 16), None, 20):
        body(m)
    with part('door', (DOOR[0] - 12.6, DOOR[1]), 'body', 24):
        door(m)
    for n, shape, s in ((1, CHEST, -1), (2, CHEST, 1), (5, FLANK, -1), (6, FLANK, 1)):
        with part('plate%d' % n, (s * (13 if n < 3 else 19.5), 52 if n < 3 else 29), 'body', 26 if n > 2 else 27):
            plate(m, n, shape, s, n)
    for n, s in ((3, -1), (4, 1)):
        with part('plate%d' % n, (s * SHOULDER[0], SHOULDER[1]), 'body', 44):
            pauldron(m, s, 640 + n)
    for name, s in (('chimneyL', -1), ('chimneyR', 1)):
        with part(name, (s * 20.5, 63), 'body', 10):
            chimney(m, s)
    with part('head', HEAD, 'body', 50):
        head(m)
    with part('crown', (0, 80), 'head', 48):
        crown(m)
    with part('pupils', (0, EYE[1]), 'head', 52, line=0):
        pupils(m)
    for i, mood in enumerate(('open', 'half', 'angry', 'hurt', 'dizzy', 'shut')):
        with part('eyes' + mood.capitalize(), (0, EYE[1]), 'head', 53, cell='eyes', line=2):
            lids(m, mood)
    for mood in ('shut', 'talk', 'roar', 'o'):
        with part('mouth' + mood.capitalize(), MOUTH, 'head', 54, cell='mouth', line=2):
            mouth(m, mood)
    with part('ventOff', VENT, 'head', 55, cell='vent', line=3):
        vent(m)
    with part('ventOn', VENT, 'head', 55, cell='vent', line=2):
        vent(m, True)
    for side, s in (('L', -1), ('R', 1)):
        with part('armUp' + side, (s * SHOULDER[0], SHOULDER[1]), 'body', 40, soft=True):
            upper(m, s)
        with part('armLow' + side, (s * ELBOW[0], ELBOW[1]), 'armUp' + side, 62, soft=True):
            lower(m, s)
        with part('fist' + side, (s * WRIST[0], WRIST[1]), 'armLow' + side, 60, cell='hand' + side, soft=True):
            fist(m, s)
        with part('hand' + side, (s * WRIST[0], WRIST[1]), 'armLow' + side, 60, cell='hand' + side, soft=True):
            hand(m, s)
    with part('blow', (0, 45), None, 90, soft=True):
        blow(m)
    for state in ('Whole', 'Cracked', 'Open'):
        with part('core' + state, (0, 45), None, 95, cell='core', line=3):
            core(m, state.lower())
    with part('loose1', (-24, 82), 'chimneyL', 9, line=2):
        smoke(m, -1)
    # the right cloud is the left one's picture: see pack(same=...)
    with part('loose3', (22.5, 19), 'body', 30):
        shovel(m)
    with part('coal', (0, 45), None, 92, cell='prop', soft=True):
        coal(m)
    with part('heart', (0, 45), None, 92, cell='prop'):
        heart(m)
    with part('spark', (0, 45), None, 92, cell='prop', line=0):
        spark(m)


# ---------------------------------------------------------------- the arena: a forge cave, calm in the middle

def pillar(x, d, y0, y1, r, mat, spin=0.0, sides=6):
    """A basalt column from y0 to y1."""
    T.prism(P(x, y0, d), T.UP, r * R.U, (y1 - y0) * R.U, mat, sides=sides, taper=0.96, bevel=0.6 * R.U, spin=spin)


def chain(m, x, d, top, low, r=1.7):
    n = int((top - low) / (r * 2.5))
    for i in range(n):
        ring((x, top - i * r * 2.5, d), r, r * 0.34, m['black'], (1, 0, 0.35) if i % 2 else (0.35, 0, 1))
    return top - n * r * 2.5


def fall(m, x, d, top, low, w):
    """A thread of lava down the wall."""
    pts = [(x + math.sin(i * 0.9) * w * 0.35, top - (top - low) * i / 10, d) for i in range(11)]
    pipe(pts, w, m['lava'], [0.8 + 0.3 * math.sin(i * 1.7) for i in range(11)])


def glow_layer():
    """Phase 2: the lava has risen and lights the hall from below. Light only, laid over back and mid; small, because it is soft."""
    import numpy as np
    from PIL import Image
    w, h = 384, 672
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = (xx / w - 0.5) * 100, (1 - yy / h) * 175
    pool = np.exp(-np.maximum(0, y - 14) / 20) * 0.62
    walls = sum(np.exp(-((x - s * 47) ** 2 / 260 + (y - 62) ** 2 / 2600)) for s in (-1, 1)) * 0.5
    a = np.clip(1 - (1 - pool) * (1 - walls), 0, 0.8) * 0.72
    a *= 1 - 0.55 * np.exp(-(x ** 2 / 500 + (y - 80) ** 2 / 1500))  # the middle stays his
    rgb = np.stack([np.full_like(a, 245), 92 + 60 * a, 20 + 24 * a], axis=2)
    path = os.path.join(R.SHEETS, 'magma_glow.webp')
    Image.fromarray(np.dstack([rgb, a * 255]).round().astype(np.uint8), 'RGBA').save(path, 'WEBP', quality=80, method=6)
    print(path, os.path.getsize(path))


def arena(name, k):
    if name == 'glow':
        return glow_layer()
    R.begin(bounce='#6E2A0C', key=0.55, rim=0.35)
    m = stuff()
    cool = dict(rough=0.6, coat=0.1, mottle=0.5, scale=0.9, worn=0.5)
    m['wall'] = B.cut('wall', '#2C383F', '#55676F', '#161D22', **cool)
    m['col'] = B.cut('col', '#35424A', '#6F8690', '#1A2227', **cool)
    m['near'] = B.cut('near', '#2B2524', '#7E6456', '#120D0C', **cool)
    m['pave'] = B.cut('pave', '#3A4146', '#8F9AA0', '#1C2125', **cool)
    rnd = random.Random({'back': 5, 'mid': 6, 'front': 9}[name])
    if name == 'back':
        # columns stand and hang along the sides; the middle stays an even dark wall
        for i in range(27):
            x = -54 + i * 4.2
            a = abs(x) / 54
            pillar(x, -40 + 16 * a + rnd.uniform(-2, 2), 0, 38 + 42 * a ** 2 + rnd.uniform(-5, 5), 3.0, m['wall'], rnd.uniform(0, 1))
            pillar(x + 2, -40 + 16 * a + rnd.uniform(-2, 2), 146 - 44 * a ** 2 + rnd.uniform(-7, 7), 190, 3.0, m['wall'], rnd.uniform(0, 1))
        # the old furnace arch he came out of
        for i in range(15):
            t = math.radians(-12 + 204 * i / 14)
            stone(300 + i, (math.cos(t) * 33, 88 + math.sin(t) * 40, -46), (5.0, 4.4, 5), m['col'], n=24, square=0.62, bevel=0.8,
                  turn=math.degrees(t) + 90)
        for s in (-1, 1):
            for i in range(5):
                stone(330 + i + 9 * s, (s * 33.5, 79 - i * 9.4, -46), (5.2, 4.5, 5), m['col'], n=24, square=0.62, bevel=0.8)
            fall(m, s * 45, -47, 185, 20, 2.0)
            fall(m, s * 40.6, -48, 185, 20, 0.7)
            B.lamp(P(s * 40, 70, -4), (1, 0.4, 0.1), 16, 0.4)
            B.lamp(P(s * 40, 115, -4), (1, 0.4, 0.1), 9, 0.4)
            halo(s * 45, 96, 34, EMBER, 0.4)
            halo(s * 45, 60, 26, EMBER, 0.3)
        for x, low in ((-24, 142), (21, 132), (29, 150)):
            y = chain(m, x, -20, 180, low)
            ring((x, y - 2.4, -20), 2.6, 0.8, m['black'], a0=-2.4, a1=2.2)
        R.layer('magma', 'back', k, soft=1.6, budget=52_000, room=('#12181C', '#1E262C', '#2A2220'))
    elif name == 'mid':
        # the round forge floor he stands on, lava below its rim; an anvil and the coal heap at the sides
        up = Vector((0, 0, 1))
        c = P(0, R.FLOOR - 3, -8)
        T.lathe(c - up * 9 * R.U, up, [(r * R.U, h * R.U) for r, h in ((60, 0), (62, 6), (62, 8.2), (60.5, 9))], m['pave'], 96)
        T.torus(c - up * 0.6 * R.U, up, 61.5 * R.U, 1.3 * R.U, m['iron'])
        T.lathe(c + up * 0.05 * R.U, up, [(39 * R.U, 0), (39 * R.U, 0.4 * R.U)], m['iron'], 96)
        T.lathe(c + up * 0.1 * R.U, up, [(36.5 * R.U, 0), (36.5 * R.U, 0.6 * R.U)], m['pave'], 96)
        for i in range(24):
            a = math.tau * i / 24
            p = c + Vector((math.cos(a) * 49, math.sin(a) * 49, 0.2)) * R.U
            B.orb(p, 1.1 * R.U, m['brass'], (1, 1, 0.6))
        for s in (-1, 1):
            for i, (x, y, r, d) in enumerate(((49, 78, 5.4, -4), (41.5, 61, 4.6, 4), (50, 56, 5.2, 12), (38, 49, 3.6, 10), (45, 46, 4.4, 18))):
                pillar(s * x, d, 24, y + rnd.uniform(-3, 3), r, m['col'], rnd.uniform(0, 1))
            B.lamp(P(s * 40, 28, 30), (1, 0.42, 0.1), 7, 0.3)
        # a pool of slow lava round the floor, banked down so that the signs stay the brightest things
        slow = B.fire('slow', 0.5, cold=True)
        T.lathe(P(0, 15, 0), up, [(130 * R.U, 0), (130 * R.U, 0.2 * R.U)], slow, 96)
        halo(-40, 16, 26, EMBER, 0.4)
        halo(40, 16, 26, EMBER, 0.4)
        R.layer('magma', 'mid', k, budget=54_000, stand_on=True)
    else:
        # near rocks in the two lower corners and coals between them; the thumb works in the middle
        for s in (-1, 1):
            for i, (x, y, r) in enumerate(((50, 8, 13), (38, 3, 9), (52, 24, 8), (29, -1, 6), (44, 16, 5))):
                stone(400 + i + 20 * (s > 0), (s * x, y, 10 + i), (r, r * 0.9, r * 0.9), m['near'], n=34, square=0.8, bevel=1.2)
            for i in range(5):
                stone(440 + i, (s * (24 + i * 6), 2.4 + rnd.uniform(-1, 5), 24), (2.2, 1.9, 2.2), m['vein'], n=20, bevel=0.4)
            B.lamp(P(s * 30, 2, 34), (1, 0.42, 0.1), 6, 0.3)
            chain(m, s * 47, 20, 180, 128, 2.6)
        for i in range(16):
            x = -48 + 6.4 * i
            stone(470 + i, (x, -2.6 + rnd.uniform(-1, 1), 20), (4.6, 3.4, 4), m['near' if i % 3 else 'vein'], n=22, bevel=0.6)
        halo(-34, 3, 14, EMBER, 0.3)
        halo(34, 3, 14, EMBER, 0.3)
        R.layer('magma', 'front', k, budget=52_000)


# ---------------------------------------------------------------- the trophy: his bust in his own colours, 192 px

def seat(tier, bust, box, foot, wide, draft=False):
    """Put a bust on the brass and green stand of the shelf and save it. box = where the bust goes in the frame,
    foot = the picture's row under the stand, wide = how wide the stand comes out: both as on the neighbours on the shelf."""
    T._fit(bust, box)
    T._glows.clear()
    T.plinth(0.76, 0.93)
    for o, _ in R.begin.twin:
        o.data.energy = 0
    scene = bpy.context.scene
    scene.camera.location = P(0, 50, 0) + T.TOWARD * 10
    scene.camera.data.ortho_scale = T.V
    big = T._finish(T._shoot(288 if draft else 512, 10 if draft else 40), 'trophy')
    big = big.crop(big.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
    a = big.getchannel('A').crop((0, round(big.height * 0.9), big.width, big.height)).point(lambda v: 255 if v > 60 else 0).getbbox()
    q = min(wide / (a[2] - a[0]), 188 / big.width, (foot - 3) / big.height)
    big = big.convert('RGBa').resize((round(big.width * q), round(big.height * q)), Image.LANCZOS).convert('RGBA')  # premultiplied, or the edge goes grey
    img = Image.new('RGBA', (192, 192), (0, 0, 0, 0))
    img.paste(big, (min(max(2, round(96 - (a[0] + a[2]) / 2 * q)), 190 - big.width), foot - big.height))
    path = os.path.join(R.SHEETS, 'trophy-%d.webp' % tier)
    q = 88
    while True:
        img.save(path, 'WEBP', quality=q, method=6, alpha_quality=90)
        if os.path.getsize(path) <= 12_500 or q < 70:
            break
        q -= 2
    print(path, img.getbbox(), q, os.path.getsize(path))


def trophy(draft=False):
    """The boiler himself, as he stands in the fight: iron, fire for hair, a chimney at each ear."""
    R.begin(bounce='#A8420F', key=1.05, rim=0.6)
    m = stuff()
    before = set(bpy.context.scene.objects)
    head(m)
    crown(m)
    vent(m)
    pupils(m)
    lids(m, 'open')
    mouth(m, 'shut')
    for s in (-1, 1):
        old = set(bpy.context.scene.objects)
        chimney(m, s)
        bpy.context.view_layer.update()
        for o in set(bpy.context.scene.objects) - old:
            o.matrix_world = Matrix.Translation(P(s * 2.6, 6) - P(0, 0)) @ o.matrix_world
        for x, y, r in ((25.4, 89.6, 3.0), (28.2, 91.2, 3.4), (24.8, 92.6, 3.4), (28.6, 95.0, 3.3), (26.0, 96.2, 2.9), (29.4, 98.6, 2.0)):  # smoke, or they read as ears
            ball((s * x, y, -5), r, m['smoke'])
    turned((0, 49, 0), [(17, 0), (17, 2), (14, 5), (0.01, 5)], m['black'], (0, 1, 0))
    seat(6, [o for o in bpy.context.scene.objects if o not in before], (0.04, 0.02, 0.96, 0.785), 188, 124, draft)


if __name__ == '__main__':
    if sys.argv[1:2] == ['trophy']:
        trophy('draft' in sys.argv)
        sys.exit()
    if sys.argv[1:2] == ['arena']:
        arena(sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 1.0)
        sys.exit()
    R.main('magma', build, SLOTS, CRACKS, SAME, feet=[(-14.2, 11.5, -0.4), (14.2, 11.5, -0.4)])
