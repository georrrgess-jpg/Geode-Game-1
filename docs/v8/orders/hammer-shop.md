# hammer-shop: The hammer page

Batch B2. Light on the machine. Builds on: hammers-a, wire, kit. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4 and 11 for this job, then this.

**Goal.** Rebuild the shop as one page without scrolling: a real hammer in a real room, all ten hammers on a rack, one button.

**What the player feels:** they walk into a warm room, a great hammer stands in the light, and they turn it with a finger.

## Measured today
- The hammer is the smallest thing in its own shop: stage 268 px high, hammer 180; at 320x568 it is 85 px with its head behind the chips. Ten hammers need 918 px of list and 240 show.
- The same facts stand three times ("+20% Perfect zone" on a seal, beside the button, in the list). "Equipped" is a pill and also a dead button of 123x52. "Outer space" means nothing in play.
- Brick is flat 45 px rectangles, the arch runs under the top rail, the anvil's foot is hidden, at 320 the arch sits at y 0.
- Each arrow tap throws away and rebuilds about 220 nodes: 135 to 357 ms. After 2,000 gems the film shows a cartoon anvil and a grey box hammer for 2.95 s before the real one.

## The page, 390x745, no scrolling
```
y0    header 56   Hammers                          [gem 9,000] [x]
y56   STAGE 300   rendered room, full width
                  hammer 230 tall, centred, head at y 80, grip at y 310, standing in the brass stand
y356  NAME 34     Cosmic Breaker, 26 px            forge notches I II III (tap: mastery card)
y390  FACTS 74    two lines, 24 px icon + 16 px text, no boxes
                  [coin] +50% coins     [target] +20% Perfect zone
                  [star] Comet strike: every 8 Perfects, 10% extra pay
y464  RACK 184    5 x 2 cells, 70 x 88, gap 6: all ten hammers at once
y656  ACTION 60   358 wide
```
320x568: header 48, stage 212 (hammer 165), name 28, facts 54, rack 2 x 56 + 6, action 48. Landscape: stage 50 %, the rest at its right. 1280x800: the page keeps the cabinet's width.

## Action button, one of
- `Equip` green. `Buy [gem] 2,000` green. `Forge step 2 [gem] 2,500` green when it is in the hand and can be forged.
- `1,860 more gems` slate, tap opens one line "Gems come from Jackpots and goals" with Go to Goals. `Reach Deep Dig floor 5` slate, opens the dig.
- In the hand and nothing to forge: no button, plain text "In your hand" with a tick, 16 px.

## Stage
- Room, stand and lamp from `hammers-a`: `shop_room` full width, crop from the sides on narrow screens and never at the stand; hammer drawn from its sheet at rest frame 8; stand in front of the grip.
- **Turn:** at rest it sways +-6 degrees over 5 s; a finger drags through all 16 frames, let go and it swings back in 420 ms. 12 frames a second, blend neighbouring frames for 40 ms. A swipe over 60 px goes to the next hammer. At most two sheets decoded; load the neighbours when idle. No sheet yet: the still with a 4 degree tilt.
- One lamp overlay tinted per hammer by opacity. Two slow dust motes per second. Nothing else moves.
- **Pick:** old hammer slides 60 px and fades 120 ms, new one drops 24 px, settles in 220 ms, the stand rings, a puff of dust. Only text and one cell are patched: keep all nodes, budget 8 ms.
- **Equip:** it is struck on the stand (300 ms), a tick lands in its cell, the bench hammer changes behind.

## Rack
Hammer 60 px standing in a notch of real wood. Owned: full colour. In the hand: 3 px green ring and an 18 px tick. For sale: full colour, gem price 13 px under it. Dig hammers: "Floor 5". Selected: the cell lifts 6 px and glows warm. Never a lock, never dimmed: a price says it already.
The first cell is the trusty hammer: one line "Becomes Iron Pick at Power 10", tap for its five looks in a small card.

## Mastery and forge card
Tap on the notches: a card of 260 px: "Used for 1,240 rocks", next notch, and the three forge steps as three small pictures of the parts they add, each "+1% coins while held", price at the next one. The old five hammer mastery stars are now five **notches**, +2 % each as before.

## Buying and forging (`forge.ts`)
Buy, 2.4 s, skippable at once: gems fly to the stand 400 ms; the room dims to 35 %; the real hammer rises out of molten light in the rendered room 700 ms; two strikes with its own element; the name slams in from 1.6; it ends on "Equip". The drawn blacksmith goes. Reduced motion: cross-fade.
Forge step, 1.6 s: the hammer lies on the anvil, three blows, the new part glows from white to its real colour, one line "+1% coins". Until `hammers-b` has the forged pictures, show the notch lighting up.

## Contracts
`engine.forge(id)`, `view.forge`, prices in `src/game/forging.ts`; `hammerSheet(id)` and `STAND` in `hammerSheets.ts` (read only: `hammers-b` adds to it beside you); page and buttons from `kit.ts`. Sounds `tabTick`, `buy`, `hammerForged`, `countUp`.

## Look at, to judge
Stranger's test: 2 seconds, then "what is this and what would you tap?" The page at all seven sizes with a new, a mid and a late save; count text pieces: at most 18 with ten prices. Drag film of 16 frames: does it look solid?

## If time runs short
Leave out the forge film, then the dust. Never leave out the rack on one page and the finger turn.

## Files
- Yours: src/ui/sheetShop.ts, src/ui/shop.css, src/ui/forge.ts, tests/e2e/hammers.spec.ts (new)
- Yours in this batch, shared later: `src/ui/kit.ts, kit.css`, `src/ui/drawers.ts`, `src/styles.css`, `src/ui/icons.ts`, `src/ui/celebrate.ts`, `tests/e2e/geode.spec.ts`. Small edits, keep what others wrote.
- Not yours in this batch: titan-screen: types.ts, engine.ts, debugHook.ts, storage.ts, cloud.ts, main.ts, objective.ts; vault-front: renderer.ts, hud.ts, chrome.css.
- Beside you work: titan-screen, vault-front, hammers-b, skins-1, buddies-a. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-hammer-shop --emptyOutDir
E2E_PORT=4342 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
