"""How much of each rock is opaque, however it leans or is mirrored: src/render/rockHearts.ts.
Run again when a picture in src/assets/geode changes:  python3 tools/v8/rock-hearts.py   (needs Pillow and numpy)"""
import glob, os, re
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
source = open(os.path.join(ROOT, 'src/render/geodeSprites.ts')).read()
box = lambda n: float(re.search(n + r' = ([\d.]+)', source)[1])
X, TOP, W = box('BOX_X'), box('BOX_TOP'), box('BOX_W')
N = 260      # points across a picture: a hundredth of the radius each
ROWS = 26    # rows of a tenth of the radius, from the top of the box
EDGE = 6     # it may shake or be squashed by this much
LEAN = 8.6   # and lean by so many degrees, to either side and with its shudder (MAX_TILT in src/game/find.ts)

lines = []
for file in sorted(glob.glob(os.path.join(ROOT, 'src/assets/geode/[1-9]-*.webp'))):
    name = os.path.basename(file)[:-5]
    if not re.match(r'\d-(common|rare|epic|mythic|golden)$', name):
        continue
    alpha = Image.open(file).convert('RGBA').resize((N, N), Image.BILINEAR).getchannel('A')
    solid = np.ones((N, N), bool)
    for turn in np.linspace(-LEAN, LEAN, 7):
        solid &= np.array(alpha.rotate(turn, Image.BILINEAR, center=(X / W * N, TOP / W * N))) > 250
    solid &= solid[:, ::-1]
    heart = solid.copy()
    for dx in range(-EDGE, EDGE + 1, 3):
        for dy in range(-EDGE, EDGE + 1, 3):
            heart &= np.roll(np.roll(solid, dx, 1), dy, 0)
    middle = round(X / W * N)
    halves = []
    for row in range(ROWS):
        rows = heart[row * N // ROWS:(row + 1) * N // ROWS]
        half = 0
        while half < middle - 1 and rows[:, middle - half - 1:middle + half + 1].all():
            half += 1
        halves.append(half)
    lines.append(f"  'geode/{name}': [{', '.join(map(str, halves))}],")

with open(os.path.join(ROOT, 'src/render/rockHearts.ts'), 'w') as out:
    out.write("""/**
 * Written by tools/v8/rock-hearts.py: how far to each side of its middle a rock is opaque, in hundredths of its radius,
 * for 26 rows of a tenth of the radius from the top of its box. Light behind that is not painted.
 */
export const ROCK_HEARTS: Readonly<Record<string, readonly number[]>> = {
""" + '\n'.join(lines) + '\n};\n')
print(len(lines), 'rocks')
