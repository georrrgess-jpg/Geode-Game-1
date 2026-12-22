"""The Treasure Vault: src/assets/vault/*.webp.

A great double door (one half is rendered; the game mirrors it), its stone-and-brass surround, the
lock's wheel, dial and keyhole, the key, the button on the workbench, the five rarity frames, the
room behind the doors and the display plinth.

    python art/vault.py [door surround wheel dial keyhole key keybow icon frames room plinth]
"""
import math
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402
from PIL import Image, ImageFilter  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
from hammers_lib import (U, V, ball, box, crystal, cyl, extrude, glow, group, jewel, lathe, metal,  # noqa: E402
                         rivet, seeded, set_gem, torus, tube)

SCRATCH = os.environ.get('VAULT_SCRATCH', '/tmp/claude-0/s/834942362517/scratchpad/vault/art')
ASSETS = os.path.join(rig.ASSETS, 'vault')
INK = (34, 16, 8)


class Mats:
    def __init__(self):
        self.brass = metal('#E8AE45', 0.24, 'hammered', 0.12, coat=0.4)
        self.gold = metal('#FFCF45', 0.16, coat=0.5)
        self.pale = metal('#FFE9A6', 0.1, coat=0.6)
        self.bronze = metal('#A8632A', 0.36, 'hammered', 0.3)
        self.dark = metal('#4A2A18', 0.42, 'hammered', 0.3)
        self.iron = metal('#3A3440', 0.45, 'grain', 0.2)
        self.pewter = metal('#A9B4C0', 0.3, 'hammered', 0.18)
        self.teal = L.bumped(rig.material('teal', '#0E6E6C', metal=0.75, rough=0.34, coat=0.5), 'hammered', 0.16)
        self.teal_deep = L.bumped(rig.material('teal_deep', '#07474C', metal=0.7, rough=0.4, coat=0.4), 'hammered', 0.2)
        self.wood = L.wood('#4A220E', '#A55F2C', axis='z', scale=0.7, rough=0.4)
        self.wood_x = L.wood('#4A220E', '#B06A33', axis='x', scale=0.7, rough=0.4)
        self.velvet = rig.material('velvet', '#0C5B60', rough=0.8, emit='#0C5B60', emit_strength=0.05)
        self.amber = rig.gem('amber', '#FF9A12', glow=0.45)
        self.ruby = rig.gem('ruby', '#F2143C', glow=0.3)
        self.sapphire = rig.gem('sapphire', '#1E7BFF', glow=0.4)
        self.amethyst = rig.gem('amethyst', '#B44CFF', glow=0.4)
        self.emerald = rig.gem('emerald', '#10D880', glow=0.35)
        self.aqua = rig.gem('aqua', '#1FE0D0', glow=0.45)
        self.rose = rig.gem('rose', '#FF5FB0', glow=0.45)
        self.diamond = rig.gem('diamond', '#B8F2FF', glow=0.55)


# ---------------------------------------------------------------- the camera
def shot(name, w, h, view, build, tilt=0.0, outline=0.0, quality=80, samples=48, post=None, opaque=False, dim=1.0):
    """Render `build(mats)` into a w x h picture that shows `view` units along its longer side."""
    scene = rig.reset(view=view * U, tilt=tilt)
    # a broad soft box in front, so flat metal facing the camera still catches light
    rig._area((-1.5, -7, 1.5), 130, (1.0, 0.95, 0.86), 6.0)
    for o in scene.collection.objects:
        if o.type == 'LIGHT':
            o.data.energy *= dim
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = dim
    m = Mats()
    build(m)
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.cycles.samples = samples
    scene.render.film_transparent = not opaque
    with tempfile.TemporaryDirectory() as tmp:
        png = os.path.join(tmp, 'r.png')
        scene.render.filepath = png
        bpy.ops.render.render(write_still=True)
        img = Image.open(png).convert('RGBA')
    if outline > 0:
        k = int(outline * 2) | 1
        grown = img.getchannel('A').filter(ImageFilter.MaxFilter(max(3, k))).filter(ImageFilter.GaussianBlur(0.6))
        base = Image.new('RGBA', img.size, (*INK, 0))
        base.putalpha(grown)
        base.alpha_composite(img)
        img = base
    if post:
        img = post(img)
    os.makedirs(ASSETS, exist_ok=True)
    path = os.path.join(ASSETS, name + '.webp')
    if opaque:
        img.convert('RGB').save(path, 'WEBP', quality=quality, method=6)
    else:
        img.save(path, 'WEBP', quality=quality, alpha_quality=90, method=6)
    os.makedirs(SCRATCH, exist_ok=True)
    img.save(os.path.join(SCRATCH, name + '.png'))
    print('VAULT', name, img.size, os.path.getsize(path), flush=True)
    return path


