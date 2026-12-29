"""The crystals of places 1 to 5 as real gems (version 9): src/assets/crystal/<id>.webp at 384 px, heroes at 560 px.
Shapes come from art/crystals.py, materials and light from art/gems9_lib.py; stones that glass alone cannot tell
(agate, opal, tiger eye, jasper, jade, desert rose, the geode) are made here, and so are the stands of the five places.

    python art/crystals9.py [--preview DIR | --out DIR] [--part 0/2] [id ...]
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import crystals as C  # noqa: E402
import gems9_lib as G  # noqa: E402
import rig  # noqa: E402
import icons_lib as L  # noqa: E402
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

G.install(C)
TAU, rad, Glass = math.tau, math.radians, G.Glass

# ---------- stands ----------


def place_stone(tier):
    return [
        lambda: G.stone('#3E3428', '#7C6A54', '#A8967A', '#D8C8A8', wet=0.35, moss='#6E9A28'),
        lambda: G.stone('#1C2028', '#3E4652', '#6E7480', '#C0B49C', wet=0.3, cracks=0.0, glint='#FFC24A'),
        lambda: G.stone('#8A3414', '#CC6A2C', '#EDA45C', '#FFE0AC', layers=0.5, cracks=0.0),
        lambda: G.stone('#22143A', '#46306A', '#6E5494', '#B8A0DA', wet=0.3, glint='#C88CFF'),
        lambda: G.stone('#1E4468', '#4A86AE', '#8CC4E0', '#EAFBFF', wet=0.6, glint='#E8FBFF'),
    ][tier - 1]()


def rock_foot(c, z=-1.18, high=0.5, wide=1.0):
    """The bare rock of the place: river stones with moss, basalt columns, a layered slab, cave rock, ice stone."""
    m, s, tier = place_stone(c['tier']), c['seed'], c['tier']
    rnd = random.Random(s)
    top = z + high
    if tier == 2:  # columns, as basalt breaks
        for q in range(-6, 7):
            for r in range(-3, 4):
                x, y = (q + (r % 2) / 2) * 0.202 + rnd.uniform(-0.01, 0.01), r * 0.175
                if (x / (1.04 * wide)) ** 2 + (y / 0.62) ** 2 > 1:
                    continue
                edge = math.hypot(x / (1.04 * wide), y / 0.62)
                h = top + 0.02 - max(0, edge - 0.3) * 0.42 - rnd.uniform(0, 0.2)
                L.extrude(L.ngon(6, 0.113 * rnd.uniform(0.95, 1.04), rad(90)), h - z, m, bev=0.014)
                o = bpy.context.scene.collection.objects[-1]
                o.matrix_world = Matrix.Translation((x, y, (h + z) / 2)) @ Matrix.Rotation(rad(90 + rnd.uniform(-4, 4)), 4, 'X')
    else:
        G.rough_rock((0, 0.05, z + high * 0.36), (1.02 * wide, 0.7, high * 1.02), m, s, bumps=0.05 if tier != 3 else 0.035, strata=0.2 if tier == 3 else 0.0, sub=5 if tier != 3 else 6)
        if wide < 1:
            return
        G.rough_rock((-0.8 * wide, -0.34, z + 0.1), (0.3, 0.24, 0.2), m, s + 1, 7, 0.03, False, 4)
        G.rough_rock((0.84 * wide, -0.3, z + 0.08), (0.24, 0.2, 0.17), m, s + 2, 7, 0.03, False, 4)
        G.rough_rock((0.5 * wide, -0.52, z + 0.05), (0.13, 0.11, 0.1), m, s + 3, 6, 0.02, False, 3)


def stand(c):
    """The ladder of rarity: bare rock; rock in a riveted steel ring; carved walnut and brass; a golden throne."""
    kind = c['rarity']
    if kind == 'COMMON':
        rock_foot(c)
    elif kind == 'RARE':
        rock_foot(c, z=-1.02, high=0.46 if c['tier'] == 2 else 0.38, wide=0.78)
        steel, brass = G.metal('steel'), G.metal('brass')
        G.carved([(0.9, -1.2, 0), (1.05, -1.19, 0), (1.07, -1.13, 0), (1.0, -1.1, 0), (0.98, -1.09, 1), (0.97, -0.98, 1), (0.98, -0.94, 0),
                  (1.03, -0.93, 0), (1.03, -0.88, 0), (0.86, -0.87, 0)], steel, lobes=44, cut=0.045)
        G.beads(15, 1.045, -1.155, 0.032, brass, start=183, sweep=174)
        L.extrude([(0, -0.8), (0.21, -1.02), (0, -1.24), (-0.21, -1.02)], 0.07, brass, y=-0.7, bev=0.025)
        jewel(c, [(0, -0.87), (0.145, -1.02), (0, -1.17), (-0.145, -1.02)], '#2F86F0', 0.09, -0.76)
    elif kind == 'EPIC':
        walnut, brass = G.wood(), G.metal('brass')
        G.carved([(0.9, -1.24, 0), (1.09, -1.23, 0), (1.12, -1.17, 0), (1.05, -1.12, 0), (0.92, -1.1, 0)], brass)
        G.carved([(1.0, -1.11, 0), (1.03, -1.08, 0), (1.0, -1.06, 0.3), (0.99, -1.0, 1), (0.93, -0.88, 1), (0.88, -0.81, 0.3), (0.86, -0.77, 0), (0.7, -0.74, 0)], walnut, lobes=24, cut=0.085, power=0.62)
        G.carved([(0.8, -0.79, 0), (0.92, -0.76, 0), (0.95, -0.7, 0), (0.9, -0.64, 0), (0.78, -0.62, 0), (0.1, -0.64, 0)], brass)
        G.beads(21, 0.945, -0.7, 0.028, G.metal('gold'), start=183, sweep=174)
        L.extrude(L.ngon(6, 0.24, rad(90), 0.0, -0.95), 0.09, brass, y=-0.72, bev=0.03)
        jewel(c, L.ngon(6, 0.17, rad(90), 0.0, -0.95), C.stud_color(c), 0.12, -0.79)
    else:
        throne(c)


def jewel(c, outline, color, depth, y, seed=4):
    C.brilliant(Glass('stud' + color, L.mix(color, '#FFFFFF', 0.12), '#FFFFFF', depth=0.35, glow=1.5, flaws=0), outline, depth, y=y - 0.02, seed=seed, bev=0.005, table=0.46, back=0.2)


def throne(c):
    before = L.names()
    gold, pale, velvet = G.metal('gold'), G.metal('brass'), velvet_mat()
    G.carved([(0.9, -1.24, 0), (1.1, -1.23, 0), (1.14, -1.16, 0), (1.08, -1.1, 0), (1.0, -1.08, 1), (0.92, -1.0, 1), (0.8, -0.97, 0)], gold, lobes=30, cut=0.06)
    G.carved([(0.8, -0.98, 0), (0.78, -0.87, 1), (0.8, -0.76, 0)], velvet, lobes=20, cut=0.03)
    G.carved([(0.72, -0.82, 0), (0.92, -0.8, 0.4), (1.0, -0.71, 1), (0.98, -0.64, 0.6), (0.88, -0.6, 0), (0.1, -0.62, 0)], gold, lobes=36, cut=0.05)
    G.beads(25, 1.115, -1.165, 0.036, pale, start=181, sweep=178)
    G.beads(25, 0.9, -0.6, 0.026, pale, start=181, sweep=178)
    stud = C.stud_color(c)
    for x, size, col, y in [(0.0, 0.19, '#F0264E', -0.68), (-0.48, 0.12, stud, -0.62), (0.48, 0.12, stud, -0.62)]:
        L.extrude(L.ngon(16, size * 1.34, rad(22), x, -0.89), 0.1, gold, y=y + 0.1, bev=0.03)
        G.beads(1, 0, 0, 0.001, pale)
        for q in range(14):
            a = q * TAU / 14
            L.ball((x + math.cos(a) * size * 1.2, y + 0.02, -0.89 + math.sin(a) * size * 1.2), size * 0.12, pale)
        jewel(c, L.ngon(8, size, rad(22), x, -0.89), col, size * 0.7, y + 0.02, 5)
    for d in (-1, 1):  # gilded leaves rise on either side: the silhouette of the rarest
        for k, (reach, top, thick) in enumerate([(1.44, 0.42, 0.1), (1.32, 0.0, 0.085), (1.16, -0.36, 0.07)]):
            L.tube([(d * 0.74, 0.12, -0.74 - k * 0.03), (d * (reach - 0.2), 0.12, -0.62 + k * 0.02), (d * reach, 0.12, -0.32 - k * 0.1), (d * (reach - 0.05), 0.12, top)],
                   thick, pale if k == 1 else gold, taper=[1.3, 1.1, 0.72, 0.1])
        L.ball((d * 0.78, -0.12, -0.7), 0.11, gold)
        L.ring((d * 0.78, -0.12, -0.7), 0.115, 0.022, pale)
    q = 0.74
    L.transform_all(L.objects_since(before), Matrix.Translation((0, 0, -0.6 * (1 - q))) @ Matrix.Scale(q, 4))


def velvet_mat():
    t = G.Tree('velvet')
    at = t.coords('Object')
    face = t.new('LayerWeight', 'Facing', Blend=0.4)
    color = t.tint(face, '#7A0A26', '#FF5A7E')
    return t.out(t.body(color, 0.85, normal=t.bump(t.noise(at, 70, 2), 0.4, 0.01)))


# ---------- stones that are not plain glass ----------


def agate_mat(centre=(0.06, 0.18), squash=0.8, tones=None, wob=0.2, glow=0.1):
    """Agate: dozens of hair-fine bands that follow each other's every bend."""
    t = G.Tree('agate')
    at = t.coords('Object', loc=(-centre[0], 0, -centre[1] / squash), scale=(1, 0, 1 / squash))
    flat = t.new('SeparateXYZ', 0, i0=at)
    up = t.new('SeparateXYZ', 2, i0=at)
    r = t.math('SQRT', t.math('ADD', t.math('MULTIPLY', flat, flat), t.math('MULTIPLY', up, up)))
    r = t.math('ADD', r, t.math('MULTIPLY', t.math('SUBTRACT', t.noise(at, 1.7, 3, 0.5), 0.5), wob * 1.9))
    r = t.math('ADD', r, t.math('MULTIPLY', t.math('SUBTRACT', t.noise(at, 9, 3, 0.6), 0.5), wob * 0.09))
    color = t.ramp(r, *tones)
    line = t.math('SINE', t.math('MULTIPLY', r, 170))
    broad = t.math('SINE', t.math('ADD', t.math('MULTIPLY', r, 47), t.math('MULTIPLY', t.noise(at, 1.3, 2), 6)))
    color = t.tint(t.span(broad, 0.1, 0.9, 0, 0.42), color, '#FFF3DE')
    color = t.tint(t.span(line, 0.2, 1.0, 0, 0.36), color, '#7A3414')
    return t.out(t.body(color, 0.09, coat=1.0, sub=0.25, glow=color, glow_k=glow, normal=t.bump(t.noise(at, 3, 2), 0.05, 0.02)))


