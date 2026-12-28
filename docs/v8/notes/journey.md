# Notes from the order journey
- Opening: `drawers.open('map')` is the tab Places, `drawers.open('road')` the tab Levels of one kept page (`src/ui/journey.ts`). `data-drawer` still says `map` or `road`; `drawers.kind` is always `map`. A sheet can now have `arrive(kind, opts)`, called on every opening after layout.
- Pictures: `land/<n>_ground`, `land/base_<shape>`, `land/road_<kind>`, `land/gate`, `land/peak` are used as soon as the files exist; `src/ui/journeyArt.ts` draws the stand-ins. `land/<n>_life1` or `_life2` (list `LIFE` in `sheetRoad.ts`) stands at the entrance of lands 1 to 8; the other ten have no place yet.
- `renderer.prepare` cannot be reached from the interface, so the trip does not call it. It needs one hook from `main.ts` into `createTravel`.
- Stops from level 42 on name the real thing only once it is in the game; until then they say "500 gems more", which is what the engine pays.
- `map/backdrop` is no longer used by any screen and can go once nobody else wants it.
- After the review: a gate has 136 px (road straight for 55 px on both sides of the seam), the master road 230 and the summit picture 300 above it, so the road is 7,922 px in all: `ROAD_HEIGHT` in `sheetRoad.ts`, `ROAD` in `journey.spec.ts`.
- `roadIsPaying()` in `sheetRoad.ts` is true while the road pays a prize; `celebrate.ts` then leaves out its own page for a forged hammer, because the road tells it.
- Places: the belts of the mountain are the `land/<n>_ground` pictures, cut out with `clip-path` and fetched near the window; the drawn mountain lies behind as rock rim and stand-in.
