# Round 1: what fresh critics found

Four critics who built nothing judged the joined game (commit c4ae30f). Every finding has a number; reports name it. Fixed ones are struck off by the leading chat.

| Branch | Findings |
|---|---|
| lead (`claude/focused-lamport-p8itqt`) | P1, V1, V12; done already: P5, P6 |
| `claude/v8-smooth` | P2, P3, M6, A2, A13, V5, V8, V9 |
| `claude/v8-fit` | A6, A15, V3, V7, V14 |
| `claude/v8-play` | M1 to M5, M7 to M13, P4, P7 to P12, V4, V11, V13 |
| `claude/v8-vault` | V2, V6 |
| `claude/v8-skins-a` | A4, A5, A14 |
| `claude/v8-skins-b` | A7, A8 |
| `claude/v8-titans-b` | A1, A3, A12 |
| `claude/v8-icons-lands` | A9, A10, A11 |
| `claude/v8-world` | A16 |
| later | V10 |

## Second look: is it really fixed?
Checked on 60bcde3 at 08:15 UTC by a chat that built none of it. "Seen" means in the running game (390x745 unless another size is named), "read" means in the code only.
55 findings: 46 fixed, 8 half fixed, 1 not fixed.

| Finding | Weight | Verdict |
|---|---|---|
| A1 | must | Fixed. Seen: fist and ring stay in the picture |
| A2 | must | Fixed. Seen: few glints, the face of the skin is free |
| A3 | must | Fixed. Seen: hall and goal bar show the Titans of the fights |
| A4 | should | Fixed. Seen: heads fill their cards in every rarity |
| A5 | should | Fixed. Seen: nine different pictures |
| A6 | should | Fixed. Seen: dark velvet behind every skin |
| A7 | should | Fixed. Seen: no violet fringe left |
| A8 | should | Fixed. Seen: the eight named crystals have eight shapes |
| A9 | should | Fixed. Seen: no neon, clear outlines |
| A10 | should | Fixed. Seen: warm undersides, shadows on the road |
| A11 | should | Fixed. Seen: three-quarter pictures on the stands |
| A12 | should | Fixed. Seen: lidded glass eyes, closed when beaten, rings whole |
| A13 | should | Fixed. Seen: gold fan with a few points in the colour of the place |
| A14 | should | Fixed. Seen: enamel, brass, wood and glass |
| A15 | should | Half fixed. Seen: clear at 390 px. At 320x568 the level plate still lies on the hammer, and on a mastered buddy it cuts the word "Buddy" in half |
| A16 | should | Half fixed. Seen: bigger, paler ice crystals, plainly unlike a Common. Still blue on blue, so it can pass for frost |
| M1 | must | Fixed. Read: tips wait while weak spots are open |
| M2 | must | Fixed. Seen: the bar says 9.4M / 1.2B |
| M3 | must | Fixed. Seen: opens on the place that was tapped, with its price |
| M4 | must | Fixed. Seen: the goal bar pays the shelf with Collect |
| M5 | must | Fixed. Read: the note closes with the page |
| M6 | should | Fixed. Seen: no upgrade words over the plate |
| M7 | should | Fixed. Seen: the Vault says Meteor Crater |
| M8 | should | Half fixed. Seen at 320x568 with a chest and the Deep Dig on the bench: no nest and no other mark for it, while the greeting says "An egg waits in the nest" |
| M9 | should | Half fixed. Seen at 320x568: about two thirds of the first Primordial row shows. The row "At hand" and the foot "In use" still take the room of a whole row |
| M10 | should | Fixed. Seen: nothing lies on the signs |
| M11 | should | Fixed. Seen: before the first dig one hammer and one sentence |
| M12 | should | Fixed. Read: one total, the step stands on the crystal |
| M13 | should | Fixed. Seen: "Collect 25", the stamps fly to Pass and are named |
| P1 | must | Fixed. Seen: Mossy on his card; the other two by the test in buddies.spec |
| P2 | must | Fixed. Read: covered by the save tests |
| P3 | must | Fixed. Read: a claimed prize carries a mark of its season and level, paid once |
| P4 | must | Half fixed. Seen: the stand in the shop wears the colour of the place. The trophy on the bench is drawn but stands wholly behind the lead buddy at 320, 390 and 430 px (`fxTrophy.ts`, x = `stage.x - 5`) |
| P5 | should | Fixed. Seen: the last stop holds ten chests and gems |
| P6 | should | Fixed. Seen: the card shows the buddy at the bench |
| P7 | should | Fixed. Seen: no broken frames, all ten hammers in the shop with every picture blocked |
| P8 | should | Fixed. Read: one key, one chest |
| P9 | should | Fixed. Seen: one gold button |
| P10 | should | Fixed. Read: the gift stands on the bench once a newcomer has played a little |
| P11 | should | Fixed. Read: "Bring to the bench" |
| P12 | should | Half fixed. Read: the reveals and exports are gone; the event `offline-ready` is still in `src/shared/types.ts`, sent by nobody |
| V1 | must | Fixed. Read: the fight waits up to 1.8 s for the picture of the skin |
| V2 | must | Fixed. Seen: stars and dust in one line, clear of the buttons |
| V3 | must | Fixed. Seen: plate and pin stand apart |
| V4 | must | Fixed. Seen: the Great Geode opens; both lists are complete |
| V5 | should | Fixed. Seen: the skin goes dark with the room |
| V6 | should | Fixed. Seen: both have a scene of their own |
| V7 | should | Half fixed. Seen: the right helper stands free above the hammer. The left one is pale and partly behind the nest and the lead buddy |
| V8 | should | Fixed. Seen: only the badge on the grip is left |
| V9 | should | Fixed. Seen: rings and light, the rock and its find can be read through them |
| V10 | should | Half fixed. Read: best times with marks are there, and the hall says what a win pays. The weekly fight with a changed rule is not built |
| V11 | should | Fixed. Seen: the bar holds still during the find |
| V12 | should | Not fixed. Read and seen: `radiant.ts` still pays only double coins; a first Radiant Mythic showed 1 gem |
| V13 | should | Fixed. Seen: a face in the button |
| V14 | should | Fixed. Seen: "Lv 128" is whole |