def ring_of(n, r, fn, start=0.0, span=math.tau):
    for i in range(n):
        a = start + span * i / n
        fn(math.cos(a) * r, math.sin(a) * r, a)


def disc(r, depth, mat, at, bevel=1.5):
    """A cylinder facing the camera."""
    return cyl(r, depth, mat, at=at, rot=(90, 0, 0), bevel=bevel, sides=72)


def hoop(major, minor, mat, at):
    """A torus facing the camera."""
    return torus(major, minor, mat, at=at, rot=(90, 0, 0))


# ---------------------------------------------------------------- the door (left half)
DW, DH = 100, 232  # units; the right edge is the seam


def door(m):
    half_w, half_h = DW / 2, DH / 2
    box(DW + 2, 12, DH + 2, m.teal, at=(0, 6, 0), bevel=0.5)
    # two sunken fields with brass mouldings
    for zc, hh in ((57, 88), (-57, 88)):
        x0, x1, z0, z1 = -half_w + 17, half_w - 9, zc - hh / 2, zc + hh / 2
        box(x1 - x0, 3, z1 - z0, m.teal_deep, at=((x0 + x1) / 2, -0.6, zc), bevel=1.0)
        for pts in ([(x0, -2.6, z0), (x1, -2.6, z0)], [(x0, -2.6, z1), (x1, -2.6, z1)],
                    [(x0, -2.6, z0), (x0, -2.6, z1)], [(x1, -2.6, z0), (x1, -2.6, z1)]):
            tube(pts, 2.2, m.brass, smooth=False)
        for x in (x0, x1):
            for z in (z0, z1):
                disc(4.4, 4, m.gold, (x, -4, z))
                ball(1.8, m.pale, at=(x, -6.4, z))
    # a sunburst rising from the lock, in low relief
    cx = half_w
    for i in range(11):
        a = math.radians(90 + 180 * i / 10)
        inner, outer = 50, 86 if i % 2 == 0 else 72
        d = math.radians(2.6 if i % 2 == 0 else 1.9)
        pts = [(cx + math.cos(a - d * 0.4) * inner, math.sin(a - d * 0.4) * inner),
               (cx + math.cos(a - d) * outer, math.sin(a - d) * outer),
               (cx + math.cos(a) * (outer + 6), math.sin(a) * (outer + 6)),
               (cx + math.cos(a + d) * outer, math.sin(a + d) * outer),
               (cx + math.cos(a + d * 0.4) * inner, math.sin(a + d * 0.4) * inner)]
        pts = [(min(x, half_w - 3), max(-half_h + 14, min(half_h - 14, z))) for x, z in pts]
        extrude(pts, 3, m.bronze, at=(0, -2.6, 0), bevel=1.0)
    # the frame of the leaf: outer stile, rails top and bottom, the meeting bar
    box(12, 9, DH, m.brass, at=(-half_w + 6, -3, 0), bevel=2.4)
    for z in (half_h - 6.5, -half_h + 6.5):
        box(DW, 9, 13, m.brass, at=(0, -3.2, z), bevel=2.4)
        for i in range(7):
            ball(2.7, m.pale, at=(-half_w + 17 + i * 12.6, -8, z))
    box(5.5, 9, DH, m.brass, at=(half_w - 3.2, -3, 0), bevel=1.8)
    for i in range(17):
        z = -half_h + 16 + i * 12.5
        ball(2.4, m.pale, at=(-half_w + 6, -8, z))
    # strap hinges, their barrels on the outer edge
    for z in (84, -84):
        strap = [(-half_w, -9), (-half_w + 44, -9), (-half_w + 52, -12), (-half_w + 66, 0),
                 (-half_w + 52, 12), (-half_w + 44, 9), (-half_w, 9)]
        extrude(strap, 7, m.gold, at=(0, -5.5, z), bevel=2.2)
        for x in (15, 29, 43):
            ball(3.0, m.dark, at=(-half_w + x, -9.6, z))
        set_gem(4.6, 4.6, m.amber, m.pale, at=(-half_w + 55, -10, z), claws=4)
        cyl(6.4, 30, m.bronze, at=(-half_w + 5, -10, z), bevel=2)
        for dz in (-16.5, 16.5):
            cyl(7.4, 5, m.gold, at=(-half_w + 5, -10, z + dz), bevel=1.6)
    # the lock's great boss, half on each leaf
    disc(47, 6, m.dark, (half_w, -5, 0), 2.5)
    hoop(46, 3.6, m.gold, (half_w, -8.5, 0))
    hoop(39, 1.6, m.brass, (half_w, -8.6, 0))
    ring_of(20, 42.6, lambda x, z, a: ball(1.9, m.pale, at=(half_w + x, -9, z)))
    # bolts reaching across the seam from their housings
    for z in (38, -38):
        box(26, 9, 9, m.iron, at=(half_w - 40, -8, z * 1.5), bevel=2)
        box(30, 7, 5, m.pewter, at=(half_w - 16, -8, z * 1.5), bevel=1.6)


