"""The version 7 rocks. Kept only because intro.py and lagoon.py still build on them: the rocks of the
game come from geodes.py. Do not run this file.

3D-rendered geodes: eight places x (common, rare, epic, mythic, golden), one opened half per
place, a neutral crystal burst and the overlays of the special rocks. Also writes
src/render/geodeMeta.ts (silhouettes, veins, windows, glint spots, cut-face and armour shapes) so
the live effects line up with the pictures.

    python art/geodes.py                     # everything
    python art/geodes.py 1 4                 # places 1 and 4
    python art/geodes.py 2:epic 3:half burst # single sprites
    python art/geodes.py armor studded twin  # special-rock overlays
"""
import fcntl
import json
import math
import os
import re
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rig  # noqa: E402

SIZE = 512
VIEW = 2.6
TILT = math.radians(12.0)
TOP = 1.55          # canvas units above the geode centre covered by the sprite
FLOOR = 0.82        # the resting line, in radii below the centre
RARITIES = ['common', 'rare', 'epic', 'mythic', 'golden']
SCALE = [0.91, 0.93, 0.94, 0.95, 0.96, 0.97, 0.98, 0.99]
META_PATH = os.path.join(rig.ROOT, 'src', 'render', 'geodeMeta.ts')
UP = np.array([0.0, math.sin(TILT), math.cos(TILT)])   # screen-up in world space
TOCAM = np.array([0.0, -math.cos(TILT), math.sin(TILT)])


# ====================================================================== noise
_perm = np.random.RandomState(7).permutation(256)
_PERM = np.concatenate([_perm, _perm, _perm])
_GRAD = np.array([(1, 1, 0), (-1, 1, 0), (1, -1, 0), (-1, -1, 0), (1, 0, 1), (-1, 0, 1), (1, 0, -1), (-1, 0, -1),
                  (0, 1, 1), (0, -1, 1), (0, 1, -1), (0, -1, -1), (1, 1, 0), (-1, 1, 0), (0, -1, 1), (0, -1, -1)],
                 float)


def noise(p, freq=1.0, seed=0):
    q = p * freq + seed * 17.31
    i = np.floor(q).astype(np.int64)
    f = q - i
    i &= 255
    u = f * f * f * (f * (f * 6 - 15) + 10)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = _PERM[_PERM[_PERM[i[:, 0] + dx] + i[:, 1] + dy] + i[:, 2] + dz] & 15
                g = _GRAD[h]
                v = (g[:, 0] * (f[:, 0] - dx) + g[:, 1] * (f[:, 1] - dy) + g[:, 2] * (f[:, 2] - dz))
                w = (u[:, 0] if dx else 1 - u[:, 0]) * (u[:, 1] if dy else 1 - u[:, 1]) * (u[:, 2] if dz else 1 - u[:, 2])
                out = out + v * w
    return out


def fbm(p, freq=1.0, octaves=4, seed=0, gain=0.5):
    total, amp = 0, 1.0
    for o in range(octaves):
        total = total + amp * noise(p, freq * 2 ** o, seed + o * 3)
        amp *= gain
    return total


