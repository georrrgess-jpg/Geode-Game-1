"""The Treasure Vault skins added after the first fifteen: src/assets/skins/*.webp and src/vault/skinMeta2.ts.

The frame, light, finish and file layout are those of art/skins.py, whose exporter is reused as it
stands, so old and new skins sit side by side without a visible seam. Parts the game moves are
separate renders; src/vault/skinArt.ts animates them. Heads face the strike towards -x.

    python art/skins2.py [skin[:part] ...] [--samples N] [--export-only] [--sheet PATH]
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
from mathutils import Matrix, Vector, noise  # noqa: E402
from PIL import Image  # noqa: E402

import rig  # noqa: E402
import hammers_lib as L  # noqa: E402
import skins as base  # noqa: E402
from skins import P, head, socket  # noqa: E402
from skins_lib import *  # noqa: E402,F401,F403

SCRATCH, RAW, OUT = base.SCRATCH, base.RAW, base.OUT
META_TS = os.path.join(rig.ROOT, 'src', 'vault', 'skinMeta2.ts')
PI, TAU = math.pi, math.tau


# ---------------------------------------------------------------- small helpers
def shell(r, axis, theta, material, at=(0, 0, 0), scale=(1, 1, 1), n=16, sides=44):
    """Part of a sphere: everything within `theta` radians of `axis`. Eyelids, caps, sand heaps."""
    ax = Vector(axis).normalized()
    e1 = ax.orthogonal().normalized()
    e2 = ax.cross(e1)

    def fn(u, v):
        a, t = v * TAU, max(u, 0.004) * theta
        d = ax * math.cos(t) + (e1 * math.cos(a) + e2 * math.sin(a)) * math.sin(t)
        return (at[0] + d.x * r * scale[0], at[1] + d.y * r * scale[1], at[2] + d.z * r * scale[2]), None

    return surface(n, sides, fn, material, caps=False)


def oriented(obj, at, x_axis, y_axis, z_axis):
    obj.location = Vector(at) * U
    obj.rotation_euler = Matrix((x_axis, y_axis, z_axis)).transposed().to_euler()
    return obj


def since(before):
    return [o for o in bpy.context.scene.collection.objects if o not in before and o.parent is None]


def scene_objects():
    return set(bpy.context.scene.collection.objects)


def painted_loft(path, radii, material, paint_at, n=120, sides=40, swell=None):
    """A round body whose colour depends on where you are round it, not only along it.

    paint_at(u, a, p) -> linear colour, with a = 0 on the side of t x normal and a quarter turn
    towards the viewer. swell(u, a) scales the radius: belly plates, ribs.
    """
    pts, rs = spline(path, n), interp(radii, n)
    fr = frames(pts)

    def fn(u, v):
        i, a = min(n - 1, int(round(u * (n - 1)))), v * TAU
        _, s, up = fr[i]
        r = max(rs[i], 0.05) * (swell(u, a) if swell else 1)
        q = pts[i] + s * (math.cos(a) * r) + up * (math.sin(a) * r)
        return tuple(q), paint_at(u, a, q)

    return surface(n, sides, fn, material)


def mix(a, b, k):
    k = max(0.0, min(1.0, k))
    return tuple(a[i] + (b[i] - a[i]) * k for i in range(len(a)))


def smooth(lo, hi, x):
    k = max(0.0, min(1.0, (x - lo) / (hi - lo)))
    return k * k * (3 - 2 * k)


def away(a, centre):
    """Angular distance, 0..pi."""
    return abs((a - centre + PI) % TAU - PI)


# ====================================================================== LEGENDARY: dragonkiln
KX = -3.0                 # the kiln stands a little towards the strike, the dragon fills the other side
MOUTH = math.radians(-20)  # which way the kiln mouth looks, to face the viewer once the head is turned
KTILT = (10, 0, 18)


def _kiln():
    goldm = gold(0.17, '#FFC448')
    iron = metal('#5A3A34', 0.34, 'hammered', 0.25)
    teal = noisy(mat('#12A698', rough=0.1, coat=1.0, emit='#0C8C86', strength=0.12),
                 [(0.34, '#066470'), (0.47, '#0FA096'), (0.58, '#2CC8B0'), (0.7, '#8CF0D8')], scale=1.25, detail=4,
                 distort=0.5)
    cream = noisy(mat('#FFE8C0', rough=0.16, coat=1.0, emit='#F0B868', strength=0.12),
                  [(0.36, '#F4C88C'), (0.6, '#FFF0D2')], scale=2.0)
    amber = mat('#FFD23C', rough=0.12, coat=1.0, emit='#FFB000', strength=0.28)
    ink = mat('#12222C', rough=0.1, coat=1.0)
    return goldm, iron, teal, cream, amber, ink


GLAZE = [lin(c) for c in ('#044F66', '#05838A', '#0AB4A0', '#40E4CA')]
SLIP = [lin(c) for c in ('#D89C5C', '#FFE9C0')]


def dragon_skin(belly, half, plates):
    """Teal glaze that pools dark and light, with a cream plated belly on one side."""
    def fn(u, a, p):
        k = 0.5 + 0.62 * noise.noise(Vector(p) * 0.055) + 0.2 * noise.noise(Vector(p) * 0.16)
        k = max(0.0, min(0.999, k)) * 3
        teal = mix(GLAZE[int(k)], GLAZE[int(k) + 1], k - int(k))
        seam = smooth(0.80, 0.97, abs(((u * plates) % 1) * 2 - 1))
        return mix(mix(SLIP[1], SLIP[0], seam), teal, smooth(half - 0.1, half + 0.06, away(a, belly)))
    return fn


def plated(belly, half, plates, lift=0.05):
    return lambda u, a: 1 + (lift * (1 - abs(((u * plates) % 1) * 2 - 1) ** 4) if away(a, belly) < half else 0)


def kiln_r(zz):
    """Radius of the kiln wall at a height."""
    if zz <= -3:
        return 34.0 + (-3 - zz) * 0.04
    k = (zz + 3) / 32
    return 34.0 * math.sqrt(max(0.0, 1 - k * k))


def dragon_body():
    """The body only, in head space: draped over the kiln, its tail slipping round behind the haft."""
    goldm, iron, teal, cream, amber, ink = _kiln()
    path = [(-33, -10, 46), (-22, -4, 50), (-7, 1, 46), (10, 3, 41), (26, 3, 32), (37, 0, 17), (41, -4, -1), (36, -14, -18),
            (23, -29, -31), (4, -35, -38), (-12, -27, -43), (-17, -8, -47), (-8, 8, -49)]
    radii = [10, 11.4, 13.6, 15.6, 16.6, 16.2, 15.2, 13.4, 11.6, 10.2, 9.2, 8.6, 8.2]
    painted_loft(path, radii, vcol(rough=0.1, coat=1.0, emit=0.12), dragon_skin(0.42, 0.72, 34), n=300, sides=56,
                 swell=plated(0.42, 0.72, 34))
    pts = spline(path, 160)
    rs = interp(radii, 160)
    fr = frames(pts)

    def rim(i, lean=0.42):
        """A point on the outer edge of the body, turned a little to the viewer."""
        centre = Vector((KX, 0, -4))
        t, _, _ = fr[i]
        out = pts[i] - centre
        out = (out - t * out.dot(t)).normalized()
        out = (out + Vector((0, -lean, 0))).normalized()
        return pts[i] + out * rs[i] * 0.94, out, t

    # a crest of blunt plates down the back, big to small, all leaning towards the tail
    for j in range(10):
        i = int(30 + j * 12.6)
        p, out, t = rim(i, 0.3 if j < 6 else 0.7)
        r = rs[i]
        lean = (out * 0.86 + t * 0.52).normalized()
        base_ = p - out * r * 0.1
        loft([tuple(base_), tuple(base_ + out * r * 0.42 + t * r * 0.08), tuple(base_ + lean * r * 0.98)],
             [r * 0.46, r * 0.36, r * 0.09], [r * 0.26, r * 0.2, r * 0.07], amber, n=16, sides=18, normal=tuple(t))
    # freckles of cream slip
    for i, a, r in ((30, 0.9, 1.7), (36, 1.25, 1.1), (44, 0.75, 1.5), (52, 1.2, 2.0), (60, 0.7, 1.2), (66, 1.15, 1.6),
                    (76, 0.75, 1.3), (84, 1.2, 1.2)):
        centre = Vector((KX, 0, -4))
        t = fr[i][0]
        out = pts[i] - centre
        out = (out - t * out.dot(t)).normalized()
        d = (out * math.cos(a) + Vector((0, -1, 0)) * math.sin(a)).normalized()
        o = ball(r, cream, at=(0, 0, 0), scale=(1, 1, 0.4), detail=3)
        side = t.cross(d).normalized()
        oriented(o, pts[i] + d * (rs[i] * 0.99), side, d.cross(side), d)
    # a fat back leg folded against the kiln
    ball(12.5, teal, at=(33, -13, -7), scale=(0.8, 0.62, 1.12), rot=(0, -20, 0))
    loft([(31, -21, -14), (25, -28, -19), (17, -33, -19)], [6.2, 5.4, 4.8], [5.4, 4.8, 4.0], teal, n=18, sides=20)
    for k in range(3):
        ball(2.9, cream, at=(13.6 + k * 0.5, -35.6 + k * 0.4, -16 - k * 3.4), scale=(1.25, 0.9, 0.86), detail=4)
    # one broad wing, raised: far too small to carry him, but it says dragon from across the room
    root, wrist = Vector((15, 1, 46)), Vector((23, 3, 67))
    tips = [Vector((52, 5, 78)), Vector((64, 4, 62)), Vector((62, 2, 45)), Vector((45, 0, 34))]
    skin = vcol(rough=0.16, coat=1.0, emit=0.22)
    shades = ramp(['#FF8A1E', '#FFB42A', '#FFDC50', '#FFF3B8'], 40)
    edge = [wrist, *tips]

    def web(u, v):
        k = v * (len(edge) - 1)
        i = min(int(k), len(edge) - 2)
        f = k - i
        a, b = edge[i], edge[i + 1]
        q = a + (b - a) * f
        if i:  # the hem sags between the fingers
            q = q + (root + (wrist - root) * 0.5 - q) * 0.26 * math.sin(f * PI) ** 0.8
        q = root + (q - root) * u
        ripple = 1.6 * math.cos(k * TAU) * u
        return (q.x, q.y - 1.5 * math.sin(u * PI) + ripple, q.z), shades[int(min(39, max(0, u * 40)))]

    web_ = surface(24, 80, web, skin, wrap=False, caps=False)
    thick = web_.modifiers.new('thick', 'SOLIDIFY')
    thick.thickness = 1.6 * U
    tube([tuple(root), tuple(root + (wrist - root) * 0.55 + Vector((-1.5, 0, 0))), tuple(wrist)], 3.6, teal, radii=[1.35, 1.0, 0.95])
    ball(4.0, teal, at=tuple(wrist), detail=4)
    loft([tuple(wrist), tuple(wrist + Vector((-2, -1, 7))), tuple(wrist + Vector((-6, -1, 11)))], [2.2, 1.7, 0.3], [2.2, 1.7, 0.3], cream,
         n=12, sides=14)
    for k, tip in enumerate(tips):
        mid = wrist + (tip - wrist) * 0.5 + Vector((1.5, -1.6, 2.5 - k))
        tube([tuple(wrist), tuple(mid), tuple(tip + Vector((0, -0.6, 0)))], 2.4 - k * 0.2, teal, radii=[1.1, 0.8, 0.35])
    ball(6.4, teal, at=(15, 0, 44), detail=4)


def dragonkiln_head():
    goldm, iron, teal, cream, amber, ink = _kiln()
    clay = [noisy(mat(c, rough=0.14, coat=1.0), [(0.36, a), (0.62, b)], scale=5, bump=0.12) for c, a, b in (
        ('#F6F4EE', '#E4E8E8', '#FFFFFF'), ('#EEF0EE', '#D6E0E2', '#FBFCFA'), ('#FBF7EC', '#ECE8DA', '#FFFFFA'),
        ('#E2ECEE', '#C6D8DE', '#F4FAFA'), ('#FFFDF6', '#F0EEE4', '#FFFFFF'))]
    mortar = noisy(mat('#7FA6AE', rough=0.8), [(0.4, '#5C8894'), (0.62, '#9CBEC2')], scale=9, bump=0.4)
    pale = [noisy(mat(c, rough=0.12, coat=1.0), [(0.36, a), (0.62, b)], scale=5, bump=0.1) for c, a, b in (
        ('#0E7C94', '#075C74', '#1CA0B0'), ('#148EA2', '#0A6C84', '#28B4BE'))]
    ember = gem('#FF5A18', 1.1)
    hot = glow('#FFC040', 3.2)
    R = seeded(12)

    with head(rot=KTILT):
        lathe([(kiln_r(zz) - 1.7, zz) for zz in (-28, -20, -10, -3, 3, 9, 15, 20, 24, 27, 28.6)], mortar, at=(KX, 0, 0))
        # courses of brick, each one laid by hand
        rows = []
        zz = -25.2
        while zz < -4:
            rows.append((zz, 0.0))
            zz += 6.3
        arc = 0.06
        while arc < 1.28:
            rows.append((-3 + 32 * math.sin(arc), arc))
            arc += 0.187
        mouth_dir = Vector((math.sin(MOUTH), -math.cos(MOUTH), 0))
        mouth_side = Vector((math.cos(MOUTH), math.sin(MOUTH), 0))
        for j, (zz, tip) in enumerate(rows):
            r = kiln_r(zz)
            count = max(6, int(TAU * r / 11.4))
            for i in range(count):
                a = TAU * (i + 0.5 * (j % 2)) / count
                n = Vector((math.cos(a), math.sin(a), 0))
                if n.y > 0.45:
                    continue
                mx = n.dot(mouth_side) * r
                if n.dot(mouth_dir) > 0 and abs(mx) < 15 and zz < (-11 if abs(mx) > 12.6 else 3 - abs(mx) * 0.55):
                    continue
                nrm = (n * math.cos(tip) + Vector((0, 0, math.sin(tip)))).normalized()
                up = (Vector((0, 0, math.cos(tip))) - n * math.sin(tip)).normalized()
                tan = up.cross(nrm).normalized()
                w = TAU * r / count - 0.95
                o = box(w + R.uniform(-0.3, 0.2), 6.0, 5.5, clay[R.randrange(5)], bevel=1.25)
                oriented(o, Vector((KX, 0, zz)) + n * (r - 1.2 + R.uniform(-0.35, 0.5)), -tan, -nrm, up)
        # the mouth: a ring of pale bricks round a fire
        before = scene_objects()
        zc = -8.0
        rad = 11.6
        fire = vcol(rough=0.5, emit=2.5)
        stops = ramp(['#FFF6B0', '#FFD040', '#FF8A10', '#E83C08', '#7A1404'], 40)

        def hearth(u, v):
            a = v * TAU
            r = u * 13.0
            x, h = r * math.cos(a), r * math.sin(a) * (1.0 if math.sin(a) > 0 else 1.35)
            k = min(1.0, math.hypot(x / 13.0, (h + 7) / 19.0))
            return (x, -33.4, zc + h), stops[int(k * 39)]

        surface(14, 48, hearth, fire, caps=True)
        for x, w, h, dp, cols in ((-5, 4.6, 12, -34.6, ['#FF5A08', '#FF9A18', '#FFD84A']),
                                  (5.4, 4.4, 13, -34.6, ['#FF5A08', '#FF9A18', '#FFD84A']),
                                  (0.4, 5.4, 17, -35.4, ['#FFA020', '#FFE070', '#FFF8C8'])):
            loft([(x, dp, -21), (x - 1.6, dp - 0.6, -21 + h * 0.45), (x + 1.6, dp - 0.4, -21 + h * 0.8), (x - 0.4, dp, -21 + h)],
                 [w * 0.7, w, w * 0.45, 0.15], [1.6, 1.8, 1.2, 0.2], vcol(rough=0.4, emit=2.2), n=24, sides=14, colors=cols)
        for i in range(9):
            a = PI * i / 8
            o = box(5.3, 9.5, 6.4, pale[i % 2], bevel=1.2, taper=(1.16, 1))
            o.location = V((rad + 2.4) * math.cos(a), -34.6, zc + (rad + 2.4) * math.sin(a))
            o.rotation_euler = (0, PI / 2 - a, 0)
        for s in (-1, 1):
            for k in range(2):
                box(6.4, 9.5, 6.2, pale[(k + (s > 0)) % 2], at=(s * (rad + 2.4), -34.6, zc - 6.2 - k * 6.6), bevel=1.2)
        box(36, 9, 4.6, iron, at=(0, -36.2, -25.4), bevel=1.4)
        for s in (-1, 1):
            ball(1.6, goldm, at=(s * 14.6, -41, -25.4), detail=3)
        # logs glowing in the grate
        for x, rot in ((-5, 24), (5, -20)):
            cyl(2.2, 13, mat('#7A2A10', rough=0.7, emit='#FF4A08', strength=0.8), at=(x, -37, -21.4), rot=(0, 90 + rot, 0), bevel=0.6)
        hearth_ = group(since(before), rot=(0, 0, math.degrees(MOUTH)))
        hearth_.scale = (0.82,) * 3
        hearth_.location = V(KX + 6.4 * mouth_dir.x, 6.4 * mouth_dir.y, -4.6)
        # gilded iron band and hearth plate
        lathe([(33, -33), (36.6, -32), (36.6, -28.4), (34, -27.6)], goldm, at=(KX, 0, 0), sides=72)
        lathe([(12, -43), (20, -40), (31, -35), (33.5, -32.6)], iron, at=(KX * 0.5, 0, 0), sides=64)
        # the striking boss: a fire-glass eye in a forged collar
        bar(-37, 18.5, 11, pale[0], zz=-3, bevel=2.2)
        torus(18.4, 1.6, goldm, at=(-40.5, 0, -3), rot=(0, 90, 0))
        bar(-44.4, 15.4, 5.4, goldm, zz=-3, bevel=2.0)
        ball(10.6, ember, at=(-46.6, 0, -3), scale=(0.42, 1, 1), detail=5)
        for i in range(8):
            a = TAU * i / 8 + 0.2
            ball(1.7, goldm, at=(-47.2, 13.0 * math.cos(a), -3 + 13.0 * math.sin(a)), detail=3)
        ball(3.4, hot, at=(-50.0, -1.5, -1.5), scale=(0.4, 1, 1.2), detail=3)
        dragon_body()
        cyl(9.5, 12, iron, at=(0, 0, -42), bevel=1.6)


FACE_AT = (-35, -20, 47)
FACE_ROT = (4, 5, -53)


def _dragon_face(lids_only=False):
    goldm, iron, teal, cream, amber, ink = _kiln()
    before = scene_objects()
    lid = noisy(mat('#0C8A84', rough=0.12, coat=1.0, emit='#0A7C7A', strength=0.12), [(0.4, '#087078'), (0.62, '#1CB4A4')],
                scale=2.0)
    eyes = [(s * 7.7, -9.6, 4.8) for s in (-1, 1)]
    if lids_only:
        # the whole eye shut, with a curved lash
        for x, y, h in eyes:
            shell(7.2, (0, -0.93, 0.36), math.radians(97), lid, at=(x, y, h))
            tube([(x - 6.2, y - 4.3, h - 1.0), (x - 3.1, y - 7.2, h - 3.0), (x, y - 8.0, h - 3.7),
                  (x + 3.1, y - 7.2, h - 3.0), (x + 6.2, y - 4.3, h - 1.0)], 1.0, ink, radii=[0.4, 1, 1.1, 1, 0.4])
    else:
        ball(14.5, teal, at=(0, 0, 0), scale=(1.12, 0.98, 0.94))
        ball(10.4, teal, at=(0, -13, -5), scale=(1.18, 0.92, 0.76))
        ball(8.4, cream, at=(0, -11.0, -10.6), scale=(1.08, 0.86, 0.5))

        def muzzle(x, zz, out=0.35):
            """A point on the snout, so the smile lies on the glaze instead of cutting through it."""
            k = 1 - (x / 12.3) ** 2 - ((zz + 5) / 7.9) ** 2
            return (x, -13 - 9.6 * math.sqrt(max(0.02, k)) - out, zz)

        smile = [muzzle(x, -9.0 + 0.056 * x * x) for x in (-9.6, -7.6, -5, -2.5, 0, 2.5, 5, 7.6, 9.6)]
        tube(smile, 0.75, ink, radii=[0.5, 0.9, 1, 1, 1, 1, 1, 0.9, 0.5])
        for x, zz in ((-10.4, -3.4), (10.4, -3.4)):
            ball(1.0, ink, at=muzzle(x, zz, 0.1), scale=(1, 0.6, 1), detail=3)
        # one tooth that never quite fits
        q = Vector(muzzle(5.2, -7.6, 0.2))
        loft([tuple(q), tuple(q + Vector((0.2, -0.5, 3.6)))], [1.5, 0.25], [1.2, 0.25], cream, n=8, sides=12)
        for s in (-1, 1):
            ball(2.7, teal, at=(s * 4.4, -20.6, -0.9), scale=(1.1, 0.9, 0.85), detail=4)
            ball(1.15, ink, at=(s * 4.7, -23.0, -0.6), scale=(1.1, 0.5, 0.8), detail=3)
            ball(3.0, mat('#FF9A78', rough=0.3, coat=0.8, emit='#FF6A48', strength=0.25), at=(s * 13.2, -9.4, -2.8),
                 scale=(0.5, 0.8, 0.66), detail=4)
            # little round horns and ear frills
            loft([(s * 6.4, 1, 11), (s * 8.4, 0, 17), (s * 12.2, 0, 20.6), (s * 16.2, 0, 20.4)], [3.6, 3.2, 2.5, 1.0],
                 [3.6, 3.2, 2.5, 1.0], cream, n=22, sides=18)
            for k in (0.32, 0.58):
                q = spline([(s * 6.4, 1, 11), (s * 8.4, 0, 17), (s * 12.2, 0, 20.6), (s * 16.2, 0, 20.4)], 20)[int(k * 19)]
                torus(3.4 - k, 0.7, goldm, at=tuple(q), rot=(0, s * (12 + 70 * k), 0))
            fin = vcol(rough=0.16, coat=1.0, emit=0.22)
            for ang, ln, w in ((26, 13, 3.4), (-4, 14.5, 3.6), (-32, 11, 3.0)):
                c, d = math.cos(math.radians(ang)), math.sin(math.radians(ang))
                loft([(s * 13, 3, 1), (s * (13 + c * ln * 0.6), 2, 1 + d * ln * 0.6), (s * (13 + c * ln), 3, 1 + d * ln)],
                     [2.0, w, 0.3], [1.6, 1.4, 0.3], fin, n=18, sides=14, power=1.2, colors=['#12A698', '#FF9A28', '#FFE08A'])
        for x, y, h in eyes:
            ball(6.5, mat('#FFF6DC', rough=0.08, coat=1.0, emit='#FFE8B0', strength=0.35), at=(x, y, h))
            look = Vector((0.02, -1, -0.16)).normalized()
            for r, d, flat, m_ in ((4.9, 4.3, 0.5, mat('#FFB01E', rough=0.1, coat=1.0, emit='#FF9000', strength=0.7)),
                                   (3.5, 5.7, 0.42, ink)):
                o = ball(r, m_, at=tuple(Vector((x, y, h)) + look * d), scale=(1, flat, 1), detail=4)
                o.rotation_euler = (0.16, 0, 0)
            ball(1.4, glow('#FFFFFF', 3), at=(x - 1.5, y - 6.9, h + 0.7), detail=3)
            ball(0.75, glow('#FFFFFF', 3), at=(x + 1.4, y - 6.9, h - 2.2), detail=3)
            # heavy lids, lower at the outside: he is only ever half awake
            ax = Vector((0.3 if x > 0 else -0.3, -0.36, 0.9)).normalized()
            theta = math.radians(57)
            shell(7.1, ax, theta, lid, at=(x, y, h))
            front = (Vector((0, -1, 0)) - ax * ax.dot(Vector((0, -1, 0)))).normalized()
            across = ax.cross(front)
            tube([tuple(Vector((x, y, h)) + (ax * math.cos(theta) + (front * math.cos(a) + across * math.sin(a)) * math.sin(theta)) * 7.15)
                  for a in (-1.35, -0.9, -0.45, 0, 0.45, 0.9, 1.35)], 0.62, ink, radii=[0.4, 0.9, 1, 1, 1, 0.9, 0.4])
        for y, h, r in ((-6.5, 13.2, 2.6), (0, 14.6, 3.2), (7, 13.0, 3.0)):
            ball(r, amber, at=(0, y, h), scale=(0.8, 0.9, 1.25), detail=4)
        for x, y, h, r in ((-2.4, -12.4, 7.6, 0.9), (2.2, -12.8, 6.8, 0.7), (0.4, -13.2, 9.0, 0.6)):
            ball(r, cream, at=(x, y, h), detail=3)
    g = group(since(before))
    g.scale = (1.22,) * 3
    g.location = V(*FACE_AT)
    g.rotation_euler = tuple(math.radians(a) for a in FACE_ROT)


def dragonkiln_face():
    with head(rot=KTILT):
        _dragon_face()


def dragonkiln_lids():
    with head(rot=KTILT):
        _dragon_face(lids_only=True)


def dragonkiln_haft():
    """His own tail: it comes round behind the kiln, drops straight, and curls up at the end."""
    goldm, iron, teal, cream, amber, ink = _kiln()
    path = [(3, 8, z(-66)), (2, 5, z(-55)), (-1.5, 1, z(-43)), (-1.5, 0, z(-30)), (1.5, 0, z(-16)), (1.5, 0, z(-3)),
            (-1, 0, z(9)), (3, -1, z(19.5)), (14, -3, z(23)), (23.5, -5, z(16)), (24.5, -6, z(5)), (19, -6, z(-2))]
    radii = [8.6, 9.0, 9.2, 9.0, 8.6, 8.3, 7.7, 6.8, 5.6, 4.4, 3.3, 2.4]
    n = 300
    painted_loft(path, radii, vcol(rough=0.1, coat=1.0, emit=0.12), dragon_skin(PI / 2 + 0.62, 0.66, 30), n=n, sides=56,
                 swell=plated(PI / 2 + 0.62, 0.66, 30, 0.07))
    dense, rs = spline(path, n), interp(radii, n)
    fr = frames(dense)
    # the ridge of glaze buttons runs down his back, on the right
    for i in range(40, 284, 17):
        t, s, up = fr[i]
        d = (-s * 0.93 + up * 0.36).normalized()
        r = rs[i] * 0.34
        o = ball(r, amber, at=(0, 0, 0), scale=(0.75, 0.75, 1.25), detail=4)
        side = t.cross(d).normalized()
        oriented(o, dense[i] + d * rs[i] * 1.0, side, d.cross(side), d)
    # a flame-shaped tip
    tip = vcol(rough=0.14, coat=1.0, emit=0.3)
    loft([(20, -6.4, z(-1)), (14.5, -7, z(-4)), (17.5, -7, z(-13)), (14.6, -7, z(-23))], [1.8, 5.8, 4.0, 0.2],
         [1.8, 3.0, 2.0, 0.2], tip, n=30, sides=18, colors=['#FF7A10', '#FFB020', '#FFE050', '#FFF6C0'])


# ====================================================================== RARE: honeycomb
def _hive():
    lemon = noisy(mat('#FFE21E', rough=0.2, coat=0.9, emit='#FFC800', strength=0.16),
                  [(0.34, '#F0BE00'), (0.5, '#FFDC14'), (0.66, '#FFF06A')], scale=2.6, bump=0.12)
    honey = fresnel('#FFB400', '#FFF27A', emit=0.55, rough=0.04, metal_=0.0, mid='#FFCE10')
    wax = noisy(mat('#FFFBEA', rough=0.36, coat=0.7, emit='#FFF4C0', strength=0.14),
                [(0.36, '#F4E8B8'), (0.62, '#FFFDF2')], scale=5, bump=0.3)
    pale = grain('#D8B858', '#F2DC92', '#FFF3C4', axis='z', scale=1.2, rough=0.35, coat=0.6, bump=0.3)
    ink = mat('#2C1A1C', rough=0.2, coat=1.0)
    return lemon, honey, wax, pale, ink


def hexagon(r):
    return [(r * math.cos(math.radians(30 + 60 * i)), r * math.sin(math.radians(30 + 60 * i))) for i in range(6)]


def honey_drip(x, y, top, length, r, material):
    """A thread of honey that ends in a round drop."""
    prof = [(r * 0.95, top), (r * 0.8, top - length * 0.2), (r * 0.5, top - length * 0.5), (r * 0.62, top - length * 0.7),
            (r * 1.0, top - length * 0.86), (r * 0.72, top - length * 0.96), (0.3, top - length)]
    pts = spline([(p, 0, h) for p, h in prof], 40)
    lathe([(max(0.2, q.x), q.z) for q in pts], material, at=(x, y, 0), sides=28)


def honeycomb_head():
    lemon, honey, wax, pale, ink = _hive()
    r, depth = 15.4, 34
    dx, dz = r * math.sqrt(3), r * 1.5
    cells = [(c, 1) for c in (-1, 0, 1)] + [(c - 0.5, 0) for c in (-1, 0, 1, 2)] + [(c, -1) for c in (-1, 0, 1)]
    capped = {(1, 1), (-1.5, 0), (0.5, 0), (0, -1)}
    with head(rot=(9, 0, 24)):
        for c, row in cells:
            x, h = c * dx + 1, row * dz + 1
            push = {(0, 1): 1.8, (-0.5, 0): 2.6, (1, -1): 1.4, (1.5, 0): -1.0}.get((c, row), 0)
            ring_plate(hexagon(r + 0.25), hexagon(r - 3.4), depth, lemon, at=(x, -push, h), bevel=1.7)
            # a lip of fresh wax round every mouth
            tube([(x + px, -depth / 2 - push - 0.4, h + ph) for px, ph in hexagon(r - 2.2)], 1.5, lemon, closed=True, smooth=False)
            inner = [(px, ph) for px, ph in hexagon(r - 3.2)]
            if (c, row) in capped:
                plate(inner, depth - 2, wax, at=(x, 0, h), bevel=3.4)
                o = ball(r - 4.6, wax, at=(x, -depth / 2 + 1 - push, h), scale=(1, 0.32, 1), detail=4)
            else:
                plate(inner, depth - 9, honey, at=(x, 0, h), bevel=0.4)
                o = ball(r - 4.4, honey, at=(x, -depth / 2 + 5.4 - push, h), scale=(1, 0.26, 1), detail=5)
                ball(1.7, glow('#FFFFFF', 2.2), at=(x - 4.2, -depth / 2 + 1.7 - push, h + 4.6), scale=(1.5, 0.4, 0.8), rot=(0, 30, 0),
                     detail=3)
        # honey running from the lower cells
        for x, y, top, ln, w in ((-31, -15, -29, 15, 3.6), (-22.5, -17, -31, 24, 4.4), (31, -16, -29, 19, 4.0)):
            honey_drip(x, y, top, ln, w, honey)
        # the striking plate: one thick capped cell set sideways
        for rr, d, xx, m_ in ((19.5, 8, -43, lemon), (16.8, 6, -47.6, wax)):
            o = plate(hexagon(rr), d, m_, at=(xx, 0, 1), rot=(0, 0, 90), bevel=1.8)
        torus(9.2, 1.3, lemon, at=(-50.6, 0, 1), rot=(0, 90, 0))
        ball(6.4, honey, at=(-50.4, 0, 1), scale=(0.4, 1, 1), detail=4)
        # the wax collar the dipper is pushed into
        lathe([(13, -26), (13.6, -31), (11.5, -37), (8.5, -41), (6.6, -44)], wax, sides=40)


def honeycomb_haft():
    """A honey dipper held upside down: the grooved end is the pommel."""
    lemon, honey, wax, pale, ink = _hive()
    pts = spline([(5.4, 0, z(-60)), (5.0, 0, z(-44)), (6.4, 0, z(-26)), (6.7, 0, z(-12)), (5.0, 0, z(-1)), (4.6, 0, z(2))], 40)
    lathe([(q.x, q.z) for q in pts], pale, sides=48)
    for y in (-38.5, -34.6):
        torus(5.9, 0.9, lemon, at=(0, 0, z(y)))
    # the dipper: seven discs on a spindle, fattest in the middle
    for i in range(7):
        k = (i - 3) / 3.4
        rr = 12.8 * math.sqrt(1 - k * k * 0.72)
        cyl(rr, 2.5, pale, at=(0, 0, z(3.6 + i * 3.7)), bevel=1.1, sides=56)
    cyl(5.6, 25, honey, at=(0, 0, z(14.5)), bevel=0.4)
    lathe([(6.4, z(27)), (5.0, z(30)), (2.4, z(31.4)), (0.4, z(31.8))], pale, sides=40)
    # what it last stirred
    for a, y0, ln, w in ((-1.9, 8, 13, 2.9), (-1.0, 12, 17, 3.3)):
        honey_drip(11.6 * math.cos(a), 11.6 * math.sin(a), z(y0), ln, w, honey)


def _bee_mats():
    return (mat('#FFD816', rough=0.3, coat=0.7, emit='#FFC000', strength=0.25), mat('#2A1A22', rough=0.25, coat=0.9),
            mat('#FFFFFF', rough=0.1, coat=1.0, emit='#FFFFFF', strength=0.4))


def honeycomb_bee():
    """One round bee, flying left. Modelled about its own middle; the wings are drawn by the game."""
    gold_, ink, white = _bee_mats()
    c = Vector((0, 0, 0))
    ball(9.6, gold_, at=(3.4, 0, 0), scale=(1.18, 1, 0.98))
    for x, k in ((2.4, 1.0), (8.6, 0.86)):
        torus(9.35 * k, 1.75, ink, at=(x, 0, 0), rot=(0, 90, 0), scale=(0.98, 1, 1.0))
    loft([(13.2, 0, -0.4), (18.2, 0, -1.4)], [2.4, 0.2], [2.4, 0.2], ink, n=10, sides=12)
    ball(7.9, gold_, at=(-8.6, -0.6, 1.4), scale=(0.96, 1, 1))
    for y in (-6.4,):
        ball(2.5, ink, at=(-11.2, y, 2.6), scale=(0.9, 0.55, 1.2), detail=4)
        ball(0.9, glow('#FFFFFF', 3), at=(-11.8, y - 1.4, 3.8), detail=3)
        ball(1.6, mat('#FF8A9A', rough=0.4, emit='#FF6A80', strength=0.3), at=(-8.0, y - 0.8, -0.8), scale=(1.1, 0.4, 0.8), detail=3)
    tube([(-14.6, -4.6, -0.6), (-13.0, -5.8, -1.7), (-11.0, -6.5, -1.4)], 0.55, ink)
    for s in (-1, 1):
        tube([(-11.0, s * 2.4 - 1, 8.2), (-13.4, s * 2.8 - 1, 11.6), (-16.4, s * 3 - 1, 12.6)], 0.7, ink)
        ball(1.5, ink, at=(-16.6, s * 3 - 1, 12.6), detail=3)
    for x in (-3, 2, 7):
        tube([(x, -6, -7), (x - 0.6, -7.4, -10.4)], 0.8, ink)


def honeycomb_wing():
    """A pair of wings, root at the middle of the frame, standing up. The game beats them."""
    film = vcol(rough=0.08, coat=1.0, emit=0.25)
    for bend, ln, w in ((6.5, 21, 6.6), (12.5, 15, 5.0)):
        loft([(0, 0, 0), (bend * 0.45, 0, ln * 0.45), (bend, 0, ln * 0.84), (bend * 1.1, 0, ln)], [1.2, w * 0.86, w, 0.6],
             [0.6, 0.9, 0.8, 0.3], film, n=26, sides=18, colors=['#7CC4F4', '#C8EAFF', '#F4FCFF', '#A8DCFC'])


# ====================================================================== RARE: bubblegum
GUM = ('#FF2E8E', '#25C4FF', '#FFE12A', '#3ED64E', '#FFFFFF', '#9A4DFF', '#FF4438')
DOME_Z, DOME_R = 15.0, 34.5


def _candy():
    pink = noisy(mat('#FF2A8C', rough=0.09, coat=1.0, emit='#FF1070', strength=0.12),
                 [(0.3, '#E80C70'), (0.5, '#FF2A8C'), (0.72, '#FF62AC')], scale=1.0, detail=2)
    chrome = metal('#E6ECF6', 0.1, coat=0.6)
    dark = mat('#3A0A34', rough=0.25, coat=0.8)
    white = mat('#FFF8FC', rough=0.1, coat=1.0, emit='#FFE8F4', strength=0.18)
    return pink, chrome, dark, white


def gumball(r, color, at):
    o = ball(r, mat(color, rough=0.09, coat=1.0, emit=color, strength=0.16), at=at, detail=4)
    return o


def pile(r, rmax, seed=21):
    """Sweets heaped in the dome: a close-packed skin against the glass over a looser core, sloping on top."""
    R = seeded(seed)
    out = []
    for shell_r, seed_turn in ((rmax - r, 0.0), (rmax - r * 2.7, 1.3), (rmax - r * 4.4, 2.1)):
        if shell_r < 1:
            continue
        n = max(4, int(4 * PI * shell_r ** 2 / (2 * math.sqrt(3) * r * r) * 0.99))
        pts = []
        for i in range(n):
            h = 1 - 2 * (i + 0.5) / n
            a = i * PI * (3 - math.sqrt(5)) + seed_turn
            q = math.sqrt(1 - h * h)
            pts.append(Vector((q * math.cos(a), q * math.sin(a), h)))
        for _ in range(60):  # let them push one another apart
            for i, a in enumerate(pts):
                push = Vector((0, 0, 0))
                for k, b in enumerate(pts):
                    d = a - b
                    gap = d.length * shell_r
                    if i != k and gap < 2.02 * r:
                        push += d.normalized() * (2.02 * r - gap) / shell_r * 0.5
                pts[i] = (a + push).normalized()
        for q in pts:
            q = q * shell_r
            if q.z < 3.5 + 5.5 * math.sin(q.x * 0.11 - 0.7) + R.uniform(-1.5, 1.5):
                out.append((q.x, q.y, q.z, r * R.uniform(0.97, 1.03)))
    return out


SWEETS = [(x, y, h, r, GUM[(i * 3 + i // 7) % 7]) for i, (x, y, h, r) in enumerate(pile(6.7, DOME_R - 1.0))]
FRONT = -5  # sweets nearer than this rock with the blow, the rest are part of the still head


def bubblegum_head():
    pink, chrome, dark, white = _candy()
    with head(rot=(8, 0, 20)):
        # what is seen through the glass at the back: a cool pink dusk and the farther sweets
        back = vcol(rough=0.4, coat=0.0, emit=0.5)
        cols = ramp(['#FFC8E4', '#F6A2D0', '#C868B8', '#7A3A94'], 30)

        def bowl(u, v):
            a, t = v * TAU, PI * max(0.003, min(0.997, u))
            d = Vector((math.sin(t) * math.cos(a), math.sin(t) * math.sin(a), math.cos(t)))
            y = d.y * DOME_R * (1 if d.y > 0 else 0.12)
            return (d.x * DOME_R, y + 6, DOME_Z + d.z * DOME_R), cols[int(min(29, u * 30))]

        surface(40, 64, bowl, back, caps=True)
        for x, y, h, rr, color in SWEETS:
            if FRONT <= y < 14:
                gumball(rr, color, (x, y, DOME_Z + h))
        # base: a flared enamel skirt with chrome beads
        lathe([(24, -13), (29.5, -15.5), (30.5, -19), (27.6, -23), (27.2, -27), (31, -34), (35.5, -40), (36, -44), (33, -46.5),
               (12, -47)], pink, sides=72)
        torus(29.6, 2.3, chrome, at=(0, 0, -15.2))
        torus(35.4, 1.9, chrome, at=(0, 0, -43.6))
        # the lid and its knob
        lathe([(19.5, DOME_Z + 28), (21.5, DOME_Z + 30.4), (20.4, DOME_Z + 33.6), (14, DOME_Z + 38.6), (6, DOME_Z + 41),
               (3, DOME_Z + 41.4)], pink, sides=64)
        torus(20.6, 1.7, chrome, at=(0, 0, DOME_Z + 29.4))
        cyl(3.4, 4, chrome, at=(0, 0, DOME_Z + 42.4), bevel=1)
        ball(5.8, white, at=(0, 0, DOME_Z + 48.4))
        # coin plate: slot, turning handle and the little door
        before = scene_objects()
        plate([(-11.5, -9.5), (11.5, -9.5), (12.6, -8.4), (12.6, 9.4), (11.5, 10.5), (-11.5, 10.5), (-12.6, 9.4), (-12.6, -8.4)],
              4, chrome, bevel=1.4)
        cyl(7.2, 3, chrome, at=(0, -2.6, 0.6), rot=(90, 0, 0), bevel=0.8)
        torus(7.2, 0.7, dark, at=(0, -2.3, 0.6), rot=(90, 0, 0))
        box(3.0, 5, 13.6, chrome, at=(0, -5.8, 0.6), rot=(0, 32, 0), bevel=1.3)
        ball(2.0, white, at=(0, -8.2, 0.6), detail=3)
        box(7.5, 1.6, 1.8, dark, at=(0, -2.2, 8.4), bevel=0.3)
        g = group(since(before), at=(1, -30.5, -29.6), rot=(-14, 0, 0))
        # the striking bumper: a fat enamel boss in a chrome ring
        bar(-34, 17, 12, chrome, zz=-2, bevel=2.0)
        bar(-41, 19.5, 8, pink, zz=-2, bevel=3.0)
        torus(16.6, 1.6, chrome, at=(-45.4, 0, -2), rot=(0, 90, 0))
        o = plate(star_outline(11.5, 5.6), 2.4, white, at=(-46.0, 0, -2), rot=(0, 0, 90), bevel=0.8)


def bubblegum_balls():
    """The sweets at the front: one picture the game rocks inside the dome after a blow."""
    with head(rot=(8, 0, 20)):
        for x, y, h, rr, color in SWEETS:
            if y < FRONT:
                gumball(rr, color, (x, y, DOME_Z + h))


def glass_material(tint, edge, power=2.6, top=0.5):
    """Clear in the middle and milky at the rim, with real alpha so the sweets show through."""
    m = bpy.data.materials.new('glass')
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    for n in list(nodes):
        nodes.remove(n)
    out = nodes.new('ShaderNodeOutputMaterial')
    mix_ = nodes.new('ShaderNodeMixShader')
    clear = nodes.new('ShaderNodeBsdfTransparent')
    em = nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = lin(edge)
    em.inputs['Strength'].default_value = 1.0
    lw = nodes.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.5
    pw = nodes.new('ShaderNodeMath')
    pw.operation = 'POWER'
    pw.inputs[1].default_value = power
    mul = nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    mul.inputs[1].default_value = top
    links.new(lw.outputs['Facing'], pw.inputs[0])
    links.new(pw.outputs[0], mul.inputs[0])
    links.new(mul.outputs[0], mix_.inputs['Fac'])
    links.new(clear.outputs[0], mix_.inputs[1])
    links.new(em.outputs[0], mix_.inputs[2])
    links.new(mix_.outputs[0], out.inputs['Surface'])
    return m


def bubblegum_glass():
    """Rim light and window reflections, laid over the sweets."""
    with head(rot=(8, 0, 20)):
        ball(DOME_R + 0.6, glass_material('#FFFFFF', '#E8F6FF', 2.4, 0.85), at=(0, 0, DOME_Z), detail=6)
        shine_ = glow('#FFFFFF', 1.6)
        c = Vector((0, 0, DOME_Z))

        def pane(a0, a1, t0, t1):
            """A patch of the sphere: the reflection of a window."""
            def fn(u, v):
                t, a = t0 + (t1 - t0) * u, a0 + (a1 - a0) * v
                d = Vector((math.sin(t) * math.cos(a), math.sin(t) * math.sin(a), math.cos(t)))
                return tuple(c + d * (DOME_R + 1.0)), None
            surface(14, 14, fn, shine_, wrap=False, caps=False)

        d = math.radians
        pane(d(-146), d(-128), d(48), d(72))
        pane(d(-125), d(-116), d(46), d(70))
        pane(d(-147), d(-131), d(76), d(86))
        pane(d(-38), d(-32), d(84), d(112))


def _gum(color):
    c = lin(color)
    gumball(9, color, (0, 0, 0))


def bubblegum_gum1():
    _gum('#FF2E8E')


def bubblegum_gum2():
    _gum('#25C4FF')


def bubblegum_gum3():
    _gum('#FFE12A')


def bubblegum_haft():
    """A stick of seaside candy, striped all the way down, with a wrapped sweet for a pommel."""
    pink, chrome, dark, white = _candy()
    stripe = vcol(rough=0.1, coat=1.0, emit=0.14)
    cols = [lin('#FF2A8C'), lin('#FFFFFF'), lin('#FF86C0'), lin('#FFFFFF')]

    def stick(u, v):
        a = v * TAU
        y = -58 + 66 * u
        k = ((v + (y + 58) / 27.0) % 1) * 2
        c = cols[0] if k % 1 < 0.46 else cols[1]
        groove = 1 - 0.05 * smooth(0.4, 0.5, abs(((k % 1) - 0.23) if k % 1 < 0.6 else (k % 1) - 1.23))
        r = 7.2 * groove
        return (r * math.cos(a), r * math.sin(a), z(y)), c

    surface(220, 96, stick, stripe)
    lathe([(9.6, z(-59)), (10.6, z(-55)), (9.8, z(-50)), (7.6, z(-48.4))], pink, sides=48)
    torus(9.6, 1.2, chrome, at=(0, 0, z(-50)))
    # the pommel: a pink sweet in a twist of clear paper
    torus(7.8, 1.5, chrome, at=(0, 0, z(5.6)))
    ball(11.4, pink, at=(0, 0, z(16)), scale=(1, 1, 0.94))
    for i in range(5):
        a = TAU * i / 5
        pts = []
        for j in range(9):
            t = 0.12 + 2.9 * j / 8
            b = a + t * 0.8
            pts.append((11.5 * math.sin(t) * math.cos(b), 11.5 * math.sin(t) * math.sin(b), z(16) + 10.8 * math.cos(t)))
        tube(pts, 1.1, white, radii=[0.3, 0.8, 1, 1, 1, 1, 1, 0.8, 0.3])
    ball(2.6, chrome, at=(0, 0, z(27.4)))


# ====================================================================== EPIC: cactusbloom
def _desert():
    white = noisy(mat('#FAFBF6', rough=0.1, coat=1.0, emit='#FFFFFF', strength=0.05), [(0.34, '#DDE6E6'), (0.6, '#FFFFFF')],
                  scale=1.6)
    blue = mat('#1A7FA8', rough=0.12, coat=1.0)
    goldm = gold(0.16, '#FFC83C')
    spine = mat('#FFF6D8', rough=0.35, coat=0.5, emit='#FFF0C0', strength=0.35)
    earth = noisy(mat('#5A3A2E', rough=0.95), [(0.4, '#3A241E'), (0.6, '#7A5442')], scale=14, bump=1.0)
    return white, blue, goldm, spine, earth


GREEN = [lin(c) for c in ('#034028', '#087A3C', '#1FB04A', '#8CE85A')]


def ribbed(path, radii, ribs, spine, n=90, sides=None, step=5.2, spines=True, seed=3, keep=None):
    """A fleshy ribbed stem: dark in the furrows, bright along the ridges, tufts of spines on them."""
    sides = sides or ribs * 10
    skin = vcol(rough=0.2, coat=0.9, emit=0.1)
    pts, rs = spline(path, n), interp(radii, n)
    fr = frames(pts, normal=(0, -1, 0.02))

    def ridge(a):
        return abs(math.cos(a * ribs / 2))

    def place_(i, a, lift=0.0):
        _, s, up = fr[i]
        r = max(rs[i], 0.05) * (0.84 + 0.17 * ridge(a) ** 0.8) + lift
        return pts[i] + s * (math.cos(a) * r) + up * (math.sin(a) * r)

    def fn(u, v):
        i, a = min(n - 1, int(round(u * (n - 1)))), v * TAU
        q = place_(i, a)
        k = ridge(a) ** 1.1 * 2.55 + 0.55 * noise.noise(q * 0.07)
        k = max(0.0, min(2.999, k))
        return tuple(q), mix(GREEN[int(k)], GREEN[int(k) + 1], k - int(k))

    surface(n, sides, fn, skin)
    if not spines:
        return
    R = seeded(seed)
    for j in range(ribs):
        a = TAU * j / ribs
        gone = R.uniform(1.5, step)
        for i in range(2, n - 1):
            gone += (pts[i] - pts[i - 1]).length
            if gone < step:
                continue
            gone = 0
            t, s, up = fr[i]
            out = (s * math.cos(a) + up * math.sin(a)).normalized()
            slope = (rs[min(n - 1, i + 1)] - rs[i - 1]) / max(0.01, (pts[min(n - 1, i + 1)] - pts[i - 1]).length)
            out = (out - t * slope).normalized()
            if out.y > 0.5:
                continue
            q = place_(i, a)
            if keep and not keep(q):
                continue
            ball(1.15, spine, at=tuple(q + out * 0.2), detail=2)
            side = t.cross(out).normalized()
            for w, h, ln in ((0, 0.15, 5.6), (0.62, 0.3, 4.4), (-0.62, 0.3, 4.4), (0.3, -0.6, 4.0), (-0.3, -0.6, 4.0)):
                d = (out + side * w + t * h).normalized()
                tube([tuple(q), tuple(q + d * ln)], 0.44, spine, radii=[1.0, 0.25], res=2)


def cactusbloom_head():
    white, blue, goldm, spine, earth = _desert()
    with head(rot=(9, 0, 16)):
        # the body and its two arms; the short thick one on the left does the striking
        ribbed([(0, 0, -26), (0, 0, -12), (0, 0, 6), (0, 0, 22), (0, 0, 35), (0, 0, 42.5), (0, 0, 45.5)],
               [21, 25.5, 28, 27.6, 22, 12, 1.0], 14, spine, step=7.2)
        ribbed([(-16, -2, -7), (-27, -3, -6), (-37, -3, -4), (-45, -3, -3), (-49.4, -3, -3), (-50.6, -3, -3)],
               [12, 13.6, 15, 14.4, 9, 1.0], 9, spine, n=60, step=6.2, seed=5, keep=lambda q: q.x < -27)
        ribbed([(18, -1, -2), (31, -2, -2), (41, -2.5, 4), (43.5, -2.5, 16), (43.5, -2.5, 25), (43.5, -2.5, 29.5), (43.5, -2.5, 31.5)],
               [9, 10, 10.8, 11, 9.4, 5.6, 0.8], 9, spine, n=70, step=6.2, seed=7, keep=lambda q: q.x > 28)
        # soil and pebbles
        cyl(27, 4, earth, at=(0, 0, -21.4), bevel=1)
        R = seeded(4)
        for i in range(26):
            a = TAU * i / 26 + R.uniform(-0.1, 0.1)
            ball(R.uniform(1.6, 3.0), [white, blue, mat('#BFD8D2', rough=0.4, coat=0.5)][i % 3],
                 at=(26 * math.cos(a), 26 * math.sin(a), -18.8), scale=(1.1, 1, 0.75), detail=3)
        # the pot
        lathe([(27.4, -19.6), (30.6, -18.6), (32, -20.4), (32, -26.4), (30.4, -28.4), (28.4, -29), (27, -33), (24.4, -42),
               (22.4, -49), (20.8, -51), (8, -51.4)], white, sides=80)
        torus(31.7, 1.0, goldm, at=(0, 0, -27.4))
        torus(29.6, 0.8, goldm, at=(0, 0, -18.4))
        # a hand-painted zigzag and dots round the glaze
        pts, m_ = [], 32
        for i in range(m_):
            a = TAU * i / m_
            hi = i % 2
            rr, h = (26.95, -35.4) if hi else (25.4, -41.0)
            pts.append((rr * math.cos(a), rr * math.sin(a), h))
        tube(pts, 0.95, blue, closed=True, smooth=False)
        for i in range(16):
            a = TAU * (i * 2) / m_
            ball(1.25, mat('#FF5CA0', rough=0.15, coat=1.0, emit='#FF3C88', strength=0.2),
                 at=(26.9 * math.cos(a), 26.9 * math.sin(a), -35.2), scale=(1, 1, 1), detail=3)
        torus(23.3, 0.9, blue, at=(0, 0, -46.4))
        # the green cups the flowers sit in
        for at_, d, r in FLOWER_CUPS:
            o = ball(r, mat('#5CC83C', rough=0.25, coat=0.8, emit='#3AA020', strength=0.1), at=at_, scale=(1, 1, 0.7), detail=4)


FLOWER_CUPS = [((-2, -9, 43.5), 0, 6.0), ((43.5, -4, 32.4), 0, 3.6), ((17, -21, 27), 0, 3.2)]


def flower(rings_, center=True):
    """Petals in tiers, facing the viewer and a little up. rings_: (count, length, width, lift, radius, colours, turn)."""
    skin = vcol(rough=0.24, coat=0.8, emit=0.3)
    for count, ln, w, lift, r0, cols, turn in rings_:
        for i in range(count):
            a = TAU * (i + turn) / count
            d = Vector((math.cos(a), 0, math.sin(a)))
            loft([tuple(d * r0 + Vector((0, 0, 0))), tuple(d * (r0 + ln * 0.45) + Vector((0, -lift * 0.5, 0))),
                  tuple(d * (r0 + ln * 0.82) + Vector((0, -lift * 0.95, 0))), tuple(d * (r0 + ln) + Vector((0, -lift * 0.9, 0)))],
                 [w * 0.4, w * 0.92, w * 0.8, 0.4], [0.9, 1.0, 0.8, 0.25], skin, n=24, sides=16, colors=cols)


PINKS = ['#FFE27A', '#FF6CB4', '#FF2E92', '#FF8AC6']
PINKS2 = ['#FFE88A', '#FF9ACC', '#FF5AAA', '#FFC0E0']


def cactusbloom_outer():
    flower([(9, 19, 7.0, 3.0, 2, ['#D81070', '#F0208A', '#FF4AA4', '#FF94CC'], 0.0),
            (9, 16.5, 6.4, 6.5, 2, ['#E01878', '#FF3A98', '#FF66B4', '#FFA8D6'], 0.5)])


def cactusbloom_inner():
    flower([(8, 11.5, 5.2, 8.5, 1.5, ['#FF4AA0', '#FF7ABC', '#FFA4D2', '#FFD6EA'], 0.25)])
    pollen = mat('#FFD81E', rough=0.4, coat=0.4, emit='#FFC000', strength=0.45)
    ball(3.6, mat('#B8E84A', rough=0.3, coat=0.7, emit='#8AC820', strength=0.2), at=(0, -7, 0), detail=4)
    for i in range(14):
        a = TAU * i / 14
        r = 5.4 if i % 2 else 3.9
        tube([(1.6 * math.cos(a), -6, 1.6 * math.sin(a)), (r * math.cos(a), -12, r * math.sin(a))], 0.4, pollen)
        ball(1.05, pollen, at=(r * math.cos(a), -12.4, r * math.sin(a)), detail=3)


def cactusbloom_petal():
    skin = vcol(rough=0.24, coat=0.8, emit=0.3)
    loft([(0, 0, -10), (1.5, 0, -3), (1.0, 0, 5), (-1, 0, 10)], [2.0, 6.0, 5.4, 0.4], [0.8, 1.2, 1.0, 0.3], skin, n=26, sides=18,
         colors=['#FFD0E4', '#FF6CB4', '#FF3A98', '#FF9ACC'])


def cactusbloom_haft():
    """Thick white rope, knotted where the hand stops it slipping, with a frayed pink-dipped end."""
    white, blue, goldm, spine, earth = _desert()
    cord = noisy(mat('#F4F0E0', rough=0.7, coat=0.1), [(0.32, '#E2DCC0'), (0.5, '#FFFAEA'), (0.7, '#FFFFFF')], scale=9, bump=0.4)
    pinkc = noisy(mat('#FF4FA0', rough=0.65, coat=0.1), [(0.35, '#D82878'), (0.6, '#FF6CB4')], scale=9, bump=0.5)
    green = noisy(mat('#169A4A', rough=0.6, coat=0.2), [(0.35, '#0A6C34'), (0.6, '#2CC060')], scale=9, bump=0.5)
    rope([(0, 0, z(-62)), (0.8, 0, z(-40)), (-0.8, 0, z(-20)), (0, 0, z(3))], cord, coil=4.3, strand=4.2, pitch=26, n=90)
    # whipping in green and pink
    for y0, m_ in ((-32, green), (-10, pinkc)):
        for i in range(5):
            torus(8.9, 1.35, m_, at=(0, 0, z(y0 + i * 2.3)))
    # the knot: three fat turns crossing one another
    c = z(9.5)
    for rot in ((90, 18, 0), (90, -52, 0), (24, 0, 0)):
        torus(7.2, 4.5, cord, at=(0, 0, c), rot=rot, scale=(1.06, 1.06, 1.1))
    for dy, rr in ((-1.4, 8.4), (1.4, 8.4)):
        torus(rr, 1.0, pinkc, at=(0, 0, c + 9.4 + dy))
    # frayed end
    R = seeded(9)
    for i in range(26):
        a = TAU * i / 26
        k = R.uniform(0.3, 1.0)
        x, y = 5.4 * k * math.cos(a), 5.4 * k * math.sin(a)
        ln = R.uniform(12, 17)
        tube([(x * 0.7, y * 0.7, c - 6), (x * 1.3, y * 1.3, c - 6 - ln * 0.5), (x * 1.7 + R.uniform(-1.5, 1.5), y * 1.7, c - 6 - ln)],
             1.15, pinkc if i % 3 else cord, radii=[1, 1, 0.5])


# ====================================================================== COMMON: acorncap
def _oak():
    nut = noisy(mat('#7ED321', rough=0.12, coat=1.0, emit='#58B010', strength=0.1),
                [(0.3, '#5CB81A'), (0.52, '#80D828'), (0.76, '#B4EC4C')], scale=0.8, stretch=(0.3, 2.2, 2.2), detail=2, distort=0.2)
    cap = noisy(mat('#EADFB4', rough=0.5, coat=0.25), [(0.36, '#C8B87C'), (0.6, '#FBF3CE')], scale=4, bump=0.3)
    cap_d = noisy(mat('#A8A060', rough=0.6), [(0.4, '#7E8040'), (0.6, '#B8B070')], scale=5, bump=0.3)
    bark = noisy(mat('#9AA08A', rough=0.75, coat=0.1), [(0.34, '#5C6652'), (0.5, '#96A088'), (0.64, '#CCD2BC')], scale=1.6,
                 stretch=(4.5, 4.5, 0.5), detail=5, distort=0.8, bump=0.9)
    moss = noisy(mat('#4E9A2C', rough=0.9), [(0.4, '#2E6A1C'), (0.6, '#94D048')], scale=12, bump=0.8)
    return nut, cap, cap_d, bark, moss


def acorncap_head():
    nut, cap, cap_d, bark, moss = _oak()
    with head(rot=(10, -7, 20)):
        # the nut, lying on its side with its point to the strike
        prof = [(0.6, 53), (2.0, 52), (3.4, 48.6), (7.5, 46.4), (14.5, 42), (21.5, 34), (26.6, 22), (28.6, 8), (28.2, -6), (26, -14)]
        pts = spline([(r, 0, h) for r, h in prof], 90)
        o = lathe([(max(0.3, q.x), q.z) for q in pts], nut, sides=80)
        o.rotation_euler = (0, math.radians(-90), 0)
        # the cap: rows of overlapping scales on a dome
        X0, X1, R = 1.0, 31.0, 35.0

        def cap_at(k, a, lift=0.0):
            """k = 0 at the brim, 1 at the stem."""
            t = k * PI / 2 * 0.97
            r = R * math.cos(t) ** 0.82 + lift * math.cos(t)
            return Vector((X0 + (X1 - X0) * math.sin(t) + lift * math.sin(t), r * math.cos(a), r * math.sin(a)))

        surface(26, 72, lambda u, v: (tuple(cap_at(u, v * TAU, -1.2)), None), cap_d)
        rows = 7
        for j in range(rows):
            k = 0.03 + 0.82 * j / (rows - 1)
            ring_r = R * math.cos(k * PI / 2 * 0.97) ** 0.82
            count = max(9, int(TAU * ring_r / 10.6))
            for i in range(count):
                a = TAU * (i + 0.5 * (j % 2)) / count
                p = cap_at(k, a)
                if p.y > 12:
                    continue
                along = (cap_at(min(1, k + 0.03), a) - cap_at(max(0, k - 0.03), a)).normalized()
                around = Vector((0, -math.sin(a), math.cos(a)))
                n = along.cross(around).normalized()
                if n.dot(p - Vector((X0, 0, 0))) < 0:
                    n = -n
                w = TAU * ring_r / count
                o = ball(1, cap, at=(0, 0, 0), scale=(4.9, w * 0.56, 2.7), detail=4)
                lean = (along - n * 0.24).normalized()
                up = lean.cross(around).normalized()
                if up.dot(n) < 0:
                    up = -up
                oriented(o, p + n * 0.5, lean, up.cross(lean), up)
        # thick rolled brim over the nut
        torus(33.2, 3.0, cap, at=(X0 - 1.6, 0, 0), rot=(0, 90, 0))
        torus(29.4, 1.6, cap_d, at=(X0 - 3.6, 0, 0), rot=(0, 90, 0))
        # the stalk it hung by
        loft([(29, 0, 0), (38, 0, 1.5), (45, 0, 6), (50, 0, 13)], [6.6, 4.8, 4.2, 5.2], [6.6, 4.8, 4.2, 5.2], bark, n=30, sides=22)
        ball(5.0, mat('#E6DCB0', rough=0.6), at=(50.6, 0, 14.2), scale=(1, 1, 0.45), rot=(0, 24, 0), detail=4)
        # moss where the twig goes in
        for i in range(12):
            a = TAU * i / 12
            ball(4.4, moss, at=(2 + 9.5 * math.cos(a), 9.5 * math.sin(a), -31.5 + 1.2 * math.sin(a * 3)), scale=(1, 1, 0.8), detail=3)


LEAF_ROOT = (13.5, -26.5)  # design point the leaf hangs from


def acorncap_haft():
    nut, cap, cap_d, bark, moss = _oak()
    path = [(3, 0, z(-60)), (0, 0, z(-46)), (2.4, 0, z(-32)), (-1.4, 0, z(-17)), (1.2, 0, z(-3)), (-0.6, 0, z(9)), (0.5, 0, z(20))]
    radii = [7.8, 7.4, 8.2, 7.2, 7.0, 7.6, 8.8]

    def lumpy(u, a):
        return (1 + 0.05 * math.sin(a * 5 + u * 9) + 0.07 * math.sin(u * 31 + a),) * 2

    loft(path, radii, radii, bark, n=90, sides=30, cross=lumpy)
    # the sawn end, a knot, and the side shoot that carries the leaf
    cyl(7.6, 1.4, mat('#EADFB0', rough=0.6), at=(0.5, 0, z(20.8)), bevel=0.5)
    for r in (5.0, 2.6):
        torus(r, 0.4, cap_d, at=(0.5, -0.2, z(21.5)))
    loft([(3, -1, z(-22)), (9, -3, z(-26)), (LEAF_ROOT[0], -4, z(LEAF_ROOT[1] - 2))], [4.6, 3.0, 2.0], [4.6, 3.0, 2.0], bark, n=20,
         sides=16)
    torus(3.2, 1.3, bark, at=(-4.6, -5.0, z(-8)), rot=(90, 0, -40))
    ball(2.0, cap_d, at=(-4.8, -5.4, z(-8)), detail=3)
    # a broken stub lower down on the other side
    loft([(-3, 0, z(-36)), (-9, -1, z(-40)), (-12, -1, z(-43))], [3.8, 2.6, 2.4], [3.8, 2.6, 2.4], bark, n=14, sides=14)
    for x, y, h, r in ((4, -5.5, 6, 3.0), (6.4, -3.6, 3, 2.4), (1.6, -6.6, 9, 2.2), (5.5, -4, 10, 2.0)):
        ball(r, moss, at=(x, y, z(h)), scale=(1, 0.6, 1), detail=3)


def acorncap_leaf():
    """An oak leaf with rounded lobes, hanging out to the right from the shoot."""
    green = vcol(rough=0.22, coat=0.8, emit=0.12)
    vein = mat('#D8F59A', rough=0.4, coat=0.5, emit='#B8E870', strength=0.2)
    before = scene_objects()
    n, sides = 90, 26
    L_ = 44.0

    def half(u):
        """Half-width along the leaf: three rounded lobes and a tip."""
        base = 10.5 * math.sin(PI * min(1, u * 0.94 + 0.05)) ** 0.7
        return base * (0.74 + 0.36 * abs(math.sin(PI * (u * 3.5 + 0.12))) ** 0.8) + 0.3

    top = ramp(['#1E8A2A', '#36B834', '#7ADC40', '#B4F05A'], 50)

    def fn(u, v):
        w = v * 2 - 1
        hw = half(u) * (1 if u < 0.985 else 0.5)
        x, h = u * L_, w * hw
        droop = -10 * u * u
        fold = 2.6 * abs(w) - 1.2 * math.cos(w * PI * 2.2) * 0.3
        c = top[int(min(49, max(0, (0.25 + 0.55 * abs(w) + 0.25 * noise.noise(Vector((x * 0.12, h * 0.12, 0)))) * 49)))]
        return (x, -fold, h + droop), c

    leaf = surface(n, sides, fn, green, wrap=False, caps=False)
    so = leaf.modifiers.new('thick', 'SOLIDIFY')
    so.thickness = 1.5 * U
    tube([(u * L_, -1.0, -10 * u * u) for u in (0, 0.2, 0.4, 0.6, 0.8, 0.94)], 0.95, vein, radii=[1.5, 1.2, 1, 0.8, 0.6, 0.3])
    for u in (0.2, 0.42, 0.64):
        for s in (-1, 1):
            hw = half(u + 0.1) * 0.74
            tube([(u * L_, -1.0, -10 * u * u), ((u + 0.13) * L_, -2.4, -10 * (u + 0.13) ** 2 + s * hw)], 0.55, vein, radii=[1, 0.35])
    tube([(-6, 1, -0.6), (-2, 0, 0.4), (1, -0.8, 0)], 1.3, vein)
    group(since(before), at=(LEAF_ROOT[0], -5, z(LEAF_ROOT[1])), rot=(0, 14, 0))


# ====================================================================== COMMON: sandbucket
def scallop():
    skin = vcol(rough=0.25, coat=0.9, emit=0.16)
    for i in range(9):
        a = math.radians(-64 + 16 * i)
        tip = (12.5 * math.sin(a), -1.8, 12.5 * math.cos(a) * 1.02)
        loft([(0, 0, 0), (tip[0] * 0.5, -3.4, tip[2] * 0.5), tip], [0.8, 1.9, 2.4], [0.9, 2.0, 1.2], skin, n=16, sides=14,
             colors=['#FFFFFF', '#FF9CC4', '#FFD2E2'])
    ball(2.6, mat('#FFFFFF', rough=0.2, coat=1.0), at=(0, -0.4, -0.6), scale=(1.5, 0.8, 0.8), detail=3)


def sandbucket_shell():
    """The shell again on its own: it is thrown out of the pail by a blow."""
    before = scene_objects()
    scallop()
    group(since(before), at=(0, 0, -6), rot=(0, 0, 0))


def sandbucket_body():
    turq = noisy(mat('#0CC6CE', rough=0.16, coat=1.0, emit='#00B0C0', strength=0.12),
                 [(0.32, '#009CB0'), (0.52, '#10C8CE'), (0.72, '#5CEEE4')], scale=1.1, detail=2)
    turq_d = mat('#0799AC', rough=0.2, coat=1.0)
    lemon = noisy(mat('#FFE92E', rough=0.16, coat=1.0, emit='#FFD800', strength=0.14), [(0.34, '#FFD400'), (0.62, '#FFF36A')], scale=1.2,
                  detail=2)
    white = mat('#FFFFFF', rough=0.14, coat=1.0, emit='#E8FAFF', strength=0.1)
    sand = noisy(mat('#FFEBB4', rough=0.9), [(0.34, '#E2C078'), (0.5, '#FCE6AC'), (0.64, '#FFF6D8')], scale=16, bump=0.9)
    R = seeded(6)

    with head(rot=(12, 0, 16)):
        def wall(h):
            """Radius of the pail at a height."""
            return 26.5 + (h + 32) * 0.205

        # the pail with moulded ribs, a flared foot and a rolled lip
        lathe([(8, -33), (24, -33), (27.6, -32.4), (28.4, -30), (28.2, -27.6), (wall(-26), -26), (wall(-10), -10), (wall(8), 8),
               (wall(17), 17), (39.6, 17.6), (41.4, 19.6), (41.4, 22.6), (39.4, 24.4), (36.4, 24.0), (34, 20)], turq, sides=88)
        for h in (-22.5, 11.5):
            torus(wall(h) + 0.1, 1.1, turq_d, at=(0, 0, h))
        # a white wave printed round the middle
        pts = []
        for i in range(48):
            a = TAU * i / 48
            h = -14.5 + 3.0 * math.sin(a * 8)
            pts.append(((wall(h) + 0.1) * math.cos(a), (wall(h) + 0.1) * math.sin(a), h))
        tube(pts, 1.5, white, closed=True)
        # a moulded star on the front
        o = plate(star_outline(10.5, 5.4), 3.4, white, at=(3, -34.6, -0.5), rot=(-11, 0, 0), bevel=1.4)

        # wet sand, heaped and patted, with a crumbling edge
        def heap(u, v):
            a = v * TAU
            r = 36.6 * u
            k = 1 - u
            h = 22.5 + 17 * (1 - u ** 2.2) + 1.6 * noise.noise(Vector((r * math.cos(a) * 0.09, r * math.sin(a) * 0.09, 2))) * (0.4 + k)
            return (r * math.cos(a), r * math.sin(a), h), None

        surface(46, 90, lambda u, v: heap(max(0.004, u), v), sand)
        for i in range(60):
            a = R.uniform(-PI * 0.95, 0.05)
            r = R.uniform(31, 37.5)
            ball(R.uniform(0.8, 1.9), sand, at=(r * math.cos(a), r * math.sin(a), R.uniform(23.4, 26.5)), detail=2)

        # the tiny shell: a pink scallop pressed into the heap
        before = scene_objects()
        scallop()
        group(since(before), at=(-13, -26, 28.5), rot=(-34, -14, 0))
        # the bail handle, folded back over the sand
        arch = [(-39.5, 0, 17), (-39, 4, 34), (-27, 7, 53), (0, 8.5, 61), (27, 7, 53), (39, 4, 34), (39.5, 0, 17)]
        tube(arch, 2.0, white)
        loft([(-13, 8.2, 59), (0, 8.6, 61), (13, 8.2, 59)], [3.6, 4.2, 3.6], [3.6, 4.2, 3.6], lemon, n=20, sides=20)
        for s in (-1, 1):
            cyl(4.6, 4, white, at=(s * 39.6, 0, 16.4), rot=(0, 90, 0), bevel=1.2)
        # the blade of the spade, up behind the pail
        blade = [(-13, 0), (-15.5, 6), (-16, 26), (-13.5, 38), (-7, 45.5), (0, 47.5), (7, 45.5), (13.5, 38), (16, 26), (15.5, 6), (13, 0)]
        before = scene_objects()
        plate(blade, 4.5, lemon, bevel=2.0)
        loft([(0, -2.4, -6), (0, -3.4, 14), (0, -2.6, 32)], [5.2, 3.8, 0.8], [2.4, 2.4, 0.6], lemon, n=16, sides=16)
        group(since(before), at=(25, 22, 24), rot=(0, 19, 0))

    # the haft is the toy spade's own handle: lemon and white stripes and a D grip
    band = vcol(rough=0.14, coat=1.0, emit=0.12)
    yl, wh = lin('#FFE014'), lin('#FFFFFF')

    def stick(u, v):
        a = v * TAU
        y = -52 + 46 * u
        r = 6.6
        return (r * math.cos(a), r * math.sin(a), z(y)), (yl if ((y + 52) % 11.5) < 6.2 else wh)

    surface(240, 40, stick, band)
    lathe([(11.5, z(-52)), (11.2, z(-48)), (8.2, z(-45)), (6.7, z(-44))], turq_d, sides=48)
    lathe([(6.7, z(-7)), (8.6, z(-5.4)), (8.8, z(-2.4)), (7, z(-0.6))], turq, sides=48)
    grip = [(0, 0, z(-3)), (-7.5, 0, z(0.5)), (-14.5, 0, z(9)), (-15.5, 0, z(18)), (-12, 0, z(22.5)), (0, 0, z(23.5)), (12, 0, z(22.5)),
            (15.5, 0, z(18)), (14.5, 0, z(9)), (7.5, 0, z(0.5))]
    tube(grip, 4.0, lemon, closed=True)
    loft([(-11.5, 0, z(22.6)), (0, 0, z(23.6)), (11.5, 0, z(22.6))], [5.2, 5.6, 5.2], [5.2, 5.6, 5.2], turq, n=20, sides=24)


# ====================================================================== the catalogue
SKINS = {
    'dragonkiln': dict(parts=['haft', 'head', 'face', 'lids'], bloom=0.28, quality=74,
                       still=[P('haft'), P('head'), P('face')]),
    'honeycomb': dict(parts=['haft', 'head', 'bee', 'wing'], bloom=0.24,
                      still=[P('haft'), P('head'), P('wing', at=(-45, -127), k=0.86), P('bee', at=(-45, -121), k=0.86),
                             P('wing', at=(51, -53), k=0.72), P('bee', at=(51, -48), k=0.72)]),
    'bubblegum': dict(parts=['haft', 'head', 'balls', 'glass', 'gum1', 'gum2', 'gum3'], bloom=0.2,
                      still=[P('haft'), P('head'), P('balls'), P('glass')]),
    'cactusbloom': dict(parts=['haft', 'head', 'outer', 'inner', 'petal'], bloom=0.22,
                        still=[P('haft'), P('head'), P('outer', at=(21, -103), k=0.5), P('inner', at=(21, -103), k=0.5),
                               P('outer', at=(43, -112), k=0.62), P('inner', at=(43, -112), k=0.62),
                               P('outer', at=(-4, -124), k=1.0), P('inner', at=(-4, -124), k=1.0)]),
    'acorncap': dict(parts=['haft', 'leaf', 'head'], still=[P('haft'), P('leaf'), P('head')]),
    'sandbucket': dict(parts=['body', 'shell'], still=[P('body')]),
}

# parts the game places itself: modelled about the middle of the frame
SPRITES = {'bee', 'wing', 'gum1', 'gum2', 'gum3', 'outer', 'inner', 'petal', 'shell'}
# light laid over other parts: a dark keyline round it would draw a line across them
BARE = {('bubblegum', 'glass')}

# the exporter of art/skins.py looks its tables up by name: give it these
base.SKINS, base.SPRITES, base.IN_PLACE = SKINS, SPRITES, set()


_finished = base.finished


def finished(skin, part):
    if (skin, part) in BARE:
        return Image.open(os.path.join(RAW, f'{skin}_{part}.png')).convert('RGBA')
    return _finished(skin, part)


base.finished = finished


def render_part(skin, part, samples):
    sc = scene(samples)
    globals()[f'{skin}_{part}']()
    sc.render.resolution_x = sc.render.resolution_y = SIZE
    os.makedirs(RAW, exist_ok=True)
    sc.render.filepath = os.path.join(RAW, f'{skin}_{part}.png')
    bpy.ops.render.render(write_still=True)


def write_meta(meta):
    lines = ['// Written by art/skins2.py: the same facts as skinMeta.ts, for the skins added since.',
             "import type { SkinMeta } from './skinMeta';", '',
             'export const SKIN_META_2: Record<string, SkinMeta> = {']
    for skin, m in meta.items():
        parts = ', '.join(f'{p}: {json.dumps(b)}' for p, b in m['parts'].items())
        lines.append(f'  {skin}: {{ face: {m["face"]}, view: {json.dumps(m["view"])}, parts: {{ {parts} }} }},')
    lines.append('};')
    with open(META_TS, 'w') as f:
        f.write('\n'.join(lines) + '\n')


def main():
    args = sys.argv[1:]
    samples, export_only, sheet_path, names = 56, False, os.path.join(SCRATCH, 'sheet.png'), []
    i = 0
    while i < len(args):
        a = args[i]
        if a == '--samples':
            samples, i = int(args[i + 1]), i + 1
        elif a == '--export-only':
            export_only = True
        elif a == '--sheet':
            sheet_path, i = args[i + 1], i + 1
        else:
            names.append(a)
        i += 1
    os.makedirs(SCRATCH, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    if not export_only:
        for n in names or list(SKINS):
            skin, _, part = n.partition(':')
            for p in ([part] if part else SKINS[skin]['parts']):
                render_part(skin, p, samples)
                print('RENDERED', skin, p, flush=True)
    meta = {}
    for skin, spec in SKINS.items():
        if all(os.path.exists(os.path.join(RAW, f'{skin}_{p}.png')) for p in spec['parts']):
            meta[skin] = base.export(skin, spec.get('quality', 80))
            size = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)
                       if f == f'{skin}.webp' or f.startswith(f'{skin}_'))
            print('SIZE', skin, size, 'face', meta[skin]['face'], flush=True)
    write_meta(meta)
    base.sheet(sheet_path, list(meta), cols=3)


if __name__ == '__main__':
    main()
