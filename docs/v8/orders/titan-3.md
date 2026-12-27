# titan-3: Titan 3: The Canyon Sphinx Stone

Batch B7. Heavy render order. Builds on: titan-screen, furnace-art. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 9 for this job, then this.

**Goal.** Build the Canyon Sphinx Stone as a living, layered Titan with three blinking eyes and a wicked smile.

**What the player feels:** she knows the answer, she knows that you do not, and she enjoys it. Then you remember all four and her smile falls.

## How to build it
Follow the ten steps at the top of `art/titans_rig.py` (order `furnace-art`) and the model `src/titan/bodies/magma.ts`. In short:
- Tag every object with `part()`, render each part alone, limbs run 12 % on under the joint with a round stone cap, one keyline per part, one sheet `titan/<id>_rig.webp` of 2048x2048 at most 400 KB, meta file from the script.
- Parts: inner body (720 px), six armour plates and six cracked twins (200 to 260), head and headgear, eyes open, half, angry, hurt, dizzy, shut (260x110) and pupils, mouth shut, talk, roar, o (180x120), upper arm, forearm, open hand, fist for both sides, the blow hand straight at the camera (560x560), core whole, cracked, open (200x200), three to five loose bits.
- Names of parts, poses and extra cells: section 9 of the design ("One Titan, one shape of data"). Everything special below (props, extra eyes, mouths, hands) is a cell in `cells`, called by the deck or by `live`.
- Poses: `idleA idleB windL windR hitL hitR both breath stagger dizzy laugh`: angles and offsets per part. In black at 100 px at least seven must differ.
- Cores on hands, shoulders and belly, never on the face: today jewel mounts sit on nose, brows and cheeks and hide the characters.
- Plates fall with thickness; under them is the crystal body of the place. No cracks painted over the whole figure, no glowing holes: that is what made the old fights unreadable.
- The room stays dark and calm in the middle; gold `#FFD23F` and red `#FF4A3D` are kept for the signs and may not appear large in the body or room.
- Arena: `titan/<id>_back.webp`, `_mid`, `_front`, 1024 px wide, together at most 160 KB; they shift 4, 9 and 16 px with each blow. The figure fills 60 to 64 % of the height, floor edge at 82 %.
- Keep the character people know (props, colours, silhouette from `art/titans_a.py` or `titans_b.py`, `BUILD[tier]`), and make every surface richer: chips, moss, wear, inlays.
- When your body is in, remove this Titan's old `titan/<tier>`, `-hurt`, `-broken` pictures if nothing else reads them (cards and Journey use the head from the sheet through `titanPortrait`), and re-render `titan/trophy-<tier>` as a 192 px bronze and stone bust.

## The Canyon Sphinx Stone
- **Black shape:** a pyramid of layered sandstone with a broad cat's head, folded paws in front, a cloth-like headdress of stone slabs at both sides, tail with a tuft that curls like a question mark.
- **Surface:** ochre, rose and cream bands `#C98A4A #E0A878 #F1DDB0`, wind-worn edges, turquoise and gold inlay at brow and collar, painted patterns half gone, small lizards in the cracks. `titan/3` of today is one of the best heads: keep its face.
- **Three jade eyes** on the brow, above the two real ones: parts `gem1..3`, each dark, lit and winking (3 cells): they blink the order. They sit well apart (at least 0.3 of the body's width) so a thumb can hit them.
- **Under the armour:** golden glass with sand running inside. Plates are slabs; they burst into sand.
- **Trick and signs:** order by memory: she blinks two, three, then four eyes; the player taps the paws and the brow in that order: targets must not lie on her face: use three jade **seals** on both paws and the chest that light with the same colours as the eyes. Phase 2 sandstorm: she is only an outline: provide `outline`, a white silhouette picture of the head and arms at 512 px. Stage 3: four and one lie, marked with a wink.
- **Poses with character:** idleA chin up; idleB looks at her claws; windL and windR paw lifted, claws out one by one; hit a cat's swat with a flick at the end; both: pushes herself up; breath: blows sand from her palm; stagger headdress slips; dizzy eyes go different ways, sand runs from an ear; laugh behind a paw.
- **Habit:** the tail tip draws a question mark. **Loose bits:** tail, two headdress slabs, ear tufts, a trickle of sand.
- **Arena:** a canyon at noon seen from the shade: far bright gap, middle pillars with worn pictures, near half-buried jars. Phase 2 sand tile sliding sideways, phase 3 blue evening with torches.
- **Break:** the pyramid opens like a riddle box: three slabs turn in the right order, light, the crystal on a small stair. She bows her head: correct.

## Look at, to judge
- The pose sheet in colour and in black. Joints at the largest turns: no gap, no double line.
- A film of one whole fight at stage 1 and one string at stage 3, a frame every 300 ms, text hidden: a different pose in at least 7 of 9 frames, and the attack is clear 400 ms before it lands.
- Next to the Rift Furnace: same world, clearly someone else.

## If time runs short
Leave out cracked twins (one dark decal instead), then the middle arena layer, then the second idle. Never leave out arms, blow hand, eyes and mouths. If the sheet is not finished, do not register the module and keep the old pictures: the old Titan plays on the rig as before.

## Files
- Yours: art/titan_sandstone.py (new), src/assets/titan/sandstone_*.webp, src/assets/titan/trophy-3.webp, src/titan/bodies/sandstone.ts, sandstone.meta.ts
- Not yours in this batch: rewards: types.ts, engine.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, kit, styles.css, celebrate.ts, geode.spec.ts; places: renderer.ts; sound-voices: sound.ts, cues.ts.
- Beside you work: sound-voices, rewards, places, titan-4. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/titan-3 S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-titan-3 --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
