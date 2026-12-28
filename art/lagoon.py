"""Everything drawn for the ninth place, Coral Lagoon, in the style of the other eight.

    python art/lagoon.py rock [common rare epic mythic golden half]   src/assets/geode/9-*.webp + geodeMeta.ts
    python art/lagoon.py crystals [id ...]                            src/assets/crystal/<id>.webp + heroes + crystalMeta.ts
    python art/lagoon.py scene 9 [--preview DIR]                      src/assets/place/9-*.webp (places_b.py)
    python art/lagoon.py island [--quick] [--out DIR]                 src/assets/map/9.webp

The shared scripts stay as they are: this one registers a ninth entry in their tables and calls them.
"""
import math
import os
import random
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
TIER = 9
TAU = math.tau


# ====================================================================== the rock: Tidal Coral
def setup_rock():
    import geodes as g
    g.BODY.append((1.0, 0.84, 0.87, 2.05))
    g.SCALE.append(0.98)
    g.FACETS[TIER] = (28, 0.87, 0.97, 0.26, (1, 1, 0.9), 0.6, '#9FF4EA', 0.55)
    g.WIN_AT[TIER] = (292, 1.25)
    g.WIN_X[TIER] = ('#FF4F6E', '#FFE3D6')
    g.AGATE[TIER] = ['#FFF3E6', '#FF7A66', '#FFFFFF', '#1FA6A6', '#FFB9A2', '#0A4A58']
    old_rock, old_seam, old_dress, old_rarity = g.rock, g.mineral_seam, g.dress_tier, g.dress_rarity

    def rock(tier, d):
        if tier != TIER:
            return old_rock(tier, d)
        n = len(d)
        radius, face, edge_m = g.chisel(tier, d)
        base = d * radius[:, None]
        disp = 0.085 * g.fbm(d, 1.35, 3, tier)
        fine = 0.011 * g.fbm(base, 9.0, 3, tier + 5)
        paint = g.Paint(n, '#0E7C88', rough=0.17, metal=0.12)
        paint.put(g.smooth(-0.3, 0.5, g.fbm(base, 1.9, 4, 21)), '#1A9AA0')
        paint.put(g.smooth(0.0, 0.5, g.fbm(base, 2.7, 4, 22)), '#0A4E62')
        paint.put(g.smooth(0.2, 0.55, g.fbm(base, 4.4, 3, 23)) * 0.75, '#45CFC4')
        # tide lines: pale salt bands where the water stood
        s = base[:, 2] + 0.09 * g.fbm(base, 2.0, 4, 6) + 0.1 * base[:, 0]
        for at, w, c in ((-0.34, 0.035, '#D8F4E6'), (-0.44, 0.014, '#7FD8CC'), (0.1, 0.012, '#BFF0E4')):
            m = (1 - g.smooth(w * 0.4, w, np.abs(s - at))) * g.smooth(-0.35, 0.1, g.fbm(base, 3.5, 3, 24))
            paint.put(m * 0.85, c, rough=0.24)
        # brain coral: a pink cushion with winding grooves over the shoulder of the stone
        cap = g.smooth(0.0, 0.07, d[:, 2] * 0.8 - 0.46 + 0.5 * g.fbm(base, 1.7, 3, 25) + 0.2 * d[:, 0])
        maze = np.abs(np.sin(9.5 * g.fbm(base, 3.6, 2, 26) + 5 * base[:, 0]))
        pink = g.mix(g.col('#D8344E'), g.col('#FF9A84'), g.smooth(0.15, 0.75, maze))
        paint.put(cap, pink, rough=0.38, metal=0.0)
        disp = disp + cap * (0.03 + 0.03 * g.smooth(0.1, 0.7, maze))
        # barnacles: little cones with a dark mouth
        b1, _, ba, _ = g.voronoi(base + 0.02 * g.fbm(base, 6, 2, 3)[:, None], 6.2, 27)
        some = (ba > 0.62) & (g.fbm(base, 1.5, 2, 28) > -0.12)
        cone = (1 - g.smooth(0.13, 0.46, b1)) * some * (1 - cap)
        ribs = 0.5 + 0.5 * np.sin(b1 * 60)
        paint.put(np.clip(cone * 2.2, 0, 1), g.mix(g.col('#C9B9A2'), g.col('#FFF6E6'), g.smooth(0.2, 0.9, cone) * (0.7 + 0.3 * ribs)),
                  rough=0.5, metal=0.0)
        mouth = (1 - g.smooth(0.1, 0.16, b1)) * some * (1 - cap)
        paint.put(mouth, '#1D3440', rough=0.7)
        disp = disp + cone * 0.075 - mouth * 0.06
        _, _, _, _, _, ridge, ridge_col, keep = g.FACETS[tier]
        soft = np.maximum(cap, np.clip(cone * 2, 0, 1))
        disp = disp * (keep + (1 - keep) * soft)
        tint = g.facet_planes(tier)[2][face]
        paint.col = np.clip(paint.col * (1 + (tint - 1) * 1.05 * (1 - 0.7 * soft))[:, None], 0, 1)
        worn = edge_m * ridge * (0.65 + 0.35 * g.smooth(-0.3, 0.3, g.fbm(base, 5, 2, 90))) * (1 - soft)
        paint.put(worn, ridge_col, rough=0.08, metal=0.3)
        s2, _, a2, _ = g.voronoi(base, 19, tier + 40)
        paint.put((s2 < 0.2) & (a2 > 0.9), '#E8FFFA', rough=0.05, metal=0.9)
        rel = np.clip(disp * 4.2, -0.38, 0.26)
        paint.col = np.clip(paint.col * (1 + rel)[:, None], 0, 1)
        p = base * (1 + (disp + fine) / np.maximum(np.linalg.norm(base, axis=1), 0.3))[:, None]
        low = -0.7 * g.SCALE[tier - 1]
        p[:, 2] = np.where(p[:, 2] < low, low + (p[:, 2] - low) * 0.22, p[:, 2])
        return p, paint

    def coral_branch(at, axis, size, dark, light, seed, spread=0.62, glow=0.08, depth=4, thick=0.17):
        """A flat fan of rounded branches, forking from one foot."""
        rs = random.Random(seed)
        w = g.normalize(np.asarray(axis, float))
        side = g.normalize(np.cross(w, np.array([0.0, -1.0, 0.0])))
        out = np.cross(side, w)

        def go(p, a, ln, r, k):
            q = p + (w * math.cos(a) + side * math.sin(a) + out * rs.uniform(-0.12, 0.12)) * ln
            mid = (p + q) / 2 + side * rs.uniform(-0.07, 0.07) * ln
            pts = [p * (1 - t) ** 2 + 2 * mid * t * (1 - t) + q * t * t for t in np.linspace(0, 1, 5)]
            c = g.mix_hex(dark, light, 1 - k / depth)
            g.tube(pts, lambda t: r * (1 - 0.2 * t), c, rough=0.22, metal=0.05, sides=9, emit=g.mix_hex('#000000', c, glow * 3))
            if k <= 1:
                g.ball(q, r * 0.98, g.mix_hex(light, '#FFFFFF', 0.35), rough=0.18, metal=0.0, emit=glow + 0.05)
                return
            g.ball(q, r * 0.84, c, rough=0.22, metal=0.05, emit=glow)
            for sgn in (-1, 1):
                go(q, a + sgn * spread * rs.uniform(0.45, 0.85), ln * rs.uniform(0.7, 0.88), r * 0.8, k - 1)

        go(np.asarray(at, float), 0.0, size * 0.36, size * thick * 0.5, depth)

    def fan(deg, front, lean, size, dark, light, seed, **kw):
        at = g.surf(TIER, g.screen_dir(deg, front))[0]
        coral_branch(at * 0.95, g.screen_dir(lean, 0.2), size, dark, light, seed, **kw)

    def dress_tier(tier, x, shift):
        if tier != TIER:
            return old_dress(tier, x, shift)
        fan(133, 0.3, 126, 0.6, '#E2304C', '#FFA48C', 3, depth=5, thick=0.24, spread=0.56)
        fan(153, 0.55, 158, 0.36, '#F0713C', '#FFD09A', 14, thick=0.26)
        fan(40, 0.35, 50, 0.44, '#F0713C', '#FFD09A', 8, thick=0.26)
        fan(205, 0.8, 170, 0.34, '#F0486E', '#FFC0C8', 5, depth=3, thick=0.28)
        for i, (px, py, s, c) in enumerate([(-0.86, -0.5, 0.11, '#F7E6CC'), (0.86, -0.52, 0.13, '#1E8E96'), (1.02, -0.36, 0.07, '#FFB4A0')]):
            g.ball((px, py, -0.66 * g.SCALE[8] + s * 0.45 - 0.04), s, c, rough=0.2, metal=0.0, squash=0.68, emit=0.0,
                   rough_noise=0.12, seed=i + 3)

    def dress_rarity(tier, rarity, x):
        old_rarity(tier, rarity, x)
        if tier != TIER:
            return
        # coral spears in the colour of the rarity, among the points
        spears = {'rare': [(66, 0.3, 74, 0.42, '#0758E8', '#A8ECFF')],
                  'epic': [(78, 0.35, 84, 0.46, '#8A14E8', '#FFB6FF'), (116, 0.35, 112, 0.42, '#C01CE0', '#FFC8FF')],
                  'mythic': [(56, 0.55, 58, 0.36, '#FF8A00', '#FFF2A8'), (124, 0.55, 122, 0.36, '#E81C86', '#FFC9EC')]}
        for i, (deg, front, lean, size, a, b) in enumerate(spears.get(rarity, [])):
            fan(deg, front, lean, size, a, b, 20 + i, glow=0.2, depth=3, spread=0.5, thick=0.2)

    def mineral_seam(tier, rarity, d, paint):
        if tier != TIER:
            return old_seam(tier, rarity, d, paint)
        rs = np.random.RandomState(tier * 41 + 3)
        path = g.walk(rs, g.screen_dir(158, 0.6), np.array([1.0, -0.1, -0.25]), 6, 0.15, 0.8)
        jag = d + 0.016 * np.stack([g.noise(d, 12, s) for s in (4, 5, 6)], 1)
        dist, where = g.path_distance(jag, path)
        w = 0.032 * (1 - 0.7 * where)
        body = 1 - g.smooth(w * 0.6, w, dist)
        lip = (1 - g.smooth(w, w * 2.0, dist)) * (1 - body)
        deep, pale = (g.col(c) for c in g.seam_colors(tier, rarity))
        paint.put(lip, paint.col * 0.5)
        paint.put(body, g.mix(pale, np.ones(3), 0.4), rough=0.06 if rarity != 'common' else 0.3, metal=0.35)
        if rarity != 'common':
            paint.put(body * 0.5, emit=deep * 0.5 + pale * 0.5, strength=0.45)
        return path

    g.rock, g.mineral_seam, g.dress_tier, g.dress_rarity = rock, mineral_seam, dress_tier, dress_rarity
    return g


