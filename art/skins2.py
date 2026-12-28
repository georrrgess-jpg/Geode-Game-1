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
    """Brass for every edge, amber glass over lit honey, walnut for what is held and what strikes."""
    brass = metal('#FFC04A', 0.2, coat=0.4)
    walnut = L.worked('#4A2210', '#8A4A20', '#C07A3C', edge='#E0A668', rough=0.42, coat=0.2, grain='z', strength=0.12)
    glass = rig.material('amber', '#FFC650', rough=0.03, transmission=1.0, ior=1.22)
    honey = fresnel('#F08A00', '#7A2E00', emit=0.5, rough=0.05, metal_=0.0, mid='#D86400')
    ink = mat('#2A130C', metal=0.4, rough=0.16, coat=1.0)
    return brass, walnut, glass, honey, ink


def amber_cell(r, seed):
    """The lit floor of one cell: honey pooled at the bottom, brighter where it is thin, darker to the walls."""
    R = seeded(seed)
    deep, mid_, hot = lin('#7A2A00'), lin('#F89400'), lin('#FFE888')
    lean = R.uniform(-0.25, 0.25)

    def fn(u, v):
        k = u * 0.999
        i, a = int(v * 6), v * 6 % 1
        p, q = hexagon(r)[i], hexagon(r)[(i + 1) % 6]
        x, h = (p[0] + (q[0] - p[0]) * a) * k, (p[1] + (q[1] - p[1]) * a) * k
        low = 0.5 - 0.5 * (h / r) + lean * x / r
        t = max(0.0, min(1.0, 1.0 - 1.1 * k ** 1.7 + 0.5 * (low - 0.5)))
        c = [(deep, mid_, hot)[int(t * 1.999)][j] + ((deep, mid_, hot)[int(t * 1.999) + 1][j] - (deep, mid_, hot)[int(t * 1.999)][j]) * (t * 1.999 % 1)
             for j in range(4)]
        return (x, 0, h), tuple(c)

    return surface(14, 72, fn, vcol(rough=0.3, coat=0.0, emit=1.35), caps=False)


def hexagon(r):
    return [(r * math.cos(math.radians(30 + 60 * i)), r * math.sin(math.radians(30 + 60 * i))) for i in range(6)]


def honey_drip(x, y, top, length, r, material):
    """A thread of honey that ends in a round drop."""
    prof = [(r * 0.95, top), (r * 0.8, top - length * 0.2), (r * 0.5, top - length * 0.5), (r * 0.62, top - length * 0.7),
            (r * 1.0, top - length * 0.86), (r * 0.72, top - length * 0.96), (0.3, top - length)]
    pts = spline([(p, 0, h) for p, h in prof], 40)
    lathe([(max(0.2, q.x), q.z) for q in pts], material, at=(x, y, 0), sides=28)


def honeycomb_head():
    brass, walnut, glass, honey, ink = _hive()
    side = L.worked('#4A2210', '#9A5220', '#CE8238', rough=0.72, coat=0.0, grain='y', strength=0.12)  # dull, or it mirrors the cold light
    r, depth = 15.4, 34
    dx, dz = r * math.sqrt(3), r * 1.5
    cells = [(c, 1) for c in (-1, 0, 1)] + [(c - 0.5, 0) for c in (0, 1, 2)] + [(c, -1) for c in (-1, 0, 1)]
    capped = {(1, 1), (0, -1)}
    with head(rot=(9, 0, 24)):
        for i, (c, row) in enumerate(cells):
            x, h = c * dx + 1, row * dz + 1
            push = {(0, 1): 1.8, (-0.5, 0): 2.6, (1, -1): 1.4, (1.5, 0): -1.0}.get((c, row), 0)
            front = -depth / 2 - push
            # walls of walnut, a mouth of brass
            ring_plate(hexagon(r + 0.2), hexagon(r - 2.6), depth - 5, side, at=(x, 2.5 - push, h), bevel=0.6)
            ring_plate(hexagon(r + 0.35), hexagon(r - 2.5), 6, brass, at=(x, front + 3, h), bevel=1.2)
            inner = hexagon(r - 2.4)
            plate(inner, depth - 14, ink, at=(x, 5, h), bevel=0.4)
            if (c, row) in capped:
                # a lid of brass, chased with a flower of six petals round a drop of amber
                plate(hexagon(r - 2.7), 5, brass, at=(x, front + 4.0, h), bevel=1.6)
                for k in range(6):
                    a = TAU * k / 6
                    ball(1, ink, at=(x + 6.2 * math.cos(a), front + 1.3, h + 6.2 * math.sin(a)), scale=(3.0, 0.5, 1.3),
                         rot=(0, -math.degrees(a), 0), detail=3)
                torus(3.6, 0.8, brass, at=(x, front + 1.0, h), rot=(90, 0, 0))
                ball(3.2, fresnel('#FF9A0A', '#8A3200', emit=0.9, metal_=0.0, mid='#F07800'), at=(x, front + 0.8, h), scale=(1, 0.7, 1), detail=4)
            else:
                # honey lit from within, far down behind a lens of amber glass
                o = amber_cell(r - 2.4, i)
                o.location = Vector((x, front + 9.5, h)) * U
                lens = plate(hexagon(r - 2.5), 4.5, glass, at=(x, front + 3.6, h), bevel=2.0, taper=0.72)
                lens.visible_shadow = False
                for px, ph, s in ((3.4, -5.2, 1.0), (-1.8, -6.6, 0.65), (5.6, 1.0, 0.5)):
                    ball(s, glow('#FFF0B0', 1.5), at=(x + px, front + 7.6, h + ph), detail=3)
                ball(1.5, glow('#FFFFFF', 2.2), at=(x - 4.6, front + 0.8, h + 5.2), scale=(1.7, 0.3, 0.7), rot=(0, 30, 0), detail=3)
        # honey running from the lower cells
        for x, y, top, ln, w in ((-31, -15, -29, 15, 3.6), (-22.5, -17, -31, 24, 4.4), (31, -16, -29, 19, 4.0)):
            honey_drip(x, y, top, ln, w, fresnel('#FFA414', '#702400', emit=0.42, rough=0.03, metal_=0.0, blend=0.62, mid='#EC7C04'))
        # where the tenth cell would be sits the striking block: walnut bound in brass, set sideways
        for rr, d, xx, m_ in ((19.0, 5, -26.6, brass), (18.4, 19, -36, walnut), (20.6, 3.6, -32.4, brass), (21.4, 6.5, -46.4, brass), (17.8, 6, -49.4, walnut)):
            plate(hexagon(rr), d, m_, at=(xx, 0, 1), rot=(0, 0, 90), bevel=1.3)
        torus(8.0, 1.2, brass, at=(-52.4, 0, 1), rot=(0, 90, 0))
        ball(4.6, fresnel('#FF9A0A', '#8A3200', emit=0.8, metal_=0.0, mid='#F07800'), at=(-52.0, 0, 1), scale=(0.4, 1, 1), detail=4)
        for k in range(6):
            a = TAU * k / 6
            a += PI / 6
            ball(1.5, brass, at=(-46.4, 18.6 * math.cos(a), 1 + 18.6 * math.sin(a)), detail=3)
        # the collar the dipper is pushed into
        lathe([(13, -26), (13.8, -29), (13.8, -32), (11.0, -36), (8.6, -39), (8.8, -42), (6.6, -44)], brass, sides=48)
        torus(13.9, 1.0, brass, at=(0, 0, -30.4))


