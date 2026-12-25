# Geode Crack v7: the Grand Expedition

Status: DRAFT 1 (before the reviewers' findings). Sections marked OPEN are settled in draft 2.

## 1. Vision
Until now the game was one room that slowly got richer. In v7 the workbench travels. Every place is a
real location you can see behind the bench, with its own light, weather, music colour and a great
Titan geode that guards it. The collection gets a second, shining layer (Radiant crystals), the vault
doubles its wardrobe, and a free 28-day expedition gives a reason to come back that never asks for
money or makes anyone feel behind. Under all of it the break itself gets lighter to draw, because a
smooth crack is the product. Rule of scope: a feature ships polished or it moves to the next wave.

## 2. What is in, what is cut

| Feature | Verdict | Wave |
|---|---|---|
| Place scenery on the main stage (8 places) | IN, the headline | 1 |
| Smoother breaks, measured | IN | 1 |
| Vault skins 15 to 30 (6 + 5 + 4) | IN | 1, 2, 3 |
| Titans: one boss geode per place, three medals, trophy | IN (rules in wave 1, screen in wave 2) | 1 + 2 |
| Radiant crystals | IN, as a live canvas treatment, no new renders | 2 |
| Stage creature with a prize (the cart mole) | IN | 2 |
| Streak, Gold Fever and Mega feel pass | IN, shaped by the core loop review | 2 |
| Four new places (9 to 12), 24 crystals, shells, islands, backdrops, Titans | IN, after the first eight | 3 |
| Free expedition pass (28 days, daily and weekly quests) | IN | 3 |
| Trophy shelf (Titan trophies shown on the place card and the stage shelf) | IN, small | 2 |
| Achievements screen / separate trophy room | CUT (goals, shelf, medals and the pass already cover it) | - |
| Second cosmetic kind (bench stages, needle styles, break effects) | CUT for v7; skins get impact effects instead | - |
| Interleaving new places between old ones | CUT: it would renumber saved places | - |

## 3. Decisions that shape everything

### 3.1 Place and era live together
- **Place = where you are.** It owns everything behind the bench: a rendered backdrop, a foreground
  dressing layer, drifting ambient life (motes, snow, embers, fireflies) and the fever tint.
- **Era = what you own.** It keeps the bench, plinth, lamp, shelf and props (the workshop kit that
  grows with the artisan level). The wall, window frame and window view of the room are retired from
  the main stage. They stay in the repository as the fallback when a place picture is missing (rule 8)
  and for the era thumbnails on the Level Road.
- The lamp hangs from an awning band that every backdrop carries along its top edge. The shelf hangs
  from the same awning on two cords drawn in code.
- The `window` secret keeps its id and hotspot: it becomes the landmark of the place (lighthouse,
  water mill, ice arch). Each backdrop puts its landmark there.
- Changing place plays a 0.7 s travel wipe (old scene slides and fades out, new one in); with reduced
  motion it is a plain cross-fade.

### 3.2 Twelve places without touching old saves
Places 1 to 8 keep their numbers, prices and pacing windows. Places 9 to 12 come after the Meteor
Crater as the far expedition: 9 Coral Lagoon, 10 Glowcap Hollow, 11 Storm Spire, 12 Prism Sanctum.
The eighth place is still reached at about ten hours; the last four are a long tail (targets in 6.3).
OPEN: confirm with the player that "about 10 hours to the last place" may become "about 10 hours to
the Meteor Crater, about a day of play to the Prism Sanctum".

### 3.3 Fair play
Every chance is printed where it is used (Radiant odds in Crystals, creature prizes in its tip, pass
rewards in full from day one). Titans cost nothing to try and nothing to retry. Season skins become
craftable with dust once their season ends, so nothing is lost by missing days. Nothing is sold.

## 4. Waves

Each wave ends tested, committed and playable. Order = what the player sees soonest (the player is at
place 2, level 5, so late-game content is last).

**Wave 1 (about 90 min build): "It looks like I went somewhere, and it is smooth."**
1. `scenery`  code: place scenery system on the stage, ambient life, travel wipe, fallbacks.
2. `places-a` Blender: backdrops and foregrounds, places 1 to 4.
3. `places-b` Blender: backdrops and foregrounds, places 5 to 8.
4. `skins-1`  Blender + code: six new vault skins.
5. `smooth`   code: break and frame pacing work against a measured budget.
6. `titan-core` code: Titan rules, data, save and tests (no screen yet).
7. `fixes-1`  code: the top findings of the reviews (first 20 minutes, layout, menus). OPEN: scope.

**Wave 2: "There is a boss, a shining crystal and a little thief."**
Titan fight screen and art (Blender: 8 Titan geodes), Titan entry on the place plate and Map card,
trophies; Radiant crystals (engine, break treatment, Crystals sheet); the cart mole (Blender, 3
frames); streak, Fever and Mega feel pass; five more skins; fixes from the wave 1 review.

**Wave 3: "The world got bigger and it wants me back tomorrow."**
Places 9 to 12 (catalog, shells, crystals, islands, backdrops, music layers, Titans, pacing tests);
expedition pass (model, quests, sheet, three season skins plus the Titan skin); Map upgrade to twelve
stops with backdrop thumbnails.

**Wave 4 (if time remains): polish only.** Review findings, performance on the new screens, tuning.

## 5. Frozen contracts

Owners: the lead edits `src/shared/types.ts`, `src/game/engine.ts`, `src/main.ts`,
`src/save/storage.ts`, `src/data/catalog.ts`, `src/render/sprites.ts`, `vite.config.ts`, `tests/e2e`.
Builders touch those only at the seams named in their order.

### 5.1 Art files
All new art lives under `src/assets/<group>/` and is served as files beside the page, never inlined.
WebP only. `sprite(name)` and `spriteUrl(name)` keep their signatures.

| Group | Name | Size px | Alpha | Budget | Loaded |
|---|---|---|---|---|---|
| `place` | `<tier>-back` | 780 x 840 | no | 110 KB | lazy: current place, then the next one |
| `place` | `<tier>-front` | 780 x 260 | yes | 45 KB | lazy with its back |
| `place` | `<tier>-thumb` (wave 3) | 240 x 150 | no | 10 KB | with the Map |
| `titan` | `<tier>`, `<tier>-hurt`, `<tier>-broken` (wave 2) | 640 x 640 | yes | 70 KB | lazy, on entering a fight |
| `titan` | `trophy-<tier>` (wave 2) | 192 x 192 | yes | 12 KB | with the Map |
| `skins` | as today, per skin id | as today | yes | 80 KB a skin | as today |
| `critter` | `mole-0..2` (wave 2) | 160 x 128 | yes | 8 KB each | eager |

Lazy groups (`place/`, `titan/`) are never part of `preloadSprites()` without a prefix.
Total new art target for v7: under 6 MB.

### 5.2 Backdrop composition (both place builders, one look)
Canvas 780 x 840, y down. Orthographic camera, tilt 8 degrees (as `art/workshops.py`), key light warm
from the upper left, same `rig` finish. Three depth bands: far (sky or cave depth, soft, light), mid
(the landmark and the place's shapes), near (ground that runs under the bench).
- Rows 0 to 110: the awning. Striped canvas in the place's two accent colours with a scalloped lower
  edge and a brass rail; the lamp and shelf cords hang from it.
- Landmark: centred at (172, 300), inside a circle of radius 95. One clear, charming object.
- Quiet zone: the rectangle x 235 to 545, y 250 to 640 sits behind the geode. Low contrast, no small
  bright shapes, value between 25% and 45%, saturation under 45%, so every crystal colour reads on it.
- Lamp zone: circle centre (620, 215) radius 80 stays calm and a little darker than its surroundings.
- Horizon or floor line between y 470 and 520. Below y 600 only ground: the bench covers it.
- `front`: 780 x 260, aligned to the bottom of the back. Dressing only in x 0 to 150 and 630 to 780
  (plants, rocks, crystals of the place), fully transparent between. Soft contact shadow baked in.
- Purple is allowed as the main colour nowhere. Amethyst Grotto is dark teal rock with violet crystal
  accents; Meteor Crater is indigo night with cyan and gold light.

| Tier | Place | Scene | Landmark | Awning | Ambient kind |
|---|---|---|---|---|---|
| 1 | Riverbank | dawn river bend, reeds, stepping stones | water mill | cream / leaf green | `motes` (pollen) |
| 2 | Basalt Cliffs | hexagon columns over an amber sunset sea | lighthouse | cream / amber | `spray` (sea mist) |
| 3 | Sandstone Canyon | red arches, palms, a string of lanterns | arch with oasis | sand / jade | `dust` |
| 4 | Amethyst Grotto | cave mouth, teal pool, glowing clusters | giant crystal pillar | teal / violet | `glints` |
| 5 | Frozen Cavern | blue ice hall, sky through a crevasse | ice arch with aurora | white / cyan | `snow` |
| 6 | Magma Rift | obsidian ledges, lava falls, ember sky | lava fall | charcoal / orange | `embers` |
| 7 | Royal Vault | treasury hall, banners, coin heaps | round vault door | crimson / gold | `gold` (slow sparkles) |
| 8 | Meteor Crater | crater rim at night, glowing shards | fallen star | indigo / cyan | `stars` (comets) |

### 5.3 Scenery code
```ts
// src/shared/types.ts
export interface BackgroundView { era: number; place: number; time: number; feverActive: boolean }

// src/render/bgPlace.ts (owner: scenery)
export type AmbientKind = 'motes' | 'spray' | 'dust' | 'glints' | 'snow' | 'embers' | 'gold' | 'stars';
export interface PlaceLook {
  tier: number;
  ambient: AmbientKind;
  /** Sky-to-ground gradient used until the picture arrives, and when it never does. */
  fallback: [top: string, mid: string, ground: string];
  /** Tint of the light pooled on the bench and of the Gold Fever wash. */
  light: string;
}
export const PLACE_LOOKS: readonly PlaceLook[];           // index tier - 1
export const placeArtReady: (tier: number) => boolean;    // back picture decoded
export function requestPlaceArt(tier: number): void;      // starts the lazy load, idempotent
/** Paint the backdrop into a baked room canvas. False when the picture is missing: caller paints the room. */
export function paintPlaceBack(ctx: Ctx, g: Geo, tier: number): boolean;
export function paintPlaceFront(ctx: Ctx, g: Geo, tier: number): void;
```
Fit: the back picture is drawn "cover", scaled so that 780 px spans max(g.W, 0.93 x stage height),
with picture point (390, 585) on (g.cx, g.backY). The scene is baked once per (era, place, layout)
exactly as the room is today; ambient life draws at most 24 pre-baked dots per frame (12 when
`layout.lean`), with no allocation, gradient, shadowBlur or filter.

### 5.4 Save: new sections (all optional in old saves, all defaulted and sanitised)
```ts
// src/shared/types.ts, SaveState, after `vault`
  // ---- v7 ----
  titan: TitanSave;
  /** crystalId -> radiant finds. */
  radiant: Record<string, number>;
  /** Cracks since the last Radiant, for the shown guarantee. */
  radiantDry: number;
  pass: PassSave;
  critter: { caught: number; lastAt: number };

// src/titan/types.ts
export type TitanMedal = 0 | 1 | 2 | 3;                   // none, bronze, silver, gold
export interface TitanSave {
  medals: number[];     // index tier - 1, TitanMedal
  best: number[];       // best score
  attempts: number[];
  woken: number[];      // tiers whose "the Titan stirs" notice was shown
}

// src/pass/types.ts (wave 3, frozen now so storage is written once)
export interface QuestState { id: string; progress: number; claimed: boolean }
export interface PassSave {
  season: number;       // floor(local days since 2026-01-05 / 28)
  xp: number;
  claimed: number[];    // pass levels claimed
  day: string;          // YYYY-MM-DD the daily quests belong to
  daily: QuestState[];
  week: number;         // 0..3 inside the season
  weekly: QuestState[];
  /** Skin ids of finished seasons, now craftable. */
  retired: string[];
}
```
`tierCracks`, `titan.*` arrays are padded to `MAX_TIER` on load, so adding places needs no migration.
Save key and `version: 2` do not change.

### 5.5 Events and results
```ts
// GameEvent additions
  | { type: 'titan-woke'; tier: number }
  | { type: 'titan-result'; tier: number; won: boolean; medal: TitanMedal; newMedal: boolean; score: number; rewards: Reward[] }
  | { type: 'radiant'; crystalId: string; isNew: boolean; coins: number }
  | { type: 'critter'; prize: Reward }
  | { type: 'pass-xp'; xp: number; level: number }
  | { type: 'pass-claimed'; level: number; rewards: Reward[] }
// CrackResult additions
  radiant: boolean;       // this find was the shining variant
  isNewRadiant: boolean;
// payout source additions: 'titan' | 'critter' | 'pass'
// KeySource additions: 'titan' | 'radiant' | 'pass'  (KEY_REWARD: titan 3, radiant 1, pass 1)
// RewardKind additions: 'keys' | 'skin'   (Reward.skin?: string)
// Engine additions
  readonly titan: TitanController;
  radiantInfo(): { found: number; total: number; odds: Record<HitGrade, number>; guaranteeIn: number };
  claimCritter(): Reward | null;
// GeodeDebug additions
  forcePlace(tier: number): void;      // unlock up to and select
  forceRadiant(): void;                // the next crack is Radiant
  openTitan(tier: number): void;
  forceCritter(): void;
```

### 5.6 Titans (rules frozen for `titan-core`)
A Titan is the great geode of a place. It wakes when that place reaches mastery star 2 (25 cracks
there). A fight is free, takes about 45 seconds and can be retried at once.

```ts
// src/titan/types.ts
export interface TitanDef {
  tier: number; id: string; name: string;           // e.g. 2, 'basalt', 'The Basalt Colossus'
  blurb: string;
  /** Unit positions (0..1 of the Titan picture) where weak spots can open. 7 anchors. */
  anchors: ReadonlyArray<readonly [number, number]>;
}
export type SpotGrade = 'MISS' | 'GLANCE' | 'GOOD' | 'PERFECT';
export interface Spot { id: number; anchor: number; opensAt: number; closeTime: number }
export interface FightView {
  phase: 0 | 1 | 2; time: number; hp: number; hpMax: number;
  spots: ReadonlyArray<{ id: number; x: number; y: number; ring: number }>;  // ring: 2.6 closing to 0, 1 = on the spot
  done: null | { won: boolean; medal: TitanMedal; score: number; perfect: number; miss: number };
}
export interface TitanFight {
  update(dt: number): void;
  /** Tap in unit coordinates. Returns what it hit, or null if no spot is under the finger. */
  tap(x: number, y: number): { id: number; grade: SpotGrade } | null;
  view(): FightView;
}
export interface TitanView {
  titans: ReadonlyArray<{ tier: number; def: TitanDef; state: 'hidden' | 'asleep' | 'awake'; medal: TitanMedal; best: number; cracksToWake: number }>;
  coinBonus: number;      // 0.01 per medal held
}
export interface TitanController {
  view(): TitanView;
  /** Null if that Titan is not awake. Pays and saves by itself when the fight ends. */
  begin(tier: number): TitanFight | null;
}
```
Numbers (`src/titan/data.ts`):
- Three phases of 6, 8 and 10 spots. Phase 1 one spot at a time; phase 2 pairs opening 0.35 s apart;
  phase 3 pairs, and each closed spot's successor opens 15% sooner. 0.9 s rest between phases.
- `closeTime` = max(0.55, (1.15 - 0.03 x (tier - 1)) x [1, 0.85, 0.72][phase]) seconds, ring from 2.6 to 0.
- Grade by ring size at the tap: |ring - 1| up to 0.12 PERFECT (3 damage), up to 0.30 GOOD (2), any
  other tap on the spot GLANCE (1). A spot that closes untouched is a MISS (0). A tap on no spot does
  nothing. Hit radius of a spot: 0.11 of the picture width, never under 32 CSS px on screen.
- Titan health = 44 (61% of the 72 a flawless fight deals). Health at 0 wins at once.
- Medals: bronze = a win; silver = a win with at least 60% of taps PERFECT and at most 3 misses;
  gold = at least 85% PERFECT and no miss. A medal is never lost.
- The spot order of a Titan is fixed by its tier (seeded), so a fight can be learned. No randomness
  decides a result.
- Rewards: first win 3 keys and 20 + 10 x tier gems; each new medal 5 x tier gems and +1% coins
  everywhere for good (shown as "Titan medals +N%"); gold shows the trophy gilded.
- Ids and names: 1 `pebble` The River Warden, 2 `basalt` The Basalt Colossus, 3 `sandstone` The
  Canyon Sphinx Stone, 4 `amethyst` The Grotto Heart, 5 `frost` The Glacier King, 6 `magma` The Rift
  Furnace, 7 `royal` The Crowned Vault, 8 `meteor` The Fallen Star.

### 5.7 Radiant crystals (wave 2)
- Only a crystal already on the shelf can come out Radiant. Chance by the grade of the opening hit:
  MISS 0, GOOD 1 in 120, PERFECT 1 in 60, JACKPOT 1 in 30. Guarantee: the 200th crack without one.
  Chances and the guarantee counter are shown in the Crystals sheet.
- A Radiant find pays 3 times that crack. The first Radiant of each crystal: 1 key and +0.5% coins
  for good. Radiant counts appear as a second row on each place shelf ("Radiant 0/6").
- Look: no new renders. `crystalArt` gets a cached radiant treatment (iridescent sweep, white core,
  eight-point star glints), built once per crystal off the hot path. The break shows a prism flash
  and the word "Radiant" in the news band.

### 5.8 Skins
`SkinDef` gains `source?: 'vault' | 'pass' | 'titan'` (default vault). Only vault skins are in the
vault pool and odds table; rarity odds do not change. Ids are final:

| Wave | Id | Name | Rarity | Source |
|---|---|---|---|---|
| 1 | `acorncap` | Acorn Knocker | COMMON | vault |
| 1 | `sandbucket` | Beach Bucket | COMMON | vault |
| 1 | `honeycomb` | Honey Hive | RARE | vault |
| 1 | `paperlantern` | Festival Lantern | RARE | vault |
| 1 | `cactusbloom` | Cactus Bloom | EPIC | vault |
| 1 | `dragonkiln` | Dragon Kiln | LEGENDARY | vault |
| 2 | `teacup` | Porcelain Teacup | COMMON | vault |
| 2 | `snowglobe` | Snow Globe | RARE | vault |
| 2 | `coralcrown` | Coral Crown | EPIC | vault |
| 2 | `moonwell` | Moon Well | LEGENDARY | vault |
| 2 | `comettail` | Comet Tail | CELESTIAL | vault |
| 3 | `compassrose` | Compass Rose | RARE | pass level 10 |
| 3 | `windchime` | Wind Chime | EPIC | pass level 20 |
| 3 | `goldenglobe` | Golden Globe | LEGENDARY | pass level 30 |
| 3 | `titanfist` | Titan Knuckle | LEGENDARY | all eight gold medals |

New skins are made by `art/skins2.py` (imports `skins_lib`, `hammers_lib`), which writes
`src/vault/skinMeta2.ts`; `skinMeta.ts` and `art/skins.py` are not edited.

### 5.9 The cart mole (wave 2)
A small mole pushing a mine cart crosses the front lip of the bench in 6 s, only while the phase is
IDLE and no offer or sheet is up, once every 3 to 6 minutes of active play. Tap it (target 56 px) for
a prize: 60% coins (5 cracks' worth), 30% gems (2 to 5), 10% one vault key. Missing it costs nothing
and nothing says so.

### 5.10 Expedition pass (wave 3)
30 levels of 100 xp. Three daily quests (20, 30, 40 xp) and three weekly quests (150 xp each); a full
season offers about 4,300 xp, so about 70% of it finishes the track. Every level's reward is visible
from day one. At the season's end earned but unclaimed rewards are paid by themselves, and the three
season skins join the dust craft list. No timers on screen except "N days left" in the sheet header.

### 5.11 Performance budget (OPEN: numbers set from the performance review)
Measured by one script the lead owns (`perf.cjs`: 390 x 745, dpr 2, CPU throttle 4x, a forced MYTHIC
break, frames from impact to +1.6 s). Draft targets: 95th percentile frame at most 20 ms, worst frame
at most 34 ms, no canvas or image created and no `getImageData` inside that window, idle frame cost
no higher than today with the place scenery on.

## 6. Acceptance criteria

### 6.1 Place scenery
- Looking: at each of the eight places the stage shows that place; two neighbouring places can be told
  apart at a glance from a 120 px thumbnail; the geode, crystal and hammer read clearly on every one
  (checked on a COMMON grey rock and on a MYTHIC break).
- Looking: no room wall or window is visible when place art is present; lamp and shelf look hung.
- Test: with `src/assets/place` removed, the game runs and shows the old room. With the picture
  delayed 5 s, the fallback gradient shows first and the picture fades in without a jump.
- Test: `window`, `lamp`, `cat` secrets still fire at all seven viewport sizes.
- Test: selecting another place swaps the scene within 0.8 s; frame cost while idle is not above today.

### 6.2 Titans
- Test (unit): a perfect script wins gold on every tier; a script that taps 0.2 s late wins bronze or
  silver; a script that never taps loses; results are identical for identical inputs; medals never
  go down; rewards are paid once per medal; old saves load with no medals.
- Looking (wave 2): the ring and spot are readable at 320 x 568; the Titan visibly cracks per phase.

### 6.3 Places 9 to 12 (wave 3)
Pacing test extended: places 2 to 8 unchanged; 9 at 750 to 900 min, 10 at 960 to 1,140, 11 at 1,200
to 1,440, 12 at 1,500 to 1,800. Prices start from 6e11, 5e12, 4e13, 3e14 and are tuned by the test.

### 6.4 Everything
`npx tsc --noEmit`, `npx vitest run` and the Playwright suite pass; no overlap, clipping or truncated
text at the seven sizes; old saves load unchanged (storage tests gain a v6 fixture).
