# Smoothness, size and old saves (sweep-smooth)

What was measured, on a cloud machine without a graphics card: no real phone. Paint is counted in screens (area painted
in one frame divided by the area of the stage), usual / worst.

| Moment | Budget | Before | After |
|---|---|---|---|
| Decoded pictures on the title | 120 MB | 130 | 75 |
| Decoded pictures with the vault, the shop open | 120 MB | 206, 237 | 64, 95 |
| Painted canvases, 18 to 20 rocks through several places, screen of density 2 | 45 MB | 72 | 40 at rest, up to 49 in play |
| Radiant Mega break | 6 | 6.0 | 5.6 / 5.6 |
| Longest task, vault opens | none set | 168 ms | 60 ms |
| Longest task, hammer shop opens | none set | 149 ms | 54 ms |
| Longest task, crystal shelf opens | none set | 105 ms | 97 ms |
| Slow line (4 Mbit/s), title shows | 4 s | 4.0 | 3.8 |
| Bench of a late save, nine places | 4 | - | 2.9 to 3.5 |
| Opening of a Primordial (Dawnbreaker) | 3 | - / 7.1 | 3.9 / 5.0 |

The canvas figures are from one run each, and the game had lowered its own sharpness to 1.25 by the end of the last one: at full
sharpness expect more. Task times are single runs too, at normal speed of the machine.

## How it works now
- `benchArt.ts` says which pictures the bench holds. A place that was left goes after 40 s, what was painted from it after 12 s
  (`forgetBefore`). Every store of painted pictures that grows with places is a `SpriteCache`, never a bare Map.
- `sprites.ts`: `keep` a group when a screen opens, `release` it when it closes. A narrower name held by the touch of a button
  (`BEHIND` in `main.ts`) is released with its group.
- The lit rock is one picture (`litShell`); its plain copy is only asked for until the light lies on it.
- `skinFx.ts`: wide lights of a worn skin are copied from fields; a new one never pushes out one still in turn.
- `rehearsal.ts` plays the next break ahead on a silent canvas, a worn skin's habits too: whatever a break draws must be reached there.
- A picture that is mostly empty costs its whole box: draw the part with something in it (`drawTrimmed`, the strips of the great gate).
- `standin.ts` draws what a missing file would have shown.
- `warmSkin` in `skinArt.ts` draws a skin once through all it does before an opening, so its show mixes no light of its own.
- `hammerAside.ts`: beside a find of Rare or better a worn skin is darkened, smaller and aside (V5), painted on a canvas made while
  the bench is quiet. The special hammer's lights lie only behind a skin's head (V8). `underBlast` caps the wide light of a skin's
  burst and ends it after a quarter of a second (V9). A waiting rock carries two stars of light at most (`turnOf`, A2).

## Saves
- `src/save/merge.ts` joins two copies (account and device, two tabs). A prize the other copy has collected is marked in
  `roadExtra.elsewhere`, and the marks travel on to a third copy.
- `born` in the save is set when a game is begun over or loaded: of two tabs the newer game stands, and nothing is joined.
- Chests do not say whether they held a key. Joined copies then rather give one key too few than one twice.

## Open
- The crystal shelf: `withPicture` in `src/ui/shelfCase.ts` draws pictures that are loaded but not decoded, so all are decoded in one
  frame. Waiting for `ready.decode()` before `then(ready)` brought the longest task from 98 to about 20 ms in a trial.
- Openings of Legendary, Celestial and Primordial paint more than the 3 screens of the design. `paint-budget.spec.ts` holds each to
  what it needs today; lower those numbers when a scene gets cheaper. "Worst" there is the 99th percentile.
- `break-cost.spec.ts` allows up to 59 layout reads with a worn Primordial: all come from `measure` in `src/ui/hud.ts`.
- Not measured: a real phone, a whole Titan fight for memory, an hour of play in one piece (20 to 45 rocks were).

## The strike (paint under a hot streak)
- `lightSheet.ts`: soft light and mostly empty layers are cut into tiles once and blended only where they show. What lies behind the rock is left out: `rockHearts.ts` says how much of each rock is opaque. After a new picture in `src/assets/geode` run `python3 tools/v8/rock-hearts.py`; a rock missing from the table hides nothing and still looks right.
- The fire's light on wall and bench, the warmth of the room and the pool of lamp light are one sheet while a streak burns (`fxAura.ts`; `fire.light` tells the others to step back).
- The room is not painted under header and dock (`seen` in `bgScene.ts`). The clip already hid that part, so about 0.45 of the saving is work the graphics chip mostly skipped before.
- The colour of the room behind a find goes onto the kept picture of the room once it stands still.
- `paint-budget.spec.ts`, "sixty strikes in a row", keeps it so.
- Sixty strikes at place 5, medians in screens, before and after: plain rock at rest 4.0 and 2.4 (Megas counted in before, apart after), its strike 4.6 and 3.2; golden strike 5.3 and 4.1; perk 6.7 and 3.9. A Mega-Geode is still 3.2 at rest and 4.6 as it is struck.
- No new room is begun while a rock is open (`breaking` in `BackgroundView`). A header that changes its height still lays the stage out again: nothing in it may appear in the middle of a break.

## Round 3: layouts forced inside a frame, and the room at another sharpness

- `src/ui/stageBox.ts` keeps one measurement of the screen, the header and the dock, renewed by a ResizeObserver. Ask it, not
  `clientWidth` or `offsetHeight`, for anything that runs in a frame.
- The lesson and the tips look around ten times a second. They now do so as the next frame opens, before anything has been
  written to the page; what a card is placed by is measured when it comes up and twice after that.
- A purse number is measured with a canvas first; the page is only asked when it may not fit.
- When the governor changes the sharpness, the old room stays, stretched, until the new one has been painted in parts.
- Forced layouts and styles in frames, processor at a quarter of its speed. Early save, 45 s before and 30 s after: 239 (845 ms),
  then 12 (69 ms). New game, 35 s each: 422 to 445 (1405 to 1789 ms), then 338 to 343 (687 to 712 ms). What is left there is mostly
  the lesson's first look at a new card.
- Longest frame when the sharpness changes, four changes: 262, 344, 215, 229 ms, then 149, 213, 156, 168 ms. The largest part left is
  the front layer of the room (`splitNear`), still painted in one go.
- `tests/e2e/smooth.spec.ts` holds both.
- "Sixty strikes in a row" moves with luck: the rarity of the find decides what a strike paints. Forced, ten strikes each, median and
  dearest: Common 3.00 and 3.76, Rare 3.25 and 3.74, Epic 4.12 and 4.65, Mythic 4.39 and 4.56. "Plain" mixes them, so a run with
  many Epics can pass its 3.5. Perk now has twice as many strikes, at the same limits.
- Open point: a perk strike by its find, twelve each, median and dearest: Common 3.65 and 4.29, Rare 3.88 and 4.04, Epic 4.41 and
  4.65, Mythic 4.48 and 4.60. With an Epic or a Mythic it stands right at its limit of 4.5.
- Open point: the find in the test is still left to chance. Forcing it on every strike (Common and Rare, with Epic and Mythic in a
  row of their own at 4.5) was green three times in a row, but no Mega-Geode turned up any more, so their limits checked nothing.
  It was left out for that. Whoever takes it up should force a few Mega-Geodes as well.
