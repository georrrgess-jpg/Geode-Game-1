"""The hollows the buddies chip into a waiting rock: one strip of eight per place, geode/<place>-chips.webp
(it travels in that rock's pack), and src/render/chipSpots.ts, which says where on the rock each belongs.

Every hollow is made for its spot: the place is looked for in the finished pictures (off the gem belt, off
the middle of the face, inside every variant of the rock, where the stone is calm) and the lip takes the
stone's colour from there. Run it again after geodes.py.

    python art/chips.py            # all nine places
    python art/chips.py 1 4        # some of them (the table is written for all)
"""
import math
import os
import sys

import bpy
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ART = os.path.join(ROOT, 'src', 'assets', 'geode')
OUT = os.path.join(ROOT, 'src', 'render', 'chipSpots.ts')
# the square a rock is rendered in, in radii (src/render/geodeSprites.ts)
BOX_X, BOX_TOP, BOX_W = 1.3, 1.55, 2.6
N = 640
CELL = 128
# four on the left side of the picture, four on the right: one below the belt and three above it each
ZONES = [(-1, 'low'), (-1, 'high'), (-1, 'high'), (-1, 'high'), (1, 'low'), (1, 'high'), (1, 'high'), (1, 'high')]
REACH = 0.15  # radii a hollow needs round its middle
APART = 0.3


def picture(name):
    return np.asarray(Image.open(os.path.join(ART, name + '.webp')).convert('RGBA').resize((N, N)), dtype=float) / 255


def spots(tier):
    base = picture(f'{tier}-common')
    solid = np.min([picture(f'{tier}-{k}')[..., 3] for k in ('common', 'rare', 'epic', 'golden')], axis=0) > 0.8
    belt = picture(f'{tier}-studded')[..., 3] > 0.2
    # away from the crystals a finer rock wears, and from what is not its stone (windows, shells)
    odd = sum(np.abs(picture(f'{tier}-{v}')[..., :3] - base[..., :3]).mean(-1) for v in ('rare', 'epic'))
    stone = np.median(base[solid][:, :3], axis=0)
    k = N / BOX_W
    ys, xs = np.mgrid[0:N, 0:N]
    out = []
    for side, level in ZONES:
        best = None
        for relax in (1.0, 0.8, 0.62, 0.45):
            for y in np.arange(-0.72, 0.47, 0.03):
                for x in np.arange(0.31, 0.74, 0.03) * side:
                    px, py = (x + BOX_X) * k, (y + BOX_TOP) * k
                    w = np.s_[int(py) - 40:int(py) + 41, int(px) - 40:int(px) + 41]
                    near = (xs[w] - px) ** 2 + (ys[w] - py) ** 2 < (REACH * relax * k) ** 2
                    if not solid[w][near].all() or belt[w][near].any():
                        continue
                    band = belt[:, int(px)].nonzero()[0]
                    under = len(band) and py > band.mean()
                    if under != (level == 'low') and relax > 0.5:
                        continue
                    if any(math.hypot(x - o[0], y - o[1]) < APART * max(relax, 0.8) for o in out):
                        continue
                    rough = base[w][near][:, :3].std(axis=0).mean() + 0.35 * odd[w][near].mean()
                    rough += 0.12 * np.abs(np.median(base[w][near][:, :3], axis=0) - stone).mean()
                    # (the claws of the seat stand in front of what is lowest)
                    score = rough + 0.05 * abs(abs(x) - 0.55) + 0.5 * max(0, y - 0.36)
                    if best is None or score < best[0]:
                        best = (score, x, y, np.median(base[w][near][:, :3], axis=0))
            if best:
                break
        if best is None:
            raise SystemExit(f'place {tier}: no room for a hollow at {side} {level}')
        out.append((best[1], best[2], best[3]))
    return out