def m_agate(c, m, side, deep):
    rnd = random.Random(c['seed'])
    n = 72
    seeds = [rnd.uniform(0, TAU) for _ in range(6)]

    def rim(k, sharp=1.0, dx=0.0, dz=0.0):
        out = []
        for i in range(n):
            a = i * TAU / n
            w = 1 + sharp * sum(0.035 / (q * 0.5 + 0.5) * math.sin((q + 2) * a + seeds[q]) for q in range(6))
            out.append((dx + math.cos(a) * 1.22 * k * w, 0.24 + dz + math.sin(a) * 0.86 * k * w))
        return out

    # the rough skin of the pebble, the polished face, a hollow of clear crystals in the middle
    skin = G.stone('#3A2418', '#6E452C', '#98694A', '#D0A47C', scale=1.6, wet=0.2)
    rows = [(0.55, 0.46), (0.86, 0.34), (1.0, 0.1), (1.005, -0.1), (0.965, -0.17)]
    vs = [(x, y, z) for k, y in rows for x, z in rim(k)]
    fs = [[a * n + i, a * n + (i + 1) % n, (a + 1) * n + (i + 1) % n, (a + 1) * n + i] for a in range(4) for i in range(n)] + [list(reversed(range(n)))]
    G.smooth_mesh(vs, fs, skin)['gem'] = 1
    face = agate_mat(tones=[(0.3, '#F2E4CC'), (0.4, '#8FB4CC'), (0.47, '#F4EEE4'), (0.56, '#E8A04C'), (0.66, '#C85A1E'), (0.75, '#FBE3BC'), (0.84, '#E07A2C'), (0.95, '#8A3E1C'),
                            (1.0, '#5A2814')])
    inner = rim(0.36, 1.6, 0.1, -0.03)
    outer = rim(0.965)
    floor = Glass('floor', '#CFE0EE', '#FFFFFF', flaws=0, frost=0.3, depth=0.4, glow=0.5)
    C.brilliant(floor, inner[::4], 0.05, y=0.0, seed=3, center=(0.1, 0.21), table=0.8)
    vs = [(x, -0.17, z) for x, z in outer] + [(x * 0.98, -0.2, 0.24 + (z - 0.24) * 0.98) for x, z in outer] + [(x, -0.205, z) for x, z in inner] + \
         [(0.1 + (x - 0.1) * 0.8, 0.04, 0.21 + (z - 0.21) * 0.8) for x, z in inner]
    fs = [[a * n + i, a * n + (i + 1) % n, (a + 1) * n + (i + 1) % n, (a + 1) * n + i] for a in range(3) for i in range(n)] + [list(range(3 * n, 4 * n))]
    G.smooth_mesh(vs, fs, face, 30)['gem'] = 1
    druse = Glass('druse', '#DCEBF6', '#FFFFFF', glow=0.8, depth=0.3, flaws=0)
    for i in range(46):
        a, q = rnd.uniform(0, TAU), rnd.uniform(0, 1) ** 0.5
        x, z = inner[int(a / TAU * n) % n]
        x, z = 0.1 + (x - 0.1) * q * 0.88, 0.21 + (z - 0.21) * q * 0.88
        C.crystal(druse, x, z, rnd.uniform(0.16, 0.26), rnd.uniform(0.035, 0.06), lean=(-(x - 0.1) * 90), dl=80 - rnd.uniform(0, 22) * (1 if z > 0.2 else -1), y=0.02, seed=i, glint=False)
    C.TIPS.extend([Vector((-0.86, -0.2, 0.6)), Vector((0.86, -0.2, 0.55)), Vector((0.02, -0.3, 0.3))])


