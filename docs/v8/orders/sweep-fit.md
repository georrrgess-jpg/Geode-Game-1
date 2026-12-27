# sweep-fit: Revision: nothing overlaps, nothing is cut, no list jumps

Batch B10. Light on the machine. Builds on: stage, kit, rewards. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4 and 14 for this job, then this.

**Goal.** Open every screen, sheet, card and pop-up of the finished game at every size, in motion and with its longest content, and repair every overlap, cut edge and moving scroll height.

**What the player feels:** nothing. They never think about it again. This has come back in every version until now: this time a machine watches it.

## Why
The player asked for three separate revisions: overlapping things, cut-off animations and pop-ups, and the "infinite scroll glitch" on every screen. All three were fixed before and came back, because only resting screens were looked at. You look at **motion**, and leave tests behind that keep looking.

## Revision 1: overlaps
1. `tests/e2e/overlap.spec.ts` (new): a scripted ten minutes on a fast clock at places 1, 5 and 8 with an early, a mid and a late save. On every fifth frame read the boxes of all DOM text and cards, `debug.words`, `stageRects()`, the crystal, the pay pill and the news band.
2. Two cards or two texts may never meet; nothing may stand in the rock's box while the needle runs; a toast never meets a sheet.
3. Force the bad moments together: level up with a Mythic, a Titan waking during a re-cut, an egg ready during Fever, a chest during a travel scene, an app coming back after a day.

## Revision 2: cut-offs
1. Every `Reveal` kind through `forceReveal(kind, { longest: true })`, every sheet, page, tab, card, odds list, fight card, hatching and all six vault scenes, a ten, a copy, forge and evolve, the recap of a dig and of a season.
2. For each: seven sizes and 390x660 (a phone with its bars showing). Step the animation in 60 ms slices. Any element with a `transform` whose painted box leaves its clipping parent by more than 1 px while it is over 5 % visible is a fault. Text: `scrollWidth <= clientWidth`, no ellipsis on a name.
3. On the canvas: particles, halves, banners and beams fade within 24 px of an edge, never end in a straight line. Judge on film strips, not by numbers.
4. Safe areas: an iPhone with a notch and a home bar (`env(safe-area-inset-*)`): header, action row and skip buttons keep 8 px from them.

## Revision 3: scrolling
1. `tests/e2e/scroll.spec.ts` (new): every element that can scroll, found by the test itself (`scrollHeight > clientHeight`), in every screen and tab. Walk down in steps of 90 px, up again, fling by touch, turn the phone in the middle, act on a row (collect, buy, learn, use, filter), then walk again.
2. `scrollHeight` stays the same to the pixel unless the content really changed, and then it changes once. The last item ends at most 24 px above the end: no scrolling into empty space. No sideways scroll on any page. `scrollTop` never moves by itself after an action.
3. No `content-visibility`, no endless animation inside a scroller that changes its size, no `position: sticky` that adds height. Grep for them and take them out.
4. A page behind a sheet does not move; the rubber band of iOS never shows an empty strip (`overscroll-behavior: contain`).

## How to work
List first, then fix: write all faults of a revision into `S/sweep-fit/faults.txt` with screen, size and picture, count them, fix the causes in the kit before the single cases, run again. Repeat until the list is empty twice in a row. Do not make things prettier: that is `sweep-look`.
A fault in a file of another sweep goes to that chat's file `S/sweep-look/wishes.txt` or `S/sweep-smooth/wishes.txt`, one line each.

## Look at, to judge
Three numbers for the report: faults found and faults left for overlaps, cut-offs and scrolling. Zero left, or each one named with its reason. The whole gate runs in under six minutes, a short form of it in ninety seconds.

## If time runs short
In this order: pop-ups in motion at 390x745 and 320x568, scroll test, overlap test, other sizes. Never leave out the tests: they are the reason this order exists.

## Files
- Yours: tests/e2e/overlap.spec.ts, tests/e2e/scroll.spec.ts (new), tests/e2e/layout-gate.spec.ts, tests/e2e/geode.spec.ts, tests/css-scope.test.ts
- Yours, for repairs only: src/ui/ (without icons.ts), src/styles.css, src/shared/layout.ts, and in src/vault, src/titan, src/dig, src/pass, src/intro the files named ui*.ts and *.css, src/vault/scenes/
- Not yours in this batch: sweep-smooth: src/render/ (without bg*.ts), src/game/, src/save/, src/audio/, src/main.ts, src/shared/types.ts; sweep-look: src/assets/ and art/ apart from what `world-b` names; world-b: src/render/bg*.ts, places, islands, benches.
- Beside you work: sweep-look, sweep-smooth, world-b. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-sweep-fit --emptyOutDir
E2E_PORT=4391 npx playwright test overlap scroll layout-gate geode
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