def lin(c):
    c = np.clip(np.asarray(c, dtype=float), 0, 1)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def hollow(seed, colour):
    """Vertices, faces and colours of one: a few chisel cuts that meet, the broken lip round them."""
    rng = np.random.default_rng(70 + seed)
    n = 140
    g = np.linspace(-1, 1, n)
    x, y = np.meshgrid(g, g)
    cuts = 5 + seed % 3
    turn = rng.uniform(0, 6.28)
    # how far inside the hollow a point lies: the least of the distances to the cuts
    inside = np.zeros_like(x)
    wobble = 0.02 * np.sin(x * 9 + seed) + 0.02 * np.sin(y * 8 + 2 * seed)
    for i in range(cuts):
        a = turn + (i + rng.uniform(-0.28, 0.28)) / cuts * math.tau
        steep = rng.uniform(0.75, 1.25)
        d = rng.uniform(0.47, 0.66) - (x * math.cos(a) / 1.08 + y * math.sin(a) * 1.12)
        inside += np.exp(-13 * d * steep)
    # (a soft least: broken corners, not folded ones)
    inside = -np.log(inside) / 13 + 0.05 + wobble
    # small flat breaks, each tilted its own way
    seeds = rng.uniform(-0.8, 0.8, (15, 2))
    cell = ((x[..., None] - seeds[:, 0]) ** 2 + (y[..., None] - seeds[:, 1]) ** 2).argmin(-1)
    tip = rng.uniform(-0.17, 0.17, (15, 2))
    chip = (x - seeds[cell, 0]) * tip[cell, 0] + (y - seeds[cell, 1]) * tip[cell, 1]
    inside = inside + 0.45 * chip
    floor = 0.3 + 0.12 * x * math.cos(turn) + 0.12 * y * math.sin(turn)
    depth = np.maximum(np.minimum(np.maximum(inside, 0), floor) + chip * np.clip(inside / 0.12, 0, 1), 0)
    out = np.maximum(-inside, 0)
    # which way a point lies from the middle: 1 towards the lower right, where the light falls
    sunny = np.clip(0.5 + 0.53 * (x - y) / np.maximum(np.hypot(x, y), 0.01), 0, 1)[..., None]
    # the lip stands up a little where the stone broke, then runs out into the shell
    z = -1.25 * depth + 0.07 * np.exp(-((out - 0.03) / 0.045) ** 2) * (inside <= 0.02)
    base = lin(colour)
    pale = lin(np.clip(np.asarray(colour) * 0.8 + 0.24, 0, 1))
    deep = lin((0.27, 0.10, 0.035)) + base * 0.03
    wall = base * 0.62 + lin((0.62, 0.30, 0.12)) * 0.1
    t = np.clip(depth / 0.27, 0, 1)[..., None] ** 0.8
    rgb = np.where(inside[..., None] > 0.012, wall * (1 - t) + deep * t, pale * sunny + base * 0.75 * (1 - sunny))
    fade = np.clip(1 - (out - 0.05) / 0.05, 0, 1)
    fade = fade * fade * (3 - 2 * fade) * np.where(inside > 0, 1, 0.35 + 0.65 * sunny[..., 0])
    v = np.stack([x, y, z], -1).reshape(-1, 3)
    idx = np.arange(n * n).reshape(n, n)
    f = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
    f = f[fade.reshape(-1)[f].max(axis=1) > 0]
    return v, f, np.concatenate([rgb, fade[..., None]], -1).reshape(-1, 4), rng


def material(name, attribute=False, colour=(1, 1, 1), glow=0.0, rough=0.62):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    b.inputs['Base Color'].default_value = (*colour, 1)
    if glow:
        b.inputs['Emission Color'].default_value = (*colour, 1)
        b.inputs['Emission Strength'].default_value = glow
    if attribute:
        a = t.nodes.new('ShaderNodeAttribute')
        a.attribute_name = 'tone'
        t.links.new(a.outputs['Color'], b.inputs['Base Color'])
        t.links.new(a.outputs['Alpha'], b.inputs['Alpha'])
    return m


