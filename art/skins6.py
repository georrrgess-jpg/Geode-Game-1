"""The sixth batch of Treasure Vault skins: griffin, cometstag, krakenchest, moongarden, owlclock.

Same frame, pivot and light as the older skins (see skins_lib). Parts the game moves are separate
renders; src/vault/skins/<id>.ts animates them and skins_lib.export() writes pictures and measures.

    GEAR_SCRATCH=<folder> python art/skins6.py <skin>[:part] ... [--quick] [--export] [--sheet PATH]

--quick renders small and rough into its own folder; --export writes the game's files from the finals.
"""
import math
import os
import sys
from contextlib import contextmanager

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402
from mathutils import Vector, noise  # noqa: E402
from PIL import Image, ImageChops  # noqa: E402

import hammers_lib as L  # noqa: E402
import skins_lib as K  # noqa: E402
from skins_lib import *  # noqa: E402,F401,F403

SCRATCH = os.environ.get('GEAR_SCRATCH', '/tmp/skins6')
PI, TAU = math.pi, math.tau
FINAL = 880         # px of the square frame


@contextmanager
def head(rot=(9, 0, 15), at=(0, 0, 0)):
    """Everything made inside is head-local: turned a little and lifted onto the haft."""
    before = set(bpy.context.scene.collection.objects)
    yield
    new = [o for o in bpy.context.scene.collection.objects if o not in before and o.parent is None]
    group(new, at=(at[0], at[1], HZ + at[2]), rot=rot)


# ---------------------------------------------------------------- shared by this batch
def cast_gold(rough=0.2, **kw):
    return L.worked('#8A4A08', '#F2A92A', '#FFD568', edge='#FFF2BE', metal=1.0, rough=rough, coat=0.35,
                    soot='#5A2806', strength=0.08, relief='fine', **kw)


def pearl_gold():
    return L.worked('#B88A50', '#FFF0D2', '#FFFCEE', edge='#FFFFFF', metal=0.25, rough=0.28, coat=0.8, soot='#7A5230', strength=0.03, relief='fine')


def white_gold(rough=0.17, **kw):
    """Warm and pale: the light of the scene is cool from above, so the metal itself leans to cream."""
    return L.worked('#9A6636', '#F4D29C', '#FFE9C0', edge='#FFFAE8', metal=1.0, rough=rough, coat=0.4,
                    soot='#5E3A1E', strength=0.05, relief='fine', **kw)


def walnut(axis='x', scale=1.0, **kw):
    return L.worked('#4A2410', '#9C5426', '#D88C48', edge='#F0B070', rough=0.36, coat=0.5, grain=axis, scale=scale,
                    strength=0.25, **kw)


def feather(base, tip, w, colors, mat_, normal=(0, -1, 0), bend=0.0, lift=0.0, ridge=0.22, barbs=11, n=34, m=13, quill=None):
    """One feather: a leaf with a raised rib and combed barbs, coloured from root to tip."""
    b, t = vec(base), vec(tip)
    ax = t - b
    ln = ax.length
    ax.normalize()
    nn = Vector(normal)
    nn = (nn - ax * nn.dot(ax)).normalized()
    side = ax.cross(nn).normalized()
    cols = ramp(colors, n)

    def spine(u):
        return b + ax * (ln * u) + side * (bend * math.sin(u * PI)) + nn * (lift * math.sin(u * PI * 0.9))

    def fn(u, v):
        k = v * 2 - 1
        grow = min(1.0, (u / 0.3 + 0.08)) ** 0.7
        end = 1.0 if u < 0.5 else max(0.0, 1 - ((u - 0.5) / 0.5) ** 1.9) ** 0.85
        half = w * grow * max(end, 0.02)
        comb = math.sin((u * barbs - abs(k) * 1.1) * TAU)
        q = spine(max(0.0, min(1.0, u - abs(k) * 0.05))) + side * (half * k) + nn * (w * ridge * (1 - abs(k) ** 1.4) + 0.05 * w * comb * abs(k))
        c = cols[min(n - 1, int(u * (n - 1)))]
        s = 1.0 + 0.16 * comb * abs(k)
        return q, (c[0] * s, c[1] * s, c[2] * s, 1)

    o = surface(n, m, fn, mat_, wrap=False)
    s = o.modifiers.new('thick', 'SOLIDIFY')
    s.thickness = 0.28 * U      # thicker sheets grow a knob at the tip
    if quill:
        tube([spine(u) + nn * (w * ridge + 0.1) for u in (0, 0.22, 0.44, 0.66, 0.84)], max(0.35, w * 0.085), quill,
             radii=[1.3, 1.1, 0.8, 0.45, 0.05])
    return o


def sleeve(path, radii, rows, per, colors, mat_, w, ln, flare=0.18, arc=(-20, 200), normal=(0, -1, 0), seed=1):
    """Rows of small feathers lapping down a limb or neck; path runs from the tip end to the root."""
    pts = spline(path, rows)
    rr = interp(radii, rows)
    fr = frames(pts, normal)
    R = seeded(seed)
    for i in reversed(range(rows)):
        t, s, u = fr[i]
        count = max(3, int(per * (0.6 + 0.4 * rr[i] / max(radii))))
        for j in range(count):
            a = math.radians(arc[0] + (arc[1] - arc[0]) * (j + (0.5 if i % 2 else 0.0)) / (count - 0.5))
            out = s * math.cos(a) + u * math.sin(a)
            p = pts[i] + out * (rr[i] * 0.96)
            k = R.uniform(0.92, 1.08)
            feather(p, p + (t + out * flare).normalized() * (ln * k), w * k, colors, mat_, normal=out, lift=ln * 0.08,
                    barbs=5, n=14, m=7)


def pearls(path, r, mat_, n):
    for p in spline(path, n):
        ball(r, mat_, at=tuple(p), detail=3)


def drum(x0, x1, r, body, trim, bands=(), sides=64):
    """A mallet head along the strike axis: slightly bellied, with metal bands."""
    prof = [(r * (0.93 + 0.07 * math.sin(PI * i / 12)), x0 + (x1 - x0) * i / 12) for i in range(13)]
    lathe([(0.1, x0), *prof, (0.1, x1)], body, rot=(0, 90, 0), sides=sides)
    for x, w in bands:
        k = 0.93 + 0.07 * math.sin(PI * (x - x0) / (x1 - x0))
        cyl(r * k + 1.1, w, trim, at=(x, 0, 0), rot=(0, 90, 0), bevel=0.8, sides=sides)
        for s in (-1, 1):
            torus(r * k + 1.2, 0.75, trim, at=(x + s * w / 2, 0, 0), rot=(0, 90, 0))


def striker(x, r, trim, stone, depth=9, facets=16):
    """The striking face: a stepped metal cap with a cut stone set in the end."""
    lathe([(r * 0.82, 0), (r * 0.98, 1.2), (r, 3), (r, depth - 2), (r * 0.9, depth)], trim, at=(x, 0, 0), rot=(0, 90, 0))
    torus(r * 0.80, r * 0.12, trim, at=(x, 0, 0), rot=(0, 90, 0))
    lathe([(0.1, -r * 0.24), (r * 0.42, -r * 0.23), (r * 0.72, -0.4), (r * 0.74, 2)], stone, at=(x, 0, 0), rot=(0, 90, 0), sides=facets)
    for i in range(12):
        a = TAU * i / 12
        ball(r * 0.055, trim, at=(x + 0.6, r * 0.92 * math.cos(a), r * 0.92 * math.sin(a)), detail=2)


# ====================================================================== LEGENDARY: griffin
BLUE = ['#C87A14', '#F2B438', '#F0AC30', '#1C62DC', '#0A2E94']
SCALE = ['#5A2806', '#A8620C', '#F2B438', '#FFE79A']
GOLDS = ['#8A4A08', '#E89A20', '#FFC84A', '#FFE08A']
SHOULDER = (17, 13)      # local x, z the wings turn about


def _griffin():
    g = cast_gold()
    pale = L.worked('#B87820', '#FFDC84', '#FFF0B8', edge='#FFFFFF', metal=1.0, rough=0.16, coat=0.4, soot='#6A3408', strength=0.05)
    plum = vcol(rough=0.24, metal_=0.85, coat=0.6, emit=0.05)
    sapph = fresnel('#0A2C9C', '#8AD0FF', emit=0.35, mid='#1E6CF0')
    return g, pale, plum, sapph


def griffin_haft():
    g, pale, plum, sapph = _griffin()
    haft(walnut('z'), L.leather('#1C4AA8'), g, g, top=-70, r=5.4)
    # a lion's tail winds up the haft and ends in a tuft below the grip
    tail = helix(z(-62), z(5), lambda k: 7.4 + 1.0 * k, 1.75, phase=2.6)
    tube([*tail, (-3, -9, z(10)), (1, -8, z(15))], 1.9, pale, radii=interp([0.7, 1, 1, 1, 0.9], len(tail) + 2))
    for i, (dx, l) in enumerate(((-8, 13), (8, 13), (-4.4, 17), (4.6, 17), (0, 20))):
        feather((dx * 0.3, -5 - i * 0.7, z(7)), (dx, -5.5 - i, z(7 + l)), 4.6, BLUE, plum, lift=1.6, bend=-dx * 0.12, quill=pale)
    cyl(6.8, 6, g, at=(0, 0, z(6)), bevel=2)
    torus(7.2, 1.3, pale, at=(0, 0, z(7.5)))


def griffin_head():
    g, pale, plum, sapph = _griffin()
    with head():
        drum(-40, 34, 17.5, walnut('x', 0.9), g, bands=((-31, 4), (27, 6)))
        striker(-50, 19.5, g, sapph, depth=13)
        # rear cap: a sapphire in a gold rose
        lathe([(18, 30), (17, 35), (11, 38), (4, 39.5), (0.1, 40)], g, rot=(0, 90, 0))
        # sapphire line and studs round the drum
        for a in range(-60, 91, 30):
            q = math.radians(a)
            ball(1.9, sapph, at=(27, -18.8 * math.cos(q), 18.8 * math.sin(q)), detail=3)
        # the breast: a shield of feathers over the middle of the drum
        rock(17, 13, 20, g, at=(13, -7, 6), amp=0.03, freq=1)
        sleeve([(10, -3, 27), (12, -7.5, 14), (13, -8.5, 0), (13, -7, -14)], [15, 17, 16, 9], 6, 9, SCALE, plum, 4.3, 13.5,
               arc=(5, 175), seed=4)
        # a ruff of blue feathers where the neck meets the breast
        # the arm and the talon that holds the block
        loft([(6, -18, 12), (-2, -23, 17), (-13, -21, 19.5), (-21, -15, 20)], [6.6, 6.2, 4.6, 4.4], [6.6, 6.0, 4.6, 4.4], g)
        sleeve([(-10, -21.5, 19), (0, -22.5, 17), (7, -18, 11)], [4.8, 6.4, 7.0], 4, 9, GOLDS, plum, 3.0, 7.5, arc=(0, 200), seed=6)
        for i, (x1, s) in enumerate(((-27, 1.0), (-19.5, 1.08), (-12, 1.0))):
            toe = []
            for d in (78, 50, 20, -10, -34):
                q = math.radians(d)
                r_ = 21.8 if d > 0 else 21.2
                toe.append((x1 + (78 - d) * 0.012 * (i - 1) * 3, -r_ * math.cos(q), r_ * math.sin(q)))
            loft(toe, [4.4 * s, 4.0 * s, 4.3 * s, 3.5 * s, 3.2 * s], [4.4, 3.6, 4.4, 3.2, 3.2], pale, n=44, sides=18,
                 cross=lambda u, a: (1 + 0.07 * math.sin(u * 22), 1 + 0.12 * math.sin(u * 22)))
            q0, q1 = toe[-1], (toe[-1][0] - 1, -15.6, -17.6)
            loft([toe[-2], q0, ((q0[0] + q1[0]) / 2, -20.4, -15.2), q1], [1.8, 4.0, 2.8, 0.2], [1.8, 4.0, 2.8, 0.2], sapph, n=20, sides=14)
        ball(6.4, g, at=(-20, -11, 20), scale=(1.5, 1.1, 0.7))


