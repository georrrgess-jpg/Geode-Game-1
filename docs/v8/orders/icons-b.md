# icons-b: Icons, second half: skills, traits, dig and everything left

Batch B9. Heavy render order. Builds on: icons-a. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13, then this.

**Goal.** Bring every remaining small picture into the one style and remove every double.

**What the player feels:** nothing sticks out any more, not even at the bottom of the mine.

## Measured today
- 26 symbols exist twice in two styles (heart, clover, bolt, eye, shield, crown and so on), once as an icon with ink and sparks, once as a dig relic without metal or glow.
- Weakest pictures of the game: `dig/relic-heart`, `relic-drop`, `relic-clover`, `relic-flame`, `peek-gem` (a flat teal button), `peek-coins`, `peek-chest`; `critter/mole-*` waxy, no fur, three frames nearly the same; `icon/trait-armored` mud at 40 px; `workshop/cat-body` "a potato with an egg", `wing`, `drop`, `scraps`.
- `rank/1` and `rank/11` are cut at the edge.

## Rules
Those of `icons-a`: read its order and `art/icon_check.py`. One symbol, one mesh in `icons_lib.py`. Ink `#2A130C`, margin 5.5 and 8 %, no purple, three materials at most, at 24 px in black a clear shape.

## What is left
1. **Dig relics** (20): bolt, bomb, clover, cog, coin, crown, drop, eye, feather, flame, gem, hammer, heart, hourglass, magnet, rope, scales, shield, skull, star. Old found objects of brass and stone with one gem, on nothing, three-quarter view, 192 px, at most 9 KB. They lie in a dark mine: rim light stronger, still the same hand. `skull` becomes a friendly stone mask.
2. **Peeks** (6): chest, coins, gem, ore, swings, tnt: small versions of the real things (`chest()`, `coin()`, `gem()` meshes), half sunk in earth.
3. `dig/ore`, `heart`, `pick`, and `mouth` if it is in the same frame.
4. **Traits** (4): armored, studded, twin, volatile: each a small rock with the ONE mark that `rocks` gave it: iron band and lock, gem belt, waist, hot seams.
5. **Icons:** calendar, crack, crown, cstar-1 to 3 (now three frames: bronze, silver, gold), geode, mastery-star (now a brass notch plate), moon, pin, shard, workshop, and the nine `skill-*` where `skillgem/` is not used.
6. **Mole:** fur by a displaced noise with short strands, wet nose, helmet with lamp; frames roll, look, caught: three clearly different shapes; 320 px. He is `delver` from the buddies: same design, use its scene in `art/buddies4.py` if it exists.
7. **Workshop bits:** `cat-body` and its fellows: a real sleeping cat with a tail part; `wing`, `drop`, `scraps`. Only if time is left.
8. Badges `rank/1` and `rank/11` whole, purple of 7, 9 and 12 to teal, navy and gold.

## Contract with the code
- `src/ui/icons.ts` maps a name to a file and a drawn fallback: every name you add or merge gets both.
- The dig reads its pictures by name in `src/dig/uiArt.ts`; board cells are drawn at 52 px, relics at 44, the shop at 64.
- Badges are shown at 52, 92 and 220 px: check rank pictures at all three.

## Remove doubles
Point the code that reads a second drawing to the first (`src/dig/uiArt.ts`, `src/ui/icons.ts`), delete the unused file, and print the list: files before and after, bytes before and after. The inlined set must keep `index.html` under 6 MB.

## Look at, to judge
`icon_check.py` over `icon/`, `dig/relic-*`, `dig/peek-*`, `rank/`, `critter/` in one contact sheet at 24, 40, 64 px in colour and grey. Every row must look like one toolbox. Then the dig's board, its shop and the recap at 390x745.

## If time runs short
Relics heart, drop, clover, flame, coin, gem and the peeks; traits; mole; icons; the rest.

## Files
- Yours: art/icons.py, art/icons_lib.py (additions), art/dig.py, art/critter.py, art/ranks.py, src/assets/icon/ (the names below), src/assets/dig/relic-*, peek-*, ore, heart, pick, src/assets/critter/, src/assets/rank/1.webp, rank/11.webp, src/ui/icons.ts, src/dig/uiArt.ts
- Yours in this batch, shared later: `src/ui/icons.ts`. Small edits, keep what others wrote.
- Beside you work: skins-4, skins-5. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/icons-b S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-icons-b --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
