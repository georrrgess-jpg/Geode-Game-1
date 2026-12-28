"""The crystals, the backdrop and the Map island of Coral Lagoon. Run through art/lagoon.py."""
import math
import os
import random
import sys

TAU = math.tau
HERE = os.path.dirname(os.path.abspath(__file__))


# ====================================================================== crystals
def crystal_shapes(k):
    """Hands the six shapes of the lagoon to `k`, the module art/crystals.py, which gives every crystal the same finish."""
    L, V = k.L, k.Vector
    Z = k.BASE_Z

    np = k.np

    def shard(gem, points, cx, cz, turn, size, thick, y, seed, yaw=18, nod=6, bend=0.5, ring=None, bubbles=(), chips=(), tips=()):
        """A piece of a broken bottle that the sea has worn: a thick bent plate with its broken corners still there.
        Its rim is thin and bright, its middle thick and dark, and the light behind it comes through low down."""
        pts = [(x * size, z * size) for x, z in points]
        for q in (0.09, 0.25, 0.25):  # the waves took the points off the corners, no more
            pts = [((1 - f) * a[0] + f * b[0], (1 - f) * a[1] + f * b[1]) for a, b in zip(pts, pts[1:] + pts[:1]) for f in (q, 1 - q)]
        pts = np.array(pts)
        after = np.roll(pts, -1, 0)
        lean = np.array([[math.cos(k.rad(turn)), -math.sin(k.rad(turn))], [math.sin(k.rad(turn)), math.cos(k.rad(turn))]])
        soft = 0.2 * thick

        def inside(p):  # how far a point is from the rim
            d = np.full(len(p), 9.0)
            for a, b in zip(pts, after):
                e = b - a
                q = np.clip(((p - a) @ e) / (e @ e + 1e-9), 0, 1)
                d = np.minimum(d, np.hypot(*(p - a - q[:, None] * e).T))
            return d

        bm = k.bmesh.new()
        bm.faces.new([bm.verts.new((x, 0, z)) for x, z in pts])
        for _ in range(12):
            k.bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
            long_ = [e for e in bm.edges if e.calc_length() > 0.026]
            if not long_:
                break
            k.bmesh.ops.subdivide_edges(bm, edges=long_, cuts=1)
        k.bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
        bm.verts.index_update()
        flat = np.array([(v.co.x, v.co.z) for v in bm.verts])
        tris = [[v.index for v in f.verts] for f in bm.faces]
        rim = [[v.index for v in e.verts] for e in bm.edges if len(e.link_faces) == 1]
        bm.free()
        far = inside(flat)
        rise = np.sqrt(1 - (1 - np.clip(far / soft, 0, 1)) ** 2) * soft
        curve = bend * flat[:, 0] ** 2 / size  # the round of the bottle
        half = thick / 2 - soft
        n = len(flat)
        verts = [(x, c_ - half - r, z) for (x, z), c_, r in zip(flat, curve, rise)] + [(x, c_ + half + r, z) for (x, z), c_, r in zip(flat, curve, rise)]
        faces = tris + [[n + i for i in f] for f in tris] + [[a, b, n + b, n + a] for a, b in rim]

        def frost(p, nrm):
            q = p[:, [0, 2]]
            x, z = (q / size).T
            d = inside(q) / size
            face = k.smooth(0.45, 0.9, -nrm[:, 1])
            body = 0.42 + 0.15 * k.smooth(-0.1, 0.8, x - z * 0.7) + 0.3 * np.exp(-((x - 0.18) ** 2 + (z + 0.5) ** 2) / 0.2) + 0.025 * np.sin(z * 9 + 3 * x + seed) + 0.02 * np.sin(x * 47 + 3 * np.sin(z * 31)) * np.sin(z * 41 + 3 * np.sin(x * 29))
            body += 0.42 * (1 - k.smooth(0.03, 0.13, d)) + 0.12 * (1 - k.smooth(0.1, 0.34, d))  # thinner towards the rim
            body -= 0.1 * np.exp(-((d - 0.19) / 0.05) ** 2)
            sheen = -0.86 * x + 0.5 * z  # one long soft window light down the bend
            body += 0.2 * np.exp(-((sheen - 0.42) / 0.07) ** 2) * k.smooth(0.08, 0.2, d)
            if ring is not None:  # the raised ring that once ran round the bottle
                at = z - ring + 0.22 * x * x
                body += 0.3 * np.exp(-((at - 0.03) / 0.022) ** 2) - 0.2 * np.exp(-((at + 0.035) / 0.026) ** 2)
            for bx, bz, r in bubbles:
                e = np.hypot(x - bx, (z - bz) * 0.8) / r
                body += 0.36 * np.exp(-((e - 1) / 0.3) ** 2) - 0.12 * (e < 0.8)
            for bx, bz, r in chips:  # a small shell-shaped break in the rim
                e = np.hypot(x - bx, z - bz) / r
                body = np.where(e < 1, 0.42 + 0.34 * k.smooth(0.2, 1, e) + 0.1 * np.sin(e * 16), body) + 0.3 * np.exp(-((e - 1) / 0.12) ** 2)
            # the broken side: deep in the thick of it, bright where it turns up to the light
            edge = 0.42 - 0.34 * nrm[:, 0] + 0.42 * nrm[:, 2]
            tone = face * body + (1 - face) * edge
            deepen = k.smooth(0.1, 0.35, d) * face
            return tone - 0.2, deepen

        turn_ = k.Matrix.Rotation(k.rad(nod), 3, 'X') @ k.Matrix.Rotation(k.rad(yaw), 3, 'Z') @ k.Matrix.Rotation(-k.rad(turn), 3, 'Y')
        verts = [turn_ @ V(v) for v in verts]
        back = np.array(turn_)
        obj = k.gem_obj([v[:] for v in verts], faces, gem, loc=(cx, y, cz), seed=seed, bev=0.0, paint=lambda p, m_, t_: 0.5,
                        fine=(0.06, lambda p, m_: frost(p @ back, m_ @ back)))
        for x, z in tips:
            k.TIPS.append(V((cx, y, cz)) + turn_ @ V((x * size, -thick / 2, z * size)))
        return obj

    def sea_glass(c, m, side, deep):
        """Three thick shards of a broken bottle, frosted by the sea, with the light coming through them."""
        s = c['seed']
        skin = dict(clear=0.0, gloss=0.35, rough=0.5, core=1.0)
        # (rim and skin first, then what the glass is in its thick middle)
        aqua = k.Gem('aqua', c['color'], c['color2'], stops=['#04484E', '#0E9A92', '#3CDCC2', '#98F8E0', '#E6FFF6', '#FFFFFF'],
                     stops2=['#034458', '#089098', '#22CEC2', '#78F2DA', '#D8FFF2', '#FFFFFF'], **skin)
        blue = k.Gem('blue', '#2F8FD8', '#C4ECFF', stops=['#0A2A66', '#1C62B4', '#3F9CE8', '#92D0FF', '#E4F6FF', '#FFFFFF'],
                     stops2=['#0A2A6A', '#1A62B4', '#3494E6', '#80CAFF', '#DAF3FF', '#FFFFFF'], **skin)
        amber = k.Gem('warm', '#EFA544', '#FFE9B0', stops=['#6A2604', '#B8560C', '#F0942A', '#FFCB6E', '#FFF2CC', '#FFFFFF'],
                      stops2=['#5A1C02', '#A04408', '#E07C18', '#FFB44C', '#FFE8B4', '#FFFFFF'], **skin)
        k.seat(0.0, -0.08, Z + 0.024, 0.9, 0.52)
        shard(blue, [(-0.5, -0.9), (0.52, -0.9), (0.6, 0.2), (0.22, 0.86), (-0.42, 0.6)], 0.52, 0.02, 16, 1.0, 0.34, 0.3, s + 1, yaw=-20, nod=12,
              bubbles=((0.16, 0.3, 0.034),), tips=((0.2, 0.78),))
        shard(aqua, [(-0.6, -0.9), (-0.72, 0.1), (-0.52, 0.98), (-0.02, 1.24), (0.4, 0.52), (0.62, -0.1), (0.52, -0.9)], -0.4, 0.18, -5, 1.06, 0.42, 0.0, s,
              yaw=-24, nod=13, ring=-0.36, bubbles=((0.1, 0.52, 0.042), (0.04, 0.68, 0.026), (0.19, 0.36, 0.024)), chips=((0.55, 0.2, 0.13),),
              tips=((-0.04, 1.14), (-0.5, 0.86)))
        shard(amber, [(-0.7, -0.5), (0.72, -0.5), (0.36, 0.42), (-0.22, 0.6)], 0.5, -0.46, 4, 0.6, 0.27, -0.5, s + 2, yaw=-18, nod=8)

    def shell(c, m, side, deep):
        """A fan shell: ribs opening from the hinge, banded across."""
        s = c['seed']
        warm = k.Gem('rib', '#EE9474', '#FFE4D2')
        light = k.Gem('rib2', '#FBD8C2', '#FFF6EC')
        n, hinge = 9, -0.52
        for i in range(n):
            t = i / (n - 1) * 2 - 1
            ln = 1.66 - 0.3 * t * t
            half = [(0.03, 0.0), (0.09, 0.3), (0.16, 0.62), (0.215, 0.84), (0.2, 0.94), (0.1, 1.0)]  # a rib, round at its rim
            rib = [(x, z * ln) for x, z in half] + [(-x, z * ln) for x, z in reversed(half)]
            ridge = k.spun([(0.0, ln * q) for q in (0.2, 0.55, 0.88)], t * 0.08, hinge, t * 72)
            k.ridge_blade(warm if i % 2 else light, k.spun(rib, t * 0.08, hinge, t * 72), ridge, 0.16, y=-0.04 - 0.14 * (1 - t * t) - 0.05 * (i % 2),
                          seed=s + i, bev=0.012, tips=(5,) if i in (1, 4, 7) else ())
        for d in (-1, 1):
            k.brilliant(warm, [(d * 0.06, hinge - 0.02), (d * 0.62, hinge + 0.02), (d * 0.5, hinge + 0.3), (d * 0.1, hinge + 0.24)], 0.12,
                        y=-0.2, seed=s + 20)

    def coral(c, m, side, deep):
        """A tree of coral: forked arms ending in blunt lit tips."""
        rnd = random.Random(4)

        def arm(x, z, lean, ln, w, level, y):
            nx, nz = x + math.sin(k.rad(lean)) * ln, z + math.cos(k.rad(lean)) * ln
            g = (m, m, side)[min(2, level)]
            k.crystal(g, x, z, ln * 1.22, w, lean=lean, y=y, seed=int(rnd.random() * 999), tip=w * 0.9, glint=level >= 2)
            if level >= 2:
                return
            for d in (-1, 1):
                arm(nx, nz, lean + d * rnd.uniform(24, 36) - lean * 0.08, ln * rnd.uniform(0.76, 0.86), w * 0.78, level + 1,
                    y - 0.05 + 0.05 * d)

        arm(0.0, Z - 0.16, 0, 0.78, 0.2, 0, 0.0)
        arm(-0.26, Z - 0.16, -46, 0.66, 0.16, 1, 0.08)
        arm(0.26, Z - 0.16, 46, 0.64, 0.16, 1, 0.08)

    def aquamarine(c, m, side, deep):
        """Three step-cut hexagons like a piece of honeycomb."""
        s = c['seed']
        k.seat(0.0, -0.08, -0.62, 0.8, 0.46)
        for i, (x, z, r, g, y) in enumerate([(-0.7, -0.24, 0.5, deep, -0.1), (0.72, -0.27, 0.46, side, -0.14), (0.02, 0.16, 0.84, m, -0.08)]):
            k.brilliant(g, L.ngon(6, r, k.rad(90), x, z), 0.26 * r / 0.6, y=y, seed=s + i, table=0.56, bev=0.014, glint=(0, 1) if i == 2 else (0,))
            k.brilliant(m if i != 2 else side, L.ngon(6, r * 0.42, k.rad(90), x, z), 0.08, y=y - 0.27 * r / 0.6, seed=s + i + 9, table=0.6, bev=0.008)

    def pearl_ball(at, r, name='pearl'):
        pearl = L.mottled(name, '#F2B9C6', '#A9D6EE', scale=1.7, rough=0.1, metal=0.45, relief=0.015)
        ramp = pearl.node_tree.nodes['Color Ramp'].color_ramp.elements
        ramp[0].position, ramp[1].position = 0.32, 0.7
        ramp.new(0.5).color = k.rig.linear('#F3DCCB')
        p = pearl.node_tree.nodes['Principled BSDF']
        p.inputs['Coat Weight'].default_value = 1.0
        p.inputs['Emission Color'].default_value = k.rig.linear('#F2D8C8')
        p.inputs['Emission Strength'].default_value = 0.05
        o = L.ball(at, r, pearl)
        if o is not None:
            o['gem'] = 1

    def moon(c, m, side, deep):
        """A great pearl resting in a crescent of blue stone."""
        s = c['seed']
        blue = k.Gem('crescent', '#4FA8F2', '#D8F4FF', core=0.3)
        n = 13
        outer, inner, ridge = [], [], []
        for i in range(n):
            a = k.rad(118 + i / (n - 1) * 268)
            t = math.sin(i / (n - 1) * math.pi) ** 0.75
            outer.append((math.cos(a) * 1.14, 0.44 + math.sin(a) * 1.12))
            q = 1.1 - 0.48 * t
            inner.append((math.cos(a) * q + 0.07 * t, 0.44 + math.sin(a) * q + 0.1 * t))
            ridge.append((math.cos(a) * (1.12 - 0.2 * t), 0.44 + math.sin(a) * (1.11 - 0.2 * t)))
        k.ridge_blade(blue, outer + inner[::-1], ridge, 0.2, y=0.06, seed=s, tips=(0, n - 1))
        pearl_ball((0.05, -0.12, 0.56), 0.62)
        k.TIPS.append(V((-0.18, -0.7, 0.78)))
        gold = L.gold('#FFC22E', 0.16, 0.12)
        for d in (-1, 1):
            L.tube([(d * 0.3, -0.2, -0.68), (d * 0.42, -0.42, -0.4), (d * 0.36, -0.56, -0.12)], 0.05, gold, taper=[1.2, 0.9, 0.4])

    def queen(c, m, side, deep):
        """A crown of breaking waves, each curl holding a pearl."""
        s = c['seed']
        gold = L.gold('#FFC22E', 0.16, 0.12)
        z = -0.24

        def wave(x, size, d, g, y, seed):
            # the blade of a wave: swelling back, hooked crest
            back = [(-0.3, 0), (-0.36, 0.4), (-0.3, 0.8), (-0.1, 1.14), (0.2, 1.3), (0.46, 1.22)]
            front = [(0.5, 1.02), (0.3, 1.06), (0.16, 0.9), (0.14, 0.6), (0.22, 0.28), (0.32, 0)]
            ridge = [(-0.04, 0.1), (-0.1, 0.5), (0.0, 0.86), (0.24, 1.14)]
            f = lambda pts: [(x + px * d * size, z + pz * size) for px, pz in pts]  # noqa: E731
            k.ridge_blade(g, f(back + front), f(ridge), 0.16 * size, y=y, seed=seed, tips=(4,))

        teal = k.Gem('tide', '#0FB8AC', '#A8FFF0', core=0.36)
        blue = k.Gem('tide2', '#1488D8', '#A8F0FF', core=0.3)
        wave(-0.62, 0.84, -1, blue, 0.1, s + 1)
        wave(0.62, 0.84, 1, blue, 0.1, s + 2)
        wave(-0.28, 1.12, -1, teal, 0.02, s + 3)
        wave(0.28, 1.12, 1, teal, 0.02, s + 4)
        k.brilliant(k.Gem('heart', '#FF5E72', '#FFD8D0'), [(x, zz + 0.44) for x, zz in [(0, 1.12), (0.2, 0.66), (0.27, 0.1), (0.18, -0.55), (-0.18, -0.55), (-0.27, 0.1), (-0.2, 0.66)]],
                    0.2, y=-0.24, seed=s, table=0.5, glint=(0,))
        pearl_ball((0, -0.16, 1.66), 0.17, 'crownpearl')
        for x, zz, q in ((-0.46, 1.34, 0.12), (0.46, 1.34, 0.12), (-0.8, 0.95, 0.1), (0.8, 0.95, 0.1)):
            pearl_ball((x, -0.06, zz), q, 'pearlet')
        k.TIPS.append(V((0, -0.3, 1.72)))
        k.coronet(c, s, [])
        zz = Z + 0.18
        k.brilliant(k.Gem('coraljewel', '#FF5F6E', '#FFE0D8', lift=0.05), L.ngon(8, 0.18, k.rad(90), 0, zz), 0.1, y=-0.5, seed=s + 8, bev=0.006)
        for x in (-0.44, 0.44):
            pearl_ball((x, -0.46, zz), 0.11, 'pearlset')

    k.VARIANTS.update({'sea-glass': sea_glass, 'shell-agate': shell, 'coral-branch': coral, 'lagoon-aquamarine': aquamarine,
                       'pearl-moon': moon, 'tide-queen': queen})


