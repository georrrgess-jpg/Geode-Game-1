# titan-5: Titan 5: The Glacier King

Batch B6. Heavy render order. Builds on: titan-screen, furnace-art. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 9 for this job, then this.

**Goal.** Build the Glacier King as a living, layered Titan with a beard of ice and very full cheeks.

**What the player feels:** a pompous old king who hates to be touched, and a breath so long that you have to hold on until his cheeks fall.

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

## The Glacier King
- **Black shape:** a tall bell of ice robes, a crown of seven icicles, an enormous beard to the floor, small arms in wide sleeves, one holding a frozen sceptre with a snow globe.
- **Surface:** robes of layered blue ice `#5FB8E8` over dark stone, edges almost white, fur of hoarfrost, gold rim on the crown, medals frozen into the chest, a penguin-like bird is **not** allowed: a small snow owl sleeps in the crown instead. Nose red with cold. Eyebrows that move on their own.
- **Under the armour:** deep blue crystal `#1B4F9C` with air bubbles. Plates ring like glass and slide away over the floor.
- **Trick and signs:** breathes frost: **Hold**, and let go as his cheeks deflate. So the head needs **three cheek cells**: normal, full, empty; the mouth `o` is large; the beam is a soft picture `breath` (512x256) that the code stretches. Phase 2: the beard grows over the cores and is struck three times: beard as three strands with a broken twin each.
- **Poses with character:** idleA nose in the air; idleB strokes the beard; windL and windR lift the sceptre or the sleeve as if you smelled bad; hit pokes; both: strikes the sceptre on the floor, icicles fall; breath: leans 12 degrees back, cheeks to double width, then forward; stagger the crown slips over one eye; dizzy crown spins, owl looks out; laugh "ho" with a hand on the beard.
- **Habit:** wipes the place where you touched him with a handkerchief of ice. **Loose bits:** three beard strands, sleeve ends, owl, snow falling from the crown.
- **Arena:** a throne hall in a glacier: far a blue window, middle frozen courtiers as shadows, near steps of ice. Phase 2 blizzard (one tile that slides), phase 3 dark blue night with aurora in the window only.
- **Prop cells:** `icicle` (120x320) whole and broken for stage 3, `frost` rim for the edge of the screen (code draws it on all four sides).
- **Break:** the robe cracks from the hem up and falls off like a curtain: he stands there in a striped nightshirt of ice, embarrassed, holding the crystal in front of him.
- **Colour care:** the sign for Hold is blue `#2F86F0`: keep his robes lighter and greener than that, and the floor dark.

## Look at, to judge
- The pose sheet in colour and in black. Joints at the largest turns: no gap, no double line.
- A film of one whole fight at stage 1 and one string at stage 3, a frame every 300 ms, text hidden: a different pose in at least 7 of 9 frames, and the attack is clear 400 ms before it lands.
- Next to the Rift Furnace: same world, clearly someone else.

## If time runs short
Leave out cracked twins (one dark decal instead), then the middle arena layer, then the second idle. Never leave out arms, blow hand, eyes and mouths. If the sheet is not finished, do not register the module and keep the old pictures: the old Titan plays on the rig as before.

## Files
- Yours: art/titan_frost.py (new), src/assets/titan/frost_*.webp, src/assets/titan/trophy-5.webp, src/titan/bodies/frost.ts, frost.meta.ts
- Not yours in this batch: onboarding: types.ts, engine.ts, debugHook.ts, storage.ts, main.ts, hud.ts, chrome.css, objective.ts, geode.spec.ts; crystals-settings: kit, drawers.ts, styles.css, icons.ts; sound-rare: sound.ts, cues.ts; chest-gifts: celebrate.ts.
- Beside you work: onboarding, crystals-settings, sound-rare, chest-gifts, buddies-c. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/titan-5 S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-titan-5 --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