SPECIAL = {'pebble-agate': m_agate}
FIRE = {'diamond-needle': 0.7, 'dew-prism': 0.4, 'arctic-nova': 0.4}


def with_gem(shape, make):
    """Runs an older shape whose stones are all of a material made by `make(name, color, color2, **settings)`."""
    def run(c, m, side, deep):
        old, C.Gem = C.Gem, make
        try:
            shape(c, *([make('a', c['color'], c['color2'])] * 3) if make is not None and shape in WHOLE else (m, side, deep))
        finally:
            C.Gem = old
    return run


def soft(names):
    for o in L.objects_since(names):
        if o.get('gem') and o.type == 'MESH':
            o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))


def m_opal_egg(c, m, side, deep):
    s, cz = c['seed'], 0.3
    rows = [(0.0, -0.86), (0.26, -0.82), (0.48, -0.68), (0.66, -0.42), (0.75, -0.08), (0.72, 0.28), (0.58, 0.64), (0.36, 0.92), (0.16, 1.05), (0, 1.08)]
    fine = []
    for (r0, z0), (r1, z1) in zip(rows, rows[1:]):
        fine += [(r0 + (r1 - r0) * q / 4, z0 + (z1 - z0) * q / 4) for q in range(4)]
    for _ in range(3):  # round the turned outline
        fine = [fine[0]] + [tuple((fine[i - 1][k] + 2 * fine[i][k] + fine[min(i + 1, len(fine) - 1)][k]) / 4 for k in (0, 1)) for i in range(1, len(fine))]
    L.lathe(fine + [(0, 1.08)], G.opal(('#8CC4FF', '#F6E8FF', '#FF9CC8'), 0.5), seg=96, loc=(0, 0, cz), scale=(1, 0.9, 1))['gem'] = 1
    C.claws(c, [[(-0.34, -0.34, -0.66), (-0.7, -0.44, -0.3), (-0.74, -0.46, 0.1), (-0.6, -0.5, 0.32)],
                [(0.34, -0.34, -0.66), (0.7, -0.44, -0.3), (0.74, -0.46, 0.1), (0.6, -0.5, 0.32)], [(0.0, -0.5, -0.7), (0.0, -0.76, -0.42), (0.0, -0.78, -0.14)]], 0.072)
    C.TIPS.extend([Vector((-0.3, -0.6, cz + 0.5)), Vector((0.36, -0.6, cz - 0.1)), Vector((0, 0, cz + 1.08))])


