"""The Legendary opening: a forge that casts the hammer in front of you. Used by src/vault/scenes/legendary.ts.

    python art/scene_legendary.py room|mould|pour|ram|geode|steam [--look]

room    legendary_room   768x1366, opaque: stone arch over a hearth, dark in the middle, light from below
mould   legendary_mould  640x640, a sand mould in an iron-bound flask with the hollow of a plain hammer
pour    legendary_pour   640x640, the molten gold that fills it, same camera; the game uncovers it bit by bit
ram     legendary_ram    512x512, the great hammer: walnut beam (runs off the top), black iron head
geode   legendary_geode  512x736: the stone with gold burning in its joints, above the stand of the skin
steam   legendary_steam  512x512, one soft cloud lit from below
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter  # noqa: E402

import rig  # noqa: E402
import geodes as G  # noqa: E402
import scene_front as F  # noqa: E402
import hammers_lib as L  # noqa: E402
import scene_epic as E  # noqa: E402
from hammer_room import light  # noqa: E402
from hammers_lib import U, V, ball, box, cyl, extrude, smooth_lathe, torus, tube, worked  # noqa: E402

FLOOR = -73


def metals():
    iron = worked('#0E0C0E', '#2C2A30', '#4A4650', edge='#A89A94', metal=0.8, rough=0.42, relief='hammered', strength=0.6)
    gold = worked('#8A3A06', '#FFB62E', '#FFD465', edge='#FFF6CC', metal=0.88, rough=0.22, relief='fine', strength=0.04)
    wood = worked('#2E150A', '#7A3F1E', '#A8662F', edge='#E8A45C', grain='z', rough=0.36, coat=0.5, strength=0.16, scale=0.7)
    return iron, gold, wood


def coals(strength=3.0, scale=0.9):
    """Charcoal with the fire showing through its cracks."""
    m = rig.material('coal', '#140A08', rough=0.85)
    n, l, p = L._nodes(m)
    t = n.new('ShaderNodeTexNoise')
    t.inputs['Scale'].default_value = 2.6 * scale
    t.inputs['Detail'].default_value = 3
    geo = n.new('ShaderNodeNewGeometry')
    l.new(geo.outputs['Position'], t.inputs['Vector'])
    l.new(L._ramp(n, l, t.outputs['Fac'], (0.40, '#000000'), (0.72, '#FFE28A'), (0.48, '#8A1E02'), (0.57, '#FF6A10')), p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = strength
    return m


def room():
    w, h, tall = 768, 1366, 427.0
    scene = rig.reset(view=tall * U, tilt=0)
    for o in [o for o in scene.collection.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o, do_unlink=True)
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.05
    scene.render.film_transparent = False
    cam = scene.camera
    cam.data.type, cam.data.sensor_fit = 'PERSP', 'VERTICAL'
    cam.data.sensor_height = cam.data.sensor_width = 36
    cam.location = V(0, -640, 10)
    cam.rotation_euler = (math.radians(90), 0, 0)
    cam.data.lens = 18 / (tall / 2 / 640)
    cam.data.shift_y = -10 / tall
    iron, gold, wood = metals()
    rng = L.seeded(11)
    stones = [worked(*c, edge='#C79A74', rough=0.72, coat=0.1, relief='pebble', strength=0.3, scale=0.35, wear=0.5, soot='#120807')
              for c in (('#33241E', '#5C463A', '#7A6150'), ('#2C1F1B', '#4E3A32', '#6C5446'), ('#3C2A20', '#6A5040', '#8A6C54'))]
    pale = worked('#4A3428', '#8A6A50', '#B08C6A', edge='#F0C898', rough=0.62, coat=0.15, relief='pebble', strength=0.3, scale=0.35, wear=0.7, soot='#1A0B08')
    dark = rig.material('dark', '#0D0605', rough=1.0)

    R, SPRING = 70, 66

    def inside(x, z):
        return (abs(x) < R + 4 and z < SPRING) or math.hypot(x, z - SPRING) < R + 4

    def block(x0, x1, z0, z1, depth=0):
        corners = [(x, z) for x in (x0, (x0 + x1) / 2, x1) for z in (z0, (z0 + z1) / 2, z1)]
        hit = sum(inside(*c) for c in corners)
        if hit == 9:
            return
        if hit and depth < 2:
            xm, zm = (x0 + x1) / 2, (z0 + z1) / 2
            for a in ((x0, xm), (xm, x1)):
                for b in ((z0, zm), (zm, z1)):
                    block(*a, *b, depth + 1)
            return
        if hit > 5:
            return
        box(x1 - x0 - 1.4, 16, z1 - z0 - 1.4, stones[rng.randrange(3)], at=((x0 + x1) / 2, 2 + rng.random() * 4, (z0 + z1) / 2),
            rot=(0, rng.uniform(-0.6, 0.6), 0), bevel=2.6)
    z = FLOOR
    row = 0
    while z < 225:
        hh = 23 + rng.random() * 8
        x = -160 - (row % 2) * 18
        while x < 160:
            ww = 28 + rng.random() * 24
            block(x, x + ww, z, z + hh)
            x += ww
        z += hh
        row += 1
    box(420, 4, 320, dark, at=(0, 14, 80), bevel=0).hide_render = True  # mortar shows through the hearth: left out
    # the arch: heavy wedges, every other one proud, and piers of the same stone
    n = 15
    for i in range(n):
        a = math.pi * (i + 0.5) / n
        key = i == n // 2
        o = box(26 if not key else 36, 30 if not key else 38, 2 * (R + 13) * math.sin(math.pi / n / 2) - 1.0, pale if i % 2 or key else stones[2],
                at=(math.cos(a) * (R + 13 + (5 if key else 0)), -6 - (3 if i % 2 else 0), SPRING + math.sin(a) * (R + 13 + (5 if key else 0))),
                rot=(0, -math.degrees(a), 0), bevel=2.4)
    for s in (-1, 1):
        z, i = FLOOR, 0
        while z < SPRING - 4:
            hh = (SPRING - FLOOR) / 5
            box(28 + (4 if i % 2 else 0), 32, hh - 1.2, pale if i % 2 else stones[2], at=(s * (R + 13), -6, z + hh / 2), bevel=2.6)
            z += hh
            i += 1
        box(38, 40, 9, pale, at=(s * (R + 13), -8, SPRING - 1), bevel=2.4)
        # an iron basket of fire on each pier, just above eye level
        at = (s * (R + 38), -20, 62)
        tube([(at[0], 0, 34), (at[0], -14, 36), (at[0], -20, 48)], 2.4, iron)
        smooth_lathe([(3, -14), (8, -11), (12, -2), (14, 6), (12.5, 6), (10, -2), (0.1, -9)], iron, at=at)
        for q in range(9):
            b = math.tau * q / 9
            ball(5, coals(4.5, 1.4) if q == 0 else bpy.data.materials['coal'], at=(at[0] + 7 * math.cos(b), at[1] + 7 * math.sin(b), at[2] + 5 + q % 3), detail=2)
        light('POINT', (at[0], -40, 88), 34, '#FF9A40', size=6)
    # the crest on the keystone: a gold hammer sign round a ruby
    cz = SPRING + R + 18
    cyl(13, 5, gold, at=(0, -27, cz), rot=(90, 0, 0), bevel=1.6)
    torus(13, 1.6, gold, at=(0, -30, cz), rot=(90, 0, 0))
    L.set_gem(7, 8, rig.gem('ruby', '#E5203F', glow=0.35), gold, at=(0, -31, cz), sides=10)

    # inside: a deep dark throat, the hearth at its foot
    deep = worked('#120907', '#25130E', '#38201A', rough=0.95, coat=0, relief='pebble', strength=0.3, scale=0.35, wear=0.2, soot='#050202')
    rng2 = L.seeded(3)
    z = FLOOR
    while z < 170:
        x = -110
        while x < 110:
            ww = 26 + rng2.random() * 16
            box(ww - 1, 8, 21, deep, at=(x + ww / 2, 96, z + 11), bevel=2.4)
            x += ww
        z += 22
    for s in (-1, 1):
        box(8, 100, 260, deep, at=(s * 92, 52, 40), bevel=1)
    box(150, 66, 26, stones[0], at=(0, 40, FLOOR + 13), bevel=4)
    for i in range(7):
        box(20.5, 14, 24, pale if i % 2 else stones[2], at=(-66 + i * 22, 2, FLOOR + 12), bevel=2.4)
    fire = coals()
    for i in range(170):
        x = rng.uniform(-70, 70)
        ball(rng.uniform(4, 8.5), fire, at=(x, rng.uniform(12, 70), FLOOR + 25 + 11 * (1 - (x / 74) ** 2) + rng.uniform(-3, 4)), detail=2,
             scale=(rng.uniform(0.8, 1.3), 1, rng.uniform(0.6, 0.9)), rot=(rng.uniform(0, 90), rng.uniform(0, 90), 0))
    for i in range(10):
        cyl(1.7, 22, iron, at=(-67 + i * 14.9, -5, FLOOR + 34), bevel=0.5)
        ball(2.8, iron, at=(-67 + i * 14.9, -5, FLOOR + 46), detail=3)
    box(142, 3.4, 3.4, iron, at=(0, -5, FLOOR + 40), bevel=1)
    light('AREA', (0, 36, FLOOR + 50), 210, '#FF7A1E', size=120, size_y=50, to=(0, 40, 160))
    light('AREA', (0, 0, FLOOR + 40), 130, '#FF8A2A', size=120, size_y=20, to=(0, -160, FLOOR)).visible_glossy = False

    # chains from the dark above, hooks on two of them
    for x, y, end, hook in ((-50, -26, 104, True), (47, -22, 126, True), (-101, -30, 118, False), (102, -34, 104, True)):
        z = 216
        i = 0
        while z > end:
            torus(3.5, 1.05, iron, at=(x + math.sin(z * 0.03) * 0.6, y, z), rot=(90, 0, 0) if i % 2 else (90, 0, 90), scale=(1, 1.5, 1))
            z -= 7.6
            i += 1
        if hook:
            tube([(x, y, z + 4), (x, y, z - 3), (x + 5, y, z - 9), (x, y, z - 15), (x - 6, y, z - 10)], 1.7, iron, radii=[1, 1.1, 1.2, 1, 0.4])

    # floor: big flags, and gold running to both sides in cut channels
    flags = [worked(*c, edge='#A87850', rough=0.45, coat=0.35, relief='pebble', strength=0.2, scale=0.3, wear=0.5, soot='#0E0605')
             for c in (('#2A1C17', '#4A362C', '#64493A'), ('#241814', '#3E2D25', '#584032'))]
    molten = liquid(1.5)
    y = 0
    r = 0
    while y > -420:
        d = 34 + rng.random() * 12
        for lane, end in ((-200, -71), (-53, 53), (71, 200)):
            x = lane
            while x < end - 1:
                ww = min(end - x, (30 if r % 2 and x == lane else 40) + rng.random() * 20)
                if end - x - ww < 14:
                    ww = end - x
                box(ww - 1.6, d - 1.6, 8, flags[rng.randrange(2)], at=(x + ww / 2, y - d / 2, FLOOR - 4 + rng.random()), bevel=2)
                x += ww
        y -= d
        r += 1
    for s in (-1, 1):
        box(10, 420, 2, molten, at=(s * 62, -210, FLOOR - 1.6), bevel=0.6)
        for q in (-8, 8):
            for j in range(12):
                box(6, 34, 8, stones[(j + q) % 3], at=(s * 62 + q, -18 - j * 35, FLOOR - 0.6), bevel=2)
        light('AREA', (s * 62, -120, FLOOR + 4), 46, '#FF9A30', size=8, size_y=200, to=(s * 62, -120, 200)).visible_glossy = False
    box(500, 440, 2, dark, at=(0, -200, FLOOR - 9), bevel=0)

    # left: an anvil with ingots, right: a quench barrel with tools
    box(34, 26, 24, wood, at=(-92, -62, FLOOR + 12), bevel=3)
    box(24, 14, 9, iron, at=(-92, -62, FLOOR + 28), bevel=2, taper=(0.7, 0.8))
    box(38, 16, 9, iron, at=(-90, -62, FLOOR + 37), bevel=2)
    cyl(5, 18, iron, at=(-68, -62, FLOOR + 38), rot=(0, 90, 0), r2=1, bevel=0.5)
    for i, (x, zz) in enumerate(((-100, 44), (-90, 44), (-95, 49.5))):
        box(9, 18, 5, gold, at=(x, -62, FLOOR + zz), bevel=1, taper=(0.75, 0.88), rot=(0, 0, 8))
    smooth_lathe([(15, 0), (18, 12), (18.4, 20), (17, 34), (15.4, 34), (16, 26), (0.1, 26)], wood, at=(93, -60, FLOOR))
    for zz in (7, 28):
        torus(18.2, 1.3, iron, at=(93, -60, FLOOR + zz))
    for i, (x, a) in enumerate(((86, -12), (95, 4), (101, 10))):
        cyl(1.8, 60, wood if i % 2 else iron, at=(x + math.sin(math.radians(a)) * 28, -60, FLOOR + 52), rot=(0, a, 0))
        ball(4.4, iron if i % 2 else gold, at=(x + math.sin(math.radians(a)) * 58, -60, FLOOR + 82), detail=3, scale=(1.5, 1, 0.8) if i % 2 else (1, 1, 1))

    light('AREA', (-150, -330, 260), 130, '#FFDCB0', size=60, to=(0, -20, 40))
    light('AREA', (230, -200, 160), 60, '#8CD6FF', size=80, to=(30, -20, 60))
    scene.cycles.sample_clamp_indirect = 3
    img = E.shot(w, h, 26).convert('RGB')
    # the glow of the hearth in the air, and a calm dark middle for what is cast here
    hot = img.point(lambda v: max(0, v - 150) * 2)
    halo = hot.filter(ImageFilter.GaussianBlur(26)).point(lambda v: int(v * 0.6))
    from PIL import ImageChops
    img = ImageChops.screen(img, halo)
    calm = Image.new('L', (w, h), 0)
    ImageDraw.Draw(calm).ellipse((w / 2 - 200, 330, w / 2 + 200, 800), fill=165)
    img = Image.composite(Image.new('RGB', (w, h), '#190B07'), img, calm.filter(ImageFilter.GaussianBlur(70)))
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    fall = 1 - 0.62 * np.clip(np.hypot((xx - w / 2) / (w * 0.72), (yy - h * 0.52) / (h * 0.62)) - 0.42, 0, 1) ** 1.2
    img = Image.fromarray(np.clip(np.array(img) * fall[..., None], 0, 255).astype(np.uint8))
    E.write(ImageEnhance.Color(img).enhance(1.1), 'legendary_room', 150_000, 82)


# ---------------------------------------------------------------- mould and metal
def flat_scene(view=200, tilt=-24):
    """Something lying on the floor, seen from high above: it is built upright and looked at from a little below."""
    scene = rig.reset(view=view * U, tilt=tilt)
    scene.view_settings.exposure = 0.1
    return scene


def hammer_outline(grow=0.0):
    """A plain sledge: two flared faces, a swelling grip, a round foot."""
    g = grow
    half = [(9 + g, 8 - g), (8 + g, -8), (7.6 + g, -34), (10 + g, -52), (11.6 + g, -60), (9 + g, -67 - g), (4, -70 - g)]
    right = [(28, 8 - g), (33, 2 - g), (49 + g, 2 - g), (51 + g, 12), (51 + g, 48), (49 + g, 58 + g), (33, 58 + g), (28, 52 + g)]
    pts = [(-x, z) for x, z in half[::-1]] + [(-x, z) for x, z in right] + [(x, z) for x, z in right[::-1]] + half
    return pts


def gates(half, top):
    """From the spout the gold parts and enters the head by two gates."""
    arms = []
    for q in (-1, 1):
        pts = [(q * -2, 74), (q * 15, 72), (q * (24 - half), 50), (q * (24 + half), 50), (q * 20, 81), (q * -2, 83)]
        arms.append(pts if q < 0 else pts[::-1])
    cup = [(-10, 72), (10, 72), (13, 80), (13, top), (-13, top), (-13, 80)]
    return [cup, *arms]


def mould_parts():
    iron, gold, wood = metals()
    planks = worked('#2E150A', '#6E3A1C', '#99602E', edge='#D89A58', grain='x', rough=0.4, coat=0.4, strength=0.16, scale=0.7)
    sand = worked('#1A0F0A', '#4C3120', '#5C3D27', edge='#D09A60', rough=0.95, coat=0, relief='fine', strength=0.5, scale=1.6, wear=0.9, reach=10, soot='#0C0504')
    s = box(134, 26, 160, sand, at=(0, 0, 7), bevel=1)
    # the cutters are stepped so that the hollow has a sloping, moulded wall
    cuts = [extrude(hammer_outline(2.2), 8, sand, at=(0, -13, 0), bevel=0), extrude(hammer_outline(0), 30, sand, at=(0, -13, 0), bevel=0),
            *[extrude(g, 22 + i * 0.4, sand, at=(0, -13, 0), bevel=0) for i, g in enumerate(gates(3.4, 96))]]
    L.carve(s, cuts)
    box(156, 34, 11, planks, at=(0, -1, -78), bevel=2)
    for q in (-1, 1):
        box(11, 34, 172, wood, at=(q * 72, -1, 4), bevel=2)
        box(64, 34, 9, planks, at=(q * 46, -1, 87), bevel=2)
        for zz in (-1, 1):  # iron corners with studs
            box(24, 37, 3.4, iron, at=(q * 67, -1, 4 + zz * 87.4), bevel=1)
            box(3.4, 37, 24, iron, at=(q * 77.6, -1, 4 + zz * 76), bevel=1)
            extrude([(0, 0), (-q * 26, 0), (-q * 22, -zz * 9), (-q * 11, -zz * 11), (-q * 9, -zz * 22), (0, -zz * 26)][:: 1 if q * zz > 0 else -1],
                    3, iron, at=(q * 78.5, -19, 4 + zz * 88.5), bevel=0.8)
            for a, b in ((-19, -5), (-6, -6), (-5, -19)):
                ball(2.0, gold, at=(q * (78.5 + a), -21, 4 + zz * (88.5 + b)), detail=3)
        torus(8, 1.8, iron, at=(q * 81, -4, 8), rot=(0, 90, 0), scale=(1, 0.8, 1))
        box(4, 12, 22, iron, at=(q * 78.5, -8, 8), bevel=1)
        # the spout the gold comes down
        box(5, 24, 34, iron, at=(q * 15.6, -6, 90), bevel=1.5)
        ball(3, gold, at=(q * 15.6, -19, 102), detail=3)
    box(28, 6, 40, iron, at=(0, 6, 90), bevel=1)


def mould():
    flat_scene()
    mould_parts()
    light('AREA', (0, -70, 170), 26, '#FFB054', size=60, to=(0, 0, 0))
    E.write(E.dress(E.shot(640, 640), px=2.2, colour=1.1), 'legendary_mould', 130_000)


def liquid(strength=0.92):
    m = rig.material('melt', '#A8440A', rough=0.18, metal=0.2)
    n, l, p = L._nodes(m)
    t = n.new('ShaderNodeTexNoise')
    t.inputs['Scale'].default_value = 1.5
    t.inputs['Detail'].default_value = 2.5
    t.inputs['Distortion'].default_value = 1.6
    l.new(L._coords(n, l, (1, 1, 0.75)), t.inputs['Vector'])
    ao = n.new('ShaderNodeBevel')
    ao.samples, ao.inputs['Radius'].default_value = 6, 7 * U
    geo = n.new('ShaderNodeNewGeometry')
    dot = n.new('ShaderNodeVectorMath')
    dot.operation = 'DOT_PRODUCT'
    l.new(ao.outputs['Normal'], dot.inputs[0])
    l.new(geo.outputs['True Normal'], dot.inputs[1])
    flow = L._ramp(n, l, t.outputs['Fac'], (0.32, '#E85E08'), (0.70, '#FFF6D0'), (0.44, '#FF9A18'), (0.55, '#FFCE50'))
    l.new(L._mix(n, l, '#C04A04', flow, L._ramp(n, l, dot.outputs['Value'], (0.80, 0.0), (0.995, 1.0))), p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = strength
    b = n.new('ShaderNodeBump')
    b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = 0.5, 0.12
    l.new(t.outputs['Fac'], b.inputs['Height'])
    l.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def pour():
    scene = flat_scene()
    mould_parts()
    for o in scene.collection.objects:
        if o.type in ('MESH', 'CURVE'):
            o.is_holdout = True
    m = liquid()
    # just below the brim, with the bulge a full liquid has
    extrude(hammer_outline(0.4), 12, m, at=(0, -4.4, 0), bevel=3.2)
    for i, g in enumerate(gates(3.8, 104)):
        extrude(g, 12, m, at=(0, -3.8 + i * 0.05, 0), bevel=1.8)
    img = L.bloom(ImageEnhance.Color(E.shot(640, 640)).enhance(1.05), 0.35, radius=0.014, threshold=200)
    E.write(img, 'legendary_pour', 70_000)


def ram():
    scene = rig.reset(view=150 * U, tilt=7)
    scene.view_settings.exposure = 0.2
    iron, gold, wood = metals()
    iron = worked('#0E0C0E', '#242228', '#3A363E', edge='#6A6066', metal=0.85, rough=0.46, relief='hammered', strength=0.6)
    face = worked('#5A5260', '#B0A4A8', '#E0D4D0', edge='#FFFFFF', metal=0.85, rough=0.3, relief='brushed', strength=0.08)
    ruby = rig.gem('ruby', '#E5203F', glow=0.35)
    strip = rig._area((-1.2, -5.2, 5.4), 60, (1.0, 0.95, 0.86), 4.0)
    strip.data.shape, strip.data.size_y = 'RECTANGLE', 0.35
    z0 = -64
    box(46, 40, 120, wood, at=(0, 6, 60), bevel=4)
    for q in (-1, 1):  # long irons down the beam
        box(8, 44, 70, iron, at=(q * 17, 5, 44), bevel=2)
        for k in range(4):
            ball(2.4, gold, at=(q * 17, -18, 18 + k * 15), detail=3)
    # the head: a waisted block, wide at the face
    prof = [(-57, 0), (-60, 5), (-60, 16), (-52, 24), (-48, 34), (-50, 44), (-44, 52), (-28, 58), (28, 58), (44, 52), (50, 44), (48, 34), (52, 24), (60, 16), (60, 5), (57, 0)]
    extrude([(x, z0 + 7 + z) for x, z in prof][::-1], 74, iron, at=(0, 0, 0), bevel=1.4)
    box(112, 70, 9, face, at=(0, 0, z0 + 5), bevel=3)
    for zz, wide in ((z0 + 23, 124), (z0 + 57, 104)):
        box(wide - 4 if zz < -20 else wide - 2, 79, 7, gold, at=(0, 0, zz), bevel=2)
    # a gold sun with a ruby on the cheek, scrolls beside it
    c = (0, -38.5, z0 + 40)
    extrude([((14.5 if i % 2 else 11) * math.cos(math.tau * i / 24), (14.5 if i % 2 else 11) * math.sin(math.tau * i / 24)) for i in range(24)], 4, gold, at=c, bevel=0.8)
    L.set_gem(7.4, 7.4, ruby, gold, at=(0, -42.5, z0 + 40), sides=10)
    for q in (-1, 1):
        pts = []
        for i in range(22):
            a = i / 21 * 2.2 * math.pi
            k = 6.4 * (1 - i / 30)
            pts.append((q * (28 + k * math.cos(a)), -38.2, z0 + 40 + k * math.sin(a)))
        tube(pts, 1.3, gold, radii=[0.5 + 0.7 * i / 21 for i in range(22)], res=3)
        tube([(q * 18, -38.2, z0 + 40), (q * 25, -38.4, z0 + 33.6), (q * 34, -38.2, z0 + 34)], 1.2, gold, radii=[0.5, 1, 0.5])
        for zz in (z0 + 23, z0 + 57):
            for k in (18, 38):
                ball(2.2, iron, at=(q * k, -39.6, zz), detail=3)
    torus(27, 2.6, gold, at=(0, 4, 0), rot=(0, 0, 0)).location = V(0, 5, 48)
    box(52, 48, 9, gold, at=(0, 5, 0), bevel=2)
    light('AREA', (0, -60, -120), 150, '#FF8A24', size=90, to=(0, 0, 0))   # the hot metal under it
    img = E.dress(E.shot(512, 512), px=2.2, colour=1.1)
    # the beam goes on above the picture: no edge line across it
    E.write(img, 'legendary_ram', 90_000)


def geode():
    # same stone, same camera as art/scene_front.py rest(), so that one can fade into the other
    rig.reset(view=2.36, tilt=11)
    d, f = G.sphere(7)
    p, paint = E.stone(d)
    off = np.abs(d[:, 0] - F.seam_x(np.arctan2(d[:, 2], -d[:, 1])))
    low = (1 - d[:, 2]) / 2
    ragged = G.fbm(d * np.array([1, 1, 0.45]), 5.5, 4, 17)
    # the seam has melted open, wider the lower it is, and the heat follows the cracks
    wide = 0.05 + 0.20 * low + ragged * 0.30
    melt = 1 - G.smooth(-0.05, 0.02, off - np.maximum(wide, 0.03))
    ridge = np.abs(G.fbm(d * F.body(d)[:, None], 3.1, 3, 31))
    crack = (1 - G.smooth(0.0, 0.045, ridge)) * (1 - G.smooth(0.35, 0.95, off + ragged * 0.4))
    rim = (1 - G.smooth(0.0, 0.17, off - np.maximum(wide, 0.03))) * (1 - melt)
    paint.put(rim * 0.85, '#5A2208')
    gold = np.maximum(melt, crack * 0.95)
    paint.put(gold, '#FFB030', rough=0.2)
    core = np.clip(melt * (0.62 + ragged * 0.9), 0, 1)
    paint.emit = G.col('#FF6A08') * (np.maximum(rim * 0.55, gold * 0.75))[:, None] + G.col('#7A6A40') * core[:, None]
    p = p * (1 - 0.055 * melt + 0.03 * melt * low)[:, None]
    G.painted('shell', p, f, paint, G.surface_material(grain=0.3, coat=0.2, emit=2.4), True)
    top = E.dress(E.shot(512, 512), px=2.2, glow=0.4)
    # what the finished hammer stands on: black iron, gold bands, a ruby; the anvil of this forge
    scene = E.scene_for(1)
    scene.camera.data.ortho_scale = 128 * U * 2.1
    iron, gold, wood = metals()
    ruby = rig.gem('ruby', '#E5203F', glow=0.35)
    polished = worked('#3A3238', '#6E6066', '#9A8A88', edge='#FFE8C8', metal=0.85, rough=0.24, relief='brushed', strength=0.05)
    smooth_lathe([(84, -36), (92, -34), (92, -25), (84, -21), (70, -14), (64, -6), (66, 0), (76, 5)], iron, sides=8)
    smooth_lathe([(76, 5), (92, 8), (94, 12), (94, 18), (90, 21), (0.1, 21)], polished, sides=96)
    for rr, zz, t in ((93.6, 9.4, 2.4), (93.6, 20, 2.2), (70, 21.6, 1.5)):
        torus(rr, t, gold, at=(0, 0, zz))
    for i in range(24):
        a = math.tau * (i + 0.5) / 24
        ball(2.6, gold, at=(94.4 * math.cos(a), 94.4 * math.sin(a), 15), detail=3)
    for q in (-1, 0, 1):
        b = math.radians(-90 + q * 45)
        rr = 74 if q else 72
        L.set_gem(7 if q else 10, 6 if q else 9, ruby, gold, at=(rr * math.cos(b), rr * math.sin(b), -13), rot=(-26, 0, q * 45), sides=10)
        L.box(26, 6, 10, gold, at=(90 * math.cos(b), 90 * math.sin(b), -29.5), rot=(0, 0, q * 45), bevel=2)
    light('AREA', (0, -120, -60), 60, '#FF8A24', size=120, to=(0, 0, 0))
    stand = E.dress(E.shot(512, 512), px=2.0)
    page = Image.new('RGBA', (512, 736), (0, 0, 0, 0))
    page.paste(top, (0, 0))
    page.paste(stand.crop((0, 160, 512, 384)), (0, 512))
    E.write(page, 'legendary_geode', 90_000)


def steam():
    """Painted, not rendered: many soft round puffs, bright on top, warm where the forge lights them."""
    s = 512
    rs = np.random.RandomState(8)
    yy, xx = np.mgrid[0:s, 0:s].astype(float)
    dens = np.zeros((s, s))
    shade = np.zeros((s, s))
    puffs = []
    for i in range(80):
        a, r = rs.rand() * math.tau, math.sqrt(rs.rand())
        puffs.append((256 + math.cos(a) * r * 160, 262 + math.sin(a) * r * 150, 40 + rs.rand() * 50 * (1.15 - r)))
    puffs.sort(key=lambda q: -q[1] * 0.2 + rs.rand() * 60)
    for x, y, r in puffs:
        d = np.hypot(xx - x, yy - y) / r
        a = np.clip(1 - d * d, 0, 1) ** 1.3
        lit = np.clip(0.55 + (y - yy) / r * 0.5 + (x - xx) / r * 0.22, 0, 1)
        shade = shade * (1 - a * 0.7) + lit * a * 0.7
        dens = 1 - (1 - dens) * (1 - a * 0.62)
    q = np.stack([xx.ravel() / 90, yy.ravel() / 90, np.zeros(s * s)], 1)
    n = G.fbm(q, 1.0, 5, 4).reshape(s, s)
    dens = np.clip(dens * (1.0 + n * 0.22), 0, 1)
    edge = np.clip(1 - np.hypot((xx - 256) / 236, (yy - 256) / 232), 0, 1)
    dens *= np.clip(edge * 3.4, 0, 1) ** 1.2
    shade = np.clip(shade + n * 0.12, 0, 1).ravel()
    c = G.mix(G.col('#CC9468')[None], G.col('#FFF3DE')[None], shade)
    img = np.dstack([c.reshape(s, s, 3), dens])
    E.write(Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8), 'RGBA').filter(ImageFilter.GaussianBlur(1.2)), 'legendary_steam', 40_000, 74)


if __name__ == '__main__':
    for name in [a for a in sys.argv[1:] if not a.startswith('--')]:
        {'room': room, 'mould': mould, 'pour': pour, 'ram': ram, 'geode': geode, 'steam': steam}[name]()
