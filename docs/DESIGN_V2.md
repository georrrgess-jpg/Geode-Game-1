# GEODE CRACK v2: design and build contract

v1 works and is tested. v2 is a large overhaul the player asked for. This document replaces
`docs/CONTRACT.md` wherever they differ (CONTRACT's engine rules still apply unless changed here).
The original spec's economy table is superseded: the player asked for rounded, readable numbers.

## The player's request (the bar to meet)
Much better flow, visuals, gameplay and everything else. Slower sweep; a simpler, prettier sweep meter.
Geode tiers that are intuitive and make sense. Upgrades that look better and are easy to understand,
with round prices (150, never 1,782). Better shop; more epic hammers; better icons. Geodes and crystal
shells far more detailed and epic, visibly different for each rarity. Addictive and smooth, with real
onboarding and rewards to chase. Much better main layout. A title screen with an animated cinematic
intro. More detailed, cohesive, professional workshops. Very satisfying buttons, above all CRACK.
A level road you can open to see ranks and different rewards. More detailed, epic auto-chisel buddies.
AAA-feeling soundtrack that stays pleasant for long sessions.

## Design pillars
1. One glance tells you what to do, what you earn, and what you are working toward.
2. Calm, then spectacular: quiet uncluttered resting screen; big payoffs on real events.
3. Every number is round and explained in plain words ("Coins per crack", not "value mult").
4. A next reward is always visible: goal pill, chest meter, level bar, next upgrade milestone.
Never manipulative: no fake timers, no punishment for leaving, no real money.

## Screens
**Title** (new): cinematic intro (about 5s, tap to skip), then a living main menu with a big PLAY button,
a "Continue: Lv 7 · 12K coins" line, Settings. Skipped when `window.__SKIP_INTRO__` is true.

**Game** (top to bottom):
- Top bar: level badge with XP ring (testid `artisan`, opens Level Road, dot when a reward is claimable),
  coins, gems, settings.
- Stage: location banner top centre (testid `tier-chip`: geode place name + mastery stars + thin bar to the
  next unlock; opens the Map); chest button top-left (testid `chest-btn`, ring shows cracks toward the next
  chest, bounces when ready); streak badge top-right; goal pill under the banner (testid `goal-pill`,
  shows the most advanced goal, opens Goals). No left rail any more.
- Sweep meter below the geode.
- Dock: three upgrade cards (POWER = hammer, FORTUNE = luck, BUDDY = chisel); the CRACK button, whose
  body fills with gold as Gold Fever charges (the fill carries testid `fever-strip`, label "3/10");
  bottom nav: Map, Hammers (`shop-btn`), Crystals (`shelf-btn`), Goals (`nav-goals`).

**Sheets**: Map, Hammer Shop, Crystal Shelf, Goals, Level Road, Upgrade details, Settings. One sheet at a
time, internal scroll only, always a visible close button.

## Core feel
- Sweep is slow: `needleSpeed` 0.36 cycles/s at tier 1 (about 1.4s from end to end), wider zones.
- Meter is minimal: one rounded dark pill; soft amber GOOD band, emerald PERFECT band, small glowing
  gold JACKPOT centre; a clean white marker. No words, hatching, spikes or end caps inside it. The grade
  appears once, above, when you strike. A first-time player reads it through the tutorial, not labels.
- Rarity is on the outside. Every geode wears its rarity before you hit it (no random teaser):
  Common: plain rock of its place. Rare: blue mineral seams and a few blue crystal tips, soft glow.
  Epic: violet crystal clusters breaking through, glowing runic cracks, floating sparks.
  Mythic: radiant gold filigree, prismatic crystals, orbiting shards, light rays.
  Golden (4% surprise, `geode.isGolden`): solid gilded rock, pays x5.
  A small name tag under the banner is unnecessary: the meter area shows nothing extra; the engine view
  gives `geode.rarity` and the renderer shows a short "EPIC!" flourish on spawn for Rare and above.

## Economy (balance.ts is authoritative)
All prices come from `nice()` and all coin awards from `niceCoins()`.
- POWER: each level +25% coins per crack; hammer art evolves every 5 levels.
- FORTUNE: more Rare, Epic and Mythic geodes.
- BUDDY: level 1 unlocks a buddy that cracks on its own; faster each level; offline earnings. New buddy
  form every 5 levels; a second buddy joins at 8, a third at 15.
- Every 5th level of any upgrade is a milestone: bonus gems and a celebration (`milestone` event).
- Geodes are places on a Map, bought once with coins: not an "upgrade".

## Reward loops
- Artisan XP and the **Level Road** (levels 2 to 40). Each level has its own reward, claimed by hand:
  gems, coins, free upgrade levels, 2x coin boost, instant chest, a free special hammer, fever charge,
  new workshop. Data in `src/data/rewards.ts`.
- **Goals**: three at a time with visible progress; claim for gems or coins; a new one replaces it.
- **Chest**: every 40 cracks; opens with a three-item reward sequence.
- **Daily gift**: seven-day calendar, one claim per calendar day, never resets for missing a day.
- Golden geodes, Mega-Geodes, Gold Fever, streaks, mastery stars, shelf sets, prestige (now at the end of
  the Map).

## Onboarding
Interactive, skippable, replayable from Settings. `save.tutorial` holds the step; `TUTORIAL_DONE` = 99.
Spotlight plus a pointing hand plus one short sentence per step:
1 strike in the green; 2 coins fly to your bank, buy POWER; 3 perfect hits build a streak;
4 the shell shows the rarity; 5 your level and its rewards; 6 goals and chests; done.
While the tutorial runs the engine slows the needle, spawns no Mega or Golden geodes, offers no re-cut,
and makes the 4th geode Rare so step 4 has something to show. Later, one-time tips explain the first
re-cut, fever, Mega-Geode, chest and buddy (`save.tips` records which were shown).

## Engine additions (Agent ENGINE; signatures in types.ts)
- New Engine methods: `levelRoad`, `claimLevel`, `goals`, `claimGoal`, `chest`, `openChest`, `daily`,
  `claimDaily`, `setTutorial`, `markTip`, `setVolume`.
- `level-up` still fires; level rewards are not paid automatically any more (remove level-up gems).
- Goals: from `data/rewards.ts` `goalFor(index, tier)`; progress only counts from when the goal appears;
  `goal-done` fires once; claiming replaces that slot with the next index.
- Chest: `chestCharge` counts cracks; at `CHEST_EVERY` it moves to `chestsReady` and fires `chest-ready`.
- Boost: `boostCracks` cracks pay x2; `boost-start` / `boost-end`.
- Daily: uses `deps.now` local date; `daily-ready` fires when claimable and the tutorial is done.
- `daily-ready`, `offline-ready` and the first `spawn` are emitted on the first **unpaused** update (the title
  screen holds a `title` pause).
- Testids added in v2 (MENUS): `chest-btn`, `chest-modal`, `chest-claim`, `goal-pill`, `goals-btn` is `nav-goals`,
  `nav-map`, `level-road`, `level-claim-<level>`, `goal-claim-<slot>`, `daily-modal`, `daily-claim`,
  `map-node-<tier>`, `upgrade-info-<hammer|luck|chisel>`. (OPENING): `title-screen`, `title-play`, `tutorial`,
  `tutorial-next`, `tutorial-skip`.
- Golden: not before the 8th rock, never during tutorial or Mega.
- Isn't paused by intro: main/intro call `setPaused`. Pauses are a set of reasons: `setPaused(bool, reason?)`.
- QA hook additions: `forceGolden()`, `forceChest()`, `forceRarity(r)`, `skipTutorial()`, `grantXp(n)`.

## Ownership (edit only your own files; add new files with your prefix)
| Agent | Files |
| --- | --- |
| ENGINE | `src/game/engine.ts`, `src/game/debugHook.ts`, `src/game/dialState.ts`, `src/save/*`, `tests/**`, `playwright.config.ts` |
| GEODES | `src/render/geode*.ts`, `src/render/crystalArt.ts` |
| WORKSHOPS | `src/render/background.ts`, `src/render/bg*.ts`, `src/render/palettes.ts` |
| SMITH (hammers, buddies) | `src/render/hammer*.ts`, `src/render/buddy*.ts` |
| STAGE (meter, effects) | `src/render/renderer.ts`, `src/render/vfx.ts`, `src/render/fx*.ts`, `src/game/timingBar.ts` |
| MENUS | `src/ui/*`, `src/styles.css` |
| OPENING (title, tutorial) | `src/intro/*`, `src/tutorial/*` |
| AUDIO | `src/audio/*` |

Frozen (lead only): `src/shared/*`, `src/data/*`, `src/game/balance.ts`, `src/main.ts`, `index.html`.
If a frozen file is wrong or lacks something, say so in your report; work around it locally meanwhile.

Cross-module signatures that must stay stable (add options, never remove or rename):
- geodeRenderer: `drawGeodeBack/Core/Front(ctx, GeodeDrawOptions)`, `drawGeodePreview(ctx, tier, x, y, r, stars, time, {open?, locked?, rarity?, golden?})`
- crystalArt: `drawCrystal(ctx, crystal, x, y, size, time, {locked?, glow?})`
- background: `createBackground()`, `drawEraPreview(ctx, era, x, y, w, h, time)`
- hammerRenderer: `drawHammerPreview(ctx, visual, x, y, size, time)` and the exports renderer.ts already imports from `hammer*.ts` (SMITH keeps them; STAGE calls them)
- buddy: `drawBuddy(ctx, BuddyDrawOptions)` and `drawBuddyPreview(ctx, form, x, y, size, time)` in `src/render/buddyArt.ts`
- intro: `createIntro(root, engine, sound)`; tutorial: `createTutorial(root, engine, sound)` (stubs show shapes)

## Rules for everyone
- TypeScript strict; no new npm dependencies; no network requests at run time; no emoji in the UI.
- Never overflowing or clipped text, overlapping elements, page scroll or endless lists, at 320x568, 360x640,
  390x844, 430x932, 844x390 and 1280x800. Touch targets at least 44px.
- Respect `prefers-reduced-motion`. Keep 60fps in mind: cache static art in offscreen canvases.
- Other agents edit in parallel: ignore type errors in files you do not own. Do not run git.
- Look at your own work: `node /tmp/claude-0/s/834942362517/scratchpad/snap.mjs <entry.ts> <out.png> [w] [h] [waitMs]`
  (see that file's header). Scratch files go in `/tmp/claude-0/s/834942362517/scratchpad/v2-<yourname>/`.
- Final report: under 15 lines, no code listings.
