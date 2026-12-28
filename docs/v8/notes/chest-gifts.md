# chest-gifts: the pictures, their sizes, anchors and pivots
Pictures are finished; the screens (`rewardModals.ts`, `rewardScene.ts`, `rewards.css`) still have to be written on them. All numbers are fractions of the picture (x from the left, y from the top). Everything on the table is seen from 26 degrees above, light from the upper left. Shadows are painted in, except on lids, locks and light.

## Stage
| File | px | Use |
|---|---|---|
| `chest/stage_room` | 512x768, no alpha | cover the screen; quiet behind the title, dark at the foot. Put the table's middle at 0.60 to 0.64 of the height |
| `chest/stage_table` | 768x456 | show 340 wide (290 at 320). Middle of the top (0.5, 0.411). Felt: 0.281 of the width to each side, 0.207 of the height up and down. Whole top about 0.45 and 0.33 |

Front edge of the usable top: 0.29 of the table's height below its middle. Five prizes of 60 px stood free at (-118, 8), (-62, 46), (0, 62), (62, 46), (118, 8) px from the middle of a 340 px table, foot at (0.5, 0.88) of the prize, with the chest 16 px further back. That was judged with the chest at 0.66 of the table; it is now drawn 6 % smaller in its picture, so show it at 0.70.

## Chest: `chest/<grade>_<part>`, 640x640, one camera
Grades: `walnut` (aged satin brass, teal lining), `silver` (blue stones, teal lining), `gold` (bright gold, crown and a jewelled shell on the front edge, ruby velvet, stones round the lining). Told apart shut and open at 48 px. Parts lie exactly on each other; show at 0.70 of the table's width or more.
| Part | Order | |
|---|---|---|
| `open` (lid at 101 degrees) | under `body` | |
| `body` | | inside lit, staples and keyhole on the front |
| `hoard`, one for all grades | over `body`, under `half` | coins, gems and pearls; the front wall is already cut out of it |
| `lid` (shut), `half` (52 degrees) | over `body` and `hoard` | |

- Whole orders: shut `body, lid`; half `body, hoard, half`; wide open `open, body, hoard`, then the prizes and `light_cone`.
- Hoard: show it from `half` on, not behind `lid`. As the prizes leave, fade it to 0 in about 400 ms; it may sink 2 % of the picture at most while it fades, because lower down it would slide over the front wall. Leave it at full opacity if the box should stay full. Its middle (0.494, 0.543).
- Lid flight: `lid` turned -4 degrees and lifted a little, 60 ms; `half` 70 ms, scaleY 0.9 to 1.05; `open` scaleY 0.92, 1.04, 1. Transform origin for all three: the hinge (0.452, 0.493); its ends (0.206, 0.526) and (0.698, 0.460).
- Foot (0.5, 0.802): put this on the middle of the table and scale and tilt round it. Mouth, where prizes start: (0.5, 0.562).
- Locks: `chest/lock` and `chest/lockopen` (shackle sprung), 160x160, the same for all grades. Width 0.168 of the chest picture. Pivot, the bow on its staple: (0.5, 0.2625) of the lock. Staples: left (0.4104, 0.6834), middle (0.5572, 0.6637), right (0.7039, 0.6440) of the chest. Break: swap to `lockopen`, swing 12, -8 degrees round the pivot, fall to y 0.93, turn 70 to 100 degrees, ring once.
- Keyhole (0.5553, 0.8034). `chest/keylight` (192x192, middle on middle, width 0.218 of the chest) when the chest holds a key; pulse opacity 0.75 to 1. Old bench pictures: see below.
- `chest/light_cone` (384x480): foot (0.5, 0.95) on the mouth, width 0.75 of the chest, opacity at most 0.45. The opaque part of the beam is narrow; `lighter` is not needed.

## Prizes: `chest/prize_<kind>`, 192x192
`coins gems key egg lamp bell case dust`. Foot (0.5, 0.92), shown 56 to 64 px. Reward kinds: coins, gems, keys = `key`, boost = `lamp`, fever = `bell`, hammer = `case`, dust = `dust`, egg = `egg`. chest = `chest/closed`. power, fortune, buddy, workshop and skin have no object: use their icon.

## Gift: `gift/<day>_closed`, `_open`, `_lid`, 384x384, one camera a day
`_lid` over `_open` is the parcel without its string: swap `_closed` for the two, then move the lid. Day 1: the lid is all the cloth above the belly rope, so over `1_open` it is `1_closed` without bow and seal. Its lower edge has no ink line on purpose.

Day 6 has a fourth picture, `gift/6_gems`, the gems as a layer over `6_open`. Order: `6_closed`; string snaps: `6_open, 6_gems, 6_lid`; lid off: `6_open, 6_gems`; prizes out: `6_gems` fades in about 250 ms (it may grow to 1.04, not travel: some glass is in it); left is `6_open`, the empty jar for the shelf.

The open parcels are empty, so they serve the shelf too. The foot of every parcel ends at 0.92 of the height.
| Day | Parcel | Lid turns round | Mouth | Middle of the foot | Lid goes |
|---|---|---|---|---|---|
| 1 | linen, rope | 0.489 0.423 | 0.489 0.460 | 0.489 0.800 | up, fades |
| 2 | green leather | 0.411 0.393 | 0.500 0.482 | 0.500 0.768 | up and back round its rear edge |
| 3 | hat box | 0.500 0.421 | 0.500 0.421 | 0.500 0.743 | straight up, then to the side |
| 4 | teal felt, pointed lid | 0.500 0.422 | 0.500 0.422 | 0.500 0.772 | straight up |
| 5 | red leather tube, lying | 0.747 0.674 | 0.747 0.674 | 0.476 0.796 | along its axis: right and down, 0.9 to 0.45 |
| 6 | glass jar | 0.500 0.269 | 0.500 0.269 | 0.500 0.795 | up with a twist |
| 7 | safe | 0.325 0.619 | 0.566 0.596 | 0.500 0.791 | door: scaleX 1 to 0.12 round the hinge, then fade |

Prizes should come out **after** the lid, from the mouth. `gift/shelf` (768x128): parcels stand with their foot (0.5, 0.86) at 0.35 of its height; end parcels 28 px or more from the plank's ends, today's 72 px one 40 px.

## Old names
`chest/closed peek ajar swing high open over` and `gift/box lid` are written again from the new models (`chests.py old`, `gift.py old`) with the old footing; from `ajar` on the box is full, so the present scenes work unchanged. `closed` and `ajar` stay in `index.html`. Keyhole in `chest/closed`: (0.563, 0.826); keylight width there 0.247. Delete `peek swing high open over`, `gift/box` and `gift/lid` when nobody reads them.

## For the lead
- All of `chest/` travels as one pack (about 0.6 MB). If the first chest should open sooner, give the grades their own packs in `packOf` of `vite.art.ts`.
- Dust, flying coins and rays stay with code.

## Which chest shows when (decided by the lead)
The chest shows what is truly inside, so the player learns to read it. Gold: a key or an egg. Silver: gems above the usual amount, a boost or a lantern. Walnut: everything else. Contents are drawn as today; pay and odds do not change. If they are drawn only on opening, draw them when the chest is earned and keep them in the save (old saves: draw on opening, show walnut), and only if that is a small safe change. Otherwise show walnut before opening and let the bands turn silver or gold as the last padlock breaks.
Prizes of power, fortune, buddy, workshop and skin use the icons or the skin's still. Day 4's teal parcel needs a light rim against the teal felt.
