# Notes from titan-screen

- `titanPortrait(tier, px)` (from `src/titan/ui.ts`) is a round medallion with a brass rim 12 px outside its box: leave room for it. It fills itself when the art arrives.
- A new body needs no change in the screen: `bodyFor(tier)` is enough. The screen uses the parts `handL handR head eyes pupils mouth door`, the last core on `body` as the heart, `poses.hitL/hitR.blow` as the place where hammer and fist meet, and the cells `heart`, `coreOpen`, `ventOn`.
- `createActor(rig, late)`: he feels a tap `late` seconds after it, when the hammer lands. `BLOW_STAY` in rig.ts is 0.13 so the big fist is still there then.
- `__GEODE_DEBUG__.titanFight` now tells a test all it needs to play: see `play()` in `tests/e2e/titan.spec.ts`.
- A win that went on from part 2 or 3 gives the medal and prize, no stars and no score (`settleDuel`), as decided in titan-fight-review.md.
- First lessons are remembered as the tips `duel-parry`, `duel-dodge`, `duel-any`, `duel-hold`, `duel-strike`, `duel-order`, `duel-dial`, `duel-finish`.
- The drawers go on building themselves in idle time behind a duel (`src/ui`, on `requestIdleCallback`): whoever owns them could wait while `.tt-screen` is up.
- `tests/pacing.test.ts` "a first prestige worth a handful of shards" (18 against 17) failed before this work too.
- After the critic: the last blow is struck by the raised hammer itself (`arm` in uiFight.ts), the open heart is drawn until `land()`, and the arc stays until then. `drawTrail` follows the true path of the head. Damage numbers: none on a blow that takes plate 1 or 2 off (`scene.hush()` clears the older ones), the full value on the last plate.
