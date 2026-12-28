"""The floor of the Deep Dig: src/assets/dig/<mood>_*.webp and fx_*.webp (each owner travels as one pack).

    python art/dig_floor.py [--preview <folder>] [soil crystal magma abyss fx] [part ...]

The floor is seen from above, a little from below the block, so every block shows its lower side: what is
still rock stands up and what is dug lies deep. Parts of a mood: b<kind><n> the blocks (earth, stone, hard
rock), pit, stairs, c<kind><n> the pieces that fly off, fall<n> the boulders of a cave-in.
"""
import math
import os
import random
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Vector, noise  # noqa: E402
from PIL import Image, ImageEnhance, ImageFilter  # noqa: E402

import rig  # noqa: E402
import dig as D  # noqa: E402
import icons_lib as L  # noqa: E402

PREVIEW = None
TAU = math.tau
LEAN = -25  # the camera below the block: its lower side shows

MOODS = {
    # warm sandstone and earth
    'soil': dict(soil=('#9A5C34', '#6A3B20', '#C08A54'), pebble=('#E8CBA0', '#8E6A50'), speck=None,
                 stone=('#C6B296', '#A8957A', '#D8C8AE'), dark='#85705A', gap='#4A2A18',
                 hard=('#94908E', '#5E5654'), vein='#FFC24A', pit='#4A2B1A'),
    # cool slate under moss
    'crystal': dict(soil=('#3E7058', '#264A3E', '#6E9C78'), pebble=('#C8F4EA', '#4A7C80'), speck='#7FFFE8',
                    stone=('#8FAEC0', '#6E8EA4', '#AFC8D6'), dark='#4C6C82', gap='#16323A',
                    hard=('#6C98BC', '#3C6488'), vein='#4FF0DC', pit='#14363A', moss=('#6FBF4A', '#3E8A3C')),
    # red-black basalt with embers in its seams
    'magma': dict(soil=('#5E2C26', '#361714', '#84463A'), pebble=('#FF9A48', '#2C1616'), speck='#FF8A1E',
                  stone=('#7A5C60', '#604648', '#8E6E70'), dark='#483234', gap='#FF5A14', ember=1.5,
                  hard=('#6C585E', '#403036'), vein='#FF8A24', pit='#3A1812'),
    # pale crystal rock with gold stars, over midnight blue
    'abyss': dict(soil=('#4C78C4', '#2C4C8C', '#90B2EA'), pebble=('#F0F8FF', '#6C92D4'), speck='#FFE08A',
                  stone=('#C4DAF6', '#A2BEE4', '#E0EEFC'), dark='#7C9ACA', gap='#1C3466',
                  hard=('#86A8E0', '#5074B4'), vein='#FFD36A', pit='#142A58'),
}


def save(img, name, size, quality=80):
    if PREVIEW:
        os.makedirs(PREVIEW, exist_ok=True)
        img.save(os.path.join(PREVIEW, name + '.png'))
        return
    path = os.path.join(D.OUT, name + '.webp')
    img.save(path, 'WEBP', quality=quality, method=6, alpha_quality=88)
    print(name, img.size, os.path.getsize(path), flush=True)


def take(px, view, samples=24):
    scene = bpy.context.scene
    scene.camera.data.ortho_scale = view
    scene.cycles.samples = samples
    scene.cycles.adaptive_threshold = 0.04
    scene.render.resolution_x = scene.render.resolution_y = px
    with tempfile.TemporaryDirectory() as tmp:
        scene.render.filepath = os.path.join(tmp, 'r.png')
        bpy.ops.render.render(write_still=True)
        return Image.open(scene.render.filepath).convert('RGBA')


def crop_to(img, w, h, margin=1):
    """Fill the picture with what was drawn, so every block meets its neighbours."""
    a = img.getchannel('A').point(lambda v: 255 if v > 60 else 0)
    part = img.crop(a.getbbox()).resize((w - 2 * margin, h - 2 * margin), Image.LANCZOS)
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    out.paste(part, (margin, margin))
    return out


