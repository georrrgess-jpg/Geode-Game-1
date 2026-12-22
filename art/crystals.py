"""The 48 crystal specimens: src/assets/crystal/<id>.webp (256px), and for the Epic and Mythic
ones a sharp src/assets/crystal/hero/<id>.webp (640px) for the discovery reveals.

Names, colours and shapes are read from src/data/catalog.ts, so there is one source of truth.

    python art/crystals.py [--hero] [id ...]
"""
import math
import os
import random
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import rig  # noqa: E402  (imports bpy, which provides mathutils)
from mathutils import Vector, noise  # noqa: E402
import icons_lib as L  # noqa: E402
from icons_lib import TAU  # noqa: E402

rad = math.radians
SLOT_RARITY = ['COMMON', 'COMMON', 'RARE', 'RARE', 'EPIC', 'MYTHIC']
# (dark, light) rock of each place, after MATERIALS in src/render/geodeShell.ts
STONE = [
    ('#5C647E', '#C3C9D4'), ('#27304A', '#7686A4'), ('#8A3C14', '#F0A344'), ('#2A1A45', '#7A5CA8'),
    ('#27497A', '#9CD0EE'), ('#0D0916', '#4C3C66'), ('#342826', '#8E7C74'), ('#171244', '#6450B4'),
]
BASE_Z = -0.6  # crystals grow from here


