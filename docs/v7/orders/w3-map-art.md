# Work order W3 `map-art` (Blender, after the first three art orders have slots): islands 9 to 12 and a Map ground that lines up

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; `/tmp/claude-0/s/834942362517/scratchpad/v7/orders/w3-content.md`; in `/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`, `# audit:art`:
"The map is low resolution, crowded and out of register" and "Map islands have clipped edges and
blown-out materials". Then `art/map_islands.py`, `art/map_backdrop.py`, and the sheet
`/tmp/claude-0/s/834942362517/scratchpad/v7/audit/art/map.png`.
Needs merged first: nothing. The code order `w3-map` uses your files; agree nothing with it beyond
the names and sizes below.

## Files you own
`art/map_islands.py`, `art/map_backdrop.py`; `src/assets/map/9.webp` .. `12.webp`; the re-framed
`map/1.webp`, `5.webp`, `8.webp`; `src/assets/map/strip-1.webp` .. `strip-12.webp`.

## What to make, in this order
1. Islands 9 to 12 in the family of the eight (same camera, size and finish): a coral atoll with a
   lagoon; a mossy stump island of glowing mushrooms; a storm-wrapped rock needle with a copper rod;
   a white sanctum platform with a floating prism. 8% safe margin on every side, nothing cut.
2. Twelve ground strips, one per stop: 1080 x 480, opaque, at most 60 KB each, the biome of that
   place seen from the islands' camera (real modelled ground, not stamped shapes), with the top and
   bottom 60 px fading toward a shared neutral haze colour (#CFE3EA) so any two strips join without a
   seam. The island sits on the strip's centre: keep the middle 300 x 220 calm.
3. Fix the clipped and blown-out islands: 8 (stars cut at the top), 1 (foam balls cut at the bottom:
   use a soft mist), 5 (snow with blue shadow and sparkle); crystals on 1, 5 and 8 use the
   translucent crystal material.
Previews to `/tmp/claude-0/s/834942362517/scratchpad/v7/map-art/`.

## How to check
A tall sheet: the twelve strips stacked with their islands on top, as the Map will show them. No
seam between strips, every island whole.

## Report
Files and sizes; the sheet; what is not finished.