def tiger_mat(*_, **__):
    """Tiger eye: silk threads in golden brown, and the bright slit that no polish makes."""
    t = G.Tree('tiger')
    at = t.coords('Object')
    x, z = t.new('SeparateXYZ', 0, i0=at), t.new('SeparateXYZ', 2, i0=at)
    silk = t.noise(t.coords('Object', scale=(1.1, 1, 15)), 2.6, 6, 0.72, 0.5)
    band = t.noise(t.coords('Object', scale=(0.5, 1, 2.6)), 1.9, 4, 0.6, 1.4)
    color = t.ramp(t.math('ADD', t.math('MULTIPLY', silk, 0.5), t.math('MULTIPLY', band, 0.5)), (0.33, '#2A0E04'), (0.45, '#7A370A'), (0.55, '#C8741A'), (0.68, '#F8B840'))
    away = t.math('ABSOLUTE', t.math('ADD', t.math('ADD', x, 0.03), t.math('MULTIPLY', t.math('SUBTRACT', silk, 0.5), 0.16)))
    slit = t.math('MULTIPLY', t.span(away, 0.17, 0.0), t.span(silk, 0.25, 0.6, 0.55, 1.15))
    halo = t.span(away, 0.62, 0.0, 0.0, 0.5)
    color = t.tint(halo, color, '#F0A030')
    glow = t.new('Emission', Color=t.ramp(slit, (0.0, '#F09018'), (0.6, '#FFD860'), (1.0, '#FFFBE0')), Strength=t.math('MULTIPLY', t.math('MULTIPLY', slit, t.span(band, 0.3, 0.62, 0.5, 1.1)), 1.05))
    return t.out(t.add(t.body(color, 0.1, coat=1.0, normal=t.bump(silk, 0.1, 0.02)), glow))


