# buddy-home: Buddies on the bench, their page and their hatching

Batch B3. Light on the machine. Builds on: buddies-a, wire, stage, kit. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 10 for this job, then this.

**Goal.** Bring the layered buddies to life on the bench, let the player choose who comes along, and play each buddy's own hatching scene.

**What the player feels:** something knocks in the egg; three more rocks; it opens, and it is a creature with a name that now works beside me and gets better.

## Measured today
Four of five buddies share one egg body; three copies stand on the late bench, 42 to 70 px, two overlapping each other and the stand, one in the hammer's handle. "Meet your buddy" covers the top 45 px of a find.

## On the bench
- Draw `BuddyModule`s with `drawBuddyModule`: lead 72 px, foot at (44, 398), helpers 40 px at 60 % brightness at x 96 and 296 behind the bench (positions from `stage`). No objects made per frame; draw parts, not a cached picture, for the lead; helpers from a small cached still with a bob.
- Lead's day: idle with breath, blink and habit; wind-up 260 ms before his chip, hit in 90 ms with the tool's tip on the rock's edge, 2 frames still, back. After a Perfect the trick from mastery step 2. At a Mythic he drops his tool. Asleep after 40 s without a strike, wakes at the first.
- Chip timing, pay and rules in the engine do not change. The five old forms still work if a module is missing.
- **The nest** (drawn by `stage`): egg in the colour of its rarity; cracks at 20, 40, 55 of 60; a knock every 6 s in the last five rocks; ready: hops every 3 s, light in the cracks, the bar says "Your egg is ready". Tap it to hatch.

## Hatching (`hatch.ts`)
A layer over the dimmed bench, same stage as the vault's scenes: builds `module.hatch` during a 400 ms zoom to the nest, plays it, then the card in the reward frame.
- Card: figure 220 px that looks at the finger, name 26 px, rarity plate, blurb 13 px, perk line 16 px with its icon ("Gold Fever lasts longer"), buttons "Bring along" (green) and "Later". A repeat: 1.6 s short scene, "Pip learned something: +200" and his bar fills.
- Rarity is felt by what the room does: Common the bench lamp only; Rare a soft pool of its colour; Epic the room dims to 60 %; Legendary the room becomes his place; atlas the bench trembles and the window goes dark first.
- Skip after 1.5 s the first time, at once later. "See it again" on the buddy's page.

## The page "Buddies"
Opened by the lead on the bench, and by the Buddy card once it is at its cap (`dock.ts`, yours this batch for that tap only). Add `'buddies'` to the drawer kinds. One page, no scrolling at 390x745:
```
header 56    Buddies                                   [x]
stage 260    the chosen one 200 px on a felt stand, in its own light; helpers' two small spots beside it (44 px "+")
name 34      Flint, Common        mastery bar 8 px, "320 of 400 rocks", five small pictures of what each step gives
facts 40     [icon] Fever fills faster, +1%
grid 236     17 cells, 6 across, 56x68, by rarity; missing ones as black shapes on parchment
line 24      Next egg: 143 rocks. One waiting
action 60    Bring along (green) / "Your lead" with a tick / feat line: "Beat the Rift Furnace" with Go
```
At 320x568 cells 46 px, stage 170. Tap selects, second tap brings along. A missing Common, Rare or Epic says "Hatches from eggs"; a feat buddy names its feat and shows progress ("2 of 3 rows"). Odds behind a small "Odds" line: 55, 32, 13 %, "Epic for sure within 7", no repeats until a rarity is complete.
Mastery steps give a small show on the bench, 1.2 s: he throws his tool up and catches it, one word. Step 3 puts the outfit on, step 5 a thin gold rim light and a figurine on the shelf.

## Contracts
`view.lead`, `view.helpers`, `view.egg`, `engine.hatch()`, `engine.bring(id, slot)`, roster and mastery from `src/buddy/`. Sounds `eggLand eggCrack buddyHatch buddyCall buddyEquip`. `buddyPortrait(id, px)` exported for goals, road and title; from `buddy/<id>_still`.
`skills` exports `openSkills(id?)`; the one line it needs in `drawers.ts` is yours to put in: `skills: { stone?: SkillId }` in the open options.
`renderer.ts` belongs to `break-rare` in this batch: your stage layer uses the existing `addLayer` hooks and needs no change there.

## Look at, to judge
Ten minutes of play at places 1 and 8: is the rock still the first thing seen? All five hatchings on film. The page with one buddy, nine and seventeen.

## If time runs short
Leave out helpers' idle life, then figurines. Never leave out hatching scenes and the page.

## Files
- Yours: src/ui/dock.ts (the Buddy card's tap only), src/render/buddyArt.ts, src/render/buddyStage.ts, src/render/buddyProps.ts, src/buddy/stage.ts (new), src/buddy/hatch.ts (new), src/ui/sheetBuddies.ts, src/ui/buddies.css (new), tests/buddies.test.ts, tests/e2e/buddies.spec.ts (new)
- Yours in this batch, shared later: `src/shared/types.ts`, `src/game/engine.ts`, `src/game/balance.ts`, `src/game/debugHook.ts`, `src/data/rewards.ts`, `src/main.ts`, `src/ui/hud.ts`, `src/ui/chrome.css`, `src/ui/drawers.ts`, `src/ui/objective.ts`, `src/ui/celebrate.ts`. Small edits, keep what others wrote.
- Not yours in this batch: break-rare: renderer.ts; skills: kit, styles.css, geode.spec.ts; icons-a: icons.ts.
- Beside you work: skills, break-rare, scenes-forge, buddies-b, icons-a. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-buddy-home --emptyOutDir
E2E_PORT=4349 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.

## Added after a player critic saw the old hatching (half B; replaces what the text above says differently)
1. No cut edges: every buddy is fitted to the widest extent of its cheer pose (at most 86 % of the width with raised arms, scale worked out per module). Glow and rays fade to zero before the canvas edge, or the canvas fills the whole upper panel. Check all modules in the cheer pose at 320x568 and 390x745, and add a test for edge pixels.
2. The egg is the hero: it flies from the nest to the stage, rocks, cracks, opens, and the buddy comes out by its module's own scene. Never an empty podium. The first egg is the emotional high point of the early game.
3. Words afterwards: big, what the buddy does now ("Brings chests sooner"); a small chip "0 of 100 rocks together". Buttons "Take him to the bench" and "Later". Never the word "lead" in the interface, on the page either. The rarity chip in its rarity colour.
4. Confetti starts from the screen edges and never lies over the prize, 320x568 above all.

## Added after a critic saw the first five on the bench (half A; item 3 for both halves)
1. The generic "pick" prop of src/render/buddyArt.ts is never drawn over a buddy's own tool, and litPose's multiply layer and ink line go, also for the old still pictures in the fallback (they already have a keyline).
2. In src/buddy/draw.ts a part with when 'effect' is drawn only while a trick runs (show.trick defined), faded in and out over its first and last 0.12 s. The leading chat makes the same small change in draw.ts and types.ts, so keep it minimal.
3. Never preload all of 'buddy/': only the parts of the buddies on the bench; the page and the hatching load theirs and release them afterwards.
4. An old save that had three buddies on the bench still has three: one ahead, two beside. Check it with a real old save.

**Time: everything ends at 04:30 UTC, fixers finish by 04:10. Be lean.**
