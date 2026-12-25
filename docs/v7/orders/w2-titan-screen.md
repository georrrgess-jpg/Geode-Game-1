# Work order W2 `titan-screen`: the Titan fight on screen

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; `docs/DESIGN_V7.md` (Titans); then the model
you will drive, all of it: `src/titan/types.ts`, `data.ts`, `fight.ts`, `model.ts` (note `titanText`,
`RANK_NAMES`, `rankPrize`, `fightLength`, `PERFECT_BAND`, `GOOD_BAND`, `SPOT_RADIUS`, `RING_START`).
For how a full-screen mode is built and wired here, read `src/dig/ui.ts` (open, close, pause, busy),
`src/dig/uiEntry.ts` and `src/vault/uiEntry.ts`. The Titan pictures are being rendered now into
`src/assets/titan/` (`<tier>.webp`, `<tier>-hurt.webp`, `<tier>-broken.webp`, 768 px, the same
framing in all three, and `trophy-<tier>.webp`); the orders that describe them are
`orders/w2-titan-art-a.md` and `-b.md` in the v7 scratch folder.

## Goal
Each place has a Titan: a huge living geode with a face. The player fights it three times (ranks I,
II, III) as the place is mastered. A fight is 30 to 50 seconds of closing rings on glowing weak
spots: tap a spot as its ring meets it. It must be the most exciting minute at each place, readable
on a small phone, fair, and impossible to mistake for the Deep Dig's bosses.

## Files you own
- `src/titan/ui.ts` (the screen), `src/titan/uiFight.ts` (canvas drawing of rings and effects),
  `src/titan/uiEntry.ts` (ways in), `src/titan/titan.css`
- `src/render/fxTrophy.ts` (a stage layer through `src/render/layers.ts`)
- Seams: `src/ui/sheetMap.ts` (the place card: Titan line and button, trophy); `src/ui/objective.ts`
  (one entry through its exported `urgent()` list); `src/ui/hud.ts` (create the entry, as the dig and
  vault entries are created); `src/main.ts` (add `tt-screen` to the solid screens); the debug hook
  `openTitan(tier)` in `src/game/debugHook.ts` or the engine's hook. Targeted lines only.
Not yours: `src/titan/data.ts`, `fight.ts`, `model.ts` (if a rule feels wrong when played, report it
with the number you would use; do not change it), the art scripts.

## What to build
1. **Ways in, never a pop-up.** (a) The objective bar offers "The Basalt Colossus is awake" with a
   Fight button when a rank can be fought, and, when fewer than 30 cracks remain to the next rank,
   the quiet line "Titan wakes in 14 cracks". (b) The Map place card shows the Titan's portrait
   (trophy picture until beaten: a dark shape with eyes before rank I), its three rank pips, the
   next rank's prize, and Fight or "Wakes in N cracks". A Titan never blocks the next place.
