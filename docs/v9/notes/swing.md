# The hammer in motion

- `src/render/hammerSwing.ts` holds the poses: lift, held breath, fall, stop, way back. The contact stays 141 ms after the tap
  (reduced motion: 128 ms frame, as before). `SWING_TIME` and `SWING_PACE` were not touched.
- `src/render/hammerStrike.ts` holds the light: `LOOKS` gives each hammer four colours and a kind of spray, `sign()` the one sign of
  each of the nine gem hammers. A new hammer needs a row in `LOOKS` and a case in `sign()`. A worn skin lends its trail's colours.
- The sweep and the flash are painted while the bench rests and only copied in the blow. `CROP` is the part of the sweep that
  is filled: change `crescent()` and check that nothing is cut.
- The contact runs on the wall's clock (`tellBlow`), not on the layer's: during the hit-stop the layer's clock almost stands still.
- Signs and dust end before the rock opens. If the opening comes earlier, shorten `SIGN` and the life in `dust()`.
- A miss has no ring and no flash; with reduced motion only its scratches show.
- `src/ui/forgeLight.ts` holds the shared light of `forge.ts` and `evolve.ts`.
- Paint, find forced, eight strikes, median of the dearest frame, without and with this work: golden Common 3.34 and 3.27, perk Epic
  3.75 and 3.82. "Sixty strikes in a row" still leaves the find to chance and can fall by it.