def crystals(wanted):
    import crystals as k
    ids = ['sea-glass', 'shell-agate', 'coral-branch', 'lagoon-aquamarine', 'pearl-moon', 'tide-queen']
    preview = None
    if '--preview' in wanted:
        i = wanted.index('--preview')
        preview = wanted[i + 1]
        wanted = wanted[:i] + wanted[i + 2:]
    k.main(wanted or ids, preview=preview)


# ====================================================================== the backdrop
def scene(args):
    import places_lib as pl
    import places_a as pa
    from mathutils import Vector

    def coral_tree(m, tip, pos, h, seed, spread=0.6, depth=4, thick=0.085):
        rnd = random.Random(seed)

        def go(p, a, ln, r, k):
            q = p + Vector((math.sin(a) * ln, rnd.uniform(-0.05, 0.05) * ln, math.cos(a) * ln))
            pl.rod(m if k > 1 else tip, p, q, r, r * 0.82, 10)
            pl.ball(m if k > 1 else tip, q, r * (0.84 if k > 1 else 1.0), sub=2)
            if k > 1:
                for d in (-1, 1):
                    go(q, a + d * spread * rnd.uniform(0.5, 0.95), ln * rnd.uniform(0.72, 0.88), r * 0.8, k - 1)

        go(Vector(pos), 0.0, h * 0.32, h * thick, depth)

    def shell(m, pos, r, turn=0.0):
        """A little fan shell lying open to the viewer."""
        with pl.group(pos, turn):
            for i in range(7):
                a = (i / 6 - 0.5) * 2.1
                pl.ball(m, (math.sin(a) * r * 0.55, 0, math.cos(a) * r * 0.55 + r * 0.1), r * 0.5, (0.34 + 0.1 * abs(a), 0.4, 1.0), 3)
            pl.ball(m, (0, -0.02, r * 0.05), r * 0.2, (1.5, 0.7, 0.8), 3)

    def star(m, pos, r, tilt=0.5):
        for i in range(5):
            a = TAU * i / 5 + 0.3
            d = Vector((math.cos(a), math.sin(a) * 0.4, math.sin(a) * tilt)) * r
            pl.rod(m, pos, Vector(pos) + d, r * 0.27, r * 0.1, 10)
            pl.ball(m, Vector(pos) + d, r * 0.11, sub=2)

    def build():
        pl.reset(ambient=0.72, key=3.3, key_color=(1.0, 0.96, 0.86))
        pale = pl.mat('pale', ['#CDB79C', '#F0DEC2', '#FFF6E4'], 1.6, 0.6, 0.25, coat=0.15)
        far = pl.mat('far', ['#6FAFB4', '#93C8C4', '#B9DED2'], 1.0, 0.8, 0.12)
        deep = [pl.mat('deep', [c, d], 1.0, 0.6, 0.15) for c, d in (('#1C5A66', '#2A7079'), ('#235F6C', '#327A83'), ('#184F5C', '#266873'))]
        sand = pl.mat('sand', ['#EFC98A', '#FBDFA8', '#FFF0CC'], 1.3, 0.7, 0.18, stretch=(0.6, 1.8, 1))
        sea = pl.mat('sea', ['#0A6F80', '#118F98', '#2FB9B2'], 1.0, 0.1, 0.28, coat=0.6, stretch=(0.35, 1.5, 1))
        shoal = pl.mat('shoal', ['#12B4B4', '#3DDACB', '#9CF7E4'], 2.0, 0.12, 0.2, coat=0.6, stretch=(0.4, 1.6, 1), emit=0.08)
        foam = pl.mat('foam', ['#E9FFF8', '#FFFFFF'], 2.0, 0.6, 0.05, emit=0.2)
        leaf = pl.mat('leaf', ['#138A4C', '#3DBC58', '#A8E85A'], 2.0, 0.35, 0.05, coat=0.4)
        bark = pl.mat('bark', ['#9C6236', '#CC9458'], 3, 0.6, 0.2, coat=0.1)
        rope = pl.plain('#E2B878', 0.7)
        plank = pl.mat('plank', ['#A85A2C', '#D98A4A'], 3.0, 0.45, 0.15, coat=0.35)
        pink = pl.mat('pink', ['#E8364E', '#FF6A68'], 3.0, 0.3, 0.08, coat=0.5)
        rose = pl.mat('rose', ['#FF9C86', '#FFD0BC'], 3.0, 0.3, 0.05, coat=0.5)
        sun = pl.mat('sunc', ['#F08A2C', '#FFC05A'], 3.0, 0.3, 0.08, coat=0.5)
        gold_tip = pl.mat('goldtip', ['#FFD98A', '#FFF0C8'], 3.0, 0.3, 0.05, coat=0.5)
        nut = pl.mat('nut', ['#8A4A1E', '#C97C32'], 4, 0.35, 0.1, coat=0.5)

        pl.sky('#1674BE', '#63C6E4', '#D6F6EE', [(60, 330, 200, '#C8F4F4')], high='#2F9AD4')
        pl.awning('#FFFDF6', '#FF7A72')
        puff = pl.mat('puff', ['#F4FBFF', '#FFFFFF'], 0.7, 0.9, 0.0, emit=0.35)
        pa.cloud(puff, 318, 196, 30, 0.42, 3)
        pa.cloud(puff, 716, 268, 30, 0.3, 8)
        pl.ground(None, 3.55, 14.0, material=sea, lump=0.02)

        # the ring of pale rock, open in the middle where one dark stack stands calm behind the geode
        rnd = random.Random(5)
        for px, top, r, y, i in [(396, 214, 1.25, 11.0, 0), (290, 262, 1.0, 10.2, 1), (500, 250, 1.05, 10.4, 2), (232, 372, 0.7, 9.4, 0),
                                 (562, 352, 0.72, 9.6, 1), (398, 370, 1.4, 9.0, 2)]:
            foot = pl.at(px, 505, y)
            peak = pl.at(px, top, y)
            h = (peak.z - foot.z)
            pl.rock(deep[i], (foot.x, y, foot.z + h * 0.36), 1.0, 30 + px, (r, r * 0.8, h * 0.72), 0.22, 11)
        for px, top, r, y in [(-10, 372, 1.0, 8.6), (76, 424, 0.8, 8.0), (612, 420, 0.75, 8.0), (690, 366, 0.95, 8.4), (786, 330, 1.05, 8.6)]:
            foot, peak = pl.at(px, 505, y), pl.at(px, top, y)
            h = peak.z - foot.z
            pl.rock(pale, (foot.x, y, foot.z + h * 0.3), 1.0, 70 + px, (r, r * 0.8, h * 0.76), 0.24, 11)
            pl.leafy(leaf, (foot.x + rnd.uniform(-0.2, 0.2), y - 0.1, foot.z + h * 0.98), 0.3, px, (1.5, 1, 0.62))
        pl.haze('#A6E0DC', 7.6, 400, 540, 0.34)

        # shallows and lines of foam, clear water first, sand on the near shore
        def disc(material, px, py, y, rx, ry, dz=0.0, seed=0):
            c = pl.on_floor(px, y)
            o = pl.cyl(material, (0, 0, 0), 1.0, 1.0, 0.05, 72, 0.0)
            for v in o.data.vertices:
                a = math.atan2(v.co.y, v.co.x)
                w = 1 + 0.08 * math.sin(a * 3 + seed) + 0.05 * math.sin(a * 7 + seed * 2)
                v.co.x *= rx * w
                v.co.y *= ry * w
                v.co.z += dz
            o.location = c
            o.rotation_euler = (math.atan((pl.floor(y + 0.5) - pl.floor(y - 0.5))), 0, 0)
            return o

        disc(foam, 160, 0, 3.4, 1.72, 1.5, 0.03, 1)
        disc(shoal, 160, 0, 3.4, 1.66, 1.43, 0.05, 1)
        disc(foam, 720, 0, 3.0, 1.25, 1.1, 0.03, 4)
        disc(shoal, 720, 0, 3.0, 1.2, 1.04, 0.05, 4)

        # the islet with its leaning palm and the rope swing: the landmark
        c = pl.on_floor(142, 3.5)
        pl.ball(sand, c + Vector((0, 0, -0.1)), 1.0, (1.12, 0.8, 0.42), 4)
        for dx, r, s in ((-0.86, 0.3, 1), (0.92, 0.26, 2), (-0.55, 0.2, 5)):
            pl.rock(pale, c + Vector((dx, -0.42, 0.06)), r, 90 + s, (1.2, 1, 0.8), 0.14)
        root = pl.at(98, 452, 3.5)
        crown = pl.at(196, 262, 3.5)
        n = 16
        path = []
        for i in range(n + 1):  # the trunk bows out over the water, then lifts
            t = i / n
            path.append(root + Vector(((crown.x - root.x) * (t ** 1.25), 0, (crown.z - root.z) * (1 - (1 - t) ** 1.45))))
        for i in range(n):
            r = 0.155 - 0.075 * i / n
            pl.rod(bark, path[i], path[i + 1] + (path[i + 1] - path[i]) * 0.08, r * 0.92, r * 1.08, 16, 0.01)
        top = path[-1]
        fr = random.Random(11)
        for i in range(11):
            a = i / 11 * TAU + fr.uniform(-0.12, 0.12)
            reach = fr.uniform(0.98, 1.2)
            d = Vector((math.cos(a), math.sin(a) * 0.7, 0))
            pts = [top, top + d * reach * 0.38 + Vector((0, 0, 0.27)), top + d * reach * 0.78 + Vector((0, 0, 0.08)), top + d * reach + Vector((0, 0, -0.42))]
            o = pl.ribbon(leaf, pts, [0.05, 0.19, 0.17, 0.006])
            for j, v in enumerate(o.data.vertices):
                v.co.z -= 0.09 * (abs(j % 5 - 2) / 2) ** 1.4
            o.modifiers.new('thick', 'SOLIDIFY').thickness = 0.03
        for i in range(3):
            a = -math.pi / 2 + (i - 1) * 0.8
            pl.ball(nut, top + Vector((math.cos(a) * 0.14, math.sin(a) * 0.14, -0.1)), 0.105)
        hang = path[12]
        seat = pl.at(178, 408, 3.2)
        for d in (-1, 1):
            pl.rod(rope, hang + Vector((d * 0.03, -0.1, -0.02)), seat + Vector((d * 0.17, 0, 0)), 0.02, None, 8)
        pl.box(plank, seat, (0.46, 0.2, 0.06), 0.06, 0.02)
        for d in (-1, 1):
            pl.ball(rope, seat + Vector((d * 0.17, 0, 0.04)), 0.036, sub=2)
        coral_tree(pink, rose, pl.at(40, 478, 2.9), 0.72, 2)
        coral_tree(sun, gold_tip, pl.at(196, 506, 2.7), 0.44, 6, depth=3, thick=0.11)
        pl.halo(172, 300, 110, '#FFF2B8', 4.6, 0.22)

        # right: a coral garden rising from its own shoal
        for px, py, r, s in ((742, 486, 0.52, 3), (668, 508, 0.3, 4)):
            pl.rock(pale, pl.at(px, py, 3.0), r, 110 + s, (1.3, 1, 0.8), 0.16)
        coral_tree(pink, rose, pl.at(742, 468, 2.8), 1.15, 9)
        coral_tree(sun, gold_tip, pl.at(676, 498, 2.6), 0.62, 12, depth=3, thick=0.1)

        # the near shore
        pl.ridge(foam, -2.9, [(-60, 562), (90, 586), (200, 668), (390, 716), (580, 668), (690, 586), (840, 564)], 0.8, 0.05, 3)
        pl.ridge(sand, -3.1, [(-60, 572), (90, 597), (200, 680), (390, 729), (580, 680), (690, 597), (840, 574)], 0.8, 0.05, 3)
        for i in range(12):
            px = rnd.choice([rnd.uniform(0, 220), rnd.uniform(570, 780)])
            pl.rock([pale, pl.plain('#FFB4A0', 0.4)][i % 3 == 0], pl.at(px, rnd.uniform(640, 780), -3.9), rnd.uniform(0.05, 0.1), 20 + i, (1.2, 1, 0.6), 0.1)
        star(sun, pl.at(668, 650, -3.95), 0.17)

        with pl.front():
            teal = pl.gem('#16C8C4', 0.4)
            stone = pl.mat('fstone', ['#C9B497', '#EFDDC0', '#FFF6E2'], 2.4, 0.45, 0.2, coat=0.3)
            wet = pl.mat('wet', ['#0E6E7A', '#1FA0A0', '#5CD6C8'], 2.0, 0.18, 0.2, coat=0.7)
            pl.rock(wet, pl.at(14, 690, -0.6), 0.52, 3, (1, 1, 0.95), 0.14)
            pl.rock(stone, pl.at(78, 708, -1.0), 0.26, 4, (1.2, 1, 0.8), 0.14)
            coral_tree(pink, rose, pl.at(36, 694, -1.1), 1.12, 21, thick=0.1)
            pl.cluster(teal, pl.at(108, 716, -1.3), 0.5, 50, 5, 0.22)
            pl.rock(wet, pl.at(768, 694, -0.6), 0.46, 7, (1, 1, 0.95), 0.14)
            coral_tree(sun, gold_tip, pl.at(744, 692, -1.1), 0.86, 27, thick=0.105)
            shell(rose, pl.at(688, 704, -1.4), 0.26)
            star(pink, pl.at(660, 712, -1.6), 0.13)
    pl.run({9: build}, args)