def honeycomb_haft():
    """A honey dipper held upside down: the grooved end is the pommel."""
    brass, walnut, glass, honey, ink = _hive()
    pts = spline([(5.4, 0, z(-60)), (5.0, 0, z(-44)), (6.4, 0, z(-26)), (6.7, 0, z(-12)), (5.0, 0, z(-1)), (4.6, 0, z(2))], 40)
    lathe([(q.x, q.z) for q in pts], walnut, sides=48)
    for y in (-39.5, -34.5):
        torus(5.8, 1.1, brass, at=(0, 0, z(y)))
    cyl(5.9, 4, brass, at=(0, 0, z(-37)), bevel=0.6)
    for y in (-3.5, 0.2):
        torus(5.6, 1.0, brass, at=(0, 0, z(y)))
    # the dipper: seven discs on a spindle, fattest in the middle, honey held between them
    for i in range(7):
        k = (i - 3) / 3.4
        rr = 12.8 * math.sqrt(1 - k * k * 0.72)
        cyl(rr, 2.4, brass if i in (0, 3, 6) else walnut, at=(0, 0, z(3.6 + i * 3.7)), bevel=1.0, sides=56)
    amber = fresnel('#FFA414', '#702400', emit=0.42, rough=0.03, metal_=0.0, blend=0.62, mid='#EC7C04')
    lathe([(5.6, z(2)), (9.6, z(9)), (10.4, z(14.7)), (9.4, z(20)), (5.4, z(27))], amber, sides=40)
    lathe([(6.4, z(27)), (5.0, z(30)), (2.4, z(31.4)), (0.4, z(31.8))], brass, sides=40)
    # what it last stirred
    for a, y0, ln, w in ((-1.9, 8, 13, 2.9), (-1.0, 12, 17, 3.3)):
        honey_drip(11.6 * math.cos(a), 11.6 * math.sin(a), z(y0), ln, w, amber)


