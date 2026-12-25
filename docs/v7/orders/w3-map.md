# Work order W3 `map`: a Map for twelve places that shows the journey

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; in `/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`, `# audit:art`: "The map is low resolution,
crowded and out of register"; `# audit:meta`: "This player's next goal reads '1% saved'" and "Going
back to an old place"; the idea "Travel moment when a new place opens". Then `src/ui/sheetMap.ts`,
`src/ui/map.css`, and the picture `/tmp/claude-0/s/834942362517/scratchpad/v7/tour/mid/02-map.png`.
Needs merged first: wave 2 `titan-screen` and `radiant-mole` (both added lines to the place card:
keep what they show) and wave 3 `world` for twelve rows (until it lands, build against
`TIERS.length`, never the number 8 or 12). Art from `map-art`: `map/strip-<tier>.webp` (1080 x 480,
one per stop, edges fading to #CFE3EA) and islands `map/9..12.webp`; without them use today's
backdrop and a drawn island silhouette (rule 8).

## Files you own
`src/ui/sheetMap.ts`, `src/ui/map.css`, a new `src/ui/travel.ts` and `travel.css`. Seam: `hud.ts`
where the Map opens and where a place unlock is celebrated (one call into `travel.ts`).

## What to build
1. **A road of twelve stops.** Each stop is its own ground strip with its island centred on it, so
   biome and island always match. The road winds between them; two or three islands are in view at
   once at 390 x 745. The pin sits on top of the current island and bobs (not with reduced motion).
   Locked places show their island in colour behind a soft haze with the price, never a black
   shape; the next place glows.
2. **A compact card** as a bottom sheet for the selected stop, at most 38% of the height: name,
   stars, pay per crack ("Pays 85% of your best place" when it is an old one), crystals found and
   Radiants found as two rows of six pips, the Titan block (portrait, rank pips, Fight or "Wakes in
   N cracks"), and one main button: "Dig here", "Digging here", or "Unlock 1.5M". No loose rock
   thumbnail; nothing cut by the card's edge.
3. **The next place always feels near.** The unlock bar fills on a square-root scale and shows
   percent saved; marks at 25, 50 and 75% each give a small prize once per place when passed (1 key,
   1 chest, 2x coins for 20 cracks; hand the lead the engine seam for paying and remembering them in
   `tips`). The header reads "Next stop 3 of 12".
4. **Arrival** (`travel.ts`): the first time a place is entered, the interface lifts away for about
   2.5 s: the Map zooms into the island, the stage's scenery slides in, the place name stamps, the
   first rock drops with dust, the interface returns. A tap skips it. It plays once per place
   (remembered through `markTip`). With reduced motion: a 0.4 s cross-fade and the name.
5. Scrolling 12 strips must stay smooth: strips are decoded as they near the view and dropped when
   far (at most four decoded), transform-only animation, no layout reads while scrolling.

## How to check
`npx tsc --noEmit`, `npx vitest run`. Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-map`; pictures of the Map at place 2
(this player), at place 8 and at place 12 with everything unlocked, the card for an old place and for
the next locked place, at the seven sizes; a strip of the arrival. No overlap, clipping or truncated
names ("Sandstone Canyon", "Glowcap Hollow") at 320 px.

## Report
Pictures; the seam lines; the decoded-picture count while scrolling; what is left.
