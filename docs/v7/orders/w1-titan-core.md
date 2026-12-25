# Work order W1 `titan-core`: the rules of the Titans (no screen yet)

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`, then `docs/DESIGN_V7.md` sections 5.4, 5.5, 5.6, 6.2.
Then read `src/titan/types.ts` and `src/titan/save.ts` (they exist; view entries are `TitanEntry`),
and how the Treasure Vault is wired as a model: `src/vault/model.ts` (`createVault`), and in
`src/game/engine.ts` the places where `createVault({...})` is called, where `vault` is returned, and
`globalMult()`, `grant()` and the crack bookkeeping round `state.tierCracks`.

## Goal
A Titan is the great geode of a place: a 45 second skill fight of closing rings on weak spots, three
phases, three medals. This order builds everything except the screen: fight simulation, data, the
controller in the engine, rewards, saving and tests. Wave 2 puts a screen on top, so the model must be
complete, deterministic and pleasant to drive from a UI.

## Files you own
- `src/titan/data.ts` (new): the eight `TitanDef`s and every number.
- `src/titan/fight.ts` (new): `createFight(def, tier): TitanFight`, pure, no engine, no DOM.
- `src/titan/model.ts` (new): `createTitans(deps): TitanController`.
- `tests/titan.test.ts` (new).
- `src/titan/types.ts`: you may add fields the model needs; do not rename or remove what is there.
- Seams, targeted edits only:
  - `src/shared/types.ts`: `readonly titan: TitanController;` in `Engine`, next to
    `readonly vault: VaultController`.
  - `src/game/engine.ts`: create the controller next to `createVault({...})`, return it in the engine
    object, multiply `globalMult()` by `1 + 0.01 * medals held`, and call the model after a crack is
    counted so it can wake a Titan.
  Do not add `openTitan` to the debug hook (wave 2 adds it with the screen). Do not touch
  `src/save/storage.ts`: the `titan` save section is already defaulted, sanitised and padded.

## Rules (frozen; put every number in `data.ts` as a named export)
- A Titan is `hidden` while its place is locked, `asleep` while the place has fewer than 25 cracks
  (`TITAN_WAKE_CRACKS`, the same count as mastery star 2), `awake` after that. `cracksToWake` counts down.
- Waking: when a place first reaches the count, emit `{ type: 'titan-woke', tier }` once and record the
  tier in `save.woken`. An old save may already be past the count at several places: announce those
  too, but never more than one notice per crack and never during the first crack after loading, lowest
  tier first, so there is no flood.
- A fight: three phases of 6, 8 and 10 spots (24 in all), 0.9 s of rest between phases.
  Phase 1: one spot at a time, the next opens when the last is hit or closed.
  Phase 2: pairs, the second of a pair opens 0.35 s after the first.
  Phase 3: pairs, and each pair opens 15% sooner than phase 2 pacing.
- A spot has a ring that shrinks linearly from 2.6 to 0 over `closeTime` seconds;
  `closeTime = max(0.55, (1.15 - 0.03 * (tier - 1)) * [1, 0.85, 0.72][phase])`.
- `tap(x, y)` is in unit coordinates of the Titan picture (0..1). It hits the open spot whose centre
  is within `SPOT_RADIUS = 0.11`; with two in reach, the one with the smaller ring. Grade by ring size
  at the tap: |ring - 1| <= 0.12 PERFECT (3 damage), <= 0.30 GOOD (2), otherwise GLANCE (1). A spot is
  spent by its first tap. A spot whose ring reaches 0 untouched is a MISS (0 damage). A tap on no spot
  returns null and changes nothing.
- Health 44 (`TITAN_HP`). The fight is won the moment health reaches 0, and lost when the last spot is
  spent with health left. Score = damage dealt, plus 2 for each spot never opened because of an early
  win, so finishing fast scores more.
- Medal on a win: gold when at least 85% of taps were PERFECT and there was no MISS; silver when at
  least 60% PERFECT and at most 3 MISS; else bronze. A loss gives no medal. `save.medals[tier - 1]`
  only ever goes up; `save.best` keeps the highest score; `save.attempts` counts every finished or
  abandoned fight that had at least one spot open.
- The order of anchors is fixed per tier: a seeded shuffle of the def's 7 anchors (seed = tier), never
  the same anchor twice in a row, never both spots of a pair closer than 0.3 apart. No randomness
  anywhere else: identical inputs give identical fights.
- Rewards, paid by the controller when a fight ends, through the engine's existing `grant()` path so
  HUD and sound react: first win at a place 3 vault keys (`KeySource` 'titan') and `20 + 10 * tier`
  gems; each medal step gained (bronze, silver, gold count one each, so a first gold pays three steps)
  `5 * tier` gems. Each medal step held adds 1% to `globalMult()` for good. Emit `titan-result` with
  the rewards actually paid (empty on a loss or when nothing new was earned) and save at once. A fight
  that was begun and never finished pays nothing and changes nothing but `attempts`.
- `begin(tier)` returns null unless that Titan is awake. Only one fight at a time: beginning another
  abandons the first. The controller pays when `view().done` first becomes non-null inside `update`
  or `tap`, exactly once.

## Data
Ids and names (final): 1 `pebble` The River Warden, 2 `basalt` The Basalt Colossus, 3 `sandstone` The
Canyon Sphinx Stone, 4 `amethyst` The Grotto Heart, 5 `frost` The Glacier King, 6 `magma` The Rift
Furnace, 7 `royal` The Crowned Vault, 8 `meteor` The Fallen Star. A tier above 8 has no Titan yet:
`view()` lists only tiers that have a def, and nothing may throw for tier 9 to 12.
Write one plain sentence of blurb each (sentence case, no dashes).
Anchors: 7 per Titan inside the ellipse centred (0.5, 0.52) with radii (0.34, 0.36), at least 0.2
apart, none within 0.13 of the picture edge. Give each Titan its own pattern (a crown of spots for the
royal one, a spiral for the meteor, and so on); the wave 2 artist will model weak spots at exactly
these positions, so export them clearly and never change them afterwards.
Also export `fightLength(tier)`: seconds from the first spot opening to the last closing with no taps,
and keep it between 30 and 50 for every tier (assert it in a test).

## Helpers for the screen builder (wave 2)
In `fight.ts`, `view()` must give all a renderer needs without recomputing rules: phase, health, each
open spot's position, ring and grade windows (export `PERFECT_BAND`, `GOOD_BAND`), time left in a
rest, running counts of perfect, good, glance and miss, and `done`. Export a small
`titanText(result)` in `model.ts` returning the headline and one line ("Gold medal. Flawless.") in
plain sentence-case words.

## Tests (`tests/titan.test.ts`, must cover section 6.2)
- A script that taps every spot at ring 1.0 wins gold at every tier 1 to 8.
- A script that taps 0.2 s late wins bronze or silver, never gold; one that never taps loses with no
  medal and no reward.
- Two runs with the same inputs are identical; anchors never repeat back to back.
- Medals never go down (gold then bronze stays gold); rewards are paid once per step: replaying a
  gold pays nothing; bronze then gold pays two more steps.
- `globalMult()` rises by exactly 1% a step.
- Waking: 24 cracks asleep, the 25th emits `titan-woke` once; an old save with three places past the
  count announces them over three separate cracks, lowest tier first, never on the first crack.
- A save from before v7 (no `titan` section) loads with no medals and plays.
- The pacing suite is untouched and still passes (the bot never fights).
Run `npx tsc --noEmit` and `npx vitest run` (all 335 plus yours).

## Report
Files and seam lines changed; the exported names the screen builder will use; `fightLength` per tier;
test results; any rule above that proved wrong or unpleasant when simulated (for example a tier where
gold is unreachable at human reaction times: a 60 ms tap jitter script should still be able to reach
silver at tier 8; tell me the numbers).

---
**The change below came after the order was first given. Where it differs, it wins. If you find work built to the older text, bring it in line.**

# Change to work order `titan-core` (from the director, after the progression review). This replaces the parts named.

Reason: as first written, all three medals came from one fight that wakes 3 minutes after a place
opens and pays less than one Power upgrade. A Titan must fill the long gaps between places. The save
shape and the type names do not change; their meaning does.

## 1. Medals are ranks (replaces "Medals" and "Waking")
- A Titan has three ranks, each its own fight. `save.medals[tier - 1]` is the highest rank beaten
  (0 none, 1 rank I, 2 rank II, 3 rank III). There are no accuracy medals any more: winning the
  rank's fight is the medal. `best` keeps the best score per Titan (any rank) for bragging only.
- Rank r can be fought when rank r - 1 is beaten AND the place has `TITAN_WAKE[r - 1]` cracks:
  `TITAN_WAKE = [25, 100, 300]` (mastery stars 2, 3 and 4). Export it from `data.ts`; the economy
  builder may ask for other numbers later.
- `begin(tier)` fights the next unbeaten rank that is awake; when all awake ranks are beaten it
  replays the highest beaten one for score only (no reward). `TitanEntry` needs: `rank` (beaten),
  `nextRank` (1..3 or null), `cracksToWake` (to the next rank, 0 when awake), `state`.
- `titan-woke` fires once per rank that becomes fightable (same no-flood rule). `save.woken` stores
  `tier * 10 + rank`. If the event type has no `rank` field, ask the lead to add `rank: 1 | 2 | 3`.

## 2. The three fights (replaces the single fight; phases, grading and health stay as written)
- Rank I: as written.
- Rank II: every `closeTime` x 0.88, and decoys. A decoy is a spot with `kind: 'decoy'` (add `kind:
  'weak' | 'decoy'` to the spot view): it opens and closes like a spot, tapping it is a MISS and
  costs the Titan nothing; leaving it alone is correct and is not counted. Phase 2 has 2 decoys,
  phase 3 has 3, opening beside a real spot. Decoys are extra: the 24 real spots remain.
- Rank III: every `closeTime` x 0.78 (the 0.55 s floor stays), the rank II decoys, and in phase 3 the
  real spots drift: each moves in a straight line from its anchor toward the next anchor at 0.12
  picture widths a second while open. `tap` tests against the spot's current position.
- Win and loss as written (health 44, win at 0, lose when the last real spot is spent).
- `fightLength` stays between 30 and 50 s for every tier and rank.

## 3. Rewards (replaces "Rewards")
- Rank I: 3 vault keys and 1 geode chest.
- Rank II: `10 * tier` gems and +5% coins everywhere for good.
- Rank III: 5 vault keys, +5% coins everywhere for good, and the place's trophy (a flag the screen
  builder reads: rank 3 = trophy owned).
- `globalMult()` is multiplied by `1 + 0.05 * (number of rank II and rank III wins held over all
  places)`. A loss pays nothing and costs nothing. Rewards are paid once per rank, ever.

## 4. Tests (replace the medal tests)
- A perfect script wins every rank at every tier. A script that never taps loses every rank.
- A script that taps every spot it sees, decoys included, records at least 3 misses at rank II; a
  script that skips decoys and taps at ring 1.0 wins with none.
- A script with 60 ms of tap jitter and 250 ms reaction wins rank I at every tier and rank III at
  tier 1; report what it does at rank III, tier 8.
- Rank order is enforced (rank II cannot be begun before rank I is beaten or before 100 cracks).
- Rewards once per rank; `globalMult()` rises by exactly 5% for rank II and again for rank III.
- Waking: one `titan-woke` per rank, no flood for an old save.
Everything else in the order stands (determinism, anchors, seams, helpers for the screen builder).
