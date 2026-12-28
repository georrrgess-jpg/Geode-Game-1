"""The two vault card frames that are painted, not rendered: plain walnut for Common, split obsidian for Primordial.
python3 art/vault_frames.py  ->  src/assets/vault/frame-common.webp, frame-primordial.webp"""
import numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent / 'src/assets'
W, H = 232, 300
K = 3
rng = np.random.default_rng(7)


def plank(w, h):
    """Walnut with its grain running along the length (x)."""
    n = np.zeros((h, w))
    for cells, amp in ((3, .5), (9, .3), (26, .2)):
        g = Image.fromarray((rng.random((cells, 4)) * 255).astype('uint8')).resize((w, h), Image.BICUBIC)
        n += np.asarray(g) / 255 * amp
    lo, mid, hi = (np.array(c, float) for c in ((92, 47, 23), (156, 90, 42), (216, 146, 74)))
    t = np.clip((n - .28) * 2, 0, 1)[..., None]
    col = np.where(t < .5, lo + (mid - lo) * t * 2, mid + (hi - mid) * (t - .5) * 2)
    y = np.linspace(0, 1, h)[:, None, None]
    # rounded over: a lit edge, a dark groove towards the inside
    shade = 1.28 - .5 * y + .3 * np.exp(-((y - .14) / .09) ** 2) - .45 * np.exp(-((y - .8) / .07) ** 2)
    return Image.fromarray(np.clip(col * shade, 0, 255).astype('uint8'))


def common():
    w, h, b = W * K, H * K, 21 * K
    m = 4 * K
    im = Image.new('RGBA', (w, h))
    fw, fh = w - 2 * m, h - 2 * m
    for side in range(4):
        long = fw if side % 2 == 0 else fh
        p = plank(long, b).convert('RGBA')
        a = Image.new('L', (long, b), 0)
        ImageDraw.Draw(a).polygon([(0, 0), (long, 0), (long - b, b), (b, b)], fill=255)
        p.putalpha(a)
        if side in (2, 3):
            p = p.transpose(Image.FLIP_TOP_BOTTOM)
        if side == 3:
            p = p.transpose(Image.FLIP_TOP_BOTTOM).transpose(Image.ROTATE_90)
            im.alpha_composite(p, (m, m))
        elif side == 1:
            p = p.transpose(Image.ROTATE_270)
            im.alpha_composite(p, (w - m - b, m))
        else:
            im.alpha_composite(p, (m, m if side == 0 else h - m - b))
    d = ImageDraw.Draw(im)
    ink = (42, 19, 12, 235)
    d.rectangle([m, m, w - m, h - m], outline=ink, width=int(1.6 * K))
    d.rectangle([m + b, m + b, w - m - b, h - m - b], outline=ink, width=int(1.6 * K))
    for x, y in ((m, m), (w - m, m), (m, h - m), (w - m, h - m)):
        d.line([x, y, x + (b if x == m else -b), y + (b if y == m else -b)], fill=(42, 19, 12, 150), width=K)
    im.resize((W, H), Image.LANCZOS).save(ROOT / 'vault/frame-common.webp', quality=88)


def primordial():
    """A dark frame with living gold in its cracks; the rendered shards of the opening scene stand out over all four edges."""
    sheet = Image.open(ROOT / 'scene/primordial_frame.webp').convert('RGBA')
    c = sheet.width // 3
    shards = []
    for i in range(9):
        s = sheet.crop((i % 3 * c, i // 3 * c, (i % 3 + 1) * c, (i // 3 + 1) * c))
        shards.append(s.crop(s.getchannel('A').point(lambda v: 255 if v > 30 else 0).getbbox()))
    # painted on a sheet a seventh wider than the card: src/vault/vault.css lays it over by the same share
    pad = 20
    w, h = (W + 2 * pad) * 2, (H + 2 * pad) * 2
    p = pad * 2
    im = Image.new('RGBA', (w, h))
    glow = Image.new('RGBA', (w, h))
    box = [p + 14, p + 14, w - p - 14, h - p - 14]
    ImageDraw.Draw(glow).rounded_rectangle(box, 26, outline=(255, 120, 40, 255), width=22)
    im.alpha_composite(glow.filter(ImageFilter.GaussianBlur(11)))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle(box, 24, outline=(18, 10, 8, 255), width=30)
    d.rounded_rectangle([v + (4 if i < 2 else -4) for i, v in enumerate(box)], 20, outline=(255, 182, 46, 255), width=4)
    d.rounded_rectangle([v + (25 if i < 2 else -25) for i, v in enumerate(box)], 8, outline=(255, 214, 110, 255), width=4)
    order = rng.permutation(np.arange(4000) % 9)
    n = 0

    def put(x, y, size, turn):
        nonlocal n
        s = shards[order[n]]
        n += 1
        k = size / max(s.size)
        s = s.resize((int(s.width * k), int(s.height * k)), Image.LANCZOS).rotate(turn, Image.BICUBIC, expand=True)
        im.alpha_composite(s, (int(np.clip(x - s.width / 2, 0, w - s.width)), int(np.clip(y - s.height / 2, 0, h - s.height))))
    l, t, r, b = box[0] + 12, box[1] + 12, box[2] - 12, box[3] - 12
    for j in range(5):
        y = t + (b - t) * (j + .5) / 5 + rng.uniform(-8, 8)
        put(l - 3, y, rng.uniform(72, 92), rng.uniform(0, 360))
        put(r + 3, y + rng.uniform(-12, 12), rng.uniform(72, 92), rng.uniform(0, 360))
    for j in range(3):
        x = l + (r - l) * (j + .5) / 3 + rng.uniform(-8, 8)
        put(x, b + 3, rng.uniform(72, 92), rng.uniform(0, 360))
        if j != 1:
            put(x, t - 3, rng.uniform(72, 92), rng.uniform(0, 360))
    for x, y in ((l, t), (r, t), (l, b), (r, b)):
        put(x, y, 122, rng.uniform(0, 360))
    put((l + r) / 2, t - 4, 136, 0)
    # the black-fire opal in the crest
    cx, cy, R = (l + r) // 2, t - 2, 24
    op = Image.new('RGBA', (w, h))
    od = ImageDraw.Draw(op)
    od.ellipse([cx - R - 6, cy - R - 6, cx + R + 6, cy + R + 6], fill=(168, 98, 12, 255))
    od.ellipse([cx - R - 3, cy - R - 3, cx + R + 3, cy + R + 3], fill=(255, 214, 110, 255))
    od.ellipse([cx - R, cy - R, cx + R, cy + R], fill=(30, 8, 20, 255))
    fire = Image.new('RGBA', (w, h))
    fd = ImageDraw.Draw(fire)
    for a, col in ((20, (255, 74, 61)), (92, (255, 182, 46)), (164, (47, 220, 150)), (236, (60, 170, 255)), (308, (200, 90, 255))):
        q = np.radians(a)
        x, y = cx + np.cos(q) * R * .48, cy + np.sin(q) * R * .48
        fd.ellipse([x - 10, y - 10, x + 10, y + 10], fill=(*col, 255))
    op.alpha_composite(fire.filter(ImageFilter.GaussianBlur(4)))
    od.ellipse([cx - 13, cy - 16, cx - 3, cy - 8], fill=(255, 255, 255, 230))
    im.alpha_composite(op)
    im.resize((W + 2 * pad, H + 2 * pad), Image.LANCZOS).save(ROOT / 'vault/frame-primordial.webp', quality=90)


common()
primordial()
