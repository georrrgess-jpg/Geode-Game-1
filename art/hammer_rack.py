"""One row of the hammer rack in the shop: five arched niches in walnut, lined with teal felt, over a ledge with a
brass-lined notch in front of each.

    python art/hammer_rack.py [--look]

src/assets/hammer/shop_rack.webp   1080x252. The row is drawn as wide as the rack and cut from above when the row is
lower; a hammer stands with its foot in the notch, --foot in
src/ui/shop.css above the lower edge.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import hammer_room as R  # noqa: E402
import turntable as table  # noqa: E402
from hammers_lib import U, V, box, cyl, extrude, torus, tube, worked  # noqa: E402

# Units are CSS pixels of a rack 360 wide.
WIDE, HIGH, PITCH = 360, 84, 72
TILT = 16
LEDGE = 21      # height of its front face
ARCH = 27       # half a niche
SPRING = 48     # where its arch begins
DEEP = 9


def sun(to, energy, color, angle):
    data = bpy.data.lights.new('sun', 'SUN')
    data.energy, data.color, data.angle = energy, rig.linear(color)[:3], math.radians(angle)
    o = L.link(bpy.data.objects.new('sun', data))
    o.rotation_euler = Vector(to).to_track_quat('-Z', 'Y').to_euler()


def rack():
    scene = rig.reset(view=WIDE * U, tilt=TILT)
    for o in [o for o in scene.collection.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o, do_unlink=True)
    scene.render.film_transparent = False
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.42
    sun((0.55, 0.75, -0.95), 3.3, '#FFE6C0', 7)
    sun((-0.8, 0.5, -0.25), 0.7, '#9FDCFF', 20)
    sun((0.1, 0.9, 0.35), 0.5, '#FFB070', 30)

    walnut = worked('#2C140A', '#64331A', '#8A4E28', edge='#C98A4C', grain='x', rings=False, rough=0.36, coat=0.5, strength=0.12, scale=0.7)
    ledge = worked('#4A2410', '#9C5A2A', '#C98444', edge='#F4BE78', grain='x', rings=False, rough=0.3, coat=0.7, strength=0.1, scale=0.8)
    brass = worked('#8E5414', '#F0AE40', '#FFCF70', edge='#FFF4C8', metal=0.88, rough=0.26, relief='fine', strength=0.04)
    felt = worked('#0A4F50', '#0F625F', '#13706A', rough=0.9, coat=0, wear=0, relief='fine', strength=0.03)
    dark = worked('#160A05', '#241008', '#30180C', rough=0.8, coat=0, wear=0)

    wall = box(WIDE + 60, 12, 150, walnut, at=(0, 6, 60), bevel=0.4)
    # the felt stands a little behind the board, so every niche has a depth and a shadow
    box(WIDE + 60, 2, 150, felt, at=(0, DEEP + 1, 60), bevel=0)
    doors = []
    for i in range(-3, 4):
        x = i * PITCH
        turn = [math.pi * k / 48 for k in range(49)]
        door = [(ARCH * math.cos(a), SPRING + ARCH * math.sin(a)) for a in turn] + [(-ARCH, -8), (ARCH, -8)]
        doors.append(extrude(door, 40, walnut, at=(x, 6, 0), bevel=0))
        rim = [(x - ARCH - 0.4, -0.6, 0)]
        rim += [(x - (ARCH + 0.4) * math.cos(a), -0.6, SPRING + (ARCH + 0.4) * math.sin(a)) for a in [math.pi * k / 40 for k in range(41)]]
        rim.append((x + ARCH + 0.4, -0.6, 0))
        tube(rim, 1.5, brass)
    L.carve(wall, doors)
    # the ledge: a round-edged board on a darker one
    board = box(WIDE + 60, 34, 9, ledge, at=(0, -14, LEDGE - 4.5), bevel=2.6)
    box(WIDE + 60, 27, 30, ledge, at=(0, -13, LEDGE - 24), bevel=0.8)
    L.carve(board, [cyl(8.6, 30, dark, at=(i * PITCH, -14, LEDGE), bevel=0) for i in range(-3, 4)])
    for i in range(-3, 4):
        x = i * PITCH
        cyl(8.8, 3, dark, at=(x, -14, LEDGE - 5), bevel=0)
        torus(9.0, 1.5, brass, at=(x, -14, LEDGE + 0.2))

    a = math.radians(TILT)
    up = Vector((0, math.sin(a), math.cos(a)))
    # the picture's middle lies HIGH / 2 above the lower edge of the front face
    scene.camera.location += up * (HIGH / 2 * U) + V(0, -27, 0) * 1
    scene.view_settings.exposure = 0.1
    img = R.shot(1080, 252, 28).convert('RGB')
    img = ImageEnhance.Color(img).enhance(1.1)
    # a small lamp in the crown of every niche
    k = 1080 / WIDE
    pool = Image.new('L', img.size, 0)
    d = ImageDraw.Draw(pool)
    for i in range(5):
        x = (i + 0.5) * PITCH * k
        d.ellipse((x - 20 * k, 8 * k, x + 20 * k, 54 * k), fill=60)
    pool = pool.filter(ImageFilter.GaussianBlur(9 * k))
    lit = ImageChops.add(img, ImageChops.multiply(img, Image.new('RGB', img.size, '#FFE2A8')))
    img = Image.composite(ImageChops.add(lit, Image.new('RGB', img.size, '#2A1A08')), img, pool)
    R.write(img, 'shop_rack', 70_000, 88)


if __name__ == '__main__':
    os.makedirs(table.SCRATCH, exist_ok=True)
    rack()
