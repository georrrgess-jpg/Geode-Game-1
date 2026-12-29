"""The crystal cabinet of the Crystals page: one case of six niches, a niche with its lamp lit, the great niche of a card, the metal rings and the smith's tongs.

    python art/cabinet.py [case lit stand rings tongs caustic] [--look DIR]

Everything goes to src/assets/crystal/cabinet_<name>.webp, so it travels as the pack `crystal-cabinet`.
1 unit = 1 CSS px on a page 390 wide. A cabinet is 374 x 306: a crown of 48 with a plate for the name,
two rows of three niches (each 118.7 x 122) and a plinth of 14. shelf.css lays the crystals over it by those numbers.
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

W, H = 374, 306
SIDE, CROWN, FOOT = 9, 48, 14
CW, CH = (W - 2 * SIDE) / 3, (H - CROWN - FOOT) / 2   # one niche: 118.7 x 122
LEDGE = 13        # the floor of a niche above its lower edge
R, SPRING, RISE = 50, 76, 33   # half the opening, where its arch begins, how far it rises
LOOK = sys.argv[sys.argv.index('--look') + 1] if '--look' in sys.argv else None


def stage(w, h, tilt=7):
    scene = rig.reset(view=max(w, h) * U, tilt=tilt)
    scene.camera.location = scene.camera.location + V(0, 0, h / 2)
    scene.cycles.adaptive_threshold = 0.03
    scene.render.threads = os.cpu_count()
    for o in scene.collection.objects:  # a flat plank would mirror the key light as one white patch
        if o.type == 'LIGHT' and abs(o.location.x) > 4:
            o.visible_glossy = False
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


def arch(cx, r, z0=LEDGE, n=28, base=0.0):
    """The opening of a niche: a basket arch, `r` half as wide, standing on z0."""
    rise = RISE + r - R
    pts = [(cx - r, base + z0)]
    pts += [(cx - r * math.cos(math.pi * i / n), base + SPRING + rise * math.sin(math.pi * i / n) ** 0.86) for i in range(n + 1)]
    return pts + [(cx + r, base + z0)]


def brass():
    return worked('#7A440E', '#E0A038', '#FFC860', edge='#FFF0B4', metal=0.95, rough=0.24, relief='fine', strength=0.03)


def lamp_light(at, energy, size, to):
    data = bpy.data.lights.new('l', 'AREA')
    data.energy, data.color, data.size = energy, rig.linear('#FFDFA6')[:3], size * U
    o = L.link(bpy.data.objects.new('l', data))
    o.location = V(*at)
    o.rotation_euler = (V(*to) - V(*at)).to_track_quat('-Z', 'Y').to_euler()


def velvet(dark='#042422', main_='#063531', sheen='#4FC4AC'):
    """Bottle green velvet: dark where one looks straight at it, a soft bloom where it turns away."""
    m = rig.material('velvet', main_, rough=0.95)
    n, l = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']
    pile = n.new('ShaderNodeTexNoise')
    pile.inputs['Scale'].default_value, pile.inputs['Detail'].default_value = 1.1, 1.5
    ramp = n.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.3, rig.linear(dark)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.75, rig.linear(main_)
    coord = n.new('ShaderNodeTexCoord')
    l.new(coord.outputs['Object'], pile.inputs['Vector'])
    l.new(pile.outputs['Fac'], ramp.inputs['Fac'])
    l.new(ramp.outputs['Color'], p.inputs['Base Color'])
    p.inputs['Sheen Weight'].default_value = 0.45
    p.inputs['Sheen Tint'].default_value = rig.linear(sheen)
    p.inputs['Specular IOR Level'].default_value = 0.1
    return m


def woods():
    return (worked('#3E1A0A', '#8A4A20', '#BC7234', edge='#F2B468', grain='x', rough=0.4, coat=0.18, strength=0.1, scale=0.55),
            worked('#2C1108', '#66331A', '#90502A', edge='#D08A4C', grain='x', rough=0.4, coat=0.25, strength=0.1, scale=0.6))


def seen(at):
    """The camera looks a little down: what stands further forward is seen lower. Undoes that."""
    x, y, z = at
    return x, y, z - y * math.tan(math.radians(TILT))


TILT = 7


def picture_lamp(x, y, z, glass, gold, k=1.0):
    """A small brass shade over a niche, its light tube below."""
    cyl(2.2 * k, 5 * k, gold, at=(x, y + 3, z + 4 * k), rot=(90, 0, 0), bevel=0.5)
    tube([(x, y + 3, z + 4 * k), (x, y - 5 * k, z + 6.5 * k), (x, y - 8 * k, z + 2 * k)], 1.1 * k, gold)
    cyl(3.5 * k, 26 * k, gold, at=(x, y - 8 * k, z), rot=(0, 90, 0), bevel=1.3 * k)
    for s in (-1, 1):
        ball(2.5 * k, gold, at=(x + s * 13.2 * k, y - 8 * k, z), detail=4)
    cyl(2.1 * k, 21 * k, glass, at=(x, y - 10 * k, z - 2.6 * k), rot=(0, 90, 0), bevel=0.8 * k)


def build_case(lit):
    """Two rows of three niches between fluted pilasters, a crown with a brass plate for the name, a plinth."""
    stage(W, H, TILT)
    walnut, dark = woods()
    gold, cloth = brass(), velvet()
    glass = rig.material('tube', '#FFF3C8' if lit else '#8E7C58', rough=0.4, emit='#FFE2A0' if lit else None, emit_strength=5.0 if lit else 0)
    for row in range(2):
        z0 = FOOT + row * CH
        for i in range(3):
            cx = -W / 2 + SIDE + CW * (i + 0.5)
            half = CW / 2 + 0.2
            # the front, cut out in the shape of the arch
            front = [(cx - half, z0), (cx - half, z0 + CH), (cx + half, z0 + CH), (cx + half, z0)]
            extrude(front + [(x, max(z, z0)) for x, z in reversed(arch(cx, R, 0, base=z0))], 9, walnut, bevel=1.0)
            # a round back of velvet, like the apse of a chapel
            k = 14
            rows_ = [(cx - (R + 3) * math.cos(math.pi * j / k), 4 + 30 * math.sin(math.pi * j / k)) for j in range(k + 1)]
            verts = [V(x, y, z) for z in (z0 - 2, z0 + CH) for x, y in rows_]
            me = bpy.data.meshes.new('back')
            me.from_pydata(verts, [], [[j, j + 1, j + k + 2, j + k + 1] for j in range(k)])
            for poly in me.polygons:
                poly.use_smooth = True
            me.materials.append(cloth)
            L.link(bpy.data.objects.new('back', me))
            # floor: a velvet pad with a gold cord
            box(R * 2 + 8, 40, 5, dark, at=(cx, 14, z0 + LEDGE - 5), bevel=0.8)
            box(R * 2 - 8, 30, 3.4, cloth, at=(cx, 10, z0 + LEDGE - 1.6), bevel=1.6)
            tube([V(x, -5.2, z) / U for x, z in arch(cx, R + 1.0, base=z0)], 1.7, gold)
            tube([V(x, -4.9, z) / U for x, z in arch(cx, R + 4.6, LEDGE, base=z0)], 0.6, gold)
            picture_lamp(cx, -6, z0 + SPRING + RISE + 3.5, glass, gold)
            for s in (-1, 1):  # a leaf of brass in each corner over the arch
                for a, ln in ((0, 9), (38, 6.5), (-38, 6.5)):
                    q = math.radians(-135 if s < 0 else -45) + math.radians(a)
                    q = math.radians(-45 if s < 0 else -135) + math.radians(a)
                    x1, z1 = cx + s * (half - 5.5), z0 + CH - 6.5
                    tube([(x1, -5, z1), (x1 + math.cos(q) * ln * 0.5, -6.4, z1 + math.sin(q) * ln * 0.5), (x1 + math.cos(q) * ln, -5, z1 + math.sin(q) * ln)],
                         1.7, gold, radii=[0.6, 1.0, 0.15])
                ball(1.7, gold, at=(cx + s * (half - 5.5), -5.8, z0 + CH - 6.5), detail=3)
            if lit:
                lamp_light((cx, 2, z0 + SPRING + RISE - 5), 150, 12, (cx, 30, z0 + 44))
                lamp_light((cx, -20, z0 + SPRING + 10), 16, 24, (cx, 10, z0 + 6))
        # the shelf in front of the row, moulded, with a lip of brass
        box(W, 14, 9, dark, at=(0, -4, z0 + LEDGE - 7.5), bevel=1.8)
        box(W, 3, 2.6, gold, at=(0, -11.4, z0 + LEDGE - 4.6), bevel=0.9)
        for i in range(4):  # fluted pilasters with brass foot and head
            x = -W / 2 + SIDE + CW * i + (0 if 0 < i < 3 else (-4 if i == 0 else 4))
            zz = z0 + LEDGE + (CH - LEDGE) / 2 - 1
            box(9, 6, CH - LEDGE - 6, dark, at=(x, -5, zz), bevel=1.0)
            for d in (-2.2, 0, 2.2):
                cyl(0.9, CH - LEDGE - 24, walnut, at=(x + d, -8.2, zz), bevel=0.4)
            for zc in (z0 + LEDGE + 3, z0 + CH - 7):
                box(11, 8, 5, gold, at=(x, -5.6, zc), bevel=1.2)
    # plinth
    box(W, 18, FOOT + 1, dark, at=(0, -4, FOOT / 2 - 1), bevel=2.0)
    box(W, 3, 2.2, gold, at=(0, -13, 3), bevel=0.8)
    # crown: a moulded cornice with a broad brass plate for the name
    top = H - CROWN
    box(W, 12, CROWN - 8, walnut, at=(0, -1, top + (CROWN - 8) / 2), bevel=1.0)
    box(W, 16, 6, dark, at=(0, -3, top + 2.4), bevel=1.6)
    box(W, 2.6, 2.2, gold, at=(0, -11.6, top + 2.8), bevel=0.8)
    box(W, 26, 7, dark, at=(0, -4, H - 6.6), bevel=2.2)
    box(W, 20, 5, walnut, at=(0, -4, H - 12.2), bevel=2.0)
    box(W, 2.4, 2, gold, at=(0, -17.6, H - 8), bevel=0.8)
    w, h, z = 92, 13, top + 21
    plate = [(-w, z - h + 5), (-w + 5, z - h), (w - 5, z - h), (w, z - h + 5), (w, z + h - 5), (w - 5, z + h), (-w + 5, z + h), (-w, z + h - 5)]
    extrude(plate, 4, gold, at=(0, -9, 0), bevel=1.4)
    night = worked('#1C0B05', '#3A1A0C', '#4E2612', edge='#7A4420', rough=0.4, strength=0.05)
    extrude([(x * 0.965, z + (q - z) * 0.76) for x, q in plate], 2, night, at=(0, -11, 0), bevel=0.8)
    for s in (-1, 1):
        ball(1.6, gold, at=(s * (w + 7), -8, z), detail=3)
        for a in (60, 0, -60):
            q = math.radians(a)
            tube([(s * (w + 7), -7.6, z), (s * (w + 7 + math.cos(q) * 7), -9, z + math.sin(q) * 7), (s * (w + 7 + math.cos(q) * 13), -7.6, z + math.sin(q) * 10)],
                 1.7, gold, radii=[0.7, 1.0, 0.1])


def case():
    """The cabinet with its lamps out."""
    build_case(False)
    shoot('case', W, H, 3, 92_000)


def lit():
    """The same niche with its lamp burning, cut out along the arch: laid over the seat of a crystal that is found."""
    build_case(True)
    scene = bpy.context.scene
    f = 0.5 if LOOK else 1
    k = 3
    scene.render.resolution_x, scene.render.resolution_y = round(W * k * f), round(H * k * f)
    scene.cycles.samples = 12 if LOOK else 40
    path = os.path.join(os.environ.get('GEAR_SCRATCH', '/tmp'), 'cabinet_lit.png')
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = Image.open(path).convert('RGBA')
    kf = k * f
    # the middle niche of the lower row
    x0, y0 = (SIDE + CW) * kf, (H - FOOT - CH) * kf
    size = (round(CW * kf), round(CH * kf))
    cell = img.crop((round(x0), round(y0), round(x0) + size[0], round(y0) + size[1]))
    from PIL import ImageDraw, ImageFilter
    mask = Image.new('L', size, 0)
    d = ImageDraw.Draw(mask)
    d.polygon([((x + CW / 2) * kf, (CH - z) * kf) for x, z in arch(0, R + 2.6, LEDGE - 8)], fill=255)
    d.rounded_rectangle([(CW / 2 - 19) * kf, (CH - SPRING - RISE - 14) * kf, (CW / 2 + 19) * kf, (CH - SPRING - RISE + 6) * kf], 6 * kf, fill=255)
    # the light that hangs in the air under the lamp: a bright pool at the top, fading before it reaches the crystal's foot
    import numpy as np
    px = np.asarray(cell.convert('RGB')).astype(float) / 255
    yy, xx = np.mgrid[0:size[1], 0:size[0]] / kf
    dx, dz = xx - CW / 2, yy - (CH - SPRING - RISE + 1)
    down = np.clip(dz, 0, None)
    beam = np.exp(-(dx / (12 + down * 0.42)) ** 2) * np.exp(-down / 46) * (dz > -1)
    wash = np.exp(-(dx / 40) ** 2 - ((dz - 34) / 34) ** 2)
    glow = (beam * 0.5 + wash * 0.2)[..., None] * np.array([1.0, 0.93, 0.68])
    cell = Image.fromarray(((1 - (1 - px) * (1 - np.clip(glow, 0, 0.9))) * 255).astype('uint8'))
    cell.putalpha(mask.filter(ImageFilter.GaussianBlur(1.6 * kf)))
    out = os.path.join(LOOK or os.path.join(rig.ASSETS, 'crystal'), 'cabinet_lit.webp')
    cell.save(out, 'WEBP', quality=84, alpha_quality=92, method=6)
    print('WROTE', out, cell.size, os.path.getsize(out))


def stand():
    """The great niche of a crystal's own card: velvet curtains, one lamp, a turntable of walnut and brass."""
    w, h = 344, 280
    stage(w, h, 9)
    walnut, dark = woods()
    gold, cloth = brass(), velvet('#04211F', '#06322F')
    glass = rig.material('tube', '#FFF3C8', rough=0.4, emit='#FFE2A0', emit_strength=6.0)
    # one hanging of velvet: smooth in the middle, in folds to the sides
    n, m = 260, 12
    verts = []
    for j in range(m + 1):
        for i in range(n + 1):
            x = -w * 0.62 + w * 1.24 * i / n
            q = max(0.0, min(1.0, (abs(x) - 62) / 60))
            fold = q * q * (3 - 2 * q) * (7.5 * math.sin(x * 0.21 + 0.4 * math.sin(j * 0.5 + x * 0.05)) + 3 * math.sin(x * 0.47 + 1 + j * 0.12))
            verts.append(V(x, 60 - 34 * (abs(x) / (w * 0.62)) ** 2 + fold, -30 + (h + 60) * j / m))
    me = bpy.data.meshes.new('hanging')
    me.from_pydata(verts, [], [[j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i] for j in range(m) for i in range(n)])
    for poly in me.polygons:
        poly.use_smooth = True
    me.materials.append(cloth)
    L.link(bpy.data.objects.new('hanging', me))
    box(w * 1.3, 200, 10, dark, at=(0, -20, -3), bevel=1)
    table = -12
    L.lathe([(0, 0), (118, 0), (122, 3), (122, 9), (117, 12), (0, 12)], walnut, at=(0, table, 2), sides=96)
    L.lathe([(118, 3.4), (123.6, 4.6), (123.6, 7.4), (118, 8.6)], gold, at=(0, table, 2), sides=96)
    L.lathe([(0, 12), (104, 12), (107, 14), (104, 17), (0, 17)], gold, at=(0, table, 2), sides=96)
    L.lathe([(0, 17), (99, 17), (97, 19), (0, 19.4)], cloth, at=(0, table, 2), sides=96)
    for i in range(24):
        a = math.tau * (i + 0.5) / 24
        ball(1.9, gold, at=(math.cos(a) * 112.5, table + math.sin(a) * 112.5, 15), detail=3)
    picture_lamp(0, -30, h - 16, glass, gold, 2.3)
    lamp_light((0, -6, h - 34), 420, 30, (0, 46, 90))
    lamp_light((0, -30, h - 26), 260, 26, (0, -12, 0))
    shoot('stand', w, h, 3, 60_000)


