# claude/v9-break (version 10, team "break")
- Status: ready to merge. Claimed: 29 December 2026, 23:00 UTC
- Goal: Titan fights with weight
- Files: `src/titan/uiFight.ts`, `src/titan/uiWounds.ts` (new), `src/titan/ui.ts`, `src/titan/titan.css`
- Touches prices, saves, build or the game link: no

## Handoff
- `uiWounds.ts` holds the cracks of light, the light of a blow and the heap of crystals. All pictures are painted in `prepare()`, none during a fight
- `THROW` in `uiFight.ts` says for each weight of blow how far he is thrown back and how many rays burst; `drawDim` darkens the room behind him for a plate and the last blow
- He still sits down dizzy at the end, now among his crystals: his own jokes when he breaks open (`uiFinale.ts`) are kept
- Reduced motion: the cracks and the heap are simply there, no recoil, rays or jolt
- Not tested: a real phone, Safari
