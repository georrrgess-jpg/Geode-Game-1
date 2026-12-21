# Geode Crack

A 9:16 mobile web game: swing a hammer, split geodes, collect 48 crystals, and upgrade your workshop.
Vite + TypeScript + Canvas 2D + Web Audio. All art and sound are generated in code.

## Run it

```bash
npm install
```

```bash
npm run dev
```

## Build

```bash
npm run build
```

The build is one self-contained file, `dist/index.html`. It can be opened from disk or hosted anywhere.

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
- Rare crystals offer a choice: sell now, or re-cut for 2.5x at the risk of half.
- Every 5th rock is a Mega Geode. Every 10th crack starts Gold Fever.
- Some things in the workshop react when you tap them.

## Layout of the code

| Path | What lives there |
| --- | --- |
| `src/game` | Engine, timing bar, and every economy number (`balance.ts`) |
| `src/render` | Background, geodes, crystals, hammers, particles |
| `src/ui` | HUD, drawers, reveal cards |
| `src/audio` | Synthesized effects and music |
| `src/save` | Save data (`localStorage`) |
| `src/shared`, `src/data` | Shared types, stage geometry, content tables |

Design decisions are recorded in `docs/CONTRACT.md`.
