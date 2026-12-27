# titan-more: Reasons to come back to the Titans

Batch B8. Light on the machine. Builds on: titan-screen, wire, rewards. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 9 for this job, then this.

**Goal.** Make the Titans last: stars worth chasing, one restless Titan a day, the Titan run, and a hall that shows it all.

**What the player feels:** I beat him, but not cleanly. And today the Furnace is restless.

## Why
Before version 8 all 24 fights were nine minutes of boss in a ten hour game, and after the last first win `rankPrize` paid nothing, ever. The best result paid the same as a scrape. With eight different duels of a minute each there is something to master: show it.

## The hall (page "Titans", from the Journey's card and the bench)
```
header 56    Titans                                   "31 of 72 stars"   [x]
RESTLESS 96  today's restless Titan: head 72 px, "Restless today: coins for 3 minutes of work", Fight
GRID         two across, cards 171x108, gap 8, eight Titans: head from the sheet 76 px, name 16 px, plates I II III, nine star pips
             asleep: its black shape and "Wakes after 25 cracks at Frozen Cavern"
RUN 72       "Titan run", best count, opens at place 8
```
All of it fits one view at 390x745: 56 + 96 + four rows of 108 and gaps + 72. On smaller screens it scrolls with fixed heights.
Tap a card: the fight card of `titan-screen`, now with the three stars of the chosen stage and what each asks: "Win", "Three flames left", "Clean break".

## Stars
Per fight three, each once 10 gems, 72 in all. At 24, 48 and 72 stars: a chest; a gold frame for all trophies; at 72 the lantern burns in all eight colours for good (a look, no bonus). The won card shows which are new and which are open, with no words of blame.

## Restless Titan
One a day by local date from those awake, never yesterday's. First win of the day pays coins worth 3 minutes of the bench, other replays 1 minute (cap three paid replays a day, then honour only: "No more coins today"). No countdown, nothing lost by skipping. It does not count toward the first-win prizes.
Keep the income small: run pacing with one restless win a day of two hours; windows must hold.

## Titan run (from place 8, all eight awake)
All eight in order, one phase each (phase 2's deck at stage 2), one lantern of five flames, a flame back after every second Titan. Between them 1.5 s: the next one's shadow. About 4 minutes. Prize by count: coins worth 1 minute a Titan beaten, once a day in full, best count kept forever; the first full run 1 key and a special trophy.
`run.ts` is pure: takes duels from `createDuel({ from: 1, phases: 1 })`; if `duel.ts` lacks the option, add it there: it is yours. Leaving the app keeps the run paused; closing ends it with what was reached.

## Save
`titan` gains `stars: Record<tier, number>` (bits), `restlessDay`, `restlessPaid`, `runBest`, `runDay`. Defaults, sanitise, merge: bits joined, larger best, day fields from the newer. No prize twice from two copies.

## Bench and bar
A Titan that wakes borrows the bar for 6 s once (from `wire`). The bench's shadow at the window shows today's restless one from place 3 on, once a session, only while the rock is idle.

## Contracts
`titanPortrait`, `rig`, `DECKS`, `rankPrize` as they are; `landPrizes` for prizes; sounds from `sound-voices`; reveal frame from `kit`. Titans without a new body still work with the old picture.

## Look at, to judge
The hall with 0, 5 and 72 stars at all sizes. A run on film: no empty second. A list of what a day-ten player still finds here: is there a sentence that begins with "today I want to"?

## If time runs short
Hall, stars, restless; the run last, and only if it is finished in full: otherwise leave no trace of it.

## Files
- Yours: src/titan/duel.ts, src/titan/ui.ts, src/titan/uiHall.ts (new), src/titan/run.ts (new), src/titan/uiFight.ts, src/titan/titan.css, src/titan/model.ts, src/titan/data.ts, src/titan/save.ts, src/titan/types.ts, tests/titan.test.ts, tests/titanRun.test.ts (new), tests/e2e/titan.spec.ts
- Yours in this batch, shared later: `src/shared/types.ts`, `src/game/engine.ts`, `src/game/balance.ts`, `src/game/debugHook.ts`, `src/save/storage.ts`, `src/save/cloud.ts`, `src/main.ts`, `src/ui/hud.ts`, `src/ui/chrome.css`, `src/ui/drawers.ts`, `src/ui/objective.ts`, `src/ui/kit.ts, kit.css`, `src/styles.css`, `tests/e2e/geode.spec.ts`. Small edits, keep what others wrote.
- Not yours in this batch: dig-page: everything in src/dig/ except uiEntry.ts and uiArt.ts.
- Beside you work: titan-7, titan-8, skins-3, dig-page. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-titan-more --emptyOutDir
E2E_PORT=4377 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
