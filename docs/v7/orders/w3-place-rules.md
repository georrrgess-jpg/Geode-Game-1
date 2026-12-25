# Work order W3 `place-rules`: every place changes how you play

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; `docs/DESIGN_V7.md` sections 3.4 and 5.5; the wave 2 orders
`/tmp/claude-0/s/834942362517/scratchpad/v7/orders/w2-feel-contract.md` and `w2-timing.md` (the meter patterns in `src/game/pattern.ts`
are your building blocks); `src/data/traits.ts`, `src/game/balance.ts` round `TRAIT_PLACE`,
`src/render/geodeTraits.ts`, `src/game/timingBar.ts`, `engine.ts` `makeGeode`, `impact`, `tapAt`.
Needs merged first: all three wave 2 feel orders and `radiant-mole`. Does NOT need places 9 to 12:
your rules are keyed by place number and switch on when the place exists. Merge before `w3-world`
does its last ladder tuning (your rules move income). No Blender.

## Goal
Today only four places have a special rock (gem-studded 1, volatile 3, armored 4, twin 5). Places 2,
6, 7 and 8 play exactly like the one before, and 9 to 12 would too. Give each of those eight one
rule that changes what the player does on the meter or the stage, that can be read in one glance
without words, and that is fair: the rule is the same every time, the prize is printed on it, and
ignoring it never pays less than an ordinary rock.

## Files you own
`src/data/traits.ts`, a new `src/game/placeRules.ts` and `src/render/fxPlaceRule.ts`,
`src/render/geodeTraits.ts`, `tests/placeRules.test.ts`.
Seams: `src/shared/types.ts` (`RockTrait` gains eight ids), `balance.ts` (`TRAIT_PLACE` and your
named numbers), `engine.ts` (spawn, impact, `tapAt`), `pattern.ts` (register patterns; do not change
existing ones), the meter's drawing (one call `drawRuleMarks(ctx, bar, state)`; the meter's own look
belongs to `w3-look-stage`), `src/ui/sheetSettings.ts` "Odd rocks" help (one line per rule).

## The eight rules (ids are saved in no file, but keep them)
| Place | Id | Name | What the player sees | What the player does | Prize |
|---|---|---|---|---|---|
| 2 | `seam` | Seam rock | a glowing seam down the shell and a thin bright mark on the meter, off centre | aim for the mark instead of the middle | on the mark: 2x and it counts as Perfect |
| 6 | `molten` | Molten rock | lava pulses; the green window slides slowly side to side | hit a moving window | Perfect pays 1.5x |
| 7 | `sealed` | Sealed rock | a gold seal with a number: 3x, then 2x, then 1x; the window starts narrow and widens every pass of the needle as the number drops | strike early for more or wait for an easy hit | the number shown, for Good or better |
| 8 | `shower` | Star shower | a rock with a small comet tail | after the break 3 to 5 star pieces arc over the bench for 2 s; tap each | each piece pays 15% of the crack; catch them all and the next vault key comes 2 cracks sooner |
| 9 | `tidal` | Tidal rock | a band of water covers half the meter and swaps sides every pass | the needle is slow under water and quick above: choose where to strike | a hit under water pays 1.5x |
| 10 | `glow` | Glow chain | small glowing caps on the shell, one per link | each Perfect on a glow rock makes the next rock a glow rock with one more cap, up to 4; a lesser hit ends the chain | each cap adds 40% to that crack |
| 11 | `charged` | Charged rock | a spark runs along the meter toward the needle | strike as they meet; the meeting point always lies inside the green | a hit within the spark pays 3x and throws a bolt |
| 12 | `prismatic` | Prism rock | three windows in rose, gold and blue; the rock shines in one of the three colours, changing every pass | hit the window of the colour that is shining | the match pays 3x; any window counts as Perfect |

Shared rules: a rule shows on about 18% of ordinary rocks at its home place and 6% at each later
place; a rock carries at most one rule or trait; never on the first rock of a session, a Titan, the
mole's rock or during Gold Fever. The first one comes inside five cracks of arriving, with one line
of help under the rock (as the four old traits do) and never a pop-up. Each rule adds at most about
8% to the income of its home place for an average player (give the measured number). With reduced
motion the marks do not move faster than today's needle and nothing flashes.
Order of work: 2, then 6, 7, 8, then 9 to 12. Each one finished (rule, marks, shell dressing, help
line, test) before the next. If time runs short stop after a whole rule and say which are missing.

Why these and not more special rocks of the old kind: each uses a different verb (aim elsewhere,
moving target, greed against safety, quick taps, choose your moment, chain, meet, match), so place
eight does not feel like place two with bigger numbers.

## How to check
`npx tsc --noEmit`; `npx vitest run` with `tests/placeRules.test.ts`: each rule only from its place
on; shares; the prize paid once; the worst result never pays less than an ordinary rock; the
meeting point of `charged` inside the green for 1,000 seeds; old saves unaffected. Build to
`/tmp/claude-0/s/834942362517/scratchpad/v7/build-rules`; for each rule one strip of pictures at 390 x 745 (spawn, mid, hit, miss) and one
at 320 x 568. Break counters unchanged.

## Report
Per rule: done or not, measured income share, pictures; seam lines; numbers for the ladder builder.
