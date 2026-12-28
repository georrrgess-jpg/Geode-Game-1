# Notes from titan-more
- The hall is `src/titan/uiHall.ts`, shown by `showHall()` in ui.ts; from anywhere: `openTitans()` in uiEntry.ts. A visit that began there returns there after a card or a fight.
- Today's restless Titan and the paid replays live in `titan` of the save (`restlessDay`, `restlessTier`, `restlessPaid`, `replays`); `starChest` says the chest for 24 stars is paid. Reading never writes: a crack or a fight does.
- `titan/head-1..8` are pictures of `titanPortrait`, so that the hall need not decode eight big sheets. A Titan whose head changes needs its picture made again.
- `titan-stars` (engine event) is the chest taken by hand; it only happens when two joined copies of a save reach 24 stars together. No sound or pop-up listens to it beyond the usual `chest-ready`.
- Pacing: the simulated player's windows are so tight that three coins a day already move a place across one. Restless pay (`MINUTE` in data.ts) is therefore half of a bench minute as a place opens; the whole of it opened place 6 up to six minutes early with 75 seconds counted for each win. The windows are chaotic: any small change of timing, even without pay, tips one or another of them by a hair.
- Not built: the Titan run, and the restless one's shadow at the bench window (render files are not of this order). The bar speaks of it once a visit instead.
- Taking the waiting star chest in the hall also sets off the bench's own burst (`chest-ready` in hud.ts) at the bench chest's place, over the restless one's row. To hold it back, skip that burst while the Titans screen is open.
