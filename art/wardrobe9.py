"""The buddies' dressing room: the capsule (base and glass lid), a carved pedestal, a glass bell and the room itself.

    python art/wardrobe9.py [scale] [samples] [only,only]   # writes src/assets/wardrobe/set_<name>.webp
"""
import math
import os
import random
import sys
import tempfile

import bpy
from PIL import Image

import hammers_lib as H
import rig

SCALE = float(sys.argv[1]) if len(sys.argv) > 1 else 1.0
SAMPLES = int(sys.argv[2]) if len(sys.argv) > 2 else 24
ONLY = sys.argv[3].split(',') if len(sys.argv) > 3 else []
OUT = os.environ.get('WARDROBE_OUT') or os.path.join(rig.ASSETS, 'wardrobe')


def stage(view, tilt=10):
    """`view` in units across the wider side."""
    scene = rig.reset(view=view * H.U, tilt=tilt)
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.max_bounces = 10
    scene.render.film_transparent = True
    return scene


def shoot(name, w, h, quality=84, opaque=False, outline=0, limit=None):
    scene = bpy.context.scene
    scene.cycles.samples = SAMPLES
    scene.render.resolution_x, scene.render.resolution_y = int(w * SCALE), int(h * SCALE)
    with tempfile.TemporaryDirectory() as tmp:
        scene.render.filepath = os.path.join(tmp, 'r.png')
        bpy.ops.render.render(write_still=True)
        img = Image.open(scene.render.filepath).convert('RGBA')
    if outline:
        from PIL import ImageFilter
        k = max(3, int(outline * SCALE * 2) | 1)
        grown = img.getchannel('A').filter(ImageFilter.MaxFilter(k)).filter(ImageFilter.GaussianBlur(0.6))
        base = Image.new('RGBA', img.size, (*rig.INK, 0))
        base.putalpha(grown)
        base.alpha_composite(img)
        img = base
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f'set_{name}.webp')
    (img.convert('RGB') if opaque else img).save(path, 'WEBP', quality=quality, method=6)
    print(path, img.size, os.path.getsize(path) // 1024, 'KB', flush=True)


# ---------------------------------------------------------------- materials
def brass(rough=0.2):
    return H.bumped(H.mottled(rig.material('brass', '#E8AE3C', metal=1, rough=rough, coat=0.4), '#A86A18', '#FFD061', 3.0), 'grain', 0.05)


def dark_brass():
    return H.bumped(H.mottled(rig.material('patina', '#8A5A1C', metal=1, rough=0.36), '#4A2C0C', '#B07A2A', 4.0), 'hammered', 0.12)


def marble():
    """Green-black stone with gold veins."""
    m = rig.material('marble', '#123B3A', rough=0.14, coat=0.8)
    nodes, links = m.node_tree.nodes, m.node_tree.links
    p = nodes['Principled BSDF']
    wave = nodes.new('ShaderNodeTexWave')
    wave.inputs['Scale'].default_value = 0.9
    wave.inputs['Distortion'].default_value = 13
    wave.inputs['Detail'].default_value = 5
    wave.inputs['Detail Scale'].default_value = 1.6
    coord = nodes.new('ShaderNodeTexCoord')
    links.new(coord.outputs['Object'], wave.inputs['Vector'])
    ramp = nodes.new('ShaderNodeValToRGB')
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.0, rig.linear('#0A2A2C')
    e[1].position, e[1].color = 1.0, rig.linear('#F0D28A')
    for at, c in ((0.55, '#14504E'), (0.9, '#1E6E66'), (0.965, '#C8A050')):
        e.new(at).color = rig.linear(c)
    links.new(wave.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], p.inputs['Base Color'])
    return m


def velvet(dark, light):
    m = rig.material('velvet', light, rough=0.85)
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Sheen Weight'].default_value = 1.0
    p.inputs['Sheen Tint'].default_value = rig.linear(light)
    p.inputs['Sheen Roughness'].default_value = 0.35
    return H.bumped(H.mottled(m, dark, light, 1.2), 'grain', 0.08)


def film_glass(tint='#DDF6FF', strength=1.0):
    """Only what glass reflects, over nothing: the rest of it is really see-through on the page."""
    m = bpy.data.materials.new('glass')
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.clear()
    out = nodes.new('ShaderNodeOutputMaterial')
    mix = nodes.new('ShaderNodeMixShader')
    clear = nodes.new('ShaderNodeBsdfTransparent')
    shine = nodes.new('ShaderNodeBsdfGlossy')
    shine.inputs['Color'].default_value = rig.linear(tint)
    shine.inputs['Roughness'].default_value = 0.03
    facing = nodes.new('ShaderNodeLayerWeight')
    facing.inputs['Blend'].default_value = 0.32
    ramp = nodes.new('ShaderNodeMath')
    ramp.operation = 'MULTIPLY_ADD'
    ramp.inputs[1].default_value = 0.85 * strength
    ramp.inputs[2].default_value = 0.055
    links.new(facing.outputs['Facing'], ramp.inputs[0])
    links.new(ramp.outputs[0], mix.inputs['Fac'])
    links.new(clear.outputs[0], mix.inputs[1])
    links.new(shine.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], out.inputs['Surface'])
    return m


