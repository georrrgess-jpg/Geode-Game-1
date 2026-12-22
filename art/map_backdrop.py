"""The painted world behind the Map's journey: 720x1600, riverbank at the bottom, cosmos at the top.

    python art/map_backdrop.py            # -> src/assets/map/backdrop.webp
    python art/map_backdrop.py out.webp
"""
import math
import os
import random
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 720, 1600
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rng = np.random.default_rng(7)
rnd = random.Random(7)


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float32)


def value_noise(cell_x, cell_y, seed):
    gen = np.random.default_rng(seed)
    gw, gh = int(W / cell_x) + 3, int(H / cell_y) + 3
    grid = gen.random((gh, gw)).astype(np.float32)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    x /= cell_x
    y /= cell_y
    xi, yi = x.astype(int), y.astype(int)
    fx, fy = x - xi, y - yi
    fx = fx * fx * (3 - 2 * fx)
    fy = fy * fy * (3 - 2 * fy)
    a = grid[yi, xi] * (1 - fx) + grid[yi, xi + 1] * fx
    b = grid[yi + 1, xi] * (1 - fx) + grid[yi + 1, xi + 1] * fx
    return a * (1 - fy) + b * fy


def fbm(cell, octaves, seed):
    total, amp, norm = 0, 1.0, 0.0
    for o in range(octaves):
        total = total + value_noise(cell / 2 ** o, cell / 2 ** o, seed + o * 11) * amp
        norm += amp
        amp *= 0.55
    return total / norm


# Bands from the top of the image down: (low ground, high ground).
BANDS = [
    ('#1A0F4A', '#4B2B8F'),  # cosmos (place 8)
    ('#C98A2E', '#FFE08A'),  # royal gold (7)
    ('#4A1424', '#A8321F'),  # magma (6)
    ('#6FB8E6', '#E9F9FF'),  # frozen (5)
    ('#4B237F', '#9A57D0'),  # amethyst (4)
    ('#D8742F', '#FFCB70'),  # canyon (3)
    ('#1F5E86', '#5C86A0'),  # basalt coast (2)
    ('#2C9140', '#A6DC4C'),  # riverbank (1)
]