# ---------------------------------------------------------------- the surround
SW, SH = 248, 284  # units
OW, OH = 200, 232  # the opening


def surround(m):
    side = (SW - OW) / 2
    # honey wood jambs and head, trimmed in brass
    for s in (-1, 1):
        x = s * (OW / 2 + side / 2 + 1)
        box(side, 18, OH + 8, m.wood, at=(x, 0, 0), bevel=4)
        box(5, 8, OH + 4, m.brass, at=(s * (OW / 2 + 2.2), -10, 0), bevel=1.8)
        for i in range(7):
            z = -96 + i * 32
            disc(6.2, 4, m.bronze, (x, -10, z))
            ball(3.2, m.gold, at=(x, -12.5, z))
    for s in (-1, 1):
        z = s * (OH / 2 + (SH - OH) / 4 + 1)
        box(SW - 4, 20, (SH - OH) / 2, m.wood_x, at=(0, -1, z), bevel=4)
        box(OW + 10, 8, 5, m.brass, at=(0, -12, s * (OH / 2 + 2.2)), bevel=1.8)
        for i in range(8):
            x = -105 + i * 30
            if s > 0 and abs(x) < 40:
                continue
            ball(3.4, m.gold, at=(x, -13, z))
    # corner plates
    for sx in (-1, 1):
        for sz in (-1, 1):
            at = (sx * (SW / 2 - 13), -12, sz * (SH / 2 - 11))
            extrude([(-12, -10), (12, -10), (12, 10), (-12, 10)], 6, m.gold, at=at, bevel=3)
            set_gem(5.2, 5.2, m.aqua, m.pale, at=(at[0], -16, at[2]), claws=4)
    # the keystone: a great amber in a crest of gold curls
    z = OH / 2 + 11
    extrude([(-30, 11), (-20, -9), (0, -15), (20, -9), (30, 11), (12, 17), (0, 14), (-12, 17)], 10, m.gold,
            at=(0, -14, z), bevel=3.5)
    set_gem(10.5, 10.5, m.amber, m.pale, at=(0, -21, z + 1), claws=6)
    for s in (-1, 1):
        tube([(s * 26, -15, z + 8), (s * 42, -15, z + 11), (s * 50, -15, z + 3), (s * 43, -15, z - 3),
              (s * 38, -15, z + 2)], 2.6, m.pale, radii=[1.2, 1.1, 1.0, 0.8, 0.5])
        crystal(17, 4.2, m.aqua, at=(s * 19, -15, z + 6), rot=(0, s * 42, 0))


# ---------------------------------------------------------------- the lock
def wheel(m):
    """The spoked hand wheel, seen dead on so that turning it looks right."""
    hoop(40, 6.2, m.gold, (0, 0, 0))
    hoop(40, 1.4, m.dark, (0, -6.4, 0))
    ring_of(6, 1, lambda x, z, a: (
        tube([(x * 10, 0, z * 10), (x * 40, 0, z * 40)], 4.2, m.brass, smooth=False),
        tube([(x * 45, 0, z * 45), (x * 54, 0, z * 54)], 3.4, m.brass, smooth=False),
        ball(6.4, m.pale, at=(x * 56, 0, z * 56)),
        ball(3.0, m.dark, at=(x * 40, -6, z * 40)),
    ), start=math.radians(90))
    disc(19, 12, m.bronze, (0, -3, 0), 3.5)
    hoop(17.5, 2.6, m.gold, (0, -9, 0))
    set_gem(10.5, 10.5, m.aqua, m.pale, at=(0, -11, 0), claws=6)


