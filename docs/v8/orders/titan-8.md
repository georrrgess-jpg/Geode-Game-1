# titan-8: Titan 8: The Fallen Star

Batch B8. Heavy render order. Builds on: titan-screen, furnace-art. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 9 for this job, then this.

**Goal.** Build the Fallen Star as a living, layered Titan: the last one, an excited puppy the size of a crater.

**What the player feels:** the last Titan is not angry at all. It has waited a million years for somebody to play ball with.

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

## The Fallen Star
- **Black shape:** a lumpy star with five blunt points, two of them ears, one a tail of light; four short paws that float beside the body and are not joined to it; huge eyes, tongue out.
- **Surface:** iron meteorite `#2B3442` with thumb-print hollows, plates of glassy blue-black crust, the pattern of iron crystals on cut faces, still warm at the points: amber edges. Freckles of tiny stars. Colours midnight blue, ice, warm gold; no pink, no violet.
- **Under the armour:** starlight behind smoked glass, small stars drifting. Plates fly off upwards, slowly, and hang around him in orbit: he likes them there.
- **Trick and signs:** throws chunks of himself at you: they grow, parry returns them, up to four rallies, each 8 % faster. Prop cells: `chunk` in 8 turning frames of 160 px, `chunkHot`, and a catch in the mouth (mouth cell `ball`). Phase 2: he floats, paws orbit the body: strike them as they pass in front: paws need a front and a back look. Stage 3: his tail makes a ring round the floor: Dodge; long rally; catch.
- **Poses with character:** idleA play bow, hind part up; idleB tail wags, body follows; windL and windR wriggles, chunk between the paws; hit throws with the whole body; both paws up; breath pants, stars come out; stagger rolls over once (body picture turned through 360 is allowed here); dizzy chases his own tail; laugh barks without sound, ears flap.
- **Habit:** brings back the chunk and lays it before the player. **Loose bits:** two ears, tongue, tail in three parts, sparkle dust.
- **Arena:** the crater at night: far horizon with the furrow he left, middle glassy rim, near observatory instruments knocked over. Sky deep blue-green. Phase 2 gravity lets go: stones float (front layer lifts), phase 3 dawn, one warm line.
- **Break:** his chest opens like a locket: the crystal, and around it the light of a small galaxy. He jumps up, runs once round the screen as a shooting star and waves with a paw from the sky.
- **After all eight at stage 3** the player gets Atlas and the Titan Knuckle: the arena's last picture has all eight shadows on the horizon: provide `meteor_shadows` (1024x160).
- **Colour care:** strike gold only on the signs; his amber edges stay below 60 % brightness.

## Look at, to judge
- The pose sheet in colour and in black. Joints at the largest turns: no gap, no double line.
- A film of one whole fight at stage 1 and one string at stage 3, a frame every 300 ms, text hidden: a different pose in at least 7 of 9 frames, and the attack is clear 400 ms before it lands.
- Next to the Rift Furnace: same world, clearly someone else.

## If time runs short
Leave out cracked twins (one dark decal instead), then the middle arena layer, then the second idle. Never leave out arms, blow hand, eyes and mouths. If the sheet is not finished, do not register the module and keep the old pictures: the old Titan plays on the rig as before.

## Files
- Yours: art/titan_meteor.py (new), src/assets/titan/meteor_*.webp, src/assets/titan/trophy-8.webp, src/titan/bodies/meteor.ts, meteor.meta.ts
- Not yours in this batch: titan-more: types.ts, engine.ts, balance.ts, debugHook.ts, storage.ts, cloud.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, kit, styles.css, geode.spec.ts; dig-page: src/dig/.
- Beside you work: titan-more, titan-7, skins-3, dig-page. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/titan-8 S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-titan-8 --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