## Art

### A1 (must) Titan fight, The Rift Furnace
When he winds up with his left arm, the fist swings out of the picture at the left edge and the white warning ring is cut by the screen. The player must time a tap on a hand that cannot be seen.
- Fix: Raise the forearm inward: armLowL near 100 to 110 instead of 62 and armUpL near 110, so the fist stands beside the head as in his entrance pose, then check windR the same way. In uiFight make pad at least the ring's starting radius plus its line, so no Titan's ring can be cut.
- Files: src/titan/bodies/magma.ts (POSES.windL, about line 31: body +3.5, armUpL turned 122, armLowL 62), src/titan/uiFight.ts (about line 917: the ring's x is clamped with pad, which does not cover the ring's starting size)

### A2 (must) Bench, late game
Loose effects cover the two things the player looks at. On one waiting rock there are about ten four-point glints in white, pink and cyan, amber chip windows with cracks, floating pebbles and two trait bands. With the Cosmic hammer, a pale ring and gold stars also cross the face of every worn skin. The rock's surface and the skin's face cannot be read.
- Fix: At rest allow at most two glints on the rock at a time, in one colour, the colour of its rarity. Keep floating pebbles outside the rock's outline. Draw the hammer's ring and stars behind the head when a skin is worn, or show them only in the second after a perk step.
- Files: src/render/fxAtmosphere.ts and src/render/fxRarity.ts (glints over the rock; found by name, not traced to the line), src/render/fxPerk.ts and src/render/fxAura.ts (ring and stars of the hammer; found by name, not traced to the line), src/render/geodeTraits.ts

### A3 (must) Titan trophies, goal bar, Journey, Titan shelf
Trophies 4, 6 and 8 do not look like the Titan they stand for. The Grotto Heart, a slim violet singer, becomes a plump bronze heart. The Rift Furnace, an iron boiler with a flame crown, is a black rock with square yellow teeth, plainly the face from before his redesign. The Fallen Star, a blue starry husky, is a brown dog on a grey stand while the others stand on brass and green. The picture is used for "is awake" in the goal bar and on the Journey, so the game announces a boss the player never meets.
- Fix: Cheapest first: titanFace in the goal bar and on the Journey uses titan/head-N, which matches the fight. Then render trophies 4, 6 and 8 again from the head parts of today's rigs with their own main colour kept (violet, iron and flame, night blue) and the stand the other five share.
- Files: art/titans_b.py (magma_bust, about line 872, and the old magma_head), art/titan_magma.py (has no trophy job), art/titan_amethyst.py (trophy, about line 819), art/titan_meteor.py (trophy job), src/titan/uiEntry.ts titanFace (line 38, uses titan/trophy-N)

### A4 (should) Vault, My skins; worn skins
Size and brightness run against rarity. On the cards the Commons Acorn, Rubber duck and Sand bucket fill the frame in loud colours, while Legendary and Celestial pieces are small, thin and dark: clocktower, goldcarousel, griffin, emberbull, sunchariot, cometstag, moongarden, stormcrown, timeglass. The same goes for compass, gramophone, windmill, logcabin and cobbler beside the older set. The plain hammer is smallest of all on its card.
- Fix: Frame stills by the head, not by the whole hammer: the head takes 72 % of the card's width for Common, 78 % Rare, 84 % Epic, 90 % Legendary and above, and the handle may run behind the copy marks. Only the stills are made again, no models.
- Files: src/vault/skinArt.ts (drawing of the still: scale comes from the whole hammer, so a long handle shrinks the head), src/vault/skinBounds.ts, art/skins_lib.py export (stills_<id>.webp)

### A5 (should) Vault, My skins and winning a Celestial
Six of the nine Celestials are the same picture at a glance: a navy disc or drum with silver rim and a blue handle (cometstag, eclipse, moongarden, nebulawhale, stormcrown, timeglass), on a navy card. The second rarest family does not feel like six different prizes, and on the Meteor Crater bench they melt into the blue rock.
- Fix: Change materials only and render again, one accent each: cometstag white gold with a pale gold tail; eclipse a hot orange corona; moongarden pearl and green garden with lit windows; nebulawhale rose and teal nebula in the belly; stormcrown yellow lightning; timeglass brass with a warm day half. White gold instead of blue steel for all rims, as the style guide says for Celestial.
- Files: art/skins6.py (cometstag, moongarden), art/skins5.py (eclipse, nebulawhale), art/skins7.py (timeglass), art/skins8.py (stormcrown)

