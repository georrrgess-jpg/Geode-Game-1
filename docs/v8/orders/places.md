# places: Nine rooms that are calm, deep and worth travelling to

Batch B7. Heavy render order. Builds on: stage, rocks. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4 and 5 for this job, then this.

**Goal.** Give every place a real backdrop with depth and one landmark, quiet behind the rock and alive at the edges.

**What the player feels:** they arrive and look around before they strike. After a thousand strikes it still does not get in the way.

## Measured today
- Backdrops share a grey-green blur behind the rock, a patch of fog that kills the scene (`1-back`, `9-back`). `view-0` to `view-5` are flat gradients.
- Rock and room share hue and value: 114 against 109 at place 8; violet on violet at 4 and 8; ember on ember at 6.
- Late, about 22 things stand in 390x294 px; since `stage` there are eight at rest: keep it so.

## Rules for every room
- **Values first.** Backdrop 25 to 45 % brightness, saturation at most 0.35 in the middle; bench 45 to 60; the rock 55 to 75. A real clearing behind the rock, radius 190, lit or deep, against the rock's own value: grey difference at the outline at least 45.
- **Hue:** room and rock never share one.
- **Detail** under 6 px only outside x 60 to 330; the landmark stands in the outer 90 px or above y 160, whole at 390 and at 430 wide; 320 may lose half of it.
- Baked blur of 3 px on the far layer. The bench's front edge stays the sharpest line.
- Fever, dim and travel must still work: read `bgPlace.ts` and `bgPaint.ts` before you render; keep the layer list (back, mid, floor or rim, props) and its sizes.

| n | Room colours | Landmark, edge life |
|---|---|---|
| 1 Riverbank | warm evening green, gold water light | mill wheel right (turns), reeds left; a dragonfly |
| 2 Basalt Cliffs | grey-blue sea, rust, pale sky | lighthouse far left (beam every 8 s); gulls |
| 3 Sandstone Canyon | rose shade, a bright gap of sky | arch and hanging bridge; dust in the light |
| 4 Amethyst Grotto | **moss and teal**, one violet seam high up | lantern chain into the depth; drips |
| 5 Frozen Cavern | **dark blue-green**, pale edges only outside | frozen waterfall left; slow snow |
| 6 Magma Rift | **dark slate**, ember only as a rim below | chain bridge over a far river of fire; sparks at the edge |
| 7 Royal Vault | **deep green and gold**, no purple | round door in the wall, banners; coins glint |
| 8 Meteor Crater | **deep blue-green night**, warm bench lamp | the meteor's furrow and a telescope; one shooting star a minute |
| 9 Coral Lagoon | teal water light, coral at the sides | sunken bell tower; fish pass behind |

## Files
Per place, the names the code reads today (`place/<n>-back` and its fellows; look at the list), pack or single file as they are; back 1024x1024 at the most or the present size if smaller, at most 170 KB; all layers of a place at most 320 KB. Life pictures 128 to 256 px. Only the current place is kept decoded.
24 to 32 samples at reduced size first; look at all nine in one sheet before any final.

## Code
Replace the drawn pools of `stage` by the baked clearing; keep `stageLight.dim`. At most eight slow motes; one landmark motion; one critter every 40 s, never crossing the rock's box. Paint at rest at most 4 screens a frame. Drop code paths that nothing draws any more.
`renderer.ts` is yours this batch for layer wiring only.

## Look at, to judge
1. Nine rooms with their rocks, blurred by 6 px and in grey: the rock leads nine times out of nine.
2. Nine rooms alone at 120 px: nine different places, with one light and one hand.
3. Print the measured grey difference at the rock's outline for each place (three quarters of the edge at 45 or more), for Common and Golden.

## If time runs short
What you leave goes to `world-b` in the last batch: list it in your report by file name.
Places 1, 8, 6, 4 (the worst and the first), then 2, 3, 5, 7, 9. An old room with a new clearing is better than a half new one.

## Files
- Yours: art/places_lib.py, art/places_a.py, art/places_b.py, art/lagoon.py, src/assets/place/, src/render/bg*.ts except bgChips.ts, src/render/background.ts, src/render/stageLight.ts, src/render/palettes.ts, tests/bgPlace.test.ts, tests/bgAlive.test.ts
- Yours in this batch, shared later: `src/render/renderer.ts`. Small edits, keep what others wrote.
- Not yours in this batch: rewards: types.ts, engine.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, kit, styles.css, celebrate.ts, geode.spec.ts; sound-voices: sound.ts, cues.ts.
- Beside you work: sound-voices, rewards, titan-3, titan-4. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/places S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-places --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
