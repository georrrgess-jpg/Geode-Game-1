# Work order W2 `vault-show` (half of `vault-dig`): a vault that builds to its best find and never runs dry

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; all of `# audit:vault` in
`/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md` (pictures in `audit/vault/`), and in `# audit:meta` "The
vault gives everything away in minutes, then pays duplicates for ever". Then `src/vault/types.ts`,
`model.ts`, `ui.ts`, `uiOpening.ts`, `cosmos.ts`, `vault.css`.
Already fixed in wave 1, do not redo: the ten-key card backs (`.vo-back`), the strike point and rest
pose on the stage, button contrast and leaked vault styles.

## Goal
The vault is the best reward screen in the game, and it wastes itself: ten-key opens show the best
find third and then again, a single open shows the prize twice with a dead gap, crafting a Legendary
shows a yellow blob, the collection is 1,000 px down a page of tables, and after an hour nearly every
key is a grey "Duplicate". Make every opening build to one reveal, and make duplicates the long game.

## Files you own
`src/vault/*` except `skinArt.ts` entries for individual skins, `skinMeta*.ts` and `catalog.ts` rows
(the skin builders own those). Seams: `src/ui/sheetShop.ts` (item 8), `tests/vault.test.ts`.

## What to build, in this order
1. **Ten keys build to the best.** Show finds sorted commons first, best last. Each back's rim
   lights in its rarity colour just before it flips; Epic or better shakes and cracks first. The
   best card stays face down in the centre and flips straight into the full reveal, once. Portrait
   cards (3-4-3 or 5 x 2), at least 70 px wide: picture, frame, and "New" or "+dust" only; the name
   shows on tap. The outcome is still decided and saved before anything plays.
2. **One reveal for a single key.** The reel stops on a face-down card with a rarity-coloured seam;
   the card flies to the centre and bursts into the skin. No second showing, no empty plinth. The
   doors open on depth: a lit treasure corridor (draw it; no new renders needed) and no blank disc
   where the lock was. After the first three openings a single key plays a 2.5 s version, and the
   full show is kept for a new skin or Epic and better. A tap still hurries any step.
3. **Honest tension.** As the lock wheel turns, the door seam climbs one step per clunk (white,
   blue, violet, gold, pearl) and stops at the TRUE rarity, with a rising note and a longer pause at
   each step. The find is already decided, so this reveals, it never teases: no step is shown that
   the find does not reach. No identical neighbours on the reel strip; filler keeps the real odds.
4. **Duplicates level the skin up.** Stars from copies owned: 2, 3, 5 and 8 copies give stars 1 to 4
   (derived from `owned[id]`, so old saves gain their stars at once and nothing new is saved). A
   duplicate plays an upgrade flourish with the star landing, never a grey tag, and still pays its
   dust. What a star does, looks only: 1 a brighter swing trail, 2 a larger impact burst, 3 a
   shimmer sweep on the head at rest, 4 a gilded rim and a gold name plate. Implement these as
   scale and overlay parameters read by the existing trail and impact code (`skinFx.ts`), not as
   per-skin art. Star pips on every card and on the stand.
5. **Keys last longer** (`types.ts`): `CRACKS_PER_KEY` 35, dig boss 1 key, a chest key on every
   second chest. The Epic guarantee counts from the first open (it does: check). The first three
   opens of a new save are drawn from 2 Commons and 1 Rare so minute five does not spend half the
   collection. Print the changed numbers in the "How to earn keys" list. Update the tests.
6. **Two tabs.** "Open": doors, the two open buttons, next key, wanted crystal, one compact
   guarantee bar. "My skins": the stand pinned on top, the grid scrolling under it; tapping a card
   updates the stand without scrolling. Odds and how to earn keys go behind an "i" button (the odds
   must stay one tap away: fair play). Locked skins are shown in full colour behind glass with a
   small lock and their rarity, with a preview strike; the stand rotates through the best unfound
   skins on first open instead of a black shape. Skins with `source` pass or titan show how they
   are earned.
7. **The stand shows the skin working.** The hammer floats over a flat plinth at 60% of its width
   with a contact shadow; every 4 s and on tap it strikes a small geode with its real trail and
   impact. On the reveal the figure grows to about 52% of the height.
8. **Crafting is a forging.** Drop the fat stamped rim (`cosmos.ts:92-117`) for a 3 px outline; show
   the real skin picture white-hot with its inner lines, cooling to true colour from the bottom up,
   on the Hammer Shop's anvil, struck three times (one player tap per blow, or by itself after 1 s
   each). The Celestial sky becomes deep midnight blue-green with gold and pearl light tinted by the
   skin's own accent; violet stays only on the Epic label and thin frame line.
9. **Shop and vault agree** (`sheetShop.ts`): the equipped card shows two slots, "Power: Wood
   Mallet" and "Look: Toadstool Thumper", with a "Change look" button into the vault.

## Rules
Odds, guarantees and dust values are shown and unchanged except where item 5 says so. Nothing is
staged. Old saves keep every skin, key and dust. No overlap or clipping at the seven sizes; text
11 px or more; opening animations use transform and opacity.

## How to check
- `npx tsc --noEmit`, `npx vitest run` (vault tests updated: star thresholds, key numbers, the
  first-three pool, the sort order never changes what was won).
- Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-vault` and take strips (the scripts in
  `audit/vault/` show how to force results): a Common single, a short single, a Celestial single, ten
  keys with one Legendary, a duplicate reaching star 2, a craft, both tabs with a locked preview, at
  390 x 745; both tabs and the ten-key result at 320 x 568 and 844 x 390. In each strip the best find
  appears once and last.

## Report
What is done of the nine; strips; numbers changed; anything in the skin art that the stars or the
preview exposed; what is left.