### A6 (should) Vault cards
Skins sink into the ground of their own card. Gold and orange Legendaries (goldcarousel, clocktower, sunchariot, griffin, phoenix, emberbull) stand on flat amber, navy Celestials on flat navy, bronze Commons on brown. The frames read better than the prize.
- Fix: Keep the rarity colour in the frame and header. Behind the skin use the velvet of the style guide, #2A1710, with a soft pool of the rarity's light colour at 25 to 35 % at head height. One gradient, no new picture.
- Files: src/vault/vault.css (card grounds by rarity), src/vault/uiArt.ts (cardNode)

### A7 (should) Crystals shelf and every find
The 54 crystals still come from an older, sweeter set. A violet glow is printed around every Epic, even green, orange and white ones, a neon rim round most others, and each carries two to four white stars baked in at the same places. On the brown page the violet fringe looks like a bad cut-out. Violet stands should belong only to Amethyst Grotto.
- Fix: Render no model again: change the finish step. Set AURA to 0 for the shelf pictures (the cabinet already has its own light), or tint it with the gem's own hue at a third of the strength. At most one star per crystal, the rest twinkle in code. If the hero pictures want a glow, the stage draws it.
- Files: art/crystals.py (about lines 1254 to 1270: EPIC tint (196, 96, 255) and AURA at line 1114; star count just below; Epic stand with an amethyst stud, about line 1074; blue-violet shadows, lines 80 to 85)

### A8 (should) Crystals shelf, three Rares and two Commons
Several crystals are the same cluster in another tint, so a new find feels like an old one. Gilt calcite, Golden citrine and Honey calcite are all yellow and nearly identical. Desert rose and Magma garnet share that cluster. Emerald spire, Pulsar crystal and Diamond needle share one fan. In grey they cannot be told apart.
- Fix: Give five of them another shape from the builders already in the file: Gilt calcite as stacked slabs with gold edges, Honey calcite as a hanging drop over a comb-shaped stone, Desert rose as flat petals round a centre (a real desert rose), Diamond needle as one tall needle with two short ones, Pulsar crystal as a ring of spikes round a core.
- Files: art/crystals.py (cluster and fan builders and their list of crystals)

### A9 (should) Top bar, Level Road, new title
Rank badges are the least workshop-like pictures in the game. From rank 4 each has a coloured neon halo, a black outline and white stars. Ranks 8 to 12 are thin spikes that turn to noise at 34 px, and ranks 9, 10 and 12 are hard to tell apart. This badge is on screen all the time.
- Fix: Render again without halo, with warm ink #2A130C at the guide's width and at most one star. Rays and wings: five thick ones instead of ten to twelve thin. Raise the rank by metal and stone (walnut, copper, steel, gold, white gold) and one big silhouette change each: laurel, wings, crown, ring.
- Files: art/ranks.py (HALO about line 313, SPARKS about line 302, wings and rays about lines 197 to 284, L.finish with line=2.6 at line 328)

### A10 (should) Journey, Places
The nine islands do not belong to the road they stand on. They are older floating rocks with noisy texture, crisp white pixels and violet undersides (Royal Vault, Meteor Crater, Amethyst Grotto), pasted on a cleaner painted ground seen from above, without a shadow or a contact point. On the busy tab the islands, name plates, clouds and road overlap and nothing leads the eye.
- Fix: Cheapest: change the two violet undersides to walnut and stone tones, halve the noise relief, use today's rig light and render again under the same names. In the page add one soft oval shadow per island on the road. Better but later: cut off the rock below so each place sits on the road like the road prizes do.
- Files: art/map_islands.py (under colours at lines 580 '#241640 #4B3275' and 709 '#4A3167 #7B5A95'; noise in mat() scales), art/lagoon.py (place 9), src/ui/map.css, src/ui/sheetMap.ts

### A11 (should) Level Road
The new workbench, a big prize, is a flat board on a round pedestal: the front view of the stage bench shrunk to 60 px, square and with no depth, hovering over the stand. All other prizes there are three-quarter 3D, and a good 3D bench picture, road_bench, already exists.
- Fix: Now: drop own for benches so road_bench shows. Then render road_bench five times with the wood, stone and handles of each era and use them as own pictures, 186 px.
- Files: src/ui/sheetRoad.ts (line 149 and line 176: own: workshop/bench-N), art/road_icons.py (road_bench)

### A12 (should) Deep Dig bosses
The four dig bosses are round balls with flat white eyes, black crosses and white stars, like emoji stuck on 3D stone. After the Titans they look like another game. The Abyss boss is also violet and pink, and its brass ring is cut off flat at the bottom when it is beaten.
- Fix: Keep the bodies. Replace flat eyes by the set the Titans use: inlaid glass eye with lid, iris and one glint. Beaten state: closed lids and a tilt instead of crosses. Abyss: night blue and brass with one amethyst eye. Leave 5.5 % margin so the ring is whole.
- Files: art/dig_bosses.py (eyes, crosses, stars, frame margin of boss-abyss-down)

