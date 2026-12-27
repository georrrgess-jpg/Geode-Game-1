# journey-lands: The lands of the Journey and its prizes

Batch B5. Heavy render order. Builds on: hammers-a, icons-a. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4 and 5 for this job, then this.

**Goal.** Render the nine lands the road climbs through, and the pictures standing on its stops.

**What the player feels:** they scroll up only to see what is there.

## Measured today
- One 720x1600 picture is stretched to 300 % behind the road: a blur at three times density. Five different prizes stand on one plinth in three tints; free Power levels and the highest Power use the same hammer; future stops are grey with padlocks: the road ahead is the dullest part.
- `map/1` and `map/8` are cut at their edge. Cloud puffs end in a straight line. Road and Map use different countries for the same level.

## Lands (`land/<n>_ground.webp`, n = 1 to 9)
780x1100 px, at most 70 KB each, straight down at 55 degrees like the islands, made with the island scripts so that both match. Rules:
- The path runs through the middle: x 230 to 550 is plain ground, 12 % darker, no detail under 10 px. Props only within 200 px of the left and right edge.
- Top and bottom 100 px fade into plain ground so that tiles meet; the game lays 72 px of mist over the seam. Land 9 is used three times (beach, reef, deep): the code tints it, so keep its values middle.
- One light from the upper left. Saturation as on the islands, nothing brighter than the prizes.

| n | Land | Edge props |
|---|---|---|
| 1 | Riverbank | reeds, a mill wheel, stepping stones, willow |
| 2 | Basalt Cliffs | hexagon steps, gulls' nests, rope rail |
| 3 | Sandstone Canyon | arches, dry bushes, a ladder, painted jars |
| 4 | Amethyst Grotto | crystal clumps, lantern poles, a mine cart |
| 5 | Frozen Cavern | ice shelves, a sledge, blue fir trees |
| 6 | Magma Rift | black crust, glowing cracks, iron chains |
| 7 | Royal Vault | paved gold-inlaid marble, banners, chests (green and gold) |
| 8 | Meteor Crater | glassy furrows, telescopes, small meteorites (midnight blue) |
| 9 | Coral Lagoon | coral, shells, a sunken boat |
Two bits of life per land as separate pictures (`land/<n>_life1`, `_life2`, 160 px): boat, gull, tumbleweed, bat, snowflake, ember, flag, star, fish.
**Gates:** `land/gate.webp`, 780x220: a rope bridge between two posts with an empty carved sign.
**Peak:** `land/peak.webp`, 780x700: the summit with the Great Geode, half open, light inside.

## Prizes on the road (`land/road_<kind>.webp`, 280 px, at most 14 KB)
Same meshes as `icons_lib` where they exist, but as objects standing on the ground with a contact shadow, three-quarter view:
coins (a small heap), coins2 (an open sack), gems (three brilliants), double (two coins on a spring), power (anvil and arrow), fortune (a clover in a glass dome), buddy (a cog pouch), chest, chests (a pile of three), key, skillrow (a hexagon case with three gems), point (one teal gem), hammer (veiled hammer on a cushion: the real one is drawn by the game when known), skin (a hammer case with a ribbon), egg (a geode egg in a nest), bench (a small workbench), title (a laurel wreath on a cushion), fever (a gold bell), boost (a lamp with a burning wick).
And the bases: stone 64, brass tile 68, crate 72, hexagon 72, pedestal 96, crown pedestal 110 (`land/base_<kind>`), all empty on top, seen at the same angle.

## Not in this order
New islands (`map/1..9`) and the benches 7 and 8 are the order `world-b` of the last batch: 45 pictures in one hour are enough. Read `art/map_islands.py` for the angle and the light, so that both will match.

## Contract with `journey` (same batch)
Names as above, exactly. It draws flat colours until your files exist; put lands 1 to 3 and the bases in first.

## Look at, to judge
A mock of the whole road (6,976 px) from your files, scaled to one sheet: is it a journey? At 390 wide three stops in each land: the prizes lead, not the ground. Nineteen prizes at 48 px in grey: nineteen things.

## If time runs short
Lands, bases, prizes, gate, peak. Life comes last and may be left to `world-b`.

## Files
- Yours: art/lands.py, art/road_icons.py (new), src/assets/land/ (new)
- Not yours in this batch: journey: types.ts, engine.ts, rewards.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, kit, styles.css, icons.ts, geode.spec.ts; vault-ten: renderer.ts; upgrades: balance.ts, celebrate.ts.
- Beside you work: journey, upgrades, vault-ten, titan-1, titan-2. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/journey-lands S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-journey-lands --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
