# Geode Crack v3

Supersedes DESIGN_V2.md where they differ.

## The player's request
Much more professional, detailed, high-quality art (not flat or low-poly): coin, gem, level and nav icons, and
above all chests (epic, with an epic opening). Far more detailed geodes, rocks and hammers; every hammer and
hammer level tier visibly better; an epic hammer shop. Progression far slower and fully balanced; level scaling
that makes sense; Power/Fortune levelling that is clear and looks good; upgrades whose effect you notice. Buddies
nerfed but better looking. Goals moved out of the middle of the screen, with a better goals screen. Much better
crystals menu, map (with real art), menus and layout in general; higher-quality bottom bar with bigger icons; a
more satisfying CRACK button; a smoother, better looking sweep. A drastically better, vibrant intro that shows
the best art. Very exciting mythic discoveries. Much better onboarding: the player always knows what to do.
More vibrant everywhere. Sounds revised: nothing annoying on repeat, the biggest rewards sound the biggest.
No endless or growing scroll in any menu.

## Decisions (made by the player)
1. Art is **3D-rendered** in this container (Blender as a Python module). Free; a few MB is fine.
2. Unlocking all 8 places takes about **10 hours of active play** (about 2 weeks of short sessions).
3. Buddies are **chip only**: they weaken the rock and add a bonus; only the player's hit opens it. Nothing is
   earned while away.
4. Look: **glossy and vibrant** premium mobile game: saturated colour, shiny gems, gold trim, soft light.

## Economy targets (ENGINE)
Active average player (buys sensibly, claims everything): place 2 at 8-12 min, 3 at 35-50 min, 4 at 1.3-1.8 h,
5 at 2.5-3.3 h, 6 at 4-5 h, 7 at 6-7.5 h, 8 at 9-11 h. In the first 5 minutes: several upgrades and a level or
two. After that something worth having (upgrade, level, goal, chest) at least every 2-3 minutes, and no gap over
10 minutes without an affordable purchase. All six gem hammers are not owned before about hour 8. Artisan level
about 40 near hour 10-12. First prestige worth 3-10 shards. A test simulates this and fails if it drifts.
Every source counts: cracks, streak, fever, golden, mega, re-cut, goals, chests, boosts, daily, level road,
milestones, buddies, prestige. Re-cut offers only Epic and Mythic (fewer interruptions). Prices stay round.
Buddies: each strike on the waiting rock adds one chip, up to a small cap; each chip adds a few percent to that
rock's payout (target: full chips no more than +25-35%). No swing, no XP, no streak, no offline pay. The engine
never emits `offline-ready`. View fields `buddyChips/buddyChipMax/buddyBonus`, event `buddy-chip`.
Old saves keep collection, hammers, levels, places and coins.

## Art pipeline
- Interpreter: `/tmp/claude-0/s/834942362517/scratchpad/bpyenv/bin/python` (bpy + Pillow). Scripts in `art/`,
  importing `art/rig.py` (shared camera, lights, reflections, materials, keyline). Do not edit rig.py; override
  in your own script if needed. 4 CPU cores are shared by several art jobs: never run two renders at once.
- Output: `src/assets/<group>/<name>.webp`. Use it with `src/render/sprites.ts`
  (`spriteUrl`, `sprite`, `drawSprite`, `preloadSprites`). Always handle "not loaded yet".
- LOOK at every render (Read the image) and fix it before accepting. No smooth plastic balls, no faceted
  low-poly blobs, no muddy or dark sprites: bevels, surface detail, real materials, bright reflections.

| Group | Names | Size px | Budget | Owner |
|---|---|---|---|---|
| geode | `<tier 1-8>-<common,rare,epic,mythic,golden>`, `<tier>-half` (cut face of one opened half) | 448 | 2.0 MB | ROCKS |
| crystal | `<crystalId>` for all 48 | 256 | 0.8 MB | ICONS |
| icon | `coin gem xp power fortune buddy map hammers crystals goals settings gift boost fever lock check star streak trophy crack` | 160 | 0.35 MB | ICONS |
| rank | `1`..`9` (level badges for the nine ranks) | 224 | 0.2 MB | ICONS |
| hammer | `wood iron brass gold plasma magnet guard fever prism lucky cosmic` | 448 | 0.6 MB | GEAR |
| chest | `closed ajar open` (also used small as the chest button) | 384 | 0.15 MB | GEAR |
| buddy | `<0-4>-<idle,blink,strike>` | 256 | 0.35 MB | GEAR |
| map | `1`..`8` (one island scene per place), `backdrop` | 384 / 720x1600 | 0.6 MB | MAP |

The final `dist/index.html` should stay at 8 MB or less, with no external requests.

## Screen layout changes
- Goals leave the middle of the stage. A slim **objective bar** is the header's second row, directly under the
  coins and gems (short landscape: in the header row itself): what to do now, progress, reward, Claim. Tapping it opens Goals. It doubles as the "what next" line
  for onboarding (HUD owns it; keep testid `goal-pill`).
- Stage keeps: place banner, chest button left, streak right. `shared/layout.ts` no longer reserves goal space.
- Bottom bar: taller, bigger rendered icons, clear labels. Must still fit 320x568 and 844x390.

## Ownership (edit only your files; ask for nothing outside them, report it instead)
| Agent | Files |
|---|---|
| ENGINE | `src/game/**` except `timingBar.ts`; `src/data/**`, `src/save/**`, `tests/*.ts` |
| ROCKS | `src/render/geode*.ts`, `art/geodes*.py`, `src/assets/geode/**` |
| GEAR | `src/render/hammer*.ts`, `src/render/buddy*.ts`, `art/{hammers,chests,buddies}*.py`, their assets |
| ICONS | `src/ui/icons.ts`, `src/render/crystalArt.ts`, `art/{icons,ranks,crystals}*.py`, their assets |
| HUD | `src/ui/{hud,dock,drawers,text,dom,offline,sheetUpgrade,sheetRoad,sheetSettings}.ts`, `src/styles.css` |
| MENUS | `src/ui/{sheetGoals,sheetShelf,sheetShop,sheetMap,rewardModals,art}.ts` + one new CSS file each, `art/map*.py`, `src/assets/map/**` |
| SHOW | `src/intro/**`, `src/tutorial/**`, `src/ui/celebrate.ts`, `src/render/fx*.ts`, `src/render/vfx.ts` |
| STAGE | `src/render/renderer.ts`, `src/render/bg*.ts`, `background.ts`, `palettes.ts`, `src/game/timingBar.ts`, `src/game/dialState.ts`, `src/shared/{layout,theme}.ts` |
| AUDIO | `src/audio/**` |

Frozen (lead only): `src/shared/types.ts`, `src/main.ts`, `src/render/sprites.ts`, `art/rig.py`,
`tests/e2e/**` until integration.

## Rules for every agent
No git commands that change state. No paid or credit-spending services, no downloads of art or audio. Scratch
files under `/tmp/claude-0/s/834942362517/scratchpad/v3/<your-name>/`. No personal details in any file. Other
agents are editing at the same time: a type error in a file you do not own is theirs; run `npx tsc --noEmit`
and judge your own files. Do not run `npm run test:e2e` (port clash); use your own preview port if needed.
Existing testids must keep working.