### A13 (should) Bench, Mythic find in Amethyst Grotto
A Mythic there looks like an Epic. The gold burst is right, but then a purple crystal stands before a large purple fan for the longest part of the scene, almost the same picture as the Epic before it. Gold remains only in the word and the name bar.
- Fix: Points of the fan take the rarity's colour first: Mythic gold #FFB020 with pale gold tips and at most every third point in the place's colour. Epic keeps violet. Fewer, wider points for Mythic, so grey tells them apart too.
- Files: src/render/fxBreak.ts (lines 118 to 136: the fan's points use the place's colours, 'own' and 'second')

### A14 (should) Skins that look like plastic toys
Six skins break the material rule (no plain plastic) and look bought from another game: rocketfist (Legendary, lime and orange), rubberduck, boombox, bubblegum, sandbucket and honeycomb (flat yellow tiles). worldtree, a Celestial, is a plain round park tree with no metal or gem in the crown, weaker than most Epics.
- Fix: Materials, not models: rocketfist in enamel green, brass rivets and copper jets; duck in lacquered wood with a brass ring; boombox in walnut with teal enamel; honeycomb in amber glass cells with brass edges; bucket in painted tin. worldtree: white gold bark lines, gem fruit in three sizes and a small orbit ring among the leaves.
- Files: art/skins4.py (rocketfist, line 54), art/skins3.py (worldtree 172, boombox 599, rubberduck 697), art/skins2.py (honeycomb 449, bubblegum 589, sandbucket 1052)

### A15 (should) Upgrade card Power
The hammer on the Power card is hidden. The level plate covers its head on the left, the green arrow sits on the right and the title covers the handle, so a dark tangle is left. Fortune and Buddy read well.
- Fix: Show only the head: crop to the top 60 % of the hammer picture, scale it about 1.5 times, centre it and turn it 20 degrees. Move the level plate up and left by 6 px, so 44 px in the middle stay free.
- Files: src/ui/bench.css and src/ui/hud.ts (picture, level plate and arrow of the upgrade cards)