def shine_card(at, size, rot, strength=9.0, color='#FFF6E0'):
    """A lit window for the glass to reflect; the camera never sees it."""
    o = H.box(size[0], 1, size[1], rig.material('card', '#000000', emit=color, emit_strength=strength), at, rot, bevel=0.1)
    o.visible_camera = False
    o.visible_diffuse = False
    o.visible_shadow = False


# ---------------------------------------------------------------- the capsule: a jewel box as round as an egg
R = 34


def beads(r, z, n, size, mat, squash=1.0):
    for i in range(n):
        a = math.tau * i / n
        H.ball(size, mat, (r * math.cos(a), r * math.sin(a), z), (1, 1, squash), detail=3)


def round_gems(r, z, n, size, stones, bezel, first=0.0):
    for i in range(n):
        a = math.tau * (i + first) / n
        if math.sin(a) > 0.25:
            continue  # behind
        turn = math.degrees(a) + 90
        H.jewel(size, size, stones[i % len(stones)], (r * math.cos(a), r * math.sin(a), z), (0, 0, turn), sides=8)
        H.torus(size * 1.12, size * 0.2, bezel, (r * math.cos(a), r * math.sin(a), z), (90, 0, turn))


def capsule_base():
    b, d = brass(), dark_brass()
    enamel = H.bumped(H.enamel('#0E7C6B', 0.1, 0.05), 'hammered', 0.05)
    # the bowl: enamel between brass ribs
    bowl = [(R * math.sin(t), -R * math.cos(t)) for t in (math.radians(20 + 70 * i / 24) for i in range(25))]
    H.lathe(bowl, enamel, sides=96)
    for i in range(12):
        a = math.tau * (i + 0.5) / 12
        pts = [((r + 0.7) * math.cos(a), (r + 0.7) * math.sin(a), z) for r, z in bowl[1:-1:4]]
        H.tube(pts, 1.0, b)
    for z, r, k in ((-1.5, R + 0.6, 2.6), (-5.6, R + 0.3, 1.0), (-23, 26, 1.0)):
        H.torus(r, k, b, (0, 0, z))
    beads(R + 2.6, -1.5, 44, 0.95, d)
    # foot
    H.lathe([(7, -36), (17, -36), (19, -38), (17, -40), (10, -41.5), (9, -44), (15, -46), (23, -47.5), (25, -49.5), (24, -52), (0.5, -52)], b, sides=72)
    beads(24.6, -49.6, 36, 0.9, d)
    # clasp: one big ruby on a shield of brass
    H.extrude([(-9, 6), (9, 6), (10, -2), (6, -10), (0, -14), (-6, -10), (-10, -2)], 3, b, (0, -R - 1.4, -4.5), bevel=1.2)
    H.jewel(6, 6.6, rig.gem('ruby', '#FF2E57', 0.4), (0, -R - 3.6, -4.6), sides=10)
    H.torus(6.5, 0.9, d, (0, -R - 3.2, -4.6), (90, 0, 0), (1, 1.1, 1))
    round_gems(R - 1.4, -13.4, 12, 2.7, [rig.gem('topaz', '#FFC24A', 0.4), rig.gem('sky', '#5CD6FF', 0.4)], b)
    # inside: a velvet cushion, and on it the crown somebody will wear
    H.lathe([(R - 2, -3), (R - 3, 1.5), (R - 9, 4.5), (15, 5), (0.5, 3.8)], velvet('#7A0F2E', '#D42B56'), sides=96)
    H.torus(R - 2.4, 0.9, b, (0, 0, 1.6))
    gold = rig.gold(rough=0.13)
    H.lathe([(14.5, 5), (15.4, 6), (15.4, 9.5), (14.6, 10.4), (13.4, 10.4), (13.4, 5)], gold, sides=72)
    for i in range(8):
        a = math.tau * (i + 0.5) / 8
        x, y = math.cos(a), math.sin(a)
        for k, wide in ((0, 4.8),):
            H.extrude([(-wide, 0), (wide, 0), (wide * 0.35, 9), (0, 15), (-wide * 0.35, 9)], 1.3, gold, (14.2 * x, 14.2 * y, 10), (0, 0, math.degrees(a) + 90), bevel=0.5)
        H.ball(1.7, rig.gem('pearl', '#FFF2DA', 0.35), (14.2 * x, 14.2 * y, 26), detail=4)
        if y < 0.2:
            H.jewel(1.9, 2.5, rig.gem('blue', '#3FA8FF' if i % 2 else '#FF4F8B', 0.5), (15.4 * x, 15.4 * y, 14.2), (0, 0, math.degrees(a) + 90))
    H.ball(9, velvet('#4A0F6A', '#9C3BD8'), (0, 0, 14), (1.28, 1.28, 0.95))
    light = bpy.data.lights.new('p', 'POINT')
    light.energy, light.color, light.shadow_soft_size = 24, (1.0, 0.82, 0.5), 0.3
    o = H.link(bpy.data.objects.new('p', light))
    o.location = H.V(0, -16, 30)


