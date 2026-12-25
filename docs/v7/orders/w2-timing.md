# Work order W2 `timing`: a skill that grows, and a Re-cut worth sweating over

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; `/tmp/claude-0/s/834942362517/scratchpad/v7/orders/w2-feel-contract.md`
(shared types, stubs and file ownership: already in the code); then in
`/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`: in `# audit:feel` (line 764) "The timing test never
changes, so there is no skill to grow" and "Re-cut is the same flat dial every time, and the result
barely shows"; in `# audit:first20` "Aiming gets easier over time, never harder". Strips:
`audit/coreloop/rc.png`.

## Goal
The game has one skill, and it never changes: the green is always dead centre and upgrades make it
wider, so a simulated player lands 28 Perfects in a row by tapping near the middle. Give the meter
patterns that are shown before the needle moves, pay more for the harder ones, and make the Re-cut a
real push-your-luck decision with stakes the player can read.

## Files you own
- `src/game/pattern.ts` (stub exists: fill it in), `src/game/timingBar.ts`
- `src/render/fxRecut.ts` (new stage layer through `src/render/layers.ts`)
- `src/ui/dock.ts`: the Sell or Re-cut panel; its rules in `src/ui/chrome.css`
- Seams (contract table): `engine.ts` `refreshZones`, `resolveDial`, `startRecut`, `sellOffer`, and
  the new `recutBank`; `balance.ts` `zonesFor`, `gradeForNeedle`, `needleSpeed`, `RECUT_*`; removal
  of the old `recut-*` cases in `fxCelebrations.ts`; `tests/pacing.ts` so the bot aims at
  `zones.center`.
Not yours: the break, Gold Fever, the streak badge, `layout.ts`.

## 1. Needle patterns (`pattern.ts`, `timingBar.ts`)
| Pattern | Where | What the player sees | Pays |
|---|---|---|---|
| `plain` | every rock at place 1; most rocks elsewhere | today's meter | x1 |
| `offset` | from place 2, about one rock in four | the whole green block sits off centre, anywhere from 0.28 to 0.72 | x1.25 |
| `twin` | every twin rock | two greens, each 0.6 of the normal width, at about 0.3 and 0.7; either counts | x1.5 |
| `drift` | from place 5, about one rock in six | the green slides slowly left and right (0.12 either way, one swing in 4 s) | x1.5 |
| `shrink` | the last hit of a Mega | the green narrows by 30% over 2 s, then holds | x2 |
- The pattern is rolled at spawn (`rollPattern`, from the rock's seed so a reload shows the same) and
  the meter shows it the moment the rock lands, before the needle starts, with the pay figure in a
  small tag on the meter ("x1.25"). The tutorial rocks and the first 20 cracks of a save are plain.
- `applyPattern` moves `zones.center` and sets `zones.second`; `gradeForNeedle` measures from them.
  Jackpot, Perfect and Good widths keep their upgrades: patterns move the target, they do not shrink
  what the player bought (except `shrink`, which says so).
- `needleSpeedFor(tier, streakStep)`: today's speed per place, plus 3% per streak step reached
  (`view.streakStep`, published by another builder; 0 until then).
- The Miss assist (`MISS_ASSIST_*`) and Gold Fever's wide zone still work on every pattern.
- Drawing: the meter must make the target obvious at a glance at 320 px wide: the green block keeps
  its look and moves as one piece with its jackpot core; a twin shows two blocks; a drifting block
  has a small arrow pair. Nothing new is allocated per frame.
- Income: the patterns pay more and are harder. With the bot aiming at `zones.center` with its usual
  error, the pacing suite must stay inside its windows; report the change in coins an hour. If it is
  above +5%, lower the shares, not the bonuses.

## 2. Re-cut as push-your-luck (`engine.ts` seams, `dock.ts` panel, `fxRecut.ts`)
- The offer shows real stakes on the buttons: "Sell 1,988" and "Re-cut: win 4,970 or keep 994". The
  Re-cut button is the strongest colour on the panel, dark text on a bright fill, with one gentle
  pulse. The panel must not cut the menu icons or leave badges floating on its edge (layout finding
  "The Sell / Re-cut panel cuts off the tops of the menu icons").
- Up to three cuts. Cut 1 as today (win x2.5). After a win the panel offers "Bank 4,970" or "Cut
  again: win 7,950 or keep 994": cut 2 multiplies by a further 1.6 with the green at 75% and the dial
  25% faster; cut 3 by a further 1.6 with the green at 56% and the dial 56% faster. A miss at any cut
  ends it and pays half of the ORIGINAL value, never less. Doing nothing banks when the bar runs out.
  Put the numbers in `balance.ts` (`RECUT_STEPS`) and show in your report the expected value of each
  cut for a player who hits the first window 70% of the time: cut 2 should be about even, cut 3 a
  true gamble.
- The result is seen on the crystal: a win visibly cuts it (facets sharpen, glow grows, it gets a
  little bigger at each cut), a miss chips a corner off and shows the amount lost in red where the
  value was; the word is "Chipped" in a readable colour, not grey. The wallet moves only when the
  coins land (the `break-show` builder owns that; you emit `payout` as today).
- `records.bestRecut` keeps the largest banked value; a new best gets a stamp.
- Events: `recut-again` when a second or third cut is offered, `recut-result` with `cut` and `final`.

## How it must feel
The meter asks a slightly different question every few rocks, and answers it fairly: what you see is
what is scored. The Re-cut makes the hand hover: the bigger number is right there.

## How to check
- `npx tsc --noEmit`, `npx vitest run` with new unit tests: grades on each pattern at the centre, at
  each edge and just outside; twin accepts either green; the same seed gives the same pattern;
  place 1 and the first 20 cracks are always plain; the three-cut ladder pays exactly the stated
  amounts; a miss never pays under half the original; banking and timing out.
- Pacing suite inside its windows, with the income change reported.
- Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-timing`; pictures of each pattern on the meter at
  390 x 745 and 320 x 568, and strips of a three-cut win, a miss on cut 2, and a bank; the panel at
  all seven sizes.

## Report
Final numbers and the expected values; pacing before and after; pictures; lines for the lead; cue
names you want from the `sound` builder; what you would still change.
