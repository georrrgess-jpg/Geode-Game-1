"""Vault skins, lane 5a: Frost Wyrm, Gilded Carousel, Ember Bull, Pocket Jungle.

  GEAR_SCRATCH=<folder> python art/skins9.py <id>[:part,part] [--px 416] [--samples 10] [--export]

Every part is one render on the shared square frame (see skins_lib). Without --export the parts are only
rendered and laid together as <folder>/look_<id>.png; --export writes the files of the game from the renders
that are there. Two processes may render different parts of one skin side by side.
"""
import contextlib
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

import hammers_lib as L  # noqa: E402
from skins import head  # noqa: E402
from skins2 import away, mix, oriented, scene_objects, shell, since, smooth  # noqa: E402
from skins_lib import *  # noqa: E402,F401,F403
from skins_lib import _nodes, _ramp_node  # noqa: E402

SCRATCH = os.environ.get('GEAR_SCRATCH', '/tmp/skins9')
RAW = os.path.join(SCRATCH, 'raw')
PI, TAU = math.pi, math.tau
rad = math.radians


# ---------------------------------------------------------------- helpers
def cut(path, radii, material, paint_at, n=90, sides=10, swell=None, spin=0.5):
    """A body cut in facets like a gem: a flat-shaded tube whose rings are turned half a step each."""
    pts, rs = spline(path, n), interp(radii, n)
    fr = frames(pts)
    bm = bmesh.new()
    rings, cols = [], []
    for i in range(n):
        _, s, up = fr[i]
        ring_ = []
        for j in range(sides):
            a = TAU * (j + spin * (i % 2)) / sides
            r = max(rs[i], 0.05) * (swell(i / (n - 1), a) if swell else 1)
            q = pts[i] + s * (math.cos(a) * r) + up * (math.sin(a) * r)
            ring_.append(bm.verts.new(q * U))
            cols.append(paint_at(i / (n - 1), a, q))
        rings.append(ring_)
    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        for j in range(sides):
            k = (j + 1) % sides
            if i % 2 == 0:
                bm.faces.new((a[j], a[k], b[j]))
                bm.faces.new((a[k], b[k], b[j]))
            else:
                bm.faces.new((a[j], b[k], b[j]))
                bm.faces.new((a[j], a[k], b[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    obj = mesh_obj('cut', bm, material, False)
    paint(obj.data, cols)
    return obj


def flat(obj):
    for p in obj.data.polygons:
        p.use_smooth = False
    return obj


def side_lathe(profile, material, **kw):
    """A lathe lying on the strike axis: profile heights run to the left, towards the rock."""
    return lathe(profile, material, rot=(0, -90, 0), **kw)


def point(at_, direction, length, r, material, sides=5, tip=0.55):
    """A crystal growing from a point in a direction."""
    o = crystal(length, r, material, sides=sides, tip=tip)
    o.location = Vector(at_) * U
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector(direction).to_track_quat('Z', 'Y')
    return o


def glassy(alpha_lo=0.1, alpha_hi=0.8, tint='#CFF4FF', rough=0.03, power=2.6):
    """Real glass on a transparent film: clear face on, bright at the edge, with true highlights."""
    m = mat(tint, rough=rough, coat=1.0)
    nodes, links, p = _nodes(m)
    lw = nodes.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.3
    pw = nodes.new('ShaderNodeMath')
    pw.operation = 'POWER'
    pw.inputs[1].default_value = power
    links.new(lw.outputs['Facing'], pw.inputs[0])
    mr = nodes.new('ShaderNodeMapRange')
    mr.inputs['To Min'].default_value = alpha_lo
    mr.inputs['To Max'].default_value = alpha_hi
    links.new(pw.outputs[0], mr.inputs['Value'])
    links.new(mr.outputs[0], p.inputs['Alpha'])
    return m


def seethrough(m, attr='col', alpha=None):
    """Let a painted material be as clear as its attribute's alpha says."""
    nodes, links, p = _nodes(m)
    at_ = next(n for n in nodes if n.type == 'ATTRIBUTE')
    links.new(at_.outputs['Alpha'], p.inputs['Alpha'])
    return m


# ====================================================================== LEGENDARY: frostwyrm
FTILT = (9, 0, 16)
ICE = [lin(c) for c in ('#083CB4', '#0E5EE0', '#218CF4', '#5CC6FF')]
# what lies behind is ice from the bottom of the lake: without it the coils melt into one at bench size
DEEP = [lin(c) for c in ('#010A34', '#021254', '#051E78', '#0C36A0')]
SNOW = [lin(c) for c in ('#CDEBFA', '#F8FEFF')]


def _frost():
    silver = L.worked('#B4BFD2', '#E6EDF8', '#FFFFFF', edge='#FFFFFF', metal=0.86, rough=0.3, coat=0.4, relief='hammered',
                      strength=0.12, soot='#22304C')
    goldm = gold(0.17, '#FFC448')
    scale_ = vcol(rough=0.1, coat=1.0, emit=0.13, rim='#A8ECFF', rim_strength=0.3)
    spike = fresnel('#1C88F0', '#E8FBFF', emit=0.3, rough=0.05, metal_=0.1, mid='#6CCCFF')
    eye = L.ember_glow('#FFD21C', '#FF9800', 2.3)
    ink = mat('#081C48', rough=0.1, coat=1.0)
    return silver, goldm, scale_, spike, eye, ink


def ice_paint(belly, half):
    """Deep blue along the back, clear at the sides, snow on the belly."""
    def fn(u, a, p):
        k = 0.55 + 0.75 * noise.noise(Vector(p) * 0.09) + 0.28 * noise.noise(Vector(p) * 0.3)
        k = max(0.0, min(0.999, k)) * 3
        ice = mix(ICE[int(k)], ICE[int(k) + 1], k - int(k))
        return mix(mix(SNOW[1], SNOW[0], 0.5 + 0.5 * math.sin(u * 190)), ice, smooth(half - 0.2, half + 0.12, away(a, belly)))
    return fn


WYRM = [(14, 14, -27), (29, -4, -28), (34, -26, -8), (31, -19, 18), (25, 4, 28), (17, 25, 12), (11, 22, -14), (8, 0, -29),
        (1, -25, -17), (-6, -29, 6), (-10, -20, 25), (-6, -7, 38), (-10, -6, 48), (-20, -10, 52)]
WYRM_R = [6.4, 7.6, 8.6, 9.0, 9.2, 9.2, 9.2, 9.2, 9.2, 9.0, 8.4, 7.6, 7.2, 7.0]


def frostwyrm_head():
    silver, goldm, scale_, spike, eye, ink = _frost()
    navy = mat('#16387E', rough=0.2, coat=1.0)
    with head(rot=FTILT):
        # the hammer: a turned silver barrel, a striking face of deep sapphire in a gold collar
        side_lathe([(0.1, -41), (13, -41), (18, -38.5), (18.5, -34), (16.6, -32.5), (16.6, 24), (19.4, 25.5), (21.2, 28), (21.2, 39),
                    (18.6, 41.5), (16.4, 41.5), (15.6, 38.5), (0.1, 38.5)], silver, sides=72)
        side_lathe([(16.4, 40.6), (18.6, 40.6), (19.2, 42.4), (17.6, 43.8), (15.4, 43.2)], goldm, sides=72)
        side_lathe([(16.9, 19), (18.2, 19.6), (18.2, 22.4), (16.9, 23)], goldm, sides=72)
        for h in (-14.2, -0.2):
            side_lathe([(16.8, h - 0.9), (18.4, h - 0.9), (18.4, h + 0.9), (16.8, h + 0.9)], goldm, sides=72)
        side_lathe([(18.2, -35.5), (19.6, -35), (19.6, -32.8), (16.9, -32.2)], goldm, sides=72)
        face_ = jewel(15.6, 15.6, fresnel('#061C86', '#7CC8FF', emit=0.3, rough=0.04, metal_=0.3, mid='#1444CC'), at=(-42.0, 0, 0),
                      rot=(0, 0, -90), sides=10, height=0.5)
        face_.name = 'face'
        for i in range(10):
            a = TAU * (i + 0.5) / 10
            ball(1.7, goldm, at=(-33.5, 21.4 * math.cos(a), 21.4 * math.sin(a)), scale=(1, 1, 1), detail=3)
        cap = jewel(9, 9, navy, at=(41, 0, 0), rot=(0, 0, 90), sides=8)
        cap.name = 'cap'
        # the wyrm
        n = 84
        pts, rs = spline(WYRM, n), interp(WYRM_R, n)

        # his back is the side away from the barrel; on the neck it turns to face behind him
        def back(i):
            t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
            out = Vector((0, pts[i].y, pts[i].z))
            k = smooth(0.72, 0.85, i / n)
            out = out.normalized() * (1 - k) + Vector((0.85, 0.1, 0.55)) * k
            return (out - t * out.dot(t)).normalized(), t

        backs = [back(i) for i in range(n)]
        fr = frames(pts)

        def coat(u, a, p):
            i = min(n - 1, int(round(u * (n - 1))))
            _, s, up = fr[i]
            d = s * math.cos(a) + up * math.sin(a)
            toward = d.dot(backs[i][0])
            # the belly is turned a little to the left, so that a pale edge parts every coil from the next
            belly = d.dot((backs[i][0] + Vector((0.95, 0, 0.1))).normalized())
            k = 0.56 + 0.7 * noise.noise(Vector(p) * 0.09) + 0.3 * noise.noise(Vector(p) * 0.3)
            k = max(0.0, min(0.999, k)) * 3
            ice = mix(ICE[int(k)], ICE[int(k) + 1], k - int(k))
            ice = mix(ice, ICE[0], 0.4 * smooth(0.55, 1.0, toward))
            # the coil that goes round first is the far one
            ice = mix(mix(DEEP[int(k)], DEEP[int(k) + 1], k - int(k)), ice, smooth(0.5, 0.6, u))
            snow = mix(mix(SNOW[i % 2], ICE[2], 0.6), SNOW[i % 2], smooth(0.5, 0.6, u))
            wide = 0.2 * smooth(0.52, 0.62, u)  # throat and near coil show more of it
            return mix(snow, ice, smooth(wide - 0.3, wide - 0.08, belly))

        cut(WYRM, WYRM_R, scale_, coat, n=n, sides=9)
        dim = fresnel('#0A3C9C', '#7CC4F4', emit=0.12, rough=0.08, metal_=0.1, mid='#1C64CC')
        # a crest of clear crystals, small at the ends and tall over the shoulders
        for j in range(25):
            i = 4 + j * 3
            if i >= n - 4:
                break
            d, t = backs[i]
            r = rs[i]
            big = 0.75 + 0.75 * math.sin(PI * min(1, j / 22)) + (0.25 if j % 2 else 0)
            point(pts[i] + d * r * 0.72, d * 0.9 - t * 0.55, r * 0.95 * big, r * 0.3 * (0.8 + 0.2 * big), spike if i > n * 0.55 else dim, sides=5, tip=0.72)
        # one clawed foreleg gripping the collar
        cut([(-9, -31, 12), (-17, -33, 15), (-24, -30, 9), (-27, -25, 4)], [5.4, 4.6, 3.6, 3.0], scale_,
            lambda u, a, p: mix(ICE[1], ICE[2], u), n=14, sides=8)
        for k in range(3):
            loft([(-27, -25 + k * 0.6, 7 - k * 4.4), (-31.5, -25 + k * 0.6, 6.5 - k * 4.6), (-34, -23, 3.6 - k * 4.8)], [1.9, 1.5, 0.3], [1.9, 1.5, 0.3],
                 spike, n=10, sides=8)
        # rime where the cold meets the silver, and the collar that takes the haft
        R = seeded(5)
        for i in range(9):
            a = R.uniform(-1.9, 0.2)
            point((-26 + R.uniform(-1, 1), 20.6 * math.sin(a), 20.6 * math.cos(a)), (R.uniform(-0.2, 0.5), math.sin(a), math.cos(a)),
                  R.uniform(3, 6.4), R.uniform(1.2, 2.0), spike)
        cyl(9.6, 13, silver, at=(0, 0, -21), bevel=1.6)
        torus(9.9, 1.6, goldm, at=(0, 0, -26.5))


def _wyrm_face():
    """Modelled looking at the viewer about (0, 0, 0), the jaws reaching forward (-y)."""
    silver, goldm, scale_, spike, eye, ink = _frost()
    before = scene_objects()
    lidm = noisy(mat('#0A2C8C', rough=0.12, coat=1.0, emit='#0A2C90', strength=0.1), [(0.35, '#061C68'), (0.65, '#1048B4')], scale=3)

    def coat(u, a, p):
        k = max(0.0, min(0.999, 0.52 + 0.8 * noise.noise(Vector(p) * 0.13 + Vector((3, 1, 8))))) * 3
        ice = mix(ICE[int(k)], ICE[int(k) + 1], k - int(k))
        return mix(ice, SNOW[1], smooth(0.6, -2.6, p.z - 0.12 * p.y - 1))

    def skull(path, w, h, n=22, sides=12, power=1.0):
        o = loft(path, w, h, scale_, n=n, sides=sides, power=power, normal=(0, 0, 1), smooth=False)
        paint(o.data, [coat(0, 0, v.co / U) for v in o.data.vertices])
        return o

    skull([(0, 13, 1), (0, 7, 2.4), (0, -2, 3), (0, -10, 1.0), (0, -18, -1.0), (0, -26, -2.0), (0, -30, -2.6)],
          [6, 11.4, 12.4, 9.8, 7.4, 6.8, 4.4], [6, 9.6, 10, 7.6, 5.0, 4.8, 3.2])
    # the lower jaw, a little open: his breath comes out here
    skull([(0, 4, -7), (0, -8, -9.2), (0, -18, -11.6), (0, -25.5, -12.6)], [8.4, 7.4, 5.4, 2.8], [3.4, 3.0, 2.4, 1.6], n=14)
    ball(6.2, mat('#0B2A78', rough=0.4, emit='#1858D0', strength=0.5), at=(0, -9, -5.6), scale=(1.0, 1.7, 0.5), detail=3)
    fang = mat('#FFFFFF', rough=0.1, coat=1.0, emit='#D8F4FF', strength=0.25)
    for s in (-1, 1):
        for y, x, ln in ((-27, 3.6, 5.2), (-21.5, 5.6, 3.4), (-16.5, 6.6, 2.8)):
            point((s * x, y, -4.6), (s * 0.12, -0.1, -1), ln, 1.25, fang, sides=6, tip=0.95)
        point((s * 3.6, -21.5, -10.6), (s * 0.1, -0.1, 1), 3.2, 1.1, fang, sides=6, tip=0.95)
        # nostril, heavy brow, cheek plates
        ball(1.5, ink, at=(s * 3.6, -28.4, 0.2), scale=(1, 0.7, 0.8), detail=3)
        loft([(s * 4.0, -16, 6.4), (s * 8.4, -10, 9.4), (s * 12.0, -2, 11.0), (s * 14, 7, 12.6)], [1.6, 3.0, 2.8, 0.5], [1.3, 2.2, 2.0, 0.4], spike,
             n=16, sides=7, smooth=False)
        # eyes of old gold
        ball(6.5, eye, at=(s * 8.6, -9.2, 3.7), scale=(0.8, 1.05, 0.95), rot=(0, 0, s * 16), detail=5)
        ball(2.1, ink, at=(s * 12.6, -12.8, 3.7), scale=(0.5, 0.5, 2.1), rot=(0, 0, s * 40), detail=4)
        ball(1.2, glow('#FFFFFF', 4), at=(s * 12.2, -14.6, 6.4), detail=3)
        # heavy lids: he has seen it all before
        lid = shell(7.2, (s * 0.5, -0.3, 1.0), rad(44), lidm, at=(s * 8.4, -8.8, 3.8), scale=(0.84, 1.07, 0.98), n=8, sides=22)
        flat(lid)
        # horns swept back, ringed with silver
        horn = [(s * 6.5, 4, 9), (s * 9.5, 10, 17), (s * 11.5, 20, 23), (s * 10.5, 31, 25)]
        cut(horn, [3.9, 3.3, 2.3, 0.4], scale_, lambda u, a, p: mix(ICE[2], SNOW[1], u ** 0.6), n=16, sides=6)
        q = spline(horn, 20)
        for i, r in ((3, 4.1), (6, 3.8)):
            o = torus(r, 0.75, goldm)
            o.location = q[i] * U
            o.rotation_mode = 'QUATERNION'
            o.rotation_quaternion = (q[i + 1] - q[i - 1]).to_track_quat('Z', 'Y')
        # three clear blades behind each cheek
        for ang, ln, y in ((34, 13, 7), (4, 15, 8), (-26, 11, 7)):
            point((s * 10, y - 3, -1 + ang * 0.05), (s * math.cos(rad(ang)), 0.75, math.sin(rad(ang))), ln, 2.7, spike, sides=4, tip=0.8)
    # a crest down the brow, an icicle beard
    for y, z_, ln, r in ((-6, 11.5, 6, 1.7), (1, 12.4, 9.5, 2.3), (8, 11, 11, 2.4)):
        point((0, y, z_), (0, 0.65, 1), ln, r, spike, sides=5, tip=0.75)
    point((0, -23, 1.2), (0, 0.35, 1), 6.4, 1.7, spike, sides=5, tip=0.8)
    for x, y, ln in ((0, -24, 7.5), (-2.6, -19, 5.4), (2.6, -19, 5.4), (0, -14, 4.4)):
        point((x, y, -13), (0, 0.25, -1), ln, 1.4, spike, sides=5, tip=0.85)
    g = group(since(before))
    g.scale = (1.12,) * 3
    return g


FACE_AT, FACE_ROT = (-24, -13, 51), (0, 8, -57)


def frostwyrm_face():
    with head(rot=FTILT):
        g = _wyrm_face()
        g.location = V(*FACE_AT)
        g.rotation_euler = tuple(rad(a) for a in FACE_ROT)


def frostwyrm_wing():
    """The near wing: ribs of ice with panes of frost between them, drawn like the lace on a window."""
    silver, goldm, scale_, spike, eye, ink = _frost()
    root, wrist = Vector((8, 9, 20)), Vector((27, 9, 57))
    tips = [Vector(p) for p in ((48, 9, 78), (70, 8, 66), (81, 7, 44), (74, 6, 20), (48, 6, 8))]
    edge = [wrist, *tips]
    pane = seethrough(vcol(rough=0.2, coat=0.5, emit=0.25))
    A, B, C_ = lin('#0E50D0'), lin('#34A8FA'), lin('#BCECFF')
    nv = 160

    def hem(v):
        k = v * (len(edge) - 1)
        i = min(int(k), len(edge) - 2)
        f = k - i
        q = edge[i] + (edge[i + 1] - edge[i]) * f
        if i:
            q = q + (wrist * 0.55 + root * 0.45 - q) * 0.27 * math.sin(f * PI) ** 0.75
            q = q + (wrist - q) * 0.03 * math.sin(f * PI * 7) ** 2
        return q, k

    def web(u, v):
        q, k = hem(v)
        base_ = root + (wrist - root) * (0.75 - 0.55 * v)
        p = base_ + (q - base_) * u
        frost = 0.5 + 0.5 * noise.noise(Vector((p.x * 0.16, 3, p.z * 0.16)))
        col = mix(mix(A, B, smooth(0.0, 0.85, u + 0.3 * (frost - 0.5))), C_, 0.85 * smooth(0.82, 1.0, u) + 0.12 * smooth(0.55, 0.8, frost))
        return (p.x, p.y - 1.6 * math.cos(k * TAU) * u, p.z), (*col[:3], 0.86 + 0.14 * smooth(0.72, 1, u))

    loop = [hem(i / 99)[0] for i in range(100)] + [root]

    def inside(p):
        hit = False
        for a, b in zip(loop, loop[1:] + loop[:1]):
            if (a.z > p.z) != (b.z > p.z) and p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x:
                hit = not hit
        return hit

    with head(rot=FTILT):
        surface(26, nv, web, pane, wrap=False, caps=False)
        rime = mat('#CFEFFC', rough=0.4, coat=0.4, emit='#A8E6FF', strength=0.2)
        arm = [tuple(root), tuple(root + (wrist - root) * 0.5 + Vector((-3, 0, 0))), tuple(wrist)]
        cut(arm, [5.6, 4.6, 3.6], scale_, lambda u, a, p: mix(ICE[0], ICE[2], 0.3 + 0.6 * noise.noise(Vector(p) * 0.14) + 0.4 * u), n=20, sides=8)
        point(wrist, (-0.35, -0.1, 1), 12, 2.4, spike, tip=0.8)
        ball(4.0, spike, at=tuple(wrist), detail=2)
        for k, tip in enumerate(tips):
            bow = wrist + (tip - wrist) * 0.5 + Vector((2.5 - k * 0.4, -1.2, 3.0 - k * 1.1))
            line = [tuple(wrist), tuple(bow), tuple(tip)]
            cut(line, [2.7 - k * 0.15, 2.0, 0.5], scale_, lambda u, a, p: mix(ICE[1], SNOW[1], u), n=14, sides=6)
            point(tip, tip - bow, 7.5, 1.5, spike, tip=0.85)
            # frost ferns: side shoots at sixty degrees off every rib, as ice grows
            q = spline(line, 40)
            for i in range(9, 38, 6):
                t = (q[i + 1] - q[i - 1]).normalized()
                for s in (-1, 1):
                    ln = 2.0 + 8.6 * smooth(4, 24, i)
                    if (k == 0 and s < 0) and i > 22:
                        continue
                    d = Matrix.Rotation(s * rad(58), 3, 'Y') @ t
                    while ln > 1 and not inside(q[i] + d * (ln + 1.4)):
                        ln -= 0.5
                    if ln < 2.4:
                        continue
                    a, b = q[i] + Vector((0, -1.9, 0)), q[i] + d * ln + Vector((0, -1.9, 0))
                    tube([tuple(a), tuple(b)], 0.75, rime, radii=[1.2, 0.4], res=2)
                    for f in (0.4, 0.68):
                        for s2 in (-1, 1):
                            d2 = Matrix.Rotation(s2 * rad(56), 3, 'Y') @ d
                            c = a + (b - a) * f
                            tube([tuple(c), tuple(c + d2 * ln * 0.3 * (1.2 - f))], 0.42, rime, radii=[1.1, 0.4], res=2)
        # a beaded hem
        rim = [hem(0.2 + 0.8 * i / 119)[0] for i in range(120)]
        tube([(p.x, p.y - 1.2, p.z) for p in rim[::2]], 0.8, rime)
        for i in range(4, 120, 7):
            ball(1.35, rime, at=(rim[i].x, rim[i].y - 1.6, rim[i].z), detail=2)


TAIL_COIL = 34


def frostwyrm_haft():
    silver, goldm, scale_, spike, eye, ink = _frost()
    walnut = L.worked('#3A2B3C', '#6B5668', '#A48C9C', grain='z', rough=0.38, coat=0.5, relief='brushed')
    hide = L.worked('#081640', '#10286A', '#28509C', rough=0.6, coat=0.25, relief='pebble', strength=0.4)
    cord = metal('#D8E2F2', 0.24)
    haft(walnut, hide, cord, silver, top=-60, r=6.0, ferrules=(-34, 2), wrap_to=-30)
    for y in (-34, 2):
        torus(9.2, 0.8, goldm, at=(0, 0, z(y)))
    # the pommel: a clear crystal in silver claws
    lathe([(6.6, z(4)), (9.6, z(6.5)), (9.6, z(10)), (6.0, z(12.4))], silver)
    j = crystal(17, 7.4, fresnel('#1C7CEC', '#F0FDFF', emit=0.5, rough=0.04, metal_=0.15, mid='#6CD0FF'), at=(0, 0, z(9)), rot=(180, 0, 0), tip=0.62)
    j.name = 'pommel'
    for i in range(6):
        a = TAU * i / 6 + 0.3
        point((8 * math.cos(a), 8 * math.sin(a), z(10)), (0.2 * math.cos(a), 0.2 * math.sin(a), -1), 6.5, 1.8, silver, sides=6, tip=0.8)
    # his tail comes down the wood in one slow turn and a half
    path = [(9, 8, z(-58)), (11, -5, z(-54)), (2, -11.5, z(-49)), (-10, -5, z(-44)), (-9.5, 7, z(-39)), (3, 11, z(-34)), (11.5, 3, z(-29.5)),
            (9, -8, z(-25)), (-2, -12, z(-20)), (-10.6, -4, z(-15)), (-8, 8, z(-10)), (4, 11, z(-5.5)), (12, 4, z(-1))]
    radii = [6.2, 6.0, 5.8, 5.6, 5.3, 5.1, 4.9, 4.7, 4.5, 4.3, 4.0, 3.8, 3.6]
    n = 72
    pts = spline(path, n)

    def coat(u, a, p):
        out = Vector((p.x, p.y, 0)).length
        k = max(0.0, min(0.999, 0.5 + 0.75 * noise.noise(Vector(p) * 0.12))) * 3
        return mix(mix(ICE[int(k)], ICE[int(k) + 1], k - int(k)), SNOW[1], 0.8 * smooth(9.5, 6.5, out))

    cut(path, radii, scale_, coat, n=n, sides=8)
    rs = interp(radii, n)
    for i in range(3, n - 2, 4):
        p = pts[i]
        d = Vector((p.x, p.y, 0)).normalized()
        t = (pts[i + 1] - pts[i - 1]).normalized()
        point(p + d * rs[i] * 0.7, d + t * 0.6, rs[i] * 1.05, rs[i] * 0.34, spike, tip=0.75)


def frostwyrm_tail():
    """The end of the tail, free to curl: it swings about (11, -2)."""
    silver, goldm, scale_, spike, eye, ink = _frost()
    path = [(9, 4, z(-3)), (14, 1, z(1)), (22, -2, z(7)), (32, -3, z(6)), (36, -3, z(-4)), (31, -3, z(-12)), (24, -3, z(-11))]
    radii = [3.8, 3.7, 3.5, 3.1, 2.7, 2.2, 1.6]
    cut(path, radii, scale_, lambda u, a, p: mix(mix(ICE[0], ICE[2], 0.5 + 0.7 * noise.noise(Vector(p) * 0.15)), SNOW[1], 0.6 * u), n=36, sides=7)
    pts = spline(path, 40)
    mid = Vector((26, 0, z(-3)))
    for i in range(5, 34, 4):
        d = (pts[i] - mid)
        d.y = 0
        point(pts[i] + d.normalized() * 2.2, d.normalized() - (pts[i + 1] - pts[i]).normalized() * -0.5, 5.6 - i * 0.07, 1.4, spike, tip=0.75)
    # it ends in a snowflake of blades
    c = Vector((23.5, -4, z(-10)))
    for i, ang in enumerate((128, 166, 204, 242, 90)):
        d = Vector((math.cos(rad(ang)), -0.1, math.sin(rad(ang))))
        point(c, d, (10, 12.5, 11, 8, 7)[i], 2.2, spike, sides=5, tip=0.7)
    ball(2.6, goldm, at=tuple(c + Vector((0, -1.5, 0))), detail=3)


def frostwyrm_shard():
    silver, goldm, scale_, spike, eye, ink = _frost()
    c = V(0, 0, 0)
    for d, ln, r in (((0.15, 0, 1), 9, 2.9), ((-0.1, 0, -1), 6, 2.9), ((0.95, 0, 0.5), 5, 1.6)):
        point((0, 0, 0), d, ln, r, spike, tip=0.6)


# ====================================================================== LEGENDARY: goldcarousel
CTILT = (13, 0, 0)
STRIPES = 12


def _fair():
    goldm = gold(0.17, '#FFBE3A')
    walnut = L.worked('#4A2410', '#9C5A2A', '#D8924A', edge='#F0B870', grain='x', rough=0.42, coat=0.25, relief='brushed')
    cream = mat('#FFE8C0', rough=0.14, coat=1.0, emit='#FFE0A8', strength=0.06)
    teal = mat('#0E9C96', rough=0.1, coat=1.0, emit='#0A8C88', strength=0.12)
    ruby = fresnel('#C00C34', '#FF98A0', emit=0.4, rough=0.04, metal_=0.2, mid='#F0284C')
    bulb = L.ember_glow('#FFF6C8', '#FFB02E', 1.7)
    return goldm, walnut, cream, teal, ruby, bulb


def goldcarousel_head():
    goldm, walnut, cream, teal, ruby, bulb = _fair()
    with head(rot=CTILT):
        # the mallet that carries it: walnut between two gold faces
        before = scene_objects()
        kw = dict(sides=72)
        side_lathe([(0.1, -36), (13.6, -36), (14.6, -33), (15.6, -14), (15.8, 6), (14.6, 27), (13.6, 30), (0.1, 30)], walnut, **kw)
        side_lathe([(0.1, 48), (11.6, 48), (12.4, 49.4), (15.4, 49.4), (17.4, 47.4), (17.4, 42), (15.6, 40), (15.6, 34), (17.2, 32.5), (17.2, 28), (15, 26.6),
                    (14, 26.6)], goldm, **kw)
        side_lathe([(14, -29), (16.6, -30), (16.6, -34), (15, -35.4), (15, -40), (16.6, -41.6), (16.4, -45), (13, -47.6), (0.1, -48.6)], goldm, **kw)
        side_lathe([(15.75, 34.2), (16.1, 35), (16.1, 39), (15.75, 39.8)], teal, **kw)
        side_lathe([(15.15, -35.8), (15.5, -36.4), (15.5, -38.8), (15.15, -39.6)], teal, **kw)
        jewel(10.6, 10.6, ruby, at=(-47.2, 0, 0), rot=(0, 0, -90), sides=12, height=0.5)
        torus(11.2, 1.0, goldm, at=(-48.4, 0, 0), rot=(0, 90, 0))
        for i in range(12):
            a = TAU * i / 12
            ball(1.35, bulb, at=(-49.4, 13.9 * math.cos(a), 13.9 * math.sin(a)), detail=3)
        # a cartouche of scrolls on the wood
        for s_ in (-1, 1):
            scroll(s_ * 12.4 - 3, -1.0, 5.6, 1.35, goldm, depth=-16.4, radius=1.15, phase=PI if s_ > 0 else 0, hand=s_)
        set_stone(4.6, 5.6, mat('#12B4A8', metal=0.3, rough=0.05, coat=1.0, emit='#0CA09C', strength=0.35), goldm, at=(-3, -16.6, -0.6), sides=10)
        turned(since(before), at=(0, 0, -6), rot=(0, 0, 14))
        cyl(9.4, 10, goldm, at=(0, 0, -24.5), bevel=1.6)
        # the platform on its turned stem
        F = 15.4  # the floor
        lathe([(8, 0), (14, 3), (26, F - 10.4), (37, F - 9.4)], goldm, sides=96)
        lathe([(37, F - 9.6), (41.6, F - 9.2), (42.8, F - 7.8), (41.4, F - 6.6), (41.0, F - 6.2)], goldm, sides=96)
        lathe([(41.0, F - 6.6), (41.0, F - 2)], cream, sides=96)
        lathe([(41.0, F - 2), (42.8, F - 1.4), (43.0, F + 0.2), (41.0, F + 1), (39.4, F + 0.6)], goldm, sides=96)
        # boards of red cherry wood
        for i in range(11):
            y = -36 + i * 7.2
            half_ = math.sqrt(39.4 ** 2 - min(39.3, abs(y) + 3) ** 2)
            board = grain('#7A2E16', '#A8482A' if i % 2 else '#B85A34', '#D8845A', rough=0.6, coat=0.0, bump=0.2)
            board.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.1
            box(half_ * 2, 6.9, 1.2, board, at=(0, y, F), bevel=0.3)
        cyl(39.8, 0.8, mat('#5A2412', rough=0.7), at=(0, 0, F), bevel=0.1)
        for i in range(24):
            a = TAU * i / 24
            x, y = math.cos(a), math.sin(a)
            if y > 0.2:
                continue
            if i % 2:
                ball(1.4, bulb, at=(41.6 * x, 41.6 * y, F - 4.2), detail=3)
            else:
                o = jewel(1.8, 2.3, teal if i % 4 else ruby, sides=8)
                o.location = V(41.3 * x, 41.3 * y, F - 4.2)
                o.rotation_euler = (0, 0, a + PI / 2)


def goldcarousel_drum():
    """The still middle of it: mirrors and painted panels between floor and roof."""
    goldm, walnut, cream, teal, ruby, bulb = _fair()
    mirror = mat('#DCEBF4', metal=1.0, rough=0.08)
    with head(rot=CTILT):
        lathe([(14.5, 15.6), (14.5, 18), (11.8, 19.6)], goldm, sides=48)
        cyl(11.0, 38, cream, at=(0, 0, 35), sides=8, smooth=False, bevel=0.4)
        lathe([(11.8, 47.5), (15, 50), (15, 53)], goldm, sides=48)
        for i in range(8):
            a = TAU * (i + 0.5) / 8
            if math.sin(a) > 0.1:
                continue
            tilt_ = math.degrees(a) + 90
            r = 10.4
            box(5.4, 1.4, 18, teal if i % 2 else mirror, at=(r * math.cos(a), r * math.sin(a), 32), rot=(0, 0, tilt_), bevel=0.6)
            q = Vector((math.cos(a), math.sin(a), 0))
            t = Vector((-math.sin(a), math.cos(a), 0))
            c = q * 11.2 + Vector((0, 0, 32))
            tube([tuple(c + t * x + Vector((0, 0, h))) for x, h in ((-3.2, -9.6), (3.2, -9.6), (3.2, 8.6), (0, 11.4), (-3.2, 8.6))], 0.65, goldm,
                 closed=True, smooth=False)
            if i % 2:
                ball(1.6, goldm, at=tuple(c + q * 0.4), scale=(1, 1, 1.5), detail=3)
        for i in range(8):
            a = TAU * i / 8
            cyl(0.95, 32, goldm, at=(11.8 * math.cos(a), 11.8 * math.sin(a), 34), bevel=0.2)


def _roof(phase):
    goldm, walnut, cream, teal, ruby, bulb = _fair()
    cloth = vcol(rough=0.16, coat=1.0, emit=0.06)
    A, A2, B, B2 = lin('#0C9A94'), lin('#05646E'), lin('#FFE4B8'), lin('#E0A45C')
    turn = TAU / (STRIPES / 2) * phase / 4

    def stripe(v, dark):
        k = ((v - turn / TAU) * STRIPES) % 2
        edge = abs((k % 1) - 0.5) * 2
        if edge > 0.93:
            return lin('#F0A820')
        return mix(A, A2, dark) if k < 1 else mix(B, B2, dark)

    prof = spline([(45.5, 0, 52), (36, 0, 54.6), (23, 0, 59.6), (12, 0, 66), (6.0, 0, 71)], 30)
    with head(rot=CTILT):
        def tent(u, v):
            q = prof[int(round(u * 29))]
            a = v * TAU
            puff = 1 + 0.02 * math.sin(((v - turn / TAU) * STRIPES % 1) * PI)   # each gore swells a little
            return (q.x * puff * math.cos(a), q.x * puff * math.sin(a), q.z), stripe(v, 0.75 * smooth(0.55, 1, u))

        surface(30, 960, tent, cloth, caps=False)

        def valance(u, v):
            a = v * TAU
            k = ((v - turn / TAU) * STRIPES) % 1
            low = 51.4 - u * (3.2 + 4.2 * math.sin(k * PI) ** 0.6)
            r = 45.6 + 0.8 * u
            col = stripe(v + 1 / STRIPES, 0.12 * u)
            return (r * math.cos(a), r * math.sin(a), low), lin('#FFC23A') if u > 0.84 else col

        surface(20, 960, valance, cloth, caps=False)
        torus(45.8, 1.4, goldm, at=(0, 0, 52))
        for i in range(24):
            a = TAU * i / 24
            if math.sin(a) < 0.25:
                ball(1.5, bulb, at=(47.1 * math.cos(a), 47.1 * math.sin(a), 52.2), detail=3)
        # crown and finial
        lathe([(6.6, 69.8), (7.8, 70.8), (6.8, 72.4), (3.8, 73.0), (2.6, 74)], goldm, sides=48)
        ball(3.7, ruby, at=(0, 0, 76.4), detail=5)
        torus(3.8, 0.7, goldm, at=(0, 0, 76.4))
        lathe([(1.8, 79.4), (2.2, 80), (0.1, 82.6)], goldm, sides=32)


def goldcarousel_roof0():
    _roof(0)


def goldcarousel_roof1():
    _roof(1)


def goldcarousel_roof2():
    _roof(2)


def goldcarousel_roof3():
    _roof(3)


def goldcarousel_pole():
    goldm, *_ = _fair()
    with head(rot=CTILT, at=(0, 0, -HZ)):
        cyl(0.95, 37, goldm, at=(0, 0, 0), bevel=0.2)
        tube(helix(-18, 18, 1.0, 7, n=70), 0.36, mat('#FFF4D8', rough=0.2, coat=1.0))


def _mount(kind):
    """An animal of the ride, two and a half times life so its face can be read. It runs to the left."""
    goldm, walnut, cream, teal, ruby, bulb = _fair()
    coat = gold(0.24, '#FFB92E', 'brushed', 0.05)
    pale = gold(0.2, '#FFE08A')
    dark = metal('#B06A10', 0.3)
    ink = mat('#3A1608', rough=0.15, coat=1.0)
    before = scene_objects()

    def limb(pts, radii, m=coat, n=20):
        return loft(pts, radii, radii, m, n=n, sides=18)

    if kind == 'horse':
        limb([(17, 0, 1), (8, 0, 1.5), (-4, 0, 0.6), (-14, 0, 3)], [7.2, 9.0, 8.2, 7.6])
        limb([(-13, 0, 4), (-19, 0, 13), (-19.6, 0, 23)], [7.4, 5.6, 4.4])
        limb([(-17.4, 0, 25.4), (-23, 0, 23.4), (-29, 0, 18), (-32.4, 0, 14.6)], [4.6, 5.0, 3.6, 3.0])
        for y in (-3.8, 3.8):
            up = y < 0
            limb([(-13, y, -1), (-23, y, -5 if up else -2), (-22 if up else -31, y, -13 if up else -8), (-25 if up else -36, y, -17 if up else -13)], [4.6, 3.4, 2.3, 2.3])
            limb([(16, y, -1), (21, y, -8), (26 if up else 30, y, -12 if up else -8), (30 if up else 36, y, -18 if up else -12)], [5.4, 3.8, 2.4, 2.4])
            for q in ((-25 if up else -36, -18 if up else -14), (30.4 if up else 36.6, -19 if up else -13)):
                ball(3.0, dark, at=(q[0], y, q[1]), scale=(1.1, 1, 0.8), detail=3)
            limb([(-17, y * 0.5, 28), (-17.4, y * 0.75, 32), (-18.6, y * 0.7, 35)], [1.8, 1.7, 0.4])
        for i in range(6):
            k = i / 5
            x, h = -15.6 + 5 * k, 29.5 - 19 * k
            limb([(x, -1, h), (x + 6, -2.4, h + 1.6), (x + 9.6, -2, h - 3.6), (x + 13, -2, h - 3.0)], [2.6, 3.0, 2.0, 0.4], cream)
        for y, d in ((-2, 0), (1, 3)):
            limb([(20, y, 4), (28, y, 8 - d), (32, y, -1 - d), (38, y, -3 - d)], [3.0, 3.6, 2.8, 0.5], cream)
        eye = (-24.2, -4.6, 23.6)
        tube([(-29.4, -3.6, 21.4), (-27.6, -4.4, 16), (-24, -4.6, 15.6)], 0.8, ruby, res=4)
    elif kind == 'hare':
        limb([(17, 0, 0), (9, 0, 3), (-3, 0, 2.6), (-14, 0, 6)], [7.4, 10.4, 9.0, 6.6])
        ball(8.0, coat, at=(-20, 0, 12), scale=(1.12, 0.88, 0.94))
        ball(4.4, pale, at=(-26.4, 0, 9.4), scale=(1.0, 1.0, 0.8))
        ball(1.6, ruby, at=(-30.4, 0, 11), detail=3)
        for y in (-3, 3):
            limb([(-17, y, 18), (-11, y * 1.5, 27), (-5, y * 1.8, 33), (1, y * 1.7, 34)], [2.8, 3.6, 3.2, 0.5])
            if y < 0:
                limb([(-14.6, y - 2.4, 21), (-10, y * 1.5 - 2.9, 27), (-5, y * 1.8 - 2.6, 31.4)], [0.8, 1.7, 0.4], mat('#FF8A98', rough=0.3, coat=0.8))
            limb([(-12, y * 1.4, 0), (-20, y * 1.4, -6), (-29, y * 1.4, -9 if y < 0 else -5)], [4.2, 2.8, 2.4])
            limb([(13, y * 2, 0), (10, y * 2.2, -9), (21, y * 2.2, -14), (31, y * 2, -17 if y < 0 else -13)], [7.4, 5.4, 3.0, 2.4])
        ball(5.0, cream, at=(24.4, 0, 4), detail=4)
        eye = (-22.6, -6.4, 14.4)
    else:  # swan
        limb([(26, 0, 7), (15, 0, 0), (0, 0, -3), (-13, 0, 0), (-19, 0, 6)], [2.0, 9.4, 11.6, 9.8, 4.6])
        limb([(-14, 0, 2), (-22, 0, 10), (-17.6, 0, 20), (-14.4, 0, 28), (-19, 0, 34), (-24.4, 0, 32)], [6.4, 4.8, 3.6, 3.4, 4.0, 3.2], n=40)
        limb([(-25, 0, 32), (-30, 0, 29.4), (-34, 0, 27.4)], [2.6, 2.2, 0.7], ruby)
        for s_ in (1, -1):
            for i in range(6):
                k = i / 5
                y = s_ * (9.4 + 1.2 * k)
                limb([(-9 + 3 * k, y, 1 - 5 * k), (4 + 3 * k, y + s_ * 2, 6 - 8 * k), (17 + 3 * k, y - s_, 14 - 11 * k)], [3.0, 3.8, 0.6], pale if i % 2 else coat)
        for k in (-1, 0, 1):
            limb([(18, 3 * k, 5), (24, 4 * k, 9), (28, 5 * k, 14)], [3, 3, 0.5], cream)
        eye = (-21.6, -3.4, 34.6)
    ball(1.35, ink, at=eye, detail=3)
    ball(0.55, glow('#FFFFFF', 3), at=(eye[0] - 0.5, eye[1] - 1.1, eye[2] + 0.6), detail=2)
    # saddle cloth of enamel with a gold hem and one stone
    if kind != 'swan':
        cloth = teal if kind == 'horse' else ruby
        r, cz = (9.4, 1.2) if kind == 'horse' else (10.7, 3)
        x0 = 3
        lathe([(r, -6), (r + 0.5, 0), (r, 6)], cloth, at=(x0, 0, cz), rot=(0, 90, 0), sides=48)
        for h in (-6, 6):
            torus(r + 0.1, 0.9, pale, at=(x0 + h, 0, cz), rot=(0, 90, 0))
        loft([(x0 + 7, 0, cz + r + 2.6), (x0 + 1, 0, cz + r + 0.6), (x0 - 6, 0, cz + r + 2.6)], [3, 5, 2], [1.6, 1.8, 1.2], cream, n=16, sides=16, normal=(0, 0, 1))
        jewel(2.6, 2.6, mat('#FFE27A', rough=0.05, metal=0.4, coat=1.0, emit='#FFC040', strength=0.5), at=(x0, -r - 0.4, cz), sides=8)
        tube([(-10.5, -7, 8), (-12.6, -7.6, 1), (-13.4, -5, -4)], 1.0, cloth, res=4)
    else:
        lathe([(7.4, 5), (8.4, 8), (6.6, 10)], teal, at=(1, 0, 0), sides=40)
        ball(6.6, ruby, at=(1, 0, 10), scale=(1, 1, 0.4), detail=4)
        o = set_stone(2.6, 3.2, ruby, goldm, at=(-18, -5.4, 6), rot=(0, 0, -36), sides=8)
    turned(since(before), rot=(6, 0, 12))


def goldcarousel_horse():
    _mount('horse')


def goldcarousel_hare():
    _mount('hare')


def goldcarousel_swan():
    _mount('swan')


def goldcarousel_haft():
    goldm, walnut, cream, teal, ruby, bulb = _fair()
    cloth = vcol(rough=0.14, coat=1.0, emit=0.05)
    A, B, G = lin('#0C9A94'), lin('#FFF0D2'), lin('#E8A020')

    def twist(u, v):
        y = -62 + 66 * u
        k = (v * 2 + y / 17) % 1
        groove = abs(k * 2 % 1 - 0.5) * 2
        r = 6.9 - 0.9 * smooth(0.7, 1, groove)
        a = v * TAU
        return (r * math.cos(a), r * math.sin(a), z(y)), G if groove > 0.86 else (A if k < 0.5 else B)

    surface(260, 96, twist, cloth)
    for y in (-54, -27, 2):
        lathe([(7, z(y) - 4), (9.4, z(y) - 3), (8.4, z(y) - 1), (8.4, z(y) + 1), (9.4, z(y) + 3), (7, z(y) + 4)], goldm, sides=56)
    lathe([(6.8, z(5)), (9.8, z(8)), (10.6, z(12)), (8.4, z(16.4)), (4.2, z(18.6)), (3.4, z(20.4)), (0.1, z(22))], goldm, sides=56)
    for i in range(8):
        a = TAU * i / 8 + 0.2
        ball(1.5, bulb, at=(10.2 * math.cos(a), 10.2 * math.sin(a), z(11.8)), detail=3)
    ball(3.0, ruby, at=(0, 0, z(23)), detail=4)


def ride(turn, r=29.5, n=6, lean=math.sin(rad(CTILT[0]))):
    """Where the six animals stand: (kind, x, y, near) in design units; the game does the same sum."""
    out = []
    for i in range(n):
        a = turn + TAU * i / n
        x, near = r * math.sin(a), math.cos(a)
        out.append((('horse', 'swan', 'hare')[i % 3], x, near))
    return sorted(out, key=lambda q: q[2])


def _ridden(turn=0.38):
    rows = []
    c, s_ = math.cos(rad(CTILT[0])), math.sin(rad(CTILT[0]))
    for i, (kind, x, near) in enumerate(ride(turn)):
        # the pole's middle, 33.6 above the head's centre line, tipped with the head
        y = -80 - 33.6 * c + 29.5 * near * s_
        k = 0.5 * (0.93 + 0.07 * near)
        # seen from the side it is long, seen from the front it is narrow
        wide = max(0.34, abs(near) ** 0.6)
        mount = [P('pole', at=(x, y)), P(kind if near > 0 else kind + '2', at=(x, y + 5 + (2.2 if i % 2 else -1.6)), k=k, kx=k * wide if near > 0 else -k * wide)]
        rows += mount
        if i == 2:
            rows.append(P('drum'))
    return rows


# ====================================================================== LEGENDARY: emberbull
BTILT = (8, 0, 12)
BIG = 1.16


def cracked(dark, main, light, hot, core, width=0.05, scale=1.25, rough=0.36, strength=5.0, seed=0.0, metal_=0.75):
    """Forged iron plates with the fire showing in the seams between them."""
    m = mat(main, metal=metal_, rough=rough, coat=0.25)
    nodes, links, p = _nodes(m)
    co = L._coords(nodes, links, (1, 1, 1))
    warp = nodes.new('ShaderNodeTexNoise')
    warp.inputs['Scale'].default_value = 2.2
    add = nodes.new('ShaderNodeVectorMath')
    add.operation = 'MULTIPLY_ADD'
    add.inputs[1].default_value = (0.28,) * 3
    links.new(co, warp.inputs['Vector'])
    links.new(warp.outputs['Color'], add.inputs[0])
    off = nodes.new('ShaderNodeVectorMath')
    off.inputs[1].default_value = (seed, seed * 0.7, seed * 1.3)
    links.new(co, off.inputs[0])
    links.new(off.outputs[0], add.inputs[2])
    vor = nodes.new('ShaderNodeTexVoronoi')
    vor.feature = 'DISTANCE_TO_EDGE'
    vor.inputs['Scale'].default_value = scale
    links.new(add.outputs[0], vor.inputs['Vector'])
    tex = nodes.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = 5.0
    tex.inputs['Detail'].default_value = 5.0
    links.new(co, tex.inputs['Vector'])
    base = _ramp_node(nodes, [(0.34, dark), (0.5, main), (0.68, light)])
    links.new(tex.outputs['Fac'], base.inputs['Fac'])
    fire = _ramp_node(nodes, [(0.0, core), (width * 0.55, hot), (width * 1.15, '#3A0A02'), (width * 1.9, '#000000')])
    links.new(vor.outputs['Distance'], fire.inputs['Fac'])
    links.new(base.outputs['Color'], p.inputs['Base Color'])
    links.new(fire.outputs['Color'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = strength
    lift = _ramp_node(nodes, [(0.0, '#000000'), (width * 2.6, '#FFFFFF')])
    links.new(vor.outputs['Distance'], lift.inputs['Fac'])
    b = nodes.new('ShaderNodeBump')
    b.inputs['Strength'].default_value = 0.8
    b.inputs['Distance'].default_value = 0.05
    links.new(lift.outputs['Color'], b.inputs['Height'])
    links.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def _bull():
    iron = cracked('#171313', '#352B2A', '#5E4C48', '#FF4A08', '#FFB038', seed=1.7, width=0.042, strength=4.2)
    plain = L.worked('#241C1C', '#463836', '#705A54', edge='#E8B090', metal=0.8, rough=0.34, coat=0.3, relief='hammered', strength=0.14)
    muzzle = L.worked('#3E2E2A', '#66504A', '#907468', edge='#E8C0A8', metal=0.55, rough=0.36, coat=0.4, strength=0.05, dirt=0.4)
    goldm = gold(0.17, '#FFBE3A')
    ember = fresnel('#D81E04', '#FFC050', emit=0.55, rough=0.05, metal_=0.15, mid='#FF5A0C')
    hot = L.ember_glow('#FFF0A0', '#FF8A10', 2.6)
    return iron, plain, muzzle, goldm, ember, hot


BULL_AT, BULL_ROT = (-7, -8, 6), (24, 0, -50)


@contextlib.contextmanager
def _bull_frame():
    before = scene_objects()
    yield
    g = group(since(before), at=(2, 0, HZ + 2), rot=BTILT)
    g.scale = (BIG,) * 3


@contextlib.contextmanager
def _bull_head():
    """Modelled looking at the viewer; then he lowers his brow and turns to the rock."""
    with _bull_frame():
        before = scene_objects()
        yield
        turned(since(before), at=BULL_AT, rot=BULL_ROT)


def emberbull_head():
    iron, plain, muzzle, goldm, ember, hot = _bull()
    ink = mat('#200C08', rough=0.15, coat=1.0)
    with _bull_frame():
        # the neck is the hammer's barrel: fire behind iron plates, brass hoops, a brass butt
        side_lathe([(0.1, -40), (15, -40), (19, -37), (20.6, -26), (22.2, -10), (22.6, 4), (20, 12), (0.1, 14)], iron, sides=96)
        for h, r_ in ((-14, 21.9), (-35.4, 19.6)):
            side_lathe([(r_ - 1.4, h - 3.8), (r_ + 1.2, h - 3.2), (r_ + 1.6, h), (r_ + 1.2, h + 3.2), (r_ - 1.4, h + 3.8)], goldm, sides=96)
            for i in range(14):
                a = TAU * i / 14
                if math.cos(a) < 0.35:
                    ball(1.35, plain, at=(-h, (r_ + 1.7) * math.cos(a), (r_ + 1.7) * math.sin(a)), detail=3)
        side_lathe([(17, -40), (18.4, -41.6), (17.6, -45), (13, -46.4), (12, -45), (12, -43)], goldm, sides=72)
        ball(11.8, ember, at=(43.6, 0, 0), scale=(0.35, 1, 1), detail=4)
        # two chimneys: he runs hot
        for x, h in ((17, 15.5), (30, 12.5)):
            lathe([(4.6, 17), (4.6, 17 + h), (6.4, 18 + h), (6.4, 21 + h), (4.2, 21.6 + h), (3.6, 19 + h)], goldm, at=(x, 3, 0), sides=40)
            torus(4.8, 0.9, plain, at=(x, 3, 22))
            ball(3.6, hot, at=(x, 3, 18.4 + h), scale=(1, 1, 0.3), detail=3)
        cyl(9.8, 12, goldm, at=(0, 0, -25), bevel=1.8)
        torus(10.2, 1.3, plain, at=(0, 0, -21))
    with _bull_head():
        # skull and jaw
        loft([(0, 20, 0), (0, 10, 2), (0, -2, 3), (0, -14, 0), (0, -25, -6), (0, -34, -10)], [15, 19, 20, 16.4, 12.4, 11.6], [14, 17.5, 18, 15, 11.4, 9.6],
             iron, n=70, sides=60, normal=(0, 0, 1))
        loft([(0, 4, -13), (0, -12, -15.4), (0, -26, -17), (0, -33, -17.6)], [12, 11, 9.4, 7], [5, 5, 4.4, 3.2], plain, n=36, sides=36, normal=(0, 0, 1))
        ball(12.6, muzzle, at=(0, -34, -10.4), scale=(1.14, 0.72, 0.84), rot=(14, 0, 0), detail=6)
        tube([(-11.6, -35.5, -15), (-6, -41.6, -16.4), (0, -43.2, -16.0), (6, -41.6, -16.4), (11.6, -35.5, -15)], 0.8, ink, radii=[0.4, 1, 1, 1, 0.4])
        # the plate he strikes with
        before = scene_objects()
        outline = [(0, 15.5), (9.5, 10.5), (12.4, 0), (7.4, -11.5), (0, -17), (-7.4, -11.5), (-12.4, 0), (-9.5, 10.5)]
        plate(outline, 5, goldm, bevel=1.6, taper=0.86)
        plate([(x * 0.72, h * 0.72) for x, h in outline], 3, plain, at=(0, -1.6, 0), bevel=0.8, taper=0.94)
        set_stone(5.4, 7.4, ember, goldm, at=(0, -3.6, 0), sides=10)
        for x, h in ((0, 12.6), (9.0, 6.4), (-9.0, 6.4), (7.0, -8.0), (-7.0, -8.0), (0, -13.6)):
            ball(1.3, goldm, at=(x, -3.0, h), detail=3)
        turned(since(before), at=(0, -14.4, 14.4), rot=(-57, 0, 0))
        for s_ in (-1, 1):
            # nostrils with the furnace behind them
            ball(3.4, ink, at=(s_ * 6.0, -42.4, -8.6), scale=(1.1, 0.4, 0.8), rot=(0, s_ * 24, s_ * 24), detail=4)
            ball(2.3, hot, at=(s_ * 6.1, -43.2, -8.4), scale=(1.1, 0.4, 0.75), rot=(0, s_ * 24, s_ * 24), detail=4)
            torus(3.7, 1.0, muzzle, at=(s_ * 6.0, -42.6, -8.6), rot=(78, 0, s_ * 24), scale=(1.1, 0.85, 1))
            # eyes under a heavy brow
            ball(4.6, ink, at=(s_ * 14.6, -13.5, 3.0), scale=(0.7, 1.15, 0.9), rot=(0, 0, s_ * 18), detail=4)
            ball(4.7, hot, at=(s_ * 15.4, -14.4, 2.4), scale=(0.7, 1.1, 0.88), rot=(0, 0, s_ * 18), detail=5)
            ball(1.7, ink, at=(s_ * 18.5, -16.0, 2.4), scale=(0.4, 0.62, 1.5), rot=(0, 0, s_ * 18), detail=4)
            loft([(s_ * 8.6, -22.4, 4.4), (s_ * 14.6, -18.4, 7.4), (s_ * 18.4, -9, 9.8), (s_ * 18.6, 1, 11.4)], [2.2, 3.6, 3.8, 1.4], [2.0, 3.0, 3.0, 1.2], plain, n=30, sides=24)
            loft([(s_ * 13.6, -20, -3.0), (s_ * 17.4, -13, -4.0), (s_ * 18.8, -4, -2.6)], [1.0, 2.0, 1.0], [1.0, 1.6, 1.0], plain, n=20, sides=16)
            # short, thick horns, hot at the points
            horn = [(s_ * 14, 4, 12), (s_ * 25, 4, 16), (s_ * 34, 0, 23), (s_ * 36.5, -6, 34), (s_ * 33.5, -10, 42)]
            ivory = vcol(rough=0.2, coat=1.0, emit=0.2)
            loft(horn, [8.2, 7.6, 6.2, 4.0, 0.7], [8.2, 7.6, 6.2, 4.0, 0.7], ivory, n=60, sides=32,
                 colors=['#C89A66', '#F2D8A8', '#FFF0D0', '#FFD890', '#FF8A20', '#FF4A08'], cross=lambda u, a: (1 + 0.03 * math.sin(u * 60) * (1 - u),) * 2)
            q = spline(horn, 60)
            for i, rr in ((5, 8.6), (13, 8.3)):
                o = torus(rr, 1.7, goldm)
                o.location = q[i] * U
                o.rotation_mode = 'QUATERNION'
                o.rotation_quaternion = (q[i + 1] - q[i - 1]).to_track_quat('Z', 'Y')


def emberbull_mane():
    """Tongues of fire down the back of his neck, drawn behind the head."""
    flame = vcol(rough=0.4, coat=0.5, emit=0.42)
    with _bull_frame():
        for x, h, ln, w, lean in ((-14, 24, 30, 6.4, 5), (-5, 24, 36, 7.4, 9), (5, 22, 33, 7.2, 12), (14, 20, 36, 7.6, 15), (23, 17, 29, 7.0, 16),
                                  (32, 14, 25, 6.2, 17), (39, 9, 18, 5.2, 16)):
            for k, cols, dy in ((1.0, ['#A80C02', '#D82404', '#F85008', '#FF9018'], 9), (0.62, ['#F04A06', '#FF7A0C', '#FFA81E', '#FFD850'], 3)):
                loft([(x, dy, h - 10), (x - 2.4, dy, h + ln * 0.28 * k), (x + lean * 0.35, dy, h + ln * 0.62 * k), (x + lean, dy, h + ln * k)],
                     [w * k, w * 1.08 * k, w * 0.6 * k, 0.2], [3.4 * k, 3.6 * k, 2.2 * k, 0.2], flame, n=40, sides=22, colors=cols)


def emberbull_ear():
    iron, plain, muzzle, goldm, ember, hot = _bull()
    with _bull_head():
        loft([(18, 5, 5), (26, 5, 3), (34, 3, -2), (39, 1, -8)], [3.4, 6.6, 5.6, 0.6], [2.6, 2.8, 2.0, 0.4], plain, n=40, sides=26, normal=(0.1, -1, 0.35))
        loft([(22, 2.6, 4), (28, 2.2, 1.4), (33.5, 1.0, -2.6), (36.4, 0.4, -6)], [1.4, 3.8, 3.0, 0.4], [0.8, 1.1, 0.9, 0.3], mat('#C85A3C', rough=0.5, emit='#A02A10', strength=0.2),
             n=30, sides=20, normal=(0.1, -1, 0.35))
        torus(2.4, 0.8, goldm, at=(35.5, 0, -9.6), rot=(70, 0, 30))


def emberbull_ring():
    """The gold ring: an open hoop whose ends sit in his nostrils."""
    goldm = gold(0.14, '#FFC63A')
    with _bull_head():
        pts = [(9.6 * math.sin(rad(a)), -44.6 - 3.4 * (1 - math.cos(rad(a))) * 0.5, -17.6 + 9.6 * math.cos(rad(a))) for a in range(28, 334, 12)]
        tube(pts, 1.9, goldm)
        for e in (pts[0], pts[-1]):
            ball(2.5, goldm, at=e, detail=3)


def emberbull_haft():
    iron, plain, muzzle, goldm, ember, hot = _bull()
    walnut = L.worked('#3A1A0C', '#7A3E1C', '#B8703A', grain='z', rough=0.38, coat=0.5, relief='brushed')
    hide = L.worked('#5A0E08', '#A02A14', '#D8583A', rough=0.6, coat=0.25, relief='pebble', strength=0.4)
    haft(walnut, hide, gold(0.22, '#FFC040'), goldm, top=-60, r=6.4, ferrules=(-34, 1), wrap_to=-30)
    # it ends in a cloven hoof
    lathe([(6.6, z(3.5)), (7.4, z(6)), (7.2, z(9))], plain, sides=48)
    for s_ in (-1, 1):
        loft([(s_ * 4.0, 0, z(7)), (s_ * 5.2, -0.6, z(13)), (s_ * 6.2, -1.4, z(20)), (s_ * 6.4, -1.6, z(21.4))], [4.4, 5.0, 5.9, 5.2], [6.4, 7.6, 9.0, 8.0], iron, n=30, sides=28)
    tube([(0, -7.8, z(9)), (0, -9.4, z(15)), (0, -10.4, z(21))], 0.8, hot, radii=[0.6, 1, 0.8])
    torus(7.4, 1.6, goldm, at=(0, 0, z(6.6)))


def emberbull_coal():
    iron, *_ = _bull()
    rock(7.0, 6, 6.0, cracked('#171313', '#352B2A', '#5E4C48', '#FF4A08', '#FFB038', width=0.09, scale=2.4), amp=0.3, freq=1.3, detail=3, smooth=False)


# ====================================================================== RARE: terrarium
GTILT = (10, 0, 17)
GLASS_R = 26.0
ROOMY = 1.14


@contextlib.contextmanager
def roomy():
    before = scene_objects()
    yield
    g = group(since(before), at=(0, 0, HZ + 2), rot=GTILT)
    g.scale = (ROOMY,) * 3


def _jungle():
    brass = L.worked('#8A5410', '#F0B038', '#FFE28A', edge='#FFF2C0', metal=1.0, rough=0.24, coat=0.3)
    cork = noisy(mat('#C88A50', rough=0.75), [(0.36, '#8A5428'), (0.5, '#C4844A'), (0.66, '#E8B47C')], scale=5.5, detail=6, bump=0.5)
    leaf = vcol(rough=0.3, coat=0.7, emit=0.14)
    moss = noisy(mat('#4E9A24', rough=0.85), [(0.34, '#2A6A18'), (0.5, '#58A82A'), (0.66, '#A4DC48')], scale=6, detail=6, bump=1.0)
    return brass, cork, leaf, moss


def frond(root, tip, lift, size, pairs, material, cols, bend=(0, 0, 0), stem='#3C7A1C'):
    """A fern frond: a bowed rib with leaflets in pairs, longest a third of the way up."""
    root, tip = Vector(root), Vector(tip)
    mid = (root + tip) * 0.5 + Vector((0, 0, lift)) + Vector(bend)
    n = pairs + 4
    q = spline([tuple(root), tuple(root.lerp(mid, 0.55) + Vector((0, 0, lift * 0.35))), tuple(mid), tuple(tip)], n)
    tube([tuple(p) for p in q], 0.55, mat(stem, rough=0.4), radii=[1.2 - 0.9 * i / n for i in range(n)], res=3)
    view = Vector((0, -1, 0.25)).normalized()
    for i in range(2, n - 1):
        t = (q[i + 1] - q[i - 1]).normalized()
        k = (i - 1) / (n - 2)
        ln = size * math.sin(PI * min(1, k * 0.86 + 0.14)) ** 0.8 + 0.6
        side = t.cross(view).normalized()
        for s_ in (-1, 1):
            d = (side * s_ + t * 0.5 + Vector((0, -0.12, -0.12))).normalized()
            loft([tuple(q[i]), tuple(q[i] + d * ln * 0.5 + Vector((0, 0, 0.3))), tuple(q[i] + d * ln)], [0.5, ln * 0.2 + 0.4, 0.15], [0.2, 0.42, 0.1], material,
                 n=9, sides=8, normal=tuple(view), colors=cols)


FERN = ['#0E5A1E', '#2C9A2C', '#8CDC3C']


def terrarium_head():
    brass, cork, leaf, moss = _jungle()
    with roomy():
        kw = dict(sides=88)
        R_ = GLASS_R
        # cork end, worn round, in a brass mouth
        side_lathe([(0.1, 49.4), (15.4, 49.4), (18.4, 47.6), (19.4, 44), (19.0, 33), (17, 32)], cork, **kw)
        side_lathe([(18.6, 30), (22.6, 30.6), (23.4, 33), (22.4, 35.4), (19.0, 36)], brass, **kw)
        side_lathe([(R_ + 0.4, 24.6), (R_ + 1.8, 25.6), (R_ + 1.6, 28.6), (22, 32)], brass, **kw)
        # brass back with a carrying loop
        side_lathe([(R_ + 0.4, -26), (R_ + 1.9, -27), (R_ + 1.6, -30), (21, -34.6), (12, -37.4), (6, -38.6), (0.1, -38.8)], brass, **kw)
        torus(6.4, 1.6, brass, at=(43.4, 0, 0), rot=(90, 0, 0))
        ball(3.2, brass, at=(38.6, 0, 0), detail=4)
        for i in range(12):
            a = TAU * i / 12
            if math.cos(a) < 0.3:
                for x in (-27, 28.4):
                    ball(1.25, brass, at=(x, (R_ + 1.9) * math.cos(a), (R_ + 1.9) * math.sin(a)), detail=3)
        # the far wall of the glass: dim green light
        back = vcol(rough=0.5, coat=0.4, emit=0.22)

        def wall(u, v):
            a = v * PI                                      # the half behind
            zz = R_ * 0.97 * math.cos(a)
            col = mix(lin('#0A3A30'), lin('#5CB890'), smooth(-0.6, 1.0, math.cos(a)) * 0.8)
            return (-26 + 53 * u, R_ * 0.97 * math.sin(a) * 0.9, zz), col

        surface(20, 50, wall, back, wrap=False, caps=False)
        # soil against the glass: gravel, charcoal, earth
        strata = vcol(rough=0.8, coat=0.1, bump=0.5, bump_scale=9)
        top = -9.0

        def bed(u, v):
            x = -26 + 53 * u
            h = -R_ * 0.96 + (top + R_ * 0.96) * v
            y = -math.sqrt(max(0.0, (R_ * 0.965) ** 2 - h * h))
            w = 0.7 * math.sin(x * 0.33) + 0.9 * noise.noise(Vector((x * 0.2, 1, 2)))
            j = noise.noise(Vector((x * 0.8, h * 0.9, 5)))
            if h + w < -20.5:
                c = mix(lin('#D8CDB8'), lin('#8C9AA0'), 0.5 + 0.9 * j)
            elif h + w < -18:
                c = mix(lin('#4A4440'), lin('#6A5C50'), 0.5 + j)
            elif h + w < -11.6:
                c = mix(lin('#5A2E14'), lin('#94562A'), 0.5 + j)
            else:
                c = mix(lin('#3C8A20'), lin('#8CCC3C'), 0.5 + j)
            return (x, y, h), c

        surface(150, 40, bed, strata, wrap=False, caps=False)

        def ground(u, v):
            x = -26 + 53 * u
            y = -24.6 + 46 * v
            return (x, y, top + 2.2 * noise.noise(Vector((x * 0.11, y * 0.11, 0))) + 1.2 * noise.noise(Vector((x * 0.4, y * 0.4, 3))) + 2.6 * v), None

        surface(70, 40, ground, moss, wrap=False, caps=False)
        for x, y, r in ((-19, -16, 4.6), (-13, -10, 3.4), (22, -14, 5.0), (17, -19, 3.0), (6, 6, 6)):
            rock(r, r, r * 0.7, moss, at=(x, y, top + 0.6), amp=0.25, freq=2.4, seed=x, detail=4)
        # a cluster of green quartz: this is a geode miner's garden
        gem_ = fresnel('#0C9A5A', '#D8FFE0', emit=0.4, rough=0.05, metal_=0.15, mid='#38DC8C')
        for x, y, ln, r, d in ((18, -6, 19, 3.6, (0.15, 0, 1)), (13.4, -8, 12, 2.7, (-0.35, 0, 1)), (22, -8.5, 11.5, 2.6, (0.4, 0, 1)), (16.6, -11, 7, 2.0, (0.05, -0.3, 1))):
            point((x, y, top), d, ln, r, gem_, sides=6, tip=0.4)
        # two toadstools
        red = mat('#E8301C', rough=0.15, coat=1.0, emit='#C02010', strength=0.12)
        stalk = mat('#FFF0D4', rough=0.4, coat=0.4)
        for x, y, h, r in ((-21.5, -11, 9.5, 5.4), (-16.4, -16, 6, 3.6)):
            tube([(x + 0.8, y, top - 1), (x, y, top + h * 0.5), (x + 0.3, y, top + h)], r * 0.27, stalk)
            shell(r, (-0.05, -0.1, 1), rad(82), red, at=(x + 0.3, y, top + h - r * 0.3), scale=(1, 1, 0.86))
            shell(r * 0.96, (0, 0, -1), rad(84), stalk, at=(x + 0.3, y, top + h - r * 0.05), scale=(1, 1, 0.2))
            for a, t in ((-1.7, 0.75), (-0.7, 0.95), (-2.6, 0.95), (-1.2, 0.25), (-1.4, 1.2)):
                d = Vector((math.cos(a) * math.sin(t), math.sin(a) * math.sin(t), math.cos(t) * 0.86))
                ball(r * 0.17, stalk, at=(x + 0.3 + d.x * r, y + d.y * r, top + h - r * 0.3 + d.z * r), detail=2)
        # small ferns that stand still, at the back
        for tip, lift in (((-24, 6, 10), 7), ((-15, 8, 16), 5), ((-6, 6, 9), 8), ((-20, 2, 2), 7)):
            frond((-13, 6, top), tip, lift, 6.0, 9, leaf, ['#0A4A26', '#1C7A34', '#58B844'])
        for tip, lift in (((25, 6, 10), 6), ((14, 8, 18), 3)):
            frond((20, 6, top), tip, lift, 5.6, 9, leaf, ['#0A4A26', '#1C7A34', '#58B844'])
        # the collar
        cyl(9.8, 11, brass, at=(0, 0, -29.5), bevel=1.8)
        torus(10.2, 1.4, brass, at=(0, 0, -26))
        plate([(-15, -25.8), (15, -25.8), (11, -30), (-11, -30)], 16, brass, bevel=1.5)


def terrarium_fern():
    """The big fern in the middle. It bends when the hammer lands."""
    brass, cork, leaf, moss = _jungle()
    with roomy():
        root = (2, -2, -9)
        for tip, lift, size in (((-17, -8, 6), 13, 7.6), ((-10, -4, 19), 6, 7.0), ((3, -4, 23), 1, 6.6), ((14, -4, 18), 7, 7.0), ((22, -9, 5), 14, 7.4),
                                ((10, -16, -1), 11, 5.2)):
            frond(root, tip, lift, size, 11, leaf, FERN)
        # one frond still rolled up
        tube([(2, -4, -9), (0, -7, 0), (-1.6, -9, 6), (0.6, -9.4, 8.8), (2.6, -9.4, 7), (1.6, -9.4, 5), (0.2, -9.4, 6)], 1.0, mat('#7CC83C', rough=0.3, coat=0.8, emit='#5CA828', strength=0.15),
             radii=[1.2, 1.1, 1.0, 0.95, 0.85, 0.7, 0.5])


def _frog(shut=False):
    """Twice life. He looks a little left, at the rock."""
    skin = vcol(rough=0.1, coat=1.0, emit=0.12)
    back, side_, belly = lin('#2FC83C'), lin('#14922E'), lin('#FFF0B0')

    def body(p, d):
        c = mix(back, side_, smooth(0.35, -0.35, d.z))
        c = mix(c, belly, smooth(0.05, -0.32, d.z + d.y * 0.42))
        return mix(c, lin('#8CF05A'), 0.7 * smooth(0.2, 0.55, noise.noise(p * 0.24)) * smooth(0, 0.4, d.z))

    before = scene_objects()
    rock(14.6, 12.6, 10.8, skin, at=(0, 2, 0), amp=0.0, detail=5, colors=body)
    rock(13.0, 10.8, 8.6, skin, at=(0, -6, 6.6), amp=0.0, detail=5, colors=body)
    green, dark = mat('#28B838', rough=0.1, coat=1.0, emit='#149028', strength=0.12), mat('#0A5A22', rough=0.2, coat=1.0)
    orange = mat('#FF9A2C', rough=0.2, coat=1.0, emit='#F07A10', strength=0.15)
    ink = mat('#141018', rough=0.06, coat=1.0)
    smile = []
    for i in range(13):
        x = -10.4 + 20.8 * i / 12
        h = 4.6 + 0.026 * x * x
        y = -6 - 10.8 * math.sqrt(max(0.02, 1 - (x / 13.0) ** 2 - ((h - 6.6) / 8.6) ** 2)) - 0.1
        smile.append((x, y, h))
    tube(smile, 0.62, dark, radii=[0.4] + [1] * 11 + [0.4])
    for s_ in (-1, 1):
        eye = (s_ * 8.0, -7.4, 14.4)
        ball(5.6, green, at=(eye[0], eye[1] + 0.9, eye[2] - 0.4), detail=4)
        if shut:
            ball(5.2, green, at=eye, detail=4)
            tube([(eye[0] + 4.6 * math.sin(a), eye[1] - 5.4 * math.cos(a) * 0.98, eye[2] - 1.4 - 0.9 * math.cos(a)) for a in (-1.1, -0.6, 0, 0.6, 1.1)], 0.6, dark)
        else:
            ball(5.0, mat('#FFC21C', rough=0.05, coat=1.0, emit='#FF9A00', strength=0.35), at=(eye[0], eye[1] - 0.7, eye[2]), detail=5)
            ball(3.0, ink, at=(eye[0] - 0.4, eye[1] - 4.0, eye[2]), scale=(1.1, 0.65, 1.05), detail=4)
            ball(1.15, glow('#FFFFFF', 3), at=(eye[0] - 1.6, eye[1] - 6.0, eye[2] + 1.6), detail=3)
        ball(1.9, mat('#FF8A7A', rough=0.4, emit='#FF6A5A', strength=0.15), at=(s_ * 10.4, -12.0, 5.0), scale=(1, 0.4, 0.7), rot=(0, 0, s_ * 42), detail=3)
        # haunches, arms, orange toes
        ball(7.6, green, at=(s_ * 13.4, 3.4, -3.6), scale=(0.74, 1.15, 0.92), rot=(0, 0, s_ * 14), detail=4)
        loft([(s_ * 12, 1, -7), (s_ * 16.4, -6, -9.0), (s_ * 17, -11, -9.8)], [3.4, 2.4, 1.8], [2.6, 1.8, 1.2], green, n=16, sides=14)
        loft([(s_ * 8, -9, -1.6), (s_ * 9.4, -13, -5), (s_ * 7.6, -16, -9.4)], [3.0, 2.5, 1.9], [3.0, 2.5, 1.6], green, n=16, sides=14)
        for k in (-1, 0, 1):
            for x, y in ((s_ * 7.6, -16.4), (s_ * 17, -11.4)):
                ball(1.7, orange, at=(x + k * 2.7, y - 2.2 + abs(k) * 0.9, -9.8), scale=(1, 1.2, 0.72), detail=3)
        ball(0.55, dark, at=(s_ * 2.0, -16.4, 9.4), detail=2)
    turned(since(before), rot=(8, 0, -24))


def terrarium_frog():
    _frog()


def terrarium_blink():
    _frog(shut=True)


def terrarium_glass():
    brass, cork, leaf, moss = _jungle()
    pane = glassy(0.05, 0.62, '#D8FFF0', power=2.2)
    drop = glassy(0.28, 0.95, '#F2FFFF', rough=0.02, power=1.2)
    with roomy():
        R_ = GLASS_R

        def shell_(u, v):
            a = PI + v * PI   # the near half
            return (-26 + 53 * u, R_ * math.sin(a), R_ * math.cos(a)), None

        surface(16, 90, shell_, pane, wrap=False, caps=False)
        # ribs along the top and the foot, one hoop low in front
        for a in (rad(8), rad(172)):
            for t in (0,):
                tube([(-27, -R_ * math.sin(a) * 1.01, R_ * 1.01 * math.cos(a)), (28, -R_ * math.sin(a) * 1.01, R_ * 1.01 * math.cos(a))], 1.5, brass)
        R = seeded(21)
        for i in range(16):
            a = R.uniform(0.35, 2.0)
            x = R.uniform(-23, 25)
            n = Vector((0, -math.sin(a), math.cos(a)))
            r = R.uniform(0.6, 1.5)
            o = ball(r, drop, at=(0, 0, 0), scale=(1, 1.25, 0.6), detail=3)
            side_ = Vector((1, 0, 0))
            oriented(o, Vector((x, 0, 0)) + n * (R_ + r * 0.3), side_, n.cross(side_), n)
        # the light lies along the glass: a slim gleam under the top rib, clear of the leaves, and its echo at the foot
        gleam = seethrough(vcol(rough=0.4, emit=0.75))
        white = lin('#F4FFFA')
        for a_mid, wide, x0, x1, most in ((0.40, 0.115, -20.5, 22, 0.86), (2.2, 0.06, -15, 13, 0.4)):
            def band(u, v):
                # tapers to both ends and bows with the barrel; the light dies away before it reaches any edge
                end = math.sin(PI * u)
                a = a_mid + 0.05 * (1 - end) + (v - 0.5) * 2 * wide * end ** 0.45
                k = most * math.sin(PI * v) ** 1.3 * min(1, end * 1.7) ** 1.4
                return (x0 + (x1 - x0) * u, -(R_ + 0.3) * math.sin(a), (R_ + 0.3) * math.cos(a)), (*white[:3], k)

            surface(48, 17, band, gleam, wrap=False, caps=False)


def terrarium_haft():
    brass, cork, leaf, moss = _jungle()
    walnut = L.worked('#4A2410', '#9C5A2A', '#D8924A', grain='z', rough=0.38, coat=0.5, relief='brushed')
    hide = L.worked('#0E3A20', '#1E6A3A', '#58A868', rough=0.62, coat=0.2, relief='pebble', strength=0.4)
    haft(walnut, hide, metal('#F0B038', 0.25), brass, top=-58, r=6.2, ferrules=(-33, 2), wrap_to=-29)
    lathe([(6.6, z(4)), (9.4, z(6.5)), (10.2, z(10)), (8.6, z(14.6)), (4, z(17)), (0.1, z(17.6))], brass)
    set_stone(4.0, 4.8, fresnel('#0C9A5A', '#D8FFE0', emit=0.4, rough=0.05, metal_=0.15, mid='#38DC8C'), brass, at=(0, -9.8, z(10.4)), sides=10)
    # a runner of ivy that got out
    vine = [(7, -5, z(-52)), (1, -8.4, z(-48)), (-7.4, -4, z(-43)), (-7, 5, z(-39)), (4, 8, z(-36)), (10.4, 0, z(-31)), (4, -9.6, z(-25)), (-7, -7.4, z(-19)), (-10, 0, z(-14))]
    q = spline(vine, 60)
    tube([tuple(p) for p in q], 1.0, mat('#3C7A1C', rough=0.4, coat=0.5), radii=[1.1 - 0.6 * i / 60 for i in range(60)], res=3)
    for i in (4, 9, 14, 30, 36, 41, 46, 51, 58):
        p = q[i]
        out = Vector((p.x, p.y, 0)).normalized()
        d = (out * 0.6 + Vector((math.copysign(0.8, p.x if i % 2 else -p.x) * 0.7, -0.5, 0.35 if i % 2 else -0.4))).normalized()
        nrm = (out + Vector((0, -1.0, 0.3))).normalized()
        ln = 6.4 - i * 0.035
        loft([tuple(p), tuple(p + d * ln * 0.45 + nrm * 0.9), tuple(p + d * ln)], [1.2, ln * 0.42, 0.2], [0.35, 0.5, 0.15], leaf, n=12, sides=12, normal=tuple(nrm),
             colors=['#1C7A2C', '#3CAC34', '#A0E048'])


def terrarium_leaf():
    brass, cork, leaf, moss = _jungle()
    loft([(-1, 0, -8), (-1.6, 0, -2), (0.4, 0, 4), (4, 0, 10)], [0.7, 4.6, 4.2, 0.2], [0.4, 0.9, 0.8, 0.15], leaf, n=30, sides=18, colors=['#0E5A1E', '#2FA82C', '#A4EC48'])
    tube([(-1, -1.0, -8), (-1.6, -1.4, -2), (0.4, -1.3, 4), (3.6, -0.7, 9)], 0.5, mat('#D8FF90', rough=0.4), radii=[1.2, 1, 0.8, 0.3])


def in_head(p, rot, at=(0, 0, 0), k=1.0):
    """Where a point of a turned head lands on the design."""
    q = Matrix.Rotation(rad(rot[2]), 3, 'Z') @ Matrix.Rotation(rad(rot[0]), 3, 'X') @ Vector(p) * k
    return round(q.x + at[0], 1), round(-80 - q.z - at[2], 1)


# ====================================================================== the catalogue
def P(name, **kw):
    return name, kw


SKINS = {
    'frostwyrm': dict(parts=['haft', 'tail', 'wing', 'head', 'face', 'shard'], loose=['shard'], bloom=0.24,
                      shaded=dict(wing2=('wing', (0.2, 0.34, 0.68))), part_px=dict(wing2=300),
                      still=[P('wing2', pivot=(6, -101), rot=-24, k=0.86), P('wing'), P('haft'), P('tail'), P('head'), P('face')]),
    'emberbull': dict(parts=['haft', 'mane', 'head', 'ear', 'ring', 'coal'], loose=['coal'], bloom=0.3, quality=78, face=40,
                      still=[P('mane'), P('haft'), P('head'), P('ear'), P('ring')]),
    'terrarium': dict(parts=['haft', 'head', 'fern', 'frog', 'blink', 'glass', 'leaf'], loose=['frog', 'blink', 'leaf'], bloom=0.12, bare=['glass'], quality=80,
                      part_px=dict(frog=200, blink=200),
                      still=lambda: [P('haft'), P('head'), P('fern'), P('frog', at=in_head((-9, -17, -3.6), GTILT, (0, 0, 2), ROOMY), k=0.62), P('glass')]),
    'goldcarousel': dict(parts=['haft', 'head', 'drum', 'roof0', 'roof1', 'roof2', 'roof3', 'pole', 'horse', 'hare', 'swan'],
                         loose=['pole', 'horse', 'hare', 'swan', 'horse2', 'hare2', 'swan2'], shaded={f'{q}2': (q, (0.66, 0.54, 0.52)) for q in ('horse', 'hare', 'swan')}, bloom=0.2, quality=74,
                         part_px=dict(horse2=130, hare2=130, swan2=130, horse=190, hare=190, swan=190, roof1=420, roof2=420, roof3=420, roof0=420),
                         still=lambda: [P('haft'), P('head'), *_ridden(), P('roof0')]),
}


def raw(skin, part):
    return os.path.join(RAW, f'{skin}_{part}.png')


def render_part(skin, part, px, samples):
    sc = scene(samples)
    # clear glass: its alpha is not denoised, and adaptive sampling would stop while it is still grainy
    sc.cycles.use_adaptive_sampling = part not in SKINS[skin].get('bare', ())
    sc.cycles.adaptive_threshold = 0.04
    globals()[f'{skin}_{part}']()
    sc.render.resolution_x = sc.render.resolution_y = px
    os.makedirs(RAW, exist_ok=True)
    sc.render.filepath = raw(skin, part)
    t = time.time()
    bpy.ops.render.render(write_still=True)
    print('RENDERED', skin, part, round(time.time() - t, 1), flush=True)


def shade(img, tint):
    rgba = img.split()
    return Image.merge('RGBA', [c.point(lambda v, f=f: int(v * f)) for c, f in zip(rgba, tint)] + [rgba[3]])


def place_part(canvas, img, at=(0, 0), pivot=None, rot=0.0, k=1.0, kx=None, loose=False):
    """Lay a part on the still as the game does: turned (clockwise) and scaled about a point, then moved."""
    s = canvas.width / SPAN
    mid = (SPAN / 2) * s
    img = img.resize(canvas.size, Image.LANCZOS) if img.size != canvas.size else img
    if loose:
        px, py = mid, mid
        qx, qy = mid + at[0] * s, mid + (at[1] - CY) * s
    else:
        pv = pivot or (0, HY_)
        px, py = mid + pv[0] * s, mid + (pv[1] - CY) * s
        qx, qy = px + at[0] * s, py + at[1] * s
    kx = k if kx is None else kx
    c, n = math.cos(rad(rot)), math.sin(rad(rot))
    # where does canvas pixel (x, y) come from?
    a, b, d, e = c / kx, n / kx, -n / k, c / k
    m = (a, b, px - a * qx - b * qy, d, e, py - d * qx - e * qy)
    canvas.alpha_composite(img.transform(canvas.size, Image.AFFINE, m, Image.BICUBIC))


HY_ = -80


def whole(skin, images):
    first = next(iter(images.values()))
    canvas = Image.new('RGBA', first.size, (0, 0, 0, 0))
    order = SKINS[skin]['still']
    for name, kw in order() if callable(order) else order:
        if name in images:
            place_part(canvas, images[name], loose=name in SKINS[skin]['loose'], **kw)
    return canvas


def main():
    args, px, samples, exporting, names = sys.argv[1:], 416, 10, False, []
    while args:
        a = args.pop(0)
        if a == '--px':
            px = int(args.pop(0))
        elif a == '--samples':
            samples = int(args.pop(0))
        elif a == '--export':
            exporting = True
        else:
            names.append(a)
    for n in names:
        skin, _, some = n.partition(':')
        spec = SKINS[skin]
        if some != 'none':
            for part in (some.split(',') if some else spec['parts']):
                render_part(skin, part, px, samples)
        images = {p: Image.open(raw(skin, p)).convert('RGBA') if p in spec.get('bare', ()) else
                  keylined(Image.open(raw(skin, p)).convert('RGBA'), spec.get('bloom', 0)) for p in spec['parts'] if os.path.exists(raw(skin, p))}
        # the same picture further back: the canvas cannot tint, so the shade is baked
        for name, (of, tint) in spec.get('shaded', {}).items():
            if of in images:
                images[name] = shade(images[of], tint)
        look = whole(skin, images)
        back = Image.new('RGBA', look.size, (74, 48, 34, 255))
        back.alpha_composite(look)
        back.convert('RGB').save(os.path.join(SCRATCH, f'look_{skin}.png'))
        if exporting:
            export(skin, images, still=look, loose=spec['loose'], quality=spec.get('quality', 80), part_px=spec.get('part_px'), face=spec.get('face'))


if __name__ == '__main__':
    main()