def dial(m):
    """The combination ring around the wheel: teeth outside, engraved band inside, open in the middle."""
    def band(r0, r1, depth, mat, y):
        bm = bmesh.new()
        n = 96
        rings = []
        for r, yy in ((r0, y - depth / 2), (r1, y - depth / 2), (r1, y + depth / 2), (r0, y + depth / 2)):
            rings.append([bm.verts.new(V(r * math.cos(math.tau * i / n), yy, r * math.sin(math.tau * i / n)))
                          for i in range(n)])
        for a, b in zip(rings, rings[1:] + rings[:1]):
            for i in range(n):
                bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        L.mesh_obj('band', bm, mat, True, 1.0)

    band(68, 84, 8, m.brass, 0)
    band(70.5, 81.5, 3, m.teal_deep, -5)
    hoop(84, 2.2, m.gold, (0, -3.5, 0))
    hoop(68, 2.2, m.gold, (0, -3.5, 0))
    for i in range(36):
        a = math.tau * i / 36
        long = i % 3 == 0
        r0, r1 = (72 if long else 74.5), 79.5
        tube([(math.cos(a) * r0, -7, math.sin(a) * r0), (math.cos(a) * r1, -7, math.sin(a) * r1)],
             1.35 if long else 0.8, m.pale, smooth=False)
    ring_of(12, 87.5, lambda x, z, a: extrude([(-5.5, -4), (5.5, -4), (3.6, 5), (-3.6, 5)], 7, m.gold,
                                              at=(x, 0, z), rot=(0, 90 - math.degrees(a), 0), bevel=1.6),
            start=math.radians(90))
    ring_of(3, 76, lambda x, z, a: set_gem(4.6, 4.6, m.amber, m.pale, at=(x, -8, z), claws=4),
            start=math.radians(90))


def keyhole(m):
    disc(36, 7, m.gold, (0, 0, 0), 2.5)
    disc(29, 6, m.bronze, (0, -3, 0), 2)
    hoop(30.5, 2.4, m.pale, (0, -5.5, 0))
    ring_of(6, 22.5, lambda x, z, a: ball(2.6, m.pale, at=(x, -6.5, z)), start=math.radians(30))
    hole = rig.material('hole', '#05030A', rough=1.0)
    disc(10, 4, hole, (0, -6, 4.5), 0.5)
    extrude([(-4.6, 3), (4.6, 3), (7.6, -17), (-7.6, -17)], 4, hole, at=(0, -6, 0), bevel=0.4)
    hoop(10.8, 1.4, m.gold, (0, -7.4, 4.5))


def bow(m, at=(0, 0, 0), s=1.0):
    """The key's trefoil handle, facing the camera."""
    x0, y0, z0 = at
    for a in (90, 210, 330):
        x, z = math.cos(math.radians(a)) * 17 * s, math.sin(math.radians(a)) * 17 * s
        torus(12.5 * s, 4.6 * s, m.gold, at=(x0 + x, y0, z0 + z), rot=(90, 0, 0))
        ball(4.4 * s, m.pale, at=(x0 + x * 1.86, y0, z0 + z * 1.86))
    disc(14 * s, 9 * s, m.bronze, (x0, y0 - 1.5 * s, z0), 2 * s)
    hoop(13.5 * s, 2 * s, m.pale, (x0, y0 - 6 * s, z0))
    set_gem(9 * s, 9 * s, m.aqua, m.gold, at=(x0, y0 - 7.5 * s, z0), claws=4)


def keybow(m):
    disc(12, 6, m.brass, (0, 8, 0), 2)
    bow(m)


def key(m):
    """The whole key lying on a slant, bit down to the right."""
    def make():
        bow(m, at=(0, 0, 38), s=1.0)
        cyl(5.0, 62, m.gold, at=(0, 0, -16), bevel=1.6)
        for z, r, h in ((12, 9, 5.5), (5, 7, 3.5), (-30, 7, 4)):
            cyl(r, h, m.pale, at=(0, 0, z), bevel=1.4)
        ball(6, m.pale, at=(0, 0, -48))
        extrude([(3, -46), (21, -46), (21, -39), (14, -39), (14, -34), (21, -34), (21, -27), (3, -27)], 7, m.gold,
                at=(0, 0, 0), bevel=1.6)

    parts = L.collect(make)
    group(parts, rot=(0, 42, 0))


