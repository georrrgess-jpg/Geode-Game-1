"""Buddy skins, first five: whole new figures on the rigs of pip, sprite, golem and sprocket (art/buddies2.py).

    python art/buddyskin_a.py look <id>            the whole figure and how it reads at 60 px, quick (LOOK=2.2 px a unit)
    python art/buddyskin_a.py parts <id> [part ...|rest] | still <id> | effects [id] | scene <id> [name ...] | boxes

Feet, size, tip and grip are the buddy's own; everything one sees is new. Pictures of the unlock scenes are named
<id>_x<name>, so that a skin is one group of files.
"""
import copy
import json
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


# ---------------------------------------------------------------- the golem of the sun temple (golem)
def sandstone(k=0):
    tone = (('#8A5A30', '#DDB074', '#F2D9A8'), ('#7A4C28', '#C99A5E', '#E6C48C'), ('#9C7044', '#EBCB94', '#FFF0CC'))[k]
    return worked(*tone, '#FFF2CC', rough=0.82, coat=0.0, relief='pebble', strength=0.3, wear=1.0, dirt=1.0, soot='#3E1C0C', scale=0.9)


def block(sx, sy, sz, mat, at=(0, 0, 0), rot=(0, 0, 0), seed=1, chip=1.5, taper=1.0):
    """A dressed stone whose edges the centuries have eaten."""
    import bmesh
    rnd = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=6, use_grid_fill=True)
    for v in bm.verts:
        far = [abs(abs(c) - 0.5) < 1e-4 for c in v.co]
        inset = 0
        if sum(far) >= 2:
            inset = rnd.uniform(0.25, 0.6) + (rnd.uniform(0.5, chip) if rnd.random() < 0.34 else 0)
        k = 1 - (1 - taper) * (v.co.z + 0.5)
        co = [v.co.x * sx * k, v.co.y * sy * k, v.co.z * sz]
        for i in range(3):
            if far[i] and sum(far) >= 2:
                co[i] -= math.copysign(inset, co[i])
        v.co = Vector(co) * U
    o = L.mesh_obj('block', bm, mat, True, 0.35, 2)
    o.modifiers['bevel'].angle_limit = math.radians(24)
    return L.place(o, at, rot)


def course(wide, deep, z, high, n, mats, seed, y=0.0, gap=0.7):
    """One course of masonry, its stones not all of one length."""
    rnd = random.Random(seed)
    cut = [0] + sorted((i + rnd.uniform(-0.16, 0.16)) / n for i in range(1, n)) + [1]
    box(wide - 3, deep - 3, high, rig.material('mortar', '#3A1C0C', rough=0.9), at=(0, y, z), bevel=0.5)
    for i in range(n):
        x0, x1 = (cut[i] - 0.5) * wide, (cut[i + 1] - 0.5) * wide
        block(x1 - x0 - gap, deep, high - gap, mats[(i + seed) % len(mats)], at=((x0 + x1) / 2, y, z), seed=seed * 10 + i)


GLYPHS = {
    'A': [[(-4, -4), (-4, 4), (4, 4), (4, -2), (-0.8, -2), (-0.8, 1)]],                      # a spiral
    'B': [[(-5, -4), (-5, -1), (-2, -1), (-2, 2), (2, 2), (2, -1), (5, -1), (5, -4)]],       # a stair up and down
    'C': [[(0, -5), (0, -2)], [(0, 5), (0, 2)], [(-5, 0), (-2, 0)], [(5, 0), (2, 0)], [(-1.4, -1.4), (-1.4, 1.4), (1.4, 1.4), (1.4, -1.4), (-1.4, -1.4)]],  # the sun
    'D': [[(-5, 2), (-2.5, 4), (0, 2), (2.5, 4), (5, 2)], [(-5, -3), (-2.5, -1), (0, -3), (2.5, -1), (5, -3)]],  # water
    'E': [[(-4, 4), (0, -4), (4, 4)], [(-1.6, 3.4), (1.6, 3.4)]],                              # a bird
}
#: where each stands: x, y, z, how far it is turned to the side, on what
PLACES = {'glyphB': ('B', -20, -23.6, 28.2, 0, 'body'), 'glyphC': ('C', 0.6, -25.4, 28.2, 0, 'body'), 'glyphD': ('D', 21, -23.6, 28.2, 0, 'body'),
          'glyphA': ('A', -48.5, -22.2, 39.5, 0, 'armL'), 'hand': ('E', 48.5, -22.2, 39.5, 0, 'armR')}


def glyph(key, mat, at, r=0.75, deep=0.0):
    x, y, z = at
    for line in GLYPHS[key]:
        tube([(x + a, y + deep, z + b) for a, b in line], r, mat, smooth=False)


