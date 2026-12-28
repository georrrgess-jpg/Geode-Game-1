# break: The break itself, first part

Batch B1. Light on the machine. Builds on: kit, smooth. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 7 for this job, then this.

**Goal.** Let the player see the stone give way: contact first, shell second, crystal third, words off the rock; and make Common, Rare and Epic three different moments.

**What the player feels:** weight, a crack, a held breath, and then it opens. A thousand times a day, and it stays good.

## Measured today
- **The word covers the break on every strike.** JACKPOT! spans x 70 to 320 over the rock from +60 to +400 ms, exactly while the shell strains and bursts (`fxShowcase.ts` draws at `y - r * 0.42`; the shell holds 0.14, 0.22, 0.36, 0.60 s). Common, Rare and Epic show the same frames up to +400 ms.
- **The hit whites out the rock.** At +0 a white disc of 180 px, a dust ellipse over the meter and a pale veil on the whole stage; star, air wave, bench shock, force lines, 13 stones, dust, sparks and flash all start in one instant.
- **Five break styles read as one:** the crystal pops out over the shell 60 to 380 ms after the burst; room, shards, spikes and shaft are the same for all.
- **Common already has a crown of spikes** as tall as the rock, so Rare has nowhere to go.
- The streak pill is cut because instruments are drawn inside the camera push in `renderer.ts`. The payout pill (pinned at bar y - 35) lies on the find's name on every new find.

## What stands now (B0)
- `rehearse(name, step)` is in `src/render/rehearse.ts` (`import { rehearse } from './rehearse'`). The step gets `{ ctx, view, stage, layout, r, calm }`, runs once per waiting rock on a context without pixels, returns nothing and may be cut short and run again. It only asks for pictures cached by key and made with `makeCanvas()` of `geodeUtil.ts`.
- `src/ui/voice.ts` speaks for the DOM: `hud.ts` calls `voice.rockOpen()` from the view, so toasts and tips are gone while you draw. Your words stay on the canvas and do not use it.
- The slam word for traits is gone, and full-screen white is one DOM layer capped at 0.35. Bring neither back.
- "A break makes no canvas" still fails now and then in `break-cost.spec.ts`: a chip shade that was not rehearsed. Find it (`bgChips.ts`, `CHIP_SHADES`); the test must pass ten times running.

## Build
1. **Words.** Verdicts go to the news band y 126 to 172, at most 200 px wide, PERFECT 30 px, JACKPOT 34 px: pop in 80 ms, gone by +380. The rarity word takes the band from burst +150. Never two at once, never on the rock. GOOD has no word, only a small tick at the needle. Publish the boxes of all words on the canvas through `words()` of the renderer, in CSS px of the stage canvas (`wire` adds the type and `debug.words`).
2. **Order of drawing:** reset the transform before instruments, pills and words; the camera push holds only room, rock and particles. Pay pill bottom at y 352, find plate top at y 360, each in its own row.
3. **Contact.** 0 to 50 ms: hammer, rock squashed 12 %, one 44 px white star at the contact point, nothing else. 50 to 110: held, one crack line runs from the contact across the shell. From 110: ring outline 4 px at 45 % behind the rock, stones. No full-stage flash for Common and Rare. Light in front of the rock at most 0.5 r wide and 35 %. Dust stays under the bench line.
4. **Shell first.** The crystal waits until the shell has had its time alone (120, 180, 260 ms).
   | Style | What only it does |
   |---|---|
   | halves | the wedge opens like a book, both faces glint in turn |
   | lid | the cap flips once and lands behind; light rises from the bowl |
   | shatter | crazing for 160 ms, one still frame, pieces hang 120 ms, then fall |
   | peel | three strips curl down one after another, 90 ms apart |
   | spin | the rock turns 1.5 times while glowing seams spiral, slices fly off |
   Half as many spikes and shards as now; none for Common.
5. **Beats** in ms from impact (the design's table), written as data in `fxReveal.ts` so `break-rare` can add its columns:
   Common: contact 50, one white crack, burst 180, six stones, crystal rises to 0.9 r, plate only, coins 430.
   Rare: contact 60, two blue cracks race each other, burst 260, ten stones, one diamond ring, crystal 1.1 r with two points behind, "Rare" 26 px, coins 650.
   Epic: contact 80, a net of cracks glows in the crystal's colour while the rock lifts 10 px, burst 480 after 60 ms still, 200 ms at half speed, crystal 1.35 r turns once, five points grow one by one, "Epic" 32 px, coins 1,050, choice at 1,700.
6. **Coins** leave the crystal in an arc to the wallet, 6 to 12 of them, the total rolls in the pill; the pill never moves.
7. **Rehearse** every new picture through `rehearse(name, step)`; pieces stay inside 0.8 r above the rock and fade over the last 24 px under the header (Mega halves are cut by a hard line today).

**Do not change** `showTime()` or the time to the next rock in `find.ts` unless pacing passes on three seeds: `SPLIT_TIME` 1.45 s feeds straight into income. Show times are for the eye.

## Contracts
`stage` (same batch) owns every `bg*.ts`, `stageLight.ts` and the streak pill's layout; it exports `dim(level: number, ms: number): void` from `stageLight.ts` in its first ten minutes (new; `import * as stageLight`), your call for the dark: 1 is normal, 0.45 for an Epic.  You own `renderer.ts` this batch: `stage` sends you its one-line wishes, you put them in.
Export from `fxReveal.ts`: `BEATS: Record<Rarity, Beat>` and `registerFind(kind, painter)`.

## Look at, to judge
Film strips on a fake clock at 0, 50, 110, 180, 260, 340, 480, 600, 850, 1,050 ms for each rarity and style. Cover the colours (grey) and the text: three rarities and five styles must still be told apart. In the frame 180 ms after impact the crack must be visible in every one.

## If time runs short
Order: 1, 2, 3, 4 with halves, lid and shatter, 5. Peel and spin last.

## Files
- Yours: src/render/vfx.ts, src/render/fxReveal.ts, src/render/fxShowcase.ts, src/render/fxCelebrations.ts, src/render/fxBreak.ts, src/render/fxImpact.ts, src/render/fxGrade.ts, src/render/fxHeadline.ts, src/render/fxBanner.ts
- Yours: src/render/geodeRenderer.ts, src/render/geodeShell.ts, src/render/fxPay.ts, src/render/rehearsal.ts, src/render/rehearse.ts, src/render/bgChips.ts, tests/impact.test.ts, tests/e2e/break-cost.spec.ts, tests/e2e/paint-budget.spec.ts
- Yours in this batch, shared later: `src/render/renderer.ts`. Small edits, keep what others wrote.
- Not yours in this batch: wire: types.ts, engine.ts, balance.ts, debugHook.ts, storage.ts, cloud.ts, rewards.ts, main.ts, objective.ts, celebrate.ts, drawers.ts, sound.ts; stage: hud.ts, chrome.css, layout.ts, styles.css, kit, icons.ts, geode.spec.ts.
- Beside you work: wire, stage, titan-fight, furnace-art, intro-title. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-break --emptyOutDir
E2E_PORT=4338 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