# ---------------------------------------------------------------- the button on the workbench
def icon(m):
    """A round vault door standing ajar, treasure light spilling from behind it."""
    disc(50, 10, m.dark, (0, 9, 0), 4)
    hoop(46.5, 6, m.brass, (0, 2, 0))
    ring_of(10, 46.5, lambda x, z, a: ball(3.4, m.pale, at=(x, -3.6, z)), start=math.radians(18))
    disc(40.5, 4, glow('#FF8A06', 1.25, base='#3A1602'), (0, 4.5, 0), 0.5)
    for x, z, g in ((24, -22, m.amber), (31, -6, m.aqua), (26, 12, m.amethyst), (17, -30, m.ruby)):
        jewel(8, 9, g, at=(x, 0, z), rot=(0, 20, 0))
    for x, z in ((14, -33), (27, -30), (33, -18), (20, -16), (31, 24)):
        disc(5.6, 2, m.gold, (x, 1, z), 0.6)

    def leaf():
        disc(38, 9, m.teal, (0, 0, 0), 2.8)
        hoop(34, 3.2, m.brass, (0, -5, 0))
        ring_of(8, 27.5, lambda x, z, a: ball(2.8, m.pale, at=(x, -5.5, z)), start=math.radians(22))
        hoop(15, 3.8, m.gold, (0, -10, 0))
        ring_of(5, 1, lambda x, z, a: (
            tube([(0, -10, 0), (x * 21, -10, z * 21)], 3.0, m.gold, smooth=False),
            ball(4.6, m.pale, at=(x * 22, -10, z * 22)),
        ), start=math.radians(90))
        set_gem(7.5, 7.5, m.amber, m.pale, at=(0, -13, 0), claws=4)

    parts = L.collect(leaf)
    # hinged on the left edge, swung toward the viewer
    group(parts, at=(-37, -4, 0), rot=(0, 0, -44))
    for p in parts:
        p.location.x += 37 * U
    for z in (19, -19):
        cyl(5.4, 15, m.gold, at=(-41, -8, z), bevel=1.6)


# ---------------------------------------------------------------- rarity frames
CW, CH = 100, 130


def border(mat, inner, w=CW - 8, h=CH - 8, t=8.0, chamfer=9.0, depth=8):
    """A chamfered frame with an open window, and a thin bead round the window."""
    def outline(wi, hi, c):
        x, z = wi / 2, hi / 2
        return [(-x + c, z), (x - c, z), (x, z - c), (x, -z + c), (x - c, -z), (-x + c, -z), (-x, -z + c), (-x, z - c)]

    bm = bmesh.new()
    o = outline(w, h, chamfer)
    i = outline(w - 2 * t, h - 2 * t, max(2.0, chamfer - t * 0.6))
    layers = [[bm.verts.new(V(x, y, z)) for x, z in pts] for pts, y in ((o, -depth / 2), (i, -depth / 2), (i, depth / 2),
                                                                        (o, depth / 2))]
    for a, b in zip(layers, layers[1:] + layers[:1]):
        for k in range(8):
            bm.faces.new((a[k], a[(k + 1) % 8], b[(k + 1) % 8], b[k]))
    L.mesh_obj('frame', bm, mat, True, 2.2)
    for pts, r, yy in ((i, 1.5, -depth / 2 - 0.4), (o, 1.2, -depth / 2 + 0.6)):
        tube([(x, yy, z) for x, z in pts], r, inner, closed=True, smooth=False)


def frame_common(m):
    border(m.pewter, m.iron, t=6.0, chamfer=7.0)
    for sx in (-1, 1):
        for sz in (-1, 1):
            ball(2.6, m.pale if False else m.pewter, at=(sx * 40, -6, sz * 55))


def frame_rare(m):
    blue = metal('#2C7BE8', 0.22, coat=0.6)
    border(blue, m.pale, t=7.0, chamfer=9.0)
    for sx in (-1, 1):
        for sz in (-1, 1):
            at = (sx * 40.5, -6, sz * 55.5)
            extrude([(0, 9), (9, 0), (0, -9), (-9, 0)], 4, m.pewter, at=at, bevel=1.4)
            set_gem(4.4, 4.4, m.sapphire, m.pale, at=(at[0], -9, at[2]), claws=0)
    set_gem(4.6, 4.6, m.sapphire, m.pewter, at=(0, -6, -57), claws=4)


