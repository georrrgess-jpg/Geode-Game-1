# Geode Crack v7: the Grand Expedition

Status: DRAFT 2. Settled against eight play reviews (progression, first 20 minutes, performance, Deep
Dig, vault, art, feel, layout). Work orders live outside the repository; this file is the design.

## 1. Vision
Until now the game was one room that slowly got richer. In v7 the workbench travels: every place is a
real location behind the bench, guarded by a Titan with a face. But the reviews agree on what matters
more than any new system: the break itself. A player cracks a rock every four seconds for hours, so
v7 spends most of its effort there: the hammer is seen to hit, the crystal is seen before the coins,
no two breaks look alike, Gold Fever is a frenzy, a streak is a climb, the meter asks new questions.
Around that, things arrive when the player needs them (a new place about every half hour early on,
a Titan rank in each gap), and nothing new is allowed to add noise: one attention channel, a HUD that
rests, a picture that stays sharp and smooth. Rule of scope: a feature ships polished or it moves on.

## 2. What the reviews changed
| Draft 1 | Draft 2 | Why |
|---|---|---|
| Titans: one fight, three accuracy medals, wake at 25 cracks | Three ranks, each its own fight, waking at 25, 100 and 300 cracks | one fight was over three minutes after a place opened and paid less than one upgrade |
| Radiant: one chance for every crystal | Chance scaled by rarity, guarantee aimed at a missing one, row bonus | a Mythic Radiant would have taken about 13 hours at one place |
| Places 9 to 12 as a tail after ten hours | Wave 1 fixes the early curve; wave 3 re-lays the whole ladder so the twelfth place is the ten hour goal | this player would not have seen a new place for days |
| Skins: 15 more of the same kind | New colours, nameable shapes, themed hafts; repeats cut; duplicates become stars | 10 of 15 skins were orange-brown mallets; 98% of keys were duplicates |
| Pass: three daily and three weekly quests | Fed by ordinary goals, lives on the Goals screen, first skin at level 3, no weeklies | it stopped after 15 minutes a day |
| Cart mole on the bench front, only while idle | His band takes no swings while he crosses; he carries a visible prize | he would have stolen swings and broken streaks |
| Performance: a millisecond budget | A budget of counts (canvases, readbacks, loops, layers, nodes) | counts are stable on any machine |
| (not in draft 1) | The whole feel group; the first minutes; stage legibility; economy | the feel review held the most valuable findings of all |

## 3. Decisions

### 3.1 Place and era
Place owns everything behind the bench: a rendered backdrop, foreground dressing, ambient life, the
light on the bench and the fever tint. Era keeps the bench, plinth, lamp, shelf and props. The old
room wall and window remain only as the fallback when place art is missing and as Level Road
thumbnails; the road's "New room" prizes are relabelled "Bench upgrade". Every backdrop carries an
awning the lamp and shelf hang from, and its landmark is the old `window` secret.

### 3.2 The ladder
- **Wave 1 (eight places):** place 3 at 19 to 26 minutes (was 35 to 50), place 4 at 50 to 64, 5 at
  98 to 125, 6 at 175 to 220, 7 at 310 to 380, 8 at about ten hours. No stretch over 4 minutes with
  nothing new in the first two hours; Power maximums raised so nothing sits at its cap for more than
  10 minutes; the test player claims shelves like a real one; goals keep growing past lap three.
- **Wave 3 (twelve places):** the ladder is re-laid so the LAST place is the ten hour goal, as the
  player asked. Target for the average simulated player: places open at about 9, 26 and 56 minutes,
  then 1.5, 2.1, 2.9, 3.8, 4.9, 6.2, 8.6 and 10.5 hours. Hard rule: no save may earn less per crack
  at any place than it does after wave 1. The target is reached by lowering the unlock prices of the
  later places and the upgrade prices that gate them (starting unlock prices 0, 60K, 1.5M, 10M, 55M,
  240M, 1.1B, 4.5B, 20B, 100B, 500B, 2.5T, tuned by the simulator) and, where needed, by raising pay
  at places 3 to 8, never by cutting pay. Places 9 to 12 pay more than place 8 in the same ratio the
  earlier steps use. A unit test compares the base value of every place with the wave 1 numbers and
  fails if any is lower. Numbers keep their places: no renumbering, no save change.
- Titans never gate a place.