def capsule_lid():
    b, d = brass(), dark_brass()
    dome = [(R * math.sin(t), R * math.cos(t) + 1) for t in (math.radians(90 - 82 * i / 32) for i in range(33))]
    H.lathe(dome, film_glass(), sides=96)
    H.torus(R + 0.4, 1.9, b, (0, 0, 2.4))
    for i in range(6):
        a = math.tau * (i + 0.5) / 6
        if math.sin(a) > 0.3:
            continue
        H.tube([((r + 0.5) * math.cos(a), (r + 0.5) * math.sin(a), z + 0.3) for r, z in dome[1:-2:5]], 0.75, b)
    H.lathe([(8, 32.6), (9.4, 34), (8, 36.4), (5, 37.6), (3, 39), (0.5, 39)], b, sides=64)
    beads(8.8, 34, 20, 0.8, d)
    H.ball(4.6, rig.gem('ruby', '#FF2E57', 0.45), (0, 0, 43), detail=4)
    H.torus(3.7, 0.8, b, (0, 0, 40.4))
    shine_card((-60, -50, 60), (30, 60), (0, 0, -45))
    shine_card((70, -30, 30), (16, 60), (0, 0, 60), 4, '#BFE8FF')




# ---------------------------------------------------------------- pedestal and bell
def pedestal():
    b, d, stone = brass(), dark_brass(), marble()
    H.lathe([(40, 0), (44, 0.6), (45, -1.4), (43.5, -4), (0.5, -4)], b, sides=128)
    H.lathe([(39.4, 0.9), (0.5, 1.1)], velvet('#0B4C4A', '#1C8A80'), sides=96)
    H.torus(40, 0.9, b, (0, 0, 1.1))
    beads(44.8, -1.6, 64, 0.95, d)
    H.lathe([(38, -4), (36, -8), (31.5, -11), (30, -14), (30, -40), (32, -43), (37, -45), (40, -48), (0.5, -48)], stone, sides=128)
    # flutes between brass ribs, and a carved band with stones
    for i in range(20):
        a = math.tau * (i + 0.5) / 20
        if math.sin(a) > 0.2:
            continue
        x, y = math.cos(a), math.sin(a)
        H.tube([(30.4 * x, 30.4 * y, -20), (30.4 * x, 30.4 * y, -38)], 1.1, b)
        H.ball(1.6, b, (30.4 * x, 30.4 * y, -19.4), detail=3)
    H.torus(30.6, 1.1, b, (0, 0, -15.6))
    H.torus(32.4, 1.2, b, (0, 0, -42))
    round_gems(38.4, -6.6, 14, 2.1, [rig.gem('t', '#FFC24A', 0.45), rig.gem('r', '#FF4F6E', 0.45)], b, 0.5)
    H.lathe([(41, -48), (46, -49.5), (47.5, -52), (46, -55), (0.5, -55)], b, sides=128)
    beads(47.4, -52, 60, 1.0, d)


def bell():
    b, d = brass(), dark_brass()
    r, top = 38, 74
    wall = [(r, 0), (r, 20), (r, 40)] + [(r * math.cos(t), 40 + (top - 40) * math.sin(t)) for t in (math.radians(88 * i / 26) for i in range(1, 27))]
    H.lathe(wall, film_glass(strength=0.95), sides=128)
    H.torus(r, 1.3, b, (0, 0, 0.6))
    H.lathe([(5, 73.4), (6.2, 74.6), (5, 76.4), (2.6, 77.4), (2.2, 79), (0.5, 79)], b, sides=48)
    H.ball(4.2, b, (0, 0, 82.4), detail=4)
    beads(6, 74.8, 16, 0.6, d)
    shine_card((-70, -60, 70), (26, 90), (0, 0, -48), 8)
    shine_card((80, -34, 40), (12, 90), (0, 0, 62), 4, '#BFE8FF')