def coral_druse(g):
    """The hollow of this stone grows coral pink and aqua points, where the others grow violet quartz."""
    swap = {'#D6CEF2': '#BFF4EC', '#3A3060': '#0F7C8C', '#C8B8F8': '#8FEFE4'}
    points = {'#7A70A8': ('#E8405E', '#FFE3DA'), '#4C4478': ('#0B8593', '#B4F6EC'), '#A498C8': ('#FF8B78', '#FFF6EE'),
              '#5A4C90': ('#16A6AC', '#DCFFF8'), '#8478B0': ('#FF5E72', '#FFF0E8')}
    old_col, old_add = g.col, g.Crystals.add
    g.col = lambda c: old_col(swap.get(c, c))

    def add(self, origin, axis, length, width, deep, pale, **kw):
        old_add(self, origin, axis, length, width, *points.get(deep, (deep, pale)),
                **{**kw, 'glow': kw.get('glow', 0.2) + 0.22})

    g.Crystals.add = add


# ====================================================================== the place on the Journey
def island(args):
    """The lagoon in its ring of sand, made of the parts of art/map_islands.py."""
    import types
    here = os.path.dirname(os.path.abspath(__file__))
    source = open(os.path.join(here, 'map_islands.py'), encoding='utf-8').read().rstrip()
    assert source.endswith('main()')
    mi = types.ModuleType('mi')  # the script draws its places when run: take its parts, not its last line
    mi.__file__ = os.path.join(here, 'map_islands.py')
    exec(compile(source[:-len('main()')], 'map_islands', 'exec'), mi.__dict__)
    rig, soft, disc, ball, bar = mi.rig, mi.soft, mi.disc, mi.ball, mi.bar
    mi.daylight('#DDF0EA', 0.45, 3.1, 0.52)
    sand = soft('sand', ['#F0D59C', '#FAE6B8', '#FFF1CE'], 0.8, 1.2)
    wet = soft('wet', ['#C99C62', '#DDB47A'], 0.6, 1.4)
    stone = soft('stone', ['#D9B48E', '#EACBA6', '#F6DFC0'], 0.65, 1.8)
    water = soft('water', ['#0AA6B4', '#1CCBC8', '#74E8DA'], 0.08, 1.3, 0.6)
    deep = soft('deep', ['#0A88A6', '#0FA2B6'], 0.08, 1.3, 0.6)
    foam = rig.material('foam', '#EAF8F2', rough=0.5)
    leaves = mi.lit('leaves', ['#13854A', '#35B656', '#A2DE50'], 0.5)
    bark = soft('bark', ['#8E5A2A', '#BC8446'], 0.7, 4)
    nut = soft('nut', ['#7A4A1E', '#A06428'], 0.5)
    pink = soft('pink', ['#E8465A', '#F4686C'], 0.35, 2, 0.4)
    rose = soft('rose', ['#FFAE98', '#FFC4B0'], 0.35, 2, 0.4)
    sun = soft('sun', ['#F08A2C', '#FFAA48'], 0.35, 2, 0.4)
    z = mi.BASE_Z
    disc(foam, z, z + 0.03, 1.27, 1.26, 9, bevel=0.01)
    disc(wet, z + 0.01, -0.08, 1.23, 1.22, 9)
    disc(sand, -0.1, 0.0, 1.22, 1.17, 9, bevel=0.045)
    at = (0.06, -0.3)
    disc(foam, -0.01, 0.012, 0.88, 0.87, 4, 0.05, at, 0.74, 0)
    disc(water, 0.0, 0.02, 0.82, 0.82, 4, 0.05, at, 0.74, 0)
    disc(deep, 0.0, 0.026, 0.52, 0.52, 6, 0.06, (0.24, -0.38), 0.62, 0)
    ball(sand, (-0.2, -0.16, 0.0), 0.3, (1.15, 0.8, 0.3), 4)
    mi.palm_tree(bark, leaves, nut, -0.24, -0.14, 1.42, 0.3, 3, 1.15)
    mi.palm_tree(bark, leaves, nut, 0.74, 0.46, 0.92, 0.1, 5, 0.9)
    for i, (x, y, s) in enumerate([(-0.74, 0.62, 0.27), (-0.36, 0.8, 0.22), (0.3, 0.84, 0.25), (0.02, 0.92, 0.17), (1.0, 0.24, 0.15)]):
        mi.stone_at(stone, x, y, s * 0.3, s, 50 + i, (1.1, 0.9, 0.95))

    def coral(m, x, y, h, seed, depth=3, thick=0.1):
        rs = random.Random(seed)

        def go(p, a, ln, r, k):
            q = p + mi.Vector((math.sin(a) * ln, rs.uniform(-0.1, 0.1) * ln, math.cos(a) * ln))
            bar(m if k > 1 else rose, p, q, r, r * 0.86)
            ball(m if k > 1 else rose, q, r * (0.88 if k > 1 else 1.12))
            if k > 1:
                for s in (-1, 1):
                    go(q, a + s * rs.uniform(0.36, 0.56), ln * rs.uniform(0.76, 0.88), r * 0.86, k - 1)

        go(mi.Vector((x, y, -0.02)), 0.0, h * 0.4, h * thick, depth)

    coral(pink, -0.76, 0.24, 0.9, 4, 4, 0.085)
    coral(sun, 0.98, -0.1, 0.5, 8)
    coral(pink, 0.78, -0.76, 0.44, 11)
    coral(sun, -0.72, -0.72, 0.4, 13)
    mi.cluster(rig.gem('teal', '#12CFC8', 0.25), (-0.98, -0.32, -0.01), 0.38, 31, 5)
    out = args[args.index('--out') + 1] if '--out' in args else None
    mi.shoot(TIER, out, '--quick' in args)


if __name__ == '__main__':
    job, rest = sys.argv[1], sys.argv[2:]
    if job == 'rock':
        geodes = setup_rock()
        for kind in rest or geodes.RARITIES + ['half']:
            if kind == 'half':
                coral_druse(geodes)
            geodes.main([f'{TIER}:{kind}'])
    elif job == 'island':
        island(rest)
    elif job == 'scene':  # it stands with the other rooms
        import places_b
        places_b.pl.run({TIER: places_b.lagoon}, rest)
    else:
        import lagoon_more
        lagoon_more.run(job, rest)