def main(out):
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    height = fbm(230, 6, 3)
    detail = fbm(46, 4, 90)
    warp = (fbm(190, 4, 40) - 0.5) * 190 + (fbm(50, 3, 60) - 0.5) * 36
    pos = np.clip((y + warp) / H * len(BANDS), 0, len(BANDS) - 1e-3)
    img = np.zeros((H, W, 3), np.float32)
    shade_mix = np.clip((height - 0.5) * 2.4 + 0.5 + (detail - 0.5) * 0.7, 0, 1)
    # quantised a little, so it reads as brush-laid terraces rather than a blur
    steps = np.floor(shade_mix * 6) / 5
    shade_mix = (shade_mix * 0.45 + np.clip(steps, 0, 1) * 0.55)[..., None]
    soft = 0.09
    for i, (low, high) in enumerate(BANDS):
        inside = np.clip((pos - (i - soft)) / (2 * soft), 0, 1) if i else np.ones_like(pos)
        colour = rgb(low) * (1 - shade_mix) + rgb(high) * shade_mix
        img = img * (1 - inside[..., None]) + colour * inside[..., None]

    # hill shading from the upper left
    relief = height * 70 + detail * 9
    dy, dx = np.gradient(relief)
    light = np.clip(1 + (dx + dy) * 0.22, 0.7, 1.32)[..., None]
    img = img * light
    painted = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), 'RGB').convert('RGBA')

    def layer():
        return Image.new('RGBA', (W, H), (0, 0, 0, 0))

    def lay(top, blur=0.0):
        if blur:
            top = top.filter(ImageFilter.GaussianBlur(blur))
        painted.alpha_composite(top)

    band = H / len(BANDS)

    def spots(index, count, pad=0.1):
        for _ in range(count):
            yield rnd.uniform(-10, W + 10), (index + rnd.uniform(pad, 1 - pad)) * band

    # rivers: the meadow's stream running down to the sea, and lava in the rift
    def stream(y0, y1, x0, width, colour, glow=None, wobble=90):
        pts = []
        for i in range(60):
            t = i / 59
            pts.append((x0 + math.sin(t * 7.3 + x0) * wobble * (0.35 + t) + math.sin(t * 19) * 14, y0 + (y1 - y0) * t))
        for w, c, blur in ([(width * 3.2, glow, 14)] if glow else []) + [(width * 1.5, (255, 244, 205, 120), 2),
                                                                            (width, colour, 0.8)]:
            top = layer()
            d = ImageDraw.Draw(top)
            for a, b in zip(pts, pts[1:]):
                d.line([a, b], fill=c, width=int(w), joint='curve')
                d.ellipse([b[0] - w / 2, b[1] - w / 2, b[0] + w / 2, b[1] + w / 2], fill=c)
            lay(top, blur)

    stream(band * 6.6, H + 20, 160, 26, (46, 186, 240, 255))
    stream(band * 1.9, band * 3.05, 560, 15, (255, 180, 40, 255), (255, 80, 0, 150), 60)
    stream(band * 2.0, band * 2.95, 130, 10, (255, 150, 30, 255), (255, 60, 0, 130), 50)

    def tree(d, px, py, s, dark, light_c):
        d.ellipse([px - s * 0.8, py + s * 0.45, px + s * 1.2, py + s * 1.1], fill=(20, 40, 60, 70))
        d.ellipse([px - s, py - s, px + s, py + s], fill=dark)
        d.ellipse([px - s * 0.75, py - s * 0.9, px + s * 0.35, py + s * 0.15], fill=light_c)

    def peak(d, px, py, s, dark, light_c, cap=None):
        d.ellipse([px - s, py - s * 0.16, px + s * 1.4, py + s * 0.3], fill=(20, 14, 50, 70))
        d.polygon([(px, py - s * 1.25), (px - s, py), (px, py + s * 0.14)], fill=light_c)
        d.polygon([(px, py - s * 1.25), (px + s, py), (px, py + s * 0.14)], fill=dark)
        if cap:
            d.polygon([(px, py - s * 1.25), (px - s * 0.42, py - s * 0.72), (px - s * 0.14, py - s * 0.8),
                       (px, py - s * 0.62), (px + s * 0.18, py - s * 0.82), (px + s * 0.42, py - s * 0.72)], fill=cap)

    def gemstone(d, px, py, s, dark, light_c):
        d.polygon([(px, py - s * 1.6), (px + s * 0.55, py - s * 0.6), (px + s * 0.4, py + s * 0.4),
                   (px - s * 0.4, py + s * 0.4), (px - s * 0.55, py - s * 0.6)], fill=dark)
        d.polygon([(px, py - s * 1.6), (px - s * 0.55, py - s * 0.6), (px - s * 0.4, py + s * 0.4),
                   (px - s * 0.02, py + s * 0.4)], fill=light_c)

    top = layer()
    d = ImageDraw.Draw(top)
    for px, py in sorted(spots(7, 150), key=lambda p: p[1]):
        tree(d, px, py, rnd.uniform(7, 15), (30, 120, 56, 255), (110, 205, 70, 255))
    for px, py in sorted(spots(6, 70), key=lambda p: p[1]):
        h = rnd.uniform(12, 34)
        d.rectangle([px - 8, py - h, px, py], fill=(122, 140, 168, 255))
        d.rectangle([px, py - h, px + 8, py], fill=(56, 70, 104, 255))
        d.ellipse([px - 8, py - h - 4, px + 8, py - h + 4], fill=(150, 196, 180, 255))
    for px, py in sorted(spots(5, 40), key=lambda p: p[1]):
        s, w = rnd.uniform(14, 30), rnd.uniform(12, 24)
        d.ellipse([px - w, py - 4, px + w * 1.6, py + 8], fill=(90, 30, 20, 70))
        d.rectangle([px - w, py - s, px + w, py], fill=(196, 82, 46, 255))
        for k in range(1, 4):
            d.rectangle([px - w, py - s * k / 4 - 2, px + w, py - s * k / 4 + 1], fill=(245, 160, 80, 255))
        d.ellipse([px - w, py - s - 6, px + w, py - s + 6], fill=(255, 190, 100, 255))
    for px, py in sorted(spots(4, 60), key=lambda p: p[1]):
        gemstone(d, px, py, rnd.uniform(7, 17), (122, 44, 186, 255), (222, 150, 255, 255))
    for px, py in sorted(spots(3, 55), key=lambda p: p[1]):
        if rnd.random() < 0.55:
            peak(d, px, py, rnd.uniform(16, 36), (92, 150, 204, 255), (188, 228, 250, 255), (255, 255, 255, 255))
        else:
            gemstone(d, px, py, rnd.uniform(6, 13), (30, 150, 220, 255), (170, 245, 255, 255))
    for px, py in sorted(spots(2, 38), key=lambda p: p[1]):
        s = rnd.uniform(16, 38)
        peak(d, px, py, s, (44, 18, 34, 255), (104, 46, 48, 255), (255, 140, 30, 255))
    for px, py in sorted(spots(1, 44), key=lambda p: p[1]):
        if rnd.random() < 0.3:
            s = rnd.uniform(13, 24)
            d.rectangle([px - s, py - s * 0.7, px + s, py], fill=(255, 240, 214, 255))
            for k in range(-2, 3):
                d.line([(px + k * s * 0.42, py - s * 0.65), (px + k * s * 0.42, py - 2)], fill=(190, 150, 200, 255), width=3)
            d.pieslice([px - s, py - s * 1.6, px + s, py + s * 0.2], 180, 360, fill=(255, 196, 40, 255))
            d.pieslice([px - s * 0.6, py - s * 1.45, px + s * 0.2, py - s * 0.1], 180, 300, fill=(255, 236, 150, 255))
        else:
            tree(d, px, py, rnd.uniform(6, 11), (160, 110, 40, 255), (255, 214, 90, 255))
    for px, py in sorted(spots(0, 26, 0.18), key=lambda p: p[1]):
        r = rnd.uniform(9, 30)
        d.ellipse([px - r, py - r * 0.6, px + r, py + r * 0.6], fill=(130, 92, 215, 110))
        d.ellipse([px - r * 0.78, py - r * 0.4, px + r * 0.78, py + r * 0.52], fill=(40, 20, 92, 255))
    for px, py in spots(0, 24):
        gemstone(d, px, py, rnd.uniform(5, 11), (60, 170, 240, 255), (180, 250, 255, 255))
    lay(top, 0.6)

    # nebula and stars over the cosmos
    for colour, cx, cy, r in (((255, 80, 200), 180, 80, 190), ((60, 220, 255), 560, 150, 170),
                              ((170, 90, 255), 380, 30, 240)):
        top = layer()
        ImageDraw.Draw(top).ellipse([cx - r, cy - r * 0.45, cx + r, cy + r * 0.45], fill=(*colour, 90))
        lay(top, 46)
    top = layer()
    d = ImageDraw.Draw(top)
    for i in range(260):
        px, py = rnd.uniform(0, W), rnd.uniform(0, 1) ** 1.5 * band * 1.05
        r = rnd.uniform(0.6, 1.8)
        d.ellipse([px - r, py - r, px + r, py + r], fill=(235, 244, 255, int(rnd.uniform(130, 255))))
        if i % 17 == 0:
            d.line([px - r * 5, py, px + r * 5, py], fill=(235, 244, 255, 190), width=1)
            d.line([px, py - r * 5, px, py + r * 5], fill=(235, 244, 255, 190), width=1)
    # glints, petals, snow and embers through the lower lands
    for index, colour in ((7, (255, 245, 170)), (4, (255, 190, 250)), (3, (255, 255, 255)), (2, (255, 170, 60)),
                          (1, (255, 252, 220))):
        for px, py in spots(index, 130, 0.0):
            r = rnd.uniform(0.8, 2.4)
            d.ellipse([px - r, py - r, px + r, py + r], fill=(*colour, int(rnd.uniform(110, 230))))
    lay(top)

    # soft cloud banks between the lands, then a brush grain and a gentle vignette
    cloud = np.clip((fbm(120, 5, 210) - 0.52) * 3.4, 0, 1)
    seam = np.zeros((H, W), np.float32)
    for i in range(1, len(BANDS)):
        seam = np.maximum(seam, np.exp(-(((y + warp * 0.6) - i * band) / 46) ** 2))
    a = (cloud * seam * 190).astype(np.uint8)
    mist = Image.new('RGBA', (W, H), (255, 244, 250, 0))
    mist.putalpha(Image.fromarray(a, 'L'))
    lay(mist, 2)

    final = np.asarray(painted.convert('RGB').filter(ImageFilter.ModeFilter(5)), np.float32)
    grain = (value_noise(3, 9, 500) - 0.5) * 16
    edge = 1 - 0.22 * np.clip((np.abs(x - W / 2) / (W / 2) - 0.45) / 0.55, 0, 1) ** 2
    final = (final + grain[..., None]) * edge[..., None]
    # keep it vivid
    grey = final.mean(axis=2, keepdims=True)
    final = grey + (final - grey) * 1.08
    Image.fromarray(np.clip(final, 0, 255).astype(np.uint8), 'RGB').save(out, 'WEBP', quality=62, method=6)
    print('wrote', out, os.path.getsize(out))


main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'src', 'assets', 'map', 'backdrop.webp'))