### 3.3 One attention channel
The objective bar shows the single best next thing, in order: place affordable, Titan awake, goal
done, level prize, chest, daily gift, five or more keys; otherwise "Next: Sandstone Canyon 34%" on a
square-root bar. At most two red badges on screen; others are a quiet gold dot. At most six looping
animations at idle. New systems open one at a time: Titans at place 2, Radiants when the first shelf
fills, the pass at level 8. New saves meet the interface piece by piece; old saves see no change.

### 3.4 Fair play
Every chance is printed where it is used. The rarity jump is honest by construction: the true rarity
is rolled at spawn as always and some shells merely show a step lower. Vault tension lights only
steps the find really reaches. Titans, retries, the mole and the pass cost nothing and punish
nothing. Season skins become craftable when their season ends. Nothing is sold.

## 4. Waves (work ends 13:00 UTC; every wave ends tested, committed and playable)

**Standing rule, from the player: every wave gives all three.** New content (things to find and
places to go), better mechanics (things to do that were not there), and better looks of what is
already there. A wave that lacks one of the three is not ready to ship; if an order slips, another
of the same kind is pulled forward.

| Wave | Content | Mechanics | Looks |
|---|---|---|---|
| 1 | scenery for places 1 to 8, six skins | Titan rules, a ladder with no lulls, a first ten minutes that teaches by play | smooth breaks, legible text and layout, stage-clear fixes |
| 2 | eight Titans, Radiant crystals, the cart mole, five skins | the feel group (finds, meter patterns, streak, Gold Fever taps), Titan fights, Deep Dig reach | the break as a show, the vault reveal, sound |
| 3 | places 9 to 12 with rocks, 24 crystals and four Titans, the pass with four prize skins | a rule for every place, hammers that play differently, buddies with jobs, Deep Dig tools and doors, pass quests | stage light, cradle and meter, one standard for menus and reward screens, the Map, Mythics and rocks without purple, hammer roles, Deep Dig tiles |
| 4 (outline) | relic sets, mastery tasks for places already cleared, a second set of prize skins | whatever the reviews of waves 2 and 3 find weakest; goal variety (quick, skill, journey); gem sinks | landscape and tablet layouts, the intro film, anything the fresh pictures still show below standard |

**Wave 1, building now: "It looks like I went somewhere, it is smooth, and the next place is close."**
`scenery`, `places-a`, `places-b` (stage scenery for places 1 to 8); `smooth` (nothing created during
a break, a quality ratchet that recovers, sound work off the first seconds, a resting HUD, 12 nodes a
crack); `fixes-1` (slim place plate, crown always visible, the strike seen, ten-key card backs);
`legible` (contrast, text sizes, header, automatic layout check); `economy` (3.2); `first-minutes`
(never dim a reward, Claim taught, the player's tap lands the film's blow, returning players in two
seconds, staged interface for new saves); `skins-1` (six skins); `titan-core` (rules, save, tests).

**Wave 2: "Every crack is a show, and there is a boss."**
`break-show`, `fever-streak`, `timing` (section 5.5, after the lead lays the feel contract);
`titan-art-a`, `titan-art-b`, `titan-screen`; `radiant-mole`; `sound`; `vault-show`; `dig-reach`;
`skins-2` (rubber duck, boombox, jade dragonfly, sun scarab, world tree).

**Wave 3: "The world got bigger, plays differently everywhere, and looks finished."**
Content: `places-c`, `rocks`, `crystals`, `titans-c`, `map-art`, `prize-skins` (art) and `world`
(data, fallbacks, the re-laid ladder of 3.2), `pass`. Mechanics: `place-rules` (one rule each for
places 2 and 6 to 12: seam, molten, sealed, star shower, tidal, glow chain, charged, prism),
`hammer-perks` (each special hammer keeps its pay and gains a way to play), `buddies` (chips earned
by hits, high five, Chipper, Spotter and Polisher), `dig-depth` (two tools packed, two doors between
floors, a clear bank or fight card). Looks: `look-stage` (cradle, meter housing, lamp light, bench,
idle life), `look-menus` (one kit for headers, panels, cards, buttons, tabs, motion and reward
screens), `map`, `mythics`, `hammer-roles`, and the Deep Dig's rendered tiles and five depths.
The frozen names, colours and anchors for places 9 to 12 are in the order folder's `w3-content.md`.
`world` tunes the ladder last, after `place-rules`, `hammer-perks` and `buddies` are in, since all
three move income; none of them may make any save earn less than before.

**Wave 4** is outlined in the table above and is planned from a fresh review of the wave 3 build. If
the update is complete before 13:00 a further large update follows, under the same standing rule.

## 5. Contracts

