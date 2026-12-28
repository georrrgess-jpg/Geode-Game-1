- Rocks: the clearing behind the rock is baked deep in every place. Grey of the room at the outline in the game is 60 to 80 (baked 40 to 50); beside a Golden rock its own rays lift it to 105 to 125. Keep every rock's upper edge at grey 125 or more.
- `src/intro/room.ts` crops the backdrops in 780 px coordinates, so their size stays 780 x 840. `placeLook(n).deep` is the new clearing colour, "r,g,b".
- `place/1-life.webp` is the turning mill wheel; `art/places_a.py wheel` makes it. It covers the still wheel baked into `1-back.webp` (centre 607, 332.5), so both must be rendered together if the mill moves.
- Place 9 is now drawn by `lagoon()` in `art/places_b.py`; `scene()` in `art/lagoon_more.py` is no longer called and can go.
- Landmarks stand in the gap between the round buttons and the rock: middle near column 170, or 600 in places 1 and 8. `SPOTS` in `src/render/bgPlace.ts` holds each one; the tap, its ring and the greeting use it. Move a landmark in `art/places_*.py` and move its spot, its `mark` in `LOOKS` and its light in `bgAlive.ts` with it. `tests/bgPlace.test.ts` keeps every spot clear of the dishes at 390 and 430: a dish moved in `layout.ts` may need this too.
- Out of doors only the landmark answers a tap ('window'), no longer the old spot on the left.
- Rocks: the new Golden shells of places 2, 4 and 5 are dark at the edge; beside their own rays only 59 to 65 % of the outline steps by 45 (the room did not get brighter). A paler rim on those three would do.
- Still needed in `src/render/renderer.ts`, landmark tap after `bg.hitTest`: replace `bg.poke(id, bgView.time); pokeFx(scene, id);` with
  `if (!bg.poke(id, bgView.time)) pokeFx(scene, id);`. Without it a second row of sparkles shows at the old spot.
