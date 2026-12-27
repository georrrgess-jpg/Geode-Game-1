# onboarding: The first fifteen minutes, and every word

Batch B6. Light on the machine. Builds on: wire, stage, journey, goals, buddy-home. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 3, 4 and 5 for this job, then this.

**Goal.** Open the game one wish at a time, tell the player from the first minute where they are going, and give every text one plain meaning.

**What the player feels:** I always know what I am doing and why, and every few minutes there is something new that I had just been wishing for.

## Measured today (scripted beginner, 15 minutes)
- 0:17 to 0:30: four finished goals the player had never seen. After that the bar advertised keys for 84 % of the time.
- The words "Basalt Cliffs", "map" or "place" **never** appeared; the map comes when half the price is saved (`MAP_SAVED = 0.5` in `staging.ts`).
- About 16 new ideas in five minutes, five kinds of star or level. The Vault opens at 2:28 with 9 keys, before one hammer has changed by itself.
- Tips cover JACKPOT; "Hire a buddy" comes just after a buddy was given; "Tap your badge to claim" while the badge has no name.
- Red "!" on Skills, Crystals and Goals in every picture from 1:10 to 10:41.

## The ladder (conditions, not only clocks; `staging.ts`)
| About | Opens | Condition | Shown how |
|---|---|---|---|
| 0:00 | Crack, coins, Power | start | hand on Crack; hand on Power when affordable |
| 0:20 | goal bar | first crack | slides in with "Crack 3 geodes 1/3" |
| 1:00 | next place, Journey | two upgrades | 1.6 s camera drift past the window to the cliffs, card "Next place: Basalt Cliffs. Richer rocks, 6 new crystals", then the dock button and the strip |
| 1:45 | Crystals | third different crystal | the find flies to its new button |
| 3:00 | Fortune | second Rare seen | the seam glows, the card drops in |
| 4:30 | Levels | level 3 | the badge opens the road once by itself; the prize is an egg |
| 6:00 | Buddy | Pip hatched | his scene, then the Buddy card |
| 8:00 | chest | goal 10 | stands on the bench |
| place 2 | daily gift, then Skills with 2 points (2 min), re-cut at the first Epic (free of loss) | | pick 1 of 3 big cards |
| end of place 2 | Titan 1, first key, Vault with one sure Rare | 25 cracks at a place | shadow at the window, then the key in the hand |
| place 3 | Hammers, mole; Deep Dig 5 min later | gems for the first hammer, or 90 | pill glows once; a lantern found in a rock |
| place 4 | Pass, Radiants, forging | | chapter card |
Rules: one new thing at a time, 90 s apart after minute 2; at most nine in ten minutes; locked things show no empty slot; anything an old save had open stays open and is not introduced again.

## How a thing is introduced
Shown, not told: a hand and one line of at most eight words on the thing itself, through the stage voice, only when the rock is idle; it goes when the player has done it once. A strike sends it away in 120 ms and it may return once. The guide is the smith of the film, one face everywhere (title, film, lesson, tips), 56 px.
The arrival itself: the piece lands in 240 ms with a stamp of light in its final place. Keep that; it is good.

## Words
- Apply the table of section 3 of the design to every file you own, and list wrong words in other files for the lead. Search for: rank, star, trophy, XP, Lv, mastery star, unlock, claim now, equipped, Celestial 200.
- Rewrites: "Sell, or dial for 2.5x. A miss pays 50%" becomes "Sell 180M, or cut for 450M"; "Special hammers charge a perk with your Perfects" becomes "Perfects charge this hammer"; "Hire a buddy" becomes "Something is knocking"; "Mastery star 2 of 5" becomes "Star 2 of 5 here".
- What is short says how to earn it: "300K short" then "Crack about 60 more rocks" (from the player's own last ten). Session end: the bar's last line after 20 minutes: "Next time: 12 rocks to a key". Never a loss for stopping.
- Sentence case, no em dashes, at most two sentences.

## Checks to write (`newcomer.spec.ts`, on a fake clock, under a minute)
Place 2 named before 75 s. No line in the bar that is not a goal for more than 6 s. No two arrivals within 90 s after minute 2. At most nine new things in ten minutes. No tip while a rock is open. A late save sees none of it.

## Look at, to judge
A diary with a picture every 20 s for 15 minutes. Read it as a ten-year-old: at any picture, what would you tap?

## If time runs short
Leave out the camera drift (use the card). Never leave out the ladder's conditions and the bar.

## Files
- Yours: src/tutorial/ (all files), src/ui/text.ts, src/ui/objective.ts, src/data/traits.ts, src/data/ranks.ts (words), src/data/skills.ts (words), tests/objective.test.ts, tests/e2e/newcomer.spec.ts (new)
- Yours in this batch, shared later: `src/shared/types.ts`, `src/game/engine.ts`, `src/game/debugHook.ts`, `src/save/storage.ts`, `src/main.ts`, `src/ui/hud.ts`, `src/ui/chrome.css`, `src/ui/objective.ts`, `tests/e2e/geode.spec.ts`. Small edits, keep what others wrote.
- Not yours in this batch: crystals-settings: kit, drawers.ts, styles.css, icons.ts; sound-rare: sound.ts, cues.ts; chest-gifts: celebrate.ts.
- Beside you work: crystals-settings, sound-rare, chest-gifts, buddies-c, titan-5. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-onboarding --emptyOutDir
E2E_PORT=4366 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
