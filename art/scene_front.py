"""The vault's front: the hall with its round door and brass track, the rough geode that rolls down it, and
the props of the Common and Rare scenes.

    python art/scene_front.py [hall door roll rest crate lid bits glass pool] [--quick]

One unit is one geode radius. The hall is seen by a camera whose numbers src/vault/scenes/roll.ts repeats:
at rest the geode is 6 units away and 100 px in radius, at the door 16 units away, with the eye 1.44 units
above the floor. Everything else is a front view of the same objects from 13 degrees above.
"""
import math
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import numpy as np  # noqa: E402
from mathutils import Matrix  # noqa: E402
from PIL import Image, ImageChops, ImageFilter  # noqa: E402

import rig  # noqa: E402
import geodes_v7 as G  # noqa: E402
import hammers_lib as L  # noqa: E402
import vault as VA  # noqa: E402

SCRATCH = os.environ.get('GEAR_SCRATCH', tempfile.gettempdir())
QUICK = '--quick' in sys.argv
R = 40  # library units in a geode radius


def shoot(w, h, samples=24):
    s = bpy.context.scene
    if QUICK:
        w, h, samples = w // 3, h // 3, 8
    s.render.resolution_x, s.render.resolution_y = w, h
    s.cycles.samples = samples
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.04
    s.render.use_persistent_data = True
    s.render.threads = 4 if os.environ.get('ALONE') else 2
    with tempfile.TemporaryDirectory() as tmp:
        s.render.filepath = os.path.join(tmp, 'r.png')
        bpy.ops.render.render(write_still=True)
        return Image.open(s.render.filepath).convert('RGBA')


def keyline(img, px=1.6):
    k = int(px * 2) | 1
    grown = img.getchannel('A').filter(ImageFilter.MaxFilter(max(3, k))).filter(ImageFilter.GaussianBlur(0.6))
    base = Image.new('RGBA', img.size, (*rig.INK, 0))
    base.putalpha(grown.point(lambda v: int(v * 0.9)))
    base.alpha_composite(img)
    return base


def save(img, name, quality=82, alpha=80):
    img.save(os.path.join(SCRATCH, name.replace('/', '_') + '.png'))
    if QUICK:
        return
    path = os.path.join(rig.ASSETS, name + '.webp')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if img.getextrema()[3][0] == 255:
        img = img.convert('RGB')
    img.save(path, 'WEBP', quality=quality, alpha_quality=alpha, method=6)
    print('SCENE', name, img.size, os.path.getsize(path), flush=True)


# ------------------------------------------------------------------ the rough geode
def seam_x(a):
    """How far the jagged seam wanders from the middle, all the way round."""
    knots = np.array([0.02, -0.1, 0.08, -0.06, 0.11, -0.12, 0.05, -0.04, 0.12, -0.09, 0.07, -0.11, 0.06, -0.03, 0.1, -0.07])
    t = (a / math.tau * len(knots)) % len(knots)
    i = t.astype(int)
    return knots[i] * (1 - (t - i)) + knots[(i + 1) % len(knots)] * (t - i)


def body(d):
    """Radius for each direction: a boulder of worn flat faces."""
    rs = np.random.RandomState(12)
    n = G.normalize(rs.normal(size=(30, 3)))
    h = rs.uniform(0.82, 0.97, 30)
    dots = d @ n.T
    cut = np.where(dots > 0.35, h / np.maximum(dots, 0.35), 9.0)
    k = 60.0  # worn, not sharp: a soft minimum of the faces and the ball
    return -np.log(np.exp(-k * cut).sum(1) + math.exp(-k * 1.0)) / k


def relief(d, p0):
    pf, _, pa, _ = G.voronoi(p0, 5.5, 5)
    pit = (1 - G.smooth(0.1, 0.36, pf)) * (pa > 0.62)
    ridge = np.abs(G.fbm(p0, 3.1, 3, 31))
    return 0.02 * G.fbm(d, 2.1, 3, 4) + 0.035 * G.fbm(p0, 7.5, 4, 9) - 0.035 * (1 - G.smooth(0.0, 0.07, ridge)) - 0.045 * pit, pit, ridge


def geode(glass=False):
    d, faces = G.sphere(4 if QUICK else 6)
    r = body(d)
    p0 = d * r[:, None]
    a = np.arctan2(d[:, 2], -d[:, 1])
    off = np.abs(d[:, 0] - seam_x(a))
    groove = 1 - G.smooth(0.0, 0.055, off)
    lip = G.smooth(0.035, 0.07, off) * (1 - G.smooth(0.07, 0.15, off))
    if glass:
        r = 0.55 * r + 0.45 * 0.93 + 0.012 * G.fbm(d, 1.6, 2, 3)
        return L.link(_mesh('glass', d * r[:, None], faces))
    lumps, pit, ridge = relief(d, p0)
    r = r + lumps - 0.085 * groove + 0.02 * lip
    paint = G.Paint(len(d), '#8B8C93', rough=0.55)
    paint.put(G.smooth(-0.1, 0.35, G.fbm(p0, 1.8, 3, 21)), '#64656F')
    paint.put(G.smooth(0.05, 0.4, G.fbm(p0, 2.7, 3, 14)), '#A79F96')
    paint.put(G.smooth(0.008, 0.035, lumps) * 0.75, '#CFC8BE')
    paint.put((1 - G.smooth(0.0, 0.06, ridge)) * 0.85, '#3A3438')
    paint.put(pit * 0.8, '#454046')
    paint.put(lip * 0.75, '#D8CBB4')
    paint.put(groove, '#2A1D16', rough=0.9)
    speck, _, sa, _ = G.voronoi(p0, 16, 2)
    paint.put((speck < 0.3) & (sa > 0.82), '#EFE6D4', rough=0.25)
    return G.painted('geode', d * r[:, None], faces, paint, G.surface_material(grain=0.3, coat=0.12, bump_scale=26))


