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
