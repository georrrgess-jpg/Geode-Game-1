# Work order W2 `break-show`: the break is the product

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; `/tmp/claude-0/s/834942362517/scratchpad/v7/orders/w2-feel-contract.md`
(the shared types, stubs and file ownership: it is already in the code); then in
`/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md` the section `# audit:feel` (line 764) in full, and in
`# audit:first20` "The collection hook promised on the title screen is never paid off". The frame
strips are in `/tmp/claude-0/s/834942362517/scratchpad/v7/audit/coreloop/` (`common.png`, `mythic.png`, `epic.png`,
`golden.png`, `t2.png`, `hi.png`, `traits.png`): look at them before reading code.

## Goal
A player cracks a rock every four seconds for hours. Today that moment runs in the wrong order (the
wallet fills before the crystal is seen), repeats itself exactly (same pose, same halves, same white
star), shows its greatest finds twice and smaller the second time, and floods the screen purple.
Make every break a small show with a clear order, real variety and one true peak:
**strike, hush, burst, crystal, name, coins fly, wallet counts.** Wave 1 made breaks cheap to draw;
keep them cheap (nothing created between impact and +1.6 s, the counter in `__GEODE_DEBUG__.perf`).

## Files you own
- `src/game/find.ts` (stub exists: fill it in)
- `src/render/renderer.ts`, `fxReveal.ts`, `fxBreak.ts`, `fxShowcase.ts`, `fxCelebrations.ts`,
  `fxHeadline.ts`, `fxRarity.ts`, `fxAtmosphere.ts`, `geodeRenderer.ts`, `geodeSprites.ts`, `vfx.ts`,
  `crystalArt.ts`
- Seams (see the contract table): `engine.ts` `finalImpact`, `collect` and the offer timing
  (`OFFER_REVEAL_SECONDS`); `balance.ts` `SPLIT_TIME`, `FEVER_SPLIT_TIME`; `hud.ts` the coin and gem
  pill roll (about line 606); `src/vault/uiEntry.ts` `arrive()`.
Not yours: `timingBar.ts`, `dock.ts`, `layout.ts`, `hammerSwing.ts`, the `bg*.ts` files, the layer
files of the other feel builders (`fxFrenzy`, `fxMega`, `fxStreak`, `fxRecut`).

## What to build, in this order
1. **Coins count as they land.** For crack, sell and re-cut payouts the HUD holds back the paid
   amount and releases it in shares as each flying coin arrives (`vfx` already reports arrivals);
   the pill pops and a rising tick plays per coin; the last coin snaps to the true total. If the
   player strikes the next rock first, flush what is left in 0.15 s. The engine's balance is always
   the truth: only the shown number waits. The payout word counts up from 0 over 0.35 s and sits at
   the crystal's foot, where the coins start, never in the top band. Gems the same.
2. **One beat for a great find** (Epic, Mythic, Golden, any first find of Rare or better). During the
   hold the room dims and the sound drops. On the break the crystal itself comes toward the camera
   to about 1.25 times its stage size, rays and the rarity word slam in at 0.15 s, the name at 0.5 s;
   then it settles on the stand. It is never shown a second time and never smaller. `showTime()` in
   `find.ts` returns how long that takes (about 1.3 s Epic, 2.0 s Mythic, 2.3 s Golden; a tap brings
   it forward) and the Sell or Re-cut panel and its clock start only after it. A spawning rock
   cancels any card at once: nothing may ever cover a live rock. The find plate hides while a card
   shows; a golden rock gets a gold plate reading "Golden x5" and the crystal name.
3. **Five break styles** from `look.breakStyle`: clean halves; the top pops off like a lid; shatter
   to rubble; a slow peel; and a spin split that only a Jackpot can roll. `rollLook` picks by seed
   (and grade for the spin). Each must read differently in a 100 px thumbnail of its middle frame.
