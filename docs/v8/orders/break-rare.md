# break-rare: The break, second part: the great finds

Batch B3. Light on the machine. Builds on: break, stage. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 7 for this job, then this.

**Goal.** Give Mythic, Radiant, Golden, Twin and Mega their own ceremony, make Gold Fever end well, and turn the re-cut into a small thrill.

**What the player feels:** they know what they have before a word appears, and the rare ones make them stop breathing.

## Measured today
- Common, Rare, Epic, Golden and Mythic share one structure; only hue and count change. Mythic is a settled object at +1,000 ms and the sell panel stands at +2,500. Its burst is a cream blob 180 px wide.
- Radiant is a white bloom on a gold room, close to Golden: the two rarest look alike. Twin stands in one violet haze. A Common inside a Mega has a bigger fan than an Epic.
- Re-cut: a miss shows CHIPPED, -90M and then +90M within 900 ms and reads as zero. The crystal is 80 px in a 180 px dial while three upgrade cards stay lit. STOP! stays orange after the cut.
- Gold Fever fills the screen 7.5 to 10 times; five copies of one nugget; no ending.

## Beats, ms from impact (add columns to `BEATS`)
- **Mythic.** 110 still. Room falls to 30 % in 250. Three heartbeats 160 apart, a deeper glow in the cracks at each, the rock lifts 28 px and small stones float up. 800 burst: one 60 ms frame with only the outline of rock and hammer, then a column of light to the top, 120 px wide, soft edges. Shell alone 300. The crystal comes to the lens at 1.6 r, turns once in 900 ms, nine points grow in the order of its colours, a ring of stars stays and turns slowly. The word is stamped letter by letter in the news band, 60 apart, 38 px. Coins 1,700, choice 2,600.
- **Radiant.** No blast. 110 still; the shell turns to glass over 500 ms, the crystal's shadow is seen inside; sound off at 760; 940 the seam opens like a flower and light pours out as a ribbon that lies down on the bench. Crystal 1.7 r; a prism throws six soft moving colour bands over room and board (one 256 px picture, three copies); gold dust falls for 2 s. The word is written by a point of light. Coins 2,000, next rock 3,300.
- **Golden.** It melts: gold runs off the crystal in 350 ms and pools on the bench; coins ring out of the pool, one after another. No spikes, no rays.
- **Twin.** One split: the left stone rises at 0, the right at 260, a spark jumps between them; each 1.0 r, 20 px apart, on plain dark.
- **Mega.** Last strike: 180 still, the zigzag flares from end to end (keep it: the best tension in the game), two big halves fall outward whole and inside the stage, a hill of coins slides to the wallet. The crystal inside then plays its own rarity's beats from the burst on, without a fan for a Common.
- Epic and better rocks that need more hits: the crack grows over the painted face with every strike, in the crystal's colour.

`showTime` in the engine is not yours to change; where a ceremony is longer than the engine's time, start the sell panel on its beat and let the needle wait only as long as today. If a Mythic needs more, propose it with a pacing run.

## Re-cut
- Room at 45 %, board at 40 %, buddies step out (150 ms). Dial radius 118 at the rock's place, crystal 118 px in it. The needle leaves a tail of 40 degrees. The green arc breathes at 1 Hz. One line: "Hit the green: 450M". Button "Cut".
- Win, 900 ms: 70 still; a white cut line crosses the stone at the needle's angle; 160 three slivers fall and a new facet stays; 260 the stone turns half round and grows 14 %; 420 the value rolls 180M to 450M; 620 a badge 1/3 is stamped on the rim. The second cut adds a second light colour, the third a sweep through all hues and a Mythic room for 1.4 s.
- Miss, 650 ms, gentle: a dull tick, a corner falls and turns to coins, one line under the stone "Kept 90M". No red, no minus, no big word. The button goes grey at once.
- The offer: a panel of two buttons, "Sell 180M" and "Cut for 450M", with "A miss pays 90M" in 13 px. The first ever cut is free of loss (`recutStage.free`, a rule from `rules`): the line then reads "First cut: nothing to lose".

## Gold Fever
The gold room is baked once (`smooth` did this). Five nuggets with different shapes (flip and turn two pictures if there is no more art), hit ones dent and squash 12 %. Counter rolls. End, 800 ms: all nuggets burst from left to right 60 apart, the total rolls to its end, one great wave of coins to the wallet, then the bench fades in.

## Contracts
`BEATS` and `registerFind` from `break`; `stageLight.dim(level, ms)` from `stage`; every new picture through `rehearse()`. Sound events are fired by name as today: `radiantHush` at 600, the find's cue at the burst.

## Look at, to judge
Strips of the five finds, 12 frames each, as grey thumbnails without words: five different stories. Six screens of paint at most in any frame; zero canvases.

## If time runs short
Mythic, Radiant, re-cut, Golden, Mega, Twin, Fever's end.

## Files
- Yours: src/render/fxRarity.ts, src/render/fxRadiant.ts, src/render/fxGold.ts, src/render/fxMega.ts, src/render/fxFrenzy.ts, src/render/fxRecut.ts, src/render/fxReveal.ts, src/render/fxShowcase.ts, src/render/fxAura.ts, src/render/crystalRadiant.ts
- Yours: src/ui/recutPanel.ts, src/ui/recut.css (the offer), src/render/vfx.ts, src/render/geodeRarity.ts, src/render/rehearsal.ts, tests/e2e/break-cost.spec.ts
- Yours in this batch, shared later: `src/render/renderer.ts`. Small edits, keep what others wrote.
- Not yours in this batch: buddy-home: dock.ts, types.ts, engine.ts, balance.ts, debugHook.ts, rewards.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, celebrate.ts; skills: kit, styles.css, geode.spec.ts; icons-a: icons.ts.
- Beside you work: skills, buddy-home, scenes-forge, buddies-b, icons-a. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-break-rare --emptyOutDir
E2E_PORT=4350 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
