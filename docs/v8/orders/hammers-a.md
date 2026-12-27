# hammers-a: The hammer room and the five trusty hammers, truly 3D

Batch B0. Heavy render order. Needs nothing before it. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4 and 11 for this job, then this.

**Goal.** Build the turntable pipeline, the rendered hammer room with its stand, and the five looks of the trusty hammer.

**What the player feels:** in the shop they want to pick the thing up.

## Measured today
- "The 3D is a ghost": the turn squeezes a flat picture and stamps two dark copies beside it. The anvil is a 13 point polygon with one gradient, the backdrop flat 45 px bricks.
- All 14 heads sit on the same turned handle at the same angle under flat frontal light, so they read as badges. `plasma` and `prism` are cut at the top of their picture. Prism and starfall burn out to white.

## Light first
In `rig.py`: sky starts at `#6B3A1E` instead of `#5A3D8C`; key `#FFEBCC` to fill 4:1; cool rim `#8CD6FF`. Other scripts use the same rig, so keep the old look behind `reset(sky='violet')` and make the new one the default. Every later art order builds on it: do this in your first ten minutes and leave it alone after that.

## The pipeline (`turntable.py`)
`turn(build, name)`: 16 frames from -35 to +35 degrees about the haft, camera three quarters from the upper left, head turned 28 degrees at rest (frame 8), contact shadow under the collar and on the stand rendered with it at 45 %. Frame 384x512, sheet 4x4 = 1536x2048, webp quality 82, at most 300 KB: `hammer/<id>_turn.webp`. 32 samples plus denoiser. Render frame 8 first, look, then the rest.
Also from frame 8: the bench picture `hammer/<id>.webp` 448x448 in the frame the game expects (`SIZE = 448`, see the comments in `art/hammers.py`), margin 5.5 %, 8 % below, nothing cut.
Write `src/render/hammerSheets.ts`: `hammerSheet(id): { pack: string; cols: 4; rows: 4; w: 384; h: 512; rest: 8 } | null`, from a list that `hammers-b` extends.

## The five looks (same hammer growing up, so keep its outline family)
| id | Haft | Head | One thing to remember it by |
|---|---|---|---|
| wood | ash, leather wrap with stitches | oak mallet, end grain rings, one split mended with copper staples | the staples |
| iron | dark oak, iron ferrule | forged iron, hammer marks, worn bright face, maker's stamp of a gem | bright worn face |
| brass | walnut, green leather | cast brass, chased vine, two rivets with teal glass | the vine relief |
| gold | red leather, gold wire | gold with a walnut core that shows through two windows, ruby on the cheek | windows to the wood |
| plasma | black walnut, white-gold rings | glass drum in a gold cage, warm teal light inside, three glowing coils | light you can see through |

Real parts with thickness, bevels of 1.5 to 3 units, dirt in the grooves by an ambient occlusion mix, edge wear by pointiness. At least 12 separate parts each.

## The room (`hammer_room.py`)
`hammer/shop_room.webp`, 768x1024, shown full width by 300 to 420 px high: walnut wall with a rack of tools out of focus, brass oil lamp upper left, soft window right with warm evening light, a dark calm centre 300 px wide behind the hammer. Floor boards at the bottom third. Baked 3 px blur on the wall, none on the floor.
`hammer/shop_stand.webp`, 640x320: a round walnut and brass stand on which an anvil block carries a velvet notch; the hammer stands upright in it, grip down. Foot complete, contact shadow baked. The notch centre at (320, 96), written into `hammerSheets.ts` as `STAND = { x: 0.5, y: 0.3 }`.
`hammer/shop_lamp.webp`, 512x512: the lamp's light alone on black, added over the room and tinted per hammer by opacity.

## Look at, to judge
- Each hammer as a 60 px and a 230 px picture on the room, next to today's. At 60 px the five must be told apart by shape.
- The 16 frames as a strip: no jump, no swimming texture, shadow stays under the collar.
- Two people's test: does it look like a photograph of a toy a master made? If it looks like an icon, the light is too flat.

## If time runs short
Order: light, wood and iron with sheets, room and stand, brass, gold, plasma. Ship fewer sheets rather than rougher ones: the shop shows the still where a sheet is missing.

## Files
- Yours: art/hammers.py, art/hammers_lib.py (additions only), art/hammer_room.py (new), art/turntable.py (new), art/rig.py (light and sky)
- Yours: src/assets/hammer/{wood,iron,brass,gold,plasma}.webp, src/assets/hammer/<id>_turn.webp, src/assets/hammer/shop_*.webp, src/render/hammerSheets.ts (new)
- Not yours in this batch: rules: types.ts, engine.ts, balance.ts, debugHook.ts, storage.ts, cloud.ts, rewards.ts; kit: kit, drawers.ts, celebrate.ts, styles.css, icons.ts, hud.ts, chrome.css, objective.ts, geode.spec.ts; smooth: main.ts, renderer.ts, sound.ts; registry: vite.art.ts.
- Beside you work: rules, company, kit, smooth, registry. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/hammers-a S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-hammers-a --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
