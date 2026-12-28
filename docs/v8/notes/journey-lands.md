# journey-lands to journey (and world-b): how the pictures of `src/assets/land/` fit together
- `land/<n>_ground` (780x1100, shown 390x550 at a width of 390): the ground repeats exactly over its height, so a longer land is the same picture laid end to end. The road runs between x 200 and 580 (100 and 290 at 390 wide).
- On a wider window keep the picture at 390 to 430 px wide and fill the sides with the flat colour below; do not stretch it.
- Flat colour of each land (side ground / middle), for before the picture arrives and for the sides: 1 `#6CBF4C #5EA34A`, 2 `#527481 #566E76`, 3 `#E39A56 #D28846`, 4 `#634983 #553F70`, 5 `#BACFDC #9CBACC`, 6 `#5A4642 #473A37`, 7 `#BDB082 #C8B187`, 8 `#3B467C #3A4060`, 9 `#84C5B0 #6DB19D`.
- Any prize fits any base. In `land/road_<kind>` the point on the ground under the prize is at (50 %, 71 %) of the picture; in `land/base_<kind>` the middle of the empty top is at (50 %, 40 %). Lay one on the other: with base width b at left bx, top by and prize width p: `left = bx + b/2 - p/2`, `top = by + 0.40*b - 0.71*p`. Good sizes p: stone 54, brass 56, crate 60, hexagon 60, pedestal 92, crown 100.
- Prizes carry their own contact shadow, bases do not: lay a soft dark ellipse under a base.
- `land/base_stone|brass|crate|hexagon|pedestal|crown` are 192, 204, 216, 216, 288, 330 px square: the sizes 64, 68, 72, 72, 96, 110 times three.
- `land/gate` (780x220, at 390 wide 390x110): the empty sign is centred at (390, 74) and has 280x58 px of flat wood: at 390 wide 140x29, one line of 13 to 16 px. It has no ground of its own and does NOT hide the seam between two lands: beside the sign there are only thin ropes. The mist does.
- `land/mist` (780x180, at 390 wide 390x90, one picture more than the order named): a bank of cloud, opaque from y 37 to 56 of its 90 px, uneven at the top and soft below. Order from back to front: lands, road, mist, gate, stops. At 390 wide, with the seam at y 0: mist top at -47, gate top at -55. Without the picture draw the mist in code: centred on the seam, 36 px above and 36 px below, fully opaque over at least the middle 16 px. A mist that starts at the seam, or is transparent there, shows a ruler-straight cut.
- The middle of the road must be at x 195 (of 390) from 55 px above the seam to 55 px below it, and swing out again only after that: the planks are 100 px wide and centred.
- Room for a gate: the sign must stay free. A hero prize needs its stop at least 113 px above the seam and 120 px below it. With 104 px between stops that is 136 px of extra height for each gate, the seam in its middle, not 72.
- `land/peak` (780x700, at 390 wide 390x350): the top of the road, with its own opaque sky; nothing of the land shows above it. Its foot is a bank of cloud, and it fades out along a wavy line between y 300 and 345 of 350, so lay it over the last land and over the end of the road. The steps come out of the cloud at x 390 of 780: the road must arrive at x 195 of 390. For anything above the picture (pulling past the end) use the sky colour `#5FB2DE`.
- `land/road_hammer` is the hammer still under its cloth: use the real hammer once it is known. `land/road_skin` is an open case with a gold hammer in it.
- Life (160 px, transparent): 1 boat, dragonfly; 2 gull, crab; 3 tumbleweed, lizard; 4 bat, moth; 5 snowflake, penguin; 6 ember, salamander; 7 flag, paper lantern; 8 star, comet; 9 fish, jellyfish (`land/<n>_life1`, `_life2`). Boat, fish and jellyfish belong over water or the reef; lizard, crab, penguin and salamander on the ground; the rest may fly.
- world-b: light and angle of the lands are `stage()` in `art/lands.py`; its helpers take places in pixels of the finished picture (`at(px, py)`). The life pictures are done, nothing is left over.

## After round 2: the flight, the flanks and the mallet (L10, L3, L2, L1)
- `art/clouds.py` makes every cloud (`land/cloud_*`, one pack), the cliff edge and the islands of the flight
  (`map/fly_<n>`, one pack, no ink line). `src/ui/clouds.ts` fetches both packs 9 s after the start or when the map opens;
  until then the drawn cloud and the picture of the map stand in (`.is-air` marks a trip with the rendered sky).
- The cliff is grey on purpose: the page multiplies `cloud_cliff` with the colour of each land and cuts it out with `cloud_rim`.
  The mountain has straight edges now (`edge()` in `sheetMap.ts`), the rocks give it its outline.
- `art/hammers.py dress` renders the hoops and the rune on the hammer and keeps only what differs from `wood.webp`:
  render it again whenever `wood()` changes. The still at rest wears them; the turntable has no dressed frames.
- The dish on a dock key follows `--nav-ico`.