2. **Before the fight** (one card on the fight screen, not a separate sheet): name, rank, the one
   new rule of this rank in a sentence with a small live demo of a ring ("Tap when the ring meets
   the spot", "Red rings are traps. Leave them alone", "In the last phase the spots drift"), the
   prize, and Start. Skipped on a retry.
3. **The fight.** Full screen `tt-screen`, engine paused with reason `'titan'`. Background: the
   place's backdrop (`place/<tier>-back`) darkened and blurred once into a canvas, or a gradient in
   the place's colours if it is missing. The Titan picture is a square as large as fits (see sizes).
   On a canvas over it: each open spot glows in the place accent with a bright ring shrinking toward
   it and a thin target circle at the spot's edge; the ring turns white inside the Perfect band.
   Decoys have a red broken ring and a cross. Above: the Titan's name, a thick health bar in three
   segments, the phase pips. Below: Perfect, Good and Miss counts, small.
   - A tap: the hammer head flashes at the spot (use the worn skin's picture), a shock ring, chips,
     the grade word at the spot (Perfect green, Good amber, Glance grey, on a decoy "Trap!" red), the
     Titan flinches (4 px shake, 80 ms; none with reduced motion) and a damage number arcs to the bar.
   - A phase ends: 0.9 s rest in which the picture cross-fades toward `-hurt`, cracks spread, the
     Titan roars (a scale pulse), and the next phase's name slams in ("Phase 2").
   - Input goes to `fight.tap(u, v)` in unit picture coordinates; `fight.update(dt)` runs from one
     requestAnimationFrame loop owned by the screen, stopped when it closes. Pooled effects, no
     allocation per frame, transforms and opacity only in the DOM.
4. **The end.** Win: 0.25 s of slow motion on the last hit, white flash, cross-fade to `-broken`,
   the crystal heart shines, then the result: `titanText(result)` headline and line, the rank pip
   filling, each prize flying in one at a time (keys, chest, gems, "+5% coins for good", and at rank
   III the trophy landing on its plinth). Buttons: "Back to the bench", and "Next rank" when it is
   already awake. Loss: the Titan laughs (a bounce), "The Titan held. 12 health left", the three
   worst misses named plainly ("Late on 5 spots"), "Try again" (at once, free) and "Back". No timer,
   no cost, no guilt.
5. **Trophies on the stage** (`fxTrophy.ts`): at a place whose Titan is beaten at rank III its
   trophy stands at the left end of the bench, 40 px high, with a soft contact shadow; rank I and II
   show a small bronze or silver pennant there instead. Drawn from a pre-scaled sprite, behind the
   rock, never over the meter.
6. **Sound hooks.** Call `sound.ui(...)` with these cue names (another builder is making them; until
   they exist the call must be harmless): `titanIntro`, `titanSpot`, `titanPerfect`, `titanGood`,
   `titanGlance`, `titanTrap`, `titanPhase`, `titanBreak`, `titanHeld`, `titanPrize`.

## Sizes
Picture side = min(shell width - 16, shell height - 250), and never under 291 px, so a spot's tap
radius (0.11 of the side) is at least 32 px. At 844 x 390 and 1280 x 800 the picture sits left and
the bars, counts and cards sit in a column on the right. Text 11 px or more, targets 44 px or more,
nothing overlapping or clipped at 320x568, 375x667, 390x745, 390x844, 430x932, 844x390, 1280x800,
including the result card with its longest prize list and the longest Titan name.

## Rule 8
With every `titan/` picture missing the fight still works: a large drawn boulder in the place's
colours with two eyes, and the spots and rings as normal.

## How to check
- `npx tsc --noEmit`, `npx vitest run`.
- Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-titan`. With `openTitan(tier)`: pictures of the
  pre-fight card, each phase, a Perfect tap frame, a decoy, the rest between phases, the win show
  and the loss card, at 390 x 745 for Titans 2 and 1 and rank I, II, III; the fight and both end
  cards at the other six sizes. A scripted fight that taps each spot at ring 1.0 through the real
  screen must win; one that never taps must lose and Try again must restart at once.
- Play one fight slowly yourself through the browser helpers: is it obvious WHEN to tap?

## Report
Pictures; the two scripted results; any model number that felt wrong with your proposal; lines
changed in files you do not own; what is left.

## Added by the lead, 09:00 UTC (final art is in)
- Heart centres in the broken pictures (x, y of the picture), for bursts and glows: 1 (0.538, 0.185), 2 (0.5, 0.57), 3 (0.5, 0.645), 4 (0.5, 0.315), 5 (0.50, 0.785), 6 (0.50, 0.625), 7 (0.50, 0.752), 8 (0.485, 0.29).
- Swap hurt for broken under the white flash. Never cross-fade them: the bodies move apart.
- Rings on Titan 1's blue beard and on Titan 4 need a dark under-stroke. The embers round Titan 6 are yours to draw.
- `late` in `fight.tap` = performance.now() minus the last drawn frame's time, plus about 0.04 s. `view()` returns one refilled object: do not keep it.
- Titans open at place 2 (DESIGN 3.3). Hide the entry until place 2 is open.
