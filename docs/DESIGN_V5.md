# v5: Deep Dig and a cinematic polish pass

## Ground rules for every workstream
- Only edit the files your workstream owns. Other agents are working in the same tree, so a
  type error in a file you do not own is probably theirs and temporary.
- No git commands that change anything. No ElevenLabs, Higgsfield or other paid tools.
- Art is made in code or rendered with the Blender module; keep the glossy, vibrant,
  3D-rendered style. Original content only.
- The game must stay smooth on phones: nothing new painted per frame at full screen size,
  cache glows and gradients as sprites, keep `src/render/quality.ts` and the recent
  performance work intact.
- Every reward comes from a player action. Nothing plays itself.
- No overflowing or overlapping text from 320x568 to 430x932, plus 844x390 and desktop.
  No screen may scroll without end.
- Do not run the full e2e suite (the lead runs it). Use `npx tsc --noEmit -p .`,
  `npx vitest run`, and screenshots from your own build:
  `npx vite build --outDir <scratchpad>/<your-name>` (never the shared `dist/`).

## Deep Dig (contract: `src/dig/types.ts`)
- Unlocks at 40 total cracks. A lantern fills every 25 ordinary cracks, max 5; the first
  unlock gives 2.
- A run: each floor is one rock with hit points. Tap when the needle is in the zone:
  PERFECT does more damage and builds a combo; MISS costs stability. Zones shrink and the
  needle speeds up with depth. Zero stability is a cave-in: the unbanked haul is lost except
  a share kept by gear.
- Every 5th floor is a boss rock. After a floor: bank or descend. Every second cleared floor
  first offers 1 of 3 relics (about 16 relics, three rarities, with synergies).
- Gear bought with ore: picks (damage), lamp (wider zones), satchel (share kept on cave-in),
  rope (extra stability).
- Depth milestones pay once: floor 5 grants hammer `drill`, floor 10 `ember`, floor 15
  `starfall`, plus gems and ore.
- Economy: a run banked at floor 6 is worth about 6 ordinary cracks of coins at the current
  place; floor 12 about 20. The ten-hour pacing test must still pass.
- `createDig(host)` in `src/dig/model.ts` is pure logic with a seeded RNG. The engine exposes
  it as `engine.dig: DigController` and persists `SaveState.dig`.

## Workstreams and file ownership
1. dig-logic: `src/dig/model.ts`, `src/dig/data.ts`, `src/game/*`, `src/save/*`,
   the dig parts of `src/shared/types.ts`, `tests/*` (except e2e).
2. dig-screen: `src/dig/ui*.ts`, `src/dig/*.css`, `src/ui/hud.ts`, `src/ui/dock.ts`,
   `src/main.ts`, new art under `src/assets/dig/` and `art/dig.py`.
3. hammers: the hammer screen (`src/ui/sheetShop.ts` and its css), hammer unlock and buy
   animation, three new hammers `drill`, `ember`, `starfall` (catalog, `HammerId` in
   types, renderer, art, perks). They are earned from Deep Dig, not bought.
4. breaks: `src/render/*` except hammer files and `quality.ts`: more cinematic, smoother
   geode breaking (anticipation, camera push, split, light, debris, settle), scaled by rarity,
   skippable, no added waiting for common finds.
5. icons: all menu and navigation icons (`art/icons*.py`, `src/assets/icon/`, the icon
   definitions that use them), and button/menu polish in `src/styles.css`.
