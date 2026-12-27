# dig-page: The Deep Dig in the new house

Batch B8. Light on the machine. Builds on: kit, wire, icons-a. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4 and 6 for this job, then this.

**Goal.** Bring the camp, the floor and the end of a dig into the warm workshop style, with one question and one button on each, without touching how it plays.

**What the player feels:** "How deep today?" One lamp, one big button, and the way down in front of me.

## Measured today
- The dig takes 39 % of a player's time (simulated, 30 hours) and is the only large screen no other order rebuilds: beside the new pages it would look like another game.
- The camp has a head, an art box, lanterns, three tabs, cards, a cart line, a perk line and the big button: eight blocks, three kinds of frame. Gear buttons fill up behind their own price, which section 2 forbids.
- 360 of 379 boss wins of the simulated player were on floor 5: the same climb again and again. `rules` offers "Start at floor 6" after three wins there: this screen must show it.
- The camp says that every boss pays keys. Since version 8 only the first three a day do, and floor 10 and deeper always.

## The camp, 390x745, one view
```
y0    header 56    Deep Dig                    [ore 1,240] [x]
y56   MOUTH 236    the mine's mouth, full width, warm lamp; five lanterns 34 px on a beam, lit or dark; "Deepest: floor 12" on a sign
y292  WAY 96       the shaft lying on its side: stops 5, 10, 15 ... with the boss's head 44 px and its prize 32 px; you are the pin
                   tap a stop: name, prize, "Starts here with 1 relic" if the cart can stop there
y396  TABS 44      Gear | Relics
y440  BODY 220     Gear: 2 across, card 171x104: picture 48, name 16 px, pips, price button 44; Relics: 6 across, cell 54, the picked one's text in one line above
y672  ACTION 60    "Dig, 1 lantern" green / "Go on, floor 7" green / "38 rocks to a lantern" slate with a bar 8 px under it
```
- "Depths" is no longer a tab: it is the WAY. The cart line goes into it. The perk of the hammer in the hand is one 13 px line under the action.
- At 320x568: mouth 150, way 84, gear one line shorter (price inside the card's foot). 844x390: mouth and way left, body and action right. Lists that need more room scroll inside BODY with fixed rows.
- Boss prizes in words: "Key: 2 left today" on floors under 10, "Always a key" from 10.

## The floor
Board, taps, timing and rules stay exactly as they are: 52 px cells, 105 ms between taps, the boss's own tells.
- Top row of 48 px: leave, "Floor 7", haul pill. Under it one 44 px line that is either the goal or the boss's bar; never both, and the board never moves.
- Swings: a leather strip with the number 26 px and a bar 8 px; at five or fewer the number turns ember and beats once per tap, no red screen.
- Bank and Go deeper: two buttons of equal size, gold (claim) and green (go), each with its own fact: "Keep 4,200" and "Floor 8, 21 swings left". No third thing beside them.
- Walls, tiles and bosses keep their pictures. Lay the warm light of section 2 over them with one baked picture per depth: key from the upper left, cool rim right.
- Relic draft: three cards 110 wide with picture 72, name 16 px, one line of 13 px; the pair with a relic already held is named: "With Magnet: ore comes to you".

## The end
One card in the reward frame (`rewardFrame`), 1.2 s to read: "Floor 9" 38 px, "Best: floor 12" or "New best", the haul landing as objects (`landPrizes`), what was lost below in one plain line and never in red, then **Dig again** (green, when a lantern is lit) and **Camp**.
One line of advice from the run: "3 more ore for the Lamp", tap opens that card. Not a list.

## Contracts
`engine.dig` and `DigView` as they are; key counts per day and the floor 6 start from `rules`; frost and lamp perks from `wire`. `page`, `tabs`, `button`, `meter`, `rewardFrame` from `kit`; icons from `icons-a` through `src/dig/uiArt.ts` (read only: `icons-b` works on it in the next batch). Sounds as today plus `tabTick`, `countUp`.

## Look at, to judge
Two seconds of the camp: "what is this and what would you tap?" At most 20 pieces of text with all gear cards. Camp, floor, boss, draft and both ends at all seven sizes with the longest texts. One whole dig on film: board and buttons never shift by a pixel.

## If time runs short
Camp, end, floor row, draft, light. Never leave out: one view, the true key words, fixed board.

## Files
- Yours: src/dig/ui.ts, src/dig/uiCamp.ts, src/dig/uiBoard.ts, src/dig/uiRecap.ts, src/dig/uiFx.ts, src/dig/dig.css, tests/e2e/dig.spec.ts (new)
- Not yours in this batch: src/dig/model.ts, data.ts, uiArt.ts, uiEntry.ts; titan-more: types.ts, engine.ts, balance.ts, debugHook.ts, storage.ts, cloud.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, kit, styles.css, geode.spec.ts.
- Beside you work: titan-more, titan-7, titan-8, skins-3. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-dig-page --emptyOutDir
E2E_PORT=4381 npx playwright test dig
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
