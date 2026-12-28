# Notes from the great finds (half A of break-rare)

- Engine: a Mythic's choice opens about 2210 ms after the impact; the order wants 2600. Its story is told by 2100, so another 390 ms would only let it breathe.
- Engine: after a Radiant the next rock comes about 2760 ms after the impact; the order wants 3300.
- New file `src/render/fxMelt.ts` (the Golden's melting shell). `fxGold.ts` keeps the coins and the words.
- `fxMelt.ts`: the outline of the nine golden stones is a table of numbers (`STONES`), measured from `geode/<place>-golden`. Measure again if that art is rendered anew, or the melting gold will not fit the stone.
- `fxCelebrations.ts`: `onBreak` never sees a Mega, a Golden or a Radiant as such any more (`tamed` in `renderer.ts`), so its branches for them no longer run.
recut-fever -> dock.ts: the button on the cutting wheel should read "Cut": in the label line `view.recut ? 'STOP!'` becomes `view.recut ? 'Cut!'`. recutPanel.ts sets `data-cutting` and `data-cut-done` on .dock; recut.css greys the button and dims the cards with them.
recut-fever -> all: the wheel is drawn whole by fxRecut.ts; drawRecutDial() and dialRadius() in timingBar.ts have no caller left and can go. The renderer skips celebrate() for 'recut-result' and the sum over the rock while cutTells().
recut-fever -> engine/balance: RECUT_RESULT_TIME is 1.0 s, so the third cut's light (planned 1.4 s) is cut by the next rock. For a won third cut use 1.5 s: `dial.resultT >= (cutsMade >= B.RECUT_STEPS.length ? 1.5 : B.RECUT_RESULT_TIME)`, after a pacing run.