def m_tiger(c, m, side, deep):
    before = L.names()
    old, C.Gem = C.Gem, tiger_mat
    C.v_tiger(c, m, side, deep)
    C.Gem = old
    soft(before)


def jasper_mat(*_, **__):
    """Moss jasper: polished green with dark ferns, rusty veins and one warm band."""
    t = G.Tree('jasper')
    at = t.new('NewGeometry', 'Position')
    a = t.noise(at, 2.0, 7, 0.65, 1.0)
    fern = t.span(t.math('ABSOLUTE', t.math('SUBTRACT', t.noise(at, 2.7, 8, 0.72, 1.8), 0.5)), 0.0, 0.05, 1.0, 0.0)
    spots = t.span(t.cells(at, 7.5), 0.24, 0.12)
    color = t.ramp(a, (0.32, '#142C08'), (0.47, '#40701A'), (0.6, '#7FA834'), (0.76, '#C6DC78'))
    color = t.tint(t.math('MULTIPLY', spots, 0.55), color, '#C8DC7A')
    color = t.tint(t.math('MULTIPLY', fern, 0.85), color, '#142A0A')
    x, z = t.new('SeparateXYZ', 0, i0=at), t.new('SeparateXYZ', 2, i0=at)
    d = t.math('ADD', t.math('ADD', t.math('MULTIPLY', z, 0.86), t.math('MULTIPLY', x, 0.5)), t.math('MULTIPLY', t.math('SUBTRACT', t.noise(at, 1.8, 5, 0.6), 0.5), 0.55))
    off = t.math('ABSOLUTE', t.math('SUBTRACT', d, 0.42))
    fine = t.math('SINE', t.math('MULTIPLY', d, 95))
    rust = t.tint(t.span(fine, -0.4, 0.9, 0, 0.8), '#8A3A10', '#F0A850')
    color = t.tint(t.span(off, 0.15, 0.13), color, rust)
    color = t.tint(t.span(t.math('ABSOLUTE', t.math('SUBTRACT', off, 0.155)), 0.026, 0.006), color, '#FFF0CC')
    color = t.tint(t.math('MULTIPLY', G.edges(t, 0.03), 0.5), color, '#F2FFC8')
    return t.out(t.body(color, 0.3, coat=0.25, glow=color, glow_k=0.02, normal=t.bump(t.math('ADD', a, t.math('MULTIPLY', t.noise(at, 22, 3), 0.25)), 0.12, 0.03)))


