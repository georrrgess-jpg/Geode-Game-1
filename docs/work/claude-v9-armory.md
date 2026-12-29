# claude/v9-armory
- Status: ready to merge
- Chat: account A, team "armory" of version 9
- Claimed: 29 December 2026, 19:52 UTC. Last update: 29 December 2026, 21:10 UTC
- Goal: hammers and skins on one page, and skins shown far better (`docs/DESIGN_V9.md`, section 5)
- Files: `src/ui/sheetShop.ts`, `src/ui/shop.css`, `src/ui/hammerStand.ts`, `src/ui/armory*`, `src/vault/skinsPage.ts`, `tryOut.ts`, `tryFit.ts`, `src/assets/hammer/shop_*`, `src/assets/vault/frame-*`, `art/armory9.py`. Small seams in `src/ui/hud.ts`, `src/ui/drawers.ts`, `src/vault/ui.ts`, `src/vault/openPage.ts`, `src/vault/skinArt.ts`, `src/render/hammerSheets.ts`; `src/assets/skins/stills_*` and `src/vault/skinBounds.ts` made again
- Touches prices, saves, build or the game link: no

## Handoff
- Done: Hammers and Skins on one page (`sheetShop.ts` joins `armoryRack.ts` and `src/vault/skinsPage.ts` under `armoryStage.ts`); collector cards (`armoryCard.ts`); craft and replay (`armoryShow.ts`)
- Pictures: `python art/armory9.py` makes frames and scenes of the cards, `python art/armory9.py hall front` the stage; `node tools/v9/skin-stills.cjs`, then `node tools/v8/skin-bounds.cjs`, the skins on the cards (again after a skin has changed)
- Left for the owner of `src/vault/vault.css`: the old styles `.vk-*`, `.vp-skins` and `.vs-tabs` are no longer used
- Tests on the merged build: types, 1234 unit tests, skins 19, hammers 34, layout gate and missing pictures pass; the vault tests pass (one failed under load and passed alone)
- Failing, and not from this work: `paint-budget`, openings `jellybell` (3.2 of 3) and `timeglass` (5.1 of 4.6), the same with the old skin pictures; `overlap`, pages `levels` (`jl-pal`), `buddy` (`bd-pedestal`) and the vault's ten (`vo-leaf`)
- Not tested: a real iPhone. The whole browser suite was not run in one go: `geode`, `journey`, `dig`, `buddies` and others outside this area were left out
