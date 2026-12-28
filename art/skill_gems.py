"""The skill stones: src/assets/skillgem/gem_<skill>.webp, nine cut gems in brass claws, plus what they share:
gem_rough (not open yet), gem_claw (the gold mount of a mastered one) and gem_anvil, gem_gear, gem_tree (the three
mastery shows). All of it travels as one pack.

    python art/skill_gems.py [--draft] [name ...]

Front view. Every skill has a cut of its own, so the outline alone tells them apart; the symbol is engraved
in the table and filled with light. Draft pictures go to $GEAR_SCRATCH.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from PIL import Image, ImageChops, ImageDraw, ImageFilter  # noqa: E402

import icons_lib as K  # noqa: E402
import rig  # noqa: E402

TAU = math.tau
DRAFT = '--draft' in sys.argv
OUT = 256
VIEW = 2.32
HUES = {  # deep, base, light
    'strike': ('#8E1F02', '#FF6A1A', '#FFC07A'),
    'fortune': ('#04552F', '#12C46A', '#9CF7C0'),
    'workshop': ('#0A3C8C', '#1FA6F2', '#A9E8FF'),
}


# ---------- the nine outlines, in a circle of 1 ----------
def curve(fn, n):
    return [fn(i / n * TAU) for i in range(n)]


def chamfer(pts, k):
    """Cut every corner off by the length k."""
    out = []
    for i, p in enumerate(pts):
        for q in (pts[i - 1], pts[(i + 1) % len(pts)]):
            d = math.hypot(q[0] - p[0], q[1] - p[1])
            out.append((p[0] + (q[0] - p[0]) * k / d, p[1] + (q[1] - p[1]) * k / d))
    return out


def pear(a):
    x, z = math.sin(a), math.cos(a)
    narrow = 1 - 0.62 * max(0, z) ** 1.5
    return x * 0.8 * narrow, (z * 0.72 - 0.2) if z < 0 else z * 1.2 - 0.2


def cushion(a):
    c, s = math.cos(a), math.sin(a)
    p = 2 / 3.0
    return math.copysign(abs(c) ** p, c) * 0.93, math.copysign(abs(s) ** p, s) * 0.93


SHIELD = [(0, 0.98), (0.44, 0.84), (0.88, 0.82), (0.88, 0.2), (0.74, -0.3), (0.42, -0.72), (0, -1.0),
          (-0.42, -0.72), (-0.74, -0.3), (-0.88, 0.2), (-0.88, 0.82), (-0.44, 0.84)]
BOX = [(0.86, 0.86), (-0.86, 0.86), (-0.86, -0.86), (0.86, -0.86)]
KITE = [(0, 1.0), (-0.96, 0.24), (0, -1.0), (0.96, 0.24)]

# name: branch, outline, middle of the table, size of the symbol, where the claws hold (angles in degrees)
STONES = {
    'steady': ('strike', K.ngon(16, 0.96, TAU / 32), (0, 0), 0.62, (45, 135, 225, 315)),
    'heavy': ('strike', chamfer(BOX, 0.3), (0, 0), 0.62, (45, 135, 225, 315)),
    'combo': ('strike', K.ngon(6, 1.0, TAU / 4), (0, 0), 0.58, (30, 90, 150, 210, 270, 330)),
    'keen': ('fortune', curve(pear, 22), (0, -0.2), 0.54, (90, 215, 325)),
    'appraiser': ('fortune', curve(lambda a: (math.cos(a) * 1.02, math.sin(a) * 0.78), 18), (0, 0), 0.54, (38, 142, 218, 322)),
    'hunter': ('fortune', chamfer(KITE, 0.2), (0, 0.1), 0.52, (90, 172, 8, 270)),
    'scholar': ('workshop', SHIELD, (0, 0.08), 0.56, (43, 137, 270)),
    'fever': ('workshop', curve(cushion, 20), (0, 0), 0.6, (45, 135, 225, 315)),
    'trainer': ('workshop', K.star_pts(5, 1.04, 0.72, cz=-0.05), (0, -0.05), 0.5, (90, 162, 234, 306, 18)),
}


# ---------- the symbols, drawn in a square of -1..1 with z up ----------
class Pen:
    def __init__(self, size, cx, cz, k):
        self.s, self.cx, self.cz, self.k = size, cx, cz, k
        self.img = Image.new('L', (size, size), 0)
        self.d = ImageDraw.Draw(self.img)

    def at(self, x, z):
        f = self.s / VIEW
        return self.s / 2 + (self.cx + x * self.k) * f, self.s / 2 - (self.cz + z * self.k) * f

    def poly(self, pts, on=255):
        self.d.polygon([self.at(*p) for p in pts], fill=on)

    def dot(self, x, z, rx, rz=None, on=255, turn=0.0):
        rz = rz or rx
        c, s = math.cos(turn), math.sin(turn)
        self.poly([(x + math.cos(a) * rx * c - math.sin(a) * rz * s, z + math.cos(a) * rx * s + math.sin(a) * rz * c)
                   for a in (i / 72 * TAU for i in range(72))], on)

    def line(self, pts, w, on=255):
        self.poly(K.stroke(pts, w), on)


def s_steady(p):
    p.dot(0, 0, 0.74)
    p.dot(0, 0, 0.5, on=0)
    p.dot(0, 0, 0.23)
    for a in range(4):
        c, s = math.cos(a * TAU / 4), math.sin(a * TAU / 4)
        p.line([(c * 0.62, s * 0.62), (c * 0.98, s * 0.98)], 0.24)


def s_heavy(p):
    p.line([(0.55, -0.85), (-0.12, 0.12)], 0.27)
    c, s = math.cos(0.6), math.sin(0.6)

    def t(x, z):
        return x * c - z * s - 0.2, x * s + z * c + 0.3
    p.poly([t(*q) for q in ((-0.72, -0.34), (0.72, -0.34), (0.72, 0.34), (-0.72, 0.34))])
    p.poly([t(*q) for q in ((-0.44, -0.42), (-0.32, -0.42), (-0.32, 0.42), (-0.44, 0.42))], 0)
    p.poly([t(*q) for q in ((0.44, -0.42), (0.32, -0.42), (0.32, 0.42), (0.44, 0.42))], 0)


def s_combo(p):
    for i, w in enumerate((0.92, 0.74, 0.5)):
        z = -0.72 + i * 0.53
        p.line([(-w, z - 0.02), (0, z + w * 0.56), (w, z - 0.02)], 0.29)


def s_keen(p):
    up = [(math.cos(a) * 1.12, 0) for a in (0,)]
    n = 30
    top = [(1.1 - 2.2 * i / n, 0.66 * math.sin(math.pi * i / n) ** 0.9) for i in range(n + 1)]
    p.poly(top + [(-x, -z) for x, z in top] + up)
    p.dot(0, 0, 0.5, on=0)
    p.dot(0, 0, 0.36)
    p.dot(0.12, 0.13, 0.13, on=0)


def s_appraiser(p):
    p.line([(0.42, -0.42), (0.92, -0.92)], 0.34)
    p.dot(-0.15, 0.15, 0.76)
    p.dot(-0.15, 0.15, 0.53, on=0)
    p.poly([(-0.5, 0.24), (-0.32, 0.46), (0.02, 0.46), (0.2, 0.24), (-0.15, -0.24)])


def s_hunter(p):
    arch = [(-0.88 + 1.76 * i / 24, 0.22 + 0.56 * math.sin(math.pi * i / 24) ** 0.55) for i in range(25)]
    p.poly([(-0.88, 0.16)] + arch + [(0.88, 0.16)])
    p.poly([(-0.88, 0.02), (0.88, 0.02), (0.8, -0.76), (-0.8, -0.76)])
    p.poly([(-0.3, 0.3), (0.3, 0.3), (0.3, -0.36), (-0.3, -0.36)], 0)
    p.poly([(-0.19, 0.2), (0.19, 0.2), (0.19, -0.25), (-0.19, -0.25)])


def s_scholar(p):
    for m in (-1, 1):
        n = 14
        top = [(m * (0.08 + 0.9 * i / n), 0.5 + 0.2 * math.sin(math.pi * (i / n) ** 0.7)) for i in range(n + 1)]
        low = [(x, z - 1.14) for x, z in reversed(top)]
        p.poly(top + low)
        for z in (0.24, -0.08):
            p.line([(m * 0.3, z + 0.08), (m * 0.55, z + 0.12), (m * 0.78, z + 0.04)], 0.12, 0)


def s_fever(p):
    def flame(k, dz):
        half = [(0, 1.1), (0.2, 0.62), (0.56, 0.22), (0.72, -0.26), (0.55, -0.72), (0.24, -0.95), (0, -1.0),
                (-0.4, -0.9), (-0.68, -0.52), (-0.7, -0.08), (-0.46, 0.34), (-0.3, 0.12), (-0.18, 0.6)]
        pts = []
        for i in range(len(half)):  # a closed Catmull-Rom through the points
            a, b, c, d = (half[(i + j) % len(half)] for j in (-1, 0, 1, 2))
            for s in range(8):
                t = s / 8
                pts.append(tuple(0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t
                                        + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3) for q in (0, 1)))
        return [(x * k, z * k + dz) for x, z in pts]
    p.poly(flame(1, 0))
    p.poly(flame(0.52, -0.42), 0)
    p.poly(flame(0.3, -0.58))


def s_trainer(p):
    p.dot(0, -0.42, 0.62, 0.48)
    p.dot(-0.3, -0.62, 0.3, 0.26)
    p.dot(0.3, -0.62, 0.3, 0.26)
    for x, z, r in ((-0.8, 0.1, 0.35), (-0.3, 0.56, -0.1 + 0.2), (0.3, 0.56, -0.1), (0.8, 0.1, -0.35)):
        p.dot(x, z, 0.22, 0.31, turn=r)


# ---------- modelling ----------
def scaled(pts, k, c):
    return [(c[0] + (x - c[0]) * k, c[1] + (z - c[1]) * k) for x, z in pts]


def stone(outline, centre, mat, seed):
    """Girdle, two rows of crown facets, a flat table that is a little darker, for the symbol to stand out."""
    n = len(outline)
    half = [((outline[i][0] + outline[(i + 1) % n][0]) / 2, (outline[i][1] + outline[(i + 1) % n][1]) / 2) for i in range(n)]
    rows = [(outline, 0.0), (scaled(half, 0.87, centre), -0.17), (scaled(outline, 0.72, centre), -0.29)]
    verts = [(x, y, z) for pts, y in rows for x, z in pts]
    faces = []
    for i in range(n):
        j = (i + 1) % n
        faces += [[i, j, n + i], [j, n + j, n + i], [n + i, n + j, 2 * n + j], [n + i, 2 * n + j, 2 * n + i]]
    faces.append([2 * n + i for i in range(n)])

    def tone(k, c):
        flat = c.y < -0.285
        return 0.37 + 0.1 * (c.z - centre[1]) if flat else k
    return K.mesh(verts, faces, mat, seed=seed, tone=tone, spread=0.8, jitter=0.4)


def bend(outline, k):
    pts = K._densify(scaled(outline, k, (0, 0)), 0.06)
    return [(x, 0.0, z) for x, z in pts]


def reach(outline, a):
    """How far the outline is from the middle in the direction a."""
    c, s = math.cos(a), math.sin(a)
    r = 0.0
    while K._inside((c * r, s * r), outline):
        r += 0.01
    return r


def claw(outline, holds, brass, dark):
    K.extrude(scaled(outline, 1.05, (0, 0)), 0.16, dark, y=0.14, bev=0.02)
    K.tube(bend(outline, 1.025), 0.072, brass, cyclic=True)
    for deg in holds:
        a = math.radians(deg)
        r = reach(outline, a)
        c, s = math.cos(a), math.sin(a)
        prong = K.ball((c * (r - 0.02), -0.1, s * (r - 0.02)), 0.12, brass, scale=(1.25, 0.9, 0.82))
        prong.rotation_euler = (0, -a, 0)


def shoot(view=VIEW):
    s = bpy.context.scene
    s.cycles.samples = 8 if DRAFT else 24
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.04
    return K.shoot(256 if DRAFT else 512).resize((1024, 1024), Image.LANCZOS)


def start(view=VIEW):
    rig.reset(view=view, tilt=0)
    rig._area((-1.6, -4.4, 2.4), 60, (1.0, 0.97, 0.92), 0.5)  # one hard glint


def rgb(h):
    return tuple(int(h.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4))


def engrave(img, mask, deep, light):
    """Sink the symbol into the table and fill it with light."""
    a = img.getchannel('A')
    pic = img.convert('RGB')
    aura = mask.filter(ImageFilter.GaussianBlur(34))
    pic = ImageChops.screen(pic, K._tint(ImageChops.multiply(aura, a), rgb(light), 0.62))
    wall = mask.filter(ImageFilter.MaxFilter(17)).filter(ImageFilter.GaussianBlur(2.5))
    pic = Image.composite(Image.new('RGB', pic.size, rgb(K.mix(deep, '#000000', 0.35))), pic, wall.point(lambda v: int(v * 0.86)))
    lip = ImageChops.subtract(ImageChops.offset(wall, 7, 9), wall).filter(ImageFilter.GaussianBlur(2))
    pic = ImageChops.screen(pic, K._tint(ImageChops.multiply(lip, a), rgb(light), 0.7))
    soft = mask.filter(ImageFilter.GaussianBlur(1.2))
    ramp = Image.linear_gradient('L').resize(pic.size)
    fill = Image.composite(Image.new('RGB', pic.size, rgb(K.mix(light, '#FFFFFF', 0.45))), Image.new('RGB', pic.size, (255, 253, 244)), ramp)
    shade = ImageChops.subtract(soft, ImageChops.offset(soft, 11, 14)).filter(ImageFilter.GaussianBlur(5))
    fill = Image.composite(Image.new('RGB', pic.size, rgb(K.mix(deep, light, 0.62))), fill, shade.point(lambda v: min(255, int(v * 1.5))))
    pic = Image.composite(fill, pic, soft)
    pic.putalpha(a)
    return pic


def finish(img, size=OUT, line=1.5, sparks=(), sat=1.12):
    img = K.grade(img, sat=sat, contrast=1.06, bright=1.03)
    a = img.getchannel('A')
    pic = img.convert('RGB')
    hot = ImageChops.multiply(pic.convert('L').point(lambda v: max(0, min(255, (v - 224) * 7))), a).filter(ImageFilter.GaussianBlur(16))
    pic = ImageChops.screen(pic, K._tint(hot, (255, 236, 200), 0.32))
    pic.putalpha(a)
    k = 1024 / size
    pic = K.keyline(pic, line * k)
    under = Image.new('RGBA', pic.size, (38, 18, 8, 0))
    drop = Image.new('L', pic.size, 0)
    drop.paste(pic.getchannel('A'), (0, 30))
    under.putalpha(drop.filter(ImageFilter.GaussianBlur(18)).point(lambda v: int(v * 0.45)))
    under.alpha_composite(pic)
    for x, y, r in sparks:
        K.sparkle(under, x, y, r)
    out = under.resize((size, size), Image.LANCZOS)
    return out.filter(ImageFilter.UnsharpMask(radius=0.8, percent=50, threshold=1))


def save(img, name, quality=74):
    if DRAFT:
        where = os.path.join(os.environ['GEAR_SCRATCH'], name + '.png')
        img.save(where)
        return where
    return K.save(img, 'skillgem/gem_' + name, quality=quality, alpha_quality=80)


def brass_pair():
    return rig.material('brass', '#FFC24A', metal=1.0, rough=0.2, coat=0.4, emit='#FFB030', emit_strength=0.1), rig.material('brassdark', '#A8620C', metal=1.0, rough=0.34)


def gem(name):
    branch, outline, centre, k, holds = STONES[name]
    deep, base, light = HUES[branch]
    if K._area2(outline) < 0:
        outline = outline[::-1]
    start()
    claw(outline, holds, *brass_pair())
    stone(outline, centre, K.jewel('jewel', deep, base, light, glow=0.34, metal=0.25, rough=0.07, cells=2.6, amount=0.2), len(name))
    img = shoot()
    pen = Pen(1024, centre[0], centre[1], k)
    globals()['s_' + name](pen)
    img = engrave(img, pen.img, deep, light)
    a = math.radians(128)
    r = reach(outline, a) * 0.86 / VIEW
    save(finish(img, sparks=((0.5 + math.cos(a) * r, 0.5 - math.sin(a) * r, 0.075),)), name)


def rough():
    """What a stone looks like before its row opens: grey, uncut, with one dull face."""
    start()
    m = K.jewel('grey', '#15181D', '#434A52', '#7F878E', glow=0.03, metal=0.0, rough=0.5, cells=1.6, amount=0.25)
    rnd = random.Random(4)
    pts = [(math.cos(a) * r, math.sin(a) * r * 0.94) for a, r in ((i / 9 * TAU + rnd.uniform(-0.1, 0.1), rnd.uniform(0.84, 0.98)) for i in range(9))]
    n = len(pts)
    verts = [(x, 0, z) for x, z in pts]
    verts += [(x * 0.68 + rnd.uniform(-0.08, 0.08) - 0.03, -0.34 + rnd.uniform(-0.06, 0.06), z * 0.68 + rnd.uniform(-0.08, 0.08) + 0.04) for x, z in pts]
    verts += [(-0.12, -0.5, 0.16), (0.2, -0.46, -0.2)]
    faces = []
    for i in range(n):
        j = (i + 1) % n
        faces += [[i, j, n + i], [j, n + j, n + i]]
        hub = 2 * n if pts[i][1] + pts[j][1] > -pts[i][0] - pts[j][0] - 0.0 or pts[i][0] < -0.4 else 2 * n + 1
        faces.append([n + i, n + j, hub])
    hubs = [f[2] for f in faces if f[2] >= 2 * n]
    for i in range(n):  # the ridge between the two high points
        if hubs[i - 1] != hubs[i]:
            faces.append([n + i, hubs[i - 1], hubs[i]])
    K.mesh(verts, faces, m, seed=5, spread=0.9, jitter=0.22, bev=0.035)
    save(finish(shoot(), sat=0.9), 'rough')


def mount():
    """The mastered setting: a gold rosette that shows all round any of the nine cuts."""
    start(2.3)
    g = rig.material('gold', '#FFCB3D', metal=1.0, rough=0.16, coat=0.5, emit='#FFB62E', emit_strength=0.2)
    deep = rig.material('golddeep', '#7A3A0A', metal=0.8, rough=0.4)
    n = 12
    petals = [(math.cos(a) * r, math.sin(a) * r) for a, r in
              ((i / 240 * TAU, 0.9 + 0.13 * abs(math.sin(i / 240 * n / 2 * TAU + n / 4 * TAU))) for i in range(240))]
    K.extrude(petals, 0.14, g, y=0.1, bev=0.035)
    K.extrude(K.ngon(64, 0.8), 0.1, deep, y=0.0, bev=0.02)
    K.ring((0, -0.05, 0), 0.8, 0.05, g)
    for i in range(n):
        a = (i + 0.5) / n * TAU + TAU / 4
        c, s = math.cos(a) * 0.92, math.sin(a) * 0.92
        K.ball((c, 0.0, s), 0.068, K.candy('#FF3B5C' if i % 2 else '#FFF6E0', glow=0.35), scale=(1, 0.8, 1))
    save(finish(shoot(), sparks=((0.2, 0.17, 0.08), (0.86, 0.72, 0.05))), 'claw')


def gear():
    start(2.3)
    g = rig.material('brass', '#FFC24A', metal=1.0, rough=0.2, coat=0.4, emit='#FFB030', emit_strength=0.12)
    d = rig.material('steelblue', '#2B6E9C', metal=0.9, rough=0.3)
    n, pts = 12, []
    for i in range(n):
        for t, r in ((-0.3, 0.8), (-0.19, 1.0), (0.19, 1.0), (0.3, 0.8)):
            a = (i + t) / n * TAU
            pts.append((math.cos(a) * r, math.sin(a) * r))
    K.extrude(pts, 0.24, g, bev=0.03)
    K.extrude(K.ngon(48, 0.64), 0.1, d, y=-0.12, bev=0.02)
    for i in range(6):
        a = i / 6 * TAU
        K.tube([(math.cos(a) * 0.16, -0.18, math.sin(a) * 0.16), (math.cos(a) * 0.66, -0.18, math.sin(a) * 0.66)], 0.075, g)
    K.ring((0, -0.17, 0), 0.65, 0.07, g)
    K.extrude(K.ngon(32, 0.26), 0.2, g, y=-0.18, bev=0.04)
    K.ball((0, -0.3, 0), 0.15, K.candy('#2FB4F0', glow=0.5), scale=(1, 0.6, 1))
    save(finish(shoot(), size=320), 'gear')


def anvil():
    rig.reset(view=2.5, tilt=8)
    steel = rig.material('steel', '#4A535C', metal=0.9, rough=0.3, emit='#33404C', emit_strength=0.12)
    top = rig.material('top', '#FFF0DC', metal=1.0, rough=0.16, emit='#FFD9A0', emit_strength=0.18)
    side = [(-1.12, 0.52), (-0.98, 0.36), (-0.6, 0.18), (-0.36, 0.02), (-0.26, -0.24), (-0.46, -0.44), (-0.7, -0.5), (-0.7, -0.74),
            (0.7, -0.74), (0.7, -0.5), (0.46, -0.44), (0.28, -0.24), (0.36, 0.04), (0.62, 0.16), (0.98, 0.2), (0.98, 0.52)]
    K.extrude(side, 0.8, steel, bev=0.05)
    K.extrude([(-1.1, 0.5), (-0.95, 0.62), (0.98, 0.62), (0.98, 0.5)], 0.84, top, bev=0.03)
    brass = brass_pair()[0]
    K.extrude([(-0.76, -0.56), (0.76, -0.56), (0.76, -0.7), (-0.76, -0.7)], 0.88, brass, bev=0.03)
    K.extrude([(-0.6, 0.36), (0.8, 0.36), (0.8, 0.28), (-0.6, 0.28)], 0.84, brass, bev=0.02)
    K.ring((0.02, -0.42, -0.08), 0.2, 0.05, brass)
    K.cut(K.ngon(8, 0.18, 0.39, 0.02, -0.08), 0.12, K.jewel('ruby', *HUES['strike'], glow=0.5), y=-0.42, seed=3)
    save(finish(shoot(), size=320), 'anvil')


def tree():
    """A tree of light, drawn: branches that part and part again, brightest at the root."""
    s = 1024
    rnd = random.Random(7)
    core, wide = Image.new('L', (s, s), 0), Image.new('L', (s, s), 0)
    d, w = ImageDraw.Draw(core), ImageDraw.Draw(wide)
    leaves = Image.new('L', (s, s), 0)
    ld = ImageDraw.Draw(leaves)

    def grow(x, y, a, length, thick, depth):
        pts = [(x, y)]
        for _ in range(12):
            a += rnd.uniform(-0.06, 0.06) if depth < 5 else 0
            x, y = x + math.cos(a) * length / 12, y - math.sin(a) * length / 12
            pts.append((x, y))
        for q, r in zip(pts, pts[1:]):
            d.line([q, r], fill=255, width=max(2, int(thick)))
        for q in pts:
            for pen, k in ((d, thick / 2), (w, thick * 0.9 + 3)):
                pen.ellipse([q[0] - k, q[1] - k, q[0] + k, q[1] + k], fill=255)
        if depth <= 2:
            for _ in range(3):
                lx, ly, r = x + rnd.uniform(-24, 24), y + rnd.uniform(-24, 24), rnd.uniform(8, 15)
                ld.polygon([(lx, ly - r), (lx + r * 0.7, ly), (lx, ly + r), (lx - r * 0.7, ly)], fill=rnd.randint(150, 255))
        if depth:
            for turn in ((0.5, -0.46) if depth % 2 else (0.56, 0.02, -0.52)):
                grow(x, y, a + turn + rnd.uniform(-0.12, 0.12), length * rnd.uniform(0.7, 0.82), thick * 0.62, depth - 1)
    grow(512, 1004, math.pi / 2, 262, 50, 5)
    core, wide, leaves = (ImageChops.lighter(m, m.transpose(Image.Transpose.FLIP_LEFT_RIGHT)) for m in (core, wide, leaves))
    img = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    for mask, blur, col, k in ((wide, 30, '#12C46A', 0.75), (leaves, 12, '#1FCB74', 1.0), (wide, 3, '#4BEA98', 0.8), (leaves, 0.8, '#C9FFDC', 1.0), (core, 1, '#F4FFE9', 1.0)):
        m = mask.filter(ImageFilter.GaussianBlur(blur)).point(lambda v, k=k: min(255, int(v * k)))
        layer = Image.new('RGBA', (s, s), (*rgb(col), 0))
        layer.putalpha(m)
        img.alpha_composite(layer)
    # nothing reaches the edge
    edge = Image.new('L', (s, s), 0)
    ImageDraw.Draw(edge).rounded_rectangle([34, 34, s - 34, s - 44], 200, fill=255)
    img.putalpha(ImageChops.multiply(img.getchannel('A'), edge.filter(ImageFilter.GaussianBlur(16))))
    save(img.resize((440, 440), Image.LANCZOS), 'tree', 50)


SHARED = {'rough': rough, 'claw': mount, 'gear': gear, 'anvil': anvil, 'tree': tree}

if __name__ == '__main__':
    wanted = [a for a in sys.argv[1:] if not a.startswith('--')] or [*STONES, *SHARED]
    for which in wanted:
        SHARED[which]() if which in SHARED else gem(which)
        print(which, flush=True)
