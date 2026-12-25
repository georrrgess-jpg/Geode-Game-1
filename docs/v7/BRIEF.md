# Geode Crack, version 7: brief for everyone working on it

## The request
The player asked for a massive update that drastically improves every facet of the game, up to the standard
of a AAA mobile game: significantly more addicting, more visually appealing, more skins, more maps, more of
everything. Work runs until 13:00 UTC on 2026-12-25 (check with `date -u`), in waves. Every wave ends in a tested,
committed, playable build, because the usage allowance may run out before the deadline.

## The game
`/home/user/Geode-Game-1`. 9:16 mobile web game. Vite 8, TypeScript strict, Canvas 2D stage, DOM HUD, Web Audio.
You time a sweeping needle and strike a geode; it breaks open on a crystal; coins buy Power, Fortune and Buddy.
Around it: 8 places, 48 crystals, 9 special hammers, 15 vault skins, a skill tree, the Deep Dig mining mode, goals,
chests, daily gift, level road, prestige. Newest design doc: `docs/DESIGN_V6.md` (older ones: V5..V2, CONTRACT, ANALYSIS).
Pictures of every screen today: `/tmp/claude-0/s/834942362517/scratchpad/v7/tour/mid/*.png`.
The player is on an iPhone (about 390x745 CSS px, dpr 3), early in the game (level 5, second place).

## What the player has said, over many rounds
- Wants: vibrant glossy warm gem-workshop style, rendered 3D art, cinematic breaks, satisfying buttons and unlocks,
  noticeable rarities, smooth play above all, professional polish, professional menus and icons.
- Dislikes: lag (most of all when a geode cracks), overlaps, clipped text, pop-ups that block play, too much purple,
  confusing screens, anything generic.
- Pacing: about 10 hours to reach the last place. Slower progression with better upgrades.
- The player must act. No idle income.
- Keep the coded music system. ElevenLabs refuses all generation on this account. No paid service may be used.

## Hard rules
1. Original content only. No characters, names, art or sounds from other games or films.
2. Fair play: keys and passes are earned only by playing. Odds are shown. No staged near misses, no fake urgency,
   nothing is ever sold for real money.
3. Old saves load unchanged and lose nothing. The save key and format version stay; new sections get defaults.
4. No overlap, clipping or truncated text at 320x568, 375x667, 390x745, 390x844, 430x932, 844x390, 1280x800.
   Tap targets 44 px or more. Text 11 px or more.
5. Animate transform and opacity. No per-frame allocation, layout reads, shadowBlur or filter in hot paths.
   Respect reduced motion.
6. Plain, short, sentence-case words in the interface. No em dashes.
7. Never write a person's name, an e-mail address or an AI model's name in any file.
8. The live game must work with the art and audio files missing or slow (drawn or synthesised fallbacks).

## The machine
4 CPU cores, 15 GB RAM, shared by everyone. One browser per agent at a time, scripts under a minute.
Blender: `/tmp/claude-0/s/834942362517/scratchpad/bpyenv/bin/python art/<script>.py` (about 4 cores when rendering, so
render previews small and use the low sample counts the existing scripts use). Never run "playwright install".
Play helpers: `/tmp/claude-0/s/834942362517/scratchpad/v7/lib.cjs`, `tour.cjs`, `serve.cjs`, `sheet.py` in the same folder.
Build for looking at: `npx vite build --outDir /tmp/claude-0/s/834942362517/scratchpad/v7/build-<yourname>` then serve that folder.
Do not build into `dist/`, do not run git commands that write, and stop only programs you started, by pid.

## Limits that shape the design
- The page (index.html) must stay under 16 MiB; it is 13 MB because all art is inlined. The lead is moving the art out
  into files served next to the page (`dist/art/...`), so new art no longer counts against the page. Budget for all
  files together: 60 MB, 256 files a publish call, so pack small pictures into sheets where there are many.
- Tests: `npx tsc --noEmit`, `npx vitest run` (335 tests), Playwright (34 tests, about 9 minutes, run by the lead only).
- Pacing is guarded by `tests/pacing*.ts`.

## Who does what
- **Director** (orchestrator): owns the design, `docs/DESIGN_V7.md`, the work orders, and the review of each wave.
- **Lead** (the main session): owns shared contracts, integration, tests, commits and updating the live game. Dispatches
  the director's work orders to builders and reports back.
- **Builders**: one work order each, disjoint files, targeted edits only in shared files.

## Standing rule for every wave
Each wave brings new content AND better mechanics AND better looks of what is already in the game.
If your order is mainly new content, leave the mechanics and screens it touches better than you found
them; do not bolt a new part onto a weak one.