# ====================================================================== the Map island
def island(args):
    import types
    source = open(os.path.join(HERE, 'map_islands.py'), encoding='utf-8').read().rstrip()
    assert source.endswith('main()')
    mi = types.ModuleType('mi')  # the script draws all eight when imported: take its parts, not its last line
    mi.__file__ = os.path.join(HERE, 'map_islands.py')
    exec(compile(source[:-len('main()')], 'map_islands', 'exec'), mi.__dict__)
    rig, bpy, Vector = mi.rig, mi.bpy, mi.Vector
    rig.reset(view=2.9, tilt=27)
    bpy.context.scene.view_settings.exposure = -0.12
    bpy.context.scene.camera.location.z += 0.05
    sand = mi.mat('sand', ['#E8C98E', '#FBE3B0', '#FFF6DA'], 3.0, 0.8, 0.3)
    side = mi.mat('side', ['#C99A76', '#EFCBA2', '#FFEBCB'], 4.0, 0.7, 0.6)
    under = mi.mat('under', ['#0B5668', '#1B8790', '#58CABC'], 3.0, 0.4, 0.7, coat=0.3)
    water = mi.mat('water', ['#0798A8', '#18CCC6', '#A6FBE8'], 2.2, 0.06, 0.15, coat=0.7)
    foam = mi.mat('foam', ['#F0FFFA', '#FFFFFF'], 6, 0.6, 0.2)
    leaves = mi.mat('leaves', ['#0F9A52', '#3CCB57', '#B7EE52'], 7, 0.5, 0.4)
    bark = mi.mat('bark', ['#8A5A2B', '#C08A48'], 10, 0.8, 0.6)
    pink = mi.mat('pink', ['#E02C48', '#FF6E6A'], 5, 0.3, 0.2, coat=0.4)
    rose = mi.mat('rose', ['#FF9C86', '#FFD6C4'], 5, 0.3, 0.1, coat=0.4)
    sun = mi.mat('sun', ['#F08426', '#FFC25C'], 5, 0.3, 0.2, coat=0.4)
    plank = mi.mat('plank', ['#8E4A22', '#D08044'], 8, 0.6, 0.4)
    mi.island(sand, side, under, 9)
    mi.cyl(foam, (0.06, -0.2, 0.03), 0.9, 0.9, 0.02, 64)
    mi.cyl(water, (0.06, -0.2, 0.045), 0.86, 0.86, 0.02, 64)
    for o in bpy.data.objects:  # the lagoon is an oval with a wandering shore
        if o.name.startswith('cyl') or (o.type == 'MESH' and len(o.data.materials) and o.data.materials[0].name.startswith(('foam', 'water'))):
            for v in o.data.vertices:
                a = math.atan2(v.co.y + 0.2, v.co.x - 0.06)
                w = 1 + 0.07 * math.sin(a * 3 + 1) + 0.05 * math.sin(a * 5)
                v.co.x = 0.06 + (v.co.x - 0.06) * w
                v.co.y = -0.2 + (v.co.y + 0.2) * w * 0.74

    def tree(m, tip, pos, h, seed, depth=4, thick=0.09):
        rnd = random.Random(seed)

        def rod(m_, p, q, r):
            d = q - p
            o = mi.cyl(m_, (0, 0, 0), r, r * 0.84, d.length, 10, 0.0)
            o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
            o.location = p

        def go(p, a, ln, r, k):
            q = p + Vector((math.sin(a) * ln, rnd.uniform(-0.1, 0.1) * ln, math.cos(a) * ln))
            rod(m if k > 1 else tip, p, q, r)
            mi.ball(m if k > 1 else tip, q, r * (0.86 if k > 1 else 1.02))
            if k > 1:
                for d in (-1, 1):
                    go(q, a + d * rnd.uniform(0.3, 0.58), ln * rnd.uniform(0.72, 0.88), r * 0.82, k - 1)

        go(Vector(pos), 0.0, h * 0.34, h * thick, depth)

    def palm(x, y, h, lean, seed):
        n = 11
        for i in range(n):
            t = i / n
            mi.cyl(bark, (x + lean * t ** 1.4, y, 0.02 + h * t * 0.97), 0.062 - t * 0.024, 0.054 - t * 0.02, h / 10, 12)
        top = Vector((x + lean, y, 0.02 + h))
        rnd = random.Random(seed)
        for i in range(9):
            a = i / 9 * TAU + rnd.uniform(-0.2, 0.2)
            ex, ey = math.cos(a), math.sin(a)
            mi.ribbon(leaves, [top, top + Vector((ex * 0.18, ey * 0.18, 0.1)), top + Vector((ex * 0.44, ey * 0.44, -0.13))], [0.04, 0.1, 0.006])
        for d in (-1, 0, 1):
            mi.ball(plank, (top.x + d * 0.05, top.y - 0.05, top.z - 0.03), 0.045)

    mi.ball(sand, (-0.12, -0.02, 0.03), 0.3, (1.15, 0.8, 0.36))
    palm(-0.18, 0.02, 0.98, 0.34, 3)
    palm(0.62, 0.62, 0.62, -0.16, 5)
    for i, (x, y, s) in enumerate([(-0.78, 0.48, 0.24), (-0.46, 0.76, 0.2), (0.34, 0.8, 0.22), (0.94, 0.3, 0.17), (-1.0, 0.1, 0.15), (0.0, 0.9, 0.16)]):
        mi.rock(side, (x, y, s * 0.35), s, 50 + i, (1.1, 0.9, 1.0))
    tree(pink, rose, (-0.74, 0.22, 0.02), 0.86, 4)
    tree(sun, rose, (0.92, -0.02, 0.02), 0.58, 8)
    tree(pink, rose, (0.7, -0.74, 0.0), 0.44, 11, 3, 0.12)
    tree(sun, rose, (-0.66, -0.68, 0.0), 0.36, 13, 3, 0.12)
    mi.cluster(rig.gem('teal', '#12CFC8', 0.4), (-0.92, -0.3, 0.01), 0.34, 31, 5)
    rnd = random.Random(8)
    for i, (x, y) in enumerate(mi.scatter(rnd, 12, 1.02, [(0.06, -0.2, 0.84), (-0.74, 0.3, 0.3)])):
        mi.rock(side, (x, y, 0.03), rnd.uniform(0.03, 0.06), 80 + i)
    out = args[args.index('--out') + 1] if '--out' in args else None
    if out:
        rig.ASSETS = out
    path = rig.render('map/9', 384, outline=1.2, quality=82, samples=20 if out else 48)
    print('wrote', path, os.path.getsize(path))


JOBS = {'crystals': crystals, 'scene': scene, 'island': island}


def run(job, args):
    if job not in JOBS:
        sys.exit(f'unknown job {job}')
    JOBS[job](args)
