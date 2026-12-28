"""The hammer room of the shop: a walnut wall of tools out of focus, a warm window, and the stand.

    python art/hammer_room.py room|stand|lamp [--look]

room   src/assets/hammer/shop_room.webp   768x1024, a calm dark middle 300 px wide for the hammer
stand  src/assets/hammer/shop_stand.webp  640x320, notch centre at (320, 96): STAND in hammerSheets.ts
lamp   src/assets/hammer/shop_lamp.webp   512x512, the light alone on black, to be added
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
from mathutils import Matrix, Vector  # noqa: E402
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import turntable as table  # noqa: E402
from hammers_lib import U, V, ball, box, cyl, extrude, smooth_lathe, torus, tube, worked  # noqa: E402

OUT = os.path.join(rig.ASSETS, 'hammer')
WALNUT = ('#2E150A', '#6E3A1C', '#99602E')
LOOK = '--look' in sys.argv


def shot(w, h, samples):
    scene = bpy.context.scene
    k = 0.5 if LOOK else 1
    scene.render.resolution_x, scene.render.resolution_y = int(w * k), int(h * k)
    scene.cycles.samples = 16 if LOOK else samples
    scene.cycles.adaptive_threshold = 0.03
    path = os.path.join(table.SCRATCH, 'room_%d.png' % os.getpid())
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = Image.open(path)
    img.load()
    os.remove(path)
    return img if img.size == (w, h) else img.resize((w, h), Image.LANCZOS)


def write(img, name, limit, quality=84):
    path = os.path.join(table.SCRATCH, 'look_' + name) if LOOK else os.path.join(OUT, name)
    while True:
        img.save(path + '.webp', 'WEBP', quality=quality, alpha_quality=88, method=6)
        if os.path.getsize(path + '.webp') <= limit or quality < 60:
            break
        quality -= 5
    print('WROTE', path, img.size, 'quality', quality, os.path.getsize(path + '.webp'), flush=True)


def light(kind, at, energy, color, size=1.0, to=(0, 0, 0), size_y=None):
    data = bpy.data.lights.new('l', kind)
    data.energy, data.color = energy, rig.linear(color)[:3]
    if kind == 'AREA':
        data.size = size * U
        if size_y:
            data.shape, data.size_y = 'RECTANGLE', size_y * U
    else:
        data.shadow_soft_size = size * U
    o = L.link(bpy.data.objects.new('l', data))
    o.location = V(*at)
    o.rotation_euler = (V(*to) - V(*at)).to_track_quat('-Z', 'Y').to_euler()
    return o


# ---------------------------------------------------------------- the room
# Units: the picture is 240 wide and 320 high, floor line a third up, the wall stands at y = 0.
FLOOR = -54


def wood_tone(k, seed):
    """Walnut boards that are not all one board."""
    def t(c):
        h = [int(c[i:i + 2], 16) for i in (1, 3, 5)]
        return '#' + ''.join('%02X' % max(0, min(255, int(v * k))) for v in h)
    m = worked(*[t(c) for c in WALNUT], edge=t('#C98A4C'), grain='z', rough=0.42, coat=0.35, strength=0.18, scale=0.55, wear=0.6)
    return m


def tool_hammer(x, zz, s, wood, metal, tilt=0):
    head = [box(24, 9, 10, metal, at=(0, 0, 0), bevel=2), cyl(6.2, 5, metal, at=(-13, 0, 0), rot=(0, 90, 0))]
    head.append(cyl(2.4, 44, wood, at=(0, 0, -23), bevel=1))
    g = L.group(head, at=(x, -11, zz), rot=(0, tilt, 0))
    g.scale = (s, s, s)


def tool_tongs(x, zz, metal):
    for s in (-1, 1):
        tube([(x + s * 1.5, -9, zz), (x + s * 5, -9, zz - 7), (x - s * 1, -9 - s, zz - 15), (x - s * 4, -9, zz - 32), (x - s * 5, -9, zz - 48)],
             1.7, metal)


def tool_chisel(x, zz, wood, metal, w=5):
    cyl(3.3, 15, wood, at=(x, -9, zz), bevel=1.4)
    cyl(3.7, 2.4, metal, at=(x, -9, zz - 8))
    box(w, 2.4, 22, metal, at=(x, -9, zz - 20), bevel=0.8)


def tool_saw(x, zz, wood, metal):
    extrude([(-20, 5), (24, 2), (24, -3), (-20, -9)], 1.2, metal, at=(x, -8, zz), rot=(0, -78, 0), bevel=0.3)
    torus(6, 2.4, wood, at=(x + 2, -8, zz + 24), rot=(90, 0, 0), scale=(0.8, 1.2, 1))


def room():
    scene = rig.reset(view=320 * U, tilt=0)
    for o in [o for o in scene.collection.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o, do_unlink=True)
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.13
    scene.render.film_transparent = False
    cam = scene.camera
    cam.data.type, cam.data.sensor_fit = 'PERSP', 'VERTICAL'
    cam.data.sensor_height = cam.data.sensor_width = 36
    cam.location = V(0, -620, 24)
    cam.rotation_euler = (math.radians(90), 0, 0)
    cam.data.lens = 18 / (160 / 620)
    cam.data.shift_y = -24 / 320

    boards = [wood_tone(k, i) for i, k in enumerate((0.8, 1.0, 0.9))]
    trim = worked('#3A1B0C', '#8A4C24', '#B87638', edge='#E8A85C', grain='x', rough=0.36, coat=0.5, strength=0.12, scale=0.7)
    brass = worked('#7A440E', '#E0A038', '#FFC860', edge='#FFF0B4', metal=0.9, rough=0.28, relief='fine', strength=0.04)
    steel = worked('#4A5060', '#98A4B8', '#C4D0E2', edge='#FFFFFF', metal=0.9, rough=0.3, relief='hammered', strength=0.3)
    ash = worked('#8A5226', '#C98A48', '#E8B070', grain='z', rough=0.4, coat=0.4, strength=0.08)
    red = worked('#5C1410', '#A83226', '#C84A36', rough=0.5, relief='pebble', strength=0.2)
    felt = worked('#062E30', '#0E5A58', '#167C76', rough=0.85, coat=0, relief='fine', strength=0.2)

    # the wall: upright boards with a groove between, a panelled dado below, a beam above
    rng = L.seeded(4)
    x = -150
    i = 0
    while x < 150:
        w = 15 + rng.random() * 7
        b = box(w - 0.7, 5, 250, boards[(i * 2 + i // 3) % 3], at=(x + w / 2, 1 + rng.random() * 1.2, 72), bevel=1.1)
        b.data.transform(Matrix.Translation(V(0, 0, rng.random() * 400)))
        b.location.z -= 0
        x += w
        i += 1
    for o in list(scene.collection.objects):
        if o.name.startswith('box'):
            # the random slide above only shifts the grain; put the board itself back
            c = sum((Vector(q) for q in o.bound_box), Vector()) / 8
            o.location.z = 72 * U - c.z
    box(300, 12, 9, trim, at=(0, -4, FLOOR + 5), bevel=2)
    box(300, 7, 4, trim, at=(0, -4, FLOOR + 12), bevel=1.6)
    box(300, 16, 13, trim, at=(0, -6, 178), bevel=2.5)
    box(300, 9, 4, trim, at=(0, -4, 168), bevel=1.6)
    # floor boards run towards us
    x = -170
    i = 0
    deck = [worked(*c, edge='#D08C50', grain='y', rough=0.3, coat=0.6, strength=0.12, scale=0.5)
            for c in (('#3A1C0E', '#7A4422', '#A66A36'), ('#331809', '#6C3A1C', '#925A2C'), ('#40200F', '#84502A', '#B0743E'))]
    while x < 170:
        w = 21 + rng.random() * 5
        cut = -60 - rng.random() * 160
        for y0, y1 in ((0, cut), (cut, -420)):
            box(w - 0.5, abs(y1 - y0) - 0.5, 5, deck[(i * 2 + i // 3 + (y0 < 0)) % 3], at=(x + w / 2, (y0 + y1) / 2, FLOOR - 2.5), bevel=0.8)
            for s in (-1, 1):
                cyl(0.8, 0.6, brass, at=(x + w / 2 + s * w * 0.3, y0 - 5 if y0 < 0 else y1 + 5, FLOOR + 0.1))
        x += w
        i += 1
    # a round teal rug where the stand is put
    cyl(72, 1.4, felt, at=(0, -95, FLOOR + 0.7), sides=96, bevel=0.5)
    torus(70, 1.3, brass, at=(0, -95, FLOOR + 1.4))
    torus(58, 0.7, brass, at=(0, -95, FLOOR + 1.4))

    # tool rails left and right; the middle stays bare
    for s in (-1, 1):
        for zz in (152, 46) if s < 0 else (46,):
            box(62, 8, 5.5, trim, at=(s * 92, -4, zz), bevel=1.6)
            for q in (-26, 26):
                ball(2.2, brass, at=(s * 92 + q, -8.5, zz), detail=3)
    tool_hammer(-112, 148, 0.95, ash, steel)
    tool_hammer(-84, 147, 0.62, ash, brass)
    tool_tongs(-112, 46, steel)
    for i, w in enumerate((4, 5.5, 7)):
        tool_chisel(-94 + i * 11, 42, red if i == 1 else ash, steel, w)
    tool_chisel(66, 42, ash, steel, 6)
    tool_chisel(77, 42, red, steel, 4.5)
    tool_hammer(98, 43, 0.75, ash, steel)
    tool_tongs(116, 46, brass)

    # a workbench edge at each side in front of the dado, with jars and a crate of rough gems
    for s in (-1, 1):
        box(66, 34, 6, trim, at=(s * 112, -20, -12), bevel=2)
        for q in (-24, 20):
            box(7, 8, 38, trim, at=(s * 112 + q, -30, -34), bevel=1.6)
    for x, h, c in ((-122, 15, '#F5761F'), (-106, 11, '#22B866')):
        glass = rig.material('jar', c, rough=0.08, coat=1.0, emit=c, emit_strength=0.12)
        smooth_lathe([(0.1, 0), (5, 0), (6, 3), (6, h - 3), (4, h), (4, h + 2)], glass, at=(x, -22, -9))
        cyl(4.6, 3, ash, at=(x, -22, -6 + h), bevel=1)
    for x, y, c, h, a in ((-88, -26, '#2F86F0', 15, 12), (-83, -26, '#2F86F0', 10, 34), (-92, -26, '#6FB4FF', 10, -24)):
        L.crystal(h, 3.6, rig.gem('g', c, glow=0.25), at=(x, y, -10), rot=(0, a, 0))
    box(26, 18, 13, ash, at=(98, -22, -3), bevel=1.6)
    for i in range(8):
        c = ('#E5324A', '#FFB62E', '#1FCB74', '#2FB4F0')[i % 4]
        L.crystal(10, 3.6, rig.gem('g', c, glow=0.25), at=(89 + (i % 4) * 6, -27 + (i // 4) * 8, 0), rot=(rng.uniform(-20, 20), rng.uniform(-30, 30), 0))

    # the window on the right: evening behind small panes
    dusk = rig.material('dusk', '#000000', emit='#FFA650', emit_strength=1.15)
    n, l = dusk.node_tree.nodes, dusk.node_tree.links
    split = n.new('ShaderNodeSeparateXYZ')
    l.new(n.new('ShaderNodeTexCoord').outputs['Generated'], split.inputs[0])
    l.new(L._ramp(n, l, split.outputs['Z'], (0.05, '#E8602C'), (1.0, '#8E6A9A'), (0.35, '#FFA84E'), (0.62, '#FFD28A')),
          n['Principled BSDF'].inputs['Emission Color'])
    box(50, 1, 64, dusk, at=(92, -1.6, 98), bevel=0)
    # far hills against the last light
    hill = rig.material('hill', '#5A2A1C', rough=1.0, emit='#7A3420', emit_strength=0.5)
    extrude([(-25, -32), (25, -32), (25, -15), (15, -9), (6, -17), (-6, -12), (-16, -20), (-25, -14)], 1, hill, at=(92, -2.6, 98), bevel=0)
    for q in (-26, 26):
        box(6, 9, 70, trim, at=(92 + q, -5, 98), bevel=1.6)
    for q in (-34, 34):
        box(58, 10, 6, trim, at=(92, -5, 98 + q), bevel=1.6)
    for q in (-8.5, 8.5):
        box(2.4, 5, 64, trim, at=(92 + q, -4, 98), bevel=0.7)
    for q in (-11, 11):
        box(50, 5, 2.4, trim, at=(92, -4, 98 + q), bevel=0.7)

    # a brass oil lamp upper left, on a bracket
    glow = L.ember_glow('#FFF3C8', '#FFB347', 5.5)
    smooth = lambda pts, m, at: smooth_lathe(pts, m, at=at)  # noqa: E731
    at = (-76, -26, 88)
    tube([(-76, -2, 82), (-76, -14, 79), (-76, -26, 82)], 2.0, brass)
    cyl(6.5, 2.5, brass, at=(-76, -1.5, 82), rot=(90, 0, 0), bevel=0.8)
    smooth([(0.1, -8), (6, -7), (10, -2), (8, 3), (4.6, 5), (5.4, 7), (5.4, 9)], brass, at)
    chimney = rig.material('chimney', '#FFE6B8', rough=0.05, transmission=1.0, ior=1.1)
    c = smooth([(4.8, 8), (7.8, 14), (7.0, 20), (4.2, 27), (3.8, 33)], chimney, at)
    c.visible_shadow = False
    smooth([(0.1, 8), (2.4, 10.5), (2.6, 14), (1.2, 19), (0.1, 23)], glow, at).visible_shadow = False
    torus(5.4, 1.0, brass, at=(at[0], at[1], at[2] + 8.6))

    # light: the lamp, the window's evening, a soft pool on the floor, and a cool breath from the right
    light('POINT', (-76, -36, 106), 52, '#FFC070', size=5)
    light('AREA', (92, -26, 98), 44, '#FFB468', size=50, size_y=60, to=(10, -190, FLOOR))
    light('AREA', (-60, -330, 270), 380, '#FFEBCC', size=60, to=(0, -80, -30))
    light('AREA', (230, -200, 90), 80, '#8CD6FF', size=80, to=(20, -20, 20))
    scene.cycles.use_denoising = True
    # rays without end make a small lamp noisy
    scene.cycles.sample_clamp_indirect = 3
    img = shot(768, 1024, 36).convert('RGB')

    # focus: the wall is out of it, the floor is sharp; the seam between the two lies on the skirting
    w, h = img.size
    soft = img.filter(ImageFilter.GaussianBlur(3))
    line = int(h * (0.5 + (24 - 24 - FLOOR) / 320))
    ramp = Image.linear_gradient('L').resize((w, 60))
    mask = Image.new('L', (w, h), 0)
    mask.paste(255, (0, line, w, h))
    mask.paste(ramp, (0, line - 40))
    img = Image.composite(img, soft, mask)
    # the calm middle: a warm dusk 300 px wide behind the hammer, and corners that fall away
    calm = Image.new('L', (w, h), 0)
    ImageDraw.Draw(calm).ellipse((w / 2 - 190, 40, w / 2 + 190, line + 40), fill=125)
    calm = calm.filter(ImageFilter.GaussianBlur(70))
    img = Image.composite(Image.new('RGB', (w, h), '#2A1710'), img, calm)
    img = ImageEnhance.Color(img).enhance(1.1)
    write(img, 'shop_room', 160_000)


# ---------------------------------------------------------------- the stand
def anvil(steel, bright):
    """A squat block anvil, seen from the front: waist, foot, and a crown wide enough for the notch."""
    box(62, 34, 6, steel, at=(0, 0, 3), bevel=2.2)
    box(46, 27, 8, steel, at=(0, 0, 9), bevel=2.5, taper=(0.72, 0.8))
    box(34, 23, 8, steel, at=(0, 0, 15), bevel=1.5)
    box(48, 28, 7, steel, at=(0, 0, 20), bevel=2.5, taper=(1.35, 1.18))
    return box(70, 34, 10, bright, at=(0, 0, 27.6), bevel=2.4)


def stand():
    scene = rig.reset(view=198 * U, tilt=table.TILT)
    scene.view_settings.exposure = 0.25
    strip = rig._area((-1.2, -5.2, 5.4), 150, (1.0, 0.95, 0.86), 4.0)
    strip.data.shape, strip.data.size_y = 'RECTANGLE', 0.35
    walnut = worked('#3A1B0C', '#8A4A22', '#B8743A', edge='#E8A45C', grain='x', rings=False, rough=0.34, coat=0.6, strength=0.1, scale=0.8)
    brass = worked('#8E5414', '#F0AE40', '#FFCF70', edge='#FFF4C8', metal=0.88, rough=0.26, relief='fine', strength=0.04)
    steel = worked('#2C3444', '#56637C', '#7E8EAC', edge='#D8E4F6', metal=0.85, rough=0.36, relief='hammered', strength=0.7)
    bright = worked('#6E7E9A', '#A9BAD6', '#D4E2F6', edge='#FFFFFF', metal=0.75, rough=0.3, relief='brushed', strength=0.05)
    velvet = worked('#4A0A14', '#8C1626', '#B0283A', rough=0.9, coat=0, wear=0, relief='fine', strength=0.15)
    gem = rig.gem('teal', '#19CDB6', glow=0.3)
    # turned walnut plinth between two brass hoops
    smooth_lathe([(50, -27), (52, -25.5), (52, -21.5), (49.5, -19.5), (47, -18), (46, -13), (47.5, -9), (47.5, -6.5), (45.5, -4.6), (0.1, -4.6)],
                 walnut, sides=128)
    torus(51.6, 1.6, brass, at=(0, 0, -23.4))
    torus(46.8, 1.2, brass, at=(0, 0, -17))
    torus(47.2, 1.2, brass, at=(0, 0, -8))
    for i in range(24):
        a = math.tau * (i + 0.5) / 24
        ball(1.5, brass, at=(46.4 * math.cos(a), 46.4 * math.sin(a), -12.6), detail=3)
    top = anvil(steel, bright)
    top.parent = None
    for o in list(scene.collection.objects):
        if o.name.startswith('box') and o is not top:
            o.location.z += -5 * U
    top.location.z += -5 * U
    # the notch: a brass eye let into the anvil's face, lined with red velvet that dips to hold the pommel
    hole = cyl(13.4, 9, bright, at=(0, 0, 27), bevel=0)
    L.carve(top, [hole])
    smooth_lathe([(0.1, 23.4), (6, 23.6), (10.6, 25), (12.6, 27.4), (12.2, 28.8)], velvet)
    torus(13.0, 1.5, brass, at=(0, 0, 27.8))
    for s in (-1, 1):
        cyl(3.2, 3, brass, at=(s * 27, -17.4, 22.6), rot=(90, 0, 0), bevel=1)
        # the jeweller's plate on the waist
    cyl(6.4, 3, brass, at=(0, -13, 10.4), rot=(90, 0, 0), bevel=1)
    L.set_gem(3.6, 4.2, gem, brass, at=(0, -14.8, 10.4), sides=8)
    # camera: 640 px show 198 units, the notch lands on (320, 96)
    a = math.radians(table.TILT)
    up = Vector((0, math.sin(a), math.cos(a)))
    k = 640 / 198
    scene.camera.location += V(0, 0, 26.5) - up * ((160 - 96) / k * U)
    img = shot(640, 320, 64).convert('RGBA')
    alpha = img.getchannel('A')
    img = ImageEnhance.Color(img.convert('RGB')).enhance(1.12)
    img.putalpha(alpha)
    img = table.keyline(img, 1.8)
    # the shadow it stands in, leaning away from the lamp
    foot = alpha.point(lambda v: 255 if v > 128 else 0).getbbox()
    shade = Image.new('L', img.size, 0)
    ImageDraw.Draw(shade).ellipse((foot[0] - 4, foot[3] - 112, foot[2] + 26, foot[3] + 6), fill=135)
    base = Image.new('RGBA', img.size, (*table.SHADOW, 0))
    base.putalpha(shade.filter(ImageFilter.GaussianBlur(7)))
    base.alpha_composite(img)
    print('STAND bounds', foot, flush=True)
    write(base, 'shop_stand', 60_000)


# ---------------------------------------------------------------- the lamp's light alone
def lamp():
    """A pool of light with soft shafts, on black: added over the room, stronger or weaker per hammer."""
    n = 512
    img = Image.new('L', (n, n), 0)
    px = img.load()
    for y in range(n):
        for x in range(n):
            dx, dy = (x - n * 0.5) / (n * 0.5), (y - n * 0.46) / (n * 0.5)
            d = math.hypot(dx, dy * 1.02)
            v = max(0.0, 1 - d * d) ** 1.7
            # the shafts fall from the upper left, as the key does
            t = math.atan2(dy + 1.35, dx + 1.35)
            v *= 0.86 + 0.14 * math.sin(t * 31) * math.sin(t * 13 + 1)
            px[x, y] = int(min(1, v * 0.8) * 255)
    img = img.filter(ImageFilter.GaussianBlur(5))
    edge = Image.new('L', (n, n), 0)
    ImageDraw.Draw(edge).ellipse((14, 14, n - 14, n - 14), fill=255)
    img = ImageChops.multiply(img, edge.filter(ImageFilter.GaussianBlur(6)))
    rgb = Image.merge('RGB', (img, img.point(lambda v: int(v * (0.70 + 0.16 * v / 255))), img.point(lambda v: int(v * (0.36 + 0.3 * v / 255)))))
    write(rgb, 'shop_lamp', 30_000)


if __name__ == '__main__':
    os.makedirs(table.SCRATCH, exist_ok=True)
    for a in [a for a in sys.argv[1:] if not a.startswith('--')] or ('room', 'stand', 'lamp'):
        dict(room=room, stand=stand, lamp=lamp)[a]()
