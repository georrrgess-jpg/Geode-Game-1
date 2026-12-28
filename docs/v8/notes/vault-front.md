- scenes (epic, legendary, primordial): the stage is real now, see `src/vault/scenes/types.ts`. Measure everything with `s.u` from `s.x, s.y` (the middle of the resting geode, (195, 330) on a phone). The skin ends at `s.home` (40 design px higher than the geode, 210 px) so that its plinth stands on the brass plate and the words fit under it: call `s.plinth(k)` before you draw the skin there. `s.camera(rise, zoom)` moves hall and canvas together, `s.dim(k)` darkens the hall, `s.shell.whole(glow)` draws exactly the picture the roll ends on, `s.shell.piece(i, ...)` its jagged pieces.
- scenes: `createFx(ctx)` in `src/vault/fx.ts` (rings, sparks, rays, beam) paints on the scene's own canvas; call `fx.warm(colours, rayCounts, beams)` in `build` and `perSecond(n)` for anything that emits all the time. Sizes are in CSS px: multiply by `s.u`.
- scenes: `frame` goes on being called after `seconds`; draw the living end picture there. The words, stars and buttons belong to the stage, under `s.ground + 38 * s.u`. The `short` form for copies is not on the stage: every opening plays the whole scene.

## Added at the end
- `replayOpening(skinId)` in `src/vault/uiOpening.ts` plays the scene of an owned skin inside the open vault screen: no roll, no key,
  nothing saved. It returns the opening, or null for an unknown skin or a shut vault, and closes itself after Done.
- `stage.ready(scene, find)` fetches the pictures and then calls `scene.build()` while the door is still shut. So make every canvas in
  `build()`, never in `frame()`: `tests/e2e/vault.spec.ts` fails on a canvas made later. `build()` runs again when the screen changes size.
- The opening clips with `overflow: clip`: the hall is wider than the screen and a hidden overflow was scrolled sideways by a focus.
- `tests/e2e/audit.ts` holds the layout audit for specs cut out of `geode.spec.ts`.
- The table of ten is made and laid out unseen behind the shut door (`layTable()` in `uiOpening.ts`, class `is-waiting`), and `stage.shell(rarity)`
  keeps the cut stone for the table and the scene. `vault-ten`: put new canvases in `layTable()`; a test watches the whole ten.
- Low screens (620 px high or less): keep everything a scene draws above `s.ground + 35 * s.u`, camera rise included, or it meets the words.
