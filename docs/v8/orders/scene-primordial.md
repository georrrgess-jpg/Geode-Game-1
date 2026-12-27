# scene-primordial: First light: the Primordial opening

Batch B4. Heavy render order. Builds on: vault-front, skins-1. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 6 and 8 for this job, then this.

**Goal.** Build the twelve seconds that the rarest find of the game deserves, substantially beyond everything before it.

**What the player feels:** something is wrong. Then: oh. Then they put the phone down and tell somebody.

## Why it must be different in kind
Rarity today steps up in volume and length only, and the best moment is a white flash. This one begins with **less**: the light goes out. It is the only scene with a place you travel through, the only one in which the interface takes part, and the only use of black.
Skins it opens: `firstgem`, `worldheart`, `dawnbreaker`. Odds 0.1 %, sure within 600 opens: most players see it once or twice. It may take 12 s; skip is there from 1.5 s and lands on the finished stage.

## Beats, seconds from the end of the roll
| s | What |
|---|---|
| 0.0 | the seam passed pearl white and goes **black**. Music stops (`vaultHush`). All light in the room runs into the keyhole: the vignette closes in 0.9 s |
| 0.9, 1.7 | a heartbeat, low, with a buzz of 30 ms. At each beat a fiery vein runs through the frame of the **screen**: header, key pill and the Skip button carry it too (DOM lines, opacity only) |
| 2.4 | the picture of the room cracks like obsidian into 9 large shards, each tilting with its own depth, drifting apart; warm light through the gaps. Camera goes forward through them, scale 1 to 1.6 in 1.2 s |
| 3.8 | the heart of the mountain: a cavern in three layers, a river of light far below, thousands of crystals. Camera glides down past pillars for 2 s: layers move 40, 90 and 220 px |
| 6.0 | in the middle a black gem as wide as the screen turns slowly, 24 baked frames |
| 6.6 | it opens facet by facet, 8 facets, 150 ms apart; each lights one part of the cavern in one of the eight hues |
| 7.8 | all eight hues run together into white gold in the outline of the skin. Everything stops for 700 ms. One long note |
| 8.5 | the outline takes on its real materials from foot to head in 0.9 s; embers circle it in a double helix |
| 9.4 | the shards fly back and set round it as a black and gold frame; the vault room is there again, its walls keep glowing veins |
| 10.6 | the name is burnt in letter by letter, 80 ms each; then "One of 3. 0.1% each open" |
| 12.0 | Use, Done |

## Pictures (six at a time, 700 KB together)
| File | Size | What |
|---|---|---|
| `primordial_cave` | 1024x1024 | far wall: black rock with crystal fields, river of light, painted glow; opaque, at most 170 KB |
| `primordial_pillars` | 1024x1024 | two near pillars and an arch of obsidian with gold veins, transparent |
| `primordial_gem` | 1024x1024 | 5x5 frames of 204 px, a black gem turning 45 degrees (it repeats by symmetry); drawn at 390 px it is soft: render frame 1 again at 640 px as `primordial_gem1` for the opening |
| `primordial_facets` | 1024x512 | eight facet lights, white, tinted by code at build |
| `primordial_vein` | 512x512 | one branching vein, white, used on frame, shards and walls |
The nine shards are not files: `_shards.ts` cuts the last frame of the room into nine fixed polygons **during the roll** (one 780 px canvas, the only one) and draws them clipped with a dark bevel and a gold edge.

## Rules
Light at most 35 % white, `s.light` caps itself. Two brightness changes a second at most, none red over the whole screen. 3 screens of paint a frame: when the cave stands, nothing is drawn beneath it. 150 particles. Lean phones: 60 embers, no pillars parallax beyond 90 px. Reduced motion: four stills cross-faded (black room with veins, cavern, gem open, skin in its frame).
Sound by name: `vaultHush` at 0, heartbeat inside `skinPrimordial`, which starts at 0.9 and is written to these times: silence, heartbeat, stone groan, a low cello alone, then the motif C F G A slow and whole with everything the game has. Loudest -11 LUFS.

## Afterwards
- The room's walls keep their veins until the page closes; the Vault dish on the bench shows a fiery vein for that day (`setPrimordialDay`, read in `uiEntry.ts`).
- In a ten this scene plays whole, always, and last.
- "See it again" on the skins page plays it with any owned Primordial.

## Look at, to judge
A strip every 400 ms next to the strip of today's Celestial. In grey, without words. Freeze any second: is it a picture? The change from 2.4 to 3.8 must feel like going **through** something: check scale and light on film, not on stills.
Time the build during the roll: under 12 ms of script a frame, decoded before 1.8 s, else the roll holds its last picture.

## If time runs short
Leave out the frame of shards at 9.4 (use the vault frame) and the interface veins. Never leave out silence, the journey into the cavern, the gem and the standstill.

## Files
- Yours: art/scene_primordial.py (new), src/assets/scene/primordial_*.webp, src/vault/scenes/primordial.ts, src/vault/scenes/_shards.ts (new), src/vault/uiEntry.ts (the vein, two lines)
- Not yours in this batch: goals: types.ts, engine.ts, rewards.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, kit, styles.css, icons.ts, celebrate.ts, geode.spec.ts; rocks: renderer.ts; sound-core: sound.ts, cues.ts.
- Beside you work: goals, skins-menu, sound-core, rocks, skins-2. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/scene-primordial S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-scene-primordial --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