def fit_in(img, size, margin=3, line=0.0):
    a = img.getchannel('A').point(lambda v: 255 if v > 20 else 0)
    part = img.crop(a.getbbox())
    k = (size - 2 * margin) / max(part.size)
    part = part.resize((max(1, round(part.width * k)), max(1, round(part.height * k))), Image.LANCZOS)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(part, ((size - part.width) // 2, (size - part.height) // 2))
    if line:
        grown = out.getchannel('A').filter(ImageFilter.MaxFilter(int(line * 2) | 1)).filter(ImageFilter.GaussianBlur(0.7))
        base = Image.new('RGBA', out.size, (*rig.INK, 0))
        base.putalpha(grown.point(lambda v: int(v * 0.85)))
        base.alpha_composite(out)
        out = base
    return out


def grade(img, sat=1.12, contrast=1.08, bright=1.0):
    a = img.getchannel('A')
    rgb = img.convert('RGB')
    rgb = ImageEnhance.Color(rgb).enhance(sat)
    rgb = ImageEnhance.Contrast(rgb).enhance(contrast)
    rgb = ImageEnhance.Brightness(rgb).enhance(bright)
    rgb.putalpha(a)
    return rgb


def start(tilt=LEAN, power=1.0, sky=0.62):
    rig.reset(view=2.4, tilt=tilt)
    for o in bpy.context.scene.objects:
        if o.type == 'LIGHT':
            o.data.energy *= power
    bpy.context.scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = sky


def hewn(seed, mat, w, h, depth, bevel, rough, freq=1.6, x=0.0, z=0.0, y=0.0, cuts=44, planes=0, smooth=True):
    """A block hewn from rock: a box with round corners, lumpy, or cleaved along a few flats."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    rnd = random.Random(seed)
    off = Vector((rnd.uniform(0, 9), rnd.uniform(0, 9), rnd.uniform(0, 9)))
    half = Vector((w / 2, depth / 2, h / 2))
    flats = []
    for _ in range(planes):
        n = Vector((rnd.gauss(0, 0.75), -1, rnd.gauss(0, 0.75))).normalized()
        flats.append((n, n.x * 0 + abs(n.y) * half.y * rnd.uniform(0.9, 1.05) + 0.42 * (abs(n.x) * half.x + abs(n.z) * half.z)))
    for v in bm.verts:
        p = Vector((v.co.x * 2 * half.x, v.co.y * 2 * half.y, v.co.z * 2 * half.z))
        core = Vector([max(-half[i] + bevel, min(half[i] - bevel, p[i])) for i in range(3)])
        d = p - core
        n = d.normalized() if d.length > 1e-6 else Vector((0, -1, 0))
        if d.length > 1e-6:
            p = core + n * bevel
        q = p * freq + off
        p += n * rough * (noise.noise(q) + 0.45 * noise.noise(q * 2.7))
        for fn, fh in flats:
            over = p.dot(fn) - fh
            if over > 0:
                p -= fn * over
        v.co = p
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = D.mesh_obj(bm, mat, (x, y, z), smooth=smooth)
    return o


def spread(rnd, n, gap, rx=0.72, rz=0.66):
    spots = []
    for _ in range(n * 30):
        x, z = rnd.uniform(-rx, rx), rnd.uniform(-rz, rz)
        if all((x - a) ** 2 + (z - b) ** 2 > gap for a, b in spots):
            spots.append((x, z))
        if len(spots) == n:
            break
    return spots


W, H, DEEP = 1.94, 1.8, 0.84


def specks(rnd, m, n, y=-0.45):
    if not m['speck']:
        return
    glow = rig.material('speck', m['speck'], emit=m['speck'], emit_strength=2.0)
    for x, z in spread(rnd, n, 0.12):
        D.boulder(rnd.randrange(10 ** 6), rnd.uniform(0.025, 0.05), glow, (x, y, z), sub=1, cuts=3)


def earth(mood, n, px):
    m = MOODS[mood]
    start(power=1.05)
    rnd = random.Random(11 * n + len(mood))
    body = D.stone('soil', m['soil'][0], m['soil'][1], rough=0.9, coat=0.0, bump=0.9)
    hewn(rnd.randrange(999), body, W, H, DEEP, 0.3, 0.11, 2.2)
    clod = D.stone('clod', m['soil'][2], m['soil'][0], rough=0.85, coat=0.0, bump=0.7)
    stones = [rig.material('p%d' % i, c, rough=0.4, coat=0.3) for i, c in enumerate(m['pebble'])]
    for i, (x, z) in enumerate(spread(rnd, 17, 0.085)):
        big = i < 5
        mat = stones[0] if i % 6 == 1 else stones[1] if i % 6 == 4 else clod
        r = rnd.uniform(0.15, 0.22) if big else rnd.uniform(0.06, 0.11)
        D.boulder(rnd.randrange(10 ** 6), r, mat, (x, -0.42, z), (1.1, 0.5, 0.85), rough=0.26, sub=3, cuts=6)
    if mood == 'soil':
        root = rig.material('root', '#8C5A34', rough=0.7)
        x0 = 0.5 if n else -0.62
        D.vein_dull([(x0 + 0.13 * math.sin(i * 1.1) + 0.05 * i * (-1 if n else 1), -0.47, 0.86 - i * 0.13) for i in range(8)], 0.03, root)
    specks(rnd, m, 6)
    return grade(crop_to(take(px * 5 // 4, 2.3), px, px))


LAYOUTS = (
    # three fitted stones, two ways: a hit splits them along the gap
    ((-0.48, 0.42, 0.96, 0.92), (0.5, 0.42, 0.92, 0.92), (-0.14, -0.47, 1.62, 0.84), (0.83, -0.47, 0.28, 0.8)),
    ((-0.16, 0.47, 1.58, 0.84), (0.82, 0.47, 0.28, 0.8), (-0.5, -0.41, 0.9, 0.94), (0.47, -0.41, 0.98, 0.94)),
)


def masonry(mood, n, px):
    m = MOODS[mood]
    start(power=0.98)
    rnd = random.Random(37 * n + len(mood))
    seam = m.get('ember')
    gap = rig.material('gap', m['gap'], emit=m['gap'], emit_strength=seam) if seam else rig.material('gap', m['gap'], rough=0.95)
    hewn(3, gap, W - 0.3, H - 0.34, DEEP - 0.3, 0.2, 0.0, y=0.02, z=0.06, cuts=10)
    for i, (x, z, w, h) in enumerate(LAYOUTS[n]):
        mat = D.stone('s%d' % i, m['stone'][i % 3], m['dark'] if i % 3 == 1 else m['stone'][1], rough=0.6, coat=0.12, bump=0.35)
        hewn(rnd.randrange(999), mat, w * 1.0, h * 0.99, DEEP - rnd.uniform(0, 0.1), 0.17, 0.07, 1.3,
             x=x, z=z, y=0.04 * (i % 2), cuts=30)
    if 'moss' in m:  # it grows along the upper edge of the stones
        greens = [D.stone('m%d' % i, c, m['moss'][1], rough=0.95, coat=0.0, bump=0.9) for i, c in enumerate(m['moss'])]
        for i, (x, z, w, h) in enumerate(LAYOUTS[n][:3]):
            side = -1 if (i + n) % 2 else 1
            for k in range(6):
                D.boulder(rnd.randrange(10 ** 6), rnd.uniform(0.07, 0.15) * (1.15 - k * 0.12), greens[k % 2],
                          (x + side * (w / 2 - 0.1 - k * 0.09), -0.4, z + h / 2 - rnd.uniform(0.02, 0.09)), (1.2, 0.5, 0.8), rough=0.35, sub=3, cuts=4)
    specks(rnd, m, 3, y=-0.38)
    return grade(crop_to(take(px * 5 // 4, 2.3), px, px))


def hard(mood, n, px):
    m = MOODS[mood]
    start(power=1.12)
    rnd = random.Random(71 * n + len(mood) + 5)
    # one cut boulder with broad flats that each catch the light differently
    body = D.stone('hard', m['hard'][0], m['hard'][1], rough=0.4, coat=0.3, bump=0.12)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=3, use_grid_fill=True)
    for v in bm.verts:
        x, y, z = v.co.x * 2, v.co.y * 2, v.co.z * 2
        rim = max(abs(x), abs(z))
        k = 1 - 0.07 * (abs(x) > 0.9 and abs(z) > 0.9)
        out = 0.0 if y > -0.9 else 0.2 * (1 - rim) + rnd.uniform(-0.1, 0.1) * (rim < 0.9) - 0.1 * (rim > 0.9)
        jig = 0.09 if rim < 0.9 else 0.02
        v.co = Vector((x * W / 2 * k + rnd.uniform(-jig, jig), y * DEEP / 2 - out, z * H / 2 * k + rnd.uniform(-jig, jig)))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if rnd.random() < 0.7])
    o = D.mesh_obj(bm, body)
    mod = o.modifiers.new('b', 'BEVEL')
    mod.width, mod.segments, mod.limit_method, mod.angle_limit = 0.035, 2, 'ANGLE', 0.1
    # a vein of metal through it: it takes three hits and looks it
    hot = mood in ('magma', 'crystal')
    for k in range(2):
        x, z = (-0.6, 0.42) if (n + k) % 2 else (0.05, 0.5)
        pts = []
        for i in range(6):
            pts.append((x, -0.6, z))
            x += rnd.uniform(0.0, 0.2)
            z -= rnd.uniform(0.1, 0.2)
        D.vein(pts, 0.036, m['vein'], 0.8 if hot else 0.3)
    brass = rig.gold('band', '#E0A23C', 0.26)
    iron = rig.steel('iron', '#A8A2A0', 0.32)
    for sx in (-1, 1):
        for sz in (-1, 1):
            D.box(sx * 0.7, -0.45, sz * 0.76, 0.46, 0.2, 0.18, iron, bevel=0.045)
            D.box(sx * 0.84, -0.45, sz * 0.62, 0.18, 0.2, 0.44, iron, bevel=0.045)
            D.ball(sx * 0.83, sz * 0.75, 0.075, brass, y=-0.57)
    return grade(crop_to(take(px * 5 // 4, 2.4), px, px), sat=1.12, contrast=1.08, bright=1.18)


def pit(mood, px):
    """The ground a dug block leaves: rough, dark, lit from the open side. It runs on into the next one."""
    m = MOODS[mood]
    start(tilt=0, power=0.42, sky=0.3)
    rnd = random.Random(7)
    ground = D.stone('pit', m['pit'], '#1E0A08' if 'ember' in m else m['gap'], rough=0.95, coat=0.0, bump=0.7)
    hewn(9, ground, 3.0, 3.0, 0.4, 0.05, 0.1, 1.7, cuts=60)
    grit = D.stone('grit', m['soil'][1], m['pit'], rough=0.9, coat=0.0)
    for x, z in spread(rnd, 15, 0.09, 0.84, 0.84):
        D.boulder(rnd.randrange(10 ** 6), rnd.uniform(0.04, 0.12), grit, (x, -0.21, z), (1, 0.5, 0.8), sub=3, cuts=6)
    return take(px, 2.0).convert('RGB').convert('RGBA')


def stairs(mood, px):
    """Steps going down into warm light, framed in timber: the way on."""
    m = MOODS[mood]
    start(tilt=0, power=0.62, sky=0.4)
    D.slab(5, rig.material('hole', '#1C0A04', rough=1.0), depth=0.2, y=0.9, rough=0.0, cuts=4, size=2.1, bevel=0.05)
    wood = D.timber()
    for s in (-1, 1):
        D.beam(s * 0.88, 0, 2.02, 0.24, wood, angle=math.pi / 2, y=-0.3)
    D.beam(0, 0.9, 2.02, 0.24, wood, y=-0.36)
    brass = rig.gold('b', '#E0A23C', 0.26)
    for s in (-1, 1):
        D.ball(s * 0.88, 0.9, 0.09, brass, y=-0.5)
    tones = (m['stone'][2], m['stone'][0], m['stone'][1], m['dark'], m['dark'])
    for i, c in enumerate(tones):
        w = 1.5 - i * 0.13
        z = -0.82 + i * 0.35
        hewn(i, D.stone('st%d' % i, c, m['stone'][1], rough=0.55, coat=0.15, bump=0.25), w, 0.25, 0.34, 0.05, 0.02,
             x=0, z=z, y=-0.24 + i * 0.17, cuts=14)
    D.point_light(0, -0.1, 0.62, (1.0, 0.6, 0.2), 46, 0.2)
    D.point_light(0, -0.5, -0.2, (1.0, 0.7, 0.3), 10, 0.3)
    img = take(px, 2.0)
    glow = Image.new('RGBA', img.size, (0, 0, 0, 0))
    for y in range(px):
        for x in range(px):
            d = math.hypot((x / px - 0.5) / 0.3, (y / px - 0.2) / 0.22)
            if d < 1:
                glow.putpixel((x, y), (255, 214, 120, int(190 * (1 - d) ** 1.3)))
    img.alpha_composite(glow)
    return grade(img)


def piece(mood, kind, n, px):
    m = MOODS[mood]
    start(tilt=12, power=1.1)
    rnd = random.Random(100 * kind + n)
    if kind == 0:  # earth: a lump that falls to crumbs
        mat = D.stone('c', m['soil'][2], m['soil'][0], rough=0.9, coat=0.0, bump=0.9)
        for i in range(4):
            r = 0.62 if i == 0 else rnd.uniform(0.26, 0.4)
            a = rnd.uniform(0, TAU)
            D.boulder(rnd.randrange(10 ** 6), r, mat, (math.cos(a) * 0.45 * (i > 0), -0.2 * i, math.sin(a) * 0.4 * (i > 0)), rough=0.4, sub=4, cuts=5)
    elif kind == 1:  # stone: a hewn corner with flat breaks
        mat = D.stone('c', m['stone'][n], m['stone'][1], rough=0.55, coat=0.15, bump=0.2)
        o = D.boulder(rnd.randrange(10 ** 6), 1.0, mat, (0, 0, 0), (1.1, 0.8, 0.72), rough=0.1, sub=4, cuts=16)
        o.rotation_euler = (0.3, rnd.uniform(-0.6, 0.6), 0.4)
    else:  # hard rock: long splinters with metal in them
        mat = D.stone('c', m['hard'][0], m['hard'][1], rough=0.25, coat=0.5, bump=0.1)
        o = D.boulder(rnd.randrange(10 ** 6), 1.0, mat, (0, 0, 0), (0.55, 0.5, 1.15), rough=0.06, sub=3, cuts=22)
        o.rotation_euler = (0.2, 0.5 - n * 0.5, 0)
        hot = rig.material('v', m['vein'], emit=m['vein'], emit_strength=0.6)
        D.boulder(rnd.randrange(10 ** 6), 0.2, hot, (0.12, -0.42, 0.1 * n), sub=2, cuts=6)
    return fit_in(grade(take(px * 2, 3.2, 16)), px, 3, 1.5)


def fall(mood, n, px):
    """A boulder of the cave-in."""
    m = MOODS[mood]
    start(tilt=8, power=0.8)
    rnd = random.Random(500 + n)
    mat = D.stone('f', m['stone'][1], m['dark'], rough=0.6, coat=0.12, bump=0.35)
    o = D.boulder(rnd.randrange(10 ** 6), 1.1, mat, (0, 0, 0), ((1.15, 0.9, 0.95), (0.95, 0.9, 1.08), (1.2, 0.9, 0.8))[n], rough=0.12, sub=4, cuts=22)
    # broad broken flats: a smooth one looked like a potato
    mod = o.modifiers.new('b', 'BEVEL')
    mod.width, mod.segments, mod.limit_method, mod.angle_limit = 0.04, 2, 'ANGLE', 0.35
    dirt = D.stone('d', m['soil'][0], m['soil'][1], rough=0.9, coat=0.0)
    for _ in range(6):
        a = rnd.uniform(0.3, 2.8)
        D.boulder(rnd.randrange(10 ** 6), rnd.uniform(0.1, 0.2), dirt, (math.cos(a) * 0.95, -0.35, math.sin(a) * 0.8), sub=3, cuts=5)
    return fit_in(grade(take(px, 3.0)), px, 4, 2)


# ---------------------------------------------------------------- what every mood shares

GEMS = ('#FFC233', '#35ECD4', '#FF5A8C', '#4AA8FF', '#7CF060', '#FF8A3A')


def splinter(n, px):
    """A chip of a vein's crystal, by tint."""
    start(tilt=8)
    L.cut([(-0.34, -0.9), (0.3, -0.62), (0.52, 0.2), (0.1, 1.0), (-0.42, 0.34)], 0.5, L.gemmat(GEMS[n]), table=0.5, seed=n + 2)
    return fit_in(grade(take(px * 2, 2.6, 16), 1.2), px, 3, 1.2)


def _field(np, px, freq, seed):
    """Smooth noise over the picture, about -1 to 1."""
    rng = np.random.default_rng(seed)
    total, size = np.zeros((px, px)), 0.0
    for octave in range(4):
        n = int(freq * 2 ** octave) + 2
        grid = Image.fromarray(rng.uniform(-1, 1, (n, n)).astype('float32'), 'F').resize((px, px), Image.BICUBIC)
        total += np.asarray(grid) * 0.55 ** octave
        size += 0.55 ** octave
    return total / size


def blast(n, px):
    """Fire that opens, billows and tears into smoke: three pictures, blended into each other in play."""
    import numpy as np
    s = px * 2
    y, x = np.mgrid[0:s, 0:s] / s * 2 - 1
    wx, wy = _field(np, s, 3, 5 + n), _field(np, s, 3, 25 + n)
    warp = (0.16, 0.22, 0.3)[n]
    r = np.hypot(x + wx * warp, y + wy * warp)
    # billows: round lobes round the rim
    a = np.arctan2(y, x)
    r = r * (1 + 0.07 * np.abs(np.sin(a * (4 + n) + wx * 3)) + 0.05 * _field(np, s, 9, 60 + n))
    heat = np.clip((0.86 - r) / 0.86, 0, 1)
    heat = heat * (1.35, 1.0, 0.62)[n] + _field(np, s, 6, 90 + n) * (0.05, 0.12, 0.2)[n] * (heat > 0)
    stops = [(0.0, '#4A2A1C'), (0.12, '#7E3A1C'), (0.24, '#D8481A'), (0.42, '#FF8E1E'), (0.62, '#FFC93A'), (0.82, '#FFF0A8'), (1.0, '#FFFDF0')]
    pos = [p for p, _ in stops]
    rgb = np.stack([np.interp(np.clip(heat, 0, 1), pos, [L.rgbf(c)[i] for _, c in stops]) for i in range(3)], -1)
    # light from the upper left on the billows, as on everything else
    gy, gx = np.gradient(_field(np, s, 7, 130 + n) * 0.6 + heat)
    shade = np.clip(1 + (gx + gy) * s * 0.014, 0.8, 1.2)[..., None]
    alpha = np.clip((0.86 - r) / 0.05, 0, 1) * (1.0, 1.0, 0.92)[n]
    if n == 2:  # torn open in the middle
        alpha *= np.clip((r + _field(np, s, 5, 7) * 0.3 - 0.16) / 0.2, 0, 1)
    out = np.concatenate([np.clip(rgb * shade, 0, 1), alpha[..., None]], -1)
    return Image.fromarray((out * 255).astype('uint8'), 'RGBA').resize((px, px), Image.LANCZOS)


def crack(level, px):
    """Damage over a block: dark splits that run out thin, with the light on their lower lip."""
    from PIL import ImageDraw
    k = 4
    s = px * k
    rnd = random.Random(12)
    dark, lit = Image.new('L', (s, s), 0), Image.new('L', (s, s), 0)
    d, h = ImageDraw.Draw(dark), ImageDraw.Draw(lit)

    def run(x, y, ang, length, wide, deep):
        pts = [(x, y)]
        steps = 7
        for i in range(steps):
            ang += rnd.uniform(-0.65, 0.65)
            step = length / steps * rnd.uniform(0.7, 1.3)
            x, y = x + math.cos(ang) * step, y + math.sin(ang) * step
            pts.append((x, y))
            if deep and i in (2, 4):
                run(x, y, ang + rnd.choice((-1, 1)) * rnd.uniform(0.7, 1.1), length * 0.42, wide * 0.55, deep - 1)
        left, right = [], []
        for i, (px_, py_) in enumerate(pts):
            w = wide * (1 - i / (len(pts) - 1)) ** 0.8 * rnd.uniform(0.75, 1.2)
            left.append((px_ - math.sin(ang) * w, py_ + math.cos(ang) * w))
            right.append((px_ + math.sin(ang) * w, py_ - math.cos(ang) * w))
        d.polygon(left + right[::-1], fill=255)
        h.polygon([(a + 0.012 * s, b + 0.02 * s) for a, b in left + right[::-1]], fill=255)

    cx, cy = s * 0.47, s * 0.42
    arms = 3 if level == 1 else 6
    for a in range(arms):
        run(cx, cy, a * TAU / arms + 0.4 + rnd.uniform(-0.2, 0.2), s * (0.36 if level == 1 else 0.5), s * (0.016 if level == 1 else 0.026), level)
    d.regular_polygon((cx, cy, s * (0.03 if level == 1 else 0.055)), 5, rotation=20, fill=255)
    dark, lit = (m.resize((px, px), Image.LANCZOS) for m in (dark, lit))
    out = Image.new('RGBA', (px, px), (255, 232, 190, 0))
    out.putalpha(lit.point(lambda v: int(v * 0.6)))
    top = Image.new('RGBA', (px, px), (30, 12, 6, 0))
    top.putalpha(dark.point(lambda v: int(v * 0.95)))
    out.alpha_composite(top)
    return out


def core(px):
    """Where a creature is weak: a gold crystal in a brass seat, as in the Titan fights."""
    start(tilt=0)
    L.ring((0, 0.1, 0), 0.98, 0.13, rig.gold('g', '#E8A83A', 0.24))
    for i in range(8):
        a = TAU * i / 8
        D.ball(math.cos(a) * 0.98, math.sin(a) * 0.98, 0.09, rig.gold('r', '#FFD878', 0.2), y=-0.08)
    L.cut(L.ngon(8, 0.84, math.pi / 8), 0.7, L.jewel('j', '#C25A06', '#FFB020', '#FFF3B8', glow=0.6), table=0.5, seed=4)
    return fit_in(grade(take(px * 2, 2.5), 1.15), px, 4, 2)


def cart(px):
    """The payday cart, from the side. The heap is a picture of its own, so it can rise."""
    start(tilt=6)
    wood = L.walnut('x', 0.12)
    brass = L.brass()
    iron = L.dark_iron()
    for i in range(3):
        z = 0.42 - i * 0.36
        w = 1.42 - i * 0.12
        L.extrude([(-w, z), (w, z), (w - 0.12, z - 0.34), (-w + 0.12, z - 0.34)], 0.9, wood, bev=0.035)
    L.extrude([(-1.52, 0.52), (1.52, 0.52), (1.48, 0.36), (-1.48, 0.36)], 1.05, brass, bev=0.04)
    for s in (-1, 1):
        L.extrude([(s * 1.18 - 0.09, 0.4), (s * 1.18 + 0.09, 0.4), (s * 0.98 + 0.09, -0.66), (s * 0.98 - 0.09, -0.66)][::s], 1.0, brass, y=-0.02, bev=0.03)
        for k in (0.24, -0.12, -0.48):
            D.ball(s * (1.1 + k * 0.19), k, 0.05, L.pale_brass(), y=-0.55)
        L.ring((s * 0.62, -0.42, -0.9), 0.27, 0.085, iron)
        D.ball(s * 0.62, -0.9, 0.12, brass, y=-0.5)
        D.box(s * 0.62, -0.42, -0.9, 0.5, 0.05, 0.05, iron)
        D.box(s * 0.62, -0.42, -0.9, 0.05, 0.05, 0.5, iron)
    L.cut(L.ngon(6, 0.3, math.pi / 6, 0, -0.1), 0.3, L.gemmat('#22B866'), y=-0.5, seed=2)
    L.ring((0, -0.5, -0.1), 0.33, 0.05, brass)
    return fit_in(grade(take(px, 3.4)), px, 5, 2)


def heap(px):
    start(tilt=10)
    rnd = random.Random(3)
    gold = rig.gold('g', '#FFC53A', 0.2)
    dark = rig.gold('d', '#F0A020', 0.26)
    for i in range(80):
        x = rnd.uniform(-1.2, 1.2)
        top = 0.62 * (1 - (x / 1.35) ** 2)
        z = rnd.uniform(-0.45, top)
        o = L.lathe([(0, -0.05), (0.2, -0.05), (0.22, 0), (0.2, 0.05), (0, 0.05)], gold if i % 3 else dark, seg=22,
                    loc=(x, -0.5 + 0.5 * (z + 0.4) + rnd.uniform(-0.1, 0.1), z))
        o.rotation_euler = (rnd.uniform(0.9, 2.1), rnd.uniform(-0.6, 0.6), rnd.uniform(-1, 1))
    for i, (x, z, k) in enumerate(((-0.62, 0.36, 1), (0.12, 0.62, 3), (0.7, 0.3, 2), (-0.2, 0.2, 4))):
        L.cut(L.ngon(6, 0.25, 0.3 * i, x, z), 0.34, L.gemmat(GEMS[k]), y=-0.75, seed=i + 1)
    return fit_in(grade(take(px, 3.0)), px, 5, 2)


# ----------------------------------------------------------------

def parts(owner):
    if owner == 'fx':
        yield from (('blast%d' % n, lambda n=n: blast(n, 340), 340, 74) for n in range(3))
        yield 'core', lambda: core(150), 150, 84
        yield from (('crack%d' % n, lambda n=n: crack(n, 200), 200, 84) for n in (1, 2))
        yield 'cart', lambda: cart(480), 480, 82
        yield 'heap', lambda: heap(400), 400, 78
        yield from (('g%d' % n, lambda n=n: splinter(n, 72), 72, 82) for n in range(6))
        return
    for n in range(2):
        yield 'b0%d' % n, lambda n=n: earth(owner, n, 216), 216, 80
        yield 'b1%d' % n, lambda n=n: masonry(owner, n, 216), 216, 80
        yield 'b2%d' % n, lambda n=n: hard(owner, n, 216), 216, 82
    yield 'pit', lambda: pit(owner, 192), 192, 70
    yield 'stairs', lambda: stairs(owner, 216), 216, 82
    for kind in range(3):
        for n in range(3):
            yield 'c%d%d' % (kind, n), lambda k=kind, n=n: piece(owner, k, n, 80), 80, 80
    for n in range(3):
        yield 'fall%d' % n, lambda n=n: fall(owner, n, 260), 260, 76


def main(args):
    global PREVIEW
    if args[:1] == ['--preview']:
        PREVIEW, args = args[1], args[2:]
    owners = [a for a in args if a in MOODS or a == 'fx'] or [*MOODS, 'fx']
    only = [a for a in args if a not in owners]
    for owner in owners:
        for name, make, size, quality in parts(owner):
            if not only or any(name.startswith(o) for o in only):
                img = make()
                save(img, '%s_%s' % (owner, name), size, quality)
                if (owner, name) == ('soil', 'stairs'):  # the plate under the blocks shows them too
                    save(img.resize((144, 144), Image.LANCZOS), 'stairs', 144, 82)


if __name__ == '__main__':
    main(sys.argv[1:])
