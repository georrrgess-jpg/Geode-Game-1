# claude/v9-gem-a
- Status: done
- Chat: helper of version 9 (branch `claude/focused-lamport-p8itqt`), team gem-a
- Claimed: 2026-12-29 19:30 UTC
- Goal: `docs/DESIGN_V9.md` section 3, crystals of places 1 to 5 and the motion of all crystals
- Files: `art/gems9_lib.py`, `art/crystals9.py`, `src/assets/crystal/` (places 1 to 5), `src/render/crystalArt.ts`, `src/render/crystalMeta.ts`, `src/render/crystalLight.ts`, `src/render/geodeUtil.ts` (only `paintsAhead`)

## Handoff (2026-12-29)
- Done: 30 crystals of places 1 to 5 rendered as gems (+0.70 MB); the moving light for all crystals in `crystalLight.ts`.
  Its pictures are painted by the rehearsal of a break (`paintsAhead`), never during one.
- Open, in the file of team break: the find in the broken rock does not have the light yet. In `fxReveal.ts`, `drawFind`,
  after `drawSpecimenSprite(ctx, c, 0, 0, size, R * PAINTED, false)` (the find that is not radiant) add
  `if (!calm) drawCrystalLight(ctx, c, 0, 0, size, time, clamp((u - 0.15) / 0.4, 0, 1));`
- Tested with that line in place: type check, 1163 unit tests, and break-cost, paint-budget and shelf in the browser (49 passed).
- Not tested: `tests/pacing.test.ts` and the other browser tests; the merge with the other teams of version 9.