def sungolem():
    f = start(16)
    fc = Face()
    au, pol = gold(0.2, 0.9, 'hammered', 0.10), polish()
    st = [sandstone(0), sandstone(1), sandstone(2)]
    blue = K.noisy(rig.material('turquoise', '#12B8AC', rough=0.28, coat=0.8), [(0.34, '#06645E'), (0.46, '#0FA79C'), (0.62, '#2AD6C4'), (0.8, '#A8FFF0')], scale=3.4, detail=6, distort=1.0, bump=0.2)
    lapis = enamel('#1D4FB8', '#0A1E5C', '#5E96F4', 0.2)
    coral = enamel('#E2452A', '#7A140A', '#FF9A78', 0.25)
    amber = tones('#FF8A12', '#A83A00', '#FFE09A', 0.7)
    groove = rig.material('groove', '#54290F', rough=0.9)
    hollow = rig.material('hollow', '#1C0E0A', rough=0.55)
    eye = L.ember_glow('#8CFFF0', '#00A89E', 1.0)
    dark = rig.material('dark', '#03262A', rough=0.1, coat=1.0)
    leafy = [enamel(c, d, l, 0.5) for c, d, l in (('#4E9A34', '#1E4A14', '#9AD862'), ('#3C8430', '#163C12', '#7CC452'))]
    with f.part('disc', (0, 20, 71), flat=True):
        # the sun he carries: rays long and short, rings of turquoise and lapis, a stone in the middle
        for i in range(24):
            a = 360 * i / 24
            r = math.radians(a)
            big = i % 2 == 0
            k = 31
            extrude([(-2.9, 0), (2.9, 0), (1.5 if big else 0.2, 7), (0, 14.5 if big else 8.5), (-1.5 if big else -0.2, 7)], 2.8, pol if big else coral, at=(k * math.sin(r), 22, 71 + k * math.cos(r)), rot=(0, a, 0), bevel=0.6)
        cyl(32.5, 5, au, at=(0, 21, 71), rot=(90, 0, 0), bevel=1.4)
        torus(31.4, 1.5, pol, at=(0, 18.4, 71), rot=(90, 0, 0))
        K.ring_plate([(29 * math.cos(q), 29 * math.sin(q)) for q in [math.tau * i / 96 for i in range(96)]], [(22.5 * math.cos(q), 22.5 * math.sin(q)) for q in [math.tau * i / 96 for i in range(96)]], 2.4, blue, at=(0, 18.6, 71), bevel=0.3)
        for i in range(12):
            q = math.tau * i / 12
            extrude(soft([(-2.6, -2.2), (2.6, -2.2), (0, 2.8)], 1), 1.6, pol, at=(25.8 * math.sin(q), 17.2, 71 + 25.8 * math.cos(q)), rot=(0, math.degrees(q), 0), bevel=0.4)
        torus(21.6, 1.2, au, at=(0, 18, 71), rot=(90, 0, 0))
        cyl(20.8, 3, lapis, at=(0, 19, 71), rot=(90, 0, 0), bevel=0.4)
        for i in range(8):
            q = math.tau * i / 8
            stone(2.2, 3.4, amber, pol, (15 * math.sin(q), 17, 71 + 15 * math.cos(q)), rot=(0, math.degrees(q), 0), claws=0)
    for s, n in ((-1, 'legL'), (1, 'legR')):
        with f.part(n, (s * 12, -2, 20)):
            block(17, 17, 13, st[1], at=(s * 12.5, -3, 15.5), seed=60 + s)
            block(20, 23, 5, st[2], at=(s * 13, -5, 6.8), seed=62 + s)
            box(22, 26, 4.6, au, at=(s * 13, -5.5, 2.3), bevel=1.4)
            for x in (-6, 0, 6):
                extrude(soft([(-2.2, -2), (2.2, -2), (0, 2.6)], 1), 1.4, blue, at=(s * 13 + x, -18.8, 2.4), bevel=0.3)
    with f.part('body', (0, 0, 22)):
        # a small temple in steps, his face in its gate
        course(70, 46, 28, 13, 3, st, 3)
        course(80, 50, 41, 13, 4, st, 5)
        course(78, 49, 54.5, 13, 4, [st[2], st[0], st[1]], 8)
        course(62, 40, 66.4, 10, 3, st, 12)
        course(46, 32, 75.6, 8.4, 3, [st[2], st[1], st[0]], 15)
        for z, w, d, r in ((21.6, 66, 44, 1.6), (34.8, 73, 48.6, 1.5), (61.6, 79, 50.4, 1.8), (71.6, 63, 41.4, 1.4), (80.2, 47, 33, 1.3)):
            box(w, d, r * 1.7, au, at=(0, 0, z), bevel=0.7)
        # the altar on top with a flame of amber
        block(24, 20, 6, st[0], at=(0, 0, 84), seed=77)
        lathe([(5, 86.6), (8.6, 88), (9.4, 90.6), (8.4, 91.2)], au)
        for x, y, h, a in ((0, -2, 13, 0), (-4, 0, 9.5, -16), (4.2, 0, 10, 15)):
            faceted(crystal(h, 3.2, amber[0], at=(x, y, 89), rot=(0, a, 0), tip=0.55), amber)
        # glyphs cut into the lowest course: dark until their turn comes
        for name, (key, x, y, z, _, on) in PLACES.items():
            if on == 'body':
                glyph(key, groove, (x, y + 0.2, z), 0.8)
        # stairs of turquoise down both flanks
        for s in (-1, 1):
            for i, (x, z) in enumerate(((34, 57.4), (31, 54), (34, 50.6))):
                box(4.4, 1.6, 2.4, blue if i % 2 == 0 else coral, at=(s * x, -25.2, z), bevel=0.4)
            for x, z in ((25.6, 66.6), (17.4, 75.8)):
                extrude(soft([(-3.6, -2.4), (3.6, -2.4), (0, 3)], 1), 1.8, blue, at=(s * x, -20.6 if x > 20 else -16.6, z), bevel=0.4)
        stone(3.4, 3.4, amber, pol, (0, -16.8, 75.6), claws=4)
        # the mask
        mask = soft([(-19, 15), (-14, 19), (14, 19), (19, 15), (20.5, 2), (16, -13), (9, -18.5), (-9, -18.5), (-16, -13), (-20.5, 2)], 2)
        extrude(mask, 9, gold(0.19, 0.9), at=(1, -25, 50), bevel=2.6, taper=0.95)
        extrude([(x * 0.86, z * 0.86) for x, z in mask], 3, pol, at=(1, -29.4, 50), bevel=1.3, taper=0.97)
        for x in (-8.2, 10.2):
            fc.above(lambda: torus(1, 0.13, au, at=(x, -31.4, 52), rot=(90, 0, 0), scale=(7.6, 8.4, 10)))
            ball(1, hollow, at=(x, -30.4, 52), scale=(7.4, 2.6, 8.2))
            fc.open(lambda: (ball(1, eye, at=(x, -32.0, 52), scale=(6.0, 2.2, 6.8)),
                             ball(1, dark, at=(x + 1.0, -33.6, 51.4), scale=(3.3, 1.3, 4.1)),
                             ball(1.7, fc.spark, at=(x - 0.8, -35, 54.0), detail=3),
                             ball(0.75, fc.spark, at=(x + 2.4, -34.9, 49.6), detail=3)))
        # brow and nose in one, like a stair
        fc.above(lambda: (extrude([(-17, 0), (-17, 4), (-10, 4), (-10, 6.4), (10, 6.4), (10, 4), (17, 4), (17, 0), (3.2, 0), (3.2, -9), (-3.2, -9), (-3.2, 0)], 3.2, au, at=(1, -32.0, 61.4), bevel=0.8),
                          stone(2.4, 2.4, amber, pol, (1, -34.0, 64.6), claws=0)))
        for s in (-1, 1):
            cyl(3.5, 1.8, coral, at=(1 + s * 14.6, -31.0, 41.8), rot=(90, 0, 0), bevel=0.5)
            torus(3.6, 0.6, pol, at=(1 + s * 14.6, -31.8, 41.8), rot=(90, 0, 0))
        tube([(-6.4, -32.2, 39.6), (-3, -32.6, 37.4), (1, -32.8, 36.6), (5, -32.6, 37.4), (8.4, -32.2, 39.6)], 1.15, hollow, radii=[0.6, 1, 1.1, 1, 0.6])
        # what grows in old walls
        rnd = random.Random(11)
        for bx, by, bz, n in ((-29, -14, 71.6, 7), (-34, -20, 62.4, 4), (27, -12, 71.8, 5), (20, -10, 80.8, 4)):
            for i in range(n):
                petal(0.3, rnd.uniform(-100, 100), rnd.uniform(6.5, 10.5), 1.9, leafy[i % 2], 0.85, 0.5, cup=0.3, n=7, thick=0.5, at=(bx + rnd.uniform(-2, 2), by, bz))
        tube([(-36, -25, 62), (-38, -27, 54), (-36.4, -26.6, 46), (-38.6, -26.4, 39)], 0.8, leafy[1])
        for i, (x, z) in enumerate(((-37.6, 57), (-37.6, 51), (-36.6, 46), (-38, 41))):
            ball(1, leafy[i % 2], at=(x + (2 if i % 2 else -2), -27.6, z), scale=(2.8, 0.8, 1.8), rot=(0, 40 if i % 2 else -40, 0), detail=3)
    with f.part('lids', (1, -31, 60)):
        for x in (-8.2, 10.2):
            fc.lid(x, -28.6, 52, 6.0, 6.8, hollow, eye, 1.7)
    with f.part('grin', (1, -32, 41)):
        fc.grin(1, -33.4, 39.4, 7.4, 4.6)
    for s, n in ((-1, 'armL'), (1, 'armR')):
        with f.part(n, (s * 38, -4, 60)):
            block(26, 27, 15, st[1 if s < 0 else 0], at=(s * 42, -4, 61), seed=81 + s, taper=0.9)
            box(28, 29, 2.6, au, at=(s * 42, -4, 53.6), bevel=0.8)
            block(18, 19, 6, st[2], at=(s * 42, -4, 71.4), seed=84 + s)
            stone(3.4, 3.4, amber, pol, (s * 42, -18.2, 61), claws=4)
            for x in (-8.6, 8.6):
                extrude(soft([(-2.4, -3), (2.4, -3), (0, 3.4)], 1), 1.6, blue, at=(s * 42 + x, -17.6, 61), bevel=0.4)
            block(20.5, 21, 23, st[0 if s < 0 else 2], at=(s * 48.5, -11, 40), seed=88 + s)
            box(23, 24, 3, au, at=(s * 48.5, -11, 28.4), bevel=1)
            box(17, 17, 5, groove, at=(s * 48.7, -11.4, 25.6), bevel=1)
            k = PLACES['glyphA' if s < 0 else 'hand']
            glyph(k[0], groove, (k[1], k[2] + 0.4, k[3]), 0.8)
            box(28, 26, 22, au, at=(s * 49, -12, 14), bevel=5.5)
            box(29, 10, 4.4, pol, at=(s * 49, -21, 21.4), bevel=1.6)
            for i in range(4):
                x = s * 49 - 9.6 + i * 6.4
                box(5.4, 5, 9, au, at=(x, -25.4, 10.4), bevel=2.0)
                ball(1, blue, at=(x, -27.6, 15.4), scale=(2.3, 1.6, 2.3), detail=3)
    with f.part('outfit', (0, -16, 82)):
        # a crest of feathers for feast days
        for i in range(9):
            a = -64 + i * 16
            r = math.radians(a)
            long = 27 - abs(i - 4) * 1.8
            c = ((coral, blue), (blue, lapis), (lapis, coral))[i % 3]
            g = L.collect(lambda: (extrude(soft([(-1.2, 0), (-4.4, long * 0.55), (-3.6, long * 0.86), (0, long), (3.6, long * 0.86), (4.4, long * 0.55), (1.2, 0)], 1), 1.3, c[0], bevel=0.4),
                                   extrude(soft([(-2.6, long * 0.62), (0, long * 0.94), (2.6, long * 0.62), (0, long * 0.5)], 1), 1.9, c[1], bevel=0.4),
                                   tube([(0, -0.9, 0), (0, -0.9, long * 0.8)], 0.55, pol)))
            L.group(g, at=(15 * math.sin(r), -15 + 0.15 * abs(i - 4), 78 + 9 * math.cos(r)), rot=(-7, a, 0))
        tube([(-24, -17.4, 76), (-15, -18.6, 85.5), (0, -19.2, 88.6), (15, -18.6, 85.5), (24, -17.4, 76)], 1.9, au)
        for i in range(-3, 4):
            stone(1.9, 1.9, amber if i % 2 else amber, pol, (i * 6.6, -20.8, 88 - i * i * 0.95), claws=0)
    with f.part('scarab', (0, -20, 98)):
        ball(1, blue, at=(0, -18, 98), scale=(4.6, 4, 3.6))
        ball(2.4, au, at=(4.4, -18.6, 98.4), detail=3)
        for s in (-1, 1):
            leaf([(0, 0), (-3 + s, 8), (-8 + s * 2, 13), (-12 + s, 11), (-9, 4)], [(-2, 2), (-6 + s, 7), (-8, 9)], amber, 0.9, at=(-1, -18 + s * 2, 100), rot=(0, s * 14, 0))
        for x in (-2.5, 0.5, 3):
            tube([(x, -20, 96), (x + 0.6, -21.6, 94)], 0.5, au)
        ball(0.7, fc.ink, at=(5.6, -20.4, 99), detail=2)
    f.point('tip', (50, -14, 3))
    return f


# ---------------------------------------------------------------- the deep diver (sprocket)
def canvas(dark, main, light):
    m = worked(dark, main, light, L_mix(light, '#FFFFFF', 0.4), rough=0.72, coat=0.08, relief='fine', strength=0.35, wear=0.5, dirt=0.9)
    return m


