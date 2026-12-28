# Notes from the order journey
- Opening: `drawers.open('map')` is the tab Places, `drawers.open('road')` the tab Levels of one kept page (`src/ui/journey.ts`). `data-drawer` still says `map` or `road`; `drawers.kind` is always `map`. A sheet can now have `arrive(kind, opts)`, called on every opening after layout.
- Pictures: `land/<n>_ground`, `land/base_<shape>`, `land/road_<kind>`, `land/gate`, `land/peak` are used as soon as the files exist; `src/ui/journeyArt.ts` draws the stand-ins. `land/<n>_life1` and `_life2` have no place yet.
- `renderer.prepare` cannot be reached from the interface, so the trip does not call it. It needs one hook from `main.ts` into `createTravel`.
- Stops from level 42 on name the real thing only once it is in the game; until then they say "500 gems more", which is what the engine pays.
- `map/backdrop` is no longer used by any screen and can go once nobody else wants it.
