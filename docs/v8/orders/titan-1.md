# titan-1: Titan 1: The River Warden

Batch B5. Heavy render order. Builds on: titan-screen, furnace-art. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 9 for this job, then this.

**Goal.** Build the River Warden as a living, layered Titan: the player's first boss.

**What the player feels:** a huge, sleepy grandfather of stone who is sorry that he has to do this. Nobody is afraid of losing to him; everybody learns to parry from him.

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

## The River Warden
- **Black shape:** a boulder wider than tall, a moss hat like a sagging loaf, two river-smooth slab arms that hang to the floor, very long hands. A frog on his left shoulder.
- **Surface:** river granite `#6E7B6A`, white quartz vein that runs over chest and arm like a river, moss `#6FA53A` with tiny flowers, reeds as a beard, wet shine at the lower third, snail shells in the chinks. Eyes under heavy lids, amber.
- **Under the armour:** water-clear crystal with a small light, pebbles inside. Plates are round and thick like loaves; they splash when they fall.
- **Trick and signs:** slow slaps, left and right. The lifted hand hangs 60 ms at the top. **The frog croaks on every beat before the blow:** give it its own part with cheeks full and empty (2 cells). Stage 3: a wave: `breath` pose with full cheeks and the river rising.
- **Poses with character:** idleA half asleep, chin on chest; idleB scratches the moss; wind-up leans back with one eye open; hit with eyes shut, "sorry"; stagger sits down for a moment; dizzy with the frog turning round on his head; laugh with the belly, silent.
- **Habit:** yawns every 6 s and the frog covers its eyes. **Loose bits:** reed beard, hat rim, frog, a drip.
- **Arena:** a river bend at dusk: far trees and a mill, a middle of still water, near stepping stones. Phase 2 the water stands at his feet (a second front strip), phase 3 moonlight on it.
- **Skipping stones** of his phase 2: three flat stones, 160 px, 4 turning frames, in the sheet as prop cells `stone1..4`.
- **Break:** the slab in his chest slides open, clear water floods out and carries the crystal to the player; he smiles, asleep.
- **Colour care:** place 1 rocks are grey-green too: keep him warmer and darker, with a rim of evening gold.

## Look at, to judge
- The pose sheet in colour and in black. Joints at the largest turns: no gap, no double line.
- A film of one whole fight at stage 1 and one string at stage 3, a frame every 300 ms, text hidden: a different pose in at least 7 of 9 frames, and the attack is clear 400 ms before it lands.
- Next to the Rift Furnace: same world, clearly someone else.

## If time runs short
Leave out cracked twins (one dark decal instead), then the middle arena layer, then the second idle. Never leave out arms, blow hand, eyes and mouths. If the sheet is not finished, do not register the module and keep the old pictures: the old Titan plays on the rig as before.

## Files
- Yours: art/titan_pebble.py (new), src/assets/titan/pebble_*.webp, src/assets/titan/trophy-1.webp, src/titan/bodies/pebble.ts, pebble.meta.ts
- Not yours in this batch: journey: types.ts, engine.ts, rewards.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, kit, styles.css, icons.ts, geode.spec.ts; vault-ten: renderer.ts; upgrades: balance.ts, celebrate.ts.
- Beside you work: journey, upgrades, vault-ten, titan-2, journey-lands. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/titan-1 S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-titan-1 --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
