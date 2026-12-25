# Work order W3 `hammer-perks`: nine special hammers that play differently

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; in `/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`, `# audit:meta`: "Three systems fight over one
hammer" and "The best hammers are free by minute 6"; the order `/tmp/claude-0/s/834942362517/scratchpad/v7/orders/w3-hammer-roles.md`
(it gives every special hammer a visible element; you give it a way to play). Then
`src/data/catalog.ts` `HAMMERS`, every `hammer ===` branch in `src/game/balance.ts`, and how
`engine.ts` applies them.
Needs merged first: `w3-hammer-roles` (kept as its own order: it owns the drawing files and the
Power sheet, you own rules, so the two do not share a file) and the wave 2 feel orders. Merge before
`w3-world` does its last ladder tuning. No Blender.

## Goal
Seven of nine special hammers are a percentage. Keep what each pays today as its floor (no owner may
earn less than now) and add to each one small thing the player DOES or WATCHES FILL, shown on the
hammer itself.

## Files you own
A new `src/game/hammerPerks.ts` (all rules and numbers), `src/ui/sheetShop.ts` and `shop.css` (the
hammer cards: what it does, in one line and one small moving picture), `tests/hammerPerks.test.ts`.
Seams: `catalog.ts` (`perk` text of the nine rows only), `balance.ts` (the `hammer ===` branches move
behind your module), `engine.ts` (events in, effects out), `src/render/hammerElement.ts` (one call:
draw the charge pips returned by `perkView()`), `src/dig/data.ts` only if a Dig hammer line must
change its words.

## The nine
| Hammer | Kept from today | New way to play | Shown as |
|---|---|---|---|
| Magnet Mallet | +25% coins | the needle slows by 30% while it is inside the green | blue arcs between needle and window |
| Streak-Guard | saves a broken streak | the shield comes back after 20 s or after 3 Perfects, whichever is first | three shield pips |
| Fever Crusher | Gold Fever every 15 cracks | a Perfect counts 2 toward Fever, a Jackpot 3 | flames on the Fever counter jump |
| Prism Cutter | wider Jackpot core, +1 gem | Jackpots in a row give 1, then 2, then 3 gems; a lesser hit resets | three prism facets light up |
| Lucky Gavel | +20% rare rocks | every Common cracked fills one of 7 clover leaves; at 7 the next rock is Rare or better, and the card says so | a clover that fills |
| Cosmic Breaker | +50% coins, wider Perfect | each Perfect sets a star in orbit; with 5 the next hit is a Cosmic strike paying 5x | orbiting stars |
| Depth Drill | +30% coins, chests sooner | opens an Armored rock in one hit; a Perfect counts twice toward the chest | drill spins up |
| Ember Maul | +40% coins, longer Fever | each Perfect outside Fever banks an ember, up to 6; each ember adds 0.5 s to the next Fever | coals on the haft |
| Starfall | +70% coins, more golden rocks | a Jackpot calls a falling star: the next rock is golden 1 time in 4, and the card shows that number | a star waits over the bench |
All odds are printed where they apply. Charges are kept in memory for the session only (no save
change) and reset when the hammer is changed, which the card says plainly.
Also settle the words: the Hammer Shop card, the Dig's Depths rows and the stage tip use the same
one line for each hammer, held once in `hammerPerks.ts`.

## How to check
`npx tsc --noEmit`; `npx vitest run` with `tests/hammerPerks.test.ts`: for each hammer, 20,000
simulated cracks with a fixed seed pay at least what today's rule pays and at most 12% more; each
charge fills and spends as written; Lucky's guarantee; Starfall's 1 in 4 within tolerance. Report
the pacing change for the pacing player. Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-perks`; one strip per hammer at
390 x 745 showing the charge empty, filling and spent, and the shop card.

## Report
Per hammer: done or not, measured gain; seam lines; pictures.
