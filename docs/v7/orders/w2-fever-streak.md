# Work order W2 `fever-streak`: Gold Fever is a frenzy, a streak is a climb, a Mega is an event

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; `/tmp/claude-0/s/834942362517/scratchpad/v7/orders/w2-feel-contract.md`
(shared types, stubs, layers and file ownership: already in the code); then in
`/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`, section `# audit:feel` (line 764): "Gold Fever is over
after about three cracks", "Nothing happens after streak x8, and one GOOD ends it", "A Mega rock is a
normal rock with two straps", and the ideas "Fever frenzy", "Hot streak ladder with prizes", "Weak
points on big rocks". Strips: `audit/coreloop/fever.png`, `mega.png`, `t2.png`.

## Goal
The three rewards of playing well are flat today: Gold Fever (20 cracks to earn) lasts three ordinary
cracks, a streak stops meaning anything at 8, and every tenth rock, the Mega, is a normal rock with
straps. Turn each into something the player looks forward to and talks about.

## Files you own
- `src/game/frenzy.ts`, `src/game/streak.ts`, `src/game/megaSpots.ts` (stubs exist: fill them in)
- `src/render/fxFrenzy.ts`, `fxStreak.ts`, `fxMega.ts` (new stage layers, registered through
  `src/render/layers.ts`), `src/render/hammerRenderer.ts` (flames on the hammer)
- Seams (contract table): `engine.ts` `startFever`, `endFever`, `scoreStreak`, the Mega branch of
  `impact`; `balance.ts` `streakMult`, `FEVER_*`, `MEGA_*`; `hud.ts` the streak badge; `dock.ts` the
  CRACK button's fever state; `renderer.ts` only the rock radius at about line 344; removal of the
  old fever and streak cases in `fxCelebrations.ts`; `tests/pacing.ts` so the bot plays a frenzy.
Not yours: the break itself (`fxReveal`, `fxBreak`, `geodeRenderer`), `timingBar.ts`, the meter.

## 1. Gold Fever frenzy (`frenzy.ts`, `fxFrenzy.ts`)
- Charged as today. When it starts, the waiting rock steps aside (it returns untouched afterwards)
  and for 8 seconds there is no needle and no meter: `takesStage` is true.
- Small gold rocks tumble onto the bench in three lanes, up to 5 on stage at once, each needing 1 to
  3 hits (shown as cracks, not numbers). A tap ON a rock hits that rock (`tapAt`); a tap anywhere
  else, the CRACK button or the keyboard hits the front-most rock, so it can be played with a thumb
  on CRACK. A rock breaks in 0.15 s with a coin spray; a new one drops at once. A good player breaks
  20 to 30.
- A large running total sits at the top of the stage and is never covered. No find plates, no
  crystals: only gold, coins and speed. Breaking rocks without a pause over 0.6 s builds a chain
  that speeds the drops (never the pay).
- The last 1.2 seconds: time slows, one giant gold rock lands, every tap on it throws coins, and it
  bursts when the clock ends.
- Then a 1.2 s "Fever total" count-up with the player's best beside it and a NEW BEST stamp when
  beaten (`records.bestFever`), and the coins fly to the wallet (`payout` source `'fever'`).
- Pay: tune so an average fever (22 small rocks and 8 taps on the giant) is worth 8 normal Perfect
  cracks at the current place, and a superb one at most 12. Show the arithmetic. The Fever Crusher
  hammer, the Fever Heart skill and the Ember Maul keep their meaning (sooner, longer).
- Reduced motion: the same rules, no slow motion, no screen shake. Performance: rocks, chips and
  coins come from fixed pools and pre-baked sprites; nothing is created during a frenzy.
- `tests/pacing.ts`: the bot taps at 5 taps a second through a frenzy; the pacing windows must hold.

## 2. The streak ladder (`streak.ts`, `fxStreak.ts`, the badge)
- Steps at 5, 10, 15, 20, 30 and 50 in a row (Perfect or better).
- Prizes, once per climb: 5 gives 2 gems; 10 gives 1 vault key; 15 makes the next rock a sure Rare
  or better; 20 gives a geode chest; 30 gives 2 keys; 50 makes the next rock golden.
- Pay: `streakMult` reaches x1.5 at 5, x2 at 10, x2.2 at 15, x2.4 at 20, x2.7 at 30, x3 at 50 (Combo
  Master adds its steps on top as today). The needle runs 3% faster per step reached (the `timing`
  builder reads `streakStep` in `needleSpeedFor`; you only publish the step). Then rerun the pacing
  suite: if income rises more than 5% for the average simulated player, lower the middle steps until
  it does not, and report the numbers.
- A Good no longer ends a streak: `afterGood` drops it to the step below (from 17 to 15, from 7 to
  5, below 5 to 0). Only a Miss ends it. The Streak-Guard hammer keeps its save.
- The badge shows the count inside a ring that fills toward the next step, with that step's prize
  under it ("x15: sure Rare"). Each step changes the hammer: warm glow at 5, orange flame at 10, blue
  at 20, white at 30, a crown of sparks at 50 (pre-baked flame sprites along the head, at most 8
  drawn a frame).
- On a step: a short gold flash on the badge and the prize flies from it. On a loss: the badge
  cracks and drops off screen showing the count reached and "Best 42" (`records.bestStreak`); 0.6 s,
  covers nothing.

## 3. The Mega rock (`megaSpots.ts`, `fxMega.ts`)
- Drawn 1.25 times bigger (the radius seam in `renderer.ts`), with a slam landing: dust ring, the
  buddies jump, a short room shake. The place plate and the side buttons fade out while it is up
  (hand the lead the `hud.ts` line; the plate already fades for great rocks).
- Three large hit pips under the rock. Each timed hit knocks a real slab off and the light inside
  grows; the hit sound steps up in pitch (tell the `sound` builder: event `impact` with `hit` 1, 2,
  3). The last hit gets 0.25 s of slow motion and its own coin fountain.
- Weak points: after the first and second timed hits, 2 or 3 glowing cracks open on the rock for
  1.2 s (`megaSpotsFor`, positions in rock units, at least 0.5 apart, never under the hammer's rest
  pose). Tapping one (`tapAt`) knocks a chip off and adds 15% to the Mega's payout, shown as it
  grows. Missing them costs nothing. The needle waits while spots are open.

## How it must feel
Fever: loud, golden, fast, a score to beat. Streak: a climb with the next handhold always in view,
and a fall that stings a little and makes you start again. Mega: the room notices.

## How to check
- `npx tsc --noEmit`, `npx vitest run` with new unit tests: frenzy pay inside its band for 10, 22 and
  35 rocks; a frenzy with no taps ends cleanly and returns the waiting rock; each streak prize once
  per climb; Good drops one step, Miss ends; Mega bonus per spot; saves from before load.
- Pacing suite inside its windows, with the income change reported.
- Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-fever`; strips at 390 x 745 of a whole fever
  (`forceFever()`), a climb through 5, 10 and 15 and a loss, and a Mega with spots (`forceMega()`);
  the fever also at 320 x 568 and 844 x 390. Nothing overlaps; the total is never covered.

## Report
The numbers you ended with and the arithmetic; pacing before and after; strips; the lines for the
lead; cue names you want from the `sound` builder; what you would still change.