def _bee_mats():
    return (mat('#FFB61A', metal=0.35, rough=0.2, coat=1.0, emit='#F09000', strength=0.12), mat('#3A1608', metal=0.4, rough=0.14, coat=1.0),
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
        ball(1.6, mat('#E04A28', metal=0.3, rough=0.2, coat=1.0), at=(-8.0, y - 0.8, -0.8), scale=(1.1, 0.4, 0.8), detail=3)
    tube([(-14.6, -4.6, -0.6), (-13.0, -5.8, -1.7), (-11.0, -6.5, -1.4)], 0.55, ink)
    for s in (-1, 1):
        tube([(-11.0, s * 2.4 - 1, 8.2), (-13.4, s * 2.8 - 1, 11.6), (-16.4, s * 3 - 1, 12.6)], 0.7, ink)
        ball(1.5, ink, at=(-16.6, s * 3 - 1, 12.6), detail=3)
    for x in (-3, 2, 7):
        tube([(x, -6, -7), (x - 0.6, -7.4, -10.4)], 0.8, ink)


def honeycomb_wing():
    """A pair of wings, root at the middle of the frame, standing up. The game beats them."""
    film, vein = vcol(rough=0.08, coat=1.0, emit=0.25), metal('#FFC24A', 0.2)
    for bend, ln, w in ((6.5, 21, 6.6), (12.5, 15, 5.0)):
        loft([(0, 0, 0), (bend * 0.45, 0, ln * 0.45), (bend, 0, ln * 0.84), (bend * 1.1, 0, ln)], [1.2, w * 0.86, w, 0.6],
             [0.6, 0.9, 0.8, 0.3], film, n=26, sides=18, colors=['#58AEE0', '#AEE0F8', '#ECFAFF', '#9CD6F4'])
        tube([(0, -1.2, 0), (bend * 0.45, -1.4, ln * 0.45), (bend * 0.95, -1.2, ln * 0.8)], 0.7, vein)


# ====================================================================== RARE: bubblegum
# polished stones, each as (vein, stone, light): garnet, lapis, amber, jade, moonstone, amethyst, carnelian
GUM = (('#6E0C2C', '#C01E50', '#EE5C84'), ('#123A8C', '#2F78D8', '#8CC4FF'), ('#A85A08', '#F0A424', '#FFDC7C'), ('#0C5C3C', '#24A468', '#86E0AC'),
       ('#C4B49C', '#F2E8D8', '#FFFFFF'), ('#4C2088', '#8E52D0', '#C8A0F4'), ('#8C2408', '#E05024', '#FF9C64'))
DOME_Z, DOME_R = 15.0, 34.5


def _candy():
    berry = L.worked('#58082A', '#A81344', '#CE2C5E', edge='#F0C468', metal=0.25, rough=0.13, coat=1.0, wear=0.6, soot='#2A0410', strength=0.03)
    brass = L.worked('#8A4E0C', '#E8A934', '#FFD774', edge='#FFF0BC', metal=1.0, rough=0.19, coat=0.35, soot='#3A1A08', strength=0.05)
    dark = mat('#2A100C', rough=0.25, coat=0.8)
    ivory = mat('#F6E6C8', rough=0.18, coat=1.0)
    return berry, brass, dark, ivory


def gumball(r, stone, at, turn=0):
    """A ball turned from a veined stone and polished."""
    vein, main, light = stone
    m = noisy(mat(main, rough=0.07, coat=1.0, emit=main, strength=0.06), [(0.36, vein), (0.47, main), (0.58, main), (0.72, light)],
              scale=2.4 * 6.7 / r, stretch=(1, 1, 2.6), detail=3, distort=1.6)
    return ball(r, m, at=at, rot=(turn * 47 % 360, turn * 83 % 360, turn * 29 % 360), detail=4)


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
    """A cast sweet machine in raspberry enamel, brass wherever a hand touches it."""
    berry, brass, dark, ivory = _candy()
    with head(rot=(8, 0, 20)):
        # the far side of the globe, half clear, so the bench is seen through real glass
        smoke = haze(0.62)
        cols = ramp(['#F6E4D0', '#C89C90', '#7C4450', '#3C1420'], 30)

        def bowl(u, v):
            a, t = v * TAU, PI * max(0.003, min(0.997, u))
            d = Vector((math.sin(t) * math.cos(a), math.sin(t) * math.sin(a), math.cos(t)))
            y = d.y * DOME_R * (1 if d.y > 0 else 0.12)
            return (d.x * DOME_R, y + 6, DOME_Z + d.z * DOME_R), cols[int(min(29, u * 30))]

        surface(40, 64, bowl, smoke, caps=True)
        for i, (x, y, h, rr, color) in enumerate(SWEETS):
            if FRONT <= y < 9:  # farther ones would be ghosts behind the smoke
                gumball(rr, color, (x, y, DOME_Z + h), i)
        # base: a flared skirt with brass beads
        lathe([(24, -13), (29.5, -15.5), (30.5, -19), (27.6, -23), (27.2, -27), (31, -34), (35.5, -40), (36, -44), (33, -46.5),
               (12, -47)], berry, sides=72)
        torus(29.6, 2.3, brass, at=(0, 0, -15.2))
        torus(27.6, 1.0, brass, at=(0, 0, -24.6))
        torus(35.4, 2.0, brass, at=(0, 0, -43.6))
        # the lid and its knob
        lathe([(19.5, DOME_Z + 28), (21.5, DOME_Z + 30.4), (20.4, DOME_Z + 33.6), (14, DOME_Z + 38.6), (6, DOME_Z + 41),
               (3, DOME_Z + 41.4)], berry, sides=64)
        torus(20.6, 1.8, brass, at=(0, 0, DOME_Z + 29.4))
        lathe([(6.4, DOME_Z + 40), (6.8, DOME_Z + 41.2), (4, DOME_Z + 42.4), (3, DOME_Z + 44)], brass, sides=40)
        ball(5.8, brass, at=(0, 0, DOME_Z + 48.4))
        # coin plate: slot, turning handle and the little door
        before = scene_objects()
        plate([(-11.5, -9.5), (11.5, -9.5), (12.6, -8.4), (12.6, 9.4), (11.5, 10.5), (-11.5, 10.5), (-12.6, 9.4), (-12.6, -8.4)],
              4, brass, bevel=1.4)
        cyl(7.4, 3, berry, at=(0, -2.6, 0.6), rot=(90, 0, 0), bevel=0.8)
        torus(7.4, 0.9, brass, at=(0, -3.4, 0.6), rot=(90, 0, 0))
        box(3.0, 5, 13.6, brass, at=(0, -5.8, 0.6), rot=(0, 32, 0), bevel=1.3)
        ball(1.8, brass, at=(0, -8.2, 0.6), detail=3)
        box(7.5, 1.6, 1.8, dark, at=(0, -2.2, 8.4), bevel=0.3)
        for x in (-10, 10):
            for h in (-7, 8):
                ball(1.0, dark, at=(x, -2.0, h), detail=2)
        group(since(before), at=(1, -30.5, -29.6), rot=(-14, 0, 0))
        # the striking bumper: a fat enamel boss in a brass ring, one sapphire at its middle
        bar(-34, 17, 12, brass, zz=-2, bevel=2.0)
        bar(-41, 19.5, 8, berry, zz=-2, bevel=3.0)
        torus(16.6, 1.6, brass, at=(-45.4, 0, -2), rot=(0, 90, 0))
        plate(star_outline(12.4, 6.0), 2.4, brass, at=(-46.0, 0, -2), rot=(0, 0, 90), bevel=0.8)
        ball(3.6, L.enamel('#2F86F0', 0.05, 0.3), at=(-47.2, 0, -2), scale=(0.5, 1, 1), detail=4)


def bubblegum_balls():
    """The sweets at the front: one picture the game rocks inside the dome after a blow."""
    with head(rot=(8, 0, 20)):
        for i, (x, y, h, rr, color) in enumerate(SWEETS):
            if y < FRONT:
                gumball(rr, color, (x, y, DOME_Z + h), i)


def haze(most):
    """Light or smoke in glass, coloured by the 'col' attribute, whose alpha says how much there is."""
    m = bpy.data.materials.new('haze')
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.clear()
    at = nodes.new('ShaderNodeAttribute')
    at.attribute_name = 'col'
    k = nodes.new('ShaderNodeMath')
    k.operation = 'MULTIPLY'
    k.inputs[1].default_value = most
    em = nodes.new('ShaderNodeEmission')
    mix_ = nodes.new('ShaderNodeMixShader')
    out = nodes.new('ShaderNodeOutputMaterial')
    links.new(at.outputs['Alpha'], k.inputs[0])
    links.new(at.outputs['Color'], em.inputs['Color'])
    links.new(k.outputs[0], mix_.inputs['Fac'])
    links.new(nodes.new('ShaderNodeBsdfTransparent').outputs[0], mix_.inputs[1])
    links.new(em.outputs[0], mix_.inputs[2])
    links.new(mix_.outputs[0], out.inputs['Surface'])
    return m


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
    """Rim light and the reflection of a workshop window, laid over the sweets."""
    with head(rot=(8, 0, 20)):
        ball(DOME_R + 0.6, glass_material('#FFFFFF', '#F2F4EC', 2.9, 0.9), at=(0, 0, DOME_Z), detail=6)
        light = haze(0.86)
        c = Vector((0, 0, DOME_Z))

        def pane(a0, a1, t0, t1, k0=1.0, k1=0.45):
            """A patch of the sphere, soft at its edges and fainter towards the bottom."""
            def fn(u, v):
                t, a = math.radians(t0 + (t1 - t0) * u), math.radians(a0 + (a1 - a0) * v)
                d = Vector((math.sin(t) * math.cos(a), math.sin(t) * math.sin(a), math.cos(t)))
                soft_ = min(1, 9 * min(u, 1 - u)) * min(1, 6 * min(v, 1 - v))
                return tuple(c + d * (DOME_R + 1.0)), (1.0, 0.97, 0.9, soft_ * (k0 + (k1 - k0) * u))
            surface(40, 30, fn, light, wrap=False, caps=False)

        pane(-152, -133, 44, 82)
        pane(-129, -119, 42, 80, 0.8, 0.2)
        pane(-44, -34, 70, 122, 0.2, 0.75)


def _gum(color):
    gumball(9, color, (0, 0, 0))


def bubblegum_gum1():
    _gum(GUM[0])


def bubblegum_gum2():
    _gum(GUM[1])


def bubblegum_gum3():
    _gum(GUM[2])


def bubblegum_haft():
    """The old candy stick, now cast: raspberry and ivory enamel with a brass wire between them."""
    berry, brass, dark, ivory = _candy()
    stripe = vcol(rough=0.14, coat=1.0)
    red, pale = lin('#A81344'), lin('#F0DEBE')

    def stick(u, v):
        a = v * TAU
        y = -58 + 66 * u
        k = ((v + (y + 58) / 27.0) % 1) * 2 % 1
        return (7.0 * math.cos(a), 7.0 * math.sin(a), z(y)), red if k < 0.66 else pale

    surface(220, 96, stick, stripe)
    for edge in (0.0, 0.66, 1.0, 1.66):
        # the wire runs where the colour changes: v = edge / 2 - (y + 58) / 27
        pts = []
        for i in range(70):
            y = -57 + 64 * i / 69
            a = TAU * (edge / 2 - (y + 58) / 27.0)
            pts.append((7.05 * math.cos(a), 7.05 * math.sin(a), z(y)))
        tube(pts, 0.55, brass, res=3)
    lathe([(9.6, z(-59)), (10.6, z(-55)), (9.8, z(-50)), (7.6, z(-48.4))], berry, sides=48)
    torus(9.6, 1.4, brass, at=(0, 0, z(-50)))
    # the pommel: a sweet in a twist of brass
    torus(7.8, 1.7, brass, at=(0, 0, z(5.6)))
    ball(11.4, berry, at=(0, 0, z(16)), scale=(1, 1, 0.94))
    for i in range(5):
        a = TAU * i / 5
        pts = []
        for j in range(9):
            t = 0.12 + 2.9 * j / 8
            b = a + t * 0.8
            pts.append((11.5 * math.sin(t) * math.cos(b), 11.5 * math.sin(t) * math.sin(b), z(16) + 10.8 * math.cos(t)))
        tube(pts, 0.95, brass, radii=[0.3, 0.8, 1, 1, 1, 1, 1, 0.8, 0.3])
    ball(2.6, brass, at=(0, 0, z(27.4)))


# ====================================================================== EPIC: cactusbloom
CACTUS_TILT = (10, 0, 23)


def _desert():
    brass = L.worked('#8A5210', '#E0A238', '#FFD468', edge='#FFF0B4', metal=1.0, rough=0.2, coat=0.35, relief='fine', strength=0.08,
                     dirt=0.6, soot='#4A220A', reach=4.0)
    pale = metal('#FFE2A0', 0.15, coat=0.5)
    glaze = L.worked('#D8BC8C', '#F0DFBE', '#FAF0DA', edge='#FFFFFF', rough=0.12, coat=1.0, strength=0.0, dirt=0.75, soot='#6A3A1C', reach=7.0,
                     wear=0.4)
    blue = L.worked('#04545C', '#0C9A9C', '#30CFC4', edge='#B4FFF0', rough=0.12, coat=1.0, strength=0.0, dirt=0.4, soot='#032E34')
    spine = gold(0.2, '#FFD05A')
    p = glaze.node_tree.nodes['Principled BSDF']
    p.inputs['Emission Color'].default_value = lin('#FFE6BC')
    p.inputs['Emission Strength'].default_value = 0.13
    return brass, pale, glaze, blue, spine


def _quartz():
    """Rose quartz in three values; a facet takes the one its slope asks for."""
    return [mat(c, metal=0.2, rough=0.08, coat=1.0, emit=c, strength=e) for c, e in (('#CC4470', 0.22), ('#EE7090', 0.28), ('#FFA9BC', 0.32))]


GREEN = [lin(c) for c in ('#02281C', '#07593A', '#17A066', '#8EF0B8')]


def ribbed(path, radii, ribs, spine, n=90, sides=None, step=5.2, spines=True, seed=3, keep=None, size=1.0):
    """A stem carved from malachite: deep furrows, polished ridges with the stone's bands, gold spines set along them."""
    sides = sides or ribs * 14
    skin = vcol(rough=0.13, coat=1.0, emit=0.07)
    pts, rs = spline(path, n), interp(radii, n)
    fr = frames(pts, normal=(0, -1, 0.02))

    def ridge(a):
        return abs(math.cos(a * ribs / 2))

    def place_(i, a, lift=0.0):
        _, s, up = fr[i]
        r = max(rs[i], 0.05) * (0.78 + 0.24 * ridge(a) ** 0.75) + lift
        return pts[i] + s * (math.cos(a) * r) + up * (math.sin(a) * r)

    def fn(u, v):
        i, a = min(n - 1, int(round(u * (n - 1)))), v * TAU
        q = place_(i, a)
        band = math.sin(q.z * 1.15 + 3.4 * noise.noise(q * 0.075) + 1.6 * math.cos(a * ribs))
        k = ridge(a) ** 0.9 * 2.3 + 0.34 * band * ridge(a) + 0.4 * noise.noise(q * 0.07)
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
            ball(1.25 * size, spine, at=tuple(q + out * 0.2), detail=2)
            side = t.cross(out).normalized()
            for w, h, ln in ((0, 0.2, 5.0), (0.8, 0.0, 3.8), (-0.8, 0.0, 3.8)):
                d = (out + side * w + t * h).normalized()
                tube([tuple(q), tuple(q + d * ln * size)], 0.62 * size, spine, radii=[1.0, 0.15], res=2)


def gem_petal(a, r0, r1, w, y0, y1, tones, mount=None, rise=2.4):
    """A petal cut like a stone: six facets about a raised ridge, in a thin gold mount."""
    e, s = Vector((math.cos(a), 0, math.sin(a))), Vector((-math.sin(a), 0, math.cos(a)))
    ln = r1 - r0

    def at_(u, v, lift=0.0):
        """u along the petal, v across it; it leans from y0 at the heart to y1 at the tip."""
        q = e * (r0 + ln * u) + s * v
        return Vector((q.x, -(y0 + (y1 - y0) * u) - lift, q.z)) * U

    if mount:
        bm = bmesh.new()
        ring = [bm.verts.new(at_(u, v * (w + 1.1), -0.5)) for u, v in ((-0.02, 0.35), (0.42, 1), (0.74, 0.86), (1.09, 0), (0.74, -0.86), (0.42, -1), (-0.02, -0.35))]
        back = [bm.verts.new(q.co + Vector((0, 1.2 * U, 0))) for q in ring]
        bm.faces.new(ring)
        bm.faces.new(back[::-1])
        for i in range(7):
            bm.faces.new((ring[i], back[i], back[(i + 1) % 7], ring[(i + 1) % 7]))
        mesh_obj('mount', bm, mount, True, 0.3)
    bm = bmesh.new()
    edge = [bm.verts.new(at_(u, v * w)) for u, v in ((0, 0.3), (0.42, 1), (0.74, 0.8), (1, 0), (0.74, -0.8), (0.42, -1), (0, -0.3))]
    low, top = bm.verts.new(at_(0.12, 0, rise * 0.5)), bm.verts.new(at_(0.62, 0, rise))
    f = [(edge[0], edge[1], low), (edge[1], top, low), (edge[1], edge[2], top), (edge[2], edge[3], top), (edge[3], edge[4], top),
         (edge[4], edge[5], top), (edge[5], low, top), (edge[5], edge[6], low), (edge[6], edge[0], low)]
    for q in f:
        bm.faces.new(q)
    obj = mesh_obj('petal', bm, None, False)
    for t in tones:
        obj.data.materials.append(t)
    for p in obj.data.polygons:
        n_ = p.normal if p.normal.y < 0 else -p.normal
        k = n_.dot(Vector((-0.6, 0, 0.8)))
        p.material_index = 2 if k > 0.12 else 0 if k < -0.2 else 1
    return obj


def cactusbloom_head():
    brass, pale, glaze, blue, spine = _desert()
    quartz = _quartz()
    DZ, DR = -14.0, 17.0      # the drum's axis and girth
    with head(CACTUS_TILT):
        # the drum: a glazed pot lying on its side, bound in brass, with a striking face on the left
        lathe([(15.4, -36), (16.6, -28), (17.4, -12), (17.6, 0), (17.4, 12), (16.6, 28), (15.4, 36)], glaze, at=(0, 0, DZ), rot=(0, 90, 0), sides=96)
        for s in (-1, 1):
            torus(16.6, 1.1, pale, at=(s * 29, 0, DZ), rot=(0, 90, 0))
            # painted and gilded: a zigzag of turquoise between two gold lines, a dot in each tooth
            m_ = 22
            zig = [L.around(17.4, s * (24.2 if i % 2 else 15.8), 360 * i / m_, 0.05) for i in range(m_)]
            tube([(x, y, zz + DZ) for x, y, zz in zig], 1.35, blue, closed=True, smooth=False)
            for i in range(0, m_, 2):
                x, y, zz = L.around(17.2, s * 23.6, 360 * i / m_, 0.2)
                ball(1.15, pale, at=(x, y, zz + DZ), detail=2)
            torus(17.5, 0.8, pale, at=(s * 12.4, 0, DZ), rot=(0, 90, 0))
        lathe([(15.6, 34), (18.8, 35.4), (19.4, 38), (18.6, 40.8), (16.4, 41.6), (16.4, 43.2), (18.2, 44.2), (18.8, 48), (17.6, 51.4), (15.4, 52.2)],
              brass, at=(0, 0, DZ), rot=(0, -90, 0), sides=88)
        torus(13.4, 1.0, pale, at=(-52.2, 0, DZ), rot=(0, 90, 0))
        cyl(12.4, 1.6, blue, at=(-52.2, 0, DZ), rot=(0, 90, 0), bevel=0.5)
        set_stone(5.2, 5.2, quartz[1], pale, (-53.4, 0, DZ), rot=(0, 0, -90), sides=10)
        lathe([(15.6, 34), (18.4, 35.4), (18.8, 39), (16.8, 42), (10, 43.6), (6, 46), (0.5, 47)], brass, at=(0, 0, DZ), rot=(0, 90, 0), sides=88)
        # a jewel on the belly
        set_stone(6.2, 6.2, quartz[1], pale, (0, -17.6, DZ), sides=10, claws=4)
        torus(9.4, 1.0, brass, at=(0, -17.0, DZ), rot=(90, 0, 0))
        # the mouth of the pot: a brass collar with pebbles of turquoise and gold
        lathe([(17.5, -2), (20.6, -0.6), (21.4, 1.6), (20.4, 3.8), (17.4, 4.4), (14, 4.0)], brass, sides=88)
        R = seeded(4)
        for i in range(22):
            a = TAU * i / 22 + R.uniform(-0.1, 0.1)
            ball(R.uniform(1.7, 2.8), [blue, glaze, pale][i % 3], at=(17.4 * math.cos(a), 17.4 * math.sin(a), 4.6), scale=(1.1, 1, 0.75), detail=3)
        # the plant: a stout stem and two raised arms
        ribbed([(0, 0, 0), (0, 0, 10), (0, 0, 22), (0, 0, 34), (0, 0, 44), (0, 0, 48), (0, 0, 49.6)], [15, 18.2, 19, 18, 13, 6, 0.8], 10, spine,
               step=7.4)
        ribbed([(-12, -1, 13), (-22, -2, 12.4), (-32, -2.4, 16), (-34, -2.4, 24), (-34, -2.4, 30), (-34, -2.4, 34), (-34, -2.4, 35.6)],
               [6.4, 7.2, 8.2, 8.8, 7.8, 4.6, 0.6], 8, spine, n=70, step=6.6, seed=5, keep=lambda q: q.x < -20, size=0.85)
        ribbed([(12, -1, 18), (23, -2, 17.4), (33, -2.4, 21), (35.4, -2.4, 31), (35.4, -2.4, 39), (35.4, -2.4, 43), (35.4, -2.4, 44.6)],
               [6.4, 7.2, 8.2, 8.8, 7.8, 4.6, 0.6], 8, spine, n=70, step=6.6, seed=7, keep=lambda q: q.x > 20, size=0.85)
        lathe([(12.4, -28), (12.4, -33), (10, -35), (9.4, -38), (9.4, -42)], brass, sides=56)


def cactusbloom_outer():
    tones, mount = _quartz(), gold(0.16, '#FFCB4A')
    for i in range(8):
        gem_petal(TAU * i / 8 + PI / 8, 6, 23.2, 6.6, 1.0, 2.6, tones, mount)
    for i in range(8):
        gem_petal(TAU * i / 8, 5, 19.2, 5.8, 4.4, 7.6, tones, mount)


def cactusbloom_inner():
    tones, mount = _quartz(), gold(0.16, '#FFCB4A')
    light = [tones[1], mat('#FF94AC', metal=0.2, rough=0.08, coat=1.0, emit='#FF94AC', strength=0.3), mat('#FFD3DC', metal=0.1, rough=0.08, coat=1.0, emit='#FFC8D2', strength=0.35)]
    for i in range(7):
        gem_petal(TAU * i / 7 + PI / 2, 3, 14.2, 4.8, 8.6, 13.4, light, mount, rise=2.0)
    ball(5.0, mount, at=(0, -12, 0), scale=(1, 0.7, 1), detail=4)
    for r, n_, b in ((4.7, 10, 1.15), (2.2, 5, 1.1)):
        for i in range(n_):
            a = TAU * i / n_
            ball(b, mount, at=(r * math.cos(a), -15.2 - (1.2 if r < 3 else 0), r * math.sin(a)), detail=3)


def cactusbloom_petal():
    gem_petal(PI / 2, -11, 10.4, 7.4, 0, 0, _quartz(), gold(0.16, '#FFCB4A'), rise=3.2)


def cactusbloom_haft():
    """Turned walnut in terracotta leather and brass; a little malachite cactus for a pommel."""
    brass, pale, glaze, blue, spine = _desert()
    walnut = L.wood('#4A2210', '#8E4E26', axis='z')

    def pommel():
        lathe([(7.4, z(4)), (9.8, z(6)), (9.8, z(8.6)), (7.8, z(10.4)), (6.4, z(12))], brass)
        ribbed([(0, 0, z(10)), (0, 0, z(14)), (0, 0, z(19)), (0, 0, z(23.4)), (0, 0, z(25.4))], [6, 8.6, 9, 5.6, 0.6], 8, spine, n=40, step=6.5, seed=2, size=0.75)
        lathe([(4.4, z(23.6)), (4.6, z(25)), (2.6, z(27.4)), (0.4, z(29))], brass, sides=40)

    haft(walnut, leather('#C05A2C'), pale, brass, pommel, top=-60)
    torus(6.0, 1.5, blue, at=(0, 0, z(-42)))
    for y in (-39, -45):
        torus(5.8, 0.8, brass, at=(0, 0, z(y)))


# ====================================================================== COMMON: acorncap
def _oak():
    """An oiled nut, a carved cap, honest brass and bark."""
    nut = L.worked('#86641E', '#CDA544', '#F4D67E', edge='#E8C078', rough=0.26, coat=0.75, grain='z', scale=0.9, strength=0.12, wear=0.3, dirt=0.6)
    # olive where it left the cup, chestnut towards the strike
    n, l, p = nut.node_tree.nodes, nut.node_tree.links, nut.node_tree.nodes['Principled BSDF']
    split = n.new('ShaderNodeSeparateXYZ')
    l.new(n.new('ShaderNodeTexCoord').outputs['Object'], split.inputs[0])
    span = n.new('ShaderNodeMapRange')
    span.inputs['From Min'].default_value, span.inputs['From Max'].default_value = -4 * U, 42 * U
    l.new(split.outputs['Z'], span.inputs['Value'])
    tint = L._ramp(n, l, span.outputs['Result'], (0.0, '#AFD658'), (1.0, '#EE9450'), (0.52, '#F2DC74'))
    l.new(L._mix(n, l, p.inputs['Base Color'].links[0].from_socket, tint, 1.0, 'MULTIPLY'), p.inputs['Base Color'])
    cap = L.worked('#8E5A2C', '#DCA55E', '#F6D094', edge='#FFE2AE', rough=0.5, coat=0.25, grain='x', scale=1.6, strength=0.3, wear=0.9, dirt=0.9, reach=4)
    cap_d = mat('#3A1C0E', rough=0.8)
    bark = L.worked('#5E3C20', '#A67446', '#D4A874', edge='#E6C492', rough=0.7, coat=0.1, grain='z', scale=1.1, strength=0.8, wear=0.8, dirt=0.9)
    brass = L.worked('#8A5210', '#D89A2C', '#FFD066', edge='#FFF0B4', metal=1.0, rough=0.24, coat=0.3, relief='fine', strength=0.06, wear=0.8, dirt=0.8)
    return nut, cap, cap_d, bark, brass


def acorncap_head():
    nut, cap, cap_d, bark, brass = _oak()
    with head(rot=(10, -7, 17), at=(4.9, 0, 1.2)):
        # the nut, lying on its side and shod with brass where it strikes
        turn = (0, -90, 0)
        L.smooth_lathe([(25, -10), (28.8, 0), (30.4, 11), (30, 21), (27.8, 27.6), (23.8, 34), (18.8, 39.4), (14.4, 43.4), (11.6, 46.4), (10.4, 49)], nut, rot=turn, sides=96)
        # one short ferrule on the point, its face domed so it reads as solid metal, not as an open neck
        L.smooth_lathe([(11, 42.6), (15.2, 42.8), (15.7, 43.8), (15.2, 44.9), (14.2, 45.6), (13.5, 48.8), (12.6, 51.4), (11, 53.2), (8.2, 54.7), (4.4, 55.2), (0.1, 55.4)], brass, rot=turn)
        # the cap: rows of deep carved scales, laid like shingles from the stalk down
        X0, X1, R = -7.0, 32.0, 33.1

        def cap_at(k, a, lift=0.0):
            """k = 0 at the brim, 1 at the stem."""
            t = k * PI / 2 * 0.97
            r = R * math.cos(t) ** 0.82 + lift * math.cos(t)
            return Vector((X0 + (X1 - X0) * math.sin(t) + lift * math.sin(t), r * math.cos(a), r * math.sin(a)))

        surface(26, 72, lambda u, v: (tuple(cap_at(u, v * TAU, -1.4)), None), cap_d)
        rows = 6
        for j in range(rows):
            k = 0.08 + 0.78 * j / (rows - 1)
            ring_r = R * math.cos(k * PI / 2 * 0.97) ** 0.82
            count = max(8, int(TAU * ring_r / 14.5))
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
                w = TAU * ring_r / count * 0.53
                ln = 9.4 - 0.4 * j
                # a shield with its point to the brim, tipped up so every row throws a shadow
                shape = [(ln, w * 0.7), (0, w), (-ln * 0.55, w * 0.72), (-ln, 0), (-ln * 0.55, -w * 0.72), (0, -w), (ln, -w * 0.7)]
                o = plate(shape, 3.4, cap, bevel=1.25, taper=0.78)
                lean = (along - n * 0.34).normalized()
                up = lean.cross(around).normalized()
                if up.dot(n) < 0:
                    up = -up
                oriented(o, p + n * 1.4, lean, -up, lean.cross(-up))
        # a brass band holds cap and nut together
        band = [(27, 9), (32.4, 9.4), (33.4, 11.2), (32, 12.8), (32, 16), (33.4, 17.6), (32.2, 19.4), (27, 20)]
        L.smooth_lathe([(r, h - 3.6) for r, h in band], brass, rot=turn, sides=96)
        for i in range(16):
            p = L.around(32.2, -10.8, 360 * i / 16)
            ball(1.5, brass, at=p, detail=3)
        # the stalk it hung by
        loft([(27, 0, 0), (35, 0, 1.5), (41, 0, 6), (43.8, 0, 12.6)], [6.6, 4.8, 4.2, 5.2], [6.6, 4.8, 4.2, 5.2], bark, n=30, sides=22)
        ball(5.0, mat('#E0B884', rough=0.6), at=(44.4, 0, 13.8), scale=(1, 1, 0.45), rot=(0, 24, 0), detail=4)
        socket(brass, brass, 10.4, -27, -35.5)


LEAF_ROOT = (13.5, -26.5)  # design point the leaf hangs from


def acorncap_haft():
    nut, cap, cap_d, bark, brass = _oak()
    path = [(3, 0, z(-60)), (0, 0, z(-46)), (1.6, 0, z(-32)), (-1.0, 0, z(-17)), (0.8, 0, z(-3)), (-0.4, 0, z(8)), (0.4, 0, z(15)), (0.4, 0, z(20.4))]
    radii = [7.4, 7.0, 7.6, 6.8, 6.8, 7.2, 7.4, 7.4]

    def furrowed(u, a):
        return (1 + 0.07 * abs(math.sin(a * 4.5 + u * 5 + math.sin(u * 23))) + 0.05 * math.sin(u * 31 + a),) * 2

    loft(path, radii, radii, bark, n=140, sides=54, cross=furrowed)
    # sawn off square: pale end grain, seated in the bark with a small chamfer
    cyl(8.5, 2.8, mat('#E0B884', rough=0.6), at=(0.4, 0, z(20.2)), bevel=1.0)
    # a leather grip, lapped and tied off
    hide = L.worked('#4A260C', '#8E5218', '#B87A30', edge='#E0AC64', rough=0.62, coat=0.05, relief='pebble', strength=0.25, wear=0.7, dirt=0.8, reach=3)
    o = L.binding(z(8), z(-20), 8.6, 8.2, 6.2, hide, lap=1.2)
    cord = mat('#F0D8A8', rough=0.7)
    for y in (8.4, -20.4):
        for d in (-0.9, 0.9):
            torus(8.7, 1.0, cord, at=(0, 0, z(y) + d), rot=(0, 3, 0))
    for i in range(6):
        h = z(5.4 - i * 4.4)
        tube([(-2.4, -9.6, h + 1.3), (0, -10.3, h), (2.4, -9.6, h - 1.0)], 0.75, cord)
    # the side shoot that carries the leaf, and a broken stub on the other side
    loft([(3, -1, z(-22)), (9, -3, z(-26)), (LEAF_ROOT[0], -4, z(LEAF_ROOT[1] - 2))], [4.6, 3.0, 2.0], [4.6, 3.0, 2.0], bark, n=20,
         sides=16)
    loft([(-3, 0, z(-32)), (-8.6, -1, z(-37)), (-11.0, -1, z(-40))], [3.8, 2.8, 2.6], [3.8, 2.8, 2.6], bark, n=14, sides=14)
    ball(2.6, mat('#E0B884', rough=0.6), at=(-11.5, -1.2, z(-40.8)), scale=(0.6, 1, 1), rot=(0, 40, 0), detail=3)


def acorncap_leaf():
    """An oak leaf with rounded lobes, hanging out to the right from the shoot."""
    green = vcol(rough=0.34, coat=0.45, emit=0.05)
    vein = mat('#DCD88A', rough=0.45, coat=0.3)
    before = scene_objects()
    n, sides = 110, 30
    L_ = 42.0

    def half(u):
        """Half-width along the leaf: four rounded lobes, widest past the middle."""
        base = 10.6 * math.sin(PI * min(1, u * 0.88 + 0.06)) ** 0.75
        return base * (0.56 + 0.5 * abs(math.sin(PI * (u * 3.9 + 0.1))) ** 0.75) + 0.3

    top = ramp(['#3F6E1C', '#5F9428', '#8DB83A', '#C6C450', '#D89A3C'], 50)

    def fn(u, v):
        w = v * 2 - 1
        hw = half(u) * (1 if u < 0.985 else 0.5)
        x, h = u * L_, w * hw
        droop = -10 * u * u
        # each half is raised between the side veins
        fold = 2.6 * abs(w) + 0.9 * math.sin(PI * abs(w)) * abs(math.sin(PI * (u * 3.9 + 0.1)))
        c = top[int(min(49, max(0, (0.12 + 0.62 * abs(w) ** 1.5 + 0.12 * u + 0.25 * noise.noise(Vector((x * 0.12, h * 0.12, 0)))) * 49)))]
        return (x, -fold, h + droop), c

    leaf = surface(n, sides, fn, green, wrap=False, caps=False)
    so = leaf.modifiers.new('thick', 'SOLIDIFY')
    so.thickness = 1.5 * U
    tube([(u * L_, -1.0, -10 * u * u) for u in (0, 0.2, 0.4, 0.6, 0.8, 0.94)], 1.15, vein, radii=[1.5, 1.2, 1, 0.8, 0.6, 0.3])
    for u in (0.1, 0.34, 0.6):
        for s in (-1, 1):
            hw = half(u + 0.12) * 0.72
            tube([(u * L_, -1.0, -10 * u * u), ((u + 0.13) * L_, -3.2, -10 * (u + 0.13) ** 2 + s * hw)], 0.75, vein, radii=[1, 0.4])
    tube([(-6, 1, -0.6), (-2, 0, 0.4), (1, -0.8, 0)], 1.3, vein)
    group(since(before), at=(LEAF_ROOT[0], -5, z(LEAF_ROOT[1])), rot=(0, 13, 0))


# ====================================================================== COMMON: sandbucket
def scallop():
    skin = vcol(rough=0.4, coat=0.4, emit=0.05)
    for i in range(9):
        a = math.radians(-64 + 16 * i)
        tip = (12.5 * math.sin(a), -1.8, 12.5 * math.cos(a) * 1.02)
        loft([(0, 0, 0), (tip[0] * 0.5, -3.4, tip[2] * 0.5), tip], [0.8, 1.9, 2.4], [0.9, 2.0, 1.2], skin, n=16, sides=14,
             colors=['#FFF4E2', '#D8906C', '#F4D2B0'])
    ball(2.6, mat('#F6E6CC', rough=0.35, coat=0.5), at=(0, -0.4, -0.6), scale=(1.5, 0.8, 0.8), detail=3)


def sandbucket_shell():
    """The shell again on its own: it is thrown out of the pail by a blow."""
    before = scene_objects()
    scallop()
    group(since(before), at=(0, 0, -6), rot=(0, 0, 0))


def sandbucket_body():
    """A pail of painted tin that has seen a few summers."""
    brass = L.worked('#7E4A10', '#CE9838', '#EBC26A', edge='#FBE6B0', metal=1.0, rough=0.28, coat=0.25, soot='#3A1A08', strength=0.08, relief='fine')
    tin = L.worked('#5C5852', '#8E8A80', '#A8A296', edge='#E6DCC4', metal=1.0, rough=0.3, coat=0.2, strength=0.02)
    grip = L.worked('#5A2C0E', '#A8621E', '#D08C3C', edge='#E8B468', rough=0.42, coat=0.25, grain='x', rings=True, strength=0.15)
    sand = noisy(mat('#EBD6A2', rough=0.95), [(0.34, '#C4A066'), (0.5, '#E6CF98'), (0.64, '#F6E8C4')], scale=12, bump=0.6)
    paint_ = vcol(rough=0.24, coat=0.7, metal_=0.2)
    blue, deep, cream, bare = lin('#35908F'), lin('#226C70'), lin('#E6DABF'), lin('#8E8A80')
    R = seeded(6)

    with head(rot=(12, 0, 16)):
        def wall(h):
            """Radius of the pail at a height."""
            return 26.5 + (h + 32) * 0.205

        # small dents, as (angle, height, reach, depth); -90 faces the camera
        dents = [(-124, -1, 8, 4.0), (-52, -20, 7, 3.4), (-98, -25, 5, 2.2), (-46, 7, 6, 2.8), (-150, -18, 7, 3.0)]
        outline = [(24, -33), (27.4, -32.6), (28.2, -30.5), (28.0, -28), (wall(-26), -26.4)]
        side = [(wall(h) + 0.75 * math.exp(-((h + 22.5) / 1.1) ** 2) + 0.75 * math.exp(-((h - 11.5) / 1.1) ** 2), h)
                for h in [-26 + 46 * i / 90 for i in range(91)]]
        prof = outline + side

        def pail(u, v):
            r, h = prof[min(len(prof) - 1, int(u * (len(prof) - 1) + 0.5))]
            a = v * TAU
            deg = math.degrees(a) - (360 if a > PI else 0)
            q = Vector((r * math.cos(a) * 0.16, r * math.sin(a) * 0.16, h * 0.16))
            dent = sum(d * math.exp(-(((deg - at_) * r * PI / 180) ** 2 + (h - hh) ** 2) / (w * w) * 1.6) for at_, hh, w, d in dents)
            # blue paint, a cream wave round the middle, chips down to the tin at rim, foot and ribs
            band = h + 14.0 - 2.6 * math.sin(a * 8)
            c = cream if abs(band) < 1.9 else deep if h < -22.5 or h > 11.5 else blue
            chip = noise.noise(q * 1.7) + 0.35 * noise.noise(q * 5.1)
            near = max(smooth(9, 18, h), 1 - smooth(-32, -24, h), 0.75 * math.exp(-((h + 22.5) / 2) ** 2), 0.3)
            c = mix(c, bare, smooth(0.0, 0.08, chip - 0.62 + 0.40 * near))
            shade = 1 + 0.16 * noise.noise(q * 0.9)
            r -= dent
            return (r * math.cos(a), r * math.sin(a), h), (c[0] * shade, c[1] * shade, c[2] * shade, 1)

        surface(len(prof), 400, pail, paint_)
        # rolled brass rim, a hoop at the foot, a riveted seam down the side
        torus(39.4, 2.5, brass, at=(0, 0, 20.6))
        torus(37.6, 0.9, brass, at=(0, 0, 17.2))
        torus(28.0, 1.5, brass, at=(0, 0, -30.6))
        for h in (-18, -8, 2, 12):
            a = math.radians(-34)
            ball(1.5, brass, at=((wall(h) + 0.3) * math.cos(a), (wall(h) + 0.3) * math.sin(a), h - 1), detail=3)
        # a stamped brass star on the front
        plate(star_outline(9.6, 4.6), 2.6, brass, at=(3, -34.4, -0.2), rot=(-11, 0, 0), bevel=1.2)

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
            r = R.uniform(31, 37.0)
            ball(R.uniform(0.8, 1.9), sand, at=(r * math.cos(a), r * math.sin(a), R.uniform(23.4, 26.5)), detail=2)

        # the tiny shell pressed into the heap
        before = scene_objects()
        scallop()
        group(since(before), at=(-13, -26, 28.5), rot=(-34, -14, 0))
        # the bail handle, brass wire with a turned grip, folded back over the sand
        arch = [(-39.5, 0, 17), (-39, 4, 34), (-27, 7, 53), (0, 8.5, 61), (27, 7, 53), (39, 4, 34), (39.5, 0, 17)]
        tube(arch, 1.7, brass)
        loft([(-14, 8.2, 58.8), (-11, 8.3, 59.4), (0, 8.6, 61), (11, 8.3, 59.4), (14, 8.2, 58.8)], [2.6, 3.7, 4.3, 3.7, 2.6],
             [2.6, 3.7, 4.3, 3.7, 2.6], grip, n=28, sides=24)
        for s in (-1, 1):
            cyl(4.8, 3.0, brass, at=(s * 39.0, 0, 16.4), rot=(0, 90, 0), bevel=1.0)
            ball(2.1, brass, at=(s * 40.4, 0, 16.4), scale=(0.7, 1, 1), detail=3)
        # the tin blade of the spade, up behind the pail
        blade = [(-13, 0), (-15.5, 6), (-16, 26), (-13.5, 38), (-7, 45.5), (0, 47.5), (7, 45.5), (13.5, 38), (16, 26), (15.5, 6), (13, 0)]
        before = scene_objects()
        plate(blade, 3.0, tin, bevel=1.3)
        loft([(0, -1.6, -6), (0, -2.4, 14), (0, -1.8, 32)], [4.6, 3.2, 0.8], [2.2, 2.2, 0.6], tin, n=16, sides=16)
        group(since(before), at=(25, 22, 24), rot=(0, 19, 0))

    # the haft is the spade's own handle: painted wood, worn through where it is held, and a grip across a brass bow
    coat = vcol(rough=0.42, coat=0.35)
    raw = lin('#A8703C')

    def stick(u, v):
        a = v * TAU
        y = -52 + 46 * u
        p = (6.6 * math.cos(a), 6.6 * math.sin(a), z(y))
        fibre = noise.noise(Vector((p[0] * 0.5, p[1] * 0.5, y * 0.05)))
        c = blue if ((y + 52) % 15.3) < 9.6 else cream
        c = mix(c, raw, smooth(0.16, 0.26, fibre))
        k = 1 + 0.22 * fibre
        return p, (c[0] * k, c[1] * k, c[2] * k, 1)

    surface(240, 90, stick, coat)
    lathe([(11.5, z(-52)), (11.2, z(-48)), (8.2, z(-45)), (6.7, z(-44))], brass, sides=48)
    lathe([(6.7, z(-7.4)), (8.4, z(-6)), (8.8, z(-2.4)), (7, z(-0.6))], brass, sides=48)
    bow = [(0, 0, z(-3)), (-7.5, 0, z(0.5)), (-14.5, 0, z(9)), (-15.7, 0, z(18)), (-13.4, 0, z(22.9)), (0, 0, z(23.5)), (13.4, 0, z(22.9)),
           (15.7, 0, z(18)), (14.5, 0, z(9)), (7.5, 0, z(0.5))]
    tube(bow, 3.3, brass, closed=True)
    loft([(-12, 0, z(22.6)), (-9, 0, z(23)), (0, 0, z(23.6)), (9, 0, z(23)), (12, 0, z(22.6))], [4.2, 5.2, 5.7, 5.2, 4.2], [4.2, 5.2, 5.7, 5.2, 4.2],
         grip, n=28, sides=24)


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
                        still=[P('haft'), P('head'), P('outer', at=(-26.5, -115.4), k=0.4), P('inner', at=(-26.5, -115.4), k=0.4),
                               P('outer', at=(38.0, -124.3), k=0.5), P('inner', at=(38.0, -124.3), k=0.5),
                               P('outer', at=(8.1, -130.3), k=0.8), P('inner', at=(8.1, -130.3), k=0.8)]),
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