def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = 40
    s.cycles.use_denoising = False
    s.render.film_transparent = True
    s.view_settings.view_transform = 'Standard'
    s.render.resolution_x, s.render.resolution_y = CELL * 8 * 2, CELL * 2
    s.render.image_settings.color_mode = 'RGBA'
    cam = bpy.data.cameras.new('c')
    cam.type = 'ORTHO'
    cam.ortho_scale = 16
    eye = bpy.data.objects.new('c', cam)
    eye.location = (0, 0, 6)
    s.collection.objects.link(eye)
    s.camera = eye
    # the bench's light: warm, from the upper left; it falls on the lower right wall and its lip
    for energy, colour, turn in ((4.2, (1, 0.94, 0.84), (math.radians(38), 0, math.radians(38))),):
        sun = bpy.data.lights.new('s', 'SUN')
        sun.energy, sun.color, sun.angle = energy, colour, 0.25
        o = bpy.data.objects.new('s', sun)
        from mathutils import Vector
        o.rotation_euler = Vector((0.75, -0.75, -0.7)).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(o)
    s.world = bpy.data.worlds.new('w')
    s.world.use_nodes = True
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.95, 0.9, 1, 1)
    s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.45
    return s


def strip(tier, found):
    s = scene()
    skin = material('skin', attribute=True)
    amber = material('amber', colour=tuple(lin((1.0, 0.66, 0.16))), glow=1.5, rough=0.15)
    for i, (_, _, colour) in enumerate(found):
        # the shapes repeat, never twice on one side
        v, f, tone, rng = hollow(i % 4, colour)
        me = bpy.data.meshes.new('h')
        me.from_pydata(v.tolist(), [], f.tolist())
        at = me.color_attributes.new('tone', 'FLOAT_COLOR', 'POINT')
        at.data.foreach_set('color', tone.astype(np.float32).reshape(-1))
        me.materials.append(skin)
        o = bpy.data.objects.new('h', me)
        o.location = (i * 2 - 7, 0, 0)
        s.collection.objects.link(o)
        dust = material('grain', colour=tuple(lin(np.clip(np.asarray(colour) * 0.8 + 0.12, 0, 1))))
        for k in range(5):
            a = rng.uniform(-1.9, 0.5)
            r = rng.uniform(0.12, 0.4)
            size = rng.uniform(0.04, 0.085)
            gx, gy = math.cos(a) * r, math.sin(a) * r
            j = int(round((gy + 1) / 2 * 139)) * 140 + int(round((gx + 1) / 2 * 139))
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=size, location=(i * 2 - 7 + gx, gy, v[j][2] + size * 0.6))
            bpy.context.object.rotation_euler = (a, r * 9, k)
            bpy.context.object.data.materials.append(dust)
        # one sliver of amber, low on the shaded side
        gx, gy = -0.13 + 0.09 * math.cos(i * 2.1), 0.02 + 0.09 * math.sin(i * 1.7)
        j = int(round((gy + 1) / 2 * 139)) * 140 + int(round((gx + 1) / 2 * 139))
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.085, location=(i * 2 - 7 + gx, gy, v[j][2] + 0.06))
        bpy.context.object.scale = (0.75, 1.25, 1)
        bpy.context.object.rotation_euler = (0.4, 0.3, 0.5 + i)
        bpy.context.object.data.materials.append(amber)
    s.render.filepath = os.path.join(bpy.app.tempdir, f'chips{tier}.png')
    bpy.ops.render.render(write_still=True)
    im = Image.open(s.render.filepath).convert('RGBa').resize((CELL * 8, CELL), Image.LANCZOS).convert('RGBA')
    im.save(os.path.join(ART, f'{tier}-chips.webp'), 'WEBP', quality=84, alpha_quality=84, method=6)


if __name__ == '__main__':
    todo = [int(a) for a in sys.argv[1:]] or list(range(1, 10))
    rows = []
    for tier in range(1, 10):
        found = spots(tier)
        rows.append('  [' + ', '.join(f'[{x:.2f}, {y:.2f}]' for x, y, _ in found) + '],')
        if tier in todo:
            strip(tier, found)
    with open(OUT, 'w') as f:
        f.write('/** Generated by art/chips.py: where on its rock each hollow of geode/<place>-chips belongs, in radii from the middle of the\n'
                ' * unmirrored picture. Four on the left (one below the gem belt, three above it), then the same on the right. */\n'
                'export const CHIP_SPOTS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [\n' + '\n'.join(rows) + '\n];\n')