def deepdiver():
    f = start(26)
    fc = Face()
    au, pol = gold(0.2, 0.95, 'hammered', 0.08), polish()
    copper = worked('#6A1E08', '#D2602A', '#F08A4A', '#FFD8B0', metal=1, rough=0.2, coat=0.5, wear=0.9, dirt=0.85, soot='#0E4A44')
    suit = canvas('#05303A', '#127C86', '#3CC0BE')
    pad = canvas('#4A1A10', '#C4502C', '#FF9468')
    strap = hide('#6A3418', '#2C1206', '#B87038')
    wood = worked('#3E1606', '#A8501E', '#D87C38', '#FFC888', rough=0.35, coat=0.6, relief='grain', strength=0.3, wear=0.7, dirt=0.8)
    claw = enamel('#F0442E', '#8E0E12', '#FFA27C', 0.3)
    claw2 = enamel('#FF7A3E', '#B82A14', '#FFD0A0', 0.25)
    aqua = L.ember_glow('#B4F6EA', '#0E9CB4', 0.8)
    warm = L.ember_glow('#FFF6D0', '#FFB03A', 2.2)
    violet = enamel('#B04CF0', '#4A128E', '#F0B0FF', 0.16)
    pink = enamel('#FF9AD8', '#C83C92', '#FFE0F4', 0.3)
    white = pearl(emit=0.2)
    ink = fc.ink

    def sleeve(pts, r):
        limb(suit, pts, r)
        path = K.spline(pts, 6)
        for p, q in zip(path[1:-1], path[2:]):
            d = Vector(q) - Vector(p)
            t = torus(r * 1.0, r * 0.26, suit, at=tuple(p))
            t.rotation_mode = 'QUATERNION'
            t.rotation_quaternion = d.to_track_quat('Z', 'Y')

    with f.part('armL', (-9, -2, 51)):
        sleeve([(-10, -2, 50), (-21, -7, 43), (-26, -13, 34)], 4.6)
        torus(5.0, 1.7, pol, at=(-26, -13.4, 33.4), rot=(24, -20, 0))
        mitt(au, (-27, -15, 28), 6.6, 1, pol)
    with f.part('wheel', (0, 0, 13), flat=True):
        # a ship's helm is what he rolls on
        torus(9.6, 2.3, wood, at=(0, 0, 13), rot=(90, 0, 0), scale=(1, 1, 1.5))
        torus(9.6, 0.8, pol, at=(0, -3.0, 13), rot=(90, 0, 0))
        for i in range(8):
            a = math.tau * i / 8 + 0.2
            c, s_ = math.cos(a), math.sin(a)
            tube([(0, -0.6, 13), (9 * c, -0.6, 13 + 9 * s_)], 1.15, wood)
            tube([(10.6 * c, -0.6, 13 + 10.6 * s_), (12.6 * c, -0.6, 13 + 12.6 * s_), (14.4 * c, -0.6, 13 + 14.4 * s_)], 1.5, wood, radii=[0.7, 1.15, 0.8])
            ball(0.9, pol, at=(9.6 * c, -3.4, 13 + 9.6 * s_), detail=3)
        cyl(3.9, 7, au, at=(0, -1, 13), rot=(90, 0, 0), bevel=1)
        stone(1.9, 1.9, tones('#18D8D0', '#046A74', '#C8FFF6', 0.6), pol, (0, -5.2, 13), claws=0)
    with f.part('body', (0, 0, 26), under=('head',)):
        for y in (-7.4, 7.4):
            limb(au, [(0, y, 13), (0, y, 24), (0, y * 0.5, 31)], 2.3)
        ball(3.4, pol, at=(0, -9.4, 13), detail=4)
        smooth_lathe([(3, 24), (9, 25), (14, 28.5), (15.4, 34), (13.4, 40), (13.8, 45), (14.4, 50), (9, 55), (3, 56)], suit)
        for z, r in ((30.5, 14.9), (43.4, 13.5)):
            torus(r, 0.9, suit, at=(0, 0, z), rot=(4, 3, 0))
        # belt of lead, a big buckle
        torus(14.2, 2.3, strap, at=(0, 0, 37.6), scale=(1, 1, 1.25))
        for a in (-74, -44, 44, 74):
            r = math.radians(a)
            box(6.4, 3.4, 7.4, au, at=(16.0 * math.sin(r), -16.0 * math.cos(r), 37.4), rot=(0, 0, a), bevel=1.2)
        extrude(soft([(-5.4, -4.6), (5.4, -4.6), (5.4, 4.6), (-5.4, 4.6)], 2), 2.6, pol, at=(0, -16.4, 37.6), bevel=0.9)
        torus(2.6, 0.8, au, at=(0, -18, 37.6), rot=(90, 0, 0))
        tube([(0, -18.2, 41), (0, -18.2, 34.4)], 0.8, au)
        tube([(-2.8, -18.2, 36), (0, -18.2, 34.2), (2.8, -18.2, 36)], 0.75, au)
        # the brass collar, wide over the shoulders, bolted all round
        smooth_lathe([(17.4, 45.4), (18.4, 46.4), (17.6, 49), (14.4, 53), (11.6, 56.6), (11, 60), (6, 60)], au)
        torus(17.8, 1.3, pol, at=(0, 0, 46.2))
        torus(12.0, 1.9, copper, at=(0, 0, 58.4))
        for i in range(12):
            r = math.radians(-165 + 30 * i)
            ball(1.35, pol, at=(16.6 * math.sin(r), -16.6 * math.cos(r), 49.8), detail=3)
        for s in (-1, 1):
            limb(strap, [(s * 8.4, -13.8, 49), (s * 9.6, -14.6, 43), (s * 9.4, -14.6, 38)], 1.3)
            extrude(soft([(-2, -1.6), (2, -1.6), (2, 1.6), (-2, 1.6)], 1), 1.2, pol, at=(s * 9.6, -15.8, 43), bevel=0.4)
    with f.part('neck', (0, 0, 56)):
        for i in range(6):
            torus(8.6 - 0.3 * i, 1.7, copper if i % 2 else au, at=(-0.4 * i + 0.1 * i * i, 0, 57.4 + i * 2.6))
        # the hose that brings his air
        path = [(-2, 20, 80), (-17, 25, 74), (-23, 20, 60), (-15, 13, 46)]
        tube(path, 2.5, pad)
        for p, q in zip(K.spline(path, 13)[:-1], K.spline(path, 13)[1:]):
            t = torus(2.6, 0.75, au, at=tuple(p))
            t.rotation_mode = 'QUATERNION'
            t.rotation_quaternion = (Vector(q) - Vector(p)).to_track_quat('Z', 'Y')
    HX, HZ, HR = 3, 85, 22.5
    turned = dict(at=(HX, 0, HZ), rot=(3, 0, 2))

    def on(a, e, r=HR):
        """A place on the helmet: a to his left (degrees), e up."""
        a, e = math.radians(a), math.radians(e)
        return (r * math.sin(a) * math.cos(e), -r * math.cos(a) * math.cos(e), r * math.sin(e))

    def helmet():
        ball(HR, au, at=(0, 0, 0), detail=6)
        smooth_lathe([(16, -22), (17.6, -20.6), (16.8, -17), (15, -14)], copper)
        torus(17.2, 1.6, pol, at=(0, 0, -20.4))
        # seams and rivets
        tube([(0, -(HR + 0.2) * math.cos(math.radians(e)), (HR + 0.2) * math.sin(math.radians(e))) for e in range(44, 200, 6)], 1.1, copper)
        for i in range(18):
            e = 50 + i * 6.4
            for s in (-1, 1):
                ball(0.85, pol, at=(s * 2.4, -HR * math.cos(math.radians(e)), HR * math.sin(math.radians(e))), detail=2)
        # portholes at the sides, with their bars
        for a in (-86, 86):
            def port():
                torus(7.6, 2.0, copper, rot=(90, 0, 0))
                torus(7.8, 0.7, pol, at=(0, -1.8, 0), rot=(90, 0, 0))
                ball(1, aqua, scale=(7.2, 2.2, 7.2))
                for x in (-2.6, 2.6):
                    tube([(x, -2.0, -6.6), (x, -3.4, 0), (x, -2.0, 6.6)], 0.8, pol)
            L.group(L.collect(port), at=on(a, 2, HR - 0.6), rot=(0, 0, a))
        def face():
            # the great porthole and the face in its light
            ball(1, rig.material('hollow', '#04242C', rough=0.4), at=(0, -11.4, 0), scale=(16.4, 10.6, 16.0))
            ball(1, aqua, at=(0, -16.2, 0), scale=(15.4, 7.0, 15.2))
            torus(16.4, 3.3, copper, at=(0, -15.6, 0), rot=(90, 0, 0))
            torus(16.6, 1.0, pol, at=(0, -18.9, 0), rot=(90, 0, 0))
            torus(14.2, 0.7, pol, at=(0, -18.0, 0), rot=(90, 0, 0))
            for i in range(8):
                a = math.tau * (i + 0.5) / 8
                cyl(2.1, 2.4, pol, at=(17.6 * math.cos(a), -18.6, 17.6 * math.sin(a)), rot=(90, 0, 0), bevel=0.6)
                ball(0.9, au, at=(17.6 * math.cos(a), -20.0, 17.6 * math.sin(a)), detail=2)
            for x in (-6.0, 6.0):
                fc.open(lambda: (ball(1, ink, at=(x, -21.6, 1.6), scale=(4.2, 2.0, 5.9)),
                                 ball(1, rig.gem('sea', '#1E7CFF', glow=0.5), at=(x + 0.2, -22.9, -0.6), scale=(2.9, 1.0, 2.8)),
                                 ball(1.75, fc.spark, at=(x - 1.2, -24.0, 4.0), detail=3),
                                 ball(0.8, fc.spark, at=(x + 1.6, -24.0, -1.2), detail=3)))
            for s, x in ((-1, -6.2), (1, 6.2)):
                fc.above(lambda: tube([(x - s * 2.6, -21.0, 9.0), (x + s * 0.8, -20.8, 10.2), (x + s * 3.8, -19.6, 9.4)], 0.9, ink, radii=[0.9, 1.0, 0.4]))
            for x in (-10.6, 10.6):
                ball(1, fc.blush, at=(x * 0.98, -21.2, -4.2), scale=(2.7, 1.2, 1.7))
            tube([(-3.2, -22.4, -5.4), (0, -22.6, -7.2), (3.2, -22.4, -5.4)], 0.9, ink, radii=[0.5, 1.0, 0.5])
            # a shine on the glass
            tube([(-12.6, -21.0, 3.4), (-11.4, -21.8, 7.0), (-8.6, -21.8, 10.4)], 0.7, fc.spark, radii=[0.4, 1.0, 0.4])
        w = L.group(L.collect(face), at=(0, 0.6, -1.0))
        w.scale = (1.17, 1.0, 1.17)
        # his lamp
        L.group(L.collect(lambda: (
            smooth_lathe([(2.6, -5), (4.8, -4.4), (5.6, 0), (7.6, 4.2), (7.8, 5.6), (5, 5)], copper),
            torus(7.6, 1.1, pol, at=(0, 0, 5.4)), ball(1, warm, at=(0, 0, 4.6), scale=(6.6, 6.6, 3.4)))), at=on(26, 58, HR + 5.4), rot=(80, 0, 16))
        limb(au, [on(28, 64, HR - 1), on(27, 62, HR + 5)], 2.0)
        # the valve behind
        cyl(3.4, 5, copper, at=on(58, 44, HR + 1), rot=(-46, 0, 58), bevel=1)
        torus(3.4, 0.9, pol, at=on(58, 44, HR + 3.2), rot=(46, 0, 58))

    with f.part('head', (3, 0, 72)):
        L.group(L.collect(helmet), **turned)
    lidm = glow('#8FF0E6', 0.95, base='#8FF0E6')
    with f.part('lids', (3, -18, 94)):
        L.group(L.collect(lambda: [fc.lid(x * 1.17, -20.0, 0.9, 5.4, 7.5, lidm, w=1.6) for x in (-6.0, 6.0)]), **turned)
    with f.part('grin', (10, -20, 78)):
        L.group(L.collect(lambda: fc.grin(0, -22.4, -8.8, 5.8, 5.2)), **turned)

    # the friend: he sits on the helmet, holds on with all arms but one
    SA, SE = -38, 62
    top = Vector(on(SA, SE)).normalized()
    side = Vector((0, 0, 1)).cross(top).normalized()
    up = top.cross(side)

    def lay(turn, far, lift):
        """From the friend's seat over the brass: turn round him, how far (degrees)."""
        d = side * math.cos(turn) + up * math.sin(turn)
        k = math.radians(far)
        return tuple((top * math.cos(k) + d * math.sin(k)) * (HR + lift))

    def octo():
        for i, turn in enumerate((-2.75, -2.05, -1.35, -0.6, 0.35, 2.7)):
            pts = [lay(turn + 0.34 * math.sin(j * 1.15 + i), 7 + j * (6.6 if i % 2 else 5.7), 1.9 - 0.12 * j) for j in range(6)]
            end = lay(turn + 0.5, 7 + 5 * (6.6 if i % 2 else 5.7), 3.6)
            tube(pts + [end], 2.6, violet, radii=[1.25, 1.1, 0.95, 0.8, 0.62, 0.45, 0.3])
            for j in (2, 3, 4):
                ball(0.75, pink, at=lay(turn + 0.34 * math.sin(j * 1.15 + i) + 0.10, 7 + j * (6.6 if i % 2 else 5.7), 3.6 - 0.3 * j), detail=2)
        c = top * (HR + 7.6)
        g = L.collect(lambda: (
            ball(1, violet, at=(0, 0, 3.0), scale=(8.6, 8.0, 8.8), detail=5), ball(1, violet, at=(0, -0.4, -2.6), scale=(7.0, 6.6, 4.6)),
            [ball(1, pink, at=(x, y, z), scale=(r, r, r * 0.6), detail=3) for x, y, z, r in ((-4.4, -3.4, 9.2, 1.5), (0.6, -3.2, 11.0, 1.2), (4.6, -2.8, 9.0, 1.0))],
            [(ball(1, white, at=(x, -6.7, 1.6), scale=(3.1, 1.8, 3.5)), ball(1, ink, at=(x + 0.5, -8.1, 1.4), scale=(1.9, 0.9, 2.4)), ball(0.75, fc.spark, at=(x - 0.1, -9.0, 2.5), detail=2)) for x in (-3.5, 3.5)],
            [ball(1, pink, at=(x, -6.5, -2.0), scale=(1.5, 0.8, 0.9)) for x in (-5.4, 5.4)],
            tube([(-1.2, -7.6, -2.0), (0, -7.8, -2.8), (1.2, -7.6, -2.0)], 0.5, ink)))
        # he looks out at us, not where his friend looks
        L.group(g, at=tuple(c), rot=(-6, -14, -14))
    sx, sy, sz = Vector((HX, 0, HZ)) + top * HR
    with f.part('octo', (sx - 6, -8, sz - 1)):
        L.group(L.collect(octo), **turned)
    with f.part('octoarm', (sx - 11, sy - 4, sz + 5)):
        base = Vector((sx - 11, sy - 3, sz + 4))
        pts = [tuple(base + Vector(v)) for v in ((2, 0, -1), (-4, -1, 0), (-8.4, -2, 4), (-9.6, -2.4, 9.4), (-7.4, -2.4, 13), (-4.6, -2.4, 12), (-5.4, -2.4, 9.8))]
        tube(pts, 2.4, violet, radii=[1.25, 1.1, 0.95, 0.8, 0.65, 0.5, 0.35])
        for i, p in enumerate(K.spline(pts, 13)[3:9]):
            ball(0.8 - 0.05 * i, pink, at=(p[0] + 0.7, p[1] - 1.9 + 0.12 * i, p[2]), detail=2)
    with f.part('armR', (9, -3, 51)):
        sleeve([(10, -3, 50), (20, -10, 43), (30, -16, 46)], 4.4)
        torus(4.9, 1.7, pol, at=(30, -16.2, 45.8), rot=(0, 72, 0))
    for n, s in (('jawB', -1), ('jawA', 1)):
        with f.part(n, (36, -20, 47)):
            def jaw(s=s):
                # half of a great lobster's claw, edged with gold: shut, the two make a point
                if s > 0:
                    pts = [(-3.0, -3), (3.2, -3), (6.2, 8), (8.8, 18), (8.6, 28), (5.6, 38), (1.2, 47.5), (0.2, 38), (-1.4, 30), (0.2, 24), (-2.0, 18), (-2.4, 8)]
                else:
                    pts = [(-3.0, -3), (3.0, -3), (2.2, 10), (0.6, 18), (1.8, 25), (0.2, 31), (0.6, 38), (-1.2, 46.5), (-4.6, 37), (-6.6, 27), (-6.0, 15), (-3.8, 6)]
                extrude([(a, b) for a, b in soft(pts, 1)], 5.4 if s > 0 else 4.6, claw if s > 0 else claw2, bevel=1.9)
                for x, z in (((-1.2, 12), (-1.4, 17), (-0.4, 22), (0.0, 28), (0.2, 34)) if s > 0 else ((1.8, 8), (1.4, 13), (1.2, 19), (1.4, 25), (0.8, 32))):
                    ball(1.35, white, at=(x, -0.6, z), detail=3)
                back = [(x, -2.4, z) for x, z in (((4.6, 3), (7.6, 14), (7.7, 26), (4.9, 37), (1.4, 45)) if s > 0 else ((-3.4, 6), (-5.4, 15), (-5.7, 27), (-3.9, 37), (-1.2, 45)))]
                tube(back, 0.95, pol, radii=[1.1, 1, 1, 0.8, 0.4])
                for x, z, r in (((3.2, 10, 1.5), (4.6, 17, 1.8), (4.2, 25, 1.4)) if s > 0 else ((-2.4, 14, 1.2), (-2.6, 22, 1.3))):
                    ball(1, claw2 if s > 0 else claw, at=(x, -3.0, z), scale=(r, 0.8, r), detail=3)
            L.group(L.collect(jaw), at=(36, -20 - s * 1.7, 47), rot=(0, 42 + s * 13, 0))
            if s > 0:
                cyl(5.0, 9, au, at=(36, -20, 47), rot=(90, 0, 0), bevel=1.4)
                stone(2.6, 2.6, tones('#18D8D0', '#046A74', '#C8FFF6', 0.6), pol, (36, -25, 47), claws=0)
    with f.part('hand', (36, -22, 46)):
        mitt(au, (34.4, -25, 42.6), 6.6, -1)
    with f.part('outfit', (0, 0, 52)):
        # what the sea gave him: two strings of pearls, a star, a golden anchor
        for n_, z0, dip in ((17, 50.2, 3.0), (21, 46.6, 6.0)):
            for i in range(n_):
                r = math.radians(-96 + 192 * i / (n_ - 1))
                e = math.cos(r / 1.1) ** 2 if abs(r) < 1.6 else 0
                rad = 18.6 + (2.2 if dip > 4 else 0)
                ball(1.75 if i % 2 else 1.4, white, at=(rad * math.sin(r), -rad * math.cos(r), z0 - dip * e), detail=3)
        at = (0, -21.6, 34.6)
        tube([(at[0], at[1], at[2] + 6), (at[0], at[1], at[2] - 7)], 1.3, pol)
        tube([(-6.6, at[1], at[2] - 2.6), (-4.4, at[1], at[2] - 6.2), (0, at[1], at[2] - 7.8), (4.4, at[1], at[2] - 6.2), (6.6, at[1], at[2] - 2.6)], 1.3, pol)
        tube([(-3.6, at[1], at[2] + 3), (3.6, at[1], at[2] + 3)], 1.1, pol)
        torus(2.0, 0.8, pol, at=(0, at[1], at[2] + 7.4), rot=(90, 0, 0))
        extrude(soft(star_points(6.4, 2.9), 1), 2.6, claw2, at=(-14.4, -16.8, 51.6), rot=(-18, 12, -40), bevel=1.1)
        ball(1.4, pol, at=(-15.2, -18.6, 52), detail=3)
    f.point('tip', (36 + 47 * math.sin(math.radians(42)), -20, 47 + 47 * math.cos(math.radians(42))))
    return f


