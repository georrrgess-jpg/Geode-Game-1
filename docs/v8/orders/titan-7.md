# titan-7: Titan 7: The Crowned Vault

Batch B8. Heavy render order. Builds on: titan-screen, furnace-art. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 9 for this job, then this.

**Goal.** Build the Crowned Vault as a living, layered Titan who cheats with his sceptre and has a dial for a belly.

**What the player feels:** a cheating nobleman. You catch him at it, and it is delicious.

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

## The Crowned Vault
- **Black shape:** a tall safe with rounded shoulders on short legs with buckled shoes, a crown with five points, a thin curled moustache of brass, a long sceptre, a short cape.
- **Surface:** deep green enamel `#0E4A34` with gold bands and rivets, worn at the edges down to steel, velvet cape of ruby, marble feet, keys on a chain, a monocle. `titan/7` of today is one of the best heads: keep the expression. No purple: today's vault place is drowned in it.
- **Belly:** a round combination dial of brass, its own part, with a notch at the top; the code turns it. Handle and five bolts around it as parts that slide.
- **Under the armour:** shelves of gold behind glass, one bright crystal in the middle. Plates are steel sheets with enamel, they fall like trays.
- **Trick and signs:** feints with the sceptre: **only blows with a lit crown gem are real.** So the crown has five gems as separate parts, dark and lit; the lit one is on the side of the blow. Sceptre: three parts (staff, head, gem). Phase 2: strike when the dial's notch is at the top. Stage 3: two feints, one real, dial between.
- **Poses with character:** idleA twirls his moustache; idleB counts coins; windL and windR a grand gesture with the sceptre; the **feint** ends 20 degrees short with raised eyebrows: add the pose `windR` used with sign `feint`, and an eye cell `sly`; hit a fencing thrust; both the cape thrown back; breath he polishes the monocle; stagger bolts jump out and in; dizzy the dial spins by itself, coins fall from the coin slot; laugh with a hand before the mouth.
- **Habit:** looks behind him, puts a coin in his own slot. **Loose bits:** cape in two parts, key chain, monocle on its cord.
- **Arena:** a treasury hall in green marble and gold, calm: far a row of round doors, middle velvet ropes, near two heaps of coins. Phase 2 alarm lamps turn slowly (amber, never red over the screen), phase 3 doors shut, only his crown and dial are lit.
- **Break:** the dial clicks three times, the bolts draw back, the door of his belly swings open with a creak and a beam falls on the crystal; he hands over the key, offended, with a bow.
- **Colour care:** gold bands are darker (`#A8620C`) than the strike sign, and only the live crown gem is bright.

## Look at, to judge
- The pose sheet in colour and in black. Joints at the largest turns: no gap, no double line.
- A film of one whole fight at stage 1 and one string at stage 3, a frame every 300 ms, text hidden: a different pose in at least 7 of 9 frames, and the attack is clear 400 ms before it lands.
- Next to the Rift Furnace: same world, clearly someone else.

## If time runs short
Leave out cracked twins (one dark decal instead), then the middle arena layer, then the second idle. Never leave out arms, blow hand, eyes and mouths. If the sheet is not finished, do not register the module and keep the old pictures: the old Titan plays on the rig as before.

## Files
- Yours: art/titan_royal.py (new), src/assets/titan/royal_*.webp, src/assets/titan/trophy-7.webp, src/titan/bodies/royal.ts, royal.meta.ts
- Not yours in this batch: titan-more: types.ts, engine.ts, balance.ts, debugHook.ts, storage.ts, cloud.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, kit, styles.css, geode.spec.ts; dig-page: src/dig/.
- Beside you work: titan-more, titan-8, skins-3, dig-page. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/titan-7 S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-titan-7 --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
