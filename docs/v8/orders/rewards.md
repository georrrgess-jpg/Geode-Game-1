# rewards: Moments between: level up, arrival, chapter, prestige

Batch B7. Light on the machine. Builds on: kit, journey, chest-gifts, upgrades. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4, 5 and 7 for this job, then this.

**Goal.** Give every big step its own short, handsome scene in the shared frame, and cut everything that only repeats.

**What the player feels:** when something big happens it is big; when it is small it is over before I look up.

## Measured today
- Level up is shown twice or three times: toast, bench scene, "tap your badge", then a full screen for a small prize.
- A level 18 to 19 shows "WORKSHOP UPGRADED" with a sunlit room that never appears: only the bench top changes.
- Unlock chips come in two rows and pushed the button off the screen (fixed by `kit`; keep it fixed). Slam-in words started at 2.8 to 3 times their size.
- One claim a minute in the old game.

## Three weights
1. **Small** (a goal, a plain level, a crystal frame, a notch): never stops play. It happens where it belongs: on the bar, the badge, the shelf. At most 700 ms, sound at interface level.
2. **Middle** (new title, new bench, place star 4 and 5, chapter 3, hammer notch 5): 1.2 to 1.6 s over the bench, one word, no button; a tap goes on.
3. **Big** (level 10, 20 ..., new place, chapter 5, prestige, first Mythic of a place): a scene in `rewardFrame`, 2 to 4 s, skip at once, one button.
Write the table of all present `Reveal` kinds with their weight at the top of `celebrate.ts`; two or more waiting: one after another, never more than three; the rest is summed in one line.

## The scenes
- **Level up** (big at tens; middle at a new title): the badge drops onto an anvil, the smith's hammer strikes once, the new number stands in hot metal and cools to brass, 1.4 s; the motif C F G A on the four sparks. Under it at most three chips: what opened, picture and two words. Button: the first chip's action ("Open skills").
- **New title:** the badge gets its laurel, the name is engraved letter by letter. Level 60: the title's own entrance: the workshop's doors open and all owned buddies stand in line.
- **New bench** (4, 8, 13, 19, 25, later 47 and 57): at the **real place**: the stage canvas enlarged to 1.4 about the bench by a CSS transform (`renderer.ts` belongs to `places`), a cloth, a DOM picture over it, is pulled off from left to right in 900 ms, old one below, new one above; "New bench: Velvet and gold". Nothing covers the bench while it changes.
- **New place:** the travel scene ends on the bench; then one card: name 26 px, its picture, "Rocks pay 4 times more", "New here: the mole". Titan's shadow passes the window once.
- **Chapter:** 3 ticks: the trophy is set on the shelf behind the bench (from `'chapter-prize'`); 5: a page of the travel book is stamped with all five ticks, the hammer stand is built in three knocks, and the egg lands in the nest.
- **Place star:** the star flies into its island's plate in the strip; stars 1 to 3 small.
- **Crystal:** first find of an Epic or better only: handled by the break itself; here only "Row complete": the shelf's lamp goes on.
- **Prestige:** stays a rare, solemn thing: the coins turn to light and rise into one shard, 3 s; list what is kept before what is lost, in 16 px, button held for 1 s.
- Offline and welcome back: one line on the bar, no pop-up.

## Limits
CSS and canvas from pictures that exist (`rank/`, `workshop/`, `land/`, `chest/stage_table`, `kit/crest`); no new renders except by asking `places` in your report. At most 60 particles, light at most 35 %, 3 screens of paint, words through `slam()`.

## Contracts
`'chapter-prize'` and `'level-up'` events and `roadExtra` as they are; `landPrizes` from `chest-gifts`; `forceReveal(kind, { longest })` keeps working for all kinds: the gate depends on it. `hud.ts` is yours this batch: remove the toasts that repeat a scene.

## Look at, to judge
Ten simulated minutes at levels 3, 19 and 46: count the times play stops: at most two in ten minutes after the first quarter of an hour. Every kind, longest content, seven sizes, in motion.

## If time runs short
Level up, bench, place, chapter, the table of weights; prestige and level 60 last.

## Files
- Yours: src/ui/celebrate.ts, src/ui/celebrate.css, src/ui/rankUp.ts, src/ui/travel.ts, src/ui/travel.css, src/ui/scenes/ (new: level.ts, place.ts, chapter.ts, prestige.ts, crystal.ts), tests/e2e/layout-gate.spec.ts
- Yours in this batch, shared later: `src/shared/types.ts`, `src/game/engine.ts`, `src/main.ts`, `src/ui/hud.ts`, `src/ui/chrome.css`, `src/ui/drawers.ts`, `src/ui/objective.ts`, `src/ui/kit.ts, kit.css`, `src/styles.css`, `src/ui/celebrate.ts`, `tests/e2e/geode.spec.ts`. Small edits, keep what others wrote.
- Not yours in this batch: places: renderer.ts; sound-voices: sound.ts, cues.ts.
- Beside you work: sound-voices, places, titan-3, titan-4. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-rewards --emptyOutDir
E2E_PORT=4373 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
