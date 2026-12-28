# Notes from the great finds (half A of break-rare)

- Engine times tried against tests/pacing.test.ts (36 of 36 before): a Mythic's choice at 2600 ms breaks 9, the next rock after a Radiant at 3300 ms breaks 5. Both stay as they were (about 2210 and 2760 ms).
- New file `src/render/fxMelt.ts` (the Golden's melting shell). `fxGold.ts` keeps the coins and the words.
- `fxMelt.ts`: the outline of the nine golden stones is a table of numbers (`STONES`), measured from `geode/<place>-golden`. Measure again if that art is rendered anew, or the melting gold will not fit the stone.
- `fxCelebrations.ts`: `onBreak` never sees a Mega, a Golden or a Radiant as such any more (`tamed` in `renderer.ts`), so its branches for them no longer run.
recut-fever -> dock.ts: the button on the cutting wheel should read "Cut": in the label line `view.recut ? 'STOP!'` becomes `view.recut ? 'Cut!'`. recutPanel.ts sets `data-cutting` and `data-cut-done` on .dock; recut.css greys the button and dims the cards with them.
recut-fever -> all: the wheel is drawn whole by fxRecut.ts; drawRecutDial() and dialRadius() in timingBar.ts have no caller left and can go. The renderer skips celebrate() for 'recut-result' and the sum over the rock while cutTells().
recut-fever: a stone won through all three cuts keeps its light 1.5 s (`RECUT_FULL_TIME`); pacing stays 36 of 36.

## Second round: the streak's haze and three weak breaks
- **Haze** (`drawMoodEdges`, `FLARE_TIME`): warm gold, a flare of 1.5 s when a step is reached, then only a faint glow at the
  foot (0.14 at most). The steps differ by the flame, its sparks and the rock's fire. Gold Fever keeps its own edges.
- **Common break**: the shade under the crystal lay over loose pieces and made them look like ghosts. A shell that flies
  apart now gets a third of it, later (`SHADE_LOOSE`); a blink of light and four slivers come out at the burst.
- **Golden melt**: the even cream outline is gone. Light lies on the crest, thick in the middle and gone at the ends (`crestLight`).
- **Hammer perk**: its ring runs behind the rock, so the find stays in view; the magnet draws its ring in. Its gain no longer touches the screen's edge.
- On narrow phones the prize words of a streak step are smaller, so they clear the words on the rock.
- Paint, 60 rocks in a row at places 1, 5 and 9, both phone sizes, no errors. That film was taken just before the last trim of
  the Common flash and the perk's ring. At rest 2 to 2.6 screens, 3 to 4 with a hot streak (4.7 before a Mega).
  Peak of a strike: Common 2.6 to 4, Rare and Armoured 3.4 to 4.6, Golden 4 to 5.8, perk or Mega 4.5 to 6. So 3 screens is met only by plain rocks early
  in a streak. The room alone is 1 to 1.3; what is left to cut is the streak's fire and glow (0.7), the golden aura (0.47)
  and the coloured room behind a great find (0.47).
- Gold Fever's pale nugget was cut straight at places 3 and 8: its mould is narrower (0.06 for 0.2) and fits its picture at all nine.
- On low stages (slim news band) GOLDEN! and MEGA GEODE! are smaller, and a Mega leaves out its line of hits: the plate on it counts them.

## Third round
- **Mythic, the breath before the burst** (`drawOutlines`): the dark eases in over 200 ms, to 0.6 at most; the line of light grows with it
  and the burst throws it outwards for 160 ms. No hard cut any more.
- **Seals** (`rarity.ts`): a Common is a pebble of seven uneven points with two stone tones and a glint, on the plate and in the Crystals sheet.
  A Radiant plate carries the four-pointed rainbow star the map already uses, whatever the crystal's rarity.
- **Words**: SILVER FRAME (was STAR), HAMMER NOTCH 1 (was MASTERY), MASTER LEVEL 61 (was MASTERY STAR 1), the next chest told as "Master level 65".
  They now match the tips, the sheets and the big moments. Names in the code are unchanged.
- **Common break**: the find used to pop up and hang. It leaps, lands with its weight at 250 ms (`LEAP_LAND`), gives and springs back,
  and dust shoots out from under its foot. Nothing got longer: name and coins come when they came.
- **A plate painted mid-break**: the rehearsal only knew the plate with a stamp on it, so every find of a known kind made a canvas as its name came
  (break-cost failed on the shared branch too). Both plates are painted ahead now.

## The hit of a re-cut (`src/render/fxRecut.ts`)
- Only Epic and Mythic finds are offered a cut (`offersRecut`), so there is no Common one to film.
- From the tap: the green flashes at once; the blade leaves the rim, bites the stone's edge at 50 ms, sticks until 120 ms
  while the wheel gives a little, then goes through in a fan of sparks and is back on the rim at 420 ms. The stone turns,
  a band of light goes over it, and the worth counts up from 420 to 760 ms (before: 420 to 670).
- Each cut in a row: more and longer sparks, a harder kick, a larger number. The sounds already rose with each cut.
- The cut stone has clearer edges and more light (`facets`); more white than this makes a red stone pale.
- The engine's times are untouched: a tap hurries the result on from 350 ms, as before. A miss is unchanged.
- Three cuts done: the coloured rays take the place of the warm glow instead of lying over it, so the dearest frame
  is 5.1 screens of paint (before: 5.5). The first cut stays at 4.3 to 4.4.
- With reduced motion the blade stays on the rim and only the line, the flash and the numbers are shown.

## The Mega rock (`megaBands` in `geodeRenderer.ts`, `bakeWound` and `drawSpot` in `fxMega.ts`)
- The straps hang round the belly in warm dark iron with five rivets each. The brass boss holds both and goes with the first.
- A weak spot is a dark jagged hole: heat at the bottom only, the lamp on its lower right lip. Three pictures, each turned
  differently, are painted while a rock waits. The brass ring (4 px on 8 px of dark) is still the clock.
- The spots are drawn over the pips: at 320 px the lowest one used to lie half behind them.
