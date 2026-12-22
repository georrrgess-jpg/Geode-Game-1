"""3D-rendered geodes: eight places x (common, rare, epic, mythic, golden), one opened half per
place and a neutral crystal burst. Also writes src/render/geodeMeta.ts (silhouettes, glowing
veins, crystal tips and cut-face shapes) so the live effects line up with the pictures.

    python art/geodes.py                     # everything
    python art/geodes.py 1 4                 # places 1 and 4
    python art/geodes.py 2:epic 3:half burst # single sprites
"""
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

SIZE = 448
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


def rock(tier, d):
    """Surface points and paint for unit directions d."""
    n = len(d)
    base = d * body_radius(tier, d)[:, None]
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
        paint = Paint(n, '#3A2350', rough=0.14, metal=0.2)
        paint.put(smooth(-0.25, 0.45, marble), '#6B3560')
        paint.put(smooth(0.25, 0.65, fbm(base, 2.7, 4, 17)), '#241636')
        cream = 1 - smooth(0.01, 0.09, np.abs(marble - 0.12))
        paint.put(cream * 0.85, '#F4DCC6', rough=0.1)
        gv = 1 - smooth(0.012, 0.045, np.abs(fbm(base + warp * 0.5, 1.5, 4, 44) + 0.02))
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
    # shade the hollows and lift the ridges a little, so relief reads at small sizes
    rel = np.clip(disp * 3.2, -0.3, 0.22)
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
            top = at + d * 0.012 + np.array([0, 0, 0.03])
            ln, w = 0.14 + rs.rand() * 0.2, 0.03 + rs.rand() * 0.016
            line = [top + np.array([0, -0.02 * k, -ln * k]) for k in np.linspace(0, 1, 9)]
            tube(line, lambda t: w * (1 - t) ** 0.8 + 0.003, '#BFEAFF', rough=0.06, metal=0.45, emit='#3AA8E8')
    if tier == 7:  # gold bands and set jewels
        for tilt, lift, seed in ((0.34, -0.12, 1), (-0.5, -0.02, 2)):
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


# ====================================================================== intact geodes
def build_rock(tier, rarity, meta):
    setup()
    d, faces = sphere(8)
    p, paint = rock(tier, d)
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
    painted('rock', p, faces, paint,
            surface_material(grain=0.12 if rarity == 'golden' else 0.34, coat=0.3 if tier not in (6, 7) else 0.6,
                             emit=2.0))
    x = Crystals(tier * 101 + len(rarity))
    if rarity != 'golden':
        dress_tier(tier, x, 0)
    else:
        golden_trim(tier, x)
    tier_tips = len(x.tips)
    dress_rarity(tier, rarity, x)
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
    meta['fx'][f'{tier}-{rarity}'] = {'veins': lines, 'tips': [round(v, 3) for t in tips for v in t]}
    if rarity == 'common':
        o = radial_outline(project(p + off))
        meta['outline'][str(tier)] = [round(float(v), 3) for v in o.ravel()]
    del tier_tips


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
PHI = 420
CAVE = 0.6