def frame_epic(m):
    violet = metal('#8E36D8', 0.22, coat=0.6)
    border(violet, m.gold, t=8.0, chamfer=13.0)
    for sx in (-1, 1):
        for sz in (-1, 1):
            tube([(sx * 22, -6, sz * 58.5), (sx * 39, -6, sz * 58.5), (sx * 45, -6, sz * 50), (sx * 45, -6, sz * 34)],
                 2.4, m.gold, radii=[0.5, 1.2, 1.2, 0.5])
            crystal(13, 3.6, m.amethyst, at=(sx * 37, -8, sz * 49), rot=(0, sx * (45 if sz > 0 else 135), 0))
    set_gem(8.4, 8.4, m.amethyst, m.gold, at=(0, -8, 57), claws=6)
    set_gem(5.0, 5.0, m.amethyst, m.gold, at=(0, -8, -57), claws=4)
    for sz in (1, -1):
        for s in (-1, 1):
            tube([(s * 9, -7, sz * 57), (s * 17, -7, sz * 61), (s * 21, -7, sz * 56.5), (s * 17.5, -7, sz * 54)],
                 1.6, m.gold, radii=[1.1, 1.0, 0.7, 0.4])


def frame_legendary(m):
    border(m.gold, m.pale, w=CW - 10, h=CH - 14, t=8.5, chamfer=11.0)
    # a crown on the head of the frame
    z = 55
    extrude([(-19, -4), (-21, 9), (-10, 2), (0, 12), (10, 2), (21, 9), (19, -4)], 6, m.gold, at=(0, -8, z), bevel=1.8)
    for x, zz in ((-21, 9), (0, 12), (21, 9)):
        ball(2.6, m.pale, at=(x, -9, z + zz))
    set_gem(5.6, 5.6, m.ruby, m.pale, at=(0, -13, z + 1), claws=4)
    for s in (-1, 1):
        for k in range(5):
            t = k / 4
            extrude([(0, 6), (3, 0), (0, -6), (-3, 0)], 3, m.pale,
                    at=(s * (30 + 14 * math.sin(t * 1.5)), -8, -61 + 4 + 30 * t * t), rot=(0, s * (68 - 52 * t), 0),
                    bevel=1.0)
        tube([(s * 6, -7, -59), (s * 30, -7, -58.5), (s * 44, -7, -48), (s * 45, -7, -28)], 1.5, m.pale)
        for zz in (20, -8):
            set_gem(3.4, 5.0, m.amber, m.pale, at=(s * 41, -7, zz), claws=0)
    set_gem(6.6, 6.6, m.amber, m.pale, at=(0, -8, -57), claws=6)


def frame_celestial(m):
    white = metal('#FFF2FA', 0.08, coat=1.0)
    border(white, m.gold, w=CW - 12, h=CH - 16, t=8.0, chamfer=14.0)
    stones = (m.rose, m.aqua, m.amethyst, m.diamond)
    # an eight-pointed star at the head, wings sweeping from it
    z = 54
    pts = []
    for i in range(16):
        r = (14 if i % 4 == 0 else 9) if i % 2 == 0 else 4.4
        a = math.tau * i / 16 + math.pi / 2
        pts.append((math.cos(a) * r, math.sin(a) * r))
    extrude(pts, 6, m.gold, at=(0, -9, z), bevel=1.4)
    set_gem(5.6, 5.6, m.diamond, m.pale, at=(0, -13, z), claws=0)
    for s in (-1, 1):
        for k, (dx, dz, ln) in enumerate(((10, 0, 30), (11, -4, 24), (12, -8, 17))):
            tube([(s * dx, -8 + k, z + dz), (s * (dx + ln * 0.6), -8 + k, z + dz + 6), (s * (dx + ln), -8 + k, z + dz + 3)],
                 2.5 - k * 0.3, white, radii=[1.1, 1.0, 0.25])
        for k, zz in enumerate((26, 0, -26)):
            set_gem(3.8, 5.6, stones[k if s < 0 else 2 - k], m.gold, at=(s * 40, -7, zz), claws=0)
        crystal(17, 4.4, m.aqua, at=(s * 36, -8, -52), rot=(0, s * 132, 0))
        crystal(12, 3.4, m.rose, at=(s * 30, -9, -55), rot=(0, s * 158, 0))
    set_gem(7.2, 7.2, m.rose, m.gold, at=(0, -9, -55), claws=6)


FRAMES = dict(common=frame_common, rare=frame_rare, epic=frame_epic, legendary=frame_legendary,
              celestial=frame_celestial)


