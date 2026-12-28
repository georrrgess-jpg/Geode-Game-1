# intro-title: A new film and a living title

Batch B1. Heavy render order. Builds on: smooth, kit. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 5 for this job, then this.

**Goal.** Rebuild the opening so that it is smooth, starts with a blow and ends in the player's own workshop.

**What the player feels:** nine seconds that make them want to break things, without one hitch; and a title that is their own workshop, alive.

## Measured today
| Moment | Screens of paint a frame | Worst task |
|---|---|---|
| Film | 12.0, up to 21.2 | 204 ms |
| The three blows | **18.1, up to 20** | 188 |
| Title standing still | 13.7 | 94 |

- The whole canvas is filled, then covered by sky, then by wall; glows of up to a whole screen come to 2 to 3.6 screens; the hammer is drawn six more times. Canvas density 2.
- 24 canvases are made in **one** frame at 2.76 s, 7 at 4.76, 8 at the third blow: the hitches at the two best moments. Cause: lazy `blurred()`, `lightSprite()`, ray sprites.
- The first 2.4 s are one still mountain. On blows 1 and 2 the flash covers the stone, so nobody sees the crack grow. "Tap!" sits on the stone. The skip words are 11.5 px at 55 %.
- Returning title: a grey blur behind the logo and five pills in five shapes. "Sound on" is a button that turns sound off.

## What stands now (B0)
- The bench is prepared behind the title in small steps, and `src/main.ts` hands over when it is ready, at most 220 ms after Play. It reads the classes of the `.intro` element: `is-menu` or `is-gate` (stands still, the bench may be prepared) and `is-smashing`, `is-through`, `is-leaving`. **Keep these five names and what they mean.** `main.ts` belongs to `wire`.
- **Your leftover:** the worst main task from Play to 4 s later is 44 to 68 ms (aim 30). Most of it is the painting of the title's own frames. Measure it again and put a limit into `intro.spec.ts` that your build passes.
- **Your leftover:** the title holds 141 MB of decoded pictures with the late save (limit 120). Use `keep(group)` and `release(group, seconds)` of `sprites.ts`, film and title apart; `debug.weight` shows megabytes.
- **Before the first new skin ships:** `home.ts` line 172 and `intro.ts` line 601 read `skins/<id>`, which new skins do not have. Read `skins/stills_<id>` first (pack `skins-stills`), then `skins/<id>`, then the hammer.
- Play already cross-fades with at most 0.35 white. Your part is the dive and the halves that part like curtains.
- `hammer()` in `art/intro.py` calls an old form of `hammers.brass()`. For the mallet use `turntable.shoot(turntable.stage(hammers.wood), 8, (440, 440), 44)`, then the keyline and save lines. The light of `rig.reset()` is warm now.

## Paint rules (test: at most 4 screens in any frame, zero canvases after the first tap)
1. Bake each scene into two opaque or trimmed pictures: A (all that is far) and B (the bench strip). Frame = A once, B once, then rock, smith, hammer, sparks. No fill under a picture that covers it. Blurred layers ship as finished webp files.
2. Every light, ray and burst sprite is made while the gate waits, one a frame, each picture through `decode()`.
3. Life on top: 10 stars, 12 motes, one flicker glow of at most 0.3 screen, 3 hammer ghosts at half resolution.
4. Density 1.5 until the last blow, 2 when the title stands. Own watcher: 10 frames in a row over 24 ms go to 1.25 and drop near dust, rays and ghosts; judge it in the first scene.
5. Sizes from a `ResizeObserver`. Restart rings with the Web Animations API, not `offsetWidth`.

## The film, 9 s, full bleed, no bars
- 0.0 to 1.2: a pick strikes dark rock in extreme close-up; a turquoise vein lights and runs up the mountain as the camera pulls out.
- 1.2 to 3.0: the great geode breaks loose, rolls and bounces down through the pines, camera following.
- 3.0 to 4.2: it crashes onto the workshop bench; lamps swing, dust, the smith peeks out from behind it.
- 4.2: hold. "Tap to strike" at 74 % of the height, never on the stone; a hand shows it after 1.5 s.
- Blow 1: 40 ms still, a hairline crack drawn in 180 ms, two chips; light at most 0.35 of the stone wide. Blow 2: cracks reach the edge, teal and gold leak out, the stone jumps 10 px, things on the bench rattle. Blow 3: 140 ms still, room to 35 %, camera in by 8 %, then the halves slam open and the crystal rises; at most 35 % white.
- 0.9 s later the crystal's shards fly together and become the logo.
- A real 44 px "Skip" from 1 s, top right. A tap elsewhere only throws sparks where the finger is.
- Hand-over: the smith holds out the wooden mallet, it flies to its place on the bench, the plain rock rolls in: "Your turn. Start with this one." The great geode's crystal stays on the shelf: the last goal of the game.

## The title (new and returning)
One deep picture of the workshop in three layers with 6, 10 and 14 px of touch parallax: behind, a large open window onto the **current place** (use `place/` art, softened), clouds and birds; in the middle a shelf with the player's five best crystals and gaps; in front their hammer in its worn skin leaning on their current rock, their lead buddy beside it (`view.lead` from `wire`; until its new art lands, the old picture by `view.buddyForm`), warm light from the upper left. New player: the smith, the mallet, the great geode.
Logo 86 % wide in the top 24 %. One Play button 300x76 at 78 % of the height, one line of progress in it: "Basalt Cliffs, 42% to Sandstone Canyon" (`view.nextPlace` from `wire`; leave the line out while it is missing). Sound and music: two 44 px round icon buttons at the top. At most one badge: a real chest on the bench. Every object answers a tap.
Play: the camera dives into the rock and the bench is there, within 0.5 s, using `renderer.prepare` (from `smooth`).
Check: a film strip of Play every 60 ms. No frame is one flat colour, no white over the screen is stronger than 0.35, and the bench shows through as soon as the stone gives.

## Art
Renders in `art/title.py` with the new light of `rig.py`: room back 1080x1920 at most 160 KB, bench strip, shelf, light shaft; reuse the smith and the cabin. The film's stone and the bench's rock must look like the same world. Total for the group at most 1.6 MB.
Names: `intro/film_<part>` and `intro/title_<part>`, two packs. Only the first frame of the gate (`intro/gate`, at most 200 KB) may sit inside `index.html`: add `|^intro\/gate$` to `INLINE` in `vite.art.ts`, or it lands in the pack `intro`. The packs load while the gate waits for its tap, and the film starts when they are there or shows the gate's still for at most 3 s and goes to the title.

## Look at, to judge
Film strip every 200 ms; it must tell the story without words. Then the same strip as grey thumbnails. The title at 320x568 and 844x390: logo, Play and hammer whole.

## If time runs short
Paint rules and the three blows first, title second, the rolling geode last (cut from the mountain to the crash).

## Files
- Yours: src/intro/ (all files), art/intro.py, art/title.py (new), src/assets/intro/, tests/e2e/intro.spec.ts (new), vite.art.ts (the `INLINE` line only)
- Not yours in this batch: wire: types.ts, engine.ts, balance.ts, debugHook.ts, storage.ts, cloud.ts, rewards.ts, main.ts, objective.ts, celebrate.ts, drawers.ts, sound.ts; stage: hud.ts, chrome.css, layout.ts, styles.css, kit, icons.ts, geode.spec.ts; break: renderer.ts.
- Beside you work: wire, stage, break, titan-fight, furnace-art. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/intro-title S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-intro-title --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