4. **No two rocks alike.** `rollLook` gives mirror, tilt up to 8 degrees, scale 0.9 to 1.12 and a
   small hue shift; `geodeRenderer` applies them to the whole rock (shell, cracks, glints, halves) so
   nothing drifts out of register. The contact shadow and the stand stay put.
5. **Size and quality.** `rollFind` rolls a weight in grams and a quality: Small 60%, Fine 28%, Huge
   10%, Flawless 2% (a Perfect moves 5 points and a Jackpot 10 points from Small to the three better
   ones). Drawn size 0.85, 1.0, 1.15, 1.3; glow and glints grow with it. `findMult` pays x0.94, x1.0,
   x1.25, x1.6 (the average stays at about today's pay: show the arithmetic in your report). The
   plate reads "412 g, Huge" and stamps NEW BEST when `isBest`. The fixed white star over every find
   goes; a Flawless find alone gets a star burst.
6. **Rarity jump.** `disguise(rand, rarity)`: of the rocks whose true rarity is Rare or better, about
   one in three shows a shell one step lower (a Rare looks Common, a Mythic looks Epic). The true
   rarity and all odds are unchanged, decided at spawn and saved, so this is honest: say so in the
   Fortune help text line you hand the lead. On the break of a disguised rock the seam starts in the
   shown colour, the rock shudders, the light steps up with a rising note (hand the note names to the
   `sound` builder as event `split` with `jumpedFrom` set) and the word "Upgraded!" lands before the
   true rarity word.
7. **Epic without the purple flood.** For Epic the room goes deep navy and the rays take the
   crystal's own colour; purple stays on the small rarity badge and a thin rim. The streak's red mood
   fades to zero while any Epic or better find is on screen.
8. **Words you can read.** The grade word slams across the upper third of the rock at impact: from
   1.8x scale in 80 ms, solid saturated fill (green for Perfect, hot orange for Jackpot), 5 px dark
   outline, PERFECT 1.6x and JACKPOT 2x the size of GOOD, gone by 0.45 s, before the crystal rises.
   The top band keeps the place name only. (Wave 1 moved these words clear of the header; this
   replaces that placement.)
9. **Twin rocks show both.** Two crystals side by side at equal size, each on its own half of the
   shell; the plate splits into two names in their rarity colours; two payouts join into one total.
10. **First finds are paid off.** Every first find: a gold NEW stamp on the name and "3 / 48" beside
    it; the crystal shrinks and flies into the Crystals tab, which pops (about 0.7 s, no tap, no
    pop-up). Give the lead the one line `dock.ts` needs for the pop if it has no hook.
11. **Keys without words.** Key payouts fly as key icons to the VAULT button and flip its count with
    a "+3" inside the button's own badge, after the coins have landed. No floating "+1 key" text over
    the crystal or the streak badge.

## How it must feel
Fast for a Common (the whole thing inside 1.5 s, and a tap can always start the next rock), grand for
a Mythic, and never the same twice in a row. The eye is led once: rock, crystal, name, coins, wallet.

## How to check
- `npx tsc --noEmit`, `npx vitest run` (add unit tests for `find.ts`: quality shares, the average of
  `findMult`, disguise never changes the true rarity share, `isBest` and the saved record).
- The perf counter: 0 canvases and 0 readbacks between impact and +1.6 s for all five styles, a twin
  and a jump.
- Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-break`; with the strip scripts in `audit/coreloop/`
  take 66 ms strips of: a Common in each of the five styles, a Rare first find, an Epic, a Mythic, a
  Golden, a twin, a jump from Common to Rare and from Epic to Mythic, at 390 x 745; plus the Mythic
  at 320 x 568 and 844 x 390. In each strip check the order (no wallet movement before the first coin
  lands), that the crystal never appears twice, and that nothing covers a live rock.
- Thirty cracks in a row at place 2 as a sheet of middle frames (as `t2.png` was made): count how
  many look alike.

## Report
What is done of the eleven; the strips and the sheet; the `findMult` arithmetic; counter results;
lines you need in files you do not own; what you would still change after watching it.
