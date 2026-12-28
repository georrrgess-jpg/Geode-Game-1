"""The crystal cabinet of the Crystals page: one bay, its lamp, the metal rings and the smith's tongs.

    python art/cabinet.py [bay lamp rings tongs] [--look DIR]

Everything goes to src/assets/crystal/cabinet_<name>.webp, so it travels as the pack `crystal-cabinet`.
1 unit = 1 CSS px on a page 390 wide. A bay is 374 x 84: seven seats of 374/7, the last one a brass
porthole. shelf.css lays the crystals over it by those numbers.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from PIL import Image  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
from hammers_lib import U, V, ball, box, cyl, extrude, torus, tube, worked  # noqa: E402

W, H, SEAT = 374, 84, 374 / 7
LEDGE = 13
R = 21.5          # half an arch
SPRING = H - 9 - R - 4   # where the round part begins
LOOK = sys.argv[sys.argv.index('--look') + 1] if '--look' in sys.argv else None


def stage(w, h, tilt=7):
    scene = rig.reset(view=max(w, h) * U, tilt=tilt)
    scene.camera.location = scene.camera.location + V(0, 0, h / 2)
    scene.cycles.adaptive_threshold = 0.03
    return scene


def shoot(name, w, h, k=3, limit=90_000):
    scene = bpy.context.scene
    f = 0.5 if LOOK else 1
    scene.render.resolution_x, scene.render.resolution_y = round(w * k * f), round(h * k * f)
    scene.cycles.samples = 12 if LOOK else 32
    path = os.path.join(os.environ.get('GEAR_SCRATCH', '/tmp'), 'cabinet_%d.png' % os.getpid())
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = Image.open(path).convert('RGBA')
    os.remove(path)
    out = os.path.join(LOOK or os.path.join(rig.ASSETS, 'crystal'), f'cabinet_{name}.webp')
    q = 86
    while True:
        img.save(out, 'WEBP', quality=q, alpha_quality=92, method=6)
        if os.path.getsize(out) <= limit or q < 55:
            break
        q -= 6
    print('WROTE', out, img.size, q, os.path.getsize(out), flush=True)


def arch(cx, r, z0=LEDGE, n=22):
    pts = [(cx - r, z0)]
    pts += [(cx - r * math.cos(math.pi * i / n), SPRING + r * math.sin(math.pi * i / n)) for i in range(n + 1)]
    return pts + [(cx + r, z0)]


def brass():
    return worked('#7A440E', '#E0A038', '#FFC860', edge='#FFF0B4', metal=0.95, rough=0.24, relief='fine', strength=0.03)


def lamp_light(at, energy, size, to):
    data = bpy.data.lights.new('l', 'AREA')
    data.energy, data.color, data.size = energy, rig.linear('#FFDFA6')[:3], size * U
    o = L.link(bpy.data.objects.new('l', data))
    o.location = V(*at)
    o.rotation_euler = (V(*to) - V(*at)).to_track_quat('-Z', 'Y').to_euler()


def bay():
    stage(W, H)
    walnut = worked('#4A2210', '#9C5A2A', '#C98240', edge='#F0B468', grain='x', rough=0.32, coat=0.5, strength=0.1, scale=0.6)
    dark = worked('#3A1A0B', '#7E431E', '#A8642F', edge='#D8924A', grain='x', rough=0.36, coat=0.5, strength=0.1, scale=0.7)
    felt = L.mottled(rig.material('felt', '#12857D', rough=0.8), '#0B5C60', '#0F6E70', scale=9)
    gold = brass()
    box(W + 20, 3, H + 20, felt, at=(0, 26, H / 2), bevel=0)
    for i in range(7):
        cx = -W / 2 + SEAT * (i + 0.5)
        half = SEAT / 2 + 0.2
        if i < 6:
            face = [(cx - half, 0), (cx - half, H), (cx + half, H), (cx + half, 0)] + [(x, max(z, 0)) for x, z in reversed(arch(cx, R, 0))]
            extrude(face, 9, walnut, at=(0, 0, 0), bevel=1.1)
            tube([V(x, -4.6, z) / U for x, z in arch(cx, R + 0.6)], 1.15, gold)
            lamp_light((cx, 8, H - 13), 7, 16, (cx, 24, 20))
        else:
            box(half * 2, 9, H, walnut, at=(cx, 0, H / 2), bevel=1.1)
            cyl(18.5, 3, felt, at=(cx, -3.6, 45), rot=(90, 0, 0), bevel=0.3)
            torus(19, 2.1, gold, at=(cx, -5, 45), rot=(90, 0, 0))
            for a in (45, 135, 225, 315):
                ball(1.3, gold, at=(cx + 23.4 * math.cos(math.radians(a)), -4.8, 45 + 23.4 * math.sin(math.radians(a))), detail=3)
    # the shelf the crystals stand on, a cornice above, and a lip of brass on both
    box(W + 6, 34, 7, dark, at=(0, 4, LEDGE - 4), bevel=1.6)
    box(W + 6, 2.2, 3, gold, at=(0, -13.4, LEDGE - 4.2), bevel=0.8)
    box(W + 6, 18, 9, dark, at=(0, -3, 2), bevel=1.6)
    box(W + 6, 20, 7, dark, at=(0, -3, H - 3.4), bevel=1.8)
    box(W + 6, 2, 1.8, gold, at=(0, -13, H - 5.8), bevel=0.6)
    for s in (-1, 1):
        box(4, 13, H, dark, at=(s * (W / 2 - 1.6), -2, H / 2), bevel=1.2)
    shoot('bay', W, H)


def lamp():
    """A brass picture lamp: a long shade on a short swan neck, seen from the front."""
    w, h = 96, 36
    stage(w, h, 10)
    gold = brass()
    glass = rig.material('tube', '#FFF3C8', rough=0.4, emit='#FFE2A0', emit_strength=3.2)
    cyl(4.6, 4, gold, at=(0, 5, 25), rot=(90, 0, 0), bevel=1)
    tube([(0, 4, 25), (0, -6, 30), (0, -14, 26), (0, -15, 19)], 2.1, gold)
    cyl(6.4, 76, gold, at=(0, -14, 15), rot=(0, 90, 0), bevel=2.4)
    for s in (-1, 1):
        ball(4.6, gold, at=(s * 39, -14, 15), detail=4)
        torus(6.5, 1, gold, at=(s * 24, -14, 15), rot=(0, 90, 0))
    cyl(4.0, 66, glass, at=(0, -17.4, 10.6), rot=(0, 90, 0), bevel=1.6)
    shoot('lamp', w, h, 3, 24_000)


def rings():
    """The frame a crystal earns, laid over its own arch."""
    metals = {
        1: lambda: worked('#6A3014', '#C87838', '#F0A868', edge='#FFD8A8', metal=0.95, rough=0.26, relief='fine', strength=0.03),
        2: lambda: worked('#5A6474', '#C4D0E0', '#EEF4FF', edge='#FFFFFF', metal=0.95, rough=0.2, relief='fine', strength=0.03),
        3: lambda: worked('#9A5A08', '#FFC53F', '#FFE08A', edge='#FFF8D0', metal=0.95, rough=0.18, relief='fine', strength=0.03),
    }
    for k, make in metals.items():
        stage(SEAT, H)
        m = make()
        tube([V(x, -6, z) / U for x, z in arch(0, R + 0.8, LEDGE + 1)], 2.5, m)
        for s in (-1, 1):
            box(8, 7, 5, m, at=(s * (R + 0.8), -7, LEDGE + 2.5), bevel=1.2)
            if k > 1:
                ball(2.9, m, at=(s * (R + 0.8), -8, SPRING), detail=4)
        if k == 3:
            for s in (-1, 1):
                box(5, 4, 4, m, at=(s * 6, -8, SPRING + R + 1), rot=(0, s * 14, 0), bevel=1)
            L.set_gem(4.2, 4.2, rig.gem('g', '#E5324A', 0.3), m, at=(0, -9, SPRING + R + 1.5), sides=8)
        elif k == 2:
            ball(3.4, m, at=(0, -8, SPRING + R + 1), detail=4)
        shoot(f'ring{k}', SEAT, H, 3, 14_000)


def tongs():
    """A whole pair in black iron, with brass knobs on the grips; the jaws are open to 30 units at z = 10."""
    w, h = 64, 110
    stage(w, h, 6)
    iron = worked('#241C1C', '#5C5458', '#8C868C', edge='#E8E0DC', metal=0.85, rough=0.36, relief='hammered', strength=0.3)
    for s in (-1, 1):
        tube([(s * -15, 0, 98), (s * -13.5, 0, 88), (s * -7.5, 0, 72), (0, 0, 60), (s * 11, 0, 46), (s * 16, 0, 30), (s * 13, 0, 17), (s * 9, 0, 9)],
             2.9, iron, radii=[0.95, 1, 1.05, 1.25, 1.15, 1.05, 0.95, 0.75])
        ball(4.3, brass(), at=(s * -15.4, 0, 100.5))
        ball(2.9, iron, at=(s * 8.4, 0, 8.4), scale=(0.8, 1, 1.1))
    cyl(5.4, 9, brass(), at=(0, -1, 60), rot=(90, 0, 0), bevel=1.4)
    shoot('tongs', w, h, 3, 16_000)


if __name__ == '__main__':
    jobs = [a for a in sys.argv[1:] if a in ('bay', 'lamp', 'rings', 'tongs')] or ['bay', 'lamp', 'rings', 'tongs']
    for j in jobs:
        globals()[j]()