def _mesh(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    return bpy.data.objects.new(name, me)


def veins(obj_parent):
    """The light in the seam and in the hairline cracks that leave it: seen alone, as white."""
    mat = L.glow('#FFFFFF', 1.0)
    lines = []
    ang = np.linspace(0, math.tau, 321)
    lines.append((ang, seam_x(ang), 0.030))
    rs = np.random.RandomState(5)
    for i in range(16):
        a0 = i / 16 * math.tau
        side = 1 if i % 2 else -1
        n = 14
        t = np.linspace(0, 1, n)
        x = seam_x(np.array([a0]))[0] + side * t * rs.uniform(0.28, 0.6) + rs.uniform(-0.035, 0.035, n) * (t > 0)
        lines.append((a0 + t * rs.uniform(-0.3, 0.3), x, 0.013))
    out = []
    for a, x, w in lines:
        c = np.sqrt(np.maximum(0, 1 - x ** 2))
        d = np.stack([x, -np.cos(a) * c, np.sin(a) * c], 1)
        rad = body(d)
        rad = rad + relief(d, d * rad[:, None])[0] + (-0.02 if w > 0.02 else 0.004)
        pts = [tuple(v * R) for v in d * rad[:, None]]
        radii = None if w > 0.02 else [w * R * (1 - 0.8 * k / (len(pts) - 1)) for k in range(len(pts))]
        out.append(L.tube(pts, w * R, mat, radii=radii))
    for o in out:
        o.parent = obj_parent
    return out


def holdout(obj):
    m = bpy.data.materials.new('hold')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    h = n.new('ShaderNodeHoldout')
    l.new(h.outputs[0], n['Material Output'].inputs['Surface'])
    obj.data.materials[0] = m


def lit(img, blur):
    """Only the light: white, its strength in the alpha, with a soft halo of its own."""
    a = img.getchannel('A')
    halo = a.filter(ImageFilter.GaussianBlur(blur)).point(lambda v: min(255, int(v * 1.5)))
    out = Image.new('RGBA', img.size, (255, 255, 255, 0))
    out.putalpha(ImageChops.lighter(a, halo.point(lambda v: int(v * 0.62))))
    return out


def roll():
    """24 frames of one turn toward the viewer, 6 by 4: the stone, and the light in its seam."""
    cell = 200 if not QUICK else 66
    for part in ('geode', 'seam'):
        rig.reset(view=2.36, tilt=11)
        ball = geode()
        if part == 'seam':
            veins(ball)
            holdout(ball)
        out = Image.new('RGBA', (cell * 6, cell * 4))
        for i in range(24):
            # frame i comes i steps before the pose it stops in
            ball.rotation_euler = (math.radians(-15 * i), 0, 0)
            img = shoot(200, 200, 16 if part == 'geode' else 6)
            img = keyline(img, 1.0) if part == 'geode' else lit(img, 2.2)
            out.paste(img, ((i % 6) * cell, (i // 6) * cell))
        save(out, f'vault/roll_{part}', 56, 50)


def rest():
    """The pose it stops in, large: every scene starts from exactly this picture."""
    rig.reset(view=2.36, tilt=11)
    ball = geode()
    save(keyline(shoot(560, 560, 32), 2.4), 'vault/roll_rest', 82)
    veins(ball)
    holdout(ball)
    save(lit(shoot(560, 560, 8), 5.5), 'vault/roll_restseam', 78)


# ------------------------------------------------------------------ the hall
def hall():
    s = rig.reset(view=4)
    for o in list(s.collection.objects):
        if o.type == 'LIGHT':
            bpy.data.objects.remove(o)
    s.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.16
    cam = s.camera
    cam.data.type = 'PERSP'
    cam.data.sensor_fit = 'HORIZONTAL'
    cam.data.sensor_width = 36
    cam.data.lens = 600 / 900 * 36
    cam.data.shift_y = -89 / 900
    cam.location = (0, -6, 1.44)
    cam.rotation_euler = (math.radians(90), 0, 0)
    m = VA.Mats()
    rnd = L.seeded(8)
    stone = [L.worked('#3A1F14', c, l, rough=0.8, coat=0.05, relief='pebble', strength=0.5, scale=0.35)
             for c, l in (('#8A5138', '#B87C58'), ('#7B4530', '#A66C4C'), ('#96603F', '#C48D64'))]
    walnut = L.worked('#5C2F17', '#9C5A2A', '#D8924A', rough=0.38, coat=0.5, grain='z', scale=0.12)
    planks = [L.worked('#4A2412', c, l, rough=0.55, coat=0.2, grain='x', scale=0.3) for c, l in
              (('#8A4C22', '#C07C3C'), ('#7C421D', '#B26F34'), ('#985829', '#CC8A46'))]
    u = lambda v: v * R  # noqa: E731
    zc, hole = 2.72, 2.9
    # stone courses, left out where the door is
    for row in range(-1, 14):
        z = row * 0.95 + 0.45
        x = -13 + (row % 2) * 0.8
        while x < 13:
            w = rnd.uniform(1.4, 2.1)
            cx = x + w / 2
            nx = max(abs(cx) - w / 2, 0)
            if nx * nx + (z - zc) ** 2 > (hole + 0.1) ** 2:
                L.box(u(w - 0.07), u(0.8), u(0.88), stone[rnd.randrange(3)], at=(u(cx), u(10.4 + rnd.uniform(-0.05, 0.05)), u(z)), bevel=4)
            x += w
    # dressed stone closes the gaps between the courses and the round of the door
    import bmesh
    bm = bmesh.new()
    n = 96
    rims = [[bm.verts.new(L.V(math.cos(k / n * math.tau) * u(q), u(10.3), u(zc) + math.sin(k / n * math.tau) * u(q))) for k in range(n)]
            for q in (hole - 0.05, hole + 1.75)]
    for k in range(n):
        bm.faces.new([rims[0][k], rims[0][(k + 1) % n], rims[1][(k + 1) % n], rims[1][k]])
    ring = L.mesh_obj('dressed', bm, stone[1], False)
    solid = ring.modifiers.new('s', 'SOLIDIFY')
    solid.thickness = 0.5
    solid.offset = 1
    # the doorway: a deep brass-bound ring
    face = u(9.95)
    VA.hoop(u(hole + 0.27), u(0.3), m.wood, (0, face, u(zc)))
    VA.hoop(u(hole + 0.56), u(0.1), m.gold, (0, face - 8, u(zc)))
    VA.hoop(u(hole + 0.0), u(0.09), m.gold, (0, face - 8, u(zc)))
    for i in range(16):
        a = (i + 0.5) / 16 * math.tau
        x, z = math.cos(a) * (hole + 0.27), zc + math.sin(a) * (hole + 0.27)
        if z > 0.1:
            L.ball(u(0.115), m.gold, at=(u(x), face - u(0.3), u(z)), scale=(1, 0.6, 1))
    L.set_gem(u(0.34), u(0.34), m.aqua, m.gold, at=(0, face - u(0.36), u(zc + hole + 0.3)), claws=6)
    # what lies behind it: a short tunnel of gold, lit from its far end
    L.cyl(u(hole + 0.1), u(6), L.worked('#3A1A0C', '#7A421E', '#B87434', rough=0.6), at=(0, u(13.4), u(zc)), rot=(90, 0, 0), sides=64)
    bpy.context.scene.collection.objects[-1].hide_render = True
    for k, y in enumerate((11.2, 12.8, 14.4)):
        VA.hoop(u(hole - 0.1), u(0.22), m.wood if k % 2 else m.brass, (0, u(y), u(zc)))
    L.box(u(9), u(0.2), u(9), L.glow('#FFA02E', 0.75), at=(0, u(16.5), u(zc)))
    L.box(u(9), u(7), u(0.3), planks[0], at=(0, u(13.4), u(-0.15)))
    coin = L.metal('#FFC832', 0.22, coat=0.4)
    for side in (-1, 1):
        for i in range(150):
            q = rnd.random()
            L.cyl(u(0.17), u(0.06), coin, at=(side * u(2.0 - 1.3 * q * rnd.random()), u(rnd.uniform(11.6, 14.6)), u(0.05 + (1 - q) * 1.1 * rnd.random())),
                  rot=(rnd.uniform(-40, 40), rnd.uniform(-40, 40), 0), bevel=0.6, sides=18)
        for i in range(5):
            L.jewel(u(0.22), u(0.26), (m.ruby, m.emerald, m.sapphire, m.aqua, m.amber)[i], at=(side * u(rnd.uniform(0.9, 1.7)), u(11.3), u(rnd.uniform(0.3, 0.9))), rot=(0, rnd.uniform(-40, 40), 0))
    # timber posts and a beam
    for side in (-1, 1):
        for x in (6.6, 12.4):
            L.box(u(0.7), u(0.7), u(13), walnut, at=(side * u(x), u(9.6), u(6)), bevel=5)
            for z in (0.4, 4.2, 8.4):
                L.box(u(0.82), u(0.82), u(0.26), m.brass, at=(side * u(x), u(9.6), u(z)), bevel=2)
    L.box(u(26), u(0.9), u(0.62), planks[1], at=(0, u(9.5), u(8.4)), bevel=5)
    # shelves of finds on both sides
    gems = (m.aqua, m.ruby, m.sapphire, m.emerald, m.amber)
    for side in (-1, 1):
        for z in (2.1, 4.1, 6.1):
            L.box(u(4.6), u(0.9), u(0.16), planks[0], at=(side * u(9.5), u(9.6), u(z)), bevel=2)
            for k in range(6):
                x = side * u(7.6 + k * 0.76)
                g = gems[rnd.randrange(5)]
                if rnd.random() < 0.5:
                    L.crystal(u(rnd.uniform(0.6, 1.0)), u(0.2), g, at=(x, u(9.4), u(z + 0.1)), rot=(0, rnd.uniform(-14, 14), 0))
                else:
                    L.jewel(u(0.28), u(0.32), g, at=(x, u(9.4), u(z + 0.4)))
    # lanterns on brackets beside the door
    for side in (-1, 1):
        x, y, z = side * 4.35, 9.0, 4.7
        L.tube([(u(x), u(9.9), u(z + 1.5)), (u(x), u(y), u(z + 1.5)), (u(x), u(y), u(z + 0.75))], u(0.07), m.dark, smooth=False)
        L.ball(u(0.27), L.glow('#FFB23A', 5.0), at=(u(x), u(y), u(z)), scale=(1, 1, 1.35))
        for dz in (-0.46, 0.46):
            L.cyl(u(0.4), u(0.14), m.gold, at=(u(x), u(y), u(z + dz)), bevel=2)
        L.cyl(u(0.3), u(0.3), m.gold, at=(u(x), u(y), u(z + 0.66)), bevel=1, r2=u(0.06))
        for dx, dy in ((-1, 0), (1, 0), (0, -1)):
            L.tube([(u(x + dx * 0.36), u(y + dy * 0.36), u(z - 0.45)), (u(x + dx * 0.36), u(y + dy * 0.36), u(z + 0.45))], u(0.035), m.brass, smooth=False)
        _point((x, y - 0.5, z), 900, '#FFB45A', 0.35)
    # floor boards, the brass track, and the round plate where it ends
    y = -4.6
    i = 0
    while y < 10.2:
        L.box(u(27), u(0.57), u(0.3), planks[(i * 7 + i // 3) % 3], at=(u(rnd.uniform(-0.3, 0.3)), u(y), u(-0.15)), bevel=2)
        y += 0.6
        i += 1
    for side in (-1, 1):
        L.box(u(0.2), u(11.2), u(0.1), m.brass, at=(side * u(0.66), u(5.4), u(0.05)), bevel=1.6)
        L.box(u(0.07), u(11.2), u(0.17), m.gold, at=(side * u(0.66), u(5.4), u(0.07)), bevel=1)
        for k in range(8):
            L.ball(u(0.065), m.pale, at=(side * u(0.66), u(1.2 + k * 1.3), u(0.16)), scale=(1, 1, 0.5))
    for k in range(8):
        L.box(u(1.9), u(0.24), u(0.08), m.bronze, at=(0, u(1.2 + k * 1.3), u(0.03)), bevel=1.4)
    L.cyl(u(1.3), u(0.1), m.brass, at=(0, 0, u(0.04)), bevel=2, sides=96)
    L.cyl(u(1.14), u(0.14), m.teal, at=(0, 0, u(0.04)), bevel=1, sides=96)
    L.torus(u(1.14), u(0.045), m.gold, at=(0, 0, u(0.12)))
    L.torus(u(0.86), u(0.022), m.gold, at=(0, 0, u(0.115)))
    for k in range(12):
        a = k / 12 * math.tau
        L.ball(u(0.055), m.pale, at=(u(math.cos(a) * 1.22), u(math.sin(a) * 1.22), u(0.1)), scale=(1, 1, 0.6))
    # a broad warm key from the upper left, a cool breath from the right
    _area((-5, -3, 9), (0, 3, 1), 900, '#FFE2B8', 3.5)
    _area((8, 0, 5), (0, 5, 2), 190, '#9CD4F0', 3.0)
    _area((0, -4, 6.5), (0, 1, 0), 170, '#FFD9A6', 2.5)
    img = shoot(1440, 1536, 40).convert('RGBA')
    img = L.bloom(img, 0.35, 0.012, 225).convert('RGB')
    # darker toward the corners, so what stands on the plate is the brightest thing in the room
    w, h = img.size
    yy, xx = np.mgrid[0:h, 0:w]
    dx, dy = (xx / w - 0.5) / 0.62, (yy / h - 0.42) / 0.66
    k = np.clip(1.08 - 0.62 * (dx * dx + dy * dy), 0.34, 1.0)[..., None]
    arr = np.asarray(img).astype(float) * k + np.array([24, 12, 6]) * (1 - k)
    save(Image.fromarray(soft_boards(arr).clip(0, 255).astype('uint8')).convert('RGBA'), 'vault/roll_hall', 76)


def soft_boards(arr):
    """The lanterns mirror in the polish as two cut-off knobs at the edges of a phone. The boards run level, so each row is
    carried across from both sides, and only a warm breath of light stays."""
    h, w = arr.shape[:2]
    out = arr.copy()
    yy, xx = np.mgrid[0:h, 0:w]
    for x0, x1 in ((372, 492), (952, 1072)):
        y0, y1 = 962, 1086
        left, right = arr[:, x0 - 14:x0].mean(1), arr[:, x1:x1 + 14].mean(1)
        k = np.linspace(0, 1, x1 - x0)[None, :, None]
        k = k * k * (3 - 2 * k)
        run = left[:, None] * (1 - k) + right[:, None] * k
        soft = lambda v, a, b, e: np.clip((v - a) / e, 0, 1) * np.clip((b - v) / e, 0, 1)
        m = (soft(np.arange(h), y0, y1, 14)[:, None] * soft(np.arange(x0, x1), x0 - 1, x1, 10)[None])[..., None]
        out[:, x0:x1] = out[:, x0:x1] * (1 - m) + run * m
        light = np.exp(-(((xx - (x0 + x1) / 2) / 105) ** 2 + ((yy - 1015) / 62) ** 2))[..., None]
        out += light * np.array([30, 16, 5])
    return out


def boards():
    """The same on the picture as it is, without a new render. Only once: it adds light each time."""
    path = os.path.join(rig.ASSETS, 'vault/roll_hall.webp')
    arr = np.asarray(Image.open(path).convert('RGB')).astype(float)
    save(Image.fromarray(soft_boards(arr).clip(0, 255).astype('uint8')).convert('RGBA'), 'vault/roll_hall', 82)


def _point(at, energy, color, size):
    d = bpy.data.lights.new('p', 'POINT')
    d.energy, d.color, d.shadow_soft_size = energy * 0.1, rig.linear(color)[:3], size
    o = L.link(bpy.data.objects.new('p', d))
    o.location = at


def _area(at, to, energy, color, size):
    d = bpy.data.lights.new('a', 'AREA')
    d.energy, d.color, d.size = energy, rig.linear(color)[:3], size
    o = L.link(bpy.data.objects.new('a', d))
    o.location = at
    from mathutils import Vector
    o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()


def door():
    """The round door, without its wheel: the game turns that on top of it."""
    rig.reset(view=222 / R, tilt=0)
    rig._area((-1.5, -7, 1.5), 130, (1.0, 0.95, 0.86), 6.0)
    m = VA.Mats()
    VA.disc(98, 10, m.dark, (0, 4, 0), 3)
    VA.disc(94, 8, m.teal, (0, -1, 0), 2)
    VA.hoop(92, 6.5, m.gold, (0, -5, 0))
    VA.hoop(80, 1.8, m.brass, (0, -6, 0))
    VA.ring_of(24, 86.2, lambda x, z, a: L.ball(2.5, m.pale, at=(x, -8, z)))
    # eight bolts run from the lock into the frame
    for i in range(8):
        a = (i + 0.5) / 8 * math.tau
        x, z = math.cos(a), math.sin(a)
        deg = 90 - math.degrees(a)
        L.cyl(4.6, 34, m.pewter, at=(x * 66, -8, z * 66), rot=(0, deg, 0), bevel=1.2)
        L.box(15, 8, 8, m.gold, at=(x * 70, -9, z * 70), rot=(0, deg, 0), bevel=2)
        L.ball(2, m.pale, at=(x * 70, -14, z * 70))
    for i in range(8):
        a = i / 8 * math.tau
        L.set_gem(4.4, 4.4, m.amber if i % 2 else m.aqua, m.pale, at=(math.cos(a) * 68, -8, math.sin(a) * 68), claws=4)
    VA.disc(50, 8, m.dark, (0, -5, 0), 2)
    VA.hoop(50, 4, m.gold, (0, -8, 0))
    save(keyline(shoot(560, 560, 24), 2), 'vault/roll_door', 80)


# ------------------------------------------------------------------ Common: a crate of straw
CRATE = (56, 47, 49)  # width, depth, height
TURN = -24


def _crate_mats():
    w = [L.worked('#5C2F17', c, l, rough=0.5, coat=0.3, grain=g, scale=0.5, relief='brushed', strength=0.25)
         for g in 'xz' for c, l in (('#A9652F', '#DDA05A'), ('#96562A', '#C98A48'))]
    return w, L.metal('#8F7A5E', 0.42, 'hammered', 0.3), L.metal('#E8AE45', 0.24, coat=0.4)


def _straw(n, spread, base, rnd, high=16):
    tones = [L.worked('#9A6A1C', c, '#FFF0B4', rough=0.55, coat=0.1, name='straw') for c in ('#E8BE55', '#F5D478', '#D9A83E')]
    out = []
    for _ in range(n):
        x, y = rnd.uniform(-1, 1) * spread[0], rnd.uniform(-1, 1) * spread[1]
        lean, turn = rnd.uniform(10, 70), rnd.uniform(0, 360)
        ln = rnd.uniform(0.6, 1.2) * high
        a, b = math.radians(turn), math.radians(lean)
        tip = (x + math.cos(a) * math.sin(b) * ln, y + math.sin(a) * math.sin(b) * ln, base + math.cos(b) * ln)
        mid = ((x + tip[0]) / 2, (y + tip[1]) / 2, (base + tip[2]) / 2 + ln * 0.13)
        out.append(L.tube([(x, y, base - 3), mid, tip], 0.62, tones[rnd.randrange(3)], res=4))
    return out


def _posed(objs):
    return L.group(objs, at=(0, 0, -R), rot=(0, 0, TURN))


def crate():
    rig.reset(view=2.6, tilt=13)
    wood, iron, brass = _crate_mats()
    rnd = L.seeded(4)
    w, d, h = CRATE
    objs = [L.box(w - 6, d - 6, 3, wood[1], at=(0, 0, 2))]
    for i in range(3):
        z = h * (i + 0.5) / 3
        for s in (-1, 1):
            objs.append(L.box(w - 1, 4.4, h / 3 - 1.2, wood[i % 2], at=(rnd.uniform(-0.4, 0.4), s * d / 2, z), bevel=1.3))
            objs.append(L.box(4.4, d - 1, h / 3 - 1.2, L.worked('#5C2F17', '#96562A', '#C98A48', rough=0.5, coat=0.3, grain='y', scale=0.5), at=(s * w / 2, 0, z), bevel=1.3))
    for sx in (-1, 1):
        for sy in (-1, 1):
            objs.append(L.box(9, 7, h + 3, wood[2], at=(sx * (w / 2 - 1.5), sy * (d / 2 + 1), h / 2), bevel=1.6))
            for z in (6, h - 5):
                objs.append(L.ball(1.9, brass, at=(sx * (w / 2 - 1.5), sy * (d / 2 + 5), z), scale=(1, 0.7, 1)))
    # one diagonal brace, and a stamped plate
    ang = math.degrees(math.atan2(h - 6, w - 12))
    objs.append(L.box(math.hypot(w - 14, h - 10), 4, 7.4, wood[0], at=(0, -d / 2 - 3, h / 2), rot=(0, -ang, 0), bevel=1.4))
    objs.append(L.box(18, 3, 12, brass, at=(0, -d / 2 - 5.6, h / 2), bevel=2))
    objs.append(L.jewel(4, 4, rig.gem('a', '#FF9A12', glow=0.4), at=(0, -d / 2 - 8, h / 2)))
    objs.append(L.box(w - 8, d - 8, 4, L.worked('#8A5C18', '#C9983A', '#F1CE74', rough=0.7), at=(0, 0, h - 9)))
    objs += _straw(150 if not QUICK else 60, (w / 2 - 9, d / 2 - 9), h - 8, rnd, 17)
    _posed(objs)
    save(keyline(shoot(560, 560, 24), 2.2), 'scene/common_crate', 80)


def lid():
    rig.reset(view=2.6, tilt=13)
    wood, iron, brass = _crate_mats()
    w, d, h = CRATE
    objs = []
    for i in range(4):
        objs.append(L.box(w + 6, d / 4 + 0.6, 4.4, wood[i % 2], at=(0, (i - 1.5) * (d / 4 + 1.6), h + 3), bevel=1.3))
    for s in (-1, 1):
        objs.append(L.box(7, d + 7, 4, wood[1], at=(s * (w / 2 - 6), 0, h + 6.5), bevel=1.3))
        for y in (-0.38, -0.12, 0.12, 0.38):
            objs.append(L.ball(1.6, brass, at=(s * (w / 2 - 6), y * d, h + 8.6), scale=(1, 1, 0.6)))
    _posed(objs)
    save(keyline(shoot(560, 560, 24), 2.2), 'scene/common_lid', 80)


def bits():
    """Two chips of wood, a tuft of straw, three single straws: a sheet of 2 by 2."""
    cell = 192 if not QUICK else 64
    out = Image.new('RGBA', (cell * 2, cell * 2))
    for i in range(4):
        rig.reset(view=1.3, tilt=20)
        wood, _, _ = _crate_mats()
        rnd = L.seeded(20 + i)
        if i < 2:
            L.extrude([(-20, -5), (-12, -9), (16, -7), (21, 0), (13, 3), (19, 8), (-10, 8), (-21, 4)] if i else
                      [(-14, -8), (4, -11), (15, -4), (10, 2), (14, 9), (-6, 10), (-10, 3), (-17, 2)], 6, wood[i], rot=(18, 24, 14), bevel=1)
        elif i == 2:
            _straw(46, (7, 4), -12, rnd, 26)
        else:
            for k in range(3):
                L.tube([(-19, 0, -7 + k * 7), (0, 0, -4 + k * 7), (19, 0, -8 + k * 8)], 1.3,
                       L.worked('#9A6A1C', '#F5D478', '#FFF0B4', rough=0.55, name='straw'), res=6)
        img = keyline(shoot(192, 192, 20), 1.3)
        out.paste(img, ((i % 2) * cell, (i // 2) * cell))
    save(out, 'scene/common_bits', 78)


# ------------------------------------------------------------------ Rare: river glass
def river(depth=1.0):
    """Glass worn by water: deep blue in the middle, light gathering at the rim."""
    m = rig.material('river', '#2F86F0', metal=0.0, rough=0.06, coat=1.0)
    n, l, p = L._nodes(m)
    lw = n.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.42
    ramp = L._ramp(n, l, lw.outputs['Facing'], (0.0, '#0A3F96'), (0.3, '#1C6CD8'), (0.62, '#4FA8FF'), (0.86, '#BDE3FF'), (1.0, '#F2FBFF'))
    socket = ramp.outputs['Color'] if hasattr(ramp, 'outputs') else ramp
    l.new(socket, p.inputs['Base Color'])
    l.new(socket, p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = 0.42 * depth
    return m


def _cut(n, h, view, px, tilt, seed, round_=70.0, ball=9.0, ss=2, thick=1.0):
    """Clear blue glass with flat faces, followed ray by ray: `n` are the faces' directions and `h` how far out they lie.
    Returns what is seen through it and what shines on its front, each straight RGB and alpha, 0 to 1."""
    m = px * ss
    a = math.radians(tilt)
    look = np.array([0, math.cos(a), -math.sin(a)])
    right, up = np.array([1.0, 0, 0]), np.array([0, math.sin(a), math.cos(a)])
    g = (np.arange(m) + 0.5) / m * view - view / 2
    gx, gy = np.meshgrid(g, -g)
    o = gx[..., None] * right + gy[..., None] * up - 5 * look
    d = np.broadcast_to(look, o.shape)

    def normal(p):
        """The faces' directions, worn round where two meet."""
        far = np.concatenate([p @ n.T - h, np.linalg.norm(p, axis=-1, keepdims=True) - ball], -1)
        w = np.exp(round_ * (far - far.max(-1, keepdims=True)))
        w /= w.sum(-1, keepdims=True)
        v = w[..., :-1] @ n + w[..., -1:] * p / np.maximum(np.linalg.norm(p, axis=-1, keepdims=True), 1e-6)
        edge = 1 - np.sort(w, -1)[..., -1]
        return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6), far.argmax(-1), edge, w

    def leave(p, v):
        """From inside: how far to the face it leaves by."""
        dn = v @ n.T
        t = np.where(dn > 1e-6, (h - p @ n.T) / np.maximum(dn, 1e-6), 1e9).min(-1)
        b = (p * v).sum(-1)
        return np.maximum(np.minimum(t, -b + np.sqrt(np.maximum(b * b - (p * p).sum(-1) + ball * ball, 0))), 0)

    dn = d @ n.T
    q = (h - o @ n.T) / np.where(np.abs(dn) < 1e-9, 1e-9, dn)
    t0 = np.where(dn < 0, q, -1e9).max(-1)
    t1 = np.where(dn > 0, q, 1e9).min(-1)
    b = (o * d).sum(-1)
    disc = b * b - (o * o).sum(-1) + ball * ball
    root = np.sqrt(np.maximum(disc, 0))
    t0, t1 = np.maximum(t0, -b - root), np.minimum(t1, -b + root)
    hit = (t1 > t0) & (disc > 0)
    p0 = o + t0[..., None] * d
    n0, face, edge, share = normal(p0)
    rs = np.random.RandomState(seed)
    tone = rs.permutation(np.resize([0.34, 0.95, 1.75], len(h) + 1))

    def room(v):
        """What stands about it: a lamp upper left, a cool window at the right, dark wood below."""
        lamp = np.exp(-(1 - np.clip(v @ np.array([-0.55, -0.4, 0.73]), -1, 1)) / 0.10)
        side = np.exp(-(1 - np.clip(v @ np.array([0.86, 0.35, 0.36]), -1, 1)) / 0.07)
        sky = 0.30 + 0.42 * np.clip(v[..., 2:3] * 0.5 + 0.5, 0, 1)
        return sky + lamp[..., None] * np.array([2.0, 1.9, 1.7]) + side[..., None] * np.array([0.7, 1.1, 1.5])

    def bend(v, m_, eta):
        c = -(v * m_).sum(-1, keepdims=True)
        k = 1 - eta * eta * (1 - c * c)
        return eta * v + (eta * c - np.sqrt(np.maximum(k, 0))) * m_, k[..., 0] < 0
    v, _ = bend(d, n0, 1 / 1.45)
    p = p0
    way = np.zeros(hit.shape)
    seen = np.zeros((*hit.shape, 3))
    left = np.ones(hit.shape)
    for turn in range(3):
        t = leave(p, v)
        p = p + t[..., None] * v
        way += t
        nb, fb, eb, _ = normal(p)
        out, stuck = bend(v, -nb, 1.45)
        go = np.where(stuck & (turn < 2), 0.12, 1.0) * left
        light = room(np.where(stuck[..., None], v, out)) * tone[fb][..., None] * (1 + 1.4 * eb[..., None])
        seen += go[..., None] * light * np.exp(-way[..., None] * np.array([1.55, 0.50, 0.06]) * thick)
        left = left - go
        v = v - 2 * (v * nb).sum(-1, keepdims=True) * nb
        p = p - nb * 1e-4
    # the light it gathers opposite the lamp, low on the right, just inside the edge
    side = n0 @ right
    high = n0 @ up
    rim = np.clip(1 - np.abs((n0 * d).sum(-1)), 0, 1)
    low = np.clip((side * 0.72 - high * 0.70 - 0.35) / 0.5, 0, 1) ** 1.3
    seen += (low * np.clip(rim * 1.5, 0, 1))[..., None] * np.array([0.30, 0.95, 1.25])
    fres = 0.04 + 0.96 * rim ** 5
    back = 1 - np.exp(-1.25 * seen)
    # each face holds one of three blues, lighter the more it looks to the lamp, and clearer toward the bottom
    blues = np.array([[0.012, 0.070, 0.36], [0.050, 0.27, 0.80], [0.20, 0.58, 1.0]])
    turned = n @ np.array([-0.42, -0.30, 0.62]) + rs.uniform(-0.30, 0.30, len(n))
    rank = np.digitize(turned, np.quantile(turned[n @ look < -0.15], [0.36, 0.72])) if len(n) > 12 else rs.randint(0, 3, len(n))
    face_blue = share[..., :-1] @ blues[rank] + share[..., -1:] * blues[1]
    fall = 1.12 - 0.30 * np.clip(gy / view + 0.5, 0, 1)
    back = 1 - (1 - np.clip(back, 0, 1)) * (1 - 0.86 * face_blue * fall[..., None])
    # the front: its edges catch light, its rim is bright, each face has a breath of its own
    lit = np.clip(n0 @ np.array([-0.55, -0.4, 0.73]), 0, 1)
    sheen = 0.07 + 0.20 * lit ** 3 * tone[face] / 1.75 + 0.75 * edge * (0.30 + lit) + 0.75 * np.clip(fres * 1.6, 0, 1)
    front = np.concatenate([np.ones((*hit.shape, 3)) * np.array([0.80, 0.93, 1.0]), np.clip(sheen, 0, 0.92)[..., None]], -1)

    def small(img, alpha):
        img = np.concatenate([img[..., :3] * alpha[..., None], alpha[..., None]], -1)
        img = img.reshape(px, ss, px, ss, 4).mean((1, 3))
        img[..., :3] /= np.maximum(img[..., 3:], 1e-4)
        return img
    cover = hit.astype(float)
    return small(back, cover), small(front[..., :3], front[..., 3] * cover), (n0, face, edge, gx, gy, hit, p0)


def _struck(cell, i):
    """A shard with its broken edge: one face lies in the dark, the other runs from light to deep, and the edge to the lamp is white."""
    a = cell.getchannel('A')
    arr = np.asarray(cell).astype(float)
    yy, xx = np.mgrid[0:160, 0:160]
    solid = np.asarray(a) > 128
    cx, cy = xx[solid].mean(), yy[solid].mean()
    t = math.radians((28, 62, 40, 75, 50, 20)[i])
    across = (xx - cx) * math.cos(t) + (yy - cy) * math.sin(t)
    dark = np.clip((across - 5) / 1.6 + 0.5, 0, 1)
    run = np.clip(0.5 - ((xx - cx) + (yy - cy)) / 170, 0, 1)
    rgb = arr[..., :3] * (0.72 + 0.62 * run)[..., None] + (run ** 3 * 46)[..., None]
    rgb = rgb * (1 - dark[..., None] * np.array([0.74, 0.62, 0.42]))
    ridge = np.exp(-((across - 5) / 1.7) ** 2)[..., None]
    rgb = rgb * (1 - 0.7 * ridge) + np.array([198, 238, 255]) * 0.7 * ridge
    inner = np.asarray(ImageChops.offset(a, 7, 7).filter(ImageFilter.GaussianBlur(0.8))).astype(float) / 255
    edge = (1 - inner)[..., None]
    rgb = rgb * (1 - 0.95 * edge) + 255 * 0.95 * edge
    low = np.asarray(ImageChops.offset(a, -4, -4).filter(ImageFilter.GaussianBlur(0.8))).astype(float) / 255
    rim = ((1 - low) * inner)[..., None]
    rgb = rgb * (1 - 0.6 * rim) + np.array([92, 214, 250]) * 0.6 * rim
    return Image.fromarray(np.dstack([rgb.clip(0, 255), arr[..., 3]]).astype('uint8'), 'RGBA')


def _picture_of(img):
    return Image.fromarray((np.clip(img, 0, 1) * 255).astype('uint8'), 'RGBA')


def glass():
    """The stone as river glass, and what it breaks into. A sheet of 960 by 640: seen through it (480), its front (480), six shards of 160.
    What it holds is drawn between the two; src/vault/scenes/rare.ts repeats the places."""
    rs = np.random.RandomState(12)  # the faces of the rough stone, so one turns into the other
    n = G.normalize(rs.normal(size=(30, 3)))
    h = rs.uniform(0.82, 0.97, 30) - 0.015
    back, front, (n0, face, edge, gx, gy, hit, p0) = _cut(n, h, 2.36, 480, 11, 5, 52.0, 1.03)
    # one hard glint upper left: the window in the lamp, bent over the face it lies on
    w, hh = 480, 480
    glint = Image.new('L', (w * 4, hh * 4))
    from PIL import ImageDraw
    pen = ImageDraw.Draw(glint)
    at = lambda x, y: ((x / 2.36 + 0.5) * w * 4, (0.5 - y / 2.36) * hh * 4)
    pen.polygon([at(-0.63, 0.34), at(-0.56, 0.47), at(-0.40, 0.64), at(-0.26, 0.54), at(-0.40, 0.38), at(-0.48, 0.22)], fill=255)
    pen.polygon([at(-0.66, 0.25), at(-0.64, 0.30), at(-0.51, 0.17), at(-0.55, 0.06)], fill=200)
    glint = np.asarray(glint.filter(ImageFilter.GaussianBlur(5)).resize((w, hh), Image.LANCZOS)).astype(float) / 255
    yy, xx = np.mgrid[0:hh, 0:w]
    glint *= np.clip(1.25 - ((xx - 0.26 * w) + (yy - 0.30 * hh)) / (0.30 * w), 0.7, 1)
    a = front[..., 3]
    front[..., :3] = front[..., :3] * (1 - glint[..., None]) + glint[..., None]
    front[..., 3] = np.maximum(a, np.clip(glint * 1.15, 0, 1) * (back[..., 3] > 0.9))
    sheet = Image.new('RGBA', (960, 640))
    sheet.paste(keyline(_picture_of(back), 1.8), (0, 0))
    sheet.paste(_picture_of(front), (480, 0))
    # shards: thin slabs with broken sides
    rs = np.random.RandomState(4)
    for i in range(6):
        sides = (3, 4, 3, 5, 4, 3)[i]
        a = (np.arange(sides) + rs.uniform(-0.24, 0.24, sides)) / sides * math.tau + rs.uniform(0, 6)
        lie = rs.uniform(-0.35, 0.35, sides)
        n = [np.array([math.cos(q), l, math.sin(q)]) for q, l in zip(a, lie)]
        far = list(rs.uniform(0.34, 0.62, sides) * (0.8 if sides > 3 else 0.62))
        for y in (-1, 1):
            n.append(np.array([rs.uniform(-0.45, 0.45), y, rs.uniform(-0.45, 0.45)]))
            far.append(0.17)
        n.append(np.array([rs.uniform(-0.8, 0.8), -1, rs.uniform(-0.8, 0.8)]))
        far.append(0.2)
        b, f, _ = _cut(G.normalize(np.array(n)), np.array(far), 2.3, 160, 0, 20 + i, 60.0, thick=2.2)
        img = _picture_of(b)
        img.alpha_composite(_picture_of(f))
        box = img.getbbox()
        img = img.crop(box)
        k = 146 / max(img.size)
        img = img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS)
        cell = Image.new('RGBA', (160, 160))
        cell.paste(img, ((160 - img.width) // 2, (160 - img.height) // 2))
        sheet.paste(keyline(_struck(cell, i), 1.4), (i * 160, 480))
    save(sheet, 'scene/rare_glass', 84, 86)


def drop_glass(name='drop', deep='#072C7C'):
    """Clear blue glass: dark in the heart, a bright edge, and the light it gathers low on the side away from the key."""
    m = rig.material(name, '#2F86F0', rough=0.03, coat=1.0)
    n, l, p = L._nodes(m)
    lw = n.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.4
    body_ = L._ramp(n, l, lw.outputs['Facing'], (0.0, deep), (0.4, '#1257C8'), (0.7, '#3FA4FF'), (0.92, '#C9EBFF'), (1.0, '#FFFFFF'))
    geo = n.new('ShaderNodeNewGeometry')
    dot = n.new('ShaderNodeVectorMath')
    dot.operation = 'DOT_PRODUCT'
    dot.inputs[1].default_value = (0.5, -0.62, -0.6)
    l.new(geo.outputs['Normal'], dot.inputs[0])
    pool_ = L._ramp(n, l, dot.outputs['Value'], (0.0, '#000000'), (0.62, '#000000'), (0.93, '#4FC4F0'), (1.0, '#C8F6FF'))
    add = n.new('ShaderNodeMixRGB')
    add.blend_type = 'ADD'
    add.inputs['Fac'].default_value = 1.0
    a, b = (r.outputs['Color'] if hasattr(r, 'outputs') else r for r in (body_, pool_))
    l.new(a, add.inputs['Color1'])
    l.new(b, add.inputs['Color2'])
    l.new(add.outputs['Color'], p.inputs['Base Color'])
    l.new(add.outputs['Color'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = 0.55
    return m


def caustic(size, cells=5, seed=3):
    """The net of light under moving water, 0 to 1, meeting itself at every edge: thin where two cells touch, brighter at the knots."""
    rs = np.random.RandomState(seed)
    yy, xx = np.mgrid[0:size, 0:size] / size
    wx = xx + 0.030 * np.sin(math.tau * (2 * yy + 0.2)) + 0.018 * np.sin(math.tau * (3 * xx + yy))
    wy = yy + 0.030 * np.sin(math.tau * (2 * xx + 0.6)) + 0.018 * np.sin(math.tau * (3 * yy - xx))
    out = np.zeros((size, size))
    for layer, n in enumerate((cells, cells + 2)):
        far = []
        for i in range(n):
            for j in range(n):
                px, py = (i + rs.uniform(0.1, 0.9)) / n, (j + rs.uniform(0.1, 0.9)) / n
                dx, dy = (wx - px + 0.5) % 1 - 0.5, (wy - py + 0.5) % 1 - 0.5
                far.append(np.hypot(dx, dy) * n)
        far = np.sort(np.stack(far), 0)[:3]
        line = np.exp(-((far[1] - far[0]) / 0.075) ** 2)
        knot = np.exp(-((far[2] - far[0]) / 0.17) ** 2)
        out += (0.62 * line + 0.6 * knot) * (1.0 if layer == 0 else 0.45)
    return np.clip(out, 0, 1)


def _picture(arr, name):
    h, w = arr.shape[:2]
    img = bpy.data.images.new(name, w, h)
    px = np.ones((h, w, 4), 'f')
    px[..., :3] = arr[::-1]
    img.pixels.foreach_set(px.ravel())
    img.pack()
    return img


BASIN = 60  # the outer edge; 150 px in the scene
WATER = 52


def basin():
    """The pool: a round brass basin, wet stones along its inside, deep sapphire water with light on its floor."""
    s = rig.reset(view=3.2, tilt=math.degrees(math.asin(0.2)))
    m = VA.Mats()
    rnd = L.seeded(6)
    L.smooth_lathe([(46, -7), (53, -6.4), (57.5, -3.6), (58.6, 0.4), (59.6, 1.6), (59.4, 2.7), (57.4, 3.1), (55.6, 2.3), (55, 0.4)], m.brass, sides=128)
    L.torus(58.0, 0.62, m.gold, at=(0, 0, 3.0))
    L.torus(57.3, 0.8, m.gold, at=(0, 0, -4.2))
    for k in range(28):
        a = (k + 0.5) / 28 * math.tau
        L.ball(1.15, m.pale, at=(math.cos(a) * 58.8, math.sin(a) * 58.8, -1.6), scale=(1, 1, 1.0))
    for k in range(9):
        a = -math.pi / 2 + (k - 4) * 0.36
        L.jewel(2.1, 2.1, (m.sapphire, m.aqua)[k % 2], at=(math.cos(a) * 59.4, math.sin(a) * 59.4, -1.4), rot=(0, 0, math.degrees(a) + 90))
    # the water: a mirror over a floor that light plays on, darker toward the middle
    n = 512
    yy, xx = (np.mgrid[0:n, 0:n] / (n - 1) - 0.5) * 2
    r = np.hypot(xx, yy)
    net = caustic(256, 5)
    k = (np.arange(n) * 256 * 1.5 / n).astype(int) % 256
    net = net[np.ix_((k * 1).astype(int), k)]
    deep, edge = np.array([0.002, 0.014, 0.105]), np.array([0.005, 0.075, 0.34])
    q = np.clip((r - 0.25) / 0.75, 0, 1)[..., None] ** 1.6
    col = deep * (1 - q) + edge * q + net[..., None] ** 1.4 * np.array([0.05, 0.40, 0.72]) * (0.22 + 0.75 * q)
    water = rig.material('water', '#020A24', rough=0.16, coat=0.35)
    nd, lk, p = L._nodes(water)
    tex = nd.new('ShaderNodeTexImage')
    tex.image = _picture(np.clip(col, 0, 1), 'floor')
    tex.image.colorspace_settings.name = 'Non-Color'
    co = nd.new('ShaderNodeTexCoord')
    lk.new(co.outputs['Generated'], tex.inputs['Vector'])
    lk.new(tex.outputs['Color'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = 0.9
    L.cyl(55.4, 0.6, water, at=(0, 0, 0.6), bevel=0, sides=128)
    # stones, dark with water and glossy, half under
    tones = [L.worked('#1B1A24', c, h, rough=0.12, coat=1.0, relief='pebble', strength=0.12, scale=0.8)
             for c, h in (('#4A4C5C', '#8C93A8'), ('#5B4A44', '#A58C7C'), ('#33475E', '#7FA0BC'), ('#6A675F', '#BDB6A6'))]
    a = 0.0
    while a < math.tau - 0.05:
        big = rnd.uniform(2.0, 3.7)
        front = math.sin(a) < -0.35
        L.ball(big, tones[rnd.randrange(4)], at=(math.cos(a) * (54.2 - big * 0.7), math.sin(a) * (54.2 - big * 0.7), 0.7),
               scale=(1.25, 0.95, 0.42 if front else 0.7), rot=(0, 0, math.degrees(a) + 90 + rnd.uniform(-15, 15)), detail=4)
        if rnd.random() < 0.4:
            b, d = a + rnd.uniform(-0.05, 0.05), 54 - big * 2.6
            L.ball(big * 0.6, tones[rnd.randrange(4)], at=(math.cos(b) * d, math.sin(b) * d, 0.6), scale=(1.2, 1, 0.5), detail=4)
        a += big * 2.35 / 52
    s.cycles.max_bounces = 6
    return keyline(shoot(640, 256, 40), 1.6)


def crown():
    """A splash the moment after the hit: a thin wall of water thrown up and out, a bead at each point."""
    import bmesh
    rig.reset(view=3.0, tilt=16)
    mat = drop_glass('crown', '#0E46AE')
    bm = bmesh.new()
    around, up, points = 144, 16, 11
    rnd = L.seeded(9)
    tall = [rnd.uniform(0.72, 1.08) for _ in range(points)]
    lean = [rnd.uniform(-0.25, 0.25) for _ in range(points)]
    tips = []
    for side in (1, -1):
        rows = []
        for j in range(up + 1):
            v = j / up
            row = []
            for i in range(around):
                f = i / around * points
                k = int(f + 0.5) % points
                d = f - round(f)
                peak = max(0.0, 1 - abs(d) * 2) ** 1.7
                h = (15 + 27 * peak * tall[k]) * v
                rr = 21 + 5 * math.sin(v * 2.0) + 15 * v ** 2 * (0.75 + 0.45 * peak) + side * (1.5 * (1 - v) + 0.5)
                a = (i / around + lean[k] * peak * v * 0.05) * math.tau
                row.append(bm.verts.new(L.V(math.cos(a) * rr, math.sin(a) * rr, h - 20)))
                if side == 1 and j == up and abs(d) < 1e-6 + 0.5 / around * points:
                    tips.append((math.cos(a) * rr, math.sin(a) * rr, h - 20, tall[k]))
            rows.append(row)
        for j in range(up):
            for i in range(around):
                q = (rows[j][i], rows[j][(i + 1) % around], rows[j + 1][(i + 1) % around], rows[j + 1][i])
                bm.faces.new(q if side == 1 else q[::-1])
        if side == 1:
            outer = rows
    for i in range(around):
        bm.faces.new((outer[up][i], outer[up][(i + 1) % around], rows[up][(i + 1) % around], rows[up][i]))
    L.mesh_obj('crown', bm, mat)
    for x, y, z, big in tips:
        L.ball(2.9 * big, mat, at=(x, y, z + 1.5), scale=(1, 1, 1.2), detail=4)
        if big > 0.9:
            L.ball(1.9 * big, mat, at=(x * 1.13, y * 1.13, z + 10), detail=4)
    img = keyline(shoot(512, 320, 32), 1.6)
    # thin water lets the light through
    img.putalpha(img.getchannel('A').point(lambda v: int(v * 0.9)))
    return img.resize((256, 160), Image.LANCZOS)


def drops():
    """Three drops: falling, round, and one still pulling itself together."""
    out = []
    shapes = ([(0.0, 42), (2.2, 33), (7, 17), (16, 0), (22, -15), (21, -28), (13, -37), (0.0, -40)],
              [(0.0, 31), (15, 27), (27, 13), (30, -2), (26, -17), (14, -28), (0.0, -31)],
              [(0.0, 36), (10, 32), (15, 22), (14, 11), (18, 0), (25, -13), (23, -27), (12, -35), (0.0, -37)])
    for i, prof in enumerate(shapes):
        rig.reset(view=2.3, tilt=6)
        L.smooth_lathe(prof, drop_glass(), rot=(0, (0, 0, 14)[i], 0))
        img = shoot(384, 384, 32)
        # clear in the middle, whole at the edge
        a = np.asarray(img.getchannel('A')).astype(float)
        rim_ = 255 - np.asarray(img.getchannel('A').filter(ImageFilter.GaussianBlur(26))).astype(float)
        img.putalpha(Image.fromarray((a * np.clip(0.78 + rim_ / 255 * 0.6, 0, 1)).astype('uint8')))
        out.append(keyline(img, 2.0).resize((96, 96), Image.LANCZOS))
    return out


def pool():
    """Everything wet of the Rare scene on one sheet of 640 by 512; src/vault/scenes/rare.ts repeats the places."""
    q = 3 if QUICK else 1
    sheet = Image.new('RGBA', (640, 512))
    sheet.alpha_composite(basin().resize((640, 256)) if q > 1 else basin(), (0, 0))
    a = Image.fromarray((caustic(256) * 255).astype('uint8'))
    wide = Image.new('L', (768, 768))
    for x in range(3):
        for y in range(3):
            wide.paste(a, (x * 256, y * 256))
    soft = wide.filter(ImageFilter.GaussianBlur(2.2)).crop((256, 256, 512, 512))
    halo = wide.filter(ImageFilter.GaussianBlur(9)).crop((256, 256, 512, 512))
    net = Image.new('RGBA', (256, 256), (150, 222, 255, 255))
    net.putalpha(ImageChops.add(soft.point(lambda v: int(v * 0.85)), halo.point(lambda v: int(v * 0.35))))
    sheet.paste(net, (0, 256))
    sheet.paste(crown(), (256, 256))
    for i, d in enumerate(drops()):
        sheet.paste(d, (256 + i * 128 + 16, 416))
    save(sheet, 'scene/rare_pool', 82, 80)


if __name__ == '__main__':
    todo = [a for a in sys.argv[1:] if not a.startswith('-')] or ['hall', 'door', 'roll', 'rest', 'crate', 'lid', 'bits', 'glass', 'pool']
    for name in todo:
        globals()[name]()
        print('done', name, flush=True)
