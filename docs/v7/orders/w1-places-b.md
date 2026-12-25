# Work order W1 `places-b`: backdrops for places 5, 6, 7, 8

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`, then `docs/DESIGN_V7.md` sections 3.1, 5.1, 5.2.
Then look at `art/rig.py`, the first 120 lines of `art/workshops.py` and the `mat()` helper at the top
of `art/map_islands.py`: the new pictures must belong to the same family as the existing renders.

## Goal
Rendered 3D backdrops that make the main stage show the place the player is in. You make four places.
Another builder (`places-a`) writes the shared library `art/places_lib.py` in the first 15 minutes.
Until it lands, write your scenes' geometry and materials against the interface below (build and look
at them with a throwaway camera of your own in the scratchpad); switch to the library as soon as the
lead says "places_lib ready". Do not edit the library: if it lacks something, add a helper in your own
script and say so in the report.

## Files you own
- `art/places_b.py` (new): scenes for places 5 to 8
- `src/assets/place/5-back.webp` .. `8-back.webp`, `5-front.webp` .. `8-front.webp`
Nothing else. No TypeScript. A new file under `src/assets/place/` needs no registration.

## The library interface you code against
```python
W, H = 780, 840            # back picture; front is 780 x 260, the bottom 260 rows of the same frame
PX = 100.0                 # pixels per world unit at the y = 0 plane
# World: X right, Z up, -Y toward the viewer. Pixel (px, py) is world x = (px - 390) / PX,
# z = (840 - py) / PX on the y = 0 plane. Depth goes to +Y (far band y 6..12, mid 2..6, near -1..2).
def reset(samples=24, ambient=0.55, key=2.6, key_color=(1.0, 0.93, 0.82)): ...
def mat(name, colors, scale=3.0, rough=0.6, bump=0.25, metal=0.0, coat=0.0, emit=0.0): ...
def sky(top, mid, low, glow=None): ...            # glow = (px, py, radius_px, color)
def awning(c1, c2, rail='#C8963A'): ...            # rows 0..110
def ground(colors, z=3.4, far=12.0): ...
def scatter(make, n, box, seed, scale=(0.7, 1.3)): ...
def render_back(tier, preview=None): ...           # writes src/assets/place/<tier>-back.webp, or a 390 x 420 png into preview
def render_front(tier, preview=None): ...          # only objects in the collection 'front', transparent film
def grade(img): ...                                # shared finish, applied by render_back
def check(tier): ...                               # quiet-zone and size checks, non-zero exit when out of range
```
CLI of your script: `python art/places_b.py 5 --preview DIR`, `python art/places_b.py 5 6`.

## The look (identical text in the `places-a` order: both halves must read as one set)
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

## Your four places (render in this order)
| Tier | Place | Scene | Landmark | Awning | Notes |
|---|---|---|---|---|---|
| 5 | Frozen Cavern | a hall of blue ice with smooth pillars, snow floor, open sky through a crevasse | an ice arch with green and cyan aurora behind it | white / cyan | keep the ice pale blue to white, never grey; warm lantern glow on the snow near the awning |
| 6 | Magma Rift | black obsidian ledges, slow lava falls and a lava river, ember-orange sky | a tall lava fall dropping into a glowing pool | charcoal / orange | lava is emissive but must stay out of the quiet zone; rock there is dark warm grey |
| 7 | Royal Vault | an underground treasury hall, teal stone pillars, crimson banners, heaps of coins | a great round vault door in brass and gold, slightly open with light behind | crimson / gold | gold belongs at the sides and on the landmark; the quiet zone is a dark teal wall panel |
| 8 | Meteor Crater | a crater rim at night, glowing cyan shards in the ground, a sky full of stars | a fallen star: a cracked boulder with a bright gold and cyan core | indigo / cyan | deep indigo and night blue, cyan and gold light; no violet or magenta washes |

## Working rules
- Blender: `/tmp/claude-0/s/834942362517/scratchpad/bpyenv/bin/python art/places_b.py ...`. Up to three builders
  render at once on four cores: previews at 390 x 420 with 12 samples (`--preview`), finals once per
  place with 24 samples. Never loop full renders.
- Previews go to `/tmp/claude-0/s/834942362517/scratchpad/v7/places-b/`.
- CHECKPOINT: when the first preview of place 5 looks right to you, tell the lead its path and go on
  with the final without waiting.
- Look at every preview yourself (Read tool) and judge it against the look rules before rendering the
  final. Composite a grey 200 px disc at (390, 480) and a gold lamp shape at (620, 215) over a copy of
  the preview to see what the game will put there. If `places-a` has already written
  `/tmp/claude-0/s/834942362517/scratchpad/v7/places-a/` previews, look at one and match its weight and finish.

## How to check
- `check(tier)` passes for each place (quiet-zone value 25..45%, saturation under 45%, back at most
  110 KB, front at most 45 KB, front transparent between x 150 and 630).
- A contact sheet of the four backs at 195 x 210 each: four clearly different places, one family.
  Save it as `/tmp/claude-0/s/834942362517/scratchpad/v7/places-b/sheet.png`.

## Report
The files written with sizes; the sheet path; `check` output; render seconds per final; any helper you
had to add outside the library; anything you did not finish (which places).
