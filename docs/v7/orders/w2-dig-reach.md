# Work order W2 `dig-reach` (half of `vault-dig`): a Deep Dig people can climb, with bosses that fight back

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; all of `# audit:dig` in
`/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md` (pictures in `audit/dig/`), and in `# audit:meta` "The
Deep Dig shows the same boss almost every time and earns more than cracking". Then `src/dig/types.ts`,
`data.ts`, `model.ts`, `ui.ts`, `uiCamp.ts`, and `tests/digBot.ts`, `tests/dig.test.ts`.
Already fixed in wave 1, do not redo: Dig text sizes and the tab scroll position.

## Goal
The Dig's rules are clear but most of it is out of reach: with no gear a sensible player ends at
floor 4, and with every gear maxed only 2% of runs pass the third boss, so two worlds, two bosses and
the Starfall hammer are almost never seen. The first two bosses die in 4 and 6 taps and never
threaten anyone. Give the mode a curve people can climb and bosses worth the name. No new art in
this order: use the pictures that exist.

## Files you own
`src/dig/*` and `tests/dig.test.ts`, `tests/digBot.ts`. Seams: `src/shared/types.ts` only if
`DigController` needs `start(floor?: number)` (through the lead); `tests/pacing.ts` only where it
drives the dig.

## What to build, in this order
1. **Mine-cart checkpoints.** Beating a boss for the first time unlocks a start at the next floor
   (6, 11, 16), saved in the dig save with a default for old saves (the deepest boss already beaten
   in an old save unlocks its checkpoint). The camp's Descend area offers the unlocked starts as cart
   stops. Starting deeper gives one relic draft per world skipped, so the build is not empty.
2. **A run that does not bleed out.** `DESCEND_SWINGS` 5, and a boss kill gives 10 swings and a full
   lamp. Tune `START_SWINGS`, floor costs and boss health with `digBot` until: a player with no gear
   beats boss 1 in about 60% of digs, sees world 2 within the first 3 digs, world 3 within about 10
   and world 4 within about 25. Print the table.
3. **Gear you can afford.** Each gear's first level costs 10 to 15 ore and grows about 1.6 times a
   level; ore from floor 6 down is tripled. Target: one gear level every 1 to 2 digs for the first 15
   digs, everything full at about 120. Old saves keep the levels they bought.
4. **Bosses in three phases, 12 to 16 hits, each with one telegraphed attack.** Marks on the health
   bar at each third; at each a new pose from the existing pictures (`-hurt`, `-blink`, `-raise`,
   `-shut`) and a roar. A 1.2 s entrance: the cave dims, eyes light, the name slams in, the bar fills.
   - The Drifter: marks a row red for two swings, then buries it (blocks return); dig the row first
     or lose what was under it. Its old "hit the glowing spot" rule goes: that verb now belongs to
     the Titans.
   - Iron Shell: fix the bug at `model.ts:483` (a cracked plate stays cracked for ever); a cracked
     plate breaks off after its strong hit, so every plate must be opened to expose the heart.
   - The Tremor: rubble falls on marked squares; an unanswered slam costs 2 swings.
   - Star Eye: its gaze locks one relic for 3 swings unless a mirror block is hit first.
   A visible counter on the boss shows swings until its attack. Bosses rotate: floor 5's boss is
   chosen by run number (Drifter, Iron Shell, Tremor, Star Eye in turn) once each has been met in its
   own world, so floor 5 is not always the same fight.
5. **The board never jumps.** On boss floors the boss bar takes the goal card's slot (name, trick
   line, thick segmented bar) so the board keeps its place when the boss dies (`ui.ts:293`). Damage
   numbers pop from the block that was hit, 34 px or more with an outline, never printed on another
   block.
6. **The win breathes.** 0.25 s of slow motion on the last hit, the boss bursts, a chest drops where
   it stood and the player taps it for coins, gems, keys and the relic draft. The hammer forge scene
   waits until the run is banked or the player is back at camp (hand the lead the `hud.ts:632` line),
   with a "Hammer won" tag on the haul until then.
7. **Loot does not cover what matters.** Flying crystals stay inside the board, shrink to 24 px
   before crossing the HUD and curve to the haul pill; rays only over the board; words draw above
   loot; no rays while a lesson or the low-swings warning shows.
8. **A run recap** in place of the empty end screen: the floor reached against the old best, the haul
   counting up, badges (boss beaten, veins cleared, new relics), an ore bar toward the next gear
   level with an Upgrade button, and the next prize ("Floor 10: Ember Maul, 3 floors to go").
9. **Pay.** The Dig earns over half of all coins. Lower `DIG_PAY` from 6.8 toward 4.5 so the Dig is
   about 40% of income for the simulated player, and rerun the pacing suite: if a place window
   breaks, stop at the value that holds and report it.

## Rules
Old dig saves load and lose nothing (lanterns, relics, gear, milestones, hammers). The risk of a
cave-in is still stated on screen. One clear goal on screen at all times. No overlap or clipping at
the seven sizes; text 11 px or more; transform and opacity only.

## How to check
- `npx tsc --noEmit`, `npx vitest run` (dig tests updated; new tests for checkpoints, the Iron Shell
  fix, each boss's attack and its counter, a migration test from a v6 dig save).
- `digBot` tables before and after (500 runs each for no gear, mid gear, full gear): share reaching
  floors 5, 10, 15, 20; median floor; ore per dig; hits per boss.
- Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-dig`; with `openDig()` take strips of each boss
  from entrance to chest, the camp with cart stops, and the recap, at 390 x 745; a boss fight and the
  recap at 320 x 568 and 844 x 390.

## Report
The tables; final numbers with old and new; strips; pacing result; what is left; which findings of
the review need new art (board as one rock mass, vein pieces, relic pictures, resolution) so the
next wave can order it.
