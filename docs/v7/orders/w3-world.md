# Work order W3 `world`: twelve places in the game, on a ladder that reaches the last one in ten hours

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; `docs/DESIGN_V7.md` sections 3.2 and 5; `/tmp/claude-0/s/834942362517/scratchpad/v7/orders/w3-content.md`
(every name, id, colour and anchor: use it exactly); the wave 1 economy order and its report (ask
the lead) for today's numbers and simulator; in `/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`, `# audit:meta`: "New places
arrive too slowly" and the note on the hard-coded `[1..8]` lists.
Needs merged first: wave 1 `economy` and `scenery`; wave 2 `titan-screen`, `radiant-mole` and the
three feel orders, and for the LAST tuning pass wave 3 `place-rules`, `hammer-perks` and `buddies`
(they all move income; the ladder is tuned last, so start with the data and fallbacks and tune again
when those three are in). The art for places 9 to 12 arrives
from `places-c`, `rocks`, `crystals`, `map-art` and `titans-c`; the game must run with any of it
missing (rule 8), so you do not wait for it.

## Files you own
`src/data/catalog.ts` (the four new rows, unlock prices and base values of all twelve), `src/game/
balance.ts` (prices and caps only), `src/data/rewards.ts`, `src/data/ranks.ts`,
`src/titan/data.ts` (four new Titans), `src/render/geodeShell.ts`, `src/render/palettes.ts`,
`src/render/geodeMeta.ts` and `crystalMeta.ts` merges, `src/audio/score.ts` and `music.ts` (the
`PLACES` table: four new music colours built from the existing instruments), `tests/pacing.ts`,
`tests/pacing.test.ts`, `tests/economy.test.ts`, a new `tests/ladder.test.ts`.
Seams: `src/shared/types.ts` (`Silhouette` gains `'coral' | 'glowcap' | 'storm' | 'prismatic'`, the
`1..8` comments); `src/render/bgPlace.ts` (four `PLACE_LOOKS` entries from the content table);
`src/ui/objective.ts:102` and `src/ui/hud.ts:555` (replace the `[1..8]` lists with `MAX_TIER`);
`src/dig/uiArt.ts` if a mood is indexed by place. Grep for every other literal 8 that means "number
of places" and list what you changed.
Not yours: the Map sheet (`w3-map`), the pass, anything in `art/`.

## What to build
1. **The four places** as data, exactly from the content table: tier rows, 24 crystals, Titans with
   their anchors, silhouettes and materials (take the colours from the `rocks` builder's report if it
   exists, else derive from shell and accent), palettes, place looks, music colours. Each new place
   introduces one thing in its rocks: the rules themselves are built by `w3-place-rules` (keyed by place number, they switch on
   when your rows exist); you only give places 9 to 12 the harder meter patterns.
2. **Missing art never shows a hole.** For tiers 9 to 12 confirm each fallback by removing the
   files: drawn rock from the silhouette and material, drawn crystal, gradient scenery, drawn Titan.
3. **The ladder.** Target for the average simulated player (seeds 12345, 777, 4242): places open at
   about 9, 26 and 56 minutes, then 1.5, 2.1, 2.9, 3.8, 4.9, 6.2, 8.6 and 10.5 hours; windows of plus
   or minus 12%. The freer spender reaches place 12 inside 15 hours. HARD RULE: no save may earn less
   per crack at any place than after wave 1. So base values of places 1 to 8 never go below the wave
   1 numbers; reach the targets by lowering unlock prices of places 4 to 8 and the upgrade prices
   that gate them, and by raising pay at places 3 to 8 if needed. Places 9 to 12 start at base
   values 25,000, 60,000, 150,000, 400,000 and unlock prices 20B, 100B, 500B, 2.5T. Round prices.
   Level 40 at about ten hours and the other level tests keep their bounds; Power maximums are
   re-checked so nothing sits at its cap for more than 10 minutes.
4. **`tests/ladder.test.ts`**: the wave 1 base value of each of the eight places is written into the
   test as constants; it fails if any current base value is lower, and if any upgrade price at a
   given level is higher than its wave 1 price.
5. **Old saves.** A save past the old last place keeps everything; a save with more coins than the
   new unlock price of the next place simply can unlock it. A player who already bought an upgrade
   for more than it now costs gets nothing back and loses nothing: say so in one line the first time
   the Map opens after the update (hand the lead the text: "Places now open sooner. Four new places
   lie beyond the Meteor Crater.").
6. The pacing test's bot fights Titans when awake, takes Radiants and catches the mole only if those
   helpers exist in `tests/pacing.ts`; add the Titan fight (a perfect script) so its coin bonus is
   inside the simulation.

## How to check
`npx tsc --noEmit`; `npx vitest run` (pacing alone while tuning). Per seed: the minute each of the
twelve places opened, longest lull in the first two hours, longest stretch with nothing affordable,
longest at the Power maximum, level by hour. Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-world`; `forcePlace(9..12)`
pictures of the stage, a break, the Crystals sheet row and the Titan card at 390 x 745, with the art
present and with it removed.

## Report
Every number changed (old, new, why); the tables; the ladder test; the list of literal-8 fixes;
pictures; what is left.
