"""The skill stones, all in src/assets/skillgem/ and all in one pack:

gem_<skill>         a cut gem in a brass claw, at rest: this is what can be learned
gem_lit_<skill>     the same stone alight, without its claw: it lies exactly over the other and fades in with the ranks
gem_rough_<skill>   not open yet: rock in the outline of that gem, broken open: the gem glows inside, its symbol dark against the light
gem_claw            the gold mount of a mastered one
gem_anvil, gem_gear, gem_tree   the three mastery shows

    python art/skill_gems.py [--draft] [--out=DIR] [name ...]

--out=DIR puts the finished set aside; look at it, then copy it whole.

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

import crystals as C  # noqa: E402
import icons_lib as K  # noqa: E402
import rig  # noqa: E402

TAU = math.tau
DRAFT = '--draft' in sys.argv
rig.ASSETS = next((a[6:] for a in sys.argv if a.startswith('--out=')), rig.ASSETS)
OUT = 256
VIEW = 2.32
HUES = {  # deep, base, light
    'strike': ('#8E1F02', '#FF6A1A', '#FFC07A'),
    'fortune': ('#04552F', '#12C46A', '#9CF7C0'),
    'workshop': ('#0A3C8C', '#1FA6F2', '#A9E8FF'),
}

# six tones of the painted gem, from the heart of the shadow to the hottest light
STOPS = {
    'strike': ['#5E0C04', '#B92405', '#F4520C', '#FF8A1E', '#FFBE3E', '#FFF6DC'],
    'fortune': ['#013A2C', '#027A40', '#08C45C', '#34EA78', '#84FA9E', '#F6FFEC'],
    'workshop': ['#08205E', '#0C48A6', '#1888EC', '#38BAFF', '#84E0FF', '#F6FEFF'],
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


def stone(outline, centre, gem, seed, table=0.7, size=1.0, lit=0.0):
    """A cut gem from the front: few large crown facets with a light and a dark side, and a table through which the
    facets of the back are seen; `lit` (0..1) is how far it is alight. Light comes in at the upper left and gathers low on the right, as in a real stone."""
    outline = scaled(outline, size, centre)
    n = len(outline)
    if n >= 16:  # a brilliant: large kites from the girdle to a table with half as many corners, small triangles between
        m = n // 2
        top = scaled(outline[::2], table, centre)
        verts = [(x, 0.0, z) for x, z in outline] + [(x, -0.3, z) for x, z in top]
        verts += [(x, -0.17, z) for x, z in scaled(outline[1::2], (1 + table) / 2, centre)]
        faces = []
        for j in range(m):
            o, k = 2 * j, (j + 1) % m
            faces += [[o, n + m + j, n + j, n + m + j - 1 if j else n + 2 * m - 1], [n + j, n + m + j, n + k],
                      [o, o + 1, n + m + j], [o + 1, (o + 2) % n, n + m + j]]
    else:  # a step in the crown, then the table
        m = n
        top = scaled(outline, table, centre)
        verts = [(x, 0.0, z) for x, z in outline] + [(x, -0.3, z) for x, z in top] + [(x, -0.2, z) for x, z in scaled(outline, (1 + table) / 2 + 0.02, centre)]
        faces = []
        for j in range(n):
            k = (j + 1) % n
            faces += [[j, k, n + m + k, n + m + j], [n + m + j, n + m + k, n + k, n + j]]
    first, ring = n, len(verts)
    half = [((top[j][0] + top[(j + 1) % m][0]) / 2, (top[j][1] + top[(j + 1) % m][1]) / 2) for j in range(m)]
    verts += [(x, -0.3, z) for x, z in scaled(half, 0.62, centre)] + [(centre[0] + 0.05, -0.3, centre[1] - 0.06)]
    hub = len(verts) - 1
    for j in range(m):
        k = (j + 1) % m
        faces += [[first + j, first + k, ring + j], [first + k, ring + k, ring + j], [ring + j, ring + k, hub]]
    rnd = random.Random(seed)

    def paint(p, nrm, k):
        dx, dz = p.x - centre[0], p.z - centre[1]
        far = max(1e-6, math.hypot(dx, dz))
        side = (-0.62 * dx + 0.78 * dz) / far  # 1 towards the light, -1 away from it
        if nrm.y < -0.985:  # the table: the back facets, dark towards the light and bright away from it
            k = 0.27 - 0.2 * side * min(1, far / 0.4) + rnd.choice((-0.09, 0.0, 0.08))
            return k + 0.36 * lit
        k = 0.48 + 0.4 * side + (0.14 if side > 0.93 else 0.34 if side < -0.88 else 0.0) + rnd.choice((-0.1, -0.02, 0.05, 0.1))
        return k + 0.23 * lit

    return C.gem_obj(verts, faces, gem, seed=seed, bev=0.011, core=lambda v: 0.0, paint=paint, ridge=0.72 if lit else 0.5)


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
    K.tube(bend(outline, 1.03), 0.078, brass, cyclic=True)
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


def engrave(img, mask, stops, lit=False):
    """Sink the symbol into the table: a dark wall, a lit lower lip and a floor of cream. Alight, the floor is white-hot."""
    a = img.getchannel('A')
    pic = img.convert('RGB')
    deep, light = stops[0], stops[4]
    pool = Image.new('L', pic.size, 0)  # the light that has gathered low in the stone
    ImageDraw.Draw(pool).ellipse([470, 520, 850, 860], fill=255)
    pic = ImageChops.screen(pic, K._tint(ImageChops.multiply(pool.filter(ImageFilter.GaussianBlur(80)), a), rgb(stops[3]), 0.5))
    if lit:
        for blur, k in ((70, 0.9), (22, 0.7)):
            pic = ImageChops.screen(pic, K._tint(ImageChops.multiply(mask.filter(ImageFilter.GaussianBlur(blur)), a), rgb(stops[3]), k))
    wall = mask.filter(ImageFilter.MaxFilter(17)).filter(ImageFilter.GaussianBlur(2.5))
    pic = Image.composite(Image.new('RGB', pic.size, rgb(stops[1] if lit else K.mix(deep, '#1A0602', 0.3))), pic, wall.point(lambda v: int(v * 0.92)))
    lip = ImageChops.subtract(ImageChops.offset(wall, 7, 9), wall).filter(ImageFilter.GaussianBlur(2))
    pic = ImageChops.screen(pic, K._tint(ImageChops.multiply(lip, a), rgb(light), 0.8))
    soft = mask.filter(ImageFilter.GaussianBlur(1.2))
    if lit:
        fill = Image.new('RGB', pic.size, (255, 255, 250))
    else:
        ramp = Image.linear_gradient('L').resize(pic.size)
        fill = Image.composite(Image.new('RGB', pic.size, rgb(K.mix(light, '#FFFFFF', 0.5))), Image.new('RGB', pic.size, rgb(K.mix(light, '#FFFFFF', 0.8))), ramp)
        shade = ImageChops.subtract(soft, ImageChops.offset(soft, 11, 14)).filter(ImageFilter.GaussianBlur(5))
        fill = Image.composite(Image.new('RGB', pic.size, rgb(K.mix(stops[1], light, 0.5))), fill, shade.point(lambda v: min(255, int(v * 1.5))))
    pic = Image.composite(fill, pic, soft)
    pic.putalpha(a)
    return pic


def fade_out(mask, border):
    """Let a soft mask run out over the last `border` pixels on every side, so the edge of the picture never cuts it."""
    w, h = mask.size

    def ramp(n):
        near = [min(1.0, min(i, n - 1 - i) / border) for i in range(n)]
        return bytes(int(255 * t * t * (3 - 2 * t)) for t in near)
    across = Image.frombytes('L', (w, 1), ramp(w)).resize((w, h))
    down = Image.frombytes('L', (1, h), ramp(h)).resize((w, h))
    return ImageChops.multiply(ImageChops.multiply(mask, across), down)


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
    under.putalpha(fade_out(drop.filter(ImageFilter.GaussianBlur(18)).point(lambda v: int(v * 0.45)), 9 * k))
    under.alpha_composite(pic)
    for x, y, r in sparks:
        K.sparkle(under, x, y, r)
    out = under.resize((size, size), Image.LANCZOS)
    return out.filter(ImageFilter.UnsharpMask(radius=0.8, percent=50, threshold=1))


def uncut(path):
    """Stop when anything in a finished picture still shows on its outermost row or column."""
    a = Image.open(path).convert('RGBA').getchannel('A')
    w, h = a.size
    most = max(a.crop(box).getextrema()[1] for box in ((0, 0, w, 1), (0, h - 1, w, h), (0, 0, 1, h), (w - 1, 0, w, h)))
    if most > 3:
        raise SystemExit(f'{path} is cut off by its edge: alpha {most}')
    return path


def save(img, name, quality=74, limit=None):
    if DRAFT:
        where = os.path.join(os.environ['GEAR_SCRATCH'], name + '.png')
        img.save(where)
        return where
    if limit:
        return uncut(K.save_under(img, 'skillgem/gem_' + name, limit, 82))
    return uncut(K.save(img, 'skillgem/gem_' + name, quality=quality, alpha_quality=80))


def brass_pair():
    return rig.material('brass', '#FFC24A', metal=1.0, rough=0.2, coat=0.4, emit='#FFB030', emit_strength=0.1), rig.material('brassdark', '#A8620C', metal=1.0, rough=0.34)


def outline_of(name):
    outline = STONES[name][1]
    return outline[::-1] if K._area2(outline) < 0 else outline


def symbol(name, size=1.0):
    _, _, centre, k, _ = STONES[name]
    pen = Pen(1024, centre[0], centre[1], k * size)
    globals()['s_' + name](pen)
    return pen.img


def hold_out():
    m = bpy.data.materials.new('holdout')
    m.use_nodes = True
    n = m.node_tree.nodes
    m.node_tree.links.new(n.new('ShaderNodeHoldout').outputs[0], n['Material Output'].inputs['Surface'])
    return m


def cut_out(lit, name, claws=False, size=1.0):
    """One stone, engraved; with its claws, or with nothing where they stand in front of it."""
    branch, _, centre, _, holds = STONES[name]
    outline, stops = outline_of(name), STOPS[branch]
    start()
    if claws or lit:
        claw(outline, holds, *(brass_pair() if claws else (hold_out(), hold_out())))
    stone(outline, centre, C.Gem('jewel', stops[2], stops[4], stops=stops, clear=0.12 if lit else 0.3, gloss=0.8), len(name) + 3, size=size, lit=lit)
    return engrave(shoot(), symbol(name, size), stops, lit)


def gem(name):
    save(finish(cut_out(False, name, claws=True)), name, limit=13500)


def alight(name):
    """No outline, no shadow, no claw: it is only ever seen on top of gem_<name>."""
    img = cut_out(True, name)
    a = img.getchannel('A')
    pic = K.grade(img, sat=1.1, contrast=1.02, bright=1.04)
    pic.putalpha(a.filter(ImageFilter.GaussianBlur(2)))
    save(pic.resize((OUT, OUT), Image.LANCZOS), 'lit_' + name, limit=7600)


ROCK = ['#2A150C', '#5C3A26', '#94694A', '#C99C72', '#F0CDA0', '#FFF3DC']  # walnut: the dark side ... the warm light


def ember(name):
    """What glows inside a rock: the cut gem with a burning heart, and its symbol dark against that light. An open gem
    is the other way round (a pale symbol in a deep stone), so the two are never taken for each other."""
    branch, _, centre, _, _ = STONES[name]
    stops = STOPS[branch]
    start()
    stone(outline_of(name), centre, C.Gem('jewel', stops[2], stops[4], stops=stops, clear=0.3, gloss=0.6), len(name) + 3, lit=0.4)
    img = shoot()
    f = 1024 / VIEW
    cx, cy = 512 + centre[0] * f, 512 - centre[1] * f
    pic = img.convert('RGB')
    for r, blur, col, k in ((0.5, 80, stops[3], 0.4), (0.4, 60, stops[4], 0.72)):
        heart = Image.new('L', pic.size, 0)
        ImageDraw.Draw(heart).ellipse([cx - r * f, cy - r * f, cx + r * f, cy + r * f], fill=255)
        pic = Image.composite(Image.new('RGB', pic.size, rgb(col)), pic, heart.filter(ImageFilter.GaussianBlur(blur)).point(lambda v, k=k: int(v * k)))
    mask = symbol(name, 0.94)
    lip = ImageChops.subtract(ImageChops.offset(mask, 7, 9), mask).filter(ImageFilter.GaussianBlur(2))
    pic = ImageChops.screen(pic, K._tint(lip, rgb(stops[5]), 0.8))
    dark, less = (Image.new('RGB', pic.size, rgb(h)) for h in (K.mix(stops[0], '#1A0602', 0.35), K.mix(stops[0], stops[1], 0.4)))
    floor = Image.composite(less, dark, Image.linear_gradient('L').resize(pic.size))
    pic = Image.composite(floor, pic, mask.filter(ImageFilter.GaussianBlur(1.2)))
    pic.putalpha(img.getchannel('A'))
    return K.grade(pic, sat=1.3, contrast=1.08, bright=1.0)


def rough(name):
    """Not open yet: walnut rock grown round this gem, in its outline. The front has broken out: the gem glows through
    the hole, and its light lies on the broken edge."""
    branch, _, centre, _, _ = STONES[name]
    stops = STOPS[branch]
    inside = ember(name)
    start()
    outline = outline_of(name)
    rnd = random.Random(sum(map(ord, name)))
    rim = K._densify(outline, 0.62) if len(outline) < 14 else outline[::2]
    n = len(rim)
    at = [math.atan2(z - centre[1], x - centre[0]) for x, z in rim]
    chips = [min(range(n), key=lambda i: abs(math.remainder(at[i] - a, TAU))) for a in (-0.75, 1.9)]  # low right, high left
    rows = [[], [], [], [], []]
    for i, (x, z) in enumerate(rim):
        c, s = math.cos(at[i]), math.sin(at[i])
        far = math.hypot(x - centre[0], z - centre[1])
        broken = i in chips
        r = far + rnd.uniform(0.08, 0.13) - (0.08 if broken else 0.0)
        while max(abs(centre[0] + c * r), abs(centre[1] + s * r)) > 1.09:  # the picture ends at 1.16
            r -= 0.01
        hole = far * ((0.79, 0.7)[i % 2] + rnd.uniform(-0.03, 0.03)) + (0.05 if broken else 0.0)
        t = rnd.uniform(0.35, 0.7)
        for row, k, y in ((rows[0], r - 0.03, 0.16), (rows[1], r, -0.02 - (0.1 if broken else 0.0)),
                          (rows[2], hole + (r - hole) * t, -0.36 + rnd.uniform(-0.1, 0.08)),
                          (rows[3], hole, -0.4 + rnd.uniform(-0.06, 0.06)), (rows[4], hole * 0.9, -0.1)):
            row.append((centre[0] + c * k, y, centre[1] + s * k))
    verts = [p for row in rows for p in row]

    def strip(a, b):
        out = []
        for i in range(n):
            j = (i + 1) % n
            q = [a * n + i, a * n + j, b * n + j, b * n + i]
            out += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] if i % 2 else [[q[0], q[1], q[3]], [q[1], q[2], q[3]]]
        return out

    def planes(p, nrm, k):
        return 0.5 - 0.5 * nrm.x + 0.52 * nrm.z + rnd.choice((-0.08, 0.0, 0.08))
    C.gem_obj(verts, strip(0, 1) + strip(1, 2) + strip(2, 3), C.Gem('rock', ROCK[2], ROCK[4], stops=ROCK, clear=0.0, gloss=0.15, rough=0.6),
              seed=5, bev=0.012, core=lambda v: 0.0, paint=planes, ridge=0.36)
    shell = shoot()
    f = 1024 / VIEW

    def flat(row, k=1.0):
        m = Image.new('L', shell.size, 0)
        ImageDraw.Draw(m).polygon([(512 + (centre[0] + (x - centre[0]) * k) * f, 512 - (centre[1] + (z - centre[1]) * k) * f) for x, _, z in row], fill=255)
        return m
    hole = flat(rows[3])
    # grain, so that it is stone and not a second gem
    grain = Image.effect_noise((256, 256), 90).resize(shell.size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(2)).point(lambda v: 218 + v * 37 // 255)
    face = ImageChops.multiply(shell.convert('RGB'), Image.merge('RGB', (grain,) * 3))
    # the light of the gem lies on the rock next to the hole
    for blur, col, k in ((60, stops[2], 0.75), (20, stops[3], 0.75)):
        face = ImageChops.screen(face, K._tint(hole.filter(ImageFilter.GaussianBlur(blur)), rgb(col), k))
    # the broken edge itself: a band as bright as the light behind it, darker towards the light above
    edge = ImageChops.subtract(hole, flat(rows[4]))
    seen = Image.new('RGB', shell.size, rgb(stops[0]))
    seen.paste(inside.convert('RGB'), (0, 0), inside.getchannel('A'))
    seen = Image.composite(Image.new('RGB', shell.size, rgb(K.mix(stops[2], ROCK[4], 0.35))), seen, edge.filter(ImageFilter.GaussianBlur(1.5)))
    shade = ImageChops.offset(ImageChops.invert(hole), 22, 28).filter(ImageFilter.GaussianBlur(14))
    seen = Image.composite(Image.new('RGB', shell.size, rgb(K.mix(stops[1], ROCK[0], 0.4))), seen, shade.point(lambda v: int(v * 0.8)))
    face.putalpha(shell.getchannel('A'))
    out = seen
    out.putalpha(hole)
    out.alpha_composite(face)
    # a thin bright line where the rock broke
    line = ImageChops.subtract(hole.filter(ImageFilter.MaxFilter(13)), hole).filter(ImageFilter.GaussianBlur(1.5))
    pale = Image.new('RGBA', out.size, (*rgb(K.mix(ROCK[5], stops[4], 0.45)), 0))
    pale.putalpha(ImageChops.multiply(line, Image.linear_gradient('L').resize(out.size).point(lambda v: 110 + v * 145 // 255)))
    out.alpha_composite(pale)
    save(finish(out, sat=1.12), 'rough_' + name, limit=9800)


def diamond(x, z, r, y, seed, stops=('#5C86B8', '#9CC4E8', '#DCEFFF', '#F6FCFF', '#FFFFFF', '#FFFFFF')):
    """One small set stone, eight-sided, with its own light and dark side."""
    outline = K.ngon(8, r, TAU / 16, x, z)
    verts = [(a, y, b) for a, b in outline] + [(x + (a - x) * 0.55, y - r * 0.6, z + (b - z) * 0.55) for a, b in outline]
    faces = [[i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i] for i in range(8)] + [list(range(8, 16))]
    C.gem_obj(verts, faces, C.Gem('small', stops[2], stops[4], stops=list(stops), clear=0.15), seed=seed, bev=0.0, core=lambda v: 0.0,
              paint=lambda p, nrm, k: 0.5 - 0.62 * nrm.x + 0.5 * nrm.z)


def mount():
    """The mastered setting: a sun of gold behind the stone, with a ring of beads and twelve small stones."""
    start(2.3)
    g = rig.material('gold', '#FFC52E', metal=1.0, rough=0.17, coat=0.5, emit='#FFAE1E', emit_strength=0.16)
    pale = rig.material('palegold', '#FFE28A', metal=1.0, rough=0.14, coat=0.5, emit='#FFD060', emit_strength=0.2)
    deep = rig.material('golddeep', '#8A3E08', metal=0.85, rough=0.36, emit='#7A2E04', emit_strength=0.12)
    n = 12
    K.extrude(K.circle(0.9, n=96), 0.12, deep, y=0.16, bev=0.02)
    for i in range(n):  # a leaf of gold with a stone set in it, and a bead where two leaves meet
        a = (i + 0.5) / n * TAU + TAU / 4
        c, s = math.cos(a), math.sin(a)
        leaf = [(0.66, -0.13), (0.8, -0.215), (0.93, -0.2), (1.02, -0.12), (1.09, 0.0), (1.02, 0.12), (0.93, 0.2), (0.8, 0.215), (0.66, 0.13)]
        K.extrude([(r * c - t * s, r * s + t * c) for r, t in leaf], 0.12, g, y=0.06, bev=0.045)
        K.ring((c * 0.9, -0.01, s * 0.9), 0.108, 0.028, pale)
        diamond(c * 0.9, s * 0.9, 0.105, -0.01, i)
        b = i / n * TAU + TAU / 4
        K.ball((math.cos(b) * 0.965, -0.02, math.sin(b) * 0.965), 0.052, pale)
    K.ring((0, -0.03, 0), 0.72, 0.05, pale)
    # the plate behind the stone: thin gold cut into fine rays, so no cut leaves a dark gap in the round wreath
    plate = rig.material('plate', '#F2A21C', metal=0.9, rough=0.3, emit='#E8920C', emit_strength=0.22)
    m = 72
    ray = [(math.cos(i / m * TAU) * r, 0.02 - (0.022 if i % 2 else 0.0), math.sin(i / m * TAU) * r) for r in (0.1, 0.71) for i in range(m)]
    K.mesh(ray, [[i, (i + 1) % m, m + (i + 1) % m, m + i] for i in range(m)], plate, bev=0.0)
    save(finish(shoot(), sparks=((0.17, 0.2, 0.06),)), 'claw', limit=14800)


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
    save(finish(shoot(), size=320), 'gear', limit=12500)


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
    img.putalpha(fade_out(ImageChops.multiply(img.getchannel('A'), edge.filter(ImageFilter.GaussianBlur(16))), 24))
    save(img.resize((336, 336), Image.LANCZOS), 'tree', limit=30000)


SHARED = {'claw': mount, 'gear': gear, 'anvil': anvil, 'tree': tree}

if __name__ == '__main__':
    wanted = [a for a in sys.argv[1:] if not a.startswith('--')] or [k + n for n in STONES for k in ('', 'lit_', 'rough_')] + [*SHARED]
    for which in wanted:
        if which in SHARED:
            SHARED[which]()
        else:
            kind, name = which.split('_') if '_' in which else ('', which)
            {'': gem, 'lit': alight, 'rough': rough}[kind](name)
        print(which, flush=True)
