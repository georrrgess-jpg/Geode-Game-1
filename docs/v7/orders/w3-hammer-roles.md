# Work order W3 `hammer-roles`: three hammer systems, three visible jobs

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; in `/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`, `# audit:meta`: "Three systems fight over one
hammer" and "The best hammers are free by minute 6"; `# audit:vault`: "Hammer Shop and vault
contradict each other". Then `src/game/balance.ts` round line 362 (`hammerVisual`) and line 370
(`HAMMER_COINS`), `src/render/hammerRenderer.ts`, `hammerDesigns.ts`, `src/vault/skinArt.ts`
(`drawStageHammer`, `drawSkinImpact`), `src/ui/text.ts:87`, `src/ui/sheetUpgrade.ts`,
`src/ui/sheetRoad.ts` `tiles()`.
Needs merged first: wave 2 `fever-streak` (it adds streak flames in `hammerRenderer.ts`), wave 2
`vault-show` (stars change trail and impact size; the shop's two slots) and wave 2 `break-show`.

## Goal
Power promises a new-looking hammer at levels 10, 20, 30, 40; the moment a special hammer is
equipped that look is gone, and the moment a skin is worn the special hammer vanishes too. Two of
three systems feel fake. Give each its own job that is always visible:
**the skin is the shape; the special hammer is an element; Power is force.**

## Files you own
`src/render/hammerRenderer.ts`, `hammerDesigns.ts`, a new `src/render/hammerElement.ts` and
`hammerForce.ts`; `src/ui/sheetUpgrade.ts`, `src/ui/text.ts` (hammer lines only).
Seams: `balance.ts` `hammerVisual` and the names in `HAMMER_LOOK_LEVELS`; `src/vault/skinArt.ts`
`drawStageHammer` (one call to draw the element and force over a skin); `src/ui/sheetRoad.ts`
`tiles()` (an owned hammer on the road shows "Owned" and its gem value, not the hammer again);
`src/ui/dock.ts` (the CRACK button shows the worn look's picture).

## What to build
1. **Element.** Each of the nine special hammers is an element drawn over ANY shape, plain or skin:
   a coloured charm on the haft, a tint and particles on the swing trail, and its own impact accent:
   magnet blue arcs, guard green shield flash, fever gold embers, prism rainbow shards, lucky clover
   sparks, cosmic star dust, drill orange spiral, ember red coals, starfall falling stars. Pre-baked
   sprites, at most 8 drawn a frame, pooled.
2. **Force.** Every 10 Power levels, on any shape and with no end at 40: one more glowing band on
   the haft, a bigger crack flash, more shards, a slightly longer hit-stop and a deeper hit (tell the
   lead the pitch step for the sound). The Power card promises what is seen: "Lv 20: Heavier hit",
   and at each 10th level a 1 s demonstration strike plays on the card.
3. **Shape.** With no skin worn the level looks (wood, iron, brass, gold, plasma) remain the shape,
   as today. With a skin worn the skin is the shape and both others still show.
4. **Words agree everywhere.** The Power sheet's big picture is the hammer as it looks on the stage
   now. The Hammer Shop card (two slots, built in wave 2) and the CRACK button show the same.
5. Do NOT change what any hammer pays or does in this order (the perk redesign is the order `w3-hammer-perks`, which
   merges after you and draws its charge pips through one call in your `hammerElement.ts`); only what is seen and said.

## How to check
`npx tsc --noEmit`, `npx vitest run`. Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-hammer`; a sheet of 4 shapes (plain
brass, `toadstool`, `phoenix`, `dragonkiln`) x 3 elements (none, magnet, ember) x 2 forces (Power 5,
Power 35) at rest and at impact, at 390 x 745: in every cell all three can be named. Idle frame
cost and the break counters (no canvas created from impact to +1.6 s) unchanged.

## Report
The sheet; counters; seam lines; what is left.
