# world-b: Islands, two new benches, and what the rooms still lack

Batch B10. Heavy render order. Builds on: places, rocks, journey-lands. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4 and 5 for this job, then this.

**Goal.** Render the nine islands and the benches 7 and 8 in the light of version 8, and finish what `rocks` and `places` had to leave.

**What the player feels:** the mountain in the Journey is as beautiful as the road that climbs it, and at level 47 a new bench is really there.

## Measured today
- `map/1` and `map/8` are cut at their edge; the islands still carry the violet light of version 7 and stand beside lands in the new one.
- Levels 47 and 57 promise benches that do not exist: `wire` pays gems there until this order lands, and hands the bench over by itself on the first load that has it.
- `rocks` and `places` were each too much for one hour. Their reports list what kept its old picture.

## First five minutes
Read the reports of `rocks`, `places` and `journey-lands`, and look at the tour. Write the list of old pictures that remain. If more than ten rocks or two rooms are left, they come **before** the islands: the player sees them every minute.

## Islands (`map/1` to `map/9`)
Same names, frame and size as today. Light and angle of `art/lands.py`. Whole, with margins; one landmark each that reads at 150 px and matches its room:
| n | Island | Landmark |
|---|---|---|
| 1 | Riverbank | mill wheel |
| 2 | Basalt Cliffs | lighthouse on hexagon steps |
| 3 | Sandstone Canyon | the arch with a hanging bridge |
| 4 | Amethyst Grotto | a split hill with violet inside (the one purple island) |
| 5 | Frozen Cavern | frozen waterfall |
| 6 | Magma Rift | a chain bridge over a river of fire, black and orange |
| 7 | Royal Vault | the round door, green and gold |
| 8 | Meteor Crater | crater and telescope, midnight blue |
| 9 | Coral Lagoon | sunken bell tower |
At the front right of each an empty stone plate 40 px wide for the Titan's medal; `journey` draws the medal at that place, so keep it at the same spot (x 74 %, y 80 % of the picture) on all nine.
At most 40 KB each. In grey at 60 px: nine shapes.

## Benches 7 and 8
`art/workshops.py`, eras index 6 and 7, the same set of names as `bench-5` and its props (read the list in `src/render/bgBench.ts` before you model): `workshop/bench-6...`, `workshop/bench-7...`.
- **Coral workbench** (level 47): driftwood top with a brass rim, coral and sea glass inlaid in the front edge, a shell as a lamp shade.
- **Pearl hall** (level 57): dark walnut, mother of pearl in a star pattern, white gold edge, one warm lamp.
Lit front edge, bench value 45 to 60, quiet under the rock: no detail under 6 px between x 60 and 330. Add both to `ERAS` in `src/data/catalog.ts` and to `ERA_PALETTES` (`src/render/palettes.ts`); level conditions are the ones `wire` wrote.
Test with a save past level 60 that already took the gems: the bench appears once, the gems stay.

## Leftovers of rooms and life
From the list, in this order: whole rocks, finds, room clearings, landmark motion, life pictures of the lands (`land/<n>_life1`, `_life2`). Rules, names and budgets stand in `docs/v8/orders/rocks.md`, `places.md` and `journey-lands.md`: they hold here.

## Look at, to judge
The Journey's Places tab from the foot to the peak in one tall sheet: one mountain, one light? Both benches with a rock, hammer and buddy at places 1, 6 and 9. Island, land and room of each place side by side: the same country three times.

## If time runs short
Leftover rocks and rooms, islands 1, 8, 6, 4, bench 7, bench 8, islands 2, 3, 5, 7, 9, life. An old island in the old light is better than half a new one.

## Files
- Yours: art/map_islands.py, art/workshops.py, art/places_lib.py, places_a.py, places_b.py, art/lagoon.py, art/geodes.py, art/geodes_lib.py, art/lands.py
- Yours: src/assets/map/, src/assets/workshop/bench-6*.webp, bench-7*.webp, src/assets/place/, src/assets/geode/, src/assets/land/ (life only), src/render/bg*.ts except bgChips.ts, src/render/palettes.ts, src/data/catalog.ts (ERAS), tests/bgPlace.test.ts
- Not yours in this batch: sweep-fit: src/ui/, all css, tests/e2e; sweep-smooth: the rest of src/render/, src/game/, src/save/, src/main.ts, tests/*.test.ts apart from bgPlace; sweep-look: all other art and pictures.
- Beside you work: sweep-fit, sweep-look, sweep-smooth. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: the list of leftovers. Open `art/lands.py` and `art/map_islands.py` side by side and bring their light together.
2. To minute 15: all blocked out in grey, one sheet in black at the size shown. Fix shapes now.
3. To minute 50: finals in the background in the order above, while you write palettes and the two eras.
4. Last 10 minutes: in the game, old beside new, sizes, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/world-b S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-world-b --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