# ---------------------------------------------------------------- the first spark (pip)
def white_gold(rough=0.13, dirt=0.55, relief=None):
    """Nearly white, warm in the light, with a red glow caught in its grooves."""
    return worked('#C4AA98', '#FFF3E4', '#FFFDF8', '#FFFFFF', metal=0.55, rough=rough, coat=0.7, wear=0.7, dirt=dirt, relief=relief, strength=0.1, soot='#8A3A2A')


FIRE = ('#FFF6D0', '#FFD25A', '#FF8A22', '#FF3A1E', '#E0102E', '#8E0638')


def flame_mat(emit=0.85):
    return K.vcol(rough=0.35, coat=0.3, emit=emit, rim='#FFE0A0', rim_strength=0.5)


def ramp(q, cols=FIRE):
    q = min(0.9999, max(0, q)) * (len(cols) - 1)
    i = int(q)
    a, b = K.lin(cols[i]), K.lin(cols[i + 1])
    return tuple(a[j] * (1 - q + i) + b[j] * (q - i) for j in range(3)) + (1.0,)


def tongue(mat, base, height, wide, lean=0.0, wave=0.0, phase=0.0, hot=0.0, deep=0.6):
    """A tongue of living light: broad and pale below, thin and crimson above, and never straight."""
    bx, by, bz = base

    def fn(u, v):
        a = math.tau * u
        r = wide * (math.sin(math.pi * min(1, (0.16 + 0.84 * v) ** 0.8)) ** 0.85 + 0.02) * (1 - 0.35 * v)
        x = lean * v ** 1.6 + wave * math.sin(v * 4.6 + phase) * v
        rib = 1 + 0.07 * math.sin(a * 5 + v * 7 + phase)
        q = v * 1.02 + 0.10 * math.sin(a * 3 + v * 9 + phase) * v - hot
        return (bx + x + r * rib * math.sin(a), by - r * rib * math.cos(a) * deep, bz + height * v), ramp(q)
    return K.surface(36, 30, fn, mat)