def caustic():
    """Light a gem throws on its table: thin bright threads. Drawn by numbers; two of them drift over each other."""
    import numpy as np
    w, h = 256, 96
    y, x = np.mgrid[0:h, 0:w].astype(float)
    u, v = (x / w - 0.5) * 2, (y / h - 0.5) * 2
    rnd = np.random.default_rng(5)
    a, b = u * 9 + 40, v * 3.6 + 40
    for q in range(4):
        a, b = a + 0.8 * np.sin(b * (1.1 + 0.3 * q) + q * 2), b + 0.8 * np.sin(a * (1.2 + 0.2 * q) + q * 1.3)
    threads = np.exp(-np.abs(np.sin(a)) * 5.5) + np.exp(-np.abs(np.sin(b * 1.3)) * 6.5) + rnd.random() * 0
    fade = np.clip(1 - np.hypot(u, v), 0, 1) ** 0.8
    alpha = np.clip(threads * 0.9, 0, 1) * fade
    img = np.dstack([np.full((h, w), 255), np.full((h, w), 250), np.full((h, w), 226), alpha * 255]).astype('uint8')
    out = os.path.join(LOOK or os.path.join(rig.ASSETS, 'crystal'), 'cabinet_caustic.webp')
    Image.fromarray(img, 'RGBA').save(out, 'WEBP', quality=70, alpha_quality=70, method=6)
    print('WROTE', out, os.path.getsize(out))


