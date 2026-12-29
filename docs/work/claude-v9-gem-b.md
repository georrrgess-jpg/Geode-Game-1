# claude/v9-gem-b

- Job: version 9, crystals of places 6 to 9 and the Crystals page
- Status: done
- Files: `art/crystals9b.py`, `art/cabinet.py`, `src/assets/crystal/` (places 6 to 9, `cabinet_*`), their entries in `src/render/crystalMeta.ts`, `src/ui/shelfCase.ts`, `src/ui/sheetShelf.ts`, `src/ui/shelf.css`, `tests/e2e/shelf.spec.ts`

## Handoff (2026-12-29)
- Done: 24 crystals rendered as gems with `art/gems9_lib.py` (+0.58 MB with the 8 large ones); the page as a glass cabinet with a card for each stone.
- Render again: `python art/crystals9b.py [--preview DIR | --out DIR] [id ...]`; about 45 s a stone with four at once. `--out` leaves a `crystalMeta.ts`
  there: put its entries into the one in the game.
- When `crystalMeta.ts` conflicts, keep the entries of places 1 to 5 from one side and of 6 to 9 from the other.
- Not tested: a real phone; the browser tests other than shelf, overlap, scroll, paint-budget and break-cost.
