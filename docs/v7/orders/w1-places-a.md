# Work order W1 `places-a`: the shared backdrop library, then places 2, 1, 3, 4

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`, then `docs/DESIGN_V7.md` sections 3.1, 5.1, 5.2.
Then look at `art/rig.py`, the first 120 lines of `art/workshops.py` (scene reset, tilt 8 camera,
finish) and the `mat()` helper at the top of `art/map_islands.py`: the new pictures must belong to the
same family as the existing workshop and island renders.

## Goal
Rendered 3D backdrops that make the main stage show the place the player is in. You build the shared
library both place builders use, then four places. ORDER MATTERS: library first (another builder is
waiting for it), then place 2 (Basalt Cliffs, where the player is now), then 1, 3, 4.

## Files you own
- `art/places_lib.py` (new, shared; `places-b` imports it and must not edit it)
- `art/places_a.py` (new): scenes for places 1 to 4
- `src/assets/place/1-back.webp` .. `4-back.webp`, `1-front.webp` .. `4-front.webp`
Nothing else. No TypeScript. A new file under `src/assets/place/` needs no registration.

## Step 1 (finish within 15 minutes): `art/places_lib.py`
Keep to exactly this interface so `places-b` can code against it before it lands:
```python
W, H = 780, 840            # back picture; front is 780 x 260, the bottom 260 rows of the same frame
PX = 100.0                 # pixels per world unit at the y = 0 plane
# World: X right, Z up, -Y toward the viewer. Pixel (px, py) is world x = (px - 390) / PX,
# z = (840 - py) / PX on the y = 0 plane. Depth goes to +Y (far band y 6..12, mid 2..6, near -1..2).
def reset(samples=24, ambient=0.55, key=2.6, key_color=(1.0, 0.93, 0.82)): ...  # empty scene, ortho camera tilt 8 deg framing W x H, warm key from the upper left, soft fill
def mat(name, colors, scale=3.0, rough=0.6, bump=0.25, metal=0.0, coat=0.0, emit=0.0): ...  # mottled noise material, as map_islands.mat
def sky(top, mid, low, glow=None): ...            # gradient backplate far behind; glow = (px, py, radius_px, color)
def awning(c1, c2, rail='#C8963A'): ...            # striped canvas band, rows 0..110, scalloped lower edge, brass rail, soft shadow under it
def ground(colors, z=3.4, far=12.0): ...           # ground plane from the floor line toward the viewer
def scatter(make, n, box, seed, scale=(0.7, 1.3)): ...  # place n copies of make() in box ((x0,x1),(y0,y1)) on the ground
def render_back(tier, preview=None): ...           # renders, grades, writes src/assets/place/<tier>-back.webp; preview=DIR writes a 390 x 420 png there instead
def render_front(tier, preview=None): ...          # only objects in the collection 'front', transparent film, crops the bottom 260 rows
def grade(img): ...                                # shared finish: gentle bloom, quiet-zone softening, lamp-zone darkening, vignette
def check(tier): ...                               # prints quiet-zone mean value and saturation, lamp-zone value, file sizes; exits non-zero if out of range
```
`grade()` does to every picture: in the quiet zone (x 235..545, y 250..640, feathered 60 px) blur
radius 2, contrast x0.8, saturation x0.75, and pull value into 25..45%; in the lamp zone (circle
(620, 215) radius 80, feathered) value x0.85; overall vignette 12%. Export WebP quality 82, lower it
in steps until the back is at most 110 KB and the front at most 45 KB.
Give the script the usual CLI: `python art/places_a.py 2 --preview DIR`, `python art/places_a.py 2 1`.
Tell the lead the moment the library is usable (one line: "places_lib ready").

## The look (identical text in the `places-b` order: both halves must read as one set)
- Style: the game's glossy, warm, toy-like 3D. Chunky simple shapes with bevelled edges, soft noise
  colour variation, a thin glossy coat on stones and crystals, no photo textures, no thin noisy detail.
  Think of a hand-made diorama seen from the bench.
- Three depth bands: far (sky or cave depth, pale, low contrast), mid (the landmark and two or three
  big shapes of the place), near (ground running toward the viewer and under the bench).
- Rows 0..110: the awning, in the place's two colours. Same shape at every place, only colours change.
- Landmark: centred at pixel (172, 300), inside radius 95. One clear, charming object with a small
  warm light in it (it is a tappable secret). It is the most detailed thing in the picture.
- Quiet zone x 235..545, y 250..640: behind the geode. Only large soft shapes there.
- Lamp zone (620, 215) radius 80: calm, slightly darker.
- Horizon or floor line between y 470 and 520. Below y 600 only ground.
- Right side x 560..780, y 280..520: the second mid shape, lower contrast than the landmark.
- Front picture: dressing only in x 0..150 and x 630..780 (rocks, plants, small crystals of the
  place), fully transparent between, with a soft contact shadow under each cluster.
- Colour: warm key light from the upper left everywhere, even in caves (a shaft, a glow). Purple is
  never the main colour of a picture.

## Your four places
| Tier | Place | Scene | Landmark | Awning | Notes |
|---|---|---|---|---|---|
| 2 | Basalt Cliffs | tall hexagon basalt columns stepping down to an amber sunset sea, wet dark stone with orange rim light | a small white lighthouse with a lit lamp on a column stack | cream / amber | columns right side too, lower; sun low over the sea in the far band, not in the quiet zone |
| 1 | Riverbank | dawn river bend, reeds, round stepping stones, soft green hills, peach sky | a wooden water mill with a turning-wheel look | cream / leaf green | the river crosses the mid band; pebbles in the front dressing |
| 3 | Sandstone Canyon | layered red and orange arches, palms, a string of small lanterns | a stone arch with a green oasis seen through it | sand / jade | jade accents; warm, never brown mud |
| 4 | Amethyst Grotto | a cave mouth of dark teal rock with a teal pool and glowing crystal clusters | a giant faceted crystal pillar | teal / violet | rock is dark teal and blue-green; violet only on crystals; a warm shaft of light from the upper left |

## Working rules
- Blender: `/tmp/claude-0/s/834942362517/scratchpad/bpyenv/bin/python art/places_a.py ...`. Up to three builders
  render at once on four cores: previews at 390 x 420 with 12 samples (`--preview`), finals once per
  place with 24 samples. Never loop full renders.
- Previews go to `/tmp/claude-0/s/834942362517/scratchpad/v7/places-a/`.
- CHECKPOINT: when the first preview of place 2 looks right to you, tell the lead its path and go on
  with the final of place 2 without waiting.
- Look at every preview yourself (Read tool) and judge it against the look rules before rendering the
  final. Composite a grey 200 px disc at (390, 480) and a gold lamp shape at (620, 215) over a copy of
  the preview to see what the game will put there.

## How to check
- `check(tier)` passes for each place (quiet-zone value 25..45%, saturation under 45%, sizes in budget).
- A contact sheet of the four backs at 195 x 210 each: they are four clearly different places and one
  family. Save it as `/tmp/claude-0/s/834942362517/scratchpad/v7/places-a/sheet.png`.
- The front pictures are fully transparent between x 150 and 630 (assert it in `check`).

## Report
The files written with sizes; the sheet path; `check` output; render seconds per final; anything in
`places_lib.py` that `places-b` should know; anything you did not finish (which places).