### A16 (should) Rocks, Rare in Frozen Cavern and Meteor Crater
The sign for a Rare is a pale blue crystal seam. On the two blue rocks it is blue on blue and reads as frost or shine, so the player does not see that a Rare waits. In places 1, 2, 3, 6, 7 and 9 it is clear.
- Fix: For places 5 and 8 only: a dark sapphire groove (#0C2F72) 1.5 times as wide round the seam and the seam itself in the light rarity colour #BDE3FF, with bigger crystals. Same names and sizes.
- Files: art/geodes_v7.py (rare seam; src/assets/geode/5-rare.webp and 8-rare.webp)

## A player after three hours

### M1 (must) Bench, Mega geode
Tips that have nothing to do with the rock open while the timed weak spots are up. The eye goes to the text while the spots run out, and at 320 px the tip lies over the top of the rock. It happened three times in about 7.5 minutes of play: 'Skill point!', 'Crystal Shelf' and 'Level reward', each while the button said HIT THEM!
- Fix: In tipWanted (tutorial.ts) `calm` is only `phase === 'IDLE' && !recutOffer`, and the phase stays IDLE while weak spots are open. Make it `calm = IDLE && !v.recutOffer && !v.megaSpots && !(v.geode.isMega && v.geode.hitsDone > 0)`, and use the same condition for 'buddy' and 'chest', which only ask for `ready`. view.megaSpots is null during the short delay before the spots open, so the hitsDone part is needed.
- Files: src/tutorial/tutorial.ts, src/game/engine.ts

### M2 (must) Bench, next-place bar
The bar that should give me the long aim says 'Amethyst Grotto 0%' or '1%' for a whole session. It shows the coins in the purse, so every upgrade the game tells me to buy empties it again. After five minutes and 11 upgrades it still read 0%, and it reads as if I make no progress at all.
- Fix: engine.ts line 380 sets viewNext.share = coins / cost. Keep the exact purse share for the Unlock button, but let the bar show something that grows and never falls: for example the logarithmic way from the last place's price to the next one, using the best income or lifetime coins since that place opened. Under 10% show a near step instead of '0%', such as 'Amethyst Grotto: 16M coins' or 'Power 30 gets you there faster'.
- Files: src/game/engine.ts, src/ui/nextStrip.ts

### M3 (must) Journey, opened from the next-place bar
I tap 'Amethyst Grotto' on the bench and the page opens on Sandstone Canyon with a green Fight button. The price of the place I tapped is not on the screen; I have to find and tap the purple island too. The one bar that names my next aim does not answer it.
- Fix: hud.ts line 257 calls open('map', {}) with no aim. Pass the place, for example open('map', { tier: unlockedTier + 1 }), and let sheetMap start with that island chosen and scrolled to the middle (its scroll code already takes a tier). Do the same for the 'New place!' bar.
- Files: src/ui/hud.ts, src/ui/sheetMap.ts, src/ui/drawers.ts

### M4 (must) Shelf complete card and Crystals
The card celebrates '+10% coins' and '+30 gems' as if I had them, but nothing is paid. 'Continue' leaves the bonus unclaimed, and nothing on the bench reminds me: the one dock mark was on Goals from then to the end of the session. A player can go on for hours without a permanent +10%.
- Fix: In celebrate.ts (near line 987) replace 'Open shelf' by one gold button 'Collect' that calls engine.claimShelf(tier) and closes, as the hammer and level cards already act on the spot. In ask.ts put a full shelf before the Goals prizes in dockOffers, since it pays on every later crack.
- Files: src/ui/celebrate.ts, src/ui/ask.ts

### M5 (must) Hammers
The small card 'Gems come from Jackpots and goals' is still there after I closed the shop and came back. It covers the lower half of the page and the whole second row of hammers, and I did not ask for it this time.
- Fix: The page is kept and reopened through patch(), which only calls sync(), so `card` survives. Call closeCard() without its closing animation when the sheet closes or at the start of a reopening.
- Files: src/ui/sheetShop.ts

### M6 (should) Gold Fever
Buying an upgrade as fever starts prints 'POWER UP! Level 28' straight over the 'GOLD FEVER!' plate, two outlined words on top of each other for about a second, hiding the timer and gold count. In the first fever the tip 'Gold Fever! Tap the gold rocks' covers the same plate again, and repeats the 'Tap the gold!' sign below.
- Fix: In fxCelebrations.ts skip the upgrade headline (line 542 table) while the fever is active; the card already says 'LEVEL 28! +40 coins per crack'. Drop the 'fever' tip, as the sign on the stage says the same, or place it at the foot instead of over the plate.
- Files: src/render/fxCelebrations.ts, src/render/fxFrenzy.ts, src/tutorial/tutorial.ts

### M7 (should) Vault and shelf card: names of places
One place has two names. The map, shelves and bench say 'Basalt Cliffs' and 'Sandstone Canyon', but the Vault tells me to 'Crack one from the Basalt Cobble' and the shelf card says 'Sunlit Sandstone set'. I cannot find a Basalt Cobble on the map. The same wanted crystal is called 'Tiger Eye' in the Vault but 'Basalt Cliffs, Rare' with 'Not found yet' in Crystals.
- Fix: Use getTier(..).place instead of .name at openPage.ts line 119 ('Crack rocks in Basalt Cliffs') and in celebrate.ts lines 541 and 610. Give the wanted crystal the same words on both screens, for example 'Wanted: Tiger Eye, Basalt Cliffs'. Let the Vault row open that place on the Journey.
- Files: src/vault/openPage.ts, src/ui/celebrate.ts, src/ui/sheetShelf.ts

### M8 (should) Bench at 320x568: way to the buddies
On a small phone the nest is hidden while its egg is still warming and the Deep Dig has its place. The nest is the visible way to the Buddies page, so 17 buddies and the egg's progress vanish. What is left is tapping the buddy figure or 'All buddies' inside the upgrade sheet, and nothing tells me so.
- Fix: hud.ts syncStage: `nestAway = !nest.full || (tight && !nest.ready && !dig.hidden)`. When the nest gives way, or is empty, keep another visible door: a small egg mark on the Buddy card that opens the page, or let the nest and the Deep Dig share one dish that opens a choice of two.
- Files: src/ui/hud.ts, src/shared/layout.ts

### M9 (should) Vault, My skins at 320x568
The skins page shows no skins at first sight. The stage, filter row, 'At hand' row and the Primordial heading fill it, and only the top sliver of the first row is left above the foot. The way to the skins is a scroll nobody announces.
- Fix: On low screens (max-height 620 px) shrink the stage to about 90 px, put the plain hammer as the first card of the grid instead of a row of its own under 'At hand', and drop the foot line 'In use, with no skin' when the card already carries its tick. Aim for one and a half rows of skins in the first view.
- Files: src/vault/skinsPage.ts, src/vault/vault.css

### M10 (should) Journey, Levels
The dark button 'Next bench: 5 levels' lies on the wooden sign of the land, so it reads '...ethyst Grotto'. Its words are unclear too: I have to guess that a bench is a new look of my workshop and that a tap jumps there.
- Fix: Give the foot (`jl-foot`) its own strip under the road instead of floating over it, or choose the first scroll position so that no sign falls under it. Say 'See your next workshop' or use a picture of the prize with 'Level 19'.
- Files: src/ui/sheetRoad.ts, src/ui/journey.css

### M11 (should) Deep Dig
The first view has 25 pieces of text, against a limit of 14, and three kinds of reward talk at once: 'Key: 3 left today', 'First win: Drill hammer, 25 gems, 30 ore', four gear prices in ore I do not have (0), and '15% more coins from digging'. I do not see in two seconds what digging is for.
- Fix: Until the first dig, hide the Gear and Relics tabs and the bonus line, and show one sentence: 'Dig down for ore and a new hammer at floor 5', with the hammer's picture. Later keep one reward line under the floors, with small pictures instead of words.
- Files: src/dig/ui.ts

### M12 (should) Crystals, foot
The line 'Your cabinet pays +1% coins. +0.1% coins a frame.' cannot be understood: nothing on the page is called cabinet or frame. It also sits squeezed against the gold Collect button, next to '+10% coins' for the shelf.
- Fix: sheetShelf.ts line 382: show only the total, 'Your crystals pay +1% coins'. Explain the step on the crystal's own card, where the bar '2 more to gold' stands: 'Gold: +0.1% coins'.
- Files: src/ui/sheetShelf.ts

### M13 (should) Goals, Now
The gold button on top says only 'Collect': not what, nor from which row. After the tap it turns into 'All collected' and the picture taken 0.9 s later shows no trace of the 35 stamps or of where they went (the Pass tab), so the tap feels empty.
- Fix: Write the prize on the button ('Collect 35' with the stamp picture, or the sum of several). Let the stamps fly to the Pass tab and show '+35' there with its small bar.
- Files: src/ui/sheetGoals.ts

## Promises and code

### P1 (must) Hatching card and Buddies page: Mossy, Flint, Button
The buddy just won is not on its own prize card: only an empty table with the name, perk and button, and the confetti lies in a flat line. The big stage on the Buddies page is empty for the same three. They are 3 of the 5 Commons, the most frequent hatch.
- Fix: The three park hidden parts at AWAY = [9999, 0, 0], and reachOf() counts them. In reachOf(), skip a part whose resting and cheering offset is beyond about 500 units (or whose scale is 0), and any child of it. Check extentOf() in src/buddy/draw.ts for the same. Add a unit test: fitFigure(id, 390, 250, 220) is over 100 for all 17.
- Files: src/buddy/portrait.ts, src/buddy/cast/mossy.ts, src/buddy/cast/flint.ts, src/buddy/cast/button.ts

### P2 (must) Two devices: level road prizes lost
A road stop collected on the device that loses the merge is marked as collected for good, but its gems and chests are thrown away. Nothing can be claimed again.
- Fix: In mergeSections, take over a stop from the other copy only when its thing is merged as well (egg by its deed, skin in the vault, forge step). Leave stops that paid gems, chests or 'late' as unpaid in the played copy, or credit what they paid. For 'past', keep the played copy's number or credit the chests.
- Files: src/save/cloud.ts, src/game/roadExtra.ts

### P3 (must) Two devices: pass keys paid twice
The expedition pass has no merge rule, although its keys are merged through the vault. Whoever claimed the pass on one device keeps those keys and can claim every level again on the other.
- Fix: Add mergePass(a, b): same season gives the union of claimed and the larger xp, and daily or weekly tasks claimed if either has them claimed; different seasons give the later one. Only the keys come across, so credit coins or gems of levels claimed elsewhere, or leave those levels claimable without their keys. Add it to Sections, sectionsOf and mergeSections, with a test.
- Files: src/save/cloud.ts, src/pass/save.ts

### P4 (must) Chapter prizes (Journey, reveal)
The game announces 'the trophy of Basalt Cliffs is yours' and 'gives you its hammer stand', but neither is ever drawn: not on the bench, not in the hammer shop, not on the map. Only the egg is real. The player finishes three of five long tasks for a picture card.
- Fix: Draw them: with chapters[place] >= 3, put a small trophy (map/<place> on a brass foot, painted once) on the bench of that place; with 5, tint the hammer's stand on that bench and in the shop with the place's colour. Until then, let the card and sheetMap.ts:393 name only what is paid, and give gems in place of the trophy.
- Files: src/render/fxTrophy.ts, src/ui/sheetMap.ts, src/ui/hammerStand.ts, src/ui/celebrate.ts

### P5 (should) Level Road, stops 47, 57 and 60
Three of the eight later prizes do not exist: the seventh and eighth bench and 'Your own title entrance'. Each pays 500 gems and promises that the thing follows. The very last stop of the whole road shows a heap of gems.
- Fix: Build at least the entrance for level 60 (a gold variant of the title's first strike) and two more benches. If time runs out, replace the three stops with things that exist (an Epic egg, a skin, a forge step) before any player collects them, and drop the 'follows later' line.
- Files: src/game/engine.ts, src/data/catalog.ts, src/game/roadExtra.ts

### P6 (should) Bench dock: Buddy card
With one of the 12 new buddies as lead, the Buddy card still shows an old one: Mossy the snail stands on the bench while the card shows the Moss Golem.
- Fix: dock.ts leadForm() and picture() (about lines 173 to 200) fall back to buddyForm(level) when the lead is not one of OLD_FORMS. Return `buddy/${lead}_still` when that sprite exists, draw it with spriteImg() so it swaps in late, and redraw the card on 'buddy-brought' and 'buddy-hatched'.
- Files: src/ui/dock.ts

### P7 (should) Hammer shop and bench without pictures
When the picture files are blocked or slow, nine of the ten shelves in the hammer shop are blank: no shape, no name, so the player cannot see or choose. On the bench, browser frames for broken pictures show on the nest, the level badge, the Vault dish and over the Buddy card.
- Fix: Use spriteImg() or spriteHtml() from src/ui/art.ts with a drawn fallback for these pictures, and on 'error' hide an img so that no frame shows. On the shop shelf fall back to drawHammerPreview on a small still, or at least the hammer's icon.
- Files: src/ui/sheetShop.ts, src/vault/uiEntry.ts, src/ui/nest.ts, src/ui/hud.ts, src/ui/dock.ts, src/buddy/portrait.ts

### P8 (should) Reward card
One key is written as '1 keys'.
- Fix: The tile splits number and word at rewardModals.ts:229 and prints the kind as the word. Use the singular for an amount of 1 (key, chest, gem, egg, level), as text.ts:233 already does.
- Files: src/ui/rewardModals.ts

### P9 (should) Level Road, foot
With several prizes waiting, two gold buttons compete: 'Collect' at the stop and the floating 'Collect 3'. The floating one lies over the stop itself and hides its number and part of the prize.
- Fix: In syncFoot(), when a ready stop lies in the lowest 70 px of the window, raise the road by that much (stand() should leave the foot's height free). Hide the button at the stop while the floating one shows, so that one gold button is left.
- Files: src/ui/sheetRoad.ts

### P10 (should) First day: the daily gift is not told on the goal bar
A new player's first gift is never offered. The pop-up is withheld on the first day because the gift is said to be 'on the objective bar', but the bar has no such entry any more; only a dot on Goals is left.
- Fix: In waiting(), if hooks.giftDue() and engine.daily().claimable, push { id: 'daily', rank: a borrowed rank before the goal } with 'Your daily gift' and Open. Otherwise delete the unused ranks and hook, and correct the comment.
- Files: src/ui/objective.ts, src/ui/hud.ts, src/ui/ask.ts

### P11 (should) Hatching card: how a buddy is named
Buddies the game treats as characters are called 'it': 'Take it to the bench' for Quill, Lamplighter, Frostkit, Gearwing and the Star Automaton, but 'him' or 'her' for the others.
- Fix: themOf() guesses the word by searching the blurb. Set `whom` for all 17 in roster.ts, or label the button 'Bring to the bench', which also matches the design's 'Bring along'.
- Files: src/buddy/portrait.ts, src/buddy/roster.ts

### P12 (should) Code left behind
Dead code from the older version is still in the build. The full-screen reveals 'crystal' and 'buddy' (about 130 lines, with their texts and the Mythic timing rule in update()) are never pushed. About 30 exported functions and values have no user, such as paintChest, drawRecutDial, rankBanner, titanLine and rockSprite. The event 'offline-ready' is never sent.
- Fix: Remove the two reveal kinds with their FORCED entries, the due() rule, shelfRow's call for them and the exports nobody uses. Keep PLATE_FOOT, LID_REACH, UI_NAMES, drumLine and withVault, which tests use.
- Files: src/ui/celebrate.ts, src/ui/art.ts, src/game/timingBar.ts, src/ui/rankUp.ts, src/render/fxSprites.ts, src/shared/types.ts

## A player after a hundred hours

### V1 (must) Titan fight, any stage, first fight of a visit
The worn skin is not used in the fight. A player wearing a Primordial or Celestial skin fights with the plain Cosmic hammer.
- Fix: Cause, read in the source: sprite() returns null on its first call, because that call only starts the loading, and start() falls straight through to hammer/<look>. Preload skins/stills_<worn> when the hall or a Titan card opens, and wait for it in the Promise.race beside fetchTitan(tier). Also let the scene take the hammer picture later if it arrives during the entrance. Add a browser test: with a worn skin, the first fight's hammer is the skin's still.
- Files: src/titan/ui.ts:422, src/render/sprites.ts:116

### V2 (must) Vault, opening a copy of a Primordial skin
The line "11,000 dust saved" lies under the Use it and Open again buttons and can never be read. On a Celestial copy the same line touches the buttons.
- Fix: The Primordial name plate is taller, and .vo-text starts at a fixed offset with nothing below to hold it back. Put the dust into one line with the stars ("All three stars earned, 11,000 dust"), or measure the block and lift it when its foot passes .vo-actions minus 12 px. Test the longest text of every rarity at 390x745 and 320x568.
- Files: src/vault/opening.css:78, src/vault/opening.css:173, src/vault/scenes/stage.ts:463

### V3 (must) Journey, Places, standing at Coral Lagoon with prestige ready
The red map pin covers the start of the prize line on the Great Geode's plate. It reads "restige: +30 Star Shards". This is the most important line on the late map.
- Fix: img.jp-peak-pic ~ .jp-peak-words has bottom: -20px, which pushes the plate down into the pin of island 9. Move the plate up (bottom about 30 px) or shift it right of the pin, and add this pair (plate and pin at place 9) to the overlap test.
- Files: src/ui/map.css:37, src/ui/map.css:65, src/ui/map.css:67

### V4 (must) Prestige sheet and prestige scene
The end of the road is the weakest screen of the late game. Sheet and scene show one flat drawn five-point star, not the Great Geode the whole map leads up to. Skins, keys, buddies, eggs and Titan medals are not in the "You keep" list, while "Buddy" stands under "Starts over", which reads as losing your buddies. The boxes and the gold button also touch without a gap.
- Fix: Use the Great Geode picture (land/peak) on the sheet. In the scene let that geode open and pour the shards into the bench. Write "You keep: skins, keys, buddies, hammers, gems, crystals, Titan medals, stars, level" and "Starts over: coins, places, and the levels of Power, Fortune and Buddy". Set a 12 px gap between the blocks. Add one line on what the next round brings, for example how much faster place 9 returns.
- Files: src/ui/sheetMap.ts:502, src/ui/celebrate.ts:826, src/ui/map.css:151

### V5 (should) Bench, every Epic, Mythic, Radiant and twin find
The room goes dark for the find, but the worn skin beside it stays at full brightness. A Primordial skin is as wide as the Mythic crystal and pulls the eye away from it. In a twin find it covers the right side of the second crystal.
- Fix: The hammer is drawn after drawFindShade and gets nothing of the dark. While view.split is on and the rarity is Rare or better, or the rock is a twin, ease the hammer over 200 ms to about 45 % brightness, 0.85 size and 24 px to the right, and switch off its aura and element. Bring it back when the next rock lands.
- Files: src/render/renderer.ts:952, src/render/renderer.ts:898, src/render/fxReveal.ts:392

### V6 (should) Vault, copies of Celestial and Primordial skins
For a player who owns much, most rare opens are copies, and a Primordial copy plays exactly the scene of a Celestial copy, only in red: same length, same falling silhouette, same bar, same plinth. The rarest thing in the game does not feel bigger here.
- Fix: Epic and Legendary copies already get a short form of their own scene (shortSeconds). Do the same for the top two: Celestial with its orbit ring closing round the skin, about 3 s; Primordial about 4.5 s with darkness, the living gold vein running through the room and the skin rising out of it.
- Files: src/vault/scenes/_copy.ts:13, src/vault/scenes/_copy.ts:24, src/vault/scenes/primordial.ts

### V7 (should) Bench, helpers
The two helpers the player chooses cannot be seen at 390 px. The right one stands wholly behind the head of the worn skin, and the left one is a brown shape half behind the rock and the lead buddy. This is not only a small phone problem.
- Fix: The helper spots are gx -1.03 r and gx +1.05 r at 0.42 r in size. The lead ends near gx -1.2 r and the hammer head covers gx +1.0 to 1.9 r. Put both on a shelf at the back, higher up (about gy -0.55 r), one between the left dishes and the rock and one between rock and Vault dish. Use 0.5 r and a tint of 0.2 instead of 0.4.
- Files: src/shared/layout.ts:155, src/render/buddyStage.ts:247

### V8 (should) Bench, every worn skin with a special hammer
The equipped hammer's halo, its yellow stars and the purple coil with the star badge lie across the face of every skin. They look the same on a Common skin and on a Primordial one, hide details such as the organ's keys, the heart and the clock face, and make rare skins look alike.
- Fix: On a skin draw the hammer's element only behind the head (drawElementBack) and leave out the halo and stars of drawElementFront. Show which special hammer it is by the small badge on the grip alone. For Primordial skins leave out the coloured coil as well. (The bands that hide grips are already known; this is about the head.)
- Files: src/vault/skinArt.ts:169, src/render/hammerElement.ts

### V9 (should) Bench, streak of 10 and Mega hits
At a streak of 10 the room is red, the blast of a rare skin is a solid yellow ball over the whole rock, and the pale Coral Lagoon rock turns cream. For roughly 0.8 to 1.2 s you cannot see the rock, its cracks or the straps you broke. Emberpup disappears in the red background.
- Fix: In drawSkinImpact cap the additive core at 0.6 opacity and 0.7 r, and let it go within 250 ms, so that the rock shows while sparks and feathers fly on. On rocks that take more than one hit use half of that. Keep the red of the streak at the edges of the stage, with a clear zone round the rock and the lead buddy.
- Files: src/vault/skinArt.ts:182, src/vault/skins/dawnbreaker.ts, src/render/renderer.ts:958

### V10 (should) Hall of Titans
With stage III won there is little reason to fight again: one restless Titan a day for 3 minutes of coins, then only small star goals (chest, frames, lantern at 72). The hall never says what a second win over a beaten Titan pays, nor what there is after 72 stars.
- Fix: Give the hall a lasting goal that does not touch income: a best time for each Titan with bronze, silver and gold marks, shown on its card, and one weekly fight with a changed rule (all bluffs, or one flame) that pays 1 key once a week. Print on each beaten card what a win pays today.
- Files: src/titan/data.ts:42, src/titan/model.ts:211, src/titan/ui.ts:366

### V11 (should) Goal bar over a running find
The bar above the stage changes colour, text and button in the middle of the Mythic and Radiant shows (from "Claim your level 42 prize" to "Restless today, Go"). It is the brightest movement in a dark room and breaks the rule that news waits for the next idle rock.
- Fix: In objective.ts hold any change of the bar's entry while the engine shows a find (phase not IDLE, or view.split) or a re-cut is open, and apply it when the next rock has landed.
- Files: src/ui/objective.ts, src/titan/uiEntry.ts:116

### V12 (should) Radiant find, reward
A Radiant on a Common crystal pays less than an ordinary twin: +684M and 3 gems against +1.55B and 7 gems. The rarest show in the game ends with one of the smaller sums.
- Fix: Leave the coins as they are, or pacing moves. Add a fixed prize that is a Radiant's own: 25 gems for the first of each crystal and 10 for repeats, shown on the card beside the coins. Then check gems per hour in tests/pacing.test.ts.
- Files: src/game/radiant.ts:9, src/game/radiant.ts:13

### V13 (should) Journey, card of Coral Lagoon
The Titans button shows an empty dark disc where the face should be.
- Fix: titanFace(9) asks for titan/trophy-9, which does not exist, because the Lagoon has no Titan. Pass the tier of today's restless or last awake Titan when the place has none, or fall back to trophy-8.
- Files: src/ui/sheetMap.ts:322, src/titan/uiEntry.ts:38

### V14 (should) Bench upgrade tile, 320x568
The level tag of Power is covered by the round arrow badge: "Lv 140" reads "Lv 14" and half a digit.
- Fix: At this width .up-lv starts at left 37 px and three digits run under the badge. Anchor the tag at left 4 px, or move the badge down to the corner of the price button. Test with levels of three digits.
- Files: src/ui/chrome.css:1102, src/ui/chrome.css:459