def rings():
    """The frame a crystal earns, laid over its own arch."""
    metals = {
        1: lambda: worked('#6A3014', '#C87838', '#F0A868', edge='#FFD8A8', metal=0.95, rough=0.26, relief='fine', strength=0.03),
        2: lambda: worked('#5A6474', '#C4D0E0', '#EEF4FF', edge='#FFFFFF', metal=0.95, rough=0.2, relief='fine', strength=0.03),
        3: lambda: worked('#9A5A08', '#FFC53F', '#FFE08A', edge='#FFF8D0', metal=0.95, rough=0.18, relief='fine', strength=0.03),
    }
    for k, make in metals.items():
        stage(CW, CH, TILT)
        m = make()
        tube([V(x, -6.6, z) / U for x, z in arch(0, R + 1.4, LEDGE + 1)], 2.7, m)
        tube([V(x, -6, z) / U for x, z in arch(0, R + 5.2, LEDGE + 1)], 1.1, m)
        for s in (-1, 1):
            box(10, 8, 6, m, at=(s * (R + 2.4), -8, LEDGE + 2), bevel=1.4)
            if k > 1:
                ball(3.6, m, at=(s * (R + 2.4), -9, SPRING - 2), detail=4)
                for d in (-1, 1):  # a leaf up and a leaf down
                    tube([(s * (R + 2.4), -8.6, SPRING - 2 + d * 4), (s * (R + 3.6), -9.4, SPRING - 2 + d * 10), (s * (R + 1.8), -8, SPRING - 2 + d * 16)], 2.2, m,
                         radii=[0.7, 1, 0.1])
            if k == 3:
                L.set_gem(3.4, 3.4, rig.gem('g', '#E5324A', 0.3), m, at=(s * (R + 2.4), -11.4, SPRING - 2), sides=8)
        shoot(f'ring{k}', CW, CH, 3, 16_000)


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
    jobs = [a for a in sys.argv[1:] if a in ('case', 'lit', 'stand', 'rings', 'tongs', 'caustic')] or ['case', 'lit', 'stand', 'rings', 'tongs', 'caustic']
    for j in jobs:
        globals()[j]()
