# Work order W3 `lagoon`: a whole new place, Coral Lagoon (place 9)

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; the place 9 rows of
`/tmp/claude-0/s/834942362517/scratchpad/v7/orders/w3-content.md` (names, ids, colours, shapes: use them exactly; places 10 to 12
are NOT built now). For method, only the parts you need of: `orders/w3-rocks.md`, `orders/w3-crystals.md`,
`orders/w3-places-c.md`, `orders/w3-map-art.md`, `orders/w3-world.md` in the same folder. Look at a finished rock, crystal, back and
island of the game before you model yours: same family, same finish, same size.

You are the only builder of this place: art and code. It ships only when it is whole. `MAX_TIER` follows the
length of `TIERS`, so the switch is the place 9 row in `src/data/catalog.ts`: add that row LAST, once the
art below exists. If time runs out before that, leave the row out, leave the art in place and say so.

## Files you own
New scripts `art/lagoon.py` (one script for all of it; import from `geodes.py`, `crystals.py`, `places_lib.py`,
`map_islands.py`, `rig.py`, do not edit them: `geodeMeta.ts` and `crystalMeta.ts` get your entries by hand or from your
script, existing entries stay byte for byte); `src/assets/geode/9-*.webp`, `src/assets/crystal/<six ids>.webp` and the two
heroes, `src/assets/place/9-back.webp`, `9-front.webp`, `src/assets/map/9.webp`; `src/data/catalog.ts` (new row and six crystals
only), `src/data/ranks.ts` and `rewards.ts` if they are indexed by place, `src/render/geodeShell.ts`, `palettes.ts`, `geodeMeta.ts`,
`crystalMeta.ts`, `bgPlace.ts` (one entry each), `src/audio/score.ts` / `music.ts` `PLACES` table: one entry (the
`sound` builder owns the rest of that folder: small targeted edit), `src/ui/sheetMap.ts` and `map.css` (room for a ninth stop),
`src/ui/hud.ts` line about 554 (`[1..8]` becomes `TIERS`), `src/shared/types.ts` (`Silhouette` gains `'coral'`), tests that count
places or crystals (use `MAX_TIER` / `CRYSTALS.length`, never a new literal).

## What to make, in this order
1. **The rock**, Tidal Coral, all six pictures (common, rare, epic, mythic, golden, half): a barnacled teal boulder with
   coral fans and a wet sheen, coral pink and aqua crystals inside. Rarity dressing: coral spears in the rarity's colour.
2. **The six crystals** (Sea Glass, Shell Agate, Coral Branch, Lagoon Aquamarine, Pearl Moon, Tide Queen) at 256 px, heroes at
   560 px for Pearl Moon and Tide Queen. Six different things with six outlines, deep saturated colour, thin bright edges.
3. **The scene**: back and front to the composition contract, landmark the leaning palm on its islet with a rope swing;
   turquoise shallow water, pale rock ring, noon light. Not the Riverbank and not the Desert Oasis.
4. **The island** for the Map: a small coral atoll round a lagoon, 8% safe margin.
5. **The data**: name Coral Lagoon, rock Tidal Coral, unlock price 2.5T, base value twice that of place 8, harder meter
   patterns like place 8's. No Titan yet: `src/titan/data.ts` has eight, so every place that reads a Titan by tier (Map line,
   objective bar, bench trophy, `wake` counts, save arrays) must simply show nothing for place 9 and never throw. The live
   effects, the drawn fallbacks, the Crystals sheet tab, "4 / 54" counts, mastery stars, the place plate, travel and the prestige
   rules must all work with nine. First-prestige rules and the prices, pay and timing of places 1 to 8 do not change at
   all, so the pacing windows must not move.
6. **Old saves**: arrays of eight load as nine, a player at place 8 keeps everything and sees Coral Lagoon as the next stop.
   Add a test for it. A finished collection of 48 must not lose anything already paid out.
7. The Map: a ninth stop above the Meteor Crater with its path, not clipped, scroll range right, prestige card still at the end.

## How to check
`npx tsc --noEmit`; `npx vitest run`. Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-lagoon`, serve it on port 4395 (`serve.cjs`),
and with `forcePlace(9)` take one contact sheet at 390 x 745 and one at 320 x 568: stage at rest, a break in Common, Rare, Epic,
Mythic, Golden, the Crystals row, the Map at the top. Judge it hard against places 1 to 8.

## Report
As the brief asks: files and sizes, sheets, tests, every literal 8 you changed, whether the row is switched on, what is left.
