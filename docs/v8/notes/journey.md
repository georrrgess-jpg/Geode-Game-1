# Notes from the order journey
- Opening: `drawers.open('map')` is the tab Places, `drawers.open('road')` the tab Levels of one kept page (`src/ui/journey.ts`). `data-drawer` still says `map` or `road`; `drawers.kind` is always `map`. A sheet can now have `arrive(kind, opts)`, called on every opening after layout.
- Pictures: `land/<n>_ground`, `land/base_<shape>`, `land/road_<kind>`, `land/gate`, `land/peak` are used as soon as the files exist; `src/ui/journeyArt.ts` draws the stand-ins. `land/<n>_life1` or `_life2` (list `LIFE` in `sheetRoad.ts`) stands at the entrance of lands 1 to 8; the other ten have no place yet.
- `renderer.prepare` cannot be reached from the interface, so the trip does not call it. It needs one hook from `main.ts` into `createTravel`.
- Stops from level 42 on name the real thing only once it is in the game; until then they say "500 gems more", which is what the engine pays.
- `map/backdrop` is no longer used by any screen and can go once nobody else wants it.
- After the review: a gate has 136 px (road straight for 55 px on both sides of the seam), the master road 230 and the summit picture 300 above it, so the road is 7,922 px in all: `ROAD_HEIGHT` in `sheetRoad.ts`, `ROAD` in `journey.spec.ts`.
- `roadIsPaying()` in `sheetRoad.ts` is true while the road pays a prize; `celebrate.ts` then leaves out its own page for a forged hammer, because the road tells it.
- Places: the belts of the mountain are the `land/<n>_ground` pictures, cut out with `clip-path` and fetched near the window; the drawn mountain lies behind as rock rim and stand-in.
- Round 2, F6 and F12: a new place is told once, by the flight (`src/ui/travel.ts`). Its three tiles come from `placeFacts()` in `src/ui/scenes/place.ts`. The first tap jumps to the tiles, the next one goes on; without a tap it goes on 2.3 s after the first tile. Without motion it is one still page with the island. The reward page of the kind `tier` is no longer queued by the game; only the tests open it by name.
- Two marks in `tips`: `bought-<n>` when a place is bought, `arrive-<n>` once its arrival was seen to the end. With the first and without the second the arrival is shown again after loading. Older saves have neither, so nothing starts by itself for them. The place itself is saved at the moment it is paid.
- The rock's rule line waits until the arrival has left the page (`tutorial.ts`, `traitLabel.update`).
- Round 2, L11 and N9: the Titan in the framed picture is `titan/head-<n>` as a dark shape that comes, looks out with lit eyes and goes on; without motion it stands there. `tests/scene-pictures.test.ts` checks every picture the scenes name by a place's number. In the game itself the sleeping Titan is seen as the dark face on the third tile of the flight, because that has taken the place of the framed page.
- The Journey opens on a place that can be paid for; else on the Titan that is awake and was not looked at yet this visit (`titanCalls()` in `src/titan/uiEntry.ts`: the one at the bench, then the newest); else where the bench stands. Whoever loses to a Titan is not led back to it each time. An open place with an awake Titan has Fight as `place-go` and Travel as `place-travel`.
- Round 2, W10: a collected stop keeps its prize, its level and a small tick (`road.css`, "collected"). Great prizes and ranks keep their size, the others stand at about two thirds, coins and gems (`PLAIN` in `sheetRoad.ts`) a little smaller. The number and the tick stand beside `.jl-look`, so they do not shrink with it. Collected prizes have no shadow filter: scrolling past them costs the same as the road ahead.

## Round 3: new 4, motion 7, the master level

- The great arrival is shown only for a place that was bought and never dug in (`bought-<n>` without `arrive-<n>`). Riverbank, places an older save already knows and places bought again after a prestige get the short flight.
- `src/ui/placeFacts.ts` tells the tiles of the arrival from this save: the real pay, only crystals not found yet, and what its Titan really does. A tile with nothing true to say is left out.
- `scenes/place.ts` still has its own older `placeFacts` for the hall scene. That file belonged to another branch in this round; it should take the new one when that branch is in.
- The name comes in at 1.6, or less where the turned name with its rim would not fit (`--from`).
- "Master level 100" is one line at 320 px (16 px there instead of 20).