Owners: the lead edits `src/shared/types.ts`, `src/game/engine.ts`, `src/main.ts`,
`src/save/storage.ts`, `src/data/catalog.ts`, `src/render/sprites.ts`, the vite configs and
`tests/e2e`. Builders touch those only at seams named in their order.

### 5.1 Art files
All new art is WebP under `src/assets/<group>/`, served as files beside the page (only a small boot
set is inlined). A picture counts as ready once decoded; screens decode their group behind their
opening animation.

| Group | Name | Size px | Alpha | Budget |
|---|---|---|---|---|
| `place` | `<tier>-back` | 780 x 840 | no | 110 KB |
| `place` | `<tier>-front` | 780 x 260 | yes | 45 KB |
| `titan` | `<tier>`, `<tier>-hurt`, `<tier>-broken` | 768 x 768 | yes | 110 KB each |
| `titan` | `trophy-<tier>` | 256 x 256 | yes | 16 KB |
| `skins` | per skin id, parts on the shared frame | as today | yes | 80 KB a skin |
| `critter` | `mole-0..2`, `cart` | 192 x 160, 160 x 128 | yes | 10 KB each |
Files in all: under 60 MB and 256 files a publish call; audio under 14 MB.

### 5.2 Backdrop composition
780 x 840, y down, orthographic camera tilted 8 degrees, warm key from the upper left. Rows 0 to 110
the awning in the place's two colours. Landmark at (172, 300) radius 95. Quiet zone x 235 to 545,
y 250 to 640 behind the rock: large soft shapes, value 25 to 45%, saturation under 45%. Lamp zone
(620, 215) radius 80, calm and darker. Horizon y 470 to 520; below y 600 only ground. Front dressing
only in x 0 to 150 and 630 to 780. Purple is never a picture's main colour.

| Tier | Place | Landmark | Awning | Ambient |
|---|---|---|---|---|
| 1 | Riverbank | water mill | cream / leaf green | pollen |
| 2 | Basalt Cliffs | lighthouse | cream / amber | sea spray |
| 3 | Sandstone Canyon | arch with oasis | sand / jade | dust |
| 4 | Amethyst Grotto | crystal pillar | teal / violet | glints |
| 5 | Frozen Cavern | ice arch with aurora | white / cyan | snow |
| 6 | Magma Rift | lava fall | charcoal / orange | embers |
| 7 | Royal Vault | round vault door | crimson / gold | gold sparkles |
| 8 | Meteor Crater | fallen star | indigo / cyan | comets |
| 9 to 12 | Coral Lagoon, Glowcap Hollow, Storm Spire, Prism Sanctum | wave 3 | | |
Code: `src/render/bgPlace.ts` (`PLACE_LOOKS`, `paintPlaceBack`, `paintPlaceFront`,
`requestPlaceArt`); `BackgroundView.place`; the scene is baked once per (era, place, layout); ambient
life is at most 24 pre-baked dots a frame.

### 5.3 Save sections added in v7 (all defaulted and sanitised; key and `version: 2` unchanged)
`titan: { medals, best, attempts, woken }` (`medals[tier - 1]` is the highest rank beaten);
`radiant: Record<string, number>`; `radiantDry`; `pass: PassSave`; `critter: { caught, lastAt }`;
`records: { bestSize: Record<string, number>; bestFever; bestStreak; bestRecut }`. Arrays indexed by
place are padded to `MAX_TIER` on load.

### 5.4 Titans
A Titan is the guardian of a place: a character built from its rock, fought in three ranks.
- Rank r can be fought when rank r - 1 is beaten and the place has 25, 100, 300 cracks.
- A fight: three phases of 6, 8 and 10 weak spots; each has a ring closing from 2.6 to 0; a tap on
  the spot is graded by ring size (within 0.12 of the spot Perfect 3, within 0.30 Good 2, otherwise
  Glance 1; untouched Miss 0). Health 44; win at 0, lose when the spots run out. Fixed spot order per
  Titan, no randomness: a fight can be learned. 30 to 50 seconds. Free, retried at once.
- Rank II is 12% faster with decoy spots that must be left alone; rank III is 22% faster and its
  last phase's spots drift.
- Prizes: rank I 3 keys and a chest; rank II gems and +5% coins for good; rank III 5 keys, +5% coins
  for good and the place's trophy, shown on the Map card and at the end of the bench.
- Ids: 1 `pebble` The River Warden, 2 `basalt` The Basalt Colossus, 3 `sandstone` The Canyon Sphinx
  Stone, 4 `amethyst` The Grotto Heart, 5 `frost` The Glacier King, 6 `magma` The Rift Furnace,
  7 `royal` The Crowned Vault, 8 `meteor` The Fallen Star. Seven frozen anchors each in
  `src/titan/data.ts`; the art puts a jewel-like socket at every anchor.
