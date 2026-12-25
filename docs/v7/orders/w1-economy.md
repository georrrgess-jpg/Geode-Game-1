# Work order W1 `economy`: the next place is always close

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`. Then in `/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`:
all of `# audit:meta` (its first three findings and "Goals stop growing", "The hourly steps are dull
numbers", "Nothing to buy for 80 to 90 minutes") and in `# audit:first20` "Place 2 to place 3 takes
about 40 minutes" and "About 18 systems arrive by minute 4, then almost none until place 3". The
reviewer's instrumented simulator and its output are in
`/tmp/claude-0/s/834942362517/scratchpad/v7/audit/progression/` (`run.ts`, `simlog.ts`, `sweep.ts`, `gaps.ts`,
`out12.txt`): start from them.

## Goal
The player is at place 2, level 5, looking at a Map bar that says "1% saved, 3.45M to go". Place 3
costs 58 times place 2 and takes about 40 minutes of the same rock, with five of its six crystals
found in the first minute. That stretch is where people quit, and the player is in it now. Reshape
the curve so something new is always near, without renumbering anything and without touching saves.
Numbers and tables only: no new interface in this order.

## Files you own
- `src/data/catalog.ts`: only `unlockCost` and `baseValue` of the eight places.
- `src/game/balance.ts`, `src/data/rewards.ts`, `src/data/ranks.ts`.
- `tests/pacing.ts`, `tests/pacing.test.ts`, and the expectations in `tests/economy.test.ts`,
  `tests/rewards.test.ts`, `tests/v4.test.ts` that quote numbers you change (change only the quoted
  number or bound, and say why).
Not yours: `src/game/engine.ts` (another builder, `titan-core`, is adding seams there right now; if
you need an engine change, give the lead the exact lines), `src/titan/*`, `src/vault/*`, any UI.

## The target curve (average simulated player, seeds 12345, 777, 4242, all three inside)
| Place | Opens at (minutes) | Today |
|---|---|---|
| 2 | 8 to 12 | 8 to 12 |
| 3 | 21 to 26 | 35 to 50 |
| 4 | 50 to 64 | 78 to 108 |
| 5 | 98 to 125 | 150 to 198 |
| 6 | 175 to 220 | 240 to 300 |
| 7 | 310 to 380 | 360 to 450 |
| 8 | 540 to 660 (about ten hours, unchanged) | 540 to 660 |
- First two hours: no stretch longer than 4 minutes without an upgrade bought, a level, a goal, a
  chest, a new crystal or a new place. Whole run: no stretch with nothing affordable longer than 10
  minutes, and no stretch at the Power maximum longer than 10 minutes.
- Level 40 at about ten hours and level 60 after about a day stay as they are.
- A freer spender (buys every upgrade the moment it is affordable) must still reach place 3 inside 40
  minutes.

## What to do, in this order
1. **Make the test player realistic.** In `tests/pacing.ts` `shop()` it claims a crystal shelf as soon
   as it is full (+10% coins each; every real player does, and its absence is why the guard test
   missed an 80 minute drought before level 40). Record today's numbers with that change: this is
   your baseline table.
2. **Reprice places 3 to 7.** Starting point from the review for the early steps: place 3 at 1.5M,
   place 4 at 10M. Keep place 2 at 60K and place 8 near 60B so the eighth place stays at about ten
   hours; spread 5, 6 and 7 between on an even ratio. Round prices (1, 1.5, 2.5, 4, 6 times a power
   of ten). Move `baseValue` only if the curve cannot be met by prices; if you do, report the change
   in pay for a save already at that place.
3. **Power maximums** (`POWER_CAPS`, `balance.ts:194`). Starting point: 15 / 25 / 40 / 55 / 70 / 90 /
   115 / 150 / no limit at artisan levels 1, 5, 10, 15, 20, 25, 30, 35, 40. Tune until the longest
   stretch at the maximum is 10 minutes or less.
4. **Goals that keep growing** (`rewards.ts` `CYCLE`, `goalFor`): targets freeze after three laps
   (`Math.min(3, lap)`) and pay 4 to 7 gems for ever. Let targets and rewards keep rising with the lap
   on a gentle curve (cap at lap 12), so a goal still takes 1 to 3 minutes at every stage and pays in
   proportion. Do not add goal types in this order.
5. **Bigger, rarer steps** (only if 1 to 4 are inside target): Power surge of x1.5 every 5th level
   instead of x1.25 every 10th, with the plain step lowered so the curve above still holds
   (`POWER_STEP`, `POWER_SURGE_*`). Leave the hammer look levels at every 10th. If it destabilises the
   curve, leave it and say so.
6. **Recommend, do not build:** from your simulation, the crack counts at which three Titan ranks
   should wake at a place so they land in the gaps (the review suggests mastery stars 2, 3 and 4, that
   is 25, 100 and 300 cracks there, about 3, 10 and 26 minutes after a place opens), and a price
   ladder for places 9 to 12 that would put place 12 at 14 to 16 hours. Numbers only, in your report.

## Rules
- Old saves load unchanged; nothing a player owns is taken or re-priced after the fact (levels already
  bought stay bought; `powerCredit` logic keeps working).
- The first five minutes must not get faster: the review found them overstuffed already. Check
  `first5` in the pacing output stays inside its present bounds.
- Every number you change gets one line in the report: old, new, why.

## How to check
`npx tsc --noEmit`; `npx vitest run` (run the pacing suite alone while tuning: it is slow, and the
machine is busy). Update the windows in `tests/pacing.test.ts` to the table above and tighten the
drought bounds to the new targets plus a small margin. Print per seed: the minute each place opened,
the longest lull in the first two hours, the longest stretch with nothing affordable, the longest at
the Power maximum, the level at each hour, upgrades bought per hour.

## Report
Final numbers with old and new; the three per-seed tables next to the baseline; the Titan wake counts
and the 9 to 12 ladder you recommend; every test bound changed and why; anything that needs an engine
or UI change (for example the Map bar's wording), with exact lines for the lead.