def catalog():
    src = open(os.path.join(rig.ROOT, 'src', 'data', 'catalog.ts'), encoding='utf-8').read()
    rows = re.findall(r"\['([^']+)', '(#[0-9A-Fa-f]{6})', '(#[0-9A-Fa-f]{6})', '([a-z]+)'\]", src)
    assert len(rows) == 48, len(rows)
    out = []
    for i, (name, color, color2, shape) in enumerate(rows):
        out.append(dict(id=re.sub(r'[^a-z0-9]+', '-', name.lower()), color=color, color2=color2, shape=shape,
                        tier=i // 6 + 1, slot=i % 6, rarity=SLOT_RARITY[i % 6], seed=i * 17 + 3))
    return out


# ---------- shared pieces ----------


def tones(color, color2):
    """(deep, base, light); pale stones get a cool tint so their facets still read."""
    d, b, lt = L.family(color, color2)
    if L.luma(color) > 0.68:
        d, b, lt = L.mix(d, '#2A2A90', 0.25), L.mix(color, '#7486E0', 0.3), color
    return d, b, lt


def jewels(c):
    """Main gem, a lighter companion and a deeper one."""
    col, col2 = c['color'], c['color2']
    d, b, lt = tones(col, col2)
    pale = L.luma(col) > 0.68
    glow = 0.08 if pale else 0.2
    metal = 0.45 if pale else 0.35
    main = L.jewel('a', d, b, lt, glow=glow, metal=metal)
    blend = L.mix(col, col2, 0.55)
    d2, b2, lt2 = tones(blend, L.mix(col2, '#FFFFFF', 0.3))
    side = L.jewel('b', d2, b2, lt2, glow=glow, metal=metal)
    deep = L.jewel('c', L.mix(d, '#05010F', 0.3), L.mix(col, d, 0.3), col, glow=glow, metal=metal)
    return main, side, deep


def pt(x, z, length, width, mat_, lean=0.0, y=0.0, dl=0.0, seed=1, **kw):
    return L.point_crystal((x, y, z), length, width, mat_, lean=rad(lean), depth_lean=rad(dl), seed=seed, **kw)


def ridge_blade(outline, ridge, mat_, depth, y=0.0, seed=1, bev=0.012, **kw):
    """A flat stone with raised ridge points front and back; faces fan to the nearest ridge point."""
    n = len(outline)
    verts = [(x, y, z) for x, z in outline]
    faces = []
    for side in (-1, 1):
        start = len(verts)
        verts += [(x, y + side * depth, z) for x, z in ridge]
        near = [min(range(len(ridge)),
                    key=lambda k: (outline[i][0] - ridge[k][0]) ** 2 + (outline[i][1] - ridge[k][1]) ** 2)
                for i in range(n)]
        for i in range(n):
            j = (i + 1) % n
            faces.append([i, j, start + near[i]])
            if near[i] != near[j]:
                faces.append([j, start + near[j], start + near[i]])
    return L.mesh(verts, faces, mat_, bev=bev, bev_seg=1, seed=seed, **kw)


def spun(pts, x, z, angle):
    c, s = math.cos(rad(-angle)), math.sin(rad(-angle))
    return [(x + px * c - pz * s, z + px * s + pz * c) for px, pz in pts]


# ---------- the twelve shapes (x right, z up, front is -y) ----------


def s_point(c, m, side, deep):
    s = c['seed']
    pt(-0.34, BASE_Z, 0.85, 0.19, deep, lean=-32, y=0.1, seed=s + 1)
    pt(0.36, BASE_Z, 0.74, 0.18, side, lean=36, y=0.08, seed=s + 2)
    pt(0.0, BASE_Z - 0.1, 1.72, 0.36, m, lean=2, y=0.05, seed=s, spin=0.42)
    pt(-0.2, BASE_Z - 0.06, 0.5, 0.13, side, lean=-10, y=-0.36, seed=s + 3)
    pt(0.24, BASE_Z - 0.06, 0.34, 0.1, m, lean=20, y=-0.34, seed=s + 4)


def s_cluster(c, m, side, deep):
    s = c['seed']
    spec = [(-0.34, 0.98, 0.19, -38, 0.18, deep), (0.38, 0.92, 0.19, 42, 0.16, deep),
            (-0.16, 1.34, 0.23, -16, 0.14, side), (0.2, 1.2, 0.21, 20, 0.12, m), (0.02, 1.56, 0.27, 1, 0.02, m),
            (-0.42, 0.62, 0.16, -46, -0.2, m), (0.36, 0.56, 0.15, 38, -0.22, side), (-0.05, 0.6, 0.17, -5, -0.34, side)]
    for i, (x, ln, w, lean, y, mat_) in enumerate(spec):
        pt(x, BASE_Z - 0.08, ln, w, mat_, lean=lean, y=y, seed=s + i)


def s_nugget(c, m, side, deep):
    s = c['seed']
    d, b, lt = tones(c['color'], c['color2'])
    stone = L.jewel('n', L.mix(d, '#12040A', 0.25), b, lt, glow=0.14, metal=0.45, rough=0.09, cells=2.6, amount=0.12,
                    bands=0.62)
    rock = L.rock((0.0, 0.0, 0.02), 0.74, stone, seed=s, rough=0.11, sub=2, scale=(1.06, 0.8, 0.9))
    L.bevel(rock, 0.035, 1)
    L.tone_faces(rock, seed=s, spread=0.75, jitter=0.18)
    pt(0.54, BASE_Z - 0.05, 0.74, 0.16, side, lean=36, y=-0.3, seed=s + 1)
    pt(-0.62, BASE_Z - 0.05, 0.48, 0.12, deep, lean=-42, y=-0.2, seed=s + 2)


def s_prism(c, m, side, deep):
    s = c['seed']
    pt(-0.5, BASE_Z, 0.95, 0.19, side, lean=-24, y=0.06, seed=s + 1, double=True)
    pt(0.54, BASE_Z, 0.84, 0.18, deep, lean=26, y=0.06, seed=s + 2, double=True)
    pt(0.0, BASE_Z - 0.1, 1.66, 0.37, m, lean=5, y=0.0, seed=s, double=True, tip=0.46, spin=0.5)
    pt(0.26, BASE_Z - 0.08, 0.5, 0.11, side, lean=16, y=-0.38, seed=s + 3)
    pt(-0.3, BASE_Z - 0.08, 0.38, 0.1, m, lean=-22, y=-0.36, seed=s + 4)


def s_shard(c, m, side, deep):
    s = c['seed']

    def blade(x, z, ln, w, angle, mat_, y, seed):
        outline = [(-w * 0.75, 0), (-w, ln * 0.42), (-w * 0.5, ln * 0.66), (w * 0.24, ln), (w * 0.62, ln * 0.7),
                   (w, ln * 0.55), (w * 0.6, 0)]
        ridge = [(-w * 0.06, ln * 0.28), (w * 0.1, ln * 0.64)]
        ridge_blade(spun(outline, x, z, angle), spun(ridge, x, z, angle), mat_, w * 0.6, y=y, seed=seed, jitter=0.5,
                    spread=0.8)

    z = BASE_Z - 0.08
    blade(-0.3, z, 1.08, 0.21, -34, deep, 0.14, s + 1)
    blade(0.32, z, 1.18, 0.22, 28, side, 0.12, s + 2)
    blade(0.0, z, 1.7, 0.34, 4, m, -0.04, s)
    blade(-0.38, z, 0.6, 0.15, -20, side, -0.3, s + 3)
    blade(0.36, z, 0.46, 0.13, 40, m, -0.28, s + 4)


def puffy(cx, cz, outer, inner, depth, mat_, y=0.0, seed=1, rot=math.pi / 2):
    pts = L.star_pts(5, outer, inner, rot, cx, cz)
    verts = [(x, y, z) for x, z in pts]
    # two rings give the star a broad inner face instead of a plain pyramid
    verts += [(cx + (x - cx) * 0.46, y - depth, cz + (z - cz) * 0.46) for x, z in pts]
    verts += [(cx, y - depth * 1.35, cz), (cx, y + depth * 0.6, cz)]
    n = len(pts)
    faces = []
    for i in range(n):
        j = (i + 1) % n
        faces += [[i, j, n + j], [i, n + j, n + i], [n + i, n + j, 2 * n], [j, i, 2 * n + 1]]
    L.mesh(verts, faces, mat_, bev=0.014, bev_seg=1, seed=seed, jitter=0.55, spread=0.75)


def s_star(c, m, side, deep):
    s = c['seed']
    z = BASE_Z - 0.08
    pt(-0.34, z, 0.62, 0.15, deep, lean=-34, y=0.1, seed=s + 1)
    pt(0.36, z, 0.56, 0.14, deep, lean=36, y=0.1, seed=s + 2)
    pt(0.0, z, 0.76, 0.18, side, lean=0, y=0.16, seed=s + 3)
    puffy(0.0, 0.32, 0.9, 0.43, 0.24, m, y=-0.05, seed=s)
    core = L.jewel('core', c['color'], c['color2'], L.mix(c['color2'], '#FFFFFF', 0.6), glow=0.6, cells=5)
    puffy(0.0, 0.32, 0.34, 0.17, 0.12, core, y=-0.36, seed=s + 5)
    pt(-0.18, z, 0.36, 0.1, side, lean=-16, y=-0.36, seed=s + 4)


def s_crown(c, m, side, deep):
    s = c['seed']
    z = -0.28
    for i, (x, ln, lean, w, mat_) in enumerate([(-0.52, 0.86, -26, 0.17, deep), (0.52, 0.86, 26, 0.17, deep),
                                                 (-0.28, 1.14, -12, 0.19, side), (0.28, 1.14, 12, 0.19, side),
                                                 (0.0, 1.4, 0, 0.23, m)]):
        pt(x, z, ln, w, mat_, lean=lean, y=0.1 if abs(x) > 0.4 else 0.0, seed=s + i)
    g = L.gold('#FFC22E', 0.18, 0.1)
    L.lathe([(0.5, -0.4), (0.7, -0.4), (0.76, -0.3), (0.74, -0.02), (0.8, 0.08), (0.7, 0.12), (0.5, 0.1)], g, seg=10,
            scale=(1, 0.62, 1), loc=(0, 0, BASE_Z + 0.34), smooth=False, bev=0.022)
    zz = BASE_Z + 0.19
    L.cut(L.ngon(6, 0.17, rad(90), 0, zz), 0.14, m, y=-0.5, table=0.48, seed=s + 8)
    for x in (-0.43, 0.43):
        L.cut(L.ngon(6, 0.11, rad(90), x, zz), 0.1, side, y=-0.42, table=0.48, seed=s + 9)


def heart_pts(cx, cz, size, n=18):
    out = []
    for i in range(n):
        t = math.pi + i / n * TAU
        x = 16 * math.sin(t) ** 3
        z = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        out.append((cx + x / 16 * size, cz + z / 16 * size))
    return out


def s_heart(c, m, side, deep):
    s = c['seed']
    z = BASE_Z - 0.08
    pt(-0.44, z, 0.72, 0.16, side, lean=-46, y=0.14, seed=s + 1)
    pt(0.46, z, 0.66, 0.16, deep, lean=48, y=0.14, seed=s + 2)
    L.cut(heart_pts(0, 0.28, 0.82), 0.34, m, y=0.0, table=0.56, seed=s, center=(0, 0.3), back=0.7, bev=0.012,
          jitter=0.42, spread=0.85)
    pt(-0.26, z, 0.34, 0.1, m, lean=-20, y=-0.4, seed=s + 3)
    pt(0.28, z, 0.3, 0.09, side, lean=24, y=-0.38, seed=s + 4)


def s_needle(c, m, side, deep):
    s = c['seed']
    spikes = [(-58, 0.98, 0.085), (60, 0.94, 0.085), (-40, 1.22, 0.1), (42, 1.2, 0.1), (-23, 1.5, 0.115),
              (25, 1.36, 0.11), (10, 1.6, 0.12), (-6, 1.86, 0.15)]
    for i, (a, ln, w) in enumerate(spikes):
        pt(a / 260, BASE_Z - 0.1, ln, w, [deep, side, m][i % 3 if i < 7 else 2], lean=a, y=0.14 - i * 0.03,
           seed=s + i, tip=ln * 0.3)
    pt(-0.16, BASE_Z - 0.08, 0.72, 0.085, side, lean=-14, y=-0.34, seed=s + 9, tip=0.22)
    pt(0.22, BASE_Z - 0.08, 0.56, 0.08, m, lean=28, y=-0.34, seed=s + 10, tip=0.18)


def s_orb(c, m, side, deep):
    s = c['seed']
    col, col2 = c['color'], c['color2']
    d, b, lt = tones(col, col2)
    pale = L.luma(col) > 0.68
    glow = 0.12 if pale else 0.3
    skins = [L.jewel('o0', d, b, lt, glow=glow, metal=0.3, cells=5.5, amount=0.5),
             L.jewel('o1', L.mix(col2, '#2A0E50', 0.45), col2, L.mix(col2, '#FFFFFF', 0.5), glow=glow, metal=0.3,
                     cells=5.5, amount=0.5),
             L.jewel('o2', d, L.mix(col, '#FF5FC8' if pale else col2, 0.55 if pale else 0.4), lt, glow=glow + 0.1,
                     metal=0.3, cells=6, amount=0.5)]
    if pale:  # play of colour in a white opal
        for name, tint in (('o3', '#2FD8E8'), ('o4', '#FFC34A'), ('o5', '#8F6BFF')):
            skins.append(L.jewel(name, L.mix(tint, '#1A1060', 0.4), L.mix(tint, '#FFFFFF', 0.25),
                                 L.mix(tint, '#FFFFFF', 0.6), glow=0.22, metal=0.3, cells=7, amount=0.6))
    ball = L.rock((0, 0, 0.24), 0.7, skins[0], seed=s, rough=0.0, sub=3)
    for skin in skins[1:]:
        ball.data.materials.append(skin)
    off = Vector((s * 0.53, 1.7, 0.4))
    for poly in ball.data.polygons:  # swirls of the second colour
        k = noise.noise(poly.center * 2.3 + off)
        poly.material_index = 1 if k > 0.22 else 2 if k < -0.18 else 0
        if pale and poly.material_index != 1:
            k2 = noise.noise(poly.center * 3.6 - off)
            if abs(k2) > 0.2:
                poly.material_index = 3 if k2 > 0.2 else 4 if k2 < -0.34 else 5
    L.tone_faces(ball, seed=s, spread=0.85, jitter=0.24)
    z = BASE_Z - 0.1
    for i, (x, y, lean, dl, ln, mat_) in enumerate([(-0.4, -0.2, -20, 0, 0.66, side), (0.4, -0.2, 22, 0, 0.6, deep),
                                                     (0.0, -0.46, 0, 8, 0.42, side), (-0.6, 0.0, -44, 0, 0.52, m),
                                                     (0.62, 0.0, 46, 0, 0.5, m)]):
        pt(x, z, ln, 0.12, mat_, lean=lean, y=y, dl=dl, seed=s + i)


def briolette(profile, mat_, seg, loc, seed, scale=(1, 0.8, 1), tilt=0.0):
    obj = L.lathe(profile, mat_, seg=seg, loc=loc, smooth=False, scale=scale, rot=(0, rad(tilt), 0), bev=0.01)
    # stagger alternate rings so the facets become diamonds
    me = obj.data
    levels = sorted({round(v.co.z, 4) for v in me.vertices})
    for v in me.vertices:
        r = math.hypot(v.co.x, v.co.y / max(scale[1], 1e-6))
        if r > 1e-4 and levels.index(round(v.co.z, 4)) % 2:
            a = math.atan2(v.co.y / scale[1], v.co.x) + math.pi / seg
            v.co.x, v.co.y = math.cos(a) * r, math.sin(a) * r * scale[1]
    me.update()
    L.tone_faces(obj, seed=seed, spread=0.8, jitter=0.45)
    return obj


def s_drop(c, m, side, deep):
    s = c['seed']
    profile = [(0, -0.62), (0.34, -0.55), (0.56, -0.36), (0.66, -0.08), (0.62, 0.2), (0.49, 0.47), (0.33, 0.73),
               (0.18, 0.96), (0.07, 1.14), (0, 1.28)]
    if c['id'] == 'pearl-drop':
        pearl = L.mottled('pearl', '#FFA9CB', '#A9D4FF', scale=1.5, rough=0.14, metal=0.5, relief=0.02)
        ramp = pearl.node_tree.nodes['Color Ramp'].color_ramp.elements
        ramp[0].position, ramp[1].position = 0.34, 0.68
        ramp.new(0.5).color = rig.linear('#FFF0DC')
        p = pearl.node_tree.nodes['Principled BSDF']
        p.inputs['Coat Weight'].default_value = 1.0
        p.inputs['Emission Color'].default_value = rig.linear('#D8B8E8')
        p.inputs['Emission Strength'].default_value = 0.08
        L.lathe(profile, pearl, loc=(0, 0, 0.08))
        cap = L.gold('#FFD054', 0.16, 0.1)
        L.lathe([(0, 1.04), (0.19, 1.02), (0.14, 1.18), (0.04, 1.36), (0, 1.38)], cap, loc=(0, 0, 0.08), seg=10,
                smooth=False, bev=0.01)
        L.ring((0, 0, 1.54), 0.09, 0.035, cap)
    else:
        briolette(profile, m, 11, (0, 0, 0.08), s)
    z = BASE_Z - 0.1
    pt(-0.52, z, 0.62, 0.14, side, lean=-30, y=-0.05, seed=s + 1)
    pt(0.54, z, 0.54, 0.13, deep, lean=34, y=-0.05, seed=s + 2)
    pt(0.26, z, 0.3, 0.09, side, lean=14, y=-0.46, seed=s + 3)


def s_leaf(c, m, side, deep):
    s = c['seed']
    vein = L.candy(L.mix(c['color2'], '#FFFFFF', 0.25), 0.4)

    def leaf(x, z, ln, w, angle, mat_, y, seed):
        right, left = [], []
        n = 9
        for i in range(n + 1):
            t = i / n
            wide = math.sin(math.pi * t ** 0.8) * w * (1.0 + (0.1 if i % 2 else -0.04))
            bend = math.sin(t * math.pi) * w * 0.16
            right.append((bend + wide, ln * t))
            left.append((bend - wide, ln * t))
        outline = right + list(reversed(left[1:-1]))
        ridge = [(math.sin(t * math.pi) * w * 0.16, ln * t) for t in (0.14, 0.32, 0.5, 0.68, 0.84)]
        ridge_blade(spun(outline, x, z, angle), spun(ridge, x, z, angle), mat_, w * 0.34, y=y, seed=seed, jitter=0.4,
                    spread=0.9)
        line = [(math.sin(t * math.pi) * w * 0.16, ln * t) for t in (0.02, 0.25, 0.5, 0.75, 0.95)]
        L.tube([(px, y - w * 0.36, pz) for px, pz in spun(line, x, z, angle)], w * 0.045, vein,
               taper=[1.4, 1.2, 1.0, 0.7, 0.2])
        for t in (0.26, 0.48, 0.68):
            for d in (-1, 1):
                bx = math.sin(t * math.pi) * w * 0.16
                seg = spun([(bx, ln * t), (bx + d * w * 0.62, ln * (t + 0.13))], x, z, angle)
                L.tube([(seg[0][0], y - w * 0.32, seg[0][1]), (seg[1][0], y - w * 0.12, seg[1][1])], w * 0.022, vein,
                       smooth=False, taper=[1.0, 0.2])

    z = BASE_Z - 0.1
    leaf(-0.16, z, 1.2, 0.27, -48, deep, 0.14, s + 1)
    leaf(0.18, z, 1.06, 0.25, 54, side, 0.1, s + 2)
    leaf(0.0, z, 1.76, 0.44, 9, m, -0.06, s)


SHAPES = dict(point=s_point, cluster=s_cluster, nugget=s_nugget, prism=s_prism, shard=s_shard, star=s_star,
              crown=s_crown, heart=s_heart, needle=s_needle, orb=s_orb, drop=s_drop, leaf=s_leaf)


# ---------- bases ----------


def stone_mound(c):
    dark, light = STONE[c['tier'] - 1]
    rock = L.mottled('base', dark, light, scale=3.6, rough=0.6, relief=0.9)
    L.rock((0, 0.02, -0.76), 0.5, rock, seed=c['seed'], rough=0.15, sub=4, scale=(1.62, 1.14, 0.5))
    rnd = random.Random(c['seed'])
    for x in (-0.72, 0.68):
        L.rock((x, -0.28, -0.9), rnd.uniform(0.13, 0.19), rock, seed=c['seed'] + int(x * 10), rough=0.18, sub=3)


def plinth(profile, mat_, seg=8, bev=0.03, sy=0.66):
    L.lathe(profile, mat_, seg=seg, scale=(1, sy, 1), smooth=False, bev=bev)


def base(c, m, side):
    rarity, s = c['rarity'], c['seed']
    d, b, lt = L.family(c['color'], c['color2'])
    if rarity == 'COMMON':
        stone_mound(c)
        for x, ln, lean in [(-0.6, 0.26, -30), (0.56, 0.22, 34)]:
            pt(x, -0.72, ln, ln * 0.3, side, lean=lean, y=-0.42, seed=s + 30)
    elif rarity == 'RARE':
        stone_mound(c)
        silver = L.silver('#D6E2FF', 0.18)
        plinth([(0, -1.1), (0.9, -1.1), (0.96, -1.02), (0.9, -0.88), (0.8, -0.86), (0, -0.86)], silver, seg=12)
        jewel = L.gemmat('#1E8CFF', glow=0.45)
        L.cut([(0, -0.84), (0.14, -0.98), (0, -1.12), (-0.14, -0.98)], 0.1, jewel, y=-0.66, table=0.45, seed=3)
        for x, ln, lean in [(-0.66, 0.34, -36), (0.64, 0.3, 40), (0.36, 0.2, 14)]:
            pt(x, -0.82, ln, ln * 0.28, side, lean=lean, y=-0.4, seed=s + 30)
    elif rarity == 'EPIC':
        obsidian = L.mottled('obs', '#1B0C38', '#4A2A7E', scale=2.6, rough=0.16, metal=0.5, relief=0.25)
        trim = L.silver('#E4C8FF', 0.16)
        plinth([(0, -1.16), (0.98, -1.16), (1.0, -1.04), (0.86, -0.92), (0.8, -0.7), (0, -0.66)], obsidian, bev=0.035)
        plinth([(0.96, -1.11), (1.03, -1.07), (0.96, -1.01)], trim, bev=0.012)
        plinth([(0.78, -0.75), (0.86, -0.7), (0.78, -0.64), (0.6, -0.64)], trim, bev=0.012)
        jewel = L.gemmat('#C43CFF', glow=0.55)
        for x, size, y in [(0.0, 0.13, -0.66), (-0.54, 0.085, -0.54), (0.54, 0.085, -0.54)]:
            L.cut(L.ngon(6, size, rad(90), x, -0.89), size * 0.8, jewel, y=y, table=0.46, seed=4)
        for x, ln, lean in [(-0.66, 0.42, -38), (0.66, 0.38, 42), (-0.4, 0.24, -12), (0.44, 0.22, 16)]:
            pt(x, -0.7, ln, ln * 0.27, side, lean=lean, y=-0.32, seed=s + 30)
    else:
        gold = L.gold('#FFC12A', 0.17, 0.09)
        pale = L.gold('#FFE58A', 0.13, 0.14)
        velvet = L.candy('#8A0E46', 0.1, 0.35)
        plinth([(0, -1.2), (1.0, -1.2), (1.05, -1.1), (0.94, -1.04), (0.84, -0.98), (0, -0.98)], gold, seg=10)
        plinth([(0, -0.98), (0.74, -0.98), (0.68, -0.86), (0.74, -0.76), (0, -0.74)], velvet, seg=10)
        plinth([(0.66, -0.8), (0.9, -0.76), (0.94, -0.66), (0.82, -0.62), (0.6, -0.64)], gold, seg=10)
        for i in range(13):
            a = rad(180 + i * 15)
            L.ball((math.cos(a) * 0.98, math.sin(a) * 0.98 * 0.66, -1.09), 0.04, pale)
        for x, size, col, y in [(0.0, 0.17, '#FF2868', -0.62), (-0.46, 0.1, '#14D8F5', -0.56),
                                (0.46, 0.1, '#19E08A', -0.56)]:
            L.extrude(L.ngon(6, size * 1.3, rad(90), x, -0.87), 0.1, pale, y=y + 0.1, bev=0.03)
            L.cut(L.ngon(6, size, rad(90), x, -0.87), size * 0.8, L.gemmat(col, glow=0.55), y=y + 0.02, table=0.46,
                  seed=5)
        for d in (-1, 1):  # claws curling up around the specimen
            L.tube([(d * 0.8, -0.25, -0.7), (d * 1.02, -0.25, -0.4), (d * 0.98, -0.25, -0.06),
                    (d * 0.8, -0.25, 0.06)], 0.07, gold, taper=[1.2, 1.0, 0.7, 0.2])
            L.tube([(d * 0.42, -0.5, -0.68), (d * 0.6, -0.56, -0.44), (d * 0.5, -0.54, -0.28)], 0.052, gold,
                   taper=[1.1, 0.8, 0.2])
            L.ball((d * 0.8, -0.27, 0.09), 0.08, pale)
        # floating splinters
        for x, z, size in [(-0.96, 0.62, 0.17), (0.98, 0.5, 0.15), (-0.74, 1.04, 0.1), (0.74, 1.02, 0.11)]:
            L.cut([(x, z + size), (x + size * 0.56, z), (x, z - size), (x - size * 0.56, z)], size * 0.45, side,
                  y=-0.1, table=0.4, seed=s + int(x * 20))


# ---------- finishing ----------


def anchor_sparkles(img, count, seed, color):
    """Twinkles placed on the brightest parts of the specimen."""
    w, h = img.size
    small = img.resize((32, 32), L.Image.BOX)
    spots = []
    for y in range(3, 26):
        for x in range(3, 29):
            r, g, b, a = small.getpixel((x, y))
            if a > 250:
                spots.append((r * 0.3 + g * 0.59 + b * 0.11 - y * 1.5, x, y))
    spots.sort(reverse=True)
    chosen = []
    for _, x, y in spots:
        if all((x - px) ** 2 + (y - py) ** 2 > 60 for px, py in chosen):
            chosen.append((x, y))
        if len(chosen) >= count:
            break
    for i, (x, y) in enumerate(chosen):
        L.sparkle(img, (x + 0.5) / 32, (y + 0.5) / 32, 0.095 - i * 0.012, color)


HERO_SIZE = 640
HERO_RARITIES = ('EPIC', 'MYTHIC')


def render(c, size=256, folder='crystal/', quality=78):
    """One specimen. Every pixel measure scales with `size`, so both sizes are framed alike."""
    k = size / 256
    scene = rig.reset(view=3.5, tilt=13)
    pale = L.luma(c['color']) > 0.68
    scene.view_settings.exposure = -0.62 if pale else -0.26
    scene.cycles.samples = 32
    m, side, deep = jewels(c)
    base(c, m, side)
    SHAPES[c['shape']](c, m, side, deep)
    mythic = c['rarity'] == 'MYTHIC'
    img = L.shoot(round(400 * k))
    img = L.fit(img, size, round((13 if mythic else 7) * k), bottom=True)
    img = L.grade(img, sat=1.2, contrast=1.1, bright=1.0)
    img = L.keyline(img, 2.6 * k)
    count = dict(COMMON=1, RARE=2, EPIC=2, MYTHIC=4)[c['rarity']]
    if mythic:
        img = L.halo(img, (255, 190, 40), 12 * k, 0.95)
    elif c['rarity'] == 'EPIC':
        img = L.halo(img, (190, 100, 255), 7 * k, 0.6)
    anchor_sparkles(img, count, c['seed'], (255, 236, 150) if mythic else (255, 255, 255))
    L.save(img, folder + c['id'], quality=quality)


def main(wanted, heroes_only=False):
    for c in catalog():
        if wanted and c['id'] not in wanted:
            continue
        if not heroes_only:
            render(c)
        if c['rarity'] in HERO_RARITIES:
            render(c, HERO_SIZE, 'crystal/hero/', 68)
        print('crystal', c['id'], flush=True)


if __name__ == '__main__':
    args = sys.argv[1:]
    main([a for a in args if a != '--hero'], heroes_only='--hero' in args)