# ---------------------------------------------------------------- the room behind the doors
def room(m):
    """An arched strongroom: stone courses, two shelves of finds, gold heaped on the floor."""
    rnd = seeded(31)
    stones = [rig.material('stone%d' % i, c, rough=0.85) for i, c in enumerate(('#6B3A2C', '#7A4532', '#5C3128', '#84503A'))]
    for s in stones:
        L.bumped(s, 'pebble', 0.5)
    for row in range(-7, 9):
        z = row * 15
        x = -84 + (row % 2) * 12
        while x < 84:
            w = rnd.uniform(19, 28)
            box(w - 1.6, 10, 13.4, stones[rnd.randrange(4)], at=(x + w / 2, 34 + rnd.uniform(-2, 2), z), bevel=2.6)
            x += w
    box(240, 4, 260, rig.material('mortar', '#1D0E0A', rough=1.0), at=(0, 44, 0), bevel=0)
    # the arch
    for i in range(19):
        a = math.pi * i / 18
        box(17, 16, 15, m.wood_x if i % 2 else m.wood, at=(math.cos(a) * 66, 20, 30 + math.sin(a) * 62),
            rot=(0, 90 - math.degrees(a), 0), bevel=3)
    for s in (-1, 1):
        box(16, 16, 122, m.wood, at=(s * 66, 20, -31), bevel=4)
        for z in (24, -20, -64):
            box(19, 18, 6, m.brass, at=(s * 66, 19, z), bevel=1.8)
    set_gem(9, 9, m.amber, m.gold, at=(0, 9, 92), claws=6)
    # shelves of finds either side
    gems = (m.aqua, m.amethyst, m.ruby, m.sapphire, m.emerald, m.amber)
    for s in (-1, 1):
        for z in (30, -6):
            box(34, 18, 5, m.wood_x, at=(s * 46, 20, z), bevel=1.6)
            box(34, 3, 2.4, m.brass, at=(s * 46, 10, z - 1), bevel=0.6)
            for k in range(3):
                x = s * (34 + k * 11.5)
                g = gems[rnd.randrange(6)]
                if rnd.random() < 0.55:
                    crystal(rnd.uniform(10, 17), rnd.uniform(3, 4.4), g, at=(x, 16, z + 2), rot=(0, rnd.uniform(-22, 22), 0))
                    crystal(rnd.uniform(7, 10), 2.6, g, at=(x + 3.5, 14, z + 2), rot=(0, 34, 0))
                else:
                    cyl(4.6, 3, m.brass, at=(x, 16, z + 4), bevel=0.8)
                    jewel(5.4, 6.4, g, at=(x, 15, z + 11), rot=(0, 0, rnd.uniform(-30, 30)))
    # lanterns hung in the arch
    for s in (-1, 1):
        x = s * 36
        tube([(x, 8, 100), (x, 8, 66)], 0.8, m.dark, smooth=False)
        ball(5.4, glow('#FFB23A', 3.4), at=(x, 8, 58), scale=(1, 1, 1.25))
        for dz in (-7.5, 7.5):
            cyl(6.6, 3, m.brass, at=(x, 8, 58 + dz), bevel=1)
        for dx in (-5.6, 5.6):
            tube([(x + dx, 6, 51), (x + dx, 6, 65)], 0.8, m.brass, smooth=False)
        lamp = bpy.data.lights.new('l', 'POINT')
        lamp.energy, lamp.color, lamp.shadow_soft_size = 38, (1.0, 0.66, 0.26), 0.2
        o = L.link(bpy.data.objects.new('l', lamp))
        o.location = V(x, -6, 56)
    # the floor and the hoard on it
    box(200, 90, 6, L.wood('#3A1A0A', '#74401C', axis='x', scale=0.5, rough=0.5), at=(0, 0, -96), bevel=1)
    coin = metal('#FFC832', 0.22, coat=0.4)
    for s in (-1, 1):
        for _ in range(230):
            x = rnd.gauss(s * 52, 17)
            d = max(0.0, 1 - ((x - s * 54) / 34) ** 2)
            cyl(4.6, 1.8, coin, at=(x, rnd.uniform(-12, 14), -92 + d * rnd.uniform(0, 30) + rnd.uniform(0, 3)),
                rot=(rnd.uniform(-35, 35), rnd.uniform(-35, 35), 0), bevel=0.5, sides=20)
        for k in range(4):
            jewel(5, 6, gems[rnd.randrange(6)], at=(s * rnd.uniform(34, 66), -14, rnd.uniform(-88, -70)),
                  rot=(0, rnd.uniform(-35, 35), 0))


