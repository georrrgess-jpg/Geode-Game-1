# Work order W3 `buddies`: helpers who visibly work, and something to do with them (Blender for one small job)

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; in `/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`, `# audit:art`: "Small flat marks and the
washed-out buddy break the rendered look"; `# audit:perf`: "The buddy bonus tag is measured and
redrawn from scratch every frame"; `# audit:first20` on Pip's arrival. Then `src/game/balance.ts`
lines 157 to 211 (chips, bonus, forms, counts), `src/render/buddyArt.ts`, `bgChips.ts`,
`bgCritters.ts`, `art/buddies.py`, the Buddy sheet in `src/ui/sheetUpgrade.ts`, and the picture
`/tmp/claude-0/s/834942362517/scratchpad/v7/director/stage.png` (the buddy is the small pale figure at the left edge of the bench).
Needs merged first: the wave 2 feel contract (stage layers and the pointer hook), wave 1 `scenery`
and `smooth`. Merge before `w3-world` does its last ladder tuning.

## Goal
Today a buddy is a bonus number that grows while the player waits, which rewards not playing, and a
small figure in the corner. Make the buddies a crew the player watches and plays with.

## Files you own
`src/render/buddyArt.ts`, `bgChips.ts`, a new `src/game/buddies.ts` and `src/render/buddyStage.ts`
(one stage layer), `art/buddies.py` and `src/assets/buddy/*`, `tests/buddies.test.ts`.
Seams: `balance.ts` lines 157 to 211 (numbers only), `engine.ts` (events, the chip timer), the Buddy
sheet's rows in `sheetUpgrade.ts` (rows only; the sheet belongs to `hammer-roles`), `data/rewards.ts`
buddy words.

## What to build, in this order
1. **Chips come from playing.** A chip is earned by every Good or better hit, carried to the NEXT
   rock (up to the same maximum as today), and also still ticks in slowly at half today's speed, so
   nobody earns less by playing at speed and waiting is never the best plan. Show in the report that
   the average bonus for the pacing player is at least today's.
2. **He really chips.** The main buddy hops to the rock, swings a little pick in time, a chip of the
   rock's own colour flies, and the mark is a small glowing bite with a warm core (not the flat dark
   hexagon). His bonus rides in a small sack beside him ("+12%"), baked once when it changes, never
   measured each frame.
3. **High five.** After a Perfect or Jackpot the buddy jumps with a hand up for 1.2 s. Tapping him
   (44 px target, through the stage pointer hook) gives one chip at once and a happy sound. Missing
   it costs nothing and nothing nags. At most once every 4 cracks.
4. **Three jobs for three buddies**, each seen on the stage and named on the Buddy sheet:
   the first is the Chipper (above). The second (Buddy level 8) is the Spotter: he plants a tiny flag
   on the meter at the middle of the Jackpot core for the first pass of every rock. The third (level
   15) is the Polisher: a cloth meter of 12; every twelfth crystal is polished before it is sold and
   pays double, with a shine and his thumbs up. Fixed counts, no chance.
5. **Feelings.** Cheer on Perfect, wince on a Miss, cover ears before an Armored hit, gasp at a
   Mythic, look at the needle, yawn and doze after 20 s of no taps, wake on the next tap. Poses come
   from the existing pictures by squash, tilt and hop where a new render is not needed.
6. **Art (one Blender job, last).** Re-light the five buddy forms: less front fill, a stronger rim,
   the same dark outline weight as the hammers, 384 px; add two poses per form (arm up, pick swing).
   He stands 14 px further in and about 15% larger than today.
Performance: one layer, at most three buddies and six small sprites a frame, nothing created per
frame, all pre-baked; nothing new drawn between impact and +1.6 s except the reaction pose.

## How to check
`npx tsc --noEmit`; `npx vitest run` with `tests/buddies.test.ts` (chips from hits, carry, cap, high
five once and limited, Spotter only first pass, Polisher exactly every twelfth, old saves keep level
and chips). Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-buddies`; strips at 390 x 745 and 320 x 568: chipping, high five,
flag, polish, doze, with one, two and three buddies. Idle frame cost and break counters unchanged.

## Report
Numbers old and new; the bonus comparison; pictures; seam lines; what is left.
