# Work order W1 `scenery`: the stage shows the place you are in

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`, then `docs/DESIGN_V7.md` sections 3.1, 5.1, 5.2, 5.3, 6.1.
No Blender. Code only.

## Goal
Today the stage is an indoor room that changes only with the artisan level. After your work the stage
shows the PLACE the player is digging at (Riverbank, Basalt Cliffs, ...) behind the same bench. The
bench, plinth, lamp, shelf and props still follow the workshop era. Travelling to another place must
look and feel like arriving somewhere. Most players will judge the whole update by their first glance
at this, at Basalt Cliffs (place 2) and Riverbank (place 1): get those two right first.

## Files you own
- `src/render/bgPlace.ts` (new)
- every existing `src/render/bg*.ts` (`background.ts`, `bgScene.ts`, `bgAmbient.ts`, `bgArt.ts`,
  `bgLamp.ts`, `bgFrame.ts`, `bgPaint.ts`, `bgBench.ts`, `bgChips.ts`, `bgCritters.ts`, `bgSprite.ts`)
- a unit test file `tests/bgPlace.test.ts` if you want one.

Do NOT edit `renderer.ts`, `sprites.ts`, `shared/types.ts`, `layout.ts`, anything in `src/ui`, or any
art script. `BackgroundView.place` (1..MAX_TIER) already arrives in `draw()` and `hitTest()`.
If you need a change in a file you do not own, say so in your report with the exact lines.

## The art you will receive (made by `places-a` and `places-b` while you work)
`src/assets/place/<tier>-back.webp`, 780 x 840, opaque, and `src/assets/place/<tier>-front.webp`,
780 x 260, with alpha. They are served as files and load lazily: `sprite('place/2-back')` starts the
fetch and returns null until decoded; `preloadSprites('place/3')` decodes ahead. They arrive during
the wave (place 2 first, then 1), so build against the fallback and a stand-in of your own (keep any
stand-in in the scratchpad, never in `src/assets`).

Layout of every back picture (pixels, y down):
- rows 0 to 110: a striped awning with a brass rail. The lamp and the shelf hang from it.
- landmark centred at (172, 300), radius 95. This is the `window` secret now.
- quiet zone x 235..545, y 250..640: sits behind the geode.
- lamp zone: circle (620, 215) radius 80.
- horizon or floor line y 470..520; below y 600 only ground, which the bench covers.
The front picture aligns with the bottom 260 rows of the back; it has dressing only in x 0..150 and
630..780.

## What to build
1. `bgPlace.ts` with exactly the exports of section 5.3: `AmbientKind`, `PlaceLook`, `PLACE_LOOKS`
   (eight entries now; index tier - 1; a tier above the table uses the last entry), `placeArtReady`,
   `requestPlaceArt`, `paintPlaceBack`, `paintPlaceFront`. Ambient kinds and palettes per place are in
   the table of 5.2. `requestPlaceArt(tier)` also warms tier + 1.
2. Fit: draw the back "cover": scale so 780 px spans `max(g.W, 0.93 * stage height)`, with picture
   point (390, 585) on (`g.cx`, `g.backY`). Then check the result by eye at all seven sizes and move
   the landmark onto `stage.window` and the awning under the HUD edge if the plain rule misses; you
   may nudge the rule per layout class (tall, short-wide, desktop) but keep one function. On wide
   shells fill the sides by letting the picture cover, never by stretching.
3. `Scene` (`bgScene.ts`) is keyed by era AND place. In `bake()`: when the place back is ready, paint
   it instead of `wall-N`, `view-N` and `window-N`; keep `bench-N`, `plinth-N`, `props-N`, `shelf-N`,
   the lamp and the chips. Hang the shelf on two thin cords from the awning (drawn in the bake) and
   drop its wall shadow. Paint the front dressing after the bench top and before the plinth.
   When the back is not ready: paint the three-stop fallback gradient of that place plus the era
   bench (no wall), ask for the art, and rebake once when it arrives with a 0.4 s fade, no jump.
   When `place/` art fails for good (three retries are built into `sprite`), paint the old room
   exactly as today. That path must keep working: it is rule 8.
4. Light: one soft pool of the place's `light` colour on the bench round the plinth, baked. The Gold
   Fever wash takes the place's `light` tint mixed with today's gold.
5. Ambient life per place in `bgAmbient.ts`: at most 24 dots a frame (12 when `layout.lean`), each a
   pre-baked sprite drawn with `drawImage`; fixed-size pools created at scene build; no allocation,
   gradient, `shadowBlur` or `filter` per frame. Give each kind its own motion: pollen drifts up and
   sideways, spray rises and fades, dust slides, glints twinkle in place, snow falls with sway, embers
   rise fast and die, gold sparkles blink slowly, comets cross rarely. Nothing brighter than 60% alpha
   inside the quiet zone. With reduced motion: hold a still frame of them.
6. Travel: when `view.place` changes, the old scene slides 12% left and fades while the new one comes
   from 12% right, 0.7 s, ease-out (reuse the era cross-fade machinery in `background.ts`). Reduced
   motion: plain 0.3 s cross-fade. An era change at the same place keeps today's cross-fade.
7. Secrets: `window`, `lamp` and `cat` keep their ids and `stage` hotspots. The `window` poke now
   reacts on the landmark: a warm glint ring and a small one-off of the place's ambient kind. The cat
   stays; make sure it still has somewhere believable to sit (bench edge) now that the wall is gone.
8. `drawEraPreview` (era thumbnails for the Level Road) keeps drawing the old room. Do not break it.

## How it must look and feel
- At a glance from a 120 px thumbnail, two neighbouring places are clearly different places.
- The geode, the crystal and the hammer are the brightest, most saturated things on screen at every
  place. If a backdrop fights them, darken and desaturate only the quiet zone in the bake (a soft
  radial multiply, baked once) and report which place needed it.
- The bench must look like it stands in the place: its back edge gets a soft contact shadow onto the
  ground, the front dressing overlaps the bench ends slightly.
- No visible seam, band or hard edge where the picture ends at any size.

## How to check (all must be done before you report)
- `npx tsc --noEmit` and `npx vitest run` pass.
- Build with `npx vite build --outDir /tmp/claude-0/s/834942362517/scratchpad/v7/build-scenery`, serve
  it with the helpers in the v7 scratch folder, and take pictures with `window.__GEODE_DEBUG__.forcePlace(n)`
  for every place whose art exists, at 390x745 (all places) and at 320x568, 375x667, 390x844, 430x932,
  844x390, 1280x800 (places 1 and 2). For each: one idle grey COMMON rock and one MYTHIC break
  (`forceRarity('MYTHIC')`). Look at every picture yourself and fix what you see.
- Remove the place files from your build folder's `art/place/` and confirm the old room appears and
  nothing throws. Delay them (serve slowly or block then unblock) and confirm fallback, then fade-in.
- Tap each secret hotspot at 390x745 and 844x390 and confirm the event fires.
- Measure idle frame cost (frame times over 5 s at CPU throttle 4x) before and after; it must not rise.
  State both numbers.

## Report
Files changed; the fit rule you ended with; pictures (paths) for each place and size; both idle
frame numbers; which backdrops needed quiet-zone help or have composition problems the place builders
should fix (name the place and the pixel area); anything you could not finish.
