# sweep-smooth: Revision: smooth, small, and safe for old saves

Batch B10. Light on the machine. Builds on: smooth, wire, break. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 6 and 14 for this job, then this.

**Goal.** Measure the whole finished game against its budgets, remove every stall, and prove that old saves, missing files and long evenings do no harm.

**What the player feels:** it never catches, it starts at once, and everything they owned is there.

## Why
`smooth` cleaned the bench in the first batch. Since then nine batches have added scenes, layers and files. The player's words were: fix lag, stutter and frame drops.

## 1. Frames
- Extend `paint-budget.spec.ts` to every moving screen: bench of a late save at all nine places 4 screens of paint, break 6, fever 4, film and title 4, Titan 3, vault scene 3, hatching 3, pages 0 when nothing moves. Find the worst frame of each and bring it under its number.
- Trace with the processor slowed four times: Play to 4 s later, the first strike, first Mythic, first vault opening, first fight, opening each page, travel. No task over 30 ms of thread time after the title; opening a page 16 ms, an action on it 8 ms.
- `break-cost.spec.ts`: zero canvases, zero `getImageData` and zero layout reads in a break, a fight, a scene, with a worn Primordial and three buddies. Every module that draws is known to `rehearse()`: check the list by code, not by luck.
- An hour of play on a fast clock: decoded pictures under 120 MB, canvases under 45 MB at every stop, no growth from round to round. Listeners and timers after opening and closing each page 20 times: the same number.

## 2. Bytes and files
Print and keep in the build: number of files (480), total (60 MB the aim, 72 MB the limit), `index.html` (6 MB), the twenty largest packs. Look for pictures nobody reads any more, doubles, cues without an event, code that is never reached: remove them. From an empty cache on a slow line (4 Mbit/s, 150 ms) the title stands in under 4 s and the first strike is possible without waiting for art.

## 3. Old saves
Build a folder of saves in the tests: new, early, mid, late, one from each earlier version you can read out of the sanitise rules and `tests/storage.test.ts`, one with every hole and wrong type, one with 300 keys, one with full shelves and all medals, one past level 60, one in the middle of a dig, of a pass season and with an unseen vault prize.
- Load, play ten minutes, save, load. Print what each owned before and after: nothing may be smaller, no prize paid twice, no introduction of a thing already known, no picture missing.
- Merge every pair, in both orders, and twice: the same result, nothing twice (`cloud.ts`).
- The day changes, the clock goes back, two tabs are open, storage is full or forbidden: play goes on.

## 4. Missing things
All of `art/` blocked; all of `audio/` blocked; each pack alone 5 s late; `decode()` refused; sound context refused. Every screen, one fight, one opening, one hatching, one dig each time: playable, no error in the console, nothing empty where a button should be.

## 5. Numbers of the game
Run pacing on three seeds with everything in: best lead buddy, forging, Fortune stars, restless Titan, eggs, chapters. Windows hold, 26 to 31 keys an hour, no five minutes without a prize. If place 8 opens too early, lower the largest new bonus and say which. Never move a window.

## How to work
Measure all five first (20 minutes) and write `S/sweep-smooth/list.txt`, worst first. Then repair causes, one at a time, measuring again after each. Read `S/sweep-smooth/wishes.txt` from the other sweeps every ten minutes.

## Look at, to judge
One table: moment, budget, before, after. Say plainly what was not measured: no number here comes from a real iPhone.

## If time runs short
Old saves, break and Play, missing files, memory, bytes, the rest.

## Files
- Yours: src/render/ (without bg*.ts apart from bgChips.ts), src/game/, src/save/, src/audio/, src/shared/ (without layout.ts), src/main.ts, src/pass/model.ts, src/dig/model.ts, src/titan/duel.ts, model.ts, save.ts, src/buddy/ (without cast/), src/vault/model.ts, skinArt.ts, skinFx.ts, vite.art.ts, vite.config.ts
- Yours: tests/*.test.ts (without css-scope and bgPlace), tests/pacing.ts, tests/e2e/break-cost.spec.ts, tests/e2e/paint-budget.spec.ts, tests/e2e/saves.spec.ts (new)
- Not yours in this batch: sweep-fit: src/ui/, all css, the ui*.ts files, src/shared/layout.ts, css-scope.test.ts, layout-gate.spec.ts, geode.spec.ts; sweep-look: src/assets/, art/, skins/, bodies/, cast/; world-b: src/render/bg*.ts, palettes.ts, src/data/catalog.ts.
- Beside you work: sweep-fit, sweep-look, world-b. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-sweep-smooth --emptyOutDir
E2E_PORT=4393 npx playwright test break-cost paint-budget saves
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