def m_topaz(c, m, side, deep):
    """A tall emerald cut: broad steps that mirror each other through the stone."""
    s, w, h, cz, k = c['seed'], 0.62, 0.92, 0.38, 0.24
    o = [(-w + k, cz + h), (-w, cz + h - k), (-w, cz - h + k), (-w + k, cz - h), (w - k, cz - h), (w, cz - h + k), (w, cz + h - k), (w - k, cz + h)]
    C.brilliant(m, o, 0.36, seed=s, table=0.62, back=1.1, glint=(0, 7, 6), step=True, bev=0.012)
    C.chips_at(c, side, deep, [(-0.66, 0.86, -38, -0.1), (0.66, 0.7, 40, -0.05), (-0.3, 0.4, -12, -0.45), (0.4, 0.34, 20, -0.45)])


def m_leaf(c, m, side, deep):
    """Three leaves carved out of jade: each half bends up from the midrib, with fine raised veins and a toothed rim."""
    s, pale = c['seed'], G.jade(L.mix(c['color2'], c['color'], 0.35), '#FFFFFF')

    def leaf(mat, x, z, ln, w, angle, y):
        rows, cols, verts, faces = 64, 24, [], []

        def at(u, t):  # u from -1 (left rim) to 1, t from stalk to tip; ripples run out along the side veins
            wide = math.sin(math.pi * min(1, t) ** 0.8) ** 0.85 * w * (1 + 0.035 * math.sin(t * 74))
            px = math.sin(t * math.pi) * w * 0.16 + u * wide
            vein = (t * 9.5 - abs(u) * 2.3) % 1
            lift = 0.3 * w * (1 - abs(u) ** 1.6) - 0.16 * w * math.exp(-(u / 0.1) ** 2) + 0.03 * w * math.cos(vein * TAU) * min(1, abs(u) * 5) * (1 - u * u)
            (qx, qz), = C.spun([(px, ln * t)], x, z, angle)
            return qx, qz, lift

        for back in (0, 1):
            for i in range(rows + 1):
                for j in range(cols + 1):
                    qx, qz, lift = at(j / cols * 2 - 1, 0.012 + 0.985 * i / rows)
                    verts.append((qx, y + (0.03 + 0.2 * lift if back else -lift), qz))
        n = (rows + 1) * (cols + 1)
        for i in range(rows):
            for j in range(cols):
                a, b = i * (cols + 1) + j, (i + 1) * (cols + 1) + j
                faces += [[a, a + 1, b + 1, b], [n + a, n + b, n + b + 1, n + a + 1]]
        for i in range(rows):
            for j in (0, cols):
                a, b = i * (cols + 1) + j, (i + 1) * (cols + 1) + j
                faces.append([a, b, n + b, n + a] if j == 0 else [b, a, n + a, n + b])
        G.smooth_mesh(verts, faces, mat, 60)['gem'] = 1
        line = []
        for t in (0.0, 0.2, 0.4, 0.6, 0.8, 0.96):
            qx, qz, lift = at(0, max(0.012, t))
            line.append((qx, y - lift - 0.006, qz))
        L.tube(line, w * 0.05, pale, taper=[1.5, 1.25, 1.0, 0.8, 0.55, 0.15])
        qx, qz, _ = at(0, 1)
        C.TIPS.append(Vector((qx, y, qz)))

    z = C.BASE_Z - 0.12
    leaf(G.jade(L.mix(c['color'], '#0A6A4A', 0.35), c['color2']), -0.16, z, 1.28, 0.32, -50, 0.14)
    leaf(G.jade(c['color'], c['color2']), 0.18, z, 1.14, 0.3, 56, 0.1)
    leaf(G.jade(c['color'], c['color2']), 0.0, z, 1.92, 0.5, 9, -0.1)