- Entry through the objective bar and the Map card only. The Deep Dig's first boss loses its
  "glowing spot" rule so the two modes differ by verb.

### 5.5 The feel group
Shared types (in `src/shared/types.ts`): `RockLook { mirror, tilt, scale, hue, breakStyle }`,
`BreakStyle = 'halves' | 'lid' | 'shatter' | 'peel' | 'spin'`, `NeedlePattern = 'plain' | 'offset' |
'twin' | 'drift' | 'shrink'`, `FindQuality 0..3`; `Zones.center`, `Zones.second`; on `ActiveGeode`
`look`, `pattern`, `patternBonus`, `hidden`; on `CrackResult` `look`, `size`, `quality`, `isBest`,
`jumpedFrom`, `patternBonus`, `showTime`; on `RenderView` `frenzy`, `megaSpots`, `streakStep`,
`streakNext`, `recutStage`; events `streak-step`, `streak-drop`, `frenzy-hit`, `frenzy-end`,
`mega-spots`, `mega-spot`, `recut-again`; `Engine.tapAt(u, v)` in rock units and `recutBank()`;
`Renderer.toRock(x, y)`. Rules live in their own modules: `src/game/find.ts`, `pattern.ts`,
`streak.ts`, `frenzy.ts`, `megaSpots.ts`. Stage effects are layers registered in
`src/render/layers.ts`.
- **The break.** Order: strike, hush, burst, crystal, name, coins fly, wallet counts as they land.
  A great find is one beat at 1.25 times stage size and is never shown twice; the Sell or Re-cut
  clock starts after it; nothing ever covers a live rock. Five break styles and a per-rock look from
  the seed. Size and quality (Small 60%, Fine 28%, Huge 10%, Flawless 2%; pay x0.94, x1, x1.25,
  x1.6) with a NEW BEST record. Rarity jump: about one Rare-or-better rock in three shows a shell one
  step lower and upgrades as it breaks. Epic light is navy with the crystal's own ray colour. Grade
  words slam across the rock and are gone in 0.45 s. Twin rocks show both crystals. First finds get
  a NEW stamp, the count and a flight to the Crystals tab. Keys fly to the Vault button, no words.
- **Gold Fever** is an 8 second frenzy with no needle: small gold rocks pour in, every tap strikes,
  a giant rock ends it, a total counts up against the player's best. Worth about 6 Perfect cracks (8 opened the places too early).
- **Streak ladder** at 5, 10, 15, 20, 30, 50 with prizes (2 gems, a key, a sure Rare, a chest, 2
  keys, a golden rock), pay up to x3, the needle 3% faster a step, flames on the hammer. A Good drops
  one step; only a Miss ends it. A step pays once per streak.
- **Mega** is 1.25 times bigger with a slam landing, three pips, slabs knocked off, and weak points
  to tap between hits for +15% each.
- **Meter patterns**, shown before the needle moves, never at place 1: off-centre (x1.25), twin
  greens (x1.5), drifting (x1.5, from place 5), shrinking on a Mega's last hit (x2).
- **Re-cut** shows real stakes and allows up to three cuts (x2.5, then x1.6 and x1.6 with a smaller
  green and faster dial); a miss pays half the original value, never less.
- Income from all of this stays within 5% of the wave 1 curve; the pacing suite is the judge.

### 5.6 Radiant crystals
Open when the first shelf fills. Only a found crystal can come out Radiant. Chance on a Perfect:
Common 1 in 120, Rare 1 in 40, Epic 1 in 12, Mythic 1 in 3; a Jackpot doubles it, a Good halves it.
After 200 cracks without one, the next find that lacks its Radiant is Radiant. Pays 3 times the
crack; first Radiant of a crystal 1 key; a full row of six +10% coins for good and a gilded place.
A row takes about 1 to 1.5 hours at a place. Look: a cached shining treatment and a hush, a
white-gold flash and the word, with no marker on the rock beforehand.

### 5.7 Local expert
An old place pays at least 40% of the base value of the player's best place, plus 15% per mastery
star after the first there (a five-star place pays in full). The Map card says so.

### 5.8 The cart mole
Every 2.5 to 4 minutes of active play a mole pushes a cart across the bench lip in 8 seconds,
through breaks, never during the tutorial, a Volatile rock, a Mega, Gold Fever or an offer. The band
he crosses takes no swings while he is there. Prize, decided before he appears and visible in the
cart: 60% coins worth 15 cracks, 20% double coins for 10 cracks, 15% a key, 5% a golden cart worth a
chest. The cat stays as scenery and no longer pays.

