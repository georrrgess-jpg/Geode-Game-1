# Notes from the great finds (half A of break-rare)

- Engine times tried against tests/pacing.test.ts (36 of 36 before): a Mythic's choice at 2600 ms breaks 9, the next rock after a Radiant at 3300 ms breaks 5. Both stay as they were (about 2210 and 2760 ms).
- New file `src/render/fxMelt.ts` (the Golden's melting shell). `fxGold.ts` keeps the coins and the words.
- `fxMelt.ts`: the outline of the nine golden stones is a table of numbers (`STONES`), measured from `geode/<place>-golden`. Measure again if that art is rendered anew, or the melting gold will not fit the stone.
- `fxCelebrations.ts`: `onBreak` never sees a Mega, a Golden or a Radiant as such any more (`tamed` in `renderer.ts`), so its branches for them no longer run.
recut-fever -> dock.ts: the button on the cutting wheel should read "Cut": in the label line `view.recut ? 'STOP!'` becomes `view.recut ? 'Cut!'`. recutPanel.ts sets `data-cutting` and `data-cut-done` on .dock; recut.css greys the button and dims the cards with them.
recut-fever -> all: the wheel is drawn whole by fxRecut.ts; drawRecutDial() and dialRadius() in timingBar.ts have no caller left and can go. The renderer skips celebrate() for 'recut-result' and the sum over the rock while cutTells().
recut-fever: a stone won through all three cuts keeps its light 1.5 s (`RECUT_FULL_TIME`); pacing stays 36 of 36.
