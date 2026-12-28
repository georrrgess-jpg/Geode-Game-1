# furnace-art: The Titan pipeline and the Rift Furnace

Batch B1. Heavy render order. Builds on: registry, hammers-a. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 9 for this job, then this.

**Goal.** Build the pipeline that renders a Titan in living parts, and deliver the Rift Furnace as the model the other seven artists will follow.

**What the player feels:** a hot-headed furnace the size of a house, winding up far too long, and you can see it coming.

## Measured today
- One 768 px picture per Titan; in a fight only its scale moves, by 0.4 %. The raised fist is raised all fight. The same `> <` face for all eight when hurt.
- Damage makes it uglier: hue lightning over everything, six round holes pasted on the outline; in frames 6 to 9 the figure cannot be read. Jewel mounts sit on nose, brows and cheeks.
- Keep the character: colours, props, silhouette. Rebuild from the scene in `titans_a.py` or `titans_b.py` (`BUILD[6]`).

## What stands now (B0)
- The types are in `src/titan/bodyTypes.ts`, as printed in section 9. `src/titan/bodies.ts` finds `bodies/<id>.ts` (a `TitanBody` as default export) by itself; files ending in `.meta.ts` or starting with `_` are skipped. Yours: `id: 'magma'`, `tier: 6`, `sheet: 'titan/magma_rig'`.
- `tests/registry.test.ts` checks each body: a parent stands before its children in `parts`, `poses` and `cores` name only entries of `parts`, 6 to 8 cores, all arena files exist. So `handL`, `handR`, `blow`, `eyes`, `mouth` must be entries of `parts`.
- `rig.reset()` has the warm version 8 light, and `T.begin()` in `titans_lib.py` uses it, with a teal bounce from below: make that bounce warm for this arena. Use `rig.INK` for the keyline, not `LINE` of `titans_lib.py`.
- A body module names its pictures and imports none: Node reads it too. All `titan/magma_*` files travel as one pack, `titan-magma`.

## The pipeline (`titans_rig.py`)
1. `part(name)`: a context that tags every object made inside it. After the build, one render per part with the same camera and lamps and all other parts `hide_render`, so no neighbour's shadow is baked in.
2. Every limb runs about 12 % on under its joint with a round stone cap, so a 40 degree turn shows no gap. Each part gets its own keyline from `_finish`.
3. Pack all parts into one sheet `titan/<id>_rig.webp`, 2048x2048, at most 400 KB; only one is ever held in memory. Write `<id>.meta.ts`: box in the sheet, joint, parent, draw order, with the part names of section 9 of the design. Before anything else check that the types hold the Furnace. If something is missing, say so in the first minutes: `titan-fight` codes against them now, and seven artists follow.
4. `pose_sheet.py` mode: draw the eleven poses in Python from the meta file, so a pose can be judged without the game.

| Part | Cells | Pixels |
|---|---|---|
| inner body under the armour: dark rock and crystal of the place, no arms, no face | 1 | 720x720 |
| armour plates, separate stone meshes with thickness; a cracked twin of each | 6 + 6 | 200 to 260 |
| head without eyes and mouth; crown or hat apart | 2 | 380x300, 300x180 |
| eyes: open, half, angry, hurt, dizzy, shut; pupils apart | 6 + 1 | 260x110, 48 |
| mouth: shut, talk, roar, o | 4 | 180x120 |
| upper arm, forearm, hand open, fist, left and right | 8 | 180 to 260 |
| blow hand: the fist straight at the camera, rendered large | 1 | 560x560 |
| core: whole, cracked, open | 3 | 200x200 |
| loose bits | 3 to 5 | 120 to 300 |
Cracked plates have dark lines with light only inside. Cores sit on hands, shoulders and belly, never on the face.

## The Rift Furnace
- **Who:** a hothead who shouts, overheats and has to let off steam. Belly is a furnace door with a grate; forehead has a brass vent; two short chimneys on the shoulders; fists like anvils with worn bright knuckles; soot, glowing seams, riveted black iron bands on basalt.
- **Colours:** black rock `#2A1C18`, iron `#4A4340`, ember `#F5761F`, seam `#FFB62E`, brass vent. Room dark slate `#1E262C`, so the orange belongs to him.
- **Poses** in `magma.ts` (angles and offsets per part): idleA leaning back, idleB fists on hips; windL and windR fist up beside the head, body 6 degrees back, vent shut; hitL and hitR arm straight at you, body forward; both fists over the head; breath cheeks full, belly door open; stagger 14 degrees to the struck side; dizzy with the vent whistling; laugh with the chimneys puffing.
- **Habit:** every 6 s he blows on his knuckles. **Loose bits:** two smoke curls, a chain with a coal shovel, sparks.
- **Vent:** a small bright flame on the forehead: the honest sign of the real blow in his two-stage punch. Give it its own part `vent`.
- **Arena:** three layers `magma_back`, `magma_mid`, `magma_front`, 1024 px wide, at most 160 KB together: a forge cave, calm in the middle. Phase 1 lit by the key, phase 2 the lava stands higher and lights from below, phase 3 only the belly glows. The figure fills 60 to 64 % of the height, floor edge at 82 %.
- **Break:** the grate falls, light pours out, the crystal of the place stands in the open belly. Two extra pictures at most.

## Work order
Block out (10 min), pose sheet at 25 % size (look: is the weight right?), materials, small final of every part, then finals in the background while you write poses. About 45 parts at 32 samples.

## Look at, to judge
- The eleven poses in black: seven of them must differ clearly. - Joints at the largest turns: no gap, no double outline.
- Next to `titan/3` and `titan/7` of today (the best heads): he must look better, not just different.

## Hand-over
Write at the top of `titans_rig.py`, in comments, the ten steps the other artists follow, with the times they took you, and what you would do differently.

## If time runs short
Leave out the cracked twins (use one dark crack decal), then the middle arena layer. Never leave out arms, blow hand, eyes and mouths.

## Files
- Yours: art/titans_rig.py (new), art/titans_lib.py (additions only), art/titan_magma.py (new), src/assets/titan/magma_*.webp, src/titan/bodies/magma.ts, src/titan/bodies/magma.meta.ts
- Not yours in this batch: wire: types.ts, engine.ts, balance.ts, debugHook.ts, storage.ts, cloud.ts, rewards.ts, main.ts, objective.ts, celebrate.ts, drawers.ts, sound.ts; stage: hud.ts, chrome.css, layout.ts, styles.css, kit, icons.ts, geode.spec.ts; break: renderer.ts.
- Beside you work: wire, stage, break, titan-fight, intro-title. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/furnace-art S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run tests/registry.test.ts
npx vite build --outDir S/build-furnace-art --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