def voronoi(p, freq=1.0, seed=0, stretch=(1, 1, 1)):
    """F1, F2 and a random 0..1 id (and second id) of the nearest cell."""
    q = p * np.array(stretch) * freq + seed * 9.7
    base = np.floor(q).astype(np.int64)
    n = len(p)
    f1 = np.full(n, 9.0)
    f2 = np.full(n, 9.0)
    cid = np.zeros(n, np.int64)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = base + (dx, dy, dz)
                h = _PERM[_PERM[_PERM[c[:, 0] & 255] + (c[:, 1] & 255)] + (c[:, 2] & 255)]
                pt = c + np.stack([_PERM[h + 11], _PERM[h + 47], _PERM[h + 101]], 1) / 255.0
                d = np.sqrt(((q - pt) ** 2).sum(1))
                closer = d < f1
                f2 = np.where(closer, f1, np.minimum(f2, d))
                cid = np.where(closer, _PERM[h + 191] * 256 + _PERM[h + 23], cid)
                f1 = np.where(closer, d, f1)
    a = _PERM[cid % 512] / 255.0
    b = _PERM[(cid // 7 + 31) % 512] / 255.0
    return f1, f2, a, b


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def col(hex_color):
    h = hex_color.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def mix(a, b, t):
    t = np.asarray(t)
    if t.ndim == 1:
        t = t[:, None]
    return a * (1 - t) + b * t


def normalize(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


# ====================================================================== rock bodies
class Paint:
    """Per-vertex colour, roughness, metalness and glow (sRGB until upload)."""

    def __init__(self, n, color, rough=0.45, metal=0.0):
        self.col = np.tile(col(color), (n, 1))
        self.rough = np.full(n, rough)
        self.metal = np.full(n, metal)
        self.emit = np.zeros((n, 3))

    def put(self, mask, color=None, rough=None, metal=None, emit=None, strength=1.0):
        m = np.clip(mask, 0, 1)
        if color is not None:
            c = color if isinstance(color, np.ndarray) and color.ndim == 2 else col(color) if isinstance(color, str) else color
            self.col = mix(self.col, c, m)
        if rough is not None:
            self.rough = self.rough * (1 - m) + rough * m
        if metal is not None:
            self.metal = self.metal * (1 - m) + metal * m
        if emit is not None:
            c = col(emit) if isinstance(emit, str) else emit
            self.emit = np.maximum(self.emit, c * (m * strength)[:, None])


# half-extents (x, y, z) and superellipsoid exponent
BODY = [
    (1.01, 0.84, 0.82, 2.05), (0.95, 0.82, 0.88, 2.35), (0.97, 0.84, 0.87, 2.2), (0.93, 0.80, 0.90, 2.0),
    (0.93, 0.82, 0.84, 2.1), (0.95, 0.82, 0.90, 1.95), (0.94, 0.84, 0.90, 2.15), (0.94, 0.84, 0.86, 1.95),
]


def body_radius(tier, d):
    a, b, c, e = BODY[tier - 1]
    s = (np.abs(d[:, 0] / a) ** e + np.abs(d[:, 1] / b) ** e + np.abs(d[:, 2] / c) ** e) ** (-1 / e)
    # lopsided, so no two places share a silhouette
    lean = 1 + 0.07 * noise(d, 1.15, tier * 5 + 1) - 0.035 * d[:, 2] * d[:, 0] * (1 if tier % 2 else -1)
    return s * lean * SCALE[tier - 1]


# ---------- sculpted facets: the stone is chiselled by planes, so it has crisp faces and lit ridges
#          count, cut depth (lo, hi), normal jitter, stretch, ridge light, ridge colour, lump noise kept
FACETS = {
    1: (24, 0.88, 0.975, 0.22, (1, 1, 1.25), 0.42, '#FFF6E6', 0.4),
    2: (30, 0.86, 0.965, 0.28, (1, 1, 0.55), 0.65, '#B9CCF2', 0.35),
    3: (26, 0.86, 0.965, 0.22, (0.85, 0.85, 1.6), 0.6, '#FFE9B0', 0.5),
    4: (36, 0.81, 0.955, 0.34, (1.3, 1.1, 0.6), 0.85, '#D9B8FF', 0.3),
    5: (38, 0.84, 0.96, 0.30, (1, 1, 1), 0.85, '#E8FBFF', 0.3),
    6: (30, 0.80, 0.955, 0.34, (1, 1, 0.8), 0.8, '#A98CFF', 0.25),
    7: (32, 0.905, 0.945, 0.0, (1, 1, 1), 0.95, '#FFD24A', 0.15),
    8: (30, 0.84, 0.96, 0.30, (1, 1, 1), 0.75, '#A8B0FF', 0.45),
}
_PLANES = {}


def facet_planes(tier):
    if tier not in _PLANES:
        count, lo, hi, jitter, stretch = FACETS[tier][:5]
        rs = np.random.RandomState(1000 + tier)
        i = np.arange(count) + 0.5
        z = 1 - 2 * i / count
        a = i * 2.399963 + tier
        nrm = np.stack([np.cos(a) * np.sqrt(1 - z * z), np.sin(a) * np.sqrt(1 - z * z), z], 1)
        if tier == 7:  # cut like a jewel: the faces of an icosidodecahedron, turned a little
            g = (1 + 5 ** 0.5) / 2
            v = [(0, s, t * g) for s in (-1, 1) for t in (-1, 1)]
            ico_v = v + [(y, z_, x) for x, y, z_ in v] + [(z_, x, y) for x, y, z_ in v]
            dod = [(x, y, z_) for x in (-1, 1) for y in (-1, 1) for z_ in (-1, 1)]
            w = [(0, s / g, t * g) for s in (-1, 1) for t in (-1, 1)]
            dod += w + [(y, z_, x) for x, y, z_ in w] + [(z_, x, y) for x, y, z_ in w]
            c, sn = math.cos(0.21), math.sin(0.21)
            nrm = normalize(np.array(ico_v + dod, float)) @ np.array([[c, -sn, 0], [sn, c, 0], [0, 0, 1]])
        nrm = normalize((nrm + rs.normal(size=nrm.shape) * jitter) * np.array(stretch))
        h = body_radius(tier, nrm) * rs.uniform(lo, hi, len(nrm))
        _PLANES[tier] = (nrm, h, rs.uniform(0.8, 1.22, len(nrm) + 1))
    return _PLANES[tier]


def chisel(tier, d):
    """Radius after the cuts, the face each direction lies on and how close it is to a ridge."""
    nrm, h, _ = facet_planes(tier)
    r = body_radius(tier, d)
    dots = d @ nrm.T
    t = np.where(dots > 0.3, h / np.maximum(dots, 0.3), 9.0)
    allt = np.concatenate([r[:, None], t], 1)
    two = np.argpartition(allt, 1, axis=1)[:, :2]
    val = np.take_along_axis(allt, two, 1)
    first = np.argmin(val, 1)
    face = two[np.arange(len(d)), first]
    gap = np.abs(val[:, 0] - val[:, 1])
    return val.min(1), face, 1 - smooth(0.004, 0.03, gap)


def rock(tier, d):
    """Surface points and paint for unit directions d."""
    n = len(d)
    radius, face, edge_m = chisel(tier, d)
    base = d * radius[:, None]
    p = base.copy()
    disp = 0.085 * fbm(d, 1.35, 3, tier)          # big lumps
    fine = 0.012 * fbm(base, 9.0, 3, tier + 5)     # grain
    z = base[:, 2]
    if tier == 1:  # water-worn river stone with quartz bands, mica and moss
        paint = Paint(n, '#8792A8', rough=0.34)
        warm = smooth(-0.35, 0.55, fbm(base, 1.7, 4, 11))
        paint.put(warm, '#C3A58C')
        paint.put(smooth(0.05, 0.5, fbm(base, 2.6, 3, 12)), '#5E6A86')
        warp = 0.16 * fbm(base, 2.2, 4, 3)
        s = z * 0.95 + base[:, 0] * 0.42 + warp
        for centre, w, c in ((-0.14, 0.055, '#F6EFE2'), (-0.27, 0.018, '#E9DCC8'), (0.28, 0.022, '#F6EFE2'),
                             (-0.52, 0.04, '#565E78'), (0.06, 0.012, '#4E5672')):
            m = 1 - smooth(w * 0.55, w, np.abs(s - centre))
            paint.put(m, c, rough=0.18)
            fine = fine + m * 0.009
        f1, _, a, b = voronoi(base, 17, 2)
        paint.put((f1 < 0.3) & (a > 0.72), '#3A3E55')
        paint.put((f1 < 0.26) & (a < 0.16), '#FFF4DD', rough=0.12, metal=0.85)
        pf1, _, pa, _ = voronoi(base, 7, 5)
        pit = (1 - smooth(0.12, 0.3, pf1)) * (pa > 0.8)
        disp = disp - pit * 0.02
        paint.put(pit * 0.6, '#444A60')
        moss = smooth(0.0, 0.12, d[:, 2] - 0.58 + 0.45 * fbm(base, 2.4, 4, 21) + 0.1 * d[:, 0] * -1)
        disp = disp * 0.8 + 0.035 * fbm(d, 2.4, 3, 33)
        tuft, _, ta, _ = voronoi(base + 0.03 * fbm(base, 12, 2, 2)[:, None], 34, 8)
        green = mix(col('#255E16'), col('#6FB224'), smooth(-0.45, 0.45, fbm(base, 4.5, 4, 4)))
        green = mix(green, col('#C4E84A'), smooth(0.25, 0.55, 0.45 - tuft) * (ta > 0.45))
        paint.put(moss, green, rough=0.9, metal=0.0)
        disp = disp + moss * (0.022 + 0.03 * (1 - smooth(0.1, 0.8, tuft)) + 0.012 * fbm(base, 11, 2, 6))
    elif tier == 2:  # basalt: interlocking columns, amber in the joints
        warp = 0.14 * np.stack([noise(base, 2.0, s) for s in (1, 2, 3)], 1)
        f1, f2, a, b = voronoi(base + warp, 2.7, 4, (1.15, 1.15, 0.38))
        edge = 1 - smooth(0.02, 0.16, f2 - f1)
        disp = disp * 0.5 + (a - 0.5) * 0.17 - edge * 0.075
        paint = Paint(n, '#3C4A6C', rough=0.36, metal=0.15)
        paint.put(a > 0.62, '#54668E')
        paint.put(a < 0.3, '#2A3454')
        paint.put(smooth(0.05, 0.55, fbm(base, 5, 4, 2)) * 0.75, '#7C8EB8')
        paint.put((1 - smooth(0.05, 0.2, f2 - f1)) * 0.7, '#A9BBDF', rough=0.2)
        paint.put(1 - smooth(0.0, 0.07, f2 - f1), '#141226', rough=0.8)
        glowm = (1 - smooth(0.0, 0.04, f2 - f1)) * smooth(0.18, 0.4, fbm(base, 1.6, 3, 9))
        paint.put(glowm, '#FFB020', rough=0.3, emit='#FF9A10', strength=1.1)
        vf, _, va, _ = voronoi(base, 11, 6)
        hole = (1 - smooth(0.16, 0.3, vf)) * (va > 0.7)
        disp = disp - hole * 0.022
        paint.put(hole, '#171A30')
        lichen = smooth(0.3, 0.46, fbm(base, 3.2, 5, 14) + 0.26 * (d[:, 2] - 0.3))
        paint.put(lichen, mix(col('#C77A14'), col('#FFD24A'), smooth(-0.3, 0.6, fbm(base, 11, 3, 3))), rough=0.75, metal=0.0)
        disp = disp + lichen * 0.012
        fine = fine * 1.4
    elif tier == 3:  # sandstone: stacked sunlit strata with jade inclusions
        s = z + 0.14 * fbm(base, 1.5, 4, 8) + 0.17 * base[:, 0] - 0.05 * base[:, 1]
        t = s * 6.6 + 0.9 * np.sin(s * 7.3)
        layer = np.floor(t).astype(np.int64)
        frac = t - layer
        pal = np.array([col(c) for c in ('#E2862C', '#FFC266', '#A9421A', '#FFE2A8', '#CE6420', '#F4A03E', '#832F16', '#FFD083')])
        rnd = np.random.RandomState(3).rand(64)
        idx = (layer + 32) % 64
        paint = Paint(n, '#E2862C', rough=0.55)
        paint.col = pal[(idx * 3 + idx // 5) % len(pal)].copy()
        paint.put(smooth(0.0, 0.5, noise(np.stack([s * 9, base[:, 0] * 0.5, base[:, 1] * 0.5], 1), 6, 2)) * 0.55, '#FFE7B4')
        groove = 1 - smooth(0.0, 0.13, np.minimum(frac, 1 - frac))
        disp = disp * 1.15 + (rnd[idx] - 0.5) * 0.06 - groove * 0.03 + 0.05 * fbm(base, 2.6, 4, 71)
        paint.put(groove * 0.8, '#5F2210')
        paint.put(smooth(0.82, 1.0, frac) * 0.6, '#FFF0C8')
        g1, _, ga, _ = voronoi(base, 30, 3)
        paint.put((g1 < 0.35) & (ga > 0.75), '#FFF3CC', rough=0.2)
        paint.put((g1 < 0.35) & (ga < 0.2), '#7A2E12')
        j1, _, ja, _ = voronoi(base + 0.08 * fbm(base, 4, 3, 1)[:, None], 5.2, 12)
        jade = (1 - smooth(0.2, 0.3, j1)) * (ja > 0.79)
        paint.put(jade, mix(col('#0C8E6A'), col('#63F5C4'), smooth(-0.2, 0.5, fbm(base, 9, 3, 6))), rough=0.08, metal=0.35)
        paint.put(jade * 0.3, emit='#19C99A', strength=0.4)
        disp = disp + jade * 0.045 * (1 - smooth(0.0, 0.3, j1))
        hf, _, ha, _ = voronoi(base, 8.5, 17, (1, 1, 1.7))
        hole = (1 - smooth(0.14, 0.34, hf)) * (ha > 0.84)
        disp = disp - hole * 0.035
        paint.put(hole * 0.8, '#6A2A10')
    elif tier == 4:  # deep amethyst: splintered purple slate with lilac seams
        rot = np.array([[0.82, 0, -0.57], [0, 1, 0], [0.57, 0, 0.82]])
        q = base @ rot
        warp = 0.1 * np.stack([noise(base, 2.6, s) for s in (4, 5, 6)], 1)
        f1, f2, a, b = voronoi(q + warp, 3.0, 8, (1.5, 1.1, 0.55))
        edge = 1 - smooth(0.02, 0.2, f2 - f1)
        disp = disp * 0.6 + (a - 0.5) * 0.13 + (0.5 - f1) * 0.07 - edge * 0.04
        paint = Paint(n, '#453C5E', rough=0.3, metal=0.3)
        paint.put(a > 0.6, '#655A85')
        paint.put(a < 0.28, '#251D3C')
        stripes = noise(np.stack([q[:, 2] * 7 + fbm(base, 3, 3, 2), q[:, 0], q[:, 1]], 1), 1.6, 5)
        paint.put(smooth(0.18, 0.46, stripes) * 0.75, '#8155B8')
        paint.put((1 - smooth(0.02, 0.085, f2 - f1)) * 0.85, '#B8A6DA', rough=0.14)
        vein = 1 - smooth(0.012, 0.04, np.abs(fbm(base, 1.7, 4, 31)))
        paint.put(vein, '#F1C8FF', rough=0.1, emit='#D050FF', strength=0.7)
        g1, _, ga, _ = voronoi(base, 26, 9)
        paint.put((g1 < 0.28) & (ga > 0.82), '#F5E2FF', rough=0.08, metal=0.8)
    elif tier == 5:  # frost: glacial rock under a thick snow cap
        warp = 0.1 * np.stack([noise(base, 2.4, s) for s in (7, 8, 9)], 1)
        f1, f2, a, b = voronoi(base + warp, 3.1, 6)
        disp = disp * 0.6 + (a - 0.5) * 0.1 - (1 - smooth(0.02, 0.18, f2 - f1)) * 0.045
        paint = Paint(n, '#3D74B4', rough=0.24, metal=0.25)
        paint.put(a > 0.6, '#5C9BD6')
        paint.put(a < 0.3, '#24498A')
        paint.put(smooth(0.05, 0.45, fbm(base, 4.5, 4, 4)) * 0.7, '#8FD0F4')
        paint.put((1 - smooth(0.02, 0.09, f2 - f1)) * 0.8, '#D6F6FF', rough=0.1)
        ice = 1 - smooth(0.008, 0.035, np.abs(fbm(base, 1.9, 4, 41)))
        paint.put(ice, '#9FF4FF', rough=0.08, emit='#1FD8FF', strength=0.75)
        line = 0.47 + 0.24 * fbm(base, 2.6, 3, 15) + 0.09 * np.sin(np.arctan2(d[:, 0], -d[:, 1]) * 9)
        snow = smooth(-0.015, 0.035, d[:, 2] - line)
        lip = np.exp(-((d[:, 2] - line - 0.07) / 0.07) ** 2)
        paint.put(snow, mix(col('#6C9AD6'), col('#C9DEF8'), smooth(-0.35, 0.4, fbm(base, 3.6, 4, 2) + 0.5 * (d[:, 2] - 0.75))), rough=0.42, metal=0.05)
        g1, _, ga, _ = voronoi(base, 32, 2)
        paint.put(snow * ((g1 < 0.3) & (ga > 0.88)), '#FFFFFF', rough=0.05, metal=0.9)
        disp = disp * (1 - snow * 0.6) + snow * (0.07 + 0.05 * fbm(base, 4.2, 3, 1)) + lip * snow * 0.04
        fine = fine * (1 - snow * 0.8)
    elif tier == 6:  # obsidian: glassy conchoidal black rock split by lava
        warp = 0.09 * np.stack([noise(base, 3.0, s) for s in (10, 11, 12)], 1)
        f1, f2, a, b = voronoi(base + warp, 2.5, 3)
        ripple = np.sin(f1 * 34 + a * 6) * 0.008 * smooth(0.1, 0.5, f1)
        disp = disp * 0.6 + (a - 0.5) * 0.1 + (f1 - 0.55) * 0.13 + ripple
        paint = Paint(n, '#1B1230', rough=0.09, metal=0.35)
        paint.put(a > 0.62, '#2C1C52')
        paint.put(a < 0.3, '#0E0A18')
        paint.put(smooth(0.1, 0.5, fbm(base, 2.3, 4, 6)) * 0.6, '#3A2270')
        paint.put((1 - smooth(0.01, 0.06, f2 - f1)) * 0.75, '#8F74D8', rough=0.06, metal=0.6)
        l1, l2, la, _ = voronoi(base + 0.16 * np.stack([fbm(base, 2.5, 3, s) for s in (1, 2, 3)], 1), 1.75, 14)
        gap = l2 - l1
        lava = 1 - smooth(0.012, 0.085, gap)
        hot = 1 - smooth(0.0, 0.028, gap)
        cool = smooth(-0.35, 0.25, fbm(base, 1.4, 3, 27))
        disp = disp - (1 - smooth(0.0, 0.12, gap)) * 0.03
        paint.put(lava * cool, '#FF4A06', rough=0.6, metal=0.0, emit='#FF3D00', strength=0.95)
        paint.put(hot * cool, '#FFD860', emit='#FFC230', strength=1.0)
        g1, _, ga, _ = voronoi(base, 22, 4)
        paint.put((g1 < 0.22) & (ga > 0.9), '#FFD9A0', rough=0.05, metal=0.9)
    elif tier == 7:  # royal: polished imperial marble veined with gold
        warp = np.stack([fbm(base, 1.6, 4, s) for s in (13, 14, 15)], 1)
        marble = fbm(base + warp * 0.7, 2.0, 4, 16)
        paint = Paint(n, '#2C1450', rough=0.3, metal=0.1)
        paint.put(smooth(-0.25, 0.45, marble), '#57206A')
        paint.put(smooth(0.25, 0.65, fbm(base, 2.7, 4, 17)), '#170C30')
        cream = 1 - smooth(0.01, 0.09, np.abs(marble - 0.12))
        paint.put(cream * 0.55, '#C9A8E0', rough=0.2)
        gv = 1 - smooth(0.008, 0.028, np.abs(fbm(base + warp * 0.5, 1.5, 4, 44) + 0.02))
        paint.put(gv, '#FFC93C', rough=0.16, metal=1.0)
        g1, _, ga, _ = voronoi(base, 24, 6)
        paint.put((g1 < 0.26) & (ga > 0.85), '#FFE38A', rough=0.1, metal=1.0)
        disp = disp * 0.35 + gv * 0.014
        fine = fine * 0.2
    else:  # meteor: cratered starstone with violet fire in its craters
        rs = np.random.RandomState(8)
        paint = Paint(n, '#211F3E', rough=0.34, metal=0.65)
        paint.put(smooth(-0.3, 0.5, fbm(base, 2.1, 4, 18)), '#3A3A68')
        paint.put(smooth(0.05, 0.55, fbm(base, 3.3, 4, 19)), '#100E24')
        paint.put(smooth(0.25, 0.65, fbm(base, 1.6, 4, 61)) * 0.6, '#6A2F86')
        disp = disp * 0.9
        spots = [(-0.42, -0.72, 0.2, 0.4), (0.5, -0.6, -0.28, 0.3), (0.12, -0.5, 0.8, 0.27), (-0.75, -0.35, -0.42, 0.24),
                 (0.82, -0.3, 0.38, 0.22), (-0.3, -0.85, -0.55, 0.2)]
        spots += [(*v, 0.1 + rs.rand() * 0.1) for v in normalize(rs.normal(size=(20, 3)))]
        for cx, cy, cz, rad in spots:
            c = normalize(np.array([cx, cy, cz]))
            k = np.linalg.norm(d - c, axis=1) / rad + 0.12 * noise(base, 6, 3)
            bowl = np.clip(1 - k * k, 0, 1)
            rim = np.exp(-((k - 1.05) / 0.22) ** 2)
            disp = disp - bowl * rad * 0.24 + rim * rad * 0.13
            paint.put(rim * 0.8, '#8E92B8', rough=0.22)
            paint.put(smooth(0.0, 0.5, bowl), '#140C3A', rough=0.5)
            if rad > 0.19:
                core = smooth(0.45, 1.0, bowl + 0.2 * noise(base, 9, 5))
                paint.put(core * 0.9, '#C25CFF', emit='#A030FF', strength=0.9)
        crack = (1 - smooth(0.004, 0.022, np.abs(fbm(base, 1.8, 4, 51)))) * smooth(-0.1, 0.25, fbm(base, 1.3, 2, 52))
        paint.put(crack, '#7FE8FF', emit='#38C8FF', strength=0.8)
        g1, _, ga, _ = voronoi(base, 26, 11)
        paint.put((g1 < 0.24) & (ga > 0.84), '#E4F0FF', rough=0.08, metal=1.0)
        fine = fine * 1.5
    # sculpted facets: each face catches its own shade, ridges are worn bright, hollows sit dark
    _, _, _, _, _, ridge, ridge_col, keep = FACETS[tier]
    disp = disp * keep
    tint = facet_planes(tier)[2][face]
    paint.col = np.clip(paint.col * (1 + (tint - 1) * 1.15)[:, None], 0, 1)
    worn = edge_m * ridge * (0.65 + 0.35 * smooth(-0.3, 0.3, fbm(base, 5, 2, 90)))
    paint.put(worn, ridge_col, rough=0.12, metal=1.0 if tier == 7 else 0.3)
    if tier == 7:
        disp = disp + edge_m * 0.016
    if tier == 5:  # the snow cap lies over the cut faces: white, soft and with a proud lip
        paint.put(snow * 0.92, mix(col('#A9C6EE'), col('#FFFFFF'), smooth(-0.35, 0.4, fbm(base, 3.6, 4, 2))), rough=0.42,
                  metal=0.05)
        disp = disp + snow * 0.035 + lip * snow * 0.045
    # strata: fine sediment lines wandering round every stone
    s_ = base[:, 2] * 1.0 + base[:, 0] * 0.22 + 0.13 * fbm(base, 2.1, 3, tier + 80)
    band = np.sin(s_ * 34 + 2.5 * np.sin(s_ * 11))
    paint.col = np.clip(paint.col * (1 + 0.09 * smooth(0.3, 1.0, band) - 0.13 * smooth(0.55, 1.0, -band))[:, None], 0, 1)
    disp = disp - smooth(0.7, 1.0, -band) * 0.006 * keep
    # mineral speckle: dark grains, then bright metallic flecks
    s1, _, a1, _ = voronoi(base, 24, tier + 20)
    paint.put((s1 < 0.3) & (a1 > 0.83), paint.col * 0.45)
    s2, _, a2, _ = voronoi(base, 19, tier + 40)
    fleck = (s2 < 0.2) & (a2 > 0.9)
    paint.put(fleck, mix_hex(ridge_col, '#FFFFFF', 0.55), rough=0.05, metal=0.9)
    # shade the hollows and lift the ridges a little, so relief reads at small sizes
    rel = np.clip(disp * 4.2, -0.38, 0.26)
    paint.col = np.clip(paint.col * (1 + rel)[:, None], 0, 1)
    p = base * (1 + (disp + fine) / np.maximum(np.linalg.norm(base, axis=1), 0.3))[:, None]
    low = -0.7 * SCALE[tier - 1]
    p[:, 2] = np.where(p[:, 2] < low, low + (p[:, 2] - low) * 0.22, p[:, 2])
    return p, paint


# ====================================================================== mesh and material
def lin(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def mesh_object(name, verts, faces, attrs, mat, shade_smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    for key, data in attrs.items():
        a = me.attributes.new(key, 'FLOAT_COLOR', 'POINT')
        rgba = np.ones((len(verts), 4), np.float32)
        rgba[:, :3] = data
        a.data.foreach_set('color', rgba.ravel())
    if shade_smooth:
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    me.materials.append(mat)
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def painted(name, verts, faces, paint, mat, shade_smooth=True):
    attrs = {
        'col': lin(paint.col), 'pbr': np.stack([paint.rough, paint.metal, np.zeros(len(paint.rough))], 1),
        'emi': lin(paint.emit),
    }
    return mesh_object(name, verts, faces, attrs, mat, shade_smooth)


def surface_material(grain=0.35, coat=0.25, emit=2.0, bump_scale=38.0, coat_rough=0.1):
    """Principled material driven by the painted attributes plus per-pixel grain."""
    m = bpy.data.materials.new('surf')
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    p = N['Principled BSDF']

    def attr(name):
        a = N.new('ShaderNodeAttribute')
        a.attribute_name = name
        return a

    ac, ap, ae = attr('col'), attr('pbr'), attr('emi')
    coord = N.new('ShaderNodeTexCoord')
    speck = N.new('ShaderNodeTexNoise')
    speck.inputs['Scale'].default_value = bump_scale
    speck.inputs['Detail'].default_value = 3.0
    L.new(coord.outputs['Object'], speck.inputs['Vector'])
    mr = N.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value, mr.inputs['From Max'].default_value = 0.3, 0.7
    mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = 1 - grain * 0.75, 1 + grain * 0.6
    L.new(speck.outputs['Fac'], mr.inputs['Value'])
    mult = N.new('ShaderNodeVectorMath')
    mult.operation = 'SCALE'
    L.new(ac.outputs['Color'], mult.inputs[0])
    L.new(mr.outputs['Result'], mult.inputs['Scale'])
    L.new(mult.outputs['Vector'], p.inputs['Base Color'])
    sep = N.new('ShaderNodeSeparateColor')
    L.new(ap.outputs['Color'], sep.inputs[0])
    L.new(sep.outputs['Red'], p.inputs['Roughness'])
    L.new(sep.outputs['Green'], p.inputs['Metallic'])
    L.new(ae.outputs['Color'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = emit / 2.0
    p.inputs['Coat Weight'].default_value = coat
    p.inputs['Coat Roughness'].default_value = coat_rough
    bump = N.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.45 if grain > 0 else 0.0
    bump.inputs['Distance'].default_value = 0.02
    L.new(speck.outputs['Fac'], bump.inputs['Height'])
    L.new(bump.outputs['Normal'], p.inputs['Normal'])
    return m


def ico(subdiv):
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    bm.verts.ensure_lookup_table()
    v = np.array([p.co[:] for p in bm.verts])
    f = [[l.index for l in face.verts] for face in bm.faces]
    bm.free()
    return normalize(v), f


_ICO = {}


def sphere(subdiv):
    if subdiv not in _ICO:
        _ICO[subdiv] = ico(subdiv)
    return _ICO[subdiv]


# ====================================================================== crystals and trims
def basis(axis):
    w = normalize(np.asarray(axis, float))
    ref = np.array([0.0, 0.0, 1.0]) if abs(w[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
    u = normalize(np.cross(ref, w))
    return u, np.cross(w, u), w


class Crystals:
    """Many hexagonal points collected into one glossy mesh."""

    def __init__(self, seed=1):
        self.v, self.f, self.c, self.e, self.tips = [], [], [], [], []
        self.rs = np.random.RandomState(seed)

    def add(self, origin, axis, length, width, deep, pale, glow=0.2, sides=6, tip=True):
        u, v, w = basis(axis)
        rs = self.rs
        start = len(self.v)
        spin = rs.rand() * math.tau
        tip_h = min(length * 0.45, width * 2.1)
        levels = [(-0.12 * length, 0.82), (length * 0.42, 0.98), (length - tip_h, 1.0)]
        radii = [width * (0.84 + rs.rand() * 0.34) for _ in range(sides)]
        dc, pc = col(deep), col(pale)
        for li, (h, k) in enumerate(levels):
            for s in range(sides):
                a = spin + s * math.tau / sides
                pt = np.asarray(origin) + w * h + (u * math.cos(a) + v * math.sin(a)) * radii[s] * k
                self.v.append(pt)
                t = [0.0, 0.25, 0.68][li]
                facet = 0.78 + 0.44 * ((s * 5 + 1) % sides) / sides
                c = np.clip((dc * (1 - t) + pc * t) * facet, 0, 1)
                self.c.append(c)
                self.e.append(dc * (glow * (0.35 + t)))
        apex = np.asarray(origin) + w * length + u * width * (rs.rand() - 0.5) * 0.5
        self.v.append(apex)
        self.c.append(np.clip(pc * 1.08, 0, 1))
        self.e.append(pc * glow * 0.9)
        for li in range(2):
            for s in range(sides):
                a, b = start + li * sides + s, start + li * sides + (s + 1) % sides
                self.f.append([a, b, b + sides, a + sides])
        top = start + 2 * sides
        for s in range(sides):
            self.f.append([top + s, top + (s + 1) % sides, start + 3 * sides])
        if tip:
            self.tips.append(apex)

    def cluster(self, origin, axis, length, width, deep, pale, count, glow=0.2, spread=0.75):
        u, v, w = basis(axis)
        rs = self.rs
        self.add(origin, w, length, width, deep, pale, glow)
        for i in range(count - 1):
            a = i * math.tau / max(1, count - 1) + rs.rand() * 0.7
            side = u * math.cos(a) + v * math.sin(a)
            k = 0.4 + rs.rand() * 0.35
            ax = normalize(w + side * spread * (0.6 + rs.rand() * 0.6))
            self.add(np.asarray(origin) + side * width * 0.95, ax, length * k, width * (0.45 + k * 0.45), deep, pale,
                     glow, tip=k > 0.6)

    def build(self, name='xtal', metal=0.35, rough=0.07, bevel=0.009):
        if not self.v:
            return None
        n = len(self.v)
        paint = Paint(n, '#000000', rough=rough, metal=metal)
        paint.col = np.array(self.c)
        paint.emit = np.array(self.e)
        mat = surface_material(grain=0.0, coat=0.7, emit=1.7, coat_rough=0.03)
        obj = painted(name, self.v, self.f, paint, mat, shade_smooth=False)
        if bevel:
            mod = obj.modifiers.new('b', 'BEVEL')
            mod.width, mod.segments, mod.limit_method = bevel, 2, 'ANGLE'
        return obj


def tube(points, radius, paint_color, rough=0.14, metal=1.0, sides=8, name='tube', emit=None):
    """A round metal wire or band along points."""
    pts = np.asarray(points)
    n = len(pts)
    verts, faces = [], []
    for i in range(n):
        t = normalize(pts[min(n - 1, i + 1)] - pts[max(0, i - 1)])
        u, v, _ = basis(t)
        r = radius(i / (n - 1)) if callable(radius) else radius
        for s in range(sides):
            a = s * math.tau / sides
            verts.append(pts[i] + (u * math.cos(a) + v * math.sin(a)) * r)
    for i in range(n - 1):
        for s in range(sides):
            a, b = i * sides + s, i * sides + (s + 1) % sides
            faces.append([a, b, b + sides, a + sides])
    paint = Paint(len(verts), paint_color, rough=rough, metal=metal)
    if emit:
        paint.emit = np.tile(col(emit) * 0.5, (len(verts), 1))
    return painted(name, verts, faces, paint, surface_material(grain=0.0, coat=0.5, emit=1.2))


def ball(centre, radius, color, rough=0.05, metal=0.45, squash=1.0, axis=None, emit=0.1, rough_noise=0.0, seed=1):
    d, f = sphere(4)
    r = radius * (1 + rough_noise * fbm(d, 2.3, 3, seed))
    p = d * r[:, None]
    if axis is not None:
        u, v, w = basis(axis)
        p = (np.outer(p[:, 0], u) + np.outer(p[:, 1], v) + np.outer(p[:, 2] * squash, w))
    else:
        p = p * np.array([1, 1, squash])
    paint = Paint(len(d), color, rough=rough, metal=metal)
    paint.emit = np.tile(col(color) * emit, (len(d), 1))
    return painted('ball', p + np.asarray(centre), f, paint, surface_material(grain=rough_noise * 2, coat=0.6, emit=1.0))


def surf(tier, dirs):
    d = normalize(np.atleast_2d(np.asarray(dirs, float)))
    p, _ = rock(tier, d)
    return p


def screen_dir(deg, front=0.45):
    """Unit direction from a clock-face angle on screen (0 = right, 90 = up) and a lean to the viewer."""
    a = math.radians(deg)
    return normalize(np.array([math.cos(a), -front, math.sin(a)]))


def walk(rs, start, heading, steps, step, wobble=0.6):
    """A jagged path of unit directions across the sphere."""
    d = normalize(np.asarray(start, float))
    h = normalize(np.asarray(heading, float))
    out = [d]
    for i in range(steps):
        h = normalize(h - d * np.dot(h, d))
        side = np.cross(d, h)
        turn = (1 if i % 2 else -1) * (0.3 + rs.rand() * 0.7) * wobble
        move = h * math.cos(turn) + side * math.sin(turn)
        d = normalize(d + move * step * (0.7 + rs.rand() * 0.6))
        out.append(d)
    return out


def path_distance(d, path):
    """Chord distance to a path and the 0..1 position of the closest point along it."""
    best = np.full(len(d), 9.0)
    where = np.zeros(len(d))
    for i in range(len(path) - 1):
        a, b = path[i], path[i + 1]
        ab = b - a
        t = np.clip((d - a) @ ab / max(ab @ ab, 1e-9), 0, 1)
        dist = np.linalg.norm(d - (a + t[:, None] * ab), axis=1)
        m = dist < best
        best = np.where(m, dist, best)
        where = np.where(m, (i + t) / (len(path) - 1), where)
    return best, where


def vein_set(seed, rarity):
    """Paths that light up, from a hub on the front face out toward the rim."""
    rs = np.random.RandomState(seed)
    paths = []
    if rarity == 'rare':  # two long seams running right across the face
        width = 0.036
        for a, b in (((-0.95, -0.45, 0.22), (0.9, -0.55, 0.45)), ((-0.8, -0.65, -0.45), (0.95, -0.4, -0.12))):
            a, b = normalize(np.array(a)), normalize(np.array(b))
            line = []
            for i in range(10):
                t = i / 9
                q = normalize(a * (1 - t) + b * t + np.array([0, -0.55 * math.sin(math.pi * t), 0]))
                if 0 < i < 9:
                    q = normalize(q + np.array([0, 0, (1 if i % 2 else -1) * rs.uniform(0.04, 0.11)]))
                line.append(q)
            paths.append((line, width))
            at = line[int(rs.uniform(3, 6))]
            paths.append((walk(rs, at, (rs.uniform(-0.6, 0.6), 0, rs.choice([-1.0, 1.0])), 4, 0.12, 0.7), width * 0.65))
        return paths
    hub = normalize(np.array([rs.uniform(-0.26, 0.22), -1.0, rs.uniform(-0.22, 0.16)]))
    if rarity == 'epic':
        aims, width = [138, 34, 190, 344, 250, 96], 0.046
    else:
        aims, width = [135, 45, 185, 350, 235, 305], 0.044
    for deg in aims:
        a = math.radians(deg + rs.uniform(-22, 22))
        heading = np.array([math.cos(a), 0.0, math.sin(a)])
        start = hub + heading * 0.04
        main = walk(rs, start, heading, 7, 0.17, 0.95)
        paths.append((main, width))
        branch = main[3]
        side = normalize(np.cross(branch, heading)) * (1 if rs.rand() < 0.5 else -1)
        paths.append((walk(rs, branch, heading + side * 1.2, 3, 0.13, 0.7), width * 0.6))
    return paths


def project(p):
    """World points to canvas units (x right, y down, origin at the geode centre)."""
    p = np.atleast_2d(p)
    return np.stack([p[:, 0], -(p @ UP)], 1)


def radial_outline(pts2, count=56, centre=(0.0, 0.0)):
    rel = pts2 - np.array(centre)
    ang = np.arctan2(rel[:, 1], rel[:, 0])
    rad = np.hypot(rel[:, 0], rel[:, 1])
    idx = ((ang + math.pi) / math.tau * count).astype(int) % count
    best = np.zeros(count)
    np.maximum.at(best, idx, rad)
    a = (np.arange(count) + 0.5) / count * math.tau - math.pi
    return np.stack([centre[0] + np.cos(a) * best, centre[1] + np.sin(a) * best], 1)


# ====================================================================== dressings
def dress_tier(tier, x, shift):
    """The touches that belong to the place itself, worn by every rarity."""
    rs = np.random.RandomState(tier * 77)
    if tier == 1:  # small pebbles at its feet
        for i, (px, py, s, c) in enumerate([(-0.82, -0.52, 0.15, '#A99383'), (-0.6, -0.72, 0.09, '#7A88A6'),
                                            (0.8, -0.55, 0.12, '#8C96AC'), (0.99, -0.4, 0.07, '#CDBBA4')]):
            ball((px, py, -0.66 * SCALE[0] + s * 0.45 - 0.04), s, c, rough=0.3, metal=0.0, squash=0.68, emit=0.0,
                 rough_noise=0.14, seed=i + 3)
    if tier == 4:  # amethyst points pushing through the slate
        for deg, front, ln, w in ((116, 0.5, 0.29, 0.066), (335, 0.95, 0.23, 0.058), (212, 0.9, 0.2, 0.052)):
            d = screen_dir(deg, front)
            at = surf(4, d)[0]
            x.cluster(at * 0.97, normalize(d + np.array([0, 0, 0.35])), ln, w, '#7A22D0', '#F0C8FF', 6, glow=0.2)
    if tier == 5:  # icicles hanging from the snow cap
        for i in range(13):
            ang = -1.25 + i * 0.21 + rs.uniform(-0.04, 0.04)
            dirn = np.array([math.sin(ang), -math.cos(ang), 0.0])
            lat = 0.47 + 0.24 * fbm((dirn * 0.9)[None, :], 2.6, 3, 15)[0] + 0.09 * math.sin(math.atan2(dirn[0], -dirn[1]) * 9)
            d = normalize(dirn * math.sqrt(max(0.05, 1 - lat * lat)) + np.array([0, 0, lat + 0.02]))
            at = surf(5, d)[0]
            top = at - d * 0.012 + np.array([0, 0, 0.05])
            ln, w = 0.14 + rs.rand() * 0.2, 0.03 + rs.rand() * 0.016
            line = [top + np.array([0, -0.02 * k, -ln * k]) for k in np.linspace(0, 1, 9)]
            tube(line, lambda t: w * (1 - t) ** 0.8 + 0.003, '#BFEAFF', rough=0.06, metal=0.45, emit='#3AA8E8')
    if tier == 7:  # gold bands and set jewels
        for tilt, lift, seed in ((0.3, -0.04, 1),):
            a = np.linspace(-1.9, 1.9, 90)
            d = normalize(np.stack([np.sin(a), -np.cos(a), np.sin(a) * tilt + lift], 1))
            at = surf(7, d) + d * 0.006
            tube(at, 0.036, '#FFC23A', sides=10)
            for off in (-0.066, 0.066):
                d2 = normalize(d + np.array([0, 0, off]))
                tube(surf(7, d2) + d2 * 0.004, 0.011, '#FFE08A', sides=6)
        for deg, front, c, r in ((92, 0.7, '#E8163C', 0.1), (205, 0.8, '#1557E8', 0.075), (338, 0.8, '#12B868', 0.075)):
            d = screen_dir(deg, front)
            at = surf(7, d)[0]
            u, v, w = basis(d)
            ring = [at + d * 0.015 + (u * math.cos(t) + v * math.sin(t)) * r * 1.08 for t in np.linspace(0, math.tau, 40)]
            tube(ring, r * 0.22, '#FFC23A', sides=8)
            x.cluster(at - d * 0.02, d, r * 1.05, r * 0.82, c, mix_hex(c, '#FFFFFF', 0.6), 1, glow=0.18)


def mix_hex(a, b, t):
    c = col(a) * (1 - t) + col(b) * t
    return '#' + ''.join(f'{int(round(v * 255)):02X}' for v in c)


RARE_X = ('#0758E8', '#A8ECFF')
EPIC_X = ('#7B0FE0', '#FFB6FF')
PRISMS = [('#00A9E0', '#C8FBFF'), ('#E81C86', '#FFC9EC'), ('#FF8A00', '#FFF2A8'), ('#10B560', '#C6FFDC'),
          ('#7430F0', '#E2CCFF')]


def grow(x, tier, deg, front, lean, length, width, deep, pale, count, glow=0.22, sink=0.9):
    d = screen_dir(deg, front)
    at = surf(tier, d)[0]
    x.cluster(at * sink, screen_dir(lean, front * 0.6), length + float(np.linalg.norm(at)) * (1 - sink), width, deep,
              pale, count, glow=glow)


def dress_rarity(tier, rarity, x):
    rs = np.random.RandomState(tier * 31 + len(rarity))
    if rarity == 'rare':
        grow(x, tier, 46, 0.3, 54, 0.46, 0.098, *RARE_X, 5)
        grow(x, tier, 143, 0.2, 140, 0.36, 0.082, *RARE_X, 4)
        grow(x, tier, 334, 0.6, 352, 0.27, 0.066, *RARE_X, 3)
    elif rarity == 'epic':
        grow(x, tier, 56, 0.12, 62, 0.62, 0.14, *EPIC_X, 7, glow=0.26)
        grow(x, tier, 134, 0.18, 130, 0.52, 0.11, *EPIC_X, 6, glow=0.26)
        grow(x, tier, 97, -0.25, 96, 0.46, 0.095, '#4E12C8', '#DDB0FF', 4)
        grow(x, tier, 205, 0.55, 186, 0.34, 0.082, *EPIC_X, 5, glow=0.26)
        grow(x, tier, 340, 0.55, 356, 0.32, 0.078, *EPIC_X, 5, glow=0.26)
    elif rarity == 'mythic':
        crown = [(90, 0.7, 0.14, 0), (67, 0.53, 0.108, 1), (113, 0.53, 0.108, 2), (46, 0.45, 0.092, 3),
                 (134, 0.45, 0.092, 4)]
        for deg, ln, w, k in crown:
            grow(x, tier, deg, 0.05, deg + (deg - 90) * 0.12, ln, w, *PRISMS[k], 3, glow=0.3, sink=0.92)
        grow(x, tier, 90, 0.42, 90, 0.3, 0.085, '#F08C00', '#FFF6B0', 5, glow=0.35)
        grow(x, tier, 194, 0.45, 172, 0.38, 0.085, *PRISMS[0], 5, glow=0.3)
        grow(x, tier, 346, 0.45, 8, 0.38, 0.085, *PRISMS[1], 5, glow=0.3)
        # floating splinters
        for i, deg in enumerate((162, 20, 32, 150)):
            d = screen_dir(deg, 0.1)
            r = 1.12 + 0.05 * (i % 2)
            at = np.array([d[0] * r, -0.1, d[2] * r * 0.95])
            ax = (rs.uniform(-0.4, 0.4), 0, 1)
            x.add(at, ax, 0.14, 0.038, *PRISMS[(i + 2) % 5], glow=0.45)
        # gold claws cradling the crown
        for deg in (58, 79, 101, 122):
            path = []
            for k in np.linspace(0, 1, 16):
                a = deg + (deg - 90) * 0.25 * (1 - k)
                d = screen_dir(a, 0.95 - 0.55 * k)
                path.append(surf(tier, d)[0] * (1.012 + 0.04 * k * k))
            tube(path, lambda t: 0.036 * (1 - t * 0.75), '#FFC02C', sides=8)
        # a jewelled gold girdle
        a = np.linspace(-1.8, 1.8, 100)
        d = normalize(np.stack([np.sin(a), -np.cos(a), -0.4 + 0.05 * np.cos(a * 9)], 1))
        at = surf(tier, d) + d * 0.012
        tube(at, 0.034, '#FFC02C', sides=10)
        for i in (22, 36, 50, 64, 78):
            x.cluster(at[i] + d[i] * 0.01, d[i], 0.075, 0.048, *PRISMS[(i // 14) % 5], 1, glow=0.35)


def gild(tier, d, paint):
    """Turn any rock into solid gold while keeping its carving."""
    lum = paint.col @ np.array([0.3, 0.55, 0.15])
    lo, hi = np.percentile(lum, 6), np.percentile(lum, 94)
    t = np.clip((lum - lo) / max(hi - lo, 0.05), 0, 1)
    paint.col = mix(col('#D27C04'), col('#FFD94A'), smooth(0.0, 0.75, t))
    paint.col = mix(paint.col, col('#FFF3A8'), smooth(0.8, 1.0, t))
    paint.metal[:] = 1.0
    paint.rough = 0.13 + 0.22 * (1 - t)
    paint.emit[:] = col('#FF9A00') * 0.05
    g1, _, ga, _ = voronoi(d, 19, 33)
    paint.put((g1 < 0.2) & (ga > 0.82), '#FFFBE0', rough=0.05, emit='#FFE890', strength=0.5)


def golden_trim(tier, x):
    for deg, front, c, r in ((100, 0.85, '#E8163C', 0.13), (178, 0.8, '#1F6BFF', 0.085), (4, 0.8, '#10C070', 0.085),
                             (268, 0.95, '#A32CF0', 0.07)):
        d = screen_dir(deg, front) if deg != 268 else screen_dir(268, 1.6)
        at = surf(tier, d)[0]
        u, v, w = basis(d)
        ring = [at + d * 0.02 + (u * math.cos(t) + v * math.sin(t)) * r * 1.05 for t in np.linspace(0, math.tau, 48)]
        tube(ring, r * 0.24, '#FFE27A', sides=10)
        x.cluster(at - d * 0.015, d, r * 1.0, r * 0.82, c, mix_hex(c, '#FFFFFF', 0.65), 1, glow=0.3)
    rs = np.random.RandomState(tier)
    floor = -0.74 * SCALE[tier - 1]
    piles = [(-0.86, -0.5, 4), (-0.62, -0.74, 2), (0.82, -0.55, 3), (1.0, -0.34, 2), (0.6, -0.78, 1)]
    for px, py, n in piles:
        for i in range(n):
            cx, cy = px + rs.uniform(-0.025, 0.025), py + rs.uniform(-0.025, 0.025)
            z = floor - 0.05 + i * 0.045
            tilt = rs.uniform(-0.18, 0.18)
            coin(np.array([cx, cy, z]), (tilt, rs.uniform(-0.2, 0.05), 1), 0.13)


def coin(centre, axis, r):
    u, v, w = basis(axis)
    t = np.linspace(0, math.tau, 48)
    ring = [centre + (u * math.cos(a) + v * math.sin(a)) * r * 0.88 for a in t]
    tube(ring, r * 0.12, '#FFD84A', sides=8)
    ball(centre, r * 0.86, '#FFB81C', rough=0.2, metal=1.0, squash=0.2, axis=axis, emit=0.03)


# ====================================================================== render
def setup():
    scene = rig.reset(view=VIEW, tilt=math.degrees(TILT))
    cam = scene.camera
    lift = TOP - VIEW / 2
    cam.location = Vector(cam.location) + Vector(UP) * lift
    scene.render.resolution_x = scene.render.resolution_y = SIZE
    scene.cycles.samples = 32
    # a touch less wash than the icon rig, so stone keeps its contrast
    for obj in scene.collection.objects:
        if obj.type == 'LIGHT':
            obj.data.energy *= 0.72
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.66
    return scene


def shoot(scene, tmp, name):
    path = os.path.join(tmp, name)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return Image.open(path).convert('RGBA')


def render_sprite(name, bloom=1.0, outline=1.4, quality=84):
    scene = bpy.context.scene
    with tempfile.TemporaryDirectory() as tmp:
        img = shoot(scene, tmp, 'a.png')
        # second pass: only what gives light, blurred into a bloom
        scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0
        for obj in scene.collection.objects:
            if obj.type == 'LIGHT':
                obj.hide_render = True
        for m in bpy.data.materials:
            if not m.use_nodes:
                continue
            p = m.node_tree.nodes.get('Principled BSDF')
            if not p:
                continue
            for key, val in (('Base Color', (0, 0, 0, 1)), ('Metallic', 0.0), ('Roughness', 1.0), ('Coat Weight', 0.0),
                             ('Specular IOR Level', 0.0)):
                sock = p.inputs[key]
                for link in list(sock.links):
                    m.node_tree.links.remove(link)
                sock.default_value = val
        scene.cycles.samples = 6
        scene.cycles.use_denoising = False
        em = shoot(scene, tmp, 'b.png')
    base = np.array(img).astype(float) / 255
    e = np.array(em).astype(float) / 255
    e_rgb = e[..., :3] * e[..., 3:]
    lum = e_rgb.max(axis=2, keepdims=True)
    e_rgb = e_rgb * smooth(0.12, 0.7, lum)
    glowimg = Image.fromarray((np.clip(e_rgb, 0, 1) * 255).astype(np.uint8), 'RGB')
    wide = np.array(glowimg.filter(ImageFilter.GaussianBlur(13))).astype(float) / 255
    near = np.array(glowimg.filter(ImageFilter.GaussianBlur(4))).astype(float) / 255
    halo = np.clip((wide * 1.3 + near * 0.55) * bloom, 0, 1)
    if outline > 0:
        k = int(outline * 2) | 1
        grown = img.getchannel('A').filter(ImageFilter.MaxFilter(max(3, k))).filter(ImageFilter.GaussianBlur(0.6))
        under = Image.new('RGBA', img.size, (*rig.INK, 0))
        under.putalpha(grown.point(lambda v: int(v * 0.85)))
        under.alpha_composite(img)
        base = np.array(under).astype(float) / 255
    a = base[..., 3:]
    ha = np.clip(halo.max(axis=2, keepdims=True) * 1.15, 0, 1)
    # premultiplied: screen the halo over the art, and let it spill past the silhouette
    pm = base[..., :3] * a
    pm = 1 - (1 - pm) * (1 - halo)
    out_a = np.clip(a + ha * (1 - a), 0, 1)
    out_rgb = np.clip(pm / np.maximum(out_a, 1e-4), 0, 1)
    # fade anything that reaches the frame so no hard edge shows in game
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    border = np.minimum(np.minimum(xx, SIZE - 1 - xx), np.minimum(yy, SIZE - 1 - yy))
    out_a = out_a * smooth(0, 7, border.astype(float))[..., None]
    # a glossy-mobile grade: richer colour and a little more contrast
    grey = (out_rgb @ np.array([0.3, 0.55, 0.15]))[..., None]
    out_rgb = np.clip(grey + (out_rgb - grey) * 1.18, 0, 1)
    out_rgb = np.clip(out_rgb + (out_rgb - 0.5) * 0.14 * (1 - np.abs(out_rgb - 0.5) * 2) + (out_rgb - 0.5) * 0.04, 0, 1)
    out = Image.fromarray((np.concatenate([out_rgb, out_a], 2) * 255 + 0.5).astype(np.uint8), 'RGBA')
    path = os.path.join(rig.ASSETS, 'geode', name + '.webp')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    out.save(path, 'WEBP', quality=quality, alpha_quality=80, method=6)
    print('wrote', path, os.path.getsize(path) // 1024, 'KB', flush=True)


# ====================================================================== the crystal window
# a dressed geode has a break in its crust: banded agate round a lit pocket. Common stones have
# none, so that a pocket (and its colour) always means something
WIN_AT = {1: (238, 1.15), 2: (305, 1.2), 3: (232, 1.25), 4: (298, 1.3), 5: (240, 1.45), 6: (302, 1.2),
          7: (270, 1.5), 8: (262, 1.6)}
WIN_X = {1: ('#2E86C8', '#E6F8FF'), 2: ('#E07800', '#FFF0B0'), 3: ('#0C9C70', '#C8FFE8'), 4: ('#8A2BE0', '#F6D8FF'),
         5: ('#0AA8E0', '#E4FFFF'), 6: ('#E84000', '#FFDC80'), 7: ('#D89000', '#FFF6C0'), 8: ('#8840F0', '#E8D0FF')}


def window_spec(tier, rarity):
    """Where the window sits, how wide it is and what grows inside."""
    if rarity in ('rare', 'epic', 'mythic'):  # the veins pour out of it
        rs = np.random.RandomState(tier * 13 + 2)
        hub = normalize(np.array([rs.uniform(-0.26, 0.22), -1.0, rs.uniform(-0.3, -0.06)]))
        rad = {'rare': 0.33, 'epic': 0.37, 'mythic': 0.39}[rarity]
        deep, pale = {'rare': RARE_X, 'epic': EPIC_X, 'mythic': ('#F08C00', '#FFF9C8')}[rarity]
        return hub, rad, deep, pale
    deg, front = WIN_AT[tier]
    deep, pale = ('#C06800', '#FFF2A0') if rarity == 'golden' else WIN_X[tier]
    return screen_dir(deg, front), 0.33, deep, pale


def window_k(d, spec, tier):
    c, rad = spec[0], spec[1]
    u, v, _ = basis(c)
    rel = d - c
    # a slanted, ragged oval, wider than tall
    a, b = rel @ u, rel @ v
    a2, b2 = a * 0.94 + b * 0.34, b * 0.94 - a * 0.34
    k = np.sqrt((a2 / 1.12) ** 2 + (b2 / 0.9) ** 2 + (rel @ c) ** 2) / rad
    return k + 0.2 * fbm(d, 5.5, 3, tier + 90) + 0.07 * fbm(d, 15, 2, tier + 91)


def carve(tier, rarity, d, p, paint=None):
    """Sink the pocket into the surface and paint its agate rim."""
    spec = window_spec(tier, rarity)
    k = window_k(d, spec, tier)
    inside = 1 - smooth(0.93, 1.02, k)
    depth = 0.19 * (1 - smooth(0.45, 1.02, k))
    lip = np.exp(-((k - 1.13) / 0.11) ** 2)
    out = p * (1 + (lip * 0.028 - depth) / np.maximum(np.linalg.norm(p, axis=1), 0.3))[:, None]
    if paint is not None:
        deep, pale = col(spec[2]), col(spec[3])
        ag = [col(c) for c in AGATE[tier]]
        if rarity == 'golden':
            ag = [col(c) for c in ('#FFF8D0', '#C88000', '#FFE070', '#FFFFFF', '#E8A010', '#9A5A00')]
        rim = (1 - smooth(1.3, 1.42, k)) * (1 - inside)
        for lo, hi, c in ((1.3, 1.42, ag[5]), (1.2, 1.3, ag[1]), (1.15, 1.2, ag[0]), (1.07, 1.15, ag[4]),
                          (0.99, 1.07, col('#FFFFFF') * 0.55 + pale * 0.45)):
            m = ((k >= lo) & (k < hi)) * rim
            paint.put(m, c, rough=0.07, metal=0.15)
            paint.put(m, emit=c, strength=0.06)
        t = np.clip(k, 0, 1)
        floor = mix(deep * 0.95, deep * 0.3, smooth(0.2, 0.9, t))
        paint.put(inside, floor, rough=0.16, metal=0.4)
        paint.emit = paint.emit * (1 - inside[:, None]) + (mix(pale, deep, smooth(0.0, 0.55, t))
                                                          * (inside * (1 - 0.72 * t))[:, None] * 0.95)
    return out


def window_crystals(tier, rarity, x, p_fn):
    """A druse of small points crowding the pocket, leaning to its heart."""
    c, rad, deep, pale = window_spec(tier, rarity)
    u, v, _ = basis(c)
    rs = np.random.RandomState(tier * 57 + len(rarity))
    count = 58
    for i in range(count):
        a = i * 2.399963 + rs.rand() * 0.6
        q = math.sqrt((i + 0.5) / count) * 0.86
        side = u * math.cos(a) + v * math.sin(a)
        dd = normalize(c + side * rad * q)
        at = p_fn(dd[None, :])[0]
        axis = normalize(c * (0.9 - q * 0.45) - side * (0.25 + q * 0.95) + rs.normal(size=3) * 0.16)
        ln = (0.085 + 0.1 * (1 - q) * (0.5 + rs.rand())) * (rad / 0.33)
        x.add(at * 0.975, axis, ln, 0.026 + 0.026 * rs.rand(), deep, pale, glow=0.5, tip=False)


def seam_colors(tier, rarity):
    """Common stones carry plain milky quartz; only dressed ones carry colour."""
    return ('#77726E', '#D9D3C8') if rarity == 'common' else WIN_X[tier]


def mineral_seam(tier, rarity, d, paint):
    """A quartz vein crossing the stone, with tiny points standing along it."""
    rs = np.random.RandomState(tier * 41 + 3)
    start = screen_dir([150, 30, 160, 25, 200, 140, 35, 155][tier - 1], 0.55)
    heading = np.array([1.0 if start[0] < 0 else -1.0, -0.1, rs.uniform(0.15, 0.6)])
    path = walk(rs, start, heading, 6, 0.15, 0.8)
    jag = d + 0.016 * np.stack([noise(d, 12, s) for s in (4, 5, 6)], 1)
    dist, where = path_distance(jag, path)
    w = 0.034 * (1 - 0.7 * where)
    body = 1 - smooth(w * 0.6, w, dist)
    lip = (1 - smooth(w, w * 2.0, dist)) * (1 - body)
    deep, pale = seam_colors(tier, rarity)
    deep, pale = col(deep), col(pale)
    paint.put(lip, paint.col * 0.5)
    paint.put(body, mix(pale, np.ones(3), 0.4), rough=0.06 if rarity != 'common' else 0.3, metal=0.35)
    if rarity != 'common':
        paint.put(body * 0.5, emit=deep * 0.5 + pale * 0.5, strength=0.45)
    return path


def seam_crystals(tier, rarity, path, x, p_fn):
    rs = np.random.RandomState(tier * 43 + 9)
    deep, pale = seam_colors(tier, rarity)
    for i in range(len(path) - 2):
        for j in range(3):
            t = (j + rs.rand()) / 3
            dd = normalize(path[i] * (1 - t) + path[i + 1] * t + rs.normal(size=3) * 0.02)
            at = p_fn(dd[None, :])[0]
            axis = normalize(dd + rs.normal(size=3) * 0.55 + np.array([0, 0, 0.25]))
            x.add(at * 0.985, axis, (0.05 + 0.055 * rs.rand()) * (1 - i * 0.09), 0.016 + 0.012 * rs.rand(), deep,
                  pale, glow=0.3 if rarity != 'common' else 0.0, tip=False)


# ====================================================================== intact geodes
def build_rock(tier, rarity, meta):
    setup()
    d, faces = sphere(8)
    p, paint = rock(tier, d)
    seam = None
    if rarity != 'golden':
        seam = mineral_seam(tier, rarity, d, paint)
    veins = []
    if rarity in ('rare', 'epic', 'mythic'):
        veins = vein_set(tier * 13 + 2, rarity)
        core_c, edge_c = {'rare': ('#D8F8FF', '#1090FF'), 'epic': ('#FFE0FF', '#C41CFF'),
                          'mythic': ('#FFFBD8', '#FFB300')}[rarity]
        jag = d + 0.012 * np.stack([noise(d, 14, s) for s in (1, 2, 3)], 1)
        lift = np.zeros(len(d))
        for path, width in veins:
            dist, where = path_distance(jag, path)
            w = width * (1 - 0.75 * where)
            body = 1 - smooth(w * 0.55, w, dist)
            core = 1 - smooth(w * 0.1, w * 0.45, dist)
            lip = (1 - smooth(w, w * 1.9, dist)) * (1 - body)
            if rarity == 'mythic':
                paint.put(lip, '#FFC531', rough=0.14, metal=1.0)
                lift = np.maximum(lift, lip * 0.022)
            else:
                paint.put(lip, '#120A28', rough=0.25)
            paint.put(body, edge_c, rough=0.25, metal=0.0, emit=edge_c, strength=0.9)
            paint.put(core, core_c, emit=core_c, strength=0.85)
            lift = lift - body * 0.02
        p = p + normalize(p) * lift[:, None]
    if rarity == 'golden':
        gild(tier, d, paint)
    pocket = rarity != 'common'
    if pocket:
        p = carve(tier, rarity, d, p, paint)
    painted('rock', p, faces, paint,
            surface_material(grain=0.12 if rarity == 'golden' else 0.34, coat=0.6 if tier == 6 else 0.3,
                             emit=2.0))
    x = Crystals(tier * 101 + len(rarity))
    if rarity != 'golden':
        dress_tier(tier, x, 0)
    else:
        golden_trim(tier, x)
    dress_rarity(tier, rarity, x)

    def on_skin(dirs):
        return carve(tier, rarity, dirs, surf(tier, dirs)) if pocket else surf(tier, dirs)

    if pocket:
        window_crystals(tier, rarity, x, on_skin)
    if seam is not None:
        seam_crystals(tier, rarity, seam, x, on_skin)
    x.build()
    # drop the whole model so it rests on the floor line
    lowest = float((p @ UP).min())
    shift = -FLOOR * 0.985 - lowest
    for obj in bpy.context.scene.collection.objects:
        if obj.type == 'MESH':
            obj.location.z += shift / UP[2]
    off = np.array([0, 0, shift / UP[2]])
    render_sprite(f'{tier}-{rarity}', bloom={'common': 0.55, 'golden': 0.45, 'mythic': 0.8}.get(rarity, 0.85))

    lines = []
    for path, width in veins:
        if width < 0.033:
            continue
        pts = surf(tier, path)
        front = [i for i, v in enumerate(path) if np.dot(v, TOCAM) > 0.3]
        if len(front) > 2:
            xy = project(pts[front] + off)
            lines.append([round(float(v), 3) for v in xy.ravel()])
    tips = []
    if x.tips:
        xy = project(np.array(x.tips) + off)
        order = np.argsort(xy[:, 1])
        for i in order:
            if all(np.hypot(*(xy[i] - np.array(t))) > 0.17 for t in tips) and len(tips) < 8:
                tips.append([float(xy[i][0]), float(xy[i][1])])
    spec = window_spec(tier, rarity)
    heart = surf(tier, spec[0][None, :])[0]
    wx, wy = project(heart * 0.93 + off)[0]
    wr = spec[1] * float(np.linalg.norm(heart))
    win = [round(float(wx), 3), round(float(wy), 3), round(wr * 1.05, 3), round(wr * 0.85, 3)] if pocket else []
    # bright places on the facet ridges, where a glint can catch
    _, _, ridge = chisel(tier, d)
    normal_ok = (d @ TOCAM > 0.45) & (ridge > 0.85) & ((window_k(d, spec, tier) > 1.45) | (not pocket))
    cand = project(p[normal_ok] + off)
    spots = []
    rs = np.random.RandomState(tier)
    for i in rs.permutation(len(cand)):
        q = cand[i]
        if all(np.hypot(*(q - np.array(t))) > 0.3 for t in spots):
            spots.append([float(q[0]), float(q[1])])
        if len(spots) >= 12:
            break
    meta['fx'][f'{tier}-{rarity}'] = {'veins': lines, 'tips': [round(v, 3) for t in tips for v in t], 'win': win,
                                      'spots': [round(v, 3) for t in spots for v in t]}
    if rarity == 'common':
        o = radial_outline(project(p + off))
        meta['outline'][str(tier)] = [round(float(v), 3) for v in o.ravel()]


# ====================================================================== opened half
AGATE = {
    1: ['#F8F1E2', '#9FB0CC', '#FFFFFF', '#C79A78', '#EFE3CF', '#6F7F9E'],
    2: ['#FFE2A0', '#8A5A2A', '#FFC24A', '#F8F1E2', '#B06A18', '#4C3A52'],
    3: ['#FFF0CC', '#E07A28', '#FFD890', '#19A87C', '#C4521C', '#8A2E16'],
    4: ['#F6E2FF', '#7A3CC0', '#D9A8FF', '#FFFFFF', '#9C55E0', '#3D1C68'],
    5: ['#F4FDFF', '#3F9FE0', '#B9EEFF', '#FFFFFF', '#5FC4F0', '#1E4E96'],
    6: ['#FFD08A', '#D8380A', '#FF9A30', '#3A2050', '#A0200A', '#140C20'],
    7: ['#FFF4D0', '#8A2F52', '#FFD24A', '#FFF8E8', '#C98A1C', '#4A1E44'],
    8: ['#E8DCFF', '#3C2C9C', '#7FE8FF', '#B45CF0', '#5A3AC0', '#160F40'],
}
PHI = 480
CAVE = 0.63
DEPTH = 0.46


def agate_bands(tier):
    """Many thin concentric layers from the quartz ring to the rind: (lo, hi, colour, glow)."""
    rs = np.random.RandomState(tier * 19 + 2)
    pal = [col(c) for c in AGATE[tier]]
    white = col('#FFFFFF')
    order = [0, 1, 2, 5, 3, 4, 1, 0, 5, 2, 4, 1, 3, 5]
    out = [(CAVE, 0.668, white * 0.62 + pal[0] * 0.38, 0.12)]  # the milky quartz ring
    k, i = 0.668, 0
    while k < 0.905:
        wide = 0.012 + rs.rand() * 0.022
        c = pal[order[i % len(order)]]
        glow = 0.2 * (1 - smooth(0.66, 0.86, k)) + 0.02
        out.append((k, min(k + wide, 0.905), c, glow))
        k += wide
        hair = 0.0042
        out.append((k, k + hair, white if i % 2 == 0 else c * 0.35, glow * 0.7))
        k += hair
        i += 1
    return out


def build_half(tier, meta):
    scene = setup()
    turn = math.radians(-40)
    rot = np.array([[math.cos(turn), -math.sin(turn), 0], [math.sin(turn), math.cos(turn), 0], [0, 0, 1]])
    nrm = np.array([1.0, 0, 0])
    e1, e2 = np.array([0, 1.0, 0]), np.array([0, 0, 1.0])
    thetas = 170
    phi = np.linspace(0, math.tau, PHI, endpoint=False)
    th = np.linspace(0.004, math.pi / 2, thetas)
    ring = np.outer(np.cos(phi), e1) + np.outer(np.sin(phi), e2)
    d = np.concatenate([-nrm * math.cos(t) + ring * math.sin(t) for t in th])
    d = normalize(d)
    p, paint = rock(tier, d)

    def grid_faces(rows, flip):
        out = []
        for r in range(rows - 1):
            for s in range(PHI):
                a, b = r * PHI + s, r * PHI + (s + 1) % PHI
                f = [a, b, b + PHI, a + PHI]
                out.append(f[::-1] if flip else f)
        return out

    # seen edge-on, a polished facet can mirror the whole sky: keep this shell satin
    paint.rough = np.maximum(paint.rough, 0.42)
    paint.metal = np.minimum(paint.metal, 0.35)
    if tier == 7:
        paint.metal *= 0.0
        paint.rough[:] = 0.7
    painted('shell', p @ rot.T, grid_faces(thetas, False), paint,
            surface_material(grain=0.34, coat={6: 0.6, 7: 0.0}.get(tier, 0.3), emit=2.0), shade_smooth=True)

    # the cut face: polished rind, banded agate, a quartz ring and a deep hollow, sharing the shell's rim
    edge = p[-PHI:].copy()
    edge[:, 0] = 0
    ks = np.concatenate([np.linspace(0.004, CAVE, 90), np.linspace(CAVE, 0.91, 230)[1:], np.linspace(0.91, 1.0, 16)[1:]])
    colors, rough, metal, verts, emit = [], [], [], [], []
    pal = [col(c) for c in AGATE[tier]]
    rind = paint.col[-PHI:]
    circle = np.stack([np.cos(phi), np.sin(phi), np.zeros(PHI)], 1)
    w1 = fbm(circle, 2.6, 4, tier + 60)
    w2 = fbm(circle, 6.5, 3, tier + 70)
    lobes = np.abs(np.sin(phi * 9 + 3 * fbm(circle, 1.7, 2, tier + 75)))  # rounded, grape-like growth
    jag = np.abs(fbm(circle, 22, 2, tier + 77))
    bands = agate_bands(tier)
    for k in ks:
        swell = smooth(0.45, CAVE, k) * (1 - smooth(0.9, 1.0, k))
        near = 1 - smooth(CAVE, 0.86, k)
        kk = k + (w1 * 0.045 + w2 * 0.014 * math.sin(k * 19) + lobes * 0.03 * near - 0.018) * swell
        pts = edge * kk[:, None]
        grainy = fbm(pts, 14, 3, 5)
        cloud = fbm(pts, 4.5, 3, tier + 30)
        c = np.tile(col('#2A2440'), (PHI, 1))
        r_ = np.full(PHI, 0.05)
        m_ = np.full(PHI, 0.12)
        em = np.zeros((PHI, 3))
        depth = np.zeros(PHI)
        if k <= CAVE:
            t = k / CAVE
            depth[:] = DEPTH * (1 - t ** 3.0)
            bumps, _, ba, _ = voronoi(edge * k, 7.5, tier + 3)
            depth = depth + (bumps - 0.5) * 0.09 * (1 - t)
            c = mix(col('#D6CEF2'), col('#3A3060'), smooth(0.15, 0.85, ba * 0.6 + (1 - t) * 0.55))
            c = c * (1 + grainy[:, None] * 0.4)
            em[:] = col('#C8B8F8') * (0.34 * (1 - t) ** 1.3 + 0.02)
            r_[:], m_[:] = 0.18, 0.5
        else:
            for lo, hi, bc, glow in bands:
                if lo <= k < hi:
                    mid = min(k - lo, hi - k) / (hi - lo)
                    c = np.tile(bc, (PHI, 1)) * (0.9 + 0.24 * mid)
                    c = c * (1 + grainy[:, None] * 0.18 + cloud[:, None] * 0.34)
                    em = c * glow
                    depth[:] = 0.004 if mid < 0.12 else 0.0
            if k < 0.668:  # ragged points of quartz at the lip of the hollow
                depth = depth + (jag * 0.09) * (1 - smooth(CAVE, 0.668, k))
                c = c * (0.85 + jag[:, None] * 1.3)
            if k >= 0.905:
                stone = np.clip(rind * 1.1 + 0.06 + grainy[:, None] * 0.3, 0, 1)
                c = stone
                r_[:], m_[:] = 0.34, 0.08
                depth[:] = -0.014 * math.sin(math.pi * min(1, (k - 0.905) / 0.095))
                em = np.zeros((PHI, 3))
                if k > 0.975:
                    c = rind
        verts.append(pts - nrm * depth[:, None])
        colors.append(np.clip(c, 0, 1)), rough.append(r_), metal.append(m_), emit.append(em)
    verts = np.concatenate(verts)
    face_paint = Paint(len(verts), '#000000')
    face_paint.col = np.clip(np.concatenate(colors), 0, 1)
    face_paint.rough, face_paint.metal = np.concatenate(rough), np.concatenate(metal)
    face_paint.emit = np.concatenate(emit)
    painted('face', verts @ rot.T, grid_faces(len(ks), False), face_paint,
            surface_material(grain=0.06, coat=1.0, emit=2.0, coat_rough=0.015))

    # druse: three sizes of points crowding the hollow, the big ones leaning in from the walls
    x = Crystals(tier * 5 + 3)
    rs = x.rs

    def at(k, i):
        q = edge[i % PHI] * k
        t = min(1.0, k / CAVE)
        return q - nrm * DEPTH * (1 - t ** 3.0)

    def plant(k, i, ln, w, lean, jitter, deep, pale, glow):
        base = at(k, i)
        inward = -normalize(edge[i % PHI]) if k > 0.02 else np.zeros(3)
        axis = normalize(nrm * (0.7 + rs.rand() * 0.35) + inward * (lean * k / CAVE) + rs.normal(size=3) * jitter)
        x.add(rot @ (base - nrm * 0.02), rot @ axis, ln, w, deep, pale, glow=glow, sides=6, tip=False)

    shades = [('#7A70A8', '#FFFFFF'), ('#4C4478', '#D8CCF8'), ('#A498C8', '#FFFFFF'), ('#5A4C90', '#EDE4FF')]
    for i in range(520):  # carpet
        k = math.sqrt(rs.rand()) * CAVE * 0.99
        deep, pale = shades[rs.randint(4)]
        plant(k, rs.randint(PHI), 0.04 + rs.rand() * 0.05, 0.013 + rs.rand() * 0.012, 0.75, 0.3, deep, pale, 0.08)
    for row, (k, count, ln, w) in enumerate([(0.585, 30, 0.14, 0.04), (0.47, 19, 0.16, 0.046), (0.3, 11, 0.13, 0.042),
                                             (0.12, 5, 0.12, 0.04)]):
        for i in range(count):
            j = int((i + rs.rand() * 0.7) / count * PHI)
            deep, pale = shades[(i + row) % 4]
            plant(k * (0.92 + rs.rand() * 0.12), j, ln * (0.6 + rs.rand() * 0.8), w * (0.7 + rs.rand() * 0.6), 0.95,
                  0.13, deep, pale, 0.11)
    for i in range(7):  # a few proud points standing out of the heart
        j = int((i + rs.rand() * 0.5) / 7 * PHI)
        plant(0.16 + 0.3 * rs.rand(), j, 0.19 + rs.rand() * 0.09, 0.048 + rs.rand() * 0.02, 0.35, 0.1, '#8478B0',
              '#FFFFFF', 0.16)
    x.build('druzy', metal=0.55, rough=0.045, bevel=0.004)

    shell_w = p @ rot.T
    lowest = float((shell_w @ UP).min())
    sx = float((shell_w[:, 0].max() + shell_w[:, 0].min()) / 2)
    off = np.array([-sx, 0, (-FLOOR * 0.985 - lowest) / UP[2]])
    for obj in scene.collection.objects:
        if obj.type == 'MESH':
            obj.location = Vector(off)
    render_sprite(f'{tier}-half', bloom=0.34, quality=80)

    def poly(k, count=56):
        idx = (np.arange(count) * PHI // count) % PHI
        xy = project((edge[idx] * k) @ rot.T + off)
        return [round(float(v), 3) for v in xy.ravel()]

    mid = project(rot @ (-nrm * 0.2) + off)[0]
    meta['half'][str(tier)] = {'face': poly(0.93), 'cave': poly(CAVE + 0.018),
                               'mid': [round(float(mid[0]), 3), round(float(mid[1]), 3)]}


def build_burst():
    """A neutral fan of crystals rooted at the bottom; the game tints it to the find."""
    setup()
    x = Crystals(5)
    rs = x.rs
    root = np.array([0.0, 0.0, -0.62])
    count = 17
    for i in sorted(range(count), key=lambda i: -abs(i - count // 2)):
        t = i / (count - 1) - 0.5
        ang = t * 2.05 + rs.uniform(-0.08, 0.08)
        ln = 1.45 * (1 - abs(t) * 0.55) * (0.7 if i % 2 else 1.0) * rs.uniform(0.9, 1.08)
        front = -0.14 if i % 2 else 0.1
        x.add(root + np.array([t * 0.4, front, 0]), (math.sin(ang), front, math.cos(ang)), ln, 0.066 + ln * 0.05,
              '#7E74AC', '#FBFAFF', glow=0.12)
    for i in range(34):  # splinters crowding the root
        t = rs.uniform(-0.5, 0.5)
        ang = t * 2.4 + rs.uniform(-0.2, 0.2)
        x.add(root + np.array([t * 0.62, -0.16 + rs.uniform(-0.04, 0.04), rs.uniform(-0.08, 0.04)]),
              (math.sin(ang), rs.uniform(-0.45, -0.1), math.cos(ang)), 0.2 + rs.rand() * 0.34, 0.03 + rs.rand() * 0.035,
              '#6C629C', '#EEE9FF', glow=0.1, tip=False)
    x.build('burst', metal=0.55, rough=0.045, bevel=0.012)
    render_sprite('burst', bloom=0.6)


# ====================================================================== special-rock overlays
# drawn over the finished stone: they are modelled on an average body and fitted to each place
# at run time (META.trait.box is that body's silhouette)
GEN = (0.95, 0.83, 0.87, 2.2)
GEN_SCALE = 0.95


def gen_radius(d):
    a, b, c, e = GEN
    return GEN_SCALE * (np.abs(d[:, 0] / a) ** e + np.abs(d[:, 1] / b) ** e + np.abs(d[:, 2] / c) ** e) ** (-1 / e)


def gen_surf(d, lift=0.0):
    d = normalize(np.atleast_2d(np.asarray(d, float)))
    return d * (gen_radius(d) + lift)[:, None]


def gen_frame():
    """The average body's offset onto the bench and its silhouette box."""
    d, _ = sphere(5)
    p = gen_surf(d)
    low = -0.7 * GEN_SCALE
    p[:, 2] = np.where(p[:, 2] < low, low + (p[:, 2] - low) * 0.22, p[:, 2])
    off = np.array([0, 0, (-FLOOR * 0.985 - float((p @ UP).min())) / UP[2]])
    xy = project(p + off)
    box = [float(xy[:, 0].min()), float(xy[:, 1].min()), float(xy[:, 0].max()), float(xy[:, 1].max())]
    return off, [round(v, 3) for v in box]


def hull(pts):
    pts = sorted(set(map(tuple, np.round(pts, 3).tolist())))

    def half_hull(seq):
        out = []
        for p in seq:
            while len(out) > 1 and ((out[-1][0] - out[-2][0]) * (p[1] - out[-2][1])
                                    - (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0])) <= 0:
                out.pop()
            out.append(p)
        return out[:-1]

    return half_hull(pts) + half_hull(pts[::-1])


def lonlat(lon, lat):
    return np.stack([np.sin(lon) * np.cos(lat), -np.cos(lon) * np.cos(lat), np.sin(lat)], -1)


def plate(dirs, lift=0.085, color='#8796B8', trim='#D9A441', rivets=(), name='plate'):
    """A thick domed metal plate over a grid of directions (rows x cols x 3); returns its outline."""
    rows, cols, _ = dirs.shape
    flat = dirs.reshape(-1, 3)
    u = np.linspace(-1, 1, cols)[None, :].repeat(rows, 0)
    v = np.linspace(-1, 1, rows)[:, None].repeat(cols, 1)
    rim = np.maximum(np.abs(u), np.abs(v)).ravel()
    dome = (1 - rim ** 6) * 0.03
    outer = gen_surf(flat, lift + dome)
    inner = gen_surf(flat, 0.005)
    faces = []
    for r in range(rows - 1):
        for c in range(cols - 1):
            i = r * cols + c
            faces.append([i, i + 1, i + cols + 1, i + cols])
    edge = ([c for c in range(cols)] + [r * cols + cols - 1 for r in range(1, rows)]
            + [(rows - 1) * cols + c for c in range(cols - 2, -1, -1)] + [r * cols for r in range(rows - 2, 0, -1)])
    base = len(outer)
    wall = []
    for j, i in enumerate(edge):
        nxt = edge[(j + 1) % len(edge)]
        wall.append([i, base + j, base + (j + 1) % len(edge), nxt])
    verts = np.concatenate([outer, inner[edge]])
    paint = Paint(len(verts), color, rough=0.27, metal=1.0)
    brushed = fbm(verts * np.array([1.0, 1.0, 5.0]), 7, 3, 4)
    paint.col = np.clip(paint.col * (1 + brushed * 0.35)[:, None], 0, 1)
    worn = np.zeros(len(verts))
    worn[:base] = smooth(0.72, 0.93, rim)
    paint.put(worn, '#D5E0FA', rough=0.16)
    dent, _, da, _ = voronoi(verts, 9, 8)
    paint.put((dent < 0.24) & (da > 0.8), '#424C68', rough=0.5)
    painted(name, verts, faces + wall, paint, surface_material(grain=0.1, coat=0.4, emit=1.0))
    loop = list(edge) + [edge[0]]
    tube(gen_surf(flat[loop], lift + 0.008), 0.024, trim, rough=0.2, sides=10)
    for ru, rv in rivets:
        dd = dirs[int((rv + 1) / 2 * (rows - 1)), int((ru + 1) / 2 * (cols - 1))]
        at = gen_surf(dd, lift + 0.028)[0]
        ball(at, 0.042, '#FFD060', rough=0.14, metal=1.0, squash=0.7, axis=dd, emit=0.02)
    return gen_surf(flat[edge], lift + 0.035)


def build_armor(meta):
    setup()
    off, box = gen_frame()
    polys = []

    def rect(lon0, lon1, lat0, lat1, rivets, chamfer=0.16, **kw):
        rows, cols = 18, 30
        lat = np.linspace(lat0, lat1, rows)[:, None].repeat(cols, 1)
        v = np.linspace(-1, 1, rows)[:, None]
        cut = chamfer * np.abs(v) ** 6
        lon = (lon0 + cut) + np.linspace(0, 1, cols)[None, :] * (lon1 - lon0 - 2 * cut)
        polys.append(plate(lonlat(lon, lat), rivets=rivets, **kw))

    four = ((-0.8, -0.62), (0.8, -0.62), (-0.8, 0.62), (0.8, 0.62))
    rect(-1.5, 1.5, 0.52, 1.38, ((-0.82, -0.6), (-0.3, -0.62), (0.3, -0.62), (0.82, -0.6)), chamfer=0.3)
    rect(-1.6, -0.06, 0.04, 0.45, four)
    rect(0.06, 1.6, 0.04, 0.45, four)
    rect(-1.55, -0.42, -0.66, -0.05, four, color='#74829F')
    rect(0.42, 1.55, -0.66, -0.05, four, color='#74829F')
    # the clasp in the middle: a round boss with a slot
    c = lonlat(np.array(0.0), np.array(-0.3))
    u, v, w = basis(c)
    n = 25
    g = np.linspace(-1, 1, n)
    gu, gv = np.meshgrid(g, g)
    # square grid mapped onto a disc
    du, dv = gu * np.sqrt(1 - gv ** 2 / 2), gv * np.sqrt(1 - gu ** 2 / 2)
    dirs = normalize(c[None, None, :] + 0.3 * (du[..., None] * u + dv[..., None] * v))
    if np.dot(np.cross(dirs[0, -1] - dirs[0, 0], dirs[-1, 0] - dirs[0, 0]), c) < 0:
        dirs = dirs[:, ::-1]
    polys.append(plate(dirs, lift=0.12, color='#9AA8C8', rivets=()))
    ring = [gen_surf(c + 0.17 * (u * math.cos(t) + v * math.sin(t)), 0.16)[0] for t in np.linspace(0, math.tau, 48)]
    tube(ring, 0.028, '#FFC850', sides=10)
    ball(gen_surf(c, 0.145)[0], 0.085, '#171426', rough=0.3, metal=0.6, squash=0.4, axis=c, emit=0.0)
    ball(gen_surf(c + v * 0.02, 0.178)[0], 0.032, '#FF7A30', rough=0.2, metal=0.2, squash=0.6, axis=c, emit=1.2)
    for obj in bpy.context.scene.collection.objects:
        if obj.type == 'MESH':
            obj.location = Vector(off)
    render_sprite('trait-armor', bloom=0.3, outline=2.2, quality=80)
    meta['trait']['box'] = box
    meta['trait']['armor'] = [[v for q in hull(project(p + off)) for v in q] for p in polys]


def cut_gem(at, axis, r, color, sides, stretch, spin, seed):
    """A faceted stone: every facet has its own vertices and its own shade, so it flashes."""
    u, v, w = basis(axis)
    rs = np.random.RandomState(seed)
    deep, pale = col(color), col(mix_hex(color, '#FFFFFF', 0.72))

    def ring(n, rad, h, turn):
        out = []
        for i in range(n):
            a = spin + turn + i * math.tau / n
            x, y = math.cos(a) * rad * stretch, math.sin(a) * rad
            out.append(at + u * x + v * y + w * h)
        return out

    girdle = ring(sides * 2, r, 0.0, 0)
    mid = ring(sides, r * 0.84, r * 0.3, math.pi / sides / 2)
    table = ring(sides, r * 0.52, r * 0.46, 0)
    tris = []
    for i in range(sides):
        j = (i + 1) % sides
        g0, g1, g2 = girdle[2 * i], girdle[2 * i + 1], girdle[(2 * i + 2) % (2 * sides)]
        tris += [(g0, g1, mid[i]), (g1, g2, mid[i]), (g2, mid[j], mid[i]), (mid[i], mid[j], table[j]),
                 (mid[i], table[j], table[i])]
    top = at + w * r * 0.5
    for i in range(sides):
        tris.append((table[i], table[(i + 1) % sides], top))
    verts, faces, colors, emit = [], [], [], []
    for n, tri in enumerate(tris):
        shade = rs.choice([0.0, 0.12, 0.3, 0.55, 0.9], p=[0.28, 0.25, 0.22, 0.15, 0.1])
        c = deep * (1 - shade) + pale * shade
        start = len(verts)
        verts += list(tri)
        faces.append([start, start + 1, start + 2])
        colors += [c] * 3
        emit += [c * (0.14 + 0.3 * (shade > 0.5))] * 3
    paint = Paint(len(verts), '#000000', rough=0.03, metal=0.55)
    paint.col, paint.emit = np.array(colors), np.array(emit)
    painted('gem', verts, faces, paint, surface_material(grain=0.0, coat=1.0, emit=1.5, coat_rough=0.02),
            shade_smooth=False)


GEMS = [  # screen x, screen up, radius, colour, sides, stretch
    (0.02, 0.06, 0.2, '#F0143C', 8, 1.0), (-0.48, 0.34, 0.135, '#1466F0', 8, 1.0), (0.47, 0.37, 0.145, '#0CB86A', 4, 1.3),
    (-0.55, -0.22, 0.125, '#9A24E8', 4, 1.3), (0.55, -0.2, 0.12, '#FFA000', 8, 1.0), (0.04, 0.58, 0.11, '#BFEFFF', 8, 1.0),
    (-0.2, -0.45, 0.11, '#0CB86A', 8, 1.0), (0.3, -0.42, 0.095, '#1466F0', 6, 1.0), (-0.74, 0.08, 0.075, '#FF4FA0', 6, 1.0),
    (0.75, 0.1, 0.075, '#F0143C', 6, 1.0),
]


def build_studded(meta):
    setup()
    off, box = gen_frame()
    out = []
    for i, (sx, sz, r, color, sides, stretch) in enumerate(GEMS):
        sx, sz = sx * 1.1, sz * 1.1
        d = normalize(np.array([sx, -math.sqrt(max(0.12, 1 - sx * sx - sz * sz)), sz]))
        at = gen_surf(d, 0.02)[0]
        u, v, _ = basis(d)
        spin = 0.4 if sides != 4 else math.pi / 4
        ball(at - d * 0.012, r * 1.34 * (stretch ** 0.5), '#1C1020', rough=0.55, metal=0.2, squash=0.22, axis=d, emit=0.0)
        rim = [at + d * 0.03 + u * math.cos(t) * r * 1.13 * stretch + v * math.sin(t) * r * 1.13
               for t in np.linspace(0, math.tau, 40)]
        tube(rim, r * 0.2, '#FFCB45', rough=0.13, sides=10)
        cut_gem(at + d * 0.045, d, r, color, sides, stretch, spin, 100 + i)
        for k in range(4):
            t = k * math.tau / 4 + math.pi / 4
            q = at + d * 0.075 + u * math.cos(t) * r * 1.02 * stretch + v * math.sin(t) * r * 1.02
            ball(q, r * 0.17, '#FFE9A0', rough=0.1, metal=1.0, emit=0.05)
        xy = project(at + d * (0.05 + r * 0.45) + off)[0]
        out += [round(float(xy[0]), 3), round(float(xy[1]), 3), round(r, 3)]
    for obj in bpy.context.scene.collection.objects:
        if obj.type == 'MESH':
            obj.location = Vector(off)
    render_sprite('trait-studded', bloom=0.35, outline=1.6, quality=82)
    meta['trait']['box'] = box
    meta['trait']['gems'] = out


TWIN = (('#0072E0', '#9FFBFF'), ('#D8006C', '#FFB8E4'))


def build_twin(meta):
    setup()
    off, box = gen_frame()
    x = Crystals(23)
    for side, deg, front, lean, ln, w, count in (
            (0, 150, 0.2, 148, 0.56, 0.125, 6), (0, 112, -0.1, 108, 0.4, 0.09, 4), (0, 208, 0.6, 196, 0.34, 0.085, 5),
            (1, 30, 0.2, 32, 0.56, 0.125, 6), (1, 68, -0.1, 72, 0.4, 0.09, 4), (1, 332, 0.6, 344, 0.34, 0.085, 5)):
        d = screen_dir(deg, front)
        x.cluster(gen_surf(d)[0] * 0.9, screen_dir(lean, front * 0.6), ln, w, *TWIN[side], count, glow=0.42)
    rs = x.rs
    seam = []
    for i, t in enumerate(np.linspace(0, 1, 13)):
        sz = 0.9 - 1.6 * t
        sx = 0.13 * math.sin(t * math.tau * 1.05) + (0.035 if i % 2 else -0.035)
        seam.append(normalize(np.array([sx, -math.sqrt(max(0.1, 1 - sx * sx - sz * sz)), sz])))
    seam = np.array(seam)
    pts = gen_surf(seam, 0.03)
    tube(pts, lambda t: 0.008 + 0.014 * math.sin(math.pi * t), '#FFFFFF', rough=0.1, metal=0.2, emit='#FFF2D0')
    for side, sgn in ((0, -1), (1, 1)):
        line = gen_surf(seam + np.array([sgn * 0.055, 0, 0]), 0.022)
        tube(line, lambda t: 0.005 + 0.012 * math.sin(math.pi * t), TWIN[side][0], rough=0.1, metal=0.2,
             emit=TWIN[side][0])
        for i in range(1, 12, 2):
            d = normalize(seam[i] + np.array([sgn * 0.09, 0, rs.uniform(-0.05, 0.05)]))
            x.add(gen_surf(d)[0] * 0.99, normalize(d + np.array([sgn * 0.9, 0, 0.3])), 0.09 + rs.rand() * 0.06,
                  0.028, *TWIN[side], glow=0.45, tip=False)
    x.build()
    for obj in bpy.context.scene.collection.objects:
        if obj.type == 'MESH':
            obj.location = Vector(off)
    render_sprite('trait-twin', bloom=0.9, outline=1.4, quality=82)
    meta['trait']['box'] = box
    meta['trait']['seam'] = [round(float(v), 3) for v in project(pts + off).ravel()]


# ====================================================================== meta
def load_meta():
    if os.path.exists(META_PATH):
        m = re.search(r'= (\{.*\});', open(META_PATH).read(), re.S)
        if m:
            return json.loads(m.group(1))
    return {'outline': {}, 'fx': {}, 'half': {}, 'trait': {}}


def save_meta(fresh):
    """Merge this job's entries into the file; several jobs may run side by side."""
    with open(os.path.join(tempfile.gettempdir(), 'geode-meta.lock'), 'w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        meta = load_meta()
        for section, entries in fresh.items():
            meta.setdefault(section, {}).update(entries)
        body = json.dumps(meta, separators=(',', ':'), sort_keys=True)
        with open(META_PATH, 'w') as f:
            f.write('/* Generated by art/geodes.py: do not edit. Canvas units are geode radii, origin at the centre. */\n')
            f.write('export interface GeodeMeta {\n'
                    '  outline: Record<string, number[]>;\n'
                    '  /** win: centre and half-size of the crystal window; spots: ridge points that catch the light. */\n'
                    '  fx: Record<string, { veins: number[][]; tips: number[]; win: number[]; spots: number[] }>;\n'
                    '  half: Record<string, { face: number[]; cave: number[]; mid: number[] }>;\n'
                    '  /** The average body the special-rock overlays are modelled on. */\n'
                    '  trait: { box: number[]; armor: number[][]; gems: number[]; seam: number[] };\n'
                    '}\n')
            f.write(f'export const META: GeodeMeta = {body};\n')


TRAITS = {'armor': build_armor, 'studded': build_studded, 'twin': build_twin}


def main(args):
    jobs = []
    for a in args or [str(t) for t in range(1, 9)] + ['burst'] + list(TRAITS):
        if a == 'burst' or a in TRAITS:
            jobs.append((0, a))
        elif ':' in a:
            t, r = a.split(':')
            jobs.append((int(t), r))
        else:
            jobs += [(int(a), r) for r in RARITIES + ['half']]
    for tier, kind in jobs:
        meta = {'outline': {}, 'fx': {}, 'half': {}, 'trait': {}}
        if kind == 'burst':
            build_burst()
        elif kind in TRAITS:
            TRAITS[kind](meta)
        elif kind == 'half':
            build_half(tier, meta)
        else:
            build_rock(tier, kind, meta)
        save_meta(meta)
