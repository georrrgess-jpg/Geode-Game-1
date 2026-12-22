# Geode Crack v4

A large update in two parallel workstreams, checked by an independent critic that compares
before and after screenshots and sends areas that did not noticeably change back for another pass.

The request: drastically better appearance and gameplay mechanics; better geodes, animation and VFX;
better sound effects and a soothing, high-quality soundtrack that is never harsh; better icons
everywhere; every submenu better laid out and presented; a more cinematic, professional intro;
better level scaling with more upgrades and maximum levels.

## Rules for everyone

- The game ships as one self-contained `dist/index.html` inside a sandboxed frame: no network
  requests, `localStorage` may throw, `fetch()` of data URIs may be blocked.
- `dist/index.html` must stay under 14.5 MB (it is 7.6 MB now). Budgets for new files:
  music 2.8 MB, sound effects 0.6 MB, new art 1.7 MB.
- Art is original, rendered by scripts in `art/` (Blender as a Python module). Style: glossy,
  vibrant, detailed. No downloaded art, no paid generation services.
- Sound is composed in code and may be rendered offline with FluidSynth and the FluidR3 GM
  soundfont (MIT licence) into compressed audio files.
- Portrait phones first: 320x568 to 430x932, plus 844x390 and 1280x800. Tap targets 44px or more.
  No page scroll, no sideways scroll, no endless or growing scroll in any sheet.
- Reduced motion (`prefers-reduced-motion`) calms camera shake, flashes and parallax.
- Nothing is earned while the player is away or idle.

## Mechanics (workstream B)

### Skills (new "Skills" screen, fifth button in the bottom bar)

One skill point per artisan level from level 2. Nine skills in three branches, three rows each.
Row 2 opens at artisan level 10, row 3 at level 20. Resetting all skills costs gems.

| Branch | Row 1 | Row 2 | Row 3 |
| --- | --- | --- | --- |
| Strike | Steady Hand: wider Perfect zone (5) | Heavy Blow: Perfect and Jackpot pay more (5) | Combo Master: higher streak cap (3) |
| Fortune | Keen Eye: more golden geodes (5) | Appraiser: repeat crystals pay a bonus (5) | Treasure Hunter: chests fill sooner (5) |
| Workshop | Scholar: more XP (5) | Fever Heart: longer Gold Fever (5) | Buddy Trainer: buddies chip faster (3) |

Ranks in brackets: 41 in all.

### Levels

Artisan level goes to 60, with three new rank titles and badges (ranks 10 to 12) after level 45.
Past 60 each further level's worth of XP gives a Mastery Star: +1% coins, without end.
Level 40 still takes about 10 hours; level 60 about 22 to 28 hours.

### Upgrade maximums

Power's maximum level rises with rank (15, 25, 35, 45, 55, 65, 75, 90, then none). Fortune and
Buddy keep their final maximums. Every card shows "Lv n / max", a clear MAX state, and which
artisan level raises the maximum. The maximums should be felt now and then but never stall a player.

### Special rocks

About one rock in nine, never a Mega or golden one, each introduced with a one-time tip:

| Trait | From place | Rule |
| --- | --- | --- |
| Gem-studded | 2 | A Good hit or better also drops 1 to 3 gems |
| Volatile | 3 | Perfect or Jackpot pays 3x; a Miss pays half |
| Armored | 4 | Two hits: the first breaks the armour; pays 2.5x |
| Twin | 5 | Two crystals inside |

### Long-term goals

- Hammer mastery: each hammer gains up to 5 levels by cracking with it (50, 150, 400, 1000, 2500),
  each +2% coins while it is equipped.
- Crystal stars: a crystal found 1, 5 and 25 times earns bronze, silver and gold, each +0.1% coins.

## Look (workstream A)

- One shared UI kit for every screen: panel frames, headers, tabs, cards, buttons, badges,
  progress bars, empty and locked states.
- Every icon re-rendered with more depth and detail, readable at 20px.
- Geodes with more facets and material detail, idle glints, and a visible identity for each trait.
- VFX and animation: hit anticipation and follow-through, shock rings, rock debris, light shafts,
  rarity-coloured bursts, smoother counters and transitions.
- Intro: a short cinematic with camera movement and depth (cavern, hammer strike, the geode
  opening to the title), skippable, then an animated title menu.

## Sound

- A soothing soundtrack of several long loops (title, workshop, a second workshop theme, Gold
  Fever), with real sampled instruments, soft highs, no harsh or repetitive hooks.
- Sound effects layered and warmer, with variation so repeats do not tire. Loudness rises with how
  rewarding the moment is.

## Ownership

| Stream | Area | Files |
| --- | --- | --- |
| Lead | contract, wiring | `src/shared/types.ts`, `src/main.ts`, `docs/` |
| A kit | UI kit, top bar | `src/ui/kit.*`, `src/styles.css`, `src/ui/{hud,drawers,dom,art}.ts`, `art/kit.py`, `src/assets/kit/` |
| A icons | icons, badges | `src/ui/icons.ts`, `art/{icons,icons_lib,ranks}.py`, `src/assets/{icon,rank}/` |
| A rocks | geodes, traits | `src/render/geode*.ts`, `art/geodes.py`, `src/assets/geode/` |
| A vfx | effects, animation | `src/render/{vfx,renderer,fx*,hammerSwing,hammerRenderer}.ts` |
| A intro | cinematic | `src/intro/**`, `art/intro.py`, `src/assets/intro/` |
| B engine | rules, balance, save | `src/game/**`, `src/data/**`, `src/save/**`, `tests/*.ts` |
| B music | soundtrack | `src/audio/{music,score,instruments}.ts`, `music/`, `src/assets/music/` |
| B sfx | effects audio | `src/audio/{sound,cues,synth}.ts`, `sfx/`, `src/assets/sfx/` |
| Phase 2 | menus, mechanics UI | the sheets in `src/ui/`, `src/tutorial/**`, `src/ui/dock.ts` |

`tests/e2e/**` is changed at integration.