def shell(ac, ec, da, de, r, mat, rim=None, centre=(0, 0, 45), thick=1.8, power=3.4, w=0.8):
    """A plate of armour lying round a ball: middle at angle ac (0 is the front), height ec, and how far each way (degrees)."""
    cx, cy, cz = centre

    def at(x, y, k=0.0):
        a, e = math.radians(ac + da * x), math.radians(ec + de * y)
        return (cx + (r + k) * math.sin(a) * math.cos(e), cy - (r + k) * math.cos(a) * math.cos(e), cz + (r + k) * math.sin(e))

    def edge(u):
        c, s_ = math.cos(math.tau * u), math.sin(math.tau * u)
        q = (abs(c) ** power + abs(s_) ** power) ** (-1 / power)
        return c * q, s_ * q

    def fn(u, v):
        x, y = edge(u)
        return at(x * v, y * v, 0.9 * (1 - v ** 6)), None
    o = K.surface(64, 14, fn, mat, caps=False)
    o.modifiers.new('s', 'SOLIDIFY').thickness = thick * U
    if rim:
        tube([at(*edge(i / 64), 0.5) for i in range(65)], w, rim)
    return o


def spark_star(r, inner, n, depth, mat, at, rot=(0, 0, 0), bevel=0.4):
    return extrude(star_points(r, inner, n) if n != 5 else star_points(r, inner), depth, mat, at=at, rot=rot, bevel=bevel)


