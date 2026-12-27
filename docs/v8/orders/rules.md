# rules: Rules, prices and the save

Batch B0. Light on the machine. Needs nothing before it. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 6 for this job, then this.

**Goal.** Move keys, rarities, pass, goals and the save to the version 8 numbers, with old saves intact and pacing still green.

**What the player feels:** a key is an event again, a duplicate helps, and nothing they owned is gone.

## Measured today
- About 85 to 90 keys an hour from ten sources, one every 40 seconds. All vault skins are done after a median 368 opens, a little over 4 hours.
- Streak keys are announced as pass keys: `payKeys` turns every source that is not a Titan into `'pass'`.
- The 28-day pass reaches level 20 before hour 3 (100 points a level). About 40 goal claims an hour.
- The road refunds a hammer already owned at its full price: 11,350 of the 25,200 gems of twelve hours.
- The wanted crystal sends the player back to an old place; the simulated player found it on 2 days of 6.

## Build
1. **Rarities.** Add `'PRIMORDIAL'` at the end of `SkinRarity` and `SKIN_RARITIES`. Odds 0.50, 0.31, 0.14, 0.042, 0.007, 0.001. Colours from the design's rarity table.
   `PITY = { EPIC: 10, LEGENDARY: 40, CELESTIAL: 150, PRIMORDIAL: 600 }`. Dust per copy 10, 25, 80, 350, 1,600, 6,000. Craft 50, 120, 400, 1,600, 6,000, 20,000.
   A guarantee gives that rarity **or better**. `rollRarity` skips a rarity whose pool is empty and scales the rest; export `shownOdds(pool)` from the same table for the screens.
2. **Dice.** `vault.seed` and `opens` fix the outcome of each open. Changing odds changes future rolls only: never re-roll `unseen`. Two copies of a save must agree on open n.
   A skin already owned is drawn **once more** inside its rarity, with one extra number from the same seed: this is what brings the full cabinet from about 990 opens to about 900. The very first open of a save gives at least a Rare.
3. **Stars** (`stars.ts`): copies for stars per rarity from the design table. `starsOf(id, copies)` never returns fewer than the save already had: keep `starFloor: Record<id, n>` written once on load.
4. **VaultSave** gains `sincePrimordial`, `favourites: string[]`, `pinned: string | null` (dust goal), `seen: string[]`, `starFloor`. Defaults, sanitise, merge (sets are joined; `pinned` from the newer save).
5. **Keys.** `KEY_REWARD` and `CRACKS_PER_KEY = 60` as in the design. New source `'streak'`, own message. The meter keeps its count: 24 of 25 becomes 24 of 60. Keys in hand stay.
   - Chest: one in four holds a key. Decide it when the chest **starts** filling, save `chestKey: boolean`, show it later; sure on the fourth without.
   - Dig boss: count per local day in the save, first three pay 1, floor 10 and deeper always 1. Offer "Start at floor 6" after three wins on floor 5; swings are not changed (test the pay).
   - Radiant: 0 each, 3 for a full row, once per place (`radiantRowPaid`). A row already full on load is paid once.
   - Road: 1 on even levels. New Epic or Mythic crystal: 0. Streak x10 pays 2 gems, x30 pays 1 key.
6. **Wanted crystal** comes from the newest two open places. If today's pinned one is older, leave it for today.
7. **Pass:** 300 points a level. Convert once: the player's level and claimed prizes stay, points inside the level scale. At season end unclaimed prizes are paid, with one summary event.
8. **Goals:** targets and gems 2.5 times; three open; the event `'goal-done'` carries `auto: true` and pays at once. Goals already half done keep their share of progress, never less than before in per cent.
9. **Attention data only** (the bar itself belongs to `wire`): export `waitingCounts(state)`: chests, lanterns, eggs, keys, goals, points.
10. **Fortune stars:** `fortuneStar` 0 to 10 after level 31, each +2 % relative Mythic chance, priced at 10 to 15 minutes of pay from place 6. Ship only if pacing holds; else leave the field at 0 and say so.
11. **Titan prizes** in `rankPrize`: stage 1 three keys and `coins` worth 6 minutes; stage 2 gems 40 + 10 x tier; stage 3 five keys. The egg is added by `wire`.
12. **Welcome key and the free cut.** A new save gets **one** key when the Vault opens (three today): with the first Titan's three it is enough. Old saves keep `gifted` as it is.
   The first re-cut ever cannot lose: a miss pays the sell price. Save `freeCut: boolean`; an old save that has cut or sold an Epic before has used it. `recutStage` gains `free: boolean` so the panel can say so.
13. **Lines for the others in this batch**, put in during your first ten minutes in `src/shared/types.ts`: `prepare?(view: RenderView): boolean` in `Renderer` (for `smooth`). `kit` and `registry` need nothing there.
14. **Debug hook:** `grant('keys', n)`, `forceSkin(id)`, `forceRarity6(rarity)` for the vault, `setLevel(n)`, `setPlace(n)`. Keep every old name.

## Contracts others lean on
```ts
// src/vault/types.ts
export type SkinRarity = 'COMMON'|'RARE'|'EPIC'|'LEGENDARY'|'CELESTIAL'|'PRIMORDIAL';
export interface VaultView { /* as today, plus */ pity: Record<'epic'|'legendary'|'celestial'|'primordial', number>;
  odds: { rarity: SkinRarity; chance: number; total: number; have: number }[]; favourites: readonly string[]; pinned: string | null; }
// VaultController, new: favourite(id): boolean; pin(id: string | null): void; markSeen(id): void
```
`registry` works beside you on `src/vault/catalog.ts` and `src/vault/skins/`: you read `SKINS` and `skinById` from the catalog and nothing else.

## Look at, to judge
- A table printed by the pacing player: keys an hour by source for 12 hours, against the design's 28.5 (accept 26 to 31 with Titans added by hand).
- 400 simulated collectors with the real `rollSkin`: median 800 to 1,000 opens for all 67 once every pool is full (count dust as spent only when it completes the set); with today's pools nothing hangs.
- Six saves (new, early, mid, late, a version 6 one, one with 300 keys) before and after: a printed diff in which nothing owned gets smaller.

## If time runs short
Leave out Fortune stars, then the floor 6 start. Never leave out: merge rules, the star floor, the pass conversion.

## Files
- Yours: src/game/streak.ts, src/game/radiant.ts, src/vault/types.ts, src/vault/model.ts, src/vault/stars.ts, src/pass/data.ts, src/pass/model.ts, src/dig/model.ts, src/dig/data.ts
- Yours: the key and dust words in src/dig/ui.ts, src/dig/uiCamp.ts, src/pass/ui.ts, src/titan/data.ts (rankPrize only)
- Yours: tests/vault.test.ts, pass.test.ts, rewards.test.ts, storage.test.ts, cloud.test.ts, economy.test.ts, pacing.ts, pacing.test.ts
- Yours in this batch, shared later: `src/shared/types.ts`, `src/game/engine.ts`, `src/game/balance.ts`, `src/game/debugHook.ts`, `src/save/storage.ts`, `src/save/cloud.ts`, `src/data/rewards.ts`. Small edits, keep what others wrote.
- Not yours in this batch: kit: kit, drawers.ts, celebrate.ts, styles.css, icons.ts, hud.ts, chrome.css, objective.ts, geode.spec.ts; smooth: main.ts, renderer.ts, sound.ts; registry: vite.art.ts.
- Beside you work: company, kit, smooth, registry, hammers-a. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-rules --emptyOutDir
E2E_PORT=4330 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
