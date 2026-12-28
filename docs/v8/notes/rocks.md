# Rocks: notes for the others

- Every rock, its rare, epic, mythic and golden dress, its half, its chain of gems and its iron bands are cut from one
  shape per place: `python art/geodes.py 2:epic` (parts in `art/geodes_lib.py`). It needs numpy, scipy and scikit-image
  next to bpy. `--quick` is a fast look; `GEAR_SCRATCH=<folder>` keeps it out of the game's pictures.
- New pictures per place: `geode/<n>-studded`, `geode/<n>-armor`, `geode/<n>-scar1..3`. They travel in the pack of their
  place, and `preloadSprites('geode/<n>-')` brings them. `geode/trait-studded` and `geode/trait-armor` are gone.
- `META.trait.gems[tier]` is a flat list x, y, radius (radii of the rock, origin at its centre, y down) of the five gems.
  `META.trait.armor[tier]` holds the seven parts the bands fly apart in; part 5 is the lock.
- A twin is the place's own picture drawn twice (`tintSprite(..., 'twin')`), so any new shell gets its twin for free.
- A half keeps the druse of its place; the colour of the find is only a glow in its heart.
- Broken sides, chips and shards take their colours from `MATERIALS` in `src/render/geodeShell.ts`.
- `geode/<n>-bowl` is the lower half with its lid off; `META.bowl[tier].lip` is the outline of the cut. The lid break, the
  underside of the lid and the peel all draw it through `mouthSprite` in `geodeSprites.ts`.
- Each rare rock has a crack of its own: the table `CRACK` in `art/geodes.py` (line, width, where the long points stand).
  `META.fx['<n>-rare'].veins` is its course; the light runs along it.
- Ice and iron are lit by their own room, gold by a warm one (`light_from` in `art/geodes_lib.py`): the workshop's
  walnut floor mirrored in ice gives brown patches.
- The light of the stage goes over the stone at a third of its strength: `STAGE_LIGHT` in `geodeRenderer.ts`. The
  renders bring their own key light. Do not tune `paintLit` down as well.
- A golden rock is the place's own block under poured gold: outline kept, the stone looks out at the foot, a wider dark edge.
- The Rare of places 5 and 8 has a dark sapphire groove and bigger pale crystals (`lip`, `light`, `big` in `CRACK`), or it reads as frost.
