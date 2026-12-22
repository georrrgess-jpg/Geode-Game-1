# Geode Crack v6: warm workshop, Treasure Vault, mine-grid Deep Dig

## Decisions
- **Colour:** warm gem workshop. Honey wood and brass chrome, cream panels, deep teal accents,
  so bright crystals stand out. Tokens are in `src/styles.css` (`--wood*`, `--teal*`, `--ember*`,
  `--jade*`). Purple remains only where it means Epic rarity or amethyst.
- **Deep Dig:** tap-to-mine grid. No timing sweep.
- **New cosmetic:** hammer skins from a Treasure Vault (contract in `src/vault/`).
- **Audio:** generated soundtrack and break sounds where the service works; varied every time.
- Art is modelled in Blender (`art/*.py`) or drawn on canvas. Everything is original.

## Deep Dig (mine grid)
- A floor is a grid of hidden blocks (about 5 x 6): soil, stone, hard rock, with 1 to 3 hits each.
- A run has a budget of swings. Each tap on a reachable block spends one.
- Under blocks: coins, gems, ore, crystals, dynamite (clears 3 x 3), a swing refill, a relic chest,
  hazards, and one stairway. Finding the stairs offers **Go deeper** or **Bank the haul**.
- Running out of swings before banking loses part of the haul. The risk is stated on screen.
- Every 5th floor is a boss: one big multi-block creature with health and a readable trick.
- Lanterns, relics, gear, depth milestones and the three earned hammers stay; saves must migrate.
- One clear goal on screen at all times, and a short first-run guide.

## Treasure Vault
- Keys are earned only by playing: a welcome gift of 3; 1 per 25 cracks; 1 per rank; 1 per geode
  chest; 2 per daily reward; 2 per Deep Dig boss; new Epic or Mythic crystal 1; full shelf 3;
  today's wanted crystal 3.
- One key opens once; ten keys open ten, with at least one Epic or better.
- Odds, guarantees and dust values are in `src/vault/types.ts`; the odds are shown in the menu.
- The result is decided and saved before the animation. Reel filler is drawn with the same odds:
  no staged near-misses.
- Sequence: key turns, lock wheels spin, vault doors swing, light in the rarity's colour, reel,
  reveal ceremony scaled to rarity. Skippable after the first time.

## Main screen
- Bigger table, geode and hit area. Nothing may cover the geode, hammer or sweep while playing:
  messages live in reserved bands, are small, and never stack.
- Side buttons: geode chest and Deep Dig on the left, Treasure Vault on the right.

## Rules for every workstream
- Shared files (`src/shared/types.ts`, `src/game/engine.ts`, `src/main.ts`): small targeted edits
  only; never rewrite the whole file.
- `dist/index.html` must stay under 15 MB. Audio ships as separate files beside it.
- No overlapping or clipped text and no overlapping controls at 320x568, 390x844, 430x932,
  844x390 and 1280x800. Tap targets at least 44 px.
- 60 fps matters: animate transforms and opacity; respect reduced motion.
- Old saves must load unchanged.
