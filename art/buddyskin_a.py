"""Buddy skins, first five: whole new figures on the rigs of pip, sprite, golem and sprocket (art/buddies2.py).

    python art/buddyskin_a.py look <id>            the whole figure and how it reads at 60 px, quick (LOOK=2.2 px a unit)
    python art/buddyskin_a.py parts <id> [part ...|rest] | still <id> | effects [id] | scene <id> [name ...] | boxes

Feet, size, tip and grip are the buddy's own; everything one sees is new. Pictures of the unlock scenes are named
<id>_x<name>, so that a skin is one group of files.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import buddies2 as B  # noqa: E402
import buddies_run as R  # noqa: E402
import hammers_lib as L  # noqa: E402
import rig  # noqa: E402
import skins_lib as K  # noqa: E402
from mathutils import Vector  # noqa: E402
from PIL import Image, ImageChops, ImageDraw, ImageFilter  # noqa: E402
from buddies2 import Face, brass, enamel, glow, hewn, hide, leaf, limb, mitt, soft, star_points  # noqa: E402
from hammers_lib import (U, ball, box, crystal, cyl, extrude, gear, lathe, rivet, set_gem, smooth_lathe,  # noqa: E402
                         torus, tube, worked)


old_start = B.start


def start(turn):
    f = old_start(turn)
    s = bpy.context.scene
    s.render.threads = 4
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.04
    s.render.use_persistent_data = True
    s.cycles.transmission_bounces = 8
    return f


B.start = start


# ---------------------------------------------------------------- materials
def gold(rough=0.17, dirt=0.75, relief=None, strength=0.12):
    """Deeper than the brass of the workshop, with a dark patina in the grooves."""
    return worked('#7E4406', '#F0A41E', '#FFCB4A', '#FFF6CC', metal=1, rough=rough, coat=0.5, wear=0.9, dirt=dirt,
                  relief=relief, strength=strength, soot='#3A1402')


def polish():
    return worked('#A8650C', '#FFD468', '#FFE89C', '#FFFFFF', metal=1, rough=0.09, coat=0.6, wear=0.6, dirt=0.3, soot='#4A1E04')


def cut_gem(color, deep, light, glow_=0.35, ior=1.75, rough=0.0):
    """Glass with its colour in the depth: bright where thin, dark in the heart, light from within."""
    m = rig.material('cut', light, rough=rough, transmission=0.86, ior=ior, coat=0.6, emit=color, emit_strength=glow_)
    n, l = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']
    lw = n.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.42
    r = L._ramp(n, l, lw.outputs['Facing'], (0.0, deep), (1.0, light), (0.4, color))
    l.new(r, p.inputs['Emission Color'])
    vol = n.new('ShaderNodeVolumeAbsorption')
    vol.inputs['Color'].default_value = rig.linear(color)
    vol.inputs['Density'].default_value = 1.6
    l.new(vol.outputs[0], n['Material Output'].inputs['Volume'])
    return m


def L_mix(a, b, k):
    x, y = ([int(c[i:i + 2], 16) for i in (1, 3, 5)] for c in (a, b))
    return '#' + ''.join(f'{round(p + (q - p) * k):02X}' for p, q in zip(x, y))


def tones(color, deep, light, glow_=0.3, **kw):
    """Three glasses for one stone: neighbouring facets never have the same value."""
    return [cut_gem(color, deep, light, glow_, **kw), cut_gem(L_mix(color, deep, 0.7), deep, color, glow_ * 0.5, **kw),
            cut_gem(L_mix(color, light, 0.6), color, '#FFFFFF', glow_ * 1.5, **kw)]


def faceted(obj, mats, skip=()):
    obj.data.materials.clear()
    for m in mats:
        obj.data.materials.append(m)
    for i, p in enumerate(obj.data.polygons):
        p.material_index = 0 if i in skip else (i * 5 + i // 3 + i // 7) % len(mats)
    return obj


def stone(rx, rz, mats, bezel, at, rot=(0, 0, 0), sides=8, claws=4, rim=1.0):
    """A cut stone set in metal."""
    g = L.group([torus(rx + 0.8 * rim, 1.3 * rim, bezel, rot=(90, 0, 0), scale=(1, (rz + 0.8) / (rx + 0.8), 1)),
                 faceted(L.jewel(rx, rz, mats[0], at=(0, -0.7, 0), sides=sides), mats, (0,))])
    for i in range(claws):
        a = math.tau * (i + 0.5) / claws
        ball(1.05 * rim, bezel, at=((rx + 0.4) * math.cos(a), -1.7 * rim, (rz + 0.4) * math.sin(a)), detail=3).parent = g
    return L.place(g, at, rot)


def guilloche(deep, mid, light, lines=110, spokes=False, centre=(0, 0, 0), rough=0.1, metal=0.55):
    """Clear enamel over a turned pattern: fine waves of light that run round the piece."""
    m = rig.material('guilloche', mid, metal=metal, rough=rough, coat=1.0)
    n, l, p = L._nodes(m)
    wave = n.new('ShaderNodeTexWave')
    wave.wave_type = 'RINGS'
    wave.rings_direction = 'SPHERICAL' if not spokes else 'Z'
    wave.inputs['Scale'].default_value = lines / 10
    wave.inputs['Distortion'].default_value = 1.6
    wave.inputs['Detail'].default_value = 0
    wave.inputs['Detail Scale'].default_value = 2.4
    coord = n.new('ShaderNodeTexCoord')
    mp = n.new('ShaderNodeMapping')
    mp.inputs['Location'].default_value = tuple(-c * U for c in centre)
    l.new(coord.outputs['Object'], mp.inputs['Vector'])
    l.new(mp.outputs['Vector'], wave.inputs['Vector'])
    base = L._ramp(n, l, wave.outputs['Fac'], (0.05, deep), (1.0, L_mix(mid, light, 0.35)), (0.45, mid))
    lw = n.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.3
    l.new(L._mix(n, l, base, light, lw.outputs['Facing']), p.inputs['Base Color'])
    b = n.new('ShaderNodeBump')
    b.inputs['Strength'].default_value = 0.35
    b.inputs['Distance'].default_value = 0.02
    l.new(wave.outputs['Fac'], b.inputs['Height'])
    l.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def velvet(dark, main, light):
    m = worked(dark, main, light, light, rough=0.75, coat=0, relief='fine', strength=0.25, wear=0.35, dirt=0.75)
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Sheen Weight'].default_value = 0.7
    p.inputs['Sheen Tint'].default_value = rig.linear(light)
    p.inputs['Sheen Roughness'].default_value = 0.35
    return m


def pearl(main='#FFF6E6', cool='#CFE4FF', warm='#FFD9DC', emit=0.08):
    m = K.noisy(rig.material('pearl', main, rough=0.16, coat=1.0, emit=main, emit_strength=emit),
                [(0.3, warm), (0.46, main), (0.6, '#FFFFFF'), (0.75, cool)], scale=1.5, detail=3, distort=1.2)
    return m


def flat_gear(r, teeth, depth, mat, at, rot=(0, 0, 0), hole=0.42, spokes=0, bevel=0.35):
    """A gear one can look through."""
    outer, inner = [], []
    for i in range(teeth):
        a = math.tau * i / teeth
        for f, k in ((0.0, 0.8), (0.2, 1.0), (0.45, 1.0), (0.65, 0.8)):
            b = a + f * math.tau / teeth
            outer.append((r * k * math.cos(b), r * k * math.sin(b)))
            inner.append((r * hole * math.cos(b), r * hole * math.sin(b)))
    parts = [K.ring_plate(outer, inner, depth, mat, bevel=bevel)]
    for i in range(spokes):
        a = math.tau * i / spokes
        parts.append(tube([(0, 0, 0), (r * hole * 1.1 * math.cos(a), 0, r * hole * 1.1 * math.sin(a))], r * 0.07, mat))
    if spokes:
        parts.append(ball(r * 0.16, mat, at=(0, -depth * 0.3, 0), detail=3))
    return L.group(parts, at=at, rot=rot)


def heart_points(r, n=40):
    out = []
    for i in range(n):
        t = math.tau * i / n
        out.append((r * 16 * math.sin(t) ** 3 / 16, r * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16))
    return out


def cut_heart(r, mat, at, height=0.5):
    """A heart cut like a stone: a table, and facets down to the girdle."""
    import bmesh
    pts = heart_points(r, 18)
    bm = bmesh.new()
    rim = [bm.verts.new(L.V(x, 0, z)) for x, z in pts]
    mid = [bm.verts.new(L.V(x * 0.8, -r * height * 0.6, z * 0.8 + r * 0.02)) for x, z in pts]
    top = [bm.verts.new(L.V(x * 0.52, -r * height, z * 0.5 + r * 0.04)) for x, z in pts]
    back = bm.verts.new(L.V(0, r * 0.5, 0))
    bm.faces.new(top)
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        for a, b in ((rim, mid), (mid, top)):
            bm.faces.new((a[i], a[j], b[j]))
            bm.faces.new((a[i], b[j], b[i]))
        bm.faces.new((rim[j], rim[i], back))
    return L.place(faceted(L.mesh_obj('heart', bm, mat[0], False), mat, (0,)), at)


# ---------------------------------------------------------------- the clockwork prince (pip)
def clockprince():
    f = start(20)
    fc = Face()
    au, pol = gold(), polish()
    night = guilloche('#0A1A5A', '#1D43A6', '#6AA6FF', centre=(0, -30, 20))
    sleeve = guilloche('#0A1A5A', '#1D43A6', '#6AA6FF')
    night2 = enamel('#1C3E9C', '#0A1648', '#5C94F4', 0.12)
    dial = pearl()
    red = velvet('#3A0212', '#A80E2C', '#FF6A78')
    ruby = tones('#F20A2C', '#7A0010', '#FF8494', 0.4)
    sapphire = tones('#1E70FF', '#08248C', '#A8D0FF', 0.4)
    iris = rig.gem('iris', '#2C7BF2', glow=0.45)
    glove = worked('#D8C8B4', '#FFF8EC', '#FFFFFF', '#FFFFFF', rough=0.5, coat=0.2, wear=0.1, dirt=0.5, soot='#8A6A50')
    with f.part('key', (-30, 16, 50)):
        limb(au, [(-22, 14, 50), (-40, 20, 50)], 2.6)
        torus(3.2, 1.2, pol, at=(-32, 17, 50), rot=(0, 90, 20))
        # its bow is a three-leaved crown of rings with a sapphire
        for a in (0, 118, -118):
            r = math.radians(a)
            torus(6.6, 2.0, au, at=(-43 - 8.2 * math.cos(r), 21.5, 50 + 8.4 * math.sin(r)), rot=(90, 0, 20))
        stone(3.6, 3.6, sapphire, pol, at=(-42.6, 18, 50), rot=(0, 0, 20), claws=0)
    with f.part('wheel', (0, 8, 47), flat=True):
        # the escape wheel: hooked teeth, open spokes
        outer, inner = [], []
        for i in range(15):
            a = math.tau * i / 15
            for d, k in ((0.0, 35), (0.1, 36), (0.30, 44), (0.36, 43), (0.34, 35)):
                outer.append((k * math.cos(a + d), k * math.sin(a + d)))
                inner.append((29.5 * math.cos(a + d), 29.5 * math.sin(a + d)))
        K.ring_plate(outer, inner, 5, au, at=(0, 15, 47), bevel=0.9)
        torus(32.4, 0.8, night2, at=(0, 12.2, 47), rot=(90, 0, 0))

    def cloth(u, v, lift=0.0):
        """u across, v from the shoulders down."""
        a = math.radians(-118 + 236 * u)
        fold = math.sin(u * math.pi * 11) * (0.6 + 3.4 * v)
        r = 26 + 23 * v ** 0.85 + fold - lift
        # it is held at the shoulders and opens to both sides
        return (r * math.sin(a) * (1.0 + 0.06 * v), 6 + r * 0.52 * math.cos(a), 64 - 60 * v + 2.4 * math.cos(u * math.pi * 11) * v)
    with f.part('cape', (0, 14, 62)):
        c = K.surface(90, 22, lambda u, v: (cloth(u, v), None), red, wrap=False)
        s = c.modifiers.new('s', 'SOLIDIFY')
        s.thickness = 1.4 * U
        tube([cloth(i / 60, 1.0, 0.5) for i in range(61)], 1.7, au)
        for u in (0, 1):
            tube([cloth(u, k / 12, 0.4) for k in range(13)], 1.5, au)
        rnd = random.Random(5)
        silver = worked('#4A5A78', '#C4D2EA', '#F4F8FF', '#FFFFFF', metal=1, rough=0.14, coat=0.4, wear=0.8, dirt=0.6)
        # mail of small gears, thick at the hem, lying on the folds
        for row in range(6):
            v = 0.91 - row * 0.125
            for i in range(21):
                u = (i + 0.3 + 0.5 * (row % 2)) / 21
                if 0.3 < u < 0.7 or (row > 2 and rnd.random() < (row - 2) * 0.3):
                    continue
                p, q, w = (Vector(cloth(*uv)) for uv in ((u, v), (u + 0.02, v), (u, v + 0.03)))
                n_ = (q - p).cross(w - p).normalized()
                if n_.y > 0:
                    n_ = -n_
                n_ = (n_ + Vector((0, -0.9, 0))).normalized()
                g = flat_gear(4.7 - row * 0.4, 8, 1.3, (au, pol, silver)[(i + row * 2) % 3], (0, 0, 0), hole=0.42, bevel=0.3)
                g.location = (p + n_ * 2.0) * U
                g.rotation_mode = 'QUATERNION'
                g.rotation_quaternion = n_.to_track_quat('-Y', 'Z')
    for s, n in ((-1, 'legL'), (1, 'legR')):
        with f.part(n, (s * 12, 0, 20)):
            limb(glove, [(s * 11, 0, 22), (s * 12.5, -1, 9)], 4.6)
            for z in (20, 17.4, 14.8):
                torus(4.9, 0.7, au, at=(s * 11.8, -0.5, z))
            ball(1, night2, at=(s * 13, -5.5, 6.6), scale=(9.0, 14, 7.0))
            extrude(soft([(-9, 0), (9, 0), (9, 2.4), (-9, 2.4)], 1), 25, au, at=(s * 13, -5.5, 0.2), bevel=1)
            lathe([(6.6, 8), (8.6, 12.6), (8.0, 14.2), (6.0, 13.4)], red, at=(s * 12.6, -1, 0))
            torus(8.3, 0.9, pol, at=(s * 12.6, -1, 13.2))
            extrude(soft([(-4, 3.2), (4, 3.2), (4, -3.2), (-4, -3.2)], 1), 2, au, at=(s * 13, -18.6, 8.6), rot=(-32, 0, 0), bevel=0.7)
            stone(1.7, 1.7, ruby, pol, at=(s * 13, -19.8, 8.8), rot=(-32, 0, 0), claws=0)
    with f.part('body', (0, 0, 24)):
        ball(30, night, at=(0, 0, 45), detail=6)
        torus(30.2, 2.0, au, at=(0, 0, 33.4))
        torus(30.4, 0.6, pol, at=(0, 0, 35.8))
        # epaulettes with a fringe
        for s in (-1, 1):
            ball(1, au, at=(s * 26.5, -5, 51.5), scale=(7.2, 7.6, 4), rot=(0, s * 34, 0))
            for i in range(7):
                a = math.radians(-80 + i * 26)
                px, py = s * (28.6 + 6.0 * math.cos(a)), -5 - 7.4 * math.sin(a)
                tube([(px, py, 49.4), (px + s * 1.4, py, 45), (px + s * 1.2, py, 42.6)], 1.15, pol)
        # stars let into the enamel
        for a, z in ((-64, 63), (-47, 70), (58, 65), (76, 57), (42, 71)):
            r = math.radians(a)
            k = math.sqrt(max(1, 30.2 ** 2 - (z - 45) ** 2))
            extrude(star_points(2.4, 1.0), 1.2, pol, at=(k * math.sin(r), -k * math.cos(r), z), rot=(-(z - 45) * 1.9, 0, a), bevel=0.2)
        # the works behind a window, and the heart in front of them
        ball(1, rig.material('hollow', '#170408', rough=0.5), at=(0, -26.6, 25), scale=(10.6, 4, 9.4))
        torus(1, 0.17, au, at=(0, -28.2, 25), rot=(68, 0, 0), scale=(10.4, 9.2, 9))
        for x, z, r in ((-6.2, 28.4, 4.4), (6.4, 27.4, 4.0), (5.0, 20.4, 3.2), (-5.4, 20.6, 3.0)):
            flat_gear(r, 9, 1.2, au, (x, -30, z), (-20, 0, 0), spokes=4, bevel=0.2)
        for x in (-19.5, 19.5):
            for z in (28.6, 21.8):
                k = math.sqrt(30.6 ** 2 - (z - 45) ** 2 - x * x * 0.55)
                rivet(pol, (x * (0.9 if z < 25 else 1), -k + 2.8, z), 2.1)
        # his face is a mother-of-pearl dial
        ball(1, dial, at=(0, -16, 54), scale=(24.8, 18.4, 20.8), rot=(-16, 0, 0))
        fc.above(lambda: (torus(1, 0.10, au, at=(0, -21.4, 54), rot=(70, 0, 0), scale=(25.2, 22.0, 26)),
                          torus(1, 0.035, pol, at=(0, -23.6, 54), rot=(70, 0, 0), scale=(24.2, 21.0, 30))))
        for i in range(12):
            a = math.tau * i / 12
            if 3 * math.pi / 2 - 0.9 < a < 3 * math.pi / 2 + 0.9:
                continue
            x, z = 20.8 * math.cos(a), 17.0 * math.sin(a)
            y = -16.6 + z * 0.26 - 18.4 * math.sqrt(max(0.05, 1 - (x / 24.8) ** 2 - (z / 20.6) ** 2))
            fc.above(lambda: extrude([(0, 2.1), (1.0, 0), (0, -2.1), (-1.0, 0)], 1.0, pol if i % 3 else night2, at=(x, y, 54 + z), rot=(0, 90 - math.degrees(a), 0), bevel=0.2))
        fc.eye(-9.4, -31.5, 55, 8.1, 10.4, iris)
        fc.eye(10.4, -31.5, 55, 8.1, 10.4, iris)
        # brows like the hands of a clock at ten past ten
        for s, x in ((-1, -9.6), (1, 10.6)):
            fc.above(lambda: tube([(x - s * 3.4, -32.6, 67.2), (x + s * 1.2, -32.6, 69.2), (x + s * 6.4, -29.8, 68.2)], 1.25, night2, radii=[1.25, 1.0, 0.35]))
        for x in (-18, 19.4):
            ball(1, fc.blush, at=(x, -29 if x < 0 else -28.4, 44.6), scale=(3.6, 1.6, 2.2))
        tube([(-3.4, -33.8, 43.4), (0.6, -34.4, 41.2), (5.0, -33.8, 43.0), (6.2, -33.2, 44.4)], 1.05, fc.ink, radii=[0.6, 1.1, 0.8, 0.5])
    with f.part('heart', (0, -31, 24.6)):
        cut_heart(6.6, ruby, (0, -32, 24.6))
    skin = worked('#E9CFA0', '#FFF1DC', '#FFF8EC', '#FFFFFF', rough=0.3, coat=0.5, wear=0.1, dirt=0.2)
    with f.part('lids', (0, -31, 66.5)):
        fc.lid(-9.4, -31.5, 55, 8.1, 10.4, skin)
        fc.lid(10.4, -31.5, 55, 8.1, 10.4, skin)
    with f.part('grin', (1, -33, 44)):
        fc.grin(1, -34.6, 42, 6.6, 5.6)
    with f.part('crown', (0, 0, 72)):
        def crown():
            lathe([(16.4, 0), (17.6, 0.6), (17.4, 6), (16.8, 7), (15.6, 6.4), (15.4, 0.6)], gold(0.2, 0.9, 'hammered', 0.12))
            torus(17.6, 1.35, pol, at=(0, 0, 0.6))
            torus(17.3, 0.9, pol, at=(0, 0, 6.8))
            ball(1, red, at=(0, 0, 7), scale=(14.6, 14.6, 9.5))
            for i in range(9):
                a = 360 * i / 9
                r = math.radians(a)
                x, y = 17.2 * math.sin(r), -17.2 * math.cos(r)
                # teeth of an escape wheel for points
                extrude(soft([(-4.4, 0), (4.2, 0), (4.0, 7), (6.0, 15.5), (0.4, 10.4), (-3.2, 6)], 1), 2.4, au, at=(x, y, 6), rot=(10, 0, a), bevel=0.6)
                ball(2.2, pearl('#FFFFFF'), at=(x * 1.13 + 5.4 * math.cos(r), y * 1.13 + 5.4 * math.sin(r), 22.2), detail=4)
                stone(2.3, 2.3, ruby if i % 2 == 0 else sapphire, pol, at=(x * 1.02, y * 1.02, 3.6), rot=(0, 0, a), claws=0)
            # a small wheel on top, and a star in it
            for q in (0, 90):
                tube([(14 * math.cos(math.radians(q)), 14 * math.sin(math.radians(q)), 7), (9 * math.cos(math.radians(q)), 9 * math.sin(math.radians(q)), 16.6), (0, 0, 18.6),
                      (-9 * math.cos(math.radians(q)), -9 * math.sin(math.radians(q)), 16.6), (-14 * math.cos(math.radians(q)), -14 * math.sin(math.radians(q)), 7)], 1.2, au)
            flat_gear(6.4, 9, 2.4, pol, (0, 0, 25.4), hole=0.62)
            stone(3.2, 3.2, ruby, au, at=(0, -0.6, 25.4), claws=0)
        L.group(L.collect(crown), at=(-1, 0, 70), rot=(5, -5, 0))
    for n, s in (('armL', -1),):
        with f.part(n, (-27, -8, 40)):
            ball(1, sleeve, at=(-28.6, -10, 39.6), scale=(6.6, 6.4, 7.4), rot=(0, 30, 0))
            limb(night2, [(-28, -10, 39), (-36, -14, 33), (-37, -18, 25)], 3.8)
            torus(5.6, 1.7, au, at=(-36.8, -17.4, 26.6))
            lathe([(5.0, 0), (7.6, -2.4), (7.0, -3.4), (4.4, -1.6)], glove, at=(-37, -18, 26))
            mitt(glove, (-37, -20, 19.4), 7.0, 1)
    with f.part('armR', (27, -8, 41)):
        ball(1, sleeve, at=(28.6, -10, 39.8), scale=(6.6, 6.4, 7.4), rot=(0, -30, 0))
        limb(night2, [(28, -10, 39), (36, -14, 33), (44, -18, 37)], 3.8)
        torus(5.6, 1.7, au, at=(41.6, -17, 35.8), rot=(0, 62, 0))
        torus(5.4, 1.6, glove, at=(44, -18, 37), rot=(0, 62, 0))
    ebony = guilloche('#0A1238', '#1C357C', '#5C8CE6', lines=70)
    with f.part('hammer', (50, -20, 40)):
        lathe([(2.5, 6), (2.9, 12), (2.5, 30), (2.7, 52), (2.4, 80)], ebony, at=(50, -20, 0))
        for i in range(2):
            tube([(50 + 2.9 * math.cos(t * 0.8 + i * math.pi), -20 + 2.9 * math.sin(t * 0.8 + i * math.pi), 47 + t * 1.42) for t in range(23)], 0.62, pol)
        lathe([(0.5, 0), (3.0, 0.8), (3.4, 3), (2.0, 5.4), (3.8, 7), (3.4, 9.4), (2.8, 10)], au, at=(50, -20, 0))
        for z in (28, 46, 78.6):
            torus(3.1, 1.1, au, at=(50, -20, z))
        # the head: a small case with a dial of its own, a striker of gold, a hand for a pick
        cyl(8.8, 11, au, at=(50, -20, 87), rot=(90, 0, 0), bevel=2)
        torus(8.0, 1.2, pol, at=(50, -25.6, 87), rot=(90, 0, 0))
        cyl(6.9, 1.2, dial, at=(50, -25.6, 87), rot=(90, 0, 0), bevel=0.4)
        for i in range(12):
            a = math.tau * i / 12
            ball(0.55, night2, at=(50 + 5.5 * math.cos(a), -26.4, 87 + 5.5 * math.sin(a)), detail=2)
        tube([(50, -26.8, 87), (50, -26.8, 91.8)], 0.7, night2, radii=[1.2, 0.5])
        tube([(50, -26.8, 87), (53.4, -26.8, 89)], 0.8, night2, radii=[1.2, 0.5])
        lathe([(3.4, 0), (3.6, 3), (5.4, 4.2), (7.6, 5), (7.8, 9.4), (6.8, 10.6)], au, at=(57.4, -20, 87), rot=(0, 90, 0))
        torus(7.8, 0.9, pol, at=(63.0, -20, 87), rot=(0, 90, 0))
        tube([(43, -20, 87), (36, -20, 87.6), (29, -20, 85.4)], 2.8, au, radii=[1.3, 0.9, 0.2])
        torus(3.9, 1.3, pol, at=(39.4, -20, 87.4), rot=(90, 0, 0))
        torus(3.4, 1.2, pol, at=(50, -20, 98), rot=(90, 0, 0))
    with f.part('hand', (50, -22, 40)):
        mitt(glove, (50, -24, 39), 7.2, -1)
    with f.part('outfit', (10, -33, 55)):
        # a monocle on a fine chain
        torus(11.4, 1.25, pol, at=(10.4, -36.4, 55), rot=(90, 0, 0), scale=(1, 1.08, 1))
        lens = rig.material('lens', '#DDF0FF', rough=0.02, coat=1.0)
        lens.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = 0.13
        ball(1, lens, at=(10.4, -36.0, 55), scale=(11, 1.4, 11.8))
        K_ = [(21.6, -34.6, 52), (26.5, -29, 44), (27.5, -26, 35), (22, -28, 30.4)]
        for p in K.spline(K_, 17):
            ball(0.95, pol, at=tuple(p), detail=2)
        tube([(4.6, -37.8, 61), (7.6, -38, 64)], 0.8, fc.spark, radii=[0.5, 1])
    f.point('tip', (67, -20, 87))
    return f


# ---------------------------------------------------------------- the rose queen (sprite)
def rose_gold(rough=0.14):
    return worked('#7A2A1C', '#F2A078', '#FFCBA8', '#FFF4E8', metal=1, rough=rough, coat=0.5, wear=0.85, dirt=0.6, soot='#4A0F10')


def quartz(k=0):
    """Rose quartz, cut: from the dark heart to the pale tip of one wing, lit from behind."""
    rows = (('#8E0A4C', '#4A0228', '#E8307E'), ('#C41462', '#74043A', '#FF6CA6'), ('#EE3E88', '#A80E54', '#FFB4D2'), ('#FF7FB2', '#DE2E7C', '#FFE0EC'),
            ('#FFB2D0', '#F4609C', '#FFFFFF'), ('#FFDDE8', '#FF9CC2', '#FFFFFF'))
    return [cut_gem(c, d, e, 0.34 + 0.05 * i + k, ior=1.55, rough=0.02) for i, (c, d, e) in enumerate(rows)]


def graded(obj, mats, far, seed=1, wild=1.5):
    """Facets go from the first glass at the root to the last at the tip, and no two neighbours are quite alike."""
    rnd = random.Random(seed)
    obj.data.materials.clear()
    for m in mats:
        obj.data.materials.append(m)
    for p in obj.data.polygons:
        d = math.hypot(p.center.x, p.center.z) / U / far
        p.material_index = max(0, min(len(mats) - 1, int(d * len(mats) - 0.35 + rnd.uniform(-wild, wild) * 0.75)))
    return obj


def petal(base, turn, length, width, mat, lean=0.5, flare=0.5, cup=0.35, droop=0.0, up=True, at=(0, 0, 0), n=15, roll=0.0, thick=0.7):
    """One petal from a stalk at `base` from the axis: grows up (or hangs down), leans out, its lip rolls over."""
    a0 = math.radians(turn)

    def fn(u, v):
        w = width * math.sin(math.pi * min(1, 0.10 + 0.76 * v ** 0.8)) ** 0.8 * (1 if v < 0.97 else 0.98)
        s = (u - 0.5) * 2
        # a soft notch and a wave along the lip
        tip = 1 - 0.10 * abs(s) ** 2.4 * v - 0.05 * math.exp(-(s / 0.22) ** 2) * v
        lip = max(0, v - 0.72) / 0.28
        out = base + length * (lean * v + flare * v ** 2.6) + 0.10 * length * lip ** 2 - droop * v
        side = s * w
        r = out - cup * width * (s * s) * (0.35 + v) * (1 if up else -0.4)
        z = length * v * tip * (1 - 0.14 * lip ** 2) + 0.5 * math.sin(s * 7 + turn) * lip
        x, y = r * math.sin(a0) + side * math.cos(a0 + roll * v), -r * math.cos(a0) + side * math.sin(a0 + roll * v)
        return (at[0] + x, at[1] + y, at[2] + (z if up else -z)), None
    o = K.surface(n, 18, fn, mat, wrap=False)
    m = o.modifiers.new('s', 'SOLIDIFY')
    m.thickness = thick * U
    m2 = o.modifiers.new('b', 'SUBSURF')
    m2.levels = m2.render_levels = 1
    return o


def rose(r, mats, at, rot=(0, 0, 0), leaves=None, where=(20, 150, 260), long=1.35):
    """A rose looking along local +Z: a tight heart, then petals that open wider and wider."""
    def make():
        ball(1, mats[0], at=(0, 0, r * 0.34), scale=(r * 0.2, r * 0.2, r * 0.34), detail=3)
        for ring, (n, base, length, wide, lean, flare) in enumerate(((3, 0.10, 0.72, 0.30, 0.06, 0.05), (4, 0.18, 0.74, 0.42, 0.16, 0.12), (5, 0.26, 0.72, 0.50, 0.38, 0.28), (6, 0.32, 0.62, 0.56, 0.72, 0.5))):
            for i in range(n):
                petal(base * r, 360 * i / n + ring * 47, length * r, wide * r, mats[min(ring, len(mats) - 1)], lean, flare, cup=0.42, n=9, thick=0.05 * r)
        if leaves:
            for a in where:
                petal(0.3 * r, a, long * r, 0.34 * r, leaves, 0.95, 0.1, cup=0.2, n=9, thick=0.05 * r, at=(0, 0, -0.1 * r))
    return L.group(L.collect(make), at=at, rot=rot)


def rose_mats():
    # deep in the heart, pale at the lip
    return [K.fresnel(d, e, emit=0.26, rough=0.2, metal_=0.0, blend=0.42, mid=m) for d, m, e in
            (('#8E0640', '#C81860', '#FF86B4'), ('#C01258', '#EC3C80', '#FFB0CE'), ('#E23A7C', '#FF74A8', '#FFDCE8'), ('#FF7EB0', '#FFA8CA', '#FFFFFF'))]


def rosequartz():
    f = start(12)
    fc = Face()
    rg, pale = rose_gold(), worked('#A84A34', '#FFD8BE', '#FFEEDF', '#FFFFFF', metal=1, rough=0.09, coat=0.6, wear=0.5, dirt=0.3, soot='#6A1E1C')
    petals = rose_mats()
    rose_white = K.fresnel('#FFA0C4', '#FFFFFF', emit=0.3, rough=0.2, metal_=0.0, blend=0.42, mid='#FFD6E4')
    skin = K.noisy(rig.material('skin', '#FFEFEA', rough=0.22, coat=0.8, emit='#FFE8EA', emit_strength=0.24), [(0.3, '#FFE2E4'), (0.55, '#FFF4F0'), (0.75, '#FFFFFF')], scale=1.0, detail=2)
    skin.node_tree.nodes['Principled BSDF'].inputs['Subsurface Weight'].default_value = 0.0
    emerald = tones('#12B45E', '#04562A', '#9CF4C0', 0.35)
    green = enamel('#1C9A54', '#07401F', '#74E0A0', 0.2)
    pink = tones('#FF3C86', '#A00646', '#FFD0E2', 0.5)
    clear = tones('#FF9CC6', '#E8478E', '#FFFFFF', 0.42)
    iris = rig.gem('iris', '#E0187A', glow=0.5)
    deep = rig.material('deep', '#4A0630', rough=0.06, coat=1.0)
    hair = K.noisy(rig.material('hair', '#D01E68', rough=0.24, coat=0.7), [(0.32, '#3E0420'), (0.47, '#7E0A40'), (0.58, '#B81658'), (0.70, '#F0508E')], scale=1.5, stretch=(5.5, 5.5, 0.7), detail=3, distort=0.5, emit=0.10, bump=0.4)
    up = [(0, 0), (3, 16), (10, 33), (22, 48), (35, 55), (45, 52), (49, 41), (46, 28), (36, 15), (19, 3)]
    lo = [(0, 0), (16, 1), (31, -6), (40, -17), (39, -30), (30, -38), (18, -33), (7, -16)]
    for s, a, b in ((-1, 'wingA', 'wingC'), (1, 'wingB', 'wingD')):
        for n, pts, ridge, z, y in ((b, lo, [(6, -5), (19, -14), (30, -25)], 38, 7), (a, up, [(8, 9), (21, 27), (36, 42)], 46, 11)):
            with f.part(n, (s * 5, 9, z)):
                g = quartz(0.0 if n == a else -0.05)
                far = 66 if n == a else 50
                graded(leaf([(s * x, q) for x, q in pts], [(s * x, q) for x, q in ridge], g[0], 7.5, at=(s * 4, y, z)), g, far, 4)
                # a second cut lies on the first like the inside of a petal
                k = 0.62
                cx, cz = (8, 10) if n == a else (8, -6)
                graded(leaf([(s * (cx + (x - cx * 0.2) * k), cz + (q - cz * 0.2) * k) for x, q in pts], [(s * (cx + (x - cx * 0.2) * k), cz + (q - cz * 0.2) * k) for x, q in ridge],
                            g[0], 3.6, at=(s * 4, y - 6.0, z)), g[1:], far * 0.86, 7)
                rim = [(s * (4 + x), y, z + q) for x, q in soft(pts, 1)]
                tube(rim, 0.95, rg, closed=True)
                for i, (r0, r1) in enumerate(zip(ridge, ridge[1:])):
                    tube([(s * (4 + r0[0]), y - 8.0, z + r0[1]), (s * (4 + r1[0]), y - 8.2, z + r1[1])], 0.8, pale, radii=[1.1 - 0.35 * i, 0.75 - 0.35 * i])
                # an eye of clear stone, as butterflies have them, and dew along the edge
                ex, ez = ridge[2]
                stone(4.6 if n == a else 3.6, 5.4 if n == a else 4.2, clear, rg, (s * (4 + ex), y - 7.4, z + ez), claws=4)
                for i in ((3, 5, 7) if n == a else (3, 5)):
                    x, q = pts[i]
                    ball(1.7, pale, at=(s * (4 + x * 1.02), y - 0.5, z + q * 1.02), detail=3)
    with f.part('outfit', (0, 6, 44)):
        # a queen's collar: a fan of clear petals behind her head
        for i in range(9):
            a = math.radians(-76 + i * 19)
            leaf([(-1.5, 0), (-7.6, 31), (-5.0, 41), (0, 46), (5.0, 41), (7.6, 31), (1.5, 0)], [(0, 8), (0, 26), (0, 38)], [petals[3], clear[0], clear[2]], 1.8, at=(0, 9 - 0.3 * abs(i - 4), 50), rot=(0, math.degrees(a), 0))
            ball(1.9, pale, at=(47 * math.sin(a), 8, 50 + 47 * math.cos(a)), detail=3)
            tube([(4 * math.sin(a), 6.6, 50 + 4 * math.cos(a)), (38 * math.sin(a), 6.4, 50 + 38 * math.cos(a))], 0.6, rg, radii=[1.2, 0.5])
    with f.part('armL', (-7, -2, 38)):
        limb(skin, [(-6, -3, 38), (-14, -8, 34), (-17, -14, 29)], 2.4)
        rose(4.6, petals, (-7.6, -5, 38.6), (20, -50, 0))
        torus(3.0, 0.9, rg, at=(-16.4, -12.4, 30.4), rot=(40, -30, 0))
        mitt(skin, (-18, -16, 26.5), 4.6)
    with f.part('body', (0, 0, 40)):
        gown = [petals[0], petals[2], rose_white]
        # the gown is a rose turned upside down, three rounds of petals
        for ring, (n, z, length, wide, base, lean, flare, m) in enumerate(((9, 33, 25, 9.0, 4.6, 0.62, 0.20, 1), (8, 34.4, 19, 8.0, 4.6, 0.55, 0.26, 2), (7, 35.4, 12.5, 6.2, 4.8, 0.55, 0.32, 3))):
            for i in range(n):
                petal(base, 360 * i / n + ring * 23, length, wide, gown[m - 1], lean, flare, cup=0.28, up=False, at=(0, 0, z), thick=0.8)
        rnd = random.Random(3)
        for i in range(9):
            a = math.radians(-74 + i * 18.5)
            r = 15 + (i % 3) * 2.0
            ball(0.85, clear[1], at=(r * math.sin(a), -r * math.cos(a) - 1.4, 21 - (i % 3) * 4.4), detail=3)
        smooth_lathe([(5.4, 33), (6.0, 35.6), (7.8, 39), (7.2, 42), (4.2, 45)], petals[1])
        for i in range(-1, 2):
            tube([(i * 1.2, -6.6, 35), (i * 3.0, -7.9, 39), (i * 3.6, -7.0, 42.4)], 0.55, pale)
        torus(6.3, 1.35, rg, at=(0, 0, 35.6))
        for a in range(-90, 91, 30):
            r = math.radians(a)
            faceted(crystal(6.5, 2.0, emerald[0], at=(6.6 * math.sin(r), -6.6 * math.cos(r), 35.6), rot=(-32 * math.cos(r), 180 - 32 * math.sin(r), 0), tip=0.6), emerald)
        stone(2.6, 3.0, pink, pale, (0.4, -8.0, 35.8), claws=4)
        torus(4.6, 0.9, pale, at=(0, -0.4, 43.6))
    with f.part('head', (0, 0, 42)):
        # one great rose for a knot of hair
        rose(17.5, petals, (-3, 3, 74), (10, -12, 0), green, (62, 112, 248, 300), 1.12)
        ball(1, skin, at=(0, -1, 58), scale=(20.6, 18.5, 17.6))
        ball(1, hair, at=(0, 3.6, 60.4), scale=(22.4, 19.4, 19.4), rot=(-6, 0, 0))
        for s in (-1, 1):
            # a parting, two long waves, and a curl before each ear
            K.loft([(1.5, -15.5, 76.5), (s * 8 + 1, -18.6, 73.0), (s * 16.4, -14.6, 65.5), (s * 21.2, -8.4, 55)], [2.0, 5.2, 4.8, 1.2], [1.6, 2.6, 2.6, 1.0], hair, n=26, sides=14)
            K.loft([(1.5, -12, 78), (s * 9, -14.6, 76.6), (s * 18.6, -9.6, 68), (s * 22.6, -3, 56)], [2.0, 5.4, 5.4, 1.4], [1.6, 2.4, 2.4, 1.0], hair, n=26, sides=14)
            pts = []
            for i in range(15):
                a = i * 0.72
                pts.append((s * (20.4 + 2.9 * math.cos(a)), -10 + 2.9 * math.sin(a), 57 - i * 1.62))
            tube(pts, 1.75, hair, radii=[0.7 + 0.5 * math.sin(math.pi * (i + 1) / 16) for i in range(15)])
            ball(1.5, pale, at=(s * 19.0, -13.4, 50.4), detail=3)
            faceted(crystal(6.5, 1.8, pink[0], at=(s * 19.0, -13.4, 49.6), rot=(180, 0, 0), sides=6, tip=0.6), pink)
        # a crown of thorns in rose gold with a clear stone
        def tiara():
            torus(20.2, 1.25, rg, at=(0, -1.4, 0), rot=(8, 0, 0), scale=(1.02, 1.0, 1))
            for i in range(-4, 5):
                a = math.radians(i * 17)
                h = 14.5 - abs(i) * 1.8
                x, y = 20.4 * math.sin(a), -20.2 * math.cos(a) - 1.4
                tube([(x, y, -1.4), (x * 1.04, y * 1.04, 1 + h * 0.55), (x * 1.0, y * 1.0, 1.6 + h)], 1.35, rg, radii=[1.3, 0.9, 0.3])
                if i % 2 == 0 and i:
                    stone(1.7, 1.7, clear, pale, (x * 1.05, y * 1.07 - 0.6, 1.4), rot=(0, 0, math.degrees(a)), claws=0)
            stone(3.6, 4.6, pink, pale, (0, -23.4, 2.4), claws=4)
        fc.above(lambda: L.group(L.collect(tiara), at=(0.6, 0, 71.4), rot=(4, 0, 0)))
        for x, s in ((-8.6, -1), (9.6, 1)):
            fc.open(lambda: (ball(1, deep, at=(x, -17.6, 56.6), scale=(6.6, 3.4, 8.6)),
                             ball(1, iris, at=(x, -19.4, 54), scale=(5.1, 2.4, 5.4)),
                             ball(2.2, fc.spark, at=(x - 2.0, -22, 60.0), detail=3),
                             ball(1.1, fc.spark, at=(x + 2.4, -22, 52.6), detail=3),
                             [tube([(x + s * (4.6 + q * 0.5), -18.6, 61.4 - q * 2.3), (x + s * (7.4 + q), -18.0, 63.4 - q * 1.6), (x + s * (9.6 + q * 0.7), -16.8, 65.8 - q * 2.0)], 0.95, deep, radii=[1.3, 0.9, 0.35]) for q in (0, 1)]))
        blush = rig.material('bl', '#FF7CA4', rough=0.5, emit='#FF6E9C', emit_strength=0.3)
        for x in (-14.6, 15.8):
            ball(1, blush, at=(x, -14.8, 49.0), scale=(3.0, 1.3, 1.8))
        lips = rig.material('lips', '#E01E62', rough=0.2, coat=0.8, emit='#E01E62', emit_strength=0.15)
        tube([(-2.4, -19.2, 48.2), (0.6, -19.8, 46.7), (3.6, -19.2, 48.2)], 1.05, lips, radii=[0.5, 1.15, 0.5])
    with f.part('lids', (0, -20, 65.6)):
        for x, s in ((-8.6, -1), (9.6, 1)):
            fc.lid(x, -16.8, 56.6, 6.6, 8.6, skin, deep, 1.5)
            ball(1, skin, at=(x + s * 7.0, -16.4, 62.6), scale=(4.4, 3, 4.6))['over'] = True
            tube([(x + s * 4.6, -22.0, 54.0), (x + s * 7.2, -21.0, 53.4), (x + s * 9.0, -20.0, 54.4)], 0.9, deep, radii=[1.1, 0.8, 0.3])
    with f.part('grin', (0.6, -20, 48.6)):
        fc.grin(0.6, -20.2, 46.8, 4, 4)
    blade = L.ember_glow('#FFFFFF', '#FF5C9C', 1.35)
    with f.part('needle', (28, -18, 36)):
        def needle():
            crystal(49, 2.7, blade, at=(0, 0, 5), sides=4, tip=0.8)
            for i in range(2):
                tube([((3.1 - t * 0.09) * math.cos(t * 0.75 + i * math.pi), (3.1 - t * 0.09) * math.sin(t * 0.75 + i * math.pi), 7 + t * 1.55) for t in range(18)], 0.55, rg, radii=[1.2 - t * 0.045 for t in range(18)])
            rose(6.4, petals, (0, 0, 3.6), (0, 0, 0), green)
            lathe([(1.4, -9), (1.7, -4), (1.5, 2)], rg)
            faceted(crystal(6, 2.4, pink[0], at=(0, 0, -8), rot=(180, 0, 0), sides=6, tip=0.6), pink)
        L.group(L.collect(needle), at=(28, -18, 36), rot=(0, 38, 0))
    with f.part('armR', (7, -2, 38)):
        limb(skin, [(6, -3, 38), (16, -10, 34), (26, -16, 35)], 2.4)
        rose(4.6, petals, (7.6, -5.4, 38.6), (20, 40, 0))
        torus(3.0, 0.9, rg, at=(23, -14.4, 34.6), rot=(0, 70, 0))
    with f.part('hand', (28, -18, 36)):
        mitt(skin, (28, -19, 35.5), 4.7, -1)
    # petals that never quite leave her
    for n, (x, z, t) in (('petalA', (-38, 14, 30)), ('petalB', (40, 12, -40)), ('petalC', (-30, 84, 70))):
        with f.part(n, (x, -26, z), flat=True):
            g = L.collect(lambda: petal(0.4, 0, 9.5, 4.6, petals[{'petalA': 3, 'petalB': 2, 'petalC': 3}[n]], 0.35, 0.5, cup=0.5, at=(0, 0, -4.6), thick=0.7))
            L.group(g, at=(x, -26, z), rot=(24, t, t))
    f.point('tip', (28 + 54 * math.sin(math.radians(38)), -18, 36 + 54 * math.cos(math.radians(38))))
    return f


# ---------------------------------------------------------------- lights, painted
def hexed(c):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def light_ring(name, centre, r, draw, colour, px=2.0, blur=1.6, strength=1.0, quality=62):
    """A drawing of light: draw(d, m, k) on a square of `r` units each way, with its own soft glow round it."""
    k = px * 3
    n = int(r * 2 * k)
    m = Image.new('L', (n, n))
    draw(ImageDraw.Draw(m), n / 2, k)
    m = m.resize((n // 3, n // 3), Image.LANCZOS)
    halo = m.filter(ImageFilter.GaussianBlur(blur * px * 2)).point(lambda v: min(255, int(v * 1.5)))
    core = m.filter(ImageFilter.GaussianBlur(0.4 * px))
    a = ImageChops.lighter(halo.point(lambda v: int(v * 0.75)), m).point(lambda v: int(v * strength))
    c = Image.new('RGB', m.size, hexed(colour))
    white = Image.composite(Image.new('RGB', m.size, (255, 252, 236)), c, core.point(lambda v: int(v * 0.72)))
    out = white.convert('RGBA')
    out.putalpha(a)
    x, y = centre
    B.painted(name, out, [round(x - r, 2), round(y - r, 2), r * 2, r * 2], centre, quality)


def fx_clockprince():
    def dial(d, m, k):
        for r, w in ((50, 1.3), (46.6, 0.6), (35, 0.6)):
            d.ellipse([m - r * k, m - r * k, m + r * k, m + r * k], outline=255, width=max(1, int(w * k)))
        for i in range(60):
            a = math.tau * i / 60
            r0, w = (43.6, 1.5) if i % 5 == 0 else (45, 0.6)
            d.line([m + r0 * k * math.cos(a), m + r0 * k * math.sin(a), m + 47 * k * math.cos(a), m + 47 * k * math.sin(a)], fill=255, width=max(1, int(w * k)))
        for i, word in enumerate(('XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI')):
            roman(d, m, k, word, math.tau * i / 12, 39.6, 5.6, 0.85, 235)
    light_ring('clockprince_halo', (0, -50), 54, dial, '#FFC23A', 1.7)

    def sweep(d, m, k):
        for i in range(120):
            a = -math.pi / 2 - i * 0.012
            d.pieslice([m - 34 * k, m - 34 * k, m + 34 * k, m + 34 * k], math.degrees(a) - 0.9, math.degrees(a) + 0.2, fill=int(150 * (1 - i / 120) ** 1.6))
        d.polygon([(m - 1.8 * k, m), (m - 2.6 * k, m - 26 * k), (m, m - 34 * k), (m + 2.6 * k, m - 26 * k), (m + 1.8 * k, m)], fill=255)
    light_ring('clockprince_halohand', (0, -50), 40, sweep, '#FF9A3A', 2.0)


def roman(d, m, k, word, turn, r, h, w, fill):
    """Roman figures standing on a ring, their feet to the middle."""
    wide = {'I': 0.34, 'V': 0.8, 'X': 0.8}
    x = -sum(wide[c] for c in word) * h / 2
    for c in word:
        cw = wide[c] * h
        for a, b in {'I': (((0.5, 0), (0.5, 1)),), 'V': (((0.08, 1), (0.5, 0)), ((0.5, 0), (0.92, 1))), 'X': (((0.1, 0), (0.9, 1)), ((0.1, 1), (0.9, 0)))}[c]:
            pts = []
            for u, v in (a, b):
                px, py = x + u * cw, r + (v - 0.5) * h
                pts += [m + k * (px * math.cos(turn) + py * math.sin(turn)), m + k * (px * math.sin(turn) - py * math.cos(turn))]
            d.line(pts, fill=fill, width=max(1, int(w * k)))
        x += cw


def scene_clockprince(which):
    au, pol = gold(), polish()
    deep = guilloche('#060E38', '#142C74', '#3C6CD0', lines=60, centre=(0, 40, 0))
    ivory = pearl(emit=0.12)
    night2 = enamel('#1C3E9C', '#0A1648', '#5C94F4', 0.12)
    if which == 'xhand':
        extrude([(-1.6, -9), (-2.6, -5), (-1.4, 0), (-2.6, 18), (-5, 24), (0, 40), (5, 24), (2.6, 18), (1.4, 0), (2.6, -5), (1.6, -9)], 2.4, pol, bevel=0.8)
        torus(3.0, 1.1, au, at=(0, -1, 24), rot=(90, 0, 0))
        ball(3.4, au, at=(0, -1, 0), detail=4)
        return
    # the great clock of the palace: night in the middle, figures of gold on mother of pearl
    outer = [((61 + (2.6 if i % 6 < 3 else 0)) * math.cos(math.tau * i / 144), (61 + (2.6 if i % 6 < 3 else 0)) * math.sin(math.tau * i / 144)) for i in range(144)]
    K.ring_plate(outer, K.circle(52, 144), 9, au, bevel=1.0)
    torus(57, 1.0, pol, at=(0, -4.6, 0), rot=(90, 0, 0))
    torus(52, 1.6, pol, at=(0, -3.4, 0), rot=(90, 0, 0))
    K.ring_plate(K.circle(52, 90), K.circle(35, 90), 4, ivory, bevel=0.2)
    torus(35.4, 1.5, au, at=(0, -2.4, 0), rot=(90, 0, 0))
    cyl(35, 3, deep, rot=(90, 0, 0), bevel=0.3)
    ruby = tones('#F20A2C', '#7A0010', '#FF8494', 0.4)
    for i, word in enumerate(('XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI')):
        a = math.tau * i / 12
        stone(2.3, 2.3, ruby, pol, (57 * math.sin(a), -4.6, 57 * math.cos(a)), claws=0)
        wide = {'I': 0.34, 'V': 0.8, 'X': 0.8}
        h, x = 9.4, -sum(wide[c] for c in word) * 4.7
        for c in word:
            cw = wide[c] * h
            for p, q in {'I': (((0.5, 0), (0.5, 1)),), 'V': (((0.08, 1), (0.5, 0)), ((0.5, 0), (0.92, 1))), 'X': (((0.1, 0), (0.9, 1)), ((0.1, 1), (0.9, 0)))}[c]:
                pts = [(x + u * cw, 43.6 + (v - 0.5) * h) for u, v in (p, q)]
                tube([(px * math.cos(a) + py * math.sin(a), -2.6, -px * math.sin(a) + py * math.cos(a)) for px, py in pts], 0.95, night2)
            x += cw
    rnd = random.Random(9)
    for i in range(24):
        a, r = rnd.random() * math.tau, 8 + 24 * math.sqrt(rnd.random())
        extrude(star_points(rnd.uniform(1.2, 2.6), 0.7), 0.8, pol, at=(r * math.cos(a), -1.8, r * math.sin(a)), rot=(0, rnd.uniform(0, 70), 0), bevel=0.15)
    # a sleeping moon and a sun between the figures
    crescent = [(11 * math.cos(t), 11 * math.sin(t)) for t in [math.radians(60 + i * 12) for i in range(21)]] + \
               [(4 + 9 * math.cos(t), 2 + 9 * math.sin(t)) for t in [math.radians(292 - i * 11.2) for i in range(21)]]
    extrude(crescent, 2.4, worked('#5A6E90', '#D8E6FA', '#FFFFFF', '#FFFFFF', metal=0.9, rough=0.14, coat=0.5), at=(-14, -2.4, 13), bevel=0.6)
    ball(1, pol, at=(15, -2, -15), scale=(6.4, 2.4, 6.4))
    for i in range(12):
        a = math.tau * i / 12
        extrude([(-1.4, 7.4), (1.4, 7.4), (0, 12.4 if i % 2 else 10.6)], 1.2, au, at=(15, -2, -15), rot=(0, math.degrees(a), 0), bevel=0.2)


def fx_rosequartz():
    def window(d, m, k):
        # a rose window: petals laid over one another, a ring of small lights
        for n, r, w in ((8, 47, 1.1), (8, 36, 1.0), (5, 22, 1.0)):
            for i in range(n):
                a = math.tau * (i + (0.5 if r == 36 else 0)) / n - math.pi / 2
                half = math.pi / n * 1.18
                pts = []
                for j in range(41):
                    t = j / 40 * 2 - 1
                    b = a + half * math.sin(t * math.pi / 2)
                    q = r * (0.34 + 0.66 * math.cos(t * math.pi / 2) ** 0.55)
                    pts.append((m + q * k * math.cos(b), m + q * k * math.sin(b)))
                d.line(pts, fill=255 if r > 30 else 215, width=max(1, int(w * k)), joint='curve')
                if r > 30:
                    d.line([(m + r * 0.42 * k * math.cos(a), m + r * 0.42 * k * math.sin(a)), (m + r * 0.86 * k * math.cos(a), m + r * 0.86 * k * math.sin(a))], fill=150, width=max(1, int(0.5 * k)))
        for i in range(16):
            a = math.tau * i / 16
            d.ellipse([m + 50.5 * k * math.cos(a) - 1.1 * k, m + 50.5 * k * math.sin(a) - 1.1 * k, m + 50.5 * k * math.cos(a) + 1.1 * k, m + 50.5 * k * math.sin(a) + 1.1 * k], fill=255)
    light_ring('rosequartz_halo', (0, -52), 55, window, '#FF6CA8', 1.7)

    def glint(d, m, k):
        for r, w, q in ((9, 1.0, 0), (9, 1.0, math.pi / 2), (4.6, 0.8, math.pi / 4), (4.6, 0.8, 3 * math.pi / 4)):
            c, s_ = math.cos(q), math.sin(q)
            d.polygon([(m + r * k * c, m + r * k * s_), (m - w * k * s_, m + w * k * c), (m - r * k * c, m - r * k * s_), (m + w * k * s_, m - w * k * c)], fill=255)
    light_ring('rosequartz_glint', (0, -52), 12, glint, '#FF8CC0', 2.4)


def scene_rosequartz(which):
    petals = rose_mats()
    rg = rose_gold()
    green = enamel('#1C9A54', '#07401F', '#74E0A0', 0.2)
    if which == 'xpetal':
        m = K.vcol(rough=0.2, coat=0.9, emit=0.22, rim='#FFE6F0', rim_strength=0.7)
        tint = ['#6E0232', '#B80E58', '#EC3E84', '#FF7EB2', '#FFB6D2', '#FFE4EE']

        def fn(u, v):
            x = (u - 0.5) * 2
            w = 21 * math.sin(math.pi * min(1, 0.07 + 0.72 * v ** 0.85)) ** 0.85
            z = 48 * v * (1 - 0.11 * abs(x) ** 2.4 * v - 0.05 * math.exp(-(x / 0.2) ** 2) * v)
            lip = max(0, v - 0.75) / 0.25
            y = 7 * x * x * (0.4 + v) - 6 * lip ** 2 - 5 * v + 0.5 * math.sin(x * 9) * v
            c = min(1, max(0, v * 0.96 + 0.05 * math.sin(x * 16) * (1 - v) - 0.10 * (1 - abs(x)) * (1 - v)))
            i = min(4, int(c * 5))
            a, b = K.lin(tint[i]), K.lin(tint[i + 1])
            q = c * 5 - i
            return (x * w, y, z), tuple(a[j] * (1 - q) + b[j] * q for j in range(3)) + (1.0,)
        o = K.surface(41, 40, fn, m, wrap=False)
        o.modifiers.new('s', 'SOLIDIFY').thickness = 1.0 * U
        for x0 in (-0.5, 0, 0.5):
            tube([(fn(0.5 + x0 * (0.2 + 0.7 * v) / 2, v)[0][0], fn(0.5 + x0 * (0.2 + 0.7 * v) / 2, v)[0][1] - 0.5, fn(0.5 + x0 * (0.2 + 0.7 * v) / 2, v)[0][2]) for v in (0.08, 0.3, 0.5, 0.74)], 0.5, rg, radii=[1.4, 1.0, 0.7, 0.2])
        return
    if which == 'xbud':
        for ring, (n, base, length, wide, lean, flare) in enumerate(((3, 1.2, 33, 9, 0.06, -0.10), (4, 3.0, 31, 11.5, 0.20, -0.22), (4, 4.6, 26, 12.5, 0.30, -0.16))):
            for i in range(n):
                petal(base, 360 * i / n + ring * 40 + 20, length, wide, petals[ring], lean, flare, cup=0.45, thick=0.9, at=(0, 0, 2))
        for i in range(5):
            petal(2.4, 72 * i + 10, 19, 4.6, green, 0.42, 0.24, cup=0.25, thick=0.8, at=(0, 0, -1))
        ball(1, green, at=(0, 0, 0), scale=(5.4, 5.4, 4.4))
        torus(4.0, 1.1, rg, at=(0, 0, -3.6))
        return
    path = [(0, 0, 0), (-7, 0, 14), (-4, 0, 28), (6, 0, 41), (4, 0, 53), (0, 0, 62)]
    tube(path, 2.1, green, radii=[1.5, 1.25, 1.1, 1.0, 0.95, 1.0])
    for i, p in enumerate(K.spline(path, 13)):
        if 0 < i < 12:
            x = 1 if i % 2 else -1
            crystal(5.4, 1.5, rg, at=(p[0], p[1] - 0.6, p[2]), rot=(0, x * 66, 0), sides=6, tip=0.85)
    tube([(q[0] + 2.7 * math.cos(i * 0.9), 2.7 * math.sin(i * 0.9), q[2]) for i, q in enumerate(K.spline(path, 46))], 0.55, rg)
    for x, z, a, l in ((-6, 16, -62, 25), (2, 34, 64, 27), (5, 48, -50, 17)):
        L.group(L.collect(lambda: (petal(0.5, 0, l, l * 0.34, green, 0.12, 0.3, cup=0.3, thick=0.8), tube([(0, -1.2, 1), (0, -4 - l * 0.02, l * 0.5), (0, -8.0, l * 0.86)], 0.55, rg, radii=[1.3, 0.9, 0.2]))), at=(x, -1, z), rot=(0, a, 0))


CAST = {'clockprince': clockprince, 'rosequartz': rosequartz}
FX = {'clockprince': fx_clockprince, 'rosequartz': fx_rosequartz}
SCENE = {'clockprince': (scene_clockprince, ('xdial', 'xhand'), 3.0),
         'rosequartz': (scene_rosequartz, ('xpetal', 'xbud', 'xstem'), 3.6)}
# what is seen small, behind others or for a moment may be coarser: 230 KB for a skin
QUALITY = {'rosequartz_outfit': 74, 'clockprince_wheel': 66, 'clockprince_xdial': 62, 'clockprince_cape': 76, 'clockprince_outfit': 70}
old_save = B.save
B.save = lambda img, name, quality=82: old_save(img, name, QUALITY.get(name.split('/')[-1], quality))
B.FACE.update({'clockprince': 'body', 'rosequartz': 'head'})
B.EXTRA |= {'outfit', 'lids', 'grin'}


def scene(who, names=()):
    make, all_, px = SCENE[who]
    for n in all_:
        if not names or n in names:
            B.shot(f'{who}_{n}', lambda n=n: make(n), px=px, samples=24, line=1.2, group_='buddy', quality=74, up=40)


def look(who, px):
    """Large, at 60 px as on the bench, and beside the best of the game."""
    img = B.whole(CAST[who](), px, 10)
    b = img.getbbox()
    img = img.crop(b)
    out = Image.new('RGB', (img.width + 200, img.height + 20), '#7a5236')
    out.paste(img, (10, 10), img)
    small = img.copy()
    small.thumbnail((60, 60), Image.LANCZOS)
    out.paste(small, (img.width + 40, 20), small)
    y = 100
    for o in ('emberpup', 'atlas', 'prismfox'):
        im = Image.open(os.path.join(rig.ASSETS, 'buddy', f'{o}_still.webp')).convert('RGBA')
        im.thumbnail((60, 60), Image.LANCZOS)
        out.paste(im, (img.width + 40, y), im)
        y += 70
    out.save(os.path.join(B.SCRATCH, f'look_{who}.png'))


if __name__ == '__main__':
    what, args = sys.argv[1], sys.argv[2:]
    B.BOXES = os.path.join(rig.ROOT, 'art', 'buddyskin_a.json')
    os.makedirs(B.SCRATCH, exist_ok=True)
    if what == 'effects':
        for who in args or FX:
            FX[who]()
    elif what == 'scene':
        scene(args[0], args[1:])
    elif what == 'look':
        look(args[0], float(os.environ.get('LOOK', 2.6)))
    else:
        # sharper where the 230 KB allow it: a skin is seen large when it is won
        B.PX = {'rosequartz': 5.4}.get(args[0] if args else '', 4.48)
        R.run('buddyskin_a', '../skins/_boxesA', CAST, {}, None)
