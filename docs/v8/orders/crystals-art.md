# crystals-art: the 54 crystals in the style of the workshop

Round 1, findings A7 and A8 (`docs/v8/notes/round1.md`). Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2 and 13, then this.

**Goal.** The crystals are what the player finds most often, and the oldest looking pictures left. Afterwards each is a jewel one wants to own, clearly itself in colour and in grey, and at home beside the best icons and skins.

## Part 1: the finish step (all 54 and the 18 hero pictures)
- No violet aura; no neon rim round any crystal. If any glow stays, it is the gem's own hue, at a third of today's strength, and never reads as a bad cut-out on wood, on cream or on dark. Violet furniture and violet shadows only in Amethyst Grotto. The cabinet and the stage draw their own light.
- At most one star baked into a picture, none on a Common; not at the same place each time. The game twinkles in code on the points in `src/render/crystalMeta.ts`: keep writing them, right for each new picture.
- Outline: warm ink of the style guide, one width at the size shown. Light, key to fill and colour of the present rig (as the newest icons and skins). Shadows of pale stones cool but not violet.
- Facets: large clear planes with a readable light side and dark side, depth inside the stone, few loud patches of foreign colour (today's pink, yellow and white confetti makes them noisy at 60 px).
- Bases: today a grey lump of noise, a blue ring, a walnut plinth, a gold crown stand. Keep the ladder by rarity, make the lower two less muddy, each in the rock of its place, never brighter than the gem.

## Part 2: new shapes (same id, name, colour idea, rarity)
| id | Shape |
|---|---|
| gilt-calcite | stacked slabs with gold edges, stepped like a small stair |
| honey-calcite | a hanging drop of honey over a comb-shaped stone |
| desert-rose | a true desert rose: flat petals crossing round a centre, sandy and warm |
| diamond-needle | one tall fine needle with two short ones, brilliant, almost white |
| pulsar-crystal | a ring of spikes round a glowing core |

## Part 3: whatever still looks weakest
Put all 54 on one sheet beside six of the best new icons, and in grey. First look at: golden-citrine, magma-garnet, lilac-cluster (one cluster in three tints), emerald-spire, solar-crown and dusk-sovereign (one crown in two tints), pebble-agate and tiger-eye (brown nuggets), charred-glass, dust-fragment, sea-glass. No two of the same place and no two of the same hue may share a shape. A higher rarity must look clearly richer; the Mythics' gem must fill the stand, not sit small in it.

## Rules
- Same file names, frames (256 and 560 px) and stand line, so nothing in the code moves. `src/assets` must not grow (measure `src/assets/crystal` before and after). Nothing cut: spikes, wings and stars keep a clear edge of 2 px.
- Radiant and Golden variants are made in code from these pictures: look at them too, they must still fit.
- The nine places have 54 crystals; if some are drawn by another script (`art/lagoon.py`), bring them to the same finish.
- Run `python art/sprite_bounds.py` with the Blender Python at the end and keep only changes that come from crystals.

## Order of work
1. Preview sheets at low cost, judge, repeat. First state: parts 1 and 2 rendered as finals for all 54 and the heroes, game playable, by 05:35 UTC. Then part 3.
2. Rendering all takes a while: two processes of 2 threads, each with half of the list, in the background with a log.

## Look at, to judge
In the running game at 390x745, dpr 3: the Crystals page (each shelf), the card of one crystal, the find on the bench for a Common, a Rare, an Epic and a Mythic, one Radiant; the smallest use of a crystal picture (journey, goals or tasks). Before and after sheet at 60, 86 and 256 px on wood, in colour and in grey.

## Files
- Yours: `art/crystals.py`, `src/assets/crystal/*.webp` and `hero/` (not `cabinet_*`), `src/render/crystalMeta.ts`, the crystal lines of `src/render/spriteBounds.ts`, the crystal part of `art/lagoon*.py`, `docs/v8/notes/crystals-art.md`.
- Everything else belongs to others. Need a line there: write it in the report.

## Checks
`npx tsc --noEmit`, `npx vitest run` (split into parts side by side), a build into your own folder.
