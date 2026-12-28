# Round 1: what fresh critics found

Four critics who built nothing judged the joined game (commit c4ae30f). Every finding has a number; reports name it. Fixed ones are struck off by the leading chat.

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