def round_blade(gem, at, along, normal, r, long_, seed, thick=0.055, glint=False):
    """A blade of the desert rose with an uneven, worn outline instead of a cut one."""
    a = Vector(along).normalized()
    nrm = Vector(normal)
    nrm = (nrm - a * nrm.dot(a)).normalized()
    b, n, rnd = nrm.cross(a), 40, random.Random(seed)
    ph = [rnd.uniform(0, TAU) for _ in range(4)]
    rim = []
    for i in range(n):
        q = i * TAU / n
        k = 1 + 0.045 * math.sin(3 * q + ph[0]) + 0.035 * math.sin(5 * q + ph[1]) + 0.022 * math.sin(11 * q + ph[2]) + rnd.uniform(-0.012, 0.012)
        rim.append((math.cos(q) * long_ * k, math.sin(q) * r * k))
    mid, verts, faces = Vector(at), [], []
    for k, h in ((0.55, 1.05), (0.88, 0.9), (0.98, 0.5), (0.98, -0.5), (0.88, -0.9), (0.55, -1.05)):
        verts += [mid + (a * u + b * v) * k + nrm * thick * h for u, v in rim]
    for q in range(5):
        faces += [[q * n + i, (q + 1) * n + i, (q + 1) * n + (i + 1) % n, q * n + (i + 1) % n] for i in range(n)]
    faces += [list(range(n)), list(reversed(range(5 * n, 6 * n)))]
    obj = G.smooth_mesh(verts, faces, gem, 50)
    obj['gem'] = 1
    if glint:
        C.TIPS.append(mid + a * long_)


C.blade_disc = round_blade


def m_dew(c, m, side, deep):
    old = C.crystal
    C.crystal = lambda *a, **k: old(*a, **{**k, 'spin': -58} if k.get('double') else k)  # turned, so that no broad face mirrors the lamp
    try:
        C.v_dew(c, m, side, deep)
    finally:
        C.crystal = old


SPECIAL['dew-prism'] = m_dew
WHOLE = (C.v_boulder, C.v_desert_rose)


def sand_mat(name, *_, **__):
    return G.sugar(*dict(clay=('#5E1C0C', '#C4542A', '#F09A60'), blush=('#9A5226', '#F0B070', '#FFF0CE')).get(name, ('#8A3A18', '#E08A4C', '#FFD8A2')))


def honey_glass(name, color, color2, **_):
    return Glass(name, color, color2, depth=0.5 if name == 'honey' else 0.8, glow=0.6 if name == 'honey' else 0.4)


HEARTS = dict(rim=dict(glow=0.8, depth=0.4), white=dict(glow=1.7, depth=0.2), core=dict(glow=1.0, depth=0.5), sun=dict(glow=0.7, depth=0.55), dark=dict(glow=0.7, depth=0.55), green=dict(glow=0.8, depth=0.5),
              leaf=dict(glow=0.8, depth=0.55))


def lit_glass(name, color, color2='#FFFFFF', **_):
    """The parts that a shape names itself: hearts shine, the floor of the geode is rock."""
    if name == 'hollow':
        return G.stone('#1C0A3C', '#3A1676', '#5E2CB4', '#9A6AF0', glint='#D8A8FF', cracks=0.0)
    return Glass(name, color, color2, **HEARTS.get(name, {}))


def play_glass(name, color, color2, **_):
    return Glass(name, color, L.mix(color, color2, 0.5), play=0.16, glow=0.4, depth=1.3)


