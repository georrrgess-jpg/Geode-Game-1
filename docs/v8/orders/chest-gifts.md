# chest-gifts: Geode chest and daily gift

Batch B6. Heavy render order. Builds on: icons-a, kit. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 6 for this job, then this.

**Goal.** Make the chest and the daily gift two small, rich moments on the same round bench, and show what is coming.

**What the player feels:** the lock springs, light comes out, and things leap onto my bench. Tomorrow's parcel is already standing there.

## Measured today
- The chest is the best object of the game, but its two prizes are cards of 118 px floating above it; a chest costs many strikes and gives two tiles.
- The gift box shows dice pips on pink and balloons on red: a toy shop, not the workshop. The week is seven circles of 50 px in which every past day is the same tick and the seventh says only "Grand".
- `gift/box` and `gift/lid` are two parts with dice-like dots; wallet pills touch each other.

## One stage for both
A round walnut table with a brass rim, 340 px, one lamp from the upper left, dark felt room, `chest/stage_table.webp` 768 px. The vault's plinth has the same rim. Frame, foot and buttons from `rewardFrame`: the foot is never cut.

## Chest, 3.2 s
Model: walnut, brass bands, a ruby, **three brass padlocks** as parts; the lid separate, an inner glow, a lining of teal felt. 640 px, four parts (`chest/<grade>_<part>`), at most 220 KB a grade. Three grades you can see from the bench: walnut, silver-banded, gold (what `rewards.ts` calls them today).
| s | What |
|---|---|
| 0.0 | it lands, 4 px bounce, dust |
| 0.4, 0.8, 1.2 | a padlock breaks at each tap, or by itself every 0.4 s: it swings, falls, rings on the table |
| 1.4 | 120 ms still; the lid flies up 100 degrees, light comes out **upwards** as a soft cone, at most 35 % |
| 1.6 on | prizes leap out one by one, 160 ms apart, in an arc, and land **on the table** as objects (coins heap, gems, key, egg, boost lamp) with their count beside them, 16 px; the best last, with a beam in its rarity's colour |
| 3.0 | "Collect": all fly to their wallets, 500 ms |
A chest that holds a key (1 in 4, `chestKey`) shows light through the keyhole **from the start of its filling**, on the bench dish and here: a promise that is kept.
Several chests: "Open all, 3": one after another at double pace, prizes summed on one table.

## Daily gift, 2 s
Parcels of leather, wood and brass with a gem seal; a new wrapping for each of the seven days, day 7 a small safe with a wheel:
1 linen and rope, 2 green leather with a buckle, 3 a round hat box in walnut veneer, 4 teal felt with brass corners, 5 a red leather tube, 6 a glass jar in a wooden cradle, 7 the safe.
Each as closed, open and its lid (`gift/<n>_closed`, `_open`, `_lid`), 384 px, at most 60 KB a day.
```
title      "Day 3"                                          20 px
parcel     180 px on the table; tap the parcel itself: string snaps 0.2 s, lid 0.3 s, prizes 0.6 s
shelf      seven parcels on a plank: past ones open and empty 40 px, today's 72 px, tomorrow's shape with its prize named in 13 px,
           day 7: "Chest and 40 gems"
line       "Missing a day never resets it"
```
The gift waits on the bench as today's parcel, 44 px, not as a red box.

## Other claims through the same table
Goal chests, chapter prizes and road crates use the same landing of objects: export `landPrizes(rewards, el)` and `prizeObject(kind)` (pictures 192 px: heap of coins, gems, key, egg, lamp, bell, hammer case, dust pouch) from `rewardScene.ts`.

## Contracts
Rewards and grades from `rules`; `rewardFrame` from `kit`; meshes `chest()`, `key()`, `gem()` from `icons_lib`; sounds `padlock`, `chestOpen`, `parcel`, `claim`. Reduced motion: open lid and prizes at once, faded.
Keep names that other code reads (`chest/open` and so on) until nothing reads them.

## Look at, to judge
Both as strips of eight frames at 390x745 and 320x568, and the shelf on days 1, 4 and 7. No prize touches another, none leaves the table. Grey test: seven parcels, seven shapes.

## If time runs short
Leave out the silver chest, then parcels 5 and 6 (repeat 1 and 2 in other colours). Never leave out padlocks and prizes on the table.

## Files
- Yours: art/chests.py, art/gift.py, src/assets/chest/, src/assets/gift/, src/ui/rewardModals.ts, src/ui/rewardScene.ts, src/ui/rewards.css, tests/e2e/rewards.spec.ts (new)
- Yours in this batch, shared later: `src/ui/celebrate.ts`. Small edits, keep what others wrote.
- Not yours in this batch: onboarding: types.ts, engine.ts, debugHook.ts, storage.ts, main.ts, hud.ts (one seam is yours: the pictures and taps of the chest dish and the gift dish), chrome.css, objective.ts, geode.spec.ts; crystals-settings: kit, drawers.ts, styles.css, icons.ts; sound-rare: sound.ts, cues.ts.
- Beside you work: onboarding, crystals-settings, sound-rare, buddies-c, titan-5. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/chest-gifts S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-chest-gifts --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
