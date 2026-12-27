# titan-4: Titan 4: The Grotto Heart

Batch B7. Heavy render order. Builds on: titan-screen, furnace-art. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 9 for this job, then this.

**Goal.** Build the Grotto Heart as a living, layered Titan that beats, sulks and sings.

**What the player feels:** a drama queen the size of a cave. The whole room beats with her, and so do they.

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

## The Grotto Heart
- **Black shape:** two great lobes like a heart, a deep notch with a crest of crystals between, long elegant arms with big sleeves of stone, tiny waist, a spiky gown of druse at the floor.
- **Surface:** rough grey geode skin outside `#5A5468`, inside banded agate and amethyst `#9B4DE0` with cream; fine gold cracks mended like porcelain; stalactite earrings; long stone lashes, a beauty spot. This is the one Titan who may be violet: keep the violet deep and the skin grey so that signs stay clear.
- **Under the armour:** the heart itself: a clear amethyst that beats: three cells small, middle, large; the code beats it at 90 a minute, 120 in phase 3.
- **Trick and signs:** every blow lands on a beat. The crest crystals light up from left to right as a count-in: four parts `crest1..4`, dark and lit. Phase 2: lights go out; only heart and fists glow: provide `glowHandL`, `glowHandR` and `glowHeart` as additive pictures.
- **Poses with character:** idleA hand on the brow; idleB hand on the heart; windL and windR sweep out like an opera singer; hit a slap with the back of the hand; both arms wide, head back, then clap; breath a held note, mouth `o`; stagger faints backward and peeps with one eye; dizzy fans herself; laugh high and silent, shoulders shaking.
- **Habit:** sighs, and a crystal on her crest falls off and grows back. **Loose bits:** two sleeves, earrings, a veil of tiny drops.
- **Arena:** a grotto like an opera house: far balconies of crystal, middle curtain of stone, near a row of glowing mushrooms as footlights which pulse on the beat (own picture). Moss and teal, not violet, so that she stands out. Phase 2 black with footlights only, phase 3 all lamps on every beat, at most 25 % and two changes a second.
- **Break:** the two lobes open like doors, the heart floats out and beats once in the player's hand; she takes a bow, flowers of druse fall.
- **Colour care:** Epic uses the same violet; no gold larger than a crack on her, gold is the strike sign.

## Look at, to judge
- The pose sheet in colour and in black. Joints at the largest turns: no gap, no double line.
- A film of one whole fight at stage 1 and one string at stage 3, a frame every 300 ms, text hidden: a different pose in at least 7 of 9 frames, and the attack is clear 400 ms before it lands.
- Next to the Rift Furnace: same world, clearly someone else.

## If time runs short
Leave out cracked twins (one dark decal instead), then the middle arena layer, then the second idle. Never leave out arms, blow hand, eyes and mouths. If the sheet is not finished, do not register the module and keep the old pictures: the old Titan plays on the rig as before.

## Files
- Yours: art/titan_amethyst.py (new), src/assets/titan/amethyst_*.webp, src/assets/titan/trophy-4.webp, src/titan/bodies/amethyst.ts, amethyst.meta.ts
- Not yours in this batch: rewards: types.ts, engine.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, kit, styles.css, celebrate.ts, geode.spec.ts; places: renderer.ts; sound-voices: sound.ts, cues.ts.
- Beside you work: sound-voices, rewards, places, titan-3. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/titan-4 S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-titan-4 --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
