# scenes-forge: Epic and Legendary openings

Batch B3. Heavy render order. Builds on: vault-front, hammers-a. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 6 and 8 for this job, then this.

**Goal.** Give Epic a living geode and Legendary a forge of molten gold: two scenes nobody could confuse.

**What the player feels:** Epic: something alive is in there and wants out. Legendary: they are making it for me, now.

## Measured today
Both are the same teal card shaken a little longer, on the same plinth in the same brick room; the part of their own lasts 1.1 and 1.5 s. The Legendary's first sight is a washed grey picture: a flash of 1.0 white, and a glow that pulses 4 times a second.

## Stage and limits
You get a `SceneStage` (canvas, size, `skin.draw`, `light` that caps itself at 0.35, `sound`, `buzz`) and return a player with `frame(t, dt)`, `finish()`, `dispose()`. Times below run from the end of the roll, when a rough geode of 200 px stands at (195, 330) with its seam lit in the rarity's colour. At most 6 pictures a scene, 600 KB a scene, 150 particles emitted by time, no canvas made after `build`, 3 screens of paint a frame. Contrast does the work, not white: darken first, then light from behind.
The skin ends at 210 px at (195, 330) on the plinth, face lit from the upper left. `finish()` jumps there at any moment.

## Epic, "Geode", 2.7 s
| s | What |
|---|---|
| 0.0 | room falls to 60 %; the geode lands harder: 5 px shake, dust |
| 0.5, 0.9, 1.2 | three blows **from inside**: each bulges the shell, a new crack is drawn in 120 ms and lit `#B05CF5`; camera 1.0, 1.05, 1.1 |
| 1.5 | still, silence 200 ms, the light goes out |
| 1.7 | the halves fall apart left and right with real thickness and roll 8 degrees |
| 1.75 | crystals grow out of both like a crown: 12 pieces, 40 ms apart, scale from the root |
| 2.1 | the skin rises from the hollow between them; the halves stay as its frame |
| 2.7 | name |
Screen edges: crystal clusters grow 40 px in from the four corners from 1.8 on and stay.
Art: `epic_halfL`, `epic_halfR` (512 px, open geodes with druse and banding, rough outside), `epic_cluster` (one sheet of 6 crystals of different heights, 512), `epic_corner` (384), `epic_glow` (256). Amethyst `#3B1066 #B05CF5 #EBCBFF`, stone warm grey, a brass tray underneath.

## Legendary, "Forge", 4.4 s
| s | What |
|---|---|
| 0.0 | lamps go out one after another, 0.3 s; the geode's seam burns gold and melts its shell |
| 0.4 | molten gold runs down the track, across the floor, and fills a hammer-shaped mould, lit from below, 1.4 s: a mask slides over the finished gold picture |
| 1.8, 2.3, 2.8 | three blows of a great hammer from above: camera drops 6, 9, 14 px and settles in 240 ms, 30 sparks a blow with gravity and bounce; the metal goes from white-hot to orange to the skin's own colours (three layers cross-faded) |
| 3.0 | steam: two soft pictures rise |
| 3.3 | the steam parts, the skin turns once in 0.7 s, coins rain **behind** it |
| 4.0 | the name is stamped into a gold plate, one blow |
Heat glow from the lower edge the whole time, 25 %; Use gets a gold rim.
Art: `legendary_room` (768x1366, a stone forge, great arch, glowing hearth, chains, dark middle, at most 150 KB), `legendary_mould` (sand mould with a hammer hollow, 640), `legendary_pour` (molten gold, 640, its own picture to be masked), `legendary_ram` (the great hammer, 512, walnut and black iron), `legendary_steam` (512). The poured shape is a plain hammer; the skin's own silhouette takes over at the second blow.
Colours `#8A3A06 #FFB62E #FFF0B4`.

## Both
- Copies: 1.6 s short form: the new one melts into the one on the plinth, the star bar fills, "Copy 3, +80 dust". Put `short: true` handling in the module.
- Reduced motion: three still moments, cross-faded 300 ms.
- Sound by name at the beats: `skinEpic` at 0.0, `skinLegendary` at 0.4; the cues will be remade by `sound-rare` to these times: keep them.

## Look at, to judge
Film strips every 150 ms of Common, Rare, Epic, Legendary under each other. In grey: four stories. Freeze Legendary at 1.2, 2.3 and 3.6 s: each must be a picture you would hang up.

## If time runs short
Leave out corner crystals and the coins. Never leave out the halves with thickness, the pour and the three blows.

## Files
- Yours: art/scene_epic.py, art/scene_legendary.py (new), src/assets/scene/epic_*.webp, src/assets/scene/legendary_*.webp, src/vault/scenes/epic.ts, src/vault/scenes/legendary.ts
- Not yours in this batch: buddy-home: types.ts, engine.ts, balance.ts, debugHook.ts, rewards.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, celebrate.ts; break-rare: renderer.ts; skills: kit, styles.css, geode.spec.ts; icons-a: icons.ts.
- Beside you work: skills, buddy-home, break-rare, buddies-b, icons-a. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/scenes-forge S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-scenes-forge --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