def firstspark():
    f = start(20)
    fc = Face()
    wg, wg2 = white_gold(), white_gold(0.18, 0.8, 'fine')
    bright = worked('#B89A60', '#FFE9B0', '#FFF6DA', '#FFFFFF', metal=1, rough=0.08, coat=0.7, wear=0.5, dirt=0.2, soot='#8A2A10')
    core = K.noisy(rig.material('core', '#FF3A1E', rough=0.4, emit='#FF3A1E', emit_strength=1.0), [(0.30, '#C00A28'), (0.44, '#FF2E1C'), (0.56, '#FF8A22'), (0.70, '#FFE08A')], scale=2.6, detail=4, distort=1.4, emit=1.5)
    hot = L.ember_glow('#FFF2B8', '#FF4A12', 1.25)
    red = tones('#FF1E2C', '#8A0018', '#FFA08A', 0.75)
    space = K.noisy(rig.material('space', '#1C0618', rough=0.12, coat=1.0), [(0.34, '#1A0524'), (0.48, '#4A0A3A'), (0.60, '#A01A40'), (0.74, '#F0583A')], scale=1.3, detail=5, distort=1.3)
    lamp = glow('#FFD06A', 1.25, base='#FFD06A')
    rosy = glow('#FF4A4A', 1.1, base='#FF4A4A')
    iris = rig.gem('iris', '#FF5A1E', glow=0.9)
    fire = flame_mat()

    # two long tails of light at his back
    for s, n in ((-1, 'tailL'), (1, 'tailR')):
        with f.part(n, (s * 10, 20, 52)):
            for k, (long, w, bend, z0) in enumerate(((52, 9.5, 16, 60), (40, 7, 26, 52), (30, 5.5, 9, 48))):
                def fn(u, v, s=s, long=long, w=w, bend=bend, z0=z0, k=k):
                    a = math.tau * u
                    r = w * (math.sin(math.pi * min(1, 0.22 + 0.78 * v)) ** 0.8 + 0.015)
                    x = s * (13 + 9 * k * 0.4 + bend * math.sin(v * 1.7) + 7 * v * v * math.sin(v * 6 + k))
                    z = z0 - long * v * 0.98 + 12 * v ** 3
                    return (x + r * math.cos(a) * 0.9, 21 + 2 * k + 0.34 * r * math.sin(a), z + r * 0.42 * math.cos(a) * s), ramp(0.12 + 0.88 * v + 0.05 * math.sin(a * 3 + v * 8))
                K.surface(30, 34, fn, fire)
    # his hair: two walls of flame, one behind the other
    with f.part('flameB', (0, 8, 68)):
        for x, h, w, l, p in ((-19, 27, 8.5, -11, 0.4), (-9, 37, 9.5, -6, 1.6), (3, 43, 11, 2, 2.7), (14, 35, 9.5, 8, 0.9), (22, 24, 7.5, 11, 2.0)):
            tongue(fire, (x, 11, 62 - abs(x) * 0.3), h, w, l, 3.0, p, hot=-0.10)
    with f.part('flameA', (0, 0, 70)):
        for x, h, w, l, p in ((-15, 21, 7.0, -7, 2.4), (-5.5, 30, 8.0, -4, 0.2), (6.5, 33, 8.6, 5, 1.4), (16, 20, 6.4, 8, 3.0)):
            tongue(fire, (x, 2, 66 - abs(x) * 0.25), h, w, l, 2.4, p, hot=0.16)
    # the wheels that go round him, each cut in its own way
    for i, (n, r, teeth, spokes, m, m2) in enumerate((('cogA', 9.6, 10, 5, wg, bright), ('cogB', 6.4, 8, 0, red[0], bright), ('cogC', 8.2, 12, 4, bright, wg), ('cogD', 7.0, 9, 3, wg, bright), ('cogE', 9.0, 14, 6, bright, wg), ('cogF', 6.0, 7, 0, red[0], bright))):
        a = math.tau * i / 6 + 0.35
        c = (47 * math.sin(a), 24, 57 + 47 * math.cos(a))
        with f.part(n, c, flat=True):
            flat_gear(r, teeth, 3.4, m, c, hole=0.58 if spokes else 0.5, spokes=spokes, bevel=0.6)
            torus(r * 0.66, 0.6, m2, at=(c[0], c[1] - 1.8, c[2]), rot=(90, 0, 0))
            ball(1, hot, at=(c[0], c[1] - 1.2, c[2]), scale=(r * 0.25, 1.6, r * 0.25))
    for s, n in ((-1, 'legL'), (1, 'legR')):
        with f.part(n, (s * 12, 0, 20)):
            ball(4.6, core, at=(s * 11.6, 0, 18), detail=4)
            ball(1, wg, at=(s * 13, -5, 7.4), scale=(9.4, 14, 7.4))
            ball(1, core, at=(s * 13, -5, 5.0), scale=(9.0, 13.6, 3.6))
            extrude(soft([(-9, 0), (9, 0), (9, 2.8), (-9, 2.8)], 1), 25, wg2, at=(s * 13, -5.5, 0.4), bevel=1.1)
            lathe([(6.4, 9), (8.8, 13.4), (8.2, 15.4), (6.0, 14.2)], wg, at=(s * 12.6, -1, 0))
            torus(8.6, 0.8, bright, at=(s * 12.6, -1, 13.9))
            # wings at the heel, and a star on the toe
            for k in range(3):
                extrude(soft([(0, -1.6), (9 - k * 1.8, 1.2 + k), (0.4, 1.8)], 1), 1.3, bright if k % 2 == 0 else wg, at=(s * 20.4, -1 + k, 8.5 + k * 3.2), rot=(0, 0 if s > 0 else 180, 0), bevel=0.3)
            spark_star(4.0, 1.5, 5, 1.4, bright, (s * 13, -18.4, 8.0), (-38, 0, 0))
    with f.part('body', (0, 0, 24)):
        ball(28.6, core, at=(0, 0, 45), detail=6)
        # petals of white gold hold the fire: it shines through every seam
        for i in range(6):
            shell(-150 + 60 * i, -46, 27.6, 31, 29.4, wg, bright)
        for a in (-104, 104, -152, 152):
            shell(a, 14, 22, 24.6, 29.4, wg, bright)
        for a in (-54, 0, 54, 108, 162, -108):
            shell(a, 64, 25, 18, 29.4, wg, bright)
        # each petal has a line of light and a jewel
        for i in range(1, 5):
            a = math.radians(-150 + 60 * i)
            if abs(-150 + 60 * i) > 40:
                e = math.radians(-34)
                stone(2.6, 3.4, red, bright, (31.4 * math.sin(a) * math.cos(e), -31.4 * math.cos(a) * math.cos(e), 45 + 31.4 * math.sin(e)), rot=(32, 0, math.degrees(a)), claws=0)
            else:
                e = math.radians(-46)
                spark_star(5.4, 1.7, 4, 1.4, bright, (31.0 * math.sin(a) * math.cos(e), -31.0 * math.cos(a) * math.cos(e), 45 + 31.0 * math.sin(e)), (44, 0, math.degrees(a)), bevel=0.4)
        # shoulders of three feathers
        for s in (-1, 1):
            for k in range(3):
                ball(1, wg if k % 2 == 0 else bright, at=(s * (27.0 + 2.4 * k), -5, 55.4 - 4.6 * k), scale=(7.6, 7.4, 3.1), rot=(0, s * (26 + 13 * k), 0))
            stone(2.4, 2.4, red, bright, (s * 29.6, -12.2, 53.4), rot=(0, 0, s * 26), claws=0)
        # the face: the sky before there were stars, and a few that came early
        torus(1, 0.135, wg, at=(0, -19.4, 54), rot=(72, 0, 0), scale=(25.0, 21.6, 24))
        ball(1, space, at=(0, -16.4, 54), scale=(24.6, 18.4, 20.6), rot=(-16, 0, 0))
        fc.above(lambda: (torus(1, 0.045, bright, at=(0, -23.4, 54), rot=(70, 0, 0), scale=(24.8, 21.4, 30)),))
        for x, z, r in ((-20, 58, 0.7), (-16, 66.4, 0.5), (-1, 70.6, 0.7), (18, 65, 0.55), (21.6, 55, 0.7), (-20.6, 49, 0.45), (0.8, 63.6, 0.5), (14, 40.4, 0.5), (-12.6, 39.6, 0.6)):
            zz = z - 54
            y = -16.6 + zz * 0.26 - 18.4 * math.sqrt(max(0.05, 1 - (x / 24.8) ** 2 - (zz / 20.6) ** 2))
            ball(r, lamp, at=(x, y - 0.3, z), detail=3)
        fc.eye(-9.4, -31.5, 54.4, 8.3, 10.6, iris)
        fc.eye(10.4, -31.5, 54.4, 8.3, 10.6, iris)
        for s, x in ((-1, -9.6), (1, 10.6)):
            fc.above(lambda: tube([(x - s * 3.6, -32.4, 68.6), (x + s * 0.6, -32.2, 69.9), (x + s * 5.6, -29.8, 67.6)], 1.2, lamp, radii=[1.0, 1.1, 0.4]))
        for x in (-18.4, 19.6):
            ball(1, rosy, at=(x, -28.8 if x < 0 else -28.2, 44.2), scale=(3.4, 1.4, 1.9))
        tube([(-3.4, -33.8, 43.2), (0.8, -34.4, 40.8), (5.2, -33.8, 43.0)], 1.1, lamp, radii=[0.6, 1.1, 0.6])
        # a circlet: the star of his birth, and two rays each way
        def circlet():
            for s in (-1, 1):
                for k, (x, z, a, h) in enumerate(((8, 0.6, 15, 10.5), (15.5, -3.2, 32, 8), (21.6, -8.6, 48, 6))):
                    extrude(soft([(-3.0, -2.6), (3.0, -2.6), (0, h)], 1), 2.0, wg if k % 2 == 0 else bright, at=(s * x, 2.0 + 0.35 * k * k * 2.2, z), rot=(0, s * a, 0), bevel=0.5)
            tube([(-24, 6.4, -12.4), (-16, 2.6, -5.8), (-8, 0.8, -2.2), (0, 0, -1), (8, 0.8, -2.2), (16, 2.6, -5.8), (24, 6.4, -12.4)], 1.5, bright)
            spark_star(9.4, 3.2, 4, 2.6, bright, (0, -1.4, 2.6), bevel=0.7)
            stone(3.0, 3.0, red, wg, (0, -3.4, 2.6), claws=0)
        L.group(L.collect(circlet), at=(0, -20.4, 74.4), rot=(-14, 0, 0))
    with f.part('spark', (0, -31, 24.6)):
        # the first of all sparks sits in his chest
        torus(8.6, 1.5, bright, at=(0, -29.8, 24.6), rot=(66, 0, 0))
        torus(7.0, 0.7, wg, at=(0, -30.8, 24.4), rot=(66, 0, 0))
        g = L.collect(lambda: (spark_star(8.6, 2.6, 4, 2.0, hot, (0, 0, 0), bevel=0.6), spark_star(5.6, 2.2, 4, 2.2, hot, (0, -0.4, 0), (0, 45, 0), bevel=0.6), ball(2.8, glow('#FFFFFF', 3, base='#FFFFFF'), at=(0, -1.4, 0), detail=4)))
        L.group(g, at=(0, -32, 24.4), rot=(-24, 0, 0))
    with f.part('lids', (0, -31, 66)):
        for x in (-9.4, 10.4):
            fc.lid(x, -31.5, 54.4, 8.3, 10.6, rig.material('night', '#2A0820', rough=0.3, coat=0.6), lamp, 2.0)
    with f.part('grin', (1, -33, 44)):
        fc.grin(1, -34.8, 41.6, 6.8, 5.8)
        tube([(-6.4, -35.4, 43.6), (1, -36.0, 43.2), (8.4, -35.4, 43.6)], 0.9, lamp, radii=[0.7, 1, 0.7])

    def gaunt(x, y, z, thumb):
        mitt(wg, (x, y, z), 7.3, thumb, bright)
        ball(1, hot, at=(x, y - 7.2, z + 1.6), scale=(2.0, 0.9, 2.0), detail=3)
    with f.part('armL', (-27, -8, 40)):
        ball(5.0, core, at=(-29, -10, 39.6), detail=4)
        limb(core, [(-28, -10, 39), (-36, -14, 33), (-37, -18, 25)], 3.0)
        lathe([(4.4, -6), (5.6, -5), (6.6, 4), (8.6, 7.4), (7.4, 7.8), (4.8, 5)], wg, at=(-36.8, -16.8, 27.6), rot=(18, 6, 0))
        torus(8.0, 0.8, bright, at=(-36.2, -14.6, 34.6), rot=(18, 6, 0))
        gaunt(-37, -20, 19.4, 1)
    with f.part('armR', (27, -8, 41)):
        ball(5.0, core, at=(29, -10, 40), detail=4)
        limb(core, [(28, -10, 39), (36, -14, 33), (44, -18, 37)], 3.0)
        lathe([(4.4, -6), (5.6, -5), (6.4, 3), (8.2, 6), (7.0, 6.4), (4.8, 4)], wg, at=(41.4, -17, 35.4), rot=(0, 62 + 180, 0))
        torus(7.6, 0.8, bright, at=(36.4, -16.4, 32.6), rot=(0, 62, 0))
    with f.part('hammer', (50, -20, 40)):
        # the haft: red glass with a thread of fire, held in white gold
        cyl(2.5, 74, core, at=(50, -20, 42))
        for i in range(2):
            tube([(50 + 2.9 * math.cos(t * 0.7 + i * math.pi), -20 + 2.9 * math.sin(t * 0.7 + i * math.pi), 47 + t * 1.42) for t in range(23)], 0.7, bright)
        lathe([(0.4, -6), (2.8, 0), (3.6, 3), (2.4, 5.6), (4.0, 7.4), (3.4, 10)], wg, at=(50, -20, 0))
        for z in (28, 45, 78):
            torus(3.3, 1.2, wg, at=(50, -20, z))
        # the head: a young star between two jaws of white gold
        ball(8.4, core, at=(50, -20, 87), detail=5)
        torus(9.6, 1.5, wg, at=(50, -20, 87), rot=(90, 0, 0))
        torus(9.6, 1.1, bright, at=(50, -20, 87), rot=(0, 0, 0))
        lathe([(7.4, 6.4), (6.4, 8), (6.0, 9.6), (8.4, 11), (9.6, 12.4), (9.6, 15.6), (8.4, 17)], wg, at=(50, -20, 87), rot=(0, 90, 0))
        torus(9.6, 0.8, bright, at=(64, -20, 87), rot=(0, 90, 0))
        lathe([(7.6, 5.4), (6.0, 7.6), (4.8, 9.4)], wg, at=(50, -20, 87), rot=(0, -90, 0))
        for a, h, w in ((-90, 21, 3.8), (-66, 14, 2.8), (-114, 14, 2.8)):
            faceted(crystal(h, w, red[0], at=(50 + 7 * math.sin(math.radians(a)), -20, 87 + 7 * math.cos(math.radians(a))), rot=(0, a, 0), tip=0.7), red)
        spark_star(6.6, 1.9, 4, 2.0, hot, (50, -28.6, 87), bevel=0.5)
        spark_star(6.2, 2.0, 4, 2.0, bright, (50, -20, 101), bevel=0.5)
    with f.part('hand', (50, -22, 40)):
        gaunt(50, -24, 39, -1)
    with f.part('outfit', (0, -20, 36)):
        # a sash cut from the night, with the first constellation on it
        night = velvet('#0C0A2E', '#28206E', '#6A5CD0')

        def band(u, v):
            a = math.radians(-66 + 132 * u)
            e = math.radians(4 - 62 * u + 9 * math.sin(u * math.pi) + (v - 0.5) * 17)
            r = 33.4
            return (r * math.sin(a) * math.cos(e), -r * math.cos(a) * math.cos(e), 45 + r * math.sin(e))
        K.surface(60, 6, lambda u, v: (band(u, v), None), night, wrap=False).modifiers.new('s', 'SOLIDIFY').thickness = 1.2 * U
        for v in (0, 1):
            tube([band(i / 40, v) for i in range(41)], 0.95, bright)
        dots = [band(u, v) for u, v in ((0.08, 0.6), (0.24, 0.3), (0.38, 0.7), (0.56, 0.36), (0.72, 0.7), (0.9, 0.4))]
        dots = [(x * 1.03, y * 1.03, 45 + (z - 45) * 1.03) for x, y, z in dots]
        tube(dots, 0.45, lamp, smooth=False)
        for i, p in enumerate(dots):
            ball(1.5 if i % 2 else 1.1, lamp, at=p, detail=3)
    f.point('tip', (67, -20, 87))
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


def fx_sungolem():
    def rays(d, m, k):
        for i in range(32):
            a = math.tau * i / 32
            long, w = ((58, 1.9), (44, 1.2), (51, 1.5), (44, 1.2))[i % 4]
            r0 = 34 if i % 2 == 0 else 36
            c, s_ = math.cos(a), math.sin(a)
            d.polygon([(m + r0 * k * c - w * k * s_, m + r0 * k * s_ + w * k * c), (m + long * k * c, m + long * k * s_), (m + r0 * k * c + w * k * s_, m + r0 * k * s_ - w * k * c)], fill=255)
        for r, w in ((31.5, 1.3), (62, 0.5)):
            d.ellipse([m - r * k, m - r * k, m + r * k, m + r * k], outline=230, width=max(1, int(w * k)))
    light_ring('sungolem_halo', (0, -70), 65, rays, '#FFAE1E', 1.5)
    # the glyphs, when their turn has come: the same lines, full of light
    fig = CAST['sungolem']()
    for name, (key, x, y, z, _, on) in PLACES.items():
        cx, cy = fig.see((x, y, z))
        ax = math.cos(math.radians(16))

        def draw(d, m, k):
            for line in GLYPHS[key]:
                d.line([(m + a * ax * k, m - b * k) for a, b in line], fill=255, width=int(1.7 * k), joint='curve')
        light_ring(f'sungolem_{name}', (cx, cy), 9, draw, '#FF9A12', 3.0, blur=1.0, quality=66)


