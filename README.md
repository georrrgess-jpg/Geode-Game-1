# Geode Crack

A 9:16 mobile web game: swing a hammer, split geodes, collect 54 crystals and 68 hammer skins across nine places, hatch 17 buddies, fight eight Titans, mine the Deep Dig, and upgrade your workshop.
Vite + TypeScript + Canvas 2D + Web Audio. The art is original 3D rendered from the scripts in `art/`.
The music and sound effects are original, rendered from the scripts in `music/` and `sfx/` with the FluidR3 GM soundfont (MIT licence).

## Run it

```bash
npm install
```

```bash
npm run dev
```

## Re-render the art

Only needed after changing a script in `art/`. Needs Python with `bpy` and Pillow:

```bash
pip install bpy pillow
```

```bash
python art/icons.py
```

## Re-render the sound

Only needed after changing a script in `music/` or `sfx/`. Needs FluidSynth, the FluidR3 GM soundfont, ffmpeg, and Python with `mido`, `numpy` and `scipy`:

```bash
python3 music/render.py --work /tmp/music
```

```bash
python3 sfx/render.py
```

```bash
python3 music/takes.py --work /tmp/takes
```

## Build

```bash
npm run build
```

The build is `dist/index.html` (scripts, styles, fonts and art inlined) plus `dist/audio/`, which holds the music and
recorded sound takes. Ship both. Opened from disk, the page plays synthesised sound and fetches nothing.

## Test

```bash
npm test
```

```bash
npm run test:e2e
```

## How to play

- Tap **CRACK!**, the workbench, or press Space when the needle is near the centre of the bar.
- Perfect and Jackpot hits build a streak that multiplies coins.
- Rarity shows on the shell before you hit it: Common, Rare, Epic, Mythic, and the odd Golden geode.
- Rare finds offer a choice: sell now, or re-cut for 2.5x at the risk of half, up to three times.
- Some rocks move, split or shrink the green: hitting it there pays more.
- From place 3 on, once one place's six crystals are found, a good hit can turn a crystal Radiant.
- From place 3 on the mole crosses the bench with a cart of prizes: tap him.
- Upgrade Power (more coins), Fortune (rarer geodes) and Buddy (chips the waiting rock for bonus pay).
- Every 10th rock is a Mega Geode, every 20 cracks start Gold Fever (tap the falling gold rocks), every 60 fill a chest.
- Some rocks are special: Gem-studded, Volatile (faster needle), Armored (two hits) and Twin (two crystals).
- Cracking rocks wakes each of the first eight places' Titan: tap its glowing spots in time, three ranks each.
- Keys earned by playing open the Treasure Vault for hammer skins (Common to Primordial, odds shown in the game).
- Lanterns open the Deep Dig: tap blocks to mine a floor, find the stairs, then go deeper or bank the haul.
- Levels earn skill points for the Skills tree (9 skills, 41 ranks). The level cap is 60, then endless Mastery Stars.
- Each upgrade has a maximum that rises with your rank. Hammers gain mastery and crystals gain stars with use.
- Nothing is earned while you are away or idle: you do the cracking.
- Progress saves to your claude.ai account on the artifact (`db` and `user` capabilities), and in `localStorage` everywhere.
- The level badge opens the Level Road; goals and a daily gift add more rewards.
- Some things in the workshop react when you tap them.

## Layout of the code

| Path | What lives there |
| --- | --- |
| `src/game` | Engine, timing bar, and every economy number (`balance.ts`) |
| `src/render` | Background, geodes, crystals, hammers, particles |
| `src/dig`, `src/vault` | The Deep Dig and the Treasure Vault |
| `src/ui` | HUD, sheets, reveal cards |
| `src/intro`, `src/tutorial` | Title cinematic, onboarding and tips |
| `art` | Blender (`bpy`) scripts that render `src/assets/**.webp` |
| `src/audio` | Effect cues and the music arranger |
| `music`, `sfx` | Scripts that render the audio files |
| `src/save` | Save data (`localStorage`) |
| `src/shared`, `src/data` | Shared types, stage geometry, content tables |

The design is in `docs/DESIGN_V6.md`, on top of `docs/DESIGN_V5.md`, `docs/DESIGN_V4.md`, `docs/DESIGN_V3.md`, `docs/DESIGN_V2.md` and `docs/CONTRACT.md`;
the newest wins where they differ.
`docs/ANALYSIS.md` is an audit of pacing, accessibility and robustness.

## Working on it from several chats or accounts

Start with `CLAUDE.md` (branches, worktrees, claims, merging), then `docs/HANDOFF.md` (preferences and handoff notes) and
`docs/V9_STATUS.md` (what is done and open; `docs/V8_STATUS.md` for version 8). The newest design is `docs/DESIGN_V9.md`.