def build_half(tier, meta):
    scene = setup()
    turn = math.radians(-44)
    rot = np.array([[math.cos(turn), -math.sin(turn), 0], [math.sin(turn), math.cos(turn), 0], [0, 0, 1]])
    nrm = np.array([1.0, 0, 0])
    e1, e2 = np.array([0, 1.0, 0]), np.array([0, 0, 1.0])
    thetas = 150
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

    painted('shell', p @ rot.T, grid_faces(thetas, False), paint,
            surface_material(grain=0.34, coat=0.3 if tier not in (6, 7) else 0.6, emit=2.0))

    # the cut face: rind, agate bands and the hollow, sharing the shell's rim
    edge = p[-PHI:].copy()
    edge[:, 0] = 0
    ks = np.concatenate([np.linspace(0.004, CAVE, 70), np.linspace(CAVE, 0.9, 120)[1:], np.linspace(0.9, 1.0, 12)[1:]])
    colors, rough, metal, verts, emit = [], [], [], [], []
    pal = [col(c) for c in AGATE[tier]]
    rind = paint.col[-PHI:]
    circle = np.stack([np.cos(phi), np.sin(phi), np.zeros(PHI)], 1)
    w1 = fbm(circle, 3.1, 4, tier + 60)
    w2 = fbm(circle, 6.5, 3, tier + 70)
    # band edges between the hollow and the rind
    bands = [(0.6, 0.632, 0), (0.632, 0.665, 1), (0.665, 0.684, 2), (0.684, 0.72, 3), (0.72, 0.733, 0),
             (0.733, 0.772, 4), (0.772, 0.79, 2), (0.79, 0.832, 5), (0.832, 0.85, 3)]
    for k in ks:
        wave = w1 * 0.05 + w2 * 0.022 * math.sin(k * 23)
        kk = k + wave * (smooth(0.45, CAVE, k) * (1 - smooth(0.93, 1.0, k)))
        pts = edge * kk[:, None]
        grainy = fbm(pts, 14, 3, 5)
        c = np.tile(col('#2A2440'), (PHI, 1))
        r_ = np.full(PHI, 0.3)
        m_ = np.full(PHI, 0.2)
        em = np.zeros((PHI, 3))
        depth = np.zeros(PHI)
        if k <= CAVE:
            t = k / CAVE
            depth[:] = 0.3 * (1 - t ** 2.6)
            c = np.tile(col('#4A4360') * (1 - t) + col('#1C1830') * t, (PHI, 1))
            c = c * (1 + grainy[:, None] * 0.5)
            em[:] = col('#B9AEE0') * 0.14 * (1 - t)
        else:
            for lo, hi, i in bands:
                if lo <= k < hi:
                    c = np.tile(pal[i], (PHI, 1))
                    r_[:], m_[:] = 0.07, 0.12
                    depth[:] = -0.004 * (i % 3) + (0.02 if k < lo + 0.008 else 0)
                    edge_t = min(k - lo, hi - k) / (hi - lo)
                    c = c * (0.86 + 0.3 * edge_t) * (1 + grainy[:, None] * 0.16)
                    em = c * 0.035
            if k >= 0.85:
                t = smooth(0.85, 0.9, k)
                stone = np.clip(rind * 1.08 + 0.08 + grainy[:, None] * 0.28, 0, 1)
                c = stone
                r_[:], m_[:] = 0.42, 0.05
                depth[:] = -0.012 * math.sin(math.pi * min(1, (k - 0.85) / 0.15))
                if k > 0.975:
                    c = rind
            depth = depth - (0.02 if abs(k - CAVE) < 0.02 else 0.0)
        verts.append(pts - nrm * depth[:, None])
        colors.append(c), rough.append(r_), metal.append(m_), emit.append(em)
    verts = np.concatenate(verts)
    face_paint = Paint(len(verts), '#000000')
    face_paint.col = np.clip(np.concatenate(colors), 0, 1)
    face_paint.rough, face_paint.metal = np.concatenate(rough), np.concatenate(metal)
    face_paint.emit = np.concatenate(emit)
    painted('face', verts @ rot.T, grid_faces(len(ks), False), face_paint,
            surface_material(grain=0.1, coat=0.9, emit=2.0, coat_rough=0.02))

    # druzy: a carpet of points lining the hollow, long ones leaning in from the walls
    x = Crystals(tier * 5 + 3)
    rs = x.rs
    rim_r = np.linalg.norm(edge, axis=1)

    def at(k, i):
        q = edge[i % PHI] * k
        t = min(1.0, k / CAVE)
        return q - nrm * 0.3 * (1 - t ** 2.6)

    def world(v):
        return rot @ v

    for row, (k, count, ln, w, dim) in enumerate([(0.545, 34, 0.15, 0.05, 0), (0.465, 27, 0.15, 0.052, 1),
                                                  (0.36, 20, 0.14, 0.05, 0), (0.25, 14, 0.13, 0.048, 1),
                                                  (0.13, 8, 0.13, 0.046, 0), (0.0, 1, 0.19, 0.055, 0)]):
        for i in range(count):
            j = int((i + rs.rand() * 0.4) / count * PHI)
            kk = k * (0.94 + rs.rand() * 0.1)
            base = at(kk, j)
            inward = -normalize(edge[j % PHI]) if kk > 0.02 else np.zeros(3)
            axis = normalize(nrm * (0.75 + rs.rand() * 0.3) + inward * (0.85 * kk / CAVE) + rs.normal(size=3) * 0.16)
            deep, pale = ('#8C84AA', '#F6F3FF') if dim == 0 else ('#6E6692', '#DDD6F4')
            x.add(world(base - nrm * 0.02), world(axis), ln * (0.65 + rs.rand() * 0.7), w * (0.75 + rs.rand() * 0.5),
                  deep, pale, glow=0.07, tip=False)
    x.build('druzy', metal=0.55, rough=0.06, bevel=0.005)

    shell_w = p @ rot.T
    lowest = float((shell_w @ UP).min())
    sx = float((shell_w[:, 0].max() + shell_w[:, 0].min()) / 2)
    off = np.array([-sx, 0, (-FLOOR * 0.985 - lowest) / UP[2]])
    for obj in scene.collection.objects:
        if obj.type == 'MESH':
            obj.location = Vector(off)
    render_sprite(f'{tier}-half', bloom=0.35)

    def poly(k, count=48):
        idx = (np.arange(count) * PHI // count) % PHI
        xy = project((edge[idx] * k) @ rot.T + off)
        return [round(float(v), 3) for v in xy.ravel()]

    mid = project(world(np.zeros(3) - nrm * 0.12) + off)[0]
    meta['half'][str(tier)] = {'face': poly(0.93), 'cave': poly(CAVE + 0.012),
                               'mid': [round(float(mid[0]), 3), round(float(mid[1]), 3)]}
    del rim_r


def build_burst():
    """A neutral fan of crystals rooted at the bottom; the game tints it to the find."""
    setup()
    x = Crystals(5)
    rs = x.rs
    root = np.array([0.0, 0.0, -0.62])
    count = 15
    for i in sorted(range(count), key=lambda i: -abs(i - 7)):
        t = i / (count - 1) - 0.5
        ang = t * 1.95 + rs.uniform(-0.08, 0.08)
        ln = 1.45 * (1 - abs(t) * 0.55) * (0.74 if i % 2 else 1.0) * rs.uniform(0.9, 1.08)
        front = -0.12 if i % 2 else 0.1
        x.add(root + np.array([t * 0.38, front, 0]), (math.sin(ang), front, math.cos(ang)), ln, 0.075 + ln * 0.055,
              '#8F86B4', '#F8F6FF', glow=0.1)
    x.build('burst', metal=0.55, rough=0.06, bevel=0.014)
    render_sprite('burst', bloom=0.6)


# ====================================================================== meta
def load_meta():
    if os.path.exists(META_PATH):
        m = re.search(r'= (\{.*\});', open(META_PATH).read(), re.S)
        if m:
            return json.loads(m.group(1))
    return {'outline': {}, 'fx': {}, 'half': {}}


def save_meta(meta):
    body = json.dumps(meta, separators=(',', ':'), sort_keys=True)
    with open(META_PATH, 'w') as f:
        f.write('/* Generated by art/geodes.py: do not edit. Canvas units are geode radii, origin at the centre. */\n')
        f.write('export interface GeodeMeta {\n'
                '  outline: Record<string, number[]>;\n'
                '  fx: Record<string, { veins: number[][]; tips: number[] }>;\n'
                '  half: Record<string, { face: number[]; cave: number[]; mid: number[] }>;\n'
                '}\n')
        f.write(f'export const META: GeodeMeta = {body};\n')


def main(args):
    jobs = []
    for a in args or [str(t) for t in range(1, 9)] + ['burst']:
        if a == 'burst':
            jobs.append((0, 'burst'))
        elif ':' in a:
            t, r = a.split(':')
            jobs.append((int(t), r))
        else:
            jobs += [(int(a), r) for r in RARITIES + ['half']]
    meta = load_meta()
    for tier, kind in jobs:
        if kind == 'burst':
            build_burst()
        elif kind == 'half':
            build_half(tier, meta)
        else:
            build_rock(tier, kind, meta)
        save_meta(meta)


if __name__ == '__main__':
    main(sys.argv[1:])