def scene_sungolem(which):
    # the crest of a dune, blown by the wind, laid across the stage
    m = K.vcol(rough=0.9, coat=0.0, bump=0.12, bump_scale=60)
    low, mid, high = (K.lin(c) for c in ('#A85A22', '#E8A450', '#FFDFA0'))

    def fn(u, v):
        x = (u - 0.5) * 210
        y = -58 + 74 * v
        top = 13 * math.exp(-((x + 4) / 46) ** 2) + 5 * math.exp(-((x - 70) / 26) ** 2) + 4 * math.exp(-((x + 78) / 24) ** 2)
        ripple = 0.9 * math.sin(y * 0.95 + 1.6 * math.sin(x * 0.07) + x * 0.10) * (1 - 0.6 * v)
        z = top * math.sin(math.pi * min(1, 0.15 + v * 0.62)) - 10 * (1 - v) ** 2 + ripple
        q = min(1, max(0, 0.35 + ripple * 0.32 + 0.35 * v))
        a, b, c = (low, mid, q * 2) if q < 0.5 else (mid, high, q * 2 - 1)
        return (x, y, z), tuple(a[i] * (1 - c) + b[i] * c for i in range(3)) + (1.0,)
    K.surface(260, 120, fn, m, wrap=False)


def fish(d, m, k, r, turn, big, way=1, fill=255):
    """One fish of light on a ring, its nose along the ring."""
    def at(u, v):
        a = turn + way * u / r
        q = r + v
        return (m + q * k * math.cos(a), m + q * k * math.sin(a))
    n = 14
    top = [at(big * (1 - 2 * i / n), 0.34 * big * math.sin(math.pi * (i / n) ** 0.8)) for i in range(n + 1)]
    low = [at(big * (1 - 2 * i / n), -0.34 * big * math.sin(math.pi * (i / n) ** 0.8)) for i in range(n, -1, -1)]
    d.polygon(top + low, fill=fill)
    d.polygon([at(-0.8 * big, 0), at(-1.6 * big, 0.5 * big), at(-1.35 * big, 0), at(-1.6 * big, -0.5 * big)], fill=fill)
    x, y = at(0.55 * big, 0.06 * big)
    q = 0.11 * big * k
    d.ellipse([x - q, y - q, x + q, y + q], fill=0)


def fx_deepdiver():
    def shoal(d, m, k):
        for n, r, big, off in ((9, 50, 4.6, 0.0), (11, 42, 3.2, 0.3), (7, 57, 2.6, 0.5)):
            for i in range(n):
                fish(d, m, k, r + 1.6 * math.sin(i * 2.4), math.tau * i / n + off, big * (1 + 0.16 * math.sin(i * 1.7)), 1, 255 if r != 57 else 190)
        for i in range(26):
            a, r = i * 2.39996, 36 + (i * 7.3) % 25
            q = 0.5 + (i % 3) * 0.35
            x, y = m + r * k * math.cos(a), m + r * k * math.sin(a)
            d.ellipse([x - q * k, y - q * k, x + q * k, y + q * k], outline=200, width=max(1, int(0.35 * k)))
    light_ring('deepdiver_halo', (3, -72), 62, shoal, '#1FD8E0', 1.6)

    # a bubble of air: a thin bright rim, a window of light, nothing in the middle
    n = 180
    out = Image.new('RGBA', (n, n))
    d = ImageDraw.Draw(out)
    c = n / 2
    for i in range(80, 0, -1):
        q = i / 80
        d.ellipse([c - 82 * q, c - 82 * q, c + 82 * q, c + 82 * q], fill=(150, 240, 255, int(26 + 190 * max(0, q - 0.72) ** 1.5 * 5)))
    d.arc([14, 14, n - 14, n - 14], 185, 290, fill=(255, 255, 255, 235), width=9)
    d.arc([18, 18, n - 18, n - 18], 20, 90, fill=(210, 255, 255, 190), width=7)
    d.ellipse([46, 40, 74, 62], fill=(255, 255, 255, 240))
    out = out.filter(ImageFilter.GaussianBlur(1.6)).resize((36, 36), Image.LANCZOS)
    for name, x, y in (('bubA', 20, -92), ('bubB', 24, -88), ('bubC', 17, -90)):
        B.painted(f'deepdiver_{name}', out, [x - 5, y - 5, 10, 10], (x, y), 80)

    # the beam of his lamp, to the right
    k = 1.6
    w, h = int(150 * k), int(90 * k)
    m = Image.new('L', (w, h))
    px = m.load()
    for x in range(w):
        u = x / w
        half = 0.07 + 0.40 * u
        for y in range(h):
            v = abs(y / h - 0.5) / half
            if v < 1:
                px[x, y] = int(235 * (1 - v ** 2.2) * (1 - u) ** 1.15 * min(1, u * 14 + 0.3))
    out = Image.new('RGBA', (w, h), (255, 240, 190, 0))
    out.putalpha(m)
    B.painted('deepdiver_halobeam', out, [20, -107 - 45, 150, 90], (20, -107), 60)

    # what rises behind him: the shape of something very large
    k = 1.2
    n = int(170 * k)
    m = Image.new('L', (n * 2, n * 2))
    d = ImageDraw.Draw(m)
    q = 2 * k

    def arm(pts, r0):
        s = K.spline([(x, 0, z) for x, z in pts], 60)
        for i, p in enumerate(s):
            r = r0 * (1 - i / len(s)) ** 0.8 + 1.0
            d.ellipse([(p[0] + 85 - r) * q, (p[2] + 85 - r) * q, (p[0] + 85 + r) * q, (p[2] + 85 + r) * q], fill=255)
    d.ellipse([(85 - 34) * q, (85 - 72) * q, (85 + 34) * q, (85 + 6) * q], fill=255)
    d.ellipse([(85 - 27) * q, (85 - 26) * q, (85 + 27) * q, (85 + 22) * q], fill=255)
    for s in (-1, 1):
        arm([(s * 14, 4), (s * 44, 14), (s * 66, -6), (s * 62, -40), (s * 74, -54), (s * 80, -40)], 12)
        arm([(s * 12, 8), (s * 40, 34), (s * 66, 34), (s * 78, 14), (s * 72, 2)], 11)
        arm([(s * 8, 8), (s * 22, 44), (s * 46, 62), (s * 62, 58), (s * 58, 48)], 11)
        arm([(s * 3, 8), (s * 6, 44), (s * 20, 74), (s * 32, 76)], 10)
        # eyes: two cold slits
        d.polygon([((85 + s * 7) * q, (85 - 14) * q), ((85 + s * 21) * q, (85 - 22) * q), ((85 + s * 19) * q, (85 - 12) * q), ((85 + s * 11) * q, (85 - 9) * q)], fill=0)
    m = m.resize((n, n), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.0))
    out = Image.new('RGBA', (n, n), (2, 20, 38, 0))
    out.putalpha(m)
    B.painted('deepdiver_xshade', out, [-85, -85, 170, 170], (0, 0), 50)


def scene_deepdiver(which):
    """The bed of the sea: two banks of coral with a bare place between them."""
    sand = worked('#3A6068', '#8FB4A4', '#D8E8C8', '#F4FFE8', rough=0.9, coat=0, relief='pebble', strength=0.4, wear=0.5, dirt=0.8)
    rock = worked('#16323E', '#3C6470', '#6C9CA0', '#B4DCD4', rough=0.8, coat=0.1, wear=0.8, dirt=0.9)
    colours = [enamel(c, d, l, 0.4) for c, d, l in (('#FF5E6C', '#96163A', '#FFB4A8'), ('#FFA23A', '#A84A08', '#FFE09A'), ('#B85CF4', '#4E1A98', '#ECB8FF'), ('#2ED8B8', '#08685E', '#B4FFE8'))]
    rnd = random.Random(4)

    def fan(at, h, mat, r, seed, spread=0.6):
        q = random.Random(seed)

        def grow(p, a, l, r, deep):
            e = (p[0] + l * math.sin(a), p[1] + q.uniform(-2, 2), p[2] + l * math.cos(a))
            tube([p, tuple((p[i] + e[i]) / 2 + (q.uniform(-1, 1) if i != 1 else 0) for i in range(3)), e], r, mat, radii=[1.1, 1, 0.9])
            if deep:
                for s in (-1, 1):
                    grow(e, a + s * spread * q.uniform(0.5, 1.1), l * q.uniform(0.66, 0.86), r * 0.8, deep - 1)
            else:
                ball(r * 1.15, mat, at=e, detail=3)
        grow(at, q.uniform(-0.15, 0.15), h, r, 3)
    ball(1, sand, at=(0, 24, -9), scale=(130, 40, 11), detail=6)
    for x, z, w in ((-88, 0, 20), (-68, -2, 14), (86, 0, 21), (64, -3, 13), (-104, 4, 16), (106, 4, 18)):
        hewn(w, 14, w * 0.62, rock, at=(x, 16, z), n=24, seed=int(x) + 300, rough=0.06)
    fan((-84, 6, 8), 13, colours[0], 2.3, 3)
    fan((90, 6, 8), 14, colours[1], 2.4, 8)
    fan((-62, 0, 2), 7, colours[1], 1.5, 5, 0.8)
    fan((66, 0, 2), 7.4, colours[2], 1.6, 12, 0.8)
    for x0, z0, mat, hs in ((-101, 8, colours[2], (30, 22, 15)), (74, 4, colours[3], (24, 17, 11)), (105, 8, colours[0], (26, 34, 17))):
        for i, h in enumerate(hs):
            lathe([(2.6, 0), (3.0, h * 0.5), (4.0, h - 1), (4.4, h), (3.2, h), (2.4, h - 4)], mat, at=(x0 + i * 7.4 - 7, 4 + i % 2 * 5, z0 - 3))
    for x, y, r, a in ((-46, -8, 4.6, 12), (50, -10, 4.0, 40)):
        extrude(soft(star_points(r, r * 0.45), 1), 1.8, colours[1], at=(x, y, 0.5), rot=(-62, 0, a), bevel=0.8)
    for i in range(16):
        x = rnd.choice((-1, 1)) * rnd.uniform(34, 100)
        ball(rnd.uniform(1.2, 2.8), rock if i % 3 else pearl(), at=(x, rnd.uniform(-10, 4), rnd.uniform(-1.4, 0.6)), scale=(1.3, 1, 0.7), detail=3)