def griffin_crest():
    """Neck and head, looking down the strike. Nods about local (12, 22)."""
    g, pale, plum, sapph = _griffin()
    with head():
        loft([(15, -4, 14), (15, -4, 28), (9, -5, 40), (0, -6, 48)], [14, 12.4, 11.5, 11], [13, 12, 11, 10], g)
        sleeve([(5, -5.5, 45), (11, -5, 37), (15, -4.5, 27), (16, -5, 15)], [11.5, 12, 12.8, 14.4], 6, 11, SCALE, plum, 3.7, 13,
               arc=(-30, 210), seed=2)
        for i in range(11):
            a = math.radians(-14 + i * 21)
            o = Vector((math.cos(a), -math.sin(a), 0))
            b = Vector((15.4, -4.5, 21 - 1.6 * abs(math.sin(a)))) + Vector((o.x * 14.6, o.y * 13.6, 0))
            feather(b, b + Vector((o.x * 4, o.y * 3, -17 + 2 * (i % 2))), 4.5, BLUE, plum, normal=o, lift=1.8, barbs=7, quill=pale)
        hx, y, hz = -3, -6, 50
        # crest feathers swept back from the skull
        for i, (dx, dz, w) in enumerate(((27, 1, 4.0), (28, 9, 4.2), (24, 17, 4.0), (17, 23, 3.6))):
            feather((hx + 4, y + 3 - i, hz + 3 + i * 1.4), (hx + dx, y + 5 - i, hz + dz), w, BLUE, plum, bend=-2.6, lift=2, quill=pale)
        # skull, cheek and the two-tone hooked beak
        ball(1, g, at=(hx, y, hz), scale=(14.4, 11.4, 12.6))
        ball(1, g, at=(hx - 4, y - 5, hz - 3.6), scale=(9.6, 7.6, 7.6))
        loft([(hx - 7, y, hz + 1), (hx - 15, y, hz + 2.4), (hx - 22.6, y, hz - 2), (hx - 26.4, y, hz - 10), (hx - 24.6, y, hz - 17)],
             [10, 9.4, 6.9, 3.6, 0.3], [9, 7.6, 5.6, 3.0, 0.3], pale, n=44, sides=28)
        loft([(hx - 5, y, hz - 7), (hx - 13, y, hz - 10), (hx - 20, y, hz - 12.6)], [5.4, 4.0, 0.8], [6.8, 4.6, 0.8], pale, n=24, sides=20)
        tube([(hx - 7.6, y - 8.2, hz - 5.4), (hx - 13, y - 7.8, hz - 5.6), (hx - 18, y - 6, hz - 6.8), (hx - 22.4, y - 3.8, hz - 10.4)], 0.8,
             mat('#5A2A08', rough=0.5), radii=[1.2, 1, 0.8, 0.3])
        # the blue cere with its nostril
        loft([(hx - 8.0, y, hz + 1.6), (hx - 11.8, y, hz + 2.4)], [11, 10.6], [9.8, 8.6], sapph, n=10, sides=32)
        ball(1.2, mat('#3A1A08', rough=0.6), at=(hx - 15.4, y - 7.4, hz + 5.0), scale=(1.5, 0.6, 0.8), detail=3)
        # the eye under a heavy brow
        torus(4.7, 1.1, pale, at=(hx - 1.6, y - 10.4, hz + 1.8), rot=(86, 0, 0), scale=(1.08, 0.94, 1))
        ball(4.6, fresnel('#0830C0', '#C8F4FF', emit=1.3, mid='#1E90FF', blend=0.35), at=(hx - 1.6, y - 9.6, hz + 1.8), scale=(1.05, 0.62, 0.92))
        ball(2.1, mat('#04081C', rough=0.05, coat=1.0), at=(hx - 2.4, y - 12.0, hz + 1.6), scale=(0.8, 0.4, 1.2), detail=3)
        ball(0.95, glow('#FFFFFF', 4), at=(hx - 3.8, y - 12.8, hz + 3.4), detail=2)
        loft([(hx - 10.6, y - 9.4, hz + 2.4), (hx - 4.6, y - 12.4, hz + 6.0), (hx + 3, y - 11.0, hz + 9.6), (hx + 12, y - 6, hz + 14.6)],
             [1.6, 2.6, 2.4, 0.3], [1.8, 3.2, 2.2, 0.4], pale, n=26, sides=16)
        # ears, tall and tufted
        for dx, dy, k in ((4.5, 4, 0.92), (3.4, -5, 1.0)):
            b = Vector((hx + dx, y + dy, hz + 8.4))
            loft([tuple(b), tuple(b + Vector((3.4, 0, 9 * k))), tuple(b + Vector((9.4, 0, 22 * k)))], [5.0, 4.6, 0.2], [3.4, 2.6, 0.2], g, n=24, sides=18)
            feather(b + Vector((0.6, -3.1, 1)), b + Vector((7.4, -2.3, 17.5 * k)), 2.7, ['#0E3FA8', '#2E7CE8', '#8AC8FF'], plum, bend=-0.8)
        # cheek feathers lap the jaw
        for i in range(5):
            a = math.radians(-128 + i * 32)
            p = Vector((hx + 2, y - 9.4, hz - 2.6))
            d = Vector((-math.sin(a) * 0.9 + 0.3, -0.05, -abs(math.cos(a)) * 0.9 - 0.2)).normalized()
            feather(p + d * 2, p + d * 11.4, 2.9, GOLDS, plum, lift=1.4)


def griffin_lid():
    g, pale, plum, sapph = _griffin()
    with head():
        ball(4.7, g, at=(-4.6, -17.0, 52.6), scale=(1.06, 0.62, 0.98))
        tube([(-9.2, -19.6, 52), (-4.6, -20.4, 50.4), (0, -19.4, 52)], 0.55, mat('#6A3408', rough=0.4), radii=[0.4, 1, 0.4])


def griffin_quill():
    """The long blue-tipped flight feathers of one wing. Turns about SHOULDER."""
    g, pale, plum, sapph = _griffin()
    sx, sz = SHOULDER
    with head(rot=(9, 0, 6)):
        for i in range(7):
            a = math.radians(26 + i * 9.4)
            ln = 57 + 11 * math.sin((i + 1) / 7 * PI * 0.62)
            b = Vector((sx + 14 * math.cos(a), 11 + i * 1.0, sz + 10 * math.sin(a)))
            tip = Vector((sx + ln * math.cos(a), 9 + i * 1.0, sz + ln * math.sin(a)))
            feather(b, tip, 6.2, BLUE[1:], plum, bend=3.4, lift=2.4, barbs=17, n=60, m=15, quill=pale)


def griffin_wing():
    """The covert feathers and the gold wing arm, over the flight feathers."""
    g, pale, plum, sapph = _griffin()
    sx, sz = SHOULDER
    with head(rot=(9, 0, 6)):
        for row, (r0, ln, w, n, y) in enumerate(((13, 28, 5.4, 6, 7), (7, 22, 4.8, 5, 3.4))):
            for i in range(n):
                a = math.radians(22 + i * 62 / (n - 1) + row * 2)
                b = Vector((sx + r0 * math.cos(a), y + i * 0.5, sz + r0 * math.sin(a)))
                tip = Vector((sx + (r0 + ln) * math.cos(a), y - 1 + i * 0.5, sz + (r0 + ln) * math.sin(a)))
                feather(b, tip, w, GOLDS if row else ['#E89A20', '#FFC84A', '#4C94F0', '#1650C0'], plum, bend=1.8, lift=2.4, barbs=9, quill=pale)
        # the arm along the leading edge
        loft([(sx - 3, -1, sz - 2), (sx - 4, 0, sz + 14), (sx + 2, 2, sz + 31), (sx + 10, 5, sz + 43)], [6.6, 5.4, 3.9, 0.6],
             [5.4, 4.8, 3.4, 0.6], g, n=40, sides=20)
        scroll(sx - 1.5, sz + 1.5, 5.6, 1.25, pale, depth=-6.6, radius=1.25, phase=1.6)
        for i, (px, pz) in enumerate(((sx - 3.6, sz + 13.5), (sx - 1.2, sz + 21.5), (sx + 2.4, sz + 29))):
            ball(1.7 - i * 0.2, sapph, at=(px, -4.6 + i * 1.3, pz), detail=3)


def griffin_feather():
    g, pale, plum, sapph = _griffin()
    feather((-11, 0, 0), (11, 0, 3), 4.4, GOLDS, plum, bend=1.8, lift=2, quill=pale)


# ====================================================================== CELESTIAL: cometstag
SKY_R = 33.0


def _stag():
    w = white_gold()
    warm = L.worked('#A8702A', '#FFD27A', '#FFEEC0', edge='#FFFFFF', metal=1.0, rough=0.16, coat=0.5, soot='#5A3A18', strength=0.05)
    ice = fresnel('#C87408', '#FFFBE6', emit=0.5, mid='#FFCB58', metal_=0.1)       # comet light, frozen: pale gold
    deep = fresnel('#1C0A28', '#C08A70', emit=0.25, mid='#42184C', rough=0.3)                  # night enamel, a violet near black
    return w, warm, ice, deep


def cometstag_haft():
    w, warm, ice, deep = _stag()
    haft(mat('#FFF0D6', rough=0.3, coat=1.0), L.leather('#F6E6CA'), cast_gold(), w, top=-62, r=5.2)
    # a ribbon of starlight winds up the shaft
    tube(helix(z(-32), z(-58), 6.0, 1.3), 1.1, ice)
    # a drop of comet ice in a white gold claw
    for i in range(4):
        a = TAU * i / 4 + 0.4
        tube([(6.5 * math.cos(a), 6.5 * math.sin(a), z(6)), (8.2 * math.cos(a), 8.2 * math.sin(a), z(12)), (3.4 * math.cos(a), 3.4 * math.sin(a), z(21))],
             1.5, w, radii=[1.2, 1, 0.3])
    lathe([(0.1, z(5)), (5.4, z(8)), (6.4, z(13)), (3.6, z(20)), (0.1, z(26.5))], ice, sides=8)
    # the cup under the ring
    lathe([(5.6, z(-58)), (6.6, z(-50)), (9.6, z(-45.5)), (6, z(-44))][::-1], w)


