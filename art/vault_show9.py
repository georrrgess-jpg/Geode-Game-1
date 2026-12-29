"""Version 9, the opening of the Vault: a hall for every rarity and the pedestals the finds stand on.

    python art/vault_show9.py hall_common hall_rare hall_epic hall_legendary hall_celestial hall_primordial stands [--quick]

One unit is one geode radius. The halls are seen by the camera of art/scene_front.py, whose numbers
src/vault/scenes/roll.ts repeats: the rough geode rests at the origin, 6 units from the eye, 100 design px in
radius, the eye 1.44 units above the floor. So a stone, a pedestal and a skin drawn by the game stand on the floor of any hall.
A phone held upright shows 3.9 units of the width at the geode and 11 at the far end.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import numpy as np  # noqa: E402
from PIL import Image, ImageFilter  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import vault as VA  # noqa: E402
import scene_front as F  # noqa: E402

R = 40  # library units in a geode radius
QUICK = F.QUICK
END = 11.0  # the far wall
SIDE = 3.25  # the rows of columns
ROWS = (0.9, 4.2, 7.5, 10.6)


def u(v):
    return v * R


def lin(c):
    return rig.linear(c)[:3]


# ------------------------------------------------------------------ materials
def stuff(dark, main, light, rough=0.45, metal=0.0, coat=0.2, scale=1.2, bump=0.25, stretch=(1, 1, 1), veins=None, emit=0.0):
    """Stone, wood or metal with grain, stains and small hollows, in object space."""
    m = rig.material('stuff', main, metal=metal, rough=rough, coat=coat)
    n, l = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']
    at = L._coords(n, l, stretch)
    big = n.new('ShaderNodeTexNoise')
    big.inputs['Scale'].default_value, big.inputs['Detail'].default_value = scale, 9.0
    big.inputs['Roughness'].default_value = 0.62
    l.new(at, big.inputs['Vector'])
    col = L._ramp(n, l, big.outputs['Fac'], (0.3, dark), (0.52, main), (0.74, light))
    if veins:
        wave = n.new('ShaderNodeTexNoise')
        wave.noise_type = 'RIDGED_MULTIFRACTAL'
        wave.inputs['Scale'].default_value, wave.inputs['Detail'].default_value = scale * 0.7, 6.0
        l.new(at, wave.inputs['Vector'])
        k = L._ramp(n, l, wave.outputs['Fac'], (0.62, 0.0), (0.82, 1.0))
        col = L._mix(n, l, col, veins, k)
        if emit:
            l.new(L._mix(n, l, '#000000', veins, k), p.inputs['Emission Color'])
            p.inputs['Emission Strength'].default_value = emit
    ao = n.new('ShaderNodeAmbientOcclusion')
    ao.samples = 3
    ao.inputs['Distance'].default_value = 0.5
    col = L._mix(n, l, L._mix(n, l, col, '#0A0406', 0.7), col, L._ramp(n, l, ao.outputs['AO'], (0.3, 0.0), (0.85, 1.0)))
    l.new(col, p.inputs['Base Color'])
    if bump:
        b = n.new('ShaderNodeBump')
        b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = bump, 0.08
        l.new(big.outputs['Fac'], b.inputs['Height'])
        l.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def glassy(deep, main, tip, glow=0.35, rough=0.06):
    """Cut crystal: dark in its heart, bright at the edge, lit a little from inside."""
    m = rig.material('glassy', main, rough=rough, coat=1.0)
    n, l = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']
    lw = n.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.42
    noise = n.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value, noise.inputs['Detail'].default_value = 2.2, 4.0
    noise.inputs['Distortion'].default_value = 1.4
    l.new(L._coords(n, l, (1, 1, 1)), noise.inputs['Vector'])
    face = L._ramp(n, l, noise.outputs['Fac'], (0.32, deep), (0.6, main), (0.78, tip))
    col = L._mix(n, l, face, tip, L._ramp(n, l, lw.outputs['Facing'], (0.45, 0.0), (0.95, 0.8)))
    l.new(col, p.inputs['Base Color'])
    l.new(col, p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = glow
    return m


def lamp(color, strength):
    m = bpy.data.materials.new('lamp')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    e = n.new('ShaderNodeEmission')
    e.inputs['Color'].default_value = rig.linear(color)
    e.inputs['Strength'].default_value = strength
    l.new(e.outputs[0], n['Material Output'].inputs['Surface'])
    return m


def disc_light(stops, strength, radius=2.75):
    """A round light whose colour runs from the middle to the rim."""
    m = lamp('#FFFFFF', strength)
    n, l = m.node_tree.nodes, m.node_tree.links
    e = next(x for x in n if x.type == 'EMISSION')
    c = n.new('ShaderNodeTexCoord')
    g = n.new('ShaderNodeVectorMath')
    g.operation = 'LENGTH'
    l.new(c.outputs['Object'], g.inputs[0])
    k = n.new('ShaderNodeMath')
    k.operation = 'DIVIDE'
    k.inputs[1].default_value = u(radius) * L.U
    l.new(g.outputs['Value'], k.inputs[0])
    l.new(L._ramp(n, l, k.outputs[0], *stops), e.inputs['Color'])
    return m


def area(at, to, energy, color, size):
    """A soft lamp. One at the far end is hidden from polished floors, which would show it as a square."""
    F._area(at, to, energy, color, size)
    bpy.context.scene.collection.objects[-1].visible_glossy = at[1] < 5


def haze(color, amount, ys=(3, 6, 9)):
    """Air: thin veils of light, one behind the other."""
    m = bpy.data.materials.new('haze')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    mix, t, e = n.new('ShaderNodeMixShader'), n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeEmission')
    e.inputs['Color'].default_value = rig.linear(color)
    mix.inputs[0].default_value = amount
    l.new(t.outputs[0], mix.inputs[1])
    l.new(e.outputs[0], mix.inputs[2])
    l.new(mix.outputs[0], n['Material Output'].inputs['Surface'])
    for y in ys:
        o = L.box(u(30), 0.1, u(24), m, at=(0, u(y), u(8)), bevel=0)
        o.visible_shadow = o.visible_diffuse = o.visible_glossy = False


# ------------------------------------------------------------------ the room
def begin(ambient, amb=0.12):
    s = rig.reset(view=4)
    for o in list(s.collection.objects):
        if o.type == 'LIGHT':
            bpy.data.objects.remove(o)
    world = s.world.node_tree.nodes['Background']
    world.inputs['Color'].default_value = rig.linear(ambient)
    for link in list(world.inputs['Color'].links):
        s.world.node_tree.links.remove(link)
    world.inputs['Strength'].default_value = amb
    cam = s.camera
    cam.data.type = 'PERSP'
    cam.data.sensor_fit = 'HORIZONTAL'
    cam.data.sensor_width = 36
    cam.data.lens = 600 / 900 * 36
    cam.data.shift_y = -89 / 900
    cam.location = (0, -6, 1.44)
    cam.rotation_euler = (math.radians(90), 0, 0)
    s.render.film_transparent = False
    s.cycles.max_bounces = 6
    return s


def copies(made, places):
    """The same objects again elsewhere: (dx, dy, turn, mirrored)."""
    from mathutils import Matrix
    for dx, dy, turn, flip in places:
        m = Matrix.Translation((dx, dy, 0)) @ Matrix.Rotation(math.radians(turn), 4, 'Z')
        if flip:
            m = m @ Matrix.Scale(-1, 4, (1, 0, 0))
        for o in made:
            c = o.copy()
            L.link(c)
            c.matrix_world = m @ o.matrix_world
    for o in made:
        bpy.data.objects.remove(o)


def gather(fn):
    before = set(bpy.context.scene.collection.objects)
    fn()
    bpy.context.view_layer.update()
    return [o for o in bpy.context.scene.collection.objects if o not in before]


def rows(fn, ys=ROWS, side=SIDE):
    """A thing built at the origin, facing +x, set up along both sides."""
    copies(gather(fn), [(s * side, y, 0, s > 0) for y in ys for s in (-1, 1)])


def arch(half, spring, thick, deep, mat, y, segments=40, point=0.0):
    """Round, or drawn up to a point: an arch across the hall."""
    pts = []
    for ring in (half, half + thick):
        side = []
        for i in range(segments + 1):
            a = math.pi * i / segments
            x, z = math.cos(a) * ring, spring + math.sin(a) * ring * (1 + point * math.sin(a) ** 3)
            side.append((u(x), u(z)))
        pts += side if ring == half else side[::-1]
    return L.extrude(pts, u(deep), mat, at=(0, u(y), 0), bevel=2)


def tiles(mats, nx=10, y0=-4.8, y1=END, size=1.2, gap=0.03, seed=3):
    rnd = random.Random(seed)
    k = 0
    y = y0
    while y < y1:
        for i in range(-nx, nx + 1):
            m = mats[(i + k) % 2] if len(mats) == 2 else mats[rnd.randrange(len(mats))]
            L.box(u(size - gap), u(size - gap), u(0.2), m, at=(u(i * size), u(y), u(-0.1)), bevel=0.8)
        y += size
        k += 1


def dais(step, rim, top, gem=None, claw=None):
    """Two round steps where the geode lands and the pedestal rises."""
    L.cyl(u(1.75), u(0.12), step, at=(0, 0, u(0.0)), bevel=2, sides=96)
    L.torus(u(1.74), u(0.035), rim, at=(0, 0, u(0.055)))
    L.cyl(u(1.36), u(0.12), step, at=(0, 0, u(0.05)), bevel=2, sides=96)
    L.torus(u(1.33), u(0.02), rim, at=(0, 0, u(0.11)))
    L.cyl(u(1.2), u(0.08), top, at=(0, 0, u(0.085)), bevel=1, sides=96)
    L.torus(u(1.0), u(0.02), rim, at=(0, 0, u(0.125)))
    for k in range(16):
        a = (k + 0.5) / 16 * math.tau
        at = (u(math.cos(a) * 1.55), u(math.sin(a) * 1.55), u(0.07))
        if gem and k % 2:
            L.jewel(u(0.09), u(0.09), gem, at=at, rot=(90, 0, 0))
        else:
            L.ball(u(0.05), rim, at=at, scale=(1, 1, 0.6))


def matt_points():
    """The small lamps light the room, but no polished floor mirrors them."""
    for o in bpy.context.scene.collection.objects:
        if o.type == 'LIGHT' and o.data.type == 'POINT':
            o.visible_glossy = False


def finish(name, mid='#180A04', low=0.34, hue=None, width=1200, samples=28, quality=78):
    matt_points()
    img = F.shoot(width, width * 16 // 15, samples).convert('RGBA')
    img = L.bloom(img, 0.4, 0.014, 215).convert('RGB')
    w, h = img.size
    arr = np.asarray(img).astype(float)
    yy, xx = np.mgrid[0:h, 0:w]
    dx, dy = (xx / w - 0.5) / 0.5, (yy / h - 0.36) / 0.62
    k = np.clip(1.12 - 0.6 * (dx * dx * 0.8 + dy * dy), low, 1.0)[..., None]
    base = np.array([int(mid[i:i + 2], 16) for i in (1, 3, 5)])
    out = (arr * k + base * (1 - k)).clip(0, 255).astype('uint8')
    F.save(Image.fromarray(out).convert('RGBA'), f"scene/{name.replace('hall_', '')}_hall", quality)


# ------------------------------------------------------------------ Common: the timber hall of the workshop
def hall_common():
    begin('#FFD9A8', 0.1)
    m = VA.Mats()
    oak = stuff('#3E1F0D', '#8A4E22', '#C98A48', 0.5, stretch=(3, 3, 0.35), scale=1.6, bump=0.35)
    beam = stuff('#371A0B', '#7A431D', '#B87838', 0.5, stretch=(0.35, 3, 3), scale=1.6, bump=0.35)
    planks = [stuff('#3E1F0D', c, d, 0.36, coat=0.4, stretch=(3, 0.3, 1), scale=1.5, bump=0.2) for c, d in (('#8A4C22', '#BE7B3C'), ('#74401D', '#A96A30'), ('#9A5A2A', '#CC8A46'))]
    brick = [stuff('#3A170C', c, d, 0.85, scale=2.4, bump=0.6) for c, d in (('#8E4A30', '#B26A4A'), ('#7B3C26', '#A05A3C'), ('#9C5A3C', '#C27C58'))]
    rnd = random.Random(4)
    x = -9.0
    while x < 9:
        L.box(u(0.56), u(16.5), u(0.2), planks[rnd.randrange(3)], at=(u(x), u(3.2), u(-0.1)), bevel=1)
        x += 0.6
    for row in range(0, 22):
        z = row * 0.5 + 0.2
        x = -8 + (row % 2) * 0.55
        while x < 8:
            if (x ** 2 + (z - 2.5) ** 2) > 2.75 ** 2 or z < 0:
                L.box(u(1.04), u(0.4), u(0.44), brick[rnd.randrange(3)], at=(u(x), u(END + rnd.uniform(-0.03, 0.03)), u(z)), bevel=2.2)
            x += 1.1
    # a round window with the evening behind it
    L.cyl(u(2.75), u(0.1), disc_light(((0.0, '#FFF3C8'), (0.45, '#FFCB6B'), (0.8, '#F08A2C'), (1.0, '#A8481A')), 1.15), at=(0, u(END + 0.25), u(2.5)), rot=(90, 0, 0), sides=72, bevel=0)
    VA.hoop(u(2.72), u(0.2), oak, (0, u(END - 0.2), u(2.5)))
    VA.hoop(u(2.5), u(0.06), m.brass, (0, u(END - 0.25), u(2.5)))
    for a in range(0, 180, 45):
        L.box(u(5.2), u(0.12), u(0.12), oak, at=(0, u(END - 0.05), u(2.5)), rot=(0, a, 0), bevel=1)
    VA.hoop(u(1.1), u(0.08), oak, (0, u(END - 0.08), u(2.5)))

    def post():
        L.box(u(0.62), u(0.62), u(5.6), oak, at=(0, 0, u(2.8)), bevel=4)
        for z in (0.25, 1.9, 4.6):
            L.box(u(0.7), u(0.7), u(0.2), m.dark, at=(0, 0, u(z)), bevel=1.6)
            for dx in (-0.22, 0.22):
                L.ball(u(0.05), m.brass, at=(u(dx), u(-0.36), u(z)))
        # a lantern on an arm
        L.tube([(u(0.3), 0, u(4.1)), (u(0.8), 0, u(4.15)), (u(0.8), 0, u(3.75))], u(0.05), m.dark, smooth=False)
        L.ball(u(0.2), L.glow('#FFB23A', 4.0), at=(u(0.8), 0, u(3.35)), scale=(1, 1, 1.3))
        for dz in (-0.33, 0.33):
            L.cyl(u(0.28), u(0.1), m.brass, at=(u(0.8), 0, u(3.35 + dz)), bevel=1.6)
        L.cyl(u(0.22), u(0.22), m.brass, at=(u(0.8), 0, u(3.76)), r2=u(0.05), bevel=1)
        for a in range(4):
            c, s = math.cos(a * math.pi / 2 + 0.78) * 0.24, math.sin(a * math.pi / 2 + 0.78) * 0.24
            L.tube([(u(0.8 + c), u(s), u(3.02)), (u(0.8 + c), u(s), u(3.68))], u(0.025), m.brass, smooth=False)
    rows(post)
    for y in ROWS:
        arch(SIDE - 0.1, 4.9, 0.5, 0.5, beam, y, point=-0.25)
        L.box(u(9), u(0.5), u(0.5), beam, at=(0, u(y), u(8.0)), bevel=3)
        for s in (-1, 1):
            F._point((s * 2.8, y - 0.4, 3.3), 420, '#FFB45A', 0.3)
    for k in range(-5, 6):
        L.box(u(0.62), u(16), u(0.2), planks[k % 3], at=(u(k * 0.95), u(4), u(8.4)), bevel=1)
    # shelves, casks and crates along the walls
    for s in (-1, 1):
        L.box(u(0.3), u(16), u(12), beam, at=(s * u(6.2), u(3.5), u(5)), bevel=1)
        for k, y in enumerate((2.6, 5.8, 9.0)):
            if (k + (s > 0)) % 2:
                for i, (dx, z) in enumerate(((0, 0.75), (0.2, 2.1))):
                    L.lathe([(u(0.5), u(-0.7)), (u(0.68), 0), (u(0.5), u(0.7))], oak, at=(s * u(4.7 + dx), u(y), u(z)), rot=(90, 0, 0), bevel=0)
                    for q in (-0.45, 0.45):
                        L.torus(u(0.6), u(0.02), m.brass, at=(s * u(4.7 + dx), u(y + q), u(z)), rot=(90, 0, 0))
            else:
                L.box(u(1.3), u(1.2), u(1.1), planks[k], at=(s * u(4.7), u(y), u(0.56)), bevel=3)
                L.box(u(0.9), u(0.9), u(0.8), planks[(k + 1) % 3], at=(s * u(4.6), u(y), u(1.55)), rot=(0, 0, 14), bevel=3)
                for i in range(4):
                    L.crystal(u(rnd.uniform(0.5, 0.8)), u(0.16), (m.aqua, m.amber, m.sapphire, m.rose)[i], at=(s * u(4.3 + i * 0.2), u(y - 0.3), u(1.9)), rot=(0, rnd.uniform(-30, 30), 0))
    dais(stuff('#3A2A20', '#7C6250', '#A98D74', 0.7, scale=3, bump=0.5), m.brass, stuff('#3E1F0D', '#7A431D', '#B87838', 0.35, stretch=(3, 0.4, 1), scale=1.4))
    haze('#FFB866', 0.02)
    area((-4, -4, 7), (0, 0, 1), 420, '#FFE2B8', 3)
    area((3, -5, 6), (0, 3, 0), 160, '#FFC98A', 4)
    area((0, END - 0.6, 2.5), (0, 0, 0.8), 495, '#FFB95A', 3)
    finish('hall_common', '#1C0C05')


# ------------------------------------------------------------------ Rare: the palace of blue glass
def hall_rare():
    begin('#9CD0FF', 0.14)
    m = VA.Mats()
    silver = stuff('#5F7896', '#BFD6EA', '#F2FBFF', 0.2, metal=0.9, scale=2, bump=0.08)
    glass = glassy('#0A2A80', '#2378E8', '#9FE0FF', 0.3)
    pale = glassy('#1C6FD8', '#7CCBFF', '#F4FDFF', 0.85)
    floor = [stuff('#0C2656', '#1B4C96', '#3E86D0', 0.12, coat=0.8, scale=1.1, bump=0.05, veins='#8CD0FF'), stuff('#06183C', '#0F2F68', '#1F569C', 0.12, coat=0.8, scale=1.1, bump=0.05, veins='#4F9CE8')]
    wall = stuff('#0A1D44', '#173C78', '#2B62AC', 0.5, scale=1.4, bump=0.3)
    tiles(floor)
    L.box(u(20), u(0.3), u(16), wall, at=(0, u(END + 0.4), u(6)))
    L.cyl(u(2.75), u(0.1), disc_light(((0.0, '#FFFFFF'), (0.35, '#C8F0FF'), (0.7, '#56B2FF'), (1.0, '#1B56C0')), 1.05), at=(0, u(END + 0.15), u(2.5)), rot=(90, 0, 0), sides=72, bevel=0)
    # a rose of cut glass before the light
    for ring, count, size, mat in ((0.85, 8, 0.42, pale), (1.65, 16, 0.4, glass), (2.35, 24, 0.3, pale)):
        for k in range(count):
            a = (k + 0.5 * (count == 16)) / count * math.tau
            L.jewel(u(size), u(size * 1.25), mat, at=(u(math.cos(a) * ring), u(END - 0.05), u(2.5 + math.sin(a) * ring)), rot=(0, 90 - math.degrees(a), 0), sides=6)
    for r, t in ((2.78, 0.16), (2.0, 0.06), (1.22, 0.06), (0.42, 0.07)):
        VA.hoop(u(r), u(t), silver, (0, u(END - 0.16), u(2.5)))

    def column():
        L.crystal(u(5.4), u(0.42), glass, at=(0, 0, u(0.3)), tip=0.001, sides=6)
        for z, r in ((0.12, 0.62), (0.42, 0.52), (5.35, 0.5), (5.62, 0.62)):
            L.cyl(u(r), u(0.24), silver, at=(0, 0, u(z)), bevel=2, sides=6)
        for z in (2.0, 3.7):
            L.torus(u(0.45), u(0.05), silver, at=(0, 0, u(z)))
        for i, (a, h) in enumerate(((20, 1.5), (100, 1.0), (-70, 1.2), (-150, 0.9), (170, 1.3))):
            c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
            L.crystal(u(h), u(0.19), pale if i % 2 else glass, at=(u(c * 0.5), u(s * 0.5), 0), rot=(s * -16, c * 16, 0))
    rows(column)
    for y in ROWS:
        arch(SIDE - 0.25, 5.7, 0.26, 0.4, silver, y, point=0.35)
        arch(SIDE + 0.01, 5.7, 0.16, 0.2, glass, y, point=0.35)
    rnd = random.Random(2)
    for i in range(34):
        x, y = rnd.uniform(-3.2, 3.2), rnd.uniform(2.5, 10)
        L.crystal(u(rnd.uniform(0.5, 1.5)), u(rnd.uniform(0.08, 0.17)), pale if i % 3 else glass, at=(u(x), u(y), u(rnd.uniform(8.2, 9.2) - abs(x) * 0.5)), rot=(180, 0, 0), tip=0.6)
    for s in (-1, 1):
        L.box(u(0.3), u(17), u(14), wall, at=(s * u(5.8), u(3), u(6)))
        for y in (2.5, 5.8, 9.0):
            L.box(u(0.1), u(1.5), u(4.2), lamp('#3E9CFF', 0.7), at=(s * u(5.6), u(y), u(2.8)), bevel=0)
            F._point((s * 4.4, y, 2.4), 260, '#5FB4FF', 0.5)
    dais(stuff('#1A3C78', '#4C86C8', '#A8D8FF', 0.2, scale=2, bump=0.1, veins='#E4F8FF'), silver, floor[1], m.sapphire)
    haze('#6FB8FF', 0.018)
    area((-4, -4, 7), (0, 0, 1), 340, '#E8F6FF', 3)
    area((4, -2, 5), (0, 3, 1), 160, '#6FB0FF', 3)
    area((0, END - 0.7, 2.5), (0, 0, 0.6), 440, '#8CD4FF', 3)
    finish('hall_rare', '#050E24')


# ------------------------------------------------------------------ Epic: a cathedral grown inside an amethyst
def cluster(mats, rnd, n, long, r, spread, base=(0, 0, 0), down=False):
    for i in range(n):
        a = rnd.uniform(0, math.tau)
        q = math.sqrt(rnd.random())
        lean = 34 * q
        length = long * (1 - 0.55 * q) * rnd.uniform(0.75, 1.1)
        x, y = math.cos(a) * q * spread, math.sin(a) * q * spread
        L.crystal(u(length), u(r * rnd.uniform(0.7, 1.2)), mats[rnd.randrange(len(mats))], at=(u(base[0] + x), u(base[1] + y), u(base[2])),
                  rot=((180 if down else 0) - lean * math.sin(a), lean * math.cos(a), 0))


def hall_epic():
    begin('#D9B4FF', 0.12)
    m = VA.Mats()
    rock = stuff('#1E1026', '#4A3354', '#7C5E86', 0.75, scale=1.8, bump=0.9)
    deep = glassy('#2A0A5C', '#7A2FD8', '#D9A0FF', 0.26)
    mid = glassy('#4A128C', '#A44CF2', '#F0D0FF', 0.36)
    pale = glassy('#7A35C8', '#C98AFF', '#FFF0FF', 0.5)
    floor = [stuff('#1C0C30', '#3E1F62', '#6B3C98', 0.14, coat=0.8, scale=1.0, bump=0.06, veins='#B56CFF'), stuff('#140822', '#2C1448', '#4E2A74', 0.14, coat=0.8, scale=1.0, bump=0.06, veins='#8A48D8')]
    tiles(floor)
    rnd = random.Random(11)
    # the heart: half a geode as high as the hall, crystals pointing to its middle, light deep inside
    L.box(u(24), u(0.4), u(18), rock, at=(0, u(END + 1.4), u(6)))
    L.cyl(u(1.5), u(0.1), disc_light(((0.0, '#FFFFFF'), (0.35, '#F6D6FF'), (0.75, '#C46BFF'), (1.0, '#8A30E0')), 1.2, 1.5), at=(0, u(END + 1.0), u(2.6)), rot=(90, 0, 0), sides=64, bevel=0)
    for ring, count, long, r, mat in ((1.75, 26, 0.75, 0.17, pale), (2.25, 32, 0.95, 0.2, mid), (2.8, 34, 1.05, 0.24, deep)):
        for k in range(count):
            a = (k + rnd.uniform(-0.3, 0.3)) / count * math.tau
            L.crystal(u(long * rnd.uniform(0.7, 1.25)), u(r * rnd.uniform(0.8, 1.2)), mat,
                      at=(u(math.cos(a) * ring), u(END + 0.9 - (ring - 1.75) * 0.5), u(2.6 + math.sin(a) * ring)), rot=(32, -90 - math.degrees(a), 0))
    for r, t, c in ((3.0, 0.2, '#E8D4F0'), (3.3, 0.18, '#8E6AA8'), (3.6, 0.2, '#D8B8E8'), (3.95, 0.3, '#54406A')):
        VA.hoop(u(r), u(t), stuff('#30203C', c, '#FFFFFF', 0.4, scale=3, bump=0.3), (0, u(END + 0.35 - (r - 3) * 0.3), u(2.6)))

    def pillar():
        cluster((deep, deep, mid), rnd, 13, 5.2, 0.34, 0.62)
        cluster((mid, pale), rnd, 12, 1.5, 0.17, 0.95)
    rows(pillar)

    def hang():
        cluster((deep, mid), rnd, 12, 3.6, 0.3, 0.8, (0, 0, 9.4), True)
    rows(hang)
    for y in ROWS:
        for k in range(26):
            a = math.pi * (k + 0.5) / 26
            L.crystal(u(rnd.uniform(0.5, 1.15)), u(0.2), (deep, mid, deep, pale)[rnd.randrange(4)], at=(u(math.cos(a) * 3.9), u(y + rnd.uniform(-0.2, 0.2)), u(5.0 + math.sin(a) * 4.2)), rot=(rnd.uniform(-12, 12), -90 - math.degrees(a) + rnd.uniform(-14, 14), 0))
        arch(3.8, 5.0, 0.6, 0.7, rock, y, point=0.12)
    for s in (-1, 1):
        L.box(u(0.3), u(17), u(14), rock, at=(s * u(5.6), u(3), u(6)))
        for y in (2.6, 5.9, 9.1):
            F._point((s * 4.3, y, 1.0), 330, '#B45CFF', 0.4)
            F._point((s * 3.0, y, 6.0), 160, '#8A4CFF', 0.6)
    dais(stuff('#2A1838', '#6A4A86', '#B894D8', 0.3, scale=2, bump=0.2, veins='#E8C8FF'), m.gold, floor[1], m.amethyst)
    haze('#B070FF', 0.02)
    area((-4, -4, 7), (0, 0, 1), 360, '#F8E8FF', 3)
    area((4, -3, 5), (0, 3, 1), 160, '#FF9AE8', 3)
    area((0, END - 0.4, 2.6), (0, 0, 0.6), 495, '#D49CFF', 3)
    finish('hall_epic', '#0E0418')


# ------------------------------------------------------------------ Legendary: the treasury of the sun
def hall_legendary():
    begin('#FFDFA0', 0.34)
    m = VA.Mats()
    gold = stuff('#8A4A08', '#F2AE2C', '#FFE690', 0.2, metal=0.95, coat=0.4, scale=2, bump=0.1)
    old = stuff('#5A2A06', '#C07A1C', '#F0B848', 0.32, metal=0.9, scale=2.6, bump=0.25)
    red = stuff('#4A0510', '#A0142A', '#D83A44', 0.7, scale=1.2, bump=0.12, stretch=(3, 3, 0.4))
    marble = [stuff('#4A0C12', '#8A1C22', '#B8403A', 0.1, coat=0.9, scale=0.9, bump=0.03, veins='#FFC878'), stuff('#1E0A08', '#3E1712', '#6A2A1E', 0.1, coat=0.9, scale=0.9, bump=0.03, veins='#D88A3C')]
    tiles(marble)
    L.box(u(20), u(0.4), u(18), stuff('#2A0A08', '#5E1A14', '#8E3020', 0.6, scale=1.2, bump=0.3), at=(0, u(END + 0.5), u(6)))
    # the sun
    L.cyl(u(1.75), u(0.1), disc_light(((0.0, '#FFFFFF'), (0.4, '#FFF2B0'), (0.8, '#FFC53A'), (1.0, '#F08A10')), 1.35, 1.75), at=(0, u(END - 0.1), u(2.5)), rot=(90, 0, 0), sides=72, bevel=0)
    VA.hoop(u(1.78), u(0.14), gold, (0, u(END - 0.2), u(2.5)))
    for k in range(32):
        a = k / 32 * math.tau
        long = (1.5, 0.75, 1.1, 0.75)[k % 4]
        w = 0.2 if k % 2 == 0 else 0.13
        L.extrude([(u(-w), 0), (u(w), 0), (0, u(long))], u(0.12), gold if k % 2 == 0 else old, at=(u(math.cos(a) * 1.9), u(END - 0.15), u(2.5 + math.sin(a) * 1.9)), rot=(0, 90 - math.degrees(a), 0), bevel=1.2)
        if k % 4 == 0:
            L.set_gem(u(0.13), u(0.16), m.ruby, gold, at=(u(math.cos(a) * 1.78), u(END - 0.4), u(2.5 + math.sin(a) * 1.78)), claws=4)

    def column():
        L.cyl(u(0.36), u(4.9), gold, at=(0, 0, u(2.75)), bevel=0, sides=40)
        for k in range(14):
            a = k / 14 * math.tau
            L.cyl(u(0.07), u(4.7), gold, at=(u(math.cos(a) * 0.38), u(math.sin(a) * 0.38), u(2.75)), bevel=0, sides=10)
        L.box(u(1.15), u(1.15), u(0.3), old, at=(0, 0, u(0.15)), bevel=2)
        for z, r, t in ((0.4, 0.5, 0.11), (0.58, 0.43, 0.06), (5.1, 0.45, 0.07), (5.3, 0.52, 0.1)):
            L.torus(u(r), u(t), gold, at=(0, 0, u(z)))
        for k in range(8):
            a = k / 8 * math.tau
            L.extrude([(u(-0.16), 0), (u(0.16), 0), (u(0.2), u(0.36)), (0, u(0.62))], u(0.07), gold, at=(u(math.cos(a) * 0.5), u(math.sin(a) * 0.5), u(5.35)), rot=(0, 0, math.degrees(a) + 90), bevel=1.5)
        L.box(u(1.2), u(1.2), u(0.24), old, at=(0, 0, u(6.0)), bevel=2)
        L.set_gem(u(0.2), u(0.24), m.ruby, gold, at=(u(0.0), u(-0.6), u(0.95)), claws=4)
    rows(column)
    for y in ROWS:
        arch(SIDE - 0.45, 6.0, 0.55, 0.7, old, y)
        arch(SIDE - 0.52, 6.0, 0.12, 0.8, gold, y)
        for k in range(1, 12):
            a = math.pi * k / 12
            L.ball(u(0.09), m.pale, at=(u(math.cos(a) * 3.42), u(y - 0.37), u(6.0 + math.sin(a) * 3.42)))
    # red cloth between the columns, coins piled against it
    rnd = random.Random(6)
    coin = stuff('#A86410', '#FFC22E', '#FFEFA0', 0.22, metal=0.9, scale=4, bump=0.1)
    for s in (-1, 1):
        L.box(u(0.3), u(17), u(14), stuff('#2A0A08', '#6A2018', '#A84A28', 0.6, scale=1.2, bump=0.3), at=(s * u(5.6), u(3), u(6)))
        for y in (2.6, 5.9, 9.1):
            pts = [(u(-0.75 + 1.5 * i / 20), u(0.09 * math.sin(i * 1.9))) for i in range(21)]
            pts += [(x, z + u(0.05)) for x, z in pts[::-1]]
            c = L.extrude([(x, z) for x, z in pts], u(4.4), red, at=(s * u(4.6), u(y), u(3.4)), rot=(90, 0, 90), bevel=0)
            L.box(u(0.16), u(1.8), u(0.16), gold, at=(s * u(4.6), u(y), u(5.7)), bevel=2)
            F._point((s * 3.0, y - 1.4, 2.6), 520, '#FFC868', 0.4)
            heap = gather(lambda: None)
            top = 1.25
            L.ball(u(1.0), coin, at=(s * u(3.7), u(y - 1.5), u(0.0)), scale=(1.1, 1.0, 0.95), detail=4)
            for i in range(90):
                a, q = rnd.uniform(0, math.tau), rnd.random() ** 0.6
                hh = top * (1 - q ** 1.6)
                L.cyl(u(0.13), u(0.02), coin, at=(s * u(3.7) + u(math.cos(a) * q * 1.35), u(y - 1.5) + u(math.sin(a) * q * 1.2), u(0.04 + hh * 0.86)),
                      rot=(rnd.uniform(-50, 50), rnd.uniform(-50, 50), 0), bevel=0.5, sides=16)
            for i in range(5):
                L.jewel(u(0.17), u(0.2), (m.ruby, m.emerald, m.sapphire, m.aqua, m.rose)[i], at=(s * u(3.4 + 0.25 * i - 0.4), u(y - 2.2), u(rnd.uniform(0.45, 0.95))), rot=(0, rnd.uniform(-40, 40), 0))
    dais(stuff('#4A0C12', '#8A1C22', '#C04A3E', 0.15, coat=0.8, scale=1.4, bump=0.05, veins='#FFC878'), gold, marble[1], m.ruby)
    haze('#FFB040', 0.016)
    area((-4, -4, 7), (0, 0, 1), 420, '#FFF0C8', 3)
    area((4, -3, 5), (0, 3, 1), 200, '#FF9A5A', 3)
    area((0, END - 0.8, 2.6), (0, 0, 0.6), 550, '#FFC65A', 3)
    finish('hall_legendary', '#1C0603')


# ------------------------------------------------------------------ Celestial: the observatory over the clouds
def heaven(name, w=1600, h=1400, seed=5, warm=False):
    """A night sky with a river of stars, as an emission texture."""
    rs = np.random.RandomState(seed)

    def cloud(octaves, base):
        out = np.zeros((h, w))
        for o in range(octaves):
            n = base * 2 ** o
            g = Image.fromarray((rs.rand(n, int(n * w / h) + 1) * 255).astype('uint8')).resize((w, h), Image.BICUBIC)
            out += np.asarray(g).astype(float) / 255 / 2 ** o
        out -= out.min()
        return out / out.max()
    yy, xx = np.mgrid[0:h, 0:w]
    a, b, c = cloud(6, 3), cloud(6, 4), cloud(7, 5)
    # the river runs from the lower left to the upper right
    d = (yy / h - 0.42) + 0.5 * (xx / w - 0.5)
    band = np.exp(-((d + 0.16 * (a - 0.5)) / 0.17) ** 2)
    sky = np.zeros((h, w, 3))
    top, low = np.array([8, 10, 46]), np.array([44, 28, 112])
    k = (yy / h)[..., None]
    sky += top * (1 - k) + low * k
    sky += (band * (0.35 + b))[..., None] * np.array([70, 70, 190])
    sky += (band ** 2 * np.clip(c * 1.6 - 0.45, 0, 1))[..., None] * np.array([235, 105, 200])
    sky += (band ** 3 * np.clip(b * 1.7 - 0.6, 0, 1))[..., None] * np.array([110, 215, 255]) * 1.2
    sky *= (1 - 0.6 * band * np.clip(a * 2.2 - 1.25, 0, 1))[..., None]
    img = Image.fromarray(sky.clip(0, 255).astype('uint8'))
    dots = np.zeros((h, w))
    for size, count in ((0, 2600), (1, 320), (2, 60)):
        ys, xs = rs.randint(3, h - 3, count), rs.randint(3, w - 3, count)
        for y, x in zip(ys, xs):
            v = rs.uniform(90, 255)
            dots[y - size // 2:y + size // 2 + 1, x - size // 2:x + size // 2 + 1] = v
            if size == 2:
                dots[y, x - 7:x + 8] = np.maximum(dots[y, x - 7:x + 8], v * 0.6)
                dots[y - 7:y + 8, x] = np.maximum(dots[y - 7:y + 8, x], v * 0.6)
    star = Image.fromarray(dots.astype('uint8'))
    soft = np.asarray(star.filter(ImageFilter.GaussianBlur(2.4))).astype(float) * 2.4
    arr = np.asarray(img).astype(float) + np.maximum(np.asarray(star).astype(float), soft)[..., None] * np.array([0.92, 0.96, 1.0])
    path = os.path.join(F.SCRATCH, name + '.png')
    Image.fromarray(arr.clip(0, 255).astype('uint8')).save(path)
    m = lamp('#FFFFFF', 1.0)
    n, l = m.node_tree.nodes, m.node_tree.links
    e = next(x for x in n if x.type == 'EMISSION')
    t = n.new('ShaderNodeTexImage')
    t.image = bpy.data.images.load(path)
    c = n.new('ShaderNodeTexCoord')
    l.new(c.outputs['Generated'], t.inputs['Vector'])
    l.new(t.outputs['Color'], e.inputs['Color'])
    return m


def hall_celestial():
    begin('#A8B8FF', 0.2)
    m = VA.Mats()
    white = stuff('#7E86B8', '#DDE2FA', '#FFFFFF', 0.25, coat=0.6, scale=0.9, bump=0.05, veins='#A9B4E8')
    gold = stuff('#9A5A10', '#FFC648', '#FFF0A8', 0.16, metal=0.95, coat=0.5, scale=2, bump=0.06)
    night = stuff('#070A2A', '#141B54', '#2A3688', 0.05, coat=1.0, scale=0.8, bump=0.0, veins='#5F78E0')
    me = bpy.data.meshes.new('sky')
    W, H, Y = u(46), u(40), u(24)
    me.from_pydata([(-W / 2, Y, -H * 0.3), (W / 2, Y, -H * 0.3), (W / 2, Y, H * 0.7), (-W / 2, Y, H * 0.7)], [], [(0, 1, 2, 3)])
    me.uv_layers.new(name='uv')
    for i, uv in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        me.uv_layers[0].data[i].uv = uv
    sky = heaven('heaven')
    c = next(x for x in sky.node_tree.nodes if x.type == 'TEX_COORD')
    t = next(x for x in sky.node_tree.nodes if x.type == 'TEX_IMAGE')
    sky.node_tree.links.new(c.outputs['UV'], t.inputs['Vector'])
    me.materials.append(sky)
    # scaled like everything the library links
    o = L.link(bpy.data.objects.new('sky', me))
    o.scale = (L.U,) * 3
    # the floor is still water over the night, the way a line of white and gold
    L.box(u(26), u(17), u(0.2), night, at=(0, u(3.2), u(-0.1)), bevel=0)
    L.box(u(1.9), u(13), u(0.12), white, at=(0, u(5.4), u(0.0)), bevel=1)
    for s in (-1, 1):
        L.box(u(0.09), u(13), u(0.16), gold, at=(s * u(0.98), u(5.4), u(0.01)), bevel=1)
    for r in (2.6, 3.05):
        L.torus(u(r), u(0.03), gold, at=(0, 0, u(0.0)))
    for k in range(24):
        a = k / 24 * math.tau
        L.jewel(u(0.09), u(0.09), m.diamond if k % 2 else m.aqua, at=(u(math.cos(a) * 2.82), u(math.sin(a) * 2.82), u(0.02)), rot=(90, 0, 0))
    # a ringed moon low over the end of the way, right behind the find
    moon = stuff('#5A66C0', '#B9C6FA', '#FFFFFF', 0.9, scale=0.5, bump=0.8, coat=0.0)
    p = moon.node_tree.nodes['Principled BSDF']
    p.inputs['Emission Color'].default_value = rig.linear('#AFC0FF')
    p.inputs['Emission Strength'].default_value = 0.4
    L.ball(u(3.3), moon, at=(0, u(18), u(3.0)), detail=6)
    for r, w, col in ((4.5, 0.26, '#FFE9B8'), (5.2, 0.16, '#9FD8FF'), (5.75, 0.3, '#E8B8FF')):
        ring = L.torus(u(r), u(w), lamp(col, 0.85), at=(0, u(18), u(3.0)), rot=(14, -13, 0), scale=(1, 1, 0.05))

    def column():
        L.lathe([(u(0.4), u(0.5)), (u(0.36), u(2.6)), (u(0.31), u(5.2))], white, bevel=0, sides=48)
        for k in range(12):
            a = k / 12 * math.tau
            L.tube([(u(math.cos(a) * 0.4), u(math.sin(a) * 0.4), u(0.55)), (u(math.cos(a) * 0.315), u(math.sin(a) * 0.315), u(5.15))], u(0.02), white, smooth=False)
        L.cyl(u(0.68), u(0.24), white, at=(0, 0, u(0.12)), bevel=2)
        for z, r, t in ((0.32, 0.54, 0.1), (0.5, 0.45, 0.05), (5.25, 0.38, 0.06), (5.5, 0.46, 0.09)):
            L.torus(u(r), u(t), gold, at=(0, 0, u(z)))
        # a star of light on every column
        L.ball(u(0.34), L.glow('#CFE8FF', 1.6), at=(0, 0, u(6.0)))
        L.torus(u(0.5), u(0.03), gold, at=(0, 0, u(6.0)), rot=(70, 0, 0))
        L.torus(u(0.56), u(0.03), gold, at=(0, 0, u(6.0)), rot=(20, 50, 0))
    rows(column)
    for s in (-1, 1):
        L.box(u(0.5), u(12), u(0.3), white, at=(s * u(SIDE), u(5.8), u(-0.02)), bevel=2)
        for y in ROWS:
            F._point((s * 3.0, y - 0.4, 5.6), 200, '#BFE0FF', 0.4)
    # two thin hoops of an orrery hang over the way
    for y, r, tilt in ((8.0, 3.9, 8), (10.2, 4.4, -10)):
        L.torus(u(r), u(0.07), gold, at=(0, u(y), u(4.6)), rot=(90 + tilt, 0, 0))
        for k in range(12):
            a = k / 12 * math.tau
            L.jewel(u(0.14), u(0.17), (m.rose, m.diamond, m.aqua, m.amber)[k % 4], at=(u(math.cos(a) * r), u(y - 0.05 + math.sin(a) * r * math.tan(math.radians(tilt)) * -1), u(4.6 + math.sin(a) * r)))
    # clouds at the feet of it all
    rnd = random.Random(8)
    fluff = stuff('#6E78C8', '#B9C2FA', '#FFFFFF', 1.0, scale=1.5, bump=0.3, coat=0.0)
    q = fluff.node_tree.nodes['Principled BSDF']
    q.inputs['Emission Color'].default_value = rig.linear('#8C96F0')
    q.inputs['Emission Strength'].default_value = 0.35
    for i in range(120):
        s = 1 if i % 2 else -1
        y = rnd.uniform(2.5, 15)
        x = s * rnd.uniform(4.6 if y < 11.5 else 0.0, 11)
        L.ball(u(rnd.uniform(0.5, 1.3)), fluff, at=(u(x), u(y), u(rnd.uniform(-0.9, 0.0))), scale=(1.5, 1, 0.7), detail=3)
    dais(white, gold, night, m.diamond)
    haze('#7F90FF', 0.03, (6, 10))
    area((-4, -4, 7), (0, 0, 1), 380, '#F4F6FF', 3)
    area((4, -2, 5), (0, 3, 1), 260, '#FF9AE0', 3)
    area((-5, 6, 5), (0, 4, 1), 300, '#7FE0FF', 3)
    area((0, END + 2, 3.5), (0, 0, 0.6), 385, '#C8D4FF', 4)
    # the floor is a mirror: no lamp may show in it as a square
    for o in bpy.context.scene.objects:
        if o.type == 'LIGHT':
            o.visible_glossy = False
    finish('hall_celestial', '#05061C', 0.4)


# ------------------------------------------------------------------ Primordial: the heart of the earth
def hall_primordial():
    begin('#FF9A5A', 0.12)
    m = VA.Mats()
    black = stuff('#050305', '#17100F', '#3A2620', 0.16, coat=0.9, scale=1.3, bump=0.25)
    hot = stuff('#070303', '#1A0E0B', '#33201A', 0.3, coat=0.5, scale=0.9, bump=0.5, veins='#FF6A14', emit=3.2)
    gold = stuff('#8A2E08', '#F28A28', '#FFE08A', 0.18, metal=0.95, coat=0.5, scale=2, bump=0.1)
    lava = stuff('#A81C04', '#FF6A10', '#FFD24A', 0.6, scale=0.8, bump=0.2, coat=0)
    p = lava.node_tree.nodes['Principled BSDF']
    src = p.inputs['Base Color'].links[0].from_socket
    lava.node_tree.links.new(src, p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = 3.0
    fire = glassy('#7A0A04', '#F0381A', '#FFD878', 0.7)
    rnd = random.Random(21)
    # a bridge of black glass between two rivers of fire
    L.box(u(4.2), u(17), u(0.4), hot, at=(0, u(3.4), u(-0.2)), bevel=3)
    for s in (-1, 1):
        L.box(u(0.12), u(17), u(0.12), gold, at=(s * u(2.05), u(3.4), u(0.02)), bevel=1)
        L.box(u(6), u(18), u(0.1), lava, at=(s * u(5.2), u(3.4), u(-0.75)), bevel=0)
        area((s * 4.0, 4.0, -0.5), (s * 3.4, 4.0, 5), 2600, '#FF7A2A', 4)
    L.box(u(26), u(0.4), u(20), hot, at=(0, u(END + 3), u(6)))
    # the first gem of all hangs in a ring of claws and burns
    L.cyl(u(2.3), u(0.1), disc_light(((0.0, '#FFFFFF'), (0.35, '#FFF0A0'), (0.7, '#FF9A1E'), (1.0, '#D83408')), 1.5, 2.3), at=(0, u(END + 0.9), u(2.7)), rot=(90, 0, 0), sides=72, bevel=0)
    for k in range(20):
        a = k / 20 * math.tau
        L.crystal(u(1.5 if k % 2 else 1.05), u(0.26), black if k % 2 else fire, at=(u(math.cos(a) * 3.35), u(END + 0.3), u(2.7 + math.sin(a) * 3.35)), rot=(8, -90 - math.degrees(a), 0))
        L.crystal(u(1.9 if k % 2 else 1.2), u(0.3), black, at=(u(math.cos(a) * 3.3), u(END + 0.4), u(2.7 + math.sin(a) * 3.3)), rot=(0, 90 - math.degrees(a), 0))
    VA.hoop(u(3.32), u(0.2), gold, (0, u(END + 0.15), u(2.7)))
    VA.hoop(u(2.35), u(0.09), gold, (0, u(END + 0.3), u(2.7)))

    def pillar():
        for i in range(9):
            a = i / 8 * math.tau
            q = 0 if i == 8 else 0.42
            L.cyl(u(0.25), u(9 if i == 8 else rnd.uniform(4.5, 8.5)), hot if i % 3 else black, at=(u(math.cos(a) * q), u(math.sin(a) * q), u(3.2)), bevel=1.6, sides=6)
        for z in (1.5, 5.6):
            L.torus(u(0.72), u(0.09), gold, at=(0, 0, u(z)))
            for k in range(8):
                a = k / 8 * math.tau
                L.jewel(u(0.12), u(0.15), m.ruby, at=(u(math.cos(a) * 0.8), u(math.sin(a) * 0.8), u(z)), rot=(0, 0, math.degrees(a) + 90))
        for k in range(6):
            a = k / 6 * math.tau
            L.crystal(u(rnd.uniform(0.8, 1.7)), u(0.16), fire if k % 2 else black, at=(u(math.cos(a) * 0.7), u(math.sin(a) * 0.7), u(-0.5)), rot=(-22 * math.sin(a), 22 * math.cos(a), 0))
    rows(pillar)
    for y in ROWS:
        arch(SIDE - 0.3, 6.4, 0.5, 0.6, black, y, point=0.3)
        arch(SIDE - 0.4, 6.4, 0.12, 0.7, gold, y, point=0.3)
        for k in range(12):
            a = math.pi * (k + 0.5) / 12
            L.crystal(u(rnd.uniform(0.6, 1.4)), u(0.15), fire if k % 3 == 0 else black, at=(u(math.cos(a) * 3.3), u(y), u(6.4 + math.sin(a) * 3.9)), rot=(180, 0, 0), tip=0.6)
    for s in (-1, 1):
        L.box(u(0.3), u(17), u(16), hot, at=(s * u(7.0), u(3), u(6)))
    dais(black, gold, hot, m.ruby)
    haze('#FF5A14', 0.018)
    area((-4, -4, 7), (0, 0, 1), 420, '#FFD8A8', 3)
    area((4, -3, 5), (0, 3, 1), 120, '#FF5A2A', 3)
    area((0, END - 0.5, 2.7), (0, 0, 0.6), 605, '#FF8A2A', 3)
    finish('hall_primordial', '#0A0201', 0.4)


# ------------------------------------------------------------------ the pedestals
# Seen where they stand in the game: the round top lies 0.45 units over the floor of the dais, 53 design px below the middle of the geode.
# ------------------------------------------------------------------ before the door
def floor():
    """The floor of the vault up to the wall with the door, seen by the same eye; nothing above it."""
    s = begin('#A8C8D0', 0.16)
    s.render.film_transparent = True
    m = VA.Mats()
    slab = [stuff('#16242A', '#30454C', '#5C7C80', 0.3, coat=0.5, scale=1.1, bump=0.12, veins='#6F9A98'),
            stuff('#101B20', '#263A40', '#4A686C', 0.3, coat=0.5, scale=1.1, bump=0.12, veins='#527A7A')]
    tiles(slab, y1=4.1)
    gold = stuff('#8A4E10', '#F2B23A', '#FFE9A0', 0.2, metal=0.95, coat=0.4, scale=2, bump=0.08)
    cloth = stuff('#4A0614', '#7C1022', '#A02434', 0.85, scale=7, bump=0.25)
    L.box(u(1.6), u(10), u(0.05), cloth, at=(0, u(-0.9), u(0.02)), bevel=1)
    for side in (-1, 1):
        L.box(u(0.09), u(10), u(0.06), gold, at=(side * u(0.7), u(-0.9), u(0.025)), bevel=1)
        for k in range(18):
            L.jewel(u(0.055), u(0.06), (m.aqua, m.diamond)[k % 2], at=(side * u(0.58), u(-3.6 + k * 0.42), u(0.05)), rot=(90, 0, 0))
    area((-3, -3, 6), (0, 1, 0), 260, '#FFE6C0', 3)
    area((3, 0, 5), (0, 3, 0), 170, '#9FD8E8', 3)
    F._point((0, 2.2, 1.6), 190, '#FFB45A', 0.5)
    for o in bpy.context.scene.objects:
        if o.type == 'LIGHT':
            o.visible_glossy = False
    img = L.bloom(F.shoot(1200, 1280, 28), 0.3, 0.012, 220)
    F.save(img, 'vault/roll_floor', 78)


STAND = (300, 130, 2)  # design px of one cell, and pixels in each


def stand_common(m):
    oak = L.worked('#3E1F0D', '#94562A', '#D29A58', rough=0.45, coat=0.25, grain='z', scale=0.6)
    top = L.worked('#4A2412', '#A9652F', '#DDA05A', rough=0.4, coat=0.35, grain='x', scale=0.5)
    for k in range(20):
        a = k / 20 * math.tau
        L.box(u(0.27), u(0.12), u(0.36), oak, at=(u(math.cos(a) * 0.86), u(math.sin(a) * 0.86), u(0.27)), rot=(0, 0, math.degrees(a) + 90), bevel=1.2)
    for z, r in ((0.17, 0.95), (0.4, 0.95)):
        L.torus(u(r), u(0.05), m.dark, at=(0, 0, u(z)))
        for k in range(20):
            a = (k + 0.5) / 20 * math.tau
            L.ball(u(0.03), m.brass, at=(u(math.cos(a) * 0.99), u(math.sin(a) * 0.99), u(z)))
    L.cyl(u(0.9), u(0.06), top, at=(0, 0, u(0.44)), bevel=1.2, sides=80)
    L.torus(u(0.72), u(0.018), m.dark, at=(0, 0, u(0.47)))


def stand_rare(m):
    silver = stuff('#5F7896', '#C8DCEE', '#FFFFFF', 0.16, metal=0.9, scale=2, bump=0.05)
    glass = glassy('#0A2A80', '#2378E8', '#9FE0FF', 0.3)
    pale = glassy('#1C6FD8', '#7CCBFF', '#F4FDFF', 0.5)
    L.cyl(u(1.02), u(0.1), silver, at=(0, 0, u(0.12)), bevel=2, sides=6)
    L.cyl(u(0.92), u(0.26), glass, at=(0, 0, u(0.28)), bevel=5, sides=6)
    L.cyl(u(1.02), u(0.07), silver, at=(0, 0, u(0.43)), bevel=2, sides=6)
    L.cyl(u(0.88), u(0.05), pale, at=(0, 0, u(0.46)), bevel=1.5, sides=6)
    for k in range(6):
        a = k / 6 * math.tau
        L.crystal(u(0.42), u(0.09), pale, at=(u(math.cos(a) * 1.02), u(math.sin(a) * 1.02), u(0.08)))
        b = a + math.pi / 6
        L.set_gem(u(0.11), u(0.1), m.sapphire, silver, at=(u(math.cos(b) * 0.83), u(math.sin(b) * 0.83), u(0.28)), rot=(0, 0, math.degrees(b) + 90), claws=4)


def stand_epic(m):
    rnd = random.Random(3)
    gold = m.gold
    deep, mid, pale = glassy('#2A0A5C', '#7A2FD8', '#D9A0FF', 0.28), glassy('#4A128C', '#A44CF2', '#F0D0FF', 0.4), glassy('#7A35C8', '#C98AFF', '#FFF0FF', 0.55)
    L.cyl(u(0.92), u(0.3), stuff('#1E1026', '#5A3C6A', '#9A78A8', 0.5, scale=3, bump=0.6), at=(0, 0, u(0.24)), bevel=3)
    for k in range(38):
        a = k / 38 * math.tau
        L.crystal(u(rnd.uniform(0.3, 0.6)), u(rnd.uniform(0.07, 0.12)), (deep, mid, pale)[k % 3], at=(u(math.cos(a) * 0.86), u(math.sin(a) * 0.86), u(0.1)),
                  rot=(-math.sin(a) * rnd.uniform(28, 62), math.cos(a) * rnd.uniform(28, 62), 0))
    L.torus(u(0.9), u(0.06), gold, at=(0, 0, u(0.42)))
    L.cyl(u(0.86), u(0.06), stuff('#2A0A5C', '#5A1FA8', '#A05CF0', 0.12, coat=0.9, scale=1.5, bump=0.04, veins='#E0B0FF'), at=(0, 0, u(0.44)), bevel=1, sides=80)
    L.torus(u(0.68), u(0.018), m.pale, at=(0, 0, u(0.475)))


def stand_legendary(m):
    gold = stuff('#8A4A08', '#F2AE2C', '#FFE690', 0.2, metal=0.95, coat=0.4, scale=2, bump=0.08)
    red = stuff('#5A0612', '#C01C34', '#F04A50', 0.6, scale=1.6, bump=0.15)
    L.lathe([(u(1.12), u(0.1)), (u(1.15), u(0.15)), (u(1.06), u(0.2)), (u(0.86), u(0.24)), (u(0.86), u(0.32)), (u(1.0), u(0.37)), (u(1.04), u(0.42)), (u(0.98), u(0.47))], gold, bevel=0.4, sides=96)
    L.cyl(u(0.92), u(0.05), red, at=(0, 0, u(0.46)), bevel=1.5, sides=80)
    L.torus(u(0.94), u(0.035), m.pale, at=(0, 0, u(0.48)))
    for k in range(24):
        a = k / 24 * math.tau
        L.ball(u(0.045), m.pale, at=(u(math.cos(a) * 1.05), u(math.sin(a) * 1.05), u(0.405)))
        L.extrude([(u(-0.07), 0), (u(0.07), 0), (0, u(0.22))], u(0.05), gold, at=(u(math.cos(a) * 1.0), u(math.sin(a) * 1.0), u(0.18)), rot=(-20, 0, math.degrees(a) + 90), bevel=0.8)
    for k in range(8):
        a = (k - 2) / 8 * math.tau
        L.set_gem(u(0.12), u(0.1), m.ruby if k % 2 == 0 else m.amber, m.pale, at=(u(math.cos(a) * 0.93), u(math.sin(a) * 0.93), u(0.285)), rot=(0, 0, math.degrees(a) + 90), claws=4)


def stand_celestial(m):
    white = stuff('#8E96C8', '#E8ECFF', '#FFFFFF', 0.2, coat=0.7, scale=1.4, bump=0.03, veins='#B0BCF0')
    gold = stuff('#9A5A10', '#FFC648', '#FFF0A8', 0.14, metal=0.95, coat=0.5, scale=2, bump=0.04)
    night = stuff('#070A2A', '#1A2470', '#3C4CB8', 0.05, coat=1.0, scale=1.6, bump=0.0, veins='#8AA0FF')
    L.lathe([(u(1.02), u(0.1)), (u(1.05), u(0.15)), (u(0.8), u(0.2)), (u(0.72), u(0.28)), (u(0.84), u(0.36)), (u(1.04), u(0.41)), (u(1.04), u(0.47))], white, bevel=0.4, sides=96)
    for r, z, t in ((1.05, 0.15, 0.03), (0.74, 0.27, 0.04), (1.05, 0.44, 0.035)):
        L.torus(u(r), u(t), gold, at=(0, 0, u(z)))
    L.cyl(u(0.92), u(0.05), night, at=(0, 0, u(0.46)), bevel=1, sides=96)
    L.torus(u(0.92), u(0.025), gold, at=(0, 0, u(0.48)))
    star = [(u(math.sin(i / 16 * math.tau) * (0.8 if i % 4 == 0 else 0.5 if i % 2 == 0 else 0.26)), u(math.cos(i / 16 * math.tau) * (0.8 if i % 4 == 0 else 0.5 if i % 2 == 0 else 0.26))) for i in range(16)]
    L.extrude(star, u(0.02), gold, at=(0, 0, u(0.482)), rot=(90, 0, 0), bevel=0.4)
    for k in range(12):
        a = (k + 0.5) / 12 * math.tau
        L.jewel(u(0.07), u(0.09), (m.diamond, m.rose, m.aqua)[k % 3], at=(u(math.cos(a) * 0.84), u(math.sin(a) * 0.84), u(0.3)), rot=(0, 0, math.degrees(a) + 90))
    # a ring that floats round it
    L.torus(u(1.27), u(0.028), gold, at=(0, 0, u(0.27)), rot=(3, -5, 0))
    for k in range(10):
        a = (k + 0.3) / 10 * math.tau
        L.jewel(u(0.075), u(0.09), (m.aqua, m.diamond, m.rose, m.amber, m.sapphire)[k % 5], at=(u(math.cos(a) * 1.27), u(math.sin(a) * 1.27), u(0.27 + math.cos(a) * 0.11)), rot=(0, 0, math.degrees(a) + 90))


def stand_primordial(m):
    black = stuff('#050305', '#17100F', '#4A342C', 0.12, coat=1.0, scale=1.6, bump=0.2)
    hot = stuff('#070303', '#1A0E0B', '#33201A', 0.25, coat=0.6, scale=1.5, bump=0.4, veins='#FF7A1A', emit=4.0)
    gold = stuff('#9A3A08', '#FFA030', '#FFE89A', 0.15, metal=0.95, coat=0.5, scale=2, bump=0.06)
    fire = glassy('#7A0A04', '#FF4A1A', '#FFE08A', 0.9)
    rnd = random.Random(9)
    L.cyl(u(0.95), u(0.32), hot, at=(0, 0, u(0.25)), bevel=4, sides=12)
    L.cyl(u(1.0), u(0.07), black, at=(0, 0, u(0.43)), bevel=2, sides=12)
    L.torus(u(0.99), u(0.035), gold, at=(0, 0, u(0.44)))
    L.torus(u(0.8), u(0.025), gold, at=(0, 0, u(0.472)))
    L.cyl(u(0.74), u(0.02), hot, at=(0, 0, u(0.468)), bevel=0.5, sides=64)
    for k in range(30):
        a = (k + rnd.uniform(-0.2, 0.2)) / 30 * math.tau
        if math.sin(a) > 0.75:
            continue
        L.crystal(u(rnd.uniform(0.35, 0.72)), u(rnd.uniform(0.08, 0.13)), fire if k % 3 == 0 else black, at=(u(math.cos(a) * 0.95), u(math.sin(a) * 0.95), u(0.06)),
                  rot=(-math.sin(a) * rnd.uniform(35, 66), math.cos(a) * rnd.uniform(35, 66), 0))
    for k in range(6):
        a = (k + 0.5) / 6 * math.tau
        L.set_gem(u(0.12), u(0.12), m.ruby, gold, at=(u(math.cos(a) * 0.97), u(math.sin(a) * 0.97), u(0.3)), rot=(0, 0, math.degrees(a) + 90), claws=4)


def stands():
    w, h, px = STAND
    names = ('common', 'rare', 'epic', 'legendary', 'celestial', 'primordial')
    sheet = Image.new('RGBA', (w * px, h * px * len(names)))
    for i, name in enumerate(names):
        s = begin('#E8E0FF' if i in (1, 4) else '#FFE4C0', 0.3)
        s.render.film_transparent = True
        globals()['stand_' + name](VA.Mats())
        area((-3, -4, 5), (0, 0, 0.3), 150, '#FFF2DC', 2)
        area((4, -3, 2.4), (0, 0, 0.3), 70, ('#FFC98A', '#8CD0FF', '#E08CFF', '#FF9A4A', '#A8B0FF', '#FF6A2A')[i], 2)
        area((0, 4.5, 3), (0, 0, 0.4), 210, ('#FFC070', '#7CC8FF', '#C880FF', '#FFC04A', '#C8D8FF', '#FF7A2A')[i], 3)
        # only the part of the picture with the pedestal in it
        s.render.use_border = s.render.use_crop_to_border = True
        s.render.border_min_x, s.render.border_max_x = 300 / 900, 600 / 900
        s.render.border_max_y, s.render.border_min_y = 1 - 458 / 960, 1 - 588 / 960
        img = F.shoot(900 * px, 960 * px, 40)
        img = L.bloom(F.keyline(img, 1.2), 0.35, 0.02, 220)
        sheet.paste(img.resize((w * px, h * px)), (0, i * h * px))
    F.save(sheet, 'scene/stands', 84)


if __name__ == '__main__':
    for name in sys.argv[1:]:
        if not name.startswith('--'):
            globals()[name]()
