"""The red runner of the Legendary hall goes on to the player: its nearest middle tile was dark, which read as a flat
band under the carpet on a low screen. Run once, on the picture art/vault_show9.py makes:
    python3 art/legendary_runner.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PIC = Path(__file__).resolve().parent.parent / 'src/assets/scene/legendary_hall.webp'
TILE = [(441, 910), (754, 910), (851, 1153), (350, 1153)]

img = Image.open(PIC).convert('RGB')
mask = Image.new('L', img.size)
ImageDraw.Draw(mask).polygon(TILE, fill=255)
k = np.asarray(mask.filter(ImageFilter.GaussianBlur(1.6)), np.float32)[..., None] / 255
a = np.asarray(img, np.float32)
inside = a[np.asarray(mask) > 0].mean(0)
if inside[0] > 80:
    raise SystemExit('already red')
red = a[930:1130, 860:960].mean((0, 1))
# the red of the tile beside it, with what is mirrored in the dark one laid over
lit = red + (a - inside) * 1.15
Image.fromarray(np.clip(a * (1 - k) + lit * k, 0, 255).astype(np.uint8)).save(PIC, quality=84, method=6)
print('runner', inside.round(), '->', red.round(), PIC.stat().st_size)