#: the figures of the sky: what stands where, and which star is joined to which
SKY = {
    'hammer': ([(0, -9), (0, -2), (0, 5), (-6, 5), (-6, 9), (7, 9), (7, 5)], [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6), (6, 2)]),
    'rose': ([(0, -9), (0, -1), (-6, 3), (-5, 9), (0, 6), (5, 9), (6, 3), (4, -5)], [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6), (6, 1), (0, 7)]),
    'sun': ([(6, 0), (3, 5.2), (-3, 5.2), (-6, 0), (-3, -5.2), (3, -5.2), (9.5, 0), (-9.5, 0), (0, 9.5), (0, -9.5)], [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 0), (0, 6), (3, 7)]),
    'fish': ([(9, 0), (4, 5), (-3, 4), (-6, 0), (-3, -4), (4, -5), (-10, 5), (-10, -5)], [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 0), (3, 6), (6, 7), (7, 3)]),
    'crown': ([(-8, -5), (-9, 6), (-4, 0), (0, 9), (4, 0), (9, 6), (8, -5)], [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6), (6, 0)]),
    'heart': ([(0, -8), (-8, 1), (-6, 7), (0, 4), (6, 7), (8, 1)], [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 0)]),
}


def star_dot(d, x, y, r, fill=255):
    d.polygon([(x, y - r * 2.4), (x + r * 0.5, y - r * 0.5), (x + r * 2.4, y), (x + r * 0.5, y + r * 0.5), (x, y + r * 2.4), (x - r * 0.5, y + r * 0.5), (x - r * 2.4, y), (x - r * 0.5, y - r * 0.5)], fill=fill)
    d.ellipse([x - r * 0.8, y - r * 0.8, x + r * 0.8, y + r * 0.8], fill=fill)


def figure(d, m, k, name, cx, cy, turn, big):
    dots, lines = SKY[name]
    c, s_ = math.cos(turn), math.sin(turn)
    pts = [(m + k * (cx + big * (x * c + y * s_)), m + k * (cy + big * (x * s_ - y * c))) for x, y in dots]
    for a, b in lines:
        d.line([pts[a], pts[b]], fill=220, width=max(1, int(0.8 * k)))
    for i, (x, y) in enumerate(pts):
        star_dot(d, x, y, (1.25 if i % 3 == 0 else 0.9) * k)


def fx_firstspark():
    def sky(d, m, k):
        for r, w, q in ((66, 0.5, 200), (41, 0.45, 150)):
            d.ellipse([m - r * k, m - r * k, m + r * k, m + r * k], outline=q, width=max(1, int(w * k)))
        for i, name in enumerate(('hammer', 'rose', 'sun', 'fish', 'crown', 'heart')):
            a = math.tau * i / 6
            figure(d, m, k, name, 53.5 * math.sin(a), -53.5 * math.cos(a), a, 0.98)
            b = a + math.tau / 12
            star_dot(d, m + 53 * k * math.sin(b), m - 53 * k * math.cos(b), 1.0 * k, 220)
    light_ring('firstspark_halo', (0, -56), 70, sky, '#FF8A2E', 1.7)

    def ring(d, m, k):
        # four and twenty stars, as many as it took to wake him
        d.ellipse([m - 47 * k, m - 47 * k, m + 47 * k, m + 47 * k], outline=190, width=max(1, int(0.7 * k)))
        for i in range(24):
            a = math.tau * i / 24
            star_dot(d, m + 47 * k * math.cos(a), m + 47 * k * math.sin(a), (1.3 if i % 4 == 0 else 0.75) * k)
    light_ring('firstspark_haloring', (0, -57), 52, ring, '#FF4A2A', 1.6)

    def sign(d, m, k):
        figure(d, m, k, 'heart', 0, 0, 0, 1.25)
    light_ring('firstspark_halosign', (-47, -84), 15, sign, '#FF7A3A', 2.4)

    # a galaxy, seen from above
    import numpy as np
    n = 400
    y, x = np.mgrid[0:n, 0:n] / (n / 2) - 1
    r = np.hypot(x, y) + 1e-6
    a = np.arctan2(y, x)
    rnd = np.random.default_rng(3)
    grain = np.asarray(Image.fromarray((rnd.random((50, 50)) * 255).astype('uint8')).resize((n, n), Image.BICUBIC)) / 255.0
    fine = np.asarray(Image.fromarray((rnd.random((130, 130)) * 255).astype('uint8')).resize((n, n), Image.BICUBIC)) / 255.0
    arm = 0.5 + 0.5 * np.cos(2 * (a - 3.4 * np.log(r + 0.06)) + 1.6 * (grain - 0.5))
    arm2 = 0.5 + 0.5 * np.cos(4 * (a - 3.4 * np.log(r + 0.06)) + 0.8)
    light = (arm ** 2.2 * 0.95 + arm2 ** 3 * 0.25) * np.exp(-1.9 * r) * (0.45 + 0.9 * grain * fine * 2) * 1.5 + 1.1 * np.exp(-(r / 0.13) ** 2) + 0.5 * np.exp(-(r / 0.3) ** 2)
    light *= np.clip((1 - r) / 0.25, 0, 1)
    stops = np.array([0, 0.12, 0.34, 0.62, 1.0])
    cols = np.array([[255, 250, 225], [255, 214, 120], [255, 96, 50], [214, 24, 84], [96, 40, 200]], float)
    rgb = np.stack([np.interp(r, stops, cols[:, i]) for i in range(3)], -1)
    hot = np.clip(light - 0.55, 0, 1)[..., None]
    rgb = rgb * (1 - hot) + 255 * hot
    alpha = np.clip(light * 1.25, 0, 1) * 255
    out = Image.fromarray(np.dstack([rgb, alpha]).astype('uint8'), 'RGBA')
    d = ImageDraw.Draw(out)
    for i in range(210):
        q = 0.12 + 0.8 * rnd.random()
        b = 3.4 * math.log(q + 0.06) + (math.pi if i % 2 else 0) + rnd.normal() * 0.32
        px, py, z = n / 2 * (1 + q * math.cos(b)), n / 2 * (1 + q * math.sin(b)), 0.6 + rnd.random() ** 3 * 1.7
        d.ellipse([px - z, py - z, px + z, py + z], fill=(255, 240, 214, int(150 + 105 * rnd.random())))
    out = out.resize((280, 280), Image.LANCZOS)
    B.painted('firstspark_xgalaxy', out, [-125, -125, 250, 250], (0, 0), 36)


CAST = {'clockprince': clockprince, 'rosequartz': rosequartz, 'sungolem': sungolem, 'deepdiver': deepdiver, 'firstspark': firstspark}
FX = {'clockprince': fx_clockprince, 'rosequartz': fx_rosequartz, 'sungolem': fx_sungolem, 'deepdiver': fx_deepdiver, 'firstspark': fx_firstspark}
SCENE = {'clockprince': (scene_clockprince, ('xdial', 'xhand'), 3.0),
         'rosequartz': (scene_rosequartz, ('xpetal', 'xbud', 'xstem'), 3.6),
         'sungolem': (scene_sungolem, ('xdune',), 2.6),
         'deepdiver': (scene_deepdiver, ('xreef',), 2.6)}
# what is seen small, behind others or for a moment may be coarser: 230 KB for a skin
QUALITY = {'sungolem_disc': 72, 'sungolem_body': 78, 'rosequartz_outfit': 74, 'clockprince_wheel': 66, 'clockprince_xdial': 62, 'clockprince_cape': 76, 'clockprince_outfit': 70,
           'firstspark_body': 76, 'firstspark_hammer': 74, 'firstspark_outfit': 70, 'firstspark_flameB': 74, 'firstspark_lids': 70, 'firstspark_still': 74}
old_save = B.save
B.save = lambda img, name, quality=82: old_save(img, name, QUALITY.get(name.split('/')[-1], quality))
B.FACE.update({'clockprince': 'body', 'rosequartz': 'head', 'sungolem': 'body', 'deepdiver': 'head', 'firstspark': 'body'})
B.EXTRA |= {'outfit', 'lids', 'grin', 'scarab', 'octoarm'}

old_aura = B.aura


def aura(who, fig):
    """What wanders round a figure casts no glow of its own, for the glow stands still; its fire does."""
    B.show(fig, set())
    calm = copy.copy(fig)
    calm.parts = {('body_' + n if n.startswith('flame') else n): p for n, p in fig.parts.items() if not n.startswith('cog')}
    old_aura(who, calm)


B.aura = aura


def scene(who, names=()):
    make, all_, px = SCENE[who]
    for n in all_:
        if not names or n in names:
            B.shot(f'{who}_{n}', lambda n=n: make(n), px=px, samples=24, line=1.2, group_='buddy', quality=74, up=40)
            if n == 'xdune':
                # it goes on past both edges, and runs out into the sand before it
                path = os.path.join(rig.ASSETS, 'buddy', f'{who}_{n}.webp')
                img = Image.open(path).convert('RGBA')
                w, h = img.size
                fade = Image.new('L', (1, h))
                for y in range(h):
                    fade.putpixel((0, y), int(255 * max(0, min(1, (0.80 - y / h) / 0.42))))
                img.putalpha(ImageChops.multiply(img.getchannel('A'), fade.resize((w, h))))
                img = img.crop((8, 0, w - 8, h))
                img.save(path, 'WEBP', quality=76, method=6)
                b = json.load(open(B.BOXES))[f'{who}_{n}']['box']
                B.note(f'{who}_{n}', [round(b[0] + 8 / px, 2), b[1], round(b[2] - 16 / px, 2), b[3]])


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
        B.PX = {'rosequartz': 5.4, 'sungolem': 4.9, 'deepdiver': 4.9, 'firstspark': 4.7}.get(args[0] if args else '', 4.48)
        R.run('buddyskin_a', '../skins/_boxesA', CAST, {}, None)