def cometstag_head():
    """The ring of sky: a disc of night in a white gold hoop, the striking stone at its left."""
    w, warm, ice, deep = _stag()
    with head(rot=(6, 0, 12)):
        night = mat('#1C0E28', rough=0.6, emit='#1C0E28', strength=0.3)
        noisy(night, [(0.32, '#10061C'), (0.48, '#240D30'), (0.6, '#5E2646'), (0.71, '#FFB860')], scale=1.05, detail=5, distort=1.2, emit=0.55)
        # no shine on the sky: it would turn the night grey
        K._nodes(night)[2].inputs['Specular IOR Level'].default_value = 0.05
        cyl(SKY_R, 5, night, at=(0, 2, 0), rot=(90, 0, 0), sides=96)
        torus(SKY_R + 1.5, 4.0, deep, rot=(90, 0, 0))
        torus(SKY_R + 1.5, 1.0, w, at=(0, -3.6, 0), rot=(90, 0, 0))
        torus(SKY_R - 2.6, 1.5, warm, at=(0, -3.2, 0), rot=(90, 0, 0))
        torus(SKY_R + 5.4, 1.7, warm, at=(0, -1.4, 0), rot=(90, 0, 0))
        # hours of the night: little stones round the hoop
        for i in range(16):
            a = TAU * (i + 0.5) / 16
            if abs(math.cos(a) + 1) < 0.12 or math.sin(a) < -0.9:
                continue
            ball(1.9 if i % 2 else 1.3, ice if i % 2 else warm, at=((SKY_R + 1.5) * math.cos(a), -4.8, (SKY_R + 1.5) * math.sin(a)), detail=3)
        R = seeded(8)
        for i in range(34):
            a, q = R.uniform(0, TAU), (SKY_R - 5) * math.sqrt(R.random())
            ball(R.choice((0.35, 0.45, 0.8)), glow('#FFF4D0', 4), at=(q * math.cos(a), -0.8, q * math.sin(a)), detail=2)
        # the striking head grows out of the hoop
        lathe([(14.5, -47), (16.4, -45), (16.4, -40), (13, -37), (11.4, -32), (12.4, -27)], w, rot=(0, 90, 0))
        torus(16.6, 1.1, warm, at=(-42.6, 0, 0), rot=(0, 90, 0))
        torus(12.4, 1.2, warm, at=(-33.4, 0, 0), rot=(0, 90, 0))
        lathe([(0.1, -52), (7.6, -51), (12.6, -47.4), (13.4, -45)], ice, rot=(0, 90, 0), sides=12)
        torus(13.4, 1.5, w, at=(-46.6, 0, 0), rot=(0, 90, 0))
        # and is balanced by a tail of cut comet ice
        lathe([(12, 28), (12.4, 33), (9, 37), (9.6, 40)], w, rot=(0, 90, 0))
        torus(10, 1.2, warm, at=(39.6, 0, 0), rot=(0, 90, 0))
        for ln, r_, zz, rot_ in ((19, 5.6, 0, 90), (13, 4.2, 5, 66), (13, 4.2, -5, 114)):
            crystal(ln, r_, ice, at=(37, -2 if zz else -1, zz), rot=(0, rot_, 0))


