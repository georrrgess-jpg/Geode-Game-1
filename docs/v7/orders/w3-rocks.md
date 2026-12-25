# Work order W3 `rocks` (Blender, can start as soon as a render slot is free): rocks for places 9 to 12, and rocks 6, 7, 8 without purple

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; `/tmp/claude-0/s/834942362517/scratchpad/v7/orders/w3-content.md`; in `/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`, `# audit:art`:
"Four of the eight rocks lean purple", "Rarity dressing is the same sticker on every rock", "The rocks
do not belong to the scene". Then `art/geodes.py` in full (it renders every place in five versions
plus the opened half, and writes `src/render/geodeMeta.ts`) and the sheet
`/tmp/claude-0/s/834942362517/scratchpad/v7/audit/art/geodes.png`.
Needs merged first: nothing. The game ignores files for tiers above its `MAX_TIER` until the data
order lands.

## Files you own
`art/geodes.py`; `src/assets/geode/9-*.webp` .. `12-*.webp` (common, rare, epic, mythic, golden,
half), the re-rendered `6-*`, `7-*`, `8-*`; `src/render/geodeMeta.ts` (the script writes it: keep
every existing entry for tiers 1 to 5 byte for byte, and tell the lead that tiers 6 to 12 changed).
No other TypeScript: the silhouette ids and materials for the live effects are added by `w3-world`
from your report.

## What to make, in this order
1. **Places 9 to 12**, each in all six pictures, 512 px as the others (`SCALE` continues: 1.0, 1.01,
   1.02, 1.03). Each rock must be a different KIND of object from the eight before it:
   9 Tidal Coral: a barnacled teal boulder with coral fans and a wet sheen, inner crystals coral pink
   and aqua. 10 Glowcap Burl: a knotted dark wood burl with bark plates, small glowing mushrooms and
   lime light in the seams. 11 Thunder Slate: stacked blue-grey slate leaves bound by a copper band,
   yellow light flickering in the splits. 12 Prism Heart: a smooth ivory stone egg with clear crystal
   windows that throw small rainbows, rose light inside.
   The rarity dressing grows out of the place (coral spears, mushroom shelves, copper rods, clear
   prisms) and takes the rarity colour only in its glow and rim; cracks are thin, branching and
   follow the surface, never a zigzag line.
2. **Rocks 6, 7 and 8 without purple.** 6 Magma: jet-black glass with orange and yellow lava, no
   violet. 7 Royal: white marble or royal blue enamel with gold bands. 8 Meteor: charcoal iron with
   teal and green star-glow. Same silhouettes, frames and meta positions as today so the live effects
   still line up; only materials, dressing and light change. Check the share of purple pixels (the
   review measured 53%, 30% and 60%): under 5% in the common versions.
3. If time remains: a cool rim light on the shadow side and a warm bounce underneath on every rock
   you render, as the review asks.
Order inside item 1: 9, 10, 11, 12. Small low-sample previews to `/tmp/claude-0/s/834942362517/scratchpad/v7/rocks/`; one final per
picture. A full place is about six renders: finish a place before starting the next.

## How to check
A sheet like `audit/art/geodes.png` with your seven places; each new rock recognisable at 96 px;
the purple share numbers; `npx tsc --noEmit` still passes with the rewritten `geodeMeta.ts`.

## Report
Files and sizes; the sheet; purple shares before and after; for each new place the material colours
(deep, base, light, highlight, energy) the code should use for its live effects; what is not finished.
