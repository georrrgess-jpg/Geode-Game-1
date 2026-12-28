"""The cart mole: src/assets/critter/mole-0..2.webp (324 x 270, walking to the right) and cart.webp (272 x 218).

He is Delver, the mole of the Deep Dig: shovel paws, brass cap with an amber lamp, goggles, a red scarf.
0 = between two steps, tall, looking about; 1 and 2 = the two long strides, low behind his load.
Feet and wheels stand near the bottom edge; src/render/fxMole.ts draws them in boxes of 192 x 160 and 160 x 128.

    python art/critter.py [--preview folder] [mole-0 mole-1 mole-2 cart]
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402,F401  (must come before bmesh)
from mathutils import Matrix, Vector  # noqa: E402
from PIL import Image, ImageFilter  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import icons_lib  # noqa: E402
from hammers_lib import U, ball, box, cyl, glow, group, metal, rivet, torus, tube  # noqa: E402

WIDE = {'cart': 272}  # the moles are 324


def coat(name, dark, main, light):
    m = L.mottled(rig.material(name, main, rough=0.62, coat=0.05), dark, light, scale=5.0)
    return m


def fur(center, scale, mat, count=1500, length=4.6, comb=(-0.55, 0.0, -0.75), rot=0.0, keep=lambda d: True, seed=1, unit=U):
    """Short strands over an ellipsoid: thin bent blades, all in one mesh, combed one way."""
    rnd = random.Random(seed)
    turn = Matrix.Rotation(math.radians(rot), 3, 'Y')
    comb = Vector(comb)
    verts, faces = [], []
    for i in range(count):
        z = 1 - 2 * (i + 0.5) / count
        a = i * 2.399963
        d = Vector((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z))
        if d.y > 0.55 or not keep(d):
            continue
        p = turn @ Vector((d.x * scale[0], d.y * scale[1], d.z * scale[2]))
        n = (turn @ Vector((d.x / scale[0], d.y / scale[1], d.z / scale[2]))).normalized()
        along = comb - n * comb.dot(n)
        along = (along.normalized() if along.length > 0.01 else Vector((0, 0, -1)))
        k = length * rnd.uniform(0.7, 1.25)
        along = (along + n * rnd.uniform(0.35, 0.6) + Vector((rnd.uniform(-0.2, 0.2), 0, rnd.uniform(-0.2, 0.2)))).normalized()
        side = along.cross(n).normalized() * k * 0.26
        base = Vector(center) + p - n * 0.6
        tip = base + along * k
        j = len(verts)
        verts += [tuple(q * unit) for q in (base - side, base + side, base + n * k * 0.22, tip)]
        faces += [(j, j + 2, j + 3), (j + 2, j + 1, j + 3), (j + 1, j, j + 3)]
    me = bpy.data.meshes.new('fur')
    me.from_pydata(verts, [], faces)
    me.materials.append(mat)
    o = bpy.data.objects.new('fur', me)
    bpy.context.scene.collection.objects.link(o)
    return o


def furry(center, scale, skin, hair, rot=0.0, **kw):
    ball(1, skin, at=center, scale=scale, rot=(0, rot, 0))
    fur(center, scale, hair, rot=rot, **kw)


def paw(at, skin, claw, turn=0.0, k=1.0):
    """A broad shovel of a hand with four pale claws. turn 0 = claws forward, 90 = down."""
    x, y, z = at
    c, s = math.cos(math.radians(turn)), -math.sin(math.radians(turn))
    ball(1, skin, at=at, scale=(9.5 * k, 8 * k, 8 * k))
    for i in range(4):
        dy, up = -5.4 + i * 3.6, (3.4, 5.6, 5.0, 2.6)[i] - 4
        a = (x + c * 6 * k - s * up * k, y + dy * k, z + s * 6 * k + c * up * k)
        b = (x + c * 15 * k - s * up * 1.3 * k, y + dy * 1.2 * k, z + s * 15 * k + c * up * 1.1 * k - 1.5 * k)
        tube([a, b], 2.5 * k, claw, radii=[1.1, 0.35])


def mole(step):
    """step 0 = tall between two steps, 1 and 2 = the strides. He faces +x."""
    skin, hair = coat('skin', '#5A3018', '#6E3E20', '#7E4826'), coat('hair', '#55301A', '#8A5229', '#C08048')
    cream, down = coat('cream', '#D2A068', '#EBC48E', '#F8DEB0'), coat('down', '#D8AA70', '#F0CE9A', '#FFEBC4')
    pink = rig.material('pink', '#F07C7A', rough=0.4, coat=0.5, emit='#F07C7A', emit_strength=0.08)
    nose = rig.material('nose', '#E8445E', rough=0.08, coat=1.0, emit='#E8445E', emit_strength=0.12)
    claw = rig.material('claw', '#FFF0D2', rough=0.25, coat=0.6, emit='#FFF0D2', emit_strength=0.06)
    ink = rig.material('ink', '#22120C', rough=0.12, coat=1.0)
    spark = glow('#FFFFFF', 2.0)
    brass, edge = metal('#F5AE2A', 0.24, coat=0.6), metal('#FFDC84', 0.2, coat=0.6)
    lamp, wick = glow('#FFB52E', 1.3), glow('#FFF3C4', 2.2)
    red = L.enamel('#D8283E', rough=0.45, emit=0.06)
    strap = rig.material('strap', '#5C2F17', rough=0.5, coat=0.2)
    white = rig.material('white', '#FFF6E6', rough=0.1, coat=1.0, emit='#FFF6E6', emit_strength=0.25)
    stride = step != 0

    # everything above the hips leans on this: low and forward in a stride, straight up between
    def lean(x, z):
        a = math.radians(17 if stride else -7)
        dx, dz = x, z - 24
        return x * 0 + dx * math.cos(a) + dz * math.sin(a), 24 + dz * math.cos(a) - dx * math.sin(a) - (3 if stride else 0)

    def at(x, y, z):
        px, pz = lean(x, z)
        return px, y, pz

    turn = 17 if stride else -7

    def body():
        # legs: in a stride one paw is thrown out in front and the other pushes off its toes behind
        near, far = {0: ((2, 7, 0), (12, 14, -30)), 1: ((30, 7, -10), (-34, 13, 44)), 2: ((-34, 12, 44), (28, 7, -10))}[step]
        for (fx, fz, tip), y in ((far, 11), (near, -13)):
            hip = at(0, y * 0.8, 20)
            tube([hip, ((hip[0] + fx) / 2 + 4, y, (hip[2] + fz) / 2 + 3), (fx - 2, y, fz + 2)], 8, skin, radii=[1.15, 1.0, 0.8])
            paw((fx + 2, y, fz), pink, claw, turn=tip * 0.8 + 6, k=0.96)
        # tail
        tail = at(-26, 0, 20)
        tube([tail, (tail[0] - 9, 0, tail[2] + 1), (tail[0] - 16, 0, tail[2] + (9 if stride else 5))], 3.4, pink, radii=[1.2, 0.9, 0.3])
        c = at(-1, 0, 39)
        furry(c, (27, 25, 25), skin, hair, rot=turn, count=2100, length=6.0, seed=2)
        c = at(7, -8, 37)
        furry(c, (20.5, 20, 19.5), cream, down, rot=turn, count=1100, length=4.4, seed=3)
        # braces and a brass buckle
        tube([at(-20, -20, 50), at(-6, -25.4, 38), at(4, -29, 24)], 2.6, strap)
        # scarf
        c = at(2, -2, 58)
        torus(21.5, 5.0, red, at=c, rot=(0, turn + 6, 0))
        a, b = at(-16, -16, 58), (14 if stride else 6)
        tube([a, (a[0] - b, -17, a[2] + (3 if stride else -5)), (a[0] - b * 2.3, -15, a[2] + (9 if stride else -13))], 5.4, red,
             radii=[1, 1.05, 0.55])

        # head: broad, with a soft cone of a snout
        tilt = 4 if stride else -10
        def hd(x, y, z):
            q = math.radians(tilt)
            hx, hz = lean(*((0, 73) if stride else (5, 73)))
            return hx + x * math.cos(q) + z * math.sin(q), y, hz + z * math.cos(q) - x * math.sin(q)

        furry(hd(0, 0, 0), (25.5, 24, 20), skin, hair, rot=tilt, count=1900, length=5.4, seed=4)
        for y in (-25, 20):
            ball(1, pink, at=hd(-9, y, -1), scale=(5, 4, 6.5))
        furry(hd(18, -5, -7), (19, 16, 12), cream, down, rot=tilt + 4, count=900, length=3.6, comb=(-1, 0, -0.1), seed=5,
              keep=lambda d: d.x < 0.8)
        ball(8.4, nose, at=hd(38, -7, -4), detail=5)
        ball(1, spark, at=hd(35.4, -14.0, 0.4), scale=(2.4, 1.4, 1.8))
        for i, dz in enumerate((-9, -12.5)):
            tube([hd(26, -19, dz), hd(34 + i, -25, dz - 2 + i * -3)], 0.8, ink, radii=[1, 0.4])
        tube([hd(10, -20.5, -9.6), hd(18, -22.6, -13), hd(27, -20, -10)], 1.5, ink, radii=[0.6, 1.1, 0.6])
        if not stride:
            ball(1, ink, at=hd(18.5, -21.0, -12.2), scale=(5.0, 2.0, 3.8))
            ball(1, pink, at=hd(18.5, -22.4, -13.6), scale=(3.2, 1.2, 1.9))
        # goggles: his eyes are big behind them
        look = (1.6, 2.2) if not stride else (2.4, -0.6)
        for x, y, r in ((3, -23.5, 9.4), (21, -19.5, 8.0)):
            p = hd(x, y, 6)
            ball(1, white, at=p, scale=(r * 0.94, 3.4, r * 0.94))
            ball(1, ink, at=(p[0] + look[0], p[1] - 2.0, p[2] + look[1]), scale=(r * 0.56, 2.6, r * 0.62))
            ball(1, spark, at=(p[0] + look[0] - r * 0.2, p[1] - 4.8, p[2] + look[1] + r * 0.26), scale=(r * 0.18, 0.9, r * 0.18))
            torus(r, 2.3, brass, at=p, rot=(90, 0, 10 if x > 10 else 4))
        tube([hd(-6, -22.6, 7), hd(-18, -17, 8), hd(-26, -6, 9)], 2.6, strap)
        # the cap, its rim and the lamp
        ball(1, brass, at=hd(-3, -1, 15), scale=(23, 22.4, 14.5), rot=(0, tilt - 4, 0))
        torus(1, 0.11, edge, at=hd(-2, -1, 14), rot=(0, tilt - 4, 0), scale=(25.5, 24.5, 25))
        ball(1, brass, at=hd(20, -3, 14), scale=(12, 16, 2.8), rot=(0, tilt + 8, 0))
        tube([hd(-23, -4, 17), hd(-10, -7, 29.6), hd(6, -7, 29.4), hd(16, -6, 21)], 2.4, edge)
        cyl(9.4, 8, strap, at=hd(13, -15, 24), rot=(70, 0, 34), bevel=1.6)
        torus(8.6, 2.0, edge, at=hd(15, -18.6, 25), rot=(70, 0, 34))
        ball(1, lamp, at=hd(14.6, -18.4, 25), scale=(7.6, 4.4, 7.6))
        ball(1, wick, at=hd(14.9, -21.4, 25.4), scale=(4.0, 2.4, 4.0))
        # both arms out to the handle
        for y, seed in ((14, 7), (-21, 8)):
            a = at(6, y, 48)
            tube([a, ((a[0] + 42) / 2 + 1, y - 3, 41), (40, y - 2, 44)], 7.4, skin, radii=[1.1, 1.0, 0.9])
            paw((45, y - 2, 45), pink, claw, turn=34, k=0.94)

    group(L.collect(body), at=(-1, 0, -51), rot=(0, 0, -12))


def cart():
    oak = L.wood('#7A3E14', '#D9954C', axis='x')
    iron = metal('#8FA3B8', 0.24, 'hammered', 0.12, coat=0.5)
    brass = metal('#FFC23A', 0.18, coat=0.6)
    dark = rig.material('dark', '#241019', rough=0.6)

    def body():
        for z, w in ((24, 43), (36, 47.5), (48, 52)):
            box(w * 2, 44, 11.4, oak, at=(0, 0, z), bevel=2.6)
        # the open top: a dark bed inside a bright rim
        ball(1, dark, at=(0, 0, 54), scale=(49, 20, 1.5))
        tube([(-54, -23, 55), (54, -23, 55), (54, 23, 55), (-54, 23, 55)], 3.6, brass, closed=True, smooth=False)
        for x in (-32, 32):
            box(8, 47, 38, iron, at=(x, 0, 36), bevel=1.6)
            for z in (24, 47):
                rivet(brass, (x, -24.4, z), 2.6)
        box(84, 34, 6, iron, at=(0, 0, 16), bevel=2)
        for x in (-29, 29):
            for y in (-21, 21):
                cyl(14.5, 7, iron, at=(x, y, 14.5), rot=(90, 0, 0), bevel=1.8)
                torus(11, 1.6, dark, at=(x, y - 3.8, 14.5), rot=(90, 0, 0))
                ball(1, brass, at=(x, y - 4.4, 14.5), scale=(4.6, 3, 4.6))
        # the handle he pushes
        tube([(-50, -14, 44), (-63, -14, 49), (-64, -14, 58)], 3, iron)

    group(L.collect(body), at=(4, 0, -36), rot=(0, 0, -7))


def build(name, preview=None):
    wide = WIDE.get(name, 324)
    tall = round(wide * (0.8 if name == 'cart' else 5 / 6))
    rig.reset(view=(141 if name == 'cart' else 144) * U, tilt=9.0)
    rig._area((0.5, -6, 0.5), 60, (1.0, 0.94, 0.84), 3.0)
    bpy.context.scene.cycles.adaptive_threshold = 0.04
    bpy.context.scene.view_settings.exposure = 0.12
    if name == 'cart':
        cart()
    else:
        mole(int(name[-1]))
    img = icons_lib.shoot(wide * (1 if preview else 2), 8 if preview else 28)
    img = icons_lib.grade(img, sat=1.12, contrast=1.08, bright=1.0)
    img = L.bloom(img, 0.3, 0.02, 205)
    # ink with a round pen, then half the size
    pen = 1.5 * img.width / (62 if name != 'cart' else 52)
    a = img.getchannel('A')
    grown = a.filter(ImageFilter.GaussianBlur(pen * 0.62)).point(lambda v: max(0, min(255, int((v - 14) * 7))))
    line = Image.new('RGBA', img.size, (*rig.INK, 0))
    line.putalpha(grown.point(lambda v: int(v * 0.94)))
    line.alpha_composite(img)
    img = line.resize((wide, wide), Image.LANCZOS)
    # the render is square: keep the band he stands in, the same for every step, or he would hop
    box_ = img.getchannel('A').point(lambda v: 255 if v > 90 else 0).getbbox()
    top = round(wide * (4 / 160 if name == 'cart' else 15.4 / 192))
    img = img.crop((0, top, wide, top + tall))
    path = os.path.join(preview or os.path.join(rig.ASSETS, 'critter'), name + ('.png' if preview else '.webp'))
    if preview:
        img.save(path)
    else:
        img.save(path, 'WEBP', quality=84, method=6)
    print('CRITTER', name, img.size, box_, 'crop', top, top + tall, os.path.getsize(path), flush=True)


if __name__ == '__main__':
    names, preview = sys.argv[1:], None
    if names[:1] == ['--preview']:
        preview, names = names[1], names[2:]
        os.makedirs(preview, exist_ok=True)
    for n in names or ['mole-0', 'mole-1', 'mole-2', 'cart']:
        build(n, preview)