def cometstag_stag():
    """The stag in mid leap, to the left, over the rim of the ring."""
    _, warm, ice, deep = _stag()
    w = pearl_gold()
    with head(rot=(6, 0, 12)):
        y = -13
        # trunk: haunch, waist, deep chest
        loft([(24, y, -7), (17, y, -2), (4, y, 1.5), (-8, y, 5), (-15, y, 8.5)], [6.5, 9.4, 7.4, 9.6, 6.4], [5.6, 8.0, 6.8, 8.6, 6], w, n=50, sides=28)
        # neck and mane
        loft([(-9, y, 6), (-16, y, 15), (-20, y, 25), (-21.4, y, 31)], [8.8, 6.6, 4.9, 4.4], [7.6, 5.8, 4.4, 4.2], w, n=36, sides=24)
        for i in range(15):
            u, side_ = (i // 3) / 4, i % 3
            p = Vector((-24 + 9 * u + side_ * 3.6, y - 4.2 - 3.6 * u - (1.6 if side_ == 1 else 0), 27 - 19 * u + side_ * 1.6))
            feather(p, p + Vector((-3.6 + 2.6 * side_ + 1.5 * u, -1.0, -14)), 2.7, ['#B88A54', '#FFEED0', '#FFFFFF'], vcol(rough=0.24, metal_=0.6, coat=0.5), lift=1.4, barbs=5)
        # head
        loft([(-17.4, y, 34.5), (-22.6, y, 35), (-29, y, 31), (-34.6, y, 27), (-36.6, y, 25.6)], [4.0, 5.4, 4.2, 2.9, 1.6], [4.0, 4.8, 3.6, 2.7, 1.6], w, n=40, sides=24)
        ball(1.5, mat('#3A1C12', rough=0.2, coat=1), at=(-36.8, y - 0.6, 26.8), scale=(0.9, 1.1, 0.8), detail=3)
        ball(1.9, fresnel('#2A0E04', '#FFF0C0', emit=0.9, mid='#E87A10'), at=(-25.4, y - 4.0, 34.0), scale=(1.15, 0.6, 0.95), detail=4)
        for dy, k in ((-3.6, 1.0), (3, 0.9)):
            loft([(-17.5, y + dy, 37), (-12, y + dy * 1.5, 40.5), (-6.4, y + dy * 1.7, 40.4)], [1.6, 2.7 * k, 0.2], [1.2, 1.2, 0.2], w, n=18, sides=14)
        # legs: fore tucked and reaching, hind thrown back
        def leg(pts, r_, mat_=w):
            loft([(a, y + b, c) for a, b, c in pts], r_, r_, mat_, n=46, sides=18)
            a, b, c = pts[-1]
            a0, b0, c0 = pts[-2]
            d = (Vector((a, b, c)) - Vector((a0, b0, c0))).normalized()
            e = Vector((a, y + b, c))
            loft([tuple(e - d * 1.0), tuple(e + d * 3.4)], [1.9, 2.5], [1.9, 2.3], warm, n=8, sides=14)
        leg([(-12, -5, 4), (-23, -6, 3), (-32, -6, -3), (-28, -6, -9), (-24, -6, -12)], [5.4, 3.9, 2.8, 2.0, 1.6])
        leg([(-11, 4, 2), (-22, 5, -3), (-29, 5, -11), (-24, 5, -17), (-20, 5, -20)], [4.8, 3.4, 2.5, 1.8, 1.5], w)
        leg([(20, -5, -6), (27, -6, -15), (36, -6, -14), (43, -6, -22), (48, -6, -29)], [8.0, 5.4, 3.2, 2.3, 1.7])
        leg([(20, 4, -8), (24, 5, -19), (32, 5, -21), (36, 5, -29), (40, 5, -36)], [7.0, 4.6, 2.9, 2.1, 1.6], w)
        # tail and a girdle of stars
        for i in range(4):
            feather((26, y - 1, -3), (36 + i, y - 2, 6 - i * 5), 2.8, ['#B88A54', '#FFEED0', '#FFD87C'], vcol(rough=0.24, metal_=0.6, coat=0.5), lift=1.6, barbs=6)
        for i, (px, pz) in enumerate(((16, 0.5), (9, 2.5), (1.5, 1.4), (-6, 6.5), (-12.6, 12.6))):
            K.ball(1.35, ice, at=(px, y - (8.4 if i in (0, 3) else 7.4) + (1.4 if i == 4 else 0), pz), detail=3)
        scroll(18.5, -4, 4.6, 1.3, cast_gold(), depth=y - 8.4, radius=0.7, phase=0.6)
        scroll(-8, 4.5, 3.8, 1.2, cast_gold(), depth=y - 9.0, radius=0.65, phase=2.6)


def _antler(at, k, lean, m_, y):
    """One antler: a beam and five tines, each tipped with a spark. `at` = the brow, lean in degrees."""
    a = math.radians(lean)

    def q(x, zz):
        return Vector((at[0] + k * (x * math.cos(a) + zz * math.sin(a)), y, at[1] + k * (zz * math.cos(a) - x * math.sin(a))))

    beam = [q(0, 0), q(-3, 8), q(0, 20), q(9, 29), q(22, 33)]
    loft(beam, [2.5, 2.4, 2.4, 2.2, 1.7], [2.2] * 5, m_, n=60, sides=16, power=1.1)
    for b, m, t in (((-2.6, 7), (-9, 9), (-14, 16)), ((-1.6, 15), (-8, 21), (-10, 31)), ((4, 25), (1, 33), (3, 43)), ((13, 31), (13, 38), (18, 47)),
                    ((21, 33), (28, 37), (33, 44))):
        loft([q(*b), q(*m), q(*t)], [2.1, 1.7, 0.3], [2.0, 1.6, 0.3], m_, n=26, sides=14)
        ball(1.35, glow('#FFFAE4', 3), at=tuple(q(*t)), detail=3)


def cometstag_antlers():
    """Two antlers of gold with the light in them. Turn about the brow, local (-19, 38)."""
    w, warm, ice, deep = _stag()
    far = fresnel('#8A4E08', '#FFDE98', emit=0.35, mid='#D08C20', metal_=0.4)
    near = fresnel('#E89A18', '#FFFDF0', emit=0.6, mid='#FFD670', metal_=0.3)
    with head(rot=(6, 0, 12)):
        _antler((-15, 38), 0.92, 27, far, -9)
        _antler((-20.4, 37.6), 0.94, 3, near, -17)
        torus(2.6, 0.9, warm, at=(-20.4, -17, 38.4))


def cometstag_tail():
    """The comet's tail the antlers stream into: ribbons of light glass, faded out by soften()."""
    w, warm, ice, deep = _stag()
    glass = fresnel('#F29A30', '#FFF6E0', emit=0.85, mid='#FFD48A', metal_=0.0)
    amber = fresnel('#C05810', '#FFD69A', emit=0.65, mid='#F49A34', metal_=0.0)
    with head(rot=(6, 0, 12)):
        for pts, r_, m_, y in (([(-2, 60), (16, 70), (40, 66), (62, 48), (76, 22)], 4.4, glass, -8), ([(6, 58), (26, 61), (46, 54), (62, 38), (70, 14)], 3.6, amber, -5),
                               ([(4, 52), (24, 53), (42, 45), (55, 29), (60, 8)], 3.0, glass, -3), ([(-4, 66), (20, 74), (48, 69), (70, 53), (81, 34)], 2.2, amber, -6)):
            loft([(x, y, zz) for x, zz in pts], [0.3, r_ * 0.8, r_, r_ * 0.7, 0.2], [0.3, 1.8, 2.0, 1.4, 0.2], m_, n=80, sides=14, power=1.2)
        R = seeded(3)
        for i in range(26):
            u = R.random()
            p = spline([(6, 0, 62), (30, 0, 64), (52, 0, 50), (70, 0, 22)], 40)[int(u * 39)]
            ball(R.uniform(0.5, 1.5) * (1 - 0.5 * u), glow('#FFFAE4', 3), at=(p.x + R.uniform(-7, 7), -10, p.z + R.uniform(-8, 8)), detail=2)


def cometstag_star():
    w, warm, ice, deep = _stag()
    plate(star_outline(9, 3.8, 5), 3.6, ice, bevel=1.0)
    ball(1.8, warm, at=(0, -2.4, 0), detail=3)


# ====================================================================== LEGENDARY: krakenchest
def _kraken():
    g = cast_gold()
    bronze = L.worked('#0C4A44', '#A8622A', '#E8A050', edge='#FFD898', metal=0.9, rough=0.26, coat=0.5, soot='#0A6A5C', dirt=0.9, strength=0.1, relief='fine')
    skin = vcol(rough=0.22, metal_=0.55, coat=0.9, emit=0.05, bump=0.12, bump_scale=16)
    cup = L.worked('#7A3A10', '#F4C078', '#FFE8C0', edge='#FFFFFF', metal=0.5, rough=0.25, coat=0.8, soot='#7A3210')
    pearl = fresnel('#F4E8E0', '#FFFFFF', emit=0.25, mid='#D8F0EC', metal_=0.1)
    return g, bronze, skin, cup, pearl


ARM = ['#0A5A54', '#128878', '#2CB49C', '#E09A48']


def arm(ctrl, r0, skin, cup, colors=None, n=90, tip=0.35, face=(0, -1, 0), cups=17, off=0.62):
    """A tapering arm with a row of suckers. `off` = how far the suckers sit towards the inside of the curl (-1 to 1)."""
    radii = [r0, r0 * 0.96, r0 * 0.86, r0 * 0.7, r0 * 0.5, tip]
    loft(ctrl, radii, radii, skin, n=n, sides=24, normal=face, colors=colors or ARM,
         cross=lambda u, a: (1 + 0.035 * math.sin(u * 70), 1 + 0.035 * math.sin(u * 70)))
    pts = spline(ctrl, 200)
    fr = frames(pts, face)
    rr = interp(radii, 200)
    ball(tip * 1.02, skin, at=tuple(pts[-1]), detail=3)
    d, nxt, k = 0.0, r0 * 0.5, 0
    for i in range(1, 194):
        d += (pts[i] - pts[i - 1]).length
        if d >= nxt and k < cups:
            t, s, u = fr[i]
            rad = rr[i] * 0.5
            out = (s * off + u * math.sqrt(max(0.05, 1 - off * off))).normalized()
            c = pts[i] + out * (rr[i] * 0.93)
            o = torus(rad, rad * 0.42, cup)
            o.location = c * U
            o.rotation_mode = 'QUATERNION'
            o.rotation_quaternion = out.to_track_quat('Z', 'Y')
            ball(rad * 0.62, mat('#5A2410', rough=0.5), at=tuple(c - out * rad * 0.25), detail=2)
            nxt = d + max(1.6, rad * 2.75)
            k += 1


BOX = (-34, 36, -20, 6)      # the chest: local x and z


def krakenchest_haft():
    """One arm is the haft: it winds round a bronze core and curls at the foot."""
    g, bronze, skin, cup, pearl = _kraken()
    cyl(5.0, 78, walnut('z'), at=(0, 0, z(-32)))
    n = 13
    path = []
    for i in range(n):
        k = i / (n - 1)
        a = 2.4 + k * TAU * 2.35
        r_ = 5.4
        path.append((r_ * math.cos(a), r_ * math.sin(a), z(-62 + 66 * k)))
    path += [(-4, -4, z(11)), (-2, -6, z(18)), (6, -6, z(21)), (11, -6, z(15)), (7.4, -6, z(9.5)), (4, -6, z(13))]
    radii = [6.6, 6.2, 5.6, 5.0, 4.4, 3.8, 3.0, 1.2]
    loft(path, radii, radii, skin, n=220, sides=22, normal=(0, -1, 0), colors=ARM)
    pts = spline(path, 260)
    rr = interp(radii, 260)
    for i in range(6, 250, 7):
        p = pts[i]
        q = Vector((p.x * 0.6, p.y, 0)) if i < 185 else Vector((0, -1, 0))
        if q.y > 1.5:
            continue
        out = q.normalized()
        c = p + out * rr[i] * 0.92
        rad = rr[i] * 0.4
        o = torus(rad, rad * 0.42, cup)
        o.location = c * U
        o.rotation_mode = 'QUATERNION'
        o.rotation_quaternion = out.to_track_quat('Z', 'Y')
    for y in (-46, 2):
        cyl(8.4, 4.4, g, at=(0, 0, z(y)), bevel=1.4)
        torus(8.6, 0.9, g, at=(0, 0, z(y) + 2.2))
        torus(8.6, 0.9, g, at=(0, 0, z(y) - 2.2))


def krakenchest_head():
    """The open chest with its hoard, the striking boss on its left side, and the arms that stay put."""
    g, bronze, skin, cup, pearl = _kraken()
    x0, x1, z0, z1 = BOX
    dp = 32
    with head(rot=(12, 0, 15)):
        w = walnut('x', 0.85)
        cz, hz, cx, wx = (z0 + z1) / 2, z1 - z0, (x0 + x1) / 2, x1 - x0
        planks = 3
        for i in range(planks):
            hh = hz / planks
            box(wx, dp, hh - 0.5, w, at=(cx, 0, z0 + hh * (i + 0.5)), bevel=1.3)
        box(wx - 2, dp - 2, hz - 1, mat('#2A130C', rough=0.8), at=(cx, 0, cz), bevel=0.5)
        # gold bands with nails, corners, lock
        for x in (x0 + 5, x1 - 5):
            box(6.6, dp + 2.6, hz + 1.6, g, at=(x, 0, cz), bevel=1.2)
            for zz in (z0 + 4, cz, z1 - 4):
                ball(1.5, g, at=(x, -dp / 2 - 1.5, zz), detail=3)
        for zz in (z0 + 1.4, z1 - 1.4):
            box(wx + 2.0, dp + 2.0, 3.2, g, at=(cx, 0, zz), bevel=1.0)
        # the hoard
        R = seeded(12)
        coin_ = mat('#FFC53F', metal=0.75, rough=0.24, coat=0.6, emit='#FF9A10', strength=0.22)
        for i in range(64):
            a, q = R.uniform(0, TAU), math.sqrt(R.random())
            px, py = cx + q * 30 * math.cos(a), q * 13 * math.sin(a)
            top = z1 + 8.4 * (1 - q * q) - 0.6
            cyl(4.2, 1.2, coin_, at=(px, py, top), rot=(R.uniform(-48, 38), R.uniform(-38, 38), 0), bevel=0.4, sides=28)
        for px, py, r_ in ((-12, -9, 3.8), (-3, -11, 3.0), (9, -10, 4.2), (18, -9, 3.0), (-21, -9, 2.9), (3.6, -7, 3.6), (25, -7, 2.4)):
            ball(r_, pearl, at=(px, py, z1 + 4.6 + (r_ - 3) * 0.8 + (3 if py > -8 else 0)), detail=4)
        jewel(4.2, 4.2, gem('#18C8A0', 0.5), at=(-16, -8, z1 + 9), rot=(-20, 10, 20))
        jewel(3.6, 3.6, gem('#FF7A1A', 0.5), at=(14.6, -7, z1 + 9.6), rot=(-20, -14, -10))
        # the lock plate: a pearl in a gold shell
        plate([(-7, 6.5), (7, 6.5), (7.6, -2), (0, -9), (-7.6, -2)], 3.4, g, at=(cx, -dp / 2 - 2, z1 - 9), bevel=1.2)
        torus(4.2, 1.2, g, at=(cx, -dp / 2 - 4, z1 - 8), rot=(90, 0, 0))
        ball(3.8, fresnel('#0A6A5C', '#D8FFF4', emit=0.7, mid='#20D8B4'), at=(cx, -dp / 2 - 4, z1 - 8), scale=(1, 0.7, 1), detail=4)
        # the striking boss
        lathe([(15.4, 0), (17.2, 1.4), (17.4, 5), (15.6, 8), (15, 13)], g, at=(-49, 0, -7), rot=(0, 90, 0))
        torus(14.6, 1.9, g, at=(-49, 0, -7), rot=(0, 90, 0))
        lathe([(0.1, -3.6), (8, -3.2), (13, -0.6), (13.4, 2)], fresnel('#0A5A54', '#C8FFF0', emit=0.3, mid='#1EB49C'), at=(-49, 0, -7), rot=(0, 90, 0), sides=14)
        # two arms hug the front, one climbs the right side
        arm([(31, 10, -21), (30, -10, -25), (24, -21, -18), (13, -22, -14), (6, -21, -19), (10, -22, -25), (15, -22, -22)], 5.6, skin, cup, off=-0.5)
        arm([(-22, 12, -20), (-25, -8, -26), (-22, -21, -20), (-12, -22, -15), (-6, -21.5, -20), (-10, -22, -25)], 5.0, skin, cup, off=0.5)
        arm([(39, 8, -16), (44, 0, -8), (43, -8, 3), (36, -16, 5), (30, -20, -3), (35, -21, -9), (39, -20, -4)], 5.2, skin, cup, off=0.4)


def krakenchest_lid():
    """The domed lid with the two arms that hold it. Opens about local (36, 7)."""
    g, bronze, skin, cup, pearl = _kraken()
    x0, x1, z0, z1 = BOX
    dp = 33
    with head(rot=(12, 0, 15)):
        w = walnut('x', 0.85)
        cx = (x0 + x1) / 2
        lift = 13.5

        def dome(x_a, x_b, r_in, r_out, m_, segs=22, lo=0, hi=180):
            def fn(u, v):
                a = math.radians(lo + (hi - lo) * v)
                return (x_a + (x_b - x_a) * u, -(dp / 2 + r_out) * math.cos(a), lift + z1 - 5 + (17 + r_out) * math.sin(a)), None
            o = surface(6, segs, fn, m_, wrap=False)
            s_ = o.modifiers.new('t', 'SOLIDIFY')
            s_.thickness = 2.6 * U
            return o

        for i in range(6):
            dome(x0 - 0.6, x1 + 0.6, 0, 0, w, segs=7, lo=i * 30 + 1.2, hi=(i + 1) * 30 - 1.2)
        for x in (x0, x1):
            pts = [(x, -(dp / 2) * math.cos(math.radians(a)), lift + z1 - 5 + 17 * math.sin(math.radians(a))) for a in range(0, 181, 12)]
            pts2 = [(p[1], p[2]) for p in pts]
            o = extrude([(a, b) for a, b in pts2], 1.6, w, at=(x, 0, 0), rot=(0, 0, 90), bevel=0.3)
        for x in (x0 + 5, x1 - 5):
            dome(x - 3.4, x + 3.4, 0, 1.6, g, segs=30)
            for a in (18, 50, 84):
                q = math.radians(a)
                ball(1.5, g, at=(x, -(dp / 2 + 1.8) * math.cos(q), lift + z1 - 5 + 18.8 * math.sin(q)), detail=3)
        box(x1 - x0 + 2.6, 3.6, 3.8, g, at=(cx, -dp / 2, lift + z1 - 4.6), bevel=1.1)
        # the two arms on top: one curls over the front, one rears up like a question
        arm([(30, 14, 22), (22, 6, 38), (8, -8, 39.5), (-3, -18, 31), (-3, -21, 21), (4, -22, 16), (9, -22, 21), (5, -22, 25)], 6.2, skin, cup, off=-0.45)
        arm([(-10, 14, 20), (-17, 6, 34), (-24, -6, 37), (-29, -16, 27), (-26, -21, 18), (-19, -22, 17), (-18, -22, 23)], 5.2, skin, cup, off=0.45)


def krakenchest_eyes():
    """What looks out of the gap when the lid lifts."""
    dark = mat('#0A2A28', rough=0.4, coat=0.6)
    with head(rot=(12, 0, 15)):
        ball(1, mat('#0A4644', rough=0.35, coat=0.8), at=(2, 4, 14), scale=(26, 8, 13.4))
        for x in (-10, 11):
            ball(6.4, fresnel('#FF8A08', '#FFF6B0', emit=1.1, mid='#FFC020'), at=(x, -5, 17.6), scale=(1.1, 0.6, 1))
            ball(1, dark, at=(x - 0.6, -9.3, 17.4), scale=(3.3, 0.8, 1.5), detail=3)
            ball(1.2, glow('#FFFFFF', 4), at=(x - 2.4, -9.8, 20), detail=2)
            loft([(x - 7.6, -5.4, 19 + (3 if x < 0 else 1.4)), (x, -9.2, 22.6), (x + 7.6, -5.4, 19 + (1.4 if x < 0 else 3))], [0.6, 2.4, 0.6], [1, 2.6, 1], mat('#0E5C54', rough=0.35, coat=0.8), n=20, sides=12)


def krakenchest_arml():
    """The arm that slams: it rears over the striking boss. Turns about local (-24, -14)."""
    g, bronze, skin, cup, pearl = _kraken()
    with head(rot=(12, 0, 15)):
        arm([(-22, 8, -22), (-33, 6, -29), (-46, 2, -29), (-57, -2, -18), (-59, -4, -2), (-52, -6, 11), (-42, -8, 14), (-37, -9, 7), (-42, -9, 2)], 6.2, skin, cup, off=-0.6, cups=20)


def krakenchest_armr():
    """The free arm at the right that sways. Turns about local (34, -10)."""
    g, bronze, skin, cup, pearl = _kraken()
    with head(rot=(12, 0, 15)):
        arm([(32, 12, -14), (46, 12, -17), (57, 10, -8), (59, 8, 8), (52, 6, 22), (55, 5, 36), (66, 4, 40), (71, 3, 32), (66, 3, 27)], 6.4, skin, cup, off=0.6, cups=22)


def krakenchest_coin():
    g = cast_gold(0.15)
    cyl(8, 2.4, g, rot=(82, 0, 12), bevel=0.8)
    torus(6.6, 0.7, g, at=(0.2, -1.6, 0.2), rot=(82, 0, 12))
    plate(star_outline(4.4, 2, 5), 1.4, g, at=(0.3, -2, 0.2), rot=(-8, 0, 12), bevel=0.4)


# ====================================================================== CELESTIAL: moongarden
def _moon():
    w = white_gold()
    stone = noisy(mat('#FFF0D8', rough=0.42, coat=0.45, emit='#FFE4B8', strength=0.1),
                  [(0.32, '#E2BC88'), (0.44, '#FAE6C4'), (0.6, '#FFF8E6')], scale=1.6, detail=4, bump=0.3)
    leaf = noisy(mat('#2F9A3A', rough=0.6, emit='#2F9A3A', strength=0.08), [(0.35, '#14601F'), (0.5, '#2FA03A'), (0.66, '#8EDB50')], scale=7, emit=0.12, bump=0.7)
    roof = fresnel('#06402A', '#8CF0B4', emit=0.18, mid='#0E8A50')
    lamp = glow('#FFA830', 1.9)
    bark = L.worked('#3A1C0E', '#7E4424', '#B87440', metal=0.0, rough=0.42, coat=0.4, soot='#1E0E06')
    return w, stone, leaf, roof, lamp, bark


ARC = [(math.radians(68 + 262 * i / 12)) for i in range(13)]
ARC_AT, ARC_R = (5, 1), 36.0


def on_arc(a, r_=ARC_R):
    return ARC_AT[0] + r_ * math.cos(a), ARC_AT[1] + r_ * math.sin(a)


def moongarden_haft():
    w, stone, leaf, roof, lamp, bark = _moon()
    haft(walnut('z'), L.leather('#1E7A3C'), cast_gold(), w, top=-58, r=5.2)
    # two dark roots wind down from the garden
    for ph in (0.4, 3.5):
        tube(helix(z(-56), z(-32), 6.2, 1.0, phase=ph), 1.3, bark)
    # a drop of water, held at the foot
    lathe([(5.6, z(4)), (7.6, z(7)), (6.8, z(10)), (4, z(11))][::-1], w)
    lathe([(0.1, z(9)), (4.6, z(11.6)), (6.2, z(16)), (4.8, z(20.5)), (0.1, z(23.4))][::-1], fresnel('#0A6A38', '#F0FFE8', emit=0.45, mid='#34D47C'), sides=48)
    for i in range(4):
        a = TAU * i / 4 + 0.7
        tube([(6.6 * math.cos(a), 6.6 * math.sin(a), z(8)), (7.2 * math.cos(a), 7.2 * math.sin(a), z(14)), (4.4 * math.cos(a), 4.4 * math.sin(a), z(20))], 1.0, w, radii=[1.2, 1, 0.3])


def night_side(w):
    """The dark of the moon: a disc of night glass inside the crescent, so its inner edge and the garden read."""
    ox, oz = ARC_AT
    def sky(u, v):
        a, q = TAU * v, 35.0 * u
        x_, z_ = q * math.cos(a), q * math.sin(a)
        # moonrise: a clear blue low behind the pavilion, near black under the crescent
        k = max(0.0, 1 - math.hypot((x_ - 6) / 31, (z_ - 7) / 29)) ** 1.0
        n_ = 0.5 + 0.5 * noise.noise(Vector((x_ * 0.09, z_ * 0.09, 3.0)))
        c = interp([lin('#06141E'), lin('#0C3A48'), lin('#3E9C94')], 101)[min(100, int(100 * min(1, k * (0.75 + 0.4 * n_))))]
        return (ox + x_, 5.0 - 3.0 * math.sqrt(max(0, 1 - u * u)), oz + z_), c
    surface(40, 96, sky, vcol(rough=0.6, coat=0.0, emit=0.75), caps=False)
    torus(35, 1.0, w, at=(ox, 5, oz), rot=(90, 0, 0))
    star = glow('#FFF0C8', 1.2)
    for x_, z_, r_ in ((-6, 22, 0.8), (7, 28, 0.6), (17, 20, 0.9), (25, 13, 0.6), (-13, 10, 0.6), (28, 0, 0.6), (13, 27, 0.45), (-2, 14, 0.45), (22, 22, 0.45)):
        ball(r_, star, at=(ox + x_, 1.2, oz + z_), detail=2)


def moongarden_head():
    """The crescent, its back the striking side. The garden stands in its arms."""
    w, stone, leaf, roof, lamp, bark = _moon()
    with head(rot=(8, 0, 13)):
        n = 12
        path = [(on_arc(a)[0], 0, on_arc(a)[1]) for a in ARC]
        wide = [0.5, 4.2, 7.4, 9.8, 11.4, 12.2, 12.4, 12.2, 11.4, 9.8, 7.4, 4.2, 0.5]
        loft(path, wide, [w_ * 0.98 for w_ in wide], stone, n=150, sides=56)
        night_side(w)
        # craters with worn rims
        shade = mat('#C08E5C', rough=0.6)
        for deg, off, r_ in ((146, 0, 5.0), (166, -4, 2.8), (124, -1, 3.0), (212, 3, 4.4), (236, -4, 2.8), (194, -5, 2.0), (108, 0, 2.0), (133, 5, 1.6), (226, 6, 1.8)):
            a = math.radians(deg)
            px, pz = on_arc(a, ARC_R + off)
            u = (deg - 68) / 262 * 12
            rad = wide[int(u)] * 0.97
            py = -math.sqrt(max(1, rad * rad - off * off))
            torus(r_, r_ * 0.2, stone, at=(px, py + 0.1, pz), rot=(90 - off * 4, 0, 0))
            ball(r_ * 0.94, shade, at=(px, py + r_ * 0.36, pz), scale=(1, 0.5, 1), detail=4)
        # a vine of white gold along the moon, set with emeralds
        ice = fresnel('#0A7A3C', '#F0FFE8', emit=0.5, mid='#3CDC84')
        for off, y_ in ((0.93, 0.3), (-0.93, 0.3)):
            pts = []
            for i in range(61):
                u = 0.06 + 0.88 * i / 60
                rad = interp(wide, 241)[int(u * 240)]
                a = math.radians(68 + 262 * u)
                px, pz = on_arc(a, ARC_R + off * rad)
                pts.append((px, -rad * 0.42, pz))
            tube(pts, 1.15, w)
            if off > 0:
                for i in range(3, 60, 4):
                    if not 24 <= i <= 38:
                        ball(1.7, ice, at=(pts[i][0], pts[i][1] - 0.7, pts[i][2]), detail=3)
        # tips of cut emerald
        for deg0, k in ((68, 1), (330, -1)):
            a = math.radians(deg0)
            x_, z_ = on_arc(a)
            d = Vector((-math.sin(a), 0, math.cos(a))) * -k
            a2 = math.radians(deg0 + 9 * k)
            q = Vector((on_arc(a2)[0], 0, on_arc(a2)[1]))
            crystal(12, 3.6, fresnel('#0E8A48', '#F4FFE8', emit=0.5, mid='#58E898'), at=tuple(q), rot=(0, math.degrees(math.atan2(d.x, d.z)), 0))
            torus(4.4, 1.3, w, at=tuple(q), rot=(0, math.degrees(math.atan2(d.x, d.z)), 0))
        # the striking head on the moon's back
        lathe([(12, -31), (12.6, -35), (15.4, -38), (16.8, -41), (16.8, -45), (15, -47.4)][::-1], w, at=(-3, 0, -1), rot=(0, 90, 0))
        torus(16.9, 1.1, w, at=(-46, 0, -1), rot=(0, 90, 0))
        torus(14.4, 1.6, w, at=(-50, 0, -1), rot=(0, 90, 0))
        lathe([(0.1, -53.6), (8, -53), (12.6, -50.6), (14, -48)], fresnel('#04582C', '#D8FFD0', emit=0.35, mid='#1FC068'), at=(0, 0, -1), rot=(0, 90, 0), sides=12)
        # cup that takes the haft
        lathe([(6, -53.5), (9.4, -51.5), (10.2, -48), (12.4, -43.5)], walnut('z'), at=(3, 0, 0))
        for zz, q in ((-52, 9.6), (-47.2, 10.9)):
            torus(q, 1.0, w, at=(3, 0, zz))


def moongarden_garden():
    """Terraces, pavilion, trees and lamps, in the arms of the moon."""
    w, stone, leaf, roof, lamp, bark = _moon()
    wall = noisy(mat('#B8804C', rough=0.5, coat=0.3), [(0.36, '#8A5630'), (0.5, '#BC8450'), (0.66, '#E2B47C')], scale=2.2, bump=0.3)
    brass = cast_gold()
    with head(rot=(17, 0, 13)):
        cx = 7
        paving = mat('#FFF0D4', rough=0.4, coat=0.4)
        for r_, z0, h, dx in ((26.5, -27, 7, 0), (19.5, -20, 6.5, 1), (12.6, -13.5, 5.5, 2)):
            cyl(r_, h, wall, at=(cx + dx, 0, z0 + h / 2), bevel=0.8, sides=64)
            torus(r_ + 0.3, 0.9, w, at=(cx + dx, 0, z0 + h))
            torus(r_ - 2.8, 2.5, leaf, at=(cx + dx, 0, z0 + h + 0.2), scale=(1, 1, 0.8))
            # arches cut in the wall
            for i in range(int(r_ / 2.6)):
                a = math.radians(-162 + 144 * (i + 0.5) / int(r_ / 2.6))
                ball(1.5, lamp if i % 3 == 1 else mat('#3A1A0C', rough=0.6), at=(cx + dx + r_ * math.cos(a), r_ * math.sin(a), z0 + h * 0.45), scale=(1, 0.6, 1.5), rot=(0, 0, math.degrees(a) + 90), detail=3)
        # a stair down the front and the stream beside it
        for i in range(10):
            box(6.4, 3.0, 1.9, paving, at=(cx + 1.4, -11.5 - i * 1.65, -8.6 - i * 1.95), bevel=0.35)
        water = fresnel('#24B0C8', '#FFFFFF', emit=0.7, mid='#9CF0EC')
        loft([(cx + 9, -9, -7), (cx + 10, -13, -8.6), (cx + 10.4, -17, -15), (cx + 11, -22, -20.4), (cx + 11.4, -24, -27), (cx + 11, -24.4, -34)],
             [1.6, 2.0, 1.9, 2.3, 2.2, 0.3], [0.7, 0.8, 0.8, 0.9, 0.8, 0.2], water, n=50, sides=12)
        # the pavilion
        px, zb = cx + 2, -7.6
        for i in range(8):
            a = TAU * (i + 0.5) / 8
            x_, y_ = px + 8.4 * math.cos(a), 8.4 * math.sin(a)
            cyl(1.05, 15, w, at=(x_, y_, zb + 7.5), bevel=0.2, sides=16)
            ball(1.6, w, at=(x_, y_, zb + 14.6), scale=(1, 1, 0.6), detail=3)
        cyl(10, 1.6, w, at=(px, 0, zb + 0.6), bevel=0.5)
        ball(4.0, lamp, at=(px, 0, zb + 7.4), scale=(0.8, 0.8, 1.15), detail=4)
        torus(9.8, 1.2, w, at=(px, 0, zb + 15.6))
        smooth = [(14, zb + 15), (12.6, zb + 17.6), (9.6, zb + 21), (5.2, zb + 25), (1.8, zb + 30), (0.7, zb + 34)]
        L.smooth_lathe(smooth, roof, at=(px, 0, 0))
        for i in range(8):
            a = TAU * i / 8
            tube([(px + q * 1.03 * math.cos(a), q * 1.03 * math.sin(a), h_) for q, h_ in smooth], 0.62, brass)
            ball(1.1, w, at=(px + 14.4 * math.cos(a), 14.4 * math.sin(a), zb + 15), detail=2)
        ball(1.7, lamp, at=(px, 0, zb + 35.4), detail=3)
        torus(1.7, 0.5, w, at=(px, 0, zb + 33.2))
        # trees: trunks under blossom; the crowns are a part of their own
        for tx, tz, lean, k in TREES:
            b = Vector((tx, -9, tz))
            tip = b + Vector((lean, 0, 15 * k))
            loft([tuple(b), tuple(b + Vector((-lean * 0.4, 0, 6 * k))), tuple(tip)], [2.6 * k, 1.5 * k, 1.1 * k], [2.6 * k, 1.5 * k, 1.1 * k], bark, n=24, sides=14)
            for dx, dz in ((-7, 6), (6.4, 5), (0, 9)):
                m = b.lerp(tip, 0.72)
                tube([tuple(m), tuple(m + Vector((dx * 0.5, -1, dz * 0.65 * k))), tuple(tip + Vector((dx, 0, dz * k)))], 0.9 * k, bark, radii=[1, 0.8, 0.4])
        # low bushes and lamps
        R = seeded(5)
        for i in range(22):
            a = math.radians(-172 + 164 * i / 21)
            q, h_ = ((25, -19.4) if i % 2 else (18, -13))
            if abs(q * math.cos(a) - 1.4) < 4.4:
                continue
            ball(R.uniform(2.0, 3.1), leaf, at=(cx + q * math.cos(a), q * math.sin(a) + 1, h_), detail=3)
        for x_, y_, z_ in LAMPS:
            cyl(0.55, 7, brass, at=(x_, y_, z_ - 3.4), bevel=0.1, sides=12)
            ball(1.75, lamp, at=(x_, y_, z_ + 0.8), detail=3)
            lathe([(2.2, 2.0), (1.4, 3), (0.2, 4)], brass, at=(x_, y_, z_))


TREES = ((-8, -20, -1.0, 0.82), (31, -20, 2.4, 1.0))       # local x, z, lean, size
LAMPS = ((-7.5, -24.6, -14), (2.6, -27.6, -14.6), (13.8, -27, -14.6), (24.6, -20.5, -14), (-5.4, -15.5, -8), (18, -16, -8))


def moongarden_bloom():
    """A crown of blossom, green showing between, in a few round clumps, modelled about its own middle; it stands on both trees."""
    w, stone, leaf, roof, lamp, bark = _moon()
    blossom = vcol(rough=0.5, coat=0.1, emit=0.16)
    core = mat('#2C7A34', rough=0.7)
    for i, (x_, y_, z_, r_) in enumerate(((-9.4, 0, -2.4, 5.4), (9.6, 0, -1.6, 5.6), (0.2, -2.4, -3.2, 5.8), (-4.8, -1, 5.0, 5.8), (5.4, 0, 6.2, 5.4))):
        c = Vector((x_, y_, z_))
        ball(r_ * 0.86, core, at=tuple(c), detail=4)
        for j in range(19):
            # leaves laid like roof tiles round each clump, tips hanging out and down
            h = 1 - 2 * (j + 0.5) / 19
            a = j * 2.39996 + i
            q = math.sqrt(1 - h * h)
            d = Vector((q * math.cos(a), q * math.sin(a), h))
            if d.y > 0.45:
                continue
            down = (Vector((0, 0, -1)) - d * -d.z)
            down = down.normalized() if down.length > 0.2 else d.orthogonal().normalized()
            p0 = c + d * r_ * 0.9 - down * 1.4
            tone = ['#F07CA4', '#FFC2D4', '#FFF2F0'] if d.z > -0.1 and (d.z > 0.3 or d.x < 0.4) else ['#B43C6C', '#EE86AC', '#FFC4D6']
            feather(p0, p0 + down * 6.0 + d * 2.2, 3.7, tone, blossom, normal=d, barbs=1, n=10, m=7, lift=0.6)


def moongarden_lantern():
    """Hangs from the upper horn; modelled about the point it hangs from."""
    w, stone, leaf, roof, lamp, bark = _moon()
    w = cast_gold()
    for i in range(5):
        torus(1.1, 0.4, w, at=(0, 0, -1 - i * 1.7), rot=(90 if i % 2 else 0, 90, 0), scale=(1.3, 1, 1))
    lathe([(0.6, -9), (3.8, -11.4), (4.4, -12.4), (3.6, -12.8)][::-1], w)
    ball(3.4, lamp, at=(0, 0, -16.6), scale=(1, 1, 1.15), detail=4)
    for i in range(6):
        a = TAU * i / 6
        tube([(3.8 * math.cos(a), 3.8 * math.sin(a), -12.4), (4.4 * math.cos(a), 4.4 * math.sin(a), -16.6), (3.2 * math.cos(a), 3.2 * math.sin(a), -21)], 0.5, w)
    lathe([(3.6, -20.6), (3.9, -21.6), (2, -23.4), (0.5, -26)][::-1], w)


def moongarden_phases():
    """The hoop of moon phases that turns behind the crescent, about its own middle."""
    w, stone, leaf, roof, lamp, bark = _moon()
    old = L.worked('#7A4A1C', '#D8A85C', '#F6D898', edge='#FFF0C8', metal=1.0, rough=0.26, coat=0.3, soot='#3E2008', strength=0.08, relief='fine')
    light = mat('#FFF0D4', rough=0.4, coat=0.4, emit='#FFE0B0', strength=0.12)
    night = mat('#0C4430', rough=0.2, coat=0.8)
    torus(53, 0.95, old, rot=(90, 0, 0))
    n = 8
    for i in range(n):
        a = TAU * i / n
        c = Vector((53 * math.cos(a), -2.4, 53 * math.sin(a)))
        cyl(4.6, 2.4, night, at=tuple(c), rot=(90, 0, 0), bevel=0.6)
        torus(4.6, 0.95, old, at=tuple(c + Vector((0, -0.9, 0))), rot=(90, 0, 0))
        # the lit part: from a full disc to a sliver and back, always bulging outwards
        full = 1 - abs(i - n / 2) / (n / 2)
        s_ = 1 if i <= n / 2 else -1
        rr, m = 3.5, 24
        edge = [(s_ * rr * math.cos(q), rr * math.sin(q)) for q in (-PI / 2 + PI * j / m for j in range(m + 1))]
        k = 1 - 2 * (0.16 + 0.84 * full)
        back = [(s_ * rr * k * math.cos(q), rr * math.sin(q)) for q in (PI / 2 - PI * j / m for j in range(1, m))]
        pts = edge + back
        turn = -a + PI / 2
        pts = [(x * math.cos(turn) + y * math.sin(turn), -x * math.sin(turn) + y * math.cos(turn)) for x, y in (pts if s_ > 0 else pts[::-1])]
        extrude(pts, 1.6, light, at=tuple(c + Vector((0, -1.6, 0))), bevel=0.35)


def moongarden_petal():
    feather((-7, 0, 0), (8, 0, 1), 4.6, ['#F0689C', '#FFC8D8', '#FFFFFF'], vcol(rough=0.3, coat=0.7, emit=0.3), bend=1.4, lift=1.4, barbs=2)


# ====================================================================== EPIC: owlclock
def _owl():
    brass = L.worked('#7A4408', '#F0AE34', '#FFD974', edge='#FFF6CE', metal=1.0, rough=0.2, coat=0.35, soot='#4E2408', strength=0.06, relief='fine')
    dark = L.worked('#32160A', '#743A18', '#A8602C', edge='#D8944C', rough=0.38, coat=0.5, grain='z', strength=0.25)
    plumes = vcol(rough=0.36, metal_=0.0, coat=0.55, emit=0.03)
    teal = L.worked('#084A4C', '#12908A', '#48D8C4', edge='#B8FFF0', metal=0.3, rough=0.18, coat=1.0, soot='#04282C', strength=0.0)
    return brass, dark, plumes, teal


OAK = ['#4A2410', '#9C5426', '#D88C48', '#F4C07C']
DIAL = (0, -22.5, -8.5)       # local; its radius 13


def owlclock_haft():
    brass, dark, plumes, teal = _owl()
    haft(walnut('z'), L.leather('#0E6660'), brass, brass, top=-60, r=5.6)
    lathe([(6.4, z(4)), (9, z(7)), (9.4, z(11)), (6.6, z(16)), (3.6, z(18)), (2.4, z(22)), (0.1, z(24))][::-1], walnut('z'))
    torus(9.2, 1.1, brass, at=(0, 0, z(8.6)))
    ball(2.6, brass, at=(0, 0, z(23)), detail=3)


def owlclock_head():
    brass, dark, plumes, teal = _owl()
    with head(rot=(7, 0, 12)):
        # the mallet the owl sits on
        drum(-40, 40, 16.4, walnut('x', 0.9), brass, bands=((-33, 4), (33, 4)))
        amber = fresnel('#A84A04', '#FFF0B0', emit=0.4, mid='#FFA81E')
        striker(-49, 18.2, brass, amber, depth=13)
        lathe([(18, 40), (17.6, 45), (13, 48), (6, 50), (4.4, 52.4), (0.1, 53.4)], brass, rot=(0, 90, 0))
        # the body, carved, with rows of oak feathers
        ball(1, dark, at=(0, -1, 0), scale=(25, 18.5, 30))
        ball(1, dark, at=(0, -2, 21), scale=(24, 17.5, 17))
        for row in range(6):
            zz = -24 + row * 7
            for i in range(17):
                a = math.radians(-12 + 204 * (i + (0.5 if row % 2 else 0)) / 16)
                k = math.sqrt(max(0.05, 1 - ((zz - 1) / 33) ** 2))
                o = Vector((math.cos(a), -math.sin(a) * 0.8, 0.05)).normalized()
                p = Vector((25 * k * math.cos(a), -1 - 18.8 * k * math.sin(a), zz + 4))
                feather(p, p + Vector((o.x * 1.6, o.y * 1.6, -11)), 3.9, OAK, plumes, normal=o, lift=0.8, barbs=6, n=18, m=9)
        # folded wings lie along the drum
        for s_ in (-1, 1):
            for row, (n_, ln, w_) in enumerate(((4, 25, 4.2), (4, 17, 4.0))):
                for i in range(n_):
                    p = Vector((s_ * (20.5 + i * 2.2), -18.6 - row * 1.4 + i * 1.0, 14 - i * 3.0))
                    feather(p, p + Vector((s_ * (5 + i * 1.2), 1.5, -ln + i * 1.4)), w_, ['#0A4F52', '#12857D', '#2CC4B0', '#A8F4E4'] if row == 0 else OAK, plumes,
                            normal=(s_ * 0.55, -1, 0), lift=1.4, barbs=8, quill=brass)
            ball(3.0, brass, at=(s_ * 21.5, -15, 14.4), scale=(1.2, 0.7, 1.2), detail=4)
        # talons over the drum
        for s_ in (-1, 1):
            for i in range(3):
                x_ = s_ * 9 + (i - 1) * 3.6
                loft([(x_, -14, -20), (x_, -20, -23), (x_, -20.4, -28), (x_, -17.6, -31)], [1.9, 2.1, 1.5, 0.2], [1.9, 2.0, 1.4, 0.2], brass, n=16, sides=12)
        # the niche behind the dial, lit from within
        dx, dy, dz = DIAL
        cyl(12.4, 3, ember('#FFE08A', '#8A3404'), at=(dx, dy + 2.6, dz), rot=(90, 0, 0), sides=64)
        torus(13.4, 1.9, brass, at=(dx, dy + 1.0, dz), rot=(90, 0, 0))
        # the face: two discs of teal enamel rays round the eye sockets
        for s_ in (-1, 1):
            c = Vector((s_ * 10.6, -17.4, 21))
            nn = Vector((s_ * 0.22, -1, 0.06)).normalized()
            e = Vector((1, 0, 0)) - nn * nn.x
            e.normalize()
            f_ = nn.cross(e)
            for i in range(18):
                a = TAU * i / 18
                o = e * math.cos(a) + f_ * math.sin(a)
                feather(c + o * 6.6 + nn * 0.8, c + o * 16.0 - nn * 1.0, 2.7, ['#0A4F52', '#12857D', '#2CC4B0', '#D8FFF4'], plumes, normal=nn, lift=0.8, barbs=3, n=12, m=7)
            t_ = torus(8.2, 1.25, brass)
            t_.location, t_.rotation_mode = (c + nn * 1.4) * U, 'QUATERNION'
            t_.rotation_quaternion = nn.to_track_quat('Z', 'Y')
            b_ = ball(7.8, fresnel('#E88A10', '#FFF4C0', emit=0.65, mid='#FFC43C', blend=0.5), at=tuple(c - nn * 1.2), scale=(1, 0.66, 1))
        # brow and ear tufts, swept up like a gable
        for s_ in (-1, 1):
            loft([(s_ * 0.8, -20.5, 20), (s_ * 6, -20.6, 30.4), (s_ * 15, -14.6, 35), (s_ * 22, -9, 41), (s_ * 27.5, -7, 48.5)], [1.2, 3.8, 6.2, 5.2, 0.3], [2.0, 3.4, 5.2, 4.0, 0.3], dark, n=50, sides=20)
            for i in range(6):
                p = Vector((s_ * (3.6 + i * 3.6), -20.8 + i * 1.7, 27.5 + i * 1.9))
                feather(p, p + Vector((s_ * (5.4 + i * 0.7), 1.6, 8.6 + i * 0.9)), 3.0, OAK, plumes, normal=(s_ * 0.3, -1, 0.2), lift=1.2, barbs=6)
            tube([(s_ * 1.6, -23, 22), (s_ * 6.4, -24, 30.2), (s_ * 15, -20.8, 35), (s_ * 22, -13.6, 41)], 0.9, brass, radii=[0.5, 1, 1, 0.3])
        for row in range(3):
            for i in range(7):
                a = math.radians(38 + 104 * (i + (0.5 if row % 2 else 0)) / 6.5)
                q = 1 - 0.13 * row
                p = Vector((23 * q * math.cos(a), -2 - 17.4 * q * math.sin(a), 29.5 + row * 3.6))
                feather(p + Vector((0, 1.6, 4)), p + Vector((0, -1.6, -6.4)), 3.2, OAK, plumes, normal=(math.cos(a), -math.sin(a), 0.6), lift=0.6, barbs=5, n=14, m=9)
        loft([(0, -20, 23.5), (0, -25, 18), (0, -25, 11.5), (0, -22.6, 7.6)], [3.4, 3.8, 2.4, 0.3], [2.4, 3.2, 2.2, 0.3], brass, n=26, sides=18)
        for x_ in (-3.6, 3.6):
            ball(1.2, brass, at=(x_ * 0.3, -24, 27.4), detail=2)


def ember(core, edge):
    return L.ember_glow(core, edge, 1.1)


def owlclock_dial():
    """The dial, which is also a door: hinged at its left, local (-13, -8.5)."""
    brass, dark, plumes, teal = _owl()
    cream = L.worked('#D8B880', '#FFF4DC', '#FFFFFF', rough=0.3, coat=0.9, soot='#B88848', strength=0.0, dirt=0.4)
    ink = mat('#2B1A14', rough=0.4)
    dx, dy, dz = DIAL
    with head(rot=(7, 0, 12)):
        cyl(12.8, 2.2, cream, at=(dx, dy - 0.6, dz), rot=(90, 0, 0), sides=64)
        torus(12.6, 1.8, brass, at=(dx, dy - 1.6, dz), rot=(90, 0, 0))
        torus(6.4, 0.5, brass, at=(dx, dy - 1.9, dz), rot=(90, 0, 0))
        for i in range(12):
            a = TAU * i / 12
            big = i % 3 == 0
            box(1.5 if big else 0.85, 0.8, 3.6 if big else 2.2, ink if not big else teal, at=(dx + 9.3 * math.sin(a), dy - 1.9, dz + 9.3 * math.cos(a)), rot=(0, math.degrees(a), 0), bevel=0.2)
        for zz in (-4.4, 4.4):
            cyl(1.4, 4, brass, at=(dx - 13.4, dy - 1.6, dz + zz), bevel=0.4)
        ball(1.6, teal, at=(dx + 13.4, dy - 2.6, dz), detail=3)


def _hand(ln, w_):
    blue = mat('#0E4C58', metal=0.8, rough=0.2, coat=0.8)
    plate([(-w_ * 0.5, -3), (w_ * 0.5, -3), (w_ * 0.5, ln * 0.4), (w_ * 1.5, ln * 0.62), (0, ln), (-w_ * 1.5, ln * 0.62), (-w_ * 0.5, ln * 0.4)], 1.1, blue, bevel=0.25)


def owlclock_hour():
    _hand(6.6, 1.3)
    ball(1.7, _owl()[0], at=(0, -0.8, 0), detail=3)


def owlclock_minute():
    _hand(9.6, 1.0)
    ball(1.7, _owl()[0], at=(0, -0.8, 0), detail=3)


def owlclock_pupil():
    ball(4.4, mat('#1A0C06', rough=0.06, coat=1.0), scale=(0.86, 0.5, 1.06), detail=5)
    ball(1.35, glow('#FFFFFF', 4), at=(-1.6, -2.2, 2.0), detail=3)
    ball(0.6, glow('#FFF0C0', 3), at=(1.4, -2.2, -2.0), detail=2)


def owlclock_pendulum():
    """The tail: swings from under the dial, local (0, -24)."""
    brass, dark, plumes, teal = _owl()
    with head(rot=(7, 0, 12)):
        y = -21
        cyl(0.95, 21, brass, at=(0, y, -34), bevel=0.2, sides=16)
        for i, (dx, l_) in enumerate(((-6.4, 14), (6.4, 14), (-3.4, 18), (3.4, 18), (0, 20.5))):
            feather((dx * 0.3, y - 0.6 - i * 0.4, -26), (dx, y - 1 - i * 0.4, -26 - l_), 3.3, OAK, plumes, lift=1.2, barbs=8, quill=brass)
        cyl(8.0, 2.4, brass, at=(0, y - 2.6, -49), rot=(90, 0, 0), bevel=0.8, sides=64)
        torus(7.2, 1.0, brass, at=(0, y - 3.8, -49), rot=(90, 0, 0))
        jewel(5.2, 5.2, gem('#1CC0AC', 0.45), at=(0, y - 4.4, -49), sides=10)


def owlclock_owlet():
    """The owlet behind the door, about its own middle."""
    brass, dark, plumes, teal = _owl()
    ball(1, brass, at=(0, 0, 0), scale=(6.8, 5.6, 7.6))
    for row in range(1, 3):
        for i in range(6):
            a = math.radians(15 + 150 * (i + (0.5 if row % 2 else 0)) / 5.5)
            o = Vector((math.cos(a), -math.sin(a), 0))
            p = Vector((6.4 * o.x, 5.4 * o.y, -2.2 + row * 2.0))
            feather(p, p + Vector((0, 0, -4.2)), 1.7, GOLDS, vcol(rough=0.25, metal_=0.8, coat=0.5), normal=o, barbs=3, n=10, m=7)
    for s_ in (-1, 1):
        ball(2.5, mat('#FFFDF0', rough=0.1, coat=1, emit='#FFF4C0', strength=0.4), at=(s_ * 2.6, -4.4, 3.0), scale=(1, 0.6, 1), detail=4)
        ball(1.35, mat('#1A0C06', rough=0.06, coat=1), at=(s_ * 2.4, -5.8, 3.0), scale=(1, 0.5, 1), detail=3)
        loft([(s_ * 3, -2, 5.6), (s_ * 5.6, -1.4, 10)], [1.6, 0.1], [1.4, 0.1], brass, n=8, sides=10)
    loft([(0, -5.4, 2.2), (0, -7, 0.4), (0, -5.8, -1.2)], [1.1, 1.2, 0.1], [1.0, 1.1, 0.1], mat('#F07A18', rough=0.3, coat=0.8), n=10, sides=10)


def owlclock_gear():
    L.gear(8, 10, 2.6, _owl()[0], hub=None)
    torus(5, 0.9, _owl()[0], at=(0, -1.2, 0), rot=(90, 0, 0))
    ball(2, _owl()[3], at=(0, -1.4, 0), scale=(1, 0.6, 1), detail=3)


def owlclock_honey():
    """One honey crystal, standing on the middle of the frame: the game grows six of them at a Perfect.

    It is seen some 35 px tall, so each facet has a colour of its own instead of trusting to reflections."""
    face = [mat(c, rough=0.3, coat=0.4, emit=c, strength=e) for c, e in
            (('#F0A018', 0.25), ('#D86804', 0.2), ('#6E2800', 0.15), ('#FFD050', 0.3), ('#F09010', 0.25), ('#9A4402', 0.15))]
    edge = glow('#FFF0B0', 1.0)

    def point(ln, r_, cut, at_, rot):
        # four facets across the front, the second the widest
        xs = [(-1.0, 0.1), (-0.5, -0.8), (0.42, -0.86), (1.0, 0.1)]
        foot = [Vector((x * r_ * 0.7, y * r_ * 0.7, 0)) for x, y in xs]
        neck = [Vector((x * r_, y * r_, ln * cut)) for x, y in xs]
        top = Vector((-r_ * 0.12, 0, ln))
        made = []
        for i in range(3):
            for pts, m_ in (((foot[i], foot[i + 1], neck[i + 1], neck[i]), face[i]), ((neck[i], neck[i + 1], top), face[i + 3])):
                bm = bmesh.new()
                bm.faces.new([bm.verts.new(p * U) for p in pts])
                made.append(L.mesh_obj('facet', bm, m_, False))
        made.append(tube([tuple(foot[1]), tuple(neck[1])], 0.5, edge))
        made.append(tube([tuple(neck[1]), tuple(top)], 0.5, edge))
        group(made, at=at_, rot=rot)
    point(40, 9.4, 0.64, (0, 0, 0), (0, 0, 0))
    point(19, 5.6, 0.6, (8.0, -9, 0), (0, 20, 0))


# ====================================================================== assembly
EYES = ((-6.0, -98.4), (16.4, -99.4))     # design x, y of the owl's eyes


def owlclock_still(p):
    im = Image.new('RGBA', p['head'].size)
    for part in ('haft', 'head', 'dial', 'pendulum'):
        im.alpha_composite(p[part])
    # loose parts are modelled about the middle of the frame, design (0, CY)
    for part, at_, a in (('hour', (0, 0), -52), ('minute', (0, 0), 62)):
        im.alpha_composite(moved(p[part], a, (0, CY), CLOCK))
    for x_, y_ in EYES:
        im.alpha_composite(moved(p['pupil'], 0, (0, CY), (x_, y_ - CY)))
    return im


CLOCK = (4.7, -69.4 - CY)


CROWNS = ((-10.5, -74.5, 0.66), (34, -81, 0.88))      # design x, y and size of the two crowns, as in moongarden.ts
HOOP = (3, -81)      # design x, y of the hoop's middle


def moongarden_still(p):
    im = moved(p['phases'], 0, (0, CY), (HOOP[0], HOOP[1] - CY))
    for part in ('haft', 'head', 'garden'):
        im.alpha_composite(p[part])
    for x_, y_, k in CROWNS:
        im.alpha_composite(moved(p['bloom'], 0, (0, CY), (x_, y_ - CY), k))
    im.alpha_composite(moved(p['lantern'], 0, (0, CY), (18.4, -118.6 - CY)))
    return im


def krakenchest_still(p):
    im = Image.new('RGBA', p['head'].size)
    for part in ('armr', 'haft', 'head'):
        im.alpha_composite(p[part])
    im.alpha_composite(moved(p['lid'], 5, (36, -84)))
    im.alpha_composite(p['arml'])
    return im


def griffin_still(p):
    im = Image.new('RGBA', p['head'].size)
    pivot = (SHOULDER[0], -80 - SHOULDER[1])
    im.alpha_composite(moved(p['quill'], -26, pivot, (-3, 0), 0.92))
    for part in ('quill', 'wing', 'haft', 'head', 'crest'):
        im.alpha_composite(p[part])
    return im


SKINS = {
    'moongarden': dict(quality=74, still=moongarden_still, parts=['phases', 'haft', 'head', 'garden', 'bloom', 'lantern', 'petal'], loose=['phases', 'bloom', 'lantern', 'petal'], bloom=0.2),
    'owlclock': dict(still=owlclock_still, parts=['haft', 'head', 'dial', 'hour', 'minute', 'pupil', 'pendulum', 'owlet', 'gear', 'honey'],
                     loose=['hour', 'minute', 'pupil', 'owlet', 'gear', 'honey'], bloom=0.16, part_px={'honey': 132}),
    'krakenchest': dict(still=krakenchest_still, parts=['armr', 'haft', 'eyes', 'head', 'lid', 'arml', 'coin'], loose=['coin'], bloom=0.16),
    'cometstag': dict(parts=['haft', 'head', 'tail', 'stag', 'antlers', 'star'], loose=['star'], faded={'tail': (-8, 78)}, bloom=0.24),
    'griffin': dict(still=griffin_still, parts=['quill', 'wing', 'haft', 'head', 'crest', 'lid', 'feather'], loose=['feather'], hide=['lid'], bloom=0.18),
}


def folder(quick):
    d = os.path.join(SCRATCH, 'quick' if quick else 'raw')
    os.makedirs(d, exist_ok=True)
    return d


def render_part(skin, part, quick):
    sc = scene(10 if quick else 40)
    globals()[f'{skin}_{part}']()
    size = 528 if quick else FINAL
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.render.threads_mode, sc.render.threads = 'FIXED', 2
    sc.cycles.use_adaptive_sampling, sc.cycles.adaptive_threshold = True, 0.04
    sc.render.filepath = os.path.join(folder(quick), f'{skin}_{part}.png')
    bpy.ops.render.render(write_still=True)


def soften(img, x0, x1, bloom=0.8):
    """A streamer of light: no ink line, drawn out to nothing between two design x."""
    k = img.width / SPAN
    fade = Image.new('L', (img.width, 1))
    fade.putdata([int(250 * max(0.0, 1 - max(0.0, ((i / k - SPAN / 2) - x0) / (x1 - x0)) ** 2.4) * min(1.0, max(0.0, (i / k - SPAN / 2 - x0) / 10))) for i in range(img.width)])
    img = L.bloom(img, bloom, radius=0.02, threshold=170)
    img.putalpha(ImageChops.multiply(img.getchannel('A'), fade.resize(img.size)))
    return img


def pieces(skin, quick):
    spec, d = SKINS[skin], folder(quick)
    out = {}
    for p in spec['parts']:
        f = os.path.join(d, f'{skin}_{p}.png')
        if os.path.exists(f):
            img = Image.open(f).convert('RGBA')
            out[p] = soften(img, *spec['faded'][p]) if p in spec.get('faded', {}) else K.keylined(img, spec.get('bloom', 0.2))
    return out


def assembled(skin, parts):
    """The skin at rest, for judging and for the still."""
    spec = SKINS[skin]
    if 'still' in spec:
        return spec['still'](parts)
    im = Image.new('RGBA', next(iter(parts.values())).size)
    for p, a in parts.items():
        if p not in spec.get('loose', ()) and p not in spec.get('hide', ()):
            im.alpha_composite(a)
    return im


def moved(img, angle=0.0, pivot=(0, -80), at=(0, 0), k=1.0):
    """A part turned (degrees, clockwise) about a design point, then shifted: what the game does with canvas."""
    s = img.width / SPAN
    px, py = (pivot[0] + SPAN / 2) * s, (pivot[1] - CY + SPAN / 2) * s
    a = math.radians(angle)
    c, n = math.cos(a) / k, math.sin(a) / k
    tx, ty = px + at[0] * s, py + at[1] * s
    return img.transform(img.size, Image.AFFINE, (c, n, px - c * tx - n * ty, -n, c, py + n * tx - c * ty), Image.BICUBIC)


def look(skin, quick, path):
    """The whole skin large, at 230, 86 and 60 px on wood, in grey and in black, and its parts."""
    parts = pieces(skin, quick)
    im = assembled(skin, parts)
    big = im.resize((704, 704), Image.LANCZOS)
    wood_ = (150, 92, 50)
    out = Image.new('RGB', (704 + 480, 704), wood_)
    out.paste(big, (0, 0), big)
    x = 704
    bb = K._bbox(im)
    crop = im.crop(bb)
    for s in (230, 86, 60):
        k = s / max(crop.size)
        c = crop.resize((max(1, int(crop.width * k)), max(1, int(crop.height * k))), Image.LANCZOS)
        out.paste(c, (x, 4), c)
        if s < 230:
            out.paste(c.convert('L').convert('RGB'), (x, 100), c)
            out.paste((20, 10, 6), (x, 196), c)
        x += c.width + 10
    for i, (p, a) in enumerate(parts.items()):
        t = a.resize((156, 156), Image.LANCZOS)
        out.paste(t, (704 + (i % 3) * 158, 236 + (i // 3) * 156), t)
    hot = [v for v, a in zip(im.convert('L').getdata(), im.getchannel('A').getdata()) if a > 128]
    print('HOT %.1f%% dark %.1f%%' % (100 * sum(v > 245 for v in hot) / len(hot), 100 * sum(v < 18 for v in hot) / len(hot)), 'box', [round(v / im.width * SPAN - SPAN / 2) for v in bb[::2]], [round(v / im.width * SPAN - SPAN / 2 + CY) for v in bb[1::2]])
    out.save(path)


def main():
    args = sys.argv[1:]
    quick, names, path = '--quick' in args, [], None
    if '--sheet' in args:
        i = args.index('--sheet')
        path = args[i + 1]
        del args[i:i + 2]
    names = [a for a in args if not a.startswith('--')]
    skins = []
    for n in names:
        skin, _, part = n.partition(':')
        skins += [skin] if skin not in skins else []
        if '--export' not in args and '--look' not in args:
            for p in part.split(',') if part else SKINS[skin]['parts']:
                render_part(skin, p, quick)
                print('RENDERED', skin, p, flush=True)
    for skin in skins:
        look(skin, quick, path or os.path.join(SCRATCH, f'{skin}{"_quick" if quick else ""}.png'))
        if '--export' in args:
            spec, parts = SKINS[skin], pieces(skin, False)
            K.export(skin, parts, still=assembled(skin, parts), loose=spec.get('loose', ()), quality=spec.get('quality', 87),
                     face=spec.get('face'), part_px=spec.get('part_px'))


if __name__ == '__main__':
    main()