def m_geode(c, m, side, deep):
    with_gem(C.v_geode, lit_glass)(c, m, side, deep)
    G.lamp((-0.35, -0.75, 0.75), 16, '#F0D8FF', 0.25)


SPECIAL.update({
    'sun-topaz': m_topaz, 'milky-opal': m_opal_egg, 'tiger-eye': m_tiger, 'moss-jasper': with_gem(C.v_boulder, jasper_mat),
    'desert-rose': with_gem(C.v_desert_rose, sand_mat), 'jade-leaf': m_leaf,
    'violet-geode': m_geode, 'arctic-nova': with_gem(C.v_nova, lit_glass), 'dawn-star': with_gem(C.s_star, lit_glass),
    'solar-crown': with_gem(C.v_solar, lit_glass), 'emerald-spire': with_gem(C.v_spire, lit_glass),
    'honey-calcite': with_gem(C.v_honey, honey_glass), 'boreal-opal': with_gem(C.v_aurora, play_glass),
})
# what makes a stone its own: cloudiness from the root, frost on the skin, how deep its colour runs
WAYS = {
    'chalk-quartz': dict(milk=0.6), 'ice-shard': dict(frost=0.12, glow=0.36), 'glacier-quartz': dict(milk=0.25, glow=0.34), 'smoky-quartz': dict(depth=1.5, glow=0.34, main='#6A4430', milk=0.25),
    'royal-amethyst': dict(depth=0.8, milk=0.3), 'plum-quartz': dict(milk=0.2, glow=0.6, depth=0.8, main='#C048C4'), 'dusk-sovereign': dict(depth=0.75, glow=0.55), 'mint-beryl': dict(glow=0.55, depth=0.6), 'emerald-spire': dict(glow=0.8, depth=0.55), 'oasis-heart': dict(main='#1BCFCB', depth=0.45, glow=0.6),
    'diamond-needle': dict(ior=1.9), 'violet-geode': dict(main='#B258F4', depth=0.4, glow=1.0),
}


def jewels(c):
    """The stone, a lighter companion and a deeper one, in the colours of art/crystals.py."""
    way = dict(WAYS.get(c['id'], {}))
    col, col2 = way.pop('main', c['color']), c['color2']
    h, s, v = C.split_hsv(col)
    pale = C.is_pale(col)
    near = L.mix(col, col2, 0.45) if not pale else C.hsv(0.55, 0.26, 0.98)
    dark = C.hsv(h - 0.03 if h < 0.17 or h > 0.9 else h + 0.04, min(1, s + 0.12), v * 0.8) if not pale else C.hsv(0.57, 0.5, 0.94)
    return Glass('a', col, col2, **way), Glass('b', near, col2, **way), Glass('c', dark, col, **way)


C.jewels = jewels
C.place_rock = lambda c: place_stone(c['tier'])


def model(c, m, side, deep):
    SPECIAL.get(c['id'], C.VARIANTS.get(c['id'], C.SHAPES[c['shape']]))(c, m, side, deep)


def main(wanted, preview=None, part=(0, 1)):
    rows = [c for c in C.catalog() if c['tier'] <= 5 and (not wanted or c['id'] in wanted)]
    for c in rows[part[0]::part[1]]:
        tips = G.render(C, c, model, stand, preview, fire=FIRE.get(c['id'], 0.0))
        if not preview:
            C.write_meta({c['id']: tips})
        print('crystal', c['id'], flush=True)


if __name__ == '__main__':
    args, opts = sys.argv[1:], {}
    for flag in ('--preview', '--part', '--out'):
        if flag in args:
            i = args.index(flag)
            opts[flag] = args[i + 1]
            del args[i:i + 2]
    if '--preview' in opts:
        os.makedirs(opts['--preview'], exist_ok=True)
    if '--out' in opts:
        rig.ASSETS = opts['--out']
        C.META = os.path.join(rig.ASSETS, 'crystalMeta.ts')
        os.makedirs(rig.ASSETS, exist_ok=True)
    main(args, opts.get('--preview'), tuple(int(v) for v in opts.get('--part', '0/1').split('/')))
