"""Three rare buddies, built on buddies2.py: lamplighter (a firefly on night watch), barnaby (a tortoise under a
workbench) and quill (a magpie with a jeweller's glass). Commands: see buddies_run.py.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import buddies2 as B  # noqa: E402
from buddies2 import (Face, brass, enamel, hide, limb, mitt, on_egg, egg_profile, soft, start, star_points, steel, ER, EH)  # noqa: E402
from buddies2 import (K, L, rig, ball, box, crystal, cyl, extrude, gear, glow, lathe, rivet, set_gem, smooth_lathe, torus, tube, worked)  # noqa: E402

B.EXTRA.update({'curl', 'dim'})


def walnut(grain='x', light=False):
    a = ('#5C2F17', '#B06A34', '#DC9A58', '#F6C88A') if light else ('#45200F', '#8E4E26', '#C07E44', '#E8B070')
    return worked(*a, rough=0.36, coat=0.55, grain=grain, wear=0.7, dirt=0.5)


def at_group(fn, at, rot=(0, 0, 0)):
    return L.group(L.collect(fn), at=at, rot=rot)


# ---------------------------------------------------------------- lamplighter: a firefly in a watchman's coat
def lantern(br, pale, light, core):
    """Hangs from (0,0,0): ring, roof, four posts, a burning crystal, base."""
    torus(3.2, 1.1, pale, at=(0, 0, -2.6), rot=(90, 0, 0))
    lathe([(1.2, -5), (3.4, -6), (3.2, -8), (6.4, -10), (10.6, -14.4), (10.8, -16), (9.4, -16.4)], br)
    lathe([(8.6, -16), (8.2, -16.2), (8.2, -34), (8.6, -34)], light)
    crystal(13.5, 4.2, core, at=(0, -8.4, -32), sides=6, tip=0.55)
    for a in range(-90, 270, 60):
        r = math.radians(a + 30)
        x, y = 9.2 * math.cos(r), 9.2 * math.sin(r)
        tube([(x, y, -15), (x, y, -35)], 1.0, br)
    torus(9.0, 0.8, pale, at=(0, 0, -25.4))
    lathe([(9.6, -34), (10.8, -35), (10.6, -37.6), (7, -39.6), (2.4, -40.4), (1.6, -43), (0.2, -43.6)], br)


def lamplighter():
    f = start(18)
    fc = Face()
    br, pale = brass(0.18, 0.5), brass(0.12, 0.25)
    coat = hide('#24508F', '#0B1C42', '#5C93DC')
    cape = hide('#2F64AC', '#102A5A', '#78B0F0')
    lining = hide('#D8542C', '#7A1E0C', '#FF9A60')
    face = worked('#D9923C', '#FFD88C', '#FFE8B4', '#FFFFFF', rough=0.38, coat=0.5, wear=0.1, dirt=0.35)
    shell = enamel('#8E2A20', '#3E0C0C', '#E0694A', 0.14)
    glove = hide('#8A4A24', '#42200E', '#C8824A')
    iris = rig.gem('iris', '#E0761A', glow=0.5)
    belly = L.ember_glow('#FFDE78', '#FF8C10', 1.15)
    light = L.ember_glow('#FFD468', '#FF9414', 1.15)
    flame = glow('#FFFBE4', 2.0, base='#FFF3C0')
    gauze = K.fresnel('#E8A84C', '#FFF6DC', emit=0.34, rough=0.12, metal_=0.1, blend=0.5, mid='#FFD894')

    for s, n in ((-1, 'wingL'), (1, 'wingR')):
        with f.part(n, (s * 7, 9, 47), flat=True):
            for ln, wd, a, z in ((52, 12.5, 27, 48), (38, 9.5, -14, 43)):
                def wing(ln=ln, wd=wd):
                    pts = soft([(0, -2.4), (ln * 0.35, -wd * 0.72), (ln * 0.78, -wd), (ln, -wd * 0.35), (ln * 0.96, wd * 0.5), (ln * 0.6, wd), (ln * 0.25, wd * 0.6), (0, 2.4)], 3)
                    extrude(pts, 1.5, gauze, bevel=0.4)
                    tube([(x, -0.6, z) for x, z in pts], 0.95, br, closed=True)
                    for q in (-0.55, 0.0, 0.5):
                        tube([(ln * 0.06, -1.1, 0), (ln * 0.4, -1.3, wd * q * 0.8), (ln * (0.8 if q else 0.93), -1.1, wd * q * 1.1)], 0.62, br, radii=[1.3, 1, 0.5])
                at_group(wing, (s * 6, 10 if s > 0 else 11, z), (0, -a if s > 0 else 180 + a, 0))
    with f.part('tails', (0, 8, 38)):
        for s in (-1, 1):
            extrude(soft([(s * 1, 6), (s * 12, 5), (s * 19, -14), (s * 23, -32), (s * 13, -25), (s * 4, -15)], 2), 3, coat, at=(0, 9, 35), rot=(12, 0, 0), bevel=1.2)
            tube([(s * 13.5, 7.0, 36), (s * 18.6, 10, 22), (s * 22.4, 13.2, 4.6)], 1.15, br)
    with f.part('bodylight', (0, 2, 26)):
        # the firefly's own lamp: rings of light under the hem
        ball(1, belly, at=(0, 1, 19), scale=(12.8, 12.8, 15.5))
        for z, r in ((26, 12.1), (19, 13.0), (12.4, 11.6)):
            torus(r, 1.15, shell, at=(0, 1, z))
        ball(2.6, br, at=(0, 1, 3.2), scale=(1, 1, 1.2), detail=4)
    with f.part('body', (0, 0, 28)):
        # the coat stands open in front: two panels, so it is no bell
        def panel(u, v):
            a = math.radians(24 + 312 * u) - math.pi / 2
            z = 15 + 37 * v
            cut = 10 * max(0, 1 - min(u, 1 - u) * 7) * (1 - v) ** 1.5
            r = 10.6 + 8.6 * (1 - v) ** 1.7 + 2.0 * math.sin(math.pi * v) + 0.8 * math.sin(a * 6) * (1 - v)
            return (r * math.cos(a), r * math.sin(a), z + cut), None
        K.surface(70, 26, panel, coat, wrap=False, caps=False)
        for u in (0.0, 1.0):
            tube([panel(u, k / 12)[0] for k in range(13)], 1.25, br)
        tube([panel(k / 60, 0)[0] for k in range(61)], 1.35, br)
        ball(1, lining, at=(0, 0.6, 40), scale=(10.6, 9.4, 16))
        torus(11.4, 2.0, hide('#5A2C14', '#2A1208', '#A8683A'), at=(0, 0, 36.6))
        box(7.4, 3, 6.4, br, at=(0, -12.2, 36.6), bevel=1.2)
        set_gem(2.1, 2.1, rig.gem('sap', '#2F86F0', glow=0.7), pale, at=(0, -14, 36.6), claws=0)
        for s in (-1, 1):
            for z in (31, 25):
                a = math.radians(-90 + s * (30 + (31 - z) * 0.8))
                r = 13.2 + (36 - z) * 0.32
                rivet(pale, (r * math.cos(a), r * math.sin(a), z), 1.6)
        # the short watchman's cape
        def capelet(u, v):
            a = u * math.tau
            r = 9 + 9.8 * v ** 0.8 + 0.9 * math.sin(a * 7) * v
            return (r * math.cos(a) * 1.06, r * math.sin(a), 57.5 - 14.5 * v ** 1.5), None
        K.surface(84, 16, capelet, cape, caps=False)
        tube([capelet(i / 72, 1)[0] for i in range(72)], 1.25, br, closed=True)
        torus(10.6, 3.0, lining, at=(0, -1, 57.0))
        set_gem(3, 3, rig.gem('sap2', '#2F86F0', glow=0.7), pale, at=(0, -13.8, 55.4), claws=0)
    with f.part('armL', (-13, -2, 52)):
        limb(coat, [(-13, -2, 51), (-23, -7, 44), (-26, -13, 35)], 3.9)
        torus(4.9, 1.7, br, at=(-26, -13, 34.6), rot=(24, 0, 0))
        mitt(glove, (-26.6, -15, 29.6), 5.9, 1)
    with f.part('feelers', (0, -4, 88)):
        for s in (-1, 1):
            p = [(s * 6, -5, 88), (s * 9, -7, 97), (s * 17, -9, 101.5), (s * 24, -10, 97.5)]
            tube(p, 1.35, shell, radii=[1.3, 1.05, 0.9, 0.7])
            ball(3.5, light, at=(s * 25, -10, 94.6), detail=4)
            torus(2.1, 0.8, br, at=(s * 24.6, -10, 97.3), rot=(0, s * 30, 0))
    with f.part('head', (0, 0, 60)):
        ball(1, face, at=(0, -1, 73), scale=(22, 19, 18.5))
        prof = [(math.cos(math.radians(a)) * 1.045, math.sin(math.radians(a)) * 1.045) for a in range(6, 91, 6)]
        lid = L.collect(lambda: (lathe(prof, shell), torus(1.04, 0.062, br, at=(0, 0, 0.09))))
        for o in lid:
            o.scale = (22, 20, 19)
        L.group(lid, at=(0, 0.6, 73.4), rot=(-33, 0, 0))
        for s in (-1, 1):
            # two amber moons on the shell
            ball(1, light, at=(s * 11.4, -8.4, 88.2), scale=(3.4, 2.2, 1.9), rot=(-42, s * 26, 0))
        fc.eye(-8.8, -16.6, 72, 7.6, 9.8, iris)
        fc.eye(10.0, -16.6, 72, 7.6, 9.8, iris)
        for x, s in ((-8.8, -1), (10.0, 1)):
            tube([(x - 4.6, -20.6, 83.2 + s * 1.6 * -1), (x, -21.4, 84.0), (x + 4.6, -20.6, 83.2 + s * 1.6 * -1 * -1 * -1)], 0.95, fc.ink, radii=[0.6, 1.1, 0.6])
        for x, y in ((-16.4, -13.8), (14.6, -14.6)):
            ball(1, fc.blush, at=(x, y, 63.0), scale=(3.4, 1.6, 2.2))
        fc.smile(0.6, -19.4, 61.4, 4.8, 1.1)
    skin = face
    with f.part('lids', (0, -17, 82)):
        fc.lid(-8.8, -16.6, 72, 7.6, 9.8, skin)
        fc.lid(10.0, -16.6, 72, 7.6, 9.8, skin)
    with f.part('grin', (0.6, -19, 62)):
        fc.grin(0.6, -20, 60.6, 5.4, 5.2)
    tilt = 9
    hand = (33, -17, 46)
    def on_pole(h):
        a = math.radians(tilt)
        return hand[0] + h * math.sin(a), hand[1], hand[2] + h * math.cos(a)
    hook = (17.4, 0, 42.4)
    a = math.radians(tilt)
    hang = (hand[0] + hook[0] * math.cos(a) + hook[2] * math.sin(a), hand[1], hand[2] - hook[0] * math.sin(a) + hook[2] * math.cos(a))
    with f.part('armR', (13, -2, 52)):
        limb(coat, [(13, -2, 51), (22, -9, 44), (30, -15, 45)], 3.9)
        torus(4.9, 1.7, br, at=(29, -14.6, 44.8), rot=(0, 72, 20))
    with f.part('pole', hand):
        def pole():
            lathe([(2.4, -38), (2.7, -20), (2.3, 0), (2.4, 34)], walnut('z'))
            lathe([(0.4, -43), (2.6, -42), (3.4, -38), (3.0, -34), (2.4, -33)], br)
            for z in (13, 17, 33):
                torus(2.6, 1.0, pale, at=(0, 0, z))
            tube([(0, 0, 33), (0, 0, 46), (5, 0, 53.5), (13, 0, 52.4), (17.6, 0, 46), (17.4, 0, 42.6)], 2.0, br, radii=[1.25, 1.1, 1, 0.95, 0.85, 0.7])
            tube([(0.4, 0, 40), (6, 0, 41), (9.4, 0, 45), (7, 0, 48), (4.8, 0, 45.6)], 1.2, pale, radii=[1.1, 1, 0.8, 0.7, 0.6])
            ball(3.0, pale, at=(0, 0, 36), detail=4)
            set_gem(1.7, 1.7, rig.gem('sap3', '#2F86F0', glow=0.7), pale, at=(0, -3, 36), claws=0)
        at_group(pole, hand, (0, tilt, 0))
    with f.part('lantern', hang):
        at_group(lambda: lantern(br, pale, light, flame), hang)
    with f.part('dim', hang):
        # turned down for the night
        low = rig.material('low', '#7A4A22', rough=0.25, coat=0.8, emit='#C05A10', emit_strength=0.18)
        at_group(lambda: lantern(br, pale, low, glow('#FF9A3C', 1.0)), hang)
    with f.part('hand', hand):
        mitt(glove, (hand[0] - 0.4, hand[1] - 2, hand[2] - 0.8), 6.0, -1)
    with f.part('outfit', (0, 0, 88)):
        # the nightcap he should have taken off
        wool = [hide('#FFF0D2', '#C89A5C', '#FFFFFF'), hide('#D8433A', '#7A1512', '#FF9A80')]
        path = [(0, 0, 0), (-1, 1, 10), (-8, 2, 19), (-20, 2, 20), (-29, 1, 11), (-31, 0, 1)]
        pts = K.spline(path, 23)
        rad = [17.5, 17, 16.2, 15.2, 14.2, 13.2, 12.2, 11.2, 10.3, 9.5, 8.8, 8.1, 7.4, 6.8, 6.2, 5.7, 5.2, 4.7, 4.2, 3.8, 3.3, 2.9, 2.5]
        def cap():
            for i in range(0, 22, 2):
                tube([tuple(p) for p in pts[i:i + 3]], 1, wool[(i // 2) % 2], radii=rad[i:i + 3])
            torus(17.6, 3.6, wool[0], at=(0, 0, 0))
            ball(5, wool[0], at=(-31, 0, -3), detail=4)
        at_group(cap, (-3, 1, 88), (0, -10, 0))
    f.point('tip', (hang[0] + 11, hang[1], hang[2] - 34))
    f.point('hang', hang)
    return f


# ---------------------------------------------------------------- barnaby: a tortoise under a workbench
def barnaby():
    f = start(-22)
    fc = Face()
    br, pale, st = brass(0.2, 0.6), brass(0.13, 0.3), steel()
    wood, woodl = walnut(), walnut(light=True)
    woodz = walnut('z')
    skin = hide('#8C9A3C', '#3E4A14', '#C8D672')
    cream = hide('#E4D892', '#9A8A3C', '#FFF8CC')
    strap = hide('#A8522A', '#4E1E0C', '#E08A50')
    nail = enamel('#FFF0D0', '#B4925A', '#FFFFFF', 0.3)
    iris = rig.gem('iris', '#C07A22', glow=0.6)
    glass = L.ember_glow('#FFF6D0', '#FFC24A', 1.4)
    teal = enamel('#12857D', '#0A4F52', '#2CC4B0')

    def leg(x, y, top=24):
        lathe([(0.5, 0), (9.2, 0.4), (10, 3), (8.8, 8), (8.0, 14), (8.6, top), (3, top + 5)], skin, at=(x, y, 0))
        for a in (-38, 0, 38):
            r = math.radians(a + 15)
            ball(1, nail, at=(x + 9.2 * math.cos(r - 0.9), y + 9.2 * math.sin(r - 0.9), 2.7), scale=(2.7, 2.7, 2.4), detail=4)
        # knee pads: a carpenter kneels a lot
        ball(1, strap, at=(x + 3.6, y - 5.6, 12.4), scale=(6.0, 5.0, 5.6))
        rivet(pale, (x + 5.6, y - 10.4, 12.4), 1.5)
    with f.part('legB', (-28, 14, 22)):
        leg(-28, 15)
    with f.part('legA', (20, 14, 22)):
        leg(20, 16)
    with f.part('legC', (-27, -14, 22)):
        leg(-27, -13)
    with f.part('body', (-4, 0, 26)):
        c, rx, ry, rz = (-5, 0, 30), 39, 28, 27
        ball(1, cream, at=(-5, 0, 28), scale=(36, 25, 13))
        lathe([(math.cos(math.radians(a)), math.sin(math.radians(a))) for a in range(0, 91, 6)], br)
        import bpy
        dome = bpy.context.scene.collection.objects[-1]
        dome.scale = (rx, ry, rz)
        L.place(dome, c)
        # walnut plates laid into brass seams
        rows = [(3, 30, 12, 0.0), (33, 60, 9, 0.5), (63, 90, 5, 0.0)]
        for lo, hi, n, off in rows:
            for i in range(n):
                a0, a1 = 360 * (i + off) / n + 2.0, 360 * (i + 1 + off) / n - 2.0

                def plate(u, v, a0=a0, a1=a1, lo=lo, hi=hi):
                    a, e = math.radians(a0 + (a1 - a0) * u), math.radians(lo + (hi - lo) * v)
                    q = min(1, 7 * min(u, 1 - u), 7 * min(v, 1 - v))
                    k = 0.985 + 0.062 * math.sin(q * math.pi / 2) + 0.022 * math.sin(math.pi * u) * math.sin(math.pi * v)
                    return (c[0] + rx * k * math.cos(e) * math.cos(a), c[1] + ry * k * math.cos(e) * math.sin(a), c[2] + rz * k * math.sin(e)), None
                K.surface(16, 16, plate, wood if (i + int(off * 2)) % 2 else woodl, wrap=False, caps=False)
        rim = [(c[0] + 41 * math.cos(math.tau * i / 48), 30 * math.sin(math.tau * i / 48), 29 + 1.2 * math.cos(math.tau * i / 24)) for i in range(48)]
        tube(rim, 3.7, wood, closed=True)
        tube([(x * 1.005, y * 1.01, z - 3.4) for x, y, z in rim], 1.5, br, closed=True)
        for i in range(0, 48, 4):
            rivet(pale, (c[0] + 44.4 * math.cos(math.tau * i / 48), 33.4 * math.sin(math.tau * i / 48), rim[i][2]), 1.6)
        # the door his head lives behind
        torus(12.5, 2.6, br, at=(33, -3, 31), rot=(0, 82, 0))
        ball(1, rig.material('hollow', '#1E0F08', rough=0.8), at=(31.6, -3, 31), scale=(3.4, 12, 12))
        ball(1, skin, at=(-46, 2, 25), scale=(8, 4, 4), rot=(0, 20, 0))
    with f.part('bodybench', (-5, 0, 54)):
        for x in (-30, 20):
            for y in (-13, 13):
                box(5.4, 5.4, 20, woodz, at=(x, y, 57), bevel=1.2)
                box(6.8, 6.8, 3, br, at=(x, y, 49), bevel=0.8)
        box(56, 26, 7.5, wood, at=(-5, 0, 61), bevel=1.2)
        box(64, 36, 5.4, woodl, at=(-5, 0, 67.4), bevel=1.8)
        for x in (-35.6, 25.6):
            box(3.4, 37, 6.4, br, at=(x, 0, 67.4), bevel=1.2)
        for x in (-15, 5):
            box(17, 2.4, 6.6, woodl, at=(x, -13.4, 61), bevel=1.0)
            ball(1.9, pale, at=(x, -15.4, 61), detail=4)
        # straps hold the whole trade to his back
        for x in (-24, 13):
            tube([(x, -14.5, 62), (x, -23.5, 48), (x, -29.0, 32)], 2.0, strap)
            box(5.4, 3, 6, br, at=(x, -26.8, 42), rot=(-24, 0, 0), bevel=1)
        # a bracket for the sign, and a jar of brushes
        tube([(-33, 6, 69), (-33, 6, 88), (-37, 4, 92), (-50, 0, 92)], 1.8, br)
        tube([(-33, 6, 82), (-39, 4, 85), (-44, 2, 91)], 1.1, pale)
        lathe([(4.2, 70), (5, 71), (5, 80), (4.4, 81)], teal, at=(-23, 6, 0))
        for i, (dx, h) in enumerate(((-2.6, 92), (0.4, 96), (3.0, 90))):
            tube([(-23 + dx * 0.5, 6, 78), (-23 + dx * 1.6, 5, h)], 0.95, woodl)
            ball(1, (strap, cream, teal)[i], at=(-23 + dx * 1.75, 5, h + 2.4), scale=(1.9, 1.9, 3.4), detail=3)
        # the vice at his shoulder
        box(6, 13, 11, br, at=(30, -4, 66), bevel=1.8)
        box(4, 13, 13, br, at=(38, -4, 67), bevel=1.6)
        cyl(1.9, 16, st, at=(39, -4, 64), rot=(0, 90, 0), bevel=0.4)
        tube([(46.6, -12, 64), (46.6, 4, 64)], 1.15, pale)
        for y in (-12, 4):
            ball(2.0, pale, at=(46.6, y, 64), detail=3)
        # the plank he is never done with
        box(35, 9, 3, cream, at=(3, -9, 71.4), bevel=0.8)
    with f.part('saw', (-34, -17, 60)):
        def saw():
            teeth = []
            for i in range(9):
                teeth += [(-5.6 + i * 0.34, -4 - i * 2.8), (-7.2 + i * 0.34, -5.4 - i * 2.8)]
            blade = worked('#7E8C9C', '#D6E0EA', '#FFFFFF', '#FFFFFF', metal=0.35, rough=0.3, coat=0.6, wear=0.4, dirt=0.4)
            extrude([(4, 0), (-5, 0)] + teeth + [(-2.2, -30), (2.6, -30)], 1.3, blade, bevel=0.25)
            extrude(soft([(-7, 8), (6, 9), (7, 0), (4, -3), (-6.6, -2)], 2), 3.2, wood, bevel=1.1)
            ball(1, rig.material('hole', '#2A130C', rough=0.7), at=(-0.4, -1.6, 3.4), scale=(3, 0.9, 2.2))
            rivet(pale, (4.6, -1.8, 0), 1.1)
        at_group(saw, (-35, -21, 56), (0, 6, 14))
    with f.part('sign', (-45, 1, 92), flat=False):
        for dx in (-6, 6):
            for i in range(3):
                torus(1.35, 0.55, pale, at=(-45 + dx, 1, 90 - i * 2.3), rot=(90, 0, 0 if i % 2 else 70))
        extrude(soft([(-11, 6), (11, 6), (11, -5), (0, -9), (-11, -5)], 1), 3, woodl, at=(-45, 1, 77.6), bevel=1.0)
        tube([(-45 + x, -0.7, 77.6 + z) for x, z in soft([(-11, 6), (11, 6), (11, -5), (0, -9), (-11, -5)], 1)], 0.9, br, closed=True)
        box(8, 1.6, 4.4, br, at=(-45, -1.4, 79.6), bevel=0.8)
        box(1.8, 1.4, 8, br, at=(-45, -1.4, 75.4), bevel=0.4)
    with f.part('lamp', (-8, 8, 70)):
        lathe([(8, 69.8), (8.4, 71.6), (4, 73.4), (2, 75)], br, at=(-8, 8, 0))
        tube([(-8, 8, 73), (-14, 9, 86), (-4, 7, 99)], 1.5, pale, smooth=False)
        for p in ((-14, 9, 86), (-4, 7, 99)):
            ball(2.7, br, at=p, detail=4)
        def shade():
            smooth_lathe([(2, 7), (4, 6.4), (5.4, 2), (11.6, -6), (12.2, -8), (10.4, -7.2)], teal)
            torus(11.9, 1.2, br, at=(0, 0, -7.6))
            ball(1, glass, at=(0, 0, -6), scale=(8.4, 8.4, 5))
            ball(2.2, br, at=(0, 0, 8), detail=4)
        at_group(shade, (5, 4, 96), (18, -24, 0))
    with f.part('plane', (-6, -9, 74)):
        def plane():
            extrude(soft([(-10, 0), (10, 0), (10, 5.4), (4, 6), (0, 4.6), (-10, 5.4)], 1), 7, wood, bevel=0.8)
            box(1.5, 5.6, 9, st, at=(0.4, 0, 6.6), rot=(0, 34, 0), bevel=0.3)
            tube([(-7, 0, 4), (-9, 0, 9), (-5.4, 0, 11)], 1.8, woodz, radii=[1.2, 1, 0.9])
            ball(2.5, br, at=(7, 0, 8), detail=4)
            box(20.4, 7.4, 1.2, br, at=(0, 0, 0.3), bevel=0.3)
        at_group(plane, (-6, -9.6, 73.4))
    with f.part('curl', (6, -10, 78)):
        pts = []
        for i in range(26):
            a = i * 0.52
            r = 6.4 - i * 0.19
            pts.append((6 + r * math.sin(a), -10 - i * 0.34, 79 - r * math.cos(a)))
        for q in range(5):
            tube([(x, y + q * 0.9, z) for x, y, z in pts], 0.75, cream)
    face_at = dict(at=(51, -13, 51), rot=(3, 0, 46))
    big = 1.16
    with f.part('neck', (30, -4, 31)):
        tube([(27, -3, 30), (39, -7, 32), (49, -12, 42)], 8.8, skin, radii=[1.05, 1, 0.95])
        for p, r in (((34, -5, 30.4), 8.9), ((40, -7, 32.6), 8.6)):
            torus(r, 0.9, cream, at=p, rot=(0, 72, 0))
        torus(9.4, 2.8, enamel('#C8402E', '#6E140E', '#FF8A6A', 0.5), at=(42.6, -8.4, 34.6), rot=(0, 52, 14))
    with f.part('head', (45, -10, 40)):
        def head():
            ball(1, skin, at=(0, 0, 3), scale=(18.4, 17, 16.4))
            ball(1, skin, at=(0, -9.4, -5.6), scale=(14, 12, 9.4))
            ball(1, cream, at=(0, -8.6, -8.6), scale=(13.2, 11.4, 7.4))
            for x in (-2.6, 2.6):
                ball(1, fc.ink, at=(x, -20.4, -2.4), scale=(1.0, 0.8, 0.8), detail=3)
            tube([(-11.4, -14.4, -3.8), (-6.4, -19, -7.6), (0, -20.9, -8.6), (6.4, -19, -7.6), (11.4, -14.4, -3.8)], 0.95, fc.ink, radii=[0.6, 1, 1.1, 1, 0.6])
            for x in (-7.4, 7.4):
                fc.eye(x, -14.6, 7.2, 7.2, 8.8, iris, look=0.12 * (1 if x < 0 else -0.2))
                # brass spectacles, and a lid that is half asleep
                torus(9.0, 1.25, pale, at=(x * 1.2, -19.4, 6.6), rot=(90, 0, 0))
                ball(1, skin, at=(x, -14.6, 13.8), scale=(8.4, 6.0, 4.4))
                tube([(x - 5.2, -17.4, 19 + (1 if x > 0 else -1) * -0.4), (x, -19, 20.6), (x + 5.2, -17.4, 19 + (1 if x > 0 else -1) * 0.4)], 1.9, cream, radii=[0.7, 1.25, 0.7])
            tube([(-1.6, -19.4, 7.6), (0, -20, 8.6), (1.6, -19.4, 7.6)], 1.1, pale)
            for s in (-1, 1):
                tube([(s * 16.4, -16.6, 7), (s * 18.4, -6, 6.6)], 0.9, pale)
                ball(1, fc.blush, at=(s * 11.6 - 0.6, -13.6, -2.6), scale=(3.0, 1.4, 1.9))
            for x, z, r in ((-10, 15, 2.6), (-4, 18.4, 2.2), (9, 16.4, 2.4), (13, 11, 1.9)):
                ball(1, hide('#74822C', '#3E4A14', '#A8B650'), at=(x, -2, z), scale=(r, r * 1.6, r * 0.7), detail=3)
            # his pencil, always lost, always there
            at_group(lambda: (cyl(1.5, 20, enamel('#FFC53F', '#A8620C', '#FFF0B4', 0.3), bevel=0.3, sides=6), cyl(1.6, 2.4, enamel('#E5324A', '#7A0F20', '#FF8A8A', 0.4), at=(0, 0, 10.6), bevel=0.6),
                              lathe([(1.5, -10), (0.2, -14)], cream)), (-18.6, -6, 9), (62, -10, 0))
        L.group(L.collect(head), **face_at).scale = (big,) * 3
    with f.part('lids', (52, -20, 66)):
        L.group(L.collect(lambda: [fc.lid(x, -14.6, 7.2, 7.2, 8.8, skin, w=1.5) for x in (-7.2, 7.2)]), **face_at).scale = (big,) * 3
    with f.part('grin', (58, -28, 42)):
        L.group(L.collect(lambda: fc.grin(0, -20.8, -8.8, 6.8, 5.6)), **face_at).scale = (big,) * 3
    with f.part('armR', (22, -18, 24)):
        limb(skin, [(20, -18, 26), (31, -25, 21), (41, -27, 29)], 7.0)
        ball(1, strap, at=(31, -30, 21), scale=(6, 4.4, 5.6))
        rivet(pale, (31, -34.4, 21), 1.5)
        torus(7.4, 2.2, strap, at=(38, -26.6, 26.6), rot=(0, 52, 0))
    hold = (46, -30, 31)
    with f.part('mallet', hold):
        def mallet():
            lathe([(2.4, 10), (3.4, 9), (2.6, 4), (2.7, -16), (2.4, -30)], woodz)
            torus(3.0, 1.0, pale, at=(0, 0, 5.6))
            box(29, 17, 16, wood, at=(0, 0, -20), bevel=2.8)
            for s in (-1, 1):
                box(4.6, 18.6, 17.6, br, at=(s * 11, 0, -20), bevel=1.6)
                for z in (-5, 5):
                    rivet(pale, (s * 11, -9.4, -20 + z), 1.3)
            set_gem(3.2, 3.2, rig.gem('sap', '#2F86F0', glow=0.7), pale, at=(0, -9, -20), claws=4)
        at_group(mallet, hold, (0, -9, 22))
    with f.part('hand', hold):
        ball(1, skin, at=(46, -31, 31), scale=(8.0, 7.6, 7.6))
        for i in range(3):
            ball(1, nail, at=(48.6 + i * 0.4, -38.0, 35.6 - i * 4.4), scale=(3.0, 2.2, 1.9), detail=4)
    with f.part('outfit', (47, -8, 62)):
        # a joiner's hat, folded from yesterday's plans
        paper = worked('#C8A870', '#FFF4DC', '#FFFFFF', '#FFFFFF', rough=0.7, coat=0.1, wear=0.2, dirt=0.4)
        ink = enamel('#3B78B8', '#17426E', '#6AA8E0', 0.5)

        def hat():
            extrude([(-19, 0), (19, 0), (16, 8), (0, 23), (-16, 8)], 13, paper, at=(0, 0, 0), bevel=1.0)
            extrude([(-21, -1), (21, -1), (18, 7), (-18, 7)], 17, paper, at=(0, 0, 0), bevel=1.0)
            tube([(-15, -9.4, 3), (15, -9.4, 3)], 0.55, ink)
            tube([(-9, -7.4, 10), (0, -7.4, 18), (9, -7.4, 10)], 0.55, ink, smooth=False)
            torus(3.0, 0.5, ink, at=(0, -7.2, 11.6), rot=(90, 0, 0))
        at_group(hat, (50, -10, 70), (-4, -8, 46))
    f.point('tip', (58, -30, 12))
    return f


# ---------------------------------------------------------------- quill: a magpie with a jeweller's glass
def plume():
    return worked('#0A1230', '#1D3274', '#3A6CC8', '#7CC8F8', metal=0.3, rough=0.42, coat=0.3, relief='brushed', strength=0.35, wear=0.9, dirt=0.6)


def feather(ln, wd, mat, trim=None, spine=None, thick=2.2):
    """A feather along +x from the origin."""
    pts = soft([(0, -wd * 0.35), (ln * 0.3, -wd * 0.9), (ln * 0.82, -wd), (ln, -wd * 0.1), (ln * 0.86, wd * 0.9), (ln * 0.3, wd * 0.8), (0, wd * 0.35)], 2)
    extrude(pts, thick, mat, bevel=0.8)
    if spine:
        tube([(1, -thick * 0.62, 0), (ln * 0.55, -thick * 0.7, 0.4), (ln * 0.92, -thick * 0.6, 0)], 0.75, spine, radii=[1.3, 1, 0.5])
    if trim:
        tip = [(x, z) for x, z in pts if x > ln * 0.8]
        tube([(x, -0.5, z) for x, z in tip], 1.05, trim)


def plumage(at, radii, rows, k, mats, keep):
    """Overlapping feathers on an egg-shaped body: rows of (height, how many round it), tips down and a little out."""
    rnd = random.Random(7)
    rx, ry, rz = radii
    for r_, (z, n) in enumerate(rows):
        q = math.sqrt(max(0.05, 1 - (z / rz) ** 2))
        for i in range(n):
            deg = -180 + 360 * (i + 0.5 * (r_ % 2)) / n
            a = math.radians(deg)
            if deg > 118 or deg < -178 or not keep(deg if deg <= 180 else deg - 360, z):
                continue
            slope = math.degrees(math.asin(max(-1, min(1, z / rz))))
            ball(1, rnd.choice(mats), at=(at[0] + rx * q * math.sin(a), at[1] - ry * q * math.cos(a), at[2] + z), scale=(k, 1.5, k * 1.5),
                 rot=(-slope * 0.9 + 9, 0, deg), detail=4)


def quill():
    f = start(30)
    fc = Face()
    br, pale = brass(0.18, 0.5), brass(0.12, 0.25)
    blue = plume()
    sheen = [K.fresnel(d, e, emit=0.14, rough=0.34, metal_=0.35, blend=0.42, mid=m)
             for d, m, e in (('#1A3A98', '#2C62CC', '#6CC8F8'), ('#0E6478', '#18A0A4', '#7CF0DC'), ('#3A2E98', '#5C54D0', '#B0ACFF'))]
    coats = [blue, blue, blue, sheen[0], sheen[0], sheen[1], worked('#0A1230', '#2C4C9C', '#4E8AE0', '#8CD4FF', metal=0.3, rough=0.4, coat=0.3, relief='brushed', strength=0.35, wear=0.9, dirt=0.6)]
    white = worked('#B8C4D8', '#FFFFFF', '#FFFFFF', '#FFFFFF', rough=0.5, coat=0.3, wear=0.1, dirt=0.35)
    beak = worked('#A85A08', '#FFB42A', '#FFD668', '#FFF4C0', rough=0.16, coat=0.9, wear=0.4, dirt=0.3)
    strap = hide('#8A3E20', '#3E160A', '#CC7644')
    iris = rig.gem('iris', '#E8A012', glow=0.6)
    ruby = rig.gem('ruby', '#F0203C', glow=0.22)
    for n, a, ln, m, y in (('tailsC', 121, 66, 2, 19), ('tailsB', 145, 66, 1, 18), ('tails', 133, 79, 0, 16)):
        with f.part(n, (-8, 14, 33), flat=True):
            at_group(lambda ln=ln, m=m: feather(ln, 7.8, sheen[m], pale, pale, 2.6), (-6, y, 32), (0, -a, 0))
    for s, n in ((-1, 'legL'), (1, 'legR')):
        with f.part(n, (s * 8, 0, 21)):
            ball(1, blue, at=(s * 8, 0, 20), scale=(6.4, 6.4, 7))
            tube([(s * 8, 0, 17), (s * 8.6, 1.4, 9), (s * 8.6, -1, 2.4)], 1.9, beak)
            for a in (-34, 0, 34):
                r = math.radians(a)
                tube([(s * 8.6, -1, 2.2), (s * 8.6 + 8 * math.sin(r), -1 - 8 * math.cos(r), 2.6), (s * 8.6 + 12 * math.sin(r), -1 - 12 * math.cos(r), 1)], 1.7, beak, radii=[1.1, 1, 0.55])
            tube([(s * 8.6, 0, 2.2), (s * 8.6, 7, 1.2)], 1.6, beak, radii=[1.1, 0.5])
            torus(2.4, 1.0, pale, at=(s * 8.6, 0.8, 11.6))
    with f.part('wingL', (-15, -2, 47)):
        def back_wing():
            for a, ln in ((-112, 30), (-96, 32), (-80, 27)):
                at_group(lambda ln=ln: feather(ln, 5.6, sheen[0], None, None, 2.4), (0, a * 0.01, 0), (0, -a, 0))
            ball(1, white, at=(0, -1, -4), scale=(6.4, 4.4, 8.4))
        at_group(back_wing, (-17, -4, 48), (0, 24, 0))
    with f.part('body', (0, 0, 24)):
        ball(1, blue, at=(0, 1, 36), scale=(19.5, 18, 20))
        ball(1, white, at=(0, -4.6, 31), scale=(16.4, 14.6, 15.4))
        plumage((0, 1, 36), (19.2, 17.8, 19.8), [(z, 15) for z in (16.6, 12.4, 8.0, 3.4, -1.4, -6.2, -11)], 4.5, coats, lambda a, z: abs(a) > 70 or z > 2.4 + 5 * (1 - abs(a) / 70))
        # a watch chain, honestly come by
        for i in range(13):
            u = i / 12
            a = math.radians(-44 + 88 * u)
            torus(1.55, 0.6, pale, at=(19.2 * math.sin(a), -4.2 - 15.4 * math.cos(a), 33 - 5.4 * math.sin(math.pi * u)), rot=(90 if i % 2 else 20, 0, math.degrees(a)))
        cyl(4.0, 2.4, br, at=(6, -20.4, 24.8), rot=(78, 0, 14), bevel=0.8)
        ball(1, white, at=(6.1, -21.7, 24.6), scale=(2.9, 0.8, 2.9), detail=4)
        # the strap of the bag
        tube([(17, -4, 50), (9, -16.6, 47.4), (-6, -19.0, 39), (-18, -12, 30)], 1.9, strap)
    with f.part('bag', (-19, -9, 34)):
        def bag():
            box(20, 9, 17, strap, at=(0, 0, -14), bevel=3.6)
            extrude(soft([(-10.6, 4), (10.6, 4), (9.6, -6), (0, -9.4), (-9.6, -6)], 2), 2.4, hide('#A8522A', '#4E1E0C', '#E08A50'), at=(0, -5, -9), bevel=0.9)
            rivet(pale, (0, -6.4, -15.4), 2.2)
            # what sticks out is nobody's business
            tube([(-6, 0, -8), (-9, 0, 3)], 1.0, pale)
            ball(1, pale, at=(-10, 0, 6.6), scale=(3.6, 1.6, 4.8), rot=(0, -16, 0))
            for i in range(6):
                ball(1.7, white, at=(1 + i * 1.9, -3 - 0.5 * i, -4.4 + 2.6 * math.sin(i * 0.9)), detail=3)
            crystal(9, 3.0, rig.gem('em', '#1FCB74', glow=0.5), at=(4, 1, -8), rot=(0, 14, 0), sides=6, tip=0.4)
        at_group(bag, (-17, -14, 32), (0, 7, -26))
    with f.part('jaw', (8, -18, 63)):
        def jaw():
            tube([(0, -13, -11.6), (0, -26, -13.4), (0, -38.0, -14.4)], 4.4, beak, radii=[1.1, 0.85, 0.12])
            tube([(0, -15, -9.8), (0, -31, -11.2)], 3.0, fc.tongue, radii=[1, 0.2])
        L.group(L.collect(jaw), at=(1, 0, 71), rot=(-3, 0, 12))
    with f.part('head', (0, 0, 54)):
        def head():
            ball(1, blue, at=(0, 0, 0), scale=(21, 19, 19))
            # crest, swept back
            for x, a, ln in ((-7, 128, 17), (0, 116, 22), (6, 104, 17), (-12, 146, 12)):
                at_group(lambda ln=ln: feather(ln, 4.0, sheen[0], None, None, 3.0), (x, 2, 15 - abs(x) * 0.35), (0, -a, 0))
            # small feathers all over, but not in his face
            def keep(a, z):
                return abs(a) > (62 if z < 11 else 0)
            plumage((0, 0, 0), (20.6, 18.6, 18.6), [(z, 15 if abs(z) < 12 else 11) for z in (15.6, 11.4, 6.8, 2.0, -3.0, -8.0, -12.6)], 4.3, coats, keep)
            # white cheeks make room for the eyes
            for s in (-1, 1):
                ball(1, white, at=(s * 8.4, -8.8, -3.4), scale=(9.0, 9.6, 9.2))
            # the great beak
            tube([(0, -13, -7.0), (0, -24, -6.6), (0, -35, -9.4), (0, -44, -16.0)], 6.4, beak, radii=[1.14, 0.98, 0.64, 0.05])
            for s in (-1, 1):
                ball(1, fc.ink, at=(s * 4.2, -21.6, -4.0), scale=(0.9, 1.5, 0.7), detail=3)
            fc.eye(-9.4, -14.2, 5.0, 7.2, 9.4, iris, look=0.24)
            # the jeweller's glass: strap, tube, rim, and an eye twice as curious
            torus(1, 0.075, strap, at=(0, 0.6, 7.2), rot=(4, 0, 0), scale=(21.0, 19.2, 24))
            at_group(lambda: (cyl(10.4, 9, br, rot=(90, 0, 0), bevel=1.2), torus(10.6, 1.9, pale, at=(0, -4.6, 0), rot=(90, 0, 0)), torus(10.2, 1.0, pale, at=(0, 2.4, 0), rot=(90, 0, 0)),
                              ball(1, fc.white, at=(0, -4.0, 0), scale=(9.4, 2.4, 9.4)), ball(1, iris, at=(0.6, -6.0, 0), scale=(6.9, 1.7, 6.9)),
                              ball(1, fc.ink, at=(0.6, -7.2, 0), scale=(4.4, 1.2, 4.7)), ball(2.0, fc.spark, at=(-2.0, -8.6, 3.0), detail=3),
                              ball(1.0, fc.spark, at=(3.0, -8.2, -2.8), detail=3),
                              tube([(-6.6, -6.4, 3.4), (-5.2, -6.4, 5.4), (-3, -6.4, 6.9)], 0.75, fc.spark),
                              [rivet(br, (12.2 * math.cos(a), -2, 12.2 * math.sin(a)), 1.5) for a in (0.7, 2.6, 4.5)]), (11.0, -15.4, 6.6), (0, 0, 14))
        L.group(L.collect(head), at=(1, 0, 71), rot=(-3, 0, 12))
    with f.part('lids', (-6, -16, 84)):
        L.group(L.collect(lambda: (fc.lid(-9.4, -14.2, 5.0, 7.2, 9.4, blue, pale, 1.4),
                                   at_group(lambda: fc.lid(0.4, -4.6, 0, 8.0, 8.0, blue, pale, 1.5), (11.0, -15.4, 6.6), (0, 0, 14)))), at=(1, 0, 71), rot=(-3, 0, 12))
    with f.part('gem', (33, -20, 40)):
        def loot():
            crystal(12, 7.4, ruby, at=(0, 0, -2), sides=8, tip=0.38)
            crystal(6, 7.4, ruby, at=(0, 0, -2), rot=(180, 0, 0), sides=8, tip=0.9)
        at_group(loot, (32, -21, 40), (0, 16, 0))
    with f.part('wingR', (16, -4, 48)):
        def front_wing():
            for a, ln, w in ((-44, 27, 4.6), (-30, 30, 4.8), (-15, 30, 4.8), (2, 25, 4.4)):
                at_group(lambda ln=ln, w=w: feather(ln, w, sheen[0], pale, None, 2.6), (0, a * 0.02 - 1, 0), (0, -a, 0))
            # white coverts over the quills, blue scales over those
            for i, a in enumerate((-52, -34, -16, 2, 20)):
                q = math.radians(a)
                ball(1, white, at=(11.5 * math.cos(q), -1.6, 11.5 * math.sin(q) - 1), scale=(5.4, 2.4, 3.4), rot=(0, -a, 0), detail=4)
            for i, (x, z, k) in enumerate(((5, -5.4, 4.4), (6.4, -0.6, 4.6), (4.8, 4.0, 4.4), (0.4, -3.4, 5.4), (0.8, 2.4, 5.6), (-3, -0.4, 6.4))):
                ball(1, (sheen[0], blue, sheen[1], blue, sheen[0], blue)[i], at=(x, -3.0, z), scale=(k, 3.0, k * 0.86), detail=4)
        at_group(front_wing, (15, -9, 47), (0, 0, 16))
    with f.part('outfit', (3, -14, 52)):
        # a silk cravat with a sapphire nobody has missed yet
        silk = hide('#C8283C', '#64081A', '#F07A86')
        torus(15.4, 3.4, silk, at=(0, -1.0, 52.4), rot=(6, 0, 0), scale=(1, 1, 1.5))
        for k in (-1, 0, 1):
            extrude(soft([(-3.4, 3), (3.4, 3), (7.4, -15), (3, -17), (0, -14.4), (-3, -17), (-7.4, -15)], 1), 2.2, silk, at=(2 + k * 5.4, -20.6 - (k == 0) * 1.4, 47), rot=(-6, k * -17, k * 14), bevel=0.8)
        ball(1, silk, at=(2, -21.6, 48.4), scale=(7.4, 3.6, 5.0))
        set_gem(3.4, 3.4, rig.gem('sap', '#2F86F0', glow=0.6), pale, at=(2, -25.4, 48.2), claws=0)
    f.point('tip', (12, -37, 60))
    return f


CAST = {'lamplighter': lamplighter, 'barnaby': barnaby, 'quill': quill}
def noted(who, what):
    import json
    return json.load(open(B.BOXES))[f'{who}.points']['points'][what]


def effects():
    """Lights and shavings: most hide behind the figure until its habit or its trick wants them."""
    import bpy
    import numpy as np
    from PIL import Image
    # the light round the lantern, in two strengths so he can turn it down in steps
    hx, hy = noted('lamplighter', 'hang')
    n = 200
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    r = np.hypot(x, y)
    for name, size, k, p in (('haloA', 46, 120, 1.7), ('haloB', 26, 175, 1.4)):
        a = np.clip(1 - r, 0, 1) ** p * k
        rgba = np.dstack([np.full((n, n), 255), np.full((n, n), 206), np.full((n, n), 104), a]).astype('uint8')
        B.painted(f'lamplighter_{name}', Image.fromarray(rgba, 'RGBA'), [round(hx - size, 2), round(hy + 25 - size, 2), size * 2, size * 2], (hx, hy), 60)

    def shot_of(name, make, at, line=1.2):
        f = start(0)
        with f.part('x', (0, 0, 0)):
            make()
        B.show(f, 'x')
        img, left, top = B.shoot(f.parts['x']['objs'], 3, 16)
        cut, _ = B.trim(B.keyline(img, line) if line else img, left, top, 3)
        w, h = cut.width / 3, cut.height / 3
        B.painted(name, cut, [round(at[0] - w / 2, 2), round(at[1] - h / 2, 2), round(w, 2), round(h, 2)], at)

    def sparks():
        lit = glow('#FFE08A', 1.7)
        rnd = random.Random(5)
        for i in range(11):
            a, k = i * 2.4, 6 + 2.0 * i
            q = 4.6 - i * 0.26
            extrude([(q * (1 if j % 2 == 0 else 0.26) * math.cos(j * math.pi / 4), q * (1 if j % 2 == 0 else 0.26) * math.sin(j * math.pi / 4)) for j in range(8)],
                    1.4, lit, at=(k * math.cos(a) * 0.9, 0, k * math.sin(a) + rnd.uniform(-2, 2)), rot=(0, rnd.uniform(-20, 20), 0), bevel=0.4)
    shot_of('lamplighter_sparks', sparks, (hx, hy + 22), 0)

    def chips():
        pale = worked('#B4824A', '#F2D6A0', '#FFF0CC', '#FFFFFF', rough=0.7, coat=0, wear=0.1, dirt=0.4)
        rnd = random.Random(12)
        for i in range(13):
            cx, cz = -36 + 72 * i / 12 + rnd.uniform(-3, 3), 14 * math.sin(math.pi * i / 12) + rnd.uniform(-9, 9)
            if i % 2:
                box(rnd.uniform(3, 5), 1.4, rnd.uniform(1.8, 2.8), pale, at=(cx, 0, cz), rot=(0, rnd.uniform(0, 180), 0), bevel=0.4)
                continue
            r0, h = rnd.uniform(3.4, 4.8), rnd.choice((-1, 1))
            for q in range(3):
                tube([(cx + (r0 - k * 0.13) * math.sin(h * k * 0.55), -k * 0.12 + q * 0.9, cz - (r0 - k * 0.13) * math.cos(k * 0.55)) for k in range(22)], 0.7, pale)
    shot_of('barnaby_chips', chips, (-4, -84))

    def glint():
        lit = glow('#FFFFFF', 1.8)
        for q, a in ((13, 0), (7, 45)):
            extrude([(q * (1 if j % 2 == 0 else 0.13) * math.cos(j * math.pi / 4 + math.radians(a)), q * (1 if j % 2 == 0 else 0.13) * math.sin(j * math.pi / 4 + math.radians(a))) for j in range(8)],
                    1.0, lit, bevel=0.2)
    shot_of('quill_glint', glint, (44, -80), 0)


# ---------------------------------------------------------------- the pictures of the hatching scenes
def arch(w, h, n=8):
    """An outline with a round top, foot at 0."""
    return [(-w, 0), (w, 0)] + [(w * math.cos(math.pi * i / n), h - w + w * math.sin(math.pi * i / n)) for i in range(n + 1)]


def on_shell(fn, phi, k, lift=0.0):
    """fn builds something facing the camera at the origin; it is set on the egg there, leaning as the shell does."""
    x, y, z = on_egg(ER, EH, phi, k, lift)
    x2, y2, z2 = on_egg(ER, EH, 0, k + 0.02, lift)
    x1, y1, z1 = on_egg(ER, EH, 0, k - 0.02, lift)
    lean = math.degrees(math.atan2(y2 - y1, z2 - z1))
    return at_group(fn, (x, y, z), (-lean, 0, phi))


WINDOW, WINDOW_AT = 44, 0.52
DOOR = (0, -33, 7)


def hatch_lamplighter(which):
    br, pale = brass(0.18, 0.5), brass(0.12, 0.25)
    if which == 'pane':
        warm = L.ember_glow('#FFF0B0', '#FFAE34', 1.5)
        on_shell(lambda: (extrude(arch(7.4, 20), 1.2, warm, at=(0, -1.2, 0), bevel=0.3), tube([(0, -2.6, 0.5), (0, -2.6, 19.6)], 0.9, br), tube([(-7, -2.6, 9.6), (7, -2.6, 9.6)], 0.9, br)), 0, WINDOW_AT, 0.6)
        return
    if which == 'door':
        oak = walnut('z', light=True)

        def door():
            extrude(arch(11.4, 30), 2.6, oak, at=(0, -1.6, 0), bevel=0.8)
            for x in (-4, 4):
                tube([(x, -3.2, 1), (x, -3.2, 26)], 0.4, rig.material('gap', '#3A180A', rough=0.8))
            for z in (6, 21):
                tube([(-11, -3.6, z), (3.4, -3.6, z)], 1.2, br, radii=[1.3, 0.6])
            torus(4.0, 1.1, pale, at=(2.6, -3.4, 23), rot=(90, 0, 0))
            ball(1, L.ember_glow('#FFF0B0', '#FFAE34', 1.0), at=(2.6, -2.8, 23), scale=(3.6, 1, 3.6))
            ball(2.0, pale, at=(8, -4.6, 13), detail=4)
        at_group(door, DOOR)
        return
    coat, roof = enamel('#24508F', '#0B1C42', '#5C93DC', 0.3), enamel('#8E2A20', '#3E0C0C', '#E0694A', 0.2)
    dark = rig.material('dark', '#0A1024', rough=0.15, coat=1.0)
    lathe(egg_profile(ER, EH, 34), coat)
    for k in (0.10, 0.47):
        q = on_egg(ER, EH, 0, k, 0.4)
        if k > 0.2:
            torus(-q[1], 1.6, br, at=(0, 0, q[2]))
    # a roof of small shingles
    for row, k in enumerate((0.74, 0.80, 0.86, 0.915)):
        n = 17 - row * 3
        for i in range(n):
            a = -100 + 200 * (i + (row % 2) * 0.5) / n
            x, y, z = on_egg(ER, EH, a, k, 0.8 + row * 0.2)
            ball(1, roof, at=(x, y, z), scale=(5.4, 1.8, 6.6), rot=(-34 - row * 11, 0, a), detail=4)
    lathe([(11, EH - 5), (8, EH - 1), (4, EH + 1.4), (3.2, EH + 5), (1, EH + 6)], br)
    torus(4.4, 1.4, pale, at=(0, 0, EH + 9.4), rot=(90, 0, 0))
    for a in (-WINDOW, 0, WINDOW):
        on_shell(lambda: (extrude(arch(9.6, 23), 3.0, br, at=(0, 0.2, -1.6), bevel=1.0), extrude(arch(7.4, 20), 1.4, dark, at=(0, -1.6, 0), bevel=0.3),
                          tube([(0, -2.8, 0.5), (0, -2.8, 19.6)], 0.8, br), tube([(-7, -2.8, 9.6), (7, -2.8, 9.6)], 0.8, br),
                          box(22, 5, 2.6, pale, at=(0, -1.6, -2), bevel=0.9)), a, WINDOW_AT, 0.6)
    # a porch, because the shell bends away under it
    at_group(lambda: (extrude(arch(13.4, 32), 22, roof, at=(0, 12, 0), bevel=1.0), extrude(arch(14.4, 33.4), 3.4, br, at=(0, 0.6, -0.4), bevel=1.2),
                      extrude(arch(11.4, 30), 1.4, dark, at=(0, -1.2, 0), bevel=0.3), box(33, 12, 3.6, pale, at=(0, -1.4, -2.2), bevel=1.2),
                      box(38, 14, 3.4, br, at=(0, 0, -5.0), bevel=1.2)), DOOR)
    for a in (-52, 52):
        rivet(pale, on_egg(ER, EH, a, 0.30, 0.6), 2.2)
        set_gem(3.0, 3.6, rig.gem('sap', '#2F86F0', glow=0.7), pale, at=on_egg(ER, EH, a * 0.86, 0.36, 1.0), rot=(0, 0, a * 0.86), claws=0)


def hatch_barnaby(which):
    br, pale = brass(0.2, 0.6), brass(0.13, 0.3)
    tones = [walnut('z'), walnut('z', light=True)]
    felt = worked('#06393C', '#12857D', '#1FA394', '#5FE0CC', rough=0.85, coat=0, relief='pebble', strength=0.3, wear=0.2, dirt=0.6)
    lo, hi = (-180, 180) if which == 'egg' else (-184, 0)
    n = 16 if which == 'egg' else 8
    for i in range(n):
        a0, a1 = lo + (hi - lo) * i / n, lo + (hi - lo) * (i + 1) / n

        def stave(u, v, a0=a0, a1=a1):
            q = min(1, 6 * min(u, 1 - u))
            return on_egg(ER, EH, a0 + (a1 - a0) * u, 0.012 + 0.976 * v, -1.5 + 1.8 * math.sin(q * math.pi / 2)), None
        K.surface(12, 40, stave, tones[i % 2], wrap=False, caps=False)
    if which == 'half':
        K.surface(40, 36, lambda u, v: (on_egg(ER, EH, lo + (hi - lo) * u, 0.02 + 0.96 * v, -3.4), None), felt, wrap=False, caps=False)
        for a in (0, 180):
            tube([on_egg(ER, EH, a, 0.012 + 0.976 * k / 26, -1.4) for k in range(27)], 2.0, br)
    for k in (0.24, 0.50, 0.77):
        tube([on_egg(ER, EH, lo + (hi - lo) * i / 40, k, 0.6) for i in range(41)], 1.9, br, closed=which == 'egg')
        for a in range(-156, 181, 24):
            if which == 'egg' or a < -5:
                rivet(pale, on_egg(ER, EH, a + 12 if which == 'egg' else a, k, 2.2), 1.3)
    if which == 'egg':
        tube([on_egg(ER, EH, 0, 0.02 + 0.96 * k / 26, 0.3) for k in range(27)], 1.2, br)
        for k in (0.36, 0.64):
            on_shell(lambda: (box(20, 3.4, 8.4, br, bevel=1.4), rivet(pale, (-7, -2.2, 0), 1.6), rivet(pale, (7, -2.2, 0), 1.6), cyl(2.0, 11, pale, at=(0, -2.0, 0), bevel=0.6)), 0, k, 1.0)
        on_shell(lambda: (box(15, 5, 14, br, bevel=2.4), torus(4.6, 1.5, pale, at=(0, 0, 8.4), rot=(90, 0, 0)), ball(1, rig.material('hole', '#1E0F08', rough=0.8), at=(0, -2.8, 0.8), scale=(1.8, 0.8, 1.8)),
                          box(1.6, 1, 4.6, rig.material('hole', '#1E0F08', rough=0.8), at=(0, -2.6, -2), bevel=0.3)), 0, 0.50, 2.4)
        lathe([(9, EH - 3), (7, EH), (3, EH + 2), (3, EH + 5), (4.4, EH + 8), (0.4, EH + 11)], br)


def ring_of_kings(stone):
    pale = brass(0.12, 0.25)
    lathe([(13.4, -4), (15.4, -4.4), (16.4, 0), (15.4, 4.4), (13.4, 4), (13.0, 0), (13.4, -4)], brass(0.14, 0.35))
    for s in (-1, 1):
        torus(14.8, 0.9, pale, at=(0, 0, s * 4.4))
    set_gem(7.6, 8.4, stone, pale, at=(0, -17, 3), claws=4)
    for a in (-50, 50):
        r = math.radians(a)
        set_gem(2.8, 2.8, rig.gem('sap', '#2F86F0', glow=0.6), pale, at=(16.4 * math.sin(r), -16.4 * math.cos(r), 0), rot=(0, 0, a), claws=0)


def coin(br, pale, r=8.0):
    cyl(r, 2.6, br, rot=(90, 0, 0), bevel=0.8)
    torus(r - 0.9, 0.8, pale, at=(0, -1.4, 0), rot=(90, 0, 0))
    extrude(soft(star_points(r * 0.55, r * 0.26, 4), 1), 1.4, pale, at=(0, -1.7, 0), bevel=0.4)


def spoon(m, at, rot):
    at_group(lambda: (tube([(0, 0, 0), (0, 1.4, 10), (0, 0, 26)], 1.3, m, radii=[0.9, 0.8, 1.6]), ball(1, m, at=(0, -0.6, -5), scale=(5, 2, 7)),
                      ball(1.9, m, at=(0, 0, 27), detail=4)), at, rot)


def hatch_quill(which):
    br, pale, st = brass(0.17, 0.4), brass(0.12, 0.25), worked('#7E8C9C', '#D6E0EA', '#FFFFFF', '#FFFFFF', metal=0.6, rough=0.2, coat=0.6, wear=0.4, dirt=0.4)
    pearl = worked('#C8BCC8', '#FFF6EE', '#FFFFFF', '#FFFFFF', rough=0.14, coat=1.0, wear=0.1, dirt=0.3)
    ruby = rig.gem('ruby', '#F0203C', glow=0.25)
    if which == 'ring':
        at_group(lambda: ring_of_kings(ruby), (0, 0, 0), (17, 0, 0))
        return
    if which == 'coin':
        coin(br, pale, 9)
        return
    if which == 'egg':
        lathe(egg_profile(ER, EH, 34), plume())
        rnd = random.Random(4)
        fleck = enamel('#7CC8F8', '#22397E', '#D8F2FF', 0.4)
        for i in range(34):
            ball(rnd.uniform(1.0, 2.6), (fleck, pale, fleck)[i % 3], at=on_egg(ER, EH, rnd.uniform(-85, 85), rnd.uniform(0.35, 0.93), -0.4), scale=(1, 0.4, 1), detail=3)
        # a string of pearls, wound twice and a bit
        for i in range(62):
            u = i / 61
            ball(2.5, pearl, at=on_egg(ER, EH, -150 + 640 * u, 0.80 - 0.34 * u, 1.6), detail=4)
        spoon(st, (-27, -23, 34), (10, -24, 0))
        torus(8, 1.4, pale, at=(26, -27, 45), rot=(80, 0, 30))
        return
    # the heap: everything the workshop has been missing
    rnd = random.Random(9)
    lathe([(50, 0), (47, 5), (36, 12), (14, 20), (0.5, 22)], brass(0.3, 0.8), at=(0, -4, 0))
    bpy_o = L.bpy.context.scene.collection.objects[-1]
    bpy_o.scale = (1, 0.62, 1)
    for i in range(58):
        a, k = rnd.uniform(-1.9, 1.9), math.sqrt(rnd.random())
        x, y = 52 * k * math.sin(a), -4 - 32 * k * max(-0.2, math.cos(a))
        z = 3 + 19 * (1 - k ** 1.6)
        at_group(lambda: coin(br if i % 3 else pale, pale, rnd.uniform(5.4, 7)), (x, y, z), (rnd.uniform(-70, 40), rnd.uniform(-30, 30), rnd.uniform(-40, 40)))
    for x, y, z, c, r in ((-33, -29, 12, '#1FCB74', 6.6), (14, -37, 11, '#2F86F0', 6.0), (37, -26, 11, '#F0203C', 5.6), (-9, -37, 8, '#FFB62E', 4.8)):
        g = rig.gem('g' + c, c, glow=0.35)
        at_group(lambda g=g, r=r: (crystal(r * 1.5, r, g, sides=8, tip=0.4), crystal(r * 0.8, r, g, rot=(180, 0, 0), sides=8, tip=0.85)), (x, y, z), (30, x * 0.6, 0))
    spoon(st, (44, -18, 22), (10, 38, 0))
    # a thimble, a key and a small cup complete the set
    at_group(lambda: (lathe([(6.6, 0), (6.4, 2), (5.2, 11), (3, 14), (0.3, 14.6)], st), torus(6.6, 1.0, pale, at=(0, 0, 1))), (-16, -30, 14), (-16, -24, 0))
    at_group(lambda: (torus(4.6, 1.5, br, rot=(90, 0, 0)), tube([(0, 0, -4), (0, 0, -20)], 1.5, br), box(5, 1.8, 2.4, br, at=(2.6, 0, -18), bevel=0.4), box(4, 1.8, 2.4, br, at=(2, 0, -13.6), bevel=0.4)), (-46, -20, 22), (10, -34, 0))
    for i in range(15):
        u = i / 14
        ball(2.2, pearl, at=(-2 + 30 * u, -36 + 6 * math.sin(u * 4), 18 - 9 * u + 2 * math.sin(u * 9)), detail=4)


HATCH = {'lamplighter': (hatch_lamplighter, ('house', 'door', 'pane')), 'barnaby': (hatch_barnaby, ('egg', 'half')),
         'quill': (hatch_quill, ('egg', 'heap', 'ring', 'coin'))}


if __name__ == '__main__':
    from buddies_run import run
    run('buddies3b', '_boxesB2', CAST, HATCH, effects)