### 5.9 Skins and the vault
`SkinDef.source` is `vault` (default), `pass` or `titan`; only vault skins are in the pool; rarity
odds do not change. New skins obey three rules: main colour outside orange-brown, a silhouette
nameable at 60 px, a haft that belongs to the theme.

| Wave | Id | Name | Rarity | Source |
|---|---|---|---|---|
| 1 | `acorncap` | Acorn Knocker | COMMON | vault |
| 1 | `sandbucket` | Beach Bucket | COMMON | vault |
| 1 | `honeycomb` | Honey Hive | RARE | vault |
| 1 | `bubblegum` | Bubblegum Machine | RARE | vault |
| 1 | `cactusbloom` | Cactus Bloom | EPIC | vault |
| 1 | `dragonkiln` | Dragon Kiln | LEGENDARY | vault |
| 2 | `rubberduck` | Rubber Duck | COMMON | vault |
| 2 | `boombox` | Boombox | RARE | vault |
| 2 | `dragonfly` | Jade Dragonfly | EPIC | vault |
| 2 | `sunscarab` | Sun Scarab | LEGENDARY | vault |
| 2 | `worldtree` | World Tree | CELESTIAL | vault |
| 3 | `compassrose` | Compass Rose | RARE | pass level 3 |
| 3 | `windchime` | Wind Chime | EPIC | pass level 12 |
| 3 | `rocketfist` | Rocket Fist | LEGENDARY | pass level 30 |
| 3 | `titanfist` | Titan Knuckle | LEGENDARY | every Titan beaten at rank III |
Vault: duplicates give stars at 2, 3, 5 and 8 copies (brighter trail, larger impact, shimmer, gilded
rim: looks only, derived from the owned count); 35 cracks a key, a dig boss 1 key, a chest key every
second chest; the first three opens of a new save come from 2 Commons and 1 Rare; ten keys reveal the
best find once and last; a short single opening after the first three; two tabs (Open, My skins);
locked skins shown in colour.

### 5.10 Expedition pass (wave 3)
Opens at level 8 and lives as a bar on top of the Goals screen, never a sixth dock button. 30 levels
of 100 xp. Ordinary play feeds it: a claimed goal 8 xp, a Titan rank 60, a dig boss 10, a full
Radiant row 80; three "Today" quests pay three times a goal. Skins at levels 3, 12 and 30; past 30,
one key a level. A 28-day season; earned prizes pay themselves at its end and its skins join the
dust craft list. No weekly quests, no timers beyond "N days left".

### 5.11 Performance budget (counts, checked on every build)
From the final impact to +1.6 s: no canvas created, no `getImageData`. At idle: at most 6 running
animations and 40 layers; at most 60 drawImage calls and 3.0 megapixels a frame. A break: at most 180
drawImage calls, 4.0 megapixels, 12 DOM nodes a tap. First paint under 1.5 s at 20 Mbit/s. The
picture never drops below 1.5 device pixels on a 3x phone and can step back up. No sound is
synthesised on the main thread during play once cues are baked to files.

## 6. Acceptance
- **Scenery:** each place is told apart at a glance from a 120 px thumbnail; the rock, crystal and
  hammer are the brightest things on every one; with place art removed the old room shows; secrets
  still fire at all seven sizes; idle frame cost not above today.
- **Stage:** at 390 x 745 a Mythic's whole crown is visible; at contact at least 80% of the hammer
  head is visible for every skin; nothing overlaps at the seven sizes (automatic check).
- **Economy:** the pacing suite holds the windows of 3.2 for three seeds.
- **Titans:** a perfect script wins every rank and tier, a silent one loses, identical inputs give
  identical fights, ranks pay once; the ring and spot read at 320 x 568.
- **Break:** in a 66 ms strip the wallet does not move before the first coin lands and the crystal
  never appears twice; thirty cracks in a row show at least four distinct breaks.
- **Fever, streak, patterns, Re-cut:** unit tests for pay bands and rules; income within 5%.
- **Radiant:** a row takes the simulated player 60 to 100 minutes; the guarantee lands on a missing
  one. **Mole:** twenty stage taps outside his band never touch him or the streak.
- **Everything:** `npx tsc --noEmit`, `npx vitest run` and the Playwright suite pass; old saves load
  unchanged and lose nothing; text 11 px or more, targets 44 px or more.