def room_post(img):
    """Darken toward the edges and soften, so whatever stands in front stands out."""
    img = L.bloom(img, 0.3, 0.014, 215)
    w, h = img.size
    soft = img.convert('RGB').filter(ImageFilter.GaussianBlur(0.9))
    vig = Image.radial_gradient('L').resize((int(w * 1.5), int(h * 1.35)), Image.BILINEAR)
    vig = vig.crop(((vig.width - w) // 2, (vig.height - h) // 2, (vig.width - w) // 2 + w, (vig.height - h) // 2 + h))
    vig = vig.point(lambda v: min(215, max(0, int((v - 70) * 1.55))))
    return Image.composite(Image.new('RGB', img.size, (26, 11, 8)), soft, vig).convert('RGBA')


def plinth(m):
    lathe([(46, -20), (48, -16), (46, -12), (36, -8), (33, 6), (36, 9), (44, 11), (46, 15), (44, 18)], m.wood,
          bevel=1.0)
    for z, r in ((-16, 48), (10, 45), (18, 44.6)):
        torus(r - 0.4, 1.9, m.gold, at=(0, 0, z))
    cyl(41, 2, m.velvet, at=(0, 0, 18.4), bevel=0.8, sides=72)
    torus(30, 0.9, m.pale, at=(0, 0, 19.8))
    ring_of(12, 1, lambda x, y, a: ball(2.6, m.pale, at=(x * 34, y * 34, 0)))
    for a, g in ((-90, m.aqua), (-35, m.amber), (-145, m.amber)):
        x, y = math.cos(math.radians(a)) * 34.5, math.sin(math.radians(a)) * 34.5
        set_gem(4.6, 5.6, g, m.gold, at=(x, y, -1), rot=(0, 0, a + 90), claws=4)


# ---------------------------------------------------------------- the Celestial's gyroscope
def orrery(m):
    """A thin jewelled armillary ring, seen head-on; the game tilts and spins three of them."""
    white = metal('#FFF4FC', 0.08, coat=1.0)
    hoop(84, 3.4, m.gold, (0, 0, 0))
    hoop(76, 1.3, white, (0, 0, 0))
    for i in range(48):
        a = math.tau * i / 48
        tube([(math.cos(a) * 77, 0, math.sin(a) * 77), (math.cos(a) * 82, 0, math.sin(a) * 82)], 0.75, m.pale,
             smooth=False)
    stones = (m.rose, m.aqua, m.amethyst, m.diamond)
    for i in range(8):
        a = math.tau * i / 8
        x, z = math.cos(a) * 84, math.sin(a) * 84
        big = i % 2 == 0
        disc(9 if big else 6, 5, m.gold, (x, -1, z), 1.6)
        set_gem(6.6 if big else 4.4, 6.6 if big else 4.4, stones[i % 4], m.pale, at=(x, -5, z), claws=4)
        if big:
            for turn in (0, 90, 180, 270):
                crystal(13 if turn % 180 == 0 else 8, 2.6, stones[i % 4], at=(x, -2, z),
                        rot=(0, turn + 90 - math.degrees(a), 0))


JOBS = {
    'orrery': lambda: shot('orrery', 512, 512, 196, orrery, outline=1.2, quality=82),
    'door': lambda: shot('door', 312, 724, DH, door, quality=80),
    'surround': lambda: shot('surround', 496, 568, SH, surround, quality=80, outline=1.6),
    'wheel': lambda: shot('wheel', 320, 320, 126, wheel, outline=1.6, quality=82),
    'dial': lambda: shot('dial', 448, 448, 190, dial, outline=1.6, quality=80),
    'keyhole': lambda: shot('keyhole', 160, 160, 78, keyhole, outline=1.4, quality=82),
    'key': lambda: shot('key', 200, 200, 118, key, tilt=8, outline=1.8, quality=84),
    'keybow': lambda: shot('keybow', 200, 200, 74, keybow, outline=1.6, quality=84),
    'icon': lambda: shot('icon', 224, 224, 112, icon, tilt=6, outline=2.4, quality=86),
    'frames': lambda: [shot('frame-' + k, 232, 300, CH, fn, outline=1.2, quality=82, samples=40)
                       for k, fn in FRAMES.items()],
    'room': lambda: shot('room', 512, 640, 204, room, tilt=4, opaque=True, quality=74, samples=40, post=room_post, dim=0.3),
    'plinth': lambda: shot('plinth', 360, 240, 108, plinth, tilt=21, outline=1.6, quality=82, dim=0.75),
}

if __name__ == '__main__':
    for job in sys.argv[1:] or list(JOBS):
        JOBS[job]()