# ---------------------------------------------------------------- the room
def curtain(side, mat, x0, x1, z0, z1, folds, y, tie=None):
    """Hanging cloth with real folds, gathered at `tie` (a height)."""
    import bmesh
    bm = bmesh.new()
    cols, rows = 150, 60
    rnd = random.Random(int(7 + side * 3 + folds))
    ph = [rnd.uniform(0, 6) for _ in range(4)]
    grid = []
    for j in range(rows + 1):
        v = j / rows
        z = z1 + (z0 - z1) * v
        pull = math.exp(-(((z - tie) / 26) ** 2)) if tie is not None else 0
        row = []
        for i in range(cols + 1):
            u = i / cols
            wide = 1 - 0.58 * pull
            x = x0 + (x1 - x0) * u * wide
            fold = math.sin(u * folds * math.tau + ph[0] + 0.6 * math.sin(v * 3 + ph[1]))
            deep = (3.2 + 1.8 * v) * (1 - 0.35 * pull)
            yy = y + deep * fold + 1.2 * math.sin(u * folds * 2.3 * math.tau + ph[2] + v * 2)
            row.append(bm.verts.new(H.V(side * x, yy, z + 1.2 * math.sin(u * 9 + ph[3]) * v)))
        grid.append(row)
    for j in range(rows):
        for i in range(cols):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    return H.mesh_obj('curtain', bm, mat)


def lamp_light(at, energy, color, size=0.3):
    light = bpy.data.lights.new('l', 'POINT')
    light.energy, light.color, light.shadow_soft_size = energy, rig.linear(color)[:3], size
    o = H.link(bpy.data.objects.new('l', light))
    o.location = H.V(*at)
    return o


