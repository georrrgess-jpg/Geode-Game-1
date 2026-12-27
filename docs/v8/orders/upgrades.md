# upgrades: Upgrades that show what they do

Batch B5. Light on the machine. Builds on: break, kit, wire. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4 and 6 for this job, then this.

**Goal.** Make buying Power, Fortune and Buddy a clear, satisfying half second, and turn the three upgrade sheets into one glance.

**What the player feels:** I pay, and I see the thing get stronger. Then I want the next one.

## Measured today
- In 180 ms a buy fires: card flash and shake, LEVEL 13! pill, "+8 coins per crack", "POWER UP! Level 13", two rings round the **rock**, motes, spinning hammer. The level is said twice, the gain text lies over the next card. By 350 ms all is gone. All three upgrades ring at the rock, so the thing you improved is not what you see.
- The sheet has 52 pieces of text; the level stands there three times, the gain twice; the milestone row is cut at the right and by the footer. Over the cap it prints "Level 22 / 20".
- Power 1 to 9 is +2 coins a buy, eight times in a row; the hammer looks the same until level 10. Late, "3.1M to 3.13M" for 750M.
- Coins and gems of a prize park on top of the word (320x568); stage beams end in a straight line.

## The buy, 650 ms, never blocks a swing
| ms | What |
|---|---|
| 0 | six coins fly from the wallet to the button (180 ms) |
| 120 | the card dips 3 px; the old number **rolls** to the new one in place, 140 to 149, green, 220 ms; its segment fills with a glint |
| 220 | one spark flies from the card to its owner on the bench |
| 380 | the owner answers. **Power:** the hammer lifts 14 px, a hot line runs down the head, one ring of 60 px at the hammer. **Fortune:** the seam of the waiting rock lights up in Rare blue for 200 ms and a clover-shaped glint crosses it. **Buddy:** he hops 12 px and swings once |

Buys within 400 ms of each other replay only the first beat and add up; hold the button to buy every 140 ms, faster after five. No words in the news band, nothing round the rock, gain text only in the card.
- Every fifth segment, 1.2 s: gems pop out of the segment and fly to the gem pill, which must be visible.
- **Small looks for early Power:** level 4 copper bands on the mallet, level 7 a glowing rune: two overlays drawn on the wood hammer (`hammerDesigns.ts`). The card shows the next look as a silhouette: "2 more".
- **New hammer form** (levels 10, 20, ...): the forge scene in the rendered hammer room (`hammer/shop_room`, `shop_stand`): the old one glows, the player taps three blows (or it plays in 2.2 s), the new one stands in the steam, turns once from its sheet, name slams in, "Take it". Skip at once.

## The sheet, a bottom sheet of 560 px (440 at 320x568)
```
stage 200    Power: the hammer from its sheet; Fortune: the rock with its seams; Buddy: the lead
name 20 px   "Power"  level pill "Level 34"
line 26 px   86 -> 116 coins a hit
strip 72     next prize: picture 52, "Level 40: +25% surge", ten pips, bar 8 px
button 60    Upgrade [coin] 1,600        (hold to repeat; from level 60 a small switch: 1 | to 100)
Details      Perfect and Jackpot pay, odds, all milestones: one card behind one line
```
- Power names its next surge, "+25% at level 100". Fortune: one odds bar of five colours, only the changed number moves. At level 31 its stars: "Star 3 of 10, Mythic +2%". Buddy at 20: the lead's portrait and mastery, "Open buddies".
- At a cap: plain text "Highest level", no button. Clamp: "Level 22, highest".
- Prestige and the workshop rows that live here move behind Details.

## Contracts
`BEATS` and pay pill are not yours. `buddyPortrait`, `hammerSheet` as they are. `celebrate.ts` (yours this batch): kinds `evolve`, `hammer`, `era` only; the others belong to `rewards` later. `balance.ts`: only the bulk price helper `priceTo(level)`; no price changes.

## Look at, to judge
A film strip of one buy of each kind with the text hidden: which upgrade was it? Ten fast buys: no pile of effects, number right at every frame. The sheet: at most 14 pieces of text.

## If time runs short
Leave out the copper band and rune, then hold to buy. Never leave out number roll and the owner's answer.

## Files
- Yours: src/ui/dock.ts (upgrade cards and the buy; the cards' look stays as `stage` made it), src/ui/sheetUpgrade.ts, src/ui/upgrade.css, src/render/fxCelebrations.ts, src/ui/upgradeShow.ts (new), src/ui/evolve.ts (new), src/render/fxGrade.ts, src/render/hammerDesigns.ts, tests/economy.test.ts, tests/e2e/upgrades.spec.ts (new)
- Yours in this batch, shared later: `src/game/balance.ts`, `src/ui/celebrate.ts`. Small edits, keep what others wrote.
- Not yours in this batch: journey: types.ts, engine.ts, rewards.ts, main.ts, hud.ts (one seam is yours: the bodies of `case 'upgrade'` and `case 'milestone'` in its `handle()`, two calls into `upgradeShow.ts`), chrome.css, drawers.ts, objective.ts, kit, styles.css, icons.ts, geode.spec.ts; vault-ten: renderer.ts.
- Beside you work: journey, vault-ten, titan-1, titan-2, journey-lands. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-upgrades --emptyOutDir
E2E_PORT=4361 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