def room():
    """100 units across, 178 high; the floor of the niche at z = -34, seen a little from above."""
    scene = bpy.context.scene
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.16
    for o in list(scene.objects):
        if o.type == 'LIGHT':
            o.data.energy *= 0.13
    b, d = brass(0.26), dark_brass()
    walnut = H.bumped(H.mottled(rig.material('silk', '#0F5552', rough=0.5, coat=0.3), '#072C30', '#11585A', 5.0), 'hammered', 0.12)
    panel = H.wood('#1E0C06', '#4C2412', 'z', 0.8, 0.4)
    # a round niche of tall panels between brass reeds
    n, r = 9, 34
    for i in range(n):
        a = math.radians(-90 + 180 * i / (n - 1))
        x, y = r * math.sin(a), r * math.cos(a) + 4
        turn = -math.degrees(a)
        H.box(13.4, 2, 150, panel, (x, y, 40), (0, 0, turn), 0.6)
        H.box(9.4, 2, 66, walnut, (x * 0.985, y - 0.6 * math.cos(a), 10), (0, 0, turn), 1.0)
        H.box(9.4, 2, 34, walnut, (x * 0.985, y - 0.6 * math.cos(a), 66), (0, 0, turn), 1.0)
        a2 = a + math.radians(90 / (n - 1))
        if i < n - 1:
            x2, y2 = (r - 1.4) * math.sin(a2), (r - 1.4) * math.cos(a2) + 4
            H.cyl(0.6, 150, d, (x2, y2, 40), sides=20)
            H.ball(1.3, b, (x2, y2, 47), detail=3)
    for z in (48, -30):
        pts = [((r - 1.2) * math.sin(t), (r - 1.2) * math.cos(t) + 4, z) for t in (math.radians(-92 + 184 * i / 40) for i in range(41))]
        H.tube(pts, 1.3, b)
    H.box(200, 2, 260, panel, (0, 46, 40), bevel=0.2)
    for s in (-1, 1):
        H.box(40, 2, 260, panel, (s * 56, -2, 40), bevel=0.2)
    # shell vault over it, ribbed
    for i in range(15):
        a = math.radians(-90 + 180 * i / 14)
        pts = [((r - 1) * math.sin(a) * math.cos(t), (r - 1) * math.cos(a) * math.cos(t) + 4, 84 + 34 * math.sin(t)) for t in (math.radians(88 * k / 12) for k in range(13))]
        H.tube(pts, 0.8, b)
    dome = [((r + 1) * math.cos(t), 84 + 35 * math.sin(t)) for t in (math.radians(88 * i / 24) for i in range(25))]
    vault = H.lathe(dome, H.enamel('#0C4A4C', 0.3, 0.02), (0, 4, 0), sides=96)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(vault.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < -0.02], context='VERTS')
    bm.to_mesh(vault.data)
    bm.free()
    # floor: dark polished boards with a brass star
    H.box(260, 200, 4, H.wood('#1A0A05', '#5A2B15', 'x', 0.7, 0.3), (0, -20, -36), bevel=0.2)
    H.cyl(32, 5, marble(), (0, 2, -33), bevel=1.0, sides=128)
    H.torus(32, 1.1, b, (0, 2, -30.8))
    H.torus(25, 0.6, b, (0, 2, -30.4))
    # pillars and the arch that frames it
    for s in (-1, 1):
        H.lathe([(7.5, -36), (7.5, -31), (6, -29), (5, -26), (4.4, -24), (4.2, 76), (5, 78), (6.4, 80), (6.8, 84), (0.5, 84)], marble(), (s * 37, -8, 0), sides=64)
        for z, k in ((-25, 5.2), (-30, 7), (75, 4.9), (80, 6.6)):
            H.torus(k, 0.9, b, (s * 37, -8, z))
        # a lamp on each
        H.ball(3.4, H.glow('#FFAA48', 1.5), (s * 28.5, -13, 44), (1, 1, 1.2), detail=4)
        H.lathe([(0.8, 0), (3.8, 1), (4.2, 2.6), (2.6, 3.6)], b, (s * 28.5, -13, 46.8), sides=40)
        H.lathe([(0.5, 0), (2.4, 1), (3, 2.6)], b, (s * 28.5, -13, 38.6), sides=40)
        lamp_light((s * 27, -18, 44), 20, '#FFB866', 0.12)
    arch = [(37 * math.cos(t), -8, 84 + 32 * math.sin(t)) for t in (math.radians(180 * i / 40) for i in range(41))]
    H.tube(arch, 4.2, H.wood('#3A1A0C', '#8A4A24', 'x', 1.0, 0.3))
    H.tube([(x * 0.905, y - 1.5, 84 + (z - 84) * 0.88) for x, y, z in arch], 0.9, b)
    # curtains
    red = velvet('#4A0618', '#B01C40')
    for s in (-1, 1):
        curtain(s, red, 64, 34, -36, 130, 5, -24, tie=-2)
        H.torus(8.6, 1.1, b, (s * 55, -24, -2), (0, 24 * s, 0), (1, 0.75, 1))
        H.ball(2.4, b, (s * 49, -33, -5), detail=4)
        H.lathe([(0.8, 0), (2.4, -2), (3.2, -12), (0.5, -12)], H.bumped(rig.gold(rough=0.35), 'brushed', 0.5), (s * 49, -33, -7), sides=32)
    curtain(1, red, -62, 62, 101, 140, 17, -30)
    H.tube([(-62, -33, 101), (0, -34, 100), (62, -33, 101)], 1.1, b)
    # the light: a pool on the plinth, a glow up the back wall
    spot = bpy.data.lights.new('s', 'SPOT')
    spot.energy, spot.spot_size, spot.spot_blend, spot.shadow_soft_size = 900, math.radians(36), 0.9, 0.35
    spot.color = rig.linear('#FFE6B8')[:3]
    o = H.link(bpy.data.objects.new('s', spot))
    o.location = H.V(0, -60, 128)
    o.visible_glossy = False
    from mathutils import Vector
    o.rotation_euler = (H.V(0, 2, -20) - Vector(o.location)).to_track_quat('-Z', 'Y').to_euler()
    lamp_light((0, 18, -10), 26, '#FFD9A0', 0.5)
    lamp_light((0, 20, 60), 30, '#FFC98A', 0.5)
    lamp_light((0, 10, 104), 10, '#8FE8E0', 0.4)


def build_capsule(part):
    s = stage(108, 9)
    part()
    aim(-2.6)  # both halves share one camera, so the lid sits on the base by itself


JOBS = {
    'base': lambda: (build_capsule(capsule_base), shoot('base', 360, 360, outline=1.4)),
    'lid': lambda: (build_capsule(capsule_lid), shoot('lid', 360, 360)),
    'pedestal': lambda: (stage(103, 12), aim(-28), pedestal(), shoot('pedestal', 480, 336, outline=1.4)),
    'bell': lambda: (stage(96, 12), aim(39), bell(), shoot('bell', 400, 400, 80)),
    'room': lambda: (stage(178, 7), aim(42), room(), shoot('room', 640, 1140, 82, opaque=True)),
}


def aim(z):
    """The middle of the picture looks at height z."""
    bpy.context.scene.camera.location.z += z * H.U


for name, job in JOBS.items():
    if not ONLY or name in ONLY:
        job()
